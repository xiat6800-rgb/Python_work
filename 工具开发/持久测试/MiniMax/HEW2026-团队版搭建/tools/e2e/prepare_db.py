# -*- coding: utf-8 -*-
"""テスト用データベースを用意します。

    python tools/e2e/prepare_db.py          # 不足分だけ作る
    python tools/e2e/prepare_db.py --drop   # 作り直す（テスト用DBのみ）

`DB-deploy/deploy.sql` と `upgrade-*.sql` をテスト用データベースへ適用します。
`deploy.sql` は "CREATE DATABASE hew" と "USE hew" を含むため、テスト用DB名へ
書き換えて実行します。プロシージャは使っていないので ";" 単位に分割できます。
"""

import argparse
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import mysql.connector  # noqa: E402

from common import (  # noqa: E402
    REPO_ROOT,
    TEST_DB,
    db_settings,
    require_test_database,
)

SCRIPTS = ["deploy.sql", "upgrade-drawing.sql", "upgrade-stream.sql"]


def strip_comments(text):
    """コメント（-- から行末まで）を取り除きます。"""
    lines = []
    for line in text.splitlines():
        index = line.find("--")
        if index >= 0:
            line = line[:index]
        lines.append(line)
    return "\n".join(lines)


def statements_of(path):
    """SQL ファイルを実行可能な文単位に分けます。"""
    text = path.read_text(encoding="utf-8")
    text = re.sub(
        r"CREATE DATABASE IF NOT EXISTS\s+\w+",
        f"CREATE DATABASE IF NOT EXISTS {TEST_DB}",
        text,
        flags=re.IGNORECASE,
    )
    text = re.sub(r"^\s*USE\s+\w+\s*;?\s*$", "", text, flags=re.IGNORECASE | re.MULTILINE)
    text = strip_comments(text)
    return [part.strip() for part in text.split(";") if part.strip()]


def server_connection():
    settings = db_settings()
    return mysql.connector.connect(**settings)


def main():
    parser = argparse.ArgumentParser(description="テスト用データベースを用意します。")
    parser.add_argument(
        "--drop",
        action="store_true",
        help="テスト用データベースを削除してから作り直します。",
    )
    args = parser.parse_args()

    require_test_database()

    conn = server_connection()
    try:
        cur = conn.cursor()
        if args.drop:
            cur.execute(f"DROP DATABASE IF EXISTS {TEST_DB}")
            print(f"dropped database {TEST_DB}")
        cur.execute(
            f"CREATE DATABASE IF NOT EXISTS {TEST_DB} "
            "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
        )
        cur.execute(f"USE {TEST_DB}")
        for name in SCRIPTS:
            path = REPO_ROOT / "DB-deploy" / name
            count = 0
            for statement in statements_of(path):
                cur.execute(statement)
                if cur.with_rows:
                    cur.fetchall()
                count += 1
            print(f"applied {name}: {count} statements")
        cur.execute(f"USE {TEST_DB}")
        cur.execute("SHOW TABLES")
        tables = [row[0] for row in cur.fetchall()]
        print(f"tables in {TEST_DB}: {len(tables)}")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
