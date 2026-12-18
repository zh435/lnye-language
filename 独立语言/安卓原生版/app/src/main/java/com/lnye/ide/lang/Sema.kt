package com.lnye.ide.lang

/* 玲语言 · 静态检查（对应参考实现的「字节码编译器」里的作用域/名字/只读/跳出检查）
   树遍历解释器靠它把「未定义名字、重复定义、常量赋值、跳出不在循环里、函数嵌套定义」都在运行前拦下来，
   并在 SFunc 上登记函数序号，供函数提升（先调用后定义）使用。 */

class SemaResult(val globalNames: List<String>, val functions: List<SFunc>)

class Sema(private val builtinNames: Set<String>) {
    private class Entry(val readOnly: Boolean)

    private val globals = LinkedHashMap<String, Entry>()
    private val functions = ArrayList<SFunc>()
    private val preDeclared = java.util.IdentityHashMap<Stmt, Boolean>()

    private val scopes = ArrayList<HashMap<String, Entry>>()
    private var loopDepth = 0
    private var inFunction = false
    private var mainTop = true   // 正在检查顶层（主程序根作用域）

    private fun err(line: Int, msg: String): Nothing = throw LnyeException("编译错误", "第 $line 行：$msg", line)

    private fun lookup(name: String, line: Int): Entry {
        for (i in scopes.indices.reversed()) {
            val e = scopes[i][name]
            if (e != null) return e
        }
        globals[name]?.let { return it }
        err(line, "未定义的名字「$name」（先用 定义 $name = ... 声明，或检查有没有拼错）")
    }

    private fun declareLocal(name: String, line: Int, readOnly: Boolean): Entry {
        if (mainTop && scopes.isEmpty()) {
            if (globals.containsKey(name)) err(line, "名字「$name」已经定义过了，换一个名字")
            val e = Entry(readOnly)
            globals[name] = e
            return e
        }
        val top = scopes.last()
        if (top.containsKey(name)) err(line, "名字「$name」在这一层已经定义过了")
        val e = Entry(readOnly)
        top[name] = e
        return e
    }

    fun check(program: Program): SemaResult {
        for (n in builtinNames) globals[n] = Entry(true)

        // 1. 函数提升（先登记函数名与序号）
        for (s in program.stmts) {
            if (s !is SFunc) continue
            if (globals.containsKey(s.name)) err(s.line, "名字「${s.name}」已经定义过了，不能再用作函数名")
            globals[s.name] = Entry(true)
            s.id = functions.size
            functions.add(s)
        }
        // 2. 预声明顶层 定义/常量（按源码顺序）
        for (s in program.stmts) {
            if (s !is SDefine) continue
            if (globals.containsKey(s.name)) err(s.line, "名字「${s.name}」已经定义过了，换一个名字（不能和函数名/另一个变量重名）")
            globals[s.name] = Entry(s.isConst)
            preDeclared[s] = true
        }
        // 3. 检查函数体
        for (f in functions) {
            inFunction = true
            mainTop = false
            loopDepth = 0
            scopes.clear()
            scopes.add(HashMap())
            for (p in f.params) {
                val top = scopes[0]
                if (top.containsKey(p)) err(f.line, "函数「${f.name}」的参数「$p」重复了")
                top[p] = Entry(false)
            }
            scopes.add(HashMap())   // 函数体块
            for (st in f.body) checkStmt(st)
            // 返回路径完整性：只要函数里有带值返回，就必须所有分支都返回，避免静默给空
            if (hasValueReturn(f.body) && !alwaysReturns(f.body)) {
                err(f.line, "函数「${f.name}」有分支可能不返回值（要么补上 返回 空，要么让每条路径都 返回）")
            }
            scopes.clear()
        }
        // 4. 检查顶层代码
        inFunction = false
        mainTop = true
        loopDepth = 0
        scopes.clear()
        for (st in program.stmts) checkStmt(st)
        return SemaResult(globals.keys.toList(), functions)
    }

    /* ---------- 返回路径分析 ---------- */

    /** 函数体里是否出现过「返回 某个值」 */
    private fun hasValueReturn(stmts: List<Stmt>): Boolean {
        for (s in stmts) {
            when (s) {
                is SReturn -> if (s.value != null) return true
                is SIf -> {
                    for ((_, b) in s.branches) if (hasValueReturn(b)) return true
                    s.elseBody?.let { if (hasValueReturn(it)) return true }
                }
                is SWhile -> if (hasValueReturn(s.body)) return true
                is SForRange -> if (hasValueReturn(s.body)) return true
                is SForEach -> if (hasValueReturn(s.body)) return true
                is STry -> if (hasValueReturn(s.body) || hasValueReturn(s.catchBody)) return true
                else -> {}
            }
        }
        return false
    }

    /** 这段语句是否无论走哪条分支都会返回 */
    private fun alwaysReturns(stmts: List<Stmt>): Boolean {
        for (s in stmts) {
            when (s) {
                is SReturn -> return true
                is SIf -> {
                    val allBranches = s.branches.all { alwaysReturns(it.second) }
                    val elseBody = s.elseBody
                    if (elseBody != null && allBranches && alwaysReturns(elseBody)) return true
                }
                is STry -> if (alwaysReturns(s.body) && alwaysReturns(s.catchBody)) return true
                is SWhile -> {
                    // 「当 真 循环 … 返回」这种死循环也算一定返回
                    val cond = s.cond
                    if (cond is EBool && cond.v && alwaysReturns(s.body)) return true
                }
                else -> {}
            }
        }
        return false
    }

    private fun checkBlock(stmts: List<Stmt>) {
        scopes.add(HashMap())
        for (s in stmts) checkStmt(s)
        scopes.removeAt(scopes.size - 1)
    }

    private fun checkStmt(s: Stmt) {
        when (s) {
            is SDefine -> {
                if (!preDeclared.containsKey(s)) declareLocal(s.name, s.line, s.isConst)
                s.value?.let { checkExpr(it) }
            }
            is SAssign -> {
                val tg = s.target
                if (tg is EIdent) {
                    val e = lookup(tg.name, s.line)
                    if (e.readOnly) err(s.line, "「${tg.name}」是常量/内置名，不能重新赋值")
                    checkExpr(s.value)
                } else if (tg is EIndex) {
                    checkExpr(tg.obj); checkExpr(tg.index); checkExpr(s.value)
                } else if (tg is EMember) {
                    checkExpr(tg.obj); checkExpr(s.value)
                } else err(s.line, "赋值左边不合法")
            }
            is SExpr -> checkExpr(s.expr)
            is SIf -> {
                for ((c, b) in s.branches) { checkExpr(c); checkBlock(b) }
                s.elseBody?.let { checkBlock(it) }
            }
            is SWhile -> {
                checkExpr(s.cond)
                loopDepth++
                checkBlock(s.body)
                loopDepth--
            }
            is SForRange -> {
                // 边界表达式在外层作用域求值，循环变量只活在循环体作用域内
                checkExpr(s.start); checkExpr(s.end); s.step?.let { checkExpr(it) }
                loopDepth++
                scopes.add(HashMap())
                declareLocal(s.name, s.line, false)
                for (st in s.body) checkStmt(st)
                scopes.removeAt(scopes.size - 1)
                loopDepth--
            }
            is SForEach -> {
                checkExpr(s.iter)
                loopDepth++
                scopes.add(HashMap())
                declareLocal(s.name, s.line, false)
                for (st in s.body) checkStmt(st)
                scopes.removeAt(scopes.size - 1)
                loopDepth--
            }
            is SFunc -> {
                if (inFunction || !mainTop || scopes.isNotEmpty()) err(s.line, "函数只能定义在最外层（不能写在别的函数或代码块里）")
                // 顶层函数体已在第 3 步检查过
            }
            is SReturn -> s.value?.let { checkExpr(it) }
            is SBreak -> if (loopDepth == 0) err(s.line, "「跳出」只能写在循环里")
            is SContinue -> if (loopDepth == 0) err(s.line, "「继续」只能写在循环里")
            is STry -> {
                checkBlock(s.body)
                scopes.add(HashMap())
                declareLocal(s.errName, s.line, false)
                for (st in s.catchBody) checkStmt(st)
                scopes.removeAt(scopes.size - 1)
            }
            is SUi -> {
                for (e in s.desc.events) {
                    if (!e.placeholder) {
                        lookup(e.callName, e.line.let { if (it <= 0) s.line else it })
                    }
                }
            }
        }
    }

    private fun checkExpr(e: Expr) {
        when (e) {
            is ENum, is EStr, is EBool, is ENull -> {}
            is EIdent -> lookup(e.name, e.line)
            is EUnary -> checkExpr(e.e)
            is EBinary -> { checkExpr(e.l); checkExpr(e.r) }
            is EArray -> for (i in e.items) checkExpr(i)
            is EMapLit -> for (v in e.values) checkExpr(v)
            is ECall -> { checkExpr(e.callee); for (a in e.args) checkExpr(a) }
            is EMember -> checkExpr(e.obj)
            is EIndex -> { checkExpr(e.obj); checkExpr(e.index) }
        }
    }
}