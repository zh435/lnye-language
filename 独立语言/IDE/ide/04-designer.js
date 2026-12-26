/* ============================================================
 * 04 · #lnye 可视化设计器（左右分栏对照 + 双向同步 + 拖拽移动）
 * ============================================================ */

const 设计器样式映射 = {
  '宽': 'width', '宽度': 'width', '高': 'height', '高度': 'height',
  '最小宽': 'min-width', '最大宽': 'max-width', '最小高': 'min-height', '最大高': 'max-height',
  '圆角': 'border-radius', '圆角半径': 'border-radius',
  '圆角左上': 'border-top-left-radius', '圆角右上': 'border-top-right-radius', '圆角左下': 'border-bottom-left-radius', '圆角右下': 'border-bottom-right-radius',
  '位置': 'position', '定位': 'position', '定位方式': 'position',
  '背景色': 'background-color', '背景': 'background', '背景颜色': 'background-color', '背景图': 'background-image', '背景图片': 'background-image',
  '边框': 'border', '边框宽': 'border-width', '边框样式': 'border-style', '边框颜色': 'border-color',
  '内边距': 'padding', '外边距': 'margin',
  '字号': 'font-size', '字体大小': 'font-size', '颜色': 'color', '文字颜色': 'color',
  '显示': 'display', '透明度': 'opacity', '对齐': 'text-align', '水平对齐': 'text-align',
  '垂直对齐': 'align-items', '弹性方向': 'flex-direction', '阴影': 'box-shadow',
  '字重': 'font-weight', '粗体': 'font-weight', '斜体': 'font-style', '行高': 'line-height',
  '字间距': 'letter-spacing', '溢出': 'overflow', '层级': 'z-index',
  '横向缩放': 'scaleX', '数字等宽': 'tabular',
  '左': 'left', '右': 'right', '上': 'top', '下': 'bottom',
  '宽高比': 'aspect-ratio', '对象适配': 'object-fit',
  '文字色': 'color', '竖对齐': 'align-items', '排列': 'flex-direction',
  '背景大小': 'background-size', '背景重复': 'background-repeat', '背景位置': 'background-position'
};
const 位置值映射 = { '相对': 'relative', '绝对': 'absolute', '固定': 'fixed', '静态': 'static', '粘性': 'sticky' };
const 显示值映射 = { '隐藏': 'none', '不显示': 'none', '显示': 'block', '块': 'block', '弹性': 'flex', '行内': 'inline' };
const 排列值映射 = { '横向': 'row', '纵向': 'column' };
const 文字键 = { '文字': 1, '内容': 1, '文本': 1 };

const 常用属性 = ['标识', '宽', '高', '圆角', '位置', '左', '上', '右', '下', '背景色', '背景图', '文字色', '文字', '字号', '字重', '对齐', '竖对齐', '排列', '内边距', '外边距', '透明度', '显示', '层级', '点击', '上滑'];
const 属性默认值 = {
  '宽': '100px', '高': '100px', '圆角': '8px', '位置': '相对', '左': '0px', '上': '0px', '右': '0px', '下': '0px',
  '背景色': '#eef2ff', '文字色': '#111111', '文字': '文字', '字号': '14px', '内边距': '6px',
  '外边距': '0px', '透明度': '100', '显示': '块', '对齐': '左', '竖对齐': '中', '排列': '纵向', '字重': '常规', '层级': '1'
};
const 颜色类键 = { '背景色': 1, '背景颜色': 1, '颜色': 1, '文字色': 1, '文字颜色': 1, '边框颜色': 1 };

/* 字重：细/100/200/normal/bold 都归一成 CSS font-weight */
function 字重转css(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return '400';
  if (/^(细|细体|轻|细黑)$/.test(s) || /^thin$/i.test(s)) return '300';
  if (/^(极细|超细)$/.test(s)) return '200';
  if (/^(粗|粗体|加粗)$/.test(s) || /^bold$/i.test(s)) return '700';
  if (/^(半粗|中黑|中等)$/.test(s) || /^semibold$/i.test(s)) return '600';
  if (/^normal$/i.test(s) || /^(常规|正常)$/.test(s)) return '400';
  if (/^\d{3}$/.test(s)) return String(Math.max(100, Math.min(900, parseInt(s, 10))));
  return s;
}
/* 横向缩放：默认 1，必须 > 0 */
function 缩放转css(v) {
  const n = parseFloat(String(v == null ? '' : v));
  if (!isFinite(n) || n <= 0) return '1';
  return String(n);
}

/* 色名表：与安卓原生渲染器同一张表（中文常用名 + 深浅变体 + CSS 英文色名） */
const 色名表 = {
  '白': '#FFFFFF',
  '白色': '#FFFFFF',
  '纯白': '#FFFFFF',
  '雪白': '#FFFAFA',
  '象牙白': '#FFFFF0',
  '米白': '#FAF8EF',
  '乳白': '#FFFDD0',
  '奶油色': '#FFFDD0',
  '灰白': '#E0E0E0',
  '银': '#C0C0C0',
  '银色': '#C0C0C0',
  '银灰': '#C0C0C0',
  '浅灰': '#D3D3D3',
  '淡灰': '#D3D3D3',
  '灰': '#9E9E9E',
  '灰色': '#9E9E9E',
  '中灰': '#808080',
  '深灰': '#616161',
  '暗灰': '#616161',
  '铅灰': '#757575',
  '炭灰': '#424242',
  '炭黑': '#212121',
  '墨黑': '#1A1A1A',
  '墨色': '#1A1A1A',
  '黑': '#121212',
  '黑色': '#121212',
  '纯黑': '#000000',
  '红': '#E53935',
  '红色': '#E53935',
  '正红': '#E53935',
  '大红': '#E53935',
  '深红': '#B71C1C',
  '暗红': '#8B0000',
  '枣红': '#7B241C',
  '酒红': '#8E1B3A',
  '朱红': '#E34234',
  '朱砂': '#D4380D',
  '猩红': '#DC143C',
  '浅红': '#EF9A9A',
  '淡红': '#FFCDD2',
  '粉红': '#FFC0CB',
  '桃红': '#FF6F91',
  '玫红': '#E91E63',
  '玫瑰红': '#E91E63',
  '珊瑚': '#FF7F50',
  '珊瑚红': '#FF7F50',
  '番茄红': '#FF6347',
  '粉': '#F48FB1',
  '粉色': '#F48FB1',
  '浅粉': '#F8BBD0',
  '淡粉': '#FCE4EC',
  '桃粉': '#FFD1DC',
  '橙': '#FB8C00',
  '橙色': '#FB8C00',
  '橘': '#FB8C00',
  '橘色': '#FB8C00',
  '橘黄': '#FFA726',
  '深橙': '#E65100',
  '浅橙': '#FFB74D',
  '杏': '#FFE5B4',
  '杏色': '#FFE5B4',
  '黄': '#FDD835',
  '黄色': '#FDD835',
  '金黄': '#FFD700',
  '金色': '#FFD700',
  '金': '#FFD700',
  '深黄': '#F9A825',
  '浅黄': '#FFF59D',
  '淡黄': '#FFF9C4',
  '柠檬黄': '#FFF44F',
  '香槟金': '#F7E7CE',
  '香槟': '#F7E7CE',
  '土黄': '#D2B48C',
  '米色': '#F5DEB3',
  '米黄': '#F5DEB3',
  '绿': '#2E9E5B',
  '绿色': '#2E9E5B',
  '深绿': '#1B5E20',
  '暗绿': '#006400',
  '墨绿': '#0B3D2E',
  '浅绿': '#A5D6A7',
  '淡绿': '#C8E6C9',
  '草绿': '#7CB342',
  '翠绿': '#00C853',
  '苹果绿': '#8BC34A',
  '薄荷': '#98FF98',
  '薄荷绿': '#98FF98',
  '橄榄': '#808000',
  '橄榄绿': '#808000',
  '森林绿': '#228B22',
  '青绿': '#20B2AA',
  '松石绿': '#40E0D0',
  '黄绿': '#CDDC39',
  '荧光绿': '#39FF14',
  '青': '#00BCD4',
  '青色': '#00BCD4',
  '深青': '#00838F',
  '浅青': '#B2EBF2',
  '蓝': '#1E88E5',
  '蓝色': '#1E88E5',
  '深蓝': '#1565C0',
  '暗蓝': '#0D47A1',
  '浅蓝': '#90CAF9',
  '淡蓝': '#BBDEFB',
  '天蓝': '#87CEEB',
  '湖蓝': '#1CA9C9',
  '宝蓝': '#4169E1',
  '藏蓝': '#1A237E',
  '藏青': '#1A237E',
  '海军蓝': '#000080',
  '靛蓝': '#3F51B5',
  '孔雀蓝': '#005F73',
  '蒂芙尼蓝': '#81D8D0',
  '冰蓝': '#AFEEEE',
  '牛仔蓝': '#1565C0',
  '紫': '#8E24AA',
  '紫色': '#8E24AA',
  '深紫': '#4A148C',
  '浅紫': '#CE93D8',
  '淡紫': '#E6E6FA',
  '紫罗兰': '#8A2BE2',
  '葡萄紫': '#6A1B9A',
  '紫红': '#C2185B',
  '洋红': '#FF00FF',
  '品红': '#FF00FF',
  '藕荷': '#D7C4D7',
  '藕荷色': '#D7C4D7',
  '棕': '#795548',
  '棕色': '#795548',
  '褐色': '#795548',
  '深棕': '#4E342E',
  '浅棕': '#BCAAA4',
  '咖啡': '#6F4E37',
  '咖啡色': '#6F4E37',
  '卡其': '#C3B091',
  '卡其色': '#C3B091',
  '驼色': '#C19A6B',
  '巧克力': '#795548',
  '巧克力色': '#795548',
  '古铜': '#B87333',
  '铜色': '#B87333',
  '透明': '#00000000',
  '无色': '#00000000',
  'white': '#FFFFFF',
  'snow': '#FFFAFA',
  'ivory': '#FFFFF0',
  'beige': '#F5F5DC',
  'linen': '#FAF0E6',
  'cornsilk': '#FFF8DC',
  'wheat': '#F5DEB3',
  'whitesmoke': '#F5F5F5',
  'gainsboro': '#DCDCDC',
  'lightgray': '#D3D3D3',
  'lightgrey': '#D3D3D3',
  'silver': '#C0C0C0',
  'darkgray': '#A9A9A9',
  'darkgrey': '#A9A9A9',
  'gray': '#9E9E9E',
  'grey': '#9E9E9E',
  'dimgray': '#696969',
  'slategray': '#708090',
  'lightslategray': '#778899',
  'darkslategray': '#2F4F4F',
  'black': '#121212',
  'dimgrey': '#696969',
  'red': '#E53935',
  'darkred': '#8B0000',
  'crimson': '#DC143C',
  'firebrick': '#B22222',
  'indianred': '#CD5C5C',
  'lightcoral': '#F08080',
  'salmon': '#FA8072',
  'darksalmon': '#E9967A',
  'lightsalmon': '#FFA07A',
  'tomato': '#FF6347',
  'coral': '#FF7F50',
  'rosybrown': '#BC8F8F',
  'brown': '#795548',
  'maroon': '#800000',
  'sienna': '#A0522D',
  'saddlebrown': '#8B4513',
  'chocolate': '#D2691E',
  'peru': '#CD853F',
  'sandybrown': '#F4A460',
  'burlywood': '#DEB887',
  'tan': '#D2B48C',
  'mistyrose': '#FFE4E1',
  'pink': '#F48FB1',
  'lightpink': '#FFB6C1',
  'hotpink': '#FF69B4',
  'deeppink': '#FF1493',
  'palevioletred': '#DB7093',
  'mediumvioletred': '#C71585',
  'magenta': '#FF00FF',
  'fuchsia': '#FF00FF',
  'orange': '#FB8C00',
  'darkorange': '#FF8C00',
  'orangered': '#FF4500',
  'gold': '#FFD700',
  'yellow': '#FDD835',
  'lightyellow': '#FFFFE0',
  'lemonchiffon': '#FFFACD',
  'khaki': '#F0E68C',
  'darkkhaki': '#BDB76B',
  'palegoldenrod': '#EEE8AA',
  'moccasin': '#FFE4B5',
  'goldenrod': '#DAA520',
  'darkgoldenrod': '#B8860B',
  'olive': '#808000',
  'darkolivegreen': '#556B2F',
  'olivedrab': '#6B8E23',
  'green': '#2E9E5B',
  'darkgreen': '#006400',
  'lightgreen': '#90EE90',
  'lime': '#00FF00',
  'limegreen': '#32CD32',
  'lawngreen': '#7CFC00',
  'greenyellow': '#ADFF2F',
  'palegreen': '#98FB98',
  'lightseagreen': '#20B2AA',
  'mediumseagreen': '#3CB371',
  'seagreen': '#2E8B57',
  'springgreen': '#00FF7F',
  'mediumspringgreen': '#00FA9A',
  'forestgreen': '#228B22',
  'darkseagreen': '#8FBC8F',
  'yellowgreen': '#9ACD32',
  'chartreuse': '#7FFF00',
  'aquamarine': '#7FFFD4',
  'mediumaquamarine': '#66CDAA',
  'teal': '#008080',
  'turquoise': '#40E0D0',
  'darkturquoise': '#00CED1',
  'mediumturquoise': '#48D1CC',
  'paleturquoise': '#AFEEEE',
  'cadetblue': '#5F9EA0',
  'steelblue': '#4682B4',
  'powderblue': '#B0E0E6',
  'lightblue': '#ADD8E6',
  'skyblue': '#87CEEB',
  'lightskyblue': '#87CEFA',
  'deepskyblue': '#00BFFF',
  'dodgerblue': '#1E90FF',
  'cornflowerblue': '#6495ED',
  'royalblue': '#4169E1',
  'blue': '#1E88E5',
  'mediumblue': '#0000CD',
  'darkblue': '#00008B',
  'navy': '#000080',
  'midnightblue': '#191970',
  'indigo': '#4B0082',
  'slateblue': '#6A5ACD',
  'darkslateblue': '#483D8B',
  'mediumslateblue': '#7B68EE',
  'lightsteelblue': '#B0C4DE',
  'aliceblue': '#F0F8FF',
  'cyan': '#00BCD4',
  'aqua': '#00FFFF',
  'lightcyan': '#E0FFFF',
  'purple': '#8E24AA',
  'violet': '#EE82EE',
  'darkviolet': '#9400D3',
  'blueviolet': '#8A2BE2',
  'mediumpurple': '#9370DB',
  'mediumorchid': '#BA55D3',
  'orchid': '#DA70D6',
  'plum': '#DDA0DD',
  'thistle': '#D8BFD8',
  'lavender': '#E6E6FA',
  'lavenderblush': '#FFF0F5',
  'darkorchid': '#9932CC',
  'darkmagenta': '#8B008B',
  'transparent': '#00000000'
};
function 色名转css(值) {
  const s = String(值 == null ? '' : 值).trim();
  if (!s) return s;
  return 色名表[s.toLowerCase()] || s;
}
function 边框转css(值) {
  return String(值 == null ? '' : 值).trim().split(/\s+/).map(function (t) { return 色名表[t.toLowerCase()] || t; }).join(' ');
}
function 透明度转css(值) {
  let s = String(值 == null ? '' : 值).trim().toLowerCase().replace(/(px|dp)$/, '').trim();
  const 百分 = s.endsWith('%');
  if (百分) s = s.slice(0, -1).trim();
  let n = parseFloat(s);
  if (isNaN(n)) return '1';
  if (百分) n = n / 100; else if (n > 1) n = n / 100;
  return String(Math.max(0, Math.min(1, n)));
}

let 拖动状态 = null;
let 当前事件表 = [];

/* ---------- 读取 / 定位 ---------- */
function 取界面数据() {
  if (!状态.活动) return null;
  let 块s = [];
  try { 块s = LNYE.扫描界面块(编辑器文本); }
  catch (e) { return { 解析: null, 解析错误: String(e && e.message ? e.message : e), 根: [] }; }
  return 块s.length ? 块s[0] : null;
}

function 按路径取块(路径) {
  if (!路径 || !路径.length) return null;
  const 数据 = 取界面数据();
  if (!数据 || !数据.解析) return null;
  let 块 = 数据.解析.根[路径[0]];
  for (let i = 1; i < 路径.length && 块; i++) 块 = (块.子块 || [])[路径[i]];
  return 块 || null;
}

function 取属性值(块, 键) {
  const p = (块.属性 || []).find(x => x.键 === 键);
  return p ? p.值 : undefined;
}

function 收集所有块名(根, 集) {
  集 = 集 || new Set();
  for (const 块 of (根 || [])) {
    if (块.名) 集.add(块.名);
    if (块.子块 && 块.子块.length) 收集所有块名(块.子块, 集);
  }
  return 集;
}

function 生成唯一块名(根, 前缀) {
  const 集 = 收集所有块名(根);
  if (!集.has(前缀)) return 前缀;
  for (let i = 2; i < 1000; i++) if (!集.has(前缀 + i)) return 前缀 + i;
  return 前缀 + Date.now();
}

/* ---------- 渲染画布 ---------- */
function 渲染设计器() {
  const 画布 = $('#designer-canvas');
  if (!画布) return;
  if (!状态.活动) {
    画布.innerHTML = '<div id="designer-empty">没有打开的文件。</div>';
    return;
  }
  const 数据 = 取界面数据();
  if (!数据) {
    画布.innerHTML = '<div id="designer-empty">当前文件里还没有 #lnye 界面块。<br>点下面的按钮插入一个模板，或照着 <b>示例/界面演示.ly</b> 手写（结构标签 + &lt;样式&gt; 规范）：<br><button class="de-btn" data-act="insert-template">＋ 插入 #lnye 模板</button></div>';
    return;
  }
  if (!数据.解析) {
    画布.innerHTML = '<div id="designer-empty">#lnye 解析出错：' + 转义(数据.解析错误 || '未知错误') + '</div>';
    return;
  }
  当前事件表 = 数据.解析.事件 || [];
  const 根 = 数据.解析.根 || [];
  let html = '';
  for (let i = 0; i < 根.length; i++) {
    const 块 = 根[i];
    if (!块 || 块.名 === '后端') continue;
    html += 渲染设计块(块, [i], true, 0);
  }
  if (!html) html = '<div id="designer-empty">界面块里还没有盒子。<br>点属性面板里的「＋ 子盒子」，或手写一个 <b>&lt;块 标识="名字"&gt;…&lt;/块&gt;</b>。</div>';
  const scrollTop = 画布.scrollTop || 0, scrollLeft = 画布.scrollLeft || 0;
  画布.innerHTML = '<div id="designer-stage" style="zoom:' + 状态.缩放 + '">' + html + '</div>';
  try { 画布.scrollTop = scrollTop; 画布.scrollLeft = scrollLeft; } catch (e) {}
}

function 渲染设计块(块, 路径, 是根, 深度) {
  if (深度 > 20) return '';
  const 样式 = [];
  let 文字 = '', 宽 = '', 高 = '';
  for (const p of (块.属性 || [])) {
    const 键 = p.键, 值 = p.值;
    if (文字键[键]) { 文字 = 值; continue; }
    if (键 === '宽' || 键 === '宽度') 宽 = 值;
    if (键 === '高' || 键 === '高度') 高 = 值;
    const css = 设计器样式映射[键];
    if (!css) continue;
    let 值css = 值;
    if (键 === '位置' || 键 === '定位' || 键 === '定位方式') 值css = 位置值映射[值] || 值;
    else if (键 === '显示') 值css = 显示值映射[值] || 值;
    else if (键 === '排列') 值css = 排列值映射[值] || 值;
    else if (键 === '竖对齐') 值css = /上|top/i.test(值) ? 'flex-start' : /下|bottom/i.test(值) ? 'flex-end' : 'center';
    else if (键 === '对齐') 值css = /中|center/i.test(值) ? 'center' : /右|end/i.test(值) ? 'right' : /左|start/i.test(值) ? 'left' : 值;
    else if (键 === '背景图' || 键 === '背景图片') 值css = 'url("' + 值 + '")';
    else if (键 === '透明度') 值css = 透明度转css(值);
    else if (键 === '边框') 值css = 边框转css(值);
    else if (键 === '字重') 值css = 字重转css(值);
    else if (键 === '横向缩放') { 样式.push('transform:scaleX(' + 缩放转css(值) + ')', 'transform-origin:center top'); continue; }
    else if (键 === '数字等宽') { 样式.push('font-variant-numeric:' + (/是|真|true|yes/i.test(值) ? 'tabular-nums' : 'normal')); continue; }
    else if (颜色类键[键] || 键 === '背景') 值css = 色名转css(值);
    样式.push(css + ':' + 值css);
  }
  const 子html = (块.子块 || []).map((c, i) => 渲染设计块(c, 路径.concat([i]), false, 深度 + 1)).join('');
  const 路径串 = 路径.join('.');
  const 选中 = 状态.选中 && 状态.选中.join('.') === 路径串;
  const 拖动中 = 拖动状态 && 拖动状态.路径.join('.') === 路径串;
  const 事件数 = 当前事件表.filter(e => e.元素 === 块.名).length;
  const 尺寸 = (宽 || 高) ? (' · ' + (宽 || '自动') + '×' + (高 || '自动')) : '';
  return '<div class="dbox' + (选中 ? ' selected' : '') + (拖动中 ? ' dragging' : '') + '"' + (是根 ? ' data-root="1"' : '') + ' data-path="' + 路径串 + '" style="' + 样式.join(';') + '">' +
    '<span class="dbox-tag">' + 转义(块.名) + 转义(尺寸) + (事件数 ? ' ⚡' + 事件数 : '') + '</span>' +
    (文字 ? '<span class="dbox-text">' + 转义(文字) + '</span>' : '') +
    子html +
    '</div>';
}

/* ---------- 渲染属性面板 ---------- */
function 属性输入HTML(键, 值) {
  const v = 转义(值);
  if (键 === '位置' || 键 === '定位' || 键 === '定位方式') {
    return '<select data-prop="' + 键 + '">' + ['相对', '绝对', '固定', '静态', '粘性'].map(o => '<option' + (o === 值 ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>';
  }
  if (键 === '显示') {
    return '<select data-prop="' + 键 + '">' + ['显示', '隐藏', '块', '弹性', '行内'].map(o => '<option' + (o === 值 ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>';
  }
  if (颜色类键[键]) {
    const hex = /^#[0-9a-fA-F]{6}$/.test(值) ? 值 : '#ffffff';
    return '<input type="text" data-prop="' + 键 + '" value="' + v + '" spellcheck="false"><input type="color" data-prop-color="' + 键 + '" value="' + hex + '">';
  }
  return '<input type="text" data-prop="' + 键 + '" value="' + v + '" spellcheck="false">';
}

function 渲染属性面板() {
  const box = $('#designer-props');
  if (!box) return;
  const 数据 = 取界面数据();
  let 块 = null;
  if (数据 && 数据.解析 && 状态.选中) 块 = 按路径取块(状态.选中);
  if (!块) {
    状态.选中 = null;
    box.innerHTML = '<div class="dp-empty">在上面的画布里点选一个盒子，这里就能改它的 宽 / 高 / 圆角 / 位置 / 颜色 / 文字……<br>拖动盒子：把「位置」设为「绝对」后，直接在画布里拖。</div>';
    return;
  }
  const 属性map = {};
  for (const p of (块.属性 || [])) 属性map[p.键] = p.值;

  const 列的键 = [];
  for (const k of 常用属性) if (属性map[k] !== undefined && 列的键.indexOf(k) < 0) 列的键.push(k);
  for (const p of (块.属性 || [])) if (!文字键[p.键] && 列的键.indexOf(p.键) < 0) 列的键.push(p.键);

  let rows = '';
  for (const k of 列的键) {
    rows += '<label title="' + 转义(k) + '">' + 转义(k) + '</label><div class="dp-field">' + 属性输入HTML(k, 属性map[k]) + '</div>';
  }

  const 缺失 = 常用属性.filter(k => 属性map[k] === undefined && !文字键[k]).concat(属性map['文字'] === undefined && 属性map['内容'] === undefined && 属性map['文本'] === undefined ? ['文字'] : []);
  const 添加行 = 缺失.length
    ? '<div class="dp-addrow"><select id="dp-add-key">' + 缺失.map(k => '<option value="' + k + '">' + k + '</option>').join('') + '</select><button class="dp-btn" data-act="add-prop">＋ 添加属性</button></div>'
    : '';

  const 事件s = (数据.解析.事件 || []).filter(e => e.元素 === 块.名);
  let 事件html;
  if (事件s.length) {
    事件html = 事件s.map(e =>
      '<div class="dp-event"><span class="ev-badge">' + 转义(e.事件) + '</span>' +
      '<span class="ev-txt">' + 转义(e.块名 || '') + ' →</span>' +
      '<span class="ev-fn">' + 转义(e.占位 ? '******（未绑定）' : (e.调用名 || '')) + '</span></div>').join('');
  } else {
    事件html = '<div style="font-size:11.5px;color:var(--fg3)">还没有事件。在“后端”块里写：点击“' + 转义(块.名) + '”时调用=函数名</div>';
  }

  box.innerHTML =
    '<div class="dp-head"><span class="dp-name">' + 转义(块.名) + '</span><span class="dp-type">盒子</span>' +
    '<div class="dp-actions">' +
    '<button class="dp-btn" data-act="add-box" title="在这个盒子里新建一个子盒子">＋ 子盒子</button>' +
    '<button class="dp-btn danger" data-act="del-box" title="从源码里删掉这个盒子（连同子盒子）">删除</button>' +
    '</div></div>' +
    (rows ? '<div class="dp-grid">' + rows + '</div>' : '<div class="dp-empty" style="padding:2px 10px 6px">这个盒子还没有属性。</div>') +
    添加行 +
    '<div class="dp-events"><h4>事件绑定</h4>' + 事件html + '</div>';
}

/* ---------- 改源码（双向同步核心） ---------- */
function 设置块属性(路径, 键, 值, 选项) {
  选项 = 选项 || {};
  const 块 = 按路径取块(路径);
  if (!块) return false;
  // v1.4.20：外观属性进 <样式> 块；结构 / 事件属性留在标签上
  if (样式属性集.has(键)) return 设置样式声明(块, 键, 值, 选项);
  return 设置属性HTML(块, 键, 值, 选项);
}

/* v1.4.20：样式属性写进 <样式> 块（.类 / #标识 选择器下的 键: 值; 声明），不再写进结构标签 */
const 样式属性集 = new Set((LNYE.界面语法 && LNYE.界面语法.样式属性) || []);
function 选择器对应(块) {
  const 类 = String(块.类 || '').trim();
  return 类 ? '.' + 类 : (块.名 ? '#' + 块.名 : '');
}
function 设置样式声明(块, 键, 值, 选项) {
  const 文本 = 编辑器文本;
  const 行数组 = 文本.split('\n');
  const 样式开 = 行数组.findIndex(l => /<样式[^>]*>/u.test(l));
  if (样式开 < 0) { 提示('还没有 <样式> 块：外观要写进样式块，不能写进标签', 'err'); return false; }
  const 样式闭 = 行数组.findIndex((l, i) => i > 样式开 && /<\/样式\s*>/u.test(l));
  const 选择器 = 选择器对应(块);
  if (!选择器) { 提示('这个盒子还没有 标识 或 类，无法定位样式规则', 'err'); return false; }
  let 规则头 = -1, 规则尾 = -1, 缩进 = '    ';
  for (let i = 样式开 + 1; i < (样式闭 < 0 ? 行数组.length : 样式闭); i++) {
    const lm = /^([ \t]*)(#[^\s{.]+|\.[^\s{]+|[\p{L}\p{N}_]+)\s*\{/u.exec(行数组[i]);
    if (lm) {
      const sel = lm[2];
      if (sel === 选择器) { 规则头 = i; 缩进 = lm[1]; break; }
    }
  }
  const 干净值 = String(值 == null ? '' : 值).replace(/"/g, '');
  if (规则头 < 0) {
    // 没有该选择器规则：在样式块末尾补一条
    const 末 = 样式闭 < 0 ? 行数组.length - 1 : 样式闭 - 1;
    const 新规则 = [选择器 + ' {', 缩进 + '    ' + 键 + ': ' + 干净值 + ';', 缩进 + '}'];
    行数组.splice(末 + 1, 0, ...新规则);
  } else {
    // 找声明行
    let 声明行 = -1, 子缩进 = 缩进 + '    ';
    for (let i = 规则头 + 1; i < (样式闭 < 0 ? 行数组.length : 样式闭); i++) {
      if (/^\s*\}/.test(行数组[i])) { 规则尾 = i; break; }
      const dm = /^([ \t]*)([\p{L}\p{N}_]+)\s*:/u.exec(行数组[i]);
      if (dm) { 子缩进 = dm[1]; if (dm[2] === 键) { 声明行 = i; break; } }
    }
    if (声明行 < 0) {
      规则尾 = 规则尾 < 0 ? 行数组.findIndex((l, i) => i > 规则头 && /^\s*\}/.test(l)) : 规则尾;
      行数组.splice(规则尾, 0, 子缩进 + 键 + ': ' + 干净值 + ';');
    } else {
      行数组[声明行] = 子缩进 + 键 + ': ' + 干净值 + ';';
    }
  }
  const 新文本 = 行数组.join('\n');
  ta.value = 新文本;
  处理文本变更(新文本, '设计器');
  if (!选项 || !选项.不渲染) { 渲染设计器(); 渲染属性面板(); }
  return true;
}

/* 新语法：属性写在开始标签里 名字="值"，直接改标签文本 */
function 设置属性HTML(块, 键, 值, 选项) {
  const 文本 = 编辑器文本;
  const 行数组 = 文本.split('\n');
  const 行号 = Math.max(0, (块.行 || 1) - 1);
  let 起点 = 0;
  for (let i = 0; i < 行号; i++) 起点 += 行数组[i].length + 1;
  const lt = 文本.indexOf('<', 起点);
  if (lt < 0) return false;
  let i = lt + 1, 引号 = false;
  while (i < 文本.length) {
    const c = 文本[i];
    if (c === '"') 引号 = !引号;
    else if (!引号 && c === '>') break;
    i++;
  }
  if (i >= 文本.length) return false;
  const 标签文 = 文本.slice(lt, i + 1);
  const 自闭合 = /\/>$/.test(标签文);
  const 名 = (标签文.match(/^<([\p{L}\p{N}_]+)/u) || [])[1] || '块';
  const 属性们 = [];
  const re = /([\p{L}_][\p{L}\p{N}_]*)\s*=\s*"([^"]*)"/gu;
  let m;
  while ((m = re.exec(标签文))) 属性们.push({ 键: m[1], 值: m[2] });
  const 干净值 = String(值 == null ? '' : 值).replace(/"/g, '');
  let 新标签;
  const 删除 = (值 === '' || 值 == null);
  const 现有 = 属性们.find(x => x.键 === 键);
  if (删除) {
    const 留下 = 属性们.filter(x => x.键 !== 键);
    新标签 = '<' + 名 + 留下.map(x => ' ' + x.键 + '="' + x.值 + '"').join('') + (自闭合 ? '/>' : '>');
  } else if (现有) {
    现有.值 = 干净值;
    新标签 = '<' + 名 + 属性们.map(x => ' ' + x.键 + '="' + x.值 + '"').join('') + (自闭合 ? '/>' : '>');
  } else {
    属性们.push({ 键, 值: 干净值 });
    新标签 = '<' + 名 + 属性们.map(x => ' ' + x.键 + '="' + x.值 + '"').join('') + (自闭合 ? '/>' : '>');
  }
  const 新文本 = 文本.slice(0, lt) + 新标签 + 文本.slice(i + 1);
  ta.value = 新文本;
  处理文本变更(新文本, '设计器');
  if (!选项 || !选项.不渲染) { 渲染设计器(); 渲染属性面板(); }
  return true;
}

function 找块结束行(行数组, 开始索引) {
  const 头 = 行数组[开始索引] || '';
  if (/^[ \t]*<\s*[\p{L}_][\p{L}\p{N}_]*[^>]*\/>\s*$/u.test(头)) return 开始索引;
  // 新声明式：<标签>…</标签>，按同名标签栈找闭合行（支持一行多个标签）
  if (/^[ \t]*<\s*[\p{L}_][\p{L}\p{N}_]*(?:\s|\/?>)/u.test(头)) {
    const 栈 = [];
    const tagRe = /<\s*(\/?)\s*([\p{L}_][\p{L}\p{N}_]*)(?:[^>]*?)(\/?)>/gu;
    for (let i = 开始索引; i < 行数组.length; i++) {
      let m; tagRe.lastIndex = 0;
      while ((m = tagRe.exec(行数组[i]))) {
        if (m[1] === '/') {
          if (栈.length && 栈[栈.length - 1] === m[2]) 栈.pop();
          if (!栈.length) return i;
        } else if (m[3] === '/') {
          continue; // 自闭合，不开栈
        } else {
          栈.push(m[2]);
        }
      }
    }
    return 行数组.length - 1;
  }
  let 深 = 1;
  for (let i = 开始索引 + 1; i < 行数组.length; i++) {
    const t = 行数组[i].trim();
    if (!t) continue;
    if (/^[“"‘']\s*\S/.test(t)) 深++;
    else if (/^[”"’']\s*$/.test(t)) { 深--; if (深 === 0) return i; }
  }
  return 行数组.length - 1;
}

function 删除块(路径) {
  const 数据 = 取界面数据();
  if (!数据 || !数据.解析) return;
  const 块 = 按路径取块(路径);
  if (!块) return;
  const 行数组 = 编辑器文本.split('\n');
  const 开始 = 块.行 - 1;
  if (开始 < 0 || 开始 >= 行数组.length) return;
  const 结束 = 找块结束行(行数组, 开始);
  行数组.splice(开始, 结束 - 开始 + 1);
  const 新文本 = 行数组.join('\n');
  状态.选中 = null;
  ta.value = 新文本;
  处理文本变更(新文本, '设计器');
  渲染设计器(); 渲染属性面板();
  提示('已删除盒子「' + 块.名 + '」');
}

function 添加盒子(父路径) {
  const 数据 = 取界面数据();
  if (!数据 || !数据.解析) { 提示('没有可用的 #lnye 界面块', 'err'); return; }
  const 父块 = 按路径取块(父路径);
  if (!父块) return;
  const 行数组 = 编辑器文本.split('\n');
  const 开始 = 父块.行 - 1;
  const 结束 = 找块结束行(行数组, 开始);
  const 父缩进 = (/^[ \t]*/.exec(行数组[开始] || '') || [''])[0];
  const 缩进 = 父缩进 + '    ';
  const 名 = 生成唯一块名(数据.解析.根, '新盒子');
  const 新行 = [
    缩进 + '<块 标识="' + 名 + '" 类="' + 名 + '"></块>'
  ];
  // 若父块的结束标签和文字/属性挤在同一行，先把它拆到独立一行，子盒子才有合法的插入位置
  const 末行 = 行数组[结束] || '';
  const 闭合Re = new RegExp('</\\s*' + (父块.标签名 || '块') + '\\s*>');
  const 闭合匹配 = 末行.match(闭合Re);
  if (闭合匹配 && 末行.trim().indexOf('</') !== 0) {
    const 位置 = 末行.indexOf(闭合匹配[0]);
    行数组[结束] = 末行.slice(0, 位置).replace(/[ \t]+$/, '');
    行数组.splice(结束 + 1, 0, ...新行.concat([父缩进 + 闭合匹配[0]]));
  } else {
    行数组.splice(结束, 0, ...新行);
  }
  const 新文本 = 行数组.join('\n');
  const 新路径 = 父路径.concat([(父块.子块 || []).length]);
  ta.value = 新文本;
  处理文本变更(新文本, '设计器');
  状态.选中 = 新路径;
  渲染设计器(); 渲染属性面板();
  提示('已添加子盒子「' + 名 + '」', 'ok');
}

function 插入界面模板() {
  if (!状态.活动) { 提示('先新建或打开一个文件', 'err'); return; }
  const 模板 = '#lnye{\n  <页面>\n    <块 标识="容器" 类="容器">\n      <块 标识="按钮" 类="按钮" 点击="点按钮">点我</块>\n    </块>\n  </页面>\n\n  <样式>\n    .容器 {\n      宽: 300px;\n      高: 600px;\n      圆角: 15px;\n      位置: 相对;\n      背景色: #F5F7FB;\n    }\n    .按钮 {\n      宽: 120px;\n      高: 50px;\n      圆角: 12px;\n      位置: 绝对;\n      左: 90px;\n      上: 30px;\n      背景色: #1565C0;\n      文字色: 白;\n      字号: 16px;\n      对齐: 中;\n    }\n  </样式>\n\n  {后端\n    点击“按钮”时调用=点按钮\n  }\n}\n\n函数 点按钮(元素, 事件名, 界面)\n    输出("点了 " + 元素)\n结束\n';
  const 前 = 编辑器文本;
  const 新文本 = (前 === '' ? '' : 前 + (前.endsWith('\n') ? '\n' : '\n\n')) + 模板;
  ta.value = 新文本;
  处理文本变更(新文本, '设计器');
  const 数据 = 取界面数据();
  if (数据 && 数据.解析 && 数据.解析.根.length) 状态.选中 = [0];
  渲染设计器(); 渲染属性面板();
  提示('已插入 #lnye 界面模板（页面 / 容器 / 按钮 / 后端）', 'ok');
}

function 选中设计块(路径) {
  状态.选中 = 路径;
  渲染设计器();
  渲染属性面板();
}

/* ---------- 画布事件（事件委托） ---------- */
(function () {
  const 画布 = $('#designer-canvas');
  if (!画布) return;
  画布.addEventListener('click', (e) => {
    const act = e.target.closest ? e.target.closest('[data-act]') : null;
    if (act && act.getAttribute('data-act') === 'insert-template') { 插入界面模板(); return; }
    const box = e.target.closest ? e.target.closest('.dbox') : null;
    if (box) {
      const 路径 = box.getAttribute('data-path').split('.').map(Number);
      if (!状态.选中 || 状态.选中.join('.') !== 路径.join('.')) 选中设计块(路径);
    }
  });
  画布.addEventListener('pointerdown', (e) => {
    const box = e.target.closest ? e.target.closest('.dbox') : null;
    if (!box) return;
    const 路径 = box.getAttribute('data-path').split('.').map(Number);
    if (!状态.选中 || 状态.选中.join('.') !== 路径.join('.')) { 选中设计块(路径); return; }
    const 块 = 按路径取块(路径);
    if (!块) return;
    const 位置 = (块.属性 || []).find(p => p.键 === '位置' || p.键 === '定位' || p.键 === '定位方式');
    const 位置值 = 位置 ? (位置值映射[位置.值] || 位置.值) : '';
    if (位置值 !== 'absolute') {
      提示('把「位置」改成「绝对」后，就能直接在画布里拖动这个盒子');
      return;
    }
    const 左 = parseFloat(取属性值(块, '左')) || 0, 上 = parseFloat(取属性值(块, '上')) || 0;
    e.preventDefault();
    拖动状态 = { 路径, 起X: e.clientX, 起Y: e.clientY, 起左: 左, 起上: 上, 末左: 左, 末上: 上 };
    渲染设计器();
  });
})();

document.addEventListener('pointermove', (e) => {
  if (!拖动状态) return;
  const 缩放 = 状态.缩放 || 1;
  const 新左 = Math.round(拖动状态.起左 + (e.clientX - 拖动状态.起X) / 缩放);
  const 新上 = Math.round(拖动状态.起上 + (e.clientY - 拖动状态.起Y) / 缩放);
  if (新左 === 拖动状态.末左 && 新上 === 拖动状态.末上) return;
  拖动状态.末左 = 新左; 拖动状态.末上 = 新上;
  设置块属性(拖动状态.路径, '左', 新左 + 'px', { 不渲染: true });
  设置块属性(拖动状态.路径, '上', 新上 + 'px', { 不渲染: true });
  状态.选中 = 拖动状态.路径;
  渲染设计器();
  const dp = $('#designer-props');
  if (dp) {
    const 左inp = dp.querySelector('input[data-prop="左"]');
    const 上inp = dp.querySelector('input[data-prop="上"]');
    if (左inp) 左inp.value = 新左 + 'px';
    if (上inp) 上inp.value = 新上 + 'px';
  }
});

document.addEventListener('pointerup', () => {
  if (!拖动状态) return;
  const 路径 = 拖动状态.路径;
  拖动状态 = null;
  状态.选中 = 路径;
  渲染设计器(); 渲染属性面板();
});

/* ---------- 属性面板事件（事件委托） ---------- */
(function () {
  const box = $('#designer-props');
  if (!box) return;
  box.addEventListener('change', (e) => {
    const t = e.target;
    if (!t || !t.getAttribute || !状态.选中) return;
    const k = t.getAttribute('data-prop') || t.getAttribute('data-prop-color');
    if (k) 设置块属性(状态.选中, k, t.value);
  });
  box.addEventListener('click', (e) => {
    const btn = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn || !状态.选中) return;
    const a = btn.getAttribute('data-act');
    if (a === 'add-box') 添加盒子(状态.选中);
    else if (a === 'del-box') 删除块(状态.选中);
    else if (a === 'add-prop') {
      const sel = $('#dp-add-key');
      if (!sel || !sel.value) return;
      const 键 = sel.value;
      设置块属性(状态.选中, 键, 属性默认值[键] !== undefined ? 属性默认值[键] : '');
    }
  });
})();

/* ---------- 缩放 ---------- */
(function () {
  const sel = $('#designer-zoom');
  if (sel) sel.addEventListener('change', () => {
    状态.缩放 = parseFloat(sel.value) || 1;
    渲染设计器();
  });
})();

/* ---------- 属性面板高度可调（拖 #props-resizer，双击收起/展开） ---------- */
let 属性面板上次高 = 0;

function 应用属性面板高度(px) {
  const dp = $('#designer-props'); if (!dp) return;
  if (px === null || px === undefined) { dp.style.height = ''; return; }
  dp.style.height = Math.max(0, Math.round(px)) + 'px';
}

function 初始化属性面板高度() {
  const 存 = 存储.取('属性面板高', null);
  if (typeof 存 === 'number' && 存 > 0) { 属性面板上次高 = 存; 应用属性面板高度(存); }
}

function 绑定属性面板拖拽() {
  const r = $('#props-resizer'), dp = $('#designer-props'), pane = $('#designer-pane');
  if (!r || !dp || !pane) return;
  let 拖 = false, 起Y = 0, 起H = 0, 最大 = 0;
  const 上限 = () => Math.max(140, pane.clientHeight - 150);

  r.addEventListener('pointerdown', (e) => {
    拖 = true; 起Y = e.clientY; 起H = dp.getBoundingClientRect().height; 最大 = 上限();
    r.classList.add('dragging');
    try { r.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  });
  r.addEventListener('pointermove', (e) => {
    if (!拖) return;
    const 新H = 起H - (e.clientY - 起Y);
    应用属性面板高度(新H <= 30 ? 0 : Math.max(96, Math.min(最大, 新H)));
  });
  const 结束 = () => {
    if (!拖) return;
    拖 = false; r.classList.remove('dragging');
    const h = Math.round(dp.getBoundingClientRect().height);
    if (h > 40) { 属性面板上次高 = h; 存储.存('属性面板高', h); }
    else 应用属性面板高度(0);
  };
  r.addEventListener('pointerup', 结束);
  r.addEventListener('pointercancel', 结束);

  r.addEventListener('dblclick', () => {
    const h = Math.round(dp.getBoundingClientRect().height);
    if (h > 40) { 属性面板上次高 = h; 应用属性面板高度(0); }
    else { const 恢复 = 属性面板上次高 || Math.round(pane.clientHeight * 0.44); 应用属性面板高度(恢复); }
  });

  window.addEventListener('resize', () => {
    if (!dp.style.height) return;
    const 当前 = parseFloat(dp.style.height) || 0;
    if (当前 > 上限()) 应用属性面板高度(上限());
  });
}
