# ユーザー名・表示名・パスワードハッシュ・権限・残高などのDB構造を定義する。
# メール項目は使用しない。復旧コードのハッシュ・無効化を管理する設計に合わせる。
# パスワード設定・照合を提供し、入札時の一連の残高更新はサービスが担当する。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""ユーザー情報の取得とパスワードのハッシュ化・照合。"""

from werkzeug.security import check_password_hash, generate_password_hash

from app.common import connect_sql


def set_password(user, password):
    """Userのパスワードをハッシュ化して設定し、Userを返します。

    受け取るUserは `password_hash` を保持できる辞書（DB行）です。
    """
    user["password_hash"] = generate_password_hash(password or "")
    return user


def check_password(user, password):
    """入力したパスワードをUserのハッシュと照合します。"""
    if not user or not user.get("password_hash"):
        return False
    return check_password_hash(user["password_hash"], password or "")


def load_user(user_id):
    """Flask-LoginのコールバックとしてユーザーIDから利用者を取得します。

    見つからない場合は None を返します。
    """
    if not user_id:
        return None
    with connect_sql() as conn, conn.cursor(dictionary=True) as cursor:
        cursor.execute(
            """SELECT id,username,disp_name,password_hash,point_balance,is_active
               FROM users WHERE id=%s""",
            (user_id,),
        )
        return cursor.fetchone()
