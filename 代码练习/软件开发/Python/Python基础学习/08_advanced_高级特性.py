"""
==========================================================
  08_advanced_高级特性.py - 迭代器、生成器、装饰器、上下文管理器
==========================================================

【学习目标】
    1. 理解可迭代对象(Iterable)与迭代器(Iterator)的区别
    2. 掌握生成器(generator)与 yield 关键字
    3. 精通装饰器(decorator)的编写与使用
    4. 掌握上下文管理器(context manager)与 with 语句
    5. 熟练使用各种推导式(comprehension)
    6. 掌握解包(unpacking)的高级用法

【前置知识】
    01~07 文件的知识，特别是函数和面向对象部分

==========================================================
"""

import functools
import time
from contextlib import contextmanager
from typing import Iterator, Generator, Any, Callable

# ----------------------------------------------------------
# 第一节：可迭代对象与迭代器
# ----------------------------------------------------------
print("=== 第一节：可迭代对象与迭代器 ===")

# 可迭代对象(Iterable): 实现了 __iter__() 方法
# 迭代器(Iterator): 实现了 __iter__() 和 __next__() 方法
# 关系: 可迭代对象通过 iter() 获得迭代器

# 基本迭代过程
numbers = [1, 2, 3]
it = iter(numbers)        # 获取迭代器
print(f"  iter([1,2,3]) = {it}")
print(f"  next(it) = {next(it)}")   # 1
print(f"  next(it) = {next(it)}")   # 2
print(f"  next(it) = {next(it)}")   # 3
# next(it)  # 再次调用会抛出 StopIteration

# 手动实现迭代器
class Countdown:
    """倒计时迭代器"""

    def __init__(self, start: int):
        self.start = start
        self.current = start

    def __iter__(self):
        """返回迭代器本身"""
        self.current = self.start
        return self

    def __next__(self) -> int:
        """返回下一个值，耗尽时抛出 StopIteration"""
        if self.current <= 0:
            raise StopIteration
        self.current -= 1
        return self.current + 1


print(f"\n  Countdown(5): ", end="")
for num in Countdown(5):
    print(num, end=" ")
print()

# 自定义可迭代对象
class Team:
    """团队 - 可迭代对象（不是迭代器）"""

    def __init__(self, *members):
        self.members = list(members)

    def __iter__(self):
        """每次 iter() 返回一个新的迭代器"""
        return iter(self.members)


team = Team("Alice", "Bob", "Charlie")
print(f"\n  遍历团队:")
for member in team:
    print(f"    {member}")

# 可以多次遍历（因为每次返回新迭代器）
print(f"  列表化: {list(team)}")
print(f"  再次列表化: {list(team)}")


# ----------------------------------------------------------
# 第二节：生成器 (Generator)
# ----------------------------------------------------------
print("\n=== 第二节：生成器 ===")

# 生成器函数：包含 yield 的函数，调用后返回生成器对象
def fibonacci(limit: int) -> Generator[int, None, None]:
    """生成斐波那契数列（惰性求值，节省内存）"""
    a, b = 0, 1
    while a < limit:
        yield a       # 暂停并返回值
        a, b = b, a + b


fib_100 = fibonacci(100)
print(f"  fibonacci(100): {list(fib_100)}")

# 生成器的优势：惰性求值，不需要一次性生成所有数据
def infinite_counter(start: int = 0):
    """无限生成器"""
    n = start
    while True:
        yield n
        n += 1


counter = infinite_counter()
first_5 = [next(counter) for _ in range(5)]
print(f"  infinite_counter 前5个: {first_5}")

# 生成器表达式（圆括号中的推导式）
squares_gen = (x ** 2 for x in range(1000000))
print(f"\n  生成器表达式: {squares_gen}")
print(f"  前5个: {[next(squares_gen) for _ in range(5)]}")
# 对比列表推导式：会立即创建百万元素的列表，占用大量内存

# yield from — 委托给子生成器
def chain(*iterables):
    """将多个可迭代对象串联（类似 itertools.chain）"""
    for iterable in iterables:
        yield from iterable


result = list(chain([1, 2], (3, 4), "ab"))
print(f"  chain([1,2], (3,4), 'ab') = {result}")

# 生成器的 send() 方法 — 双向通信
def accumulator():
    """可以接收外部发送值的生成器"""
    total = 0
    while True:
        value = yield total  # yield 输出，同时接收 send 的值
        if value is None:
            break
        total += value


acc = accumulator()
next(acc)               # 启动生成器（必须）
print(f"\n  send(10): {acc.send(10)}")
print(f"  send(20): {acc.send(20)}")
print(f"  send(30): {acc.send(30)}")

# 生成器作为管道
def read_data():
    """模拟数据源"""
    yield from [
        "  alice@example.com  ",
        "  BOB@TEST.COM  ",
        "  invalid-email  ",
        "  charlie@example.com  ",
    ]


def strip_lines(lines):
    for line in lines:
        yield line.strip()


def to_lower(lines):
    for line in lines:
        yield line.lower()


def filter_emails(lines):
    for line in lines:
        if "@" in line:
            yield line


# 管道组合
pipeline = filter_emails(to_lower(strip_lines(read_data())))
print(f"  管道结果: {list(pipeline)}")


# ----------------------------------------------------------
# 第三节：装饰器 (Decorator)
# ----------------------------------------------------------
print("\n=== 第三节：装饰器 ===")

# 装饰器本质：接收函数，返回新函数的高阶函数


def simple_decorator(func):
    """最简单的装饰器"""
    @functools.wraps(func)  # 保留原函数的元信息
    def wrapper(*args, **kwargs):
        print(f"    [调用前] {func.__name__}")
        result = func(*args, **kwargs)
        print(f"    [调用后] 返回 {result}")
        return result
    return wrapper


@simple_decorator
def add(a, b):
    """两数相加"""
    return a + b


print("  基本装饰器:")
result = add(3, 5)
print(f"  函数名: {add.__name__}, 文档: {add.__doc__}")

# 实用装饰器 1: 计时器
def timer(func):
    """测量函数执行时间"""
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        start = time.perf_counter()
        result = func(*args, **kwargs)
        elapsed = time.perf_counter() - start
        print(f"    {func.__name__} 耗时: {elapsed:.4f}s")
        return result
    return wrapper


@timer
def slow_sum(n):
    """计算 0~n 的和（模拟耗时操作）"""
    return sum(range(n))


print("\n  计时装饰器:")
slow_sum(1_000_000)

# 实用装饰器 2: 带参数的装饰器（三层嵌套）
def repeat(times: int):
    """重复执行函数 n 次"""
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            results = []
            for _ in range(times):
                results.append(func(*args, **kwargs))
            return results
        return wrapper
    return decorator


@repeat(times=3)
def greet(name):
    return f"Hello, {name}!"


print(f"\n  repeat(3): {greet('World')}")

# 实用装饰器 3: 缓存
def memoize(func):
    """简易缓存装饰器"""
    cache = {}

    @functools.wraps(func)
    def wrapper(*args):
        if args not in cache:
            cache[args] = func(*args)
            print(f"    [计算] fib({args[0]})")
        else:
            print(f"    [缓存] fib({args[0]})")
        return cache[args]
    return wrapper


@memoize
def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)


print(f"\n  缓存装饰器 fib(5):")
print(f"  结果: {fib(5)}")

# 实用装饰器 4: 参数验证
def validate_types(**type_hints):
    """运行时类型验证装饰器"""
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            # 获取参数名
            import inspect
            sig = inspect.signature(func)
            bound = sig.bind(*args, **kwargs)
            bound.apply_defaults()

            for param_name, expected_type in type_hints.items():
                if param_name in bound.arguments:
                    value = bound.arguments[param_name]
                    if not isinstance(value, expected_type):
                        raise TypeError(
                            f"{func.__name__}: 参数 '{param_name}' "
                            f"应为 {expected_type.__name__}，"
                            f"实际为 {type(value).__name__}"
                        )
            return func(*args, **kwargs)
        return wrapper
    return decorator


@validate_types(name=str, age=int)
def create_user(name, age):
    return {"name": name, "age": age}


print(f"\n  类型验证: {create_user('Alice', 25)}")
try:
    create_user("Bob", "twenty")
except TypeError as e:
    print(f"  验证失败: {e}")

# 类装饰器
class CountCalls:
    """用类实现的装饰器：统计函数调用次数"""

    def __init__(self, func):
        functools.update_wrapper(self, func)
        self.func = func
        self.count = 0

    def __call__(self, *args, **kwargs):
        self.count += 1
        print(f"    第 {self.count} 次调用 {self.func.__name__}")
        return self.func(*args, **kwargs)


@CountCalls
def say_hello():
    return "Hello!"


print("\n  类装饰器:")
say_hello()
say_hello()
say_hello()
print(f"  总调用次数: {say_hello.count}")


# ----------------------------------------------------------
# 第四节：上下文管理器
# ----------------------------------------------------------
print("\n=== 第四节：上下文管理器 ===")

# with 语句确保资源被正确获取和释放
# 上下文管理器协议: __enter__() 和 __exit__()


class ManagedResource:
    """使用类实现上下文管理器"""

    def __init__(self, name: str):
        self.name = name

    def __enter__(self):
        print(f"    [获取资源] {self.name}")
        return self  # as 后面的变量接收此返回值

    def __exit__(self, exc_type, exc_val, exc_tb):
        print(f"    [释放资源] {self.name}")
        if exc_type:
            print(f"    [处理异常] {exc_type.__name__}: {exc_val}")
        return False  # False = 不抑制异常, True = 抑制异常

    def do_something(self):
        print(f"    [使用资源] {self.name}")


print("  类上下文管理器:")
with ManagedResource("数据库连接") as res:
    res.do_something()

print("\n  带异常的上下文管理器:")
with ManagedResource("文件句柄") as res:
    res.do_something()
    # raise ValueError("模拟错误")  # 取消注释查看效果


# @contextmanager 装饰器（更简洁的方式）
@contextmanager
def timer_context(label: str):
    """计时上下文管理器"""
    start = time.perf_counter()
    print(f"    [开始] {label}")
    try:
        yield  # yield 之前 = __enter__, yield 之后 = __exit__
    finally:
        elapsed = time.perf_counter() - start
        print(f"    [结束] {label} - 耗时 {elapsed:.4f}s")


print("\n  @contextmanager 装饰器:")
with timer_context("列表推导"):
    result = [x ** 2 for x in range(100000)]


@contextmanager
def temporary_value(d: dict, key: str, value: Any):
    """临时修改字典值，退出后恢复"""
    old_value = d.get(key)
    d[key] = value
    try:
        yield d
    finally:
        if old_value is None:
            del d[key]
        else:
            d[key] = old_value


config = {"debug": False, "port": 8080}
print(f"\n  原始配置: {config}")
with temporary_value(config, "debug", True):
    print(f"  临时修改: {config}")
print(f"  恢复后: {config}")


# ----------------------------------------------------------
# 第五节：推导式 (Comprehension)
# ----------------------------------------------------------
print("\n=== 第五节：推导式 ===")

# 列表推导式
squares = [x ** 2 for x in range(10)]
evens = [x for x in range(20) if x % 2 == 0]
pairs = [(x, y) for x in range(3) for y in range(3) if x != y]

print(f"  列表: squares = {squares}")
print(f"  过滤: evens = {evens}")
print(f"  嵌套: pairs = {pairs}")

# 带条件的列表推导
words = ["hello", "world", "python", "is", "great"]
long_words = [w.upper() for w in words if len(w) > 3]
print(f"  转换+过滤: {long_words}")

# 条件表达式在推导中
numbers = range(-5, 6)
labels = ["正" if n > 0 else "零" if n == 0 else "负" for n in numbers]
print(f"  条件标签: {list(zip(numbers, labels))}")

# 字典推导式
names = ["Alice", "Bob", "Charlie"]
name_lengths = {name: len(name) for name in names}
reversed_dict = {v: k for k, v in name_lengths.items()}
print(f"\n  字典推导: {name_lengths}")
print(f"  反转字典: {reversed_dict}")

# 集合推导式
unique_lengths = {len(word) for word in ["hi", "hello", "hey", "world"]}
print(f"  集合推导: {unique_lengths}")

# 嵌套推导式（矩阵展平）
matrix = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
flat = [num for row in matrix for num in row]
print(f"\n  矩阵展平: {flat}")

# 转置矩阵
transposed = [[row[i] for row in matrix] for i in range(3)]
print(f"  转置: {transposed}")

# 推导式 vs 循环（性能对比）
import timeit

loop_time = timeit.timeit(
    "[x**2 for x in range(100)]", number=10000
)
print(f"\n  推导式 10000 次耗时: {loop_time:.3f}s（比等价 for 循环快约 30%）")


# ----------------------------------------------------------
# 第六节：解包 (Unpacking)
# ----------------------------------------------------------
print("\n=== 第六节：解包 ===")

# 基本解包
a, b, c = [1, 2, 3]
x, y = (10, 20)
print(f"  列表解包: a={a}, b={b}, c={c}")
print(f"  元组解包: x={x}, y={y}")

# 星号解包（捕获剩余元素）
first, *middle, last = [1, 2, 3, 4, 5, 6]
print(f"\n  first={first}, middle={middle}, last={last}")

*init, final = range(5)
print(f"  init={init}, final={final}")

head, *tail = [1, 2, 3, 4, 5]
print(f"  head={head}, tail={tail}")

# 函数参数解包
def point_info(x, y, z):
    return f"({x}, {y}, {z})"


coords = [1, 2, 3]
print(f"\n  列表解包传参: {point_info(*coords)}")

kwargs = {"x": 10, "y": 20, "z": 30}
print(f"  字典解包传参: {point_info(**kwargs)}")

# 字典合并（Python 3.5+）
defaults = {"color": "blue", "size": "M"}
custom = {"size": "L", "brand": "Nike"}
merged = {**defaults, **custom}
print(f"\n  字典合并: {merged}")

# 忽略不需要的值
_, important, *_ = [1, 2, 3, 4, 5]
print(f"\n  忽略值: important={important}")

# 嵌套解包
data = [("Alice", (90, 85)), ("Bob", (80, 95))]
for name, (score1, score2) in data:
    print(f"  {name}: {score1}, {score2}, avg={((score1+score2)/2):.1f}")

# 在推导式中解包
pairs = [(1, 'a'), (2, 'b'), (3, 'c')]
numbers_only = [n for n, _ in pairs]
letters_only = [c for _, c in pairs]
print(f"\n  推导式解包: {numbers_only}, {letters_only}")


# ==========================================================
# 练习题
# ==========================================================
"""
【练习 1】
    实现一个 Range 迭代器类（不使用内置 range），
    支持 start, stop, step 参数。

【练习 2】
    编写生成器 read_large_file(filepath)
    逐行读取大文件（不一次性加载到内存），
    支持过滤空行和注释行。

【练习 3】
    编写装饰器 @log_call，记录函数的：
    - 调用时间、参数、返回值、执行耗时
    - 将所有日志保存到列表中

【练习 4】
    编写装饰器 @deprecated(reason="...")，
    调用函数时打印废弃警告信息。

【练习 5】
    实现上下文管理器 @transaction，模拟数据库事务：
    - 正常执行则 commit
    - 抛出异常则 rollback

【练习 6】
    用字典推导式将以下数据转换为 {学号: 姓名} 的字典：
    students = [("001", "张三", 20), ("002", "李四", 21), ...]
    再用列表推导式筛选年龄大于 20 的学生姓名。
"""

print("\n=== 文件结束 ===")
