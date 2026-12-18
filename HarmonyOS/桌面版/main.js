/*
 * LNYE 编译器 · Windows 桌面版主进程
 *  - 独立窗口加载单文件 LNYE编译器.html（核心引擎已内联，离线可用）
 *  - 通过同步 IPC 实现与安卓 WebView 完全一致的 window.LNYEBridge 契约
 *    （项目 = 本地文件夹，listTree/readFile/writeFile/createFolder/delete/rename）
 *  - 中文菜单、导出“另存为”、窗口图标
 *  - LNYE_SMOKE=1 时加载后自动跑自检并退出（供无头 xvfb 验证）
 */
const { app, BrowserWindow, ipcMain, dialog, Menu, session } = require('electron');
const fs = require('fs');
const path = require('path');

const 应用名 = 'LNYE 编译器';
let 主窗 = null;

/* ---------------- 项目列表持久化（userData/projects.json） ---------------- */
function 项目文件路径() {
  return path.join(app.getPath('userData'), 'projects.json');
}
function 读项目() {
  try {
    const a = JSON.parse(fs.readFileSync(项目文件路径(), 'utf8'));
    return Array.isArray(a) ? a : [];
  } catch (e) { return []; }
}
function 写项目(list) {
  try { fs.writeFileSync(项目文件路径(), JSON.stringify(list, null, 2), 'utf8'); } catch (e) {}
}
function J(o) { return JSON.stringify(o); }

/* 把“项目根绝对路径 + 相对路径（/ 分隔）”解析成安全的绝对路径，防止越界 */
function 安全路径(uri, rel) {
  const 根 = path.resolve(String(uri));
  const 目标 = path.resolve(根, String(rel || ''));
  if (目标 !== 根 && !目标.startsWith(根 + path.sep)) {
    throw new Error('路径超出项目目录');
  }
  return 目标;
}

/* ---------------- 同步桥 IPC（event.returnValue 直接回 JSON 字符串） ---------------- */
ipcMain.on('lnye:bridge', function (event, 方法) {
  const args = Array.prototype.slice.call(arguments, 2);
  try {
    let r;
    switch (方法) {
      case 'listProjects':
        r = J(读项目());
        break;

      case 'pickFolder': {
        const res = dialog.showOpenDialogSync(主窗, {
          title: '选择一个文件夹作为 LNYE 项目',
          properties: ['openDirectory']
        });
        if (!res || !res.length) { r = J({ ok: false, canceled: true }); break; }
        const uri = path.resolve(res[0]);
        const name = path.basename(uri) || uri;
        const list = 读项目();
        if (!list.some(function (p) { return p.uri === uri; })) list.push({ uri: uri, name: name });
        写项目(list);
        r = J({ ok: true, project: { uri: uri, name: name } });
        break;
      }

      case 'removeProject': {
        const uri = args[0];
        写项目(读项目().filter(function (p) { return p.uri !== uri; }));
        r = J({ ok: true });
        break;
      }

      case 'listTree': {
        const 目录 = 安全路径(args[0], args[1]);
        const 条目 = fs.readdirSync(目录, { withFileTypes: true });
        const items = 条目.map(function (d) {
          const 全 = path.join(目录, d.name);
          let size = 0, mtime = 0;
          try { const st = fs.statSync(全); size = st.size; mtime = st.mtimeMs; } catch (e) {}
          return { name: d.name, dir: d.isDirectory(), size: size, mtime: mtime };
        });
        r = J({ ok: true, items: items });
        break;
      }

      case 'readFile': {
        const 全 = 安全路径(args[0], args[1]);
        r = J({ ok: true, content: fs.readFileSync(全, 'utf8') });
        break;
      }

      case 'writeFile': {
        const 全 = 安全路径(args[0], args[1]);
        fs.mkdirSync(path.dirname(全), { recursive: true });
        fs.writeFileSync(全, args[2] == null ? '' : String(args[2]), 'utf8');
        r = J({ ok: true });
        break;
      }

      case 'createFolder': {
        fs.mkdirSync(安全路径(args[0], args[1]), { recursive: true });
        r = J({ ok: true });
        break;
      }

      case 'delete': {
        fs.rmSync(安全路径(args[0], args[1]), { recursive: true, force: true });
        r = J({ ok: true });
        break;
      }

      case 'rename': {
        const 旧 = 安全路径(args[0], args[1]);
        const 新名 = path.basename(String(args[2] || '').trim());
        if (!新名) throw new Error('新名称为空');
        const 新 = path.join(path.dirname(旧), 新名);
        fs.renameSync(旧, 新);
        r = J({ ok: true });
        break;
      }

      default:
        r = J({ ok: false, error: '未知桥方法：' + 方法 });
    }
    event.returnValue = r;
  } catch (e) {
    event.returnValue = J({ ok: false, error: String((e && e.message) || e) });
  }
});

/* ---------------- 菜单 ---------------- */
function 点页面(选择器) {
  if (!主窗) return;
  主窗.webContents.executeJavaScript(
    '(function(){var e=document.querySelector(' + JSON.stringify(选择器) + ');if(e)e.click();})()'
  ).catch(function () {});
}

function 建菜单() {
  const 模板 = [
    {
      label: '文件',
      submenu: [
        { label: '打开 .lnye 文件…', accelerator: 'Ctrl+O', click: function () { 点页面('#打开'); } },
        { label: '保存（写回项目文件）', accelerator: 'Ctrl+S', click: function () { 点页面('#保存'); } },
        { label: '导出 .lnye 源码…', accelerator: 'Ctrl+Shift+S', click: function () { 点页面('#导出'); } },
        { type: 'separator' },
        { label: '退出', role: 'quit' }
      ]
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', role: 'undo' },
        { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' },
        { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' },
        { label: '全选', role: 'selectAll' }
      ]
    },
    {
      label: '视图',
      submenu: [
        { label: '重新加载', accelerator: 'Ctrl+R', role: 'reload' },
        { label: '强制刷新', accelerator: 'Ctrl+Shift+R', role: 'forceReload' },
        { type: 'separator' },
        { label: '放大', role: 'zoomIn' },
        { label: '缩小', role: 'zoomOut' },
        { label: '恢复缩放', role: 'resetZoom' },
        { type: 'separator' },
        { label: '全屏', role: 'togglefullscreen' },
        { label: '开发者工具', role: 'toggleDevTools' }
      ]
    },
    {
      label: '帮助',
      submenu: [
        { label: '使用手册', click: function () { 点页面('#手册按钮'); } },
        {
          label: '关于 LNYE',
          click: function () {
            dialog.showMessageBox(主窗, {
              type: 'info',
              title: '关于',
              message: 'LNYE 玲语言编译器 v0.7（桌面版）',
              detail: 'LAIN 玲音集团 · 领樾科技\n双语法中文编程语言：中文块 + 标准 HTML，可混用。\n核心引擎已内联，离线可用。'
            });
          }
        }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(模板));
}

/* ---------------- 导出下载：弹“另存为”（必须在 app ready 之后取 defaultSession） ---------------- */
function 绑定下载() {
  session.defaultSession.on('will-download', function (event, item) {
    const 建议名 = item.getFilename() || 'lnye.lnye';
    const p = dialog.showSaveDialogSync(主窗, { title: '保存到', defaultPath: 建议名 });
    if (p) item.setSavePath(p);
    else item.cancel();
  });
}

/* ---------------- 窗口 ---------------- */
function 建窗() {
  主窗 = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 600,
    title: 应用名,
    backgroundColor: '#eef1f6',
    icon: path.join(__dirname, 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: false,
      nodeIntegration: true,
      sandbox: false
    }
  });
  主窗.loadFile(path.join(__dirname, 'LNYE编译器.html'));
  主窗.on('closed', function () { 主窗 = null; });

  if (process.env.LNYE_SMOKE) 跑冒烟();
}

/* ---------------- 无头冒烟自检 ---------------- */
function 跑冒烟() {
  主窗.webContents.once('did-finish-load', function () {
    setTimeout(function () {
      主窗.webContents.executeJavaScript(`(async function () {
        const out = {};
        out.有LNYE = !!(window.LNYE && window.LNYE.编译);
        out.有桥 = !!(window.LNYEBridge && typeof window.LNYEBridge.listProjects === 'function');
        try { out.项目列表 = window.LNYEBridge.listProjects(); } catch (e) { out.项目列表 = 'ERR:' + e.message; }
        try {
          const r = window.LNYE.编译('<div>{ 文字="桌面冒烟" }</div>');
          out.编译 = r.类型 + ':' + ((r.html || '').indexOf('桌面冒烟') >= 0);
        } catch (e) { out.编译 = 'ERR:' + e.message; }
        const fb = document.querySelector('.ab-btn[data-ab="文件"]');
        out.文件按钮可见 = fb ? (getComputedStyle(fb).display !== 'none') : false;
        out.手册节数 = document.querySelectorAll('#手册层 .m-nav a').length;
        out.标题 = document.title;
        try {
          const uri = '/tmp/lnye-bridge-test';
          const B = window.LNYEBridge;
          const w1 = JSON.parse(B.writeFile(uri, '首页.lnye', '// 你好 <div>{ 文字="x" }</div>'));
          const cf = JSON.parse(B.createFolder(uri, '子目录'));
          const t1 = JSON.parse(B.listTree(uri, ''));
          const n1 = (t1.items || []).map(function (i) { return i.name + ':' + (i.dir ? 'D' : 'F'); }).sort();
          const rd = JSON.parse(B.readFile(uri, '首页.lnye'));
          const rn = JSON.parse(B.rename(uri, '首页.lnye', '主页.lnye'));
          const t2 = JSON.parse(B.listTree(uri, ''));
          const n2 = (t2.items || []).map(function (i) { return i.name; }).sort();
          const dd = JSON.parse(B.delete(uri, '子目录'));
          const df = JSON.parse(B.delete(uri, '主页.lnye'));
          out.桥 = { write: w1.ok, mkdir: cf.ok, tree1: n1, read: rd.ok && rd.content.indexOf('你好') >= 0, rename: rn.ok, tree2: n2, delDir: dd.ok, delFile: df.ok };
        } catch (e) { out.桥 = 'ERR:' + e.message; }
        return JSON.stringify(out);
      })()`).then(function (s) {
        console.log('SMOKE_RESULT ' + s);
        app.quit();
      }).catch(function (e) {
        console.log('SMOKE_ERROR ' + (e && e.message));
        app.quit();
      });
    }, 900);
  });
}

app.whenReady().then(function () {
  绑定下载();
  建菜单();
  建窗();
  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) 建窗();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});
