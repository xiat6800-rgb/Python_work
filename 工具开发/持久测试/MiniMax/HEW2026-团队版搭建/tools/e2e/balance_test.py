"""Focused check: a bid beyond the balance is rejected with a clear message."""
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
driver = webdriver.Chrome(options=options)
wait = WebDriverWait(driver, 25)

try:
    # existing bidder from the previous run
    driver.get(f"{BASE}/login_page")
    wait.until(EC.presence_of_element_located((By.NAME, "username")))
    driver.find_element(By.NAME, "username").send_keys("bidder01")
    driver.find_element(By.NAME, "password").send_keys("Passw0rd!")
    driver.find_element(By.CSS_SELECTOR, "form.auth-form button[type=submit]").click()
    time.sleep(1.5)

    # 検証専用の競売を自分のilioないデータで作る（価格・入札件数を固定するため）
    sql("INSERT INTO artworks(artist_id,title,description,category,image_path,draw_time,status) "
        "SELECT id,'残高不足試験','説明','food','bal.png','30s','listed' FROM users WHERE username='artist01'")
    sql("INSERT INTO auctions(artwork_id,start_price,current_price,end_time,status) "
        "SELECT id,1000,1000,DATE_ADD(NOW(),INTERVAL 30 MINUTE),'active' FROM artworks "
        "WHERE title='残高不足試験' ORDER BY id DESC LIMIT 1")
    auction_id = sql("SELECT id FROM auctions WHERE artwork_id="
                     "(SELECT id FROM artworks WHERE title='残高不足試験' ORDER BY id DESC LIMIT 1)")
    check("a dedicated auction exists", auction_id.strip().isdigit(), auction_id)

    sql("UPDATE users SET point_balance=10 WHERE username='bidder01'")
    balance = sql("SELECT point_balance FROM users WHERE username='bidder01'")
    check("balance set to 10", balance.strip() == "10", balance)

    before = sql(f"SELECT current_price FROM auctions WHERE id={auction_id}")
    check("price before the rejected bid", before.strip() == "1000", before)

    driver.get(f"{BASE}/item_detail?id={auction_id}")
    wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, "[data-bid-form]")))
    amount = driver.find_element(By.NAME, "bid_amount")
    amount.clear()
    amount.send_keys("9000")
    time.sleep(0.3)
    driver.find_element(By.CSS_SELECTOR, "[data-bid-form] button[type=submit]").click()
    wait.until(EC.visibility_of_element_located((By.ID, "auction-confirm")))
    time.sleep(0.4)
    driver.find_element(By.ID, "confirm-action").click()
    time.sleep(2.5)

    page = driver.page_source
    check("balance error is shown to the user", "ポイントが不足" in page,
          "no balance message" if "ポイントが不足" not in page else "ok")

    after = sql(f"SELECT current_price FROM auctions WHERE id={auction_id}")
    check("price unchanged after rejection", after.strip() == "1000", after)

    bids = sql(f"SELECT COUNT(*) FROM bids WHERE auction_id={auction_id}")
    check("no extra bid row created", bids.strip() == "0", f"bids={bids}")
except Exception as exc:
    import traceback
    traceback.print_exc()
    failures.append(f"exception: {exc}")
finally:
    driver.quit()

print()
print("=" * 60)
if failures:
    print(f"FAILED {len(failures)}: " + "; ".join(failures))
    sys.exit(1)
print("ALL BALANCE CHECKS PASSED")
