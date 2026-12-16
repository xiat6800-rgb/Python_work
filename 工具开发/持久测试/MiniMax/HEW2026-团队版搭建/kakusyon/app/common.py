# 現行のFlaskアプリ生成・MariaDB接続などの共通処理を置く。
# 設定は config、DB接続プールは extensions に分離済み。ここでは互換のため
# 従来どおり `from app.common import app, transaction` での参照を維持する。
# 秘密情報は環境設定（.env）で管理し、業務処理はサービスへ分ける。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

from hashlib import sha256
from pathlib import Path

from flask import Flask, abort, request
import mysql.connector
from werkzeug.middleware.proxy_fix import ProxyFix

from .config import ROOT, get_setting
from .extensions import connect_sql, transaction  # noqa: F401（互換エクスポート）

from app.services import event_service

app = Flask(__name__)
deployment_key = get_setting("SECRET_KEY", "")
if (
    not deployment_key
    or sha256(deployment_key.encode()).hexdigest()
    == "2f2f1edb844e34419c1509f7ee94ed6ccb6bed3e39951bc57df639770e34eed9"
):
    import secrets

    instance = Path(app.instance_path)
    instance.mkdir(parents=True, exist_ok=True)
    key_path = instance / "session.key"
    try:
        with key_path.open("x", encoding="ascii") as key_file:
            key_file.write(secrets.token_hex(32))
    except FileExistsError:
        pass
    deployment_key = key_path.read_text("ascii").strip()
app.config["SECRET_KEY"] = deployment_key
app.config["MAX_CONTENT_LENGTH"] = 57 * 1024 * 1024

# リバースプロキシ配下では TRUSTED_PROXY_COUNT=1 を設定する。
# X-Forwarded-For / -Proto / -Host を信頼して request.host_url 等を補正する。
_trusted_proxy_count = int(get_setting("TRUSTED_PROXY_COUNT", "0") or "0")
if _trusted_proxy_count > 0:
    app.wsgi_app = ProxyFix(
        app.wsgi_app,
        x_for=_trusted_proxy_count,
        x_proto=_trusted_proxy_count,
        x_host=_trusted_proxy_count,
    )


def event_time(name):
    """イベント日時を返します。判定は event_service が一括して担います。"""
    return event_service.event_time(name)


def event_open(minutes=0):
    """イベント期間内なら True を返します。"""
    return event_service.is_event_open(minutes)


@app.before_request
def reject_cross_site_posts():
    """POST が同一オリジンから送られたことを確認します。

    - `Sec-Fetch-Site: cross-site` は拒否（別オリジンのフォームやfetch）。
    - `Origin` がありリクエスト先と異なる場合は拒否。
    - どちらのヘッダーも無いリクエストは拒否（ブラウザの同一オリジン POST は
      `Origin` か `Sec-Fetch-Site` を必ず送るため、無いものは攻撃とみなす）。
      Bearer トークンを使う API 呼び出しだけは例外として許可します。
    """
    if request.method != "POST":
        return
    fetch_site = request.headers.get("Sec-Fetch-Site")
    origin = request.headers.get("Origin")
    if fetch_site == "cross-site":
        abort(403)
    if origin and origin != request.host_url.rstrip("/"):
        abort(403)
    if not origin and not fetch_site:
        if request.path.startswith("/api/") and request.headers.get("Authorization"):
            return
        abort(403)


@app.context_processor
def operational_times():
    return {"app_stop": event_time("APP_STOP")}


@app.errorhandler(mysql.connector.Error)
def database_error(exc):
    app.logger.error(
        "MariaDB error %s on %s: %s", exc.errno, request.endpoint, exc
    )
    message = "データベースに接続できません。時間をおいてもう一度お試しください。"
    if request.endpoint in (
        "save_draft",
        "publish_auction",
        "share_image",
        "auction_state",
    ):
        return {"error": message}, 503
    from flask import render_template

    return render_template("canvas_mode_error.html", message=message), 503
