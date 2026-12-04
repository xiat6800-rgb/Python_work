"""
==========================================================
  06_oop_面向对象.py - 类与对象、继承、多态、封装
==========================================================

【学习目标】
    1. 理解面向对象编程的核心概念
    2. 掌握类的定义、实例化、属性与方法
    3. 理解继承与多态
    4. 掌握封装（私有属性、property 装饰器）
    5. 了解特殊方法（魔术方法）
    6. 学会使用类方法、静态方法、抽象类

【前置知识】
    01~05 文件的基础知识，特别是函数字典部分

==========================================================
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field

# ----------------------------------------------------------
# 第一节：类与对象基础
# ----------------------------------------------------------
print("=== 第一节：类与对象基础 ===")


class Dog:
    """一个简单的狗类"""

    # 类属性（所有实例共享）
    species = "Canis familiaris"

    def __init__(self, name: str, age: int):
        """构造方法 - 创建对象时自动调用"""
        self.name = name
        self.age = age

    def bark(self) -> str:
        """实例方法"""
        return f"{self.name} 说: 汪汪！"

    def info(self) -> str:
        return f"{self.name}, {self.age}岁, {self.species}"


# 创建实例
dog1 = Dog("旺财", 3)
dog2 = Dog("小白", 1)

print(f"  dog1.bark(): {dog1.bark()}")
print(f"  dog2.info(): {dog2.info()}")
print(f"  Dog.species: {Dog.species}")
print(f"  type(dog1): {type(dog1)}")
print(f"  isinstance(dog1, Dog): {isinstance(dog1, Dog)}")


# ----------------------------------------------------------
# 第二节：特殊方法（魔术方法）
# ----------------------------------------------------------
print("\n=== 第二节：特殊方法 ===")


class Vector:
    """二维向量 - 演示各种特殊方法"""

    def __init__(self, x: float, y: float):
        self.x = x
        self.y = y

    def __str__(self) -> str:
        """print() 时调用，面向用户的友好表示"""
        return f"Vector({self.x}, {self.y})"

    def __repr__(self) -> str:
        """调试时调用，面向开发者的精确表示"""
        return f"Vector(x={self.x!r}, y={self.y!r})"

    def __add__(self, other: "Vector") -> "Vector":
        return Vector(self.x + other.x, self.y + other.y)

    def __sub__(self, other: "Vector") -> "Vector":
        return Vector(self.x - other.x, self.y - other.y)

    def __mul__(self, scalar: float) -> "Vector":
        return Vector(self.x * scalar, self.y * scalar)

    def __abs__(self) -> float:
        return (self.x ** 2 + self.y ** 2) ** 0.5

    def __eq__(self, other) -> bool:
        if not isinstance(other, Vector):
            return NotImplemented
        return self.x == other.x and self.y == other.y

    def __lt__(self, other: "Vector") -> bool:
        return abs(self) < abs(other)

    def __bool__(self) -> bool:
        return abs(self) != 0

    def __len__(self) -> int:
        return 2

    def __getitem__(self, index: int) -> float:
        if index == 0:
            return self.x
        elif index == 1:
            return self.y
        raise IndexError(f"向量索引超出范围: {index}")

    def __hash__(self) -> int:
        return hash((self.x, self.y))


v1 = Vector(3, 4)
v2 = Vector(1, 2)

print(f"  v1 = {v1}")
print(f"  repr(v1) = {repr(v1)}")
print(f"  v1 + v2 = {v1 + v2}")
print(f"  v1 - v2 = {v1 - v2}")
print(f"  v1 * 3 = {v1 * 3}")
print(f"  abs(v1) = {abs(v1):.2f}")
print(f"  v1 == Vector(3,4): {v1 == Vector(3, 4)}")
print(f"  v1 > v2: {v1 > v2}")
print(f"  bool(Vector(0,0)): {bool(Vector(0, 0))}")
print(f"  v1[0]={v1[0]}, v1[1]={v1[1]}")


# ----------------------------------------------------------
# 第三节：封装 - 属性访问控制
# ----------------------------------------------------------
print("\n=== 第三节：封装 ===")


class BankAccount:
    """银行账户 - 演示封装"""

    def __init__(self, owner: str, balance: float = 0):
        self.owner = owner           # 公有属性
        self._bank = "中国银行"       # 受保护属性（约定）
        self.__balance = balance      # 私有属性（名称改编）

    @property
    def balance(self) -> float:
        """只读属性 - getter"""
        return self.__balance

    @balance.setter
    def balance(self, value: float):
        """可写属性 - setter（带验证）"""
        if value < 0:
            raise ValueError("余额不能为负数")
        self.__balance = value

    def deposit(self, amount: float) -> None:
        if amount <= 0:
            raise ValueError("存款金额必须大于0")
        self.__balance += amount
        print(f"  存入 {amount:.2f}，余额 {self.__balance:.2f}")

    def withdraw(self, amount: float) -> None:
        if amount > self.__balance:
            raise ValueError("余额不足")
        self.__balance -= amount
        print(f"  取出 {amount:.2f}，余额 {self.__balance:.2f}")


account = BankAccount("小明", 1000)
print(f"  持有人: {account.owner}")
print(f"  余额 (property): {account.balance}")
account.deposit(500)
account.withdraw(200)
print(f"  最终余额: {account.balance}")


class Circle:
    """计算属性示例"""

    def __init__(self, radius: float):
        self._radius = radius

    @property
    def radius(self) -> float:
        return self._radius

    @radius.setter
    def radius(self, value: float):
        if value <= 0:
            raise ValueError("半径必须大于0")
        self._radius = value

    @property
    def area(self) -> float:
        """计算属性（只读）"""
        return 3.14159 * self._radius ** 2


c = Circle(5)
print(f"\n  圆: radius={c.radius}, area={c.area:.2f}")


# ----------------------------------------------------------
# 第四节：继承与多态
# ----------------------------------------------------------
print("\n=== 第四节：继承与多态 ===")


class Animal:
    """基类（父类）"""

    def __init__(self, name: str, sound: str):
        self.name = name
        self.sound = sound

    def speak(self) -> str:
        return f"{self.name} 说: {self.sound}"


class Cat(Animal):
    def __init__(self, name: str, indoor: bool = True):
        super().__init__(name, "喵~")
        self.indoor = indoor

    def speak(self) -> str:
        """方法重写"""
        base = super().speak()
        return f"{base} (室内猫)" if self.indoor else base


class Dog2(Animal):
    def __init__(self, name: str, breed: str):
        super().__init__(name, "汪!")
        self.breed = breed

    def speak(self) -> str:
        return f"{self.name} ({self.breed}) 说: {self.sound}"


class Duck(Animal):
    def __init__(self, name: str):
        super().__init__(name, "嘎嘎")


# 多态演示
animals = [Cat("咪咪"), Dog2("旺财", "柴犬"), Duck("唐老鸭")]
print("  多态演示:")
for animal in animals:
    print(f"    {animal.speak()}")

print(f"\n  isinstance(Cat, Animal): {isinstance(animals[0], Animal)}")
print(f"  issubclass(Cat, Animal): {issubclass(Cat, Animal)}")


# 多重继承
class Flyable:
    def fly(self) -> str:
        return "我能飞！"


class Swimmable:
    def swim(self) -> str:
        return "我能游泳！"


class SuperDuck(Duck, Flyable, Swimmable):
    pass


donald = SuperDuck("唐老鸭")
print(f"\n  多重继承: {donald.speak()}, {donald.fly()}, {donald.swim()}")
print(f"  MRO: {[c.__name__ for c in SuperDuck.__mro__]}")


# ----------------------------------------------------------
# 第五节：抽象基类
# ----------------------------------------------------------
print("\n=== 第五节：抽象基类 ===")


class Shape(ABC):
    """抽象基类 - 定义接口规范"""

    @abstractmethod
    def area(self) -> float:
        ...

    @abstractmethod
    def perimeter(self) -> float:
        ...

    def describe(self) -> str:
        return (f"{self.__class__.__name__}: "
                f"面积={self.area():.2f}, 周长={self.perimeter():.2f}")


class Rectangle(Shape):
    def __init__(self, width: float, height: float):
        self.width = width
        self.height = height

    def area(self) -> float:
        return self.width * self.height

    def perimeter(self) -> float:
        return 2 * (self.width + self.height)


class CircleShape(Shape):
    def __init__(self, radius: float):
        self.radius = radius

    def area(self) -> float:
        return 3.14159 * self.radius ** 2

    def perimeter(self) -> float:
        return 2 * 3.14159 * self.radius


# shape = Shape()  # TypeError! 抽象类不能实例化
shapes = [Rectangle(3, 4), CircleShape(5)]
for s in shapes:
    print(f"  {s.describe()}")


# ----------------------------------------------------------
# 第六节：类方法与静态方法
# ----------------------------------------------------------
print("\n=== 第六节：类方法与静态方法 ===")


class Date:
    def __init__(self, year: int, month: int, day: int):
        self.year = year
        self.month = month
        self.day = day

    @classmethod
    def from_string(cls, date_str: str) -> "Date":
        """类方法 - 工厂模式"""
        year, month, day = map(int, date_str.split("-"))
        return cls(year, month, day)

    @classmethod
    def today(cls) -> "Date":
        import datetime
        d = datetime.date.today()
        return cls(d.year, d.month, d.day)

    @staticmethod
    def is_valid(date_str: str) -> bool:
        """静态方法 - 工具函数"""
        try:
            parts = date_str.split("-")
            return len(parts) == 3 and all(p.isdigit() for p in parts)
        except Exception:
            return False

    def __str__(self) -> str:
        return f"{self.year:04d}-{self.month:02d}-{self.day:02d}"


d1 = Date(2024, 3, 15)
d2 = Date.from_string("2024-06-01")
d3 = Date.today()

print(f"  直接创建: {d1}")
print(f"  from_string: {d2}")
print(f"  today: {d3}")
print(f"  is_valid('2024-01-01'): {Date.is_valid('2024-01-01')}")
print(f"  is_valid('abc'): {Date.is_valid('abc')}")


# ----------------------------------------------------------
# 第七节：dataclass (Python 3.7+)
# ----------------------------------------------------------
print("\n=== 第七节：dataclass ===")


@dataclass
class Product:
    """dataclass 自动生成 __init__, __repr__, __eq__"""
    name: str
    price: float
    quantity: int = 0
    tags: list = field(default_factory=list)

    @property
    def total(self) -> float:
        return self.price * self.quantity

    def add_stock(self, amount: int) -> None:
        self.quantity += amount


p1 = Product("键盘", 299.0, 2, ["电子", "外设"])
p2 = Product("键盘", 299.0, 2, ["电子", "外设"])
p3 = Product("鼠标", 99.0, 5)

print(f"  p1: {p1}")
print(f"  p1 == p2: {p1 == p2}")
print(f"  p1.total: {p1.total}")
p1.add_stock(3)
print(f"  补货后: {p1}")


@dataclass(frozen=True, order=True)
class Point:
    """frozen=True 不可变, order=True 支持比较排序"""
    x: float
    y: float


points = [Point(3, 4), Point(1, 2), Point(5, 0)]
print(f"\n  排序: {sorted(points)}")


# ----------------------------------------------------------
# 第八节：组合优于继承
# ----------------------------------------------------------
print("\n=== 第八节：组合 ===")


class Engine:
    def __init__(self, horsepower: int):
        self.horsepower = horsepower

    def start(self) -> str:
        return f"引擎启动 ({self.horsepower}马力)"


class Transmission:
    def __init__(self, gears: int):
        self.gears = gears

    def shift(self, gear: int) -> str:
        return f"换挡到 {gear}/{self.gears}"


class Car:
    """组合: Car HAS-A Engine, HAS-A Transmission"""

    def __init__(self, brand: str, engine: Engine, transmission: Transmission):
        self.brand = brand
        self.engine = engine
        self.transmission = transmission

    def drive(self) -> str:
        return (f"{self.brand}: {self.engine.start()}, "
                f"{self.transmission.shift(3)}")


car = Car("丰田", Engine(200), Transmission(6))
print(f"  {car.drive()}")


# ==========================================================
# 练习题
# ==========================================================
"""
【练习 1】
    设计一个 Library 类管理系统：
    - Book 类: title, author, isbn, available
    - Library 类: add_book / remove_book / borrow_book / return_book / search

【练习 2】
    实现一个 Stack（栈）类：
    - push(item), pop(), peek(), is_empty(), size()
    - 实现 __len__, __bool__, __iter__ 特殊方法

【练习 3】
    使用继承实现图形层次结构：
    Shape (抽象) -> Circle, Rectangle, Triangle
    每种图形实现 area() 和 perimeter()，按面积排序。

【练习 4】
    实现 Employee 类层次：
    - Employee: name, salary (property 控制读写)
    - Manager(Employee): department, team_size
    - Developer(Employee): language, projects

【练习 5】
    使用 dataclass 实现 TODO 应用数据模型：
    - TodoItem: title, done, priority, created_at
    - TodoList: add / complete / remove / sort
"""

print("\n=== 文件结束 ===")
