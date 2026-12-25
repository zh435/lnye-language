#!/usr/bin/env node
/* jsdom 冒烟测试：加载单文件 IDE，验证 编辑器 / 高亮 / 设计器 / 双向同步 / 运行 / 预览 / 命令面板 / 终端 */
'use strict';
const fs = require('fs');
const path = require('path');
let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require('/tmp/domtest/node_modules/jsdom')); }
catch (e) { ({ JSDOM, VirtualConsole } = require('/home/user/.lnye-build-tools/node_modules/jsdom')); }

const HTML路径 = path.resolve(__dirname, '../../玲语言编译器IDE.html');
const html = fs.readFileSync(HTML路径, 'utf8');

const vc = new VirtualConsole();
const 页面错误 = [];
vc.on('jsdomError', (e) => { 页面错误.push('jsdomError: ' + (e && e.message || e)); });
vc.on('error', (...a) => { 页面错误.push('console.error: ' + a.join(' ')); });

const dom = new JSDOM(html, {
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  url: 'https://lnye.local/ide',
  virtualConsole: vc,
  beforeParse(window) {
    try { window.localStorage.clear(); } catch (e) {}
  }
});
const { window } = dom;
const { document } = window;

let 通过 = 0, 失败 = 0;
function 断言(条件, 名称, 附加) {
  if (条件) { 通过++; console.log('  ✔ ' + 名称); }
  else { 失败++; console.log('  ✖ ' + 名称 + (附加 ? '  → ' + 附加 : '')); }
}
const 等待 = (ms) => new Promise(r => setTimeout(r, ms));
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
function 派发(el, 类型, 属性) {
  if (!el) return;
  const ev = new window.MouseEvent(类型, Object.assign({ bubbles: true, cancelable: true }, 属性 || {}));
  el.dispatchEvent(ev);
}
function 派发键(el, key, 属性) {
  if (!el) return;
  const ev = new window.KeyboardEvent('keydown', Object.assign({ key, bubbles: true, cancelable: true }, 属性 || {}));
  el.dispatchEvent(ev);
  return ev;
}

(async () => {
  await 等待(80);
  const IDE = window.__IDE__;

  console.log('\n[1] 启动与整体状态');
  断言(!!IDE, 'IDE 钩子存在');
  if (!IDE) { console.log(页面错误); process.exit(1); }
  断言(!document.getElementById('ide-boot-error'), '启动没有报错横幅', document.getElementById('ide-boot-error') && document.getElementById('ide-boot-error').textContent);
  if (页面错误.length) console.log('   页面错误：', 页面错误.slice(0, 5));
  断言(!!$('#hl-code') && $('#hl-code').querySelectorAll('.hl-line').length > 30, '高亮层有代码行', 'lines=' + ($('#hl-code') ? $('#hl-code').querySelectorAll('.hl-line').length : 0));
  断言($('#gutter-inner').querySelectorAll('.ln').length === ($('#hl-code').querySelectorAll('.hl-line').length || -1), '行号数与代码行数一致');
  断言($$('#hl-code .tok-lnye-kw').length >= 1, '高亮：#lnye 块起始关键字着色');
  断言($$('#hl-code .tok-lnye-quote').length >= 4, '高亮：#lnye 中文引号字符串着色', 'count=' + $$('#hl-code .tok-lnye-quote').length);
  断言($$('#hl-code .tok-kw').length >= 2, '高亮：关键字着色（定义/函数）');
  断言($$('#hl-code .tok-str').length >= 3, '高亮：字符串着色');
  断言($$('#hl-code .tok-com').length >= 3, '高亮：注释着色');
  断言($$('#hl-code .tok-num').length >= 1 || $$('#hl-code .lnye-quote, #hl-code .tok-lnye-quote').length >= 3, '高亮：数字/引号值着色');
  const 首标签 = $('.tab.active');
  断言(!!首标签 && 首标签.textContent.indexOf('界面演示.ly') >= 0, '默认打开 示例/界面演示.ly');
  断言($$('#file-tree .tree-row[data-path]').length >= 8, '文件树渲染出 >=8 个文件', 'count=' + $$('#file-tree .tree-row[data-path]').length);
  断言($('#menubar').querySelectorAll('.menu-btn').length >= 5, '菜单栏 文件/编辑/查看/运行/帮助');
  断言(document.title.indexOf('界面演示.ly') >= 0, '窗口标题含当前文件名', document.title);
  断言($('#sb-pos').textContent.indexOf('行 ') === 0 && $('#sb-pos').textContent.indexOf('列') > 0, '状态栏显示 行/列', $('#sb-pos').textContent);

  console.log('\n[2] #lnye 设计器画布');
  const 画布 = $('#designer-canvas');
  断言(画布.querySelectorAll('#designer-stage .dbox').length === 3, '画布上渲染 页面/盒子1/盒子2 三个盒子（{后端} 不渲染）', 'count=' + 画布.querySelectorAll('#designer-stage .dbox').length);
  断言(画布.textContent.indexOf('后端') < 0, '画布里没有「后端」块');
  const 盒1 = 画布.querySelector('.dbox[data-path="0.0"]');
  const 盒2 = 画布.querySelector('.dbox[data-path="0.0.0"]');
  断言(!!盒1 && !!盒2, '盒子1 / 盒子2 嵌套结构正确（data-path 0.0 与 0.0.0）');
  断言(盒1 && /width:\s*300px/.test(盒1.getAttribute('style') || '') && /height:\s*600px/.test(盒1.getAttribute('style') || '') && /border-radius:\s*15px/.test(盒1.getAttribute('style') || '') && /position:\s*relative/.test(盒1.getAttribute('style') || ''), '盒子1 样式：300×600 圆角15 相对', 盒1 && 盒1.getAttribute('style'));
  断言(盒2 && /width:\s*50px/.test(盒2.getAttribute('style') || '') && /height:\s*50px/.test(盒2.getAttribute('style') || '') && /border-radius:\s*10px/.test(盒2.getAttribute('style') || '') && /position:\s*absolute/.test(盒2.getAttribute('style') || ''), '盒子2 样式：50×50 圆角10 绝对', 盒2 && 盒2.getAttribute('style'));
  断言(盒1 && 盒1.querySelector('.dbox-tag').textContent.indexOf('⚡1') >= 0, '盒子1 标签显示绑定事件数 ⚡1', 盒1 && 盒1.querySelector('.dbox-tag').textContent);
  断言(盒2 && 盒2.querySelector('.dbox-tag').textContent.indexOf('⚡2') >= 0, '盒子2 标签显示 ⚡2（标签属性 + 后端各一条）', 盒2 && 盒2.querySelector('.dbox-tag').textContent);

  console.log('\n[3] 点选盒子 → 属性面板');
  派发(盒2, 'click');
  断言(IDE.状态.选中 && IDE.状态.选中.join('.') === '0.0.0', '点击盒子2 后选中路径 = 0.0.0');
  let 属性面板 = $('#designer-props');
  断言(属性面板.querySelector('.dp-name') && 属性面板.querySelector('.dp-name').textContent === '盒子2', '属性面板显示「盒子2」');
  断言(属性面板.querySelector('input[data-prop="宽"]') && 属性面板.querySelector('input[data-prop="宽"]').value === '50px', '属性面板 宽=50px');
  断言(属性面板.querySelector('select[data-prop="位置"]') && 属性面板.querySelector('select[data-prop="位置"]').value === '绝对', '属性面板 位置=绝对（下拉）');
  断言(属性面板.querySelector('.dp-events').textContent.indexOf('点盒子2') >= 0, '属性面板列出事件绑定 → 点盒子2');

  console.log('\n[4] 设计器 → 源码（双向同步 ①）：外观属性写回 <样式> 块');
  const 宽输入 = 属性面板.querySelector('input[data-prop="宽"]');
  宽输入.value = '80px';
  宽输入.dispatchEvent(new window.Event('change', { bubbles: true }));
  let 文本 = IDE.读取文本();
  断言(/\.盒子2\s*\{[^}]*宽:\s*80px;/.test(文本), '改属性 宽=80px 写回 <样式> 块的 .盒子2 规则（不写进标签）');
  断言(IDE.状态.选中 && IDE.状态.选中.join('.') === '0.0.0', '改完属性后仍选中 盒子2');
  const 新盒2 = 画布.querySelector('.dbox[data-path="0.0.0"]');
  断言(新盒2 && /width:\s*80px/.test(新盒2.getAttribute('style') || ''), '画布立即反映 宽 80px');
  断言(IDE.状态.诊断[IDE.状态.活动] === null, '修改后源码仍能通过编译检查');

  // 加属性：内边距（写进 <样式> 块）
  const 加键 = $('#dp-add-key');
  if (加键) {
    加键.value = '内边距';
    const 加btn = 属性面板.querySelector('[data-act="add-prop"]');
    派发(加btn, 'click');
    文本 = IDE.读取文本();
    断言(/\.盒子2\s*\{[^}]*内边距:\s*6px;/.test(文本), '添加属性：内边距: 6px; 写进 <样式> 块');
  } else { 断言(false, '属性下拉框存在'); }

  console.log('\n[5] 设计器 → 源码（加盒子 / 删盒子）');
  IDE.设置块属性([0, 0, 0], '圆角', '12px');
  断言(/\.盒子2\s*\{[^}]*圆角:\s*12px;/.test(IDE.读取文本()), '设置块属性 圆角: 12px; 写回 <样式> 块');

  // 用 UI 添加子盒子
  派发(属性面板.querySelector('[data-act="add-box"]'), 'click');
  文本 = IDE.读取文本();
  断言(文本.indexOf('标识="新盒子') >= 0, '＋子盒子：源码里出现 标识="新盒子"');
  断言(画布.querySelectorAll('.dbox').length === 4, '画布上盒子数变为 4', 'count=' + 画布.querySelectorAll('.dbox').length);
  断言(IDE.状态.选中 && IDE.状态.选中.join('.') === '0.0.0.0', '新盒子自动选中（路径 0.0.0.0）', JSON.stringify(IDE.状态.选中));
  断言(IDE.状态.诊断[IDE.状态.活动] === null, '添加后源码依然可编译');

  // 删除刚加的新盒子（再选中后点删除）
  属性面板 = $('#designer-props');
  派发(属性面板.querySelector('[data-act="del-box"]'), 'click');
  文本 = IDE.读取文本();
  断言(文本.indexOf('标识="新盒子') < 0, '删除盒子：源码里 新盒子 整段移除');
  断言(画布.querySelectorAll('.dbox').length === 3, '画布上盒子数回到 3');
  断言(IDE.状态.诊断[IDE.状态.活动] === null, '删除后源码依然可编译');

  console.log('\n[6] 源码 → 设计器（双向同步 ②）');
  const ta = $('#input');
  const 改后 = IDE.读取文本()
    .replace('宽: 300px;', '宽: 320px;')
    .replace('圆角: 15px;', '圆角: 30px;');
  ta.value = 改后;
  ta.dispatchEvent(new window.Event('input', { bubbles: true }));
  await 等待(260);
  断言(IDE.状态.文件[IDE.状态.活动] === 改后, '输入事件已同步到工作区文件');
  const 盒1新 = 画布.querySelector('.dbox[data-path="0.0"]');
  断言(盒1新 && /border-radius:\s*30px/.test(盒1新.getAttribute('style') || '') && /width:\s*320px/.test(盒1新.getAttribute('style') || ''), '手改源码后画布自动更新（圆角30 / 宽320）', 盒1新 && 盒1新.getAttribute('style'));
  断言(IDE.状态.诊断[IDE.状态.活动] === null, '手改后编译检查通过');
  // 还原
  ta.value = IDE.读取文本()
    .replace('宽: 320px;', '宽: 300px;')
    .replace('圆角: 30px;', '圆角: 15px;')
    .replace('宽: 80px;', '宽: 50px;')
    .replace('圆角: 12px;', '圆角: 10px;')
    .replace(/内边距:\s*6px;\n?/g, '');
  ta.dispatchEvent(new window.Event('input', { bubbles: true }));
  await 等待(260);
  断言(IDE.状态.诊断[IDE.状态.活动] === null, '还原后编译检查通过');

  console.log('\n[7] 真实运行（jsdom 无 Worker → 主线程回退路径）');
  const 输出区 = $('#output-content');
  IDE.运行当前文件();
  await 等待(400);
  const 输出文 = 输出区.textContent;
  断言(输出文.indexOf('▶ 运行') >= 0, '输出面板打印运行头');
  断言(输出文.indexOf('界面数量：1') >= 0, '真运行输出：界面数量：1');
  断言(输出文.indexOf('事件绑定数：3') >= 0, '真运行输出：事件绑定数：3');
  断言(输出文.indexOf('盒子1：300px × 600px，圆角 15px') >= 0, '真运行输出：盒子1 属性');
  断言(输出文.indexOf('【后端】收到「点击」事件，来源标识：盒子2') >= 0, '真运行输出：事件触发调用 点盒子2');
  断言(输出文.indexOf('点盒子2 的返回值：盒子2 被点了') >= 0, '真运行输出：事件返回值');
  断言(输出文.indexOf('运行完成') >= 0, '输出「运行完成」');
  断言(!IDE.状态.运行中, '运行结束后状态复位');
  断言(!!IDE.状态.最近预览 && IDE.状态.最近预览.html列表.length === 1, '捕获到 #lnye 生成的界面 HTML');
  断言(IDE.状态.最近预览 && IDE.状态.最近预览.html列表[0].indexOf('盒子1') >= 0, '生成的 HTML 含 盒子1');
  断言(IDE.状态.文件['示例/界面结构.json'] !== undefined, '程序的 文件.写文本 同步写回工作区：示例/界面结构.json');
  断言(IDE.状态.文件['示例/界面预览.html'] !== undefined, '程序的 文件.写文本 同步写回工作区：示例/界面预览.html');
  断言($$('#file-tree .tree-row[data-path]').some(r => r.getAttribute('data-path') === '示例/界面预览.html'), '文件树出现新生成的 界面预览.html');

  console.log('\n[8] 网页预览弹窗');
  IDE.打开网页预览();
  await 等待(400);
  const frame = $('#preview-frame');
  断言(!!frame, '预览弹窗里出现 iframe#preview-frame');
  断言(frame && (frame.getAttribute('srcdoc') || '').indexOf('盒子1') >= 0, 'iframe srcdoc 是真实的 #lnye 生成 HTML');
  const 模态按钮 = $$('#modal-root .modal-btn').map(b => b.textContent);
  断言(模态按钮.some(t => t.indexOf('下载 HTML') >= 0), '预览弹窗有「下载 HTML」按钮', 模态按钮.join('/'));
  const 关闭按钮 = $('#modal-root .modal-head .icon-btn');
  if (关闭按钮) 派发(关闭按钮, 'click');
  await 等待(50);
  断言(!$('#preview-frame'), '关闭弹窗后 iframe 被移除');

  console.log('\n[9] 诊断（语法错误 → 波浪线 / 问题面板）');
  const 正常文本 = IDE.读取文本();
  const 坏文本 = '定义 x = ;\n输出(x)\n';
  ta.value = 坏文本;
  ta.dispatchEvent(new window.Event('input', { bubbles: true }));
  await 等待(450);
  const 诊 = IDE.状态.诊断[IDE.状态.活动];
  断言(!!诊 && !!诊.信息, '编译检查发现错误并定位', 诊 && JSON.stringify(诊).slice(0, 120));
  断言(诊 && 诊.行 === 1, '错误定位到第 1 行', 诊 && String(诊.行));
  断言($$('#hl-code .hl-line.err').length >= 1, '出错行加波浪线样式 .hl-line.err');
  断言($$('#gutter-inner .ln.err').length >= 1, '行号变红');
  断言($('#problems-content').querySelectorAll('.problem-item').length === 1, '问题面板列出 1 个问题');
  断言($('#prob-count').textContent === '1', '问题计数徽标 = 1');
  // 恢复
  ta.value = 正常文本;
  ta.dispatchEvent(new window.Event('input', { bubbles: true }));
  await 等待(450);
  断言(IDE.状态.诊断[IDE.状态.活动] === null, '恢复合法代码后诊断清空');
  断言($('#problems-content').querySelector('.problem-empty'), '问题面板显示「没有发现问题」');

  console.log('\n[10] 自动补全');
  // 光标放到新的一行，输入 '输'
  const 补全文本 = 正常文本 + '\n输';
  ta.value = 补全文本;
  ta.focus();
  ta.setSelectionRange(补全文本.length, 补全文本.length);
  ta.dispatchEvent(new window.Event('input', { bubbles: true }));
  await 等待(30);
  const 补全框 = $('#autocomplete');
  断言(补全框.style.display === 'block', '输入「输」后补全弹窗出现');
  const 补全名 = $$('#autocomplete .ac-item .ac-name').map(e => e.textContent);
  断言(补全名.indexOf('输出') >= 0, '候选里有 输出', 补全名.slice(0, 8).join(','));
  // 接受补全（回车）
  const 当前项 = $$('#autocomplete .ac-item.active .ac-name').map(e => e.textContent)[0];
  派发键(ta, 'Enter');
  断言(IDE.读取文本().endsWith('输' + (当前项 || '').replace(/^输/, '')), '回车接受补全 → 写入候选词', '当前项=' + 当前项);
  断言(补全框.style.display === 'none', '接受后补全弹窗关闭');
  // 成员补全：界面.
  const 成员文本 = 正常文本 + '\n界面.';
  ta.value = 成员文本;
  ta.setSelectionRange(成员文本.length, 成员文本.length);
  ta.dispatchEvent(new window.Event('input', { bubbles: true }));
  await 等待(30);
  const 成 = $$('#autocomplete .ac-item .ac-name').map(e => e.textContent);
  断言(成.indexOf('生成HTML') >= 0 && 成.indexOf('触发') >= 0, '输入「界面.」后列出命名空间成员', 成.slice(0, 6).join(','));
  派发键(ta, 'Escape');
  断言(补全框.style.display === 'none', 'Esc 关闭补全');

  console.log('\n[11] 查找 / 替换 / 撤销 / 重做');
  ta.value = 正常文本;
  ta.dispatchEvent(new window.Event('input', { bubbles: true }));
  await 等待(30);
  派发键(ta, 'f', { ctrlKey: true });
  断言($('#find-widget').style.display === 'flex', 'Ctrl+F 打开查找条');
  $('#find-input').value = '盒子2';
  $('#find-input').dispatchEvent(new window.Event('input', { bubbles: true }));
  断言($('#find-count').textContent.indexOf('个结果') >= 0, '查找统计到结果', $('#find-count').textContent);
  $('#replace-input').value = '盒子二';
  派发($('#replace-all'), 'click');
  const 替后 = IDE.读取文本();
  断言(替后.indexOf('盒子二') >= 0 && 替后.indexOf('“盒子2') < 0, '全部替换生效（盒子2 → 盒子二）');
  // 撤销
  派发键(ta, 'z', { ctrlKey: true });
  断言(IDE.读取文本().indexOf('“盒子2') >= 0, 'Ctrl+Z 撤销替换');
  派发键(ta, 'y', { ctrlKey: true });
  断言(IDE.读取文本().indexOf('“盒子二') >= 0, 'Ctrl+Y 重做');
  派发($('#find-close'), 'click');
  断言($('#find-widget').style.display === 'none', '查找条可关闭');
  // 还原
  ta.value = 正常文本; ta.dispatchEvent(new window.Event('input', { bubbles: true }));
  await 等待(250);

  console.log('\n[12] 命令面板 / 快速打开');
  派发键(document.body, 'P', { ctrlKey: true, shiftKey: true });
  断言($('#palette-overlay').classList.contains('open'), 'Ctrl+Shift+P 打开命令面板');
  const pi = $('#palette-input');
  pi.value = '宣纸';
  pi.dispatchEvent(new window.Event('input', { bubbles: true }));
  断言($$('#palette-list .pal-item').length >= 1, '命令面板按关键词过滤');
  派发键(pi, 'Enter');
  断言(document.documentElement.getAttribute('data-theme') === 'paper', '执行「主题：宣纸朱砂」→ data-theme=paper');
  断言(!$('#palette-overlay').classList.contains('open'), '执行后命令面板关闭');
  派发键(document.body, 'P', { ctrlKey: true });
  断言($('#palette-overlay').classList.contains('open') && pi.placeholder.indexOf('文件名') >= 0, 'Ctrl+P 打开快速打开（文件模式）');
  pi.value = '乘法表';
  pi.dispatchEvent(new window.Event('input', { bubbles: true }));
  派发键(pi, 'Enter');
  await 等待(380);
  断言(IDE.状态.活动 === '示例/九九乘法表.ly', '快速打开 示例/九九乘法表.ly', IDE.状态.活动);
  断言($('.tab.active').textContent.indexOf('九九乘法表.ly') >= 0, '标签切换到 九九乘法表.ly');
  断言($$('#hl-code .tok-kw').length + $$('#hl-code .tok-kw2').length >= 3, '切换文件后重新高亮（循环=kw2 / 定义=kw）');
  IDE.运行当前文件();
  await 等待(400);
  断言($('#output-content').textContent.indexOf('1×1=1') >= 0 || $('#output-content').textContent.indexOf('1 × 1') >= 0, '运行 九九乘法表.ly 有输出', $('#output-content').textContent.slice(-160).replace(/\n/g, ' | '));
  // 主题循环：宣纸 → 霓虹玻璃 → 墨玉深空
  派发($('#btn-theme'), 'click');
  断言(document.documentElement.getAttribute('data-theme') === 'glass', '顶栏主题按钮循环切到 霓虹玻璃');
  派发($('#btn-theme'), 'click');
  断言(document.documentElement.getAttribute('data-theme') === 'jade', '再点回到 墨玉深空');

  console.log('\n[13] 打开 界面演示.ly 回归 + 设计器拖拽');
  派发($$('#file-tree .tree-row[data-path]').find(r => r.getAttribute('data-path') === '示例/界面演示.ly'), 'click');
  await 等待(300);
  断言(IDE.状态.活动 === '示例/界面演示.ly', '文件树点击打开 界面演示.ly');
  // 选中 盒子2
  派发(画布.querySelector('.dbox[data-path="0.0.0"]'), 'click');
  const 拖前 = IDE.读取文本();
  const 盒子2元素 = 画布.querySelector('.dbox[data-path="0.0.0"]');
  派发(盒子2元素, 'pointerdown', { clientX: 100, clientY: 100 });
  派发(document, 'pointermove', { clientX: 140, clientY: 125 });
  派发(document, 'pointerup', { clientX: 140, clientY: 125 });
  const 拖后 = IDE.读取文本();
  断言(拖后 !== 拖前 && /左:\s*\d+px;/.test(拖后) && /上:\s*\d+px;/.test(拖后), '拖拽 盒子2 按画布缩放写回 <样式> 块的 左/上', (拖后.match(/左:\s*\d+px;|上:\s*\d+px;/g) || []).join(','));
  断言(IDE.状态.诊断[IDE.状态.活动] === null, '拖拽后源码仍可编译');
  // 拖拽还原
  IDE.设置块属性([0, 0, 0], '左', '30px');
  IDE.设置块属性([0, 0, 0], '上', '30px');
  IDE.设置块属性([0, 0, 0], '宽', '50px');
  IDE.设置块属性([0, 0, 0], '圆角', '10px');

  console.log('\n[14] 终端：编译 / 反汇编 / 列表');
  IDE.处理终端命令('编译');
  const 终端输出 = $('#term-out').textContent;
  断言(终端输出.indexOf('已编译 → 示例/界面演示.lyc') >= 0, '终端 编译 → 生成 示例/界面演示.lyc', 终端输出.slice(-160).replace(/\n/g, ' | '));
  断言(typeof IDE.状态.文件['示例/界面演示.lyc'] === 'string' && IDE.状态.文件['示例/界面演示.lyc'].indexOf('LNYE-LY') >= 0, '.lyc 是合法 JSON 字节码（含 LNYE-LY 格式标记）');
  IDE.处理终端命令('反汇编 示例/界面演示.ly');
  断言($('#term-out').textContent.indexOf('函数 点盒子2') >= 0 || $('#term-out').textContent.indexOf('常量池') >= 0, '终端 反汇编 输出字节码清单');
  IDE.处理终端命令('列表');
  断言($('#term-out').textContent.indexOf('示例/界面演示.lyc') >= 0, '终端 列表 列出工作区文件');
  IDE.处理终端命令('不存在的命令');
  断言($('#term-out').textContent.indexOf('未知命令') >= 0, '终端 未知命令提示');

  console.log('\n[15] 设置 / 三端打包说明 弹窗');
  IDE.打开设置();
  断言(!!$('#modal-root .modal') && $('#modal-root').textContent.indexOf('编辑器字号') >= 0, '设置弹窗打开');
  断言(!!$('#set-theme') && !!$('#set-complete') && !!$('#set-curline'), '设置项齐全（主题/补全/行高亮/字号…）');
  const 字号滑块 = $('#set-fs');
  字号滑块.value = '18';
  字号滑块.dispatchEvent(new window.Event('input', { bubbles: true }));
  断言(IDE.状态.设置.字号 === 18 && document.documentElement.style.getPropertyValue('--fs') === '18px', '拖动字号滑块 → --fs=18px');
  字号滑块.value = '14';
  字号滑块.dispatchEvent(new window.Event('input', { bubbles: true }));
  派发($('#modal-root .modal-head .icon-btn'), 'click');
  IDE.打开三端打包说明();
  const 打包文 = $('#modal-root').textContent;
  断言(打包文.indexOf('GOOS=windows') >= 0 && 打包文.indexOf('GOOS=js GOARCH=wasm') >= 0 && 打包文.indexOf('assembleDebug') >= 0, '三端打包说明含 网页WASM / EXE / APK 真实命令');
  派发($('#modal-root .modal-head .icon-btn'), 'click');

  console.log('\n[16] 文件操作：新建 / 删除 / 重命名（通过弹窗输入）');
  // 新建：调用快捷函数 打开命令面板 执行 新建
  派发键(document.body, 'P', { ctrlKey: true, shiftKey: true });
  pi.value = '新建文件';
  pi.dispatchEvent(new window.Event('input', { bubbles: true }));
  派发键(pi, 'Enter');
  await 等待(80);
  const 输入框 = $('#modal-root .modal-body input[type=text]');
  断言(!!输入框, '新建文件弹窗出现输入框');
  输入框.value = '示例/测试新文件.ly';
  派发键(输入框, 'Enter');
  await 等待(80);
  断言(IDE.状态.文件['示例/测试新文件.ly'] !== undefined && IDE.状态.活动 === '示例/测试新文件.ly', '新建文件成功并打开');
  断言($('.tab.active').textContent.indexOf('测试新文件.ly') >= 0, '新文件标签出现');
  // 删除当前文件
  IDE.执行命令 ? null : null;
  派发键(document.body, 'P', { ctrlKey: true, shiftKey: true });
  pi.value = '删除当前文件';
  pi.dispatchEvent(new window.Event('input', { bubbles: true }));
  派发键(pi, 'Enter');
  await 等待(80);
  const 删除btn = $$('#modal-root .modal-btn').find(b => b.textContent === '删除');
  断言(!!删除btn, '删除确认弹窗出现');
  if (删除btn) 派发(删除btn, 'click');
  await 等待(120);
  断言(IDE.状态.文件['示例/测试新文件.ly'] === undefined, '删除文件成功');
  断言(IDE.状态.活动 !== '示例/测试新文件.ly', '删除后自动切到别的标签', IDE.状态.活动);

  console.log('\n[17] 大纲 / 搜索 / 面板标签');
  // 大纲（先切回 界面演示.ly，它含函数/定义/盒子）
  派发($$('#file-tree .tree-row[data-path]').find(r => r.getAttribute('data-path') === '示例/界面演示.ly'), 'click');
  await 等待(200);
  派发($('#activitybar [data-view="outline"]'), 'click');
  await 等待(60);
  断言($('#pane-outline').style.display !== 'none' && $$('#outline-list .outline-item').length >= 4, '大纲面板列出 函数/定义/盒子', 'count=' + $$('#outline-list .outline-item').length);
  // 搜索
  派发($('#activitybar [data-view="search"]'), 'click');
  const 搜 = $('#search-input');
  搜.value = '点盒子2';
  搜.dispatchEvent(new window.Event('input', { bubbles: true }));
  await 等待(300);
  断言($$('#search-results .search-hit').length >= 1 && $('#search-results').innerHTML.indexOf('<mark>') >= 0, '工作区搜索有高亮命中', $('#search-sum').textContent);
  // 点击命中跳转
  const 首命中 = $('#search-results .search-hit');
  派发(首命中, 'click');
  await 等待(120);
  断言(IDE.状态.活动 === '示例/界面演示.ly', '点搜索结果切到目标文件');
  // 回资源管理器
  派发($('#activitybar [data-view="explorer"]'), 'click');
  // 面板标签
  派发($$('.ptab').find(b => b.getAttribute('data-panel') === 'terminal'), 'click');
  断言($('#terminal-content').classList.contains('active'), '底部面板切到 终端');
  派发($$('.ptab').find(b => b.getAttribute('data-panel') === 'problems'), 'click');
  断言($('#problems-content').classList.contains('active'), '底部面板切到 问题');
  派发($$('.ptab').find(b => b.getAttribute('data-panel') === 'output'), 'click');
  断言($('#output-content').classList.contains('active'), '底部面板切到 输出');
  // 收起/展开
  派发($('#btn-panel-close'), 'click');
  断言($('#panel').classList.contains('closed'), '面板可收起');
  派发($('#btn-panel-close'), 'click');
  断言(!$('#panel').classList.contains('closed'), '面板可展开');

  console.log('\n[18] 无 #lnye 文件的设计器空态 & 插入模板');
  ta.value = '输出("hi")\n';
  ta.dispatchEvent(new window.Event('input', { bubbles: true }));
  await 等待(260);
  断言($('#designer-canvas').textContent.indexOf('还没有 #lnye 界面块') >= 0, '无 #lnye 时设计器显示空态引导');
  const 插btn = $('#designer-canvas [data-act="insert-template"]');
  断言(!!插btn, '空态提供「插入 #lnye 模板」按钮');
  if (插btn) 派发(插btn, 'click');
  await 等待(60);
  断言(IDE.读取文本().indexOf('#lnye{') >= 0 && IDE.读取文本().indexOf('标识="按钮"') >= 0, '插入模板成功写入源码');
  断言($('#designer-canvas').querySelectorAll('.dbox').length === 3, '模板插入后画布渲染出 页面/容器/按钮 三个盒子', 'count=' + $('#designer-canvas').querySelectorAll('.dbox').length);
  断言(IDE.状态.诊断[IDE.状态.活动] === null, '模板代码可通过编译检查');
  // 还原 界面演示.ly 原始内容
  ta.value = 正常文本; ta.dispatchEvent(new window.Event('input', { bubbles: true }));
  await 等待(260);

  console.log('\n[19] 手机视图切换 / 分栏折叠');
  派发($('#mobile-switch [data-mv="designer"]'), 'click');
  断言(document.body.classList.contains('m-view-designer'), '手机切换条：切到设计器视图');
  派发($('#mobile-switch [data-mv="code"]'), 'click');
  断言(document.body.classList.contains('m-view-code') && !document.body.classList.contains('m-view-designer'), '手机切换条：切回代码视图');
  const 分栏按钮 = $('#btn-split-toggle');
  派发(分栏按钮, 'click');
  断言(!$('#designer-pane').classList.contains('open'), '设计器分栏可关闭');
  派发(分栏按钮, 'click');
  断言($('#designer-pane').classList.contains('open'), '设计器分栏可重新打开');

  console.log('\n[20] localStorage 持久化');
  await 等待(900);
  断言(!!window.localStorage.getItem('lnye_ide_v1_文件'), '工作区已写入 localStorage');
  断言(!!window.localStorage.getItem('lnye_ide_v1_设置'), '设置已写入 localStorage');

  console.log('\n================ 结果：通过 ' + 通过 + ' 项，失败 ' + 失败 + ' 项 ================');
  if (页面错误.length) console.log('页面错误（' + 页面错误.length + '）：\n' + 页面错误.slice(0, 10).join('\n'));
  process.exit(失败 ? 1 : 0);
})().catch(e => { console.error('测试脚本异常：', e); process.exit(2); });