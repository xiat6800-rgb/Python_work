# -*- coding: utf-8 -*-
"""Python书籍内容总结2 —— 《Python编程：从入门到实践（第3版）》内容总结。

对应书籍
--------
书名：《Python编程：从入门到实践（第3版）》（2025年新版）
作者：[美] 埃里克·马瑟斯（Eric Matthes），译者 袁国忠
结构：第一部分 基础知识（第1~11章） / 第二部分 项目（三个项目）

运行方式
--------
    python Python书籍内容总结2.py

说明
----
这本书是「基础语法 + 三个完整项目」的经典组合：
基础部分刻意压到最少的理论，项目部分用外星人入侵 / 数据可视化 / Web应用程序
三条线，把前面每一章的知识都用到。本程序按同样的思路组织：
先复现基础部分的核心语法，再把三个项目拆成可运行的最小实现。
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

BOOK = "Python编程：从入门到实践（第3版）"
AUTHOR = "[美] 埃里克·马瑟斯（译者 袁国忠）"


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


# ============================================================== 第一部分
def demo_变量与数据类型() -> None:
    """第2章：变量、字符串、数值、注释、PEP 8 命名。"""
    print("== 变量与基本类型 ==")
    message = "Hello Python"
    print(f"message = {message!r}  type = {type(message).__name__}")
    print(f"message.upper() = {message.upper()}")
    print(f"message.title() = {message.title()}")

    print("\n== 数值 ==")
    age = 20
    print(f"age = {age}, age + 1 = {age + 1}, age * 2 = {age * 2}")
    print(f"3 ** 2 = {3 ** 2}   // 整除 = {7 // 2}   % 取余 = {7 % 2}")

    print("\n== 字符串三引号（多行文本）==")
    poem = """第一行
第二行
第三行"""
    print(poem)
    print(f"行数: {len(poem.splitlines())}")

    print("\n== PEP 8 命名约定 ==")
    book_title = "流畅的Python"      # 小写 + 下划线
    BOOK_PRICE = 99.0                # 常量用全大写
    class Book:                      # 类名用大驼峰
        pass
    print(f"book_title={book_title}, BOOK_PRICE={BOOK_PRICE}, 类名={Book.__name__}")


def demo_列表() -> None:
    """第3~4章：列表创建、索引、切片、增删改、排序、遍历。"""
    print("== 列表创建 ==")
    books = ["流畅的Python", "Effective Python", "Python核心编程"]
    print(f"books = {books}")
    print(f"books[0] = {books[0]}")
    print(f"books[-1] = {books[-1]}")

    print("\n== 增删改 ==")
    books.append("Python从入门到精通")
    books.insert(1, "Python Polars权威指南")
    print(f"append + insert 后: {books}")
    books.remove("Python Polars权威指南")
    print(f"remove 后: {books}")

    print("\n== 排序 ==")
    nums = [3, 1, 4, 1, 5, 9, 2, 6]
    print(f"sort() 后: {sorted(nums)}")
    print(f"reverse=True: {sorted(nums, reverse=True)}")
    print(f"sort(key=abs): {sorted([-3, 1, -2], key=abs)}")

    print("\n== 切片 ==")
    print(f"books[0:2] = {books[0:2]}")
    print(f"books[:2] = {books[:2]}")
    print(f"books[2:] = {books[2:]}")
    print(f"books[-2:] = {books[-2:]}")
    print(f"books[::2] = {books[::2]}")

    print("\n== 遍历与列表推导 ==")
    for i, b in enumerate(books, 1):
        print(f"  {i}. {b}")
    upper = [b.upper() for b in books]
    print(f"列表推导 -> {upper}")
    print(f"带条件的推导 -> {[b for b in books if 'Python' in b]}")

    print("\n== 嵌套列表 ==")
    shelf = [["流畅的Python", "Effective Python"], ["Python核心编程"]]
    print(f"shelf[0][1] = {shelf[0][1]}")
    for row in shelf:
        for b in row:
            print(f"  - {b}")


def demo_条件与循环() -> None:
    """第5章 if、第7章 while 与用户输入。"""
    print("== if 条件语句 ==")
    for score in (95, 78, 55):
        if score >= 90:
            grade = "A"
        elif score >= 80:
            grade = "B"
        elif score >= 60:
            grade = "C"
        else:
            grade = "F"
        print(f"  {score} -> {grade}")

    print("\n== while 循环与 break / continue ==")
    n = 1
    while True:
        n += 1
        if n % 2 == 0:
            continue
        if n > 9:
            break
        print(f"  奇数 {n}")

    print("\n== 列表推导代替 for 循环 ==")
    squares = [x ** 2 for x in range(1, 6)]
    print(f"  平方: {squares}")
    print(f"  偶数的平方: {[x ** 2 for x in range(1, 6) if x % 2 == 0]}")

    print("\n== 模拟用户输入（不用 input，便于脚本运行）==")
    inputs = ["3", "quit"]
    while True:
        raw = inputs.pop(0)
        if raw == "quit":
            print("  收到 quit，退出循环")
            break
        try:
            n = int(raw)
        except ValueError:
            print(f"  {raw!r} 不是有效数字")
            continue
        print(f"  你输入了 {n}，平方是 {n ** 2}")


def demo_字典() -> None:
    """第6章：字典的增删改查与嵌套。"""
    print("== 创建与访问 ==")
    user = {
        "name": "世界线的观测者",
        "shelf": ["流畅的Python", "Effective Python"],
        "level": 7,
    }
    print(f"user['name'] = {user['name']}")
    print(f"user.get('email', '(未设置)') = {user.get('email', '(未设置)')}")

    print("\n== 增删改 ==")
    user["email"] = "observer@example.com"
    user["level"] = 8
    print(f"  修改后: name={user['name']}, level={user['level']}")
    del user["email"]
    print(f"  删除 email 后 keys: {list(user.keys())}")

    print("\n== 遍历 ==")
    for key, value in user.items():
        print(f"  {key}: {value}")

    print("\n== 嵌套结构 ==")
    print(f"  user['shelf'][0] = {user['shelf'][0]}")

    print("\n== 字典推导 ==")
    prices = {"流畅的Python": 99, "Effective Python": 79}
    cheap = {k: v for k, v in prices.items() if v < 90}
    print(f"  {cheap}")


def demo_函数() -> None:
    """第8章：定义函数、参数、返回值、关键字实参、默认参数。"""
    print("== 基本定义 ==")

    def greet(name):
        """打招呼。"""
        return f"你好，{name}！"

    print(f"  {greet('观测者')}")

    print("\n== 关键字实参 ==")

    def describe(title, author, price):
        """把书名、作者、价格拼成一句话。"""
        return f"{title} / {author} / {price}"

    print(f"  {describe(title='流畅的Python', author='卢西亚诺', price=99.0)}")
    print(f"  {describe('Effective Python', '斯拉特金', price=79.0)}  # 混用也可以")

    print("\n== 默认参数 ==")

    def make_coffee(size="中杯", hot=True):
        return f"{size}杯咖啡，{'热' if hot else '冰'}"

    print(f"  {make_coffee()}")
    print(f"  {make_coffee('大杯')}")
    print(f"  {make_coffee(size='小杯', hot=False)}")

    print("\n== 返回值：可以是任何东西 ==")

    def split_names(names):
        return names[:2], names[2:]  # 实际返回一个元组

    a, b = split_names(["张三", "李四", "王五"])
    print(f"  返回元组解包 -> {a}, {b}")

    print("\n== 文档字符串 ==")
    print("  " + describe.__doc__.replace("\n", " "))
    print(f"  函数名: {describe.__name__}")


def demo_类与继承() -> None:
    """第9章：类、__init__、方法、属性、继承、重写。"""
    print("== 类的基本写法 ==")

    class Book:
        """一本书。"""

        def __init__(self, title, author, price):
            self.title = title
            self.author = author
            self.price = price

        def sale_price(self, discount=0.9):
            return self.price * discount

        def __str__(self):
            return f"《{self.title}》"

    b = Book("流畅的Python", "卢西亚诺", 99.0)
    print(f"  {b}  作者={b.author}  原价={b.price}  折后={b.sale_price():.2f}")

    print("\n== 继承与重写 ==")

    class DiscountBook(Book):
        def __init__(self, title, author, price, discount):
            super().__init__(title, author, price)
            self.discount = discount

        def sale_price(self, discount=None):
            d = self.discount if discount is None else discount
            return self.price * d

        def __str__(self):
            return f"《{self.title}》（{self.discount:.0%}折）"

    db = DiscountBook("Effective Python", "斯拉特金", 79.0, 0.75)
    print(f"  {db}  折后={db.sale_price():.2f}")

    print("\n== 多态：调用方不需要关心具体类型 ==")
    for book in (b, db):
        print(f"  {book} -> {book.sale_price():.2f}")

    print("\n== 类的组合（比继承更常用）==")

    class ShoppingCart:
        def __init__(self):
            self.items = []

        def add(self, book):
            self.items.append(book)

        def total(self):
            return sum(i.price for i in self.items)

    cart = ShoppingCart()
    cart.add(b)
    cart.add(db)
    print(f"  购物车 {len(cart.items)} 本，总价 {cart.total():.2f}")


def demo_文件与异常() -> None:
    """第10章：with 读文件、异常处理、多异常、else、finally。"""
    import tempfile
    from pathlib import Path

    print("== 读取文件 ==")
    tmp = Path(tempfile.mkdtemp(prefix="crash_"))
    f = tmp / "crash.txt"
    f.write_text("Traceback (most recent call last):\n  File \"alien_invasion.py\", line 42\n    ship.blit()\n",
                 encoding="utf-8")
    with open(f, encoding="utf-8") as fp:
        content = fp.read()
    print(f"  读到 {len(content)} 字符")

    print("\n== 逐行读取并加前缀（书中给每个代码行加编号的做法）==")
    with open(f, encoding="utf-8") as fp:
        for i, line in enumerate(fp, 1):
            print(f"  {i:>3}: {line.rstrip()}")

    print("\n== 异常处理 ==")

    def convert(text):
        try:
            return int(text)
        except ValueError:
            return "无法转换"

    print(f"  convert('42') = {convert('42')}")
    print(f"  convert('abc') = {convert('abc')}")

    print("\n== try / except / else 的分工 ==")

    def safe_div(a, b):
        try:
            result = a / b
        except ZeroDivisionError:
            return "除数不能为 0"
        else:
            # else 只在没有异常时执行
            return f"结果 = {result}"

    print(f"  safe_div(10, 2) = {safe_div(10, 2)}")
    print(f"  safe_div(10, 0) = {safe_div(10, 0)}")

    print("\n== finally 与多个异常类型 ==")
    try:
        try:
            int("abc")
        except (ValueError, TypeError) as e:
            print(f"  捕获 {type(e).__name__}: {e}")
        finally:
            print("  finally 一定执行")
    except Exception:
        print("  外层兜底")

    import shutil
    shutil.rmtree(tmp, ignore_errors=True)


def demo_测试代码() -> None:
    """第11章：unittest 编写与运行测试。"""
    import unittest

    print("== 定义被测函数与测试类 ==")

    def power(base, exponent=2):
        """计算 base 的 exponent 次方。"""
        return base ** exponent

    class TestPower(unittest.TestCase):
        def test_square(self):
            self.assertEqual(power(3), 9)

        def test_cube(self):
            self.assertEqual(power(2, 3), 8)

        def test_default(self):
            self.assertEqual(power(5), 25)

        def test_invalid(self):
            with self.assertRaises(TypeError):
                power("abc")

    print("  已定义 TestPower，包含 4 个测试用例")

    print("\n== 运行测试 ==")
    suite = unittest.TestLoader().loadTestsFromTestCase(TestPower)
    result = unittest.TextTestRunner(verbosity=2, stream=sys.stdout).run(suite)
    print(f"\n  运行 {result.testsRun} 个用例，失败 {len(result.failures)}，错误 {len(result.errors)}")
    print(f"  结论: {'全部通过 ✅' if result.wasSuccessful() else '存在失败 ❌'}")


# ============================================================== 第二部分 项目
def demo_项目1_外星人入侵() -> None:
    """项目1：外星人入侵的最小可运行实现（不含图形界面）。

    对应原书第12~15章：Ship / Alien / Settings / GameState / 记分板。
    这里把「飞船移动 → 边界检测 → 撞外星人 → 记分」这条核心链路跑通。
    """
    print("== Settings（游戏设置）==")

    class Settings:
        """一次游戏的所有可调参数。"""

        def __init__(self):
            self.screen_width = 800
            self.screen_height = 600
            self.ship_speed = 4
            self.alien_speed = 1
            self.bullet_speed = 6
            self.max_aliens = 8

    s = Settings()
    kv("屏幕", f"{s.screen_width} x {s.screen_height}")
    kv("飞船速度", str(s.ship_speed))

    print("\n== Ship（飞船）==")

    class Ship:
        def __init__(self, settings):
            self.x = settings.screen_width / 2
            self.y = settings.screen_height - 60
            self.speed = settings.ship_speed

        def move(self, direction):
            """direction: -1 左移, +1 右移, 0 不动"""
            self.x = max(0, min(self.x + direction * self.speed, 800))

        def __repr__(self):
            return f"Ship(x={self.x:.0f})"

    ship = Ship(s)
    print(f"  初始 {ship}")
    for d in (1, 1, 1, -1, -1, -1):
        ship.move(d)
    print(f"  左右移动后 {ship}")
    for _ in range(100):
        ship.move(-1)
    print(f"  撞左边界后 {ship}（被 clamp 到 0）")

    print("\n== Alien（外星人）==")

    class Alien:
        def __init__(self, settings, x=0):
            self.x = x
            self.speed = settings.alien_speed

        def update(self):
            self.x += self.speed

        def hit(self, ship_x):
            """判断是否撞到飞船。"""
            return abs(self.x - ship_x) < 20

        def __repr__(self):
            return f"Alien(x={self.x:.0f})"

    alien = Alien(s, x=100)
    print(f"  {alien}")
    for _ in range(10):
        alien.update()
    print(f"  右移 10 步后 {alien}")
    print(f"  是否撞到飞船 x=115: {alien.hit(115)}")
    print(f"  是否撞到飞船 x=400: {alien.hit(400)}")

    print("\n== GameState（记分板）+ 撞到就结束 ==")

    class GameState:
        def __init__(self):
            self.score = 0
            self.high_score = 0
            self.game_active = True

        def reset(self):
            self.score = 0
            self.game_active = True

        def record_hit(self):
            self.score += 10
            self.high_score = max(self.high_score, self.score)

    gs = GameState()
    print(f"  初始 score={gs.score} high_score={gs.high_score}")
    for _ in range(3):
        gs.record_hit()
    print(f"  撞 3 次后 score={gs.score} high_score={gs.high_score}")

    print("\n== 一局简化游戏 ==")
    gs.reset()
    ship = Ship(s)
    aliens = [Alien(s, x=i * 60) for i in range(s.max_aliens)]
    steps = 0
    while gs.game_active and steps < 50:
        steps += 1
        for a in aliens:
            a.update()
            if a.hit(ship.x):
                gs.game_active = False
                print(f"  第 {steps} 步：外星人 {a} 撞上飞船 {ship}")
                break
    if gs.game_active:
        print(f"  跑了 {steps} 步没被撞到（飞船在 x={ship.x:.0f}）")

    print("\n== 原书完整版结构 ==")
    print("""
    alien_invasion/
      ├── settings.py      # Settings：所有可调参数集中管理
      ├── ship.py          # Ship：飞船（图像、位置、移动、绘制）
      ├── alien.py         # Alien：外星人（舰队管理、碰撞检测）
      ├── bullet.py        # Bullet：子弹（发射、绘制、回收）
      ├── game_stats.py    # GameState：记分板
      ├── scoreboard.py    # Scoreboard：绘制备忘录与记分板
      └── alien_invasion.py# 主程序：事件循环
    """)


def demo_项目2_数据可视化() -> None:
    """项目2：数据可视化的最小实现（matplotlib）。

    对应原书第16~17章：下载数据 → 解析 CSV → 绘制折线图 → 设置样式。
    """
    import csv
    import io
    import os
    import tempfile
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    cjk = _setup_cjk_font(matplotlib)
    print(f"  中文字体: {cjk or '未找到（标题可能显示为方块）'}")

    print("== 第16章：下载并解析数据 ==")
    print("  原书用 csv 模块 + 标准库/requests 下载数据，这里用内存中的 CSV 文本复现解析过程。")
    raw = """year,close
2012,45.30
2013,50.21
2014,55.80
2015,63.10
2016,66.40
"""
    reader = csv.reader(io.StringIO(raw))
    header = next(reader)
    rows = list(reader)      # 先把剩余行取完，reader 是迭代器，用一次就空了
    years = [int(row[0]) for row in rows]
    closes = [float(row[1]) for row in rows]
    print(f"  表头: {header}")
    print(f"  解析到 {len(years)} 条: {list(zip(years, closes))}")

    print("\n== 第17章：绘制折线图 ==")
    fig, ax = plt.subplots(figsize=(7, 3.6))
    ax.plot(years, closes, marker="o", linewidth=2, color="#2b6cb0", label="close")
    ax.set_title("示例年度数据走势", fontsize=14)
    ax.set_xlabel("年份")
    ax.set_ylabel("数值")
    ax.grid(alpha=0.3)
    ax.legend()
    out = os.path.join(tempfile.gettempdir(), "crash_course_line.png")
    fig.savefig(out, dpi=120, bbox_inches="tight")
    print(f"  图片已保存: {out}")

    print("\n== 同一份数据画多系列 ==")
    fig2, ax2 = plt.subplots(figsize=(7, 3.6))
    ax2.plot(years, closes, "o-", label="close", color="#2b6cb0")
    ax2.plot(years, [c * 1.1 for c in closes], "s--", label="close*1.1", color="#dd6b20")
    ax2.set_title("多系列对比")
    ax2.grid(alpha=0.3)
    ax2.legend()
    out2 = os.path.join(tempfile.gettempdir(), "crash_course_multi.png")
    fig2.savefig(out2, dpi=120, bbox_inches="tight")
    print(f"  图片已保存: {out2}")

    print("\n== matplotlib 全局样式 ==")
    available = {s for s in plt.style.available}
    print(f"  可用样式数: {len(available)}")
    for name in ("seaborn-v0_8-whitegrid", "ggplot", "bmh", "fivethirtyeight"):
        if name in available:
            plt.style.use(name)
            print(f"  已应用样式: {name}")
            break

    plt.close("all")


def demo_项目3_Web应用程序() -> None:
    """项目3：Web 应用程序的最小实现（Flask + SQLite + 用户注册）。

    对应原书第18~20章：Django 版「学习笔记」项目的核心功能——
    用户注册、登录、创建条目、注销、模板与部署配置。
    """
    import sqlite3
    from flask import Flask, render_template_string, request, redirect, url_for, session, flash

    print("== 建立 Flask 应用与数据库 ==")
    app = Flask(__name__)
    app.secret_key = "demo-secret"
    # 内存库必须是同一个连接：每次 sqlite3.connect(":memory:") 都会开一个全新的空库
    _db = sqlite3.connect(":memory:", check_same_thread=False)
    _db.row_factory = sqlite3.Row

    def get_db():
        return _db

    with app.app_context():
        db = get_db()
        db.execute("""CREATE TABLE IF NOT EXISTS users (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        username TEXT UNIQUE NOT NULL,
                        password_hash TEXT NOT NULL
                    )""")
        db.execute("""CREATE TABLE IF NOT EXISTS notes (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        body TEXT NOT NULL,
                        user_id INTEGER NOT NULL,
                        FOREIGN KEY(user_id) REFERENCES users(id)
                    )""")
        db.commit()
        print("  users / notes 两张表创建完成")

    print("\n== 登录与注册（werkzeug 密码哈希）==")
    from werkzeug.security import generate_password_hash, check_password_hash

    def create_user(username, password):
        db = get_db()
        try:
            db.execute("INSERT INTO users (username, password_hash) VALUES (?, ?)",
                       (username, generate_password_hash(password)))
            db.commit()
            return True, "注册成功"
        except sqlite3.IntegrityError:
            return False, "用户名已存在"

    def login(username, password):
        db = get_db()
        row = db.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
        if row and check_password_hash(row["password_hash"], password):
            return True, row
        return False, None

    ok, msg = create_user("observer", "secret123")
    print(f"  注册 observer -> {msg}")
    ok, msg = create_user("observer", "secret123")
    print(f"  重复注册 -> {msg}")
    ok, row = login("observer", "secret123")
    print(f"  正确密码登录 -> {ok}, 用户 id={row['id'] if ok else '-'}")
    ok, _ = login("observer", "wrong")
    print(f"  错误密码登录 -> {ok}")

    print("\n== 定义路由 ==")

    @app.route("/")
    def home():
        return "学习笔记 - 首页"

    @app.route("/register", methods=("GET", "POST"))
    def register():
        if request.method == "POST":
            username = request.form.get("username", "")
            password = request.form.get("password", "")
            if not username or not password:
                flash("需要用户名和密码")
            else:
                ok, msg = create_user(username, password)
                flash(msg)
                if ok:
                    return redirect(url_for("login"))
        return render_template_string(
            "<h2>注册</h2><form method=post>"
            "<input name=username placeholder=用户名>"
            "<input name=password type=password placeholder=密码>"
            "<button>注册</button></form>"
        )

    @app.route("/login", methods=("GET", "POST"), endpoint="login")
    def login_view():
        if request.method == "POST":
            ok, row = login(request.form.get("username", ""), request.form.get("password", ""))
            if ok:
                session["user_id"] = row["id"]
                session["username"] = row["username"]
                return redirect(url_for("notes"))
            flash("用户名或密码错误")
        return render_template_string(
            "<h2>登录</h2><form method=post>"
            "<input name=username placeholder=用户名>"
            "<input name=password type=password placeholder=密码>"
            "<button>登录</button></form>"
        )

    @app.route("/notes", methods=("GET", "POST"))
    def notes():
        if "user_id" not in session:
            return redirect(url_for("login"))
        db = get_db()
        if request.method == "POST":
            body = request.form.get("body", "").strip()
            if body:
                db.execute("INSERT INTO notes (body, user_id) VALUES (?, ?)",
                           (body, session["user_id"]))
                db.commit()
        rows = db.execute("SELECT body FROM notes WHERE user_id = ? ORDER BY id",
                          (session["user_id"],)).fetchall()
        items = "\n".join(f"<li>{r['body']}</li>" for r in rows)
        return f"<h2>我的笔记</h2><ul>{items}</ul>" \
               f"<form method=post><input name=body><button>提交</button></form>"

    @app.route("/logout")
    def logout():
        session.clear()
        return redirect(url_for("home"))

    for rule in app.url_map.iter_rules():
        if rule.endpoint != "static":
            methods = ",".join(sorted(rule.methods - {"HEAD", "OPTIONS"}))
            print(f"  {rule.rule:<12} [{methods:<8}] -> {rule.endpoint}")

    print("\n== 用测试客户端跑一遍完整流程 ==")
    with app.test_client() as c:
        r = c.get("/")
        print(f"  GET /              -> {r.status_code} {r.get_data(as_text=True).strip()}")
        r = c.get("/notes")
        print(f"  GET /notes(未登录) -> {r.status_code} -> {r.headers.get('Location')}")
        r = c.post("/login", data={"username": "observer", "password": "secret123"},
                   follow_redirects=True)
        print(f"  POST /login        -> {r.status_code}，页面含'我的笔记': {'我的笔记' in r.get_data(as_text=True)}")
        r = c.post("/notes", data={"body": "读完流畅的Python第2章"},
                   follow_redirects=True)
        print(f"  POST /notes        -> {r.status_code}，含笔记内容: {'读完流畅的Python第2章' in r.get_data(as_text=True)}")
        r = c.get("/logout", follow_redirects=True)
        print(f"  GET /logout        -> {r.status_code}")

    print("\n== 原书 Django 版的结构（对照）==")
    print("""
    learning_logs/
      ├── manage.py
      ├── learning_logs/
      │   ├── settings.py     # 配置（含 SECRET_KEY、数据库、静态文件）
      │   ├── urls.py         # 根路由
      │   └── asgi.py / wsgi.py
      ├── templates/
      │   ├── base.html       # 基础模板
      │   └── learning_logs/  # 各页面模板
      ├── static/             # CSS
      └── users/              # 用户注册 / 登录 app
    """)


def demo_部署要点() -> None:
    """第20章：设置应用程序的样式并部署——关键配置项概览。"""
    print("== 部署 checklist ==")
    items = [
        ("DEBUG", "False", "生产环境必须关闭，否则会泄露堆栈与配置"),
        ("ALLOWED_HOSTS", "['你的域名']", "限制哪些 Host 头可以访问"),
        ("SECRET_KEY", "<从环境变量读取>", "不要硬编码进代码仓库"),
        ("DATABASES", "从环境变量组装", "生产用 PostgreSQL 等正式数据库"),
        ("STATIC_ROOT / STATICFILES_DIRS", "配置静态文件收集目录", "部署时执行 collectstatic"),
        ("WSGI_APPLICATION", "指向 wsgi.py", "由 gunicorn / uWSGI 加载"),
        ("SESSION_COOKIE_SECURE / CSRF_COOKIE_SECURE", "True", "仅在 HTTPS 下启用"),
        ("日志与异常", "接入 Sentry 等", "线上问题要能被发现"),
    ]
    for k, v, why in items:
        print(f"  {k:<38} = {v}")
        print(f"      └ {why}")

    print("\n== 版本控制与 IDE（附录B / 附录D）==")
    print("  附录B：文本编辑器与 IDE 的选择与配置")
    print("  附录C：如何提问、如何获取帮助（贴完整报错、说明环境、给出最小复现）")
    print("  附录D：使用 Git 进行版本控制（add / commit / log / branch / diff）")
    print("  附录E：部署故障排查（检查 gunicorn 是否在跑、端口、静态文件、日志）")


# ============================================================== 主流程
def main() -> None:
    cover(
        "2",
        BOOK,
        AUTHOR,
        "「先掌握够用的语法，再立刻做三个完整项目」——最经典的 Python 入门到实战路线。",
        [
            "第一部分 基础知识（第1~11章）：起步 / 变量和简单的数据类型 / 列表简介 / 操作列表 / if语句 / 字典 / 用户输入和while循环 / 函数 / 类 / 文件和异常 / 测试代码",
            "第二部分 项目1 外星人入侵（第12~15章）：创建pygame窗口 / 完善游戏 / 外星人 / 记分",
            "第二部分 项目2 数据可视化（第16~17章）：下载数据 / 使用API",
            "第二部分 项目3 Web应用程序（第18~20章）：Django入门 / 创建用户账户 / 设置应用程序的样式并部署",
            "附录A~E：安装故障排除 / 文本编辑器和IDE / 寻求帮助 / 使用Git进行版本控制 / 部署故障排除",
        ],
    )

    part("第一部分  基础知识（第1~11章）")
    section("知识地图")
    points([
        "第1章 起步：安装 Python、VS Code（第3版新增）、写第一个程序、print 与消息",
        "第2章 变量和简单的数据类型：字符串、数值、类型转换、PEP 8 命名",
        "第3章 列表简介：创建、索引、负索引、列表错误",
        "第4章 操作列表：append / insert / remove / sort / 切片 / 遍历 / 列表推导",
        "第5章 if语句：条件测试、if-elif-else 阶梯、缩进",
        "第6章 字典：键值对、增删改查、遍历",
        "第7章 用户输入和while循环：input()、while、break / continue",
        "第8章 函数：定义、参数、返回值、关键字实参",
        "第9章 类：创建类、继承、重写 __init__、super()、类的组合",
        "第10章 文件和异常：with 读文件、异常处理、多异常、else / finally",
        "第11章 测试代码：unittest、TestCase、断言",
    ])
    demo("变量与简单的数据类型（第2章）", demo_变量与数据类型)
    demo("列表简介与操作（第3~4章）", demo_列表)
    demo("if语句与while循环（第5、7章）", demo_条件与循环)
    demo("字典（第6章）", demo_字典)
    demo("函数（第8章）", demo_函数)
    demo("类与继承（第9章）", demo_类与继承)
    demo("文件和异常（第10章）", demo_文件与异常)
    demo("测试代码（第11章）", demo_测试代码)

    part("第二部分  项目1  外星人入侵（第12~15章）")
    section("知识地图")
    points([
        "第12章 初始化pygame：pygame 安装、窗口与主循环、游戏类结构",
        "第13章 完善游戏：响应键盘事件、飞船移动、限制在屏幕内、退出游戏",
        "第14章 外星人：绘制外星人、创建外星人舰队、让舰队移动、击落外星人",
        "第15章 记分：记分板、显示分数、显示最高分、结束游戏后重开",
    ])
    demo("外星人入侵核心逻辑（无图形界面）", demo_项目1_外星人入侵)

    part("第二部分  项目2  数据可视化（第16~17章）")
    section("知识地图")
    points([
        "第16章 下载数据：下载 CSV、解析 CSV（csv 模块）、用 matplotlib 绘制折线图、修正标签与日期格式",
        "第17章 使用API：调用 GitHub / 天气等 API、用 json 解析、用 API 编写程序",
    ])
    demo("CSV 解析与 matplotlib 折线图", demo_项目2_数据可视化)

    part("第二部分  项目3  Web应用程序（第18~20章）")
    section("知识地图")
    points([
        "第18章 Django入门：安装、创建项目、模型与后台、模板、视图与URL",
        "第19章 用户账户：注册、注销、登录、限制访问、模板与用户数据",
        "第20章 设置应用程序的样式并部署：Bootstrap 样式、收集静态文件、Heroku / 其它平台部署",
    ])
    demo("Flask 版「学习笔记」完整流程", demo_项目3_Web应用程序)
    demo("部署要点与配置清单", demo_部署要点)

    part("总结")
    section("这本书为什么经典")
    points([
        "基础部分只讲「够用」的部分：不讲元类、不讲描述符、不讲 GIL，只保留写项目必需的语法。",
        "每一个语法点几乎都有「马上用它」的场景：学完列表马上做外星人列表，学完类马上做游戏类。",
        "三个项目难度递进：游戏（纯逻辑 + 事件循环）→ 可视化（数据 + 图形）→ Web（框架 + 数据库 + 认证 + 部署）。",
        "第11章测试代码、第20章部署，是很多同类书会略过的「最后一公里」，这正是本书的工程价值所在。",
    ])
    note(
        "使用建议：\n"
        "· 第一部分边读边敲，不要只看书；\n"
        "· 项目部分一定要自己建目录写文件，别复制代码——原书的价值在「动手拆模块」；\n"
        "· 三个项目做完，Python 的 80% 日常场景就都能上手了。"
    )
    takeaway([
        "语法够用就够：变量、列表、字典、if/while、函数、类、文件与异常、测试，这一套能覆盖绝大多数脚本。",
        "函数与类是项目的骨架：把逻辑拆成函数，把数据+行为拆成类，代码量才能增长而不失控。",
        "异常不是可选项：文件、网络、输入三处必然出错，try/except + else/finally 是基本功。",
        "测试是习惯不是负担：unittest 三行断言就能锁住一个行为，回归时省下的是「心慌」。",
        "项目一 教会你「事件循环 + 状态 + 碰撞检测」，项目二 教会你「外部数据 + 图表表达」，项目三 教会你「认证 + 数据持久化 + 部署」。",
        "真正难的不是语法，而是把需求拆成模块——这正是这本书用三个项目反复训练的能力。",
    ])


if __name__ == "__main__":
    main()
