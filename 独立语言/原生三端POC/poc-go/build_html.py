#!/usr/bin/env python3
# 把 Go 编译出的 .wasm + 官方 wasm_exec.js 内联进一个自包含 HTML，
# 生成“双击即可在浏览器运行”的网页端演示（无需服务器 / Node / 网络）。
import base64, os, pathlib, subprocess

# 脚本位于 原生三端POC/poc-go/，POC 根（含 产物/）是上一级
BASE = pathlib.Path(__file__).resolve().parent.parent
WASM = BASE / "产物" / "lnye-core-web.wasm"
OUT  = BASE / "产物" / "网页端演示-玲语言三端POC.html"

def _find_wasm_exec():
    """定位 Go 官方 wasm_exec.js：优先 GOROOT，其次常见安装路径，最后 go env GOROOT。"""
    candidates = []
    if os.environ.get("GOROOT"):
        candidates.append(pathlib.Path(os.environ["GOROOT"]) / "misc" / "wasm" / "wasm_exec.js")
    candidates += [
        pathlib.Path("/usr/local/go/misc/wasm/wasm_exec.js"),
        pathlib.Path("/opt/go/misc/wasm/wasm_exec.js"),
        pathlib.Path.home() / "go" / "misc" / "wasm" / "wasm_exec.js",
    ]
    for p in candidates:
        if p.exists():
            return p
    try:
        goroot = subprocess.check_output(["go", "env", "GOROOT"], text=True).strip()
        p = pathlib.Path(goroot) / "misc" / "wasm" / "wasm_exec.js"
        if p.exists():
            return p
    except Exception:
        pass
    raise FileNotFoundError("未找到 wasm_exec.js，请安装 Go 或设置 GOROOT 环境变量")

EXEC = _find_wasm_exec()

wasm_b64 = base64.b64encode(WASM.read_bytes()).decode("ascii")
exec_js = EXEC.read_text(encoding="utf-8")

html = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<title>玲语言 · 网页端 WASM 演示（三端可行性 POC）</title>
<style>
  :root{ --bg:#0f1220; --card:#181c2f; --fg:#e8ebff; --mut:#9aa3c7; --accent:#5b8cff; --ok:#3ddc84; }
  *{ box-sizing:border-box; }
  body{ margin:0; font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;
        background:var(--bg); color:var(--fg); padding:16px; line-height:1.6; }
  h1{ font-size:18px; margin:4px 0 6px; }
  .sub{ color:var(--mut); font-size:13px; margin-bottom:12px; }
  .badge{ display:inline-block; background:#1d2748; color:var(--accent); border:1px solid #2c3a6b;
          border-radius:999px; padding:2px 10px; font-size:12px; margin-right:6px; }
  .card{ background:var(--card); border:1px solid #262c4a; border-radius:14px; padding:14px 16px; margin-bottom:14px; }
  .row{ display:flex; gap:10px; flex-wrap:wrap; align-items:center; }
  button{ background:var(--accent); color:#fff; border:0; border-radius:10px; padding:10px 18px;
          font-size:15px; font-weight:600; cursor:pointer; }
  button:disabled{ opacity:.5; cursor:wait; }
  #status{ font-size:13px; color:var(--mut); }
  pre#out{ white-space:pre-wrap; word-break:break-word; font-family:ui-monospace,Menlo,Consolas,monospace;
           font-size:12.5px; background:#0b0e1c; border:1px solid #232a4a; border-radius:10px;
           padding:12px; margin:0; max-height:62vh; overflow:auto; color:#d7ddff; }
  .ok{ color:var(--ok); }
  .note{ font-size:12px; color:var(--mut); margin-top:10px; }
</style>
</head>
<body>
  <h1>玲语言 · 网页端演示</h1>
  <div class="sub">
    <span class="badge">WebAssembly 原生核心</span>
    <span class="badge">不依赖 Node</span>
    <span class="badge">非 HTML 手写界面</span>
  </div>

  <div class="card">
    <div class="row">
      <button id="run">重新运行 WASM 核心</button>
      <span id="status">正在加载内联 WASM…</span>
    </div>
    <div class="note">本页面把玲语言原生核心编译成的 <b>.wasm</b> 与运行时全部内联，
      断网、双击 file:// 也能运行；界面由 WASM 核心计算并输出，浏览器原生 WebAssembly 执行。</div>
  </div>

  <div class="card">
    <pre id="out"></pre>
  </div>

<script>
/* ===== 内联 Go 官方 wasm_exec.js（定义 globalThis.Go）===== */
__EXEC_JS__
</script>

<script>
(function(){
  const out = document.getElementById('out');
  const statusEl = document.getElementById('status');
  const btn = document.getElementById('run');

  // 把 WASM 核心的 console.log 输出同时显示到页面
  const origLog = console.log.bind(console);
  function appendLine(a){
    out.textContent += (typeof a === 'string' ? a : String(a)) + '\\n';
    out.scrollTop = out.scrollHeight;
  }
  console.log = function(...args){
    origLog(...args);
    args.forEach(appendLine);
  };

  const WASM_B64 = "__WASM_B64__";
  function b64ToBytes(b64){
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for(let i=0;i<len;i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function run(){
    btn.disabled = true;
    out.textContent = '';
    statusEl.textContent = '正在实例化并运行 WASM…';
    try{
      const go = new Go();
      const bytes = b64ToBytes(WASM_B64);
      const mod = await WebAssembly.compile(bytes);
      const inst = await WebAssembly.instantiate(mod, go.importObject);
      statusEl.innerHTML = '<span class="ok">WASM 运行中…</span>';
      await go.run(inst);
      statusEl.innerHTML = '<span class="ok">✔ 运行完成（浏览器原生 WebAssembly，未使用 Node）</span>';
    }catch(e){
      statusEl.textContent = '运行失败：' + e;
      appendLine('ERROR: ' + (e && e.stack ? e.stack : e));
    }finally{
      btn.disabled = false;
    }
  }
  btn.addEventListener('click', run);
  run();
})();
</script>
</body>
</html>
"""

html = html.replace("__EXEC_JS__", exec_js).replace("__WASM_B64__", wasm_b64)
OUT.write_text(html, encoding="utf-8")
print("生成:", OUT)
print("大小: %.2f MB" % (OUT.stat().st_size / 1024 / 1024))
