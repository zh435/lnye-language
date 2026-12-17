package com.lnye.ide.lang

import java.util.Locale

/* 玲语言 · 运行时值模型（照 JS 参考实现的语义逐条对齐）
   数字统一用 Double 表示（与 JS 一致：1 和 1.0 是同一个值，类型() 里整数/小数按是否为整数判断）。 */
sealed class Value

object NullV : Value()
class BoolV(val v: Boolean) : Value()
class NumV(val v: Double) : Value()
class StrV(val v: String) : Value()
class ArrV(val list: MutableList<Value> = ArrayList()) : Value()
class MapV(val map: LinkedHashMap<String, Value> = LinkedHashMap()) : Value()
class BytesV(val data: ByteArray) : Value()
class FuncV(val id: Int) : Value()
class BuiltinV(val name: String, val fn: (List<Value>) -> Value) : Value()

/* 语言级异常：词法错误 / 语法错误 / 编译错误 / 运行时错误 */
open class LnyeException(val kind: String, message: String, val line: Int = 0, val funcName: String = "") : Exception(message)

/* 标准库抛出的普通错误（会被虚拟机包上当前行号/函数名） */
class StdError(message: String) : Exception(message)

/* 控制流信号（不被 尝试/捕获 接住） */
class ReturnSignal(val value: Value) : RuntimeException(null, null, false, false)
class BreakSignal : RuntimeException(null, null, false, false)
class ContinueSignal : RuntimeException(null, null, false, false)
class ExitSignal(val code: Int) : RuntimeException(null, null, false, false)
class StopSignal : RuntimeException(null, null, false, false)

fun isNullish(v: Value?): Boolean = v == null || v is NullV

fun truthy(v: Value): Boolean = when (v) {
    is NullV -> false
    is BoolV -> v.v
    is NumV -> v.v != 0.0 && !v.v.isNaN()
    is StrV -> v.v.isNotEmpty()
    else -> true
}

fun numToStr(d: Double): String {
    if (d.isNaN()) return "NaN"
    if (d.isInfinite()) return if (d > 0) "Infinity" else "-Infinity"
    if (d == 0.0) return "0"
    if (d == Math.floor(d) && Math.abs(d) < 1e15) return d.toLong().toString()
    val s = d.toString()
    // Kotlin: 1.0E21 —— JS 风格 e+21
    return s.replace("E", "e").replace("e+", "e+")
}

fun textOf(v: Value): String = when (v) {
    is NullV -> "空"
    is BoolV -> if (v.v) "真" else "假"
    is NumV -> numToStr(v.v)
    is StrV -> v.v
    is ArrV -> "[" + v.list.joinToString(", ") { textOf(it) } + "]"
    is BytesV -> "<字节集 ${v.data.size} 字节>"
    is BuiltinV -> "<内置函数 ${v.name}>"
    is FuncV -> "<函数>"
    is MapV -> "{" + v.map.entries.joinToString(", ") { "${it.key}: ${textOf(it.value)}" } + "}"
}

fun typeName(v: Value): String = when (v) {
    is NullV -> "空"
    is NumV -> if (v.v.isFinite() && v.v == Math.floor(v.v)) "整数" else "小数"
    is StrV -> "文本"
    is BoolV -> "布尔"
    is BuiltinV -> "内置函数"
    is ArrV -> "数组"
    is BytesV -> "字节集"
    is FuncV -> "函数"
    is MapV -> "表"
}

/* JS === 语义：基本类型比值，对象比引用 */
fun valEquals(a: Value, b: Value): Boolean {
    if (a === b) return true
    return when {
        a is BoolV && b is BoolV -> a.v == b.v
        a is NumV && b is NumV -> a.v == b.v
        a is StrV && b is StrV -> a.v == b.v
        else -> false
    }
}

/* 按 Unicode 码点切分（等价 JS 的 Array.from(str)，中文/emoji 不切坏） */
fun codePoints(s: String): IntArray = s.codePoints().toArray()

fun codePointCount(s: String): Int = s.codePointCount(0, s.length)

fun cpToStr(cp: Int): String = String(Character.toChars(cp))

/* JS Number(x) 近似：数字自身 / 布尔 0,1 / 空 0 / 文本解析（失败 NaN） */
fun jsNumber(v: Value): Double = when (v) {
    is NumV -> v.v
    is BoolV -> if (v.v) 1.0 else 0.0
    is NullV -> 0.0
    is StrV -> {
        val s = v.v.trim()
        if (s.isEmpty()) 0.0 else s.toDoubleOrNull() ?: Double.NaN
    }
    else -> Double.NaN
}

fun hexOf(bytes: ByteArray): String {
    val sb = StringBuilder(bytes.size * 2)
    for (b in bytes) {
        val i = b.toInt() and 255
        sb.append("0123456789abcdef"[i shr 4]).append("0123456789abcdef"[i and 15])
    }
    return sb.toString()
}

fun bytesFromHex(s: String): ByteArray {
    val out = ByteArray(s.length / 2)
    for (i in out.indices) {
        out[i] = ((Character.digit(s[i * 2], 16) shl 4) or Character.digit(s[i * 2 + 1], 16)).toByte()
    }
    return out
}

fun fmtDouble(d: Double, decimals: Int): String = String.format(Locale.US, "%.${decimals}f", d)