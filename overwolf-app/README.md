# Apex GEP Raw Probe

这是一个可以直接安装到 Overwolf 的采集应用。它不显示界面、不做统计，只把 GEP 原始消息写到配置的数据目录。

应用本身是纯静态 HTML/JS，没有构建步骤，不需要 npm 才能运行。npm 只用于离线回放和分析。

## 数据写到哪

首次启动会打开设置窗口。点「选择目录」会调起 Windows 原生目录选择器，选好后可以先「测试写入」，再点「保存并重启」。保存的目录优先于 `config.js` 中的默认值。

再次打开设置窗口的快捷键是 `Ctrl+Shift+F9`。

数据目录示例：

```text
D:\ApexGEPData\captures\<sessionId>\
  meta.json
  chunk-000001.jsonl
  chunk-000002.jsonl
  ...
```

`config.js` 的 `dataDir` 可以留空。留空且没有保存过设置时，启动会提示选择目录。选择「使用 Overwolf 默认目录」则写入 appData。目标盘不可写或权限不足时也会自动回退，并在控制台提示。

每批记录写成一个 chunk 文件，避免 `overwolf.io.writeFileContents` 只能覆盖写的问题。回放时直接传会话目录。

应用启动后会在开发者工具控制台打印实际数据目录。

## 配置

编辑 `config.js`：

```js
window.APEX_GEP_CONFIG = {
  dataDir: 'D:/ApexGEPData',
  triggerUac: false,
  collectorUrl: 'http://127.0.0.1:8787',
};
```

- `dataDir`：采集数据目录。留空使用 appData。
- `triggerUac`：写目标目录权限不足时是否触发 UAC。默认关闭，避免弹窗。
- `collectorUrl`：可选的本机镜像接收器。

## 安装方式

### 能不能把数据写在 OPK 所在目录？

不能自动这样做。OPK 只是安装包，双击后 Overwolf 会把应用解压到 `%LOCALAPPDATA%\Overwolf\Extensions\<extension-uid>\<version>` 并从那里运行，原 OPK 所在目录在运行时不可见。

如果希望数据和 OPK 放在一起，把 `config.js` 的 `dataDir` 显式写成那个目录的绝对路径，例如：

```js
dataDir: 'E:/OverwolfApps/ApexData'
```

不要把 `dataDir` 指向 Overwolf 的 `Extensions` 安装目录。应用升级会覆盖该目录，卸载也可能删除它。

安装 OPK 后第一次启动就会打开目录设置窗口，所以不需要提前改 `config.js`。

### 开发加载

1. Overwolf 账号加入开发者白名单。
2. 打开 Overwolf 设置，进入 Support，打开 Development options。
3. 选择 Load unpacked，指向本目录。

### OPK 安装

在仓库根目录执行：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/package-opk.ps1
```

或：

```powershell
npm run opk
```

输出文件在 `dist/apex-gep-probe-0.2.0.opk`。双击可安装。未公开发布的应用仍需要开发者白名单。

OPK 的内容就是本目录的静态文件，`manifest.json` 位于压缩包根目录。

### 双击 OPK 之后

Overwolf 会把应用解压安装到自己的扩展目录，通常是：

```text
%LOCALAPPDATA%\Overwolf\Extensions\<extension-uid>\<version>\
```

原始的 `.opk` 文件和仓库里的 `overwolf-app` 源目录不会参与运行。升级时用新 OPK 覆盖安装，采集数据在独立的数据目录里，不随应用升级丢失。

## 两种采集模式

默认模式只写配置的数据目录，不需要任何后台进程。

如果要同时把数据镜像到本机接收器，先启动：

```powershell
npm run collector
```

应用会探测 `http://127.0.0.1:8787/health`，可用时把相同记录再发一份。接收器不可用不影响本地落盘。

## 行为

- 请求全部 19 个 Feature，注册失败会记录原始返回并最多重试 5 次。
- 监听 `onNewEvents`、`onInfoUpdates2`、`onError`，全部原样入队。
- 每 5 秒调用一次 `getInfo`，保存完整状态快照。
- 每 10 秒或累计 1000 条写入一个 chunk 文件；`match_end` 和游戏退出时强制写入。崩溃最多丢最后约 10 秒数据。
- 本地写入失败时保留队列并重试。队列上限 50000 条，超出后丢弃最旧记录并计数。
- 控制台不输出玩家名等完整数据。

## 可调参数

在 `config.js` 中调整数据目录与接收器，在 `background.js` 顶部调整：

- `FLUSH_INTERVAL_MS`：写入间隔。
- `FLUSH_BATCH_SIZE`：单批条数。
- `SNAPSHOT_INTERVAL_MS`：快照间隔。
- `MAX_QUEUE_SIZE`：内存队列上限。

## 已知限制

- 应用内写入依赖 `FileSystem` 权限，首次加载可能弹权限确认。
- 测试写入会在目标目录留下 `.apex-gep-write-test.txt`，可手动删除。
- 如果目标目录中途不可写，当前会话会回退到 Overwolf appData，数据可能分成两个目录；按 sessionId 合并即可。
- 目标目录权限不足时默认静默回退到 appData，需要写 D 盘请确保该目录可写，或把 `triggerUac` 设为 true。
- `localization` 是否真实存在尚未验证，注册失败属于预期情况之一。
- 图标是占位图，正式使用前应替换。
