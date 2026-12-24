package com.lnye.ide.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Image
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.lnye.ide.imageRefInProject
import com.lnye.ide.relJoin
import com.lnye.ide.relParent
import java.io.File

/* 选图后回填到编辑器：撤销快照 + 写入 图片= 行 + 光标落位。 */
fun AppState.insertImage(path: String) {
    val (next, pos) = ImageInsert.apply(code, selection.end, path)
    pushUndo(code)
    code = next
    selection = androidx.compose.ui.text.TextRange(pos)
}

private data class PEntry(val name: String, val dir: Boolean, val rel: String)

private enum class PickerRoot { WORKSPACE, ASSETS }

private val IMAGE_EXT = setOf("png", "jpg", "jpeg", "webp", "gif", "bmp")

/* 应用内图片选择器：工作区 / 内置资源两个根目录，文件夹一级一级进；
 * 也可以走系统相册/文件（SAF），选完自动拷进工作区再回填相对路径。 */
@Composable
fun ImagePickerDialog(state: AppState, p: Palette, onDismiss: () -> Unit) {
    val ctx = state.ctx
    var root by remember { mutableStateOf(PickerRoot.WORKSPACE) }
    var path by remember { mutableStateOf("") }

    fun extOf(name: String): String = name.substringAfterLast('.', "").lowercase()

    fun listEntries(): List<PEntry> {
        if (root == PickerRoot.WORKSPACE) {
            val kids = File(state.ws.dir, path).listFiles() ?: return emptyList()
            return kids.map {
                val rel = if (path.isEmpty()) it.name else "$path/${it.name}"
                PEntry(it.name, it.isDirectory, rel)
            }.filter { it.dir || extOf(it.name) in IMAGE_EXT }
                .sortedWith(compareByDescending<PEntry> { it.dir }.thenBy { it.name.lowercase() })
        }
        val list = ctx.assets.list(path) ?: return emptyList()
        return list.map { name ->
            val rel = if (path.isEmpty()) name else "$path/$name"
            val sub = try { ctx.assets.list(rel) } catch (_: Exception) { null }
            PEntry(name, sub != null, rel)
        }.filter { it.dir || extOf(it.name) in IMAGE_EXT }
            .sortedWith(compareByDescending<PEntry> { it.dir }.thenBy { it.name.lowercase() })
    }

    val sysPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        try {
            val raw = uri.lastPathSegment ?: "picked"
            val safe = raw.substringAfterLast('/').replace(Regex("[^\\w.-]"), "_")
                .ifEmpty { "picked-${System.currentTimeMillis()}.png" }
            // 导入的图片跟着项目走：放进当前 .ly 所在的文件夹（根目录项目就放工作区根）
            val dirRel = relParent(state.currentFile)
            val folder = if (dirRel.isEmpty()) state.ws.dir else File(state.ws.dir, dirRel)
            if (!folder.exists()) folder.mkdirs()
            var unique = safe
            var n = 2
            while (File(folder, unique).exists()) {
                val dot = safe.lastIndexOf('.')
                unique = if (dot > 0) safe.substring(0, dot) + "-$n" + safe.substring(dot) else "$safe-$n"
                n++
            }
            val out = File(folder, unique)
            ctx.contentResolver.openInputStream(uri)?.use { ins ->
                out.outputStream().use { o -> ins.copyTo(o) }
            }
            state.insertImage(imageRefInProject(state.currentFile, relJoin(dirRel, unique)))
            onDismiss()
        } catch (e: Exception) {
            state.toast("导入图片失败：${e.message}")
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = p.surface,
        title = { Text("选择图片", color = p.text, fontWeight = FontWeight.Bold) },
        text = {
            Column(Modifier.fillMaxWidth()) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Pill(if (root == PickerRoot.WORKSPACE) "● 工作区" else "工作区", p,
                        bg = if (root == PickerRoot.WORKSPACE) p.accent else p.surface2,
                        fg = if (root == PickerRoot.WORKSPACE) p.accentInk else p.text) {
                        root = PickerRoot.WORKSPACE; path = ""
                    }
                    Pill(if (root == PickerRoot.ASSETS) "● 内置资源" else "内置资源", p,
                        bg = if (root == PickerRoot.ASSETS) p.accent else p.surface2,
                        fg = if (root == PickerRoot.ASSETS) p.accentInk else p.text) {
                        root = PickerRoot.ASSETS; path = ""
                    }
                }
                Spacer(Modifier.height(8.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (path.isNotEmpty()) {
                        TextButton(onClick = { path = path.substringBeforeLast('/', "") }) {
                            Icon(Icons.Default.ArrowUpward, "上一级", tint = p.sub, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(2.dp))
                            Text("上一级", color = p.sub, fontSize = 12.sp)
                        }
                    }
                    Text(if (path.isEmpty()) "（根目录）" else path,
                        color = p.sub, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
                }
                val entries = remember(root, path) { listEntries() }
                Column(
                    Modifier.height(300.dp).fillMaxWidth().verticalScroll(rememberScrollState())
                ) {
                    if (entries.isEmpty()) {
                        Text("这里还没有图片文件", color = p.sub, fontSize = 13.sp,
                            modifier = Modifier.padding(vertical = 24.dp))
                    }
                    for (e in entries) {
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp))
                                .background(p.surface2)
                                .clickable {
                                    if (e.dir) { path = e.rel }
                                    else { state.insertImage(imageRefInProject(state.currentFile, e.rel)); onDismiss() }
                                }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                if (e.dir) Icons.Default.Folder else Icons.Default.Image,
                                null, tint = if (e.dir) p.design else p.sub,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(Modifier.width(10.dp))
                            Text(e.name, color = p.text, fontSize = 13.sp,
                                fontFamily = if (e.dir) FontFamily.Default else FontFamily.Monospace)
                        }
                        Spacer(Modifier.height(6.dp))
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { sysPicker.launch(arrayOf("image/*")) }) {
                Text("从相册/文件选", color = p.accent)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("取消", color = p.sub) }
        }
    )
}
