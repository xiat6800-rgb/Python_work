# -*- coding: utf-8 -*-
"""データベースのマイグレーション実行ツール。

    python tools/db_migrate.py             # 未適用のマイグレーションを順に適用
    python tools/db_migrate.py --status    # 適用状況を表示
    python tools/db_migrate.py --dry-run   # 実行予定のSQLを表示（接続不要）

接続先は `DATABASE_URL`（環境変数またはリポジトリ直下の .env）です。
適用履歴は `schema_migrations` テーブルに記録され、適用済みのものは
スキップします。各SQLスクリプトは冪等（再実行しても壊れない）なので、

- 空のデータベースに対して実行した場合
- 手作業で deploy.sql → upgrade-*.sql を適用済みのデータベースに対して実行した場合

のどちらでも同じ結果になります。実行前に必ずバックアップを取得してください:

    mysqldump -u root -p --single-transaction <DB名> > backup_before_migrate.sql
"""

import argparse
import os
import re
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

import mysql.connector

REPO_ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS_DIR = REPO_ROOT / "DB-deploy"

# 適用順（バージョン番号は記録用。ファイル名と1対1で対応する）。
MIGRATIONS = [
    ("0001", "deploy.sql"),
    ("0002", "upgrade-drawing.sql"),
    ("0003", "upgrade-stream.sql"),
]


def load_dotenv_file(path):
    """.env を読みます（環境変数が優先されます）。"""
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())


def database_url():
    value = os.environ.get(
        "DATABASE_URL", "mysql+mysqlconnector://root@127.0.0.1:3306/hew"
    )
    url = urlsplit(value)
    return dict(
        host=url.hostname or "127.0.0.1",
        port=url.port or 3306,
        user=unquote(url.username or "root"),
        password=unquote(url.password or ""),
        database=unquote(url.path.lstrip("/")) or "hew",
    )


def strip_comments(text):
    """コメント（-- から行末まで）を取り除きます。"""
    lines = []
    for line in text.splitlines():
        index = line.find("--")
        if index >= 0:
            line = line[:index]
        lines.append(line)
    return "\n".join(lines)


def statements_of(path, database):
    """SQL ファイルを実行可能な文単位に分けます。

    `CREATE DATABASE` / `USE` は対象データベース名へ読み替えて実行します
    （tools/e2e/prepare_db.py と同じ方式）。
    """
    text = path.read_text(encoding="utf-8")
    text = re.sub(
        r"CREATE DATABASE IF NOT EXISTS\s+\w+",
        f"CREATE DATABASE IF NOT EXISTS {database}",
        text,
        flags=re.IGNORECASE,
    )
    text = re.sub(
        r"^\s*USE\s+\w+\s*;?\s*$", "", text, flags=re.IGNORECASE | re.MULTILINE
    )
    text = strip_comments(text)
    return [part.strip() for part in text.split(";") if part.strip()]


def ensure_migration_table(cur):
    """適用履歴テーブルを作ります。"""
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version VARCHAR(16) PRIMARY KEY,
            script VARCHAR(100) NOT NULL,
            applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
        """
    )


def applied_versions(cur):
    cur.execute("SELECT version FROM schema_migrations")
    return {row[0] for row in cur.fetchall()}


def main():
    parser = argparse.ArgumentParser(description="DBマイグレーションを適用します。")
    parser.add_argument(
        "--status", action="store_true", help="適用状況の表示だけを行います。"
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="実行予定のSQL文を表示します（DBへ接続しません）。",
    )
    args = parser.parse_args()

    load_dotenv_file(REPO_ROOT / ".env")
    settings = database_url()
    database = settings.pop("database")

    if args.dry_run:
        for version, name in MIGRATIONS:
            path = MIGRATIONS_DIR / name
            count = len(statements_of(path, database))
            print(f"[dry-run] {version} {name}: {count} statements")
        return

    conn = mysql.connector.connect(**settings)
    try:
        cur = conn.cursor()
        cur.execute(
            f"CREATE DATABASE IF NOT EXISTS {database} "
            "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
        )
        cur.execute(f"USE {database}")
        ensure_migration_table(cur)
        conn.commit()

        done = applied_versions(cur)
        pending = [(v, n) for v, n in MIGRATIONS if v not in done]

        if args.status:
            for version, name in MIGRATIONS:
                state = "適用済み" if version in done else "未適用"
                print(f"{version} {name:<24} {state}")
            print(f"database: {database} / pending: {len(pending)}")
            return

        if not pending:
            print(f"すべて適用済みです（database: {database}）")
            return

        for version, name in pending:
            path = MIGRATIONS_DIR / name
            statements = statements_of(path, database)
            for statement in statements:
                cur.execute(statement)
                if cur.with_rows:
                    cur.fetchall()
            cur.execute(
                "INSERT INTO schema_migrations(version, script) VALUES(%s, %s)",
                (version, name),
            )
            conn.commit()
            print(f"applied {version} {name}: {len(statements)} statements")
        print(f"完了（database: {database} / applied: {len(pending)}）")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
