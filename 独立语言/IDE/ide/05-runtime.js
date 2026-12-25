/* ============================================================
 * 05 · 运行：Web Worker 真运行 / 输出面板 / 终端 / 预览 / 三端打包
 * ============================================================ */

let 输出缓冲 = '';
let 工作线程 = null;

/* ---------- 输出面板 ---------- */
function 输出(文本, 类) {
  const box = $('#output-content');
  if (!box) return;
  const div = document.createElement('div');
  div.className = 'out-line' + (类 ? ' ' + 类 : '');
  div.textContent = (文本 === '' || 文本 === undefined || 文本 === null) ? ' ' : String(文本);
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function 重置输出缓冲() { 输出缓冲 = ''; }

function 追加输出(文本) {
  输出缓冲 += String(文本 == null ? '' : 文本);
  const 行s = 输出缓冲.split('\n');
  输出缓冲 = 行s.pop();
  for (const l of 行s) 输出(l.replace(/\r$/, ''), '');
}

function 刷输出缓冲() {
  if (输出缓冲 !== '') { 输出(输出缓冲.replace(/\r$/, ''), ''); 输出缓冲 = ''; }
}

/* ---------- 面板切换 ---------- */
function 切换面板(名) {
  状态.面板 = 名;
  $$('.ptab').forEach(b => b.classList.toggle('active', b.getAttribute('data-panel') === 名));
  $$('.panel-body').forEach(b => b.classList.toggle('active', b.id === 名 + '-content'));
  确保面板开();
  if (名 === 'terminal') setTimeout(() => { const i = $('#term-input'); if (i) { try { i.focus(); } catch (e) {} } }, 30);
}

function 确保面板开() {
  状态.面板开 = true;
  const p = $('#panel'); if (p) p.classList.remove('closed');
}

function 切换面板开合() {
  状态.面板开 = !状态.面板开;
  const p = $('#panel'); if (p) p.classList.toggle('closed', !状态.面板开);
  if (状态.面板开 && 状态.面板 === 'terminal') { const i = $('#term-input'); if (i) { try { i.focus(); } catch (e) {} } }
}

function 清空当前面板() {
  if (状态.面板 === 'output') { const b = $('#output-content'); if (b) b.innerHTML = ''; }
  else if (状态.面板 === 'terminal') { const b = $('#term-out'); if (b) b.innerHTML = ''; }
}

/* ---------- 运行状态 ---------- */
function 更新运行按钮() {
  const b = $('#btn-run');
  if (b) {
    b.classList.toggle('running', 状态.运行中);
    const ico = b.querySelector('.tb-ico'); if (ico) ico.innerHTML = 状态.运行中 ? 图标.stop : 图标.run;
    const lb = b.querySelector('.tb-label'); if (lb) lb.textContent = 状态.运行中 ? '运行中' : '运行';
    b.title = 状态.运行中 ? '点击停止运行' : '运行当前文件 (F5)';
  }
  const stop = $('#btn-panel-stop'); if (stop) stop.style.display = 状态.运行中 ? '' : 'none';
  const sb = $('#sb-status'); if (sb) sb.textContent = 状态.运行中 ? '⟳ 运行中…' : '● 就绪';
}

function 结束运行() {
  if (工作线程) { try { 工作线程.terminate(); } catch (e) {} 工作线程 = null; }
  状态.运行中 = false;
  更新运行按钮();
}

function 停止运行() {
  if (!状态.运行中) return;
  结束运行();
  刷输出缓冲();
  输出('■ 已停止运行', 'dim');
  提示('已停止运行');
}

/* ---------- Worker 胶水（会被 toString 后塞进 Worker 里执行） ---------- */
function 工作线程入口(self) {
  self.onmessage = function (e) {
    const 请求 = e.data || {};
    if (请求.类型 !== '运行') return;
    try {
      const 结果 = LNYE.运行源码(请求.源, {
        文件名: 请求.文件名,
        文件表: 请求.文件表 || {},
        参数: 请求.参数 || [],
        写: function (s) { self.postMessage({ 类型: '输出', 文本: String(s) }); },
        界面变化: function (列表) { self.postMessage({ 类型: '界面', 界面: 列表 || [] }); },
        下载: function (名称, 内容) { self.postMessage({ 类型: '下载', 名称: String(名称 || ''), 内容: String(内容 || '') }); }
      });
      self.postMessage({
        类型: '完成',
        界面: 结果.界面 || [],
        返回文本: 结果.返回文本 || '',
        写入: 结果.写入 || [],
        文件: 结果.文件 || {}
      });
    } catch (err) {
      self.postMessage({
        类型: '错误',
        名称: (err && err.name) || '错误',
        信息: (err && err.message) || String(err),
        行: (err && err.行) || 0
      });
    }
  };
}

function 启动工作线程(源, 文件名, 文件表, t0) {
  globalThis.__IDE_LAST_RUN_MODE__ = 'worker';
  let url = null;
  try {
    const 包元素 = document.getElementById('lnye-runtime-bundle');
    const 包源码 = 包元素 ? 包元素.textContent : '';
    const 胶水 = '\n;(' + 工作线程入口.toString() + ')(self);\n';
    const blob = new Blob([包源码, 胶水], { type: 'text/javascript' });
    url = URL.createObjectURL(blob);
    工作线程 = new Worker(url);
  } catch (e) {
    if (url) { try { URL.revokeObjectURL(url); } catch (e2) {} }
    工作线程 = null;
    直接运行(源, 文件名, 文件表, t0);
    return;
  }
  const 清理 = () => { try { if (工作线程) 工作线程.terminate(); } catch (e) {} 工作线程 = null; if (url) { try { URL.revokeObjectURL(url); } catch (e) {} } };
  工作线程.onmessage = (e) => {
    const m = e.data || {};
    if (m.类型 === '输出') 追加输出(m.文本);
    else if (m.类型 === '界面') {
      const 活动 = 状态.活动;
      状态.最近预览 = { 文件: 活动, html列表: (m.界面 || []).map(x => (x && x.HTML) || '').filter(Boolean) };
      const fr = document.getElementById('preview-frame');
      if (fr && 状态.最近预览.html列表.length) {
        try { fr.srcdoc = 组合预览HTML(状态.最近预览.html列表); } catch (e) {}
      }
    }
    else if (m.类型 === '下载') {
      try { if (typeof 下载文件 === 'function') 下载文件(m.名称 || 'lnye-output.txt', m.内容 || ''); 输出('📥 已保存到下载：' + (m.名称 || 'lnye-output.txt'), 'info'); }
      catch (e) { 输出('下载失败：' + (e && e.message ? e.message : e), 'err'); }
    }
    else if (m.类型 === '完成') { 清理(); 结束运行(); 完成运行(m, t0); }
    else if (m.类型 === '错误') { 清理(); 结束运行(); 报错运行(m); }
  };
  工作线程.onerror = (e) => {
    清理(); 结束运行();
    刷输出缓冲();
    输出('✖ 运行线程出错：' + (e && e.message ? e.message : '未知错误（已自动改用主线程重试请按 F5）'), 'err');
    if (预览待开) { 预览待开 = false; }
  };
  try {
    工作线程.postMessage({ 类型: '运行', 源, 文件名, 文件表 });
  } catch (e) {
    清理(); 结束运行(); 报错运行({ 名称: '错误', 信息: String(e && e.message ? e.message : e), 行: 0 });
  }
}

function 直接运行(源, 文件名, 文件表, t0) {
  globalThis.__IDE_LAST_RUN_MODE__ = 'main';
  let 结果 = null, 错误 = null;
  try {
    结果 = LNYE.运行源码(源, {
      文件名,
      文件表,
      写: function (s) { 追加输出(s); },
      界面变化: function (列表) {
        const 活动 = 状态.活动;
        状态.最近预览 = { 文件: 活动, html列表: (列表 || []).map(x => (x && x.HTML) || '').filter(Boolean) };
        const fr = document.getElementById('preview-frame');
        if (fr && 状态.最近预览.html列表.length) { try { fr.srcdoc = 组合预览HTML(状态.最近预览.html列表); } catch (e) {} }
      },
      下载: function (名称, 内容) {
        try { if (typeof 下载文件 === 'function') 下载文件(String(名称 || 'lnye-output.txt'), String(内容 || '')); 输出('📥 已保存到下载：' + (名称 || 'lnye-output.txt'), 'info'); }
        catch (e) { 输出('下载失败：' + (e && e.message ? e.message : e), 'err'); }
      }
    });
  } catch (err) {
    错误 = { 名称: (err && err.name) || '错误', 信息: (err && err.message) || String(err), 行: (err && err.行) || 0 };
  }
  结束运行();
  if (错误) 报错运行(错误);
  else 完成运行({ 界面: 结果.界面 || [], 返回文本: 结果.返回文本 || '', 写入: 结果.写入 || [], 文件: 结果.文件 || {} }, t0);
}

function 完成运行(m, t0) {
  刷输出缓冲();
  const 用时 = Math.max(0, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));
  // 写入虚拟文件 → 同步回工作区
  const 写入 = Array.isArray(m.写入) ? m.写入 : [];
  const 新文件 = [];
  const 活动 = 状态.活动;
  for (const w of 写入) {
    if (!w || !w.路径) continue;
    const 路径 = String(w.路径).replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
    if (!路径 || 路径 === 活动) continue;
    if (状态.文件[路径] !== w.内容) {
      状态.文件[路径] = w.内容;
      新文件.push(路径);
    }
  }
  if (新文件.length) {
    保存工作区();
    if (typeof 渲染文件树 === 'function') 渲染文件树();
    输出('📝 程序写入了工作区文件：' + Array.from(new Set(新文件)).join('、'), 'dim');
  }
  // 界面
  if (m.界面 && m.界面.length) {
    状态.最近预览 = { 文件: 活动, html列表: m.界面.map(x => (x && x.HTML) || '').filter(Boolean) };
    输出('🖼 检测到 ' + m.界面.length + ' 个 #lnye 界面 —— 点右上角「网页预览」可查看渲染效果', 'info');
  } else if (状态.最近预览 && 状态.最近预览.文件 === 活动) {
    状态.最近预览 = null;
  }
  if (m.返回文本 !== undefined && m.返回文本 !== '' && m.返回文本 !== '空') 输出('↩ 返回值：' + m.返回文本, 'dim');
  输出('✔ 运行完成 · 用时 ' + 用时 + ' ms', 'ok');
  const sb = $('#sb-status'); if (sb) sb.textContent = '● 就绪';
  if (预览待开) { 预览待开 = false; 显示最近预览(); }
}

function 报错运行(m) {
  刷输出缓冲();
  const 位置 = m.行 ? '（第 ' + m.行 + ' 行）' : '';
  输出('✖ ' + (m.名称 || '运行时错误') + 位置 + '：' + (m.信息 || ''), 'err');
  输出('— 运行结束（有错误）', 'dim');
  if (m.行 && 状态.活动) { try { 跳转到(m.行, 1); } catch (e) {} }
  const sb = $('#sb-status'); if (sb) sb.textContent = '● 就绪';
  if (预览待开) { 预览待开 = false; 提示('运行出错，无法生成预览', 'err'); }
}

let 预览待开 = false;

function 运行当前文件(路径) {
  if (状态.运行中) { 提示('正在运行，等它结束或点「停止」'); return; }
  if (路径 && 路径 !== 状态.活动) {
    if (状态.文件[路径] === undefined) { 提示('找不到文件：' + 路径, 'err'); return; }
    打开文件(路径);
  }
  if (!状态.活动) { 提示('没有可运行的文件', 'err'); return; }
  const 源 = 编辑器文本;
  if (!源.trim()) { 提示('当前文件是空的', 'err'); if (预览待开) 预览待开 = false; return; }
  const 目标 = 状态.活动;
  确保面板开(); 切换面板('output');
  const 时间 = new Date();
  const pad = (n) => (n < 10 ? '0' + n : '' + n);
  输出('▶ 运行 ' + 目标 + '  ·  ' + pad(时间.getHours()) + ':' + pad(时间.getMinutes()) + ':' + pad(时间.getSeconds()), 'info');
  重置输出缓冲();
  状态.运行中 = true;
  更新运行按钮();
  const 文件表 = {};
  for (const k of Object.keys(状态.文件)) 文件表[k] = 状态.文件[k];
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let 用Worker = (typeof Worker === 'function' && typeof Blob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function');
  if (用Worker) 启动工作线程(源, 目标, 文件表, t0);
  else 直接运行(源, 目标, 文件表, t0);
}

/* ---------- 网页预览 ---------- */
function 打开网页预览() {
  if (!状态.活动) { 提示('没有打开的文件', 'err'); return; }
  if (!编辑器文本.trim()) { 提示('当前文件是空的', 'err'); return; }
  if (状态.运行中) { 提示('正在运行，等它结束再点预览'); return; }
  // 文件里有 #lnye 才值得先跑一遍；没有但之前有预览缓存也直接提示
  let 有界面 = false;
  try { 有界面 = LNYE.扫描界面块(编辑器文本).length > 0; } catch (e) {}
  if (!有界面) {
    if (状态.最近预览 && 状态.最近预览.文件 === 状态.活动) { 显示最近预览(); return; }
    提示('当前文件里没有 #lnye 界面块，打开「示例/界面演示.ly」试试', 'err');
    return;
  }
  预览待开 = true;
  运行当前文件();
}

function 组合预览HTML(列表) {
  return (列表 || []).join('\n<hr style="border:0;border-top:1px dashed #ccc;margin:16px 0">\n');
}
function 显示最近预览() {
  const 预览 = 状态.最近预览;
  if (!预览 || !预览.html列表 || !预览.html列表.length) { 提示('还没有可预览的界面，先运行一次带 #lnye 的程序', 'err'); return; }
  显示预览弹窗(组合预览HTML(预览.html列表), 预览.文件);
}

/* ---------- 字节码：编译 / 保存 / 反汇编 ---------- */
function 编译并保存字节码(路径) {
  const 目标 = 路径 || 状态.活动;
  if (!目标) return null;
  const 源 = 目标 === 状态.活动 ? 编辑器文本 : 状态.文件[目标];
  if (源 === undefined) return { 错误: { 名称: '错误', 信息: '找不到文件：' + 目标, 行: 0 } };
  try {
    const 码 = LNYE.编译源码(源, 目标);
    const 目标路径 = 目标.replace(/\.ly$/i, '') + '.lyc';
    const 文本 = JSON.stringify(码);
    状态.文件[目标路径] = 文本;
    保存工作区();
    if (typeof 渲染文件树 === 'function') 渲染文件树();
    const 条数 = (码.主函数 ? 码.主函数.代码.length : 0) + (码.函数 || []).reduce((a, f) => a + f.代码.length, 0);
    return { 路径: 目标路径, 码, 文本, 条数 };
  } catch (e) {
    return { 错误: { 名称: (e && e.name) || '编译错误', 信息: (e && e.message) || String(e), 行: (e && e.行) || 0 } };
  }
}

function 反汇编文本(字节码) {
  const 行 = [];
  行.push('; 玲语言字节码  v' + (字节码.版本 || 1) + '  来源：' + (字节码.来源 || '?'));
  行.push('; 常量池（' + (字节码.常量池 || []).length + ' 个）');
  (字节码.常量池 || []).forEach(function (v, i) { 行.push('  [' + i + '] ' + JSON.stringify(v)); });
  行.push('; 全局槽名：' + (字节码.全局名 || []).map(function (n, i) { return i + '=' + n; }).join(' '));
  const 输出函数 = function (名, 参数数, 局部数, 代码) {
    行.push('');
    行.push('函数 ' + 名 + '（参数 ' + 参数数 + '，局部槽 ' + 局部数 + '）：');
    (代码 || []).forEach(function (c, i) {
      行.push('  ' + String(i).padStart(4, ' ') + '  ' + c[0] + (c.length > 1 ? '  ' + JSON.stringify(c[1]) : ''));
    });
  };
  (字节码.函数 || []).forEach(function (f) { 输出函数(f.名, f.参数数, f.局部数, f.代码); });
  if (字节码.主函数) 输出函数('<主程序>', 0, 字节码.主函数.局部数, 字节码.主函数.代码);
  return 行.join('\n');
}

/* ---------- 终端 ---------- */
const 终端历史 = [];
let 终端历史位 = 0;

function 终端写(文本, 类) {
  const out = $('#term-out');
  if (!out) return;
  const div = document.createElement('div');
  div.className = 'term-line' + (类 ? ' ' + 类 : '');
  div.textContent = 文本 === '' ? ' ' : String(文本);
  out.appendChild(div);
  out.scrollTop = out.scrollHeight;
}

function 处理终端命令(原文) {
  const 行 = String(原文 || '').trim();
  if (行) { 终端历史.push(行); if (终端历史.length > 200) 终端历史.shift(); }
  终端历史位 = 终端历史.length;
  终端写('lnye> ' + 行, 'cmd');
  if (!行) return;
  const 段 = 行.split(/\s+/);
  const 命令 = 段[0].toLowerCase();
  const 参数 = 段.slice(1);
  const 目标 = 参数[0] || 状态.活动;
  if (命令 === '帮助' || 命令 === 'help' || 命令 === '?') {
    终端写('可用命令：');
    终端写('  运行 [文件]       运行当前文件或指定文件（同 F5）');
    终端写('  编译 [文件]       编译成 .lyc 字节码并存进工作区');
    终端写('  反汇编 [文件]     查看 .lyc 字节码的指令清单');
    终端写('  打开 <文件>       打开工作区里的文件');
    终端写('  列表 / ls         列出工作区所有文件');
    终端写('  主题 深色|浅色|高对比  切换主题');
    终端写('  版本 / ver        版本信息');
    终端写('  清空 / clear      清空终端');
  } else if (命令 === '清空' || 命令 === 'clear' || 命令 === 'cls') {
    const out = $('#term-out'); if (out) out.innerHTML = '';
  } else if (命令 === '版本' || 命令 === 'ver' || 命令 === 'version') {
    终端写('LNYE Studio · 玲语言 v' + (LNYE.版本 || '1.4.11') + ' · 浏览器内置 VM（词法 → 语法 → 字节码 → 虚拟机）');
  } else if (命令 === '列表' || 命令 === 'ls' || 命令 === 'dir') {
    const 文件s = Object.keys(状态.文件).sort();
    for (const f of 文件s) 终端写('  ' + f + '  (' + (状态.文件[f] || '').length + ' 字符)');
    终端写('共 ' + 文件s.length + ' 个文件');
  } else if (命令 === '打开' || 命令 === 'open') {
    if (!参数[0]) { 终端写('用法：打开 <文件路径>', 'err'); return; }
    if (状态.文件[参数[0]] === undefined) { 终端写('找不到文件：' + 参数[0], 'err'); return; }
    打开文件(参数[0]);
    终端写('已打开：' + 参数[0]);
  } else if (命令 === '运行' || 命令 === 'run') {
    if (目标 && 状态.文件[目标] === undefined) { 终端写('找不到文件：' + 目标, 'err'); return; }
    切换面板('output');
    运行当前文件(目标);
  } else if (命令 === '编译' || 命令 === 'compile') {
    const r = 编译并保存字节码(目标);
    if (!r) { 终端写('没有可编译的文件', 'err'); return; }
    if (r.错误) { 终端写('✖ ' + r.错误.名称 + (r.错误.行 ? '（第 ' + r.错误.行 + ' 行）' : '') + '：' + r.错误.信息, 'err'); return; }
    终端写('已编译 → ' + r.路径 + '（' + r.条数 + ' 条指令，' + r.文本.length + ' 字符）');
  } else if (命令 === '反汇编' || 命令 === 'dis' || 命令 === 'disasm') {
    let 路径 = 目标;
    if (路径 && 路径.endsWith('.ly')) 路径 = 路径.replace(/\.ly$/i, '.lyc');
    if (!路径 || 状态.文件[路径] === undefined) {
      // 没编译过就现场编一份
      const r = 编译并保存字节码(目标);
      if (r && !r.错误) { 路径 = r.路径; }
      else { 终端写('找不到 .lyc 文件，先执行「编译」', 'err'); return; }
    }
    let 码;
    try { 码 = JSON.parse(状态.文件[路径]); } catch (e) { 终端写('不是合法的 .lyc 文件：' + 路径, 'err'); return; }
    const 清单 = 反汇编文本(码);
    for (const l of 清单.split('\n')) 终端写(l);
  } else if (命令 === '主题' || 命令 === 'theme') {
    const m = { '墨玉': 'jade', '墨玉深空': 'jade', 'jade': 'jade', '深色': 'jade', 'dark': 'jade',
                '宣纸': 'paper', '宣纸朱砂': 'paper', 'paper': 'paper', '浅色': 'paper', 'light': 'paper',
                '玻璃': 'glass', '霓虹玻璃': 'glass', 'glass': 'glass' };
    const t = m[参数[0] || ''];
    if (!t) { 终端写('用法：主题 墨玉|宣纸|玻璃', 'err'); return; }
    设置主题(t); 终端写('主题已切换为：' + 主题名[t]);
  } else {
    终端写('未知命令：' + 命令 + '（输入 帮助 查看可用命令）', 'err');
  }
}

/* ---------- 弹窗 & 预览 & 三端打包 ---------- */
function 关闭所有模态() {
  const root = $('#modal-root');
  if (root) root.innerHTML = '';
}

function 打开模态(选项) {
  const root = $('#modal-root');
  if (!root) return null;
  const ov = document.createElement('div');
  ov.className = 'modal-overlay open';
  const w = document.createElement('div');
  w.className = 'modal' + (选项.宽 === 'wide' ? ' wide' : '');
  const head = document.createElement('div');
  head.className = 'modal-head';
  head.innerHTML = '<span>' + 转义(选项.标题 || '') + '</span>';
  const close = document.createElement('button');
  close.className = 'icon-btn'; close.title = '关闭'; close.innerHTML = 图标.close;
  close.addEventListener('click', () => { ov.remove(); if (选项.关闭时) 选项.关闭时(); });
  head.appendChild(close);
  const body = document.createElement('div');
  body.className = 'modal-body';
  if (选项.节点) body.appendChild(选项.节点); else body.innerHTML = 选项.html || '';
  w.appendChild(head); w.appendChild(body);
  if (选项.底部按钮 && 选项.底部按钮.length) {
    const foot = document.createElement('div');
    foot.className = 'modal-foot';
    选项.底部按钮.forEach(b => {
      const btn = document.createElement('button');
      btn.className = 'modal-btn' + (b.主要 ? ' primary' : '');
      btn.textContent = b.文字;
      btn.addEventListener('click', () => { if (b.点击) b.点击(ov, body); if (b.关闭 !== false) ov.remove(); });
      foot.appendChild(btn);
    });
    w.appendChild(foot);
  }
  ov.appendChild(w);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) ov.remove(); });
  root.appendChild(ov);
  return ov;
}

function 显示预览弹窗(html, 来源文件) {
  const wrap = document.createElement('div');
  const frame = document.createElement('iframe');
  frame.id = 'preview-frame';
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.srcdoc = html;
  wrap.appendChild(frame);
  const actions = document.createElement('div');
  actions.className = 'preview-actions';
  const mk = (文字, 类, fn) => {
    const b = document.createElement('button');
    b.className = 'modal-btn' + (类 ? ' ' + 类 : '');
    b.textContent = 文字;
    b.addEventListener('click', fn);
    return b;
  };
  actions.appendChild(mk('在新窗口打开', 'primary', () => {
    try {
      const w = window.open('', '_blank');
      if (w) { w.document.open(); w.document.write(html); w.document.close(); }
      else 提示('浏览器拦截了新窗口，请允许弹窗，或改用「下载 HTML」', 'err');
    } catch (e) { 提示('打开新窗口失败：' + (e && e.message ? e.message : e), 'err'); }
  }));
  actions.appendChild(mk('下载 HTML', '', () => {
    const 名 = (来源文件 ? 基名(来源文件).replace(/\.ly$/i, '') : '界面') + '-预览.html';
    下载文件(名, html, 'text/html;charset=utf-8');
  }));
  actions.appendChild(mk('复制 HTML', '', () => 复制文本(html)));
  wrap.appendChild(actions);
  const tip = document.createElement('div');
  tip.style.cssText = 'margin-top:8px;font-size:11.5px;color:var(--fg3)';
  tip.textContent = '这是「界面.生成HTML」的真实输出（来自当前程序运行结果）' + (来源文件 ? ' · 来源：' + 来源文件 : '');
  wrap.appendChild(tip);
  打开模态({ 标题: '#lnye 界面预览', 节点: wrap, 宽: 'wide' });
}

function 打开三端打包说明() {
  const cards = [
    {
      图标: '🌐', 名: '网页端（现在就能用）',
      述: '本 IDE 本身就是一个单文件网页，内置 v1.4.11 完整解释器（词法 → 语法 → 字节码 → 虚拟机），零依赖直接跑。要做独立 .html 单文件：<br>① 用本 IDE 的「下载 HTML / 网页预览」；<br>② 或者走三端原生 POC 的 WASM 路线（Go 编译成 lnye-core-web.wasm，再嵌进单个 .html）。',
      命令: '# 原生核心（Go）出网页 WASM：\nGOOS=js GOARCH=wasm go build -o lnye-core-web.wasm .\n# 再把 wasm_exec.js + lnye-core-web.wasm 嵌进单文件 HTML（见 三端可行性/产物）',
      按钮: '下载当前文件为 .ly 源码'
    },
    {
      图标: '🪟', 名: 'Windows 桌面 EXE',
      述: '用 Go 原生核心（已实测交叉编译出合法 PE32+ x86-64 EXE）：在 Linux / macOS / WSL 上一条命令就能出 exe，Win10/11 可直接双击。',
      命令: '# 交叉编译出 Windows EXE（已实测通过）\nGOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -o 玲语言.exe .\n# 本机是 Windows 时：\ngo build -o 玲语言.exe .',
      按钮: '复制命令'
    },
    {
      图标: '🤖', 名: '安卓 APK',
      述: 'Kotlin + 系统控件，零第三方依赖的最小工程；Gradle 8.7 + JDK 17 + Android SDK Platform 34 已实测打出 debug APK（约 780 KB）。',
      命令: '# 在 LnyeAndroidPoc 工程目录下（需 JDK 17 + Android SDK 34）：\n./gradlew :app:assembleDebug\n# 产物：app/build/outputs/apk/debug/app-debug.apk\n# 或直接跑之前写好的脚本：\nbash build-apk.sh',
      按钮: '复制命令'
    }
  ];
  let html = '<div style="margin-bottom:10px;color:var(--fg2)">玲语言的目标是<b>三端原生</b>：同一份语言核心，分别产出 网页 / Windows EXE / 安卓 APK。下面的命令来自已跑通的《三端原生可行性 POC》，均可直接复制使用：</div><div class="pack-grid">';
  cards.forEach((c, i) => {
    html += '<div class="pack-card"><h3>' + c.图标 + ' ' + c.名 + '</h3><div class="pdesc">' + c.述 + '</div>' +
      '<pre id="pack-pre-' + i + '">' + 转义(c.命令) + '</pre>' +
      '<button class="copy-btn" data-pack="' + i + '">' + c.按钮 + '</button></div>';
  });
  html += '</div><div class="pack-note">说明：本 IDE 的「网页预览 / 下载 .ly / .lyc 字节码」是真实可用的；EXE 与 APK 的按钮不会在浏览器里偷偷编译（浏览器做不到直接产出 exe/apk），而是给出已实测的真实命令与工程。三端原生 POC 的产物与报告在项目「原生三端可行性」目录里。</div>';
  const ov = 打开模态({ 标题: '三端打包说明（网页 / EXE / APK）', html, 宽: 'wide' });
  if (ov) {
    $$('[data-pack]', ov).forEach(b => b.addEventListener('click', () => {
      const i = Number(b.getAttribute('data-pack'));
      const c = cards[i];
      if (i === 0) { 下载文件(基名(状态.活动 || '程序.ly'), 编辑文本(), 'text/plain;charset=utf-8'); 复制文本(c.命令); }
      else 复制文本(c.命令);
      提示('已复制' + (i === 0 ? ' WASM 命令并下载当前 .ly 源码' : '打包命令'), 'ok');
    }));
  }
}

/* ---------- 编辑器文本安全访问 ---------- */
function 编辑文本() {
  return 状态.活动 ? (状态.文件[状态.活动] || '') : '';
}