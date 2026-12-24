package com.lnye.ide.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme

/* 玲语言 IDE · 三套主题（与 Web 版 v2.0 设计语言保持一致：墨玉深空 / 宣纸朱砂 / 霓虹玻璃，全部避开蓝紫） */
data class Palette(
    val key: String,
    val label: String,
    val desc: String,
    val isDark: Boolean,
    val bg: Color,
    val surface: Color,
    val surface2: Color,
    val border: Color,
    val accent: Color,
    val accentInk: Color,
    val text: Color,
    val sub: Color,
    val keyword: Color,
    val string: Color,
    val number: Color,
    val comment: Color,
    val design: Color,
    val error: Color,
    val ok: Color,
    val warn: Color,
    val codeBg: Color,
    val gutter: Color,
)

val Jade = Palette(
    key = "jade", label = "墨玉深空", desc = "深墨底 · 翡翠强调", isDark = true,
    bg = Color(0xFF07110F), surface = Color(0xFF0C1B18), surface2 = Color(0xFF102824), border = Color(0xFF1C3D35),
    accent = Color(0xFF1FD6A6), accentInk = Color(0xFF04231C), text = Color(0xFFE6F5F0), sub = Color(0xFF8FB3A9),
    keyword = Color(0xFFFFB454), string = Color(0xFF9BE58A), number = Color(0xFFFF8E6E), comment = Color(0xFF86B3A7),
    design = Color(0xFF66E0FF), error = Color(0xFFFF6B6B), ok = Color(0xFF1FD6A6), warn = Color(0xFFFFD166),
    codeBg = Color(0xFF091613), gutter = Color(0xFF3F6259),
)

val Paper = Palette(
    key = "paper", label = "宣纸朱砂", desc = "暖纸底 · 朱砂印章", isDark = false,
    bg = Color(0xFFF5EFE3), surface = Color(0xFFFFFBF2), surface2 = Color(0xFFF0E7D6), border = Color(0xFFD9CCB5),
    accent = Color(0xFFB5472E), accentInk = Color(0xFFFFF8F0), text = Color(0xFF2B2118), sub = Color(0xFF7D6B57),
    keyword = Color(0xFFA13D2D), string = Color(0xFF3F7A3A), number = Color(0xFFB25E1B), comment = Color(0xFF806D55),
    design = Color(0xFF1E7E8C), error = Color(0xFFB3261E), ok = Color(0xFF2F7D4F), warn = Color(0xFF9A6A00),
    codeBg = Color(0xFFFBF6EA), gutter = Color(0xFFB5A68E),
)

val Glass = Palette(
    key = "glass", label = "霓虹玻璃", desc = "冷黑底 · 青绿×玫红", isDark = true,
    bg = Color(0xFF0A0E13), surface = Color(0xFF121A23), surface2 = Color(0xFF182430), border = Color(0xFF253748),
    accent = Color(0xFF00E5C3), accentInk = Color(0xFF04231F), text = Color(0xFFEAF7F7), sub = Color(0xFF8FA6B8),
    keyword = Color(0xFFFFD166), string = Color(0xFFA8FF60), number = Color(0xFFFF7AB6), comment = Color(0xFF8AA5BC),
    design = Color(0xFFFF7AB6), error = Color(0xFFFF5470), ok = Color(0xFF00E5C3), warn = Color(0xFFFFD166),
    codeBg = Color(0xFF0C1219), gutter = Color(0xFF3E5468),
)

val AllPalettes = listOf(Jade, Paper, Glass)
fun paletteOf(key: String): Palette = AllPalettes.firstOrNull { it.key == key } ?: Jade

val LocalPalette = staticCompositionLocalOf { Jade }

@Composable
fun LnyeTheme(p: Palette, content: @Composable () -> Unit) {
    val scheme = if (p.isDark) darkColorScheme(
        primary = p.accent, onPrimary = p.accentInk, primaryContainer = p.surface2, onPrimaryContainer = p.text,
        secondary = p.accent, onSecondary = p.accentInk, background = p.bg, onBackground = p.text,
        surface = p.surface, onSurface = p.text, surfaceVariant = p.surface2, onSurfaceVariant = p.sub,
        outline = p.border, outlineVariant = p.border, error = p.error, onError = Color.White,
    ) else lightColorScheme(
        primary = p.accent, onPrimary = p.accentInk, primaryContainer = p.surface2, onPrimaryContainer = p.text,
        secondary = p.accent, onSecondary = p.accentInk, background = p.bg, onBackground = p.text,
        surface = p.surface, onSurface = p.text, surfaceVariant = p.surface2, onSurfaceVariant = p.sub,
        outline = p.border, outlineVariant = p.border, error = p.error, onError = Color.White,
    )
    CompositionLocalProvider(LocalPalette provides p) {
        MaterialTheme(colorScheme = scheme, content = content)
    }
}