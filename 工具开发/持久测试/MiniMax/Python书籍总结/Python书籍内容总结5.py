# -*- coding: utf-8 -*-
"""Python书籍内容总结5 —— 《Python核心编程：从入门到实践》内容总结。

对应书籍
--------
书名：《Python核心编程：从入门到实践》
作者：[印] 米努·科利（Mini Nair），译者 蒋燚 / 王磊 / 赵越 / 谭志明 / 余Prem Kumar
结构：第1章 导论 ~ 第8章 Python程序流程控制（每章含「本章要点 / 本章结论 / 本章习题」）

运行方式
--------
    python Python书籍内容总结5.py

说明
----
这本教材以「讲解 → 结论 → 习题」三段式组织，理论基础扎实、推导完整，
适合想搞清楚「为什么」而不是「怎么做」的读者。
本程序按原书八章顺序，逐章给出知识地图与可运行示例。
"""

from __future__ import annotations

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from summary_common import (  # noqa: E402
    cover,
    part,
    section,
    points,
    kv,
    note,
    table,
    demo,
    takeaway,
    console,
)

BOOK = "Python核心编程：从入门到实践"
AUTHOR = "[印] 米努·科利"


# ============================================================== 第1章
def demo_导论() -> None:
    """第1章 导论：语言特性、内存管理、与 Java 的对比。"""
    print("== Python 的主要特性 ==")
    points_list = [
        "面向对象：一切皆对象，类与实例、多态、封装",
        "解释型：无需编译，边运行边解释，跨平台",
        "动态类型：变量无需声明类型，运行时决定",
        "自动内存管理：引用计数 + 垃圾回收，开发者一般无需手动释放",
        "语法简洁：缩进代替花括号，强制统一风格",
        "丰富的标准库与第三方生态",
    ]
    for p in points_list:
        print(f"  · {p}")

    print("\n== 内存管理：引用计数 + 垃圾回收 ==")
    import gc
    import sys

    class Node:
        pass

    n = Node()
    print(f"  创建后 sys.getrefcount(n) = {sys.getrefcount(n)}（含临时引用）")
    print(f"  垃圾回收阈值: {gc.get_threshold()}")

    print("\n== Python 与 Java 的对比 ==")
    rows = [
        ["编译方式", "解释型（编译成字节码）", "编译型（JVM 字节码）"],
        ["类型系统", "动态类型", "静态类型"],
        ["内存管理", "自动（引用计数+GC）", "自动（GC）"],
        ["语法结构", "缩进", "花括号"],
        ["性能", "较慢", "较快"],
        ["部署", "直接运行", "需 JVM"],
    ]
    for r in rows:
        print(f"  {r[0]:<12} | Python: {r[1]:<20} | Java: {r[2]}")

    print("\n== 安装与开发环境（第1.8节）==")
    print("  官方步骤：下载安装包 → 添加到 PATH → python --version 验证 → 选择 IDE")


# ============================================================== 第2章
def demo_基础() -> None:
    """第2章 Python基础：标识符、注释、缩进、常量、动态类型、数据类型。"""
    print("== 标识符 ==")
    valid = ["name", "_private", "book2", "Book2", "列表变量"]
    for v in valid:
        print(f"  {v!r} 合法")
    invalid = ["2name", "class", "my-name", "my name"]
    for v in invalid:
        print(f"  {v!r} 非法")

    print("\n== 注释 ==")
    # 单行注释
    print("  # 这是单行注释")
    print('''  """
  这是多行文档字符串（docstring），
  放在模块/类/函数开头，用于说明用途。
  """''')

    print("\n== 缩进 ==")
    print("  Python 用缩进表示代码块，官方推荐 4 个空格，混用 Tab 会报错")
    for i in range(2):
        print(f"  外层 {i}")
        for j in range(2):
            print(f"    内层 {j}")

    print("\n== 静态类型 vs 动态类型 ==")
    x = 10
    print(f"  x = {x} -> {type(x).__name__}")
    x = "现在是字符串"
    print(f"  x = {x!r} -> {type(x).__name__}  （同一名字可以绑定不同类型）")
    print(f"  type(x) is str -> {type(x) is str}")

    print("\n== 常量：靠命名约定 ==")
    PI = 3.1415926
    MAX_SIZE = 1024
    print(f"  PI={PI} MAX_SIZE={MAX_SIZE}  （Python 没有内置 const，全大写即约定）")

    print("\n== 数据类型 ==")
    values = [1, 3.14, "abc", True, None, [1, 2], (1, 2), {1: 2}, {1, 2}]
    for v in values:
        print(f"  {v!r:<12} -> {type(v).__name__}")

    print("\n== 语句与表达式 ==")
    print("  表达式求值产生一个值；语句执行一个动作。x = 1 是语句，x + 1 是表达式。")


# ============================================================== 第3章
def demo_数值与运算符() -> None:
    """第3章 数值、运算符和内置函数。"""
    print("== 数值类型 ==")
    print(f"  int: {type(10).__name__}  任意精度，不会溢出")
    print(f"  float: {type(3.14).__name__}  双精度，约 15~17 位有效数字")
    print(f"  complex: {type(1 + 2j).__name__}  实部 {1+2j.real} 虚部 {1+2j.imag}")
    print(f"  bool 是 int 的子类: {isinstance(True, int)}")
    print(f"  整数精度: {2 ** 100}")

    print("\n== 运算符 ==")
    a, b = 17, 5
    print(f"  {a} + {b} = {a + b}    {a} - {b} = {a - b}")
    print(f"  {a} * {b} = {a * b}    {a} / {b} = {a / b}   （真除，返回 float）")
    print(f"  {a} // {b} = {a // b}    {a} % {b} = {a % b}")
    print(f"  {a} ** {b} = {a ** b}    -17 // 5 = {-17 // 5}  （向下取整，不是截断）")
    print(f"  -17 % 5 = {-17 % 5}      （结果与被除数同号）")

    print("\n== 运算符优先级 ==")
    print("  ** > *, /, //, % > +, - > 位运算 > 比较 > not > and > or")
    print(f"  2 + 3 * 4 ** 2 - 6 / 3 = {2 + 3 * 4 ** 2 - 6 / 3}")

    print("\n== 布尔与短路求值 ==")
    print(f"  True and 0 = {True and 0}")
    print(f"  False or 'x' = {False or 'x'}")
    print(f"  not 0 = {not 0}")

    print("\n== 数学内置函数 ==")
    print(f"  abs(-5)={abs(-5)} round(3.14159, 2)={round(3.14159, 2)}")
    print(f"  min/max: {min([3,1,2])} {max([3,1,2])}")
    print(f"  sum([1,2,3])={sum([1,2,3])} pow(2,10)={pow(2,10)}")
    print(f"  divmod(17,5)={divmod(17,5)}  -> (商, 余数)")

    print("\n== math 模块 ==")
    import math
    print(f"  pi={math.pi:.6f} e={math.e:.6f} sqrt(16)={math.sqrt(16)}")
    print(f"  ceil(3.2)={math.ceil(3.2)} floor(3.8)={math.floor(3.8)}")
    print(f"  factorial(5)={math.factorial(5)}")
    print(f"  gcd(12, 18)={math.gcd(12, 18)}")
    print(f"  log(math.e)={math.log(math.e)}  log2(8)={math.log2(8)}")

    print("\n== 随机数 ==")
    import random
    random.seed(42)  # 固定种子，结果可复现
    print(f"  seed 后 random() = {random.random():.6f}")
    print(f"  randint(1, 6) = {random.randint(1, 6)}")
    print(f"  choice(['a','b','c']) = {random.choice(['a','b','c'])}")
    print(f"  sample(range(10), 3) = {random.sample(range(10), 3)}")
    shuffled = [3, 1, 2]
    random.shuffle(shuffled)
    print(f"  shuffle 后 = {shuffled}")

    print("\n== 浮点数的表示与相等性判断（第3.7节）==")
    print(f"  0.1 + 0.2 = {0.1 + 0.2}")
    print(f"  0.1 + 0.2 == 0.3 -> {0.1 + 0.2 == 0.3}  （二进制表示误差）")
    print(f"  math.isclose(0.1+0.2, 0.3) -> {math.isclose(0.1 + 0.2, 0.3)}  （推荐）")
    print(f"  abs(0.1+0.2-0.3) < 1e-9 -> {abs(0.1 + 0.2 - 0.3) < 1e-9}")
    print(f"  格式化为 10 位: {0.1 + 0.2:.10f} vs {0.3:.10f}")
    print(f"  整除避免误差: 10/10 == 1.0 -> {10 / 10 == 1.0}")

    print("\n== 日期和时间模块（第3.9节）==")
    import datetime
    import time

    now = datetime.datetime.now()
    print(f"  datetime.now() = {now:%Y-%m-%d %H:%M:%S}")
    print(f"  date.today() = {datetime.date.today()}")
    print(f"  timedelta(days=3) = {datetime.timedelta(days=3)}")
    print(f"  strftime('%Y年%m月%d日') = {now:%Y年%m月%d日}")
    print(f"  time.time() 时间戳 = {time.time():.0f}")
    print(f"  time.strftime('%H:%M:%S') = {time.strftime('%H:%M:%S')}")
    print("  建议：优先用 datetime（条67 同理）")


# ============================================================== 第4章
def demo_字符串() -> None:
    """第4章 字符串：转义、索引、常用操作、正则表达式。"""
    print("== 转义字符 ==")
    print(r'  \n 换行  \t 制表符  \\ 反斜杠  \' 单引号  \" 双引号')
    print(f"  'a\tb' -> {repr('a\tb')}")

    print("\n== 索引与长度 ==")
    s = "Python核心编程"
    print(f"  s = {s!r}  len = {len(s)}")
    print(f"  s[0] = {s[0]!r}   s[-1] = {s[-1]!r}")
    print(f"  s[0:2] = {s[0:2]!r}   s[::2] = {s[::2]!r}")

    print("\n== 基本字符串操作 ==")
    print(f"  '  hi  '.strip() = {'  hi  '.strip()!r}")
    print(f"  'abc'.upper() = {'abc'.upper()!r}")
    print(f"  'A-B'.split('-') = {'A-B'.split('-')}")
    print(f"  '-'.join(['a','b']) = {'-'.join(['a','b'])}")
    print(f"  'ab'.replace('a','X') = {'ab'.replace('a','X')}")
    print(f"  'abc'.find('c') = {'abc'.find('c')}")
    print(f"  'abc'.startswith('ab') = {'abc'.startswith('ab')}")

    print("\n== 数据类型转换 ==")
    print(f"  int('42') = {int('42')}   float('3.14') = {float('3.14')}")
    print(f"  str(42) = {str(42)!r}   bool('') = {bool('')}")
    try:
        int("abc")
    except ValueError as e:
        print(f"  int('abc') 报错: {e}")

    print("\n== 正则表达式（第4.8节）==")
    import re

    text = "2026-09-12 订单 1001 完成，金额 129.50 元；2026-09-13 订单 1002 取消"

    print("  search 找第一个:")
    m = re.search(r"\d{4}-\d{2}-\d{2}", text)
    print(f"    {m.group()}")

    print("  findall 找全部:")
    print(f"    日期: {re.findall(r'\d{4}-\d{2}-\d{2}', text)}")
    print(f"    订单号: {re.findall(r'订单 (\d+)', text)}")

    print("  分组与命名分组:")
    for mm in re.finditer(r"(?P<date>\d{4}-\d{2}-\d{2})\s+订单\s+(?P<oid>\d+)\s+(?P<status>\S+)", text):
        print(f"    date={mm.group('date')} oid={mm.group('oid')} status={mm.group('status')}")

    print("  sub 替换:")
    print(f"    {re.sub(r'\d{4}-\d{2}-\d{2}', 'YYYY-MM-DD', text)}")

    print("  分割:")
    print(f"    {re.split(r'[；;]', text)}")

    print("  贪婪 vs 非贪婪:")
    html = "<b>粗体</b>和<i>斜体</i>"
    print(f"    贪婪 <.*>: {re.findall(r'<.*>', html)}")
    print(f"    非贪婪 <.*?>: {re.findall(r'<.*?>', html)}")


# ============================================================== 第5章
def demo_列表与数组() -> None:
    """第5章 列表和数组：操作、别名与克隆、列表解析、array 模块。"""
    print("== 列表概述与操作 ==")
    books = ["流畅的Python", "Effective Python"]
    print(f"  books = {books}")
    books.append("Python核心编程")
    print(f"  append 后: {books}")
    books.insert(0, "Python从入门到精通")
    print(f"  insert(0) 后: {books}")
    books.remove("Effective Python")
    print(f"  remove 后: {books}")
    books.sort()
    print(f"  sort 后: {books}")
    books.reverse()
    print(f"  reverse 后: {books}")
    print(f"  index('Python核心编程') = {books.index('Python核心编程')}")
    print(f"  count -> {books.count('Python核心编程')}")

    print("\n== 索引与切片 ==")
    nums = [10, 20, 30, 40, 50]
    print(f"  nums[1:4] = {nums[1:4]}   nums[::-1] = {nums[::-1]}")

    print("\n== 别名和克隆（第5.3节，重点）==")
    a = [1, 2, 3]
    alias = a
    clone = a[:]
    print(f"  a is alias -> {a is alias}")
    print(f"  a is clone -> {a is clone}")
    alias.append(99)
    print(f"  alias.append(99) 后 a = {a}  （别名改的是同一个对象）")
    a.remove(99)
    clone.append(77)
    print(f"  clone.append(77) 后 a = {a}, clone = {clone}  （克隆互不影响）")

    print("\n== 列表解析（第5.4节）==")
    squares = [x * x for x in range(1, 6)]
    print(f"  列表解析: {squares}")
    evens = [x for x in range(10) if x % 2 == 0]
    print(f"  带条件: {evens}")
    print(f"  嵌套: {[(x, y) for x in range(2) for y in range(2)]}")

    print("\n== 数组 array 模块（第5.5节）==")
    import array

    arr = array.array("i", [1, 2, 3])
    print(f"  array('i') = {arr}  类型={type(arr).__name__}")
    arr.append(4)
    print(f"  append 后: {arr}")
    print(f"  item size = {arr.itemsize} 字节（比 list 省内存）")
    print(f"  同样内容: list 约 {sys.getsizeof([1,2,3,4])} 字节 vs array {sys.getsizeof(arr)} 字节")
    print("  限制：只能存同一种基本类型，不能存混合对象")


# ============================================================== 第6章
def demo_元组与字典() -> None:
    """第6章 元组和字典。"""
    print("== 元组 ==")
    t = ("流畅的Python", "卢西亚诺", 99.0)
    print(f"  t = {t}")
    print(f"  t[0] = {t[0]}, len = {len(t)}")
    print(f"  可切片: {t[:2]}")
    print(f"  不可变: 尝试修改 -> ", end="")
    try:
        t[0] = "x"
    except TypeError as e:
        print(f"TypeError: {e}")
    print(f"  单元素元组要带逗号: {(1,)}  vs 普通括号 {(1)}")

    print("\n== 字典 ==")
    scores = {"张三": 92, "李四": 78}
    print(f"  scores = {scores}")
    scores["王五"] = 85
    print(f"  新增后: {scores}")
    print(f"  取值 scores['张三'] = {scores['张三']}")
    print(f"  get 默认值: {scores.get('赵六', 0)}")
    del scores["李四"]
    print(f"  删除后: {scores}")
    print(f"  keys: {list(scores.keys())}")
    print(f"  values: {list(scores.values())}")
    print(f"  items: {list(scores.items())}")
    print(f"  遍历: ", end="")
    for k, v in scores.items():
        print(f"{k}={v} ", end="")
    print()

    print("\n== 嵌套字典 ==")
    library = {
        "计算机": ["流畅的Python", "Effective Python"],
        "文学": ["活着"],
    }
    print(f"  library['计算机'][0] = {library['计算机'][0]}")
    for cat, items in library.items():
        print(f"  {cat}: {len(items)} 本")


# ============================================================== 第7章
def demo_集合() -> None:
    """第7章 集合和不可变集合。"""
    print("== 集合的创建与基本规则 ==")
    s = {1, 2, 3}
    print(f"  s = {s}  类型={type(s).__name__}")
    s2 = {1, 2, 3, 3, 4}
    print(f"  自动去重: {s2}")
    print(f"  空集合必须用 set(): {set()}  （{{}} 是空字典）")
    print(f"  空字典: {{}} -> {type({}).__name__}")

    print("\n== 将其他类型转换为集合 ==")
    print(f"  set([1,2,2,3]) = {set([1, 2, 2, 3])}")
    print(f"  set('aab') = {set('aab')}")

    print("\n== 集合运算 ==")
    a = {1, 2, 3, 4}
    b = {3, 4, 5, 6}
    print(f"  a = {a}, b = {b}")
    print(f"  并集 a | b = {a | b}")
    print(f"  交集 a & b = {a & b}")
    print(f"  差集 a - b = {a - b}")
    print(f"  对称差 a ^ b = {a ^ b}")
    print(f"  a <= b (子集) = {a <= b}   a >= b (超集) = {a >= b}")
    print(f"  a.isdisjoint({9, 10}) = {a.isdisjoint({9, 10})}")

    print("\n== 集合运算方法 ==")
    c = a.copy()
    c.update(b)
    print(f"  update 后 c = {c}")
    c = a.copy()
    c.intersection_update(b)
    print(f"  intersection_update 后 c = {c}")
    c = a.copy()
    c.difference_update(b)
    print(f"  difference_update 后 c = {c}")

    print("\n== 不可变集合 frozenset ==")
    fs = frozenset([1, 2, 3])
    print(f"  fs = {fs}  类型={type(fs).__name__}")
    print(f"  可哈希（能当字典键）: {hash(fs) is not None}")
    d = {fs: "冻结集合"}
    print(f"  作为字典键: {d}")
    print(f"  转换: set(fs) = {set(fs)}")
    print("  区别：frozenset 不可增删改，可作字典键/集合元素；set 可变，不可哈希")


# ============================================================== 第8章
def demo_流程控制() -> None:
    """第8章 程序流程控制：if / for / while / else / break / continue / pass。"""
    print("== if 语句 ==")
    x = 10
    if x > 0:
        print("  x 大于 0")
    elif x == 0:
        print("  x 等于 0")
    else:
        print("  x 小于 0")

    print("\n== 嵌套 if ==")
    score = 85
    if score >= 60:
        if score >= 85:
            print("  良好")
        else:
            print("  及格")
    else:
        print("  不及格")

    print("\n== for 循环 ==")
    for i in range(1, 6, 2):
        print(f"  {i}")
    for ch in "Python":
        print(f"  {ch}", end="")
    print()

    print("\n== while 循环 ==")
    i = 0
    while i < 3:
        print(f"  i={i}")
        i += 1

    print("\n== 循环的 else 子句（第8.4节）==")
    print("  for/while 的 else 在循环「正常结束（未被 break）」时执行一次。")
    for i in range(3):
        pass
    else:
        print("  for 正常结束 -> else 执行了")

    for i in range(3):
        if i == 1:
            break
    else:
        print("  这行不会打印（因为 break 了）")

    print("\n== continue / break / pass（第8.5节）==")
    for i in range(6):
        if i % 2 == 0:
            continue     # 跳过本次
        if i > 4:
            break        # 直接退出
        print(f"  保留 {i}")

    print("\n== 控制结构综合：猜数字 ==")
    import random
    random.seed(7)
    target = random.randint(1, 20)
    guesses = [12, 8, 15, 3, 20]
    for g in guesses:
        if g == target:
            print(f"  猜 {g} -> 正确！")
            break
        print(f"  猜 {g} -> {'大了' if g > target else '小了'}")
    else:
        print(f"  用完次数，正确答案是 {target}")

    print("\n== Python 迭代器（第8.7节）==")
    it = iter([1, 2, 3])
    print(f"  iter(list) 返回迭代器: {it}")
    print(f"  next() 依次: {next(it)}, {next(it)}, {next(it)}")
    try:
        next(it)
    except StopIteration:
        print("  迭代器耗尽 -> StopIteration")

    print("\n== Python 生成器（第8.8节）==")

    def counter(n):
        i = 1
        while i <= n:
            yield i * i
            i += 1

    gen = counter(4)
    print(f"  生成器对象: {gen}")
    print(f"  逐个取值: {[next(gen) for _ in range(4)]}")

    print("  用 yield 生成斐波那契：")
    def fib(n):
        a, b = 0, 1
        for _ in range(n):
            yield a
            a, b = b, a + b

    print(f"    {list(fib(10))}")


# ============================================================== 主流程
def main() -> None:
    cover(
        "5",
        BOOK,
        AUTHOR,
        "从语言原理讲起：每一章都有「要点 / 结论 / 习题」，是一本把地基打实的教材。",
        [
            "第1章 导论：程序设计语言概述 / 语言处理器 / 发展历程 / 程序设计范式 / Python 历史 / 主要特性 / 内存管理 / 与 Java 对比",
            "第2章 Python基础：集成开发环境 / 标记符 / 注释 / 缩进 / 常量 / 静态与动态类型 / 数据类型 / 语句",
            "第3章 数值、运算符和内置函数：数值 / 布尔与表达式 / 运算符 / 数学内置函数 / 数学模块 / 随机数 / 浮点表示与相等判断 / 日期时间模块",
            "第4章 字符串：概述 / 转义字符 / 输入输出 / 类型转换 / 索引与长度 / 基本操作 / 内置方法 / 正则表达式",
            "第5章 列表和数组：概述 / 操作与方法 / 别名和克隆 / 列表解析 / 数组",
            "第6章 元组和字典：元组概述 / 字典概述",
            "第7章 集合和不可变集合：集合 / 基本规则 / 转换 / 集合运算 / frozenset 与 set 的区别",
            "第8章 程序流程控制：if / for / while / 循环 else / continue-break-pass / 结构总结 / 迭代器 / 生成器",
        ],
    )

    part("第1章  导论")
    section("知识地图")
    points([
        "1.1 程序设计语言概述：机器语言 → 汇编 → 高级语言",
        "1.2 程序设计语言处理器：编译型与解释型的区别",
        "1.3 程序设计语言的发展历程：结构化 → 面向对象 → 函数式 → 多范式",
        "1.4 程序设计范式：面向过程 / 面向对象 / 函数式",
        "1.5 Python 的发展历史与版本演进",
        "1.6 Python 的主要特性：面向对象、解释型、动态类型、跨平台",
        "1.9 内存管理：引用计数为主，循环垃圾回收为辅（CPython）",
        "1.10 与 Java 的对比：动态 vs 静态、解释 vs 编译",
    ])
    demo("语言特性与内存管理", demo_导论)

    part("第2章  Python基础")
    section("知识地图")
    points([
        "2.1 集成开发和学习环境：IDLE、PyCharm、VS Code",
        "2.2 标记符：字母数字下划线、不能以数字开头、区分大小写",
        "2.3 Python 注释：# 单行，\"\"\" 多行",
        "2.4 缩进：代码块的唯一标志，官方推荐 4 空格",
        "2.5 常量：靠全大写命名约定",
        "2.6 静态类型和动态类型：变量绑定对象，运行时决定类型",
        "2.7 数据类型：int / float / complex / bool / str / bytes / NoneType",
        "2.8 Python 中的语句：赋值、打印、导入等",
    ])
    demo("标识符、注释、缩进与动态类型", demo_基础)

    part("第3章  数值、运算符和内置函数")
    section("知识地图")
    points([
        "3.1 数值：int（任意精度）、float、complex、bool",
        "3.2 布尔变量和表达式：真值规则",
        "3.3 运算符：算术、比较、逻辑、位运算、赋值及其优先级",
        "3.4 数学运算的内置函数：abs / round / min / max / sum / pow / divmod",
        "3.5 数学模块：math（三角、log、factorial、gcd）",
        "3.6 随机数：random 模块与可复现的 seed",
        "3.7 浮点数的表示和相等性判断：用 isclose 或容差比较",
        "3.9 日期模块和时间模块：datetime 与 time",
    ])
    demo("数值、运算符与数学模块", demo_数值与运算符)

    part("第4章  字符串")
    section("知识地图")
    points([
        "4.1 字符串概述：不可变序列",
        "4.2 转义字符：\\n \\t \\\\ \\' \\\"",
        "4.3 获取用户输入和显示输出：input() 与 print()",
        "4.4 数据类型转换：int / float / str / bool",
        "4.5 字符串索引和长度",
        "4.6 基本字符串操作：strip / upper / split / join / replace / find",
        "4.7 预定义方法：count / startswith / title 等",
        "4.8 正则表达式：re 模块的 match / search / findall / sub / split、贪婪与非贪婪",
    ])
    demo("字符串操作与正则表达式", demo_字符串)

    part("第5章  列表和数组")
    section("知识地图")
    points([
        "5.1 列表概述：有序、可变、可混合类型",
        "5.2 列表操作、函数和方法：append / insert / remove / sort / reverse / index / count",
        "5.3 别名和克隆：a = b 是同一个对象，a = b[:] 才是副本（本节最易踩坑处）",
        "5.4 列表解析：[expr for x in iterable if cond]",
        "5.5 数组：array 模块，同类型元素、更省内存",
    ])
    demo("列表、别名克隆与数组", demo_列表与数组)

    part("第6章  元组和字典")
    section("知识地图")
    points([
        "6.1 元组概述：有序、不可变、可哈希",
        "6.2 字典概述：键值对、增删改查、遍历、嵌套",
    ])
    demo("元组与字典", demo_元组与字典)

    part("第7章  集合和不可变集合")
    section("知识地图")
    points([
        "7.1 集合：无序、元素唯一",
        "7.2 集合的基本规则：{} 是空字典，set() 才是空集合",
        "7.3 将其他类型转换为集合",
        "7.4 使用集合：in 判断、增删",
        "7.5 集合运算：并 / 交 / 差 / 对称差，子集与超集",
        "7.6 不可变集合 frozenset",
        "7.7 frozenset 与 set 的区别：可哈希与否、能否作字典键",
    ])
    demo("集合运算与 frozenset", demo_集合)

    part("第8章  Python程序流程控制")
    section("知识地图")
    points([
        "8.1 使用 if 语句：单分支 / 双分支 / 多分支 / 嵌套",
        "8.2 for 循环：range、遍历序列",
        "8.3 while 循环：条件控制",
        "8.4 循环语句中的 else 子句：未被 break 时执行（与直觉相反，需特别注意）",
        "8.5 continue / break / pass 三者语义",
        "8.7 Python 迭代器：iter() / next() / StopIteration",
        "8.8 Python 生成器：yield、惰性求值、生成器表达式",
    ])
    demo("流程控制、迭代器与生成器", demo_流程控制)

    part("总结")
    section("这本书的编排逻辑")
    points([
        "第1~2章建立「语言是什么」的心智模型，后面每一章都建立在这个模型上。",
        "第3章的浮点相等性、第5章的别名克隆、第7章的 set() 与 {}、第8章的循环 else，是四道最容易踩的坑，本程序都做了实测演示。",
        "第8章把迭代器与生成器放在流程控制里讲，是本书的特色——它把「惰性求值」当成控制结构的一部分来讲。",
        "每章末尾的「本章要点 / 本章结论 / 本章习题」构成了一套可自检的学习闭环。",
    ])
    note(
        "使用建议：\n"
        "· 配合原书习题一起做，本程序负责演示，习题负责检验；\n"
        "· 遇到本书版本较老、语法与现代 Python（3.10+）有出入的地方，以现代语法为准——\n"
        "  例如 type hints、match、f-string 都是原书之后才加入、但现在必须掌握的。\n"
        "· 这本书和《Effective Python》《流畅的Python》配合最好：本书给原理，后两本给现代写法。"
    )
    takeaway([
        "Python 是动态类型的解释型语言，缩进即语法，垃圾回收自动完成（引用计数 + GC）。",
        "整数是任意精度的；浮点数有二进制表示误差，比较要用 isclose 或容差而非 ==。",
        "字符串是不可变序列，正则表达式用 re 模块处理复杂模式（贪婪 / 非贪婪要分清）。",
        "列表的别名与克隆必须分清：a = b 是引用，a = b[:] 才是复制。",
        "元组不可变可哈希，集合去重且支持集合运算，frozenset 是它的不可变可哈希版本。",
        "for/while 的 else 在未被 break 时执行——这是本书最反直觉也最有用的一节。",
        "迭代器与生成器是「惰性计算」的入口，理解它们才算真正理解 Python 的数据流。",
    ])


if __name__ == "__main__":
    main()
