# 管理者だけが操作できる出品取消・作品非公開／公開復帰・コメント監査を提供する。
# 理由付き取消と未返還分の返還は取消サービスへ依頼する。非公開中は再出品不可。
# 公開復帰でも取消済み競売を再開せず、落札後の非公開化で取引結果を変えない。
# 非公開作品は作者・落札者・管理者だけ閲覧可能。保存期限後のコメント本文は管理者にも返さない。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""管理者操作の入口。

取消・返還・非公開化の状態処理は `services/cancellation_service.py`、
コメント監査は `services/comment_service.py` が持つ。
"""

from flask import abort, flash, redirect, render_template, request, session, url_for

from app.common import app, transaction
from app.services import access_control, cancellation_service, comment_service


def _admin_id():
    """管理者権限を持つユーザーIDを返します。管理者でなければ None です。"""
    with transaction() as cur:
        return access_control.is_admin(cur, session.get("user_id"))


@app.get("/admin")
def show_admin_dashboard():
    """管理者に作品と出品の操作画面を表示します。"""
    admin = _admin_id()
    if not admin:
        abort(403)
    with transaction() as cur:
        cur.execute(
            """SELECT a.id,a.artist_id,a.title,a.status,a.hidden_at,a.hidden_reason
               FROM artworks a ORDER BY a.id DESC LIMIT 100"""
        )
        artworks = cur.fetchall()
        cur.execute(
            """SELECT q.id,q.artwork_id,q.status,q.current_price,art.title,art.artist_id
               FROM auctions q JOIN artworks art ON art.id=q.artwork_id
               WHERE q.status='active' ORDER BY q.id DESC"""
        )
        active = cur.fetchall()
    return render_template("admin.html", artworks=artworks, active=active)


@app.post("/admin/auction/<int:auction>/cancel")
def cancel_auction_as_admin(auction):
    """管理者の理由付き取消要求を受け付けます。"""
    admin = _admin_id()
    if not admin:
        abort(403)
    reason = request.form.get("reason")
    with transaction() as cur:
        try:
            cancellation_service.cancel_auction(
                cur, auction, admin, reason=reason, is_admin=True
            )
            flash("出品を取り消しました。", "success")
        except ValueError as exc:
            flash(str(exc), "error")
    return redirect(url_for("show_admin_dashboard"))


@app.post("/admin/artwork/<int:artwork>/hide")
def hide_artwork(artwork):
    """理由付きで作品を非公開化します。開催中なら取消と未返還分の返還も行います。"""
    admin = _admin_id()
    if not admin:
        abort(403)
    reason = request.form.get("reason")
    with transaction() as cur:
        try:
            cancellation_service.hide_artwork(cur, artwork, admin, reason)
            flash("作品を非公開にしました。", "success")
        except ValueError as exc:
            flash(str(exc), "error")
    return redirect(url_for("show_admin_dashboard"))


@app.post("/admin/artwork/<int:artwork>/restore")
def restore_artwork_visibility(artwork):
    """理由付きで公開へ戻します。取消済み競売は再開しません。"""
    admin = _admin_id()
    if not admin:
        abort(403)
    reason = request.form.get("reason")
    with transaction() as cur:
        try:
            cancellation_service.restore_artwork_visibility(cur, artwork, admin, reason)
            flash("作品を公開に戻しました。", "success")
        except ValueError as exc:
            flash(str(exc), "error")
    return redirect(url_for("show_admin_dashboard"))


@app.get("/admin/comments")
def show_comment_audit():
    """管理者にコメントの監査画面を表示します。"""
    admin = _admin_id()
    if not admin:
        abort(403)
    with transaction() as cur:
        audit = comment_service.get_comment_audit(cur)
    return render_template("admin_comments.html", audit=audit)
