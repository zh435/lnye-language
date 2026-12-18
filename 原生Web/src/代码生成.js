/* ============================================================
 * LNYE 原生编译器 · 代码生成
 *   语法树 → 原生 HTML + CSS + 少量 JS（零框架、零构建依赖，双击就能开）
 *   能力：中文标签、中文 CSS 属性、样式类复用、变量、如果/否则、重复、文字插值 {{}}、
 *        事件（点击/输入/…→ on*）、组件（组件 名(参数){} + <名 参数="值"> + <槽>）、原生 css/js/html 直通
 * ============================================================ */
'use strict';

/* 中文标签 → HTML 标签 */
const 标签表 = {
  '页面': 'div', '容器': 'div', '块': 'div', '行': 'div', '列': 'div', '卡片': 'div', '面板': 'div',
  '文字': 'span', '文本': 'span', '标题': 'h1', '小标题': 'h2', '段落': 'p', '强调': 'strong', '弱化': 'em',
  '按钮': 'button', '链接': 'a', '图片': 'img', '图标': 'i',
  '输入框': 'input', '多行输入': 'textarea', '下拉框': 'select', '选项': 'option', '开关': 'input',
  '列表': 'ul', '项': 'li', '分割线': 'hr',
  '表格': 'table', '表头': 'thead', '表体': 'tbody', '行2': 'tr', '单元格': 'td', '表头格': 'th',
  '表单': 'form', '标签': 'label',
  '视频': 'video', '音频': 'audio', '画布': 'canvas', '内联框': 'iframe',
  '页头': 'header', '页脚': 'footer', '主体': 'main', '区段': 'section', '文章': 'article', '旁注': 'aside',
  '导航': 'nav', '详情': 'details', '摘要': 'summary'
};

/* 中文属性 → CSS（值为字符串则直接拼；特殊值在 生成样式 里处理） */
const 样式表 = {
  '宽': 'width', '高': 'height', '最大宽': 'max-width', '最小宽': 'min-width', '最大高': 'max-height', '最小高': 'min-height',
  '背景': 'background', '背景色': 'background-color', '背景图': 'background-image', '背景大小': 'background-size',
  '背景位置': 'background-position', '背景重复': 'background-repeat',
  '颜色': 'color', '字号': 'font-size', '字重': 'font-weight', '字体': 'font-family', '行高': 'line-height',
  '字距': 'letter-spacing', '文字对齐': 'text-align', '行内对齐': 'vertical-align', '白空格': 'white-space',
  '装饰': 'text-decoration', '首行缩进': 'text-indent',
  '圆角': 'border-radius', '边框': 'border', '边框宽': 'border-width', '边框色': 'border-color', '边框样式': 'border-style',
  '内边距': 'padding', '上内边距': 'padding-top', '右内边距': 'padding-right', '下内边距': 'padding-bottom', '左内边距': 'padding-left',
  '外边距': 'margin', '上外边距': 'margin-top', '右外边距': 'margin-right', '下外边距': 'margin-bottom', '左外边距': 'margin-left',
  '位置': 'position', 'top': 'top', 'left': 'left', 'right': 'right', 'bottom': 'bottom', '层级': 'z-index',
  '透明度': 'opacity', '阴影': 'box-shadow', '文字阴影': 'text-shadow', '变换': 'transform', '变换原点': 'transform-origin',
  '过渡': 'transition', '动画': 'animation', '滤镜': 'filter', '模糊': 'backdrop-filter',
  '溢出': 'overflow', '显示': 'display', '光标': 'cursor', '弹性': 'flex-direction', '换行': 'flex-wrap',
  '主轴对齐': 'justify-content', '交叉轴对齐': 'align-items', '自身对齐': 'align-self', '间隔': 'gap',
  '网格列': 'grid-template-columns', '网格行': 'grid-template-rows', '列数': 'column-count',
  '描边宽度': 'text-stroke-width', '描边颜色': 'text-stroke-color',
  '浮动': 'float', '清除': 'clear', '排列': 'order', '伸缩': 'flex', '伸缩比例': 'flex-grow'
};

/* 中文值 → CSS 值 */
const 值表 = {
  '居中': 'center', '左对齐': 'left', '右对齐': 'right', '两端对齐': 'justify',
  '横排': 'row', '竖排': 'column', '横排反向': 'row-reverse', '竖排反向': 'column-reverse',
  '居中显示': 'center', '横向居中': 'center', '纵向居中': 'center',
  '相对': 'relative', '绝对': 'absolute', '固定': 'fixed', '静止': 'static', '粘性': 'sticky',
  '隐藏': 'none', '块级': 'block', '行内': 'inline', '行内块': 'inline-block', '弹性盒': 'flex', '网格': 'grid',
  '自动': 'auto', '粗体': 'bold', '常规': 'normal', '细体': '300',
  '覆盖': 'cover', '包含': 'contain', '不重复': 'no-repeat', '重复': 'repeat',
  '手型': 'pointer', '默认光标': 'default', '可移动': 'move',
  '横向滚动': 'auto', '不换行': 'nowrap', '换行显示': 'pre-wrap', '换行': 'wrap', '无': 'none', '实线': 'solid', '虚线': 'dashed', '点线': 'dotted'
};

/* 中文事件 → DOM 事件 */
const 事件表 = {
  '点击': 'click', '双击': 'dblclick', '输入': 'input', '改变': 'change', '提交': 'submit',
  '获得焦点': 'focus', '失去焦点': 'blur', '按下': 'mousedown', '抬起': 'mouseup',
  '移入': 'mouseenter', '移出': 'mouseleave', '移动': 'mousemove',
  '载入': 'load', '滚动': 'scroll', '右键': 'contextmenu'
};

/* 不是 CSS、要当 HTML 属性直传的 */
const 原生属性表 = {
  '类名': 'class', 'id': 'id', '类型': 'type', '名称': 'name', '值': 'value', '占位': 'placeholder',
  '链接': 'href', '目标': 'target', '地址': 'src', '替代文字': 'alt', '提示': 'title',
  '禁用': 'disabled', '只读': 'readonly', '必填': 'required', '多选': 'multiple', '已选': 'checked',
  '行数': 'rows', '列数2': 'cols', '步长': 'step', '最小': 'min', '最大': 'max',
  '动作': 'action', '方法': 'method', '编号': 'for', '语言': 'lang'
};

const 自闭合标签 = { img: 1, input: 1, hr: 1, br: 1, meta: 1, link: 1, source: 1 };

function 是颜色(v) {
  return typeof v === 'string' && (/^#[0-9a-f]{3,8}$/i.test(v) || /^(rgb|rgba|hsl|hsla)\(/i.test(v) || /^[a-z]+$/i.test(v) && v.length <= 20);
}

/* ---------------- 表达式求值（编译期） ---------------- */
function 求值(节点, 环境) {
  switch (节点.类型) {
    case '字面': return 节点.值;
    case '变量': {
      if (Object.prototype.hasOwnProperty.call(环境, 节点.名)) return 环境[节点.名];
      // 中文值词（居中 / 粗体 / 绝对 …）当字面量用，不算变量
      if (值表[节点.名] || 节点.名 === '换行') return 节点.名;
      throw new Error('用了没定义的变量「' + 节点.名 + '」，先用「让 ' + 节点.名 + ' = ...」声明');
    }
    case '一元': {
      const v = 求值(节点.子, 环境);
      if (节点.运算 === '非') return !v;
      if (节点.运算 === '负') return -Number(v);
      return v;
    }
    case '二元': {
      const a = 求值(节点.左, 环境);
      if (节点.运算 === '与') return a ? 求值(节点.右, 环境) : a;
      if (节点.运算 === '或') return a ? a : 求值(节点.右, 环境);
      const b = 求值(节点.右, 环境);
      switch (节点.运算) {
        case '+':
          if (typeof a === 'string' || typeof b === 'string') return String(a) + String(b);
          return Number(a) + Number(b);
        case '-': return Number(a) - Number(b);
        case '*': return Number(a) * Number(b);
        case '/': return Number(a) / Number(b);
        case '%': return Number(a) % Number(b);
        case '==': return String(a) === String(b) || a === b;
        case '!=': return !(String(a) === String(b) || a === b);
        case '>': return Number(a) > Number(b);
        case '<': return Number(a) < Number(b);
        case '>=': return Number(a) >= Number(b);
        case '<=': return Number(a) <= Number(b);
      }
      return null;
    }
  }
  throw new Error('算不了这个表达式');
}

/* 字符串插值：文字 = "共 {{ 数量 }} 个" */
function 插值(s, 环境) {
  if (typeof s !== 'string') return s;
  return s.replace(/\{\{\s*([^}]+?)\s*\}\}/g, function (_, 名) {
    const k = 名.trim();
    if (Object.prototype.hasOwnProperty.call(环境, k)) {
      const v = 环境[k];
      return v === null || v === undefined ? '' : String(v);
    }
    return _;
  });
}

function 转义(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function 小写转横线(s) {
  return String(s).replace(/[A-Z]/g, function (m) { return '-' + m.toLowerCase(); });
}

/* ---------------- 主流程 ---------------- */
function 编译原生(源码, 选项) {
  const 选 = 选项 || {};
  const t0 = Date.now();
  const 词 = (typeof module !== 'undefined' ? require('./词法分析.js') : window.LNYE原生);
  const 法 = (typeof module !== 'undefined' ? require('./语法分析.js') : window.LNYE原生);
  const 记号 = 词.词法分析(源码, { 文件: 选.文件 });
  const 树 = 法.语法分析(记号, 源码, { 文件: 选.文件 });

  const 警告 = [];
  const 警告集 = Object.create(null);
  function 警(文) { if (!警告集[文]) { 警告集[文] = 1; 警告.push(文); } }
  const 环境 = Object.create(null);
  const 类表 = Object.create(null);   // 样式名 → 声明数组
  const 附加CSS = [];
  const 附加JS = [];
  const 附加HTML头 = [];
  let 文档标题 = 选.标题 || 'LNYE 页面';
  let 文档语言 = 'zh-CN';
  let 页面节点 = null;
  const 统计 = { 元素: 0, 样式类: 0, 条件: 0, 循环: 0, 组件: 0 };
  const 组件表 = Object.create(null);   // 组件名 → { 参数, 体 }
  const 槽栈 = [];                      // 组件调用时的子元素，用 <槽> 插进来
  let 组件深度 = 0;
  const 组件嵌套上限 = 16;

  function 取值(节点) {
    let v;
    try {
      v = 求值(节点, 环境);
    } catch (e) {
      // 属性值里写裸词（white / 居中 / 绝对 …）当字符串用；条件里写错变量仍然报错
      if (节点 && 节点.类型 === '变量') return 插值(节点.名, 环境);
      throw e;
    }
    return 插值(v, 环境);
  }

  function 类名样式(声明表) {
    const 名 = 'ly-' + (Object.keys(类表).length + 1) + '-' + Math.random().toString(36).slice(2, 6);
    类表[名] = 声明表;
    return 名;
  }

  /* 组件调用：把组件体在当前环境下展开 */
  function 展开组件(节点, 缩进) {
    统计.组件++;
    if (组件深度 >= 组件嵌套上限) {
      throw new Error('第 ' + (节点.行 || '?') + ' 行：组件「' + 节点.标签 + '」套得太深了（' + 组件嵌套上限 + ' 层），是不是自己套自己了');
    }
    const 定 = 组件表[节点.标签];
    const 传入 = Object.create(null);
    let 子文字 = null;
    (节点.属性 || []).forEach(function (a) {
      if (a.名 === '文字' || a.名 === '内容') { 子文字 = String(取值(a.值)); return; }
      传入[a.名] = 取值(a.值);
    });
    定.参数.forEach(function (p) {
      if (!(p in 传入)) 警('组件「' + 节点.标签 + '」没给参数「' + p + '」，已当空值');
    });
    Object.keys(传入).forEach(function (k) {
      if (定.参数.indexOf(k) < 0) 警('组件「' + 节点.标签 + '」没有参数「' + k + '」，已忽略');
    });

    // 给参数换上新值，退出时原样还回去（不污染外面的同名变量）
    const 键们 = 定.参数.concat(['内容', '循环序号']);
    const 备份 = 键们.map(function (k) {
      return [k, Object.prototype.hasOwnProperty.call(环境, k), 环境[k]];
    });
    定.参数.forEach(function (p) {
      环境[p] = (p in 传入) ? 传入[p] : '';
    });
    环境['内容'] = 子文字 === null ? '' : 子文字;

    组件深度++;
    槽栈.push(节点.子 || []);
    let 片;
    try {
      片 = 定.体.map(function (s) { return 生成语句(s, 缩进); }).filter(Boolean);
    } finally {
      槽栈.pop();
      组件深度--;
      备份.forEach(function (b) {
        if (b[1]) 环境[b[0]] = b[2];
        else delete 环境[b[0]];
      });
    }
    return 片.length ? 片.join('\n') : null;
  }

  /* 生成一个元素的 HTML */
  function 生成元素(节点, 缩进) {
    // 组件比内置标签优先
    if (组件表[节点.标签]) return 展开组件(节点, 缩进);

    // <槽>：组件调用处传进来的子元素
    if (节点.标签 === '槽' || 节点.标签 === '插槽') {
      if (!槽栈.length) { 警('「<槽>」只能写在组件里'); return null; }
      return 槽栈[槽栈.length - 1].map(function (c) { return 生成语句(c, 缩进); }).filter(Boolean).join('\n') || null;
    }

    统计.元素++;
    let 标签 = 标签表[节点.标签];
    if (!标签) {
      if (/[\u4e00-\u9fa5]/.test(节点.标签)) {
        标签 = 'div';
        警('标签「' + 节点.标签 + '」没有内置（按 div 处理，有同名「样式」会自动套上）');
      } else {
        标签 = 节点.标签;   // 直接写 <div> <section> 这类原生标签就原样输出
      }
    }
    const 样式 = [];
    const 属性 = [];
    const 类 = [];
    let 文字 = null;
    const 子HTML = [];

    (节点.属性 || []).forEach(function (a) {
      const 名 = a.名;

      if (名 === '__样式引用') {
        const 引用名 = String(a.值.值);
        if (!类表[引用名]) {
          // 元素内写的 样式 名字 { } 直接落成类
          if (a.声明) { 类表[引用名] = a.声明; }
          else { 警('用了没定义的样式「' + 引用名 + '」'); return; }
        }
        // 把类里的声明展开到当前元素（更可控，不污染全局同名类）
        a.声明 = 类表[引用名];
        a.声明.forEach(function (d) {
          const r = 处理样式(d.名, 求值(d.值, 环境));
          if (r) { 样式.push(r[0]); if (r[1]) 属性.push(r[1]); }
        });
        return;
      }

      if (名 === '文字' || 名 === '内容') { 文字 = String(取值(a.值)); return; }
      if (名 === '样式') {
        const 引 = String(取值(a.值));
        const 表2 = 类表[引];
        if (!表2) { 警('用了没定义的样式「' + 引 + '」'); return; }
        表2.forEach(function (d) {
          const rr = 处理样式(d.名, 求值(d.值, 环境));
          if (rr) { 样式.push(rr[0]); if (rr[1]) 属性.push(rr[1]); }
        });
        return;
      }
      if (名 === '类名' || 名 === '类') { 类.push(String(取值(a.值))); return; }

      if (事件表[名]) {
        const 代码 = String(取值(a.值));
        属性.push('on' + 事件表[名] + '="' + 转义(代码) + '"');
        return;
      }

      if (原生属性表[名]) {
        const v = 取值(a.值);
        if (v === true) 属性.push(原生属性表[名]);
        else if (v === false || v == null) { /* 不输出 */ }
        else 属性.push(原生属性表[名] + '="' + 转义(v) + '"');
        return;
      }

      const r = 处理样式(名, 取值(a.值));
      if (r) { 样式.push(r[0]); if (r[1]) 属性.push(r[1]); }
    });

    // 标签名和某个「样式」同名 → 自动带上那个类（<卡片> 就用 样式 卡片 的样式）
    if (类表[节点.标签] && 类.indexOf(节点.标签) < 0) 类.push(节点.标签);

    // 行 / 列 默认弹性
    if (节点.标签 === '行' && !样式.some(function (s) { return s.indexOf('display') === 0; })) 样式.unshift('display:flex');
    if (节点.标签 === '列' && !样式.some(function (s) { return s.indexOf('display') === 0; })) 样式.unshift('display:flex;flex-direction:column');
    if (节点.标签 === '卡片') { /* 预留：主题化 */ }

    // 子节点
    let 子 = 节点.子 || [];
    子.forEach(function (c) {
      if (!c) return;
      const r = 生成语句(c, 缩进 + '  ');
      if (r) 子HTML.push(r);
    });

    if (节点.标签 === '图片' && !属性.some(function (x) { return x.indexOf('src=') === 0; })) {
      属性.push('alt=""');
    }

    const 行缩 = 缩进;
    const 内 = [];
    if (样式.length) 内.push('style="' + 转义(样式.join(';')) + '"');
    const 类串 = 类.length ? 'class="' + 转义(类.join(' ')) + '"' : '';
    const 属性串 = (类串 ? ' ' + 类串 : '') + (属性.length ? ' ' + 属性.join(' ') : '') + (内.length ? ' ' + 内.join(' ') : '');

    if (自闭合标签[标签] && !子HTML.length && 文字 === null) {
      return 行缩 + '<' + 标签 + 属性串 + '>';
    }
    const 内文 = (文字 !== null ? 转义(文字) : '') + (子HTML.length ? '\n' + 子HTML.join('\n') + '\n' + 行缩 : '');
    return 行缩 + '<' + 标签 + 属性串 + '>' + 内文 + '</' + 标签 + '>';
  }

  /* 中文属性/值 → "css: 值" 或 HTML 属性 */
  function 处理样式(名, 值) {
    if (值 === undefined) return null;
    if (值 === null || 值 === false) return null;
    if (值 === true) return null;

    const 键 = 样式表[名] || (/^[a-z-]+$/.test(名) ? 名 : null);
    if (!键) { 警('不认识的属性「' + 名 + '」，已忽略（想直传 HTML 属性请用 类名/id/地址/链接 等）'); return null; }

    let 值串 = 值;
    if (typeof 值 === 'number') {
      // 无单位数字：长度类补 px，其余保持数字
      const 无单位类 = /^(opacity|z-index|order|flex-grow|line-height|font-weight|column-count|flex)$/.test(键);
      值串 = 无单位类 ? String(值) : (值 === 0 ? '0' : 值 + 'px');
    } else {
      值串 = String(值);
      if (值表[值串]) 值串 = 值表[值串];
      if (键 === 'opacity' && /^[0-9.]+$/.test(值串)) { /* 保持数字 */ }
      if (键 === 'z-index' && /^[0-9-]+$/.test(值串)) { /* 保持数字 */ }
      if (键 === 'font-weight' && /^[0-9]+$/.test(值串)) { /* 保持数字 */ }
    }

    // text-stroke 是 WebKit 私有，补前缀
    if (键 === 'text-stroke-width') return ['-webkit-text-stroke-width:' + 值串, null];
    if (键 === 'text-stroke-color') return ['-webkit-text-stroke-color:' + 值串, null];

    // 背景图：纯文件名自动补 url()
    if (键 === 'background-image' && 值串 && 值串.indexOf('url(') !== 0 && 值串.indexOf('http') !== 0 && 值串.indexOf('linear-gradient') !== 0 && 值串.indexOf('radial-gradient') !== 0) {
      值串 = 'url("' + 值串.replace(/"/g, '') + '")';
    }

    return [键 + ':' + 值串, null];
  }

  /* 执行一条语句，返回 HTML 片段或 null */
  function 生成语句(节点, 缩进) {
    switch (节点.类型) {
      case '变量声明':
        环境[节点.名] = 求值(节点.值, 环境);
        return null;
      case '赋值': {
         // 顶层属性：标题 / 语言
        if (节点.名 === '标题' || 节点.名 === '文档标题') { 文档标题 = String(取值(节点.值)); return null; }
        if (节点.名 === '语言') { 文档语言 = String(取值(节点.值)); return null; }
        环境[节点.名] = 求值(节点.值, 环境);
        return null;
      }
      case '样式定义':
        类表[节点.名] = 节点.表;
        统计.样式类++;
        return null;
      case '组件定义':
        组件表[节点.名] = { 参数: 节点.参数.slice(), 体: 节点.体 };
        return null;
      case '如果': {
        统计.条件++;
        const 真 = 求值(节点.条件, 环境);
        const 支 = 真 ? 节点.真支 : 节点.假支;
        if (!支) return null;
        const 片 = 支.map(function (s) { return 生成语句(s, 缩进); }).filter(Boolean);
        return 片.length ? 片.join('\n') : null;
      }
      case '重复': {
        统计.循环++;
        const n = Number(求值(节点.次数, 环境));
        if (!isFinite(n) || n <= 0) return null;
        if (n > 2000) throw new Error('重复次数太大（' + n + '），编译期展开最多 2000 次');
        const 片 = [];
        for (let i = 0; i < n; i++) {
          环境['循环序号'] = i + 1;
          片.push(节点.体.map(function (s) { return 生成语句(s, 缩进); }).filter(Boolean).join('\n'));
        }
        return 片.filter(Boolean).join('\n');
      }
      case '输出':
        return null;
      case '原文':
        if (节点.类 === 'css') { 附加CSS.push(节点.内容); return null; }
        if (节点.类 === 'js') { 附加JS.push(节点.内容); return null; }
        if (节点.类 === 'html') { 附加HTML头.push(节点.内容); return null; }
        警('「原生 ' + 节点.类 + '」只支持 css / js / html');
        return null;
      case '元素': {
        const html = 生成元素(节点, 缩进);
        if (节点.标签 === '页面' && !页面节点) 页面节点 = 节点;
        return html;
      }
    }
    return null;
  }

  /* 顶层：先跑变量/样式，再生成 DOM，保证顺序无关 */
  const 顶片 = [];
  树.语句.forEach(function (s) {
    if (s.类型 === '变量声明' || s.类型 === '赋值' || s.类型 === '样式定义' || s.类型 === '组件定义') {
      const r = 生成语句(s, '  ');
      if (r) 顶片.push(r);
    }
  });
  树.语句.forEach(function (s) {
    if (s.类型 === '变量声明' || s.类型 === '赋值' || s.类型 === '样式定义' || s.类型 === '组件定义') return;
    const r = 生成语句(s, '  ');
    if (r) 顶片.push(r);
  });

  const 类CSS = Object.keys(类表).filter(function (k) { return !k.match(/^ly-/); }).map(function (k) {
    const 声明 = 类表[k].map(function (d) {
      const r = 处理样式(d.名, 求值(d.值, 环境));
      return r ? r[0] : null;
    }).filter(Boolean).join(';');
    return '.' + k + '{' + 声明 + '}';
  }).join('\n');

  const 基础CSS = [
    '*,*::before,*::after{box-sizing:border-box}',
    'html,body{margin:0;padding:0}',
    'body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;line-height:1.6;color:#1f2430;background:#fff}',
    'button{font:inherit;cursor:pointer}',
    'img{max-width:100%;display:block}'
  ].join('\n');

  const html = [
    '<!doctype html>',
    '<html lang="' + 转义(文档语言) + '">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>' + 转义(文档标题) + '</title>',
    附加HTML头.join('\n'),
    '<style>',
    基础CSS,
    类CSS,
    附加CSS.join('\n'),
    '</style>',
    '</head>',
    '<body>',
    顶片.join('\n'),
    附加JS.length ? '<script>\n' + 附加JS.join('\n') + '\n</script>' : '',
    '</body>',
    '</html>',
    ''
  ].filter(function (x) { return x !== ''; }).join('\n');

  return {
    类型: '原生HTML',
    html: html,
    标题: 文档标题,
    警告: 警告,
    统计: 统计,
    变量: Object.assign({}, 环境),
    耗时: Date.now() - t0,
    节点数: 统计.元素
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { 编译原生, 标签表, 样式表, 值表, 事件表 };
if (typeof window !== 'undefined') window.LNYE原生 = Object.assign(window.LNYE原生 || {}, { 编译原生, 标签表, 样式表, 值表, 事件表 });