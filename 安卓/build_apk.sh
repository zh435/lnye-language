#!/usr/bin/env bash
# LNYE 编译器 APK 构建脚本（v0.9.4）
#
# 依赖：Android SDK（build-tools 34.0.0、platforms/android-34）、JDK 17、zip
#
# 用法：
#   export ANDROID_HOME=/path/to/android-sdk      # 也可用 ANDROID_SDK_ROOT
#   export JDK17_HOME=/path/to/jdk-17            # 可选，默认 ~/tools/jdk17
#   export LNYE_KEYSTORE=/path/to/lnye.keystore  # 可选，默认 build/lnye.keystore
#   export LNYE_KEYSTORE_PASS=你的keystore密码     # 必填
#   bash build_apk.sh
#
# 首次构建前生成签名密钥（请自行妥善保管，切勿提交到仓库）：
#   keytool -genkeypair -v -keystore lnye.keystore -alias lnye \
#     -keyalg RSA -keysize 2048 -validity 36500
#
# 注意：不同 keystore 签名的 APK 不能互相覆盖安装；要升级已发布的 App，
# 必须使用与线上版本相同的 keystore。
set -euo pipefail

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/android-sdk}}"
BT="$SDK/build-tools/34.0.0"
AJ="$SDK/platforms/android-34/android.jar"
JAVAC="${JDK17_HOME:-$HOME/tools/jdk17}/bin/javac"
AAPT2="$BT/aapt2"
D8="$BT/d8"
ZIPALIGN="$BT/zipalign"
APKSIGNER="$BT/apksigner"

# 脚本位于 安卓/build_apk.sh，构建目录是同级 build/
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
BUILD_DIR="$SCRIPT_DIR/build"
KS="${LNYE_KEYSTORE:-$BUILD_DIR/lnye.keystore}"
KS_PASS="${LNYE_KEYSTORE_PASS:-}"
KS_ALIAS="${LNYE_KEYSTORE_ALIAS:-lnye}"

for tool in "$AAPT2" "$D8" "$ZIPALIGN" "$APKSIGNER" "$JAVAC"; do
  if [ ! -x "$tool" ]; then
    echo "✗ 找不到工具：$tool" >&2
    echo "  请安装 Android SDK build-tools 34.0.0 / platform android-34 与 JDK 17，" >&2
    echo "  并设置 ANDROID_HOME（或 ANDROID_SDK_ROOT）、JDK17_HOME。" >&2
    exit 1
  fi
done
if [ -z "$KS_PASS" ]; then
  echo "✗ 请先设置环境变量 LNYE_KEYSTORE_PASS（keystore 密码）。" >&2
  exit 1
fi
if [ ! -f "$KS" ]; then
  echo "✗ 找不到 keystore：$KS" >&2
  echo "  首次构建请先用 keytool 生成（见脚本顶部注释），或用 LNYE_KEYSTORE 指定路径。" >&2
  exit 1
fi

cd "$BUILD_DIR"
mkdir -p assets

echo "== 同步最新前端（核心.js + 编辑器.html）到 assets =="
cp "$ROOT/核心.js" assets/core.js
sed 's#src="核心.js"#src="core.js"#' "$ROOT/编辑器.html" > assets/editor.html
echo "assets/core.js $(wc -c < assets/core.js) B；assets/editor.html $(wc -c < assets/editor.html) B"

echo "== 1/8 清理旧产物 =="
rm -rf out classes compiled_res.zip app-unsigned.apk app-with-dex.apk app-aligned.apk
mkdir -p out classes

echo "== 2/8 编译资源 (aapt2 compile) =="
"$AAPT2" compile --dir res -o out/res.zip

echo "== 3/8 链接资源+assets+manifest (aapt2 link) =="
"$AAPT2" link \
  -o out/app-unsigned.apk \
  -I "$AJ" \
  --manifest AndroidManifest.xml \
  -A assets \
  -R out/res.zip \
  --min-sdk-version 21 \
  --target-sdk-version 34 \
  --auto-add-overlay

echo "== 4/8 编译 Java (javac --release 8) =="
"$JAVAC" --release 8 -encoding UTF-8 -classpath "$AJ" -d classes $(find src -name "*.java")

echo "== 5/8 转 dex (d8) =="
"$D8" --min-api 21 --output out classes/com/lain/lnye/*.class

echo "== 6/8 把 classes.dex 打入 apk =="
cp out/app-unsigned.apk out/app-with-dex.apk
( cd out && zip -q -j app-with-dex.apk classes.dex )

echo "== 7/8 zipalign 对齐 =="
"$ZIPALIGN" -f -p 4 out/app-with-dex.apk out/app-aligned.apk

echo "== 8/8 签名 (apksigner) =="
"$APKSIGNER" sign \
  --ks "$KS" \
  --ks-pass "pass:$KS_PASS" \
  --key-pass "pass:$KS_PASS" \
  --ks-key-alias "$KS_ALIAS" \
  --out LNYE编译器.apk \
  out/app-aligned.apk

echo "---- 校验 ----"
"$APKSIGNER" verify --print-certs LNYE编译器.apk 2>/dev/null | grep -E "Signer #1 certificate DN|SHA-256" | head -2
"$AAPT2" dump badging LNYE编译器.apk 2>/dev/null | grep -E "^package:|application-label:|sdkVersion:|targetSdkVersion:"
ls -la LNYE编译器.apk
echo "BUILD_OK"
