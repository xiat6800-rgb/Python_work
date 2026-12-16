"""Real-browser check for the auto-bid controls."""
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
    # 既存ユーザーのログイン
    driver.get(f"{BASE}/login_page")
    wait.until(EC.presence_of_element_located((By.NAME, "username")))
    driver.find_element(By.NAME, "username").send_keys("bidder01")
    driver.find_element(By.NAME, "password").send_keys("Passw0rd!")
    driver.find_element(By.CSS_SELECTOR, "form.auth-form button[type=submit]").click()
    time.sleep(1.5)

    sql("UPDATE users SET point_balance=5000 WHERE username='bidder01'")
    # 入札のないアクティブな競売を作る（自分の作品には入札できないので別の使用者）
    sql("INSERT INTO artworks(artist_id,title,description,category,image_path,draw_time,status) "
        "SELECT id,'自動入札試験','説明','food','auto.png','30s','listed' FROM users WHERE username='artist01'")
    sql("INSERT INTO auctions(artwork_id,start_price,current_price,end_time) "
        "SELECT id,1000,1000,DATE_ADD(NOW(),INTERVAL 30 MINUTE) FROM artworks "
        "WHERE title='自動入札試験' ORDER BY id DESC LIMIT 1")
    auction_id = sql("SELECT id FROM auctions WHERE status='active' "
                     "AND artwork_id=(SELECT id FROM artworks WHERE title='自動入札試験' ORDER BY id DESC LIMIT 1)")
    check("an unbid auction exists", auction_id.strip().isdigit(), auction_id)

    driver.get(f"{BASE}/item_detail?id={auction_id}")
    wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, "input[name=maximum]")))
    # details は既定で折りたたまれているので開いてから操作する
    driver.execute_script("""
      const d = document.querySelector('details');
      if (d) d.open = true;
    """)
    time.sleep(0.4)

    cap = driver.find_element(By.NAME, "maximum")
    cap.clear()
    cap.send_keys("3000")
    time.sleep(0.3)
    set_button = driver.find_element(
        By.CSS_SELECTOR, "form[action*='/auto'] button[type=submit]:not([name=stop])")
    driver.execute_script("arguments[0].click();", set_button)
    wait.until(lambda d: "/item_detail" in d.current_url, 30)
    time.sleep(1.5)

    row = sql(f"SELECT auction_id, user_id, max_amount, is_active "
              f"FROM auto_bid_settings WHERE auction_id={auction_id}")
    check("auto bid setting stored", "3000" in row, row)
    check("auto bid is active", "1" in row.split("\t")[-1] if row else False, row)
    check("flash confirms the change", "自動入札" in driver.page_source)

    # the summary should now show the cap
    driver.get(f"{BASE}/item_detail?id={auction_id}")
    time.sleep(0.8)
    check("detail shows the auto bid cap", "3000pt" in driver.page_source,
          "ok" if "3000pt" in driver.page_source else "cap not shown")

    # stop it
    driver.get(f"{BASE}/item_detail?id={auction_id}")
    time.sleep(0.8)
    driver.execute_script("""
      const d = document.querySelector('details');
      if (d) d.open = true;
    """)
    time.sleep(0.3)
    stop = driver.find_element(By.CSS_SELECTOR, "form[action*='/auto/stop'] button")
    driver.execute_script("arguments[0].click();", stop)
    wait.until(lambda d: "/item_detail" in d.current_url, 30)
    time.sleep(1.5)
    row = sql(f"SELECT is_active FROM auto_bid_settings WHERE auction_id={auction_id}")
    check("auto bid deactivated", row.strip() == "0", row)
    driver.get(f"{BASE}/item_detail?id={auction_id}")
    time.sleep(0.8)
    check("stopped state is shown", "停止中" in driver.page_source,
          "stopped label missing" if "停止中" not in driver.page_source else "ok")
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
print("ALL AUTO BID CHECKS PASSED")
