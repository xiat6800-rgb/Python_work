from flask import (
    abort,
    flash,
    jsonify,
    redirect,
    render_template,
    request,
    session,
    url_for,
)

from app.common import app, transaction
from app.services import access_control, cancellation_service
from app.services.auction_service import (
    AuctionForbidden,
    AuctionNotFound,
    auction_snapshot,
    configure_auto_bid,
    load_auction_detail,
    place_bid,
)


@app.post("/auction/<int:auction>/auto")
def set_auto_bid(auction):
    """自動入札の上限設定を受け付けます。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    try:
        configure_auto_bid(
            auction,
            user,
            maximum=request.form.get("maximum", type=int),
        )
        flash("自動入札の設定を更新しました。", "success")
    except AuctionNotFound:
        abort(404)
    except ValueError as exc:
        flash(str(exc), "error")
    return redirect(url_for("show_auction_detail", id=auction))


@app.post("/auction/<int:auction>/auto/stop")
def stop_auto_bid(auction):
    """自動入札の停止を受け付けます。受理済みの入札は取り消しません。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    try:
        configure_auto_bid(auction, user, stop=True)
        flash("自動入札を停止しました。", "success")
    except AuctionNotFound:
        abort(404)
    return redirect(url_for("show_auction_detail", id=auction))


@app.get("/item_detail")
def show_auction_detail():
    """オークションIDで作品・価格・履歴・入札結果を表示します。"""
    auction = request.args.get("id", type=int)
    user = session.get("user_id")
    result, auto = load_auction_detail(auction, user)
    return render_template(
        "auction_detail.html", result=result, auto=auto
    ), 200 if result else 404


@app.post("/post_bid")
def submit_bid():
    """商品詳細内の入札フォームを受け付けます。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    auction = request.form.get("art_id", type=int)
    try:
        place_bid(
            auction,
            user,
            request.form.get("bid_amount", type=int),
            request.form.get("seen_price", type=int),
        )
        flash("入札しました。", "success")
    except AuctionNotFound:
        abort(404)
    except ValueError as exc:
        flash(str(exc), "error")
    return redirect(url_for("show_auction_detail", id=auction))


@app.post("/auction/<int:auction>/cancel")
def cancel_own_auction(auction):
    """出品者本人の取消要求を受け付けます。"""
    user = session.get("user_id")
    try:
        with transaction() as cur:
            cancellation_service.cancel_auction(cur, auction, user)
        flash("出品を取り消しました。", "success")
    except AuctionForbidden:
        abort(403)
    except ValueError as exc:
        flash(str(exc), "error")
    return redirect(url_for("show_auction_detail", id=auction))


@app.get("/auction/<int:auction>/state")
def auction_state(auction):
    """競売の現在状態を返します。非公開作品は作者・落札者・管理者だけが参照できます。"""
    with transaction() as cur:
        allowed = access_control.auction_state_allowed(
            cur, auction, session.get("user_id")
        )
    if not allowed:
        # 権限のない非公開状態は 404 で返します（存在を推測させないため）。
        abort(404)
    row = auction_snapshot(auction)
    if not row:
        abort(404)
    return jsonify(row)
