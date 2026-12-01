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
    return String(value || '').trim().replace(/\\/g, '/').replace(/\/+$/, '');
  }

  function isAbsolutePath(value) {
    return /^[A-Za-z]:\//.test(value) || /^\/\//.test(value);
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
    picker(initial, function (result) {
      if (result && result.success && result.path) {
        input.value = normalizeDir(result.path);
        setStatus('已选择：' + input.value, 'ok');
      } else if (result && result.error) {
        setStatus('选择目录失败：' + result.error, 'err');
      }
    });
  }

  function writeTest(callback) {
    var dir = normalizeDir(input.value);
    if (!isAbsolutePath(dir)) {
      setStatus('请输入绝对路径，例如 D:/ApexGEPData。', 'err');
      callback(false);
      return;
    }
    var encoding = overwolf.io.enums && overwolf.io.enums.eEncoding
      ? overwolf.io.enums.eEncoding.UTF8
      : 'UTF8';
    var testPath = dir + '/.apex-gep-write-test.txt';
    overwolf.io.writeFileContents(testPath, 'write test ' + new Date().toISOString(), encoding, false, function (result) {
      if (result && result.success) {
        setStatus('写入成功。测试文件：' + testPath, 'ok');
        callback(true);
      } else {
        setStatus('写入失败：' + (result && result.error ? result.error : '目录不可写或不存在'), 'err');
        callback(false);
      }
    });
  }

  function save() {
    var dir = normalizeDir(input.value);
    if (dir && !isAbsolutePath(dir)) {
      setStatus('请输入绝对路径，例如 D:/ApexGEPData。', 'err');
      return;
    }
    try {
      localStorage.setItem('apexGepDataConfigured', '1');
      localStorage.setItem('apexGepDataDir', dir);
    } catch (error) {
      setStatus('保存失败：' + error, 'err');
      return;
    }
    setStatus(dir ? '已保存：' + dir + '。请重启应用或重新加载扩展。' : '已设置为使用 Overwolf 默认目录。请重启应用。', 'ok');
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
    setStatus('已设置为使用 Overwolf 默认目录。请重启应用。', 'ok');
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
  document.getElementById('save').addEventListener('click', save);
  document.getElementById('default').addEventListener('click', useDefault);
  document.getElementById('close').addEventListener('click', closeWindow);

  load();
})();
