/* ============================================================
 * 02 · 编辑器内核：词法着色 / 渲染 / 光标 / 撤销 / 查找替换 / 诊断
 * ============================================================ */

const ta = $('#input');
let 编辑器文本 = '';
let 撤销栈 = [], 重做栈 = [], 上次编辑时间 = 0;
let 上次光标 = { 起: 0, 止: 0 };
let 诊断定时 = 0, 设计器定时 = 0, 保存定时 = 0, 大纲定时 = 0, 搜测定时 = 0;

/* ---------- 词法着色 ---------- */
const 关键字集 = (function () {
  try { const k = LNYE.关键字表; return new Set(k && typeof k[Symbol.iterator] === 'function' ? Array.from(k) : []); }
  catch (e) { return new Set(); }
})();
const 内置名集 = new Set(['输出','读入','长度','类型','转整数','转小数','转文本','布尔','出错','断言','数学','文本','数组','文件','字节集','内存','系统','网络','注册界面','界面']);
const 控制词集 = new Set(['如果','那么','否则如果','否则','结束','当','循环','从','到','步长','遍历','在','中','函数','返回','跳出','继续','尝试','捕获']);
const 逻辑词集 = new Set(['真','假','空','与','或','非','且','并且','或者']);
const 引号闭 = { '“': '”', '‘': '’', '"': '"', "'": "'" };

function 切片(cls, text) {
  if (!text) return '';
  return '<span class="tok-' + cls + '">' + 转义(text) + '</span>';
}

function 扫描普通行(行, st) {
  let out = '', i = 0;
  const n = 行.length;
  st.上词 = '';
  while (i < n) {
    const c = 行[i];
    if (c === ' ' || c === '\t') { out += c; i++; continue; }
    if (c === '#' || (c === '/' && 行[i + 1] === '/')) { out += 切片('com', 行.slice(i)); break; }
    if (c === '"' || c === "'" || c === '“' || c === '‘') {
      const 闭c = 引号闭[c];
      let j = i + 1;
      while (j < n) {
        if ((c === '"' || c === "'") && 行[j] === '\\') { j += 2; continue; }
        if (行[j] === 闭c) { j++; break; }
        j++;
      }
      out += 切片('str', 行.slice(i, j));
      i = j; st.上词 = ''; continue;
    }
    if (c >= '0' && c <= '9') {
      const m = /^[0-9]+(\.[0-9]+)?/.exec(行.slice(i));
      out += 切片('num', m[0]); i += m[0].length; st.上词 = ''; continue;
    }
    if (/[\p{L}_]/u.test(c)) {
      const m = /^[\p{L}\p{N}_$]+/u.exec(行.slice(i));
      const w = m[0];
      let cls;
      if (st.上词 === '.') cls = 'prop';
      else if (st.上词 === '函数') cls = 'fn';
      else if (关键字集.has(w)) cls = 控制词集.has(w) ? 'kw2' : (逻辑词集.has(w) ? 'kw' : 'kw');
      else if (内置名集.has(w)) cls = 'builtin';
      else cls = 'ident';
      out += 切片(cls, w);
      st.上词 = w; i += w.length; continue;
    }
    if (c === '.') { out += 切片('op', c); i++; st.上词 = '.'; continue; }
    const opm = /^(==|!=|<=|>=|&&|\|\||\*\*|[+\-*\/%<>=!(),\[\]{}:;])/.exec(行.slice(i));
    if (opm) { out += 切片('op', opm[0]); i += opm[0].length; st.上词 = ''; continue; }
    out += 转义(c); i++; st.上词 = '';
  }
  return out;
}

function 扫描界面块段(行, st) {
  let out = '', i = 0;
  const n = 行.length;
  while (i < n) {
    const c = 行[i];
    if (st.花括号 && c === '<') {
      // 标签整段着色：标签名 + 属性名 + 引号值 + 尖括号
      out += 切片('lnye-tag', '<'); i++;
      if (行[i] === '/') { out += 切片('lnye-tag', '/'); i++; }
      const nm = /^[\p{L}\p{N}_]+/u.exec(行.slice(i));
      if (nm) {
        out += 切片(nm[0] === '样式' ? 'lnye-kw' : 'lnye-tag', nm[0]); i += nm[0].length;
      }
      while (i < n && 行[i] !== '>') {
        const ch = 行[i];
        if (ch === ' ' || ch === '\t') { out += ch; i++; continue; }
        if (ch === '/') { out += 切片('lnye-tag', '/'); i++; continue; }
        if (ch === '=') { out += 切片('op', '='); i++; continue; }
        if (ch === '"' || ch === '“' || ch === '‘' || ch === "'") {
          const 闭 = 引号闭[ch] || ch;
          let j = i + 1;
          while (j < n && 行[j] !== 闭) j++;
          if (j < n) j++;
          out += 切片('lnye-quote', 行.slice(i, j)); i = j; continue;
        }
        const am = /^[\p{L}\p{N}_-]+/u.exec(行.slice(i));
        if (am) { out += 切片('attr', am[0]); i += am[0].length; continue; }
        out += 转义(ch); i++;
      }
      if (i < n && 行[i] === '>') { out += 切片('lnye-tag', '>'); i++; }
      continue;
    }
    if (c === '“' || c === '‘' || c === '"' || c === "'") {
      // 中文引号：到同行闭合引号或空白为止（“盒子1 是块名；点击“盒子2”时调用 是事件行）
      // 英文引号：到同行同种引号或行尾为止
      const 中文 = (c === '“' || c === '‘');
      const 闭c = 引号闭[c] || c;
      let j = i + 1;
      while (j < n) {
        if (行[j] === 闭c) { j++; break; }
        if (中文 && /\s/.test(行[j])) break;
        if ((c === '"' || c === "'") && 行[j] === '\\') { j += 2; continue; }
        j++;
      }
      out += 切片('lnye-quote', 行.slice(i, j)); i = j; continue;
    }
    if (st.花括号) {
      if (c === '{') { st.深++; out += 切片('op', c); i++; continue; }
      if (c === '}') {
        st.深--; out += 切片('op', c); i++;
        if (st.深 <= 0) { st.界面块中 = false; st.花括号 = false; }
        continue;
      }
    } else {
      if (c === '(' || c === '（') { st.深++; out += 切片('op', c); i++; continue; }
      if (c === ')' || c === '）') {
        st.深--; out += 切片('op', c); i++;
        if (st.深 <= 0) st.界面块中 = false;
        continue;
      }
    }
    if (c === ' ' || c === '\t') { out += c; i++; continue; }
    const m = /^[\p{L}\p{N}_]+/u.exec(行.slice(i));
    if (m) {
      const w = m[0];
      const 后 = 行.slice(i + w.length);
      let cls = 'lnye-word';
      if (/^\s*[=：]/.test(后)) cls = 'attr';
      else if (/^[0-9]/.test(w)) cls = 'num';
      out += 切片(cls, w); i += w.length; continue;
    }
    out += 切片('op', c); i++;
  }
  return out;
}

function 高亮代码(全文, 错误行集) {
  const 行数组 = String(全文).split('\n');
  const st = { 界面块中: false, 深: 0, 花括号: false, 引号: null, 上词: '' };
  let out = '';
  for (let li = 0; li < 行数组.length; li++) {
    const 原行 = 行数组[li];
    let inner = '';
    if (!st.界面块中) {
      const m = /^([ \t]*)(#lnye)(?![A-Za-z0-9_])/i.exec(原行);
      if (m) {
        const 后 = 原行.slice(m[0].length);
        const 去空 = 后.replace(/^[ \t]+/, '');
        if (去空[0] === '(' || 去空[0] === '（' || 去空[0] === '{') {
          inner += m[1] + 切片('lnye-kw', m[2]);
          st.界面块中 = true; st.深 = 0; st.花括号 = (去空[0] === '{');
          inner += 扫描界面块段(后, st);
          out += 包装高亮行(li, inner, 错误行集);
          continue;
        }
      }
      inner = 扫描普通行(原行, st);
    } else {
      inner = 扫描界面块段(原行, st);
    }
    out += 包装高亮行(li, inner, 错误行集);
  }
  return out;
}

function 包装高亮行(li, inner, 错误行集) {
  return '<div class="hl-line' + (错误行集 && 错误行集.has(li + 1) ? ' err' : '') + '">' + (inner || '\u200b') + '</div>';
}

function 行号HTML(文本) {
  const n = 文本.split('\n').length;
  let h = '';
  for (let i = 1; i <= n; i++) h += '<div class="ln" data-line="' + i + '">' + i + '</div>';
  return h;
}

/* ---------- 渲染与光标 ---------- */
function 取诊断行集() {
  const d = 状态.诊断[状态.活动];
  const s = new Set();
  if (d && d.行) s.add(d.行);
  return s;
}

function 读光标() {
  const pos = ta.selectionStart || 0;
  const 前 = 编辑器文本.slice(0, pos);
  const 行 = 前.split('\n').length;
  const 列 = pos - 前.lastIndexOf('\n');
  const 止 = ta.selectionEnd || pos;
  return { pos, 行, 列, 起: Math.min(pos, 止), 止 };
}

function 更新光标行显示(光标) {
  const lh = 取行高();
  const cur = $('#active-line');
  if (cur) {
    if (状态.设置.当前行高亮) {
      cur.style.display = ''; cur.style.height = lh + 'px';
      cur.style.top = (10 + (光标.行 - 1) * lh - ta.scrollTop) + 'px';
    } else cur.style.display = 'none';
  }
  const gi = $('#gutter-inner');
  if (gi) {
    const olds = gi.querySelector('.ln.cur'); if (olds) olds.classList.remove('cur');
    const g = gi.querySelector('.ln[data-line="' + 光标.行 + '"]');
    if (g) g.classList.add('cur');
  }
  const sb = $('#sb-pos');
  if (sb) {
    if (光标.止 > 光标.起) sb.textContent = '已选 ' + (光标.止 - 光标.起) + ' 字符 · 行 ' + 光标.行 + '，列 ' + 光标.列;
    else sb.textContent = '行 ' + 光标.行 + '，列 ' + 光标.列;
  }
  上次光标 = { 起: 光标.pos, 止: 光标.pos };
}

function 重新渲染编辑器() {
  if (!状态.活动) {
    const hl = $('#hl-code'); if (hl) hl.innerHTML = '';
    $('#gutter-inner').innerHTML = '';
    return;
  }
  const 诊断行 = 取诊断行集();
  $('#hl-code').innerHTML = 高亮代码(编辑器文本, 诊断行);
  $('#gutter-inner').innerHTML = 行号HTML(编辑器文本);
  $$('#gutter-inner .ln.err').forEach(() => {});
  if (诊断行.size) $$('#gutter-inner .ln').forEach(n => { if (诊断行.has(Number(n.getAttribute('data-line')))) n.classList.add('err'); });
  更新光标行显示(读光标());
  同步编辑器滚动();
}

function 同步编辑器滚动() {
  const hl = $('#highlight');
  if (hl) hl.style.transform = 'translate(' + (-ta.scrollLeft || 0) + 'px,' + (-ta.scrollTop || 0) + 'px)';
  const gi = $('#gutter-inner'); if (gi) gi.style.transform = 'translateY(' + (-ta.scrollTop || 0) + 'px)';
  const cur = $('#active-line');
  if (cur && 状态.设置.当前行高亮) {
    const lh = 取行高(); const 光标 = 读光标();
    cur.style.top = (10 + (光标.行 - 1) * lh - ta.scrollTop) + 'px';
  }
  /* 注意：这里不能隐藏补全弹窗——真实浏览器里输入触发 textarea 异步 scroll 事件，
     会在弹窗刚显示后把它立刻关掉；滚动时改为重新定位（见 03-interact.js 的 定位补全） */
  if (typeof 隐藏悬停 === 'function') 隐藏悬停();
}

/* ---------- 跳转 / 滚动 ---------- */
function 滚动到位置(pos) {
  const 前 = 编辑器文本.slice(0, pos);
  const 行 = 前.split('\n').length;
  const lh = 取行高();
  const y = 10 + (行 - 1) * lh;
  const h = ta.clientHeight || 0;
  if (y < ta.scrollTop + lh || (h && y > ta.scrollTop + h - lh * 3)) {
    ta.scrollTop = Math.max(0, y - (h ? h / 2 : 200));
  }
  同步编辑器滚动();
  const 光标 = 读光标(); 更新光标行显示(光标);
  const cur = $('#active-line');
  if (cur && 状态.设置.当前行高亮) cur.style.top = (10 + (光标.行 - 1) * lh - ta.scrollTop) + 'px';
}

function 跳转到(行号, 列号, 长度) {
  if (!状态.活动) return;
  const 行数组 = 编辑器文本.split('\n');
  行号 = Math.max(1, Math.min(行数组.length, Number(行号) || 1));
  let pos = 0;
  for (let i = 0; i < 行号 - 1; i++) pos += 行数组[i].length + 1;
  const 列 = 列号 ? Math.max(1, Math.min(行数组[行号 - 1].length + 1, 列号)) : 1;
  pos += 列 - 1;
  try { ta.focus({ preventScroll: true }); } catch (e) { try { ta.focus(); } catch (e2) {} }
  ta.setSelectionRange(pos, pos + (长度 || 0));
  滚动到位置(pos);
}

/* ---------- 文本修改管线 ---------- */
function 标记标签脏(p) {
  状态.脏[p] = true;
  const el = document.querySelector('.tab[data-path="' + (window.CSS && CSS.escape ? CSS.escape(p) : p) + '"]');
  if (el) el.classList.add('dirty');
}

function 处理文本变更(新文本, 来源) {
  if (!状态.活动) return;
  const 旧文本 = 编辑器文本;
  if (新文本 === 旧文本) { 重新渲染编辑器(); return; }
  const now = Date.now();
  if (!(now - 上次编辑时间 < 500 && 撤销栈.length)) {
    撤销栈.push({ 文本: 旧文本, 起: 上次光标.起, 止: 上次光标.止 });
    if (撤销栈.length > 300) 撤销栈.shift();
    重做栈.length = 0;
  }
  上次编辑时间 = now;
  编辑器文本 = 新文本;
  状态.文件[状态.活动] = 新文本;
  if (ta.value !== 新文本) ta.value = 新文本;
  标记标签脏(状态.活动);
  重新渲染编辑器();
  排程诊断(); 排程设计器(); 排程保存(); 排程大纲();
  if (来源 === '输入' && 状态.设置.补全) 触发补全(false);
  if (来源 !== '输入') 隐藏补全();
}

function 排程诊断() { clearTimeout(诊断定时); 诊断定时 = setTimeout(() => { 运行诊断(); }, 320); }
function 排程设计器() { clearTimeout(设计器定时); 设计器定时 = setTimeout(() => { 渲染设计器(); 渲染属性面板(); }, 140); }
function 排程保存() { clearTimeout(保存定时); 保存定时 = setTimeout(() => { 保存工作区(); }, 700); }
function 排程大纲() { clearTimeout(大纲定时); 大纲定时 = setTimeout(() => { if (typeof 渲染大纲 === 'function') 渲染大纲(); }, 380); }

function 保存工作区() {
  if (状态.活动) 状态.文件[状态.活动] = 编辑器文本;
  if (状态.设置.自动保存) {
    存储.存('文件', 状态.文件);
    存储.存('标签', 状态.标签);
    存储.存('活动', 状态.活动);
    状态.脏 = {};
    if (typeof 渲染标签页 === 'function') 渲染标签页();
  }
  const el = $('#sb-status');
  if (el && !状态.运行中) {
    el.textContent = '● 已保存';
    setTimeout(() => { if (!状态.运行中 && el.textContent === '● 已保存') el.textContent = '● 就绪'; }, 900);
  }
    }

/* 手动保存命令：忽略自动保存开关 */
function 立即保存() {
  if (状态.活动) 状态.文件[状态.活动] = 编辑器文本;
  存储.存('文件', 状态.文件); 存储.存('标签', 状态.标签); 存储.存('活动', 状态.活动); 存储.存('设置', 状态.设置);
  状态.脏 = {};
  if (typeof 渲染标签页 === 'function') 渲染标签页();
  提示('已保存到浏览器本地存储（下一次打开自动恢复）', 'ok');
  const el = $('#sb-status'); if (el) { el.textContent = '● 已保存'; setTimeout(() => { if (!状态.运行中) el.textContent = '● 就绪'; }, 900); }
}

/* 替换选区（用于 Tab / 回车缩进 / 自动配对） */
function 替换选区(文本, 之后光标偏移) {
  const 起 = ta.selectionStart, 止 = ta.selectionEnd;
  try {
    ta.setRangeText(文本, 起, 止, 'end');
  } catch (e) {
    const v = ta.value; ta.value = v.slice(0, 起) + 文本 + v.slice(止);
  }
  const 新pos = 起 + 文本.length + (之后光标偏移 || 0);
  if (之后光标偏移) ta.setSelectionRange(新pos, 新pos);
  处理文本变更(ta.value, '编辑');
}

/* ---------- 撤销 / 重做 ---------- */
function 重置撤销() { 撤销栈 = []; 重做栈 = []; 上次编辑时间 = 0; }

function 应用快照(s) {
  ta.value = s.文本;
  编辑器文本 = s.文本;
  状态.文件[状态.活动] = s.文本;
  const len = s.文本.length;
  try { ta.setSelectionRange(Math.min(s.起 || 0, len), Math.min(s.止 || 0, len)); } catch (e) {}
  上次编辑时间 = 0;
  重新渲染编辑器();
  标记标签脏(状态.活动);
  排程诊断(); 排程设计器(); 排程保存(); 排程大纲();
}

function 撤销() {
  if (!状态.活动) return;
  if (!撤销栈.length) { 提示('没有可撤销的操作'); return; }
  const 当前 = 读光标();
  重做栈.push({ 文本: 编辑器文本, 起: 当前.pos, 止: 当前.pos });
  const s = 撤销栈.pop();
  应用快照(s);
  隐藏补全();
}

function 重做() {
  if (!状态.活动) return;
  if (!重做栈.length) { 提示('没有可重做的操作'); return; }
  const 当前 = 读光标();
  撤销栈.push({ 文本: 编辑器文本, 起: 当前.pos, 止: 当前.pos });
  const s = 重做栈.pop();
  应用快照(s);
  隐藏补全();
}

/* ---------- 诊断（编译检查） ---------- */
function 检查当前文本() {
  const 文本 = 编辑器文本;
  let 结果 = null;
  try {
    const r = LNYE.检查源码(文本, 状态.活动 || '程序.ly');
    if (!r.成功) 结果 = r.错误;
  } catch (e) {
    结果 = { 名称: '内部错误', 信息: String(e && e.message ? e.message : e), 行: 0 };
  }
  if (!结果) {
    try {
      const 块s = LNYE.扫描界面块(文本);
      for (const b of 块s) {
        if (b.解析错误) { 结果 = { 名称: '界面语法错误', 信息: b.解析错误, 行: b.解析错误行 || b.起始行 || 0 }; break; }
      }
    } catch (e) { /* ignore */ }
  }
  return 结果;
}

function 运行诊断() {
  if (!状态.活动) return;
  const 结果 = 检查当前文本();
  状态.诊断[状态.活动] = 结果;
  更新诊断UI();
  // 只刷新高亮层的波浪线
  if (状态.活动) {
    const 错误行 = 取诊断行集();
    $('#hl-code').innerHTML = 高亮代码(编辑器文本, 错误行);
    $$('#gutter-inner .ln').forEach(n => n.classList.toggle('err', 错误行.has(Number(n.getAttribute('data-line')))));
  }
}

function 更新诊断UI() {
  const 诊断 = 状态.诊断[状态.活动] || null;
  const n = 诊断 ? 1 : 0;
  const sbp = $('#sb-problems');
  if (sbp) {
    sbp.innerHTML = '<span style="display:inline-flex;align-items:center;gap:3px">✖ ' + n + '</span>　⚠ 0';
    sbp.classList.toggle('err', n > 0);
  }
  const pc = $('#prob-count'); if (pc) pc.textContent = n;
  const box = $('#problems-content');
  if (box) {
    if (!诊断) box.innerHTML = '<div class="problem-empty">没有发现问题。代码编译检查通过 ✔</div>';
    else {
      box.innerHTML = '<div class="problem-item" data-line="' + (诊断.行 || 1) + '">' +
        '<span class="pi-ico">' + 图标.error + '</span>' +
        '<div class="pi-msg">' + 转义(诊断.信息) +
        '<div><span class="pi-loc">' + 转义(状态.活动 || '') + ' · 第 ' + (诊断.行 || '?') + ' 行 · ' + 转义(诊断.名称 || '错误') + '</span></div></div></div>';
    }
  }
}

/* ---------- 查找 / 替换 ---------- */
let 查找匹配 = [], 查找索引 = -1;

function 打开查找(带替换) {
  const w = $('#find-widget');
  w.style.display = 'flex';
  const row2 = w.querySelectorAll('.fw-row')[1];
  if (row2) row2.style.display = 带替换 ? 'flex' : 'none';
  const inp = $('#find-input');
  const 光标 = 读光标();
  const 选中 = 编辑器文本.slice(光标.起, 光标.止);
  if (选中 && 选中.indexOf('\n') < 0) inp.value = 选中;
  inp.focus(); try { inp.select(); } catch (e) {}
  if (inp.value) 刷新查找(false, true);
}

function 关闭查找() {
  $('#find-widget').style.display = 'none';
  try { ta.focus(); } catch (e) {}
}

function 刷新查找(定位, 不提示) {
  const q = $('#find-input').value;
  查找匹配 = []; 查找索引 = -1;
  if (q) {
    const 低 = 编辑器文本.toLowerCase(), ql = q.toLowerCase();
    let idx = 0;
    while (true) {
      const p = 低.indexOf(ql, idx);
      if (p < 0) break;
      查找匹配.push(p);
      idx = p + Math.max(1, q.length);
      if (查找匹配.length > 5000) break;
    }
  }
  $('#find-count').textContent = q ? (查找匹配.length ? 查找匹配.length + ' 个结果' : '无结果') : '';
  if (定位 && 查找匹配.length) 定位下一匹配(1);
}

function 定位下一匹配(方向) {
  if (!查找匹配.length) return;
  const pos = 查找索引 >= 0 ? (查找匹配[查找索引] + (方向 > 0 ? 1 : 0)) : ta.selectionEnd;
  let i;
  if (方向 > 0) {
    i = -1;
    for (let k = 0; k < 查找匹配.length; k++) if (查找匹配[k] >= pos) { i = k; break; }
    if (i < 0) i = 0;
  } else {
    i = -1;
    for (let k = 查找匹配.length - 1; k >= 0; k--) if (查找匹配[k] < pos) { i = k; break; }
    if (i < 0) i = 查找匹配.length - 1;
  }
  查找索引 = i;
  const s = 查找匹配[i], e = s + $('#find-input').value.length;
  try { ta.setSelectionRange(s, e); } catch (err) {}
  $('#find-count').textContent = (i + 1) + ' / ' + 查找匹配.length;
  滚动到位置(s);
}

function 替换当前() {
  const q = $('#find-input').value, r = $('#replace-input').value;
  if (!q) return;
  let s = ta.selectionStart, e = ta.selectionEnd;
  if (!(e > s && 编辑器文本.slice(s, e).toLowerCase() === q.toLowerCase())) {
    if (查找匹配.length) { 定位下一匹配(1); s = 查找匹配[查找索引]; e = s + q.length; }
    else return;
  }
  const 新 = 编辑器文本.slice(0, s) + r + 编辑器文本.slice(e);
  ta.value = 新;
  处理文本变更(新, '替换');
  try { ta.setSelectionRange(s + r.length, s + r.length); } catch (err) {}
  更新光标行显示(读光标());
  刷新查找(false);
  if (查找匹配.length) 定位下一匹配(1);
}

function 全部替换() {
  const q = $('#find-input').value, r = $('#replace-input').value;
  if (!q) return;
  const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  let n = 0;
  const 新 = 编辑器文本.replace(re, function () { n++; return r; });
  if (!n) { 提示('没有可替换的匹配'); return; }
  ta.value = 新;
  处理文本变更(新, '替换');
  刷新查找(false);
  提示('已替换 ' + n + ' 处', 'ok');
}