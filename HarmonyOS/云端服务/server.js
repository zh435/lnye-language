#!/usr/bin/env node
/**
 * LNYE 云端同步服务（零依赖，Node 14+）
 * -----------------------------------------------------------------
 * 功能：账号注册 / 登录 / 同一账号多设备共享 .lnye 文件
 * 启动：node server.js [端口]        默认 8080
 * 数据：同目录 data/（users.json、files.json、tokens.json），首次运行自动创建
 * 静态：若上级目录有 LNYE编译器-单文件.html，会直接挂在 / 上，一个命令跑起整站
 *
 * 接口（全部 /api 前缀，JSON，CORS 全开）：
 *   POST /api/register  {账号, 密码}
 *   POST /api/login     {账号, 密码}          → {token, 账号}
 *   GET  /api/me        Authorization: Bearer <token>
 *   GET  /api/files                           → [{名, 大小, 更新}]
 *   GET  /api/file?名=xx                      → {名, 内容, 更新}
 *   PUT  /api/file      {名, 内容}            → 覆盖保存
 *   DELETE /api/file?名=xx
 *   POST /api/logout
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const 端口 = parseInt(process.argv[2] || process.env.PORT || '8080', 10);
const 根 = __dirname;
const 数据目录 = path.join(根, 'data');
const 用户文件 = path.join(数据目录, 'users.json');
const 内容文件 = path.join(数据目录, 'files.json');
const 令牌文件 = path.join(数据目录, 'tokens.json');

fs.mkdirSync(数据目录, { recursive: true });

function 读JSON(p, 默认) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return 默认; }
}
function 写JSON(p, v) {
  const 临时 = p + '.tmp';
  fs.writeFileSync(临时, JSON.stringify(v, null, 2), 'utf8');
  fs.renameSync(临时, p);
}

let 用户 = 读JSON(用户文件, {});
let 云端 = 读JSON(内容文件, {});
let 令牌 = 读JSON(令牌文件, {});

function 保存全部() { 写JSON(用户文件, 用户); 写JSON(内容文件, 云端); 写JSON(令牌文件, 令牌); }

function 哈希(密码, 盐) {
  return crypto.pbkdf2Sync(String(密码), 盐, 120000, 32, 'sha256').toString('hex');
}
const 令牌有效 = 7 * 24 * 3600 * 1000;

function 发(res, 码, 体, 类型) {
  const 是字节 = Buffer.isBuffer(体);
  const 数据 = 是字节 ? 体 : (typeof 体 === 'string' ? 体 : JSON.stringify(体));
  res.writeHead(码, {
    'Content-Type': (类型 || 'application/json') + '; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Cache-Control': 'no-store'
  });
  res.end(数据);
}
function 错(res, 码, 信息) { 发(res, 码, { ok: false, 错误: 信息 }); }

function 读体(req) {
  return new Promise((resolve, reject) => {
    let 块 = [];
    let 长 = 0;
    req.on('data', (c) => {
      长 += c.length;
      if (长 > 8 * 1024 * 1024) { reject(new Error('请求体太大（上限 8MB）')); req.destroy(); return; }
      块.push(c);
    });
    req.on('end', () => {
      const 文 = Buffer.concat(块).toString('utf8');
      if (!文) return resolve({});
      try { resolve(JSON.parse(文)); } catch (e) { reject(new Error('JSON 解析失败')); }
    });
    req.on('error', reject);
  });
}

function 取账号(req) {
  const h = req.headers['authorization'] || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (!m) return null;
  const rec = 令牌[m[1]];
  if (!rec) return null;
  if (Date.now() > rec.过期) { delete 令牌[m[1]]; 保存全部(); return null; }
  return rec.账号;
}

function 校名(名) {
  const n = String(名 || '').trim().replace(/[\\/:*?"<>|]/g, '_');
  if (!n) return null;
  if (n.length > 120) return null;
  return /\.lnye$/i.test(n) ? n : n + '.lnye';
}

const 页面候选 = [
  path.join(根, 'index.html'),
  path.join(根, '..', '..', 'LNYE编译器.html'),        // 仓库根单文件网页（核心已内联）
  path.join(根, '..', '..', 'LNYE编译器-单文件.html'),  // 兼容旧命名
  path.join(根, '..', '..', '编辑器.html'),            // 兜底：源码版编辑器（需同目录 核心.js）
  path.join(根, '..', 'LNYE编译器.html')               // 兼容：服务若放在 HarmonyOS/ 同级目录
];

const 服务器 = http.createServer(async (req, res) => {
  const 方法 = req.method || 'GET';
  const 解析 = new URL(req.url, 'http://localhost');
  const 路径 = decodeURIComponent(解析.pathname);

  if (方法 === 'OPTIONS') return 发(res, 204, '');

  try {
    if (路径 === '/api/register' && 方法 === 'POST') {
      const b = await 读体(req);
      const 账号 = String(b.账号 || '').trim();
      const 密码 = String(b.密码 || '');
      if (!/^[\w\u4e00-\u9fa5@.\-]{2,32}$/.test(账号)) return 错(res, 400, '账号需 2-32 位，可用字母数字下划线中文');
      if (密码.length < 6) return 错(res, 400, '密码至少 6 位');
      if (用户[账号]) return 错(res, 409, '这个账号已被注册');
      const 盐 = crypto.randomBytes(16).toString('hex');
      用户[账号] = { 盐: 盐, 密码: 哈希(密码, 盐), 创建: Date.now() };
      云端[账号] = 云端[账号] || {};
      保存全部();
      return 发(res, 200, { ok: true, 账号: 账号 });
    }

    if (路径 === '/api/login' && 方法 === 'POST') {
      const b = await 读体(req);
      const 账号 = String(b.账号 || '').trim();
      const 密码 = String(b.密码 || '');
      const u = 用户[账号];
      if (!u || 哈希(密码, u.盐) !== u.密码) return 错(res, 401, '账号或密码不对');
      const t = crypto.randomBytes(24).toString('hex');
      令牌[t] = { 账号: 账号, 过期: Date.now() + 令牌有效 };
      保存全部();
      return 发(res, 200, { ok: true, token: t, 账号: 账号 });
    }

    if (路径 === '/api/logout' && 方法 === 'POST') {
      const h = req.headers['authorization'] || '';
      const m = /^Bearer\s+(.+)$/i.exec(h);
      if (m && 令牌[m[1]]) { delete 令牌[m[1]]; 保存全部(); }
      return 发(res, 200, { ok: true });
    }

    if (路径 === '/api/me' && 方法 === 'GET') {
      const a = 取账号(req);
      if (!a) return 错(res, 401, '登录已过期，请重新登录');
      return 发(res, 200, { ok: true, 账号: a });
    }

    if (路径 === '/api/files' && 方法 === 'GET') {
      const a = 取账号(req);
      if (!a) return 错(res, 401, '请先登录');
      const 表 = 云端[a] || {};
      const 列表 = Object.keys(表).map((k) => ({ 名: k, 大小: Buffer.byteLength(表[k].内容 || '', 'utf8'), 更新: 表[k].更新 || 0 }));
      列表.sort((x, y) => y.更新 - x.更新);
      return 发(res, 200, { ok: true, 账号: a, 文件: 列表 });
    }

    if (路径 === '/api/file' && 方法 === 'GET') {
      const a = 取账号(req);
      if (!a) return 错(res, 401, '请先登录');
      const 名 = 校名(解析.searchParams.get('名'));
      const rec = 名 && 云端[a] && 云端[a][名];
      if (!rec) return 错(res, 404, '云端没有这个文件');
      return 发(res, 200, { ok: true, 名: 名, 内容: rec.内容 || '', 更新: rec.更新 || 0 });
    }

    if (路径 === '/api/file' && 方法 === 'PUT') {
      const a = 取账号(req);
      if (!a) return 错(res, 401, '请先登录');
      const b = await 读体(req);
      const 名 = 校名(b.名);
      if (!名) return 错(res, 400, '文件名不合法');
      云端[a] = 云端[a] || {};
      云端[a][名] = { 内容: String(b.内容 == null ? '' : b.内容), 更新: Date.now() };
      保存全部();
      return 发(res, 200, { ok: true, 名: 名, 更新: 云端[a][名].更新 });
    }

    if (路径 === '/api/file' && 方法 === 'DELETE') {
      const a = 取账号(req);
      if (!a) return 错(res, 401, '请先登录');
      const 名 = 校名(解析.searchParams.get('名'));
      if (!名 || !云端[a] || !云端[a][名]) return 错(res, 404, '云端没有这个文件');
      delete 云端[a][名];
      保存全部();
      return 发(res, 200, { ok: true });
    }

    if (路径.startsWith('/api/')) return 错(res, 404, '接口不存在');

    // ---- 静态：单文件网页 ----
    if (方法 === 'GET' && (路径 === '/' || 路径 === '/index.html')) {
      for (const 候选 of 页面候选) {
        if (fs.existsSync(候选)) {
          return 发(res, 200, fs.readFileSync(候选), 'text/html');
        }
      }
      return 发(res, 404, '没找到单文件网页（把 LNYE编译器-单文件.html 放到上级目录，或直接用文件地址打开编辑器）', 'text/plain');
    }

    发(res, 404, 'Not Found', 'text/plain');
  } catch (e) {
    错(res, 500, e.message || '服务器内部错误');
  }
});

服务器.listen(端口, '0.0.0.0', () => {
  console.log('');
  console.log('  LNYE 云端同步服务已启动');
  console.log('  本机：  http://localhost:' + 端口 + '/');
  console.log('  局域网：http://<本机IP>:' + 端口 + '/   （手机与电脑同网即可用同一账号互通文件）');
  console.log('  数据目录：' + 数据目录);
  console.log('  停止：Ctrl + C');
  console.log('');
});
