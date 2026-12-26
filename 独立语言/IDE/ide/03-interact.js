/* ============================================================
 * 03 · 编辑器交互：键盘、自动补全、悬停提示、文档表
 * ============================================================ */

/* ---------- 文档表（悬停 / 补全详情） ---------- */
const 文档表 = {
  '定义': '定义一个变量：定义 名字 = 值',
  '常量': '定义一个常量：常量 名字 = 值（运行中不可修改）',
  '如果': '条件判断：如果 条件 那么 … 否则如果 … 否则 … 结束',
  '否则如果': '多分支条件：否则如果 条件 那么',
  '否则': '条件不成立时执行：否则 … 结束',
  '结束': '结束一个代码块（如果 / 循环 / 函数 / 尝试 都要用它收尾）',
  '当': '条件循环：当 条件 循环 … 结束',
  '循环': '计数循环：循环 i 从 1 到 10 步长 1 … 结束',
  '从': '循环起点：循环 i 从 1 到 10',
  '到': '循环终点：循环 i 从 1 到 10',
  '步长': '循环步长（可省略，默认 1）：循环 i 从 10 到 1 步长 -1',
  '遍历': '遍历 元素 在 数组 中 … 结束（也支持 遍历 键, 值 在 表 中）',
  '在': '遍历语句的一部分：遍历 x 在 数组 中',
  '中': '遍历语句的一部分：遍历 x 在 数组 中',
  '函数': '函数 名字(参数1, 参数2) … 结束 —— 定义函数',
  '返回': '返回 值 —— 结束函数并把值交回调用处',
  '跳出': '立刻跳出当前循环（类似 break）',
  '继续': '跳过本轮循环，进入下一轮（类似 continue）',
  '尝试': '异常处理：尝试 … 捕获 e … 结束',
  '捕获': '捕获异常：捕获 变量名 … 结束',
  '真': '布尔真', '假': '布尔假', '空': '空值',
  '与': '逻辑与（两边都成立）', '或': '逻辑或（任一边成立）', '非': '逻辑非（取反）',
  '输出': '输出(值) —— 往控制台 / 输出面板打印一行',
  '读入': '读入() —— 读取一行输入（网页 IDE 里没有交互输入，返回空文本）',
  '长度': '长度(值) —— 取文本 / 数组 / 表 / 字节集的长度',
  '类型': '类型(值) —— 返回值的类型名（"整数" / "文本" / "数组" …）',
  '转整数': '转整数(值) —— 转成整数',
  '转小数': '转小数(值) —— 转成小数',
  '转文本': '转文本(值) —— 转成文本',
  '布尔': '布尔(值) —— 转成布尔值',
  '出错': '出错(信息) —— 主动抛出一个运行时错误',
  '断言': '断言(条件, 信息?) —— 条件不成立时抛出错误',
  '数学': '数学.* —— 绝对值 平方根 幂 取整 向上取整 四舍五入 最大值 最小值 随机数 随机整数 正弦 余弦 正切 取符号 圆周率 自然常数 对数 对数10 指数 反正弦 反余弦 反正切 角度转弧度 弧度转角度 最大公约数 最小公倍数 保留小数',
  '文本': '文本.* —— 长度 取字符 子串 分割 连接 查找 包含 替换 去空白 转大写 转小写 开头是 结尾是 重复 反转 字符 码点 格式化 左 右 补左 补右 是数字 按行分割 计数',
  '数组': '数组.* —— 长度 添加 插入 删除 包含 查找 切片 连接 反转 复制 清空 排序 求和 去重 合并 计数',
  '文件': '文件.* —— 读文本 写文本 追加文本 存在 删除 改名 复制 列目录 取大小 是目录 创建目录 读字节 写字节 路径拼接 取文件名 取目录 取扩展名 取绝对路径 修改时间 工作目录（网页 IDE 里操作的是虚拟工作区，写入会同步进左侧文件树）',
  '字节集': '字节集.* —— 从文本 转文本 长度 取 设 十六进制 从十六进制 切片 合并',
  '内存': '内存.* —— 总大小 基址 申请 释放 已用 读字节 写字节 读整数 写整数 读浮点 写浮点 写文本 读文本 拷贝 填',
  '系统': '系统.* —— 运行命令 环境变量 设环境变量 参数 当前目录 切换目录 平台 主机名 进程号 时间 睡眠 格式化时间 退出 剪贴板写 剪贴板读 分享 震动 提示 打开链接 保存到下载 设备信息 网络状态',
  '时间': '时间.* —— 现在 时间戳 秒 格式化 解析 年 月 日 时 分 秒值 星期',
  'JSON': 'JSON.* —— 解析(文本) 生成(值, 缩进?)',
  '正则': '正则.* —— 匹配 查找 查找全部 分组 替换 分割',
  '编码': '编码.* —— Base64编码 Base64解码 URL编码 URL解码 十六进制编码 十六进制解码 UTF8编码 UTF8解码',
  '随机': '随机.* —— 整数 小数 文本 洗牌 UUID',
  '哈希': '哈希.* —— MD5 SHA1 SHA256 HMAC',
  '网络': '网络.* —— 请求 取网页（浏览器环境受同源/安全策略限制，可能不可用）',
  '界面': '界面.* —— 列表 当前 数量 导出JSON 生成HTML 事件列表 设置 文字 取值 刷新 查找 触发：操作 #lnye 界面',
  '界面.设置': '界面.设置(盒子名, 属性名, 值) —— 运行时改盒子属性并实时刷新预览',
  '界面.文字': '界面.文字(盒子名, 新文字) —— 运行时改盒子文字并实时刷新预览',
  '界面.取值': '界面.取值(盒子名, 属性名) —— 取盒子当前属性值',
  '界面.刷新': '界面.刷新() —— 通知预览重新渲染当前界面',
  '注册界面': '注册界面(界面表) —— 注册一个界面（#lnye 块会自动编译成它）',
  '#lnye': '#lnye{ … } 声明式界面块：结构标签（页面/块/文字/图片…）只写 标识/类/事件；宽高颜色字号等外观写进 <样式> 块，按  属性: 值;  逐条写',
  '样式': '<样式> 块：用 .类名 { 宽: 360px; 高: 200px; 背景色: 白; } 写外观；每行一条 属性: 值;，分号必须；样式属性：宽/高/圆角/背景色/背景图/文字色/字号/字重/字体/字间距/横向缩放/数字等宽/图片宽/图片高/图片缩放/图片填充/裁剪/位置/上/右/下/左/对齐/竖对齐/背景大小/背景重复/背景位置/显示/排列/外边距/内边距/透明度/层级',
  '后端': '“后端”块：声明事件绑定，例如 点击“盒子2”时调用=点盒子2；也可放普通函数定义',
  '界面.查找': '界面.查找(界面?, 盒子名) —— 在界面里按名字找盒子',
  '界面.触发': '界面.触发(界面?, 盒子名, 事件名) —— 触发盒子的某个事件并调用后端函数',
  '界面.生成HTML': '界面.生成HTML(界面?) —— 把界面导出成可直接在浏览器打开的 HTML',
  '界面.导出JSON': '界面.导出JSON(界面?) —— 把界面结构导出成 JSON 文本',
  '界面.当前': '界面.当前() —— 取最近注册的界面',
  '界面.数量': '界面.数量() —— 已注册的界面个数',
  '界面.列表': '界面.列表() —— 所有已注册界面',
  '界面.事件列表': '界面.事件列表(界面?) —— 取事件绑定清单',
  '文件.写文本': '文件.写文本(路径, 内容) —— 写文件（运行结束后同步进工作区）',
  '文件.读文本': '文件.读文本(路径) —— 读文件内容',
  '文件.存在': '文件.存在(路径) —— 判断文件是否存在',
  '系统.当前目录': '系统.当前目录() —— 取当前工作目录',
  '数学.随机数': '数学.随机数() —— [0,1) 之间的随机小数',
  '数学.随机整数': '数学.随机整数(最小, 最大) —— 随机整数'
};

const 命名空间成员 = {
  数学: ['圆周率','自然常数','绝对值','平方根','幂','取整','向上取整','四舍五入','最大值','最小值','随机数','随机整数','正弦','余弦','正切','取符号','对数','对数10','指数','反正弦','反余弦','反正切','角度转弧度','弧度转角度','最大公约数','最小公倍数','保留小数'],
  文本: ['长度','取字符','子串','分割','连接','查找','包含','替换','去空白','转大写','转小写','开头是','结尾是','重复','反转','字符','码点','格式化','左','右','补左','补右','是数字','按行分割','计数'],
  数组: ['长度','添加','插入','删除','包含','查找','切片','连接','反转','复制','清空','排序','求和','去重','合并','计数'],
  文件: ['读文本','写文本','追加文本','存在','删除','改名','复制','列目录','取大小','是目录','创建目录','读字节','写字节','路径拼接','取文件名','取目录','取扩展名','取绝对路径','修改时间','工作目录'],
  字节集: ['从文本','转文本','长度','取','设','十六进制','从十六进制','切片','合并'],
  内存: ['总大小','基址','申请','释放','已用','读字节','写字节','读整数','写整数','读浮点','写浮点','写文本','读文本','拷贝','填'],
  系统: ['运行命令','环境变量','设环境变量','参数','当前目录','切换目录','平台','主机名','进程号','时间','睡眠','格式化时间','退出','剪贴板写','剪贴板读','分享','震动','提示','打开链接','保存到下载','设备信息','网络状态'],
  网络: ['请求','取网页'],
  界面: ['列表','当前','数量','导出JSON','生成HTML','事件列表','设置','文字','取值','刷新','查找','触发'],
  时间: ['现在','时间戳','秒','格式化','解析','年','月','日','时','分','秒值','星期'],
  JSON: ['解析','生成'],
  正则: ['匹配','查找','查找全部','分组','替换','分割'],
  编码: ['Base64编码','Base64解码','URL编码','URL解码','十六进制编码','十六进制解码','UTF8编码','UTF8解码'],
  随机: ['整数','小数','文本','洗牌','UUID'],
  哈希: ['MD5','SHA1','SHA256','HMAC']
};

const 片段表 = [
  { 键: '如果', 详情: '如果 … 那么 … 结束', 插入: '如果 条件 那么\n    \n结束' },
  { 键: '循环', 详情: '循环 i 从 1 到 10 … 结束', 插入: '循环 i 从 1 到 10\n    \n结束' },
  { 键: '当', 详情: '当 条件 循环 … 结束', 插入: '当 条件 循环\n    \n结束' },
  { 键: '遍历', 详情: '遍历 元素 在 数组 中 … 结束', 插入: '遍历 元素 在 数组 中\n    \n结束' },
  { 键: '函数', 详情: '函数 名字(参数) … 结束', 插入: '函数 名字(参数)\n    返回 0\n结束' },
  { 键: '尝试', 详情: '尝试 … 捕获 e … 结束', 插入: '尝试\n    \n捕获 e\n    \n结束' },
  { 键: '#lnye', 详情: '#lnye 声明式界面块模板（v1.4.20 · 结构标签 + <样式>）', 插入: '#lnye{\n    <页面>\n        <块 标识="盒子1" 类="盒子1">\n            <文字 类="标题">你好，LNYE</文字>\n            <按钮 标识="按钮1" 类="按钮" 点击="点按钮">点我</按钮>\n        </块>\n    </页面>\n\n    <样式>\n        .盒子1 {\n            宽: 320px;\n            高: 180px;\n            背景色: 深蓝;\n            圆角: 16px;\n            位置: 相对;\n        }\n        .标题 {\n            文字色: 白;\n            字号: 24px;\n        }\n        .按钮 {\n            宽: 120px;\n            高: 44px;\n            背景色: 白;\n            圆角: 12px;\n        }\n    </样式>\n\n    {后端\n        点击“按钮1”时调用=点按钮\n    }\n}' }
];

const 补全关键字序 = ['定义','常量','函数','返回','如果','否则如果','否则','结束','当','循环','从','到','步长','遍历','在','中','跳出','继续','尝试','捕获','真','假','空','与','或','非','输出','读入','长度','类型'];

/* ---------- 自动补全 ---------- */
let 补全显示中 = false, 补全条目 = [], 补全索引 = 0, 补全起 = 0;

const 界面标签候选 = Object.keys(LNYE.界面语法.标签别名 || {}).filter(k => !/^[a-z0-9]+$/.test(k));
const 结构属性候选 = Array.from(LNYE.界面语法.结构属性 || []);
const 事件属性候选 = Array.from(LNYE.界面语法.事件属性 || []);
const 界面属性候选 = 结构属性候选.concat(事件属性候选);
const 样式属性候选 = Array.from(LNYE.界面语法.样式属性 || []);
const 界面枚举候选 = {
  '位置': ['相对', '绝对', '固定', '静态'], '对齐': ['左', '中', '右'], '竖对齐': ['上', '中', '下'],
  '显示': ['块', '行内', '弹性', '隐藏'], '排列': ['横向', '纵向'],
  '背景大小': ['覆盖', '包含', '自动'], '背景重复': ['不重复', '重复', '横向', '纵向'], '背景位置': ['居中', '左', '右', '上', '下'],
  '字体': ['默认', '黑体', '宋体', '等宽', '手写', '细体', '中黑', '窄体'], '字重': ['细', '100', '200', '常规', '粗体', 'bold'], '数字等宽': ['是', '否'], '图片填充': ['裁剪', '完整', '拉伸'], '裁剪': ['裁剪', '完整', '拉伸'],
  '类型': ['文本', '密码', '数字', '搜索'], '禁用': ['真', '假'],
  '裁剪': ['裁剪', '完整', '拉伸'], '图片填充': ['裁剪', '完整', '拉伸'], '填充': ['裁剪', '完整', '拉伸'],
  '图片缩放': ['50%', '100%'], '数字等宽': ['是', '否']
};
function 当前样式块(块, pos) {
  if (!块) return false;
  const 源 = 编辑器文本.slice(块.起始索引, 块.结束索引);
  const 相对 = pos - 块.起始索引;
  const m = /<样式[^>]*>/u.exec(源);
  if (!m || 相对 < m.index) return false;
  const 闭 = /<\/样式\s*>/u.exec(源.slice(m.index + m[0].length));
  return !闭 || 相对 < m.index + m[0].length + 闭.index;
}
/** <样式> 里光标所在花括号深度：0=顶层（写选择器），>0=规则体内（写样式属性） */
function 样式括号深度(块, pos) {
  if (!块) return 0;
  const 源 = 编辑器文本.slice(块.起始索引, 块.结束索引);
  const 相对 = pos - 块.起始索引;
  const m = /<样式[^>]*>/u.exec(源);
  if (!m || 相对 < m.index + m[0].length) return 0;
  const 片段 = 源.slice(m.index + m[0].length, 相对);
  let d = 0, q = null;
  for (const ch of 片段) {
    if (q) { if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; continue; }
    if (ch === '“') { q = '”'; continue; }
    if (ch === '‘') { q = '’'; continue; }
    if (ch === '{') d++;
    else if (ch === '}') d--;
  }
  return Math.max(0, d);
}
function 当前界面块(pos) {
  try { return (LNYE.扫描界面块(编辑器文本) || []).find(b => pos >= b.起始索引 && pos <= b.结束索引) || null; }
  catch (e) { return null; }
}
function 收集界面节点名(块) {
  const 名s = [];
  if (块 && 块.解析) {
    (function 走(list) { for (const b of list || []) { if (b.名) 名s.push(b.名); 走(b.子块 || []); } })(块.解析.根 || []);
  } else if (块) {
    const re = /标识\s*=\s*"([^"]+)"/gu; let m;
    while ((m = re.exec(块.内容 || ''))) 名s.push(m[1]);
  }
  return Array.from(new Set(名s));
}
function 收集界面候选(块, pos, 词, 匹配, 已见, 加) {
  if (匹配('#lnye')) 加('#lnye', 'S', '#lnye 界面块模板', 片段表[片段表.length - 1].插入);
  const 前 = 编辑器文本.slice(块.起始索引, pos);
  const 行首 = 前.lastIndexOf('\n') + 1;
  const 前行 = 前.slice(行首);
  const 节点名 = 收集界面节点名(块);
  const 函数名 = [];
  const defRe = /函数\s+([\p{L}_][\p{L}\p{N}_]*)/gu; let mm;
  while ((mm = defRe.exec(编辑器文本))) 函数名.push(mm[1]);
  const 在样式 = 当前样式块(块, pos);
  // 事件目标：点击“盒子2 / 点击="盒
  const 事件键 = Array.from(LNYE.界面语法.事件属性 || []).join('|');
  const 事件值 = new RegExp('(?:' + 事件键 + ')\\s*=\\s*"[^"]*$', 'u');
  if (事件值.test(前行)) {
    for (const n of 节点名) if (匹配(n)) 加(n, 'N', '界面标识');
    return true;
  }
  if (new RegExp('(?:' + 事件键 + ')\\s*[“\'"]?[\\p{L}\\p{N}_]*$', 'u').test(前行)) {
    for (const n of 节点名) if (匹配(n)) 加(n, 'N', '界面标识');
    return true;
  }
  // <样式> 内：声明值，如 背景色: 白 / 字号: 24px
  const 样式声明 = /([\p{L}_][\p{L}\p{N}_]*)\s*:\s*([\p{L}\p{N}_#.%\-]*)$/u.exec(前行);
  if (在样式 && 样式声明) {
    const 键 = 样式声明[1];
    const 值词 = 样式声明[2];
    const vals = 界面枚举候选[键] || ((/色|背景/.test(键)) ? Object.keys(LNYE.界面语法.色名表 || {}).slice(0, 140) : []);
    for (const v of vals) if (!值词 || v.toLowerCase().indexOf(值词.toLowerCase()) === 0) 加(v, 'N', 键 + ' 可选值');
    if (vals.length) return true;
  }
  // 标签内属性值：标识="面板"（结构属性，不带外观值）
  const 引号值 = /([\p{L}_][\p{L}\p{N}_]*)\s*=\s*"([^"]*)$/u.exec(前行);
  if (!在样式 && 引号值) {
    const 键 = 引号值[1];
    const 值词 = 引号值[2];
    const vals = 界面枚举候选[键] || [];
    for (const v of vals) if (!值词 || v.toLowerCase().indexOf(值词.toLowerCase()) === 0) 加(v, 'N', 键 + ' 可选值');
    if (vals.length) return true;
  }
  // 标签名：<
  const 标签上下文 = /<\/?\s*[\p{L}\p{N}_]*$/u.exec(前行);
  if (标签上下文) {
    for (const t of 界面标签候选) if (匹配(t)) 加(t, 'P', '固定标签');
    return true;
  }
  // 事件函数名：时调用=xxx
  if (/时\s*(?:调用|执行|触发|运行|回调|绑定)\s*=\s*[\p{L}\p{N}_]*$/u.test(前行)) {
    for (const f of 函数名) if (匹配(f)) 加(f, 'F', '后端函数');
    if (匹配('******')) 加('******', 'S', '暂未绑定占位');
    return true;
  }
  // 属性名：规则体内给样式属性；样式顶层给 .类名/#标识 选择器；结构标签里给结构/事件属性
  if (!/=\s*$|:\s*$/.test(前行)) {
    if (在样式) {
      const 深度 = 样式括号深度(块, pos);
      if (深度 > 0) {
        for (const a of 样式属性候选) if (匹配(a)) 加(a, 'P', '样式属性');
      } else {
        const 选择器候选 = 节点名.flatMap(n => ['.' + n, '#' + n]);
        for (const a of 选择器候选) {
          const 裸名 = a.slice(1);
          if (!词 || 裸名.toLowerCase().indexOf(词低) === 0) 加(a, 'N', '样式选择器', a);
        }
      }
    } else {
      for (const a of 界面属性候选) if (匹配(a)) 加(a, 'P', '结构/事件属性');
      for (const n of 节点名) if (匹配(n)) 加(n, 'N', '界面节点');
    }
  }
  return false;
}

function 收集候选() {
  const pos = ta.selectionStart || 0;
  const 前 = 编辑器文本.slice(0, pos);
  const pm = /([\p{L}\p{N}_$#]*)$/u.exec(前);
  const 词 = pm ? pm[1] : '';
  const 前前 = 前.slice(0, 前.length - 词.length);
  const dm = /([\p{L}_][\p{L}\p{N}_$]*)\.$/u.exec(前前);
  const 结果 = [];
  const 词低 = 词.toLowerCase();
  const 匹配 = (名) => !词 || 名.toLowerCase().indexOf(词低) === 0;
  if (dm) {
    const ns = dm[1];
    const 成员 = 命名空间成员[ns] || [];
    for (const m of 成员) if (匹配(m)) 结果.push({ 名: m, 类: '·', 详情: ns + '.' + m, 插入文本: m });
    return { 词, 结果, 起: pos - 词.length, 成员上下文: true };
  }
  const 界面块 = 当前界面块(pos);
  if (界面块) {
    const 已见界面 = new Set();
    const 加界面 = (名, 类, 详情, 插入文本) => {
      if (已见界面.has(名)) return; 已见界面.add(名);
      结果.push({ 名, 类, 详情: 详情 || '', 插入文本: 插入文本 === undefined ? 名 : 插入文本 });
    };
    const 有界面结果 = 收集界面候选(界面块, pos, 词, 匹配, 已见界面, 加界面);
    const 上下文 = /=\s*[\p{L}\p{N}_#.%\-]*$/u.test(前.slice(前.lastIndexOf('\n') + 1)) || /时\s*(?:调用|执行|触发|运行|回调|绑定)\s*=\s*[\p{L}\p{N}_]*$/u.test(前.slice(前.lastIndexOf('\n') + 1));
    return { 词, 结果, 起: pos - 词.length, 成员上下文: 上下文 && (有界面结果 || 结果.length > 0) };
  }
  const 已见 = new Set();
  const 加 = (名, 类, 详情, 插入文本) => {
    if (已见.has(名)) return;
    已见.add(名);
    结果.push({ 名, 类, 详情: 详情 || '', 插入文本: 插入文本 === undefined ? 名 : 插入文本 });
  };
  const defRe = /(?:定义|常量|函数)\s+([\p{L}_][\p{L}\p{N}_]*)/gu;
  let mm;
  while ((mm = defRe.exec(前))) if (匹配(mm[1])) 加(mm[1], 'V', '本文档定义');
  if (匹配('#lnye')) 加('#lnye', 'S', '#lnye 界面块模板', 片段表[片段表.length - 1].插入);
  for (const s of 片段表) if (s.键 !== '#lnye' && 匹配(s.键)) 加(s.键, 'S', s.详情, s.插入);
  for (const k of 补全关键字序) if (匹配(k)) 加(k, 'K', 文档表[k] || '关键字');
  for (const k of 关键字集) if (!已见.has(k) && 匹配(k)) 加(k, 'K', 文档表[k] || '关键字');
  for (const b of 内置名集) if (匹配(b)) 加(b, 'B', 文档表[b] || '内置');
  return { 词, 结果, 起: pos - 词.length };
}

function 触发补全(手动) {
  if (!状态.设置.补全 || !状态.活动) { if (手动) 提示('自动补全已在设置里关闭'); return; }
  const { 词, 结果, 起, 成员上下文 } = 收集候选();
  if (!手动 && 词.length < 1 && !成员上下文) { 隐藏补全(); return; }
  if (手动 && 词.length === 0 && !结果.length) return;
  if (!结果.length) { 隐藏补全(); return; }
  补全条目 = 结果.slice(0, 80);
  补全索引 = 0; 补全起 = 起; 补全显示中 = true;
  const box = $('#autocomplete');
  box.innerHTML = 补全条目.map((c, i) =>
    '<div class="ac-item' + (i === 0 ? ' active' : '') + '" data-i="' + i + '">' +
    '<span class="ac-kind">' + 转义(c.类) + '</span><span class="ac-name">' + 转义(c.名) + '</span>' +
    '<span class="ac-detail">' + 转义(c.详情 || '') + '</span></div>').join('');
  box.style.display = 'block';
  定位补全();
}

/* 把补全弹窗挪到光标下方（弹窗显示期间滚动编辑器时调用） */
function 定位补全() {
  if (!补全显示中) return;
  const box = $('#autocomplete'); if (!box) return;
  try {
    const 光标 = 读光标(); const lh = 取行高();
    const r = ta.getBoundingClientRect(), pr = $('#editor-pane').getBoundingClientRect();
    let left = r.left - pr.left + 16 + (光标.列 - 1) * 字宽 - ta.scrollLeft;
    let top = r.top - pr.top + 10 + 光标.行 * lh - ta.scrollTop + 2;
    left = Math.max(4, Math.min(left, (pr.width || 400) - 256));
    if (top + 190 > (pr.height || 500)) top = Math.max(4, top - lh - 196);
    box.style.left = left + 'px'; box.style.top = top + 'px';
  } catch (e) {}
}

function 隐藏补全() {
  if (!补全显示中) return;
  补全显示中 = false;
  const box = $('#autocomplete'); if (box) box.style.display = 'none';
}

function 移动补全(方向) {
  if (!补全显示中 || !补全条目.length) return;
  补全索引 = (补全索引 + 方向 + 补全条目.length) % 补全条目.length;
  const box = $('#autocomplete');
  $$('.ac-item', box).forEach((el, i) => el.classList.toggle('active', i === 补全索引));
  const cur = box.querySelector('.ac-item.active');
  if (cur && typeof cur.scrollIntoView === 'function') { try { cur.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
}

function 接受补全(i) {
  if (!补全显示中) return;
  const c = 补全条目[i === undefined ? 补全索引 : i];
  if (!c) { 隐藏补全(); return; }
  const 起 = 补全起, 止 = ta.selectionStart || 起;
  const 文本 = c.插入文本;
  try { ta.setRangeText(文本, 起, 止, 'end'); } catch (e) {
    const v = ta.value; ta.value = v.slice(0, 起) + 文本 + v.slice(止);
  }
  const 新pos = 起 + 文本.length;
  隐藏补全();
  处理文本变更(ta.value, '补全');
  try { ta.setSelectionRange(新pos, 新pos); } catch (e) {}
  更新光标行显示(读光标());
}

/* ---------- 悬停提示 ---------- */
let 悬停定时 = 0, 悬停词 = '';

function 隐藏悬停() {
  clearTimeout(悬停定时);
  const tip = $('#hover-tip'); if (tip) tip.style.display = 'none';
}

function 取悬停词(行文本, 列索引) {
  const re = /[\p{L}\p{N}_.#$]+/gu;
  let m;
  while ((m = re.exec(行文本))) {
    if (列索引 >= m.index && 列索引 <= m.index + m[0].length) {
      const w = m[0].replace(/^[#.]+/, '').replace(/[.]+$/, '');
      if (!w) continue;
      // 带命名空间前缀：界面.查找
      const 前缀m = /([\p{L}_][\p{L}\p{N}_]*)\.$/.exec(行文本.slice(0, m.index + m[0].length - w.length));
      if (前缀m && 命名空间成员[前缀m[1]] && 命名空间成员[前缀m[1]].indexOf(w) >= 0) return 前缀m[1] + '.' + w;
      return w;
    }
  }
  return '';
}

function 更新悬停(ev) {
  if (!状态.设置.悬停 || !状态.活动 || 补全显示中) return;
  clearTimeout(悬停定时);
  try {
    const r = ta.getBoundingClientRect();
    const lh = 取行高();
    const x = ev.clientX - r.left - 16 + ta.scrollLeft;
    const y = ev.clientY - r.top - 10 + ta.scrollTop;
    if (x < 0 || y < 0) { 隐藏悬停(); return; }
    const 行号 = Math.floor(y / lh);
    const 列索引 = Math.floor(x / (字宽 * 1.0));
    const 行数组 = 编辑器文本.split('\n');
    const 行文本 = 行数组[行号];
    if (行文本 === undefined) { 隐藏悬停(); return; }
    const 词 = 取悬停词(行文本, 列索引);
    if (!词) { 隐藏悬停(); return; }
    const 说明 = 文档表[词];
    if (!说明) { 隐藏悬停(); return; }
    if (词 === 悬停词 && $('#hover-tip').style.display === 'block') return;
    悬停定时 = setTimeout(() => {
      const tip = $('#hover-tip'); if (!tip) return;
      悬停词 = 词;
      tip.innerHTML = '<div class="ht-title">' + 转义(词) + '</div><div class="ht-desc">' + 转义(说明) + '</div>';
      tip.style.display = 'block';
      const pr = $('#editor-pane').getBoundingClientRect();
      let left = ev.clientX - pr.left + 14, top = ev.clientY - pr.top + 18;
      left = Math.max(4, Math.min(left, (pr.width || 400) - 350));
      if (top + 70 > (pr.height || 400)) top = Math.max(4, top - 80);
      tip.style.left = left + 'px'; tip.style.top = top + 'px';
    }, 320);
  } catch (e) {}
}

/* ---------- 文本框事件 ---------- */
let 组字中 = false;

ta.addEventListener('compositionstart', () => { 组字中 = true; });
ta.addEventListener('compositionend', () => {
  组字中 = false;
  if (!状态.活动) return;
  处理文本变更(ta.value, '输入');
});

ta.addEventListener('input', (e) => {
  if (组字中 || (e && e.isComposing)) return;
  if (!状态.活动) return;
  处理文本变更(ta.value, '输入');
});

ta.addEventListener('scroll', () => { 同步编辑器滚动(); if (补全显示中) 定位补全(); });

ta.addEventListener('click', () => { 更新光标行显示(读光标()); 隐藏补全(); });
ta.addEventListener('keyup', (e) => {
  if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].indexOf(e.key) >= 0) {
    更新光标行显示(读光标());
    if (状态.设置.补全 && e.shiftKey === false && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { /* 光标移动后收起 */ }
  }
});
ta.addEventListener('mousemove', (e) => { 更新悬停(e); });
ta.addEventListener('mouseleave', () => { 隐藏悬停(); });
ta.addEventListener('blur', () => { setTimeout(() => { 隐藏补全(); 隐藏悬停(); }, 120); });

const 配对开 = { '(': ')', '（': '）', '“': '”', '[': ']', '{': '}' };
const 配对闭 = { ')': '(', '）': '（', '”': '“', ']': '[', '}': '{' };
function 在界面块里(pos) { return !!当前界面块(pos); }

ta.addEventListener('keydown', (e) => {
  if (组字中) return;
  const ctrl = e.ctrlKey || e.metaKey;
  const key = e.key;

  /* 补全弹窗打开时优先接管方向键 / 回车 / Tab / Esc */
  if (补全显示中) {
    if (key === 'ArrowDown') { e.preventDefault(); 移动补全(1); return; }
    if (key === 'ArrowUp') { e.preventDefault(); 移动补全(-1); return; }
    if (key === 'Enter' || key === 'Tab') { e.preventDefault(); 接受补全(); return; }
    if (key === 'Escape') { e.preventDefault(); 隐藏补全(); return; }
  }

  if (ctrl && (key === 'z' || key === 'Z')) { e.preventDefault(); if (e.shiftKey) 重做(); else 撤销(); return; }
  if (ctrl && (key === 'y' || key === 'Y')) { e.preventDefault(); 重做(); return; }
  if (ctrl && (key === 'f' || key === 'F')) { e.preventDefault(); 打开查找(false); return; }
  if (ctrl && (key === 'h' || key === 'H')) { e.preventDefault(); 打开查找(true); return; }
  if (ctrl && key === ' ') { e.preventDefault(); 触发补全(true); return; }
  if (ctrl && (key === 'd' || key === 'D') && !e.shiftKey) {
    e.preventDefault();
    const 光标 = 读光标(); const 行数组 = 编辑器文本.split('\n');
    const 行 = 行数组[光标.行 - 1] || '';
    const 起 = 编辑器文本.lastIndexOf('\n', 光标.pos - 1) + 1;
    if (行.trim() === '') { 跳转到(光标.行 + 1 < 行数组.length ? 光标.行 + 2 : 光标.行 + 1, 1); return; }
    // 复制当前行到下一行
    const 插入 = '\n' + 行;
    ta.setRangeText(插入, 起 + 行.length, 起 + 行.length, 'end');
    处理文本变更(ta.value, '编辑');
    const 新pos = 起 + 插入.length; try { ta.setSelectionRange(新pos, 新pos); } catch (err) {}
    return;
  }

  if (key === 'Tab' && !ctrl && !补全显示中) {
    e.preventDefault();
    if (e.shiftKey) {
      // 反缩进当前行
      const 光标 = 读光标();
      const 行数组 = 编辑器文本.split('\n');
      const li = 光标.行 - 1;
      const 行 = 行数组[li] || '';
      let 去 = 0;
      if (行.startsWith('    ')) 去 = 4; else if (行.startsWith('  ')) 去 = 2; else if (行.startsWith(' ')) 去 = 1; else if (行.startsWith('\t')) 去 = 1;
      if (去) {
        行数组[li] = 行.slice(去);
        const 新 = 行数组.join('\n');
        ta.value = 新;
        处理文本变更(新, '编辑');
        const 新列 = Math.max(1, 光标.列 - 去);
        跳转到(光标.行, 新列);
      }
      return;
    }
    替换选区('    ');
    return;
  }

  if (key === 'Enter' && !ctrl) {
    e.preventDefault();
    if (补全显示中) { 接受补全(); return; }
    const 起 = ta.selectionStart || 0;
    const 行首 = 编辑器文本.lastIndexOf('\n', 起 - 1) + 1;
    const 当前行文 = 编辑器文本.slice(行首, 起);
    let 缩进 = (/^[ \t]*/.exec(当前行文) || [''])[0];
    const 修剪 = 当前行文.trim();
    // 新声明式标签：<盒子1>|</盒子1> 之间回车，把闭合标签挪到下一行，光标留在缩进后的中间行
    const 行尾 = 编辑器文本.indexOf('\n', 起);
    const 行尾位 = 行尾 < 0 ? 编辑器文本.length : 行尾;
    const 后段 = 编辑器文本.slice(起, 行尾位);
    const 开Tag = /^<\s*([\p{L}_][\p{L}\p{N}_]*)(?:\s[^>]*)?>$/u.exec(修剪);
    if (在界面块里(起) && 开Tag && 后段.startsWith('</' + 开Tag[1] + '>')) {
      const 后闭 = '</' + 开Tag[1] + '>';
      const 插入 = '\n' + 缩进 + '    ' + '\n' + 缩进 + 后闭;
      try { ta.setRangeText(插入, 起, 起 + 后闭.length, 'end'); } catch (err) {}
      const 新位 = 起 + 1 + 缩进.length + 4;
      try { ta.setSelectionRange(新位, 新位); } catch (err) {}
      处理文本变更(ta.value, '编辑');
      return;
    }
    const 需缩进 = /(那么|否则|尝试)$/.test(修剪) || /^捕获\s+\S/.test(修剪) || /^函数\s+\S.*\)\s*$/.test(修剪) || /^(循环|遍历|当)\s/.test(修剪)
      || (在界面块里(起) && /^<\s*[\p{L}_][\p{L}\p{N}_]*(?:\s[^>]*)?>$/u.test(修剪));
    if (需缩进) 缩进 += '    ';
    替换选区('\n' + 缩进);
    return;
  }

  /* 新声明式界面：< 自动补全尖括号；> 自动闭合同名结束标签 */
  {
    const 选区空标签 = ta.selectionStart === ta.selectionEnd;
    if (选区空标签 && key === '>' && 在界面块里(ta.selectionStart)) {
      const 起 = ta.selectionStart || 0;
      const 行首 = 编辑器文本.lastIndexOf('\n', 起 - 1) + 1;
      const 前缀 = 编辑器文本.slice(行首, 起);
      const tm = /^([ \t]*)<\s*([\p{L}_][\p{L}\p{N}_]*)(?:\s[^>]*)?$/u.exec(前缀);
      if (tm) {
        e.preventDefault();
        const 自闭合 = new Set(['图片', '输入框', '换行', '分割线', 'img', 'input', 'br', 'hr']);
        if (自闭合.has(tm[2])) { 替换选区('/>', -1); return; }
        const 插入 = '></' + tm[2] + '>';
        替换选区(插入, -(tm[2].length + 3));
        return;
      }
    }
    if (选区空标签 && key === '<' && 在界面块里(ta.selectionStart)) {
      const 起 = ta.selectionStart || 0;
      const 行首 = 编辑器文本.lastIndexOf('\n', 起 - 1) + 1;
      const 前缀 = 编辑器文本.slice(行首, 起);
      if (/^[ \t]*$/.test(前缀)) {
        e.preventDefault();
        替换选区('<>', -1);
        return;
      }
    }
  }

  /* 自动配对 */
  const 选区空 = ta.selectionStart === ta.selectionEnd;
  if (选区空 && 配对开[key] && (key !== '“' || true)) {
    // 若紧跟着的字符是闭合符号，直接跳过（右括号已有）
    const 后 = 编辑器文本.charAt(ta.selectionStart);
    if (后 && 后 === 配对开[key]) { e.preventDefault(); const p = ta.selectionStart + 1; ta.setSelectionRange(p, p); 更新光标行显示(读光标()); return; }
    if (key === '“') { /* 中文引号不自动闭合（界面块里引号是块语法） */ }
    else { e.preventDefault(); const 开 = key, 闭c = 配对开[key]; 替换选区(开 + 闭c, -1); return; }
  }
  if (选区空 && key in 配对闭 && key !== '”') {
    const 起 = ta.selectionStart || 0;
    const 前c = 编辑器文本.charAt(起 - 1);
    if (配对闭[key] === 前c) {
      e.preventDefault();
      try { ta.setRangeText('', 起 - 1, 起 + 1, 'end'); } catch (err) {}
      处理文本变更(ta.value, '编辑');
      try { ta.setSelectionRange(起 - 1, 起 - 1); } catch (err) {}
      return;
    }
  }
  if (key === 'Backspace' && 选区空) {
    const 起 = ta.selectionStart || 0;
    const 前c = 编辑器文本.charAt(起 - 1), 后c = 编辑器文本.charAt(起);
    if ((前c === '“' && 后c === '”') || (前c === '（' && 后c === '）') || (前c === '(' && 后c === ')')) {
      e.preventDefault();
      替换选区('');
      try { ta.setSelectionRange(起, 起); } catch (err) {}
      return;
    }
  }
});

/* 补全弹窗点击选择 */
(function () {
  const box = $('#autocomplete');
  if (box) {
    box.addEventListener('mousedown', (e) => {
      const it = e.target.closest ? e.target.closest('.ac-item') : null;
      if (!it) return;
      e.preventDefault();
      接受补全(Number(it.getAttribute('data-i')));
    });
  }
})();

/* 选区变化（拖动选择 / 双击选词）时刷新状态栏 */
document.addEventListener('selectionchange', () => {
  try { if (document.activeElement === ta) 更新光标行显示(读光标()); } catch (e) {}
});