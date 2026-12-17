#!/usr/bin/env node
/* ============================================================
 * build-ide.js —— 把 ide/ 下的模板 + CSS + JS + 运行时包 + 示例文件
 * 打包成单个自包含的 HTML：../玲语言编译器IDE.html
 * 用法：node build-ide.js
 * ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');

const 这里 = __dirname;
const 源目录 = path.resolve(这里, '../示例');
const 输出 = path.resolve(这里, '../玲语言编译器IDE.html');

function 读(p) { return fs.readFileSync(p, 'utf8'); }
function 转义脚本(文) { return String(文).replace(/<\/script/gi, '<\\/script'); }

const 模板 = 读(path.join(这里, 'ide/index.template.html'));
const css = 读(path.join(这里, 'ide/ide.css'));
const 运行包 = 读(path.join(这里, 'dist/runtime-bundle.js'));

const ide文件 = fs.readdirSync(path.join(这里, 'ide'))
  .filter(f => /^\d\d-.*\.js$/.test(f)).sort();
let ideJs = ide文件.map(f => '\n/* ======== ' + f + ' ======== */\n' + 读(path.join(这里, 'ide', f))).join('\n');

/* 示例文件 */
const 文件表 = {};
const 示例们 = fs.readdirSync(源目录).filter(f => f.endsWith('.ly')).sort();
for (const f of 示例们) 文件表['示例/' + f] = 读(path.join(源目录, f));
/* 附加：最小 hello 放 示例/新文件模板之外，不额外造 */

if (模板.indexOf('/*__CSS__*/') < 0 || 模板.indexOf('/*__RUNTIME__*/') < 0 || 模板.indexOf('/*__FILES__*/') < 0 || 模板.indexOf('/*__IDE_JS__*/') < 0) {
  console.error('模板占位符缺失'); process.exit(1);
}

let html = 模板;
html = html.replace('/*__CSS__*/', () => css);
html = html.replace('/*__RUNTIME__*/', () => 转义脚本(运行包));
html = html.replace('/*__FILES__*/', () => JSON.stringify(文件表).replace(/<\//g, '<\\/'));
html = html.replace('/*__IDE_JS__*/', () => 转义脚本('(function () {\n"use strict";\n' + ideJs + '\n})();'));

fs.writeFileSync(输出, html, 'utf8');
const 大小 = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log('已生成：' + 输出 + '  (' + 大小 + ' KB)');
console.log('  CSS: ' + (css.length / 1024).toFixed(1) + ' KB · IDE JS: ' + ide文件.join(', ') + ' (' + (ideJs.length / 1024).toFixed(1) + ' KB) · 运行时: ' + (运行包.length / 1024).toFixed(1) + ' KB');
console.log('  内置示例: ' + Object.keys(文件表).join(', '));