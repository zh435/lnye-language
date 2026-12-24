package com.lnye.ide.ui

import android.content.Context
import android.content.Intent
import android.graphics.Color as AColor
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.CreateNewFolder
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.FileOpen
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.lnye.ide.Workspace
import com.lnye.ide.AndroidHost
import com.lnye.ide.formatDate
import com.lnye.ide.formatSize
import com.lnye.ide.relJoin
import com.lnye.ide.relName
import com.lnye.ide.relParent
import java.io.File
import com.lnye.ide.lang.Interpreter
import com.lnye.ide.lang.LnyeException
import com.lnye.ide.lang.MapV
import com.lnye.ide.lang.NullV
import com.lnye.ide.lang.RunOutcome
import com.lnye.ide.lang.StopSignal
import com.lnye.ide.lang.UiRuntime
import com.lnye.ide.lang.textOf

/* ============================================================ 应用状态 */

/** 读取已安装 APK 的真实版本（versionName, versionCode）：首页抬头、设置页「关于」共用，避免写死版本号 */
fun appVersion(ctx: Context): Pair<String, Long> = try {
    val pi = ctx.packageManager.getPackageInfo(ctx.packageName, 0)
    val code = if (Build.VERSION.SDK_INT >= 28) pi.longVersionCode else @Suppress("DEPRECATION") pi.versionCode.toLong()
    (pi.versionName ?: "未知") to code
} catch (e: Exception) {
    "未知" to 0L
}

class AppState(val ws: Workspace, val activity: ComponentActivity, val ctx: Context) {
    private val prefs = ctx.getSharedPreferences("lnye_prefs", Context.MODE_PRIVATE)
    private val main = Handler(Looper.getMainLooper())

    var paletteKey by mutableStateOf(prefs.getString("theme", "jade") ?: "jade")
    var fontSize by mutableStateOf(prefs.getInt("font", 15))
    var autoSave by mutableStateOf(prefs.getBoolean("autosave", true))
    val palette: Palette get() = paletteOf(paletteKey)

    var screen by mutableStateOf("home")          // home | editor | settings
    var fsTick by mutableStateOf(0)               // 文件列表刷新计数
    var homeDir by mutableStateOf("")             // 「我的程序」当前所在文件夹（工作区相对路径，"" = 根目录）

    // 编辑会话
    var currentFile by mutableStateOf("")
    var code by mutableStateOf("")
    var savedCode by mutableStateOf("")
    var selection by mutableStateOf(TextRange(0))
    val dirty: Boolean get() = code != savedCode

    // 运行 & 输出
    var editorTab by mutableStateOf(0)            // 0 代码 1 界面 2 输出
    var output by mutableStateOf("")
    var running by mutableStateOf(false)
    var outcome by mutableStateOf<RunOutcome?>(null)
    var ui by mutableStateOf<MapV?>(null)
    var uiTick by mutableStateOf(0)               // 实时刷新计数：界面文字被改一次就 +1
    var outSeq by mutableStateOf(0)
    var lastEvent by mutableStateOf("")
    var uiBusy by mutableStateOf(false)

    private var runRt: Interpreter? = null
    private var runThread: Thread? = null
    private var runHost: AndroidHost? = null
    private val pending = StringBuilder()
    private var flushPosted = false

    /* ---------- 撤销 / 重做（最多 50 步） ---------- */
    private val undoStack = ArrayDeque<String>()
    private val redoStack = ArrayDeque<String>()

    /** 文本被改动前留一个快照；换文件时会清空 */
    internal fun pushUndo(before: String) {
        undoStack.addLast(before)
        if (undoStack.size > 50) undoStack.removeFirst()
        redoStack.clear()
    }

    fun undo() {
        if (undoStack.isEmpty()) { toast("没有可撤销的操作"); return }
        redoStack.addLast(code)
        code = undoStack.removeLast()
        selection = TextRange(code.length)
    }

    fun redo() {
        if (redoStack.isEmpty()) { toast("没有可重做的操作"); return }
        undoStack.addLast(code)
        code = redoStack.removeLast()
        selection = TextRange(code.length)
    }

    private fun clearHistory() { undoStack.clear(); redoStack.clear() }

    fun setTheme(key: String) { paletteKey = key; prefs.edit().putString("theme", key).apply() }
    fun setFont(v: Int) { fontSize = v; prefs.edit().putInt("font", v).apply() }
    fun setAutoSavePref(v: Boolean) { autoSave = v; prefs.edit().putBoolean("autosave", v).apply() }

    fun toast(msg: String) { Toast.makeText(ctx, msg, Toast.LENGTH_SHORT).show() }

    /** 跳到指定行并把光标放到行首（用于点错误信息定位） */
    fun jumpToLine(line: Int) {
        if (line <= 0) return
        var off = 0
        var cur = 1
        while (cur < line) {
            val i = code.indexOf('\n', off)
            if (i < 0) break
            off = i + 1
            cur++
        }
        val lineEnd = code.indexOf('\n', off).let { if (it < 0) code.length else it }
        selection = TextRange(off.coerceIn(0, code.length), lineEnd)
        editorTab = 0
        toast("已跳到第 $line 行")
    }

    /* ---------- 文件 ---------- */
    fun openFile(name: String) {
        if (running) stop()
        currentFile = name
        homeDir = relParent(name)          // 返回「我的程序」时停在文件所在的文件夹
        code = ws.read(name)
        savedCode = code
        selection = TextRange(0)
        output = ""; outcome = null; ui = null; lastEvent = ""; editorTab = 0
        clearHistory()
        screen = "editor"
    }

    fun createFile(name0: String, dir: String = "", content: String = "") {
        val raw = name0.trim().ifEmpty { "新程序.ly" }
        val n = ws.create(relJoin(dir, raw), content)
        fsTick++
        openFile(n)
    }

    fun save(): Boolean {
        if (currentFile.isEmpty()) return false
        return try {
            ws.write(currentFile, code); savedCode = code; fsTick++
            true
        } catch (e: Exception) { toast("保存失败：${e.message}"); false }
    }

    fun renameCurrent(newName: String): Boolean {
        val n = ws.rename(currentFile, newName) ?: run { toast("重命名失败（同名文件已存在或名字不合法）"); return false }
        currentFile = n; fsTick++
        return true
    }

    /** 把当前列表里的文件移动到目标文件夹；成功返回新相对路径，失败返回 null */
    fun moveFile(src: String, dir: String): String? {
        val n = ws.move(src, dir) ?: return null
        if (currentFile == src) currentFile = n
        fsTick++
        return n
    }

    fun deleteCurrent() {
        if (currentFile.isEmpty()) return
        val parent = relParent(currentFile)
        ws.delete(currentFile); fsTick++
        homeDir = parent
        screen = "home"; currentFile = ""; code = ""; savedCode = ""
    }

    fun leaveEditor() {
        if (running) stop()
        if (autoSave && dirty) save()
        screen = "home"; editorTab = 0
    }

    /* ---------- 输出缓冲（后台线程 → 主线程批量刷新） ---------- */
    private fun appendOutput(s: String) {
        synchronized(pending) { pending.append(s) }
        if (!flushPosted) {
            flushPosted = true
            main.post { flushOutput() }
        }
    }

    private fun flushOutput() {
        flushPosted = false
        val chunk = synchronized(pending) { val c = pending.toString(); pending.setLength(0); c }
        if (chunk.isEmpty()) return
        var next = output + chunk
        if (next.length > 300_000) next = next.substring(next.length - 300_000)
        output = next
        outSeq++
    }

    /* ---------- 运行 ---------- */
    fun run() {
        if (running) return
        if (currentFile.isNotEmpty() && dirty) save()
        synchronized(pending) { pending.setLength(0) }
        flushPosted = false
        output = ""; outcome = null; ui = null; lastEvent = ""
        running = true; editorTab = 2
        val src = code
        // 上一轮的宿主先收尾：注销手电筒回调、释放播放器，避免累积泄漏
        try { runHost?.release() } catch (_: Throwable) {}
        val host = AndroidHost(ctx, activity, ws.dir)
        runHost = host
        val rt = Interpreter(host)
        rt.onOutput = { s -> appendOutput(s) }
        // 实时：脚本每次 界面.文字/界面.设置 都会把新的界面表推过来，立即重组渲染
        rt.onUiChanged = { m ->
            main.post {
                ui = m
                uiTick++
                if (editorTab != 1) editorTab = 1
            }
        }
        runRt = rt
        val th = Thread(null, {
            val oc = rt.run(src)
            val listSnapshot = rt.uiList.lastOrNull()
            main.post {
                flushOutput()
                outcome = oc
                running = false
                ui = listSnapshot
            }
        }, "lnye-run", 8L * 1024 * 1024)
        runThread = th
        th.start()
    }

    fun stop() {
        val rt = runRt ?: return
        rt.stopFlag = true
        runThread?.interrupt()
        try { runHost?.release() } catch (_: Throwable) {}
    }

    /* ---------- 界面事件：点击盒子 → 调后端函数 ---------- */
    fun fireUiEvent(element: String, event: String = "点击") {
        val rt = runRt ?: return
        val uiV = ui ?: return
        if (running) { toast("程序还在运行，稍等一下"); return }
        if (uiBusy) return
        uiBusy = true
        lastEvent = "触发：$element · $event"
        Thread({
            var ret: Any? = null
            var errMsg: String? = null
            try {
                val rv = UiRuntime.trigger(rt, uiV, element, event)
                if (rv !is NullV) ret = textOf(rv)
            } catch (e: LnyeException) {
                errMsg = e.message
            } catch (e: Throwable) {
                errMsg = e.message ?: e.javaClass.simpleName
            }
            main.post {
                uiBusy = false
                flushOutput()
                if (ret != null) { appendOutput("↩ ${element} 返回：$ret\n"); lastEvent = "$element 返回：$ret" }
                if (errMsg != null) { appendOutput("✖ $errMsg\n"); lastEvent = "出错：$errMsg"; toast(errMsg) }
                if (ret == null && errMsg == null) lastEvent = "已触发：$element · $event"
            }
        }, "lnye-ui-event").start()
    }

    fun shareText(title: String, text: String) {
        try {
            val send = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_SUBJECT, title)
                putExtra(Intent.EXTRA_TEXT, text)
            }
            activity.startActivity(Intent.createChooser(send, "分享自 LNYE Studio"))
        } catch (e: Exception) { toast("分享失败：${e.message}") }
    }
}

/* ============================================================ 根组件 */

@Composable
fun LnyeApp(ws: Workspace, activity: ComponentActivity) {
    val ctx = LocalContext.current
    val state = remember { AppState(ws, activity, ctx) }
    val p = state.palette

    SideEffect {
        try {
            activity.window.statusBarColor = p.bg.toArgb()
            activity.window.navigationBarColor = p.bg.toArgb()
        } catch (_: Exception) {}
    }

    LnyeTheme(p) {
        Box(Modifier.fillMaxSize().background(p.bg)) {
            when (state.screen) {
                "editor" -> EditorScreen(state, p)
                "settings" -> SettingsScreen(state, p)
                else -> HomeScreen(state, p)
            }
        }
    }
}

/* ============================================================ 公共小部件 */

@Composable
fun SealLogo(p: Palette, size: Int = 34) {
    Box(
        modifier = Modifier.size(size.dp).clip(RoundedCornerShape((size * 0.28f).dp)).background(p.accent),
        contentAlignment = Alignment.Center
    ) {
        Text("玲", color = p.accentInk, fontWeight = FontWeight.Black, fontSize = (size * 0.46f).sp)
    }
}

@Composable
fun Pill(text: String, p: Palette, bg: Color = p.surface2, fg: Color = p.sub, onClick: (() -> Unit)? = null) {
    Box(
        modifier = Modifier.clip(RoundedCornerShape(999.dp)).background(bg)
            .then(if (onClick != null) Modifier.clickable { onClick() } else Modifier)
            .padding(horizontal = 10.dp, vertical = 4.dp)
    ) { Text(text, color = fg, fontSize = 12.sp, maxLines = 1) }
}

@Composable
fun TopBarShell(p: Palette, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().background(p.bg)) {
        Spacer(Modifier.statusBarsPadding())
        content()
        Box(Modifier.fillMaxWidth().height(1.dp).background(p.border))
    }
}

/* ============================================================ 主页：文件 */

/** 长按拖动中的文件；current 为根布局坐标（与各卡片 boundsInRoot 同一坐标系） */
private data class DragFile(val file: String, val current: Offset)

@Composable
fun HomeScreen(state: AppState, p: Palette) {
    val ctx = LocalContext.current
    val curDir = state.homeDir
    val dirs = remember(state.fsTick, curDir) { state.ws.listDirs(curDir) }
    val files = remember(state.fsTick, curDir) { state.ws.listIn(curDir) }
    var query by remember { mutableStateOf("") }
    val results = remember(state.fsTick, query) { if (query.isBlank()) emptyList() else state.ws.search(query) }
    var showNew by remember { mutableStateOf(false) }
    var showNewFolder by remember { mutableStateOf(false) }
    var fabMenu by remember { mutableStateOf(false) }
    var renameTarget by remember { mutableStateOf<String?>(null) }
    var renameDirTarget by remember { mutableStateOf<String?>(null) }
    var deleteTarget by remember { mutableStateOf<String?>(null) }
    var deleteDirTarget by remember { mutableStateOf<String?>(null) }
    var exportName by remember { mutableStateOf("") }
    var exportText by remember { mutableStateOf("") }

    // 长按拖动：文件 → 文件夹（根布局坐标命中测试）
    var drag by remember { mutableStateOf<DragFile?>(null) }
    val fileBounds = remember { mutableStateMapOf<String, Rect>() }
    val folderBounds = remember { mutableStateMapOf<String, Rect>() }
    val hoverDir: String? = drag?.let { d -> folderBounds.entries.firstOrNull { it.value.contains(d.current) }?.key }

    // 在子文件夹里按系统返回键 = 回到上一级，而不是退出应用
    BackHandler(enabled = curDir.isNotEmpty()) { state.homeDir = relParent(curDir) }

    val importLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            try {
                val text = ctx.contentResolver.openInputStream(uri)?.use { String(it.readBytes(), Charsets.UTF_8) } ?: ""
                val base = relJoin(state.homeDir, "导入-${System.currentTimeMillis() / 1000 % 100000}.ly")
                val name = state.ws.uniqueName(base)
                state.ws.write(name, text); state.fsTick++
                state.toast("已导入：${relName(name)}")
            } catch (e: Exception) { state.toast("导入失败：${e.message}") }
        }
    }
    val exportLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/plain")) { uri ->
        if (uri != null) {
            try {
                ctx.contentResolver.openOutputStream(uri)?.use { it.write(exportText.toByteArray(Charsets.UTF_8)) }
                state.toast("已导出：$exportName")
            } catch (e: Exception) { state.toast("导出失败：${e.message}") }
        }
    }

    val homeVer = remember { appVersion(ctx) }
    Column(Modifier.fillMaxSize().background(p.bg)) {
        TopBarShell(p) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                SealLogo(p, 38)
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text("LNYE Studio", color = p.text, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                    Text("玲语言 · 安卓原生 IDE v${homeVer.first}", color = p.sub, fontSize = 11.sp)
                }
                IconButton(onClick = { importLauncher.launch(arrayOf("*/*")) }) {
                    Icon(Icons.Default.FileOpen, contentDescription = "导入文件", tint = p.sub)
                }
                IconButton(onClick = { state.screen = "settings" }) {
                    Icon(Icons.Default.Settings, contentDescription = "设置", tint = p.sub)
                }
            }
        }

        LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp, 12.dp, 16.dp, 96.dp)) {
            item {
                // 搜索框
                Box(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(p.surface).border(1.dp, p.border, RoundedCornerShape(14.dp))
                ) {
                    OutlinedTextField(
                        value = query, onValueChange = { query = it },
                        placeholder = { Text(if (curDir.isEmpty()) "搜索文件…" else "搜索全部文件夹…", color = p.sub) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                Spacer(Modifier.height(12.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("我的程序", color = p.text, fontWeight = FontWeight.Bold, fontSize = 15.sp, modifier = Modifier.weight(1f))
                    if (query.isNotBlank()) {
                        Pill("${results.size} 个结果", p)
                    } else {
                        Pill("${files.size} 个文件", p)
                        if (dirs.isNotEmpty()) { Spacer(Modifier.width(8.dp)); Pill("${dirs.size} 个文件夹", p) }
                    }
                }
                if (curDir.isNotEmpty()) {
                    Spacer(Modifier.height(8.dp))
                    // 面包屑：上一级 ← 我的程序 / 文件夹 / 子文件夹（每段可点）
                    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), verticalAlignment = Alignment.CenterVertically) {
                        Pill("← 上一级", p, bg = p.surface2, fg = p.accent) { state.homeDir = relParent(curDir) }
                        Spacer(Modifier.width(6.dp))
                        Pill("我的程序", p, bg = p.surface2, fg = p.text) { state.homeDir = "" }
                        var acc = ""
                        val segs = curDir.split("/")
                        for ((i, seg) in segs.withIndex()) {
                            acc = relJoin(acc, seg)
                            val target = acc
                            val last = i == segs.lastIndex
                            Text(" › ", color = p.sub, fontSize = 12.sp)
                            Pill(seg, p, bg = if (last) p.accent.copy(alpha = 0.16f) else p.surface2, fg = if (last) p.accent else p.text) { state.homeDir = target }
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
            }
            val q = query.trim()
            if (q.isBlank()) {
                if (dirs.isEmpty() && files.isEmpty()) {
                    item {
                        Column(Modifier.fillMaxWidth().padding(vertical = 40.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(if (curDir.isEmpty()) "没有找到文件" else "这个文件夹是空的", color = p.sub, fontSize = 14.sp)
                            Spacer(Modifier.height(6.dp))
                            Text("点右下角 + 新建程序或文件夹" + if (curDir.isEmpty()) "，或从右上角导入 .ly 文件" else "", color = p.sub, fontSize = 12.sp)
                        }
                    }
                }
                items(dirs, key = { "dir:" + state.ws.relPath(it) }) { d ->
                    val rel = state.ws.relPath(d)
                    val cnt = remember(rel, state.fsTick) { state.ws.countFiles(rel) }
                    FolderCard(d.name, cnt, p,
                        dropTarget = drag != null,
                        hover = hoverDir == rel,
                        onRegister = { folderBounds[rel] = it },
                        onOpen = { state.homeDir = rel },
                        onRename = { renameDirTarget = rel },
                        onDelete = { deleteDirTarget = rel })
                    Spacer(Modifier.height(10.dp))
                }
                items(files, key = { "file:" + state.ws.relPath(it) + ":" + it.lastModified() }) { f ->
                    val rel = state.ws.relPath(f)
                    FileCard(rel, f.name, f.length(), f.lastModified(), p,
                        dragging = drag?.file == rel,
                        onRegister = { fileBounds[rel] = it },
                        onLongPress = handler@{ localOff ->
                            val rect = fileBounds[rel] ?: return@handler
                            drag = DragFile(rel, rect.topLeft + localOff)
                        },
                        onDrag = { delta -> drag?.let { d -> drag = d.copy(current = d.current + delta) } },
                        onDragEnd = handler@{
                            val d = drag ?: return@handler
                            // 直接按松手时的坐标命中文件夹，避免读到上一帧未刷新的悬停状态
                            val target = folderBounds.entries.firstOrNull { it.value.contains(d.current) }?.key
                            if (target != null && target != relParent(d.file)) {
                                val n = state.moveFile(d.file, target)
                                if (n != null) state.toast("已移动到：${relName(target)}/${relName(n)}")
                                else state.toast("移动失败：同名文件已存在或目标目录不可用")
                            }
                            drag = null
                        },
                        onDragCancel = { drag = null },
                        onOpen = { state.openFile(rel) },
                        onRename = { renameTarget = rel },
                        onExport = { exportName = f.name; exportText = state.ws.read(rel); exportLauncher.launch(f.name) },
                        onDelete = { deleteTarget = rel })
                    Spacer(Modifier.height(10.dp))
                }
            } else {
                if (results.isEmpty()) {
                    item {
                        Column(Modifier.fillMaxWidth().padding(vertical = 40.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("没有找到匹配「$q」的文件", color = p.sub, fontSize = 14.sp)
                            Spacer(Modifier.height(6.dp))
                            Text("搜索范围是全部文件夹（含子目录）", color = p.sub, fontSize = 12.sp)
                        }
                    }
                }
                items(results, key = { "hit:$it" }) { rel ->
                    val f = File(state.ws.dir, rel)
                    FileCard(rel, rel, f.length(), f.lastModified(), p,
                        dragEnabled = false,
                        onOpen = { state.openFile(rel) },
                        onRename = { renameTarget = rel },
                        onExport = { val base = relName(rel); exportName = base; exportText = state.ws.read(rel); exportLauncher.launch(base) },
                        onDelete = { deleteTarget = rel })
                    Spacer(Modifier.height(10.dp))
                }
            }
            item {
                Spacer(Modifier.height(4.dp))
                Text("点文件夹进入子目录；长按文件拖到文件夹即可移动；点右侧 ⋮ 可以 重命名 / 导出 / 删除；文件保存在应用私有目录，卸载前记得导出。", color = p.sub, fontSize = 11.sp)
            }
        }
    }

    // 右下角 +：新建程序 / 新建文件夹（建在当前所在文件夹里）
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.BottomEnd) {
        Box(Modifier.navigationBarsPadding().padding(20.dp)) {
            Box(
                modifier = Modifier.size(58.dp).clip(RoundedCornerShape(18.dp)).background(p.accent)
                    .clickable { fabMenu = true },
                contentAlignment = Alignment.Center
            ) { Icon(Icons.Default.Add, contentDescription = "新建", tint = p.accentInk) }
            DropdownMenu(expanded = fabMenu, onDismissRequest = { fabMenu = false }, modifier = Modifier.background(p.surface2)) {
                DropdownMenuItem(text = { Text("新建程序", color = p.text) }, leadingIcon = { Icon(Icons.Default.Add, null, tint = p.sub) },
                    onClick = { fabMenu = false; showNew = true })
                DropdownMenuItem(text = { Text("新建文件夹", color = p.text) }, leadingIcon = { Icon(Icons.Default.CreateNewFolder, null, tint = p.sub) },
                    onClick = { fabMenu = false; showNewFolder = true })
            }
        }
    }

    // 长按拖动中：跟随手指的浮动文件卡片（不拦截底层点击）
    drag?.let { d ->
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopStart) {
            Box(
                Modifier
                    .offset { IntOffset((d.current.x - 60.dp.toPx()).toInt(), (d.current.y - 22.dp.toPx()).toInt()) }
                    .width(120.dp).height(44.dp)
                    .clip(RoundedCornerShape(12.dp)).background(p.surface).border(1.dp, p.accent, RoundedCornerShape(12.dp))
                    .padding(horizontal = 10.dp),
                contentAlignment = Alignment.Center
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("LY", color = p.accent, fontWeight = FontWeight.Black, fontSize = 12.sp, fontFamily = FontFamily.Monospace)
                    Spacer(Modifier.width(8.dp))
                    Text(relName(d.file), color = p.text, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }

    if (showNew) {
        NameDialog(title = if (curDir.isEmpty()) "新建程序" else "新建程序 · ${relName(curDir)}", initial = "新程序.ly", hint = "文件名（自动补 .ly）", p = p,
            onDismiss = { showNew = false },
            onConfirm = { n -> showNew = false; state.createFile(n, curDir) })
    }
    if (showNewFolder) {
        NameDialog(title = if (curDir.isEmpty()) "新建文件夹" else "新建文件夹 · ${relName(curDir)}", initial = "新文件夹", hint = "文件夹名", p = p,
            onDismiss = { showNewFolder = false },
            onConfirm = { n ->
                showNewFolder = false
                val r = state.ws.createFolder(curDir, n)
                if (r == null) state.toast("创建失败（同名文件夹已存在或名字不合法）") else { state.fsTick++; state.toast("已创建文件夹：${relName(r)}") }
            })
    }
    renameTarget?.let { old ->
        NameDialog(title = "重命名", initial = relName(old), hint = "新文件名", p = p,
            onDismiss = { renameTarget = null },
            onConfirm = { n ->
                val r = state.ws.rename(old, n)
                renameTarget = null
                if (r == null) state.toast("重命名失败（同名文件已存在或名字不合法）") else { state.fsTick++; state.toast("已改名为：${relName(r)}") }
            })
    }
    renameDirTarget?.let { old ->
        NameDialog(title = "重命名文件夹", initial = relName(old), hint = "新文件夹名", p = p,
            onDismiss = { renameDirTarget = null },
            onConfirm = { n ->
                val r = state.ws.renameFolder(old, n)
                renameDirTarget = null
                if (r == null) state.toast("重命名失败（同名文件夹已存在或名字不合法）") else { state.fsTick++; state.toast("已改名为：${relName(r)}") }
            })
    }
    deleteTarget?.let { name ->
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            containerColor = p.surface,
            title = { Text("删除文件", color = p.text) },
            text = { Text("确定删除「${relName(name)}」吗？删除后无法恢复（内置示例可在设置里恢复）。", color = p.sub) },
            confirmButton = { TextButton(onClick = { state.ws.delete(name); state.fsTick++; deleteTarget = null; state.toast("已删除") }) { Text("删除", color = p.error) } },
            dismissButton = { TextButton(onClick = { deleteTarget = null }) { Text("取消", color = p.sub) } }
        )
    }
    deleteDirTarget?.let { rel ->
        val cnt = remember(rel, state.fsTick) { state.ws.countFiles(rel) }
        AlertDialog(
            onDismissRequest = { deleteDirTarget = null },
            containerColor = p.surface,
            title = { Text("删除文件夹", color = p.text) },
            text = {
                Text(
                    if (cnt > 0) "确定删除文件夹「${relName(rel)}」吗？里面的 $cnt 个文件（含子文件夹）会一并删除，无法恢复。"
                    else "确定删除空文件夹「${relName(rel)}」吗？",
                    color = p.sub
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    val removed = state.ws.deleteFolder(rel)
                    deleteDirTarget = null
                    if (removed < 0) state.toast("删除失败") else { state.fsTick++; state.toast(if (removed > 0) "已删除文件夹（含 $removed 个文件）" else "已删除空文件夹") }
                }) { Text("删除", color = p.error) }
            },
            dismissButton = { TextButton(onClick = { deleteDirTarget = null }) { Text("取消", color = p.sub) } }
        )
    }
}

@Composable
fun FolderCard(name: String, itemCount: Int, p: Palette,
               dropTarget: Boolean = false, hover: Boolean = false,
               onRegister: (Rect) -> Unit = {},
               onOpen: () -> Unit, onRename: () -> Unit, onDelete: () -> Unit) {
    var menu by remember { mutableStateOf(false) }
    Box(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp))
            .background(if (hover) p.surface2 else p.surface)
            .border(if (hover) 2.dp else 1.dp, if (hover) p.accent else p.border, RoundedCornerShape(16.dp))
            .clickable { onOpen() }
            .onGloballyPositioned { onRegister(it.boundsInRoot()) }
    ) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(42.dp).clip(RoundedCornerShape(12.dp)).background(p.surface2).border(1.dp, p.border, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) {
                Icon(Icons.Default.Folder, contentDescription = "文件夹", tint = p.accent, modifier = Modifier.size(24.dp))
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(name, color = p.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Spacer(Modifier.height(3.dp))
                Text(if (itemCount > 0) "文件夹 · $itemCount 个文件" else "文件夹 · 空", color = p.sub, fontSize = 11.sp)
            }
            Box {
                IconButton(onClick = { menu = true }) { Icon(Icons.Default.MoreVert, contentDescription = "更多", tint = p.sub) }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, modifier = Modifier.background(p.surface2)) {
                    DropdownMenuItem(text = { Text("重命名", color = p.text) }, leadingIcon = { Icon(Icons.Default.Edit, null, tint = p.sub) },
                        onClick = { menu = false; onRename() })
                    DropdownMenuItem(text = { Text("删除", color = p.error) }, leadingIcon = { Icon(Icons.Default.Delete, null, tint = p.error) },
                        onClick = { menu = false; onDelete() })
                }
            }
        }
    }
}

@Composable
fun FileCard(rel: String, name: String, size: Long, modified: Long, p: Palette,
             dragging: Boolean = false,
             dragEnabled: Boolean = true,
             onRegister: (Rect) -> Unit = {},
             onLongPress: (Offset) -> Unit = {},
             onDrag: (Offset) -> Unit = {},
             onDragEnd: () -> Unit = {},
             onDragCancel: () -> Unit = {},
             onOpen: () -> Unit, onRename: () -> Unit, onExport: () -> Unit, onDelete: () -> Unit) {
    var menu by remember { mutableStateOf(false) }
    val isSample = name in setOf("你好.ly", "九九乘法表.ly", "排序算法.ly", "内存演示.ly", "文件读写.ly", "系统命令.ly", "网络请求.ly", "界面演示.ly", "系统能力演示.ly", "拍照.ly")
    Box(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp))
            .graphicsLayer(alpha = if (dragging) 0.35f else 1f)
            .background(p.surface).border(1.dp, p.border, RoundedCornerShape(16.dp))
            .clickable { onOpen() }
            .onGloballyPositioned { onRegister(it.boundsInRoot()) }
            .pointerInput(rel, dragEnabled) {
                if (dragEnabled) {
                    detectDragGesturesAfterLongPress(
                        onDragStart = onLongPress,
                        onDragEnd = onDragEnd,
                        onDragCancel = onDragCancel,
                        onDrag = { change, delta -> change.consume(); onDrag(delta) }
                    )
                }
            }
    ) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(42.dp).clip(RoundedCornerShape(12.dp)).background(p.surface2).border(1.dp, p.border, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) {
                Text("LY", color = p.accent, fontWeight = FontWeight.Black, fontSize = 13.sp, fontFamily = FontFamily.Monospace)
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(name, color = p.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                    if (isSample) { Spacer(Modifier.width(6.dp)); Pill("示例", p, bg = p.accent.copy(alpha = 0.16f), fg = p.accent) }
                }
                Spacer(Modifier.height(3.dp))
                Text("${formatSize(size)} · ${formatDate(modified)}", color = p.sub, fontSize = 11.sp)
            }
            Box {
                IconButton(onClick = { menu = true }) { Icon(Icons.Default.MoreVert, contentDescription = "更多", tint = p.sub) }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, modifier = Modifier.background(p.surface2)) {
                    DropdownMenuItem(text = { Text("重命名", color = p.text) }, leadingIcon = { Icon(Icons.Default.Edit, null, tint = p.sub) },
                        onClick = { menu = false; onRename() })
                    DropdownMenuItem(text = { Text("导出到文件", color = p.text) }, leadingIcon = { Icon(Icons.Default.Share, null, tint = p.sub) },
                        onClick = { menu = false; onExport() })
                    DropdownMenuItem(text = { Text("删除", color = p.error) }, leadingIcon = { Icon(Icons.Default.Delete, null, tint = p.error) },
                        onClick = { menu = false; onDelete() })
                }
            }
        }
    }
}

@Composable
fun NameDialog(title: String, initial: String, hint: String, p: Palette, onDismiss: () -> Unit, onConfirm: (String) -> Unit) {
    var value by remember { mutableStateOf(initial) }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = p.surface,
        title = { Text(title, color = p.text) },
        text = {
            OutlinedTextField(value = value, onValueChange = { value = it }, singleLine = true,
                label = { Text(hint, color = p.sub) }, modifier = Modifier.fillMaxWidth())
        },
        confirmButton = { TextButton(onClick = { if (value.isNotBlank()) onConfirm(value) }) { Text("确定", color = p.accent) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("取消", color = p.sub) } }
    )
}

/* ============================================================ 设置 */

@Composable
fun SettingsScreen(state: AppState, p: Palette) {
    // 版本号从已安装的 APK 里真实读取，不再写死字符串
    val (verName, verCode) = remember { appVersion(state.ctx) }
    val sampleCount = remember { try { state.ctx.assets.list("samples")?.size ?: 0 } catch (e: Exception) { 0 } }
    BackHandler { state.screen = "home" }
    Column(Modifier.fillMaxSize().background(p.bg)) {
        TopBarShell(p) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { state.screen = "home" }) { Icon(Icons.Default.ArrowBack, "返回", tint = p.text) }
                Text("设置", color = p.text, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            }
        }
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
            Text("主题", color = p.sub, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(8.dp))
            for (pal in AllPalettes) {
                val sel = state.paletteKey == pal.key
                Row(
                    Modifier.fillMaxWidth().padding(bottom = 8.dp).clip(RoundedCornerShape(14.dp)).background(pal.surface)
                        .border(if (sel) 2.dp else 1.dp, if (sel) p.accent else p.border, RoundedCornerShape(14.dp))
                        .clickable { state.setTheme(pal.key) }.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    // 色板预览
                    Row {
                        Box(Modifier.size(20.dp).clip(RoundedCornerShape(6.dp)).background(pal.bg).border(1.dp, pal.border, RoundedCornerShape(6.dp)))
                        Spacer(Modifier.width(3.dp))
                        Box(Modifier.size(20.dp).clip(RoundedCornerShape(6.dp)).background(pal.accent))
                        Spacer(Modifier.width(3.dp))
                        Box(Modifier.size(20.dp).clip(RoundedCornerShape(6.dp)).background(pal.keyword))
                        Spacer(Modifier.width(3.dp))
                        Box(Modifier.size(20.dp).clip(RoundedCornerShape(6.dp)).background(pal.string))
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(pal.label, color = pal.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        Text(pal.desc, color = pal.sub, fontSize = 11.sp)
                    }
                    if (sel) Pill("使用中", p, bg = p.accent.copy(alpha = 0.16f), fg = p.accent)
                }
            }

            Spacer(Modifier.height(14.dp))
            Text("编辑器", color = p.sub, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(8.dp))
            Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(p.surface).border(1.dp, p.border, RoundedCornerShape(14.dp)).padding(14.dp)) {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("代码字号", color = p.text, modifier = Modifier.weight(1f))
                        Text("${state.fontSize} sp", color = p.accent, fontFamily = FontFamily.Monospace)
                    }
                    Slider(value = state.fontSize.toFloat(), onValueChange = { state.setFont(it.toInt()) }, valueRange = 11f..22f, steps = 10)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("离开编辑器时自动保存", color = p.text)
                            Text("切回主页 / 切后台时把改动写回文件", color = p.sub, fontSize = 11.sp)
                        }
                        Switch(checked = state.autoSave, onCheckedChange = { state.setAutoSavePref(it) })
                    }
                }
            }

            Spacer(Modifier.height(14.dp))
            Text("内置示例", color = p.sub, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(8.dp))
            Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(p.surface).border(1.dp, p.border, RoundedCornerShape(14.dp)).padding(14.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("恢复全部示例", color = p.text)
                        Text("把 $sampleCount 个官方示例重新拷回工作目录（同名文件会被官方版覆盖）", color = p.sub, fontSize = 11.sp)
                    }
                    TextButton(onClick = { val n = state.ws.restoreSamples(); state.fsTick++; state.toast("已恢复 $n 个示例") }) { Text("恢复", color = p.accent) }
                }
            }

            Spacer(Modifier.height(14.dp))
            Text("关于", color = p.sub, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(8.dp))
            Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(p.surface).border(1.dp, p.border, RoundedCornerShape(14.dp)).padding(14.dp)) {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) { SealLogo(p, 30); Spacer(Modifier.width(10.dp)); Text("LNYE Studio · 安卓原生 IDE", color = p.text, fontWeight = FontWeight.Bold) }
                    Spacer(Modifier.height(8.dp))
                    Text("版本 $verName（$verCode） · release 签名", color = p.sub, fontSize = 12.sp)
                    Text("内核：Kotlin 原生解释器（词法 → 语法 → 静态检查 → 树遍历求值）", color = p.sub, fontSize = 12.sp)
                    Text("界面：Jetpack Compose 原生渲染 #lnye{ <页面>…</页面> }，标签/属性固定词表、双引号取值；点击/滑动按 标识 回调玲语言函数", color = p.sub, fontSize = 12.sp)
                    Text("标准库：数学·文本·数组·文件·字节集·内存·系统·网络·界面 + 时间·JSON·正则·编码·随机·哈希", color = p.sub, fontSize = 12.sp)
                    Text("编辑器：撤销/重做 · 查找替换 · 错误一键跳行 · 语法高亮（注释斜体·#lnye 块内分行着色） · 分类联想（块内属性/取值/事件函数） · 自动配对与选区包裹 · Snippet · 三主题", color = p.sub, fontSize = 12.sp)
                    Text("我的程序：只列 .ly 程序；文件夹与子目录管理（新建 / 进入 / 面包屑返回 / 重命名 / 递归删除 / 全文件夹搜索 / 长按拖动到文件夹）；插入的图片随项目存放在程序所在文件夹", color = p.sub, fontSize = 12.sp)
                    Text("系统桥：拍照 / 手电筒 / 音量·铃声 / 亮度 / 电池 / 常亮 / 通知 / 定位 / 传感器 / 音频 / 剪贴板 / 分享 / 震动 / 提示 / 设备·网络 / 链接·拨号·短信·外部 App / 保存到下载", color = p.sub, fontSize = 12.sp)
                    Spacer(Modifier.height(8.dp))
                    Text("工作目录：${state.ws.dir.absolutePath}", color = p.sub, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
                }
            }
            Spacer(Modifier.height(30.dp))
        }
    }
}