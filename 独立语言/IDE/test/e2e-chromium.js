#!/usr/bin/env node
/* 真实 Chromium（无头）端到端测试 v2：画布 + 悬浮抽屉布局 / 三主题 / 真 Worker 运行 / 拖拽 / 手机视图，并截图 */
'use strict';
const puppeteer = require('/tmp/domtest/node_modules/puppeteer-core');
const path = require('path');
const fs = require('fs');
const 输出目录 = path.resolve(__dirname, '../screenshots');
if (!fs.existsSync(输出目录)) fs.mkdirSync(输出目录, { recursive: true });
for (const f of fs.readdirSync(输出目录)) { if (f.endsWith('.png')) fs.unlinkSync(path.join(输出目录, f)); }
const 页面地址 = 'file://' + path.resolve(__dirname, '../../玲语言编译器IDE.html');

let 通过 = 0, 失败 = 0;
const 断言 = (c, n, a) => { if (c) { 通过++; console.log('  ✔ ' + n); } else { 失败++; console.log('  ✖ ' + n + (a ? '  → ' + a : '')); } };
const 等待 = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/local/bin/chromium',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--allow-file-access-from-files', '--window-size=1440,900']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const 控制台错误 = [];
  page.on('pageerror', e => 控制台错误.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') 控制台错误.push('console.error: ' + m.text()); });

  await page.goto(页面地址, { waitUntil: 'load' });
  await page.waitForFunction('!!window.__IDE__', { timeout: 8000 });
  await 等待(500);

  const 量 = (sel) => {
    const el = document.querySelector(sel); if (!el) return null;
    const b = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.left), y: Math.round(b.top), display: cs.display, radius: parseFloat(cs.borderTopLeftRadius) || 0, opacity: Number(cs.opacity) };
  };

  console.log('\n[E2E 1] 启动：画布 + 悬浮抽屉布局（不再是 VSCode 三栏）');
  const 启动 = await page.evaluate(() => {
    const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.left), y: Math.round(b.top), display: cs.display, radius: parseFloat(cs.borderTopLeftRadius) || 0, opacity: Number(cs.opacity) }; };
    return {
      钩子: !!window.__IDE__, 横幅: !!document.getElementById('ide-boot-error'), 标题: document.title,
      主题: document.documentElement.getAttribute('data-theme'),
      画布: r('#editor-area'), 活动栏: r('#activitybar'), 文件抽屉: r('#sidebar'), 状态栏: r('#statusbar'), 面板: r('#panel'), 设计器: r('#designer-pane'),
      侧栏类: document.querySelector('#sidebar').className, 面板类: document.querySelector('#panel').className,
      高亮行数: document.querySelectorAll('#hl-code .hl-line').length, 行号数: document.querySelectorAll('#gutter-inner .ln').length,
      盒子数: document.querySelectorAll('#designer-stage .dbox').length, 字体: getComputedStyle(document.querySelector('#input')).fontSize,
      Worker可用: typeof Worker === 'function',
      品牌: !!document.querySelector('.brand .brand-name') && document.querySelector('.brand .brand-name').textContent,
      视口: { w: window.innerWidth, h: window.innerHeight },
      横向溢出: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  });
  console.log('   布局:', JSON.stringify(启动));
  断言(启动.钩子 && !启动.横幅, '页面启动无报错');
  断言(启动.主题 === 'jade', '默认主题「墨玉深空」jade', 启动.主题);
  断言(启动.品牌 === '玲语言', '顶栏显示品牌区「玲语言 / LNYE STUDIO」');
  断言(启动.画布.w >= 1200 && 启动.画布.h >= 600 && 启动.画布.radius >= 18, '中间大画布（编辑器卡片）占满主体且为大圆角', JSON.stringify(启动.画布));
  断言(启动.活动栏.x < 40 && 启动.活动栏.w <= 64 && 启动.活动栏.radius >= 18, '左侧悬浮图标轨（非 VSCode 贴边条）', JSON.stringify(启动.活动栏));
  断言(启动.文件抽屉.x + 启动.文件抽屉.w <= 0, '文件抽屉默认收起（滑出视口左侧）', JSON.stringify(启动.文件抽屉));
  断言(启动.面板.y >= 启动.视口.h, '输出抽屉默认收起（沉在视口下方）', JSON.stringify(启动.面板));
  断言(启动.设计器.x >= 启动.视口.w || 启动.设计器.opacity === 0, '设计器默认收起（右侧抽屉）', JSON.stringify(启动.设计器));
  断言(启动.盒子数 === 2, '设计器已渲染 2 个盒子（抽屉打开即时可见）', 启动.盒子数);
  断言(启动.高亮行数 >= 60 && 启动.行号数 === 启动.高亮行数, '高亮层与行号层行数一致', 启动.高亮行数 + '/' + 启动.行号数);
  断言(启动.字体 === '14px' && 启动.Worker可用, '编辑器 14px 且浏览器支持 Worker');
  断言(!启动.横向溢出, '桌面无横向溢出');
  await page.screenshot({ path: path.join(输出目录, '桌面-初始-墨玉.png') });

  console.log('\n[E2E 2] 文件抽屉：点图标呼出 / 再点收起 / 点外面自动收起');
  await page.click('#activitybar [data-view="explorer"]');
  await 等待(380);
  let 抽屉 = await page.evaluate(() => { const b = document.querySelector('#sidebar').getBoundingClientRect(); const cs = getComputedStyle(document.querySelector('#sidebar')); return { x: Math.round(b.left), w: Math.round(b.width), h: Math.round(b.height), opacity: Number(cs.opacity), radius: parseFloat(cs.borderTopLeftRadius), hidden: document.querySelector('#sidebar').classList.contains('hidden') }; });
  断言(!抽屉.hidden && 抽屉.x >= 60 && 抽屉.x <= 110 && 抽屉.w >= 280 && 抽屉.h >= 500 && 抽屉.radius >= 18, '点「文件」图标 → 悬浮抽屉滑出（圆角卡片）', JSON.stringify(抽屉));
  const 树 = await page.evaluate(() => ({ 行数: document.querySelectorAll('#file-tree .tree-row').length, 标题: document.querySelector('#side-title').textContent }));
  断言(树.行数 >= 8 && 树.标题 === '文件', '抽屉内文件树正常渲染', JSON.stringify(树));
  await page.screenshot({ path: path.join(输出目录, '桌面-文件抽屉.png') });
  // 抽屉里点一个文件 → 打开
  const 点前 = await page.evaluate(() => window.__IDE__.状态.活动);
  await page.evaluate(() => { const rows = Array.from(document.querySelectorAll('#file-tree .tree-row')); const r = rows.find(x => x.textContent.indexOf('你好.ly') >= 0); r.click(); });
  await 等待(250);
  const 点后 = await page.evaluate(() => ({ 活动: window.__IDE__.状态.活动, 抽屉还开: !document.querySelector('#sidebar').classList.contains('hidden') }));
  断言(点后.活动 === '示例/你好.ly' && 点前 !== 点后.活动, '抽屉里点「你好.ly」→ 画布切换文件', JSON.stringify(点后));
  断言(点后.抽屉还开, '桌面端点文件后抽屉保持打开（可连续选文件）');
  // 点外面（画布中央）→ 自动收起
  await page.mouse.click(700, 500);
  await 等待(380);
  抽屉 = await page.evaluate(() => ({ hidden: document.querySelector('#sidebar').classList.contains('hidden'), x: Math.round(document.querySelector('#sidebar').getBoundingClientRect().left) }));
  断言(抽屉.hidden && 抽屉.x + 330 < 120, '点抽屉外面 → 自动收起', JSON.stringify(抽屉));
  // 再打开 → 点同一个图标收起
  await page.click('#activitybar [data-view="explorer"]');
  await 等待(300);
  await page.click('#activitybar [data-view="explorer"]');
  await 等待(380);
  断言(await page.evaluate(() => document.querySelector('#sidebar').classList.contains('hidden')), '再点同一个图标 → 收起抽屉');
  // 回到 界面演示.ly
  await page.evaluate(() => window.__IDE__.打开文件('示例/界面演示.ly'));
  await 等待(300);

  console.log('\n[E2E 3] 真实点击「运行」→ 输出抽屉自动呼出 + Web Worker 真跑 界面演示.ly');
  await page.click('#btn-run');
  await page.waitForFunction('window.__IDE__.状态.运行中 === false && document.querySelector("#output-content").textContent.indexOf("运行完成") >= 0', { timeout: 10000 });
  await 等待(400);
  const 运行结果 = await page.evaluate(() => ({
    模式: window.__IDE_LAST_RUN_MODE__,
    输出: document.querySelector('#output-content').innerText,
    预览: !!window.__IDE__.状态.最近预览,
    有预览html文件: window.__IDE__.状态.文件['示例/界面预览.html'] !== undefined,
    状态栏: document.querySelector('#sb-status').textContent,
    面板类: document.querySelector('#panel').className,
    面板矩形: (() => { const b = document.querySelector('#panel').getBoundingClientRect(); const cs = getComputedStyle(document.querySelector('#panel')); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), radius: parseFloat(cs.borderTopLeftRadius), opacity: Number(cs.opacity) }; })()
  }));
  断言(运行结果.模式 === 'worker', '运行走的是 Web Worker（不卡界面）', 运行结果.模式);
  断言(!运行结果.面板类.includes('closed') && 运行结果.面板矩形.y < 700 && 运行结果.面板矩形.w >= 1200 && 运行结果.面板矩形.radius >= 18 && 运行结果.面板矩形.opacity === 1, '运行后底部「输出」抽屉自动浮出（圆角悬浮卡片）', JSON.stringify(运行结果.面板矩形));
  断言(运行结果.输出.indexOf('界面数量：1') >= 0 && 运行结果.输出.indexOf('事件绑定数：2') >= 0, '输出含 界面数量：1 / 事件绑定数：2');
  断言(运行结果.输出.indexOf('盒子1：300px × 600px，圆角 15px') >= 0, '输出含 盒子1 属性');
  断言(运行结果.输出.indexOf('【后端】收到「点击」事件') >= 0, '输出含 后端事件触发日志');
  断言(运行结果.输出.indexOf('运行完成') >= 0 && 运行结果.输出.indexOf(' ms') >= 0, '输出含 运行完成 · 用时');
  断言(运行结果.预览 && 运行结果.有预览html文件, '运行后拿到 #lnye 界面 HTML 且同步写入工作区');
  断言(运行结果.状态栏.indexOf('就绪') >= 0, '状态栏回到 就绪');
  await page.screenshot({ path: path.join(输出目录, '桌面-运行后-输出抽屉.png') });

  console.log('\n[E2E 4] 网页预览弹窗 + iframe 真实渲染');
  await page.click('#btn-preview');
  await page.waitForFunction('!!document.querySelector("#preview-frame")', { timeout: 8000 });
  await 等待(300);
  const 预览 = await page.evaluate(() => {
    const f = document.querySelector('#preview-frame'); const r = f.getBoundingClientRect();
    let 内文字 = ''; try { 内文字 = f.contentDocument ? f.contentDocument.body.innerText.slice(0, 80) : ''; } catch (e) { 内文字 = '（不可读）'; }
    return { w: Math.round(r.width), h: Math.round(r.height), srcdocHasBox: (f.getAttribute('srcdoc') || '').indexOf('盒子1') >= 0, 内文字 };
  });
  断言(预览.w > 500 && 预览.h > 300, '预览 iframe 有真实尺寸', JSON.stringify(预览).slice(0, 80));
  断言(预览.srcdocHasBox, '预览 iframe srcdoc 含生成的界面 HTML');
  await page.screenshot({ path: path.join(输出目录, '桌面-预览弹窗.png') });
  await page.click('#modal-root .modal-head .icon-btn');
  await 等待(200);

  console.log('\n[E2E 5] 设计器抽屉：点 ◲ 呼出 → 真实点击盒子2 → 鼠标拖拽');
  await page.click('#btn-split-toggle');
  await 等待(450);
  const 设计器 = await page.evaluate(() => { const el = document.querySelector('#designer-pane'); const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), opacity: Number(cs.opacity), radius: parseFloat(cs.borderTopLeftRadius), open: el.classList.contains('open') }; });
  断言(设计器.open && 设计器.opacity === 1 && 设计器.x + 设计器.w <= 1440 && 设计器.x >= 700 && 设计器.w >= 500 && 设计器.radius >= 18, '点 ◲ → 设计器抽屉从右侧滑出（悬浮在画布上）', JSON.stringify(设计器));
  // 属性面板调高把手：向上拖 90px → 变高；双击收起 / 展开
  const 调高前 = await page.evaluate(() => ({ props: Math.round(document.querySelector('#designer-props').getBoundingClientRect().height), canvas: Math.round(document.querySelector('#designer-canvas').getBoundingClientRect().height) }));
  const 柄 = await page.evaluate(() => { const r = document.querySelector('#props-resizer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(柄.x, 柄.y); await page.mouse.down(); await page.mouse.move(柄.x, 柄.y - 90, { steps: 6 }); await page.mouse.up();
  await 等待(160);
  const 调高后 = await page.evaluate(() => ({ props: Math.round(document.querySelector('#designer-props').getBoundingClientRect().height), canvas: Math.round(document.querySelector('#designer-canvas').getBoundingClientRect().height), 存: JSON.parse(localStorage.getItem('lnye_ide_v1_属性面板高') || 'null'), 柄y: Math.round(document.querySelector('#props-resizer').getBoundingClientRect().top) }));
  断言(调高后.props - 调高前.props >= 80 && 调高后.canvas < 调高前.canvas && 调高后.存 === 调高后.props, '拖动属性面板把手向上 90px → 面板变高、画布变矮、高度已记住', 调高前.props + '→' + 调高后.props + ' 存=' + 调高后.存);
  await page.evaluate(() => document.querySelector('#props-resizer').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
  await 等待(120);
  const 收起 = await page.evaluate(() => Math.round(document.querySelector('#designer-props').getBoundingClientRect().height));
  断言(收起 < 10, '双击把手 → 属性面板收起', String(收起));
  await page.evaluate(() => document.querySelector('#props-resizer').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
  await 等待(120);
  const 展开 = await page.evaluate(() => Math.round(document.querySelector('#designer-props').getBoundingClientRect().height));
  断言(展开 >= 调高后.props - 2, '再双击把手 → 恢复上次拖好的高度', String(展开));
  // 拖回默认附近（往下 60px），后续点选/拖拽在舒适区域进行
  const 柄b = await page.evaluate(() => { const r = document.querySelector('#props-resizer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(柄b.x, 柄b.y); await page.mouse.down(); await page.mouse.move(柄b.x, 柄b.y + 60, { steps: 4 }); await page.mouse.up();
  await 等待(160);

  const 盒2中心 = await page.evaluate(() => { const el = document.querySelector('#designer-stage .dbox[data-path="0.0"]'); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; });
  断言(Math.round(盒2中心.w) === 50 && Math.round(盒2中心.h) === 50, '画布上 盒子2 真实渲染为 50×50 像素', JSON.stringify(盒2中心));
  await page.mouse.click(盒2中心.x, 盒2中心.y);
  await 等待(180);
  const 选中 = await page.evaluate(() => ({ 选: window.__IDE__.状态.选中, 属性名: (document.querySelector('#designer-props .dp-name') || {}).textContent, 宽值: (document.querySelector('#designer-props input[data-prop="宽"]') || {}).value }));
  断言(选中.选 && 选中.选.join('.') === '0.0' && 选中.属性名 === '盒子2' && 选中.宽值 === '50px', '真实点击盒子2 → 选中且属性面板显示 宽 50px', JSON.stringify(选中));
  const 盒2新位置 = await page.evaluate(() => { const el = document.querySelector('#designer-stage .dbox[data-path="0.0"]'); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(盒2新位置.x, 盒2新位置.y);
  await page.mouse.down();
  await page.mouse.move(盒2新位置.x + 40, 盒2新位置.y + 30, { steps: 6 });
  await page.mouse.up();
  await 等待(220);
  const 拖拽后 = await page.evaluate(() => ({ 文本: window.__IDE__.读取文本(), 诊断: window.__IDE__.状态.诊断[window.__IDE__.状态.活动] }));
  断言(/左=40px;/.test(拖拽后.文本) && /上=30px;/.test(拖拽后.文本), '鼠标拖拽 盒子2 (+40,+30) → 源码写入 左=40px; 上=30px;', (拖拽后.文本.match(/左=\d+px;|上=\d+px;/g) || []).join(','));
  断言(拖拽后.诊断 === null, '拖拽改源码后仍可编译');
  await page.screenshot({ path: path.join(输出目录, '桌面-设计器抽屉-拖拽选中.png') });

  console.log('\n[E2E 6] 属性面板改值 → 画布 & 源码同步');
  await page.evaluate(() => {
    const inp = document.querySelector('#designer-props input[data-prop="圆角"]');
    inp.value = '25px'; inp.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await 等待(160);
  const 改圆角 = await page.evaluate(() => ({ 文本: window.__IDE__.读取文本(), 半径: getComputedStyle(document.querySelector('#designer-stage .dbox[data-path="0.0"]')).borderTopLeftRadius }));
  断言(/圆角=25px;/.test(改圆角.文本) && 改圆角.半径 === '25px', '属性面板 圆角→25px 写回源码且画布样式真实生效', 改圆角.半径);

  console.log('\n[E2E 7] 真实键盘输入：补全 + 诊断 + 撤销');
  await page.evaluate(() => { const ta = document.querySelector('#input'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); });
  await page.keyboard.type('\n输');
  await 等待(140);
  const 补 = await page.evaluate(() => ({ 显: document.querySelector('#autocomplete').style.display, 项: Array.from(document.querySelectorAll('#autocomplete .ac-name')).map(e => e.textContent).slice(0, 5) }));
  断言(补.显 === 'block' && 补.项.indexOf('输出') >= 0, '真实键盘输入「输」→ 补全弹窗列出 输出', JSON.stringify(补));
  await page.keyboard.press('Enter');
  await 等待(90);
  断言((await page.evaluate(() => window.__IDE__.读取文本())).endsWith('输出'), '回车接受补全 → 文本结尾为 输出');
  await page.keyboard.type('\n定义 = ;');
  await 等待(520);
  const 诊 = await page.evaluate(() => ({ 诊: window.__IDE__.状态.诊断[window.__IDE__.状态.活动], 波浪: document.querySelectorAll('#hl-code .hl-line.err').length, 问题: document.querySelectorAll('#problems-content .problem-item').length, 计数: document.querySelector('#prob-count').textContent }));
  断言(!!诊.诊 && 诊.波浪 >= 1 && 诊.问题 === 1 && 诊.计数 === '1', '真实输入错误代码 → 诊断 / 波浪线 / 问题面板联动', JSON.stringify(诊.诊));
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await 等待(420);

  console.log('\n[E2E 8] 命令面板 / 终端 / 三主题切换');
  await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('P'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
  await 等待(180);
  断言(await page.evaluate(() => document.querySelector('#palette-overlay').classList.contains('open')), 'Ctrl+Shift+P 打开命令面板');
  await page.keyboard.type('终端');
  await 等待(120);
  await page.keyboard.press('Enter');
  await 等待(180);
  断言(await page.evaluate(() => document.querySelector('#terminal-content').classList.contains('active') && !document.querySelector('#panel').classList.contains('closed')), '命令面板执行「面板：显示终端」→ 输出抽屉切到终端');
  await page.click('#term-input');
  await page.keyboard.type('编译');
  await page.keyboard.press('Enter');
  await 等待(220);
  const 终端 = await page.evaluate(() => document.querySelector('#term-out').innerText);
  断言(终端.indexOf('已编译 → 示例/界面演示.lyc') >= 0, '终端输入 编译 → 生成 .lyc', 终端.slice(-100).replace(/\n/g, ' | '));
  await page.keyboard.type('反汇编 示例/界面演示.ly');
  await page.keyboard.press('Enter');
  await 等待(220);
  断言(await page.evaluate(() => document.querySelector('#term-out').innerText.indexOf('常量池') >= 0), '终端 反汇编 输出指令清单');
  // 关掉设计器抽屉，看完整三主题画面
  await page.click('#btn-split-toggle');
  await 等待(350);

  const 主题序 = [];
  for (let i = 0; i < 3; i++) {
    await page.click('#btn-theme');
    await 等待(260);
    const t = await page.evaluate(() => ({ attr: document.documentElement.getAttribute('data-theme'), bg: getComputedStyle(document.body).backgroundColor, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(), canvas: getComputedStyle(document.querySelector('#editor-area')).borderTopLeftRadius }));
    主题序.push(t);
    if (t.attr === 'paper') await page.screenshot({ path: path.join(输出目录, '桌面-主题2-宣纸朱砂.png') });
    if (t.attr === 'glass') await page.screenshot({ path: path.join(输出目录, '桌面-主题3-霓虹玻璃.png') });
  }
  console.log('   主题循环:', JSON.stringify(主题序));
  断言(主题序[0].attr === 'paper' && 主题序[1].attr === 'glass' && 主题序[2].attr === 'jade', '主题按钮循环：墨玉深空 → 宣纸朱砂 → 霓虹玻璃 → 墨玉深空');
  断言(主题序[0].accent === '#c0392b' && 主题序[1].accent === '#ff8a3d', '宣纸朱砂=朱砂红、霓虹玻璃=琥珀橙（无蓝紫）', 主题序.map(x => x.accent).join(' / '));
  断言(主题序[0].bg !== 主题序[1].bg, '切主题后背景色真实变化', 主题序[0].bg + ' vs ' + 主题序[1].bg);

  console.log('\n[E2E 9] 手机尺寸 (390×844)');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await 等待(420);
  const 手机 = await page.evaluate(() => {
    const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.left), y: Math.round(b.top), display: cs.display }; };
    return { 活动栏: r('#activitybar'), 编辑器: r('#editor-pane'), 设计器: r('#designer-pane'), 切换条: r('#mobile-switch'), 画布: r('#editor-area'), 视口: { w: window.innerWidth, h: window.innerHeight }, 菜单隐藏: getComputedStyle(document.querySelector('#menubar')).display === 'none', 汉堡显示: getComputedStyle(document.querySelector('#btn-mobile-menu')).display !== 'none', 横向溢出: document.documentElement.scrollWidth > window.innerWidth + 1 };
  });
  console.log('   手机布局:', JSON.stringify(手机));
  断言(手机.视口.w === 390 && 手机.活动栏.y > 760 && 手机.活动栏.h === 56 && 手机.活动栏.x >= 8, '手机端：悬浮活动栏移到底部（左右留边、圆角）', JSON.stringify(手机.活动栏));
  断言(手机.菜单隐藏 && 手机.汉堡显示, '手机端隐藏菜单栏、显示 ☰（打开命令面板）');
  断言(手机.切换条 && 手机.切换条.h >= 36, '手机端显示 代码/设计器 切换胶囊');
  断言(手机.编辑器.w >= 370 && 手机.编辑器.h > 300 && 手机.设计器.w === 0, '手机端默认代码视图，设计器抽屉隐藏', JSON.stringify(手机.编辑器));
  断言(手机.画布.w >= 370 && !手机.横向溢出, '手机端画布铺满且无横向溢出', JSON.stringify(手机.画布));
  await page.screenshot({ path: path.join(输出目录, '手机-代码视图.png') });

  // 手机：文件抽屉
  await page.click('#activitybar [data-view="explorer"]');
  await 等待(420);
  const 手机抽屉 = await page.evaluate(() => { const b = document.querySelector('#sidebar').getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), hidden: document.querySelector('#sidebar').classList.contains('hidden') }; });
  断言(!手机抽屉.hidden && 手机抽屉.x >= 6 && 手机抽屉.w >= 360 && 手机抽屉.y >= 50 && 手机抽屉.h >= 500, '手机端文件抽屉从底部栏上方浮出', JSON.stringify(手机抽屉));
  await page.screenshot({ path: path.join(输出目录, '手机-文件抽屉.png') });
  // 手机：点抽屉外（顶栏区域）收起
  await page.mouse.click(195, 22);
  await 等待(420);
  断言(await page.evaluate(() => document.querySelector('#sidebar').classList.contains('hidden')), '手机端点抽屉外 → 收起');

  // 手机：切到设计器视图
  await page.click('#mobile-switch [data-mv="designer"]');
  await 等待(300);
  const 手机设计 = await page.evaluate(() => { const el = document.querySelector('#designer-pane'); const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { w: Math.round(b.width), h: Math.round(b.height), opacity: Number(cs.opacity), 盒子数: document.querySelectorAll('#designer-stage .dbox').length, 属性面板: Math.round(document.querySelector('#designer-props').getBoundingClientRect().height), 状: JSON.stringify({ 开: window.__IDE__.状态.设计器开, 活动: window.__IDE__.状态.活动, 视图: window.__IDE__.状态.移动视图, cls: el.className }), html: document.querySelector('#designer-canvas').innerHTML.slice(0, 160) }; });
  断言(手机设计.w >= 360 && 手机设计.h > 400 && 手机设计.opacity === 1 && 手机设计.盒子数 >= 2, '手机端设计器抽屉占满屏并能点选（有属性面板）', JSON.stringify(手机设计));
  // 手机：拖动属性面板把手向上 90px → 面板变高（触屏同样的 pointer 逻辑）
  const 手前 = await page.evaluate(() => Math.round(document.querySelector('#designer-props').getBoundingClientRect().height));
  const 手柄 = await page.evaluate(() => { const r = document.querySelector('#props-resizer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(手柄.x, 手柄.y); await page.mouse.down(); await page.mouse.move(手柄.x, 手柄.y - 90, { steps: 6 }); await page.mouse.up();
  await 等待(160);
  const 手后 = await page.evaluate(() => Math.round(document.querySelector('#designer-props').getBoundingClientRect().height));
  断言(手后 - 手前 >= 75, '手机端拖动属性面板把手 → 面板高度可调', 手前 + '→' + 手后);
  await page.screenshot({ path: path.join(输出目录, '手机-设计器视图.png') });
  await page.click('#mobile-switch [data-mv="code"]');
  await 等待(250);
  // 手机 ☰ 命令面板
  await page.click('#btn-mobile-menu');
  await 等待(180);
  断言(await page.evaluate(() => document.querySelector('#palette-overlay').classList.contains('open')), '手机 ☰ 打开命令面板');
  await page.screenshot({ path: path.join(输出目录, '手机-命令面板.png') });
  await page.keyboard.press('Escape');

  console.log('\n[E2E 10] 控制台错误检查');
  断言(控制台错误.length === 0, '全程无 console.error / pageerror', 控制台错误.slice(0, 3).join(' ; '));

  console.log('\n================ Chromium E2E：通过 ' + 通过 + ' 项，失败 ' + 失败 + ' 项 ================');
  await browser.close();
  process.exit(失败 ? 1 : 0);
})().catch(e => { console.error('E2E 异常：', e); process.exit(2); });