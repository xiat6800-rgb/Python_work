#模块化编程
# my_module.py

def greet(name):
  """This function greets the person passed in as a parameter."""
  print("Hello, " + name + "!")

def add(x, y):
  """This function adds two numbers and returns the result."""
  return x + y

# 模块级别的变量
module_variable = "This is a module variable"

# main.py

import my_module  # 导入整个模块

my_module.greet("Alice")  # 调用模块中的 greet 函数
result = my_module.add(5, 3) # 调用模块中的 add 函数
print(f"The sum is: {result}")
print(my_module.module_variable) #访问模块变量

# main.py

from my_module import greet, add

greet("Bob")  # 直接调用 greet 函数，无需使用 my_module.
result = add(10, 2) #直接调用add函数
print(f"The sum is: {result}")