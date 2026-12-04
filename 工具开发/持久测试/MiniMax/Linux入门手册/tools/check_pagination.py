"""Confirm the final rendered PDF still places each section on the page the TOC claims."""
import json, pathlib, sys, warnings
warnings.filterwarnings("ignore")
import pdfplumber

pdf_path, map_path = sys.argv[1], sys.argv[2]
pages = json.loads(pathlib.Path(map_path).read_text(encoding="utf-8"))
keys = {
 "guide": "00 · guide", "ch1": "01 · roadmap", "ch2": "02 · environment", "ch3": "03 · shell basics",
 "ch4": "04 · filesystem", "ch5": "05 · text toolkit", "ch6": "06 · users", "ch7": "07 · processes",
 "ch8": "08 · packages", "ch9": "09 · scripting", "ch10": "10 · network", "appa": "appendix a",
 "appb": "appendix b", "appc": "appendix c", "appd": "appendix d"}

texts = []
with pdfplumber.open(pdf_path) as pdf:
    for pg in pdf.pages:
        texts.append((pg.extract_text() or "").lower())

bad = []
for pid, expected in pages.items():
    needle = keys[pid]
    actual = next((i + 1 for i, t in enumerate(texts) if needle in t), None)
    if actual != expected:
        bad.append((pid, expected, actual))

if bad:
    print("PAGINATION DRIFT:")
    for pid, exp, act in bad:
        print(f"  {pid}: toc says {exp}, actual {act}")
    sys.exit(1)
print(f"pagination OK for {len(pages)} sections across {len(texts)} pages")
