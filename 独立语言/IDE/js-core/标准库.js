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

/* ---------------- 纯 JS 哈希（浏览器/Worker 无 Node crypto 也能同步算） ---------------- */
function 字节化(v) {
  if (是字节集(v)) {
    const d = v.数据;
    return d instanceof Uint8Array ? d : new Uint8Array(d);
  }
  return Buffer.from(String(v), 'utf8');
}
function 十六进制字节(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
  return out;
}
function 轮转左(x, n) { return ((x << n) | (x >>> (32 - n))) >>> 0; }
function md5字节(input) {
  const m = new Uint32Array([1732584193,4023233417,2562383102,271733878]);
  const K = new Int32Array(64);
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
  const S = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  const data = new Uint8Array(input);
  const bitLen = data.length * 8;
  const total = ((data.length + 9 + 63) >> 6) << 6;
  const msg = new Uint8Array(total); msg.set(data); msg[data.length] = 128;
  const dv = new DataView(msg.buffer);
  dv.setUint32(total - 8, bitLen >>> 0, true);
  dv.setUint32(total - 4, Math.floor(bitLen / 4294967296), true);
  for (let off = 0; off < total; off += 64) {
    const M = new Int32Array(16);
    for (let i = 0; i < 16; i++) M[i] = dv.getInt32(off + i * 4, true);
    let A = m[0] | 0, B = m[1] | 0, C = m[2] | 0, D = m[3] | 0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) | 0;
      A = D; D = C; C = B; B = (B + 轮转左(F >>> 0, S[i])) | 0;
    }
    m[0] = (m[0] + A) >>> 0; m[1] = (m[1] + B) >>> 0; m[2] = (m[2] + C) >>> 0; m[3] = (m[3] + D) >>> 0;
  }
  const out = new Uint8Array(16);
  for (let i = 0; i < 4; i++) { out[i*4] = m[i] & 255; out[i*4+1] = (m[i]>>>8)&255; out[i*4+2] = (m[i]>>>16)&255; out[i*4+3] = (m[i]>>>24)&255; }
  return out;
}
function sha1字节(input) {
  const data = new Uint8Array(input);
  const padLen = ((data.length + 9 + 63) >> 6) << 6;
  const msg = new Uint8Array(padLen); msg.set(data); msg[data.length] = 0x80;
  const dv = new DataView(msg.buffer); const bitLen = data.length * 8;
  dv.setUint32(padLen - 8, Math.floor(bitLen / 4294967296));
  dv.setUint32(padLen - 4, bitLen >>> 0);
  let h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0;
  for (let off = 0; off < padLen; off += 64) {
    const w = new Int32Array(80);
    for (let i = 0; i < 16; i++) w[i] = dv.getInt32(off + i * 4);
    for (let i = 16; i < 80; i++) w[i] = 轮转左((w[i-3] ^ w[i-8] ^ w[i-14] ^ w[i-16]) >>> 0, 1) | 0;
    let a = h0 | 0, b = h1 | 0, c = h2 | 0, d = h3 | 0, e = h4 | 0;
    for (let i = 0; i < 80; i++) {
      let f, k;
      if (i < 20) { f = (b & c) | (~b & d); k = 0x5A827999; }
      else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; }
      else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; }
      else { f = b ^ c ^ d; k = 0xCA62C1D6; }
      const t = (轮转左(a, 5) + f + e + k + (w[i] >>> 0)) >>> 0;
      e = d; d = c; c = 轮转左(b, 30); b = a; a = t;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }
  const out = new Uint8Array(20); const odv = new DataView(out.buffer);
  [h0,h1,h2,h3,h4].forEach((h,i) => odv.setUint32(i*4, h, false));
  return out;
}
function sha256字节(input) {
  const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const data = new Uint8Array(input); const padLen = ((data.length + 9 + 63) >> 6) << 6;
  const msg = new Uint8Array(padLen); msg.set(data); msg[data.length] = 0x80;
  const dv = new DataView(msg.buffer); const bitLen = data.length * 8;
  dv.setUint32(padLen - 8, Math.floor(bitLen / 4294967296)); dv.setUint32(padLen - 4, bitLen >>> 0);
  let h = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const rr = (x,n) => ((x >>> n) | (x << (32 - n))) >>> 0;
  for (let off = 0; off < padLen; off += 64) {
    const w = new Uint32Array(64);
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = (rr(w[i-15],7) ^ rr(w[i-15],18) ^ (w[i-15] >>> 3)) >>> 0;
      const s1 = (rr(w[i-2],17) ^ rr(w[i-2],19) ^ (w[i-2] >>> 10)) >>> 0;
      w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0;
    }
    let a=h[0],b=h[1],c=h[2],d=h[3],e=h[4],f=h[5],g=h[6],hh=h[7];
    for (let i = 0; i < 64; i++) {
      const S1 = (rr(e,6) ^ rr(e,11) ^ rr(e,25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = (rr(a,2) ^ rr(a,13) ^ rr(a,22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const t2 = (S0 + maj) >>> 0;
      hh=g; g=f; f=e; e=(d+t1)>>>0; d=c; c=b; b=a; a=(t1+t2)>>>0;
    }
    h[0]=(h[0]+a)>>>0; h[1]=(h[1]+b)>>>0; h[2]=(h[2]+c)>>>0; h[3]=(h[3]+d)>>>0;
    h[4]=(h[4]+e)>>>0; h[5]=(h[5]+f)>>>0; h[6]=(h[6]+g)>>>0; h[7]=(h[7]+hh)>>>0;
  }
  const out = new Uint8Array(32); const odv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) odv.setUint32(i * 4, h[i], false);
  return out;
}
function 哈希字节(算法, input) {
  const a = String(算法).toUpperCase().replace(/-/g, '');
  if (a === 'MD5') return md5字节(input);
  if (a === 'SHA1') return sha1字节(input);
  if (a === 'SHA256') return sha256字节(input);
  throw new Error('哈希.HMAC 不支持算法：' + 算法 + '（可用 MD5/SHA1/SHA256）');
}
function hmac字节(算法, key, data) {
  const a = String(算法).toUpperCase().replace(/-/g, '');
  const block = (a === 'MD5') ? 64 : 64;
  let k = 字节化(key);
  if (k.length > block) k = 哈希字节(a, k);
  const kp = new Uint8Array(block); kp.set(k);
  const inner = new Uint8Array(block + data.length);
  const outer = new Uint8Array(block + (a === 'MD5' ? 16 : a === 'SHA1' ? 20 : 32));
  for (let i = 0; i < block; i++) { inner[i] = kp[i] ^ 0x36; outer[i] = kp[i] ^ 0x5c; }
  inner.set(data, block);
  const h1 = 哈希字节(a, inner);
  outer.set(h1, block);
  return 哈希字节(a, outer);
}

function 基名文本(路径) { const p = String(路径).replace(/\\/g, '/'); const i = p.lastIndexOf('/'); return i < 0 ? p : p.slice(i + 1); }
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
  const 界面变化回调 = (typeof io.界面变化 === 'function') ? io.界面变化 : null;
  const 下载回调 = (typeof io.下载 === 'function') ? io.下载 : null;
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
    取符号: function (x) { const n = Number(x); return n > 0 ? 1 : n < 0 ? -1 : 0; },
    对数: function (x) { return Math.log(Number(x)); },
    对数10: function (x) { return Math.log10(Number(x)); },
    指数: function (x) { return Math.exp(Number(x)); },
    反正弦: function (x) { return Math.asin(Number(x)); },
    反余弦: function (x) { return Math.acos(Number(x)); },
    反正切: function (x) { return Math.atan(Number(x)); },
    角度转弧度: function (x) { return Number(x) * Math.PI / 180; },
    弧度转角度: function (x) { return Number(x) * 180 / Math.PI; },
    最大公约数: function (a, b) { let x = Math.abs(转整数(a)), y = Math.abs(转整数(b)); while (y) { const t = x % y; x = y; y = t; } return x; },
    最小公倍数: function (a, b) { const x = Math.abs(转整数(a)), y = Math.abs(转整数(b)); if (!x || !y) return 0; let p = x, q = y; while (q) { const t = p % q; p = q; q = t; } return x / p * y; },
    保留小数: function (x, n) { return Number(x).toFixed(Math.max(0, 转整数(n || 0))); }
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
    去左空白: function (s) { return String(s).replace(/^\s+/, ''); },
    去右空白: function (s) { return String(s).replace(/\s+$/, ''); },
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
    },
    左: function (s, n) { return 码点数组(s).slice(0, Math.max(0, 转整数(n))).join(''); },
    右: function (s, n) { const a = 码点数组(s); const k = Math.max(0, Math.min(转整数(n), a.length)); return a.slice(a.length - k).join(''); },
    补左: function (s, w, c) { const a = 码点数组(s); const ch = (c === undefined || c === null) ? ' ' : String(c); return ch && a.length < 转整数(w) ? ch.repeat(转整数(w) - a.length) + String(s) : String(s); },
    补右: function (s, w, c) { const a = 码点数组(s); const ch = (c === undefined || c === null) ? ' ' : String(c); return ch && a.length < 转整数(w) ? String(s) + ch.repeat(转整数(w) - a.length) : String(s); },
    是数字: function (s) { const t = String(s).trim(); return t !== '' && isFinite(Number(t)); },
    按行分割: function (s) { return String(s).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n'); },
    计数: function (s, 子) { s = String(s); const sub = String(子); if (!sub) return 码点数组(s).length + 1; let c = 0, idx = 0; while (true) { const p = s.indexOf(sub, idx); if (p < 0) break; c++; idx = p + sub.length; } return c; }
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
    },
    求和: function (a) { if (!Array.isArray(a)) throw new Error('数组.求和 需要数组'); let sum = 0; for (const v of a) { if (typeof v !== 'number' || !isFinite(v)) throw new Error('数组.求和 只能算数字数组，遇到了：' + 文本化(v)); sum += v; } return sum; },
    去重: function (a) { if (!Array.isArray(a)) throw new Error('数组.去重 需要数组'); const out = []; for (const v of a) if (!out.some(x => x === v || (typeof x === 'object' && typeof v === 'object' && JSON.stringify(x) === JSON.stringify(v)))) out.push(v); return out; },
    合并: function (a, b) { if (!Array.isArray(a) || !Array.isArray(b)) throw new Error('数组.合并 需要数组'); return a.concat(b); },
    计数: function (a, v) { if (!Array.isArray(a)) throw new Error('数组.计数 需要数组'); return a.filter(x => x === v).length; }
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
    取扩展名: function (路径) { const n = 基名文本(路径); const i = n.lastIndexOf('.'); return i <= 0 ? '' : n.slice(i + 1); },
    取绝对路径: function (路径) { return String(路径).replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '') || ''; },
    修改时间: function (路径) { try { return fs.statSync(String(路径)).mtimeMs || Date.now(); } catch (e) { return Date.now(); } },
    工作目录: function () { return '工作区'; },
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
    环境变量: function (名) { if (typeof process === 'undefined' || !process.env) return null; const v = process.env[String(名)]; return v === undefined ? null : v; },
    设环境变量: function (名, 值) { if (typeof process !== 'undefined' && process.env) process.env[String(名)] = String(值); return null; },
    参数: function () { return 程序参数.slice(); },
    当前目录: function () { return (typeof process !== 'undefined' && process.cwd) ? process.cwd() : '.'; },
    切换目录: function (路径) { if (typeof process !== 'undefined' && process.chdir) process.chdir(String(路径)); return null; },
    平台: function () { return (typeof process !== 'undefined' && process.platform) ? process.platform : 'web'; },
    主机名: function () { return (typeof os !== 'undefined' && os.hostname) ? os.hostname() : 'lnye-web'; },
    进程号: function () { return (typeof process !== 'undefined' && process.pid) || 1; },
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
    剪贴板写: function (文本) {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(String(文本)); return true;
        }
        if (typeof document !== 'undefined') {
          const t = document.createElement('textarea'); t.value = String(文本); t.style.position = 'fixed'; t.style.opacity = '0';
          document.body.appendChild(t); t.focus(); t.select();
          const ok = document.execCommand && document.execCommand('copy'); document.body.removeChild(t); return !!ok;
        }
      } catch (e) {}
      return false;
    },
    剪贴板读: function () { return null; },
    分享: function (标题, 内容) {
      try { if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') { navigator.share({ title: String(标题 || ''), text: String(内容 || '') }); return true; } } catch (e) {}
      return false;
    },
    震动: function (毫秒) {
      try { if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') return !!navigator.vibrate(Math.max(1, 转整数(毫秒 || 100))); } catch (e) {}
      return false;
    },
    提示: function (内容) { 写(文本化(内容) + '\n'); return null; },
    打开链接: function (地址) {
      try { if (typeof window !== 'undefined' && typeof window.open === 'function') { window.open(String(地址), '_blank', 'noopener'); return true; } } catch (e) {}
      return false;
    },
    保存到下载: function (名称, 内容) {
      if (下载回调) { 下载回调(String(名称 || 'lnye-output.txt'), String(内容 === undefined || 内容 === null ? '' : 内容)); return true; }
      try { if (typeof document !== 'undefined') {
        const blob = new Blob([String(内容 === undefined || 内容 === null ? '' : 内容)], { type: 'application/octet-stream' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = String(名称 || 'lnye-output.txt');
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); return true;
      } } catch (e) {}
      return false;
    },
    设备信息: function () {
      const t = Object.create(null); t['平台'] = String(系统.平台()); t['语言'] = (typeof navigator !== 'undefined' && navigator.language) || 'zh-CN';
      t['浏览器'] = (typeof navigator !== 'undefined' && navigator.userAgent) || 'LNYE Studio';
      t['屏幕宽'] = (typeof screen !== 'undefined' && screen.width) || 0; t['屏幕高'] = (typeof screen !== 'undefined' && screen.height) || 0;
      return t;
    },
    网络状态: function () { return (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') ? navigator.onLine : true; },
    应用目录: function () { return '.'; },
    // 移动端专用能力：网页/桌面端返回明确的不可用值，程序可据此分支
    拨号: function () { return false; },
    发短信: function () { return false; },
    打开应用: function () { return false; },
    手电筒: function () { return false; },
    手电筒状态: function () { return false; },
    音量: function () { return 0; },
    铃声模式: function () { return '未知'; },
    亮度: function () { return 0; },
    电池: function () { return null; },
    保持常亮: function () { return false; },
    通知: function () { return false; },
    定位: function () { return null; },
    传感器: function () { return false; },
    播放音频: function () { return false; },
    停止音频: function () { return false; },
    拍照: function () { return false; },
    相机: function () { return false; },
    请求: function () { return false; },
    退出: function (码) { if (typeof process !== 'undefined' && process.exit) process.exit(码 === undefined ? 0 : 转整数(码)); return null; }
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
      if ((r.error || !r.stdout || !r.stdout.trim()) && typeof XMLHttpRequest !== 'undefined') {
        try {
          const xhr = new XMLHttpRequest();
          xhr.open(请求参数.方法, 请求参数.地址, false);
          xhr.timeout = 请求参数.超时;
          for (const k of Object.keys(请求参数.头 || {})) xhr.setRequestHeader(k, String(请求参数.头[k]));
          xhr.send(请求参数.内容 || null);
          const h = {}; try { (xhr.getAllResponseHeaders() || '').trim().split(/[\r\n]+/).forEach(function (line) { const i = line.indexOf(':'); if (i > 0) h[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim(); }); } catch (e) {}
          return { 成功: xhr.status >= 200 && xhr.status < 400, 状态: xhr.status, 内容: xhr.responseText || '', 头: h, 错误: xhr.status >= 200 && xhr.status < 400 ? '' : ('HTTP ' + xhr.status) };
        } catch (e) {
          return { 成功: false, 状态: 0, 内容: '', 头: {}, 错误: '浏览器环境无法同步联网：' + (e && e.message ? e.message : String(e)) };
        }
      }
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

  function 通知界面变化() {
    if (!界面变化回调) return;
    try {
      界面变化回调(界面列表.map(function (d) {
        return { JSON: 界面语法.导出JSON(d), HTML: 界面语法.生成HTML(d), 语法: d.语法 || 'quote' };
      }));
    } catch (e) {}
  }
  const 注册界面 = function (描述) {
    if (!描述 || typeof 描述 !== 'object') throw new Error('注册界面 需要一个界面描述表（由 #lnye 块生成）');
    界面列表.push(描述);
    通知界面变化();
    return 描述;
  };

  // 块属性可能是 [{键,值}] 数组（新解析器）或 {键:值} 字典（旧写法），统一读取
  function 读块属性(blk, 键) {
    const a = blk.属性;
    if (Array.isArray(a)) {
      const p = a.find(x => x && x.键 === 键);
      return p ? p.值 : undefined;
    }
    return a ? a[键] : undefined;
  }
  function 写块属性(blk, 键, 值) {
    if (!blk.属性) blk.属性 = Object.create(null);
    if (Array.isArray(blk.属性)) {
      const 已有 = blk.属性.find(x => x && x.键 === 键);
      if (已有) 已有.值 = 值; else blk.属性.push({ 类型: '属性', 键, 值, 行: 0 });
    } else blk.属性[键] = 值;
  }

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
    设置: function (元素名, 键, 值) {
      const d = 界面列表.length ? 界面列表[界面列表.length - 1] : null;
      if (!d) throw new Error('界面.设置：还没有 #lnye 界面');
      if (!键) throw new Error('界面.设置：要说明改哪个属性（文字/背景色/宽…）');
      const blk = 界面语法.查找块(d.根 || [], 文本化(元素名));
      if (!blk) throw new Error('界面.设置：界面里没有叫「' + 文本化(元素名) + '」的盒子（名字要和 #lnye 里的块名一致）');
      写块属性(blk, 文本化(键), 文本化(值));
      通知界面变化();
      return true;
    },
    文字: function (元素名, 新文字) {
      const d = 界面列表.length ? 界面列表[界面列表.length - 1] : null;
      if (!d) throw new Error('界面.文字：还没有 #lnye 界面');
      const blk = 界面语法.查找块(d.根 || [], 文本化(元素名));
      if (!blk) throw new Error('界面.文字：界面里没有叫「' + 文本化(元素名) + '」的盒子（名字要和 #lnye 里的块名一致）');
      写块属性(blk, '文字', 文本化(新文字));
      通知界面变化();
      return true;
    },
    取值: function (元素名, 键) {
      const d = 界面列表.length ? 界面列表[界面列表.length - 1] : null;
      if (!d) return null;
      const blk = 界面语法.查找块(d.根 || [], 文本化(元素名));
      if (!blk || !blk.属性) return null;
      const v = 读块属性(blk, 文本化(键));
      return v === undefined ? null : v;
    },
    刷新: function () {
      const d = 界面列表.length ? 界面列表[界面列表.length - 1] : null;
      if (!d) throw new Error('界面.刷新：还没有 #lnye 界面');
      通知界面变化();
      return true;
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
      const 找事件 = function (名) {
        for (const e of (d.事件 || [])) {
          if (e.元素 === String(元素) && 事件归一(e.事件) === 名) return e;
        }
        return null;
      };
      let 命中 = 找事件(目标事件);
      // 只绑了通用的「滑动」时，上滑/下滑/左滑/右滑都能触发，回调收到真实方向
      if (!命中 && ['上滑', '下滑', '左滑', '右滑'].indexOf(目标事件) >= 0) 命中 = 找事件('滑动');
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


  /* ---------------- 时间 / JSON / 正则 / 编码 / 随机 / 哈希（v1.2 回灌） ---------------- */
  function 时间对象(ts) { return (ts === undefined || ts === null) ? new Date() : new Date(Number(ts)); }
  function 补零2(n) { return n < 10 ? '0' + n : String(n); }
  const 时间 = {
    现在: function () { return Date.now(); },
    时间戳: function () { return Date.now(); },
    秒: function () { return Math.floor(Date.now() / 1000); },
    格式化: function (ts, f) {
      const d = 时间对象(ts);
      const 格式串 = (f === undefined || f === null) ? 'YYYY-MM-DD HH:mm:ss' : String(f);
      return 格式串.replace(/YYYY/g, String(d.getFullYear())).replace(/MM/g, 补零2(d.getMonth() + 1))
        .replace(/DD/g, 补零2(d.getDate())).replace(/HH/g, 补零2(d.getHours()))
        .replace(/mm/g, 补零2(d.getMinutes())).replace(/ss/g, 补零2(d.getSeconds()))
        .replace(/SSS/g, String(d.getMilliseconds()).padStart(3, '0'));
    },
    解析: function (s, f) {
      const 文 = String(s).trim(); const 格式串 = (f === undefined || f === null) ? 'YYYY-MM-DD HH:mm:ss' : String(f);
      const nums = (文.match(/\d+/g) || []).map(Number);
      if (nums.length < 3) throw new Error('时间.解析：看不懂的时间文本「' + 文 + '」');
      const y = nums[0], mo = nums[1] - 1, day = nums[2];
      const hh = 格式串.indexOf('HH') >= 0 && nums.length >= 4 ? nums[3] : 0;
      const mi = 格式串.indexOf('mm') >= 0 && nums.length >= 5 ? nums[4] : 0;
      const ss = 格式串.indexOf('ss') >= 0 && nums.length >= 6 ? nums[5] : 0;
      return new Date(y, mo, day, hh, mi, ss).getTime();
    },
    年: function (ts) { return 时间对象(ts).getFullYear(); },
    月: function (ts) { return 时间对象(ts).getMonth() + 1; },
    日: function (ts) { return 时间对象(ts).getDate(); },
    时: function (ts) { return 时间对象(ts).getHours(); },
    分: function (ts) { return 时间对象(ts).getMinutes(); },
    秒值: function (ts) { return 时间对象(ts).getSeconds(); },
    星期: function (ts) { return ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][时间对象(ts).getDay()]; }
  };

  function JSON转表(v) {
    if (Array.isArray(v)) return v.map(JSON转表);
    if (v && typeof v === 'object') {
      const o = Object.create(null);
      for (const k of Object.keys(v)) o[k] = JSON转表(v[k]);
      return o;
    }
    return v;
  }
  function JSON可序列(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === 'function') return null;
    if (是字节集(v)) return 字节集转文本(v);
    if (Array.isArray(v)) return v.map(JSON可序列);
    if (v && typeof v === 'object') {
      const o = {};
      for (const k of Object.keys(v)) { if (typeof v[k] === 'function') continue; o[k] = JSON可序列(v[k]); }
      return o;
    }
    if (typeof v === 'number' && !isFinite(v)) return null;
    return v;
  }
  function 字节集转文本(b) { try { return Buffer.from(b.数据).toString('utf8'); } catch (e) { return ''; } }
  const JSON对象 = {
    解析: function (s) {
      try { return JSON转表(JSON.parse(String(s))); }
      catch (e) { throw new Error('JSON 解析失败：' + (e && e.message ? e.message : String(e))); }
    },
    生成: function (v, 缩进) {
      try {
        if (缩进 === false) return JSON.stringify(JSON可序列(v));
        return JSON.stringify(JSON可序列(v), null, 2);
      } catch (e) { throw new Error('JSON 生成失败：' + (e && e.message ? e.message : String(e))); }
    }
  };

  function 正则对象(pattern) {
    try { return new RegExp(String(pattern)); }
    catch (e) { throw new Error('正则表达式写错了：' + (e && e.message ? e.message : String(e))); }
  }
  const 正则 = {
    匹配: function (文, pattern) { return 正则对象(pattern).test(String(文)); },
    查找: function (文, pattern) { const m = 正则对象(pattern).exec(String(文)); return m ? m[0] : ''; },
    查找全部: function (文, pattern) {
      const re = new RegExp(String(pattern), 'g'); const out = []; let m;
      while ((m = re.exec(String(文))) !== null) { out.push(m[0]); if (m[0] === '') re.lastIndex++; }
      return out;
    },
    分组: function (文, pattern) {
      const m = 正则对象(pattern).exec(String(文));
      if (!m) return [];
      return Array.from(m).map(function (x) { return x === undefined ? '' : String(x); });
    },
    替换: function (文, pattern, 新文) {
      try { return String(文).replace(new RegExp(String(pattern), 'g'), String(新文)); }
      catch (e) { throw new Error('正则.替换 失败：' + (e && e.message ? e.message : String(e))); }
    },
    分割: function (文, pattern) { return String(文).split(正则对象(pattern)).map(String); }
  };

  function 取字节(v) { return 是字节集(v) ? Buffer.from(v.数据) : Buffer.from(String(v), 'utf8'); }
  const 编码 = {
    'Base64编码': function (v) { return 取字节(v).toString('base64'); },
    'Base64解码': function (s) {
      const t = String(s).trim();
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(t) || t.length % 4 === 1) throw new Error('编码.Base64解码：不是合法的 Base64 文本');
      try { return 建字节集(Buffer.from(t, 'base64')); } catch (e) { throw new Error('编码.Base64解码：不是合法的 Base64 文本'); }
    },
    URL编码: function (s) { try { return encodeURIComponent(String(s)); } catch (e) { return String(s); } },
    URL解码: function (s) { try { return decodeURIComponent(String(s)); } catch (e) { throw new Error('编码.URL解码：不是合法的 URL 编码文本'); } },
    十六进制编码: function (v) { return Array.from(取字节(v)).map(function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); },
    十六进制解码: function (s) {
      const t = String(s).trim();
      if (t.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(t)) throw new Error('编码.十六进制解码：不是合法的十六进制文本');
      return 建字节集(Buffer.from(t, 'hex'));
    },
    UTF8编码: function (s) { return 建字节集(Buffer.from(String(s), 'utf8')); },
    UTF8解码: function (v) { return 是字节集(v) ? Buffer.from(v.数据).toString('utf8') : String(v); }
  };

  const 随机字符 = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const 随机 = {
    整数: function (lo, hi) {
      let a = 转整数(lo), b = 转整数(hi); if (a > b) { const t = a; a = b; b = t; }
      return a + Math.floor(Math.random() * (b - a + 1));
    },
    小数: function () { return Math.random(); },
    文本: function (n, 字符集) {
      const len = Math.max(0, 转整数(n)); const pool = (字符集 === undefined || 字符集 === null) ? 随机字符 : String(字符集);
      if (!pool) throw new Error('随机.文本 的字符集不能是空文本');
      const chars = 码点数组(pool); let out = '';
      for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
      return out;
    },
    洗牌: function (arr) {
      if (!Array.isArray(arr)) throw new Error('随机.洗牌 需要数组');
      for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
      return arr;
    },
    UUID: function () {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
    }
  };

  const 哈希 = {
    MD5: function (v) { return 十六进制字节(md5字节(取字节(v))); },
    SHA1: function (v) { return 十六进制字节(sha1字节(取字节(v))); },
    SHA256: function (v) { return 十六进制字节(sha256字节(取字节(v))); },
    HMAC: function (算法, 密钥, 数据) {
      const algo = String(算法).toUpperCase().replace(/-/g, '');
      if (['MD5','SHA1','SHA256'].indexOf(algo) < 0) throw new Error('哈希.HMAC 不支持算法：' + algo + '（可用 MD5/SHA1/SHA256）');
      return 十六进制字节(hmac字节(algo, Buffer.from(String(密钥), 'utf8'), 取字节(数据)));
    }
  };

  const 全局对象 = {
    输出, 读入, 长度: 函数长度, 类型: 类型名, 转整数, 转小数, 转文本: 文本化, 布尔: function (v) { const { 真值 } = require('./虚拟机'); return 真值(v); },
    出错, 断言,
    数学, 文本, 数组, 文件, 字节集, 内存, 系统, 网络,
    注册界面, 界面,
    时间, JSON: JSON对象, 正则, 编码, 随机, 哈希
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