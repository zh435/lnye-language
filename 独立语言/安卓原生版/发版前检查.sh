#!/bin/bash
# 发版前检查：确保「里子」和「面子」一致，别出现版本号/示例数/文案过期
# 用法：bash 发版前检查.sh
cd "$(dirname "$0")" || exit 1

fail=0
say() { printf "%s\n" "$*"; }
ok()  { say "  ✔ $*"; }
bad() { say "  ✖ $*"; fail=1; }

G=$([ -f app/build.gradle.kts ] && sed -n 's/.*versionName *= *"\(.*\)".*/\1/p' app/build.gradle.kts | head -1)
C=$(sed -n 's/.*versionCode *= *\([0-9]*\).*/\1/p' app/build.gradle.kts | head -1)
N=$(ls app/src/main/assets/samples/*.ly 2>/dev/null | wc -l | tr -d ' ')
T=$(grep -c "@Test" app/src/test/java/com/lnye/ide/CoreTest.kt 2>/dev/null || echo 0)
SRC=app/src/main/java/com/lnye/ide
say "=== 发版前检查 ==="
say "versionName=$G  versionCode=$C  示例=$N  单测=$T"

say "[0] 版本号符合进位规则（两位补丁，每 20 进位：1.3.20 → 1.4.00）"
if echo "$G" | grep -qE '^[0-9]+\.[0-9]+\.[0-9]{2}$'; then
  PATCH=$(echo "$G" | sed -E 's/^[0-9]+\.[0-9]+\.([0-9]{2})$/\1/')
  if [ "$PATCH" -le 20 ]; then ok "版本格式 $G 合法（补丁位 $PATCH ≤ 20）"; else bad "补丁位 $PATCH 超过 20，应进位到下一中版本：$(echo "$G" | awk -F. -v OFS=. '{print $1, $2+1, "00"}')"; fi
else
  bad "版本号 $G 不是 X.Y.ZZ 两位补丁格式（例：1.4.00）"
fi

say "[1] README 与构建配置一致"
grep -q "v$G" README.md && ok "README 标题版本 v$G" || bad "README 标题不是 v$G"
grep -q "versionCode $C" README.md && ok "README versionCode $C" || bad "README 里 versionCode 不是 $C"
grep -q "$N 个 \.ly 示例" README.md && ok "README 示例数 $N" || bad "README 示例数与实际($N)不一致"
grep -q "$N 个示例" README.md && ok "README 概述示例数 $N" || bad "README 概述里的示例数没同步成 $N"
grep -q "$T 个单测" README.md && ok "README 单测数 $T" || bad "README 单测数与实际($T)不一致"

say "[2] 源码里不允许写死版本号/示例数"
HITS=$(grep -rnE "(IDE v[0-9]|版本 [0-9]+\.[0-9]+|[0-9]+ 个官方示例|[0-9]+ 个内置示例)" "$SRC" 2>/dev/null)
if [ -z "$HITS" ]; then ok "无硬编码版本号/示例数"; else bad "发现硬编码文本："; echo "$HITS"; fi

say "[3] 版本号/示例数必须走动态读取"
grep -q "fun appVersion(ctx: Context)" "$SRC/ui/App.kt" && ok "App.kt 有 appVersion()" || bad "缺少 appVersion()"
grep -q "assets.list(\"samples\")" "$SRC/ui/App.kt" && ok "示例数动态统计存在" || bad "示例数未动态统计"

say "[4] 关于页能力清单包含本代关键能力"
for kw in "实时" "图片"; do grep -q "$kw" "$SRC/ui/App.kt" && ok "关于文案含「$kw」" || bad "关于文案缺少「$kw」"; done

say "[5] APK（如果已构建）里的版本号与构建配置一致"
APK=app/build/outputs/apk/release/app-release.apk
if [ -f "$APK" ]; then
  AAPT=/home/user/android-sdk/build-tools/34.0.0/aapt
  if [ -x "$AAPT" ]; then
    INFO=$("$AAPT" dump badging "$APK" 2>/dev/null | head -1)
    echo "$INFO" | grep -q "versionName='$G'" && ok "APK versionName=$G" || bad "APK 里版本不是 $G：$INFO"
    echo "$INFO" | grep -q "versionCode='$C'" && ok "APK versionCode=$C" || bad "APK 里 versionCode 不是 $C"
  else
    say "  (跳过：找不到 aapt)"
  fi
else
  say "  (跳过：尚未构建 release APK)"
fi

say ""
if [ "$fail" = "0" ]; then say "全部检查通过 ✔"; else say "有检查没通过 ✖ 修完再打包"; fi
exit "$fail"