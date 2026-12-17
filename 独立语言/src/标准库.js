'use strict';
/* 玲语言 · 标准库（独立版）：
   输出/读入/类型转换 + 数学·文本·数组·文件·字节集·内存·系统·网络 八个中文命名空间。
   全部由 JavaScript 写成宿主函数对象，虚拟机通过「调用」指令直接调用；不依赖任何第三方库。 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');
const { 文本化 } = require('./虚拟机');
const 界面语法 = require('./界面语法');

/* ---------------- 字节集 ---------------- */
function 建字节集(buf) {
  return { __字节集__: true, 数据: buf, 长度: buf.length };
}
function 是字节集(b) { return !!(b && b.__字节集__); }
function 要字节集(b, 说明) {
  if (!是字节集(b)) throw new Error(说明 + ' 需要字节集，拿到的却是：' + 文本化(b));
  return b;
}

/* ---------------- 数值/类型辅助 ---------------- */
function 转整数(v) {
  if (typeof v === 'number') { if (!isFinite(v)) throw new Error('无法把这个数转成整数'); return Math.trunc(v); }
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v === null) return 0;
  if (typeof v === 'string') {
    const s = v.trim();
    if (!/^[+-]?\d+$/.test(s)) throw new Error('无法把文本「' + v + '」转成整数');
    return parseInt(s, 10);
  }
  throw new Error('无法转成整数：' + 文本化(v));
}
function 转小数(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v === null) return 0;
  if (typeof v === 'string') {
    const s = v.trim();
    const n = Number(s);
    if (s === '' || !isFinite(n)) throw new Error('无法把文本「' + v + '」转成小数');
    return n;
  }
  throw new Error('无法转成小数：' + 文本化(v));
}
function 类型名(v) {
  if (v === null || v === undefined) return '空';
  if (typeof v === 'number') return Number.isInteger(v) ? '整数' : '小数';
  if (typeof v === 'string') return '文本';
  if (typeof v === 'boolean') return '布尔';
  if (typeof v === 'function') return '内置函数';
  if (Array.isArray(v)) return '数组';
  if (是字节集(v)) return '字节集';
  if (v && v.__玲函数__ !== undefined) return '函数';
  if (typeof v === 'object') return '表';
  return typeof v;
}
function 随机整数(小, 大) {
  let a = 转整数(小), b = 转整数(大);
  if (a > b) { const t = a; a = b; b = t; }
  return a + Math.floor(Math.random() * (b - a + 1));
}

/* ---------------- 文本（按码点处理，中文/emoji 不会切坏） ---------------- */
function 码点数组(s) { return Array.from(String(s)); }
function 文本查找(s, 子, 起) {
  const a = 码点数组(s), b = 码点数组(子);
  if (b.length === 0) return Math.max(0, Math.min(起 || 0, a.length));
  const 起0 = Math.max(0, 转整数(起 || 0));
  for (let i = 起0; i + b.length <= a.length; i++) {
    let 同 = true;
    for (let j = 0; j < b.length; j++) if (a[i + j] !== b[j]) { 同 = false; break; }
    if (同) return i;
  }
  return -1;
}

/* ---------------- 模拟线性内存（独立 VM 自己的 1MB 地址空间） ---------------- */
function 建内存() {
  const 总大小 = 1024 * 1024;          // 1MB 线性地址空间
  const 基址 = 4096;                    // 0 保留给“空指针”
  const 缓冲 = Buffer.alloc(总大小);
  let 空闲表 = [{ 地址: 基址, 大小: 总大小 - 基址 }]; // 空闲块（按地址升序）
  const 已用 = new Map();               // 地址 -> 大小
  const 对齐 = 8;

  function 检查(地址, 长度, 说明) {
    地址 = 转整数(地址);
    if (长度 === undefined) 长度 = 1;
    长度 = 转整数(长度);
    if (地址 < 基址 || 地址 + 长度 > 总大小 || 长度 < 0) {
      throw new Error('内存访问越界：' + 说明 + ' 地址 ' + 地址 + '，长度 ' + 长度 + '（合法范围 ' + 基址 + ' ~ ' + (总大小 - 1) + '）');
    }
    // 必须整段落在某一块用 内存.申请 拿到的内存里（防止越出自己那块写到别的地方）
    let 块止 = -1, 块起 = -1;
    for (const [起, 大小] of 已用.entries()) {
      if (地址 >= 起 && 地址 < 起 + 大小) { 块起 = 起; 块止 = 起 + 大小; break; }
    }
    if (块起 < 0 || 地址 + 长度 > 块止) {
      throw new Error('内存访问越界：' + 说明 + ' 地址 ' + 地址 + ' 长度 ' + 长度 + ' 超出了已申请的内存块（请先 内存.申请 足够大小）');
    }
  }
  function 找块(地址) {
    for (let i = 0; i < 空闲表.length; i++) if (空闲表[i].地址 === 地址) return i;
    return -1;
  }
  function 合并() {
    空闲表.sort((a, b) => a.地址 - b.地址);
    for (let i = 0; i + 1 < 空闲表.length;) {
      if (空闲表[i].地址 + 空闲表[i].大小 === 空闲表[i + 1].地址) {
        空闲表[i].大小 += 空闲表[i + 1].大小;
        空闲表.splice(i + 1, 1);
      } else i++;
    }
  }

  const 内存 = {
    总大小: 总大小,
    基址: 基址,
    申请: function (字节数) {
      const 原 = 转整数(字节数);
      if (原 <= 0) throw new Error('内存.申请 的字节数必须大于 0');
      const 需 = Math.ceil(原 / 对齐) * 对齐;
      for (let i = 0; i < 空闲表.length; i++) {
        const 块 = 空闲表[i];
        if (块.大小 < 需) continue;
        const 新址 = 块.地址;
        if (块.大小 === 需) 空闲表.splice(i, 1);
        else { 块.地址 += 需; 块.大小 -= 需; }
        已用.set(新址, 需);
        缓冲.fill(0, 新址, 新址 + 需);
        return 新址;
      }
      throw new Error('内存不足：申请 ' + 原 + ' 字节失败（已用 ' + 内存.已用() + ' 字节，总 ' + 总大小 + ' 字节）');
    },
    释放: function (地址) {
      地址 = 转整数(地址);
      if (!已用.has(地址)) throw new Error('内存.释放：地址 ' + 地址 + ' 不是用 内存.申请 得到的有效块');
      const 大小 = 已用.get(地址);
      已用.delete(地址);
      空闲表.push({ 地址, 大小 });
      合并();
      return null;
    },
    已用: function () {
      let 合 = 0;
      for (const v of 已用.values()) 合 += v;
      return 合;
    },
    读字节: function (地址) { 检查(地址, 1, '读字节'); return 缓冲[转整数(地址)]; },
    写字节: function (地址, 值) { 检查(地址, 1, '写字节'); 缓冲[转整数(地址)] = 转整数(值) & 255; return null; },
    读整数: function (地址) { 检查(地址, 4, '读整数'); return 缓冲.readInt32LE(转整数(地址)); },
    写整数: function (地址, 值) { 检查(地址, 4, '写整数'); 缓冲.writeInt32LE(转整数(值) | 0, 转整数(地址)); return null; },
    读浮点: function (地址) { 检查(地址, 8, '读浮点'); return 缓冲.readDoubleLE(转整数(地址)); },
    写浮点: function (地址, 值) { 检查(地址, 8, '写浮点'); 缓冲.writeDoubleLE(转小数(值), 转整数(地址)); return null; },
    写文本: function (地址, 文本) {
      const b = Buffer.from(String(文本), 'utf8');
      检查(地址, b.length + 1, '写文本');
      缓冲.write(String(文本), 转整数(地址), b.length, 'utf8');
      缓冲[转整数(地址) + b.length] = 0; // 末尾补 \0 方便当 C 字符串
      return b.length;
    },
    读文本: function (地址, 字节数) {
      检查(地址, 字节数, '读文本');
      let 到 = 转整数(地址) + 转整数(字节数);
      let 止 = 到;
      if (缓冲[止 - 1] === 0) 止--;
      return 缓冲.toString('utf8', 转整数(地址), 止);
    },
    拷贝: function (目的地址, 源地址, 长度) {
      检查(目的地址, 长度, '拷贝(目的)'); 检查(源地址, 长度, '拷贝(源)');
      缓冲.copy(缓冲, 转整数(目的地址), 转整数(源地址), 转整数(源地址) + 转整数(长度));
      return null;
    },
    填: function (地址, 值, 长度) {
      检查(地址, 长度, '填');
      缓冲.fill(转整数(值) & 255, 转整数(地址), 转整数(地址) + 转整数(长度));
      return null;
    }
  };
  return 内存;
}

/* ---------------- 主入口：创建标准库 ---------------- */
function 创建标准库(io) {
  io = io || {};
  const 写 = io.写 || function (s) { process.stdout.write(s); };
  const 读行 = io.读行 || function () { return null; };
  let 程序参数 = [];

  const 输出 = function () {
    const 段 = [];
    for (let i = 0; i < arguments.length; i++) 段.push(typeof arguments[i] === 'string' ? arguments[i] : 文本化(arguments[i]));
    写(段.join(' ') + '\n');
    return null;
  };
  const 读入 = function (提示) {
    if (提示 !== undefined && 提示 !== null) 写(文本化(提示));
    const s = 读行();
    return s === null || s === undefined ? '' : String(s);
  };
  const 出错 = function (信息) { throw new Error(信息 === undefined ? '程序出错' : 文本化(信息)); };
  const 断言 = function (条件, 信息) {
    const { 真值 } = require('./虚拟机');
    if (!真值(条件)) throw new Error('断言失败' + (信息 !== undefined ? '：' + 文本化(信息) : ''));
    return null;
  };

  const 数学 = {
    圆周率: function () { return Math.PI; },
    自然常数: function () { return Math.E; },
    绝对值: function (x) { return Math.abs(Number(x)); },
    平方根: function (x) { const n = Number(x); if (n < 0) throw new Error('负数不能开平方'); return Math.sqrt(n); },
    幂: function (x, y) { return Math.pow(Number(x), Number(y)); },
    取整: function (x) { return Math.floor(Number(x)); },
    向上取整: function (x) { return Math.ceil(Number(x)); },
    四舍五入: function (x, 位) {
      const n = Number(x);
      if (位 === undefined) return Math.round(n);
      const k = Math.pow(10, 转整数(位));
      return Math.round(n * k) / k;
    },
    最大值: function () { let m = Number(arguments[0]); for (let i = 1; i < arguments.length; i++) m = Math.max(m, Number(arguments[i])); return m; },
    最小值: function () { let m = Number(arguments[0]); for (let i = 1; i < arguments.length; i++) m = Math.min(m, Number(arguments[i])); return m; },
    随机数: function () { return Math.random(); },
    随机整数: function (a, b) { return 随机整数(a, b); },
    正弦: function (x) { return Math.sin(Number(x)); },
    余弦: function (x) { return Math.cos(Number(x)); },
    正切: function (x) { return Math.tan(Number(x)); },
    取符号: function (x) { const n = Number(x); return n > 0 ? 1 : n < 0 ? -1 : 0; }
  };

  const 文本 = {
    长度: function (s) { return 码点数组(s).length; },
    取字符: function (s, i) {
      const a = 码点数组(s); const k = 转整数(i);
      if (k < 0 || k >= a.length) throw new Error('文本下标越界：' + k + '（长度 ' + a.length + '）');
      return a[k];
    },
    子串: function (s, 起, 长) {
      const a = 码点数组(s);
      let k = 转整数(起 || 0);
      if (k < 0) k = 0;
      let e = 长 === undefined || 长 === null ? a.length : k + 转整数(长);
      if (e > a.length) e = a.length;
      if (e < k) e = k;
      return a.slice(k, e).join('');
    },
    分割: function (s, 分隔) {
      s = String(s);
      if (分隔 === '' || 分隔 === undefined || 分隔 === null) return 码点数组(s);
      return s.split(String(分隔));
    },
    连接: function (数组, 分隔) {
      if (!Array.isArray(数组)) throw new Error('文本.连接 的第一个参数要是数组');
      return 数组.map(文本化).join(分隔 === undefined || 分隔 === null ? '' : String(分隔));
    },
    查找: function (s, 子, 起) { return 文本查找(String(s), String(子), 起); },
    包含: function (s, 子) { return 文本查找(String(s), String(子), 0) >= 0; },
    替换: function (s, 旧, 新) {
      旧 = String(旧);
      if (旧 === '') return String(s);
      return String(s).split(旧).join(String(新));
    },
    去空白: function (s) { return String(s).trim(); },
    转大写: function (s) { return String(s).toUpperCase(); },
    转小写: function (s) { return String(s).toLowerCase(); },
    开头是: function (s, 前) { return String(s).startsWith(String(前)); },
    结尾是: function (s, 后) { return String(s).endsWith(String(后)); },
    重复: function (s, 次) { const n = 转整数(次); if (n < 0) throw new Error('重复次数不能是负数'); return String(s).repeat(n); },
    反转: function (s) { return 码点数组(s).reverse().join(''); },
    字符: function (码点) { return String.fromCodePoint(转整数(码点)); },
    码点: function (s) { const a = 码点数组(s); if (!a.length) throw new Error('空文本没有码点'); return a[0].codePointAt(0); },
    格式化: function (模板) {
      let i = 1; const 参 = arguments;
      return String(模板).replace(/\{\}/g, function () {
        if (i < 参.length) return 文本化(参[i++]);
        return '{}';
      });
    }
  };

  const 数组 = {
    长度: function (a) { if (!Array.isArray(a)) throw new Error('数组.长度 需要数组'); return a.length; },
    添加: function (a, v) { if (!Array.isArray(a)) throw new Error('数组.添加 需要数组'); a.push(v); return a.length; },
    插入: function (a, i, v) { if (!Array.isArray(a)) throw new Error('数组.插入 需要数组'); const k = 转整数(i); if (k < 0 || k > a.length) throw new Error('数组.插入 下标越界：' + k); a.splice(k, 0, v); return a.length; },
    删除: function (a, i) { if (!Array.isArray(a)) throw new Error('数组.删除 需要数组'); const k = 转整数(i); if (k < 0 || k >= a.length) throw new Error('数组.删除 下标越界：' + k); return a.splice(k, 1)[0]; },
    包含: function (a, v) { if (!Array.isArray(a)) throw new Error('数组.包含 需要数组'); return a.indexOf(v) >= 0; },
    查找: function (a, v) { if (!Array.isArray(a)) throw new Error('数组.查找 需要数组'); return a.indexOf(v); },
    切片: function (a, 起, 长) {
      if (!Array.isArray(a)) throw new Error('数组.切片 需要数组');
      let k = 转整数(起 || 0); if (k < 0) k = 0;
      let e = 长 === undefined || 长 === null ? a.length : k + 转整数(长);
      if (e > a.length) e = a.length; if (e < k) e = k;
      return a.slice(k, e);
    },
    连接: function (a, 分隔) {
      if (!Array.isArray(a)) throw new Error('数组.连接 需要数组');
      return a.map(文本化).join(分隔 === undefined || 分隔 === null ? '' : String(分隔));
    },
    反转: function (a) { if (!Array.isArray(a)) throw new Error('数组.反转 需要数组'); a.reverse(); return a; },
    复制: function (a) { if (!Array.isArray(a)) throw new Error('数组.复制 需要数组'); return a.slice(); },
    清空: function (a) { if (!Array.isArray(a)) throw new Error('数组.清空 需要数组'); a.length = 0; return null; },
    排序: function (a) {
      if (!Array.isArray(a)) throw new Error('数组.排序 需要数组');
      a.sort(function (x, y) {
        if (typeof x === 'number' && typeof y === 'number') return x - y;
        const sx = 文本化(x), sy = 文本化(y);
        return sx < sy ? -1 : sx > sy ? 1 : 0;
      });
      return a;
    }
  };

  const 文件 = {
    读文本: function (路径) { return fs.readFileSync(String(路径), 'utf8').replace(/^\uFEFF/, ''); },
    写文本: function (路径, 内容) { fs.writeFileSync(String(路径), String(内容), 'utf8'); return null; },
    追加文本: function (路径, 内容) { fs.appendFileSync(String(路径), String(内容), 'utf8'); return null; },
    存在: function (路径) { return fs.existsSync(String(路径)); },
    删除: function (路径) {
      const p = String(路径);
      try { fs.rmSync(p, { recursive: false, force: false }); }
      catch (e) { if (e && (e.code === 'EPERM' || e.code === 'EISDIR')) fs.rmdirSync(p); else throw e; }
      return null;
    },
    改名: function (旧路径, 新路径) { fs.renameSync(String(旧路径), String(新路径)); return null; },
    复制: function (源, 目标) { fs.copyFileSync(String(源), String(目标)); return null; },
    列目录: function (目录) { return fs.readdirSync(String(目录 || '.')); },
    取大小: function (路径) { return fs.statSync(String(路径)).size; },
    是目录: function (路径) { return fs.statSync(String(路径)).isDirectory(); },
    创建目录: function (路径) { fs.mkdirSync(String(路径), { recursive: true }); return null; },
    读字节: function (路径) { return 建字节集(fs.readFileSync(String(路径))); },
    写字节: function (路径, 字节) {
      const b = 要字节集(字节, '文件.写字节');
      fs.writeFileSync(String(路径), b.数据);
      return null;
    },
    路径拼接: function () {
      const 段 = [];
      for (let i = 0; i < arguments.length; i++) 段.push(String(arguments[i]));
      return path.join.apply(path, 段);
    },
    取文件名: function (路径) { return path.basename(String(路径)); },
    取目录: function (路径) { return path.dirname(String(路径)); }
  };

  const 字节集 = {
    从文本: function (s) { return 建字节集(Buffer.from(String(s), 'utf8')); },
    转文本: function (b) { b = 要字节集(b, '字节集.转文本'); return b.数据.toString('utf8'); },
    长度: function (b) { b = 要字节集(b, '字节集.长度'); return b.长度; },
    取: function (b, i) {
      b = 要字节集(b, '字节集.取'); const k = 转整数(i);
      if (k < 0 || k >= b.长度) throw new Error('字节集下标越界：' + k + '（长度 ' + b.长度 + '）');
      return b.数据[k];
    },
    设: function (b, i, v) {
      b = 要字节集(b, '字节集.设'); const k = 转整数(i);
      if (k < 0 || k >= b.长度) throw new Error('字节集下标越界：' + k + '（长度 ' + b.长度 + '）');
      b.数据[k] = 转整数(v) & 255;
      return null;
    },
    十六进制: function (b) { b = 要字节集(b, '字节集.十六进制'); return b.数据.toString('hex'); },
    从十六进制: function (s) {
      const 文 = String(s).trim();
      if (文.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(文)) throw new Error('字节集.从十六进制：不是合法的十六进制文本');
      return 建字节集(Buffer.from(文, 'hex'));
    },
    切片: function (b, 起, 长) {
      b = 要字节集(b, '字节集.切片');
      let k = 转整数(起 || 0); if (k < 0) k = 0;
      let e = 长 === undefined || 长 === null ? b.长度 : k + 转整数(长);
      if (e > b.长度) e = b.长度; if (e < k) e = k;
      return 建字节集(Buffer.from(b.数据.subarray(k, e)));
    },
    合并: function (a, b) {
      a = 要字节集(a, '字节集.合并'); b = 要字节集(b, '字节集.合并');
      return 建字节集(Buffer.concat([a.数据, b.数据]));
    }
  };

  const 内存 = 建内存();

  const 系统 = {
    运行命令: function (命令, 参数) {
      let r;
      if (Array.isArray(参数)) {
        r = spawnSync(String(命令), 参数.map(String), { shell: false, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 60000 });
      } else {
        r = spawnSync(String(命令), [], { shell: true, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 60000 });
      }
      if (r.error) throw new Error('运行命令失败：' + r.error.message);
      return { 状态: r.status === null ? -1 : r.status, 输出: r.stdout || '', 错误: r.stderr || '' };
    },
    环境变量: function (名) { const v = process.env[String(名)]; return v === undefined ? null : v; },
    设环境变量: function (名, 值) { process.env[String(名)] = String(值); return null; },
    参数: function () { return 程序参数.slice(); },
    当前目录: function () { return process.cwd(); },
    切换目录: function (路径) { process.chdir(String(路径)); return null; },
    平台: function () { return process.platform; },
    主机名: function () { return os.hostname(); },
    进程号: function () { return process.pid; },
    时间: function () { return Date.now(); },
    睡眠: function (毫秒) {
      const ms = Math.max(0, 转整数(毫秒));
      if (ms > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
      return null;
    },
    格式化时间: function (时间戳, 格式) {
      let d = (时间戳 === undefined || 时间戳 === null) ? new Date() : new Date(Number(时间戳));
      const 格式串 = 格式 === undefined || 格式 === null ? 'YYYY-MM-DD HH:mm:ss' : String(格式);
      const 补 = function (n) { return n < 10 ? '0' + n : String(n); };
      return 格式串
        .replace(/YYYY/g, String(d.getFullYear()))
        .replace(/MM/g, 补(d.getMonth() + 1))
        .replace(/DD/g, 补(d.getDate()))
        .replace(/HH/g, 补(d.getHours()))
        .replace(/mm/g, 补(d.getMinutes()))
        .replace(/ss/g, 补(d.getSeconds()))
        .replace(/SSS/g, String(d.getMilliseconds()).padStart(3, '0'));
    },
    退出: function (码) { process.exit(码 === undefined ? 0 : 转整数(码)); }
  };

  const 网络 = {
    请求: function (方法, 地址, 内容, 头, 超时) {
      const 请求参数 = {
        方法: String(方法 || 'GET').toUpperCase(),
        地址: String(地址),
        内容: 内容 === undefined || 内容 === null ? '' : String(内容),
        头: (头 && typeof 头 === 'object') ? 头 : {},
        超时: 超时 === undefined || 超时 === null ? 15000 : 转整数(超时)
      };
      const 助手 = path.join(__dirname, '网络助手.js');
      const r = spawnSync(process.execPath, [助手], {
        input: JSON.stringify(请求参数), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 请求参数.超时 + 10000
      });
      if (r.error) return { 成功: false, 状态: 0, 内容: '', 头: {}, 错误: '网络子进程失败：' + r.error.message };
      let 结果;
      try { 结果 = JSON.parse(r.stdout || '{}'); }
      catch (e) { return { 成功: false, 状态: 0, 内容: '', 头: {}, 错误: '网络助手返回异常：' + String(r.stdout || '').slice(0, 200) }; }
      if (结果.成功) return { 成功: true, 状态: 结果.状态, 内容: 结果.内容 == null ? '' : 结果.内容, 头: 结果.头 || {}, 错误: '' };
      return { 成功: false, 状态: 0, 内容: '', 头: {}, 错误: 结果.错误 || '网络请求失败' };
    },
    取网页: function (地址) {
      const r = 网络.请求('GET', 地址);
      if (!r.成功) throw new Error('网络.取网页 失败：' + r.错误);
      if (r.状态 >= 400) throw new Error('网络.取网页 失败：HTTP ' + r.状态);
      return r.内容;
    }
  };

  /* ---------------- 界面（#lnye 引号块声明式界面） ---------------- */
  const 界面列表 = [];
  let 虚拟机引用 = null;
  function 绑定虚拟机(vm) { 虚拟机引用 = vm; }

  const 注册界面 = function (描述) {
    if (!描述 || typeof 描述 !== 'object') throw new Error('注册界面 需要一个界面描述表（由 #lnye 块生成）');
    界面列表.push(描述);
    return 描述;
  };

  // 事件名归一化：单击/点按/按下/点一下 都算「点击」
  function 事件归一(名) {
    const s = String(名 || '');
    if (['单击', '点按', '按下', '点一下', '点中'].indexOf(s) >= 0) return '点击';
    return s;
  }
  function 取当前界面(描述) {
    if (描述 && typeof 描述 === 'object') return 描述;
    return 界面列表.length ? 界面列表[界面列表.length - 1] : null;
  }

  const 界面 = {
    列表: function () { return 界面列表.slice(); },
    当前: function () { return 界面列表.length ? 界面列表[界面列表.length - 1] : null; },
    数量: function () { return 界面列表.length; },
    导出JSON: function (描述) {
      const d = 取当前界面(描述);
      if (!d) throw new Error('界面.导出JSON：还没有注册任何界面（先写一个 #lnye 块）');
      return 界面语法.导出JSON(d);
    },
    生成HTML: function (描述) {
      const d = 取当前界面(描述);
      if (!d) throw new Error('界面.生成HTML：还没有注册任何界面（先写一个 #lnye 块）');
      return 界面语法.生成HTML(d);
    },
    事件列表: function (描述) {
      const d = 取当前界面(描述);
      if (!d) return [];
      return Array.isArray(d.事件) ? d.事件.slice() : [];
    },
    查找: function (描述, 名) {
      const d = 取当前界面(描述);
      if (!d) return null;
      return 界面语法.查找块(d.根 || [], String(名));
    },
    触发: function (描述, 元素名, 事件名) {
      // 兼容省略描述：界面.触发("盒子2", "点击")
      let d = 描述, 元素 = 元素名, 事件 = 事件名;
      if (typeof 描述 === 'string') { 元素 = 描述; 事件 = 元素名; d = null; }
      d = 取当前界面(d);
      if (!d) throw new Error('界面.触发：还没有注册任何界面');
      const 目标事件 = 事件归一(事件);
      let 命中 = null;
      for (const e of (d.事件 || [])) {
        if (e.元素 === String(元素) && 事件归一(e.事件) === 目标事件) { 命中 = e; break; }
      }
      if (!命中) throw new Error('界面.触发：界面里没有「' + 元素 + '」的「' + 事件 + '」事件绑定');
      if (命中.占位 || 命中.调用 === null || 命中.调用 === undefined) {
        throw new Error('界面.触发：「' + 元素 + '」的「' + 事件 + '」事件还是 ****** 占位，没有绑定处理函数');
      }
      if (!虚拟机引用 || typeof 虚拟机引用.调用函数值 !== 'function') {
        throw new Error('界面.触发：虚拟机未就绪，无法调用事件处理函数');
      }
      // 事件函数标准签名：(元素名, 事件名, 界面表)；VM 会按形参数宽松适配（0~3 参均可）
      return 虚拟机引用.调用函数值(命中.调用, [String(元素), 目标事件, d]);
    }
  };

  const 全局对象 = {
    输出, 读入, 长度: 函数长度, 类型: 类型名, 转整数, 转小数, 转文本: 文本化, 布尔: function (v) { const { 真值 } = require('./虚拟机'); return 真值(v); },
    出错, 断言,
    数学, 文本, 数组, 文件, 字节集, 内存, 系统, 网络,
    注册界面, 界面
  };
  function 函数长度(v) {
    if (typeof v === 'string') return 码点数组(v).length;
    if (Array.isArray(v)) return v.length;
    if (是字节集(v)) return v.长度;
    if (v && typeof v === 'object') return Object.keys(v).length;
    throw new Error('长度 需要 文本/数组/表/字节集，拿到的是：' + 文本化(v));
  }

  return {
    名称: Object.keys(全局对象),
    全局对象,
    设置参数: function (arr) { 程序参数 = Array.isArray(arr) ? arr.slice() : []; },
    绑定虚拟机
  };
}

module.exports = { 创建标准库, 建字节集, 是字节集 };