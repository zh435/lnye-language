'use strict';
/* 玲语言 · 网络助手：由标准库 spawnSync 同步调用，实际用 fetch 发请求，结果以 JSON 打到 stdout。 */
const fs = require('fs');

(async function () {
  let 输入 = '';
  try { 输入 = fs.readFileSync(0, 'utf8'); } catch (e) { /* ignore */ }
  let 请求;
  try { 请求 = JSON.parse(输入 || '{}'); }
  catch (e) { process.stdout.write(JSON.stringify({ 成功: false, 错误: '请求参数不是合法 JSON' })); return; }

  const 方法 = 请求.方法 || 'GET';
  const 地址 = 请求.地址;
  if (!/^https?:\/\//i.test(String(地址 || ''))) {
    process.stdout.write(JSON.stringify({ 成功: false, 错误: '地址只支持 http:// 或 https:// 开头' }));
    return;
  }
  const 头 = {};
  if (请求.头 && typeof 请求.头 === 'object') {
    for (const k of Object.keys(请求.头)) {
      if (请求.头[k] !== null && 请求.头[k] !== undefined) 头[k] = String(请求.头[k]);
    }
  }
  const 选项 = { method: 方法, headers: 头, redirect: 'follow' };
  if (!/^(GET|HEAD)$/i.test(方法) && 请求.内容) 选项.body = String(请求.内容);
  const 超时 = Number(请求.超时) > 0 ? Number(请求.超时) : 15000;
  try { 选项.signal = AbortSignal.timeout(超时); } catch (e) { /* 老 Node 不支持就忽略 */ }

  try {
    const 响应 = await fetch(String(地址), 选项);
    const 内容 = await 响应.text();
    const 响应头 = {};
    响应.headers.forEach(function (v, k) { 响应头[k] = v; });
    process.stdout.write(JSON.stringify({ 成功: true, 状态: 响应.status, 内容, 头: 响应头 }));
  } catch (e) {
    const 信息 = e && e.name === 'TimeoutError' ? ('请求超时（' + 超时 + ' 毫秒）') : (e && e.cause && e.cause.code ? e.cause.code + '：' + e.message : String((e && e.message) || e));
    process.stdout.write(JSON.stringify({ 成功: false, 错误: 信息 }));
  }
})();