"""
==========================================================
  03_data_structures_数据结构.py — 列表、元组、字典、集合
==========================================================

【学习目标】
    1. 掌握列表（list）的创建、索引、切片、增删改查
    2. 掌握元组（tuple）的不可变特性与解包
    3. 掌握字典（dict）的键值对操作
    4. 掌握集合（set）的去重与集合运算
    5. 理解各数据结构的适用场景与性能差异

【前置知识】
    01_basics_基础语法.py, 02_control_flow_流程控制.py

==========================================================
"""

# ----------------------------------------------------------
# 第一节：列表 list — 有序、可变、允许重复
# ----------------------------------------------------------
print("=== 第一节：列表 list ===")

# 创建列表
fruits = ["苹果", "香蕉", "橘子", "葡萄", "西瓜"]
numbers = [1, 2, 3, 4, 5]
mixed = [1, "hello", 3.14, True, None]
empty = []
from_range = list(range(10))

print(f"水果列表: {fruits}")
print(f"混合列表: {mixed}")
print(f"range 创建: {from_range}")

# 索引（从 0 开始，负数从末尾开始）
print(f"\nfruits[0]  = {fruits[0]}")     # 第一个
print(f"fruits[-1] = {fruits[-1]}")     # 最后一个
print(f"fruits[2]  = {fruits[2]}")      # 第三个

# 切片 [start:stop:step]（左闭右开）
print(f"\nfruits[1:3]  = {fruits[1:3]}")     # 索引1到2
print(f"fruits[:3]   = {fruits[:3]}")       # 前3个
print(f"fruits[3:]   = {fruits[3:]}")       # 索引3到末尾
print(f"fruits[::2]  = {fruits[::2]}")      # 每隔一个
print(f"fruits[::-1] = {fruits[::-1]}")     # 反转

# 修改元素（列表可变）
fruits[1] = "芒果"
print(f"\n修改后: {fruits}")

# 常用方法
print("\n--- 列表常用方法 ---")
lst = [3, 1, 4, 1, 5, 9]
print(f"原始: {lst}")

lst.append(2)          # 末尾添加
print(f"append(2): {lst}")

lst.insert(0, 0)       # 指定位置插入
print(f"insert(0, 0): {lst}")

lst.extend([7, 8])     # 扩展（合并另一个列表）
print(f"extend([7, 8]): {lst}")

removed = lst.pop()    # 弹出末尾元素
print(f"pop() -> {removed}, 列表: {lst}")

lst.remove(1)          # 删除第一个匹配值
print(f"remove(1): {lst}")

lst.sort()             # 原地排序
print(f"sort(): {lst}")

lst.sort(reverse=True)  # 降序排序
print(f"sort(reverse=True): {lst}")

lst.reverse()          # 原地反转
print(f"reverse(): {lst}")

print(f"index(5): {lst.index(5)}")   # 查找索引
print(f"count(1): {lst.count(1)}")   # 统计出现次数
print(f"len(lst): {len(lst)}")       # 长度

# sorted() — 返回新列表，不修改原列表
original = [5, 2, 8, 1, 9]
print(f"\n原列表: {original}")
print(f"sorted(): {sorted(original)}")
print(f"sorted(reverse): {sorted(original, reverse=True)}")
print(f"sorted(key=len) for strings: "
      f"{sorted(['hi', 'hello', 'hey'], key=len)}")

# 列表拼接与重复
a = [1, 2]
b = [3, 4]
print(f"\n[1,2] + [3,4] = {a + b}")
print(f"[1,2] * 3 = {a * 3}")

# 成员检测
print(f"3 in [1,2,3] -> {3 in [1, 2, 3]}")

# 浅拷贝 vs 深拷贝
original = [1, [2, 3]]
shallow = original.copy()       # 浅拷贝
shallow[1].append(4)            # 修改嵌套对象会影响原始
print(f"\n浅拷贝问题: original={original}, shallow={shallow}")

import copy
original2 = [1, [2, 3]]
deep = copy.deepcopy(original2)  # 深拷贝
deep[1].append(4)
print(f"深拷贝安全: original2={original2}, deep={deep}")


# ----------------------------------------------------------
# 第二节：元组 tuple — 有序、不可变、允许重复
# ----------------------------------------------------------
print("\n=== 第二节：元组 tuple ===")

# 创建元组
point = (3, 4)
single = (42,)         # 单元素元组必须加逗号！
no_paren = 1, 2, 3     # 可以省略括号
empty_tuple = ()
from_list = tuple([1, 2, 3])

print(f"point: {point}")
print(f"单元素: {single}, 类型: {type(single)}")
print(f"无括号: {no_paren}")

# 元组不可变 — 以下操作会报错：
# point[0] = 10      # TypeError
# point.append(5)    # AttributeError

# 索引和切片（与列表相同）
print(f"\npoint[0] = {point[0]}")
print(f"point[-1] = {point[-1]}")

# 元组解包
x, y = point
print(f"解包: x={x}, y={y}")

# 星号解包
first, *rest = (1, 2, 3, 4, 5)
print(f"first={first}, rest={rest}")

*init, last = (1, 2, 3, 4, 5)
print(f"init={init}, last={last}")

# 元组的方法（只有两个）
t = (1, 2, 3, 2, 4, 2)
print(f"\ncount(2): {t.count(2)}")
print(f"index(3): {t.index(3)}")

# 命名元组 — 给元素命名
from collections import namedtuple
Point = namedtuple("Point", ["x", "y"])
p = Point(3, 4)
print(f"\n命名元组: p.x={p.x}, p.y={p.y}")

# 何时使用元组？
# - 数据不应被修改时（如坐标、RGB 值）
# - 作为字典的键（列表不行，因为列表可变）
# - 函数返回多个值时


# ----------------------------------------------------------
# 第三节：字典 dict — 键值对映射
# ----------------------------------------------------------
print("\n=== 第三节：字典 dict ===")

# 创建字典
student = {
    "name": "小明",
    "age": 20,
    "major": "计算机科学",
    "grades": [90, 85, 92],
}
empty_dict = {}
from_pairs = dict([("a", 1), ("b", 2)])
from_keys = dict.fromkeys(["x", "y", "z"], 0)

print(f"student: {student}")
print(f"from_pairs: {from_pairs}")
print(f"from_keys: {from_keys}")

# 访问元素
print(f"\nstudent['name']: {student['name']}")
# student['phone'] 会 KeyError，用 get() 更安全：
print(f"student.get('phone'): {student.get('phone')}")
print(f"student.get('phone', '未填写'): {student.get('phone', '未填写')}")

# 修改与添加
student["age"] = 21            # 修改已有键
student["phone"] = "138xxxx"   # 添加新键
print(f"\n修改后: {student}")

# 删除
del student["phone"]           # del 删除
popped = student.pop("major")  # pop 删除并返回值
print(f"pop('major'): {popped}")
print(f"删除后: {student}")

# 常用方法
print("\n--- 字典常用方法 ---")
d = {"a": 1, "b": 2, "c": 3}
print(f"keys():   {list(d.keys())}")
print(f"values(): {list(d.values())}")
print(f"items():  {list(d.items())}")

# 遍历字典
print("\n遍历字典:")
for key, value in d.items():
    print(f"  {key} -> {value}")

# setdefault — 键不存在时设置默认值
counts = {}
for char in "hello world":
    counts.setdefault(char, 0)
    counts[char] += 1
print(f"\n字符计数: {counts}")

# update — 合并字典
base = {"a": 1, "b": 2}
extra = {"b": 3, "c": 4}
base.update(extra)
print(f"update: {base}")

# Python 3.9+ 字典合并运算符
d1 = {"x": 1}
d2 = {"y": 2}
merged = d1 | d2         # 合并
print(f"d1 | d2 = {merged}")

# 字典排序
scores = {"Alice": 90, "Bob": 85, "Charlie": 92}
sorted_by_score = sorted(scores.items(), key=lambda item: item[1], reverse=True)
print(f"\n按分数排序: {sorted_by_score}")

# defaultdict — 自动初始化
from collections import defaultdict
word_groups = defaultdict(list)
words = ["apple", "banana", "avocado", "blueberry", "cherry"]
for word in words:
    word_groups[word[0]].append(word)
print(f"按首字母分组: {dict(word_groups)}")

# Counter — 计数器
from collections import Counter
text = "abracadabra"
counter = Counter(text)
print(f"\nCounter('{text}'): {counter}")
print(f"最常见2个: {counter.most_common(2)}")


# ----------------------------------------------------------
# 第四节：集合 set — 无序、不重复
# ----------------------------------------------------------
print("\n=== 第四节：集合 set ===")

# 创建集合
s1 = {1, 2, 3, 4, 5}
s2 = set([1, 2, 2, 3, 3, 3])   # 自动去重
empty_set = set()               # 注意: {} 是空字典，不是空集合！

print(f"s1: {s1}")
print(f"s2 (去重后): {s2}")

# 集合操作
s1.add(6)            # 添加
s1.discard(99)       # 删除（不存在不报错）
print(f"\nadd(6): {s1}")

# 集合运算
a = {1, 2, 3, 4, 5}
b = {4, 5, 6, 7, 8}
print(f"\na = {a}")
print(f"b = {b}")
print(f"并集 a | b    = {a | b}")
print(f"交集 a & b    = {a & b}")
print(f"差集 a - b    = {a - b}")
print(f"对称差 a ^ b  = {a ^ b}")

# 子集与超集
print(f"\n{{1,2}} <= a (子集): {{1,2}} <= a")
print(f"a >= {{1,2}} (超集): {a >= {1, 2}}")

# 集合的应用：快速去重
data = [1, 2, 2, 3, 3, 3, 4, 4, 4, 4]
unique = list(set(data))
print(f"\n去重: {data} -> {unique}")

# 成员检测性能：set 是 O(1)，list 是 O(n)
import time
big_list = list(range(100000))
big_set = set(range(100000))

start = time.perf_counter()
for _ in range(1000):
    99999 in big_list
list_time = time.perf_counter() - start

start = time.perf_counter()
for _ in range(1000):
    99999 in big_set
set_time = time.perf_counter() - start

print(f"\n成员检测 1000 次:")
print(f"  list: {list_time:.4f}s")
print(f"  set:  {set_time:.4f}s (快 {list_time/set_time:.0f} 倍)")

# frozenset — 不可变集合（可作为字典键）
fs = frozenset([1, 2, 3])
print(f"\nfrozenset: {fs}")


# ----------------------------------------------------------
# 第五节：数据结构对比与选择
# ----------------------------------------------------------
print("\n=== 第五节：数据结构对比 ===")

print("""
┌──────────┬────────┬────────┬────────┬────────┬──────────┐
│ 特性     │ list   │ tuple  │ dict   │ set    │ 适用场景 │
├──────────┼────────┼────────┼────────┼────────┼──────────┤
│ 有序     │ ✓      │ ✓      │ ✓(3.7+)│ ✗      │          │
│ 可变     │ ✓      │ ✗      │ ✓      │ ✓      │          │
│ 重复     │ ✓      │ ✓      │ 键不行 │ ✗      │          │
│ 索引     │ ✓      │ ✓      │ 键索引 │ ✗      │          │
│ 查找O(1) │ ✗      │ ✗      │ ✓      │ ✓      │          │
└──────────┴────────┴────────┴────────┴────────┴──────────┘

选择指南:
- 需要有序、可修改的集合 -> list
- 数据不应改变、用作字典键 -> tuple
- 需要键值映射、快速查找 -> dict
- 需要去重、集合运算 -> set
""")


# ==========================================================
# 练习题
# ==========================================================
"""
【练习 1】
    给定列表 nums = [5, 2, 9, 1, 5, 6, 2, 8]
    a) 去除重复元素并保持原有顺序
    b) 找出第二大的数
    c) 将列表按奇偶分成两个子列表

【练习 2】
    统计一段英文文本中每个单词出现的次数，
    按出现次数从高到低排序输出前 5 个单词。
    文本: "the quick brown fox jumps over the lazy dog the fox"

【练习 3】
    用字典实现一个简单的通讯录：
    - 支持添加联系人（姓名 -> 电话）
    - 支持按姓名查找
    - 支持删除联系人
    - 支持列出所有联系人

【练习 4】
    给定两个列表:
    list1 = [1, 2, 3, 4, 5, 6]
    list2 = [4, 5, 6, 7, 8, 9]
    使用集合运算找出:
    a) 两个列表的共同元素
    b) 只在 list1 中的元素
    c) 两个列表的所有不重复元素

【练习 5】
    创建一个列表，其中包含 5 个字典，每个字典表示一个学生
    （有 name, age, score 字段）。
    a) 找出分数最高的学生
    b) 按年龄排序
    c) 计算平均分
"""

print("\n=== 文件结束 ===")
