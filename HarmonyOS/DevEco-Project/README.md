# LNYE · DevEco 鸿蒙工程（HAP 目标）

这个文件夹是 **LNYE 玲语言编译器生成的完整 HarmonyOS / ArkTS / ArkUI 工程**，用华为 **DevEco Studio** 打开本目录即可同步、签名、编译出 `.hap` 安装包。

同一份中文 `.lnye` 源码，LNYE 可以编译成三种目标：Web（HTML/CSS/JS）、安卓 APK、鸿蒙 HAP（ArkTS）。本目录对应**鸿蒙目标**，是鸿蒙专区 [`HarmonyOS/`](../README.md) 的工程产物部分。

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

## 二、目录结构

```
DevEco-Project/
├── AppScope/                         # 应用级配置
│   ├── app.json5                     # 包名 com.lain.lnye.demo、版本 1.0.0、应用名、图标
│   └── resources/base/               # 应用名 string、app_icon.png
├── entry/                            # 主 HAP 模块
│   ├── build-profile.json5           # 模块构建配置（release 混淆开关等）
│   ├── oh-package.json5              # 模块依赖
│   ├── hvigorfile.ts                 # 模块构建脚本（hapTasks）
│   └── src/main/
│       ├── module.json5              # 模块配置：EntryAbility 入口、设备类型 phone/tablet
│       ├── ets/
│       │   ├── entryability/EntryAbility.ets   # UIAbility 入口，加载 pages/Index
│       │   └── pages/Index.ets                 # ★ LNYE 生成的 ArkUI 页面（勿手改，改 .lnye 重新生成）
│       └── resources/base/
│           ├── element/              # string.json / color.json
│           ├── media/                # icon.png / startIcon.png（已内置，可直接编译）
│           └── profile/main_pages.json         # 页面路由表（pages/Index）
├── build-profile.json5               # 工程级构建配置（compatibleSdkVersion 5.0.0(12)、runtimeOS HarmonyOS）
├── oh-package.json5                  # 工程依赖（hypium / hamock 测试框架）
├── hvigorfile.ts                     # 工程构建脚本（appTasks）
└── 鸿蒙导入说明.md                    # 生成器自带的更详细导入 / 资源 / 注意事项说明
```

生成器、测试与示例源码在专区的 [`../tools/`](../tools/) 目录（`构建鸿蒙工程.js`、`鸿蒙生成测试.js`、`示例.lnye`）。

## 三、怎么改界面 / 重新生成

`entry/src/main/ets/pages/Index.ets` 是**生成产物**，直接手改会在下次生成时被覆盖。正确做法是改 `.lnye` 源码后重新生成（在**仓库根目录**执行）：

```bash
node HarmonyOS/tools/构建鸿蒙工程.js HarmonyOS/tools/示例.lnye HarmonyOS/DevEco-Project "玲音 Demo" Index
```

参数依次为：输入 `.lnye`、输出工程目录、应用名、页面名。生成器会把完整工程（ArkTS、配置、图标、说明）写入输出目录。

也可以在 Node 里直接调用编译器核心（在仓库根目录）：

```js
const { 编译鸿蒙 } = require('./核心.js');
const fs = require('fs');
const r = 编译鸿蒙(fs.readFileSync('HarmonyOS/tools/示例.lnye', 'utf8'), {
  应用名: '玲音 Demo', 包名: 'com.lain.lnye.demo', 页面名: 'Index',
});
// r.ets 是 ArkTS 页面代码；r.文件 是整个工程的 [{路径, 文本|base64}]
```

跑生成器测试（在仓库根目录）：

```bash
node HarmonyOS/tools/鸿蒙生成测试.js
```

## 四、图片资源注意

鸿蒙资源必须打进 `entry/src/main/resources/base/media/`，编译期不能读任意磁盘路径，代码里用 `$r('app.media.资源名')` 引用。

- 示例里的本地图 `images/tou.jpg`，需要手动拷成 `entry/src/main/resources/base/media/tou.png`（文件名与代码中的资源名一致，扩展名随原图）。
- 网络图（`http(s)://...`）不用拷，ArkTS 里直接保留 URL 联网加载。

## 五、当前能力与限制（如实说明）

**已实现**（由 `核心.js` 的 `编译鸿蒙()` 生成，82 项 Node 无头测试全过）：

- 中文声明式 UI → ArkUI 组件：`Column / Row / Scroll / List / ListItem / Text / Button / Image / TextInput / Divider` 等；
- 中文属性映射：`宽 / 高 / 背景色 / 圆角 / 内边距 / 外边距(上/下/左/右) / 字号 / 字重 / 颜色 / 文字对齐 / 行高 / 间隔 / 主轴对齐 / 交叉轴对齐` 等；
- 交互状态编译为 `@State`：改文字、显示 / 隐藏（`Visibility`）、切换面板等，点击后界面真实更新；
- 样式复用（`样式 白卡 { ... }` + `<卡片 用="白卡">`）、循环 / 条件的静态展开；
- 本地图片转 `$r('app.media.*')` 资源、网络图保留 URL；
- `提示` → `promptAction.showToast`、`请求` → `@kit.NetworkKit` 的 http、`打开网址` → 系统 Want 跳浏览器；
- 生成完整可打开的 DevEco 工程脚手架（配置、路由、图标 PNG、说明）。

**限制**：

- 云主机没有 DevEco Studio / HarmonyOS SDK，**本工程尚未在真机或模拟器上编译、运行过 HAP**；ArkTS 严格类型检查、hvigor 版本与本地 DevEco 版本的匹配、自动签名、真机渲染效果，都需要你在本地 DevEco 里首次 Sync / Run 时验证。
- 生成的是**示例级工程**：复杂列表数据、页面路由跳转、权限申请、本地存储、网络封装、多模块 / 多 HAP 等需要在这个骨架上继续开发。
- 工程 `signingConfigs` 为空，**仓库不包含任何签名证书 / keystore**；本地用 DevEco 自动签名即可，切勿把自己的 `.p12 / .cer / .p7b / keystore` 提交到仓库。

## 六、开源协议

本目录随整个 LNYE 项目基于 [Apache License 2.0](../../LICENSE) 开源。鸿蒙 / HarmonyOS / DevEco Studio / ArkTS 是华为的商标与技术，本项目为非官方的语言编译器与示例工程，与华为无关。
