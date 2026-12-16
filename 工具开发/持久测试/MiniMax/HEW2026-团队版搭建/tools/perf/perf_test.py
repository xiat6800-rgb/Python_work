# -*- coding: utf-8 -*-
"""HEW2026 統合版: ポイント消費で負荷を発生させる性能・競合実測。

方針:
  - 実 HTTP 経路だけを使う（Flask test client は使わない）。
  - 負荷の駆動力は「入札によるポイント消費」。残高が尽きるまで競り続けることで
    残高不足の拒否経路まで自然に到達させる。
  - 競合モード（少数ESCOを20スレッドで叩く）と消費モード（各自のESCOで競り続ける）を
    分けて測り、ロック競合と書き込み吞吐を区別する。
  - 最後に台帳（wallet_transactions）と残高の不変条件を SQL で検証する。

対象性能目標（要件定義書 §8）: 登録100人・同時利用20人・通常操作2秒以内。
"""
import io
import json
import os
import random
import statistics
import subprocess
import sys
import threading
import time
import uuid
from pathlib import Path
from urllib.parse import urlsplit, unquote

import requests

# --- 設定はリポジトリの .env と環境変数から読む ---------------------------
REPO = Path(__file__).resolve().parents[2]
ENV = {}
for _line in (REPO / ".env").read_text(encoding="utf-8").splitlines():
    _line = _line.strip()
    if _line and not _line.startswith("#") and "=" in _line:
        _key, _value = _line.split("=", 1)
        ENV[_key.strip()] = _value.strip()

BASE = os.environ.get("APP_URL", "http://127.0.0.1:5000")
_url = urlsplit(ENV["DATABASE_URL"].replace("mysql+mysqlconnector", "mysql"))
DB = dict(
    host=_url.hostname or "127.0.0.1",
    port=_url.port or 3306,
    user=unquote(_url.username or ""),
    password=unquote(_url.password or ""),
    database=_url.path.lstrip("/"),
    charset="utf8mb4",
)
SERVER_ENV = {
    "DATABASE_URL": ENV["DATABASE_URL"],
    "UPLOAD_FOLDER": ENV["UPLOAD_FOLDER"],
}
# 結果JSONの出力先。
RESULT_PATH = Path(os.environ.get("PERF_RESULT", REPO / "tools" / "perf" / "result.json"))

REGISTER_USERS = 100
CONCURRENCY = 20
AUTHORS = 5
WORKS_PER_AUTHOR = 4
CONTENTION_AUCTIONS = 3
BROWSE_ROUNDS = 30
CONTENTION_SECONDS = 20
CONSUME_ROUNDS = 60


# ---------------------------------------------------------------- 補助
def pctl(values, p):
    if not values:
        return None
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, int(round((p / 100) * len(ordered) + 0.5)) - 1))
    return ordered[index]


def summary(latencies, errors=0, extra=None):
    if not latencies:
        return {"count": 0, "errors": errors}
    data = {
        "count": len(latencies),
        "errors": errors,
        "min_ms": round(min(latencies), 1),
        "p50_ms": round(pctl(latencies, 50), 1),
        "p95_ms": round(pctl(latencies, 95), 1),
        "p99_ms": round(pctl(latencies, 99), 1),
        "max_ms": round(max(latencies), 1),
        "mean_ms": round(statistics.fmean(latencies), 1),
    }
    if extra:
        data.update(extra)
    return data


def sql(query, params=None, fetch=False):
    import mysql.connector

    conn = mysql.connector.connect(**DB)
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute(query, params or ())
        rows = cur.fetchall() if fetch else []
        conn.commit()
        return rows
    finally:
        conn.close()




# 負荷生成側もスレッドごとに接続を使い回す（-portの消費を測るのはアプリ側のため）。
_local = threading.local()


def db_read(query, params=None):
    """スレッドごとに1本の接続を使い回して読み取ります。"""
    conn = getattr(_local, "conn", None)
    if conn is None:
        import mysql.connector

        conn = mysql.connector.connect(**DB)
        _local.conn = conn
    cur = conn.cursor(dictionary=True)
    cur.execute(query, params or ())
    rows = cur.fetchall()
    cur.close()
    return rows


def mysql_status():
    rows = sql(
        """SHOW GLOBAL STATUS WHERE Variable_name IN
           ('Threads_connected','Threads_running','Max_used_connections',
            'Innodb_row_lock_waits','Innodb_row_lock_time','Innodb_row_lock_time_max',
            'Questions','Slow_queries','Aborted_connects')""",
        fetch=True,
    )
    return {r["Variable_name"]: r["Value"] for r in rows}


def png_bytes(color=(34, 102, 204, 255)):
    from PIL import Image

    image = Image.new("RGBA", (1024, 1024), color)
    buf = io.BytesIO()
    image.save(buf, format="PNG")
    buf.seek(0)
    return buf


def u(path):
    return BASE + path



def new_session():
    session = requests.Session()
    # サーバーは Origin か Sec-Fetch-Site の無い POST を拒否します。
    # ブラウザと同じ同一オリジンとして扱います。
    session.headers.update({"Origin": BASE.rstrip("/")})
    return session


def sign_up(session, username, display_name, password="Passw0rd!"):
    return session.post(
        u("/sign_up"),
        data={
            "username": username,
            "password": password,
            "confirmation": password,
            "display_name": display_name,
        },
        allow_redirects=False,
        timeout=30,
    )


def log_in(session, username, password="Passw0rd!"):
    return session.post(
        u("/log_in"),
        data={"username": username, "password": password},
        allow_redirects=False,
        timeout=30,
    )


def publish_work(session, title, price=100, minutes=20):
    """描画→正式保存→出品の実際の手順を踏んで出品します。"""
    r = session.get(
        u("/draw/start?mode=simple&theme=food&time=short"), allow_redirects=False, timeout=30
    )
    location = r.headers.get("Location", "")
    if "drawing=" not in location:
        raise RuntimeError(f"描画IDが返りません: {r.status_code} {location}")
    drawing_id = location.split("drawing=")[1].split("&")[0]
    session.post(u("/draw/freeze"), data={"drawing": drawing_id}, timeout=30)
    # 普通字段は data、ファイルは files に分ける（files に置いた文字列は
    # filename 付きのファイル部分になるため request.form に入らない）。
    fields = {
        "drawing": drawing_id,
        "metadata": json.dumps([{"visible": True, "opacity": 1, "name": "L1"}]),
    }
    files = {
        "image": ("image.png", png_bytes(), "image/png"),
        "layer": ("layer-1.png", png_bytes((200, 90, 40, 255)), "image/png"),
    }
    r = session.post(u("/draw/save"), data=fields, files=files, timeout=60)
    if r.status_code != 200:
        raise RuntimeError(f"正式保存が失敗しました: {r.status_code} {r.text[:200]}")
    r = session.post(
        u("/post_art"),
        data={
            "drawing_id": drawing_id,
            "title": title,
            "price": str(price),
            "minutes": str(minutes),
            "description": "性能・競合実測用の出品。",
        },
        timeout=30,
    )
    if r.status_code != 200:
        raise RuntimeError(f"出品が失敗しました: {r.status_code} {r.text[:200]}")
    return int(r.json()["redirect"].split("id=")[-1])


def pool(items, worker, concurrency):
    """並列実行。worker(index, item) はスレッドセーフに結果を集めること。"""
    items = list(items)
    cursor = [0]
    lock = threading.Lock()

    def run():
        while True:
            with lock:
                if cursor[0] >= len(items):
                    return
                index = cursor[0]
                cursor[0] += 1
            worker(index, items[index])

    threads = [threading.Thread(target=run) for _ in range(min(concurrency, len(items) or 1))]
    for t in threads:
        t.start()
    for t in threads:
        t.join()


# ---------------------------------------------------------------- フェーズ
def phase_setup():
    print("=== フェーズ0: 準備（作者5人・出品20件） ===")
    # auctions.winner_bid_id と bids.auction_id が循環参照になるので、
    # 先に参照を切って子→親の順で消す。
    sql("UPDATE auctions SET winner_bid_id=NULL, winner_id=NULL")
    for table in (
        "notifications",
        "wallet_transactions",
        "auto_bid_settings",
        "artwork_bookmarks",
        "bookmarks",
        "bids",
        "auctions",
        "artwork_tags",
        "drawing_files",
        "artworks",
        "users",
    ):
        sql(f"DELETE FROM {table}")
    for name in ("free", "vehicle", "animal", "insect", "plant", "food", "chara", "domae"):
        sql("INSERT INTO tags(name) VALUES(%s) ON DUPLICATE KEY UPDATE name=VALUES(name)", (name,))

    auctions = []
    for a in range(AUTHORS):
        session = new_session()
        sign_up(session, f"author{a:02d}", f"作者{a:02d}")
        for w in range(WORKS_PER_AUTHOR):
            auctions.append(publish_work(session, f"性能試験作品 {a:02d}-{w:02d}"))
    sql("UPDATE auctions SET end_time=DATE_ADD(NOW(), INTERVAL 3 HOUR)")
    print(f"  出品 {len(auctions)} 件")
    return auctions


def phase_register():
    print(f"=== フェーズ1: 登録 {REGISTER_USERS} 人（同時 {CONCURRENCY}） ===")
    latencies = []
    errors = []
    usernames = []
    lock = threading.Lock()

    def worker(index, _):
        username = f"perf{index:03d}{uuid.uuid4().hex[:4]}"
        session = new_session()
        start = time.perf_counter()
        try:
            r = sign_up(session, username, f"負荷{index:03d}")
            elapsed = (time.perf_counter() - start) * 1000
            with lock:
                latencies.append(elapsed)
                usernames.append(username)
                if r.status_code != 200:
                    errors.append(f"{username}:{r.status_code}")
        except Exception as exc:
            with lock:
                errors.append(f"{username}:{exc}")

    pool(range(REGISTER_USERS), worker, CONCURRENCY)
    wall = max(0.001, sum(latencies) / 1000 / max(1, CONCURRENCY))
    data = summary(latencies, len(errors))
    data["throughput_per_sec"] = round(len(latencies) / wall, 1)
    data["errors_detail"] = errors[:5]
    print("  ", data)
    return usernames, data


def phase_login(usernames):
    print("=== フェーズ2: ログイン100人 ===")
    latencies = []
    errors = []
    lock = threading.Lock()

    def worker(index, username):
        session = new_session()
        start = time.perf_counter()
        try:
            r = log_in(session, username)
            elapsed = (time.perf_counter() - start) * 1000
            with lock:
                latencies.append(elapsed)
                if r.status_code not in (302, 303):
                    errors.append(f"{username}:{r.status_code}")
        except Exception as exc:
            with lock:
                errors.append(f"{username}:{exc}")

    pool(usernames, worker, CONCURRENCY)
    data = summary(latencies, len(errors))
    print("  ", data)
    return data


def build_bidders(usernames):
    bidders = []
    for username in usernames:
        session = new_session()
        log_in(session, username)
        bidders.append({"session": session, "username": username})
    return bidders


def bid(session, auction_id, seen, amount):
    return session.post(
        u("/post_bid"),
        data={"art_id": str(auction_id), "bid_amount": str(amount), "seen_price": str(seen)},
        allow_redirects=False,
        timeout=30,
    )


def phase_contention(bidders, auctions):
    """競合モード: 少数ESCOを20スレッドで叩く（ロック競合と価格再確認が主）。"""
    print("=== フェーズ3: 競合入札（少数ESCOへ20スレッド・20秒） ===")
    targets = auctions[:CONTENTION_AUCTIONS]
    latencies = []
    statuses = {}
    lock = threading.Lock()
    stop = time.time() + CONTENTION_SECONDS

    def worker(index, bidder):
        session = bidder["session"]
        while time.time() < stop:
            auction_id = random.choice(targets)
            rows = db_read(
                "SELECT current_price FROM auctions WHERE id=%s", (auction_id,)
            )
            if not rows:
                continue
            seen = rows[0]["current_price"]
            amount = seen + random.randint(1, 50)
            start = time.perf_counter()
            try:
                r = bid(session, auction_id, seen, amount)
                elapsed = (time.perf_counter() - start) * 1000
                with lock:
                    latencies.append(elapsed)
                    statuses[r.status_code] = statuses.get(r.status_code, 0) + 1
            except Exception as exc:
                with lock:
                    key = f"exc:{type(exc).__name__}"
                    statuses[key] = statuses.get(key, 0) + 1

    pool(bidders[:CONCURRENCY], worker, CONCURRENCY)
    data = summary(latencies, statuses.get(500, 0), {"statuses": statuses})
    print("  ", data)
    return data


def phase_consume(bidders, auctions):
    """消費モード: 各自のESCOで競り続け、残高が尽きるまでポイントは消費される。"""
    print("=== フェーズ4: ポイント消費入札（各自のESCO・60回） ===")
    latencies = []
    statuses = {}
    lock = threading.Lock()

    def worker(index, bidder):
        session = bidder["session"]
        auction_id = auctions[index % len(auctions)]
        for _ in range(CONSUME_ROUNDS):
            rows = db_read(
                "SELECT current_price FROM auctions WHERE id=%s", (auction_id,)
            )
            if not rows:
                return
            seen = rows[0]["current_price"]
            amount = seen + random.randint(20, 60)
            start = time.perf_counter()
            try:
                r = bid(session, auction_id, seen, amount)
                elapsed = (time.perf_counter() - start) * 1000
                with lock:
                    latencies.append(elapsed)
                    statuses[r.status_code] = statuses.get(r.status_code, 0) + 1
            except Exception as exc:
                with lock:
                    key = f"exc:{type(exc).__name__}"
                    statuses[key] = statuses.get(key, 0) + 1

    pool(bidders[:CONCURRENCY], worker, CONCURRENCY)
    data = summary(latencies, statuses.get(500, 0), {"statuses": statuses})
    print("  ", data)
    return data


def phase_topup(bidders):
    """消費モードで書き込み経路を測るため、対象20人にポイントを補充します。

    台帳にも同じ取引を残して「残高＝台帳」の不変条件を壊しません。
    """
    usernames = [b["username"] for b in bidders[:CONCURRENCY]]
    placeholders = ",".join(["%s"] * len(usernames))
    params = tuple(usernames)
    sql(
        f"UPDATE users SET point_balance=point_balance+5000 WHERE username IN ({placeholders})",
        params,
    )
    sql(
        f"""INSERT INTO wallet_transactions(user_id,transaction_type,amount,balance_after)
            SELECT id,'bonus',5000,point_balance FROM users WHERE username IN ({placeholders})""",
        params,
    )
    print("=== フェーズ3b: 消費モード用の補充（+5000pt / 20人） ===")


def phase_exhausted(bidders, auctions):
    """ポイント不足の拒否経路を実測します。

    ① 補充済みの利用者で価格を 1000pt 超まで上げ、② 新規登録ユーザー（1000pt だけ）が
    その出品へ入札することで、place_bid → change_balance → ValueError → flash の
    本来の拒否経路を実測する。
    """
    print("=== フェーズ4b: ポイント不足による入札拒否（実経路） ===")
    target = auctions[0]
    raiser = bidders[0]["session"]
    raised = 0
    for _ in range(6):
        rows = sql(
            "SELECT current_price FROM auctions WHERE id=%s", (target,), fetch=True
        )
        price = rows[0]["current_price"]
        if price > 1000:
            break
        r = raiser.post(
            u("/post_bid"),
            data={
                "art_id": str(target),
                "bid_amount": str(price + 3000),
                "seen_price": str(price),
            },
            timeout=30,
        )
        if "入札しました" in r.text:
            raised += 1
    rows = sql("SELECT current_price FROM auctions WHERE id=%s", (target,), fetch=True)
    price = rows[0]["current_price"]
    print(f"  価格专项行动: {price}pt（{raised} 回の大型入札で到達）")

    latencies = []
    accepted = 0
    rejected = 0
    server_errors = 0
    balances = []
    messages = []
    for index in range(20):
        session = new_session()
        username = f"poor{uuid.uuid4().hex[:8]}"
        sign_up(session, username, f"残高不足{index:02d}")
        rows = sql(
            "SELECT point_balance FROM users WHERE username=%s", (username,), fetch=True
        )
        balance = rows[0]["point_balance"] if rows else 0
        balances.append(balance)
        start_time = time.perf_counter()
        r = session.post(
            u("/post_bid"),
            data={
                "art_id": str(target),
                "bid_amount": str(price + 50),
                "seen_price": str(price),
            },
            timeout=30,
        )
        elapsed = (time.perf_counter() - start_time) * 1000
        latencies.append(elapsed)
        if r.status_code >= 500:
            server_errors += 1
            continue
        if "ポイントが不足" in r.text:
            rejected += 1
            if len(messages) < 2:
                marker = 'class="notice error"'
                position = r.text.find(marker)
                messages.append(
                    r.text[position + len(marker) : position + len(marker) + 60].strip()
                    if position >= 0
                    else "ポイント不足"
                )
        else:
            accepted += 1
    data = summary(
        latencies,
        server_errors,
        {
            "auction_price": price,
            "new_user_balance": balances[0] if balances else 0,
            "accepted": accepted,
            "point_rejections": rejected,
            "server_errors": server_errors,
            "sample_message": messages,
        },
    )
    print("  ", data)
    return data


def phase_browse(bidders, auctions):
    """通常操作（閲覧）の応答時間。"""
    print("=== フェーズ5: 通常操作（閲覧） ===")
    latencies = []
    paths = [u("/"), u("/?view=mypage"), u("/?view=favorites"), u("/?view=profile"), u("/points")]
    lock = threading.Lock()
    auction_id = auctions[0]

    def worker(index, bidder):
        session = bidder["session"]
        for _ in range(BROWSE_ROUNDS):
            for path in paths:
                start = time.perf_counter()
                session.get(path, allow_redirects=False, timeout=30)
                with lock:
                    latencies.append((time.perf_counter() - start) * 1000)
            start = time.perf_counter()
            session.get(u(f"/item_detail?id={auction_id}"), allow_redirects=False, timeout=30)
            with lock:
                latencies.append((time.perf_counter() - start) * 1000)

    pool(bidders[:CONCURRENCY], worker, CONCURRENCY)
    data = summary(latencies)
    print("  ", data)
    return data


def phase_settle():
    """終了確定（落札処理）と落札者への売上加算を測ります。"""
    print("=== フェーズ6: 競売終了確定 ===")
    sql("UPDATE auctions SET end_time=DATE_ADD(NOW(), INTERVAL -1 MINUTE)")
    targets = sql(
        "SELECT id FROM auctions WHERE status='active' AND end_time<=NOW()", fetch=True
    )
    # 実際の確定は一度だけ行い、時間を計測する（二重精算を避けるため）。
    os.environ.update(SERVER_ENV)
    sys.path.insert(0, os.path.join(REPO, "kakusyon"))
    os.chdir(str(REPO / "kakusyon"))
    from app.services.auction_service import close_expired_auctions

    inner_start = time.perf_counter()
    closed = close_expired_auctions()
    inner_elapsed = (time.perf_counter() - inner_start) * 1000
    print(f"  終了対象 {len(targets)} 件 / 確定処理 {inner_elapsed:.1f} ms / 確定 {closed} 件")

    # CLI も同じ処理が再実行しても二重精算にならないことを確認する。
    env = dict(os.environ)
    env.update(SERVER_ENV)
    start = time.perf_counter()
    proc = subprocess.run(
        [sys.executable, "-m", "flask", "--app", "app:create_app", "close-auctions"],
        cwd=os.path.join(REPO, "kakusyon"),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=300,
    )
    cli_elapsed = (time.perf_counter() - start) * 1000
    print(f"  CLI 再実行 {cli_elapsed:.1f} ms（起動含む）/ rc={proc.returncode}")
    print("  ", (proc.stdout or "").strip()[:200])
    if proc.returncode != 0:
        print("  stderr:", (proc.stderr or "").strip()[:400])
    return {
        "targets": len(targets),
        "settle_only_ms": round(inner_elapsed, 1),
        "closed": closed,
        "cli_rerun_ms": round(cli_elapsed, 1),
        "returncode": proc.returncode,
        "stdout": (proc.stdout or "").strip()[:200],
    }


def phase_hash_cost():
    """登録遅延の要因（パスワードハッシュ）を単体で測ります。"""
    from werkzeug.security import generate_password_hash

    samples = []
    for _ in range(20):
        start = time.perf_counter()
        generate_password_hash("Passw0rd!")
        samples.append((time.perf_counter() - start) * 1000)
    data = summary(samples)
    print("=== パスワードハッシュ（scrypt）単体コスト ===")
    print("  ", data)
    return data


def verify():
    """台帳と残高の不変条件を検証します。"""
    print("=== フェーズ7: 整合性検証 ===")
    checks = []

    def check(name, ok, detail=""):
        checks.append({"name": name, "ok": bool(ok), "detail": str(detail)})
        print(("  PASS  " if ok else "  FAIL  ") + name + "  " + str(detail))

    row = sql("SELECT COUNT(*) AS c FROM users WHERE point_balance < 0", fetch=True)
    check("残高が負にならない", row[0]["c"] == 0, row[0]["c"])

    row = sql(
        """SELECT COUNT(*) AS c FROM (
             SELECT u.id FROM users u LEFT JOIN (
               SELECT user_id, balance_after FROM wallet_transactions w1
               WHERE w1.id=(SELECT MAX(id) FROM wallet_transactions w2 WHERE w2.user_id=w1.user_id)
             ) t ON t.user_id=u.id
             WHERE COALESCE(t.balance_after,0) <> u.point_balance) x""",
        fetch=True,
    )
    check("残高が最新台帳の balance_after と一致", row[0]["c"] == 0, row[0]["c"])

    row = sql(
        """SELECT (SELECT COALESCE(SUM(amount),0) FROM wallet_transactions) AS ledger,
                  (SELECT COALESCE(SUM(point_balance),0) FROM users) AS wallets""",
        fetch=True,
    )
    check("台帳合計と残高合計が一致", row[0]["ledger"] == row[0]["wallets"], row[0])

    row = sql(
        """SELECT COUNT(*) AS c FROM auctions a
           WHERE a.status='active' AND a.winner_id IS NOT NULL
             AND a.current_price <> (SELECT MAX(b.bid_amount) FROM bids b
                                     WHERE b.auction_id=a.id AND b.bid_status='accepted')""",
        fetch=True,
    )
    check("現在価格が最高入札額と一致", row[0]["c"] == 0, row[0]["c"])

    row = sql(
        """SELECT COUNT(*) AS c FROM bids b JOIN auctions a ON a.id=b.auction_id
           WHERE b.bid_status='accepted' AND b.bid_amount <= a.start_price""",
        fetch=True,
    )
    check("入札額が開始価格を超えていない", row[0]["c"] == 0, row[0]["c"])

    row = sql(
        """SELECT COUNT(*) AS c FROM auctions a WHERE a.status='ended' AND a.winner_id IS NOT NULL
             AND a.final_price <> a.current_price""",
        fetch=True,
    )
    check("終了時の確定額が現在価格と一致", row[0]["c"] == 0, row[0]["c"])

    row = sql(
        """SELECT COUNT(*) AS c FROM auctions a WHERE a.status='ended' AND a.winner_id IS NOT NULL
             AND a.winner_bid_id <> (SELECT b.id FROM bids b WHERE b.auction_id=a.id
                 AND b.bid_status='accepted' ORDER BY b.bid_amount DESC, b.id DESC LIMIT 1)""",
        fetch=True,
    )
    check("落札者の落札入札が最高入札と一致", row[0]["c"] == 0, row[0]["c"])

    breakdown = sql(
        "SELECT transaction_type, COUNT(*) AS c, SUM(amount) AS total "
        "FROM wallet_transactions GROUP BY transaction_type",
        fetch=True,
    )
    print("  台帳の内訳:", {r["transaction_type"]: (r["c"], r["total"]) for r in breakdown})

    exhausted = sql("SELECT COUNT(*) AS c FROM users WHERE point_balance < 100", fetch=True)
    check("残高が枯渇したユーザー数（ポイント消費の規模）", True, exhausted[0]["c"])

    bids = sql(
        "SELECT COUNT(*) AS c FROM bids WHERE bid_status='accepted'", fetch=True
    )
    print("  有効入札数:", bids[0]["c"])

    return checks


def main():
    before = mysql_status()
    auctions = phase_setup()
    usernames, reg = phase_register()
    login = phase_login(usernames)
    bidders = build_bidders(usernames)
    contention = phase_contention(bidders, auctions)
    phase_topup(bidders)
    consume = phase_consume(bidders, auctions)
    exhausted = phase_exhausted(bidders, auctions)
    browse = phase_browse(bidders, auctions)
    hash_cost = phase_hash_cost()
    settle = phase_settle()
    after = mysql_status()
    checks = verify()

    results = {
        "register": reg,
        "login": login,
        "contention_bid": contention,
        "consume_bid": consume,
        "exhausted_bid": exhausted,
        "browse": browse,
        "password_hash": hash_cost,
        "settle": settle,
        "mysql_delta": {
            k: int(after.get(k, 0)) - int(before.get(k, 0))
            for k in after
            if str(after.get(k, 0)).lstrip("-").isdigit()
        },
        "mysql_after": after,
        "checks": checks,
        "failed_checks": [c for c in checks if not c["ok"]],
    }
    with RESULT_PATH.open("w", encoding="utf-8") as fh:
        json.dump(results, fh, ensure_ascii=False, indent=2)

    print()
    print("=" * 70)
    print(json.dumps(results, ensure_ascii=False, indent=2))
    print("=" * 70)
    if results["failed_checks"]:
        sys.exit(1)
    print("PERF AND CONCURRENCY TEST COMPLETED")


if __name__ == "__main__":
    main()
