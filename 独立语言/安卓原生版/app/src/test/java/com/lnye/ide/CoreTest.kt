package com.lnye.ide

import com.lnye.ide.lang.Host
import com.lnye.ide.lang.Interpreter
import com.lnye.ide.lang.Lexer
import com.lnye.ide.lang.Parser
import com.lnye.ide.lang.Sema
import com.lnye.ide.lang.NumV
import com.lnye.ide.lang.UiDsl
import com.lnye.ide.ui.namedColorHex
import com.lnye.ide.ui.parseOpacity
import com.lnye.ide.ui.imageTargetSize
import com.lnye.ide.ui.fitImageInBox
import com.lnye.ide.ui.EditorAssist
import com.lnye.ide.ui.autoIndent
import com.lnye.ide.ui.fontFamilyKey
import com.lnye.ide.ui.Highlighter
import com.lnye.ide.ui.Jade
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import com.lnye.ide.lang.RunOutcome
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

    /* 9. 界面（#lnye）—— 只支持中文 HTML 规范语法 */
    private val 占位界面 = """#lnye{
  <页面>
    <块 标识="盒子1" 类="盒子1">
      <块 标识="盒子2" 类="盒子2"></块>
    </块>
  </页面>

  <样式>
    .盒子1 {
      宽: 300px;
      高: 600px;
      圆角: 15px;
      位置: 相对;
    }
    .盒子2 {
      宽: 50px;
      高: 50px;
      圆角: 10px;
      位置: 绝对;
    }
  </样式>

  {后端
    点击“盒子2”时调用=******
    点击“盒子1”时调用=******
  }
}"""

    @Test fun uiBlock() {
        assertEquals("1 2\n300px 50px 绝对", out(占位界面 + "\n输出(界面.数量(), 长度(界面.事件列表()))\n定义 b1 = 界面.查找(界面.当前(), \"盒子1\")\n定义 b2 = 界面.查找(界面.当前(), \"盒子2\")\n输出(b1.属性.宽, b2.属性.宽, b2.属性.位置)"))
        assertEquals("空", out(占位界面 + "\n输出(类型(界面.查找(界面.当前(), \"不存在的盒子\")))"))

        val ph = runFull(占位界面 + "\n界面.触发(界面.当前(), \"盒子2\", \"点击\")\n")
        assertTrue(!ph.second.ok)
        assertTrue(ph.second.display, ph.second.display.contains("占位") || ph.second.display.contains("未绑定"))

        val json = out(占位界面 + "\n输出(界面.导出JSON())")
        assertTrue(json, json.contains("\"名\": \"盒子1\"") && json.contains("\"类型\": \"界面\""))
        val html = out(占位界面 + "\n输出(界面.生成HTML())")
        assertTrue(html, html.contains("width:300px") && html.contains("data-lnye-event"))

        // 事件函数不存在 → 编译期报错
        val bad = err("#lnye{\n <页面><块 标识=\"盒子1\">\n </块></页面>\n {后端\n 点击“盒子1”时调用=根本不存在\n }\n}")
        assertTrue(bad.display, bad.display.contains("未定义"))

        // 界面块夹在普通代码之间
        assertEquals("前\n后 1", out("输出(\"前\")\n#lnye{\n <页面><块 标识=\"界面A\"></块></页面>\n}\n输出(\"后\", 界面.数量())"))
        // 多个界面
        assertEquals("2 页面 2px", out("#lnye{\n <页面><块 标识=\"界面A\"></块></页面>\n}\n#lnye{\n <页面><块 标识=\"界面B\" 类=\"界面B\"></块></页面>\n <样式>\n .界面B { 宽: 2px; }\n </样式>\n}\n输出(界面.数量(), 界面.当前().根[0].名, 界面.查找(界面.当前(), \"界面B\").属性.宽)"))
    }

    @Test fun uiHtmlSyntaxDetails() {
        val src = """
#lnye{
  <页面>
    <块 标识="锁屏" 类="锁屏">
      <!-- 灵动岛 -->
      <块 标识="灵动岛" 类="灵动岛" 点击="被点"></块>
      <标题1 标识="标题" 类="标题">08:08</标题1>
      <图片 标识="壁纸" 类="壁纸" 源="image_25600"/>
      <换行/>
      <分割线 标识="横线"/>
    </块>
  </页面>
  <样式>
    .锁屏 { 宽: 300px; 高: 600px; }
    .灵动岛 { 宽: 90px; 高: 29px; 背景色: 黑; }
    .标题 { 字号: 100px; 对齐: 中; }
    .壁纸 { 宽: 300px; 高: 600px; }
    分割线 { 宽: 300px; }
  </样式>
}
"""
        val desc = UiDsl.parse(src.trimIndent(), 1)
        val page = desc.roots.first()
        val lock = page.children.first()
        assertEquals("html", page.tagType)
        assertEquals("锁屏", lock.name)
        assertEquals("灵动岛", lock.children[0].name)
        assertEquals("灵动岛", lock.notes.first())   // 注释归它所在的父标签
        assertEquals("08:08", lock.children[1].text)
        assertEquals("h1", lock.children[1].tagType)
        assertEquals("img", lock.children[2].tagType)
        assertEquals("br", lock.children[3].tagType)
        assertEquals("hr", lock.children[4].tagType)
        assertEquals(1, desc.events.size)
        assertEquals("点击", desc.events.first().event)
        assertEquals("灵动岛", desc.events.first().element)
    }

    @Test fun uiOldSyntaxRejected() {
        // 1) 旧圆括号引号块
        val a = err("#lnye （\n “盒子1\n 宽=300px;\n ”\n)")
        assertTrue(a.display, a.display.contains("旧语法已废弃") && a.display.contains("修复建议"))
        // 2) 旧圆括号 + 新标签混写
        val b = err("#lnye (\n <页面></页面>\n)")
        assertTrue(b.display, b.display.contains("旧语法已废弃"))
        // 3) 自定义标签不在词表
        val c = err("#lnye{\n <页面>\n <锁屏 宽=\"300px\"></锁屏>\n </页面>\n}")
        assertTrue(c.display, c.display.contains("未知标签") && c.display.contains("标识"))
        // 4) 旧分号属性块
        val d = err("#lnye{\n <页面>\n <块 标识=\"a\">\n 宽=300px;\n </块>\n </页面>\n}")
        assertTrue(d.display, d.display.contains("旧语法已废弃") || d.display.contains("英文双引号"))
        // 5) 颜色= 歧义属性
        val e = err("#lnye{\n <页面>\n <块 标识=\"a\" 颜色=\"白\"></块>\n </页面>\n}")
        assertTrue(e.display, e.display.contains("颜色") && e.display.contains("文字色"))
        // 6) 无引号属性值
        val f = err("#lnye{\n <页面>\n <块 标识=a></块>\n </页面>\n}")
        assertTrue(f.display, f.display.contains("英文双引号"))
        // 7) 未知属性
        val g = err("#lnye{\n <页面>\n <块 标识=\"a\" 图片=\"x\"></块>\n </页面>\n}")
        assertTrue(g.display, g.display.contains("未知属性"))
        // 8) 事件绑定名不存在
        val h = err("#lnye{\n <页面>\n <块 标识=\"a\"></块>\n </页面>\n {后端\n 点击“b”时调用=******\n }\n}")
        assertTrue(h.display, h.display.contains("标识") && h.display.contains("不存在"))
        // 9) 自闭合标签没写 /
        val i = err("#lnye{\n <页面>\n <图片 标识=\"a\" 源=\"x\">\n </图片>\n </页面>\n}")
        assertTrue(i.display, i.display.contains("自闭合") || i.display.contains("未知"))
        // 10) 行号与列号都在
        assertTrue(c.display, c.display.contains("行") && c.display.contains("列"))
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
        assertEquals("收到:盒子2/点击/根1\n盒子2 被点了\n点了:盒子1", out(withFuncs))
        // 只收 0 个参数的函数也能绑
        assertEquals("ok", out("""
#lnye{
 <页面>
  <按钮 标识="按钮" 类="按钮" 点击="被点">点我</按钮>
 </页面>
 <样式>
  .按钮 { 宽: 100px; }
 </样式>
}
函数 被点()
  输出("ok")
结束
界面.触发("按钮", "点按")
"""))
        // 返回值 + 界面对象透传
        assertEquals("表 点击", out("""
#lnye{
 <页面>
  <块 标识="按钮"></块>
 </页面>
 {后端
 点击“按钮”时调用=处理
 }
}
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
        val e2 = err("#lnye{\n <页面>\n <块 标识=\"a\">\n </页面>\n}")
        assertTrue("应提示标签对不上", e2.errorMessage?.contains("对不上") == true)
    }

    @Test fun samplesUiColorsFollowTheme() {
        val dir = File("src/main/assets/samples")
        var bad = ""
        val hex = Regex("#[0-9A-Fa-f]{3,8}")
        for (f in dir.listFiles { x -> x.name.endsWith(".ly") }!!) {
            val src = f.readText()
            if (!src.contains("#lnye")) continue
            // 界面块里的 背景色= 不许写死十六进制（写死深色在浅色主题下文字看不见，写死浅色在深色主题下同样瞎）
            for ((i, line) in src.lines().withIndex()) {
                val t = line.trim()
                if ((t.contains("背景色=\"") || t.startsWith("背景色:")) && hex.containsMatchIn(t)) bad += "\n【${f.name}】第${i + 1}行背景色写死：$t"
            }
        }
        assertEquals("示例背景色应使用主题语义色（表面/次表面/背景/强调色）：$bad", "", bad)
        // 自带示例图必须真的打包进 assets，不然图片界面一打开就是「加载失败」
        assertTrue("缺少内置示例图", File("src/main/assets/samples_img/demo_seal.png").isFile)
        assertTrue("图片界面示例应引用内置示例图", File("src/main/assets/samples/图片界面.ly").readText().contains("samples_img/demo_seal.png"))
    }

    @Test fun legacySampleHashesValid() {
        val hex = Regex("^[0-9a-f]{64}$")
        val dir = File("src/main/assets/samples")
        val current = dir.listFiles { f -> f.name.endsWith(".ly") }!!.map { f ->
            java.security.MessageDigest.getInstance("SHA-256").digest(f.readBytes())
                .joinToString("") { b -> String.format("%02x", b) }
        }.toSet()
        assertTrue("旧版「系统能力演示」哈希要能被识别", LegacySamples.HASHES["系统能力演示.ly"]?.contains("305e1dbd3e4ae3091859793c6360d353a978ae2b07d3721fea334f63da0ee42f") == true)
        for ((name, set) in LegacySamples.HASHES) {
            assertTrue("$name 的旧哈希格式不对", set.isNotEmpty() && set.all { hex.matches(it) })
            assertTrue("$name 的旧哈希不能和当前官方版相同", set.none { it in current })
        }
    }

    @Test
    fun 旧裸属性根块必须报错() {
        val e = err("#lnye{\n宽=300px;\n高=600px;\n}")
        assertTrue(e.display, e.display.isNotBlank())
        val e2 = err("#lnye{\n”按钮\n文字=点我;\n“\n}")
        assertTrue(e2.display, e2.display.isNotBlank())
    }

    @Test
    fun 透明度写法全部兼容() {
        assertEquals(0.5f, parseOpacity("0.5")!!, 0.0001f)
        assertEquals(0.5f, parseOpacity("50")!!, 0.0001f)
        assertEquals(0.5f, parseOpacity("50%")!!, 0.0001f)
        assertEquals(0f, parseOpacity("0")!!, 0.0001f)
        assertEquals(1f, parseOpacity("100%")!!, 0.0001f)
        assertTrue(parseOpacity("不是数字") == null)
    }

    @Test
    fun 颜色名表够全() {
        assertEquals("#9E9E9E", namedColorHex("灰色"))
        assertEquals("#616161", namedColorHex("深灰"))
        assertNotNull(namedColorHex("藏青"))
        assertNotNull(namedColorHex("天蓝"))
        assertNotNull(namedColorHex("酒红"))
        assertNotNull(namedColorHex("卡其"))
        assertNotNull(namedColorHex("gold"))
        assertNotNull(namedColorHex("purple"))
        assertTrue("色名数量应不少于 150 个", com.lnye.ide.ui.NAMED_COLORS.size >= 150)
    }

    @Test fun exportHtmlUsesColorNamesAndOpacity() {
        val src = "#lnye{\n <页面 类=\"页\">\n  <块 标识=\"条\" 类=\"条\"></块>\n </页面>\n <样式>\n .页 { 背景色: 白; }\n .条 { 宽: 100px; 高: 3px; 背景色: 灰色; 透明度: 50; }\n </样式>\n}\n输出(1)"
        val (_, oc, rt) = runFull(src)
        assertTrue("期望运行成功：" + oc.display, oc.ok)
        val ui = rt.uiList.lastOrNull()
        assertNotNull(ui)
        val html = UiDsl.generateHtml(ui!!)
        assertTrue("导出 HTML 应把 灰色 转成 #9E9E9E：" + html.take(800), html.contains("#9E9E9E"))
        assertTrue("导出 HTML 应把 白 转成 #FFFFFF", html.contains("#FFFFFF"))
        assertTrue("导出 HTML 应把 透明度=50 转成 opacity:0.5", html.contains("opacity:0.5"))
    }

    @Test
    fun 选图替换已有图片行() {
        val code = "#lnye{\n  <页面>\n    <图片 标识=\"图1\" 源=\"old.png\"/>\n  </页面>\n}"
        val cursor = code.indexOf("old.png")
        val (next, pos) = com.lnye.ide.ui.ImageInsert.apply(code, cursor, "samples_img/demo_seal.png")
        assertTrue(next, next.contains("""源="samples_img/demo_seal.png""""))
        assertTrue(!next.contains("old.png"))
        assertTrue("光标位置应合法", pos in 0..next.length)
        assertTrue(next.substring(0, pos).endsWith(".png"))
    }

    @Test
    fun 选图在标签内补源属性() {
        val code = "#lnye{\n  <页面>\n    <图片 标识=\"图1\" 替代文字=\"示例\">\n  </页面>\n}"
        val cursor = code.indexOf("替代文字=\"示例\"")
        val (next, pos) = com.lnye.ide.ui.ImageInsert.apply(code, cursor, "a.png")
        assertTrue(next, next.contains("""替代文字="示例" 源="a.png""""))
        assertTrue("光标位置应合法", pos in 0..next.length)
    }

    @Test
    fun 选图在新行插入自闭合标签() {
        val code = "#lnye{\n  <页面>\n  </页面>\n}"
        val cursor = code.indexOf("</页面>")
        val (next, pos) = com.lnye.ide.ui.ImageInsert.apply(code, cursor, "b.webp")
        assertTrue(next, next.contains("""<图片 标识="图片1" 源="b.webp"/>"""))
        assertTrue("光标位置应合法", pos in 0..next.length)
        // 已有 标识 时不撞名
        val (next2, _) = com.lnye.ide.ui.ImageInsert.apply(next, next.length, "c.png")
        assertTrue(next2, next2.contains("""标识="图片2""""))
    }

    @Test
    fun 图片在盒子内的尺寸() {
        val f = ::imageTargetSize
        // 宽高都写 → 按写死的
        assertEquals(60f to 40f, f(60f, 40f, null, 200f, 200f, 100, 50))
        // 只写图片宽 → 按原图比例补高
        assertEquals(80f to 40f, f(80f, null, null, 200f, 200f, 100, 50))
        // 只写图片高 → 按原图比例补宽
        assertEquals(100f to 50f, f(null, 50f, null, 200f, 200f, 100, 50))
        // 都没写但有缩放 → 按盒子百分比
        assertEquals(100f to 50f, f(null, null, 0.5f, 200f, 100f, 100, 50))
        // 什么都没给 → 铺满
        assertEquals(null, f(null, null, null, 200f, 100f, 100, 50))
    }

    @Test
    fun 图片超高按比例缩回盒内() {
        // 100×200 的竖图，盒子 100×100 → 整体等比缩成 50×100，不能只压高一维
        assertEquals(50f to 100f, fitImageInBox(100f, 200f, 100f, 100f))
        // 没超出就不动
        assertEquals(40f to 40f, fitImageInBox(40f, 40f, 100f, 100f))
        // 超宽同理
        assertEquals(100f to 50f, fitImageInBox(300f, 150f, 100f, 100f))
    }

    @Test
    fun 联想词前缀匹配() {
        val code = "定义 总分 = 0\n输"
        val c = EditorAssist.suggestions(code, code.length)
        assertTrue("输 应联想出 输出：" + c, c.contains("输出"))
        // 代码里出现过的标识符也能联想
        val c2 = EditorAssist.suggestions("定义 总分 = 0\n总", "定义 总分 = 0\n总".length)
        assertTrue("总 应联想出 总分", c2.contains("总分"))
    }

    @Test
    fun 联想词模块点号后只出成员() {
        val code = "数学."
        val c = EditorAssist.suggestions(code, code.length)
        assertTrue(c.contains("平方根"))
        assertTrue(c.isNotEmpty() && c.size <= com.lnye.ide.ui.AutoComplete.MODULES["数学"]!!.size)
        // 再打一个字就过滤
        val c2 = EditorAssist.suggestions("数学.平", 5)
        assertTrue(c2.contains("平方根"))
        assertTrue(!c2.contains("圆周率"))
    }

    @Test
    fun 点选联想词替换前缀() {
        val code = "输"
        val (next, pos) = EditorAssist.applySuggestion(code, code.length, "输出")
        assertEquals("输出", next)
        assertEquals(2, pos)
    }

    @Test
    fun 标签片段展开与自闭合() {
        // 行首裸词选「块」→ 展开 <块></块>，光标在中间
        val code1 = "#lnye{\n  "
        val (next1, pos1) = EditorAssist.applySuggestion(code1, code1.length, "块")
        assertEquals("#lnye{\n  <块></块>", next1)
        assertEquals(code1.length + "<块>".length, pos1)
        // 已敲过 `<块` → 不出现双尖括号
        val code2 = "#lnye{\n<块"
        val (next2, pos2) = EditorAssist.applySuggestion(code2, code2.length, "块")
        assertEquals("#lnye{\n<块></块>", next2)
        assertEquals("#lnye{\n<块>".length, pos2)
        // 自闭合标签：敲 `>` 不补结束标签
        val old = "#lnye{\n<图片"
        val v = TextFieldValue("#lnye{\n<图片>", TextRange(old.length + 1))
        val r = EditorAssist.autoPair(old, TextRange(old.length), v)
        assertEquals("#lnye{\n<图片 />", r.text)
        assertEquals(old.length, r.selection.start)
    }

    @Test
    fun 斜杠补最近未闭合标签() {
        val old = "#lnye{\n<块 标识=\"a\">\n<"
        val v = TextFieldValue(old + "/", TextRange(old.length + 1))
        val r = EditorAssist.autoPair(old, TextRange(old.length), v)
        assertEquals("#lnye{\n<块 标识=\"a\">\n</块>", r.text)
        assertEquals(old.length + "/块>".length, r.selection.start)
    }

    @Test
    fun 属性与样式属性补全() {
        // 标签内选「标识」→ 标识=""，光标停引号中间
        val code1 = "#lnye{\n<块 "
        val (next1, pos1) = EditorAssist.applySuggestion(code1, code1.length, "标识")
        assertEquals("#lnye{\n<块 标识=\"\"", next1)
        assertEquals(code1.length + 标识Len("标识"), pos1)
        // 样式块内选「宽」→ 宽: ，光标在冒号后
        val code2 = "#lnye{\n<样式>\n  .x {\n 宽"
        val (next2, pos2) = EditorAssist.applySuggestion(code2, code2.length, "宽")
        assertEquals("#lnye{\n<样式>\n  .x {\n 宽: ", next2)
        assertEquals(next2.length, pos2)
    }

    private fun 标识Len(w: String) = w.length + 2

    @Test
    fun 样式规则回车补闭合括号() {
        val old = "#lnye{\n<样式>\n  .x {"
        val entered = old + "\n"
        val ind = autoIndent(old, TextRange(old.length), TextFieldValue(entered, TextRange(old.length + 1)))
        val inner = "  " + "    "
        assertEquals("#lnye{\n<样式>\n  .x {\n" + inner + "\n  }", ind.text)
        assertEquals(old.length + ("\n" + inner).length, ind.selection.start)
    }

    @Test
    fun 括号引号自动配对() {
        val old = ""
        val v = TextFieldValue("（", TextRange(1))
        val r = EditorAssist.autoPair(old, TextRange(0), v)
        assertEquals("（）", r.text)
        assertEquals(1, r.selection.start)
        // 已有右括号就不重复插
        val r2 = EditorAssist.autoPair("）", TextRange(0), TextFieldValue("（）", TextRange(1)))
        assertEquals("已有的右括号不重复插", "）", r2.text)
        assertEquals(1, r2.selection.start)
        // 中文引号
        val r3 = EditorAssist.autoPair("", TextRange(0), TextFieldValue("“", TextRange(1)))
        assertEquals("“”", r3.text)
        // 重复敲右括号跳过
        val r4 = EditorAssist.autoPair("）", TextRange(0), TextFieldValue("））", TextRange(1)))
        assertEquals("）", r4.text)
        assertEquals(1, r4.selection.start)
    }

    @Test
    fun 字体别名归一() {
        assertEquals("serif", fontFamilyKey("宋体"))
        assertEquals("monospace", fontFamilyKey("等宽"))
        assertEquals("sans-serif", fontFamilyKey("黑体"))
        assertEquals(null, fontFamilyKey("默认"))
        // 不认识的字体名原样透传给系统
        assertEquals("harmonyos sans", fontFamilyKey("HarmonyOS Sans"))
    }

    /* ---------- 文件夹 / 子目录路径规则（v1.4.04） ---------- */

    @Test
    fun 相对路径拆分与拼接() {
        assertEquals("a/b", relParent("a/b/c.ly"))
        assertEquals("", relParent("c.ly"))
        assertEquals("c.ly", relName("a/b/c.ly"))
        assertEquals("c.ly", relName("c.ly"))
        assertEquals("a/b.ly", relJoin("a", "b.ly"))
        assertEquals("a/b/c.ly", relJoin("a/b", "c.ly"))
        assertEquals("b.ly", relJoin("", "b.ly"))
    }

    @Test
    fun 相对路径规范化并拦截越界() {
        assertEquals("", normalizeRel(""))
        assertEquals("", normalizeRel("  /  "))
        assertEquals("a/b", normalizeRel(" a/b "))
        assertEquals("a/b", normalizeRel("/a/b/"))
        assertEquals("a/b", normalizeRel("a\\b"))
        // 越出工作区 / 隐藏段 / 空段一律拒绝
        assertEquals(null, normalizeRel("a/../b"))
        assertEquals(null, normalizeRel("../etc"))
        assertEquals(null, normalizeRel("a//b"))
        assertEquals(null, normalizeRel(".samples.manifest"))
        assertEquals(null, normalizeRel("a/.hidden/b"))
        assertEquals(null, normalizeRel("a/.."))
    }

    @Test
    fun 文件夹名校验() {
        assertEquals("新文件夹", folderNameOf("  新文件夹  "))
        assertEquals("子目录 1", folderNameOf("子目录 1"))
        assertEquals(null, folderNameOf(""))
        assertEquals(null, folderNameOf("   "))
        assertEquals(null, folderNameOf("a/b"))
        assertEquals(null, folderNameOf("a\\b"))
        assertEquals(null, folderNameOf(".隐藏"))
        assertEquals(null, folderNameOf("a:b"))
        assertEquals(null, folderNameOf("x".repeat(81)))
        assertEquals(true, validEntryName("x".repeat(80)))
    }

    @Test
    fun 文件名自动补ly并校验() {
        assertEquals("新程序.ly", fileNameOf("新程序"))
        assertEquals("测试.ly", fileNameOf(" 测试.ly "))
        assertEquals("a.ly", fileNameOf("a"))
        assertEquals(null, fileNameOf(""))
        assertEquals(null, fileNameOf("   "))
        assertEquals(null, fileNameOf("文件夹/程序"))
        assertEquals(null, fileNameOf(".ly"))
    }

    @Test
    fun 移动目标路径计算() {
        assertEquals("c/b.ly", moveTarget("a/b.ly", "c"))
        assertEquals("b.ly", moveTarget("b.ly", ""))
        assertEquals("c/b.ly", moveTarget("b.ly", "c"))
        assertEquals(null, moveTarget("../b.ly", "c"))
        assertEquals(null, moveTarget("a/b.ly", ".."))
        assertEquals(null, moveTarget("", "c"))
    }

    /* ---------- v1.4.07：图片归属项目文件夹 / 高亮优化 / 联想与自动配对优化 ---------- */

    private fun colorAt(a: androidx.compose.ui.text.AnnotatedString, idx: Int) =
        a.spanStyles.lastOrNull { idx >= it.start && idx < it.end }?.item?.color

    @Test
    fun 图片引用归属项目文件夹() {
        assertTrue(isProgramFile("你好.ly"))
        assertTrue(isProgramFile("A.LY"))
        assertTrue(!isProgramFile("image_25600"))
        assertTrue(!isProgramFile("bg.png"))
        assertEquals("img.png", imageRefInProject("测试.ly", "img.png"))
        assertEquals("img.png", imageRefInProject("iOS/测试.ly", "iOS/img.png"))
        assertEquals("img.png", imageRefInProject("iOS/测试.ly", "img.png"))
        assertEquals("其他/img.png", imageRefInProject("iOS/测试.ly", "其他/img.png"))
        assertEquals("iOS/img.png", imageRefInProject("测试.ly", "iOS/img.png"))
    }

    @Test
    fun 注释高亮整行并斜体() {
        val src = "定义 a = 1 # 这是注释\n输出(a) // 行尾说明"
        val a = Highlighter.highlight(src, Jade)
        val c1 = src.indexOf("# 这是注释")
        val st1 = a.spanStyles.last { c1 >= it.start && c1 < it.end }
        assertEquals(Jade.comment, st1.item.color)
        assertEquals(FontStyle.Italic, st1.item.fontStyle)
        assertEquals(c1 + "# 这是注释".length, st1.end)
        val c2 = src.indexOf("// 行尾说明")
        val st2 = a.spanStyles.last { c2 >= it.start && c2 < it.end }
        assertEquals(Jade.comment, st2.item.color)
        assertEquals(FontStyle.Italic, st2.item.fontStyle)
        // 注释前的关键字仍是关键字色
        assertEquals(Jade.keyword, colorAt(a, 0))
    }

    @Test
    fun 未闭合字符串整行不误伤关键字() {
        val src = "输出(\"定义 abc)\n如果 真"
        val a = Highlighter.highlight(src, Jade)
        assertEquals(Jade.string, colorAt(a, src.indexOf("定义")))
        assertEquals(Jade.string, colorAt(a, src.indexOf("abc")))
        assertEquals(Jade.keyword, colorAt(a, src.indexOf("如果")))
    }

    @Test
    fun 界面块内分行高亮() {
        val src = """#lnye{
  <页面>
    <!-- 灵动岛 -->
    <块 标识="面板" 类="面板">
      08:08
      点击="盒"
    </块>
  </页面>
  <样式>
    .面板 { 宽: 300px; 显示: 隐藏; }
  </样式>
  {后端
    点击“面板”时调用=开关 # 行尾注释
  }
}"""
        val a = Highlighter.highlight(src, Jade)
        assertEquals(Jade.design, colorAt(a, src.indexOf("#lnye")))
        assertEquals(Jade.accent, colorAt(a, src.indexOf("页面")))
        assertEquals(Jade.design, colorAt(a, src.indexOf("标识")))
        assertEquals(Jade.string, colorAt(a, src.indexOf("\"面板\"")))
        assertEquals(Jade.accent, colorAt(a, src.indexOf("样式>")))
        assertEquals(Jade.design, colorAt(a, src.indexOf("宽: 300px")))
        assertEquals(Jade.string, colorAt(a, src.indexOf("300px")))
        assertEquals(Jade.keyword, colorAt(a, src.indexOf("后端")))
        assertEquals(Jade.string, colorAt(a, src.indexOf("“面板”")))
        assertEquals(Jade.keyword, colorAt(a, src.indexOf("开关")))
        val cm = src.indexOf("<!-- 灵动岛 -->")
        val st = a.spanStyles.last { cm >= it.start && cm < it.end }
        assertEquals(Jade.comment, st.item.color)
        assertEquals(FontStyle.Italic, st.item.fontStyle)
        // 未知标签标红
        val bad = "#lnye{\n <页面>\n <锁屏 宽=\"1px\"></锁屏>\n </页面>\n}"
        assertEquals(Jade.error, colorAt(Highlighter.highlight(bad, Jade), bad.indexOf("锁屏")))
    }

    @Test
    fun 模块名函数名与调用高亮() {
        val src = "定义 求和(a, b) = a + b\n函数 平方 = a * a\n结束\nx = 数学.平方根(4)\n输出(x)"
        val a = Highlighter.highlight(src, Jade)
        assertEquals(Jade.design, colorAt(a, src.indexOf("数学")))
        val callIdx = src.indexOf("平方根")
        val call = a.spanStyles.last { callIdx >= it.start && callIdx < it.end }
        assertEquals(Jade.accent, call.item.color)
        val fnIdx = src.indexOf("平方 =")
        val fn = a.spanStyles.last { fnIdx >= it.start && fnIdx < it.end }
        assertEquals(Jade.accent, fn.item.color)
        assertEquals(FontWeight.Bold, fn.item.fontWeight)
        assertEquals(Jade.number, colorAt(a, src.indexOf("4)")))
        assertEquals(Jade.keyword, colorAt(a, src.indexOf("函数")))
    }

    @Test
    fun 界面块内联想属性与取值() {
        val base = "#lnye{\n <页面>\n  <块 标"
        val c1 = EditorAssist.suggestDetailed(base, base.length)
        assertTrue("标签内应联想属性 标识：" + c1, c1.any { it.text == "标识" && it.kind == EditorAssist.Kind.PROP })
        // 标签内只联想结构属性：外观属性不再出现
        val c2 = EditorAssist.suggestDetailed("#lnye{\n <页面>\n  <块 标识=\"a\" 字", "#lnye{\n <页面>\n  <块 标识=\"a\" 字".length)
        assertTrue("标签内不该联想 字号：" + c2, c2.none { it.text == "字号" })
        // <样式> 里联想外观属性与取值
        val styleHead = "#lnye{\n <页面>\n  <块 标识=\"a\" 类=\"面板\"></块>\n </页面>\n <样式>\n .面板 {\n  字"
        assertTrue("样式块应联想 字号：" + EditorAssist.suggestions(styleHead, styleHead.length), EditorAssist.suggestions(styleHead, styleHead.length).contains("字号"))
        val styleBase = styleHead.dropLast(1)
        val code3 = styleBase + "位置: 绝"
        assertTrue("位置: 绝 应联想 绝对：" + EditorAssist.suggestions(code3, code3.length), EditorAssist.suggestions(code3, code3.length).contains("绝对"))
        val code4 = styleBase + "字体: 宋"
        assertTrue(EditorAssist.suggestions(code4, code4.length).contains("宋体"))
        val code5 = styleBase + "背景色: 透"
        assertTrue(EditorAssist.suggestions(code5, code5.length).contains("透明"))
        // 选择器补全：代码里的类名
        val selHead = "#lnye{\n <页面>\n  <块 标识=\"a\" 类=\"面板\"></块>\n </页面>\n <样式>\n ."
        assertTrue(EditorAssist.suggestions(selHead, selHead.length).contains(".面板"))
        // 刚写完引号 → 提示下一个结构属性
        val code6 = "#lnye{\n <页面>\n  <块 标识=\"a\" 类=\"x\" "
        assertTrue(EditorAssist.suggestions(code6, code6.length).contains("源"))
        // 标签名未写完 → 只出标签
        val code7 = "#lnye{\n <页"
        val c7 = EditorAssist.suggestDetailed(code7, code7.length)
        assertTrue(c7.any { it.text == "页面" } && c7.none { it.text == "宽" })
    }

    @Test
    fun 样式规则体内只推样式属性顶层只推选择器() {
        // 规则体内部（depth>0）：出样式属性，禁止再推 .类名/#标识 选择器
        val body = "#lnye{\n <页面>\n  <块 标识=\"a\" 类=\"面板\"></块>\n </页面>\n <样式>\n .面板 {\n  字"
        val cb = EditorAssist.suggestDetailed(body, body.length)
        assertTrue("规则体内应联想 字号：" + cb, cb.any { it.text == "字号" })
        assertTrue("规则体内不该推选择器 .面板：" + cb.map { it.text }, cb.none { it.text.startsWith(".") || it.text.startsWith("#") })
        // 样式顶层（不在 {} 内）：只推选择器，不推样式属性
        val top = "#lnye{\n <页面>\n  <块 标识=\"a\" 类=\"面板\"></块>\n </页面>\n <样式>\n ."
        val ct = EditorAssist.suggestDetailed(top, top.length)
        assertTrue("顶层应联想选择器 .面板：" + ct, ct.any { it.text == ".面板" })
        assertTrue("顶层不该推样式属性 宽：" + ct.map { it.text }, ct.none { it.text == "宽" || it.text == "字号" })
    }

    @Test
    fun 标签属性之间自动补空格() {
        val code = "#lnye{\n <页面>\n  <块 标识=\"a\" "
        val (next, pos) = EditorAssist.applySuggestion(code, code.length, "类")
        assertTrue(next, next.contains("""标识="a" 类=""""))
        assertTrue("光标应在引号中间：" + pos, next.substring(0, pos).endsWith("""类=""""))
        assertTrue("光标后紧跟右引号", next.substring(pos).startsWith("\""))
    }

    @Test
    fun 事件绑定联想盒子名和函数名() {
        val code = "函数 开关灯()\n结束\n#lnye{\n <页面>\n  <块 标识=\"面板\">\n   <块 标识=\"盒子1\" 点击=\"盒"
        val c1 = EditorAssist.suggestions(code, code.length)
        assertTrue("点击=\" 应联想出盒子标识：" + c1, c1.contains("盒子1"))
        assertTrue("点击=\" 不该联想函数名", !c1.contains("开关灯"))
    }

    @Test
    fun 注释行不联想且块外不出界面属性() {
        val c = "定义 总分 = 0\n# 输"
        assertTrue(EditorAssist.suggestions(c, c.length).isEmpty())
        assertTrue(EditorAssist.suggestions("// 输", 4).isEmpty())
        assertTrue(!EditorAssist.suggestions("颜", 1).contains("颜色"))
        // 联想带类别
        val l1 = EditorAssist.suggestDetailed("输", 1)
        assertTrue(l1.any { it.text == "输出" && it.kind == EditorAssist.Kind.BUILTIN })
        val c2 = "定义 总分 = 0\n总"
        val l2 = EditorAssist.suggestDetailed(c2, c2.length)
        assertTrue(l2.any { it.text == "总分" && it.kind == EditorAssist.Kind.VAR })
    }

    @Test
    fun 自动配对包裹选区且注释字符串内不补() {
        val wrap = EditorAssist.autoPair("abc", TextRange(0, 3), TextFieldValue("（", TextRange(1)))
        assertEquals("（abc）", wrap.text)
        assertEquals(1, wrap.selection.start)
        assertEquals(4, wrap.selection.end)
        // 注释里敲括号不补
        val c = EditorAssist.autoPair("# 测试", TextRange(4), TextFieldValue("# 测试（", TextRange(5)))
        assertEquals("# 测试（", c.text)
        // 字符串里敲括号不补
        val s = EditorAssist.autoPair("输出(\"ab", TextRange(6), TextFieldValue("输出(\"ab（", TextRange(7)))
        assertEquals("输出(\"ab（", s.text)
        // 单引号配对
        val q = EditorAssist.autoPair("", TextRange(0), TextFieldValue("'", TextRange(1)))
        assertEquals("''", q.text)
        assertEquals(1, q.selection.start)
    }

    /* ---------- 中文 HTML 规范语法：#lnye{ <页面> … </页面> {后端 …} } ---------- */

    private val 新语法界面 = """#lnye{
  <页面>
    <块 标识="盒子1" 类="盒子1">
      <块 标识="盒子2" 类="盒子2"></块>
    </块>
  </页面>

  <样式>
    .盒子1 {
      宽: 300px;
      高: 600px;
      圆角: 15px;
      位置: 相对;
    }
    .盒子2 {
      宽: 50px;
      高: 50px;
      圆角: 10px;
      位置: 绝对;
    }
  </样式>
}"""

    @Test
    fun 新语法AST保留层级属性和行号() {
        val tokens = Lexer.lex(新语法界面)
        assertEquals(2, tokens.size) // 一个界面块 + EOF
        val desc = UiDsl.parse(tokens[0].value, 1)
        assertEquals("html", desc.syntax)
        assertEquals(1, desc.roots.size)
        val page = desc.roots[0]
        assertEquals("页面", page.name)
        assertEquals("html", page.tagType)
        val b1 = page.children[0]
        assertEquals("盒子1", b1.name)
        assertEquals(3, b1.line)
        assertEquals(listOf("300px", "600px", "15px", "相对"), b1.attrs.filter { it.key != "类" }.map { it.value })
        assertEquals(1, b1.children.size)
        val b2 = b1.children[0]
        assertEquals("盒子2", b2.name)
        assertEquals(4, b2.line)
        assertEquals(listOf("50px", "50px", "10px", "绝对"), b2.attrs.filter { it.key != "类" }.map { it.value })
        assertEquals(0, b2.children.size)
    }

    @Test
    fun 新语法标签内文字与注释() {
        val src = "#lnye{\n <页面>\n  <!-- 顶部 -->\n  <标题1 标识=\"标题\" 类=\"标题\">08:08</标题1>\n </页面>\n <样式>\n .标题 { 字号: 100px; }\n </样式>\n}"
        val desc = UiDsl.parse(src, 1)
        val page = desc.roots[0]
        assertEquals(1, page.children.size)
        val t = page.children[0]
        assertEquals("标题", t.name)
        assertEquals("h1", t.tagType)
        assertEquals("08:08", t.text)
        assertEquals(listOf("顶部"), page.notes)   // 注释属于外层标签
    }

    @Test
    fun 新语法事件写在标签属性上() {
        val src = "#lnye{\n <页面>\n  <块 标识=\"锁屏\" 类=\"锁屏\" 上滑=\"解锁\"></块>\n </页面>\n <样式>\n .锁屏 { 宽: 100px; 高: 200px; }\n </样式>\n}"
        val desc = UiDsl.parse(src, 1)
        assertEquals(1, desc.events.size)
        val ev = desc.events[0]
        assertEquals("上滑", ev.event)
        assertEquals("锁屏", ev.element)
        assertEquals("解锁", ev.callExpression)
        assertTrue(ev.line >= 3)
    }

    @Test
    fun 新语法界面可独立运行且不截断后续代码() {
        assertEquals("1 0\n300px 50px 绝对\n后 0", out(新语法界面 + """
定义 b1 = 界面.查找(界面.当前(), "盒子1")
定义 b2 = 界面.查找(界面.当前(), "盒子2")
输出(界面.数量(), 长度(界面.事件列表()))
输出(b1.属性.宽, b2.属性.宽, b2.属性.位置)
输出("后", 长度(b2.子))
""".trimStart()))
    }

    @Test
    fun 新语法事件真实触发函数() {
        val src = "#lnye{\n <页面>\n  <块 标识=\"盒子1\" 点击=\"点盒子\"></块>\n </页面>\n}\n函数 点盒子(元素, 事件名)\n  输出(\"触发:\" + 元素 + \"/\" + 事件名)\n结束\n界面.触发(\"盒子1\", \"点击\")\n"
        assertEquals("触发:盒子1/点击", out(src))
    }

    @Test
    fun 新语法事件引用不存在的标识报错() {
        val e = err("#lnye{\n <页面>\n  <块 标识=\"a\" 点击=\"不存在\"></块>\n </页面>\n}")
        assertTrue(e.display, e.display.contains("不存在"))
    }

    @Test
    fun 新语法花括号后端事件行() {
        val src = "#lnye{\n <页面>\n  <块 标识=\"a\"></块>\n </页面>\n {后端\n  点击“a”时调用=被点\n }\n}\n函数 被点(元素)\n  输出(\"ok:\" + 元素)\n结束\n界面.触发(\"a\", \"点击\")"
        assertEquals("ok:a", out(src))
    }

    @Test
    fun 新语法标签不闭合与属性错误都带行列号() {
        val mismatch = err("#lnye{\n <页面>\n <块 标识=\"a\">\n </页面>\n}")
        assertTrue(mismatch.display, mismatch.display.contains("第 4 行") && mismatch.display.contains("对不上"))
        val unclosed = err("#lnye{\n <页面>\n <块 标识=\"a\">\n}")
        assertTrue(unclosed.display, unclosed.display.contains("没有闭合"))
        val noQuote = err("#lnye{\n <页面>\n <块 标识=a></块>\n </页面>\n}")
        assertTrue(noQuote.display, noQuote.display.contains("引号") && noQuote.display.contains("列"))
        val dupId = err("#lnye{\n <页面>\n <块 标识=\"a\"></块>\n <块 标识=\"a\"></块>\n </页面>\n}")
        assertTrue(dupId.display, dupId.display.contains("重复"))
    }

    @Test
    fun 新语法长界面解析后续代码不被截断() {
        val long = "#lnye{\n <页面>\n <块 标识=\"a\">\n" + "\n".repeat(80) + "</块>\n </页面>\n}\n输出(\"完整\")"
        assertEquals("完整", out(long))
    }

    @Test
    fun 旧语法一律报错并给迁移建议() {
        // 旧圆括号块
        val a = err("#lnye （\n “盒子\n 宽=300px;\n ”\n)")
        assertTrue(a.display, a.display.contains("旧语法") && a.display.contains("建议"))
        // 旧引号块套在新标签里
        val b = err("#lnye{\n <页面>\n “盒子\n 宽=300px;\n ”\n </页面>\n}")
        assertTrue(b.display, b.display.contains("旧语法") || b.display.contains("引号"))
        // 标签内写分号属性
        val c = err("#lnye{\n <页面>\n <块 标识=\"a\">\n 宽=300px;\n </块>\n </页面>\n}")
        assertTrue(c.display, c.display.contains("旧语法") || c.display.contains("引号"))
        // 颜色=
        val d = err("#lnye{\n <页面>\n <块 标识=\"a\" 颜色=\"白\"></块>\n </页面>\n}")
        assertTrue(d.display, d.display.contains("文字色"))
        // 未知标签
        val e = err("#lnye{\n <页面>\n <锁屏 宽=\"1px\"></锁屏>\n </页面>\n}")
        assertTrue(e.display, e.display.contains("未知标签"))
        // 未知属性
        val f = err("#lnye{\n <页面>\n <块 标识=\"a\" 图片=\"x\"></块>\n </页面>\n}")
        assertTrue(f.display, f.display.contains("未知属性"))
        // 自闭合标签收了尾
        val g = err("#lnye{\n <页面>\n <图片 标识=\"a\" 源=\"x\">\n </图片>\n </页面>\n}")
        assertTrue(g.display, g.display.contains("自闭合"))
        // 裸属性行（没有 #lnye）
        val h = err("#lnye{\n <页面>\n 宽=300px;\n </页面>\n}")
        assertTrue(h.display, h.display.isNotBlank())
    }

    @Test
    fun 新语法外观属性必须写进样式块() {
        val e = err("#lnye{\n <页面>\n <块 标识=\"a\" 宽=\"300px\"></块>\n </页面>\n}")
        assertTrue(e.display, e.display.contains("外观属性") && e.display.contains("<样式>"))
        assertTrue("要带行列号", e.display.contains("行") && e.display.contains("列"))
        // 样式块里的选择器/声明也严格校验
        val badKey = err("#lnye{\n <页面></页面>\n <样式>\n .a { 颜色: 白; }\n </样式>\n}")
        assertTrue(badKey.display, badKey.display.contains("颜色") && badKey.display.contains("文字色"))
        val badSel = err("#lnye{\n <页面></页面>\n <样式>\n .a { 宽 300px; }\n </样式>\n}")
        assertTrue(badSel.display, badSel.display.contains("缺少 :"))
        // 样式里不能写结构属性
        val structInStyle = err("#lnye{\n <页面></页面>\n <样式>\n .a { 标识: x; }\n </样式>\n}")
        assertTrue(structInStyle.display, structInStyle.display.contains("结构"))
        // <样式> 不能塞进 <页面>
        val nested = err("#lnye{\n <页面>\n <样式>\n .a { 宽: 1px; }\n </样式>\n </页面>\n}")
        assertTrue(nested.display, nested.display.contains("<样式>"))
    }

    @Test
    fun 图片宽高与填充可写进样式并导出() {
        val src = """#lnye{
 <页面>
  <块 标识="手电筒" 类="手电筒">
   <图片 标识="图片9" 类="图标" 源="a.png"/>
  </块>
 </页面>
 <样式>
  .手电筒 { 宽: 40px; 高: 40px; 背景色: 白; }
  .图标 { 图片宽: 20px; 图片高: 20px; 图片填充: 完整; }
 </样式>
}"""
        val desc = UiDsl.parse(src, 1)
        fun 找(b: com.lnye.ide.lang.UiBlock, name: String): com.lnye.ide.lang.UiBlock? {
            if (b.name == name) return b
            for (c in b.children) 找(c, name)?.let { return it }
            return null
        }
        val icon = desc.roots.mapNotNull { 找(it, "图片9") }.firstOrNull()
        assertNotNull("应能解析 图片9", icon)
        assertEquals("20px", icon!!.attrs.firstOrNull { it.key == "图片宽" }?.value)
        assertEquals("20px", icon.attrs.firstOrNull { it.key == "图片高" }?.value)
        assertEquals("完整", icon.attrs.firstOrNull { it.key == "图片填充" }?.value)
        // 导出 HTML：内层 img 按图片宽/高/填充渲染
        val (_, oc, rt) = runFull(src + "\n输出(1)")
        assertTrue("期望运行成功：" + oc.display, oc.ok)
        val html = UiDsl.generateHtml(rt.uiList.lastOrNull()!!)
        assertTrue("应导出 width:20px：" + html.take(900), html.contains("width:20px") && html.contains("height:20px"))
        assertTrue("图片填充 完整 → object-fit:contain", html.contains("object-fit:contain"))
        assertTrue("应真的画出一个 <img>", html.contains("<img"))
        // 图片缩放 50 → 盒子一半
        assertEquals("50%", UiDsl.scaleToPercent("50"))
        assertEquals("50%", UiDsl.scaleToPercent("0.5"))
    }

    @Test
    fun 字间距横向缩放与字重映射() {
        val src = """#lnye{
 <页面>
  <块 标识="锁屏" 类="锁屏">
   <标题2 标识="日期" 类="日期">12.20 周日</标题2>
   <标题1 标识="时间" 类="时间">08:08</标题1>
  </块>
 </页面>
 <样式>
  .日期 { 宽: 300px; 位置: 绝对; 左: 0px; 上: 40px; 对齐: 中; 字号: 12px; 文字色: 白; }
  .时间 { 宽: 300px; 位置: 绝对; 左: 0px; 上: 62px; 对齐: 中; 字号: 120px; 字重: 细; 文字色: 白; 横向缩放: 0.62; 字间距: -4px; 数字等宽: 是; }
 </样式>
}"""
        val desc = UiDsl.parse(src, 1)
        fun 找(b: com.lnye.ide.lang.UiBlock, name: String): com.lnye.ide.lang.UiBlock? {
            if (b.name == name) return b
            for (c in b.children) 找(c, name)?.let { return it }
            return null
        }
        fun v(name: String, k: String): String? {
            val hit = desc.roots.mapNotNull { 找(it, name) }.firstOrNull() ?: return null
            return hit.attrs.firstOrNull { it.key == k }?.value
        }
        assertEquals("0.62", v("时间", "横向缩放"))
        assertEquals("-4px", v("时间", "字间距"))
        assertEquals("120px", v("时间", "字号"))   // 横向缩放不改字号
        assertEquals("300px", v("日期", "宽"))     // 日期与时间同宽，同轴居中
        assertEquals("300px", v("时间", "宽"))
        // 导出 HTML 的 CSS 映射
        val (_, oc, rt) = runFull(src + "\n输出(1)")
        assertTrue("期望运行成功：" + oc.display, oc.ok)
        val html = UiDsl.generateHtml(rt.uiList.lastOrNull()!!)
        assertTrue("应导出 scaleX(0.62)：" + html.take(600), html.contains("transform:scaleX(0.62)"))
        assertTrue("应有 transform-origin:center top", html.contains("transform-origin:center top"))
        assertTrue("应导出 letter-spacing:-4px", html.contains("letter-spacing:-4px"))
        assertTrue("字重 细 应导出 300：" + html.take(600), html.contains("font-weight:300"))
        assertTrue("数字等宽 应导出 tabular-nums", html.contains("tabular-nums"))
        // 字重词表：细 / 100 / 200 / normal / bold
        assertEquals(listOf("300", "100", "200", "400", "700"),
            listOf("细", "100", "200", "normal", "bold").map { UiDsl.fontWeightCss(it) })
        // 安卓原生字重
        assertEquals(androidx.compose.ui.text.font.FontWeight.W300,
            com.lnye.ide.ui.parseFontWeight("细"))
    }

    @Test
    fun 图片高宽与裁剪样式可用() {
        val src = """#lnye{
 <页面>
  <块 标识="面板" 类="面板">
   <图片 标识="图" 类="壁纸" 源="a.jpg"/>
  </块>
 </页面>
 <样式>
  .面板 { 宽: 300px; 高: 600px; }
  .壁纸 { 图片宽: 300px; 图片高: 240px; 裁剪: 完整; }
 </样式>
}"""
        val desc = UiDsl.parse(src, 1)
        fun 找(b: com.lnye.ide.lang.UiBlock, name: String): com.lnye.ide.lang.UiBlock? {
            if (b.name == name) return b
            for (c in b.children) 找(c, name)?.let { return it }
            return null
        }
        val img = desc.roots.mapNotNull { 找(it, "图") }.firstOrNull()
        assertTrue("图片节点应存在", img != null)
        fun v(k: String) = img!!.attrs.firstOrNull { it.key == k }?.value
        assertEquals("300px", v("图片宽"))
        assertEquals("240px", v("图片高"))
        assertEquals("完整", v("裁剪"))
        // 导出 HTML：图片宽高 → width/height，裁剪 → object-fit
        val (_, oc, rt) = runFull(src + "\n输出(1)")
        assertTrue("期望运行成功：" + oc.display, oc.ok)
        val html = UiDsl.generateHtml(rt.uiList.lastOrNull()!!)
        assertTrue("应导出 width:300px：" + html.take(800), html.contains("width:300px"))
        assertTrue("应导出 height:240px", html.contains("height:240px"))
        assertTrue("裁剪 完整 应导出 object-fit:contain", html.contains("object-fit:contain"))
    }

    @Test
    fun 容器块上的图片尺寸会下发给里面的图片() {
        val src = """#lnye{
 <页面>
  <块 标识="手电筒" 类="手电筒">
   <图片 标识="图标" 源="flash.png"/>
  </块>
  <块 标识="相机" 类="相机">
   <图片 标识="图标2" 源="cam.png"/>
  </块>
 </页面>
 <样式>
  .手电筒 { 宽: 40px; 高: 40px; 图片宽: 22px; 图片高: 22px; 裁剪: 完整; }
  .相机 { 宽: 40px; 高: 40px; 图片宽: 20px; 图片高: 20px; 图片填充: 完整; }
 </样式>
}"""
        val desc = UiDsl.parse(src, 1)
        fun 找(b: com.lnye.ide.lang.UiBlock, name: String): com.lnye.ide.lang.UiBlock? {
            if (b.name == name) return b
            for (c in b.children) 找(c, name)?.let { return it }
            return null
        }
        val flash = desc.roots.mapNotNull { 找(it, "图标") }.firstOrNull()
        assertTrue("应能解析到 图标", flash != null)
        assertEquals("22px", flash!!.attrs.firstOrNull { it.key == "图片宽" }?.value)
        assertEquals("22px", flash.attrs.firstOrNull { it.key == "图片高" }?.value)
        assertEquals("完整", flash.attrs.firstOrNull { it.key == "裁剪" }?.value)
        // 容器自己的 宽/高 不能下发给图片，只下发图片类属性
        assertNull(flash.attrs.firstOrNull { it.key == "宽" })
        val cam = desc.roots.mapNotNull { 找(it, "图标2") }.firstOrNull()!!
        assertEquals("20px", cam.attrs.firstOrNull { it.key == "图片宽" }?.value)
        assertEquals("完整", cam.attrs.firstOrNull { it.key == "图片填充" }?.value)
        // 导出 HTML：内层 img 真的带上宽高与 object-fit
        val (_, oc, rt) = runFull(src + "\n输出(1)")
        assertTrue("期望运行成功：" + oc.display, oc.ok)
        val html = UiDsl.generateHtml(rt.uiList.lastOrNull()!!)
        assertTrue("图标 img 应有 width:22px：" + html.take(900), html.contains("width:22px"))
        assertTrue("图标 img 应有 object-fit:contain", html.contains("object-fit:contain"))
    }

    @Test
    fun 样式里能写图片宽高与裁剪() {
        val src = """#lnye{
 <页面>
  <块 标识="锁屏" 类="锁屏">
   <图片 标识="壁纸" 类="壁纸" 源="a.jpg"/>
  </块>
 </页面>
 <样式>
  .壁纸 { 宽: 300px; 高: 600px; 图片宽: 90%; 图片高: 80%; 裁剪: 完整; }
 </样式>
}"""
        val desc = UiDsl.parse(src, 1)
        fun 找(b: com.lnye.ide.lang.UiBlock, name: String): com.lnye.ide.lang.UiBlock? {
            if (b.name == name) return b
            for (c in b.children) 找(c, name)?.let { return it }
            return null
        }
        val img = desc.roots.mapNotNull { 找(it, "壁纸") }.firstOrNull()
        assertTrue("应能解析到标识=壁纸 的图片块", img != null)
        assertEquals("90%", img!!.attrs.firstOrNull { it.key == "图片宽" }?.value)
        assertEquals("80%", img.attrs.firstOrNull { it.key == "图片高" }?.value)
        assertEquals("完整", img.attrs.firstOrNull { it.key == "裁剪" }?.value)
        // 导出 HTML：图片宽高落到内层 <img>，裁剪=完整 → object-fit:contain
        val (_, oc, rt) = runFull(src + "\n输出(1)")
        assertTrue("期望运行成功：" + oc.display, oc.ok)
        val html = UiDsl.generateHtml(rt.uiList.lastOrNull()!!)
        assertTrue("应导出 width:90%：" + html.take(900), html.contains("width:90%"))
        assertTrue("应导出 height:80%", html.contains("height:80%"))
        assertTrue("裁剪=完整 应导出 object-fit:contain", html.contains("object-fit:contain"))
        assertEquals("contain", UiDsl.imageFitCss("完整"))
        assertEquals("fill", UiDsl.imageFitCss("拉伸"))
        assertEquals("cover", UiDsl.imageFitCss("裁剪"))
    }

    @Test
    fun 样式按标签标识类顺序叠加() {
        val src = """#lnye{
 <页面>
  <块 标识="卡片" 类="大卡">
   <块 标识="小点" 类="大卡"></块>
  </块>
 </页面>
 <样式>
  块 { 宽: 100px; 高: 50px; }
  .大卡 { 宽: 200px; }
  #卡片 { 高: 300px; 圆角: 12px; }
 </样式>
}"""
        val desc = UiDsl.parse(src, 1)
        val card = desc.roots[0].children[0]
        fun v(b: com.lnye.ide.lang.UiBlock, k: String) = b.attrs.firstOrNull { it.key == k }?.value
        assertEquals("200px", v(card, "宽"))     // .类 最后叠加，覆盖标签选择器
        assertEquals("300px", v(card, "高"))     // #标识 覆盖标签选择器
        assertEquals("12px", v(card, "圆角"))
        val dot = card.children[0]
        assertEquals("200px", v(dot, "宽"))
        assertEquals(null, v(dot, "圆角"))
        // 运行时也能读到样式值
        assertEquals("200px 300px", out(src + "\n定义 c = 界面.查找(界面.当前(), \"卡片\")\n输出(c.属性.宽, c.属性.高)"))
    }

    @Test
    fun 内置示例全部符合新语法() {
        val dir = File("src/main/assets/samples")
        var bad = ""
        for (f in dir.listFiles { x -> x.name.endsWith(".ly") }!!) {
            val src = f.readText()
            if (!src.contains("#lnye")) continue
            try {
                val tokens = Lexer.lex(src)
                val ui = tokens.filter { it.value.trimStart().startsWith("#lnye") }
                for (t in ui) UiDsl.parse(t.value, 1)
            } catch (ex: Throwable) {
                bad += "\n【${f.name}】" + (ex.message ?: ex.toString())
            }
        }
        assertEquals("内置示例必须能通过 v1.4.17 解析：$bad", "", bad)
    }

    @Test
    fun 新语法高亮标签属性与后端() {
        val src = "#lnye{\n <页面>\n  <块 标识=\"盒子1\" 类=\"盒子1\" 点击=\"盒子2\"></块>\n </页面>\n <样式>\n .盒子1 { 宽: 300px; }\n </样式>\n {后端\n   点击“盒子1”时调用=开关\n }\n}"
        val a = Highlighter.highlight(src, Jade)
        assertEquals(Jade.design, colorAt(a, src.indexOf("#lnye")))
        assertEquals(Jade.accent, colorAt(a, src.indexOf("页面")))
        assertEquals(Jade.accent, colorAt(a, src.indexOf("块 ")))
        assertEquals(Jade.design, colorAt(a, src.indexOf("标识")))
        assertEquals(Jade.string, colorAt(a, src.indexOf("\"盒子1\"")))
        assertEquals(Jade.string, colorAt(a, src.indexOf("300px")))
        assertEquals(Jade.sub, colorAt(a, src.indexOf("<页面")))
        assertEquals(Jade.keyword, colorAt(a, src.indexOf("后端")))
        assertEquals(Jade.keyword, colorAt(a, src.indexOf("开关")))
        assertEquals(Jade.string, colorAt(a, src.indexOf("“盒子1”")))
    }

    @Test
    fun 新语法联想标签属性取值与标识() {
        val code1 = "#lnye{\n <页面>\n  <块 标"
        assertTrue(EditorAssist.suggestDetailed(code1, code1.length).any { it.text == "标识" && it.kind == EditorAssist.Kind.PROP })
        val code2 = "#lnye{\n <页面>\n  <块 标识=\"a\" 位置=\"绝"
        assertTrue(EditorAssist.suggestions(code2, code2.length).contains("绝对"))
        val code3 = "#lnye{\n <页面>\n  <块 标识=\"盒子1\"></块>\n  <块 标识=\"盒子2\" 点击=\"盒"
        assertTrue(EditorAssist.suggestions(code3, code3.length).contains("盒子1"))
        val code4 = "#lnye{\n <页"
        assertTrue(EditorAssist.suggestions(code4, code4.length).contains("页面"))
    }

    @Test
    fun swipeEvents() {
        val src = """#lnye{
 <页面>
  <块 标识="锁屏" 类="锁屏" 上滑="解锁"></块>
  <块 标识="桌面" 类="桌面" 滑动="划桌面"></块>
 </页面>
 <样式>
  .锁屏 { 宽: 100px; 高: 200px; }
  .桌面 { 宽: 100px; 高: 200px; 显示: 隐藏; }
 </样式>
}
函数 解锁(元素, 事件)
  界面.设置("锁屏", "显示", "隐藏")
  界面.设置("桌面", "显示", "显示")
  输出(元素 + ":" + 事件)
结束
函数 划桌面(元素, 事件)
  输出(元素 + ":" + 事件)
结束
"""
        val desc = UiDsl.parse(src.substringAfter("{").substringBeforeLast("}"), 1)
        assertEquals(listOf("上滑", "滑动"), desc.events.map { it.event })
        assertEquals("锁屏:上滑\n桌面:右滑", out(src + "\n界面.触发(\"锁屏\", \"上滑\")\n界面.触发(\"桌面\", \"右滑\")"))
    }

    @Test
    fun 尖括号自动补闭合标签与回车缩进() {
        val old = "#lnye{\n<盒子5"
        val typed = TextFieldValue("#lnye{\n<盒子5>", TextRange(old.length + 1))
        val r = EditorAssist.autoPair(old, TextRange(old.length), typed)
        assertEquals("#lnye{\n<盒子5></盒子5>", r.text)
        assertEquals(old.length + 1, r.selection.start)
        // 已有闭合标签不重复补
        val oldExisting = "#lnye{\n<盒子5</盒子5>"
        val atTag = oldExisting.indexOf("</")
        val typedExisting = TextFieldValue("#lnye{\n<盒子5></盒子5>", TextRange(atTag + 1))
        assertEquals("#lnye{\n<盒子5></盒子5>",
            EditorAssist.autoPair(oldExisting, TextRange(atTag), typedExisting).text)
        // 普通比较运算符不误补
        val cmp = EditorAssist.autoPair("如果 a ", TextRange(5), TextFieldValue("如果 a >", TextRange(6)))
        assertEquals("如果 a >", cmp.text)
        // 在 <盒子5>|</盒子5> 之间回车：中间缩进一级，闭标签留外层
        val full = "#lnye{\n    <盒子5></盒子5>\n}"
        val at = full.indexOf("</盒子5>")
        val entered = full.substring(0, at) + "\n" + full.substring(at)
        val ind = autoIndent(full, TextRange(at), TextFieldValue(entered, TextRange(at + 1)))
        assertEquals("#lnye{\n    <盒子5>\n        \n    </盒子5>\n}", ind.text)
        assertEquals(full.indexOf("    <盒子5>") + "    <盒子5>\n        ".length, ind.selection.start)
        // 单独敲 <盒子1> 后回车也能自动进一级
        val open = "#lnye{\n  <盒子1>"
        val openEntered = open + "\n"
        val ind2 = autoIndent(open, TextRange(open.length), TextFieldValue(openEntered, TextRange(open.length + 1)))
        assertEquals("#lnye{\n  <盒子1>\n      ", ind2.text)
    }

    @Test
    fun 退格连删成对括号() {
        val del = EditorAssist.pairBackspace("输出（）", TextRange(3), TextFieldValue("输出）", TextRange(2)))
        assertNotNull(del)
        assertEquals("输出", del!!.text)
        assertEquals(2, del.selection.start)
        // 不成对就返回 null，正常删一个字符
        assertEquals(null, EditorAssist.pairBackspace("a（b", TextRange(2), TextFieldValue("ab", TextRange(1))))
    }


}
