#!/usr/bin/env node
'use strict';
/* 玲语言 · 独立版 命令行入口
   用法：
     node 玲语言.js 运行 程序.ly [-- 程序参数...]
     node 玲语言.js 编译 程序.ly [-o 程序.lyc]
     node 玲语言.js 执行 程序.lyc [-- 程序参数...]
     node 玲语言.js 反汇编 程序.lyc
     node 玲语言.js 版本 / 帮助
*/

const fs = require('fs');
const path = require('path');
const { 词法分析 } = require('./src/词法分析');
const { 语法分析 } = require('./src/语法分析');
const { 编译, 编译错误 } = require('./src/字节码编译器');
const { 虚拟机, 运行时错误 } = require('./src/虚拟机');
const { 创建标准库 } = require('./src/标准库');

const 版本号 = 'v1.1.0';

// 管道输出被下游提前关闭（如 | head）时安静退出，别抛 EPIPE
process.stdout.on('error', function (e) { if (e && e.code === 'EPIPE') process.exit(0); });

/* ---------------- 同步逐字节读一行（支持交互输入与管道） ---------------- */
let 输入缓冲 = [];
function 读一行() {
  if (输入缓冲.length > 0) return 输入缓冲.shift();
  const 字节 = [];
  const buf = Buffer.alloc(1);
  let 已读 = false;
  while (true) {
    let n = 0;
    try { n = fs.readSync(0, buf, 0, 1, null); }
    catch (e) { if (e.code === 'EAGAIN') continue; n = 0; }
    if (n === 0) break;
    已读 = true;
    if (buf[0] === 10) break;
    if (buf[0] !== 13) 字节.push(buf[0]);
  }
  if (!已读) return null;
  return Buffer.from(字节).toString('utf8');
}

function 打印提示() {
  console.log('玲语言 · 独立版 ' + 版本号 + '（中文编程语言：自研编译器 + 栈式虚拟机）');
  console.log('');
  console.log('用法：');
  console.log('  node 玲语言.js 运行 程序.ly [-- 程序参数...]   编译并立即运行');
  console.log('  node 玲语言.js 编译 程序.ly [-o 程序.lyc]      编译成字节码文件');
  console.log('  node 玲语言.js 执行 程序.lyc [-- 程序参数...]  直接运行字节码');
  console.log('  node 玲语言.js 反汇编 程序.lyc                查看字节码指令');
  console.log('  node 玲语言.js 版本 | 帮助');
}

function 解析参数(argv) {
  const 位置 = [];
  let 输出 = null;
  const 程序参数 = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { for (let j = i + 1; j < argv.length; j++) 程序参数.push(argv[j]); break; }
    if (a === '-o' || a === '--输出') { 输出 = argv[++i]; continue; }
    if (a === '-h' || a === '--帮助') { 位置.push('帮助'); continue; }
    if (a === '-v' || a === '--版本') { 位置.push('版本'); continue; }
    位置.push(a);
  }
  return { 命令: 位置[0], 文件: 位置[1], 输出, 程序参数 };
}

function 读源码(文件) {
  if (!fs.existsSync(文件)) { throw new Error('找不到文件：' + 文件); }
  return fs.readFileSync(文件, 'utf8');
}

function 从源码构建字节码(源, 来源名) {
  const 标准库 = 创建标准库({});
  const 令牌 = 词法分析(源);
  const ast = 语法分析(令牌);
  return 编译(ast, 标准库.名称, 来源名);
}

function 运行字节码(字节码, 程序参数) {
  const 标准库 = 创建标准库({
    写: function (s) { process.stdout.write(s); },
    读行: 读一行
  });
  const 机 = new 虚拟机(字节码, 标准库);
  return 机.运行(程序参数);
}

function 报错退出(e) {
  if (e instanceof 运行时错误) {
    console.error('运行时错误' + (e.行 ? '（第 ' + e.行 + ' 行' : '（') + (e.函数名 ? '，函数 ' + e.函数名 : '') + (e.行 ? '）' : '') + '：' + e.message);
  } else if (e instanceof 编译错误 || (e && (e.name === '语法错误' || e.name === '词法错误'))) {
    console.error((e.name || '编译错误') + '：' + e.message);
  } else {
    console.error('错误：' + (e && e.message ? e.message : String(e)));
  }
  process.exit(1);
}

function 反汇编(字节码) {
  const 行 = [];
  行.push('; 玲语言字节码  v' + (字节码.版本 || 1) + '  来源：' + (字节码.来源 || '?'));
  行.push('; 常量池（' + 字节码.常量池.length + ' 个）');
  字节码.常量池.forEach(function (v, i) { 行.push('  [' + i + '] ' + JSON.stringify(v)); });
  行.push('; 全局槽名：' + (字节码.全局名 || []).map(function (n, i) { return i + '=' + n; }).join(' '));
  const 输出函数 = function (名, 参数数, 局部数, 代码) {
    行.push('');
    行.push('函数 ' + 名 + '（参数 ' + 参数数 + '，局部槽 ' + 局部数 + '）：');
    代码.forEach(function (c, i) { 行.push('  ' + String(i).padStart(4, ' ') + '  ' + c[0] + (c.length > 1 ? '  ' + JSON.stringify(c[1]) : '')); });
  };
  (字节码.函数 || []).forEach(function (f) { 输出函数(f.名, f.参数数, f.局部数, f.代码); });
  输出函数('<主程序>', 0, 字节码.主函数.局部数, 字节码.主函数.代码);
  console.log(行.join('\n'));
}

function 主函数() {
  const 参数 = 解析参数(process.argv.slice(2));
  const 命令 = 参数.命令;
  if (!命令 || 命令 === '帮助' || 命令 === 'help') { 打印提示(); return; }
  if (命令 === '版本' || 命令 === '-v') { console.log('玲语言 独立版 ' + 版本号 + '（字节码格式 LNYE-LY 1）'); return; }
  if (!参数.文件) { 打印提示(); process.exit(1); }

  try {
    if (命令 === '运行' || 命令 === 'run') {
      const 源 = 读源码(参数.文件);
      const 码 = 从源码构建字节码(源, 参数.文件);
      运行字节码(码, 参数.程序参数);
      return;
    }
    if (命令 === '编译' || 命令 === 'build') {
      const 源 = 读源码(参数.文件);
      const 码 = 从源码构建字节码(源, 参数.文件);
      let 输出路径 = 参数.输出;
      if (!输出路径) 输出路径 = 参数.文件.replace(/\.ly$/i, '') + '.lyc';
      fs.writeFileSync(输出路径, JSON.stringify(码), 'utf8');
      console.log('已编译：' + 参数.文件 + ' → ' + 输出路径 + '（' + (码.主函数.代码.length + 码.函数.reduce(function (a, f) { return a + f.代码.length; }, 0)) + ' 条指令）');
      return;
    }
    if (命令 === '执行' || 命令 === 'exec') {
      const 原文 = 读源码(参数.文件);
      let 码;
      try { 码 = JSON.parse(原文); } catch (e) { throw new Error('字节码文件损坏（不是合法 .lyc）'); }
      if (!码 || 码.格式 !== 'LNYE-LY') throw new Error('这不是玲语言字节码文件（缺少 LNYE-LY 标记）');
      运行字节码(码, 参数.程序参数);
      return;
    }
    if (命令 === '反汇编' || 命令 === 'dis') {
      const 原文 = 读源码(参数.文件);
      const 码 = JSON.parse(原文);
      if (!码 || 码.格式 !== 'LNYE-LY') throw new Error('这不是玲语言字节码文件');
      反汇编(码);
      return;
    }
    打印提示();
    process.exit(1);
  } catch (e) {
    报错退出(e);
  }
}

主函数();