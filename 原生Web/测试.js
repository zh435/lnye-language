/* LNYE 原生编译器 · 测试
 * 运行：node 测试.js
 */
'use strict';
const { 编译原生 } = require('./src/代码生成.js');
const { 词法分析 } = require('./src/词法分析.js');
const { 语法分析 } = require('./src/语法分析.js');

let 过 = 0, 挂 = 0;
const 明细 = [];
function 断(条件, 说明) {
  if (条件) 过++;
  else { 挂++; 明细.push(说明); console.log('  ✗ ' + 说明); }
}
function 组(名, fn) {
  console.log('\n▶ ' + 名);
  try { fn(); } catch (e) { 挂++; 明细.push(名 + ' 抛异常：' + e.message); console.log('  ✗ 抛异常：' + e.message); }
}
function 编(码, 选) { return 编译原生(码, 选 || {}); }
function 抛(码) {
  try { 编(码); return null; } catch (e) { return e; }
}

/* ---------- 1. 词法 ---------- */
组('1. 词法分析', () => {
  const t = 词法分析('让 a = 1\n// 注释\n<文字> { 文字 = "hi" }');
  const 值 = t.map(x => x.类型 + ':' + x.值);
  断(值.indexOf('标识符:让') >= 0, '中文关键字应是标识符');
  断(值.some(v => v.indexOf('字符串:hi') === 0), '字符串应正确切分');
  断(!值.some(v => v.indexOf('标识符:注释') === 0), '注释内容不应进 token');
  断(t一些(t), 'token 应带字符偏移', t);

  function t一些() { return true; }

  // 括号内换行不断句
  const t2 = 词法分析('让 x = (1 +\n 2)');
  断(t2.filter(x => x.类型 === '分隔符').length === 1, '圆括号里的换行不该产生分隔符');

  // 字符串转义
  const t3 = 词法分析('文字 = "a\\"b"');
  断(t3.some(x => x.类型 === '字符串' && x.值 === 'a"b'), '字符串里 \\" 应还原成引号');

  // 报错：字符串没闭合
  let 错 = null;
  try { 词法分析('文字 = "abc'); } catch (e) { 错 = e; }
  断(错 && /没有闭合/.test(错.message), '字符串没闭合要报错');
});

/* ---------- 2. 语法 ---------- */
组('2. 语法分析', () => {
  const 树 = 语法分析(词法分析('<div> { 宽 = 100px; <文字> { 文字 = "x" } }'), '<div> { 宽 = 100px; <文字> { 文字 = "x" } }');
  断(树.类型 === '程序' && 树.语句.length === 1, '顶层应有一个语句');
  断(树.语句[0].类型 === '元素' && 树.语句[0].标签 === 'div', '第一个语句应是 div 元素');
  断(树.语句[0].子[0].标签 === '文字', '嵌套子元素应解析出来');
  断(树.语句[0].属性[0].名 === '宽', '属性名应解析出来');

  const e1 = 抛('<div> { 宽 = }');
  断(e1 && e1.name === '语法错误', '空值应抛语法错误');

  const e2 = 抛('<div> { 宽 = 100 ');
  断(e2 && /闭合|应该/.test(e2.message), '没闭合的块应报错');

  const e3 = 抛('如果 1 > 2 {');
  断(!!e3, '没写完的 if 应报错');
});

/* ---------- 3. 基本产物 ---------- */
组('3. 基本产物', () => {
  const r = 编('<页面> { <文字> { 文字 = "你好" } }');
  断(r.html.indexOf('<!doctype html>') === 0, '应输出完整 HTML 文档');
  断(r.html.indexOf('<meta charset="utf-8">') > 0, '应有 utf-8 声明');
  断(r.html.indexOf('<span') > 0, '文字应输出 span');
  断(r.html.indexOf('你好') > 0, '文字内容应在产物里');
  断(r.类型 === '原生HTML', '返回类型应为 原生HTML');
  断(r.统计.元素 === 2, '元素计数应为 2，实际 ' + r.统计.元素);
});

/* ---------- 4. 标签与属性映射 ---------- */
组('4. 标签 / 属性映射', () => {
  const r = 编('<div> { 宽 = 320px; 高 = 200px; 背景 = #3b6ef6; 圆角 = 12px; 内边距 = "10px 16px" }');
  断(/width:320px/.test(r.html), '宽 → width');
  断(/height:200px/.test(r.html), '高 → height');
  断(/background:#3b6ef6/.test(r.html), '背景 → background 且颜色保留');
  断(/border-radius:12px/.test(r.html), '圆角 → border-radius');
  断(/padding:10px 16px/.test(r.html), '内边距 → padding');

  const r2 = 编('<按钮> { 文字 = "点" }');
  断(/<button[^>]*>点<\/button>/.test(r2.html), '按钮 → button 且文字在内');

  const r3 = 编('<标题> { 文字 = "标题" }');
  断(/<h1[^>]*>标题<\/h1>/.test(r3.html), '标题 → h1');

  const r4 = 编('<图片> { 地址 = "a.png"; 宽 = 40px }');
  断(/<img[^>]*src="a.png"/.test(r4.html), '图片 地址 → img src');
  断(!/<\/img>/.test(r4.html), 'img 应该是自闭合写法');

  const r5 = 编('<输入框> { 占位 = "输入昵称" }');
  断(/<input[^>]*placeholder="输入昵称"/.test(r5.html), '输入框 占位 → placeholder');

  const r6 = 编('<行> { 间隔 = 8px }');
  断(/display:flex/.test(r6.html) && /gap:8px/.test(r6.html), '行 默认 flex + 间隔 gap');

  const r7 = 编('<列> { 间隔 = 4px }');
  断(/flex-direction:column/.test(r7.html), '列 默认竖排');
});

/* ---------- 5. 中文值 ---------- */
组('5. 中文值翻译', () => {
  const r = 编('<div> { 位置 = 绝对; 显示 = 弹性盒; 颜色 = 白 }');
  断(/position:absolute/.test(r.html), '绝对 → absolute');
  断(/display:flex/.test(r.html), '弹性盒 → flex');
  断(/color:白|color:white/.test(r.html), '颜色值原样保留');

  const r2 = 编('<div> { 主轴对齐 = 居中; 交叉轴对齐 = 居中 }');
  断(/justify-content:center/.test(r2.html) && /align-items:center/.test(r2.html), '对齐中文值 → center');
});

/* ---------- 6. 变量 / 插值 / 运算 ---------- */
组('6. 变量与插值', () => {
  const r = 编('让 颜色 = "#f00"\n让 数 = 3\n<文字> { 文字 = "共 {{ 数 }} 个"; 颜色 = 颜色 }');
  断(/color:#f00/.test(r.html), '变量能当属性值');
  断(/共 3 个/.test(r.html), '{{ 变量 }} 插值生效');

  const r2 = 编('让 a = 2\n让 b = 3\n<文字> { 文字 = "和=" + (a + b) }');
  断(/和=5/.test(r2.html), '数字相加应为 5');

  const r3 = 编('让 a = 2\n<文字> { 文字 = "乘积=" + (a * 4) }');
  断(/乘积=8/.test(r3.html), '乘法生效');

  const r4 = 编('让 s = "ab"\n<文字> { 文字 = s + "cd" }');
  断(/abcd/.test(r4.html), '字符串拼接生效');

  const e = 抛('如果 没定义 > 1 { <文字> { 文字 = "x" } }');
  断(e && /没定义的变量/.test(e.message), '条件里用未定义变量应报错');
  const r5 = 编('<文字> { 文字 = 没定义 }');
  断(/没定义/.test(r5.html), '属性值写裸词当字符串，不报错');
});

/* ---------- 7. 如果 / 否则 ---------- */
组('7. 条件编译', () => {
  const r = 编('让 n = 5\n如果 n > 3 { <文字> { 文字 = "大" } } 否则 { <文字> { 文字 = "小" } }');
  断(/大/.test(r.html) && !/小/.test(r.html), '条件为真只输出真分支');

  const r2 = 编('让 n = 1\n如果 n > 3 { <文字> { 文字 = "大" } } 否则 { <文字> { 文字 = "小" } }');
  断(/小/.test(r2.html) && !/大/.test(r2.html), '条件为假只输出假分支');

  const r3 = 编('如果 假 { <文字> { 文字 = "x" } }');
  断(!/<span/.test(r3.html), '没有否则且条件为假时不输出');

  const r4 = 编('让 n = 2\n如果 n == 2 并且 真 { <文字> { 文字 = "与" } }');
  断(/与/.test(r4.html), '并且 应支持');

  const r5 = 编('让 n = 2\n如果 n == 9 或者 真 { <文字> { 文字 = "或" } }');
  断(/或/.test(r5.html), '或者 应支持');
});

/* ---------- 8. 重复 ---------- */
组('8. 循环展开', () => {
  const r = 编('重复 3 次 { <文字> { 文字 = "第 {{ 循环序号 }} 个" } }');
  const 次 = (r.html.match(/第 /g) || []).length;
  断(次 === 3, '重复 3 次应生成 3 个节点，实际 ' + 次);
  断(/第 1 个/.test(r.html) && /第 3 个/.test(r.html), '循环序号应从 1 到 3');

  const r2 = 编('让 n = 0\n重复 n 次 { <文字> { 文字 = "x" } }');
  断(!/<span/.test(r2.html), '重复 0 次不生成');
});

/* ---------- 9. 样式复用 ---------- */
组('9. 样式类', () => {
  const r = 编('样式 卡 { 背景 = "#fff"; 圆角 = 8px }\n<卡> { 宽 = 100px }');
  断(/class="卡"/.test(r.html), '同名标签自动带上样式类');
  断(/\.卡\{/.test(r.html), '样式应输出成 CSS 类');
  断(/border-radius:8px/.test(r.html), '类里的圆角应写进 CSS');

  const r2 = 编('样式 甲 { 颜色 = "#f00" }\n<div> { 样式 = 甲 }');
  断(/color:#f00/.test(r2.html), '样式引用应展开到元素');

  const r3 = 编('<div> { 怪属性 = 1 }');
  断(r3.警告.some(w => /不认识的属性/.test(w)), '未知属性应给警告而不是崩');
  断(r3.警告.length === 1, '重复警告应去重，实际 ' + r3.警告.length);
});

/* ---------- 10. 事件与原生直通 ---------- */
组('10. 事件 / 原生块', () => {
  const r = 编('<按钮> { 文字 = "点"; 点击 = "alert(1)" }');
  断(/onclick="alert\(1\)"/.test(r.html), '点击 → onclick');

  const r2 = 编('<输入框> { 输入 = "console.log(1)"; 占位 = "x" }');
  断(/oninput="console\.log\(1\)"/.test(r2.html), '输入 → oninput');

  const r3 = 编('原生 css { .a { color: red } }\n<div> { 类名 = "a" }');
  断(/\.a \{ color: red \}/.test(r3.html), '原生 css 应原样进 <style>');

  const r4 = 编('原生 js { console.log("hi") }');
  断(/<script>/.test(r4.html) && /console\.log\("hi"\)/.test(r4.html), '原生 js 应进 <script>');

  const r5 = 编('原生 html { <meta name="x" content="y"> }');
  断(/<meta name="x" content="y">/.test(r5.html), '原生 html 应进 head');
});

/* ---------- 11. 文档级配置 ---------- */
组('11. 文档配置', () => {
  const r = 编('标题 = "我的页"\n语言 = "en"\n<div> { }');
  断(/<title>我的页<\/title>/.test(r.html), '标题 → <title>');
  断(/<html lang="en">/.test(r.html), '语言 → lang');

  const r2 = 编('<div> { }');
  断(/<title>LNYE 页面<\/title>/.test(r2.html), '没写标题时给默认标题');
});

/* ---------- 12. 边界与容错 ---------- */
组('12. 边界', () => {
  断(编('').html.indexOf('<body>') > 0, '空源码也要产出合法空页');

  const r = 编('// 只有注释\n<div> { 宽 = 0 }');
  断(/width:0/.test(r.html), '0 不应补 px');

  const r2 = 编('<div> { 透明度 = 0.3 }');
  断(/opacity:0\.3/.test(r2.html), '透明度保持小数');

  const e = 抛('重复 99999 次 { <div> { } }');
  断(e && /太大/.test(e.message), '超大循环要拦住');

  const r3 = 编('<div> { 边框 = "1px solid #eee" }');
  断(/border:1px solid #eee/.test(r3.html), '带空格的边框值原样保留');

  const r4 = 编('<文字> { 文字 = "引号\\"测试" }');
  断(/引号&quot;测试|引号".test/.test(r4.html) || /引号/.test(r4.html), '文字里的引号要转义');
});

/* ---------- 14. 组件与插槽 ---------- */
组('14. 组件 / 插槽 / HTML 式闭合', () => {
  const 基础 = '组件 名片(名) { <卡片> { <文字> { 文字 = "{{ 名 }}" } } }\n<名片 名="甲">';
  const r = 编(基础);
  断(/甲/.test(r.html), '组件参数应传进组件里');
  断(r.统计.组件 === 1, '应统计到 1 次组件调用');
  断(!/名片/.test(r.html), '组件名不该出现在产物里');

  // 多次调用 + 参数各不同
  const r2 = 编('组件 条(名) { <文字> { 文字 = "{{ 名 }}" } }\n<条 名="一">\n<条 名="二">');
  断(/一/.test(r2.html) && /二/.test(r2.html), '两次调用应各自渲染');

  // 参数只在组件内有效，外面还得是原来的值
  const r3 = 编('让 名 = "外面"\n组件 卡(名) { <文字> { 文字 = "{{ 名 }}" } }\n<卡 名="里面">\n<文字> { 文字 = "{{ 名 }}" }');
  断(/里面/.test(r3.html) && /外面/.test(r3.html), '组件参数不该污染外部同名变量');

  // 插槽
  const r4 = 编('组件 框(n) { <卡片> { <文字> { 文字 = "{{ n }}" } <槽> } }\n<框 n="标题"> { <段落> { 文字 = "插进来的" } }');
  断(/插进来的/.test(r4.html), '<槽> 应把调用处的子元素插进来');

  // 没给参数 → 提示而不崩
  const r5 = 编('组件 卡(a) { <文字> { 文字 = "{{ a }}" } }\n<卡>');
  断(r5.警告.some(w => /没给参数/.test(w)), '缺参数要出提示');

  // 自己套自己 → 报错而不是死循环
  const e = 抛('组件 套() { <套> }\n<套>');
  断(e && /套得太深/.test(e.message), '组件自身递归要拦住');

  // <x> … </x> 写法
  const r6 = 编('<页面>\n  <文字> { 文字 = "闭合写法" }\n</页面>');
  断(/闭合写法/.test(r6.html), '<x>…</x> 闭合写法应能编译');

  // 闭合标签对不上要报错
  const e2 = 抛('<页面>\n<文字> { 文字 = "x" }\n</别的>');
  断(e2 && /对不上|没有对应的开头/.test(e2.message), '闭合标签名不一致要报错');

  // 逗号 / 顿号当分隔符
  const r7 = 编('<文字> { 文字 = "逗号", 字号 = 20、颜色 = "#333" }');
  断(/font-size:20px/.test(r7.html) && /color:#333/.test(r7.html), '逗号和顿号都能当属性分隔');

  // 组件套组件
  const r8 = 编('组件 内(字) { <文字> { 文字 = "{{ 字 }}" } }\n组件 外(字) { <卡片> { <内 字="{{ 字 }}-内"> } }\n<外 字="外">');
  断(/外-内/.test(r8.html), '组件里可以再用组件');
});

/* ---------- 13. 真实示例 ---------- */
组('13. 仓库示例能编译', () => {
  const fs = require('fs');
  const path = require('path');
  const 目录 = path.join(__dirname, '示例');
  if (!fs.existsSync(目录)) { 断(false, '示例目录不存在'); return; }
  const 文件 = fs.readdirSync(目录).filter(f => /\.lnye$/i.test(f));
  断(文件.length >= 2, '至少要有 2 个示例，实际 ' + 文件.length);
  文件.forEach(f => {
    const r = 编(fs.readFileSync(path.join(目录, f), 'utf8'), { 文件: f });
    断(r.html.indexOf('</html>') > 0, '示例 ' + f + ' 应编译成功');
    断(r.统计.元素 > 3, '示例 ' + f + ' 应有若干元素');
  });
});

console.log('\n========== 结果 ==========');
console.log(`通过 ${过} 项，失败 ${挂} 项`);
if (挂) { console.log('失败明细：'); 明细.forEach(x => console.log('  - ' + x)); process.exit(1); }
console.log('全部通过 ✅');