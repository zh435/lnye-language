package com.lnye.ide.ui

/* 选图后把图片写进源码：纯函数，便于单测。
 * 新语法里图片是 <图片 标识="…" 源="…"/>：
 * - 光标所在行已有 源="…" → 只替换引号里的路径
 * - 光标在某个开始标签里（有 < 但后面还没有 >）→ 在标签结束前补 源="…"
 * - 否则新起一行，插入一个自闭合 <图片 标识="图片N" 源="…"/>
 * 返回 (新源码, 光标新位置)。 */
object ImageInsert {
    private val SRC_RE = Regex("源\\s*=\\s*\"[^\"]*\"")
    private val ID_RE = Regex("标识\\s*=\\s*\"([^\"]+)\"")

    fun apply(code: String, cursor: Int, path: String): Pair<String, Int> {
        val pos = cursor.coerceIn(0, code.length)
        val lineStart = code.lastIndexOf('\n', (pos - 1).coerceAtLeast(0)) + 1
        val lineEnd = code.indexOf('\n', pos).let { if (it < 0) code.length else it }
        val line = code.substring(lineStart, lineEnd)

        // 1) 这一行已经有 源="…"：换掉值
        val m = SRC_RE.find(line)
        if (m != null) {
            val abs = lineStart + m.range.first
            val next = code.substring(0, abs) + "源=\"" + path + "\"" + code.substring(lineStart + m.range.last + 1)
            return next to (abs + 3 + path.length)
        }

        // 2) 光标在开始标签里（还没写 >）：把 源 塞到这一行末尾
        val lt = line.lastIndexOf('<')
        val gt = if (lt >= 0) line.indexOf('>', lt) else -1
        val closingTag = lt >= 0 && lt + 1 < line.length && line[lt + 1] == '/'
        if (lt >= 0 && !closingTag && (gt < 0 || pos <= lineStart + gt)) {
            val insertAt = if (gt < 0) lineStart + line.length else lineStart + gt
            val insert = " 源=\"" + path + "\""
            val next = code.substring(0, insertAt) + insert + code.substring(insertAt)
            return next to (insertAt + insert.length)
        }

        // 3) 新起一行，插一个自闭合图片标签
        val indent = line.takeWhile { it == ' ' || it == '\t' }
        var ident = "图片" + (ID_RE.findAll(code).count() + 1)
        while (code.contains("标识=\"$ident\"")) ident += "_"
        val tag = "<图片 标识=\"$ident\" 源=\"$path\"/>"
        val insert = "\n" + indent + tag
        val next = code.substring(0, lineEnd) + insert + code.substring(lineEnd)
        return next to (lineEnd + insert.length)
    }
}