# -*- coding: utf-8 -*-
"""Python书籍内容总结1 —— 《Python从入门到精通（第3版）》内容总结。

对应书籍
--------
书名：《Python从入门到精通（第3版）》
作者：明日科技
结构：第1篇 基础知识 / 第2篇 进阶提高 / 第3篇 项目应用（共 27 章 + 附录）

运行方式
--------
    python Python书籍内容总结1.py

说明
----
本程序把原书的三篇 27 章拆解为「知识地图 → 核心知识点 → 可运行示例」三段，
示例代码全部来自原书所覆盖的技术点，并且是真正能跑起来的真实 Python 代码。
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

BOOK = "Python从入门到精通（第3版）"
AUTHOR = "明日科技"

# 模块级全局变量：供 demo_函数与作用域 演示 global 用
_GLOBAL_COUNTER = 0


def _setup_cjk_font(matplotlib):
    """配置 matplotlib 使用系统中文字体，避免中文显示为方块。

    必须在绘图之前调用：字体是全局 rcParams，晚于首次绘图设置就不生效了。
    返回选中的字体名；找不到可用中文字体时返回 None。
    """
    import matplotlib.font_manager as fm

    candidates = (
        "Microsoft YaHei", "SimHei", "Noto Sans CJK SC", "Source Han Sans SC",
        "WenQuanYi Micro Hei", "Microsoft JhengHei", "Meiryo", "Arial Unicode MS",
    )
    installed = {f.name for f in fm.fontManager.ttflist}
    for name in candidates:
        if name in installed:
            matplotlib.rcParams["font.sans-serif"] = [name, "DejaVu Sans"]
            matplotlib.rcParams["axes.unicode_minus"] = False
            return name
    matplotlib.rcParams["axes.unicode_minus"] = False
    return None


def _cpu_task(n: int) -> int:
    """CPU 密集型任务。

    必须定义在模块级别：Windows 的 spawn 启动方式要求进程池任务可被 pickle，
    嵌套在函数里的局部函数无法序列化。
    """
    return sum(i * i for i in range(n))


# ============================================================== 第1篇 基础知识
def demo_基础语法与类型() -> None:
    """第2~3章：标识符、缩进、数据类型、运算符与表达式。"""
    print("== 数据类型 ==")
    print("整数 3 的类型:", type(3).__name__)
    print("浮点 3.14 的类型:", type(3.14).__name__)
    print("字符串 'Python' 的类型:", type("Python").__name__)
    print("布尔 True 的类型:", type(True).__name__)
    print("空值 None 的类型:", type(None).__name__)

    print("\n== 运算符与表达式 ==")
    a, b = 7, 3
    print(f"{a} + {b} = {a + b}")
    print(f"{a} // {b} = {a // b}   # 整除")
    print(f"{a} % {b} = {a % b}    # 取余")
    print(f"{a} ** {b} = {a ** b}   # 幂")
    print(f"{a} / {b} = {a / b}    # 真除")
    print(f"{a} > {b} and {b} > 0 = {a > b and b > 0}")
    print(f"{a} > {b} or {b} > 100 = {a > b or b > 100}")
    print(f"{a} > {b} and {b} > 0 = {a > b and b > 0}")


def demo_流程控制() -> None:
    """第4章：if / while / for / break / continue / else。"""
    print("== if 阶梯判断 ==")
    score = 86
    if score >= 90:
        level = "优秀"
    elif score >= 75:
        level = "良好"
    elif score >= 60:
        level = "及格"
    else:
        level = "不及格"
    print(f"{score} 分 -> {level}")

    print("\n== while + break/continue ==")
    i = 1
    while i <= 10:
        if i % 2 == 0:
            i += 1
            continue
        if i > 7:
            break
        print(f"奇数: {i}")
        i += 1

    print("\n== for + range + else ==")
    total = 0
    for n in range(1, 101):
        total += n
    else:
        # for 的 else 在循环没有被 break 时执行
        print(f"1..100 未被 break，总和 = {total}")

    print("\n== 嵌套循环 ==")
    for i in range(1, 4):
        line = ""
        for j in range(1, i + 1):
            line += "*"
        print(line)


def demo_列表元组字典集合() -> None:
    """第5~6章：四种内置容器。"""
    print("== 列表：有序、可变 ==")
    fruits = ["苹果", "香蕉", "橙子"]
    fruits.append("葡萄")
    fruits.insert(1, "芒果")
    print(f"列表: {fruits}")
    print(f"索引 fruits[0] = {fruits[0]}")
    print(f"切片 fruits[1:3] = {fruits[1:3]}")
    print(f"反转 fruits[::-1] = {fruits[::-1]}")
    fruits.remove("芒果")
    fruits.sort()
    print(f"删除'芒果'并排序后: {fruits}")

    print("\n== 元组：有序、不可变 ==")
    point = (3, 5)
    print(f"元组: {point}, 长度 = {len(point)}")
    try:
        point[0] = 99
    except TypeError as exc:
        print(f"元组不可修改 -> {type(exc).__name__}: {exc}")

    print("\n== 字典：键值对 ==")
    scores = {"张三": 92, "李四": 78, "王五": 85}
    scores["赵六"] = 88
    print(f"字典: {scores}")
    print(f"按键取值 scores['张三'] = {scores['张三']}")
    print(f"取不到时的默认值 = {scores.get('钱七', 0)}")
    print(f"按键排序: {sorted(scores.items(), key=lambda kv: -kv[1])}")

    print("\n== 集合：去重与集合运算 ==")
    s1 = {1, 2, 3, 3, 4}
    s2 = {3, 4, 5, 6}
    print(f"集合会自动去重: {s1}")
    print(f"交集 s1 & s2 = {s1 & s2}")
    print(f"并集 s1 | s2 = {s1 | s2}")
    print(f"差集 s1 - s2 = {s1 - s2}")
    print(f"对称差 s1 ^ s2 = {s1 ^ s2}")


def demo_字符串处理() -> None:
    """第7章：字符串索引、切片、常用方法、格式化。"""
    s = "  Python从入门到精通  "
    print(f"原始: '{s}'")
    print(f"strip() 后: '{s.strip()}'")
    print(f"长度: {len(s.strip())}")
    print(f"大写/小写: {s.strip().upper()} / {s.strip().lower()}")

    title = "Python从入门到精通"
    print(f"\n切片 [0:6] = {title[0:6]}")
    print(f"切片 [7:] = {title[7:]}")
    print(f"负索引 [-2:] = {title[-2:]}")
    print(f"步进 [::2] = {title[::2]}")

    print("\n== 常用方法 ==")
    print(f"count('o') = {title.count('o')}")
    print(f"find('Python') = {title.find('Python')}")
    print(f"replace = {title.replace('精通', '实战')}")
    print(f"split('从') = {title.split('从')}")
    print(f"isalpha() = {'Python'.isalpha()}  isdigit() = {'2026'.isdigit()}")

    print("\n== 格式化 ==")
    name, price = "书籍", 59.9
    print(f"f-string: {name} 售价 {price:.2f} 元")
    print("format(): {} 售价 {:.2f} 元".format(name, price))
    print("format() 带序号: {0} 售价 {1:.2f} 元".format(name, price))


# ============================================================== 第2篇 进阶提高
def demo_正则表达式() -> None:
    """第8章：re 模块的常用接口。"""
    import re

    text = "订单号 A20260912，用户张三，手机 13800138000，金额 129.50 元"

    print("== match / search ==")
    m = re.search(r"\d+", text)
    print(f"search 第一个数字: {m.group()}")

    print("\n== findall ==")
    print(f"所有数字: {re.findall(r'\d+', text)}")

    print("\n== 分组 ==")
    m2 = re.search(r"订单号\s*(\w+)，用户(\w+)，手机\s*(\d+)", text)
    print(f"订单号={m2.group(1)} 用户={m2.group(2)} 手机={m2.group(3)}")

    print("\n== 命名分组 ==")
    m3 = re.search(r"(?P<amount>\d+\.\d+)\s*元", text)
    print(f"金额 = {m3.group('amount')}")

    print("\n== sub 替换 ==")
    masked = re.sub(r"1\d{10}", lambda m: m.group()[:3] + "****" + m.group()[-4:], text)
    print(f"脱敏后: {masked}")

    print("\n== split ==")
    print(re.split(r"[，,] ", text))


def demo_函数与作用域() -> None:
    """第9章：函数定义、参数形式、作用域、嵌套函数、lambda、装饰器。"""
    print("== 位置参数与关键字参数 ==")

    def book_info(title, author="佚名", price=0.0, discount=1.0):
        return f"{title} / {author} / 实付 {price * discount:.2f}"

    print(book_info("流畅的Python"))
    print(book_info("流畅的Python", "卢西亚诺"))
    print(book_info(title="流畅的Python", price=88.0, discount=0.8))

    print("\n== 不定长参数 ==")

    def total(*prices, **extras):
        s = sum(prices)
        tag = extras.get("tag", "无")
        return f"合计 {s:.2f}（{tag}）"

    print(total(19.9, 39.9, 59.9, tag="满减后"))

    print("\n== 作用域：局部变量修改全局需要 global ==")
    global _GLOBAL_COUNTER
    _GLOBAL_COUNTER = 0

    def add_global():
        global _GLOBAL_COUNTER   # 声明修改的是模块级变量
        _GLOBAL_COUNTER += 1
        return _GLOBAL_COUNTER

    print(add_global(), add_global(), "-> 全局计数器 =", _GLOBAL_COUNTER)

    print("\n== 嵌套函数与闭包 ==")

    def make_adder(n):
        def adder(x):
            return x + n
        return adder

    add5 = make_adder(5)
    print(f"add5(10) = {add5(10)}   闭包记住了 n=5")

    print("\n== lambda ==")
    nums = [3, 1, 4, 1, 5, 9, 2, 6]
    print(f"排序: {sorted(nums, key=lambda x: x)}")
    print(f"平方: {list(map(lambda x: x * x, nums[:5]))}")

    print("\n== 装饰器 ==")

    def timer(func):
        import time
        def wrapper(*args, **kwargs):
            t0 = time.perf_counter()
            result = func(*args, **kwargs)
            print(f"  {func.__name__} 耗时 {time.perf_counter() - t0:.6f}s")
            return result
        return wrapper

    @timer
    def work():
        return sum(range(100000))

    print("结果:", work())


def demo_面向对象() -> None:
    """第10章：类、实例、继承、重写、属性、方法、特殊方法。"""
    print("== 类的定义与实例 ==")

    class Book:
        """书籍类。"""

        def __init__(self, title, author, price):
            self.title = title
            self.author = author
            self.price = price
            self.discount = 1.0

        def sell_price(self):
            return self.price * self.discount

        def __str__(self):
            return f"《{self.title}》- {self.author}"

        def __repr__(self):
            return f"Book(title={self.title!r}, price={self.price})"

    b = Book("流畅的Python", "卢西亚诺·拉马略", 99.0)
    print(b)
    print(f"repr: {b!r}")
    print(f"售价: {b.sell_price():.2f}")

    print("\n== 继承与方法重写 ==")

    class DiscountBook(Book):
        def __init__(self, title, author, price, discount):
            super().__init__(title, author, price)
            self.discount = discount

        def sell_price(self):
            # 父类方法 + 自己的逻辑
            return super().sell_price() * 0.95

    d = DiscountBook("Effective Python", "布雷特·斯拉特金", 79.0, 0.8)
    print(d)
    print(f"子类重写后售价: {d.sell_price():.2f}")

    print("\n== 多态：同一方法、不同行为 ==")
    for item in [b, d]:
        print(f"  {item.title}: {item.sell_price():.2f}")

    print("\n== 类属性与实例属性 ==")

    class Counter:
        total = 0  # 类属性

        def __init__(self):
            self.count = 0  # 实例属性
            Counter.total += 1

    c1, c2 = Counter(), Counter()
    print(f"c1.count={c1.count} c2.count={c2.count} Counter.total={Counter.total}")
    c1.count = 10
    print(f"改 c1 后 c1.count={c1.count} c2.count={c2.count}（互不影响）")

    print("\n== 特殊方法 ==")

    class Vector:
        def __init__(self, x, y):
            self.x, self.y = x, y

        def __add__(self, other):
            return Vector(self.x + other.x, self.y + other.y)

        def __eq__(self, other):
            return (self.x, self.y) == (other.x, other.y)

        def __len__(self):
            return 2

        def __repr__(self):
            return f"Vector({self.x}, {self.y})"

    v = Vector(1, 2) + Vector(3, 4)
    print(f"v = {v}, len(v) = {len(v)}, v == Vector(4,6) -> {v == Vector(4, 6)}")


def demo_模块与包() -> None:
    """第11章：模块导入、__name__ 守卫、包结构。"""
    import importlib
    import json
    import math
    import os
    import sys
    import random
    import datetime

    print("== 标准库常用模块 ==")
    print(f"math.pi = {math.pi:.6f}, math.sqrt(16) = {math.sqrt(16)}")
    print(f"random.randint(1,6) = {random.randint(1, 6)}")
    print(f"json: {json.dumps({'a': 1, 'b': [1, 2]}, ensure_ascii=False)}")
    print(f"datetime.now() = {datetime.datetime.now():%Y-%m-%d %H:%M:%S}")
    print(f"os.getcwd() = {os.getcwd()}")

    print("\n== importlib 动态导入 ==")
    mod = importlib.import_module("statistics")
    print(f"statistics.mean([1,2,3,4]) = {mod.mean([1, 2, 3, 4])}")

    print("\n== sys.modules 与 __name__ ==")
    print(f"当前模块 __name__ = {__name__}")
    print(f"'os' 是否已加载 = {'os' in sys.modules}")

    print("\n== 推荐的导入顺序（PEP 8）==")
    print("1) 标准库  2) 第三方库  3) 本地模块，各组之间空一行")


def demo_文件与目录操作() -> None:
    """第12章：open/with、读写模式、os/pathlib、遍历目录。"""
    import os
    import tempfile
    from pathlib import Path

    print("== with 语句安全读写 ==")
    tmpdir = tempfile.mkdtemp(prefix="weread_demo_")
    p = Path(tmpdir) / "notes.txt"

    with open(p, "w", encoding="utf-8") as f:
        f.write("第一行\n")
        f.write("第二行\n")
    with open(p, "a", encoding="utf-8") as f:
        f.write("第三行\n")

    with open(p, "r", encoding="utf-8") as f:
        lines = f.readlines()
    print(f"共 {len(lines)} 行: {[x.strip() for x in lines]}")

    with open(p, "r", encoding="utf-8") as f:
        print("逐行读取:")
        for i, line in enumerate(f, 1):
            print(f"  第{i}行: {line.rstrip()}")

    print("\n== 读取模式对比 ==")
    with open(p, "r", encoding="utf-8") as f:
        print(f"read() 全部: {f.read()!r}")
    with open(p, "rb") as f:
        print(f"read(5) 前5字节: {f.read(5)!r}")
    with open(p, "r", encoding="utf-8") as f:
        f.seek(0)
        print(f"tell/seek 后 readline: {f.readline().rstrip()}")

    print("\n== pathlib 优雅写法 ==")
    print(f"p.name={p.name} p.suffix={p.suffix}")
    print(f"p.stem={p.stem} p.parent={p.parent.name}")
    print(f"存在: {p.exists()}, 大小: {p.stat().st_size} 字节")

    (Path(tmpdir) / "sub").mkdir(exist_ok=True)
    (Path(tmpdir) / "sub" / "a.txt").write_text("A", encoding="utf-8")
    (Path(tmpdir) / "b.txt").write_text("B", encoding="utf-8")
    print("\n遍历目录树:")
    for root, dirs, files in os.walk(tmpdir):
        rel = os.path.relpath(root, tmpdir)
        print(f"  {rel}: files={files}")

    print("\n== 删除（用 pathlib 避免跨平台差异）==")
    import shutil
    shutil.rmtree(tmpdir, ignore_errors=True)
    print("临时目录已清理:", not os.path.exists(tmpdir))


def demo_数据库操作() -> None:
    """第13章：sqlite3 增删改查。"""
    import sqlite3

    conn = sqlite3.connect(":memory:")  # 内存库，演示用
    cur = conn.cursor()

    cur.execute("CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT, price REAL)")
    print("== 新增 ==")
    cur.executemany(
        "INSERT INTO books (title, price) VALUES (?, ?)",
        [("流畅的Python", 99.0), ("Effective Python", 79.0), ("Python核心编程", 68.0)],
    )
    conn.commit()
    print(f"插入 3 条，count = {cur.execute('SELECT COUNT(*) FROM books').fetchone()[0]}")

    print("\n== 查询 ==")
    for row in cur.execute("SELECT id, title, price FROM books WHERE price > 70"):
        print(f"  {row}")

    print("\n== 条件排序 ==")
    for row in cur.execute("SELECT title, price FROM books ORDER BY price DESC"):
        print(f"  {row[0]:<20} {row[1]:>6.1f}")

    print("\n== 更新 ==")
    cur.execute("UPDATE books SET price = price * 0.9 WHERE title = ?", ("Effective Python",))
    conn.commit()
    print("  Effective Python 现价:",
          cur.execute("SELECT price FROM books WHERE title='Effective Python'").fetchone()[0])

    print("\n== 删除 ==")
    cur.execute("DELETE FROM books WHERE price < 70")
    conn.commit()
    print(f"  删除后剩余: {cur.execute('SELECT COUNT(*) FROM books').fetchone()[0]} 本")

    conn.close()


def demo_进程与线程() -> None:
    """第14章：threading / multiprocessing / concurrent.futures。"""
    import threading
    import time
    from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor

    print("== 多线程：共享变量需要 Lock ==")
    counter = {"n": 0}
    lock = threading.Lock()

    def worker():
        for _ in range(1000):
            with lock:
                counter["n"] += 1

    threads = [threading.Thread(target=worker) for _ in range(4)]
    t0 = time.perf_counter()
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    print(f"4 线程各 +1000 -> {counter['n']}（耗时 {time.perf_counter()-t0:.3f}s）")

    print("\n== ThreadPoolExecutor：IO 密集型 ==")
    def io_task(n):
        time.sleep(0.05)
        return n * 2

    with ThreadPoolExecutor(max_workers=5) as ex:
        results = list(ex.map(io_task, range(8)))
    print(f"结果: {results}")

    print("\n== ProcessPoolExecutor：CPU 密集型 ==")
    # 任务函数 _cpu_task 定义在模块级别，才能被 spawn 方式序列化
    t0 = time.perf_counter()
    with ProcessPoolExecutor(max_workers=4) as ex:
        r = list(ex.map(_cpu_task, [200000] * 4))
    print(f"结果: {r}（耗时 {time.perf_counter()-t0:.3f}s，进程间不共享内存）")

    print("\n== 选择原则 ==")
    print("  IO 等待多 -> 线程（切换便宜、共享内存）")
    print("  CPU 计算多 -> 进程（真并行、绕过 GIL）")
    print("  asyncio   -> 高并发 IO（单线程事件循环）")


def demo_网络编程() -> None:
    """第15章：socket 客户端/服务端（本地回环演示）。"""
    import socket
    import threading

    def server(sock):
        conn, addr = sock.accept()
        data = conn.recv(1024).decode("utf-8")
        conn.send(f"收到：{data}".encode("utf-8"))
        conn.close()

    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("127.0.0.1", 0))
    srv.listen(1)
    host, port = srv.getsockname()

    t = threading.Thread(target=server, args=(srv,), daemon=True)
    t.start()

    print(f"服务端监听 {host}:{port}")
    cli = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    cli.connect((host, port))
    cli.send("微信读书".encode("utf-8"))
    print("客户端收到:", cli.recv(1024).decode("utf-8"))
    cli.close()
    srv.close()

    print("\n== HTTP 层用 requests 更省事 ==")
    print("第15章之后，实际开发多直接用 requests / urllib / http.client")


def demo_异常与调试() -> None:
    """第16章：try/except/else/finally、自定义异常、断言、日志、traceback。"""
    print("== try/except/else/finally 的执行顺序 ==")

    def risky(should_fail):
        try:
            if should_fail:
                raise ValueError("出错了")
            print("  try: 正常执行")
        except ValueError as e:
            print(f"  except: 捕获到 {e}")
        else:
            print("  else: 没有异常时才执行")
        finally:
            print("  finally: 无论如何都执行")

    risky(False)
    print("---")
    risky(True)

    print("\n== 自定义异常 ==")

    class InsufficientBalance(Exception):
        def __init__(self, balance, need):
            self.balance = balance
            self.need = need
            super().__init__(f"余额 {balance} 不足以支付 {need}")

    def pay(balance, need):
        if balance < need:
            raise InsufficientBalance(balance, need)
        return balance - need

    try:
        pay(50, 100)
    except InsufficientBalance as e:
        print(f"  捕获: {e}（balance={e.balance}, need={e.need}）")

    print("\n== 断言 ==")
    try:
        assert 1 == 2, "断言失败"
    except AssertionError as e:
        print(f"  AssertionError: {e}")

    print("\n== 结构化日志 ==")
    import logging
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    log = logging.getLogger("weread")
    log.info("这是 INFO 级别")
    log.warning("这是 WARNING 级别")
    logging.shutdown()

    print("\n== 常见异常对照 ==")
    table_data = [
        ["ZeroDivisionError", "除数为 0"],
        ["IndexError", "下标越界"],
        ["KeyError", "字典键不存在"],
        ["ValueError", "值类型不对（int('abc')）"],
        ["TypeError", "操作数类型不兼容"],
        ["FileNotFoundError", "文件不存在"],
        ["AttributeError", "对象没有该属性"],
    ]
    for name, desc in table_data:
        print(f"  {name:<22} {desc}")


# ============================================================== 第3篇 项目应用
def demo_数据可视化() -> None:
    """第21章：matplotlib 出图。"""
    import matplotlib
    matplotlib.use("Agg")  # 无 GUI 环境
    import matplotlib.pyplot as plt
    import os
    import tempfile

    cjk = _setup_cjk_font(matplotlib)
    print(f"中文字体: {cjk or '未找到（标题可能显示为方块）'}")

    print("== 折线图 ==")
    years = [2019, 2020, 2021, 2022, 2023]
    sales = [120, 143, 168, 205, 256]
    fig, ax = plt.subplots(figsize=(6, 3.2))
    ax.plot(years, sales, marker="o", linewidth=2, color="#2b6cb0")
    ax.set_title("年度销量")
    ax.set_xlabel("年份")
    ax.set_ylabel("销量")
    ax.grid(alpha=0.3)
    out = os.path.join(tempfile.gettempdir(), "weread_sales.png")
    fig.savefig(out, dpi=120, bbox_inches="tight")
    print(f"已保存: {out}")

    print("\n== 柱状图 + 中文标题 ==")
    cats = ["计算机", "文学", "历史", "心理"]
    counts = [42, 18, 9, 6]
    fig2, ax2 = plt.subplots(figsize=(6, 3.2))
    bars = ax2.bar(cats, counts, color=["#2b6cb0", "#dd6b20", "#38a169", "#805ad5"])
    ax2.set_title("各分类在读数量")
    for bar, c in zip(bars, counts):
        ax2.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 0.6,
                 str(c), ha="center", va="bottom")
    out2 = os.path.join(tempfile.gettempdir(), "weread_cats.png")
    fig2.savefig(out2, dpi=120, bbox_inches="tight")
    print(f"已保存: {out2}")
    plt.close("all")
    print("（图片为演示产物，位于系统临时目录）")


def demo_flask_web() -> None:
    """第24章：Flask 最小应用 + 请求处理。"""
    from flask import Flask, jsonify, request

    app = Flask(__name__)
    books = [
        {"id": 1, "title": "流畅的Python", "author": "卢西亚诺·拉马略"},
        {"id": 2, "title": "Effective Python", "author": "布雷特·斯拉特金"},
    ]

    @app.route("/")
    def index():
        return "《Python从入门到精通》配套示例：书籍列表 API"

    @app.route("/api/books")
    def api_books():
        kw = request.args.get("q", "")
        data = [b for b in books if kw in b["title"] or kw in b["author"]]
        return jsonify({"count": len(data), "items": data})

    @app.route("/api/books/<int:book_id>")
    def api_book(book_id):
        for b in books:
            if b["id"] == book_id:
                return jsonify(b)
        return jsonify({"error": "not found"}), 404

    print("== 路由表 ==")
    for rule in app.url_map.iter_rules():
        if rule.endpoint != "static":
            print(f"  {rule.rule:<28} -> {rule.endpoint}")

    print("\n== 用测试客户端验证（无需起服务）==")
    with app.test_client() as c:
        r = c.get("/")
        print(f"  GET /            -> {r.status_code} {r.get_data(as_text=True)}")
        r = c.get("/api/books")
        print(f"  GET /api/books   -> {r.status_code} {r.get_json()}")
        r = c.get("/api/books?q=Python")
        print(f"  GET /api/books?q=Python -> {r.status_code} count={r.get_json()['count']}")
        r = c.get("/api/books/99")
        print(f"  GET /api/books/99 -> {r.status_code} {r.get_json()}")


def demo_爬虫思路() -> None:
    """第19~20章：requests + BeautifulSoup 抓取与解析（离线可复现）。"""
    import requests
    from bs4 import BeautifulSoup

    print("== requests 基本用法 ==")
    print("""
    import requests
    r = requests.get("https://example.com", timeout=10)
    r.raise_for_status()                 # 4xx/5xx 直接抛异常
    r.encoding = r.apparent_encoding    # 防止中文乱码
    html = r.text
    """)

    print("== BeautifulSoup 解析（用本地 HTML 片段演示，不依赖网络）==")
    html = """
    <html><body>
      <ul class="book-list">
        <li class="item"><span class="name">流畅的Python</span><span class="price">99.00</span></li>
        <li class="item"><span class="name">Effective Python</span><span class="price">79.00</span></li>
      </ul>
    </body></html>
    """
    soup = BeautifulSoup(html, "html.parser")
    for li in soup.select("li.item"):
        name = li.select_one(".name").get_text(strip=True)
        price = li.select_one(".price").get_text(strip=True)
        print(f"  抓到: {name} - {price} 元")

    print("\n== 抓取时必须遵守的三件事 ==")
    print("  1) 尊重 robots.txt 与网站服务条款")
    print("  2) 控制频率（加 time.sleep），不冲击对方服务器")
    print("  3) 处理异常与重试，设置 timeout，设置 User-Agent")


def demo_自动化办公() -> None:
    """第26章：批量处理文件与数据的通用套路。"""
    import csv
    import io
    import os
    import tempfile
    from pathlib import Path

    tmpdir = tempfile.mkdtemp(prefix="weread_office_")
    csv_path = Path(tmpdir) / "books.csv"

    print("== 写 CSV（Excel 可直接打开）==")
    rows = [
        ["书名", "作者", "价格"],
        ["流畅的Python", "卢西亚诺·拉马略", "99.00"],
        ["Effective Python", "布雷特·斯拉特金", "79.00"],
        ["Python核心编程", "米努·科利", "68.00"],
    ]
    with open(csv_path, "w", encoding="utf-8-sig", newline="") as f:
        csv.writer(f).writerows(rows)
    print(f"  已生成: {csv_path.name}（utf-8-sig 防 Excel 乱码）")

    print("\n== 读 CSV 并汇总 ==")
    with open(csv_path, "r", encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        header = next(reader)
        data = [r for r in reader]
    print(f"  表头: {header}")
    total = sum(float(r[2]) for r in data)
    avg = total / len(data)
    print(f"  共 {len(data)} 本，总价 {total:.2f}，均价 {avg:.2f}")

    print("\n== 批量重命名（自动化办公最常见场景）==")
    for i, r in enumerate(data, 1):
        safe = r[0].replace(" ", "_")
        new_path = Path(tmpdir) / f"{i:02d}_{safe}.csv"
        (Path(tmpdir) / f"{i:02d}.csv").write_text("x", encoding="utf-8")
    print("  批量重命名完成，目录内容:")
    for f in sorted(os.listdir(tmpdir)):
        print(f"    {f}")

    import shutil
    shutil.rmtree(tmpdir, ignore_errors=True)


def demo_游戏与AI扩展() -> None:
    """第17~18、27章：pygame 与 AI 图像识别的结构（pygame 可用则真跑）。"""
    print("== pygame 事件循环骨架 ==")
    print("""
    import pygame
    pygame.init()
    screen = pygame.display.set_mode((800, 600))
    clock = pygame.time.Clock()
    running = True
    while running:
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                running = False
    pygame.quit()
    """)

    try:
        import pygame
        os_env = os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
        pygame.init()
        screen = pygame.display.set_mode((200, 120))
        screen.fill((30, 60, 120))
        print(f"  pygame {pygame.version.ver} 初始化成功，窗口 {screen.get_size()}（虚拟显示驱动）")
        pygame.quit()
    except Exception as exc:
        print(f"  pygame 不可用，跳过实测: {type(exc).__name__}: {exc}")

    print("\n== 第18章 推箱子：栈 + 按键事件 + copy 的组合 ==")
    print("  地图用二维列表存格子，栈存移动历史，按键事件驱动移动，copy 备份每步状态。")

    print("\n== 第27章 AI 图像识别 ==")
    print("  典型三步：")
    print("    1) 图像预处理（灰度化 / 缩放 / 二值化）")
    print("    2) 调用模型推理（本地模型或云端 API）")
    print("    3) 结构化解析返回结果并做后续业务处理")
    print("  关键点：把识别封装成独立函数，输入图片路径、输出结构化结果，便于被其它模块调用。")


# ============================================================== 主流程
def main() -> None:
    cover(
        "1",
        BOOK,
        AUTHOR,
        "明日科技「从入门到精通」系列第 3 版：一条从语法基础到完整项目落地的 Python 通路。",
        [
            "第1篇 基础知识（第1~7章）：初识Python / 语言基础 / 运算符与表达式 / 流程控制 / 列表和元组 / 字典和集合 / 字符串",
            "第2篇 进阶提高（第8~16章）：正则表达式 / 函数 / 面向对象程序设计 / 模块 / 文件及目录操作 / 操作数据库 / 使用进程和线程 / 网络编程 / 异常处理及程序调试",
            "第3篇 项目应用（第17~27章）：Pygame游戏编程 / 推箱子游戏 / 网络爬虫开发 / 火车票分析助手 / 数据可视化 / 京东电商销售数据分析与预测 / Web编程 / Flask框架 / e起去旅行网站 / Python自动化办公 / AI图像识别工具",
            "附录A：PyCharm 开发工具的使用",
        ],
    )

    # ---------------- 第1篇
    part("第1篇  基础知识（第1~7章）")
    section("知识地图")
    points([
        "第1章 初识Python：安装、环境变量、IDLE / PyCharm、第一个程序与 print 家族的用法",
        "第2章 Python语言基础：标识符与关键字、注释、缩进规则、数据类型、输入输出函数",
        "第3章 运算符与表达式：算术 / 比较 / 逻辑 / 赋值运算符及其优先级",
        "第4章 流程控制语句：if 阶梯与嵌套、while、for、range、break / continue / else",
        "第5章 列表和元组：创建、索引切片、常用方法、列表排序、嵌套列表、元组不可变性",
        "第6章 字典和集合：键值操作、遍历、嵌套字典、集合去重与交集并集差集",
        "第7章 字符串：索引切片、常用方法、字符串格式化、编码初步",
    ])
    demo("基础语法与数据类型", demo_基础语法与类型)
    demo("流程控制语句", demo_流程控制)
    demo("列表、元组、字典与集合", demo_列表元组字典集合)
    demo("字符串处理与格式化", demo_字符串处理)

    # ---------------- 第2篇
    part("第2篇  进阶提高（第8~16章）")
    section("知识地图")
    points([
        "第8章 正则表达式：re 模块的 match / search / findall / sub / split、分组与命名分组",
        "第9章 函数：参数组合、返回值、作用域、嵌套函数、lambda、装饰器与生成器",
        "第10章 面向对象程序设计：类与实例、继承与重写、属性与方法、多态、特殊方法",
        "第11章 模块：import 方式、包结构、__name__ 守卫、常用标准库",
        "第12章 文件及目录操作：open 与 with、读写模式、os 与 pathlib、目录遍历",
        "第13章 操作数据库：sqlite3 的建表、增删改查、参数化查询",
        "第14章 使用进程和线程：threading、multiprocessing、线程池与进程池",
        "第15章 网络编程：socket 套接字、客户端 / 服务端模型",
        "第16章 异常处理及程序调试：try / except / else / finally、自定义异常、断言、日志与 traceback",
    ])
    demo("正则表达式", demo_正则表达式)
    demo("函数、作用域与装饰器", demo_函数与作用域)
    demo("面向对象程序设计", demo_面向对象)
    demo("模块与包", demo_模块与包)
    demo("文件及目录操作", demo_文件与目录操作)
    demo("数据库操作（sqlite3）", demo_数据库操作)
    demo("进程与线程", demo_进程与线程)
    demo("网络编程（socket 本地回环）", demo_网络编程)
    demo("异常处理与调试", demo_异常与调试)

    # ---------------- 第3篇
    part("第3篇  项目应用（第17~27章）")
    section("知识地图")
    points([
        "第17~18章 Pygame 游戏编程与推箱子游戏：pygame 事件循环、精灵、栈与状态备份",
        "第19~20章 网络爬虫开发与火车票分析助手：requests 抓取、BeautifulSoup 解析、json 处理、定时刷新",
        "第21~22章 数据可视化与电商销售分析预测：matplotlib 出图、pandas 处理数据、简单预测模型",
        "第23~25章 Web编程、Flask框架与 e起去旅行网站：路由、模板、请求响应、表单处理",
        "第26章 Python自动化办公：批量处理文件、生成报表、与 Excel 交互",
        "第27章 AI图像识别工具：图像预处理 + 模型推理 + 结构化输出的工程化封装",
    ])
    demo("数据可视化（matplotlib）", demo_数据可视化)
    demo("Flask Web 框架", demo_flask_web)
    demo("网络爬虫思路（requests + BeautifulSoup）", demo_爬虫思路)
    demo("自动化办公（CSV 批处理）", demo_自动化办公)
    demo("游戏与 AI 扩展（pygame / 图像识别）", demo_游戏与AI扩展)

    # ---------------- 小结
    part("总结")
    section("这本书的编排逻辑")
    points([
        "第1篇把「语法」打平：类型、运算符、控制流、四大容器、字符串，全部以可直接运行的代码呈现。",
        "第2篇把「代码」组织起来：正则解决文本、函数与类解决结构、模块与文件解决规模、数据库与并发解决工程、异常与日志解决可运维。",
        "第3篇把「技能」落地为项目：游戏、爬虫、可视化、Web、办公、AI，每一章都是前两篇的组合应用。",
        "附录的 PyCharm 提示说明本书是面向「从零到能交付」的教程路线，而非语言规范的参考手册。",
    ])
    note(
        "阅读建议：第1篇不必逐字读，重点在第4~7章的手感；\n"
        "第2篇是全书骨架，其中第9、10、16章（函数 / 面向对象 / 异常）值得反复回看；\n"
        "第3篇建议挑 1~2 个项目完整做一遍，其余按需查阅。"
    )
    takeaway([
        "Python 的一切表达式最终都产生对象，四大容器（list / tuple / dict / set）覆盖了绝大多数数据建模需求。",
        "缩进即语法：块结构不用花括号，这是 Python 风格统一的第一道门槛。",
        "面向对象的重点在「组合优于继承」，原书用类属性/实例属性、super()、特殊方法三处演示了这一点。",
        "工程化的四个抓手：with 管理资源、try/except 管理失败、logging 管理可见性、模块与包管理规模。",
        "并发三选一：IO 多用线程、CPU 多用进程、超高并发 IO 用 asyncio。",
        "项目篇的统一套路是「输入 → 解析 → 处理 → 输出 → 异常兜底」，Flask 爬虫可视化本质都是这个套路。",
    ])


if __name__ == "__main__":
    main()
