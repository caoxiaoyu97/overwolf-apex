# Apex GEP Raw Probe

这是一个可以直接安装到 Overwolf 的采集应用。它不显示界面、不做统计，只把 GEP 原始消息追加写入 Overwolf 的应用数据目录。

应用本身是纯静态 HTML/JS，没有构建步骤，不需要 npm 才能运行。npm 只用于离线回放和分析。

## 数据写到哪

```text
%APPDATA%\Overwolf\<extension-uid>\captures\<sessionId>\
  meta.json
  raw.jsonl
```

应用启动后会在开发者工具控制台打印完整的数据目录。

写入使用 `overwolf.extensions.io.writeTextFile` 的追加语义，每条记录写完立即排队落盘。

## 安装方式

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

输出文件在 `dist/apex-gep-probe-0.1.0.opk`。双击可安装。未公开发布的应用仍需要开发者白名单。

OPK 的内容就是本目录的静态文件，`manifest.json` 位于压缩包根目录。

## 两种采集模式

默认模式只写本地文件，不需要任何后台进程。

如果要同时把数据镜像到本机接收器，先启动：

```powershell
npm run collector
```

应用会探测 `http://127.0.0.1:8787/health`，可用时把相同记录再发一份。接收器不可用不影响本地落盘。

## 行为

- 请求全部 19 个 Feature，注册失败会记录原始返回并最多重试 5 次。
- 监听 `onNewEvents`、`onInfoUpdates2`、`onError`，全部原样入队。
- 每 5 秒调用一次 `getInfo`，保存完整状态快照。
- 每 2 秒或队列达到 200 条时追加写入。
- 本地写入失败时保留队列并重试。队列上限 50000 条，超出后丢弃最旧记录并计数。
- 控制台不输出玩家名等完整数据。

## 可调参数

在 `background.js` 顶部：

- `COLLECTOR_URL`：可选接收器地址。
- `FLUSH_INTERVAL_MS`：写入间隔。
- `FLUSH_BATCH_SIZE`：单批条数。
- `SNAPSHOT_INTERVAL_MS`：快照间隔。
- `MAX_QUEUE_SIZE`：内存队列上限。

## 已知限制

- 应用内写入依赖 `FileSystem` 权限，首次加载可能弹权限确认。
- 应用数据目录由 Overwolf 分配，换机器或重装后路径可能变化。
- `localization` 是否真实存在尚未验证，注册失败属于预期情况之一。
- 图标是占位图，正式使用前应替换。
