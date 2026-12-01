# Apex 中文战绩分析器（研究阶段）

项目标识：`APEX-GEP-TRACKER-RESEARCH-2026`

当前阶段：第一阶段「数据采集能力验证」。采集探针与离线解析管线已实现，等待实机采集。

直接安装包：[release/apex-gep-probe-0.2.0.opk](release/apex-gep-probe-0.2.0.opk)

## 当前结论

- Overwolf 官方 Apex GEP 文档页可用，Game ID 为 `21566`，文档列出 19 个 Game Feature。
- 官方 Apex 文档中的「APEX game events sample app」实际指向 `overwolf/events-sample-app`，该仓库包含 Apex 特征注册配置，但 `main` 分支最后一次提交是 2024-07-02，未覆盖文档中新增的 `player_stats`、`ring` 等特征。
- 2026-12-01 查询 Overwolf 官方事件健康接口，Apex 整体状态为 `state=1`（绿色），全部已发布特征状态为 1，`min_gep_version=316.1.5`。
- 官方文档中的部分字段说明与健康接口返回的真实样例不一致，例如 `kill` 文档写“总击杀数”，健康接口样例却包含 `victimName`。这类差异必须通过实机采集确认。
- 当前开发机未安装 Overwolf、Steam 和 Apex Legends，无法在本机完成实机验证。
- 数据策略已定：个人自用，原始数据全量留存，统计结果作为可重算的缓存，数据库与展示方式后置。

## 第一阶段交付物

- [官方资料核实记录](docs/phase1/00-官方资料核实.md)
- [真实字段清单](docs/phase1/01-字段清单.md)
- [数据采集测试计划](docs/phase1/02-测试计划.md)
- [能力结论与待决策事项](docs/phase1/03-能力结论与待决策.md)
- [数据留存与统计策略](docs/phase1/04-数据留存与统计策略.md)
- [会话交接](docs/phase1/05-会话交接.md)
- [事件健康接口原始快照](docs/phase1/evidence/apex-21566-status-2026-12-01.json)
- [开发与运行说明](DEVELOPMENT.md)
- [使用说明](docs/USAGE.md)

## 当前进展

- 已实现 Overwolf 后台探针 `overwolf-app/`，纯静态文件，可直接加载或打包为 OPK，不需要 npm 运行。探针请求全部 19 个 Feature，监听事件并每 5 秒保存完整快照。
- 探针首次启动会弹出目录设置，用 Windows 原生选择器选择数据盘目录；写入失败回退 Overwolf appData。本机接收器只作为可选镜像，不启动也能采集。
- 已实现本机接收器 `src/collector/server.ts`，按会话写入 `raw.jsonl` 与 `meta.json`，作为可选镜像。
- 已实现解析、对局状态机、生涯/赛季/英雄/武器统计与累计值差值计算。
- 已实现回放 CLI，可从原始 JSONL 重建对局报告。
- 26 个自动化测试通过，端到端示例（接收器 → 原始文件 → 回放）可重复执行，`npm run opk` 可生成安装包。
- 实机部分尚未验证，因为当前环境没有 Overwolf 与 Apex。

## 下一步

在安装了 Overwolf 客户端与 Steam 版 Apex 的 Windows 机器上加载探针，完成至少 5 局、覆盖排位/匹配/竞技场或控制模式的采集。用真实数据回填字段清单，确认 `kill` 是否带 `victimName`、`roster` 是否带 `origin_id`、是否存在 RP 字段。

## 边界

只使用 Overwolf 官方接口。不进行内存读取、注入或修改游戏文件。实机采集数据可能包含其他玩家的昵称和平台 ID，采集与存储方案需要按最小必要原则处理。
