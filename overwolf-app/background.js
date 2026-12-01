(function () {
  'use strict';

  var APEX_GAME_ID = 21566;
  var CONFIG = (typeof window !== 'undefined' && window.APEX_GEP_CONFIG) ? window.APEX_GEP_CONFIG : {};
  var COLLECTOR_URL = typeof CONFIG.collectorUrl === 'string' ? CONFIG.collectorUrl : 'http://127.0.0.1:8787';
  var CONFIG_DATA_DIR = '';
  if (typeof CONFIG.dataDir === 'string') {
    CONFIG_DATA_DIR = CONFIG.dataDir.replace(/\\/g, '/').replace(/\/+$/, '');
    if (/^[A-Za-z]:$/.test(CONFIG_DATA_DIR)) CONFIG_DATA_DIR += '/';
  }
  var savedConfigured = false;
  var savedDir = '';
  try {
    savedConfigured = localStorage.getItem('apexGepDataConfigured') === '1';
    savedDir = localStorage.getItem('apexGepDataDir') || '';
  } catch (error) {
    savedConfigured = false;
  }
  var CUSTOM_DATA_DIR = savedConfigured ? savedDir : CONFIG_DATA_DIR;
  var TRIGGER_UAC = CONFIG.triggerUac === true;
  var FLUSH_INTERVAL_MS = 2000;
  var CHUNK_INTERVAL_MS = 10000;
  var CHUNK_MAX_RECORDS = 1000;
  var MAX_QUEUE_SIZE = 50000;
  var SNAPSHOT_INTERVAL_MS = 5000;

  var FEATURES = [
    'gep_internal',
    'me',
    'game_info',
    'match_info',
    'match_state',
    'team',
    'roster',
    'location',
    'rank',
    'match_summary',
    'damage',
    'inventory',
    'kill',
    'revive',
    'death',
    'kill_feed',
    'player_stats',
    'ring',
    'localization',
  ];

  var sessionId = makeSessionId();
  var localDir = 'captures/' + sessionId;
  var rawPath = localDir + '/raw.jsonl';
  var metaPath = localDir + '/meta.json';
  var seq = 0;
  var queue = [];
  var flushing = false;
  var snapshotTimer = null;
  var dropped = 0;
  var collectorEnabled = false;
  var customDirUsable = CUSTOM_DATA_DIR !== '';
  var chunkSeq = 0;
  var lastChunkAt = Date.now();
  var forceRequested = false;
  var storagePath = '';
  var meta = {
    sessionId: sessionId,
    startedAt: new Date().toISOString(),
    appVersion: '0.2.0',
    userAgent: navigator.userAgent,
  };

  function makeSessionId() {
    var now = new Date();
    var pad = function (value) {
      return String(value).padStart(2, '0');
    };
    var stamp =
      now.getFullYear() +
      pad(now.getMonth() + 1) +
      pad(now.getDate()) +
      'T' +
      pad(now.getHours()) +
      pad(now.getMinutes()) +
      pad(now.getSeconds());
    return stamp + '-' + Math.random().toString(36).slice(2, 8);
  }

  function toJson(value) {
    if (typeof value === 'string') return value;
    try {
      return JSON.stringify(value);
    } catch (error) {
      return JSON.stringify({ stringifyError: String(error) });
    }
  }

  function isIoSuccess(result) {
    return !!result && (result.success === true || result.status === 'success');
  }

  function ioEncoding() {
    return overwolf.io.enums && overwolf.io.enums.eEncoding
      ? overwolf.io.enums.eEncoding.UTF8
      : 'UTF8';
  }

  async function loadPersistedSettings() {
    if (savedConfigured) return;
    try {
      var space = overwolf.extensions.io.enums.StorageSpace.appData;
      var pathResult = await callIo('getStoragePath', [space]);
      if (!isIoSuccess(pathResult) || !pathResult.path) return;
      var readResult = await new Promise(function (resolve) {
        overwolf.io.readFileContents(pathResult.path + '/settings.json', ioEncoding(), function (result) {
          resolve(result || {});
        });
      });
      if (!isIoSuccess(readResult) || typeof readResult.content !== 'string') return;
      var parsed = JSON.parse(readResult.content);
      if (!parsed || parsed.configured !== true) return;
      savedConfigured = true;
      savedDir = typeof parsed.dataDir === 'string' ? parsed.dataDir : '';
      CUSTOM_DATA_DIR = savedDir;
      customDirUsable = CUSTOM_DATA_DIR !== '';
    } catch (error) {
      console.warn('[probe] settings fallback read failed: ' + error);
    }
  }

  async function fetchWithTimeout(url, options, timeoutMs) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, timeoutMs || 5000);
    try {
      return await fetch(url, Object.assign({}, options || {}, { signal: controller.signal }));
    } finally {
      clearTimeout(timer);
    }
  }

  function callIo(method, args) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        resolve({ success: false, error: 'io timeout' });
      }, 15000);
      try {
        var api = overwolf.extensions.io;
        var withCallback = args.concat(function (result) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(result || { success: false });
        });
        api[method].apply(api, withCallback);
      } catch (error) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ success: false, error: String(error) });
      }
    });
  }

  async function ensureDirs() {
    var space = overwolf.extensions.io.enums.StorageSpace.appData;
    await callIo('createDirectory', [space, 'captures']);
    await callIo('createDirectory', [space, localDir]);
  }

  async function appendRaw(text) {
    var space = overwolf.extensions.io.enums.StorageSpace.appData;
    var result = await callIo('writeTextFile', [space, rawPath, text]);
    if (!isIoSuccess(result)) {
      console.warn('[probe] local append failed: ' + (result && result.error));
      return false;
    }
    return true;
  }

  function writeCustomFile(fileName, text) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        resolve(false);
      }, 15000);
      try {
        if (!overwolf.io || typeof overwolf.io.writeFileContents !== 'function') {
          settled = true;
          clearTimeout(timer);
          resolve(false);
          return;
        }
        var encoding = ioEncoding();
        var filePath = CUSTOM_DATA_DIR + '/captures/' + sessionId + '/' + fileName;
        overwolf.io.writeFileContents(filePath, text, encoding, TRIGGER_UAC, function (result) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (!isIoSuccess(result)) {
            console.warn('[probe] custom write failed: ' + (result && result.error));
          }
          resolve(isIoSuccess(result));
        });
      } catch (error) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        console.warn('[probe] custom write unavailable: ' + error);
        resolve(false);
      }
    });
  }

  async function persistBatch(text) {
    if (customDirUsable) {
      chunkSeq += 1;
      var name = 'chunk-' + String(chunkSeq).padStart(6, '0') + '.jsonl';
      var written = await writeCustomFile(name, text);
      if (written) return true;
      customDirUsable = false;
      console.warn('[probe] custom data dir disabled, falling back to appData');
    }
    return appendRaw(text);
  }

  async function writeMetaOnce() {
    var text = JSON.stringify(meta, null, 2);
    if (customDirUsable) {
      var written = await writeCustomFile('meta.json', text);
      if (written) return;
      customDirUsable = false;
      console.warn('[probe] custom data dir disabled while writing meta');
    }
    var space = overwolf.extensions.io.enums.StorageSpace.appData;
    var result = await callIo('writeTextFile', [space, metaPath, text]);
    if (!isIoSuccess(result)) {
      console.warn('[probe] meta write failed: ' + (result && result.error));
    }
  }

  function push(source, feature, payload) {
    if (queue.length >= MAX_QUEUE_SIZE && !flushing) {
      queue.shift();
      dropped += 1;
    }
    seq += 1;
    queue.push({
      seq: seq,
      sessionId: sessionId,
      receivedAt: new Date().toISOString(),
      monotonicMs: Math.round(performance.now()),
      source: source,
      feature: feature || undefined,
      raw: toJson(payload),
    });
    if (queue.length >= CHUNK_MAX_RECORDS) {
      flush();
    }
  }

  async function mirrorToCollector(batch) {
    if (!collectorEnabled) return;
    try {
      var response = await fetchWithTimeout(COLLECTOR_URL + '/ingest', {
        method: 'POST',
        headers: { 'content-type': 'application/x-ndjson' },
        body: JSON.stringify({ type: 'records', sessionId: sessionId, records: batch }) + '\n',
      }, 5000);
      if (!response.ok) throw new Error('http ' + response.status);
    } catch (error) {
      collectorEnabled = false;
      console.warn('[probe] collector mirror disabled: ' + error);
    }
  }

  async function flush(force) {
    if (force === true) forceRequested = true;
    if (flushing || queue.length === 0) return;
    var due = forceRequested ||
      queue.length >= CHUNK_MAX_RECORDS ||
      (Date.now() - lastChunkAt) >= CHUNK_INTERVAL_MS;
    if (!due) return;
    flushing = true;
    var batch = queue.slice(0, Math.min(queue.length, 5000));
    var text = batch.map(function (record) {
      return JSON.stringify(record);
    }).join('\n') + '\n';
    try {
      var appended = await persistBatch(text);
      if (appended) {
        queue.splice(0, batch.length);
        lastChunkAt = Date.now();
        forceRequested = false;
        mirrorToCollector(batch);
      }
    } finally {
      flushing = false;
    }
    if (queue.length >= CHUNK_MAX_RECORDS) {
      setTimeout(flush, 500);
    } else if (forceRequested && queue.length > 0) {
      flush(true);
    }
  }

  async function probeCollector() {
    try {
      var response = await fetchWithTimeout(COLLECTOR_URL + '/health', {}, 3000);
      collectorEnabled = response.ok;
      if (collectorEnabled) {
        await fetchWithTimeout(COLLECTOR_URL + '/ingest', {
          method: 'POST',
          headers: { 'content-type': 'application/x-ndjson' },
          body: JSON.stringify({ type: 'hello', sessionId: sessionId, meta: meta }) + '\n',
        }, 5000);
      }
    } catch (error) {
      collectorEnabled = false;
    }
  }

  function setMetaFromOverwolf() {
    try {
      overwolf.extensions.getManifest(function (manifest) {
        if (manifest && manifest.meta) {
          meta.manifestVersion = manifest.meta.version;
          meta.appName = manifest.meta.name;
          if (manifest.meta.version) meta.appVersion = manifest.meta.version;
        }
      });
    } catch (error) {
      console.warn('[probe] getManifest unavailable: ' + error);
    }
    try {
      overwolf.utils.getSystemInformation(function (info) {
        if (info) {
          meta.os = info.OSName || info.osName;
          meta.overwolfVersion = info.OverwolfVersion || info.overwolfVersion;
        }
      });
    } catch (error) {
      console.warn('[probe] getSystemInformation unavailable: ' + error);
    }
    try {
      var space = overwolf.extensions.io.enums.StorageSpace.appData;
      callIo('getStoragePath', [space]).then(function (result) {
        if (isIoSuccess(result)) {
          storagePath = result.path;
          var target = customDirUsable
            ? CUSTOM_DATA_DIR + '/captures/' + sessionId
            : result.path + '\\captures\\' + sessionId;
          meta.storagePath = target;
          console.log('[probe] data directory: ' + target);
          if (customDirUsable) {
            writeMetaOnce();
          }
        }
      });
    } catch (error) {
      console.warn('[probe] getStoragePath unavailable: ' + error);
    }
  }

  function registerFeatures() {
    var attempts = 0;
    var requested = FEATURES.slice();
    function attempt() {
      attempts += 1;
      overwolf.games.events.setRequiredFeatures(requested, function (result) {
        push('registration', 'setRequiredFeatures', { requested: requested.slice(), result: result || { success: false } });
        if (result && result.success) return;
        console.warn('[probe] setRequiredFeatures failed: ' + (result && result.error));
        if (requested.indexOf('localization') !== -1) {
          requested = requested.filter(function (feature) { return feature !== 'localization'; });
          setTimeout(attempt, 500);
          return;
        }
        if (attempts < 5) setTimeout(attempt, 3000);
      });
    }
    attempt();
  }

  function startSnapshots() {
    if (snapshotTimer) return;
    snapshotTimer = setInterval(function () {
      overwolf.games.events.getInfo(function (result) {
        if (result && result.success) push('getInfo', null, result);
      });
    }, SNAPSHOT_INTERVAL_MS);
  }

  function stopSnapshots() {
    if (!snapshotTimer) return;
    clearInterval(snapshotTimer);
    snapshotTimer = null;
  }

  function openSettingsWindow(attempt) {
    var tries = attempt || 0;
    try {
      overwolf.windows.obtainDeclaredWindow('settings', function (result) {
        if (result && result.success && result.window) {
          overwolf.windows.restore(result.window.id, function () {
            try {
              overwolf.windows.bringToFront(result.window.id, true, function () {});
            } catch (error) {
              console.warn('[probe] bringToFront unavailable: ' + error);
            }
          });
        } else if (tries < 5) {
          setTimeout(function () { openSettingsWindow(tries + 1); }, 1000);
        }
      });
    } catch (error) {
      console.warn('[probe] cannot open settings window: ' + error);
      if (tries < 5) setTimeout(function () { openSettingsWindow(tries + 1); }, 1000);
    }
  }

  function onGameStarted(info) {
    var gameInfo = info && (info.gameInfo || info);
    var gameId = gameInfo && (gameInfo.id || gameInfo.classId);
    if (gameId && Number(gameId) !== APEX_GAME_ID) return;
    meta.apexVersion = gameInfo && gameInfo.version;
    meta.platform = gameInfo && gameInfo.platform;
    push('registration', 'gameLaunched', info || {});
    registerFeatures();
    startSnapshots();
  }

  function attachListeners() {
    overwolf.games.events.onNewEvents.addListener(function (payload) {
      push('onNewEvents', payload && payload.feature, payload);
      var events = payload && payload.events;
      if (Array.isArray(events) && events.some(function (event) { return event && event.name === 'match_end'; })) {
        flush(true);
      }
    });
    overwolf.games.events.onInfoUpdates2.addListener(function (payload) {
      push('onInfoUpdates2', payload && payload.feature, payload);
    });
    overwolf.games.events.onError.addListener(function (payload) {
      push('onError', null, payload);
    });
    overwolf.games.onGameLaunched.addListener(onGameStarted);
    overwolf.games.onGameInfoUpdated.addListener(function (info) {
      var gameInfo = info && info.gameInfo;
      if (!gameInfo || gameInfo.isRunning === false) {
        stopSnapshots();
        push('registration', 'gameStopped', info || {});
        flush(true);
      }
    });
    try {
      overwolf.settings.hotkeys.onPressed.addListener(function (info) {
        var name = info && (info.name || info.id);
        if (name === 'open_settings') openSettingsWindow();
      });
    } catch (error) {
      console.warn('[probe] hotkey listener unavailable: ' + error);
    }
  }

  async function boot() {
    setMetaFromOverwolf();
    await loadPersistedSettings();
    if (!savedConfigured && !CUSTOM_DATA_DIR) {
      openSettingsWindow();
    }
    await ensureDirs();
    await writeMetaOnce();
    attachListeners();
    probeCollector();
    setInterval(probeCollector, 60000);
    setInterval(function () {
      meta.dropped = dropped;
      flush(false);
    }, FLUSH_INTERVAL_MS);
    overwolf.games.getRunningGameInfo2(function (result) {
      var gameInfo = result && result.gameInfo;
      if (gameInfo && Number(gameInfo.id || gameInfo.classId) === APEX_GAME_ID) {
        onGameStarted(result);
      }
    });
  }

  if (typeof overwolf === 'undefined') {
    console.error('[probe] overwolf API not available');
    return;
  }

  boot();
})();
