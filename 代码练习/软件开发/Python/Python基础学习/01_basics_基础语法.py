"""
==========================================================
  01_basics_基础语法.py — Python 从零基础开始
==========================================================

【学习目标】
    1. 理解变量与赋值
    2. 掌握 Python 的基本数据类型（int / float / str / bool / None）
    3. 学会使用 print() 输出与 input() 输入
    4. 掌握算术、比较、逻辑、赋值运算符
    5. 了解类型转换

【前置知识】
    无（本文件为整个系列的第一课）

【运行方式】
    python 01_basics_基础语法.py

==========================================================
"""

# ----------------------------------------------------------
# 第一节：变量与赋值
# ----------------------------------------------------------
# Python 是动态类型语言：变量不需要声明类型，赋值即创建。
# 变量名规则：
#   - 只能包含字母、数字、下划线，且不能以数字开头
#   - 区分大小写（age 和 Age 是两个不同变量）
#   - 不能使用 Python 关键字（if, for, class ...）

name = "小明"          # 字符串类型
age = 20               # 整数类型
height = 1.75          # 浮点数类型
is_student = True      # 布尔类型

print("=== 第一节：变量与赋值 ===")
print(f"姓名: {name}")
print(f"年龄: {age}")
print(f"身高: {height} m")
print(f"是学生吗: {is_student}")

# 多重赋值：同时给多个变量赋值
x, y, z = 1, 2, 3
print(f"\nx={x}, y={y}, z={z}")

# 交换两个变量的值（Python 特色，无需临时变量）
x, y = y, x
print(f"交换后: x={x}, y={y}")

# 链式赋值：多个变量指向同一个值
a = b = c = 0
print(f"链式赋值: a={a}, b={b}, c={c}")


# ----------------------------------------------------------
# 第二节：基本数据类型
# ----------------------------------------------------------
print("\n=== 第二节：基本数据类型 ===")

# 1) 整数 int — 任意精度，不会溢出
integer_val = 42
big_int = 10 ** 100          # Python 支持超大整数
negative = -7
print(f"整数: {integer_val}, 大整数位数: {len(str(big_int))}, 负数: {negative}")

# 不同进制表示
hex_val = 0xFF               # 十六进制 = 255
oct_val = 0o17               # 八进制   = 15
bin_val = 0b1010             # 二进制   = 10
print(f"十六进制 0xFF = {hex_val}, 八进制 0o17 = {oct_val}, 二进制 0b1010 = {bin_val}")

# 2) 浮点数 float — 遵循 IEEE 754 双精度
float_val = 3.14159
sci_val = 2.5e3              # 科学计数法 = 2500.0
print(f"浮点数: {float_val}, 科学计数法: {sci_val}")

# 浮点精度问题（所有语言通病）
print(f"0.1 + 0.2 = {0.1 + 0.2}")           # 不会精确等于 0.3
print(f"是否等于0.3: {0.1 + 0.2 == 0.3}")    # False!

# 3) 字符串 str — 不可变序列
single = '单引号字符串'
double = "双引号字符串"
multi = """多行
字符串"""
print(f"\n单引号: {single}")
print(f"双引号: {double}")
print(f"多行: {multi}")

# 4) 布尔 bool — 只有 True / False
print(f"\nTrue 的整数形式: {int(True)}")    # 1
print(f"False 的整数形式: {int(False)}")   # 0

# 5) NoneType — 表示"空"或"无值"
nothing = None
print(f"\nNone 值: {nothing}, 类型: {type(nothing)}")


# ----------------------------------------------------------
# 第三节：type() 与类型转换
# ----------------------------------------------------------
print("\n=== 第三节：type() 与类型转换 ===")

# type() 查看类型
print(f"type(42)      -> {type(42)}")
print(f"type(3.14)    -> {type(3.14)}")
print(f"type('hello') -> {type('hello')}")
print(f"type(True)    -> {type(True)}")
print(f"type(None)    -> {type(None)}")

# 类型转换函数
print("\n--- 类型转换示例 ---")
print(f"int('123')    -> {int('123')}")       # str -> int
print(f"float('3.14') -> {float('3.14')}")    # str -> float
print(f"str(456)      -> '{str(456)}'")       # int -> str
print(f"int(3.99)     -> {int(3.99)}")        # float -> int（截断，非四舍五入）
print(f"round(3.99)   -> {round(3.99)}")      # 四舍五入
print(f"bool(0)       -> {bool(0)}")          # 0 -> False
print(f"bool('')      -> {bool('')}")         # 空串 -> False
print(f"bool('hi')    -> {bool('hi')}")       # 非空 -> True

# isinstance() — 判断类型（推荐使用）
print(f"\nisinstance(42, int): {isinstance(42, int)}")
print(f"isinstance(42, str): {isinstance(42, str)}")


# ----------------------------------------------------------
# 第四节：输入与输出
# ----------------------------------------------------------
print("\n=== 第四节：输入与输出 ===")

# print() 的高级用法
print("Hello", "World", sep=" | ", end="!\n")   # sep=分隔符, end=结尾字符
print("不换行", end="")
print(" ← 紧跟上一行")

# 格式化输出 — f-string（Python 3.6+，最推荐）
pi = 3.14159265
print(f"\n圆周率保留2位: {pi:.2f}")
print(f"圆周率保留4位: {pi:.4f}")
print(f"百分比: {0.856:.1%}")
print(f"千分位: {1234567:,}")
print(f"右对齐宽度10: |{42:>10}|")
print(f"左对齐宽度10: |{42:<10}|")
print(f"居中对齐宽度10: |{42:^10}|")
print(f"补零: {42:0>5}")

# input() — 从标准输入读取（返回的始终是 str）
# 注意：在实际运行中 input() 会阻塞等待用户输入
# 这里用注释演示用法：
# user_name = input("请输入你的名字: ")
# user_age = int(input("请输入年龄: "))   # 需手动转换类型
# print(f"你好, {user_name}! 你今年 {user_age} 岁。")

# 为了文件可以直接运行，这里用变量模拟输入
user_name = "访客"
user_age = 18
print(f"\n[模拟输入] 你好, {user_name}! 你今年 {user_age} 岁。")


# ----------------------------------------------------------
# 第五节：运算符
# ----------------------------------------------------------
print("\n=== 第五节：运算符 ===")

# 1) 算术运算符
print("--- 算术运算符 ---")
a, b = 17, 5
print(f"{a} + {b}  = {a + b}")      # 加
print(f"{a} - {b}  = {a - b}")      # 减
print(f"{a} * {b}  = {a * b}")      # 乘
print(f"{a} / {b}  = {a / b}")      # 除（结果始终为 float）
print(f"{a} // {b} = {a // b}")     # 整除（向下取整）
print(f"{a} % {b}  = {a % b}")      # 取余
print(f"{a} ** {b} = {a ** b}")     # 幂运算

# 2) 比较运算符 — 返回 bool
print("\n--- 比较运算符 ---")
print(f"5 == 5  -> {5 == 5}")
print(f"5 != 3  -> {5 != 3}")
print(f"5 > 3   -> {5 > 3}")
print(f"5 < 3   -> {5 < 3}")
print(f"5 >= 5  -> {5 >= 5}")
print(f"5 <= 4  -> {5 <= 4}")

# 链式比较（Python 特色）
age = 25
print(f"18 <= {age} < 60 -> {18 <= age < 60}")

# 3) 逻辑运算符
print("\n--- 逻辑运算符 ---")
print(f"True and False -> {True and False}")
print(f"True or False  -> {True or False}")
print(f"not True       -> {not True}")

# 短路求值
print(f"0 and 'hello'  -> {0 and 'hello'}")    # 返回 0（第一个假值）
print(f"'hi' or 'bye'  -> {'hi' or 'bye'}")     # 返回 'hi'（第一个真值）

# 4) 赋值运算符
print("\n--- 赋值运算符 ---")
n = 10
n += 5    # 等价于 n = n + 5
print(f"n += 5  -> {n}")
n -= 3
print(f"n -= 3  -> {n}")
n *= 2
print(f"n *= 2  -> {n}")
n //= 3
print(f"n //= 3 -> {n}")

# 5) 身份运算符与成员运算符
print("\n--- 身份与成员运算符 ---")
a = [1, 2, 3]
b = a           # b 和 a 指向同一对象
c = [1, 2, 3]   # c 是新的对象，值相同

print(f"a is b     -> {a is b}")       # True（同一对象）
print(f"a is c     -> {a is c}")       # False（不同对象）
print(f"a == c     -> {a == c}")       # True（值相等）
print(f"1 in a     -> {1 in a}")       # True（成员检测）
print(f"9 not in a -> {9 not in a}")   # True

# 6) 运算符优先级（从高到低）
# ** > 正负号 > * / // % > + - > 比较 > not > and > or
result = 2 + 3 * 4 ** 2   # 4**2=16, 3*16=48, 2+48=50
print(f"\n2 + 3 * 4 ** 2 = {result}")


# ----------------------------------------------------------
# 第六节：注释与代码风格
# ----------------------------------------------------------
print("\n=== 第六节：注释与代码风格 ===")

# 这是单行注释

"""
这是多行注释（实际上是多行字符串，
常被用作文档说明）
"""

# PEP 8 风格要点：
# - 缩进使用 4 个空格（不用 Tab）
# - 每行不超过 79 个字符
# - 运算符两侧加空格: x = 1 + 2
# - 逗号后加空格: print(a, b, c)
# - 变量名用小写下划线: my_variable
# - 常量用全大写: MAX_SIZE = 100

MAX_SIZE = 100
my_variable = "遵循 PEP 8"
print(f"常量 MAX_SIZE = {MAX_SIZE}")
print(f"变量 my_variable = '{my_variable}'")


# ==========================================================
# 练习题
# ==========================================================
"""
【练习 1】
    创建一个变量 temperature，赋值为你所在城市的当前温度（浮点数）。
    用 f-string 输出: "当前温度: XX.X°C"（保留1位小数）。

【练习 2】
    给定 seconds = 3661，请将其转换为 "X小时X分X秒" 的格式输出。
    提示: 使用 // 和 % 运算符。

【练习 3】
    输入一个三位数（如 123），分别输出其百位、十位、个位数字。
    提示: 百位 = n // 100, 十位 = n // 10 % 10, 个位 = n % 10

【练习 4】
    交换两个变量的值，分别用以下三种方法实现：
    a) 使用临时变量
    b) 使用 Python 多重赋值
    c) 使用加减法（不用临时变量）

【练习 5】
    判断一个年份是否为闰年。
    规则: 能被4整除但不能被100整除，或者能被400整除。
    用一行布尔表达式实现。
"""

print("\n=== 文件结束 ===")
