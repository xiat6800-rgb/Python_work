# -*- coding: utf-8 -*-
"""回帰テストの共通設定とユーティリティ。

接続先とデータベースは環境変数で決めます（ハードコードしません）。

- ``HEW_TEST_DB``        テスト用データベース名（既定 ``hew_test``）
- ``HEW_TEST_BASE_URL``  対象のURL（既定 ``http://127.0.0.1:5000``）
- ``DATABASE_URL``       接続元のURL（``run_all.py`` がテスト用DBへ差し替えます）

テスト用のデータベース以外は破壊したくないため、DB 名に ``test`` が
含まれない場合は ``HEW_ALLOW_NONTEST_DB=1`` を明示しない限り接続しません。
"""

import os
import time
from pathlib import Path
from urllib.parse import unquote, urlsplit

import mysql.connector

REPO_ROOT = Path(__file__).resolve().parents[2]
BASE_URL = os.environ.get("HEW_TEST_BASE_URL", "http://127.0.0.1:5000").rstrip("/")
# 既存のスイートは BASE という名前で参照しています。
BASE = BASE_URL
TEST_DB = os.environ.get("HEW_TEST_DB", "hew_test")
ALLOW_NONTEST_DB = os.environ.get("HEW_ALLOW_NONTEST_DB") == "1"


def db_settings():
    """接続元の設定を読み取ります（DB 名は差し替え前）。"""
    url = urlsplit(
        os.environ.get(
            "DATABASE_URL", "mysql+mysqlconnector://root@127.0.0.1:3306/hew"
        )
    )
    return {
        "host": url.hostname or "127.0.0.1",
        "port": url.port or 3306,
        "user": unquote(url.username or "root"),
        "password": unquote(url.password or ""),
        "time_zone": "+09:00",
    }


def require_test_database():
    """テスト用DB以外への接続を止めます。"""
    if not ALLOW_NONTEST_DB and "test" not in TEST_DB.lower():
        raise SystemExit(
            "中止: テスト用データベースではない "
            f"'{TEST_DB}' に接続しようとしています。"
            " HEW_TEST_DB に test を含む名前を指定するか、"
            " HEW_ALLOW_NONTEST_DB=1 を明示してください。"
        )


def connect(database=None):
    """テスト用データベースへ接続します。"""
    settings = db_settings()
    settings["database"] = database or TEST_DB
    return mysql.connector.connect(**settings)


def _split_statements(query):
    """複合SQL を文単位に分けます（プロシージャは使用しません）。"""
    statements = []
    for piece in query.split(";"):
        piece = piece.strip()
        if not piece:
            continue
        if piece.lower().startswith("use "):
            continue
        statements.append(piece)
    return statements


def _format_row(row):
    values = []
    for value in row:
        if value is None:
            values.append("NULL")
        else:
            values.append(str(value))
    return "\t".join(values)


def sql(query, *params):
    """SQL を実行し、結果をタブ区切り・改行区切りで返します。

    ``mysql`` コマンドの ``--batch`` 出力と同じ形式なので、既存の検証スクリプトが
    そのまま使えます。該当する行が無いときは空文字を返します。
    パラメーターがある場合は ``%s`` プレースホルダーに渡します。
    """
    require_test_database()
    conn = connect()
    try:
        cur = conn.cursor()
        lines = []
        for statement in _split_statements(query):
            if params:
                cur.execute(statement, params)
            else:
                cur.execute(statement)
            if cur.description:
                for row in cur.fetchall():
                    lines.append(_format_row(row))
        # mysql-connector-python は自動コミットしないため、明示的に確定します
        # （ステートメントごとに接続を切り替えるため、確定しないと別接続から見えません）。
        conn.commit()
        return "\n".join(lines)
    finally:
        conn.close()


def new_username(prefix="u"):
    """実行ごとに重複しないユーザー名を作ります。"""
    return f"{prefix}{int(time.time() * 1000) % 100000000}"


def origin_headers(url=None):
    """同一オリジンとして POST するためのヘッダーを返します。

    サーバーは ``Origin`` か ``Sec-Fetch-Site`` の無い POST を拒否します。
    ブラウザ以外のクライアント（テスト・計測ツール）は_origin を明示します。
    """
    target = (url or BASE_URL).rstrip("/")
    return {"Origin": target}


# スクリーンショットやログの出力先（リポジトリ内の tools/e2e/result）。
RESULT_DIR = Path(
    os.environ.get(
        "HEW_TEST_RESULT_DIR", str(Path(__file__).resolve().parent / "result")
    )
)
RESULT_DIR.mkdir(parents=True, exist_ok=True)


def result_path(name):
    """出力先ディレクトリを作ってファイルパスを返します。"""
    RESULT_DIR.mkdir(parents=True, exist_ok=True)
    return RESULT_DIR / name


def upload_folder():
    """作品の保存先フォルダーを返します（環境変数 > リポジトリの .env）。"""
    value = os.environ.get("UPLOAD_FOLDER")
    if value:
        return value
    env_file = REPO_ROOT / ".env"
    if env_file.is_file():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            if line.strip().startswith("UPLOAD_FOLDER="):
                return line.split("=", 1)[1].strip()
    return str(REPO_ROOT / "kakusyon" / "art")


UPLOAD_FOLDER = upload_folder()
