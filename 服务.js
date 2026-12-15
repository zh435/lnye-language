/**
 * LNYE 演示服务 · 由 LNYE 编译器自动生成
 * 启动：node 服务.js
 * 改代码请改 服务.lnye，不要直接改这个文件
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const 端口 = 3000;
const 静态文件 = "生成结果.html";

const 路由表 = {
  "GET /api/hello": {
    "类型": "text",
    "内容": "你好，LNYE！这是我自己的后端。"
  },
  "GET /api/info": {
    "类型": "json",
    "内容": {
      "语言": "LNYE",
      "版本": "0.2",
      "集团": "LAIN 玲音",
      "板块": "领樾 科技"
    }
  },
  "POST /api/echo": {
    "类型": "json",
    "内容": {
      "收到": "请求已到达 LNYE 服务"
    }
  }
};

function 发JSON(res, 状态码, 对象) {
  res.writeHead(状态码, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
  });
  res.end(JSON.stringify(对象));
}

function 发文本(res, 状态码, 文本) {
  res.writeHead(状态码, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(String(文本));
}

function 发静态文件(res) {
  if (!静态文件) {
    发文本(res, 404, '这个服务没有配置静态文件');
    return;
  }
  const 路径 = path.join(process.cwd(), 静态文件);
  fs.readFile(路径, (错, 数据) => {
    if (错) {
      发文本(res, 404, '找不到静态文件：' + 静态文件);
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(数据);
  });
}

const 服务 = http.createServer((req, res) => {
  const 地址 = new URL(req.url, 'http://localhost');
  const 键 = req.method + ' ' + 地址.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': '*',
    });
    res.end();
    return;
  }

  const 命中 = 路由表[键];
  if (命中) {
    let 体 = '';
    req.on('data', (块) => (体 += 块));
    req.on('end', () => {
      const 结果 = typeof 命中.内容 === 'function'
        ? 命中.内容({ 查询: Object.fromEntries(地址.searchParams), 请求体: 体 })
        : 命中.内容;
      if (命中.类型 === 'json') 发JSON(res, 200, 结果);
      else 发文本(res, 200, 结果);
    });
    return;
  }

  if (地址.pathname === '/' || 地址.pathname === '/index.html') {
    发静态文件(res);
    return;
  }

  发JSON(res, 404, { 错误: '没有这个接口', 路径: 地址.pathname, 可用: Object.keys(路由表) });
});

服务.listen(端口, () => {
  console.log('');
  console.log('  ✅ LNYE 演示服务 已启动');
  console.log('  地址：http://localhost:' + 端口);
  console.log('  接口：');
  Object.keys(路由表).forEach((k) => console.log('    ' + k));
  console.log('');
});
