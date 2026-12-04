# -*- coding: utf-8 -*-
"""Python书籍内容总结7 —— 《Python Polars权威指南》内容总结。

对应书籍
--------
书名：《Python Polars权威指南》（Definitive Guide to Polars）
作者：[荷] 杰罗恩·詹森斯（Jeroen Janssens）、泰斯·尼乌多普（Ties Nieuwdoorn）
结构：五篇 18 章 + GPU 加速附录

运行方式
--------
    python Python书籍内容总结7.py

说明
----
Polars 是用 Rust 实现的多线程 DataFrame 库，本机已安装（polars 1.35.2）。
本程序的所有示例都用真实 DataFrame 运行，不是伪代码。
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

BOOK = "Python Polars权威指南"
AUTHOR = "[荷] 杰罗恩·詹森斯、泰斯·尼乌多普"


def _setup_cjk_font(matplotlib):
    """配置 matplotlib 使用系统中文字体，避免中文显示为方块。

    必须在绘图之前调用：字体是全局 rcParams，晚于首次绘图设置就不生效了。
    返回选中的字体名；找不到可用中文字体时返回 None。
    """
    import matplotlib.font_manager as fm

    candidates = (
        "Microsoft YaHei", "SimHei", "Noto Sans CJK SC", "Source Han Sans SC",
        "WenQuanYi Micro Hei", "Microsoft JhengHei", "Meiryo", "Arial Unicode MS",
    )
    installed = {f.name for f in fm.fontManager.ttflist}
    for name in candidates:
        if name in installed:
            matplotlib.rcParams["font.sans-serif"] = [name, "DejaVu Sans"]
            matplotlib.rcParams["axes.unicode_minus"] = False
            return name
    matplotlib.rcParams["axes.unicode_minus"] = False
    return None


def _sample_df():
    """构造示例数据集（读书记录）。"""
    import polars as pl

    return pl.DataFrame({
        "书名": ["流畅的Python", "Effective Python", "Python核心编程", "Python从入门到精通",
                 "Python Polars权威指南", "Python自动化运维快速入门", "Python编程：从入门到实践",
                 "深入理解Go语言", "C Primer Plus"],
        "作者": ["卢西亚诺", "斯拉特金", "科利", "明日科技", "詹森斯", "郑征",
                 "马瑟斯", "刘丹冰", "普拉达"],
        "分类": ["Python", "Python", "Python", "Python", "Python", "Python",
                 "Python", "Go", "C"],
        "页数": [520, 456, 780, 640, 340, 480, 560, 420, 800],
        "难度": [3, 4, 3, 2, 4, 3, 2, 4, 3],
        "已读": [True, True, False, False, True, False, True, True, False],
    })


# ============================================================== 第一篇 基础
def demo_第1章_简介() -> None:
    """第1章 Polars简介：设计理念与定位。"""
    import polars as pl

    print("== Polars 版本 ==")
    print(f"  polars {pl.__version__}")

    print("\n== 设计理念 ==")
    for k, v in [
        ("多线程", "Rust 实现，计算密集型操作能吃满多核"),
        ("列式存储", "Arrow 内存格式，与 Arrow / DuckDB 生态互通"),
        ("惰性查询", "LazyFrame 先构建查询计划，再一次性优化执行"),
        ("表达式 API", "所有操作统一为「列 -> 表达式」的组合"),
        ("流式处理", "可逐批处理超出内存的数据"),
    ]:
        print(f"  {k:<10} {v}")

    print("\n== 与 pandas 的定位差异 ==")
    print("  pandas：单机、单机内存、灵活探索、易用性优先")
    print("  polars：多核、单机内存、表达式 API、性能与可扩展性优先")

    print("\n== Polars 的两个 API（第5章会详述）==")
    df = _sample_df()
    print(f"  DataFrame (即时):  shape = {df.shape}")
    lf = df.lazy()
    print(f"  LazyFrame (惰性):  计划节点数 = {len(lf.explain().splitlines())}")


def demo_第2章_入门() -> None:
    """第2章 Polars入门：创建、选择、过滤、聚合。"""
    import polars as pl

    df = _sample_df()

    print("== 创建 DataFrame ==")
    print(f"  shape = {df.shape}")
    print(f"  列名 = {df.columns}")

    print("\n== head / 预览 ==")
    print(df.head(3))

    print("\n== select：选列 ==")
    print(df.select(["书名", "作者"]))

    print("\n== filter：行过滤 ==")
    print(df.filter(pl.col("分类") == "Python").select(pl.col("书名"), pl.col("页数")))

    print("\n== 条件组合 ==")
    print(df.filter((pl.col("页数") > 500) & (pl.col("已读"))).select("书名"))

    print("\n== group_by + agg 聚合 ==")
    print(
        df.group_by("分类")
          .agg(
              pl.len().alias("数量"),
              pl.col("页数").sum().alias("总页数"),
              pl.col("页数").mean().round(0).alias("平均页数"),
          )
          .sort("总页数", descending=True)
    )

    print("\n== 基础统计 ==")
    print(df.select(pl.col("页数").min().alias("最少"),
                     pl.col("页数").max().alias("最多"),
                     pl.col("页数").mean().round(1).alias("平均")))

    print("\n== schema（Polars 严格区分类型）==")
    for name, dtype in df.schema.items():
        print(f"  {name:<8} {dtype}")


def demo_第3章_从pandas到Polars() -> None:
    """第3章 从pandas到Polars：语法对照。"""
    import polars as pl

    df = _sample_df()

    print("== API 对照表 ==")
    rows = [
        ["读取 CSV", "pd.read_csv(p)", "pl.read_csv(p)"],
        ["形状", "df.shape", "df.shape"],
        ["列名", "df.columns.tolist()", "df.columns"],
        ["选列", "df[['a','b']]", "df.select('a','b')"],
        ["按条件筛行", "df[df.a > 1]", "df.filter(pl.col('a') > 1)"],
        ["新增列", "df.assign(c=df.a*2)", "df.with_columns(c=pl.col('a')*2)"],
        ["排序", "df.sort_values('a')", "df.sort('a')"],
        ["分组聚合", "df.groupby('a').agg(...)", "df.group_by('a').agg(...)"],
        ["唯一值", "df.a.unique()", "df.select(pl.col('a').unique())"],
        ["缺失值统计", "df.isna().sum()", "df.null_count()"],
        ["转 numpy", "df.to_numpy()", "df.to_numpy()"],
        ["懒执行", "（需 optdf）", "df.lazy()"],
    ]
    for r in rows:
        print(f"  {r[0]:<12} | pandas: {r[1]:<26} | polars: {r[2]}")

    print("\n== 实际差异演示 ==")
    print("  1) pandas 的 df[df.a > 1] 链式过滤容易写出 SettingWithCopyWarning")
    print("     polars 的 filter/select/with_columns 每次都返回新 DataFrame，无此问题")
    print("  2) polars 不支持 inplace 修改，这是刻意设计——保证数据流清晰")
    print("  3) polars 的类型系统更严格：整数列不会静默混入浮点")

    print("\n== 字符串处理：Polars 表达式风格 ==")
    print(df.select(
        pl.col("书名").str.replace("Python", "Py", literal=True).alias("替换后"),
        pl.col("作者").str.len_chars().alias("作者名长度"),
        pl.col("书名").str.contains("Python").alias("含Python"),
    ).head(4))

    print("\n== 与 pandas 互转 ==")
    pdf = df.to_pandas()
    print(f"  转 pandas: shape={pdf.shape}")
    back = pl.from_pandas(pdf)
    print(f"  转回 polars: shape={back.shape}")


# ============================================================== 第二篇 数据形态
def demo_第4章_数据结构与类型() -> None:
    """第4章 数据结构和数据类型。"""
    import polars as pl
    from datetime import date

    print("== 标量与基础类型 ==")
    df = pl.DataFrame({
        "整数": [1, 2, 3],
        "浮点": [1.5, 2.5, 3.5],
        "布尔": [True, False, True],
        "字符串": ["a", "b", "c"],
        "日期": [date(2026, 9, 1), date(2026, 9, 2), date(2026, 9, 3)],
    })
    print(df)
    print(f"\n  schema: {df.schema}")

    print("\n== 嵌套类型：Struct ==")
    nested = pl.DataFrame({
        "书名": ["流畅的Python"],
        "作者": [{"姓": "拉马略", "名": "卢西亚诺"}],
        "标签": [{"主题": "Python", "难度": 3}],
    })
    print(nested)
    print(f"  schema: {nested.schema}")
    print("\n  提取 Struct 字段:")
    print(nested.select(pl.col("作者").struct.field("姓").alias("姓")))

    print("\n== 嵌套类型：List ==")
    lst = pl.DataFrame({
        "书名": ["Python核心编程", "流畅的Python"],
        "目录": [["第1章", "第2章", "第3章"], ["第1篇", "第2篇"]],
    })
    print(lst)
    print(f"  schema: {lst.schema}")
    print(f"  列表长度: {lst.select(pl.col('目录').list.len().alias('章节数')).to_dicts()}")

    print("\n== Categorical：低基数字符串优化 ==")
    cat = pl.DataFrame({"分类": ["Python"] * 1000 + ["Go"] * 10})
    print(f"  字符串存储大小: {cat.estimated_size() if hasattr(cat, 'estimated_size') else 'n/a'} 字节")
    cat_c = cat.with_columns(pl.col("分类").cast(pl.Categorical))
    print(f"  Categorical 后: {cat_c.estimated_size()} 字节")

    print("\n== 空值与 NaN 的区别 ==")
    nulls = pl.DataFrame({"x": [1.0, None, float("nan"), 3.0]})
    print(nulls)
    print(f"  null_count: {nulls.null_count().to_dicts()[0]}")
    print(f"  is_nan: {nulls.select(pl.col('x').is_nan().alias('is_nan')).to_dicts()[0]}")
    print("  Polars 中 null 表示缺失，NaN 是特殊的浮点值，两者语义不同")


def demo_第5章_即时与惰性API() -> None:
    """第5章 即时API和惰性API。"""
    import polars as pl

    df = _sample_df()

    print("== 即时 API：每一步立刻执行 ==")
    out = (
        df.filter(pl.col("分类") == "Python")
          .with_columns(pl.col("页数").alias("总页数"))
          .sort("总页数", descending=True)
    )
    print(out.select("书名", "总页数").head(3))
    print(f"  即时结果 shape = {out.shape}")

    print("\n== 惰性 API：先构建查询计划 ==")
    lf = df.lazy()
    print(f"  LazyFrame 类型: {type(lf).__name__}")

    print("\n== explain：查看优化后的执行计划 ==")
    plan = (
        lf.filter(pl.col("已读"))
          .with_columns(pl.col("页数").alias("读完页数"))
          .group_by("分类")
          .agg(pl.col("读完页数").sum().alias("读完总页数"))
          .sort("读完总页数", descending=True)
    )
    print(plan.explain())

    print("\n== collect：真正执行 ==")
    result = plan.collect()
    print(result)

    print("\n== 惰性的价值 ==")
    print("  1) 查询优化器会重排 / 下推 / 消除冗余操作")
    print("  2) 只在最后一步真正读取数据")
    print("  3) 同一份数据多次查询时公共子表达式只算一次")
    print("  4) 支持流式（streaming）执行，数据量超出内存也能处理")

    print("\n== 流式执行 ==")
    streaming = plan.collect(engine="streaming")
    print(f"  streaming 结果行数: {streaming.height}")


def demo_第6章_读写数据() -> None:
    """第6章 读取和写入数据。"""
    import polars as pl
    import tempfile
    from pathlib import Path

    df = _sample_df()
    tmp = Path(tempfile.mkdtemp(prefix="polars_io_"))

    print("== 写入 CSV ==")
    csv_path = tmp / "books.csv"
    df.write_csv(csv_path)
    print(f"  已写入 {csv_path.name}（{csv_path.stat().st_size} 字节）")
    print("  注意：CSV 不保存 dtype，读回后类型可能变化")

    print("\n== 读取 CSV ==")
    df_csv = pl.read_csv(csv_path, try_parse_dates=True)
    print(f"  shape = {df_csv.shape}")
    print(f"  schema = {dict(df_csv.schema)}")

    print("\n== 读取时指定类型 ==")
    df_typed = pl.read_csv(csv_path, schema_overrides={"页数": pl.Int64, "已读": pl.Boolean})
    print(f"  指定类型后: {dict(df_typed.schema)}")

    print("\n== 写入 / 读取 Parquet ==")
    pq_path = tmp / "books.parquet"
    try:
        df.write_parquet(pq_path)
        df_pq = pl.read_parquet(pq_path)
        print(f"  Parquet 文件大小 {pq_path.stat().st_size} 字节（列式压缩）")
        print(f"  CSV 文件大小 {csv_path.stat().st_size} 字节")
        print(f"  读回 shape = {df_pq.shape}，schema 一致: {df_pq.schema == df.schema}")
    except Exception as e:
        print(f"  Parquet 不可用: {type(e).__name__}: {e}")

    print("\n== 写入 JSON ==")
    json_path = tmp / "books.json"
    df.write_json(json_path)
    print(f"  JSON 文件大小 {json_path.stat().st_size} 字节")

    print("\n== 其它格式 ==")
    print("  Excel: df.write_excel('x.xlsx')  （需 xlsxwriter/openpyxl）")
    print("  数据库: df.write_database(..., connection=...)")
    print("  IPC/Feather: df.write_ipc(...)")

    import shutil
    shutil.rmtree(tmp, ignore_errors=True)


# ============================================================== 第三、四篇 表达式与转换
def demo_第7章_表达式入门() -> None:
    """第7~9章 表达式：入门、扩展、组合。"""
    import polars as pl

    df = _sample_df()

    print("== 表达式是 Polars 的核心抽象 ==")
    expr = pl.col("页数") * 1.1
    print(f"  表达式对象: {expr}")
    print(f"  应用到 DataFrame: {df.select(expr.alias('页数*1.1')).head(3).to_series().to_list()}")

    print("\n== 表达式可以自由组合 ==")
    df2 = df.with_columns(
        (pl.col("页数") / 200).alias("册"),
        (pl.col("页数") * 0.05).round(1).alias("估算阅读小时"),
    )
    print(df2.select("书名", "册", "估算阅读小时").head(4))

    print("\n== 常用的表达式函数 ==")
    print(df.select(
        pl.col("书名").str.to_uppercase().alias("大写"),
        pl.col("页数").clip(300, 700).alias("裁剪到300~700"),
        pl.col("难度").cast(pl.Float64).alias("转浮点"),
        pl.col("书名").str.len_chars().alias("标题长度"),
    ).head(3))

    print("\n== when/then/otherwise：条件表达式 ==")
    print(df.select(
        pl.when(pl.col("已读"))
          .then(pl.lit("已读"))
          .otherwise(pl.lit("未读"))
          .alias("状态")
    ).head(4))

    print("\n== 多条件分支 ==")
    print(df.select(
        pl.when(pl.col("页数") > 600).then(pl.lit("大部头"))
          .when(pl.col("页数") > 400).then(pl.lit("中等"))
          .otherwise(pl.lit("轻量"))
          .alias("体量")
    ).head(5))

    print("\n== 聚合表达式 ==")
    print(df.select(
        pl.col("页数").sum().alias("总页数"),
        pl.col("页数").mean().round(1).alias("平均页数"),
        pl.col("页数").quantile(0.5).alias("中位数"),
        pl.col("页数").std().round(1).alias("标准差"),
    ))

    print("\n== 表达式扩展：name 后缀与前缀 ==")
    print(df.select(
        pl.col("书名").name.suffix("_标题").alias("列名带后缀"),
        pl.col("页数").name.prefix("原始_").alias("列名带前缀"),
    ).head(3))


def demo_第10章_列的选取与创建() -> None:
    """第10章 列的选取与创建。"""
    import polars as pl

    df = _sample_df()

    print("== select：选取 ==")
    print(df.select(pl.col("书名"), pl.col("作者")))

    print("\n== 选择多列的正则 / 排除 ==")
    print(df.select(pl.exclude("书名", "作者")).columns)
    import polars.selectors as cs
    print(df.select(cs.starts_with("页")).columns)
    print(df.select(cs.matches("页数|难度")).columns)

    print("\n== with_columns：创建 / 修改列 ==")
    print(df.with_columns(
        pl.col("页数").alias("总页数"),
        pl.col("难度").mul(2).alias("难度x2"),
    ).select("书名", "总页数", "难度x2").head(4))

    print("\n== 多列同时操作 ==")
    print(df.with_columns(
        pl.col(["页数", "难度"]).name.prefix("原始_")
    ).columns)

    print("\n== 按位置选列 ==")
    print(df.select(df.columns[0], df.columns[2]))

    print("\n== 条件新增列 ==")
    print(df.with_columns(
        pl.when(pl.col("已读")).then(pl.lit(1)).otherwise(pl.lit(0)).alias("已读标记")
    ).select("书名", "已读标记").head(4))

    print("\n== rename 与 drop ==")
    print(df.rename({"页数": "总页数"}).columns)
    print(df.drop("已读").columns)


def demo_第11章_行的过滤与排序() -> None:
    """第11章 行的过滤与排序。"""
    import polars as pl

    df = _sample_df()

    print("== filter 基本用法 ==")
    print(df.filter(pl.col("分类") == "Python").height, "行是 Python 书")

    print("\n== 多条件 ==")
    print(df.filter((pl.col("分类") == "Python") & (pl.col("页数") > 400)).height, "行满足两个条件")
    print(df.filter((pl.col("分类") == "Go") | (pl.col("难度") >= 4)).height, "行满足或条件")

    print("\n== 链式过滤 ==")
    print(
        df.filter(pl.col("已读"))
          .filter(pl.col("页数") > 400)
          .select("书名", "页数")
    )

    print("\n== 排序 ==")
    print(df.sort("页数", descending=True).select("书名", "页数").head(3))
    print("\n  多列排序:")
    print(df.sort(["分类", "页数"], descending=[False, True]).select("书名", "分类", "页数").head(5))

    print("\n== is_between / is_in ==")
    print(df.filter(pl.col("页数").is_between(400, 600)).height, "行页数在 400~600")
    print(df.filter(pl.col("分类").is_in(["Python", "Go"])).height, "行分类是 Python 或 Go")

    print("\n== 按表达式过滤 ==")
    print(df.filter(pl.col("已读") & (pl.col("页数") > 500)).select("书名"))


def demo_第12章_文本时间与嵌套() -> None:
    """第12章 处理文本、时间和嵌套数据类型。"""
    import polars as pl
    from datetime import date, datetime

    print("== 文本处理 ==")
    df = _sample_df()
    print(df.select(
        pl.col("书名").str.to_lowercase().alias("小写"),
        pl.col("书名").str.replace("Python", "Py", literal=True).alias("替换"),
        pl.col("书名").str.slice(0, 6).alias("前6字"),
        pl.col("作者").str.split("").list.len().alias("作者字数"),
        pl.col("书名").str.strip_chars().alias("去空白"),
    ).head(4))

    print("\n== 时间处理 ==")
    tdf = pl.DataFrame({
        "日期": [date(2026, 9, 1), date(2026, 9, 15), date(2026, 11, 3)],
        "时间": [datetime(2026, 9, 1, 10, 30), datetime(2026, 9, 15, 14, 5), datetime(2026, 11, 3, 9, 0)],
    })
    print(tdf.select(
        pl.col("日期").dt.year().alias("年"),
        pl.col("日期").dt.month().alias("月"),
        pl.col("日期").dt.day().alias("日"),
        pl.col("日期").dt.weekday().alias("星期几(1=周一)"),
        pl.col("日期").dt.strftime("%Y/%m").alias("年月"),
        (pl.col("日期") - date(2026, 9, 1)).dt.total_days().alias("距基准天数"),
    ))

    print("\n== 嵌套类型处理 ==")
    nested = pl.DataFrame({
        "书名": ["流畅的Python", "Effective Python"],
        "作者": [{"姓": "拉马略", "名": "卢西亚诺"}, {"姓": "斯拉特金", "名": "布雷特"}],
        "标签": [["Python", "进阶"], ["Python", "最佳实践"]],
    })
    print(nested.select(
        pl.col("作者").struct.field("姓").alias("姓"),
        pl.col("标签").list.first().alias("第一个标签"),
        pl.col("标签").list.join("/").alias("标签拼接"),
    ))


def demo_第13章_汇总与聚合() -> None:
    """第13章 汇总与聚合。"""
    import polars as pl

    df = _sample_df()

    print("== 单次聚合 ==")
    print(df.select(
        pl.col("页数").sum().alias("总页数"),
        pl.col("页数").mean().round(1).alias("平均"),
        pl.col("页数").median().alias("中位数"),
        pl.col("页数").min().alias("最小"),
        pl.col("页数").max().alias("最大"),
    ))

    print("\n== group_by + agg ==")
    print(
        df.group_by("分类")
          .agg(
              pl.len().alias("数量"),
              pl.col("页数").sum().alias("总页数"),
              pl.col("页数").mean().round(1).alias("平均页数"),
              pl.col("已读").sum().alias("已读数"),
          )
          .sort("数量", descending=True)
    )

    print("\n== 多列聚合 ==")
    print(
        df.group_by("分类")
          .agg([
              pl.col("页数").sum().alias("页数合计"),
              pl.col("难度").max().alias("最高难度"),
          ])
    )

    print("\n== 组内极差：agg 上下文中组合多个聚合 ==")
    print(
        df.group_by("分类")
          .agg(
              (pl.col("页数").max() - pl.col("页数").min()).alias("页数极差"),
              (pl.col("页数").max() / pl.col("页数").min()).round(2).alias("最大最小比"),
          )
          .sort("页数极差", descending=True)
    )

    print("\n== 分组 + 过滤 + 排序 组合 ==")
    print(
        df.filter(pl.col("分类") == "Python")
          .group_by("已读")
          .agg(pl.len().alias("数量"), pl.col("页数").sum().alias("总页数"))
          .sort("总页数", descending=True)
    )

    print("\n== window 函数 ==")
    print(
        df.with_columns(
            pl.col("页数").rank("dense").over("分类").alias("组内排名"),
            (pl.col("页数") / pl.col("页数").sum().over("分类")).round(3).alias("组内占比"),
        ).select("书名", "分类", "组内排名", "组内占比").head(5)
    )


def demo_第14章_连接与拼接() -> None:
    """第14章 连接与拼接。"""
    import polars as pl

    df = _sample_df()

    authors = pl.DataFrame({
        "作者": ["卢西亚诺", "斯拉特金", "科利", "明日科技", "詹森斯", "郑征", "马瑟斯", "刘丹冰", "普拉达"],
        "国籍": ["巴西", "美国", "印度", "中国", "荷兰", "中国", "美国", "中国", "美国"],
        "风格": ["流畅", "实用", "严谨", "教程", "性能", "工程", "入门", "进阶", "经典"],
    })

    print("== inner join（内连接）==")
    print(df.join(authors, on="作者", how="inner").select("书名", "国籍").head(5))

    print("\n== left join（左连接，保留左表全部）==")
    extra = authors.head(3)
    print(df.join(extra, on="作者", how="left").select("书名", "国籍").head(5))
    print("  （左表 9 行，右表只有 3 行 -> 后面几行国籍为 null）")

    print("\n== anti join（找出没有匹配的行）==")
    print(df.join(extra, on="作者", how="anti").select("书名"))

    print("\n== concat：纵向拼接 ==")
    df_head = df.head(4)
    df_tail = df.tail(3)
    combined = pl.concat([df_head, df_tail])
    print(f"  4 + 3 -> {combined.height} 行")
    print(f"  pl.concat(..., how='vertical')  默认纵向")

    print("\n== concat 横向 ==")
    pages = pl.DataFrame({"序号": list(range(1, df.height + 1)),
                          "序号2": list(range(1, df.height + 1))})
    print(f"  横向拼接后列数: {pl.concat([df, pages], how='horizontal').width}")

    print("\n== concat 对齐（diagonal）==")
    df2 = df.select(["书名", "作者"]).head(3)
    print(f"  对齐模式下容许列不同: {pl.concat([df.head(3), df2], how='diagonal').width} 列")


def demo_第15章_重塑() -> None:
    """第15章 重塑：pivot / unpivot / melt。"""
    import polars as pl

    df = _sample_df()

    print("== unpivot / melt：宽表转长表 ==")
    wide = pl.DataFrame({
        "书名": ["流畅的Python", "Effective Python"],
        "页数": [520, 456],
        "难度": [3, 4],
    })
    print("  宽表:")
    print(wide)
    print("\n  melt 后（长表）:")
    print(wide.unpivot(index=["书名"], on=["页数", "难度"], variable_name="指标", value_name="值"))

    print("\n== pivot：长表转宽表 ==")
    long = wide.unpivot(index=["书名"], on=["页数", "难度"], variable_name="指标", value_name="值")
    print(long.pivot(values="值", index="书名", on="指标"))

    print("\n== concat 纵向 vs horizontal ==")
    print("  vertical: 行增加，列不变")
    print("  horizontal: 列增加，行不变")

    print("\n== transpose：转置 ==")
    print(wide.select(pl.all()).transpose(include_header=True, header_name="字段"))


# ============================================================== 第五篇 进阶
def demo_第16章_可视化() -> None:
    """第16章 数据可视化（Polars + matplotlib）。"""
    import polars as pl
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import tempfile
    import os

    df = _sample_df()

    cjk = _setup_cjk_font(matplotlib)
    print(f"  中文字体: {cjk or '未找到（标题可能显示为方块）'}")

    print("== Polars 出图工作流：聚合成表 -> matplotlib ==")
    agg = (
        df.group_by("分类")
          .agg(pl.col("页数").sum().alias("总页数"))
          .sort("总页数", descending=True)
    )
    print(agg)

    labels = agg["分类"].to_list()
    values = agg["总页数"].to_list()

    fig, ax = plt.subplots(figsize=(6, 3.4))
    bars = ax.bar(labels, values, color="#2b6cb0")
    ax.set_title("各分类总页数")
    ax.set_ylabel("页数")
    for b, v in zip(bars, values):
        ax.text(b.get_x() + b.get_width() / 2, b.get_height() + 30, str(v), ha="center")
    out = os.path.join(tempfile.gettempdir(), "polars_bar.png")
    fig.savefig(out, dpi=120, bbox_inches="tight")
    print(f"  图片已保存: {out}")

    print("\n== 也可以直接用 Polars 自带的 plot（需 hvplot）==")
    print("  df.group_by('分类').agg(pl.col('页数').sum()).plot(kind='bar', backend='hvplot')")
    print("  本程序统一用 matplotlib，因为它是 Polars 官方推荐的可视化路径之一")
    plt.close("all")


def demo_第17章_扩展Polars() -> None:
    """第17章 扩展Polars：自定义表达式与命名空间。"""
    import polars as pl

    print("== 自定义表达式命名空间 ==")

    @pl.api.register_expr_namespace("cn")
    class CnNamespace:
        """把中文文本处理封装成 pl.Expr 上的命名空间。"""

        def __init__(self, obj=None):
            self._obj = obj

        def char_len(self):
            """字符长度（中文按字算，不是字节）。"""
            return self._obj.str.len_chars()

        def byte_len(self):
            """字节长度（UTF-8 下中文占 3 字节）。"""
            return self._obj.str.len_bytes()

    df = _sample_df()
    print(df.select(
        pl.col("书名").cn.char_len().alias("字符数"),
        pl.col("书名").cn.byte_len().alias("字节数"),
    ).head(4))

    print("\n== 自定义 Python 函数应用到表达式 ==")
    print(
        df.select(
            pl.col("页数").map_elements(
                lambda p: "厚" if p > 500 else ("中" if p > 400 else "薄"),
                return_dtype=pl.Utf8,
            ).alias("体量")
        ).head(5)
    )
    print("  注意：map_elements 逐元素调用 Python 函数，比原生表达式慢很多，")
    print("  生产环境应尽量用 pl.Expr 原生组合表达。")

    print("\n== 注册 DataFrame 命名空间 ==")
    try:
        @pl.api.register_dataframe_namespace("stats")
        class StatsNamespace:
            def __init__(self, obj=None):
                self._obj = obj

            def page_summary(self):
                """一次性汇总页数统计。"""
                return self._obj.select(
                    pl.col("页数").sum().alias("总页数"),
                    pl.col("页数").mean().round(1).alias("平均页数"),
                    pl.len().alias("总本数"),
                )

        print(df.stats.page_summary())
    except Exception as e:
        print(f"  命名空间注册不可用: {type(e).__name__}: {e}")

    print("\n== UDF 的性能提醒 ==")
    print("  原生表达式 -> Rust 实现 -> 多线程并行，速度最快")
    print("  map_elements -> Python 逐元素调用 -> 有 GIL 与序列化开销")
    print("  能用原生表达式表达就不要用 UDF。")


def demo_第18章_内部原理() -> None:
    """第18章 Polars内部原理：Arrow、零拷贝、多线程。"""
    import polars as pl
    import pyarrow as pa

    print("== Arrow 内存格式互转 ==")
    df = _sample_df()
    arrow_table = df.to_arrow()
    print(f"  DataFrame -> Arrow Table: {arrow_table.num_rows} 行 {arrow_table.num_columns} 列")
    print(f"  Arrow schema: {[f.name for f in arrow_table.schema]}")

    back = pl.from_arrow(arrow_table)
    print(f"  Arrow -> DataFrame: shape={back.shape}  schema 一致: {back.schema == df.schema}")

    print("\n== 与 pandas 共享内存（零拷贝）==")
    pdf = df.to_pandas()
    print(f"  pandas DataFrame 内存地址: {hex(id(pdf))}")
    print("  df.to_pandas() 使用 Arrow -> pandas 的零拷贝路径（若列类型兼容）")
    print("  to_pandas() 默认 copy=False，可避免内存翻倍")

    print("\n== 多线程 ==")
    import os
    print(f"  CPU 核心数: {os.cpu_count()}")
    print(f"  Polars 线程池: {pl.thread_pool_size()} 线程")
    print(f"  当前环境变量限制: POLARS_MAX_THREADS={os.environ.get('POLARS_MAX_THREADS', '(未设置)')}")

    print("\n== 零拷贝示例 ==")
    arr = pa.array([1, 2, 3, 4, 5])
    s = pl.Series("nums", arr)
    print(f"  从 Arrow array 构建 Series: {s.to_list()}")
    print("  Polars 的 Series 本身就是 Arrow array 的零拷贝包装")

    print("\n== 性能对比：Polars vs pandas ==")
    import time
    n = 300_000
    pdf2 = __import__("pandas").DataFrame({
        "a": range(n),
        "b": [i % 100 for i in range(n)],
    })
    pldf = pl.from_pandas(pdf2)

    t0 = time.perf_counter()
    r1 = pdf2.groupby("b")["a"].sum()
    t1 = time.perf_counter()
    r2 = pldf.group_by("b").agg(pl.col("a").sum())
    t2 = time.perf_counter()
    print(f"  pandas groupby+sum: {t1-t0:.3f}s")
    print(f"  polars group_by+agg: {t2-t1:.3f}s")
    print(f"  polars 加速比: {(t1-t0)/(t2-t1):.1f}x（数据量与硬件有关）")
    print(f"  结果一致: {sorted(r1.tolist()) == sorted(r2['a'].to_list())}")


# ============================================================== 主流程
def main() -> None:
    cover(
        "7",
        BOOK,
        AUTHOR,
        "Polars 的完整使用手册：从表达式 API 到惰性查询，再到 Arrow 内存模型与 GPU 加速。",
        [
            "第一篇 基础（第1~3章）：Polars简介 / Polars入门 / 从pandas到Polars",
            "第二篇 数据形态（第4~6章）：数据结构和数据类型 / 即时API和惰性API / 读取和写入数据",
            "第三篇 表达式（第7~9章）：表达式入门 / 表达式扩展 / 表达式组合",
            "第四篇 转换（第10~15章）：列的选取与创建 / 行的过滤与排序 / 处理文本、时间和嵌套数据类型 / 汇总与聚合 / 连接与拼接 / 重塑",
            "第五篇 进阶（第16~18章）：数据可视化 / 扩展Polars / Polars内部原理",
            "附录：使用GPU加速Polars（NVIDIA RAPIDS）",
        ],
    )

    part("第一篇  基础（第1~3章）")
    section("知识地图")
    points([
        "第1章 Polars简介：Rust 实现、多线程、列式、Arrow 内存格式、生态定位",
        "第2章 Polars入门：DataFrame 创建、select / filter / group_by / agg、schema",
        "第3章 从pandas到Polars：API 对照表、思维转变（表达式式、无 inplace）、互转",
    ])
    demo("第1章 Polars 简介", demo_第1章_简介)
    demo("第2章 Polars 入门", demo_第2章_入门)
    demo("第3章 从 pandas 到 Polars", demo_第3章_从pandas到Polars)

    part("第二篇  数据形态（第4~6章）")
    section("知识地图")
    points([
        "第4章 数据结构和数据类型：整数 / 浮点 / 布尔 / 字符串 / 日期 / Categorical / Struct / List；null 与 NaN 的区别",
        "第5章 即时API和惰性API：DataFrame vs LazyFrame、查询优化、explain()、collect(streaming=True)",
        "第6章 读取和写入数据：CSV / Parquet / JSON / IPC / Excel / 数据库，类型推断与 schema_overrides",
    ])
    demo("第4章 数据结构和数据类型", demo_第4章_数据结构与类型)
    demo("第5章 即时 API 和惰性 API", demo_第5章_即时与惰性API)
    demo("第6章 读取和写入数据", demo_第6章_读写数据)

    part("第三篇  表达式（第7~9章）")
    section("知识地图")
    points([
        "第7章 表达式入门：表达式是「列 -> 新列」的函数；.name 后缀、.alias()",
        "第8章 表达式扩展：clip / round / cast / str.* / dt.* / when-then-otherwise / map_elements",
        "第9章 表达式组合：with_columns 批量创建、over() 窗口函数、水平与垂直组合",
    ])
    demo("第7~9章 表达式入门、扩展与组合", demo_第7章_表达式入门)

    part("第四篇  转换（第10~15章）")
    section("知识地图")
    points([
        "第10章 列的选取与创建：select / with_columns / exclude / 正则选择 / rename / drop",
        "第11章 行的过滤与排序：filter 条件组合、is_between、is_in、sort 多列",
        "第12章 处理文本、时间和嵌套数据类型：str.* 命名空间、dt.* 命名空间、struct / list 操作",
        "第13章 汇总与聚合：单次聚合、group_by + agg、多列聚合、window 函数",
        "第14章 连接与拼接：join 的五种方式、concat 的三种模式",
        "第15章 重塑：unpivot / melt、pivot、transpose",
    ])
    demo("第10章 列的选取与创建", demo_第10章_列的选取与创建)
    demo("第11章 行的过滤与排序", demo_第11章_行的过滤与排序)
    demo("第12章 文本、时间与嵌套类型", demo_第12章_文本时间与嵌套)
    demo("第13章 汇总与聚合", demo_第13章_汇总与聚合)
    demo("第14章 连接与拼接", demo_第14章_连接与拼接)
    demo("第15章 重塑", demo_第15章_重塑)

    part("第五篇  进阶（第16~18章）")
    section("知识地图")
    points([
        "第16章 数据可视化：Polars 聚合出表 + matplotlib / hvplot 出图",
        "第17章 扩展Polars：register_expr_function、自定义命名空间、UDF 的性能代价",
        "第18章 Polars内部原理：Arrow 内存格式、零拷贝、多线程引擎、与 pandas 的性能对比",
        "附录 GPU 加速：NVIDIA RAPIDS 的 cuDF 后端，安装与基准测试",
    ])
    demo("第16章 数据可视化", demo_第16章_可视化)
    demo("第17章 扩展 Polars", demo_第17章_扩展Polars)
    demo("第18章 Polars 内部原理与性能对比", demo_第18章_内部原理)

    part("总结")
    section("这本书的核心主张")
    points([
        "一切操作都是表达式：select / with_columns / filter 的参数不是数据，而是「数据到数据的函数」。",
        "先想清楚「数据形状」，再写操作——Polars 的 API 强迫你把中间结果显式化。",
        "能用原生表达式表达的，就不要用 map_elements（Python UDF 会丢掉多线程优势）。",
        "数据量大或链条长时，用 LazyFrame 让优化器替你干活。",
        "Polars 与 Arrow 生态是一家人：Arrow / DuckDB / PyArrow / DataFusion 都用同一套内存格式。",
    ])
    note(
        "学习路径建议：\n"
        "· 已有 pandas 基础的人，直接对照第3章的表格迁移，一周内能上手；\n"
        "· 表达式（第7~9章）是 Polars 与 pandas 最大的思维差异，值得反复练；\n"
        "· 惰性查询（第5章）在数据量大时收益明显，小数据上不必强用；\n"
        "· GPU 加速是进阶话题，等 CPU 优化做完再考虑 RAPIDS。"
    )
    takeaway([
        "Polars 的核心是表达式：col('x') * 2 是一个函数，作用于整列，不是逐行循环。",
        "DataFrame 用于交互探索，LazyFrame 用于管道与大数据量；两者 API 高度重叠。",
        "select 选列、with_columns 造列、filter 筛行、group_by+agg 分组聚合、join/concat 拼数据——五组操作覆盖 90% 场景。",
        "Polars 严格区分 null 与 NaN，也严格区分类型：脏数据要先显式处理，不要指望自动兜底。",
        "性能三板斧：原生表达式 > 惰性查询 > Arrow 零拷贝；map_elements 是最后手段。",
        "存储选型：Parquet 列式压缩且保类型，是数据湖的默认选择；CSV 只适合交换与查看。",
        "生态融合是最大优势：与 Arrow / DuckDB / PyArrow / PyTorch 打通，数据不用来回转换。",
    ])


if __name__ == "__main__":
    main()
