# 通知一覧と既読状態の受付。
# 通知はアプリ内だけで提供し、メールは使用しない。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""アプリ内通知の入口。

通知の取得は `services/notification_service.py` が持つ。
"""

from flask import redirect, render_template, request, session, url_for

from app.common import app, transaction
from app.services import notification_service


@app.get("/notifications")
def show_notifications():
    """本人の通知一覧と関連商品へのリンクを表示します。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    with transaction() as cur:
        notices = notification_service.list_user_notifications(cur, user)
    return render_template(
        "personal.html",
        view="notifications",
        notices=notices,
        log_in=True,
        username=session.get("username"),
        disp_name=session.get("disp_name"),
    )


@app.post("/notifications/read")
def mark_notification_read():
    """所有者を確認して通知を既読にします。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    with transaction() as cur:
        cur.execute(
            "UPDATE notifications SET is_read=1 WHERE user_id=%s AND id<=%s",
            (user, request.form.get("through", 0, type=int)),
        )
    return redirect(url_for("show_notifications"))
