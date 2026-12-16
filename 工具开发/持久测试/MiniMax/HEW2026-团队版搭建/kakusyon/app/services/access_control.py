"""作品・競売のリソース 접근 판정을サービス層に集約します。

判定規則は3種類に分けて定義します。

- 公開ページと公開プレビュー画像 … 誰でも閲覧できます（下書きは作者だけ）。
- 非公開作品 … 作者・落札者・管理者だけが閲覧できます（作品詳細の既存仕様）。
- 原寸PNG / 図層ZIP … 作者と落札確定済みの落札者だけ（`download_artwork_asset` の既存規則）。

権限のない非公開リソースは 404 を返します。403 と 404 の差で
リソースの存在を推測させないためです。ルーティング層は
この関数を呼ぶだけで、SQL を組み立てません。
"""


def is_admin(cur, user_id):
    """管理者権限を持つユーザーIDを返します。管理者でなければ None です。"""
    if not user_id:
        return None
    cur.execute("SELECT role FROM users WHERE id=%s", (user_id,))
    row = cur.fetchone()
    return user_id if row and row["role"] == "admin" else None


def can_view_hidden_artwork(cur, artwork, user_id):
    """非公開作品を閲覧できるかを判定します（作者・落札者・管理者）。"""
    if not user_id or not artwork:
        return False
    if user_id in (artwork.get("artist_id"), artwork.get("winner_id")):
        return True
    return bool(is_admin(cur, user_id))


def can_view_artwork(cur, artwork, user_id):
    """作品を閲覧できるかを判定します。

    非公開作品は作者・落札者・管理者だけ、下書きは作者だけに限定します。
    公開済みの作品（出品中・落札済み）は誰でも閲覧できます。
    """
    if not artwork:
        return False
    if artwork.get("hidden_at"):
        return can_view_hidden_artwork(cur, artwork, user_id)
    if artwork.get("status") == "draft":
        return bool(user_id) and artwork.get("artist_id") == user_id
    return True


def load_artwork_by_image(cur, image_path):
    """画像パスから作品と落札者情報を取得します。該当なしなら None です。"""
    cur.execute(
        """SELECT art.id,art.artist_id,art.status,art.hidden_at,art.hidden_reason,
           (SELECT a.winner_id FROM auctions a
             WHERE a.artwork_id=art.id AND a.status='ended' AND a.winner_id IS NOT NULL
             ORDER BY a.id DESC LIMIT 1) AS winner_id
           FROM artworks art WHERE art.image_path=%s LIMIT 1""",
        (image_path,),
    )
    return cur.fetchone()


def load_auction_artwork(cur, auction_id):
    """競売に対応する作品と落札者情報を取得します。該当なしなら None です。"""
    cur.execute(
        """SELECT a.winner_id,art.artist_id,art.status,art.hidden_at,art.hidden_reason
           FROM auctions a JOIN artworks art ON art.id=a.artwork_id WHERE a.id=%s""",
        (auction_id,),
    )
    return cur.fetchone()


def auction_state_allowed(cur, auction_id, user_id):
    """競売状態を参照できるかを判定します。競売が存在しなければ None を返します。"""
    artwork = load_auction_artwork(cur, auction_id)
    if artwork is None:
        return None
    return can_view_artwork(cur, artwork, user_id)
