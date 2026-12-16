# 作品とオークションのお気に入り登録・解除・一覧取得をまとめる。
# 作品のお気に入りとオークションのお気に入りは別の表で管理し、混在させない。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""お気に入りを扱うモジュール。

作品のお気に入りは `artwork_bookmarks`、オークションのお気に入りは `bookmarks` に
保存し、解除は同じ組み合わせの行を削除する。削除済み作品的再登録でも重複しない。
"""


def add_artwork_favorite(cur, user_id, artwork_id):
    """作品のお気に入りを登録します。"""
    cur.execute(
        """INSERT INTO artwork_bookmarks(user_id,artwork_id) VALUES(%s,%s)
           ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)""",
        (user_id, artwork_id),
    )


def remove_artwork_favorite(cur, user_id, artwork_id):
    """作品のお気に入りを解除します。"""
    cur.execute(
        "DELETE FROM artwork_bookmarks WHERE user_id=%s AND artwork_id=%s",
        (user_id, artwork_id),
    )


def add_auction_favorite(cur, user_id, auction_id):
    """オークションのお気に入りを登録します。"""
    cur.execute(
        """INSERT INTO bookmarks(user_id,auction_id) VALUES(%s,%s)
           ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)""",
        (user_id, auction_id),
    )


def remove_auction_favorite(cur, user_id, auction_id):
    """オークションのお気に入りを解除します。"""
    cur.execute(
        "DELETE FROM bookmarks WHERE user_id=%s AND auction_id=%s",
        (user_id, auction_id),
    )


def is_artwork_favorite(cur, user_id, artwork_id):
    """作品のお気に入りに登録済みかを返します。"""
    cur.execute(
        "SELECT 1 FROM artwork_bookmarks WHERE user_id=%s AND artwork_id=%s",
        (user_id, artwork_id),
    )
    return bool(cur.fetchone())


def is_auction_favorite(cur, user_id, auction_id):
    """オークションのお気に入りに登録済みかを返します。"""
    cur.execute(
        "SELECT 1 FROM bookmarks WHERE user_id=%s AND auction_id=%s",
        (user_id, auction_id),
    )
    return bool(cur.fetchone())


def fetch_artwork_favorites(cur, user_id):
    """本人の作品お気に入り一覧を取得します。

    非公開（hidden_at 済み）の作品は含めません。
    """
    cur.execute(
        """SELECT art.id,art.title,art.image_path,art.status,u.disp_name AS artist_name,
           (SELECT a.id FROM auctions a WHERE a.artwork_id=art.id ORDER BY a.id DESC LIMIT 1)
               AS auction_id,
           (SELECT a.current_price FROM auctions a WHERE a.artwork_id=art.id ORDER BY a.id DESC LIMIT 1)
               AS current_price
           FROM artwork_bookmarks bm JOIN artworks art ON art.id=bm.artwork_id
           JOIN users u ON u.id=art.artist_id
           WHERE bm.user_id=%s AND art.hidden_at IS NULL ORDER BY bm.id DESC""",
        (user_id,),
    )
    return cur.fetchall()


def fetch_auction_favorites(cur, user_id):
    """本人のオークションお気に入り一覧を取得します。

    非公開の作品は含めません。
    """
    cur.execute(
        """SELECT a.id,art.title,art.image_path,u.disp_name AS artist_name,a.current_price
           FROM auctions a JOIN artworks art ON art.id=a.artwork_id
           JOIN users u ON u.id=art.artist_id
           WHERE EXISTS(SELECT 1 FROM bookmarks b WHERE b.auction_id=a.id AND b.user_id=%s)
             AND art.hidden_at IS NULL
           ORDER BY a.end_time DESC,a.id DESC""",
        (user_id,),
    )
    return cur.fetchall()
