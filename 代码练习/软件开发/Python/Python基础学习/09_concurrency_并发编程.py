"""
==========================================================
  09_concurrency_并发编程.py - threading, multiprocessing, asyncio
==========================================================

【学习目标】
    1. 理解并发与并行的区别
    2. 理解 GIL（全局解释器锁）及其影响
    3. 掌握 threading 模块（多线程）
    4. 掌握 multiprocessing 模块（多进程）
    5. 掌握 asyncio 基础（协程/异步编程）
    6. 了解线程安全与同步原语
    7. 学会选择合适的并发模型

【前置知识】
    01~08 文件的知识，特别是函数、装饰器、生成器部分

==========================================================
"""

import threading
import multiprocessing
import asyncio
import time
import queue
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor, as_completed

# ----------------------------------------------------------
# 第一节：GIL 与并发模型概述
# ----------------------------------------------------------
print("=== 第一节：GIL 与并发模型 ===")
print("""
  GIL (Global Interpreter Lock) - 全局解释器锁:
  CPython 中的互斥锁，同一时刻只有一个线程执行 Python 字节码。

  影响：
  - CPU 密集型: 多线程无法利用多核
  - I/O 密集型: 线程等待 I/O 时释放 GIL，多线程有效

  并发模型选择：
  - I/O 密集 + 少量并发 -> threading
  - I/O 密集 + 大量并发 -> asyncio
  - CPU 密集            -> multiprocessing
""")
print(f"  CPU 核心数: {multiprocessing.cpu_count()}")
print(f"  当前线程数: {threading.active_count()}")


# ----------------------------------------------------------
# 第二节：threading - 多线程
# ----------------------------------------------------------
print("\n=== 第二节：threading 多线程 ===")


def download_file(name, seconds):
    """模拟文件下载(IO密集型)"""
    print(f"    [{name}] 开始下载...")
    time.sleep(seconds)
    print(f"    [{name}] 下载完成!")
    return f"{name} 完成"


# 串行执行
print("  串行执行:")
start = time.perf_counter()
download_file("文件A", 0.5)
download_file("文件B", 0.5)
serial_time = time.perf_counter() - start
print(f"  串行耗时: {serial_time:.2f}s")

# 多线程执行
print("\n  多线程执行:")
start = time.perf_counter()
threads = []
for name, delay in [("文件A", 0.5), ("文件B", 0.5), ("文件C", 0.5)]:
    t = threading.Thread(target=download_file, args=(name, delay))
    threads.append(t)
    t.start()

for t in threads:
    t.join()

thread_time = time.perf_counter() - start
print(f"  多线程耗时: {thread_time:.2f}s")


# ----------------------------------------------------------
# 第三节：线程安全与同步
# ----------------------------------------------------------
print("\n=== 第三节：线程安全与同步 ===")

# 竞态条件演示
counter_unsafe = 0
counter_lock = threading.Lock()
counter_safe = 0


def unsafe_increment(n):
    global counter_unsafe
    for _ in range(n):
        counter_unsafe += 1


def safe_increment(n):
    global counter_safe
    for _ in range(n):
        with counter_lock:
            counter_safe += 1


threads = [threading.Thread(target=unsafe_increment, args=(100000,)) for _ in range(4)]
for t in threads:
    t.start()
for t in threads:
    t.join()

threads = [threading.Thread(target=safe_increment, args=(100000,)) for _ in range(4)]
for t in threads:
    t.start()
for t in threads:
    t.join()

print(f"  期望值: 400000")
print(f"  不安全结果: {counter_unsafe}")
print(f"  安全结果(Lock): {counter_safe}")

# Event - 线程间信号
print("\n  Event 示例:")
ready_event = threading.Event()


def wait_for_signal():
    print("    [等待者] 等待信号...")
    ready_event.wait()
    print("    [等待者] 收到信号!")


def send_signal():
    time.sleep(0.3)
    print("    [发送者] 发送信号")
    ready_event.set()


t1 = threading.Thread(target=wait_for_signal)
t2 = threading.Thread(target=send_signal)
t1.start()
t2.start()
t1.join()
t2.join()

# Queue - 线程安全队列
print("\n  Queue 生产者-消费者:")
task_queue = queue.Queue(maxsize=10)


def producer(items):
    for item in items:
        task_queue.put(item)
        print(f"    [生产者] 放入: {item}")
    task_queue.put(None)


def consumer():
    while True:
        item = task_queue.get()
        if item is None:
            break
        print(f"    [消费者] 处理: {item}")
        task_queue.task_done()


t_prod = threading.Thread(target=producer, args=(["任务1", "任务2", "任务3"],))
t_cons = threading.Thread(target=consumer)
t_prod.start()
t_cons.start()
t_prod.join()
t_cons.join()


# ----------------------------------------------------------
# 第四节：concurrent.futures
# ----------------------------------------------------------
print("\n=== 第四节：concurrent.futures ===")


def fetch_url(url):
    """模拟网络请求"""
    time.sleep(0.3)
    return f"{url} -> 200 OK"


urls = [
    "https://api.example.com/users",
    "https://api.example.com/posts",
    "https://api.example.com/comments",
    "https://api.example.com/todos",
]

print("  ThreadPoolExecutor:")
start = time.perf_counter()
with ThreadPoolExecutor(max_workers=4) as executor:
    results = list(executor.map(fetch_url, urls))
    for r in results:
        print(f"    {r}")
print(f"  耗时: {time.perf_counter() - start:.2f}s")

print("\n  submit + as_completed:")
with ThreadPoolExecutor(max_workers=4) as executor:
    future_to_url = {executor.submit(fetch_url, url): url for url in urls}
    for future in as_completed(future_to_url):
        result = future.result()
        print(f"    完成: {result}")


# ----------------------------------------------------------
# 第五节：multiprocessing - 多进程
# ----------------------------------------------------------
print("\n=== 第五节：multiprocessing 多进程 ===")


def cpu_intensive(n):
    """CPU密集型任务"""
    return sum(i * i for i in range(n))


numbers = [2_000_000, 2_000_000, 2_000_000, 2_000_000]

print("  单进程:")
start = time.perf_counter()
serial_results = [cpu_intensive(n) for n in numbers]
serial_time = time.perf_counter() - start
print(f"  耗时: {serial_time:.2f}s")

print("\n  多进程:")
start = time.perf_counter()
with ProcessPoolExecutor(max_workers=4) as executor:
    parallel_results = list(executor.map(cpu_intensive, numbers))
parallel_time = time.perf_counter() - start
print(f"  耗时: {parallel_time:.2f}s (加速 {serial_time/parallel_time:.1f}x)")


# ----------------------------------------------------------
# 第六节：asyncio - 异步编程
# ----------------------------------------------------------
print("\n=== 第六节：asyncio 异步编程 ===")


async def fetch_data(name, delay):
    """模拟异步I/O"""
    print(f"    [{name}] 开始请求...")
    await asyncio.sleep(delay)
    print(f"    [{name}] 请求完成!")
    return f"{name} 的数据"


async def main_async():
    # 串行 await
    print("  --- 串行 await ---")
    start = time.perf_counter()
    r1 = await fetch_data("API-1", 0.3)
    r2 = await fetch_data("API-2", 0.3)
    print(f"  串行耗时: {time.perf_counter() - start:.2f}s")

    # 并发 gather
    print("\n  --- asyncio.gather 并发 ---")
    start = time.perf_counter()
    results = await asyncio.gather(
        fetch_data("API-A", 0.3),
        fetch_data("API-B", 0.3),
        fetch_data("API-C", 0.3),
    )
    print(f"  并发耗时: {time.perf_counter() - start:.2f}s")
    print(f"  结果: {results}")

    # create_task
    print("\n  --- create_task ---")
    start = time.perf_counter()
    task1 = asyncio.create_task(fetch_data("Task-1", 0.2))
    task2 = asyncio.create_task(fetch_data("Task-2", 0.3))
    await asyncio.sleep(0.1)
    print("    [主协程] 做了其他事情")
    await task1
    await task2
    print(f"  耗时: {time.perf_counter() - start:.2f}s")

    # 超时控制
    print("\n  --- 超时控制 ---")
    try:
        await asyncio.wait_for(fetch_data("Slow", 5.0), timeout=0.3)
    except asyncio.TimeoutError:
        print("    [超时] 请求超时，已取消")


asyncio.run(main_async())


# ----------------------------------------------------------
# 第七节：asyncio 高级用法
# ----------------------------------------------------------
print("\n=== 第七节：asyncio 高级 ===")


async def producer_consumer_demo():
    """异步生产者-消费者"""
    async_queue = asyncio.Queue(maxsize=5)

    async def producer():
        for i in range(5):
            await async_queue.put(f"item_{i}")
            print(f"    [生产者] 放入 item_{i}")
            await asyncio.sleep(0.05)
        await async_queue.put(None)

    async def consumer():
        while True:
            item = await async_queue.get()
            if item is None:
                break
            print(f"    [消费者] 处理 {item}")
            await asyncio.sleep(0.1)

    await asyncio.gather(producer(), consumer())


asyncio.run(producer_consumer_demo())


# ----------------------------------------------------------
# 第八节：并发模型对比总结
# ----------------------------------------------------------
print("\n=== 第八节：并发模型对比 ===")
print("""
  threading:       I/O密集, 并发~百级, 内存中等
  multiprocessing: CPU密集, 并发~核心数, 内存大
  asyncio:         大量I/O, 并发~万级, 内存小

  选择决策树：
  1. CPU密集型？       -> multiprocessing
  2. 并发数 > 1000？   -> asyncio
  3. 简单I/O并发？     -> threading / concurrent.futures
  4. 需要取消/超时？   -> asyncio
""")


# ==========================================================
# 练习题
# ==========================================================
"""
【练习 1】
    使用 ThreadPoolExecutor 并发下载5个"网页"（用 time.sleep 模拟），
    收集所有结果后统一输出。

【练习 2】
    实现线程安全的单例模式，使用 threading.Lock 保证线程安全。

【练习 3】
    使用 multiprocessing 并行计算：将大列表分成N份，
    每个进程计算一份的平方和，汇总所有结果。

【练习 4】
    使用 asyncio 实现并发爬虫框架：
    - 限制最大并发数（Semaphore）
    - 支持超时和重试

【练习 5】
    对比 threading 和 asyncio 在100个各需0.1s的I/O操作中的性能。

【练习 6】
    实现生产者-消费者：3个生产者 + 2个消费者，使用 Queue 协调。
"""

print("\n=== 文件结束 ===")
