# 制作配信の開始・中断・復帰・終了と、配信の寿命を管理する。
# 1作品1配信とし、中断から10分以内・描画期限前・イベント終了前だけ復帰できる。
# 共有範囲・配信方式・接続／切断検知の方法と秒数は未決（仕様決定事項7章）。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""制作配信の状態遷移を扱うモジュール。

配信は `prepared` → `live` → `paused` → `live` → `ended` と遷移し、
終了した配信は再開できない。描画の正式保存でも配信は終了する。
"""

from datetime import timedelta

from app.common import event_open

# 中断から復帰できるまでの時間。
RESUME_LIMIT = timedelta(minutes=10)


def _load(cur, stream_id):
    """配信行を取得します。存在しなければ ValueError を送出します。"""
    cur.execute("SELECT * FROM live_stream WHERE id=%s FOR UPDATE", (stream_id,))
    row = cur.fetchone()
    if not row:
        raise ValueError("配信が見つかりません。")
    return row


def create_stream(cur, artwork_id, author_id, deadline_seconds=None):
    """1作品につき1配信だけを作成します。

    描画期限はサーバー時刻で計算し、描画開始の予鈴4秒を足した時刻を期限とする。
    """
    cur.execute("SELECT id FROM live_stream WHERE artwork_id=%s", (artwork_id,))
    if cur.fetchone():
        raise ValueError("この作品にはすでに配信があります。")
    cur.execute(
        """INSERT INTO live_stream(artwork_id,author_id,status,draw_deadline)
           VALUES(%s,%s,'prepared',DATE_ADD(NOW(), INTERVAL %s SECOND))""",
        (artwork_id, author_id, deadline_seconds or 0),
    )
    return cur.lastrowid


def start_stream(cur, stream_id, author_id):
    """配信を配信中へ遷移します。"""
    row = _load(cur, stream_id)
    if row["author_id"] != author_id:
        raise ValueError("この配信を操作する権限がありません。")
    if row["status"] == "ended":
        raise ValueError("終了した配信は再開できません。")
    if row["status"] == "live":
        return row
    cur.execute(
        "UPDATE live_stream SET status='live',started_at=COALESCE(started_at,NOW()) WHERE id=%s",
        (stream_id,),
    )
    return dict(row, status="live")


def pause_stream(cur, stream_id, author_id):
    """切断を受けて配信を一時中断し、中断開始時刻を記録します。"""
    row = _load(cur, stream_id)
    if row["author_id"] != author_id:
        raise ValueError("この配信を操作する権限がありません。")
    if row["status"] != "live":
        raise ValueError("配信中の配信だけを中断できます。")
    cur.execute(
        "UPDATE live_stream SET status='paused',paused_at=NOW() WHERE id=%s", (stream_id,)
    )
    return dict(row, status="paused")


def can_resume_stream(cur, stream_id):
    """中断から10分以内、描画期限前、イベント終了前かつ未終了なら復帰できます。"""
    cur.execute("SELECT * FROM live_stream WHERE id=%s", (stream_id,))
    row = cur.fetchone()
    if not row or row["status"] != "paused":
        return False
    if not event_open():
        return False
    cur.execute("SELECT NOW() AS now")
    now = cur.fetchone()["now"]
    if row["paused_at"] and now - row["paused_at"] > RESUME_LIMIT:
        return False
    if row["draw_deadline"] and row["draw_deadline"] <= now:
        return False
    return True


def resume_stream(cur, stream_id, author_id):
    """ロック後に期限を再確認し、同じ配信を配信中へ戻します。"""
    row = _load(cur, stream_id)
    if row["author_id"] != author_id:
        raise ValueError("この配信を操作する権限がありません。")
    if row["status"] == "ended":
        raise ValueError("終了した配信は再開できません。")
    if row["status"] == "live":
        return row
    if not can_resume_stream(cur, stream_id):
        raise ValueError("再開できる期限を過ぎています。")
    cur.execute(
        "UPDATE live_stream SET status='live',paused_at=NULL WHERE id=%s", (stream_id,)
    )
    return dict(row, status="live", paused_at=None)


def end_stream(cur, stream_id, author_id=None):
    """配信を終了します。以後の再開は拒否します。"""
    row = _load(cur, stream_id)
    if author_id is not None and row["author_id"] != author_id:
        raise ValueError("この配信を操作する権限がありません。")
    if row["status"] == "ended":
        return row
    cur.execute(
        "UPDATE live_stream SET status='ended',ended_at=NOW() WHERE id=%s", (stream_id,)
    )
    return dict(row, status="ended")


def close_stale_streams(cur):
    """中断10分超・描画期限・イベント終了に達した配信を終了します。"""
    cur.execute("SELECT id FROM live_stream WHERE status IN ('live','paused')")
    candidates = [row["id"] for row in cur.fetchall()]
    closed = []
    for stream_id in candidates:
        cur.execute("SELECT * FROM live_stream WHERE id=%s", (stream_id,))
        row = cur.fetchone()
        if not row:
            continue
        cur.execute("SELECT NOW() AS now")
        now = cur.fetchone()["now"]
        expired = bool(
            (row["draw_deadline"] and row["draw_deadline"] <= now)
            or (row["paused_at"] and now - row["paused_at"] > RESUME_LIMIT)
            or not event_open()
        )
        if expired:
            end_stream(cur, stream_id)
            closed.append(stream_id)
    return closed


def load_stream(cur, stream_id):
    """配信と作品・作者の情報を取得します。"""
    cur.execute(
        """SELECT s.*,art.title,art.image_path,art.status AS artwork_status,u.disp_name AS author_name
           FROM live_stream s JOIN artworks art ON art.id=s.artwork_id
           JOIN users u ON u.id=s.author_id WHERE s.id=%s""",
        (stream_id,),
    )
    return cur.fetchone()
