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
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private const val CURSOR = "§"

val UiTemplate = "#lnye{\n  <页面>\n    <块 标识=\"容器\" 类=\"容器\">\n      <块 标识=\"盒子2\" 类=\"盒子2\" 点击=\"点我\">点我</块>\n    </块>\n  </页面>\n  <样式>\n    .容器 {\n      宽: 300px;\n      高: 600px;\n      位置: 相对;\n      背景色: #102824;\n    }\n    .盒子2 {\n      宽: 80px;\n      高: 80px;\n      圆角: 12px;\n      位置: 绝对;\n      左: 30px;\n      上: 30px;\n      背景色: #1FD6A6;\n      对齐: 中;\n      字号: 14px;\n    }\n  </样式>\n}\n"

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
    var pickerOpen by remember { mutableStateOf(false) }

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
                0 -> CodeTab(state, p) { pickerOpen = true }
                1 -> UiTab(state, p)
                else -> OutputTab(state, p)
            }
        }
    }

    if (renameOpen) {
        NameDialog(title = "重命名", initial = state.currentFile.substringAfterLast('/'), hint = "新文件名（留在原文件夹）", p = p,
            onDismiss = { renameOpen = false },
            onConfirm = { n -> renameOpen = false; if (state.renameCurrent(n)) state.toast("已改名为：${state.currentFile}") })
    }
    if (findOpen) {
        FindReplaceDialog(state, p, onDismiss = { findOpen = false })
    }
    if (pickerOpen) {
        ImagePickerDialog(state, p, onDismiss = { pickerOpen = false })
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
private fun CodeTab(state: AppState, p: Palette, onOpenPicker: () -> Unit) {
    Column(Modifier.fillMaxSize().background(p.codeBg)) {
        CodeEditor(state, p, Modifier.weight(1f).fillMaxWidth())
        SuggestBar(state, p)
        SnippetBar(state, p, onOpenPicker)
    }
}

/* 联想词条：光标前有标识符前缀（或「模块.」/ #lnye 块内属性与取值）时出现在编辑区正下方，点一下补全。
   不同类别用不同颜色区分：关键字橙、模块/属性青、变量/函数/成员主题色、取值橙红 */
@Composable
private fun SuggestBar(state: AppState, p: Palette) {
    val cands = remember(state.code, state.selection) {
        if (state.selection.start != state.selection.end) emptyList()
        else EditorAssist.suggestDetailed(state.code, state.selection.end)
    }
    if (cands.isEmpty()) return
    Row(
        Modifier.fillMaxWidth().background(p.surface2).border(1.dp, p.border).horizontalScroll(rememberScrollState())
            .padding(horizontal = 8.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text("联想", color = p.sub, fontSize = 10.sp)
        for (c in cands) {
            val fg = when (c.kind) {
                EditorAssist.Kind.KEYWORD -> p.keyword
                EditorAssist.Kind.MODULE -> p.design
                EditorAssist.Kind.PROP -> p.design
                EditorAssist.Kind.VALUE -> p.number
                EditorAssist.Kind.FUNC -> p.accent
                EditorAssist.Kind.VAR -> p.accent
                EditorAssist.Kind.MEMBER -> p.accent
                EditorAssist.Kind.BUILTIN -> p.string
            }
            Pill(c.text, p, bg = p.surface, fg = fg, onClick = {
                val (next, pos) = EditorAssist.applySuggestion(state.code, state.selection.end, c.text)
                state.pushUndo(state.code)
                state.code = next
                state.selection = TextRange(pos)
            })
        }
    }
}

@Composable
private fun CodeEditor(state: AppState, p: Palette, modifier: Modifier) {
    val scroll = rememberScrollState()
    val density = LocalDensity.current.density
    var viewportH by remember { mutableStateOf(0) }
    val fs = state.fontSize.sp
    val lineH = (state.fontSize * 1.55f).sp
    val textStyle = remember(fs, lineH) { TextStyle(color = p.text, fontSize = fs, lineHeight = lineH, fontFamily = FontFamily.Monospace) }
    val highlighted = remember(state.code, p.key) { Highlighter.highlight(state.code, p) }
    val vt = remember(highlighted) { VisualTransformation { TransformedText(highlighted, OffsetMapping.Identity) } }

    // 行号对齐：长行会被自动折成多个视觉行，行号必须按「真实排版结果」生成——
    // 一个逻辑行只在它的第一视觉行显示行号，后续折出来的视觉行留空，右侧文字才不会和行号错位。
    val measurer = rememberTextMeasurer()
    var fieldW by remember { mutableStateOf(0) }
    val layout: TextLayoutResult? = remember(state.code, fieldW, state.fontSize, p.key) {
        if (fieldW <= 0) null
        else measurer.measure(AnnotatedString(state.code), textStyle, softWrap = true, maxLines = Int.MAX_VALUE,
            constraints = Constraints(maxWidth = fieldW))
    }
    val numbers = remember(state.code, layout) {
        if (layout == null) (1..(state.code.count { it == '\n' } + 1)).joinToString("\n")
        else gutterFor(state.code, layout)
    }

    // 光标跟随：只在当前行被挤出可视区时滚动到合适位置；普通输入不乱滚，更不会弹回顶部。
    LaunchedEffect(state.selection.end, state.code.length, viewportH, layout) {
        if (viewportH <= 0) return@LaunchedEffect
        val pos = state.selection.end.coerceIn(0, state.code.length)
        val lineHeightPx = (state.fontSize * 1.55f * density).toInt()
        val lineIndex = layout?.getLineForOffset(pos)
        val cursorTop = layout?.let { it.getLineTop(lineIndex!!).toInt() } ?: (lineIndex?.let { it * lineHeightPx } ?: 0)
        val cursorBottom = layout?.let { it.getLineBottom(lineIndex!!).toInt() } ?: (cursorTop + lineHeightPx)
        val topPadPx = (12 * density).toInt()
        val bottomReservePx = (18 * density).toInt()
        val visibleTop = scroll.value + topPadPx
        val visibleBottom = scroll.value + viewportH - bottomReservePx

        if (cursorTop < visibleTop - 4) {
            // 光标在上方：留一行顶部余量，把它滚到视野里
            val target = (cursorTop - topPadPx).coerceAtLeast(0)
            scroll.scrollTo(target.coerceIn(0, scroll.maxValue))
        } else if (cursorBottom > visibleBottom + 4) {
            // 光标在下方：同样留一行余量，避免顶到键盘/底边
            val target = (cursorBottom - viewportH + bottomReservePx).coerceAtLeast(0)
            scroll.scrollTo(target.coerceIn(0, scroll.maxValue))
        }
    }

    Box(modifier.onSizeChanged { viewportH = it.height }) {
        Row(Modifier.fillMaxSize().verticalScroll(scroll)) {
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
                onValueChange = { v ->
                    val old = state.code
                    // 中文输入法组词期间（composition 未结束）只更新文本，不触发补全/配对/闭合，避免吃字、跳光标
                    val composing = v.composition != null && v.composition!!.start != v.composition!!.end
                    if (composing) {
                        state.code = v.text
                        state.selection = v.selection
                        return@BasicTextField
                    }
                    val paired = EditorAssist.autoPair(old, state.selection, v)
                    val indented = autoIndent(old, state.selection, paired)
                    // 退格删到左括号时，把配对的右括号一起删掉
                    val res = if (indented.text.length == old.length - 1)
                        EditorAssist.pairBackspace(old, state.selection, indented) ?: indented
                    else indented
                    state.pushUndo(old)
                    state.code = res.text
                    state.selection = res.selection
                },
                textStyle = textStyle,
                visualTransformation = vt,
                cursorBrush = SolidColor(p.accent),
                modifier = Modifier.weight(1f).padding(top = 12.dp, bottom = 140.dp, end = 10.dp).onSizeChanged { fieldW = it.width }
            )
        }
    }
}

/** 按排版结果生成行号文本：逻辑行首行显示编号，被折行的续行留空，保证与右侧文字逐行对齐 */
private fun gutterFor(code: String, layout: TextLayoutResult): String {
    val starts = HashMap<Int, Int>()
    var n = 1
    starts[0] = 1
    for (i in code.indices) if (code[i] == '\n') { n++; starts[i + 1] = n }
    val sb = StringBuilder()
    val total = layout.lineCount
    for (i in 0 until total) {
        val s = layout.getLineStart(i)
        val num = starts[s]
        if (num != null) sb.append(num)
        if (i < total - 1) sb.append('\n')
    }
    return sb.toString()
}

@Composable
private fun SnippetBar(state: AppState, p: Palette, onOpenPicker: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().background(p.surface).border(1.dp, p.border).horizontalScroll(rememberScrollState())
            .padding(horizontal = 8.dp, vertical = 7.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        for (s in SNIPPETS) {
            Pill(s.label, p, bg = p.surface2, fg = if (s.label.startsWith("#lnye")) p.design else p.text) { state.insertSnippet(s.template) }
        }
        Pill("🖼 选图", p, bg = p.surface2, fg = p.design, onClick = onOpenPicker)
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
            Text("在代码里写 #lnye{ <页面>…</页面> }，点 ▶ 运行。这里用 Compose 原生渲染标签（不走 WebView / HTML），点绑定了函数的标签会真的调用玲语言函数。", color = p.sub, fontSize = 13.sp, textAlign = TextAlign.Center)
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
            Row(Modifier.fillMaxWidth().height(40.dp).background(p.surface).padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Pill(if (state.running) "实时刷新中" else "原生渲染", p, bg = p.accent.copy(alpha = 0.16f), fg = p.accent)
                Spacer(Modifier.width(8.dp))
                val rootB = (ui.map["根"] as? com.lnye.ide.lang.ArrV)?.list?.filterIsInstance<com.lnye.ide.lang.MapV>()?.firstOrNull()
                fun sizeOf(b: com.lnye.ide.lang.MapV): Pair<Float, Float>? {
                    val attrs = (b.map["属性"] as? com.lnye.ide.lang.MapV)?.map ?: emptyMap()
                    fun av(k: String) = (attrs[k] as? com.lnye.ide.lang.StrV)?.v
                    val w = parsePx(av("宽") ?: av("宽度") ?: av("width"))
                    val h = parsePx(av("高") ?: av("高度") ?: av("height"))
                    if (w != null && h != null) return w to h
                    val kids = (b.map["子"] as? com.lnye.ide.lang.ArrV)?.list?.filterIsInstance<com.lnye.ide.lang.MapV>() ?: emptyList()
                    kids.forEach { sizeOf(it)?.let { return it } }
                    return null
                }
                val rootSize = rootB?.let { sizeOf(it) }
                val dimText = if (rootSize != null) "${rootSize.first.toInt()}×${rootSize.second.toInt()} dp" else "未写宽高"
                Text(dimText, color = p.design, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
                Spacer(Modifier.width(8.dp))
                // 事件状态直接复用工具栏这一行：绝不额外占高度，预览卡片大小不会因点击而跳
                Text(
                    state.lastEvent.ifEmpty { "点带事件的盒子 → 调后端函数" },
                    color = if (state.lastEvent.isNotEmpty()) p.accent else p.sub,
                    fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                if (state.uiBusy) CircularProgressIndicator(Modifier.size(14.dp), strokeWidth = 2.dp, color = p.accent)
                if (state.running) TextButton(onClick = { state.stop() }) { Text("停止", color = p.error, fontSize = 12.sp) }
            }
            Box(
                Modifier.weight(1f).fillMaxWidth().padding(10.dp).clip(RoundedCornerShape(14.dp))
                    .border(1.dp, p.border, RoundedCornerShape(14.dp)).background(p.surface)
            ) {
                key(tick) {
                    UiRenderer(ui, p, Modifier.fillMaxSize(), baseDir = com.lnye.ide.relParent(state.currentFile)) { el, ev -> state.fireUiEvent(el, ev) }
                }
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
                    cm.setPrimaryClip(ClipData.newPlainText("LNYE Studio 输出", state.output))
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

/* ---------------- VSCode 风格自动缩进 ---------------- */
private const val INDENT_STEP = "    " // 4 空格，与内置示例一致
private val BLOCK_OPENERS = listOf("函数", "如果", "否则如果", "否则", "当", "循环", "遍历", "尝试")

/** 取一行开头的空白（空格/制表符）原样保留 */
private fun leadingSpaces(line: String): String {
    val i = line.indexOfFirst { it != ' ' && it != '\t' }
    return if (i <= 0) "" else line.substring(0, i)
}

/** 这一行是否开始一个需要缩进的块（关键字开头，或行尾是未闭合的括号） */
private fun opensBlock(trimmed: String): Boolean {
    if (trimmed.endsWith("（") || trimmed.endsWith("(") || trimmed == "{" || trimmed.startsWith("{后端")) return true
    if (Regex("^<\\s*[\\p{L}_][\\p{L}\\p{N}_]*(\\s[^>]*)?>$").matches(trimmed)) return true
    return BLOCK_OPENERS.any { trimmed == it || trimmed.startsWith("$it ") || trimmed.startsWith("$it(") || trimmed.startsWith("$it（") }
}

/**
 * 仅在“新敲一个换行”时补缩进：
 *  1) 继承上一非空行的缩进；
 *  2) 上一行是块开头（函数/如果/否则/当/循环/遍历/尝试，或结尾括号）再多加一级；
 *  3) 粘贴、多选、删改等其它改动原样放行。
 */
internal fun autoIndent(old: String, oldSel: TextRange, new: TextFieldValue): TextFieldValue {
    // 有选区被替换（粘贴/剪切）不自动缩进
    if (oldSel.start != oldSel.end) return new
    val insStart = oldSel.start
    val insEnd = new.selection.start.coerceIn(0, new.text.length)
    if (insEnd <= insStart) return new
    val inserted = new.text.substring(insStart, insEnd)
    if (inserted != "\n") return new

    val lineStart = old.lastIndexOf('\n', (insStart - 1).coerceAtLeast(0)) + 1
    val prevLine = old.substring(lineStart, insStart)
    val parentBase = leadingSpaces(prevLine)
    // VSCode 风格：光标在 <盒子>|</盒子> 之间按回车 → 中间行缩进一级，闭合标签留在外层缩进
    val rest = old.substring(insStart)
    if (Regex("^</\\s*[\\p{L}_][\\p{L}\\p{N}_]*\\s*>").containsMatchIn(rest)) {
        val inner = parentBase + INDENT_STEP
        val newText = old.substring(0, insStart) + "\n" + inner + "\n" + parentBase + rest
        val pos = insStart + 1 + inner.length
        return TextFieldValue(newText, TextRange(pos, pos))
    }
    // <样式> 里 `.面板 {` 回车：自动补一行 `}`，规则体缩进一级
    if (prevLine.trimEnd().endsWith("{") && EditorAssist.inStyleBlock(old, insStart)) {
        if (rest.startsWith("}")) {
            val newText = old.substring(0, insStart) + "\n" + parentBase + rest
            val pos = insStart + 1 + parentBase.length
            return TextFieldValue(newText, TextRange(pos, pos))
        }
        val inner = parentBase + INDENT_STEP
        val newText = old.substring(0, insStart) + "\n" + inner + "\n" + parentBase + "}" + rest
        val pos = insStart + 1 + inner.length
        return TextFieldValue(newText, TextRange(pos, pos))
    }
    // 上一行为空就继续往上找第一个非空行
    var base: String = parentBase
    if (prevLine.trim().isEmpty()) {
        var scan = lineStart
        while (scan > 0) {
            val ps = old.lastIndexOf('\n', scan - 2) + 1
            val pl = old.substring(ps, scan - 1)
            if (pl.trim().isNotEmpty()) { base = leadingSpaces(pl); break }
            scan = ps
        }
    }
    if (opensBlock(prevLine.trim())) base += INDENT_STEP

    val newText = old.substring(0, insStart) + "\n" + base + old.substring(insStart)
    val pos = insStart + 1 + base.length
    return TextFieldValue(newText, TextRange(pos, pos))
}
