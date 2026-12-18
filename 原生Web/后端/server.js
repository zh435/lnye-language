/* ============================================================
 * LNYE 原生 · 后端服务（纯 Node，无第三方依赖）
 *   能力：托管编辑器网页 / 项目文件读写 / 服务端编译 / 导出 HTML
 *   启动：node 原生.js 服务   （或 node 后端/server.js）
 *   默认：http://127.0.0.1:5173
 * ============================================================ */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { 编译原生 } = require('../src/代码生成.js');

const 根 = path.resolve(__dirname, '..');
const 项目根 = (process.env.LNYE_DIR || process.env.LNYE项目目录) ? path.resolve(process.env.LNYE_DIR || process.env.LNYE项目目录) : path.join(根, '示例');
const 端口 = Number(process.env.LNYE_PORT || process.env.PORT || 5173);
const 版本 = require('../package.json').version;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.lnye': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2'
};

function 安全路径(相对) {
  const 干净 = String(相对 || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const p = path.resolve(项目根, 干净);
  if (p !== 项目根 && !p.startsWith(项目根 + path.sep)) throw new Error('路径越界');
  return p;
}

function 回JSON(res, 码, 对象) {
  const 文 = JSON.stringify(对象);
  res.writeHead(码, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(文);
}

function 读体(req) {
  return new Promise((resolve, reject) => {
    let 缓冲 = [];
    let 长 = 0;
    req.on('data', c => {
      长 += c.length;
      if (长 > 8 * 1024 * 1024) { reject(new Error('请求太大（超过 8MB）')); req.destroy(); return; }
      缓冲.push(c);
    });
    req.on('end', () => {
      const 文 = Buffer.concat(缓冲).toString('utf8');
      if (!文) return resolve({});
      try { resolve(JSON.parse(文)); } catch (e) { reject(new Error('请求体不是合法 JSON')); }
    });
    req.on('error', reject);
  });
}

function 列目录(绝对) {
  return fs.readdirSync(绝对, { withFileTypes: true }).map(d => {
    const 全 = path.join(绝对, d.name);
    let 大小 = 0, 改 = 0;
    try { const st = fs.statSync(全); 大小 = st.size; 改 = st.mtimeMs; } catch (e) {}
    return { 名: d.name, 目录: d.isDirectory(), 大小: 大小, 修改: 改 };
  }).sort((a, b) => (a.目录 === b.目录 ? a.名.localeCompare(b.名, 'zh') : a.目录 ? -1 : 1));
}

const 服务 = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  let 路;
  try { 路 = decodeURIComponent(u.pathname); } catch (e) { 路 = u.pathname; }
  // 中文接口名与英文接口名等价（curl 直接发中文路径会被 Node 拒成 400，浏览器会自动编码）
  const 别名 = { '/api/信息': '/api/info', '/api/列表': '/api/list', '/api/读取': '/api/read',
                 '/api/保存': '/api/save', '/api/编译': '/api/compile', '/api/导出': '/api/export' };
  路 = 别名[路] || 路;

  try {
    // ---- 接口 ----
    if (路 === '/api/info') {
      return 回JSON(res, 200, { ok: true, 版本, 项目目录: 项目根 });
    }

    if (路 === '/api/list') {
      const p = 安全路径(u.searchParams.get('path') || '');
      if (!fs.existsSync(p) || !fs.statSync(p).isDirectory()) return 回JSON(res, 404, { ok: false, 错误: '目录不存在' });
      return 回JSON(res, 200, { ok: true, 路径: path.relative(项目根, p), 条目: 列目录(p) });
    }

    if (路 === '/api/read') {
      const p = 安全路径(u.searchParams.get('path') || '');
      if (!fs.existsSync(p)) return 回JSON(res, 404, { ok: false, 错误: '文件不存在' });
      return 回JSON(res, 200, { ok: true, 内容: fs.readFileSync(p, 'utf8') });
    }

    if (路 === '/api/save' && req.method === 'POST') {
      const 体 = await 读体(req);
      const p = 安全路径(体.path || '');
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, String(体.content == null ? '' : 体.content), 'utf8');
      return 回JSON(res, 200, { ok: true, 路径: path.relative(项目根, p) });
    }

    if (路 === '/api/compile' && req.method === 'POST') {
      const 体 = await 读体(req);
      const r = 编译原生(String(体.code || ''), { 文件: 体.文件 || '<在线>' });
      return 回JSON(res, 200, {
        ok: true, html: r.html, 警告: r.警告, 统计: r.统计, 耗时: r.耗时, 变量: r.变量
      });
    }

    if (路 === '/api/export' && req.method === 'POST') {
      const 体 = await 读体(req);
      const r = 编译原生(String(体.code || ''), { 文件: 体.文件 || '<在线>' });
      const 名 = String(体.输出 || 'index.html').replace(/[^\w\u4e00-\u9fa5.\-]/g, '_');
      const p = 安全路径(名);
      fs.writeFileSync(p, r.html, 'utf8');
      return 回JSON(res, 200, { ok: true, 路径: path.relative(项目根, p), 字节: Buffer.byteLength(r.html) });
    }

    // ---- 静态 ----
    let 文件;
    if (路 === '/' || 路 === '/index.html') {
      文件 = path.join(根, fs.existsSync(path.join(根, '原生编译器.html')) ? '原生编译器.html' : '编辑器.html');
    } else if (路.startsWith('/预览/') || 路.startsWith('/preview/')) {
      // 直接把项目里的 .lnye 编成页面看
      const 名 = 路.replace(/^\/(预览|preview)\//, '');
      const p = 安全路径(名);
      if (!fs.existsSync(p)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('没有这个文件'); }
      const r = 编译原生(fs.readFileSync(p, 'utf8'), { 文件: 名 });
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(r.html);
    } else {
      文件 = 安全路径(路.slice(1));
    }

    if (!fs.existsSync(文件) || fs.statSync(文件).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 找不到：' + 路);
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(文件).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 路.endsWith('.lnye') ? 'no-store' : 'public, max-age=60'
    });
    fs.createReadStream(文件).pipe(res);
  } catch (e) {
    回JSON(res, 500, { ok: false, 错误: String(e && e.message || e) });
  }
});

服务.listen(端口, () => {
  console.log(`▶ LNYE 原生编辑器：http://127.0.0.1:${端口}`);
  console.log(`  项目目录：${项目根}`);
  console.log(`  （直接看某个文件编译结果：/预览/文件名.lnye）`);
});