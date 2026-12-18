#!/usr/bin/env node
/* LNYE 原生编译器 · 命令行
 *   node 原生.js 编译 示例/个人主页.lnye             → out/个人主页.html
 *   node 原生.js 编译 文件.lnye -o 自定义.html
 *   node 原生.js 运行 文件.lnye                       → 起本地预览服务（热改不生效，改完重跑）
 *   node 原生.js 服务                                 → 起编辑器 + 后端（http://127.0.0.1:5173）
 *   node 原生.js 版本 / 帮助
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { 编译原生 } = require('./src/代码生成.js');

const 参数 = process.argv.slice(2);
const 命令 = 参数[0] || '帮助';
const 根 = __dirname;

function 帮助() {
  console.log(`LNYE 原生编译器  v${require('./package.json').version}

用法：
  node 原生.js 编译 <文件.lnye> [-o 输出.html]   把中文源码编成原生 HTML（默认 out/同名.html）
  node 原生.js 运行 <文件.lnye>                   编译并起一个本地预览地址
  node 原生.js 服务 [端口]                        起编辑器网页 + 后端 API（默认 5173）
  node 原生.js 版本
  node 原生.js 帮助

说明：
  · 产出是纯 HTML + CSS + 少量 JS，零框架、零构建依赖，双击就能在浏览器打开
  · 中文标签 / 中文 CSS 属性 / 样式复用 / 变量 / 如果 / 重复 / 文字插值 / 事件
  · 要写原生代码，用「原生 css { ... }」「原生 js { ... }」「原生 html { ... }」直通`);
}

function 取文件(名) {
  const p = path.resolve(process.cwd(), 名);
  if (!fs.existsSync(p)) { console.error('✗ 找不到文件：' + p); process.exit(1); }
  return p;
}

function 编译并写(源文件, 输出) {
  const 码 = fs.readFileSync(源文件, 'utf8');
  const r = 编译原生(码, { 文件: path.basename(源文件) });
  fs.mkdirSync(path.dirname(输出), { recursive: true });
  fs.writeFileSync(输出, r.html, 'utf8');
  if (r.警告.length) r.警告.forEach(w => console.warn('  ⚠ ' + w));
  console.log(`✓ 编译完成：${path.relative(process.cwd(), 输出)}（${Buffer.byteLength(r.html)} 字节，${r.统计.元素} 个元素，${r.耗时}ms）`);
  return r;
}

if (命令 === '帮助' || 命令 === '--help' || 命令 === '-h') { 帮助(); process.exit(0); }

if (命令 === '版本' || 命令 === '--version' || 命令 === '-v') {
  console.log('LNYE 原生编译器 v' + require('./package.json').version);
  process.exit(0);
}

if (命令 === '编译' || 命令 === 'build') {
  const 名 = 参数[1];
  if (!名) { console.error('✗ 用法：node 原生.js 编译 <文件.lnye> [-o 输出.html]'); process.exit(1); }
  const 源 = 取文件(名);
  let 出 = path.join(根, 'out', path.basename(源).replace(/\.lnye$/i, '') + '.html');
  const i = 参数.indexOf('-o');
  if (i > 0 && 参数[i + 1]) 出 = path.resolve(process.cwd(), 参数[i + 1]);
  编译并写(源, 出);
  process.exit(0);
}

if (命令 === '运行' || 命令 === 'run') {
  const 名 = 参数[1];
  if (!名) { console.error('✗ 用法：node 原生.js 运行 <文件.lnye>'); process.exit(1); }
  const 源 = 取文件(名);
  const http = require('http');
  const 端口 = Number(参数[2] || 5174);
  http.createServer((req, res) => {
    try {
      const r = 编译原生(fs.readFileSync(源, 'utf8'), { 文件: path.basename(源) });
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(r.html);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<pre style="padding:20px;color:#c00;font-size:15px">编译出错：\n' + String(e.message).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</pre>');
    }
  }).listen(端口, () => console.log(`▶ 预览：http://127.0.0.1:${端口}  （改完代码刷新页面即可）`));
  return;
}

if (命令 === '服务' || 命令 === 'serve') {
  const 端口 = Number(参数[1] || 5173);
  process.env.LNYE_PORT = String(端口);
  require('./后端/server.js');
  return;
}

console.error('✗ 不认识的命令：' + 命令 + '\n');
帮助();
process.exit(1);