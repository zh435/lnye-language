# LNYE 鸿蒙编译器 · 安卓 App 源码

「LNYE 鸿蒙编译器」是一个**独立的安卓 WebView 应用**：在手机上运行 LNYE 编辑器前端，把中文 `.lnye` 代码编译成鸿蒙 ArkTS / ArkUI 工程，并导出 DevEco 工程 zip。

- 包名：`com.lain.lnye.harmony`
- 版本：versionName `1.0.15` / versionCode `22`（内部已含 1.0.13→1.0.16 各次迭代全部修复，按 Manifest 权威号 v1.0.15 对外发布）
- 签名：独立 keystore（与旧网页版主 App `com.lain.lnye` 不同，可同时安装、互不覆盖）
- 证书 SHA-256：`c32b6b547061794e69e1300226c23ddbf7b6020aee3554b6e599d5b5952ca9cc`
- 证书 DN：`CN=LNYE Harmony Compiler, OU=LAIN, O=LaIn Tech, L=Guangzhou, ST=Guangdong, C=CN`
- minSdk `21` / targetSdk `34`；权限仅 `INTERNET`、`ACCESS_NETWORK_STATE`（文件读写走 Android SAF，不需要「所有文件访问」敏感权限）

## 目录结构

```
Compiler-App/
├── AndroidManifest.xml           # 包名 / 版本 1.0.15(22) / 权限 / 启动 Activity / 图标
├── build_apk.sh                  # 开源构建脚本（keystore 走环境变量，密码不入库）
├── res/mipmap-*/ic_launcher.png  # 5 个密度的桌面图标（带 HarmonyOS 角标）
├── 图标-1024.png                  # 高清图标源图
└── src/com/lain/lnye/harmony/
    ├── MainActivity.java         # WebView 壳 + 全部 JS 桥
    ├── 图片校验.java              # 图片魔数 / 解码 / 尺寸校验
    └── 资源路径.java              # 预览虚拟域名 URL 规范化 / MIME 猜测
```

构建时脚本会从上级 [`web/`](../web/) 目录复制 `核心.js` → `assets/core.js`、`编辑器.html`（把 `src="核心.js"` 改成 `src="core.js"`）→ `assets/editor.html`。前端的唯一数据源是 `web/` 目录这两个文件，本目录不重复存放前端。

## 构建环境

- JDK 17（`javac --release 8`）
- Android SDK：build-tools `34.0.0`（`aapt2` / `d8` / `zipalign` / `apksigner`）+ platforms `android-34`
- 不需要 Node（前端已在上级 `web/` 目录，脚本只做复制与打包）

工具路径默认按 `$HOME/android-sdk/...`、`$HOME/tools/jdk17/...` 推断，可用环境变量覆盖：`ANDROID_BUILD_TOOLS`、`ANDROID_JAR`、`JAVAC`、`KEYTOOL`。

## 构建步骤

### 1. 准备签名 keystore（自己生成，切勿提交）

```bash
keytool -genkeypair -v \
  -keystore lnye-harmony.keystore \
  -alias lnyeharmony \
  -keyalg RSA -keysize 2048 -validity 36500 \
  -dname "CN=LNYE Harmony Compiler, OU=LAIN, O=LaIn Tech, L=Guangzhou, ST=Guangdong, C=CN"
```

### 2. 用环境变量传入签名信息并构建

```bash
cd HarmonyOS/Compiler-App
export HARMONY_KEYSTORE=/path/to/lnye-harmony.keystore
export HARMONY_KEY_PASS=你的keystore密码
export HARMONY_KEY_ALIAS=lnyeharmony      # 可选，默认 lnyeharmony
bash build_apk.sh
```

产物：`HarmonyOS/Compiler-App/build/LNYE鸿蒙编译器.apk`（`build/` 已被 `.gitignore` 忽略）。

不设置 `HARMONY_KEYSTORE` 时，脚本会自动生成 / 使用 `~/.android/debug.keystore` 做 **debug 签名**，仅用于本地测试，不能作为正式 Release，也无法与正式包同签名覆盖安装。

### 3. 校验产物

```bash
apksigner verify --print-certs build/LNYE鸿蒙编译器.apk
aapt2 dump badging build/LNYE鸿蒙编译器.apk | grep -E '^package:|application-label:'
```

## 已验证的可复现性（v1.0.15）

开源构建脚本已用仓库当前源码 + 正式 keystore 复现构建：`versionCode=22 / versionName=1.0.15`、签名 SHA-256 `c32b6b54…52ca9cc` 与正式 Release 包一致；APK 大小 `189373B`，APK 内 `assets/core.js` md5 `182fdba108838c3d6dddcc4d68b1b030`、`assets/editor.html`（sed 后）md5 `4342ef762fc31a2fe241a45c7e3f6a3e`，与源构建包内解压后逐文件完全相同。APK 整体 md5 因 zip 条目时间戳 / 签名块不同而不同（仓库重建为 `547e0405f71193a4a52acc8f9fe863f6`，仅作记录），属正常的非确定性差异；**解压后前端字节一致 + 签名一致 + 版本号一致**即证明是同一源码构建。

## 主要 JS 桥能力（MainActivity）

- SAF 多项目管理：`listProjects / 新建项目 / pickFolder / removeProject / setCurrentProject / 添加项目记录`（`setCurrentProject(treeUri, rootRel)`、`removeProject(treeUri, rootRel)`、`添加项目记录(treeUri, 名称, rootRel)` 均带 rootRel，支持一个授权树承载多个子文件夹项目）
- 文件树读写：`listTree / readFile / writeFile / writeFileBase64 / createFolder / delete / rename`
- 图片：`pickImage / pickImageFromFiles / pickImageToProject(uri,dirRel,maxEdge,quality) / writeImageBase64ToProject(uri,dirRel,b64,ext) / readImageBase64(uri,rel,maxEdge,quality) / downloadImageToProject / downloadImageBase64`（魔数校验、EXIF 矫正、最长边 / JPEG 质量压缩、重编码，写项目隐藏目录 `.资源/`；另有 `pickImageInline(maxEdge,quality) / 取内联图片()` 供内联图链路）
- 预览：`setPreviewHtml` + WebView 原生资源拦截器（虚拟项目域名 + 一致 `<base>`，本地图 / 网络图按浏览器原生规则加载）
- 鸿蒙工程导出：前端把 19 个文件打成纯 JS zip（store + CRC32 + UTF-8 文件名），经 `writeFileBase64` 写进当前项目根目录

## 限制

- 这是**安卓 WebView 壳**，不是鸿蒙原生 HAP；纯血 HarmonyOS NEXT 不能安装。
- 手机里不能跑 Node 后端（v1.0.2 起网页后端已移除，`服务{}` 会明确报错）；鸿蒙目标只编界面。
- 云主机无模拟器 / 真机，SAF 多级目录、虚拟域名拦截、真机渲染等仍需装机实测。

## 协议

Apache License 2.0（见仓库根 [LICENSE](../../LICENSE)）。
