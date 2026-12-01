(function () {
  'use strict';

  var COLLECTOR_URL = 'http://127.0.0.1:8787';
  var APEX_GAME_ID = 21566;
  var FLUSH_INTERVAL_MS = 2000;
  var FLUSH_BATCH_SIZE = 200;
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
  var seq = 0;
  var queue = [];
  var flushing = false;
  var snapshotTimer = null;
  var dropped = 0;
  var meta = {
    sessionId: sessionId,
    startedAt: new Date().toISOString(),
    appVersion: '0.1.0',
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

  function push(source, feature, payload) {
    if (queue.length >= MAX_QUEUE_SIZE) {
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
    if (queue.length >= FLUSH_BATCH_SIZE) {
      flush();
    }
  }

  function post(body) {
    return fetch(COLLECTOR_URL + '/ingest', {
      method: 'POST',
      headers: { 'content-type': 'application/x-ndjson' },
      body: JSON.stringify(body) + '\n',
    });
  }

  async function sendHello(extraMeta) {
    var merged = Object.assign({}, meta, extraMeta || {});
    try {
      var response = await post({ type: 'hello', sessionId: sessionId, meta: merged });
      return response.ok;
    } catch (error) {
      return false;
    }
  }

  async function flush() {
    if (flushing || queue.length === 0) return;
    flushing = true;
    var batch = queue.slice(0, FLUSH_BATCH_SIZE);
    try {
      var response = await post({ type: 'records', sessionId: sessionId, records: batch });
      if (!response.ok) throw new Error('collector http ' + response.status);
      queue.splice(0, batch.length);
    } catch (error) {
      console.warn('[probe] collector unavailable, keeping ' + queue.length + ' records: ' + error);
    } finally {
      flushing = false;
    }
    if (queue.length >= FLUSH_BATCH_SIZE) {
      setTimeout(flush, 500);
    }
  }

  function setMetaFromOverwolf() {
    try {
      overwolf.extensions.getManifest(function (manifest) {
        if (manifest && manifest.meta) {
          meta.manifestVersion = manifest.meta.version;
          meta.appName = manifest.meta.name;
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
  }

  function registerFeatures() {
    var attempts = 0;
    function attempt() {
      attempts += 1;
      overwolf.games.events.setRequiredFeatures(FEATURES, function (result) {
        push('registration', 'setRequiredFeatures', result || { success: false });
        if (result && result.success) {
          return;
        }
        console.warn('[probe] setRequiredFeatures failed: ' + (result && result.error));
        if (attempts < 5) {
          setTimeout(attempt, 3000);
        }
      });
    }
    attempt();
  }

  function startSnapshots() {
    if (snapshotTimer) return;
    snapshotTimer = setInterval(function () {
      overwolf.games.events.getInfo(function (result) {
        if (result && result.success) {
          push('getInfo', null, result);
        }
      });
    }, SNAPSHOT_INTERVAL_MS);
  }

  function stopSnapshots() {
    if (!snapshotTimer) return;
    clearInterval(snapshotTimer);
    snapshotTimer = null;
  }

  function onGameStarted(info) {
    var gameInfo = info && (info.gameInfo || info);
    var gameId = gameInfo && (gameInfo.id || gameInfo.classId);
    push('registration', 'gameLaunched', info || {});
    if (gameId && Number(gameId) !== APEX_GAME_ID) {
      return;
    }
    meta.apexVersion = gameInfo && gameInfo.version;
    meta.platform = gameInfo && gameInfo.platform;
    sendHello({ apexDetectedAt: new Date().toISOString() });
    registerFeatures();
    startSnapshots();
  }

  function attachListeners() {
    overwolf.games.events.onNewEvents.addListener(function (payload) {
      push('onNewEvents', payload && payload.feature, payload);
    });
    overwolf.games.events.onInfoUpdates2.addListener(function (payload) {
      push('onInfoUpdates2', payload && payload.feature, payload);
    });
    overwolf.games.events.onError.addListener(function (payload) {
      push('onError', null, payload);
    });
    overwolf.games.onGameLaunched.addListener(onGameStarted);
    overwolf.games.onGameInfoUpdated.addListener(function (info) {
      push('registration', 'gameInfoUpdated', info || {});
      var gameInfo = info && info.gameInfo;
      if (!gameInfo || gameInfo.isRunning === false) {
        stopSnapshots();
        flush();
        sendHello({ endedAt: new Date().toISOString() });
      }
    });
  }

  function boot() {
    setMetaFromOverwolf();
    sendHello({ dropped: 0 });
    attachListeners();
    overwolf.games.getRunningGameInfo2(function (result) {
      var gameInfo = result && result.gameInfo;
      if (gameInfo && Number(gameInfo.id || gameInfo.classId) === APEX_GAME_ID) {
        onGameStarted(result);
      }
    });
    setInterval(function () {
      meta.dropped = dropped;
      flush();
    }, FLUSH_INTERVAL_MS);
  }

  if (typeof overwolf === 'undefined') {
    console.error('[probe] overwolf API not available');
    return;
  }

  boot();
})();
