"""
==========================================================
  05_strings_files_字符串与文件.py — 字符串处理与文件操作
==========================================================

【学习目标】
    1. 掌握字符串的常用方法（查找、替换、分割、连接等）
    2. 精通格式化输出（f-string 高级用法）
    3. 掌握文件读写操作（文本文件、二进制文件）
    4. 学会使用 with 语句管理文件资源
    5. 了解 pathlib 路径处理

【前置知识】
    01~04 文件的基础知识

==========================================================
"""

import os
import tempfile
from pathlib import Path

# ----------------------------------------------------------
# 第一节：字符串基础
# ----------------------------------------------------------
print("=== 第一节：字符串基础 ===")

# 创建字符串的多种方式
s1 = '单引号'
s2 = "双引号"
s3 = """三引号
可以换行"""
s4 = str(123)          # 从其他类型转换

# 转义字符
print(f"  换行: 第一行\n第二行")
print(f"  制表符: 列1\t列2\t列3")
print(f"  反斜杠: C:\\Users\\name")
print(f"  引号: 他说\"你好\"")

# 原始字符串 — r 前缀，不处理转义（常用于正则表达式、路径）
raw = r"C:\Users\name\test"
print(f"  原始字符串: {raw}")

# 字符串是不可变序列
text = "Hello, Python!"
print(f"\n  text = '{text}'")
print(f"  text[0]   = '{text[0]}'")
print(f"  text[-1]  = '{text[-1]}'")
print(f"  text[7:13] = '{text[7:13]}'")
print(f"  len(text) = {len(text)}")

# 字符串拼接
a = "Hello"
b = "World"
print(f"\n  拼接: {a + ' ' + b}")
print(f"  重复: {'ab' * 3}")
print(f"  join: {'-'.join(['2024', '01', '15'])}")


# ----------------------------------------------------------
# 第二节：字符串常用方法
# ----------------------------------------------------------
print("\n=== 第二节：字符串常用方法 ===")

s = "  Hello, World! Welcome to Python.  "
print(f"  原始: '{s}'")

# 去除空白
print(f"\n--- 去除空白 ---")
print(f"  strip():  '{s.strip()}'")
print(f"  lstrip(): '{s.lstrip()}'")
print(f"  rstrip(): '{s.rstrip()}'")
print(f"  strip('xy'): '{'xhellox'.strip('x')}'")  # 去除指定字符

# 大小写转换
print(f"\n--- 大小写 ---")
word = "hello WORLD"
print(f"  upper():     '{word.upper()}'")
print(f"  lower():     '{word.lower()}'")
print(f"  title():     '{word.title()}'")       # 每个单词首字母大写
print(f"  capitalize(): '{word.capitalize()}'") # 仅第一个字母大写
print(f"  swapcase():  '{word.swapcase()}'")    # 大小写互换

# 查找与判断
print(f"\n--- 查找 ---")
text = "Python is awesome, Python is fun"
print(f"  find('Python'):    {text.find('Python')}")       # 第一次出现的索引
print(f"  rfind('Python'):   {text.rfind('Python')}")      # 最后一次出现
print(f"  index('awesome'): {text.index('awesome')}")
print(f"  count('Python'):  {text.count('Python')}")
# find() 找不到返回 -1, index() 找不到抛 ValueError

# 判断方法（返回 bool）
print(f"\n--- 判断 ---")
print(f"  '123'.isdigit():       {'123'.isdigit()}")
print(f"  'abc'.isalpha():       {'abc'.isalpha()}")
print(f"  'abc123'.isalnum():    {'abc123'.isalnum()}")
print(f"  'Hello'.startswith('He'): {'Hello'.startswith('He')}")
print(f"  'Hello'.endswith('lo'):   {'Hello'.endswith('lo')}")
print(f"  '  '.isspace():        {'  '.isspace()}")

# 替换与分割
print(f"\n--- 替换与分割 ---")
sentence = "apple,banana,cherry,date"
print(f"  replace(',', ' | '): '{sentence.replace(',', ' | ')}'")
print(f"  split(','): {sentence.split(',')}")
print(f"  split(',', 2): {sentence.split(',', 2)}")   # 最多分割2次

multi_line = "line1\nline2\nline3"
print(f"  splitlines(): {multi_line.splitlines()}")

# 对齐与填充
print(f"\n--- 对齐与填充 ---")
print(f"  'hi'.center(10, '*'): '{'hi'.center(10, '*')}'")
print(f"  'hi'.ljust(10, '-'):  '{'hi'.ljust(10, '-')}'")
print(f"  'hi'.rjust(10, '.'):  '{'hi'.rjust(10, '.')}'")
print(f"  '42'.zfill(6):        '{'42'.zfill(6)}'")


# ----------------------------------------------------------
# 第三节：字符串格式化
# ----------------------------------------------------------
print("\n=== 第三节：字符串格式化 ===")

name = "Alice"
age = 25
score = 95.6789

# f-string（推荐，Python 3.6+）
print(f"\n--- f-string ---")
print(f"  基本: {name} is {age} years old")
print(f"  表达式: {name.upper()} 明年 {age + 1} 岁")
print(f"  精度: 分数 = {score:.2f}")
print(f"  百分比: {0.856:.1%}")
print(f"  千分位: {12345678:,}")
print(f"  进制: 255 = 0x{255:x} = 0b{255:b} = 0o{255:o}")
print(f"  对齐: |{name:<10}| |{name:>10}| |{name:^10}|")
print(f"  填充: |{name:*^12}|")
print(f"  调试: {name=} {age=}")       # Python 3.8+ 调试语法

# f-string 中的日期格式
from datetime import datetime
now = datetime(2024, 3, 15, 14, 30, 0)
print(f"  日期: {now:%Y-%m-%d %H:%M:%S}")
print(f"  中文日期: {now:%Y年%m月%d日}")

# format() 方法
print(f"\n--- str.format() ---")
print("  {} is {} years old".format(name, age))
print("  {0} {1} {0}".format("A", "B"))        # 索引引用
print("  {n} -> {a}".format(n=name, a=age))    # 命名引用

# % 格式化（旧式，了解即可）
print(f"\n--- % 格式化（旧式） ---")
print("  %s is %d years old" % (name, age))
print("  score: %.2f" % score)


# ----------------------------------------------------------
# 第四节：文件读写
# ----------------------------------------------------------
print("\n=== 第四节：文件读写 ===")

# 使用临时目录演示文件操作
tmp_dir = Path(tempfile.mkdtemp())

# === 写入文件 ===
# open() 模式:
#   'r'  — 只读（默认）
#   'w'  — 写入（覆盖已有内容）
#   'a'  — 追加
#   'x'  — 创建（文件已存在则报错）
#   'rb'/'wb'/'ab' — 二进制模式
#   'r+'/'w+' — 读写模式

# with 语句自动关闭文件（推荐使用）
file_path = tmp_dir / "test.txt"

with open(file_path, "w", encoding="utf-8") as f:
    f.write("第一行：Hello, Python!\n")
    f.write("第二行：文件操作很简单\n")
    f.writelines(["第三行：writelines\n", "第四行：批量写入\n"])

print(f"  写入完成: {file_path}")

# === 读取文件 ===
print("\n--- 读取整个文件 ---")
with open(file_path, "r", encoding="utf-8") as f:
    content = f.read()
    print(f"  内容:\n{content}")

print("--- 逐行读取 ---")
with open(file_path, "r", encoding="utf-8") as f:
    for line_num, line in enumerate(f, 1):
        print(f"  {line_num}: {line.rstrip()}")  # rstrip 去除行尾换行符

print("\n--- readlines() ---")
with open(file_path, "r", encoding="utf-8") as f:
    lines = f.readlines()
    print(f"  行数: {len(lines)}")
    print(f"  第一行: {lines[0].strip()}")

# === 追加内容 ===
with open(file_path, "a", encoding="utf-8") as f:
    f.write("第五行：追加的内容\n")

print("\n  追加后文件行数:", end=" ")
with open(file_path, "r", encoding="utf-8") as f:
    print(len(f.readlines()))

# === 二进制文件操作 ===
bin_path = tmp_dir / "data.bin"
with open(bin_path, "wb") as f:
    f.write(b"\x00\x01\x02\xff")

with open(bin_path, "rb") as f:
    data = f.read()
    print(f"\n  二进制数据: {data}")
    print(f"  十六进制: {data.hex()}")

# === 异常处理 ===
print("\n--- 文件异常处理 ---")
try:
    with open("不存在的文件.txt", "r") as f:
        f.read()
except FileNotFoundError as e:
    print(f"  文件未找到: {e}")


# ----------------------------------------------------------
# 第五节：pathlib 路径处理
# ----------------------------------------------------------
print("\n=== 第五节：pathlib 路径处理 ===")

# pathlib 是 Python 3.4+ 推荐的路径操作方式（面向对象）
p = Path(tmp_dir)

print(f"  当前路径: {p}")
print(f"  是否存在: {p.exists()}")
print(f"  是否是目录: {p.is_dir()}")
print(f"  绝对路径: {p.resolve()}")

# 路径拼接（/ 运算符）
new_path = p / "subdir" / "file.txt"
print(f"\n  拼接: {new_path}")
print(f"  父目录: {new_path.parent}")
print(f"  文件名: {new_path.name}")
print(f"  文件干: {new_path.stem}")
print(f"  后缀名: {new_path.suffix}")

# 创建目录
sub_dir = p / "my_folder"
sub_dir.mkdir(exist_ok=True)
print(f"\n  创建目录: {sub_dir}")

# 列出目录内容
print(f"\n  目录内容:")
for item in sorted(p.iterdir()):
    kind = "📁" if item.is_dir() else "📄"
    print(f"    {kind} {item.name}")

# glob 匹配
print(f"\n  匹配 *.txt:")
for txt_file in p.glob("*.txt"):
    print(f"    {txt_file.name}")

# 读写快捷方法
quick_file = p / "quick.txt"
quick_file.write_text("快捷写入的内容", encoding="utf-8")
print(f"\n  read_text: {quick_file.read_text(encoding='utf-8')}")

# 获取文件信息
stat = file_path.stat()
print(f"\n  文件大小: {stat.st_size} 字节")

# 删除临时文件（清理）
import shutil
shutil.rmtree(tmp_dir)
print(f"\n  已清理临时目录")


# ----------------------------------------------------------
# 第六节：实用字符串技巧
# ----------------------------------------------------------
print("\n=== 第六节：实用字符串技巧 ===")

# 1) 多行字符串处理
long_text = """
    这是一段带有缩进的多行文本。
    每一行前面都有空格。
    我们想去除公共缩进。
"""
import textwrap
print(f"  dedent: \n{textwrap.dedent(long_text).strip()}")
print(f"  indent: \n{textwrap.indent('hello\nworld', '  > ')}")

# 2) 字符串翻译表
text = "Hello World"
table = str.maketrans("aeiou", "12345")
print(f"\n  翻译: '{text}' -> '{text.translate(table)}'")

# 3) 判断字符串是否只包含特定字符
import string
password = "Passw0rd!"
has_upper = any(c.isupper() for c in password)
has_lower = any(c.islower() for c in password)
has_digit = any(c.isdigit() for c in password)
has_special = any(c in string.punctuation for c in password)
print(f"\n  密码强度检查 '{password}':")
print(f"    大写: {has_upper}, 小写: {has_lower}")
print(f"    数字: {has_digit}, 特殊字符: {has_special}")

# 4) 字符串反转
s = "Python"
print(f"\n  反转 '{s}': '{s[::-1]}'")
print(f"  reversed: {''.join(reversed(s))}")

# 5) Unicode 与编码
text = "你好Python"
print(f"\n  字符串: '{text}'")
print(f"  字符数: {len(text)}")
print(f"  UTF-8 字节数: {len(text.encode('utf-8'))}")
print(f"  编码: {text.encode('utf-8')}")
print(f"  解码: {text.encode('utf-8').decode('utf-8')}")

# 6) 字符串模板
from string import Template
tmpl = Template("$name 的成绩是 $score 分")
print(f"\n  Template: {tmpl.substitute(name='小明', score=95)}")


# ==========================================================
# 练习题
# ==========================================================
"""
【练习 1】
    编写函数 format_phone(number: str) -> str
    将手机号格式化为 "138-1234-5678" 的形式。
    输入可能是 "13812345678" 或 "138 1234 5678"。

【练习 2】
    编写函数 count_file_stats(filepath: str) -> tuple
    返回文件的 (行数, 单词数, 字符数)。
    类似 Linux 的 wc 命令。

【练习 3】
    编写程序：
    a) 创建一个 CSV 格式的文件（逗号分隔）
    b) 读取并解析为字典列表
    c) 按某个字段排序后写入新文件

【练习 4】
    实现一个简单的日志记录器：
    - 每次调用 log(message) 将 "[时间戳] message" 追加到文件
    - 支持读取最近 N 条日志

【练习 5】
    编写函数 clean_text(text: str) -> str
    清洗文本：去除多余空白、统一换行符、去除 HTML 标签。

【练习 6】
    遍历指定目录，找出所有 .py 文件，
    统计每个文件的行数和总字节数，输出汇总报告。
"""

print("\n=== 文件结束 ===")
