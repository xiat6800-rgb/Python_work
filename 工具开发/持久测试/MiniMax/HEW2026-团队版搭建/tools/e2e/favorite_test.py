"""実ブラウザ検証: 作品のお気に入り（artwork_bookmarks）を登録・解除し、
作品とオークションのお気に入りが別々に管理されることを確認する。"""
import sys
import time

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from common import BASE, RESULT_DIR, UPLOAD_FOLDER, result_path, sql

USERNAME = "fav" + str(int(time.time()) % 100000000)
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
    # --- 対象作品と出品を用意 ------------------------------------------------
    sql("INSERT INTO artworks(artist_id,title,description,category,image_path,draw_time,status) "
        "SELECT id,'お気に入り試験作品','説明','food','fav.png','30s','listed' FROM users WHERE username='artist01'")
    sql("INSERT INTO auctions(artwork_id,start_price,current_price,end_time) "
        "SELECT id,1000,1000,DATE_ADD(NOW(),INTERVAL 30 MINUTE) FROM artworks "
        "WHERE title='お気に入り試験作品' ORDER BY id DESC LIMIT 1")
    row = sql("SELECT a.id,art.id FROM auctions a JOIN artworks art ON art.id=a.artwork_id "
              "WHERE art.title='お気に入り試験作品' ORDER BY a.id DESC LIMIT 1")
    auction_id, artwork_id = row.split("\t")
    check("auction and artwork prepared", auction_id.isdigit() and artwork_id.isdigit(), row)

    # --- 登録 ---------------------------------------------------------------
    driver.get(f"{BASE}/signup_page")
    wait.until(EC.presence_of_element_located((By.NAME, "username")))
    driver.find_element(By.NAME, "username").send_keys(USERNAME)
    driver.find_element(By.NAME, "display_name").send_keys("お気に入り試験")
    driver.find_element(By.NAME, "password").send_keys("Passw0rd!")
    driver.find_element(By.NAME, "confirmation").send_keys("Passw0rd!")
    driver.find_element(By.CSS_SELECTOR, "form.auth-form button[type=submit]").click()
    time.sleep(1.5)
    check("registered", "復旧コードを保管してください" in driver.page_source, driver.title)

    driver.get(f"{BASE}/item_detail?id={auction_id}")
    wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, "[data-bid-form]")))
    artwork_form = driver.find_element(By.CSS_SELECTOR, "form[action*='/favorite/artwork']")
    auction_form = driver.find_element(By.CSS_SELECTOR, "form[action='/favorite']")
    check("detail shows artwork favorite button", "作品をお気に入りに追加" in artwork_form.text, artwork_form.text)
    check("detail shows auction favorite button", "出品をお気に入りに追加" in auction_form.text, auction_form.text)

    # 作品のお気に入りを登録
    driver.execute_script("arguments[0].click();", artwork_form.find_element(By.CSS_SELECTOR, "button"))
    time.sleep(2.0)
    driver.get(f"{BASE}/item_detail?id={auction_id}")
    wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, "[data-bid-form]")))
    check("artwork favorite is registered",
          "作品をお気に入りから外す" in driver.page_source, "no toggle")
    row = sql(f"SELECT COUNT(*) FROM artwork_bookmarks WHERE user_id="
              f"(SELECT id FROM users WHERE username='{USERNAME}') AND artwork_id={artwork_id}")
    check("artwork_bookmarks row exists", row.strip() == "1", f"rows={row}")
    row = sql(f"SELECT COUNT(*) FROM bookmarks WHERE user_id="
              f"(SELECT id FROM users WHERE username='{USERNAME}') AND auction_id={auction_id}")
    check("auction favorite is untouched", row.strip() == "0", f"rows={row}")

    # 出品のお気に入りを登録（別管理であることを確認）
    auction_form = driver.find_element(By.CSS_SELECTOR, "form[action='/favorite']")
    driver.execute_script("arguments[0].click();", auction_form.find_element(By.CSS_SELECTOR, "button"))
    time.sleep(2.0)
    row = sql(f"SELECT COUNT(*) FROM bookmarks WHERE user_id="
              f"(SELECT id FROM users WHERE username='{USERNAME}') AND auction_id={auction_id}")
    check("auction favorite registered separately", row.strip() == "1", f"rows={row}")

    # --- アカウント画面の一覧 ------------------------------------------------
    driver.get(f"{BASE}/?view=favorites")
    wait.until(EC.presence_of_element_located((By.ID, "favorites-artworks")))
    source = driver.page_source
    check("account page separates both sections",
          'id="favorites-auctions"' in source and 'id="favorites-artworks"' in source,
          "missing sections")
    check("artwork favorites list shows the title", "お気に入り試験作品" in source,
          f"occurrences={source.count('お気に入り試験作品')}")
    check("auction favorites list shows the title", source.count("お気に入り試験作品") >= 2,
          f"count={source.count('お気に入り試験作品')}")

    # --- 一覧から解除 --------------------------------------------------------
    forms = driver.find_elements(By.CSS_SELECTOR, "form[action='/favorite/artwork/remove']")
    check("artwork remove form exists", len(forms) >= 1, f"forms={len(forms)}")
    driver.execute_script("arguments[0].click();", forms[0].find_element(By.CSS_SELECTOR, "button"))
    time.sleep(2.5)
    row = sql(f"SELECT COUNT(*) FROM artwork_bookmarks WHERE user_id="
              f"(SELECT id FROM users WHERE username='{USERNAME}') AND artwork_id={artwork_id}")
    check("artwork favorite removed", row.strip() == "0", f"rows={row}")
    row = sql(f"SELECT COUNT(*) FROM bookmarks WHERE user_id="
              f"(SELECT id FROM users WHERE username='{USERNAME}') AND auction_id={auction_id}")
    check("auction favorite still registered", row.strip() == "1", f"rows={row}")

    driver.get(f"{BASE}/?view=favorites")
    wait.until(EC.presence_of_element_located((By.ID, "favorites-artworks")))
    check("empty state shown for artwork favorites",
          "作品のお気に入りはまだありません" in driver.page_source,
          "missing empty state")
    check("auction favorites still listed",
          "avorites-auctions" in driver.page_source and "お気に入り試験作品" in driver.page_source,
          f"has_section={'avorites-auctions' in driver.page_source} "
          f"title_count={driver.page_source.count('お気に入り試験作品')}")
except Exception as exc:
    import traceback
    traceback.print_exc()
    failures.append(f"exception: {exc}")
finally:
    try:
        driver.save_screenshot(str(result_path("favorite_result.png")))
    except Exception:
        pass
    driver.quit()

print()
print("=" * 60)
if failures:
    print(f"FAILED {len(failures)}: " + "; ".join(failures))
    sys.exit(1)
print("ALL ARTWORK FAVORITE CHECKS PASSED")
