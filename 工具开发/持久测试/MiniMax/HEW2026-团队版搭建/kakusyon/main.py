# アプリ起動の入口。開発・展示・実運用すべてこのファイルから起動します。
# 画面受付・DB処理・入札の業務処理は各機能へ分ける。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""起動入口。

    python main.py           # waitress（展示・実運用・性能計測と同じ構成）
    python main.py --dev     # Flask 開発サーバー（デバッグ用）
    HEW_DEV_SERVER=1 python main.py   # 同上（環境変数で切替）

接続先は HOST / PORT 環境変数で変えられます（既定 127.0.0.1:5000）。
`waitress-serve main:app` による起動も従来どおり使えます。
"""

import os
import sys

from app import create_app

app = create_app()


def _host():
    return os.environ.get("HOST", "127.0.0.1")


def _port():
    for name in ("PORT", "HEW_TEST_PORT"):
        value = os.environ.get(name)
        if value:
            return int(value)
    return 5000


def _serve():
    host, port = _host(), _port()
    if "--dev" in sys.argv or os.environ.get("HEW_DEV_SERVER") == "1":
        # デバッグ用の開発サーバー。本番・計測は waitress で行うこと。
        print(f"Flask 開発サーバー: http://{host}:{port} （開発専用）")
        app.run(host=host, port=port)
        return
    from waitress import serve

    threads = int(os.environ.get("WAITRESS_THREADS", "32"))
    print(f"waitress: http://{host}:{port} threads={threads}")
    serve(
        app,
        host=host,
        port=port,
        threads=threads,
        connection_limit=256,
        channel_timeout=300,
    )


if __name__ == "__main__":
    _serve()
