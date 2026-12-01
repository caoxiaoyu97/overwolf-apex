# 使用说明

面向回家后直接使用的步骤。当前版本只做原始采集与离线回放，不含页面与数据库。

## 1. 准备

- Windows 10/11。
- 安装 Overwolf 客户端。
- Overwolf 账号加入开发者白名单，否则无法加载未发布应用或安装自制 OPK。
- Steam 版 Apex Legends。
- Node.js 24 或更高版本，仅用于打包和离线分析。

## 2. 生成 OPK

仓库的 `release/` 目录已经附带 `apex-gep-probe-0.2.0.opk`，可以直接双击安装，不需要先执行 npm。若要重新打包：

```powershell
git clone https://github.com/caoxiaoyu97/overwolf-apex.git
cd overwolf-apex
npm install
npm test
npm run opk
```

输出：

```text
dist/apex-gep-probe-0.2.0.opk
```

校验发布包：

```powershell
Get-FileHash .\release\apex-gep-probe-0.2.0.opk -Algorithm SHA256
```

## 3. 安装并设置数据目录

1. 双击 OPK，或按 Overwolf 官方方式加载 `overwolf-app` 为 unpacked 应用。
2. 首次启动会弹出「选择采集数据目录」。
3. 点「选择目录」，选择数据盘目录，例如 `D:\ApexGEPData`。
4. 点「测试写入」，确认目录可写。
5. 点「保存并重启」。如果重启按钮不可用，再手动重启应用。
6. 之后按 `Ctrl+Shift+F9` 可以重新打开设置。

如果目标目录不可写，应用会回退到 Overwolf appData，并在控制台提示。

## 4. 开始采集

1. 确认游戏内 Obituaries（讣告）已开启。
2. 启动 Apex，正常进行对局。
3. 数据写入：

```text
D:\ApexGEPData\captures\<sessionId>\
  meta.json
  chunk-000001.jsonl
  chunk-000002.jsonl
```

4. 对局结束后等待几秒再关闭游戏，确保尾随事件落盘。

## 5. 查看结果

摘要模式：

```powershell
npm run replay -- "D:\ApexGEPData\captures\<sessionId>" --summary
```

回放支持单个 `.jsonl` 文件、会话目录和 `.jsonl.gz` 压缩文件。

完整 JSON：

```powershell
npm run replay -- "D:\ApexGEPData\captures\<sessionId>"
```

同时导出 CSV：

```powershell
npm run replay -- "D:\ApexGEPData\captures\<sessionId>" --summary --csv matches.csv
```

CSV 每局一行，包含模式、地图、排名、胜负、击杀、击倒、助攻、事件伤害、官方伤害、队伍击杀、名单人数、击杀信息流、英雄和最终武器。

摘要包含每局模式、地图、排名、击杀、击倒、助攻、事件伤害、官方累计伤害、名单人数、击杀信息流、最终武器和赛季累计差值。

## 6. 常见问题

### 没有弹出设置窗口

- 应用可能还没有启动。启动 Apex 或从 Overwolf 启动该应用。
- 按 `Ctrl+Shift+F9` 手动打开。
- 如果游戏全屏遮住了窗口，用 Alt+Tab 找一下。
- 如果之前保存过设置，窗口不会再自动弹出。

### 没有数据文件

- 检查 Overwolf 开发者工具控制台是否有 `setRequiredFeatures` 失败。
- 检查 Overwolf 与 Apex 是否以相同权限级别运行。
- 检查所选目录是否可写，或是否已回退到 appData。
- 检查 Manifest 的 `game_events` 是否包含 `21566`。

### `kill_feed` 没有数据

游戏内 Obituaries 必须开启。开启后在下一局生效。

### 事件伤害和官方伤害不一致

- 事件伤害是本地玩家逐次 `damage` 事件之和。
- 官方 `totalDamageDealt` 包含护甲伤害，通常更高。
- 两列都保留，便于对照。

### 没有 `match_summary` 或排名字段

`match_summary` 在对局结束后下发。若仍未出现，可能是当前模式不支持，或对局没有正常结束。

### 重新安装 OPK 没有更新

Overwolf 按版本号判断更新。修改应用后先提升 `manifest.json` 的 `meta.version`，再重新打包。

## 7. 数据说明

- 原始数据包含其他玩家的昵称与平台 ID，只保存在本机。
- 不要把 `captures/` 提交到 Git。
- 仓库里的 `fixtures/` 是合成样例，不含真实玩家数据。
