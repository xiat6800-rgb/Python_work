# Flaskアプリ全体を初期化し、各機能を登録する。
# create_app(config) で設定・拡張機能・Blueprint・CLIを組み立てる。
# 画面HTMLはtemplates、ブラウザ側の描画・復元はstatic/js、見た目はstatic/cssへ配置する予定。
# static/imgには公開素材だけを置き、原寸PNG・レイヤーZIPは認可付きで取得させる。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""アプリ生成と各機能の登録。"""

from . import common
from . import config as config_module

from .commands import register_commands

# 生成済みのFlaskアプリ。複数回 create_app を呼んでも登録は一度だけです。
_app = None


def create_app(config=None):
    """Flaskアプリを生成し、各機能のルートとCLIを登録して返します。

    `config` には設定の上書き（DATABASE_URL・UPLOAD_FOLDER・EVENT_START などを
    キーに持つ辞書）を渡せます。テストが独立したDB接続先・保存先・活動時間を
    注入するために使い、ルート読み込み前に反映する必要があります。
    そのため、`config` 付きの呼び出しを最初に行ってください。
    （SECRET_KEY のみアプリ生成時に解決されるため、環境変数で指定してください）

    画面受付は各機能パッケージの routes.py が共通アプリへ登録し、
    業務処理は services 配下が担当します。
    """
    global _app
    if config is not None:
        # ルート（image_service 等）の読み込み前に反映します。
        config_module.apply_overrides(config)
    if _app is not None:
        return _app

    from .admin import routes as admin_route
    from .artworks import routes as artworks_route
    from .artworks import qr
    from .auctions import routes as auctions_route
    from .auth import routes as auth_route
    from .comments import routes as comments_route
    from .favorites import routes as favourites_route
    from .home import routes as home_route
    from .notifications import routes as notifications_route
    from .points import routes as points_route
    from .search import routes as search_route
    from .streams import routes as streams_route

    register_commands(common.app)
    _app = common.app
    return _app


# 注意: ルートの読み込み（＝設定の反映）は create_app() の呼び出し時に行われます。
# 従来どおり `from app.common import app` でも参照できますが、ルートが有効になるのは
# create_app() を呼んだ後です（main.py は import 時に呼んでいます）。
