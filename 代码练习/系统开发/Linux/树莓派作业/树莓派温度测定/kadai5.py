#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""IO21-05 温度・湿度の計測

DHT11 センサーで 1 分ごとに温度・湿度を測定し、
kadai5.csv に追記保存する。プログラムの停止は [CTRL]+[C]。
"""

import csv
import time
from datetime import datetime

CSV_FILE = "kadai5.csv"
INTERVAL_SEC = 60
PIN = 4  # DHT11 のデータ線（BCM 番号）


def open_sensor():
    """センサーを初期化し、(読み取り関数, 終了処理) を返す。"""
    try:
        import adafruit_dht
        import board
    except ImportError:
        # 旧ライブラリ Adafruit_DHT がインストールされている場合
        import Adafruit_DHT

        def read():
            humidity, temperature = Adafruit_DHT.read_retry(Adafruit_DHT.DHT11, PIN)
            return temperature, humidity

        return read, lambda: None

    dht = adafruit_dht.DHT11(board.D4)

    def read():
        try:
            return dht.temperature, dht.humidity
        except RuntimeError:
            return None, None

    return read, dht.exit


def write_csv(time_text, temperature, humidity):
    """1 件分を CSV に追記する（UTF-8・改行 CR+LF）。"""
    with open(CSV_FILE, "a", encoding="utf-8", newline="") as f:
        writer = csv.writer(f, lineterminator="\r\n")
        writer.writerow(
            [
                time_text,
                f"{temperature:5.1f}",
                f"{humidity:5.1f}",
            ]
        )


def main():
    read, close = open_sensor()
    try:
        while True:
            temperature, humidity = read()
            if temperature is None or humidity is None:
                print("センサーの読み取りに失敗しました")
            else:
                now = datetime.now()
                time_text = now.strftime("%Y-%m-%d %H:%M:%S")
                write_csv(time_text, temperature, humidity)
                print(f"{time_text}, {temperature:5.1f}, {humidity:5.1f}")
            time.sleep(INTERVAL_SEC)
    except KeyboardInterrupt:
        print("\n計測を終了しました")
    finally:
        close()


if __name__ == "__main__":
    main()
