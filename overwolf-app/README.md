# Apex GEP Raw Probe

这是一个只做原始采集的 Overwolf 后台应用。它不显示界面、不做统计，只把 GEP 消息转发给本机接收器。

## 运行前提

- Windows，已安装 Overwolf 客户端。
- Overwolf 账号已加入开发者白名单。
- 本机已启动接收器：`npm run collector`。
- 游戏内 Obituaries 已开启。

## 加载方式

1. 启动接收器，默认监听 `http://127.0.0.1:8787`。
2. 打开 Overwolf 设置，进入 Support，打开 Development options。
3. 选择 Load unpacked，指向本目录 `overwolf-app`。
4. 启动 Steam 版 Apex。
5. 对局结束后检查 `captures/<sessionId>/raw.jsonl`。

## 行为说明

- 请求全部 19 个 Feature，注册失败会记录原始返回并重试最多 5 次。
- 监听 `onNewEvents`、`onInfoUpdates2`、`onError`，全部原样入队。
- 每 5 秒调用一次 `getInfo`，保存完整状态快照。
- 每 2 秒或队列达到 200 条时向接收器批量发送。
- 接收器不可用时保留在内存中继续重试，队列上限 50000 条，超过后丢弃最旧记录并计数。
- 控制台不输出玩家名等完整数据。

## 可调参数

在 `background.js` 顶部：

- `COLLECTOR_URL`：接收器地址。
- `FLUSH_INTERVAL_MS`：发送间隔。
- `FLUSH_BATCH_SIZE`：单批条数。
- `SNAPSHOT_INTERVAL_MS`：快照间隔。
- `MAX_QUEUE_SIZE`：内存队列上限。

## 已知限制

- 接收器未启动时，数据只存在内存里，Overwolf 退出会丢失。
- 首次注册可能返回部分 Feature，未注册成功的字段不会产生数据。
- `localization` 是否真实存在尚未验证，注册失败属于预期情况之一。
