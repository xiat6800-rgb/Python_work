/**
 * Kotlin 入门示范程序（交互式教学版）
 *
 * 运行方式：直接运行本文件的 main 函数，然后按提示输入模块编号。
 *
 * 学习路线：
 *   步骤 1  变量、类型与字符串模板
 *   步骤 2  空安全与输入处理
 *   步骤 3  函数：默认参数、具名参数、Lambda
 *   步骤 4  条件判断：when 表达式
 *   步骤 5  循环与区间
 *   步骤 6  集合常用操作
 *   步骤 7  类与数据类
 *   步骤 8  扩展函数与作用域函数
 *   步骤 9  异常处理与泛型封装
 *   步骤 10 综合练习：成绩统计
 */

import kotlin.system.exitProcess

// ============================================================================
// 一、通用小工具：把重复的“读输入 + 校验”逻辑集中管理
// ============================================================================

private const val LINE = "========================================"

/** 打印统一格式的小节标题。 */
private fun section(title: String) {
    println("\n$LINE")
    println(title)
    println(LINE)
}

/**
 * 读取一行文本并去掉首尾空白。
 * readLine() 在输入流结束时会返回 null，这里直接退出程序，避免死循环。
 */
private fun readText(prompt: String): String {
    print(prompt)
    val line = readLine() ?: run {
        println("\n检测到输入结束，程序退出。")
        exitProcess(0)
    }
    return line.trim()
}

/** 读取整数：输入非法时循环提示，直到用户输入正确的数字。 */
private fun readInt(prompt: String, default: Int = 0): Int {
    while (true) {
        val text = readText(prompt)
        if (text.isEmpty()) return default
        val value = text.toIntOrNull()
        if (value != null) return value
        println("输入无效，请输入整数，例如 18。")
    }
}

/** 读取小数：与 readInt 同理，非法输入会重新提示。 */
private fun readDouble(prompt: String, default: Double = 0.0): Double {
    while (true) {
        val text = readText(prompt)
        if (text.isEmpty()) return default
        val value = text.toDoubleOrNull()
        if (value != null) return value
        println("输入无效，请输入数字，例如 92.5。")
    }
}

/** 读取菜单选项：限定在 0..max 之间，非法输入重新提示。 */
private fun readChoice(prompt: String, max: Int): Int {
    while (true) {
        val text = readText(prompt)
        val value = text.toIntOrNull()
        if (value != null && value in 0..max) return value
        println("请输入 0 ~ $max 之间的数字。")
    }
}

// ============================================================================
// 二、数据模型：枚举类 + 数据类
// ============================================================================

/**
 * 等级枚举。
 * 每个条目可以携带自己的属性（label 描述、threshold 分数下限）。
 */
enum class Level(val label: String, val threshold: Double) {
    EXCELLENT("优秀", 90.0),
    GOOD("良好", 80.0),
    PASS("及格", 60.0),
    FAIL("不及格", 0.0);

    companion object {
        /** 伴生对象里可以直接写工具函数，用 Level.of(score) 调用。 */
        fun of(score: Double): Level = when {
            score >= Level.EXCELLENT.threshold -> Level.EXCELLENT
            score >= Level.GOOD.threshold -> Level.GOOD
            score >= Level.PASS.threshold -> Level.PASS
            else -> Level.FAIL
        }
    }
}

/**
 * 学生数据类。
 * data class 会自动生成 equals()、hashCode()、toString() 和 copy()。
 * 这里的 level / passed 是「计算属性」：每次访问时重新计算，不占用存储空间。
 */
data class Student(val name: String, val score: Double) {
    val level: Level get() = Level.of(score)
    val passed: Boolean get() = score >= Level.PASS.threshold
}

// ============================================================================
// 三、泛型封装：把「可能出错的解析」统一成「成功 / 失败」两种结果
// ============================================================================

/**
 * 密封接口：实现它的类只能在同一个文件里定义，
 * 因此 when 表达式可以穷尽所有分支，不需要写 else。
 */
sealed interface ParseResult<out T> {
    data class Success<T>(val value: T) : ParseResult<T>
    data class Failure(val message: String) : ParseResult<Nothing>
}

/**
 * 安全的解析函数：不会抛出异常，而是返回成功或失败的结果。
 * T 是泛型参数，因此整数、小数都可以复用这段逻辑。
 */
private fun <T> safeParse(raw: String, parser: (String) -> T?): ParseResult<T> {
    return try {
        val value = parser(raw)
        if (value == null) {
            ParseResult.Failure("内容为空或格式不正确：$raw")
        } else {
            ParseResult.Success(value)
        }
    } catch (e: NumberFormatException) {
        ParseResult.Failure("数字格式错误：$raw")
    } catch (e: Exception) {
        ParseResult.Failure("解析失败：${e.message}")
    }
}

// ============================================================================
// 四、扩展函数：给已有类型「加方法」，不用修改原类
// ============================================================================

/** 扩展函数：任何 Student 都能直接调用 describe()。 */
private fun Student.describe(): String = "$name（${"%.1f".format(score)} 分，${level.label}）"

/** 扩展属性：任何 Student 都能直接访问 isExcellent。 */
private val Student.isExcellent: Boolean get() = level == Level.EXCELLENT

// ============================================================================
// 五、各个教学步骤
// ============================================================================

/** 步骤 1：变量、类型与字符串模板。 */
private fun stepVariables() {
    section("步骤 1：变量、类型与字符串模板")

    val courseName = "Kotlin 基础"   // val 不可重新赋值
    var completedLessons = 0         // var 可以重新赋值
    completedLessons += 1

    val score = 95.5                 // Double
    val isPassed = true              // Boolean
    val studentName = "小明"          // String

    println("课程：$courseName")
    println("已完成课时：$completedLessons")
    println("成绩：$score，是否及格：$isPassed")

    // 字符串模板的三种写法
    println("表达式：1 + 2 = ${1 + 2}")
    println("变量：$studentName 的成绩是 $score")
    println("转义：\"Kotlin\" 真棒")
}

/** 步骤 2：空安全与输入处理。 */
private fun stepNullSafety() {
    section("步骤 2：空安全与输入处理")

    // readLine() 的返回类型是 String?，可能是 null。
    val raw: String? = readText("请输入您的姓名（直接回车使用默认值）：")

    // ?. 安全调用 + ?: 默认值 + takeIf 过滤条件
    val name = raw?.trim()?.takeIf { it.isNotEmpty() } ?: "匿名同学"
    println("得到的姓名：$name")

    // ?.let：不为 null 时才执行代码块，it 就是当前对象
    val length = raw?.trim()?.let { it.length } ?: 0
    println("姓名长度：$length")

    // ?: 左边为 null 时使用右边的默认值
    val ageText = readText("请输入您的年龄（非法输入将按 0 处理）：")
    val age = ageText.toIntOrNull() ?: 0
    println("得到的年龄：$age")

    println("提示：真实项目中请避免使用 !! 强制解包，它可能直接导致崩溃。")
}

/** 步骤 3：函数：默认参数、具名参数与 Lambda。 */
private fun stepFunctions() {
    section("步骤 3：函数：默认参数、具名参数与 Lambda")

    // 单表达式函数：用 = 直接返回结果
    fun add(a: Int, b: Int): Int = a + b

    // 默认参数 + 具名参数（调用时按名字传参，可跳过中间的参数）
    fun greet(
        name: String,
        greeting: String = "你好",
        punctuation: String = "!"
    ): String = "$greeting，$name$punctuation"

    println("add(2, 3) = ${add(2, 3)}")
    println(greet("小明"))
    println(greet(name = "小红", greeting = "早上好"))

    // 高阶函数：把函数本身作为参数传递
    fun repeat(times: Int, block: (Int) -> Unit) {
        for (i in 1..times) block(i)
    }
    repeat(3) { index -> println("第 $index 次") }
}

/** 步骤 4：条件判断：when 表达式。 */
private fun stepWhen() {
    section("步骤 4：条件判断：when 表达式")

    val score = readInt("请输入一个分数（0-100）：", 80)
    val levelText = when {
        score >= 90 -> "优秀"
        score >= 80 -> "良好"
        score >= 60 -> "及格"
        else -> "不及格"
    }
    println("等级：$levelText")

    // 带参数的 when，类似于其他语言中的 switch
    val day = when (readInt("请输入星期几（1-7，1 表示周一）：", 1)) {
        6, 7 -> "周末"
        in 1..5 -> "工作日"
        else -> "未知"
    }
    println("这一天是：$day")
}

/** 步骤 5：循环与区间。 */
private fun stepLoop() {
    section("步骤 5：循环与区间")

    print("1 到 5：")
    for (i in 1..5) print("$i ")
    println()

    print("5 倒数到 1、每次减 2：")
    for (i in 5 downTo 1 step 2) print("$i ")
    println()

    // forEachIndexed 同时拿到下标和元素
    listOf("苹果", "香蕉", "橙子").forEachIndexed { index, fruit ->
        println("$index. $fruit")
    }

    var count = 0
    while (count < 3) {
        count++
    }
    println("while 结束后 count = $count")

    do {
        count--
    } while (count > 0)
    println("do-while 结束后 count = $count")
}

/** 步骤 6：集合常用操作。 */
private fun stepCollections() {
    section("步骤 6：集合常用操作")

    val scores = listOf(92.0, 78.5, 66.0, 85.0, 54.0, 91.0)
    println("原始数据：$scores")
    println("过滤出及格：${scores.filter { it >= 60.0 }}")
    println("每个人加 5 分：${scores.map { it + 5.0 }}")
    println("降序排列：${scores.sortedDescending()}")
    println("总分：${scores.sum()}，平均分：${"%.1f".format(scores.average())}")
    println("最高分：${scores.maxOrNull()}，最低分：${scores.minOrNull()}")

    // groupBy 按条件分组，结果是 Map
    val grouped = scores.groupBy {
        if (it >= 90.0) "优秀" else if (it >= 60.0) "及格" else "待提升"
    }
    grouped.forEach { (group, items) -> println("$group：$items") }

    // 可变集合：可以添加和删除
    val mutableScores = mutableListOf(1.0, 2.0)
    mutableScores.add(3.0)
    mutableScores.removeAt(0)
    println("可变集合：$mutableScores")
}

/** 步骤 7：类与数据类。 */
private fun stepClasses() {
    section("步骤 7：类与数据类")

    val students = listOf(
        Student("小明", 92.0),
        Student("小红", 78.5),
        Student("小刚", 54.0)
    )

    students.forEach { println(it.describe()) }

    // data class 自动生成 copy()，可以复制并修改部分属性
    val renamed = students.first().copy(name = "小美")
    println("复制后：$renamed")
    println("原对象不受影响：${students.first()}")

    // 解构声明
    val (name, score) = students.first()
    println("解构得到：$name -> $score")

    // 两个数据类内容相同则判定相等
    println("内容相同即相等：${Student("小明", 92.0) == students.first()}")
}

/** 步骤 8：扩展函数与作用域函数。 */
private fun stepExtensions() {
    section("步骤 8：扩展函数与作用域函数")

    val student = Student("小明", 92.0)
    println("扩展函数：${student.describe()}")
    println("扩展属性：是否优秀 = ${student.isExcellent}")

    // let：对象是 it，适合做一次转换
    val nameLength = student.name.let { it.length }
    println("let：姓名长度 = $nameLength")

    // apply：对象是 this，适合链式构造
    val builder = StringBuilder().apply {
        append("Kotlin")
        append(" 入门")
    }
    println("apply：${builder.toString()}")

    // also：主要用于日志等「附加副作用」
    val logged = student.also { println("also：记录一条学生信息 -> $it") }
    println("also 返回原对象：${logged.name}")
}

/** 步骤 9：异常处理与泛型封装。 */
private fun stepErrorHandling() {
    section("步骤 9：异常处理与泛型封装")

    val input = readText("请输入一个数字：")
    when (val result = safeParse<Double>(input) { it.toDoubleOrNull() }) {
        is ParseResult.Success -> println("解析成功：${result.value}")
        is ParseResult.Failure -> println("解析失败：${result.message}")
    }

    // try / catch / finally
    try {
        val number = "abc".toInt()
        println(number)
    } catch (e: NumberFormatException) {
        println("捕获到异常：${e.message}")
    } finally {
        println("finally 一定会执行")
    }
}

/** 步骤 10：综合练习——成绩统计。 */
private fun stepFinalProject() {
    section("步骤 10：综合练习：成绩统计")

    val students = mutableListOf<Student>()
    repeat(3) { index ->
        println("--- 第 ${index + 1} 位同学 ---")
        val name = readText("姓名：").ifEmpty { "同学${index + 1}" }
        val score = readDouble("成绩（0-100）：", -1.0)
        students += Student(name, score)
    }

    println("\n===== 成绩单 =====")
    students.forEach { student ->
        val mark = if (student.passed) "及格" else "不及格"
        println(
            "${student.name.padEnd(8)}" +
                "${"%.1f".format(student.score)} 分" +
                "  ${student.level.label}  $mark"
        )
    }

    val average = students.map { it.score }.average()
    val passedCount = students.count { it.passed }
    val best = students.maxByOrNull { it.score }
    val worst = students.minByOrNull { it.score }

    println("\n平均分：${"%.1f".format(average)}")
    println("及格人数：$passedCount / ${students.size}")
    println("最高分：${best?.name}（${best?.score}）")
    println("最低分：${worst?.name}（${worst?.score}）")
    println("等级分布：${students.groupBy { it.level.label }}")
}

// ============================================================================
// 六、菜单与程序入口
// ============================================================================

/** 菜单项与步骤函数一一对应，编号从 1 开始。 */
private val MENU = listOf(
    "变量、类型与字符串模板",
    "空安全与输入处理",
    "函数：默认参数、具名参数、Lambda",
    "条件判断：when 表达式",
    "循环与区间",
    "集合常用操作",
    "类与数据类",
    "扩展函数与作用域函数",
    "异常处理与泛型封装",
    "综合练习：成绩统计"
)

private fun printMenu() {
    println("\n$LINE")
    println("Kotlin 入门练习中心 —— 请选择学习模块")
    println(LINE)
    MENU.forEachIndexed { index, title ->
        println("  ${index + 1}. $title")
    }
    println("  0. 退出")
}

/** 退出前打印练习清单，方便课后动手修改。 */
private fun printHomework() {
    section("课后练习清单")
    println("1. 修改 Level 枚举，增加一个「待努力」等级并调整分数区间。")
    println("2. 在步骤 1 中新增一个 var 变量，尝试给它重新赋值。")
    println("3. 把步骤 10 改成输入 5 位同学，并输出排名（按分数降序）。")
    println("4. 给 safeParse 增加一个「解析失败时使用默认值」的参数。")
    println("5. 挑战：把成绩统计改成一个 Student 集合的扩展函数。")
}

/** 程序入口：运行 Main.kt 时从这里开始执行。 */
fun main() {
    println("欢迎来到 Kotlin 入门练习中心！")

    while (true) {
        printMenu()
        val choice = readChoice("请选择学习模块（输入 0 退出）：", MENU.size)

        if (choice == 0) {
            printHomework()
            println("再见，祝学习愉快！")
            break
        }

        when (choice) {
            1 -> stepVariables()
            2 -> stepNullSafety()
            3 -> stepFunctions()
            4 -> stepWhen()
            5 -> stepLoop()
            6 -> stepCollections()
            7 -> stepClasses()
            8 -> stepExtensions()
            9 -> stepErrorHandling()
            10 -> stepFinalProject()
        }
    }
}
