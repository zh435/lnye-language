# 玲语言 · 独立版（LNYE Language）v1.1.0

> 本目录是 GitHub 仓库 [`zh435/lnye-language`](https://github.com/zh435/lnye-language) 下与 [`HarmonyOS/`](../HarmonyOS/README.md) 平级的**独立语言子版块**。
>
> 一门**独立的中文编程语言**：中文关键字 + 自研编译器 + 栈式虚拟机 + 中文标准库（文件 / 内存 / 网络 / 系统 / 界面）。
> 它**不依赖鸿蒙、不转译别人的源码**：`.ly` 编译成自己的字节码 `.lyc`，由自己的虚拟机执行。
>
> 当前版本 **v1.1.0**（2026-12-17），自动化测试 **111 项全部通过**（Node.js v22，零第三方依赖）。

---

## 一、四条版本线，别搞混

本仓库同时维护四条相互独立的线，版本号、Release 标签、发布状态都分开：

| 线 | 目录 | 版本 / 标签 | 发布状态 | 本质 |
| --- | --- | --- | --- | --- |
| 历史主板块（网页版 / Electron / 安卓主 App） | 已冻结在 tag `v0.9.6` | `v0.9.6` | **Latest 正式版** | 中文写界面/逻辑 → 编译为 HTML/CSS/JS 与零依赖 Node 服务 |
| 鸿蒙编译器 | [`HarmonyOS/`](../HarmonyOS/README.md) | `harmony-v1.0.x` | Pre-release | 中文写界面 → 转译 ArkTS/ArkUI，生成 DevEco HAP 工程 |
| **玲语言 · 独立版（本目录）** | **`独立语言/`** | **`lang-v1.1.x`** | **Pre-release** | **独立编程语言：词法→语法/AST→字节码→栈式 VM + 中文标准库，`.ly`→`.lyc`** |
| 原生 Web 编译器 | [`原生Web/`](../原生Web/README.md) | `native-v1.0.x` | 源码快照 | 自研词法 / 语法 / 代码生成，产出原生 HTML/CSS/JS 与 Node 后端 |

> 主板块的 Latest 始终是稳定版 **v0.9.6**；鸿蒙线、独立语言线与原生 Web 线的 Release 均为 **Pre-release**，不占用 Latest，避免使用者把四条线的版本混为一谈。

---

## 二、一分钟上手

需要 Node.js（建议 18+），零第三方依赖。

```bash
cd 独立语言
node 玲语言.js 版本
node 玲语言.js 运行 示例/你好.ly
node 玲语言.js 运行 示例/界面演示.ly      # #lnye 界面 + 事件触发 + 导出 HTML
node 玲语言.js 运行 示例/内存演示.ly
node 玲语言.js 编译 示例/你好.ly        # 生成 示例/你好.lyc
node 玲语言.js 执行 示例/你好.lyc
node 玲语言.js 反汇编 示例/你好.lyc
node 测试.js                             # 111 项自动化测试
```

---

## 三、它长什么样

```text
# 中文写，跟易语言一样“说人话”
函数 快排(原列表)
    如果 长度(原列表) <= 1 那么
        返回 原列表
    结束
    定义 基准 = 原列表[0]
    定义 小 = []
    定义 大 = []
    循环 i 从 1 到 长度(原列表) - 1
        如果 原列表[i] < 基准 那么
            数组.添加(小, 原列表[i])
        否则
            数组.添加(大, 原列表[i])
        结束
    结束
    ...
结束

# 文件、内存、网络、系统 都能直接调
文件.写文本("笔记.txt", "你好")
定义 p = 内存.申请(64)
内存.写整数(p, 2026)
定义 r = 网络.请求("GET", "https://example.com")
输出(系统.格式化时间(系统.时间()))
```

---

## 四、目录结构

```text
独立语言/
├── 玲语言.js                  命令行入口（运行 / 编译 / 执行 / 反汇编 / 版本 / 帮助）
├── 测试.js                    111 项自动化测试（语法、VM、标准库、界面、CLI、本地网络服务器）
├── 语言手册.md                完整语法 + 标准库 API + #lnye 界面 + 字节码格式
├── README.md                  本文件
├── .gitignore
├── 玲语言编译器IDE.html        LNYE Studio 单文件 IDE（自包含，浏览器直接打开）
├── src/                       编译器 + 虚拟机 + 标准库源码（7 个模块）
│   ├── 词法分析.js            源码 → token 流（含 #lnye 整块提取、中文弯引号）
│   ├── 语法分析.js            token → AST（#lnye 块 → 注册界面(...) 调用）
│   ├── 界面语法.js            #lnye 引号块解析、界面 AST、JSON/HTML 导出、中文属性→CSS
│   ├── 字节码编译器.js        AST → 栈式字节码（编译期查未定义变量、常量赋值、作用域）
│   ├── 虚拟机.js              执行字节码（帧、局部槽、异常表、调用栈、宿主函数回调语言函数）
│   ├── 标准库.js              输出/读入/数学/文本/数组/文件/字节集/内存/系统/网络/界面
│   └── 网络助手.js            HTTP 同步请求子进程（Node fetch）
├── 示例/                      8 个可运行 .ly + 界面结构.json + 界面预览.html
├── IDE/                       LNYE Studio 工程源码（可重新构建单文件 HTML）
│   ├── ide/                   编辑器 / 设计器 / 交互 / 运行时 / 外壳模块 + 样式 + 模板
│   ├── runtime/               浏览器运行时外壳（runtime-core.js）
│   ├── dist/runtime-bundle.js 构建出的浏览器运行包
│   ├── test/                  smoke / e2e 测试
│   ├── screenshots/           桌面 / 手机端截图
│   ├── build-runtime.js       把 ../src 打包进浏览器运行包
│   └── build-ide.js           打包生成 ../玲语言编译器IDE.html
├── 安卓原生版/                 【实验】Kotlin + Jetpack Compose 原生 IDE（解释器内核 + 编辑器/高亮/渲染，v1.3.10 快照，14 个示例）
└── 原生三端POC/               【实验】网页 WASM / Windows EXE / Android APK 三端可行性验证
    ├── 玲语言三端原生可行性报告.md
    ├── poc-go/                Go 原生核心 POC（交叉编译 exe / wasm）
    └── poc-android/           最小 Android POC 工程
```

---

## 五、能力一览

| 能力 | 实现 | 说明 |
| --- | --- | --- |
| 中文语法 | 词法+语法分析 | 定义/常量、如果/否则如果/否则、当循环、计数循环（步长）、遍历、函数、返回、跳出/继续、尝试/捕获、数组/表、运算符 |
| 编译期检查 | 字节码编译器 | 未定义名字、重复定义、给常量赋值、跳出不在循环里、函数嵌套定义，全部带行号报错 |
| 执行 | 栈式虚拟机 | 局部槽/全局槽、函数调用帧、递归、异常表（跨函数抛出与捕获）、3000 层调用深度保护 |
| 文件 | Node fs 同步 | 读/写/追加文本、存在、删除、改名、复制、列目录、大小、目录判断、读/写字节、路径拼接 |
| 内存 | 自研 1MB 线性内存 | 申请/释放（8 字节对齐+相邻合并）、读/写字节/整数/浮点、写/读文本、拷贝、填；越界访问拦截 |
| 网络 | 子进程 fetch 同步封装 | `网络.请求(GET/POST/…+头+内容+超时)` 返回 `{成功,状态,内容,头,错误}`；`网络.取网页` 失败抛错 |
| 系统 | Node child_process/os | 运行命令（shell 或参数数组）、环境变量、命令行参数、当前目录、平台、主机名、时间、睡眠、退出 |
| 声明式界面 | `#lnye` 引号块 + `src/界面语法.js` | 盒子树嵌套、中文属性→CSS、「后端」块事件绑定（`******` 占位）、`界面.触发` 在虚拟机内真实回调语言函数、导出 JSON / HTML 预览 |
| 字节码 | `.lyc`（JSON，格式 `LNYE-LY` 版本 1） | 可单独保存、分发、执行、反汇编；旧程序完全兼容 |

---

## 六、声明式界面 `#lnye`

```text
#lnye （
  “盒子1
  宽=300px;
  高=600px;
  圆角=15px;
  位置=相对;
    “盒子2
    宽=50px;
    高=50px;
    圆角=10px;
    位置=绝对;
    ”
  ”
  “后端
  点击“盒子2”时调用=点盒子2
  ”
)

函数 点盒子2(元素, 事件名, 界面)
    输出("点到了：" + 元素)
结束

界面.触发("盒子2", "点击")
```

完整说明见 [`语言手册.md`](./语言手册.md) 第十章，可运行例子见 [`示例/界面演示.ly`](./示例/界面演示.ly)。

---

## 七、LNYE Studio（IDE）

- [`玲语言编译器IDE.html`](./玲语言编译器IDE.html) 是**自包含单文件**，用浏览器打开即可编辑、运行 `.ly`：代码视图、命令面板、文件抽屉、可视化设计器、运行输出与预览弹窗，含桌面 / 手机多套主题。
- 想从源码重新构建（零依赖，Node 18+）：

```bash
cd IDE
node build-runtime.js   # 把 ../src 打包成 dist/runtime-bundle.js
node build-ide.js       # 生成 ../玲语言编译器IDE.html
```

- 工程自带 `test/smoke.js`、`test/e2e-chromium.js` 与 `screenshots/` 截图。

---

## 八、安卓原生版（实验性 · Compose IDE v1.3.10 快照）

[`安卓原生版/`](./安卓原生版/) 是用 **Kotlin + Jetpack Compose** 写的 Android 原生 IDE：内置解释器内核（`lang/` 下 `Lexer / Ast / Parser / Sema / Interpreter / Stdlib / UiDsl / Values` 共 8 个模块），并在其上实现了完整 Compose 编辑器界面（`ui/` 主题、语法高亮、代码编辑、声明式界面渲染、图片加载、`Workspace` 工作区）与 `AndroidHost` 系统能力桥（剪贴板 / 震动 / Toast / 设备信息 / 网络 / Intent / 手电筒 / 定位 / 传感器 / 音频 / 通知 / 定位等），可直接在安卓上编辑、运行 `.ly`，**不依赖 Node**。

- 用 Android Studio 打开 `安卓原生版/` 即可构建（需 JDK 17 + Android SDK 34，命令行 Gradle 步骤见该目录 `README.md`）；`app/src/main/assets/samples/` 内置 **14 个示例**（手电筒、系统能力演示、拍照、电池实时、传感器实时、图片界面、网络请求等）；`CoreTest.kt` 含 **20 个单测 / 144 条断言**。
- **签名文件 `*.jks` 与 `local.properties` 不入库**（见 [`.gitignore`](./.gitignore)），签名口令走环境变量、不写明文；构建时请使用自己的签名与 SDK 路径。
- 该子项目仍在活跃开发，`main` 上为最新源码快照（安卓 IDE 自身版本 **v1.3.10 / versionCode 140**），**暂未单独发布 APK / Release**；语言核心版本仍为 v1.1.0（见 `lang-v1.1.0`），接口可能调整。

---

## 九、原生三端 POC（实验性）

[`原生三端POC/`](./原生三端POC/) 记录了「网页 WebAssembly + Windows EXE + Android APK」三端原生全栈的可行性验证。报告结论：**技术上完全可行**，建议用 Go 写原生核心——一套语言前端（词法 / 语法 / AST / 字节码 / 界面 IR）+ 三个原生后端（Win32/WinUI、Jetpack Compose、Web/WASM）。

- 报告：[`原生三端POC/玲语言三端原生可行性报告.md`](./原生三端POC/玲语言三端原生可行性报告.md)
- `poc-go/`：Go 核心 POC（`go build` 可交叉编译 Windows exe / js-wasm，含 `build.sh`、`build_html.py`）。
- `poc-android/`：最小 Android POC（`build-apk.sh` 需自备 Android SDK 与 Gradle）。
- 编译出的 exe / wasm / apk 等二进制**不入库**（体积大，走 Release 分发）；`原生三端POC/产物/` 已被 `.gitignore` 忽略。

---

## 十、开源与发布

- Release 标签前缀为 **`lang-v`**（如 `lang-v1.1.0`），与主板块 `v0.9.x`、鸿蒙线 `harmony-v1.0.x` 明确区分。
- 本系列 Release 均为 **Pre-release**，不占用仓库 Latest（Latest 始终是主板块稳定版 v0.9.6）。
- Release 资产包含：独立语言完整源码 zip、LNYE Studio 单文件 IDE（`玲语言编译器IDE.html`）。
- 源码以 Apache-2.0 协议开源（与仓库根 LICENSE 一致）。

---

## 十一、版本历史

- **v1.1.0（2026-12-17）**：新增 `#lnye（…）` 中文引号块声明式界面——盒子树嵌套、中文属性、后端事件绑定与 `******` 占位、`界面` 标准库（当前/查找/事件列表/触发/导出 JSON/生成 HTML）、虚拟机支持宿主函数同步回调语言函数；新增 `src/界面语法.js` 与 `示例/界面演示.ly`，测试从 93 项增至 **111 项全过**。字节码格式仍为 LNYE-LY 1，旧程序完全兼容。
- **v1.0.0（2026-12-17）**：首个独立可运行版本。词法/语法/字节码编译器/栈式虚拟机/九大标准库/CLI/93 项测试全部完成。
