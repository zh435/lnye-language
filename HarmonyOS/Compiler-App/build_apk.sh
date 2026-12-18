#!/usr/bin/env bash
# =============================================================================
# LNYE 鸿蒙编译器 APK 构建脚本（v1.0.0，独立包名 com.lain.lnye.harmony）
#
# 这个 App 是一个安卓 WebView 壳：内置「LNYE 编辑器」前端（核心.js + 编辑器.html），
# 在手机上把同一份中文 .lnye 代码编译成鸿蒙 ArkTS/ArkUI 工程，并导出 DevEco 工程 zip。
# 它与主「LNYE 编译器」(com.lain.lnye) 包名不同、签名不同，可同时安装。
#
# 用法（在本目录 HarmonyOS/Compiler-App 运行；前端从上级 web/ 目录取用）：
#   1) 准备 Android SDK（build-tools 34.0.0 + platforms/android-34）与 JDK 17
#   2) 准备签名 keystore（生成方法见同目录 README.md），通过环境变量传入：
#        export HARMONY_KEYSTORE=/path/to/lnye-harmony.keystore
#        export HARMONY_KEY_PASS=你的keystore密码
#        export HARMONY_KEY_ALIAS=lnyeharmony      # 可选，默认 lnyeharmony
#      不设置 HARMONY_KEYSTORE 时，脚本会改用 Android debug 签名（仅本地测试，
#      不能作为正式 Release，也无法与正式包同签名覆盖安装）。
#   3) bash build_apk.sh
#
# 可覆盖的工具路径（默认按常见安装位置推断）：
#   ANDROID_BUILD_TOOLS、ANDROID_JAR、JAVAC
#
# 注意：keystore 与密码绝不写进仓库；本脚本只读取环境变量或本地 debug keystore。
# =============================================================================
set -euo pipefail

# ---- 工具路径（可用环境变量覆盖）----
BT="${ANDROID_BUILD_TOOLS:-$HOME/android-sdk/build-tools/34.0.0}"
AJ="${ANDROID_JAR:-$HOME/android-sdk/platforms/android-34/android.jar}"
JAVAC="${JAVAC:-$HOME/tools/jdk17/bin/javac}"
KEYTOOL="${KEYTOOL:-$(dirname "$JAVAC")/keytool}"
[ -x "$KEYTOOL" ] || KEYTOOL="keytool"
AAPT2="$BT/aapt2"
D8="$BT/d8"
ZIPALIGN="$BT/zipalign"
APKSIGNER="$BT/apksigner"

for t in "$AAPT2" "$D8" "$ZIPALIGN" "$APKSIGNER" "$JAVAC"; do
  if [ ! -x "$t" ]; then
    echo "缺少工具：$t" >&2
    echo "请安装 Android SDK build-tools 34.0.0 / platform android-34 与 JDK 17，" >&2
    echo "或用 ANDROID_BUILD_TOOLS / ANDROID_JAR / JAVAC 环境变量指定。" >&2
    exit 1
  fi
done

# ---- 目录定位 ----
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# 前端内核在 HarmonyOS/web/（编辑器.html + 核心.js）
WEB="$(cd "$SCRIPT_DIR/../web" && pwd)"
BUILD="$SCRIPT_DIR/build"
mkdir -p "$BUILD/assets" "$BUILD/classes" "$BUILD/out"

echo "== 同步最新前端（web/ 核心.js + 编辑器.html）到 assets =="
cp "$WEB/核心.js" "$BUILD/assets/core.js"
# 编辑器.html 里以 <script src="核心.js"> 引用，打进 APK 时改名为 core.js
sed 's#src="核心.js"#src="core.js"#' "$WEB/编辑器.html" > "$BUILD/assets/editor.html"
echo "  assets/core.js $(wc -c < "$BUILD/assets/core.js") B；assets/editor.html $(wc -c < "$BUILD/assets/editor.html") B"

echo "== 1/8 清理旧产物 =="
rm -rf "$BUILD/out" "$BUILD/classes"
rm -f "$BUILD/res.zip" "$BUILD/app-unsigned.apk" "$BUILD/app-with-dex.apk" "$BUILD/app-aligned.apk"
mkdir -p "$BUILD/out" "$BUILD/classes"

echo "== 2/8 编译资源 (aapt2 compile) =="
"$AAPT2" compile --dir "$SCRIPT_DIR/res" -o "$BUILD/out/res.zip"

echo "== 3/8 链接资源 + assets + manifest (aapt2 link) =="
"$AAPT2" link \
  -o "$BUILD/out/app-unsigned.apk" \
  -I "$AJ" \
  --manifest "$SCRIPT_DIR/AndroidManifest.xml" \
  -A "$BUILD/assets" \
  -R "$BUILD/out/res.zip" \
  --min-sdk-version 21 \
  --target-sdk-version 34 \
  --auto-add-overlay

echo "== 4/8 编译 Java (javac --release 8) =="
"$JAVAC" --release 8 -encoding UTF-8 -classpath "$AJ" -d "$BUILD/classes" \
  $(find "$SCRIPT_DIR/src" -name "*.java")

echo "== 5/8 转 dex (d8，仅 harmony 子包) =="
"$D8" --min-api 21 --output "$BUILD/out" \
  $(find "$BUILD/classes/com/lain/lnye/harmony" -name "*.class")

echo "== 6/8 把 classes.dex 打入 apk =="
cp "$BUILD/out/app-unsigned.apk" "$BUILD/out/app-with-dex.apk"
( cd "$BUILD/out" && zip -q -j app-with-dex.apk classes.dex )

echo "== 7/8 zipalign 对齐 =="
"$ZIPALIGN" -f -p 4 "$BUILD/out/app-with-dex.apk" "$BUILD/out/app-aligned.apk"

echo "== 8/8 签名 =="
OUT_APK="$BUILD/LNYE鸿蒙编译器.apk"
if [ -n "${HARMONY_KEYSTORE:-}" ] && [ -f "$HARMONY_KEYSTORE" ]; then
  : "${HARMONY_KEY_PASS:?使用正式 keystore 时必须设置 HARMONY_KEY_PASS}"
  HARMONY_KEY_ALIAS="${HARMONY_KEY_ALIAS:-lnyeharmony}"
  "$APKSIGNER" sign \
    --ks "$HARMONY_KEYSTORE" \
    --ks-pass "pass:$HARMONY_KEY_PASS" \
    --key-pass "pass:$HARMONY_KEY_PASS" \
    --ks-key-alias "$HARMONY_KEY_ALIAS" \
    --out "$OUT_APK" \
    "$BUILD/out/app-aligned.apk"
  echo "  已用正式 keystore 签名：$HARMONY_KEYSTORE（alias=$HARMONY_KEY_ALIAS）"
else
  DEBUG_KS="${ANDROID_DEBUG_KEYSTORE:-$HOME/.android/debug.keystore}"
  if [ ! -f "$DEBUG_KS" ]; then
    echo "  未找到 debug keystore，自动生成：$DEBUG_KS"
    mkdir -p "$(dirname "$DEBUG_KS")"
    "$KEYTOOL" -genkeypair -keystore "$DEBUG_KS" \
      -storepass android -keypass android -alias androiddebugkey \
      -keyalg RSA -keysize 2048 -validity 10000 \
      -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1
  fi
  "$APKSIGNER" sign \
    --ks "$DEBUG_KS" \
    --ks-pass pass:android --key-pass pass:android \
    --ks-key-alias androiddebugkey \
    --out "$OUT_APK" \
    "$BUILD/out/app-aligned.apk"
  echo "  ⚠ 未设置 HARMONY_KEYSTORE，已用 Android debug 签名（仅本地测试，勿用于正式 Release）"
fi

echo "---- 校验 ----"
"$APKSIGNER" verify --print-certs "$OUT_APK" 2>/dev/null | grep -E "Signer #1 certificate DN|SHA-256" | head -2
"$AAPT2" dump badging "$OUT_APK" 2>/dev/null | grep -E "^package:|application-label:|sdkVersion:|targetSdkVersion:"
ls -la "$OUT_APK"
echo "BUILD_OK: $OUT_APK"
