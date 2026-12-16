"""Verify auto-bid actually places a bid on the user's behalf."""
import sys
import time

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from common import BASE, RESULT_DIR, UPLOAD_FOLDER, result_path, sql

failures = []


def check(label, condition, detail=""):
    print(f"[{'PASS' if condition else 'FAIL'}] {label}" + (f" :: {detail}" if detail else ""))
    if not condition:
        failures.append(label)




options = Options()
for arg in ["--headless=new", "--window-size=1400,1000", "--disable-gpu",
             "--no-sandbox", "--disable-dev-shm-usage"]:
    options.add_argument(arg)

auto = webdriver.Chrome(options=options)   # 自動入札を設定する側
rival = webdriver.Chrome(options=options)  # 手動で入札する側
wait_a = WebDriverWait(auto, 25)
wait_r = WebDriverWait(rival, 25)

try:
    # --- 竞売を用意（出品者は別ユーザー） ---------------------------------
    sql("INSERT INTO artworks(artist_id,title,description,category,image_path,draw_time,status) "
        "SELECT id,'自動入札成立試験','説明','food','auto2.png','30s','listed' FROM users WHERE username='artist01'")
    sql("INSERT INTO auctions(artwork_id,start_price,current_price,end_time) "
        "SELECT id,1000,1000,DATE_ADD(NOW(),INTERVAL 30 MINUTE) FROM artworks "
        "WHERE title='自動入札成立試験' ORDER BY id DESC LIMIT 1")
    auction_id = sql("SELECT id FROM auctions WHERE artwork_id="
                     "(SELECT id FROM artworks WHERE title='自動入札成立試験' ORDER BY id DESC LIMIT 1)")
    check("auction prepared", auction_id.strip().isdigit(), auction_id)

    # --- 自動入札を設定する側 --------------------------------------------
    auto.get(f"{BASE}/login_page")
    wait_a.until(EC.presence_of_element_located((By.NAME, "username")))
    auto.find_element(By.NAME, "username").send_keys("bidder01")
    auto.find_element(By.NAME, "password").send_keys("Passw0rd!")
    auto.find_element(By.CSS_SELECTOR, "form.auth-form button[type=submit]").click()
    time.sleep(1.5)
    sql("UPDATE users SET point_balance=5000 WHERE username='bidder01'")

    auto.get(f"{BASE}/item_detail?id={auction_id}")
    wait_a.until(EC.presence_of_element_located((By.CSS_SELECTOR, "input[name=maximum]")))
    auto.execute_script("const d=document.querySelector('details'); if(d) d.open=true;")
    cap = auto.find_element(By.NAME, "maximum")
    cap.clear()
    cap.send_keys("5000")
    time.sleep(0.3)
    auto.execute_script("arguments[0].click();", auto.find_element(
        By.CSS_SELECTOR, "form[action*='/auto'] button[type=submit]:not([name=stop])"))
    wait_a.until(lambda d: "/item_detail" in d.current_url, 30)
    time.sleep(1.2)
    row = sql(f"SELECT max_amount, is_active FROM auto_bid_settings "
              f"WHERE auction_id={auction_id}")
    check("auto bid armed at 5000", "5000" in row and "1" in row, row)

    # --- 別のユーザー（出品者でも自動入札者でもない）が手動入札 --------------
    # 出品者自身の作品には入札できないので、専用の第三ユーザーを使う。
    # パスワードハッシュはアプリ本体の登録処理で得ておく。
    import hashlib
    from werkzeug.security import generate_password_hash
    sql("UPDATE users SET point_balance=5000 WHERE username='bidder01'")
    existing = sql("SELECT COUNT(*) FROM users WHERE username='rival01'")
    if existing.strip() == "0":
        hashed = generate_password_hash("Passw0rd!").replace("'", "''")
        sql(f"INSERT INTO users(username,disp_name,password_hash,point_balance) "
            f"VALUES('rival01','手動入札者','{hashed}',5000)")
    else:
        sql("UPDATE users SET point_balance=5000 WHERE username='rival01'")

    rival.get(f"{BASE}/login_page")
    wait_r.until(EC.presence_of_element_located((By.NAME, "username")))
    rival.find_element(By.NAME, "username").send_keys("rival01")
    rival.find_element(By.NAME, "password").send_keys("Passw0rd!")
    rival.find_element(By.CSS_SELECTOR, "form.auth-form button[type=submit]").click()
    time.sleep(1.5)

    rival.get(f"{BASE}/item_detail?id={auction_id}")
    wait_r.until(EC.presence_of_element_located((By.CSS_SELECTOR, "[data-bid-form]")))
    amount = rival.find_element(By.NAME, "bid_amount")
    amount.clear()
    amount.send_keys("2000")
    time.sleep(0.3)
    rival.execute_script("arguments[0].click();",
                         rival.find_element(By.CSS_SELECTOR, "[data-bid-form] button[type=submit]"))
    wait_r.until(EC.visibility_of_element_located((By.ID, "auction-confirm")))
    time.sleep(0.4)
    rival.execute_script("arguments[0].click();", rival.find_element(By.ID, "confirm-action"))
    time.sleep(2.5)

    # --- 自動入札が代わりに札を代行したか ---------------------------------
    row = sql(f"SELECT bidder_id, bid_amount, is_auto_bid FROM bids "
              f"WHERE auction_id={auction_id} ORDER BY id")
    rows = [r.split("\t") for r in row.splitlines() if r.strip()]
    manual = [r for r in rows if r[2] == "0"]
    automatic = [r for r in rows if r[2] == "1"]
    armed_id = sql("SELECT id FROM users WHERE username='bidder01'")
    check("a manual bid was recorded", len(manual) == 1, str(rows))
    check("automatic bids were placed", len(automatic) >= 1, str(rows))
    check("auto bid belongs to the armed user",
          automatic and all(r[0] == armed_id.strip() for r in automatic),
          f"armed={armed_id} {rows}")
    check("auto bid exceeded the manual bid",
          automatic and int(max(r[1] for r in automatic)) > int(manual[0][1]),
          str(rows))
    price = sql(f"SELECT current_price, winner_id FROM auctions WHERE id={auction_id}")
    check("current price is the highest auto bid",
          price.split("\t")[0] == max(r[1] for r in automatic), f"price={price}")
    check("the armed user is the winner",
          price.split("\t")[1] == armed_id.strip(), f"price={price} armed={armed_id}")
except Exception as exc:
    import traceback
    traceback.print_exc()
    failures.append(f"exception: {exc}")
finally:
    auto.quit()
    rival.quit()

print()
print("=" * 60)
if failures:
    print(f"FAILED {len(failures)}: " + "; ".join(failures))
    sys.exit(1)
print("ALL AUTO BID MATCHING CHECKS PASSED")
