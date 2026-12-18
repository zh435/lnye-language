package com.lnye.ide.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import com.lnye.ide.lang.ArrV
import com.lnye.ide.lang.MapV
import com.lnye.ide.lang.StrV
import com.lnye.ide.lang.UiRuntime

/* #lnye 界面块的「原生渲染器」：把界面描述表 MapV 直接画成 Compose 树（不走 WebView / HTML）
   支持 宽/高/圆角/位置(相对·绝对·固定)/左·上/背景色/边框/内边距/字号/颜色/文字颜色/字重/斜体/对齐/透明度/显示/文字 等属性；
   带后端事件绑定的盒子可点击 → 触发玲语言事件函数。 */

private val NAMED_COLORS = mapOf(
    // 中文命名（值与既有色板对齐）
    "白" to "#FFFFFF", "白色" to "#FFFFFF", "黑" to "#121212", "黑色" to "#121212",
    "红" to "#E53935", "红色" to "#E53935", "绿" to "#2E9E5B", "绿色" to "#2E9E5B",
    "蓝" to "#1E88E5", "蓝色" to "#1E88E5", "黄" to "#FDD835", "黄色" to "#FDD835",
    "橙" to "#FB8C00", "橙色" to "#FB8C00", "灰" to "#9E9E9E", "灰色" to "#9E9E9E",
    "粉" to "#F48FB1", "粉色" to "#F48FB1", "紫" to "#8E24AA", "紫色" to "#8E24AA",
    "青" to "#00BCD4", "青色" to "#00BCD4", "透明" to "#00000000",
    // 英文颜色名（统一小写匹配；值与既有中文色对齐）
    "black" to "#121212", "white" to "#FFFFFF", "red" to "#E53935", "green" to "#2E9E5B",
    "blue" to "#1E88E5", "yellow" to "#FDD835", "orange" to "#FB8C00",
    "gray" to "#9E9E9E", "grey" to "#9E9E9E", "pink" to "#F48FB1", "purple" to "#8E24AA",
    "cyan" to "#00BCD4", "transparent" to "#00000000",
    "silver" to "#C0C0C0", "maroon" to "#800000", "olive" to "#808000", "lime" to "#32CD32",
    "teal" to "#008080", "navy" to "#1E3A8A", "brown" to "#8B4513", "gold" to "#FFD700",
    "indigo" to "#3F51B5", "magenta" to "#FF00FF", "violet" to "#8E24AA"
)

fun parseUiColor(raw: String?, p: Palette): Color? {
    if (raw == null) return null
    var s = raw.trim().lowercase()
    if (s.isEmpty()) return null
    NAMED_COLORS[s]?.let { s = it }
    if (s.startsWith("#")) {
        val hex = s.substring(1)
        return try {
            when (hex.length) {
                3 -> Color(("FF" + hex.map { "$it$it" }.joinToString("")).toLong(16))
                6 -> Color(("FF$hex").toLong(16))
                8 -> Color(hex.toLong(16))
                else -> null
            }
        } catch (e: Exception) { null }
    }
    val m = Regex("rgba?\\(([^)]+)\\)").find(s)
    if (m != null) {
        val parts = m.groupValues[1].split(",").map { it.trim().toFloatOrNull() ?: 0f }
        return if (parts.size >= 3) {
            val a = if (parts.size >= 4) parts[3].coerceIn(0f, 1f) else 1f
            Color(parts[0].coerceIn(0f, 255f) / 255f, parts[1].coerceIn(0f, 255f) / 255f, parts[2].coerceIn(0f, 255f) / 255f, a)
        } else null
    }
    return when (s) {
        "主色", "强调色" -> p.accent
        "背景" -> p.bg
        "表面" -> p.surface
        "文字" -> p.text
        "次要" -> p.sub
        else -> null
    }
}

fun parsePx(raw: String?): Float? {
    if (raw == null) return null
    val s = raw.trim().lowercase().removeSuffix("px").removeSuffix("dp").trim()
    return s.toFloatOrNull()
}

@Composable
fun UiRenderer(ui: MapV, p: Palette, modifier: Modifier = Modifier, onEvent: (String, String) -> Unit) {
    val roots = remember(ui) { (ui.map["根"] as? ArrV)?.list?.filterIsInstance<MapV>() ?: emptyList() }
    Box(modifier.background(p.surface)) {
        for (b in roots) BlockView(ui, b, p, onEvent, isRoot = true)
    }
}

@Composable
private fun BlockView(ui: MapV, block: MapV, p: Palette, onEvent: (String, String) -> Unit, isRoot: Boolean, parentW: Float = -1f, parentH: Float = -1f) {
    val attrs = (block.map["属性"] as? MapV)?.map ?: emptyMap()
    fun a(key: String): String? = (attrs[key] as? StrV)?.v
    val name = (block.map["名"] as? StrV)?.v ?: ""
    val children = (block.map["子"] as? ArrV)?.list?.filterIsInstance<MapV>() ?: emptyList()

    val display = a("显示")?.trim()
    if (display == "隐藏" || display == "none") return

    val text = a("文字") ?: a("内容") ?: a("文本") ?: ""
    val imageSrc = (a("图片") ?: a("图像") ?: a("图片地址"))?.trim().orEmpty()
    val pos = (a("位置") ?: a("定位") ?: a("定位方式"))?.trim() ?: ""
    val isAbs = pos == "绝对" || pos == "absolute"
    val isFixed = pos == "固定" || pos == "fixed"

    val w = parsePx(a("宽") ?: a("宽度"))
    val h = parsePx(a("高") ?: a("高度"))
    val radius = parsePx(a("圆角") ?: a("圆角半径")) ?: 0f
    val pad = parsePx(a("内边距")) ?: 0f
    val bg = parseUiColor(a("背景色") ?: a("背景") ?: a("背景颜色"), p)
    val fg = parseUiColor(a("颜色") ?: a("文字颜色"), p) ?: p.text
    val fsize = parsePx(a("字号") ?: a("字体大小")) ?: 14f
    val alphaV = parsePx(a("透明度"))?.let { if (it > 1f) it / 100f else it }?.coerceIn(0.05f, 1f) ?: 1f
    val bold = (a("字重") ?: a("粗体"))?.let { it.contains("粗") || it.contains("bold") || it == "700" || it == "800" || it == "900" } ?: false
    val italic = (a("斜体"))?.let { it == "真" || it == "是" || it.contains("italic") } ?: false
    val alignRaw = (a("对齐") ?: a("水平对齐"))?.trim() ?: ""
    val textAlign = when {
        alignRaw.contains("中") || alignRaw == "center" -> TextAlign.Center
        alignRaw.contains("右") || alignRaw == "right" -> TextAlign.End
        else -> TextAlign.Start
    }
    val boxAlign = when {
        alignRaw.contains("中") || alignRaw == "center" -> Alignment.Center
        alignRaw.contains("右") || alignRaw == "right" -> Alignment.CenterEnd
        else -> Alignment.TopStart
    }
    // 边框："1px solid #333" / "2px #1FD6A6" / "1"（默认 1px 次要色）
    val borderRaw = a("边框")
    var borderW: Float? = parsePx(a("边框宽"))
    var borderColor: Color? = parseUiColor(a("边框颜色"), p)
    if (borderRaw != null) {
        val parts = borderRaw.trim().split(Regex("\\s+"))
        for (part in parts) {
            val px = parsePx(part)
            if (px != null) borderW = px else parseUiColor(part, p)?.let { borderColor = it }
        }
        if (borderW == null) borderW = 1f
    }

    val boundClick = remember(ui, name) { name.isNotEmpty() && UiRuntime.hasBoundEvent(ui, name) }

    val leftV = parsePx(a("左") ?: a("左边"))
    val rightV = parsePx(a("右") ?: a("右边"))
    val topV = parsePx(a("上") ?: a("上边"))
    val bottomV = parsePx(a("下") ?: a("下边"))
    var selfW by remember { mutableStateOf(0) }
    var selfH by remember { mutableStateOf(0) }
    val density = LocalDensity.current.density
    var m: Modifier = Modifier
    if (isRoot) {
        m = m.offset(x = (leftV ?: 0f).dp, y = (topV ?: 0f).dp)
    } else if (isAbs) {
        val x = when {
            leftV != null -> leftV
            rightV != null && parentW > 0f -> (parentW - rightV - (w ?: 0f)).coerceAtLeast(0f)
            else -> 0f
        }
        val y = when {
            topV != null -> topV
            bottomV != null && parentH > 0f -> (parentH - bottomV - (h ?: 0f)).coerceAtLeast(0f)
            else -> 0f
        }
        m = m.offset(x = x.dp, y = y.dp)
    }
    if (w != null) m = m.width(w.dp)
    if (h != null) m = m.height(h.dp)
    if (radius > 0f) m = m.clip(RoundedCornerShape(radius.dp))
    if (bg != null) m = m.background(bg)
    val bw = borderW
    if (bw != null && bw > 0f) {
        val bc = borderColor ?: p.border
        m = m.border(bw.dp, bc, RoundedCornerShape(radius.dp))
    }
    if (pad > 0f) m = m.padding(pad.dp)
    if (alphaV < 1f) m = m.alpha(alphaV)
    if (boundClick) m = m.clickable { onEvent(name, "点击") }

    val flowChildren = children.filter { !isAbsChild(it) }
    val absChildren = children.filter { isAbsChild(it) }

    val childParentW = w ?: (if (selfW > 0) selfW / density else parentW)
    val childParentH = h ?: (if (selfH > 0) selfH / density else parentH)

    Box(modifier = m.onSizeChanged { size ->
        if (selfW != size.width) selfW = size.width
        if (selfH != size.height) selfH = size.height
    }, contentAlignment = boxAlign) {
        if (imageSrc.isNotEmpty()) {
            UiImage(imageSrc, a("裁剪") ?: a("填充"), Modifier.fillMaxSize())
        }
        if (text.isNotEmpty()) {
            Text(
                text = text,
                color = fg,
                fontSize = fsize.sp,
                fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal,
                fontStyle = if (italic) FontStyle.Italic else FontStyle.Normal,
                textAlign = textAlign,
                modifier = Modifier.fillMaxSize()
            )
        }
        // 子块：普通流按 Column 竖排，位置=绝对的用 offset 叠在父盒子上
        if (flowChildren.isNotEmpty()) {
            androidx.compose.foundation.layout.Column { for (c in flowChildren) BlockView(ui, c, p, onEvent, isRoot = false, parentW = childParentW, parentH = childParentH) }
        }
        for (c in absChildren) BlockView(ui, c, p, onEvent, isRoot = false, parentW = childParentW, parentH = childParentH)
    }
}

private fun isAbsChild(c: MapV): Boolean {
    val attrs = (c.map["属性"] as? MapV)?.map ?: return false
    val pos = ((attrs["位置"] ?: attrs["定位"]) as? StrV)?.v?.trim() ?: return false
    return pos == "绝对" || pos == "absolute"
}

/* 图片盒子：支持 相对路径（工作区）/ 绝对路径 / assets / http(s) 网址。
   网址走后台线程下载，失败时显示一个占位提示，不崩界面。 */
@Composable
private fun UiImage(src: String, scaleRaw: String?, modifier: Modifier) {
    val ctx = LocalContext.current
    val scale = when {
        scaleRaw == null -> ContentScale.Crop
        scaleRaw.contains("contain", true) || scaleRaw.contains("完整") || scaleRaw.contains("适应") -> ContentScale.Fit
        scaleRaw.contains("fill", true) || scaleRaw.contains("拉伸") -> ContentScale.FillBounds
        else -> ContentScale.Crop
    }
    var bmp by remember(src) { mutableStateOf<android.graphics.Bitmap?>(null) }
    var failed by remember(src) { mutableStateOf(false) }
    androidx.compose.runtime.LaunchedEffect(src) {
        bmp = null; failed = false
        // 解码/下载必须离开主线程：网络在主线程会直接抛 NetworkOnMainThreadException
        val b = withContext(Dispatchers.IO) {
            try { ImageLoader.load(ctx, src) } catch (e: Throwable) { null }
        }
        if (b != null) bmp = b else failed = true
    }
    val cur = bmp
    if (cur != null) {
        Image(bitmap = cur.asImageBitmap(), contentDescription = null, contentScale = scale, modifier = modifier)
    } else {
        Box(modifier.background(Color(0x22888888)), contentAlignment = Alignment.Center) {
            Text(if (failed) "图片加载失败" else "加载中…", color = Color(0xFF999999), fontSize = 11.sp)
        }
    }
}
