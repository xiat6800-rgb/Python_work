"""
==========================================================
  07_exceptions_modules_异常与模块.py
==========================================================

【学习目标】
    1. 理解异常的概念与分类
    2. 掌握 try/except/else/finally 的用法
    3. 学会自定义异常类
    4. 理解模块（module）和包（package）的概念
    5. 掌握 import 的各种形式
    6. 了解常用标准库模块

【前置知识】
    01~06 文件的基础知识

==========================================================
"""

import sys
import os
import math
import random
import json
from collections import OrderedDict
from pathlib import Path
from datetime import datetime as dt

# ----------------------------------------------------------
# 第一节：异常基础
# ----------------------------------------------------------
print("=== 第一节：异常基础 ===")

# 常见内置异常类型：
# - ValueError:      值错误（如 int('abc')）
# - TypeError:       类型错误（如 '2' + 2）
# - KeyError:        字典键不存在
# - IndexError:      索引越界
# - FileNotFoundError: 文件不存在
# - ZeroDivisionError: 除零错误
# - AttributeError:  属性不存在
# - NameError:       名称未定义
# - IOError:         输入输出错误
# - StopIteration:   迭代器耗尽

# 演示常见异常（用 try 捕获以继续运行）
demo_cases = [
    ("int('abc')", lambda: int('abc')),
    ("'2' + 2", lambda: '2' + 2),
    ("{'a':1}['b']", lambda: {'a': 1}['b']),
    ("[1,2][5]", lambda: [1, 2][5]),
    ("1/0", lambda: 1 / 0),
    ("None.attr", lambda: None.attr),
]

print("  常见异常演示:")
for desc, func in demo_cases:
    try:
        func()
    except Exception as e:
        print(f"    {desc:20s} -> {type(e).__name__}: {e}")


# ----------------------------------------------------------
# 第二节：try / except / else / finally
# ----------------------------------------------------------
print("\n=== 第二节：异常处理结构 ===")

# 基本结构
def safe_divide(a, b):
    """安全的除法，演示完整的异常处理结构"""
    try:
        result = a / b
    except ZeroDivisionError:
        print(f"    错误: 除数不能为零 ({a}/{b})")
        return None
    except TypeError as e:
        print(f"    类型错误: {e}")
        return None
    else:
        # try 块没有异常时执行
        print(f"    成功: {a}/{b} = {result}")
        return result
    finally:
        # 无论是否有异常都会执行（常用于清理资源）
        print(f"    [finally] 计算完毕")


print("  测试 safe_divide:")
safe_divide(10, 3)
safe_divide(10, 0)
safe_divide("10", 3)

# 捕获多个异常
print("\n  捕获多种异常:")
try:
    # 可能抛出多种异常的代码
    data = {"key": "value"}
    print(f"    data['missing']")
    result = data["missing"]
except (KeyError, IndexError) as e:
    print(f"    查找失败: {type(e).__name__} - {e}")

# 捕获所有异常（慎用）
try:
    risky_operation = 1 / 0
except Exception as e:
    print(f"    通用捕获: {type(e).__name__} - {e}")

# 异常链 — raise ... from ...
print("\n  异常链:")


def process_data(data):
    try:
        value = int(data)
    except ValueError as e:
        raise TypeError(f"无法处理数据: {data}") from e


try:
    process_data("abc")
except TypeError as e:
    print(f"    {e}")
    print(f"    原因: {e.__cause__}")


# ----------------------------------------------------------
# 第三节：自定义异常
# ----------------------------------------------------------
print("\n=== 第三节：自定义异常 ===")


class AppError(Exception):
    """应用程序基础异常类"""

    def __init__(self, message: str, error_code: int = 0):
        super().__init__(message)
        self.error_code = error_code


class ValidationError(AppError):
    """数据验证异常"""

    def __init__(self, field: str, message: str):
        super().__init__(f"字段 '{field}' 验证失败: {message}", error_code=400)
        self.field = field


class NotFoundError(AppError):
    """资源未找到异常"""

    def __init__(self, resource: str, identifier):
        super().__init__(f"{resource}(id={identifier}) 不存在", error_code=404)
        self.resource = resource
        self.identifier = identifier


class PermissionDeniedError(AppError):
    """权限不足异常"""

    def __init__(self, user: str, action: str):
        super().__init__(f"用户 '{user}' 无权执行: {action}", error_code=403)
        self.user = user


# 使用自定义异常
def validate_age(age):
    if not isinstance(age, int):
        raise ValidationError("age", "年龄必须是整数")
    if age < 0 or age > 150:
        raise ValidationError("age", f"年龄 {age} 不在有效范围 (0-150)")
    return True


def find_user(users: dict, user_id: int):
    if user_id not in users:
        raise NotFoundError("User", user_id)
    return users[user_id]


# 测试自定义异常
test_cases = [
    ("validate_age(25)", lambda: validate_age(25)),
    ("validate_age(-5)", lambda: validate_age(-5)),
    ("validate_age('abc')", lambda: validate_age('abc')),
    ("find_user({}, 1)", lambda: find_user({}, 1)),
]

for desc, func in test_cases:
    try:
        result = func()
        print(f"  {desc:25s} -> OK: {result}")
    except AppError as e:
        print(f"  {desc:25s} -> [{e.error_code}] {e}")


# ----------------------------------------------------------
# 第四节：异常处理最佳实践
# ----------------------------------------------------------
print("\n=== 第四节：最佳实践 ===")

# 1) 精确捕获 — 不要裸 except
print("  1) 精确捕获异常类型（不要裸 except）")

# 2) EAFP 模式（先做再处理）vs LBYL 模式（先检查再做）
data_dict = {"a": 1, "b": 2}

# EAFP (Easier to Ask Forgiveness than Permission) — Python 风格
try:
    value = data_dict["c"]
except KeyError:
    value = "默认值"

# LBYL (Look Before You Leap) — 其他语言风格
if "c" in data_dict:
    value = data_dict["c"]
else:
    value = "默认值"

print(f"  2) EAFP vs LBYL: value = {value}")

# 3) 使用 else 分离正常逻辑
print("  3) 用 else 分离正常逻辑:")
try:
    num = int("42")
except ValueError:
    print("    转换失败")
else:
    print(f"    转换成功: {num}")

# 4) 异常中不要沉默忽略
print("  4) 至少记录异常信息:")
try:
    result = 10 / 0
except ZeroDivisionError as e:
    # 不要 pass，至少要记录
    print(f"    记录异常: {e}")


# ----------------------------------------------------------
# 第五节：模块与导入
# ----------------------------------------------------------
print("\n=== 第五节：模块与导入 ===")

# import 的各种形式：
# 1) import module            — 导入整个模块
# 2) from module import name  — 导入特定名称
# 3) from module import *     — 导入所有（不推荐）
# 4) import module as alias   — 别名
# 5) from module import name as alias

print(f"  sys.version: {sys.version[:20]}...")
print(f"  sys.platform: {sys.platform}")
print(f"  os.name: {os.name}")
print(f"  math.pi: {math.pi}")
print(f"  math.sqrt(16): {math.sqrt(16)}")
print(f"  random.randint(1,10): {random.randint(1, 10)}")

# __name__ 变量
# 当文件被直接运行时 __name__ == '__main__'
# 当文件被导入时 __name__ == 模块名
print(f"\n  当前 __name__ = '{__name__}'")

# 模块搜索路径
print(f"\n  sys.path 前3项:")
for p in sys.path[:3]:
    print(f"    {p}")


# ----------------------------------------------------------
# 第六节：常用标准库模块
# ----------------------------------------------------------
print("\n=== 第六节：常用标准库 ===")

# os 模块 — 操作系统接口
print("--- os ---")
print(f"  当前目录: {os.getcwd()[:50]}...")
print(f"  环境变量 PATH 存在: {'PATH' in os.environ}")
print(f"  路径拼接: {os.path.join('folder', 'file.txt')}")
print(f"  文件扩展名: {os.path.splitext('test.py')}")

# sys 模块 — 系统相关
print("\n--- sys ---")
print(f"  Python 版本: {sys.version_info[:3]}")
print(f"  最大整数位: {sys.maxsize}")
print(f"  模块数量: {len(sys.modules)}")

# json 模块 — JSON 处理
print("\n--- json ---")
data = {"name": "小明", "age": 20, "scores": [90, 85]}
json_str = json.dumps(data, ensure_ascii=False, indent=2)
print(f"  序列化:\n{json_str}")
parsed = json.loads(json_str)
print(f"  反序列化: {parsed['name']}")

# collections 模块
print("\n--- collections ---")
from collections import Counter, defaultdict, deque

counter = Counter("abracadabra")
print(f"  Counter: {counter.most_common(3)}")

dd = defaultdict(list)
dd["fruits"].append("apple")
print(f"  defaultdict: {dict(dd)}")

dq = deque([1, 2, 3], maxlen=5)
dq.append(4)
dq.appendleft(0)
print(f"  deque: {dq}")

# itertools 模块 — 高效迭代工具
print("\n--- itertools ---")
import itertools

print(f"  chain: {list(itertools.chain([1,2], [3,4]))}")
print(f"  product: {list(itertools.product('AB', '12'))}")
print(f"  combinations: {list(itertools.combinations([1,2,3], 2))}")
print(f"  permutations: {list(itertools.permutations([1,2,3], 2))}")

# functools 模块
print("\n--- functools ---")
from functools import lru_cache, reduce


@lru_cache(maxsize=128)
def expensive_calc(n):
    """带缓存的计算"""
    return sum(i * i for i in range(n))


print(f"  lru_cache: expensive_calc(100) = {expensive_calc(100)}")
print(f"  reduce: {reduce(lambda a, b: a * b, range(1, 6))}")  # 5! = 120


# ----------------------------------------------------------
# 第七节：包结构
# ----------------------------------------------------------
print("\n=== 第七节：包结构 ===")

print("""
  包（package）是包含 __init__.py 的目录，用于组织模块：

  my_package/
      __init__.py          # 包初始化文件（可以为空）
      module_a.py          # 子模块 A
      module_b.py          # 子模块 B
      sub_package/
          __init__.py
          module_c.py      # 子包中的模块

  导入方式：
      import my_package.module_a
      from my_package import module_b
      from my_package.sub_package import module_c
      from my_package.sub_package.module_c import some_function

  __init__.py 的作用：
      1. 标识目录为 Python 包
      2. 可以定义 __all__ 控制 from ... import * 的行为
      3. 可以在包被导入时执行初始化代码
      4. 可以简化子模块的导入路径
""")

# __all__ 示例
__all__ = ["AppError", "ValidationError", "NotFoundError"]


# ----------------------------------------------------------
# 第八节：if __name__ == '__main__' 模式
# ----------------------------------------------------------
print("\n=== 第八节：main 模式 ===")

print("""
  每个 Python 文件都有 __name__ 变量：
  - 直接运行时: __name__ == '__main__'
  - 被导入时:   __name__ == '模块名'

  标准写法：
      def main():
          # 主程序逻辑
          ...

      if __name__ == '__main__':
          main()

  好处：
  - 文件既可以作为脚本运行，也可以被其他模块导入
  - 测试代码不会在被导入时执行
""")


def main():
    """本文件的主函数"""
    print("  这是 main() 函数的输出")


# 仅在直接运行此文件时执行
if __name__ == "__main__":
    main()


# ==========================================================
# 练习题
# ==========================================================
"""
【练习 1】
    编写函数 safe_get(data, key, default=None)
    安全地从字典获取值，捕获所有可能的异常。

【练习 2】
    创建自定义异常层次：
    - NetworkError (基类)
    - ConnectionTimeoutError(NetworkError)
    - DNSResolutionError(NetworkError)
    - HTTPError(NetworkError): 包含 status_code 属性
    编写函数模拟网络请求，随机抛出不同异常并处理。

【练习 3】
    编写一个带重试机制的函数装饰器 @retry(max_attempts=3)
    当函数抛出指定异常时自动重试。

【练习 4】
    使用 json 模块实现配置管理：
    - load_config(filepath) -> dict
    - save_config(filepath, config)
    - 如果文件不存在则创建默认配置
    - 如果 JSON 格式错误则优雅地报错

【练习 5】
    创建一个简单的包结构：
    my_math/
        __init__.py
        basic.py   (加减乘除)
        advanced.py (幂运算、开方、对数)
    并从外部导入使用。
"""

print("\n=== 文件结束 ===")
