package com.lnye.ide.lang

import java.io.File
import java.io.PrintWriter
import java.io.StringWriter
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Paths
import java.security.MessageDigest
import java.util.Base64
import java.util.Calendar
import java.util.TimeZone
import java.util.UUID

/* 玲语言 · 标准库（v1.1 全部能力 + v1.2 原生扩展）
   基础：输出/读入/类型转换 + 数学·文本·数组·文件·字节集·内存·系统·网络·界面
   扩展：时间·JSON·正则·编码·随机·哈希 + 系统原生桥（剪贴板/分享/震动/提示/设备信息/外部 App） */
class Stdlib(private val rt: Interpreter) {
    private val J = Charsets.UTF_8
    private var cwdBase: File = rt.host.cwd()
    private val envOverlay = HashMap<String, String>()

    private fun bi(name: String, fn: (List<Value>) -> Value) = BuiltinV(name, fn)
    private fun arg(a: List<Value>, i: Int): Value = a.getOrNull(i) ?: NullV
    private fun ns(vararg pairs: Pair<String, Value>): MapV { val m = MapV(); for ((k, v) in pairs) m.map[k] = v; return m }

    private fun jsStr(v: Value): String = when (v) {
        is StrV -> v.v
        is NullV -> "null"
        is NumV -> numToStr(v.v)
        is BoolV -> if (v.v) "true" else "false"
        else -> textOf(v)
    }

    private fun toInt(v: Value): Int {
        return when (v) {
            is NumV -> if (!v.v.isFinite()) throw StdError("无法把这个数转成整数") else v.v.toInt()
            is BoolV -> if (v.v) 1 else 0
            is NullV -> 0
            is StrV -> {
                val s = v.v.trim()
                if (!Regex("^[+-]?\\d+$").matches(s)) throw StdError("无法把文本「${v.v}」转成整数")
                s.toIntOrNull() ?: throw StdError("无法把文本「${v.v}」转成整数")
            }
            else -> throw StdError("无法转成整数：${textOf(v)}")
        }
    }

    private fun toLong(v: Value): Long {
        return when (v) {
            is NumV -> if (!v.v.isFinite()) throw StdError("无法把这个数转成整数") else v.v.toLong()
            is StrV -> v.v.trim().toLongOrNull() ?: throw StdError("无法把文本「${v.v}」转成整数")
            else -> toInt(v).toLong()
        }
    }

    private fun toDouble(v: Value): Double {
        return when (v) {
            is NumV -> v.v
            is BoolV -> if (v.v) 1.0 else 0.0
            is NullV -> 0.0
            is StrV -> {
                val s = v.v.trim()
                val n = s.toDoubleOrNull()
                if (s.isEmpty() || n == null || !n.isFinite()) throw StdError("无法把文本「${v.v}」转成小数")
                n
            }
            else -> throw StdError("无法转成小数：${textOf(v)}")
        }
    }

    private fun num(d: Double) = NumV(d)
    private fun bool(b: Boolean) = BoolV(b)
    private fun str(s: String) = StrV(s)
    private fun none(): Value = NullV

    private fun resolve(p: String): File {
        val f = File(p)
        return if (f.isAbsolute) f else File(cwdBase, p)
    }

    private fun callBridge(name: String, args: List<Value>): Value {
        return rt.host.bridge(name, args) ?: throw StdError("当前平台不支持系统能力：$name")
    }

    /* ============================================================ install */

    fun install() {
        val b = rt.builtins

        b["输出"] = bi("输出") { a ->
            val sb = StringBuilder()
            for (i in a.indices) {
                if (i > 0) sb.append(' ')
                sb.append(if (a[i] is StrV) (a[i] as StrV).v else textOf(a[i]))
            }
            sb.append('\n')
            val s = sb.toString()
            rt.onOutput?.invoke(s)
            rt.host.write(s)
            none()
        }
        b["读入"] = bi("读入") { a ->
            val p = arg(a, 0)
            if (!isNullish(p)) { val s = textOf(p); rt.onOutput?.invoke(s); rt.host.write(s) }
            str(rt.host.readLine(textOf(p)) ?: "")
        }
        b["长度"] = bi("长度") { a -> lengthOf(arg(a, 0)) }
        b["类型"] = bi("类型") { a -> str(typeName(arg(a, 0))) }
        b["转整数"] = bi("转整数") { a -> NumV(toInt(arg(a, 0)).toDouble()) }
        b["转小数"] = bi("转小数") { a -> NumV(toDouble(arg(a, 0))) }
        b["转文本"] = bi("转文本") { a -> str(textOf(arg(a, 0))) }
        b["布尔"] = bi("布尔") { a -> bool(truthy(arg(a, 0))) }
        b["出错"] = bi("出错") { a -> val m = arg(a, 0); throw StdError(if (isNullish(m)) "程序出错" else textOf(m)) }
        b["断言"] = bi("断言") { a ->
            val cond = arg(a, 0)
            val msg = arg(a, 1)
            if (!truthy(cond)) throw StdError("断言失败" + if (!isNullish(msg)) "：${textOf(msg)}" else "")
            none()
        }

        b["数学"] = buildMath()
        b["文本"] = buildText()
        b["数组"] = buildArray()
        b["文件"] = buildFile()
        b["字节集"] = buildBytes()
        b["内存"] = buildMemory()
        b["系统"] = buildSystem()
        b["网络"] = buildNet()
        b["注册界面"] = bi("注册界面") { a ->
            val d = arg(a, 0)
            if (d !is MapV) throw StdError("注册界面 需要一个界面描述表（由 #lnye 块生成）")
            rt.uiList.add(d)
            rt.notifyUiChanged(d)
            d
        }
        b["界面"] = buildUi()

        b["时间"] = buildTime()
        b["JSON"] = buildJson()
        b["正则"] = buildRegex()
        b["编码"] = buildCodec()
        b["随机"] = buildRandom()
        b["哈希"] = buildHash()
    }

    private fun lengthOf(v: Value): Value = when (v) {
        is StrV -> NumV(codePointCount(v.v).toDouble())
        is ArrV -> NumV(v.list.size.toDouble())
        is BytesV -> NumV(v.data.size.toDouble())
        is MapV -> NumV(v.map.size.toDouble())
        else -> throw StdError("长度 需要 文本/数组/表/字节集，拿到的是：${textOf(v)}")
    }

    /* ============================================================ 数学 */

    private fun buildMath(): MapV {
        fun nums(a: List<Value>): DoubleArray = DoubleArray(a.size) { jsNumber(a[it]) }
        return ns(
            "圆周率" to bi("圆周率") { _ -> NumV(Math.PI) },
            "自然常数" to bi("自然常数") { _ -> NumV(Math.E) },
            "绝对值" to bi("绝对值") { a -> NumV(Math.abs(jsNumber(arg(a, 0)))) },
            "平方根" to bi("平方根") { a ->
                val n = jsNumber(arg(a, 0)); if (n < 0) throw StdError("负数不能开平方"); NumV(Math.sqrt(n))
            },
            "幂" to bi("幂") { a -> NumV(Math.pow(jsNumber(arg(a, 0)), jsNumber(arg(a, 1)))) },
            "取整" to bi("取整") { a -> NumV(Math.floor(jsNumber(arg(a, 0)))) },
            "向上取整" to bi("向上取整") { a -> NumV(Math.ceil(jsNumber(arg(a, 0)))) },
            "四舍五入" to bi("四舍五入") { a ->
                val n = jsNumber(arg(a, 0))
                val d = arg(a, 1)
                if (isNullish(d)) NumV(Math.round(n).toDouble())
                else { val k = Math.pow(10.0, toInt(d).toDouble()); NumV(Math.round(n * k) / k) }
            },
            "最大值" to bi("最大值") { a -> if (a.isEmpty()) NumV(Double.NaN) else { var m = nums(a)[0]; for (i in 1 until a.size) m = Math.max(m, jsNumber(a[i])); NumV(m) } },
            "最小值" to bi("最小值") { a -> if (a.isEmpty()) NumV(Double.NaN) else { var m = nums(a)[0]; for (i in 1 until a.size) m = Math.min(m, jsNumber(a[i])); NumV(m) } },
            "随机数" to bi("随机数") { _ -> NumV(Math.random()) },
            "随机整数" to bi("随机整数") { a -> randomInt(arg(a, 0), arg(a, 1)) },
            "正弦" to bi("正弦") { a -> NumV(Math.sin(jsNumber(arg(a, 0)))) },
            "余弦" to bi("余弦") { a -> NumV(Math.cos(jsNumber(arg(a, 0)))) },
            "正切" to bi("正切") { a -> NumV(Math.tan(jsNumber(arg(a, 0)))) },
            "取符号" to bi("取符号") { a -> val n = jsNumber(arg(a, 0)); NumV(if (n > 0) 1.0 else if (n < 0) -1.0 else 0.0) },
            /* v1.2 扩展 */
            "对数" to bi("对数") { a -> NumV(Math.log(jsNumber(arg(a, 0)))) },
            "对数10" to bi("对数10") { a -> NumV(Math.log10(jsNumber(arg(a, 0)))) },
            "指数" to bi("指数") { a -> NumV(Math.exp(jsNumber(arg(a, 0)))) },
            "反正弦" to bi("反正弦") { a -> NumV(Math.asin(jsNumber(arg(a, 0)))) },
            "反余弦" to bi("反余弦") { a -> NumV(Math.acos(jsNumber(arg(a, 0)))) },
            "反正切" to bi("反正切") { a -> NumV(Math.atan(jsNumber(arg(a, 0)))) },
            "角度转弧度" to bi("角度转弧度") { a -> NumV(Math.toRadians(jsNumber(arg(a, 0)))) },
            "弧度转角度" to bi("弧度转角度") { a -> NumV(Math.toDegrees(jsNumber(arg(a, 0)))) },
            "最大公约数" to bi("最大公约数") { a ->
                var x = Math.abs(toLong(arg(a, 0))); var y = Math.abs(toLong(arg(a, 1)))
                while (y != 0L) { val t = x % y; x = y; y = t }
                NumV(x.toDouble())
            },
            "最小公倍数" to bi("最小公倍数") { a ->
                val x = Math.abs(toLong(arg(a, 0))); val y = Math.abs(toLong(arg(a, 1)))
                if (x == 0L || y == 0L) NumV(0.0) else {
                    var p = x; var q = y
                    while (q != 0L) { val t = p % q; p = q; q = t }
                    NumV((x / p * y).toDouble())
                }
            },
            "保留小数" to bi("保留小数") { a -> str(fmtDouble(jsNumber(arg(a, 0)), toInt(arg(a, 1)))) }
        )
    }

    private fun randomInt(lo: Value, hi: Value): NumV {
        var a = toInt(lo); var bb = toInt(hi)
        if (a > bb) { val t = a; a = bb; bb = t }
        return NumV((a + Math.floor(Math.random() * (bb - a + 1))).toDouble())
    }

    /* ============================================================ 文本 */

    private fun findText(s: String, sub: String, start: Int): Int {
        val a = codePoints(s); val b = codePoints(sub)
        if (b.isEmpty()) return Math.max(0, Math.min(start, a.size))
        val s0 = Math.max(0, start)
        var i = s0
        outer@ while (i + b.size <= a.size) {
            for (j in b.indices) if (a[i + j] != b[j]) { i++; continue@outer }
            return i
        }
        return -1
    }

    private fun buildText(): MapV = ns(
        "长度" to bi("文本.长度") { a -> NumV(codePointCount(jsStr(arg(a, 0))).toDouble()) },
        "取字符" to bi("文本.取字符") { a ->
            val cps = codePoints(jsStr(arg(a, 0))); val k = toInt(arg(a, 1))
            if (k < 0 || k >= cps.size) throw StdError("文本下标越界：$k（长度 ${cps.size}）")
            str(cpToStr(cps[k]))
        },
        "子串" to bi("文本.子串") { a ->
            val cps = codePoints(jsStr(arg(a, 0)))
            var k = if (truthy(arg(a, 1))) toInt(arg(a, 1)) else 0
            if (k < 0) k = 0
            val lenV = arg(a, 2)
            var e = if (isNullish(lenV)) cps.size else k + toInt(lenV)
            if (e > cps.size) e = cps.size
            if (e < k) e = k
            if (k >= cps.size) str("") else str(String(cps, k, e - k))
        },
        "分割" to bi("文本.分割") { a ->
            val s = jsStr(arg(a, 0)); val d = arg(a, 1)
            if (isNullish(d) || (d is StrV && d.v.isEmpty())) {
                val cps = codePoints(s); val out = ArrV(); for (cp in cps) out.list.add(str(cpToStr(cp))); out
            } else {
                val out = ArrV(); for (part in s.split(jsStr(d))) out.list.add(str(part)); out
            }
        },
        "连接" to bi("文本.连接") { a ->
            val arr = arg(a, 0)
            if (arr !is ArrV) throw StdError("文本.连接 的第一个参数要是数组")
            val sepV = arg(a, 1)
            val sep = if (isNullish(sepV)) "" else jsStr(sepV)
            str(arr.list.joinToString(sep) { textOf(it) })
        },
        "查找" to bi("文本.查找") { a -> NumV(findText(jsStr(arg(a, 0)), jsStr(arg(a, 1)), if (truthy(arg(a, 2))) toInt(arg(a, 2)) else 0).toDouble()) },
        "包含" to bi("文本.包含") { a -> bool(findText(jsStr(arg(a, 0)), jsStr(arg(a, 1)), 0) >= 0) },
        "替换" to bi("文本.替换") { a ->
            val s = jsStr(arg(a, 0)); val old = jsStr(arg(a, 1)); val nw = jsStr(arg(a, 2))
            if (old.isEmpty()) str(s) else str(s.replace(old, nw))
        },
        "去空白" to bi("文本.去空白") { a -> str(jsStr(arg(a, 0)).trim()) },
        "去左空白" to bi("文本.去左空白") { a -> str(jsStr(arg(a, 0)).trimStart()) },
        "去右空白" to bi("文本.去右空白") { a -> str(jsStr(arg(a, 0)).trimEnd()) },
        "转大写" to bi("文本.转大写") { a -> str(jsStr(arg(a, 0)).uppercase()) },
        "转小写" to bi("文本.转小写") { a -> str(jsStr(arg(a, 0)).lowercase()) },
        "开头是" to bi("文本.开头是") { a -> bool(jsStr(arg(a, 0)).startsWith(jsStr(arg(a, 1)))) },
        "结尾是" to bi("文本.结尾是") { a -> bool(jsStr(arg(a, 0)).endsWith(jsStr(arg(a, 1)))) },
        "重复" to bi("文本.重复") { a ->
            val n = toInt(arg(a, 1)); if (n < 0) throw StdError("重复次数不能是负数"); str(jsStr(arg(a, 0)).repeat(n))
        },
        "反转" to bi("文本.反转") { a ->
            val cps = codePoints(jsStr(arg(a, 0))); val sb = StringBuilder(); for (i in cps.indices.reversed()) sb.appendCodePoint(cps[i]); str(sb.toString())
        },
        "字符" to bi("文本.字符") { a -> str(cpToStr(toInt(arg(a, 0)))) },
        "码点" to bi("文本.码点") { a ->
            val cps = codePoints(jsStr(arg(a, 0))); if (cps.isEmpty()) throw StdError("空文本没有码点"); NumV(cps[0].toDouble())
        },
        "格式化" to bi("文本.格式化") { a ->
            val tpl = jsStr(arg(a, 0)); var idx = 1
            val sb = StringBuilder(); var i = 0
            while (i < tpl.length) {
                if (tpl[i] == '{' && i + 1 < tpl.length && tpl[i + 1] == '}') {
                    if (idx < a.size) sb.append(textOf(a[idx++])) else sb.append("{}")
                    i += 2
                } else { sb.append(tpl[i]); i++ }
            }
            str(sb.toString())
        },
        /* v1.2 扩展 */
        "左" to bi("文本.左") { a ->
            val cps = codePoints(jsStr(arg(a, 0))); val n = Math.max(0, Math.min(toInt(arg(a, 1)), cps.size))
            if (n == 0) str("") else str(String(cps, 0, n))
        },
        "右" to bi("文本.右") { a ->
            val cps = codePoints(jsStr(arg(a, 0))); val n = Math.max(0, Math.min(toInt(arg(a, 1)), cps.size))
            if (n == 0) str("") else str(String(cps, cps.size - n, n))
        },
        "补左" to bi("文本.补左") { a ->
            val s = jsStr(arg(a, 0)); val w = toInt(arg(a, 1)); val c = if (isNullish(arg(a, 2))) " " else jsStr(arg(a, 2))
            val cur = codePointCount(s)
            if (cur >= w || c.isEmpty()) str(s) else str(c.repeat(w - cur) + s)
        },
        "补右" to bi("文本.补右") { a ->
            val s = jsStr(arg(a, 0)); val w = toInt(arg(a, 1)); val c = if (isNullish(arg(a, 2))) " " else jsStr(arg(a, 2))
            val cur = codePointCount(s)
            if (cur >= w || c.isEmpty()) str(s) else str(s + c.repeat(w - cur))
        },
        "是数字" to bi("文本.是数字") { a -> bool(jsStr(arg(a, 0)).trim().toDoubleOrNull() != null) },
        "按行分割" to bi("文本.按行分割") { a ->
            val out = ArrV(); val s = jsStr(arg(a, 0)).replace("\r\n", "\n").replace('\r', '\n')
            for (line in s.split("\n")) out.list.add(str(line)); out
        },
        "计数" to bi("文本.计数") { a ->
            val s = jsStr(arg(a, 0)); val sub = jsStr(arg(a, 1))
            if (sub.isEmpty()) NumV(codePointCount(s).toDouble() + 1) else {
                var c = 0; var idx = 0
                while (true) { val p = s.indexOf(sub, idx); if (p < 0) break; c++; idx = p + sub.length }
                NumV(c.toDouble())
            }
        }
    )

    /* ============================================================ 数组 */

    private fun needArr(v: Value, who: String): ArrV {
        if (v !is ArrV) throw StdError("$who 需要数组")
        return v
    }

    private fun buildArray(): MapV = ns(
        "长度" to bi("数组.长度") { a -> NumV(needArr(arg(a, 0), "数组.长度").list.size.toDouble()) },
        "添加" to bi("数组.添加") { a -> val arr = needArr(arg(a, 0), "数组.添加"); arr.list.add(arg(a, 1)); NumV(arr.list.size.toDouble()) },
        "插入" to bi("数组.插入") { a ->
            val arr = needArr(arg(a, 0), "数组.插入"); val k = toInt(arg(a, 1))
            if (k < 0 || k > arr.list.size) throw StdError("数组.插入 下标越界：$k")
            arr.list.add(k, arg(a, 2)); NumV(arr.list.size.toDouble())
        },
        "删除" to bi("数组.删除") { a ->
            val arr = needArr(arg(a, 0), "数组.删除"); val k = toInt(arg(a, 1))
            if (k < 0 || k >= arr.list.size) throw StdError("数组.删除 下标越界：$k")
            arr.list.removeAt(k)
        },
        "包含" to bi("数组.包含") { a -> val arr = needArr(arg(a, 0), "数组.包含"); bool(arr.list.any { valEquals(it, arg(a, 1)) }) },
        "查找" to bi("数组.查找") { a ->
            val arr = needArr(arg(a, 0), "数组.查找")
            var idx = -1; for (i in arr.list.indices) if (valEquals(arr.list[i], arg(a, 1))) { idx = i; break }
            NumV(idx.toDouble())
        },
        "切片" to bi("数组.切片") { a ->
            val arr = needArr(arg(a, 0), "数组.切片")
            var k = if (truthy(arg(a, 1))) toInt(arg(a, 1)) else 0
            if (k < 0) k = 0
            val lenV = arg(a, 2)
            var e = if (isNullish(lenV)) arr.list.size else k + toInt(lenV)
            if (e > arr.list.size) e = arr.list.size
            if (e < k) e = k
            val out = ArrV()
            if (k < arr.list.size) out.list.addAll(arr.list.subList(k, e))
            out
        },
        "连接" to bi("数组.连接") { a ->
            val arr = needArr(arg(a, 0), "数组.连接")
            val sep = if (isNullish(arg(a, 1))) "" else jsStr(arg(a, 1))
            str(arr.list.joinToString(sep) { textOf(it) })
        },
        "反转" to bi("数组.反转") { a -> val arr = needArr(arg(a, 0), "数组.反转"); arr.list.reverse(); arr },
        "复制" to bi("数组.复制") { a -> val arr = needArr(arg(a, 0), "数组.复制"); ArrV(ArrayList(arr.list)) },
        "清空" to bi("数组.清空") { a -> needArr(arg(a, 0), "数组.清空").list.clear(); none() },
        "排序" to bi("数组.排序") { a ->
            val arr = needArr(arg(a, 0), "数组.排序")
            arr.list.sortWith { x, y ->
                if (x is NumV && y is NumV) x.v.compareTo(y.v)
                else { val sx = textOf(x); val sy = textOf(y); sx.compareTo(sy) }
            }
            arr
        },
        /* v1.2 扩展 */
        "求和" to bi("数组.求和") { a ->
            val arr = needArr(arg(a, 0), "数组.求和"); var s = 0.0
            for (v in arr.list) { if (v !is NumV) throw StdError("数组.求和 只能算数字数组，遇到了：${textOf(v)}"); s += v.v }
            NumV(s)
        },
        "去重" to bi("数组.去重") { a ->
            val arr = needArr(arg(a, 0), "数组.去重"); val out = ArrV()
            for (v in arr.list) if (out.list.none { valEquals(it, v) }) out.list.add(v)
            out
        },
        "合并" to bi("数组.合并") { a ->
            val x = needArr(arg(a, 0), "数组.合并"); val y = needArr(arg(a, 1), "数组.合并")
            ArrV(ArrayList(x.list).also { it.addAll(y.list) })
        },
        "计数" to bi("数组.计数") { a -> val arr = needArr(arg(a, 0), "数组.计数"); NumV(arr.list.count { valEquals(it, arg(a, 1)) }.toDouble()) }
    )

    /* ============================================================ 字节集 */

    private fun needBytes(v: Value, who: String): BytesV {
        if (v !is BytesV) throw StdError("$who 需要字节集，拿到的却是：${textOf(v)}")
        return v
    }

    private fun buildBytes(): MapV = ns(
        "从文本" to bi("字节集.从文本") { a -> BytesV(jsStr(arg(a, 0)).toByteArray(J)) },
        "转文本" to bi("字节集.转文本") { a -> str(String(needBytes(arg(a, 0), "字节集.转文本").data, J)) },
        "长度" to bi("字节集.长度") { a -> NumV(needBytes(arg(a, 0), "字节集.长度").data.size.toDouble()) },
        "取" to bi("字节集.取") { a ->
            val b = needBytes(arg(a, 0), "字节集.取"); val k = toInt(arg(a, 1))
            if (k < 0 || k >= b.data.size) throw StdError("字节集下标越界：$k（长度 ${b.data.size}）")
            NumV((b.data[k].toInt() and 255).toDouble())
        },
        "设" to bi("字节集.设") { a ->
            val b = needBytes(arg(a, 0), "字节集.设"); val k = toInt(arg(a, 1))
            if (k < 0 || k >= b.data.size) throw StdError("字节集下标越界：$k（长度 ${b.data.size}）")
            b.data[k] = (toInt(arg(a, 2)) and 255).toByte(); none()
        },
        "十六进制" to bi("字节集.十六进制") { a -> str(hexOf(needBytes(arg(a, 0), "字节集.十六进制").data)) },
        "从十六进制" to bi("字节集.从十六进制") { a ->
            val s = jsStr(arg(a, 0)).trim()
            if (s.length % 2 != 0 || !Regex("^[0-9a-fA-F]*$").matches(s)) throw StdError("字节集.从十六进制：不是合法的十六进制文本")
            BytesV(bytesFromHex(s))
        },
        "切片" to bi("字节集.切片") { a ->
            val b = needBytes(arg(a, 0), "字节集.切片")
            var k = if (truthy(arg(a, 1))) toInt(arg(a, 1)) else 0
            if (k < 0) k = 0
            val lenV = arg(a, 2)
            var e = if (isNullish(lenV)) b.data.size else k + toInt(lenV)
            if (e > b.data.size) e = b.data.size
            if (e < k) e = k
            BytesV(if (k >= b.data.size) ByteArray(0) else b.data.copyOfRange(k, e))
        },
        "合并" to bi("字节集.合并") { a ->
            val x = needBytes(arg(a, 0), "字节集.合并"); val y = needBytes(arg(a, 1), "字节集.合并")
            BytesV(x.data + y.data)
        }
    )

    /* ============================================================ 内存（1MB 线性地址空间） */

    private inner class LinearMemory {
        val total = 1024 * 1024
        val base = 4096
        val buf = ByteArray(total)
        val free = ArrayList<IntArray>()   // [地址, 大小]
        val used = LinkedHashMap<Int, Int>() // 地址 -> 大小
        val align = 8

        init { free.add(intArrayOf(base, total - base)) }

        fun check(addr: Int, len: Int, what: String) {
            if (addr < base || addr + len > total || len < 0 || addr < 0) {
                throw StdError("内存访问越界：$what 地址 $addr，长度 $len（合法范围 $base ~ ${total - 1}）")
            }
            var blockStart = -1; var blockEnd = -1
            for ((s, sz) in used) if (addr >= s && addr < s + sz) { blockStart = s; blockEnd = s + sz; break }
            if (blockStart < 0 || addr + len > blockEnd) throw StdError("内存访问越界：$what 地址 $addr 长度 $len 超出了已申请的内存块（请先 内存.申请 足够大小）")
        }
        fun alloc(bytes: Int): Int {
            if (bytes <= 0) throw StdError("内存.申请 的字节数必须大于 0")
            val need = ((bytes + align - 1) / align) * align
            for (i in free.indices) {
                val blk = free[i]
                if (blk[1] < need) continue
                val addr = blk[0]
                if (blk[1] == need) free.removeAt(i) else { blk[0] += need; blk[1] -= need }
                used[addr] = need
                java.util.Arrays.fill(buf, addr, addr + need, 0)
                return addr
            }
            throw StdError("内存不足：申请 $bytes 字节失败（已用 ${used() } 字节，总 $total 字节）")
        }
        fun release(addr: Int) {
            val sz = used.remove(addr) ?: throw StdError("内存.释放：地址 $addr 不是用 内存.申请 得到的有效块")
            free.add(intArrayOf(addr, sz))
            free.sortBy { it[0] }
            var i = 0
            while (i + 1 < free.size) {
                if (free[i][0] + free[i][1] == free[i + 1][0]) { free[i][1] += free[i + 1][1]; free.removeAt(i + 1) } else i++
            }
        }
        fun used(): Int = used.values.sum()
        fun readInt(addr: Int): Int = (buf[addr].toInt() and 255) or ((buf[addr + 1].toInt() and 255) shl 8) or ((buf[addr + 2].toInt() and 255) shl 16) or ((buf[addr + 3].toInt() and 255) shl 24)
        fun writeInt(addr: Int, v: Int) { buf[addr] = v.toByte(); buf[addr + 1] = (v shr 8).toByte(); buf[addr + 2] = (v shr 16).toByte(); buf[addr + 3] = (v shr 24).toByte() }
    }

    private fun buildMemory(): MapV {
        val m = LinearMemory()
        return ns(
            "总大小" to NumV(m.total.toDouble()),
            "基址" to NumV(m.base.toDouble()),
            "申请" to bi("内存.申请") { a -> NumV(m.alloc(toInt(arg(a, 0))).toDouble()) },
            "释放" to bi("内存.释放") { a -> m.release(toInt(arg(a, 0))); none() },
            "已用" to bi("内存.已用") { _ -> NumV(m.used().toDouble()) },
            "读字节" to bi("内存.读字节") { a -> val ad = toInt(arg(a, 0)); m.check(ad, 1, "读字节"); NumV((m.buf[ad].toInt() and 255).toDouble()) },
            "写字节" to bi("内存.写字节") { a -> val ad = toInt(arg(a, 0)); m.check(ad, 1, "写字节"); m.buf[ad] = (toInt(arg(a, 1)) and 255).toByte(); none() },
            "读整数" to bi("内存.读整数") { a -> val ad = toInt(arg(a, 0)); m.check(ad, 4, "读整数"); NumV(m.readInt(ad).toDouble()) },
            "写整数" to bi("内存.写整数") { a -> val ad = toInt(arg(a, 0)); m.check(ad, 4, "写整数"); m.writeInt(ad, toInt(arg(a, 1))); none() },
            "读浮点" to bi("内存.读浮点") { a ->
                val ad = toInt(arg(a, 0)); m.check(ad, 8, "读浮点")
                NumV(ByteBuffer.wrap(m.buf, ad, 8).order(ByteOrder.LITTLE_ENDIAN).double)
            },
            "写浮点" to bi("内存.写浮点") { a ->
                val ad = toInt(arg(a, 0)); m.check(ad, 8, "写浮点")
                ByteBuffer.wrap(m.buf, ad, 8).order(ByteOrder.LITTLE_ENDIAN).putDouble(toDouble(arg(a, 1))); none()
            },
            "写文本" to bi("内存.写文本") { a ->
                val ad = toInt(arg(a, 0)); val bytes = jsStr(arg(a, 1)).toByteArray(J)
                m.check(ad, bytes.size + 1, "写文本")
                System.arraycopy(bytes, 0, m.buf, ad, bytes.size); m.buf[ad + bytes.size] = 0
                NumV(bytes.size.toDouble())
            },
            "读文本" to bi("内存.读文本") { a ->
                val ad = toInt(arg(a, 0)); val len = toInt(arg(a, 1)); m.check(ad, len, "读文本")
                var end = ad + len; if (m.buf[end - 1].toInt() == 0) end--
                str(String(m.buf, ad, end - ad, J))
            },
            "拷贝" to bi("内存.拷贝") { a ->
                val dst = toInt(arg(a, 0)); val src = toInt(arg(a, 1)); val len = toInt(arg(a, 2))
                m.check(dst, len, "拷贝(目的)"); m.check(src, len, "拷贝(源)")
                System.arraycopy(m.buf, src, m.buf, dst, len); none()
            },
            "填" to bi("内存.填") { a ->
                val ad = toInt(arg(a, 0)); val v = (toInt(arg(a, 1)) and 255).toByte(); val len = toInt(arg(a, 2))
                m.check(ad, len, "填"); java.util.Arrays.fill(m.buf, ad, ad + len, v); none()
            }
        )
    }

    /* ============================================================ 文件 */

    private fun needFile(p: String, what: String): File {
        val f = resolve(p)
        if (!f.exists()) throw StdError("ENOENT：没有找到文件：$p")
        return f
    }

    private fun dirnameOf(p: String): String {
        val idx = p.trimEnd('/').lastIndexOf('/')
        return when {
            idx < 0 -> "."
            idx == 0 -> "/"
            else -> p.trimEnd('/').substring(0, idx)
        }
    }

    private fun buildFile(): MapV = ns(
        "读文本" to bi("文件.读文本") { a ->
            val p = jsStr(arg(a, 0)); val f = needFile(p, "读文本")
            try { str(f.readText(J).removePrefix("\uFEFF")) } catch (e: Exception) { throw StdError("EIO：读取失败：${e.message}") }
        },
        "写文本" to bi("文件.写文本") { a ->
            val p = jsStr(arg(a, 0)); val f = resolve(p)
            try { f.parentFile?.let { if (!it.exists()) throw StdError("ENOENT：目录不存在：${it.path}") }; f.writeText(jsStr(arg(a, 1)), J) }
            catch (e: StdError) { throw e } catch (e: Exception) { throw StdError("EIO：写入失败：${e.message}") }
            none()
        },
        "追加文本" to bi("文件.追加文本") { a ->
            val p = jsStr(arg(a, 0)); val f = resolve(p)
            try { f.appendText(jsStr(arg(a, 1)), J) } catch (e: Exception) { throw StdError("EIO：追加失败：${e.message}") }
            none()
        },
        "存在" to bi("文件.存在") { a -> bool(resolve(jsStr(arg(a, 0))).exists()) },
        "删除" to bi("文件.删除") { a ->
            val p = jsStr(arg(a, 0)); val f = resolve(p)
            if (!f.exists()) throw StdError("ENOENT：没有找到：$p")
            val ok = if (f.isDirectory) f.delete() else f.delete()
            if (!ok) throw StdError("删除失败：$p（目录非空或没有权限）")
            none()
        },
        "改名" to bi("文件.改名") { a ->
            val from = needFile(jsStr(arg(a, 0)), "改名"); val to = resolve(jsStr(arg(a, 1)))
            if (!from.renameTo(to)) throw StdError("改名失败：${from.path} → ${to.path}")
            none()
        },
        "复制" to bi("文件.复制") { a ->
            val from = needFile(jsStr(arg(a, 0)), "复制"); val to = resolve(jsStr(arg(a, 1)))
            try { from.inputStream().use { ins -> to.outputStream().use { out -> ins.copyTo(out) } } } catch (e: Exception) { throw StdError("复制失败：${e.message}") }
            none()
        },
        "列目录" to bi("文件.列目录") { a ->
            val p = if (isNullish(arg(a, 0))) "." else jsStr(arg(a, 0))
            val f = resolve(p)
            if (!f.isDirectory) throw StdError("ENOENT：不是目录或不存在：$p")
            val names = f.list() ?: throw StdError("读取目录失败：$p")
            names.sort()
            val out = ArrV(); for (n in names) out.list.add(str(n)); out
        },
        "取大小" to bi("文件.取大小") { a -> NumV(needFile(jsStr(arg(a, 0)), "取大小").length().toDouble()) },
        "是目录" to bi("文件.是目录") { a -> bool(resolve(jsStr(arg(a, 0))).isDirectory) },
        "创建目录" to bi("文件.创建目录") { a ->
            val f = resolve(jsStr(arg(a, 0)))
            if (!f.mkdirs() && !f.isDirectory) throw StdError("创建目录失败：${f.path}")
            none()
        },
        "读字节" to bi("文件.读字节") { a ->
            val f = needFile(jsStr(arg(a, 0)), "读字节")
            try { BytesV(f.readBytes()) } catch (e: Exception) { throw StdError("EIO：读取失败：${e.message}") }
        },
        "写字节" to bi("文件.写字节") { a ->
            val f = resolve(jsStr(arg(a, 0))); val b = needBytes(arg(a, 1), "文件.写字节")
            try { f.writeBytes(b.data) } catch (e: Exception) { throw StdError("EIO：写入失败：${e.message}") }
            none()
        },
        "路径拼接" to bi("文件.路径拼接") { a ->
            if (a.isEmpty()) str("")
            else {
                val first = jsStr(a[0])
                val rest = Array(a.size - 1) { jsStr(a[it + 1]) }
                try { str(Paths.get(first, *rest).normalize().toString()) } catch (e: Exception) { str((listOf(first) + rest).joinToString("/")) }
            }
        },
        "取文件名" to bi("文件.取文件名") { a -> str(File(jsStr(arg(a, 0))).name) },
        "取目录" to bi("文件.取目录") { a -> str(dirnameOf(jsStr(arg(a, 0)))) },
        /* v1.2 扩展 */
        "取扩展名" to bi("文件.取扩展名") { a ->
            val n = File(jsStr(arg(a, 0))).name; val i = n.lastIndexOf('.')
            str(if (i <= 0) "" else n.substring(i + 1))
        },
        "取绝对路径" to bi("文件.取绝对路径") { a -> str(resolve(jsStr(arg(a, 0))).absolutePath) },
        "修改时间" to bi("文件.修改时间") { a -> NumV(needFile(jsStr(arg(a, 0)), "修改时间").lastModified().toDouble()) },
        "工作目录" to bi("文件.工作目录") { _ -> str(cwdBase.absolutePath) }
    )

    /* ============================================================ 系统 */

    private fun formatTime(ts: Long?, fmt: String): String {
        val cal = Calendar.getInstance()
        if (ts != null) cal.timeInMillis = ts
        fun p2(n: Int) = if (n < 10) "0$n" else n.toString()
        var s = fmt
        s = s.replace("YYYY", cal.get(Calendar.YEAR).toString())
        s = s.replace("MM", p2(cal.get(Calendar.MONTH) + 1))
        s = s.replace("DD", p2(cal.get(Calendar.DAY_OF_MONTH)))
        s = s.replace("HH", p2(cal.get(Calendar.HOUR_OF_DAY)))
        s = s.replace("mm", p2(cal.get(Calendar.MINUTE)))
        s = s.replace("ss", p2(cal.get(Calendar.SECOND)))
        s = s.replace("SSS", cal.get(Calendar.MILLISECOND).toString().padStart(3, '0'))
        return s
    }

    private fun runCommand(cmd: String, params: Value): Value {
        val pb: ProcessBuilder
        if (params is ArrV) {
            val list = ArrayList<String>(); list.add(cmd); for (v in params.list) list.add(textOf(v))
            pb = ProcessBuilder(list)
        } else {
            val isWin = System.getProperty("os.name", "").lowercase().contains("win")
            pb = if (isWin) ProcessBuilder("cmd", "/c", cmd) else ProcessBuilder("sh", "-c", cmd)
        }
        val result = MapV()
        try {
            val p = pb.start()
            val outW = StringWriter(); val errW = StringWriter()
            // 同时读两条输出流，避免缓冲区写满卡住子进程
            val t1 = Thread { try { p.inputStream.readBytes().let { outW.write(String(it, J)) } } catch (_: Exception) {} }
            val t2 = Thread { try { p.errorStream.readBytes().let { errW.write(String(it, J)) } } catch (_: Exception) {} }
            t1.start(); t2.start()
            val done = p.waitFor(60, java.util.concurrent.TimeUnit.SECONDS)
            if (!done) p.destroyForcibly()
            t1.join(2000); t2.join(2000)
            result.map["状态"] = NumV((if (done) p.exitValue() else -1).toDouble())
            result.map["输出"] = str(outW.toString())
            result.map["错误"] = str(errW.toString())
        } catch (e: Exception) {
            throw StdError("运行命令失败：${e.message}")
        }
        return result
    }

    private fun buildSystem(): MapV = ns(
        "运行命令" to bi("系统.运行命令") { a -> runCommand(jsStr(arg(a, 0)), arg(a, 1)) },
        "环境变量" to bi("系统.环境变量") { a ->
            val k = jsStr(arg(a, 0))
            val v = envOverlay[k] ?: System.getenv(k)
            if (v == null) NullV else str(v)
        },
        "设环境变量" to bi("系统.设环境变量") { a -> envOverlay[jsStr(arg(a, 0))] = jsStr(arg(a, 1)); none() },
        "参数" to bi("系统.参数") { _ -> val out = ArrV(); for (s in rt.host.args()) out.list.add(str(s)); out },
        "当前目录" to bi("系统.当前目录") { _ -> str(cwdBase.absolutePath) },
        "切换目录" to bi("系统.切换目录") { a ->
            val f = resolve(jsStr(arg(a, 0)))
            if (!f.isDirectory) throw StdError("ENOENT：目录不存在：${f.path}")
            cwdBase = f; none()
        },
        "平台" to bi("系统.平台") { _ -> str(rt.host.platform()) },
        "主机名" to bi("系统.主机名") { _ -> str(rt.host.hostname()) },
        "进程号" to bi("系统.进程号") { _ ->
            val pid = rt.host.bridge("进程号", emptyList())
            if (pid is NumV) pid else NumV(0.0)
        },
        "时间" to bi("系统.时间") { _ -> NumV(System.currentTimeMillis().toDouble()) },
        "睡眠" to bi("系统.睡眠") { a ->
            val ms = Math.max(0, toInt(arg(a, 0)))
            if (ms > 0) try { Thread.sleep(ms.toLong()) } catch (_: InterruptedException) {}
            none()
        },
        "格式化时间" to bi("系统.格式化时间") { a ->
            val t = arg(a, 0); val f = arg(a, 1)
            val ts = if (isNullish(t)) null else jsNumber(t).toLong()
            str(formatTime(ts, if (isNullish(f)) "YYYY-MM-DD HH:mm:ss" else jsStr(f)))
        },
        "退出" to bi("系统.退出") { a -> throw ExitSignal(if (isNullish(arg(a, 0))) 0 else toInt(arg(a, 0))) },

        /* v1.2 系统原生桥（Android 上真正调用系统能力；其他环境报"不支持"） */
        "剪贴板读" to bi("系统.剪贴板读") { _ -> callBridge("剪贴板读", emptyList()) },
        "剪贴板写" to bi("系统.剪贴板写") { a -> callBridge("剪贴板写", listOf(str(textOf(arg(a, 0))))) },
        "分享" to bi("系统.分享") { a -> callBridge("分享", listOf(str(textOf(arg(a, 0))), str(textOf(arg(a, 1) ?: NullV)))) },
        "震动" to bi("系统.震动") { a -> callBridge("震动", listOf(NumV(if (isNullish(arg(a, 0))) 200.0 else jsNumber(arg(a, 0))))) },
        "提示" to bi("系统.提示") { a -> callBridge("提示", listOf(str(textOf(arg(a, 0))))) },
        "设备信息" to bi("系统.设备信息") { _ -> callBridge("设备信息", emptyList()) },
        "网络状态" to bi("系统.网络状态") { _ -> callBridge("网络状态", emptyList()) },
        "打开链接" to bi("系统.打开链接") { a -> callBridge("打开链接", listOf(str(textOf(arg(a, 0))))) },
        "拨号" to bi("系统.拨号") { a -> callBridge("拨号", listOf(str(textOf(arg(a, 0))))) },
        "发短信" to bi("系统.发短信") { a -> callBridge("发短信", listOf(str(textOf(arg(a, 0))), str(textOf(arg(a, 1) ?: NullV)))) },
        "打开应用" to bi("系统.打开应用") { a -> callBridge("打开应用", listOf(str(textOf(arg(a, 0))))) },
        "手电筒" to bi("系统.手电筒") { a ->
            val act = if (isNullish(arg(a, 0))) "切换" else textOf(arg(a, 0))
            callBridge("手电筒", listOf(str(act)))
        },
        "手电筒状态" to bi("系统.手电筒状态") { _ -> callBridge("手电筒", listOf(str("状态"))) },
        "音量" to bi("系统.音量") { a ->
            val kind = if (isNullish(arg(a, 0))) "媒体" else textOf(arg(a, 0))
            val v = if (isNullish(arg(a, 1))) NullV else NumV(jsNumber(arg(a, 1)))
            callBridge("音量", listOf(str(kind), v))
        },
        "铃声模式" to bi("系统.铃声模式") { a ->
            if (isNullish(arg(a, 0))) callBridge("铃声模式", emptyList())
            else callBridge("铃声模式", listOf(str(textOf(arg(a, 0)))))
        },
        "亮度" to bi("系统.亮度") { a ->
            if (isNullish(arg(a, 0))) callBridge("亮度", emptyList())
            else callBridge("亮度", listOf(NumV(jsNumber(arg(a, 0)))))
        },
        "电池" to bi("系统.电池") { _ -> callBridge("电池", emptyList()) },
        "保持常亮" to bi("系统.保持常亮") { a -> callBridge("保持常亮", listOf(if (isNullish(arg(a, 0))) BoolV(true) else BoolV(truthy(arg(a, 0))))) },
        "通知" to bi("系统.通知") { a ->
            callBridge("通知", listOf(str(textOf(arg(a, 0))), str(textOf(arg(a, 1) ?: NullV))))
        },
        "定位" to bi("系统.定位") { _ -> callBridge("定位", emptyList()) },
        "传感器" to bi("系统.传感器") { a -> callBridge("传感器", listOf(str(if (isNullish(arg(a, 0))) "光线" else textOf(arg(a, 0))))) },
        "播放音频" to bi("系统.播放音频") { a -> callBridge("播放音频", listOf(str(textOf(arg(a, 0))))) },
        "停止音频" to bi("系统.停止音频") { _ -> callBridge("停止音频", emptyList()) },
        "保存到下载" to bi("系统.保存到下载") { a ->
            callBridge("保存到下载", listOf(str(textOf(arg(a, 0))), str(textOf(arg(a, 1) ?: NullV))))
        },
        "拍照" to bi("系统.拍照") { a -> callBridge("拍照", listOf(str(if (isNullish(arg(a, 0))) "" else textOf(arg(a, 0))))) },
        "相机" to bi("系统.相机") { a -> callBridge("拍照", listOf(str(if (isNullish(arg(a, 0))) "" else textOf(arg(a, 0))))) },
        "应用目录" to bi("系统.应用目录") { _ -> str(cwdBase.absolutePath) }
    )

    /* ============================================================ 网络 */

    private fun request(methodV: Value, urlV: Value, bodyV: Value, headV: Value, timeoutV: Value): MapV {
        val method = (if (isNullish(methodV)) "GET" else textOf(methodV)).uppercase()
        val urlStr = textOf(urlV)
        val body = if (isNullish(bodyV)) "" else textOf(bodyV)
        val timeout = if (isNullish(timeoutV)) 15000 else toInt(timeoutV)
        val res = MapV()
        res.map["成功"] = BoolV(false); res.map["状态"] = NumV(0.0); res.map["内容"] = StrV(""); res.map["头"] = MapV(); res.map["错误"] = StrV("")
        try {
            val conn = URL(urlStr).openConnection() as HttpURLConnection
            conn.requestMethod = if (method == "PATCH") "POST" else method
            conn.connectTimeout = timeout
            conn.readTimeout = timeout
            conn.instanceFollowRedirects = true
            if (headV is MapV) for ((k, v) in headV.map) conn.setRequestProperty(k, textOf(v))
            if (body.isNotEmpty() && method != "GET" && method != "HEAD") {
                conn.doOutput = true
                val bytes = body.toByteArray(J)
                conn.setRequestProperty("Content-Length", bytes.size.toString())
                conn.outputStream.use { it.write(bytes) }
            }
            val code = conn.responseCode
            val stream = if (code >= 400) conn.errorStream else conn.inputStream
            val text = stream?.use { String(it.readBytes(), J) } ?: ""
            val head = MapV()
            conn.headerFields?.forEach { (k, v) -> if (k != null) head.map[k] = StrV(v.joinToString(", ")) }
            res.map["成功"] = BoolV(true); res.map["状态"] = NumV(code.toDouble()); res.map["内容"] = StrV(text); res.map["头"] = head; res.map["错误"] = StrV("")
            conn.disconnect()
        } catch (e: Exception) {
            res.map["成功"] = BoolV(false); res.map["状态"] = NumV(0.0); res.map["内容"] = StrV(""); res.map["头"] = MapV(); res.map["错误"] = StrV(e.message ?: e.javaClass.simpleName)
        }
        return res
    }

    private fun buildNet(): MapV = ns(
        "请求" to bi("网络.请求") { a -> request(arg(a, 0), arg(a, 1), arg(a, 2), arg(a, 3), arg(a, 4)) },
        "取网页" to bi("网络.取网页") { a ->
            val r = request(StrV("GET"), arg(a, 0), arg(a, 1), arg(a, 3), arg(a, 4))
            val ok = (r.map["成功"] as BoolV).v
            if (!ok) throw StdError("网络.取网页 失败：${(r.map["错误"] as StrV).v}")
            val code = (r.map["状态"] as NumV).v.toInt()
            if (code >= 400) throw StdError("网络.取网页 失败：HTTP $code")
            r.map["内容"] ?: StrV("")
        }
    )

    /* ============================================================ 界面 */

    private fun pickUi(descArg: Value): MapV? = when (descArg) {
        is MapV -> descArg
        else -> rt.uiList.lastOrNull()
    }

    private fun buildUi(): MapV = ns(
        "列表" to bi("界面.列表") { _ -> ArrV(ArrayList<Value>(rt.uiList)) },
        "当前" to bi("界面.当前") { _ -> rt.uiList.lastOrNull() ?: NullV },
        "数量" to bi("界面.数量") { _ -> NumV(rt.uiList.size.toDouble()) },
        "导出JSON" to bi("界面.导出JSON") { a ->
            val ui = pickUi(arg(a, 0)) ?: throw StdError("界面.导出JSON：还没有注册任何界面（先写一个 #lnye 块）")
            str(UiDsl.exportJson(ui, rt))
        },
        "生成HTML" to bi("界面.生成HTML") { a ->
            val ui = pickUi(arg(a, 0)) ?: throw StdError("界面.生成HTML：还没有注册任何界面（先写一个 #lnye 块）")
            str(UiDsl.generateHtml(ui))
        },
        "事件列表" to bi("界面.事件列表") { a ->
            val ui = pickUi(arg(a, 0)) ?: return@bi ArrV()
            val evs = ui.map["事件"] as? ArrV ?: return@bi ArrV()
            ArrV(ArrayList(evs.list))
        },
        "设置" to bi("界面.设置") { a ->
            val ui = rt.uiList.lastOrNull() ?: throw StdError("界面.设置：还没有 #lnye 界面")
            val roots = (ui.map["根"] as? ArrV)?.list ?: emptyList()
            val name = textOf(arg(a, 0)); val attr = textOf(arg(a, 1))
            if (attr.isEmpty()) throw StdError("界面.设置：要说明改哪个属性（文字/背景色/宽…）")
            val blk = UiDsl.findBlock(roots, name)
                ?: throw StdError("界面.设置：界面里没有叫「$name」的盒子（名字要和 #lnye 里的块名一致）")
            val props = (blk.map["属性"] as? MapV) ?: MapV().also { blk.map["属性"] = it }
            props.map[attr] = StrV(textOf(arg(a, 2)))
            rt.notifyUiChanged(ui)
            BoolV(true)
        },
        "文字" to bi("界面.文字") { a ->
            val ui = rt.uiList.lastOrNull() ?: throw StdError("界面.文字：还没有 #lnye 界面")
            val roots = (ui.map["根"] as? ArrV)?.list ?: emptyList()
            val name = textOf(arg(a, 0))
            val blk = UiDsl.findBlock(roots, name)
                ?: throw StdError("界面.文字：界面里没有叫「$name」的盒子（名字要和 #lnye 里的块名一致）")
            val props = (blk.map["属性"] as? MapV) ?: MapV().also { blk.map["属性"] = it }
            props.map["文字"] = StrV(textOf(arg(a, 1)))
            rt.notifyUiChanged(ui)
            BoolV(true)
        },
        "取值" to bi("界面.取值") { a ->
            val ui = rt.uiList.lastOrNull() ?: return@bi NullV
            val roots = (ui.map["根"] as? ArrV)?.list ?: return@bi NullV
            val blk = UiDsl.findBlock(roots, textOf(arg(a, 0))) ?: return@bi NullV
            val props = blk.map["属性"] as? MapV ?: return@bi NullV
            props.map[textOf(arg(a, 1))] ?: NullV
        },
        "刷新" to bi("界面.刷新") { _ ->
            val ui = rt.uiList.lastOrNull() ?: throw StdError("界面.刷新：还没有 #lnye 界面")
            rt.notifyUiChanged(ui)
            BoolV(true)
        },
        "查找" to bi("界面.查找") { a ->
            val ui = pickUi(arg(a, 0)) ?: return@bi NullV
            val roots = (ui.map["根"] as? ArrV)?.list ?: return@bi NullV
            UiDsl.findBlock(roots, textOf(arg(a, 1))) ?: NullV
        },
        "触发" to bi("界面.触发") { a ->
            if (a.isEmpty()) throw StdError("界面.触发：还没有注册任何界面")
            var target: MapV?; var elem: Value; var ev: Value
            if (a[0] is StrV) {
                target = null; elem = a[0]; ev = arg(a, 1)
            } else {
                target = a[0] as? MapV; elem = arg(a, 1); ev = arg(a, 2)
            }
            val ui = target ?: rt.uiList.lastOrNull() ?: throw StdError("界面.触发：还没有注册任何界面")
            UiRuntime.trigger(rt, ui, textOf(elem), textOf(ev))
        }
    )

    /* ============================================================ 时间（v1.2 扩展） */

    private fun calendarOf(tsV: Value): Calendar {
        val c = Calendar.getInstance(TimeZone.getDefault())
        if (!isNullish(tsV)) c.timeInMillis = jsNumber(tsV).toLong()
        return c
    }

    private fun buildTime(): MapV = ns(
        "现在" to bi("时间.现在") { _ -> NumV(System.currentTimeMillis().toDouble()) },
        "时间戳" to bi("时间.时间戳") { _ -> NumV(System.currentTimeMillis().toDouble()) },
        "秒" to bi("时间.秒") { _ -> NumV((System.currentTimeMillis() / 1000).toDouble()) },
        "格式化" to bi("时间.格式化") { a ->
            val ts = arg(a, 0); val f = arg(a, 1)
            str(formatTime(if (isNullish(ts)) null else jsNumber(ts).toLong(), if (isNullish(f)) "YYYY-MM-DD HH:mm:ss" else jsStr(f)))
        },
        "解析" to bi("时间.解析") { a ->
            val s = jsStr(arg(a, 0)).trim()
            val f = if (isNullish(arg(a, 1))) "YYYY-MM-DD HH:mm:ss" else jsStr(arg(a, 1))
            val nums = Regex("\\d+").findAll(s).map { it.value.toIntOrNull() ?: 0 }.toList()
            if (nums.size < 3) throw StdError("时间.解析：看不懂的时间文本「$s」")
            val cal = Calendar.getInstance()
            cal.clear()
            cal.set(Calendar.YEAR, nums[0]); cal.set(Calendar.MONTH, nums[1] - 1); cal.set(Calendar.DAY_OF_MONTH, nums[2])
            if (f.contains("HH") && nums.size >= 4) cal.set(Calendar.HOUR_OF_DAY, nums[3])
            if (f.contains("mm") && nums.size >= 5) cal.set(Calendar.MINUTE, nums[4])
            if (f.contains("ss") && nums.size >= 6) cal.set(Calendar.SECOND, nums[5])
            NumV(cal.timeInMillis.toDouble())
        },
        "年" to bi("时间.年") { a -> NumV(calendarOf(arg(a, 0)).get(Calendar.YEAR).toDouble()) },
        "月" to bi("时间.月") { a -> NumV((calendarOf(arg(a, 0)).get(Calendar.MONTH) + 1).toDouble()) },
        "日" to bi("时间.日") { a -> NumV(calendarOf(arg(a, 0)).get(Calendar.DAY_OF_MONTH).toDouble()) },
        "时" to bi("时间.时") { a -> NumV(calendarOf(arg(a, 0)).get(Calendar.HOUR_OF_DAY).toDouble()) },
        "分" to bi("时间.分") { a -> NumV(calendarOf(arg(a, 0)).get(Calendar.MINUTE).toDouble()) },
        "秒值" to bi("时间.秒值") { a -> NumV(calendarOf(arg(a, 0)).get(Calendar.SECOND).toDouble()) },
        "星期" to bi("时间.星期") { a ->
            val names = arrayOf("星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六")
            str(names[calendarOf(arg(a, 0)).get(Calendar.DAY_OF_WEEK) - 1])
        }
    )

    /* ============================================================ JSON（v1.2 扩展） */

    private class JsonParser(private val s: String) {
        var i = 0
        fun ws() { while (i < s.length && s[i].isWhitespace()) i++ }
        fun error(msg: String): Nothing = throw StdError("JSON 解析失败（第 ${i + 1} 个字符附近）：$msg")
        fun parse(): Value {
            ws(); val v = value(); ws()
            if (i < s.length) error("末尾有多余内容")
            return v
        }
        fun value(): Value {
            ws()
            if (i >= s.length) error("内容不完整")
            val c = s[i]
            return when {
                c == '{' -> obj()
                c == '[' -> arr()
                c == '"' -> StrV(str())
                c == 't' -> { lit("true"); BoolV(true) }
                c == 'f' -> { lit("false"); BoolV(false) }
                c == 'n' -> { lit("null"); NullV }
                c == '-' || c.isDigit() -> numlit()
                else -> error("看不懂的字符「$c」")
            }
        }
        fun lit(w: String) { if (!s.startsWith(w, i)) error("这里应该是 $w"); i += w.length }
        fun numlit(): NumV {
            val st = i
            if (s[i] == '-') i++
            while (i < s.length && s[i].isDigit()) i++
            if (i < s.length && s[i] == '.') { i++; while (i < s.length && s[i].isDigit()) i++ }
            if (i < s.length && (s[i] == 'e' || s[i] == 'E')) { i++; if (i < s.length && (s[i] == '+' || s[i] == '-')) i++; while (i < s.length && s[i].isDigit()) i++ }
            return NumV(s.substring(st, i).toDoubleOrNull() ?: error("数字写错了：${s.substring(st, i)}"))
        }
        fun str(): String {
            i++ // 跳过 "
            val sb = StringBuilder()
            while (true) {
                if (i >= s.length) error("文本没有收尾")
                val c = s[i++]
                if (c == '"') break
                if (c == '\\') {
                    if (i >= s.length) error("转义不完整")
                    when (val e = s[i++]) {
                        '"' -> sb.append('"'); '\\' -> sb.append('\\'); '/' -> sb.append('/')
                        'b' -> sb.append('\b'); 'f' -> sb.append('\u000C'); 'n' -> sb.append('\n'); 'r' -> sb.append('\r'); 't' -> sb.append('\t')
                        'u' -> {
                            if (i + 4 > s.length) error("\\u 转义不完整")
                            val hex = s.substring(i, i + 4)
                            val code = hex.toIntOrNull(16) ?: error("\\u 转义写错了：$hex")
                            sb.append(code.toChar()); i += 4
                        }
                        else -> error("不认识的转义 \\$e")
                    }
                } else sb.append(c)
            }
            return sb.toString()
        }
        fun arr(): ArrV {
            i++
            val out = ArrV(); ws()
            if (i < s.length && s[i] == ']') { i++; return out }
            while (true) {
                out.list.add(value()); ws()
                if (i >= s.length) error("数组没有收尾")
                if (s[i] == ',') { i++; continue }
                if (s[i] == ']') { i++; break }
                error("数组里应该是 , 或 ]")
            }
            return out
        }
        fun obj(): MapV {
            i++
            val out = MapV(); ws()
            if (i < s.length && s[i] == '}') { i++; return out }
            while (true) {
                ws()
                if (i >= s.length || s[i] != '"') error("对象的键必须是带引号的文本")
                val k = str(); ws()
                if (i >= s.length || s[i] != ':') error("键后面应该是 :")
                i++
                out.map[k] = value(); ws()
                if (i >= s.length) error("对象没有收尾")
                if (s[i] == ',') { i++; continue }
                if (s[i] == '}') { i++; break }
                error("对象里应该是 , 或 }")
            }
            return out
        }
    }

    private fun jsonable(v: Value): Value = when (v) {
        is FuncV, is BuiltinV -> NullV
        is BytesV -> StrV(textOf(v))
        is ArrV -> ArrV(v.list.mapTo(ArrayList()) { jsonable(it) })
        is MapV -> { val m = MapV(); for ((k, vv) in v.map) m.map[k] = jsonable(vv); m }
        else -> v
    }

    private fun buildJson(): MapV = ns(
        "解析" to bi("JSON.解析") { a -> JsonParser(jsStr(arg(a, 0))).parse() },
        "生成" to bi("JSON.生成") {
            a -> val v = arg(a, 0); val indentV = arg(a, 1)
            if (indentV is BoolV && !indentV.v) str(compactJson(jsonable(v))) else str(UiDsl.toJson(jsonable(v)))
        }
    )

    private fun compactJson(v: Value): String = when (v) {
        is NullV -> "null"
        is BoolV -> if (v.v) "true" else "false"
        is NumV -> numToStr(v.v)
        is StrV -> UiDsl.jsonStr(v.v)
        is ArrV -> "[" + v.list.joinToString(",") { compactJson(it) } + "]"
        is MapV -> "{" + v.map.entries.joinToString(",") { (k, vv) -> UiDsl.jsonStr(k) + ":" + compactJson(vv) } + "}"
        else -> UiDsl.jsonStr(textOf(v))
    }

    /* ============================================================ 正则（v1.2 扩展） */

    private fun rx(pattern: String): Regex = try { Regex(pattern) } catch (e: Exception) { throw StdError("正则表达式写错了：${e.message}") }

    private fun buildRegex(): MapV = ns(
        "匹配" to bi("正则.匹配") { a -> bool(rx(jsStr(arg(a, 1))).containsMatchIn(jsStr(arg(a, 0)))) },
        "查找" to bi("正则.查找") { a ->
            val m = rx(jsStr(arg(a, 1))).find(jsStr(arg(a, 0))) ?: return@bi str("")
            str(m.value)
        },
        "查找全部" to bi("正则.查找全部") { a ->
            val out = ArrV()
            for (m in rx(jsStr(arg(a, 1))).findAll(jsStr(arg(a, 0)))) out.list.add(str(m.value))
            out
        },
        "分组" to bi("正则.分组") { a ->
            // 返回 [整体, 组1, 组2, ...]；没匹配到返回空数组
            val m = rx(jsStr(arg(a, 1))).find(jsStr(arg(a, 0))) ?: return@bi ArrV()
            val out = ArrV(); out.list.add(str(m.value))
            for (i in 1..m.groupValues.size - 1) out.list.add(str(m.groupValues[i]))
            out
        },
        "替换" to bi("正则.替换") { a ->
            try { str(rx(jsStr(arg(a, 1))).replace(jsStr(arg(a, 0)), jsStr(arg(a, 2)))) } catch (e: StdError) { throw e } catch (e: Exception) { throw StdError("正则.替换 失败：${e.message}") }
        },
        "分割" to bi("正则.分割") { a ->
            val out = ArrV(); for (p in rx(jsStr(arg(a, 1))).split(jsStr(arg(a, 0)))) out.list.add(str(p)); out
        }
    )

    /* ============================================================ 编码（v1.2 扩展） */

    private fun buildCodec(): MapV = ns(
        "Base64编码" to bi("编码.Base64编码") { a ->
            val v = arg(a, 0)
            val bytes = if (v is BytesV) v.data else jsStr(v).toByteArray(J)
            str(Base64.getEncoder().encodeToString(bytes))
        },
        "Base64解码" to bi("编码.Base64解码") { a ->
            try { BytesV(Base64.getDecoder().decode(jsStr(arg(a, 0)).trim())) } catch (e: Exception) { throw StdError("编码.Base64解码：不是合法的 Base64 文本") }
        },
        "URL编码" to bi("编码.URL编码") { a ->
            try { str(java.net.URLEncoder.encode(jsStr(arg(a, 0)), "UTF-8").replace("+", "%20")) } catch (e: Exception) { str(jsStr(arg(a, 0))) }
        },
        "URL解码" to bi("编码.URL解码") { a ->
            try { str(java.net.URLDecoder.decode(jsStr(arg(a, 0)), "UTF-8")) } catch (e: Exception) { throw StdError("编码.URL解码：不是合法的 URL 编码文本") }
        },
        "十六进制编码" to bi("编码.十六进制编码") { a ->
            val v = arg(a, 0)
            str(hexOf(if (v is BytesV) v.data else jsStr(v).toByteArray(J)))
        },
        "十六进制解码" to bi("编码.十六进制解码") { a ->
            val s = jsStr(arg(a, 0)).trim()
            if (s.length % 2 != 0 || !Regex("^[0-9a-fA-F]*$").matches(s)) throw StdError("编码.十六进制解码：不是合法的十六进制文本")
            BytesV(bytesFromHex(s))
        },
        "UTF8编码" to bi("编码.UTF8编码") { a -> BytesV(jsStr(arg(a, 0)).toByteArray(J)) },
        "UTF8解码" to bi("编码.UTF8解码") { a -> val v = arg(a, 0); str(if (v is BytesV) String(v.data, J) else jsStr(v)) }
    )

    /* ============================================================ 随机（v1.2 扩展） */

    private val randomChars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"

    private fun buildRandom(): MapV = ns(
        "整数" to bi("随机.整数") { a -> randomInt(arg(a, 0), arg(a, 1)) },
        "小数" to bi("随机.小数") { _ -> NumV(Math.random()) },
        "文本" to bi("随机.文本") { a ->
            val n = Math.max(0, toInt(arg(a, 0)))
            val pool = if (!isNullish(arg(a, 1))) jsStr(arg(a, 1)) else randomChars
            if (pool.isEmpty()) throw StdError("随机.文本 的字符集不能是空文本")
            val cps = codePoints(pool)
            val sb = StringBuilder(); for (i in 0 until n) sb.appendCodePoint(cps[(Math.random() * cps.size).toInt()])
            str(sb.toString())
        },
        "洗牌" to bi("随机.洗牌") { a ->
            val arr = needArr(arg(a, 0), "随机.洗牌")
            for (i in arr.list.size - 1 downTo 1) {
                val j = (Math.random() * (i + 1)).toInt()
                val t = arr.list[i]; arr.list[i] = arr.list[j]; arr.list[j] = t
            }
            arr
        },
        "UUID" to bi("随机.UUID") { _ -> str(UUID.randomUUID().toString()) }
    )

    /* ============================================================ 哈希（v1.2 扩展） */

    private fun digest(algo: String, v: Value): StrV {
        val bytes = if (v is BytesV) v.data else jsStr(v).toByteArray(J)
        val md = MessageDigest.getInstance(algo)
        return StrV(hexOf(md.digest(bytes)))
    }

    private fun buildHash(): MapV = ns(
        "MD5" to bi("哈希.MD5") { a -> digest("MD5", arg(a, 0)) },
        "SHA1" to bi("哈希.SHA1") { a -> digest("SHA-1", arg(a, 0)) },
        "SHA256" to bi("哈希.SHA256") { a -> digest("SHA-256", arg(a, 0)) },
        "HMAC" to bi("哈希.HMAC") { a ->
            val algo = jsStr(arg(a, 0)).uppercase().replace("-", ""); val key = jsStr(arg(a, 1)).toByteArray(J)
            val data = (if (arg(a, 2) is BytesV) (arg(a, 2) as BytesV).data else jsStr(arg(a, 2)).toByteArray(J))
            val macAlgo = when (algo) { "MD5" -> "HmacMD5"; "SHA1" -> "HmacSHA1"; "SHA256" -> "HmacSHA256"; else -> throw StdError("哈希.HMAC 不支持算法：$algo（可用 MD5/SHA1/SHA256）") }
            try {
                val mac = javax.crypto.Mac.getInstance(macAlgo)
                mac.init(javax.crypto.spec.SecretKeySpec(key, macAlgo))
                StrV(hexOf(mac.doFinal(data)))
            } catch (e: Exception) { throw StdError("哈希.HMAC 失败：${e.message}") }
        }
    )
}

/* 界面事件运行时：后端事件绑定查找 + 触发回调（标准库 界面.触发 与 Android 原生渲染共用） */
object UiRuntime {
    private fun normalize(name: String): String =
        if (name in setOf("单击", "点按", "按下", "点一下", "点中")) "点击" else name

    fun findEvent(ui: MapV, element: String, event: String): MapV? {
        val evs = (ui.map["事件"] as? ArrV)?.list ?: return null
        val target = normalize(event)
        fun byName(name: String): MapV? {
            for (v in evs) {
                if (v !is MapV) continue
                val el = (v.map["元素"] as? StrV)?.v ?: ""
                val ev = (v.map["事件"] as? StrV)?.v ?: ""
                if (el == element && normalize(ev) == name) return v
            }
            return null
        }
        // 只绑了「滑动」时，上滑/下滑/左滑/右滑都命中它，回调收到真实方向
        return byName(target) ?: if (target in setOf("上滑", "下滑", "左滑", "右滑")) byName("滑动") else null
    }

    fun trigger(rt: Interpreter, ui: MapV, element: String, event: String): Value {
        val hit = findEvent(ui, element, event)
            ?: throw StdError("界面.触发：界面里没有「$element」的「$event」事件绑定")
        val target = normalize(event)
        val ph = (hit.map["占位"] as? BoolV)?.v ?: false
        val call = hit.map["调用"] ?: NullV
        if (ph || call is NullV) throw StdError("界面.触发：「$element」的「$target」事件还是 ****** 占位，没有绑定处理函数")
        return rt.callFunctionValue(call, listOf(StrV(element), StrV(target), ui))
    }

    /** 只判断是否绑定了「点击」类事件，避免只绑了手势的盒子被误加 clickable */
    fun hasBoundEvent(ui: MapV, element: String): Boolean {
        val hit = findEvent(ui, element, "点击") ?: return false
        val ph = (hit.map["占位"] as? BoolV)?.v ?: false
        val call = hit.map["调用"]
        return !ph && call != null && call !is NullV
    }

    /** 该盒子绑定了哪些已实现的手势事件（上滑/下滑/左滑/右滑/滑动） */
    fun swipeEvents(ui: MapV, element: String): List<String> {
        val out = ArrayList<String>()
        for (ev in listOf("上滑", "下滑", "左滑", "右滑", "滑动")) {
            val hit = findEvent(ui, element, ev) ?: continue
            val ph = (hit.map["占位"] as? BoolV)?.v ?: false
            val call = hit.map["调用"]
            if (!ph && call != null && call !is NullV) out.add(ev)
        }
        return out
    }

    fun clickEvents(ui: MapV): List<String> {
        val evs = (ui.map["事件"] as? ArrV)?.list ?: return emptyList()
        val out = ArrayList<String>()
        for (v in evs) {
            if (v !is MapV) continue
            val ev = (v.map["事件"] as? StrV)?.v ?: ""
            val el = (v.map["元素"] as? StrV)?.v ?: ""
            val ph = (v.map["占位"] as? BoolV)?.v ?: false
            val call = v.map["调用"]
            if (!ph && call != null && call !is NullV && el.isNotEmpty() && ev.isNotEmpty()) out.add(el)
        }
        return out
    }
}