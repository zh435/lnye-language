package com.lnye.ide

import com.lnye.ide.lang.Host
import com.lnye.ide.lang.Interpreter
import com.lnye.ide.lang.Lexer
import com.lnye.ide.lang.Parser
import com.lnye.ide.lang.Sema
import com.lnye.ide.lang.NumV
import com.lnye.ide.lang.RunOutcome
import com.lnye.ide.ui.Jade
import com.lnye.ide.ui.parseUiColor
import androidx.compose.ui.graphics.Color
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

class CoreTest {
    class TestHost(private val dir: File) : Host {
        val out = StringBuilder()
        private var argv: List<String> = emptyList()
        override fun write(s: String) { out.append(s) }
        override fun readLine(prompt: String): String? = null
        override fun cwd(): File = dir
        override fun setArgs(list: List<String>) { argv = list }
        override fun args(): List<String> = argv
        override fun platform(): String = "jvm"
        override fun hostname(): String = "testhost"
    }

    private fun tmpDir(): File = Files.createTempDirectory("lnye-test").toFile()

    private fun runFull(src: String, args: List<String> = emptyList(), dir: File = tmpDir()): Triple<String, RunOutcome, Interpreter> {
        val host = TestHost(dir)
        val rt = Interpreter(host)
        val oc = rt.run(src, args)
        return Triple(host.out.toString(), oc, rt)
    }

    private fun out(src: String, args: List<String> = emptyList(), dir: File = tmpDir()): String {
        val (o, oc, _) = runFull(src, args, dir)
        if (!oc.ok) throw AssertionError("期望运行成功，但报错：" + oc.display)
        return o.removeSuffix("\n")
    }

    private fun err(src: String): RunOutcome {
        val (_, oc, _) = runFull(src)
        assertTrue("期望报错但运行成功", !oc.ok)
        return oc
    }

    /* 1. 词法/语法/基础计算 */
    @Test fun basicMath() {
        assertEquals("7", out("输出(1 + 2 * 3)"))
        assertEquals("9", out("输出((1 + 2) * 3)"))
        assertEquals("512", out("输出(2 ** 3 ** 2)"))
        assertEquals("1", out("输出(10 % 3)"))
        assertEquals("3.5", out("输出(7 / 2)"))
        assertEquals("2 真", out("输出(-3 + 5, 非 假)"))
        assertEquals("你好，玲", out("输出(\"你好\" + \"，\" + \"玲\")"))
        assertEquals("x=42", out("输出(\"x=\" + 42)"))
        assertEquals("真 真 真 真", out("输出(3 < 5, 3 == 3, 3 != 4, \"a\" < \"b\")"))
        assertEquals("假\n真", out("定义 a = 0\n定义 结果 = 假 与 (1 / 0 > 1)\n输出(结果)\n输出(真 或 (1 / 0 > 1))"))
        assertEquals("真 真", out("输出(真 且 真, 假 或者 真)"))
    }

    @Test fun lexicalErrors() {
        assertTrue(err("常量 PI = 3\nPI = 4").display.contains("常量"))
        assertTrue(err("输出(不存在)").display.contains("未定义"))
        val sc = err("输出(1\n输出(2)")
        assertTrue(sc.display, sc.display.contains("第") && sc.errorLine > 0)
        assertTrue(err("输出(1 / 0)").display.contains("除数不能是 0"))
        assertTrue(err("跳出").display.contains("只能写在循环里"))
        assertTrue(err("函数 a()\n 函数 b()\n 结束\n结束").display.contains("最外层"))
        // 语法错误带行号
        val syn = err("如果 真\n 输出(1)\n结束")
        assertTrue(syn.display, syn.display.contains("那么"))
        // 文本未闭合
        assertTrue(err("定义 a = \"abc").display.contains("行"))
        // 注释与中文引号字符串
        assertEquals("玲", out("# 注释\n输出(“玲”) // 行尾注释"))
    }

    /* 2. 分支与循环 */
    @Test fun controlFlow() {
        assertEquals("优秀 及格 不及格", out(
            "函数 评级(n)\n 如果 n >= 90 那么\n  返回 \"优秀\"\n 否则如果 n >= 60 那么\n  返回 \"及格\"\n 否则\n  返回 \"不及格\"\n 结束\n结束\n" +
                "输出(评级(95), 评级(70), 评级(30))"
        ))
        assertEquals("25", out("定义 i = 0\n定义 s = 0\n当 i < 10 循环\n i = i + 1\n 如果 i == 3 那么\n  继续\n 结束\n 如果 i == 8 那么\n  跳出\n 结束\n  s = s + i\n结束\n输出(s)"))
        assertEquals("5050", out("定义 s = 0\n循环 i 从 1 到 100\n s = s + i\n结束\n输出(s)"))
        assertEquals("10,7,4,1,", out("定义 t = \"\"\n循环 i 从 10 到 1 步长 -3\n t = t + 转文本(i) + \",\"\n结束\n输出(t)"))
        assertEquals("1", out("定义 c = 0\n循环 i 从 0 到 0\n c = c + 1\n结束\n输出(c)"))
        assertEquals("0", out("定义 c = 0\n循环 i 从 5 到 1\n c = c + 1\n结束\n输出(c)"))
        assertEquals("10", out("定义 s = 0\n遍历 x 在 [1, 2, 3, 4] 中\n s = s + x\n结束\n输出(s)"))
        assertEquals("甲乙", out("定义 m = {\"甲\": 1, \"乙\": 2}\n定义 键列表 = \"\"\n遍历 k 在 m 中\n 键列表 = 键列表 + k\n结束\n输出(键列表)"))
        assertEquals("玲-语-言-", out("定义 串 = \"\"\n遍历 c 在 \"玲语言\" 中\n 串 = 串 + c + \"-\"\n结束\n输出(串)"))
        assertEquals("1\n4\n9", out("循环 i 从 1 到 3\n 定义 平方 = i * i\n 输出(平方)\n结束"))
        assertEquals("1", out("如果 真 那么\n 定义 x = 1\n 输出(x)\n否则\n 定义 x = 2\n 输出(x)\n结束"))
    }

    /* 3. 函数 */
    @Test fun functions() {
        assertEquals("7", out("函数 加法(a, b)\n 返回 a + b\n结束\n输出(加法(3, 4))"))
        assertEquals("55", out("函数 fib(n)\n 如果 n < 2 那么\n  返回 n\n 结束\n 返回 fib(n - 1) + fib(n - 2)\n结束\n输出(fib(10))"))
        assertEquals("空", out("函数 没事做()\n 定义 x = 1\n结束\n输出(类型(没事做()))"))
        assertTrue(err("函数 f(a)\n 返回 a\n结束\nf(1, 2)").display.contains("需要 1 个参数"))
        assertEquals("15", out("定义 基数 = 10\n函数 加基(n)\n 返回 n + 基数\n结束\n输出(加基(5))"))
        assertEquals("6", out("输出(后面(2))\n函数 后面(x)\n 返回 x * 3\n结束"))
        // 函数重名 / 递归过深
        assertTrue(err("函数 a()\n结束\n定义 a = 1").display.contains("已经定义"))
        assertTrue(err("函数 f(n)\n 返回 f(n + 1)\n结束\n输出(f(1))").display.contains("层"))
    }

    /* 4. 数组、表、文本 */
    @Test fun collections() {
        assertEquals("10 30 3", out("定义 a = [10, 20, 30]\n输出(a[0], a[2], 长度(a))"))
        assertEquals("99", out("定义 a = [1, 2, 3]\na[1] = 99\n输出(a[1])"))
        assertTrue(err("定义 a = [1]\n输出(a[5])").display.contains("越界"))
        assertEquals("9,5,3,2,1\n9\n5-3-2-1", out("定义 a = [3, 1, 2]\n数组.添加(a, 5)\n数组.插入(a, 0, 9)\n数组.排序(a)\n数组.反转(a)\n输出(数组.连接(a, \",\"))\n输出(数组.删除(a, 0))\n输出(数组.连接(a, \"-\"))"))
        assertEquals("2,3 真 1 4", out("定义 a = [1,2,3,4]\n定义 b = 数组.切片(a, 1, 2)\n输出(数组.连接(b, \",\"), 数组.包含(a, 3), 数组.查找(a, 2), 长度(数组.复制(a)))"))
        assertEquals("玲 18\n19 女", out("定义 m = {\"名字\": \"玲\", 年龄: 18}\n输出(m.名字, m[\"年龄\"])\nm.年龄 = 19\nm[\"性别\"] = \"女\"\n输出(m.年龄, m.性别)"))
        assertEquals("空 空", out("定义 m = {}\n输出(m.没有的, 类型(m.没有的))"))
        assertEquals("到了", out("定义 数据 = {\"列表\": [1, 2, {\"深\": \"到了\"}]}\n输出(数据.列表[2].深)"))
        assertEquals("3 3", out("输出(文本.长度(\"玲语言\"), 文本.长度(\"a😀b\"))"))
        assertEquals("好世 言 2 a+b+c", out("输出(文本.子串(\"你好世界\", 1, 2), 文本.取字符(\"玲语言\", 2), 文本.查找(\"abcabc\", \"ca\"), 文本.替换(\"a-b-c\", \"-\", \"+\"))"))
        assertEquals("3 甲 甲|乙|丙 ABC abc", out("定义 段 = 文本.分割(\"甲,乙,丙\", \",\")\n输出(长度(段), 文本.去空白(\" 甲 \"), 文本.连接(段, \"|\"), 文本.转大写(\"abc\"), 文本.转小写(\"ABC\"))"))
        assertEquals("你好 玲，你 18 岁", out("输出(文本.格式化(\"你好 {}，你 {} 岁\", \"玲\", 18))"))
        assertEquals("真 真 真 哈哈哈 cba 真", out("输出(文本.包含(\"玲语言\", \"语\"), 文本.开头是(\"玲语言\", \"玲\"), 文本.结尾是(\"玲语言\", \"言\"), 文本.重复(\"哈\", 3), 文本.反转(\"abc\"), 文本.码点(\"玲\") == 0x73B2)"))
        // 新扩展
        assertEquals("你好 世界 -1 2", out("输出(文本.左(\"你好世界\", 2), 文本.右(\"你好世界\", 2), 文本.查找(\"abc\", \"z\"), 文本.计数(\"abcabc\", \"bc\"))"))
        assertEquals("00123 真 3", out("输出(文本.补左(\"123\", 5, \"0\"), 文本.是数字(\" 3.14 \"), 长度(文本.按行分割(\"a\\nb\\nc\")))"))
    }

    /* 5. 异常 */
    @Test fun exceptions() {
        assertEquals("抓到了：除数不能是 0", out("尝试\n 定义 x = 1 / 0\n 输出(x)\n捕获 错误\n 输出(\"抓到了：\" + 错误)\n结束"))
        assertEquals("e=故意出错", out("尝试\n 出错(\"故意出错\")\n捕获 e\n 输出(\"e=\" + e)\n结束"))
        assertEquals("从深处来", out("函数 深()\n 出错(\"从深处来\")\n结束\n函数 中转()\n 深()\n结束\n尝试\n 中转()\n捕获 e\n 输出(e)\n结束"))
        assertEquals("99", out("定义 k = 0\n尝试\n k = 1 / 0\n捕获 e\n k = 99\n结束\n输出(k)"))
        assertEquals("外层接到：内层转手：内层接", out("尝试\n 尝试\n  出错(\"内层接\")\n 捕获 e1\n  出错(\"内层转手：\" + e1)\n 结束\n捕获 e2\n 输出(\"外层接到：\" + e2)\n结束"))
        assertEquals("还活着", out("尝试\n 出错(\"x\")\n捕获 e\n结束\n输出(\"还活着\")"))
        val e = err("定义 a = 1\n定义 b = 0\n输出(a / b)")
        assertEquals(3, e.errorLine)
        assertTrue(e.Display().contains("除数"))
        assertEquals("运行时错误（第 3 行）：除数不能是 0", e.display)
        // 函数里的错误带函数名
        val e2 = err("函数 f()\n 返回 1 / 0\n结束\n输出(f())")
        assertTrue(e2.display, e2.display.contains("函数 f"))
    }

    private fun RunOutcome.Display(): String = display

    /* 6. 字节集 / 内存 */
    @Test fun bytesAndMemory() {
        assertEquals("3 e78eb2 玲", out("定义 b = 字节集.从文本(\"玲\")\n输出(字节集.长度(b), 字节集.十六进制(b), 字节集.转文本(b))"))
        assertEquals("ff0241", out("定义 b = 字节集.从十六进制(\"01020304\")\n字节集.设(b, 0, 255)\n定义 c = 字节集.合并(字节集.切片(b, 0, 2), 字节集.从文本(\"A\"))\n输出(字节集.十六进制(c))"))
        assertTrue(err("定义 b = 字节集.从文本(\"a\")\n输出(字节集.取(b, 5))").display.contains("越界"))
        assertEquals("65 66 真", out("定义 p = 内存.申请(16)\n内存.写字节(p, 65)\n内存.写字节(p + 1, 66)\n输出(内存.读字节(p), 内存.读字节(p + 1), p >= 内存.基址)"))
        assertEquals("-123456 3.25", out("定义 p = 内存.申请(16)\n内存.写整数(p, -123456)\n内存.写浮点(p + 8, 3.25)\n输出(内存.读整数(p), 内存.读浮点(p + 8))"))
        assertEquals("10 你好LNYE", out("定义 p = 内存.申请(64)\n定义 n = 内存.写文本(p, \"你好LNYE\")\n输出(n, 内存.读文本(p, n + 1))"))
        assertEquals("7 0", out("定义 p = 内存.申请(32)\n内存.填(p, 7, 4)\n定义 q = 内存.申请(32)\n内存.拷贝(q, p, 4)\n输出(内存.读字节(q + 3), 内存.读字节(q + 4))"))
        assertTrue(err("定义 p = 内存.申请(4)\n输出(内存.读整数(p + 6))").display.contains("越界"))
        assertEquals("真", out("定义 p = 内存.申请(64)\n内存.释放(p)\n定义 q = 内存.申请(64)\n输出(p == q)"))
        assertTrue(err("内存.释放(123456)").display.contains("不是用"))
        assertEquals("104", out("定义 前 = 内存.已用()\n定义 p = 内存.申请(100)\n输出(内存.已用() - 前)"))
    }

    /* 7. 文件 */
    @Test fun files() {
        val dir = tmpDir()
        val p = File(dir, "数据.txt").absolutePath
        assertEquals("第一行\n第二行\n真", out("文件.写文本(\"$p\", \"第一行\\n第二行\")\n输出(文件.读文本(\"$p\"))\n输出(文件.存在(\"$p\"))", dir = dir))
        assertEquals("真", out("文件.追加文本(\"$p\", \"\\n第三行\")\n输出(文件.取大小(\"$p\") > 0)", dir = dir))
        assertEquals("真", out("定义 列 = 文件.列目录(\"$dir\")\n输出(数组.包含(列, \"数据.txt\"))", dir = dir))
        val np = File(dir, "改名.txt").absolutePath
        val cp = File(dir, "副本.txt").absolutePath
        assertEquals("真 真\n假", out("文件.改名(\"$p\", \"$np\")\n文件.复制(\"$np\", \"$cp\")\n输出(文件.存在(\"$np\"), 文件.存在(\"$cp\"))\n文件.删除(\"$np\")\n文件.删除(\"$cp\")\n输出(文件.存在(\"$np\"))", dir = dir))
        val bp = File(dir, "二进制.bin").absolutePath
        assertEquals("00ff10", out("定义 b = 字节集.从十六进制(\"00ff10\")\n文件.写字节(\"$bp\", b)\n定义 c = 文件.读字节(\"$bp\")\n输出(字节集.十六进制(c))", dir = dir))
        assertTrue(err("文件.读文本(\"$dir/根本没有.txt\")").display.contains("ENOENT"))
        assertEquals("没读到", out("尝试\n 文件.读文本(\"$dir/nope.txt\")\n捕获 e\n 输出(\"没读到\")\n结束", dir = dir))
        // 相对路径 + 路径拼接 + 当前目录
        assertEquals("真 恩", out("定义 p = 文件.路径拼接(系统.当前目录(), \"相对.txt\")\n文件.写文本(p, \"恩\")\n输出(文件.存在(\"相对.txt\"), 文件.读文本(\"相对.txt\"))", dir = dir))
        assertEquals("txt", out("输出(文件.取扩展名(\"a/b/笔记.txt\"))", dir = dir))
        assertEquals("b", out("输出(文件.取文件名(\"a/b\"))", dir = dir))
        assertEquals("a", out("输出(文件.取目录(\"a/b\"))", dir = dir))
    }

    /* 8. 系统 */
    @Test fun system() {
        assertEquals("0 玲语言", out("定义 r = 系统.运行命令(\"echo 玲语言\")\n输出(r.状态, 文本.去空白(r.输出))"))
        assertEquals("真 19", out("定义 t = 系统.时间()\n输出(t > 1000000000000, 文本.长度(系统.格式化时间(t, \"YYYY-MM-DD HH:mm:ss\")))"))
        assertEquals("jvm 真 真", out("输出(系统.平台(), 文本.长度(系统.当前目录()) > 0, 文本.长度(系统.主机名()) > 0)"))
        assertEquals("shiba 空", out("系统.设环境变量(\"LNYE_TEST_ENV\", \"shiba\")\n输出(系统.环境变量(\"LNYE_TEST_ENV\"), 系统.环境变量(\"绝对没有这个变量XYZ\"))"))
        assertEquals("甲,乙", out("输出(数组.连接(系统.参数(), \",\"))", args = listOf("甲", "乙")))
        assertEquals("3 3.14 4 9 7", out("输出(数学.取整(3.9), 数学.四舍五入(3.14159, 2), 数学.平方根(16), 数学.最大值(1, 9, 5), 数学.绝对值(-7))"))
        val (_, oc, _) = runFull("系统.退出(7)")
        assertTrue(oc.ok); assertEquals(7, oc.exitCode)
        assertTrue(err("系统.剪贴板读()").display.contains("不支持"))
    }

    /* 9. 界面（#lnye） */
    private val 占位界面 = """#lnye （
  “盒子1
  宽=300px;
  高=600px;
  圆角=15px;
  位置=相对;
    “盒子2
    宽=50px;
    高=50px;
    圆角=10px;
    位置=绝对;
    ”
  ”
  “后端
  点击“盒子2”时调用=******
  点击“盒子1”时调用=******
  ”
)"""

    @Test fun uiBlock() {
        assertEquals("1 2\n300px 50px 绝对", out(占位界面 + "\n输出(界面.数量(), 长度(界面.事件列表()))\n定义 b1 = 界面.查找(界面.当前(), \"盒子1\")\n定义 b2 = 界面.查找(界面.当前(), \"盒子2\")\n输出(b1.属性.宽, b2.属性.宽, b2.属性.位置)"))
        assertEquals("空", out(占位界面 + "\n输出(类型(界面.查找(界面.当前(), \"不存在的盒子\")))"))

        // 占位 ****** 能编译，但触发时报未绑定
        val ph = runFull(占位界面 + "\n界面.触发(界面.当前(), \"盒子2\", \"点击\")\n")
        assertTrue(!ph.second.ok)
        assertTrue(ph.second.display, ph.second.display.contains("占位") || ph.second.display.contains("未绑定"))

        // 导出 JSON / HTML
        val json = out(占位界面 + "\n输出(界面.导出JSON())")
        assertTrue(json, json.contains("\"名\": \"盒子1\"") && json.contains("\"类型\": \"界面\""))
        val html = out(占位界面 + "\n输出(界面.生成HTML())")
        assertTrue(html, html.contains("width:300px") && html.contains("data-lnye-event"))

        // 事件函数不存在 → 编译期报错
        val bad = err("#lnye (\n “盒子1\n 宽=10px;\n ”\n “后端\n 点击“盒子1”时调用=根本不存在\n ”\n)")
        assertTrue(bad.display, bad.display.contains("未定义"))

        // 界面块夹在普通代码之间
        assertEquals("前\n后 1", out("输出(\"前\")\n#lnye (\n “界面A\n 宽=1px;\n ”\n)\n输出(\"后\", 界面.数量())"))
        // 多个界面
        assertEquals("2 界面B 2px", out("#lnye (\n “界面A\n ”\n)\n#lnye (\n “界面B\n 宽=2px;\n ”\n)\n输出(界面.数量(), 界面.当前().根[0].名, 界面.查找(界面.当前(), \"界面B\").属性.宽)"))
    }

    @Test fun uiTrigger() {
        val withFuncs = 占位界面.replace("点击“盒子2”时调用=******", "点击“盒子2”时调用=点盒子2").replace("点击“盒子1”时调用=******", "点击“盒子1”时调用=点盒子1") + """
函数 点盒子2(元素, 事件名, 界面)
  输出("收到:" + 元素 + "/" + 事件名 + "/根" + 长度(界面.根))
  返回 "盒子2 被点了"
结束
函数 点盒子1(元素)
  输出("点了:" + 元素)
结束
定义 r = 界面.触发(界面.当前(), "盒子2", "点击")
输出(r)
界面.触发("盒子1", "单击")
"""
        assertEquals("收到:盒子2/点击/根2\n盒子2 被点了\n点了:盒子1", out(withFuncs))
        // 只收 0 个参数的函数也能绑
        assertEquals("ok", out("""
#lnye (
 “按钮
 宽=100px;
 ”
 “后端
 点击“按钮”时调用=被点
 ”
)
函数 被点()
  输出("ok")
结束
界面.触发("按钮", "点按")
"""))
        // 返回值 + 界面对象透传
        assertEquals("表 点击", out("""
#lnye (
 “按钮
 ”
 “后端
 点击“按钮”时调用=处理
 ”
)
函数 处理(元素, 事件名, 界面)
  输出(类型(界面), 事件名)
结束
界面.触发("按钮", "点击")
"""))
    }

    /* 10. v1.2 扩展：时间 / JSON / 正则 / 编码 / 随机 / 哈希 */
    @Test fun extras() {
        assertEquals("2026-12-17 08:05:09", out("输出(时间.格式化(时间.解析(\"2026-12-17 08:05:09\"), \"YYYY-MM-DD HH:mm:ss\"))"))
        assertEquals("2026 12 17 星期四", out("输出(时间.年(时间.解析(\"2026-12-17 08:05:09\")), 时间.月(时间.解析(\"2026-12-17 08:05:09\")), 时间.日(时间.解析(\"2026-12-17 08:05:09\")), 时间.星期(时间.解析(\"2026-12-17 08:05:09\")))"))
        assertEquals("玲 3 真 空 空", out("定义 d = JSON.解析(\"{\\\"名\\\":\\\"玲\\\",\\\"列表\\\":[1,2,3],\\\"ok\\\":true,\\\"n\\\":null}\")\n输出(d.名, 长度(d.列表), d.ok, d.n, 类型(d.n))"))
        assertEquals("[1,2]", out("定义 j = JSON.生成([1,2])\n输出(文本.替换(文本.替换(文本.替换(j, \"\\n\", \"\"), \" \", \"\"), \"\\t\", \"\"))"))
        assertEquals("真 1 1 22", out("输出(正则.匹配(\"abc123\", \"\\\\d+\"), 正则.查找(\"abc123\", \"\\\\d\"), 文本.连接(正则.查找全部(\"a1b22c\", \"\\\\d+\"), \" \"))"))
        assertEquals("a-b-c", out("输出(正则.替换(\"a1b2c\", \"\\\\d\", \"-\"))"))
        assertEquals("546y 玲", out("定义 b = 编码.Base64编码(\"玲\")\n输出(b, 字节集.转文本(编码.Base64解码(b)))"))
        assertEquals("a%20b", out("输出(编码.URL编码(\"a b\"))"))
        assertEquals("玲", out("输出(编码.UTF8解码(编码.UTF8编码(\"玲\")))"))
        assertEquals("e78eb2", out("输出(编码.十六进制编码(\"玲\"))"))
        assertEquals("7", out("输出(随机.整数(7, 7))"))
        assertEquals("3", out("定义 a = [1,2,3]\n随机.洗牌(a)\n输出(长度(a))"))
        assertEquals("36", out("输出(长度(随机.UUID()))"))
        assertEquals("900150983cd24fb0d6963f7d28e17f72", out("输出(哈希.MD5(\"abc\"))"))
        assertEquals("a9993e364706816aba3e25717850c26c9cd0d89d", out("输出(哈希.SHA1(\"abc\"))"))
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", out("输出(哈希.SHA256(\"abc\"))"))
        assertEquals("4 12 105", out("输出(数学.最大公约数(12, 8), 数学.最小公倍数(4, 6), 数学.最大公约数(210, 105))"))
        assertEquals("3.14", out("输出(数学.保留小数(3.14159, 2))"))
        assertEquals("8 3 -1", out("定义 a = [1, 2, 2, 3]\n输出(数组.求和(a), 长度(数组.去重(a)), 数组.查找(a, 9))"))
    }

    /* 11. 官方示例：你好.ly / 排序算法.ly / 内存演示.ly / 九九十乘法表 */
    @Test fun samples() {
        val o = out("""
# 第一个玲语言程序
输出("你好，玲语言！")
定义 名字 = "玲"
定义 年龄 = 18
输出("我叫" + 名字 + "，今年 " + 年龄 + " 岁")
函数 阶乘(n)
    如果 n <= 1 那么
        返回 1
    否则
        返回 n * 阶乘(n - 1)
    结束
结束
输出("5 的阶乘 = " + 转文本(阶乘(5)))
定义 总数 = 0
循环 i 从 1 到 100
    总数 = 总数 + i
结束
输出("1 到 100 的和 = " + 转文本(总数))
""")
        assertTrue(o.contains("5 的阶乘 = 120") && o.contains("1 到 100 的和 = 5050"))
        val sortOut = out("""
函数 快排(原列表)
    如果 长度(原列表) <= 1 那么
        返回 原列表
    结束
    定义 基准 = 原列表[0]
    定义 小 = []
    定义 大 = []
    循环 i 从 1 到 长度(原列表) - 1
        如果 原列表[i] < 基准 那么
            数组.添加(小, 原列表[i])
        否则
            数组.添加(大, 原列表[i])
        结束
    结束
    定义 左 = 快排(小)
    定义 右 = 快排(大)
    数组.添加(左, 基准)
    遍历 x 在 右 中
        数组.添加(左, x)
    结束
    返回 左
结束
定义 原始 = [5, 3, 8, 1, 9, 2, 7]
输出(数组.连接(快排(原始), ", "))
""")
        assertEquals("1, 2, 3, 5, 7, 8, 9", sortOut)
    }

    /* 所有内置示例必须能通过 词法 → 语法 → 语义 三关。
       以后改内核或改示例，这里挂了就说明有示例写坏了。 */
    @Test fun allSamplesPassSema() {
        val dir = File("src/main/assets/samples")
        assertTrue("找不到示例目录：" + dir.absolutePath, dir.isDirectory)
        val files = dir.listFiles { f -> f.name.endsWith(".ly") }!!.sortedBy { it.name }
        assertTrue("示例目录是空的", files.isNotEmpty())
        val host = object : Host {
            override fun write(s: String) {}
            override fun readLine(prompt: String): String? = null
        }
        val interp = Interpreter(host)          // 只为拿到完整内置函数名表
        var bad = ""
        for (f in files) {
            val src = f.readText()
            try {
                val prog = Parser(Lexer.lex(src)).parseProgram()
                Sema(interp.builtins.keys).check(prog)
            } catch (e: Throwable) {
                bad += "\n【" + f.name + "】" + (e.message ?: e.javaClass.simpleName)
            }
        }
        assertEquals("有示例没通过语法/语义检查：$bad", "", bad)
    }

    /* 12. 作用域与重复定义（语义检查回归） */
    @Test fun loopVarDoesNotLeak() {
        val e1 = err("遍历 x 在 [1, 2, 3] 中 结束\n输出(x)")
        assertTrue("应提示 x 未定义", e1.errorMessage?.contains("x") == true)
        val e2 = err("循环 i 从 1 到 3 步长 1 结束\n输出(i)")
        assertTrue("应提示 i 未定义", e2.errorMessage?.contains("i") == true)
    }

    @Test fun duplicateDefineRejected() {
        val e = err("定义 a = 1\n定义 a = 2\n输出(a)")
        assertTrue("应提示重复定义", e.errorMessage?.contains("已经定义过") == true)
    }

    @Test fun loopVarShadowingAllowed() {
        assertEquals("0", out("定义 a = 0\n遍历 a 在 [3] 中 结束\n输出(a)"))
    }
    /* 13. 返回路径与边界提示 */
    @Test fun missingReturnOnSomePath() {
        val e = err("函数 f(n)\n    如果 n > 0 那么\n        返回 1\n    结束\n结束\n输出(f(1))")
        assertTrue("应提示有分支没返回", e.errorMessage?.contains("分支") == true)
    }

    @Test fun allPathsReturnOk() {
        assertEquals("1", out("函数 f(n)\n    如果 n > 0 那么\n        返回 1\n    否则\n        返回 0\n    结束\n结束\n输出(f(1))"))
        // 死循环里的返回也算一定返回
        assertEquals("7", out("函数 g()\n    当 真 循环\n        返回 7\n    结束\n结束\n输出(g())"))
        // 纯无返回值函数不受限制
        assertEquals("ok", out("函数 h()\n    输出(\"ok\")\n结束\nh()"))
    }

    @Test fun unclosedQuotesGiveHint() {
        val e = err("输出(\"没有收尾)")
        assertTrue("应提示引号没配对", e.errorMessage?.contains("收尾") == true)
        val e2 = err("#lnye (\n  “盒子\n  宽=100px;\n)\n输出(1)")
        assertTrue("应提示界面块没闭合", e2.errorMessage?.contains("界面块") == true)
    }

    /* 14. 颜色解析：中文命名 / 英文颜色名（大小写不敏感）/ hex / 未知值 */
    @Test fun uiColorNames() {
        val p = Jade
        assertEquals(Color(0xFF121212), parseUiColor("black", p))
        assertEquals(Color(0xFF121212), parseUiColor("Black", p))   // 大小写混合
        assertEquals(Color(0xFFFFFFFF), parseUiColor("white", p))
        assertEquals(Color(0xFF9E9E9E), parseUiColor("gray", p))
        assertEquals(Color(0xFF9E9E9E), parseUiColor("grey", p))     // 别名
        assertEquals(Color(0xFFE53935), parseUiColor("red", p))
        assertEquals(Color(0xFFE53935), parseUiColor("红", p))       // 中文命名仍认
        assertEquals(Color(0xFF000000), parseUiColor("#000000", p))  // hex
        assertNull("未知颜色名应返回 null", parseUiColor("不存在的颜色", p))
    }
}
