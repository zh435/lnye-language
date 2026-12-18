package com.lnye.ide.lang

/* 玲语言 · 语法分析器：token 流 → AST（递归下降，照参考实现逐条移植） */

class Parser(private val toks: List<Token>) {
    private var p = 0

    private fun cur(): Token = if (p < toks.size) toks[p] else toks.last()
    private fun look(off: Int = 0): Token = if (toks.isEmpty()) cur()
        else if (p + off < toks.size) toks[p + off] else toks[toks.size - 1]
    private fun isSym(v: String, off: Int = 0): Boolean { val t = look(off); return t.type == "符号" && t.value == v }
    private fun isKw(v: String, off: Int = 0): Boolean { val t = look(off); return t.type == "关键字" && t.value == v }
    private fun isNl(): Boolean = cur().type == "换行"
    private fun isEnd(): Boolean = cur().type == "结束"
    private fun eat(): Token = toks[p++]
    private fun skipNl() { while (isNl()) p++ }

    private fun err(msg: String, tok: Token = cur()): Nothing =
        throw LnyeException("语法错误", "第 ${tok.line} 行：$msg（附近是「${tok.value}」）", tok.line)

    private fun expectSym(v: String): Token {
        val t = cur()
        if (t.type == "符号" && t.value == v) return eat()
        err("这里应该是「$v」", t)
    }

    private fun expectKw(v: String): Token {
        val t = cur()
        if (t.type == "关键字" && t.value == v) return eat()
        err("这里应该是关键字「$v」", t)
    }

    private fun expectIdent(): String {
        val t = cur()
        if (t.type == "标识符") return eat().value
        err("这里应该是一个名字（变量名/函数名）", t)
    }

    fun parseProgram(): Program {
        val stmts = parseStmtList(null)
        if (!isEnd()) err("多出来的内容", cur())
        return Program(stmts)
    }

    private fun parseStmtList(stopKw: Set<String>?): List<Stmt> {
        val out = ArrayList<Stmt>()
        while (true) {
            skipNl()
            val t = cur()
            if (t.type == "结束") break
            if (stopKw != null && t.type == "关键字" && t.value in stopKw) break
            if (t.type == "关键字" && (t.value == "结束" || t.value == "否则" || t.value == "否则如果" || t.value == "捕获")) {
                err("「${t.value}」对不上前面的开头", t)
            }
            out.add(parseStmt())
        }
        return out
    }

    private fun parseStmt(): Stmt {
        val t = cur()
        if (t.type == "界面块") {
            eat()
            val desc = UiDsl.parse(t.value, t.line)
            return SUi(t.line, desc)
        }
        if (t.type == "关键字") {
            when (t.value) {
                "定义", "常量" -> return parseDefine()
                "如果" -> return parseIf()
                "当" -> return parseWhile()
                "循环" -> return parseForRange()
                "遍历" -> return parseForEach()
                "函数" -> return parseFunc()
                "返回" -> return parseReturn()
                "跳出" -> { eat(); return SBreak(t.line) }
                "继续" -> { eat(); return SContinue(t.line) }
                "尝试" -> return parseTry()
            }
        }
        val left = parseExpr()
        if (isSym("=")) {
            eat()
            skipNl()
            if (left !is EIdent && left !is EIndex && left !is EMember) err("赋值号左边必须是变量、数组元素或表的字段", t)
            val right = parseExpr()
            return SAssign(t.line, left, right)
        }
        return SExpr(t.line, left)
    }

    private fun parseDefine(): SDefine {
        val head = eat()
        val isConst = head.value == "常量"
        val name = expectIdent()
        var value: Expr? = null
        if (isSym("=")) { eat(); skipNl(); value = parseExpr() }
        return SDefine(head.line, name, value, isConst)
    }

    private fun parseIf(): SIf {
        val head = eat()
        val branches = ArrayList<Pair<Expr, List<Stmt>>>()
        var cond = parseExpr()
        expectKw("那么")
        skipNl()
        var body = parseStmtList(setOf("否则如果", "否则", "结束"))
        branches.add(cond to body)
        while (isKw("否则如果")) {
            eat()
            cond = parseExpr()
            expectKw("那么")
            skipNl()
            body = parseStmtList(setOf("否则如果", "否则", "结束"))
            branches.add(cond to body)
        }
        var elseBody: List<Stmt>? = null
        if (isKw("否则")) {
            eat()
            skipNl()
            elseBody = parseStmtList(setOf("结束"))
        }
        expectKw("结束")
        return SIf(head.line, branches, elseBody)
    }

    private fun parseWhile(): SWhile {
        val head = eat()
        val cond = parseExpr()
        expectKw("循环")
        skipNl()
        val body = parseStmtList(setOf("结束"))
        expectKw("结束")
        return SWhile(head.line, cond, body)
    }

    private fun parseForRange(): SForRange {
        val head = eat()
        val name = expectIdent()
        expectKw("从")
        val start = parseExpr()
        expectKw("到")
        val end = parseExpr()
        var step: Expr? = null
        if (isKw("步长")) { eat(); step = parseExpr() }
        skipNl()
        val body = parseStmtList(setOf("结束"))
        expectKw("结束")
        return SForRange(head.line, name, start, end, step, body)
    }

    private fun parseForEach(): SForEach {
        val head = eat()
        val name = expectIdent()
        expectKw("在")
        val iter = parseExpr()
        expectKw("中")
        skipNl()
        val body = parseStmtList(setOf("结束"))
        expectKw("结束")
        return SForEach(head.line, name, iter, body)
    }

    private fun parseFunc(): SFunc {
        val head = eat()
        val name = expectIdent()
        expectSym("(")
        val params = ArrayList<String>()
        if (!isSym(")")) {
            while (true) {
                params.add(expectIdent())
                if (isSym(",")) { eat(); continue }
                break
            }
        }
        expectSym(")")
        skipNl()
        val body = parseStmtList(setOf("结束"))
        expectKw("结束")
        return SFunc(head.line, name, params, body)
    }

    private fun parseReturn(): SReturn {
        val head = eat()
        val t = cur()
        val empty = t.type == "换行" || t.type == "结束" ||
            (t.type == "关键字" && (t.value == "结束" || t.value == "否则" || t.value == "否则如果" || t.value == "捕获"))
        if (empty) return SReturn(head.line, null)
        return SReturn(head.line, parseExpr())
    }

    private fun parseTry(): STry {
        val head = eat()
        skipNl()
        val body = parseStmtList(setOf("捕获"))
        expectKw("捕获")
        val errName = expectIdent()
        skipNl()
        val catchBody = parseStmtList(setOf("结束"))
        expectKw("结束")
        return STry(head.line, body, errName, catchBody)
    }

    /* ---------------- 表达式 ---------------- */

    private fun parseExpr(): Expr = parseOr()

    private fun parseOr(): Expr {
        var left = parseAnd()
        while (isKw("或") || isKw("或者") || isSym("||")) {
            val op = eat()
            left = EBinary(op.line, "或", left, parseAnd())
        }
        return left
    }

    private fun parseAnd(): Expr {
        var left = parseCompare()
        while (isKw("与") || isKw("且") || isKw("并且") || isSym("&&")) {
            val op = eat()
            left = EBinary(op.line, "与", left, parseCompare())
        }
        return left
    }

    private val CMP = setOf("==", "!=", "<", "<=", ">", ">=")

    private fun parseCompare(): Expr {
        var left = parseAdd()
        while (cur().type == "符号" && cur().value in CMP) {
            val op = eat()
            left = EBinary(op.line, op.value, left, parseAdd())
        }
        return left
    }

    private fun parseAdd(): Expr {
        var left = parseMul()
        while (isSym("+") || isSym("-")) {
            val op = eat()
            left = EBinary(op.line, op.value, left, parseMul())
        }
        return left
    }

    private fun parseMul(): Expr {
        var left = parsePow()
        while (isSym("*") || isSym("/") || isSym("%")) {
            val op = eat()
            left = EBinary(op.line, op.value, left, parsePow())
        }
        return left
    }

    private fun parsePow(): Expr {
        val left = parseUnary()
        if (isSym("**")) {
            val op = eat()
            return EBinary(op.line, "**", left, parsePow())
        }
        return left
    }

    private fun parseUnary(): Expr {
        val t = cur()
        if (isSym("-") || isSym("!") || isKw("非")) {
            eat()
            val op = if (t.value == "非" || t.value == "!") "非" else "负"
            return EUnary(t.line, op, parseUnary())
        }
        return parsePostfix()
    }

    private fun parsePostfix(): Expr {
        var base = parsePrimary()
        while (true) {
            if (isSym("(")) {
                val op = eat()
                val args = ArrayList<Expr>()
                skipNl()
                if (!isSym(")")) {
                    while (true) {
                        skipNl()
                        args.add(parseExpr())
                        skipNl()
                        if (isSym(",")) { eat(); continue }
                        break
                    }
                }
                expectSym(")")
                base = ECall(op.line, base, args)
                continue
            }
            if (isSym(".")) {
                eat()
                val name = expectIdent()
                base = EMember(base.line, base, name)
                continue
            }
            if (isSym("[")) {
                val op = eat()
                val idx = parseExpr()
                expectSym("]")
                base = EIndex(op.line, base, idx)
                continue
            }
            break
        }
        return base
    }

    private fun parsePrimary(): Expr {
        val t = cur()
        if (t.type == "数字") { eat(); return ENum(t.line, t.num) }
        if (t.type == "文本") { eat(); return EStr(t.line, t.value) }
        if (t.type == "标识符") { eat(); return EIdent(t.line, t.value) }
        if (t.type == "关键字") {
            if (t.value == "真") { eat(); return EBool(t.line, true) }
            if (t.value == "假") { eat(); return EBool(t.line, false) }
            if (t.value == "空") { eat(); return ENull(t.line) }
        }
        if (isSym("(")) {
            eat()
            val e = parseExpr()
            expectSym(")")
            return e
        }
        if (isSym("[")) {
            eat()
            val items = ArrayList<Expr>()
            skipNl()
            if (!isSym("]")) {
                while (true) {
                    skipNl()
                    items.add(parseExpr())
                    skipNl()
                    if (isSym(",")) { eat(); continue }
                    break
                }
            }
            expectSym("]")
            return EArray(t.line, items)
        }
        if (isSym("{")) {
            eat()
            val keys = ArrayList<String>()
            val values = ArrayList<Expr>()
            skipNl()
            if (!isSym("}")) {
                while (true) {
                    skipNl()
                    val k = cur()
                    val key: String
                    when (k.type) {
                        "文本", "标识符" -> { key = k.value; eat() }
                        "数字" -> { key = numToStr(k.num); eat() }
                        else -> err("表的键必须是文字或名字", k)
                    }
                    expectSym(":")
                    val v = parseExpr()
                    keys.add(key); values.add(v)
                    skipNl()
                    if (isSym(",")) { eat(); continue }
                    break
                }
            }
            expectSym("}")
            return EMapLit(t.line, keys, values)
        }
        err("这里应该是一个值（数字、文本、变量、表达式…）", t)
    }
}