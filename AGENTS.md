# 仓库协作说明

本项目标识为 `APEX-GEP-TRACKER-RESEARCH-2026`，目标是研究并实现个人自用的 Apex Legends 中文战绩分析工具。

## 回答语言

使用中文回答。

## 当前阶段

第一阶段「数据采集能力验证」。采集探针与离线解析管线已实现，真实游戏数据尚未采集。

## 必须遵守的原则

1. 只使用 Overwolf 官方 GEP 接口。不读取游戏内存，不注入，不修改游戏文件。
2. 原始数据优先。任何统计结果都必须能从 `raw.jsonl` 重算。
3. 未知字段原样保留，不因为看不懂而丢弃。
4. 文档字段不等于运行时字段。涉及真实字段的结论必须注明是官方文档、接口样例还是实测。
5. 不编造事件、字段、样例仓库或 API。
6. 不把包含玩家昵称、平台 ID 的采集数据提交到 Git。
7. 个人自用，不投入商店审核与商业化相关工作。

## 常用命令

```powershell
npm install
npm test
npx tsc --noEmit
npm run fixture
npm run replay -- fixtures/demo-session.raw.jsonl
npm run e2e
npm run collector
npm run check
```

## 目录职责

- `overwolf-app/`：Overwolf 后台探针，纯静态文件，直接加载或打包为 OPK，不需要构建。
- `src/gep/`：GEP 消息解析。
- `src/domain/`：对局状态机。
- `src/stats/`：统计与累计值差值。
- `src/collector/`：本机接收器。
- `src/cli/`：接收器与回放入口。
- `tests/`：自动化测试，使用 `node:test`。
- `docs/phase1/`：研究、字段清单、测试计划、数据策略与交接文档。
- `fixtures/`：合成样例，字段形状来自官方文档。

## 修改约定

- 核心代码直接由 Node 24 执行 TypeScript，不使用 `enum`、`namespace` 或参数属性。
- 新增或修改字段解析时，同时更新测试和 `docs/phase1/01-字段清单.md`。
- 新增采集行为时，同时更新 `docs/phase1/02-测试计划.md` 和 `docs/phase1/04-数据留存与统计策略.md`。
- 每次提交前运行 `npm test` 与 `npx tsc --noEmit`。
- 修改探针后运行 `npm run opk`，确认 OPK 能生成且 `manifest.json` 位于压缩包根目录。
- 修改应用后先提升 `overwolf-app/manifest.json` 的版本号，再打包，否则 Overwolf 不会覆盖安装。
- 不要把 `captures/`、`node_modules/`、日志文件提交到仓库。

## 新会话入口

先读 `docs/phase1/05-会话交接.md`，其中记录了当前状态、已验证内容、未验证风险和下一步操作。实际使用步骤见 `docs/USAGE.md`。
