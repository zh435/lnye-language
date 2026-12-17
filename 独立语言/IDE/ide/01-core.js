/* ============================================================
 * 01 · 核心：引用、状态、存储、主题、图标、小工具
 * ============================================================ */

const LNYE = globalThis.LNYE;

const $  = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

function 转义(文本) {
  return String(文本 == null ? '' : 文本)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* ---------- localStorage 封装（被禁用时自动降级为内存） ---------- */
const 存储 = {
  前缀: 'lnye_ide_v1_',
  取(键, 默认值) {
    try {
      const v = localStorage.getItem(this.前缀 + 键);
      return v === null ? 默认值 : JSON.parse(v);
    } catch (e) { return 默认值; }
  },
  存(键, 值) {
    try { localStorage.setItem(this.前缀 + 键, JSON.stringify(值)); return true; }
    catch (e) { return false; }
  }
};

/* ---------- 图标（16×16 / 24×24 内联 SVG） ---------- */
const 图标 = {
  explorer: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h6"/></svg>',
  search:   '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>',
  outline:  '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h11M4 18h14"/></svg>',
  designer: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><rect x="6.5" y="6.5" width="7" height="7" rx="1"/><path d="M10.5 13.5h7v4h-7z"/></svg>',
  run:      '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none"/></svg>',
  stop:     '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" stroke="none"/></svg>',
  gear:     '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3.2M12 18.8V22M2 12h3.2M18.8 12H22M4.9 4.9l2.3 2.3M16.8 16.8l2.3 2.3M19.1 4.9l-2.3 2.3M7.2 16.8l-2.3 2.3"/></svg>',
  theme:    '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" stroke="none"/></svg>',
  preview:  '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  split:    '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/></svg>',
  close:    '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg>',
  plus:     '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  refresh:  '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
  upload:   '<svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/></svg>',
  trash:    '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  file:     '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/></svg>',
  folder:   '<svg viewBox="0 0 24 24"><path d="M3 6h7l2 2h9v11H3z"/></svg>',
  clear:    '<svg viewBox="0 0 24 24"><path d="M4 4l16 16M20 4L4 20"/></svg>',
  error:    '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.4v.6"/></svg>',
  chevron:  '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M9 5l7 7-7 7z"/></svg>',
  chevronDown: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M5 9l7 7 7-7z"/></svg>',
  play:     '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none"/></svg>'
};

function 填图标(root) {
  $$('[data-ico]', root || document).forEach(el => {
    const n = el.getAttribute('data-ico');
    if (图标[n]) el.innerHTML = 图标[n];
  });
}

/* ---------- 全局状态 ---------- */
const 默认设置 = { 字号: 14, 自动保存: true, 补全: true, 悬停: true, 当前行高亮: true };

const 状态 = {
  文件: {},            // 路径 → 文本（工作区虚拟文件）
  标签: [],            // 打开的标签
  活动: null,          // 当前文件路径
  脏: {},              // 路径 → 是否未保存到本地存储
  主题: 存储.取('主题', 'jade'),
  设置: Object.assign({}, 默认设置, 存储.取('设置', {}) || {}),
  面板: 'output',
  面板开: false,
  设计器开: false,
  移动视图: 'code',
  活动视图: 'explorer',
  诊断: {},            // 文件路径 → {名称, 信息, 行} | null
  选中: null,          // 设计器选中路径（数字数组）
  缩放: 1,
  分区比例: 存储.取('分区比例', 0.42),
  运行中: false,
  折叠: 存储.取('折叠', {}),
  最近预览: null       // { 文件, 文本, html列表 }
};

/* ---------- 主题（三套：墨玉深空 / 宣纸朱砂 / 霓虹玻璃） ---------- */
const 主题名 = { jade: '墨玉深空', paper: '宣纸朱砂', glass: '霓虹玻璃' };
const 主题序 = ['jade', 'paper', 'glass'];
const 主题旧名映射 = { dark: 'jade', light: 'paper', hc: 'glass' };

function 规范主题(t) {
  if (主题旧名映射[t]) t = 主题旧名映射[t];
  return 主题序.indexOf(t) >= 0 ? t : 'jade';
}

function 设置主题(t) {
  t = 规范主题(t);
  状态.主题 = t;
  document.documentElement.setAttribute('data-theme', t);
  try { document.documentElement.style.colorScheme = (t === 'paper') ? 'light' : 'dark'; } catch (e) {}
  存储.存('主题', t);
  const b = $('#btn-theme');
  if (b) b.title = '当前主题：' + 主题名[t] + '（点击切换：墨玉深空 → 宣纸朱砂 → 霓虹玻璃）';
  const sel = $('#set-theme');
  if (sel && sel.value !== t) sel.value = t;
}

function 循环主题() {
  设置主题(主题序[(主题序.indexOf(规范主题(状态.主题)) + 1) % 主题序.length]);
  提示('主题：' + 主题名[状态.主题]);
}

/* ---------- 字号 / 行高 / 字宽 ---------- */
let 字宽 = 7.8;

function 量字宽() {
  let s = $('#measure-span');
  if (!s) {
    s = document.createElement('span');
    s.id = 'measure-span';
    s.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;left:-9999px;top:0;font-family:var(--mono);font-size:var(--fs)';
    s.textContent = 'MMMMMMMMMM';
    document.body.appendChild(s);
  }
  let w = 0;
  try { w = s.getBoundingClientRect().width / 10; } catch (e) { w = 0; }
  字宽 = w > 2 ? w : 7.8;
}

function 取行高() {
  let v = 0;
  try { v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lh')); } catch (e) { v = 0; }
  return v > 6 ? v : 21;
}

function 应用字号(fs) {
  fs = Math.max(10, Math.min(28, Number(fs) || 14));
  状态.设置.字号 = fs;
  document.documentElement.style.setProperty('--fs', fs + 'px');
  document.documentElement.style.setProperty('--lh', Math.round(fs * 1.5) + 'px');
  存储.存('设置', 状态.设置);
  量字宽();
  if (状态.活动) { 重新渲染编辑器(); }
  const el = $('#sb-font'); if (el) el.textContent = fs + 'px';
}

function 应用设置() {
  document.documentElement.style.setProperty('--fs', 状态.设置.字号 + 'px');
  document.documentElement.style.setProperty('--lh', Math.round(状态.设置.字号 * 1.5) + 'px');
  量字宽();
}

/* ---------- toast ---------- */
function 提示(文字, 类) {
  const box = $('#toasts');
  if (!box) return;
  const d = document.createElement('div');
  d.className = 'toast' + (类 ? ' ' + 类 : '');
  d.textContent = 文字;
  box.appendChild(d);
  setTimeout(() => {
    d.style.opacity = '0'; d.style.transition = 'opacity .25s';
    setTimeout(() => { try { d.remove(); } catch (e) {} }, 280);
  }, 2600);
}

/* ---------- 通用：复制到剪贴板 ---------- */
function 复制文本(文字) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(文字).then(() => 提示('已复制到剪贴板', 'ok'), () => 回退复制(文字));
      return;
    }
  } catch (e) {}
  回退复制(文字);
}
function 回退复制(文字) {
  try {
    const t = document.createElement('textarea');
    t.value = 文字; t.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    提示('已复制到剪贴板', 'ok');
  } catch (e) { 提示('复制失败，请手动选择文本复制', 'err'); }
}

/* ---------- 通用：下载文件 ---------- */
function 下载文件(文件名, 内容, 类型) {
  try {
    const blob = new Blob([内容], { type: 类型 || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 文件名;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 3000);
    提示('已开始下载：' + 文件名, 'ok');
  } catch (e) {
    提示('下载失败：' + (e && e.message ? e.message : e), 'err');
  }
}

/* ---------- 通用：取文件名 / 目录 ---------- */
function 基名(p) { const i = p.lastIndexOf('/'); return i < 0 ? p : p.slice(i + 1); }
function 目录名(p) { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); }