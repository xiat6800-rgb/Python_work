"""実ブラウザ検証: 管理者による出品取り消し・作品の非公開／公開復帰・コメント監査。"""
import sys
import time

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from common import BASE, RESULT_DIR, UPLOAD_FOLDER, result_path, sql

STAMP = str(int(time.time()) % 100000000)
ADMIN = "adm" + STAMP
VISITOR = "vis" + STAMP
failures = []


def check(label, condition, detail=""):
    print(f"[{'PASS' if condition else 'FAIL'}] {label}" + (f" :: {detail}" if detail else ""))
    if not condition:
        failures.append(label)




def sign_up(driver, wait, username, display):
    driver.get(f"{BASE}/signup_page")
    wait.until(EC.presence_of_element_located((By.NAME, "username")))
    driver.find_element(By.NAME, "username").send_keys(username)
    driver.find_element(By.NAME, "display_name").send_keys(display)
    driver.find_element(By.NAME, "password").send_keys("Passw0rd!")
    driver.find_element(By.NAME, "confirmation").send_keys("Passw0rd!")
    driver.find_element(By.CSS_SELECTOR, "form.auth-form button[type=submit]").click()
    time.sleep(1.5)
    if "復旧コードを保管してください" not in driver.page_source:
        driver.get(f"{BASE}/login_page")
        wait.until(EC.presence_of_element_located((By.NAME, "username")))
        driver.find_element(By.NAME, "username").send_keys(username)
        driver.find_element(By.NAME, "password").send_keys("Passw0rd!")
        driver.find_element(By.CSS_SELECTOR, "form.auth-form button[type=submit]").click()
        time.sleep(1.5)


options = Options()
for arg in ["--headless=new", "--window-size=1400,1000", "--disable-gpu",
             "--no-sandbox", "--disable-dev-shm-usage"]:
    options.add_argument(arg)

admin = webdriver.Chrome(options=options)
visitor = webdriver.Chrome(options=options)
wait_a = WebDriverWait(admin, 25)
wait_v = WebDriverWait(visitor, 25)

try:
    # --- ユーザーと管理権限を用意 ------------------------------------------
    sign_up(admin, wait_a, ADMIN, "管理者")
    sign_up(visitor, wait_v, VISITOR, "一般ユーザー")
    sql(f"UPDATE users SET role='admin' WHERE username='{ADMIN}'")
    sql(f"UPDATE users SET point_balance=5000 WHERE username='{VISITOR}'")

    # 出品と入札を用意する
    sql("INSERT INTO artworks(artist_id,title,description,category,image_path,draw_time,status) "
        "SELECT id,'管理試験作品','説明','food','admin.png','30s','listed' FROM users WHERE username='artist01'")
    sql("INSERT INTO auctions(artwork_id,start_price,current_price,end_time) "
        "SELECT id,1000,1000,DATE_ADD(NOW(),INTERVAL 30 MINUTE) FROM artworks "
        "WHERE title='管理試験作品' ORDER BY id DESC LIMIT 1")
    row = sql("SELECT a.id,art.id FROM auctions a JOIN artworks art ON art.id=a.artwork_id "
              "WHERE art.title='管理試験作品' ORDER BY a.id DESC LIMIT 1")
    auction_id, artwork_id = row.split("\t")
    visitor_id = sql(f"SELECT id FROM users WHERE username='{VISITOR}'")
    sql(f"INSERT INTO bids(auction_id,bidder_id,bid_amount,is_auto_bid) VALUES({auction_id},{visitor_id},1500,0)")
    sql(f"UPDATE auctions SET current_price=1500,winner_id={visitor_id} WHERE id={auction_id}")
    sql(f"UPDATE users SET point_balance=3500 WHERE username='{VISITOR}'")
    check("auction with a bid prepared", auction_id.isdigit(), row)

    # --- 一般ユーザーは管理画面へ入れない --------------------------------------
    visitor.get(f"{BASE}/admin")
    time.sleep(1.5)
    check("normal user is rejected", "403" in visitor.page_source or "Forbidden" in visitor.page_source,
          visitor.title)

    # --- 管理者は管理画面を見られる -----------------------------------------
    admin.get(f"{BASE}/admin")
    wait_a.until(EC.presence_of_element_located((By.TAG_NAME, "body")))
    check("admin dashboard is visible", "開催中の出品" in admin.page_source, admin.title)
    check("admin dashboard lists the auction", "管理試験作品" in admin.page_source, "not listed")

    # --- 理由なしの取消は拒否 -------------------------------------------------
    admin.execute_script(f"""
      const form = document.querySelector("form[action='/admin/auction/{auction_id}/cancel']");
      form.querySelector('input[name=reason]').removeAttribute('required');
      form.querySelector('input[name=reason]').value = '';
    """)
    admin.find_element(By.CSS_SELECTOR, f"form[action='/admin/auction/{auction_id}/cancel'] button").click()
    time.sleep(2.0)
    check("cancel without a reason is rejected", "理由が必要です" in admin.page_source, "no rejection")
    status = sql(f"SELECT status FROM auctions WHERE id={auction_id}")
    check("auction is still active", status.strip() == "active", f"status={status}")

    # --- 理由付きの取り消し --------------------------------------------------
    admin.get(f"{BASE}/admin")
    wait_a.until(EC.presence_of_element_located((By.TAG_NAME, "body")))
    reason_input = admin.find_element(
        By.CSS_SELECTOR, f"form[action='/admin/auction/{auction_id}/cancel'] input[name=reason]")
    reason_input.send_keys("内容に問題があるため取り消します")
    admin.find_element(By.CSS_SELECTOR, f"form[action='/admin/auction/{auction_id}/cancel'] button").click()
    time.sleep(2.0)
    row = sql(f"SELECT status,closed_reason,cancel_reason FROM auctions WHERE id={auction_id}")
    check("auction cancelled by admin", row.startswith("cancelled"), f"row={row}")
    check("cancel reason is stored", "内容に問題" in row, f"row={row}")
    balance = sql(f"SELECT point_balance FROM users WHERE username='{VISITOR}'")
    check("unreturned points are refunded", balance.strip() == "5000", f"balance={balance}")

    # --- 作品の非公開化 ------------------------------------------------------
    admin.get(f"{BASE}/admin")
    wait_a.until(EC.presence_of_element_located((By.TAG_NAME, "body")))
    hide_input = admin.find_element(
        By.CSS_SELECTOR, f"form[action='/admin/artwork/{artwork_id}/hide'] input[name=reason]")
    hide_input.send_keys("違反行為のため非公開")
    admin.find_element(By.CSS_SELECTOR, f"form[action='/admin/artwork/{artwork_id}/hide'] button").click()
    time.sleep(2.0)
    row = sql(f"SELECT hidden_at,hidden_reason FROM artworks WHERE id={artwork_id}")
    check("artwork is hidden", row.split("\t")[0].strip() != "", f"row={row}")
    check("hide reason is stored", "違反行為" in row, f"row={row}")

    # 一般ユーザーには見えない（作者でも落札者でもない第三者で確認する）
    stranger = webdriver.Chrome(options=options)
    wait_s = WebDriverWait(stranger, 25)
    sign_up(stranger, wait_s, "str" + STAMP, "無関係な閲覧者")
    stranger.get(f"{BASE}/item_detail?id={auction_id}")
    time.sleep(1.5)
    check("hidden artwork is not visible to a normal user",
          "管理試験作品" not in stranger.page_source, stranger.title)

    # 落札者は閲覧できる
    visitor.get(f"{BASE}/item_detail?id={auction_id}")
    time.sleep(1.5)
    check("hidden artwork is visible to the winner", "管理試験作品" in visitor.page_source, visitor.title)
    stranger.quit()

    # 管理者は見られる
    admin.get(f"{BASE}/item_detail?id={auction_id}")
    time.sleep(1.5)
    check("hidden artwork is visible to the admin", "管理試験作品" in admin.page_source, admin.title)

    # --- 公開復帰 ------------------------------------------------------------
    admin.get(f"{BASE}/admin")
    wait_a.until(EC.presence_of_element_located((By.TAG_NAME, "body")))
    restore_input = admin.find_element(
        By.CSS_SELECTOR, f"form[action='/admin/artwork/{artwork_id}/restore'] input[name=reason]")
    restore_input.send_keys("確認完了")
    admin.find_element(By.CSS_SELECTOR, f"form[action='/admin/artwork/{artwork_id}/restore'] button").click()
    time.sleep(2.0)
    row = sql(f"SELECT hidden_at FROM artworks WHERE id={artwork_id}")
    check("artwork visibility restored", row.strip() in ("", "NULL"), f"row={row}")

    # --- コメント監査 ---------------------------------------------------------
    admin.get(f"{BASE}/admin/comments")
    wait_a.until(EC.presence_of_element_located((By.TAG_NAME, "body")))
    check("comment audit page is visible", "コメント監査" in admin.page_source, admin.title)

    visitor.get(f"{BASE}/admin/comments")
    time.sleep(1.5)
    check("normal user cannot read the audit", "コメント監査" not in visitor.page_source, visitor.title)
except Exception as exc:
    import traceback
    traceback.print_exc()
    failures.append(f"exception: {exc}")
finally:
    for driver in (admin, visitor):
        try:
            driver.quit()
        except Exception:
            pass

print()
print("=" * 60)
if failures:
    print(f"FAILED {len(failures)}: " + "; ".join(failures))
    sys.exit(1)
print("ALL ADMIN CHECKS PASSED")
