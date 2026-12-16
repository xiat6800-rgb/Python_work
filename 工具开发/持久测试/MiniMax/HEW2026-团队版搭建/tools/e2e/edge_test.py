# -*- coding: utf-8 -*-
"""最小回帰集合の补充検証。

静的審閲（`docs/Kimi改进1.md` §4.1）が求めた最小回帰集合のうち、
既存スイートで未カバーだった項目をここにまとめます。

  - 認証: 復旧コードは1回だけ使える／再発行すると古いコードは無効
  - 入札: 自分の作品への入札は不可、終了後の入札は不可
  - ファイルアップロード: 非PNG・寸法違い・サイズ超過は拒否
  - 取消の二重実行: 返金が二重にならない
  - 並行入札: 残高が負にならず、台帳合計と残高合計が一致する
"""

import io
import json
import re
import threading
import time

import requests
from PIL import Image

from common import BASE, new_username, origin_headers, sql

failures = []


def check(label, condition, detail=""):
    print(f"[{'PASS' if condition else 'FAIL'}] {label}" + (f" :: {detail}" if detail else ""))
    if not condition:
        failures.append(label)


def sign_up(prefix="eg"):
    """登録して (セッション, 復旧コード) を返します。"""
    username = new_username(prefix)
    session = requests.Session()
    response = session.post(
        f"{BASE}/sign_up",
        data={
            "username": username,
            "display_name": prefix,
            "password": "Passw0rd!",
            "confirmation": "Passw0rd!",
        },
        headers=origin_headers(),
        timeout=30,
    )
    match = re.search(r"<code>([^<]+)</code>", response.text)
    return username, session, (match.group(1).strip() if match else "")


def user_id(username):
    return sql(f"SELECT id FROM users WHERE username='{username}'").split("\t")[0]


def balance(username):
    return int(sql(f"SELECT point_balance FROM users WHERE username='{username}'").strip() or 0)


def ledger_total(user_ids):
    """指定した利用者の台帳合計を返します。"""
    if not user_ids:
        return 0
    marks = ",".join(["%s"] * len(user_ids))
    row = sql(
        f"SELECT COALESCE(SUM(amount),0) FROM wallet_transactions WHERE user_id IN ({marks})",
        *user_ids,
    )
    return int(row.strip() or 0)


def make_auction(artist_id, title, start_price=100, minutes=30, status="active"):
    sql(
        f"""INSERT INTO artworks(artist_id,title,description,category,image_path,draw_time,status)
            VALUES({artist_id},'{title}','説明','food','edge_{title}.png','30s','listed')"""
    )
    artwork = sql("SELECT id FROM artworks ORDER BY id DESC LIMIT 1").split("\t")[0]
    sql(
        f"""INSERT INTO auctions(artwork_id,start_price,current_price,status,end_time)
            VALUES({artwork},{start_price},{start_price},'{status}',
            DATE_ADD(NOW(),INTERVAL {minutes} MINUTE))"""
    )
    auction = sql("SELECT id FROM auctions ORDER BY id DESC LIMIT 1").split("\t")[0]
    return artwork, auction


def png_bytes(size=(1024, 1024)):
    buffer = io.BytesIO()
    Image.new("RGBA", size, (34, 102, 204, 255)).save(buffer, format="PNG")
    buffer.seek(0)
    return buffer.getvalue()


# --- 1) 復旧コードは1回だけ使える -------------------------------------------
name1, session1, code1 = sign_up("er")
check("recovery code is issued", bool(code1), code1)
response = requests.post(
    f"{BASE}/recover",
    data={"username": name1, "code": code1, "password": "NewPassw0rd!"},
    headers=origin_headers(),
    timeout=30,
    allow_redirects=False,
)
check("recovery code can be used once", response.status_code in (302, 303), response.status_code)
response = requests.post(
    f"{BASE}/recover",
    data={"username": name1, "code": code1, "password": "OtherPassw0rd!"},
    headers=origin_headers(),
    timeout=30,
    allow_redirects=False,
)
check("the same recovery code cannot be reused", response.status_code == 400, response.status_code)

# --- 2) 再発行すると古いコードは無効になる -----------------------------------
name2, session2, code2 = sign_up("eg")
response = session2.post(
    f"{BASE}/log_in",
    data={"username": name2, "password": "Passw0rd!"},
    headers=origin_headers(),
    timeout=30,
    allow_redirects=False,
)
check("login for the reissue scenario", response.status_code in (302, 303), response.status_code)
response = session2.post(
    f"{BASE}/profile/recovery",
    data={"password": "Passw0rd!"},
    headers=origin_headers(),
    timeout=30,
)
match = re.search(r"<code>([^<]+)</code>", response.text)
code3 = match.group(1).strip() if match else ""
check("a new recovery code is issued", bool(code3), code3)
response = requests.post(
    f"{BASE}/recover",
    data={"username": name2, "code": code2, "password": "NewPassw0rd!"},
    headers=origin_headers(),
    timeout=30,
    allow_redirects=False,
)
check("the old code is invalid after reissue", response.status_code == 400, response.status_code)
response = requests.post(
    f"{BASE}/recover",
    data={"username": name2, "code": code3, "password": "NewPassw0rd!"},
    headers=origin_headers(),
    timeout=30,
    allow_redirects=False,
)
check("the new code works", response.status_code in (302, 303), response.status_code)

# --- 3) 自分の作品には入札できない -------------------------------------------
artist_name, artist_session, _ = sign_up("ea")
bidder_name, bidder_session, _ = sign_up("eb")
_, auction = make_auction(user_id(artist_name), "edge_self")
response = bidder_session.post(
    f"{BASE}/post_bid",
    data={"art_id": auction, "bid_amount": "200", "seen_price": "100"},
    headers=origin_headers(),
    timeout=30,
)
check("another user can bid", "入札しました。" in response.text, response.status_code)
response = artist_session.post(
    f"{BASE}/post_bid",
    data={"art_id": auction, "bid_amount": "300", "seen_price": "200"},
    headers=origin_headers(),
    timeout=30,
)
check("own artwork cannot be bid", "自分の作品には入札できません。" in response.text,
      response.status_code)

# --- 4) 終了後の入札は受け付けない -------------------------------------------
_, ended_auction = make_auction(user_id(artist_name), "edge_ended", minutes=-1)
response = bidder_session.post(
    f"{BASE}/post_bid",
    data={"art_id": ended_auction, "bid_amount": "200", "seen_price": "100"},
    headers=origin_headers(),
    timeout=30,
)
check("ended auction rejects bids", "入札受付は終了しました。" in response.text, response.status_code)

# --- 5) アップロードの検証 ---------------------------------------------------
upload_name, upload_session, _ = sign_up("eu")
response = upload_session.get(
    f"{BASE}/draw/start?mode=simple&theme=food&time=short",
    headers=origin_headers(),
    timeout=30,
    allow_redirects=False,
)
location = response.headers.get("Location", "")
drawing = location.split("drawing=")[-1].split("&")[0] if "drawing=" in location else ""
check("drawing id is issued for the upload test", bool(drawing), location)


def save_with(image_bytes, filename="image.png"):
    return upload_session.post(
        f"{BASE}/draw/save",
        data={"drawing": drawing, "metadata": json.dumps([])},
        files={"image": (filename, image_bytes, "image/png")},
        headers=origin_headers(),
        timeout=60,
    )


response = save_with(b"this is not a png")
check("non PNG upload is refused", response.status_code == 400
      and "PNG" in response.text, response.text[:120])

response = save_with(png_bytes((512, 512)))
check("wrong size PNG is refused", response.status_code == 400
      and "1024" in response.text, response.text[:120])

response = save_with(b"x" * (6 * 1024 * 1024))
check("oversized upload is refused", response.status_code == 400
      and "5MiB" in response.text, response.text[:120])

# --- 6) 取消を2回行っても返金は2重にならない ---------------------------------
# 出品者本人の取消は入札前に限られるため、返還の経路は管理者取消で確認します。
cancel_artist, cancel_artist_session, _ = sign_up("ec")
cancel_bidder, cancel_bidder_session, _ = sign_up("ed")
admin_name, admin_session, _ = sign_up("em")
sql(f"UPDATE users SET role='admin' WHERE id={user_id(admin_name)}")
_, cancel_auction = make_auction(user_id(cancel_artist), "edge_cancel")
cancel_bidder_session.post(
    f"{BASE}/post_bid",
    data={"art_id": cancel_auction, "bid_amount": "300", "seen_price": "100"},
    headers=origin_headers(),
    timeout=30,
)
locked = balance(cancel_bidder)
response = admin_session.post(
    f"{BASE}/admin/auction/{cancel_auction}/cancel",
    data={"reason": "境界試験"},
    headers=origin_headers(),
    timeout=30,
)
after_first = balance(cancel_bidder)
check("admin cancel refunds the locked points", after_first > locked, f"{locked} -> {after_first}")
response = admin_session.post(
    f"{BASE}/admin/auction/{cancel_auction}/cancel",
    data={"reason": "境界試験（2回目）"},
    headers=origin_headers(),
    timeout=30,
)
after_second = balance(cancel_bidder)
check("cancelling twice does not refund twice", after_second == after_first,
      f"{after_first} -> {after_second}")

# --- 7) 並行入札でも残高と台帳が一致する -------------------------------------
race_artist, _, _ = sign_up("er2")
_, race_auction = make_auction(user_id(race_artist), "edge_race")
racers = []
for index in range(5):
    name, session, _ = sign_up("er3")
    racers.append((name, session))
results = []
lock = threading.Lock()


def bid(session, amount):
    response = session.post(
        f"{BASE}/post_bid",
        data={"art_id": race_auction, "bid_amount": str(amount), "seen_price": "100"},
        headers=origin_headers(),
        timeout=30,
    )
    with lock:
        results.append(response.text)


threads = [
    threading.Thread(target=bid, args=(session, 200 + index * 10))
    for index, (_, session) in enumerate(racers)
]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
accepted = sum(1 for text in results if "入札しました。" in text)
check("parallel bids are processed", accepted >= 1, f"accepted={accepted}")
balances = [balance(name) for name, _ in racers]
check("no balance goes negative", all(value >= 0 for value in balances), balances)
racer_ids = [user_id(name) for name, _ in racers]
check("ledger total matches balance total", ledger_total(racer_ids) == sum(balances),
      f"ledger={ledger_total(racer_ids)} balances={sum(balances)}")

# --- 8) 終了確定を2回行っても二重精算にならない --------------------------------
settle_artist, _, _ = sign_up("es")
settle_bidder, settle_bidder_session, _ = sign_up("et")
_, settle_auction = make_auction(user_id(settle_artist), "edge_settle")
settle_bidder_session.post(
    f"{BASE}/post_bid",
    data={"art_id": settle_auction, "bid_amount": "300", "seen_price": "100"},
    headers=origin_headers(),
    timeout=30,
)
locked = balance(settle_bidder)
seller_before = balance(settle_artist)
sql(
    f"UPDATE auctions SET end_time=DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE id={settle_auction}"
)
settle_bidder_session.get(f"{BASE}/item_detail?id={settle_auction}", timeout=30)
after_first = balance(settle_artist)
settle_bidder_session.get(f"{BASE}/item_detail?id={settle_auction}", timeout=30)
after_second = balance(settle_artist)
check("bid points are locked at bid time", locked == 700, locked)
check("settlement pays the seller once", after_first == seller_before + 300,
      f"{seller_before} -> {after_first}")
check("settlement is not repeated", after_second == after_first, f"{after_first} -> {after_second}")

# --- 9) 復旧コードの連続試行は制限される -------------------------------------
probe = new_username("eu2")
messages = []
for _ in range(6):
    response = requests.post(
        f"{BASE}/recover",
        data={"username": probe, "code": "00000000", "password": "Passw0rd!"},
        headers=origin_headers(),
        timeout=30,
    )
    messages.append(response.text)
check("repeated recovery attempts are rate limited", "試行回数が多すぎます" in messages[-1],
      messages[-1][:80].replace("\n", " "))
check("recovery failures do not leak the code", "00000000" not in messages[-1])

print()
print("=" * 60)
if failures:
    print(f"FAILED {len(failures)}: " + "; ".join(failures))
    raise SystemExit(1)
print("ALL EDGE CASE CHECKS PASSED")
