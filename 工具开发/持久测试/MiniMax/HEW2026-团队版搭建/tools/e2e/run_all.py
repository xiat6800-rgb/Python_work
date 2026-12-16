# -*- coding: utf-8 -*-
"""回帰テストの入口。

    python tools/e2e/run_all.py                 # サーバーを起動して全スイートを実行
    python tools/e2e/run_all.py --no-server     # 起動済みのサーバーを使う
    python tools/e2e/run_all.py --only browser,access
    python tools/e2e/run_all.py --prepare       # 実行前にテスト用DBを作り直す

環境変数:
    HEW_TEST_DB        テスト用データベース名（既定 hew_test）
    HEW_TEST_BASE_URL  対象のURL（既定 http://127.0.0.1:5000）
    HEW_ALLOW_NONTEST_DB=1
                      テスト用DB以外を使う場合のみ指定します（本番DB禁止）。

スイートが1つでも失敗したら終了コードは 1 になります。
"""

import argparse
import os
import re
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parents[1]

# 実行順（フィクスチャを共有するため固定します）。
SUITES = [
    "browser_test.py",
    "confirm_test.py",
    "autobid_test.py",
    "autobid_match_test.py",
    "balance_test.py",
    "favorite_test.py",
    "points_test.py",
    "stream_test.py",
    "comment_test.py",
    "admin_test.py",
    "access_test.py",
    "edge_test.py",
    "align_test.py",
    "test_save_draft_assets.py",
]


def load_dotenv_file(path):
    """.env を読みます（環境変数が優先されます）。"""
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())


def test_database_url(base_url):
    """元の DATABASE_URL のDB名だけをテスト用DBへ差し替えます。"""
    parts = urlsplit(base_url)
    return urlunsplit(
        (parts.scheme, parts.netloc, "/" + os.environ["HEW_TEST_DB"], "", "")
    )


def wait_for_server(base_url, timeout=40):
    """サーバーが応答するまで待ちます。"""
    import urllib.error
    import urllib.request

    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(base_url + "/", timeout=5) as response:
                if response.status < 500:
                    return True
        except urllib.error.HTTPError as exc:
            if exc.code < 500:
                return True
        except Exception:
            pass
        time.sleep(1)
    return False


def start_server(env):
    """main.py の通常起動（waitress）と同じ構成でアプリを起動します。"""
    return subprocess.Popen(
        [sys.executable, "main.py"],
        cwd=str(REPO_ROOT / "kakusyon"),
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.STDOUT,
    )


def run_suite(name, env):
    """スイートを1本実行して (終了コード, PASS数, FAIL数) を返します。"""
    result = subprocess.run(
        [sys.executable, str(HERE / name)],
        cwd=str(HERE),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=900,
    )
    output = (result.stdout or "") + (result.stderr or "")
    passed = len(re.findall(r"\[PASS\]|^PASS\s", output, flags=re.MULTILINE))
    failed = len(re.findall(r"\[FAIL\]|^FAIL\s", output, flags=re.MULTILINE))
    if result.returncode != 0:
        # 失敗時は完全な例外スタックを表示し、CI ログだけで原因を追えるようにする。
        print(output.rstrip())
    else:
        for line in output.splitlines():
            if "[FAIL]" in line:
                print("    " + line)
    return result.returncode, passed, failed


def main():
    parser = argparse.ArgumentParser(description="回帰テストを実行します。")
    parser.add_argument("--no-server", action="store_true", help="起動済みのサーバーを使います。")
    parser.add_argument("--prepare", action="store_true", help="実行前にテスト用DBを作り直します。")
    parser.add_argument("--only", default="", help="カンマ区切りでスイートを指定します。")
    args = parser.parse_args()

    load_dotenv_file(REPO_ROOT / ".env")
    os.environ.setdefault("HEW_TEST_DB", "hew_test")
    os.environ.setdefault("HEW_TEST_BASE_URL", "http://127.0.0.1:5000")
    os.environ.setdefault(
        "HEW_TEST_PORT", str(urlsplit(os.environ["HEW_TEST_BASE_URL"]).port or 5000)
    )

    test_db = os.environ["HEW_TEST_DB"]
    if "test" not in test_db.lower() and os.environ.get("HEW_ALLOW_NONTEST_DB") != "1":
        raise SystemExit(
            f"中止: '{test_db}' はテスト用データベースではありません。"
            " HEW_TEST_DB を test を含む名にするか、HEW_ALLOW_NONTEST_DB=1 を指定してください。"
        )

    base_url = os.environ["HEW_TEST_BASE_URL"].rstrip("/")
    os.environ["DATABASE_URL"] = test_database_url(os.environ["DATABASE_URL"])

    env = dict(os.environ)
    env["HEW_TEST_DB"] = test_db
    env["HEW_TEST_BASE_URL"] = base_url
    env["PYTHONPATH"] = str(HERE) + os.pathsep + env.get("PYTHONPATH", "")
    env["PYTHONIOENCODING"] = "utf-8"

    if args.prepare:
        subprocess.run([sys.executable, str(HERE / "prepare_db.py"), "--drop"], env=env, check=True)

    server = None
    if not args.no_server:
        server = start_server(env)
        if not wait_for_server(base_url):
            server.terminate()
            raise SystemExit(f"サーバーが応答しませんでした: {base_url}")

    suites = SUITES
    if args.only:
        wanted = {name.strip() for name in args.only.split(",") if name.strip()}
        suites = [name for name in SUITES if name in wanted or name.replace("_test.py", "") in wanted]

    summary = []
    try:
        for name in suites:
            print(f"===== {name} =====")
            code, passed, failed = run_suite(name, env)
            status = "PASS" if code == 0 and failed == 0 else "FAIL"
            summary.append((name, status, passed, failed, code))
            print(f"  {status}  pass={passed} fail={failed} exit={code}")
    finally:
        if server is not None:
            server.terminate()
            try:
                server.wait(timeout=10)
            except subprocess.TimeoutExpired:
                server.kill()

    print("=" * 60)
    for name, status, passed, failed, code in summary:
        print(f"{status}  {name:<28} pass={passed:<3} fail={failed:<3} exit={code}")
    broken = [row for row in summary if row[1] != "PASS"]
    if broken:
        print(f"FAILED {len(broken)} suites")
        return 1
    print("ALL SUITES PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
