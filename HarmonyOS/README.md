# HarmonyOS 鸿蒙专区 · LNYE 玲语言编译器

同一份中文 `.lnye` 源码，编译成**鸿蒙原生 ArkTS / ArkUI 工程**，用华为 DevEco Studio 打开即可签名、运行、打包 `.hap`。自 v1.0.2 起，LNYE **只保留鸿蒙这一个编译目标**（网页 HTML/CSS/JS 后端已移除），本专区集中存放所有鸿蒙相关内容；v1.0.4 起新增零依赖云端账号同步服务。

| 子目录 | 是什么 |
| --- | --- |
| [`web/`](web/) | 鸿蒙编译器前端内核：[`核心.js`](web/核心.js)（词法 / 语法 / 生成 / 映射表，纯鸿蒙目标，只导出 `编译鸿蒙()`）、[`编辑器.html`](web/编辑器.html)（开发版界面）、[`LNYE编译器.html`](web/LNYE编译器.html)（核心已内联的单文件网页）、命令行入口 [`编译器.js`](web/编译器.js) 与单文件构建脚本 |
| [`DevEco-Project/`](DevEco-Project/) | 生成好的完整 DevEco Stage 工程（**19 个生成文件 + 1 份手写 README，共 20 个文件**，含本地图真实打包 / 占位 PNG，DevEco Studio 直接 Open，可构建 HAP） |
| [`Compiler-App/`](Compiler-App/) | 「LNYE 鸿蒙编译器」安卓 App 源码（`com.lain.lnye.harmony` **v1.0.15 / versionCode 22**，独立签名，手机上导出鸿蒙工程） |
| [`云端服务/`](云端服务/README.md) | **v1.0.4 新增**：零依赖 Node 账号云同步服务（注册 / 登录 / 同账号多设备互通 `.lnye`，运行时 `data/` 不入库） |
| [`tools/`](tools/) | 鸿蒙工程生成器 CLI、**153 项** Node 无头测试、示例 `.lnye` |

> 鸿蒙编译器 **v1.0.15** 已发布（预发布 Pre-release）：[Release `harmony-v1.0.15`](https://github.com/zh435/lnye-language/releases/tag/harmony-v1.0.15)，内含安卓 APK 与 DevEco 工程 zip 两个资产。
>
> **版本口径（避免混淆）**：本次对外版本号为 **v1.0.15**、内部 `versionCode=22`（可直接覆盖安装旧版）。源码已包含 1.0.13→1.0.16 各次内部迭代的全部修复：rootRel 子文件夹项目隔离、选图存项目 `.资源/` 短路径、图片压缩参数透传、内联图存项目文件、清理未引用图、导出前校验编译成败、文件流异常兜底、`.lnye` 防 SAF 自动补 `.txt` 等。历史号段 1.0.14/1.0.15/1.0.16 是开发期间的内部迭代号，仓库按 Manifest 权威号 v1.0.15 对外发布，**不是**倒退。鸿蒙线均为 Pre-release，主板块 Latest 始终指向独立主编译器 v0.9.6。

---

## 一、几种用法

### 1. 手机上直接用（安卓 App）

下载 Release 里的 `LNYE-Harmony-Compiler-v1.0.15.apk` 安装。它是一个**独立安卓 App**（包名 `com.lain.lnye.harmony`，versionName `1.0.15` / versionCode `22`，独立 keystore 签名，桌面图标带 HarmonyOS 角标），与旧网页版主 App（`com.lain.lnye`）**包名不同、签名不同，可同时安装、互不覆盖**。

在 App 里写 `.lnye` → 编译 → 点「鸿蒙工程」导出 DevEco 工程 zip（经原生桥写进当前项目目录），传到电脑解压即可。

> 注意：这个 APK 是**安卓 WebView 壳**（在安卓手机上运行、用来生成鸿蒙工程），**不是鸿蒙原生 HAP**；纯血 HarmonyOS NEXT 不能安装 APK，但你写的 LNYE 代码能编成鸿蒙 HAP 工程。

### 2. 电脑上出 HAP（推荐，真机 / 模拟器）

1. 下载 Release 里的 `LNYE-Harmony-DevEco-Project-v1.0.15.zip` 解压，或直接用本仓库的 [`DevEco-Project/`](DevEco-Project/)；
2. 安装 **DevEco Studio 5.0**（HarmonyOS NEXT SDK，API 12 / `5.0.0(12)` 及以上）；
3. `File → Open` 选择工程根目录（含 `AppScope/`、`entry/`、`build-profile.json5` 的那一层，**不要**只选里面的 `entry/`）；
4. 等 hvigor 同步完成，`File → Project Structure → Signing Configs` 勾选 **Automatically generate signature**，登录华为账号自动签名；
5. 选真机或模拟器点 ▶ Run，或 `Build → Build Hap(s)/APP(s) → Build Hap(s)`，产物通常在 `entry/build/default/outputs/default/entry-default-signed.hap`。

详细步骤见 [`DevEco-Project/README.md`](DevEco-Project/README.md)。

### 3. 命令行生成工程（无需 DevEco）

需要 Node.js 18+（电脑 / 云主机均可，不需要 DevEco Studio）。在**仓库根目录**执行：

```bash
node HarmonyOS/tools/构建鸿蒙工程.js HarmonyOS/tools/示例.lnye ./我的鸿蒙工程 "玲音 Demo" Index
# 参数依次为：输入 .lnye、输出目录、应用名、页面名（后两个可省略）
```

生成的目录就是可直接用 DevEco Studio 打开的完整工程（ArkTS、配置、路由、图标、真实图片 / 占位图、导入说明，共 19 个文件）。

### 4. 云端账号同步（可选）

```bash
node HarmonyOS/云端服务/server.js        # 默认 8080，可加端口参数
```

浏览器打开 `http://localhost:8080/` 即自动挂载 `web/` 下的单文件编辑器；手机 / 电脑连同一 Wi-Fi，填 `http://电脑局域网IP:8080` 即可同账号互通 `.lnye`。详见 [`云端服务/README.md`](云端服务/README.md)。

---

## 二、能力概览（v1.0.15）

- **组件映射**：页面 / 卡片 / 列 → `Column`，行 / 头部 / 页脚 → `Row`，文字 / 标题 → `Text`，图片 → `Image`，按钮 → `Button`，输入框 → `TextInput`，列表 / 项 → `List` / `ListItem`，分割线 → `Divider` 等。
- **属性映射**：宽高（数字走 vp、百分比带引号）、颜色（中文 / 英文颜色名自动转十六进制）、圆角 / 内外边距（四边拆分）、边框、阴影、flex 主轴 / 交叉轴 / 自身对齐、透明度、层级、可见性、objectFit；v1.0.9 起支持液态玻璃（`背景模糊半径` / `背景模糊样式` / `沉浸光感`），v1.0.11 起 `居中=左上/左/右上/下` 方位值正确映射，v1.0.8 起 `变换`（平移 / 缩放 / 旋转 / 变换原点）完整生成；未识别的 CSS 收进「未映射」提示而不是报错。
- **空心 / 描边文字（v1.0.12）**：`<空心文字>` 或 `<文字 描边宽度=.. 描边颜色=..>`，鸿蒙端因 `Text` 在 API 12 无描边属性，自动生成 `Canvas` + `strokeText`（每字独立 context、`onReady` 按 vp 绘制）。
- **交互 → @State**：鸿蒙没有 DOM，`改文字 / 显示 / 隐藏 / 切换显示 / 改样式` 会预扫描成 `@State` 变量，按钮 `onClick` 改成给状态赋值，点一下界面真变；`提示` → `promptAction.showToast`、`打开` → Want 拉起浏览器、`请求` → `@kit.NetworkKit`、`存储` → `AppStorage`。
- **多项目 / 子文件夹项目（rootRel 模型）**：一个已授权文件夹（如 LNYE）当项目总目录，里面每个子文件夹是独立项目，文件 / 标签 / 保存按 `uri + rootRel` 完全隔离；文件列表文件夹行右侧 📁+ 一键「设为独立项目」，「＋新建项目」在 App 内自动建文件夹并登记、不再弹系统文件夹选择器；标签工作区按项目隔离（切项目先落盘旧标签），嵌套项目拒绝添加，移除项目按 `uri + rootRel` 精确删除（同一授权树被其它子项目使用时不释放整棵树授权）。
- **图片（v1.0.7 起真实打包）**：网络图原样 URL 直连；本地图导出时把项目里的**真实图片字节**按原格式打进 `media/`（读不到才回退占位 PNG 并标 ⚠️），支持 `data:image/...;base64` 内联图，扩展名按真实编码对齐；手机端选图只走系统「文件管理」（ACTION_OPEN_DOCUMENT，不走相册），Java 后台线程解码 → EXIF 旋转 → 按图片设置里的最长边 / JPEG 质量压缩成标准 JPEG，写进项目隐藏目录 `.资源/`（点开头、MediaStore 跳过，`.nomedia` 双保险，不进系统相册、不复制 DCIM/Pictures），代码里只插 `.资源/img_时间戳.jpg` 这样的短路径；内联图可一键落盘成项目文件，也能扫描清理未被任何 `.lnye` 引用的图片。桥接口：`pickImageToProject(uri,dirRel,maxEdge,quality)`、`writeImageBase64ToProject(uri,dirRel,b64,ext)`、`readImageBase64(uri,rel,maxEdge,quality)`、`检查项目图片(uri,rel)`。
- **云同步（v1.0.4）**：零依赖账号服务，PBKDF2 密码哈希 + 随机 token，同账号多设备共享文件。
- **工程脚手架（19 文件）**：AppScope、build-profile、hvigorfile、oh-package、entry 模块、EntryAbility、module.json5（桌面入口 `ohos.want.action.home` + `ohos.permission.INTERNET`）、string / color / main_pages 资源、内置图标与占位图。
- 编辑器内的鸿蒙预览是同一份代码的**网页近似渲染**并明确标注，真机效果以 DevEco Run 为准。

---

## 三、测试

鸿蒙后端有 **153 项 Node 无头断言**（工程结构 19 文件、JSON 可解析、占位 PNG 魔数、module.json5 桌面 action 与联网权限、无 ohosTest target、组件 / 属性映射、@State 交互、改样式颜色十六进制、括号配平、导出不含已删除的网页 `编译`、服务块报错、控制语句展开，以及真实图片打包 / dataURI / 扩展名、背景图转义与变换映射、液态玻璃、选图压缩与图片块、居中方位、空心字 Canvas 等新增组）：

```bash
node HarmonyOS/tools/鸿蒙生成测试.js
# 期望结尾：通过 153 项，失败 0 项 / 全部通过 ✅
```

云端服务另有 14 项 Node 内置 http 客户端冒烟（鉴权、增删改查、穿越清洗、注销失效、静态页挂载），全部通过。

---

## 四、编译「LNYE 鸿蒙编译器」App（可选）

[`Compiler-App/`](Compiler-App/) 是这个安卓 App 的完整源码（Java + AndroidManifest + 5 密度图标 + 开源构建脚本）。需要 Android SDK 34、JDK 17 与自己的签名 keystore，构建步骤见 [`Compiler-App/README.md`](Compiler-App/README.md)。**keystore 与密码绝不入库**；Release 里的 APK 用独立 keystore 签名（证书 SHA-256 `c32b6b54…52ca9cc`）。

---

## 五、限制（如实说明）

1. **仓库不含 `.hap` 二进制**：开源仓库与云主机没有 DevEco Studio / HarmonyOS SDK，无法在云端编译 HAP；`.hap` 必须在你自己的电脑上用 DevEco Studio 构建（并自动签名）。
2. **鸿蒙编译器 App 是安卓 APK（WebView 壳）**，不是鸿蒙原生应用；纯血 HarmonyOS NEXT 不能安装 APK，但它能在安卓手机上生成鸿蒙工程。
3. 鸿蒙目标只编**界面**：`服务{}` 后端块会明确报错（v1.0.2 起网页后端已移除）；App 内无法真跑 ArkUI，只做结构校验 + 网页近似预览。
4. 生成的是**示例级工程**：复杂列表数据源（`ForEach`）、多页面路由、自定义组件、动画、手势、权限申请、本地存储封装、网络封装、多模块 / 多 HAP 等需要在骨架上继续开发。
5. 鸿蒙生成器、编辑器与命令行共用 [`web/核心.js`](web/核心.js)（v1.0.15 为纯鸿蒙编译器，只导出 `编译鸿蒙()`）；鸿蒙专属文件都集中在本 `HarmonyOS/` 专区内。
6. **云端服务是轻量账号 / 文件中转**：只做纯文本 `.lnye` 的存取与账号鉴权，不含代码执行、不做编译；公网部署需自行加 HTTPS。

---

## 六、与开发源项目的对应

开发源项目里鸿蒙相关内容在 `02/鸿蒙/`（`示例.lnye` / `测试.js` / `示例工程/`）、`02/安卓/build/`（鸿蒙 App 的 manifest、Java、res、图标、keystore）与 `02/云端服务/`（`server.js` / 启动脚本）；开源仓库统一归拢到本 `HarmonyOS/` 专区（`tools/`、`DevEco-Project/`、`Compiler-App/`、`云端服务/`）。

---

## 七、开源协议与商标

本专区随整个 LNYE 项目基于 [Apache License 2.0](../LICENSE) 开源。HarmonyOS / DevEco Studio / ArkTS / ArkUI 是华为的商标与技术，本项目为非官方的语言编译器与示例工程，与华为无关。
