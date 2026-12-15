/**
 * LNYE 鸿蒙后端测试（Node，无浏览器）
 * 运行：cd 02 && node 鸿蒙/测试.js
 */
const fs = require('fs');
const path = require('path');
const 核心 = require(path.join(__dirname, '..', '..', '核心.js'));
const { 编译鸿蒙 } = 核心;

let 通过 = 0;
let 失败 = 0;
const 失败明细 = [];

function 断言(条件, 说明) {
  if (条件) { 通过++; }
  else { 失败++; 失败明细.push(说明); console.log('  ✗ ' + 说明); }
}

function 组(名, fn) {
  console.log('\n▶ ' + 名);
  try { fn(); } catch (e) { 失败++; 失败明细.push(名 + ' 抛异常：' + e.message); console.log('  ✗ 抛异常：' + e.message); }
}

const 源 = fs.readFileSync(path.join(__dirname, '示例.lnye'), 'utf8');

// ---------- 1. 基本产物 ----------
组('1. 工程结构与产物', () => {
  const r = 编译鸿蒙(源, { 应用名: '测试应用', 页面名: 'Index' });
  断言(r.类型 === '鸿蒙', '类型应为 鸿蒙');
  断言(r.文件.length >= 15, '工程文件数应 >= 15，实际 ' + r.文件.length);
  断言(r.ets.indexOf('@Entry') >= 0 && r.ets.indexOf('@Component') >= 0, '应含 @Entry/@Component');
  断言(r.ets.indexOf('struct Index') >= 0, '应含 struct Index');
  断言(r.ets.indexOf('build() {') >= 0, '应含 build()');
  断言(r.ets.indexOf('Scroll() {') >= 0, '根容器应包 Scroll');
  断言(r.ets.indexOf('Column() {') >= 0, '应生成 Column');
  断言(r.ets.indexOf('Row({ space: 12 })') >= 0, '行 + 间隔 应生成 Row({space})');
  断言(r.ets.indexOf("Image($r('app.media.tou'))") >= 0, '本地图应转 $r(app.media.tou)');
  断言(r.ets.indexOf("Image('https://aka.doubaocdn.com/s/1kNiresmCa')") >= 0, '网络图应保留 URL');
  断言(r.ets.indexOf('TextInput({ placeholder: "输入昵称" })') >= 0, '输入框应生成 TextInput + 占位');
  断言(r.ets.indexOf('List() {') >= 0 && r.ets.indexOf('ListItem() {') >= 0, '列表应生成 List/ListItem');
  断言(r.ets.indexOf('promptAction.showToast({ message: "你好，鸿蒙" })') >= 0, '提示应转 Toast');
  断言(r.ets.indexOf('.backgroundColor(\'#2F6BFF\')') >= 0, '变量主色应被解析成颜色');
  断言(r.ets.indexOf('.borderRadius(16)') >= 0, '用样式 白卡 的圆角应生效');
  断言(r.ets.indexOf('.shadow({') >= 0, '阴影应转 .shadow');
  断言(r.ets.indexOf('.border({ width: 1') >= 0, '边框应转 .border');
  断言(r.ets.indexOf('透明度') < 0, '不该有中文属性残留');
  断言(r.媒体.length === 1 && r.媒体[0].资源名 === 'tou', '媒体清单应记录 tou');
});

// ---------- 2. 交互状态 ----------
组('2. 交互 → @State', () => {
  const r = 编译鸿蒙(源, { 应用名: '测试应用' });
  断言(r.ets.indexOf('@State 文字_标题: string = "我是可以切换的面板"') >= 0, '改文字应生成 @State 文字_标题 且初值为原文');
  断言(r.ets.indexOf('this.文字_标题 = "标题被改掉了"') >= 0, '点击里应给状态赋值');
  断言(r.ets.indexOf('Text(this.文字_标题)') >= 0, '目标文字应绑定状态');
  断言(r.ets.indexOf('@State 显示_面板: boolean = true') >= 0, '切换显示应生成布尔状态');
  断言(r.ets.indexOf('.visibility(this.显示_面板 ? Visibility.Visible : Visibility.None)') >= 0, '应绑定 visibility');
  断言(r.ets.indexOf('this.显示_面板 = !this.显示_面板') >= 0, '应实现切换');
});

// ---------- 3. 语法结构体检 ----------
组('3. 生成代码结构', () => {
  const r = 编译鸿蒙(源, { 应用名: '测试应用' });
  const s = r.ets;
  const 数 = (ch) => (s.match(new RegExp('\\' + ch, 'g')) || []).length;
  断言(数('{') === 数('}'), '花括号应配平 ' + 数('{') + '/' + 数('}'));
  断言(数('(') === 数(')'), '圆括号应配平 ' + 数('(') + '/' + 数(')'));
  断言(数('[') === 数(']'), '方括号应配平');
  断言(!/<div|<span|<img|<button/i.test(s), '不应出现 HTML 标签');
  断言(s.indexOf('style=') < 0, '不应出现 HTML style 属性');
 断言(s.indexOf('from \'@kit.ArkUI\'') >= 0 && s.indexOf('from \'@kit.NetworkKit\'') >= 0, '应引入 ArkUI / NetworkKit');
  断言(/^}\s*$/m.test(s), 'struct 应正常收尾');
  // 每行 .xxx( 都应有闭合
  const 坏链 = s.split('\n').filter((l) => {
    const t = l.trim();
    return t.indexOf('.') === 0 && (t.match(/\(/g) || []).length !== (t.match(/\)/g) || []).length && t.indexOf('=>') < 0;
  });
  断言(坏链.length === 0, '属性链括号应闭合，异常行：' + JSON.stringify(坏链.slice(0, 3)));
});

// ---------- 4. 脚手架文件 ----------
组('4. 脚手架可编译性', () => {
  const r = 编译鸿蒙(源, { 应用名: '测试应用', 包名: 'com.lain.demo', 页面名: 'Index' });
  const 路径表 = r.文件.map((f) => f.路径);
  ['AppScope/app.json5', 'build-profile.json5', 'hvigorfile.ts', 'oh-package.json5',
    'entry/build-profile.json5', 'entry/hvigorfile.ts', 'entry/oh-package.json5',
    'entry/src/main/module.json5', 'entry/src/main/ets/pages/Index.ets',
    'entry/src/main/ets/entryability/EntryAbility.ets',
    'entry/src/main/resources/base/element/string.json',
    'entry/src/main/resources/base/element/color.json',
    'entry/src/main/resources/base/profile/main_pages.json',
    'entry/src/main/resources/base/media/icon.png',
    'entry/src/main/resources/base/media/startIcon.png',
    'AppScope/resources/base/media/app_icon.png',
    '鸿蒙导入说明.md'].forEach((p) => {
    断言(路径表.indexOf(p) >= 0, '缺少文件 ' + p);
  });

  // JSON 文件要能解析
  r.文件.filter((f) => /\.json$/.test(f.路径)).forEach((f) => {
    try { JSON.parse(f.文本); 通过++; }
    catch (e) { 失败++; 失败明细.push(f.路径 + ' JSON 不合法'); console.log('  ✗ ' + f.路径 + ' JSON 不合法：' + e.message); }
  });

  // 图标必须是真 PNG
  const 图标 = r.文件.find((f) => f.路径.indexOf('icon.png') >= 0);
  const buf = Buffer.from(图标.base64, 'base64');
  断言(buf.slice(0, 8).toString('hex') === '89504e470d0a1a0a', '图标应是标准 PNG');
  断言(buf.length > 500, '图标不应为空壳，实际 ' + buf.length + 'B');

  // app.json5 内容
  const app = JSON.parse(r.文件.find((f) => f.路径 === 'AppScope/app.json5').文本);
  断言(app.app.bundleName === 'com.lain.demo', '包名应写入 app.json5');
  断言(app.app.versionName === '1.0.0', '版本号应写入');

  // module.json5 的页面入口
  const mod = JSON.parse(r.文件.find((f) => f.路径 === 'entry/src/main/module.json5').文本);
  断言(mod.module.mainElement === 'EntryAbility', 'mainElement 应为 EntryAbility');
  断言(mod.module.abilities[0].srcEntry === './ets/entryability/EntryAbility.ets', 'ability 入口路径要对');
  const pages = JSON.parse(r.文件.find((f) => f.路径.endsWith('main_pages.json')).文本);
  断言(pages.src[0] === 'pages/Index', 'main_pages 应指向 pages/Index');
});

// ---------- 5. 属性映射细节 ----------
组('5. 属性映射', () => {
  const 小样 = `<页面> {
  宽 = "100%";
  高 = 300;
  <文字> { 文字 = "居中字"; 字号 = 18; 颜色 = "#333"; 文字对齐 = "center"; 字重 = "bold" }
  <按钮> { 文字 = "B"; 圆角 = 8; 宽 = 120; 高 = 40 }
  <分割线> { }
  <图片> { 地址 = "images/A B(c).PNG"; 宽 = 80 }
  <行> { 弹性 = "横排"; 主轴对齐 = "center"; 交叉轴对齐 = "center"; 间隔 = 8 }
}</页面>`;
  const r = 编译鸿蒙(小样, { 应用名: '小样' });
  断言(r.ets.indexOf('.width(\'100%\')') >= 0, '百分比宽应保留');
  断言(r.ets.indexOf('.height(300)') >= 0, '数字高应转 vp');
  断言(r.ets.indexOf('.textAlign(TextAlign.Center)') >= 0, '文字对齐应转 TextAlign');
  断言(r.ets.indexOf('.fontWeight(FontWeight.Bold)') >= 0, '字重应转 FontWeight');
  断言(r.ets.indexOf('ButtonType.Normal') >= 0, '圆角按钮应用 Normal 类型');
  断言(r.ets.indexOf('Divider()') >= 0, '分割线应转 Divider');
  断言(r.ets.indexOf("$r('app.media.a_b_c')") >= 0, '文件名空格括号大写应清洗成合法资源名');
  断言(r.ets.indexOf('Row({ space: 8 })') >= 0, '弹性横排 + 间隔应转 Row space');
  断言(r.ets.indexOf('justifyContent(FlexAlign.Center)') >= 0, '主轴对齐应转 FlexAlign');
});

// ---------- 6. 边界与报错 ----------
组('6. 边界与报错', () => {
  let 抛 = null;
  try { 编译鸿蒙('服务 { 端口 = 3000; <接口 方法="GET" 路径="/a"> { } </服务>', {}); }
  catch (e) { 抛 = e; }
  断言(!!抛 && /服务/.test(抛.信息 || ''), '服务块应明确报错');

  抛 = null;
  try { 编译鸿蒙('<页面> { 不认识的属性 = 1 } </页面>', {}); }
  catch (e) { 抛 = e; }
  断言(!!抛 && /不认识的属性/.test(抛.信息 || ''), '未知属性应报错');

  const 警告样 = '<页面> { 浮动 = "left"; <文字> { 文字="x" } }</页面>';
  const r2 = 编译鸿蒙(警告样, {});
  断言(r2.警告.some((w) => w.indexOf('float') >= 0), 'float 应进未映射清单');

  const 混写 = '样式 白卡 { 背景色 = "#FFFFFF"; }\n<卡片 用="白卡"> { 上 = 12 } </卡片>';
  const r3 = 编译鸿蒙(混写, {});
  断言(r3.警告.some((w) => w.indexOf('混写') >= 0), '开标签带属性 + {} 应给出混写提示');

  // 空页面
  const r4 = 编译鸿蒙('', {});
  断言(r4.类型 === '鸿蒙' && r4.ets.indexOf('struct Index') >= 0, '空源码也应产出可打开的空工程');
});

// ---------- 7. 多标签 / 循环 / 条件 ----------
组('7. 控制语句静态展开', () => {
  const s = `让 次数 = 3
<页面> {
  <列> {
    重复 $次数 次 {
      <文字> { 文字 = "第 $次数 次" }
    }
    如果 1 等于 1 {
      <文字> { 文字 = "条件成立" }
    }
  }
}</页面>`;
  const r = 编译鸿蒙(s, {});
  const 数 = (r.ets.match(/第 3 次/g) || []).length;
  断言(数 === 3, '循环应展开 3 次，实际 ' + 数);
  断言(r.ets.indexOf('条件成立') >= 0, '条件为真应输出内容');
});

// ---------- 8. 只保留鸿蒙目标 / 工程可编译性 ----------
组('8. 仅鸿蒙目标 + DevEco 可编译性', () => {
  // 网页后端已移除：核心只暴露 编译鸿蒙
  断言(typeof 核心.编译 === 'undefined', '不应再导出 Web 的 编译()');
  断言(typeof 核心.编译鸿蒙 === 'function', '应导出 编译鸿蒙');
  断言(Object.keys(核心).indexOf('编译鸿蒙') >= 0, '核心导出列表含 编译鸿蒙');

  const r = 编译鸿蒙(源, { 应用名: '测试应用', 包名: 'com.lain.demo', 页面名: 'Index' });

  // module.json5：联网权限 + 桌面入口 action
  const mod文件 = r.文件.find((f) => f.路径 === 'entry/src/main/module.json5');
  const mod = JSON.parse(mod文件.文本);
  断言(Array.isArray(mod.module.requestPermissions) && mod.module.requestPermissions.some((p) => p.name === 'ohos.permission.INTERNET'),
    'module.json5 必须声明 ohos.permission.INTERNET（网络图/请求需要）');
  断言(mod.module.abilities[0].skills[0].actions[0] === 'ohos.want.action.home',
    'skills.actions 应为 ohos.want.action.home（否则桌面不显示入口）');
  断言(mod.module.abilities[0].skills[0].entities[0] === 'entity.system.home', 'entities 应为 entity.system.home');

  // build-profile：不引用不存在的 ohosTest target
  const bp = JSON.parse(r.文件.find((f) => f.路径 === 'entry/build-profile.json5').文本);
  断言(!bp.targets.some((t) => t.name === 'ohosTest'), 'entry/build-profile.json5 不应包含 ohosTest target');

  // 本地图占位：$r('app.media.tou') 必须有同名资源文件，否则 DevEco 编译报 resource not found
  const 图 = r.文件.find((f) => f.路径 === 'entry/src/main/resources/base/media/tou.png');
  断言(!!图 && !!图.base64, '本地图 tou 应有占位资源文件 media/tou.png');
  断言(!!图 && Buffer.from(图.base64, 'base64').slice(0, 8).toString('hex') === '89504e470d0a1a0a', '占位图应是标准 PNG');
  断言(r.文件.some((f) => f.路径 === 'entry/src/main/resources/base/media/icon.png'), 'icon.png 必须在');
  断言(r.文件.some((f) => f.路径 === 'entry/src/main/resources/base/media/startIcon.png'), 'startIcon.png 必须在');

  // 导入说明提到占位图与权限
  const 说明 = r.文件.find((f) => f.路径 === '鸿蒙导入说明.md').文本;
  断言(说明.indexOf('占位图') >= 0, '导入说明应说明占位图替换');
  断言(说明.indexOf('ohos.permission.INTERNET') >= 0, '导入说明应提到联网权限');

  // 预览（内部近似渲染）仍应存在且包含内容
  断言(typeof r.预览html === 'string' && r.预览html.indexOf('玲语言') >= 0, '应产出近似预览供编辑器显示');
  断言(r.预览html.indexOf('@Entry') < 0, '预览不应混入 ArkTS 代码');
});

// ---------- 9. 改样式 @State ----------
组('9. 改样式状态', () => {
  const src = `<页面> {
  <文字> { 名称 = "标题"; 文字 = "旧"; 颜色 = "#111111" }
  <按钮> { 文字 = "改"; 点击 = { 改样式 = { 目标 = "标题"; 属性 = "颜色"; 值 = "red" } } }
}</页面>`;
  const r = 编译鸿蒙(src, {});
  断言(r.ets.indexOf('@State 样式_标题_color: string = "#111111"') >= 0, '样式状态初值应取原颜色');
  断言(r.ets.indexOf('.fontColor(this.样式_标题_color)') >= 0, '目标应绑定样式状态');
  断言(r.ets.indexOf('this.样式_标题_color = "#FF0000"') >= 0, '改样式的颜色值应转成 ArkUI 认识的十六进制');
});

console.log('\n========== 结果 ==========');
console.log('通过 ' + 通过 + ' 项，失败 ' + 失败 + ' 项');
if (失败) {
  console.log('失败明细：');
  失败明细.forEach((f) => console.log('  - ' + f));
  process.exit(1);
}
console.log('全部通过 ✅');