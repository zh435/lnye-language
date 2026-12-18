/* 把 src/*.js 与示例内联进 编辑器.html，产出可离线双击打开的 原生编译器.html
   用法：node 构建.js */
'use strict';
const fs = require('fs');
const path = require('path');
const 根 = __dirname;
const 版本 = require('./package.json').version;

const 文件列表 = ['src/词法分析.js', 'src/语法分析.js', 'src/代码生成.js'];
let 核 = '';
文件列表.forEach(f => {
  let 文 = fs.readFileSync(path.join(根, f), 'utf8');
  // 去掉 CommonJS 的导出判断，浏览器里只留 window 挂载
  文 = 文.replace(/if \(typeof module !== 'undefined' && module\.exports\)[^\n]*\n/g, '');
  文 = 文.replace(/<\/script/gi, '<\\/script');   // 内核里生成 <script> 时会带 </script>，要转义，否则外层脚本被截断
  核 += '\n/* ===== ' + f + ' ===== */\n' + 文 + '\n';
});

const 示例目录 = path.join(根, '示例');
const 示例 = {};
if (fs.existsSync(示例目录)) {
  fs.readdirSync(示例目录).filter(f => /\.lnye$/i.test(f)).forEach(f => {
    示例[f.replace(/\.lnye$/i, '')] = fs.readFileSync(path.join(示例目录, f), 'utf8');
  });
}

let html = fs.readFileSync(path.join(根, '编辑器.html'), 'utf8');
html = html.replace('/* ===== 编译器内核（构建时自动内联 src/*.js，这里不用改） ===== */', 核);
html = html.replace(/__VERSION__/g, 版本);
html = html.replace('__示例__', JSON.stringify(示例));
fs.writeFileSync(path.join(根, '原生编译器.html'), html, 'utf8');
console.log('✓ 单文件编辑器：原生编译器.html（' + Buffer.byteLength(html) + ' 字节，内联 ' + 文件列表.length + ' 个内核文件、' + Object.keys(示例).length + ' 个示例）');