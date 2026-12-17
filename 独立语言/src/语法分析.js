'use strict';
/* 玲语言 · 语法分析器：token 流 → AST（抽象语法树）。
   v1.1 新增 #lnye 引号块界面声明：界面块 token → 界面表 AST → 注册界面(...) 调用。 */

const { 解析界面块, 描述转语句AST } = require('./界面语法');

class 语法错误 extends Error {
  constructor(信息, 行) { super(信息); this.name = '语法错误'; this.行 = 行; }
}

class 解析器 {
  constructor(tokens) {
    this.toks = tokens;
    this.p = 0;
  }
  当前() { return this.toks[this.p]; }
  看(偏) { return this.toks[this.p + (偏 || 0)] || this.toks[this.toks.length - 1]; }
  是符号(值, 偏) { const t = this.看(偏 || 0); return t.类型 === '符号' && t.值 === 值; }
  是关键字(值, 偏) { const t = this.看(偏 || 0); return t.类型 === '关键字' && t.值 === 值; }
  是换行() { return this.当前().类型 === '换行'; }
  是尾() { return this.当前().类型 === '结束'; }
  吃() { return this.toks[this.p++]; }
  跳过换行() { while (this.是换行()) this.p++; }
  错误(信息, tok) {
    tok = tok || this.当前();
    throw new 语法错误('第 ' + tok.行 + ' 行：' + 信息 + '（附近是「' + tok.值 + '」）', tok.行);
  }
  期望符号(值) {
    const t = this.当前();
    if (t.类型 === '符号' && t.值 === 值) return this.吃();
    this.错误('这里应该是「' + 值 + '」', t);
  }
  期望关键字(值) {
    const t = this.当前();
    if (t.类型 === '关键字' && t.值 === 值) return this.吃();
    this.错误('这里应该是关键字「' + 值 + '」', t);
  }
  期望标识符() {
    const t = this.当前();
    if (t.类型 === '标识符') return this.吃().值;
    // 允许把非保留字的关键字误用时报清楚
    this.错误('这里应该是一个名字（变量名/函数名）', t);
  }

  解析程序() {
    const 语句 = this.解析语句列表(null);
    if (!this.是尾()) this.错误('多出来的内容', this.当前());
    return { 类型: '程序', 语句 };
  }

  解析语句列表(结束词集) {
    const 出 = [];
    while (true) {
      this.跳过换行();
      const t = this.当前();
      if (t.类型 === '结束') break;
      if (结束词集 && t.类型 === '关键字' && 结束词集.has(t.值)) break;
      if (t.类型 === '关键字' && (t.值 === '结束' || t.值 === '否则' || t.值 === '否则如果' || t.值 === '捕获')) {
        this.错误('「' + t.值 + '」对不上前面的开头', t);
      }
      出.push(this.解析语句());
    }
    return 出;
  }

  解析语句() {
    const t = this.当前();
    // #lnye（…）界面声明块：整块解析成 注册界面({...}) 表达式语句
    if (t.类型 === '界面块') {
      this.吃();
      const 描述 = 解析界面块(t.值, t.行);
      return 描述转语句AST(描述);
    }
    if (t.类型 === '关键字') {
      switch (t.值) {
        case '定义': case '常量': return this.解析定义();
        case '如果': return this.解析如果();
        case '当': return this.解析当();
        case '循环': return this.解析循环();
        case '遍历': return this.解析遍历();
        case '函数': return this.解析函数();
        case '返回': return this.解析返回();
        case '跳出': this.吃(); return { 类型: '跳出语句', 行: t.行 };
        case '继续': this.吃(); return { 类型: '继续语句', 行: t.行 };
        case '尝试': return this.解析尝试();
      }
    }
    // 表达式语句 / 赋值语句
    const 左 = this.解析表达式();
    if (this.是符号('=')) {
      this.吃();
      this.跳过换行(); // 允许 =
      if (左.类型 !== '标识符' && 左.类型 !== '索引' && 左.类型 !== '成员') {
        this.错误('赋值号左边必须是变量、数组元素或表的字段', t);
      }
      const 右 = this.解析表达式();
      return { 类型: '赋值语句', 目标: 左, 值: 右, 行: t.行 };
    }
    return { 类型: '表达式语句', 表达式: 左, 行: t.行 };
  }

  解析定义() {
    const 头 = this.吃();
    const 常量 = 头.值 === '常量';
    const 名 = this.期望标识符();
    let 值 = null;
    if (this.是符号('=')) { this.吃(); this.跳过换行(); 值 = this.解析表达式(); }
    return { 类型: '定义语句', 名, 值, 常量, 行: 头.行 };
  }

  解析如果() {
    const 头 = this.吃();
    const 分支 = [];
    let 条件 = this.解析表达式();
    this.期望关键字('那么');
    this.跳过换行();
    let 体 = this.解析语句列表(new Set(['否则如果', '否则', '结束']));
    分支.push({ 条件, 体 });
    while (this.是关键字('否则如果')) {
      this.吃();
      条件 = this.解析表达式();
      this.期望关键字('那么');
      this.跳过换行();
      体 = this.解析语句列表(new Set(['否则如果', '否则', '结束']));
      分支.push({ 条件, 体 });
    }
    let 否则体 = null;
    if (this.是关键字('否则')) {
      this.吃();
      this.跳过换行();
      否则体 = this.解析语句列表(new Set(['结束']));
    }
    this.期望关键字('结束');
    return { 类型: '如果语句', 分支, 否则体, 行: 头.行 };
  }

  解析当() {
    const 头 = this.吃();
    const 条件 = this.解析表达式();
    this.期望关键字('循环');
    this.跳过换行();
    const 体 = this.解析语句列表(new Set(['结束']));
    this.期望关键字('结束');
    return { 类型: '当语句', 条件, 体, 行: 头.行 };
  }

  解析循环() {
    const 头 = this.吃();
    const 变量 = this.期望标识符();
    this.期望关键字('从');
    const 起 = this.解析表达式();
    this.期望关键字('到');
    const 止 = this.解析表达式();
    let 步长 = null;
    if (this.是关键字('步长')) { this.吃(); 步长 = this.解析表达式(); }
    this.跳过换行();
    const 体 = this.解析语句列表(new Set(['结束']));
    this.期望关键字('结束');
    return { 类型: '循环语句', 变量, 起, 止, 步长, 体, 行: 头.行 };
  }

  解析遍历() {
    const 头 = this.吃();
    const 变量 = this.期望标识符();
    this.期望关键字('在');
    const 被遍历 = this.解析表达式();
    this.期望关键字('中');
    this.跳过换行();
    const 体 = this.解析语句列表(new Set(['结束']));
    this.期望关键字('结束');
    return { 类型: '遍历语句', 变量, 被遍历, 体, 行: 头.行 };
  }

  解析函数() {
    const 头 = this.吃();
    const 名 = this.期望标识符();
    this.期望符号('(');
    const 参数 = [];
    if (!this.是符号(')')) {
      while (true) {
        参数.push(this.期望标识符());
        if (this.是符号(',')) { this.吃(); continue; }
        break;
      }
    }
    this.期望符号(')');
    this.跳过换行();
    const 体 = this.解析语句列表(new Set(['结束']));
    this.期望关键字('结束');
    return { 类型: '函数语句', 名, 参数, 体, 行: 头.行 };
  }

  解析返回() {
    const 头 = this.吃();
    const t = this.当前();
    const 空返回 = t.类型 === '换行' || t.类型 === '结束'
      || (t.类型 === '关键字' && (t.值 === '结束' || t.值 === '否则' || t.值 === '否则如果' || t.值 === '捕获'));
    if (空返回) return { 类型: '返回语句', 值: null, 行: 头.行 };
    return { 类型: '返回语句', 值: this.解析表达式(), 行: 头.行 };
  }

  解析尝试() {
    const 头 = this.吃();
    this.跳过换行();
    const 体 = this.解析语句列表(new Set(['捕获']));
    this.期望关键字('捕获');
    const 错误名 = this.期望标识符();
    this.跳过换行();
    const 捕获体 = this.解析语句列表(new Set(['结束']));
    this.期望关键字('结束');
    return { 类型: '尝试语句', 体, 错误名, 捕获体, 行: 头.行 };
  }

  /* ---------------- 表达式 ---------------- */
  解析表达式() { return this.解析或(); }

  解析或() {
    let 左 = this.解析与();
    while (this.是关键字('或') || this.是关键字('或者') || this.是符号('||')) {
      const op = this.吃();
      左 = { 类型: '二元', 运算符: '或', 左, 右: this.解析与(), 行: op.行 };
    }
    return 左;
  }
  解析与() {
    let 左 = this.解析比较();
    while (this.是关键字('与') || this.是关键字('且') || this.是关键字('并且') || this.是符号('&&')) {
      const op = this.吃();
      左 = { 类型: '二元', 运算符: '与', 左, 右: this.解析比较(), 行: op.行 };
    }
    return 左;
  }
  解析比较() {
    let 左 = this.解析加减();
    const 表 = ['==', '!=', '<', '<=', '>', '>='];
    while (this.当前().类型 === '符号' && 表.indexOf(this.当前().值) >= 0) {
      const op = this.吃();
      左 = { 类型: '二元', 运算符: op.值, 左, 右: this.解析加减(), 行: op.行 };
    }
    return 左;
  }
  解析加减() {
    let 左 = this.解析乘除();
    while (this.是符号('+') || this.是符号('-')) {
      const op = this.吃();
      左 = { 类型: '二元', 运算符: op.值, 左, 右: this.解析乘除(), 行: op.行 };
    }
    return 左;
  }
  解析乘除() {
    let 左 = this.解析幂();
    while (this.是符号('*') || this.是符号('/') || this.是符号('%')) {
      const op = this.吃();
      左 = { 类型: '二元', 运算符: op.值, 左, 右: this.解析幂(), 行: op.行 };
    }
    return 左;
  }
  解析幂() {
    const 左 = this.解析一元();
    if (this.是符号('**')) {
      const op = this.吃();
      return { 类型: '二元', 运算符: '**', 左, 右: this.解析幂(), 行: op.行 };
    }
    return 左;
  }
  解析一元() {
    const t = this.当前();
    if (this.是符号('-') || this.是符号('!') || this.是关键字('非')) {
      this.吃();
      const 运算 = t.值 === '非' ? '非' : t.值 === '!' ? '非' : '负';
      return { 类型: '一元', 运算符: 运算, 参数: this.解析一元(), 行: t.行 };
    }
    return this.解析后缀();
  }
  解析后缀() {
    let 基 = this.解析基本();
    while (true) {
      if (this.是符号('(')) {
        const op = this.吃();
        const 参数 = [];
        this.跳过换行();
        if (!this.是符号(')')) {
          while (true) {
            this.跳过换行();
            参数.push(this.解析表达式());
            this.跳过换行();
            if (this.是符号(',')) { this.吃(); continue; }
            break;
          }
        }
        this.期望符号(')');
        基 = { 类型: '调用', 被调: 基, 参数, 行: op.行 };
        continue;
      }
      if (this.是符号('.')) {
        this.吃();
        const 名 = this.期望标识符();
        基 = { 类型: '成员', 对象: 基, 属性: 名, 行: 基.行 };
        continue;
      }
      if (this.是符号('[')) {
        const op = this.吃();
        const 索引 = this.解析表达式();
        this.期望符号(']');
        基 = { 类型: '索引', 对象: 基, 索引, 行: op.行 };
        continue;
      }
      break;
    }
    return 基;
  }
  解析基本() {
    const t = this.当前();
    if (t.类型 === '数字') { this.吃(); return { 类型: '数字', 值: t.值, 行: t.行 }; }
    if (t.类型 === '文本') { this.吃(); return { 类型: '文本', 值: t.值, 行: t.行 }; }
    if (t.类型 === '标识符') { this.吃(); return { 类型: '标识符', 名: t.值, 行: t.行 }; }
    if (t.类型 === '关键字') {
      if (t.值 === '真') { this.吃(); return { 类型: '布尔', 值: true, 行: t.行 }; }
      if (t.值 === '假') { this.吃(); return { 类型: '布尔', 值: false, 行: t.行 }; }
      if (t.值 === '空') { this.吃(); return { 类型: '空', 行: t.行 }; }
    }
    if (t.类型 === '符号' && t.值 === '(') {
      this.吃();
      const e = this.解析表达式();
      this.期望符号(')');
      return e;
    }
    if (t.类型 === '符号' && t.值 === '[') {
      this.吃();
      const 元素 = [];
      this.跳过换行();
      if (!this.是符号(']')) {
        while (true) {
          this.跳过换行();
          元素.push(this.解析表达式());
          this.跳过换行();
          if (this.是符号(',')) { this.吃(); continue; }
          break;
        }
      }
      this.期望符号(']');
      return { 类型: '数组字面量', 元素, 行: t.行 };
    }
    if (t.类型 === '符号' && t.值 === '{') {
      this.吃();
      const 键 = [], 值 = [];
      this.跳过换行();
      if (!this.是符号('}')) {
        while (true) {
          this.跳过换行();
          const k = this.当前();
          let 键值;
          if (k.类型 === '文本' || k.类型 === '标识符') { 键值 = String(k.值); this.吃(); }
          else if (k.类型 === '数字') { 键值 = String(k.值); this.吃(); }
          else this.错误('表的键必须是文字或名字', k);
          this.期望符号(':');
          const v = this.解析表达式();
          键.push(键值); 值.push(v);
          this.跳过换行();
          if (this.是符号(',')) { this.吃(); continue; }
          break;
        }
      }
      this.期望符号('}');
      return { 类型: '表字面量', 键, 值, 行: t.行 };
    }
    this.错误('这里应该是一个值（数字、文本、变量、表达式…）', t);
  }
}

function 语法分析(tokens) {
  return new 解析器(tokens).解析程序();
}

module.exports = { 语法分析, 解析器, 语法错误 };