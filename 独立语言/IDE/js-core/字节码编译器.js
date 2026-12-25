'use strict';
/* 玲语言 · 字节码编译器：AST → 栈式虚拟机字节码（.lyc）。
   一个前端、一条字节码：运行时不经过任何其他语言源码，由内置虚拟机直接执行。 */


/* ---------- 返回路径分析（v1.4.11 回灌） ---------- */
function 有值返回(语句们) {
  for (const 语 of 语句们 || []) {
    if (语.类型 === '返回语句') { if (语.值) return true; continue; }
    if (语.类型 === '如果语句') {
      for (const 枝 of 语.分支) if (有值返回(枝.体)) return true;
      if (语.否则体 && 有值返回(语.否则体)) return true;
    } else if (语.类型 === '当语句') { if (有值返回(语.体)) return true; }
    else if (语.类型 === '循环语句') { if (有值返回(语.体)) return true; }
    else if (语.类型 === '遍历语句') { if (有值返回(语.体)) return true; }
    else if (语.类型 === '尝试语句') { if (有值返回(语.体) || 有值返回(语.捕获体)) return true; }
  }
  return false;
}

function 一定返回(语句们) {
  for (const 语 of 语句们 || []) {
    if (语.类型 === '返回语句') return true;
    if (语.类型 === '如果语句') {
      const 全枝 = 语.分支.every(枝 => 一定返回(枝.体));
      if (全枝 && 语.否则体 && 一定返回(语.否则体)) return true;
    } else if (语.类型 === '尝试语句') {
      if (一定返回(语.体) && 一定返回(语.捕获体)) return true;
    } else if (语.类型 === '当语句') {
      if (语.条件 && 语.条件.类型 === '布尔' && 语.条件.值 === true && 一定返回(语.体)) return true;
    }
  }
  return false;
}

class 编译错误 extends Error {
  constructor(信息, 行) { super(信息); this.name = '编译错误'; this.行 = 行; }
}

class 编译器 {
  constructor(内建名) {
    this.常量池 = [];
    this.常量索引 = new Map();
    this.全局名 = [];
    this.全局索引 = new Map();
    this.全局作用域 = new Map();
    this.函数列表 = [];
    this.主函数 = null;
    this.当前 = null;
    this.函数节点索引 = new Map();
    this.预声明 = new Map();   // 顶层 定义/常量 语句 → 全局作用域项（先声明，让函数体也能引用写在后面的全局变量）

    for (const 名 of (内建名 || [])) {
      if (this.全局索引.has(名)) continue;
      const 槽 = this.全局名.length;
      this.全局名.push(名);
      this.全局索引.set(名, 槽);
      this.全局作用域.set(名, { 类型: '全局', 槽, 只读: true });
    }
  }

  /* ---------- 常量池 ---------- */
  加常量(值) {
    let 键;
    if (值 === null) 键 = '空:';
    else 键 = typeof 值 + ':' + String(值);
    if (this.常量索引.has(键)) return this.常量索引.get(键);
    const i = this.常量池.length;
    this.常量池.push(值);
    this.常量索引.set(键, i);
    return i;
  }

  /* ---------- 作用域 ---------- */
  全局槽(名) {
    if (this.全局索引.has(名)) return this.全局索引.get(名);
    const 槽 = this.全局名.length;
    this.全局名.push(名);
    this.全局索引.set(名, 槽);
    return 槽;
  }
  查名(名, 行) {
    const ctx = this.当前;
    for (let i = ctx.作用域.length - 1; i >= 0; i--) {
      const e = ctx.作用域[i].get(名);
      if (e) return e;
    }
    // 局部没找到 → 全局作用域（函数里也能用全局变量/函数/内置名）
    {
      const e = this.全局作用域.get(名);
      if (e) return e;
    }
    throw new 编译错误('第 ' + 行 + ' 行：未定义的名字「' + 名 + '」（先用 定义 ' + 名 + ' = ... 声明，或检查有没有拼错）', 行);
  }
  声明变量(名, 行, 可只读) {
    const ctx = this.当前;
    const 只读 = !!可只读;
    // 顶层（不在任何代码块里）的 定义 → 全局变量；顶层某个 如果/循环/尝试 块里的 定义 → 主程序帧的局部变量（块作用域）
    if (ctx.是主 && ctx.作用域.length <= 1) {
      if (this.全局作用域.has(名)) throw new 编译错误('第 ' + 行 + ' 行：名字「' + 名 + '」已经定义过了，换一个名字', 行);
      const 槽 = this.全局槽(名);
      const e = { 类型: '全局', 槽, 只读 };
      this.全局作用域.set(名, e);
      return e;
    }
    const 顶 = ctx.作用域[ctx.作用域.length - 1];
    if (顶.has(名)) throw new 编译错误('第 ' + 行 + ' 行：名字「' + 名 + '」在这一层已经定义过了', 行);
    const 槽 = ctx.局部数++;
    const e = { 类型: '局部', 槽, 只读 };
    顶.set(名, e);
    return e;
  }
  隐藏局部() {
    const ctx = this.当前;
    return ctx.局部数++;
  }
  压作用域() { this.当前.作用域.push(new Map()); }
  弹作用域() { this.当前.作用域.pop(); }

  /* ---------- 发射指令 ---------- */
  发(操作, 参数, 行) {
    const ctx = this.当前;
    const 位置 = ctx.代码.length;
    ctx.代码.push(参数 === undefined ? [操作] : [操作, 参数]);
    ctx.行表.push(行 == null ? 0 : 行);
    return 位置;
  }
  补(位置, 目标) { this.当前.代码[位置][1] = 目标; }
  这里() { return this.当前.代码.length; }

  /* ---------- 编译入口 ---------- */
  编译(程序, 来源名) {
    // 主函数上下文（顶层代码）
    this.主函数 = { 名: '<主程序>', 参数数: 0, 局部数: 0, 代码: [], 行表: [], 作用域: [], 循环栈: [], 是主: true };
    this.当前 = this.主函数;
    this.当前.作用域.push(this.全局作用域);
    // 把全局作用域当作主函数根作用域：定义直接进全局
    // 预扫描：顶层函数提升
    const 函数们 = [];
    for (const 语 of 程序.语句) {
      if (语.类型 !== '函数语句') continue;
      if (this.全局作用域.has(语.名)) throw new 编译错误('第 ' + 语.行 + ' 行：名字「' + 语.名 + '」已经定义过了，不能再用作函数名', 语.行);
      const 槽 = this.全局槽(语.名);
      this.全局作用域.set(语.名, { 类型: '全局', 槽, 只读: true });
      const 序号 = this.函数列表.length;
      this.函数节点索引.set(语, 序号);
      函数们.push(语);
      this.函数列表.push(null); // 占位
    }
    // 预声明顶层 定义/常量（按源码顺序），函数体里可以引用写在函数后面的全局变量
    for (const 语 of 程序.语句) {
      if (语.类型 !== '定义语句') continue;
      if (this.全局作用域.has(语.名)) throw new 编译错误('第 ' + 语.行 + ' 行：名字「' + 语.名 + '」已经定义过了，换一个名字', 语.行);
      const 槽 = this.全局槽(语.名);
      const e = { 类型: '全局', 槽, 只读: !!语.常量, 预声明: true };
      this.全局作用域.set(语.名, e);
      this.预声明.set(语, e);
    }
    // 编译所有函数体
    for (const 语 of 函数们) {
      const 序号 = this.函数节点索引.get(语);
      this.函数列表[序号] = this.编译函数(语, 序号);
    }
    // 主程序：先建函数闭包、放进全局槽
    this.当前 = this.主函数;
    for (const 语 of 函数们) {
      const 槽 = this.全局索引.get(语.名);
      this.发('建函数', this.函数节点索引.get(语), 语.行);
      this.发('存全局', 槽, 语.行);
    }
    for (const 语 of 程序.语句) {
      if (语.类型 === '函数语句') continue;
      this.编译语句(语);
    }
    this.发('结束程序', undefined, 0);
    this.主函数.作用域 = [];
    return {
      格式: 'LNYE-LY',
      版本: 1,
      来源: 来源名 || '未命名.ly',
      常量池: this.常量池,
      全局名: this.全局名,
      函数: this.函数列表,
      主函数: { 局部数: this.主函数.局部数, 代码: this.主函数.代码, 行表: this.主函数.行表 }
    };
  }

  编译函数(语, 序号) {
    const ctx = { 名: 语.名, 参数数: 语.参数.length, 局部数: 0, 代码: [], 行表: [], 作用域: [new Map()], 循环栈: [], 是主: false };
    this.当前 = ctx;
    for (const 参 of 语.参数) {
      const 顶 = ctx.作用域[0];
      if (顶.has(参)) throw new 编译错误('第 ' + 语.行 + ' 行：函数「' + 语.名 + '」的参数「' + 参 + '」重复了', 语.行);
      const 槽 = ctx.局部数++;
      顶.set(参, { 类型: '局部', 槽, 只读: false });
    }
    this.编译块(语.体);
    if (有值返回(语.体) && !一定返回(语.体)) {
      throw new 编译错误('第 ' + 语.行 + ' 行：函数「' + 语.名 + '」有分支可能不返回值（要么补上 返回 空，要么让每条路径都 返回）', 语.行);
    }
    // 隐式返回空
    this.发('载入常量', this.加常量(null), 语.行);
    this.发('返回', undefined, 语.行);
    return { 名: 语.名, 参数数: 语.参数.length, 局部数: ctx.局部数, 代码: ctx.代码, 行表: ctx.行表 };
  }

  编译块(语句们) {
    this.压作用域();
    for (const 语 of 语句们) this.编译语句(语);
    this.弹作用域();
  }

  编译语句(语) {
    const 行 = 语.行;
    switch (语.类型) {
      case '定义语句': {
        const e = this.预声明.get(语) || this.声明变量(语.名, 行, 语.常量);
        if (语.值) this.编译表达式(语.值); else this.发('载入常量', this.加常量(null), 行);
        this.发(e.类型 === '全局' ? '存全局' : '存局部', e.槽, 行);
        return;
      }
      case '赋值语句': {
        const 目标 = 语.目标;
        if (目标.类型 === '标识符') {
          const e = this.查名(目标.名, 行);
          if (e.只读) throw new 编译错误('第 ' + 行 + ' 行：「' + 目标.名 + '」是常量/内置名，不能重新赋值', 行);
          this.编译表达式(语.值);
          this.发(e.类型 === '全局' ? '存全局' : '存局部', e.槽, 行);
          return;
        }
        if (目标.类型 === '索引') {
          this.编译表达式(目标.对象);
          this.编译表达式(目标.索引);
          this.编译表达式(语.值);
          this.发('设索引', undefined, 行);
          this.发('弹出', undefined, 行);
          return;
        }
        if (目标.类型 === '成员') {
          this.编译表达式(目标.对象);
          this.编译表达式(语.值);
          this.发('设成员', 目标.属性, 行);
          this.发('弹出', undefined, 行);
          return;
        }
        throw new 编译错误('第 ' + 行 + ' 行：赋值左边不合法', 行);
      }
      case '表达式语句': {
        this.编译表达式(语.表达式);
        this.发('弹出', undefined, 行);
        return;
      }
      case '如果语句': {
        const 结束跳 = [];
        for (const 枝 of 语.分支) {
          this.编译表达式(枝.条件);
          const 假跳 = this.发('假则跳', 0, 行);
          this.编译块(枝.体);
          结束跳.push(this.发('跳转', 0, 行));
          this.补(假跳, this.这里());
        }
        if (语.否则体) this.编译块(语.否则体);
        const 终点 = this.这里();
        for (const p of 结束跳) this.补(p, 终点);
        return;
      }
      case '当语句': {
        const 起 = this.这里();
        this.编译表达式(语.条件);
        const 假跳 = this.发('假则跳', 0, 行);
        const 循环项 = { 跳出跳: [], 继续跳: [] };
        this.当前.循环栈.push(循环项);
        this.编译块(语.体);
        this.发('跳转', 起, 行);
        const 终 = this.这里();
        this.补(假跳, 终);
        for (const p of 循环项.继续跳) this.补(p, 起);
        for (const p of 循环项.跳出跳) this.补(p, 终);
        this.当前.循环栈.pop();
        return;
      }
      case '循环语句': {
        // 边界表达式在外层作用域求值，循环变量只活在循环自己的作用域内
        this.编译表达式(语.起);
        this.压作用域();
        const 变量项 = this.声明变量(语.变量, 行, false);
        const 限槽 = this.隐藏局部();
        const 步槽 = this.隐藏局部();
        this.发(变量项.类型 === '全局' ? '存全局' : '存局部', 变量项.槽, 行);
        this.编译表达式(语.止);
        this.发('存局部', 限槽, 行);
        if (语.步长) this.编译表达式(语.步长); else this.发('载入常量', this.加常量(1), 行);
        this.发('存局部', 步槽, 行);
        const 判断 = this.这里();
        this.发(变量项.类型 === '全局' ? '载入全局' : '载入局部', 变量项.槽, 行);
        this.发('载入局部', 限槽, 行);
        this.发('载入局部', 步槽, 行);
        this.发('范围判断', undefined, 行);
        const 假跳 = this.发('假则跳', 0, 行);
        const 循环项 = { 跳出跳: [], 继续跳: [] };
        this.当前.循环栈.push(循环项);
        this.编译块(语.体);
        const 加步 = this.这里();
        this.发(变量项.类型 === '全局' ? '载入全局' : '载入局部', 变量项.槽, 行);
        this.发('载入局部', 步槽, 行);
        this.发('加', undefined, 行);
        this.发(变量项.类型 === '全局' ? '存全局' : '存局部', 变量项.槽, 行);
        this.发('跳转', 判断, 行);
        const 终 = this.这里();
        this.补(假跳, 终);
        for (const p of 循环项.继续跳) this.补(p, 加步);
        for (const p of 循环项.跳出跳) this.补(p, 终);
        this.当前.循环栈.pop();
        this.弹作用域();
        return;
      }
      case '遍历语句': {
        const 列表槽 = this.隐藏局部();
        const 序槽 = this.隐藏局部();
        this.编译表达式(语.被遍历);
        this.发('迭代列表', undefined, 行);
        this.发('存局部', 列表槽, 行);
        this.发('载入常量', this.加常量(0), 行);
        this.发('存局部', 序槽, 行);
        this.压作用域();
        const 变量项 = this.声明变量(语.变量, 行, false);
        const 判断 = this.这里();
        this.发('载入局部', 序槽, 行);
        this.发('载入局部', 列表槽, 行);
        this.发('长度', undefined, 行);
        this.发('小于', undefined, 行);
        const 假跳 = this.发('假则跳', 0, 行);
        const 循环项 = { 跳出跳: [], 继续跳: [] };
        this.当前.循环栈.push(循环项);
        this.发('载入局部', 列表槽, 行);
        this.发('载入局部', 序槽, 行);
        this.发('取索引', undefined, 行);
        this.发(变量项.类型 === '全局' ? '存全局' : '存局部', 变量项.槽, 行);
        this.编译块(语.体);
        const 加一 = this.这里();
        this.发('载入局部', 序槽, 行);
        this.发('载入常量', this.加常量(1), 行);
        this.发('加', undefined, 行);
        this.发('存局部', 序槽, 行);
        this.发('跳转', 判断, 行);
        const 终 = this.这里();
        this.补(假跳, 终);
        for (const p of 循环项.继续跳) this.补(p, 加一);
        for (const p of 循环项.跳出跳) this.补(p, 终);
        this.当前.循环栈.pop();
        this.弹作用域();
        return;
      }
      case '返回语句': {
        if (语.值) this.编译表达式(语.值); else this.发('载入常量', this.加常量(null), 行);
        this.发('返回', undefined, 行);
        return;
      }
      case '跳出语句': {
        const 项 = this.当前.循环栈[this.当前.循环栈.length - 1];
        if (!项) throw new 编译错误('第 ' + 行 + ' 行：「跳出」只能写在循环里', 行);
        项.跳出跳.push(this.发('跳转', 0, 行));
        return;
      }
      case '继续语句': {
        const 项 = this.当前.循环栈[this.当前.循环栈.length - 1];
        if (!项) throw new 编译错误('第 ' + 行 + ' 行：「继续」只能写在循环里', 行);
        项.继续跳.push(this.发('跳转', 0, 行));
        return;
      }
      case '尝试语句': {
        const 压 = this.发('压异常', 0, 行);
        this.编译块(语.体);
        this.发('弹异常', undefined, 行);
        const 结束跳 = this.发('跳转', 0, 行);
        const 处理 = this.这里();
        this.补(压, 处理);
        // 栈顶是错误信息
        this.压作用域();
        const e = this.声明变量(语.错误名, 行, false);
        if (e.类型 === '局部') this.发('存局部', e.槽, 行);
        else this.发('存全局', e.槽, 行);
        for (const s of 语.捕获体) this.编译语句(s);
        this.弹作用域();
        this.补(结束跳, this.这里());
        return;
      }
      case '函数语句':
        throw new 编译错误('第 ' + 行 + ' 行：函数只能定义在最外层（不能写在别的函数或代码块里）', 行);
      default:
        throw new 编译错误('第 ' + 行 + ' 行：不认识的语句类型 ' + 语.类型, 行);
    }
  }

  编译表达式(e) {
    const 行 = e.行;
    switch (e.类型) {
      case '数字': case '文本': case '布尔':
        this.发('载入常量', this.加常量(e.值), 行); return;
      case '空':
        this.发('载入常量', this.加常量(null), 行); return;
      case '标识符': {
        const 项 = this.查名(e.名, 行);
        this.发(项.类型 === '全局' ? '载入全局' : '载入局部', 项.槽, 行); return;
      }
      case '一元': {
        this.编译表达式(e.参数);
        this.发(e.运算符 === '非' ? '非' : '负', undefined, 行); return;
      }
      case '二元': {
        if (e.运算符 === '与') {
          this.编译表达式(e.左);
          const 假跳 = this.发('假保留跳', 0, 行);
          this.编译表达式(e.右);
          this.补(假跳, this.这里()); return;
        }
        if (e.运算符 === '或') {
          this.编译表达式(e.左);
          const 真跳 = this.发('真保留跳', 0, 行);
          this.编译表达式(e.右);
          this.补(真跳, this.这里()); return;
        }
        this.编译表达式(e.左);
        this.编译表达式(e.右);
        const 表 = { '+': '加', '-': '减', '*': '乘', '/': '除', '%': '取余', '**': '幂', '==': '相等', '!=': '不等', '<': '小于', '<=': '小于等于', '>': '大于', '>=': '大于等于' };
        this.发(表[e.运算符], undefined, 行); return;
      }
      case '数组字面量': {
        for (const x of e.元素) this.编译表达式(x);
        this.发('建数组', e.元素.length, 行); return;
      }
      case '表字面量': {
        for (let i = 0; i < e.键.length; i++) {
          this.发('载入常量', this.加常量(e.键[i]), 行);
          this.编译表达式(e.值[i]);
        }
        this.发('建表', e.键.length, 行); return;
      }
      case '调用': {
        this.编译表达式(e.被调);
        for (const a of e.参数) this.编译表达式(a);
        this.发('调用', e.参数.length, 行); return;
      }
      case '成员': {
        this.编译表达式(e.对象);
        this.发('取成员', e.属性, 行); return;
      }
      case '索引': {
        this.编译表达式(e.对象);
        this.编译表达式(e.索引);
        this.发('取索引', undefined, 行); return;
      }
      default:
        throw new 编译错误('第 ' + 行 + ' 行：不认识的表达式 ' + e.类型, 行);
    }
  }
}

function 编译(ast, 内建名, 来源名) {
  return new 编译器(内建名).编译(ast, 来源名);
}

module.exports = { 编译, 编译器, 编译错误 };