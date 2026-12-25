package com.lnye.ide.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import com.lnye.ide.lang.Lexer
import com.lnye.ide.lang.UiDsl

/* 轻量容错高亮：不抛错——写到一半的代码也能着色。
 * v1.4.07 优化：
 *  - 注释（# 与 //）整行提亮 + 斜体，和代码一眼区分
 *  - 未闭合字符串整行吃到行尾，不再二次扫描里面误伤关键字
 *  - 模块名（数学.）、函数定义名（函数 名）/ 函数调用（名(…）、数字（12px / 50%）、运算符与括号淡色
 *  - #lnye 块内分行着色：块名/属性键/=/取值/行尾注释，不再是整块一个颜色 */
object Highlighter {

    private const val OPS = "+-*/%=<>!&|"
    private val NUM_VALUE_RE = Regex("^[+-]?[0-9]+(\\.[0-9]+)?(%|px|dp|sp)?$")

    private fun isQuote(c: Char): Boolean = c == '"' || c == '\'' || c == '“' || c == '‘'
    private fun closeQuote(c: Char): Char = when (c) { '“' -> '”'; '‘' -> '’'; else -> c }

    fun highlight(src: String, p: Palette): AnnotatedString = buildAnnotatedString {
        append(src)
        val n = src.length
        var i = 0
        var expectFuncName = false

        fun mark(color: Color, s: Int, e: Int, bold: Boolean = false, italic: Boolean = false) {
            if (e > s) addStyle(
                SpanStyle(
                    color = color,
                    fontWeight = if (bold) FontWeight.Bold else null,
                    fontStyle = if (italic) FontStyle.Italic else null
                ), s, e
            )
        }

        while (i < n) {
            val c = src[i]
            if (c == '\n') { expectFuncName = false; i++; continue }
            if (c == ' ' || c == '\t' || c == '\r') { i++; continue }

            // 注释行 / #lnye 界面块
            if (c == '#') {
                if (src.regionMatches(i, "#lnye", 0, 5, ignoreCase = true) &&
                    (i + 5 >= n || !UiDsl.isIdentChar(src[i + 5]))
                ) {
                    try {
                        val blk = UiDsl.extract(src, i, 1)
                        if (blk != null) {
                            var end = blk.endIndex + 1
                            if (end > n) end = n
                            if (end <= i) end = n
                            mark(p.design, i, i + 5, bold = true)
                            uiBlock(src, i + 5, end, p)
                            i = end
                            expectFuncName = false
                            continue
                        }
                    } catch (_: Exception) {
                        // 写到一半还没闭合：也按界面块风格着色剩余内容，避免整段变成注释
                        mark(p.design, i, i + 5, bold = true)
                        uiBlock(src, i + 5, n, p)
                        i = n
                        expectFuncName = false
                        continue
                    }
                }
                var j = i
                while (j < n && src[j] != '\n') j++
                mark(p.comment, i, j, italic = true)
                i = j
                expectFuncName = false
                continue
            }
            if (c == '/' && i + 1 < n && src[i + 1] == '/') {
                var j = i
                while (j < n && src[j] != '\n') j++
                mark(p.comment, i, j, italic = true)
                i = j
                expectFuncName = false
                continue
            }

            // 字符串 / 字符：没闭合就吃到行尾，整段不再重新扫描
            if (isQuote(c)) {
                val close = closeQuote(c)
                var j = i + 1
                while (j < n) {
                    val d = src[j]
                    if (d == '\n') break
                    if ((c == '"' || c == '\'') && d == '\\' && j + 1 < n) { j += 2; continue }
                    if (d == close) { j++; break }
                    j++
                }
                mark(p.string, i, j)
                i = j
                expectFuncName = false
                continue
            }

            // 数字（12、0.5、300px、50%）
            if (c in '0'..'9') {
                var j = i
                while (j < n) {
                    val d = src[j]
                    if (d in '0'..'9' || d in 'a'..'z' || d in 'A'..'Z') { j++; continue }
                    if (d == '.' && j + 1 < n && src[j + 1] in '0'..'9') { j++; continue }
                    break
                }
                if (j < n && src[j] == '%') j++
                mark(p.number, i, j)
                i = j
                expectFuncName = false
                continue
            }

            // 标识符：关键字 / 函数名 / 模块名 / 函数调用
            if (c == '_' || Character.isLetter(c)) {
                var j = i
                while (j < n) {
                    val cp = src.codePointAt(j)
                    if (cp == '_'.code || Character.isLetterOrDigit(cp)) j += Character.charCount(cp) else break
                }
                val word = src.substring(i, j)
                var k = j
                while (k < n && (src[k] == ' ' || src[k] == '\t')) k++
                val next = if (k < n) src[k] else '\u0000'
                when {
                    word in Lexer.KEYWORDS -> {
                        mark(p.keyword, i, j)
                        expectFuncName = word == "函数"
                        i = j
                        continue
                    }
                    expectFuncName -> {
                        mark(p.accent, i, j, bold = true)
                        expectFuncName = false
                    }
                    next == '.' && word in AutoComplete.MODULES -> mark(p.design, i, j)
                    next == '(' || next == '（' -> mark(p.accent, i, j)
                }
                i = j
                expectFuncName = false
                continue
            }

            // 运算符与括号：次要色，轻一点不抢主体
            if (c in OPS || c == '(' || c == ')' || c == '（' || c == '）' ||
                c == '[' || c == ']' || c == '【' || c == '】' || c == '{' || c == '}' ||
                c == '「' || c == '」' || c == '”' || c == '’'
            ) {
                mark(p.sub, i, i + 1)
                i++
                expectFuncName = false
                continue
            }

            expectFuncName = false
            i++
        }
    }

    /** #lnye 块内着色：<标签 属性="值"> 逐段着色，标签内文本正常色 */
    private fun AnnotatedString.Builder.uiBlock(src: String, from: Int, to: Int, p: Palette) {
        fun style(c: Color, s: Int, e: Int, italic: Boolean = false) {
            if (e > s) addStyle(
                SpanStyle(color = c, fontStyle = if (italic) FontStyle.Italic else null), s, e
            )
        }
        var i = from
        while (i < to) {
            var le = src.indexOf('\n', i)
            if (le < 0 || le > to) le = to
            var s = i
            while (s < le && (src[s] == ' ' || src[s] == '\t' || src[s] == '\r')) s++
            if (s < le) {
                val first = src[s]
                val isLineComment = first == '#' || (first == '/' && s + 1 < le && src[s + 1] == '/')
                if (isLineComment) {
                    style(p.comment, s, le, italic = true)
                } else if (src.startsWith("<!--", s)) {
                    style(p.comment, s, le, italic = true)
                } else if (first == '{' || first == '}') {
                    style(p.sub, s, s + 1)
                    if (first == '{' && src.startsWith("后端", s + 1)) style(p.keyword, s + 1, s + 3)
                    var k = s + 1
                    while (k < le) {
                        if (src[k] == '#') { style(p.comment, k, le, italic = true); break }
                        k++
                    }
                } else if (!src.substring(s, le).contains('<') && !src.substring(s, le).contains('=') && src.substring(s, le).contains(':')) {
                    // <样式> 里的声明行：宽: 300px;
                    val line = src.substring(s, le)
                    val colon = line.indexOf(':')
                    if (colon > 0) {
                        style(p.design, s, s + colon)
                        style(p.sub, s + colon, s + colon + 1)
                        var vs2 = s + colon + 1
                        while (vs2 < le && src[vs2] == ' ') vs2++
                        var ve = le
                        while (ve > vs2 && (src[ve - 1] == ';' || src[ve - 1] == ' ')) ve--
                        if (ve > vs2) style(p.string, vs2, ve)
                        if (ve < le) style(p.sub, ve, le)
                    } else {
                        style(p.text, s, le)
                    }
                } else if (src.substring(s, le).contains('=') && !src.substring(s, le).contains('<')) {
                    // {后端 … } 里的事件行：点击“盒子2”时调用=函数名
                    var eq = -1
                    var k = s
                    while (k < le) { if (src[k] == '=') { eq = k; break }; k++ }
                    if (eq > s) {
                        style(p.design, s, eq)
                        var qp = s
                        while (qp < eq) {
                            if (isQuote(src[qp])) {
                                val close = closeQuote(src[qp])
                                var qe = qp + 1
                                while (qe < eq && src[qe] != close) qe++
                                val e2 = if (qe < eq) qe + 1 else qe
                                style(p.string, qp, e2)
                                qp = e2
                            } else qp++
                        }
                        style(p.sub, eq, eq + 1)
                        var vs = eq + 1
                        while (vs < le && src[vs] == ' ') vs++
                        if (vs < le) style(p.keyword, vs, le)
                    } else {
                        style(p.text, s, le)
                    }
                } else {
                    // 标签行：<标签 键="值" 键2="值2">内容</标签>
                    var k = s
                    while (k < le) {
                        val ch = src[k]
                        when {
                            ch == '<' -> {
                                style(p.sub, k, k + 1)
                                k++
                                val closing = k < le && src[k] == '/'
                                if (closing) { style(p.sub, k, k + 1); k++ }
                                val ns = k
                                while (k < le && UiDsl.isIdentChar(src[k])) k++
                                val tagName = src.substring(ns, k)
                                val known = UiDsl.TAG_ALIASES.containsKey(tagName) || tagName == "样式"
                                style(if (known || closing) p.accent else p.error, ns, k)
                            }
                            ch == '>' -> { style(p.sub, k, k + 1); k++ }
                            ch == '/' -> { style(p.sub, k, k + 1); k++ }
                            ch == '"' -> {
                                val vs = k
                                k++
                                while (k < le && src[k] != '"') k++
                                if (k < le) k++
                                style(p.string, vs, k)
                            }
                            ch == '=' -> { style(p.sub, k, k + 1); k++ }
                            ch == ' ' || ch == '\t' -> k++
                            else -> {
                                val ks = k
                                while (k < le && src[k] != ' ' && src[k] != '\t' && src[k] != '=' && src[k] != '>' && src[k] != '/') k++
                                val word = src.substring(ks, k)
                                style(if (UiDsl.ATTR_NAMES.contains(word) || UiDsl.EVENT_ATTRS.contains(word)) p.design else p.text, ks, k)
                            }
                        }
                    }
                }
            }
            i = le + 1
        }
    }
}
