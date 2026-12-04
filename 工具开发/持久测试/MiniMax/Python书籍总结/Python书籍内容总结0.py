# -*- coding: utf-8 -*-
"""Python书籍内容总结0 —— 总索引与批量运行器。

作用
----
1. 列出全部 7 本 Python 书籍总结程序的清单、对应原著与主题定位。
2. 检查每个程序依赖的第三方库是否已安装。
3. 支持一次性运行全部总结程序（--all），或只运行指定编号（--run 3 5）。

运行方式
--------
    python Python书籍内容总结0.py            # 只看索引
    python Python书籍内容总结0.py --all      # 依次运行全部 7 个总结
    python Python书籍内容总结0.py --run 3 5  # 只运行第 3、5 个
    python Python书籍内容总结0.py --check    # 只做依赖检查
"""

from __future__ import annotations

import argparse
import importlib.util
import os
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from summary_common import (  # noqa: E402
    cover,
    part,
    section,
    points,
    kv,
    note,
    table,
    takeaway,
    console,
)

HERE = os.path.dirname(os.path.abspath(__file__))

# 每本总结程序的元信息
BOOKS = [
    {
        "no": "1",
        "file": "Python书籍内容总结1.py",
        "book": "Python从入门到精通（第3版）",
        "author": "明日科技",
        "theme": "入门 → 进阶 → 项目 的三段式教程路线",
        "highlight": "27章覆盖语法、面向对象、并发、网络、爬虫、Flask、可视化",
        "requires": [],
    },
    {
        "no": "2",
        "file": "Python书籍内容总结2.py",
        "book": "Python编程：从入门到实践（第3版）",
        "author": "[美] 埃里克·马瑟斯",
        "theme": "够用的语法 + 三个完整项目（游戏 / 可视化 / Web）",
        "highlight": "外星人入侵、数据可视化、学习笔记三个项目全部给出可运行实现",
        "requires": ["matplotlib", "flask"],
    },
    {
        "no": "3",
        "file": "Python书籍内容总结3.py",
        "book": "流畅的Python（第2版）",
        "author": "[巴] 卢西亚诺·拉马略",
        "theme": "写出地道 Python 的风格指南",
        "highlight": "数据结构 / 函数即对象 / 类和协议 / 控制流 / 元编程 五篇",
        "requires": [],
    },
    {
        "no": "4",
        "file": "Python书籍内容总结4.py",
        "book": "Effective Python（第2版）",
        "author": "[美] 布雷特·斯拉特金",
        "theme": "90 条可单独查阅的实战条目",
        "highlight": "完整列出 90 条目录，并对核心条目给出「反例 vs 正例」代码",
        "requires": [],
    },
    {
        "no": "5",
        "file": "Python书籍内容总结5.py",
        "book": "Python核心编程：从入门到实践",
        "author": "[印] 米努·科利",
        "theme": "从语言原理讲起的扎实教材",
        "highlight": "浮点相等性、列表别名克隆、循环 else 等经典易错点实测演示",
        "requires": [],
    },
    {
        "no": "6",
        "file": "Python书籍内容总结6.py",
        "book": "Python自动化运维快速入门（第2版）",
        "author": "郑征",
        "theme": "运维工程师的 Python 工具箱",
        "highlight": "真实读取本机 CPU / 内存 / 磁盘 / 进程，含 Ansible·Celery·Airflow",
        "requires": ["psutil", "fastapi", "httpx"],
    },
    {
        "no": "7",
        "file": "Python书籍内容总结7.py",
        "book": "Python Polars权威指南",
        "author": "[荷] 杰罗恩·詹森斯",
        "theme": "用 Rust 加速的多线程 DataFrame 库完整手册",
        "highlight": "表达式 API、惰性查询、Arrow 零拷贝、与 pandas 的性能实测对比",
        "requires": ["polars", "pyarrow", "pandas", "matplotlib"],
    },
]


def check_deps() -> list[tuple[str, bool, str]]:
    """检查依赖是否可用，返回 [(包名, 是否可用, 版本)]。"""
    result = []
    needed = sorted({dep for b in BOOKS for dep in b["requires"]})
    for dep in needed:
        try:
            spec = importlib.util.find_spec(dep)
            if spec is None:
                result.append((dep, False, "未安装"))
                continue
            mod = __import__(dep)
            ver = getattr(mod, "__version__", "")
            result.append((dep, True, ver or "已安装"))
        except Exception as exc:
            result.append((dep, False, f"导入失败: {type(exc).__name__}"))
    return result


def run_one(no: str) -> tuple[str, bool, float, str]:
    """运行指定编号的总结程序，返回 (编号, 是否成功, 耗时, 结尾信息)。"""
    book = next((b for b in BOOKS if b["no"] == no), None)
    if book is None:
        return no, False, 0.0, "编号不存在"

    path = os.path.join(HERE, book["file"])
    if not os.path.exists(path):
        return no, False, 0.0, "文件不存在"

    print()
    console.rule(f"[bold bright_cyan]正在运行 {book['file']}[/]", style="bright_cyan")
    t0 = time.perf_counter()
    proc = subprocess.run(
        [sys.executable, path],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        cwd=HERE,
    )
    elapsed = time.perf_counter() - t0
    # 透传子进程输出
    if proc.stdout:
        print(proc.stdout, end="")
    if proc.stderr:
        print(proc.stderr, end="", file=sys.stderr)

    ok = proc.returncode == 0
    tail = (proc.stdout or "").strip().splitlines()[-1] if proc.stdout else ""
    return no, ok, elapsed, tail


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Python 书籍内容总结 —— 总索引与批量运行器",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--all", action="store_true", help="依次运行全部总结程序")
    parser.add_argument("--run", nargs="+", metavar="编号", help="只运行指定编号，如 --run 3 5")
    parser.add_argument("--check", action="store_true", help="只做依赖检查")
    args = parser.parse_args()

    cover(
        "0",
        "Python 书籍内容总结系列（总索引）",
        "基于微信读书书架中你正在读的 Python 类书籍",
        "7 本书 · 7 个可独立运行的总结程序 · 每一段示例代码都是真实跑通的 Python。",
        [
            "每本程序独立运行：python Python书籍内容总结N.py",
            "本程序负责：索引、依赖检查、批量运行",
        ],
    )

    # ---------------- 索引
    part("全部总结程序索引")
    rows = []
    for b in BOOKS:
        rows.append([
            b["no"],
            b["book"],
            b["author"],
            b["theme"],
            b["highlight"],
        ])
    table("七本书与七份总结", ["编号", "书名", "作者", "主题定位", "内容重点"], rows)

    section("每个程序的定位")
    points([
        "《Python从入门到精通》——最完整的教程路线，适合作为字典，随时查某一章的写法。",
        "《Python编程：从入门到实践》——把语法和项目串起来，看完能独立写出小游戏 / 图表 / Web 应用。",
        "《流畅的Python》——风格与惯用法，提升代码「像不像 Python 程序员写的」。",
        "《Effective Python》——90 条速查手册，适合改成团队的 code review 清单。",
        "《Python核心编程》——语言原理与经典陷阱，能解释「为什么」。",
        "《Python自动化运维快速入门》——工程落地：监控、日志、多进程/线程/协程、Ansible/Celery/Airflow。",
        "《Python Polars权威指南》——数据分析方向，表达式 API 与惰性查询的完整参考。",
    ])

    # ---------------- 依赖
    part("依赖检查")
    deps = check_deps()
    if deps:
        rows = [[name, "✓ 可用" if ok else "✗ 缺失", ver] for name, ok, ver in deps]
        table("第三方库", ["包名", "状态", "版本"], rows)
        missing = [name for name, ok, _ in deps if not ok]
        if missing:
            note("缺少依赖：" + "、".join(missing) + "\n安装命令：pip install " + " ".join(missing))
        else:
            console.print("  [bold green]所有依赖均已就绪。[/]")
            console.print()
    else:
        console.print("  [green]全部 7 个总结程序只依赖标准库，无需额外安装。[/]")
        console.print()

    # ---------------- 文件
    part("文件清单")
    for b in BOOKS:
        path = os.path.join(HERE, b["file"])
        exists = os.path.exists(path)
        size = os.path.getsize(path) if exists else 0
        console.print(f"  [{'green' if exists else 'red'}]{'✓' if exists else '✗'}[/] "
                      f"{b['file']:<28} {size:>7,} 字节")
    helper = os.path.join(HERE, "summary_common.py")
    if os.path.exists(helper):
        console.print(f"  [dim]·[/] {'summary_common.py':<28} {os.path.getsize(helper):>7,} 字节"
                      f"  [dim](共用排版模块)[/]")
    console.print()

    # ---------------- 运行
    if args.check:
        pass
    elif args.run:
        part("批量运行")
        results = []
        for no in args.run:
            no, ok, elapsed, tail = run_one(no)
            results.append((no, ok, elapsed))
        section("运行结果")
        rows = [[f"总结程序 {no}", "✓ 成功" if ok else "✗ 失败", f"{elapsed:.1f}s"]
                for no, ok, elapsed in results]
        table("执行结果", ["程序", "状态", "耗时"], rows)
    elif args.all:
        part("批量运行：全部 7 个总结程序")
        results = []
        for b in BOOKS:
            no, ok, elapsed, tail = run_one(b["no"])
            results.append((no, ok, elapsed))
        section("运行结果")
        rows = [[f"总结程序 {no}", "✓ 成功" if ok else "✗ 失败", f"{elapsed:.1f}s"]
                for no, ok, elapsed in results]
        table("执行结果", ["程序", "状态", "耗时"], rows)
        failed = [no for no, ok, _ in results if not ok]
        if failed:
            console.print(f"  [red]以下程序失败: {', '.join(failed)}[/]")
            console.print()
        else:
            console.print("  [bold green]全部 7 个总结程序运行成功。[/]")
            console.print()
    else:
        note("用法：\n"
             "  python Python书籍内容总结0.py --all      依次运行全部总结\n"
             "  python Python书籍内容总结0.py --run 3 5  只运行第 3、5 个\n"
             "  python Python书籍内容总结0.py --check    只做依赖检查\n"
             "  python Python书籍内容总结1.py            单独运行第 1 本")

    part("结语")
    points([
        "这 7 个程序覆盖了从入门语法到风格规范、工程落地、数据分析的一条完整链路。",
        "每个程序都可以单独打开阅读——它们既是总结，也是可以直接改造的代码库。",
        "示例代码全部来自原书覆盖的技术点，并且在运行时真实执行，不是伪代码。",
        "第 6 个程序会读取本机真实状态（CPU / 内存 / 磁盘 / 进程），第 7 个会做 polars 与 pandas 的实测性能对比。",
    ])
    takeaway([
        "想系统入门 → 先跑 1 和 2。",
        "想写出地道 Python → 跑 3 和 4。",
        "想搞懂原理与陷阱 → 跑 5。",
        "想做运维自动化 → 跑 6。",
        "想做数据分析 → 跑 7。",
    ])


if __name__ == "__main__":
    main()
