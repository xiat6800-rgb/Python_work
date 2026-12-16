# -*- coding: utf-8 -*-
"""関数名・配置の整備で移動・追加した画面と経路の動作確認。

対象:
  - GET  /account            : show_account
  - GET  /?view=profile      : show_account への委譲
  - POST /profile            : update_display_name
  - POST /profile/recovery   : regenerate_recovery_code
  - GET  /draw/listing       : show_listing_form
  - POST /auction/<id>/relist: relist_artwork
  - GET  /artworks/<id>/download/png : download_artwork_asset
"""
import io
import json
import os
import sys
from pathlib import Path
import time
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import REPO_ROOT

REPO = str(REPO_ROOT)
sys.path.insert(0, os.path.join(REPO, "kakusyon"))
os.chdir(os.path.join(REPO, "kakusyon"))

from dotenv import load_dotenv

load_dotenv(os.path.join(REPO, ".env"))

from PIL import Image

from app import create_app

app = create_app()
client = app.test_client()

failures = []


def post(path, **kwargs):
    """同一オリジンとして POST します（サーバーは Origin 無しの POST を拒否します）。"""
    headers = dict(kwargs.pop("headers", {}) or {})
    headers.setdefault("Origin", "http://localhost")
    return client.post(path, headers=headers, **kwargs)


def check(name, ok, detail=""):
    print(("PASS  " if ok else "FAIL  ") + name + ("  " + str(detail) if detail else ""))
    if not ok:
        failures.append(name)


def png_bytes():
    image = Image.new("RGBA", (1024, 1024), (34, 102, 204, 255))
    buf = io.BytesIO()
    image.save(buf, format="PNG")
    buf.seek(0)
    return buf


USERNAME = "align" + uuid.uuid4().hex[:8]

# --- 登録 ---------------------------------------------------------------
r = post(
    "/sign_up",
    data={
        "username": USERNAME,
        "password": "Passw0rd!",
        "confirmation": "Passw0rd!",
        "display_name": "整列テスト",
    },
)
check("register creates the account", r.status_code == 200, r.status_code)

# --- show_account -------------------------------------------------------
r = client.get("/account")
check("GET /account shows the account screen", r.status_code == 200, r.status_code)
check("account screen has the profile heading", "プロフィール設定" in r.get_data(as_text=True))

r = client.get("/?view=profile")
body = r.get_data(as_text=True)
check(
    "index view=profile reaches the account screen",
    r.status_code == 200 and "プロフィール設定" in body,
    r.status_code,
)

# --- update_display_name ------------------------------------------------
r = post("/profile", data={"display_name": "整列テスト改名"})
check("update_display_name redirects", r.status_code in (302, 303), r.status_code)
r = client.get("/account")
check("the new display name is shown", "整列テスト改名" in r.get_data(as_text=True))

# --- regenerate_recovery_code -------------------------------------------
r = post("/profile/recovery", data={"password": "Passw0rd!"})
text = r.get_data(as_text=True)
check("regenerate_recovery_code returns a code", r.status_code == 200 and "<code>" in text, r.status_code)

# --- show_listing_form --------------------------------------------------
r = client.get("/draw/listing")
check("GET /draw/listing renders", r.status_code == 200, r.status_code)

# --- 描画 → 正式保存 → 出品 → 取消 → 再出品 ------------------------------
client.get("/draw/setup")
r = client.get("/draw/start?mode=simple&theme=food&time=short")
check("draw start redirects to the canvas", r.status_code == 302, r.status_code)
canvas_url = r.headers.get("Location", "")
drawing_id = ""
if "drawing=" in canvas_url:
    drawing_id = canvas_url.split("drawing=")[1].split("&")[0]
check("drawing id is issued", bool(drawing_id), canvas_url)

r = post("/draw/freeze", data={"drawing": drawing_id})
check("freeze accepts the drawing", r.status_code == 200, r.status_code)

layer = png_bytes()
r = post(
    "/draw/save",
    data={
        "drawing": drawing_id,
        "image": (png_bytes(), "image.png"),
        "layer": (layer, "layer-1.png"),
        "metadata": json.dumps([{"visible": True, "opacity": 1, "name": "L1"}]),
    },
    content_type="multipart/form-data",
)
check("formal save succeeds", r.status_code == 200, r.get_data(as_text=True)[:200])

r = client.get("/draw/complete?drawing=" + drawing_id)
check("show_draft renders the saved draft", r.status_code == 200, r.status_code)

r = post(
    "/post_art",
    data={
        "drawing_id": drawing_id,
        "title": "整列試験作品",
        "price": "1000",
        "minutes": "10",
        "description": "関数名の整備確認。",
    },
)
check("publish_auction accepts the listing", r.status_code == 200, r.status_code)
payload = r.get_json() or {}
redirect = payload.get("redirect", "")
auction_id = redirect.split("/item_detail?id=")[-1] if "item_detail" in redirect else ""
check("auction id is returned", bool(auction_id), redirect)

# --- download_artwork_asset --------------------------------------------
with app.app_context():
    from app.common import transaction

    with transaction() as cur:
        cur.execute(
            """SELECT a.id FROM artworks a JOIN drawing_files d ON d.artwork_id=a.id
               JOIN auctions au ON au.artwork_id=a.id WHERE au.id=%s""",
            (auction_id,),
        )
        row = cur.fetchone()
        artwork_id = row["id"] if row else 0
check("artwork id is resolved", bool(artwork_id), artwork_id)

r = client.get(f"/artworks/{artwork_id}/download/png")
check("download_artwork_asset returns the original PNG", r.status_code == 200, r.status_code)

# --- cancel → relist ----------------------------------------------------
r = post(f"/auction/{auction_id}/cancel")
check("own cancellation succeeds", r.status_code in (302, 303), r.status_code)

r = post(f"/auction/{auction_id}/relist", data={"price": "2000", "minutes": "10"})
check("relist_artwork accepts the request", r.status_code in (302, 303), r.status_code)
location = r.headers.get("Location", "")
new_auction = location.split("/item_detail?id=")[-1] if "item_detail" in location else ""
check("a new auction is created", bool(new_auction) and new_auction != auction_id, location)

with app.app_context():
    from app.common import transaction

    with transaction() as cur:
        cur.execute(
            "SELECT COUNT(*) AS total FROM auctions WHERE artwork_id=%s", (artwork_id,)
        )
        total = cur.fetchone()["total"]
check("the relisted auction is stored", total >= 2, total)

print()
print("=" * 60)
if failures:
    print("FAILED %d: %s" % (len(failures), "; ".join(failures)))
    sys.exit(1)
print("ALL ALIGNMENT CHECKS PASSED")
