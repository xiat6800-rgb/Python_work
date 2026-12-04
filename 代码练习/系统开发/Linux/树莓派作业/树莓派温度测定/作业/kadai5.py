#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""IO21-05 温度・湿度の計測 / kadai5.py

【要件】
  1. 温度・湿度センサー (DHT11) を用いて温度・湿度を計測する。
  2. 計測は 1 分毎に行う。
  3. 計測時刻・温度・湿度の 3 項目を CSV ファイルに追記保存する。
       - 時刻      : yyyy-mm-dd hh:mm:ss
       - 温度・湿度: %5.1f 形式 (999.9) / 小数点以下第 1 位
  4. プログラムの停止は [CTRL]+[C] で行う。

【CSV ファイル】
  1. 文字コード : UTF-8
  2. 改行コード : CR+LF (0x0d, 0x0a)
  3. ファイル名 : kadai5.csv

実行方法:
    python3 kadai5.py            # 1 分毎に計測（[CTRL]+[C] で停止）
    python3 kadai5.py --once     # 1 回だけ計測（配線の動作確認用）
"""

from __future__ import annotations

import argparse
import csv
import os
import sys
import time
from datetime import datetime

# ---------------------------------------------------------------------------
# 設定（配線に合わせて変更する）
# ---------------------------------------------------------------------------
DHT_PIN_BCM = 4          # レガシー Adafruit_DHT 用の GPIO 番号 (BCM 番号)
DHT_PIN_BOARD = "D4"     # adafruit-circuitpython-dht 用のボード名 (D4 = GPIO4)

INTERVAL_SEC = 60        # 計測間隔（要件: 1 分毎）

CSV_FILENAME = "kadai5.csv"
CSV_ENCODING = "utf-8"
CSV_LINETERMINATOR = "\r\n"     # 要件: CR+LF (0x0d, 0x0a)

TIME_FORMAT = "%Y-%m-%d %H:%M:%S"
VALUE_FORMAT = "%5.1f"          # 要件: %5.1f 形式 (999.9)

READ_RETRIES = 3         # 1 回の計測での再試行回数
RETRY_WAIT_SEC = 2.0     # 再試行までの待ち時間（DHT11 は 1 秒間隔以上あける）
CYCLE_SLACK_SEC = 8.0    # 次の周期に食い込まないよう残しておく余裕（秒）
WARMUP_SEC = 1.0         # 起動直後の 1 回目の読み取りを捨ててから待つ秒数

# 明らかに異常な値は記録しない
TEMPERATURE_RANGE = (-20.0, 60.0)
# 湿度 0.0% は DHT11 の起動直後ノイズ（温湿度とも 0 付近になる）なので弾く
HUMIDITY_RANGE = (1.0, 100.0)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CSV_PATH = os.path.join(BASE_DIR, CSV_FILENAME)


class SensorError(Exception):
    """DHT11 の読み取りに失敗したことを表す例外。"""


# ---------------------------------------------------------------------------
# センサー読み取り（利用可能なライブラリを自動で選ぶ）
# ---------------------------------------------------------------------------
def _backend_circuitpython():
    """adafruit-circuitpython-dht を使う（Raspberry Pi OS Bookworm 推奨）。"""
    import board
    import adafruit_dht

    if not hasattr(board, DHT_PIN_BOARD):
        raise ImportError(f"board に {DHT_PIN_BOARD} がありません")

    pin = getattr(board, DHT_PIN_BOARD)
    device = adafruit_dht.DHT11(pin, use_pulseio=False)

    def read():
        temperature = device.temperature
        humidity = device.humidity
        if temperature is None or humidity is None:
            raise SensorError("センサーから値が返りませんでした")
        return float(temperature), float(humidity)

    return read, device.exit


def _backend_legacy():
    """レガシーな Adafruit_DHT ライブラリを使う。"""
    import Adafruit_DHT

    def read():
        humidity, temperature = Adafruit_DHT.read_retry(
            Adafruit_DHT.DHT11,
            DHT_PIN_BCM,
            retries=READ_RETRIES,
            delay_seconds=RETRY_WAIT_SEC,
        )
        if temperature is None or humidity is None:
            raise SensorError("センサーから値が返りませんでした")
        return float(temperature), float(humidity)

    return read, lambda: None


BACKENDS = (
    ("adafruit-circuitpython-dht", _backend_circuitpython),
    ("Adafruit_DHT", _backend_legacy),
)


def open_sensor():
    """利用できるバックエンドでセンサーを開き、(read, close) を返す。"""
    problems = []
    for name, factory in BACKENDS:
        try:
            read, close = factory()
        except Exception as exc:  # ライブラリ未導入・ピン不正など
            problems.append(f"{name}: {exc}")
            continue
        print(f"[情報] 使用ライブラリ: {name}")
        return read, close

    details = "\n".join(f"  - {problem}" for problem in problems)
    raise SystemExit(
        "DHT11 を読み取れるライブラリが見つかりませんでした:\n"
        f"{details}\n"
        "README.md の「準備」を参照してライブラリを導入してください。"
    )


def read_with_retry(read):
    """数回再試行し、(温度, 湿度) を返す。失敗時は SensorError。"""
    last_error = SensorError("計測に失敗しました")
    for attempt in range(1, READ_RETRIES + 1):
        try:
            temperature, humidity = read()
        except SensorError as exc:
            last_error = exc
        except Exception as exc:  # チェックサムエラー等
            last_error = SensorError(str(exc))
        else:
            if (
                TEMPERATURE_RANGE[0] <= temperature <= TEMPERATURE_RANGE[1]
                and HUMIDITY_RANGE[0] <= humidity <= HUMIDITY_RANGE[1]
            ):
                return temperature, humidity
            last_error = SensorError(f"異常値 (温度={temperature}, 湿度={humidity})")

        if attempt < READ_RETRIES:
            time.sleep(RETRY_WAIT_SEC)

    raise last_error


# ---------------------------------------------------------------------------
# CSV 出力
# ---------------------------------------------------------------------------
def format_row(measured_at: datetime, temperature: float, humidity: float):
    """CSV の 1 行（時刻・温度・湿度）を組み立てる。"""
    return [
        measured_at.strftime(TIME_FORMAT),
        VALUE_FORMAT % temperature,
        VALUE_FORMAT % humidity,
    ]


def append_row(row, path: str = CSV_PATH) -> None:
    """1 行を追記する。文字コード UTF-8 / 改行コード CR+LF を保証する。"""
    with open(path, "a", encoding=CSV_ENCODING, newline="") as handle:
        writer = csv.writer(handle, lineterminator=CSV_LINETERMINATOR)
        writer.writerow(row)
        handle.flush()
        os.fsync(handle.fileno())


def warm_up(read) -> None:
    """起動直後の読み取りを 1 回捨てる。

    DHT11 は電源投入直後の最初の読み取りが不安定で、
    0.8℃ / 0.0% のような無意味な値を返すことがあるため。
    """
    try:
        read()
    except SensorError:
        pass
    except Exception:
        pass
    time.sleep(WARMUP_SEC)


def measure_once(read, path: str = CSV_PATH):
    """1 回計測して CSV に追記し、追記した行を返す。"""
    measured_at = datetime.now()
    temperature, humidity = read_with_retry(read)
    row = format_row(measured_at, temperature, humidity)
    append_row(row, path)
    print(f"{','.join(row)}  -> {os.path.basename(path)} に追記しました")
    return row


# ---------------------------------------------------------------------------
# メインループ
# ---------------------------------------------------------------------------
def run(read, interval: int = INTERVAL_SEC, path: str = CSV_PATH) -> None:
    """interval 秒毎に計測を続ける。停止は [CTRL]+[C]。

    読み取りに失敗しても、同じ周期のうちは再試行して
    欠測行が出にくくする（それでも取れなければ次の周期に進む）。
    """
    next_at = time.monotonic()
    while True:
        next_at += interval

        while True:
            try:
                measure_once(read, path)
                break
            except SensorError as exc:
                remaining = next_at - time.monotonic() - CYCLE_SLACK_SEC
                if remaining <= 0:
                    print(
                        f"[警告] 計測できませんでした（次の周期まで待ちます）: {exc}",
                        file=sys.stderr,
                    )
                    break
                wait = min(RETRY_WAIT_SEC, remaining)
                print(f"[注意] 読み取り失敗 -> {wait:.0f} 秒後に再試行します: {exc}", file=sys.stderr)
                time.sleep(wait)

        wait = next_at - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        else:  # 計測に時間がかかり遅れた場合は基準を取り直す
            next_at = time.monotonic()


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        description="DHT11 で温度・湿度を 1 分毎に計測し、kadai5.csv に追記します。"
    )
    parser.add_argument(
        "--once", action="store_true", help="1 回だけ計測して終了（動作確認用）"
    )
    parser.add_argument("--csv", default=CSV_PATH, help=argparse.SUPPRESS)
    args = parser.parse_args(argv)

    read, close = open_sensor()
    try:
        warm_up(read)
        if args.once:
            measure_once(read, args.csv)
        else:
            print(f"[情報] 保存先: {args.csv}")
            print("[情報] 停止するには [CTRL]+[C] を押してください。")
            run(read, INTERVAL_SEC, args.csv)
    except KeyboardInterrupt:
        print("\n[情報] [CTRL]+[C] を検出しました。計測を終了します。")
    except SensorError as exc:
        print(f"[エラー] {exc}", file=sys.stderr)
        return 1
    finally:
        try:
            close()
        except Exception:
            pass

    return 0


if __name__ == "__main__":
    sys.exit(main())
