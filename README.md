# LNYE · 玲语言 鸿蒙编译器 v1.0.3

> LAIN 玲音集团 · 领樾科技 ｜ 用中文写界面 → 编译成**鸿蒙原生 ArkTS / ArkUI（.ets）+ 完整 DevEco Studio 工程**

LNYE（玲语言）是一门中文声明式界面语言：同一份 `.lnye` 源码，编译成鸿蒙 ArkTS/ArkUI 页面和一整套可直接用 DevEco Studio 打开、签名、打包 `.hap` 的工程。

**v1.0.2 起只保留鸿蒙这一个编译目标**：原先的网页（HTML/CSS/JS）后端、目标切换、网页导出与网页版手册已全部移除，核心、编辑器、联想词库、代码片段、内置手册统一为鸿蒙内容。早期「网页 + 鸿蒙双后端」的 v1.0.0 与 v0.9.x 网页版仍保留在 [Releases](https://github.com/zh435/lnye-language/releases) 与 git 历史中。

鸿蒙相关内容统一归拢在 [`HarmonyOS/`](HarmonyOS/README.md) 专区（DevEco 工程、鸿蒙编译器 App 源码、生成器与测试）。

---

## 一、产物与用法

| 方式 | 怎么开 | 说明 |
| --- | --- | --- |
| **手机 App** | 下载 Release 里的 `LNYE-Harmony-Compiler-v1.0.3.apk` 安装 | 包名 `com.lain.lnye.harmony`，versionName `1.0.3` / versionCode `4`，独立签名，与旧网页版主 App（`com.lain.lnye`）互不覆盖、可同时安装；图标右下角带 HarmonyOS 角标 |
| **电脑单文件编辑器** | 双击根目录 `LNYE编译器.html` | 核心已内联，无需 Node，浏览器直接打开（这是编辑器本身，不是编译产物） |
| **电脑源码版编辑器** | 打开 `编辑器.html`（同目录需有 `核心.js`） | 开发调试用，改完核心可即时验证 |
| **命令行生成工程** | `node HarmonyOS/tools/构建鸿蒙工程.js HarmonyOS/tools/示例.lnye 输出目录 "玲音 Demo" Index` | 直接产出完整鸿蒙工程目录 |

命令行示例（在仓库根目录执行）：

```bash
# 生成示例工程到 ./我的鸿蒙工程
node HarmonyOS/tools/构建鸿蒙工程.js HarmonyOS/tools/示例.lnye ./我的鸿蒙工程 "玲音 Demo" Index

# 或用简化入口（无参数时默认读 HarmonyOS/tools/示例.lnye）
node 编译器.js
```

> 手机 App 是**安卓 WebView 壳**（在安卓手机上运行编辑器、生成鸿蒙工程），不是鸿蒙原生 HAP；纯血 HarmonyOS NEXT 不能安装 APK，但你写的 LNYE 代码可以编成 HAP 工程。

---

## 二、编辑器能做什么（v1.0.3）

- **只编鸿蒙**：点「编译 / 编译预览 / Ctrl+Enter」直接得到 `.ets` 页面和一整套鸿蒙工程；预览区显示按 ArkUI 规则排版的近似渲染，「生成代码」看 `Index.ets` 全文；右上「鸿蒙工程」导出 zip（App 内写进当前项目根目录，电脑直接下载）。
- **自动联想**：组件候选来自鸿蒙组件表（页面 / 卡片 / 行 / 列 / 文字 / 按钮 / 图片 / 输入框 / 列表 / 项 / 分割线…），属性与取值均为中文鸿蒙属性；代码片段库全部改写为鸿蒙中文块写法（页面骨架、卡片、按钮、输入框、横排行、竖排列、图片、列表、点击交互、点击改文字）。
- **VSCode 风界面**：底部导航「代码 / 预览 / 文件」，左上 ☰ 抽屉切换项目；多标签、自动保存 + 草稿、行号、实时行列、自动缩进、一键整理缩进、括号引号补全、语法高亮、窄屏自适应。
- **手机文件桥**：SAF 授权文件夹当项目，多项目切换、新建 / 打开 / 保存 / 重命名 / 删除 `.lnye`；选图（相册直取 + 文件管理器兜底 + 项目内图片浏览器 + 网址下载）都经过「魔数 + 解码校验 → 重编码标准 JPEG」管线，坏图不会进项目。
- **内置手册**：11 章纯鸿蒙手册（上手、语法、组件、属性、取值、交互、图片、导出、编辑器、报错、能力边界）。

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

---

## 四、生成的鸿蒙工程（19 个文件）

| 路径 | 说明 |
| --- | --- |
| `AppScope/app.json5`、`resources/base/element/string.json`、`media/app_icon.png` | 应用级配置、名称、图标（示例 bundleName `com.lain.lnye.demo`） |
| `build-profile.json5`、`hvigorfile.ts`、`oh-package.json5` | 工程级构建配置 |
| `entry/build-profile.json5`、`entry/hvigorfile.ts`、`entry/oh-package.json5` | entry 模块配置（无多余 ohosTest target） |
| `entry/src/main/module.json5` | 入口 ability；`actions: ["ohos.want.action.home"]`、`entities: ["entity.system.home"]`、已声明 `ohos.permission.INTERNET` |
| `entry/src/main/ets/pages/Index.ets` | 中文界面编译出的 ArkTS 页面 |
| `entry/src/main/ets/entryability/EntryAbility.ets` | Ability 入口 |
| `entry/src/main/resources/base/{element,profile,media}` | 颜色 / 字符串 / 页面表 / 图标 / 本地图占位图 `tou.png` |
| `鸿蒙导入说明.md` | 导入步骤 + 本地图清单 |

仓库里已生成好一份可直接打开的工程：[`HarmonyOS/DevEco-Project/`](HarmonyOS/DevEco-Project/README.md)。

**导入 DevEco**：解压 Release 的工程 zip（或直接用仓库 `HarmonyOS/DevEco-Project/`）→ DevEco Studio 5.0（HarmonyOS NEXT，API 12+）→ `File → Open` 选**工程根目录**（含 `AppScope/`、`entry/`、`build-profile.json5` 的那层，不要只选 `entry/`）→ 等 hvigor 同步 → `File → Project Structure → Signing Configs` 勾 **Automatically generate signature** → Run / Build Hap。

---

## 五、图片与网络

- **网络图**：`地址 = "https://..."` 直接生成 `Image('https://...')`，由鸿蒙系统联网加载；工程已声明 `ohos.permission.INTERNET`。编辑器默认示例用的就是在线图（`aka.doubaocdn.com`，国内可稳定访问）。
- **本地图**：`地址 = "images/tou.jpg"` 生成 `Image($r('app.media.tou'))`；导出工程时会自动放一张**占位图** `entry/src/main/resources/base/media/tou.png`（64×64 浅灰），解压即可编译通过。拿到原图后按 `鸿蒙导入说明.md` 里的清单用同名文件覆盖占位图即可显示。资源名会小写化、非法字符转下划线、重名自动加序号。
- **背景图**：`背景图 = url("images/bg.jpg")` → `.backgroundImage($r('app.media.bg'))`。
- 编辑器预览按浏览器原生规则读图：项目内相对路径、`../`、网络图都直接显示（App 内走 WebView 原生资源拦截 + 虚拟项目域名）。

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

## 七、测试

鸿蒙后端有 **95 项 Node 无头断言**（工程结构 19 文件、JSON 可解析、占位 PNG 魔数、module.json5 桌面 action 与 INTERNET 权限、无 ohosTest target、组件 / 属性映射、@State 交互、改样式颜色十六进制、括号配平、导出不含已删除的网页 `编译`、服务块报错、控制语句展开等）：

```bash
node HarmonyOS/tools/鸿蒙生成测试.js
# 期望结尾：通过 95 项，失败 0 项 / 全部通过 ✅
```

---

## 八、版本修复记录

### v1.0.3

1. 修复「输入停顿 / 自动保存后页面自动跳到预览」：根因是输入后 450ms 的自动编译调用了 `编译()`，而它末尾无条件执行 `切面板('预览'); 切页('预览')`。现在只有用户主动点「编译 / 编译预览」按钮或按 `Ctrl+Enter` 才切到预览页；自动编译只在后台刷新预览内容，不打断编辑。

### v1.0.2（相对 v1.0.1）

1. `module.json5` 桌面入口 action 写错：`action.system.home` → `ohos.want.action.home`（否则装到真机桌面不显示入口）。
2. 缺联网权限：`module.json5` 新增 `requestPermissions: [{ name: "ohos.permission.INTERNET" }]`，网络图 / http 请求在真机上可用。
3. `entry/build-profile.json5` 引用不存在的 ohosTest target：移除，DevEco 同步不再报错。
4. 本地图 `$r('app.media.xxx')` 无资源文件导致 DevEco 编译报 resource not found：导出时自动为每张本地图生成合法占位 PNG，解压即能编译，覆盖即换真图。
5. 改样式写入非法颜色值：`值 = "red"` 这类中文 / 英文颜色名现在经 `鸿蒙状态值()` 转成 `#FF0000` 等十六进制，`@State` 类型与赋值都合法。
6. 核心彻底去网页后端：删除 HTML 生成 `编译()`，只导出 `编译鸿蒙`；`服务 { }` 给出明确报错文案。
7. 编辑器去网页残留：联想词库只基于鸿蒙组件表；10 个代码片段全部改写为鸿蒙中文块语法；语法高亮去掉网页关键字；标题与面包屑改为「LNYE 鸿蒙编译器」。
8. 手册修正为纯鸿蒙说明；默认示例网络图换源为国内可稳定访问的 `aka.doubaocdn.com`。
9. 清理网页遗留：删除 `服务.js`、`服务.lnye`、`启动全栈.bat`；`编译器.js` 改为直接产出鸿蒙工程；README 重写为纯鸿蒙说明。

验证：核心 `node --check` 通过；`鸿蒙/测试.js` **95 项断言全过**；命令行与 `构建鸿蒙工程.js` 产出 19 文件工程；编辑器单文件端到端无头测试通过。

> 更早的 v1.0.0（网页 + 鸿蒙双后端）与 v0.9.x 网页版见 [Releases](https://github.com/zh435/lnye-language/releases) 与 git 提交历史。

---

## 九、能力边界

- 支持：单页面 ArkUI 界面、静态布局与样式、`@State` 驱动的文字 / 显隐 / 样式切换、Toast、打开网址、GET 请求、AppStorage 存储。
- 不支持（需手写 ArkTS）：多页面路由、自定义组件、`ForEach` 列表数据源、动画、手势。
- 手机 App / 编辑器里的预览是**近似渲染**，不能真编译 HAP；真机效果以 DevEco Studio Run 为准。
- 生成的 `.ets` 不要手改，下次编译会覆盖；要改就改 `.lnye`。

---

## 十、目录结构（开源仓库）

```
lnye-language/
├── 核心.js                 # 唯一编译器核心：LNYE → ArkTS/ArkUI 工程（纯鸿蒙）
├── 编辑器.html             # 编辑器源码版（手机 App 与电脑版共用，需同目录 核心.js）
├── LNYE编译器.html         # 单文件编辑器（核心已内联，双击即用）
├── 编译器.js               # 命令行入口：直接产出鸿蒙工程目录
├── 构建单文件.js           # 把 编辑器.html + 核心.js 内联成 LNYE编译器.html
├── 编译.bat                # Windows 便捷编译
├── 桌面版/                 # Electron 桌面版源码（main.js / preload.js / package.json / 图标）
├── HarmonyOS/              # ★鸿蒙专区（详见 HarmonyOS/README.md）
│   ├── DevEco-Project/     # DevEco Stage 工程（19 个生成文件 + 手写 README，共 20；DevEco 打开可构建 HAP）
│   ├── Compiler-App/       # 「LNYE 鸿蒙编译器」安卓 App 源码（com.lain.lnye.harmony v1.0.3，独立签名 + build_apk.sh）
│   └── tools/              # 构建鸿蒙工程.js + 95 项测试 + 示例.lnye
├── 安卓/                   # 旧网页版主 App（com.lain.lnye，v0.9.6）源码，仅作历史保留，当前主线为 HarmonyOS/
├── LICENSE                 # Apache License 2.0
├── .gitignore
└── README.md
```

---

## 十一、构建「LNYE 鸿蒙编译器」App（可选）

[`HarmonyOS/Compiler-App/`](HarmonyOS/Compiler-App/README.md) 是安卓 WebView 壳的完整源码与开源构建脚本 `build_apk.sh`。需要 Android SDK 34、JDK 17 与自己的签名 keystore（通过环境变量传入，**keystore 与密码绝不入库**）。Release 里的 APK 用独立 keystore 签名，证书 SHA-256：

`c32b6b547061794e69e1300226c23ddbf7b6020aee3554b6e599d5b5952ca9cc`

---

## 十二、开源协议与商标

本项目基于 [Apache License 2.0](LICENSE) 开源。HarmonyOS / DevEco Studio / ArkTS / ArkUI 是华为的商标与技术，本项目为非官方的语言编译器与示例工程，与华为无关。

## 链接

- 源码仓库：<https://github.com/zh435/lnye-language>
- 全部 Release：<https://github.com/zh435/lnye-language/releases>
- 鸿蒙编译器 v1.0.3（APK + DevEco 工程 zip）：<https://github.com/zh435/lnye-language/releases/tag/harmony-v1.0.3>
- 鸿蒙专区说明：[`HarmonyOS/README.md`](HarmonyOS/README.md)
- 鸿蒙 HAP 工程构建：[`HarmonyOS/DevEco-Project/README.md`](HarmonyOS/DevEco-Project/README.md)
- 鸿蒙编译器 App 构建：[`HarmonyOS/Compiler-App/README.md`](HarmonyOS/Compiler-App/README.md)
