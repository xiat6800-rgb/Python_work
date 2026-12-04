import json, pathlib, re, sys

html_path = pathlib.Path(sys.argv[1])
pages_json = pathlib.Path(sys.argv[2])
out_path = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else html_path

pages = json.loads(pages_json.read_text(encoding="utf-8"))
text = html_path.read_text(encoding="utf-8")

missing = [k for k, v in pages.items() if v is None]
if missing:
    raise SystemExit(f"missing page numbers for: {missing}")

def repl(m):
    key = m.group(1)
    return str(pages[key])

patched = re.sub(r"@@P:([a-z0-9]+)@@", repl, text)
out_path.write_text(patched, encoding="utf-8")
print(f"patched {len(re.findall(r'@@P:', text))} TOC page refs -> {out_path}")
