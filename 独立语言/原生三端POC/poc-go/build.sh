#!/usr/bin/env bash
# 玲语言原生核心 POC：同一份 Go 源码交叉编译到 Linux / Windows EXE / 网页 WASM
set -euo pipefail
cd "$(dirname "$0")"
OUT="../产物"
mkdir -p "$OUT"
export CGO_ENABLED=0

echo ">> [1/3] Linux 原生可执行文件..."
go build -trimpath -o "$OUT/lnye-core-linux" .

echo ">> [2/3] Windows EXE（PE32+）..."
GOOS=windows GOARCH=amd64 go build -trimpath -o "$OUT/lnye-core-windows.exe" .

echo ">> [3/3] 网页 WebAssembly..."
GOOS=js GOARCH=wasm go build -trimpath -o "$OUT/lnye-core-web.wasm" .

echo "BUILD_OK"
echo "--- 产物清单 ---"
ls -lh "$OUT"/lnye-core-*
echo "--- 文件类型 ---"
file "$OUT"/lnye-core-linux "$OUT"/lnye-core-windows.exe "$OUT"/lnye-core-web.wasm
