'use strict';
/* 玲语言 · 栈式虚拟机：直接执行 .lyc 字节码。
   所有能力（文件/网络/内存/系统）都通过宿主标准库提供的函数对象暴露，虚拟机的指令本身只有计算与控制流。 */

class 运行时错误 extends Error {
  constructor(信息, 行, 函数名) {
    super(信息);
    this.name = '运行时错误';
    this.行 = 行;
    this.函数名 = 函数名;
  }
}

function 真值(v) {
  if (v === null || v === undefined) return false;
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
  if (typeof v === 'string') return v.length > 0;
  if (typeof v === 'boolean') return v;
  return true;
}

function 文本化(v) {
  if (v === null || v === undefined) return '空';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? '真' : '假';
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) return '[' + v.map(文本化).join(', ') + ']';
  if (v && v.__字节集__) return '<字节集 ' + v.长度 + ' 字节>';
  if (typeof v === 'function') return '<内置函数 ' + (v.名字 || '') + '>';
  if (v && v.__玲函数__ !== undefined) return '<函数>';
  if (typeof v === 'object') {
    const 键 = Object.keys(v);
    return '{' + 键.map(k => k + ': ' + 文本化(v[k])).join(', ') + '}';
  }
  return String(v);
}

function 是表(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && !v.__字节集__ && v.__玲函数__ === undefined && typeof v !== 'function' && Object.getPrototypeOf(v) === null;
}
function 是数字(v) { return typeof v === 'number' && !Number.isNaN(v); }

class 虚拟机 {
  constructor(字节码, 标准库) {
    this.码 = 字节码;
    this.标准库 = 标准库 || { 全局对象: {}, 名称: [] };
    this.全局 = [];
    this.栈 = [];
    this.帧 = [];
    this.最大调用深度 = 3000;
    this.已执行指令数 = 0;
  }

  初始化() {
    const 名称 = this.码.全局名 || [];
    const 池 = this.标准库.全局对象 || {};
    this.全局 = 名称.map(名 => (名 in 池 ? 池[名] : null));
  }

  // 供标准库宿主函数（如 界面.触发）在 JS 侧同步调用一个语言函数或内置 JS 函数。
  // 语言函数：压一个新帧并驱动同一份 单步 解释器，直到该帧返回；
  // 新帧内的 尝试-捕获 就地处理，未捕获的异常弹掉新帧后抛给外层主循环。
  调用函数值(被调, 参数) {
    参数 = Array.isArray(参数) ? 参数 : [];
    if (typeof 被调 === 'function') {
      return 被调.apply(null, 参数);
    }
    if (被调 && 被调.__玲函数__ !== undefined) {
      const 函数 = this.码.函数[被调.__玲函数__];
      if (!函数) throw new 运行时错误('无效的函数引用', 0, '');
      // 宿主回调专用（界面事件等）：按函数声明的形参数宽松适配——
      // 框架固定准备 (元素, 事件, 界面)，函数只声明几个就接几个；多传忽略、少传补空，
      // 这样 0 参的事件子程序也能直接绑定。普通语言调用仍走主循环的严格校验。
      if (this.帧.length >= this.最大调用深度) {
        throw new 运行时错误('调用层数太深（超过 ' + this.最大调用深度 + ' 层）', 0, 函数.名);
      }
      const 局部 = new Array(函数.局部数).fill(null);
      for (let i = 0; i < 函数.参数数; i++) {
        局部[i] = (i < 参数.length && 参数[i] !== undefined) ? 参数[i] : null;
      }
      const 新帧 = {
        函数名: 函数.名, 参数数: 函数.参数数, 局部数: 函数.局部数, 代码: 函数.代码, 行表: 函数.行表 || [],
        局部, pc: 0, 栈基: this.栈.length, 异常栈: []
      };
      const 基准深度 = this.帧.length; // 压入事件帧之前的帧深度（外层主帧在此深度）
      this.帧.push(新帧);
      // 只驱动本次压入的事件帧：它一旦返回（帧被弹出、深度回到基准）就立即停止，
      // 绝不能继续驱动外层主帧，否则会重入执行主程序后续指令。
      while (this.帧.length > 基准深度) {
        try {
          this._单步();
        } catch (err) {
          const fr = this.帧[this.帧.length - 1];
          // 事件帧内有 尝试-捕获：就地接住，继续执行
          if (fr && fr.异常栈 && fr.异常栈.length > 0) {
            const 项 = fr.异常栈.pop();
            this.栈.length = 项.栈深;
            fr.pc = 项.处理器;
            this.栈.push(err && err.message ? err.message : String(err));
            continue;
          }
          // 事件帧没有处理器：只弹掉本次压入的帧（保留外层主帧）、恢复栈，
          // 再抛给外层主循环的 处理异常，由外层 尝试-捕获 接管。
          while (this.帧.length > 基准深度) this.帧.pop();
          this.栈.length = 新帧.栈基;
          throw err;
        }
      }
      return this.栈.pop();
    }
    throw new 运行时错误('不能调用这个值：' + 文本化(被调), 0, '');
  }

  运行(参数数组) {
    this.初始化();
    if (this.标准库.设置参数) this.标准库.设置参数(参数数组 || []);
    // 把虚拟机自身注入标准库，供 界面.触发 等宿主函数同步回调语言函数
    if (this.标准库.绑定虚拟机) this.标准库.绑定虚拟机(this);
    const 主 = this.码.主函数;
    const 帧0 = {
      函数名: '<主程序>', 参数数: 0, 局部数: 主.局部数, 代码: 主.代码, 行表: 主.行表 || [],
      局部: new Array(主.局部数).fill(null), pc: 0, 栈基: 0, 异常栈: []
    };
    this.帧 = [帧0];
    this.栈 = [];

    const 码 = this.码;
    const 常量池 = 码.常量池;
    const 函数表 = 码.函数 || [];
    const 栈 = this.栈;
    const 虚拟机实例 = this;

    function 抛(信息) {
      const 当前帧 = 虚拟机实例.帧[虚拟机实例.帧.length - 1];
      const 行 = 当前帧 ? 当前帧.行表[当前帧.pc - 1] : 0;
      const 函数名 = 当前帧 ? 当前帧.函数名 : '';
      throw new 运行时错误(信息, 行, 函数名);
    }
    function 弹() { if (!栈.length) 抛('内部错误：栈为空'); return 栈.pop(); }
    function 要数字(v, 说明) {
      if (typeof v !== 'number' || Number.isNaN(v)) 抛(说明 + '需要数字，但拿到的是：' + 文本化(v));
      return v;
    }
    function 要整数(v, 说明) {
      if (typeof v !== 'number' || !Number.isInteger(v)) 抛(说明 + '需要整数，但拿到的是：' + 文本化(v));
      return v;
    }

    function 处理异常(err) {
      if (!(err instanceof 运行时错误)) {
        // 宿主标准库抛出的普通错误：包装成运行时错误（保留当前帧位置）
        const 当前帧 = 虚拟机实例.帧[虚拟机实例.帧.length - 1];
        const 行 = 当前帧 ? 当前帧.行表[当前帧.pc - 1] : 0;
        const 函数名 = 当前帧 ? 当前帧.函数名 : '';
        err = new 运行时错误(err && err.message ? err.message : String(err), 行, 函数名);
      }
      while (虚拟机实例.帧.length > 0) {
        const fr = 虚拟机实例.帧[虚拟机实例.帧.length - 1];
        if (fr.异常栈.length > 0) {
          const 项 = fr.异常栈.pop();
          栈.length = 项.栈深;
          fr.pc = 项.处理器;
          栈.push(err.message);
          return;
        }
        虚拟机实例.帧.pop();
        栈.length = fr.栈基;
      }
      throw err;
    }

    // 单步执行一条指令（不捕获异常；主循环与 调用函数值 共用同一份指令解释）
    const 单步 = () => {
      if (this.帧.length === 0) return;
      const fr = this.帧[this.帧.length - 1];
      if (fr.pc >= fr.代码.length) {
        // 函数末尾（正常不会发生，编译器会补 返回）
        this.帧.pop();
        栈.length = fr.栈基;
        栈.push(null);
        return;
      }
      const 指令 = fr.代码[fr.pc++];
      const op = 指令[0];
      const arg = 指令[1];
      this.已执行指令数++;
      switch (op) {
          case '载入常量': 栈.push(常量池[arg] === undefined ? null : 常量池[arg]); break;
          case '载入局部': 栈.push(fr.局部[arg] === undefined ? null : fr.局部[arg]); break;
          case '存局部': fr.局部[arg] = 弹(); break;
          case '载入全局': 栈.push(this.全局[arg] === undefined ? null : this.全局[arg]); break;
          case '存全局': this.全局[arg] = 弹(); break;
          case '弹出': 栈.pop(); break;

          case '加': {
            const b = 弹(), a = 弹();
            if (typeof a === 'number' && typeof b === 'number') 栈.push(a + b);
            else if (typeof a === 'string' || typeof b === 'string') 栈.push(文本化(a) + 文本化(b));
            else 抛('「+」两边要是数字或文本，拿到的是 ' + 文本化(a) + ' 和 ' + 文本化(b));
            break;
          }
          case '减': { const b = 要数字(弹(), '减法'); const a = 要数字(弹(), '减法'); 栈.push(a - b); break; }
          case '乘': { const b = 要数字(弹(), '乘法'); const a = 要数字(弹(), '乘法'); 栈.push(a * b); break; }
          case '除': {
            const b = 要数字(弹(), '除法'); const a = 要数字(弹(), '除法');
            if (b === 0) 抛('除数不能是 0');
            栈.push(a / b); break;
          }
          case '取余': {
            const b = 要数字(弹(), '取余'); const a = 要数字(弹(), '取余');
            if (b === 0) 抛('取余的除数不能是 0');
            栈.push(a % b); break;
          }
          case '幂': { const b = 要数字(弹(), '乘方'); const a = 要数字(弹(), '乘方'); 栈.push(Math.pow(a, b)); break; }
          case '负': { const a = 要数字(弹(), '负号'); 栈.push(-a); break; }
          case '非': 栈.push(!真值(弹())); break;

          case '相等': { const b = 弹(), a = 弹(); 栈.push(a === b); break; }
          case '不等': { const b = 弹(), a = 弹(); 栈.push(a !== b); break; }
          case '小于': { const b = 弹(), a = 弹(); 比较(a, b); 栈.push(a < b); break; }
          case '小于等于': { const b = 弹(), a = 弹(); 比较(a, b); 栈.push(a <= b); break; }
          case '大于': { const b = 弹(), a = 弹(); 比较(a, b); 栈.push(a > b); break; }
          case '大于等于': { const b = 弹(), a = 弹(); 比较(a, b); 栈.push(a >= b); break; }

          case '跳转': fr.pc = arg; break;
          case '假则跳': { const v = 弹(); if (!真值(v)) fr.pc = arg; break; }
          case '真则跳': { const v = 弹(); if (真值(v)) fr.pc = arg; break; }
          case '假保留跳': { const v = 栈[栈.length - 1]; if (!真值(v)) fr.pc = arg; else 栈.pop(); break; }
          case '真保留跳': { const v = 栈[栈.length - 1]; if (真值(v)) fr.pc = arg; else 栈.pop(); break; }

          case '建数组': {
            const n = arg;
            const 元 = 栈.splice(栈.length - n, n);
            栈.push(元);
            break;
          }
          case '建表': {
            const n = arg;
            const 项 = 栈.splice(栈.length - 2 * n, 2 * n);
            const o = Object.create(null);
            for (let i = 0; i < n; i++) o[文本化(项[2 * i])] = 项[2 * i + 1];
            栈.push(o);
            break;
          }
          case '取索引': {
            const 索 = 弹(), 对 = 弹();
            if (Array.isArray(对)) {
              const i = 要整数(索, '数组下标');
              if (i < 0 || i >= 对.length) 抛('数组下标越界：' + i + '（长度 ' + 对.length + '）');
              栈.push(对[i] === undefined ? null : 对[i]);
            } else if (typeof 对 === 'string') {
              const i = 要整数(索, '文本下标');
              const 字 = Array.from(对);
              if (i < 0 || i >= 字.length) 抛('文本下标越界：' + i + '（长度 ' + 字.length + '）');
              栈.push(字[i]);
            } else if (是表(对)) {
              const k = 文本化(索);
              栈.push(对[k] === undefined ? null : 对[k]);
            } else 抛('不能用 [] 取值：' + 文本化(对));
            break;
          }
          case '设索引': {
            const 值 = 弹(), 索 = 弹(), 对 = 弹();
            if (Array.isArray(对)) {
              const i = 要整数(索, '数组下标');
              if (i < 0 || i >= 对.length) 抛('数组下标越界：' + i + '（长度 ' + 对.length + '）');
              对[i] = 值;
            } else if (是表(对)) {
              对[文本化(索)] = 值;
            } else 抛('不能用 [] 赋值：' + 文本化(对));
            栈.push(值);
            break;
          }
          case '取成员': {
            const 对 = 弹();
            if (对 === null || 对 === undefined) 抛('对空值取成员「' + arg + '」');
            if (typeof 对 === 'object') {
              const v = 对[arg];
              栈.push(v === undefined ? null : v);
            } else if (typeof 对 === 'string' && arg === '长度') {
              栈.push(Array.from(对).length);
            } else 抛('不能取成员「' + arg + '」：' + 文本化(对));
            break;
          }
          case '设成员': {
            const 值 = 弹(), 对 = 弹();
            if (!是表(对)) 抛('不能给这个对象设置成员「' + arg + '」');
            对[arg] = 值;
            栈.push(值);
            break;
          }
          case '长度': {
            const v = 弹();
            if (Array.isArray(v)) 栈.push(v.length);
            else if (typeof v === 'string') 栈.push(Array.from(v).length);
            else if (v && v.__字节集__) 栈.push(v.长度);
            else if (是表(v)) 栈.push(Object.keys(v).length);
            else 抛('求长度需要数组、文本、表或字节集，拿到的是：' + 文本化(v));
            break;
          }
          case '迭代列表': {
            const v = 弹();
            if (Array.isArray(v)) 栈.push(v);
            else if (typeof v === 'string') 栈.push(Array.from(v));
            else if (v && v.__字节集__) 栈.push(Array.from(v.数据));
            else if (是表(v)) 栈.push(Object.keys(v));
            else 抛('遍历需要数组、文本、表或字节集，拿到的是：' + 文本化(v));
            break;
          }
          case '范围判断': {
            const 步 = 弹(), 止 = 弹(), 值 = 弹();
            要数字(值, '循环变量'); 要数字(止, '循环终点'); 要数字(步, '循环步长');
            栈.push(步 >= 0 ? 值 <= 止 : 值 >= 止);
            break;
          }
          case '压异常': {
            fr.异常栈.push({ 处理器: arg, 栈深: 栈.length });
            break;
          }
          case '弹异常': fr.异常栈.pop(); break;

          case '建函数': 栈.push({ __玲函数__: arg }); break;
          case '调用': {
            const n = arg;
            const 参数 = 栈.splice(栈.length - n, n);
            const 被调 = 弹();
            if (typeof 被调 === 'function') {
              let 返回;
              try { 返回 = 被调.apply(null, 参数); }
              catch (e) {
                if (e instanceof 运行时错误) throw e;
                抛(e && e.message ? e.message : String(e));
              }
              栈.push(返回 === undefined ? null : 返回);
            } else if (被调 && 被调.__玲函数__ !== undefined) {
              const 函数 = 函数表[被调.__玲函数__];
              if (!函数) 抛('无效的函数引用');
              if (参数.length !== 函数.参数数) 抛('函数「' + 函数.名 + '」需要 ' + 函数.参数数 + ' 个参数，但给了 ' + 参数.length + ' 个');
              if (this.帧.length >= this.最大调用深度) 抛('调用层数太深（超过 ' + this.最大调用深度 + ' 层），可能是递归没有出口');
              const 局部 = new Array(函数.局部数).fill(null);
              for (let i = 0; i < 函数.参数数; i++) 局部[i] = 参数[i] === undefined ? null : 参数[i];
              const 新帧 = {
                函数名: 函数.名, 参数数: 函数.参数数, 局部数: 函数.局部数, 代码: 函数.代码, 行表: 函数.行表 || [],
                局部, pc: 0, 栈基: 栈.length, 异常栈: []
              };
              this.帧.push(新帧);
            } else {
              抛('不能用 () 调用：' + 文本化(被调));
            }
            break;
          }
          case '返回': {
            const 值 = 弹();
            const 旧 = this.帧.pop();
            栈.length = 旧.栈基;
            if (this.帧.length === 0) return 值;
            栈.push(值);
            break;
          }
          case '结束程序':
            return null;
          default:
            抛('内部错误：不认识的指令「' + op + '」');
      }
    };
    this._单步 = 单步;

    // 主循环：一条一条执行，异常交给当前帧/上层帧的 尝试-捕获 处理
    while (this.帧.length > 0) {
      try {
        单步();
      } catch (err) {
        处理异常(err);
      }
    }
    return null;

    function 比较(a, b) {
      if (typeof a === 'number' && typeof b === 'number') return;
      if (typeof a === 'string' && typeof b === 'string') return;
      if (typeof a === 'boolean' && typeof b === 'boolean') return;
      抛('不能比较 ' + 文本化(a) + ' 和 ' + 文本化(b));
    }
  }
}

module.exports = { 虚拟机, 运行时错误, 真值, 文本化, 是表, 是数字 };