"""Measure the page number of every chapter kicker in a rendered PDF."""
import json
import pathlib
import sys

import pymupdf

KEYS = {f"ch{i}": f"CH {i:02d}" for i in range(1, 15)}
KEYS.update({f"app{x}": f"APPENDIX {x}" for x in "ABCD"})


def norm(text):
    """Chrome 的 letter-spacing 会在字符间插空格，统一去掉。"""
    return "".join(text.split())


def locate(pdf_path):
    doc = pymupdf.open(pdf_path)
    found = {}
    raw = [page.get_text("text") for page in doc]
    pages = [norm(t) for t in raw]
    for key, needle in KEYS.items():
        needle = norm(needle)
        hit = None
        for idx, text in enumerate(pages):
            if needle in text:
                hit = idx + 1
                break
        found[key] = hit
    return found, len(pages), raw


def main():
    pdf = sys.argv[1]
    found, total, pages = locate(pdf)
    print(f"TOTAL PAGES: {total}")
    missing = [k for k, v in found.items() if v is None]
    print("FOUND:", json.dumps(found, ensure_ascii=False))
    if missing:
        print("MISSING:", missing)
    # density report to spot awkward blank areas
    for i, text in enumerate(pages):
        lines = [ln for ln in text.splitlines() if ln.strip()]
        body = [ln for ln in lines if "树莓派开发指南" not in ln and "第 " not in ln]
        fill = min(100, int(len(body) / 42 * 100))
        flag = "  <-- SPARSE" if fill < 55 and body else ""
        tail = body[-1][:48] if body else "(EMPTY)"
        print(f"p{i+1:>2} lines={len(body):>3} fill~{fill:>3}% | {tail}{flag}")
    if len(sys.argv) > 2 and sys.argv[2] == "--write":
        out = pathlib.Path(sys.argv[3])
        out.write_text(json.dumps(found, ensure_ascii=False, indent=2), encoding="utf-8")
        print("written:", out)


if __name__ == "__main__":
    main()
