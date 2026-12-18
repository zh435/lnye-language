/*
 * LNYE 桌面版 preload：在页面脚本执行前注入 window.LNYEBridge。
 * 用同步 IPC（sendSync）精确匹配安卓 WebView 桥的契约：
 * 每个方法同步返回 JSON 字符串，项目桥 IIFE 直接 JSON.parse。
 * contextIsolation:false，与页面共享 window，因此 pickFolder 后可直接回调页面的
 * window.LNYE项目回调.onProjectsChanged（模拟安卓选完文件夹后的异步通知）。
 */
const { ipcRenderer } = require('electron');

function call(方法, ...args) {
  return ipcRenderer.sendSync('lnye:bridge', 方法, ...args);
}

window.LNYE桌面 = true;

window.LNYEBridge = {
  listProjects: function () { return call('listProjects'); },
  pickFolder: function () {
    const r = call('pickFolder');
    // 安卓端选完文件夹后会异步触发 onProjectsChanged；桌面端这里模拟同样的时序
    setTimeout(function () {
      try {
        if (window.LNYE项目回调 && typeof window.LNYE项目回调.onProjectsChanged === 'function') {
          window.LNYE项目回调.onProjectsChanged();
        }
      } catch (e) { /* 页面回调尚未就绪时忽略 */ }
    }, 80);
    return r;
  },
  removeProject: function (uri) { return call('removeProject', uri); },
  listTree: function (uri, relPath) { return call('listTree', uri, relPath); },
  readFile: function (uri, relPath) { return call('readFile', uri, relPath); },
  writeFile: function (uri, relPath, content) { return call('writeFile', uri, relPath, content); },
  createFolder: function (uri, relPath) { return call('createFolder', uri, relPath); },
  delete: function (uri, relPath) { return call('delete', uri, relPath); },
  rename: function (uri, relPath, newName) { return call('rename', uri, relPath, newName); }
};
