# ポイントの残高・取引履歴・ボーナス付与をまとめる。
# ボーナス・入札・購入売上・返還を同じ履歴表に残し、入札との差額返還も一元管理する。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""ポイント残高の変動を扱うモジュール。

路由層が直接 points を書き換えないよう、残高の更新と履歴の記録をここに集約する。
"""


def get_point_balance(cur, user_id):
    """本人のポイント残高を取得します。"""
    cur.execute("SELECT point_balance FROM users WHERE id=%s", (user_id,))
    row = cur.fetchone()
    return row["point_balance"] if row else 0


def list_point_transactions(cur, user_id):
    """本人のポイント取引履歴を取得します。"""
    cur.execute(
        "SELECT * FROM wallet_transactions WHERE user_id=%s ORDER BY id DESC",
        (user_id,),
    )
    return cur.fetchall()


def grant_bonus_points(cur, user_id, amount):
    """ボーナスを付与し、履歴を記録します。"""
    cur.execute(
        "UPDATE users SET point_balance=point_balance+%s WHERE id=%s", (amount, user_id)
    )
    cur.execute(
        """INSERT INTO wallet_transactions(user_id,transaction_type,amount,balance_after)
                   SELECT id,'bonus',%s,point_balance FROM users WHERE id=%s""",
        (amount, user_id),
    )


def change_balance(cur, user_id, delta, kind, auction, bid):
    """残高を変動させ、履歴を記録します。残高が足りない場合は送出します。"""
    cur.execute(
        "UPDATE users SET point_balance=point_balance+%s WHERE id=%s AND CAST(point_balance AS SIGNED)+%s >= 0",
        (delta, user_id, delta),
    )
    if cur.rowcount != 1:
        raise ValueError("ポイントが不足しています。")
    cur.execute(
        """INSERT INTO wallet_transactions(user_id,amount,balance_after,transaction_type,related_auction_id,related_bid_id)
        SELECT id,%s,point_balance,%s,%s,%s FROM users WHERE id=%s""",
        (delta, kind, auction, bid, user_id),
    )
