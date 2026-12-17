#!/usr/bin/env bash
# 在云主机上用 Gradle 8.7 + JDK17 构建最小 Kotlin 安卓 POC 的 debug APK。
# 用法：bash build-apk.sh
set -euo pipefail

# 路径均可通过环境变量覆盖：JAVA_HOME / ANDROID_HOME（或 ANDROID_SDK_ROOT）/ GRADLE_BIN
export JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk-amd64}"
export PATH="$JAVA_HOME/bin:$PATH"
# 环境里的代理变量是空字符串，会让 Java 工具解析代理失败，构建时清掉（白名单域名直连可达）
unset HTTP_PROXY HTTPS_PROXY http_proxy https_proxy ALL_PROXY all_proxy

export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/android-sdk}}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
if [ -n "${GRADLE_BIN:-}" ]; then
  GRADLE="$GRADLE_BIN"
elif command -v gradle >/dev/null 2>&1; then
  GRADLE="gradle"
else
  GRADLE="$HOME/gradle-8.7/bin/gradle"
fi
PROJ="$(cd "$(dirname "$0")/LnyeAndroidPoc" && pwd)"

cd "$PROJ"
# 显式指定 SDK 路径（仅本机构建用；交付工程时此文件可删，Android Studio 会自动生成）
printf 'sdk.dir=%s\n' "$ANDROID_HOME" > local.properties

echo ">> 工程目录: $PROJ"
echo ">> JAVA: $(java -version 2>&1 | head -1)"
echo ">> 开始 assembleDebug（首次会下载 AGP/Kotlin/依赖，耗时较长）..."
"$GRADLE" --no-daemon --console=plain :app:assembleDebug

APK="$PROJ/app/build/outputs/apk/debug/app-debug.apk"
echo "--------------------------------------------------"
if [ -f "$APK" ]; then
  echo "APK_FOUND: $APK"
  ls -lh "$APK"
  file "$APK"
  echo "APK_BUILD_OK"
else
  echo "APK_NOT_FOUND，构建可能失败，请看上方日志"
  exit 1
fi
