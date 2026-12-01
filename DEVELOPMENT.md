# 开发与运行说明

## 环境

- Node.js 24 或更高版本。核心代码直接由 Node 执行 TypeScript，无需构建步骤。
- 可选：安装依赖后运行类型检查。

```powershell
npm install
npm test
npx tsc --noEmit
npm run check
```

## 已实现组件

| 组件 | 路径 | 说明 |
| --- | --- | --- |
| Overwolf 探针 | `overwolf-app/` | 后台页，采集全部 Feature 与周期快照 |
| 本机接收器 | `src/collector/server.ts` | 接收 NDJSON，按会话写 `raw.jsonl` 与 `meta.json` |
| GEP 解析 | `src/gep/` | 解析事件、Info、`getInfo` 快照与二次 JSON 字符串 |
| 对局状态机 | `src/domain/match.ts` | 对局起止、模式、地图、队伍、名单、战斗计数 |
| 统计 | `src/stats/aggregate.ts` | 生涯、赛季、英雄、武器、累计值差值 |
| 回放 CLI | `src/cli/replay.ts` | 从原始 JSONL 重建报告 |

## 不需要游戏即可验证的部分

```powershell
# 单元测试
npm test

# 生成合成样例（字段形状来自官方文档，数值为合成）
npm run fixture

# 回放样例
npm run replay -- fixtures/demo-session.raw.jsonl

# 端到端：启动接收器、发送样例、读取落盘文件、回放
npm run e2e
```

`npm run e2e` 会输出一个摘要，包含对局数、击杀、伤害、名单人数、击杀信息流条数、排名、队友数以及赛季累计差值。

## 真实采集流程

1. 直接用 Overwolf 加载 `overwolf-app`，或安装 `dist` 下的 `.opk`。应用本身不需要 npm，也没有构建步骤。
2. 首次启动会弹出目录设置窗口，点「选择目录」选数据盘目录，测试写入后保存。也可以按 `Ctrl+Shift+F9` 重新打开。
3. 保存后重启应用。打开开发者工具，在控制台确认 `data directory`。
4. 确认游戏内 Obituaries 已开启。
5. 启动 Steam 版 Apex，正常进行对局。
6. 对局结束后，到设置窗口选择的目录取数据，例如 `D:\ApexGEPData\captures\<sessionId>`。
7. 回放。

```powershell
npm run replay -- "D:\ApexGEPData\captures\<sessionId>"
```

回放命令同时支持单个 `.jsonl` 文件、包含 `chunk-*.jsonl` 的会话目录，以及 `.jsonl.gz` 压缩文件。

数据目录可以在首次启动时选择，也会保存在应用本地。也可以提前修改 `overwolf-app/config.js` 的 `dataDir` 作为默认值。写入失败会自动回退到 Overwolf appData。

OPK 双击安装后，应用文件会解压到 `%LOCALAPPDATA%\Overwolf\Extensions\<extension-uid>\<version>`。仓库里的 `overwolf-app` 源目录不参与运行，原 `.opk` 文件也可以保留在原地。

如果需要同时镜像一份到仓库的 `captures/`，先启动接收器，再加载应用。接收器不可用不影响应用自身落盘。

```powershell
npm run collector
```

## 打包 OPK

```powershell
npm run opk
```

或直接执行：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/package-opk.ps1
```

输出 `dist/apex-gep-probe-0.2.0.opk`。打包只是把 `overwolf-app` 的静态文件压缩并把扩展名改为 `.opk`，不编译、不安装依赖。

## 当前验证边界

- 已验证：消息信封解析、JSON 字符串二次解析、对局状态机、统计提取、累计值差值、接收器落盘、回放。
- 未验证：Overwolf 运行时加载、`setRequiredFeatures` 的真实返回、Steam 版 Apex 的字段形态、事件丢失与延迟。
- 未验证部分必须在装有 Overwolf 与 Apex 的 Windows 机器上执行，云端环境无法替代。
