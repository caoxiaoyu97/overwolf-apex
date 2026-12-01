# 发布包

当前版本：`0.2.0`

- `apex-gep-probe-0.2.0.opk`：可直接双击安装的 Overwolf 应用。
- `SHA256SUMS.txt`：安装包校验值。

源码以 `overwolf-app/` 为准。修改应用后先提升 `manifest.json` 的版本号，再执行 `npm run opk`，然后把新的 OPK 和校验值复制到这里。

安装后首次启动会打开数据目录设置，用原生目录选择器选择数据盘目录并点「保存并重启」。快捷键 `Ctrl+Shift+F9` 可重新打开设置。
