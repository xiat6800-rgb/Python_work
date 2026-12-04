"""《Python书籍内容总结》系列共用输出工具。

被 Python书籍内容总结0.py ~ Python书籍内容总结7.py 引用。
每个总结程序都可以单独运行：本模块不依赖任何总结程序的代码。

设计目标
--------
1. Windows 控制台默认编码常常不是 UTF-8，这里统一改成 UTF-8，避免中文输出报错。
2. 用 rich 把「书摘 / 知识点 / 可运行示例 / 运行结果」分层排版，终端里可读性更好。
3. demo() 会真的执行示例函数并把输出捕获下来展示，
   所以总结里的每段代码都是跑通的，不是伪代码。
"""

from __future__ import annotations

import inspect
import io
import sys
import textwrap
from contextlib import redirect_stdout

# ---------------------------------------------------------------- 编码兜底
for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        try:
            _stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:  # pragma: no cover - 某些重定向流不支持
            pass

from rich import box  # noqa: E402
from rich.console import Console  # noqa: E402
from rich.panel import Panel  # noqa: E402
from rich.syntax import Syntax  # noqa: E402
from rich.table import Table  # noqa: E402
from rich.text import Text  # noqa: E402

console = Console(highlight=False, soft_wrap=False)

# 统一的配色
C_TITLE = "bold bright_cyan"
C_PART = "bold magenta"
C_POINT = "cyan"
C_KV = "green"
C_WARN = "yellow"


# ---------------------------------------------------------------- 封面
def cover(no: str, book: str, author: str, tagline: str, parts: list[str]) -> None:
    """打印整本书的封面信息。"""
    console.print()
    console.print(
        Panel(
            Text.from_markup(
                f"[{C_TITLE}]Python 书籍内容总结 {no}[/{C_TITLE}]\n"
                f"[bold]《{book}》[/bold]\n"
                f"[{C_KV}]作者：{author}[/{C_KV}]\n\n"
                f"[italic]{tagline}[/italic]"
            ),
            title="书籍总览",
            border_style="bright_cyan",
            box=box.ROUNDED,
            padding=(1, 2),
        )
    )
    console.print()
    console.rule(f"[{C_PART}]篇章结构[/]", style="magenta")
    for p in parts:
        console.print(f"  [{C_PART}]▸[/] {p}")
    console.print()


# ---------------------------------------------------------------- 小节
def part(label: str) -> None:
    """一个新篇章的分隔标题。"""
    console.print()
    console.rule(f"[{C_PART}]▌ {label}[/]", style="magenta")
    console.print()


def section(title: str) -> None:
    """一个小节标题。"""
    console.print(f"[bold bright_white]◆ {title}[/]")
    console.print()


def points(items: list[str], indent: int = 2) -> None:
    """要点列表。"""
    for it in items:
        console.print(f"{' ' * indent}[{C_POINT}]·[/] {it}")
    console.print()


def kv(label: str, value: str) -> None:
    """一条「键: 值」信息。"""
    console.print(f"  [{C_KV}]{label}[/]：{value}")


def note(text: str) -> None:
    """一条提示框。"""
    console.print(
        Panel(
            Text(text),
            border_style="yellow",
            box=box.SQUARE,
            padding=(0, 1),
        )
    )
    console.print()


def table(title: str, headers: list[str], rows: list[list[str]]) -> None:
    """一张表格。"""
    t = Table(title=title, box=box.SIMPLE_HEAD, header_style="bold magenta", title_justify="left")
    for h in headers:
        t.add_column(h, overflow="fold")
    for r in rows:
        t.add_row(*r)
    console.print(t)
    console.print()


# ---------------------------------------------------------------- 可运行示例
def demo(title: str, func) -> str | None:
    """展示某个示例函数的源码，并真正执行它、捕获并打印输出。

    返回捕获到的输出文本（失败时返回 None）。
    """
    console.print()
    console.rule(f"[bold cyan]可运行示例 · {title}[/]", style="cyan")

    try:
        src = textwrap.dedent(inspect.getsource(func)).strip()
    except (OSError, TypeError):
        src = "# （源码不可用）"

    console.print(
        Panel(
            Syntax(src, "python", theme="monokai", line_numbers=True, word_wrap=True),
            title=f"{title}.py",
            border_style="cyan",
            box=box.ROUNDED,
            padding=(0, 1),
        )
    )

    console.print("[bold green]运行结果：[/]")
    buf = io.StringIO()
    try:
        with redirect_stdout(buf):
            func()
    except Exception as exc:  # 示例本身出错要如实显示
        console.print(
            Panel(
                Text.from_markup(
                    f"[red]示例执行失败：[/red]{type(exc).__name__}: {exc}"
                ),
                border_style="red",
                box=box.SQUARE,
                padding=(0, 1),
            )
        )
        return None

    out = buf.getvalue().rstrip()
    console.print(
        Panel(
            Text(out) if out else Text("(无输出)", style="dim"),
            title="stdout",
            border_style="green",
            box=box.SQUARE,
            padding=(0, 1),
        )
    )
    return out


# ---------------------------------------------------------------- 收尾
def takeaway(items: list[str]) -> None:
    """书末小结。"""
    console.print()
    console.rule("[bold bright_yellow]★ 本书要点回顾[/]", style="yellow")
    for i, it in enumerate(items, 1):
        console.print(f"  [bold yellow]{i}.[/] {it}")
    console.print()
    console.rule("[dim]— 本程序到此结束 —[/]", style="dim")
    console.print()
