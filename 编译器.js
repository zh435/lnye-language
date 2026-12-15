#!/usr/bin/env node
/**
 * LNYE 编译器 v0.2（命令行版）
 * ---------------------------------------------------------
 * 归属：LAIN 玲音集团 · 领樾科技
 * 核心逻辑在同目录 核心.js，本文件只负责读写文件和打印结果
 *
 * 用法：
 *   node 编译器.js                    编译 示例.lnye → 生成结果.html
 *   node 编译器.js 源码.lnye          指定源码
 *   node 编译器.js 源码.lnye 输出文件  指定输出
 *
 * 前端源码（含 <页面> 等标签）→ 输出 .html
 * 后端源码（含 服务 { }）     → 输出 .js，用 node 启动
 *
 * 想要图形界面：双击 编辑器.html
 */

const fs = require('fs');
const path = require('path');
const { 编译, 编译错误 } = require('./核心.js');

function 主程序() {
  const 源码路径 = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.join(__dirname, '示例.lnye');
  let 输出路径 = process.argv[3] ? path.resolve(process.argv[3]) : '';

  if (!fs.existsSync(源码路径)) {
    console.error(`找不到源码文件：${源码路径}`);
    process.exit(1);
  }

  const 源码 = fs.readFileSync(源码路径, 'utf8');
  const 基础名 = path.basename(源码路径, '.lnye');

  try {
    const 结果 = 编译(源码, { 标题: 基础名 + ' · LNYE' });

    if (!输出路径) {
      输出路径 = path.join(path.dirname(源码路径), 结果.类型 === '后端' ? '服务.js' : '生成结果.html');
    }

    const 内容 = 结果.类型 === '后端' ? 结果.代码 : 结果.html;
    fs.writeFileSync(输出路径, 内容, 'utf8');

    console.log('');
    console.log(`  ✅ LNYE 编译成功（${结果.类型 === '后端' ? '后端服务' : '前端页面'}）`);
    console.log('  ------------------------------------');
    console.log(`  源码：${path.basename(源码路径)}`);
    console.log(`  输出：${path.basename(输出路径)}`);
    console.log(`  token：${结果.token数}  节点：${结果.node数}  耗时：${结果.耗时}ms`);
    console.log('  ------------------------------------');
    if (结果.类型 === '后端') {
      console.log(`  启动服务：node "${path.basename(输出路径)}"`);
    }
    console.log('');
  } catch (e) {
    if (e instanceof 编译错误) {
      console.error('');
      console.error(`  ❌ 编译失败：第 ${e.行} 行，第 ${e.列} 列`);
      console.error(`     ${e.信息}`);
      console.error('');
      const 行数组 = 源码.split('\n');
      if (行数组[e.行 - 1] !== undefined) {
        console.error(`     ${e.行} | ${行数组[e.行 - 1]}`);
        console.error(`     ${' '.repeat(String(e.行).length)} | ${' '.repeat(Math.max(0, e.列 - 1))}^`);
      }
      console.error('');
      process.exit(1);
    }
    throw e;
  }
}

主程序();