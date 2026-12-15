/* 把 编辑器.html + 核心.js 内联成单文件网页（v0.8）
   用法：node 构建单文件.js
   产物：02/LNYE编译器.html 与 交付根/LNYE编译器-单文件.html */
const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
const htmlPath = path.join(ROOT, '编辑器.html');
const corePath = path.join(ROOT, '核心.js');

let html = fs.readFileSync(htmlPath, 'utf8');
let core = fs.readFileSync(corePath, 'utf8');

// 防止核心.js 里的 </script> 提前闭合外层 script 标签
core = core.replace(/<\/script/gi, '<\\/script');

const tag = '<script src="核心.js"></script>';
const hit = html.split(tag).length - 1;
if (hit !== 1) { console.error('✗ 核心.js 引用标签命中 ' + hit + ' 次（应为1）'); process.exit(1); }

const inline = '<script>\n/* ===== 核心.js 内联（LNYE v0.8） ===== */\n' + core + '\n</script>';
html = html.split(tag).join(inline);

const out1 = path.join(ROOT, 'LNYE编译器.html');
fs.writeFileSync(out1, html);
const out2 = path.join(ROOT, '..', 'LNYE编译器-单文件.html');
fs.writeFileSync(out2, html);

console.log('✓ 单文件网页已生成：' + out1 + '（' + Buffer.byteLength(html) + ' 字节）');
console.log('✓ 交付副本：' + out2);
