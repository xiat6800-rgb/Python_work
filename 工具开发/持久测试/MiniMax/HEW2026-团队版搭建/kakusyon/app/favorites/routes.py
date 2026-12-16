from flask import abort, redirect, request, session, url_for

from app.common import app, transaction
from app.services import favorite_service


def _return_to(scope, auction_id):
    """お気に入り操作の戻り先を決めます。外部URLへは遷移しません。"""
    if scope == "detail" and auction_id:
        return url_for("show_auction_detail", id=auction_id)
    return url_for("index", view="favorites")


def list_artwork_favorites(cur, user_id):
    """本人の作品お気に入り一覧を取得します。"""
    return favorite_service.fetch_artwork_favorites(cur, user_id)


def list_auction_favorites(cur, user_id):
    """本人のオークションお気に入り一覧を取得します。"""
    return favorite_service.fetch_auction_favorites(cur, user_id)


@app.post("/favorite")
def add_auction_favorite():
    """オークションのお気に入りを登録します（カードからは解除も兼用）。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    auction = request.form.get("art_id", type=int)
    with transaction() as cur:
        cur.execute("SELECT id FROM auctions WHERE id=%s", (auction,))
        if not cur.fetchone():
            abort(404)
        if request.form.get("action") == "remove":
            favorite_service.remove_auction_favorite(cur, user, auction)
        else:
            favorite_service.add_auction_favorite(cur, user, auction)
    return redirect(url_for("show_auction_detail", id=auction))


@app.post("/favorite/remove")
def remove_auction_favorite():
    """オークションのお気に入りを解除します。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    auction = request.form.get("art_id", type=int)
    with transaction() as cur:
        favorite_service.remove_auction_favorite(cur, user, auction)
    if request.form.get("from_list"):
        return redirect(url_for("index", view="favorites"))
    return redirect(url_for("show_auction_detail", id=auction))


@app.post("/favorite/artwork")
def add_artwork_favorite():
    """作品のお気に入りを登録します（詳細画面からは解除も兼用）。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    artwork = request.form.get("artwork_id", type=int)
    auction = request.form.get("auction_id", type=int)
    with transaction() as cur:
        cur.execute("SELECT id FROM artworks WHERE id=%s", (artwork,))
        if not cur.fetchone():
            abort(404)
        if request.form.get("action") == "remove":
            favorite_service.remove_artwork_favorite(cur, user, artwork)
        else:
            favorite_service.add_artwork_favorite(cur, user, artwork)
    return redirect(_return_to(request.form.get("scope"), auction))


@app.post("/favorite/artwork/remove")
def remove_artwork_favorite():
    """作品のお気に入りを解除します。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    artwork = request.form.get("artwork_id", type=int)
    with transaction() as cur:
        favorite_service.remove_artwork_favorite(cur, user, artwork)
    return redirect(_return_to(request.form.get("scope"), request.form.get("auction_id", type=int)))


@app.context_processor
def item_bookmark():
    """詳細画面に出品と作品それぞれのお気に入り状態を表示します。"""
    if request.endpoint != "show_auction_detail" or not session.get("user_id"):
        return {}
    auction = request.args.get("id", type=int)
    with transaction() as cur:
        cur.execute(
            """SELECT art.id AS artwork_id FROM auctions a JOIN artworks art ON art.id=a.artwork_id
               WHERE a.id=%s""",
            (auction,),
        )
        row = cur.fetchone()
        if not row:
            return {}
        return {
            "bookmarked": favorite_service.is_auction_favorite(cur, session["user_id"], auction),
            "artwork_favorited": favorite_service.is_artwork_favorite(
                cur, session["user_id"], row["artwork_id"]
            ),
        }
