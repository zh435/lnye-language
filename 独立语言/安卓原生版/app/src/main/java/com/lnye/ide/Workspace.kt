package com.lnye.ide

import android.content.Context
import java.io.File

/* 工作区：应用私有目录 filesDir/workspace，所有 .ly 文件都放这里；首次启动拷入内置示例 */
class Workspace(private val ctx: Context) {
    val dir: File = File(ctx.filesDir, "workspace")

    /** 记录每个官方示例写入时的内容哈希：哈希没变 = 用户没改过，升级时可以放心刷新成新版 */
    private fun manifestFile(): File = File(dir, ".samples.manifest")

    private fun sha256(text: String): String {
        val md = java.security.MessageDigest.getInstance("SHA-256")
        val bytes = md.digest(text.toByteArray(Charsets.UTF_8))
        val sb = StringBuilder()
        for (b in bytes) sb.append(String.format("%02x", b))
        return sb.toString()
    }

    private fun readManifest(): MutableMap<String, String> {
        val m = LinkedHashMap<String, String>()
        try {
            for (line in manifestFile().readLines()) {
                val i = line.indexOf('\t')
                if (i > 0) m[line.substring(0, i)] = line.substring(i + 1)
            }
        } catch (_: Exception) {
        }
        return m
    }

    private fun writeManifest(m: Map<String, String>) {
        try {
            manifestFile().writeText(m.entries.joinToString("\n") { "${it.key}\t${it.value}" }, Charsets.UTF_8)
        } catch (_: Exception) {
        }
    }

    private fun assetText(name: String): String =
        ctx.assets.open("samples/$name").use { it.readBytes().toString(Charsets.UTF_8) }

    fun ensureInit() {
        if (!dir.exists()) dir.mkdirs()
        // 放行官方示例的最新版本：
        //   1) 文件不存在 → 拷入
        //   2) 文件存在且「用户没改过」（哈希 == 上次写入的哈希，或 == 历史官方版本的哈希）→ 刷新成新版
        //   3) 用户改过 → 原样保留，不覆盖
        try {
            val assets = ctx.assets.list("samples") ?: emptyArray()
            val man = readManifest()
            var changed = false
            for (name in assets) {
                val dst = File(dir, name)
                val official = assetText(name)
                val offHash = sha256(official)
                if (!dst.exists()) {
                    dst.writeText(official, Charsets.UTF_8)
                    man[name] = offHash; changed = true
                    continue
                }
                val cur = try { dst.readText(Charsets.UTF_8) } catch (_: Exception) { "" }
                if (cur == official) { if (man[name] != offHash) { man[name] = offHash; changed = true }; continue }
                val curHash = sha256(cur)
                val untouched = man[name] == curHash || (man[name] == null && LegacySamples.HASHES[name]?.contains(curHash) == true)
                if (untouched) {
                    dst.writeText(official, Charsets.UTF_8)
                    man[name] = offHash; changed = true
                }
            }
            if (changed || !manifestFile().exists()) writeManifest(man)
            File(dir, ".已初始化").writeText("1")
        } catch (_: Exception) {
        }
    }

    /** 根目录下的文件（保留旧接口：首页根目录） */
    fun list(): List<File> = listIn("")

    /** 指定目录下的程序文件（直接子级，不递归，忽略隐藏项；只列 .ly，图片等资源不显示成程序） */
    fun listIn(relDir: String = ""): List<File> {
        ensureInit()
        val d = dirOf(relDir) ?: return emptyList()
        return (d.listFiles() ?: emptyArray()).filter { it.isFile && !it.name.startsWith(".") && isProgramFile(it.name) }
            .sortedWith(compareBy({ it.name != "你好.ly" }, { it.name }))
    }

    /** 指定目录下的子文件夹（直接子级，按名字排序，忽略隐藏项） */
    fun listDirs(relDir: String = ""): List<File> {
        ensureInit()
        val d = dirOf(relDir) ?: return emptyList()
        return (d.listFiles() ?: emptyArray()).filter { it.isDirectory && !it.name.startsWith(".") }
            .sortedBy { it.name }
    }

    /** relDir 对应的目录 File；路径不合法返回 null，"" 返回工作区根目录 */
    private fun dirOf(relDir: String): File? {
        val n = normalizeRel(relDir) ?: return null
        val d = if (n.isEmpty()) dir else File(dir, n)
        return if (d.isDirectory) d else null
    }

    /** 文件在工作区里的相对路径（统一 / 分隔） */
    fun relPath(f: File): String = f.relativeTo(dir).path.replace('\\', '/')

    fun file(name: String): File = File(dir, name)

    fun read(name: String): String = try { file(name).readText(Charsets.UTF_8) } catch (e: Exception) { "" }

    fun write(name: String, content: String) { file(name).writeText(content, Charsets.UTF_8) }

    /** 新建程序；name0 可带子目录前缀（如 "文件夹/新程序.ly"），所在目录不存在会自动建 */
    fun create(name0: String, content: String = ""): String {
        val raw = name0.trim().ifEmpty { "新程序.ly" }
        val parent = normalizeRel(relParent(raw)) ?: ""
        val base = fileNameOf(relName(raw)) ?: "新程序.ly"
        var n = relJoin(parent, base); var i = 2
        while (File(dir, n).exists()) { n = relJoin(parent, base.removeSuffix(".ly") + "-${i}.ly"); i++ }
        val f = File(dir, n)
        f.parentFile?.let { if (!it.exists()) it.mkdirs() }
        f.writeText(content, Charsets.UTF_8)
        return n
    }

    /** 重命名文件：old 为相对路径；newName0 只写新文件名（留在原文件夹里），成功返回新相对路径 */
    fun rename(old: String, newName0: String): String? {
        val oldRel = normalizeRel(old) ?: return null
        if (oldRel.isEmpty()) return null
        val newName = newName0.trim()
        if (newName.contains('/') || newName.contains('\\')) return null
        val name = fileNameOf(newName) ?: return null
        val newRel = relJoin(relParent(oldRel), name)
        if (newRel == oldRel) return oldRel
        val dst = File(dir, newRel)
        if (dst.exists()) return null
        val src = File(dir, oldRel)
        if (!src.isFile || !src.renameTo(dst)) return null
        return newRel
    }

    fun delete(name: String): Boolean {
        val n = normalizeRel(name) ?: return false
        if (n.isEmpty()) return false
        // 内置示例删掉也没关系，提供恢复入口
        return File(dir, n).delete()
    }

    /* ---------- 文件夹 / 子目录 ---------- */

    /** 把文件移动到目标文件夹；成功返回新相对路径，不是文件 / 目录不存在 / 重名返回 null */
    fun move(srcRel: String, dirRel: String): String? {
        val target = moveTarget(srcRel, dirRel) ?: return null
        val src = normalizeRel(srcRel) ?: return null
        val dir = normalizeRel(dirRel) ?: return null
        val srcFile = File(this.dir, src)
        if (!srcFile.isFile) return null
        val dirFile = if (dir.isEmpty()) this.dir else File(this.dir, dir)
        if (!dirFile.isDirectory) return null
        if (relParent(src) == dir) return src          // 本来就在目标文件夹里
        val dst = File(this.dir, target)
        if (dst.exists()) return null
        return if (srcFile.renameTo(dst)) target else null
    }

    /** 在 relDir 下新建文件夹；成功返回相对路径，重名或名字不合法返回 null */
    fun createFolder(relDir: String, name0: String): String? {
        ensureInit()
        val parent = normalizeRel(relDir) ?: return null
        val name = folderNameOf(name0) ?: return null
        val p = if (parent.isEmpty()) dir else File(dir, parent)
        if (!p.isDirectory) return null
        val f = File(p, name)
        if (f.exists()) return null
        return if (f.mkdirs() || f.isDirectory) relJoin(parent, name) else null
    }

    /** 在 dirRel 下给新文件起一个不重名的名字（重名加 -2、-3…），只返回文件名；dirRel 非法时按根目录处理 */
    fun uniqueNameIn(dirRel: String, name0: String): String {
        val d = normalizeRel(dirRel) ?: ""
        val folder = if (d.isEmpty()) dir else File(dir, d)
        val ext = if (name0.contains('.')) "." + name0.substringAfterLast('.') else ""
        val stem = if (ext.isEmpty()) name0 else name0.removeSuffix(ext)
        var n = name0; var i = 2
        while (File(folder, n).exists()) { n = "$stem-$i$ext"; i++ }
        return n
    }

    /** 重命名文件夹（只改当前层名字，不移动）；成功返回新相对路径 */
    fun renameFolder(relDir: String, newName0: String): String? {
        val oldRel = normalizeRel(relDir) ?: return null
        if (oldRel.isEmpty()) return null
        val newName = newName0.trim()
        if (newName.contains('/') || newName.contains('\\')) return null
        val name = folderNameOf(newName) ?: return null
        val newRel = relJoin(relParent(oldRel), name)
        if (newRel == oldRel) return oldRel
        val src = File(dir, oldRel)
        if (!src.isDirectory) return null
        val dst = File(dir, newRel)
        if (dst.exists()) return null
        return if (src.renameTo(dst)) newRel else null
    }

    /** 文件夹里的文件总数（递归含子目录，忽略隐藏项） */
    fun countFiles(relDir: String): Int {
        val d = dirOf(relDir) ?: return 0
        var n = 0
        d.walkTopDown().forEach { if (it.isFile && !it.name.startsWith(".")) n++ }
        return n
    }

    /** 递归删除文件夹（含里面的所有文件和子文件夹），返回删掉的文件数；失败返回 -1 */
    fun deleteFolder(relDir: String): Int {
        val n = normalizeRel(relDir) ?: return -1
        if (n.isEmpty()) return -1
        val d = File(dir, n)
        if (!d.isDirectory) return -1
        try { if (d.canonicalPath == dir.canonicalPath) return -1 } catch (_: Exception) { return -1 }
        val cnt = countFiles(n)
        return if (d.deleteRecursively()) cnt else -1
    }

    /** 在整个工作区（含所有子文件夹）递归搜文件名包含 query 的文件，返回相对路径列表 */
    fun search(query: String, limit: Int = 200): List<String> {
        ensureInit()
        val q = query.trim()
        if (q.isEmpty()) return emptyList()
        val out = ArrayList<String>()
        fun walk(d: File) {
            val kids = (d.listFiles() ?: return).sortedBy { it.name }
            for (k in kids) {
                if (out.size >= limit) return
                if (k.name.startsWith(".")) continue
                if (k.isDirectory) walk(k)
                else if (isProgramFile(k.name) && k.name.contains(q, ignoreCase = true)) out.add(relPath(k))
            }
        }
        walk(dir)
        return out
    }

    /** 恢复全部示例：用官方版覆盖同名内置示例（用户自己改过的也会被还原） */
    fun restoreSamples(): Int {
        var count = 0
        try {
            val assets = ctx.assets.list("samples") ?: emptyArray()
            val man = readManifest()
            for (name in assets) {
                val official = assetText(name)
                File(dir, name).writeText(official, Charsets.UTF_8)
                man[name] = sha256(official)
                count++
            }
            writeManifest(man)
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