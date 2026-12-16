# 下書き作品の作成と正式保存、出品情報の更新、描画セッションの開始と終了をまとめる。
# 正式保存では PNG とレイヤーZIPの両方が揃ってから作品へ反映し、再送でも重複作品を作らない。
# 描画開始後の変更は拒否し、完成・期限で描画を固定して60秒の保存猶予を管理する。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""作品と描画セッションの業務処理。

描画セッションはブラウザのセッションに保存するため、ここでは
開始・終了の時刻と作品・配信の紐付けだけを組み立てる。
"""

import secrets
import time

# 描画開始までの予鈴。
COUNTDOWN_SECONDS = 4
# 正式保存の受付猶予。
SAVE_GRACE_MS = 60000


def start_drawing_session(mode, theme, seconds, artwork_id=None, stream_id=None):
    """作者・開催時間を確認し、描画開始時刻と変更不可の期限を持つセッションを返します。"""
    return dict(
        id=secrets.token_hex(16),
        mode=mode,
        theme=theme,
        seconds=seconds,
        start=int(time.time() * 1000) + COUNTDOWN_SECONDS * 1000,
        artwork_id=artwork_id,
        stream_id=stream_id,
    )


def finish_drawing_session(draw):
    """完成・期限で描画を固定し、固定時刻をミリ秒で返します。"""
    end = draw["start"] + draw["seconds"] * 1000
    return min(int(time.time() * 1000), end)


def save_deadline_reached(draw):
    """正式保存の受付猶予を過ぎたかを判定します。"""
    deadline = draw.get("finished", draw["start"] + draw["seconds"] * 1000)
    return time.time() * 1000 > deadline + SAVE_GRACE_MS


def create_draft(cur, artist_id, title, category, draw_time):
    """作者の下書き作品を作成します。配信準備では画像なしで作成します。"""
    cur.execute(
        """INSERT INTO artworks(artist_id,title,category,image_path,draw_time,status)
           VALUES(%s,%s,%s,'',%s,'draft')""",
        (artist_id, title, category, draw_time),
    )
    return cur.lastrowid


def save_draft_assets(cur, artwork_id, artist_id, image_path, drawing_id):
    """検証済みのPNGとZIPを作品へ反映し、描画IDを結び付けます。

    作品の有無は更新件数で判定せず SELECT で確認します。
    MySQL の影響行数は「値が実際に変わった行」だけなので、
    同じ値を書き戻すと 0 になり健全な作品でも失敗扱いになります。
    """
    cur.execute(
        """SELECT id FROM artworks
           WHERE id=%s AND artist_id=%s AND status='draft' FOR UPDATE""",
        (artwork_id, artist_id),
    )
    if not cur.fetchone():
        raise ValueError("保存先の作品が見つかりません。")
    cur.execute(
        """UPDATE artworks SET image_path=%s
           WHERE id=%s AND artist_id=%s AND status='draft'""",
        (image_path, artwork_id, artist_id),
    )
    cur.execute(
        "INSERT INTO drawing_files VALUES (%s,%s)",
        (drawing_id, artwork_id),
    )
    return artwork_id


def list_user_drafts(cur, user_id):
    """本人の下書き一覧を取得します。"""
    cur.execute(
        """SELECT d.drawing_id,a.id,a.title,a.image_path,a.created_at FROM drawing_files d
           JOIN artworks a ON a.id=d.artwork_id
           WHERE a.artist_id=%s AND a.status='draft' ORDER BY a.id DESC""",
        (user_id,),
    )
    return cur.fetchall()


def update_draft_metadata(cur, artwork_id, artist_id, title, description):
    """作者本人がタイトル・説明などの出品情報を更新します。

    対象の判定は SELECT で行い、更新件数を根拠にしません。
    """
    cur.execute(
        """SELECT id FROM artworks
           WHERE id=%s AND artist_id=%s AND status='draft' FOR UPDATE""",
        (artwork_id, artist_id),
    )
    if not cur.fetchone():
        raise ValueError("出品情報を更新できる作品が見つかりません。")
    cur.execute(
        """UPDATE artworks SET title=%s,description=%s
           WHERE id=%s AND artist_id=%s AND status='draft'""",
        (title, description, artwork_id, artist_id),
    )
