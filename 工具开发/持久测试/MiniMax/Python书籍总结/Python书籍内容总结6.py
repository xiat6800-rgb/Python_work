# -*- coding: utf-8 -*-
"""Python书籍内容总结6 —— 《Python自动化运维快速入门（第2版）》内容总结。

对应书籍
--------
书名：《Python自动化运维快速入门（第2版）》
作者：郑征
结构：16 章，从运维基础技能到 DevOps 方法论

运行方式
--------
    python Python书籍内容总结6.py

说明
----
这本书的定位是「运维工程师的 Python 工具箱」：不讲语言本身，讲怎么用 Python
把重复的运维动作自动化。本程序的示例会真实读取本机状态（CPU / 内存 / 磁盘 /
进程），不是模拟数据。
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

BOOK = "Python自动化运维快速入门（第2版）"
AUTHOR = "郑征"


# ---------------------------------------------------------------------------
# 进程相关目标函数：必须定义在模块级别。
# Windows 默认用 spawn 方式创建子进程，会 pickle 目标函数；
# 嵌套在函数内部的局部函数无法序列化，会直接报错。
# ---------------------------------------------------------------------------


def mp_child(q, i):
    """子进程任务：把结果放进队列。"""
    q.put(f"子进程 {i} 计算完成")


def mp_heavy(n):
    """进程池任务：模拟耗时计算。"""
    import time
    time.sleep(0.05)
    return n * n


def mp_worker(counter, lock):
    """子进程任务：受锁保护的累加。"""
    for _ in range(1000):
        with lock:
            counter.value += 1


def mp_setter(evt):
    """子进程任务：延时后发出信号。"""
    import time
    time.sleep(0.1)
    evt.set()


def mp_waiter(evt):
    """子进程任务：等待信号。"""
    evt.wait(timeout=3)
    print(f"  等待者被唤醒: {evt.is_set()}")


# ============================================================== 第1~2章 基础运维技能
def demo_文本处理() -> None:
    """第2.1节：文本处理。"""
    import re
    import subprocess
    import sys

    print("== 读取日志并统计 ==")
    log = """2026-09-12 10:00:01 INFO  服务启动
2026-09-12 10:00:05 ERROR 数据库连接失败
2026-09-12 10:01:00 INFO  重试成功
2026-09-12 10:02:11 WARN  磁盘使用率 85%
"""
    levels = {}
    for line in log.strip().splitlines():
        m = re.search(r"\b(INFO|ERROR|WARN|DEBUG)\b", line)
        if m:
            levels[m.group(1)] = levels.get(m.group(1), 0) + 1
    print(f"  级别统计: {levels}")

    print("\n== 提取时间戳与错误行 ==")
    for line in log.strip().splitlines():
        ts = re.match(r"(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})", line).group(1)
        if "ERROR" in line:
            print(f"  [{ts}] {line.split(' ', 2)[2]}")

    print("\n== 使用标准库处理文件流 ==")
    import io
    print(f"  统计字符数: {len(log)}")

    print("\n== 跨平台调用系统命令 ==")
    out = subprocess.run(
        [sys.executable, "-c", "print('来自子进程的标准输出')"],
        capture_output=True, text=True, encoding="utf-8", check=True,
    )
    print(f"  stdout: {out.stdout.strip()}")


def demo_系统信息监控() -> None:
    """第2.2节：系统信息监控（真实读取本机状态）。"""
    try:
        import psutil
    except ImportError:
        print("  psutil 未安装，跳过。安装命令: pip install psutil")
        return

    print("== CPU ==")
    print(f"  逻辑核心数: {psutil.cpu_count()}")
    print(f"  物理核心数: {psutil.cpu_count(logical=False)}")
    print(f"  当前 CPU 使用率: {psutil.cpu_percent(interval=0.1):.1f}%")
    try:
        freq = psutil.cpu_freq()
        if freq:
            print(f"  当前频率: {freq.current:.0f} MHz")
    except Exception:
        pass

    print("\n== 内存 ==")
    vm = psutil.virtual_memory()
    print(f"  总计 {vm.total / 1024**3:.2f} GB")
    print(f"  已用 {vm.used / 1024**3:.2f} GB ({vm.percent}%)")
    print(f"  可用 {vm.available / 1024**3:.2f} GB")
    sw = psutil.swap_memory()
    print(f"  交换分区: {sw.used / 1024**3:.2f} / {sw.total / 1024**3:.2f} GB")

    print("\n== 磁盘 ==")
    for part_info in psutil.disk_partitions(all=False):
        try:
            usage = psutil.disk_usage(part_info.mountpoint)
            print(f"  {part_info.mountpoint:<12} {usage.used / 1024**3:>7.2f} / "
                  f"{usage.total / 1024**3:>7.2f} GB  ({usage.percent}%)")
        except (PermissionError, OSError):
            continue

    print("\n== 网络 ==")
    net = psutil.net_io_counters()
    print(f"  发送 {net.bytes_sent / 1024**2:.2f} MB, 接收 {net.bytes_recv / 1024**2:.2f} MB")
    print(f"  包计数: 发 {net.packets_sent}, 收 {net.packets_recv}")

    print("\n== 进程 ==")
    procs = []
    for p in psutil.process_iter(["pid", "name", "memory_percent"]):
        try:
            procs.append((p.info["memory_percent"], p.info["pid"], p.info["name"]))
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    procs.sort(reverse=True)
    print("  内存占用 Top 5:")
    for mem, pid, name in procs[:5]:
        print(f"    PID {pid:<8} {name[:28]:<30} {mem:>5.1f}%")

    print("\n== 开机时间 ==")
    import datetime
    boot = datetime.datetime.fromtimestamp(psutil.boot_time())
    print(f"  开机于 {boot:%Y-%m-%d %H:%M:%S}，已运行 "
          f"{(datetime.datetime.now() - boot).days} 天")


def demo_文件系统监控() -> None:
    """第2.3节：文件系统监控（用轮询实现，watchdog 思路演示）。"""
    import tempfile
    import time
    from pathlib import Path

    print("== 轮询式文件监控（watchdog 的简化版思路）==")
    tmp = Path(tempfile.mkdtemp(prefix="watch_demo_"))
    watched = tmp / "data.txt"
    watched.write_text("初始内容", encoding="utf-8")

    def snapshot(path):
        st = path.stat()
        return (st.st_mtime, st.st_size)

    prev = snapshot(watched)
    print(f"  初始快照: mtime={prev[0]:.3f} size={prev[1]}")

    print("  写入新内容...")
    time.sleep(0.05)
    watched.write_text("新增的内容，长度变长了", encoding="utf-8")
    curr = snapshot(watched)
    if curr != prev:
        print(f"  检测到变化! mtime {prev[0]:.3f} -> {curr[0]:.3f}, size {prev[1]} -> {curr[1]}")
    prev = curr

    print("\n== 目录扫描（找出最近修改的文件）==")
    for i in range(3):
        (tmp / f"f{i}.log").write_text(f"日志 {i}", encoding="utf-8")
    files = sorted(tmp.glob("*.log"), key=lambda p: p.stat().st_mtime, reverse=True)
    for f in files:
        print(f"  {f.name}  {f.stat().st_size} 字节")

    print("\n== 生产环境建议 ==")
    print("  watchdog 库用 inotify / ReadDirectoryChangesW 事件驱动，比轮询高效：")
    print("    from watchdog.observers import Observer")
    print("    from watchdog.events import FileSystemEventHandler")
    print("  轮询间隔太短会吃 CPU，太长会漏事件。")

    import shutil
    shutil.rmtree(tmp, ignore_errors=True)


def demo_日志记录() -> None:
    """第2.5节：日志记录。"""
    import logging
    import logging.handlers
    import tempfile
    from pathlib import Path

    print("== 配置 logging：控制台 + 文件 + 轮转 ==")
    logdir = Path(tempfile.mkdtemp(prefix="logs_"))
    logfile = logdir / "ops.log"

    logger = logging.getLogger("ops_demo")
    logger.setLevel(logging.DEBUG)
    logger.handlers.clear()

    fmt = logging.Formatter("%(asctime)s [%(levelname)s] %(name)s: %(message)s")

    ch = logging.StreamHandler(sys.stdout)
    ch.setLevel(logging.INFO)
    ch.setFormatter(fmt)
    logger.addHandler(ch)

    fh = logging.handlers.RotatingFileHandler(
        logfile, maxBytes=1024 * 100, backupCount=2, encoding="utf-8"
    )
    fh.setLevel(logging.DEBUG)
    fh.setFormatter(fmt)
    logger.addHandler(fh)

    logger.debug("这是 DEBUG 级，只进文件")
    logger.info("服务启动完成")
    logger.warning("磁盘使用率超过 80%")
    logger.error("调用上游接口超时")

    for h in logger.handlers:
        h.flush()

    print("\n== 文件内容 ==")
    print(logfile.read_text(encoding="utf-8").rstrip())

    print("\n== 关键实践 ==")
    print("  1) 用 logging.getLogger(__name__) 而不是 root logger")
    print("  2) 生产环境用 RotatingFileHandler 控制日志体积")
    print("  3) 异常要记 traceback: logger.exception('...')")
    print("  4) 不要用 print 做日志——无法分级、无法定位")

    import shutil
    shutil.rmtree(logdir, ignore_errors=True)


# ============================================================== 第3~5章 并发
def demo_多进程() -> None:
    """第3章：多进程（Process / Lock / Event / Queue / Pool / Pipe）。"""
    import multiprocessing as mp
    import time
    from multiprocessing import Pool, Process, Queue, Event, Lock, Semaphore, Pipe

    print("== Process：启动子进程 ==")
    print(f"  可用 CPU 数量: {mp.cpu_count()}")

    if __name__ == "__main__":
        q = Queue()
        ps = [Process(target=mp_child, args=(q, i)) for i in range(3)]
        for p in ps:
            p.start()
        for p in ps:
            p.join()
        results = [q.get() for _ in ps]
        print(f"  收到: {results}")

        print("\n== ProcessPool：进程池并行 ==")

        t0 = time.perf_counter()
        with Pool(processes=4) as pool:
            r = pool.map(mp_heavy, range(8))
        print(f"  map 结果: {r}  耗时 {time.perf_counter()-t0:.2f}s")

        print("\n== Lock：进程间互斥 ==")
        counter = mp.Value("i", 0)
        lock = Lock()

        ps = [Process(target=mp_worker, args=(counter, lock)) for _ in range(4)]
        for p in ps:
            p.start()
        for p in ps:
            p.join()
        print(f"  4 进程各加 1000 -> {counter.value}（期望 4000）")

        print("\n== Event：进程间信号 ==")
        evt = Event()

        Process(target=mp_setter, args=(evt,), daemon=True).start()
        Process(target=mp_waiter, args=(evt,), daemon=True).start()
        time.sleep(0.4)

        print("\n== Queue vs Pipe ==")
        print("  Queue：多生产者多消费者，安全但有序列化开销")
        print("  Pipe：两个进程点对点通信，效率更高")


def demo_多线程() -> None:
    """第4章：多线程（threading / Lock / Semaphore / Condition / Event / queue / 线程池）。"""
    import threading
    import time
    from queue import Queue
    from threading import Lock, Semaphore, Condition, Event, Thread

    print("== Thread 与 Lock ==")
    total = {"count": 0}
    lock = Lock()

    def work(n):
        for _ in range(n):
            with lock:
                total["count"] += 1

    ts = [Thread(target=work, args=(1000,)) for _ in range(4)]
    t0 = time.perf_counter()
    for t in ts:
        t.start()
    for t in ts:
        t.join()
    print(f"  4 线程各 +1000 -> {total['count']}  耗时 {time.perf_counter()-t0:.3f}s")

    print("\n== Semaphore：限制并发数 ==")
    sem = Semaphore(2)
    active = {"n": 0, "max": 0}
    slock = Lock()

    def limited():
        with sem:
            with slock:
                active["n"] += 1
                active["max"] = max(active["max"], active["n"])
            time.sleep(0.05)
            with slock:
                active["n"] -= 1

    ts = [Thread(target=limited) for _ in range(6)]
    for t in ts:
        t.start()
    for t in ts:
        t.join()
    print(f"  6 个任务，信号量=2，实际峰值并发 {active['max']}（被正确限制）")

    print("\n== Condition：条件变量 ==")
    items = []
    cond = Condition()

    def consumer():
        with cond:
            while not items:
                cond.wait()
            print(f"  消费者取到: {items.pop(0)}")
            cond.notify_all()

    def producer():
        with cond:
            items.append("任务A")
            cond.notify_all()

    ct = Thread(target=consumer, daemon=True)
    ct.start()
    time.sleep(0.1)
    producer()
    ct.join(timeout=1)

    print("\n== Event：线程间通知 ==")
    evt = Event()
    results = []

    def waiter():
        evt.wait(timeout=2)
        results.append("收到信号")

    wt = Thread(target=waiter, daemon=True)
    wt.start()
    time.sleep(0.05)
    evt.set()
    wt.join(timeout=1)
    print(f"  {results}")

    print("\n== Queue 做生产者-消费者 ==")
    q: Queue = Queue()
    out = []

    def p():
        for i in range(5):
            q.put(i * i)
        q.put(None)  # 哨兵

    def c():
        while True:
            v = q.get()
            if v is None:
                break
            out.append(v)

    pt, ct2 = Thread(target=p), Thread(target=c)
    pt.start(); ct2.start(); pt.join(); ct2.join()
    print(f"  消费结果: {out}")

    print("\n== 线程池 ==")
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=4) as ex:
        res = list(ex.map(lambda i: i ** 2, range(8)))
    print(f"  结果: {res}")


def demo_协程() -> None:
    """第5章：协程。"""
    import asyncio
    import time

    print("== 协程：async / await ==")

    async def worker(name, delay, result):
        await asyncio.sleep(delay)
        result.append(f"{name} 完成")
        return f"{name} 的返回值"

    async def main():
        results = []
        t0 = time.perf_counter()
        vals = await asyncio.gather(
            worker("任务A", 0.2, results),
            worker("任务B", 0.1, results),
            worker("任务C", 0.05, results),
        )
        return vals, results, time.perf_counter() - t0

    vals, results, elapsed = asyncio.run(main())
    print(f"  返回值: {vals}")
    print(f"  副作用: {results}")
    print(f"  总耗时 {elapsed:.2f}s（并发执行，不是 0.35s 串行）")

    print("\n== 协程 vs 线程 ==")
    print("  线程：OS 调度，开销大，适合 CPU 密集")
    print("  协程：用户态调度，开销小，适合 IO 密集")

    print("\n== 实际场景：并发请求多个 URL ==")

    async def fetch(url):
        await asyncio.sleep(0.05)
        return f"{url} -> 200 OK"

    async def fetch_all():
        urls = [f"https://api.example.com/{i}" for i in range(1, 6)]
        return await asyncio.gather(*(fetch(u) for u in urls))

    for line in asyncio.run(fetch_all()):
        print(f"  {line}")

    print("\n== 阻塞调用要丢到线程池 ==")
    print("  在协程里直接 time.sleep 会卡死整个事件循环：")
    print("    await asyncio.to_thread(blocking_fn, arg)   # Python 3.9+")


# ============================================================== 第15~16章 Web 与 DevOps
def demo_FastAPI与WebSocket() -> None:
    """第15章：后端接口开发之 FastAPI 与 WebSocket。"""
    print("== FastAPI 最小应用骨架 ==")
    print("""
    from fastapi import FastAPI
    app = FastAPI()

    @app.get("/health")
    def health():
        return {"status": "ok"}

    @app.get("/hosts/{ip}")
    def host(ip: str):
        return {"ip": ip, "cpu": 12.5}
    """)

    try:
        from fastapi import FastAPI
        from fastapi.testclient import TestClient

        app = FastAPI(title="运维小工具")

        @app.get("/health")
        def health():
            return {"status": "ok"}

        @app.get("/hosts/{ip}")
        def host(ip: str):
            return {"ip": ip, "cpu": 12.5, "mem": 33.3}

        client = TestClient(app)
        print("== 用 TestClient 验证（不需起服务）==")
        r = client.get("/health")
        print(f"  GET /health -> {r.status_code} {r.json()}")
        r = client.get("/hosts/10.0.0.1")
        print(f"  GET /hosts/10.0.0.1 -> {r.status_code} {r.json()}")

        print("\n== 自动生成的 OpenAPI 文档 ==")
        schema = app.openapi()
        print(f"  路径列表: {list(schema['paths'].keys())}")
        print(f"  标题: {schema['info']['title']}")

        print("\n== WebSocket 骨架 ==")
        print("""
        @app.websocket("/ws")
        async def ws_endpoint(websocket: WebSocket):
            await websocket.accept()
            while True:
                data = await websocket.receive_text()
                await websocket.send_text(f"echo: {data}")
        """)

        print("\n== 启动命令 ==")
        print("  uvicorn main:app --host 0.0.0.0 --port 8000 --workers 4")

    except ImportError:
        print("  fastapi / httpx 未安装，跳过实测")
        print("  安装: pip install fastapi uvicorn httpx")


def demo_DevOps方法论() -> None:
    """第16章：DevOps 方法论。"""
    print("== DevOps 是什么 ==")
    print("  一套打通开发与运维的文化、流程与工具集合。")
    print("  核心目标：缩短交付周期、提高发布质量、降低变更失败率。")

    print("\n== 成功的关键 ==")
    for k, v in [
        ("文化", "共享所有权，Dev 与 Ops 目标一致，不对立"),
        ("协作", "小批量、频繁发布，而不是大版本长期分支"),
        ("自动化", "构建、测试、部署全部流水线化"),
        ("可观测", "日志、指标、链路追踪三件套先行"),
        ("反馈", "快速失败，小步验证"),
    ]:
        print(f"  {k:<8} {v}")

    print("\n== 常用工具链 ==")
    tools = [
        ["版本控制", "Git"],
        ["CI/CD", "Jenkins / GitLab CI / GitHub Actions"],
        ["配置管理", "Ansible / SaltStack / Puppet"],
        ["容器化", "Docker / Kubernetes"],
        ["监控告警", "Prometheus + Grafana / Zabbix"],
        ["日志", "ELK / Loki"],
        ["Web 后端", "FastAPI / Flask / Django"],
        ["调度", "APScheduler / Airflow / Celery Beat"],
    ]
    for t in tools:
        print(f"  {t[0]:<10} {t[1]}")

    print("\n== 收益 ==")
    print("  部署频率提升、变更前置时间缩短、失败率下降、恢复时间缩短。")
    print("  这些正是 DORA 四项关键指标的由来。")


# ============================================================== 主流程
def main() -> None:
    cover(
        "6",
        BOOK,
        AUTHOR,
        "运维工程师的 Python 工具箱：从文本处理、监控告警到 Ansible / Celery / Airflow 的完整自动化链路。",
        [
            "第1章 自动化运维与Python：概述 / 初识Python / 环境搭建 / 开发工具 / 基础语法 / 实战编程 / pip",
            "第2章 基础运维技能：文本处理 / 系统信息监控 / 文件系统监控 / subprocess / 日志记录 / FTP / 邮件提醒 / 微信提醒",
            "第3章 实战多进程：Process / Semaphore / Lock / Event / Queue / Pool / Pipe",
            "第4章 实战多线程：threading / Lock / Semaphore / Condition / Event / queue / 线程池",
            "第5章 实战协程：定义协程 / 并发 / 异步请求",
            "第6~7章 Ansible 与 APScheduler：安装配置 / inventory / ad-hoc / playbook / 调度器与事件监听",
            "第8~10章 Paramiko、Celery、Airflow：远程执行 / 分布式队列 / DAG 调度",
            "第11~14章 Docker、配置管理工具（CFEngine/Chef/Puppet/SaltStack）、open-cmdb与蓝鲸、Zabbix",
            "第15~16章 运维开发（Vue.js / FastAPI / WebSocket）与 DevOps 方法论",
        ],
    )

    part("第1~2章  基础运维技能")
    section("知识地图")
    points([
        "第1章 自动化运维概述：为什么运维要写代码；Python 环境搭建、pip 与开发工具选择",
        "第2.1 文本处理：日志清洗、正则提取、统计——运维脚本最常见的入口",
        "第2.2 系统信息监控：CPU / 内存 / 磁盘 / 网络 / 进程的采集与阈值判断",
        "第2.3 文件系统监控：watchdog 事件驱动 vs 轮询",
        "第2.4 执行外部命令 subprocess：run / Popen / check_output / 管道与重定向",
        "第2.5 日志记录：logging 的层级、Handler、Formatter、RotatingFileHandler",
        "第2.6~2.8 FTP、邮件提醒、微信提醒：告警通道的搭建",
    ])
    demo("文本处理与日志统计", demo_文本处理)
    demo("系统信息监控（读取本机真实状态）", demo_系统信息监控)
    demo("文件系统监控（轮询版）", demo_文件系统监控)
    demo("结构化日志记录", demo_日志记录)

    part("第3~5章  并发三形态：多进程 / 多线程 / 协程")
    section("知识地图")
    points([
        "第3章 多进程：Process 创建进程；Semaphore 控并发；Lock 互斥；Event 通知；Queue 队列；Pool 进程池；Pipe 管道",
        "第4章 多线程：threading 模块；Lock / Semaphore / Condition / Event / queue 同步原语；线程池",
        "第5章 协程：async def 定义、await 等待、asyncio.gather 并发、异步请求",
    ])
    table(
        "三种并发方式选型",
        ["维度", "多进程", "多线程", "协程"],
        [
            ["并行度", "真并行（多核）", "假并行（GIL）", "假并行（单线程事件循环）"],
            ["切换开销", "大", "中", "极小"],
            ["内存共享", "需 IPC", "直接共享", "直接共享"],
            ["适合场景", "CPU 密集", "IO 密集（阻塞）", "IO 密集（高并发）"],
            ["本程序章节", "第3章", "第4章", "第5章"],
        ],
    )
    demo("多进程：Pool / Lock / Event", demo_多进程)
    demo("多线程：Lock / Semaphore / Condition / Queue", demo_多线程)
    demo("协程：async / await / gather", demo_协程)

    part("第6~10章  自动化运维工具链")
    section("知识地图")
    points([
        "第6章 Ansible：inventory 定义主机、ad-hoc 模式快速执行、playbook 声明式编排",
        "第7章 APScheduler：BackgroundScheduler / AsyncIOScheduler、JobStore、事件监听器",
        "第8章 Paramiko：SSHClient / Transport / SFTPClient，密码与密钥两种认证",
        "第9章 Celery：Broker（RabbitMQ/Redis）、Worker、Beat 定时任务、监控 Flower",
        "第10章 Airflow：DAG 定义依赖、Operators、Executor（Local / Celery）、集群与 HA",
    ])
    section("安装与最小配置")
    points([
        "pip install ansible apscheduler paramiko celery airflow",
        "Celery 需要 Broker：RabbitMQ 或 Redis 二选一",
        "Airflow 需要数据库：MySQL/PostgreSQL + LocalExecutor 或 Redis+CeleryExecutor",
        "Airflow 的 DAG 依赖关系是「声明式」的——上游失败则下游不执行",
    ])

    print("  [bold cyan]Ansible playbook 骨架：[/]")
    print("""    ---
    - name: 运维日常检查
      hosts: webservers
      become: yes
      tasks:
        - name: 采集磁盘使用率
          ansible.builtin.shell: df -h
          register: disk
        - name: 重启服务
          ansible.builtin.service:
            name: nginx
            state: restarted
            when: disk.stdout is search('90%')""")

    print("  [bold cyan]Celery 任务定义：[/]")
    print("""    from celery import Celery
    app = Celery("tasks", broker="redis://localhost:6379/0")

    @app.task
    def backup(host):
        return f"{host} 备份完成"

    # 启动 worker: celery -A tasks worker --loglevel=info
    # 定时: celery -A tasks beat""")

    print("  [bold cyan]Airflow DAG 定义：[/]")
    print("""    from airflow import DAG
    from airflow.operators.bash import BashOperator
    from datetime import datetime, timedelta

    with DAG("etl_daily",
             start_date=datetime(2026, 9, 1),
             schedule_interval="0 2 * * *",
             catchup=False) as dag:
        extract = BashOperator(task_id="extract", bash_command="python extract.py")
        load = BashOperator(task_id="load", bash_command="python load.py")
        extract >> load   # 声明依赖""")

    print("  [bold cyan]APScheduler 最小示例：[/]")
    print("""    from apscheduler.schedulers.background import BackgroundScheduler
    from apscheduler.triggers.cron import CronTrigger

    scheduler = BackgroundScheduler()
    scheduler.add_job(do_check, CronTrigger(hour=2, minute=0),
                      id="daily_check", replace_existing=True)
    scheduler.start()""")

    print("  [bold cyan]Paramiko 执行远程命令：[/]")
    print("""    import paramiko
    ssh = paramiko.SSHClient()
    ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    ssh.connect(host, username="ops", password="...")
    stdin, stdout, stderr = ssh.exec_command("uptime")
    print(stdout.read().decode())
    ssh.close()""")

    part("第11~14章  容器化与配置管理")
    section("知识地图")
    points([
        "第11章 Docker：镜像与容器、卷与数据卷共享、自制镜像、Docker 网络",
        "第12章 主流自动化配置工具：CFEngine（配置引擎）、Chef（Ruby DSL）、Puppet（声明式）、SaltStack（事件驱动+远程执行）",
        "第13章 开源配置管理平台：open-cmdb（配置项数据库）、蓝鲸配置平台",
        "第14章 Zabbix 统一监控：主要功能、技术术语、主要模块、安装（包/容器两种方式）",
    ])
    print("  [bold cyan]Docker 常用命令速查：[/]")
    print("""    docker run -d -p 8080:80 --name web nginx      # 后台跑并映射端口
    docker volume create pgdata                     # 命名卷
    docker run -d -v pgdata:/var/lib/postgresql/data postgres
    docker exec -it web sh                         # 进容器排查
    docker logs -f --tail 100 web                  # 跟日志
    docker-compose -f docker-compose.yml up -d     # 编排一组服务""")

    part("第15~16章  运维开发与 DevOps")
    section("知识地图")
    points([
        "第15.1 前端开发之 Vue.js：运维平台的交互界面",
        "第15.2 后端接口开发之 FastAPI：异步接口 + 自动 OpenAPI 文档 + Pydantic 校验",
        "第15.3 WebSocket 开发：实时推送指标与日志（比轮询更省资源）",
        "第16章 DevOps 方法论：定义、成功的关键、10 个常用工具、企业收益",
    ])
    demo("FastAPI 接口与 WebSocket", demo_FastAPI与WebSocket)
    demo("DevOps 方法论与工具链", demo_DevOps方法论)

    part("总结")
    section("这本书的定位")
    points([
        "它是「场景驱动的工具箱」而非「语言教材」：每章解决一个具体的运维痛点。",
        "第2章是日常使用频率最高的部分（文本处理、监控、subprocess、日志），值得反复练。",
        "第3~5章的并发三形态是全书技术含量最高的部分，也是运维脚本性能差异的根源。",
        "第6~14章是工具链地图：不需要精通，但要知道每个工具解决什么问题、什么时候该上。",
        "第15~16章是转折点——从「写脚本」升级到「写平台」，这才是运维工程师的进阶方向。",
    ])
    note(
        "落地建议：\n"
        "· 先把第2章的四件事做熟：日志统计、主机指标采集、命令执行、结构化日志；\n"
        "· 告警通道（邮件 / 微信 / Webhook）一定要自己搭一个，脚本没有出口就没有价值；\n"
        "· 工具链按需引入：单体脚本用 APScheduler，任务多了用 Celery，依赖关系复杂了上 Airflow。\n"
        "· 所有脚本都做到「幂等 + 可观测 + 有 dry-run 开关」再上生产。"
    )
    takeaway([
        "自动化运维的第一步不是上平台，而是把「每天手工敲的命令」写成脚本。",
        "文本处理 + subprocess + logging 是运维脚本的三件套，先把这三样练熟。",
        "监控要分层：主机指标（psutil）、服务指标（HTTP/WS）、业务指标（自定义上报）。",
        "并发选型一句话：CPU 多用进程，IO 多用线程，超高并发 IO 用协程。",
        "分布式任务的三档方案：APScheduler（单机定时）→ Celery（分布式队列）→ Airflow（依赖编排）。",
        "配置管理用 Ansible，容器化用 Docker，监控告警用 Zabbix/Prometheus——工具选型取决于规模而非个人偏好。",
        "运维开发是分水岭：用 FastAPI 把脚本变成接口，用 WebSocket 把轮询变成推送。",
    ])


if __name__ == "__main__":
    main()
