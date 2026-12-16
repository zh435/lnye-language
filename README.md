# LNYE · 玲语言 鸿蒙编译器 v1.0.12

> LAIN 玲音集团 · 领樾科技 ｜ 用中文写界面 → 编译成**鸿蒙原生 ArkTS / ArkUI（.ets）+ 完整 DevEco Studio 工程**

LNYE（玲语言）是一门中文声明式界面语言：同一份 `.lnye` 源码，编译成鸿蒙 ArkTS/ArkUI 页面和一整套可直接用 DevEco Studio 打开、签名、打包 `.hap` 的工程。

**v1.0.2 起只保留鸿蒙这一个编译目标**：原先的网页（HTML/CSS/JS）后端、目标切换、网页导出与网页版手册已全部移除，核心、编辑器、联想词库、代码片段、内置手册统一为鸿蒙内容。**v1.0.4 起新增零依赖云端账号同步服务**，同一账号可在手机 / 电脑间互通 `.lnye` 文件。早期「网页 + 鸿蒙双后端」的 v1.0.0 与 v0.9.x 网页版仍保留在 [Releases](https://github.com/zh435/lnye-language/releases) 与 git 历史中。

鸿蒙相关内容统一归拢在 [`HarmonyOS/`](HarmonyOS/README.md) 专区（DevEco 工程、鸿蒙编译器 App 源码、生成器与测试、云端同步服务）。

---

## 一、产物与用法

| 方式 | 怎么开 | 说明 |
| --- | --- | --- |
| **手机 App** | 下载 Release 里的 `LNYE-Harmony-Compiler-v1.0.12.apk` 安装 | 包名 `com.lain.lnye.harmony`，versionName `1.0.12` / versionCode `13`，独立签名，与旧网页版主 App（`com.lain.lnye`）互不覆盖、可同时安装；图标右下角带 HarmonyOS 角标 |
| **电脑单文件编辑器** | 双击根目录 `LNYE编译器.html` | 核心已内联，无需 Node，浏览器直接打开（这是编辑器本身，不是编译产物） |
| **电脑源码版编辑器** | 打开 `编辑器.html`（同目录需有 `核心.js`） | 开发调试用，改完核心可即时验证 |
| **命令行生成工程** | `node HarmonyOS/tools/构建鸿蒙工程.js HarmonyOS/tools/示例.lnye 输出目录 "玲音 Demo" Index` | 直接产出完整鸿蒙工程目录 |
| **云端同步服务** | `node HarmonyOS/云端服务/server.js`，浏览器开 `http://localhost:8080/` | 零依赖，账号注册 / 登录 / 同账号多设备互通 `.lnye`，详见[第七节](#七账号与云同步v104) |

命令行示例（在仓库根目录执行）：

```bash
# 生成示例工程到 ./我的鸿蒙工程
node HarmonyOS/tools/构建鸿蒙工程.js HarmonyOS/tools/示例.lnye ./我的鸿蒙工程 "玲音 Demo" Index

# 或用简化入口（无参数时默认读 HarmonyOS/tools/示例.lnye）
node 编译器.js
```

> 手机 App 是**安卓 WebView 壳**（在安卓手机上运行编辑器、生成鸿蒙工程），不是鸿蒙原生 HAP；纯血 HarmonyOS NEXT 不能安装 APK，但你写的 LNYE 代码可以编成 HAP 工程。

---

## 二、编辑器能做什么（v1.0.12）

- **只编鸿蒙**：点「编译 / 编译预览 / Ctrl+Enter」直接得到 `.ets` 页面和一整套鸿蒙工程；预览区显示按 ArkUI 规则排版的近似渲染，「生成代码」看 `Index.ets` 全文；右上「鸿蒙工程」导出 zip（App 内写进当前项目根目录，电脑直接下载）。
- **自动联想**：组件候选来自鸿蒙组件表（页面 / 卡片 / 行 / 列 / 文字 / 按钮 / 图片 / 输入框 / 列表 / 项 / 分割线…），属性与取值均为中文鸿蒙属性；代码片段库全部改写为鸿蒙中文块写法（页面骨架、卡片、按钮、输入框、横排行、竖排列、图片、列表、点击交互、点击改文字、锁屏 / 灵动岛模板、液态玻璃卡片等）。
- **VSCode 风界面**：底部导航「代码 / 预览 / 文件」，左上 ☰ 抽屉切换项目；多标签、自动保存 + 草稿、行号、实时行列、自动缩进、一键整理缩进、括号引号补全、语法高亮、窄屏自适应；滚动条与行号 / 光标严格同源，不会错位。
- **手机文件桥**：SAF 授权文件夹当项目，多项目切换、新建 / 打开 / 保存 / 重命名 / 删除 `.lnye`；选图（相册直取 + 文件管理器兜底 + 项目内图片浏览器 + 网址下载）都经过「魔数 + 解码校验 → 重编码标准 JPEG」管线，坏图不会进项目；选图先在本地 canvas 压缩（最长边 1280、JPEG 80，透明图保留 PNG），避免超长截图把编辑器卡爆。
- **图片真实打包**：导出工程时把项目里的**真实图片字节**按原格式打进 `entry/src/main/resources/base/media/`（读不到才回退占位图并在导入说明里标 ⚠️），支持 `data:image/...;base64` 内联图，扩展名与真实编码自动对齐。
- **新视觉能力**：液态玻璃（`背景模糊半径` / `背景模糊样式` / `沉浸光感`）、空心 / 描边文字（`<空心文字>` 或 `描边宽度` / `描边颜色`，鸿蒙端用 Canvas + `strokeText` 绘制）、`居中=左上/左/右上/下` 方位映射、`变换`（平移 / 缩放 / 旋转 / 变换原点）。
- **云端同步**：顶栏「云 / 登录」弹层完成注册 / 登录 / 上传 / 打开 / 删除，同一账号多设备共享文件，打开的云端文件改动静止后自动同步。
- **内置手册**：11 章纯鸿蒙手册（上手、语法、组件、属性、取值、交互、图片、导出、编辑器、报错、能力边界），含液态玻璃配方、居中方位、锁屏模板等新章节。

---

## 三、鸿蒙语法速查

```lnye
让 主色 = "#2F6BFF"

样式 白卡 {
  背景色 = "#FFFFFF";
  圆角 = 16;
  内边距 = 16;
  边框 = "1px solid #E6EAF2";
}

<页面> {
  宽 = "100%";
  背景色 = "#F4F6FA";
  内边距 = 20;

  <卡片> {
    用 = "白卡";
    <文字> { 名称 = "标题"; 文字 = "你好，鸿蒙"; 字号 = 22; 字重 = "bold"; 颜色 = "#1F2430" }
    <按钮> {
      文字 = "改标题";
      背景色 = 主色;
      圆角 = 12;
      高 = 46;
      点击 = { 改文字 = { 目标 = "标题"; 内容 = "被改掉了" } }
    }
    <图片> { 地址 = "images/tou.jpg"; 宽 = 56; 高 = 56; 圆角 = 28 }
  }
}
```

要点：属性一律写在元素后面的 `{ }` 里，`<标签 属性="值"> { }` 是非法混写；变量与样式在编译期求值；条件 / 循环（`如果 … 否则`、`重复 N 次 用 i`）编译期静态展开。

更多新写法：

```lnye
<!-- 液态玻璃卡片 -->
<卡片> { 背景色 = "#59FFFFFF"; 背景模糊半径 = 20; 背景模糊样式 = "常规"; 圆角 = 24; 内边距 = 16 }

<!-- 空心描边大时间（鸿蒙端自动生成 Canvas strokeText） -->
<空心文字> { 文字 = "12:06"; 字号 = 100; 描边宽度 = 3; 描边颜色 = "#FFFFFF"; 宽 = 300 }

<!-- 方位：左上 / 左 / 右上 / 下 -->
<文字> { 文字 = "左上角"; 居中 = "左上" }
```

---

## 四、生成的鸿蒙工程（19 个文件）

| 路径 | 说明 |
| --- | --- |
| `AppScope/app.json5`、`resources/base/element/string.json`、`media/app_icon.png` | 应用级配置、名称、图标（示例 bundleName `com.lain.lnye.demo`） |
| `build-profile.json5`、`hvigorfile.ts`、`oh-package.json5` | 工程级构建配置 |
| `entry/build-profile.json5`、`entry/hvigorfile.ts`、`entry/oh-package.json5` | entry 模块配置（无多余 ohosTest target） |
| `entry/src/main/module.json5` | 入口 ability；`actions: ["ohos.want.action.home"]`、`entities: ["entity.system.home"]`、已声明 `ohos.permission.INTERNET` |
| `entry/src/main/ets/pages/Index.ets` | 中文界面编译出的 ArkTS 页面（空心字等会生成 Canvas 绘制） |
| `entry/src/main/ets/entryability/EntryAbility.ets` | Ability 入口 |
| `entry/src/main/resources/base/{element,profile,media}` | 颜色 / 字符串 / 页面表 / 图标 / 本地图（真实字节或占位图） |
| `鸿蒙导入说明.md` | 导入步骤 + 本地图清单（每张图 ✅ 已打包 / ⚠️ 回退占位） |

仓库里已生成好一份可直接打开的工程：[`HarmonyOS/DevEco-Project/`](HarmonyOS/DevEco-Project/README.md)（19 个生成文件 + 1 份手写 README，共 20 个文件）。

**导入 DevEco**：解压 Release 的工程 zip（或直接用仓库 `HarmonyOS/DevEco-Project/`）→ DevEco Studio 5.0（HarmonyOS NEXT，API 12+）→ `File → Open` 选**工程根目录**（含 `AppScope/`、`entry/`、`build-profile.json5` 的那层，不要只选 `entry/`）→ 等 hvigor 同步 → `File → Project Structure → Signing Configs` 勾 **Automatically generate signature** → Run / Build Hap。

---

## 五、图片与网络

- **网络图**：`地址 = "https://..."` 直接生成 `Image('https://...')`，由鸿蒙系统联网加载；工程已声明 `ohos.permission.INTERNET`。编辑器默认示例用的就是在线图（`aka.doubaocdn.com`，国内可稳定访问）。
- **本地图（v1.0.7 起真实打包）**：`地址 = "images/tou.jpg"` 生成 `Image($r('app.media.tou'))`；导出工程时编辑器通过原生桥（App）/ 相对路径 fetch（网页）读出项目里的**真实图片字节**，按原格式（jpg / png / webp / gif）原样打进 `entry/src/main/resources/base/media/`，状态栏显示「图片 n/n 张已打包」，`鸿蒙导入说明.md` 每张图标 ✅。只有读不到图时才回退放一张 64×64 浅灰占位图 `tou.png` 并标 ⚠️，保证解压即可编译。资源名会小写化、非法字符转下划线、重名自动加序号；桥读图会按透明通道 / 原格式重编码（如带透明的 jpg 转 PNG），导出以真实 MIME 决定扩展名，避免「.jpg 里装 PNG 字节」。
- **内联图**：代码里直接写 `data:image/...;base64,...`（网页选图、粘贴图）也会自动登记为媒体资源并打包，不再生成空 `Image`；选图时先 canvas 压缩，图片弹层还提供「一键压缩代码里的内嵌大图」。
- **背景图**：`背景图 = url("images/bg.jpg")` → `.backgroundImage($r('app.media.bg'))`；内联 dataURI 背景图的样式值会统一转义 `&` / `"` / `<` 并自动补 `cover` / `center`，不会再被双引号截断。
- 编辑器预览按浏览器原生规则读图：项目内相对路径、`../`、网络图都直接显示（App 内走 WebView 原生资源拦截 + 虚拟项目域名）；无显式高度的长图预览加 `max-height:60vh; object-fit:contain` 保护。

---

## 六、交互（@State 驱动）

| 写法 | 生成 |
| --- | --- |
| `改文字 = { 目标 = "标题"; 内容 = "新文字" }` | `@State 文字_标题`，点击时赋值 |
| `显示 = "面板"` / `隐藏 = "面板"` | `@State 显示_面板` + `.visibility(...)` |
| `切换显示 = "面板"` | `this.显示_面板 = !this.显示_面板` |
| `改样式 = { 目标 = "标题"; 属性 = "颜色"; 值 = "red" }` | `@State 样式_标题_颜色` 绑定对应修饰符；颜色自动转十六进制 `#FF0000` |
| `提示 = "内容"` | `promptAction.showToast` |
| `打开 = "网址"` | Want 拉起系统浏览器 |
| `请求 = "网址"` | `@kit.NetworkKit` http GET + Toast 回显 |
| `存储 = { 键 = "k"; 值 = "v" }` | `AppStorage.setOrCreate("k", "v")` |

被交互指向的元素要写 `名称` 或 `标识`。

---

## 七、账号与云同步（v1.0.4）

顶栏最左新增「云 / 登录」按钮，弹层里完成注册 / 登录 / 上传 / 打开 / 删除。

- **服务器**：[`HarmonyOS/云端服务/server.js`](HarmonyOS/云端服务/README.md)，零依赖（Node 14+，无需 `npm install`），`node HarmonyOS/云端服务/server.js` 即启动（默认 8080，可传端口或用 `PORT`）；数据落在 `HarmonyOS/云端服务/data/`（`users.json` / `files.json` / `tokens.json`，首次运行自动创建，**已被 `.gitignore` 忽略、绝不入库**）。
- **同一账号跨设备**：手机和电脑连同一 Wi-Fi，地址填 `http://电脑IP:8080`，同一账号登录即可看到同一批 `.lnye`；云端文件打开后改动静止约 1.6 秒自动同步，换设备打开就是最新内容。
- **安全设计**：密码 PBKDF2-SHA256（12 万次迭代 + 每账号随机盐，不存明文）；token 为 24 字节随机数、有效期 7 天、Bearer 鉴权、注销即失效；请求体上限 8MB；文件名清洗 `\ / : * ? " < > |` 并统一补 `.lnye` 后缀；JSON 写入走 tmp + rename 原子替换；接口全 CORS，方便单文件网页直接调用。
- **不登录也能用**：本机文件夹项目、草稿、导出、编译全部照旧，账号只增加「云端一份」这条通道。
- 接口清单、公网部署（务必自行加 HTTPS）见 [`HarmonyOS/云端服务/README.md`](HarmonyOS/云端服务/README.md)。

---

## 八、测试

鸿蒙后端有 **153 项 Node 无头断言**（工程结构 19 文件、JSON 可解析、占位 PNG 魔数、module.json5 桌面 action 与 INTERNET 权限、无 ohosTest target、组件 / 属性映射、@State 交互、改样式颜色十六进制、括号配平、导出不含已删除的网页 `编译`、服务块报错、控制语句展开，以及 v1.0.7–v1.0.12 新增的真实图片字节打包 / dataURI / 扩展名对齐、背景图转义与 ArkTS 变换映射、液态玻璃模糊与材质、选图压缩与图片块、居中方位映射、空心描边字 Canvas 生成等）：

```bash
node HarmonyOS/tools/鸿蒙生成测试.js
# 期望结尾：通过 153 项，失败 0 项 / 全部通过 ✅
```

云端服务另用 Node 内置 http 客户端跑过 14 项冒烟（静态首页、注册 / 登录 / 错误密码、401 鉴权、上传 / 列表 / 读取逐字一致、路径穿越不泄露、非法文件名清洗、删除、注销后 token 立即失效），全部通过。

---

## 九、版本修复记录

### v1.0.12

- **空心 / 描边文字（iOS 锁屏大时间）**：`<文字>` 新增 `描边宽度` + `描边颜色`（或直接写 `<空心文字>` 标签）。不写 `颜色` 时为真空心（内部透明、透出壁纸），写了 `颜色` 则是实心字带描边。预览用 CSS `-webkit-text-stroke` 还原；鸿蒙工程因普通 `Text` 在 API 12 没有描边属性，自动改生成 `Canvas` + `CanvasRenderingContext2D.strokeText`（API 9+ 可用），每个空心字独立 context 成员，`onReady` 里按 vp 坐标绘制。
- **锁屏模板升级为空心时间**：片段库「锁屏 / 灵动岛 / 锁屏时间」改为 100 号空心描边大时间 + 日期 + 灵动岛胶囊（橙点用独立圆点定位）+ 底部半透明横条，输入「锁屏」一键插入。
- 测试从 140 项扩到 153 项（空心字预览 CSS、填充 / 空心切换、标签别名、ArkTS Canvas / context / onReady / strokeText、多画布、普通文字回归共 13 组断言）。

### v1.0.11

- **`居中=左上/左/右上/下` 方位值生效**：此前 `居中` 不管写什么值都强制双向居中，方位被静默忽略；现在按屏幕视觉方位解析（左 / 右管水平、上 / 下管垂直），自动落到 flex 主轴 / 交叉轴，Column / Row 容器自动换轴，预览 CSS 与 ArkTS（`FlexAlign` / `HorizontalAlign` / `VerticalAlign`）一致。
- **锁屏模板与灵动岛指示灯**：新增「锁屏 / 灵动岛 / 锁屏时间」一键模板；指示灯用独立圆点 `<div>`（绝对定位 + 发光阴影），不再用大号文字「.」塞进胶囊导致溢出。
- 测试从 131 项扩到 140 项（方位映射预览 + ArkTS、Row / Column 换轴、无值居中回归共 9 组）。

### v1.0.10

- **修复选图后编辑器卡死 / 代码超长**：原图（超长截图可达几十 MB）不再原样转 base64 塞进代码；选图先经 canvas 压缩到最长边 1280、JPEG 质量 80（带透明通道保留 PNG），实测 311KB 长图压到 21KB；高亮对超过 2000 字符的引号串（dataURI）先掩码再跑正则、最后还原，9MB 代码不再炸栈。
- **选图插入语法修正**：非样式区统一插入鸿蒙 `<图片>` 块（`地址 / 宽 / 高 / 圆角 / 对象适配`），核心同时兼容老的 `<img src>` 写法，修复「预览能显示、导出工程掉回默认图标」。
- **修复内联图触发无效 fetch 404**：dataURI 内联媒体按 `内联base64` 字段跳过网页目录 fetch。
- **长图预览保护**：无显式高度的 `<img>` 加 `max-height:60vh; object-fit:contain`；**导出前强制重新编译**，避免防抖未完成导出旧工程；图片弹层新增「压缩代码里的内嵌大图」（实测 8.99MB → 1.19MB）。
- 测试从 123 项扩到 131 项（8 组），并加 Playwright E2E 覆盖选图压缩 → 插入 → 编译 → 导出 zip 真图字节校验 → 一键压缩全链路。

### v1.0.9

- **液态玻璃（iOS 毛玻璃）属性落地**：新增 `背景模糊半径`（预览 `backdrop-filter:blur()` 带 `-webkit-` 前缀，ArkTS `.backdropBlur(半径)`）、`背景模糊样式`（`薄/常规/厚` → `.backgroundBlurStyle(BlurStyle.Thin/Regular/Thick)` 系统材质）、`沉浸光感`（→ API 12 `.backgroundEffect({ radius, saturation, brightness })`）。
- 手册新增「液态玻璃配方」（半透明底色 + 模糊 + 细描边 + 柔和阴影）；片段库新增玻璃卡片触发词；测试从 113 项扩到 123 项（10 组）。

### v1.0.8

- **修复预览背景图（尤其 `data:image/...` 内联图）不显示**：样式值统一转义 `&` / `"` / `<`，背景图自动补 `background-size:cover; background-position:center`，与 ArkUI `ImageSize.Cover` 对齐。
- **ArkTS 补 `变换` 映射**：`translateX/Y`、`translate`、`scale`、`rotate`、`变换原点` 正确生成 `.translate()/.scale()/.rotate()/.transformOrigin()`，修复「左=50% + translateX(-50%)」居中胶囊在 DevEco 里偏移。
- **固定尺寸根节点不再被强加 `.padding(16)`**（避免绝对定位坐标整体偏移）；状态栏图片计数把内联图计入。
- 测试从 104 项扩到 113 项（9 组），并用无头浏览器实测预览计算样式。

### v1.0.7

- **根治「网上下载的图导入后变成 64×64 灰块、提示成功但不显示」**：导出时把项目里的真实图片字节按原格式原样打进 `media/`，状态栏显示「图片 n/n 张已打包」，导入说明每张图 ✅；只有读不到图才回退占位图并标 ⚠️。
- 支持 `data:image/...;base64` 内联图自动登记打包；**扩展名与真实编码对齐**（按透明通道 / 原格式重编码，以真实 MIME 决定落盘扩展名）。
- 测试从 95 项扩到 104 项（真实字节打包 / dataURI / 占位回退 / 扩展名 4 组）。

### v1.0.6

- **修复编辑器滚动条位置与行号 / 光标错位**：只保留 textarea 一个滚动源，高亮层改内层 `transform: translate(-x,-y)` 跟随，行号列与当前行高亮同源平移。
- **修复打字到底部滚动慢一拍**：输入 / 按键 / 切页 / 窗口变化后补下一帧对齐，并主动把光标行滚进可视区（留一行余量）；光标行高亮、行号高亮、状态栏行列统一由同一函数计算。

### v1.0.5

- **修复内置手册 × 关不掉**：改为向上 `closest` 查找，点在图标子元素上也能关；点击区 34×34 放大到 40×40，新增手册底部整行「关闭手册」大按钮，Esc 仍可关。

### v1.0.4

- **新增单网页版 + 账号体系**：单文件网页内置「云」入口，配套零依赖 `云端服务/server.js` 提供注册 / 登录 / 云端文件列表 / 读写 / 删除，同一账号多设备互通。
- 修 `LNYE文档.取当前()` 不返回标签 id 导致云端绑定拿不到当前标签；修 360px 窄屏云按钮横向溢出；云弹层支持 Esc / 点遮罩 / 点 × 三种关闭方式。

### v1.0.3

- 修复「输入停顿 / 自动保存后页面自动跳到预览」：只有用户主动点「编译 / 编译预览」或按 `Ctrl+Enter` 才切到预览页；自动编译只在后台刷新预览，不打断编辑。

### v1.0.2（相对 v1.0.1）

1. `module.json5` 桌面入口 action 写错：`action.system.home` → `ohos.want.action.home`（否则装到真机桌面不显示入口）。
2. 缺联网权限：`module.json5` 新增 `ohos.permission.INTERNET`。
3. `entry/build-profile.json5` 引用不存在的 ohosTest target：移除，DevEco 同步不再报错。
4. 本地图 `$r('app.media.xxx')` 无资源文件导致 resource not found：导出时自动生成合法占位 PNG，解压即能编译。
5. 改样式写入非法颜色值：中文 / 英文颜色名经 `鸿蒙状态值()` 转成 `#FF0000` 等十六进制。
6. 核心彻底去网页后端，只导出 `编译鸿蒙`；`服务 { }` 给出明确报错文案。
7. 编辑器去网页残留：联想词库只基于鸿蒙组件表，10 个片段全部改写为鸿蒙中文块语法，标题改为「LNYE 鸿蒙编译器」。
8. 手册修正为纯鸿蒙说明；默认示例网络图换源为国内可稳定访问的 `aka.doubaocdn.com`。
9. 清理网页遗留：删除 `服务.js`、`服务.lnye`、`启动全栈.bat`；`编译器.js` 改为直接产出鸿蒙工程。

> 更早的 v1.0.0（网页 + 鸿蒙双后端）与 v0.9.x 网页版见 [Releases](https://github.com/zh435/lnye-language/releases) 与 git 提交历史。

---

## 十、能力边界

- 支持：单页面 ArkUI 界面、静态布局与样式、`@State` 驱动的文字 / 显隐 / 样式切换、Toast、打开网址、GET 请求、AppStorage 存储、真实图片打包、液态玻璃、空心描边字等。
- 不支持（需手写 ArkTS）：多页面路由、自定义组件、`ForEach` 列表数据源、动画、手势。
- 手机 App / 编辑器里的预览是**近似渲染**，不能真编译 HAP；真机效果以 DevEco Studio Run 为准。
- 生成的 `.ets` 不要手改，下次编译会覆盖；要改就改 `.lnye`。
- 云端服务只管「账号 + 文件存取」，不含任何代码执行；`.lnye` 按纯文本存储，不做编译。

---

## 十一、目录结构（开源仓库）

```
lnye-language/
├── 核心.js                 # 唯一编译器核心：LNYE → ArkTS/ArkUI 工程（纯鸿蒙，v1.0.12）
├── 编辑器.html             # 编辑器源码版（手机 App 与电脑版共用，需同目录 核心.js）
├── LNYE编译器.html         # 单文件编辑器（核心已内联，双击即用）
├── 编译器.js               # 命令行入口：直接产出鸿蒙工程目录
├── 构建单文件.js           # 把 编辑器.html + 核心.js 内联成 LNYE编译器.html
├── 编译.bat                # Windows 便捷编译
├── 桌面版/                 # Electron 桌面版源码（main.js / preload.js / package.json / 图标）
├── HarmonyOS/              # ★鸿蒙专区（详见 HarmonyOS/README.md）
│   ├── DevEco-Project/     # DevEco Stage 工程（19 个生成文件 + 手写 README，共 20；DevEco 打开可构建 HAP）
│   ├── Compiler-App/       # 「LNYE 鸿蒙编译器」安卓 App 源码（com.lain.lnye.harmony v1.0.12 / versionCode 13，独立签名 + build_apk.sh）
│   ├── 云端服务/            # ★v1.0.4 新增：零依赖账号云同步 server.js + 启动脚本（data/ 运行时数据不入库）
│   └── tools/              # 构建鸿蒙工程.js + 153 项测试 + 示例.lnye
├── 安卓/                   # 旧网页版主 App（com.lain.lnye，v0.9.6）源码，仅作历史保留，当前主线为 HarmonyOS/
├── LICENSE                 # Apache License 2.0
├── .gitignore
└── README.md
```

---

## 十二、构建「LNYE 鸿蒙编译器」App（可选）

[`HarmonyOS/Compiler-App/`](HarmonyOS/Compiler-App/README.md) 是安卓 WebView 壳的完整源码与开源构建脚本 `build_apk.sh`。需要 Android SDK 34、JDK 17 与自己的签名 keystore（通过环境变量传入，**keystore 与密码绝不入库**）。Release 里的 APK 用独立 keystore 签名，证书 SHA-256：

`c32b6b547061794e69e1300226c23ddbf7b6020aee3554b6e599d5b5952ca9cc`

---

## 十三、开源协议与商标

本项目基于 [Apache License 2.0](LICENSE) 开源。HarmonyOS / DevEco Studio / ArkTS / ArkUI 是华为的商标与技术，本项目为非官方的语言编译器与示例工程，与华为无关。

## 链接

- 源码仓库：<https://github.com/zh435/lnye-language>
- 全部 Release：<https://github.com/zh435/lnye-language/releases>
- 鸿蒙编译器 v1.0.12（APK + DevEco 工程 zip）：<https://github.com/zh435/lnye-language/releases/tag/harmony-v1.0.12>
- 鸿蒙专区说明：[`HarmonyOS/README.md`](HarmonyOS/README.md)
- 云端同步服务：[`HarmonyOS/云端服务/README.md`](HarmonyOS/云端服务/README.md)
- 鸿蒙 HAP 工程构建：[`HarmonyOS/DevEco-Project/README.md`](HarmonyOS/DevEco-Project/README.md)
- 鸿蒙编译器 App 构建：[`HarmonyOS/Compiler-App/README.md`](HarmonyOS/Compiler-App/README.md)
