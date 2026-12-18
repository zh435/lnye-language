package com.lnye.ide.lang

import java.io.File

/* 玲语言 · 宿主接口：输出 / 读入 / 平台系统桥（Android 或 JVM 测试实现） */
interface Host {
    fun write(s: String)
    fun readLine(prompt: String): String?
    /** 安卓系统能力桥：剪贴板/分享/震动/Toast/设备信息/打开外部 App… 不支持返回 null */
    fun bridge(name: String, args: List<Value>): Value? = null
    fun platform(): String = "jvm"
    fun hostname(): String = "localhost"
    fun setArgs(list: List<String>) {}
    fun args(): List<String> = emptyList()
    fun cwd(): File = File(System.getProperty("user.dir") ?: ".")
}

class RunOutcome(
    val ok: Boolean,
    val kind: String? = null,
    val errorMessage: String? = null,
    val errorLine: Int = 0,
    val errorFunc: String? = null,
    val exitCode: Int = 0,
    val elapsedMs: Long = 0,
) {
    val display: String
        get() {
            if (ok) return ""
            val msg = errorMessage ?: ""
            return when (kind) {
                "运行时错误" -> {
                    val f = errorFunc
                    val fpart = if (f != null && f.isNotEmpty() && f != "<主程序>") "，函数 $f" else ""
                    "运行时错误（第 $errorLine 行$fpart）：$msg"
                }
                else -> "${kind ?: "错误"}：$msg"
            }
        }
}

class Env(val parent: Env?, val vars: MutableMap<String, Value> = HashMap())

class Interpreter(val host: Host) {
    val builtins = LinkedHashMap<String, Value>()
    private var globals = LinkedHashMap<String, Value>()
    private var funcs: List<SFunc> = emptyList()

    var curLine = 0
    var curFunc = "<主程序>"
    private var depth = 0
    @Volatile var stopFlag = false
    val maxDepth: Int = 500

    /** 程序里所有 注册界面 过的界面表（#lnye 块） */
    val uiList = ArrayList<MapV>()
    var onOutput: ((String) -> Unit)? = null

    /** 界面注册或运行中被改动时的回调：让原生界面立即重组（实时刷新） */
    var onUiChanged: ((MapV) -> Unit)? = null

    fun notifyUiChanged(ui: MapV) {
        try { onUiChanged?.invoke(ui) } catch (_: Throwable) {}
    }

    init {
        Stdlib(this).install()
    }

    fun buildError(msg: String): LnyeException = LnyeException("运行时错误", msg, curLine, curFunc)
    fun fail(msg: String): Nothing = throw buildError(msg)

    fun wrapStd(e: StdError): LnyeException = LnyeException("运行时错误", e.message ?: "内部错误", curLine, curFunc)

    /* ---------------- 入口：词法 → 语法 → 静态检查 → 执行 ---------------- */

    fun run(source: String, args: List<String> = emptyList()): RunOutcome {
        val t0 = System.nanoTime()
        uiList.clear()
        globals = LinkedHashMap()
        funcs = emptyList()
        depth = 0
        stopFlag = false
        curFunc = "<主程序>"
        curLine = 0
        try {
            val toks = Lexer.lex(source)
            val prog = Parser(toks).parseProgram()
            val sema = Sema(builtins.keys).check(prog)
            funcs = sema.functions
            val g = LinkedHashMap<String, Value>()
            for (n in sema.globalNames) g[n] = builtins[n] ?: NullV
            for (f in funcs) g[f.name] = FuncV(f.id)   // 函数提升：函数名全局可用
            globals = g
            host.setArgs(args)
            val env = Env(null, globals)   // 顶层 定义 直接写全局
            try {
                for (st in prog.stmts) {
                    if (st is SFunc) continue
                    execStmt(st, env)
                }
            } catch (r: ReturnSignal) {
                // 顶层 返回 = 结束程序
            }
            return RunOutcome(true, exitCode = 0, elapsedMs = (System.nanoTime() - t0) / 1_000_000)
        } catch (e: ExitSignal) {
            return RunOutcome(true, exitCode = e.code, elapsedMs = (System.nanoTime() - t0) / 1_000_000)
        } catch (e: StopSignal) {
            return RunOutcome(false, "已停止", "程序已被手动停止", curLine, curFunc, 0, (System.nanoTime() - t0) / 1_000_000)
        } catch (e: LnyeException) {
            return RunOutcome(false, e.kind, e.message, e.line, e.funcName, 0, (System.nanoTime() - t0) / 1_000_000)
        } catch (e: StackOverflowError) {
            return RunOutcome(false, "运行时错误", "调用层数太深（栈溢出），可能是递归没有出口", curLine, curFunc, 0, (System.nanoTime() - t0) / 1_000_000)
        } catch (e: StdError) {
            val w = wrapStd(e)
            return RunOutcome(false, w.kind, w.message, w.line, w.funcName, 0, (System.nanoTime() - t0) / 1_000_000)
        }
    }

    /* ---------------- 供宿主（界面事件）回调语言函数 ---------------- */

    fun callFunctionValue(callee: Value, args: List<Value>): Value {
        return when (callee) {
            is BuiltinV -> try { callee.fn(args) } catch (e: StdError) { throw wrapStd(e) }
            is FuncV -> {
                val f = funcs.getOrNull(callee.id) ?: throw LnyeException("运行时错误", "无效的函数引用", 0, "")
                callFunction(f, args, true)
            }
            else -> fail("不能调用这个值：${textOf(callee)}")
        }
    }

    fun makeFuncRef(name: String): Value {
        val v = globals[name]
        return when (v) {
            is FuncV, is BuiltinV -> v
            else -> NullV
        }
    }

    /* ---------------- 语句执行 ---------------- */

    private fun execBlock(stmts: List<Stmt>, parent: Env) {
        val env = Env(parent)
        for (st in stmts) execStmt(st, env)
    }

    private fun execStmt(s: Stmt, env: Env) {
        if (stopFlag) throw StopSignal()
        curLine = s.line
        when (s) {
            is SDefine -> env.vars[s.name] = if (s.value != null) eval(s.value, env) else NullV
            is SAssign -> execAssign(s, env)
            is SExpr -> eval(s.expr, env)
            is SIf -> {
                for ((c, b) in s.branches) {
                    if (truthy(eval(c, env))) { execBlock(b, env); return }
                }
                s.elseBody?.let { execBlock(it, env) }
            }
            is SWhile -> {
                while (truthy(eval(s.cond, env))) {
                    try {
                        execBlock(s.body, env)
                    } catch (b: BreakSignal) {
                        break
                    } catch (c: ContinueSignal) {
                        continue
                    }
                }
            }
            is SForRange -> {
                val startV = eval(s.start, env)
                val endV = eval(s.end, env)
                val stepV = if (s.step != null) eval(s.step, env) else NumV(1.0)
                val step = needNum(stepV, "循环步长")
                // 循环变量只活在循环这一层环境里，不回写外层
                val loopEnv = Env(env)
                loopEnv.vars[s.name] = startV
                while (true) {
                    val curV = loopEnv.vars[s.name] ?: NullV
                    val value = needNum(curV, "循环变量")
                    needNum(endV, "循环终点")
                    val ok = if (step >= 0) value <= needNum(endV, "循环终点") else value >= needNum(endV, "循环终点")
                    if (!ok) break
                    loopEnv.vars[s.name] = NumV(value)
                    try {
                        execBlock(s.body, loopEnv)
                    } catch (b: BreakSignal) {
                        break
                    } catch (c: ContinueSignal) {
                        // 进入下一轮（仍会加步长）
                    }
                    val nowV = loopEnv.vars[s.name] ?: NullV
                    loopEnv.vars[s.name] = NumV(needNum(nowV, "循环变量") + step)
                }
            }
            is SForEach -> {
                val iter = eval(s.iter, env)
                val items: List<Value> = when (iter) {
                    is ArrV -> ArrayList(iter.list)
                    is StrV -> codePoints(iter.v).map { StrV(cpToStr(it)) }
                    is BytesV -> iter.data.map { NumV((it.toInt() and 255).toDouble()) }
                    is MapV -> iter.map.keys.map { StrV(it) }
                    else -> fail("遍历需要数组、文本、表或字节集，拿到的是：${textOf(iter)}")
                }
                val loopEnv = Env(env)
                for (item in items) {
                    loopEnv.vars[s.name] = item
                    try {
                        execBlock(s.body, loopEnv)
                    } catch (b: BreakSignal) {
                        break
                    } catch (c: ContinueSignal) {
                        continue
                    }
                }
            }
            is SFunc -> { /* 函数提升，不执行 */ }
            is SReturn -> throw ReturnSignal(if (s.value != null) eval(s.value, env) else NullV)
            is SBreak -> throw BreakSignal()
            is SContinue -> throw ContinueSignal()
            is STry -> {
                try {
                    execBlock(s.body, env)
                } catch (e: LnyeException) {
                    if (e.kind != "运行时错误") throw e
                    val cenv = Env(env)
                    cenv.vars[s.errName] = StrV(e.message ?: "")
                    for (st in s.catchBody) execStmt(st, cenv)
                }
            }
            is SUi -> execUi(s)
        }
    }

    private fun execAssign(s: SAssign, env: Env) {
        when (val tg = s.target) {
            is EIdent -> {
                val v = eval(s.value, env)
                if (!setVar(env, tg.name, v)) fail("未定义的名字「${tg.name}」")
            }
            is EIndex -> {
                val obj = eval(tg.obj, env)
                val idx = eval(tg.index, env)
                val v = eval(s.value, env)
                setIndex(obj, idx, v)
            }
            is EMember -> {
                val obj = eval(tg.obj, env)
                val v = eval(s.value, env)
                setMember(obj, tg.name, v)
            }
            else -> fail("赋值左边不合法")
        }
    }

    private fun execUi(s: SUi) {
        val ui = MapV()
        ui.map["类型"] = StrV("界面")
        val roots = ArrV()
        for (b in s.desc.roots) roots.list.add(UiDsl.blockToMap(b) { nm -> makeFuncRef(nm) })
        ui.map["根"] = roots
        val evs = ArrV()
        for (e in s.desc.events) evs.list.add(UiDsl.eventToMapResolved(e, if (e.placeholder) null else makeFuncRef(e.callName)))
        ui.map["事件"] = evs
        uiList.add(ui)
        notifyUiChanged(ui)
    }

    /* ---------------- 变量存取 ---------------- */

    private fun lookupVar(env: Env, name: String): Value {
        var e: Env? = env
        while (e != null) {
            val m = e.vars
            if (m.containsKey(name)) return m[name] ?: NullV
            e = e.parent
        }
        return globals[name] ?: fail("未定义的名字「$name」")
    }

    private fun setVar(env: Env, name: String, v: Value): Boolean {
        var e: Env? = env
        while (e != null) {
            if (e.vars.containsKey(name)) { e.vars[name] = v; return true }
            e = e.parent
        }
        if (globals.containsKey(name)) { globals[name] = v; return true }
        return false
    }

    /* ---------------- 表达式求值 ---------------- */

    fun eval(e: Expr, env: Env): Value {
        curLine = e.line
        return when (e) {
            is ENum -> NumV(e.v)
            is EStr -> StrV(e.v)
            is EBool -> BoolV(e.v)
            is ENull -> NullV
            is EIdent -> lookupVar(env, e.name)
            is EUnary -> {
                val v = eval(e.e, env)
                if (e.op == "负") NumV(-needNum(v, "负号")) else BoolV(!truthy(v))
            }
            is EBinary -> evalBinary(e, env)
            is EArray -> ArrV(e.items.mapTo(ArrayList()) { eval(it, env) })
            is EMapLit -> {
                val m = MapV()
                for (i in e.keys.indices) m.map[e.keys[i]] = eval(e.values[i], env)
                m
            }
            is ECall -> {
                val callee = eval(e.callee, env)
                val args = e.args.map { eval(it, env) }
                curLine = e.line
                callValue(callee, args)
            }
            is EMember -> getMember(eval(e.obj, env), e.name)
            is EIndex -> {
                val obj = eval(e.obj, env)
                val idx = eval(e.index, env)
                curLine = e.line
                getIndex(obj, idx)
            }
        }
    }

    private fun evalBinary(e: EBinary, env: Env): Value {
        if (e.op == "与") {
            val a = eval(e.l, env)
            if (!truthy(a)) return BoolV(false)
            return BoolV(truthy(eval(e.r, env)))
        }
        if (e.op == "或") {
            val a = eval(e.l, env)
            if (truthy(a)) return BoolV(true)
            return BoolV(truthy(eval(e.r, env)))
        }
        val a = eval(e.l, env)
        val b = eval(e.r, env)
        curLine = e.line
        return when (e.op) {
            "+" -> when {
                a is NumV && b is NumV -> NumV(a.v + b.v)
                a is StrV || b is StrV -> StrV(textOf(a) + textOf(b))
                else -> fail("「+」两边要是数字或文本，拿到的是 ${textOf(a)} 和 ${textOf(b)}")
            }
            "-" -> { val bb = needNum(b, "减法"); val aa = needNum(a, "减法"); NumV(aa - bb) }
            "*" -> { val bb = needNum(b, "乘法"); val aa = needNum(a, "乘法"); NumV(aa * bb) }
            "/" -> {
                val bb = needNum(b, "除法"); val aa = needNum(a, "除法")
                if (bb == 0.0) fail("除数不能是 0")
                NumV(aa / bb)
            }
            "%" -> {
                val bb = needNum(b, "取余"); val aa = needNum(a, "取余")
                if (bb == 0.0) fail("取余的除数不能是 0")
                NumV(aa % bb)
            }
            "**" -> { val bb = needNum(b, "乘方"); val aa = needNum(a, "乘方"); NumV(Math.pow(aa, bb)) }
            "==" -> BoolV(valEquals(a, b))
            "!=" -> BoolV(!valEquals(a, b))
            "<", "<=", ">", ">=" -> {
                val c = compareVals(a, b)
                when (e.op) {
                    "<" -> BoolV(c < 0)
                    "<=" -> BoolV(c <= 0)
                    ">" -> BoolV(c > 0)
                    else -> BoolV(c >= 0)
                }
            }
            else -> fail("内部错误：不认识的运算符「${e.op}」")
        }
    }

    private fun compareVals(a: Value, b: Value): Int {
        if (a is NumV && b is NumV) return a.v.compareTo(b.v)
        if (a is StrV && b is StrV) return a.v.compareTo(b.v)
        if (a is BoolV && b is BoolV) return a.v.compareTo(b.v)
        fail("不能比较 ${textOf(a)} 和 ${textOf(b)}")
    }

    fun needNum(v: Value, what: String): Double {
        if (v is NumV && !v.v.isNaN()) return v.v
        fail("${what}需要数字，但拿到的是：${textOf(v)}")
    }

    fun needInt(v: Value, what: String): Int {
        if (v is NumV && v.v.isFinite() && v.v == Math.floor(v.v)) return v.v.toInt()
        fail("${what}需要整数，但拿到的是：${textOf(v)}")
    }

    /* ---------------- 索引 / 成员 ---------------- */

    private fun getIndex(obj: Value, idx: Value): Value = when (obj) {
        is ArrV -> {
            val i = needInt(idx, "数组下标")
            if (i < 0 || i >= obj.list.size) fail("数组下标越界：$i（长度 ${obj.list.size}）")
            obj.list[i]
        }
        is StrV -> {
            val i = needInt(idx, "文本下标")
            val cps = codePoints(obj.v)
            if (i < 0 || i >= cps.size) fail("文本下标越界：$i（长度 ${cps.size}）")
            StrV(cpToStr(cps[i]))
        }
        is MapV -> obj.map[textOf(idx)] ?: NullV
        else -> fail("不能用 [] 取值：${textOf(obj)}")
    }

    private fun setIndex(obj: Value, idx: Value, v: Value) {
        when (obj) {
            is ArrV -> {
                val i = needInt(idx, "数组下标")
                if (i < 0 || i >= obj.list.size) fail("数组下标越界：$i（长度 ${obj.list.size}）")
                obj.list[i] = v
            }
            is MapV -> obj.map[textOf(idx)] = v
            else -> fail("不能用 [] 赋值：${textOf(obj)}")
        }
    }

    private fun getMember(obj: Value, name: String): Value = when (obj) {
        is NullV -> fail("对空值取成员「$name」")
        is MapV -> obj.map[name] ?: NullV
        is StrV -> if (name == "长度") NumV(codePointCount(obj.v).toDouble()) else fail("不能取成员「$name」：${textOf(obj)}")
        is BytesV -> if (name == "长度") NumV(obj.data.size.toDouble()) else NullV
        is ArrV -> NullV
        else -> fail("不能取成员「$name」：${textOf(obj)}")
    }

    private fun setMember(obj: Value, name: String, v: Value) {
        if (obj is MapV) { obj.map[name] = v; return }
        fail("不能给这个对象设置成员「$name」")
    }

    /* ---------------- 调用 ---------------- */

    private fun callValue(callee: Value, args: List<Value>): Value = when (callee) {
        is BuiltinV -> try {
            callee.fn(args)
        } catch (e: StdError) {
            throw wrapStd(e)
        }
        is FuncV -> {
            val f = funcs.getOrNull(callee.id) ?: fail("无效的函数引用")
            callFunction(f, args, false)
        }
        else -> fail("不能用 () 调用：${textOf(callee)}")
    }

    fun callFunction(f: SFunc, args: List<Value>, lenient: Boolean): Value {
        if (!lenient && args.size != f.params.size) {
            fail("函数「${f.name}」需要 ${f.params.size} 个参数，但给了 ${args.size} 个")
        }
        if (depth >= maxDepth) fail("调用层数太深（超过 $maxDepth 层），可能是递归没有出口")
        depth++
        val savedFunc = curFunc
        val savedLine = curLine
        curFunc = f.name
        try {
            val env = Env(null)
            for (i in f.params.indices) env.vars[f.params[i]] = if (i < args.size) args[i] else NullV
            execBlock(f.body, env)
            return NullV
        } catch (r: ReturnSignal) {
            return r.value
        } catch (e: LnyeException) {
            // 运行时错误保留出错位置（行/函数）；函数内部 尝试 已经就地接住的话不会到这里
            throw e
        } finally {
            depth--
            curFunc = savedFunc
            curLine = savedLine
        }
    }
}