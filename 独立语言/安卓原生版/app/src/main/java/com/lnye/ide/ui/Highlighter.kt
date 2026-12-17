package com.lnye.ide.ui

import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import com.lnye.ide.lang.Lexer
import com.lnye.ide.lang.UiDsl

/* 轻量容错高亮：不抛错——写到一半的代码也能着色（注释 / 文本 / 数字 / 关键字 / #lnye 界面块） */
object Highlighter {
    private val QUOTES = setOf('"', '\'', '“', '‘')

    fun highlight(src: String, p: Palette): AnnotatedString = buildAnnotatedString {
        append(src)
        val n = src.length
        var i = 0
        fun mark(color: androidx.compose.ui.graphics.Color, s: Int, e: Int) {
            if (e > s) addStyle(SpanStyle(color = color), s, e)
        }
        while (i < n) {
            val c = src[i]
            if (c == '\n') { i++; continue }
            if (c == '#') {
                // #lnye 界面块：整块按「设计」色显示
                if (i + 5 <= n && src.regionMatches(i, "#lnye", 0, 5, ignoreCase = true)) {
                    try {
                        val blk = UiDsl.extract(src, i, 1)
                        if (blk != null) {
                            var end = blk.endIndex + 1
                            if (end > n) end = n
                            mark(p.design, i, end)
                            i = end
                            continue
                        }
                    } catch (_: Exception) {
                    }
                }
                var j = i
                while (j < n && src[j] != '\n') j++
                mark(p.comment, i, j); i = j; continue
            }
            if (c == '/' && i + 1 < n && src[i + 1] == '/') {
                var j = i
                while (j < n && src[j] != '\n') j++
                mark(p.comment, i, j); i = j; continue
            }
            if (c in QUOTES) {
                val close = when (c) { '“' -> '”'; '‘' -> '’'; else -> c }
                var j = i + 1
                var closed = false
                while (j < n) {
                    val d = src[j]
                    if (d == '\\' && (c == '"' || c == '\'') && j + 1 < n) { j += 2; continue }
                    if (d == close) { j++; closed = true; break }
                    if (d == '\n') break
                    j++
                }
                mark(p.string, i, j)
                i = if (closed) j else i + 1
                continue
            }
            if (c in '0'..'9') {
                var j = i
                while (j < n && (src[j].isLetterOrDigit() || src[j] == '.')) j++
                mark(p.number, i, j); i = j; continue
            }
            if (c == '_' || Character.isLetter(c)) {
                var j = i
                while (j < n) {
                    val cp = src.codePointAt(j)
                    if (cp == '$'.code || cp == '_'.code || Character.isLetterOrDigit(cp)) j += Character.charCount(cp) else break
                }
                val word = src.substring(i, j)
                if (word in Lexer.KEYWORDS) mark(p.keyword, i, j)
                i = j; continue
            }
            i++
        }
    }
}