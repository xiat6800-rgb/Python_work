# 制作配信の準備・公開閲覧・開始・中断・復帰・終了を受け付ける。
# 1作品1配信とし、ゲスト閲覧に下書き管理情報を含めない。
# 描画期限・完成・イベント終了で配信も終了し、終了後は再開しない。
# 共有範囲・配信方式・接続／切断検知の方法と秒数は未決。技術選定時に再検討する。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""制作配信の入口。

配信の寿命と状態遷移は `services/stream_service.py` が持ち、
この層はリクエストの受付と表示だけを担当する。
"""

import secrets
import time

from flask import (
    abort,
    flash,
    redirect,
    render_template,
    request,
    session,
    url_for,
)

from app.common import app, event_open, transaction
from app.services import comment_service, stream_service

TIMES = {10, 30, 60, 300}
THEMES = {"free", "vehicle", "animal", "insect", "plant", "food", "chara", "domae"}
# 描画開始までの予鈴。
COUNTDOWN_SECONDS = 4


@app.get("/stream/prepare")
def prepare_stream():
    """作者の画像未登録作品と専用配信を準備します。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    if not event_open():
        flash("イベント期間外のため配信を開始できません。", "error")
        return redirect(url_for("show_drawing_setup"))
    mode = request.args.get("mode")
    seconds = {"short": 30, "mid": 60}.get(
        request.args.get("time"), request.args.get("time", type=int)
    )
    theme = request.args.get("theme")
    if mode == "normal":
        mode = "simple"
    if mode not in ("simple", "pro") or seconds not in TIMES or theme not in THEMES:
        return render_template("canvas_mode_error.html"), 400
    start_ms = int(time.time() * 1000) + COUNTDOWN_SECONDS * 1000
    with transaction() as cur:
        cur.execute(
            """INSERT INTO artworks(artist_id,title,category,image_path,draw_time,status)
               VALUES(%s,'わたしの作品',%s,'',%s,'draft')""",
            (user, theme, str(seconds) + "s"),
        )
        artwork_id = cur.lastrowid
        stream_id = stream_service.create_stream(
            cur, artwork_id, user, deadline_seconds=seconds + COUNTDOWN_SECONDS
        )
    session["drawing"] = dict(
        id=secrets.token_hex(16),
        mode=mode,
        theme=theme,
        seconds=seconds,
        start=start_ms,
        artwork_id=artwork_id,
        stream_id=stream_id,
    )
    return redirect(
        url_for("show_canvas",
            drawing=session["drawing"]["id"],
            mode=mode,
            theme=theme,
            time=seconds,
        )
    )


@app.get("/stream/<int:stream>")
def show_stream(stream):
    """ゲストを含む閲覧者へ配信と公開コメントを表示します。"""
    user = session.get("user_id")
    with transaction() as cur:
        row = stream_service.load_stream(cur, stream)
        if not row:
            abort(404)
        can_resume = stream_service.can_resume_stream(cur, stream)
        comments = comment_service.list_public_comments(cur, stream)
        is_admin = False
        if user:
            cur.execute("SELECT role FROM users WHERE id=%s", (user,))
            role = cur.fetchone()
            is_admin = bool(role and role["role"] == "admin")
    is_author = bool(user) and user == row["author_id"]
    return render_template(
        "stream.html",
        stream=row,
        can_resume=can_resume,
        is_author=is_author,
        is_admin=is_admin,
        comments=comments,
    )


@app.post("/stream/<int:stream>/start")
def start_stream(stream):
    """作者の配信開始要求を受け付けます。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    with transaction() as cur:
        try:
            stream_service.start_stream(cur, stream, user)
            flash("配信を開始しました。", "success")
        except ValueError as exc:
            flash(str(exc), "error")
    return redirect(url_for("show_stream", stream=stream))


@app.post("/stream/<int:stream>/pause")
def pause_stream(stream):
    """切断を受けて配信を一時中断します。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    with transaction() as cur:
        try:
            stream_service.pause_stream(cur, stream, user)
            flash("配信を一時中断しました。", "success")
        except ValueError as exc:
            flash(str(exc), "error")
    return redirect(url_for("show_stream", stream=stream))


@app.post("/stream/<int:stream>/resume")
def resume_stream(stream):
    """作者の再接続要求を受け付けます。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    with transaction() as cur:
        try:
            stream_service.resume_stream(cur, stream, user)
            flash("配信を再開しました。", "success")
        except ValueError as exc:
            flash(str(exc), "error")
    return redirect(url_for("show_stream", stream=stream))


@app.post("/stream/<int:stream>/end")
def end_stream(stream):
    """作者の明示終了要求を受け付けます。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    with transaction() as cur:
        try:
            stream_service.end_stream(cur, stream, user)
            flash("配信を終了しました。", "success")
        except ValueError as exc:
            flash(str(exc), "error")
    return redirect(url_for("show_stream", stream=stream))
