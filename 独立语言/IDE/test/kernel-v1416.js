#!/usr/bin/env node
/* LNYE Studio v1.4.20 网页内核回归测试：结构标签 + <样式> 中文 CSS、旧语法报错、事件、标准库 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const bundle = fs.readFileSync(path.join(__dirname, '..', 'dist', 'runtime-bundle.js'), 'utf8');
const ctx = { console, Buffer, process, setTimeout, clearTimeout, TextEncoder, TextDecoder };
ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx); vm.runInContext(bundle, ctx);
const L = ctx.LNYE;
let passed = 0;
function ok(cond, msg) { assert.ok(cond, msg); passed++; console.log('  ✔ ' + msg); }
function run(src) { let out = ''; const r = L.运行源码(src, { 写: s => out += s }); return { r, out }; }
function 错(src) { const r = L.检查源码(src, 't.ly'); return r && !r.成功 ? { message: r.错误.信息, 行: r.错误.行 } : null; }

console.log('[1] 版本与模块');
ok(L.版本 === '1.4.20', '运行时版本为 1.4.20');
ok(typeof L.界面语法.色名表['深蓝'] === 'string', '中文色名表可用');
ok(L.界面语法.标签别名 && L.界面语法.标签别名['页面'] === 'html' && L.界面语法.标签别名['块'] === 'div', '标签词表已导出（中文标签 → HTML 标签）');
ok(Array.from(L.界面语法.结构属性 || []).indexOf('标识') >= 0, '结构属性表已导出');
ok(Array.from(L.界面语法.样式属性 || []).indexOf('宽') >= 0, '样式属性表已导出');

console.log('[2] 结构标签 + <样式> 三层规范');
const 源 = `#lnye{
  <页面>
    <块 标识="卡片" 类="卡片">
      <文字 标识="标题" 类="标题">你好</文字>
      <按钮 标识="点我" 类="按钮" 点击="被点">点我</按钮>
    </块>
  </页面>
  <样式>
    .卡片 {
      宽: 320px;
      高: 180px;
      背景色: 深蓝;
      圆角: 12px;
    }
    .标题 {
      字号: 24px;
      文字色: 白;
    }
    .按钮 {
      宽: 120px;
    }
  </样式>
  {后端
    点击“点我”时调用=被点
  }
}

函数 被点(元素, 事件名, 界面)
    输出("点了 " + 元素)
    返回 "ok"
结束

定义 界面1 = 界面.当前()
输出("界面数量：1")
输出("卡片宽：" + 界面.取值("卡片", "宽"))
输出("标题字号：" + 界面.取值("标题", "字号"))
输出("触发：" + 界面.触发(界面1, "点我", "点击"))
`;
const { out } = run(源);
ok(out.indexOf('界面数量：1') >= 0, '新语法界面可运行（界面数量 1）', out);
ok(out.indexOf('卡片宽：320px') >= 0, '.类 样式规则叠加后 宽 可读回');
ok(out.indexOf('标题字号：24px') >= 0, '子块 .类 样式规则叠加后 字号 可读回');
ok(out.indexOf('点了 点我') >= 0 && out.indexOf('触发：ok') >= 0, '点击事件真实触发函数并返回');

console.log('[3] HTML 生成：段落 / 图片 / 分割线');
const html = L.界面语法.生成HTML(L.界面语法.解析界面块(`<页面>
  <段落>一段文字</段落>
  <图片 源="a.png" 替代文字="图"></图片>
  <分割线/>
</页面>`));
ok(html.indexOf('<p') >= 0 && html.indexOf('一段文字') >= 0, '段落标签生成 <p> 且文字在标签内');
ok(html.indexOf('<img') >= 0 && html.indexOf('src="a.png"') >= 0, '图片 源 → src');
ok(html.indexOf('<hr') >= 0, '分割线生成 <hr>');

const 图源 = `#lnye{
  <页面>
    <块 标识="手电筒" 类="手电筒">
      <图片 标识="图片9" 类="图标" 源="a.png"/>
    </块>
  </页面>
  <样式>
    .手电筒 { 宽: 40px; 高: 40px; 背景色: 白; }
    .图标 { 图片宽: 20px; 图片高: 20px; 图片填充: 完整; }
  </样式>
}`;
ok(!!(L.检查源码(图源, 't.ly') || {}).成功, '图片宽/图片高/图片填充 可以写进 <样式>');
const 图html = L.界面语法.生成HTML(L.界面语法.解析界面块(`<页面>
  <图片 标识="图片9" 类="图标" 源="a.png"/>
</页面>
<样式>
  .图标 { 图片宽: 20px; 图片高: 20px; 图片填充: 完整; }
</样式>`));
ok(图html.indexOf('width:20px;height:20px') >= 0 && 图html.indexOf('object-fit:contain') >= 0, '图片宽/图片高/图片填充 → img 的 width/height/object-fit');

console.log('[4] 旧写法必须报错（不兼容、不静默转换）');
const 旧1 = 错(`#lnye（\n “盒子1\n 宽=300px;\n ”\n）`);
ok(!!旧1 && /旧语法/.test(旧1.message), '旧 #lnye（…）引号块被拒绝', 旧1 && 旧1.message);
const 旧2 = 错(`#lnye{\n  <锁屏>\n    <块 标识="x"></块>\n  </锁屏>\n}`);
ok(!!旧2 && /未知标签/.test(旧2.message), '非固定标签 <锁屏> 被拒绝', 旧2 && 旧2.message);
const 旧3 = 错(`#lnye{\n  <页面>\n    <块 标识="x" 宽="300px"></块>\n  </页面>\n}`);
ok(!!旧3 && /外观属性|样式/.test(旧3.message), '标签里写外观属性 宽="300px" 被拒绝并提示写进 <样式>', 旧3 && 旧3.message);
const 旧4 = 错(`#lnye{\n  <页面>\n    <块 标识=x></块>\n  </页面>\n}`);
ok(!!旧4 && /引号/.test(旧4.message), '属性值缺引号报错', 旧4 && 旧4.message);
const 旧5 = 错(`#lnye{\n  <页面>\n    <块 颜色="white"></块>\n  </页面>\n}`);
ok(!!旧5 && /颜色/.test(旧5.message), '废弃歧义属性 颜色= 报错并建议文字色/背景色', 旧5 && 旧5.message);
const 旧6 = 错(`#lnye{\n  <页面>\n    <块 标识="x"></块>\n  </页面>\n  <样式>\n    .x {\n      宽 300px;\n    }\n  </样式>\n}`);
ok(!!旧6, '样式声明缺冒号报错');

console.log('[5] 标准库与错误边界');
const { out: out2 } = run(`输出(文本.长度("玲语言"))\n输出(数学.平方根(9))\n`);
ok(out2.indexOf('3') >= 0, '文本长度与数学库可用', out2);
const 错2 = 错(`函数 甲()\n    如果 真 那么\n        返回 1\n结束`);
ok(!!错2, '函数缺少 结束 会报错，不会静默通过');

console.log('\n================ kernel-v1417：通过 ' + passed + ' 项 ================');
