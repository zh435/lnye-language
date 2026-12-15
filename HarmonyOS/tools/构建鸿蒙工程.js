#!/usr/bin/env node
/**
 * 构建鸿蒙工程
 * 用法（在仓库根目录执行）：
 *   node HarmonyOS/tools/构建鸿蒙工程.js HarmonyOS/tools/示例.lnye ./生成工程 "我的鸿蒙应用"
 * 也可在 HarmonyOS/tools/ 目录内：node 构建鸿蒙工程.js 示例.lnye ./生成工程 "我的鸿蒙应用"
 *
 * 输出：一个可以直接用 DevEco Studio 打开的完整工程目录。
 */
const fs = require('fs');
const path = require('path');
const { 编译鸿蒙 } = require('../../核心.js');

const 参数 = process.argv.slice(2);
if (!参数.length) {
  console.log('用法：node 构建鸿蒙工程.js <输入.lnye> [输出目录] [应用名] [页面名]');
  process.exit(1);
}

const 输入 = path.resolve(参数[0]);
if (!fs.existsSync(输入)) {
  console.error('找不到文件：' + 输入);
  process.exit(1);
}

const 基名 = path.basename(输入).replace(/\.[^.]+$/, '');
const 输出目录 = path.resolve(参数[1] || ('./鸿蒙工程_' + 基名));
const 应用名 = 参数[2] || (基名 + ' · 鸿蒙');
const 页面名 = 参数[3] || 'Index';

const 源码 = fs.readFileSync(输入, 'utf8');
const 结果 = 编译鸿蒙(源码, { 应用名: 应用名, 页面名: 页面名, 标题: 应用名 });

for (const 文件 of 结果.文件) {
  const 目标 = path.join(输出目录, 文件.路径);
  fs.mkdirSync(path.dirname(目标), { recursive: true });
  if (文件.base64) fs.writeFileSync(目标, Buffer.from(文件.base64, 'base64'));
  else fs.writeFileSync(目标, 文件.文本, 'utf8');
}

console.log('');
console.log('  ✅ 鸿蒙工程已生成');
console.log('  目录：' + 输出目录);
console.log('  文件：' + 结果.文件.length + ' 个，节点 ' + 结果.node数 + '，耗时 ' + 结果.耗时 + 'ms');
if (结果.媒体.length) {
  console.log('  本地图片（记得拷进 entry/src/main/resources/base/media）：');
  结果.媒体.forEach(function (m) { console.log('    ' + m.原路径 + ' → ' + m.资源名 + '.png'); });
}
if (结果.警告.length) {
  console.log('  未映射 / 注意：');
  结果.警告.forEach(function (w) { console.log('    - ' + w); });
}
console.log('  下一步：DevEco Studio → Open → 选上面这个目录 → 自动签名 → Run');
console.log('');