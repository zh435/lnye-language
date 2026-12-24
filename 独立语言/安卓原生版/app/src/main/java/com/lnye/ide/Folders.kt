package com.lnye.ide

/* 文件夹 / 子目录路径规则（纯函数，无 Android 依赖，方便 JVM 单测）
 * 工作区里的路径统一用 "/" 分隔的相对路径，"" 表示根目录；
 * 任何情况下都不允许 ".."、隐藏段（. 开头）和非法文件名字符，防止越出工作区。 */

/** 相对路径的父目录；根目录下的文件返回 "" */
fun relParent(rel: String): String = rel.substringBeforeLast('/', "")

/** 相对路径的最后一段（文件/文件夹名） */
fun relName(rel: String): String = rel.substringAfterLast('/')

/** 拼相对路径：dir 为空则只返回 name */
fun relJoin(dir: String, name: String): String = if (dir.isEmpty()) name else "$dir/$name"

/** 规范化并校验相对路径（多级用 / 分隔）；合法返回规范串（"" 表示根目录），含 .. / 隐藏段 / 非法字符返回 null */
fun normalizeRel(rel: String): String? {
    val p = rel.replace('\\', '/').trim().trim('/')
    if (p.isEmpty()) return ""
    val parts = p.split('/')
    for (seg in parts) if (!validEntryName(seg)) return null
    return parts.joinToString("/")
}

/** 单个文件/文件夹名是否合法：非空、≤80 字、不以 . 开头、不含路径分隔符与系统保留字符 */
fun validEntryName(name: String): Boolean {
    val n = name.trim()
    if (n.isEmpty() || n.length > 80) return false
    if (n.startsWith(".")) return false
    if (n.contains('/') || n.contains('\\')) return false
    if (n.any { it in "\u0000:*?\"<>|" }) return false
    return true
}

/** 用户输入的文件夹名 → 规范名；不合法返回 null */
fun folderNameOf(input: String): String? {
    val n = input.trim()
    return if (validEntryName(n)) n else null
}

/** 用户输入的文件名 → 自动补 .ly 后的规范名；不合法返回 null */
fun fileNameOf(input: String): String? {
    var n = input.trim()
    if (n.isEmpty()) return null
    if (!n.endsWith(".ly")) n += ".ly"
    return if (validEntryName(n)) n else null
}

/** 计算文件移动到目标文件夹后的相对路径；src 或 dir 非法返回 null */
fun moveTarget(src: String, dir: String): String? {
    val s = normalizeRel(src) ?: return null
    val d = normalizeRel(dir) ?: return null
    if (s.isEmpty()) return null
    return relJoin(d, relName(s))
}

/** 是否是「我的程序」里展示的程序文件：只列 .ly，图片等资源文件不算程序 */
fun isProgramFile(name: String): Boolean = name.endsWith(".ly", ignoreCase = true)

/** 项目 .ly 里插入图片时的引用写法：
 *  图片和 .ly 在同一个文件夹 → 只写文件名（跟随项目文件夹，改文件夹名也不坏）；
 *  图片在别处（根目录 / 其他文件夹）→ 写工作区相对路径。 */
fun imageRefInProject(lyRel: String, imgRel: String): String {
    val lyDir = relParent(normalizeRel(lyRel) ?: "")
    val img = normalizeRel(imgRel) ?: return relName(imgRel)
    return if (lyDir.isNotEmpty() && relParent(img) == lyDir) relName(img) else img
}

/** 选中的图片路径 → 写进 图片= 的相对路径：图片在项目文件夹里就写文件名（相对项目文件夹），否则保持原相对路径 */
fun imageRefFor(fileRel: String, pickedRel: String): String {
    val d = relParent(normalizeRel(fileRel) ?: "")
    return if (d.isNotEmpty() && pickedRel.startsWith("$d/")) relName(pickedRel) else pickedRel
}

/** 相册/文件选来的图片名 → 安全文件名：非法字符换 _，没有图片扩展名就补 .png（应用内选图器才认得出来） */
fun safeImageName(raw: String): String {
    val base = raw.substringAfterLast('/').trim()
    var n = base.replace(Regex("[^A-Za-z0-9._-]"), "_").trim('_', '.')
    if (n.isEmpty()) n = "picked"
    val ext = if (n.contains('.')) n.substringAfterLast('.').lowercase() else ""
    if (ext !in setOf("png", "jpg", "jpeg", "webp", "gif", "bmp")) n += ".png"
    if (n.length > 80) {
        val e = n.substringAfterLast('.')
        n = n.removeSuffix(".$e").take(79 - e.length) + ".$e"
    }
    return n
}