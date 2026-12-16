# タグの参照と作品への関連付けをまとめる。
# 複数タグの指定はAND条件とし、既存タグだけを関連付ける。
# 下書き・非公開作品は検索対象外にする。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""タグを扱うモジュール。"""


def list_tags(cur):
    """選択可能な既存タグを取得します。"""
    cur.execute("SELECT id,name FROM tags ORDER BY name")
    return cur.fetchall()


def find_artworks_by_tags(cur, tag_ids):
    """指定したすべてのタグを持つ公開作品を取得します（AND条件）。"""
    ids = sorted({int(value) for value in (tag_ids or []) if str(value).isdigit()})
    if not ids:
        return []
    marks = ",".join(["%s"] * len(ids))
    cur.execute(
        f"""SELECT a.id,art.title,art.image_path,u.disp_name AS artist_name,a.current_price,
            CASE art.draw_time WHEN 'short' THEN '30' WHEN 'mid' THEN '60' WHEN 'long' THEN '3600'
            ELSE REPLACE(art.draw_time,'s','') END AS draw_time,
            TIMEDIFF(a.end_time,NOW()) AS remaining_time
            FROM auctions a JOIN artworks art ON art.id=a.artwork_id
            JOIN users u ON u.id=art.artist_id
            WHERE a.status='active' AND a.end_time>NOW() AND art.hidden_at IS NULL
            AND (SELECT COUNT(DISTINCT t.tag_id) FROM artwork_tags t
                 WHERE t.artwork_id=art.id AND t.tag_id IN ({marks}))=%s
            ORDER BY a.end_time,a.id""",
        (*ids, len(ids)),
    )
    return cur.fetchall()


def set_artwork_tags(cur, artwork_id, tag_ids):
    """既存タグだけを作品に関連付け、重複を防ぎます。"""
    cur.execute("DELETE FROM artwork_tags WHERE artwork_id=%s", (artwork_id,))
    for tag_id in sorted({int(value) for value in (tag_ids or []) if str(value).isdigit()}):
        cur.execute(
            "INSERT INTO artwork_tags(artwork_id,tag_id) SELECT %s,id FROM tags WHERE id=%s",
            (artwork_id, tag_id),
        )
