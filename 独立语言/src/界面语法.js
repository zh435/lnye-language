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
