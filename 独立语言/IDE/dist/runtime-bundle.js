/* 玲语言 · 浏览器运行时包（由 build-runtime.js 自动生成，请勿手改产物）
   把 v1.1.0 的 词法分析 / 语法分析 / 字节码编译器 / 虚拟机 / 标准库 / 界面语法
   打包成一个可在浏览器（主线程 + Web Worker）里直接使用的运行包，
   并自带一套内存虚拟文件系统 + Node API 垫片（fs/path/os/child_process/process）。
   对外暴露：globalThis.LNYE
*/
(function (global) {
  'use strict';

  /* ===================== 一、模块表（构建时注入） ===================== */
  const 模块工厂 = {
    './src/界面语法': function (module, exports, require, __dirname, __filename) {
'use strict';
/* 玲语言 · 界面声明语法（#lnye 引号块）
 * ------------------------------------------------------------------
 * 照用户设计稿实现的一种「易语言式」声明式界面写法：
 *
 *   #lnye （
 *     “盒子1
 *     宽=300px;
 *     高=600px;
 *     圆角=15px;
 *     位置=相对;
 *       “盒子2
 *       宽=50px;
 *       高=50px;
 *       圆角=10px;
 *       位置=绝对;
 *       ”
 *     ”
 *     “后端
 *     点击“盒子2”时调用=******
 *     ”
 *   )
 *
 * 规则：
 *   1. #lnye 后跳过空白必须是 ( 或 （，外层括号配对（引号内括号不计）。
 *   2. 每个块以行首的左引号 “ / " 加块名开始，以单独一行的右引号 ” / " 结束；
 *      块可以嵌套，缩进只用于阅读，不参与语法（靠引号配对）。
 *   3. 块内属性行：键=值;（分号可省），值原样保留为文本（300px、相对 都不拆）。
 *   4. 事件行：点击“盒子2”时调用=函数名；函数名写成 ******（全是星号）表示暂未绑定。
 *   5. 全角/半角括号、中文弯引号/英文直引号、#lnye 大小写都兼容。
 *
 * 本模块是纯函数：不依赖虚拟机 / 标准库，词法、语法、标准库三处共用。
 */

/* ============================ 一、从源码里切出 #lnye(...) 整块 ============================ */

const 左引号 = new Set(['“', '"', '‘', "'"]);
const 右引号 = new Set(['”', '"', '’', "'"]);
// 每种左引号对应的闭合引号
const 配对引号 = { '“': '”', '‘': '’', '"': '"', "'": "'" };

function 是空白(c) { return c === ' ' || c === '\t' || c === '\r' || c === '\n'; }

/**
 * 从源码 i 位置（指向 '#'）尝试提取一个 #lnye(...) 块。
 * 成功返回 { 内容, 结束索引, 起始行, 结束行 }；不是界面块返回 null。
 * 是 #lnye 开头但括号没闭合时抛错（明显写了一半）。
 */
function 提取界面块(源, i, 起始行) {
  const n = 源.length;
  // #lnye 标记（大小写不敏感），后面不能紧跟字母数字下划线，避免误伤 #lnyeabc
  if (!/^#lnye(?![A-Za-z0-9_])/i.test(源.slice(i, i + 5))) return null;

  // 跳过空白找开括号
  let j = i + 5;
  while (j < n && 是空白(源[j])) j++;
  const 开 = 源[j];
  if (开 !== '(' && 开 !== '（') return null; // #lnye 后面不是括号 → 当普通注释

  const 开括号行 = 起始行 + (源.slice(i, j).match(/\n/g) || []).length;
  let 深 = 1;
  let k = j + 1;
  let 引号态 = null; // null=不在引号内；否则为当前左引号
  let 结束 = -1;

  while (k < n) {
    const c = 源[k];
    if (引号态) {
      // 引号内：处理转义（仅 ASCII 引号需要），遇到配对闭合引号退出
      if ((引号态 === '"' || 引号态 === "'") && c === '\\') { k += 2; continue; }
      if (c === 配对引号[引号态]) { 引号态 = null; }
      k++;
      continue;
    }
    if (左引号.has(c)) { 引号态 = c; k++; continue; }
    if (c === '(' || c === '（') { 深++; k++; continue; }
    if (c === ')' || c === '）') {
      深--;
      if (深 === 0) { 结束 = k; break; }
      k++;
      continue;
    }
    k++;
  }

  if (结束 < 0) {
    const e = new Error('第 ' + 开括号行 + ' 行：#lnye 界面块的括号没有闭合（缺少对应的 ) 或 ））');
    e.name = '词法错误';
    e.行 = 开括号行;
    throw e;
  }

  const 内容 = 源.slice(j + 1, 结束);
  const 结束行 = 开括号行 + (内容.match(/\n/g) || []).length;
  return { 内容, 结束索引: 结束, 起始行: 起始行, 结束行 };
}

/* ============================ 二、解析块内容 → 纯数据描述 ============================ */

function 去首尾空白(s) { return String(s).replace(/^[\s\u3000]+|[\s\u3000]+$/g, ''); }

// 一行 trim 后是否为「块开始」：行首是左引号，且引号后还有名字
function 是块开始行(trim) {
  return /^[“"‘']\s*\S/.test(trim);
}
// 一行 trim 后是否为「块结束」：整行只有一个右引号
function 是块结束行(trim) {
  return /^[”"’']\s*$/.test(trim);
}
function 取块名(trim) {
  let s = trim.replace(/^[“"‘']/, '');
  s = s.replace(/[”"’']\s*$/, '');
  s = s.replace(/[:：]\s*$/, '');
  return 去首尾空白(s);
}

// 事件行：点击“盒子2”时调用=******
const 事件正则 = /^(点击|单击|点按|按下|双击|长按|点一下|点中|变化|改变|输入|选择|选中|勾选|加载|显示|隐藏|提交|确认|取消|跳转)\s*[“"‘']?\s*([^”"’'\s时]+?)\s*[”"’']?\s*时\s*(调用|执行|触发|运行|回调|绑定)\s*=\s*(.*?)\s*;?\s*$/;

function 解析事件行(trim, 行号, 块名) {
  const m = trim.match(事件正则);
  if (!m) return null;
  const 事件 = m[1];
  const 元素 = 去首尾空白(m[2]);
  let 目标 = 去首尾空白(m[4]).replace(/;+\s*$/, '');
  let 占位 = false;
  let 调用名 = '';
  if (目标 === '' || /^\*+$/.test(目标)) {
    占位 = true; // ****** 或空：暂未绑定
  } else {
    // 去掉可能包裹的引号
    目标 = 目标.replace(/^[“"‘']+|[”"’']+$/g, '');
    调用名 = 去首尾空白(目标);
  }
  return { 类型: '事件', 事件, 元素, 调用名, 占位, 块名, 行: 行号 };
}

function 解析属性行(trim, 行号) {
  const eq = trim.search(/[=：]/);
  if (eq <= 0) return null;
  const 键 = 去首尾空白(trim.slice(0, eq));
  let 值 = 去首尾空白(trim.slice(eq + 1));
  值 = 值.replace(/;+\s*$/, ''); // 去掉行尾分号（可多个）
  if (!键) return null;
  return { 类型: '属性', 键, 值, 行: 行号 };
}

/**
 * 递归解析一个块（行数组，i 指向块开始行）。
 * 返回 { 块, 下一行 }。
 */
function 解析一个块(行数组, i, 起始行) {
  const 首行 = 行数组[i];
  const 块名 = 取块名(去首尾空白(首行));
  const 块 = {
    类型: '块',
    名: 块名,
    行: 起始行 + i,
    属性: [],
    事件: [],
    子块: [],
    备注: []
  };
  i++;
  while (i < 行数组.length) {
    const 原始 = 行数组[i];
    const trim = 去首尾空白(原始);
    const 行号 = 起始行 + i;
    if (trim === '') { i++; continue; }
    if (是块结束行(trim)) { i++; break; }
    if (是块开始行(trim)) {
      const 子 = 解析一个块(行数组, i, 起始行);
      块.子块.push(子.块);
      i = 子.下一行;
      continue;
    }
    const 事件 = 解析事件行(trim, 行号, 块名);
    if (事件) { 块.事件.push(事件); i++; continue; }
    const 属性 = 解析属性行(trim, 行号);
    if (属性) { 块.属性.push(属性); i++; continue; }
    // 无法识别的行不报错，留作备注（避免用户随手写的说明导致整段失败）
    块.备注.push({ 文本: trim, 行: 行号 });
    i++;
  }
  return { 块, 下一行: i };
}

/**
 * 解析 #lnye 块括号内的原文 → 界面描述（纯数据）。
 */
function 解析界面块(内容, 起始行) {
  const 行数组 = String(内容).split('\n');
  const 根 = [];
  let i = 0;
  while (i < 行数组.length) {
    const trim = 去首尾空白(行数组[i]);
    if (trim === '') { i++; continue; }
    if (是块开始行(trim)) {
      const r = 解析一个块(行数组, i, 起始行);
      根.push(r.块);
      i = r.下一行;
      continue;
    }
    // 外层括号里、块之外的杂散行：跳过（理论上不该有）
    i++;
  }
  const 事件 = 收集事件(根);
  return { 类型: '界面程序', 行: 起始行, 根, 事件 };
}

function 收集事件(块列表, 出) {
  出 = 出 || [];
  for (const 块 of 块列表) {
    for (const e of 块.事件) 出.push(e);
    if (块.子块 && 块.子块.length) 收集事件(块.子块, 出);
  }
  return 出;
}

function 查找块(块列表, 名) {
  for (const 块 of 块列表) {
    if (块.名 === 名) return 块;
    // 运行时 VM 表字段为「子」，解析期纯数据字段为「子块」，两者都兼容
    const 子 = 块.子 || 块.子块;
    if (子 && 子.length) {
      const found = 查找块(子, 名);
      if (found) return found;
    }
  }
  return null;
}

/* ============================ 三、描述 → 语法 AST（复用现有表/数组/调用编译） ============================ */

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
    // 占位 → 空；否则 → 函数名标识符（编译器会查全局函数，不存在直接编译报错）
    ['调用', e.占位 ? 空AST(行) : 标识符AST(e.调用名, 行)]
  ], 行);
}

function 块转AST(块) {
  const 行 = 块.行;
  const 属性键值 = 块.属性.map(p => [p.键, 文本AST(p.值, p.行)]);
  return 表AST([
    ['名', 文本AST(块.名, 行)],
    ['属性', 表AST(属性键值, 行)],
    ['子', 数组AST(块.子块.map(块转AST), 行)],
    ['事件', 数组AST(块.事件.map(事件转AST), 行)]
  ], 行);
}

/**
 * 界面描述 → 一条表达式语句 AST：注册界面({...})
 * 语法分析器在遇到「界面块」token 时调用。
 */
function 描述转语句AST(描述) {
  const 行 = 描述.行;
  const 界面表 = 表AST([
    ['类型', 文本AST('界面', 行)],
    ['根', 数组AST(描述.根.map(块转AST), 行)],
    ['事件', 数组AST(描述.事件.map(事件转AST), 行)]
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

/* ============================ 四、运行时：可序列化 / HTML 预览 ============================ */

// 把 VM 里的界面表（普通对象/数组/函数）转成可 JSON 序列化的纯数据
function 可序列化(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'function') return { __函数__: v.名字 || '<内置函数>' };
  if (v && v.__玲函数__ !== undefined) {
    // 语言函数对象本身不带名字，调用名在事件表的「调用名」字段；这里给占位
    return { __玲函数__: v.__玲函数__ };
  }
  if (Array.isArray(v)) return v.map(可序列化);
  if (typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) {
      if (k === '调用' && v[k] && v[k].__玲函数__ !== undefined) {
        // 事件的函数引用：优先用同表的 调用名
        o[k] = v.调用名 || ('<函数#' + v[k].__玲函数__ + '>');
      } else {
        o[k] = 可序列化(v[k]);
      }
    }
    return o;
  }
  return String(v);
}

function 导出JSON(界面表) {
  return JSON.stringify(可序列化(界面表), null, 2);
}

// 中文属性 → CSS（精简映射，覆盖常用界面属性；未命中的放进 data-* 不污染样式）
const 属性映射 = {
  '宽': 'width', '宽度': 'width',
  '高': 'height', '高度': 'height',
  '最小宽': 'min-width', '最小宽度': 'min-width',
  '最大宽': 'max-width', '最大宽度': 'max-width',
  '最小高': 'min-height', '最小高度': 'min-height',
  '最大高': 'max-height', '最大高度': 'max-height',
  '圆角': 'border-radius', '圆角半径': 'border-radius',
  '圆角左上': 'border-top-left-radius', '圆角右上': 'border-top-right-radius',
  '圆角左下': 'border-bottom-left-radius', '圆角右下': 'border-bottom-right-radius',
  '位置': 'position', '定位': 'position', '定位方式': 'position',
  '背景色': 'background-color', '背景': 'background', '背景颜色': 'background-color',
  '背景图': 'background-image', '背景图片': 'background-image',
  '边框': 'border', '边框宽': 'border-width', '边框样式': 'border-style', '边框颜色': 'border-color',
  '内边距': 'padding', '外边距': 'margin',
  '字号': 'font-size', '字体大小': 'font-size',
  '颜色': 'color', '文字颜色': 'color',
  '文字': null, '内容': null, '文本': null, // 内容类，放到元素文本里
  '显示': 'display', '透明度': 'opacity',
  '对齐': 'text-align', '水平对齐': 'text-align',
  '垂直对齐': 'align-items', '弹性方向': 'flex-direction',
  '阴影': 'box-shadow', '字重': 'font-weight', '粗体': 'font-weight',
  '斜体': 'font-style', '行高': 'line-height', '字间距': 'letter-spacing',
  '溢出': 'overflow', '层级': 'z-index',
  '左': 'left', '右': 'right', '上': 'top', '下': 'bottom',
  '宽高比': 'aspect-ratio', '对象适配': 'object-fit',
  '最小宽度': 'min-width', '最大宽度': 'max-width'
};
const 位置值 = { '相对': 'relative', '绝对': 'absolute', '固定': 'fixed', '静态': 'static', '粘性': 'sticky' };
const 显示值 = { '隐藏': 'none', '显示': 'block', '块': 'block', '弹性': 'flex', '行内': 'inline' };

function 转义HTML(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function 块转HTML(块, 事件映射) {
  const 样式 = [];
  const data = [];
  let 文本内容 = '';
  const 属性 = 块.属性 || {};
  for (const 键 of Object.keys(属性)) {
    const 原值 = 属性[键];
    const css = 属性映射[键];
    if (键 === '文字' || 键 === '内容' || 键 === '文本') { 文本内容 = 原值; continue; }
    if (css === null) { 文本内容 = 原值; continue; }
    if (键 === '位置' || 键 === '定位') {
      样式.push(css + ':' + (位置值[原值] || 原值));
    } else if (键 === '显示') {
      样式.push(css + ':' + (显示值[原值] || 原值));
    } else if (css) {
      样式.push(css + ':' + 原值);
    } else {
      data.push('data-' + 键 + '="' + 转义HTML(原值) + '"');
    }
  }
  // 事件标注：块内自带的事件 + 「后端」块里按 元素名 引用到本块的事件
  const 本块事件 = [];
  if (Array.isArray(块.事件)) 本块事件.push.apply(本块事件, 块.事件);
  if (事件映射 && 事件映射[块.名]) 本块事件.push.apply(本块事件, 事件映射[块.名]);
  for (const e of 本块事件) {
    const 目标 = e.占位 ? '（未绑定）' : (e.调用名 || '');
    data.push('data-lnye-event="' + 转义HTML(e.事件 + ':' + e.元素 + '→' + 目标) + '"');
  }
  const 子列表 = 块.子 || 块.子块 || [];
  const 子 = 子列表.map(子块 => 块转HTML(子块, 事件映射)).join('\n');
  const 名 = 转义HTML(块.名 || '');
  const dataAttr = data.length ? ' ' + data.join(' ') : '';
  return '<div class="lnye-box" data-name="' + 名 + '"' + dataAttr + ' style="' + 样式.join(';') + '">' +
    (文本内容 ? '<span class="lnye-text">' + 转义HTML(文本内容) + '</span>' : '') +
    (子 ? '\n' + 子 + '\n' : '') +
    '</div>';
}

function 生成HTML(界面表) {
  const 根 = 界面表.根 || [];
  const 事件 = 界面表.事件 || [];
  // 「后端」块里的事件通过 元素 字段引用目标盒子；按元素名建映射，渲染时挂回对应盒子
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
  const 盒子 = 根.map(块 => 块转HTML(块, 事件映射)).join('\n');
  return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>LNYE 界面预览</title>\n<style>\n' +
    'body{margin:0;padding:24px;background:#f5f6f8;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#222;}\n' +
    'h1{font-size:18px;margin:0 0 12px;}\n' +
    '.stage{position:relative;background:#fff;border:1px dashed #d0d4dc;border-radius:12px;padding:16px;min-height:200px;}\n' +
    '.lnye-box{box-sizing:border-box;position:relative;}\n' +
    '.lnye-box[data-name]{outline:1px solid rgba(0,0,0,.06);}\n' +
    '.lnye-text{display:block;width:100%;height:100%;}\n' +
    '.panel{margin-top:16px;background:#fff;border:1px solid #e6e8ee;border-radius:12px;padding:12px 16px;}\n' +
    '.panel h2{font-size:14px;margin:0 0 8px;}\n' +
    '.panel ul{margin:0;padding-left:20px;font-size:13px;line-height:1.9;}\n' +
    '.unbound{color:#c0392b;}\n' +
    '#log{margin-top:8px;font-size:12px;color:#666;min-height:18px;}\n' +
    '</style></head>\n<body>\n' +
    '<h1>LNYE 界面预览（#lnye 引号块）</h1>\n' +
    '<div class="stage" id="stage">' + 盒子 + '</div>\n' +
    '<div class="panel"><h2>后端事件绑定（' + 事件.length + '）</h2><ul>' + (事件清单 || '<li>无</li>') + '</ul>' +
    '<div id="log">点击带事件的盒子，这里会显示触发记录（浏览器预览，真实函数在玲语言虚拟机里执行）。</div></div>\n' +
    '<script>\n' +
    'document.querySelectorAll("[data-lnye-event]").forEach(function(el){\n' +
    '  el.style.cursor="pointer";\n' +
    '  el.addEventListener("click",function(){\n' +
    '    var msg="触发："+el.getAttribute("data-lnye-event");\n' +
    '    var log=document.getElementById("log");\n' +
    '    log.textContent=msg;\n' +
    '    console.log(msg);\n' +
    '  });\n' +
    '});\n' +
    '</script>\n</body>\n</html>\n';
}

module.exports = {
  提取界面块,
  解析界面块,
  描述转语句AST,
  查找块,
  收集事件,
  可序列化,
  导出JSON,
  生成HTML
};

    },
    './src/词法分析': function (module, exports, require, __dirname, __filename) {
'use strict';
/* 玲语言 · 词法分析器（独立版 v1.1）
   把 .ly 源码切成 token 流：关键字 / 标识符 / 数字 / 文本 / 符号 / 换行 / 结束。
   v1.1 新增：#lnye（…）中文引号块界面声明，整块切成一个「界面块」token 交给语法层。 */

const { 提取界面块 } = require('./界面语法');

const 关键字表 = new Set([
  '定义', '常量',
  '如果', '那么', '否则如果', '否则', '结束',
  '当', '循环', '从', '到', '步长',
  '遍历', '在', '中',
  '函数', '返回', '跳出', '继续',
  '尝试', '捕获',
  '真', '假', '空',
  '与', '或', '非', '且', '并且', '或者'
]);

// 按长度从长到短匹配，避免 == 被拆成 = =
const 符号表 = ['**', '==', '!=', '<=', '>=', '&&', '||', '+', '-', '*', '/', '%', '<', '>', '=', '(', ')', '[', ']', '{', '}', ',', ':', '.', '!'];
const 成对开括号 = new Set(['(', '[', '{']);
const 成对闭括号 = new Set([')', ']', '}']);

function 是字母(c) { return /[\p{L}_]/u.test(c); }
function 是字母数字(c) { return /[\p{L}\p{N}_$]/u.test(c); }
function 是数字(c) { return c >= '0' && c <= '9'; }

class 词法错误 extends Error {
  constructor(信息, 行) { super(信息); this.name = '词法错误'; this.行 = 行; }
}

function 词法分析(源) {
  源 = String(源).replace(/^\uFEFF/, '');
  const 出 = [];
  const n = 源.length;
  let i = 0, 行 = 1, 括号深 = 0;

  function 加(类型, 值, 行号) { 出.push({ 类型, 值, 行: 行号 == null ? 行 : 行号 }); }

  while (i < n) {
    const c = 源[i];

    if (c === '\n') {
      行++; i++;
      if (括号深 === 0) {
        const 末 = 出[出.length - 1];
        if (!末 || 末.类型 !== '换行') 加('换行', '\n');
      }
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }

    // #lnye（…）界面声明块：整块提取为一个 token（块内的中文引号/括号不参与主词法）
    if (c === '#') {
      const 块 = 提取界面块(源, i, 行);
      if (块) {
        加('界面块', 块.内容, 行);
        行 = 块.结束行;
        i = 块.结束索引 + 1;
        continue;
      }
    }

    // 注释：# 或 // 到行尾
    if (c === '#' || (c === '/' && 源[i + 1] === '/')) {
      while (i < n && 源[i] !== '\n') i++;
      continue;
    }

    // 文本字面量（ASCII 引号 + 中文弯引号 “ ” ‘ ’ 都支持）
    if (c === '"' || c === "'" || c === '“' || c === '‘') {
      const 引号 = c;
      const 闭合引号 = (c === '“') ? '”' : (c === '‘') ? '’' : c;
      const 起始行 = 行; i++;
      let 文 = '', 闭合 = false;
      while (i < n) {
        const d = 源[i];
        if (d === '\\') {
          i++;
          if (i >= n) break;
          const e = 源[i];
          if (e === 'n') 文 += '\n';
          else if (e === 'r') 文 += '\r';
          else if (e === 't') 文 += '\t';
          else if (e === '0') 文 += '\0';
          else if (e === '\\') 文 += '\\';
          else if (e === '"') 文 += '"';
          else if (e === "'") 文 += "'";
          else if (e === 'u') {
            const h = 源.slice(i + 1, i + 5);
            if (/^[0-9a-fA-F]{4}$/.test(h)) { 文 += String.fromCharCode(parseInt(h, 16)); i += 4; }
            else 文 += 'u';
          } else 文 += e;
          i++;
          continue;
        }
        if (d === 闭合引号) { 闭合 = true; i++; break; }
        if (d === '\n') { 行++; }
        文 += d; i++;
      }
      if (!闭合) throw new 词法错误('第 ' + 起始行 + ' 行的文本没有用引号收尾', 起始行);
      加('文本', 文, 起始行);
      continue;
    }

    // 数字字面量（支持 0x 十六进制）
    if (c === '0' && (源[i + 1] === 'x' || 源[i + 1] === 'X') && /[0-9a-fA-F]/.test(源[i + 2] || '')) {
      const 起点 = i; i += 2;
      while (i < n && /[0-9a-fA-F]/.test(源[i])) i++;
      const 原文 = 源.slice(起点, i);
      const 值 = parseInt(原文.slice(2), 16);
      if (!isFinite(值)) throw new 词法错误('第 ' + 行 + ' 行的十六进制数字写错了：' + 原文, 行);
      加('数字', 值);
      continue;
    }
    if (是数字(c) || (c === '.' && 是数字(源[i + 1] || ''))) {
      const 起点 = i;
      while (i < n && 是数字(源[i])) i++;
      if (源[i] === '.' && 是数字(源[i + 1] || '')) { i++; while (i < n && 是数字(源[i])) i++; }
      if (源[i] === 'e' || 源[i] === 'E') {
        let j = i + 1; if (源[j] === '+' || 源[j] === '-') j++;
        if (是数字(源[j] || '')) { i = j; while (i < n && 是数字(源[i])) i++; }
      }
      const 原文 = 源.slice(起点, i);
      const 值 = Number(原文);
      if (!isFinite(值)) throw new 词法错误('第 ' + 行 + ' 行的数字写错了：' + 原文, 行);
      加('数字', 值);
      continue;
    }

    // 标识符 / 关键字
    if (是字母(c)) {
      const 起点 = i; i++;
      while (i < n && 是字母数字(源[i])) i++;
      const 名 = 源.slice(起点, i);
      if (关键字表.has(名)) 加('关键字', 名);
      else 加('标识符', 名);
      continue;
    }

    // 符号
    let 命中 = null;
    for (const s of 符号表) {
      if (源.startsWith(s, i)) { 命中 = s; break; }
    }
    if (命中) {
      if (成对开括号.has(命中)) 括号深++;
      else if (成对闭括号.has(命中)) 括号深 = Math.max(0, 括号深 - 1);
      加('符号', 命中);
      i += 命中.length;
      continue;
    }

    throw new 词法错误('第 ' + 行 + ' 行出现看不懂的字符：「' + c + '」', 行);
  }

  出.push({ 类型: '结束', 值: '<文件结尾>', 行 });
  return 出;
}

module.exports = { 词法分析, 词法错误, 关键字表 };
    },
    './src/语法分析': function (module, exports, require, __dirname, __filename) {
'use strict';
/* 玲语言 · 语法分析器：token 流 → AST（抽象语法树）。
   v1.1 新增 #lnye 引号块界面声明：界面块 token → 界面表 AST → 注册界面(...) 调用。 */

const { 解析界面块, 描述转语句AST } = require('./界面语法');

class 语法错误 extends Error {
  constructor(信息, 行) { super(信息); this.name = '语法错误'; this.行 = 行; }
}

class 解析器 {
  constructor(tokens) {
    this.toks = tokens;
    this.p = 0;
  }
  当前() { return this.toks[this.p]; }
  看(偏) { return this.toks[this.p + (偏 || 0)] || this.toks[this.toks.length - 1]; }
  是符号(值, 偏) { const t = this.看(偏 || 0); return t.类型 === '符号' && t.值 === 值; }
  是关键字(值, 偏) { const t = this.看(偏 || 0); return t.类型 === '关键字' && t.值 === 值; }
  是换行() { return this.当前().类型 === '换行'; }
  是尾() { return this.当前().类型 === '结束'; }
  吃() { return this.toks[this.p++]; }
  跳过换行() { while (this.是换行()) this.p++; }
  错误(信息, tok) {
    tok = tok || this.当前();
    throw new 语法错误('第 ' + tok.行 + ' 行：' + 信息 + '（附近是「' + tok.值 + '」）', tok.行);
  }
  期望符号(值) {
    const t = this.当前();
    if (t.类型 === '符号' && t.值 === 值) return this.吃();
    this.错误('这里应该是「' + 值 + '」', t);
  }
  期望关键字(值) {
    const t = this.当前();
    if (t.类型 === '关键字' && t.值 === 值) return this.吃();
    this.错误('这里应该是关键字「' + 值 + '」', t);
  }
  期望标识符() {
    const t = this.当前();
    if (t.类型 === '标识符') return this.吃().值;
    // 允许把非保留字的关键字误用时报清楚
    this.错误('这里应该是一个名字（变量名/函数名）', t);
  }

  解析程序() {
    const 语句 = this.解析语句列表(null);
    if (!this.是尾()) this.错误('多出来的内容', this.当前());
    return { 类型: '程序', 语句 };
  }

  解析语句列表(结束词集) {
    const 出 = [];
    while (true) {
      this.跳过换行();
      const t = this.当前();
      if (t.类型 === '结束') break;
      if (结束词集 && t.类型 === '关键字' && 结束词集.has(t.值)) break;
      if (t.类型 === '关键字' && (t.值 === '结束' || t.值 === '否则' || t.值 === '否则如果' || t.值 === '捕获')) {
        this.错误('「' + t.值 + '」对不上前面的开头', t);
      }
      出.push(this.解析语句());
    }
    return 出;
  }

  解析语句() {
    const t = this.当前();
    // #lnye（…）界面声明块：整块解析成 注册界面({...}) 表达式语句
    if (t.类型 === '界面块') {
      this.吃();
      const 描述 = 解析界面块(t.值, t.行);
      return 描述转语句AST(描述);
    }
    if (t.类型 === '关键字') {
      switch (t.值) {
        case '定义': case '常量': return this.解析定义();
        case '如果': return this.解析如果();
        case '当': return this.解析当();
        case '循环': return this.解析循环();
        case '遍历': return this.解析遍历();
        case '函数': return this.解析函数();
        case '返回': return this.解析返回();
        case '跳出': this.吃(); return { 类型: '跳出语句', 行: t.行 };
        case '继续': this.吃(); return { 类型: '继续语句', 行: t.行 };
        case '尝试': return this.解析尝试();
      }
    }
    // 表达式语句 / 赋值语句
    const 左 = this.解析表达式();
    if (this.是符号('=')) {
      this.吃();
      this.跳过换行(); // 允许 =
      if (左.类型 !== '标识符' && 左.类型 !== '索引' && 左.类型 !== '成员') {
        this.错误('赋值号左边必须是变量、数组元素或表的字段', t);
      }
      const 右 = this.解析表达式();
      return { 类型: '赋值语句', 目标: 左, 值: 右, 行: t.行 };
    }
    return { 类型: '表达式语句', 表达式: 左, 行: t.行 };
  }

  解析定义() {
    const 头 = this.吃();
    const 常量 = 头.值 === '常量';
    const 名 = this.期望标识符();
    let 值 = null;
    if (this.是符号('=')) { this.吃(); this.跳过换行(); 值 = this.解析表达式(); }
    return { 类型: '定义语句', 名, 值, 常量, 行: 头.行 };
  }

  解析如果() {
    const 头 = this.吃();
    const 分支 = [];
    let 条件 = this.解析表达式();
    this.期望关键字('那么');
    this.跳过换行();
    let 体 = this.解析语句列表(new Set(['否则如果', '否则', '结束']));
    分支.push({ 条件, 体 });
    while (this.是关键字('否则如果')) {
      this.吃();
      条件 = this.解析表达式();
      this.期望关键字('那么');
      this.跳过换行();
      体 = this.解析语句列表(new Set(['否则如果', '否则', '结束']));
      分支.push({ 条件, 体 });
    }
    let 否则体 = null;
    if (this.是关键字('否则')) {
      this.吃();
      this.跳过换行();
      否则体 = this.解析语句列表(new Set(['结束']));
    }
    this.期望关键字('结束');
    return { 类型: '如果语句', 分支, 否则体, 行: 头.行 };
  }

  解析当() {
    const 头 = this.吃();
    const 条件 = this.解析表达式();
    this.期望关键字('循环');
    this.跳过换行();
    const 体 = this.解析语句列表(new Set(['结束']));
    this.期望关键字('结束');
    return { 类型: '当语句', 条件, 体, 行: 头.行 };
  }

  解析循环() {
    const 头 = this.吃();
    const 变量 = this.期望标识符();
    this.期望关键字('从');
    const 起 = this.解析表达式();
    this.期望关键字('到');
    const 止 = this.解析表达式();
    let 步长 = null;
    if (this.是关键字('步长')) { this.吃(); 步长 = this.解析表达式(); }
    this.跳过换行();
    const 体 = this.解析语句列表(new Set(['结束']));
    this.期望关键字('结束');
    return { 类型: '循环语句', 变量, 起, 止, 步长, 体, 行: 头.行 };
  }

  解析遍历() {
    const 头 = this.吃();
    const 变量 = this.期望标识符();
    this.期望关键字('在');
    const 被遍历 = this.解析表达式();
    this.期望关键字('中');
    this.跳过换行();
    const 体 = this.解析语句列表(new Set(['结束']));
    this.期望关键字('结束');
    return { 类型: '遍历语句', 变量, 被遍历, 体, 行: 头.行 };
  }

  解析函数() {
    const 头 = this.吃();
    const 名 = this.期望标识符();
    this.期望符号('(');
    const 参数 = [];
    if (!this.是符号(')')) {
      while (true) {
        参数.push(this.期望标识符());
        if (this.是符号(',')) { this.吃(); continue; }
        break;
      }
    }
    this.期望符号(')');
    this.跳过换行();
    const 体 = this.解析语句列表(new Set(['结束']));
    this.期望关键字('结束');
    return { 类型: '函数语句', 名, 参数, 体, 行: 头.行 };
  }

  解析返回() {
    const 头 = this.吃();
    const t = this.当前();
    const 空返回 = t.类型 === '换行' || t.类型 === '结束'
      || (t.类型 === '关键字' && (t.值 === '结束' || t.值 === '否则' || t.值 === '否则如果' || t.值 === '捕获'));
    if (空返回) return { 类型: '返回语句', 值: null, 行: 头.行 };
    return { 类型: '返回语句', 值: this.解析表达式(), 行: 头.行 };
  }

  解析尝试() {
    const 头 = this.吃();
    this.跳过换行();
    const 体 = this.解析语句列表(new Set(['捕获']));
    this.期望关键字('捕获');
    const 错误名 = this.期望标识符();
    this.跳过换行();
    const 捕获体 = this.解析语句列表(new Set(['结束']));
    this.期望关键字('结束');
    return { 类型: '尝试语句', 体, 错误名, 捕获体, 行: 头.行 };
  }

  /* ---------------- 表达式 ---------------- */
  解析表达式() { return this.解析或(); }

  解析或() {
    let 左 = this.解析与();
    while (this.是关键字('或') || this.是关键字('或者') || this.是符号('||')) {
      const op = this.吃();
      左 = { 类型: '二元', 运算符: '或', 左, 右: this.解析与(), 行: op.行 };
    }
    return 左;
  }
  解析与() {
    let 左 = this.解析比较();
    while (this.是关键字('与') || this.是关键字('且') || this.是关键字('并且') || this.是符号('&&')) {
      const op = this.吃();
      左 = { 类型: '二元', 运算符: '与', 左, 右: this.解析比较(), 行: op.行 };
    }
    return 左;
  }
  解析比较() {
    let 左 = this.解析加减();
    const 表 = ['==', '!=', '<', '<=', '>', '>='];
    while (this.当前().类型 === '符号' && 表.indexOf(this.当前().值) >= 0) {
      const op = this.吃();
      左 = { 类型: '二元', 运算符: op.值, 左, 右: this.解析加减(), 行: op.行 };
    }
    return 左;
  }
  解析加减() {
    let 左 = this.解析乘除();
    while (this.是符号('+') || this.是符号('-')) {
      const op = this.吃();
      左 = { 类型: '二元', 运算符: op.值, 左, 右: this.解析乘除(), 行: op.行 };
    }
    return 左;
  }
  解析乘除() {
    let 左 = this.解析幂();
    while (this.是符号('*') || this.是符号('/') || this.是符号('%')) {
      const op = this.吃();
      左 = { 类型: '二元', 运算符: op.值, 左, 右: this.解析幂(), 行: op.行 };
    }
    return 左;
  }
  解析幂() {
    const 左 = this.解析一元();
    if (this.是符号('**')) {
      const op = this.吃();
      return { 类型: '二元', 运算符: '**', 左, 右: this.解析幂(), 行: op.行 };
    }
    return 左;
  }
  解析一元() {
    const t = this.当前();
    if (this.是符号('-') || this.是符号('!') || this.是关键字('非')) {
      this.吃();
      const 运算 = t.值 === '非' ? '非' : t.值 === '!' ? '非' : '负';
      return { 类型: '一元', 运算符: 运算, 参数: this.解析一元(), 行: t.行 };
    }
    return this.解析后缀();
  }
  解析后缀() {
    let 基 = this.解析基本();
    while (true) {
      if (this.是符号('(')) {
        const op = this.吃();
        const 参数 = [];
        this.跳过换行();
        if (!this.是符号(')')) {
          while (true) {
            this.跳过换行();
            参数.push(this.解析表达式());
            this.跳过换行();
            if (this.是符号(',')) { this.吃(); continue; }
            break;
          }
        }
        this.期望符号(')');
        基 = { 类型: '调用', 被调: 基, 参数, 行: op.行 };
        continue;
      }
      if (this.是符号('.')) {
        this.吃();
        const 名 = this.期望标识符();
        基 = { 类型: '成员', 对象: 基, 属性: 名, 行: 基.行 };
        continue;
      }
      if (this.是符号('[')) {
        const op = this.吃();
        const 索引 = this.解析表达式();
        this.期望符号(']');
        基 = { 类型: '索引', 对象: 基, 索引, 行: op.行 };
        continue;
      }
      break;
    }
    return 基;
  }
  解析基本() {
    const t = this.当前();
    if (t.类型 === '数字') { this.吃(); return { 类型: '数字', 值: t.值, 行: t.行 }; }
    if (t.类型 === '文本') { this.吃(); return { 类型: '文本', 值: t.值, 行: t.行 }; }
    if (t.类型 === '标识符') { this.吃(); return { 类型: '标识符', 名: t.值, 行: t.行 }; }
    if (t.类型 === '关键字') {
      if (t.值 === '真') { this.吃(); return { 类型: '布尔', 值: true, 行: t.行 }; }
      if (t.值 === '假') { this.吃(); return { 类型: '布尔', 值: false, 行: t.行 }; }
      if (t.值 === '空') { this.吃(); return { 类型: '空', 行: t.行 }; }
    }
    if (t.类型 === '符号' && t.值 === '(') {
      this.吃();
      const e = this.解析表达式();
      this.期望符号(')');
      return e;
    }
    if (t.类型 === '符号' && t.值 === '[') {
      this.吃();
      const 元素 = [];
      this.跳过换行();
      if (!this.是符号(']')) {
        while (true) {
          this.跳过换行();
          元素.push(this.解析表达式());
          this.跳过换行();
          if (this.是符号(',')) { this.吃(); continue; }
          break;
        }
      }
      this.期望符号(']');
      return { 类型: '数组字面量', 元素, 行: t.行 };
    }
    if (t.类型 === '符号' && t.值 === '{') {
      this.吃();
      const 键 = [], 值 = [];
      this.跳过换行();
      if (!this.是符号('}')) {
        while (true) {
          this.跳过换行();
          const k = this.当前();
          let 键值;
          if (k.类型 === '文本' || k.类型 === '标识符') { 键值 = String(k.值); this.吃(); }
          else if (k.类型 === '数字') { 键值 = String(k.值); this.吃(); }
          else this.错误('表的键必须是文字或名字', k);
          this.期望符号(':');
          const v = this.解析表达式();
          键.push(键值); 值.push(v);
          this.跳过换行();
          if (this.是符号(',')) { this.吃(); continue; }
          break;
        }
      }
      this.期望符号('}');
      return { 类型: '表字面量', 键, 值, 行: t.行 };
    }
    this.错误('这里应该是一个值（数字、文本、变量、表达式…）', t);
  }
}

function 语法分析(tokens) {
  return new 解析器(tokens).解析程序();
}

module.exports = { 语法分析, 解析器, 语法错误 };
    },
    './src/字节码编译器': function (module, exports, require, __dirname, __filename) {
'use strict';
/* 玲语言 · 字节码编译器：AST → 栈式虚拟机字节码（.lyc）。
   一个前端、一条字节码：运行时不经过任何其他语言源码，由内置虚拟机直接执行。 */

class 编译错误 extends Error {
  constructor(信息, 行) { super(信息); this.name = '编译错误'; this.行 = 行; }
}

class 编译器 {
  constructor(内建名) {
    this.常量池 = [];
    this.常量索引 = new Map();
    this.全局名 = [];
    this.全局索引 = new Map();
    this.全局作用域 = new Map();
    this.函数列表 = [];
    this.主函数 = null;
    this.当前 = null;
    this.函数节点索引 = new Map();
    this.预声明 = new Map();   // 顶层 定义/常量 语句 → 全局作用域项（先声明，让函数体也能引用写在后面的全局变量）

    for (const 名 of (内建名 || [])) {
      if (this.全局索引.has(名)) continue;
      const 槽 = this.全局名.length;
      this.全局名.push(名);
      this.全局索引.set(名, 槽);
      this.全局作用域.set(名, { 类型: '全局', 槽, 只读: true });
    }
  }

  /* ---------- 常量池 ---------- */
  加常量(值) {
    let 键;
    if (值 === null) 键 = '空:';
    else 键 = typeof 值 + ':' + String(值);
    if (this.常量索引.has(键)) return this.常量索引.get(键);
    const i = this.常量池.length;
    this.常量池.push(值);
    this.常量索引.set(键, i);
    return i;
  }

  /* ---------- 作用域 ---------- */
  全局槽(名) {
    if (this.全局索引.has(名)) return this.全局索引.get(名);
    const 槽 = this.全局名.length;
    this.全局名.push(名);
    this.全局索引.set(名, 槽);
    return 槽;
  }
  查名(名, 行) {
    const ctx = this.当前;
    for (let i = ctx.作用域.length - 1; i >= 0; i--) {
      const e = ctx.作用域[i].get(名);
      if (e) return e;
    }
    // 局部没找到 → 全局作用域（函数里也能用全局变量/函数/内置名）
    {
      const e = this.全局作用域.get(名);
      if (e) return e;
    }
    throw new 编译错误('第 ' + 行 + ' 行：未定义的名字「' + 名 + '」（先用 定义 ' + 名 + ' = ... 声明，或检查有没有拼错）', 行);
  }
  声明变量(名, 行, 可只读) {
    const ctx = this.当前;
    const 只读 = !!可只读;
    // 顶层（不在任何代码块里）的 定义 → 全局变量；顶层某个 如果/循环/尝试 块里的 定义 → 主程序帧的局部变量（块作用域）
    if (ctx.是主 && ctx.作用域.length <= 1) {
      if (this.全局作用域.has(名)) throw new 编译错误('第 ' + 行 + ' 行：名字「' + 名 + '」已经定义过了，换一个名字', 行);
      const 槽 = this.全局槽(名);
      const e = { 类型: '全局', 槽, 只读 };
      this.全局作用域.set(名, e);
      return e;
    }
    const 顶 = ctx.作用域[ctx.作用域.length - 1];
    if (顶.has(名)) throw new 编译错误('第 ' + 行 + ' 行：名字「' + 名 + '」在这一层已经定义过了', 行);
    const 槽 = ctx.局部数++;
    const e = { 类型: '局部', 槽, 只读 };
    顶.set(名, e);
    return e;
  }
  隐藏局部() {
    const ctx = this.当前;
    return ctx.局部数++;
  }
  压作用域() { this.当前.作用域.push(new Map()); }
  弹作用域() { this.当前.作用域.pop(); }

  /* ---------- 发射指令 ---------- */
  发(操作, 参数, 行) {
    const ctx = this.当前;
    const 位置 = ctx.代码.length;
    ctx.代码.push(参数 === undefined ? [操作] : [操作, 参数]);
    ctx.行表.push(行 == null ? 0 : 行);
    return 位置;
  }
  补(位置, 目标) { this.当前.代码[位置][1] = 目标; }
  这里() { return this.当前.代码.length; }

  /* ---------- 编译入口 ---------- */
  编译(程序, 来源名) {
    // 主函数上下文（顶层代码）
    this.主函数 = { 名: '<主程序>', 参数数: 0, 局部数: 0, 代码: [], 行表: [], 作用域: [], 循环栈: [], 是主: true };
    this.当前 = this.主函数;
    this.当前.作用域.push(this.全局作用域);
    // 把全局作用域当作主函数根作用域：定义直接进全局
    // 预扫描：顶层函数提升
    const 函数们 = [];
    for (const 语 of 程序.语句) {
      if (语.类型 !== '函数语句') continue;
      if (this.全局作用域.has(语.名)) throw new 编译错误('第 ' + 语.行 + ' 行：名字「' + 语.名 + '」已经定义过了，不能再用作函数名', 语.行);
      const 槽 = this.全局槽(语.名);
      this.全局作用域.set(语.名, { 类型: '全局', 槽, 只读: true });
      const 序号 = this.函数列表.length;
      this.函数节点索引.set(语, 序号);
      函数们.push(语);
      this.函数列表.push(null); // 占位
    }
    // 预声明顶层 定义/常量（按源码顺序），函数体里可以引用写在函数后面的全局变量
    for (const 语 of 程序.语句) {
      if (语.类型 !== '定义语句') continue;
      if (this.全局作用域.has(语.名)) throw new 编译错误('第 ' + 语.行 + ' 行：名字「' + 语.名 + '」已经定义过了，换一个名字', 语.行);
      const 槽 = this.全局槽(语.名);
      const e = { 类型: '全局', 槽, 只读: !!语.常量, 预声明: true };
      this.全局作用域.set(语.名, e);
      this.预声明.set(语, e);
    }
    // 编译所有函数体
    for (const 语 of 函数们) {
      const 序号 = this.函数节点索引.get(语);
      this.函数列表[序号] = this.编译函数(语, 序号);
    }
    // 主程序：先建函数闭包、放进全局槽
    this.当前 = this.主函数;
    for (const 语 of 函数们) {
      const 槽 = this.全局索引.get(语.名);
      this.发('建函数', this.函数节点索引.get(语), 语.行);
      this.发('存全局', 槽, 语.行);
    }
    for (const 语 of 程序.语句) {
      if (语.类型 === '函数语句') continue;
      this.编译语句(语);
    }
    this.发('结束程序', undefined, 0);
    this.主函数.作用域 = [];
    return {
      格式: 'LNYE-LY',
      版本: 1,
      来源: 来源名 || '未命名.ly',
      常量池: this.常量池,
      全局名: this.全局名,
      函数: this.函数列表,
      主函数: { 局部数: this.主函数.局部数, 代码: this.主函数.代码, 行表: this.主函数.行表 }
    };
  }

  编译函数(语, 序号) {
    const ctx = { 名: 语.名, 参数数: 语.参数.length, 局部数: 0, 代码: [], 行表: [], 作用域: [new Map()], 循环栈: [], 是主: false };
    this.当前 = ctx;
    for (const 参 of 语.参数) {
      const 顶 = ctx.作用域[0];
      if (顶.has(参)) throw new 编译错误('第 ' + 语.行 + ' 行：函数「' + 语.名 + '」的参数「' + 参 + '」重复了', 语.行);
      const 槽 = ctx.局部数++;
      顶.set(参, { 类型: '局部', 槽, 只读: false });
    }
    this.编译块(语.体);
    // 隐式返回空
    this.发('载入常量', this.加常量(null), 语.行);
    this.发('返回', undefined, 语.行);
    return { 名: 语.名, 参数数: 语.参数.length, 局部数: ctx.局部数, 代码: ctx.代码, 行表: ctx.行表 };
  }

  编译块(语句们) {
    this.压作用域();
    for (const 语 of 语句们) this.编译语句(语);
    this.弹作用域();
  }

  编译语句(语) {
    const 行 = 语.行;
    switch (语.类型) {
      case '定义语句': {
        const e = this.预声明.get(语) || this.声明变量(语.名, 行, 语.常量);
        if (语.值) this.编译表达式(语.值); else this.发('载入常量', this.加常量(null), 行);
        this.发(e.类型 === '全局' ? '存全局' : '存局部', e.槽, 行);
        return;
      }
      case '赋值语句': {
        const 目标 = 语.目标;
        if (目标.类型 === '标识符') {
          const e = this.查名(目标.名, 行);
          if (e.只读) throw new 编译错误('第 ' + 行 + ' 行：「' + 目标.名 + '」是常量/内置名，不能重新赋值', 行);
          this.编译表达式(语.值);
          this.发(e.类型 === '全局' ? '存全局' : '存局部', e.槽, 行);
          return;
        }
        if (目标.类型 === '索引') {
          this.编译表达式(目标.对象);
          this.编译表达式(目标.索引);
          this.编译表达式(语.值);
          this.发('设索引', undefined, 行);
          this.发('弹出', undefined, 行);
          return;
        }
        if (目标.类型 === '成员') {
          this.编译表达式(目标.对象);
          this.编译表达式(语.值);
          this.发('设成员', 目标.属性, 行);
          this.发('弹出', undefined, 行);
          return;
        }
        throw new 编译错误('第 ' + 行 + ' 行：赋值左边不合法', 行);
      }
      case '表达式语句': {
        this.编译表达式(语.表达式);
        this.发('弹出', undefined, 行);
        return;
      }
      case '如果语句': {
        const 结束跳 = [];
        for (const 枝 of 语.分支) {
          this.编译表达式(枝.条件);
          const 假跳 = this.发('假则跳', 0, 行);
          this.编译块(枝.体);
          结束跳.push(this.发('跳转', 0, 行));
          this.补(假跳, this.这里());
        }
        if (语.否则体) this.编译块(语.否则体);
        const 终点 = this.这里();
        for (const p of 结束跳) this.补(p, 终点);
        return;
      }
      case '当语句': {
        const 起 = this.这里();
        this.编译表达式(语.条件);
        const 假跳 = this.发('假则跳', 0, 行);
        const 循环项 = { 跳出跳: [], 继续跳: [] };
        this.当前.循环栈.push(循环项);
        this.编译块(语.体);
        this.发('跳转', 起, 行);
        const 终 = this.这里();
        this.补(假跳, 终);
        for (const p of 循环项.继续跳) this.补(p, 起);
        for (const p of 循环项.跳出跳) this.补(p, 终);
        this.当前.循环栈.pop();
        return;
      }
      case '循环语句': {
        const 变量项 = this.声明变量(语.变量, 行, false);
        const 限槽 = this.隐藏局部();
        const 步槽 = this.隐藏局部();
        this.编译表达式(语.起);
        this.发(变量项.类型 === '全局' ? '存全局' : '存局部', 变量项.槽, 行);
        this.编译表达式(语.止);
        this.发('存局部', 限槽, 行);
        if (语.步长) this.编译表达式(语.步长); else this.发('载入常量', this.加常量(1), 行);
        this.发('存局部', 步槽, 行);
        const 判断 = this.这里();
        this.发(变量项.类型 === '全局' ? '载入全局' : '载入局部', 变量项.槽, 行);
        this.发('载入局部', 限槽, 行);
        this.发('载入局部', 步槽, 行);
        this.发('范围判断', undefined, 行);
        const 假跳 = this.发('假则跳', 0, 行);
        const 循环项 = { 跳出跳: [], 继续跳: [] };
        this.当前.循环栈.push(循环项);
        this.编译块(语.体);
        const 加步 = this.这里();
        this.发(变量项.类型 === '全局' ? '载入全局' : '载入局部', 变量项.槽, 行);
        this.发('载入局部', 步槽, 行);
        this.发('加', undefined, 行);
        this.发(变量项.类型 === '全局' ? '存全局' : '存局部', 变量项.槽, 行);
        this.发('跳转', 判断, 行);
        const 终 = this.这里();
        this.补(假跳, 终);
        for (const p of 循环项.继续跳) this.补(p, 加步);
        for (const p of 循环项.跳出跳) this.补(p, 终);
        this.当前.循环栈.pop();
        return;
      }
      case '遍历语句': {
        const 变量项 = this.声明变量(语.变量, 行, false);
        const 列表槽 = this.隐藏局部();
        const 序槽 = this.隐藏局部();
        this.编译表达式(语.被遍历);
        this.发('迭代列表', undefined, 行);
        this.发('存局部', 列表槽, 行);
        this.发('载入常量', this.加常量(0), 行);
        this.发('存局部', 序槽, 行);
        const 判断 = this.这里();
        this.发('载入局部', 序槽, 行);
        this.发('载入局部', 列表槽, 行);
        this.发('长度', undefined, 行);
        this.发('小于', undefined, 行);
        const 假跳 = this.发('假则跳', 0, 行);
        const 循环项 = { 跳出跳: [], 继续跳: [] };
        this.当前.循环栈.push(循环项);
        this.发('载入局部', 列表槽, 行);
        this.发('载入局部', 序槽, 行);
        this.发('取索引', undefined, 行);
        this.发(变量项.类型 === '全局' ? '存全局' : '存局部', 变量项.槽, 行);
        this.编译块(语.体);
        const 加一 = this.这里();
        this.发('载入局部', 序槽, 行);
        this.发('载入常量', this.加常量(1), 行);
        this.发('加', undefined, 行);
        this.发('存局部', 序槽, 行);
        this.发('跳转', 判断, 行);
        const 终 = this.这里();
        this.补(假跳, 终);
        for (const p of 循环项.继续跳) this.补(p, 加一);
        for (const p of 循环项.跳出跳) this.补(p, 终);
        this.当前.循环栈.pop();
        return;
      }
      case '返回语句': {
        if (语.值) this.编译表达式(语.值); else this.发('载入常量', this.加常量(null), 行);
        this.发('返回', undefined, 行);
        return;
      }
      case '跳出语句': {
        const 项 = this.当前.循环栈[this.当前.循环栈.length - 1];
        if (!项) throw new 编译错误('第 ' + 行 + ' 行：「跳出」只能写在循环里', 行);
        项.跳出跳.push(this.发('跳转', 0, 行));
        return;
      }
      case '继续语句': {
        const 项 = this.当前.循环栈[this.当前.循环栈.length - 1];
        if (!项) throw new 编译错误('第 ' + 行 + ' 行：「继续」只能写在循环里', 行);
        项.继续跳.push(this.发('跳转', 0, 行));
        return;
      }
      case '尝试语句': {
        const 压 = this.发('压异常', 0, 行);
        this.编译块(语.体);
        this.发('弹异常', undefined, 行);
        const 结束跳 = this.发('跳转', 0, 行);
        const 处理 = this.这里();
        this.补(压, 处理);
        // 栈顶是错误信息
        this.压作用域();
        const e = this.声明变量(语.错误名, 行, false);
        if (e.类型 === '局部') this.发('存局部', e.槽, 行);
        else this.发('存全局', e.槽, 行);
        for (const s of 语.捕获体) this.编译语句(s);
        this.弹作用域();
        this.补(结束跳, this.这里());
        return;
      }
      case '函数语句':
        throw new 编译错误('第 ' + 行 + ' 行：函数只能定义在最外层（不能写在别的函数或代码块里）', 行);
      default:
        throw new 编译错误('第 ' + 行 + ' 行：不认识的语句类型 ' + 语.类型, 行);
    }
  }

  编译表达式(e) {
    const 行 = e.行;
    switch (e.类型) {
      case '数字': case '文本': case '布尔':
        this.发('载入常量', this.加常量(e.值), 行); return;
      case '空':
        this.发('载入常量', this.加常量(null), 行); return;
      case '标识符': {
        const 项 = this.查名(e.名, 行);
        this.发(项.类型 === '全局' ? '载入全局' : '载入局部', 项.槽, 行); return;
      }
      case '一元': {
        this.编译表达式(e.参数);
        this.发(e.运算符 === '非' ? '非' : '负', undefined, 行); return;
      }
      case '二元': {
        if (e.运算符 === '与') {
          this.编译表达式(e.左);
          const 假跳 = this.发('假保留跳', 0, 行);
          this.编译表达式(e.右);
          this.补(假跳, this.这里()); return;
        }
        if (e.运算符 === '或') {
          this.编译表达式(e.左);
          const 真跳 = this.发('真保留跳', 0, 行);
          this.编译表达式(e.右);
          this.补(真跳, this.这里()); return;
        }
        this.编译表达式(e.左);
        this.编译表达式(e.右);
        const 表 = { '+': '加', '-': '减', '*': '乘', '/': '除', '%': '取余', '**': '幂', '==': '相等', '!=': '不等', '<': '小于', '<=': '小于等于', '>': '大于', '>=': '大于等于' };
        this.发(表[e.运算符], undefined, 行); return;
      }
      case '数组字面量': {
        for (const x of e.元素) this.编译表达式(x);
        this.发('建数组', e.元素.length, 行); return;
      }
      case '表字面量': {
        for (let i = 0; i < e.键.length; i++) {
          this.发('载入常量', this.加常量(e.键[i]), 行);
          this.编译表达式(e.值[i]);
        }
        this.发('建表', e.键.length, 行); return;
      }
      case '调用': {
        this.编译表达式(e.被调);
        for (const a of e.参数) this.编译表达式(a);
        this.发('调用', e.参数.length, 行); return;
      }
      case '成员': {
        this.编译表达式(e.对象);
        this.发('取成员', e.属性, 行); return;
      }
      case '索引': {
        this.编译表达式(e.对象);
        this.编译表达式(e.索引);
        this.发('取索引', undefined, 行); return;
      }
      default:
        throw new 编译错误('第 ' + 行 + ' 行：不认识的表达式 ' + e.类型, 行);
    }
  }
}

function 编译(ast, 内建名, 来源名) {
  return new 编译器(内建名).编译(ast, 来源名);
}

module.exports = { 编译, 编译器, 编译错误 };
    },
    './src/虚拟机': function (module, exports, require, __dirname, __filename) {
'use strict';
/* 玲语言 · 栈式虚拟机：直接执行 .lyc 字节码。
   所有能力（文件/网络/内存/系统）都通过宿主标准库提供的函数对象暴露，虚拟机的指令本身只有计算与控制流。 */

class 运行时错误 extends Error {
  constructor(信息, 行, 函数名) {
    super(信息);
    this.name = '运行时错误';
    this.行 = 行;
    this.函数名 = 函数名;
  }
}

function 真值(v) {
  if (v === null || v === undefined) return false;
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
  if (typeof v === 'string') return v.length > 0;
  if (typeof v === 'boolean') return v;
  return true;
}

function 文本化(v) {
  if (v === null || v === undefined) return '空';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? '真' : '假';
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) return '[' + v.map(文本化).join(', ') + ']';
  if (v && v.__字节集__) return '<字节集 ' + v.长度 + ' 字节>';
  if (typeof v === 'function') return '<内置函数 ' + (v.名字 || '') + '>';
  if (v && v.__玲函数__ !== undefined) return '<函数>';
  if (typeof v === 'object') {
    const 键 = Object.keys(v);
    return '{' + 键.map(k => k + ': ' + 文本化(v[k])).join(', ') + '}';
  }
  return String(v);
}

function 是表(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && !v.__字节集__ && v.__玲函数__ === undefined && typeof v !== 'function' && Object.getPrototypeOf(v) === null;
}
function 是数字(v) { return typeof v === 'number' && !Number.isNaN(v); }

class 虚拟机 {
  constructor(字节码, 标准库) {
    this.码 = 字节码;
    this.标准库 = 标准库 || { 全局对象: {}, 名称: [] };
    this.全局 = [];
    this.栈 = [];
    this.帧 = [];
    this.最大调用深度 = 3000;
    this.已执行指令数 = 0;
  }

  初始化() {
    const 名称 = this.码.全局名 || [];
    const 池 = this.标准库.全局对象 || {};
    this.全局 = 名称.map(名 => (名 in 池 ? 池[名] : null));
  }

  // 供标准库宿主函数（如 界面.触发）在 JS 侧同步调用一个语言函数或内置 JS 函数。
  // 语言函数：压一个新帧并驱动同一份 单步 解释器，直到该帧返回；
  // 新帧内的 尝试-捕获 就地处理，未捕获的异常弹掉新帧后抛给外层主循环。
  调用函数值(被调, 参数) {
    参数 = Array.isArray(参数) ? 参数 : [];
    if (typeof 被调 === 'function') {
      return 被调.apply(null, 参数);
    }
    if (被调 && 被调.__玲函数__ !== undefined) {
      const 函数 = this.码.函数[被调.__玲函数__];
      if (!函数) throw new 运行时错误('无效的函数引用', 0, '');
      // 宿主回调专用（界面事件等）：按函数声明的形参数宽松适配——
      // 框架固定准备 (元素, 事件, 界面)，函数只声明几个就接几个；多传忽略、少传补空，
      // 这样 0 参的事件子程序也能直接绑定。普通语言调用仍走主循环的严格校验。
      if (this.帧.length >= this.最大调用深度) {
        throw new 运行时错误('调用层数太深（超过 ' + this.最大调用深度 + ' 层）', 0, 函数.名);
      }
      const 局部 = new Array(函数.局部数).fill(null);
      for (let i = 0; i < 函数.参数数; i++) {
        局部[i] = (i < 参数.length && 参数[i] !== undefined) ? 参数[i] : null;
      }
      const 新帧 = {
        函数名: 函数.名, 参数数: 函数.参数数, 局部数: 函数.局部数, 代码: 函数.代码, 行表: 函数.行表 || [],
        局部, pc: 0, 栈基: this.栈.length, 异常栈: []
      };
      const 基准深度 = this.帧.length; // 压入事件帧之前的帧深度（外层主帧在此深度）
      this.帧.push(新帧);
      // 只驱动本次压入的事件帧：它一旦返回（帧被弹出、深度回到基准）就立即停止，
      // 绝不能继续驱动外层主帧，否则会重入执行主程序后续指令。
      while (this.帧.length > 基准深度) {
        try {
          this._单步();
        } catch (err) {
          const fr = this.帧[this.帧.length - 1];
          // 事件帧内有 尝试-捕获：就地接住，继续执行
          if (fr && fr.异常栈 && fr.异常栈.length > 0) {
            const 项 = fr.异常栈.pop();
            this.栈.length = 项.栈深;
            fr.pc = 项.处理器;
            this.栈.push(err && err.message ? err.message : String(err));
            continue;
          }
          // 事件帧没有处理器：只弹掉本次压入的帧（保留外层主帧）、恢复栈，
          // 再抛给外层主循环的 处理异常，由外层 尝试-捕获 接管。
          while (this.帧.length > 基准深度) this.帧.pop();
          this.栈.length = 新帧.栈基;
          throw err;
        }
      }
      return this.栈.pop();
    }
    throw new 运行时错误('不能调用这个值：' + 文本化(被调), 0, '');
  }

  运行(参数数组) {
    this.初始化();
    if (this.标准库.设置参数) this.标准库.设置参数(参数数组 || []);
    // 把虚拟机自身注入标准库，供 界面.触发 等宿主函数同步回调语言函数
    if (this.标准库.绑定虚拟机) this.标准库.绑定虚拟机(this);
    const 主 = this.码.主函数;
    const 帧0 = {
      函数名: '<主程序>', 参数数: 0, 局部数: 主.局部数, 代码: 主.代码, 行表: 主.行表 || [],
      局部: new Array(主.局部数).fill(null), pc: 0, 栈基: 0, 异常栈: []
    };
    this.帧 = [帧0];
    this.栈 = [];

    const 码 = this.码;
    const 常量池 = 码.常量池;
    const 函数表 = 码.函数 || [];
    const 栈 = this.栈;
    const 虚拟机实例 = this;

    function 抛(信息) {
      const 当前帧 = 虚拟机实例.帧[虚拟机实例.帧.length - 1];
      const 行 = 当前帧 ? 当前帧.行表[当前帧.pc - 1] : 0;
      const 函数名 = 当前帧 ? 当前帧.函数名 : '';
      throw new 运行时错误(信息, 行, 函数名);
    }
    function 弹() { if (!栈.length) 抛('内部错误：栈为空'); return 栈.pop(); }
    function 要数字(v, 说明) {
      if (typeof v !== 'number' || Number.isNaN(v)) 抛(说明 + '需要数字，但拿到的是：' + 文本化(v));
      return v;
    }
    function 要整数(v, 说明) {
      if (typeof v !== 'number' || !Number.isInteger(v)) 抛(说明 + '需要整数，但拿到的是：' + 文本化(v));
      return v;
    }

    function 处理异常(err) {
      if (!(err instanceof 运行时错误)) {
        // 宿主标准库抛出的普通错误：包装成运行时错误（保留当前帧位置）
        const 当前帧 = 虚拟机实例.帧[虚拟机实例.帧.length - 1];
        const 行 = 当前帧 ? 当前帧.行表[当前帧.pc - 1] : 0;
        const 函数名 = 当前帧 ? 当前帧.函数名 : '';
        err = new 运行时错误(err && err.message ? err.message : String(err), 行, 函数名);
      }
      while (虚拟机实例.帧.length > 0) {
        const fr = 虚拟机实例.帧[虚拟机实例.帧.length - 1];
        if (fr.异常栈.length > 0) {
          const 项 = fr.异常栈.pop();
          栈.length = 项.栈深;
          fr.pc = 项.处理器;
          栈.push(err.message);
          return;
        }
        虚拟机实例.帧.pop();
        栈.length = fr.栈基;
      }
      throw err;
    }

    // 单步执行一条指令（不捕获异常；主循环与 调用函数值 共用同一份指令解释）
    const 单步 = () => {
      if (this.帧.length === 0) return;
      const fr = this.帧[this.帧.length - 1];
      if (fr.pc >= fr.代码.length) {
        // 函数末尾（正常不会发生，编译器会补 返回）
        this.帧.pop();
        栈.length = fr.栈基;
        栈.push(null);
        return;
      }
      const 指令 = fr.代码[fr.pc++];
      const op = 指令[0];
      const arg = 指令[1];
      this.已执行指令数++;
      switch (op) {
          case '载入常量': 栈.push(常量池[arg] === undefined ? null : 常量池[arg]); break;
          case '载入局部': 栈.push(fr.局部[arg] === undefined ? null : fr.局部[arg]); break;
          case '存局部': fr.局部[arg] = 弹(); break;
          case '载入全局': 栈.push(this.全局[arg] === undefined ? null : this.全局[arg]); break;
          case '存全局': this.全局[arg] = 弹(); break;
          case '弹出': 栈.pop(); break;

          case '加': {
            const b = 弹(), a = 弹();
            if (typeof a === 'number' && typeof b === 'number') 栈.push(a + b);
            else if (typeof a === 'string' || typeof b === 'string') 栈.push(文本化(a) + 文本化(b));
            else 抛('「+」两边要是数字或文本，拿到的是 ' + 文本化(a) + ' 和 ' + 文本化(b));
            break;
          }
          case '减': { const b = 要数字(弹(), '减法'); const a = 要数字(弹(), '减法'); 栈.push(a - b); break; }
          case '乘': { const b = 要数字(弹(), '乘法'); const a = 要数字(弹(), '乘法'); 栈.push(a * b); break; }
          case '除': {
            const b = 要数字(弹(), '除法'); const a = 要数字(弹(), '除法');
            if (b === 0) 抛('除数不能是 0');
            栈.push(a / b); break;
          }
          case '取余': {
            const b = 要数字(弹(), '取余'); const a = 要数字(弹(), '取余');
            if (b === 0) 抛('取余的除数不能是 0');
            栈.push(a % b); break;
          }
          case '幂': { const b = 要数字(弹(), '乘方'); const a = 要数字(弹(), '乘方'); 栈.push(Math.pow(a, b)); break; }
          case '负': { const a = 要数字(弹(), '负号'); 栈.push(-a); break; }
          case '非': 栈.push(!真值(弹())); break;

          case '相等': { const b = 弹(), a = 弹(); 栈.push(a === b); break; }
          case '不等': { const b = 弹(), a = 弹(); 栈.push(a !== b); break; }
          case '小于': { const b = 弹(), a = 弹(); 比较(a, b); 栈.push(a < b); break; }
          case '小于等于': { const b = 弹(), a = 弹(); 比较(a, b); 栈.push(a <= b); break; }
          case '大于': { const b = 弹(), a = 弹(); 比较(a, b); 栈.push(a > b); break; }
          case '大于等于': { const b = 弹(), a = 弹(); 比较(a, b); 栈.push(a >= b); break; }

          case '跳转': fr.pc = arg; break;
          case '假则跳': { const v = 弹(); if (!真值(v)) fr.pc = arg; break; }
          case '真则跳': { const v = 弹(); if (真值(v)) fr.pc = arg; break; }
          case '假保留跳': { const v = 栈[栈.length - 1]; if (!真值(v)) fr.pc = arg; else 栈.pop(); break; }
          case '真保留跳': { const v = 栈[栈.length - 1]; if (真值(v)) fr.pc = arg; else 栈.pop(); break; }

          case '建数组': {
            const n = arg;
            const 元 = 栈.splice(栈.length - n, n);
            栈.push(元);
            break;
          }
          case '建表': {
            const n = arg;
            const 项 = 栈.splice(栈.length - 2 * n, 2 * n);
            const o = Object.create(null);
            for (let i = 0; i < n; i++) o[文本化(项[2 * i])] = 项[2 * i + 1];
            栈.push(o);
            break;
          }
          case '取索引': {
            const 索 = 弹(), 对 = 弹();
            if (Array.isArray(对)) {
              const i = 要整数(索, '数组下标');
              if (i < 0 || i >= 对.length) 抛('数组下标越界：' + i + '（长度 ' + 对.length + '）');
              栈.push(对[i] === undefined ? null : 对[i]);
            } else if (typeof 对 === 'string') {
              const i = 要整数(索, '文本下标');
              const 字 = Array.from(对);
              if (i < 0 || i >= 字.length) 抛('文本下标越界：' + i + '（长度 ' + 字.length + '）');
              栈.push(字[i]);
            } else if (是表(对)) {
              const k = 文本化(索);
              栈.push(对[k] === undefined ? null : 对[k]);
            } else 抛('不能用 [] 取值：' + 文本化(对));
            break;
          }
          case '设索引': {
            const 值 = 弹(), 索 = 弹(), 对 = 弹();
            if (Array.isArray(对)) {
              const i = 要整数(索, '数组下标');
              if (i < 0 || i >= 对.length) 抛('数组下标越界：' + i + '（长度 ' + 对.length + '）');
              对[i] = 值;
            } else if (是表(对)) {
              对[文本化(索)] = 值;
            } else 抛('不能用 [] 赋值：' + 文本化(对));
            栈.push(值);
            break;
          }
          case '取成员': {
            const 对 = 弹();
            if (对 === null || 对 === undefined) 抛('对空值取成员「' + arg + '」');
            if (typeof 对 === 'object') {
              const v = 对[arg];
              栈.push(v === undefined ? null : v);
            } else if (typeof 对 === 'string' && arg === '长度') {
              栈.push(Array.from(对).length);
            } else 抛('不能取成员「' + arg + '」：' + 文本化(对));
            break;
          }
          case '设成员': {
            const 值 = 弹(), 对 = 弹();
            if (!是表(对)) 抛('不能给这个对象设置成员「' + arg + '」');
            对[arg] = 值;
            栈.push(值);
            break;
          }
          case '长度': {
            const v = 弹();
            if (Array.isArray(v)) 栈.push(v.length);
            else if (typeof v === 'string') 栈.push(Array.from(v).length);
            else if (v && v.__字节集__) 栈.push(v.长度);
            else if (是表(v)) 栈.push(Object.keys(v).length);
            else 抛('求长度需要数组、文本、表或字节集，拿到的是：' + 文本化(v));
            break;
          }
          case '迭代列表': {
            const v = 弹();
            if (Array.isArray(v)) 栈.push(v);
            else if (typeof v === 'string') 栈.push(Array.from(v));
            else if (v && v.__字节集__) 栈.push(Array.from(v.数据));
            else if (是表(v)) 栈.push(Object.keys(v));
            else 抛('遍历需要数组、文本、表或字节集，拿到的是：' + 文本化(v));
            break;
          }
          case '范围判断': {
            const 步 = 弹(), 止 = 弹(), 值 = 弹();
            要数字(值, '循环变量'); 要数字(止, '循环终点'); 要数字(步, '循环步长');
            栈.push(步 >= 0 ? 值 <= 止 : 值 >= 止);
            break;
          }
          case '压异常': {
            fr.异常栈.push({ 处理器: arg, 栈深: 栈.length });
            break;
          }
          case '弹异常': fr.异常栈.pop(); break;

          case '建函数': 栈.push({ __玲函数__: arg }); break;
          case '调用': {
            const n = arg;
            const 参数 = 栈.splice(栈.length - n, n);
            const 被调 = 弹();
            if (typeof 被调 === 'function') {
              let 返回;
              try { 返回 = 被调.apply(null, 参数); }
              catch (e) {
                if (e instanceof 运行时错误) throw e;
                抛(e && e.message ? e.message : String(e));
              }
              栈.push(返回 === undefined ? null : 返回);
            } else if (被调 && 被调.__玲函数__ !== undefined) {
              const 函数 = 函数表[被调.__玲函数__];
              if (!函数) 抛('无效的函数引用');
              if (参数.length !== 函数.参数数) 抛('函数「' + 函数.名 + '」需要 ' + 函数.参数数 + ' 个参数，但给了 ' + 参数.length + ' 个');
              if (this.帧.length >= this.最大调用深度) 抛('调用层数太深（超过 ' + this.最大调用深度 + ' 层），可能是递归没有出口');
              const 局部 = new Array(函数.局部数).fill(null);
              for (let i = 0; i < 函数.参数数; i++) 局部[i] = 参数[i] === undefined ? null : 参数[i];
              const 新帧 = {
                函数名: 函数.名, 参数数: 函数.参数数, 局部数: 函数.局部数, 代码: 函数.代码, 行表: 函数.行表 || [],
                局部, pc: 0, 栈基: 栈.length, 异常栈: []
              };
              this.帧.push(新帧);
            } else {
              抛('不能用 () 调用：' + 文本化(被调));
            }
            break;
          }
          case '返回': {
            const 值 = 弹();
            const 旧 = this.帧.pop();
            栈.length = 旧.栈基;
            if (this.帧.length === 0) return 值;
            栈.push(值);
            break;
          }
          case '结束程序':
            return null;
          default:
            抛('内部错误：不认识的指令「' + op + '」');
      }
    };
    this._单步 = 单步;

    // 主循环：一条一条执行，异常交给当前帧/上层帧的 尝试-捕获 处理
    while (this.帧.length > 0) {
      try {
        单步();
      } catch (err) {
        处理异常(err);
      }
    }
    return null;

    function 比较(a, b) {
      if (typeof a === 'number' && typeof b === 'number') return;
      if (typeof a === 'string' && typeof b === 'string') return;
      if (typeof a === 'boolean' && typeof b === 'boolean') return;
      抛('不能比较 ' + 文本化(a) + ' 和 ' + 文本化(b));
    }
  }
}

module.exports = { 虚拟机, 运行时错误, 真值, 文本化, 是表, 是数字 };
    },
    './src/标准库': function (module, exports, require, __dirname, __filename) {
'use strict';
/* 玲语言 · 标准库（独立版）：
   输出/读入/类型转换 + 数学·文本·数组·文件·字节集·内存·系统·网络 八个中文命名空间。
   全部由 JavaScript 写成宿主函数对象，虚拟机通过「调用」指令直接调用；不依赖任何第三方库。 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');
const { 文本化 } = require('./虚拟机');
const 界面语法 = require('./界面语法');

/* ---------------- 字节集 ---------------- */
function 建字节集(buf) {
  return { __字节集__: true, 数据: buf, 长度: buf.length };
}
function 是字节集(b) { return !!(b && b.__字节集__); }
function 要字节集(b, 说明) {
  if (!是字节集(b)) throw new Error(说明 + ' 需要字节集，拿到的却是：' + 文本化(b));
  return b;
}

/* ---------------- 数值/类型辅助 ---------------- */
function 转整数(v) {
  if (typeof v === 'number') { if (!isFinite(v)) throw new Error('无法把这个数转成整数'); return Math.trunc(v); }
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v === null) return 0;
  if (typeof v === 'string') {
    const s = v.trim();
    if (!/^[+-]?\d+$/.test(s)) throw new Error('无法把文本「' + v + '」转成整数');
    return parseInt(s, 10);
  }
  throw new Error('无法转成整数：' + 文本化(v));
}
function 转小数(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v === null) return 0;
  if (typeof v === 'string') {
    const s = v.trim();
    const n = Number(s);
    if (s === '' || !isFinite(n)) throw new Error('无法把文本「' + v + '」转成小数');
    return n;
  }
  throw new Error('无法转成小数：' + 文本化(v));
}
function 类型名(v) {
  if (v === null || v === undefined) return '空';
  if (typeof v === 'number') return Number.isInteger(v) ? '整数' : '小数';
  if (typeof v === 'string') return '文本';
  if (typeof v === 'boolean') return '布尔';
  if (typeof v === 'function') return '内置函数';
  if (Array.isArray(v)) return '数组';
  if (是字节集(v)) return '字节集';
  if (v && v.__玲函数__ !== undefined) return '函数';
  if (typeof v === 'object') return '表';
  return typeof v;
}
function 随机整数(小, 大) {
  let a = 转整数(小), b = 转整数(大);
  if (a > b) { const t = a; a = b; b = t; }
  return a + Math.floor(Math.random() * (b - a + 1));
}

/* ---------------- 文本（按码点处理，中文/emoji 不会切坏） ---------------- */
function 码点数组(s) { return Array.from(String(s)); }
function 文本查找(s, 子, 起) {
  const a = 码点数组(s), b = 码点数组(子);
  if (b.length === 0) return Math.max(0, Math.min(起 || 0, a.length));
  const 起0 = Math.max(0, 转整数(起 || 0));
  for (let i = 起0; i + b.length <= a.length; i++) {
    let 同 = true;
    for (let j = 0; j < b.length; j++) if (a[i + j] !== b[j]) { 同 = false; break; }
    if (同) return i;
  }
  return -1;
}

/* ---------------- 模拟线性内存（独立 VM 自己的 1MB 地址空间） ---------------- */
function 建内存() {
  const 总大小 = 1024 * 1024;          // 1MB 线性地址空间
  const 基址 = 4096;                    // 0 保留给“空指针”
  const 缓冲 = Buffer.alloc(总大小);
  let 空闲表 = [{ 地址: 基址, 大小: 总大小 - 基址 }]; // 空闲块（按地址升序）
  const 已用 = new Map();               // 地址 -> 大小
  const 对齐 = 8;

  function 检查(地址, 长度, 说明) {
    地址 = 转整数(地址);
    if (长度 === undefined) 长度 = 1;
    长度 = 转整数(长度);
    if (地址 < 基址 || 地址 + 长度 > 总大小 || 长度 < 0) {
      throw new Error('内存访问越界：' + 说明 + ' 地址 ' + 地址 + '，长度 ' + 长度 + '（合法范围 ' + 基址 + ' ~ ' + (总大小 - 1) + '）');
    }
    // 必须整段落在某一块用 内存.申请 拿到的内存里（防止越出自己那块写到别的地方）
    let 块止 = -1, 块起 = -1;
    for (const [起, 大小] of 已用.entries()) {
      if (地址 >= 起 && 地址 < 起 + 大小) { 块起 = 起; 块止 = 起 + 大小; break; }
    }
    if (块起 < 0 || 地址 + 长度 > 块止) {
      throw new Error('内存访问越界：' + 说明 + ' 地址 ' + 地址 + ' 长度 ' + 长度 + ' 超出了已申请的内存块（请先 内存.申请 足够大小）');
    }
  }
  function 找块(地址) {
    for (let i = 0; i < 空闲表.length; i++) if (空闲表[i].地址 === 地址) return i;
    return -1;
  }
  function 合并() {
    空闲表.sort((a, b) => a.地址 - b.地址);
    for (let i = 0; i + 1 < 空闲表.length;) {
      if (空闲表[i].地址 + 空闲表[i].大小 === 空闲表[i + 1].地址) {
        空闲表[i].大小 += 空闲表[i + 1].大小;
        空闲表.splice(i + 1, 1);
      } else i++;
    }
  }

  const 内存 = {
    总大小: 总大小,
    基址: 基址,
    申请: function (字节数) {
      const 原 = 转整数(字节数);
      if (原 <= 0) throw new Error('内存.申请 的字节数必须大于 0');
      const 需 = Math.ceil(原 / 对齐) * 对齐;
      for (let i = 0; i < 空闲表.length; i++) {
        const 块 = 空闲表[i];
        if (块.大小 < 需) continue;
        const 新址 = 块.地址;
        if (块.大小 === 需) 空闲表.splice(i, 1);
        else { 块.地址 += 需; 块.大小 -= 需; }
        已用.set(新址, 需);
        缓冲.fill(0, 新址, 新址 + 需);
        return 新址;
      }
      throw new Error('内存不足：申请 ' + 原 + ' 字节失败（已用 ' + 内存.已用() + ' 字节，总 ' + 总大小 + ' 字节）');
    },
    释放: function (地址) {
      地址 = 转整数(地址);
      if (!已用.has(地址)) throw new Error('内存.释放：地址 ' + 地址 + ' 不是用 内存.申请 得到的有效块');
      const 大小 = 已用.get(地址);
      已用.delete(地址);
      空闲表.push({ 地址, 大小 });
      合并();
      return null;
    },
    已用: function () {
      let 合 = 0;
      for (const v of 已用.values()) 合 += v;
      return 合;
    },
    读字节: function (地址) { 检查(地址, 1, '读字节'); return 缓冲[转整数(地址)]; },
    写字节: function (地址, 值) { 检查(地址, 1, '写字节'); 缓冲[转整数(地址)] = 转整数(值) & 255; return null; },
    读整数: function (地址) { 检查(地址, 4, '读整数'); return 缓冲.readInt32LE(转整数(地址)); },
    写整数: function (地址, 值) { 检查(地址, 4, '写整数'); 缓冲.writeInt32LE(转整数(值) | 0, 转整数(地址)); return null; },
    读浮点: function (地址) { 检查(地址, 8, '读浮点'); return 缓冲.readDoubleLE(转整数(地址)); },
    写浮点: function (地址, 值) { 检查(地址, 8, '写浮点'); 缓冲.writeDoubleLE(转小数(值), 转整数(地址)); return null; },
    写文本: function (地址, 文本) {
      const b = Buffer.from(String(文本), 'utf8');
      检查(地址, b.length + 1, '写文本');
      缓冲.write(String(文本), 转整数(地址), b.length, 'utf8');
      缓冲[转整数(地址) + b.length] = 0; // 末尾补 \0 方便当 C 字符串
      return b.length;
    },
    读文本: function (地址, 字节数) {
      检查(地址, 字节数, '读文本');
      let 到 = 转整数(地址) + 转整数(字节数);
      let 止 = 到;
      if (缓冲[止 - 1] === 0) 止--;
      return 缓冲.toString('utf8', 转整数(地址), 止);
    },
    拷贝: function (目的地址, 源地址, 长度) {
      检查(目的地址, 长度, '拷贝(目的)'); 检查(源地址, 长度, '拷贝(源)');
      缓冲.copy(缓冲, 转整数(目的地址), 转整数(源地址), 转整数(源地址) + 转整数(长度));
      return null;
    },
    填: function (地址, 值, 长度) {
      检查(地址, 长度, '填');
      缓冲.fill(转整数(值) & 255, 转整数(地址), 转整数(地址) + 转整数(长度));
      return null;
    }
  };
  return 内存;
}

/* ---------------- 主入口：创建标准库 ---------------- */
function 创建标准库(io) {
  io = io || {};
  const 写 = io.写 || function (s) { process.stdout.write(s); };
  const 读行 = io.读行 || function () { return null; };
  let 程序参数 = [];

  const 输出 = function () {
    const 段 = [];
    for (let i = 0; i < arguments.length; i++) 段.push(typeof arguments[i] === 'string' ? arguments[i] : 文本化(arguments[i]));
    写(段.join(' ') + '\n');
    return null;
  };
  const 读入 = function (提示) {
    if (提示 !== undefined && 提示 !== null) 写(文本化(提示));
    const s = 读行();
    return s === null || s === undefined ? '' : String(s);
  };
  const 出错 = function (信息) { throw new Error(信息 === undefined ? '程序出错' : 文本化(信息)); };
  const 断言 = function (条件, 信息) {
    const { 真值 } = require('./虚拟机');
    if (!真值(条件)) throw new Error('断言失败' + (信息 !== undefined ? '：' + 文本化(信息) : ''));
    return null;
  };

  const 数学 = {
    圆周率: function () { return Math.PI; },
    自然常数: function () { return Math.E; },
    绝对值: function (x) { return Math.abs(Number(x)); },
    平方根: function (x) { const n = Number(x); if (n < 0) throw new Error('负数不能开平方'); return Math.sqrt(n); },
    幂: function (x, y) { return Math.pow(Number(x), Number(y)); },
    取整: function (x) { return Math.floor(Number(x)); },
    向上取整: function (x) { return Math.ceil(Number(x)); },
    四舍五入: function (x, 位) {
      const n = Number(x);
      if (位 === undefined) return Math.round(n);
      const k = Math.pow(10, 转整数(位));
      return Math.round(n * k) / k;
    },
    最大值: function () { let m = Number(arguments[0]); for (let i = 1; i < arguments.length; i++) m = Math.max(m, Number(arguments[i])); return m; },
    最小值: function () { let m = Number(arguments[0]); for (let i = 1; i < arguments.length; i++) m = Math.min(m, Number(arguments[i])); return m; },
    随机数: function () { return Math.random(); },
    随机整数: function (a, b) { return 随机整数(a, b); },
    正弦: function (x) { return Math.sin(Number(x)); },
    余弦: function (x) { return Math.cos(Number(x)); },
    正切: function (x) { return Math.tan(Number(x)); },
    取符号: function (x) { const n = Number(x); return n > 0 ? 1 : n < 0 ? -1 : 0; }
  };

  const 文本 = {
    长度: function (s) { return 码点数组(s).length; },
    取字符: function (s, i) {
      const a = 码点数组(s); const k = 转整数(i);
      if (k < 0 || k >= a.length) throw new Error('文本下标越界：' + k + '（长度 ' + a.length + '）');
      return a[k];
    },
    子串: function (s, 起, 长) {
      const a = 码点数组(s);
      let k = 转整数(起 || 0);
      if (k < 0) k = 0;
      let e = 长 === undefined || 长 === null ? a.length : k + 转整数(长);
      if (e > a.length) e = a.length;
      if (e < k) e = k;
      return a.slice(k, e).join('');
    },
    分割: function (s, 分隔) {
      s = String(s);
      if (分隔 === '' || 分隔 === undefined || 分隔 === null) return 码点数组(s);
      return s.split(String(分隔));
    },
    连接: function (数组, 分隔) {
      if (!Array.isArray(数组)) throw new Error('文本.连接 的第一个参数要是数组');
      return 数组.map(文本化).join(分隔 === undefined || 分隔 === null ? '' : String(分隔));
    },
    查找: function (s, 子, 起) { return 文本查找(String(s), String(子), 起); },
    包含: function (s, 子) { return 文本查找(String(s), String(子), 0) >= 0; },
    替换: function (s, 旧, 新) {
      旧 = String(旧);
      if (旧 === '') return String(s);
      return String(s).split(旧).join(String(新));
    },
    去空白: function (s) { return String(s).trim(); },
    转大写: function (s) { return String(s).toUpperCase(); },
    转小写: function (s) { return String(s).toLowerCase(); },
    开头是: function (s, 前) { return String(s).startsWith(String(前)); },
    结尾是: function (s, 后) { return String(s).endsWith(String(后)); },
    重复: function (s, 次) { const n = 转整数(次); if (n < 0) throw new Error('重复次数不能是负数'); return String(s).repeat(n); },
    反转: function (s) { return 码点数组(s).reverse().join(''); },
    字符: function (码点) { return String.fromCodePoint(转整数(码点)); },
    码点: function (s) { const a = 码点数组(s); if (!a.length) throw new Error('空文本没有码点'); return a[0].codePointAt(0); },
    格式化: function (模板) {
      let i = 1; const 参 = arguments;
      return String(模板).replace(/\{\}/g, function () {
        if (i < 参.length) return 文本化(参[i++]);
        return '{}';
      });
    }
  };

  const 数组 = {
    长度: function (a) { if (!Array.isArray(a)) throw new Error('数组.长度 需要数组'); return a.length; },
    添加: function (a, v) { if (!Array.isArray(a)) throw new Error('数组.添加 需要数组'); a.push(v); return a.length; },
    插入: function (a, i, v) { if (!Array.isArray(a)) throw new Error('数组.插入 需要数组'); const k = 转整数(i); if (k < 0 || k > a.length) throw new Error('数组.插入 下标越界：' + k); a.splice(k, 0, v); return a.length; },
    删除: function (a, i) { if (!Array.isArray(a)) throw new Error('数组.删除 需要数组'); const k = 转整数(i); if (k < 0 || k >= a.length) throw new Error('数组.删除 下标越界：' + k); return a.splice(k, 1)[0]; },
    包含: function (a, v) { if (!Array.isArray(a)) throw new Error('数组.包含 需要数组'); return a.indexOf(v) >= 0; },
    查找: function (a, v) { if (!Array.isArray(a)) throw new Error('数组.查找 需要数组'); return a.indexOf(v); },
    切片: function (a, 起, 长) {
      if (!Array.isArray(a)) throw new Error('数组.切片 需要数组');
      let k = 转整数(起 || 0); if (k < 0) k = 0;
      let e = 长 === undefined || 长 === null ? a.length : k + 转整数(长);
      if (e > a.length) e = a.length; if (e < k) e = k;
      return a.slice(k, e);
    },
    连接: function (a, 分隔) {
      if (!Array.isArray(a)) throw new Error('数组.连接 需要数组');
      return a.map(文本化).join(分隔 === undefined || 分隔 === null ? '' : String(分隔));
    },
    反转: function (a) { if (!Array.isArray(a)) throw new Error('数组.反转 需要数组'); a.reverse(); return a; },
    复制: function (a) { if (!Array.isArray(a)) throw new Error('数组.复制 需要数组'); return a.slice(); },
    清空: function (a) { if (!Array.isArray(a)) throw new Error('数组.清空 需要数组'); a.length = 0; return null; },
    排序: function (a) {
      if (!Array.isArray(a)) throw new Error('数组.排序 需要数组');
      a.sort(function (x, y) {
        if (typeof x === 'number' && typeof y === 'number') return x - y;
        const sx = 文本化(x), sy = 文本化(y);
        return sx < sy ? -1 : sx > sy ? 1 : 0;
      });
      return a;
    }
  };

  const 文件 = {
    读文本: function (路径) { return fs.readFileSync(String(路径), 'utf8').replace(/^\uFEFF/, ''); },
    写文本: function (路径, 内容) { fs.writeFileSync(String(路径), String(内容), 'utf8'); return null; },
    追加文本: function (路径, 内容) { fs.appendFileSync(String(路径), String(内容), 'utf8'); return null; },
    存在: function (路径) { return fs.existsSync(String(路径)); },
    删除: function (路径) {
      const p = String(路径);
      try { fs.rmSync(p, { recursive: false, force: false }); }
      catch (e) { if (e && (e.code === 'EPERM' || e.code === 'EISDIR')) fs.rmdirSync(p); else throw e; }
      return null;
    },
    改名: function (旧路径, 新路径) { fs.renameSync(String(旧路径), String(新路径)); return null; },
    复制: function (源, 目标) { fs.copyFileSync(String(源), String(目标)); return null; },
    列目录: function (目录) { return fs.readdirSync(String(目录 || '.')); },
    取大小: function (路径) { return fs.statSync(String(路径)).size; },
    是目录: function (路径) { return fs.statSync(String(路径)).isDirectory(); },
    创建目录: function (路径) { fs.mkdirSync(String(路径), { recursive: true }); return null; },
    读字节: function (路径) { return 建字节集(fs.readFileSync(String(路径))); },
    写字节: function (路径, 字节) {
      const b = 要字节集(字节, '文件.写字节');
      fs.writeFileSync(String(路径), b.数据);
      return null;
    },
    路径拼接: function () {
      const 段 = [];
      for (let i = 0; i < arguments.length; i++) 段.push(String(arguments[i]));
      return path.join.apply(path, 段);
    },
    取文件名: function (路径) { return path.basename(String(路径)); },
    取目录: function (路径) { return path.dirname(String(路径)); }
  };

  const 字节集 = {
    从文本: function (s) { return 建字节集(Buffer.from(String(s), 'utf8')); },
    转文本: function (b) { b = 要字节集(b, '字节集.转文本'); return b.数据.toString('utf8'); },
    长度: function (b) { b = 要字节集(b, '字节集.长度'); return b.长度; },
    取: function (b, i) {
      b = 要字节集(b, '字节集.取'); const k = 转整数(i);
      if (k < 0 || k >= b.长度) throw new Error('字节集下标越界：' + k + '（长度 ' + b.长度 + '）');
      return b.数据[k];
    },
    设: function (b, i, v) {
      b = 要字节集(b, '字节集.设'); const k = 转整数(i);
      if (k < 0 || k >= b.长度) throw new Error('字节集下标越界：' + k + '（长度 ' + b.长度 + '）');
      b.数据[k] = 转整数(v) & 255;
      return null;
    },
    十六进制: function (b) { b = 要字节集(b, '字节集.十六进制'); return b.数据.toString('hex'); },
    从十六进制: function (s) {
      const 文 = String(s).trim();
      if (文.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(文)) throw new Error('字节集.从十六进制：不是合法的十六进制文本');
      return 建字节集(Buffer.from(文, 'hex'));
    },
    切片: function (b, 起, 长) {
      b = 要字节集(b, '字节集.切片');
      let k = 转整数(起 || 0); if (k < 0) k = 0;
      let e = 长 === undefined || 长 === null ? b.长度 : k + 转整数(长);
      if (e > b.长度) e = b.长度; if (e < k) e = k;
      return 建字节集(Buffer.from(b.数据.subarray(k, e)));
    },
    合并: function (a, b) {
      a = 要字节集(a, '字节集.合并'); b = 要字节集(b, '字节集.合并');
      return 建字节集(Buffer.concat([a.数据, b.数据]));
    }
  };

  const 内存 = 建内存();

  const 系统 = {
    运行命令: function (命令, 参数) {
      let r;
      if (Array.isArray(参数)) {
        r = spawnSync(String(命令), 参数.map(String), { shell: false, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 60000 });
      } else {
        r = spawnSync(String(命令), [], { shell: true, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 60000 });
      }
      if (r.error) throw new Error('运行命令失败：' + r.error.message);
      return { 状态: r.status === null ? -1 : r.status, 输出: r.stdout || '', 错误: r.stderr || '' };
    },
    环境变量: function (名) { const v = process.env[String(名)]; return v === undefined ? null : v; },
    设环境变量: function (名, 值) { process.env[String(名)] = String(值); return null; },
    参数: function () { return 程序参数.slice(); },
    当前目录: function () { return process.cwd(); },
    切换目录: function (路径) { process.chdir(String(路径)); return null; },
    平台: function () { return process.platform; },
    主机名: function () { return os.hostname(); },
    进程号: function () { return process.pid; },
    时间: function () { return Date.now(); },
    睡眠: function (毫秒) {
      const ms = Math.max(0, 转整数(毫秒));
      if (ms > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
      return null;
    },
    格式化时间: function (时间戳, 格式) {
      let d = (时间戳 === undefined || 时间戳 === null) ? new Date() : new Date(Number(时间戳));
      const 格式串 = 格式 === undefined || 格式 === null ? 'YYYY-MM-DD HH:mm:ss' : String(格式);
      const 补 = function (n) { return n < 10 ? '0' + n : String(n); };
      return 格式串
        .replace(/YYYY/g, String(d.getFullYear()))
        .replace(/MM/g, 补(d.getMonth() + 1))
        .replace(/DD/g, 补(d.getDate()))
        .replace(/HH/g, 补(d.getHours()))
        .replace(/mm/g, 补(d.getMinutes()))
        .replace(/ss/g, 补(d.getSeconds()))
        .replace(/SSS/g, String(d.getMilliseconds()).padStart(3, '0'));
    },
    退出: function (码) { process.exit(码 === undefined ? 0 : 转整数(码)); }
  };

  const 网络 = {
    请求: function (方法, 地址, 内容, 头, 超时) {
      const 请求参数 = {
        方法: String(方法 || 'GET').toUpperCase(),
        地址: String(地址),
        内容: 内容 === undefined || 内容 === null ? '' : String(内容),
        头: (头 && typeof 头 === 'object') ? 头 : {},
        超时: 超时 === undefined || 超时 === null ? 15000 : 转整数(超时)
      };
      const 助手 = path.join(__dirname, '网络助手.js');
      const r = spawnSync(process.execPath, [助手], {
        input: JSON.stringify(请求参数), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 请求参数.超时 + 10000
      });
      if (r.error) return { 成功: false, 状态: 0, 内容: '', 头: {}, 错误: '网络子进程失败：' + r.error.message };
      let 结果;
      try { 结果 = JSON.parse(r.stdout || '{}'); }
      catch (e) { return { 成功: false, 状态: 0, 内容: '', 头: {}, 错误: '网络助手返回异常：' + String(r.stdout || '').slice(0, 200) }; }
      if (结果.成功) return { 成功: true, 状态: 结果.状态, 内容: 结果.内容 == null ? '' : 结果.内容, 头: 结果.头 || {}, 错误: '' };
      return { 成功: false, 状态: 0, 内容: '', 头: {}, 错误: 结果.错误 || '网络请求失败' };
    },
    取网页: function (地址) {
      const r = 网络.请求('GET', 地址);
      if (!r.成功) throw new Error('网络.取网页 失败：' + r.错误);
      if (r.状态 >= 400) throw new Error('网络.取网页 失败：HTTP ' + r.状态);
      return r.内容;
    }
  };

  /* ---------------- 界面（#lnye 引号块声明式界面） ---------------- */
  const 界面列表 = [];
  let 虚拟机引用 = null;
  function 绑定虚拟机(vm) { 虚拟机引用 = vm; }

  const 注册界面 = function (描述) {
    if (!描述 || typeof 描述 !== 'object') throw new Error('注册界面 需要一个界面描述表（由 #lnye 块生成）');
    界面列表.push(描述);
    return 描述;
  };

  // 事件名归一化：单击/点按/按下/点一下 都算「点击」
  function 事件归一(名) {
    const s = String(名 || '');
    if (['单击', '点按', '按下', '点一下', '点中'].indexOf(s) >= 0) return '点击';
    return s;
  }
  function 取当前界面(描述) {
    if (描述 && typeof 描述 === 'object') return 描述;
    return 界面列表.length ? 界面列表[界面列表.length - 1] : null;
  }

  const 界面 = {
    列表: function () { return 界面列表.slice(); },
    当前: function () { return 界面列表.length ? 界面列表[界面列表.length - 1] : null; },
    数量: function () { return 界面列表.length; },
    导出JSON: function (描述) {
      const d = 取当前界面(描述);
      if (!d) throw new Error('界面.导出JSON：还没有注册任何界面（先写一个 #lnye 块）');
      return 界面语法.导出JSON(d);
    },
    生成HTML: function (描述) {
      const d = 取当前界面(描述);
      if (!d) throw new Error('界面.生成HTML：还没有注册任何界面（先写一个 #lnye 块）');
      return 界面语法.生成HTML(d);
    },
    事件列表: function (描述) {
      const d = 取当前界面(描述);
      if (!d) return [];
      return Array.isArray(d.事件) ? d.事件.slice() : [];
    },
    查找: function (描述, 名) {
      const d = 取当前界面(描述);
      if (!d) return null;
      return 界面语法.查找块(d.根 || [], String(名));
    },
    触发: function (描述, 元素名, 事件名) {
      // 兼容省略描述：界面.触发("盒子2", "点击")
      let d = 描述, 元素 = 元素名, 事件 = 事件名;
      if (typeof 描述 === 'string') { 元素 = 描述; 事件 = 元素名; d = null; }
      d = 取当前界面(d);
      if (!d) throw new Error('界面.触发：还没有注册任何界面');
      const 目标事件 = 事件归一(事件);
      let 命中 = null;
      for (const e of (d.事件 || [])) {
        if (e.元素 === String(元素) && 事件归一(e.事件) === 目标事件) { 命中 = e; break; }
      }
      if (!命中) throw new Error('界面.触发：界面里没有「' + 元素 + '」的「' + 事件 + '」事件绑定');
      if (命中.占位 || 命中.调用 === null || 命中.调用 === undefined) {
        throw new Error('界面.触发：「' + 元素 + '」的「' + 事件 + '」事件还是 ****** 占位，没有绑定处理函数');
      }
      if (!虚拟机引用 || typeof 虚拟机引用.调用函数值 !== 'function') {
        throw new Error('界面.触发：虚拟机未就绪，无法调用事件处理函数');
      }
      // 事件函数标准签名：(元素名, 事件名, 界面表)；VM 会按形参数宽松适配（0~3 参均可）
      return 虚拟机引用.调用函数值(命中.调用, [String(元素), 目标事件, d]);
    }
  };

  const 全局对象 = {
    输出, 读入, 长度: 函数长度, 类型: 类型名, 转整数, 转小数, 转文本: 文本化, 布尔: function (v) { const { 真值 } = require('./虚拟机'); return 真值(v); },
    出错, 断言,
    数学, 文本, 数组, 文件, 字节集, 内存, 系统, 网络,
    注册界面, 界面
  };
  function 函数长度(v) {
    if (typeof v === 'string') return 码点数组(v).length;
    if (Array.isArray(v)) return v.length;
    if (是字节集(v)) return v.长度;
    if (v && typeof v === 'object') return Object.keys(v).length;
    throw new Error('长度 需要 文本/数组/表/字节集，拿到的是：' + 文本化(v));
  }

  return {
    名称: Object.keys(全局对象),
    全局对象,
    设置参数: function (arr) { 程序参数 = Array.isArray(arr) ? arr.slice() : []; },
    绑定虚拟机
  };
}

module.exports = { 创建标准库, 建字节集, 是字节集 };
    },
  };

  /* ===================== 二、虚拟文件系统 + Node 垫片 ===================== */
  const 编码器 = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  const 解码器 = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
  function 编码(文) { if (编码器) return 编码器.encode(文); return 文; }
  function 解码(字节) { if (typeof 字节 === 'string') return 字节; if (解码器) return 解码器.decode(字节); return String(字节); }

  /* ===================== 二·补：浏览器 Buffer 垫片 =====================
     标准库的 内存 / 字节集 用到了 Node 的 Buffer（alloc / from(utf8|hex) / concat / readInt32LE /
     writeInt32LE / readDoubleLE / writeDoubleLE / write / toString(utf8|hex)）。浏览器没有 Buffer，
     这里用 Uint8Array 子类补齐所需方法（Node 环境下 Buffer 已存在，不覆盖）。 */
  if (typeof global.Buffer === 'undefined') {
    class LnyeBuffer extends Uint8Array {
      readInt32LE(off) {
        off = off || 0;
        return (this[off] | (this[off + 1] << 8) | (this[off + 2] << 16) | (this[off + 3] << 24));
      }
      writeInt32LE(v, off) {
        off = off || 0; v = v | 0;
        this[off] = v & 255; this[off + 1] = (v >> 8) & 255; this[off + 2] = (v >> 16) & 255; this[off + 3] = (v >>> 24) & 255;
        return off + 4;
      }
      readDoubleLE(off) {
        off = off || 0;
        const dv = new DataView(this.buffer, this.byteOffset + off, 8);
        return dv.getFloat64(0, true);
      }
      writeDoubleLE(v, off) {
        off = off || 0;
        const dv = new DataView(this.buffer, this.byteOffset + off, 8);
        dv.setFloat64(0, Number(v), true);
        return off + 8;
      }
      copy(目标, 目标起, 源起, 源止) {
        目标起 = 目标起 || 0; 源起 = 源起 || 0;
        源止 = 源止 === undefined ? this.length : 源止;
        const 片段 = this.slice(源起, 源止);          // 先复制一份，支持自己拷给自己（重叠区间也安全）
        if (目标 && typeof 目标.set === 'function') 目标.set(片段, 目标起);
        return 片段.length;
      }
      write(文本, 偏移, 长度, 编码名) {
        if (typeof 偏移 === 'string') { 编码名 = 偏移; 偏移 = 0; 长度 = this.length; }
        偏移 = 偏移 || 0;
        const 字节 = 编码器 ? 编码器.encode(String(文本)) : (function () { const a = []; const s = String(文本); for (let i = 0; i < s.length; i++) a.push(s.charCodeAt(i) & 255); return a; })();
        let n = 长度 === undefined ? 字节.length : Math.min(长度, 字节.length);
        n = Math.max(0, Math.min(n, this.length - 偏移));
        for (let i = 0; i < n; i++) this[偏移 + i] = 字节[i];
        return n;
      }
      toString(编码名, 起, 止) {
        const s = 起 === undefined ? 0 : 起;
        const e = 止 === undefined ? this.length : 止;
        const 片段 = this.subarray(s, e);
        if (编码名 === 'hex') {
          let out = '';
          for (let i = 0; i < 片段.length; i++) out += (片段[i] < 16 ? '0' : '') + 片段[i].toString(16);
          return out;
        }
        if (解码器) return 解码器.decode(片段);
        let out = '';
        for (let i = 0; i < 片段.length; i++) out += String.fromCharCode(片段[i]);
        return out;
      }
    }
    const Buffer垫片 = {
      alloc: function (n) { return new LnyeBuffer(n || 0); },
      from: function (值, 编码名) {
        if (typeof 值 === 'string') {
          if (编码名 === 'hex') {
            const 长 = Math.floor(值.length / 2);
            const b = new LnyeBuffer(长);
            for (let i = 0; i < 长; i++) b[i] = parseInt(值.substr(i * 2, 2), 16) || 0;
            return b;
          }
          const 字节 = 编码器 ? 编码器.encode(值) : null;
          if (字节) { const b = new LnyeBuffer(字节.length); b.set(字节); return b; }
          const b = new LnyeBuffer(值.length);
          for (let i = 0; i < 值.length; i++) b[i] = 值.charCodeAt(i) & 255;
          return b;
        }
        if (值 instanceof ArrayBuffer) return new LnyeBuffer(值);
        const 源 = 值 && 值.buffer instanceof ArrayBuffer ? new Uint8Array(值.buffer, 值.byteOffset || 0, 值.length) : (值 || []);
        const b = new LnyeBuffer(源.length);
        b.set(源);
        return b;
      },
      concat: function (列表) {
        let 总 = 0;
        for (const x of 列表) 总 += x.length;
        const b = new LnyeBuffer(总);
        let o = 0;
        for (const x of 列表) { b.set(x, o); o += x.length; }
        return b;
      },
      isBuffer: function (x) { return x instanceof LnyeBuffer; },
      byteLength: function (s) { return 编码器 ? 编码器.encode(String(s)).length : String(s).length; }
    };
    global.Buffer = Buffer垫片;
  }

  const 虚拟文件 = new Map();
  const 虚拟目录 = new Set(['']);
  let 变更记录 = [];
  let 输出回调 = null;
  let 文件通知 = null;

  function 父目录(p) { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); }
  function 基名(p) { const i = p.lastIndexOf('/'); return i < 0 ? p : p.slice(i + 1); }
  function 规范路径(p) {
    p = String(p == null ? '' : p).replace(/\\/g, '/');
    const 段 = [];
    for (const s of p.split('/')) {
      if (!s || s === '.') continue;
      if (s === '..') { 段.pop(); continue; }
      段.push(s);
    }
    return 段.join('/');
  }
  function 确保目录(dir) {
    if (!dir) return;
    虚拟目录.add(dir);
    确保目录(父目录(dir));
  }
  function 建错误(信息, 码) { const e = new Error(信息); e.code = 码 || ''; return e; }

  function 重置虚拟文件(文件表) {
    虚拟文件.clear();
    虚拟目录.clear();
    虚拟目录.add('');
    变更记录 = [];
    if (文件表 && typeof 文件表 === 'object') {
      for (const 路径 of Object.keys(文件表)) {
        写入内部(规范路径(路径), String(文件表[路径]), false);
      }
    }
  }
  function 写入内部(k, v, 记录) {
    虚拟文件.set(k, v);
    确保目录(父目录(k));
    if (记录) {
      变更记录.push({ 路径: k, 内容: v });
      if (文件通知) { try { 文件通知(k, v); } catch (e) { /* ignore */ } }
    }
  }
  function 当前文件表() {
    const o = {};
    for (const [k, v] of 虚拟文件.entries()) o[k] = v;
    return o;
  }

  const fs垫片 = {
    existsSync: function (p) { const k = 规范路径(p); return 虚拟文件.has(k) || 虚拟目录.has(k); },
    readFileSync: function (p, 编码名) {
      const k = 规范路径(p);
      if (!虚拟文件.has(k)) throw 建错误("ENOENT: no such file or directory, open '" + k + "'", 'ENOENT');
      const v = 虚拟文件.get(k);
      if (编码名) return typeof v === 'string' ? v : 解码(v);
      return typeof v === 'string' ? 编码(v) : v;
    },
    writeFileSync: function (p, 数据) {
      const k = 规范路径(p);
      const v = (数据 instanceof Uint8Array) ? 解码(数据) : String(数据);
      写入内部(k, v, true);
    },
    appendFileSync: function (p, 数据) {
      const k = 规范路径(p);
      const 旧 = 虚拟文件.get(k) || '';
      写入内部(k, 旧 + (数据 instanceof Uint8Array ? 解码(数据) : String(数据)), true);
    },
    mkdirSync: function (p) { 确保目录(规范路径(p)); },
    rmdirSync: function (p) {
      const k = 规范路径(p);
      if (!虚拟目录.has(k)) throw 建错误("ENOENT: no such directory, rmdir '" + k + "'", 'ENOENT');
      虚拟目录.delete(k);
    },
    rmSync: function (p, 选项) {
      const k = 规范路径(p);
      const 递归 = 选项 && 选项.recursive;
      if (虚拟文件.has(k)) { if (递归) { /* 逐出子项 */ } 虚拟文件.delete(k); return; }
      if (虚拟目录.has(k)) {
        if (!递归) throw 建错误('EISDIR: illegal operation on a directory, rm', 'EISDIR');
        for (const f of Array.from(虚拟文件.keys())) if (f === k || f.indexOf(k + '/') === 0) 虚拟文件.delete(f);
        for (const d of Array.from(虚拟目录.keys())) if (d === k || d.indexOf(k + '/') === 0) 虚拟目录.delete(d);
        return;
      }
      if (选项 && 选项.force) return;
      throw 建错误("ENOENT: no such file or directory, rm '" + k + "'", 'ENOENT');
    },
    renameSync: function (旧p, 新p) {
      const 旧k = 规范路径(旧p), 新k = 规范路径(新p);
      if (虚拟文件.has(旧k)) { const v = 虚拟文件.get(旧k); 虚拟文件.delete(旧k); 写入内部(新k, v, true); return; }
      throw 建错误("ENOENT: no such file or directory, rename '" + 旧k + "'", 'ENOENT');
    },
    copyFileSync: function (源p, 目标p) {
      const 源k = 规范路径(源p), 目标k = 规范路径(目标p);
      if (!虚拟文件.has(源k)) throw 建错误("ENOENT: no such file or directory, copyfile '" + 源k + "'", 'ENOENT');
      写入内部(目标k, 虚拟文件.get(源k), true);
    },
    readdirSync: function (目录p) {
      const k = 规范路径(目录p);
      const 前缀 = k ? k + '/' : '';
      const 名集 = new Set();
      for (const f of 虚拟文件.keys()) {
        if (f.indexOf(前缀) === 0) {
          const 余 = f.slice(前缀.length);
          if (余) 名集.add(余.split('/')[0]);
        }
      }
      for (const d of 虚拟目录.keys()) {
        if (!d || d === k) continue;
        if (d.indexOf(前缀) === 0) {
          const 余 = d.slice(前缀.length);
          if (余 && 余.indexOf('/') < 0) 名集.add(余);
        }
      }
      return Array.from(名集);
    },
    statSync: function (p) {
      const k = 规范路径(p);
      if (虚拟文件.has(k)) {
        const v = 虚拟文件.get(k);
        return { size: typeof v === 'string' ? 编码(v).length : v.length, isDirectory: function () { return false; }, isFile: function () { return true; }, isSymbolicLink: function () { return false; } };
      }
      if (虚拟目录.has(k)) return { size: 0, isDirectory: function () { return true; }, isFile: function () { return false; }, isSymbolicLink: function () { return false; } };
      throw 建错误("ENOENT: no such file or directory, stat '" + k + "'", 'ENOENT');
    }
  };

  const path垫片 = {
    join: function () { return 规范路径(Array.prototype.slice.call(arguments).join('/')); },
    resolve: function () { return 规范路径(Array.prototype.slice.call(arguments).join('/')); },
    basename: function (p) { return 基名(规范路径(p)); },
    dirname: function (p) { const k = 规范路径(p); const f = 父目录(k); return f === '' ? '.' : f; },
    extname: function (p) { const b = 基名(规范路径(p)); const i = b.lastIndexOf('.'); return i > 0 ? b.slice(i) : ''; },
    sep: '/'
  };

  const os垫片 = {
    hostname: function () { return '玲语言网页版'; },
    platform: function () { return 'browser'; },
    tmpdir: function () { return '/tmp'; },
    cpus: function () { return []; },
    totalmem: function () { return 0; },
    freemem: function () { return 0; }
  };

  const childProcess垫片 = {
    spawnSync: function () {
      const e = 建错误('浏览器环境不支持 系统.执行命令（原生能力请用三端原生核心）', 'ENOTSUP');
      return { error: e, status: null, stdout: '', stderr: '', output: [] };
    }
  };

  const 进程垫片 = {
    argv: ['玲语言', '程序.ly'],
    env: {},
    platform: 'browser',
    pid: 1,
    versions: {},
    cwd: function () { return '工作区'; },
    chdir: function () { return undefined; },
    stdout: { write: function (s) { if (输出回调) 输出回调(String(s)); } },
    stderr: { write: function (s) { if (输出回调) 输出回调(String(s)); } },
    exit: function (码) { const e = 建错误('程序主动退出（退出码 ' + (码 === undefined ? 0 : 码) + '）', 'EXIT'); e.__退出码 = 码 === undefined ? 0 : 码; throw e; },
    on: function () { return this; },
    nextTick: function (fn) { return Promise.resolve().then(fn); }
  };
  /* 标准库源码里直接用了 Node 全局 process（process.cwd() / process.env / process.platform …），
     浏览器 / Worker 环境没有这个全局，这里挂上垫片（Node 环境已有，不覆盖）。 */
  if (typeof global.process === 'undefined') global.process = 进程垫片;

  const 垫片 = {
    fs: fs垫片,
    path: path垫片,
    os: os垫片,
    child_process: childProcess垫片,
    process: 进程垫片
  };

  /* ===================== 三、CommonJS 加载器 ===================== */
  const 模块缓存 = {};
  function 加载(键) {
    if (模块缓存[键]) return 模块缓存[键].exports;
    const 工厂 = 模块工厂[键];
    if (!工厂) throw new Error('找不到模块：' + 键);
    const module = { exports: {} };
    模块缓存[键] = module;
    工厂(module, module.exports, 模块require, '/src', '/src/' + 键 + '.js');
    return module.exports;
  }
  function 模块require(id) {
    if (垫片[id]) return 垫片[id];
    if (id === 'process') return 进程垫片;
    let 键 = id;
    if (键.indexOf('.') === 0) 键 = './src/' + 键.replace(/^\.\//, '').replace(/\.js$/, '');
    if (键.indexOf('./src/') === 0) 键 = 键.replace(/\.js$/, '');
    return 加载(键);
  }

  /* ===================== 四、加载语言各个模块 ===================== */
  const 界面语法 = 加载('./src/界面语法');
  const 词法模块 = 加载('./src/词法分析');
  const 语法模块 = 加载('./src/语法分析');
  const 编译模块 = 加载('./src/字节码编译器');
  const 虚拟机模块 = 加载('./src/虚拟机');
  const 标准库模块 = 加载('./src/标准库');

  const 词法分析 = 词法模块.词法分析;
  const 语法分析 = 语法模块.语法分析;
  const 编译字节码 = 编译模块.编译;
  const 虚拟机 = 虚拟机模块.虚拟机;
  const 运行时错误 = 虚拟机模块.运行时错误;
  const 创建标准库 = 标准库模块.创建标准库;

  const 版本号 = '1.1.0';

  /* ===================== 五、对外 API ===================== */

  /** 编译源码 → 字节码（出错会抛 词法错误/语法错误/编译错误，带 .行/.name） */
  function 编译源码(源, 文件名) {
    const 标准库 = 创建标准库({});
    const 令牌 = 词法分析(String(源));
    const ast = 语法分析(令牌);
    return 编译字节码(ast, 标准库.名称, 文件名 || '程序.ly');
  }

  /** 运行源码（同步）。选项：{ 文件名, 文件表, 写(增量文本), 读行, 参数 } */
  function 运行源码(源, 选项) {
    选项 = 选项 || {};
    const 写 = typeof 选项.写 === 'function' ? 选项.写 : function () {};
    const 原输出 = 输出回调;
    输出回调 = 写;
    重置虚拟文件(选项.文件表 || {});
    try {
      const 标准库 = 创建标准库({ 写: 写, 读行: typeof 选项.读行 === 'function' ? 选项.读行 : function () { return ''; } });
      const 令牌 = 词法分析(String(源));
      const ast = 语法分析(令牌);
      const 码 = 编译字节码(ast, 标准库.名称, 选项.文件名 || '程序.ly');
      const 机 = new 虚拟机(码, 标准库);
      const 返回值 = 机.运行(选项.参数 || []);
      const 界面列表 = [];
      try {
        const 界面工具 = 标准库.全局对象.界面;
        if (界面工具 && typeof 界面工具.列表 === 'function') {
          for (const d of 界面工具.列表()) {
            let json = '', html = '';
            try { json = 界面工具.导出JSON(d); } catch (e) { /* ignore */ }
            try { html = 界面工具.生成HTML(d); } catch (e) { /* ignore */ }
            界面列表.push({ JSON: json, HTML: html });
          }
        }
      } catch (e) { /* ignore */ }
      let 返回文本 = '';
      try { 返回文本 = 虚拟机模块.文本化(返回值); } catch (e) { 返回文本 = String(返回值); }
      return {
        成功: true,
        返回文本: 返回文本,
        字节码: 码,
        界面: 界面列表,
        文件: 当前文件表(),
        写入: 变更记录.slice()
      };
    } finally {
      输出回调 = 原输出;
    }
  }

  /** 扫描源码里所有 #lnye 块并解析（供设计器/诊断使用，不执行代码） */
  function 扫描界面块(源) {
    源 = String(源 == null ? '' : 源);
    const 结果 = [];
    const 正则 = /#lnye(?![A-Za-z0-9_])/gi;
    let m;
    while ((m = 正则.exec(源))) {
      const 位置 = m.index;
      const 起始行 = 源.slice(0, 位置).split('\n').length;
      let 块;
      try {
        块 = 界面语法.提取界面块(源, 位置, 起始行);
      } catch (e) {
        结果.push({ 起始索引: 位置, 内容: '', 结束索引: 源.length, 起始行: 起始行, 结束行: 起始行, 解析: null, 解析错误: e.message });
        break;
      }
      if (!块) continue;
      let 解析 = null, 解析错误 = null;
      try { 解析 = 界面语法.解析界面块(块.内容, 块.起始行); }
      catch (e) { 解析错误 = e.message; }
      结果.push({
        起始索引: 位置, 内容: 块.内容, 结束索引: 块.结束索引,
        起始行: 块.起始行, 结束行: 块.结束行, 解析: 解析, 解析错误: 解析错误
      });
      正则.lastIndex = 块.结束索引 + 1;
    }
    return 结果;
  }

  /** 只做词法+语法检查，返回 { 成功, 错误: {名称, 信息, 行} } （不生成字节码的轻量调用） */
  function 检查源码(源, 文件名) {
    try {
      编译源码(源, 文件名);
      return { 成功: true, 错误: null };
    } catch (e) {
      return {
        成功: false,
        错误: { 名称: (e && e.name) || '编译错误', 信息: (e && e.message) || String(e), 行: (e && e.行) || 0 }
      };
    }
  }

  global.LNYE = {
    版本: 版本号,
    词法分析: 词法分析,
    语法分析: 语法分析,
    编译源码: 编译源码,
    运行源码: 运行源码,
    检查源码: 检查源码,
    扫描界面块: 扫描界面块,
    界面语法: 界面语法,
    关键字表: 词法模块.关键字表,
    虚拟机: 虚拟机,
    标准库模块: 标准库模块,
    设置文件通知: function (fn) { 文件通知 = typeof fn === 'function' ? fn : null; },
    设置输出回调: function (fn) { 输出回调 = typeof fn === 'function' ? fn : null; },
    规范路径: 规范路径,
    虚拟文件列表: function () { return 当前文件表(); },
    重置虚拟文件: 重置虚拟文件
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);