@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在编译前端...
node "编译器.js" "示例.lnye" "生成结果.html"
echo 正在编译后端...
node "编译器.js" "服务.lnye" "服务.js"
echo 启动服务中，浏览器马上打开 http://localhost:3000
start "" "http://localhost:3000"
node "服务.js"
pause
