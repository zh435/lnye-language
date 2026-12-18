/* ============================================================
 * LNYE · 玲语言编译器核心 v1.0.15（鸿蒙专用）
 *   唯一编译目标：鸿蒙 ArkTS / ArkUI（.ets）+ 完整 DevEco 工程
 *   一份 .lnye 中文界面源码 → 词法 / 语法分析 → 语法树 →
 *     · 生成 ArkTS + ArkUI 声明式页面（@Entry @Component struct）
 *     · 组装可直接用 DevEco Studio 打开的工程（19 个文件）
 *     · 附带一份「近似预览」用于编辑器内 iframe 渲染（不是编译产物）
 *   中文属性 → ArkUI 修饰符（.width/.backgroundColor/.fontSize...）
 *   点击里的 改文字/显示/隐藏/切换显示/改样式 → @State 状态变量
 *   不认识的中文属性直接报错（带行列），不再静默丢弃
 *
 *   Node：  const { 编译鸿蒙 } = require('./核心.js')
 *   浏览器：window.LNYE.编译鸿蒙(源码, { 应用名 })
 * ============================================================ */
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
  段落: 'p', 文字: 'span', 空心文字: 'span', 描边文字: 'span', 标题1: 'h1', 标题2: 'h2', 标题3: 'h3',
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
  列组: 'colgroup', 表格列: 'col',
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
  背景模糊半径: 'backdrop-filter', 模糊半径: 'backdrop-filter',
  背景模糊样式: 'background-blur-style', 模糊样式: 'background-blur-style',
  沉浸光感: 'background-effect',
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
      // 自闭合收尾：遇到外层标签结束 </、父级右花或右尖，说明本标签无子元素，跳出循环
      if (tk.类型 === '结束' || tk.类型 === '右花' || tk.类型 === '右尖') break;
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

    // 块体正常结束：吃掉 </名> 结束标签；若下一个 token 是父级花括号、右尖、
    // 其他标签的结束标签或文件结束，说明本标签是自闭合（无子元素），不再强制配对
    const 后 = this.当前();
    const 自闭合收尾 = !后 || 后.类型 === '结束符' || 后.类型 === '右花' || 后.类型 === '右尖';
    if (!自闭合收尾 && this.当前() && this.当前().类型 === '结束') {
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
    // 独立布尔字面量：是/否/真/假/开/关 作为属性值（如 选中=是）时按文本解析；
    // 其中「是」同时是条件比较运算符，只在条件表达式里由 解析条件 消费，这里遇到独立出现即当字面量
    if (tk.类型 === '关键字' && ['是', '否', '真', '假', '开', '关'].includes(tk.值)) { this.取(); return { 种类: '文本', 值: tk.值, 行: tk.行 }; }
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

function 预览事件代码(值, 上下文) {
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
 * 4. 预览近似渲染（仅内部给鸿蒙预览用，不是编译目标）
 * =======================================================*/

function 生成预览语句列表(语句列表, 上下文) {
  return 语句列表.map((句) => 生成预览语句(句, 上下文)).filter(Boolean).join('\n');
}

function 生成预览语句(节点, 上下文) {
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
    if (比较(左, 节点.运算符, 右)) return 生成预览语句列表(节点.真体, 上下文);
    if (节点.假体) return 生成预览语句列表(节点.假体, 上下文);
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
      片段.push(生成预览语句列表(节点.体, 上下文));
    }

    if (节点.索引名) {
      if (原有) 上下文.作用域[节点.索引名] = 原值;
      else delete 上下文.作用域[节点.索引名];
    }
    return 片段.join('\n');
  }

  if (节点.类型 === '元素') return 生成预览元素(节点, 上下文);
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

function 生成预览元素(节点, 上下文) {
  let html标签 = 标签映射[节点.名];
  if (!html标签) {
    if (合法标签名.test(节点.名)) html标签 = 节点.名;
    else html标签 = 'div';
  }

  const 样式 = [];
  // 行/列 是布局容器：默认 flex，否则 间隔 / 对齐 在 HTML 里等于没写
  if (节点.名 === '行' || 节点.名 === '横向') { 样式.push('display:flex', 'flex-direction:row'); }
  if (节点.名 === '列' || 节点.名 === '纵向') { 样式.push('display:flex', 'flex-direction:column'); }
  const 附加属性 = [];
  let 文本内容 = '';
  let 内联事件 = '';
  let 子内容 = '';
  let 原生style = '';

  const 属性列表 = 展开属性(节点.属性, 上下文);
  const 横排容器 = 是否横排容器(节点.名, 属性列表, 上下文);

  // 先看有没有绝对定位：没有的话，上/下/左/右按外边距算（否则 position:static 下等于白写）
  let 绝对定位 = false;
  for (const 探测 of 属性列表) {
    if (['位置', '定位', '定位方式', 'position'].indexOf(探测.名) < 0) continue;
    const v = 值转文本(解析值(探测.值, 上下文.作用域)).trim();
    if (['absolute', 'fixed', '绝对', '固定'].indexOf(v) >= 0) 绝对定位 = true;
  }
  const 边到距 = { 上: 'margin-top', 下: 'margin-bottom', 左: 'margin-left', 右: 'margin-right',
    top: 'margin-top', bottom: 'margin-bottom', left: 'margin-left', right: 'margin-right' };

  for (const 属性 of 属性列表) {
    const 名 = 属性.名;
    const 实际 = 解析值(属性.值, 上下文.作用域);
    const 文本值 = 值转文本(实际);

    // 上/下/左/右（非绝对定位）→ 外边距
    if (!绝对定位 && 边到距[名]) {
      const 距值 = 样式文本(名, 实际);
      if (距值) 样式.push(边到距[名] + ':' + 距值);
      continue;
    }

    // ---- LNYE 特殊语义属性 ----
    if (名 === '文字' || 名 === '内容') {
      文本内容 = 文本值;
      continue;
    }
    if (点击属性.has(名)) {
      内联事件 = 预览事件代码(实际, 上下文);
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
    // 复选框/单选框选中态：ArkUI 生成层处理，预览层不认识，跳过避免误抛「不认识的属性」
    if (名 === '选中' || 名 === '已选中') {
      continue;
    }
    if (名 === '用' || 名 === '样式') continue;

    // ---- 原生 style 字符串合并 ----
    if (名 === 'style') {
      原生style = 文本值;
      continue;
    }

    // ---- 快捷居中（支持 居中=左上/左/右上/下 等方位，按视觉方位落到主轴/交叉轴）----
    if (名 === '居中' || 名 === '弹性居中') {
      const 方 = 居中方位(文本值);
      const 主轴 = 横排容器 ? 方.水平 : 方.垂直;
      const 交叉 = 横排容器 ? 方.垂直 : 方.水平;
      样式.push('display:flex;justify-content:' + 主轴 + ';align-items:' + 交叉);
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

    // ---- 空心/描边文字：先跳过，循环结束后统一用 -webkit-text-stroke 输出 ----
    if (名 === '描边宽度' || 名 === '空心宽度' || 名 === 'stroke-width'
      || 名 === '描边颜色' || 名 === '描边色' || 名 === 'stroke-color'
      || 名 === '描边' || 名 === '空心' || 名 === '文字描边') {
      continue;
    }

    // ---- 液态玻璃：预览用 backdrop-filter 近似（Chromium 内核支持，带 -webkit 前缀兜底） ----
    if (名 === '背景模糊半径' || 名 === '模糊半径' || 名 === 'backdrop-filter') {
      const 数 = parseFloat(样式文本(名, 实际));
      if (!isNaN(数) && 数 > 0) {
        样式.push('backdrop-filter:blur(' + 数 + 'px)', '-webkit-backdrop-filter:blur(' + 数 + 'px)');
      }
      continue;
    }
    if (名 === '背景模糊样式' || 名 === '模糊样式' || 名 === 'background-blur-style') {
      const v = 文本值.trim().toLowerCase();
      const 档 = /厚|粗|ultra/.test(v) ? 24 : (/薄|细|thin/.test(v) ? 10 : 16);
      样式.push('backdrop-filter:blur(' + 档 + 'px) saturate(1.6)', '-webkit-backdrop-filter:blur(' + 档 + 'px) saturate(1.6)');
      continue;
    }
    if (名 === '沉浸光感' || 名 === 'background-effect') {
      样式.push('backdrop-filter:blur(20px) saturate(1.8) brightness(1.08)', '-webkit-backdrop-filter:blur(20px) saturate(1.8) brightness(1.08)');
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

  // 空心/描边文字：预览用 -webkit-text-stroke 还原；没给填充色时文字透明（真空心，透出背景）
  const 描边 = 读取描边(属性列表, 上下文.作用域);
  if (描边.有) {
    样式.push('-webkit-text-stroke:' + 描边.宽 + 'px ' + (描边.色 || '#FFFFFF'));
    样式.push('paint-order:stroke fill');
    const 有填充色 = 属性列表.some(function (p) { return ['颜色', '文字颜色', 'color'].indexOf(p.名) >= 0; })
      || /(^|;)\s*color\s*:/i.test(原生style);
    if (!有填充色) 样式.push('color:transparent');
  }

  // 超长截图保护：<img> 没写高度时，预览里最多占 60vh，避免一张长图把页面拉到几万像素导致卡顿
  if (html标签 === 'img') {
    const 有高 = 属性列表.some(function (x) { return ['高', '高度', 'height'].indexOf(x.名) >= 0; })
      || /(^|;)\s*height\s*:/i.test(原生style);
    if (!有高) 样式.push('max-height:60vh', 'object-fit:contain');
  }

  // 背景图在预览里按 cover 铺满（与 ArkUI 的 ImageSize.Cover 对齐），否则 dataURI/网络图按原始尺寸显示会错位
  if (样式.some(function (x) { return /^background-image\s*:/i.test(x); })) {
    if (!样式.some(function (x) { return /^background-size\s*:/i.test(x); })) 样式.push('background-size:cover');
    if (!样式.some(function (x) { return /^background-position\s*:/i.test(x); })) 样式.push('background-position:center');
  }

  子内容 = 生成预览语句列表(节点.子, 上下文);

  // style 属性用双引号包裹，值里的双引号（如 url("data:...")）必须转义，否则属性被提前截断、背景图直接失效
  const 样式安全 = 样式.join(';').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const 样式字符串 = 样式.length ? ` style="${样式安全}"` : '';
  const 属性字符串 = 附加属性.length ? ' ' + 附加属性.join(' ') : '';
  const 事件字符串 = 内联事件 ? ` onclick="${内联事件.replace(/"/g, '&quot;')}"` : '';

  if (自闭合标签.has(html标签)) {
    return `<${html标签}${属性字符串}${样式字符串}${事件字符串}>`;
  }

  const 内部 = [文本内容 ? 转义(文本内容) : '', 子内容].filter(Boolean).join('\n');
  return `<${html标签}${属性字符串}${样式字符串}${事件字符串}>${内部}</${html标签}>`;
}

function 生成预览文档(正文, 标题, 原生CSS, 原生JS) {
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
 * 6. 统计节点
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

/* =========================================================
 * 7. 唯一编译目标：鸿蒙（ArkTS / ArkUI）
 *    LNYE 界面代码 → 鸿蒙原生声明式代码（.ets）+ 完整 DevEco 工程
 * =======================================================*/

// LNYE 标签 → ArkUI 组件
const 鸿蒙组件表 = {
  // 布局
  页面: 'Column', 容器: 'Column', 分区: 'Column', 卡片: 'Column', 列: 'Column', 区块: 'Column',
  侧边栏: 'Column', 文章: 'Column', 细节: 'Column', 对话框: 'Column', 表单: 'Column',
  主区域: 'Column', 定义列表: 'Column', 表格: 'Column', 表头行: 'Column', 表体: 'Column', 表脚: 'Column',
  行: 'Row', 头部: 'Row', 页脚: 'Row', 导航: 'Row', 表格行: 'Row',
  // 文本
  文字: 'Text', 空心文字: 'Text', 描边文字: 'Text', 段落: 'Text', 标题: 'Text', 标题1: 'Text', 标题2: 'Text', 标题3: 'Text',
  标题4: 'Text', 标题5: 'Text', 标题6: 'Text', 摘要: 'Text', 加粗: 'Text', 粗体: 'Text',
  斜体: 'Text', 强调: 'Text', 下划线: 'Text', 删除线: 'Text', 删除: 'Text', 插入: 'Text',
  小字: 'Text', 标记: 'Text', 引用: 'Text', 行内引用: 'Text', 代码: 'Text', 预格式: 'Text',
  上标: 'Text', 下标: 'Text', 时间: 'Text', 缩写: 'Text', 键盘: 'Text', 样本: 'Text',
  变量: 'Text', 定义: 'Text', 图注: 'Text', 标签: 'Text', 输出: 'Text', 术语: 'Text', 描述: 'Text',
  单元格: 'Text', 表头格: 'Text', 表格标题: 'Text', 选项: 'Text', 选项组: 'Text', 下拉框: 'Text',
  // 交互
  链接: 'Text', 按钮: 'Button', 输入框: 'TextInput', 文本域: 'TextArea',
  复选框: 'Checkbox', 单选框: 'Radio', 滑块: 'Slider', 日期: 'TextInput',
  颜色选择: 'TextInput', 文件选择: 'Text', 进度条: 'Progress', 计量器: 'Progress', 数据列表: 'Text',
  // 媒体
  图片: 'Image', 视频: 'Video', 音频: 'Text',
  // 列表
  列表: 'List', 有序列表: 'List', 项: 'ListItem',
  // 其他
  分割线: 'Divider', 换行: 'Blank',
  // 原生标签
  div: 'Column', section: 'Column', article: 'Column', main: 'Column', aside: 'Column',
  form: 'Column', header: 'Row', footer: 'Row', nav: 'Row', p: 'Text', span: 'Text',
  h1: 'Text', h2: 'Text', h3: 'Text', h4: 'Text', h5: 'Text', h6: 'Text',
  a: 'Text', button: 'Button', img: 'Image', input: 'TextInput', textarea: 'TextArea',
  ul: 'List', ol: 'List', li: 'ListItem', table: 'Column', tr: 'Row', td: 'Text', th: 'Text',
  hr: 'Divider', br: 'Blank', video: 'Video', strong: 'Text', em: 'Text', b: 'Text',
  i: 'Text', u: 'Text', small: 'Text', code: 'Text', pre: 'Text', blockquote: 'Text',
  label: 'Text', select: 'Text', option: 'Text', thead: 'Column', tbody: 'Column', tfoot: 'Column',
};

// 能挂字体类属性的组件
const 鸿蒙文本组件 = new Set(['Text', 'Button', 'TextInput', 'TextArea']);

// 常用 CSS 颜色名 → 十六进制（ArkUI 的字符串颜色以 # 开头最稳）
const 鸿蒙颜色名 = {
  black: '#000000', white: '#FFFFFF', red: '#FF0000', green: '#008000', blue: '#0000FF',
  yellow: '#FFFF00', orange: '#FFA500', purple: '#800080', pink: '#FFC0CB', gray: '#808080',
  grey: '#808080', silver: '#C0C0C0', maroon: '#800000', olive: '#808000', lime: '#00FF00',
  aqua: '#00FFFF', cyan: '#00FFFF', teal: '#008080', navy: '#000080', fuchsia: '#FF00FF',
  magenta: '#FF00FF', brown: '#A52A2A', gold: '#FFD700', beige: '#F5F5DC', ivory: '#FFFFF0',
  khaki: '#F0E68C', coral: '#FF7F50', salmon: '#FA8072', tomato: '#FF6347', crimson: '#DC143C',
  indigo: '#4B0082', violet: '#EE82EE', plum: '#DDA0DD', orchid: '#DA70D6', tan: '#D2B48C',
  lavender: '#E6E6FA', skyblue: '#87CEEB', palegreen: '#98FB98', lightgray: '#D3D3D3',
  lightgrey: '#D3D3D3', darkgray: '#A9A9A9', darkgrey: '#A9A9A9', whitesmoke: '#F5F5F5',
  gainsboro: '#DCDCDC', snow: '#FFFAFA', seashell: '#FFF5EE', mintcream: '#F5FFFA',
  aliceblue: '#F0F8FF', ghostwhite: '#F8F8FF', honeydew: '#F0FFF0', azure: '#F0FFFF',
};

// 鸿蒙工程用的应用图标（PNG8，192×192，内置以便生成可编译工程）
const 鸿蒙图标BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAMAAABlApw1AAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAAIVBMVEUva/+Or/96oP9Def/+/v/Y4//I2P+jvf9Wh/+vxv9slv9/9XMhAAAAB3RJTUUH6gwPECElPSUNxwAAA2hJREFUeNrtm+uW2yAMhAMYMH7/B954c0NcAmT3IJEz34+09ZJWwyAhbPdyAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/qCv6/FCGO5TP4t9eLKnARgIcdzAfoKP4N8sdzQfEBqyowG8Uzx3QIGZL2blDGiNkAlgXkdpaJCvkaA+RLcCWxjAuorYARcb78iA+BYMOHJVBfGkwJsDEC4hkc1hDQByzpd9VH4cwUQAZfCQJfUgV8JpakgAuvWB5+tIBB3Yy4b91h6QBTyIPCCDxq8I1lkTW4Rd3fsQL5HblRN9Hktl+nAJoWWUrRXeiUPL1TFug58+VJAXvBNBAo5rpyutNmoD6RBsrx4O6ABo/LTf7JkZBVUBSqpLOLemPGE8HNQFJB5ptucnPmXa0uoDkCFZoetJDmu7+J2cISE4wxTXuto5BPAKOnvjzc5plOeEUBKSdRi1DTXbS5DAhE2CKB+Be5puQCfhT/AzlNBOgP46exYBCDtB+v2FIKPXbzALi24jWuPcCfHziYdmPcwFRFbrurw0HfNwWsZyQCwKeQZ/9QUOAik6dE4to40xpoxXRdOBVeCdmsH8fVXCvCW3kwC1tw2QDWg6EfSuf4MsO3P/Cmf1oy4GLe/U1xpjfj/PX6Pf3Pz9G7XZqG9Fy4CL9+UtTgHSWF9DMAeks78DyAg7/IG49w+Mi013/z4gExDvRrkbhuq9SEdC+A5/CtXV8k4D48vjBUoCAvznAlfnftIRiAcsvoeUFLL+EIIBbACXqmOgro3Z1Ad/kAFP8/+eAIAG7Cslt2h4HZLTTZ+yF+fQdDgjIgeBq87lIFapXdcEO7BUBtDkW6YA5VKjfue0UwOWA9q794KJHAI8DWwf0JSZhDvQ8Cab3tqpJzOOAGxYgzAHfDN8GXfuGBAHvj4vW66wrSBzYzf3RzMEjYK8G71Q5DOpA+fsze6HyqlH1OUwcKCbRxPizMuT88X7+EgEHtwByT73nXbc0iQuFeOr/TtTPWtO5cNMyWqhjU19U2c90HbmXmQoopPHc88xoycs2MstqwDjZRpa+NCr9qVrmgFpq/gsC4iRwXO/sDpD3Qu5KCEFp6W9V3Kh2o6vgVxfwTQ5IL5hlvsmBNQXo8ET8ngUAAAAAAAAAAAAAAAAAAAAAAEA2P6GMRX2+srbhAAAAJXRFWHRkYXRlOmNyZWF0ZQAyMDI2LTEyLTE1VDE2OjMzOjM2KzAwOjAwMCHG4AAAACV0RVh0ZGF0ZTptb2RpZnkAMjAyNi0xMi0xNVQxNjozMzozNiswMDowMEF8flwAAAAASUVORK5CYII=';

// 本地图片资源的占位图（64×64 浅灰，先生成占位保证工程能编译，用户按导入说明替换成原图）
const 鸿蒙占位PNG = 'iVBORw0KGgoAAAANSUhEUgAAAEAAAABAAQMAAACQp+OdAAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAABlBMVEXc4+////8hTa/oAAAAAWJLR0QB/wIt3gAAAAd0SU1FB+oMDxEHBypZpTAAAAAPSURBVCjPY2AYBaOAfAAAAkAAAYzFq3cAAAAldEVYdGRhdGU6Y3JlYXRlADIwMjYtMTItMTVUMTc6MDc6MDcrMDA6MDBVRtVJAAAAJXRFWHRkYXRlOm1vZGlmeQAyMDI2LTEyLTE1VDE3OjA3OjA3KzAwOjAwJBtt9QAAAABJRU5ErkJggg==';

/* ---------- 7.1 鸿蒙小工具 ---------- */

// 安全标识符（@State 变量名 / 组件名用）
function 鸿蒙标识(名) {
  let s = String(名 == null ? '' : 名).trim().replace(/[^\u4e00-\u9fa5A-Za-z0-9_]/g, '_');
  s = s.replace(/_+/g, '_').replace(/^_|_$/g, '');
  if (!s) s = '项';
  if (/^[0-9]/.test(s)) s = 'n' + s;
  return s;
}

// 本地图片 → 鸿蒙资源名（resources/base/media 下的小写文件名）
function 鸿蒙资源名(路径, 信息) {
  const 原 = String(路径 || '').trim();
  if (信息.资源表[原]) return 信息.资源表[原];
  const 末段 = 原.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
  let 名 = 末段.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  if (!名) 名 = 'img';
  if (/^[0-9]/.test(名)) 名 = 'img_' + 名;
  let 唯一 = 名;
  let 序 = 2;
  while (Object.keys(信息.资源表).some(function (k) { return 信息.资源表[k] === 唯一; })) {
    唯一 = 名 + '_' + 序;
    序++;
  }
  信息.资源表[原] = 唯一;
  const extM = /\.([a-z0-9]{2,4})$/i.exec(原);
  const 扩展名 = extM ? extM[1].toLowerCase() : 'png';
  信息.媒体.push({ 原路径: 原, 资源名: 唯一, 扩展名: 扩展名 });
  return 唯一;
}

// CSS 长度 → ArkUI 长度（数字按 vp，百分比保引号）
function 鸿蒙长度(值) {
  if (值 == null) return null;
  const t = String(值).trim();
  if (!t || t === 'auto' || t === 'none' || t === 'initial' || t === 'inherit') return null;
  const m = t.match(/^(-?\d+(?:\.\d+)?)(px|vp|fp|lpx)?$/);
  if (m) return String(Number(m[1]));
  if (/^-?\d+(?:\.\d+)?%$/.test(t)) return "'" + t + "'";
  // 无法解析为数字 / 百分比 / 已知长度关键字的非法值（如 "abc"、"xyz"）：返回 null 丢弃，
  // 避免把裸字符串直通成 .width('abc') 这类 ArkTS 非法参数
  return null;
}

// CSS 颜色 → ArkUI 可用的颜色字符串
function 鸿蒙颜色(值) {
  if (值 == null) return null;
  let t = String(值).trim();
  if (!t) return null;
  if (t === 'transparent') return 'Color.Transparent';
  if (/^#[0-9a-fA-F]{3,8}$/.test(t)) return "'" + t + "'";
  if (/^rgba?\(/i.test(t)) return "'" + t.replace(/'/g, '') + "'";
  const 小写 = t.toLowerCase();
  if (鸿蒙颜色名[小写]) return "'" + 鸿蒙颜色名[小写] + "'";
  // 不在已知色名表内的纯字母串（如 "xyz"）：返回 null 丢弃，避免直通成 ArkTS 无法识别的颜色参数
  return null;
}

function 鸿蒙字重(值) {
  const t = String(值).trim().toLowerCase();
  if (t === 'bold' || t === '700' || t === '800' || t === '900' || t === '加粗' || t === '粗体' || t === 'bolder') return 'FontWeight.Bold';
  if (t === '500' || t === 'medium') return 'FontWeight.Medium';
  if (t === '600') return 'FontWeight.Medium';
  if (t === '300' || t === 'lighter') return 'FontWeight.Lighter';
  return 'FontWeight.Normal';
}

function 鸿蒙文本对齐(值) {
  const t = String(值).trim().toLowerCase();
  if (t === 'center' || t === '居中' || t === '中间') return 'TextAlign.Center';
  if (t === 'right' || t === 'end' || t === '右' || t === '右对齐') return 'TextAlign.End';
  if (t === 'justify' || t === '两端对齐') return 'TextAlign.Justify';
  return 'TextAlign.Start';
}

// 「居中=左上/左/右上/下…」按屏幕视觉方位解析：左/右管水平，上/下管垂直
function 居中方位(值) {
  const t = String(值 || '').trim().toLowerCase();
  if (!t || t === '居中' || t === '中间' || t === 'center' || t === '居中对齐') {
    return { 水平: 'center', 垂直: 'center' };
  }
  let 水平 = 'center', 垂直 = 'center';
  if (t.indexOf('左') >= 0) 水平 = 'start';
  else if (t.indexOf('右') >= 0) 水平 = 'end';
  if (t.indexOf('上') >= 0 || t.indexOf('顶') >= 0) 垂直 = 'start';
  else if (t.indexOf('下') >= 0 || t.indexOf('底') >= 0) 垂直 = 'end';
  return { 水平: 水平, 垂直: 垂直 };
}

// 容器是否横排（Row）：节点名是「行/横向」，或显式写了横排方向
function 是否横排容器(节点名, 属性列表, 上下文) {
  if (节点名 === '行' || 节点名 === '横向') return true;
  for (const p of (属性列表 || [])) {
    let v = '';
    try { v = 值转文本(解析值(p.值, 上下文 && 上下文.作用域)); } catch (e) { v = String(p.值 == null ? '' : p.值); }
    if (p.名 === '弹性方向' || p.名 === 'flex-direction') { if (/row/i.test(v)) return true; }
    if (p.名 === '弹性' || p.名 === '布局' || p.名 === '排列' || p.名 === '显示' || p.名 === '方向') {
      if (/横排|^行$|row/i.test(v)) return true;
    }
  }
  return false;
}

// 读取「文字描边 / 空心字」属性：描边宽度 + 描边颜色（预览 CSS 与 ArkTS Canvas 共用）
function 读取描边(属性列表, 作用域) {
  let 宽 = 0, 色 = '';
  for (const p of (属性列表 || [])) {
    const 名 = p.名;
    let v = '';
    try { v = 值转文本(解析值(p.值, 作用域)); } catch (e) { v = String(p.值 == null ? '' : p.值); }
    v = String(v == null ? '' : v).trim();
    if (名 === '描边宽度' || 名 === '空心宽度' || 名 === 'stroke-width') {
      const n = parseFloat(v); if (!isNaN(n) && n > 0) 宽 = n;
    } else if (名 === '描边颜色' || 名 === '描边色' || 名 === 'stroke-color') {
      if (v) 色 = v;
    } else if (名 === '描边' || 名 === '空心' || 名 === '文字描边') {
      // 快捷写法：纯数字当宽度，否则当颜色
      if (/^[\d.]+\s*(px|vp)?$/i.test(v)) { const n = parseFloat(v); if (n > 0) 宽 = n; }
      else if (v) 色 = v;
    }
  }
  return { 宽: 宽, 色: 色, 有: 宽 > 0 };
}

// LNYE 颜色 → Canvas 2D 可用的颜色字符串（把 ArkUI 的 RRGGBBAA 转成 rgba，颜色名转 hex）
function 画布颜色(值) {
  if (值 == null || String(值).trim() === '') return '#FFFFFF';
  let t = String(值).trim();
  if (t === 'transparent') return 'rgba(0,0,0,0)';
  if (鸿蒙颜色名[t.toLowerCase()]) t = 鸿蒙颜色名[t.toLowerCase()];
  let m = /^#([0-9a-f]{3})$/i.exec(t);
  if (m) { const h = m[1]; return '#' + h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
  m = /^#([0-9a-f]{8})$/i.exec(t);
  if (m) {
    const h = m[1];
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    const a = (parseInt(h.slice(6, 8), 16) / 255).toFixed(3);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  return t; // #RRGGBB / rgb() / rgba() / 颜色名 直通
}

function 鸿蒙主轴(值) {
  const t = String(值).trim().toLowerCase();
  if (t === 'center' || t === '居中') return 'FlexAlign.Center';
  if (t === 'flex-end' || t === 'end' || t === '右' || t === 'bottom') return 'FlexAlign.End';
  if (t === 'space-between' || t === '两端分布') return 'FlexAlign.SpaceBetween';
  if (t === 'space-around' || t === '环绕') return 'FlexAlign.SpaceAround';
  if (t === 'space-evenly' || t === '均匀') return 'FlexAlign.SpaceEvenly';
  return 'FlexAlign.Start';
}

function 鸿蒙交叉纵(值) {
  const t = String(值).trim().toLowerCase();
  if (t === 'center' || t === '居中') return 'HorizontalAlign.Center';
  if (t === 'flex-end' || t === 'end' || t === 'right' || t === '右') return 'HorizontalAlign.End';
  return 'HorizontalAlign.Start';
}

function 鸿蒙交叉横(值) {
  const t = String(值).trim().toLowerCase();
  if (t === 'center' || t === '居中') return 'VerticalAlign.Center';
  if (t === 'flex-end' || t === 'end' || t === 'bottom' || t === '底部') return 'VerticalAlign.Bottom';
  return 'VerticalAlign.Top';
}

function 鸿蒙自身对齐(值) {
  const t = String(值).trim().toLowerCase();
  if (t === 'center' || t === '居中') return 'ItemAlign.Center';
  if (t === 'flex-end' || t === 'end') return 'ItemAlign.End';
  if (t === 'stretch' || t === '拉伸') return 'ItemAlign.Stretch';
  return 'ItemAlign.Start';
}

// padding / margin 简写拆四边，返回 { top, right, bottom, left }（保留原始字符串）
function 鸿蒙盒值(声明, 前缀) {
  const 边 = { top: null, right: null, bottom: null, left: null };
  const 整体 = 声明[前缀];
  if (整体) {
    const 段 = String(整体).trim().split(/\s+/).filter(Boolean);
    if (段.length === 1) { 边.top = 段[0]; 边.right = 段[0]; 边.bottom = 段[0]; 边.left = 段[0]; }
    else if (段.length === 2) { 边.top = 段[0]; 边.right = 段[1]; 边.bottom = 段[0]; 边.left = 段[1]; }
    else if (段.length === 3) { 边.top = 段[0]; 边.right = 段[1]; 边.bottom = 段[2]; 边.left = 段[1]; }
    else { 边.top = 段[0]; 边.right = 段[1]; 边.bottom = 段[2]; 边.left = 段[3]; }
  }
  ['top', 'right', 'bottom', 'left'].forEach(function (k) {
    const v = 声明[前缀 + '-' + k];
    if (v) 边[k] = v;
  });
  if (!边.top && !边.right && !边.bottom && !边.left) return null;
  return 边;
}

function 鸿蒙盒参数(边) {
  if (!边) return null;
  const 值 = ['top', 'right', 'bottom', 'left'].map(function (k) {
    const v = 鸿蒙长度(边[k]);
    return v === null ? '0' : v;
  });
  if (值[0] === 值[1] && 值[1] === 值[2] && 值[2] === 值[3]) return 值[0];
  return '{ top: ' + 值[0] + ', right: ' + 值[1] + ', bottom: ' + 值[2] + ', left: ' + 值[3] + ' }';
}

function 鸿蒙边框(声明) {
  let 宽 = null;
  let 色 = null;
  let 样式 = 'solid';
  const 整 = 声明['border'];
  if (整) {
    String(整).split(/\s+/).forEach(function (段) {
      if (/^-?\d/.test(段)) 宽 = 鸿蒙长度(段);
      else if (/^(solid|dashed|dotted|double|none)$/i.test(段)) 样式 = 段.toLowerCase();
      else 色 = 段;
    });
  }
  if (声明['border-width']) 宽 = 鸿蒙长度(声明['border-width']);
  if (声明['border-color']) 色 = 声明['border-color'];
  if (声明['border-style']) 样式 = String(声明['border-style']).toLowerCase();
  if (宽 === null && !色) return null;
  if (样式 === 'none') return null;
  const 部 = [];
  部.push('width: ' + (宽 === null ? '1' : 宽));
  const 边色 = 鸿蒙颜色(色);
  if (边色) 部.push('color: ' + 边色);
  部.push('style: BorderStyle.' + (样式 === 'dashed' ? 'Dashed' : 样式 === 'dotted' ? 'Dotted' : 'Solid'));
  return '{ ' + 部.filter(Boolean).join(', ') + ' }';
}

function 鸿蒙阴影(值) {
  const t = String(值).trim();
  if (!t || t === 'none') return null;
  const 色匹配 = t.match(/(rgba?\([^)]*\)|#[0-9a-fA-F]{3,8})/);
  const 色 = 色匹配 ? 色匹配[1] : '#00000033';
  const 数 = (t.replace(/rgba?\([^)]*\)/g, ' ').replace(/#[0-9a-fA-F]{3,8}/g, ' ').match(/-?\d+(?:\.\d+)?/g) || []).map(function (s) { return Number(s); });
  const offsetX = 数[0] || 0;
  const offsetY = 数[1] || 0;
  const radius = 数[2] || 0;
  return '{ radius: ' + radius + ", color: '" + 色 + "', offsetX: " + offsetX + ', offsetY: ' + offsetY + ' }';
}

// 背景图 / 图片地址 → ArkUI 参数
// data:image/...;base64 内联图（网页端选图 / 粘贴的图）：直接把字节登记进媒体资源，导出工程时原样打包
function 鸿蒙内联图参数(dataUri, 信息) {
  const m = /^data:image\/([a-zA-Z0-9+]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUri || '').trim());
  if (!m) return null;
  let ext = m[1].toLowerCase().replace('jpeg', 'jpg').replace('svg+xml', 'svg');
  if (['png', 'jpg', 'webp', 'gif', 'bmp', 'svg'].indexOf(ext) < 0) ext = 'png';
  const b64 = m[2].replace(/\s/g, '');
  if (b64.length < 32) return null;
  const 指纹 = b64.length + ':' + b64.slice(0, 48);
  if (信息.内联表[指纹]) return "$r('app.media." + 信息.内联表[指纹] + "')";
  const 名 = 鸿蒙资源名('inline_' + 信息.媒体.length + '.' + ext, 信息);
  信息.内联表[指纹] = 名;
  const 媒 = 信息.媒体[信息.媒体.length - 1];
  if (媒) 媒.内联base64 = b64;
  return "$r('app.media." + 名 + "')";
}

function 鸿蒙图片参数(路径, 信息) {
  const t = String(路径 || '').trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t)) return "'" + t.replace(/'/g, '') + "'";
  if (/^data:/i.test(t)) return 鸿蒙内联图参数(t, 信息);
  const 名 = 鸿蒙资源名(t, 信息);
  return "$r('app.media." + 名 + "')";
}

function 解析背景图(值, 信息) {
  const m = String(值).match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/i);
  if (!m) return null;
  return 鸿蒙图片参数(m[1], 信息);
}

// 把原生 style="width:10px;color:red" 合进声明表
function 合并内联样式(声明, 文本) {
  String(文本 || '').split(';').forEach(function (段) {
    const i = 段.indexOf(':');
    if (i < 0) return;
    const 名 = 段.slice(0, i).trim().toLowerCase();
    const 值 = 段.slice(i + 1).trim();
    if (名 && 值) 声明[名] = 值;
  });
}

function 元素属性文本(元素, 上下文, 名表) {
  for (const 属性 of 元素.属性) {
    if (名表.indexOf(属性.名) >= 0) {
      return 值转文本(解析值(属性.值, 上下文.作用域));
    }
  }
  return '';
}

function 元素样式值(元素, 上下文, css名) {
  let 结果 = '';
  try {
    展开属性(元素.属性, 上下文).forEach(function (属性) {
      if (结果) return;
      const 映射 = 样式映射[属性.名];
      if (映射 === css名 || 属性.名 === css名) {
        结果 = 样式文本(属性.名, 解析值(属性.值, 上下文.作用域));
      }
    });
  } catch (e) {}
  return 结果;
}

// 改样式 用：颜色类属性统一转成可被 ArkUI 字符串颜色接受的写法（#RRGGBB / #AARRGGBB）
const 鸿蒙颜色属性 = new Set(['color', 'background-color', 'border-color',
  'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color']);
function 鸿蒙状态值(css, 值) {
  const t = String(值 == null ? '' : 值);
  if (!鸿蒙颜色属性.has(css)) return t;
  if (t.trim() === 'transparent') return '#00000000';
  const c = 鸿蒙颜色(t);
  if (!c) return t;
  if (c === 'Color.Transparent') return '#00000000';
  return c.replace(/^'|'$/g, '');
}

/* ---------- 7.2 交互状态预扫描（改文字 / 显示隐藏 / 改样式） ---------- */

function 收集鸿蒙状态(列表, 上下文, 信息) {
  const 索引 = Object.create(null);

  function 走访(节点) {
    if (!节点) return;
    if (节点.类型 === '元素') {
      const id = 元素属性文本(节点, 上下文, ['名称', '标识']);
      if (id) 索引[id] = 节点;
      节点.子.forEach(走访);
    } else if (节点.类型 === '条件') {
      节点.真体.forEach(走访);
      if (节点.假体) 节点.假体.forEach(走访);
    } else if (节点.类型 === '循环') {
      节点.体.forEach(走访);
    }
  }
  列表.forEach(走访);

  function 扫描(节点) {
    if (!节点) return;
    if (节点.类型 === '元素') {
      for (const 属性 of 节点.属性) {
        if (!点击属性.has(属性.名)) continue;
        const 块 = 属性.值;
        if (!块 || 块.种类 !== '块') continue;
        for (const 项 of 块.属性) {
          const 名 = 项.名;
          if (名 === '改文字' || 名 === '设置文字') {
            const 目标 = 取块字段(项.值, '目标', 上下文);
            const 内容 = 取块字段(项.值, '内容', 上下文);
            if (!目标) continue;
            const 键 = 鸿蒙标识(目标);
            const 原元素 = 索引[目标];
            const 初值 = 原元素 ? 元素属性文本(原元素, 上下文, ['文字', '内容']) : '';
            信息.文字状态[键] = 初值 || 内容;
          } else if (名 === '显示' || 名 === '隐藏' || 名 === '切换显示' || 名 === '切换') {
            const 目标 = 值转文本(解析值(项.值, 上下文.作用域));
            if (!目标) continue;
            const 键 = 鸿蒙标识(目标);
            if (信息.显示状态[键] === undefined) 信息.显示状态[键] = true;
          } else if (名 === '改样式' || 名 === '设置样式') {
            const 目标 = 取块字段(项.值, '目标', 上下文);
            const 属性名 = 取块字段(项.值, '属性', 上下文);
            const 值2 = 取块字段(项.值, '值', 上下文);
            if (!目标 || !属性名) continue;
            const css = 样式映射[属性名] || 属性名;
            const 键 = 鸿蒙标识(目标);
            const 原元素 = 索引[目标];
            const 初值 = 原元素 ? 元素样式值(原元素, 上下文, css) : '';
            if (!信息.样式状态[键]) 信息.样式状态[键] = Object.create(null);
            信息.样式状态[键][css] = (初值 && 鸿蒙状态值(css, 初值)) || 鸿蒙状态值(css, 值2);
          }
        }
      }
      节点.子.forEach(扫描);
    } else if (节点.类型 === '条件') {
      节点.真体.forEach(扫描);
      if (节点.假体) 节点.假体.forEach(扫描);
    } else if (节点.类型 === '循环') {
      节点.体.forEach(扫描);
    }
  }
  列表.forEach(扫描);
}

/* ---------- 7.3 事件 → ArkTS ---------- */

function 生成鸿蒙事件(块值, 上下文) {
  const 语句 = [];
  if (!块值 || 块值.种类 !== '块') return 语句;

  for (const 项 of 块值.属性) {
    const 名 = 项.名;
    const 实际 = 解析值(项.值, 上下文.作用域);
    const 文本 = 值转文本(实际);
    const 键 = 鸿蒙标识(文本);

    if (名 === '提示' || 名 === '弹窗' || 名 === '消息') {
      语句.push('promptAction.showToast({ message: ' + js字符串(文本) + ' })');
    } else if (名 === '打开' || 名 === '跳转') {
      语句.push('this.打开网址(' + js字符串(文本) + ')');
    } else if (名 === '请求') {
      语句.push('this.发请求(' + js字符串(文本) + ')');
    } else if (名 === '改文字' || 名 === '设置文字') {
      const 目标 = 取块字段(项.值, '目标', 上下文);
      const 内容 = 取块字段(项.值, '内容', 上下文);
      语句.push('this.文字_' + 鸿蒙标识(目标) + ' = ' + js字符串(内容));
    } else if (名 === '显示') {
      语句.push('this.显示_' + 键 + ' = true');
    } else if (名 === '隐藏') {
      语句.push('this.显示_' + 键 + ' = false');
    } else if (名 === '切换显示' || 名 === '切换') {
      语句.push('this.显示_' + 键 + ' = !this.显示_' + 键);
    } else if (名 === '改样式' || 名 === '设置样式') {
      const 目标 = 取块字段(项.值, '目标', 上下文);
      const 属性名 = 取块字段(项.值, '属性', 上下文);
      const 值2 = 取块字段(项.值, '值', 上下文);
      const css = 样式映射[属性名] || 属性名;
      语句.push('this.样式_' + 鸿蒙标识(目标) + '_' + 鸿蒙标识(css) + ' = ' + js字符串(鸿蒙状态值(css, 值2)));
    } else if (名 === '存储' || 名 === '存') {
      const 存储键 = 取块字段(项.值, '键', 上下文);
      const 存储值 = 取块字段(项.值, '值', 上下文);
      语句.push('AppStorage.setOrCreate(' + js字符串(存储键) + ', ' + js字符串(存储值) + ')');
    } else if (名 === '读取存储' || 名 === '读存储') {
      语句.push("promptAction.showToast({ message: String(AppStorage.get(" + js字符串(文本) + ") ?? '') })");
    } else if (名 === '复制') {
      语句.push('// 复制到剪贴板：import { pasteboard } from "@kit.BasicServicesKit"，用 pasteboard.createData 写入 ' + js字符串(文本));
    } else if (名 === '刷新') {
      语句.push('// 鸿蒙没有页面刷新，需要时用 this.重新加载() 重设状态');
    } else if (名 === '后退' || 名 === '前进') {
      语句.push('// 鸿蒙路由跳转用 router.back() / router.pushUrl()');
    } else if (名 === '执行' || 名 === '调用' || 名 === '脚本') {
      语句.push('// 原生脚本需改写为 ArkTS：' + 文本.replace(/\s+/g, ' ').slice(0, 80));
    }
  }
  return 语句;
}

/* ---------- 7.4 元素 → ArkUI ---------- */

// CSS transform 字符串 → ArkUI 修饰符链（支持 translateX/Y、translate、scale/X/Y、rotate）
function 鸿蒙变换(值) {
  const 出 = [];
  const t = String(值 || '');
  const 取 = function (名) {
    const m = new RegExp(名 + '\\(\\s*([^,)]+?)(?:\\s*,\\s*([^)]+?))?\\s*\\)', 'i').exec(t);
    return m ? [m[1].trim(), (m[2] || '').trim()] : null;
  };
  const 长 = function (v) { const n = 鸿蒙长度(v); return n === null ? '0' : n; };
  let x = null, y = null;
  const tr = 取('translate');
  if (tr) { x = tr[0]; y = tr[1] || '0'; }
  const tx = 取('translateX'); if (tx) x = tx[0];
  const ty = 取('translateY'); if (ty) y = ty[0];
  if (x !== null || y !== null) 出.push('.translate({ x: ' + 长(x || '0') + ', y: ' + 长(y || '0') + ' })');
  let sx = null, sy = null;
  const sc = 取('scale');
  if (sc) { sx = sc[0]; sy = sc[1] || sc[0]; }
  const sx2 = 取('scaleX'); if (sx2) sx = sx2[0];
  const sy2 = 取('scaleY'); if (sy2) sy = sy2[0];
  if (sx !== null || sy !== null) 出.push('.scale({ x: ' + (sx || '1') + ', y: ' + (sy || '1') + ' })');
  const rot = 取('rotate');
  if (rot) { const a = parseFloat(rot[0]); if (!isNaN(a)) 出.push('.rotate({ angle: ' + a + ' })'); }
  return 出;
}
function 鸿蒙变换原点(值) {
  const t = String(值 || '').trim();
  const m = /^([^\s]+)(?:\s+([^\s]+))?$/.exec(t);
  if (!m) return null;
  const x = 鸿蒙长度(m[1]);
  const y = 鸿蒙长度(m[2] || m[1]);
  if (x === null || y === null) return null;
  return '{ x: ' + x + ', y: ' + y + ' }';
}

// 空心/描边文字：普通 Text 在 API12 没有描边属性，改用 Canvas 的 strokeText 绘制（API9+ 支持）
function 生成空心文字(节点, 上下文, 层, 信息, 属性列表) {
  const 缩进 = '  '.repeat(层);
  属性列表 = 属性列表 || 展开属性(节点.属性, 上下文);
  const 取 = function (名们) {
    for (const p of 属性列表) {
      if (名们.indexOf(p.名) >= 0) return 值转文本(解析值(p.值, 上下文.作用域));
    }
    return '';
  };

  const 描边 = 读取描边(属性列表, 上下文.作用域);
  const 文字 = 取(['文字', '内容']) || '';
  const 字号 = parseFloat(取(['字号', '字体大小', 'font-size'])) || 88;
  const 线宽 = 描边.宽 || 2;
  const 描边色 = 描边.色 || '#FFFFFF';
  const 填充色 = 取(['颜色', '文字颜色', 'color']); // 给了填充色 = 实心字+描边；不给 = 纯空心
  const 字重原文 = 取(['字重', '粗细', 'font-weight']);
  const 加粗 = /bold|700|800|900|粗/i.test(字重原文) || !字重原文;
  const 对齐原文 = 取(['文字对齐', '对齐', 'text-align']);
  const 对齐 = /left|左|start/i.test(对齐原文) ? 'left'
    : /right|右|end/i.test(对齐原文) ? 'right' : 'center';

  // 画布尺寸（vp）：优先显式宽高，否则按字号和字数估算（中文按 1em，英文/数字按 0.62em）
  let 宽 = parseFloat(取(['宽', '宽度', 'width']));
  let 高 = parseFloat(取(['高', '高度', 'height']));
  if (!宽 || isNaN(宽)) {
    let 字宽 = 0;
    for (const ch of String(文字)) 字宽 += /[\u4e00-\u9fa5]/.test(ch) ? 1 : 0.62;
    宽 = Math.ceil(字号 * 字宽) + 线宽 * 2 + 12;
  }
  if (!高 || isNaN(高)) 高 = Math.ceil(字号 * 1.35) + 线宽 * 2;

  const 绝对 = ['位置', '定位', 'position'].some(function (n) {
    return /绝对|absolute|fixed/i.test(取([n]));
  });
  const 左值 = 取(['左', 'left']);
  const 上值 = 取(['上', 'top']);
  const 变换值 = 取(['变换', 'transform']);
  const 透明值 = 取(['透明度', 'opacity']);

  const idx = 信息.画布.length;
  const cv = 'cv' + idx;
  信息.画布.push({ id: cv, 文字: 文字, 字号: 字号, 线宽: 线宽, 描边色: 描边色, 填充色: 填充色, 对齐: 对齐, 宽: 宽, 高: 高 });

  const 链 = [];
  链.push('.width(' + 宽 + ')');
  链.push('.height(' + 高 + ')');
  if (绝对) {
    const x = 鸿蒙长度(左值) || '0';
    const y = 鸿蒙长度(上值) || '0';
    链.push('.position({ x: ' + x + ', y: ' + y + ' })');
  }
  if (变换值) 鸿蒙变换(变换值).forEach(function (t) { 链.push(t); });
  if (透明值) {
    const op = parseFloat(透明值);
    if (!isNaN(op)) 链.push('.opacity(' + op + ')');
  }

  const 绘制x = 对齐 === 'left' ? 线宽 + 1 : 对齐 === 'right' ? 宽 - 线宽 - 1 : 宽 / 2;
  const 绘制y = 高 / 2;
  const font = (加粗 ? 'bold ' : 'normal ') + 字号 + 'vp sans-serif';
  const 身 = [];
  身.push('const c = this.' + cv + 'Ctx;');
  身.push('c.clearRect(0, 0, ' + 宽 + ', ' + 高 + ');');
  身.push('c.font = ' + js字符串(font) + ';');
  身.push('c.textAlign = ' + js字符串(对齐) + ';');
  身.push("c.textBaseline = 'middle';");
  身.push('c.lineWidth = ' + 线宽 + ';');
  身.push('c.strokeStyle = ' + js字符串(画布颜色(描边色)) + ';');
  if (填充色) {
    身.push('c.fillStyle = ' + js字符串(画布颜色(填充色)) + ';');
    身.push('c.fillText(' + js字符串(文字) + ', ' + 绘制x + ', ' + 绘制y + ');');
  }
  身.push('c.strokeText(' + js字符串(文字) + ', ' + 绘制x + ', ' + 绘制y + ');');
  链.push({ 头: '.onReady(() => {', 身: 身, 尾: '})' });

  const 链文本 = 链.map(function (项) {
    if (typeof 项 === 'string') return 缩进 + '  ' + 项;
    return 缩进 + '  ' + 项.头 + '\n' + 项.身.map(function (s) { return 缩进 + '    ' + s; }).join('\n') + '\n' + 缩进 + '  ' + 项.尾;
  }).join('\n');
  return 缩进 + 'Canvas(this.' + cv + 'Ctx)' + '\n' + 链文本;
}

function 生成鸿蒙元素(节点, 上下文, 层, 信息) {
  const 缩进 = '  '.repeat(层);
  let 组件 = 鸿蒙组件表[节点.名] || 鸿蒙组件表[标签映射[节点.名]] || '';
  if (!组件) 组件 = /^[A-Z][A-Za-z0-9]*$/.test(节点.名) ? 节点.名 : 'Column';
  const 是文本 = 鸿蒙文本组件.has(组件);
  const 原组件 = 组件;

  let 文字值 = '';
  let 媒体地址 = '';
  let 占位 = '';
  let 输入类型 = '';
  let 事件块 = null;
  let 标识 = '';
  let 选中 = false;
  const 声明 = Object.create(null);
  const 未映射 = [];
  const 已处理 = new Set();

  const 属性列表 = 展开属性(节点.属性, 上下文);
  const 横排容器 = 是否横排容器(节点.名, 属性列表, 上下文);

  // 空心/描边文字：普通 Text 不支持描边，改走 Canvas strokeText（API12 可用）
  const 描边信息 = 读取描边(属性列表, 上下文.作用域);
  const 空心标签 = 节点.名 === '空心文字' || 节点.名 === '描边文字';
  if (空心标签 || (组件 === 'Text' && 描边信息.有)) {
    return 生成空心文字(节点, 上下文, 层, 信息, 属性列表);
  }

  for (const 属性 of 属性列表) {
    const 名 = 属性.名;
    const 实际 = 解析值(属性.值, 上下文.作用域);
    const 文本值 = 值转文本(实际);

    if (名 === '文字' || 名 === '内容') { 文字值 = 文本值; continue; }
    if (点击属性.has(名)) { 事件块 = 实际; continue; }
    if (名 === '地址' || 名 === '链接') {
      if (组件 === 'Image' || 组件 === 'Video') 媒体地址 = 文本值;
      else if (组件 === 'Text' && /^https?:\/\//i.test(文本值)) 媒体地址 = 文本值;
      continue;
    }
    // 兼容老式 <img src="...">：鸿蒙目标里 Image/Video 同样吃 src
    if (名 === 'src' && (组件 === 'Image' || 组件 === 'Video')) {
      媒体地址 = 文本值;
      continue;
    }
    if (名 === '名称' || 名 === '标识') { 标识 = 文本值; continue; }
    if (名 === '说明' || 名 === '提示文字' || 名 === '占位') { 占位 = 文本值; continue; }
    if (名 === '类名') continue;
    if (名 === '类型') { 输入类型 = 文本值; continue; }
    if (名 === '选中' || 名 === '已选中') {
      选中 = ['', '0', '否', 'false', '关'].indexOf(文本值.trim().toLowerCase()) < 0;
      continue;
    }
    if (名 === '用' || 名 === '样式') continue;
    if (名 === 'style') { 合并内联样式(声明, 文本值); ['width','height','padding','margin','border','background','background-color','color','font-size','border-radius','opacity','box-shadow','display','flex-direction','justify-content','align-items','gap','overflow','object-fit'].forEach(function (k) { 已处理.add(k); }); continue; }
    if (名 === '居中' || 名 === '弹性居中') {
      const 方 = 居中方位(文本值);
      const 主轴 = 横排容器 ? 方.水平 : 方.垂直;
      const 交叉 = 横排容器 ? 方.垂直 : 方.水平;
      声明['display'] = 'flex';
      声明['justify-content'] = 主轴;
      声明['align-items'] = 交叉;
      continue;
    }
    if (名 === '弹性' || 名 === '布局') {
      const v = 文本值.trim();
      声明['display'] = 'flex';
      if (v === '居中' || v === '居中对齐') { 声明['justify-content'] = 'center'; 声明['align-items'] = 'center'; }
      else if (v === '横排' || v === '行') 声明['flex-direction'] = 'row';
      else if (v === '竖排' || v === '列') 声明['flex-direction'] = 'column';
      continue;
    }
    if (/^on[a-zA-Z]+$/.test(名)) { 未映射.push(名 + '（鸿蒙用 .onXxx() 写法）'); continue; }
    if (原生HTML属性.has(名) || /^data-/.test(名) || /^aria-/.test(名)) continue;

    const css名 = 样式映射[名];
    if (css名) {
      let 值 = 样式文本(名, 实际);
      if (名 === '横排') 值 = 'flex';
      if (名 === '竖排') 值 = 'block';
      if (!值) continue;
      声明[css名] = 值;
      continue;
    }
    if (/^[a-z][a-z0-9-]*$/.test(名)) {
      const 值 = 样式文本(名, 实际);
      if (值) 声明[名] = 值;
      continue;
    }
    if (/^[a-zA-Z][a-zA-Z0-9:_-]*$/.test(名)) continue;

    throw new 编译错误(
      '不认识的属性「' + 名 + '」。鸿蒙目标同样吃中文属性和标准 CSS 属性名（如 宽、背景色、border-radius）',
      属性.行, 1
    );
  }

  // 方向决定用 Row 还是 Column
  const 方向 = 声明['flex-direction'];
  if (组件 === 'Column' && (方向 === 'row' || 方向 === 'row-reverse')) 组件 = 'Row';
  else if (组件 === 'Row' && (方向 === 'column' || 方向 === 'column-reverse')) 组件 = 'Column';
  已处理.add('flex-direction');

  const 键 = 标识 ? 鸿蒙标识(标识) : '';
  const 文字绑定 = 键 && 信息.文字状态[键] !== undefined ? 'this.文字_' + 键 : '';
  const 显示绑定 = 键 && 信息.显示状态[键] !== undefined ? 'this.显示_' + 键 : '';

  // 取声明值（支持被 @State 接管）
  function 取值(css, 转换) {
    已处理.add(css);
    if (键 && 信息.样式状态[键] && 信息.样式状态[键][css] !== undefined) return 'this.样式_' + 键 + '_' + 鸿蒙标识(css);
    if (声明[css] === undefined) return null;
    if (!转换) return 声明[css];
    return 转换(声明[css]);
  }

  const 链 = [];
  const 文本链 = [];

  const 宽 = 取值('width', 鸿蒙长度); if (宽 !== null) 链.push('.width(' + 宽 + ')');
  const 高 = 取值('height', 鸿蒙长度); if (高 !== null) 链.push('.height(' + 高 + ')');

  const 约束 = [];
  const 最小宽 = 取值('min-width', 鸿蒙长度); if (最小宽 !== null) 约束.push('minWidth: ' + 最小宽);
  const 最大宽 = 取值('max-width', 鸿蒙长度); if (最大宽 !== null) 约束.push('maxWidth: ' + 最大宽);
  const 最小高 = 取值('min-height', 鸿蒙长度); if (最小高 !== null) 约束.push('minHeight: ' + 最小高);
  const 最大高 = 取值('max-height', 鸿蒙长度); if (最大高 !== null) 约束.push('maxHeight: ' + 最大高);
  if (约束.length) 链.push('.constraintSize({ ' + 约束.join(', ') + ' })');

  if (取值('aspect-ratio')) 链.push('.aspectRatio(' + (parseFloat(声明['aspect-ratio']) || 1) + ')');

  const 底色 = 取值('background-color', 鸿蒙颜色);
  if (底色) 链.push('.backgroundColor(' + 底色 + ')');
  else if (声明['background']) {
    const b = 鸿蒙颜色(声明['background']);
    if (b) 链.push('.backgroundColor(' + b + ')');
    else {
      const 图 = 解析背景图(声明['background'], 信息);
      if (图) 链.push('.backgroundImage(' + 图 + ').backgroundImageSize(ImageSize.Cover)');
    }
    已处理.add('background');
  }
  if (声明['background-image']) {
    const 图 = 解析背景图(声明['background-image'], 信息);
    if (图) 链.push('.backgroundImage(' + 图 + ').backgroundImageSize(ImageSize.Cover)');
    else 未映射.push('background-image');
    已处理.add('background-image');
  }

  if (是文本) {
    const 色 = 取值('color', 鸿蒙颜色);
    if (色) 文本链.push('.fontColor(' + 色 + ')');
    const 字号 = 取值('font-size', 鸿蒙长度);
    if (字号 !== null) 文本链.push('.fontSize(' + 字号 + ')');
    if (声明['font-weight']) { 文本链.push('.fontWeight(' + 鸿蒙字重(声明['font-weight']) + ')'); 已处理.add('font-weight'); }
    if (声明['font-family']) { 文本链.push('.fontFamily(' + js字符串(声明['font-family']) + ')'); 已处理.add('font-family'); }
    const 对齐 = 取值('text-align', 鸿蒙文本对齐);
    if (对齐) 文本链.push('.textAlign(' + 对齐 + ')');
    const 行高 = 取值('line-height', 鸿蒙长度);
    if (行高 !== null) 文本链.push('.lineHeight(' + 行高 + ')');
    const 字距 = 取值('letter-spacing', 鸿蒙长度);
    if (字距 !== null) 文本链.push('.letterSpacing(' + 字距 + ')');
    if (声明['text-decoration']) {
      const v = String(声明['text-decoration']).toLowerCase();
      const 类型 = v.indexOf('underline') >= 0 ? 'TextDecorationType.Underline'
        : v.indexOf('line-through') >= 0 ? 'TextDecorationType.LineThrough'
        : v.indexOf('overline') >= 0 ? 'TextDecorationType.Overline' : '';
      if (类型) 文本链.push('.decoration({ type: ' + 类型 + ' })');
      else 未映射.push('text-decoration');
      已处理.add('text-decoration');
    }
    if (声明['white-space'] === 'nowrap' || 声明['text-overflow'] === 'ellipsis') {
      文本链.push('.maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })');
      已处理.add('white-space'); 已处理.add('text-overflow');
    }
    if (声明['text-shadow']) { 未映射.push('text-shadow'); 已处理.add('text-shadow'); }
  } else if (声明['color'] || 声明['font-size']) {
    未映射.push('字体属性只对文本类组件生效');
    已处理.add('color'); 已处理.add('font-size');
  }

  if (声明['justify-content']) { 链.push('.justifyContent(' + 鸿蒙主轴(声明['justify-content']) + ')'); 已处理.add('justify-content'); }
  if (声明['align-items']) { 链.push('.alignItems(' + (组件 === 'Row' ? 鸿蒙交叉横(声明['align-items']) : 鸿蒙交叉纵(声明['align-items'])) + ')'); 已处理.add('align-items'); }
  if (声明['flex-grow']) { 链.push('.layoutWeight(' + (parseFloat(声明['flex-grow']) || 1) + ')'); 已处理.add('flex-grow'); }
  if (声明['flex-wrap'] === 'wrap') { 链.push('.flexWrap(FlexWrap.Wrap)'); }
  已处理.add('flex-wrap');
  if (声明['align-self']) { 链.push('.alignSelf(' + 鸿蒙自身对齐(声明['align-self']) + ')'); 已处理.add('align-self'); }

  const 内边 = 鸿蒙盒值(声明, 'padding');
  if (内边) { const p = 鸿蒙盒参数(内边); if (p) 链.push('.padding(' + p + ')'); }
  已处理.add('padding'); ['top','right','bottom','left'].forEach(function (k) { 已处理.add('padding-' + k); });

  // 上/下/左/右：没写绝对定位时，按外边距理解（HTML 里 position:static 下等于白写）
  const 绝对定位 = 声明['position'] === 'absolute' || 声明['position'] === 'fixed';
  if (!绝对定位) {
    const 边到距 = { top: 'margin-top', bottom: 'margin-bottom', left: 'margin-left', right: 'margin-right' };
    ['top', 'bottom', 'left', 'right'].forEach(function (k) {
      if (声明[k] && !声明[边到距[k]]) 声明[边到距[k]] = 声明[k];
    });
  }

  const 外边 = 鸿蒙盒值(声明, 'margin');
  if (外边) { const m = 鸿蒙盒参数(外边); if (m) 链.push('.margin(' + m + ')'); }
  已处理.add('margin'); ['top','right','bottom','left'].forEach(function (k) { 已处理.add('margin-' + k); });

  const 间隔值 = 声明['gap'] || 声明['row-gap'] || 声明['column-gap'];
  已处理.add('gap'); 已处理.add('row-gap'); 已处理.add('column-gap');

  const 四角 = { topLeft: 'border-top-left-radius', topRight: 'border-top-right-radius', bottomLeft: 'border-bottom-left-radius', bottomRight: 'border-bottom-right-radius' };
  const 有角 = Object.keys(四角).filter(function (k) { return 声明[四角[k]]; });
  if (有角.length) {
    const 部 = 有角.map(function (k) { return k + ': ' + 鸿蒙长度(声明[四角[k]]); });
    链.push('.borderRadius({ ' + 部.join(', ') + ' })');
  } else if (声明['border-radius']) {
    const r = 鸿蒙长度(声明['border-radius']);
    if (r !== null) 链.push('.borderRadius(' + r + ')');
  }
  已处理.add('border-radius');
  Object.keys(四角).forEach(function (k) { 已处理.add(四角[k]); });

  if (组件 === 'Button' && 声明['border-radius']) 链.push('.type(ButtonType.Normal)');

  const 边 = 鸿蒙边框(声明);
  if (边) 链.push('.border(' + 边 + ')');
  ['border', 'border-width', 'border-color', 'border-style'].forEach(function (k) { 已处理.add(k); });

  if (声明['box-shadow']) {
    const s = 鸿蒙阴影(声明['box-shadow']);
    if (s) 链.push('.shadow(' + s + ')');
    已处理.add('box-shadow');
  }

  const 透明度 = 取值('opacity');
  if (透明度 !== null) 链.push('.opacity(' + (String(透明度).indexOf('this.') === 0 ? 透明度 : (parseFloat(透明度) || 1)) + ')');

  // 变换 transform（translateX(-50%) 居中、scale、rotate 等）→ ArkUI 修饰符
  if (声明['transform']) {
    鸿蒙变换(声明['transform']).forEach(function (项) { 链.push(项); });
    已处理.add('transform');
  }
  if (声明['transform-origin']) {
    const 原点 = 鸿蒙变换原点(声明['transform-origin']);
    if (原点) 链.push('.transformOrigin(' + 原点 + ')');
    已处理.add('transform-origin');
  }

  // 液态玻璃：背景模糊半径 → .backdropBlur(半径)
  if (声明['backdrop-filter']) {
    const bm = /blur\(\s*([\d.]+)/i.exec(声明['backdrop-filter']);
    const 半径 = bm ? parseFloat(bm[1]) : parseFloat(声明['backdrop-filter']);
    if (!isNaN(半径) && 半径 > 0) 链.push('.backdropBlur(' + 半径 + ')');
    已处理.add('backdrop-filter');
  }
  // 系统材质：背景模糊样式 → .backgroundBlurStyle(BlurStyle.*)
  if (声明['background-blur-style']) {
    const v = String(声明['background-blur-style']).trim().toLowerCase();
    const 表 = { thin: 'Thin', 细: 'Thin', 薄: 'Thin', regular: 'Regular', 常规: 'Regular', 普通: 'Regular', 默认: 'Regular', thick: 'Thick', 厚: 'Thick', 粗: 'Thick', ultra: 'UltraThick', 'ultra-thick': 'UltraThick' };
    let bs = 表[v];
    if (!bs) bs = /thin/.test(v) ? 'Thin' : (/thick/.test(v) ? 'Thick' : 'Regular');
    链.push('.backgroundBlurStyle(BlurStyle.' + bs + ')');
    已处理.add('background-blur-style');
  }
  // 沉浸光感（API 12）：.backgroundEffect 带光感参数
  if (声明['background-effect']) {
    链.push('.backgroundEffect({ radius: 20, saturation: 1.6, brightness: 1.08 })');
    已处理.add('background-effect');
  }

  if (声明['overflow'] === 'hidden' || 声明['overflow-x'] === 'hidden') 链.push('.clip(true)');
  已处理.add('overflow'); 已处理.add('overflow-x');

  if (显示绑定) 链.push('.visibility(' + 显示绑定 + ' ? Visibility.Visible : Visibility.None)');
  else if (声明['display'] === 'none') 链.push('.visibility(Visibility.None)');
  else if (声明['visibility'] === 'hidden') 链.push('.visibility(Visibility.Hidden)');
  已处理.add('display'); 已处理.add('visibility');

  const 层级 = 取值('z-index');
  if (层级 !== null) 链.push('.zIndex(' + (String(层级).indexOf('this.') === 0 ? 层级 : (parseInt(层级, 10) || 0)) + ')');

  if (声明['position'] === 'absolute' || 声明['position'] === 'fixed') {
    const x = 鸿蒙长度(声明['left'] != null ? 声明['left'] : 声明['right']);
    const y = 鸿蒙长度(声明['top'] != null ? 声明['top'] : 声明['bottom']);
    链.push('.position({ x: ' + (x === null ? '0' : x) + ', y: ' + (y === null ? '0' : y) + ' })');
  }
  ['position', 'top', 'bottom', 'left', 'right'].forEach(function (k) { 已处理.add(k); });

  if (组件 === 'Image') {
    if (声明['object-fit']) {
      const f = String(声明['object-fit']).toLowerCase();
      const fit = f === 'cover' ? 'ImageFit.Cover' : f === 'contain' ? 'ImageFit.Contain' : f === 'fill' ? 'ImageFit.Fill' : f === 'none' ? 'ImageFit.None' : 'ImageFit.Auto';
      链.push('.objectFit(' + fit + ')');
    } else {
      链.push('.objectFit(ImageFit.Cover)');
    }
    已处理.add('object-fit'); 已处理.add('object-position');
  }

  // 事件
  if (事件块) {
    const 事件语句 = 生成鸿蒙事件(事件块, 上下文);
    if (事件语句.length) 链.push({ 头: '.onClick(() => {', 身: 事件语句, 尾: '})' });
  }

  // 剩余没映射的 CSS
  Object.keys(声明).forEach(function (css) {
    if (已处理.has(css)) return;
    未映射.push(css + ': ' + 声明[css]);
  });
  未映射.forEach(function (项) {
    if (信息.警告.indexOf(项) < 0) 信息.警告.push(项);
  });

  // 构造参数
  let 构造 = '()';
  let 前置子 = '';

  if (组件 === 'Text') {
    const 文 = 文字绑定 || js字符串(文字值);
    构造 = '(' + 文 + ')';
    if (媒体地址 && !事件块) {
      链.push({ 头: '.onClick(() => {', 身: ['this.打开网址(' + js字符串(媒体地址) + ')'], 尾: '})' });
    }
  } else if (组件 === 'Button') {
    构造 = '(' + (文字绑定 || js字符串(文字值 || '按钮')) + ')';
  } else if (组件 === 'Image') {
    let src = 媒体地址 ? 鸿蒙图片参数(媒体地址, 信息) : null;
    if (!src && 文字值) src = 鸿蒙图片参数(文字值, 信息);
    构造 = '(' + (src || "$r('app.media.icon')") + ')';
  } else if (组件 === 'Video') {
    const src = 媒体地址 || 文字值;
    构造 = '({ src: ' + (src ? js字符串(src) : "''") + ' })';
  } else if (组件 === 'TextInput' || 组件 === 'TextArea') {
    构造 = 占位 ? '({ placeholder: ' + js字符串(占位) + ' })' : '()';
    if (输入类型) {
      const 型 = String(输入类型).toLowerCase();
      const 映 = 型 === 'password' || 型 === '密码' ? 'InputType.Password'
        : 型 === 'number' || 型 === '数字' ? 'InputType.Number'
        : 型 === 'email' || 型 === '邮箱' ? 'InputType.Email'
        : 型 === 'phone' || 型 === '电话' ? 'InputType.PhoneNumber' : '';
      if (映) 链.push('.type(' + 映 + ')');
    }
  } else if (组件 === 'Checkbox') {
    构造 = '({ name: ' + js字符串(标识 || '勾选') + ' })';
    链.push('.select(' + (选中 ? 'true' : 'false') + ')');
  } else if (组件 === 'Radio') {
    构造 = '({ value: ' + js字符串(文字值 || 标识 || '选项') + ", group: '默认' })";
    链.push('.checked(' + (选中 ? 'true' : 'false') + ')');
  } else if (组件 === 'Slider') {
    构造 = '({ value: 50, min: 0, max: 100 })';
  } else if (组件 === 'Progress') {
    构造 = '({ value: 50, total: 100, type: ProgressType.Linear })';
  } else if (组件 === 'Column' || 组件 === 'Row' || 组件 === 'List') {
    if (间隔值) {
      const g = 鸿蒙长度(间隔值);
      if (g !== null) 构造 = '({ space: ' + g + ' })';
    }
  }

  // 子节点
  let 子代码 = '';
  if (节点.子 && 节点.子.length) {
    if (组件 === 'List') {
      const 段 = [];
      for (const 子 of 节点.子) {
        if (!子 || 子.类型 === '文本') {
          const 内 = 生成鸿蒙语句(子, 上下文, 层 + 2, 信息);
          if (!内) continue;
          段.push('  '.repeat(层 + 1) + 'ListItem() {\n' + 内 + '\n' + '  '.repeat(层 + 1) + '}');
          continue;
        }
        const 子组件 = 子.类型 === '元素' ? (鸿蒙组件表[子.名] || 鸿蒙组件表[标签映射[子.名]] || '') : '';
        if (子组件 === 'ListItem') 段.push(生成鸿蒙元素(子, 上下文, 层 + 1, 信息));
        else {
          const 内 = 生成鸿蒙语句(子, 上下文, 层 + 2, 信息);
          if (!内) continue;
          段.push('  '.repeat(层 + 1) + 'ListItem() {\n' + 内 + '\n' + '  '.repeat(层 + 1) + '}');
        }
      }
      子代码 = 段.join('\n');
    } else {
      子代码 = 生成鸿蒙语句列表(节点.子, 上下文, 层 + 1, 信息);
    }
  }

  // Text 里塞了元素 → 改成 Column 包一层，文字单独一行
  const 子有元素 = (节点.子 || []).some(function (n) { return n && n.类型 === '元素'; });
  if (原组件 === 'Text' && 子有元素) {
    组件 = 'Column';
    前置子 = 缩进 + '  ' + 'Text(' + (文字绑定 || js字符串(文字值)) + ')' + (文本链.length ? '\n' + 缩进 + '  ' + 文本链.join('\n' + 缩进 + '  ') : '');
    构造 = '()';
    文字值 = '';
    if (子代码) 子代码 = 前置子 + '\n' + 子代码;
    else 子代码 = 前置子;
    前置子 = '';
    // 文本链已经给了内部 Text，避免再挂到 Column 上
    文本链.length = 0;
  }

  const 链全 = 组件 === 'Column' || 组件 === 'Row' || 组件 === 'List' ? 链 : 链.concat(文本链);
  const 链文本 = 链全.map(function (项) {
    if (typeof 项 === 'string') return 缩进 + '  ' + 项;
    return 缩进 + '  ' + 项.头 + '\n' + 项.身.map(function (s) { return 缩进 + '    ' + s; }).join('\n') + '\n' + 缩进 + '  ' + 项.尾;
  }).join('\n');

  if (子代码) {
    return 缩进 + 组件 + 构造 + ' {\n' + 子代码 + '\n' + 缩进 + '}' + (链文本 ? '\n' + 链文本 : '');
  }
  return 缩进 + 组件 + 构造 + (链文本 ? '\n' + 链文本 : '');
}

/* ---------- 7.5 语句 / 语句列表 ---------- */

function 生成鸿蒙语句(节点, 上下文, 层, 信息) {
  if (!节点) return '';
  const 缩进 = '  '.repeat(层);

  if (节点.类型 === '文本') {
    const 文 = 插值(节点.值, 上下文.作用域);
    if (!文.trim()) return '';
    if (/^\s*\{/.test(文)) {
      const 提 = '有标签把属性写在开标签里又跟了 { }，这种混写会被当成文字显示；属性请写进 { } 里（如 <卡片> { 用 = "白卡"; ... }）';
      if (信息.警告.indexOf(提) < 0) 信息.警告.push(提);
    }
    return 缩进 + 'Text(' + js字符串(文) + ')\n' + 缩进 + '  .fontSize(16)';
  }
  if (节点.类型 === '变量') { 上下文.作用域[节点.名] = 节点.值; return ''; }
  if (节点.类型 === '样式') { 上下文.样式表[节点.名] = 节点.属性; return ''; }
  if (节点.类型 === '原生块') {
    if (节点.语言 === 'js' && 节点.原文 && 节点.原文.trim()) {
      return 缩进 + '// 原生 JS 段（鸿蒙不能用，需要改写成 ArkTS）：' + 节点.原文.trim().split('\n')[0].slice(0, 60);
    }
    if (节点.语言 === 'css' && 节点.原文 && 节点.原文.trim()) {
      信息.警告.push('css { } 原生样式块在鸿蒙目标下被忽略，请改成组件属性');
    }
    return '';
  }
  if (节点.类型 === '条件') {
    const 左 = 解析值(节点.左, 上下文.作用域);
    const 右 = 节点.右 ? 解析值(节点.右, 上下文.作用域) : null;
    if (比较(左, 节点.运算符, 右)) return 生成鸿蒙语句列表(节点.真体, 上下文, 层, 信息);
    if (节点.假体) return 生成鸿蒙语句列表(节点.假体, 上下文, 层, 信息);
    return '';
  }
  if (节点.类型 === '循环') {
    const 次数值 = 解析值(节点.次数, 上下文.作用域);
    const 次数 = Math.max(0, Math.floor(parseFloat(值转文本(次数值)) || 0));
    const 片段 = [];
    const 原有 = 节点.索引名 && 节点.索引名 in 上下文.作用域;
    const 原值 = 原有 ? 上下文.作用域[节点.索引名] : undefined;
    for (let k = 0; k < 次数; k++) {
      if (节点.索引名) 上下文.作用域[节点.索引名] = { 种类: '数字', 值: k + 1 };
      片段.push(生成鸿蒙语句列表(节点.体, 上下文, 层, 信息));
    }
    if (节点.索引名) {
      if (原有) 上下文.作用域[节点.索引名] = 原值;
      else delete 上下文.作用域[节点.索引名];
    }
    return 片段.filter(Boolean).join('\n');
  }
  if (节点.类型 === '元素') return 生成鸿蒙元素(节点, 上下文, 层, 信息);
  return '';
}

function 生成鸿蒙语句列表(语句列表, 上下文, 层, 信息) {
  return 语句列表.map(function (句) { return 生成鸿蒙语句(句, 上下文, 层, 信息); }).filter(Boolean).join('\n');
}

/* ---------- 7.6 工程脚手架 ---------- */

function 鸿蒙导入说明(选项, 信息) {
  const 图片数据 = 选项.图片数据 || {};
  const 媒体行 = 信息.媒体.length
    ? 信息.媒体.map(function (m) {
        const 有真图 = !!(m.内联base64 || 图片数据[m.原路径] || 图片数据[m.资源名]);
        const ext = (m.扩展名 || 'png').toLowerCase();
        const 目标 = 'entry/src/main/resources/base/media/' + m.资源名 + '.' + ext;
        if (有真图) return '- ✅ 已把原图打包进工程：`' + m.原路径 + '` → `' + 目标 + '`（不用再手动拷）';
        return '- ⚠️ 占位图：`' + m.原路径 + '` → `entry/src/main/resources/base/media/' + m.资源名 + '.png`（工程里现在是 64×64 灰块）。替换方法二选一：① 把原图转成 PNG 后命名为 `' + m.资源名 + '.png` 覆盖；② 删掉这个占位 .png，再把原图以 `' + m.资源名 + '.' + ext + '` 放进去（同名资源只能留一个，否则 DevEco 报重复资源）。';
      }).join('\n')
    : '- 这个页面没有用到本地图片，不用拷。';

  const 警告行 = 信息.警告.length
    ? 信息.警告.map(function (w) { return '- ' + w; }).join('\n')
    : '- 没有未映射的属性，全部转过去了。';

  return `# ${选项.应用名} · 鸿蒙工程（LNYE 生成）

这个文件夹是 LNYE 编译器直接吐出来的**完整 DevEco Studio 工程**，不是片段。

## 一、怎么打开

1. 电脑装 **DevEco Studio 5.0**（HarmonyOS NEXT SDK，API 12 及以上）。
2. 打开 DevEco → File → Open，选这个文件夹（不是选里面的 entry）。
3. 等它同步完（第一次会下载 hvigor 依赖，几分钟）。
4. 顶部选设备（真机或模拟器）→ 点 ▶ Run。
5. 签名：File → Project Structure → Signing Configs，勾选 Automatically generate signature，登录华为帐号即可，不用手动配证书。

## 二、文件都在哪

- 页面代码：\`entry/src/main/ets/pages/${选项.页面名}.ets\`（就这一个文件是你写的界面编译出来的）
- 入口 Ability：\`entry/src/main/ets/entryability/EntryAbility.ets\`
- 应用信息：\`AppScope/app.json5\`（包名 \`${选项.包名}\`、版本 \`${选项.版本名}\`）
- 模块配置：\`entry/src/main/module.json5\`
- 图标：\`entry/src/main/resources/base/media/icon.png\`、\`startIcon.png\`（已内置，能直接编译）

## 三、本地图片

鸿蒙的资源必须打进 \`resources/base/media\`，编译期不能读任意路径。

${媒体行}

- 标 ✅ 的：编辑器已经把你项目里的**原图字节**打进工程，直接 Run 就能显示，不用再拷。
- 标 ⚠️ 的：编辑器当时没读到原图（比如没打开项目文件夹、图片在别的目录、或图片损坏），工程里放的是一张 64×64 灰色**占位图**保证能编译；把原图按上面的目标文件名覆盖进去即可。
- 代码里统一用 \`$r('app.media.名字')\` 引用（不带扩展名），所以 jpg/png/webp 都可以。
- 网络图（http/https）不用拷，直接联网加载；工程已在 module.json5 里声明 \`ohos.permission.INTERNET\` 权限。

## 四、没转过去的属性 / 需要注意的点

${警告行}

- 鸿蒙没有 DOM，所以 \`改文字 / 显示 / 隐藏 / 改样式\` 被编译成了 \`@State\` 状态变量，点一下按钮界面会真的变。
- \`请求\` 用的是 \`@kit.NetworkKit\` 的 http，结果用 Toast 弹出来，正式项目建议改成列表渲染。
- \`打开网址\` 用的是系统 Want 跳浏览器。

## 五、这份代码怎么来的

LNYE 源码 → 词法 / 语法分析 → 同一棵语法树 → 换一个代码生成器（ArkUI 声明式）。  
也就是说你写的中文属性（\`宽\`、\`背景色\`、\`圆角\`、\`内边距\`、\`字号\`）在这里变成了 \`.width()\` \`.backgroundColor()\` \`.borderRadius()\` \`.padding()\` \`.fontSize()\`。

> 生成时间：${new Date().toLocaleString('zh-CN')}
`;
}

function 组装鸿蒙工程(页面代码, 选项, 信息) {
  const 文件 = [];
  const 加 = function (路径, 文本) { 文件.push({ 路径: 路径, 文本: 文本 }); };
  const 加图 = function (路径) { 文件.push({ 路径: 路径, base64: 鸿蒙图标BASE64 }); };

  加('AppScope/app.json5', `{
  "app": {
    "bundleName": "${选项.包名}",
    "vendor": "LAIN",
    "versionCode": 1000000,
    "versionName": "${选项.版本名}",
    "icon": "$media:app_icon",
    "label": "$string:app_name"
  }
}
`);

  加('AppScope/resources/base/element/string.json', JSON.stringify({
    string: [{ name: 'app_name', value: 选项.应用名 }],
  }, null, 2) + '\n');
  加图('AppScope/resources/base/media/app_icon.png');

  加('build-profile.json5', `{
  "app": {
    "signingConfigs": [],
    "products": [
      {
        "name": "default",
        "compatibleSdkVersion": "5.0.0(12)",
        "runtimeOS": "HarmonyOS",
        "buildOption": {
          "strictMode": {
            "caseSensitiveCheck": true,
            "useNormalizedOHMUrl": true
          }
        }
      }
    ],
    "buildModeSet": [
      { "name": "debug" },
      { "name": "release" }
    ]
  },
  "modules": [
    {
      "name": "entry",
      "srcPath": "./entry",
      "targets": [
        { "name": "default", "applyToProducts": ["default"] }
      ]
    }
  ]
}
`);

  加('hvigorfile.ts', `import { appTasks } from '@ohos/hvigor-ohos-plugin';

export default {
  system: appTasks,
  plugins: []
}
`);

  加('oh-package.json5', `{
  "modelVersion": "5.0.0",
  "name": "lnye_app",
  "version": "1.0.0",
  "description": "${选项.应用名}（LNYE 生成了界面代码）",
  "main": "",
  "author": "LAIN",
  "license": "",
  "dependencies": {},
  "devDependencies": {
    "@ohos/hypium": "1.0.19",
    "@ohos/hamock": "1.0.0"
  }
}
`);

  加('entry/build-profile.json5', `{
  "apiType": "stageMode",
  "buildOption": {},
  "buildOptionSet": [
    {
      "name": "release",
      "arkOptions": {
        "obfuscation": {
          "ruleOptions": {
            "enable": false,
            "files": ["./obfuscation-rules.txt"]
          }
        }
      }
    }
  ],
  "targets": [
    { "name": "default" }
  ]
}
`);

  加('entry/hvigorfile.ts', `import { hapTasks } from '@ohos/hvigor-ohos-plugin';

export default {
  system: hapTasks,
  plugins: []
}
`);

  加('entry/oh-package.json5', `{
  "name": "entry",
  "version": "1.0.0",
  "description": "LNYE 生成的鸿蒙入口模块",
  "main": "",
  "author": "LAIN",
  "license": "",
  "dependencies": {}
}
`);

  加('entry/src/main/module.json5', `{
  "module": {
    "name": "entry",
    "type": "entry",
    "description": "$string:module_desc",
    "mainElement": "EntryAbility",
    "deviceTypes": ["phone", "tablet"],
    "deliveryWithInstall": true,
    "installationFree": false,
    "pages": "$profile:main_pages",
    "abilities": [
      {
        "name": "EntryAbility",
        "srcEntry": "./ets/entryability/EntryAbility.ets",
        "description": "$string:EntryAbility_desc",
        "icon": "$media:icon",
        "label": "$string:EntryAbility_label",
        "startWindowIcon": "$media:startIcon",
        "startWindowBackground": "$color:start_window_background",
        "exported": true,
        "skills": [
          {
            "entities": ["entity.system.home"],
            "actions": ["ohos.want.action.home"]
          }
        ]
      }
    ],
    "requestPermissions": [
      {
        "name": "ohos.permission.INTERNET"
      }
    ]
  }
}
`);

  加('entry/src/main/resources/base/element/string.json', JSON.stringify({
    string: [
      { name: 'module_desc', value: 选项.应用名 },
      { name: 'EntryAbility_desc', value: 选项.应用名 },
      { name: 'EntryAbility_label', value: 选项.应用名 },
    ],
  }, null, 2) + '\n');

  加('entry/src/main/resources/base/element/color.json', JSON.stringify({
    color: [{ name: 'start_window_background', value: '#FFFFFF' }],
  }, null, 2) + '\n');

  加('entry/src/main/resources/base/profile/main_pages.json', JSON.stringify({
    src: ['pages/' + 选项.页面名],
  }, null, 2) + '\n');

  加图('entry/src/main/resources/base/media/icon.png');
  加图('entry/src/main/resources/base/media/startIcon.png');
  // 本地图片：编辑器能读到原图就把真图字节打进工程；读不到才放 64×64 占位图保证可编译
  const 图片数据 = 选项.图片数据 || {};
  信息.媒体.forEach(function (m) {
    let ext = (m.扩展名 || 'png').toLowerCase();
    // 1) 代码里直接写的 dataURI 内联图
    if (m.内联base64) {
      文件.push({ 路径: 'entry/src/main/resources/base/media/' + m.资源名 + '.' + ext, base64: m.内联base64 });
      return;
    }
    // 2) 编辑器从项目文件夹读到的真实图（可能是 dataURI 字符串或 {base64,mime}）
    const 真 = 图片数据[m.原路径] || 图片数据[m.资源名];
    if (真) {
      let b64 = typeof 真 === 'string' ? 真 : (真.base64 || '');
      let mime = typeof 真 === 'string' ? '' : (真.mime || '');
      const dm = /^data:([^;,]+);base64,/.exec(String(b64));
      if (dm && !mime) mime = dm[1];
      b64 = String(b64).replace(/^data:[^;,]+;base64,/, '');
      if (b64) {
        // 实际编码格式可能与扩展名不同（如带透明通道的 jpg 被重编码成 PNG），以真实 mime 为准，避免资源编译器报错
        const mm = /image\/([a-z0-9+]+)/i.exec(mime || '');
        if (mm) ext = mm[1].toLowerCase().replace('jpeg', 'jpg').replace('svg+xml', 'svg');
        m.扩展名 = ext;
        文件.push({ 路径: 'entry/src/main/resources/base/media/' + m.资源名 + '.' + ext, base64: b64 });
        return;
      }
    }
    // 3) 都没有：64×64 占位灰块，保证工程能编译
    文件.push({ 路径: 'entry/src/main/resources/base/media/' + m.资源名 + '.png', base64: 鸿蒙占位PNG });
  });

  加('entry/src/main/ets/pages/' + 选项.页面名 + '.ets', 页面代码);

  加('entry/src/main/ets/entryability/EntryAbility.ets', `import { AbilityConstant, UIAbility, Want } from '@kit.AbilityKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { window } from '@kit.ArkUI';
import { BusinessError } from '@kit.BasicServicesKit';

export default class EntryAbility extends UIAbility {
  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
    hilog.info(0x0000, 'LNYE', 'EntryAbility onCreate');
  }

  onDestroy(): void {
    hilog.info(0x0000, 'LNYE', 'EntryAbility onDestroy');
  }

  onWindowStageCreate(windowStage: window.WindowStage): void {
    windowStage.loadContent('pages/${选项.页面名}', (err: BusinessError) => {
      if (err.code) {
        hilog.error(0x0000, 'LNYE', 'loadContent failed: %{public}s', JSON.stringify(err));
        return;
      }
      hilog.info(0x0000, 'LNYE', 'loadContent ok');
    });
  }

  onWindowStageDestroy(): void {}

  onForeground(): void {}

  onBackground(): void {}
}
`);

  加('鸿蒙导入说明.md', 鸿蒙导入说明(选项, 信息));

  return 文件;
}

/* ---------- 7.7 编译入口（鸿蒙） ---------- */

function 编译鸿蒙(源码, 选项) {
  选项 = 选项 || {};
  const 开始 = Date.now();
  const 记 = 词法分析(源码);
  const 语法树 = new 解析器(记, 源码).解析程序();

  const 服务节点 = 语法树.内容.find(function (n) { return n.类型 === '服务'; });
  if (服务节点) {
    throw new 编译错误('LNYE 鸿蒙编译器只编译界面，不支持 服务 { }（那是已移除的旧网页后端写法）', 服务节点.行 || 1, 1);
  }

  // 预览（近似）：用同一棵语法树渲染一份界面示意，仅用于编辑器内 iframe 显示，不是编译产物
  const 预览上下文 = { 作用域: Object.create(null), 样式表: Object.create(null) };
  const 预览正文 = 生成预览语句列表(语法树.内容, 预览上下文);
  const 预览html = 生成预览文档(预览正文, 选项.标题 || 'LNYE 鸿蒙页', [], []);

  // ArkTS 上下文
  const 上下文 = { 作用域: Object.create(null), 样式表: Object.create(null) };
  for (const 节点 of 语法树.内容) {
    if (节点.类型 === '变量') 上下文.作用域[节点.名] = 节点.值;
    else if (节点.类型 === '样式') 上下文.样式表[节点.名] = 节点.属性;
  }

  const 信息 = {
    文字状态: Object.create(null),
    显示状态: Object.create(null),
    样式状态: Object.create(null),
    媒体: [],
    画布: [],
    资源表: Object.create(null),
    内联表: Object.create(null),
    警告: [],
  };
  收集鸿蒙状态(语法树.内容, 上下文, 信息);

  const 顶层 = 语法树.内容.filter(function (n) { return n.类型 === '元素'; });
  let 根代码;
  if (顶层.length === 1) {
    根代码 = 生成鸿蒙元素(顶层[0], 上下文, 3, 信息);
    if (根代码.indexOf('.width(') < 0) 根代码 += '\n        .width(\'100%\')';
    // 根节点自己写了宽+高（如 300×600 的手机外壳/卡片）时，不再强加 16vp 内边距，避免坐标整体偏移
    const 根属性 = 展开属性(顶层[0].属性, 上下文);
    const 根有宽 = 根属性.some(function (p) { return ['宽', '宽度', 'width'].indexOf(p.名) >= 0; });
    const 根有高 = 根属性.some(function (p) { return ['高', '高度', 'height'].indexOf(p.名) >= 0; });
    if (根代码.indexOf('.padding(') < 0 && !(根有宽 && 根有高)) 根代码 += '\n        .padding(16)';
  } else {
    const 内部 = 生成鸿蒙语句列表(语法树.内容, 上下文, 4, 信息);
    根代码 = '      Column({ space: 12 }) {\n' + 内部 + '\n      }\n      .width(\'100%\')\n      .padding(16)';
  }

  const 应用名 = 选项.应用名 || 选项.标题 || 'LNYE 鸿蒙应用';
  const 包名 = 选项.包名 || 'com.lain.lnye.demo';
  const 页面名 = 选项.页面名 || 'Index';
  const 版本名 = 选项.版本名 || '1.0.0';

  const 声明行 = [];
  Object.keys(信息.文字状态).sort().forEach(function (键) {
    声明行.push('  @State 文字_' + 键 + ': string = ' + js字符串(信息.文字状态[键] || ''));
  });
  Object.keys(信息.显示状态).sort().forEach(function (键) {
    声明行.push('  @State 显示_' + 键 + ': boolean = ' + (信息.显示状态[键] ? 'true' : 'false'));
  });
  Object.keys(信息.样式状态).sort().forEach(function (键) {
    const 项 = 信息.样式状态[键];
    Object.keys(项).sort().forEach(function (css) {
      声明行.push('  @State 样式_' + 键 + '_' + 鸿蒙标识(css) + ': string = ' + js字符串(项[css] || ''));
    });
  });
  const 状态块 = 声明行.length ? 声明行.join('\n') + '\n\n' : '';

  // 空心文字（Canvas strokeText）需要的 context 成员，每个画布一对
  const 画布块 = (信息.画布 || []).map(function (c) {
    return '  private ' + c.id + 'Settings: RenderingContextSettings = new RenderingContextSettings(true);\n'
      + '  private ' + c.id + 'Ctx: CanvasRenderingContext2D = new CanvasRenderingContext2D(this.' + c.id + 'Settings);';
  }).join('\n');
  const 成员块 = 画布块 ? 画布块 + '\n\n' : '';

  const 页面代码 = `/**
 * ${应用名} · 由 LNYE 编译器生成（鸿蒙 ArkTS / ArkUI 目标）
 * 改界面请改对应的 .lnye 源码，不要直接手改这个文件
 */
import { promptAction } from '@kit.ArkUI';
import { http } from '@kit.NetworkKit';
import { common, Want } from '@kit.AbilityKit';

@Entry
@Component
struct ${页面名} {
${状态块}${成员块}  build() {
    Scroll() {
${根代码}
    }
    .width('100%')
    .height('100%')
    .align(Alignment.Top)
    .backgroundColor('#F4F6FA')
    .scrollBar(BarState.Off)
  }

  打开网址(网址: string): void {
    const 上下文 = getContext(this) as common.UIAbilityContext;
    const want: Want = { action: 'ohos.want.action.viewData', uri: 网址 };
    上下文.startAbility(want).catch(() => {
      promptAction.showToast({ message: '打不开这个地址：' + 网址 });
    });
  }

  发请求(网址: string): void {
    const 请求 = http.createHttp();
    请求.request(网址, { method: http.RequestMethod.GET }, (错, 数据) => {
      请求.destroy();
      if (!错) {
        promptAction.showToast({ message: String(数据.result).slice(0, 80) });
      } else {
        promptAction.showToast({ message: '请求失败：' + 网址 });
      }
    });
  }
}
`;

  const 文件 = 组装鸿蒙工程(页面代码, {
    应用名: 应用名, 包名: 包名, 页面名: 页面名, 版本名: 版本名,
    图片数据: 选项.图片数据 || {},
  }, 信息);

  return {
    类型: '鸿蒙',
    ets: 页面代码,
    文件: 文件,
    预览html: 预览html,
    应用名: 应用名,
    包名: 包名,
    页面名: 页面名,
    媒体: 信息.媒体,
    警告: 信息.警告,
    token数: 记.length - 1,
    node数: 统计节点(语法树),
    耗时: Date.now() - 开始,
  };
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { 编译鸿蒙, 词法分析, 解析器, 编译错误 };
}
if (typeof window !== 'undefined') {
  window.LNYE = { 编译鸿蒙, 词法分析, 解析器, 编译错误, 样式映射, 值翻译表, 标签映射, 自闭合标签, 原生HTML属性, 布尔HTML属性, 长度属性, 鸿蒙组件表 };
}