package com.lnye.ide.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Redo
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.Undo
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private const val CURSOR = "§"

val UiTemplate = "#lnye （\n  “盒子1\n  宽=300px;\n  高=600px;\n  圆角=15px;\n  位置=相对;\n  背景色=#102824;\n    “盒子2\n    宽=80px;\n    高=80px;\n    圆角=12px;\n    位置=绝对;\n    左=30px;\n    上=30px;\n    背景色=#1FD6A6;\n    文字=点我\n    字号=14px;\n    对齐=中间;\n    ”\n  ”\n  “后端\n  点击“盒子2”时调用=$CURSOR\n  ”\n)\n"

class Snip(val label: String, val template: String)

val SNIPPETS = listOf(
    Snip("⇥ 缩进", "    "),
    Snip("输出()", "输出($CURSOR)"),
    Snip("定义", "定义 $CURSOR = "),
    Snip("如果", "如果 $CURSOR 那么\n    \n结束"),
    Snip("否则如果", "否则如果 $CURSOR 那么\n    \n结束"),
    Snip("当循环", "当 $CURSOR 循环\n    \n结束"),
    Snip("循环", "循环 i 从 1 到 $CURSOR\n    \n结束"),
    Snip("遍历", "遍历 项 在 $CURSOR 中\n    \n结束"),
    Snip("函数", "函数 $CURSOR()\n    \n结束"),
    Snip("尝试", "尝试\n    $CURSOR\n捕获 错误\n    \n结束"),
    Snip("“文本”", "“$CURSOR”"),
    Snip("# 注释", "# $CURSOR"),
    Snip("( )", "($CURSOR)"),
    Snip("[ ]", "[$CURSOR]"),
    Snip("{ }", "{$CURSOR}"),
    Snip("#lnye 界面", UiTemplate),
)

fun AppState.insertSnippet(template: String) {
    pushUndo(code)
    val s = minOf(selection.start, selection.end).coerceIn(0, code.length)
    val e = maxOf(selection.start, selection.end).coerceIn(0, code.length)
    val marker = template.indexOf(CURSOR)
    val ins = template.replace(CURSOR, "")
    val pos = s + (if (marker >= 0) marker else ins.length)
    val next = code.substring(0, s) + ins + code.substring(e)
    code = next
    selection = TextRange(pos.coerceIn(0, next.length))
}

@Composable
fun EditorScreen(state: AppState, p: Palette) {
    val ctx = LocalContext.current
    var menu by remember { mutableStateOf(false) }
    var renameOpen by remember { mutableStateOf(false) }
    var deleteOpen by remember { mutableStateOf(false) }
    var findOpen by remember { mutableStateOf(false) }

    val exportLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/plain")) { uri ->
        if (uri != null) {
            try {
                ctx.contentResolver.openOutputStream(uri)?.use { it.write(state.code.toByteArray(Charsets.UTF_8)) }
                state.toast("已导出：${state.currentFile}")
            } catch (e: Exception) { state.toast("导出失败：${e.message}") }
        }
    }

    BackHandler { state.leaveEditor() }

    Column(Modifier.fillMaxSize().background(p.bg).imePadding()) {
        TopBarShell(p) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 2.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { state.leaveEditor() }) { Icon(Icons.Default.ArrowBack, "返回", tint = p.text) }
                Column(Modifier.weight(1f).padding(start = 2.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(state.currentFile.ifEmpty { "未命名.ly" }, color = p.text, fontWeight = FontWeight.Bold, fontSize = 15.sp,
                            maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                        if (state.dirty) {
                            Spacer(Modifier.width(6.dp))
                            Box(Modifier.size(7.dp).clip(CircleShape).background(p.accent))
                        }
                    }
                    val lines = remember(state.code) { state.code.count { it == '\n' } + 1 }
                    Text("${state.code.length} 字 · $lines 行" + if (state.dirty) " · 未保存" else " · 已保存", color = p.sub, fontSize = 10.sp)
                }
                IconButton(onClick = { state.undo() }) { Icon(Icons.Default.Undo, "撤销", tint = p.sub) }
                IconButton(onClick = { state.redo() }) { Icon(Icons.Default.Redo, "重做", tint = p.sub) }
                IconButton(onClick = { if (state.save()) state.toast("已保存") else state.toast("保存失败") }) {
                    Icon(Icons.Default.Save, "保存", tint = if (state.dirty) p.accent else p.sub)
                }
                // 运行 / 停止
                Box(
                    Modifier.padding(end = 4.dp).size(40.dp).clip(RoundedCornerShape(12.dp))
                        .background(if (state.running) p.error else p.accent)
                        .clickable { if (state.running) state.stop() else state.run() },
                    contentAlignment = Alignment.Center
                ) { Icon(if (state.running) Icons.Default.Stop else Icons.Default.PlayArrow, if (state.running) "停止" else "运行", tint = if (state.running) Color.White else p.accentInk) }
                Box {
                    IconButton(onClick = { menu = true }) { Icon(Icons.Default.MoreVert, "更多", tint = p.sub) }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, modifier = Modifier.background(p.surface2)) {
                        DropdownMenuItem(text = { Text("重命名", color = p.text) }, leadingIcon = { Icon(Icons.Default.Edit, null, tint = p.sub) },
                            onClick = { menu = false; renameOpen = true })
                        DropdownMenuItem(text = { Text("查找替换", color = p.text) }, leadingIcon = { Icon(Icons.Default.Search, null, tint = p.sub) },
                            onClick = { menu = false; findOpen = true })
                        DropdownMenuItem(text = { Text("导出到文件", color = p.text) }, leadingIcon = { Icon(Icons.Default.Share, null, tint = p.sub) },
                            onClick = { menu = false; exportLauncher.launch(state.currentFile) })
                        DropdownMenuItem(text = { Text("分享源码", color = p.text) }, leadingIcon = { Icon(Icons.Default.Share, null, tint = p.sub) },
                            onClick = { menu = false; state.shareText(state.currentFile, state.code) })
                        DropdownMenuItem(text = { Text("删除文件", color = p.error) }, leadingIcon = { Icon(Icons.Default.Delete, null, tint = p.error) },
                            onClick = { menu = false; deleteOpen = true })
                    }
                }
            }
        }

        TabSwitcher(state, p)

        Box(Modifier.weight(1f).fillMaxWidth()) {
            when (state.editorTab) {
                0 -> CodeTab(state, p)
                1 -> UiTab(state, p)
                else -> OutputTab(state, p)
            }
        }
    }

    if (renameOpen) {
        NameDialog(title = "重命名", initial = state.currentFile, hint = "新文件名", p = p,
            onDismiss = { renameOpen = false },
            onConfirm = { n -> renameOpen = false; if (state.renameCurrent(n)) state.toast("已改名为：${state.currentFile}") })
    }
    if (findOpen) {
        FindReplaceDialog(state, p, onDismiss = { findOpen = false })
    }
    if (deleteOpen) {
        AlertDialog(
            onDismissRequest = { deleteOpen = false },
            containerColor = p.surface,
            title = { Text("删除文件", color = p.text) },
            text = { Text("确定删除「${state.currentFile}」吗？删除后无法恢复。", color = p.sub) },
            confirmButton = { TextButton(onClick = { deleteOpen = false; state.deleteCurrent(); state.toast("已删除") }) { Text("删除", color = p.error) } },
            dismissButton = { TextButton(onClick = { deleteOpen = false }) { Text("取消", color = p.sub) } }
        )
    }
}

@Composable
private fun TabSwitcher(state: AppState, p: Palette) {
    val tabs = listOf("代码", "界面", "输出")
    Row(Modifier.fillMaxWidth().background(p.bg).padding(horizontal = 12.dp, vertical = 8.dp)) {
        for (i in tabs.indices) {
            val sel = state.editorTab == i
            Row(
                Modifier.weight(1f).padding(horizontal = 3.dp).height(34.dp).clip(RoundedCornerShape(10.dp))
                    .background(if (sel) p.accent else p.surface)
                    .border(1.dp, if (sel) p.accent else p.border, RoundedCornerShape(10.dp))
                    .clickable { state.editorTab = i },
                horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically
            ) {
                Text(tabs[i], color = if (sel) p.accentInk else p.sub, fontSize = 13.sp, fontWeight = if (sel) FontWeight.Bold else FontWeight.Normal)
                if (i == 1 && state.ui != null) {
                    Spacer(Modifier.width(5.dp)); Box(Modifier.size(6.dp).clip(CircleShape).background(if (sel) p.accentInk else p.accent))
                }
                if (i == 2 && state.running) {
                    Spacer(Modifier.width(5.dp)); Box(Modifier.size(6.dp).clip(CircleShape).background(if (sel) p.accentInk else p.warn))
                }
            }
        }
    }
}

/* ============================================================ 代码页签 */

@Composable
private fun CodeTab(state: AppState, p: Palette) {
    Column(Modifier.fillMaxSize().background(p.codeBg)) {
        CodeEditor(state, p, Modifier.weight(1f).fillMaxWidth())
        SnippetBar(state, p)
    }
}

@Composable
private fun CodeEditor(state: AppState, p: Palette, modifier: Modifier) {
    val scroll = rememberScrollState()
    val density = LocalDensity.current.density
    var viewportH by remember { mutableStateOf(0) }
    val fs = state.fontSize.sp
    val lineH = (state.fontSize * 1.55f).sp
    val lines = remember(state.code) { state.code.count { it == '\n' } + 1 }
    val highlighted = remember(state.code, p.key) { Highlighter.highlight(state.code, p) }
    val vt = remember(highlighted) { VisualTransformation { TransformedText(highlighted, OffsetMapping.Identity) } }
    val numbers = remember(lines) { (1..lines).joinToString("\n") }

    // 光标跟随：把当前行滚进可视区
    LaunchedEffect(state.selection.start, state.code.length, viewportH) {
        if (viewportH <= 0) return@LaunchedEffect
        val pos = state.selection.start.coerceIn(0, state.code.length)
        val line = state.code.take(pos).count { it == '\n' }
        val y = (line * state.fontSize * 1.55f * density).toInt()
        if (y < scroll.value + 10) scroll.animateScrollTo(y.coerceAtLeast(0))
        else if (y + 30 > scroll.value + viewportH - 110 * density) scroll.animateScrollTo((y - viewportH + (150 * density).toInt()).coerceIn(0, scroll.maxValue))
    }

    Row(modifier.verticalScroll(scroll).onSizeChanged { viewportH = it.height }) {
        Text(
            text = numbers,
            color = p.gutter,
            fontSize = fs,
            lineHeight = lineH,
            fontFamily = FontFamily.Monospace,
            textAlign = TextAlign.End,
            modifier = Modifier.padding(top = 12.dp, bottom = 140.dp).width(46.dp).padding(end = 8.dp)
        )
        BasicTextField(
            value = TextFieldValue(state.code, state.selection),
            onValueChange = { v -> state.pushUndo(state.code); state.code = v.text; state.selection = v.selection },
            textStyle = TextStyle(color = p.text, fontSize = fs, lineHeight = lineH, fontFamily = FontFamily.Monospace),
            visualTransformation = vt,
            cursorBrush = SolidColor(p.accent),
            modifier = Modifier.weight(1f).padding(top = 12.dp, bottom = 140.dp, end = 10.dp)
        )
    }
}

@Composable
private fun SnippetBar(state: AppState, p: Palette) {
    Row(
        Modifier.fillMaxWidth().background(p.surface).border(1.dp, p.border).horizontalScroll(rememberScrollState())
            .padding(horizontal = 8.dp, vertical = 7.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        for (s in SNIPPETS) {
            Pill(s.label, p, bg = p.surface2, fg = if (s.label.startsWith("#lnye")) p.design else p.text) { state.insertSnippet(s.template) }
        }
    }
}

/* ============================================================ 界面页签（#lnye 原生渲染） */

@Composable
private fun UiTab(state: AppState, p: Palette) {
    val ui = state.ui
    val tick = state.uiTick            // 读一下就会在变化时触发重组（实时刷新）
    if (ui == null) {
        Column(Modifier.fillMaxSize().padding(26.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            Box(Modifier.size(54.dp).clip(RoundedCornerShape(16.dp)).background(p.surface2).border(1.dp, p.border, RoundedCornerShape(16.dp)), contentAlignment = Alignment.Center) {
                Text("#lnye", color = p.design, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }
            Spacer(Modifier.height(14.dp))
            Text("还没有可渲染的界面", color = p.text, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            Spacer(Modifier.height(8.dp))
            Text("在代码里写一个 #lnye 引号块，点 ▶ 运行。这里会用 Compose 原生渲染你的盒子（不走 WebView / HTML），点绑定了后端函数的盒子会真的调用玲语言函数。", color = p.sub, fontSize = 13.sp, textAlign = TextAlign.Center)
            Spacer(Modifier.height(18.dp))
            Pill("插入 #lnye 界面模板", p, bg = p.accent, fg = p.accentInk) { state.editorTab = 0; state.insertSnippet(UiTemplate) }
            val oc = state.outcome
            if (oc != null && !oc.ok) {
                Spacer(Modifier.height(14.dp))
                Text("上次运行报错：" + oc.display, color = p.error, fontSize = 12.sp)
            }
        }
    } else {
        Column(Modifier.fillMaxSize()) {
            Row(Modifier.fillMaxWidth().background(p.surface).padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Pill(if (state.running) "实时刷新中" else "原生渲染", p, bg = p.accent.copy(alpha = 0.16f), fg = p.accent)
                Spacer(Modifier.width(8.dp))
                Text("点带事件的盒子 → 调后端函数", color = p.sub, fontSize = 11.sp, modifier = Modifier.weight(1f))
                if (state.uiBusy) CircularProgressIndicator(Modifier.size(14.dp), strokeWidth = 2.dp, color = p.accent)
                if (state.running) TextButton(onClick = { state.stop() }) { Text("停止", color = p.error, fontSize = 12.sp) }
            }
            Box(
                Modifier.weight(1f).fillMaxWidth().padding(10.dp).clip(RoundedCornerShape(14.dp))
                    .border(1.dp, p.border, RoundedCornerShape(14.dp)).background(p.surface)
            ) {
                key(tick) {
                    UiRenderer(ui, p, Modifier.fillMaxSize()) { el, ev -> state.fireUiEvent(el, ev) }
                }
            }
            if (state.lastEvent.isNotEmpty()) {
                Text(state.lastEvent, color = p.sub, fontSize = 11.sp, fontFamily = FontFamily.Monospace,
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 6.dp), maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

/* ============================================================ 输出页签 */

@Composable
private fun OutputTab(state: AppState, p: Palette) {
    val ctx = LocalContext.current
    val scroll = rememberScrollState()
    val oc = state.outcome
    LaunchedEffect(state.outSeq, oc) { scroll.animateScrollTo(scroll.maxValue) }

    Column(Modifier.fillMaxSize().background(p.codeBg)) {
        Row(Modifier.fillMaxWidth().background(p.surface).padding(start = 12.dp, end = 4.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) {
                when {
                    state.running -> Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(Modifier.size(14.dp), color = p.accent, strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp)); Text("运行中…", color = p.accent, fontSize = 12.sp)
                    }
                    oc == null -> Text("尚未运行 · 点右上角 ▶ 开始", color = p.sub, fontSize = 12.sp)
                    oc.ok && oc.exitCode != 0 -> Text("运行结束 · 退出码 ${oc.exitCode} · ${oc.elapsedMs} ms", color = p.warn, fontSize = 12.sp)
                    oc.ok -> Text("✔ 运行完成 · ${oc.elapsedMs} ms", color = p.ok, fontSize = 12.sp)
                    else -> Text("✖ ${oc.display}", color = p.error, fontSize = 12.sp, maxLines = 3, overflow = TextOverflow.Ellipsis)
                }
            }
            if (state.running) TextButton(onClick = { state.stop() }) { Text("停止", color = p.error) }
            if (!state.running && oc != null && !oc.ok && oc.errorLine > 0) {
                TextButton(onClick = { state.jumpToLine(oc.errorLine) }) { Text("跳第 ${oc.errorLine} 行", color = p.accent, fontSize = 12.sp) }
            }
            TextButton(onClick = { state.output = ""; state.outcome = null }) { Text("清空", color = p.sub) }
            TextButton(onClick = {
                try {
                    val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    cm.setPrimaryClip(ClipData.newPlainText("玲语言输出", state.output))
                    state.toast("已复制输出")
                } catch (e: Exception) { state.toast("复制失败") }
            }) { Text("复制", color = p.sub) }
        }
        Column(Modifier.fillMaxSize().verticalScroll(scroll).padding(12.dp)) {
            if (state.output.isEmpty() && !state.running && (oc == null || oc.ok)) {
                Text(if (oc == null) "输出会显示在这里。" else "（程序没有输出）", color = p.sub, fontSize = 13.sp, fontFamily = FontFamily.Monospace)
            }
            if (state.output.isNotEmpty()) {
                Text(state.output, color = p.text, fontSize = (state.fontSize - 1).coerceAtLeast(10).sp, lineHeight = (state.fontSize * 1.5f).sp, fontFamily = FontFamily.Monospace)
            }
            if (oc != null && !oc.ok) {
                Spacer(Modifier.height(8.dp))
                Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(p.error.copy(alpha = 0.12f)).border(1.dp, p.error.copy(alpha = 0.5f), RoundedCornerShape(10.dp)).padding(10.dp)) {
                    Column {
                        Text(oc.display, color = p.error, fontSize = (state.fontSize - 1).coerceAtLeast(10).sp, fontFamily = FontFamily.Monospace)
                        if (oc.errorLine > 0) {
                            Spacer(Modifier.height(6.dp))
                            TextButton(onClick = { state.jumpToLine(oc.errorLine) }, contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp)) {
                                Text("跳到第 ${oc.errorLine} 行", color = p.accent, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
            if (oc != null && oc.ok && state.ui != null) {
                Spacer(Modifier.height(10.dp))
                Pill("界面已就绪 → 去「界面」页签点盒子", p, bg = p.accent.copy(alpha = 0.16f), fg = p.accent) { state.editorTab = 1 }
            }
            Spacer(Modifier.height(20.dp))
        }
    }
}

/* 查找替换：只做纯文本匹配，不区分大小写可选（这里统一区分，和代码高亮一致） */
@Composable
private fun FindReplaceDialog(state: AppState, p: Palette, onDismiss: () -> Unit) {
    var find by remember { mutableStateOf("") }
    var repl by remember { mutableStateOf("") }
    val count = remember(find, state.code) {
        if (find.isEmpty()) 0 else {
            var c = 0; var i = state.code.indexOf(find)
            while (i >= 0) { c++; i = state.code.indexOf(find, i + find.length) }
            c
        }
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = p.surface,
        title = { Text("查找替换", color = p.text) },
        text = {
            Column {
                OutlinedTextField(value = find, onValueChange = { find = it }, singleLine = true,
                    label = { Text("查找", color = p.sub) }, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(value = repl, onValueChange = { repl = it }, singleLine = true,
                    label = { Text("替换为（留空 = 删除）", color = p.sub) }, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                Text(if (find.isEmpty()) "输入要找的内容" else "找到 $count 处", color = if (count > 0) p.accent else p.sub, fontSize = 12.sp)
            }
        },
        confirmButton = {
            TextButton(enabled = find.isNotEmpty() && count > 0, onClick = {
                state.pushUndo(state.code)
                state.code = state.code.replace(find, repl)
                state.selection = TextRange(0)
                state.toast("已替换 $count 处")
                onDismiss()
            }) { Text("全部替换", color = if (find.isNotEmpty() && count > 0) p.accent else p.sub) }
        },
        dismissButton = {
            Row {
                TextButton(enabled = find.isNotEmpty() && count > 0, onClick = {
                    val from = state.selection.end.coerceIn(0, state.code.length)
                    var i = state.code.indexOf(find, from)
                    if (i < 0) i = state.code.indexOf(find, 0)
                    if (i >= 0) state.selection = TextRange(i, i + find.length)
                    else state.toast("没有更多了")
                }) { Text("下一个", color = p.sub) }
                TextButton(onClick = onDismiss) { Text("关闭", color = p.sub) }
            }
        }
    )
}
