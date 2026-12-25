'use strict';
/* 玲语言 · 词法分析器（独立版 v1.1）
   把 .ly 源码切成 token 流：关键字 / 标识符 / 数字 / 文本 / 符号 / 换行 / 结束。
   v1.1 新增：#lnye（…）中文引号块界面声明，整块切成一个「界面块」token 交给语法层。 */

const { 提取界面块 } = require('./界面语法');

const 关键字表 = new Set([
  '定义', '常量',
  '如果', '那么', '否则如果', '否则', '结束',
  '当', '循环', '从', '到', '步长',
  '遍历', '在', '中',
  '函数', '返回', '跳出', '继续',
  '尝试', '捕获',
  '真', '假', '空',
  '与', '或', '非', '且', '并且', '或者'
]);

// 按长度从长到短匹配，避免 == 被拆成 = =
const 符号表 = ['**', '==', '!=', '<=', '>=', '&&', '||', '+', '-', '*', '/', '%', '<', '>', '=', '(', ')', '[', ']', '{', '}', ',', ':', '.', '!'];
const 成对开括号 = new Set(['(', '[', '{']);
const 成对闭括号 = new Set([')', ']', '}']);

function 是字母(c) { return /[\p{L}_]/u.test(c); }
function 是字母数字(c) { return /[\p{L}\p{N}_$]/u.test(c); }
function 是数字(c) { return c >= '0' && c <= '9'; }

class 词法错误 extends Error {
  constructor(信息, 行) { super(信息); this.name = '词法错误'; this.行 = 行; }
}

function 词法分析(源) {
  源 = String(源).replace(/^\uFEFF/, '');
  const 出 = [];
  const n = 源.length;
  let i = 0, 行 = 1, 括号深 = 0;

  function 加(类型, 值, 行号) { 出.push({ 类型, 值, 行: 行号 == null ? 行 : 行号 }); }

  while (i < n) {
    const c = 源[i];

    if (c === '\n') {
      行++; i++;
      if (括号深 === 0) {
        const 末 = 出[出.length - 1];
        if (!末 || 末.类型 !== '换行') 加('换行', '\n');
      }
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }

    // #lnye（…）界面声明块：整块提取为一个 token（块内的中文引号/括号不参与主词法）
    if (c === '#') {
      const 块 = 提取界面块(源, i, 行);
      if (块) {
        加('界面块', 块.内容, 行);
        行 = 块.结束行;
        i = 块.结束索引 + 1;
        continue;
      }
    }

    // 注释：# 或 // 到行尾
    if (c === '#' || (c === '/' && 源[i + 1] === '/')) {
      while (i < n && 源[i] !== '\n') i++;
      continue;
    }

    // 文本字面量（ASCII 引号 + 中文弯引号 “ ” ‘ ’ 都支持）
    if (c === '"' || c === "'" || c === '“' || c === '‘') {
      const 引号 = c;
      const 闭合引号 = (c === '“') ? '”' : (c === '‘') ? '’' : c;
      const 起始行 = 行; i++;
      let 文 = '', 闭合 = false;
      while (i < n) {
        const d = 源[i];
        if (d === '\\') {
          i++;
          if (i >= n) break;
          const e = 源[i];
          if (e === 'n') 文 += '\n';
          else if (e === 'r') 文 += '\r';
          else if (e === 't') 文 += '\t';
          else if (e === '0') 文 += '\0';
          else if (e === '\\') 文 += '\\';
          else if (e === '"') 文 += '"';
          else if (e === "'") 文 += "'";
          else if (e === 'u') {
            const h = 源.slice(i + 1, i + 5);
            if (/^[0-9a-fA-F]{4}$/.test(h)) { 文 += String.fromCharCode(parseInt(h, 16)); i += 4; }
            else 文 += 'u';
          } else 文 += e;
          i++;
          continue;
        }
        if (d === 闭合引号) { 闭合 = true; i++; break; }
        if (d === '\n') { 行++; }
        文 += d; i++;
      }
      if (!闭合) throw new 词法错误('第 ' + 起始行 + ' 行的文本没有用引号收尾', 起始行);
      加('文本', 文, 起始行);
      continue;
    }

    // 数字字面量（支持 0x 十六进制）
    if (c === '0' && (源[i + 1] === 'x' || 源[i + 1] === 'X') && /[0-9a-fA-F]/.test(源[i + 2] || '')) {
      const 起点 = i; i += 2;
      while (i < n && /[0-9a-fA-F]/.test(源[i])) i++;
      const 原文 = 源.slice(起点, i);
      const 值 = parseInt(原文.slice(2), 16);
      if (!isFinite(值)) throw new 词法错误('第 ' + 行 + ' 行的十六进制数字写错了：' + 原文, 行);
      加('数字', 值);
      continue;
    }
    if (是数字(c) || (c === '.' && 是数字(源[i + 1] || ''))) {
      const 起点 = i;
      while (i < n && 是数字(源[i])) i++;
      if (源[i] === '.' && 是数字(源[i + 1] || '')) { i++; while (i < n && 是数字(源[i])) i++; }
      if (源[i] === 'e' || 源[i] === 'E') {
        let j = i + 1; if (源[j] === '+' || 源[j] === '-') j++;
        if (是数字(源[j] || '')) { i = j; while (i < n && 是数字(源[i])) i++; }
      }
      const 原文 = 源.slice(起点, i);
      const 值 = Number(原文);
      if (!isFinite(值)) throw new 词法错误('第 ' + 行 + ' 行的数字写错了：' + 原文, 行);
      加('数字', 值);
      continue;
    }

    // 标识符 / 关键字
    if (是字母(c)) {
      const 起点 = i; i++;
      while (i < n && 是字母数字(源[i])) i++;
      const 名 = 源.slice(起点, i);
      if (关键字表.has(名)) 加('关键字', 名);
      else 加('标识符', 名);
      continue;
    }

    // 符号
    let 命中 = null;
    for (const s of 符号表) {
      if (源.startsWith(s, i)) { 命中 = s; break; }
    }
    if (命中) {
      if (成对开括号.has(命中)) 括号深++;
      else if (成对闭括号.has(命中)) 括号深 = Math.max(0, 括号深 - 1);
      加('符号', 命中);
      i += 命中.length;
      continue;
    }

    throw new 词法错误('第 ' + 行 + ' 行出现看不懂的字符：「' + c + '」', 行);
  }

  出.push({ 类型: '结束', 值: '<文件结尾>', 行 });
  return 出;
}

module.exports = { 词法分析, 词法错误, 关键字表 };