import json
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from flask import (
    abort,
    flash,
    jsonify,
    redirect,
    render_template,
    request,
    send_from_directory,
    session,
    url_for,
)

from app.common import app, event_open, event_time, transaction
from app.services import artwork_service, stream_service, tag_service
from app.services.auction_service import (
    AuctionForbidden,
    AuctionNotFound,
    create_auction,
    create_relisted_auction,
)
from app.services.image_service import PRIVATE, PUBLIC, save_png
from app.services.layer_service import save_layer_archive
from app.services.point_service import grant_bonus_points

TIMES = {10, 30, 60, 300}
THEMES = {"free", "vehicle", "animal", "insect", "plant", "food", "chara", "domae"}


@app.get("/draw/setup")
def show_drawing_setup():
    return render_template("draw_setup.html")


@app.get("/draw/start")
def start_drawing():
    if not event_open():
        return render_template(
            "canvas_mode_error.html",
            message="イベント期間外のため、新しい描画は開始できません。",
        ), 409
    mode = request.args.get("mode")
    seconds = {"short": 30, "mid": 60}.get(
        request.args.get("time"), request.args.get("time", type=int)
    )
    theme = request.args.get("theme")
    if mode == "normal":
        mode = "simple"
    if mode not in ("simple", "pro") or seconds not in TIMES or theme not in THEMES:
        return render_template("canvas_mode_error.html"), 400
    session["drawing"] = artwork_service.start_drawing_session(mode, theme, seconds)
    # 画板 页は mode / theme / time を URL から読むため、開始時に引き継ぐ。
    return redirect(
        url_for(
            "show_canvas",
            drawing=session["drawing"]["id"],
            mode=mode,
            theme=theme,
            time=session["drawing"]["seconds"],
        )
    )


@app.get("/draw/canvas")
def show_canvas():
    draw = session.get("drawing")
    # 描画IDと時間指定が両方ある場合は開始済みの描画画面です。
    if "time" in request.args and not request.args.get("drawing"):
        return redirect(url_for("start_drawing", **request.args.to_dict()))
    if not draw or draw["id"] != request.args.get("drawing"):
        return redirect(url_for("show_drawing_setup"))
    if draw.get("saved"):
        return redirect(url_for("show_draft", drawing=draw["id"]))
    # error: return render_template("canvas_pro.html")  # masterの参照先が存在しない。
    # The original canvas supports both modes through its drawing engine.
    return render_template("canvas.html", draw=draw)


@app.post("/draw/freeze")
def freeze_drawing():
    draw = session.get("drawing", {})
    if not draw or request.form.get("drawing") != draw["id"]:
        abort(409)
    if "finished" not in draw:
        session["drawing"] = {
            **draw,
            "finished": artwork_service.finish_drawing_session(draw),
        }
    return jsonify(ok=True)


@app.post("/draw/save")
def save_draft():
    draw = session.get("drawing", {})
    user = session.get("user_id")
    if not user or request.form.get("drawing") != draw.get("id") or not draw:
        return jsonify(error="ログインと描画状態を確認してください。"), 403
    key = uuid4().hex
    try:
        with transaction() as cur:
            cur.execute(
                "SELECT id FROM users WHERE id=%s AND is_active FOR UPDATE", (user,)
            )
            if not cur.fetchone():
                abort(403)
            cur.execute(
                "SELECT artwork_id FROM drawing_files WHERE drawing_id=%s",
                (draw["id"],),
            )
            if not cur.fetchone():
                if artwork_service.save_deadline_reached(draw) or not event_open():
                    return jsonify(
                        error="正式保存の受付時間を過ぎました。端末に画像を保存できます。"
                    ), 409
                metadata = json.loads(request.form.get("metadata", "null"))
                save_png(key, request.files.get("image"))
                save_layer_archive(key, request.files, metadata)
                artwork_id = draw.get("artwork_id")
                if not artwork_id:
                    artwork_id = artwork_service.create_draft(
                        cur, user, "わたしの作品", draw["theme"], str(draw["seconds"]) + "s"
                    )
                # 配信用に用意した下書き作品にも、同じ保存処理で画像を反映する。
                artwork_service.save_draft_assets(
                    cur, artwork_id, user, key + ".png", draw["id"]
                )
                cur.execute(
                    """SELECT 1 FROM wallet_transactions WHERE user_id=%s AND transaction_type='bonus'
                    AND amount=100 AND created_at >= CURRENT_DATE LIMIT 1""",
                    (user,),
                )
                if not cur.fetchone():
                    grant_bonus_points(cur, user, 100)
                # 正式保存で配信は終了し、以後の再開を拒否する。
                if draw.get("stream_id"):
                    stream_service.end_stream(cur, draw["stream_id"])
    except Exception as exc:
        for folder, ext in [(PRIVATE, ".png"), (PRIVATE, ".zip"), (PUBLIC, ".png")]:
            (folder / (key + ext)).unlink(missing_ok=True)
        if isinstance(exc, ValueError):
            return jsonify(error=str(exc)), 400
        raise
    session["drawing"] = {**draw, "saved": True}
    return jsonify(ok=True)


def _load_draft(drawing_id):
    """作者本人の下書きと選択可能なタグを取得します。"""
    draft = None
    tags = []
    if drawing_id and session.get("user_id"):
        with transaction() as cur:
            cur.execute(
                """SELECT d.drawing_id,a.* FROM drawing_files d JOIN artworks a ON a.id=d.artwork_id
                WHERE drawing_id=%s AND artist_id=%s AND status='draft'""",
                (drawing_id, session["user_id"]),
            )
            draft = cur.fetchone()
            tags = tag_service.list_tags(cur)
    return draft, tags


@app.get("/draw/complete")
def show_draft():
    """作者本人に下書きの管理画面を表示します。"""
    key = request.args.get("drawing") or session.get("drawing", {}).get("id")
    draft, tags = _load_draft(key)
    return render_template("complete.html", draft=draft, tags=tags)


@app.get("/draw/listing")
def show_listing_form():
    """作者に下書きの出品設定画面を表示します。"""
    key = request.args.get("drawing") or session.get("drawing", {}).get("id")
    draft, tags = _load_draft(key)
    return render_template("complete.html", draft=draft, tags=tags, listing=True)


@app.post("/post_art")
def publish_auction():
    """作者に下書きの出品設定画面を表示し、出品情報を受け付けます。"""
    user = session.get("user_id")
    if not user:
        abort(403)
    minutes = request.form.get("minutes", type=int)
    price = request.form.get("price", type=int)
    title = request.form.get("title", "").strip()
    description = request.form.get("description", "").strip()
    if (
        minutes not in (5, 10, 15, 20)
        or price is None
        or not 0 <= price <= 2147483647
        or not 1 <= len(title) <= 40
        or len(description) > 100
    ):
        return jsonify(error="作品名・説明・価格・開催時間を確認してください。"), 400
    with transaction() as cur:
        cur.execute(
            "SELECT id FROM users WHERE id=%s AND is_active FOR UPDATE", (user,)
        )
        if not cur.fetchone():
            abort(403)
        cur.execute(
            """SELECT a.id,a.status FROM drawing_files d JOIN artworks a ON a.id=d.artwork_id
            WHERE drawing_id=%s AND artist_id=%s FOR UPDATE""",
            (request.form.get("drawing_id"), user),
        )
        art = cur.fetchone()
        if not art:
            abort(404)
        if art["status"] == "draft":
            if not event_open(minutes):
                return jsonify(error="開催時間がイベント期間外です。"), 409
            artwork_service.update_draft_metadata(cur, art["id"], user, title, description)
            try:
                auction = create_auction(
                    cur,
                    request.form.get("drawing_id"),
                    user,
                    price,
                    minutes,
                    request.form.getlist("tags", type=int),
                )
            except AuctionNotFound:
                abort(404)
            except ValueError as exc:
                return jsonify(error=str(exc)), 409
            cur.execute(
                "SELECT 1 FROM wallet_transactions WHERE user_id=%s AND transaction_type='bonus' AND amount=300 LIMIT 1",
                (user,),
            )
            if not cur.fetchone():
                grant_bonus_points(cur, user, 300)
        else:
            cur.execute(
                "SELECT id FROM auctions WHERE artwork_id=%s ORDER BY id DESC LIMIT 1",
                (art["id"],),
            )
            auction = cur.fetchone()["id"]
    return jsonify(ok=True, redirect=url_for("show_auction_detail", id=auction))


@app.post("/auction/<int:auction>/relist")
def relist_artwork(auction):
    """作者の再出品要求を受け付けます。"""
    user = session.get("user_id")
    if not user:
        abort(403)
    try:
        latest, error = create_relisted_auction(
            auction,
            user,
            request.form.get("price", type=int),
            request.form.get("minutes", type=int),
        )
    except AuctionForbidden:
        abort(403)
    if error:
        flash(error, "error")
    return redirect(url_for("show_auction_detail", id=latest))


@app.get("/artworks/<int:art_id>/download/<kind>")
def download_artwork_asset(art_id, kind):
    """作者・落札確定済みの落札者だけへ原寸PNGまたはZIPを返します。"""
    stop = event_time("APP_STOP")
    if stop and datetime.now(timezone.utc) >= stop:
        abort(410)
    if kind not in ("png", "zip") or not session.get("user_id"):
        abort(403)
    with transaction() as cur:
        cur.execute(
            """SELECT a.image_path FROM artworks a JOIN drawing_files d ON d.artwork_id=a.id
            WHERE a.id=%s AND (artist_id=%s OR EXISTS
            (SELECT 1 FROM auctions WHERE artwork_id=a.id AND status='ended' AND winner_id=%s))""",
            (art_id, session["user_id"], session["user_id"]),
        )
        row = cur.fetchone()
    if not row:
        abort(403)
    return send_from_directory(
        PRIVATE, Path(row["image_path"]).stem + "." + kind, as_attachment=True
    )
