#!/usr/bin/env node
/**
 * LNYE 鸿蒙编译器 v1.0.2（命令行版）
 * ---------------------------------------------------------
 * 归属：LAIN 玲音集团 · 领樾科技
 * 唯一目标：鸿蒙 ArkTS / ArkUI（.ets + 完整 DevEco 工程）
 *
 * 用法：
 *   node 编译器.js                       编译 鸿蒙/示例.lnye → ./鸿蒙工程_示例
 *   node 编译器.js 源码.lnye              指定源码
 *   node 编译器.js 源码.lnye 输出目录 应用名 页面名
 */
const fs = require('fs');
const path = require('path');
const { 编译鸿蒙, 编译错误 } = require('./核心.js');

function 主程序() {
  const 源码路径 = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, 'HarmonyOS', 'tools', '示例.lnye');
  if (!fs.existsSync(源码路径)) { console.error(`找不到源码文件：${源码路径}`); process.exit(1); }
  const 基名 = path.basename(源码路径, '.lnye');
  const 输出目录 = path.resolve(process.argv[3] || ('./鸿蒙工程_' + 基名));
  const 应用名 = process.argv[4] || (基名 + ' · 鸿蒙');
  const 页面名 = process.argv[5] || 'Index';
  const 源码 = fs.readFileSync(源码路径, 'utf8');
  try {
    const 结果 = 编译鸿蒙(源码, { 应用名: 应用名, 页面名: 页面名 });
    for (const 文件 of 结果.文件) {
      const 目标 = path.join(输出目录, 文件.路径);
      fs.mkdirSync(path.dirname(目标), { recursive: true });
      if (文件.base64) fs.writeFileSync(目标, Buffer.from(文件.base64, 'base64'));
      else fs.writeFileSync(目标, 文件.文本, 'utf8');
    }
    console.log('');
    console.log('  ✅ LNYE 鸿蒙编译成功（ArkTS / ArkUI 工程）');
    console.log('  ------------------------------------');
    console.log(`  源码：${path.basename(源码路径)}`);
    console.log(`  工程：${输出目录}（${结果.文件.length} 个文件）`);
    console.log(`  token：${结果.token数}  节点：${结果.node数}  耗时：${结果.耗时}ms`);
    if (结果.媒体.length) {
      console.log('  本地图片（已放占位图，按下面的名字用原图覆盖 entry/src/main/resources/base/media/ 里的文件）：');
      结果.媒体.forEach((m) => console.log(`    ${m.原路径} → ${m.资源名}.png`));
    }
    if (结果.警告.length) { console.log('  未映射 / 注意：'); 结果.警告.forEach((w) => console.log(`    - ${w}`)); }
    console.log('  ------------------------------------');
    console.log('  下一步：DevEco Studio → File → Open → 选上面的工程目录 → 自动签名 → Run');
    console.log('');
  } catch (e) {
    if (e instanceof 编译错误 || (e && e.信息)) {
      console.error(`\n  ❌ 编译失败${e.行 ? `：第 ${e.行} 行，第 ${e.列} 列` : ''}`);
      console.error(`     ${e.信息}`);
      const 行数组 = 源码.split('\n');
      if (e.行 && 行数组[e.行 - 1] !== undefined) {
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
