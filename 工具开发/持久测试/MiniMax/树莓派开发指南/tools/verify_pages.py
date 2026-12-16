"""Verify that adding TOC page numbers did not shift pagination."""
import json
import sys

import pymupdf

KEYS = {f"ch{i}": f"CH {i:02d}" for i in range(1, 15)}
KEYS.update({f"app{x}": f"APPENDIX {x}" for x in "ABCD"})

TITLES = {
    "ch1": "01 · 选型：这台机器要干几年",
    "ch2": "02 · 装机：从空白卡到能 SSH 的机器",
    "ch3": "03 · 系统基础：Trixie 上你该知道的变更",
    "ch4": "04 · 远程开发环境：SSH、VS Code 与组网",
    "ch5": "05 · 存储与可靠性：SD 卡是耗材",
    "ch6": "06 · GPIO：电气规矩与 libgpiod 新世界",
    "ch7": "07 · 总线：I2C / SPI / UART / 1-Wire / PWM",
    "ch8": "08 · 相机与视觉：rpicam 与 picamera2",
    "ch9": "09 · 把程序变成服务：systemd 实操",
    "ch10": "10 · 容器与交付：ARM64 上的 Docker 与 CI",
    "ch11": "11 · 性能、温度与电源",
    "ch12": "12 · 网络与云安全实验台",
    "ch13": "13 · 故障排查手册",
    "ch14": "14 · 实战：一台能自愈的边缘采集节点",
    "appA": "A · 命令速查",
    "appB": "B · config.txt 与 cmdline.txt 常用项",
    "appC": "C · 40 针引脚对照表",
    "appD": "D · 参考资料与延伸阅读",
}


def scan(pdf_path):
    doc = pymupdf.open(pdf_path)
    pages = ["".join(p.get_text("text").split()) for p in doc]
    found = {}
    for key, needle in KEYS.items():
        needle = "".join(needle.split())
        found[key] = next((i + 1 for i, t in enumerate(pages) if needle in t), None)
    return found, len(pages)


def main():
    pdf, mapfile = sys.argv[1], sys.argv[2]
    expected = json.loads(open(mapfile, encoding="utf-8").read())
    actual, total = scan(pdf)
    drift = {k: (expected.get(k), actual[k]) for k in actual if expected.get(k) != actual[k]}
    if drift:
        print("PAGINATION DRIFT:", drift)
        sys.exit(1)

    sections = {k: {"page": v, "title": TITLES[k]} for k, v in actual.items()}
    with open("build/sections.json", "w", encoding="utf-8") as f:
        json.dump(sections, f, ensure_ascii=False, indent=2)
    print(f"pagination stable ({total} pages), sections.json written")


if __name__ == "__main__":
    main()
