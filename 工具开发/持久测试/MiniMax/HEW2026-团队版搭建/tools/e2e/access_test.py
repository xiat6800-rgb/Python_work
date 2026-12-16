# -*- coding: utf-8 -*-
"""非公開リソースの直链アクセス、CSRF、認証ポリシー、連続試行制限の検証。

対象:
  - GET /drawings/<file>            … 非公開・下書きの画像の閲覧制御
  - GET /auction/<id>/state         … 非公開競売の状態の閲覧制御
  - GET /artworks/<id>/download/... … ダウンロード権限の既存の規則が変わらないこと
  - POST Without Origin              … 同一オリジンでない POST の拒否
  - POST /sign_up                    … パスワード最小長
  - POST /log_in                     … 連続失敗の制限
"""
import time
from pathlib import Path

import requests
from PIL import Image

from common import BASE, UPLOAD_FOLDER, new_username, origin_headers, sql

failures = []


def check(label, condition, detail=""):
    print(f"[{'PASS' if condition else 'FAIL'}] {label}" + (f" :: {detail}" if detail else ""))
    if not condition:
        failures.append(label)


def sign_up(username, display, password="Passw0rd!"):
    """HTTP で登録してセッションを返します。"""
    session = requests.Session()
    response = session.post(
        f"{BASE}/sign_up",
        data={
            "username": username,
            "display_name": display,
            "password": password,
            "confirmation": password,
        },
        headers=origin_headers(),
        timeout=30,
    )
    return session, response


def user_id(username):
    return sql(f"SELECT id FROM users WHERE username='{username}'").split("\t")[0]


def make_preview(name):
    """公開用プレビュー画像を用意します。"""
    folder = Path(UPLOAD_FOLDER) / "preview"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / name
    Image.new("RGB", (1024, 1024), (12, 140, 220)).save(path)
    return name


def insert_artwork(artist, title, image_name, status="listed", hidden=False):
    hidden_at = "NOW()" if hidden else "NULL"
    hidden_reason = "'テスト'" if hidden else "NULL"
    sql(
        f"""INSERT INTO artworks(artist_id,title,description,category,image_path,draw_time,status,hidden_at,hidden_reason)
            VALUES({artist},'{title}','説明','food','{image_name}','30s','{status}',{hidden_at},{hidden_reason})"""
    )
    return sql("SELECT id FROM artworks ORDER BY id DESC LIMIT 1").split("\t")[0]


def insert_auction(artwork, status="active", winner=None):
    end = "DATE_ADD(NOW(),INTERVAL 30 MINUTE)" if status == "active" else "DATE_ADD(NOW(),INTERVAL -1 MINUTE)"
    winner_value = str(winner) if winner else "NULL"
    final = "100" if winner else "NULL"
    sql(
        f"""INSERT INTO auctions(artwork_id,start_price,current_price,status,end_time,winner_id,final_price)
            VALUES({artwork},100,100,'{status}',{end},{winner_value},{final})"""
    )
    return sql("SELECT id FROM auctions ORDER BY id DESC LIMIT 1").split("\t")[0]


stamp = str(int(time.time()))
artist_name = new_username("ac")
artist_session, artist_response = sign_up(artist_name, "非公開 作者")
check("artist signed up", "復旧コードを保管してください" in artist_response.text)
artist_id = user_id(artist_name)

other_name = new_username("ao")
other_session, _ = sign_up(other_name, "一般利用者")
other_id = user_id(other_name)

winner_name = new_username("aw")
winner_session, _ = sign_up(winner_name, "落札者")
winner_id = user_id(winner_name)

admin_name = new_username("aa")
admin_session, _ = sign_up(admin_name, "管理者")
admin_id = user_id(admin_name)
sql(f"UPDATE users SET role='admin' WHERE id={admin_id}")

# --- 非公開作品のリソース ---------------------------------------------------
hidden_image = make_preview(f"access_hidden_{stamp}.png")
hidden_artwork = insert_artwork(artist_id, "非公開アクセス試験", hidden_image, hidden=True)
hidden_auction = insert_auction(hidden_artwork, status="ended", winner=winner_id)
public_image = make_preview(f"access_public_{stamp}.png")
public_artwork = insert_artwork(artist_id, "公開アクセス試験", public_image)
public_auction = insert_auction(public_artwork)

anonymous = requests.Session()

response = anonymous.get(f"{BASE}/drawings/{hidden_image}", timeout=30)
check("anonymous cannot read a hidden preview", response.status_code == 404, response.status_code)

response = other_session.get(f"{BASE}/drawings/{hidden_image}", timeout=30)
check("ordinary user cannot read a hidden preview", response.status_code == 404, response.status_code)

response = artist_session.get(f"{BASE}/drawings/{hidden_image}", timeout=30)
check("author can read the hidden preview", response.status_code == 200, response.status_code)

response = winner_session.get(f"{BASE}/drawings/{hidden_image}", timeout=30)
check("winner can read the hidden preview", response.status_code == 200, response.status_code)

response = admin_session.get(f"{BASE}/drawings/{hidden_image}", timeout=30)
check("admin can read the hidden preview", response.status_code == 200, response.status_code)

response = anonymous.get(f"{BASE}/auction/{hidden_auction}/state", timeout=30)
check("anonymous cannot read a hidden auction state", response.status_code == 404, response.status_code)

response = artist_session.get(f"{BASE}/auction/{hidden_auction}/state", timeout=30)
check("author can read the hidden auction state", response.status_code == 200, response.status_code)

response = winner_session.get(f"{BASE}/auction/{hidden_auction}/state", timeout=30)
check("winner can read the hidden auction state", response.status_code == 200, response.status_code)

response = admin_session.get(f"{BASE}/auction/{hidden_auction}/state", timeout=30)
check("admin can read the hidden auction state", response.status_code == 200, response.status_code)

response = other_session.get(f"{BASE}/auction/{hidden_auction}/state", timeout=30)
check("ordinary user cannot read a hidden auction state", response.status_code == 404, response.status_code)

# --- 公開作品と下書きは今までどおり ------------------------------------------
response = anonymous.get(f"{BASE}/drawings/{public_image}", timeout=30)
check("public preview is still readable", response.status_code == 200, response.status_code)

response = anonymous.get(f"{BASE}/auction/{public_auction}/state", timeout=30)
check("public auction state is still readable", response.status_code == 200, response.status_code)

draft_image = make_preview(f"access_draft_{stamp}.png")
draft_artwork = insert_artwork(artist_id, "下書き試験", draft_image, status="draft")
response = artist_session.get(f"{BASE}/drawings/{draft_image}", timeout=30)
check("author can read the draft preview", response.status_code == 200, response.status_code)
response = other_session.get(f"{BASE}/drawings/{draft_image}", timeout=30)
check("ordinary user cannot read the draft preview", response.status_code == 404, response.status_code)

response = anonymous.get(f"{BASE}/artworks/{public_artwork}/download/png", timeout=30)
check("anonymous download is refused", response.status_code == 403, response.status_code)

# --- 公開へ戻すと通常の公開アクセスが回復する --------------------------------
sql(
    f"UPDATE artworks SET hidden_at=NULL,hidden_reason=NULL WHERE id={hidden_artwork}"
)
response = anonymous.get(f"{BASE}/drawings/{hidden_image}", timeout=30)
check("restored artwork is public again", response.status_code == 200, response.status_code)

response = anonymous.get(f"{BASE}/auction/{hidden_auction}/state", timeout=30)
check("restored auction state is public again", response.status_code == 200, response.status_code)

# --- CSRF: Origin / Sec-Fetch-Site の無い POST は拒否 --------------------------
response = requests.post(
    f"{BASE}/sign_up",
    data={"username": new_username("ax"), "display_name": "x", "password": "Passw0rd!",
          "confirmation": "Passw0rd!"},
    timeout=30,
)
check("POST without origin headers is refused", response.status_code == 403, response.status_code)

response = requests.post(
    f"{BASE}/sign_up",
    data={"username": new_username("ay"), "display_name": "x", "password": "Passw0rd!",
          "confirmation": "Passw0rd!"},
    headers=origin_headers(),
    timeout=30,
)
check("POST with a same-origin header is accepted", response.status_code != 403, response.status_code)

# --- パスワードの最小長 -------------------------------------------------------
short_name = new_username("ap")
response = requests.post(
    f"{BASE}/sign_up",
    data={"username": short_name, "display_name": "短いパスワード", "password": "Pass1",
          "confirmation": "Pass1"},
    headers=origin_headers(),
    timeout=30,
)
check("short password is refused", "8文字以上" in response.text, response.status_code)

long_name = new_username("aq")
response = requests.post(
    f"{BASE}/sign_up",
    data={"username": long_name, "display_name": "8文字のパスワード", "password": "Passw0rd",
          "confirmation": "Passw0rd"},
    headers=origin_headers(),
    timeout=30,
)
check("eight character password is accepted", "復旧コードを保管してください" in response.text,
      response.status_code)

# --- 連続試行の制限 -----------------------------------------------------------
probe_name = new_username("ar")
messages = []
for _ in range(6):
    response = requests.post(
        f"{BASE}/log_in",
        data={"username": probe_name, "password": "wrong-password"},
        headers=origin_headers(),
        timeout=30,
    )
    messages.append(response.text)
check("repeated failures are rate limited", "試行回数が多すぎます" in messages[-1],
      messages[-1][:120].replace("\n", " "))
check("rate limit does not leak the password", "wrong-password" not in messages[-1])

ok_name = new_username("as")
ok_session, _ = sign_up(ok_name, "連続ログイン")
for index in range(4):
    response = requests.post(
        f"{BASE}/log_in",
        data={"username": ok_name, "password": "Passw0rd!"},
        headers=origin_headers(),
        timeout=30,
    )
    check(f"successful login is not rate limited ({index + 1})",
          "試行回数が多すぎます" not in response.text, response.status_code)

print()
print("=" * 60)
if failures:
    print(f"FAILED {len(failures)}: " + "; ".join(failures))
    raise SystemExit(1)
print("ALL ACCESS CONTROL CHECKS PASSED")
