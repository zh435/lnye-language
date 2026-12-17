package com.lnye.ide

import android.content.Context
import java.io.File

/* 工作区：应用私有目录 filesDir/workspace，所有 .ly 文件都放这里；首次启动拷入内置示例 */
class Workspace(private val ctx: Context) {
    val dir: File = File(ctx.filesDir, "workspace")

    fun ensureInit() {
        if (!dir.exists()) dir.mkdirs()
        // 每次启动都补齐缺失的内置示例（升级安装后新示例也能自动出现，不覆盖用户改过的同名文件）
        try {
            val assets = ctx.assets.list("samples") ?: emptyArray()
            for (name in assets) {
                val dst = File(dir, name)
                if (!dst.exists()) ctx.assets.open("samples/$name").use { ins -> dst.outputStream().use { ins.copyTo(it) } }
            }
            File(dir, ".已初始化").writeText("1")
        } catch (_: Exception) {
        }
    }

    fun list(): List<File> {
        ensureInit()
        return (dir.listFiles() ?: emptyArray()).filter { it.isFile && !it.name.startsWith(".") }
            .sortedWith(compareBy({ it.name != "你好.ly" }, { it.name }))
    }

    fun file(name: String): File = File(dir, name)

    fun read(name: String): String = try { file(name).readText(Charsets.UTF_8) } catch (e: Exception) { "" }

    fun write(name: String, content: String) { file(name).writeText(content, Charsets.UTF_8) }

    fun create(name: String, content: String = ""): String {
        var n = name.trim().ifEmpty { "新程序.ly" }
        if (!n.endsWith(".ly")) n += ".ly"
        var f = File(dir, n); var i = 2
        while (f.exists()) { n = n.removeSuffix(".ly") + "-${i}.ly"; f = File(dir, n); i++ }
        f.writeText(content, Charsets.UTF_8)
        return n
    }

    fun rename(old: String, newName0: String): String? {
        var n = newName0.trim()
        if (n.isEmpty() || n.contains("/")) return null
        if (!n.endsWith(".ly")) n += ".ly"
        if (n == old) return old
        var f = File(dir, n)
        if (f.exists()) return null
        val src = File(dir, old)
        if (!src.renameTo(f)) return null
        return n
    }

    fun delete(name: String): Boolean {
        val f = File(dir, name)
        // 内置示例删掉也没关系，提供恢复入口
        return f.delete()
    }

    fun restoreSamples(): Int {
        var count = 0
        try {
            val assets = ctx.assets.list("samples") ?: emptyArray()
            for (name in assets) {
                val dst = File(dir, name)
                if (!dst.exists()) { ctx.assets.open("samples/$name").use { ins -> dst.outputStream().use { ins.copyTo(it) } }; count++ }
            }
        } catch (_: Exception) {
        }
        return count
    }

    fun uniqueName(base: String): String {
        var n = base; var i = 2
        while (File(dir, n).exists()) { n = base.removeSuffix(".ly") + "-${i}.ly"; i++ }
        return n
    }
}

fun formatSize(bytes: Long): String = when {
    bytes < 1024 -> "$bytes B"
    bytes < 1024 * 1024 -> String.format("%.1f KB", bytes / 1024.0)
    else -> String.format("%.1f MB", bytes / (1024.0 * 1024.0))
}

fun formatDate(ms: Long): String = java.text.SimpleDateFormat("MM-dd HH:mm", java.util.Locale.CHINA).format(java.util.Date(ms))