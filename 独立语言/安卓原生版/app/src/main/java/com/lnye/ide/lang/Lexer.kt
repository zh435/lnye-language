package com.lnye.ide.lang

/* 玲语言 · 词法分析器（独立版 v1.1 语义，Kotlin 移植）
   把 .ly 源码切成 token 流：关键字 / 标识符 / 数字 / 文本 / 符号 / 换行 / 结束 / 界面块。 */

class Token(val type: String, val value: String, val line: Int, val start: Int = 0, val end: Int = 0, val num: Double = 0.0) {
    fun isKw(k: String) = type == "关键字" && value == k
    fun isSym(s: String) = type == "符号" && value == s
}

object Lexer {
    val KEYWORDS = setOf(
        "定义", "常量",
        "如果", "那么", "否则如果", "否则", "结束",
        "当", "循环", "从", "到", "步长",
        "遍历", "在", "中",
        "函数", "返回", "跳出", "继续",
        "尝试", "捕获",
        "真", "假", "空",
        "与", "或", "非", "且", "并且", "或者"
    )

    private val SYMBOLS = listOf(
        "**", "==", "!=", "<=", ">=", "&&", "||",
        "+", "-", "*", "/", "%", "<", ">", "=", "(", ")", "[", "]", "{", "}", ",", ":", ".", "!"
    )
    private val OPEN = setOf("(", "[", "{")
    private val CLOSE = setOf(")", "]", "}")

    private fun isLetter(c: Char): Boolean = c == '_' || Character.isLetter(c)
    private fun isLetterDigit(c: Char): Boolean = c == '_' || c == '$' || Character.isLetterOrDigit(c)
    private fun isDigit(c: Char): Boolean = c in '0'..'9'
    private fun isHex(c: Char): Boolean = c in '0'..'9' || c in 'a'..'f' || c in 'A'..'F'

    fun lex(src0: String): List<Token> {
        val src = src0.removePrefix("\uFEFF")
        val out = ArrayList<Token>()
        val n = src.length
        var i = 0
        var line = 1
        var depth = 0

        fun add(type: String, value: String, lineNo: Int = line, start: Int = 0, end: Int = 0, num: Double = 0.0) {
            out.add(Token(type, value, lineNo, start, end, num))
        }

        while (i < n) {
            val c = src[i]
            if (c == '\n') {
                line++; i++
                if (depth == 0) {
                    val last = out.lastOrNull()
                    if (last == null || last.type != "换行") add("换行", "\n", line - 1, i - 1, i)
                }
                continue
            }
            if (c == ' ' || c == '\t' || c == '\r') { i++; continue }

            // #lnye（…）界面声明块
            if (c == '#') {
                val blk = UiDsl.extract(src, i, line)
                if (blk != null) {
                    add("界面块", blk.content, line, i, blk.endIndex + 1)
                    line = blk.endLine
                    i = blk.endIndex + 1
                    continue
                }
            }

            // 注释
            if (c == '#' || (c == '/' && i + 1 < n && src[i + 1] == '/')) {
                while (i < n && src[i] != '\n') i++
                continue
            }

            // 文本字面量（ASCII 引号 + 中文弯引号）
            if (c == '"' || c == '\'' || c == '“' || c == '‘') {
                val closeQ = when (c) { '“' -> '”'; '‘' -> '’'; else -> c }
                val startLine = line
                val st = i
                i++
                val sb = StringBuilder()
                var closed = false
                while (i < n) {
                    val d = src[i]
                    if (d == '\\') {
                        i++
                        if (i >= n) break
                        val e = src[i]
                        when (e) {
                            'n' -> sb.append('\n')
                            'r' -> sb.append('\r')
                            't' -> sb.append('\t')
                            '0' -> sb.append('\u0000')
                            '\\' -> sb.append('\\')
                            '"' -> sb.append('"')
                            '\'' -> sb.append('\'')
                            'u' -> {
                                if (i + 5 <= n) {
                                    val h = src.substring(i + 1, i + 5)
                                    if (Regex("^[0-9a-fA-F]{4}$").matches(h)) {
                                        sb.append(h.toInt(16).toChar()); i += 4
                                    } else sb.append('u')
                                } else sb.append('u')
                            }
                            else -> sb.append(e)
                        }
                        i++
                        continue
                    }
                    if (d == closeQ) { closed = true; i++; break }
                    if (d == '\n') line++
                    sb.append(d); i++
                }
                if (!closed) throw LnyeException(
                    "词法错误",
                    "第 $startLine 行开始的那段文本没有收尾：开头是「$c」，后面一直没找到配对的「$closeQ」" +
                        "（检查是不是漏了右引号，或者把中文「”」和英文 \" 弄混了）",
                    startLine
                )
                add("文本", sb.toString(), startLine, st, i)
                continue
            }

            // 十六进制数字
            if (c == '0' && i + 1 < n && (src[i + 1] == 'x' || src[i + 1] == 'X') && i + 2 < n && isHex(src[i + 2])) {
                val st = i
                i += 2
                while (i < n && isHex(src[i])) i++
                val raw = src.substring(st, i)
                val v = raw.substring(2).toLongOrNull(16)?.toDouble()
                    ?: throw LnyeException("词法错误", "第 $line 行的十六进制数字写错了：$raw", line)
                add("数字", raw, line, st, i, v)
                continue
            }
            if (isDigit(c) || (c == '.' && i + 1 < n && isDigit(src[i + 1]))) {
                val st = i
                while (i < n && isDigit(src[i])) i++
                if (i < n && src[i] == '.' && i + 1 < n && isDigit(src[i + 1])) { i++; while (i < n && isDigit(src[i])) i++ }
                if (i < n && (src[i] == 'e' || src[i] == 'E')) {
                    var j = i + 1
                    if (j < n && (src[j] == '+' || src[j] == '-')) j++
                    if (j < n && isDigit(src[j])) { i = j; while (i < n && isDigit(src[i])) i++ }
                }
                val raw = src.substring(st, i)
                val v = raw.toDoubleOrNull()
                if (v == null || !v.isFinite()) throw LnyeException("词法错误", "第 $line 行的数字写错了：$raw", line)
                add("数字", raw, line, st, i, v)
                continue
            }

            // 标识符 / 关键字（按码点消费，避免把代理对拆成两半）
            if (isLetter(c) || Character.isHighSurrogate(c)) {
                val st = i
                val cp = src.codePointAt(i)
                i += Character.charCount(cp)
                while (i < n) {
                    val cp2 = src.codePointAt(i)
                    if (cp2 == '$'.code || cp2 == '_'.code || Character.isLetterOrDigit(cp2)) i += Character.charCount(cp2) else break
                }
                val name = src.substring(st, i)
                if (name in KEYWORDS) add("关键字", name, line, st, i) else add("标识符", name, line, st, i)
                continue
            }

            // 符号
            var hit: String? = null
            for (s in SYMBOLS) if (src.startsWith(s, i)) { hit = s; break }
            if (hit != null) {
                if (hit in OPEN) depth++
                else if (hit in CLOSE) depth = maxOf(0, depth - 1)
                add("符号", hit, line, i, i + hit.length)
                i += hit.length
                continue
            }

            throw LnyeException("词法错误", "第 $line 行出现看不懂的字符：「$c」", line)
        }

        out.add(Token("结束", "<文件结尾>", line, n, n))
        return out
    }
}