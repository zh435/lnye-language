'use strict';
/* 玲语言 · 界面声明语法（v1.4.20 · 结构标签 + <样式> 中文 CSS，唯一语法）
 *
 *   #lnye{
 *     <页面>
 *       <!-- 注释 -->
 *       <块 标识="锁屏" 类="锁屏">文字</块>
 *       <图片 标识="壁纸" 类="壁纸" 源="image_25600"/>
 *     </页面>
 *     <样式>
 *       .锁屏 { 宽: 300px; 高: 600px; 位置: 相对; }
 *     </样式>
 *     {后端
 *       点击“锁屏”时调用=解锁
 *     }
 *   }
 *
 * 规则（独立语言 v1.4.20 内核）：
 *   1. 标签只能用固定词表（页面/块/行内/文字/段落/标题1~6/图片/按钮/…）；
 *      节点名字写 标识="…"，不许自造 <锁屏> 这种标签。
 *   2. 标签只留结构/事件属性；宽高颜色字号等外观全部写进 <样式> 块，
 *      每行一条 属性: 值;，不允许 宽=300px; 分号写法、无引号值。
 *   3. 图片/输入框/换行/分割线 是自闭合标签，必须写 <图片 …/>。
 *   4. 文字直接写在标签之间；事件写在标签属性上（点击/上滑…）或 {后端 … } 里按 标识 绑定。
 *   5. 旧语法（#lnye（…）引号块、分号属性块、颜色=、新旧混写）一律报错，带 行/列 与修复建议，不兼容。
 */

/* ============================ 一、固定词表 ============================ */

const 标签别名 = {
  '页面': 'html', 'html': 'html',
  '主体': 'body', 'body': 'body',
  '块': 'div', 'div': 'div',
  '行内': 'span', 'span': 'span',
  '文字': 'span',
  '段落': 'p', 'p': 'p',
  '标题1': 'h1', '标题2': 'h2', '标题3': 'h3', '标题4': 'h4', '标题5': 'h5', '标题6': 'h6',
  '标题': 'h1', 'h1': 'h1', 'h2': 'h2', 'h3': 'h3', 'h4': 'h4', 'h5': 'h5', 'h6': 'h6',
  '图片': 'img', 'img': 'img',
  '按钮': 'button', 'button': 'button',
  '输入框': 'input', 'input': 'input',
  '文本域': 'textarea', 'textarea': 'textarea',
  '表单': 'form', 'form': 'form',
  '链接': 'a', 'a': 'a',
  '列表': 'ul', 'ul': 'ul', '列表项': 'li', 'li': 'li',
  '表格': 'table', 'table': 'table', '表行': 'tr', 'tr': 'tr', '单元格': 'td', 'td': 'td',
  '头部': 'header', 'header': 'header', '页脚': 'footer', 'footer': 'footer',
  '导航': 'nav', 'nav': 'nav', '区域': 'section', 'section': 'section',
  '文章': 'article', 'article': 'article', '侧栏': 'aside', 'aside': 'aside',
  '换行': 'br', 'br': 'br', '分割线': 'hr', 'hr': 'hr'
};
const 自闭合标签 = new Set(['img', 'input', 'br', 'hr']);
const 事件属性 = new Set(['点击', '双击', '长按', '上滑', '下滑', '左滑', '右滑', '滑动']);
/* 结构标签只允许写结构属性；外观属性一律进 <样式> 块 */
const 结构属性 = new Set(['标识', '类', '源', '替代文字', '占位', '值', '类型', '链接', '禁用', '提示']);
const 样式属性 = new Set([
  '宽', '高', '圆角', '背景色', '背景图', '文字色', '字号', '字重', '字体',
  '字间距', '横向缩放', '数字等宽', '图片宽', '图片高', '图片缩放', '图片填充', '裁剪',
  '位置', '上', '右', '下', '左', '对齐', '竖对齐', '背景大小', '背景重复', '背景位置',
  '显示', '排列', '外边距', '内边距', '透明度', '层级'
]);
const 属性名表 = new Set([...结构属性, ...样式属性]);

/* ============================ 二、基础工具 ============================ */

const 左引号 = new Set(['“', '"', '‘', "'"]);
const 配对引号 = { '“': '”', '‘': '’', '"': '"', "'": "'" };

function 是空白(c) { return c === ' ' || c === '\t' || c === '\r' || c === '\n'; }
function 是标识字符(c) { return /[\p{L}\p{N}_]/u.test(c); }
function 去首尾空白(s) { return String(s).replace(/^[\s\u3000]+|[\s\u3000]+$/g, ''); }

function 建语法错误(信息, 行) {
  const e = new Error(信息);
  e.name = '语法错误';
  e.行 = 行 || 0;
  return e;
}

function 旧语法错误(提示, 行) {
  const e = new Error('第 ' + 行 + ' 行：旧语法已废弃：' + 提示);
  e.name = '语法错误';
  e.行 = 行;
  return e;
}

/* ============================ 三、从源码里切出 #lnye{ … } 整块 ============================ */

function 提取界面块(源, i, 起始行) {
  const n = 源.length;
  if (!/^#lnye(?![A-Za-z0-9_])/i.test(源.slice(i, i + 5))) return null;
  let j = i + 5;
  while (j < n && 是空白(源[j])) j++;
  if (j >= n) return null;
  const 开 = 源[j];
  if (开 === '(' || 开 === '（') {
    const 行 = 起始行 + (源.slice(i, j).match(/\n/g) || []).length;
    throw 旧语法错误('#lnye（…）引号块不再支持，界面内容必须写在 #lnye{ … } 里，节点写 <块 标识="名字" 宽="300px">…</块>', 行);
  }
  if (开 !== '{') return null;

  const 开括号行 = 起始行 + (源.slice(i, j).match(/\n/g) || []).length;
  let 深 = 1;
  let k = j + 1;
  let 引号态 = null;
  let 结束 = -1;
  while (k < n) {
    const c = 源[k];
    if (引号态) {
      if ((引号态 === '"' || 引号态 === "'") && c === '\\') { k += 2; continue; }
      if (c === 配对引号[引号态]) 引号态 = null;
      k++;
      continue;
    }
    if (左引号.has(c)) { 引号态 = c; k++; continue; }
    if (c === '{') { 深++; k++; continue; }
    if (c === '}') { 深--; if (深 === 0) { 结束 = k; break; } k++; continue; }
    k++;
  }
  if (结束 < 0) {
    const e = new Error('第 ' + 开括号行 + ' 行：#lnye{ … } 根块没有闭合（缺少最外层 }）\n修复建议：在最后一个 </页面> 下面补一个 }');
    e.name = '词法错误';
    e.行 = 开括号行;
    throw e;
  }
  const 内容 = 源.slice(j + 1, 结束);
  const 结束行 = 开括号行 + (内容.match(/\n/g) || []).length;
  return { 内容, 结束索引: 结束, 起始行: 起始行, 结束行: 结束行, 花括号式: true };
}

/* ============================ 四、事件行（{后端 … } 里那一行） ============================ */

const 事件正则 = /^(点击|单击|点按|按下|双击|长按|点一下|点中|上滑|下滑|左滑|右滑|滑动|变化|改变|输入|选择|选中|勾选|加载|显示|隐藏|提交|确认|取消|跳转)\s*[“"‘']?\s*([^”"’'\s时]+?)\s*[”"’']?\s*时\s*(调用|执行|触发|运行|回调|绑定)\s*=\s*(.*?)\s*;?\s*$/;

function 解析事件行(trim, 行号, 块名) {
  const m = trim.match(事件正则);
  if (!m) return null;
  const 事件 = m[1];
  const 元素 = 去首尾空白(m[2]);
  let 目标 = 去首尾空白(m[4]).replace(/;+\s*$/, '');
  let 占位 = false;
  let 调用名 = '';
  if (目标 === '' || /^\*+$/.test(目标)) {
    占位 = true;
  } else {
    目标 = 目标.replace(/^[“"‘']+|[”"’']+$/g, '');
    const 简 = /^([\p{L}_][\p{L}\p{N}_]*)\s*\(\s*\)$/u.exec(目标);
    调用名 = 去首尾空白(简 ? 简[1] : 目标);
  }
  return { 类型: '事件', 事件, 元素, 调用名, 占位, 块名, 行: 行号 };
}

function 收集事件(块列表, 出) {
  出 = 出 || [];
  for (const 块 of 块列表) {
    for (const e of (块.事件 || [])) 出.push(e);
    const 子 = 块.子块 || 块.子 || [];
    if (子 && 子.length) 收集事件(子, 出);
  }
  return 出;
}

function 校验事件目标(根, 事件们) {
  if (!事件们.length) return;
  const 名集 = new Set();
  (function 收(列表) {
    for (const b of 列表 || []) {
      if (b.名) 名集.add(b.名);
      if (b.子块 && b.子块.length) 收(b.子块);
    }
  })(根);
  for (const e of 事件们) {
    if (!名集.has(e.元素)) {
      const 行 = e.行 > 0 ? e.行 : (根[0] && 根[0].行) || 1;
      throw 建语法错误('第 ' + 行 + ' 行：事件「' + e.事件 + '」绑定的标识「' + e.元素 + '」不存在\n修复建议：事件只能按 标识 绑定，先写 <块 标识="' + e.元素 + '">…</块>', 行);
    }
  }
}

/* ============================ 五、中文 HTML 规范字符级解析 ============================ */

class 中文HTML解析器 {
  constructor(内容, 起始行) {
    this.内容 = String(内容 == null ? '' : 内容);
    this.起始行 = 起始行 || 1;
    this.pos = 0;
    this.line = this.起始行;
    this.根 = [];
    this.事件 = [];
    this.样式表 = [];
    this.后端语句 = [];
    this.标识集 = new Set();
  }

  错(信息, 提示, at, atLine) {
    const 位置 = at == null ? this.pos : at;
    const 行 = atLine == null ? this.line : atLine;
    let k = 位置 - 1;
    while (k >= 0 && this.内容[k] !== '\n') k--;
    const 列 = Math.max(1, 位置 - k);
    const 尾巴 = 提示 ? '\n修复建议：' + 提示 : '';
    const e = new Error('第 ' + 行 + ' 行第 ' + 列 + ' 列：' + 信息 + 尾巴);
    e.name = '语法错误';
    e.行 = 行;
    throw e;
  }

  eof() { return this.pos >= this.内容.length; }
  peek() { return this.eof() ? '\0' : this.内容[this.pos]; }
  starts(s) { return this.内容.startsWith(s, this.pos); }
  advance() { const c = this.内容[this.pos++]; if (c === '\n') this.line++; return c; }
  skipInline() { while (!this.eof() && (this.peek() === ' ' || this.peek() === '\t' || this.peek() === '\r')) this.pos++; }
  skipBlank() { while (!this.eof() && 是空白(this.peek())) this.advance(); }
  readName() {
    const begin = this.pos;
    while (!this.eof() && 是标识字符(this.peek())) this.pos++;
    return this.内容.slice(begin, this.pos);
  }
  backendAt(index) {
    if (index >= this.内容.length || this.内容[index] !== '{') return false;
    let j = index + 1;
    while (j < this.内容.length && (this.内容[j] === ' ' || this.内容[j] === '\t' || this.内容[j] === '\r')) j++;
    return this.内容.startsWith('后端', j);
  }
  读注释() {
    this.skipInline();
    if (this.starts('<!--')) {
      this.pos += 4;
      const begin = this.pos;
      while (!this.eof() && !this.starts('-->')) this.advance();
      const 文本 = 去首尾空白(this.内容.slice(begin, this.pos));
      if (!this.eof()) this.pos += 3;
      this.skipBlank();
      return 文本;
    }
    if (this.starts('//')) {
      const begin = this.pos;
      while (!this.eof() && this.peek() !== '\n') this.advance();
      const 文本 = 去首尾空白(this.内容.slice(begin, this.pos));
      this.skipBlank();
      return 文本;
    }
    return null;
  }

  parse() {
    this.skipBlank();
    while (!this.eof()) {
      if (this.读注释() != null) continue;
      if (this.starts('</')) this.错('多余的结束标签，找不到对应的开始标签', '检查标签有没有多写 </…>');
      if (this.peek() === '<') {
        // <样式>…</样式> 是中文 CSS 外观块，单独解析
        const 预览 = this.内容.slice(this.pos, this.pos + 8);
        if (/^<\s*样式\s*(\/?>|[>])/.test(预览)) {
          this.parse样式();
        } else {
          const 块 = this.parse标签();
          if (块.标签 !== 'html' && 块.标签 !== 'body') {
            this.错('根层只能放 <页面>…</页面>', '把 <' + 块.标签名 + '> 放进 <页面 标识="根">…</页面> 里', this.pos, 块.行);
          }
          this.根.push(块);
        }
      } else if (this.backendAt(this.pos)) {
        this.parse后端();
      } else if (this.peek() === '“' || this.peek() === '"' || this.peek() === '‘' || this.peek() === "'") {
        this.错('旧语法已废弃：引号块 “名字 … ” 不再支持', '改成 <块 标识="名字">…</块>');
      } else {
        this.错('根块里只能写 <页面>…</页面>、<样式>…</样式> 或 {后端 … }', '界面内容放进 <页面>，外观写进 <样式>，事件写 {后端 点击“标识”时调用=函数名 }');
      }
      this.skipBlank();
    }
    if (!this.根.length) this.错('界面块是空的', '至少写一个 <页面>…</页面>');
    校验事件目标(this.根, this.事件);
    填充样式(this.样式表, this.根);
    return { 类型: '界面程序', 行: this.起始行, 根: this.根, 事件: this.事件, 样式表: this.样式表, 后端语句: this.后端语句, 语法: 'html' };
  }

  /* 解析 <样式> 块：选择器 .类 / #标识 / 标签名；每行一条 属性: 值; */
  parse样式() {
    const 开位置 = this.pos;
    const 开行 = this.line;
    this.advance(); // <
    this.skipInline();
    this.readName(); // 样式
    this.skipInline();
    let 自闭合 = false;
    if (this.starts('/>')) { this.pos += 2; 自闭合 = true; }
    else if (this.peek() === '>') this.advance();
    else this.错('<样式> 标签写法不正确', '写成 <样式> … </样式>', 开位置, 开行);
    if (自闭合) return;
    while (true) {
      this.skipBlank();
      if (this.eof()) this.错('<样式> 块没有闭合（缺少 </样式>）', '补上 </样式>', 开位置, 开行);
      if (this.starts('</')) {
        const 闭位置 = this.pos;
        this.pos += 2; this.skipInline();
        const 闭名 = this.readName(); this.skipInline();
        if (this.eof() || this.peek() !== '>') this.错('结束标签 </' + 闭名 + '> 缺少 >', '写成 </样式>', 闭位置, this.line);
        this.advance();
        if (闭名 !== '样式') this.错('<样式> 块和结束标签 </' + 闭名 + '> 对不上', '结束标签写成 </样式>', 闭位置, this.line);
        return;
      }
      if (this.读注释() != null) continue;
      // 选择器
      const 选位置 = this.pos;
      let 类型2 = '标签', 名字 = '';
      const c = this.peek();
      if (c === '.') { this.advance(); 类型2 = '类'; 名字 = this.readName(); }
      else if (c === '#') { this.advance(); 类型2 = '标识'; 名字 = this.readName(); }
      else { 名字 = this.readName(); }
      if (!名字) this.错('样式选择器不能为空', '写法：.类名 { 宽: 300px; }、#标识 { … } 或 标签名 { … }', 选位置, this.line);
      if (类型2 === '标签' && !标签别名[名字]) {
        this.错('样式选择器「' + 名字 + '」不是固定标签名', '标签选择器只能用固定标签：页面/块/行内/文字/段落/标题1~6/图片/按钮/…；类用 .类名，标识用 #标识', 选位置, this.line);
      }
      this.skipInline();
      if (this.peek() !== '{') this.错('样式规则「' + (类型2 === '类' ? '.' : 类型2 === '标识' ? '#' : '') + 名字 + '」后面缺少 {', '写法：' + (类型2 === '类' ? '.' : 类型2 === '标识' ? '#' : '') + 名字 + ' { 宽: 300px; }', 选位置, this.line);
      this.advance(); // {
      const 规则 = {};
      while (true) {
        this.skipBlank();
        if (this.eof()) this.错('样式规则「' + 名字 + '」没有闭合（缺少 }）', '补上 }', 选位置, this.line);
        if (this.peek() === '}') { this.advance(); break; }
        if (this.读注释() != null) continue;
        const 键位置 = this.pos;
        const 键行 = this.line;
        const 键 = this.readName();
        if (!键) this.错('样式属性名不能为空', '每行一条：属性: 值;', 键位置, 键行);
        if (!样式属性.has(键)) {
          if (键 === '颜色') this.错('样式属性「颜色」有歧义，已废弃', '文字颜色写 文字色: 白;，盒子背景写 背景色: #102824;', 键位置, 键行);
          this.错('未知样式属性「' + 键 + '」', '可用：宽/高/圆角/背景色/背景图/文字色/字号/字重/字体/字间距/横向缩放/数字等宽/图片宽/图片高/图片缩放/图片填充/裁剪/位置/上/右/下/左/对齐/竖对齐/背景大小/背景重复/背景位置/显示/排列/外边距/内边距/透明度/层级', 键位置, 键行);
        }
        this.skipInline();
        if (this.peek() !== ':') this.错('样式属性「' + 键 + '」后面缺少 :', '写成 ' + 键 + ': 值;', 键位置, 键行);
        this.advance();
        this.skipInline();
        const 值起 = this.pos;
        while (!this.eof() && this.peek() !== ';' && this.peek() !== '\n' && this.peek() !== '}') this.advance();
        const 值 = 去首尾空白(this.内容.slice(值起, this.pos));
        if (!值) this.错('样式属性「' + 键 + '」缺少值', '写成 ' + 键 + ': 值;', 键位置, 键行);
        if (this.peek() === ';') this.advance();
        规则[键] = { 值, 行: 键行 };
      }
      this.样式表.push({ 类型: '样式规则', 选择器: (类型2 === '类' ? '.' : 类型2 === '标识' ? '#' : '') + 名字, 类型2, 名字, 规则, 行: 开行 });
    }
  }

  parse标签() {
    const 开行 = this.line;
    const 开位置 = this.pos;
    this.advance(); // <
    this.skipInline();
    const 标签名 = this.readName();
    if (!标签名) this.错('标签名不能为空', '写成 <块 …>', 开位置, 开行);
    const 标签 = 标签别名[标签名];
    if (!标签) {
      this.错('未知标签「' + 标签名 + '」',
        '只能用固定标签：页面/块/行内/段落/标题1~6/图片/按钮/输入框/文本域/表单/链接/列表/列表项/表格/表行/单元格/头部/页脚/导航/主体/区域/文章/侧栏/换行/分割线；' +
        '要给节点起名字请写 标识="' + 标签名 + '"，例如 <块 标识="' + 标签名 + '">…</块>', 开位置, 开行);
    }
    const 块 = {
      类型: '块', 名: '', 标签: 标签, 标签名: 标签名, 行: 开行, 类: '',
      属性: [], 事件: [], 子块: [], 备注: [], 文字: ''
    };
    let 自闭合 = false;
    while (true) {
      this.skipBlank();
      if (this.eof()) this.错('标签 <' + 标签名 + '> 没有闭合（缺少 </' + 标签名 + '>）', '补上 </' + 标签名 + '>；自闭合标签写成 <' + 标签名 + ' … />', 开位置, 开行);
      if (this.starts('/>')) { this.pos += 2; 自闭合 = true; break; }
      if (this.peek() === '>') { this.advance(); break; }
      if (this.peek() === '<') this.错('标签 <' + 标签名 + '> 里不能再直接写 <', '属性之间用空格分隔，例如 <块 标识="面板" 宽="300px">');
      const 键位置 = this.pos;
      const 键行 = this.line;
      const 键 = this.readName();
      if (!键) {
        if (this.peek() === '“' || this.peek() === '"' || this.peek() === '‘' || this.peek() === "'") {
          this.错('旧语法已废弃：标签里不能套引号块', '改成嵌套 <块 标识="名字">…</块>');
        }
        this.错('这里应该是属性名或标签结束符 >', '属性写成 名字="值"', 键位置, 键行);
      }
      if (键 === '颜色') {
        this.错('属性「颜色」有歧义，已废弃', '文字颜色写 文字色="白"，盒子背景写 背景色="#102824"，外观属性请写进 <样式> 块', 键位置, 键行);
      }
      if (样式属性.has(键)) {
        this.错('「' + 键 + '」是外观属性，禁止写进结构标签',
          '把外观写进 <样式> 块：.类名 { ' + 键 + ': 值; }；结构标签只留 标识/类/源/替代文字/占位/值/类型/链接/禁用/提示/点击', 键位置, 键行);
      }
      if (!结构属性.has(键) && !事件属性.has(键)) {
        this.错('未知属性「' + 键 + '」',
          '结构属性：标识/类/源/替代文字/占位/值/类型/链接/禁用/提示；事件属性：点击/双击/长按/上滑/下滑/左滑/右滑/滑动；外观属性全部写进 <样式> 块',
          键位置, 键行);
      }
      this.skipInline();
      if (this.eof() || this.peek() !== '=') {
        if (this.peek() === '：') this.错('属性「' + 键 + '」后面不能用中文冒号', '写成 ' + 键 + '="值"', 键位置, 键行);
        this.错('属性「' + 键 + '」后面缺少 =', '写成 ' + 键 + '="值"', 键位置, 键行);
      }
      this.advance();
      this.skipInline();
      if (this.eof() || this.peek() !== '"') {
        this.错('属性「' + 键 + '」的值缺少英文双引号',
          '属性值必须用英文双引号，例如 ' + 键 + '="值"；旧写法 ' + 键 + '=值; 已废弃', 键位置, 键行);
      }
      this.advance();
      const 值起 = this.pos;
      while (!this.eof() && this.peek() !== '"') {
        if (this.peek() === '\n') this.错('属性「' + 键 + '」的双引号没有闭合', '同一行写完 ' + 键 + '="值"', 键位置, 键行);
        this.advance();
      }
      if (this.eof()) this.错('属性「' + 键 + '」的双引号没有闭合', '补上结尾的 "', 键位置, 键行);
      const 值 = this.内容.slice(值起, this.pos);
      this.advance(); // 收尾引号
      if (键 === '标识') {
        const v = 值.trim();
        if (!v) this.错('标识不能为空', '标识="面板"', 键位置, 键行);
        if (this.标识集.has(v)) this.错('标识「' + v + '」重复了', '同一个界面里标识必须唯一', 键位置, 键行);
        this.标识集.add(v);
        块.名 = v;
      } else if (事件属性.has(键)) {
        const 目标 = 值.trim();
        let 占位 = false;
        let 调用名 = '';
        if (目标 === '' || /^\*+$/.test(目标)) 占位 = true;
        else {
          const 干净 = 目标.replace(/^[“"‘']+|[”"’']+$/g, '');
          const 简 = /^([\p{L}_][\p{L}\p{N}_]*)\s*(?:\(\s*\))?$/u.exec(干净);
          if (!简) this.错('事件「' + 键 + '」只支持函数名或函数名()', '例如 点击="开关手电筒"；带参数的事件暂不支持', 键位置, 键行);
          调用名 = 简[1];
        }
        块.事件.push({ 类型: '事件', 事件: 键, 元素: '', 调用名, 占位, 块名: '', 行: 键行 });
      } else {
        if (键 === '类') 块.类 = 去首尾空白(值);
        块.属性.push({ 类型: '属性', 键, 值, 行: 键行 });
      }
    }
    if (!自闭合) this.parse子节点(块, 标签名, 开位置, 开行);
    // 兜底：标签里的文字整段长得像「属性=值;」时，按旧写法报错（不静默当文字渲染）
    if (块.文字 && /^[\p{L}_][\p{L}\p{N}_]*\s*=\s*[^\n=]+;?$/u.test(块.文字.trim())) {
      this.错('旧语法已废弃：标签里不能写「属性=值;」',
        '属性写进开始标签：<块 标识="面板" 宽="300px">；文字直接写在标签之间，例如 <标题1>08:08</标题1>', 开位置, 开行);
    }
    if (!块.名) 块.名 = 标签名;
    for (const e of 块.事件) {
      if (e.占位 && !调用名占位允许()) { /* 占位不校验函数名 */ }
      e.元素 = 块.名;
      this.事件.push(e);
    }
    return 块;
  }

  parse子节点(父块, 标签名, 开位置, 开行) {
    const 文本 = [];
    while (true) {
      if (this.eof()) this.错('标签 <' + 标签名 + '> 没有闭合（缺少 </' + 标签名 + '>）', '补上 </' + 标签名 + '>', 开位置, 开行);
      this.skipInline();
      if (this.starts('</')) {
        const 闭行 = this.line;
        const 闭位置 = this.pos;
        this.pos += 2;
        this.skipInline();
        const 闭名 = this.readName();
        this.skipInline();
        if (this.eof() || this.peek() !== '>') this.错('结束标签 </' + 闭名 + '> 缺少 >', '写成 </' + 闭名 + '>', 闭位置, 闭行);
        this.advance();
        if (闭名 !== 标签名) {
          this.错('开始标签 <' + 标签名 + '>（第 ' + 开行 + ' 行）和结束标签 </' + 闭名 + '> 对不上', '结束标签要和开始标签同名：</' + 标签名 + '>', 闭位置, 闭行);
        }
        break;
      }
      const 注释 = this.读注释();
      if (注释 != null) { 父块.备注.push({ 文本: 注释, 行: this.line }); continue; }
      if (this.peek() === '<') { 父块.子块.push(this.parse标签()); continue; }
      if (this.peek() === '{') this.错('{后端 … } 只能放在 #lnye 根块里', '事件统一写到界面块末尾的 {后端 点击“标识”时调用=函数名 }');
      const 起 = this.pos;
      while (!this.eof() && this.peek() !== '<' && this.peek() !== '\n') this.advance();
      const 段 = 去首尾空白(this.内容.slice(起, this.pos));
      if (段) {
        if (/^[\p{L}_][\p{L}\p{N}_]*\s*=/.test(段)) {
          this.错('旧语法已废弃：标签里不能写「属性=值;」', '属性写进开始标签：<块 标识="面板" 宽="300px">；文字直接写在标签之间，例如 <标题1>08:08</标题1>', 起, this.line);
        }
        文本.push(段);
      }
      if (!this.eof() && this.peek() === '\n') this.advance();
    }
    const 全文 = 去首尾空白(文本.join(' '));
    if (全文) {
      父块.文字 = 全文;
      父块.属性.push({ 类型: '属性', 键: '文字', 值: 全文, 行: 父块.行 });
    }
  }

  parse后端() {
    const 后端行 = this.line;
    this.advance(); // {
    this.skipInline();
    this.advance(); this.advance(); // 后端
    while (true) {
      this.skipBlank();
      if (this.读注释() != null) continue;
      if (this.eof()) this.错('{后端 … } 没有闭合（缺少 }）', '补上 }', this.pos, 后端行);
      if (this.peek() === '}') { this.advance(); return; }
      if (this.peek() === ';') { this.advance(); continue; }
      const 事件行 = this.line;
      const begin = this.pos;
      let 引号 = null;
      let 括号深 = 0;
      let 花括号深 = 0;
      while (!this.eof()) {
        const c = this.peek();
        if (引号) {
          if ((引号 === '"' || 引号 === "'") && c === '\\') { this.advance(); if (!this.eof()) this.advance(); continue; }
          this.advance();
          if (c === 配对引号[引号]) 引号 = null;
          continue;
        }
        if (左引号.has(c)) { 引号 = c; this.advance(); continue; }
        if (c === '(' || c === '（') { 括号深++; this.advance(); continue; }
        if (c === ')' || c === '）') { if (括号深 > 0) 括号深--; this.advance(); continue; }
        if (c === '{') { 花括号深++; this.advance(); continue; }
        if (c === '}') {
          if (花括号深 > 0) { 花括号深--; this.advance(); continue; }
          break;
        }
        if (括号深 === 0 && 花括号深 === 0 && (c === '\n' || c === ';' || c === '}')) break;
        this.advance();
      }
      const 语句 = 去首尾空白(this.内容.slice(begin, this.pos));
      if (!语句) continue;
      const ev = 解析事件行(语句, 事件行, '');
      if (ev) this.事件.push(ev);
      else this.后端语句.push({ 语句, 行: 事件行 });
      if (!this.eof() && this.peek() === ';') this.advance();
    }
  }
}

function 调用名占位允许() { return true; }

/* 容错：外部直接把整段 #lnye{ … } 递进来时只取花括号里的内容 */
function 去外壳(src) {
  const t = String(src == null ? '' : src).replace(/^\s+/, '');
  if (!t.startsWith('#lnye')) return String(src == null ? '' : src);
  const 开 = t.indexOf('{');
  if (开 < 0) return t;
  let 深 = 0, 引号 = null;
  for (let i = 开; i < t.length; i++) {
    const c = t[i];
    if (引号) { if (c === 配对引号[引号]) 引号 = null; continue; }
    if (左引号.has(c)) { 引号 = c; continue; }
    if (c === '{') 深++;
    else if (c === '}') { 深--; if (深 === 0) return t.slice(开 + 1, i); }
  }
  return t.slice(开 + 1);
}

/* ============================ 六、统一入口 ============================ */

function 解析界面块(内容, 起始行) {
  const 正文 = 去外壳(内容);
  const 头 = 正文.replace(/^\s+/, '');
  if (头.startsWith('“') || 头.startsWith('"') || 头.startsWith('‘') || 头.startsWith("'")) {
    throw 旧语法错误('引号块 “名字 … ” 不再支持', 起始行);
  }
  if (头 && !头.startsWith('<') && !头.startsWith('{')) {
    throw 旧语法错误('无标签的属性块不再支持', 起始行);
  }
  return new 中文HTML解析器(正文, 起始行).parse();
}

function 查找块(块列表, 名) {
  for (const 块 of 块列表 || []) {
    if (块.名 === 名) return 块;
    const 子 = 块.子 || 块.子块;
    if (子 && 子.length) {
      const found = 查找块(子, 名);
      if (found) return found;
    }
  }
  return null;
}

/* ============================ 五、描述 → 语法 AST ============================ */

function 文本AST(v, 行) { return { 类型: '文本', 值: String(v), 行 }; }
function 空AST(行) { return { 类型: '空', 行 }; }
function 标识符AST(名, 行) { return { 类型: '标识符', 名, 行 }; }
function 布尔AST(v, 行) { return { 类型: '布尔', 值: !!v, 行 }; }
function 数组AST(元素, 行) { return { 类型: '数组字面量', 元素, 行 }; }
function 表AST(键值, 行) {
  const 键 = [], 值 = [];
  for (const kv of 键值) { 键.push(kv[0]); 值.push(kv[1]); }
  return { 类型: '表字面量', 键, 值, 行 };
}

function 事件转AST(e) {
  const 行 = e.行;
  return 表AST([
    ['事件', 文本AST(e.事件, 行)],
    ['元素', 文本AST(e.元素, 行)],
    ['调用名', 文本AST(e.调用名 || '', 行)],
    ['占位', 布尔AST(e.占位, 行)],
    ['调用', e.占位 ? 空AST(行) : 标识符AST(e.调用名, 行)]
  ], 行);
}

function 块转AST(块) {
  const 行 = 块.行;
  const 属性键值 = (块.属性 || []).map(p => [p.键, 文本AST(p.值, p.行)]);
  return 表AST([
    ['名', 文本AST(块.名, 行)],
    ['标签', 文本AST(块.标签 || 'div', 行)],
    ['备注', 文本AST(((块.备注 || [])[0] || {}).文本 || '', 行)],
    ['属性', 表AST(属性键值, 行)],
    ['子', 数组AST((块.子块 || []).map(块转AST), 行)],
    ['事件', 数组AST((块.事件 || []).map(事件转AST), 行)]
  ], 行);
}

function 描述转语句AST(描述) {
  const 行 = 描述.行;
  const 界面表 = 表AST([
    ['类型', 文本AST('界面', 行)],
    ['根', 数组AST((描述.根 || []).map(块转AST), 行)],
    ['事件', 数组AST((描述.事件 || []).map(事件转AST), 行)]
  ], 行);
  return {
    类型: '表达式语句',
    行,
    表达式: {
      类型: '调用',
      行,
      被调: 标识符AST('注册界面', 行),
      参数: [界面表]
    }
  };
}

/* ============================ 六、运行时：可序列化 / HTML 预览 ============================ */

function 可序列化(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'function') return { __函数__: v.名字 || '<内置函数>' };
  if (v && v.__玲函数__ !== undefined) return { __玲函数__: v.__玲函数__ };
  if (Array.isArray(v)) return v.map(可序列化);
  if (typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) {
      if (k === '调用' && v[k] && v[k].__玲函数__ !== undefined) o[k] = v.调用名 || ('<函数#' + v[k].__玲函数__ + '>');
      else o[k] = 可序列化(v[k]);
    }
    return o;
  }
  return String(v);
}

function 导出JSON(界面表) { return JSON.stringify(可序列化(界面表), null, 2); }

const 色名表 = {
  '白': '#FFFFFF',
  '白色': '#FFFFFF',
  '纯白': '#FFFFFF',
  '雪白': '#FFFAFA',
  '象牙白': '#FFFFF0',
  '米白': '#FAF8EF',
  '乳白': '#FFFDD0',
  '奶油色': '#FFFDD0',
  '灰白': '#E0E0E0',
  '银': '#C0C0C0',
  '银色': '#C0C0C0',
  '银灰': '#C0C0C0',
  '浅灰': '#D3D3D3',
  '淡灰': '#D3D3D3',
  '灰': '#9E9E9E',
  '灰色': '#9E9E9E',
  '中灰': '#808080',
  '深灰': '#616161',
  '暗灰': '#616161',
  '铅灰': '#757575',
  '炭灰': '#424242',
  '炭黑': '#212121',
  '墨黑': '#1A1A1A',
  '墨色': '#1A1A1A',
  '黑': '#121212',
  '黑色': '#121212',
  '纯黑': '#000000',
  '红': '#E53935',
  '红色': '#E53935',
  '正红': '#E53935',
  '大红': '#E53935',
  '深红': '#B71C1C',
  '暗红': '#8B0000',
  '枣红': '#7B241C',
  '酒红': '#8E1B3A',
  '朱红': '#E34234',
  '朱砂': '#D4380D',
  '猩红': '#DC143C',
  '浅红': '#EF9A9A',
  '淡红': '#FFCDD2',
  '粉红': '#FFC0CB',
  '桃红': '#FF6F91',
  '玫红': '#E91E63',
  '玫瑰红': '#E91E63',
  '珊瑚': '#FF7F50',
  '珊瑚红': '#FF7F50',
  '番茄红': '#FF6347',
  '粉': '#F48FB1',
  '粉色': '#F48FB1',
  '浅粉': '#F8BBD0',
  '淡粉': '#FCE4EC',
  '桃粉': '#FFD1DC',
  '橙': '#FB8C00',
  '橙色': '#FB8C00',
  '橘': '#FB8C00',
  '橘色': '#FB8C00',
  '橘黄': '#FFA726',
  '深橙': '#E65100',
  '浅橙': '#FFB74D',
  '杏': '#FFE5B4',
  '杏色': '#FFE5B4',
  '黄': '#FDD835',
  '黄色': '#FDD835',
  '金黄': '#FFD700',
  '金色': '#FFD700',
  '金': '#FFD700',
  '深黄': '#F9A825',
  '浅黄': '#FFF59D',
  '淡黄': '#FFF9C4',
  '柠檬黄': '#FFF44F',
  '香槟金': '#F7E7CE',
  '香槟': '#F7E7CE',
  '土黄': '#D2B48C',
  '米色': '#F5DEB3',
  '米黄': '#F5DEB3',
  '绿': '#2E9E5B',
  '绿色': '#2E9E5B',
  '深绿': '#1B5E20',
  '暗绿': '#006400',
  '墨绿': '#0B3D2E',
  '浅绿': '#A5D6A7',
  '淡绿': '#C8E6C9',
  '草绿': '#7CB342',
  '翠绿': '#00C853',
  '苹果绿': '#8BC34A',
  '薄荷': '#98FF98',
  '薄荷绿': '#98FF98',
  '橄榄': '#808000',
  '橄榄绿': '#808000',
  '森林绿': '#228B22',
  '青绿': '#20B2AA',
  '松石绿': '#40E0D0',
  '黄绿': '#CDDC39',
  '荧光绿': '#39FF14',
  '青': '#00BCD4',
  '青色': '#00BCD4',
  '深青': '#00838F',
  '浅青': '#B2EBF2',
  '蓝': '#1E88E5',
  '蓝色': '#1E88E5',
  '深蓝': '#1565C0',
  '暗蓝': '#0D47A1',
  '浅蓝': '#90CAF9',
  '淡蓝': '#BBDEFB',
  '天蓝': '#87CEEB',
  '湖蓝': '#1CA9C9',
  '宝蓝': '#4169E1',
  '藏蓝': '#1A237E',
  '藏青': '#1A237E',
  '海军蓝': '#000080',
  '靛蓝': '#3F51B5',
  '孔雀蓝': '#005F73',
  '蒂芙尼蓝': '#81D8D0',
  '冰蓝': '#AFEEEE',
  '牛仔蓝': '#1565C0',
  '紫': '#8E24AA',
  '紫色': '#8E24AA',
  '深紫': '#4A148C',
  '浅紫': '#CE93D8',
  '淡紫': '#E6E6FA',
  '紫罗兰': '#8A2BE2',
  '葡萄紫': '#6A1B9A',
  '紫红': '#C2185B',
  '洋红': '#FF00FF',
  '品红': '#FF00FF',
  '藕荷': '#D7C4D7',
  '藕荷色': '#D7C4D7',
  '棕': '#795548',
  '棕色': '#795548',
  '褐色': '#795548',
  '深棕': '#4E342E',
  '浅棕': '#BCAAA4',
  '咖啡': '#6F4E37',
  '咖啡色': '#6F4E37',
  '卡其': '#C3B091',
  '卡其色': '#C3B091',
  '驼色': '#C19A6B',
  '巧克力': '#795548',
  '巧克力色': '#795548',
  '古铜': '#B87333',
  '铜色': '#B87333',
  '透明': '#00000000',
  '无色': '#00000000',
  'white': '#FFFFFF',
  'snow': '#FFFAFA',
  'ivory': '#FFFFF0',
  'beige': '#F5F5DC',
  'linen': '#FAF0E6',
  'cornsilk': '#FFF8DC',
  'wheat': '#F5DEB3',
  'whitesmoke': '#F5F5F5',
  'gainsboro': '#DCDCDC',
  'lightgray': '#D3D3D3',
  'lightgrey': '#D3D3D3',
  'silver': '#C0C0C0',
  'darkgray': '#A9A9A9',
  'darkgrey': '#A9A9A9',
  'gray': '#9E9E9E',
  'grey': '#9E9E9E',
  'dimgray': '#696969',
  'slategray': '#708090',
  'lightslategray': '#778899',
  'darkslategray': '#2F4F4F',
  'black': '#121212',
  'dimgrey': '#696969',
  'red': '#E53935',
  'darkred': '#8B0000',
  'crimson': '#DC143C',
  'firebrick': '#B22222',
  'indianred': '#CD5C5C',
  'lightcoral': '#F08080',
  'salmon': '#FA8072',
  'darksalmon': '#E9967A',
  'lightsalmon': '#FFA07A',
  'tomato': '#FF6347',
  'coral': '#FF7F50',
  'rosybrown': '#BC8F8F',
  'brown': '#795548',
  'maroon': '#800000',
  'sienna': '#A0522D',
  'saddlebrown': '#8B4513',
  'chocolate': '#D2691E',
  'peru': '#CD853F',
  'sandybrown': '#F4A460',
  'burlywood': '#DEB887',
  'tan': '#D2B48C',
  'mistyrose': '#FFE4E1',
  'pink': '#F48FB1',
  'lightpink': '#FFB6C1',
  'hotpink': '#FF69B4',
  'deeppink': '#FF1493',
  'palevioletred': '#DB7093',
  'mediumvioletred': '#C71585',
  'magenta': '#FF00FF',
  'fuchsia': '#FF00FF',
  'orange': '#FB8C00',
  'darkorange': '#FF8C00',
  'orangered': '#FF4500',
  'gold': '#FFD700',
  'yellow': '#FDD835',
  'lightyellow': '#FFFFE0',
  'lemonchiffon': '#FFFACD',
  'khaki': '#F0E68C',
  'darkkhaki': '#BDB76B',
  'palegoldenrod': '#EEE8AA',
  'moccasin': '#FFE4B5',
  'goldenrod': '#DAA520',
  'darkgoldenrod': '#B8860B',
  'olive': '#808000',
  'darkolivegreen': '#556B2F',
  'olivedrab': '#6B8E23',
  'green': '#2E9E5B',
  'darkgreen': '#006400',
  'lightgreen': '#90EE90',
  'lime': '#00FF00',
  'limegreen': '#32CD32',
  'lawngreen': '#7CFC00',
  'greenyellow': '#ADFF2F',
  'palegreen': '#98FB98',
  'lightseagreen': '#20B2AA',
  'mediumseagreen': '#3CB371',
  'seagreen': '#2E8B57',
  'springgreen': '#00FF7F',
  'mediumspringgreen': '#00FA9A',
  'forestgreen': '#228B22',
  'darkseagreen': '#8FBC8F',
  'yellowgreen': '#9ACD32',
  'chartreuse': '#7FFF00',
  'aquamarine': '#7FFFD4',
  'mediumaquamarine': '#66CDAA',
  'teal': '#008080',
  'turquoise': '#40E0D0',
  'darkturquoise': '#00CED1',
  'mediumturquoise': '#48D1CC',
  'paleturquoise': '#AFEEEE',
  'cadetblue': '#5F9EA0',
  'steelblue': '#4682B4',
  'powderblue': '#B0E0E6',
  'lightblue': '#ADD8E6',
  'skyblue': '#87CEEB',
  'lightskyblue': '#87CEFA',
  'deepskyblue': '#00BFFF',
  'dodgerblue': '#1E90FF',
  'cornflowerblue': '#6495ED',
  'royalblue': '#4169E1',
  'blue': '#1E88E5',
  'mediumblue': '#0000CD',
  'darkblue': '#00008B',
  'navy': '#000080',
  'midnightblue': '#191970',
  'indigo': '#4B0082',
  'slateblue': '#6A5ACD',
  'darkslateblue': '#483D8B',
  'mediumslateblue': '#7B68EE',
  'lightsteelblue': '#B0C4DE',
  'aliceblue': '#F0F8FF',
  'cyan': '#00BCD4',
  'aqua': '#00FFFF',
  'lightcyan': '#E0FFFF',
  'purple': '#8E24AA',
  'violet': '#EE82EE',
  'darkviolet': '#9400D3',
  'blueviolet': '#8A2BE2',
  'mediumpurple': '#9370DB',
  'mediumorchid': '#BA55D3',
  'orchid': '#DA70D6',
  'plum': '#DDA0DD',
  'thistle': '#D8BFD8',
  'lavender': '#E6E6FA',
  'lavenderblush': '#FFF0F5',
  'darkorchid': '#9932CC',
  'darkmagenta': '#8B008B',
  'transparent': '#00000000'
};;

const 属性映射 = {
  '宽': 'width', '宽度': 'width', '高': 'height', '高度': 'height',
  '最小宽': 'min-width', '最小宽度': 'min-width', '最大宽': 'max-width', '最大宽度': 'max-width',
  '最小高': 'min-height', '最小高度': 'min-height', '最大高': 'max-height', '最大高度': 'max-height',
  '圆角': 'border-radius', '圆角半径': 'border-radius',
  '圆角左上': 'border-top-left-radius', '圆角右上': 'border-top-right-radius', '圆角左下': 'border-bottom-left-radius', '圆角右下': 'border-bottom-right-radius',
  '位置': 'position', '定位': 'position', '定位方式': 'position',
  '背景色': 'background-color', '背景': 'background', '背景颜色': 'background-color',
  '边框': 'border', '边框宽': 'border-width', '边框样式': 'border-style', '边框颜色': 'border-color',
  '内边距': 'padding', '外边距': 'margin', '字号': 'font-size', '字体大小': 'font-size',
  '颜色': 'color', '文字颜色': 'color', '显示': 'display', '透明度': 'opacity',
  '对齐': 'text-align', '水平对齐': 'text-align', '垂直对齐': 'align-items', '弹性方向': 'flex-direction',
  '阴影': 'box-shadow', '字重': 'font-weight', '粗体': 'font-weight', '斜体': 'font-style',
  '行高': 'line-height', '字间距': 'letter-spacing', '溢出': 'overflow', '层级': 'z-index',
  '横向缩放': null, '数字等宽': null,
  '左': 'left', '右': 'right', '上': 'top', '下': 'bottom',
  '宽高比': 'aspect-ratio', '对象适配': 'object-fit', '图片缩放': null,
  '图片宽': null, '图片高': null, '图片填充': null, '裁剪': null,
  '文字色': 'color', '竖对齐': 'align-items', '排列': 'flex-direction',
  '背景大小': 'background-size', '背景重复': 'background-repeat', '背景位置': 'background-position',
  '背景图': null, '源': null, '链接': null, '替代文字': null, '占位': null, '值': null,
  '类型': null, '提示': null, '禁用': null, '标识': null, '类': null, '样式': null
};
const 位置值 = { '相对': 'relative', '绝对': 'absolute', '固定': 'fixed', '静态': 'static', '粘性': 'sticky' };
const 显示值 = { '隐藏': 'none', '不显示': 'none', '显示': 'block', '块': 'block', '弹性': 'flex', '行内': 'inline' };
const 字体值 = { '宋体': '"SimSun","Songti SC",serif', '黑体': '"SimHei","Heiti SC",sans-serif', '等宽': 'ui-monospace,Consolas,monospace', '手写': 'cursive', '系统': 'system-ui,sans-serif' };

function 转义HTML(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function 色值(v) { const s = String(v).trim(); return 色名表[s.toLowerCase()] || 色名表[s] || s; }
function 透明度值(v) {
  const s = String(v).trim();
  if (s.endsWith('%')) return String(Math.max(0, Math.min(1, parseFloat(s) / 100)));
  const n = Number(s);
  if (!isFinite(n)) return '1';
  return String(Math.max(0, Math.min(1, n > 1 ? n / 100 : n)));
}
function 边框值(v) {
  return String(v).trim().split(/\s+/).map(x => 色名表[x.toLowerCase()] || x).join(' ');
}

const 标签默认字号 = { h1: 32, h2: 28, h3: 24, h4: 20, h5: 18, h6: 16 };

/* 字重：中文别名 / 数字 / 英文都归一成 CSS font-weight */
function 字重值(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return '400';
  if (/^(细|细体|轻|细黑)$/.test(s) || /^thin$/i.test(s)) return '300';
  if (/^(极细|超细)$/.test(s)) return '200';
  if (/^(粗|粗体|加粗|黑体加粗)$/.test(s) || /^bold$/i.test(s)) return '700';
  if (/^(半粗|中黑|中等)$/.test(s) || /^semibold$/i.test(s)) return '600';
  if (/^normal$/i.test(s) || /^(常规|正常)$/.test(s)) return '400';
  if (/^\d{3}$/.test(s)) return String(Math.max(100, Math.min(900, parseInt(s, 10))));
  return s;
}

/* 图片缩放：0.5 / 50 / 50% 都当成盒子尺寸的百分比 */
function 图片缩放百分比(v) {
  const t = String(v == null ? '' : v).trim();
  if (t.endsWith('%')) return t;
  const n = parseFloat(t);
  if (!isFinite(n)) return '100%';
  const pct = n <= 1 ? n * 100 : n;
  return String(Math.max(1, Math.min(100, pct))) + '%';
}

/* 横向缩放系数：默认 1，必须 > 0 */
function 缩放系数(v) {
  const n = parseFloat(String(v == null ? '' : v));
  if (!isFinite(n) || n <= 0) return '1';
  return String(n);
}

function 拍平结构(块) {
  const 表 = {};
  if (Array.isArray(块.属性)) {
    for (const 项 of 块.属性) if (项 && 项.键) 表[项.键] = 项.值;
  } else if (块.属性 && typeof 块.属性 === 'object') {
    Object.assign(表, 块.属性);
  }
  return 表;
}

/* 按 标签选择器 → #标识 → .类 的顺序，把 <样式> 规则叠到一块上 */
function 样式命中(规则表, 块, 结构) {
  const 表 = {};
  if (!规则表) return 表;
  const 属 = 结构 || 拍平结构(块);
  const 类表 = String(块.类 || 属['类'] || '').split(/\s+/).filter(Boolean);
  const 合并 = (r) => { for (const k of Object.keys(r.规则 || {})) 表[k] = r.规则[k].值; };
  const 本标签名 = 块.标签名 || 属['标签名'] || '';
  for (const r of 规则表) if (r.类型2 === '标签' && 本标签名 && r.名字 === 本标签名) 合并(r);
  if (块.名) for (const r of 规则表) if (r.类型2 === '标识' && r.名字 === 块.名) 合并(r);
  for (const c of 类表) for (const r of 规则表) if (r.类型2 === '类' && r.名字 === c) 合并(r);
  return 表;
}

/* 把 <样式> 解析出的样式叠到块上，供运行时 界面.取值/属性 读取 */
function 填充样式(规则表, 块列表) {
  for (const b of 块列表 || []) {
    const 表 = 样式命中(规则表, b);
    for (const k of Object.keys(表)) {
      if (!Array.isArray(b.属性)) b.属性 = [];
      const 已有 = b.属性.find(p => p.键 === k);
      if (已有) 已有.值 = 表[k];
      else b.属性.push({ 类型: '属性', 键: k, 值: 表[k], 行: 0 });
    }
    下发图片属性(b);
    填充样式(规则表, b.子块);
  }
}

const 图片类属性 = ['图片宽', '图片高', '图片缩放', '图片填充', '裁剪'];
function 取属性值(块, 键) {
  if (Array.isArray(块.属性)) {
    const p = 块.属性.find(x => x && x.键 === 键);
    if (p) return p.值;
  }
  return undefined;
}

/* 容器块上的图片类属性下发给框内的 <图片> 子节点（子节点自己写了不覆盖）。
   <块 类="手电筒"><图片 源="x.png"/></块> 把图片尺寸写在 .手电筒 规则里时，
   不下发就完全不生效，看起来像「图片宽/裁剪没作用」。 */
function 下发图片属性(块) {
  const 有图 = ['源', '图片', '图像', '图片地址'].some(k => String(取属性值(块, k) || '').trim() !== '');
  if (有图) return;
  const 来源 = 图片类属性
    .map(k => [k, 取属性值(块, k)])
    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '');
  if (!来源.length) return;
  for (const c of 块.子块 || []) {
    if (String(c.标签 || '').toLowerCase() !== 'img') continue;
    if (!Array.isArray(c.属性)) c.属性 = [];
    for (const [k, v] of 来源) if (取属性值(c, k) === undefined) c.属性.push({ 类型: '属性', 键: k, 值: v, 行: 0 });
  }
}

function 块转HTML(块, 事件映射, 样式表) {
  const 结构 = 拍平结构(块);
  const 样式 = 样式命中(样式表, 块, 结构);
  // 运行时注册过来的界面表已经把 <样式> 叠进了「属性」，这里补回来，避免生成 HTML 时丢外观
  for (const k of Object.keys(结构)) if (样式属性.has(k) && 样式[k] === undefined) 样式[k] = 结构[k];
  const 标签 = String(块.标签 || 'div').toLowerCase();
  if (样式['显示'] === '隐藏' || 样式['显示'] === 'none') return '';

  const css = [], data = [];
  let 文本内容 = 块.文字 || 结构['文字'] || 结构['内容'] || 结构['文本'] || '';
  const 图片 = 结构['源'] || '';
  const 背景图 = 样式['背景图'] || '';
  const 对齐值 = String(样式['对齐'] || '').trim();
  const 盒对齐 = /中|center/i.test(对齐值) ? 'center' : /右|end/i.test(对齐值) ? 'flex-end' : /左|start/i.test(对齐值) ? 'flex-start' : 'center';

  // 结构属性 → 原生标签属性
  if (结构['链接']) data.push('href="' + 转义HTML(结构['链接']) + '"');
  if (结构['替代文字']) data.push('alt="' + 转义HTML(结构['替代文字']) + '"');
  if (结构['占位']) data.push('placeholder="' + 转义HTML(结构['占位']) + '"');
  if (结构['值']) data.push('value="' + 转义HTML(结构['值']) + '"');
  if (结构['类型']) data.push('type="' + 转义HTML(结构['类型']) + '"');
  if (结构['禁用'] && /真|是|true/i.test(结构['禁用'])) data.push('disabled');

  // 外观属性（来自 <样式> 块）→ CSS
  for (const 键 of Object.keys(样式)) {
    const 原值 = 样式[键];
    if (键 === '背景图') continue;
    if (键 === '排列') css.push('flex-direction:' + (/横|row/i.test(原值) ? 'row' : 'column'));
    else if (键 === '位置') css.push('position:' + (位置值[原值] || 原值));
    else if (键 === '显示') css.push('display:' + (显示值[原值] || 原值));
    else if (键 === '透明度') css.push('opacity:' + 透明度值(原值));
    else if (键 === '背景色' || 键 === '文字色') css.push(属性映射[键] + ':' + 色值(原值));
    else if (键 === '字重') css.push('font-weight:' + 字重值(原值));
    else if (键 === '字间距') css.push('letter-spacing:' + 原值);
    else if (键 === '横向缩放') css.push('transform:scaleX(' + 缩放系数(原值) + ')', 'transform-origin:center top');
    else if (键 === '数字等宽') css.push('font-variant-numeric:' + (/是|真|true|yes/i.test(原值) ? 'tabular-nums' : 'normal'));
    else if (键 === '字体') css.push('font-family:' + (字体值[原值] || 原值));
    else if (键 === '竖对齐') css.push('align-items:' + (/上|top/i.test(原值) ? 'flex-start' : /下|bottom/i.test(原值) ? 'flex-end' : 'center'));
    else if (键 === '对齐') css.push('text-align:' + (/中|center/i.test(原值) ? 'center' : /右|end/i.test(原值) ? 'right' : /左|start/i.test(原值) ? 'left' : 原值));
    else if (键 === '背景大小') css.push('background-size:' + (/覆盖|cover/i.test(原值) ? 'cover' : /含|contain/i.test(原值) ? 'contain' : 原值));
    else if (键 === '背景重复') css.push('background-repeat:' + (/不|no/i.test(原值) ? 'no-repeat' : 'repeat'));
    else if (键 === '背景位置') css.push('background-position:' + (/中|center/i.test(原值) ? 'center' : 原值));
    else { const m = 属性映射[键]; if (m) css.push(m + ':' + 原值); }
  }
  if (对齐值) css.push('justify-content:' + 盒对齐);
  if (!样式['字号'] && 标签默认字号[标签]) {
    css.push('font-size:' + 标签默认字号[标签] + 'px', 'font-weight:700');
  }
  if (背景图) {
    css.push('background-image:url("' + 转义HTML(背景图) + '")', 'background-position:center');
    if (!样式['背景大小']) css.push('background-size:cover');
  }
  const 本块事件 = [];
  if (Array.isArray(块.事件)) 本块事件.push.apply(本块事件, 块.事件);
  if (事件映射 && 事件映射[块.名]) 本块事件.push.apply(本块事件, 事件映射[块.名]);
  for (const e of 本块事件) {
    const 目标 = e.占位 ? '（未绑定）' : (e.调用名 || '');
    data.push('data-lnye-event="' + 转义HTML(e.事件 + ':' + e.元素 + '→' + 目标) + '"');
  }

  const 名 = 转义HTML(块.名 || '');
  const 类名 = 转义HTML(块.类 || 结构['类'] || '');
  const 类属性 = ' class="lnye-box' + (类名 ? ' ' + 类名 : '') + '"';
  const dataAttr = data.length ? ' ' + data.join(' ') : '';
  const 样式串 = css.length ? ' style="' + css.join(';') + '"' : '';

  if (标签 === 'br') return '<br>';
  if (标签 === 'hr') return '<hr class="lnye-hr' + (类名 ? ' ' + 类名 : '') + '"' + 样式串 + '>';
  if (标签 === 'img') {
    const 图宽 = 样式['图片宽'] || (样式['图片缩放'] ? 图片缩放百分比(样式['图片缩放']) : '100%');
    const 图高 = 样式['图片高'] || (样式['图片缩放'] ? 图片缩放百分比(样式['图片缩放']) : '100%');
    const 填充值 = 样式['图片填充'] || 样式['裁剪'] || '';
    const 填充 = (/完整|适应|contain/i.test(填充值) ? 'contain'
      : /拉伸|fill/i.test(填充值) ? 'fill' : 'cover');
    return '<div' + 类属性 + ' data-name="' + 名 + '"' + dataAttr + 样式串 + '>' +
      '<img class="lnye-img" src="' + 转义HTML(图片) + '" alt="' + 转义HTML(结构['替代文字'] || '') + '" style="display:block;margin:auto;width:' + 图宽 + ';height:' + 图高 + ';object-fit:' + 填充 + '">' +
      '</div>';
  }

  const 子 = (块.子 || 块.子块 || []).map(子块 => 块转HTML(子块, 事件映射, 样式表)).join('\n');
  let 内容 = '';
  if (文本内容) 内容 += '<span class="lnye-text">' + 转义HTML(文本内容) + '</span>';
  const 内层HTML = 内容 + (子 ? '\n' + 子 + '\n' : '');
  const 原生标签 = /^(h[1-6]|p|span|button|li|td|a|ul|ol|table|tr|header|footer|nav|section|article|aside|form|textarea)$/.test(标签) ? 标签 : 'div';
  return '<' + 原生标签 + 类属性 + ' data-name="' + 名 + '"' + dataAttr + 样式串 + '>' + 内层HTML + '</' + 原生标签 + '>';
}

function 生成HTML(界面表) {
  const 根 = 界面表.根 || [];
  const 事件 = 界面表.事件 || [];
  const 事件映射 = {};
  for (const e of 事件) {
    const key = e.元素 || '';
    if (!事件映射[key]) 事件映射[key] = [];
    事件映射[key].push(e);
  }
  const 事件清单 = 事件.map(e =>
    '<li><b>' + 转义HTML(e.事件) + '</b> 「' + 转义HTML(e.元素) + '」 → ' +
    (e.占位 ? '<span class="unbound">****** 未绑定</span>' : '<code>' + 转义HTML(e.调用名) + '()</code>') +
    '</li>').join('');
  const 盒子 = 根.filter(b => b && b.名 !== '后端').map(块 => 块转HTML(块, 事件映射, 界面表.样式表 || [])).join('\n');
  return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>LNYE Studio · 界面预览</title>\n<style>\n' +
    'body{margin:0;padding:24px;background:#f5f6f8;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#222;}\n' +
    'h1{font-size:18px;margin:0 0 12px;}\n' +
    '.stage{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fff;border:1px dashed #d0d4dc;border-radius:12px;padding:16px;min-height:200px;overflow:hidden;}\n' +
    '.lnye-box{box-sizing:border-box;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;}\n' +
    '.lnye-box[data-name]{outline:1px solid rgba(0,0,0,.06);}\n' +
    '.lnye-text{display:block;width:100%;height:100%;}\n' +
    '.lnye-img{pointer-events:none;}\n' +
    '.lnye-hr{border:none;border-top:1px solid #d0d4dc;margin:0;}\n' +
    '.panel{margin-top:16px;background:#fff;border:1px solid #e6e8ee;border-radius:12px;padding:12px 16px;}\n' +
    '.panel h2{font-size:14px;margin:0 0 8px;}\n' +
    '.panel ul{margin:0;padding-left:20px;font-size:13px;line-height:1.9;}\n' +
    '.unbound{color:#c0392b;}\n' +
    '#log{margin-top:8px;font-size:12px;color:#666;min-height:18px;}\n' +
    '</style></head>\n<body>\n' +
    '<h1>LNYE Studio · 界面预览（#lnye 中文 HTML 规范语法）</h1>\n' +
    '<div class="stage" id="stage">' + 盒子 + '</div>\n' +
    '<div class="panel"><h2>后端事件绑定（' + 事件.length + '）</h2><ul>' + (事件清单 || '<li>无</li>') + '</ul>' +
    '<div id="log">点击或滑动带事件的盒子，这里会显示触发记录（浏览器预览，真实函数在玲语言虚拟机里执行）。</div></div>\n' +
    '<script>\n(function(){\n  function show(msg){var log=document.getElementById("log");if(log)log.textContent=msg;console.log(msg);}\n  document.querySelectorAll("[data-lnye-event]").forEach(function(el){\n    el.style.cursor="pointer";\n    el.addEventListener("click",function(){\n      var raw=el.getAttribute("data-lnye-event")||"";\n      if(!/^(上滑|下滑|左滑|右滑|滑动):/.test(raw)) show("触发："+raw);\n    });\n    var sx=0,sy=0,swiping=false;\n    el.addEventListener("pointerdown",function(e){sx=e.clientX;sy=e.clientY;swiping=true;});\n    el.addEventListener("pointerup",function(e){\n      if(!swiping)return;swiping=false;\n      var dx=e.clientX-sx,dy=e.clientY-sy;\n      if(Math.max(Math.abs(dx),Math.abs(dy))<36)return;\n      var dir=Math.abs(dx)>Math.abs(dy)?(dx<0?"左滑":"右滑"):(dy<0?"上滑":"下滑");\n      var raw=el.getAttribute("data-lnye-event")||"";\n      var hit=raw.split("|").filter(function(part){return part.indexOf(dir+":")===0||part.indexOf("滑动:")===0;});\n      if(hit.length) show("触发："+hit[0]);\n    });\n    el.addEventListener("pointercancel",function(){swiping=false;});\n  });\n})();\n' +
    '</script>\n</body>\n</html>\n';
}

module.exports = {
  标签别名,
  属性名表,
  结构属性,
  样式属性,
  事件属性,
  提取界面块,
  解析界面块,
  描述转语句AST,
  查找块,
  收集事件,
  可序列化,
  导出JSON,
  生成HTML,
  色名表
};