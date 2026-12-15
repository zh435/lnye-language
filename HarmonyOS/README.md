# HarmonyOS 鸿蒙专区 · LNYE 玲语言

同一份中文 `.lnye` 源码，除了编成网页（HTML/CSS/JS），还能编成**鸿蒙原生 ArkTS / ArkUI 工程**，用华为 DevEco Studio 打开即可签名、运行、打包 `.hap`。本目录把所有鸿蒙相关的东西集中在一起。

| 子目录 | 是什么 |
| --- | --- |
| [`DevEco-Project/`](DevEco-Project/) | 生成好的完整 DevEco Stage 工程（18 个工程文件，DevEco Studio 直接 Open，可构建 HAP） |
| [`Compiler-App/`](Compiler-App/) | 「LNYE 鸿蒙编译器」安卓 App 源码（`com.lain.lnye.harmony` v1.0.0，独立签名，手机上导出鸿蒙工程） |
| [`tools/`](tools/) | 鸿蒙后端生成器 CLI、82 项 Node 测试、示例 `.lnye` |

> 鸿蒙编译器 **v1.0.0** 已发布：[Release `harmony-v1.0.0`](https://github.com/zh435/lnye-language/releases/tag/harmony-v1.0.0)，内含安卓 APK 与 DevEco 工程 zip 两个资产。

---

## 一、三种用法

### 1. 手机上直接用（安卓 App）

下载 Release 里的 `LNYE-Harmony-Compiler-v1.0.0.apk` 安装。它是一个**独立安卓 App**（包名 `com.lain.lnye.harmony`，versionName `1.0.0` / versionCode `1`，独立 keystore 签名，桌面图标带 HarmonyOS 角标），和主「LNYE 编译器」（`com.lain.lnye`）**包名不同、签名不同，可同时安装、互不覆盖**。

在 App 里写 `.lnye` → 顶栏目标切到「鸿蒙」→ 编译 → 点「鸿蒙工程」导出 DevEco 工程 zip（经原生桥写进当前项目目录），传到电脑解压即可。

> 注意：这个 APK 是**安卓 WebView 壳**（在安卓手机上运行、用来生成鸿蒙工程），**不是鸿蒙原生 HAP**；纯血 HarmonyOS NEXT 不能安装 APK，但你写的 LNYE 代码能编成鸿蒙 HAP 工程。

### 2. 电脑上出 HAP（推荐，真机 / 模拟器）

1. 下载 Release 里的 `LNYE-Harmony-DevEco-Project-v1.0.0.zip` 解压，或直接用本仓库的 [`DevEco-Project/`](DevEco-Project/)；
2. 安装 **DevEco Studio 5.0**（HarmonyOS NEXT SDK，API 12 / `5.0.0(12)` 及以上）；
3. `File → Open` 选择工程根目录（含 `AppScope/`、`entry/`、`build-profile.json5` 的那一层，**不要**只选里面的 `entry/`）；
4. 等 hvigor 同步完成，`File → Project Structure → Signing Configs` 勾选 **Automatically generate signature**，登录华为账号自动签名；
5. 选真机或模拟器点 ▶ Run，或 `Build → Build Hap(s)/APP(s) → Build Hap(s)`，产物通常在 `entry/build/default/outputs/default/entry-default-signed.hap`。

详细步骤与图片资源注意事项见 [`DevEco-Project/README.md`](DevEco-Project/README.md)。

### 3. 命令行生成工程（无需 DevEco）

需要 Node.js 18+（电脑 / 云主机均可，不需要 DevEco Studio）：

```bash
# 在仓库根目录执行
node HarmonyOS/tools/构建鸿蒙工程.js HarmonyOS/tools/示例.lnye ./我的鸿蒙工程 "玲音 Demo" Index
# 参数依次为：输入 .lnye、输出目录、应用名、页面名（后两个可省略）
```

生成的目录就是可直接用 DevEco Studio 打开的完整工程（ArkTS、配置、路由、内置 PNG 图标、导入说明）。

---

## 二、能力概览（v1.0.0）

- **组件映射**：页面 / 卡片 / 列 → `Column`，行 / 头部 / 页脚 → `Row`，文字 / 标题 → `Text`，图片 → `Image`，按钮 → `Button`，输入框 → `TextInput`，列表 / 项 → `List` / `ListItem`，表格按行列拍平成 Column / Row / Text，分割线 → `Divider`。
- **属性映射**：宽高（数字走 vp、百分比带引号）、颜色（中文颜色名自动转十六进制）、圆角 / 内外边距（四边拆分）、边框、阴影、flex 主轴 / 交叉轴 / 自身对齐、透明度、层级、可见性、objectFit；未识别的 CSS 收进「未映射」提示而不是报错。
- **交互 → @State**：鸿蒙没有 DOM，`改文字 / 显示 / 隐藏 / 切换显示 / 改样式` 会预扫描成 `@State` 变量，按钮 `onClick` 改成给状态赋值，点一下界面真变；`提示` → `promptAction.showToast`、`打开` → Want 拉起浏览器、`请求` → `@kit.NetworkKit`。
- **图片**：网络图原样 URL 直连；本地图转 `$r('app.media.xxx')`，并在 `鸿蒙导入说明.md` 列好「原路径 → 资源名」拷贝清单。
- **工程脚手架**：AppScope、build-profile、hvigorfile、oh-package、entry 模块、EntryAbility、module.json5、string / color / main_pages 资源、内置 PNG 图标，共 18 个工程文件。
- 编辑器内的鸿蒙预览是同一份代码的**网页近似渲染**并明确标注「鸿蒙预览（近似）」，真机效果以 DevEco Run 为准。

---

## 三、测试

鸿蒙后端有 **82 项 Node 无头断言**（工程结构 18 文件、JSON 可解析、图标是真 PNG、组件 / 属性映射、@State 交互、括号配平、无 HTML 残留、服务块报错、未知属性报错、循环 / 条件展开、Web 后端回归）：

```bash
node HarmonyOS/tools/鸿蒙生成测试.js
# 期望结尾：通过 82 项，失败 0 项 / 全部通过 ✅
```

---

## 四、编译「LNYE 鸿蒙编译器」App（可选）

[`Compiler-App/`](Compiler-App/) 是这个安卓 App 的完整源码（Java + AndroidManifest + 5 密度图标 + 开源构建脚本）。需要 Android SDK 34、JDK 17 与自己的签名 keystore，构建步骤见 [`Compiler-App/README.md`](Compiler-App/README.md)。**keystore 与密码绝不入库**；Release 里的 APK 用独立 keystore 签名（证书 SHA-256 `c32b6b54…52ca9cc`）。

---

## 五、限制（如实说明）

1. **仓库不含 `.hap` 二进制**：开源仓库与云主机没有 DevEco Studio / HarmonyOS SDK，无法在云端编译 HAP；`.hap` 必须在你自己的电脑上用 DevEco Studio 构建（并自动签名）。
2. **鸿蒙编译器 App 是安卓 APK（WebView 壳）**，不是鸿蒙原生应用；纯血 HarmonyOS NEXT 不能安装 APK，但它能在安卓手机上生成鸿蒙工程。
3. 鸿蒙目标只编**界面**：`服务{}` 后端块会明确报错；App 内无法真跑 ArkUI，只做结构校验 + 网页近似预览。
4. 生成的是**示例级工程**：复杂列表数据源、页面路由、权限申请、本地存储、网络封装、多模块 / 多 HAP 等需要在骨架上继续开发。
5. 鸿蒙生成器与网页后端共用仓库根目录的 [`核心.js`](../核心.js)（`编译鸿蒙()` 与 Web 编译都在里面）；`核心.js` 是共享核心、不移动，鸿蒙专属文件都集中在本目录。

---

## 六、与开发源项目的对应

开发源项目里鸿蒙相关内容在 `02/鸿蒙/`（`示例.lnye` / `测试.js` / `示例工程/`）与 `02/安卓/build/src/com/lain/lnye/harmony/`；开源仓库统一归拢到本 `HarmonyOS/` 专区。

---

## 七、开源协议与商标

本专区随整个 LNYE 项目基于 [Apache License 2.0](../LICENSE) 开源。HarmonyOS / DevEco Studio / ArkTS / ArkUI 是华为的商标与技术，本项目为非官方的语言编译器与示例工程，与华为无关。
