# -*- coding: utf-8 -*-
"""Python书籍内容总结4 —— 《Effective Python（第2版）》内容总结。

对应书籍
--------
书名：《Effective Python：编写高质量Python代码的90个有效方法（原书第2版）》
作者：[美] 布雷特·斯拉特金（Brett Slatkin），译者 蔡 Huang
结构：10 章 90 条（Item 1 ~ Item 90）

运行方式
--------
    python Python书籍内容总结4.py

说明
----
这本书是「条目式」参考书，90 条建议互不依赖、可以单条查阅。
本程序把 90 条按原书十章完整列出（供速查），并对其中最核心的条目给出
可运行的「反例 vs 正例」对照代码。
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

BOOK = "Effective Python：编写高质量Python代码的90个有效方法（原书第2版）"
AUTHOR = "[美] 布雷特·斯拉特金（译者 蔡 Huang）"


def _cpu_square_sum(n: int) -> int:
    """CPU 密集型任务。

    定义在模块级别：Windows 的 spawn 方式要求进程池任务可被 pickle，
    局部函数无法序列化。
    """
    return sum(i * i for i in range(n))


def fetch_price(symbol: str) -> float:
    """真实场景里这会发起网络请求；测试时用 Mock 替换掉。"""
    raise RuntimeError("真实网络调用，不应在测试中触发")


# ============================================================== 90 条清单
ITEMS: list[tuple[str, list[str]]] = [
    ("第1章 培养Pythonic思维", [
        "第1条 查询自己使用的Python版本",
        "第2条 遵循PEP 8风格指南",
        "第3条 了解bytes与str的区别",
        "第4条 用支持插值的f-string取代C风格的格式字符串与str.format方法",
        "第5条 用辅助函数取代复杂的表达式",
        "第6条 把数据结构直接拆分到多个变量里，不要专门通过下标访问",
        "第7条 尽量用enumerate取代range",
        "第8条 用zip函数同时遍历两个迭代器",
        "第9条 不要在for与while循环后面写else块",
        "第10条 用赋值表达式减少重复代码",
    ]),
    ("第2章 列表与字典", [
        "第11条 学会对序列做切片",
        "第12条 不要在切片里同时指定起止下标与步进",
        "第13条 通过带星号的unpacking操作来捕获多个元素，不要用切片",
        "第14条 用sort方法的key参数来表示复杂的排序逻辑",
        "第15条 不要过分依赖给字典添加条目时所用的顺序",
        "第16条 用get处理键不在字典中的情况，不要使用in与KeyError",
        "第17条 用defaultdict处理内部状态中缺失的元素，而不要用setdefault",
        "第18条 学会利用__missing__构造依赖键的默认值",
    ]),
    ("第3章 函数", [
        "第19条 不要把函数返回的多个数值拆分到三个以上的变量中",
        "第20条 遇到意外状况时应该抛出异常，不要返回None",
        "第21条 了解如何在闭包里面使用外围作用域中的变量",
        "第22条 用数量可变的位置参数给函数设计清晰的参数列表",
        "第23条 用关键字参数来表示可选的行为",
        "第24条 用None和docstring来描述默认值会变的参数",
        "第25条 用只能以关键字指定和只能按位置传入的参数来设计清晰的参数列表",
        "第26条 用functools.wraps定义函数修饰器",
    ]),
    ("第4章 推导与生成", [
        "第27条 用列表推导取代map与filter",
        "第28条 控制推导逻辑的子表达式不要超过两个",
        "第29条 用赋值表达式消除推导中的重复代码",
        "第30条 不要让函数直接返回列表，应该让它逐个生成列表里的值",
        "第31条 谨慎地迭代函数所收到的参数",
        "第32条 考虑用生成器表达式改写数据量较大的列表推导",
        "第33条 通过yield from把多个生成器连起来用",
        "第34条 不要用send给生成器注入数据",
        "第35条 不要通过throw变换生成器的状态",
        "第36条 考虑用itertools拼装迭代器与生成器",
    ]),
    ("第5章 类与接口", [
        "第37条 用组合起来的类来实现多层结构，不要用嵌套的内置类型",
        "第38条 让简单的接口接受函数，而不是类的实例",
        "第39条 通过@classmethod多态来构造同一体系中的各类对象",
        "第40条 通过super初始化超类",
        "第41条 考虑用mix-in类来表示可组合的功能",
        "第42条 优先考虑用public属性表示应受保护的数据，不要用private属性表示",
        "第43条 自定义的容器类型应该从collections.abc继承",
    ]),
    ("第6章 元类与属性", [
        "第44条 用纯属性与修饰器取代旧式的setter与getter方法",
        "第45条 考虑用@property实现新的属性访问逻辑，不要急着重构原有的代码",
        "第46条 用描述符来改写需要复用的@property方法",
        "第47条 针对惰性属性使用__getattr__、__getattribute__及__setattr__",
        "第48条 用__init_subclass__验证子类写得是否正确",
        "第49条 用__init_subclass__记录现有的子类",
        "第50条 用__set_name__给类属性加注解",
        "第51条 优先考虑通过类修饰器来提供可组合的扩充功能，不要使用元类",
    ]),
    ("第7章 并发与并行", [
        "第52条 用subprocess管理子进程",
        "第53条 可以用线程执行阻塞式I/O，但不要用它做并行计算",
        "第54条 利用Lock防止多个线程争用同一份数据",
        "第55条 用Queue来协调各线程之间的工作进度",
        "第56条 学会判断什么场合必须做并发",
        "第57条 不要在每次fan-out时都新建一批Thread实例",
        "第58条 学会正确地重构代码，以便用Queue做并发",
        "第59条 如果必须用线程做并发，那就考虑通过ThreadPoolExecutor实现",
        "第60条 用协程实现高并发的I/O",
        "第61条 学会用asyncio改写那些通过线程实现的I/O",
        "第62条 结合线程与协程，将代码顺利迁移到asyncio",
        "第63条 让asyncio的事件循环保持畅通，以便进一步提升程序的响应能力",
        "第64条 考虑用concurrent.futures实现真正的并行计算",
    ]),
    ("第8章 稳定与性能", [
        "第65条 合理利用try/except/else/finally结构中的每个代码块",
        "第66条 考虑用contextlib和with语句来改写可复用的try/finally代码",
        "第67条 用datetime模块处理本地时间，不要用time模块",
        "第68条 用copyreg实现可靠的pickle操作",
        "第69条 在需要准确计算的场合，用decimal表示相应的数值",
        "第70条 先分析性能，然后再优化",
        "第71条 优先考虑用deque实现生产者-消费者队列",
        "第72条 考虑用bisect搜索已排序的序列",
        "第73条 学会使用heapq制作优先级队列",
        "第74条 考虑用memoryview与bytearray来实现无须拷贝的bytes操作",
    ]),
    ("第9章 测试与调试", [
        "第75条 通过repr字符串输出调试信息",
        "第76条 在TestCase子类里验证相关的行为",
        "第77条 把测试前、后的准备与清理逻辑写在setUp、tearDown、setUpModule与tearDownModule中，以防用例之间互相干扰",
        "第78条 用Mock来模拟受测代码所依赖的复杂函数",
        "第79条 把受测代码所依赖的系统封装起来，以便于模拟和测试",
        "第80条 考虑用pdb做交互调试",
        "第81条 用tracemalloc来掌握内存的使用与泄漏情况",
    ]),
    ("第10章 协作开发", [
        "第82条 学会寻找由其他Python开发者所构建的模块",
        "第83条 用虚拟环境隔离项目，并重建依赖关系",
        "第84条 每一个函数、类与模块都要写docstring",
        "第85条 用包来安排模块，以提供稳固的API",
        "第86条 考虑用模块级别的代码配置不同的部署环境",
        "第87条 为自编的模块定义根异常，让调用者能够专门处理与此API有关的异常",
        "第88条 用适当的方式打破循环依赖关系",
        "第89条 重构时考虑通过warnings提醒开发者API已经发生变化",
        "第90条 考虑通过typing做静态分析，以消除bug",
    ]),
]


# ============================================================== 条目示例
def demo_条3_条4_条6_条7_条8() -> None:
    """第3、4、6、7、8条：bytes与str、f-string、解包、enumerate、zip。"""
    print("== 第3条 bytes 与 str ==")
    s = "中文"
    b = s.encode("utf-8")
    print(f"  str 长度 {len(s)}，bytes 长度 {len(b)}")
    print(f"  bytes + bytes 可以，str + str 可以，但 {'bytes 与 str 不能直接相加'}")

    print("\n== 第4条 f-string ==")
    name, price = "流畅的Python", 99.0
    print(f"  f-string: {name} 售价 {price:.2f} 元")
    print(f"  调试用: {name!r}  {price=}")
    print(f"  多行: {name + ' ' + '第2版'}")

    print("\n== 第6条 解包，而不是下标 ==")
    item = ("流畅的Python", "卢西亚诺", 99.0)
    title, author, price = item
    print(f"  解包后: title={title}, author={author}, price={price}")

    print("\n== 第7条 enumerate 取代 range ==")
    names = ["a", "b", "c"]
    for i, n in enumerate(names, 1):
        print(f"  {i}. {n}")

    print("\n== 第8条 zip 同时遍历 ==")
    scores = [92, 78, 85]
    for n, sc in zip(names, scores):
        print(f"  {n}: {sc}")
    print(f"  zip(strict=True) 可检查长度不等: ", end="")
    try:
        list(zip([1, 2], [1, 2, 3], strict=True))
    except ValueError as e:
        print(f"ValueError: {e}")


def demo_条9_条10_条11_条13() -> None:
    """第9、10、11、13条：不要写 for-else、海象赋值、切片、解包。"""
    print("== 第9条 不要在 for/while 后面写 else ==")
    print("  for-else 的 else 在「没有被 break」时执行，极易误读；建议改用标志变量或函数返回。")

    print("\n== 第10条 赋值表达式（海象 :=）==")
    data = ["a", "b", "c", "d"]
    chunk_size = 2
    chunks = []
    for i in range(0, len(data), chunk_size):
        if chunk := data[i:i + chunk_size]:
            chunks.append(chunk)
    print(f"  分块结果: {chunks}")

    print("\n== 第11条 切片 ==")
    seq = list(range(10))
    print(f"  seq[2:5] = {seq[2:5]}")
    print(f"  seq[:3] = {seq[:3]}")
    print(f"  seq[-3:] = {seq[-3:]}")
    print(f"  seq[::2] = {seq[::2]}")

    print("\n== 第13条 带星号解包 ==")
    head, *middle, tail = seq
    print(f"  head={head} middle={middle} tail={tail}")

    first, *rest = "Python"
    print(f"  字符串解包: first={first!r} rest={rest}")


def demo_条14_条16_条17_条18() -> None:
    """第14、16、17、18条：排序key、dict.get、defaultdict、__missing__。"""
    print("== 第14条 sort 的 key 参数 ==")
    users = [
        {"name": "张三", "age": 25},
        {"name": "李四", "age": 40},
        {"name": "王五", "age": 18},
    ]
    print(f"  按年龄: {[u['name'] for u in sorted(users, key=lambda u: u['age'])]}")
    print(f"  按姓名: {[u['name'] for u in sorted(users, key=lambda u: u['name'])]}")

    print("\n== 第16条 用 get 处理缺失键 ==")
    d = {"a": 1}
    print(f"  d.get('b', 0) = {d.get('b', 0)}  （不用 'b' in d 再取值）")
    print(f"  d.get('a') = {d.get('a')}")

    print("\n== 第17条 defaultdict 而不是 setdefault ==")
    from collections import defaultdict
    dd = defaultdict(list)
    dd["x"].append(1)
    print(f"  defaultdict: {dict(dd)}")
    print("  setdefault 的坑：即使键已存在也会求值 []，浪费且语义不清")

    print("\n== 第18条 __missing__ ==")

    class DefaultGet(dict):
        def __missing__(self, key):
            return 0

    dg = DefaultGet(a=1)
    print(f"  dg['a'] = {dg['a']}")
    print(f"  dg['zzz'] = {dg['zzz']}  （触发 __missing__）")


def demo_条19_条20_条22_条25_条26() -> None:
    """第19、20、22、25、26条：返回值数量、异常、可变位置参数、仅关键字参数、wraps。"""
    print("== 第19条 不要拆到三个以上变量 ==")
    print("  超过三个返回值时，改用具名元组 / dataclass / 结构体，可读性更好。")

    print("\n== 第20条 出异常而不是返回 None ==")

    def parse(text):
        if not text:
            raise ValueError("空输入")
        return int(text)

    try:
        parse("")
    except ValueError as e:
        print(f"  捕获: {e}")

    print("\n== 第22条 可变数量位置参数 ==")

    def sum_all(*args):
        return sum(args)

    print(f"  sum_all(1,2,3) = {sum_all(1, 2, 3)}")
    print(f"  sum_all() = {sum_all()}")

    print("\n== 第25条 仅关键字参数 ==")

    def format_price(amount, *, currency="CNY", decimals=2):
        return f"{amount:.{decimals}f} {currency}"

    print(f"  {format_price(99)}")
    print(f"  {format_price(99, currency='USD', decimals=1)}")
    try:
        format_price(99, "USD")
    except TypeError as e:
        print(f"  位置传入报错: {e}")

    print("\n== 第26条 functools.wraps ==")
    from functools import wraps

    def my_decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            return func(*args, **kwargs)
        return wrapper

    @my_decorator
    def documented():
        """这是原始 docstring。"""
        return 1

    print(f"  __name__ = {documented.__name__}")
    print(f"  __doc__  = {documented.__doc__}")


def demo_条27_条28_条30_条31_条32_条33() -> None:
    """第27、28、30、31、32、33条：推导式、生成器、itertools、yield from。"""
    print("== 第27条 列表推导取代 map/filter ==")
    nums = [1, 2, 3, 4, 5]
    print(f"  推导: {[x * 2 for x in nums]}")
    print(f"  map/filter: {list(map(lambda x: x * 2, filter(lambda x: x > 2, nums)))}")

    print("\n== 第28条 推导式里的子表达式不要超过两个 ==")
    print("  嵌套太深时改写成 for 循环，可读性更重要。")

    print("\n== 第30条 让函数逐个产出而不是返回列表 ==")

    def read_chunks(stream, size):
        while True:
            chunk = stream.read(size)
            if not chunk:
                return
            yield chunk

    import io
    stream = io.StringIO("abcdefghij")
    print(f"  读到的块: {list(read_chunks(stream, 3))}")

    print("\n== 第31条 谨慎地迭代函数收到的参数 ==")
    print("  直接遍历入参列表，调用方后续修改会影响你；先做一次拷贝或转成元组。")

    print("\n== 第32条 生成器表达式 ==")
    gen = (x * x for x in range(1000000))
    print(f"  生成器不占内存，取前 5 个: {list(next(gen) for _ in range(5))}")

    print("\n== 第33条 yield from ==")

    def chain(*iterables):
        for it in iterables:
            yield from it

    print(f"  chain([1,2],[3,4],[5]) = {list(chain([1,2],[3,4],[5]))}")

    print("\n== 第36条 itertools 拼装迭代器 ==")
    import itertools
    data = [1, 2, 3, 4, 5]
    print(f"  accumulate: {list(itertools.accumulate(data))}")
    print(f"  groupby: {[list(g) for _, g in itertools.groupby('aabbbc')]}")
    print(f"  zip_longest: {list(itertools.zip_longest('ab', '123'))}")
    print(f"  combinations: {list(itertools.combinations('abc', 2))}")


def demo_条37_条40_条41_条43() -> None:
    """第37、40、41、43条：组合、多继承super、mixin、collections.abc。"""
    print("== 第37条 组合优于嵌套内置类型 ==")

    class Node:
        def __init__(self, value):
            self.value = value
            self.children = []

    tree = Node(1)
    tree.children.append(Node(2))
    print(f"  树根={tree.value} 子节点数={len(tree.children)}")

    print("\n== 第40条 通过 super 初始化超类 ==")

    class Base:
        def __init__(self, a):
            self.a = a
            print(f"    Base.__init__({a})")

    class Child(Base):
        def __init__(self, a, b):
            super().__init__(a)
            self.b = b
            print(f"    Child.__init__({a}, {b})")

    Child(1, 2)

    print("\n== 第41条 mixin 组合功能 ==")

    class JsonMixin:
        def to_json(self):
            import json
            return json.dumps(self.__dict__, ensure_ascii=False)

    class NamedMixin:
        def __init__(self, name):
            self.name = name

    class User(NamedMixin, JsonMixin):
        pass

    u = User("观测者")
    print(f"  {u.to_json()}  MRO={[c.__name__ for c in User.__mro__]}")

    print("\n== 第43条 自定义容器继承 collections.abc ==")
    import collections.abc as abc

    class MyList(abc.Sequence):
        def __init__(self, data):
            self._data = list(data)

        def __getitem__(self, i):
            return self._data[i]

        def __len__(self):
            return len(self._data)

    ml = MyList([1, 2, 3])
    print(f"  isinstance(ml, abc.Sequence) = {isinstance(ml, abc.Sequence)}")
    print(f"  支持 in / 索引: {2 in ml}, ml[1] = {ml[1]}")


def demo_条44_条45_条46_条48_条49_条50() -> None:
    """第44~50条：属性、property、描述符、__init_subclass__、__set_name__。"""
    print("== 第44/45条 @property 与纯属性 ==")

    class Product:
        def __init__(self, price):
            self._price = price

        @property
        def price(self):
            return self._price

        @price.setter
        def price(self, value):
            if value < 0:
                raise ValueError("价格不能为负")
            self._price = value

    p = Product(99)
    print(f"  p.price = {p.price}")
    p.price = 120
    print(f"  改后 p.price = {p.price}")

    print("\n== 第46条 描述符复用 @property ==")

    class NonNegative:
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

    class Account:
        balance = NonNegative()

    a = Account()
    a.balance = 100
    print(f"  a.balance = {a.balance}")
    try:
        a.balance = -1
    except ValueError as e:
        print(f"  {e}")

    print("\n== 第48/49条 __init_subclass__ ==")
    registry = {}

    class Base:
        def __init_subclass__(cls, **kwargs):
            super().__init_subclass__(**kwargs)
            if not hasattr(cls, "name"):
                raise TypeError("子类必须定义 name")
            registry[cls.__name__] = cls

    class Good(Base):
        name = "good"

    print(f"  注册表: {list(registry)}")
    try:
        class Bad(Base):
            pass
    except TypeError as e:
        print(f"  校验生效: {e}")

    print("\n== 第50条 __set_name__ ==")

    class Field:
        def __set_name__(self, owner, name):
            self.private = "_" + name

    class Model:
        title = Field()

    print(f"  Model.title 的存储名: {Model.title.private}")


def demo_条52_条54_条55_条57_条59_条64() -> None:
    """第52、54、55、57、59、64条：subprocess、Lock、Queue、线程池、进程池。"""
    import subprocess
    import threading
    import time
    from queue import Queue
    from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor

    print("== 第52条 用 subprocess 管理子进程 ==")
    out = subprocess.run(
        [sys.executable, "-c", "print('hello from subprocess')"],
        capture_output=True, text=True, check=True,
    )
    print(f"  stdout: {out.stdout.strip()}")
    print(f"  一定要用列表传参（不用 shell=True 除非必要）")

    print("\n== 第54条 Lock 防止数据争用 ==")
    counter = {"n": 0}
    lock = threading.Lock()

    def worker():
        for _ in range(5000):
            with lock:
                counter["n"] += 1

    ts = [threading.Thread(target=worker) for _ in range(4)]
    for t in ts:
        t.start()
    for t in ts:
        t.join()
    print(f"  结果 = {counter['n']}（期望 20000）")

    print("\n== 第55条 用 Queue 协调线程 ==")
    q: Queue = Queue()
    results = []

    def producer():
        for i in range(5):
            q.put(i * i)

    def consumer():
        for _ in range(5):
            results.append(q.get())

    p_t = threading.Thread(target=producer)
    c_t = threading.Thread(target=consumer)
    p_t.start(); c_t.start(); p_t.join(); c_t.join()
    print(f"  消费到的结果: {sorted(results)}")

    print("\n== 第57/59条 不要每次 fan-out 新建 Thread，用线程池 ==")
    def task(n):
        time.sleep(0.02)
        return n

    with ThreadPoolExecutor(max_workers=4) as ex:
        print(f"  线程池结果: {list(ex.map(task, range(6)))}")

    print("\n== 第64条 concurrent.futures 做真正的并行 ==")
    with ProcessPoolExecutor(max_workers=4) as ex:
        print(f"  进程池结果: {list(ex.map(_cpu_square_sum, [100000] * 4))}")
    print("  进程池注意：被调函数必须可 pickle（不能是 lambda 或局部函数）")


def demo_条65_条66_条69_条71_条72_条73() -> None:
    """第65、66、69、71、72、73条：try/except/else/finally、contextlib、decimal、deque、bisect、heapq。"""
    import decimal
    from collections import deque
    from contextlib import contextmanager
    import bisect
    import heapq

    print("== 第65条 合理利用 try/except/else/finally ==")

    def f(x):
        try:
            r = 1 / x
        except ZeroDivisionError:
            return "除零"
        else:
            return f"结果是 {r}"   # else 只在没有异常时执行
        finally:
            pass

    print(f"  f(2)  = {f(2)}")
    print(f"  f(0)  = {f(0)}")

    print("\n== 第66条 contextlib 复用 try/finally ==")

    @contextmanager
    def timer():
        import time
        t0 = time.perf_counter()
        try:
            yield
        finally:
            print(f"  耗时 {time.perf_counter()-t0:.4f}s")

    with timer():
        sum(range(100000))

    print("\n== 第69条 需要精确计算时用 decimal ==")
    print(f"  0.1 + 0.2 = {0.1 + 0.2}")
    print(f"  Decimal('0.1') + Decimal('0.2') = {decimal.Decimal('0.1') + decimal.Decimal('0.2')}")
    print(f"  Decimal('0.1') * 3 = {decimal.Decimal('0.1') * 3}")

    print("\n== 第71条 deque 实现生产者-消费者队列 ==")
    dq = deque(maxlen=3)
    for i in range(5):
        dq.append(i)
    print(f"  maxlen=3 时: {list(dq)}  （满了自动丢最旧的）")
    print(f"  队首: {dq[0]}, 队尾: {dq[-1]}")
    print(f"  popleft: {dq.popleft()} -> {list(dq)}")

    print("\n== 第72条 bisect 搜索有序序列 ==")
    data = [1, 3, 5, 7, 9, 11]
    print(f"  bisect_left(data, 7) = {bisect.bisect_left(data, 7)}")
    print(f"  bisect_right(data, 7) = {bisect.bisect_right(data, 7)}")

    print("\n== 第73条 heapq 优先级队列 ==")
    h = [5, 1, 8, 3]
    heapq.heapify(h)
    print(f"  堆: {h}")
    print(f"  heappop: {heapq.heappop(h)} -> {h}")
    heapq.heappush(h, 0)
    print(f"  push 0 后: {h}")
    print(f"  nsmallest(2, [5,1,8,3,9]) = {heapq.nsmallest(2, [5,1,8,3,9])}")


def demo_条75_条76_条77_条78_条81() -> None:
    """第75、76、77、78、81条：repr、unittest、setUp/tearDown、Mock、tracemalloc。"""
    import unittest
    from unittest import mock
    import tracemalloc

    print("== 第75条 用 repr 输出调试信息 ==")

    class Book:
        def __init__(self, t):
            self.t = t

        def __repr__(self):
            return f"Book({self.t!r})"

    b = Book("流畅的Python")
    print(f"  str: {b}")
    print(f"  repr: {b!r}")

    print("\n== 第76/77条 unittest 与 setUp / tearDown ==")

    class TestBook(unittest.TestCase):
        def setUp(self):
            self.book = Book("测试书")
            self.calls = []

        def tearDown(self):
            self.calls.clear()

        def test_repr(self):
            self.assertEqual(repr(self.book), "Book('测试书')")
            self.calls.append("t1")

        def test_setUp_isolated(self):
            self.assertIsNotNone(self.book)

    suite = unittest.TestLoader().loadTestsFromTestCase(TestBook)
    result = unittest.TextTestRunner(verbosity=1, stream=sys.stdout).run(suite)
    print(f"  用例数 {result.testsRun}，成功: {result.wasSuccessful()}")

    print("\n== 第78条 用 Mock 模拟复杂依赖 ==")

    # mock.patch 的目标必须是模块级属性；用 sys.modules[__name__] 兼容直接运行与被导入两种情况
    with mock.patch.object(sys.modules[__name__], "fetch_price", return_value=42.0) as m:
        print(f"  mock 返回: {fetch_price('AAPL')}")
        print(f"  调用记录: {m.call_args}")

    print("\n== 第81条 tracemalloc 观察内存 ==")
    tracemalloc.start()
    base = tracemalloc.get_traced_memory()[0]
    data = [str(i) for i in range(10000)]
    current = tracemalloc.get_traced_memory()[0]
    snapshot = tracemalloc.take_snapshot()
    tracemalloc.stop()
    print(f"  分配 1 万个字符串后净增约 {(current - base)/1024:.1f} KiB")
    top = snapshot.statistics("lineno")[:2]
    for stat in top:
        print(f"  {stat}")


def demo_条84_条87_条89_条90() -> None:
    """第84、87、89、90条：docstring、根异常、warnings、typing。"""
    print("== 第84条 每个函数/类/模块都写 docstring ==")

    def calculate_discount(price, rate):
        """计算折扣后的价格。

        Args:
            price: 原价，必须大于 0。
            rate: 折扣率，0 表示不打折，0.2 表示减 20%。

        Returns:
            折扣后的价格，保留两位小数。

        Raises:
            ValueError: 当 price 非正数时抛出。
        """
        if price <= 0:
            raise ValueError("price 必须为正数")
        return round(price * (1 - rate), 2)

    print(f"  {calculate_discount.__doc__.splitlines()[0]}")
    print(f"  结果: {calculate_discount(100, 0.2)}")

    print("\n== 第87条 为模块定义根异常 ==")

    class MyLibError(Exception):
        """本库所有异常的根类。"""

    class ConfigError(MyLibError):
        """配置相关错误。"""

    try:
        raise ConfigError("配置文件缺少 api_key")
    except MyLibError as e:
        print(f"  用根异常统一捕获: {type(e).__name__}: {e}")

    print("\n== 第89条 用 warnings 提醒 API 变化 ==")
    import warnings

    def old_api(x):
        warnings.warn("old_api 已废弃，请改用 new_api", DeprecationWarning, stacklevel=2)
        return x * 2

    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        print(f"  返回: {old_api(3)}")
        for w in caught:
            print(f"  警告: {w.category.__name__}: {w.message}")

    print("\n== 第90条 用 typing 做静态分析 ==")
    from typing import Optional

    def parse(raw: str) -> Optional[int]:
        """把字符串转成 int，失败返回 None。"""
        try:
            return int(raw)
        except ValueError:
            return None

    print(f"  parse('42') = {parse('42')}")
    print(f"  parse('x')  = {parse('x')}")
    print("  配合 mypy / pyright 可在运行前发现大量类型错误")


def demo_条23_条24_条29_条38_条39() -> None:
    """第23、24、29、38、39条：关键字参数、None默认值、赋值表达式、函数式接口、classmethod多态。"""
    print("== 第23/24条 关键字参数与 None 默认值 ==")

    def connect(host, port=5432, *, timeout=5.0, retries=3):
        """连接数据库。

        Args:
            host: 主机地址。
            port: 端口，默认 5432。
            timeout: 超时秒数，默认会变化，故用 None + docstring 描述。
            retries: 重试次数。
        """
        return dict(host=host, port=port, timeout=timeout, retries=retries)

    print(f"  {connect('db.local', timeout=1.5)}")

    print("\n== 第29条 赋值表达式消除重复 ==")
    names = ["张三", "李四", "王五", "赵六"]
    result = [n for n in names if (ln := len(n)) > 2]
    print(f"  结果: {result}")

    print("\n== 第38条 简单的接口接受函数而不是类的实例 ==")

    def apply_transform(text, transform):
        return transform(text)

    print(f"  传函数: {apply_transform('abc', str.upper)}")

    class Upper:
        def __call__(self, text):
            return text.upper()

    print(f"  传可调用对象: {apply_transform('abc', Upper())}")

    print("\n== 第39条 @classmethod 多态构造 ==")

    class Encoder:
        def __init__(self, payload):
            self.payload = payload

        @classmethod
        def from_bytes(cls, raw):
            print("    走 from_bytes")
            return cls(raw.decode("utf-8"))

        @classmethod
        def from_json(cls, raw):
            import json
            print("    走 from_json")
            return cls(json.loads(raw))

    e1 = Encoder.from_bytes("hello".encode("utf-8"))
    e2 = Encoder.from_json('{"a": 1}')
    print(f"  e1.payload={e1.payload!r} e2.payload={e2.payload!r}")


# ============================================================== 主流程
def main() -> None:
    cover(
        "4",
        BOOK,
        AUTHOR,
        "90 条可以单独查阅的实战条目：从「写得像 Python」到「写得像生产代码」。",
        [
            "第1章 培养Pythonic思维（条1~10）：版本、PEP 8、bytes与str、f-string、解包、enumerate、zip、赋值表达式",
            "第2章 列表与字典（条11~18）：切片、解包捕获、排序key、字典顺序、get、defaultdict、__missing__",
            "第3章 函数（条19~26）：返回值数量、抛异常、闭包、可变位置参数、关键字参数、仅关键字参数、functools.wraps",
            "第4章 推导与生成（条27~36）：列表推导、生成器、itertools、yield from",
            "第5章 类与接口（条37~43）：组合优于嵌套、函数式接口、classmethod多态、super、mixin、collections.abc",
            "第6章 元类与属性（条44~51）：property、描述符、__getattr__、__init_subclass__、__set_name__、类装饰器",
            "第7章 并发与并行（条52~64）：subprocess、Lock、Queue、线程池、协程、asyncio、进程池",
            "第8章 稳定与性能（条65~74）：try/except/else/finally、contextlib、datetime、copyreg、decimal、deque、bisect、heapq、memoryview",
            "第9章 测试与调试（条75~81）：repr、unittest、setUp/tearDown、Mock、pdb、tracemalloc",
            "第10章 协作开发（条82~90）：找模块、虚拟环境、docstring、包结构、根异常、循环依赖、warnings、typing",
        ],
    )

    part("第1章  培养Pythonic思维（条1~10）")
    points([
        "条1 查自己用的 Python 版本：不同版本的语法/标准库差异很大，先确认目标版本。",
        "条2 遵循 PEP 8：缩进4空格、命名风格统一、每行不超79字符——自动格式化工具能省一半心思。",
        "条3 bytes 与 str 的区别：str 是字符序列，bytes 是字节序列；两者不能混用，编码要显式。",
        "条4 f-string：比 % 和 str.format 都简洁，且支持 = 调试、!r 转换、嵌套引号。",
        "条5 复杂表达式抽成辅助函数：让代码读起来像一句话。",
        "条6 解包代替下标：a, b, c = triple 比 triple[0], triple[1] 清晰得多。",
        "条7 enumerate 取代 range(len(...))：同时拿到下标和值。",
        "条8 zip 同时遍历多个迭代器：长度不等时用 strict=True 提前暴露问题。",
        "条9 不要在 for/while 后面写 else：这个 else 语义反直觉，容易读错。",
        "条10 赋值表达式（:=）：在推导式里避免重复计算。",
    ])
    demo("条3/4/6/7/8：bytes、f-string、解包、enumerate、zip", demo_条3_条4_条6_条7_条8)
    demo("条9/10/11/13：for-else、海象、切片、解包", demo_条9_条10_条11_条13)

    part("第2章  列表与字典（条11~18）")
    points([
        "条11 善用切片：取子序列比循环下标快也清楚。",
        "条12 切片里不要同时给起止和步进——可读性差，等价写法往往更简单。",
        "条13 带星号解包捕获多个元素：head, *middle, tail = seq。",
        "条14 排序逻辑放 key 参数，不要写多趟 if-else。",
        "条15 不要依赖字典插入顺序做逻辑判断——顺序是实现细节。",
        "条16 用 get 处理缺失键，别用 in + 索引（两次查找且易抛 KeyError）。",
        "条17 defaultdict 处理「内部状态缺失的元素」，不要用 setdefault（它总会求值）。",
        "条18 用 __missing__ 构造依赖键的默认值。",
    ])
    demo("条14/16/17/18：排序 key、get、defaultdict、__missing__", demo_条14_条16_条17_条18)

    part("第3章  函数（条19~26）")
    points([
        "条19 不要把返回值拆到三个以上变量——用具名元组或 dataclass。",
        "条20 遇到意外就抛异常，不要返回 None 让调用方猜。",
        "条21 了解闭包里如何用外围变量：nonlocal 才能重新绑定外层名字。",
        "条22 用 *args 设计清晰的位置参数列表。",
        "条23 用关键字参数表达「可选行为」。",
        "条24 默认值会变的参数用 None + docstring 描述。",
        "条25 用仅关键字 / 仅位置参数划分接口职责。",
        "条26 装饰器一定用 functools.wraps。",
    ])
    demo("条19/20/22/25/26：异常、*args、仅关键字参数、wraps", demo_条19_条20_条22_条25_条26)
    demo("条23/24/29/38/39：关键字参数、海象、函数式接口、classmethod多态", demo_条23_条24_条29_条38_条39)

    part("第4章  推导与生成（条27~36）")
    points([
        "条27 列表推导取代 map/filter：更短且不创建中间列表。",
        "条28 推导式里的子表达式不要超过两个——超过就写循环。",
        "条29 用赋值表达式消除推导中的重复计算。",
        "条30 不要让函数直接返回列表，逐个生成（生成器）更省内存。",
        "条31 谨慎迭代函数收到的参数：调用方可能在你遍历时改它。",
        "条32 大数据量用生成器表达式。",
        "条33 yield from 把多个生成器连起来。",
        "条34/35 不要用 send / throw 操作生成器内部状态——可读性太差。",
        "条36 用 itertools 拼装迭代器：accumulate / groupby / zip_longest / combinations。",
    ])
    demo("条27/28/30/31/32/33：推导式、生成器、yield from", demo_条27_条28_条30_条31_条32_条33)

    part("第5章  类与接口（条37~43）")
    points([
        "条37 用组合起来的类实现多层结构，不要嵌套内置类型。",
        "条38 简单的接口接受函数，而不是类的实例（可调用对象也行）。",
        "条39 用 @classmethod 多态在同一体系里构造不同对象。",
        "条40 通过 super() 初始化超类，不要直接写父类名。",
        "条41 用 mix-in 类表示可组合的功能。",
        "条42 优先用 public 属性表示「应受保护」的数据，不要真用 private。",
        "条43 自定义容器类型从 collections.abc 继承，白拿全套 mixin 方法。",
    ])
    demo("条37/40/41/43：组合、super、mixin、collections.abc", demo_条37_条40_条41_条43)

    part("第6章  元类与属性（条44~51）")
    points([
        "条44 用纯属性与装饰器取代旧式 getter/setter。",
        "条45 @property 用于新的属性访问逻辑，不要急着重构老代码。",
        "条46 用描述符改写需要复用的 @property。",
        "条47 惰性属性用 __getattr__ / __getattribute__ / __setattr__。",
        "条48 __init_subclass__ 验证子类是否正确。",
        "条49 __init_subclass__ 记录已有子类（插件注册表）。",
        "条50 用 __set_name__ 给类属性加注解。",
        "条51 优先用类装饰器提供可组合的扩充功能，不要用元类。",
    ])
    demo("条44~50：property、描述符、__init_subclass__、__set_name__", demo_条44_条45_条46_条48_条49_条50)

    part("第7章  并发与并行（条52~64）")
    points([
        "条52 用 subprocess 管理子进程；参数用列表传，别无脑 shell=True。",
        "条53 线程适合阻塞式 I/O，不适合并行计算（GIL）。",
        "条54 用 Lock 防止多线程争用同一份数据。",
        "条55 用 Queue 协调各线程的工作进度。",
        "条56 学会判断什么场合必须做并发——先测量，再上并发。",
        "条57 不要每次 fan-out 都新建一批 Thread 实例。",
        "条58 正确重构代码以便用 Queue 做并发。",
        "条59 必须用线程时优先 ThreadPoolExecutor。",
        "条60/61 协程做高并发 I/O，用 asyncio 改写线程版 I/O。",
        "条62 线程与协程的渐进迁移路径。",
        "条63 让事件循环保持畅通。",
        "条64 用 concurrent.futures 做真正的并行计算。",
    ])
    demo("条52/54/55/57/59/64：subprocess、Lock、Queue、线程池、进程池", demo_条52_条54_条55_条57_条59_条64)

    part("第8章  稳定与性能（条65~74）")
    points([
        "条65 合理利用 try/except/else/finally 的每一块——else 只在无异常时执行。",
        "条66 用 contextlib 和 with 改写可复用的 try/finally。",
        "条67 本地时间用 datetime 模块，不要用 time。",
        "条68 用 copyreg 实现可靠的 pickle。",
        "条69 需要准确计算时用 decimal，别用 float。",
        "条70 先分析性能，再优化——别凭感觉优化。",
        "条71 优先用 deque 做生产者-消费者队列。",
        "条72 用 bisect 搜索有序序列。",
        "条73 用 heapq 制作优先级队列。",
        "条74 用 memoryview 与 bytearray 做无拷贝的 bytes 操作。",
    ])
    demo("条65/66/69/71/72/73：try-else、contextlib、decimal、deque、bisect、heapq", demo_条65_条66_条69_条71_条72_条73)

    part("第9章  测试与调试（条75~81）")
    points([
        "条75 通过 repr 输出调试信息——比 str 更能暴露问题。",
        "条76 在 TestCase 子类里验证行为。",
        "条77 用 setUp / tearDown / setUpModule / tearDownModule 隔离用例。",
        "条78 用 Mock 模拟受测代码依赖的复杂函数。",
        "条79 把受测代码依赖的系统封装起来，便于模拟与测试。",
        "条80 交互调试用 pdb。",
        "条81 用 tracemalloc 掌握内存使用与泄漏。",
    ])
    demo("条75/76/77/78/81：repr、unittest、Mock、tracemalloc", demo_条75_条76_条77_条78_条81)

    part("第10章  协作开发（条82~90）")
    points([
        "条82 学会寻找别人造好的轮子（PyPI）。",
        "条83 用虚拟环境隔离项目依赖。",
        "条84 每个函数、类、模块都写 docstring。",
        "条85 用包组织模块，提供稳固的 API。",
        "条86 用模块级代码配置不同部署环境。",
        "条87 为自编模块定义根异常。",
        "条88 用恰当方式打破循环依赖。",
        "条89 重构时用 warnings 提醒 API 变化。",
        "条90 用 typing 做静态分析以消除 bug。",
    ])
    demo("条84/87/89/90：docstring、根异常、warnings、typing", demo_条84_条87_条89_条90)

    part("附录  90 条速查表")
    section("完整条目索引（按原书十章）")
    for chapter, items in ITEMS:
        console.print(f"  [bold magenta]{chapter}[/]")
        for it in items:
            console.print(f"      [dim]·[/] {it}")
    console.print()

    part("总结")
    section("这本书的使用方式")
    points([
        "它是参考书不是教程：不要从头读，用的时候按主题翻对应条目。",
        "条目的形态统一是「问题 → 原因 → 正确做法 → 举例」，可以直接照抄进 code review 清单。",
        "条 26、40、43、63、84、90 是被提及频率最高的「元条目」：它们决定的是习惯。",
    ])
    note(
        "落地建议：把这 90 条中与你当前项目相关的部分抽成一份 CHECKLIST.md，\n"
        "在 code review 时逐条对照——这本书的价值不在读完，而在变成团队约定。"
    )
    takeaway([
        "写 Python 要有 Python 的味道：f-string、解包、enumerate/zip、推导式、生成器，优先用语言提供的工具。",
        "异常要抛出来（条20），默认值会变就用 None（条24），装饰器必须 wraps（条26）。",
        "类和接口遵循「组合 > 继承 > mixin > 元类」的优先级（条37/41/51）。",
        "并发前先测量（条56/70）：IO 用线程或协程，CPU 用进程，队列用 Queue 或 deque。",
        "稳定性来自结构：try/except/else/finally 各司其职（条65），contextlib 复用（条66），datetime 管时区（条67）。",
        "工程化三件套：unittest 锁行为（条76）、Mock 隔离依赖（条78）、typing 提前发现错误（条90）。",
        "协作层的底线：每个模块有 docstring、每个包有根异常、每次重构用 warnings 通知调用方（条84/87/89）。",
    ])


if __name__ == "__main__":
    main()
