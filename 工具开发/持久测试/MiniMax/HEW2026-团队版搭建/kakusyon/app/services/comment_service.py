# 配信コメントの投稿・公開履歴・本人削除・配信者／管理者の非表示と本文消去期限を扱う。
# 投稿はログイン済み・配信中のみ。200文字以内、空白のみ不可、同一ユーザー3秒に1件。
# 削除・非表示本文は公開応答に含めない。本文消去は最初の操作から暦月1か月後で、再操作でも延長しない。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""配信コメントを扱うモジュール。

非表示・削除されたコメントは監査記録を残したまま公開対象外にし、
本文は期限到達後に定期処理で消去する。消去後も操作履歴は保持する。
"""

import calendar
from datetime import timezone
from zoneinfo import ZoneInfo

JST = ZoneInfo("Asia/Tokyo")
# 同じユーザーの連投制限。
POST_INTERVAL_SECONDS = 3
# 本文の最大文字数。
MAX_BODY_LENGTH = 200


def _as_jst(value):
    """DBから取り出した日時（日本時間）を aware な日本時間へ変換します。"""
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=JST)
    return value.astimezone(JST)


def _to_db(value):
    """日本時間としてDBへ保存する値へ変換します。"""
    return value.astimezone(JST).replace(tzinfo=None)


def calculate_body_purge_at(handled_at):
    """最初の削除・非表示から日本時間基準の暦月で1か月後を計算し、UTCで返します。

    翌月に同日がない場合は月末の同時刻を期限とします。
    """
    local = _as_jst(handled_at)
    year, month = local.year, local.month + 1
    if month > 12:
        year, month = year + 1, 1
    day = min(local.day, calendar.monthrange(year, month)[1])
    target = local.replace(year=year, month=month, day=day)
    return target.astimezone(timezone.utc)


def create_comment(cur, stream_id, user_id, body):
    """配信中であることを確認し、コメントを保存します。"""
    text = (body or "").strip()
    if not text:
        raise ValueError("コメントを入力してください。")
    if len(text) > MAX_BODY_LENGTH:
        raise ValueError(f"コメントは{MAX_BODY_LENGTH}文字以内で入力してください。")
    cur.execute("SELECT status FROM live_stream WHERE id=%s", (stream_id,))
    stream = cur.fetchone()
    if not stream:
        raise ValueError("配信が見つかりません。")
    if stream["status"] != "live":
        raise ValueError("配信中のみコメントを投稿できます。")
    cur.execute(
        "SELECT created_at FROM stream_comment WHERE user_id=%s ORDER BY id DESC LIMIT 1",
        (user_id,),
    )
    latest = cur.fetchone()
    if latest:
        cur.execute("SELECT NOW() AS now")
        now = cur.fetchone()["now"]
        elapsed = (_as_jst(now) - _as_jst(latest["created_at"])).total_seconds()
        if elapsed < POST_INTERVAL_SECONDS:
            raise ValueError("連続投稿はできません。しばらく待ってから投稿してください。")
    cur.execute(
        "INSERT INTO stream_comment(stream_id,user_id,body) VALUES(%s,%s,%s)",
        (stream_id, user_id, text),
    )
    return cur.lastrowid


def list_public_comments(cur, stream_id):
    """公開用のコメント履歴を取得します（削除・非表示本文は含みません）。"""
    cur.execute(
        """SELECT c.id,c.user_id,c.body,c.created_at,u.disp_name AS user_name
           FROM stream_comment c JOIN users u ON u.id=c.user_id
           WHERE c.stream_id=%s AND c.status='visible' ORDER BY c.id""",
        (stream_id,),
    )
    return cur.fetchall()


def _load_comment(cur, comment_id):
    cur.execute(
        """SELECT c.*,s.author_id AS stream_author_id FROM stream_comment c
           JOIN live_stream s ON s.id=c.stream_id WHERE c.id=%s FOR UPDATE""",
        (comment_id,),
    )
    row = cur.fetchone()
    if not row:
        raise ValueError("コメントが見つかりません。")
    return row


def _is_admin(cur, user_id):
    cur.execute("SELECT role FROM users WHERE id=%s", (user_id,))
    row = cur.fetchone()
    return bool(row and row["role"] == "admin")


def _handle_comment(cur, comment_id, actor_id, action, reason=None):
    """削除・非表示の共通処理。操作者・日時・種別・理由と消去期限を記録します。"""
    row = _load_comment(cur, comment_id)
    status = "deleted" if action == "delete" else "hidden"
    if row["status"] == "visible":
        cur.execute("SELECT NOW() AS now")
        now = cur.fetchone()["now"]
        purge_at = calculate_body_purge_at(now)
        cur.execute(
            """UPDATE stream_comment SET status=%s,handled_by=%s,handled_at=%s,
               handle_reason=%s,body_purge_at=%s WHERE id=%s""",
            (status, actor_id, _to_db(now), reason, _to_db(purge_at), comment_id),
        )
    cur.execute(
        "INSERT INTO stream_comment_audit(comment_id,action,actor_id,reason) VALUES(%s,%s,%s,%s)",
        (comment_id, action, actor_id, reason),
    )


def delete_comment(cur, comment_id, actor_id):
    """投稿者本人を確認し、本文を即時に公開対象外にします。"""
    row = _load_comment(cur, comment_id)
    if row["user_id"] != actor_id:
        raise ValueError("自分のコメントだけを削除できます。")
    _handle_comment(cur, comment_id, actor_id, "delete")
    return row["stream_id"]


def hide_comment(cur, comment_id, actor_id, reason=None):
    """配信者・管理者の権限を確認し、本文を即時に公開対象外にします。"""
    row = _load_comment(cur, comment_id)
    if not _is_admin(cur, actor_id) and row["stream_author_id"] != actor_id:
        raise ValueError("コメントを非表示にする権限がありません。")
    _handle_comment(cur, comment_id, actor_id, "hide", reason)
    return row["stream_id"]


def purge_expired_comment_bodies(cur):
    """期限到達済みの本文だけを消去し、監査記録は保持します。"""
    cur.execute("SELECT NOW() AS now")
    now = cur.fetchone()["now"]
    cur.execute(
        """SELECT id FROM stream_comment WHERE status IN ('hidden','deleted')
           AND body_purge_at IS NOT NULL AND body_purge_at<=%s AND body<>''""",
        (now,),
    )
    targets = [row["id"] for row in cur.fetchall()]
    for comment_id in targets:
        cur.execute("UPDATE stream_comment SET body='' WHERE id=%s", (comment_id,))
    return targets


def get_comment_audit(cur, comment_id=None):
    """管理者向けの操作記録を取得します。

    期限到達後の本文は、定期消去の実行前でも返しません。
    """
    cur.execute("SELECT NOW() AS now")
    now = cur.fetchone()["now"]
    conditions = ["1=1"]
    args = []
    if comment_id:
        conditions.append("c.id=%s")
        args.append(comment_id)
    cur.execute(
        f"""SELECT c.id AS comment_id,c.status,c.body,c.body_purge_at,c.created_at,
            c.handled_by,c.handled_at,c.handle_reason,u.disp_name AS author_name,
            s.id AS stream_id,s.author_id AS stream_author_id,
            a.id AS audit_id,a.action,a.reason AS audit_reason,a.actor_id,a.created_at AS audit_at
            FROM stream_comment c JOIN users u ON u.id=c.user_id
            JOIN live_stream s ON s.id=c.stream_id
            LEFT JOIN stream_comment_audit a ON a.comment_id=c.id
            WHERE {' AND '.join(conditions)} ORDER BY c.id,a.id""",
        tuple(args),
    )
    rows = cur.fetchall()
    audit = []
    for row in rows:
        body = row["body"]
        if row["status"] != "visible":
            purge_at = row["body_purge_at"]
            # 期限到達後は本文を返さない。
            if purge_at is None or purge_at <= now:
                body = ""
        audit.append(dict(row, body=body))
    return audit
