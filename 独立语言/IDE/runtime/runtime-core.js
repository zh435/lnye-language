/* 玲语言 · 浏览器运行时包（由 build-runtime.js 自动生成，请勿手改产物）
   把 v1.4.19 的 词法分析 / 语法分析 / 字节码编译器 / 虚拟机 / 标准库 / 界面语法
   打包成一个可在浏览器（主线程 + Web Worker）里直接使用的运行包，
   并自带一套内存虚拟文件系统 + Node API 垫片（fs/path/os/child_process/process）。
   对外暴露：globalThis.LNYE
*/
(function (global) {
  'use strict';

  /* ===================== 一、模块表（构建时注入） ===================== */
  const 模块工厂 = {
/*__MODULES__*/
  };

  /* ===================== 二、虚拟文件系统 + Node 垫片 ===================== */
  const 编码器 = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  const 解码器 = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
  function 编码(文) { if (编码器) return 编码器.encode(文); return 文; }
  function 解码(字节) { if (typeof 字节 === 'string') return 字节; if (解码器) return 解码器.decode(字节); return String(字节); }

  /* ===================== 二·补：浏览器 Buffer 垫片 =====================
     标准库的 内存 / 字节集 用到了 Node 的 Buffer（alloc / from(utf8|hex) / concat / readInt32LE /
     writeInt32LE / readDoubleLE / writeDoubleLE / write / toString(utf8|hex)）。浏览器没有 Buffer，
     这里用 Uint8Array 子类补齐所需方法（Node 环境下 Buffer 已存在，不覆盖）。 */
  if (typeof global.Buffer === 'undefined') {
    class LnyeBuffer extends Uint8Array {
      readInt32LE(off) {
        off = off || 0;
        return (this[off] | (this[off + 1] << 8) | (this[off + 2] << 16) | (this[off + 3] << 24));
      }
      writeInt32LE(v, off) {
        off = off || 0; v = v | 0;
        this[off] = v & 255; this[off + 1] = (v >> 8) & 255; this[off + 2] = (v >> 16) & 255; this[off + 3] = (v >>> 24) & 255;
        return off + 4;
      }
      readDoubleLE(off) {
        off = off || 0;
        const dv = new DataView(this.buffer, this.byteOffset + off, 8);
        return dv.getFloat64(0, true);
      }
      writeDoubleLE(v, off) {
        off = off || 0;
        const dv = new DataView(this.buffer, this.byteOffset + off, 8);
        dv.setFloat64(0, Number(v), true);
        return off + 8;
      }
      copy(目标, 目标起, 源起, 源止) {
        目标起 = 目标起 || 0; 源起 = 源起 || 0;
        源止 = 源止 === undefined ? this.length : 源止;
        const 片段 = this.slice(源起, 源止);          // 先复制一份，支持自己拷给自己（重叠区间也安全）
        if (目标 && typeof 目标.set === 'function') 目标.set(片段, 目标起);
        return 片段.length;
      }
      write(文本, 偏移, 长度, 编码名) {
        if (typeof 偏移 === 'string') { 编码名 = 偏移; 偏移 = 0; 长度 = this.length; }
        偏移 = 偏移 || 0;
        const 字节 = 编码器 ? 编码器.encode(String(文本)) : (function () { const a = []; const s = String(文本); for (let i = 0; i < s.length; i++) a.push(s.charCodeAt(i) & 255); return a; })();
        let n = 长度 === undefined ? 字节.length : Math.min(长度, 字节.length);
        n = Math.max(0, Math.min(n, this.length - 偏移));
        for (let i = 0; i < n; i++) this[偏移 + i] = 字节[i];
        return n;
      }
      toString(编码名, 起, 止) {
        const s = 起 === undefined ? 0 : 起;
        const e = 止 === undefined ? this.length : 止;
        const 片段 = this.subarray(s, e);
        if (编码名 === 'hex') {
          let out = '';
          for (let i = 0; i < 片段.length; i++) out += (片段[i] < 16 ? '0' : '') + 片段[i].toString(16);
          return out;
        }
        if (解码器) return 解码器.decode(片段);
        let out = '';
        for (let i = 0; i < 片段.length; i++) out += String.fromCharCode(片段[i]);
        return out;
      }
    }
    const Buffer垫片 = {
      alloc: function (n) { return new LnyeBuffer(n || 0); },
      from: function (值, 编码名) {
        if (typeof 值 === 'string') {
          if (编码名 === 'hex') {
            const 长 = Math.floor(值.length / 2);
            const b = new LnyeBuffer(长);
            for (let i = 0; i < 长; i++) b[i] = parseInt(值.substr(i * 2, 2), 16) || 0;
            return b;
          }
          const 字节 = 编码器 ? 编码器.encode(值) : null;
          if (字节) { const b = new LnyeBuffer(字节.length); b.set(字节); return b; }
          const b = new LnyeBuffer(值.length);
          for (let i = 0; i < 值.length; i++) b[i] = 值.charCodeAt(i) & 255;
          return b;
        }
        if (值 instanceof ArrayBuffer) return new LnyeBuffer(值);
        const 源 = 值 && 值.buffer instanceof ArrayBuffer ? new Uint8Array(值.buffer, 值.byteOffset || 0, 值.length) : (值 || []);
        const b = new LnyeBuffer(源.length);
        b.set(源);
        return b;
      },
      concat: function (列表) {
        let 总 = 0;
        for (const x of 列表) 总 += x.length;
        const b = new LnyeBuffer(总);
        let o = 0;
        for (const x of 列表) { b.set(x, o); o += x.length; }
        return b;
      },
      isBuffer: function (x) { return x instanceof LnyeBuffer; },
      byteLength: function (s) { return 编码器 ? 编码器.encode(String(s)).length : String(s).length; }
    };
    global.Buffer = Buffer垫片;
  }

  const 虚拟文件 = new Map();
  const 虚拟目录 = new Set(['']);
  let 变更记录 = [];
  let 输出回调 = null;
  let 文件通知 = null;

  function 父目录(p) { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); }
  function 基名(p) { const i = p.lastIndexOf('/'); return i < 0 ? p : p.slice(i + 1); }
  function 规范路径(p) {
    p = String(p == null ? '' : p).replace(/\\/g, '/');
    const 段 = [];
    for (const s of p.split('/')) {
      if (!s || s === '.') continue;
      if (s === '..') { 段.pop(); continue; }
      段.push(s);
    }
    return 段.join('/');
  }
  function 确保目录(dir) {
    if (!dir) return;
    虚拟目录.add(dir);
    确保目录(父目录(dir));
  }
  function 建错误(信息, 码) { const e = new Error(信息); e.code = 码 || ''; return e; }

  function 重置虚拟文件(文件表) {
    虚拟文件.clear();
    虚拟目录.clear();
    虚拟目录.add('');
    变更记录 = [];
    if (文件表 && typeof 文件表 === 'object') {
      for (const 路径 of Object.keys(文件表)) {
        写入内部(规范路径(路径), String(文件表[路径]), false);
      }
    }
  }
  function 写入内部(k, v, 记录) {
    虚拟文件.set(k, v);
    确保目录(父目录(k));
    if (记录) {
      变更记录.push({ 路径: k, 内容: v });
      if (文件通知) { try { 文件通知(k, v); } catch (e) { /* ignore */ } }
    }
  }
  function 当前文件表() {
    const o = {};
    for (const [k, v] of 虚拟文件.entries()) o[k] = v;
    return o;
  }

  const fs垫片 = {
    existsSync: function (p) { const k = 规范路径(p); return 虚拟文件.has(k) || 虚拟目录.has(k); },
    readFileSync: function (p, 编码名) {
      const k = 规范路径(p);
      if (!虚拟文件.has(k)) throw 建错误("ENOENT: no such file or directory, open '" + k + "'", 'ENOENT');
      const v = 虚拟文件.get(k);
      if (编码名) return typeof v === 'string' ? v : 解码(v);
      return typeof v === 'string' ? 编码(v) : v;
    },
    writeFileSync: function (p, 数据) {
      const k = 规范路径(p);
      const v = (数据 instanceof Uint8Array) ? 解码(数据) : String(数据);
      写入内部(k, v, true);
    },
    appendFileSync: function (p, 数据) {
      const k = 规范路径(p);
      const 旧 = 虚拟文件.get(k) || '';
      写入内部(k, 旧 + (数据 instanceof Uint8Array ? 解码(数据) : String(数据)), true);
    },
    mkdirSync: function (p) { 确保目录(规范路径(p)); },
    rmdirSync: function (p) {
      const k = 规范路径(p);
      if (!虚拟目录.has(k)) throw 建错误("ENOENT: no such directory, rmdir '" + k + "'", 'ENOENT');
      虚拟目录.delete(k);
    },
    rmSync: function (p, 选项) {
      const k = 规范路径(p);
      const 递归 = 选项 && 选项.recursive;
      if (虚拟文件.has(k)) { if (递归) { /* 逐出子项 */ } 虚拟文件.delete(k); return; }
      if (虚拟目录.has(k)) {
        if (!递归) throw 建错误('EISDIR: illegal operation on a directory, rm', 'EISDIR');
        for (const f of Array.from(虚拟文件.keys())) if (f === k || f.indexOf(k + '/') === 0) 虚拟文件.delete(f);
        for (const d of Array.from(虚拟目录.keys())) if (d === k || d.indexOf(k + '/') === 0) 虚拟目录.delete(d);
        return;
      }
      if (选项 && 选项.force) return;
      throw 建错误("ENOENT: no such file or directory, rm '" + k + "'", 'ENOENT');
    },
    renameSync: function (旧p, 新p) {
      const 旧k = 规范路径(旧p), 新k = 规范路径(新p);
      if (虚拟文件.has(旧k)) { const v = 虚拟文件.get(旧k); 虚拟文件.delete(旧k); 写入内部(新k, v, true); return; }
      throw 建错误("ENOENT: no such file or directory, rename '" + 旧k + "'", 'ENOENT');
    },
    copyFileSync: function (源p, 目标p) {
      const 源k = 规范路径(源p), 目标k = 规范路径(目标p);
      if (!虚拟文件.has(源k)) throw 建错误("ENOENT: no such file or directory, copyfile '" + 源k + "'", 'ENOENT');
      写入内部(目标k, 虚拟文件.get(源k), true);
    },
    readdirSync: function (目录p) {
      const k = 规范路径(目录p);
      const 前缀 = k ? k + '/' : '';
      const 名集 = new Set();
      for (const f of 虚拟文件.keys()) {
        if (f.indexOf(前缀) === 0) {
          const 余 = f.slice(前缀.length);
          if (余) 名集.add(余.split('/')[0]);
        }
      }
      for (const d of 虚拟目录.keys()) {
        if (!d || d === k) continue;
        if (d.indexOf(前缀) === 0) {
          const 余 = d.slice(前缀.length);
          if (余 && 余.indexOf('/') < 0) 名集.add(余);
        }
      }
      return Array.from(名集);
    },
    statSync: function (p) {
      const k = 规范路径(p);
      if (虚拟文件.has(k)) {
        const v = 虚拟文件.get(k);
        return { size: typeof v === 'string' ? 编码(v).length : v.length, isDirectory: function () { return false; }, isFile: function () { return true; }, isSymbolicLink: function () { return false; } };
      }
      if (虚拟目录.has(k)) return { size: 0, isDirectory: function () { return true; }, isFile: function () { return false; }, isSymbolicLink: function () { return false; } };
      throw 建错误("ENOENT: no such file or directory, stat '" + k + "'", 'ENOENT');
    }
  };

  const path垫片 = {
    join: function () { return 规范路径(Array.prototype.slice.call(arguments).join('/')); },
    resolve: function () { return 规范路径(Array.prototype.slice.call(arguments).join('/')); },
    basename: function (p) { return 基名(规范路径(p)); },
    dirname: function (p) { const k = 规范路径(p); const f = 父目录(k); return f === '' ? '.' : f; },
    extname: function (p) { const b = 基名(规范路径(p)); const i = b.lastIndexOf('.'); return i > 0 ? b.slice(i) : ''; },
    sep: '/'
  };

  const os垫片 = {
    hostname: function () { return '玲语言网页版'; },
    platform: function () { return 'browser'; },
    tmpdir: function () { return '/tmp'; },
    cpus: function () { return []; },
    totalmem: function () { return 0; },
    freemem: function () { return 0; }
  };

  const childProcess垫片 = {
    spawnSync: function () {
      const e = 建错误('浏览器环境不支持 系统.执行命令（原生能力请用三端原生核心）', 'ENOTSUP');
      return { error: e, status: null, stdout: '', stderr: '', output: [] };
    }
  };

  const 进程垫片 = {
    argv: ['玲语言', '程序.ly'],
    env: {},
    platform: 'browser',
    pid: 1,
    versions: {},
    cwd: function () { return '工作区'; },
    chdir: function () { return undefined; },
    stdout: { write: function (s) { if (输出回调) 输出回调(String(s)); } },
    stderr: { write: function (s) { if (输出回调) 输出回调(String(s)); } },
    exit: function (码) { const e = 建错误('程序主动退出（退出码 ' + (码 === undefined ? 0 : 码) + '）', 'EXIT'); e.__退出码 = 码 === undefined ? 0 : 码; throw e; },
    on: function () { return this; },
    nextTick: function (fn) { return Promise.resolve().then(fn); }
  };
  /* 标准库源码里直接用了 Node 全局 process（process.cwd() / process.env / process.platform …），
     浏览器 / Worker 环境没有这个全局，这里挂上垫片（Node 环境已有，不覆盖）。 */
  if (typeof global.process === 'undefined') global.process = 进程垫片;

  const 垫片 = {
    fs: fs垫片,
    path: path垫片,
    os: os垫片,
    child_process: childProcess垫片,
    process: 进程垫片
  };

  /* ===================== 三、CommonJS 加载器 ===================== */
  const 模块缓存 = {};
  function 加载(键) {
    if (模块缓存[键]) return 模块缓存[键].exports;
    const 工厂 = 模块工厂[键];
    if (!工厂) throw new Error('找不到模块：' + 键);
    const module = { exports: {} };
    模块缓存[键] = module;
    工厂(module, module.exports, 模块require, '/src', '/src/' + 键 + '.js');
    return module.exports;
  }
  function 模块require(id) {
    if (垫片[id]) return 垫片[id];
    if (id === 'process') return 进程垫片;
    let 键 = id;
    if (键.indexOf('.') === 0) 键 = './src/' + 键.replace(/^\.\//, '').replace(/\.js$/, '');
    if (键.indexOf('./src/') === 0) 键 = 键.replace(/\.js$/, '');
    return 加载(键);
  }

  /* ===================== 四、加载语言各个模块 ===================== */
  const 界面语法 = 加载('./src/界面语法');
  const 词法模块 = 加载('./src/词法分析');
  const 语法模块 = 加载('./src/语法分析');
  const 编译模块 = 加载('./src/字节码编译器');
  const 虚拟机模块 = 加载('./src/虚拟机');
  const 标准库模块 = 加载('./src/标准库');

  const 词法分析 = 词法模块.词法分析;
  const 语法分析 = 语法模块.语法分析;
  const 编译字节码 = 编译模块.编译;
  const 虚拟机 = 虚拟机模块.虚拟机;
  const 运行时错误 = 虚拟机模块.运行时错误;
  const 创建标准库 = 标准库模块.创建标准库;

  const 版本号 = '1.4.19';

  /* ===================== 五、对外 API ===================== */

  /** 编译源码 → 字节码（出错会抛 词法错误/语法错误/编译错误，带 .行/.name） */
  function 编译源码(源, 文件名) {
    const 标准库 = 创建标准库({});
    const 令牌 = 词法分析(String(源));
    const ast = 语法分析(令牌);
    return 编译字节码(ast, 标准库.名称, 文件名 || '程序.ly');
  }

  /** 运行源码（同步）。选项：{ 文件名, 文件表, 写(增量文本), 读行, 参数 } */
  function 运行源码(源, 选项) {
    选项 = 选项 || {};
    const 写 = typeof 选项.写 === 'function' ? 选项.写 : function () {};
    const 原输出 = 输出回调;
    输出回调 = 写;
    重置虚拟文件(选项.文件表 || {});
    try {
      const 标准库 = 创建标准库({
        写: 写,
        读行: typeof 选项.读行 === 'function' ? 选项.读行 : function () { return ''; },
        界面变化: typeof 选项.界面变化 === 'function' ? 选项.界面变化 : null,
        下载: typeof 选项.下载 === 'function' ? 选项.下载 : null
      });
      const 令牌 = 词法分析(String(源));
      const ast = 语法分析(令牌);
      const 码 = 编译字节码(ast, 标准库.名称, 选项.文件名 || '程序.ly');
      const 机 = new 虚拟机(码, 标准库);
      const 返回值 = 机.运行(选项.参数 || []);
      const 界面列表 = [];
      try {
        const 界面工具 = 标准库.全局对象.界面;
        if (界面工具 && typeof 界面工具.列表 === 'function') {
          for (const d of 界面工具.列表()) {
            let json = '', html = '';
            try { json = 界面工具.导出JSON(d); } catch (e) { /* ignore */ }
            try { html = 界面工具.生成HTML(d); } catch (e) { /* ignore */ }
            界面列表.push({ JSON: json, HTML: html });
          }
        }
      } catch (e) { /* ignore */ }
      let 返回文本 = '';
      try { 返回文本 = 虚拟机模块.文本化(返回值); } catch (e) { 返回文本 = String(返回值); }
      return {
        成功: true,
        返回文本: 返回文本,
        字节码: 码,
        界面: 界面列表,
        文件: 当前文件表(),
        写入: 变更记录.slice()
      };
    } finally {
      输出回调 = 原输出;
    }
  }

  function 位置在注释或字符串里(源, 位置) {
    const 行首 = 源.lastIndexOf('\n', 位置 - 1) + 1;
    const 前 = 源.slice(行首, 位置);
    let 引号 = null;
    for (let i = 0; i < 前.length; i++) {
      const c = 前[i];
      if (引号) {
        if (c === '\\') { i++; continue; }
        if ((引号 === '“' && c === '”') || (引号 === '‘' && c === '’') || c === 引号) 引号 = null;
        continue;
      }
      if (c === '"' || c === "'" || c === '“' || c === '‘') { 引号 = c; continue; }
      if (c === '#') return true;
      if (c === '/' && 前[i + 1] === '/') return true;
    }
    return 引号 !== null;
  }

  /** 扫描源码里所有 #lnye 块并解析（供设计器/诊断使用，不执行代码） */
  function 扫描界面块(源) {
    源 = String(源 == null ? '' : 源);
    const 结果 = [];
    const 正则 = /#lnye(?![A-Za-z0-9_])/gi;
    let m;
    while ((m = 正则.exec(源))) {
      const 位置 = m.index;
      if (位置在注释或字符串里(源, 位置)) continue;
      const 起始行 = 源.slice(0, 位置).split('\n').length;
      let 块;
      try {
        块 = 界面语法.提取界面块(源, 位置, 起始行);
      } catch (e) {
        结果.push({ 起始索引: 位置, 内容: '', 结束索引: 源.length, 起始行: 起始行, 结束行: 起始行, 解析: null, 解析错误: e.message, 解析错误行: e.行 || 起始行 });
        break;
      }
      if (!块) continue;
      let 解析 = null, 解析错误 = null, 解析错误行 = 0;
      try { 解析 = 界面语法.解析界面块(块.内容, 块.起始行); }
      catch (e) { 解析错误 = e.message; 解析错误行 = e.行 || 块.起始行; }
      结果.push({
        起始索引: 位置, 内容: 块.内容, 结束索引: 块.结束索引,
        起始行: 块.起始行, 结束行: 块.结束行, 解析: 解析, 解析错误: 解析错误, 解析错误行: 解析错误行
      });
      正则.lastIndex = 块.结束索引 + 1;
    }
    return 结果;
  }

  /** 只做词法+语法检查，返回 { 成功, 错误: {名称, 信息, 行} } （不生成字节码的轻量调用） */
  function 检查源码(源, 文件名) {
    try {
      编译源码(源, 文件名);
      return { 成功: true, 错误: null };
    } catch (e) {
      return {
        成功: false,
        错误: { 名称: (e && e.name) || '编译错误', 信息: (e && e.message) || String(e), 行: (e && e.行) || 0 }
      };
    }
  }

  global.LNYE = {
    版本: 版本号,
    词法分析: 词法分析,
    语法分析: 语法分析,
    编译源码: 编译源码,
    运行源码: 运行源码,
    检查源码: 检查源码,
    扫描界面块: 扫描界面块,
    界面语法: 界面语法,
    关键字表: 词法模块.关键字表,
    虚拟机: 虚拟机,
    标准库模块: 标准库模块,
    设置文件通知: function (fn) { 文件通知 = typeof fn === 'function' ? fn : null; },
    设置输出回调: function (fn) { 输出回调 = typeof fn === 'function' ? fn : null; },
    规范路径: 规范路径,
    虚拟文件列表: function () { return 当前文件表(); },
    重置虚拟文件: 重置虚拟文件
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);