"""
==========================================================
  02_control_flow_流程控制.py — 条件判断与循环
==========================================================

【学习目标】
    1. 掌握 if / elif / else 条件分支
    2. 掌握 for 循环与 range()
    3. 掌握 while 循环
    4. 理解 break / continue / pass / else 子句
    5. 学会嵌套循环与常见循环模式

【前置知识】
    01_basics_基础语法.py — 变量、运算符、数据类型

==========================================================
"""

# ----------------------------------------------------------
# 第一节：if / elif / else 条件分支
# ----------------------------------------------------------
print("=== 第一节：条件分支 ===")

# 基本 if 语句
score = 85

if score >= 90:
    grade = "A（优秀）"
elif score >= 80:
    grade = "B（良好）"
elif score >= 70:
    grade = "C（中等）"
elif score >= 60:
    grade = "D（及格）"
else:
    grade = "F（不及格）"

print(f"分数 {score} -> 等级 {grade}")

# 多条件组合
age = 20
has_id = True

if age >= 18 and has_id:
    print("允许进入")
elif age < 18:
    print("未成年，禁止进入")
else:
    print("请出示证件")

# 三元表达式（条件表达式）
x = 10
result = "正数" if x > 0 else "非正数"
print(f"x={x} -> {result}")

# 真值测试：以下值被视为 False（假值）
# False, None, 0, 0.0, '', [], {}, set()
items = []
if not items:
    print("列表为空（利用假值判断）")

name = "Python"
if name:  # 非空字符串为 True
    print(f"名称有效: {name}")


# ----------------------------------------------------------
# 第二节：match-case 结构化模式匹配（Python 3.10+）
# ----------------------------------------------------------
print("\n=== 第二节：match-case（3.10+） ===")


def handle_command(command):
    """演示 match-case 的用法"""
    match command:
        case "quit" | "exit":       # 匹配多个值用 |
            return "退出程序"
        case "help":
            return "显示帮助"
        case str(s) if s.startswith("/"):   # 带守卫条件
            return f"执行命令: {s}"
        case _:                     # 默认分支（类似 else）
            return f"未知命令: {command}"


for cmd in ["quit", "help", "/run", "123"]:
    print(f"  {cmd!r:>10} -> {handle_command(cmd)}")

# 解构匹配（匹配序列和字典）
point = (0, 5)
match point:
    case (0, 0):
        print("原点")
    case (0, y):
        print(f"在 Y 轴上, y={y}")
    case (x, 0):
        print(f"在 X 轴上, x={x}")
    case (x, y):
        print(f"普通点 ({x}, {y})")


# ----------------------------------------------------------
# 第三节：for 循环
# ----------------------------------------------------------
print("\n=== 第三节：for 循环 ===")

# 基本 for 循环 — 遍历可迭代对象
print("遍历列表:")
fruits = ["苹果", "香蕉", "橘子"]
for fruit in fruits:
    print(f"  我喜欢吃{fruit}")

# range() 函数 — 生成整数序列
# range(stop)          从 0 到 stop-1
# range(start, stop)   从 start 到 stop-1
# range(start, stop, step)  指定步长
print("\nrange(5):", list(range(5)))
print("range(2, 8):", list(range(2, 8)))
print("range(0, 10, 2):", list(range(0, 10, 2)))
print("range(10, 0, -3):", list(range(10, 0, -3)))

# 使用 range 进行计数循环
print("\n1~5 的平方:")
for i in range(1, 6):
    print(f"  {i}^2 = {i**2}")

# enumerate() — 同时获取索引和值
print("\n带索引遍历:")
for index, fruit in enumerate(fruits, start=1):
    print(f"  第{index}个: {fruit}")

# zip() — 并行遍历多个序列
names = ["Alice", "Bob", "Charlie"]
scores = [90, 85, 92]
print("\nzip 并行遍历:")
for name, score in zip(names, scores):
    print(f"  {name}: {score}分")

# for-else 子句：循环正常结束（未 break）时执行 else
print("\nfor-else 示例:")
for n in range(2, 10):
    if n % 7 == 0:
        print(f"  找到 7 的倍数: {n}")
        break
else:
    print("  没有找到 7 的倍数")


# ----------------------------------------------------------
# 第四节：while 循环
# ----------------------------------------------------------
print("\n=== 第四节：while 循环 ===")

# 基本 while 循环
count = 1
print("while 计数:")
while count <= 5:
    print(f"  count = {count}")
    count += 1  # 务必更新条件，否则死循环

# while-else 子句
n = 10
while n > 0:
    if n == 5:
        print(f"\n  n 等于 5，提前退出")
        break
    n -= 1
else:
    print("  while 正常结束")

# 模拟 do-while（Python 没有 do-while）
print("\n模拟 do-while:")
value = 0
while True:
    value += 1
    print(f"  执行第 {value} 次")
    if value >= 3:
        break

# 避免浮点数累加误差，用整数计数
print("\n安全计数（避免浮点误差）:")
for i in range(5):
    print(f"  0.{i * 1}")


# ----------------------------------------------------------
# 第五节：break / continue / pass
# ----------------------------------------------------------
print("\n=== 第五节：break / continue / pass ===")

# break — 立即终止整个循环
print("break 示例（找到第一个偶数即停）:")
numbers = [1, 3, 5, 8, 9, 10]
for num in numbers:
    if num % 2 == 0:
        print(f"  找到偶数: {num}")
        break

# continue — 跳过本次迭代，进入下一次
print("\ncontinue 示例（跳过奇数）:")
for num in range(1, 8):
    if num % 2 != 0:
        continue
    print(f"  偶数: {num}")

# pass — 什么都不做（占位符）
print("\npass 示例:")
for num in range(3):
    if num == 1:
        pass  # 以后可能在这里添加逻辑
    else:
        print(f"  num = {num}")


# ----------------------------------------------------------
# 第六节：嵌套循环
# ----------------------------------------------------------
print("\n=== 第六节：嵌套循环 ===")

# 九九乘法表
print("九九乘法表:")
for i in range(1, 10):
    for j in range(1, i + 1):
        print(f"{j}x{i}={i*j:2d}", end="  ")
    print()  # 换行

# 打印图案
print("\n直角三角形图案:")
for row in range(1, 6):
    print("  " + "* " * row)

# 跳出多层循环的技巧：使用标志变量或函数
print("\n跳出多层循环:")
found = False
for i in range(3):
    for j in range(3):
        if i * j == 4:
            print(f"  找到 i={i}, j={j}")
            found = True
            break
    if found:
        break


# ----------------------------------------------------------
# 第七节：常见循环模式
# ----------------------------------------------------------
print("\n=== 第七节：常见循环模式 ===")

# 1) 累加求和
total = 0
for i in range(1, 101):
    total += i
print(f"1~100 的和: {total}")

# 2) 找最大值
data = [34, 67, 12, 89, 3, 56]
max_val = data[0]
for val in data:
    if val > max_val:
        max_val = val
print(f"列表最大值: {max_val}（内置 max() = {max(data)}）")

# 3) 计数
words = ["apple", "banana", "apple", "cherry", "apple"]
count = 0
for w in words:
    if w == "apple":
        count += 1
print(f"'apple' 出现次数: {count}")

# 4) 过滤
numbers = list(range(1, 21))
evens = []
for n in numbers:
    if n % 2 == 0:
        evens.append(n)
print(f"1~20 的偶数: {evens}")

# 5) 反转
original = [1, 2, 3, 4, 5]
reversed_list = []
for i in range(len(original) - 1, -1, -1):
    reversed_list.append(original[i])
print(f"反转: {reversed_list}（内置 reversed = {list(reversed(original))}）")


# ==========================================================
# 练习题
# ==========================================================
"""
【练习 1】
    输入一个正整数 n，计算 1! + 2! + 3! + ... + n! 的值。

【练习 2】
    打印以下图案（菱形）：
        *
       ***
      *****
       ***
        *

【练习 3】
    找出 100~999 之间所有的"水仙花数"。
    水仙花数: 各位数字的立方和等于该数本身，如 153 = 1³+5³+3³

【练习 4】
    使用 while 循环实现猜数字游戏：
    - 程序预设一个 1~100 的随机数
    - 用户反复猜测，程序提示"大了"或"小了"
    - 猜中后输出猜测次数

【练习 5】
    给定列表 nums = [12, 45, 67, 23, 89, 34, 56]
    使用 for 循环找出其中所有的偶数并放入新列表，
    再对新列表降序排列后输出。

【练习 6】
    使用嵌套循环打印一个 5x5 的乘法表格，
    格式对齐，每格占 4 个字符宽度。
"""

print("\n=== 文件结束 ===")
