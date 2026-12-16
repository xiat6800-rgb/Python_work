"""認証画面の連続試行を制限します。

プロセス内の固定ウィンドウで試行回数を数えます。waitress の単一プロセス運用を
前提にしており、複数プロセスへ切り替える場合は共有ストア（DB や Redis）へ
差し替える必要があります。
"""

import threading
import time
from collections import defaultdict

# 判定に使う既定値。
WINDOW_SECONDS = 300
MAX_ATTEMPTS = 5

# 行動種別と識別子の組ごとに試行時刻を保持します。
_attempts = defaultdict(list)
_lock = threading.Lock()


def client_key(request, identity=""):
    """接続元と利用者名から試行の識別子を作ります。"""
    address = request.remote_addr or "unknown"
    return f"{address}|{identity}"


def check(action, key, limit=MAX_ATTEMPTS, window=WINDOW_SECONDS):
    """試行を許可するか判定します。許可なら True、回数超過なら False を返します。

    許可した試行はここで記録します。超過した時点でも記録は残ります。
    """
    now = time.monotonic()
    with _lock:
        hits = [stamp for stamp in _attempts[(action, key)] if now - stamp < window]
        if len(hits) >= limit:
            _attempts[(action, key)] = hits
            return False
        hits.append(now)
        _attempts[(action, key)] = hits
        return True


def reset(action, key):
    """認証に成功したら記録を消します。"""
    with _lock:
        _attempts.pop((action, key), None)
