/* ============================================================
 * 06 · 外壳：工作区 / 文件树 / 标签 / 侧边栏 / 菜单 / 命令面板 / 设置 / 启动
 * ============================================================ */

/* ---------- 工作区初始化 ---------- */
function 初始化工作区() {
  const 基础 = globalThis.__LNYE_FILES__ || {};
  const 已存 = 存储.取('文件', null);
  if (已存 && typeof 已存 === 'object' && Object.keys(已存).length) 状态.文件 = 已存;
  else 状态.文件 = JSON.parse(JSON.stringify(基础));
  if (状态.文件['示例/界面演示.ly'] === undefined && 基础['示例/界面演示.ly'] !== undefined) {
    状态.文件['示例/界面演示.ly'] = 基础['示例/界面演示.ly'];
  }
  const 标签 = 存储.取('标签', null);
  状态.标签 = (Array.isArray(标签) ? 标签 : []).filter(p => 状态.文件[p] !== undefined);
  if (!状态.标签.length && 状态.文件['示例/界面演示.ly'] !== undefined) 状态.标签 = ['示例/界面演示.ly'];
  if (!状态.标签.length && Object.keys(状态.文件).length) 状态.标签 = [Object.keys(状态.文件).sort()[0]];
  状态.活动 = 存储.取('活动', null);
  if (状态.文件[状态.活动] === undefined) 状态.活动 = 状态.标签[0] || null;
}

function 文本文件表() {
  const o = {};
  for (const k of Object.keys(状态.文件)) o[k] = 状态.文件[k];
  return o;
}

/* ---------- 文件树 ---------- */
function 构建树() {
  const root = { dirs: new Map(), files: [] };
  for (const p of Object.keys(状态.文件).sort()) {
    const parts = p.split('/');
    let node = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const d = parts[i];
      if (!node.dirs.has(d)) node.dirs.set(d, { dirs: new Map(), files: [] });
      node = node.dirs.get(d);
    }
    node.files.push({ 名: parts[parts.length - 1], 路径: p });
  }
  return root;
}

function 渲染文件树() {
  const box = $('#file-tree');
  if (!box) return;
  const root = 构建树();
  let html = '';
  const 画 = (node, 深度, 前缀) => {
    for (const [名, 子] of node.dirs) {
      const dirPath = 前缀 ? 前缀 + '/' + 名 : 名;
      const 折 = !!状态.折叠[dirPath];
      html += '<div class="tree-row" data-dir="' + 转义(dirPath) + '" style="padding-left:' + (8 + 深度 * 12) + 'px">' +
        '<span class="chev' + (折 ? '' : ' open') + '">' + 图标.chevron + '</span>' +
        '<span class="ticon">' + 图标.folder + '</span><span class="tname">' + 转义(名) + '</span></div>';
      if (!折) 画(子, 深度 + 1, dirPath);
    }
    for (const f of node.files) {
      const 活 = f.路径 === 状态.活动;
      html += '<div class="tree-row' + (活 ? ' active' : '') + '" data-path="' + 转义(f.路径) + '" title="' + 转义(f.路径) + '" style="padding-left:' + (8 + 深度 * 12 + 14) + 'px">' +
        '<span class="ticon">' + 图标.file + '</span><span class="tname">' + 转义(f.名) + '</span>' +
        (状态.脏[f.路径] ? '<span class="tdot"></span>' : '') + '</div>';
    }
  };
  画(root, 0, '');
  if (!html) html = '<div class="folder-empty">工作区是空的，点右上角 ＋ 新建文件</div>';
  box.innerHTML = html;
}

/* ---------- 标签页 ---------- */
function 渲染标签页() {
  const bar = $('#tabs');
  if (!bar) return;
  bar.innerHTML = 状态.标签.map(p => {
    const 活 = p === 状态.活动;
    return '<div class="tab' + (活 ? ' active' : '') + (状态.脏[p] ? ' dirty' : '') + '" data-path="' + 转义(p) + '" title="' + 转义(p) + '">' +
      '<span class="tab-icon">' + 图标.file + '</span>' +
      '<span class="tab-name">' + 转义(基名(p)) + '</span>' +
      '<span class="tab-dot"></span>' +
      '<span class="tab-close" data-close="' + 转义(p) + '" title="关闭">✕</span>' +
      '</div>';
  }).join('');
  document.title = (状态.活动 ? 基名(状态.活动) + ' — ' : '') + 'LNYE Studio';
  const tt = $('#title-text'); if (tt) tt.textContent = (状态.活动 ? 状态.活动 + ' — ' : '') + 'LNYE Studio';
}

function 保存会话状态() {
  存储.存('标签', 状态.标签);
  存储.存('活动', 状态.活动);
}

function 打开文件(路径) {
  if (状态.文件[路径] === undefined) { 提示('找不到文件：' + 路径, 'err'); return false; }
  if (状态.标签.indexOf(路径) < 0) 状态.标签.push(路径);
  状态.活动 = 路径;
  编辑器文本 = 状态.文件[路径];
  ta.value = 编辑器文本;
  try { ta.scrollTop = 0; ta.scrollLeft = 0; } catch (e) {}
  重置撤销();
  隐藏补全(); 隐藏悬停();
  if ($('#find-widget') && $('#find-widget').style.display !== 'none') { $('#find-widget').style.display = 'none'; }
  状态.诊断[路径] = 检查当前文本();
  状态.选中 = null;
  重新渲染编辑器();
  更新诊断UI();
  渲染标签页(); 渲染文件树(); 渲染面包屑(); 渲染大纲();
  渲染设计器(); 渲染属性面板();
  保存会话状态();
  return true;
}

function 关闭标签(路径) {
  const i = 状态.标签.indexOf(路径);
  if (i < 0) return;
  状态.标签.splice(i, 1);
  if (状态.活动 === 路径) {
    const 下一个 = 状态.标签[Math.min(i, 状态.标签.length - 1)] || null;
    if (下一个) 打开文件(下一个);
    else {
      状态.活动 = null; 编辑器文本 = ''; ta.value = '';
      重置撤销(); 隐藏补全(); 隐藏悬停();
      重新渲染编辑器(); 更新诊断UI(); 渲染标签页(); 渲染文件树(); 渲染面包屑(); 渲染大纲();
      状态.选中 = null; 渲染设计器(); 渲染属性面板();
      保存会话状态();
    }
  } else {
    渲染标签页(); 保存会话状态();
  }
}

/* ---------- 面包屑 ---------- */
function 渲染面包屑() {
  const box = $('#crumbs');
  if (!box) return;
  if (!状态.活动) { box.innerHTML = '<span class="crumb-lnk">没有打开的文件</span>'; return; }
  const parts = 状态.活动.split('/');
  let h = '<span class="crumb-lnk">工作区</span>';
  let 累积 = '';
  parts.forEach((p, i) => {
    累积 = 累积 ? 累积 + '/' + p : p;
    h += '<span class="crumb-sep">›</span><span class="crumb-lnk" data-crumb-path="' + 转义(累积) + '">' + 转义(p) + '</span>';
  });
  if (状态.设计器开) {
    try {
      if (LNYE.扫描界面块(编辑器文本 || '').length) h += '<span class="crumb-sep">›</span><span>#lnye 界面</span>';
    } catch (e) {}
  }
  box.innerHTML = h;
}

/* ---------- 大纲 ---------- */
function 渲染大纲() {
  const list = $('#outline-list');
  if (!list) return;
  const 文本 = 编辑器文本 || '';
  const 行数组 = 文本.split('\n');
  const 项 = [];
  for (let i = 0; i < 行数组.length; i++) {
    const l = 行数组[i];
    let m;
    if ((m = /^\s*函数\s+([\p{L}_][\p{L}\p{N}_]*)\s*[（(]/u.exec(l))) 项.push({ 类: '函数', 名: m[1], 行: i + 1 });
    else if ((m = /^\s*(定义|常量)\s+([\p{L}_][\p{L}\p{N}_]*)/u.exec(l))) 项.push({ 类: m[1], 名: m[2], 行: i + 1 });
  }
  try {
    const 块s = LNYE.扫描界面块(文本);
    块s.forEach(b => {
      if (!b.解析 || !b.解析.根) return;
      项.push({ 类: '#lnye', 名: '界面（' + b.解析.根.length + ' 个顶层块）', 行: b.起始行 });
      const 走 = (块们) => {
        for (const 块 of 块们) {
          if (块.名 === '后端') continue;
          项.push({ 类: '盒子', 名: 块.名, 行: 块.行 });
          if (块.子块 && 块.子块.length) 走(块.子块);
        }
      };
      走(b.解析.根);
    });
  } catch (e) {}
  项.sort((a, b) => a.行 - b.行);
  const sum = $('#outline-sum');
  if (sum) sum.textContent = 项.length ? ('符号 ' + 项.length + ' 个 · 点击跳转') : '';
  list.innerHTML = 项.length
    ? 项.map(x => '<div class="outline-item" data-line="' + x.行 + '"><span class="oi-kind">' + 转义(x.类) + '</span><span class="oi-name">' + 转义(x.名) + '</span><span class="oi-line">' + x.行 + '</span></div>').join('')
    : '<div class="folder-empty">当前文件没有可列出的符号（函数 / 定义 / #lnye 盒子）</div>';
}

/* ---------- 搜索 ---------- */
function 高亮命中(行, q) {
  const ql = q.toLowerCase(), 低 = 行.toLowerCase();
  let out = '', i = 0;
  while (i <= 行.length) {
    const p = 低.indexOf(ql, i);
    if (p < 0) { out += 转义(行.slice(i)); break; }
    out += 转义(行.slice(i, p)) + '<mark>' + 转义(行.slice(p, p + q.length)) + '</mark>';
    i = p + q.length;
    if (i >= 行.length) break;
  }
  return out;
}

function 执行搜索(关键词) {
  const 结果框 = $('#search-results'); const 统计 = $('#search-sum');
  if (!结果框) return;
  const q = (关键词 || '').trim();
  if (!q) { 结果框.innerHTML = ''; if (统计) 统计.textContent = ''; return; }
  const ql = q.toLowerCase();
  let 总 = 0, 文件数 = 0, html = '';
  for (const 路径 of Object.keys(状态.文件).sort()) {
    if (路径.endsWith('.lyc')) continue;
    const 文本 = 状态.文件[路径] || '';
    const 行数组 = 文本.split('\n');
    let 本文件 = 0;
    for (let i = 0; i < 行数组.length; i++) {
      if (行数组[i].toLowerCase().indexOf(ql) < 0) continue;
      本文件++; 总++;
      if (总 > 200) continue;
      html += '<div class="search-hit" data-file="' + 转义(路径) + '" data-line="' + (i + 1) + '">' +
        '<div class="sh-file">' + 转义(路径) + ' : ' + (i + 1) + '</div>' +
        '<div class="sh-line">' + 高亮命中(行数组[i], q) + '</div></div>';
    }
    if (本文件) 文件数++;
  }
  if (统计) 统计.textContent = 总 ? ('在 ' + 文件数 + ' 个文件里找到 ' + 总 + ' 处' + (总 > 200 ? '（只显示前 200 处）' : '')) : '没有找到匹配';
  结果框.innerHTML = html || '<div class="folder-empty">没有找到匹配</div>';
}

/* ---------- 侧边栏 ---------- */
function 渲染侧栏动作按钮(名) {
  const box = $('#side-actions');
  if (!box) return;
  let h = '';
  if (名 === 'explorer') {
    h = '<button class="icon-btn" data-side="new-file" title="新建文件">' + 图标.plus + '</button>' +
        '<button class="icon-btn" data-side="import-file" title="导入本地文件">' + 图标.upload + '</button>' +
        '<button class="icon-btn" data-side="refresh" title="刷新文件树">' + 图标.refresh + '</button>';
  } else if (名 === 'search') {
    h = '<button class="icon-btn" data-side="refresh-search" title="重新搜索">' + 图标.refresh + '</button>';
  }
  box.innerHTML = h;
}

function 同步活动栏() {
  const sb = $('#sidebar');
  const 开 = sb && !sb.classList.contains('hidden');
  $$('#activitybar .act-btn[data-view]').forEach(b => b.classList.toggle('active', !!开 && b.getAttribute('data-view') === 状态.活动视图));
}

function 切换视图(名) {
  const sb = $('#sidebar');
  if (!sb) return;
  const 已开 = !sb.classList.contains('hidden');
  if (已开 && 状态.活动视图 === 名) {
    /* 再点一次同一个图标 → 收起抽屉 */
    sb.classList.add('hidden');
    同步活动栏();
    return;
  }
  状态.活动视图 = 名;
  sb.classList.remove('hidden');
  sb.classList.remove('mobile-open');
  $$('#activitybar .act-btn[data-view]').forEach(b => b.classList.toggle('active', b.getAttribute('data-view') === 名));
  const 标题 = { explorer: '文件', search: '搜索', outline: '大纲' };
  const st = $('#side-title'); if (st) st.textContent = 标题[名] || '';
  const pe = $('#pane-explorer'), ps = $('#pane-search'), po = $('#pane-outline');
  if (pe) pe.style.display = 名 === 'explorer' ? '' : 'none';
  if (ps) ps.style.display = 名 === 'search' ? '' : 'none';
  if (po) po.style.display = 名 === 'outline' ? '' : 'none';
  if (名 === 'search') setTimeout(() => { const i = $('#search-input'); if (i) { try { i.focus(); } catch (e) {} } }, 30);
  if (名 === 'outline') 渲染大纲();
  渲染侧栏动作按钮(名);
}

function 切换侧边栏() {
  const sb = $('#sidebar');
  if (!sb) return;
  sb.classList.toggle('hidden');
  sb.classList.remove('mobile-open');
  同步活动栏();
}

function 关闭移动侧栏() {
  if (window.innerWidth > 860) return;
  const sb = $('#sidebar'); if (sb) sb.classList.add('hidden');
  同步活动栏();
}

/* 点抽屉外面 → 自动收起文件抽屉（悬浮抽屉的常规交互） */
function 绑定抽屉外点收起() {
  document.addEventListener('pointerdown', (e) => {
    const sb = $('#sidebar');
    if (!sb || sb.classList.contains('hidden')) return;
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#sidebar') || t.closest('#activitybar')) return;
    if (t.closest('.overlay, .modal-overlay, .dropdown, #toasts')) return;
    sb.classList.add('hidden');
    同步活动栏();
  }, true);
}

/* ---------- 设计器分栏 ---------- */
function 应用分区宽度() {
  const pane = $('#designer-pane');
  if (!pane) return;
  if (window.innerWidth <= 860) { pane.style.flex = ''; return; }
  const pct = Math.max(0.2, Math.min(0.75, Number(状态.分区比例) || 0.42));
  pane.style.flex = '0 0 ' + (Math.round(pct * 1000) / 10) + '%';
}

function 切换设计器(强制) {
  状态.设计器开 = (强制 === undefined) ? !状态.设计器开 : !!强制;
  const pane = $('#designer-pane');
  if (pane) pane.classList.toggle('open', 状态.设计器开);
  const btn = $('#btn-split-toggle'); if (btn) btn.classList.toggle('on', 状态.设计器开);
  if (状态.设计器开) {
    应用分区宽度();
    渲染设计器(); 渲染属性面板();
    if (window.innerWidth <= 860) 状态.移动视图 = 'designer';
  } else if (状态.移动视图 === 'designer') {
    状态.移动视图 = 'code';
  }
  更新移动端切换条();
  渲染面包屑();
}

function 更新移动端切换条() {
  $$('#mobile-switch button').forEach(b => b.classList.toggle('active', b.getAttribute('data-mv') === 状态.移动视图));
  document.body.classList.toggle('m-view-code', 状态.移动视图 === 'code');
  document.body.classList.toggle('m-view-designer', 状态.移动视图 === 'designer' && 状态.设计器开);
}

function 应用移动视图(视图) {
  状态.移动视图 = 视图;
  if (视图 === 'designer' && window.innerWidth <= 860) {
    /* 手机端切到设计器全屏视图时，先收起输出抽屉，免得挡住画布 */
    状态.面板开 = false; const p0 = $('#panel'); if (p0) p0.classList.add('closed');
  }
  if (视图 === 'designer' && !状态.设计器开) {
    状态.设计器开 = true;
    const pane = $('#designer-pane'); if (pane) pane.classList.add('open');
    const btn = $('#btn-split-toggle'); if (btn) btn.classList.add('on');
    渲染设计器(); 渲染属性面板();
  }
  更新移动端切换条();
}

/* ---------- 主题 / 设置 ---------- */
function 打开设置() {
  const s = 状态.设置;
  const 开关 = (id, on) => '<div class="switch' + (on ? ' on' : '') + '" id="' + id + '"></div>';
  const 选项 = (arr, 当前) => arr.map(o => '<option value="' + o[0] + '"' + (o[0] === 当前 ? ' selected' : '') + '>' + o[1] + '</option>').join('');
  const html =
    '<div class="set-row"><div><div class="set-label">编辑器字号</div><div class="set-desc" id="set-fs-desc">当前 ' + s.字号 + 'px</div></div><input type="range" id="set-fs" min="10" max="26" step="1" value="' + s.字号 + '"></div>' +
    '<div class="set-row"><div><div class="set-label">自动补全</div><div class="set-desc">打字时弹出关键字 / 内置 / 文档内定义 / 命名空间成员 / 代码片段；Ctrl+Space 手动触发</div></div>' + 开关('set-complete', s.补全) + '</div>' +
    '<div class="set-row"><div><div class="set-label">悬停提示</div><div class="set-desc">鼠标停在关键字 / 内置函数 / 命名空间成员上显示用法说明</div></div>' + 开关('set-hover', s.悬停) + '</div>' +
    '<div class="set-row"><div><div class="set-label">当前行高亮</div><div class="set-desc">光标所在行显示浅色背景条</div></div>' + 开关('set-curline', s.当前行高亮) + '</div>' +
    '<div class="set-row"><div><div class="set-label">自动保存到浏览器</div><div class="set-desc">编辑后约 0.7 秒把整个工作区存进 localStorage，下次打开还在</div></div>' + 开关('set-autosave', s.自动保存) + '</div>' +
    '<div class="set-row"><div><div class="set-label">主题</div><div class="set-desc">墨玉深空（默认）/ 宣纸朱砂 / 霓虹玻璃，也可以点顶栏的◐循环切换</div></div><select id="set-theme">' + 选项([['jade', '墨玉深空'], ['paper', '宣纸朱砂'], ['glass', '霓虹玻璃']], 状态.主题) + '</select></div>' +
    '<div class="set-row"><div><div class="set-label">#lnye 设计器画布缩放</div><div class="set-desc">只影响设计器画布，不影响生成的真实网页</div></div><select id="set-zoom">' + 选项([['0.75', '75%'], ['1', '100%'], ['1.25', '125%'], ['1.5', '150%']], String(状态.缩放)) + '</select></div>';
  const ov = 打开模态({ 标题: '设置', html, 底部按钮: [{ 文字: '完成', 主要: true }] });
  if (!ov) return;
  const fs = $('#set-fs', ov);
  if (fs) fs.addEventListener('input', () => {
    应用字号(parseInt(fs.value, 10));
    const d = $('#set-fs-desc', ov); if (d) d.textContent = '当前 ' + 状态.设置.字号 + 'px';
  });
  const bind开关 = (id, 键, 后) => {
    const el = $('#' + id, ov);
    if (!el) return;
    el.addEventListener('click', () => {
      el.classList.toggle('on');
      状态.设置[键] = el.classList.contains('on');
      存储.存('设置', 状态.设置);
      if (后) 后();
    });
  };
  bind开关('set-complete', '补全');
  bind开关('set-hover', '悬停');
  bind开关('set-curline', '当前行高亮', () => { 更新光标行显示(读光标()); });
  bind开关('set-autosave', '自动保存', () => { if (状态.设置.自动保存) 保存工作区(); });
  const th = $('#set-theme', ov);
  if (th) th.addEventListener('change', () => 设置主题(th.value));
  const zm = $('#set-zoom', ov);
  if (zm) zm.addEventListener('change', () => { 状态.缩放 = parseFloat(zm.value) || 1; const dz = $('#designer-zoom'); if (dz) dz.value = String(状态.缩放); 渲染设计器(); });
}

function 打开快捷键说明() {
  const rows = [
    ['F5', '运行当前文件'], ['Esc', '关闭弹窗 / 面板 / 补全 / 查找'],
    ['Ctrl + Shift + P', '命令面板（所有功能都在里面）'], ['Ctrl + P', '快速打开文件'],
    ['Ctrl + S', '保存到浏览器本地存储'], ['Ctrl + N', '新建文件'],
    ['Ctrl + Z / Ctrl + Y', '撤销 / 重做'], ['Ctrl + F / Ctrl + H', '查找 / 替换'],
    ['Ctrl + Space', '手动触发代码补全'], ['Ctrl + D', '复制当前行到下一行'],
    ['Ctrl + G', '跳转到行'], ['Ctrl + B', '文件抽屉（侧边栏）'], ['Ctrl + `', '输出抽屉（底部面板）'],
    ['Ctrl + Shift + D', '切换 #lnye 设计器分栏'], ['Ctrl + ,', '打开设置'],
    ['Tab / Shift + Tab', '缩进 / 反缩进'], ['Enter', '智能缩进（补全打开时为确认补全）'],
    ['Ctrl + Shift + E', '资源管理器'], ['Ctrl + Shift + F', '在工作区中搜索'],
    ['(', '自动补全右括号，再按 ) 跳过'], ['“ ', '在 #lnye 块里自动进入引号字符串着色']
  ];
  const html = '<table class="shortcut-table">' + rows.map(r => '<tr><td>' + 转义(r[1]) + '</td><td><kbd>' + 转义(r[0]) + '</kbd></td></tr>').join('') + '</table>' +
    '<div class="pack-note">提示：手机端可以在右上角 ☰ 打开命令面板，底部活动栏切换 资源管理器 / 搜索 / 大纲，编辑器上方「代码 | 设计器」切换分栏视图。</div>';
  打开模态({ 标题: '键盘快捷键', html, 宽: 'wide' });
}

function 打开关于() {
  const html = '<div style="line-height:1.9">' +
    '<div style="font-size:16px;font-weight:700;margin-bottom:4px">LNYE Studio <span style="font-size:12px;color:var(--fg3)">v1.4.19 · 单文件网页版</span></div>' +
    '<div>面向独立中文编程语言 <b>玲语言（LNYE）</b> 的全栈编译器 IDE：浏览器单文件、零外部依赖、原创「画布 + 悬浮抽屉」布局，三套主题（墨玉深空 / 宣纸朱砂 / 霓虹玻璃）可切换。</div>' +
    '<br><div><b>内置能力</b></div>' +
    '<div>· 自研编辑器内核：玲语言中文语法着色、行号、当前行、括号配对、自动缩进、撤销重做、查找替换、自动补全、悬停提示、大纲、工作区搜索</div>' +
    '<div>· v1.4.19 完整解释器（词法 → 语法 → 字节码 → 虚拟机 → 标准库 → #lnye 结构标签 + &lt;样式&gt; 中文 CSS 界面语法 + 上滑/下滑/左滑/右滑/滑动手势），Web Worker 里真实运行、可随时停止</div>' +
    '<div>· #lnye 可视化设计器：右侧悬浮抽屉，对着代码改盒子，改属性/拖盒子/加删盒子都会直接改回源代码</div>' +
    '<div>· v1.4.19 三层分离界面语法：<b>#lnye{ &lt;页面&gt; &lt;块 标识="…" 类="…"&gt;文字&lt;/块&gt; &lt;/页面&gt; &lt;样式&gt; .类 { 宽: 300px; … } &lt;/样式&gt; {后端 …} }</b>；结构标签只留标识/类/事件，宽高颜色字号等外观全部进 &lt;样式&gt; 块按 属性: 值; 写；旧写法明确报错带行列号</div>' +
    '<div>· 网页预览、.lyc 字节码编译与反汇编、虚拟文件系统（程序里 文件.读文本/写文本 操作的是本工作区）</div>' +
    '<div>· 三端打包说明：网页 / Windows EXE / 安卓 APK 的真实命令（来自《三端原生可行性 POC》）</div>' +
    '<br><div style="color:var(--fg3);font-size:12px">语言版本 v' + 转义(LNYE.版本 || '1.4.19') + ' · 解释器运行于浏览器内置 VM</div></div>';
  打开模态({ 标题: '关于', html });
}

/* ---------- 输入框弹窗 ---------- */
function 异步输入(标题, 默认值, 占位) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    const label = document.createElement('div'); label.className = 'modal-msg'; label.textContent = 标题; wrap.appendChild(label);
    const inp = document.createElement('input');
    inp.type = 'text'; inp.value = 默认值 || ''; inp.placeholder = 占位 || '';
    inp.style.cssText = 'width:100%;height:34px;background:var(--input-bg);border:1px solid var(--input-bd);border-radius:4px;padding:0 8px;font-size:13px;outline:none;box-sizing:border-box';
    wrap.appendChild(inp);
    let 完成 = false;
    const ov = 打开模态({
      标题: '请输入', 节点: wrap,
      底部按钮: [
        { 文字: '取消', 点击: () => { 完成 = true; resolve(null); } },
        { 文字: '确定', 主要: true, 点击: () => { 完成 = true; resolve(inp.value.trim()); } }
      ],
      关闭时: () => { if (!完成) resolve(null); }
    });
    setTimeout(() => { try { inp.focus(); inp.select(); } catch (e) {} }, 30);
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); 完成 = true; resolve(inp.value.trim()); if (ov) ov.remove(); }
      else if (e.key === 'Escape') { e.preventDefault(); 完成 = true; resolve(null); if (ov) ov.remove(); }
      e.stopPropagation();
    });
  });
}

/* ---------- 文件类命令 ---------- */
async function 命令新建文件() {
  const 路径 = await 异步输入('新建文件路径（例如 示例/新程序.ly）', '示例/新程序.ly');
  if (!路径) return;
  const 规范 = 路径.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!规范) return;
  if (状态.文件[规范] !== undefined) { 提示('文件已存在：' + 规范); 打开文件(规范); return; }
  状态.文件[规范] = '# 新文件：' + 基名(规范) + '\n输出("你好，玲语言！")\n';
  打开文件(规范);
  保存工作区(); 渲染文件树();
  提示('已新建：' + 规范, 'ok');
}

function 命令下载当前文件() {
  if (!状态.活动) { 提示('没有打开的文件', 'err'); return; }
  下载文件(基名(状态.活动), 编辑器文本, 'text/plain;charset=utf-8');
}

function 命令导入文件() {
  try {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.ly,.lyc,.txt,.json,text/plain';
    inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.addEventListener('change', () => {
      const f = inp.files && inp.files[0];
      try { inp.remove(); } catch (e) {}
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        const 路径 = '导入/' + (f.name || '导入.ly');
        状态.文件[路径] = String(r.result || '');
        打开文件(路径); 保存工作区(); 渲染文件树();
        提示('已导入：' + 路径, 'ok');
      };
      r.readAsText(f);
    });
    inp.click();
  } catch (e) { 提示('导入失败：' + (e && e.message ? e.message : e), 'err'); }
}

async function 命令重命名() {
  if (!状态.活动) { 提示('没有打开的文件', 'err'); return; }
  const 旧 = 状态.活动;
  const 新 = await 异步输入('重命名 / 移动文件（直接改路径）', 旧);
  if (!新 || 新 === 旧) return;
  const 规范 = 新.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!规范) return;
  if (状态.文件[规范] !== undefined) { 提示('目标已存在：' + 规范, 'err'); return; }
  状态.文件[规范] = 状态.文件[旧];
  delete 状态.文件[旧];
  const ti = 状态.标签.indexOf(旧); if (ti >= 0) 状态.标签[ti] = 规范;
  if (状态.诊断[旧] !== undefined) { 状态.诊断[规范] = 状态.诊断[旧]; delete 状态.诊断[旧]; }
  if (状态.脏[旧]) { delete 状态.脏[旧]; }
  状态.活动 = 规范;
  保存工作区(); 渲染文件树(); 渲染标签页(); 渲染面包屑();
  提示('已重命名为：' + 规范, 'ok');
}

function 命令删除文件() {
  if (!状态.活动) { 提示('没有打开的文件', 'err'); return; }
  const 目标 = 状态.活动;
  打开模态({
    标题: '删除文件',
    html: '<div class="modal-msg">确定从工作区删除 <b>' + 转义(目标) + '</b> 吗？删除后不可恢复。</div>',
    底部按钮: [
      { 文字: '取消' },
      { 文字: '删除', 主要: true, 点击: () => {
        delete 状态.文件[目标]; delete 状态.诊断[目标];
        关闭标签(目标);
        保存工作区(); 渲染文件树();
        提示('已删除：' + 目标);
      } }
    ]
  });
}

function 命令导出字节码() {
  if (!状态.活动) { 提示('没有打开的文件', 'err'); return; }
  const r = 编译并保存字节码(状态.活动);
  if (!r) return;
  if (r.错误) { 提示('编译失败：' + r.错误.信息, 'err'); 满足输出错误提示(r.错误); return; }
  下载文件(基名(r.路径), r.文本, 'application/json;charset=utf-8');
  提示('已导出 ' + r.路径 + '（' + r.条数 + ' 条指令）', 'ok');
}

function 满足输出错误提示(错) {
  确保面板开(); 切换面板('output');
  输出('✖ ' + (错.名称 || '编译错误') + (错.行 ? '（第 ' + 错.行 + ' 行）' : '') + '：' + (错.信息 || ''), 'err');
}

function 生成界面HTML同步(源, 路径) {
  try {
    const r = LNYE.运行源码(源, { 文件名: 路径, 文件表: 文本文件表(), 写: function () {} });
    if (r.界面 && r.界面.length) return r.界面.map(x => x.HTML || '').filter(Boolean).join('\n');
  } catch (e) {}
  return null;
}

function 命令导出预览HTML() {
  if (!状态.活动) { 提示('没有打开的文件', 'err'); return; }
  const html = 生成界面HTML同步(编辑器文本, 状态.活动);
  if (!html) { 提示('当前文件没有可用的 #lnye 界面（或运行出错），无法导出', 'err'); return; }
  下载文件(基名(状态.活动).replace(/\.ly$/i, '') + '-预览.html', html, 'text/html;charset=utf-8');
}

function 命令重置工作区() {
  打开模态({
    标题: '重置示例工作区',
    html: '<div class="modal-msg">会清掉浏览器里保存的工作区改动（包括你新建的文件），恢复成内置示例。确定吗？</div>',
    底部按钮: [
      { 文字: '取消' },
      { 文字: '重置', 主要: true, 点击: () => {
        const 基础 = globalThis.__LNYE_FILES__ || {};
        状态.文件 = JSON.parse(JSON.stringify(基础));
        状态.诊断 = {}; 状态.脏 = {};
        状态.标签 = 状态.文件['示例/界面演示.ly'] !== undefined ? ['示例/界面演示.ly'] : [Object.keys(状态.文件)[0]];
        存储.存('文件', 状态.文件);
        打开文件(状态.标签[0]);
        渲染文件树();
        提示('已重置为示例工作区', 'ok');
      } }
    ]
  });
}

/* ---------- 编辑类命令 ---------- */
function 命令复制行() {
  if (!状态.活动) return;
  const 光标 = 读光标(); const 行数组 = 编辑器文本.split('\n');
  const 行 = 行数组[光标.行 - 1] || '';
  行数组.splice(光标.行, 0, 行);
  const 新 = 行数组.join('\n');
  ta.value = 新;
  处理文本变更(新, '编辑');
  跳转到(光标.行 + 1, 光标.列);
}

async function 命令跳转行() {
  if (!状态.活动) return;
  const 总 = 编辑器文本.split('\n').length;
  const 值 = await 异步输入('跳转到行（1 ~ ' + 总 + '）', String(读光标().行));
  if (!值) return;
  const n = parseInt(值, 10);
  if (!n || n < 1 || n > 总) { 提示('行号超出范围（1 ~ ' + 总 + '）', 'err'); return; }
  跳转到(n, 1);
}

function 命令编译检查() {
  if (!状态.活动) return;
  运行诊断();
  const 诊断 = 状态.诊断[状态.活动];
  确保面板开();
  if (诊断) { 切换面板('problems'); 提示('发现问题：' + 诊断.信息, 'err'); }
  else { 切换面板('output'); 输出('✔ 编译检查通过：' + 状态.活动, 'ok'); 提示('✔ 编译检查通过', 'ok'); }
}

/* ---------- 命令表 ---------- */
const 命令表 = [
  { id: '文件.新建', 名: '文件：新建文件…', 键: 'Ctrl+N', 执行: 命令新建文件 },
  { id: '文件.打开', 名: '文件：打开文件…（快速打开）', 键: 'Ctrl+P', 执行: () => 打开快速打开() },
  { id: '文件.保存', 名: '文件：保存到浏览器本地存储', 键: 'Ctrl+S', 执行: 立即保存 },
  { id: '文件.另存为', 名: '文件：下载当前文件 (.ly)', 执行: 命令下载当前文件 },
  { id: '文件.导入', 名: '文件：从本地导入文件…', 执行: 命令导入文件 },
  { id: '文件.重命名', 名: '文件：重命名 / 移动当前文件…', 执行: 命令重命名 },
  { id: '文件.删除', 名: '文件：删除当前文件…', 执行: 命令删除文件 },
  { id: '文件.导出字节码', 名: '文件：编译并导出字节码 (.lyc)…', 执行: 命令导出字节码 },
  { id: '文件.导出预览', 名: '文件：导出 #lnye 界面预览 HTML…', 执行: 命令导出预览HTML },
  { id: '文件.重置', 名: '文件：重置示例工作区…', 执行: 命令重置工作区 },
  { id: '编辑.撤销', 名: '编辑：撤销', 键: 'Ctrl+Z', 执行: 撤销 },
  { id: '编辑.重做', 名: '编辑：重做', 键: 'Ctrl+Y', 执行: 重做 },
  { id: '编辑.查找', 名: '编辑：查找', 键: 'Ctrl+F', 执行: () => 打开查找(false) },
  { id: '编辑.替换', 名: '编辑：替换', 键: 'Ctrl+H', 执行: () => 打开查找(true) },
  { id: '编辑.补全', 名: '编辑：触发代码补全', 键: 'Ctrl+Space', 执行: () => 触发补全(true) },
  { id: '编辑.复制行', 名: '编辑：复制当前行到下一行', 键: 'Ctrl+D', 执行: 命令复制行 },
  { id: '查看.命令面板', 名: '查看：显示所有命令（命令面板）', 键: 'Ctrl+Shift+P', 执行: () => 打开命令面板() },
  { id: '查看.快速打开', 名: '查看：快速打开文件…', 键: 'Ctrl+P', 执行: 打开快速打开 },
  { id: '查看.跳转行', 名: '查看：跳转到行…', 键: 'Ctrl+G', 执行: 命令跳转行 },
  { id: '查看.设置', 名: '查看：设置', 键: 'Ctrl+,', 执行: 打开设置 },
  { id: '查看.主题墨玉', 名: '查看：主题 → 墨玉深空（默认·深色翡翠）', 执行: () => { 设置主题('jade'); 提示('主题：墨玉深空'); } },
  { id: '查看.主题宣纸', 名: '查看：主题 → 宣纸朱砂（米白纸墨）', 执行: () => { 设置主题('paper'); 提示('主题：宣纸朱砂'); } },
  { id: '查看.主题玻璃', 名: '查看：主题 → 霓虹玻璃（琥珀珊瑚·毛玻璃）', 执行: () => { 设置主题('glass'); 提示('主题：霓虹玻璃'); } },
  { id: '查看.主题下一个', 名: '查看：循环切换主题', 执行: 循环主题 },
  { id: '查看.放大', 名: '查看：增大编辑器字号', 执行: () => { 应用字号(状态.设置.字号 + 1); 提示('字号：' + 状态.设置.字号 + 'px'); } },
  { id: '查看.缩小', 名: '查看：减小编辑器字号', 执行: () => { 应用字号(状态.设置.字号 - 1); 提示('字号：' + 状态.设置.字号 + 'px'); } },
  { id: '查看.侧边栏', 名: '查看：文件抽屉（侧边栏）', 键: 'Ctrl+B', 执行: 切换侧边栏 },
  { id: '查看.面板', 名: '查看：输出抽屉（底部面板）', 键: 'Ctrl+`', 执行: 切换面板开合 },
  { id: '查看.设计器', 名: '查看：切换设计器分栏（#lnye 画布）', 键: 'Ctrl+Shift+D', 执行: () => 切换设计器() },
  { id: '查看.搜索', 名: '查看：在工作区中搜索', 键: 'Ctrl+Shift+F', 执行: () => 切换视图('search') },
  { id: '查看.大纲', 名: '查看：显示大纲', 执行: () => 切换视图('outline') },
  { id: '运行.运行', 名: '运行：运行当前文件', 键: 'F5', 执行: () => 运行当前文件() },
  { id: '运行.检查', 名: '运行：仅编译检查（不运行）', 执行: 命令编译检查 },
  { id: '运行.停止', 名: '运行：停止运行', 执行: 停止运行 },
  { id: '运行.预览', 名: '运行：网页预览（#lnye 界面）', 执行: 打开网页预览 },
  { id: '运行.打包', 名: '运行：三端打包说明（网页 / EXE / APK）', 执行: 打开三端打包说明 },
  { id: '面板.输出', 名: '面板：显示输出', 执行: () => 切换面板('output') },
  { id: '面板.问题', 名: '面板：显示问题', 执行: () => 切换面板('problems') },
  { id: '面板.终端', 名: '面板：显示终端', 执行: () => 切换面板('terminal') },
  { id: '帮助.快捷键', 名: '帮助：键盘快捷键', 执行: 打开快捷键说明 },
  { id: '帮助.关于', 名: '帮助：关于 LNYE Studio', 执行: 打开关于 }
];

const 菜单定义 = [
  { 名: '文件', 项: ['文件.新建', '文件.打开', '文件.保存', '文件.另存为', '文件.导入', '文件.重命名', '文件.删除', '-', '文件.导出字节码', '文件.导出预览', '-', '文件.重置'] },
  { 名: '编辑', 项: ['编辑.撤销', '编辑.重做', '-', '编辑.查找', '编辑.替换', '编辑.补全', '编辑.复制行'] },
  { 名: '查看', 项: ['查看.命令面板', '查看.快速打开', '查看.跳转行', '查看.设置', '-', '查看.主题墨玉', '查看.主题宣纸', '查看.主题玻璃', '查看.主题下一个', '-', '查看.放大', '查看.缩小', '查看.搜索', '查看.大纲', '-', '查看.侧边栏', '查看.面板', '查看.设计器'] },
  { 名: '运行', 项: ['运行.运行', '运行.检查', '运行.停止', '-', '运行.预览', '运行.打包'] },
  { 名: '面板', 项: ['面板.输出', '面板.问题', '面板.终端'] },
  { 名: '帮助', 项: ['帮助.快捷键', '帮助.关于'] }
];

function 执行命令(id) {
  const cmd = 命令表.find(c => c.id === id);
  if (!cmd) { 提示('未知命令：' + id, 'err'); return; }
  try {
    const r = cmd.执行();
    if (r && typeof r.then === 'function') r.catch(e => 提示('命令出错：' + (e && e.message ? e.message : e), 'err'));
  } catch (e) {
    提示('命令出错：' + (e && e.message ? e.message : e), 'err');
  }
}

/* ---------- 菜单栏 ---------- */
let 当前下拉 = null;

function 关闭下拉() {
  const r = $('#dropdown-root'); if (r) r.innerHTML = '';
  当前下拉 = null;
  $$('.menu-btn.open').forEach(b => b.classList.remove('open'));
}

function 渲染菜单() {
  const bar = $('#menubar');
  if (!bar) return;
  bar.innerHTML = 菜单定义.map(m => '<button class="menu-btn" data-menu="' + 转义(m.名) + '">' + 转义(m.名) + '</button>').join('');
}

function 打开下拉(菜单, 锚点) {
  关闭下拉();
  const dd = document.createElement('div');
  dd.className = 'dropdown';
  for (const id of 菜单.项) {
    if (id === '-') { const sep = document.createElement('div'); sep.className = 'dd-sep'; dd.appendChild(sep); continue; }
    const cmd = 命令表.find(c => c.id === id);
    if (!cmd) continue;
    const it = document.createElement('div');
    it.className = 'dd-item';
    it.innerHTML = '<span>' + 转义(cmd.名.replace(/^[^：]+：/, '')) + '</span>' + (cmd.键 ? '<span class="dd-key">' + 转义(cmd.键) + '</span>' : '');
    it.addEventListener('click', () => { 关闭下拉(); 执行命令(id); });
    dd.appendChild(it);
  }
  $('#dropdown-root').appendChild(dd);
  let r = { left: 8, bottom: 38 };
  try { r = 锚点.getBoundingClientRect(); } catch (e) {}
  dd.style.left = Math.round(r.left) + 'px';
  dd.style.top = Math.round(r.bottom) + 2 + 'px';
  锚点.classList.add('open');
  当前下拉 = dd;
}

/* ---------- 命令面板 / 快速打开 ---------- */
let 面板模式 = 'commands';
let 面板条目 = [], 面板选中 = 0;

function 打开命令面板() {
  面板模式 = 'commands';
  const ov = $('#palette-overlay');
  if (!ov) return;
  ov.classList.add('open');
  const inp = $('#palette-input');
  inp.value = ''; inp.placeholder = '输入命令名称…（↑↓ 选择 · Enter 执行 · Esc 关闭）';
  刷新面板列表();
  setTimeout(() => { try { inp.focus(); } catch (e) {} }, 20);
}

function 打开快速打开() {
  面板模式 = 'files';
  const ov = $('#palette-overlay');
  if (!ov) return;
  ov.classList.add('open');
  const inp = $('#palette-input');
  inp.value = ''; inp.placeholder = '输入文件名或路径快速打开…';
  刷新面板列表();
  setTimeout(() => { try { inp.focus(); } catch (e) {} }, 20);
}

function 关闭面板() {
  const ov = $('#palette-overlay'); if (ov) ov.classList.remove('open');
}

function 刷新面板列表() {
  const inp = $('#palette-input');
  const q = ((inp && inp.value) || '').trim().toLowerCase();
  const list = $('#palette-list');
  if (!list) return;
  if (面板模式 === 'commands') {
    面板条目 = 命令表.filter(c => !q || c.名.toLowerCase().indexOf(q) >= 0 || c.id.toLowerCase().indexOf(q) >= 0);
    面板选中 = 0;
    list.innerHTML = 面板条目.length
      ? 面板条目.map((c, i) => '<div class="pal-item' + (i === 0 ? ' active' : '') + '" data-i="' + i + '"><span>' + 转义(c.名) + '</span>' + (c.键 ? '<span class="pal-key">' + 转义(c.键) + '</span>' : '') + '</div>').join('')
      : '<div class="pal-empty">没有匹配的命令</div>';
  } else {
    面板条目 = Object.keys(状态.文件).sort().filter(p => !q || p.toLowerCase().indexOf(q) >= 0);
    面板选中 = 0;
    list.innerHTML = 面板条目.length
      ? 面板条目.map((p, i) => '<div class="pal-item' + (i === 0 ? ' active' : '') + '" data-i="' + i + '"><span>' + 转义(基名(p)) + '</span><span class="pal-sub">' + 转义(目录名(p) || '工作区') + '</span></div>').join('')
      : '<div class="pal-empty">没有匹配的文件（新建文件请用命令面板的「文件：新建文件」）</div>';
  }
}

function 移动面板选中(方向) {
  const list = $('#palette-list');
  if (!list || !面板条目.length) return;
  面板选中 = (面板选中 + 方向 + 面板条目.length) % 面板条目.length;
  $$('.pal-item', list).forEach((el, i) => el.classList.toggle('active', i === 面板选中));
  const cur = list.querySelector('.pal-item.active');
  if (cur && typeof cur.scrollIntoView === 'function') { try { cur.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
}

function 执行面板选中(i) {
  const it = 面板条目[i === undefined ? 面板选中 : i];
  if (!it) return;
  const 模式 = 面板模式;
  关闭面板();
  if (模式 === 'commands') 执行命令(it.id);
  else 打开文件(it);
}

/* ---------- 全局事件绑定 ---------- */
function 绑定全局事件() {
  /* 标题栏 */
  const on = (id, fn) => { const el = $('#' + id); if (el) el.addEventListener('click', fn); };
  on('btn-run', () => { if (状态.运行中) 停止运行(); else 运行当前文件(); });
  on('btn-preview', 打开网页预览);
  on('btn-preview-mini', 打开网页预览);
  on('btn-theme', 循环主题);
  on('btn-settings', 打开设置);
  on('act-settings', 打开设置);
  on('act-run', () => { if (状态.运行中) 停止运行(); else 运行当前文件(); });
  on('btn-mobile-menu', 打开命令面板);
  on('btn-split-toggle', () => 切换设计器());
  on('designer-preview-btn', 打开网页预览);
  on('btn-panel-stop', 停止运行);
  on('btn-panel-clear', 清空当前面板);
  on('btn-panel-close', 切换面板开合);
  on('sb-problems', () => 切换面板('problems'));
  on('sb-pos', 命令跳转行);
  on('sb-encoding', 打开设置);
  on('sb-indent', 打开设置);
  on('sb-lang', 打开关于);
  on('sb-env', 打开三端打包说明);

  /* 活动栏 */
  $$('#activitybar .act-btn[data-view]').forEach(b => b.addEventListener('click', () => 切换视图(b.getAttribute('data-view'))));

  /* 菜单栏 */
  const bar = $('#menubar');
  if (bar) {
    bar.addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('.menu-btn') : null;
      if (!btn) return;
      const 名 = btn.getAttribute('data-menu');
      if (btn.classList.contains('open')) { 关闭下拉(); return; }
      const 菜单 = 菜单定义.find(m => m.名 === 名);
      if (菜单) 打开下拉(菜单, btn);
    });
  }
  document.addEventListener('mousedown', (e) => {
    if (!当前下拉) return;
    const t = e.target;
    if (t && t.closest && (t.closest('.dropdown') || t.closest('.menu-btn'))) return;
    关闭下拉();
  });

  /* 文件树 */
  const tree = $('#file-tree');
  if (tree) {
    tree.addEventListener('click', (e) => {
      const t = e.target;
      const row = t && t.closest ? t.closest('[data-path],[data-dir]') : null;
      if (!row) return;
      if (row.hasAttribute('data-path')) { 打开文件(row.getAttribute('data-path')); 关闭移动侧栏(); }
      else {
        const d = row.getAttribute('data-dir');
        状态.折叠[d] = !状态.折叠[d];
        存储.存('折叠', 状态.折叠);
        渲染文件树();
      }
    });
  }

  /* 侧栏动作 */
  const sa = $('#side-actions');
  if (sa) {
    sa.addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('[data-side]') : null;
      if (!btn) return;
      const a = btn.getAttribute('data-side');
      if (a === 'new-file') 命令新建文件();
      else if (a === 'import-file') 命令导入文件();
      else if (a === 'refresh') 渲染文件树();
      else if (a === 'refresh-search') 执行搜索($('#search-input') ? $('#search-input').value : '');
    });
  }

  /* 标签页 */
  const tabs = $('#tabs');
  if (tabs) {
    tabs.addEventListener('click', (e) => {
      const t = e.target;
      const close = t && t.closest ? t.closest('[data-close]') : null;
      if (close) { e.stopPropagation(); 关闭标签(close.getAttribute('data-close')); return; }
      const tab = t && t.closest ? t.closest('.tab') : null;
      if (tab) 打开文件(tab.getAttribute('data-path'));
    });
  }

  /* 搜索 */
  const si = $('#search-input');
  if (si) {
    let 定时 = 0;
    si.addEventListener('input', () => { clearTimeout(定时); 定时 = setTimeout(() => 执行搜索(si.value), 180); });
    si.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(定时); 执行搜索(si.value); } });
  }
  const sr = $('#search-results');
  if (sr) {
    sr.addEventListener('click', (e) => {
      const hit = e.target.closest ? e.target.closest('.search-hit') : null;
      if (!hit) return;
      const 文件 = hit.getAttribute('data-file'), 行 = parseInt(hit.getAttribute('data-line'), 10) || 1;
      if (打开文件(文件)) { 跳转到(行, 1); 关闭移动侧栏(); }
    });
  }

  /* 大纲 */
  const ol = $('#outline-list');
  if (ol) {
    ol.addEventListener('click', (e) => {
      const it = e.target.closest ? e.target.closest('.outline-item') : null;
      if (!it) return;
      跳转到(parseInt(it.getAttribute('data-line'), 10) || 1, 1);
      关闭移动侧栏();
    });
  }

  /* 底部面板标签 */
  $$('.ptab').forEach(b => b.addEventListener('click', () => 切换面板(b.getAttribute('data-panel'))));

  /* 问题面板跳转 */
  const pc = $('#problems-content');
  if (pc) {
    pc.addEventListener('click', (e) => {
      const it = e.target.closest ? e.target.closest('.problem-item') : null;
      if (!it) return;
      跳转到(parseInt(it.getAttribute('data-line'), 10) || 1, 1);
    });
  }

  /* 终端 */
  const ti = $('#term-input');
  if (ti) {
    ti.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const v = ti.value; ti.value = '';
        处理终端命令(v);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (终端历史位 > 0) { 终端历史位--; ti.value = 终端历史[终端历史位] || ''; }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (终端历史位 < 终端历史.length - 1) { 终端历史位++; ti.value = 终端历史[终端历史位] || ''; }
        else { 终端历史位 = 终端历史.length; ti.value = ''; }
      }
      e.stopPropagation();
    });
  }

  /* 查找替换 */
  const fi = $('#find-input');
  if (fi) {
    fi.addEventListener('input', () => 刷新查找(false));
    fi.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); 定位下一匹配(e.shiftKey ? -1 : 1); }
      else if (e.key === 'Escape') { e.preventDefault(); 关闭查找(); }
      e.stopPropagation();
    });
  }
  const ri = $('#replace-input');
  if (ri) ri.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); 替换当前(); }
    else if (e.key === 'Escape') { e.preventDefault(); 关闭查找(); }
    e.stopPropagation();
  });
  on('find-next', () => 定位下一匹配(1));
  on('find-prev', () => 定位下一匹配(-1));
  on('find-close', 关闭查找);
  on('replace-one', 替换当前);
  on('replace-all', 全部替换);

  /* 命令面板 */
  const pi = $('#palette-input');
  if (pi) {
    pi.addEventListener('input', 刷新面板列表);
    pi.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); 移动面板选中(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); 移动面板选中(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); 执行面板选中(); }
      else if (e.key === 'Escape') { e.preventDefault(); 关闭面板(); }
      e.stopPropagation();
    });
  }
  const pl = $('#palette-list');
  if (pl) {
    pl.addEventListener('click', (e) => {
      const it = e.target.closest ? e.target.closest('.pal-item') : null;
      if (it) 执行面板选中(Number(it.getAttribute('data-i')));
    });
  }
  const po = $('#palette-overlay');
  if (po) po.addEventListener('mousedown', (e) => { if (e.target === po) 关闭面板(); });

  /* 手机端 代码 / 设计器 切换 */
  $$('#mobile-switch button').forEach(b => b.addEventListener('click', () => 应用移动视图(b.getAttribute('data-mv'))));

  /* 分栏拖拽 */
  const sp = $('#splitter');
  if (sp) {
    let 拖 = false;
    sp.addEventListener('pointerdown', (e) => {
      拖 = true; sp.classList.add('dragging');
      try { sp.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    document.addEventListener('pointermove', (e) => {
      if (!拖) return;
      const cont = $('#editor-container');
      if (!cont) return;
      const r = cont.getBoundingClientRect();
      if (!r.width) return;
      const 宽 = Math.max(240, Math.min(r.width - 280, r.right - e.clientX));
      状态.分区比例 = 宽 / r.width;
      应用分区宽度();
    });
    document.addEventListener('pointerup', () => {
      if (!拖) return;
      拖 = false; sp.classList.remove('dragging');
      存储.存('分区比例', 状态.分区比例);
    });
  }

  /* 全局键盘 */
  document.addEventListener('keydown', (e) => {
    const ctrl = e.ctrlKey || e.metaKey;
    const key = e.key;
    const 小 = key.length === 1 ? key.toLowerCase() : key;
    if (key === 'F5') { e.preventDefault(); if (状态.运行中) 停止运行(); else 运行当前文件(); return; }
    if (ctrl && 小 === 's') { e.preventDefault(); 立即保存(); return; }
    if (ctrl && e.shiftKey && 小 === 'p') { e.preventDefault(); 打开命令面板(); return; }
    if (ctrl && !e.shiftKey && 小 === 'p') { e.preventDefault(); 打开快速打开(); return; }
    if (ctrl && 小 === 'g') { e.preventDefault(); 命令跳转行(); return; }
    if (ctrl && key === '`') { e.preventDefault(); 切换面板开合(); return; }
    if (ctrl && 小 === 'b') { e.preventDefault(); 切换侧边栏(); return; }
    if (ctrl && key === ',') { e.preventDefault(); 打开设置(); return; }
    if (ctrl && e.shiftKey && 小 === 'd') { e.preventDefault(); 切换设计器(); return; }
    if (ctrl && e.shiftKey && 小 === 'e') { e.preventDefault(); 切换视图('explorer'); return; }
    if (ctrl && e.shiftKey && 小 === 'f') { e.preventDefault(); 切换视图('search'); return; }
    if (key === 'Escape') {
      const po2 = $('#palette-overlay');
      if (po2 && po2.classList.contains('open')) { 关闭面板(); return; }
      if (当前下拉) { 关闭下拉(); return; }
      const mr = $('#modal-root');
      if (mr && mr.children.length) { /* 模态自己处理关闭按钮；Esc 也关掉 */ mr.innerHTML = ''; return; }
    }
  });

  /* 悬浮抽屉：点外面收起文件抽屉 */
  绑定抽屉外点收起();

  /* 设计器属性面板：拖 #props-resizer 调高度，双击收起/展开 */
  绑定属性面板拖拽();

  /* 窗口尺寸变化 */
  window.addEventListener('resize', () => { 应用分区宽度(); 同步编辑器滚动(); });
}

/* ---------- 启动 ---------- */
function 启动() {
  try {
    填图标();
    const 活动图标 = { explorer: 图标.explorer, search: 图标.search, outline: 图标.outline };
    $$('#activitybar .act-btn[data-view]').forEach(b => { b.innerHTML = 活动图标[b.getAttribute('data-view')] || ''; });
    const setI = (id, ico) => { const el = $('#' + id); if (el) el.innerHTML = ico; };
    setI('act-run', 图标.run); setI('act-settings', 图标.gear);
    setI('btn-split-toggle', 图标.split); setI('btn-preview-mini', 图标.preview);
    setI('btn-panel-stop', 图标.stop); setI('btn-panel-clear', 图标.clear); setI('btn-panel-close', 图标.chevronDown);
    const thIco = $('#btn-theme .tb-ico'); if (thIco) thIco.innerHTML = 图标.theme;
    const runIco = $('#btn-run .tb-ico'); if (runIco) runIco.innerHTML = 图标.run;

    设置主题(状态.主题);
    应用设置();
    初始化工作区();
    渲染菜单();
    绑定全局事件();
    渲染文件树();
    渲染标签页();
    渲染侧栏动作按钮(状态.活动视图);

    终端写('LNYE Studio 终端 · 输入 帮助 查看命令 · 输入 列表 查看工作区文件');
    终端写('提示：顶栏「运行」或 F5 真运行；左侧图标呼出文件/搜索/大纲抽屉，右上 ◲ 呼出 #lnye 设计器抽屉，Ctrl+` 呼出输出抽屉', 'dim');

    初始化属性面板高度();            /* 恢复上次拖好的属性面板高度 */
    状态.设计器开 = false;          /* 新布局：设计器默认收起，作为右侧抽屉呼出 */
    切换设计器(false);
    状态.移动视图 = 'code';          /* 手机端默认先看代码，点「设计器」再切过去 */
    状态.面板开 = false;             /* 输出/终端抽屉默认收起，运行或点状态栏时呼出 */
    const sb0 = $('#sidebar'); if (sb0) sb0.classList.add('hidden');
    同步活动栏();
    应用分区宽度();
    更新移动端切换条();

    if (状态.活动) 打开文件(状态.活动);
    else { 编辑器文本 = ''; ta.value = ''; 重新渲染编辑器(); 更新诊断UI(); 渲染设计器(); 渲染属性面板(); 渲染大纲(); }

    更新运行按钮();
    更新诊断UI();
  } catch (e) {
    /* 启动失败也要让用户看得见 */
    try {
      document.body.insertAdjacentHTML('beforeend', '<div id="ide-boot-error" style="position:fixed;left:8px;bottom:30px;z-index:99999;background:#7f1d1d;color:#fff;padding:8px 12px;border-radius:6px;font-size:12px">IDE 启动出错：' + 转义(e && e.stack ? e.stack : e) + '</div>');
    } catch (e2) {}
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', 启动);
else 启动();

/* 测试/调试钩子（不影响使用） */
globalThis.__IDE__ = {
  LNYE, 状态, 运行当前文件, 打开文件, 渲染设计器, 渲染属性面板, 设置块属性,
  打开命令面板, 打开快速打开, 打开设置, 打开三端打包说明, 处理终端命令, 检查当前文本,
  高亮代码, 收集候选, 打开网页预览, 读取文本: () => 编辑器文本
};