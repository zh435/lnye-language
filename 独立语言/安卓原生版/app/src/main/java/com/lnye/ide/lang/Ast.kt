package com.lnye.ide.lang

/* 玲语言 · 抽象语法树 */

class Program(val stmts: List<Stmt>)

sealed class Stmt(val line: Int)
class SDefine(line: Int, val name: String, val value: Expr?, val isConst: Boolean) : Stmt(line)
class SAssign(line: Int, val target: Expr, val value: Expr) : Stmt(line)
class SExpr(line: Int, val expr: Expr) : Stmt(line)
class SIf(line: Int, val branches: List<Pair<Expr, List<Stmt>>>, val elseBody: List<Stmt>?) : Stmt(line)
class SWhile(line: Int, val cond: Expr, val body: List<Stmt>) : Stmt(line)
class SForRange(line: Int, val name: String, val start: Expr, val end: Expr, val step: Expr?, val body: List<Stmt>) : Stmt(line)
class SForEach(line: Int, val name: String, val iter: Expr, val body: List<Stmt>) : Stmt(line)
class SFunc(line: Int, val name: String, val params: List<String>, val body: List<Stmt>) : Stmt(line) { var id: Int = -1 }
class SReturn(line: Int, val value: Expr?) : Stmt(line)
class SBreak(line: Int) : Stmt(line)
class SContinue(line: Int) : Stmt(line)
class STry(line: Int, val body: List<Stmt>, val errName: String, val catchBody: List<Stmt>) : Stmt(line)
class SUi(line: Int, val desc: UiDesc) : Stmt(line)

sealed class Expr(val line: Int)
class ENum(line: Int, val v: Double) : Expr(line)
class EStr(line: Int, val v: String) : Expr(line)
class EBool(line: Int, val v: Boolean) : Expr(line)
class ENull(line: Int) : Expr(line)
class EIdent(line: Int, val name: String) : Expr(line)
class EUnary(line: Int, val op: String, val e: Expr) : Expr(line)       // 负 / 非
class EBinary(line: Int, val op: String, val l: Expr, val r: Expr) : Expr(line)  // + - * / % ** == != < <= > >= 与 或
class EArray(line: Int, val items: List<Expr>) : Expr(line)
class EMapLit(line: Int, val keys: List<String>, val values: List<Expr>) : Expr(line)
class ECall(line: Int, val callee: Expr, val args: List<Expr>) : Expr(line)
class EMember(line: Int, val obj: Expr, val name: String) : Expr(line)
class EIndex(line: Int, val obj: Expr, val index: Expr) : Expr(line)