# 登録・ログイン・復旧コードの生成と照合をまとめる。
# ユーザー名とパスワードのみを使用し、メールアドレスは一切扱わない。
# 復旧コードはハッシュだけを保存し、平文は表示時だけ返す。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""認証まわりの暗号処理。"""

import secrets

from werkzeug.security import generate_password_hash

from app.models.user import check_password, set_password

# 復旧コードの文字数。
RECOVERY_CODE_BYTES = 18


def generate_recovery_code():
    """登録・再発行用コードを生成し、表示用の平文とハッシュを返します。"""
    code = secrets.token_urlsafe(RECOVERY_CODE_BYTES)
    return code, generate_password_hash(code)


def hash_password(password):
    """パスワードをハッシュ化して保存用の文字列を返します。"""
    return set_password({}, password)["password_hash"]


def verify_password(user, password):
    """入力したパスワードをUserのハッシュと照合します。"""
    return check_password(user, password)
