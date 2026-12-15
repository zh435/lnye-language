/**
 * LNYE 核心 v0.4
 * ---------------------------------------------------------
 * 归属：LAIN 玲音集团 · 领樾科技
 * 前端：LNYE → HTML + JS
 * 后端：LNYE → Node 服务（零依赖 http 模块）
 *
 * v0.4 补齐「完整 Web 能力」：
 *   1. 完整 HTML：所有标准标签（英文原名直接写）+ 大量中文别名
 *   2. 完整 HTML 属性：name/id/alt/value/disabled/data- 前缀/aria- 前缀/on 事件 等全部直通
 *   3. 完整 CSS：任意英文 CSS 属性原样输出（不再受白名单限制）
 *      中文属性映射大幅扩充，中文值自动翻译（居中/弹性/定位/字重…）
 *   4. 完整 JS：js { } 块原样透传；事件支持 执行/改文字/改样式/显示/隐藏/
 *      存储/复制/刷新/后退/前进；原生 on* 事件属性直通
 *   5. 不认识的中文属性直接报错（带行列），不再静默丢弃
 *
 * 浏览器 / Node 通用：
 *   Node：  const { 编译 } = require('./核心.js')
 *   浏览器：window.LNYE.编译(源码)
 * ---------------------------------------------------------
 */

/* =========================================================
 * 0. 基础定义
 * =======================================================*/

const 关键字表 = new Set([
  '让', '如果', '否则', '重复', '次',
  '等于', '是', '不等于', '不是', '大于', '小于',
  '样式', '服务', '接口', '脚本',
]);

const 运算符表 = new Set(['+', '-', '*', '/']);

// LNYE 中文标签 → HTML 标签（没列到的英文标签名也能直接用，见生成器）
const 标签映射 = {
  // 结构布局
  页面: 'div', 容器: 'div', 分区: 'div', 卡片: 'div', 行: 'div', 列: 'div',
  主区域: 'main', 头部: 'header', 页脚: 'footer', 导航: 'nav', 侧边栏: 'aside',
  文章: 'article', 区块: 'section', 细节: 'details', 摘要: 'summary', 对话框: 'dialog',
  // 文本
  段落: 'p', 文字: 'span', 标题1: 'h1', 标题2: 'h2', 标题3: 'h3',
  标题4: 'h4', 标题5: 'h5', 标题6: 'h6', 标题: 'h1',
  加粗: 'strong', 粗体: 'b', 斜体: 'em', 强调: 'em', 下划线: 'u',
  删除线: 's', 删除: 'del', 插入: 'ins', 小字: 'small', 标记: 'mark',
  引用: 'blockquote', 行内引用: 'q', 代码: 'code', 预格式: 'pre',
  上标: 'sup', 下标: 'sub', 时间: 'time', 缩写: 'abbr', 键盘: 'kbd',
  样本: 'samp', 变量: 'var', 定义: 'dfn', 换行: 'br', 分割线: 'hr',
  // 链接与按钮
  链接: 'a', 按钮: 'button',
  // 媒体
  图片: 'img', 图片组: 'picture', 图注: 'figcaption', 视频: 'video',
  音频: 'audio', 源: 'source', 轨道: 'track', 画布: 'canvas',
  嵌入: 'embed', 对象: 'object', 框架: 'iframe', 地图: 'map', 区域: 'area',
  // 列表
  列表: 'ul', 有序列表: 'ol', 项: 'li', 定义列表: 'dl', 术语: 'dt', 描述: 'dd',
  // 表格
  表格: 'table', 表格行: 'tr', 单元格: 'td', 表头格: 'th',
  表头行: 'thead', 表体: 'tbody', 表脚: 'tfoot', 表格标题: 'caption',
  列组: 'colgroup', 列: 'col',
  // 表单
  表单: 'form', 输入框: 'input', 文本域: 'textarea', 下拉框: 'select',
  选项: 'option', 选项组: 'optgroup', 标签: 'label', 进度条: 'progress',
  计量器: 'meter', 输出: 'output', 数据列表: 'datalist', 字段集: 'fieldset',
  图例: 'legend', 复选框: 'input', 单选框: 'input', 日期: 'input',
  滑块: 'input', 颜色选择: 'input', 文件选择: 'input',
  // 原生英文名（方便直接写）
  div: 'div', p: 'p', span: 'span', h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h4', h5: 'h5', h6: 'h6',
  a: 'a', button: 'button', img: 'img', input: 'input', textarea: 'textarea',
  select: 'select', option: 'option', ul: 'ul', ol: 'ol', li: 'li',
  table: 'table', tr: 'tr', td: 'td', th: 'th', thead: 'thead', tbody: 'tbody', tfoot: 'tfoot',
  form: 'form', label: 'label', nav: 'nav', header: 'header', footer: 'footer',
  main: 'main', aside: 'aside', article: 'article', section: 'section',
  video: 'video', audio: 'audio', canvas: 'canvas', iframe: 'iframe',
  hr: 'hr', br: 'br', code: 'code', pre: 'pre', blockquote: 'blockquote',
  strong: 'strong', em: 'em', b: 'b', i: 'i', u: 'u', small: 'small',
};

// 自闭合标签（不写结束标签）
const 自闭合标签 = new Set([
  'img', 'input', 'hr', 'br', 'meta', 'link', 'source', 'track',
  'area', 'base', 'col', 'embed', 'param', 'wbr',
]);

// 合法 HTML 标签名（英文直通时校验）
const 合法标签名 = /^[a-z][a-z0-9-]*$/;

// LNYE 中文属性 → CSS 属性
const 样式映射 = {
  // 尺寸
  宽: 'width', 宽度: 'width', 长: 'height', 高: 'height', 高度: 'height',
  最小宽: 'min-width', 最小宽度: 'min-width', 最大宽: 'max-width', 最大宽度: 'max-width',
  最小高: 'min-height', 最小高度: 'min-height', 最大高: 'max-height', 最大高度: 'max-height',
  宽高比: 'aspect-ratio',
  // 背景
  背景: 'background', 背景色: 'background-color', 背景颜色: 'background-color', 背景图: 'background-image',
  背景大小: 'background-size', 背景位置: 'background-position',
  背景重复: 'background-repeat', 背景附着: 'background-attachment', 背景原点: 'background-origin',
  背景裁剪: 'background-clip',
  // 文字颜色与字体
  颜色: 'color', 文字颜色: 'color', 字体颜色: 'color',
  字号: 'font-size', 字体大小: 'font-size', 字重: 'font-weight', 字体: 'font-family', 字体族: 'font-family',
  字间距: 'letter-spacing', 词间距: 'word-spacing', 行高: 'line-height',
  文字对齐: 'text-align', 对齐: 'text-align', 文字装饰: 'text-decoration',
  文字缩进: 'text-indent', 文字溢出: 'text-overflow', 换行方式: 'white-space',
  垂直对齐: 'vertical-align', 斜体: 'font-style', 字体变体: 'font-variant',
  字体拉伸: 'font-stretch', 文字转换: 'text-transform', 文字阴影: 'text-shadow',
  断字: 'word-break', 溢出换行: 'overflow-wrap', 制表位: 'tab-size',
  // 盒模型
  内边距: 'padding', 外边距: 'margin',
  内边距上: 'padding-top', 内边距下: 'padding-bottom', 内边距左: 'padding-left', 内边距右: 'padding-right',
  外边距上: 'margin-top', 外边距下: 'margin-bottom', 外边距左: 'margin-left', 外边距右: 'margin-right',
  // 边框
  边框: 'border', 边框宽: 'border-width', 边框样式: 'border-style', 边框颜色: 'border-color',
  圆角: 'border-radius', 圆角左上: 'border-top-left-radius', 圆角右上: 'border-top-right-radius',
  圆角左下: 'border-bottom-left-radius', 圆角右下: 'border-bottom-right-radius',
  边框上: 'border-top', 边框下: 'border-bottom', 边框左: 'border-left', 边框右: 'border-right',
  轮廓: 'outline', 轮廓宽: 'outline-width', 轮廓样式: 'outline-style', 轮廓颜色: 'outline-color',
  // 布局
  排列: 'display', 显示: 'display', 横排: 'display', 竖排: 'display',
  弹性方向: 'flex-direction', 主轴对齐: 'justify-content', 交叉轴对齐: 'align-items',
  对齐内容: 'justify-content', 内容对齐: 'justify-content', 主轴对齐方式: 'justify-content',
  对齐项目: 'align-items', 项目对齐: 'align-items', 交叉对齐: 'align-items', 项目对齐方式: 'align-items',
  自身对齐: 'align-self', 弹性增长: 'flex-grow', 弹性收缩: 'flex-shrink',
  弹性基准: 'flex-basis', 折行: 'flex-wrap', 间隔: 'gap',
  行间隔: 'row-gap', 列间隔: 'column-gap',
  网格列: 'grid-template-columns', 网格行: 'grid-template-rows',
  网格间隔: 'grid-gap', 网格列间隔: 'column-gap', 网格行间隔: 'row-gap',
  网格区域: 'grid-area', 放置项: 'place-items', 放置内容: 'place-content',
  网格列起点: 'grid-column-start', 网格列终点: 'grid-column-end',
  网格行起点: 'grid-row-start', 网格行终点: 'grid-row-end',
  // 定位
  位置: 'position', 定位: 'position', 定位方式: 'position',
  上: 'top', 下: 'bottom', 左: 'left', 右: 'right',
  层级: 'z-index', 偏移: 'inset',
  顶部距离: 'top', 底部距离: 'bottom', 左侧距离: 'left', 右侧距离: 'right',
  // 视觉
  透明度: 'opacity', 阴影: 'box-shadow', 内阴影: 'box-shadow',
  溢出: 'overflow', 溢出x: 'overflow-x', 溢出y: 'overflow-y',
  光标: 'cursor', 浮动: 'float', 清除浮动: 'clear', 可见性: 'visibility',
  对象适配: 'object-fit', 对象位置: 'object-position',
  混合模式: 'mix-blend-mode', 滤镜: 'filter', 裁剪: 'clip-path',
  变换: 'transform', 变换原点: 'transform-origin', 过渡: 'transition',
  动画: 'animation', 动画名: 'animation-name', 动画时长: 'animation-duration',
  动画延迟: 'animation-delay', 动画次数: 'animation-iteration-count',
  动画方向: 'animation-direction', 动画填充: 'animation-fill-mode',
  动画速度: 'animation-timing-function',
  // 交互与其他
  用户选择: 'user-select', 指针事件: 'pointer-events', 滚动行为: 'scroll-behavior',
  滚动边距: 'scroll-margin', 列数: 'columns', 列宽: 'column-width',
  列间距: 'column-gap', 列规则: 'column-rule', 书写模式: 'writing-mode',
  排版方向: 'direction', 字体平滑: '-webkit-font-smoothing',
  背景混合: 'background-blend-mode', 隔离: 'isolation', 缩放: 'zoom',
};

// 中文值 → CSS 值
const 值翻译表 = {
  // 对齐
  居中: 'center', 居中对齐: 'center', 中间: 'center',
  左对齐: 'left', 靠左: 'left', 右对齐: 'right', 靠右: 'right',
  两端对齐: 'justify', 顶部: 'top', 底部: 'bottom',
  上: 'top', 下: 'bottom', 左: 'left', 右: 'right',
  左上: 'left top', 右上: 'right top', 左下: 'left bottom', 右下: 'right bottom',
  拉伸: 'stretch', 填满: 'stretch', 起点: 'flex-start', 终点: 'flex-end',
  环绕: 'space-around', 均匀: 'space-evenly', 两端分布: 'space-between',
  // 显示
  块: 'block', 行内: 'inline', 行内块: 'inline-block',
  弹性: 'flex', 行内弹性: 'inline-flex', 网格: 'grid', 行内网格: 'inline-grid',
  表格: 'table', 无: 'none', 隐藏: 'none',
  // 定位
  静态: 'static', 相对: 'relative', 绝对: 'absolute', 固定: 'fixed', 粘性: 'sticky',
  // 弹性方向
  横排: 'row', 行: 'row', 竖排: 'column', 列: 'column',
  反向行: 'row-reverse', 反向列: 'column-reverse',
  // 字重 / 字体
  正常: 'normal', 常规: 'normal', 粗体: 'bold', 加粗: 'bold',
  更粗: 'bolder', 更细: 'lighter', 斜体: 'italic', 倾斜: 'oblique',
  // 文字装饰
  下划线: 'underline', 删除线: 'line-through', 上划线: 'overline',
  // 溢出 / 换行
  可见: 'visible', 滚动: 'scroll', 自动: 'auto',
  不换行: 'nowrap', 换行: 'wrap', 反向换行: 'wrap-reverse',
  // 光标
  指针: 'pointer', 手型: 'pointer', 默认: 'default', 文本光标: 'text',
  等待: 'wait', 十字: 'crosshair', 移动: 'move', 禁止: 'not-allowed',
  帮助: 'help', 进度: 'progress',
  // 浮动 / 边框样式 / 背景重复
  实线: 'solid', 虚线: 'dashed', 点线: 'dotted', 双线: 'double',
  重复: 'repeat', 不重复: 'no-repeat', 横向重复: 'repeat-x', 纵向重复: 'repeat-y',
  // 动画
  反向: 'reverse', 交替: 'alternate', 交替反向: 'alternate-reverse',
  向前: 'forwards', 向后: 'backwards', 双向: 'both',
  // 文字转换 / 空白
  大写: 'uppercase', 小写: 'lowercase', 首字母大写: 'capitalize',
  预格式化: 'pre', 预换行: 'pre-wrap', 预空格: 'pre-line',
  // 垂直对齐 / 对象适配
  中部: 'middle', 基线: 'baseline', 上标: 'super', 下标: 'sub',
  包含: 'contain', 覆盖: 'cover', 填充: 'fill', 缩放: 'scale-down',
  // 混合模式
  正片叠底: 'multiply', 滤色: 'screen', 叠加: 'overlay', 变暗: 'darken',
  变亮: 'lighten', 颜色减淡: 'color-dodge', 颜色加深: 'color-burn',
  强光: 'hard-light', 柔光: 'soft-light', 差值: 'difference', 排除: 'exclusion',
  色相: 'hue', 饱和度: 'saturation', 颜色: 'color', 亮度: 'luminosity',
  // 交互
  平滑: 'smooth', 文本选择: 'text', 全部选择: 'all',
  // 布尔
  是: '1', 否: '0', 开: '1', 关: '0', 真: '1', 假: '0',
};

// 需要补 px 的长度类属性（中英文）
const 长度属性 = new Set([
  // 中文
  '宽', '长', '高', '最小宽', '最大宽', '最小高', '最大高', '圆角', '字号',
  '内边距', '外边距', '间隔', '行间隔', '列间隔', '字间距', '文字缩进',
  '外边距上', '外边距下', '外边距左', '外边距右',
  '内边距上', '内边距下', '内边距左', '内边距右',
  '圆角左上', '圆角右上', '圆角左下', '圆角右下',
  // 英文
  'width', 'height', 'min-width', 'max-width', 'min-height', 'max-height',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'top', 'right', 'bottom', 'left', 'inset', 'gap', 'row-gap', 'column-gap',
  'border-radius', 'border-top-left-radius', 'border-top-right-radius',
  'border-bottom-left-radius', 'border-bottom-right-radius',
  'font-size', 'letter-spacing', 'word-spacing', 'text-indent',
  'border-width', 'outline-width', 'column-width', 'flex-basis',
  'scroll-margin', 'scroll-margin-top', 'scroll-margin-right',
  'scroll-margin-bottom', 'scroll-margin-left',
]);

// 事件属性（LNYE 中文）
const 点击属性 = new Set(['点击', '点击动作', '单击']);

// 原生 HTML 属性（非 CSS，直接输出成 HTML 属性；width/height 故意不放，走 CSS）
const 原生HTML属性 = new Set([
  // 全局
  'id', 'class', 'style', 'title', 'lang', 'dir', 'hidden', 'tabindex',
  'accesskey', 'contenteditable', 'draggable', 'spellcheck', 'translate',
  'role', 'inert', 'popover', 'slot', 'part', 'exportparts', 'inputmode',
  'enterkeyhint', 'autocapitalize', 'autocorrect', 'autofocus',
  'itemid', 'itemprop', 'itemref', 'itemscope', 'itemtype', 'is',
  // 表单
  'name', 'value', 'placeholder', 'type', 'disabled', 'checked', 'readonly',
  'required', 'multiple', 'autocomplete', 'maxlength', 'minlength', 'min',
  'max', 'step', 'pattern', 'size', 'form', 'formaction', 'formenctype',
  'formmethod', 'formnovalidate', 'formtarget', 'list', 'accept',
  'accept-charset', 'action', 'method', 'enctype', 'novalidate', 'target',
  'for', 'cols', 'rows', 'wrap', 'selected', 'label', 'options',
  'datetime', 'datetime-local', 'month', 'week', 'time', 'range', 'color',
  // 链接 / 资源
  'href', 'hreflang', 'rel', 'download', 'src', 'srcset', 'sizes',
  'crossorigin', 'integrity', 'referrerpolicy', 'loading', 'decoding',
  'alt', 'usemap', 'ismap', 'coords', 'shape', 'media', 'ping',
  // 媒体
  'controls', 'autoplay', 'loop', 'muted', 'preload', 'poster',
  'playsinline', 'kind', 'srclang', 'default',
  // 表格
  'colspan', 'rowspan', 'headers', 'scope', 'abbr', 'axis', 'valign',
  'cellpadding', 'cellspacing', 'rules', 'summary', 'span',
  // 列表 / 其他
  'reversed', 'start', 'open', 'async', 'defer', 'nomodule', 'charset',
  'http-equiv', 'content', 'sandbox', 'allow', 'allowfullscreen',
  'allowpaymentrequest', 'srcdoc', 'frameborder', 'scrolling',
  'marginwidth', 'marginheight', 'cite', 'manifest',
  'contextmenu', 'data', 'low', 'high', 'optimum',
  // v0.4 补全：其余标准属性
  'nonce', 'capture', 'dirname', 'fetchpriority', 'csp', 'frame', 'bgcolor',
  'archive', 'codebase', 'codetype', 'standby', 'typemustmatch', 'mediagroup',
  'disablepictureinpicture', 'disableremoteplayback', 'disablecontrols',
  'imagesrcset', 'imagesizes', 'as', 'xmlns', 'virtualkeyboardpolicy',
  'autopictureinpicture', 'playsinline', 'crossorigin', 'integrity',
  'viewbox', 'preserveaspectratio', 'xmlns:xlink', 'xlink:href',
]);

// 布尔型 HTML 属性（写了就输出裸属性）
const 布尔HTML属性 = new Set([
  'disabled', 'checked', 'readonly', 'required', 'multiple', 'autofocus',
  'selected', 'controls', 'autoplay', 'loop', 'muted', 'open', 'reversed',
  'hidden', 'async', 'defer', 'nomodule', 'allowfullscreen', 'ismap',
  'itemscope', 'inert', 'novalidate', 'formnovalidate', 'default',
]);

/* =========================================================
 * 1. 词法分析
 * =======================================================*/

class 编译错误 extends Error {
  constructor(信息, 行, 列) {
    super(信息);
    this.信息 = 信息;
    this.行 = 行;
    this.列 = 列;
  }
}

function 词法分析(源码) {
  const 源 = 源码;
  let i = 0;
  let 行号 = 1;
  let 列号 = 1;
  let 起索引 = 0;
  const 记 = [];

  const 前进 = (n = 1) => {
    for (let k = 0; k < n && i < 源.length; k++) {
      if (源[i] === '\n') { 行号++; 列号 = 1; } else { 列号++; }
      i++;
    }
  };
  const 记下 = (类型, 值, 行, 列, 额外) => 记.push(Object.assign({ 类型, 值, 行, 列, 起: 起索引 }, 额外 || {}));

  while (i < 源.length) {
    const c = 源[i];

    if (c === ' ' || c === '\t' || c === '\r' || c === '\n') { 前进(); continue; }

    if (c === '/' && 源[i + 1] === '/') {
      while (i < 源.length && 源[i] !== '\n') 前进();
      continue;
    }
    // # 开头：优先识别十六进制颜色（#fff / #f4f6fa / #3B6EF6），否则按单行注释跳过
    if (c === '#') {
      const 色m = /^#[0-9a-fA-F]{3,8}(?![0-9a-fA-F])/.exec(源.slice(i, i + 10));
      if (色m) {
        起索引 = i;
        记下('文本', 色m[0], 行号, 列号);
        前进(色m[0].length);
      } else {
        while (i < 源.length && 源[i] !== '\n') 前进();
      }
      continue;
    }
    if (c === '/' && 源[i + 1] === '*') {
      前进(2);
      while (i < 源.length && !(源[i] === '*' && 源[i + 1] === '/')) 前进();
      if (i >= 源.length) throw new 编译错误('块注释没有闭合（缺少 */）', 行号, 列号);
      前进(2);
      continue;
    }

    // HTML 注释 <!-- ... -->：整块跳过（标准 HTML 语法里常见）
    if (c === '<' && 源[i + 1] === '!' && 源[i + 2] === '-' && 源[i + 3] === '-') {
      const 闭 = 源.indexOf('-->', i + 4);
      if (闭 === -1) throw new 编译错误('HTML 注释没有闭合（缺少 -->）', 行号, 列号);
      前进(闭 + 3 - i);
      continue;
    }

    const 起行 = 行号;
    const 起列 = 列号;
    起索引 = i;

    if (c === '<' && 源[i + 1] === '/') { 前进(2); 记下('结束', '</', 起行, 起列); continue; }
    if (c === '<') { 前进(); 记下('左尖', '<', 起行, 起列); continue; }
    if (c === '>') { 前进(); 记下('右尖', '>', 起行, 起列); continue; }
    if (c === '{') { 前进(); 记下('左花', '{', 起行, 起列); continue; }
    if (c === '}') { 前进(); 记下('右花', '}', 起行, 起列); continue; }
    if (c === '=') { 前进(); 记下('等号', '=', 起行, 起列); continue; }
    if (c === ';') { 前进(); 记下('分号', ';', 起行, 起列); continue; }
    if (c === ',' || c === '，') { 前进(); 记下('逗号', ',', 起行, 起列); continue; }
    // HTML 自闭合标记 <img ... />：/ 后（跳过空白）紧跟 >，切为「自闭合」token，避免被当成除法
    if (c === '/') {
      let k = i + 1;
      while (k < 源.length && /\s/.test(源[k])) k++;
      if (源[k] === '>') { 前进(); 记下('自闭合', '/', 起行, 起列); continue; }
    }
    if (运算符表.has(c)) { 前进(); 记下('运算符', c, 起行, 起列); continue; }

    if (c === '"' || c === '“' || c === "'") {
      const 闭引号 = c === '“' ? '”' : c;
      前进();
      let 值 = '';
      while (i < 源.length && 源[i] !== 闭引号) {
        if (源[i] === '\n') throw new 编译错误('字符串没有闭合（缺少结尾引号）', 起行, 起列);
        if (源[i] === '\\') {
          const n = 源[i + 1];
          值 += n === 'n' ? '\n' : n === 't' ? '\t' : (n === undefined ? '\\' : n);
          前进(2);
          continue;
        }
        值 += 源[i];
        前进();
      }
      if (i >= 源.length) throw new 编译错误('字符串没有闭合（缺少结尾引号）', 起行, 起列);
      前进();
      记下('字符串', 值, 起行, 起列);
      continue;
    }

    if (/[0-9]/.test(c)) {
      let 原文 = '';
      while (i < 源.length && /[0-9.]/.test(源[i])) { 原文 += 源[i]; 前进(); }
      let 单位 = '';
      while (i < 源.length && /[a-zA-Z%]/.test(源[i])) { 单位 += 源[i]; 前进(); }
      记下('数字', parseFloat(原文), 起行, 起列, { 单位 });
      continue;
    }

    if (c === '$' && /[一-龥A-Za-z_]/.test(源[i + 1] || '')) {
      前进();
      let 值 = '';
      while (i < 源.length && /[一-龥A-Za-z0-9_]/.test(源[i])) { 值 += 源[i]; 前进(); }
      记下('标识符', 值, 起行, 起列);
      continue;
    }

    if (/[一-龥A-Za-z_]/.test(c)) {
      let 值 = '';
      while (i < 源.length) {
        if (/[一-龥A-Za-z0-9_]/.test(源[i])) { 值 += 源[i]; 前进(); }
        else if (源[i] === '-' && /[一-龥A-Za-z]/.test(源[i + 1] || '')) { 值 += '-'; 前进(); }
        else if (源[i] === ':' && /[一-龥A-Za-z]/.test(源[i + 1] || '')) { 值 += ':'; 前进(); }
        else break;
      }

      // css { } / js { } / 脚本 { } 原生块：整块切出
      if (值 === 'css' || 值 === 'js' || 值 === '脚本') {
        let k = i;
        while (k < 源.length && /\s/.test(源[k])) k++;
        if (源[k] === '{') {
          const 块起 = k + 1;
          let 深度 = 1, j = k + 1, 闭 = -1;
          while (j < 源.length) {
            const ch = 源[j];
            if (ch === '"' || ch === "'" || ch === '`') {
              const q = ch; j++;
              while (j < 源.length && 源[j] !== q) { if (源[j] === '\\') j++; j++; }
              j++; continue;
            }
            if (ch === '/' && 源[j + 1] === '/') { while (j < 源.length && 源[j] !== '\n') j++; continue; }
            if (ch === '/' && 源[j + 1] === '*') { j += 2; while (j < 源.length && !(源[j] === '*' && 源[j + 1] === '/')) j++; j += 2; continue; }
            if (ch === '{') 深度++;
            else if (ch === '}') { 深度--; if (深度 === 0) { 闭 = j; break; } }
            j++;
          }
          if (闭 === -1) throw new 编译错误(`${值} 块没有闭合（缺少 }）`, 起行, 起列);
          const 原文 = 源.slice(块起, 闭);
          while (i < 闭 + 1) 前进();
          记.push({ 类型: '原生块', 值: 值 === '脚本' ? 'js' : 值, 原文, 行: 起行, 列: 起列, 起: 起索引 });
          continue;
        }
      }

      // CSS 函数调用：标识符(...) 整体切为一个「函数」值
      // 支持 translateX(-50%)、rgb(0,0,0)、linear-gradient(...)、calc(...)、var(--x) 等
      if (!关键字表.has(值)) {
        let k = i;
        while (k < 源.length && /\s/.test(源[k])) k++;
        if (源[k] === '(') {
          let 深度 = 0, j = k, 闭 = -1;
          while (j < 源.length) {
            const ch = 源[j];
            if (ch === '"' || ch === "'" || ch === '`') {
              const q = ch; j++;
              while (j < 源.length && 源[j] !== q) { if (源[j] === '\\') j++; j++; }
              j++; continue;
            }
            if (ch === '(') 深度++;
            else if (ch === ')') { 深度--; if (深度 === 0) { 闭 = j; break; } }
            j++;
          }
          if (闭 === -1) throw new 编译错误(`函数「${值}」的括号没有闭合（缺少右括号 )）`, 起行, 起列);
          const 原文 = 源.slice(起索引, 闭 + 1);
          while (i < 闭 + 1) 前进();
          记下('函数', 原文, 起行, 起列);
          continue;
        }
      }

      记下(关键字表.has(值) ? '关键字' : '标识符', 值, 起行, 起列);
      continue;
    }

    // 兜底：HTML 裸文本里的中文标点（·、、。！？①② 等）或其他符号不直接报错，
    // 切成「文本」token；HTML 体靠源码切片原样还原，表达式里遇到会由解析器给出更明确的错误
    前进();
    记下('文本', c, 起行, 起列);
    continue;
  }

  记下('结束符', '文件结束', 行号, 列号);
  return 记;
}

/* =========================================================
 * 2. 语法分析
 * =======================================================*/

class 解析器 {
  constructor(记, 源码) { this.记 = 记; this.i = 0; this.源码 = 源码 || ''; }

  当前(n = 0) { return this.记[this.i + n]; }
  取() { return this.记[this.i++]; }

  要(类型, 说明) {
    const tk = this.当前();
    if (!tk || tk.类型 === '结束符') {
      throw new 编译错误(`代码意外结束，还缺少 ${说明}`, tk ? tk.行 : 0, tk ? tk.列 : 0);
    }
    if (tk.类型 !== 类型) {
      throw new 编译错误(`这里应该是 ${说明}，但看到的是「${tk.值}」`, tk.行, tk.列);
    }
    return this.取();
  }

  是关键字(值, n = 0) {
    const tk = this.当前(n);
    return !!tk && tk.类型 === '关键字' && tk.值 === 值;
  }

  吃掉分隔符() {
    while (this.当前() && (this.当前().类型 === '分号' || this.当前().类型 === '逗号')) this.取();
  }

  解析程序() {
    const 内容 = [];
    while (this.当前() && this.当前().类型 !== '结束符') 内容.push(this.解析语句());
    return { 类型: '程序', 内容 };
  }

  解析语句() {
    const tk = this.当前();
    if (!tk || tk.类型 === '结束符') throw new 编译错误('代码意外结束', 0, 0);
    if (tk.类型 === '左尖') return this.解析元素();
    if (tk.类型 === '原生块') {
      this.取();
      return { 类型: '原生块', 语言: tk.值, 原文: tk.原文, 行: tk.行 };
    }
    if (tk.类型 === '关键字') {
      if (tk.值 === '让') return this.解析变量();
      if (tk.值 === '如果') return this.解析条件();
      if (tk.值 === '重复') return this.解析循环();
      if (tk.值 === '样式') return this.解析样式();
      if (tk.值 === '服务') return this.解析服务();
    }
    throw new 编译错误(
      `不认识的语句开头「${tk.值}」，这里应该是 <标签>、让、如果、重复、样式、服务、css 或 js`,
      tk.行, tk.列
    );
  }

  // 解析 <标签 ...>：自动识别两种语法
  //  ① LNYE 块语法：<div> { 属性=值; 子元素 }
  //  ② 标准 HTML 语法：<div class="x" style="...">内容</div>（支持自闭合 <img/>）
  解析元素() {
    const 开 = this.取(); // <
    const 名tk = this.要('标识符', '标签名');
    const 名 = 名tk.值;
    const 后 = this.当前();

    // <名> 后面直接是 >：可能是块语法（> 后紧跟 {），也可能是无属性的标准 HTML 开标签
    if (后 && 后.类型 === '右尖') {
      this.取(); // 吃 >
      const 再后 = this.当前();
      if (再后 && 再后.类型 === '左花') {
        return this.解析块体(名, 开);
      }
      return this.解析HTML体(名, 开, []);
    }

    // <名 属性...>：标准 HTML 尖括号属性
    return this.解析HTML开标签(名, 开);
  }

  // ① LNYE 块语法的 { 属性=值; 子元素 } 主体（进入时已吃掉 <名> 和 >，下一个是 {）
  解析块体(名, 开) {
    this.要('左花', `{（<${名}> 的内容块，注意标签后面要跟大括号）`);

    const 属性 = [];
    const 子 = [];

    while (this.当前() && this.当前().类型 !== '右花') {
      const tk = this.当前();
      if (tk.类型 === '结束符') {
        throw new 编译错误(`<${名}> 的内容块没有闭合（缺少 }）`, tk.行, tk.列);
      }
      if (tk.类型 === '分号' || tk.类型 === '逗号') { this.取(); continue; }

      if (tk.类型 === '左尖' || tk.类型 === '关键字') {
        子.push(this.解析语句());
        continue;
      }

      if (tk.类型 === '标识符') {
        const 名tk = this.取();
        if (this.当前() && this.当前().类型 === '等号') {
          this.取();
          const 值 = this.解析表达式();
          属性.push({ 名: 名tk.值, 值, 行: 名tk.行 });
        } else {
          // 布尔属性裸写：disabled / checked / controls / selected ...
          属性.push({ 名: 名tk.值, 值: { 种类: '文本', 值: '是' }, 行: 名tk.行 });
        }
        this.吃掉分隔符();
        continue;
      }

      if (tk.类型 === '文本') { this.取(); continue; } // 属性之间的中文标点等，跳过
      throw new 编译错误(`这里应该是属性名或子标签，但看到的是「${tk.值}」`, tk.行, tk.列);
    }

    this.要('右花', '}');

    if (this.当前() && this.当前().类型 === '结束') {
      this.取();
      const 闭名 = this.要('标识符', '结束标签名');
      if (闭名.值 !== 名) {
        throw new 编译错误(`开始标签 <${名}> 和结束标签 </${闭名.值}> 对不上`, 闭名.行, 闭名.列);
      }
      this.要('右尖', '>');
    }

    return { 类型: '元素', 名, 属性, 子, 行: 开.行, 语法: '块' };
  }

  // ② 标准 HTML 开标签：<名 属性="值" 裸属性 ...> 或 <名 ... />
  解析HTML开标签(名, 开) {
    const 属性 = [];
    let 自闭合 = false;

    while (true) {
      const tk = this.当前();
      if (!tk || tk.类型 === '结束符') {
        throw new 编译错误(`<${名}> 标签没有闭合（缺少 >）`, 开.行, 开.列);
      }
      if (tk.类型 === '右尖') { this.取(); break; }
      if (tk.类型 === '自闭合') { this.取(); 自闭合 = true; continue; }
      if (tk.类型 === '分号' || tk.类型 === '逗号') { this.取(); continue; }

      if (tk.类型 === '标识符') {
        const 名tk = this.取();
        if (this.当前() && this.当前().类型 === '等号') {
          this.取();
          const 值 = this.解析表达式();
          属性.push({ 名: 名tk.值, 值, 行: 名tk.行 });
        } else {
          // 布尔属性裸写：disabled / checked / controls ...
          属性.push({ 名: 名tk.值, 值: { 种类: '文本', 值: '是' }, 行: 名tk.行 });
        }
        continue;
      }

      if (tk.类型 === '文本') { this.取(); continue; } // 无引号属性值里的杂项符号，跳过避免卡死
      throw new 编译错误(`<${名}> 标签里的属性写法不对，看到「${tk.值}」`, tk.行, tk.列);
    }

    if (自闭合 || 自闭合标签.has(名)) {
      return { 类型: '元素', 名, 属性, 子: [], 行: 开.行, 语法: 'html', 自闭合: true };
    }
    return this.解析HTML体(名, 开, 属性);
  }

  // 去掉 HTML 裸文本里的 LNYE 注释（//、#、/* */）和 HTML 注释（<!-- -->）
  清理HTML文本(片段) {
    let s = String(片段);
    s = s.replace(/<!--[\s\S]*?-->/g, '');
    s = s.replace(/\/\*[\s\S]*?\*\//g, '');
    s = s.replace(/(^|[ \t])\/\/[^\n]*/g, '$1');
    s = s.replace(/(^|[ \t])#[^\n]*/g, '$1');
    return s;
  }

  // ② 标准 HTML 元素体：> 之后到 </名> 之间，支持裸文本、子标签、LNYE 控制语句
  解析HTML体(名, 开, 属性) {
    const 子 = [];
    let 文本起 = this.当前() ? this.当前().起 : this.源码.length;

    const 收文本 = (结束起, 行) => {
      const 原 = this.源码.slice(文本起, 结束起);
      const 清 = this.清理HTML文本(原);
      if (清.trim()) 子.push({ 类型: '文本', 值: 清, 行: 行 || 开.行 });
    };

    while (true) {
      const tk = this.当前();
      if (!tk || tk.类型 === '结束符') {
        throw new 编译错误(`<${名}> 没有闭合（缺少 </${名}>）`, 开.行, 开.列);
      }

      // 闭合标签 </名>（词法把 </ 整体切成一个「结束」token）
      if (tk.类型 === '结束') {
        收文本(tk.起, tk.行);
        this.取(); // 吃 </
        const 闭名 = this.要('标识符', '结束标签名');
        if (闭名.值 !== 名) {
          throw new 编译错误(`开始标签 <${名}> 和结束标签 </${闭名.值}> 对不上`, 闭名.行, 闭名.列);
        }
        this.要('右尖', '>');
        break;
      }

      // 子元素（自动识别块 / HTML 语法）
      if (tk.类型 === '左尖') {
        收文本(tk.起, tk.行);
        子.push(this.解析元素());
        文本起 = this.当前() ? this.当前().起 : this.源码.length;
        continue;
      }

      // HTML 内容里也允许 LNYE 控制语句：让 / 如果 / 重复
      if (tk.类型 === '关键字' && ['让', '如果', '重复'].includes(tk.值)) {
        收文本(tk.起, tk.行);
        子.push(this.解析语句());
        文本起 = this.当前() ? this.当前().起 : this.源码.length;
        continue;
      }

      // 普通文本 token：先消费，遇到下一个 < 或关键字时再用源码切片统一收集（保留换行/缩进）
      this.取();
    }

    return { 类型: '元素', 名, 属性, 子, 行: 开.行, 语法: 'html' };
  }

  解析表达式() {
    let 左 = this.解析乘除();
    while (this.当前() && this.当前().类型 === '运算符' && (this.当前().值 === '+' || this.当前().值 === '-')) {
      const 符号 = this.取().值;
      const 右 = this.解析乘除();
      左 = { 种类: '运算', 左, 运算符: 符号, 右, 行: 左.行 };
    }
    return 左;
  }

  解析乘除() {
    let 左 = this.解析单项();
    while (this.当前() && this.当前().类型 === '运算符' && (this.当前().值 === '*' || this.当前().值 === '/')) {
      const 符号 = this.取().值;
      const 右 = this.解析单项();
      左 = { 种类: '运算', 左, 运算符: 符号, 右, 行: 左.行 };
    }
    return 左;
  }

  解析单项() {
    const tk = this.当前();
    if (!tk || tk.类型 === '结束符') throw new 编译错误('这里缺少一个值', 0, 0);
    // 一元正负号：-48px、-50%、-1、+3（注意：二元减号在 解析表达式/解析乘除 里处理）
    if (tk.类型 === '运算符' && (tk.值 === '-' || tk.值 === '+')) {
      const 符号 = this.取().值;
      const 项 = this.解析单项();
      return { 种类: '一元', 运算符: 符号, 项, 行: tk.行 };
    }
    if (tk.类型 === '字符串') { this.取(); return { 种类: '字符串', 值: tk.值, 行: tk.行 }; }
    if (tk.类型 === '数字') { this.取(); return { 种类: '数字', 值: tk.值, 单位: tk.单位, 行: tk.行 }; }
    if (tk.类型 === '函数') { this.取(); return { 种类: '文本', 值: tk.值, 行: tk.行 }; }
    if (tk.类型 === '文本') { this.取(); return { 种类: '文本', 值: tk.值, 行: tk.行 }; }
    if (tk.类型 === '标识符') { this.取(); return { 种类: '引用', 名: tk.值, 行: tk.行 }; }
    if (tk.类型 === '左花') { return { 种类: '块', 属性: this.解析属性块(), 行: tk.行 }; }
    if (tk.类型 === '左尖') { return { 种类: '元素值', 元素: this.解析元素(), 行: tk.行 }; }
    throw new 编译错误(`这里缺少一个值，但看到的是「${tk.值}」`, tk.行, tk.列);
  }

  解析属性块() {
    this.要('左花', '{（属性块的开始）');
    const 列表 = [];
    while (this.当前() && this.当前().类型 !== '右花') {
      if (this.当前().类型 === '分号' || this.当前().类型 === '逗号') { this.取(); continue; }
      if (this.当前().类型 === '结束符') {
        throw new 编译错误('属性块没有闭合（缺少 }）', this.当前().行, this.当前().列);
      }
      const 名 = this.要('标识符', '属性名');
      this.要('等号', '=（属性赋值）');
      const 值 = this.解析表达式();
      列表.push({ 名: 名.值, 值, 行: 名.行 });
      this.吃掉分隔符();
    }
    this.要('右花', '}（属性块的结束）');
    return 列表;
  }

  解析变量() {
    const 开 = this.取();
    const 名 = this.要('标识符', '变量名');
    this.要('等号', '=');
    const 值 = this.解析表达式();
    this.吃掉分隔符();
    return { 类型: '变量', 名: 名.值, 值, 行: 开.行 };
  }

  解析条件() {
    const 开 = this.取();
    const 左 = this.解析表达式();
    let 运算符 = '为真';
    let 右 = null;

    const tk = this.当前();
    if (tk && tk.类型 === '关键字' && ['等于', '是', '不等于', '不是', '大于', '小于'].includes(tk.值)) {
      运算符 = tk.值;
      this.取();
      右 = this.解析表达式();
    }

    this.要('左花', '{（条件成立后执行的代码）');
    const 真体 = [];
    while (this.当前() && this.当前().类型 !== '右花' && this.当前().类型 !== '结束符') 真体.push(this.解析语句());
    this.要('右花', '}');

    let 假体 = null;
    if (this.是关键字('否则')) {
      this.取();
      假体 = [];
      this.要('左花', '{');
      while (this.当前() && this.当前().类型 !== '右花' && this.当前().类型 !== '结束符') 假体.push(this.解析语句());
      this.要('右花', '}');
    }

    return { 类型: '条件', 左, 运算符, 右, 真体, 假体, 行: 开.行 };
  }

  解析循环() {
    const 开 = this.取();
    const 次数 = this.解析表达式();
    if (this.是关键字('次')) this.取();

    let 索引名 = null;
    if (this.当前() && this.当前().值 === '用') {
      this.取();
      const 名 = this.要('标识符', '索引变量名（比如 i）');
      索引名 = 名.值;
    }

    this.要('左花', '{（循环体）');
    const 体 = [];
    while (this.当前() && this.当前().类型 !== '右花' && this.当前().类型 !== '结束符') 体.push(this.解析语句());
    this.要('右花', '}');

    return { 类型: '循环', 次数, 索引名, 体, 行: 开.行 };
  }

  解析样式() {
    const 开 = this.取();
    const 名 = this.要('标识符', '样式名');
    const 属性 = this.解析属性块();
    return { 类型: '样式', 名: 名.值, 属性, 行: 开.行 };
  }

  解析服务() {
    const 开 = this.取();
    this.要('左花', '{（服务的配置块）');

    const 配置 = [];
    const 接口列表 = [];

    while (this.当前() && this.当前().类型 !== '右花') {
      const tk = this.当前();
      if (!tk || tk.类型 === '结束符') {
        throw new 编译错误('服务块没有闭合（缺少 }）', 开.行, 开.列);
      }
      if (tk.类型 === '分号' || tk.类型 === '逗号') { this.取(); continue; }
      if (tk.类型 === '关键字' && tk.值 === '接口') {
        接口列表.push(this.解析接口());
        continue;
      }
      if (tk.类型 === '标识符') {
        const 名 = this.取();
        this.要('等号', `=（服务配置「${名.值}」）`);
        const 值 = this.解析表达式();
        配置.push({ 名: 名.值, 值, 行: 名.行 });
        this.吃掉分隔符();
        continue;
      }
      throw new 编译错误(`服务块里只能写配置或 接口，但看到的是「${tk.值}」`, tk.行, tk.列);
    }

    this.要('右花', '}');
    return { 类型: '服务', 配置, 接口列表, 行: 开.行 };
  }

  解析接口() {
    const 开 = this.取();
    const 路径 = this.要('字符串', '接口路径（比如 "/api/hello"）');
    this.要('左花', '{（接口配置）');

    const 配置 = [];
    while (this.当前() && this.当前().类型 !== '右花') {
      const tk = this.当前();
      if (!tk || tk.类型 === '结束符') {
        throw new 编译错误('接口块没有闭合（缺少 }）', 开.行, 开.列);
      }
      if (tk.类型 === '分号' || tk.类型 === '逗号') { this.取(); continue; }
      const 名 = this.要('标识符', '接口配置名（方法 / 返回）');
      this.要('等号', '=（接口配置）');
      const 值 = this.解析表达式();
      配置.push({ 名: 名.值, 值, 行: 名.行 });
      this.吃掉分隔符();
    }

    this.要('右花', '}');
    return { 类型: '接口', 路径: 路径.值, 配置, 行: 开.行 };
  }
}

/* =========================================================
 * 3. 求值
 * =======================================================*/

const 转义 = (s) => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const js字符串 = (s) => JSON.stringify(String(s));

function 插值(文本, 作用域) {
  let 结果 = String(文本).replace(/\$\{([^}]+)\}/g, (_, 名) => {
    const 键 = 名.trim();
    if (键 in 作用域) return 值转文本(解析值(作用域[键], 作用域));
    return '${' + 名 + '}';
  });

  结果 = 结果.replace(/\$([一-龥A-Za-z_][一-龥A-Za-z0-9_]*)/g, (整体, 候选) => {
    for (let 长 = 候选.length; 长 > 0; 长--) {
      const 名 = 候选.slice(0, 长);
      if (名 in 作用域) {
        return 值转文本(解析值(作用域[名], 作用域)) + 候选.slice(长);
      }
    }
    return 整体;
  });

  return 结果;
}

function 解析值(节点, 作用域) {
  if (!节点) return null;
  if (节点.种类 === '引用') {
    if (节点.名 in 作用域) return 解析值(作用域[节点.名], 作用域);
    return { 种类: '文本', 值: 节点.名 };
  }
  if (节点.种类 === '字符串') return { 种类: '文本', 值: 插值(节点.值, 作用域) };
  if (节点.种类 === '数字') return { 种类: '数字', 值: 节点.值, 单位: 节点.单位 };
  if (节点.种类 === '一元') {
    const 项 = 解析值(节点.项, 作用域);
    if (节点.运算符 === '-') {
      if (项.种类 === '数字') return { 种类: '数字', 值: -项.值, 单位: 项.单位 || '' };
      return { 种类: '文本', 值: '-' + 值转文本(项) };
    }
    return 项; // 一元 + 号原样返回
  }
  if (节点.种类 === '运算') {
    const 左 = 解析值(节点.左, 作用域);
    const 右 = 解析值(节点.右, 作用域);
    const 左文 = 值转文本(左);
    const 右文 = 值转文本(右);
    const 左数 = parseFloat(左文);
    const 右数 = parseFloat(右文);

    if (节点.运算符 === '+') {
      if (!Number.isNaN(左数) && !Number.isNaN(右数)) {
        const 单位 = 左.单位 || 右.单位 || '';
        return { 种类: '数字', 值: 左数 + 右数, 单位 };
      }
      return { 种类: '文本', 值: 左文 + 右文 };
    }

    const a = Number.isNaN(左数) ? 0 : 左数;
    const b = Number.isNaN(右数) ? 0 : 右数;
    if (节点.运算符 === '-') return { 种类: '数字', 值: a - b, 单位: 左.单位 || '' };
    if (节点.运算符 === '*') return { 种类: '数字', 值: a * b, 单位: 左.单位 || '' };
    if (节点.运算符 === '/') return { 种类: '数字', 值: b === 0 ? 0 : a / b, 单位: 左.单位 || '' };
  }
  return 节点;
}

function 值转文本(值) {
  if (!值) return '';
  if (值.种类 === '数字') return `${值.值}${值.单位 || ''}`;
  if (值.种类 === '文本') return 值.值;
  return '';
}

function 比较(左值, 运算符, 右值) {
  const 左 = 值转文本(左值).trim();
  const 右 = 值转文本(右值).trim();
  const 左数 = parseFloat(左);
  const 右数 = parseFloat(右);
  const 都能转数字 = !Number.isNaN(左数) && !Number.isNaN(右数);

  switch (运算符) {
    case '等于': case '是': return 左 === 右;
    case '不等于': case '不是': return 左 !== 右;
    case '大于': return 都能转数字 ? 左数 > 右数 : 左 > 右;
    case '小于': return 都能转数字 ? 左数 < 右数 : 左 < 右;
    case '为真': return 左 !== '' && 左 !== '0' && 左 !== '假' && 左 !== 'false';
    default: return false;
  }
}

function 样式文本(属性名, 值) {
  if (!值) return '';
  if (值.种类 === '数字') {
    let 单位 = 值.单位 || '';
    if (单位 === 'fp' || 单位 === 'vp') 单位 = 'px';
    if (!单位 && 长度属性.has(属性名)) 单位 = 'px';
    return `${值.值}${单位}`;
  }
  let 文本 = 值转文本(值).trim();
  if (值翻译表[文本]) 文本 = 值翻译表[文本];
  return 文本;
}

// 从事件块的嵌套块里取字段，如 改文字 = { 目标 = "x"; 内容 = "y" }
function 取块字段(块节点, 字段名, 上下文) {
  if (!块节点 || 块节点.种类 !== '块') return '';
  const 项 = 块节点.属性.find((p) => p.名 === 字段名);
  if (!项) return '';
  return 值转文本(解析值(项.值, 上下文.作用域));
}

function 事件代码(值, 上下文) {
  if (!值 || 值.种类 !== '块') return '';
  const 语句 = [];

  for (const 项 of 值.属性) {
    const 名 = 项.名;
    const 实际 = 解析值(项.值, 上下文.作用域);
    const 文本 = 值转文本(实际);

    if (名 === '提示' || 名 === '弹窗' || 名 === '消息') {
      语句.push(`alert(${js字符串(文本)})`);
    } else if (名 === '打开' || 名 === '跳转') {
      语句.push(`window.location.href=${js字符串(文本)}`);
    } else if (名 === '请求') {
      语句.push(
        `fetch(${js字符串(文本)}).then(function(r){return r.text()}).then(function(t){alert(t)})` +
        `.catch(function(e){alert("请求失败：" + e.message)})`
      );
    } else if (名 === '切换显示' || 名 === '切换') {
      语句.push(`(function(){var e=document.querySelector('[data-id=${js字符串(文本)}]');if(e)e.style.display=(e.style.display==='none'?'':'none')})()`);
    } else if (名 === '显示') {
      语句.push(`(function(){var e=document.getElementById(${js字符串(文本)})||document.querySelector('[data-id=${js字符串(文本)}]');if(e)e.style.display=''})()`);
    } else if (名 === '隐藏') {
      语句.push(`(function(){var e=document.getElementById(${js字符串(文本)})||document.querySelector('[data-id=${js字符串(文本)}]');if(e)e.style.display='none'})()`);
    } else if (名 === '执行' || 名 === '调用' || 名 === '脚本') {
      语句.push(文本);
    } else if (名 === '改文字' || 名 === '设置文字') {
      const 目标 = 取块字段(项.值, '目标', 上下文);
      const 内容 = 取块字段(项.值, '内容', 上下文);
      语句.push(`(function(){var e=document.getElementById(${js字符串(目标)});if(e)e.textContent=${js字符串(内容)}})()`);
    } else if (名 === '改样式' || 名 === '设置样式') {
      const 目标 = 取块字段(项.值, '目标', 上下文);
      const 属性 = 取块字段(项.值, '属性', 上下文);
      const 值2 = 取块字段(项.值, '值', 上下文);
      语句.push(`(function(){var e=document.getElementById(${js字符串(目标)});if(e)e.style[${js字符串(属性)}]=${js字符串(值2)}})()`);
    } else if (名 === '存储' || 名 === '存') {
      const 键 = 取块字段(项.值, '键', 上下文);
      const 值2 = 取块字段(项.值, '值', 上下文);
      语句.push(`localStorage.setItem(${js字符串(键)},${js字符串(值2)})`);
    } else if (名 === '读取存储' || 名 === '读存储') {
      语句.push(`alert(localStorage.getItem(${js字符串(文本)}))`);
    } else if (名 === '复制') {
      语句.push(`(navigator.clipboard?navigator.clipboard.writeText(${js字符串(文本)}):Promise.resolve())`);
    } else if (名 === '刷新') {
      语句.push(`location.reload()`);
    } else if (名 === '后退') {
      语句.push(`history.back()`);
    } else if (名 === '前进') {
      语句.push(`history.forward()`);
    }
  }
  return 语句.join(';');
}

/* =========================================================
 * 4. 前端代码生成
 * =======================================================*/

function 生成语句列表(语句列表, 上下文) {
  return 语句列表.map((句) => 生成语句(句, 上下文)).filter(Boolean).join('\n');
}

function 生成语句(节点, 上下文) {
  if (节点.类型 === '文本') return 转义(插值(节点.值, 上下文.作用域));
  if (节点.类型 === '变量') {
    上下文.作用域[节点.名] = 节点.值;
    return '';
  }
  if (节点.类型 === '样式') {
    上下文.样式表[节点.名] = 节点.属性;
    return '';
  }
  if (节点.类型 === '原生块') return '';

  if (节点.类型 === '条件') {
    const 左 = 解析值(节点.左, 上下文.作用域);
    const 右 = 节点.右 ? 解析值(节点.右, 上下文.作用域) : null;
    if (比较(左, 节点.运算符, 右)) return 生成语句列表(节点.真体, 上下文);
    if (节点.假体) return 生成语句列表(节点.假体, 上下文);
    return '';
  }

  if (节点.类型 === '循环') {
    const 次数值 = 解析值(节点.次数, 上下文.作用域);
    const 次数 = Math.max(0, Math.floor(parseFloat(值转文本(次数值)) || 0));
    const 片段 = [];
    const 原值 = 节点.索引名 ? 上下文.作用域[节点.索引名] : undefined;
    const 原有 = 节点.索引名 && 节点.索引名 in 上下文.作用域;

    for (let k = 0; k < 次数; k++) {
      if (节点.索引名) 上下文.作用域[节点.索引名] = { 种类: '数字', 值: k + 1 };
      片段.push(生成语句列表(节点.体, 上下文));
    }

    if (节点.索引名) {
      if (原有) 上下文.作用域[节点.索引名] = 原值;
      else delete 上下文.作用域[节点.索引名];
    }
    return 片段.join('\n');
  }

  if (节点.类型 === '元素') return 生成元素(节点, 上下文);
  return '';
}

function 展开属性(属性列表, 上下文, 已用) {
  const 前面 = [];
  const 后面 = [];
  已用 = 已用 || new Set();

  for (const 属性 of 属性列表) {
    if (属性.名 === '用' || 属性.名 === '样式') {
      const 值 = 解析值(属性.值, 上下文.作用域);
      const 名 = 值转文本(值).trim();
      const 样式属性 = 上下文.样式表[名];
      if (!样式属性) {
        throw new 编译错误(`没有定义过样式「${名}」，先写 样式 ${名} { ... }`, 属性.行, 1);
      }
      if (已用.has(名)) continue;
      已用.add(名);
      前面.push(...展开属性(样式属性, 上下文, 已用));
      continue;
    }
    后面.push(属性);
  }
  return 前面.concat(后面);
}

function 生成元素(节点, 上下文) {
  let html标签 = 标签映射[节点.名];
  if (!html标签) {
    if (合法标签名.test(节点.名)) html标签 = 节点.名;
    else html标签 = 'div';
  }

  const 样式 = [];
  const 附加属性 = [];
  let 文本内容 = '';
  let 内联事件 = '';
  let 子内容 = '';
  let 原生style = '';

  const 属性列表 = 展开属性(节点.属性, 上下文);

  for (const 属性 of 属性列表) {
    const 名 = 属性.名;
    const 实际 = 解析值(属性.值, 上下文.作用域);
    const 文本值 = 值转文本(实际);

    // ---- LNYE 特殊语义属性 ----
    if (名 === '文字' || 名 === '内容') {
      文本内容 = 文本值;
      continue;
    }
    if (点击属性.has(名)) {
      内联事件 = 事件代码(实际, 上下文);
      continue;
    }
    if (名 === '地址' || 名 === '链接') {
      附加属性.push(`${html标签 === 'a' ? 'href' : 'src'}=${js字符串(文本值)}`);
      continue;
    }
    if (名 === '名称' || 名 === '标识') {
      附加属性.push(`data-id=${js字符串(文本值)}`);
      continue;
    }
    if (名 === '说明' || 名 === '提示文字') {
      附加属性.push(`title=${js字符串(文本值)}`);
      continue;
    }
    if (名 === '占位') {
      附加属性.push(`placeholder=${js字符串(文本值)}`);
      continue;
    }
    if (名 === '类名') {
      附加属性.push(`class=${js字符串(文本值)}`);
      continue;
    }
    if (名 === '类型') {
      附加属性.push(`type=${js字符串(文本值)}`);
      continue;
    }
    if (名 === '用' || 名 === '样式') continue;

    // ---- 原生 style 字符串合并 ----
    if (名 === 'style') {
      原生style = 文本值;
      continue;
    }

    // ---- 快捷居中 ----
    if (名 === '居中' || 名 === '弹性居中') {
      样式.push('display:flex;align-items:center;justify-content:center');
      continue;
    }
    if (名 === '弹性' || 名 === '布局') {
      const v = 文本值.trim();
      if (v === '居中' || v === '居中对齐') {
        样式.push('display:flex;align-items:center;justify-content:center');
        continue;
      }
      if (v === '横排' || v === '行') { 样式.push('display:flex;flex-direction:row'); continue; }
      if (v === '竖排' || v === '列') { 样式.push('display:flex;flex-direction:column'); continue; }
      样式.push('display:flex');
      continue;
    }

    // ---- 原生事件属性：onclick / oninput / onChange ... 全部直通 ----
    if (/^on[a-zA-Z]+$/.test(名)) {
      附加属性.push(`${名}=${js字符串(文本值)}`);
      continue;
    }

    // ---- 原生 HTML 属性（含 data-* / aria-*）----
    if (原生HTML属性.has(名) || /^data-/.test(名) || /^aria-/.test(名)) {
      if (布尔HTML属性.has(名)) {
        const 否 = ['false', '0', '否', '关', ''];
        if (!否.includes(文本值.trim().toLowerCase())) 附加属性.push(名);
      } else {
        if (文本值 === '') continue;
        附加属性.push(`${名}=${js字符串(文本值)}`);
      }
      continue;
    }

    // ---- 中文 CSS 映射 ----
    const css名 = 样式映射[名];
    if (css名) {
      let 最终值 = 样式文本(名, 实际);
      if (名 === '横排') 最终值 = 'flex';
      if (名 === '竖排') 最终值 = 'block';
      if (!最终值) continue;
      样式.push(`${css名}:${最终值}`);
      continue;
    }

    // ---- 英文小写属性：当 CSS 直通（完整 CSS，含所有带连字符属性）----
    if (/^[a-z][a-z0-9-]*$/.test(名)) {
      const css值 = 样式文本(名, 实际);
      if (!css值) continue;
      样式.push(`${名}:${css值}`);
      continue;
    }

    // ---- 其他英文标识（camelCase / SVG / XML，如 viewBox、xlink:href）：HTML 原样输出 ----
    if (/^[a-zA-Z][a-zA-Z0-9:_-]*$/.test(名)) {
      if (文本值 === '') continue;
      附加属性.push(`${名}=${js字符串(文本值)}`);
      continue;
    }

    // ---- 中文未知属性：明确报错，不再静默丢弃 ----
    throw new 编译错误(
      `不认识的属性「${名}」。中文属性可查 App 内「手册」，或直接写英文原生属性（如 text-align、name、onclick）`,
      属性.行, 1
    );
  }

  if (原生style) 样式.push(原生style.replace(/;?\s*$/, ''));

  子内容 = 生成语句列表(节点.子, 上下文);

  const 样式字符串 = 样式.length ? ` style="${样式.join(';')}"` : '';
  const 属性字符串 = 附加属性.length ? ' ' + 附加属性.join(' ') : '';
  const 事件字符串 = 内联事件 ? ` onclick="${内联事件.replace(/"/g, '&quot;')}"` : '';

  if (自闭合标签.has(html标签)) {
    return `<${html标签}${属性字符串}${样式字符串}${事件字符串}>`;
  }

  const 内部 = [文本内容 ? 转义(文本内容) : '', 子内容].filter(Boolean).join('\n');
  return `<${html标签}${属性字符串}${样式字符串}${事件字符串}>${内部}</${html标签}>`;
}

function 生成HTML文档(正文, 标题, 原生CSS, 原生JS) {
  const 额外样式 = (原生CSS || []).filter(Boolean).join('\n');
  const 额外脚本 = (原生JS || []).filter(Boolean).join('\n');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${转义(标题)}</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    min-height: 100vh;
    padding: 24px;
    background: #eef1f6;
    font-family: "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
    color: #1f2430;
    display: flex;
    justify-content: center;
    align-items: flex-start;
  }
  .lnye-root { width: 100%; max-width: 720px; }
  button {
    border: none;
    font: inherit;
    cursor: pointer;
    transition: transform .12s ease, filter .12s ease;
  }
  button:hover { filter: brightness(1.05); }
  button:active { transform: scale(.97); }
  img { max-width: 100%; display: block; }
  table { border-collapse: collapse; width: 100%; }
  td, th { padding: 8px 10px; border-bottom: 1px solid #eef0f4; text-align: left; }
</style>
${额外样式 ? `<style>\n${额外样式}\n</style>` : ''}
</head>
<body>
<div class="lnye-root">
${正文}
</div>
${额外脚本 ? `<script>\n${额外脚本}\n</script>` : ''}
</body>
</html>
`;
}

/* =========================================================
 * 5. 后端代码生成
 * =======================================================*/

function 生成服务代码(服务节点, 上下文) {
  let 端口 = 3000;
  let 静态文件 = '';
  let 服务名 = 'LNYE 服务';

  for (const 项 of 服务节点.配置) {
    const 实际 = 解析值(项.值, 上下文.作用域);
    if (项.名 === '端口') 端口 = parseInt(值转文本(实际), 10) || 3000;
    else if (项.名 === '静态') 静态文件 = 值转文本(实际);
    else if (项.名 === '名称') 服务名 = 值转文本(实际);
  }

  const 路由条目 = [];

  for (const 接口 of 服务节点.接口列表) {
    let 方法 = 'GET';
    let 返回体 = null;
    let 类型 = 'text';

    for (const 项 of 接口.配置) {
      const 实际 = 解析值(项.值, 上下文.作用域);
      if (项.名 === '方法') 方法 = 值转文本(实际).toUpperCase();
      else if (项.名 === '返回') {
        返回体 = 实际;
        if (实际 && 实际.种类 === '块') 类型 = 'json';
        else if (实际 && 实际.种类 === '数字') 类型 = 'json';
      }
    }

    let 内容;
    if (返回体 && 返回体.种类 === '块') {
      const 对象 = {};
      for (const 项 of 返回体.属性) {
        对象[项.名] = 值转文本(解析值(项.值, 上下文.作用域));
      }
      内容 = 对象;
    } else {
      内容 = 值转文本(返回体);
    }

    路由条目.push({
      键: `${方法} ${接口.路径}`,
      类型,
      内容,
    });
  }

  const 路由JSON = JSON.stringify(
    路由条目.reduce((acc, r) => { acc[r.键] = { 类型: r.类型, 内容: r.内容 }; return acc; }, {}),
    null,
    2
  );

  return `/**
 * ${服务名} · 由 LNYE 编译器自动生成
 * 启动：node 服务.js
 * 改代码请改 服务.lnye，不要直接改这个文件
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const 端口 = ${端口};
const 静态文件 = ${JSON.stringify(静态文件)};

const 路由表 = ${路由JSON};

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
  console.log('  ✅ ${服务名} 已启动');
  console.log('  地址：http://localhost:' + 端口);
  console.log('  接口：');
  Object.keys(路由表).forEach((k) => console.log('    ' + k));
  console.log('');
});
`;
}

/* =========================================================
 * 6. 编译入口
 * =======================================================*/

function 统计节点(节点) {
  if (!节点) return 0;
  let 数 = 1;
  if (节点.内容) 节点.内容.forEach((n) => (数 += 统计节点(n)));
  if (节点.子) 节点.子.forEach((n) => (数 += 统计节点(n)));
  if (节点.真体) 节点.真体.forEach((n) => (数 += 统计节点(n)));
  if (节点.假体) 节点.假体.forEach((n) => (数 += 统计节点(n)));
  if (节点.体) 节点.体.forEach((n) => (数 += 统计节点(n)));
  if (节点.接口列表) 节点.接口列表.forEach((n) => (数 += 统计节点(n)));
  return 数;
}

function 编译(源码, 选项 = {}) {
  const 开始 = Date.now();
  const 记 = 词法分析(源码);
  const 语法树 = new 解析器(记, 源码).解析程序();

  const 上下文 = { 作用域: Object.create(null), 样式表: Object.create(null) };

  const 服务节点 = 语法树.内容.find((n) => n.类型 === '服务');

  if (服务节点) {
    for (const 节点 of 语法树.内容) {
      if (节点.类型 === '变量') 上下文.作用域[节点.名] = 节点.值;
    }
    const 代码 = 生成服务代码(服务节点, 上下文);
    return {
      类型: '后端',
      代码,
      token数: 记.length - 1,
      node数: 统计节点(语法树),
      耗时: Date.now() - 开始,
    };
  }

  const 原生CSS = [];
  const 原生JS = [];
  for (const 节点 of 语法树.内容) {
    if (节点.类型 === '原生块') {
      if (节点.语言 === 'css') 原生CSS.push(节点.原文);
      else 原生JS.push(节点.原文);
    }
  }

  const 正文 = 生成语句列表(语法树.内容, 上下文);
  const 页面标题 = 选项.标题 || 'LNYE 页面';

  return {
    类型: '前端',
    html: 生成HTML文档(正文, 页面标题, 原生CSS, 原生JS),
    token数: 记.length - 1,
    node数: 统计节点(语法树),
    耗时: Date.now() - 开始,
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { 编译, 词法分析, 解析器, 编译错误 };
}
if (typeof window !== 'undefined') {
  window.LNYE = { 编译, 词法分析, 解析器, 编译错误, 样式映射, 值翻译表, 标签映射, 自闭合标签, 原生HTML属性, 布尔HTML属性, 长度属性 };
}