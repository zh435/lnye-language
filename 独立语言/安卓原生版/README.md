# 玲语言 安卓原生 IDE v1.3.10

真·原生 Android App（Kotlin + Jetpack Compose），包名 `com.lnye.ide`，minSdk 26 / targetSdk 34，release 签名（v2 方案）。

## 能做什么
- **语言内核全用 Kotlin 重写**：词法 → 语法 → 语义检查 → 树遍历解释器（无 JS、无 WebView、无 Node）。
- **#lnye 界面原生渲染**：`#lnye （ … ）` 引号块解析成界面树，用 Compose 原生画盒子（宽/高/圆角/位置相对·绝对/左/上/背景色/边框/内边距/字号/颜色/字重/对齐/透明度/显示/文字），`后端` 块里 `点击“盒子2”时调用=函数名` 会真的回调玲语言函数（支持 单击/点按/按下/点一下/点中 别名）。
- **系统桥（`系统` 模块，v1.3 全量补全）**：

| 调用 | 说明 | 权限 |
| --- | --- | --- |
| `系统.手电筒("开"/"关"/"切换"/"状态")` | 闪光灯控制，状态返回 {可用,开启,相机} | 多数机型免权限，极少数需相机授权 |
| `系统.手电筒状态()` | 直接返回状态表 | 同上 |
| `系统.音量("媒体"/"铃声"/"通知"/"闹钟", 0-100)` | 读/设音量百分比，不传第二参为读取 | 无 |
| `系统.铃声模式("响铃"/"震动"/"静音")` | 不传参读取当前模式 | 无（部分 ROM 需勿扰权限） |
| `系统.亮度(0-100)` | 读/设屏幕亮度，不传参读取（自动亮度返回"自动"） | 需「修改系统设置」特殊授权，自动跳设置页 |
| `系统.电池()` | 返回 {电量,充电中,充满,充电方式,温度} | 无 |
| `界面.文字(元素, 文本)` | 改界面上某个盒子的文字，改完立刻重绘（实时） | 无 |
| `界面.设置(元素, 属性, 值)` | 改任意属性：文字/背景色/宽/高/上/左… | 无 |
| `界面.取值(元素, 属性)` | 读某个盒子当前的属性值 | 无 |
| `界面.刷新()` | 手工改了界面表之后强制重绘 | 无 |
| `系统.保持常亮(true/false)` | 运行期间保持屏幕常亮 | 无 |
| `系统.通知("标题","内容")` | 发系统通知 | Android 13+ 运行时通知授权 |
| `系统.定位()` | 返回 {纬度,经度,精度,海拔,来源,时间} | 定位运行时授权 |
| `系统.传感器("光线"/"距离"/"加速度"/"陀螺仪")` | 单次采样，光线/距离返回数值，运动类返回 [x,y,z] | 无 |
| `系统.播放音频("路径或网址")` / `系统.停止音频()` | 播放本地文件或网络音频 | 无 |
| `系统.保存到下载("文件名","内容")` | 保存到 下载/玲语言/（Android 10+ 走 MediaStore，无需存储权限） | 低版本需存储授权 |
| `系统.剪贴板读()` / `系统.剪贴板写(文本)` | 剪贴板 | 无 |
| `系统.分享(标题,内容)` | 系统分享面板 | 无 |
| `系统.震动(毫秒)` | 震动 | VIBRATE |
| `系统.提示(文本)` | Toast 提示 | 无 |
| `系统.设备信息()` | 品牌/型号/系统/SDK/分辨率/版本/包名/工作目录 | 无 |
| `系统.网络状态()` | {已连接,可用,类型} | 网络状态权限 |
| `系统.打开链接(url)` / `系统.拨号(号码)` / `系统.发短信(号码,内容)` / `系统.打开应用(包名)` | 调起外部 App | 无 |

- **标准库**：`数学 / 文本 / 数组 / 表 / 时间 / JSON / 正则 / 编码(Base64·Hex·URL) / 随机 / 哈希(MD5·SHA) / 文件 / 目录 / 字节` 等。
- **IDE**：三主题（墨玉深空·宣纸朱砂·霓虹玻璃）、语法高亮、行号、光标跟随滚动、撤销/重做（最多 50 步）、Snippet 工具条、代码/界面/输出三页签、控制台（状态·耗时·清空·复制）、自动保存、字号调节、SAF 导入导出、分享源码、重命名/删除、内置 14 个示例（手电筒、系统能力、拍照、电池实时、传感器实时、图片界面等）。

## 目录
```
玲语言安卓原生版/
├── app/src/main/java/com/lnye/ide/
│   ├── MainActivity.kt          入口 + 运行时权限/特殊设置回调
│   ├── Workspace.kt             工作区文件管理（filesDir/workspace，启动自动补齐新示例）
│   ├── AndroidHost.kt           系统桥：手电筒/音量/亮度/电池/常亮/通知/定位/传感器/音频/下载/剪贴板/分享/震动/设备/网络/Intent/readLine
│   ├── lang/                    语言内核 Values·Lexer·Ast·Parser·Sema·Interpreter·Stdlib·UiDsl
│   └── ui/                      Theme·Highlighter·UiRenderer·App·EditorScreen·ImageLoader
├── app/src/main/assets/samples/ 14 个 .ly 示例
├── app/src/test/java/.../CoreTest.kt   20 个单测（144 条断言，全绿）
├── lnye-release.jks             release 签名（不入库；本地自备 jks，口令走环境变量 LNYE_ANDROID_STORE_PASSWORD / LNYE_ANDROID_KEY_PASSWORD，别名 LNYE_ANDROID_KEY_ALIAS，仓库内不写明文）
└── app/build/outputs/apk/release/app-release.apk  构建产物（不入库，走 Release 分发）
```

## 构建
```bash
export JAVA_HOME=/home/user/tools/jdk17
export ANDROID_HOME=/home/user/android-sdk ANDROID_SDK_ROOT=/home/user/android-sdk
export GRADLE_OPTS="-Djavax.net.ssl.trustStore=/etc/ssl/certs/java/cacerts -Djavax.net.ssl.trustStorePassword=changeit"
# release 签名（jks 不入库；只跑 debug 单测可跳过下面三行）
export LNYE_ANDROID_STORE_PASSWORD=你的口令
export LNYE_ANDROID_KEY_PASSWORD=你的口令
export LNYE_ANDROID_KEY_ALIAS=lnye
/home/user/gradle-8.7/bin/gradle :app:testDebugUnitTest :app:assembleRelease --console=plain
```
（必须带 truststore 参数，否则解析依赖报 PKIX 错误。签名材料与口令均不入库。）

## 注意
- 本环境无模拟器，UI 与系统桥仅通过编译 + JVM 单测验证；真机行为以实际手机为准。
- 手电筒在 Android 6+ 通常无需 CAMERA 权限；个别 ROM 会弹相机授权，按提示允许即可。
- 亮度、定位、通知、存储属于系统敏感能力，首次调用会弹授权或跳设置页，授权一次后后续运行不再打扰。
