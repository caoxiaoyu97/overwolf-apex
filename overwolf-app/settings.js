(function () {
  'use strict';

  var CONFIG = (typeof window !== 'undefined' && window.APEX_GEP_CONFIG) ? window.APEX_GEP_CONFIG : {};
  var input = document.getElementById('dataDir');
  var status = document.getElementById('status');

  function setStatus(text, kind) {
    status.textContent = text;
    status.className = 'status' + (kind ? ' ' + kind : '');
  }

  function normalizeDir(value) {
    var text = String(value || '').trim().replace(/\\/g, '/').replace(/\/+$/, '');
    if (/^[A-Za-z]:$/.test(text)) return text + '/';
    return text;
  }

  function isAbsolutePath(value) {
    return /^[A-Za-z]:\//.test(value) || /^\/\//.test(value);
  }

  function validateDir(dir) {
    if (!isAbsolutePath(dir)) {
      return '请输入绝对路径，例如 D:/ApexGEPData。';
    }
    if (/\/Overwolf\/Extensions\//i.test(dir)) {
      return '不要选择 Overwolf 的 Extensions 安装目录，升级会覆盖。';
    }
    if (/^[A-Za-z]:\/$/.test(dir)) {
      return '请选择盘符下的子目录，不要直接写盘符根目录。';
    }
    return '';
  }

  function currentSaved() {
    try {
      if (localStorage.getItem('apexGepDataConfigured') === '1') {
        return localStorage.getItem('apexGepDataDir') || '';
      }
    } catch (error) {
      return '';
    }
    return typeof CONFIG.dataDir === 'string' ? CONFIG.dataDir : '';
  }

  function load() {
    input.value = currentSaved();
    setStatus(input.value ? '当前目录：' + input.value : '尚未设置目录。', input.value ? 'ok' : '');
  }

  function chooseFolder() {
    var initial = normalizeDir(input.value) || 'D:/';
    var picker = overwolf.utils.openNativeFolderPicker || overwolf.utils.openFolderPicker;
    if (!picker) {
      setStatus('当前 Overwolf 版本不支持目录选择，请手动输入路径。', 'err');
      return;
    }
    try {
      picker(initial, function (result) {
        if (result && (result.success || result.status === 'success') && result.path) {
          input.value = normalizeDir(result.path);
          setStatus('已选择：' + input.value, 'ok');
        } else if (result && result.error) {
          setStatus('选择目录失败：' + result.error, 'err');
        }
      });
    } catch (error) {
      setStatus('打开目录选择器失败：' + error, 'err');
    }
  }

  function writeTest(callback) {
    var dir = normalizeDir(input.value);
    var problem = validateDir(dir);
    if (problem) {
      setStatus(problem, 'err');
      callback(false);
      return;
    }
    if (!overwolf.io || typeof overwolf.io.writeFileContents !== 'function') {
      setStatus('当前 Overwolf 版本不支持写入测试，请直接保存后重启验证。', 'err');
      callback(false);
      return;
    }
    var encoding = overwolf.io.enums && overwolf.io.enums.eEncoding
      ? overwolf.io.enums.eEncoding.UTF8
      : 'UTF8';
    var testPath = dir + '/.apex-gep-write-test.txt';
    overwolf.io.writeFileContents(testPath, 'write test ' + new Date().toISOString(), encoding, false, function (result) {
      if (result && (result.success || result.status === 'success')) {
        setStatus('写入成功。测试文件：' + testPath, 'ok');
        callback(true);
      } else {
        setStatus('写入失败：' + (result && result.error ? result.error : '目录不可写或不存在'), 'err');
        callback(false);
      }
    });
  }

  function writeSettingsFile(dir, callback) {
    var settled = false;
    var timer = setTimeout(function () {
      if (settled) return;
      settled = true;
      callback(false);
    }, 10000);
    try {
      if (!overwolf.extensions || !overwolf.extensions.io || !overwolf.io) {
        settled = true;
        clearTimeout(timer);
        callback(false);
        return;
      }
      var space = overwolf.extensions.io.enums.StorageSpace.appData;
      overwolf.extensions.io.getStoragePath(space, function (pathResult) {
        if (!pathResult || !pathResult.success || !pathResult.path) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          callback(false);
          return;
        }
        var encoding = overwolf.io.enums && overwolf.io.enums.eEncoding
          ? overwolf.io.enums.eEncoding.UTF8
          : 'UTF8';
        var payload = JSON.stringify({ configured: true, dataDir: dir });
        overwolf.io.writeFileContents(pathResult.path + '/settings.json', payload, encoding, false, function (result) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          callback(!!(result && (result.success || result.status === 'success')));
        });
      });
    } catch (error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback(false);
    }
  }

  function save(restart) {
    var dir = normalizeDir(input.value);
    var problem = dir ? validateDir(dir) : '';
    if (problem) {
      setStatus(problem, 'err');
      return;
    }
    try {
      localStorage.setItem('apexGepDataConfigured', '1');
      localStorage.setItem('apexGepDataDir', dir);
    } catch (error) {
      setStatus('保存失败：' + error, 'err');
      return;
    }
    writeSettingsFile(dir, function (backupOk) {
      if (restart && overwolf.extensions && typeof overwolf.extensions.relaunch === 'function') {
        setStatus('已保存，正在重启应用...', 'ok');
        setTimeout(function () {
          overwolf.extensions.relaunch();
        }, 600);
        return;
      }
      var message = dir
        ? '已保存：' + dir + '。请重启应用或重新加载扩展。'
        : '已设置为使用 Overwolf 默认目录。请重启应用。';
      setStatus(message + (backupOk ? '' : '（备份设置文件失败，仅保存在应用本地）'), 'ok');
    });
  }

  function useDefault() {
    input.value = '';
    try {
      localStorage.setItem('apexGepDataConfigured', '1');
      localStorage.setItem('apexGepDataDir', '');
    } catch (error) {
      setStatus('保存失败：' + error, 'err');
      return;
    }
    writeSettingsFile('', function (backupOk) {
      setStatus('已设置为使用 Overwolf 默认目录。请重启应用。' + (backupOk ? '' : '（备份设置文件失败，仅保存在应用本地）'), 'ok');
    });
  }

  function closeWindow() {
    overwolf.windows.getCurrentWindow(function (result) {
      if (result && result.success && result.window) {
        overwolf.windows.close(result.window.id);
      }
    });
  }

  document.getElementById('choose').addEventListener('click', chooseFolder);
  document.getElementById('test').addEventListener('click', function () {
    writeTest(function () {});
  });
  document.getElementById('save').addEventListener('click', function () {
    save(false);
  });
  document.getElementById('saveRestart').addEventListener('click', function () {
    save(true);
  });
  document.getElementById('default').addEventListener('click', useDefault);
  document.getElementById('close').addEventListener('click', closeWindow);

  load();
})();
