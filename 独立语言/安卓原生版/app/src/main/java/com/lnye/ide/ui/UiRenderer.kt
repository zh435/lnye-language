package com.lnye.ide.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.zIndex
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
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

/* 颜色名大全：中文常用名 + 深浅变体 + CSS 英文色名（一律小写匹配）。
   想加新色名只要往这张表里补一行，渲染器、导出 HTML、Web 端共用同一张表。 */
internal val NAMED_COLORS: Map<String, String> = mapOf(
    // ---- 白 / 灰 / 黑 ----
    "白" to "#FFFFFF", "白色" to "#FFFFFF", "纯白" to "#FFFFFF", "雪白" to "#FFFAFA", "象牙白" to "#FFFFF0",
    "米白" to "#FAF8EF", "乳白" to "#FFFDD0", "奶油色" to "#FFFDD0", "灰白" to "#E0E0E0",
    "银" to "#C0C0C0", "银色" to "#C0C0C0", "银灰" to "#C0C0C0",
    "浅灰" to "#D3D3D3", "淡灰" to "#D3D3D3", "灰" to "#9E9E9E", "灰色" to "#9E9E9E", "中灰" to "#808080",
    "深灰" to "#616161", "暗灰" to "#616161", "铅灰" to "#757575", "炭灰" to "#424242",
    "炭黑" to "#212121", "墨黑" to "#1A1A1A", "墨色" to "#1A1A1A",
    "黑" to "#121212", "黑色" to "#121212", "纯黑" to "#000000",
    // ---- 红 / 粉 / 玫 ----
    "红" to "#E53935", "红色" to "#E53935", "正红" to "#E53935", "大红" to "#E53935",
    "深红" to "#B71C1C", "暗红" to "#8B0000", "枣红" to "#7B241C", "酒红" to "#8E1B3A",
    "朱红" to "#E34234", "朱砂" to "#D4380D", "猩红" to "#DC143C",
    "浅红" to "#EF9A9A", "淡红" to "#FFCDD2",
    "粉红" to "#FFC0CB", "桃红" to "#FF6F91", "玫红" to "#E91E63", "玫瑰红" to "#E91E63",
    "珊瑚" to "#FF7F50", "珊瑚红" to "#FF7F50", "番茄红" to "#FF6347",
    "粉" to "#F48FB1", "粉色" to "#F48FB1", "浅粉" to "#F8BBD0", "淡粉" to "#FCE4EC", "桃粉" to "#FFD1DC",
    // ---- 橙 / 黄 / 金 ----
    "橙" to "#FB8C00", "橙色" to "#FB8C00", "橘" to "#FB8C00", "橘色" to "#FB8C00", "橘黄" to "#FFA726",
    "深橙" to "#E65100", "浅橙" to "#FFB74D", "杏" to "#FFE5B4", "杏色" to "#FFE5B4",
    "黄" to "#FDD835", "黄色" to "#FDD835", "金黄" to "#FFD700", "金色" to "#FFD700", "金" to "#FFD700",
    "深黄" to "#F9A825", "浅黄" to "#FFF59D", "淡黄" to "#FFF9C4", "柠檬黄" to "#FFF44F",
    "香槟金" to "#F7E7CE", "香槟" to "#F7E7CE", "土黄" to "#D2B48C", "米色" to "#F5DEB3", "米黄" to "#F5DEB3",
    // ---- 绿 ----
    "绿" to "#2E9E5B", "绿色" to "#2E9E5B", "深绿" to "#1B5E20", "暗绿" to "#006400", "墨绿" to "#0B3D2E",
    "浅绿" to "#A5D6A7", "淡绿" to "#C8E6C9", "草绿" to "#7CB342", "翠绿" to "#00C853", "苹果绿" to "#8BC34A",
    "薄荷" to "#98FF98", "薄荷绿" to "#98FF98", "橄榄" to "#808000", "橄榄绿" to "#808000",
    "森林绿" to "#228B22", "青绿" to "#20B2AA", "松石绿" to "#40E0D0", "黄绿" to "#CDDC39", "荧光绿" to "#39FF14",
    // ---- 青 / 蓝 ----
    "青" to "#00BCD4", "青色" to "#00BCD4", "深青" to "#00838F", "浅青" to "#B2EBF2",
    "蓝" to "#1E88E5", "蓝色" to "#1E88E5", "深蓝" to "#1565C0", "暗蓝" to "#0D47A1",
    "浅蓝" to "#90CAF9", "淡蓝" to "#BBDEFB", "天蓝" to "#87CEEB", "湖蓝" to "#1CA9C9",
    "宝蓝" to "#4169E1", "藏蓝" to "#1A237E", "藏青" to "#1A237E", "海军蓝" to "#000080",
    "靛蓝" to "#3F51B5", "孔雀蓝" to "#005F73", "蒂芙尼蓝" to "#81D8D0", "冰蓝" to "#AFEEEE", "牛仔蓝" to "#1565C0",
    // ---- 紫 ----
    "紫" to "#8E24AA", "紫色" to "#8E24AA", "深紫" to "#4A148C", "浅紫" to "#CE93D8", "淡紫" to "#E6E6FA",
    "紫罗兰" to "#8A2BE2", "葡萄紫" to "#6A1B9A", "紫红" to "#C2185B",
    "洋红" to "#FF00FF", "品红" to "#FF00FF", "藕荷" to "#D7C4D7", "藕荷色" to "#D7C4D7",
    // ---- 棕 / 咖啡 / 铜 ----
    "棕" to "#795548", "棕色" to "#795548", "褐色" to "#795548", "深棕" to "#4E342E", "浅棕" to "#BCAAA4",
    "咖啡" to "#6F4E37", "咖啡色" to "#6F4E37", "卡其" to "#C3B091", "卡其色" to "#C3B091",
    "驼色" to "#C19A6B", "巧克力" to "#795548", "巧克力色" to "#795548", "古铜" to "#B87333", "铜色" to "#B87333",
    // ---- 特殊 ----
    "透明" to "#00000000", "无色" to "#00000000",
    // ---- CSS 英文色名（常用全家桶） ----
    "white" to "#FFFFFF", "snow" to "#FFFAFA", "ivory" to "#FFFFF0", "beige" to "#F5F5DC", "linen" to "#FAF0E6",
    "cornsilk" to "#FFF8DC", "wheat" to "#F5DEB3", "whitesmoke" to "#F5F5F5", "gainsboro" to "#DCDCDC",
    "lightgray" to "#D3D3D3", "lightgrey" to "#D3D3D3", "silver" to "#C0C0C0", "darkgray" to "#A9A9A9",
    "darkgrey" to "#A9A9A9", "gray" to "#9E9E9E", "grey" to "#9E9E9E", "dimgray" to "#696969",
    "slategray" to "#708090", "lightslategray" to "#778899", "darkslategray" to "#2F4F4F",
    "black" to "#121212", "dimgrey" to "#696969",
    "red" to "#E53935", "darkred" to "#8B0000", "crimson" to "#DC143C", "firebrick" to "#B22222",
    "indianred" to "#CD5C5C", "lightcoral" to "#F08080", "salmon" to "#FA8072", "darksalmon" to "#E9967A",
    "lightsalmon" to "#FFA07A", "tomato" to "#FF6347", "coral" to "#FF7F50", "rosybrown" to "#BC8F8F",
    "brown" to "#795548", "maroon" to "#800000", "sienna" to "#A0522D", "saddlebrown" to "#8B4513",
    "chocolate" to "#D2691E", "peru" to "#CD853F", "sandybrown" to "#F4A460", "burlywood" to "#DEB887",
    "tan" to "#D2B48C", "mistyrose" to "#FFE4E1",
    "pink" to "#F48FB1", "lightpink" to "#FFB6C1", "hotpink" to "#FF69B4", "deeppink" to "#FF1493",
    "palevioletred" to "#DB7093", "mediumvioletred" to "#C71585", "magenta" to "#FF00FF", "fuchsia" to "#FF00FF",
    "orange" to "#FB8C00", "darkorange" to "#FF8C00", "orangered" to "#FF4500",
    "gold" to "#FFD700", "yellow" to "#FDD835", "lightyellow" to "#FFFFE0", "lemonchiffon" to "#FFFACD",
    "khaki" to "#F0E68C", "darkkhaki" to "#BDB76B", "palegoldenrod" to "#EEE8AA", "moccasin" to "#FFE4B5",
    "goldenrod" to "#DAA520", "darkgoldenrod" to "#B8860B",
    "olive" to "#808000", "darkolivegreen" to "#556B2F", "olivedrab" to "#6B8E23",
    "green" to "#2E9E5B", "darkgreen" to "#006400", "lightgreen" to "#90EE90", "lime" to "#00FF00",
    "limegreen" to "#32CD32", "lawngreen" to "#7CFC00", "greenyellow" to "#ADFF2F", "palegreen" to "#98FB98",
    "lightseagreen" to "#20B2AA", "mediumseagreen" to "#3CB371", "seagreen" to "#2E8B57",
    "springgreen" to "#00FF7F", "mediumspringgreen" to "#00FA9A", "forestgreen" to "#228B22",
    "darkseagreen" to "#8FBC8F", "yellowgreen" to "#9ACD32", "chartreuse" to "#7FFF00",
    "aquamarine" to "#7FFFD4", "mediumaquamarine" to "#66CDAA", "teal" to "#008080",
    "turquoise" to "#40E0D0", "darkturquoise" to "#00CED1", "mediumturquoise" to "#48D1CC",
    "paleturquoise" to "#AFEEEE", "cadetblue" to "#5F9EA0", "steelblue" to "#4682B4",
    "powderblue" to "#B0E0E6", "lightblue" to "#ADD8E6", "skyblue" to "#87CEEB", "lightskyblue" to "#87CEFA",
    "deepskyblue" to "#00BFFF", "dodgerblue" to "#1E90FF", "cornflowerblue" to "#6495ED", "royalblue" to "#4169E1",
    "blue" to "#1E88E5", "mediumblue" to "#0000CD", "darkblue" to "#00008B", "navy" to "#000080",
    "midnightblue" to "#191970", "indigo" to "#4B0082", "slateblue" to "#6A5ACD", "darkslateblue" to "#483D8B",
    "mediumslateblue" to "#7B68EE", "lightsteelblue" to "#B0C4DE", "aliceblue" to "#F0F8FF",
    "cyan" to "#00BCD4", "aqua" to "#00FFFF", "lightcyan" to "#E0FFFF",
    "purple" to "#8E24AA", "violet" to "#EE82EE", "darkviolet" to "#9400D3", "blueviolet" to "#8A2BE2",
    "mediumpurple" to "#9370DB", "mediumorchid" to "#BA55D3", "orchid" to "#DA70D6", "plum" to "#DDA0DD",
    "thistle" to "#D8BFD8", "lavender" to "#E6E6FA", "lavenderblush" to "#FFF0F5",
    "darkorchid" to "#9932CC", "darkmagenta" to "#8B008B", "transparent" to "#00000000"
)

/** 颜色名 → 十六进制色值；不是色名返回 null（中文名、英文名都走这张表） */
internal fun namedColorHex(name: String): String? = NAMED_COLORS[name.trim().lowercase()]

/** 透明度解析：支持 0.5 / 50 / 50% / 0.5px，结果统一成 0~1 */
internal fun parseOpacity(raw: String?): Float? {
    if (raw == null) return null
    var s = raw.trim().lowercase().removeSuffix("px").removeSuffix("dp").trim()
    val 百分 = s.endsWith("%")
    if (百分) s = s.dropLast(1).trim()
    val n = s.toFloatOrNull() ?: return null
    return when {
        百分 -> n / 100f
        n > 1f -> n / 100f
        else -> n
    }.coerceIn(0f, 1f)
}

fun parseUiColor(raw: String?, p: Palette): Color? {
    if (raw == null) return null
    var s = raw.trim()
    if (s.isEmpty()) return null
    namedColorHex(s)?.let { s = it }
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
    return when (s.lowercase()) {
        "主色", "强调色", "accent", "primary" -> p.accent
        "背景", "bg", "background" -> p.bg
        "表面", "卡片", "surface", "card" -> p.surface
        "次表面", "表面2", "surface2" -> p.surface2
        "边框", "描边", "border" -> p.border
        "文字", "text" -> p.text
        "次要", "sub", "secondary" -> p.sub
        else -> null
    }
}

/* 字体：把中文别名归一成系统字体族名；认不出的名字原样透传给系统（可写手机自带字体名） */
internal fun fontFamilyKey(raw: String?): String? {
    val s = raw?.trim()?.lowercase().orEmpty()
    if (s.isEmpty()) return null
    return when (s) {
        "默认", "默认字体", "系统", "系统默认", "default" -> null
        "黑体", "无衬线", "sans", "sans-serif", "sansserif", "雅黑" -> "sans-serif"
        "宋体", "衬线", "serif", "明体", "明朝" -> "serif"
        "等宽", "等宽字体", "代码", "代码字体", "mono", "monospace", "code" -> "monospace"
        "手写", "手写体", "草书", "cursive", "行楷", "楷体" -> "cursive"
        "细体", "纤细", "light", "sans-serif-light" -> "sans-serif-light"
        "中黑", "medium", "sans-serif-medium" -> "sans-serif-medium"
        "窄体", "condensed", "sans-serif-condensed" -> "sans-serif-condensed"
        else -> s
    }
}

/* 字体族名 → Compose FontFamily；系统自带/厂商字体走 android.graphics.Typeface 直通 */
private fun resolveFontFamily(key: String?): FontFamily? {
    if (key == null) return null
    return when (key) {
        "sans-serif" -> FontFamily.SansSerif
        "serif" -> FontFamily.Serif
        "monospace" -> FontFamily.Monospace
        "cursive" -> FontFamily.Cursive
        else -> try {
            FontFamily(android.graphics.Typeface.create(key, android.graphics.Typeface.NORMAL))
        } catch (_: Throwable) { null }
    }
}

fun parsePx(raw: String?): Float? {
    if (raw == null) return null
    val s = raw.trim().lowercase().removeSuffix("px").removeSuffix("dp").trim()
    return s.toFloatOrNull()
}

@Composable
fun UiRenderer(ui: MapV, p: Palette, modifier: Modifier = Modifier, baseDir: String = "", onEvent: (String, String) -> Unit) {
    val roots = remember(ui) { (ui.map["根"] as? ArrV)?.list?.filterIsInstance<MapV>() ?: emptyList() }
    val density = LocalDensity.current.density
    fun attrOf(b: MapV, vararg keys: String): String? =
        keys.firstNotNullOfOrNull { k -> (b.map["属性"] as? MapV)?.map?.let { (it[k] as? StrV)?.v } }

    // 根块的真实宽高（px 按 dp 理解，1:1 渲染）；根块没写宽高时，向下找第一个写了宽高的子盒子作为等比缩放基准
    val root = roots.firstOrNull()
    fun sizeOf(b: MapV): Pair<Float, Float>? {
        val w = parsePx(attrOf(b, "宽", "宽度", "width", "Width"))
        val h = parsePx(attrOf(b, "高", "高度", "height", "Height"))
        if (w != null && h != null) return w to h
        val kids = (b.map["子"] as? ArrV)?.list?.filterIsInstance<MapV>() ?: emptyList()
        kids.forEach { sizeOf(it)?.let { return it } }
        return null
    }
    val rootSize = root?.let { sizeOf(it) }
    val natW = root?.let { parsePx(attrOf(it, "宽", "宽度", "width", "Width")) } ?: rootSize?.first
    val natH = root?.let { parsePx(attrOf(it, "高", "高度", "height", "Height")) } ?: rootSize?.second

    var cardW by remember { mutableStateOf(0f) }
    var cardH by remember { mutableStateOf(0f) }
    // 等比缩放到能放进卡片：宽高比保持不变，不拉伸；只在比卡片大时缩小，不放大
    val fitScale = when {
        natW != null && natH != null && cardW > 0f && cardH > 0f ->
            minOf(cardW / natW, cardH / natH, 1f)
        else -> 1f
    }

    Box(
        modifier
            .fillMaxSize()
            .background(p.surface)
            .onSizeChanged {
                cardW = it.width / density
                cardH = it.height / density
            },
        contentAlignment = Alignment.Center
    ) {
        val body = when {
            natW != null && natH != null -> Modifier.size(natW.dp, natH.dp)
            else -> Modifier.fillMaxSize()
        }
        Box(
            body.graphicsLayer(
                scaleX = fitScale,
                scaleY = fitScale,
                transformOrigin = TransformOrigin.Center
            ),
            contentAlignment = Alignment.Center
        ) {
            val rootW = natW ?: cardW
            val rootH = natH ?: cardH
            for (b in roots) BlockView(ui, b, p, onEvent, baseDir, isRoot = true, parentW = rootW, parentH = rootH)
        }
    }
}

@Composable
private fun BlockView(ui: MapV, block: MapV, p: Palette, onEvent: (String, String) -> Unit, baseDir: String, isRoot: Boolean, parentW: Float = -1f, parentH: Float = -1f) {
    val attrs = (block.map["属性"] as? MapV)?.map ?: emptyMap()
    fun a(vararg keys: String): String? = keys.firstNotNullOfOrNull { k -> (attrs[k] as? StrV)?.v }
    val name = (block.map["名"] as? StrV)?.v ?: ""
    val tag = ((block.map["类型"] as? StrV)?.v ?: "div").lowercase()
    val children = (block.map["子"] as? ArrV)?.list?.filterIsInstance<MapV>() ?: emptyList()

    val display = a("显示")?.trim()
    if (display == "隐藏" || display == "none") return

    // 换行 / 分割线：不参与盒子排版，直接画出来
    if (tag == "br") {
        androidx.compose.foundation.layout.Spacer(
            Modifier.height((parsePx(a("高")) ?: 12f).dp).let { mm ->
                if (a("宽") != null) mm.then(Modifier.width((parsePx(a("宽")) ?: 0f).dp)) else mm
            }
        )
        return
    }
    if (tag == "hr") {
        Box(
            Modifier.fillMaxWidth().height((parsePx(a("高")) ?: 1f).dp)
                .background(parseUiColor(a("背景色"), p) ?: p.border)
        )
        return
    }

    val text = (block.map["文字"] as? StrV)?.v ?: a("文字", "内容", "文本", "text", "Text") ?: ""
    val imageSrc = (a("源") ?: a("图片") ?: a("图像") ?: a("图片地址")?.takeIf { tag != "img" })?.trim().orEmpty()
    val bgImage = a("背景图")?.trim().orEmpty()
    val imgW = parsePx(a("图片宽", "图宽", "图片宽度"))
    val imgH = parsePx(a("图片高", "图高", "图片高度"))
    val imgRatio = parseOpacity(a("图片缩放", "图缩放"))
    val pos = (a("位置") ?: a("定位") ?: a("定位方式"))?.trim() ?: ""
    val isAbs = pos == "绝对" || pos == "absolute" || pos == "固定" || pos == "fixed"
    val isFixed = pos == "固定" || pos == "fixed"

    val w = parsePx(a("宽", "宽度", "width", "Width"))
    val h = parsePx(a("高", "高度", "height", "Height"))
    val radius = parsePx(a("圆角", "圆角半径", "radius", "Radius")) ?: 0f
    val pad = parsePx(a("内边距")) ?: 0f
    val bgAttr = a("背景色", "背景", "背景颜色", "background", "Background")
    val colorAttr = a("文字色", "颜色", "文字颜色", "color", "Color")
    val colorParsed = parseUiColor(colorAttr, p)
    val bgRaw = parseUiColor(bgAttr, p) ?: if (text.isEmpty() && imageSrc.isEmpty()) colorParsed else null
    val bg = bgRaw ?: p.surface
    val fg = if (text.isNotEmpty()) colorParsed ?: p.text else p.text
    val tagFontSize = when (tag) {
        "h1" -> 32f; "h2" -> 28f; "h3" -> 24f; "h4" -> 20f; "h5" -> 18f; "h6" -> 16f
        else -> 14f
    }
    val fsize = parsePx(a("字号") ?: a("字体大小")) ?: tagFontSize
    val ffamilyKey = fontFamilyKey(a("字体", "字体族", "font", "fontFamily", "typeface"))
    val alphaV = parseOpacity(a("透明度", "opacity", "Opacity", "alpha")) ?: 1f
    val weightRaw = (a("字重") ?: a("粗体"))?.trim()
    val fontWeight = if (weightRaw != null) parseFontWeight(weightRaw)
    else if (tag in setOf("h1", "h2", "h3", "h4", "h5", "h6", "button")) FontWeight.Bold
    else FontWeight.Normal
    // 字间距：只控制字符间距，不改字号（px / 字号换算成 sp）
    val letterSpacingV = parsePx(a("字间距", "字符间距", "letterSpacing"))
    // 横向缩放：只缩放视觉宽度，不改布局占位宽高
    val scaleXRaw = a("横向缩放", "横向拉伸", "缩放X")?.trim()?.toFloatOrNull()
    val scaleXVal = if (scaleXRaw != null && scaleXRaw > 0f) scaleXRaw.coerceIn(0.02f, 20f) else 1f
    val tabularNums = (a("数字等宽") ?: "").let { it == "是" || it == "真" || it.equals("true", true) }
    val italic = (a("斜体"))?.let { it == "真" || it == "是" || it.contains("italic") } ?: false
    val alignRaw = (a("对齐") ?: a("水平对齐"))?.trim() ?: ""
    val textAlign = when {
        alignRaw.contains("中") || alignRaw == "center" -> TextAlign.Center
        alignRaw.contains("右") || alignRaw == "right" -> TextAlign.End
        else -> TextAlign.Start
    }
    val vAlignRaw = (a("竖对齐") ?: "").trim()
    val boxAlign = when {
        vAlignRaw.contains("上") -> Alignment.TopCenter
        vAlignRaw.contains("下") -> Alignment.BottomCenter
        vAlignRaw.contains("中") -> Alignment.Center
        text.isNotEmpty() -> Alignment.Center
        else -> Alignment.TopCenter
    }
    val childAlign = when {
        alignRaw.contains("左") || alignRaw == "start" -> Alignment.Start
        alignRaw.contains("右") || alignRaw == "right" -> Alignment.End
        else -> Alignment.CenterHorizontally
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
    val boundSwipe = remember(ui, name) { if (name.isEmpty()) emptyList() else UiRuntime.swipeEvents(ui, name) }

    val leftV = parsePx(a("左", "左边", "left", "Left"))
    val rightV = parsePx(a("右", "右边", "right", "Right"))
    val topV = parsePx(a("上", "上边", "top", "Top"))
    val bottomV = parsePx(a("下", "下边", "bottom", "Bottom"))
    var selfW by remember { mutableStateOf(0) }
    var selfH by remember { mutableStateOf(0) }
    val density = LocalDensity.current.density
    var m: Modifier = Modifier
    if (isRoot) {
        if (w == null) m = m.fillMaxWidth()
        if (h == null) m = m.fillMaxHeight()
        val rx = when {
            leftV != null -> leftV
            rightV != null && parentW > 0f -> (parentW - rightV - (w ?: 0f)).coerceAtLeast(0f)
            else -> 0f
        }
        val ry = when {
            topV != null -> topV
            bottomV != null && parentH > 0f -> (parentH - bottomV - (h ?: 0f)).coerceAtLeast(0f)
            else -> 0f
        }
        m = m.offset(x = rx.dp, y = ry.dp)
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
    // 透明度要套在最外层（clip / background / border / 子内容之前），
    // 否则它只影响子内容，盒子自己的背景色和边框不会变淡。
    if (alphaV < 1f) m = m.alpha(alphaV)
    if (radius > 0f) m = m.clip(RoundedCornerShape(radius.dp))
    if (bg != null) m = m.background(bg)
    val bw = borderW
    if (bw != null && bw > 0f) {
        val bc = borderColor ?: p.border
        m = m.border(bw.dp, bc, RoundedCornerShape(radius.dp))
    }
    if (pad > 0f) m = m.padding(pad.dp)
    // 横向缩放：围绕「中心·顶部」缩放，只改视觉宽度，布局占位宽高不变，兄弟节点不受影响
    if (scaleXVal != 1f) m = m.graphicsLayer { scaleX = scaleXVal; transformOrigin = TransformOrigin(0.5f, 0f) }
    parsePx(a("层级"))?.let { z -> m = m.zIndex(z) }
    if (boundClick) m = m.clickable { onEvent(name, "点击") }
    if (boundSwipe.isNotEmpty()) {
        m = m.pointerInput(ui, name, boundSwipe) {
            var dx = 0f
            var dy = 0f
            detectDragGestures(
                onDragStart = { dx = 0f; dy = 0f },
                onDrag = { change, dragAmount ->
                    change.consume()
                    dx += dragAmount.x
                    dy += dragAmount.y
                },
                onDragEnd = {
                    val limit = 48.dp.toPx()
                    if (kotlin.math.abs(dx) >= limit || kotlin.math.abs(dy) >= limit) {
                        val dir = if (kotlin.math.abs(dx) > kotlin.math.abs(dy)) {
                            if (dx < 0) "左滑" else "右滑"
                        } else {
                            if (dy < 0) "上滑" else "下滑"
                        }
                        val ev = when {
                            dir in boundSwipe -> dir
                            "滑动" in boundSwipe -> "滑动"
                            else -> null
                        }
                        if (ev != null) onEvent(name, ev)
                    }
                    dx = 0f; dy = 0f
                },
                onDragCancel = { dx = 0f; dy = 0f }
            )
        }
    }

    val flowChildren = children.filter { !isAbsChild(it) }
    val absChildren = children.filter { isAbsChild(it) }

    val childParentW = w ?: (if (selfW > 0) selfW / density else parentW)
    val childParentH = h ?: (if (selfH > 0) selfH / density else parentH)

    Box(modifier = m.onSizeChanged { size ->
        if (selfW != size.width) selfW = size.width
        if (selfH != size.height) selfH = size.height
    }, contentAlignment = boxAlign) {
        if (bgImage.isNotEmpty()) {
            UiImage(bgImage, "覆盖", null, null, null, baseDir, Modifier.fillMaxSize())
        }
        if (imageSrc.isNotEmpty()) {
            UiImage(imageSrc, a("图片填充") ?: a("裁剪") ?: a("填充"), imgW, imgH, imgRatio, baseDir, Modifier.fillMaxSize())
        }
        if (text.isNotEmpty()) {
            Box(Modifier.fillMaxSize(), contentAlignment = boxAlign) {
                Text(
                    text = text,
                    color = fg,
                    fontSize = fsize.sp,
                    fontWeight = fontWeight,
                    fontStyle = if (italic) FontStyle.Italic else FontStyle.Normal,
                    fontFamily = resolveFontFamily(ffamilyKey),
                    letterSpacing = if (letterSpacingV != null) letterSpacingV.sp else androidx.compose.ui.unit.TextUnit.Unspecified,
                    style = if (tabularNums) androidx.compose.ui.text.TextStyle(fontFeatureSettings = "tnum") else androidx.compose.ui.text.TextStyle.Default,
                    textAlign = textAlign,
                    // 开了横向缩放就是要「整行不折行、宽度靠缩放收窄」，否则 120px 的大字会在 300px 盒子里折成两行
                    softWrap = !(scaleXVal != 1f && !text.contains(' ')),
                    maxLines = if (scaleXVal != 1f && !text.contains(' ')) 1 else Int.MAX_VALUE,
                    overflow = androidx.compose.ui.text.style.TextOverflow.Visible,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }
        // 子块：普通流按 Column 竖排；绝对定位的子盒子单独叠在顶层，按父盒子左上角锚定，
        // 不能跟随父盒子的居中对齐，否则 上/下/左/右 偏移会从中心位置再算一次。
        if (flowChildren.isNotEmpty()) {
            val row = (a("排列") ?: "").trim() == "横向"
            // 页面（根容器）没写宽高时要当「舞台」：里面的盒子默认落在正中间，
            // 不能贴左上角，否则 300×600 的手机面板会一直黏在最左边。
            val stage = isRoot && w == null && h == null
            val kids: @Composable () -> Unit = {
                if (row) {
                    androidx.compose.foundation.layout.Row(
                        horizontalArrangement = androidx.compose.foundation.layout.Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        for (c in flowChildren) BlockView(ui, c, p, onEvent, baseDir, isRoot = false, parentW = childParentW, parentH = childParentH)
                    }
                } else {
                    androidx.compose.foundation.layout.Column(
                        horizontalAlignment = childAlign,
                        verticalArrangement = if (stage) androidx.compose.foundation.layout.Arrangement.Center
                        else androidx.compose.foundation.layout.Arrangement.Top
                    ) {
                        for (c in flowChildren) BlockView(ui, c, p, onEvent, baseDir, isRoot = false, parentW = childParentW, parentH = childParentH)
                    }
                }
            }
            if (stage) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { kids() }
            } else {
                kids()
            }
        }
        if (absChildren.isNotEmpty()) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopStart) {
                for (c in absChildren) BlockView(ui, c, p, onEvent, baseDir, isRoot = false, parentW = childParentW, parentH = childParentH)
            }
        }
    }
}

/** 字重：细/细体/轻 → 300，100~900 直接取值，normal → 400，bold/粗 → 700 */
internal fun parseFontWeight(raw: String): FontWeight {
    val s = raw.trim()
    if (s.isEmpty()) return FontWeight.Normal
    if (s == "细" || s == "细体" || s == "轻" || s == "细黑" || s.equals("thin", true) || s.equals("light", true)) return FontWeight.W300
    if (s == "极细" || s == "超细") return FontWeight.W200
    if (s == "粗" || s == "粗体" || s == "加粗" || s.equals("bold", true)) return FontWeight.W700
    if (s == "半粗" || s == "中黑" || s == "中等" || s.equals("semibold", true)) return FontWeight.W600
    if (s.equals("normal", true) || s.equals("regular", true) || s == "常规" || s == "正常") return FontWeight.Normal
    val n = s.toIntOrNull()
    if (n != null) return FontWeight(n.coerceIn(1, 1000))
    return FontWeight.Normal
}

private fun isAbsChild(c: MapV): Boolean {
    val attrs = (c.map["属性"] as? MapV)?.map ?: return false
    val pos = ((attrs["位置"] ?: attrs["定位"]) as? StrV)?.v?.trim() ?: return false
    return pos == "绝对" || pos == "absolute" || pos == "固定" || pos == "fixed"
}

/* 图片在盒子里的大小：返回 宽/高（dp）；返回 null 表示铺满盒子（默认）。
   - 给了 图片宽 和 图片高 → 按给定值
   - 只给一个 → 按原图比例算另一个
   - 都没给但有 图片缩放 → 按盒子尺寸的百分比
   - 都没有 → 铺满 */
/* 目标尺寸超出盒子时按比例整体缩回盒内（不单独压一维，避免比例被压坏导致裁剪） */
internal fun fitImageInBox(w: Float, h: Float, maxW: Float, maxH: Float): Pair<Float, Float> {
    if (w <= 0f || h <= 0f) return w to h
    val k = minOf(1f, if (maxW > 0f) maxW / w else 1f, if (maxH > 0f) maxH / h else 1f)
    return w * k to h * k
}

internal fun imageTargetSize(wPx: Float?, hPx: Float?, ratio: Float?, maxW: Float, maxH: Float, bmpW: Int, bmpH: Int): Pair<Float, Float>? {
    if (wPx != null && wPx > 0f && hPx != null && hPx > 0f) return wPx to hPx
    if (bmpW > 0 && bmpH > 0) {
        if (wPx != null && wPx > 0f) return wPx to wPx * bmpH / bmpW
        if (hPx != null && hPx > 0f) return hPx * bmpW / bmpH to hPx
    }
    if (wPx != null && wPx > 0f) return wPx to wPx
    if (hPx != null && hPx > 0f) return hPx to hPx
    if (ratio != null && ratio > 0f && maxW > 0f && maxH > 0f) return maxW * ratio to maxH * ratio
    return null
}

/* 图片盒子：支持 相对路径（工作区）/ 绝对路径 / assets / http(s) 网址。
   图片默认铺满盒子；可用 图片宽/图片高/图片缩放 单独控制图的大小，居中显示。
   网址走后台线程下载，失败时显示一个占位提示，不崩界面。 */
@Composable
private fun UiImage(src: String, scaleRaw: String?, wPx: Float?, hPx: Float?, ratio: Float?, baseDir: String, modifier: Modifier) {
    val ctx = LocalContext.current
    val scale = when {
        scaleRaw == null -> ContentScale.Crop
        scaleRaw.contains("contain", true) || scaleRaw.contains("完整") || scaleRaw.contains("适应") -> ContentScale.Fit
        scaleRaw.contains("fill", true) || scaleRaw.contains("拉伸") -> ContentScale.FillBounds
        else -> ContentScale.Crop
    }
    var bmp by remember(src, baseDir) { mutableStateOf<android.graphics.Bitmap?>(null) }
    var failed by remember(src, baseDir) { mutableStateOf(false) }
    androidx.compose.runtime.LaunchedEffect(src, baseDir) {
        bmp = null; failed = false
        // 解码/下载必须离开主线程：网络在主线程会直接抛 NetworkOnMainThreadException
        val b = withContext(Dispatchers.IO) {
            try { ImageLoader.load(ctx, src, baseDir) } catch (e: Throwable) { null }
        }
        if (b != null) bmp = b else failed = true
    }
    val cur = bmp
    BoxWithConstraints(modifier, contentAlignment = Alignment.Center) {
        val mw = maxWidth.value
        val mh = maxHeight.value
        val target = imageTargetSize(wPx, hPx, ratio, mw, mh, cur?.width ?: 0, cur?.height ?: 0)
        val fitted = target?.let { fitImageInBox(it.first, it.second, mw, mh) }
        val boxMod = if (fitted != null) Modifier.size(fitted.first.dp, fitted.second.dp) else Modifier.fillMaxSize()
        if (cur != null) {
            Image(bitmap = cur.asImageBitmap(), contentDescription = null, contentScale = scale, modifier = boxMod)
        } else {
            Box(boxMod.background(Color(0x22888888)), contentAlignment = Alignment.Center) {
                Text(if (failed) "图片加载失败" else "加载中…", color = Color(0xFF999999), fontSize = 11.sp)
            }
        }
    }
}
