# LNYE · DevEco 鸿蒙工程（HAP 目标）

这个文件夹是 **LNYE 玲语言编译器 v1.0.3 生成的完整 HarmonyOS / ArkTS / ArkUI 工程**：生成器产出 **19 个工程文件**（含本地图占位图 `tou.png` 与 `鸿蒙导入说明.md`），另外附了本手写说明 `README.md`，所以本目录共 **20 个文件**。用华为 **DevEco Studio** 打开本目录即可同步、签名、编译出 `.hap` 安装包。

同一份中文 `.lnye` 源码，LNYE 现在只编译鸿蒙目标（ArkTS / ArkUI）。本目录对应鸿蒙专区 [`HarmonyOS/`](../README.md) 的工程产物部分。

> **这里放的是 HAP 工程源码，不是现成的 `.hap` 二进制。**
> 开源仓库 / 云主机没有 DevEco Studio 与 HarmonyOS SDK，无法在云端编译 HAP；`.hap` 必须在你自己的电脑上用 DevEco Studio 构建（并登录华为账号自动签名）。这也是「要自己改、要下载 HAP 就得用电脑搞」的原因。

## 一、用 DevEco Studio 打开并构建 HAP

1. 电脑安装 **DevEco Studio 5.0**（HarmonyOS NEXT SDK，API 12 / `5.0.0(12)` 及以上）。
2. 打开 DevEco Studio → **File → Open**，选择本 `DevEco-Project/` 文件夹本身（工程根目录，**不要**只选里面的 `entry/`）。
3. 等待 hvigor 同步完成（首次会下载依赖，需要几分钟）。
4. 配置签名：**File → Project Structure → Signing Configs**，勾选 **Automatically generate signature**，登录华为账号即可自动生成调试证书，无需手动准备 keystore / 证书。
5. 顶部选择真机或模拟器，点 **▶ Run** 运行；或菜单 **Build → Build Hap(s)/APP(s) → Build Hap(s)** 构建 HAP。
6. 构建产物通常在：
   `entry/build/default/outputs/default/entry-default-signed.hap`
   把这个 `.hap` 传到鸿蒙手机安装即可（需在手机上允许安装未知来源应用）。

## 二、目录结构（19 个生成文件 + 本 README，共 20 个文件）

```
DevEco-Project/
├── AppScope/                         # 应用级配置
│   ├── app.json5                     # bundleName com.lain.lnye.demo、versionName 1.0.0（示例工程自身版本）、应用名、图标
│   └── resources/base/
│       ├── element/string.json      # 应用名「玲音 Demo」
│       └── media/app_icon.png        # 应用图标
├── entry/                            # 主 HAP 模块
│   ├── build-profile.json5           # 模块构建配置（无多余 ohosTest target）
│   ├── oh-package.json5              # 模块依赖
│   ├── hvigorfile.ts                 # 模块构建脚本（hapTasks）
│   └── src/main/
│       ├── module.json5              # 模块配置：EntryAbility、桌面入口 ohos.want.action.home、INTERNET 权限
│       ├── ets/
│       │   ├── entryability/EntryAbility.ets   # UIAbility 入口，加载 pages/Index
│       │   └── pages/Index.ets                 # ★ LNYE 生成的 ArkUI 页面（勿手改，改 .lnye 重新生成）
│       └── resources/base/
│           ├── element/color.json
│           ├── element/string.json
│           ├── media/icon.png
│           ├── media/startIcon.png
│           ├── media/tou.png                    # 本地图占位图（64×64 浅灰，解压即可编译）
│           └── profile/main_pages.json         # 页面路由表（pages/Index）
├── build-profile.json5               # 工程级构建配置（compatibleSdkVersion 5.0.0(12)、runtimeOS HarmonyOS）
├── oh-package.json5                  # 工程依赖（hypium / hamock 测试框架）
├── hvigorfile.ts                     # 工程构建脚本（appTasks）
├── 鸿蒙导入说明.md                    # 生成器自带的导入 / 资源 / 注意事项说明
└── README.md                         # 本开源使用说明（手写，非生成器产物；重新生成不会覆盖它）
```

生成器、测试与示例源码在专区的 [`../tools/`](../tools/) 目录（`构建鸿蒙工程.js`、`鸿蒙生成测试.js`、`示例.lnye`）。

## 三、怎么改界面 / 重新生成

`entry/src/main/ets/pages/Index.ets` 是**生成产物**，直接手改会在下次生成时被覆盖。正确做法是改 `.lnye` 源码后，在**仓库根目录**重新生成：

```bash
node HarmonyOS/tools/构建鸿蒙工程.js HarmonyOS/tools/示例.lnye HarmonyOS/DevEco-Project "玲音 Demo" Index
```

参数依次为：输入 `.lnye`、输出工程目录、应用名、页面名。生成器会把完整工程（ArkTS、配置、图标、占位图、说明，共 **19 个生成文件**）写入输出目录；它不生成也不删除本手写 `README.md`，若输出到本目录，README 会保留。

也可以在 Node 里直接调用编译器核心（在仓库根目录）：

```js
const { 编译鸿蒙 } = require('./核心.js');
const fs = require('fs');
const r = 编译鸿蒙(fs.readFileSync('HarmonyOS/tools/示例.lnye', 'utf8'), {
  应用名: '玲音 Demo', 页面名: 'Index',
});
// r.ets 是 ArkTS 页面代码；r.文件 是整个工程的 [{路径, 文本|base64}]
```

跑生成器测试（在仓库根目录）：

```bash
node HarmonyOS/tools/鸿蒙生成测试.js
# 期望：通过 95 项，失败 0 项
```

## 四、图片资源注意

鸿蒙资源必须打进 `entry/src/main/resources/base/media/`，编译期不能读任意磁盘路径，代码里用 `$r('app.media.资源名')` 引用。

- 示例里的本地图 `images/tou.jpg`，生成器会自动放一张**占位图** `entry/src/main/resources/base/media/tou.png`（64×64 浅灰），所以工程解压后即可编译通过；拿到原图后，按 `鸿蒙导入说明.md` 的清单用同名文件覆盖 `tou.png` 即可显示真图。
- 网络图（`http(s)://...`）不用拷，ArkTS 里直接保留 URL 联网加载（工程已声明 `ohos.permission.INTERNET`）。
- 资源名会小写化、非法字符转下划线、重名自动加序号。

## 五、当前能力与限制（如实说明）

**已实现**（由 `核心.js` 的 `编译鸿蒙()` 生成，95 项 Node 无头测试全过）：

- 中文声明式 UI → ArkUI 组件：`Column / Row / Scroll / List / ListItem / Text / Button / Image / TextInput / Divider` 等；
- 中文属性映射：宽 / 高 / 背景色 / 圆角 / 内边距 / 外边距（上 / 下 / 左 / 右）/ 字号 / 字重 / 颜色 / 文字对齐 / 行高 / 间隔 / 主轴对齐 / 交叉轴对齐等；
- 交互状态编译为 `@State`：改文字、显示 / 隐藏（`Visibility`）、切换面板、改样式（颜色自动转十六进制）等，点击后界面真实更新；
- 样式复用（`样式 白卡 { ... }` + `<卡片 用="白卡">`）、循环 / 条件的静态展开；
- 本地图片转 `$r('app.media.*')` 资源并自动生成占位 PNG、网络图保留 URL；
- `提示` → `promptAction.showToast`、`请求` → `@kit.NetworkKit` 的 http、`打开网址` → 系统 Want 跳浏览器、`存储` → `AppStorage`；
- 生成完整可打开的 DevEco 工程脚手架（配置、路由、图标、占位图、说明，共 **19 个生成文件**）；
- v1.0.2 已修复真机桌面入口 action（`ohos.want.action.home`）、联网权限、ohosTest target 报错、本地图资源缺失、非法颜色值等问题。

**限制**：

- 云主机没有 DevEco Studio / HarmonyOS SDK，**本工程尚未在真机或模拟器上编译、运行过 HAP**；ArkTS 严格类型检查、hvigor 版本与本地 DevEco 版本的匹配、自动签名、真机渲染效果，都需要你在本地 DevEco 里首次 Sync / Run 时验证。
- 生成的是**示例级工程**：复杂列表数据（`ForEach`）、多页面路由、自定义组件、动画、手势、权限申请、本地存储封装、网络封装、多模块 / 多 HAP 等需要在这个骨架上继续开发。
- 工程 `signingConfigs` 为空，**仓库不包含任何签名证书 / keystore**；本地用 DevEco 自动签名即可，切勿把自己的 `.p12 / .cer / .p7b / keystore` 提交到仓库。

## 六、开源协议

本目录随整个 LNYE 项目基于 [Apache License 2.0](../../LICENSE) 开源。鸿蒙 / HarmonyOS / DevEco Studio / ArkTS 是华为的商标与技术，本项目为非官方的语言编译器与示例工程，与华为无关。
