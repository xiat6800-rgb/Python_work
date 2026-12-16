from flask import redirect, render_template, request, session, url_for
from app.auth.routes import show_account
from app.common import app, transaction
from app.favorites.routes import list_artwork_favorites, list_auction_favorites


@app.get("/")
def index():
    user = session.get("user_id")
    view = request.args.get("view")
    personal = view in (
        "drafts",
        "favorites",
        "wallet",
        "won",
        "notifications",
        "profile",
        "bids",
    )
    if personal and not user:
        return redirect(url_for("login_page"))
    if view == "notifications":
        # 通知一覧は notifications パッケージが担当する。
        return redirect(url_for("show_notifications"))
    if view == "profile":
        # アカウント画面は auth パッケージの表示関数が担当する。
        return show_account()
    args = [user]
    conditions = ["a.status='active'", "a.end_time>NOW()", "art.hidden_at IS NULL"]
    if view == "favorites":
        conditions = [
            "EXISTS (SELECT 1 FROM bookmarks WHERE user_id=%s AND auction_id=a.id)",
            "art.hidden_at IS NULL",
        ]
        args.append(user)
    if view == "won":
        conditions = ["a.status='ended'", "a.winner_id=%s"]
        args.append(user)
    for field, predicate in [
        ("category", "art.category=%s"),
        ("search", "(art.title LIKE %s OR u.disp_name LIKE %s)"),
    ]:
        value = request.args.get(field)
        if value:
            conditions.append(predicate)
            args.extend([value] if field == "category" else ["%" + value + "%"] * 2)
    selected_tags = set(request.args.getlist("tag", type=int))
    for tag in selected_tags:
        conditions.append(
            "EXISTS(SELECT 1 FROM artwork_tags WHERE artwork_id=art.id AND tag_id=%s)"
        )
        args.append(tag)
    with transaction() as cur:
        cur.execute(
            """SELECT a.id,art.title,u.disp_name AS artist_name,a.current_price,art.image_path,
            CASE art.draw_time WHEN 'short' THEN '30' WHEN 'mid' THEN '60' WHEN 'long' THEN '3600'
            ELSE REPLACE(art.draw_time,'s','') END AS draw_time, TIMEDIFF(a.end_time,NOW()) AS remaining_time,
            EXISTS(SELECT 1 FROM bookmarks WHERE user_id=%s AND auction_id=a.id) AS favorite
            FROM auctions a JOIN artworks art ON art.id=a.artwork_id JOIN users u ON u.id=art.artist_id WHERE """
            + " AND ".join(conditions)
            + " ORDER BY a.end_time,a.id",
            tuple(args),
        )
        rows = cur.fetchall()
        data = {}
        if not view:
            cur.execute("SELECT id,name FROM tags ORDER BY name")
            data.update(tags=cur.fetchall(), selected_tags=selected_tags)
        if user and view in (
            "mypage",
            "bids",
            "wallet",
            "drafts",
            "favorites",
            "won",
            "notifications",
            "profile",
        ):
            cur.execute(
                """SELECT u.point_balance,(SELECT COUNT(*) FROM bookmarks WHERE user_id=u.id) AS favorites,
                (SELECT COUNT(*) FROM artwork_bookmarks WHERE user_id=u.id) AS artwork_favorites,
                (SELECT COUNT(*) FROM auctions WHERE status='ended' AND winner_id=u.id) AS won
                FROM users u WHERE id=%s""",
                (user,),
            )
            data["account"] = cur.fetchone()
            cur.execute(
                """SELECT DISTINCT a.id AS auction_id,art.image_path,art.title,a.status,a.winner_id,
                TIMEDIFF(a.end_time,NOW()) AS remaining_time FROM bids b JOIN auctions a ON a.id=b.auction_id
                JOIN artworks art ON art.id=a.artwork_id
                WHERE b.bidder_id=%s AND (art.hidden_at IS NULL OR art.artist_id=%s OR a.winner_id=%s
                OR EXISTS(SELECT 1 FROM users u WHERE u.id=%s AND u.role='admin'))
                ORDER BY a.id DESC""",
                (user, user, user, user),
            )
            data["user_bids"] = cur.fetchall()
            cur.execute(
                """SELECT DISTINCT a.id,a.status,a.winner_id FROM auctions a
                   JOIN bids b ON b.auction_id=a.id WHERE b.bidder_id=%s""",
                (user,),
            )
            data["bid_outcomes"] = {row["id"]: row for row in cur.fetchall()}
            if view in ("favorites", "won"):
                if view == "favorites":
                    # おniakettarena-auction は favorites パッケージの一覧取得を使います。
                    data["gallery"] = list_auction_favorites(cur, user)
                else:
                    cur.execute(
                        """SELECT a.id,art.title,art.image_path,u.disp_name AS artist_name,a.current_price
                           FROM auctions a JOIN artworks art ON art.id=a.artwork_id
                           JOIN users u ON u.id=art.artist_id
                           WHERE a.status='ended' AND a.winner_id=%s
                           ORDER BY a.end_time DESC,a.id DESC""",
                        (user,),
                    )
                    data["gallery"] = cur.fetchall()
            if view == "favorites":
                # 作品のお気に入りとオークションのお気に入りは分けて表示する。
                data["artwork_gallery"] = list_artwork_favorites(cur, user)
            if view == "notifications":
                cur.execute(
                    "SELECT * FROM notifications WHERE user_id=%s ORDER BY id DESC",
                    (user,),
                )
                data["notices"] = cur.fetchall()
            if view == "wallet":
                cur.execute(
                    "SELECT * FROM wallet_transactions WHERE user_id=%s ORDER BY id DESC",
                    (user,),
                )
                data["ledger"] = cur.fetchall()
            if view == "drafts":
                cur.execute(
                    """SELECT d.drawing_id,a.title,a.image_path FROM drawing_files d JOIN artworks a ON a.id=d.artwork_id
                    WHERE a.artist_id=%s AND a.status='draft' ORDER BY a.id DESC""",
                    (user,),
                )
                data["drafts"] = cur.fetchall()
    return render_template(
        "personal.html" if personal and view != "bids" else "index.html",
        search_result=rows,
        log_in=bool(user),
        username=session.get("username"),
        disp_name=session.get("disp_name"),
        view=view,
        **data,
    )


@app.template_global()
def visible_cards(rows):
    """Attach the category, favourite flag and tag set the catalogue needs."""
    if not rows:
        return []
    user = session.get("user_id")
    category = request.args.get("category")
    tags = set(request.args.getlist("tag", type=int))
    ids = tuple(row["id"] for row in rows)
    marks = ",".join(["%s"] * len(ids))
    with transaction() as cur:
        cur.execute(
            f"""SELECT a.id, art.category, t.tag_id,
                EXISTS(SELECT 1 FROM bookmarks b WHERE b.auction_id=a.id AND b.user_id=%s) AS favorite
                FROM auctions a JOIN artworks art ON art.id=a.artwork_id
                LEFT JOIN artwork_tags t ON t.artwork_id=art.id
                WHERE a.status='active' AND a.id IN ({marks})""",
            (user, *ids),
        )
        metadata = {}
        for item in cur.fetchall():
            info = metadata.setdefault(item["id"], (item["category"], item["favorite"], set()))
            info[2].add(item["tag_id"])
    cards = []
    for row in rows:
        info = metadata.get(row["id"])
        if info and (not category or info[0] == category) and tags.issubset(info[2]):
            value = str(row["draw_time"])
            seconds = {"short": "30", "mid": "60", "long": "3600"}.get(
                value, value.removesuffix("s")
            )
            cards.append(dict(row, favorite=info[1], draw_time=seconds))
    return cards


@app.context_processor
def artwork_display_options():
    """Expose the tag list on the publish screen and the auction facts on detail."""
    if request.endpoint in ("show_draft", "show_listing_form"):
        with transaction() as cur:
            cur.execute("SELECT id,name FROM tags ORDER BY name")
            return {"tags": cur.fetchall()}
    if request.endpoint == "show_auction_detail":
        with transaction() as cur:
            cur.execute(
                """SELECT a.id AS auction_id, a.status AS auction_status, a.winner_id,
                   art.artist_id, ab.max_amount, ab.is_active AS auto_bid_active
                FROM auctions a JOIN artworks art ON art.id=a.artwork_id
                LEFT JOIN auto_bid_settings ab ON ab.auction_id=a.id
                    AND ab.user_id=%s
                WHERE a.id=%s""",
                (session.get("user_id"), request.args.get("id", type=int)),
            )
            return {"auction_info": cur.fetchone() or {}}
    return {}


