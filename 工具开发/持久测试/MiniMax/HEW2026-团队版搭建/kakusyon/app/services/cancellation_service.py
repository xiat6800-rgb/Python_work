# 出品取り消しと未返還分の返還、自動入札停止、管理者による作品の非公開化を扱う。
# 本人の取消は入札前だけ、管理者は理由必須で入札後も行える。
# 取消・返還・自動入札停止は同一トランザクションで扱い、入札・終了処理とロック順序を統一する。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""出品取消と非公開化を扱うモジュール。

取消済みの競売は再開しない。管理者の非公開化は取引結果（落札・公開履歴）を変えず、
閲覧は作者・落札者・管理者だけに限定する。
"""

from app.services.auction_service import AuctionForbidden
from app.services.point_service import change_balance

# 本人の取り消しを拒否する理由の文言。
REJECTED_MESSAGE = "入札済みまたは終了した出品は取り消せません。"


def _load_auction(cur, auction_id):
    """出品と作品の情報をロック付きで取得します。"""
    cur.execute(
        """SELECT a.*,art.artist_id,art.hidden_at FROM auctions a
           JOIN artworks art ON art.id=a.artwork_id WHERE a.id=%s FOR UPDATE""",
        (auction_id,),
    )
    row = cur.fetchone()
    if not row:
        raise ValueError("出品が見つかりません。")
    return row


def refund_unreturned_bid_points(cur, auction_id):
    """未返還分だけ全額返還し、取消再送でも二重返還しません。"""
    cur.execute(
        """SELECT b.id,b.bidder_id FROM bids b WHERE b.auction_id=%s AND b.bid_status='accepted'
           ORDER BY b.bid_amount DESC,b.id DESC LIMIT 1""",
        (auction_id,),
    )
    highest = cur.fetchone()
    if not highest:
        return []
    cur.execute(
        """SELECT COUNT(*) AS total FROM wallet_transactions
           WHERE user_id=%s AND related_auction_id=%s AND transaction_type='refund'""",
        (highest["bidder_id"], auction_id),
    )
    if cur.fetchone()["total"]:
        # 既に返還済みなら二重に返還しない。
        return []
    cur.execute("SELECT current_price FROM auctions WHERE id=%s", (auction_id,))
    row = cur.fetchone()
    if not row:
        return []
    change_balance(
        cur, highest["bidder_id"], row["current_price"], "refund", auction_id, highest["id"]
    )
    return [highest["bidder_id"]]


def disable_auction_auto_bids(cur, auction_id):
    """取り消したオークションの自動入札を停止します。"""
    cur.execute(
        "UPDATE auto_bid_settings SET is_active=0 WHERE auction_id=%s", (auction_id,)
    )
    return cur.rowcount


def cancel_auction(cur, auction_id, actor_id, reason=None, is_admin=False):
    """開催中かつ終了前を確認し、権限に応じた取消と操作履歴を記録します。"""
    row = _load_auction(cur, auction_id)
    if is_admin:
        if not (reason or "").strip():
            raise ValueError("管理者による取り消しには理由が必要です。")
    elif row["artist_id"] != actor_id:
        raise AuctionForbidden("この出品を取り消す権限がありません。")
    cur.execute("SELECT NOW() AS now")
    now = cur.fetchone()["now"]
    if row["status"] != "active" or row["end_time"] <= now:
        raise ValueError(REJECTED_MESSAGE)
    if not is_admin:
        cur.execute(
            "SELECT COUNT(*) AS total FROM bids WHERE auction_id=%s AND bid_status='accepted'",
            (auction_id,),
        )
        if cur.fetchone()["total"]:
            raise ValueError(REJECTED_MESSAGE)
    cur.execute(
        """UPDATE auctions SET status='cancelled',closed_reason='cancelled',
           cancel_reason=%s,cancelled_by=%s WHERE id=%s AND status='active'""",
        ((reason or "").strip() or None, actor_id, auction_id),
    )
    refunded = refund_unreturned_bid_points(cur, auction_id)
    disable_auction_auto_bids(cur, auction_id)
    cur.execute(
        "UPDATE artworks SET status='cancelled' WHERE id=%s AND status<>'sold'",
        (row["artwork_id"],),
    )
    return {"artwork_id": row["artwork_id"], "refunded": refunded}


def hide_artwork(cur, artwork_id, actor_id, reason):
    """理由付きで作品を非公開化します。開催中なら取消と未返還分の返還も行います。"""
    if not (reason or "").strip():
        raise ValueError("非公開化には理由が必要です。")
    cur.execute("SELECT * FROM artworks WHERE id=%s FOR UPDATE", (artwork_id,))
    artwork = cur.fetchone()
    if not artwork:
        raise ValueError("作品が見つかりません。")
    cur.execute(
        """SELECT id FROM auctions WHERE artwork_id=%s AND status='active' ORDER BY id DESC LIMIT 1""",
        (artwork_id,),
    )
    active = cur.fetchone()
    cancelled = None
    if active:
        cancelled = cancel_auction(
            cur, active["id"], actor_id, reason=reason, is_admin=True
        )
    cur.execute(
        "UPDATE artworks SET hidden_at=NOW(),hidden_reason=%s WHERE id=%s",
        ((reason or "").strip(), artwork_id),
    )
    return cancelled


def restore_artwork_visibility(cur, artwork_id, actor_id, reason):
    """理由付きで公開へ戻します。取消済み競売は再開しません。"""
    if not (reason or "").strip():
        raise ValueError("公開復帰には理由が必要です。")
    cur.execute("SELECT * FROM artworks WHERE id=%s FOR UPDATE", (artwork_id,))
    artwork = cur.fetchone()
    if not artwork:
        raise ValueError("作品が見つかりません。")
    cur.execute(
        "UPDATE artworks SET hidden_at=NULL,hidden_reason=NULL WHERE id=%s", (artwork_id,)
    )
    return True
