import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const manifestPath = 'overwolf-app/manifest.json';
const backgroundPath = 'overwolf-app/background.js';

test('探针清单包含 Apex 与后台页配置', async () => {
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8')) as Record<string, any>;
  const pkg = JSON.parse(await fs.readFile('package.json', 'utf8')) as Record<string, any>;
  assert.equal(manifest.meta.version, pkg.version);
  assert.equal(manifest.meta.icon, 'assets/icon.png');
  assert.equal(manifest.meta.icon_gray, 'assets/icon_gray.png');
  assert.equal(manifest.meta.launcher_icon, 'assets/launcher.ico');
  assert.equal(manifest.meta.dock_button_title, 'Apex GEP');
  assert.equal(manifest.type, 'WebApp');
  assert.deepEqual(manifest.data.game_events, [21566]);
  assert.equal(manifest.data.game_targeting.type, 'dedicated');
  assert.deepEqual(manifest.data.game_targeting.game_ids, [21566]);
  assert.equal(manifest.data.windows.background.is_background_page, true);
  assert.equal(manifest.data.start_window, 'background');
  assert.ok(manifest.permissions.includes('GameInfo'));
  assert.ok(manifest.permissions.includes('FileSystem'));
  assert.ok(manifest.permissions.includes('Hotkeys'));
  assert.deepEqual(manifest.data.launch_events[0].event_data.game_ids, [21566]);
  assert.equal(manifest.data.windows.settings.file, 'settings.html');
  assert.equal(manifest.data.hotkeys.open_settings['action-type'], 'custom');
});

test('探针使用应用内追加写入，不依赖构建步骤', async () => {
  const source = await fs.readFile(backgroundPath, 'utf8');
  assert.match(source, /writeTextFile/);
  assert.match(source, /writeFileContents/);
  assert.match(source, /captures\//);
  assert.doesNotMatch(source, /require\(/);
  assert.doesNotMatch(source, /^import /m);
});

test('数据目录可配置到非系统盘', async () => {
  const config = await fs.readFile('overwolf-app/config.js', 'utf8');
  assert.match(config, /dataDir/);
  assert.match(config, /[A-Za-z]:\//);
});

test('设置页使用原生目录选择并测试写入', async () => {
  const settings = await fs.readFile('overwolf-app/settings.js', 'utf8');
  assert.match(settings, /openFolderPicker/);
  assert.match(settings, /writeFileContents/);
  assert.match(settings, /apexGepDataDir/);
  assert.match(settings, /relaunch/);
  assert.match(settings, /settings\.json/);
});

test('OPK 打包脚本存在', async () => {
  const script = await fs.readFile('scripts/package-opk.ps1', 'utf8');
  assert.match(script, /CreateEntryFromFile/);
  assert.match(script, /\.opk/);
  assert.match(script, /settings\.html/);
});
