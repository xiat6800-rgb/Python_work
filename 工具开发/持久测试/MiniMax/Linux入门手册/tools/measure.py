import sys, json, re, pathlib, warnings
warnings.filterwarnings("ignore")
import pdfplumber

pdf_path = sys.argv[1]
keys = {
 "guide": "00 · guide", "ch1": "01 · roadmap", "ch2": "02 · environment", "ch3": "03 · shell basics",
 "ch4": "04 · filesystem", "ch5": "05 · text toolkit", "ch6": "06 · users", "ch7": "07 · processes",
 "ch8": "08 · packages", "ch9": "09 · scripting", "ch10": "10 · network", "appa": "appendix a",
 "appb": "appendix b", "appc": "appendix c", "appd": "appendix d"}

pages = []
with pdfplumber.open(pdf_path) as pdf:
    for pg in pdf.pages:
        pages.append((pg.extract_text() or "").lower())

found = {}
for k, v in keys.items():
    for i, t in enumerate(pages):
        if v in t:
            found[k] = i + 1
            break
    else:
        found[k] = None

print("TOTAL PAGES:", len(pages))
print(json.dumps(found, ensure_ascii=False))
print("--- density ---")
for i, t in enumerate(pages):
    lines = [l for l in t.splitlines() if l.strip()]
    # drop header/footer noise lines
    body = [l for l in lines if "入门学习手册" not in l and "第 " not in l and "页 / 共" not in l]
    fill = min(100, int(len(body) / 40 * 100))
    flag = "  <-- SPARSE" if fill < 66 and len(body) > 0 else ""
    print(f"p{i+1:>2} bodylines={len(body):>3} fill~{fill:>3}% | {(body[-1] if body else '(EMPTY)')[:56]}{flag}")

if len(sys.argv) > 2 and sys.argv[2] == "--write":
    out = pathlib.Path(sys.argv[3])
    out.write_text(json.dumps(found, ensure_ascii=False, indent=2), encoding="utf-8")
    print("written:", out)
