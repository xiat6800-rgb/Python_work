"""Real-browser test for the confirm dialog: bid / cancel / relist."""
import os
import sys
import time

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from common import BASE, RESULT_DIR, UPLOAD_FOLDER, result_path, sql

SHOTS = str(RESULT_DIR)

options = Options()
for arg in ["--headless=new", "--window-size=1400,1000", "--disable-gpu",
             "--no-sandbox", "--disable-dev-shm-usage"]:
    options.add_argument(arg)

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
    # 登録が成功したか（復旧コード画面が出るか）で確認する
    if "復旧コードを保管してください" in driver.page_source:
        return
    # 既存ユーザー名の場合は登録できないので、ログインして続行する。
    driver.get(f"{BASE}/login_page")
    wait.until(EC.presence_of_element_located((By.NAME, "username")))
    driver.find_element(By.NAME, "username").send_keys(username)
    driver.find_element(By.NAME, "password").send_keys("Passw0rd!")
    driver.find_element(By.CSS_SELECTOR, "form.auth-form button[type=submit]").click()
    time.sleep(1.5)
    if "/login_page" in driver.current_url:
        raise RuntimeError(f"registration and login failed for {username}")


def make_artwork(driver, wait, title):
    """Draw, formally save and list one artwork; return its auction id."""
    driver.get(f"{BASE}/draw/setup")
    time.sleep(2)
    wait.until(EC.element_to_be_clickable((By.CSS_SELECTOR, "#setup-mode-dialog [data-mode=normal]")))
    driver.find_element(By.CSS_SELECTOR, "#setup-mode-dialog [data-mode=normal]").click()
    time.sleep(0.5)
    driver.find_element(By.ID, "setup-start").click()
    wait.until(EC.presence_of_element_located((By.ID, "drawing-canvas")))
    time.sleep(6)
    driver.execute_script("""
      const c = document.getElementById('drawing-canvas');
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ff8800'; ctx.fillRect(200, 200, 400, 400);
    """)
    time.sleep(0.4)
    driver.execute_script("arguments[0].click();",
                          driver.find_element(By.CSS_SELECTOR, "[data-open-dialog=finish]"))
    wait.until(EC.visibility_of_element_located((By.ID, "finish-dialog")))
    time.sleep(0.5)
    driver.execute_script("arguments[0].click();",
                          driver.find_element(By.ID, "confirm-finish"))
    wait.until(lambda d: "/draw/complete" in d.current_url, 40)
    time.sleep(1.0)
    driver.find_element(By.ID, "complete-title").clear()
    driver.find_element(By.ID, "complete-title").send_keys(title)
    driver.find_element(By.ID, "complete-price").clear()
    driver.find_element(By.ID, "complete-price").send_keys("1000")
    driver.find_element(By.ID, "complete-publish-button").click()
    wait.until(lambda d: "/item_detail" in d.current_url, 30)
    time.sleep(0.8)
    return driver.current_url.split("=")[-1]


artist = webdriver.Chrome(options=options)
bidder = webdriver.Chrome(options=options)
wait_a = WebDriverWait(artist, 25)
wait_b = WebDriverWait(bidder, 25)

try:
    sign_up(artist, wait_a, "artist01", "出品者")
    auction_id = make_artwork(artist, wait_a, "入札試験作品")
    check("artwork listed", auction_id.isdigit(), f"auction={auction_id}")

    # 取消・再出品は入札のない作品で行う（仕様：入札 있으면出品を取り消せない）
    solo_id = make_artwork(artist, wait_a, "取消試験作品")
    check("second artwork listed", solo_id.isdigit(), f"auction={solo_id}")

    # ---------------- 1. bid via the confirm dialog ------------------------
    sign_up(bidder, wait_b, "bidder01", "入札者")
    # 新規登録の奖金は1000点。仕様どおり残高不足では入札できないので、検証用に加算する。
    sql("UPDATE users SET point_balance=5000 WHERE username='bidder01'")
    bidder.get(f"{BASE}/item_detail?id={auction_id}")
    wait_b.until(EC.presence_of_element_located((By.CSS_SELECTOR, "[data-bid-form]")))
    amount = bidder.find_element(By.NAME, "bid_amount")
    amount.clear()
    amount.send_keys("1500")
    time.sleep(0.3)

    bidder.find_element(By.CSS_SELECTOR, "[data-bid-form] button[type=submit]").click()
    wait_b.until(EC.visibility_of_element_located((By.ID, "auction-confirm")))
    time.sleep(0.5)
    check("confirm dialog opens for bid", bidder.find_element(By.ID, "auction-confirm").is_displayed())
    heading = bidder.find_element(By.ID, "confirm-heading").text
    detail_text = bidder.find_element(By.ID, "confirm-description").text
    check("dialog shows the bid amount", "1,500" in detail_text, detail_text)
    check("dialog title is the confirm text", "入札" in heading, heading)
    label = bidder.find_element(By.ID, "confirm-action").text
    check("confirm button labelled", label.strip() == "入札する", label)
    with open(f"{SHOTS}/08_bid_confirm.png", "wb") as handle:
        handle.write(bidder.get_screenshot_as_png())

    bidder.find_element(By.ID, "confirm-action").click()
    wait_b.until(lambda d: "/item_detail" in d.current_url, 30)
    time.sleep(1.2)
    page = bidder.page_source
    check("bid succeeded (flash shown)", "入札しました" in page,
          "flash missing" if "入札しました" not in page else "ok")
    check("price updated to 1500", "1,500" in page)

    row = sql(f"SELECT current_price, winner_id FROM auctions WHERE id={auction_id}")
    check("server recorded the bid", "1500" in row, row)
    bid_row = sql(f"SELECT bid_amount FROM bids WHERE auction_id={auction_id}")
    check("bids row created", "1500" in bid_row, bid_row)

    # ---------------- 2. back-out (dialog dismissal) ----------------------
    bidder.get(f"{BASE}/item_detail?id={auction_id}")
    wait_b.until(EC.presence_of_element_located((By.CSS_SELECTOR, "[data-bid-form]")))
    amount = bidder.find_element(By.NAME, "bid_amount")
    amount.clear()
    amount.send_keys("2000")
    bidder.find_element(By.CSS_SELECTOR, "[data-bid-form] button[type=submit]").click()
    wait_b.until(EC.visibility_of_element_located((By.ID, "auction-confirm")))
    time.sleep(0.4)
    bidder.find_element(By.ID, "keep-editing").click()
    time.sleep(1.0)
    row = sql(f"SELECT COUNT(*) FROM bids WHERE auction_id={auction_id}")
    check("cancelling the dialog sends nothing", row.strip() == "1", f"bids={row}")

    # ---------------- 3. cancel the listing (artist) ----------------------
    artist.get(f"{BASE}/item_detail?id={solo_id}")
    wait_a.until(EC.presence_of_element_located((By.CSS_SELECTOR, "form[data-action=cancel]")))
    artist.find_element(By.CSS_SELECTOR, "form[data-action=cancel] button[type=submit]").click()
    wait_a.until(EC.visibility_of_element_located((By.ID, "auction-confirm")))
    time.sleep(0.5)
    check("cancel dialog opens", artist.find_element(By.ID, "auction-confirm").is_displayed())
    label = artist.find_element(By.ID, "confirm-action").text
    check("cancel button labelled", label.strip() == "取り消す", label)
    with open(f"{SHOTS}/09_cancel_confirm.png", "wb") as handle:
        handle.write(artist.get_screenshot_as_png())

    artist.find_element(By.ID, "confirm-action").click()
    wait_a.until(lambda d: "/item_detail" in d.current_url, 30)
    time.sleep(1.2)
    row = sql(f"SELECT status, closed_reason FROM auctions WHERE id={solo_id}")
    check("auction cancelled on server", "cancelled" in row, row)
    check("cancel flash shown", "出品を取り消しました" in artist.page_source)
    check("cancelled notice rendered", "出品を取り消しています" in artist.page_source)

    # ---------------- 4. relist ------------------------------------------
    artist.get(f"{BASE}/item_detail?id={solo_id}")
    wait_a.until(EC.presence_of_element_located((By.CSS_SELECTOR, "form[data-action=relist]")))
    price = artist.find_element(By.NAME, "price")
    price.clear()
    price.send_keys("2000")
    artist.find_element(By.CSS_SELECTOR, "form[data-action=relist] button[type=submit]").click()
    wait_a.until(EC.visibility_of_element_located((By.ID, "auction-confirm")))
    time.sleep(0.5)
    detail_text = artist.find_element(By.ID, "confirm-description").text
    check("relist dialog shows price and minutes", "2,000" in detail_text and "10分" in detail_text,
          detail_text)
    label = artist.find_element(By.ID, "confirm-action").text
    check("relist button labelled", label.strip() == "再出品する", label)
    with open(f"{SHOTS}/10_relist_confirm.png", "wb") as handle:
        handle.write(artist.get_screenshot_as_png())

    artist.find_element(By.ID, "confirm-action").click()
    wait_a.until(lambda d: "/item_detail" in d.current_url, 30)
    time.sleep(1.2)
    rows = sql(f"SELECT id, start_price, status FROM auctions WHERE artwork_id="
                f"(SELECT artwork_id FROM auctions WHERE id={solo_id}) ORDER BY id")
    check("a new auction was created", len(rows.splitlines()) == 2, rows.replace("\n", " | "))
    check("new auction is active at 2000", "2000" in rows and "active" in rows,
          rows.replace("\n", " | "))
    art = sql("SELECT status FROM artworks ORDER BY id DESC LIMIT 1")
    check("artwork back to listed", "listed" in art, art)

    # ---------------- 5. server-side rejection on a stale price ------------
    # 入力欄の min 属性でTypedTooLowはブラウザが弾くため、
    # サーバーが弾く「現在価格が変わった」ケースを、古い seen_price で起こす。
    bidder.get(f"{BASE}/item_detail?id={auction_id}")
    wait_b.until(EC.presence_of_element_located((By.CSS_SELECTOR, "[data-bid-form]")))
    driver_js = "document.querySelector('input[name=seen_price]').value='999';"
    bidder.execute_script(driver_js)
    amount = bidder.find_element(By.NAME, "bid_amount")
    amount.clear()
    amount.send_keys("2000")
    time.sleep(0.3)
    bidder.find_element(By.CSS_SELECTOR, "[data-bid-form] button[type=submit]").click()
    wait_b.until(EC.visibility_of_element_located((By.ID, "auction-confirm")))
    time.sleep(0.4)
    bidder.find_element(By.ID, "confirm-action").click()
    wait_b.until(lambda d: "/item_detail" in d.current_url, 30)
    time.sleep(1.2)
    check("stale price rejected with a message",
          "現在価格が変わりました" in bidder.page_source,
          "no stale-price message" if "現在価格が変わりました" not in bidder.page_source else "ok")

    # ---------------- 6. insufficient balance is rejected ------------------
    sql("UPDATE users SET point_balance=10 WHERE username='bidder01'")
    bidder.get(f"{BASE}/item_detail?id={auction_id}")
    wait_b.until(EC.presence_of_element_located((By.CSS_SELECTOR, "[data-bid-form]")))
    amount = bidder.find_element(By.NAME, "bid_amount")
    amount.clear()
    amount.send_keys("9000")
    bidder.find_element(By.CSS_SELECTOR, "[data-bid-form] button[type=submit]").click()
    wait_b.until(EC.visibility_of_element_located((By.ID, "auction-confirm")))
    time.sleep(0.4)
    bidder.find_element(By.ID, "confirm-action").click()
    wait_b.until(lambda d: "/item_detail" in d.current_url, 30)
    time.sleep(1.2)
    check("insufficient balance rejected with a message",
          "ポイントが不足" in bidder.page_source,
          "ok" if "ポイントが不足" in bidder.page_source else "no balance message")
    price_now = sql(f"SELECT current_price FROM auctions WHERE id={auction_id}")
    check("rejected bid left the price untouched", "1500" in price_now, price_now)

except Exception as exc:
    import traceback
    traceback.print_exc()
    failures.append(f"exception: {exc}")
finally:
    artist.quit()
    bidder.quit()

print()
print("=" * 60)
if failures:
    print(f"FAILED {len(failures)}: " + "; ".join(failures))
    sys.exit(1)
print("ALL CONFIRM DIALOG CHECKS PASSED")
