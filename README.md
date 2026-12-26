# LNYE · 玲语言编译器

> **LAIN 玲音集团 · 领樾科技** 自研中文声明式语言与编译器集合。
>
> 本仓库根目录是**各子版块的门面 / 索引与更新说明入口**：各子版块的源码、构建脚本、产物与详细文档分别放在对应子目录，主板块根目录不堆放子版块源码，也不在主板块 Release 里上传子版块安装包。

---

## ⚠️ 先看：本仓库有四条独立版本线，请勿混淆

四条线**版本号独立、形态不同、Release 标签分开**，访客最容易把它们搞混，先在这里说清楚：

| 产品线 | 版本号 | 是什么 | 在哪 / 怎么下载 |
| --- | --- | --- | --- |
| **① 历史主板块：LNYE 玲语言编译器**（网页版 / Electron 桌面版 / 安卓主 App） | **v0.9.6（GitHub Latest 稳定版）** | 用中文写页面 / 接口，编译成 HTML + CSS + JS 与零依赖 Node 服务；安卓是 WebView 壳主 App（包名 `com.lain.lnye`，versionName 0.9.6） | 已冻结在 [Release `v0.9.6`](https://github.com/zh435/lnye-language/releases/tag/v0.9.6) 与 tag `v0.9.6`；完整源码、语法手册、文件说明以该 tag 为准，main 根目录不再保留其源码与长篇手册 |
| **② 鸿蒙子版块：LNYE 鸿蒙编译器**（ArkTS / ArkUI / DevEco / HAP） | **v1.0.x（独立版本线，最新 `harmony-v1.0.15`，Pre-release）** | 同一份 `.lnye` 编成鸿蒙原生 ArkTS / ArkUI 工程，含 DevEco 工程、鸿蒙安卓导出 App（包名 `com.lain.lnye.harmony`）与可选云同步 | 全部内容在 [`HarmonyOS/`](HarmonyOS/README.md)；Release 用 `harmony-v1.0.x` tag，见 [Releases 列表](https://github.com/zh435/lnye-language/releases) |
| **③ 独立语言子版块：玲语言 · 独立版（LNYE Language）**（自研编译器 + 栈式虚拟机） | **v1.1.0（独立版本线，tag `lang-v1.1.0`，Pre-release）** | 一门独立的中文编程语言：词法→语法/AST→字节码→栈式 VM + 中文标准库（文件 / 内存 / 网络 / 系统 / 界面），`.ly` 编译成自己的 `.lyc` 字节码、由自带虚拟机执行，**不依赖鸿蒙、不转译 ArkTS**；含 LNYE Studio IDE、Kotlin Compose 安卓原生 IDE 与三端 POC | 全部内容在 [`独立语言/`](独立语言/README.md)；Release 用 `lang-v1.1.x` tag，见 [Releases 列表](https://github.com/zh435/lnye-language/releases) |
| **④ 原生 Web 线：LNYE 原生编译器**（HTML / CSS / JS + Node） | **v1.0.0（独立版本线，`native-v1.0.x`，源码快照，暂未发 Release）** | 重新自研的词法 / 语法 / 代码生成，中文写界面直接产出原生 HTML / CSS / JS 与零依赖 Node 后端，不依赖框架、不转译 ArkTS | 全部内容在 [`原生Web/`](原生Web/README.md)；Release 预留 `native-v1.0.x` tag，见 [Releases 列表](https://github.com/zh435/lnye-language/releases) |

**务必注意：**

- **主板块的版本是 `v0.9.6`，不是 `v1.0.15`、`v1.1.0`，也不是 `native-v1.0.0`。** 四条线各有独立号段：`harmony-v1.0.x` 是鸿蒙线、`lang-v1.1.x` 是独立语言线、`native-v1.0.x` 是原生 Web 线，它们和主板块 `v0.9.x` 互不占用，**都不是**主编译器从 0.9.6 升级到了 1.0.15 / 1.1.0 / 1.0.0。
- 除历史主板块 `v0.9.6` 外，其余三条线的 Release 均标记为 **Pre-release**，**不占用 Latest**；Latest 始终指向主板块稳定版 [`v0.9.6`](https://github.com/zh435/lnye-language/releases/tag/v0.9.6)。
- 各子版块的更新说明、能力清单、构建步骤、测试结果都在各自子目录的 README 里，本根 README 只做索引，不重复展开。

---

## ⚠️ 已知缺陷：鸿蒙线与 HTML 网页版共用早期内核，项目隔离待修复

- **同一套早期内核谱系**：历史主板块 HTML 网页版（v0.9.6：网页版 / Electron 桌面版 / 安卓 WebView 主 App，编译成 HTML + CSS + JS）与鸿蒙子版块（ArkTS / ArkUI / HAP）出自同一套早期编译器内核；鸿蒙线是在这套 HTML 内核基础上派生、改造到鸿蒙原生目标的。
- **同一个已知缺陷：项目隔离不彻底**：两条线目前都存在项目隔离问题——多项目之间的文件、标签与工作区状态隔离不彻底，可能互相污染。这是**已知待修复缺陷**，并非某一条线独有；修复后会在对应子版块的 Release 与说明里同步。
- **不走这套早期内核的线**：独立语言线（自研栈式虚拟机，`.ly`→`.lyc`）与原生 Web 线（重新自研词法 / 语法 / 代码生成）不沿用这套早期 HTML 内核，不在本缺陷范围内。

---

## 鸿蒙子版块（独立产品线，v1.0.x）

全部内容集中在 [`HarmonyOS/`](HarmonyOS/README.md)，本根 README 不重复其更新日志与能力清单：

- [`HarmonyOS/web/`](HarmonyOS/web/)：鸿蒙编译器前端内核——[`核心.js`](HarmonyOS/web/核心.js)（纯鸿蒙目标，只导出 `编译鸿蒙()`）、[`编辑器.html`](HarmonyOS/web/编辑器.html)、[`LNYE编译器.html`](HarmonyOS/web/LNYE编译器.html)（核心内联单文件）、命令行入口与单文件构建脚本。
- [`HarmonyOS/DevEco-Project/`](HarmonyOS/DevEco-Project/README.md)：可直接用 DevEco Studio 打开的完整 ArkTS / ArkUI 工程（20 个文件，可构建 HAP）。
- [`HarmonyOS/Compiler-App/`](HarmonyOS/Compiler-App/README.md)：「LNYE 鸿蒙编译器」安卓导出 App 源码（包名 `com.lain.lnye.harmony`，v1.0.15 / versionCode 22，独立签名，与旧主 App `com.lain.lnye` 可同时安装、互不覆盖）。
- [`HarmonyOS/云端服务/`](HarmonyOS/云端服务/README.md)：可选的零依赖 Node 账号 / 文件云同步服务。
- [`HarmonyOS/tools/`](HarmonyOS/tools/)：鸿蒙工程生成器 CLI 与 153 项 Node 无头测试。

鸿蒙版 Release 统一使用 `harmony-v1.0.x` tag（当前最新 [`harmony-v1.0.15`](https://github.com/zh435/lnye-language/releases/tag/harmony-v1.0.15)），在 Releases 列表中标记为 **Pre-release**，**不占用主板块的 Latest**。

---

## 独立语言子版块（独立编程语言，lang-v1.1.x）

「玲语言 · 独立版（LNYE Language）」是与主板块、鸿蒙子版块、原生 Web 线**平级的产品线**，全部内容集中在 [`独立语言/`](独立语言/README.md)，本根 README 不重复其语言手册与更新日志：

- [`独立语言/玲语言.js`](独立语言/玲语言.js) 与 [`独立语言/src/`](独立语言/src/)：自研中文编译器（词法 → 语法/AST → 字节码）+ 栈式虚拟机 + 中文标准库（文件 / 内存 / 网络 / 系统 / 界面），`.ly` → `.lyc`，零第三方依赖。
- [`独立语言/测试.js`](独立语言/测试.js)：**111 项自动化测试全部通过**；[`独立语言/语言手册.md`](独立语言/语言手册.md) 是完整语法与标准库 API 手册。
- [`独立语言/玲语言编译器IDE.html`](独立语言/玲语言编译器IDE.html)：LNYE Studio 自包含单文件 IDE（浏览器直接打开，运行时 v1.4.20，内置 9 个示例），工程源码在 [`独立语言/IDE/`](独立语言/IDE/)（`smoke` 129 项 + `kernel` 22 项全绿）。
- [`独立语言/安卓原生版/`](独立语言/安卓原生版/)：Kotlin + Jetpack Compose 原生 Android IDE（v1.4.20 / versionCode 173 快照，内置解释器内核，实验性；签名与 `local.properties` 不入库，口令走环境变量）；[`独立语言/原生三端POC/`](独立语言/原生三端POC/)：网页 WASM / Windows EXE / Android APK 三端可行性验证（实验性）。

独立语言 Release 统一使用 `lang-v1.1.x` tag（当前最新 [`lang-v1.1.0`](https://github.com/zh435/lnye-language/releases/tag/lang-v1.1.0)），在 Releases 列表中标记为 **Pre-release**，**不占用主板块的 Latest**。

---

## 原生 Web 线（独立产品线，native-v1.0.x）

原生 Web 编译器是与主板块、鸿蒙、独立语言**平级的第四条产品线**，全部内容集中在 [`原生Web/`](原生Web/README.md)：

- [`原生Web/原生.js`](原生Web/原生.js) 与 [`原生Web/src/`](原生Web/src/)：自研词法 / 语法分析 + 代码生成（HTML/CSS/JS），零第三方依赖；Node 标准库后端在 [`原生Web/后端/server.js`](原生Web/后端/server.js)。
- [`原生Web/测试.js`](原生Web/测试.js)：**90 项自动化测试全部通过**；[`原生Web/语言手册.md`](原生Web/语言手册.md) 是完整语法与属性手册。
- [`原生Web/原生编译器.html`](原生Web/原生编译器.html)：离线单文件编辑器（浏览器直接打开）。

原生 Web 线 Release 预留 `native-v1.0.x` tag（当前为 main 源码快照，尚未单独发 Release）；后续如发布同样标记为 **Pre-release**，**不占用主板块的 Latest**。

---

## 历史主板块 v0.9.6

原来的网页版 / Electron 桌面版 / 安卓主 App 已作为**历史稳定版**冻结：

- 源码、语法手册、文件说明与旧版构建脚本完整保留在 tag [`v0.9.6`](https://github.com/zh435/lnye-language/releases/tag/v0.9.6)（`git checkout v0.9.6` 可见）；main 根目录不再堆放这条线的源码与长篇手册。
- 安装包在 [Release v0.9.6](https://github.com/zh435/lnye-language/releases/tag/v0.9.6)：`LNYE-Compiler-v0.9.6-single-file.html`（双击即用的单文件网页）与 `LNYE-Compiler-v0.9.6.apk`（旧主 App，同签名可覆盖安装）。

---

## 开源协议

本项目基于 [Apache License 2.0](LICENSE) 开源。你可以自由使用、修改、分发与商用，只需保留版权声明与协议声明；若修改了源码，需在修改文件中注明变更。

- 源码仓库：<https://github.com/zh435/lnye-language>
- 全部安装包与预发布版本：<https://github.com/zh435/lnye-language/releases>
- HarmonyOS / DevEco Studio / ArkTS / ArkUI 是华为的商标与技术，本项目为非官方的语言编译器与示例工程，与华为无关。
