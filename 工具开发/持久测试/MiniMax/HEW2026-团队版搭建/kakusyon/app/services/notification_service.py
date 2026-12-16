# アプリ内通知の生成と取得をまとめる。
# メールは使用せず、合意した契機・対象者にだけ通知を作る。
# 取引の確定前に成功通知を生成せず、再実行でも重複させない。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""アプリ内通知を扱うモジュール。"""


def create_notification(cur, user_id, kind, message, auction=None, bid=None):
    """入札・落札などの取引通知を生成します。"""
    cur.execute(
        """INSERT INTO notifications(user_id,notification_type,title,message,related_auction_id,related_bid_id)
           VALUES(%s,%s,%s,%s,%s,%s)""",
        (user_id, kind, message, message, auction, bid),
    )
    return cur.lastrowid


def list_user_notifications(cur, user_id):
    """本人の通知と既読状態を取得します。"""
    cur.execute(
        "SELECT * FROM notifications WHERE user_id=%s ORDER BY id DESC",
        (user_id,),
    )
    return cur.fetchall()
