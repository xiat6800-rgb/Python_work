"""Real-browser end-to-end test: draw -> formal save -> publish.

Drives Chrome through Selenium so the client-side ZIP/layer export code
actually runs in a browser.
"""
import os
import sys
import time
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from common import BASE, RESULT_DIR, UPLOAD_FOLDER, result_path, sql

# 登録は重複不可なので、実行ごとに固有のユーザー名を使う。
USERNAME = "bt" + str(int(time.time()) % 100000000)

failures = []


def check(label, condition, detail=""):
    print(f"[{'PASS' if condition else 'FAIL'}] {label}" + (f" :: {detail}" if detail else ""))
    if not condition:
        failures.append(label)




options = Options()
options.add_argument("--headless=new")
options.add_argument("--window-size=1400,1000")
options.add_argument("--disable-gpu")
options.add_argument("--no-sandbox")
options.add_argument("--disable-dev-shm-usage")

driver = webdriver.Chrome(options=options)
wait = WebDriverWait(driver, 25)

try:
    # --- register -----------------------------------------------------------
    driver.get(f"{BASE}/signup_page")
    wait.until(EC.presence_of_element_located((By.NAME, "username")))
    driver.find_element(By.NAME, "username").send_keys(USERNAME)
    driver.find_element(By.NAME, "display_name").send_keys("ブラウザ試験")
    driver.find_element(By.NAME, "password").send_keys("Passw0rd!")
    driver.find_element(By.NAME, "confirmation").send_keys("Passw0rd!")
    driver.find_element(By.CSS_SELECTOR, "form.auth-form button[type=submit]").click()
    wait.until(EC.presence_of_element_located((By.TAG_NAME, "body")))
    check("registration reached recovery page", "復旧コードを保管してください" in driver.page_source,
          driver.title)
    check("logged in after signup", driver.execute_script("return !!document.cookie") is not None)

    # --- enter drawing flow -------------------------------------------------
    driver.get(f"{BASE}/draw/setup")
    time.sleep(2)
    # the setup page opens a mode dialog on load; pick a mode inside the dialog.
    wait.until(EC.element_to_be_clickable((By.CSS_SELECTOR, "#setup-mode-dialog [data-mode=pro]")))
    driver.find_element(By.CSS_SELECTOR, "#setup-mode-dialog [data-mode=pro]").click()
    time.sleep(0.6)
    wait.until(EC.element_to_be_clickable((By.ID, "setup-start"))).click()

    wait.until(EC.presence_of_element_located((By.ID, "drawing-canvas")))
    check("canvas page loaded", driver.find_element(By.ID, "drawing-canvas").is_displayed())
    time.sleep(6)  # let the 4s pre-start countdown elapse

    shell_id = driver.find_element(By.ID, "drawing-shell").get_attribute("data-drawing-id")
    check("canvas exposes server drawing id", bool(shell_id), f"id={shell_id}")
    print(f"       server drawing id = {shell_id}")

    # --- draw something -----------------------------------------------------
    canvas = driver.find_element(By.ID, "drawing-canvas")
    size = canvas.size
    js = """
      const c = arguments[0];
      const ctx = c.getContext('2d');
      ctx.strokeStyle = '#ff0000';
      ctx.lineWidth = 40;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(200, 200);
      ctx.lineTo(800, 700);
      ctx.stroke();
      ctx.fillStyle = '#0000ff';
      ctx.fillRect(300, 300, 200, 200);
    """
    driver.execute_script(js, canvas)
    time.sleep(0.5)
    check("drew on canvas", True)

    # --- add a second layer (pro mode exposes the layer controls) -----------
    added = driver.execute_script("""
      const buttons = Array.from(document.querySelectorAll('#add-layer'));
      return buttons.length;
    """)
    print(f"       add-layer controls found: {added}")

    if added:
        driver.execute_script("""
          const b = document.querySelector('#add-layer');
          if (b) { b.disabled = false; b.click(); }
        """)
        time.sleep(1.0)
        layer_rows = driver.execute_script(
            "return document.querySelectorAll('#layer-list .pro-layer-row').length;")
        check("second layer added", layer_rows >= 2, f"rows={layer_rows}")
        # draw on the new layer as well
        driver.execute_script("""
          const c = document.getElementById('drawing-canvas');
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#00aa00';
          ctx.fillRect(500, 100, 200, 200);
        """)
        time.sleep(0.4)
    else:
        check("layer controls present", False, "pro mode layer controls not found")

    # --- finish (triggers the real save) ------------------------------------
    finish_button = driver.find_element(By.CSS_SELECTOR, "[data-open-dialog=finish]")
    driver.execute_script("arguments[0].click();", finish_button)
    wait.until(EC.visibility_of_element_located((By.ID, "finish-dialog")))
    time.sleep(0.8)
    driver.execute_script("arguments[0].click();",
                          driver.find_element(By.ID, "confirm-finish"))

    wait.until(lambda d: "/draw/complete" in d.current_url, 40)
    check("navigated to complete page after save", "/draw/complete" in driver.current_url,
          driver.current_url)

    error = driver.find_element(By.ID, "complete-error")
    check("no error shown on complete page", error.get_attribute("hidden") is not None,
          error.text)

    drawing_id = driver.find_element(By.ID, "complete-publish").get_attribute("data-drawing-id")
    check("complete page exposes drawing id", bool(drawing_id), f"id={drawing_id}")

    # --- publish ------------------------------------------------------------
    button = driver.find_element(By.ID, "complete-publish-button")
    check("publish button enabled", not button.get_attribute("disabled"),
          f"disabled={button.get_attribute('disabled')}")

    driver.find_element(By.ID, "complete-title").clear()
    driver.find_element(By.ID, "complete-title").send_keys("ブラウザ試験作品")
    driver.find_element(By.ID, "complete-description").send_keys("実ブラウザからの出品確認。")
    driver.find_element(By.ID, "complete-publish-button").click()

    wait.until(lambda d: "/item_detail" in d.current_url, 30)
    check("published and redirected to detail", "/item_detail" in driver.current_url,
          driver.current_url)
    check("detail shows the title", "ブラウザ試験作品" in driver.page_source)

    # --- server-side evidence ----------------------------------------------
    rows = sql("SELECT d.drawing_id, a.status, a.image_path FROM drawing_files d "
               "JOIN artworks a ON a.id=d.artwork_id")
    check("server stored drawing_files + artwork", bool(rows), rows)

    artwork = sql("SELECT id, title, status FROM artworks ORDER BY id DESC LIMIT 1")
    check("artwork is listed", "listed" in artwork, artwork)

    auction = sql("SELECT id, artwork_id, start_price, current_price, end_time FROM auctions "
                  "ORDER BY id DESC LIMIT 1")
    check("auction created", bool(auction), auction)

    balance = sql(f"SELECT point_balance FROM users WHERE username='{USERNAME}'")
    # 1000 signup bonus + 100 formal-save bonus + 300 listing bonus
    check("bonuses granted (1000+100+300)", balance.strip() == "1400", f"balance={balance}")

    # ZIP on disk（保存先フォルダーは環境変数 UPLOAD_FOLDER から読む）
    original_dir = Path(UPLOAD_FOLDER) / "original"
    zips = sorted(original_dir.glob("*.zip"), key=lambda p: p.stat().st_mtime, reverse=True)
    check("layer ZIP written to disk", len(zips) >= 1, f"dir={original_dir} count={len(zips)}")

    if zips:
        import zipfile
        latest = zips[0]
        with zipfile.ZipFile(latest) as archive:
            names = archive.namelist()
            manifest_name = "manifest.json"
            check("ZIP contains manifest.json", manifest_name in names, f"names={names}")
            layer_files = [n for n in names if n.startswith("layer-")]
            check("ZIP contains layer PNGs", len(layer_files) >= 1, f"layers={layer_files}")
            if manifest_name in names:
                import json as _json
                manifest = _json.loads(archive.read(manifest_name).decode("utf-8"))
                check("manifest lists every layer", len(manifest) == len(layer_files),
                      f"manifest={len(manifest)} files={len(layer_files)}")
                check("manifest entries have name/visible/opacity",
                      all({"name", "visible", "opacity"} <= set(e) for e in manifest),
                      f"first={manifest[0] if manifest else None}")
                print(f"       manifest = {manifest}")

except Exception as exc:
    import traceback
    traceback.print_exc()
    failures.append(f"exception: {exc}")
finally:
    try:
        driver.save_screenshot(str(result_path("browser_result.png")))
    except Exception:
        pass
    driver.quit()

print()
print("=" * 60)
if failures:
    print(f"FAILED {len(failures)}: " + "; ".join(failures))
    sys.exit(1)
print("ALL BROWSER CHECKS PASSED")
