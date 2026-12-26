package com.lnye.ide.lang

import com.lnye.ide.ui.NAMED_COLORS
import com.lnye.ide.ui.parseOpacity

/* 玲语言 · 独立界面声明语法
   旧格式：#lnye(...) / #lnye（...），引号节点块，继续原样兼容。
   新格式：#lnye{ <中文节点> 属性=值; </中文节点> {后端 事件} }。
   两种格式都只生成独立语言 UiDesc / UiBlock / UiEvent AST。 */

private val LEFT_QUOTES = setOf('“', '"', '‘', '\'')
private val RIGHT_QUOTES = setOf('”', '"', '’', '\'')
private val PAIR_QUOTE = mapOf('“' to '”', '‘' to '’', '"' to '"', '\'' to '\'')

private fun isSpaceChar(c: Char): Boolean = c == ' ' || c == '\t' || c == '\r' || c == '\n'

class UiExtract(val content: String, val endIndex: Int, val startLine: Int, val endLine: Int)

class UiAttr(val key: String, val value: String, val line: Int)
class UiEvent(
    val event: String,
    val element: String,
    val callName: String,
    val placeholder: Boolean,
    val blockName: String,
    val line: Int,
    val callExpression: String = if (placeholder) "******" else callName
)
class UiBlock(var name: String, val line: Int) {
    /** 规范标签类型（html/div/img/h1…）；name 是 标识，用于查找和事件绑定。 */
    var tagType: String = name
    /** 源码里的原始标签名（块/标题1/图片…），<样式> 的标签选择器按它命中。 */
    var tagName: String = name
    /** 结构属性 类="a b"，供 .类名 选择器命中。 */
    var className: String = ""
    /** 直接写在标签之间的文本：<标题1>08:08</标题1> */
    var text: String = ""
    val attrs = ArrayList<UiAttr>()
    val events = ArrayList<UiEvent>()
    val children = ArrayList<UiBlock>()
    val notes = ArrayList<String>()
}

/** <样式> 里的一条规则：选择器类型（标签/标识/类）+ 名字 + 声明表 */
class UiStyleRule(
    val kind: String,
    val name: String,
    val decls: LinkedHashMap<String, String>,
    val line: Int
) {
    val selector: String
        get() = when (kind) {
            "类" -> ".$name"
            "标识" -> "#$name"
            else -> name
        }
}

class UiDesc(
    val line: Int,
    val roots: List<UiBlock>,
    val events: List<UiEvent>,
    val syntax: String = "quote",
    val styles: List<UiStyleRule> = emptyList()
)

object UiDsl {
    fun isIdentChar(c: Char): Boolean = c.isLetterOrDigit() || c == '_'

    /** 从源码 i 位置（指向 '#'）提取旧 #lnye(...) 或新 #lnye{...}；不是界面块返回 null。 */
    fun extract(src: String, i: Int, startLine: Int): UiExtract? {
        val n = src.length
        if (i + 5 > n) return null
        if (!src.regionMatches(i, "#lnye", 0, 5, ignoreCase = true)) return null
        if (i + 5 < n && isIdentChar(src[i + 5])) return null
        var j = i + 5
        while (j < n && isSpaceChar(src[j])) j++
        if (j >= n) return null
        val open = src[j]
        if (open == '(' || open == '（') {
            var nl = 0
            for (k in i until j) if (src[k] == '\n') nl++
            val oldLine = startLine + nl
            throw LnyeException(
                "语法错误",
                "第 $oldLine 行：旧语法已废弃：#lnye（…）引号块不再支持\n" +
                    "修复建议：改成 #lnye{ <页面>…</页面> {后端 点击“标识”时调用=函数名 } }，" +
                    "结构写成 <块 标识=\"面板\" 类=\"面板\"></块>，外观写进 <样式> 的 .面板 { 宽: 300px; 高: 600px; }",
                oldLine
            )
        }
        val braceForm = open == '{'
        if (!braceForm) return null
        var nl = 0
        for (k in i until j) if (src[k] == '\n') nl++
        val openLine = startLine + nl
        var depth = 1
        var k = j + 1
        var quote: Char? = null
        var end = -1
        while (k < n) {
            val c = src[k]
            if (quote != null) {
                if ((quote == '"' || quote == '\'') && c == '\\') { k += 2; continue }
                if (c == PAIR_QUOTE[quote]) quote = null
                k++
                continue
            }
            if (c in LEFT_QUOTES) { quote = c; k++; continue }
            if ((!braceForm && (c == '(' || c == '（')) || (braceForm && c == '{')) {
                depth++; k++; continue
            }
            if ((!braceForm && (c == ')' || c == '）')) || (braceForm && c == '}')) {
                depth--
                if (depth == 0) { end = k; break }
                k++
                continue
            }
            k++
        }
        if (end < 0) {
            val hint = if (braceForm) "#lnye{...} 根块没有闭合（缺少最外层 }）" else "#lnye 界面块的括号没有闭合（缺少对应的 ) 或 ））"
            throw LnyeException("词法错误", "第 $openLine 行：$hint", openLine)
        }
        val content = src.substring(j + 1, end)
        var ec = 0
        for (ch in content) if (ch == '\n') ec++
        return UiExtract(content, end, startLine, openLine + ec)
    }

    private fun trimBlank(s: String): String = s.trim { it.isWhitespace() || it == '\u3000' }

    private fun isBlockStart(t: String): Boolean =
        t.isNotEmpty() && t[0] in LEFT_QUOTES && Regex("^[“\"‘']\\s*\\S").containsMatchIn(t)

    private fun isBlockEnd(t: String): Boolean = Regex("^[”\"’']\\s*$").containsMatchIn(t)

    private fun blockName(t: String): String {
        var s = t.replaceFirst(Regex("^[“\"‘']"), "")
        s = s.replace(Regex("[”\"’']\\s*$"), "")
        s = s.replace(Regex("[:：]\\s*$"), "")
        return trimBlank(s)
    }

    private val EVENT_RE = Regex(
        "^(点击|单击|点按|按下|双击|长按|点一下|点中|上滑|下滑|左滑|右滑|滑动|变化|改变|输入|选择|选中|勾选|加载|显示|隐藏|提交|确认|取消|跳转)\\s*[“\"‘']?\\s*([^”\"’'\\s时]+?)\\s*[”\"’']?\\s*时\\s*(调用|执行|触发|运行|回调|绑定)\\s*=\\s*(.*?)\\s*;?\\s*$"
    )

    private fun parseEvent(t: String, line: Int, blockNameStr: String): UiEvent? {
        val m = EVENT_RE.find(t) ?: return null
        val event = m.groupValues[1]
        val element = trimBlank(m.groupValues[2])
        var target = trimBlank(m.groupValues[4]).replace(Regex(";+\\s*$"), "")
        val callExpression = target.ifEmpty { "******" }
        var placeholder = false
        var callName = ""
        if (target.isEmpty() || Regex("^\\*+$").matches(target)) {
            placeholder = true
        } else {
            target = target.replace(Regex("^[“\"‘']+|[”\"’']+$"), "")
            val simpleCall = Regex("^([\\p{L}_][\\p{L}\\p{N}_]*)\\s*\\(\\s*\\)$").matchEntire(target)
            callName = trimBlank(simpleCall?.groupValues?.get(1) ?: target)
        }
        return UiEvent(event, element, callName, placeholder, blockNameStr, line, callExpression)
    }

    private fun parseAttr(t: String, line: Int): UiAttr? {
        var eq = -1
        for (idx in t.indices) { if (t[idx] == '=' || t[idx] == '：' || t[idx] == ':') { eq = idx; break } }
        if (eq <= 0) return null
        val key = trimBlank(t.substring(0, eq))
        if (key.isEmpty()) return null
        var value = trimBlank(t.substring(eq + 1))
        value = value.replace(Regex(";+\\s*$"), "")
        return UiAttr(key, value, line)
    }

    private class BlockResult(val block: UiBlock, val next: Int)

    private fun tagOpenName(t: String): String? =
        Regex("^<\\s*([\\p{L}_][\\p{L}\\p{N}_]*)\\s*>$").matchEntire(t)?.groupValues?.get(1)

    private fun tagCloseName(t: String): String? =
        Regex("^<\\s*/\\s*([\\p{L}_][\\p{L}\\p{N}_]*)\\s*>$").matchEntire(t)?.groupValues?.get(1)

    private fun isBraceBackendLine(t: String): Boolean =
        t.startsWith("{") && t.removePrefix("{").trimStart().startsWith("后端")

    /** 旧 #lnye（…）根块里允许混写新式 <节点>…</节点>：严格分号，嵌套层级和独立根块一致。 */
    private fun parseTagBlock(lines: List<String>, start: Int, baseLine: Int): BlockResult {
        val first = trimBlank(lines[start])
        val name = tagOpenName(first)
            ?: throw LnyeException("语法错误", "第 ${baseLine + start} 行：标签写法不对，应为 <节点名>", baseLine + start)
        val blk = UiBlock(name, baseLine + start)
        var i = start + 1
        while (i < lines.size) {
            val t = trimBlank(lines[i])
            val lineNo = baseLine + i
            if (t.isEmpty()) { i++; continue }
            val close = tagCloseName(t)
            if (close != null) {
                if (close != name) {
                    throw LnyeException(
                        "语法错误",
                        "第 $lineNo 行：开始标签 <$name>（第 ${baseLine + start} 行）和结束标签 </$close> 对不上",
                        lineNo
                    )
                }
                return BlockResult(blk, i + 1)
            }
            val open = tagOpenName(t)
            if (open != null) {
                val sub = parseTagBlock(lines, i, baseLine)
                blk.children.add(sub.block)
                i = sub.next
                continue
            }
            if (isBlockStart(t)) {
                // 新旧混写：新式 <节点> 内也允许旧式 “块名 … ” 子块
                val sub = parseBlock(lines, i, baseLine, start)
                if (isLegacyBackend(sub.block)) {
                    blk.events.addAll(collectEvents(listOf(sub.block)))
                } else {
                    blk.children.add(sub.block)
                }
                i = sub.next
                continue
            }
            if (t.startsWith("</")) {
                throw LnyeException("语法错误", "第 $lineNo 行：结束标签写法不对，应为 </节点名>", lineNo)
            }
            if (isBraceBackendLine(t)) {
                val (evs, next) = parseBraceBackend(lines, i, baseLine)
                blk.events.addAll(evs)
                i = next
                continue
            }
            if (t.startsWith("<")) {
                throw LnyeException("语法错误", "第 $lineNo 行：标签写法不对，应为 <节点名> 或 </节点名>", lineNo)
            }
            // 旧圆括号根块里的混写标签沿用旧语法习惯：属性行分号可省
            val at = parseAttr(t, lineNo)
            if (at != null) blk.attrs.add(at)
            else if (t.endsWith(";")) blk.notes.add(t)
            else throw LnyeException("语法错误", "第 $lineNo 行：标签内只能写 属性=值; 或嵌套 <节点>…</节点>", lineNo)
            i++
        }
        throw LnyeException("语法错误", "第 ${baseLine + start} 行：节点 <$name> 没有闭合（缺少 </$name>）", baseLine + start)
    }

    /** 解析 {后端 … }：事件直接挂到当前块/界面的 events，不生成可见 UI 节点。 */
    private fun parseBraceBackend(lines: List<String>, start: Int, baseLine: Int): Pair<List<UiEvent>, Int> {
        val first = trimBlank(lines[start])
        val events = ArrayList<UiEvent>()
        val head = first.removePrefix("{").trimStart().removePrefix("后端").trim()
        val headClosed = head.endsWith("}")
        val headBody = if (headClosed) head.dropLast(1).trim() else head
        if (headBody.isNotEmpty()) {
            val ev = parseEvent(headBody, baseLine + start, "后端")
                ?: throw LnyeException("语法错误", "第 ${baseLine + start} 行：后端块里只能写事件", baseLine + start)
            events.add(ev)
        }
        if (headClosed) return events to (start + 1)
        var i = start + 1
        while (i < lines.size) {
            var t = trimBlank(lines[i])
            val lineNo = baseLine + i
            if (t.isEmpty()) { i++; continue }
            if (t == "}") return events to (i + 1)
            if (t.endsWith("}")) {
                t = t.dropLast(1).trim()
                val ev = parseEvent(t, lineNo, "后端")
                    ?: throw LnyeException("语法错误", "第 $lineNo 行：后端块里只能写事件", lineNo)
                events.add(ev)
                return events to (i + 1)
            }
            val ev = parseEvent(t, lineNo, "后端")
                ?: throw LnyeException("语法错误", "第 $lineNo 行：后端块里只能写事件", lineNo)
            events.add(ev)
            i++
        }
        throw LnyeException("语法错误", "第 ${baseLine + start} 行：{后端 … } 没有闭合（缺少 }）", baseLine + start)
    }

    private fun isLegacyBackend(b: UiBlock): Boolean = b.name.trim() == "后端"

    private fun parseBlock(lines: List<String>, start: Int, baseLine: Int, startIdx: Int): BlockResult {
        val first = trimBlank(lines[start])
        val rawName = blockName(first)
        val blk = UiBlock(rawName, baseLine + start)
        if (rawName.contains("#")) {
            val parts = rawName.split("#", limit = 2)
            blk.name = trimBlank(parts[0])
            blk.tagType = "盒子"
            if (parts.size > 1 && parts[1].isNotBlank()) blk.notes.add(trimBlank(parts[1]))
        }
        var i = start + 1
        var closed = false
        while (i < lines.size) {
            val raw = lines[i]
            val t = trimBlank(raw)
            val lineNo = baseLine + i
            if (t.isEmpty()) { i++; continue }
            if (isBlockEnd(t)) { closed = true; i++; break }
            if (isBlockStart(t)) {
                val sub = parseBlock(lines, i, baseLine, startIdx)
                if (isLegacyBackend(sub.block)) {
                    // 旧式 “后端 块只贡献事件，绝不能变成可见节点盖住界面
                    blk.events.addAll(collectEvents(listOf(sub.block)))
                } else {
                    blk.children.add(sub.block)
                }
                i = sub.next
                continue
            }
            if (tagCloseName(t) != null) {
                // 混写时旧块没补收尾引号，遇到父级 </标签> 也结束当前旧块，把结束标签留给父标签
                closed = true
                i++
                break
            }
            if (isBraceBackendLine(t)) {
                val (evs, next) = parseBraceBackend(lines, i, baseLine)
                blk.events.addAll(evs)
                i = next
                continue
            }
            if (t.startsWith("<")) {
                val close = tagCloseName(t)
                if (close != null) {
                    throw LnyeException("语法错误", "第 $lineNo 行：多余的结束标签 </$close>，找不到对应的开始标签", lineNo)
                }
                val sub = parseTagBlock(lines, i, baseLine)
                blk.children.add(sub.block)
                i = sub.next
                continue
            }
            val ev = parseEvent(t, lineNo, blk.name)
            if (ev != null) { blk.events.add(ev); i++; continue }
            val at = parseAttr(t, lineNo)
            if (at != null) { blk.attrs.add(at); i++; continue }
            blk.notes.add(t)
            i++
        }
        if (!closed) {
            throw LnyeException(
                "语法错误",
                "第 ${baseLine + start} 行的界面块「${blk.name}」没有收尾：缺一个单独的右引号 ”（英文直引号也算）" +
                    "每个块开头是 “块名，结尾要单独一行写 ”",
                baseLine + start
            )
        }
        return BlockResult(blk, i)
    }

/* ---------- 中文 HTML 规范界面：固定标签/属性词表、双引号属性、唯一语法 ---------- */

    /** 固定中文标签词表：别名 → 规范标签（对齐 HTML 标签名） */
    val TAG_ALIASES: Map<String, String> = linkedMapOf(
        "页面" to "html", "html" to "html",
        "body" to "body", "主体" to "main",
        "块" to "div", "div" to "div",
        "行内" to "span", "span" to "span", "文字" to "span", "文本容器" to "span",
        "段落" to "p", "p" to "p",
        "标题1" to "h1", "h1" to "h1", "标题2" to "h2", "h2" to "h2",
        "标题3" to "h3", "h3" to "h3", "标题4" to "h4", "h4" to "h4",
        "标题5" to "h5", "h5" to "h5", "标题6" to "h6", "h6" to "h6",
        "图片" to "img", "img" to "img",
        "按钮" to "button", "button" to "button",
        "输入框" to "input", "input" to "input",
        "文本域" to "textarea", "textarea" to "textarea",
        "表单" to "form", "form" to "form",
        "链接" to "a", "a" to "a",
        "列表" to "ul", "ul" to "ul", "有序列表" to "ol", "ol" to "ol",
        "列表项" to "li", "li" to "li",
        "表格" to "table", "table" to "table",
        "表行" to "tr", "tr" to "tr",
        "单元格" to "td", "td" to "td",
        "头部" to "header", "header" to "header",
        "页脚" to "footer", "footer" to "footer",
        "导航" to "nav", "nav" to "nav",
        "区域" to "section", "section" to "section",
        "文章" to "article", "article" to "article",
        "侧栏" to "aside", "aside" to "aside",
        "换行" to "br", "br" to "br",
        "分割线" to "hr", "hr" to "hr"
    )

    /** 自闭合标签：必须写成 <图片 … /> */
    val VOID_TAGS: Set<String> = setOf("img", "input", "br", "hr")

    /** 事件属性：值是函数名，绑定到同级 标识 */
    val EVENT_ATTRS: Set<String> = setOf("点击", "双击", "长按", "上滑", "下滑", "左滑", "右滑", "滑动")

    /** 结构属性：只能写在结构标签上（宽高颜色等外观一律进 <样式>） */
    val STRUCT_ATTRS: Set<String> = setOf(
        "标识", "类", "源", "替代文字", "占位", "值", "类型", "链接", "禁用", "提示"
    )

    /** 外观属性：必须写在 <样式> 块里，标签内直接写就报错 */
    val STYLE_ATTRS: Set<String> = setOf(
        "宽", "高", "圆角", "背景色", "背景图", "文字色", "字号", "字重", "字体",
        "字间距", "横向缩放", "数字等宽", "图片宽", "图片高", "图片缩放", "图片填充", "裁剪",
        "位置", "上", "右", "下", "左", "对齐", "竖对齐",
        "背景大小", "背景重复", "背景位置", "显示", "排列", "外边距", "内边距", "透明度", "层级"
    )

    /** 固定中文属性词表（结构 + 外观 + 事件；高亮/联想用） */
    val ATTR_NAMES: Set<String> = STRUCT_ATTRS + STYLE_ATTRS + EVENT_ATTRS

    private class HtmlParser(private val content: String, private val startLine: Int) {
        private var pos = 0
        private var line = startLine
        private val roots = ArrayList<UiBlock>()
        private val events = ArrayList<UiEvent>()
        private val ids = HashSet<String>()
        private val styles = ArrayList<UiStyleRule>()

        private fun eof(): Boolean = pos >= content.length
        private fun peek(): Char = if (eof()) '\u0000' else content[pos]
        private fun starts(s: String): Boolean = content.startsWith(s, pos)
        private fun advance(): Char {
            val c = content[pos++]
            if (c == '\n') line++
            return c
        }
        private fun skipInline() { while (!eof() && (peek() == ' ' || peek() == '\t' || peek() == '\r')) pos++ }
        private fun skipBlank() { while (!eof() && peek().isWhitespace()) advance() }

        /** 错误统一带 行/列 + 修复建议，绝不静默兼容 */
        private fun fail(message: String, hint: String? = null, at: Int = pos, atLine: Int = line): Nothing {
            var k = at - 1
            while (k >= 0 && content[k] != '\n') k--
            val col = (at - k).coerceAtLeast(1)
            val extra = if (hint.isNullOrBlank()) "" else "\n修复建议：$hint"
            throw LnyeException("语法错误", "第 $atLine 行第 $col 列：$message$extra", atLine)
        }

        private fun readName(): String {
            val begin = pos
            while (!eof() && isIdentChar(peek())) pos++
            return content.substring(begin, pos)
        }

        private fun readComment(): String? {
            skipInline()
            if (starts("<!--")) {
                repeat(4) { advance() }
                val begin = pos
                while (!eof() && !starts("-->")) advance()
                val text = content.substring(begin, pos).trim()
                if (!eof()) repeat(3) { advance() }
                skipBlank()
                return text
            }
            if (starts("//")) {
                val begin = pos
                while (!eof() && peek() != '\n') advance()
                val text = content.substring(begin, pos).trim()
                skipBlank()
                return text
            }
            return null
        }

        private fun backendAt(index: Int): Boolean {
            if (index >= content.length || content[index] != '{') return false
            var j = index + 1
            while (j < content.length && (content[j] == ' ' || content[j] == '\t' || content[j] == '\r')) j++
            return content.startsWith("后端", j)
        }

        /** 根层下一个标签是不是 <样式>（从当前位置 < 往后看标签名） */
        private fun styleTagAt(index: Int): Boolean {
            var j = index + 1
            while (j < content.length && (content[j] == ' ' || content[j] == '\t')) j++
            return content.startsWith("样式", j)
        }

        fun parse(): UiDesc {
            skipBlank()
            while (!eof()) {
                if (readComment() != null) continue
                when {
                    peek() == '<' && styleTagAt(pos) -> parseStyle()
                    peek() == '<' -> {
                        val at = pos
                        val blk = parseTag(null, at, line)
                        if (blk.tagType != "html" && blk.tagType != "body") {
                            fail(
                                "根层只能放 <页面>…</页面> 和 <样式>…</样式>", 
                                "把 <${blk.tagName}> 放进 <页面 标识=\"根\">…</页面> 里",
                                at, blk.line
                            )
                        }
                        roots.add(blk)
                    }
                    backendAt(pos) -> parseBackend()
                    peek() == '“' || peek() == '"' || peek() == '\'' ->
                        fail("旧语法已废弃：引号块 “名字 … ” 不再支持", "改成 <块 标识=\"名字\" 类=\"名字\"></块>，外观写进 <样式>")
                    else -> fail(
                        "根块里只能写 <页面>…</页面>、<样式>…</样式> 或 {后端 … }",
                        "界面结构放进 <页面>，外观放进 <样式>，事件写 {后端 点击“标识”时调用=函数名 }"
                    )
                }
                skipBlank()
            }
            if (roots.isEmpty()) fail("界面块是空的", "至少写一个 <页面>…</页面>")
            validateEvents()
            fillStyles()
            inheritImageAttrs()
            return UiDesc(startLine, roots, events, "html", styles)
        }

        /* ---------- <样式> 块：选择器 + 每行 属性: 值; ---------- */

        private fun parseStyle() {
            val openPos = pos
            val openLine = line
            advance() // <
            skipInline()
            readName() // 样式
            skipInline()
            if (starts("/>")) { advance(); advance(); return }
            if (eof() || peek() != '>') fail("<样式> 标签写法不正确", "写成 <样式> … </样式>", openPos, openLine)
            advance()
            while (true) {
                skipBlank()
                if (eof()) fail("<样式> 块没有闭合（缺少 </样式>）", "补上 </样式>", openPos, openLine)
                if (starts("</")) {
                    val closePos = pos
                    val closeLine = line
                    advance(); advance()
                    skipInline()
                    val closeName = readName()
                    skipInline()
                    if (eof() || peek() != '>') fail("结束标签 </$closeName> 缺少 >", "写成 </样式>", closePos, closeLine)
                    advance()
                    if (closeName != "样式") fail("<样式> 块和结束标签 </$closeName> 对不上", "结束标签写成 </样式>", closePos, closeLine)
                    return
                }
                if (readComment() != null) continue
                val selPos = pos
                val selLine = line
                var kind = "标签"
                val name: String
                when (peek()) {
                    '.' -> { advance(); kind = "类"; name = readName() }
                    '#' -> { advance(); kind = "标识"; name = readName() }
                    else -> name = readName()
                }
                if (name.isEmpty()) fail(
                    "样式选择器不能为空",
                    "写法：.类名 { 宽: 300px; }、#标识 { 高: 600px; } 或 块 { … }",
                    selPos, selLine
                )
                if (kind == "标签" && !TAG_ALIASES.containsKey(name)) fail(
                    "样式选择器「$name」不是固定标签名",
                    "标签选择器只能用固定标签：页面/块/行内/文字/段落/标题1~6/图片/按钮/…；类用 .类名，标识用 #标识",
                    selPos, selLine
                )
                skipInline()
                if (eof() || peek() != '{') fail(
                    "样式规则「${if (kind == "类") "." else if (kind == "标识") "#" else ""}$name」后面缺少 {",
                    "写法：.类名 { 宽: 300px; 高: 600px; }",
                    selPos, selLine
                )
                advance() // {
                val decls = LinkedHashMap<String, String>()
                while (true) {
                    skipBlank()
                    if (eof()) fail("样式规则「$name」没有闭合（缺少 }）", "补上 }", selPos, selLine)
                    if (peek() == '}') { advance(); break }
                    if (readComment() != null) continue
                    val keyPos = pos
                    val keyLine = line
                    val key = readName()
                    if (key.isEmpty()) fail("样式属性名不能为空", "每行一条：属性: 值;", keyPos, keyLine)
                    if (!STYLE_ATTRS.contains(key)) {
                        if (key == "颜色") fail(
                            "样式属性「颜色」有歧义，已废弃",
                            "文字颜色写 文字色: 白;，盒子背景写 背景色: #102824;",
                            keyPos, keyLine
                        )
                        if (STRUCT_ATTRS.contains(key) || EVENT_ATTRS.contains(key)) fail(
                            "「$key」是结构/事件属性，不能写进 <样式>",
                            "结构属性直接写在标签上：<块 标识=\"面板\" 点击=\"函数名\">；<样式> 里只放外观",
                            keyPos, keyLine
                        )
                        fail(
                            "未知样式属性「$key」",
                            "可用：宽/高/圆角/背景色/背景图/文字色/字号/字重/字体/字间距/横向缩放/数字等宽/图片宽/图片高/图片缩放/图片填充/裁剪/位置/上/右/下/左/对齐/竖对齐/背景大小/背景重复/背景位置/显示/排列/外边距/内边距/透明度/层级",
                            keyPos, keyLine
                        )
                    }
                    skipInline()
                    if (eof() || peek() != ':') fail("样式属性「$key」后面缺少 :", "写成 $key: 值;", keyPos, keyLine)
                    advance()
                    skipInline()
                    val vs = pos
                    while (!eof() && peek() != ';' && peek() != '\n' && peek() != '}') advance()
                    val value = trimBlank(content.substring(vs, pos))
                    if (value.isEmpty()) fail("样式属性「$key」缺少值", "写成 $key: 值;", keyPos, keyLine)
                    if (!eof() && peek() == ';') advance()
                    decls[key] = value
                }
                styles.add(UiStyleRule(kind, name, decls, selLine))
            }
        }

        /* 按 标签选择器 → #标识 → .类 的顺序叠样式，写回块属性（运行时 界面.取值 也能读到） */
        private fun fillStyles() {
            fun hit(b: UiBlock): Map<String, String> {
                val out = LinkedHashMap<String, String>()
                for (r in styles) if (r.kind == "标签" && r.name == b.tagName) out.putAll(r.decls)
                if (b.name.isNotEmpty()) for (r in styles) if (r.kind == "标识" && r.name == b.name) out.putAll(r.decls)
                for (c in b.className.split(Regex("\\s+")).filter { it.isNotEmpty() })
                    for (r in styles) if (r.kind == "类" && r.name == c) out.putAll(r.decls)
                return out
            }
            fun walk(blocks: List<UiBlock>) {
                for (b in blocks) {
                    val h = hit(b)
                    for ((k, v) in h) {
                        val old = b.attrs.firstOrNull { it.key == k }
                        if (old != null) b.attrs[b.attrs.indexOf(old)] = UiAttr(k, v, b.line)
                        else b.attrs.add(UiAttr(k, v, b.line))
                    }
                    walk(b.children)
                }
            }
            walk(roots)
        }

        /* 容器块上的图片类属性（图片宽/图片高/图片缩放/图片填充/裁剪）下发给框内的 <图片> 子节点，
           子节点自己写了就不覆盖。常见写法 <块 类="手电筒"><图片 源="x.png"/></块> 把图片尺寸
           写在 .手电筒 规则里，不下发就完全不生效，看起来像「图片宽/裁剪没作用」。 */
        private fun inheritImageAttrs() {
            val 图片属性 = setOf("图片宽", "图片高", "图片缩放", "图片填充", "裁剪")
            val 源属性 = setOf("源", "图片", "图像", "图片地址")
            fun 自己有图(b: UiBlock) = b.attrs.any { it.key in 源属性 && it.value.isNotBlank() }
            fun walk(blocks: List<UiBlock>) {
                for (b in blocks) {
                    if (!自己有图(b)) {
                        val 来源 = b.attrs.filter { it.key in 图片属性 }
                        if (来源.isNotEmpty()) {
                            for (c in b.children) {
                                if (c.tagType != "img") continue
                                for (a in 来源) if (c.attrs.none { it.key == a.key }) c.attrs.add(UiAttr(a.key, a.value, c.line))
                            }
                        }
                    }
                    walk(b.children)
                }
            }
            walk(roots)
        }

        private fun validateEvents() {
            val names = HashSet<String>()
            fun collect(blocks: List<UiBlock>) {
                for (b in blocks) {
                    if (b.name.isNotEmpty()) names.add(b.name)
                    collect(b.children)
                }
            }
            collect(roots)
            for (e in events) {
                if (e.element !in names) {
                    fail(
                        "事件「${e.event}」绑定的标识「${e.element}」不存在",
                        "事件只能按 标识 绑定，先写 <块 标识=\"${e.element}\">…</块>",
                        at = 0, atLine = e.line
                    )
                }
            }
        }

        private fun unknownTag(name: String, at: Int, atLine: Int): Nothing {
            val n = name.ifEmpty { "（空）" }
            fail(
                "未知标签「$n」",
                "只能用固定标签：页面/块/行内/段落/标题1~6/图片/按钮/输入框/文本域/表单/链接/列表/列表项/表格/表行/单元格/头部/页脚/导航/主体/区域/文章/侧栏/换行/分割线；" +
                    "不能自造标签：要起名字就写 标识=\"$n\"，外观用 类=\"$n\" 配 <样式> 的 .$n { … }；例如 <块 标识=\"$n\" 类=\"$n\"></块>",
                at, atLine
            )
        }

        private fun parseTag(parent: String?, openPos: Int, openLine: Int): UiBlock {
            advance() // <
            skipInline()
            val nameRaw = readName()
            if (nameRaw.isEmpty()) fail("标签名不能为空", "写成 <块 …>", openPos, openLine)
            val canon = TAG_ALIASES[nameRaw] ?: unknownTag(nameRaw, openPos, openLine)
            val block = UiBlock(nameRaw, openLine)
            block.tagType = canon
            block.tagName = nameRaw
            val pending = ArrayList<Triple<String, String, Int>>() // 事件名 / 调用 / 行
            var selfClosed = false
            while (true) {
                skipBlank()
                if (eof()) fail("标签 <$nameRaw> 没有闭合（缺少 </$nameRaw>）", "补上 </$nameRaw>；自闭合标签写成 <$nameRaw … />", openPos, openLine)
                if (starts("/>")) { advance(); advance(); selfClosed = true; break }
                if (peek() == '>') { advance(); break }
                if (peek() == '<') fail("标签 <$nameRaw> 里不能再直接写 <", "属性之间用空格分隔，例如 <块 标识=\"面板\" 类=\"面板\">")
                val keyPos = pos
                val keyLine = line
                val key = readName()
                if (key.isEmpty()) {
                    if (peek() == '“' || peek() == '"' || peek() == '\'')
                        fail("旧语法已废弃：标签里不能套引号块", "改成嵌套 <块 标识=\"名字\">…</块>")
                    fail("这里应该是属性名或标签结束符 >", "属性写成 名字=\"值\"", keyPos, keyLine)
                }
                if (key == "颜色") fail(
                    "属性「颜色」有歧义，已废弃",
                    "文字颜色写 文字色: 白;（在 <样式> 里），盒子背景写 背景色: #102824;",
                    keyPos, keyLine
                )
                if (key == "样式") fail(
                    "标签上不能再直接写「样式=\"…\"」小抄",
                    "外观统一写进 <样式> 块，例如 .面板 { 宽: 300px; 高: 600px; }",
                    keyPos, keyLine
                )
                if (STYLE_ATTRS.contains(key)) fail(
                    "「$key」是外观属性，禁止写进结构标签",
                    "把 $key 写进 <样式> 里对应选择器：.类名 { $key: 值; } 或 #标识 { $key: 值; }；" +
                        "标签上只留 标识/类/源/占位/值/链接/禁用/提示 和 点击/上滑 这些结构、事件属性",
                    keyPos, keyLine
                )
                if (!ATTR_NAMES.contains(key)) fail(
                    "未知属性「$key」",
                    "结构属性：标识/类/源/替代文字/占位/值/类型/链接/禁用/提示；外观属性写进 <样式>；事件：点击/双击/长按/上滑/下滑/左滑/右滑/滑动",
                    keyPos, keyLine
                )
                skipInline()
                if (eof() || peek() != '=') {
                    if (peek() == '：' || (peek() == '=' && false)) {
                        fail("属性「$key」后面不能用中文冒号", "写成 $key=\"值\"", keyPos, keyLine)
                    }
                    fail("属性「$key」后面缺少 =", "写成 $key=\"值\"", keyPos, keyLine)
                }
                advance()
                skipInline()
                if (eof() || peek() != '"') {
                    val hint = "属性值必须用英文双引号，例如 $key=\"值\"；旧写法 $key=值; 已废弃"
                    fail("属性「$key」的值缺少英文双引号", hint, keyPos, keyLine)
                }
                advance()
                val vs = pos
                while (!eof() && peek() != '"') {
                    if (peek() == '\n') fail("属性「$key」的双引号没有闭合", "同一行写完 $key=\"值\"", keyPos, keyLine)
                    advance()
                }
                if (eof()) fail("属性「$key」的双引号没有闭合", "补上结尾的 \"", keyPos, keyLine)
                val value = content.substring(vs, pos)
                advance() // 收尾引号
                when {
                    key == "标识" -> {
                        val v = value.trim()
                        if (v.isEmpty()) fail("标识不能为空", "标识=\"面板\"", keyPos, keyLine)
                        if (!ids.add(v)) fail("标识「$v」重复了", "同一个界面里标识必须唯一", keyPos, keyLine)
                        block.name = v
                    }
                    key == "类" -> {
                        block.className = value.trim()
                        block.attrs.add(UiAttr("类", value.trim(), keyLine))
                    }
                    key in EVENT_ATTRS -> pending.add(Triple(key, value.trim(), keyLine))
                    key == "文字色" -> block.attrs.add(UiAttr("文字色", value, keyLine))
                    else -> block.attrs.add(UiAttr(key, value, keyLine))
                }
            }
            if (VOID_TAGS.contains(canon) && !selfClosed) {
                fail("标签 <$nameRaw> 是自闭合标签，必须写成 <$nameRaw … />", "例如 <图片 标识=\"背景\" 类=\"背景\" 源=\"image_25600\"/>，宽高写进 <样式> 的 .背景 { 宽: 300px; 高: 600px; }", openPos, openLine)
            }
            if (!selfClosed) parseChildren(block, nameRaw, openPos, openLine)
            for ((ev, call, evLine) in pending) {
                if (block.name.isEmpty()) fail(
                    "事件属性「$ev」需要同级 标识",
                    "先写 标识=\"按钮1\"，再写 $ev=\"函数名\"",
                    openPos, evLine
                )
                events.add(buildEvent(ev, block.name, call, evLine, openPos))
            }
            return block
        }

        private fun buildEvent(ev: String, element: String, rawCall: String, evLine: Int, at: Int): UiEvent {
            var target = rawCall.trim()
            if (target.isEmpty()) fail("事件「$ev」没有写函数名", "$ev=\"函数名\"", at, evLine)
            val placeholder = Regex("^\\*+$").matches(target)
            if (placeholder) return UiEvent(ev, element, "", true, "", evLine)
            target = target.replace(Regex("^[“\"‘']+|[”\"’']+$"), "")
            val simple = Regex("^([\\p{L}_][\\p{L}\\p{N}_]*)\\s*\\(\\s*\\)$").matchEntire(target)
            val name = simple?.groupValues?.get(1) ?: target
            if (!Regex("^[\\p{L}_][\\p{L}\\p{N}_]*$").matches(name)) fail(
                "事件「$ev」只支持函数名或函数名()",
                "例如 点击=\"开关手电筒\"；带参数的事件暂不支持，请在函数里自己取值",
                at, evLine
            )
            return UiEvent(ev, element, name, false, "", evLine)
        }

        private fun parseChildren(block: UiBlock, nameRaw: String, openPos: Int, openLine: Int) {
            val text = StringBuilder()
            while (true) {
                if (eof()) fail("标签 <$nameRaw> 没有闭合（缺少 </$nameRaw>）", "补上 </$nameRaw>", openPos, openLine)
                skipInline()
                if (starts("</")) {
                    val closeLine = line
                    val closePos = pos
                    advance(); advance()
                    skipInline()
                    val closeName = readName()
                    skipInline()
                    if (eof() || peek() != '>') fail("结束标签 </$closeName> 缺少 >", "写成 </$closeName>", closePos, closeLine)
                    advance()
                    if (closeName != nameRaw) fail(
                        "开始标签 <$nameRaw>（第 $openLine 行）和结束标签 </$closeName> 对不上",
                        "结束标签要和开始标签同名：</$nameRaw>",
                        closePos, closeLine
                    )
                    break
                }
                if (readComment()?.let { block.notes.add(it) } != null) continue
                if (peek() == '<' && styleTagAt(pos)) fail(
                    "<样式> 只能写在 #lnye 根块里",
                    "把 <样式> … </样式> 挪到 </页面> 后面、和 <页面> 平级",
                    pos, line
                )
                if (peek() == '<') { block.children.add(parseTag(nameRaw, pos, line)); continue }
                if (peek() == '{') fail(
                    "{后端 … } 只能放在 #lnye 根块里",
                    "事件统一写到界面块末尾的 {后端 点击“标识”时调用=函数名 }"
                )
                val ts = pos
                while (!eof() && peek() != '<' && peek() != '\n') advance()
                val seg = content.substring(ts, pos).trim()
                if (seg.isNotEmpty()) {
                    if (Regex("^[\\p{L}_][\\p{L}\\p{N}_]*\\s*=").containsMatchIn(seg)) {
                        fail(
                            "旧语法已废弃：标签内不能写「属性=值;」",
                            "结构属性写进开始标签：<块 标识=\"面板\" 类=\"面板\">；外观写进 <样式>；文字直接写在标签之间，例如 <标题1>08:08</标题1>",
                            ts, line
                        )
                    }
                    text.append(seg).append(' ')
                }
                if (!eof() && peek() == '\n') advance()
            }
            val t = text.toString().trim()
            if (t.isNotEmpty()) block.text = t
        }

        private fun parseBackend() {
            val backendLine = line
            advance() // {
            skipInline()
            advance(); advance() // 后端
            while (true) {
                skipBlank()
                if (readComment() != null) continue
                if (eof()) fail("{后端 … } 没有闭合（缺少 }）", "补上 }", pos, backendLine)
                if (peek() == '}') { advance(); return }
                if (peek() == ';') { advance(); continue }
                val eventLine = line
                val begin = pos
                var quote: Char? = null
                var parenDepth = 0
                while (!eof()) {
                    val c = peek()
                    if (quote != null) {
                        if ((quote == '"' || quote == '\'') && c == '\\') {
                            advance()
                            if (!eof()) advance()
                            continue
                        }
                        advance()
                        if (c == PAIR_QUOTE[quote]) quote = null
                        continue
                    }
                    if (c in LEFT_QUOTES) { quote = c; advance(); continue }
                    if (c == '(' || c == '（') { parenDepth++; advance(); continue }
                    if (c == ')' || c == '）') { if (parenDepth > 0) parenDepth--; advance(); continue }
                    if (parenDepth == 0 && (c == '\n' || c == ';' || c == '}')) break
                    advance()
                }
                val statement = trimBlank(content.substring(begin, pos))
                val event = parseEvent(statement, eventLine, "")
                    ?: fail(
                        "后端块里只能写事件",
                        "例如：点击“盒子2”时调用=函数名（只能按 标识 绑定）",
                        begin, eventLine
                    )
                if (!event.placeholder && !Regex("^[\\p{L}_][\\p{L}\\p{N}_]*\\s*(?:\\(\\s*\\))?$").matches(event.callName)) {
                    fail("事件调用只支持函数名或函数名()", "例如 点击“按钮”时调用=开关手电筒", begin, eventLine)
                }
                events.add(event)
                if (!eof() && peek() == ';') advance()
            }
        }
    }

    fun collectEvents(blocks: List<UiBlock>, out: MutableList<UiEvent> = ArrayList()): MutableList<UiEvent> {
        for (b in blocks) {
            out.addAll(b.events)
            if (b.children.isNotEmpty()) collectEvents(b.children, out)
        }
        return out
    }

    fun parse(rawContent: String, startLine: Int): UiDesc {
        val content = stripWrapper(rawContent)
        val head = content.trimStart()
        if (head.startsWith("“") || head.startsWith("\"") || head.startsWith("‘") || head.startsWith("'")) {
            throw LnyeException(
                "语法错误",
                "第 $startLine 行：旧语法已废弃：引号块 “名字 … ” 不再支持\n" +
                    "修复建议：结构写成 <块 标识=\"名字\" 类=\"名字\"></块>，外观写进 <样式> 的 .名字 { 宽: 300px; 高: 600px; }",
                startLine
            )
        }
        if (head.isNotEmpty() && !head.startsWith("<") && !head.startsWith("{")) {
            throw LnyeException(
                "语法错误",
                "第 $startLine 行：旧语法已废弃：无标签的属性块不再支持\n" +
                    "修复建议：界面内容写进 <页面>，结构写成 <块 标识=\"面板\" 类=\"面板\"></块>，外观写进 <样式>",
                startLine
            )
        }
        return HtmlParser(content, startLine).parse()
    }

    /** 容错：允许外部把整段 #lnye{ … } 直接递进来（编辑器预览/单测），只取花括号里的内容 */
    private fun stripWrapper(src: String): String {
        val t = src.trimStart()
        if (!t.startsWith("#lnye")) return src
        val open = t.indexOf('{')
        if (open < 0) return src
        var depth = 0
        var i = open
        var inString = false
        while (i < t.length) {
            val c = t[i]
            if (c == '"') inString = !inString
            if (!inString) {
                if (c == '{') depth++
                if (c == '}') {
                    depth--
                    if (depth == 0) return t.substring(open + 1, i)
                }
            }
            i++
        }
        return t.substring(open + 1)
    }

    /* ---------- 把 UiDesc 转成虚拟机里的界面表 MapV（与 JS 的 注册界面({...}) 结构一致） ---------- */

    fun eventToMap(e: UiEvent): MapV {
        val m = MapV()
        m.map["事件"] = StrV(e.event)
        m.map["元素"] = StrV(e.element)
        m.map["调用名"] = StrV(e.callName)
        m.map["表达式"] = StrV(e.callExpression)
        m.map["占位"] = BoolV(e.placeholder)
        m.map["调用"] = NullV // 真实函数引用在解释器执行 SUi 时绑定
        return m
    }

    fun eventToMapResolved(e: UiEvent, funcRef: Value?): MapV {
        val m = eventToMap(e)
        m.map["调用"] = if (e.placeholder || funcRef == null) NullV else funcRef
        return m
    }

    fun blockToMap(b: UiBlock, resolve: (String) -> Value?): MapV {
        val m = MapV()
        m.map["名"] = StrV(b.name)
        m.map["类型"] = StrV(b.tagType)
        if (b.text.isNotEmpty()) m.map["文字"] = StrV(b.text)
        if (b.notes.isNotEmpty()) m.map["备注"] = StrV(b.notes.joinToString(" / "))
        val attrs = MapV()
        for (a in b.attrs) attrs.map[a.key] = StrV(a.value)
        m.map["属性"] = attrs
        val children = ArrV()
        for (c in b.children) children.list.add(blockToMap(c, resolve))
        m.map["子"] = children
        val events = ArrV()
        for (e in b.events) events.list.add(eventToMapResolved(e, if (e.placeholder) null else resolve(e.callName)))
        m.map["事件"] = events
        return m
    }

    fun findBlock(blocks: List<Value>, name: String): MapV? {
        for (v in blocks) {
            if (v !is MapV) continue
            val nm = v.map["名"]
            if (nm is StrV && nm.v == name) return v
            val sub = v.map["子"] ?: v.map["子块"]
            if (sub is ArrV) {
                val f = findBlock(sub.list, name)
                if (f != null) return f
            }
        }
        return null
    }

    /* ---------- 可序列化 / JSON ---------- */

    fun toJson(v: Value, indent: Int = 0, level: Int = 0): String {
        val pad = "  ".repeat(level)
        val pad2 = "  ".repeat(level + 1)
        return when (v) {
            is NullV -> "null"
            is BoolV -> if (v.v) "true" else "false"
            is NumV -> numToStr(v.v)
            is StrV -> jsonStr(v.v)
            is ArrV -> {
                if (v.list.isEmpty()) "[]"
                else v.list.joinToString(",\n$pad2", "[\n$pad2", "\n$pad]") { toJson(it, indent, level + 1) }
            }
            is MapV -> {
                if (v.map.isEmpty()) "{}"
                else v.map.entries.joinToString(",\n$pad2", "{\n$pad2", "\n$pad}") { (k, vv) -> jsonStr(k) + ": " + toJson(vv, indent, level + 1) }
            }
            is BytesV -> jsonStr(textOf(v))
            is FuncV -> jsonStr("<函数>")
            is BuiltinV -> "{\"__函数__\": ${jsonStr(v.name)}}"
        }
    }

    fun jsonStr(s: String): String {
        val sb = StringBuilder("\"")
        for (c in s) {
            when (c) {
                '"' -> sb.append("\\\"")
                '\\' -> sb.append("\\\\")
                '\n' -> sb.append("\\n")
                '\r' -> sb.append("\\r")
                '\t' -> sb.append("\\t")
                else -> if (c.code < 0x20) sb.append(String.format("\\u%04x", c.code)) else sb.append(c)
            }
        }
        return sb.append('"').toString()
    }

    fun serializeForJson(v: Value, vm: Interpreter?): Value {
        // 与 JS 可序列化() 对应：事件表里的 调用(玲函数) 替换成 调用名 文本
        return when (v) {
            is ArrV -> ArrV(v.list.map { serializeForJson(it, vm) }.toMutableList())
            is MapV -> {
                val o = MapV()
                for ((k, vv) in v.map) {
                    if (k == "调用" && vv is FuncV) {
                        val nm = (v.map["调用名"] as? StrV)?.v ?: ("<函数#" + vv.id + ">")
                        o.map[k] = StrV(nm)
                    } else o.map[k] = serializeForJson(vv, vm)
                }
                o
            }
            else -> v
        }
    }

    fun exportJson(ui: MapV, vm: Interpreter?): String = toJson(serializeForJson(ui, vm))

    /* ---------- 生成可在浏览器打开的 HTML 预览（中文属性 → CSS） ---------- */

    private val ATTR_CSS = mapOf(
        "宽" to "width", "宽度" to "width",
        "高" to "height", "高度" to "height",
        "最小宽" to "min-width", "最小宽度" to "min-width",
        "最大宽" to "max-width", "最大宽度" to "max-width",
        "最小高" to "min-height", "最小高度" to "min-height",
        "最大高" to "max-height", "最大高度" to "max-height",
        "圆角" to "border-radius", "圆角半径" to "border-radius",
        "圆角左上" to "border-top-left-radius", "圆角右上" to "border-top-right-radius",
        "圆角左下" to "border-bottom-left-radius", "圆角右下" to "border-bottom-right-radius",
        "位置" to "position", "定位" to "position", "定位方式" to "position",
        "背景色" to "background-color", "背景" to "background", "背景颜色" to "background-color",
        "背景图" to "background-image", "背景图片" to "background-image",
        "边框" to "border", "边框宽" to "border-width", "边框样式" to "border-style", "边框颜色" to "border-color",
        "内边距" to "padding", "外边距" to "margin",
        "字号" to "font-size", "字体大小" to "font-size",
        "颜色" to "color", "文字颜色" to "color", "文字色" to "color",
        "显示" to "display", "透明度" to "opacity",
        "对齐" to "text-align", "水平对齐" to "text-align",
        "垂直对齐" to "align-items", "弹性方向" to "flex-direction",
        "阴影" to "box-shadow", "字重" to "font-weight", "粗体" to "font-weight",
        "斜体" to "font-style", "行高" to "line-height", "字间距" to "letter-spacing",
        "溢出" to "overflow", "层级" to "z-index",
        "左" to "left", "右" to "right", "上" to "top", "下" to "bottom",
        "宽高比" to "aspect-ratio", "对象适配" to "object-fit",
        "竖对齐" to "vertical-align", "排列" to "flex-direction", "层级" to "z-index"
    )
    /** 图片缩放：0.5 / 50 / 50% 都当成盒子尺寸的百分比，返回 CSS 值 */
    fun scaleToPercent(raw: String): String {
        val t = raw.trim()
        if (t.endsWith("%")) return t
        val n = t.toFloatOrNull() ?: return "100%"
        val pct = if (n <= 1f) n * 100f else n
        return pct.coerceIn(1f, 100f).toString().trimEnd('0').trimEnd('.') + "%"
    }

    /** 图片适配：裁剪/覆盖 → cover，完整/包含/适应 → contain，拉伸/铺满 → fill */
    fun imageFitCss(raw: String): String {
        val v = raw.trim()
        return when {
            v.contains("完整") || v.contains("包含") || v.contains("适应") || v.equals("contain", true) -> "contain"
            v.contains("拉伸") || v.contains("铺满") || v.equals("fill", true) -> "fill"
            v.contains("原始") || v.equals("none", true) -> "none"
            else -> "cover"
        }
    }

    /** 字重：细 / 100 / 200 / normal / bold 都归一成 CSS font-weight */
    fun fontWeightCss(raw: String): String {
        val s = raw.trim()
        if (s.isEmpty()) return "400"
        if (s == "细" || s == "细体" || s == "轻" || s == "细黑" || s.equals("thin", true)) return "300"
        if (s == "极细" || s == "超细") return "200"
        if (s == "粗" || s == "粗体" || s == "加粗" || s.equals("bold", true)) return "700"
        if (s == "半粗" || s == "中黑" || s == "中等" || s.equals("semibold", true)) return "600"
        if (s.equals("normal", true) || s == "常规" || s == "正常") return "400"
        val n = s.toIntOrNull()
        if (n != null && n in 100..900) return n.toString()
        return s
    }

    private val POS_VALUES = mapOf("相对" to "relative", "绝对" to "absolute", "固定" to "fixed", "静态" to "static", "粘性" to "sticky")
    private val DISPLAY_VALUES = mapOf("隐藏" to "none", "显示" to "block", "块" to "block", "弹性" to "flex", "行内" to "inline")
    private val ALIGN_VALUES = mapOf("左" to "left", "中" to "center", "中间" to "center", "右" to "right")
    private val FLOW_VALUES = mapOf("横向" to "row", "纵向" to "column")

    fun escapeHtml(s: String): String = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")

    private fun blockToHtml(block: MapV, eventMap: Map<String, MutableList<MapV>>): String {
        val styles = ArrayList<String>()
        val data = ArrayList<String>()
        var textContent = (block.map["文字"] as? StrV)?.v ?: ""
        var imgSrc = ""
        var imgW = ""
        var imgH = ""
        var imgScale = ""
        var imgFit = "cover"
        val attrs = block.map["属性"] as? MapV
        if (attrs != null) {
            for ((k, vv) in attrs.map) {
                val raw = (vv as? StrV)?.v ?: textOf(vv)
                if (k == "文字" || k == "内容" || k == "文本") { textContent = raw; continue }
                val css = ATTR_CSS[k]
                when {
                    k == "位置" || k == "定位" -> styles.add((css ?: "position") + ":" + (POS_VALUES[raw] ?: raw))
                    k == "显示" -> styles.add((css ?: "display") + ":" + (DISPLAY_VALUES[raw] ?: raw))
                    k == "透明度" -> styles.add("opacity:" + (parseOpacity(raw) ?: 1f))
                    k == "对齐" -> styles.add("text-align:" + (ALIGN_VALUES[raw] ?: raw))
                    k == "排列" -> styles.add("flex-direction:" + (FLOW_VALUES[raw] ?: raw))
                    k == "字重" -> styles.add("font-weight:" + fontWeightCss(raw))
                    k == "字间距" -> styles.add("letter-spacing:" + raw.trim())
                    k == "横向缩放" -> {
                        val n = raw.trim().toFloatOrNull()
                        styles.add("transform:scaleX(" + (if (n != null && n > 0f) n else 1f) + ")")
                        styles.add("transform-origin:center top")
                    }
                    k == "图片填充" -> imgFit = when {
                        raw.contains("完整") || raw.contains("适应") || raw.contains("contain", true) -> "contain"
                        raw.contains("拉伸") || raw.contains("fill", true) -> "fill"
                        else -> "cover"
                    }
                    k == "图片宽" -> imgW = raw.trim()
                    k == "图片高" -> imgH = raw.trim()
                    k == "图片缩放" -> imgScale = raw.trim()
                    k == "数字等宽" -> styles.add(
                        "font-variant-numeric:" + if (raw.contains("是") || raw.contains("真") || raw.equals("true", true)) "tabular-nums" else "normal"
                    )
                    k == "背景图" -> styles.add("background-image:url('" + raw + "');background-size:cover")
                    // 裁剪 / 填充 都是「图在盒子里的适配方式」，作用在内层 <img> 上，不是盒子自己的 CSS
                    k == "裁剪" || k == "填充" -> imgFit = when {
                        raw.contains("完整") || raw.contains("适应") || raw.contains("contain", true) -> "contain"
                        raw.contains("拉伸") || raw.contains("fill", true) -> "fill"
                        else -> "cover"
                    }
                    k == "源" -> imgSrc = raw.trim()
                    k == "类" || k == "样式" -> data.add("data-" + k + "=\"" + escapeHtml(raw) + "\"")
                    k == "边框" -> styles.add("border:" + raw.trim().split(Regex("\\s+")).joinToString(" ") {
                        NAMED_COLORS[it.lowercase()] ?: it
                    })
                    k == "背景色" || k == "背景颜色" || k == "背景" || k == "颜色" || k == "文字颜色" || k == "文字色" || k == "边框颜色" ->
                        styles.add((css ?: "color") + ":" + (NAMED_COLORS[raw.trim().lowercase()] ?: raw))
                    css != null -> styles.add(css + ":" + raw)
                    else -> data.add("data-" + k + "=\"" + escapeHtml(raw) + "\"")
                }
            }
        }
        val name = (block.map["名"] as? StrV)?.v ?: ""
        val own = ArrayList<MapV>()
        (block.map["事件"] as? ArrV)?.let { a -> for (x in a.list) if (x is MapV) own.add(x) }
        eventMap[name]?.let { own.addAll(it) }
        for (e in own) {
            val ph = (e.map["占位"] as? BoolV)?.v ?: false
            val target = if (ph) "（未绑定）" else ((e.map["调用名"] as? StrV)?.v ?: "")
            data.add("data-lnye-event=\"" + escapeHtml(textOf(e.map["事件"] ?: NullV) + ":" + textOf(e.map["元素"] ?: NullV) + "→" + target) + "\"")
        }
        val children = ArrayList<String>()
        (block.map["子"] as? ArrV)?.let { a -> for (c in a.list) if (c is MapV) children.add(blockToHtml(c, eventMap)) }
        val dataAttr = if (data.isNotEmpty()) " " + data.joinToString(" ") else ""
        // 图片：内层 <img> 撑满盒子；图片宽/图片高/图片缩放 控制图本身大小，居中显示
        var imgHtml = ""
        if (imgSrc.isNotEmpty()) {
            val w = imgW.ifEmpty { if (imgScale.isNotEmpty()) scaleToPercent(imgScale) else "100%" }
            val h = imgH.ifEmpty { if (imgScale.isNotEmpty()) scaleToPercent(imgScale) else "100%" }
            imgHtml = "<img class=\"lnye-img\" src=\"" + escapeHtml(imgSrc) + "\" style=\"display:block;margin:auto;width:" + w + ";height:" + h + ";object-fit:" + imgFit + "\">"
        }
        return "<div class=\"lnye-box\" data-name=\"" + escapeHtml(name) + "\"" + dataAttr + " style=\"" + styles.joinToString(";") + "\">" +
            (if (textContent.isNotEmpty()) "<span class=\"lnye-text\">" + escapeHtml(textContent) + "</span>" else "") +
            imgHtml +
            (if (children.isNotEmpty()) "\n" + children.joinToString("\n") + "\n" else "") +
            "</div>"
    }

    fun generateHtml(ui: MapV): String {
        val roots = (ui.map["根"] as? ArrV)?.list ?: emptyList()
        val events = (ui.map["事件"] as? ArrV)?.list?.filterIsInstance<MapV>() ?: emptyList()
        val eventMap = LinkedHashMap<String, MutableList<MapV>>()
        for (e in events) {
            val key = (e.map["元素"] as? StrV)?.v ?: ""
            eventMap.getOrPut(key) { ArrayList() }.add(e)
        }
        val eventList = events.joinToString("") { e ->
            val ph = (e.map["占位"] as? BoolV)?.v ?: false
            val call = if (ph) "<span class=\"unbound\">****** 未绑定</span>" else "<code>" + escapeHtml(textOf(e.map["调用名"] ?: NullV)) + "()</code>"
            "<li><b>" + escapeHtml(textOf(e.map["事件"] ?: NullV)) + "</b> 「" + escapeHtml(textOf(e.map["元素"] ?: NullV)) + "」 → " + call + "</li>"
        }
        val boxes = roots.filterIsInstance<MapV>().joinToString("\n") { blockToHtml(it, eventMap) }
        return "<!DOCTYPE html>\n<html lang=\"zh-CN\">\n<head>\n<meta charset=\"utf-8\">\n" +
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>LNYE 界面预览</title>\n<style>\n" +
            "body{margin:0;padding:24px;background:#f5f6f8;font-family:-apple-system,\"PingFang SC\",\"Microsoft YaHei\",sans-serif;color:#222;}\n" +
            "h1{font-size:18px;margin:0 0 12px;}\n" +
            ".stage{position:relative;background:#fff;border:1px dashed #d0d4dc;border-radius:12px;padding:16px;min-height:200px;}\n" +
            ".lnye-box{box-sizing:border-box;position:relative;}\n" +
            ".lnye-box[data-name]{outline:1px solid rgba(0,0,0,.06);}\n" +
            ".lnye-text{display:block;width:100%;height:100%;}\n" +
            ".panel{margin-top:16px;background:#fff;border:1px solid #e6e8ee;border-radius:12px;padding:12px 16px;}\n" +
            ".panel h2{font-size:14px;margin:0 0 8px;}\n" +
            ".panel ul{margin:0;padding-left:20px;font-size:13px;line-height:1.9;}\n" +
            ".unbound{color:#c0392b;}\n" +
            "#log{margin-top:8px;font-size:12px;color:#666;min-height:18px;}\n" +
            "</style></head>\n<body>\n" +
            "<h1>LNYE 界面预览（#lnye 引号块）</h1>\n" +
            "<div class=\"stage\" id=\"stage\">" + boxes + "</div>\n" +
            "<div class=\"panel\"><h2>后端事件绑定（" + events.size + "）</h2><ul>" + (eventList.ifEmpty { "<li>无</li>" }) + "</ul>" +
            "<div id=\"log\">点击带事件的盒子，这里会显示触发记录（浏览器预览，真实函数在玲语言虚拟机里执行）。</div></div>\n" +
            "<script>\n(function(){\n  function show(msg){var log=document.getElementById(\"log\");if(log)log.textContent=msg;console.log(msg);}\n  document.querySelectorAll(\"[data-lnye-event]\").forEach(function(el){\n    el.style.cursor=\"pointer\";\n    el.addEventListener(\"click\",function(){\n      var raw=el.getAttribute(\"data-lnye-event\")||\"\";\n      if(!/^(上滑|下滑|左滑|右滑|滑动):/.test(raw)) show(\"触发：\"+raw);\n    });\n    var sx=0,sy=0,swiping=false;\n    el.addEventListener(\"pointerdown\",function(e){sx=e.clientX;sy=e.clientY;swiping=true;});\n    el.addEventListener(\"pointerup\",function(e){\n      if(!swiping)return;swiping=false;\n      var dx=e.clientX-sx,dy=e.clientY-sy;\n      if(Math.max(Math.abs(dx),Math.abs(dy))<36)return;\n      var dir=Math.abs(dx)>Math.abs(dy)?(dx<0?\"左滑\":\"右滑\"):(dy<0?\"上滑\":\"下滑\");\n      var raw=el.getAttribute(\"data-lnye-event\")||\"\";\n      var hit=raw.split(\"|\").filter(function(part){return part.indexOf(dir+\":\")===0||part.indexOf(\"滑动:\")===0;});\n      if(hit.length) show(\"触发：\"+hit[0]);\n    });\n    el.addEventListener(\"pointercancel\",function(){swiping=false;});\n  });\n})();\n</script>\n</body>\n</html>\n"
    }
}