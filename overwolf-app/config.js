// 数据目录配置。修改后重新打包或在 Overwolf 中重新加载应用。
// 留空字符串表示使用 Overwolf 的 appData 目录（通常位于 C 盘）。
// 建议使用独立数据盘目录，例如 D:/ApexGEPData。
// 注意：OPK 只是安装包，安装后应用从 Overwolf 的 Extensions 目录运行，
// 原 OPK 所在目录在运行时不可见，不能作为自动数据目录。
window.APEX_GEP_CONFIG = {
  dataDir: 'D:/ApexGEPData',
  triggerUac: false,
  collectorUrl: 'http://127.0.0.1:8787',
};
