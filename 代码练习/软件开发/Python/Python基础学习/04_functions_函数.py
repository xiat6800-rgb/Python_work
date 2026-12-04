"""
==========================================================
  04_functions_函数.py — 函数定义与使用
==========================================================

【学习目标】
    1. 定义和调用函数
    2. 掌握各种参数类型（位置/关键字/默认/*args/**kwargs）
    3. 理解返回值（单值、多值、无返回）
    4. 掌握 lambda 匿名函数
    5. 理解变量作用域（LEGB 规则）与闭包
    6. 了解函数作为一等公民（高阶函数）

【前置知识】
    01~03 文件的基础知识

==========================================================
"""

# ----------------------------------------------------------
# 第一节：函数基础
# ----------------------------------------------------------
print("=== 第一节：函数基础 ===")


def greet():
    """最简单的函数：无参数，无返回值"""
    print("  你好，世界！")


greet()


def greet_person(name):
    """带参数的函数"""
    print(f"  你好，{name}！")


greet_person("小明")


def add(a, b):
    """带返回值的函数"""
    return a + b


result = add(3, 5)
print(f"  add(3, 5) = {result}")


def is_even(n):
    """返回布尔值的函数"""
    return n % 2 == 0


print(f"  is_even(4) = {is_even(4)}")
print(f"  is_even(7) = {is_even(7)}")

# 文档字符串 docstring
def calculate_bmi(weight, height):
    """
    计算体质指数 (BMI)。

    Args:
        weight (float): 体重，单位 kg
        height (float): 身高，单位 m

    Returns:
        float: BMI 值，保留一位小数

    Example:
        >>> calculate_bmi(70, 1.75)
        22.9
    """
    return round(weight / height ** 2, 1)


print(f"\n  BMI(70kg, 1.75m) = {calculate_bmi(70, 1.75)}")
print(f"  函数文档: {calculate_bmi.__doc__[:30]}...")


# ----------------------------------------------------------
# 第二节：参数类型详解
# ----------------------------------------------------------
print("\n=== 第二节：参数类型详解 ===")

# 1) 位置参数 — 按顺序传入
def describe_pet(animal, name):
    print(f"  我有一只{animal}，叫{name}")

describe_pet("猫", "咪咪")       # 位置传参
describe_pet(name="旺财", animal="狗")  # 关键字传参（顺序无关）

# 2) 默认参数 — 调用时可省略
def power(base, exponent=2):
    """计算 base 的 exponent 次方"""
    return base ** exponent

print(f"\n  power(3)    = {power(3)}")       # 使用默认值 2
print(f"  power(2, 10) = {power(2, 10)}")    # 覆盖默认值

# ⚠️ 默认参数的陷阱：不要使用可变对象作为默认值！
def bad_append(item, lst=[]):    # 错误示范！
    lst.append(item)
    return lst

print(f"\n  ⚠️ 可变默认参数陷阱:")
print(f"  bad_append(1) = {bad_append(1)}")   # [1]
print(f"  bad_append(2) = {bad_append(2)}")   # [1, 2] ← 不是 [2]！

def good_append(item, lst=None):  # 正确做法
    if lst is None:
        lst = []
    lst.append(item)
    return lst

print(f"  good_append(1) = {good_append(1)}")  # [1]
print(f"  good_append(2) = {good_append(2)}")  # [2] ✓

# 3) *args — 可变位置参数（收集为元组）
def sum_all(*args):
    """接受任意数量的位置参数"""
    print(f"  收到 args: {args} (类型: {type(args).__name__})")
    return sum(args)

print(f"\n  sum_all(1,2,3) = {sum_all(1, 2, 3)}")
print(f"  sum_all(1,2,3,4,5) = {sum_all(1, 2, 3, 4, 5)}")

# 4) **kwargs — 可变关键字参数（收集为字典）
def print_info(**kwargs):
    """接受任意数量的关键字参数"""
    print(f"  收到 kwargs: {kwargs}")
    for key, value in kwargs.items():
        print(f"    {key} = {value}")

print("\n  个人信息:")
print_info(name="小红", age=22, city="北京")

# 5) 混合使用所有参数类型
# 顺序: 位置参数 -> *args -> 默认参数 -> **kwargs
def complex_func(a, b, *args, option=True, **kwargs):
    print(f"  a={a}, b={b}")
    print(f"  args={args}")
    print(f"  option={option}")
    print(f"  kwargs={kwargs}")

print("\n  混合参数:")
complex_func(1, 2, 3, 4, option=False, x=10, y=20)

# 6) 仅限关键字参数（* 之后的参数必须用关键字传入）
def keyword_only(a, *, b, c=3):
    print(f"  a={a}, b={b}, c={c}")

print("\n  仅限关键字参数:")
keyword_only(1, b=2)
# keyword_only(1, 2)  # TypeError!

# 7) 仅限位置参数（/ 之前的参数必须按位置传入，Python 3.8+）
def positional_only(a, b, /, c):
    print(f"  a={a}, b={b}, c={c}")

print("\n  仅限位置参数:")
positional_only(1, 2, c=3)
# positional_only(a=1, b=2, c=3)  # TypeError!


# ----------------------------------------------------------
# 第三节：返回值
# ----------------------------------------------------------
print("\n=== 第三节：返回值 ===")

# 返回多个值（实际上是返回元组）
def min_max(numbers):
    """同时返回最小值和最大值"""
    return min(numbers), max(numbers)

data = [3, 1, 4, 1, 5, 9]
minimum, maximum = min_max(data)  # 元组解包
print(f"  数据: {data}")
print(f"  最小值: {minimum}, 最大值: {maximum}")

# 没有 return 或 return 后无值 -> 返回 None
def no_return():
    pass

print(f"\n  no_return() = {no_return()}")

# 提前返回（guard clause 模式）
def divide(a, b):
    if b == 0:
        return "错误：除数不能为零"
    return a / b

print(f"  divide(10, 3) = {divide(10, 3)}")
print(f"  divide(10, 0) = {divide(10, 0)}")


# ----------------------------------------------------------
# 第四节：lambda 匿名函数
# ----------------------------------------------------------
print("\n=== 第四节：lambda 匿名函数 ===")

# lambda 参数: 表达式
square = lambda x: x ** 2
print(f"  square(5) = {square(5)}")

# 多参数 lambda
add = lambda x, y: x + y
print(f"  add(3, 4) = {add(3, 4)}")

# lambda 的常见用途：作为高阶函数的参数
students = [
    {"name": "Alice", "score": 90},
    {"name": "Bob", "score": 85},
    {"name": "Charlie", "score": 92},
]

# sorted 的 key 参数
by_score = sorted(students, key=lambda s: s["score"], reverse=True)
print(f"\n  按分数排序: {[(s['name'], s['score']) for s in by_score]}")

# map — 映射
numbers = [1, 2, 3, 4, 5]
squares = list(map(lambda x: x ** 2, numbers))
print(f"  map(x²): {numbers} -> {squares}")

# filter — 过滤
evens = list(filter(lambda x: x % 2 == 0, numbers))
print(f"  filter(偶数): {numbers} -> {evens}")

# 注意：大多数情况下，列表推导式比 map/filter 更 Pythonic
squares_lc = [x ** 2 for x in numbers]
evens_lc = [x for x in numbers if x % 2 == 0]


# ----------------------------------------------------------
# 第五节：变量作用域（LEGB 规则）
# ----------------------------------------------------------
print("\n=== 第五节：变量作用域 ===")

# LEGB: Local -> Enclosing -> Global -> Built-in
x = "全局变量"


def outer():
    x = "外层变量"

    def inner():
        x = "局部变量"
        print(f"    inner 看到: {x}")

    inner()
    print(f"    outer 看到: {x}")


outer()
print(f"  全局看到: {x}")

# global 关键字 — 修改全局变量
counter = 0


def increment():
    global counter
    counter += 1


increment()
increment()
print(f"\n  global counter = {counter}")

# nonlocal 关键字 — 修改外层（非全局）变量
def make_counter():
    count = 0

    def counter_func():
        nonlocal count
        count += 1
        return count

    return counter_func


c = make_counter()
print(f"  nonlocal counter: {c()}, {c()}, {c()}")


# ----------------------------------------------------------
# 第六节：闭包
# ----------------------------------------------------------
print("\n=== 第六节：闭包 ===")


def make_multiplier(factor):
    """创建一个乘法器闭包"""
    def multiplier(x):
        return x * factor  # factor 被"捕获"在闭包中
    return multiplier


double = make_multiplier(2)
triple = make_multiplier(3)
print(f"  double(5) = {double(5)}")
print(f"  triple(5) = {triple(5)}")


# ----------------------------------------------------------
# 第七节：高阶函数
# ----------------------------------------------------------
print("\n=== 第七节：高阶函数 ===")


def apply_twice(func, value):
    """将函数应用两次"""
    return func(func(value))


def add_ten(x):
    return x + 10


print(f"  apply_twice(add_ten, 5) = {apply_twice(add_ten, 5)}")

# 函数作为返回值
def compose(f, g):
    """函数组合: compose(f, g)(x) = f(g(x))"""
    return lambda x: f(g(x))


h = compose(lambda x: x * 2, lambda x: x + 3)
print(f"  compose(x*2, x+3)(5) = {h(5)}")  # (5+3)*2 = 16

# 内置高阶函数
from functools import reduce

# reduce — 累积计算
product = reduce(lambda a, b: a * b, [1, 2, 3, 4, 5])
print(f"  reduce(乘法, [1..5]) = {product}")

# any / all
print(f"  any([False, True, False]) = {any([False, True, False])}")
print(f"  all([True, True, True]) = {all([True, True, True])}")


# ----------------------------------------------------------
# 第八节：类型提示（Type Hints）
# ----------------------------------------------------------
print("\n=== 第八节：类型提示 ===")


def typed_function(
    name: str,
    age: int,
    scores: list[float] = None,
) -> dict[str, any]:
    """带类型提示的函数（提示不影响运行，仅供工具和开发者参考）"""
    if scores is None:
        scores = []
    return {
        "name": name,
        "age": age,
        "average": sum(scores) / len(scores) if scores else 0,
    }


result = typed_function("Alice", 20, [90.5, 85.0, 92.3])
print(f"  结果: {result}")


# ==========================================================
# 练习题
# ==========================================================
"""
【练习 1】
    编写函数 is_palindrome(s: str) -> bool
    判断字符串是否为回文（忽略大小写和空格）。
    示例: "A man a plan a canal Panama" -> True

【练习 2】
    编写函数 fibonacci(n: int) -> list[int]
    返回前 n 个斐波那契数列的列表。

【练习 3】
    编写函数 count_words(text: str) -> dict[str, int]
    统计文本中每个单词的出现次数，按次数降序返回。

【练习 4】
    编写一个装饰器 timer，用于测量函数的执行时间。
    使用方式:
        @timer
        def slow_func():
            time.sleep(1)

【练习 5】
    编写函数 flatten(nested_list) -> list
    将任意深度的嵌套列表展平为一维列表。
    示例: [1, [2, [3, 4]], 5] -> [1, 2, 3, 4, 5]
    提示: 使用递归。

【练习 6】
    实现函数 curry_add，使得:
        add = curry_add(1)
        add(2)(3) == 6
    即支持柯里化调用。
"""

print("\n=== 文件结束 ===")
