"""実ブラウザ検証: 制作配信の準備・開始・中断・復帰・終了と、正式保存での配信終了。"""
import sys
import time

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from common import BASE, RESULT_DIR, UPLOAD_FOLDER, result_path, sql

USERNAME = "st" + str(int(time.time()) % 100000000)
failures = []


def check(label, condition, detail=""):
    print(f"[{'PASS' if condition else 'FAIL'}] {label}" + (f" :: {detail}" if detail else ""))
    if not condition:
        failures.append(label)




options = Options()
for arg in ["--headless=new", "--window-size=1400,1000", "--disable-gpu",
             "--no-sandbox", "--disable-dev-shm-usage"]:
    options.add_argument(arg)

author = webdriver.Chrome(options=options)
guest = webdriver.Chrome(options=options)
wait_a = WebDriverWait(author, 25)
wait_g = WebDriverWait(guest, 25)

try:
    # --- 登録（作者）-------------------------------------------------------
    author.get(f"{BASE}/signup_page")
    wait_a.until(EC.presence_of_element_located((By.NAME, "username")))
    author.find_element(By.NAME, "username").send_keys(USERNAME)
    author.find_element(By.NAME, "display_name").send_keys("配信者")
    author.find_element(By.NAME, "password").send_keys("Passw0rd!")
    author.find_element(By.NAME, "confirmation").send_keys("Passw0rd!")
    author.find_element(By.CSS_SELECTOR, "form.auth-form button[type=submit]").click()
    time.sleep(1.5)
    check("registered", "復旧コードを保管してください" in author.page_source, author.title)

    # --- 配信準備 ----------------------------------------------------------
    author.get(f"{BASE}/draw/setup")
    time.sleep(2)
    wait_a.until(EC.element_to_be_clickable((By.CSS_SELECTOR, "#setup-mode-dialog [data-mode=normal]")))
    author.find_element(By.CSS_SELECTOR, "#setup-mode-dialog [data-mode=normal]").click()
    time.sleep(0.6)
    author.execute_script("document.querySelector('#setup-stream').checked = true;")
    wait_a.until(EC.element_to_be_clickable((By.ID, "setup-start"))).click()
    wait_a.until(EC.presence_of_element_located((By.ID, "drawing-canvas")))
    check("stream preparation reaches the canvas", "/draw/canvas" in author.current_url, author.current_url)

    row = sql("SELECT s.id,s.artwork_id,s.status,s.author_id FROM live_stream s "
              "ORDER BY s.id DESC LIMIT 1")
    if not row:
        check("live_stream row created", False, "no row")
        raise RuntimeError("配信レコードが作成されていません")
    stream_id, artwork_id, status, author_id = row.split("\t")
    check("live_stream row created", status == "prepared", f"stream={row}")
    row = sql(f"SELECT status,image_path FROM artworks WHERE id={artwork_id}")
    check("draft artwork has no image yet", row.strip() == "draft", f"artwork={row}")

    # --- 配信を開始 --------------------------------------------------------
    author.get(f"{BASE}/stream/{stream_id}")
    wait_a.until(EC.presence_of_element_located((By.ID, "stream-status")))
    check("author sees the start control", "配信を開始する" in author.page_source, "no start button")
    author.find_element(By.CSS_SELECTOR, "form[action*='/start'] button").click()
    time.sleep(2.0)
    status = sql(f"SELECT status FROM live_stream WHERE id={stream_id}")
    check("stream is live", status.strip() == "live", f"status={status}")

    # --- ゲストは閲覧のみ ---------------------------------------------------
    guest.get(f"{BASE}/stream/{stream_id}")
    wait_g.until(EC.presence_of_element_located((By.ID, "stream-status")))
    check("guest can watch the stream", "配信中" in guest.page_source, "not visible")
    check("guest does not see author controls", "配信を開始する" not in guest.page_source, "controls leaked")
    check("guest does not see management info", "配信の操作" not in guest.page_source, "section leaked")

    # --- 中断と復帰 --------------------------------------------------------
    author.get(f"{BASE}/stream/{stream_id}")
    author.find_element(By.CSS_SELECTOR, "form[action*='/pause'] button").click()
    time.sleep(2.0)
    status = sql(f"SELECT status,paused_at FROM live_stream WHERE id={stream_id}")
    check("stream is paused", status.split("\t")[0] == "paused", f"status={status}")
    check("pause time is recorded", status.split("\t")[1].strip() != "", f"status={status}")

    author.get(f"{BASE}/stream/{stream_id}")
    author.find_element(By.CSS_SELECTOR, "form[action*='/resume'] button").click()
    time.sleep(2.0)
    status = sql(f"SELECT status FROM live_stream WHERE id={stream_id}")
    check("stream resumed", status.strip() == "live", f"status={status}")

    # --- 終了 --------------------------------------------------------------
    author.get(f"{BASE}/stream/{stream_id}")
    author.find_element(By.CSS_SELECTOR, "form[action*='/end'] button").click()
    time.sleep(2.0)
    status = sql(f"SELECT status,ended_at FROM live_stream WHERE id={stream_id}")
    check("stream ended", status.split("\t")[0] == "ended", f"status={status}")
    check("end time is recorded", status.split("\t")[1].strip() != "", f"status={status}")

    # 終了後の再開は拒否される
    author.get(f"{BASE}/stream/{stream_id}")
    resumed = sql("SELECT status FROM live_stream WHERE id=" + stream_id)
    check("ended stream cannot be resumed", resumed.strip() == "ended", f"status={resumed}")
    check("author sees the ended state", "終了した配信は再開できません" in author.page_source, "no notice")

    # --- 正式保存で配信も終了する -------------------------------------------
    author.get(f"{BASE}/draw/setup")
    time.sleep(2)
    wait_a.until(EC.element_to_be_clickable((By.CSS_SELECTOR, "#setup-mode-dialog [data-mode=normal]")))
    author.find_element(By.CSS_SELECTOR, "#setup-mode-dialog [data-mode=normal]").click()
    time.sleep(0.6)
    author.execute_script("document.querySelector('#setup-stream').checked = true;")
    wait_a.until(EC.element_to_be_clickable((By.ID, "setup-start"))).click()
    wait_a.until(EC.presence_of_element_located((By.ID, "drawing-canvas")))
    time.sleep(6)
    row = sql("SELECT id FROM live_stream ORDER BY id DESC LIMIT 1")
    stream2 = row.strip()
    author.execute_script("""
      const c = document.getElementById('drawing-canvas');
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#2266cc'; ctx.fillRect(100, 100, 300, 300);
    """)
    time.sleep(0.5)
    author.execute_script("arguments[0].click();",
                          author.find_element(By.CSS_SELECTOR, "[data-open-dialog=finish]"))
    wait_a.until(EC.visibility_of_element_located((By.ID, "finish-dialog")))
    time.sleep(0.5)
    author.execute_script("arguments[0].click();", author.find_element(By.ID, "confirm-finish"))
    wait_a.until(lambda d: "/draw/complete" in d.current_url, 40)
    time.sleep(1.0)
    status = sql(f"SELECT status FROM live_stream WHERE id={stream2}")
    check("formal save ends the stream", status.strip() == "ended", f"status={status}")
    row = sql("SELECT a.status,a.image_path FROM artworks a JOIN live_stream s "
              "ON s.artwork_id=a.id WHERE s.id=" + stream2)
    check("stream artwork keeps the saved image", ".png" in row, f"artwork={row}")
except Exception as exc:
    import traceback
    traceback.print_exc()
    failures.append(f"exception: {exc}")
finally:
    try:
        author.save_screenshot(str(result_path("stream_result.png")))
    except Exception:
        pass
    author.quit()
    guest.quit()

print()
print("=" * 60)
if failures:
    print(f"FAILED {len(failures)}: " + "; ".join(failures))
    sys.exit(1)
print("ALL STREAM CHECKS PASSED")
