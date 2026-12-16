"""実ブラウザ検証: ボーナス条件・履歴画面とチャージ／支払い画面の遷移先。"""
import sys
import time

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from common import BASE, RESULT_DIR, UPLOAD_FOLDER, result_path, sql

USERNAME = "pt" + str(int(time.time()) % 100000000)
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
    # 未ログインではログイン画面へ誘導する
    driver.get(f"{BASE}/points")
    wait.until(EC.presence_of_element_located((By.NAME, "username")))
    check("points page requires login", "/login_page" in driver.current_url, driver.current_url)

    # 登録してログイン
    driver.get(f"{BASE}/signup_page")
    wait.until(EC.presence_of_element_located((By.NAME, "username")))
    driver.find_element(By.NAME, "username").send_keys(USERNAME)
    driver.find_element(By.NAME, "display_name").send_keys("ポイント試験")
    driver.find_element(By.NAME, "password").send_keys("Passw0rd!")
    driver.find_element(By.NAME, "confirmation").send_keys("Passw0rd!")
    driver.find_element(By.CSS_SELECTOR, "form.auth-form button[type=submit]").click()
    time.sleep(1.5)
    check("registered", "復旧コードを保管してください" in driver.page_source, driver.title)

    # --- ボーナス条件・履歴画面 ---------------------------------------------
    driver.get(f"{BASE}/points")
    wait.until(EC.presence_of_element_located((By.TAG_NAME, "body")))
    source = driver.page_source
    check("bonus page shows balance", "保有ポイント 1000pt" in source, "balance not shown")
    check("bonus page lists the three rules",
          all(text in source for text in ["ユーザー登録成功", "初出品成功", "正式保存成功"]),
          "rules missing")
    check("bonus page shows the granted history", "ボーナス" in source, "history missing")
    check("bonus page links to the charge screen", "/points/charge" in source, "no charge link")

    # --- チャージ画面 --------------------------------------------------------
    driver.get(f"{BASE}/points/charge")
    wait.until(EC.presence_of_element_located((By.TAG_NAME, "body")))
    source = driver.page_source
    check("charge page states charging is unavailable",
          "チャージ機能を提供していません" in source, "message missing")
    check("charge page links to the payment screen", "/points/payment" in source, "no payment link")
    check("charge page shows the balance", "現在の保有ポイント：1000pt" in source, "balance missing")

    # --- 支払い画面 ----------------------------------------------------------
    driver.get(f"{BASE}/points/payment")
    wait.until(EC.presence_of_element_located((By.TAG_NAME, "body")))
    source = driver.page_source
    check("payment page states payment is unavailable",
          "お支払いは承っておりません" in source, "message missing")
    check("payment page mentions the Ver0.5 scope",
          "Ver0.5" in source, "scope note missing")

    # --- 残高不足時にチャージ画面への導線が出る ------------------------------
    sql("INSERT INTO artworks(artist_id,title,description,category,image_path,draw_time,status) "
        "SELECT id,'ポイント導線試験','説明','food','pt.png','30s','listed' FROM users WHERE username='artist01'")
    sql("INSERT INTO auctions(artwork_id,start_price,current_price,end_time) "
        "SELECT id,1000,1000,DATE_ADD(NOW(),INTERVAL 30 MINUTE) FROM artworks "
        "WHERE title='ポイント導線試験' ORDER BY id DESC LIMIT 1")
    auction_id = sql("SELECT id FROM auctions WHERE artwork_id="
                     "(SELECT id FROM artworks WHERE title='ポイント導線試験' ORDER BY id DESC LIMIT 1)")
    sql(f"UPDATE users SET point_balance=10 WHERE username='{USERNAME}'")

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
    source = driver.page_source
    check("insufficient balance message is shown", "ポイントが不足" in source, "no message")
    check("charge screen link appears on the detail page",
          "/points/charge" in source, "no charge link")
except Exception as exc:
    import traceback
    traceback.print_exc()
    failures.append(f"exception: {exc}")
finally:
    try:
        driver.save_screenshot(str(result_path("points_result.png")))
    except Exception:
        pass
    driver.quit()

print()
print("=" * 60)
if failures:
    print(f"FAILED {len(failures)}: " + "; ".join(failures))
    sys.exit(1)
print("ALL POINT SCREEN CHECKS PASSED")
