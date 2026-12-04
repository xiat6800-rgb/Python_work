"""
==========================================================
  10_practical_实战技巧.py - 正则、JSON、日期、网络、数据库
==========================================================

【学习目标】
    1. 掌握正则表达式的基本与高级用法
    2. 熟练使用 JSON 进行数据交换
    3. 掌握日期时间处理
    4. 了解网络请求（requests 库）
    5. 掌握 SQLite 数据库操作
    6. 综合运用所学知识解决实际问题

【前置知识】
    01~09 文件的全部知识

==========================================================
"""

import re
import json
import sqlite3
import tempfile
from datetime import datetime, date, timedelta, timezone
from pathlib import Path

# ----------------------------------------------------------
# 第一节：正则表达式 (re 模块)
# ----------------------------------------------------------
print("=== 第一节：正则表达式 ===")

# 基本匹配
text = "Hello, World! Hello, Python!"
print(f"  原文: {text}")
print(f"  findall('Hello'): {re.findall('Hello', text)}")
print(f"  search('World'): {re.search('World', text)}")
print(f"  sub: {re.sub('Hello', 'Hi', text)}")

# 常用元字符
print("\n--- 常用元字符 ---")
patterns = {
    r"\d": "数字 [0-9]",
    r"\w": "字母数字下划线 [a-zA-Z0-9_]",
    r"\s": "空白字符",
    r".": "任意字符(除换行)",
    r"^": "字符串开头",
    r"$": "字符串结尾",
    r"*": "0次或多次",
    r"+": "1次或多次",
    r"?": "0次或1次",
    r"{n}": "恰好n次",
    r"{n,m}": "n到m次",
}
for pat, desc in patterns.items():
    print(f"  {pat:8s} -> {desc}")

# 实用正则示例
print("\n--- 实用示例 ---")

# 邮箱验证
email_pattern = r"[\w.+-]+@[\w-]+\.[\w.-]+"
emails = "联系: alice@example.com 或 bob.test@mail.co.jp"
print(f"  邮箱: {re.findall(email_pattern, emails)}")

# 手机号
phone_pattern = r"1[3-9]\d{9}"
phones = "电话: 13812345678, 备用: 15987654321"
print(f"  手机: {re.findall(phone_pattern, phones)}")

# IP 地址
ip_pattern = r"\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b"
log = "连接: 192.168.1.1 -> 10.0.0.255"
print(f"  IP: {re.findall(ip_pattern, log)}")

# 分组捕获
date_pattern = r"(\d{4})-(\d{2})-(\d{2})"
match = re.search(date_pattern, "日期: 2024-03-15")
if match:
    print(f"\n  分组: 全部={match.group()}, "
          f"年={match.group(1)}, 月={match.group(2)}, 日={match.group(3)}")

# 命名分组
named_pattern = r"(?P<year>\d{4})-(?P<month>\d{2})-(?P<day>\d{2})"
match = re.search(named_pattern, "2024-03-15")
if match:
    print(f"  命名分组: {match.groupdict()}")

# re.compile — 预编译（多次使用同一模式时更高效）
word_re = re.compile(r"\b\w+\b")
print(f"\n  compile+findall: {word_re.findall('Hello World Python')}")

# 贪婪 vs 非贪婪
html = "<div>内容1</div><div>内容2</div>"
print(f"\n  贪婪 <.+>: {re.findall(r'<.+>', html)}")
print(f"  非贪婪 <.+?>: {re.findall(r'<.+?>', html)}")

# re.sub 高级替换
text = "2024-03-15 和 2024-12-25"
result = re.sub(r"(\d{4})-(\d{2})-(\d{2})", r"\2/\3/\1", text)
print(f"\n  sub 替换: '{text}' -> '{result}'")

# 使用函数进行替换
def upper_match(m):
    return m.group(0).upper()

print(f"  函数替换: {re.sub(r'[a-z]+', upper_match, 'hello world 123')}")

# split
print(f"  split: {re.split(r'[,;\s]+', 'apple, banana;  cherry date')}")


# ----------------------------------------------------------
# 第二节：JSON 处理
# ----------------------------------------------------------
print("\n=== 第二节：JSON 处理 ===")

# Python 对象 <-> JSON 字符串
data = {
    "name": "张三",
    "age": 28,
    "skills": ["Python", "JavaScript", "SQL"],
    "address": {
        "city": "北京",
        "district": "海淀区",
    },
    "active": True,
    "score": None,
}

# 序列化 (Python -> JSON)
json_str = json.dumps(data, ensure_ascii=False, indent=2)
print(f"  JSON 字符串:\n{json_str}")

# 紧凑格式
compact = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
print(f"\n  紧凑格式: {compact[:60]}...")

# 反序列化 (JSON -> Python)
parsed = json.loads(json_str)
print(f"\n  解析: name={parsed['name']}, city={parsed['address']['city']}")

# JSON 类型映射
print("\n  类型映射:")
print(f"    Python dict  <-> JSON object")
print(f"    Python list  <-> JSON array")
print(f"    Python str   <-> JSON string")
print(f"    Python int   <-> JSON number")
print(f"    Python True  <-> JSON true")
print(f"    Python None  <-> JSON null")

# 处理特殊类型
class DateTimeEncoder(json.JSONEncoder):
    """自定义编码器：处理 datetime 对象"""
    def default(self, obj):
        if isinstance(obj, datetime):
            return obj.isoformat()
        return super().default(obj)


event = {"name": "会议", "time": datetime(2024, 3, 15, 14, 30)}
print(f"\n  自定义编码: {json.dumps(event, cls=DateTimeEncoder, ensure_ascii=False)}")

# 文件读写 JSON
tmp_file = Path(tempfile.mktemp(suffix=".json"))
with open(tmp_file, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)

with open(tmp_file, "r", encoding="utf-8") as f:
    loaded = json.load(f)

print(f"  文件读写: {loaded['name']}")
tmp_file.unlink()  # 清理


# ----------------------------------------------------------
# 第三节：日期时间处理
# ----------------------------------------------------------
print("\n=== 第三节：日期时间 ===")

# 创建日期时间对象
now = datetime.now()
today = date.today()
specific = datetime(2024, 3, 15, 14, 30, 0)
utc_now = datetime.now(timezone.utc)

print(f"  now():     {now}")
print(f"  today():   {today}")
print(f"  specific:  {specific}")
print(f"  UTC:       {utc_now}")

# 访问各部分
print(f"\n  年: {specific.year}")
print(f"  月: {specific.month}")
print(f"  日: {specific.day}")
print(f"  时: {specific.hour}")
print(f"  分: {specific.minute}")
print(f"  秒: {specific.second}")
print(f"  星期: {specific.strftime('%A')}")

# 格式化 (datetime -> str)
print(f"\n--- strftime 格式化 ---")
print(f"  %Y-%m-%d:       {specific.strftime('%Y-%m-%d')}")
print(f"  %H:%M:%S:       {specific.strftime('%H:%M:%S')}")
print(f"  %Y年%m月%d日:   {specific.strftime('%Y年%m月%d日')}")
print(f"  %A, %B %d:      {specific.strftime('%A, %B %d')}")
print(f"  ISO格式:        {specific.isoformat()}")

# 解析 (str -> datetime)
print(f"\n--- strptime 解析 ---")
parsed_dt = datetime.strptime("2024-03-15 14:30:00", "%Y-%m-%d %H:%M:%S")
print(f"  解析结果: {parsed_dt}")

# 时间差 (timedelta)
print(f"\n--- timedelta ---")
delta = timedelta(days=7, hours=3, minutes=30)
future = specific + delta
past = specific - delta
print(f"  原始: {specific}")
print(f"  +7天3时30分: {future}")
print(f"  -7天3时30分: {past}")

# 两个日期的差
diff = future - specific
print(f"  差值: {diff} ({diff.days}天, {diff.seconds//3600}小时)")

# 时间戳
timestamp = specific.timestamp()
from_ts = datetime.fromtimestamp(timestamp)
print(f"\n  时间戳: {timestamp}")
print(f"  还原: {from_ts}")

# 实用函数
def get_week_range(d=None):
    """获取某日期所在周的周一和周日"""
    if d is None:
        d = date.today()
    monday = d - timedelta(days=d.weekday())
    sunday = monday + timedelta(days=6)
    return monday, sunday


mon, sun = get_week_range(specific.date())
print(f"\n  {specific.date()} 所在周: {mon} ~ {sun}")

# 计算年龄
def calculate_age(birthday: date) -> int:
    today = date.today()
    return today.year - birthday.year - (
        (today.month, today.day) < (birthday.month, birthday.day)
    )


print(f"  2000-05-20出生的人现在: {calculate_age(date(2000, 5, 20))} 岁")


# ----------------------------------------------------------
# 第四节：网络请求 (requests 库)
# ----------------------------------------------------------
print("\n=== 第四节：网络请求 ===")

print("""
  requests 是 Python 最流行的 HTTP 库（需安装: pip install requests）

  基本用法：
      import requests

      # GET 请求
      response = requests.get('https://api.example.com/users')
      print(response.status_code)    # 状态码: 200
      print(response.json())          # JSON 响应
      print(response.text)            # 文本响应
      print(response.headers)         # 响应头

      # 带参数的 GET
      response = requests.get(url, params={'page': 1, 'limit': 10})

      # POST 请求
      response = requests.post(url, json={'name': 'Alice', 'age': 25})
      response = requests.post(url, data={'key': 'value'})  # form-data

      # 带 Headers
      headers = {'Authorization': 'Bearer token123'}
      response = requests.get(url, headers=headers)

      # 超时设置
      response = requests.get(url, timeout=5)

      # Session（保持连接和Cookie）
      session = requests.Session()
      session.get('https://example.com/login')
      session.post('https://example.com/login', data=credentials)
      session.get('https://example.com/dashboard')  # 已登录状态

  响应状态码：
      200 OK, 201 Created, 400 Bad Request,
      401 Unauthorized, 404 Not Found, 500 Server Error

  异常处理：
      try:
          response = requests.get(url, timeout=5)
          response.raise_for_status()  # 4xx/5xx 抛出异常
      except requests.RequestException as e:
          print(f"请求失败: {e}")
""")

# 模拟 HTTP 状态码处理（不实际发请求）
status_messages = {
    200: "OK - 请求成功",
    201: "Created - 资源已创建",
    400: "Bad Request - 请求参数错误",
    401: "Unauthorized - 未认证",
    403: "Forbidden - 无权限",
    404: "Not Found - 资源不存在",
    500: "Internal Server Error - 服务器内部错误",
}
print("  常见状态码:")
for code, msg in status_messages.items():
    print(f"    {code}: {msg}")


# ----------------------------------------------------------
# 第五节：SQLite 数据库操作
# ----------------------------------------------------------
print("\n=== 第五节：SQLite 数据库 ===")

# 创建临时数据库
db_path = Path(tempfile.mktemp(suffix=".db"))
conn = sqlite3.connect(str(db_path))
conn.row_factory = sqlite3.Row  # 使查询结果可以用列名访问

cursor = conn.cursor()

# 创建表
cursor.execute("""
    CREATE TABLE IF NOT EXISTS students (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        age INTEGER,
        major TEXT,
        gpa REAL DEFAULT 0.0,
        enrolled_at TEXT
    )
""")

# 插入数据
students_data = [
    ("张三", 20, "计算机科学", 3.8, "2022-09-01"),
    ("李四", 21, "数学", 3.5, "2021-09-01"),
    ("王五", 19, "物理学", 3.9, "2023-09-01"),
    ("赵六", 22, "计算机科学", 3.2, "2020-09-01"),
    ("钱七", 20, "英语", 3.7, "2022-09-01"),
]

cursor.executemany(
    "INSERT INTO students (name, age, major, gpa, enrolled_at) VALUES (?, ?, ?, ?, ?)",
    students_data,
)
conn.commit()
print(f"  插入 {cursor.rowcount} 条记录")

# 查询
print("\n--- 查询所有 ---")
cursor.execute("SELECT * FROM students")
for row in cursor.fetchall():
    print(f"  {row['id']}. {row['name']} ({row['major']}) GPA={row['gpa']}")

# 条件查询
print("\n--- 条件查询 ---")
cursor.execute("SELECT name, gpa FROM students WHERE gpa > ? ORDER BY gpa DESC", (3.5,))
print(f"  GPA > 3.5: {[(r['name'], r['gpa']) for r in cursor.fetchall()]}")

cursor.execute("SELECT COUNT(*), AVG(gpa) FROM students WHERE major = ?", ("计算机科学",))
row = cursor.fetchone()
print(f"  计算机科学: {row[0]}人, 平均GPA={row[1]:.2f}")

# 更新
cursor.execute("UPDATE students SET gpa = ? WHERE name = ?", (3.6, "李四"))
conn.commit()
print(f"\n  更新李四GPA: 影响 {cursor.rowcount} 行")

# 删除
cursor.execute("DELETE FROM students WHERE name = ?", ("钱七",))
conn.commit()
print(f"  删除钱七: 影响 {cursor.rowcount} 行")

# 使用 with 管理事务
print("\n--- 事务处理 ---")
try:
    with conn:  # 自动 commit 或 rollback
        conn.execute("INSERT INTO students (name, age, major) VALUES (?, ?, ?)",
                     ("孙八", 20, "化学"))
        conn.execute("INSERT INTO students (name, age, major) VALUES (?, ?, ?)",
                     ("周九", 21, "生物"))
    print("  事务提交成功")
except sqlite3.Error as e:
    print(f"  事务回滚: {e}")

# 聚合查询
print("\n--- 聚合查询 ---")
cursor.execute("""
    SELECT major, COUNT(*) as cnt, AVG(gpa) as avg_gpa, MAX(gpa) as max_gpa
    FROM students
    GROUP BY major
    ORDER BY avg_gpa DESC
""")
for row in cursor.fetchall():
    print(f"  {row['major']:8s}: {row['cnt']}人, "
          f"平均GPA={row['avg_gpa']:.2f}, 最高={row['max_gpa']:.1f}")

# 关闭连接
conn.close()
db_path.unlink()
print(f"\n  数据库已关闭并清理")


# ----------------------------------------------------------
# 第六节：综合实战示例
# ----------------------------------------------------------
print("\n=== 第六节：综合实战 ===")

# 示例：日志分析器
log_text = """
2024-03-15 10:23:45 INFO  [main] Application started
2024-03-15 10:23:46 DEBUG [db] Connected to database
2024-03-15 10:24:01 INFO  [api] GET /users 200 15ms
2024-03-15 10:24:05 WARNING [api] GET /missing 404 3ms
2024-03-15 10:24:10 ERROR [db] Connection timeout after 5000ms
2024-03-15 10:24:11 INFO  [api] POST /users 201 45ms
2024-03-15 10:25:00 ERROR [api] Internal server error 500
2024-03-15 10:25:01 INFO  [db] Reconnected to database
"""

# 用正则解析日志
log_pattern = re.compile(
    r"(?P<date>\d{4}-\d{2}-\d{2})\s+"
    r"(?P<time>\d{2}:\d{2}:\d{2})\s+"
    r"(?P<level>\w+)\s+"
    r"\[(?P<module>\w+)\]\s+"
    r"(?P<message>.+)"
)

print("  日志分析结果:")
entries = []
for line in log_text.strip().split("\n"):
    match = log_pattern.match(line.strip())
    if match:
        entries.append(match.groupdict())

# 统计
from collections import Counter
level_count = Counter(e["level"] for e in entries)
module_count = Counter(e["module"] for e in entries)

print(f"    总条目: {len(entries)}")
print(f"    级别分布: {dict(level_count)}")
print(f"    模块分布: {dict(module_count)}")
print(f"    错误日志:")
for e in entries:
    if e["level"] == "ERROR":
        print(f"      [{e['time']}] [{e['module']}] {e['message']}")


# ==========================================================
# 练习题
# ==========================================================
"""
【练习 1】
    编写函数 extract_info(text: str) -> dict
    从文本中提取：邮箱、手机号、URL、IP地址。
    使用正则表达式实现。

【练习 2】
    实现一个简单的 JSON 配置管理器：
    - load(path) / save(path, data)
    - get(key, default) / set(key, value)
    - 支持嵌套键（如 "database.host"）

【练习 3】
    编写函数：
    - 获取当前时间的前N天/后N天
    - 计算两个日期之间的工作日天数（排除周末）
    - 将时间戳转换为 "X天X小时X分钟前" 的相对时间

【练习 4】
    使用 sqlite3 实现一个简单的图书管理系统：
    - 建表: books(id, title, author, year, isbn, available)
    - CRUD: 增删改查
    - 按作者/年份搜索
    - 借阅/归还功能

【练习 5】
    综合实战 - 实现一个命令行记事本：
    - 使用 SQLite 存储笔记
    - 支持添加、查看、搜索、删除笔记
    - 支持标签分类
    - 导出为 JSON

【练习 6】
    编写一个简单的 Web 爬虫（需要 requests + re）：
    - 请求一个网页
    - 提取所有链接
    - 提取页面标题
    - 实现深度为1的爬取（只爬一层）
"""

print("\n=== 文件结束 ===")
