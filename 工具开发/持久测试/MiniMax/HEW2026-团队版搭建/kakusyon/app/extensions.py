# DB・ログイン管理・CSRF対策などの共通拡張を初期化する。
# アプリへの登録はアプリ初期化処理（app/__init__.py）で行い、
# 各機能からは app.common 経由の互換エクスポートも使える。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""DB接続プールと共通トランザクション。

リクエストごとにTCP接続を開き直すと、短時間の集中負荷でOSの一時ポートが
枯渇して接続自体が失敗する（実測: TIME_WAIT 9,229件で 503 が発生）。
プールを使い回して接続の確立・切断回数を抑える。
"""

from contextlib import contextmanager
import threading

import mysql.connector
from mysql.connector import pooling

from .config import db_connect_args, get_setting

# プロセス内で共有する接続プール。
_POOL = None
# 初回生成の同時実行を防ぐロック。
_POOL_LOCK = threading.Lock()


def connect_sql():
    """DB接続をプールから取得します。"""
    global _POOL
    if _POOL is None:
        with _POOL_LOCK:
            if _POOL is None:
                _POOL = pooling.MySQLConnectionPool(
                    pool_name="hew_pool",
                    pool_size=max(1, min(32, int(get_setting("DB_POOL_SIZE", "32")))),
                    pool_reset_session=True,
                    **db_connect_args(),
                )
    return _POOL.get_connection()


@contextmanager
def transaction():
    """コミット／ロールバックをまとめて行うトランザクションを返します。"""
    with connect_sql() as conn, conn.cursor(dictionary=True) as cursor:
        try:
            yield cursor
            conn.commit()
        except Exception:
            conn.rollback()
            raise
