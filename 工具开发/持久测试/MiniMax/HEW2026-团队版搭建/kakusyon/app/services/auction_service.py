# 出品・手動／自動入札・高値更新時返還・落札確定を実装する。
# ロック後の期限・自己入札禁止・価格・残高を検証し、履歴と状態を同一トランザクションで更新する。
# 最小上乗せ1pt、最高入札者自身は差額消費。自動入札の残高不足は停止・本人通知とする。
# 落札確定で出品者へ全額加算（手数料なし）。重複処理・二重引落しを防ぐ。
# 競売は5・10・15・20分で、イベント終了まで時間を確保できない出品を拒否する。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""競売の業務処理を路由から分離するモジュール。

路由層はリクエストの解釈と応答だけを担い、入札・取消・再出品・落札確定の
判定はすべてこのモジュールに置く。業務ルールの違反は ValueError、
対象競売の不在は AuctionNotFound、権限不足は AuctionForbidden で表す。
"""

from app.common import event_open, transaction
from app.services import access_control
from app.services.notification_service import create_notification
from app.services.point_service import change_balance
from app.services.tag_service import set_artwork_tags


class AuctionNotFound(Exception):

    """対象の競売が存在しないことを示します。"""


class AuctionForbidden(Exception):

    """操作する権限がないことを示します。"""



def _record_bid(cur, row, user, amount, automatic):
    """入札を記録し、最高入札者の更新と差額返還を同一トランザクションで行います。"""
    auction = row["id"]
    previous = row["winner_id"]
    cur.execute(
        "INSERT INTO bids(auction_id,bidder_id,bid_amount,is_auto_bid) VALUES(%s,%s,%s,%s)",
        (auction, user, amount, automatic),
    )
    bid = cur.lastrowid
    debit = amount - row["current_price"] if previous == user else amount
    change_balance(cur, user, -debit, "bid", auction, bid)
    if previous and previous != user:
        refund_bid_points(cur, row, previous, bid)
    cur.execute(
        "UPDATE auctions SET current_price=%s,winner_id=%s,winner_bid_id=%s WHERE id=%s",
        (amount, user, bid, auction),
    )
    create_notification(
        cur, row["artist_id"], "bid_received", "作品に入札がありました。", auction, bid
    )
    row.update(current_price=amount, winner_id=user, winner_bid_id=bid)
    return bid


def refund_bid_points(cur, row, previous, bid):
    """高値更新で前最高入札者の未返還ポイントを返還します。"""
    change_balance(
        cur, previous, row["current_price"], "refund", row["id"], row["winner_bid_id"]
    )
    create_notification(
        cur,
        previous,
        "bid_received",
        "最高入札額が更新され、ポイントを返還しました。",
        row["id"],
        bid,
    )


def _select_auto_bid_candidate(candidates):
    """上限額と設定日時から次の入札候補を選びます。同額なら先に設定したユーザーです。"""
    if not candidates:
        return None, None
    candidates.sort(key=lambda pair: (-pair[0], pair[1]["id"]))
    limit, winner = candidates[0]
    return limit, winner


def process_auto_bids(cur, row):
    """自動入札の設定を競り合わせ、上限額まで抬高します。残高不足の設定は停止します。"""
    cur.execute(
        """SELECT s.id,s.user_id,s.max_amount,u.point_balance FROM auto_bid_settings s
        JOIN users u ON u.id=s.user_id WHERE s.auction_id=%s AND s.is_active AND u.is_active
        ORDER BY s.max_amount DESC,s.id FOR UPDATE""",
        (row["id"],),
    )
    candidates = []
    for setting in cur.fetchall():
        leader = setting["user_id"] == row["winner_id"]
        available = setting["point_balance"] + (row["current_price"] if leader else 0)
        if setting["max_amount"] <= row["current_price"]:
            continue
        if available <= row["current_price"] and not leader:
            _stop_auto_bid(cur, setting, row["id"])
            continue
        candidates.append((min(setting["max_amount"], available), setting))
    if not candidates:
        return
    limit, winner = _select_auto_bid_candidate(candidates)
    if winner["user_id"] == row["winner_id"] and len(candidates) == 1:
        return
    next_price = row["current_price"] + 1
    if len(candidates) > 1:
        next_price = max(next_price, candidates[1][0] + 1)
    amount = min(limit, next_price)
    if amount > row["current_price"]:
        _record_bid(cur, row, winner["user_id"], amount, True)
    for available, setting in candidates:
        if (
            setting["user_id"] != winner["user_id"]
            and available <= amount
            and setting["max_amount"] > available
        ):
            _stop_auto_bid(cur, setting, row["id"])


def _stop_auto_bid(cur, setting, auction):
    """残高不足で自動入札を停止し、本人へ通知します。"""
    cur.execute(
        "UPDATE auto_bid_settings SET is_active=0 WHERE id=%s", (setting["id"],)
    )
    create_notification(
        cur,
        setting["user_id"],
        "bid_received",
        "残高不足のため自動入札を停止しました。",
        auction,
    )


def close_auction(auction_id):
    """終了時間を過ぎた競売を落札確定します。該当なしは何もしません。"""
    with transaction() as cur:
        cur.execute(
            """SELECT a.*,art.artist_id FROM auctions a JOIN artworks art ON art.id=a.artwork_id
             WHERE a.id=%s AND a.status='active' AND end_time<=NOW() FOR UPDATE""",
            (auction_id,),
        )
        row = cur.fetchone()
        if not row:
            return
        if row["winner_id"]:
            change_balance(
                cur,
                row["artist_id"],
                row["current_price"],
                "purchase",
                auction_id,
                row["winner_bid_id"],
            )
            cur.execute(
                "UPDATE artworks SET status='sold' WHERE id=%s", (row["artwork_id"],)
            )
            create_notification(
                cur, row["winner_id"], "auction_won", "作品を落札しました。", auction_id
            )
            create_notification(
                cur,
                row["artist_id"],
                "auction_won",
                "作品が落札され、売上を加算しました。",
                auction_id,
            )
        cur.execute(
            "UPDATE auto_bid_settings SET is_active=0 WHERE auction_id=%s", (auction_id,)
        )
        cur.execute(
            """UPDATE auctions SET status='ended',closed_reason='time_expired',
                    final_price=IF(winner_id IS NULL,NULL,current_price) WHERE id=%s""",
            (auction_id,),
        )


def close_expired_auctions():
    """終了時間を過ぎた競売をまとめて落札確定し、確定件数を返します。"""
    with transaction() as cur:
        cur.execute("SELECT id FROM auctions WHERE status='active' AND end_time<=NOW()")
        ids = cur.fetchall()
    closed = 0
    for row in ids:
        close_auction(row["id"])
        closed += 1
    return closed


def _validate_bid(cur, row, user_id, amount, seen_price, now):
    """ロック取得後の最新状態に対して入札条件を検証します。"""
    if row["status"] != "active" or row["end_time"] <= now or not event_open():
        raise ValueError("入札受付は終了しました。")
    if user_id == row["artist_id"]:
        raise ValueError("自分の作品には入札できません。")
    if row["current_price"] != seen_price:
        raise ValueError("現在価格が変わりました。金額を再確認してください。")
    if amount is None or not row["current_price"] < amount <= 2147483647:
        raise ValueError("現在価格を超える整数を入力してください。")


def place_bid(auction_id, user_id, amount, seen_price):
    """手動入札を記録します。

    業務ルールの違反は ValueError、競売が存在しない場合は AuctionNotFound を送出します。
    """
    with transaction() as cur:
        cur.execute(
            """SELECT a.*,art.artist_id FROM auctions a JOIN artworks art ON art.id=a.artwork_id
            WHERE a.id=%s FOR UPDATE""",
            (auction_id,),
        )
        row = cur.fetchone()
        if not row:
            raise AuctionNotFound("競売が見つかりません。")
        cur.execute("SELECT NOW() AS now")
        now = cur.fetchone()["now"]
        _validate_bid(cur, row, user_id, amount, seen_price, now)
        previous = row["winner_id"]
        cur.execute(
            "SELECT id FROM users WHERE id IN (%s,%s) ORDER BY id FOR UPDATE",
            (user_id, previous or user_id),
        )
        cur.fetchall()
        _record_bid(cur, row, user_id, amount, False)
        process_auto_bids(cur, row)


def configure_auto_bid(auction_id, user_id, maximum=None, stop=False):
    """自動入札の上限を設定・更新するか、停止します。"""
    with transaction() as cur:
        cur.execute(
            """SELECT a.*,art.artist_id FROM auctions a JOIN artworks art ON art.id=a.artwork_id
                       WHERE a.id=%s FOR UPDATE""",
            (auction_id,),
        )
        row = cur.fetchone()
        if not row:
            raise AuctionNotFound("競売が見つかりません。")
        if stop:
            cur.execute(
                "UPDATE auto_bid_settings SET is_active=0 WHERE user_id=%s AND auction_id=%s",
                (user_id, auction_id),
            )
            return
        cur.execute("SELECT NOW() AS now")
        if (
            cur.fetchone()["now"] >= row["end_time"]
            or row["status"] != "active"
            or not event_open()
            or row["artist_id"] == user_id
        ):
            raise ValueError("この競売では自動入札を設定できません。")
        if maximum is None or not row["current_price"] < maximum <= 2147483647:
            raise ValueError("現在価格を超える上限額を入力してください。")
        cur.execute(
            "SELECT point_balance FROM users WHERE id=%s AND is_active FOR UPDATE",
            (user_id,),
        )
        balance = cur.fetchone()
        if not balance or balance["point_balance"] < (
            1 if row["winner_id"] == user_id else row["current_price"] + 1
        ):
            raise ValueError("次の入札に必要なポイントが不足しています。")
        cur.execute(
            """INSERT INTO auto_bid_settings(auction_id,user_id,max_amount) VALUES(%s,%s,%s)
            ON DUPLICATE KEY UPDATE max_amount=VALUES(max_amount),is_active=1""",
            (auction_id, user_id, maximum),
        )
        process_auto_bids(cur, row)


def create_auction(cur, artwork_id, artist_id, price, minutes, tag_ids=None):
    """作者・保存済み画像・開始価格・終了日時・タグを検証して公開し、競売を開始します。"""
    cur.execute(
        """SELECT a.id,a.status FROM drawing_files d JOIN artworks a ON a.id=d.artwork_id
           WHERE d.drawing_id=%s AND a.artist_id=%s FOR UPDATE""",
        (artwork_id, artist_id),
    )
    art = cur.fetchone()
    if not art:
        raise AuctionNotFound("出品できる作品が見つかりません。")
    if art["status"] != "draft":
        cur.execute(
            "SELECT id FROM auctions WHERE artwork_id=%s ORDER BY id DESC LIMIT 1",
            (art["id"],),
        )
        row = cur.fetchone()
        return row["id"] if row else None
    if not event_open(minutes):
        raise ValueError("開催時間がイベント期間外です。")
    cur.execute("UPDATE artworks SET status='listed' WHERE id=%s", (art["id"],))
    cur.execute(
        """INSERT INTO auctions(artwork_id,start_price,current_price,end_time)
                   VALUES (%s,%s,%s,DATE_ADD(NOW(),INTERVAL %s MINUTE))""",
        (art["id"], price, price, minutes),
    )
    auction = cur.lastrowid
    set_artwork_tags(cur, art["id"], tag_ids)
    return auction


def create_relisted_auction(auction_id, user_id, price, minutes):
    """作品を再出品します。戻り値は (遷移先の競売ID, エラーメッセージまたは None)。"""
    if (
        minutes not in (5, 10, 15, 20)
        or price is None
        or not 0 <= price <= 2147483647
        or not event_open(minutes)
    ):
        return auction_id, "価格・開催時間・イベント期間を確認してください。"
    close_auction(auction_id)
    with transaction() as cur:
        cur.execute(
            """SELECT a.*,art.artist_id,art.status AS art_status,art.hidden_at AS art_hidden_at
               FROM auctions a JOIN artworks art ON art.id=a.artwork_id WHERE a.id=%s FOR UPDATE""",
            (auction_id,),
        )
        row = cur.fetchone()
        if not row or row["artist_id"] != user_id:
            raise AuctionForbidden("この出品を再出品する権限がありません。")
        cur.execute(
            "SELECT id FROM auctions WHERE artwork_id=%s ORDER BY id DESC LIMIT 1 FOR UPDATE",
            (row["artwork_id"],),
        )
        latest = cur.fetchone()["id"]
        if (
            row["status"] == "active"
            or row["winner_id"]
            or latest != auction_id
            or row["art_status"] == "sold"
            or row["art_hidden_at"]
        ):
            return latest, "この競売からは再出品できません。"
        cur.execute(
            """INSERT INTO auctions(artwork_id,start_price,current_price,end_time)
                    VALUES(%s,%s,%s,DATE_ADD(NOW(),INTERVAL %s MINUTE))""",
            (row["artwork_id"], price, price, minutes),
        )
        latest = cur.lastrowid
        cur.execute(
            "UPDATE artworks SET status='listed' WHERE id=%s", (row["artwork_id"],)
        )
    return latest, None


def auction_snapshot(auction_id):
    """競売の現在状態を返します。存在しない場合は None を返します。"""
    close_auction(auction_id)
    with transaction() as cur:
        cur.execute(
            "SELECT current_price,status,winner_id,TIMESTAMPDIFF(SECOND,NOW(),end_time) AS remaining FROM auctions WHERE id=%s",
            (auction_id,),
        )
        return cur.fetchone()


def load_auction_detail(auction_id, user_id):
    """作品詳細の表示に必要な情報を返します。戻り値は (作品情報, 自動入札設定)。"""
    close_auction(auction_id)
    with transaction() as cur:
        cur.execute(
            """SELECT art.*,u.disp_name,a.id AS auction_id,a.current_price,a.winner_id,a.status AS auction_status,
            TIMEDIFF(a.end_time,NOW()) AS remaining_time,
            EXISTS(SELECT 1 FROM bookmarks WHERE auction_id=a.id AND user_id=%s) AS favorite,
            EXISTS(SELECT 1 FROM drawing_files WHERE artwork_id=art.id) AS has_files
            FROM auctions a JOIN artworks art ON art.id=a.artwork_id JOIN users u ON u.id=art.artist_id WHERE a.id=%s""",
            (user_id, auction_id),
        )
        result = cur.fetchone()
        if not result:
            return None, None
        if result["hidden_at"] and not _can_view_hidden(cur, result, user_id):
            # 非公開作品は作者・落札者・管理者だけが閲覧できる。
            return None, None
        cur.execute(
            "SELECT max_amount FROM auto_bid_settings WHERE auction_id=%s AND user_id=%s AND is_active",
            (auction_id, user_id),
        )
        auto = cur.fetchone()
    return result, auto


def _can_view_hidden(cur, result, user_id):
    """非公開作品を閲覧できるかを判定します（判定は access_control に集約）。"""
    return access_control.can_view_hidden_artwork(cur, result, user_id)
