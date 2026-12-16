"""Fill the TOC page numbers measured from pass-1 into the HTML source."""
import json
import pathlib
import re
import sys

src, mapfile, dst = sys.argv[1], sys.argv[2], sys.argv[3]
html = pathlib.Path(src).read_text(encoding="utf-8")
pages = json.loads(pathlib.Path(mapfile).read_text(encoding="utf-8"))

missing = [k for k, v in pages.items() if not v]
if missing:
    raise SystemExit(f"no page found for: {missing}")

def repl(m):
    key = m.group(1)
    return f'<span class="p" data-page="{key}">{pages[key]}</span>'

out, n = re.subn(r'<span class="p" data-page="([^"]+)">\d*--?</span>', repl, html)
if n == 0:
    out, n = re.subn(r'<span class="p" data-page="([^"]+)">--</span>', repl, html)
print(f"patched {n} TOC rows")
pathlib.Path(dst).write_text(out, encoding="utf-8")
