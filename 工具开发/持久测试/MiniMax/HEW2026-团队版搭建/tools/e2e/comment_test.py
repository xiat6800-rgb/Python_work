"""実ブラウザ検証: 配信コメントの投稿・連投制限・本人削除・配信者による非表示。"""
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
        # 既存ユーザーならログインする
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

author = webdriver.Chrome(options=options)
user_a = webdriver.Chrome(options=options)
user_b = webdriver.Chrome(options=options)
wait_a = WebDriverWait(author, 25)
wait_ua = WebDriverWait(user_a, 25)
wait_ub = WebDriverWait(user_b, 25)

try:
    # --- 配信中のストリームを用意 ------------------------------------------
    sql("INSERT INTO artworks(artist_id,title,description,category,image_path,draw_time,status) "
        "SELECT id,'コメント試験','説明','food','','30s','draft' FROM users WHERE username='artist01'")
    sql("INSERT INTO live_stream(artwork_id,author_id,status,draw_deadline) "
        "SELECT id,(SELECT id FROM users WHERE username='artist01'),'live',"
        "DATE_ADD(NOW(),INTERVAL 30 MINUTE) FROM artworks WHERE title='コメント試験' "
        "ORDER BY id DESC LIMIT 1")
    stream_id = sql("SELECT id FROM live_stream ORDER BY id DESC LIMIT 1")
    check("live stream prepared", stream_id.strip().isdigit(), stream_id)

    sign_up(user_a, wait_ua, "cmt" + str(int(time.time()) % 100000000), "コメント 投稿者A")
    sign_up(user_b, wait_ub, "cmtb" + str(int(time.time()) % 100000000), "コメント 投稿者B")
    sign_up(author, wait_a, "artist01", "配信者")

    # --- 投稿 ---------------------------------------------------------------
    user_a.get(f"{BASE}/stream/{stream_id}")
    wait_ua.until(EC.presence_of_element_located((By.NAME, "body")))
    body = user_a.find_element(By.NAME, "body")
    body.send_keys("初めのコメント")
    user_a.find_element(By.CSS_SELECTOR, "form[action*='/comments'] button").click()
    time.sleep(0.4)
    check("comment is posted", "初めのコメント" in user_a.page_source, "not shown")
    row = sql(f"SELECT id,status FROM stream_comment WHERE stream_id={stream_id} "
              "ORDER BY id DESC LIMIT 1")
    check("comment row is visible", row.split("\t")[1] == "visible", f"row={row}")
    comment_id = row.split("\t")[0]

    # --- 連投制限（3秒）----------------------------------------------------
    body = user_a.find_element(By.NAME, "body")
    body.send_keys("続けて投稿")
    user_a.find_element(By.CSS_SELECTOR, "form[action*='/comments'] button").click()
    time.sleep(2.0)
    check("rapid posting is rejected", "連続投稿はできません" in user_a.page_source, "no rejection")
    count = sql(f"SELECT COUNT(*) FROM stream_comment WHERE stream_id={stream_id}")
    check("no extra comment row", count.strip() == "1", f"count={count}")

    # --- 空白のみは不可（ブラウザの必須属性を外してサーバー側検証を通す）-----
    time.sleep(3.5)
    user_a.get(f"{BASE}/stream/{stream_id}")
    wait_ua.until(EC.presence_of_element_located((By.NAME, "body")))
    user_a.execute_script(
        "document.querySelector('textarea[name=body]').removeAttribute('required');")
    user_a.find_element(By.CSS_SELECTOR, "form[action*='/comments'] button").click()
    time.sleep(2.0)
    check("empty comment is rejected", "コメントを入力してください" in user_a.page_source, "no rejection")

    # --- 他のユーザーのコメント --------------------------------------------
    time.sleep(3.5)
    user_b.get(f"{BASE}/stream/{stream_id}")
    wait_ub.until(EC.presence_of_element_located((By.NAME, "body")))
    user_b.find_element(By.NAME, "body").send_keys("Bのコメント")
    user_b.find_element(By.CSS_SELECTOR, "form[action*='/comments'] button").click()
    time.sleep(2.0)
    row = sql(f"SELECT id,status FROM stream_comment WHERE stream_id={stream_id} "
              "ORDER BY id DESC LIMIT 1")
    comment_b = row.split("\t")[0]
    check("second user can comment", row.split("\t")[1] == "visible", f"row={row}")

    # --- 本人削除 ------------------------------------------------------------
    user_a.get(f"{BASE}/stream/{stream_id}")
    wait_ua.until(EC.presence_of_element_located((By.ID, f"comment-{comment_id}")))
    user_a.find_element(By.CSS_SELECTOR, f"form[action='/comment/{comment_id}/delete'] button").click()
    time.sleep(2.0)
    check("own comment is removed from the list", "初めのコメント" not in user_a.page_source, "still shown")
    row = sql(f"SELECT status,body FROM stream_comment WHERE id={comment_id}")
    check("own comment is not public any more", row.startswith("deleted"), f"row={row}")
    row = sql(f"SELECT action FROM stream_comment_audit WHERE comment_id={comment_id}")
    check("delete is audited", "delete" in row, f"audit={row}")

    # --- 配信者による非表示 ---------------------------------------------------
    author.get(f"{BASE}/stream/{stream_id}")
    wait_a.until(EC.presence_of_element_located((By.ID, f"comment-{comment_b}")))
    author.find_element(By.CSS_SELECTOR, f"form[action='/comment/{comment_b}/hide'] button").click()
    time.sleep(2.0)
    check("hidden comment disappears", "Bのコメント" not in author.page_source, "still shown")
    row = sql(f"SELECT status,body_purge_at FROM stream_comment WHERE id={comment_b}")
    check("comment is hidden in the DB", row.startswith("hidden"), f"row={row}")
    check("purge deadline is set", row.split("\t")[1].strip() != "", f"row={row}")
    row = sql(f"SELECT action,reason FROM stream_comment_audit WHERE comment_id={comment_b}")
    check("hide is audited with a reason", "hide" in row, f"audit={row}")

    # --- 再操作で期限は延長しない ---------------------------------------------
    deadline = sql(f"SELECT body_purge_at FROM stream_comment WHERE id={comment_b}")
    author.get(f"{BASE}/stream/{stream_id}")
    time.sleep(1.0)
    row = sql(f"SELECT COUNT(*) FROM stream_comment_audit WHERE comment_id={comment_b}")
    deadline_after = sql(f"SELECT body_purge_at FROM stream_comment WHERE id={comment_b}")
    check("re-operation does not extend the deadline",
          deadline.strip() == deadline_after.strip(), f"{deadline} vs {deadline_after}")

    # --- 一般ユーザーには非表示権限がない ---------------------------------------
    time.sleep(3.5)
    user_b.get(f"{BASE}/stream/{stream_id}")
    wait_ub.until(EC.presence_of_element_located((By.NAME, "body")))
    user_b.find_element(By.NAME, "body").send_keys("Bの2回目")
    user_b.find_element(By.CSS_SELECTOR, "form[action*='/comments'] button").click()
    time.sleep(2.0)
    row = sql(f"SELECT id FROM stream_comment WHERE stream_id={stream_id} "
              "ORDER BY id DESC LIMIT 1")
    comment_b2 = row.split("\t")[0]
    check("guest user cannot see the hide button",
          f"form[action='/comment/{comment_b2}/hide']" not in user_b.page_source, "button visible")
except Exception as exc:
    import traceback
    traceback.print_exc()
    failures.append(f"exception: {exc}")
finally:
    for driver in (author, user_a, user_b):
        try:
            driver.quit()
        except Exception:
            pass

print()
print("=" * 60)
if failures:
    print(f"FAILED {len(failures)}: " + "; ".join(failures))
    sys.exit(1)
print("ALL STREAM COMMENT CHECKS PASSED")
