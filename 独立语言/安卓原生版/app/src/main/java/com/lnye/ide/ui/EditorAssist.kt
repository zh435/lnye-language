package com.lnye.ide.ui

import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import com.lnye.ide.lang.Lexer

/* 编辑器智能辅助（纯逻辑，便于单测）：联想词候选 + 括号/引号自动配对
 * v1.4.07：
 *  - 联想带类别（变量/函数/关键字/模块/成员/界面属性/取值/内建），界面按类别着色
 *  - #lnye 块内：属性键补全、键= 后补值（位置/对齐/颜色/裁剪/字体/字重/斜体/显示）、
 *    点击“…” 提示盒子名、…时调用= 提示代码里定义过的函数
 *  - 注释行 / 注释里不出联想；块外不混入界面属性
 *  - 自动配对：选中文字后敲括号/引号可包裹选区；注释/字符串里不乱补；退格连删成对括号 */
object EditorAssist {

    fun isIdentChar(c: Char): Boolean = c == '_' || c == '$' || Character.isLetterOrDigit(c) || Character.isLetter(c)

    /** 光标所在词的起点、已输入前缀、以及是否处于「模块.」之后 */
    data class Ctx(val wordStart: Int, val prefix: String, val module: String?)

    fun contextAt(code: String, cursor: Int): Ctx {
        val pos = cursor.coerceIn(0, code.length)
        var s = pos
        while (s > 0 && isIdentChar(code[s - 1])) s--
        val prefix = code.substring(s, pos)
        var module: String? = null
        if (s > 0 && code[s - 1] == '.') {
            var b = s - 1
            val e = b
            while (b > 0 && isIdentChar(code[b - 1])) b--
            val m = code.substring(b, e)
            if (m in AutoComplete.MODULES) module = m
        }
        return Ctx(s, prefix, module)
    }

    enum class Kind { VAR, FUNC, KEYWORD, MODULE, MEMBER, PROP, VALUE, BUILTIN }

    data class Suggestion(val text: String, val kind: Kind)

    /** 兼容旧接口：只返回候选文字 */
    fun suggestions(code: String, cursor: Int, limit: Int = 40): List<String> =
        suggestDetailed(code, cursor, limit).map { it.text }

    /** 带类别的联想候选 */
    fun suggestDetailed(code: String, cursor: Int, limit: Int = 40): List<Suggestion> {
        val pos = cursor.coerceIn(0, code.length)
        val ctx = contextAt(code, pos)
        val prefix = ctx.prefix
        val lineBefore = code.substring(lineStartOf(code, pos), pos)
        val trimmed = lineBefore.trimStart()

        // ---------- 1) #lnye 界面块内 ----------
        val block = uiBlockRange(code, pos)
        if (block != null) {
            if (trimmed.startsWith("#") || trimmed.startsWith("//")) return emptyList()
            if (trimmed.startsWith("{") || trimmed.startsWith("}")) return emptyList()
            val first = trimmed.firstOrNull()
            if (first != null && isQuote(first)) return emptyList()          // 旧引号块已废弃，不联想
            // 标签内：<标题1 …> 补标签名；标签名后补属性名；属性="…" 补取值
            if (trimmed.startsWith("<")) {
                val gt = trimmed.lastIndexOf('>')
                val head = if (gt >= 0) trimmed.substring(0, gt) else trimmed
                if (trimmed.contains('>')) return emptyList()
                val afterLt = if (head.startsWith("</")) head.substring(2) else head.substring(1)
                val hasSpace = afterLt.any { it == ' ' || it == '\t' }
                if (!hasSpace) return filterPrefix(AutoComplete.UI_TAGS, afterLt.trim(), limit).map { Suggestion(it, Kind.PROP) }
                val trimmedLine = trimmed.trimEnd()
                if (trimmedLine.endsWith("\"")) {
                    // 属性值刚写完引号 → 提示下一个属性
                    return filterPrefix(AutoComplete.UI_PROPS, "", limit).map { Suggestion(it, Kind.PROP) }
                }
                val openQuote = head.lastIndexOf('"')
                if (openQuote > 0 && head.count { it == '"' } % 2 == 1) {
                    val before = head.substring(0, openQuote).trimEnd()
                    val key = before.substringAfterLast(' ').trimEnd('=')
                    val values: List<String> = when {
                        key in com.lnye.ide.lang.UiDsl.EVENT_ATTRS -> uiBlockNames(code, block)
                        key in AutoComplete.UI_VALUES -> AutoComplete.UI_VALUES[key]!!
                        else -> emptyList()
                    }
                    return filterPrefix(values, head.substring(openQuote + 1), limit).map { Suggestion(it, Kind.VALUE) }
                }
                if (trimmedLine.endsWith("=")) {
                    val key = trimmedLine.dropLast(1).substringAfterLast(' ').trim()
                    val values: List<String> = when {
                        key in com.lnye.ide.lang.UiDsl.EVENT_ATTRS -> uiBlockNames(code, block)
                        key in AutoComplete.UI_VALUES -> AutoComplete.UI_VALUES[key]!!
                        else -> emptyList()
                    }
                    return filterPrefix(values, "", limit).map { Suggestion(it, Kind.VALUE) }
                }
                val word = prefix
                return filterPrefix(AutoComplete.UI_PROPS, word, limit).map { Suggestion(it, Kind.PROP) }
            }
            val eq = indexOfAssign(trimmed)
            if (eq < 0) {
                if (inEventTarget(trimmed)) {
                    return filterPrefix(uiBlockNames(code, block), prefix, limit).map { Suggestion(it, Kind.VALUE) }
                }
                return filterPrefix(AutoComplete.UI_PROPS, prefix, limit).map { Suggestion(it, Kind.PROP) }
            }
            // 「键=」之后：按属性给取值候选
            val key = trimmed.substring(0, eq).trim().trim('“', '”', '"', ' ')
            val vPrefix = trimmed.substring(eq + 1).trimStart()
            val values: List<String> = when {
                key.endsWith("时调用") || key.endsWith("时执行") -> funNames(code)
                else -> AutoComplete.UI_VALUES[key] ?: emptyList()
            }
            if (values.isEmpty()) return emptyList()
            return filterPrefix(values, vPrefix, limit).map { Suggestion(it, Kind.VALUE) }
        }

        // ---------- 2) 注释行不联想 ----------
        if (trimmed.startsWith("#") || trimmed.startsWith("//")) return emptyList()

        // ---------- 3) 模块成员：数学.平 ----------
        if (ctx.module != null) {
            val members = AutoComplete.MODULES[ctx.module] ?: emptyList()
            return filterPrefix(members, prefix, limit).map { Suggestion(it, Kind.MEMBER) }
        }

        if (prefix.isEmpty()) return emptyList()

        val out = ArrayList<Suggestion>()
        val seen = HashSet<String>()
        fun push(text: String, kind: Kind) {
            if (out.size >= limit) return
            if (text == prefix || text.length <= prefix.length) return
            if (!text.startsWith(prefix, ignoreCase = true)) return
            if (seen.add(text)) out.add(Suggestion(text, kind))
        }

        // ---------- 4) 代码里定义过的变量 / 函数 / 参数优先 ----------
        val declared = LinkedHashSet<Pair<String, Kind>>()
        for (m in VAR_DEF_RE.findAll(code)) declared.add(m.groupValues[1] to Kind.VAR)
        for (m in FUN_DEF_RE.findAll(code)) declared.add(m.groupValues[1] to Kind.FUNC)
        for (m in FUN_PARAMS_RE.findAll(code)) {
            for (p in m.groupValues[1].split(',', '，')) {
                val name = p.trim().substringBefore('=').trim()
                if (PARAM_RE.matches(name)) declared.add(name to Kind.VAR)
            }
        }
        for ((t, k) in declared) push(t, k)
        // ---------- 5) 代码里出现过的其他标识符（按出现次数） ----------
        for (id in collectIdents(code)) {
            if (id in Lexer.KEYWORDS || id in AutoComplete.MODULES || id in AutoComplete.BUILTINS) continue
            push(id, Kind.VAR)
        }
        // ---------- 6) 关键字 / 模块 / 内建 ----------
        for (w in AutoComplete.KEYWORDS) push(w, Kind.KEYWORD)
        for (m in AutoComplete.MODULES.keys) push(m, Kind.MODULE)
        for (w in AutoComplete.BUILTINS) push(w, Kind.BUILTIN)
        return out
    }

    /** 点选候选：把光标前的前缀替换成候选词，返回新代码与光标位置 */
    fun applySuggestion(code: String, cursor: Int, word: String): Pair<String, Int> {
        val ctx = contextAt(code, cursor)
        val pos = cursor.coerceIn(0, code.length)
        val next = code.substring(0, ctx.wordStart) + word + code.substring(pos)
        return next to (ctx.wordStart + word.length)
    }

    /* ============================ 自动配对 ============================ */

    private val PAIRS = mapOf(
        '(' to ')', '（' to '）', '[' to ']', '【' to '】', '{' to '}', '“' to '”', '‘' to '’', '「' to '」',
        '"' to '"', '\'' to '\'',
    )
    private val CLOSERS = PAIRS.values.toSet()

    /** 括号 / 引号自动配对：
     *  - 敲左括号自动补右括号、光标停在中间；前面已有右括号不重复插；敲重复的右括号直接跳过
     *  - 选中一段文字后敲左括号/引号 → 把选区包起来，选区保留在中间
     *  - 注释和字符串里不自动配对，避免打断文字输入 */
    fun autoPair(old: String, oldSel: TextRange, new: TextFieldValue): TextFieldValue {
        if (oldSel.start != oldSel.end) {
            val a = oldSel.start.coerceIn(0, old.length)
            val b = oldSel.end.coerceIn(a, old.length)
            if (new.text.length != old.length - (b - a) + 1) return new
            val ch = new.text.getOrNull(a) ?: return new
            val close = PAIRS[ch] ?: return new
            if (ch != close && ch in CLOSERS) return new                    // 敲右括号不算包裹
            if (!new.text.startsWith(old.substring(0, a))) return new
            if (new.text.substring(a + 1) != old.substring(b)) return new
            if (inLiteralOrComment(old, a)) return new
            val inner = old.substring(a, b)
            val text = old.substring(0, a) + ch + inner + close + old.substring(b)
            return TextFieldValue(text, TextRange(a + 1, b + 1))
        }
        val s = oldSel.start.coerceIn(0, old.length)
        if (new.text.length != old.length + 1) return new               // 只处理单字符插入
        val ch = new.text.getOrNull(s) ?: return new
        if (!new.text.startsWith(old.substring(0, s)) || new.text.substring(s + 1) != old.substring(s)) return new
        if (inLiteralOrComment(old, s)) return new                      // 注释/字符串里不自动配对
        val nextChar = old.getOrNull(s)
        // VSCode 风格：界面块里行首敲 `<` 自动补成 `<>`，光标停在中间；已有 `>` 时直接跳过
        if (ch == '<' && uiBlockRange(new.text, s + 1) != null) {
            val ls = lineStartOf(old, s)
            if (old.substring(ls, s).isBlank()) {
                if (nextChar == '>') return TextFieldValue(old, TextRange(s + 1))
                val text = old.substring(0, s) + "<>" + old.substring(s)
                return TextFieldValue(text, TextRange(s + 1))
            }
        }
        if (ch == '>') {
            val closed = autoCloseTag(old, s, new)
            if (closed != null) return closed
        }
        val close = PAIRS[ch]
        if (close != null) {
            if (nextChar == close) {
                // 右括号已经有了：不重复插入，只把光标移过去
                return TextFieldValue(old, TextRange(s + 1))
            }
            val text = old.substring(0, s) + ch + close + old.substring(s)
            return TextFieldValue(text, TextRange(s + 1))
        }
        if ((ch in CLOSERS || ch == '>') && nextChar == ch) {
            // 敲的是已有的右括号/右尖括号：跳过它
            return TextFieldValue(old, TextRange(s + 1))
        }
        return new
    }

    /** VSCode 风格：在 #lnye 块里敲 `<盒子5>` 的右尖括号时，自动补上 `</盒子5>`，光标停在两标签之间。 */
    private fun autoCloseTag(old: String, s: Int, new: TextFieldValue): TextFieldValue? {
        if (uiBlockRange(old, s) == null && uiBlockRange(new.text, s + 1) == null) return null
        val lineStart = lineStartOf(old, s)
        val lt = old.lastIndexOf('<', (s - 1).coerceAtLeast(0))
        if (lt < lineStart || lt < 0) return null
        if (inLiteralOrComment(old, lt)) return null
        val raw = old.substring(lt + 1, s)
        val name = raw.trim()
        if (!Regex("[\\p{L}_][\\p{L}\\p{N}_]*").matches(name)) return null
        if (raw.any { it == '>' || it == '<' || it == '/' }) return null
        val closing = "</$name>"
        val rest = old.substring(s)
        // `<` 自动配对留下过 `>`，或者用户已在闭合标签里：都只保留一对尖括号和一套闭合标签
        val hadGt = rest.startsWith(">")
        val afterGt = if (hadGt) rest.substring(1) else rest
        if (afterGt.startsWith(closing)) {
            val completed = old.substring(0, s) + ">" + afterGt
            return TextFieldValue(completed, TextRange(s + 1))
        }
        val prefix = old.substring(0, s) + ">"
        val text = prefix + closing + afterGt
        return TextFieldValue(text, TextRange(prefix.length))
    }

    /** 退格连删成对括号：光标在 `（|）` 之间删掉左括号时，右括号一起删；不是成对情况返回 null */
    fun pairBackspace(old: String, oldSel: TextRange, new: TextFieldValue): TextFieldValue? {
        if (oldSel.start != oldSel.end) return null
        val s = oldSel.start
        if (s <= 0 || s >= old.length) return null
        if (new.text.length != old.length - 1) return null
        if (new.text != old.substring(0, s - 1) + old.substring(s)) return null
        if (PAIRS[old[s - 1]] != old[s]) return null
        val text = old.substring(0, s - 1) + old.substring(s + 1)
        return TextFieldValue(text, TextRange(s - 1))
    }

    /** 位置 pos 是否在字符串或注释里（用于自动配对判断；#lnye 块头不算注释） */
    fun inLiteralOrComment(code: String, pos: Int): Boolean {
        val p = pos.coerceIn(0, code.length)
        var i = 0
        var lineComment = false
        while (i < p) {
            val c = code[i]
            if (c == '\n') { lineComment = false; i++; continue }
            if (lineComment) { i++; continue }
            if (c == '#') {
                if (code.regionMatches(i, "#lnye", 0, 5, ignoreCase = true)) { i += 5; continue }
                lineComment = true; i++; continue
            }
            if (c == '/' && i + 1 < code.length && code[i + 1] == '/') { lineComment = true; i += 2; continue }
            if (isQuote(c)) {
                val close = closeQuote(c)
                var j = i + 1
                var closed = false
                while (j < code.length) {
                    val d = code[j]
                    if (d == '\n') break
                    if ((c == '"' || c == '\'') && d == '\\') { j += 2; continue }
                    if (d == close) { j++; closed = true; break }
                    j++
                }
                if (p > i && (if (closed) p < j else p <= j)) return true
                i = j; continue
            }
            i++
        }
        return lineComment
    }

    /* ============================ 内部工具 ============================ */

    private fun closeQuote(c: Char): Char = when (c) { '“' -> '”'; '‘' -> '’'; else -> c }

    private fun isQuote(c: Char): Boolean = c == '"' || c == '\'' || c == '“' || c == '‘'

    private fun lineStartOf(code: String, pos: Int): Int {
        val p = pos.coerceIn(0, code.length)
        if (p == 0) return 0
        return code.lastIndexOf('\n', p - 1) + 1
    }

    private fun filterPrefix(cands: List<String>, prefix: String, limit: Int): List<String> {
        val out = ArrayList<String>()
        for (c in cands) {
            if (c != prefix && c.startsWith(prefix, ignoreCase = true)) {
                out.add(c)
                if (out.size >= limit) break
            }
        }
        return out
    }

    /** 光标所在的 #lnye 块范围 [start, end)；不在块里返回 null。写到一半没闭合的块也算在块里 */
    private fun uiBlockRange(code: String, pos: Int): IntRange? {
        val n = code.length
        val p = pos.coerceIn(0, n)
        var from = 0
        while (from < n) {
            val i = code.indexOf("#lnye", from, ignoreCase = true)
            if (i < 0 || i > p) return null
            if (i + 5 < n && isIdentChar(code[i + 5])) { from = i + 5; continue }
            var k = i + 5
            while (k < n && code[k].isWhitespace()) k++
            if (k >= n) { from = i + 5; continue }
            val open = code[k]
            val braceForm = open == '{'
            if (open != '(' && open != '（' && !braceForm) { from = i + 5; continue }
            var depth = 1
            var q: Char? = null
            var m = k + 1
            while (m < n && depth > 0) {
                val c = code[m]
                if (q != null) {
                    if ((q == '"' || q == '\'') && c == '\\') { m += 2; continue }
                    if (c == closeQuote(q)) q = null
                } else if (isQuote(c)) {
                    q = c
                } else if ((!braceForm && (c == '(' || c == '（')) || (braceForm && c == '{')) {
                    depth++
                } else if ((!braceForm && (c == ')' || c == '）')) || (braceForm && c == '}')) {
                    depth--
                }
                m++
            }
            val end = m
            val closed = depth == 0
            // 光标正好停在文末：块已闭合算块外，写到一半没闭合的块仍算块内
            if (p in i until end || (p == end && !closed)) return i until end
            from = end
        }
        return null
    }

    /** 当前 #lnye 块里所有 标识="…" 的值（事件只能按标识绑定） */
    private fun uiBlockNames(code: String, block: IntRange): List<String> {
        val text = code.substring(block.first, block.last + 1)
        val out = LinkedHashSet<String>()
        for (m in ID_ATTR_RE.findAll(text)) {
            val name = m.groupValues[1].trim()
            if (name.isNotEmpty()) out.add(name)
        }
        return out.toList()
    }

    /** 行首是事件名、引号还没闭合 → 正在选盒子名 */
    private fun inEventTarget(trimmed: String): Boolean {
        val hasEvent = listOf("点击", "长按", "双击", "上滑", "下滑", "左滑", "右滑", "滑动").any { trimmed.startsWith(it) }
        if (!hasEvent) return false
        if (trimmed.contains("时调用") || trimmed.contains("时执行")) return false
        val cnOpens = trimmed.count { it == '“' || it == '‘' }
        val cnCloses = trimmed.count { it == '”' || it == '’' }
        if (cnOpens > cnCloses) return true
        return trimmed.count { it == '"' } % 2 == 1
    }

    /** 行里第一个不在引号内的 '='，没有返回 -1 */
    private fun indexOfAssign(s: String): Int {
        var q: Char? = null
        for (i in s.indices) {
            val c = s[i]
            if (q != null) { if (c == closeQuote(q)) q = null }
            else if (isQuote(c)) q = c
            else if (c == '=') return i
        }
        return -1
    }

    private val VAR_DEF_RE = Regex("(?:定义|常量)[ \\t]+([\\p{L}_][\\p{L}0-9_]*)")
    private val FUN_DEF_RE = Regex("函数[ \\t]+([\\p{L}_][\\p{L}0-9_]*)")
    private val FUN_PARAMS_RE = Regex("函数[ \\t]+[\\p{L}_][\\p{L}0-9_]*[ \\t]*[(（]([^)）\\n]*)[)）]")
    private val PARAM_RE = Regex("^[\\p{L}_][\\p{L}0-9_]*$")
    private val BLOCK_NAME_RE = Regex("(?m)^[ \\t]*[“\"‘']([^\\n”\"’']+?)[ \\t]*[”\"’']?[ \\t]*$")
    private val ID_ATTR_RE = Regex("标识\\s*=\\s*\"([^\"\\n]+)\"")

    private fun funNames(code: String): List<String> =
        FUN_DEF_RE.findAll(code).map { it.groupValues[1] }.distinct().toList()

    /** 跳过注释、字符串、#lnye 块后统计代码里的标识符，按出现次数排序 */
    private fun collectIdents(code: String): List<String> {
        val counts = LinkedHashMap<String, Int>()
        val n = code.length
        var i = 0
        while (i < n) {
            val c = code[i]
            if (c == '#') {
                if (code.regionMatches(i, "#lnye", 0, 5, ignoreCase = true)) {
                    val r = uiBlockRange(code, i)
                    i = if (r != null) r.last + 1 else i + 5
                    continue
                }
                while (i < n && code[i] != '\n') i++
                continue
            }
            if (c == '/' && i + 1 < n && code[i + 1] == '/') {
                while (i < n && code[i] != '\n') i++
                continue
            }
            if (isQuote(c)) {
                val close = closeQuote(c)
                i++
                while (i < n && code[i] != '\n') {
                    if ((c == '"' || c == '\'') && code[i] == '\\') { i += 2; continue }
                    if (code[i] == close) { i++; break }
                    i++
                }
                continue
            }
            if (c == '_' || Character.isLetter(c)) {
                var j = i
                while (j < n) {
                    val cp = code.codePointAt(j)
                    if (cp == '_'.code || Character.isLetterOrDigit(cp)) j += Character.charCount(cp) else break
                }
                val w = code.substring(i, j)
                counts[w] = (counts[w] ?: 0) + 1
                i = j
                continue
            }
            i++
        }
        return counts.entries
            .sortedWith(compareByDescending<Map.Entry<String, Int>> { it.value }.thenBy { it.key })
            .map { it.key }
    }
}