# 配信コメントの投稿・公開履歴・本人削除・配信者／管理者の非表示を扱う。
# 投稿はログイン済み・配信中のみ。200文字以内、空白のみ不可、同一ユーザー3秒に1件。
# 削除・非表示本文は公開応答に含めない。コメント編集は提供しない。
# 詳細な権限・監査・本文保存期限はコメントサービスへ委ねる。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""配信コメントの入口。

コメントの状態遷移と監査は `services/comment_service.py` が持ち、
この層はリクエストの受付と表示だけを担当する。
"""

from flask import flash, redirect, request, session, url_for

from app.common import app, transaction
from app.services import comment_service


@app.post("/stream/<int:stream>/comments")
def post_comment(stream):
    """ログインユーザーのコメント投稿を受け付けます。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    with transaction() as cur:
        try:
            comment_service.create_comment(
                cur, stream, user, request.form.get("body")
            )
            flash("コメントを投稿しました。", "success")
        except ValueError as exc:
            flash(str(exc), "error")
    return redirect(url_for("show_stream", stream=stream))


@app.post("/comment/<int:comment>/delete")
def delete_own_comment(comment):
    """本人による削除要求を受け付けます。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    with transaction() as cur:
        try:
            stream = comment_service.delete_comment(cur, comment, user)
            flash("コメントを削除しました。", "success")
        except ValueError as exc:
            flash(str(exc), "error")
            stream = None
    if stream:
        return redirect(url_for("show_stream", stream=stream))
    return redirect(url_for("index"))


@app.post("/comment/<int:comment>/hide")
def hide_comment(comment):
    """配信者・管理者による非表示要求を受け付けます。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    reason = (request.form.get("reason") or "").strip() or None
    with transaction() as cur:
        try:
            stream = comment_service.hide_comment(cur, comment, user, reason)
            flash("コメントを非表示にしました。", "success")
        except ValueError as exc:
            flash(str(exc), "error")
            stream = None
    if stream:
        return redirect(url_for("show_stream", stream=stream))
    return redirect(url_for("index"))
