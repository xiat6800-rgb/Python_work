# -*- coding: utf-8 -*-
"""Python书籍内容总结3 —— 《流畅的Python（第2版）》内容总结。

对应书籍
--------
书名：《流畅的Python（第2版）》
作者：[巴] 卢西亚诺·拉马略（Luciano Ramalho），译者 陈军 / 林QP
结构：五部分（数据结构 / 函数即对象 / 类和协议 / 控制流 / 元编程）

运行方式
--------
    python Python书籍内容总结3.py

说明
----
这本书解决的不是「语法是什么」，而是「怎样写出让 Python 程序员点头的 Python」。
本程序按原书五篇结构，逐篇给出核心手法 + 可运行示例。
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

BOOK = "流畅的Python（第2版）"
AUTHOR = "[巴] 卢西亚诺·拉马略"


# ============================================================== 第一部分 数据结构
def demo_丰富的序列() -> None:
    """第2章：序列的切片、解包、生成器、列表推导、矩阵与排序。"""
    print("== 切片 ==")
    seq = list("abcdef")
    print(f"  seq[1:5] = {seq[1:5]}")
    print(f"  seq[::-1] = {seq[::-1]}")
    print(f"  seq[::2] = {seq[::2]}")
    print(f"  seq[-2:] = {seq[-2:]}")

    print("\n== 切片赋值：替换一段内容 ==")
    letters = list("abcdef")
    letters[1:4] = ["X", "Y"]
    print(f"  letters = {letters}")
    del letters[1:3]
    print(f"  del 后 = {letters}")

    print("\n== 解包 ==")
    first, *middle, last = [1, 2, 3, 4, 5]
    print(f"  first={first} middle={middle} last={last}")
    a, b = b"by"
    print(f"  字节解包: a={a!r} b={b!r}")
    x, y = 1, 2
    x, y = y, x
    print(f"  交换后 x={x} y={y}")

    print("\n== 列表推导与生成器表达式 ==")
    squares_list = [x * x for x in range(5)]
    squares_gen = (x * x for x in range(5))
    print(f"  列表推导: {squares_list}")
    print(f"  生成器表达式: {squares_gen}")
    print(f"  生成器转成列表: {list(squares_gen)}")

    print("\n== 矩阵与推导式 ==")
    matrix = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
    transposed = list(zip(*matrix))
    print(f"  原矩阵: {matrix}")
    print(f"  转置(zip(*)): {transposed}")
    flat = [x for row in matrix for x in row]
    print(f"  展平: {flat}")

    print("\n== 排序：稳定排序与 key ==")
    words = ["banana", "Apple", "cherry", "date"]
    print(f"  sorted(): {sorted(words)}")
    print(f"  sorted(key=str.lower): {sorted(words, key=str.lower)}")
    records = [("b", 2), ("a", 2), ("c", 1)]
    print(f"  多键排序: {sorted(records, key=lambda r: (r[1], r[0]))}  （稳定排序）")


def demo_字典与集合() -> None:
    """第3章：字典与集合的现代用法。"""
    print("== 字典 ==")
    d = {"b": 2, "a": 1}
    print(f"  d = {d}")
    print(f"  d | {{'c': 3}} = {d | {'c': 3}}   （3.9+ 合并运算符，不修改原字典）")
    print(f"  合并后原字典不变: {d}")
    print(f"  d.get('z', 0) = {d.get('z', 0)}")

    print("\n== defaultdict ==")
    from collections import defaultdict

    dd = defaultdict(list)
    dd["a"].append(1)
    dd["a"].append(2)
    print(f"  defaultdict(list): {dict(dd)}")

    dint = defaultdict(int)
    for ch in "hello":
        dint[ch] += 1
    print(f"  字符计数: {dict(dint)}")

    print("\n== Counter ==")
    from collections import Counter

    c = Counter("mississippi")
    print(f"  Counter('mississippi') = {c}")
    print(f"  most_common(2) = {c.most_common(2)}")

    print("\n== 集合 ==")
    s = {1, 2, 3}
    print(f"  s = {s}")
    print(f"  s | {{4}} = {s | {4}}")
    print(f"  s & {{2, 9}} = {s & {2, 9}}")
    print(f"  s - {{1}} = {s - {1}}")

    print("\n== 字典的 __missing__ ==")

    class DefaultDict(dict):
        def __missing__(self, key):
            return 0

    dd2 = DefaultDict(a=1)
    print(f"  dd2['a'] = {dd2['a']}（存在）")
    print(f"  dd2['zzz'] = {dd2['zzz']}（不存在 -> __missing__ 返回 0）")

    print("\n== 命名元组 ==")
    from collections import namedtuple

    Point = namedtuple("Point", ["x", "y"])
    p = Point(1, 2)
    print(f"  Point(1,2).x = {p.x}, 具名字段: {p._fields}")
    print(f"  可用 _replace 改副本: {p._replace(y=9)}")


def demo_文本与字节() -> None:
    """第4章：Unicode 文本和字节序列。"""
    print("== str 与 bytes 的关系 ==")
    s = "中文abc"
    b = s.encode("utf-8")
    print(f"  str: {s!r} len={len(s)}")
    print(f"  bytes: {b!r} len={len(b)}  （UTF-8 下一个汉字 3 字节）")
    print(f"  解码回来: {b.decode('utf-8')!r}")

    print("\n== 字符与码点 ==")
    print(f"  ord('中') = {ord('中')}")
    print(f"  chr(20013) = {chr(20013)!r}")
    print(f"  '中文' 切片得到的是按码点切的: {'中文'[0]!r}")

    print("\n== 常见编码 ==")
    for enc in ("utf-8", "gbk", "latin-1"):
        try:
            data = s.encode(enc)
            print(f"  {enc:<9} 编码后 {len(data):>2} 字节 -> {data!r}")
        except UnicodeEncodeError as e:
            print(f"  {enc:<9} 编码失败: {e.reason}")

    print("\n== 乱码的根源 ==")
    print("  requests 中文乱码 -> r.encoding 没设或设错，改 r.encoding = r.apparent_encoding")

    print("\n== str 常用文本方法 ==")
    text = "  Hello, World!  "
    print(f"  strip: {text.strip()!r}")
    print(f"  split: {'a,b,c'.split(',')}")
    print(f"  partition: {'a=b'.partition('=')}")
    print(f"  rjust: {'7'.rjust(3, '0')}")
    print(f"  zfill: {'42'.zfill(5)}")
    print(f"  casefold (更彻底的小写): {'Straße'.casefold()!r}")


def demo_数据类构建器() -> None:
    """第5章：dataclass 构造器。"""
    from dataclasses import dataclass, field, asdict, replace

    print("== 基本 dataclass ==")

    @dataclass
    class Book:
        title: str
        author: str
        price: float = 0.0
        tags: list[str] = field(default_factory=list)

    b = Book("流畅的Python", "卢西亚诺", 99.0, ["python", "idiomatic"])
    print(f"  {b}")
    print(f"  asdict: {asdict(b)}")
    print(f"  replace 改价格: {replace(b, price=88.0)}")

    print("\n== frozen：不可变（可作为字典键）==")

    @dataclass(frozen=True)
    class Point:
        x: int
        y: int

    p = Point(1, 2)
    print(f"  {p}，哈希值可用: {hash(p) is not None}")
    try:
        p.x = 10
    except Exception as e:
        print(f"  修改报错: {type(e).__name__}: {e}")

    print("\n== __post_init__ 与校验 ==")

    @dataclass
    class Account:
        owner: str
        balance: float = 0.0

        def __post_init__(self):
            if self.balance < 0:
                raise ValueError("余额不能为负")

    print(f"  正常: {Account('张三', 100)}")
    try:
        Account("李四", -1)
    except ValueError as e:
        print(f"  异常: {e}")

    print("\n== field 的高级用法 ==")

    @dataclass(order=True)
    class Version:
        # order 是 @dataclass 的参数；field() 只认 compare/repr/hash/kw_only 等
        major: int = field(default=0, compare=True)
        minor: int = field(default=0, compare=True)

    print(f"  可比较: {Version(1, 2) < Version(1, 10)}")
    print(f"  默认值不共享: {[Account('a'), Account('b')]}")


def demo_引用与垃圾回收() -> None:
    """第6章：对象引用、可变性与垃圾回收。"""
    print("== 引用与可变性 ==")
    a = [1, 2, 3]
    b = a
    b.append(4)
    print(f"  b = a 之后 a = {a}（同一个对象）")

    c = a.copy()
    c.append(5)
    print(f"  c = a.copy() 之后 a = {a}, c = {c}（浅拷贝，元素仍共享）")

    nested = [[1], [2]]
    shallow = nested[:]
    shallow[0].append(99)
    print(f"  浅拷贝后 nested = {nested}（内层列表共享）")
    import copy
    deep = copy.deepcopy(nested)
    deep[0].append(100)
    print(f"  深拷贝后 nested = {nested}, deep = {deep}")

    print("\n== 哪些对象不可变 ==")
    print(f"  int/str/tuple/frozenset 不可变；list/dict/set 可变")
    t = (1, [2, 3])
    print(f"  tuple 里放 list 时，整体不是严格不可变: {t}")

    print("\n== 垃圾回收与弱引用 ==")
    import gc
    import weakref

    class Node:
        def __init__(self, name):
            self.name = name

    n = Node("x")
    ref = weakref.ref(n)
    print(f"  弱引用还活着: {ref() is not None}")
    del n
    gc.collect()
    print(f"  删除后弱引用: {ref()}（已被回收）")

    print("\n== 弱引用字典 ==")
    cache = weakref.WeakValueDictionary()

    class Tmp:
        pass

    tmp = Tmp()
    cache["k"] = tmp
    print(f"  缓存里有: {list(cache)}")
    del tmp
    gc.collect()
    print(f"  对象消失后缓存: {list(cache)}（自动清理）")


# ============================================================== 第二部分 函数即对象
def demo_类型提示() -> None:
    """第8章：函数中的类型提示。"""
    from typing import Optional, Union, Callable, Sequence, TypeVar, Generic, List

    print("== 基本标注 ==")

    def greet(name: str, times: int = 1) -> str:
        return (name + " ") * times

    print(f"  {greet('观测者', 2)!r}")
    print(f"  注解: {greet.__annotations__}")

    print("\n== Optional / Union ==")

    def find(items: Sequence[int], target: int) -> Optional[int]:
        return items.index(target) if target in items else None

    print(f"  find([1,2,3], 2) = {find([1,2,3], 2)}")
    print(f"  find([1,2,3], 9) = {find([1,2,3], 9)}")

    print("\n== Callable ==")

    def apply(func: Callable[[int], int], value: int) -> int:
        return func(value)

    print(f"  apply(lambda x: x*2, 5) = {apply(lambda x: x * 2, 5)}")

    print("\n== 类型别名 ==")
    Vector = List[float]

    def dot(a: Vector, b: Vector) -> float:
        return sum(x * y for x, y in zip(a, b))

    print(f"  dot([1,2],[3,4]) = {dot([1,2],[3,4])}")

    print("\n== 泛型 ==")
    T = TypeVar("T")

    def first(items: Sequence[T]) -> T:
        return items[0]

    print(f"  first([1,2,3]) = {first([1,2,3])}")
    print(f"  first(['a','b']) = {first(['a','b'])}")

    print("\n== 渐进式标注：允许不写 ==")
    print("  类型提示是可选的，运行时不影响行为，渐进式加注即可")


def demo_装饰器与闭包() -> None:
    """第9章：装饰器和闭包。"""
    from functools import wraps, cache

    print("== 闭包 ==")

    def make_multiplier(factor):
        def multiply(n):
            return n * factor
        return multiply

    triple = make_multiplier(3)
    print(f"  triple(10) = {triple(10)}")

    print("\n== 装饰器：保留原函数元信息 ==")

    def logged(func):
        @wraps(func)          # 关键：保留 __name__ / __doc__
        def wrapper(*args, **kwargs):
            print(f"  [log] 调用 {func.__name__}")
            return func(*args, **kwargs)
        return wrapper

    @logged
    def add(a, b):
        """加法。"""
        return a + b

    print(f"  结果: {add(1, 2)}")
    print(f"  装饰后 __name__ = {add.__name__}（@wraps 生效）")
    print(f"  装饰后 __doc__ = {add.__doc__}")

    print("\n== 带参数的装饰器 ==")

    def repeat(times):
        def decorator(func):
            @wraps(func)
            def wrapper(*args, **kwargs):
                result = None
                for _ in range(times):
                    result = func(*args, **kwargs)
                return result
            return wrapper
        return decorator

    @repeat(3)
    def greet(name):
        """打招呼。"""
        return f"hi {name}"

    print(f"  {greet('x')}")

    print("\n== 装饰器加在方法上 ==")

    class Service:
        @staticmethod
        @logged
        def ping():
            """健康检查。"""
            return "pong"

    print(f"  Service.ping() = {Service.ping()}")

    print("\n== 缓存装饰器 ==")

    @cache
    def fib(n):
        if n < 2:
            return n
        return fib(n - 1) + fib(n - 2)

    print(f"  fib(30) = {fib(30)}")
    print(f"  cache_info: {fib.cache_info()}")


def demo_一等函数与设计模式() -> None:
    """第10章：用一等函数实现设计模式。"""
    from functools import partial, singledispatch, reduce
    import operator

    print("== 函数也是对象 ==")

    def double(x):
        return x * 2

    def triple(x):
        return x * 3

    ops = {"双倍": double, "三倍": triple}
    print(f"  ops['双倍'](5) = {ops['双倍'](5)}")

    print("\n== partial 偏应用 ==")

    def greet(greeting, name):
        return f"{greeting}, {name}"

    hello = partial(greet, "Hello")
    print(f"  partial(greet,'Hello')('Bob') = {hello('Bob')}")

    print("\n== singledispatch 多态分发 ==")

    @singledispatch
    def describe(obj):
        return f"通用对象: {obj!r}"

    @describe.register
    def _(obj: int):
        return f"整数: {obj} 的二进制 {obj:b}"

    @describe.register
    def _(obj: str):
        return f"字符串: {obj.upper()}"

    @describe.register
    def _(obj: list):
        return f"列表: 长度 {len(obj)}"

    for v in (42, "python", [1, 2, 3], 3.14):
        print(f"  {describe(v)}")

    print("\n== 策略模式 ==")

    class DiscountStrategy:
        def apply(self, price):
            raise NotImplementedError

    class NoDiscount(DiscountStrategy):
        def apply(self, price):
            return price

    class PercentDiscount(DiscountStrategy):
        def __init__(self, pct):
            self.pct = pct

        def apply(self, price):
            return price * (1 - self.pct)

    def calc(price, strategy: DiscountStrategy):
        return strategy.apply(price)

    print(f"  原价 100 -> {calc(100, NoDiscount())}")
    print(f"  原价 100 -> {calc(100, PercentDiscount(0.2))}")

    print("\n== 闭包式策略 ==")
    def percent_strategy(pct):
        def apply(price):
            return price * (1 - pct)
        return apply

    print(f"  闭包策略: {percent_strategy(0.3)(100)}")

    print("\n== reduce + operator ==")
    nums = [1, 2, 3, 4, 5]
    print(f"  sum: {reduce(operator.add, nums)}")
    print(f"  prod: {reduce(operator.mul, nums)}")
    print(f"  max: {reduce(max, nums)}")


# ============================================================== 第三部分 类和协议
def demo_序列的特殊方法() -> None:
    """第12章：序列的特殊方法（运算符重载）。"""
    print("== 特殊方法由类型自动调用 ==")

    class Vector:
        def __init__(self, x, y):
            self.x, self.y = x, y

        def __repr__(self):
            return f"Vector({self.x}, {self.y})"

        def __add__(self, other):
            return Vector(self.x + other.x, self.y + other.y)

        def __sub__(self, other):
            return Vector(self.x - other.x, self.y - other.y)

        def __mul__(self, k):
            return Vector(self.x * k, self.y * k)

        def __eq__(self, other):
            return (self.x, self.y) == (other.x, other.y)

        def __len__(self):
            return 2

        def __getitem__(self, idx):
            return (self.x, self.y)[idx]

        def __bool__(self):
            return bool(self.x or self.y)

        def __abs__(self):
            return (self.x ** 2 + self.y ** 2) ** 0.5

    v = Vector(3, 4)
    print(f"  v = {v}")
    print(f"  v + Vector(1,1) = {v + Vector(1, 1)}")
    print(f"  v - Vector(1,1) = {v - Vector(1, 1)}")
    print(f"  v * 3 = {v * 3}")
    print(f"  v == Vector(3,4) -> {v == Vector(3, 4)}")
    print(f"  len(v) = {len(v)}")
    print(f"  v[0] = {v[0]}, v[1] = {v[1]}")
    print(f"  bool(Vector(0,0)) = {bool(Vector(0, 0))}")
    print(f"  abs(v) = {abs(v)}")

    print("\n== 原地运算符返回自身 ==")

    class Counter:
        def __init__(self, n=0):
            self.n = n

        def __iadd__(self, k):
            self.n += k
            return self

        def __repr__(self):
            return f"Counter({self.n})"

    c = Counter(1)
    c += 5
    print(f"  c += 5 -> {c}")

    print("\n== 反射方法 __radd__ ==")

    class Money:
        def __init__(self, amount):
            self.amount = amount

        def __radd__(self, other):
            return Money(self.amount + other)

        def __repr__(self):
            return f"Money({self.amount})"

    print(f"  100 + Money(50) = {100 + Money(50)}  （右侧的 __radd__ 被调用）")


def demo_接口协议与抽象基类() -> None:
    """第13章：接口、协议和抽象基类。"""
    from abc import ABC, abstractmethod

    print("== 鸭子类型：只要有需要的方法就行 ==")

    class Duck:
        def quack(self):
            return "嘎嘎"

    class Robot:
        def quack(self):
            return "哔哔"

    def make_speak(animal):
        return animal.quack()

    print(f"  Duck -> {make_speak(Duck())}")
    print(f"  Robot -> {make_speak(Robot())}  （没有继承任何基类也照样工作）")

    print("\n== Protocol：显式的结构化子类型 ==")
    from typing import Protocol, runtime_checkable

    @runtime_checkable
    class Quacker(Protocol):
        def quack(self) -> str: ...

    print(f"  isinstance(Duck(), Quacker) = {isinstance(Duck(), Quacker)}")
    print(f"  isinstance(Robot(), Quacker) = {isinstance(Robot(), Quacker)}")
    print(f"  isinstance(42, Quacker) = {isinstance(42, Quacker)}")

    print("\n== ABC：强制子类实现 ==")

    class Base(ABC):
        @abstractmethod
        def run(self):
            """子类必须实现。"""

    class Good(Base):
        def run(self):
            return "正常运行"

    print(f"  Good().run() = {Good().run()}")
    try:
        class Bad(Base):
            pass
        Bad()
    except TypeError as e:
        print(f"  未实现抽象方法时: {type(e).__name__}: {e}")

    print("\n== 注册式子类（Virtual Subclass）==")
    from abc import ABCMeta

    class Widget(metaclass=ABCMeta):
        pass

    class MyWidget(Widget):
        pass

    Widget.register(MyWidget)
    print(f"  issubclass(MyWidget, Widget) = {issubclass(MyWidget, Widget)}")

    print("\n== collections.abc 的抽象基类 ==")
    import collections.abc as abc
    print(f"  isinstance([], abc.Sequence) = {isinstance([], abc.Sequence)}")
    print(f"  isinstance({{}}, abc.Mapping) = {isinstance({}, abc.Mapping)}")
    print(f"  isinstance([1], abc.Iterable) = {isinstance([1], abc.Iterable)}")


def demo_继承的取舍() -> None:
    """第14章：继承——瑕瑜互见。"""
    print("== 组合优于继承 ==")

    class Engine:
        def start(self):
            return "引擎启动"

    class ElectricEngine(Engine):
        def start(self):
            return "电机启动"

    class Car:
        def __init__(self, engine: Engine):
            self.engine = engine   # 组合

        def start(self):
            return f"{self.engine.start()}，汽车出发"

    print(f"  燃油车: {Car(Engine()).start()}")
    print(f"  电动车: {Car(ElectricEngine()).start()}  （换引擎即可，无需改 Car）")

    print("\n== mixin 混入：把能力拆成小类 ==")

    class JsonMixin:
        def to_json(self) -> str:
            import json
            return json.dumps(self.__dict__, ensure_ascii=False)

    class TimestampedMixin:
        def stamp(self):
            import datetime
            return datetime.datetime.now().isoformat(timespec="seconds")

    class User(JsonMixin, TimestampedMixin):
        def __init__(self, name):
            self.name = name

    u = User("观测者")
    print(f"  to_json: {u.to_json()}")
    print(f"  stamp: {u.stamp()}")
    print(f"  MRO: {[c.__name__ for c in User.__mro__]}")

    print("\n== super() 的正确用法 ==")

    class Base:
        def __init__(self, a):
            self.a = a

        def hello(self):
            return "Base"

    class Mixin:
        def hello(self):
            return "Mixin+" + super().hello()

    class Child(Mixin, Base):
        def __init__(self, a, b):
            super().__init__(a)
            self.b = b

        def hello(self):
            return "Child+" + super().hello()

    print(f"  {Child(1, 2).hello()}  （MRO 决定调用顺序）")

    print("\n== 何时不该继承 ==")
    print("  · 只是想复用几个方法 -> 用组合或 mixin")
    print("  · 只是想改一个已有类的行为 -> 猴子补丁（但要小心）")
    print("  · 需要多态且层次稳定 -> 才考虑继承")


def demo_类型提示进阶() -> None:
    """第15章：类型提示进阶（泛型、自引用、协议、TypeVar）。"""
    from typing import Generic, TypeVar, Callable, Optional, Iterable, Iterator
    from collections.abc import Sequence

    print("== 泛型类 ==")
    T = TypeVar("T")

    class Stack(Generic[T]):
        def __init__(self):
            self._items: list[T] = []

        def push(self, item: T) -> None:
            self._items.append(item)

        def pop(self) -> T:
            return self._items.pop()

        def peek(self) -> T:
            return self._items[-1]

        def __len__(self) -> int:
            return len(self._items)

    s: Stack[int] = Stack()
    s.push(1)
    s.push(2)
    print(f"  Stack[int] -> len={len(s)} peek={s.peek()} pop={s.pop()}")
    s2: Stack[str] = Stack()
    s2.push("a")
    print(f"  Stack[str] -> peek={s2.peek()}")

    print("\n== 自引用类型 ==")
    from typing import List, Optional

    class Node:
        def __init__(self, value: int, next_: Optional["Node"] = None):
            self.value = value
            self.next = next_

    n = Node(1, Node(2))
    print(f"  {n.value} -> {n.next.value} -> {n.next.next}")

    print("\n== 参数化 Protocol ==")
    from typing import Protocol

    class Comparable(Protocol):
        def __lt__(self, other: object) -> bool: ...

    def smallest(items: Sequence[Comparable]) -> Comparable:
        return min(items)

    print(f"  smallest([3,1,2]) = {smallest([3, 1, 2])}")

    print("\n== 静态检查的价值 ==")
    print("  类型提示 + mypy 能在运行前发现 many 类错误：")
    print("    def f(x: int) -> int: return x + 'a'   # mypy 直接报错")


# ============================================================== 第四部分 控制流
def demo_with_match_else() -> None:
    """第18章：with、match 和 else 块。"""
    print("== with 语句 ==")
    import tempfile, os
    from contextlib import contextmanager

    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "a.txt")
        with open(p, "w", encoding="utf-8") as f:
            f.write("hello")
        with open(p, encoding="utf-8") as f:
            print(f"  读到: {f.read()}")

    print("\n== 自定义上下文管理器（@contextmanager）==")

    @contextmanager
    def timer(label):
        import time
        t0 = time.perf_counter()
        print(f"  [{label}] 开始")
        try:
            yield "资源"
        finally:
            print(f"  [{label}] 结束，耗时 {time.perf_counter()-t0:.4f}s")

    with timer("任务A") as res:
        print(f"  拿到资源: {res}")

    print("\n== match 语句 ==")

    def http_status(code):
        match code:
            case 200:
                return "成功"
            case 301 | 302:
                return "重定向"
            case 404:
                return "未找到"
            case 400 | 401 | 403:
                return "客户端错误"
            case _:
                return "其它"

    for c in (200, 302, 404, 401, 500):
        print(f"  {c} -> {http_status(c)}")

    print("\n== 结构化模式匹配 ==")

    def describe_point(p):
        match p:
            case (0, 0):
                return "原点"
            case (x, 0):
                return f"x 轴上的点 x={x}"
            case (0, y):
                return f"y 轴上的点 y={y}"
            case (x, y) if x == y:
                return f"对角线上的点 ({x},{y})"
            case (x, y):
                return f"普通点 ({x},{y})"

    for p in [(0, 0), (3, 0), (0, 4), (2, 2), (1, 5)]:
        print(f"  {p} -> {describe_point(p)}")

    print("\n== 对象的模式匹配 ==")

    class Command:
        def __init__(self, name, **kw):
            self.name = name
            self.kw = kw

    def run(cmd):
        match cmd:
            case Command(name="quit"):
                return "退出"
            case Command(name="go", direction=d):
                return f"向 {d} 移动"
            case Command(name="go"):
                return "缺少方向"
            case _:
                return f"未知命令 {cmd.name}"

    for c in [Command("quit"), Command("go", direction="north"), Command("go"), Command("fly")]:
        print(f"  {c.name} -> {run(c)}")


def demo_并发模型() -> None:
    """第19章：Python 并发模型。"""
    import time
    import threading
    from concurrent.futures import ThreadPoolExecutor

    print("== 三种并发方式对比 ==")

    def io_task(n):
        time.sleep(0.1)
        return n

    def cpu_task(n):
        t0 = time.perf_counter()
        while time.perf_counter() - t0 < 0.1:
            pass
        return n

    def bench(name, fn, tasks, runner):
        t0 = time.perf_counter()
        runner(fn, tasks)
        return time.perf_counter() - t0

    tasks = list(range(8))

    def seq(fn, tasks):
        for t in tasks:
            fn(t)

    def threads(fn, tasks):
        with ThreadPoolExecutor(max_workers=8) as ex:
            list(ex.map(fn, tasks))

    print(f"  IO 任务 - 串行: {bench('io', io_task, tasks, seq):.2f}s")
    print(f"  IO 任务 - 线程: {bench('io', io_task, tasks, threads):.2f}s  （IO 等待时释放 GIL）")
    print(f"  CPU 任务 - 线程: {bench('cpu', cpu_task, tasks, threads):.2f}s  （受 GIL 限制，不加速）")

    print("\n== 线程安全 ==")
    counter = {"n": 0}
    lock = threading.Lock()

    def worker():
        for _ in range(10000):
            with lock:
                counter["n"] += 1

    ts = [threading.Thread(target=worker) for _ in range(4)]
    for t in ts:
        t.start()
    for t in ts:
        t.join()
    print(f"  4 线程加锁后计数 = {counter['n']}")

    print("\n== asyncio：单线程事件循环 ==")
    import asyncio

    async def worker_async(n):
        await asyncio.sleep(0.1)
        return n

    async def main_async():
        t0 = time.perf_counter()
        results = await asyncio.gather(*(worker_async(i) for i in range(8)))
        return results, time.perf_counter() - t0

    results, elapsed = asyncio.run(main_async())
    print(f"  asyncio 8 个 IO 任务耗时 {elapsed:.2f}s -> {results}")


def demo_并发执行器() -> None:
    """第20章：并发执行器。"""
    from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor, as_completed

    print("== ThreadPoolExecutor：submit / map / as_completed ==")

    def work(n):
        import time
        time.sleep(0.05)
        return n * n

    with ThreadPoolExecutor(max_workers=4) as ex:
        fut = ex.submit(work, 5)
        print(f"  submit 返回 Future: done={fut.done()}")
        print(f"  fut.result() = {fut.result()}")

    with ThreadPoolExecutor(max_workers=4) as ex:
        results = list(ex.map(work, range(5)))
    print(f"  map 结果: {results}")

    with ThreadPoolExecutor(max_workers=4) as ex:
        futures = [ex.submit(work, i) for i in range(5)]
        for f in as_completed(futures):
            print(f"  as_completed -> {f.result()}")

    print("\n== 异常处理：Future 里的异常 ==")

    def risky(n):
        if n == 2:
            raise ValueError("出错了")
        return n

    with ThreadPoolExecutor(max_workers=2) as ex:
        for f in as_completed([ex.submit(risky, i) for i in range(4)]):
            try:
                print(f"  -> {f.result()}")
            except Exception as e:
                print(f"  -> 捕获: {type(e).__name__}: {e}")

    print("\n== 进程池：真正的并行 ==")
    import os
    print(f"  CPU 核心数: {os.cpu_count()}")


def demo_异步编程() -> None:
    """第21章：异步编程。"""
    import asyncio
    import time

    print("== async / await 基本用法 ==")

    async def fetch(name, delay):
        await asyncio.sleep(delay)
        return f"{name} 完成"

    async def main():
        t0 = time.perf_counter()
        results = await asyncio.gather(
            fetch("任务A", 0.15),
            fetch("任务B", 0.10),
            fetch("任务C", 0.05),
        )
        elapsed = time.perf_counter() - t0
        return results, elapsed

    results, elapsed = asyncio.run(main())
    print(f"  结果: {results}")
    print(f"  总耗时 {elapsed:.2f}s（并发执行，而非 0.30s 串行）")

    print("\n== Task 与取消 ==")

    async def slow():
        await asyncio.sleep(10)
        return "永远不会返回"

    async def main_cancel():
        task = asyncio.create_task(slow())
        await asyncio.sleep(0.05)
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            return "任务已被取消"

    print(f"  {asyncio.run(main_cancel())}")

    print("\n== 超时控制 ==")

    async def with_timeout():
        try:
            await asyncio.wait_for(asyncio.sleep(5), timeout=0.2)
        except asyncio.TimeoutError:
            return "超时退出"

    print(f"  {asyncio.run(with_timeout())}")

    print("\n== 异步迭代器 ==")

    async def aiter_range(n):
        for i in range(n):
            await asyncio.sleep(0.01)
            yield i

    async def consume():
        out = []
        async for v in aiter_range(3):
            out.append(v)
        return out

    print(f"  async for 结果: {asyncio.run(consume())}")


# ============================================================== 第五部分 元编程
def demo_属性描述符() -> None:
    """第23章：属性描述符。"""
    print("== 描述符协议：__get__ / __set__ / __set_name__ ==")

    class NonNegative:
        """校验非负数的描述符。"""

        def __set_name__(self, owner, name):
            self.name = name

        def __get__(self, obj, objtype=None):
            if obj is None:
                return self
            return obj.__dict__[self.name]

        def __set__(self, obj, value):
            if value < 0:
                raise ValueError(f"{self.name} 不能为负")
            obj.__dict__[self.name] = value

    class Product:
        price = NonNegative()
        discount = NonNegative()

        def __init__(self, price, discount=0):
            self.price = price
            self.discount = discount

    p = Product(99, 0.2)
    print(f"  p.price = {p.price}, p.discount = {p.discount}")
    try:
        p.price = -1
    except ValueError as e:
        print(f"  赋值非法: {e}")

    print("\n== 只读属性 ==")

    class Celsius:
        def __init__(self, value=0.0):
            self._celsius = value

        def __get__(self, obj, objtype=None):
            if obj is None:
                return self
            return self._celsius

        def __set__(self, obj, value):
            raise AttributeError("温度是只读的")

    class Weather:
        temp = Celsius(25.0)

    w = Weather()
    print(f"  w.temp = {w.temp}")
    try:
        w.temp = 30
    except AttributeError as e:
        print(f"  赋值报错: {e}")

    print("\n== @property 也能实现描述符 ==")

    class Rectangle:
        def __init__(self, w, h):
            self._w, self._h = w, h

        @property
        def area(self):
            return self._w * self._h

        @area.setter
        def area(self, value):
            self._w = value / self._h

    r = Rectangle(3, 4)
    print(f"  r.area = {r.area}")
    r.area = 12
    print(f"  设置 area=12 后 r._w = {r._w}")


def demo_类元编程() -> None:
    """第24章：类元编程。"""
    print("== __init_subclass__ 自动登记子类 ==")

    registry = {}

    class Plugin:
        def __init_subclass__(cls, **kwargs):
            super().__init_subclass__(**kwargs)
            registry[cls.__name__] = cls

        def run(self):
            raise NotImplementedError

    class ReaderPlugin(Plugin):
        def run(self):
            return "读取中"

    class WriterPlugin(Plugin):
        def run(self):
            return "写入中"

    print(f"  注册表: {list(registry)}")
    for name, cls in registry.items():
        print(f"  {name}.run() = {cls().run()}")

    print("\n== __set_name__ 自动注入 ==")

    class Field:
        def __set_name__(self, owner, name):
            self.name = "_" + name

        def __get__(self, obj, objtype=None):
            if obj is None:
                return self
            return obj.__dict__.get(self.name)

        def __set__(self, obj, value):
            obj.__dict__[self.name] = value

    class User:
        name = Field()

    u = User()
    u.name = "观测者"
    print(f"  u.name = {u.name}（实际存到 {list(u.__dict__)}）")

    print("\n== 类装饰器 ==")

    def add_repr(cls):
        cls.__repr__ = lambda self: f"<{cls.__name__} {self.__dict__}>"
        return cls

    @add_repr
    class Thing:
        def __init__(self, x):
            self.x = x

    print(f"  {Thing(5)}")

    print("\n== 动态创建类 ==")
    Dynamic = type("Dynamic", (object,), {"hello": lambda self: "hello"})
    print(f"  type() 创建: {Dynamic()} -> {Dynamic().hello()}")
    print(f"  MRO: {[c.__name__ for c in Dynamic.__mro__]}")

    print("\n== 枚举 ==")
    from enum import Enum, auto

    class Color(Enum):
        RED = auto()
        GREEN = auto()
        BLUE = auto()

    print(f"  Color.RED = {Color.RED}, value={Color.RED.value}")
    print(f"  列表: {list(Color)}")


# ============================================================== 主流程
def main() -> None:
    cover(
        "3",
        BOOK,
        AUTHOR,
        "写出让 Python 程序员点头的 Python：不是语法大全，而是一套「地道写法」的判断标准。",
        [
            "第一部分 数据结构（第1~6章）：丰富的序列 / 字典和集合 / Unicode文本和字节序列 / 数据类构建器 / 对象引用、可变性和垃圾回收",
            "第二部分 函数即对象（第7~10章）：从对象到函数 / 函数中的类型提示 / 装饰器和闭包 / 使用一等函数实现设计模式",
            "第三部分 类和协议（第11~16章）：鸭子类型简史 / 序列的特殊方法 / 接口、协议和抽象基类 / 继承：瑕瑜互见 / 类型提示进阶 / 运算符重载",
            "第四部分 控制流（第17~21章）：控制流进阶 / with、match和else块 / Python并发模型 / 并发执行器 / 异步编程",
            "第五部分 元编程（第22~24章）：动态特性 / 属性描述符 / 类元编程",
        ],
    )

    part("第一部分  数据结构（第1~6章）")
    section("知识地图")
    points([
        "第1章 Pythonic 风格：写法要像 Python、算法复杂度、PEP 8、类型提示",
        "第2章 丰富的序列：切片、解包、列表推导、生成器、矩阵、排序",
        "第3章 字典和集合：dict 合并运算符、defaultdict、Counter、__missing__、命名元组",
        "第4章 Unicode文本和字节序列：str/bytes、编码解码、乱码处理",
        "第5章 数据类构建器：dataclass、field、frozen、__post_init__",
        "第6章 对象引用、可变性与垃圾回收：共享引用陷阱、copy vs deepcopy、弱引用",
    ])
    demo("丰富的序列（第2章）", demo_丰富的序列)
    demo("字典和集合（第3章）", demo_字典与集合)
    demo("Unicode 文本和字节序列（第4章）", demo_文本与字节)
    demo("数据类构建器（第5章）", demo_数据类构建器)
    demo("对象引用、可变性与垃圾回收（第6章）", demo_引用与垃圾回收)

    part("第二部分  函数即对象（第7~10章）")
    section("知识地图")
    points([
        "第7章 从对象到函数：函数是对象、可调用对象、函数与方法、collections.abc",
        "第8章 函数中的类型提示：基本标注、Optional/Union、Callable、泛型",
        "第9章 装饰器和闭包：闭包实现、装饰器原理、functools.wraps、带参装饰器、装饰器作用于方法",
        "第10章 使用一等函数实现设计模式：函数式、partial、singledispatch、闭包式策略",
    ])
    demo("函数中的类型提示（第8章）", demo_类型提示)
    demo("装饰器和闭包（第9章）", demo_装饰器与闭包)
    demo("用一等函数实现设计模式（第10章）", demo_一等函数与设计模式)

    part("第三部分  类和协议（第11~16章）")
    section("知识地图")
    points([
        "第11章 鸭子类型简史：Python 从鸭子类型起步，ABC 是后来的补充",
        "第12章 序列的特殊方法：__len__ / __getitem__ / __add__、反射方法、就地运算符",
        "第13章 接口、协议和抽象基类：鸭子类型、Protocol、ABC、注册式子类",
        "第14章 继承：瑕瑜互见：组合优于继承、mixin、super() 的正确用法",
        "第15章 类型提示进阶：泛型、自引用类型、参数化 Protocol、静态检查",
        "第16章 运算符重载：不要滥用、Python 的运算协议、如何自造 DSL",
    ])
    demo("序列的特殊方法（第12章）", demo_序列的特殊方法)
    demo("接口、协议和抽象基类（第13章）", demo_接口协议与抽象基类)
    demo("继承的取舍（第14章）", demo_继承的取舍)
    demo("类型提示进阶（第15章）", demo_类型提示进阶)

    part("第四部分  控制流（第17~21章）")
    section("知识地图")
    points([
        "第17章 控制流进阶：PEP 8 的代码风格、局部变量、全局变量、闭包",
        "第18章 with、match和else块：上下文管理器、match 语句、else 块的价值",
        "第19章 Python并发模型：线程、进程、asyncio 的取舍，GIL 的真相",
        "第20章 并发执行器：ThreadPoolExecutor / ProcessPoolExecutor、Future、as_completed",
        "第21章 异步编程：async/await、事件循环、Task、取消、超时、异步迭代器",
    ])
    demo("with、match 和 else 块（第18章）", demo_with_match_else)
    demo("Python 并发模型（第19章）", demo_并发模型)
    demo("并发执行器（第20章）", demo_并发执行器)
    demo("异步编程（第21章）", demo_异步编程)

    part("第五部分  元编程（第22~24章）")
    section("知识地图")
    points([
        "第22章 动态特性：鸭子类型的来源、__getattr__、动态属性",
        "第23章 属性描述符：描述符协议、__get__/__set__/__set_name__、只读属性",
        "第24章 类元编程：__init_subclass__、类装饰器、type() 动态建类、Enum",
    ])
    demo("属性描述符（第23章）", demo_属性描述符)
    demo("类元编程（第24章）", demo_类元编程)

    part("总结")
    section("这本书的核心主张")
    points([
        "Pythonic = 用语言本身最顺手的方式表达意图，而不是用其它语言的习惯硬套。",
        "「鸭子类型」是 Python 的起点：先问「对象能不能做这件事」，再问「它是不是某个类的子类」。",
        "组合优于继承，mixin 优于深继承树；super() 是 MRO 的入口，不是万能调用。",
        "函数是一等对象：策略、回调、装饰器、多分发，都应该优先用函数 + 闭包表达。",
        "协议优先于继承：只要实现约定的方法，就能加入协作。",
        "并发三选一：线程（IO 多）、进程（CPU 多）、asyncio（IO 极高并发）。",
    ])
    note(
        "阅读建议：\n"
        "· 第1~6章是「手感」，每天读一点，比一次读完有效；\n"
        "· 第13章（协议）和第14章（继承）是全书价值观所在，值得逐字读；\n"
        "· 第19~21章（并发）建议配合本书《Effective Python》第7章一起看。\n"
        "· 每读完一章，回头把本程序里对应的示例改写一遍，是最高效的吸收方式。"
    )
    takeaway([
        "写代码前先想「Python 怎么写最顺」，而不是「怎么用 Python 实现我熟悉的那个语言」。",
        "数据结构的默认选择：有序可重复用 list，键值用 dict，去重与集合运算用 set，不可变快照用 tuple。",
        "现代写法要记熟：f-string、:= 海象、dict 合并 |、dataclass、枚举、match、zoneinfo。",
        "避免可变默认参数（def f(x=[])，改用 None）、避免在循环里用 += 建列表（改用推导式）。",
        "描述符是「属性 + 行为」的复用机制，比在每个类里重复写 @property 更省事。",
        "当你不确定该用什么时，先写最直白的版本，再考虑抽象——这本书的很多建议都是「先简单后讲究」。",
    ])


if __name__ == "__main__":
    main()
