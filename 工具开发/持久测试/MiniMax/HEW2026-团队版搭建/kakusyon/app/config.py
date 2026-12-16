# 環境設定・秘密情報・保存先・各種上限・開催日時の設定を一元管理する。
# イベント終了と約2時間後のアプリ停止を区別する。
# 優先順位は「create_app(config) の上書き > 環境変数（.env を含む）> 既定値」。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""環境設定の一元管理。

- `get_setting(name)` で全モジュールが同じ順序で設定を読む。
- `apply_overrides(...)` は `create_app(config)` から呼ばれ、テストが
  DB接続先・保存先・イベント日時を注入できるようにする。
"""

import os
from pathlib import Path
from urllib.parse import unquote, urlsplit

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]

# リポジトリ直下の .env を読み込む（環境変数が優先されます）。
load_dotenv(ROOT / ".env")

# create_app(config) による上書き。環境変数より優先します。
_OVERRIDES = {}


def apply_overrides(mapping):
    """`create_app(config)` から渡された上書き設定を記録します。"""
    for key, value in (mapping or {}).items():
        if value is None:
            continue
        _OVERRIDES[str(key)] = str(value)


def get_setting(name, default=None):
    """設定値を返します（上書き > 環境変数 > 既定値）。"""
    if name in _OVERRIDES:
        return _OVERRIDES[name]
    return os.environ.get(name, default)


def db_connect_args():
    """DATABASE_URL を mysql.connector の接続引数へ変換します。"""
    url = urlsplit(
        get_setting(
            "DATABASE_URL", "mysql+mysqlconnector://root@127.0.0.1:3306/hew"
        )
    )
    return dict(
        host=url.hostname or "127.0.0.1",
        port=url.port or 3306,
        user=unquote(url.username or "root"),
        password=unquote(url.password or ""),
        database=unquote(url.path.lstrip("/")),
        time_zone="+09:00",
    )


class Config:
    """アプリ設定。値は解決時点の設定（上書き・環境変数）から取ります。"""

    # POST 本文の上限（合成PNG 5MiB ＋ ZIP を見込んだ値）。
    MAX_CONTENT_LENGTH = 57 * 1024 * 1024

    @property
    def secret_key(self):
        return get_setting("SECRET_KEY", "")

    @property
    def db_pool_size(self):
        # mysql-connector-python の上限は 32 接続。
        return max(1, min(32, int(get_setting("DB_POOL_SIZE", "32"))))

    @property
    def upload_folder(self):
        return get_setting("UPLOAD_FOLDER", "kakusyon/art")

    def event_time(self, name):
        """イベント日時（ISO 8601）を返します。未設定なら None。"""
        return get_setting(name)
