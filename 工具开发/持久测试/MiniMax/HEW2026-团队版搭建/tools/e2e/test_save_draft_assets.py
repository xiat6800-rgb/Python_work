# -*- coding: utf-8 -*-
"""save_draft_assets / update_draft_metadata の同値書き戻し不具合の再現テスト。

UPDATE の影響行数（MySQL は「実際に値が変わった行」）で存在判定すると、
同じ値を書き戻しただけで健全な作品でも ValueError になる。
"""
import os
import sys
from pathlib import Path
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import REPO_ROOT

REPO = str(REPO_ROOT)
sys.path.insert(0, os.path.join(REPO, "kakusyon"))
os.chdir(os.path.join(REPO, "kakusyon"))

from dotenv import load_dotenv

load_dotenv(os.path.join(REPO, ".env"))

from app.common import connect_sql
from app.services import artwork_service

failures = []


def check(name, ok, detail=""):
    print(("PASS  " if ok else "FAIL  ") + name + ("  " + detail if detail else ""))
    if not ok:
        failures.append(name)


conn = connect_sql()
try:
    cur = conn.cursor(dictionary=True)
    cur.execute("SELECT id FROM users WHERE is_active ORDER BY id DESC LIMIT 1")
    user = cur.fetchone()["id"]

    # --- 1) 配信下書き経路：先に image_path を書き、続けて save_draft_assets ---
    aid = artwork_service.create_draft(cur, user, "わたしの作品", "food", "60s")
    key = "probe_" + uuid.uuid4().hex[:12]
    cur.execute(
        """UPDATE artworks SET image_path=%s,category=%s
           WHERE id=%s AND artist_id=%s AND status='draft'""",
        (key + ".png", "food", aid, user),
    )
    try:
        artwork_service.save_draft_assets(cur, aid, user, key + ".png", "probe-drawing-1")
        check("same-value image_path write still succeeds", True)
    except ValueError as exc:
        check("same-value image_path write still succeeds", False, f"ValueError: {exc}")

    # --- 2) 出品情報更新：同じ値を再送しても通る ---
    cur.execute(
        "UPDATE artworks SET title=%s,description=%s WHERE id=%s",
        ("同じタイトル", "同じ説明", aid),
    )
    try:
        artwork_service.update_draft_metadata(cur, aid, user, "同じタイトル", "同じ説明")
        check("same-value metadata update still succeeds", True)
    except ValueError as exc:
        check("same-value metadata update still succeeds", False, f"ValueError: {exc}")

    # --- 3) 存在しない作品の判定は従来どおり失敗する ---
    try:
        artwork_service.save_draft_assets(cur, 99999999, user, key + ".png", "probe-drawing-2")
        check("missing artwork is still rejected", False, "no error raised")
    except ValueError:
        check("missing artwork is still rejected", True)
finally:
    conn.rollback()
    conn.close()

print()
if failures:
    print("FAILED " + str(len(failures)) + ": " + "; ".join(failures))
    sys.exit(1)
print("ALL SERVICE CHECKS PASSED")
