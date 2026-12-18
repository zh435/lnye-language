package com.lnye.ide.lang

/* 玲语言 · 界面声明语法（#lnye 引号块）—— 照参考实现逐条移植
   规则：
   1. #lnye 后跳过空白必须是 ( 或 （，外层括号配对（引号内括号不计）。
   2. 每个块以左引号 “ / " 加块名开始，以单独一行的右引号 ” / " 结束；块可嵌套，靠引号配对。
   3. 块内属性行：键=值;（分号可省），值原样保留为文本。
   4. 事件行：点击“盒子2”时调用=函数名；****** 表示暂未绑定。
   5. 全角/半角括号、中文弯引号/英文直引号、#lnye 大小写都兼容。 */

private val LEFT_QUOTES = setOf('“', '"', '‘', '\'')
private val RIGHT_QUOTES = setOf('”', '"', '’', '\'')
private val PAIR_QUOTE = mapOf('“' to '”', '‘' to '’', '"' to '"', '\'' to '\'')

private fun isSpaceChar(c: Char): Boolean = c == ' ' || c == '\t' || c == '\r' || c == '\n'

class UiExtract(val content: String, val endIndex: Int, val startLine: Int, val endLine: Int)

class UiAttr(val key: String, val value: String, val line: Int)
class UiEvent(val event: String, val element: String, val callName: String, val placeholder: Boolean, val blockName: String, val line: Int)
class UiBlock(val name: String, val line: Int) {
    val attrs = ArrayList<UiAttr>()
    val events = ArrayList<UiEvent>()
    val children = ArrayList<UiBlock>()
    val notes = ArrayList<String>()
}

class UiDesc(val line: Int, val roots: List<UiBlock>, val events: List<UiEvent>)

object UiDsl {
    fun isIdentChar(c: Char): Boolean = c.isLetterOrDigit() || c == '_'

    /** 从源码 i 位置（指向 '#'）尝试提取一个 #lnye(...) 块；不是界面块返回 null。 */
    fun extract(src: String, i: Int, startLine: Int): UiExtract? {
        val n = src.length
        if (i + 5 > n) return null
        if (!src.regionMatches(i, "#lnye", 0, 5, ignoreCase = true)) return null
        if (i + 5 < n && isIdentChar(src[i + 5])) return null
        var j = i + 5
        while (j < n && isSpaceChar(src[j])) j++
        if (j >= n) return null
        val open = src[j]
        if (open != '(' && open != '（') return null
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
            if (c == '(' || c == '（') { depth++; k++; continue }
            if (c == ')' || c == '）') {
                depth--
                if (depth == 0) { end = k; break }
                k++
                continue
            }
            k++
        }
        if (end < 0) {
            throw LnyeException("词法错误", "第 $openLine 行：#lnye 界面块的括号没有闭合（缺少对应的 ) 或 ））", openLine)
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
        "^(点击|单击|点按|按下|双击|长按|点一下|点中|变化|改变|输入|选择|选中|勾选|加载|显示|隐藏|提交|确认|取消|跳转)\\s*[“\"‘']?\\s*([^”\"’'\\s时]+?)\\s*[”\"’']?\\s*时\\s*(调用|执行|触发|运行|回调|绑定)\\s*=\\s*(.*?)\\s*;?\\s*$"
    )

    private fun parseEvent(t: String, line: Int, blockNameStr: String): UiEvent? {
        val m = EVENT_RE.find(t) ?: return null
        val event = m.groupValues[1]
        val element = trimBlank(m.groupValues[2])
        var target = trimBlank(m.groupValues[4]).replace(Regex(";+\\s*$"), "")
        var placeholder = false
        var callName = ""
        if (target.isEmpty() || Regex("^\\*+$").matches(target)) {
            placeholder = true
        } else {
            target = target.replace(Regex("^[“\"‘']+|[”\"’']+$"), "")
            callName = trimBlank(target)
        }
        return UiEvent(event, element, callName, placeholder, blockNameStr, line)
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

    private fun parseBlock(lines: List<String>, start: Int, baseLine: Int, startIdx: Int): BlockResult {
        val first = trimBlank(lines[start])
        val blk = UiBlock(blockName(first), baseLine + start)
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

    fun collectEvents(blocks: List<UiBlock>, out: MutableList<UiEvent> = ArrayList()): MutableList<UiEvent> {
        for (b in blocks) {
            out.addAll(b.events)
            if (b.children.isNotEmpty()) collectEvents(b.children, out)
        }
        return out
    }

    fun parse(content: String, startLine: Int): UiDesc {
        val lines = content.split("\n")
        val roots = ArrayList<UiBlock>()
        var i = 0
        while (i < lines.size) {
            val t = trimBlank(lines[i])
            if (t.isEmpty()) { i++; continue }
            if (isBlockStart(t)) {
                val r = parseBlock(lines, i, startLine, i)
                roots.add(r.block)
                i = r.next
                continue
            }
            i++
        }
        return UiDesc(startLine, roots, collectEvents(roots))
    }

    /* ---------- 把 UiDesc 转成虚拟机里的界面表 MapV（与 JS 的 注册界面({...}) 结构一致） ---------- */

    fun eventToMap(e: UiEvent): MapV {
        val m = MapV()
        m.map["事件"] = StrV(e.event)
        m.map["元素"] = StrV(e.element)
        m.map["调用名"] = StrV(e.callName)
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
        "颜色" to "color", "文字颜色" to "color",
        "显示" to "display", "透明度" to "opacity",
        "对齐" to "text-align", "水平对齐" to "text-align",
        "垂直对齐" to "align-items", "弹性方向" to "flex-direction",
        "阴影" to "box-shadow", "字重" to "font-weight", "粗体" to "font-weight",
        "斜体" to "font-style", "行高" to "line-height", "字间距" to "letter-spacing",
        "溢出" to "overflow", "层级" to "z-index",
        "左" to "left", "右" to "right", "上" to "top", "下" to "bottom",
        "宽高比" to "aspect-ratio", "对象适配" to "object-fit"
    )
    private val POS_VALUES = mapOf("相对" to "relative", "绝对" to "absolute", "固定" to "fixed", "静态" to "static", "粘性" to "sticky")
    private val DISPLAY_VALUES = mapOf("隐藏" to "none", "显示" to "block", "块" to "block", "弹性" to "flex", "行内" to "inline")

    fun escapeHtml(s: String): String = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")

    private fun blockToHtml(block: MapV, eventMap: Map<String, MutableList<MapV>>): String {
        val styles = ArrayList<String>()
        val data = ArrayList<String>()
        var textContent = ""
        val attrs = block.map["属性"] as? MapV
        if (attrs != null) {
            for ((k, vv) in attrs.map) {
                val raw = (vv as? StrV)?.v ?: textOf(vv)
                if (k == "文字" || k == "内容" || k == "文本") { textContent = raw; continue }
                val css = ATTR_CSS[k]
                when {
                    k == "位置" || k == "定位" -> styles.add(css + ":" + (POS_VALUES[raw] ?: raw))
                    k == "显示" -> styles.add(css + ":" + (DISPLAY_VALUES[raw] ?: raw))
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
        return "<div class=\"lnye-box\" data-name=\"" + escapeHtml(name) + "\"" + dataAttr + " style=\"" + styles.joinToString(";") + "\">" +
            (if (textContent.isNotEmpty()) "<span class=\"lnye-text\">" + escapeHtml(textContent) + "</span>" else "") +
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
            "<script>\ndocument.querySelectorAll(\"[data-lnye-event]\").forEach(function(el){\n  el.style.cursor=\"pointer\";\n  el.addEventListener(\"click\",function(){\n    var msg=\"触发：\"+el.getAttribute(\"data-lnye-event\");\n    var log=document.getElementById(\"log\");\n    log.textContent=msg;\n    console.log(msg);\n  });\n});\n</script>\n</body>\n</html>\n"
    }
}