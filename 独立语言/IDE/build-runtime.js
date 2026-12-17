#!/usr/bin/env node
/* 构建浏览器运行包：把 独立语言/ 的 src/*.js 包进 runtime-core.js 的模块表 → dist/runtime-bundle.js */
'use strict';
const fs = require('fs');
const path = require('path');

const 源目录 = path.resolve(__dirname, '../src');
const 模块名 = ['界面语法', '词法分析', '语法分析', '字节码编译器', '虚拟机', '标准库'];

const 模块条目 = 模块名.map(function (名) {
  const 源码 = fs.readFileSync(path.join(源目录, 名 + '.js'), 'utf8');
  return "    './src/" + 名 + "': function (module, exports, require, __dirname, __filename) {\n" + 源码 + "\n    },";
}).join('\n');

const 核心 = fs.readFileSync(path.join(__dirname, 'runtime', 'runtime-core.js'), 'utf8');
if (核心.indexOf('/*__MODULES__*/') < 0) throw new Error('runtime-core.js 缺少模块注入点');
const 产出 = 核心.replace('/*__MODULES__*/', 模块条目);

const dist = path.join(__dirname, 'dist');
fs.mkdirSync(dist, { recursive: true });
const 输出文件 = path.join(dist, 'runtime-bundle.js');
fs.writeFileSync(输出文件, 产出, 'utf8');
console.log('已生成', 输出文件, (产出.length / 1024).toFixed(1) + ' KB');