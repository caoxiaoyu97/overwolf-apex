# Apex 中文战绩分析器（研究阶段）

项目标识：`APEX-GEP-TRACKER-RESEARCH-2026`

当前阶段：第一阶段「数据采集能力验证」。尚未进入产品开发。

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
- [事件健康接口原始快照](docs/phase1/evidence/apex-21566-status-2026-12-01.json)

## 下一步

在安装了 Overwolf 客户端与 Steam 版 Apex 的 Windows 机器上，按测试计划构建最小探针应用（仅后台页）。探针只负责全量原始落盘与周期快照，不做统计和页面。完成至少 5 局、覆盖排位/匹配/竞技场或控制模式的采集后，用真实数据回填字段清单，并试跑一版可重算的统计缓存。

## 边界

只使用 Overwolf 官方接口。不进行内存读取、注入或修改游戏文件。实机采集数据可能包含其他玩家的昵称和平台 ID，采集与存储方案需要按最小必要原则处理。

