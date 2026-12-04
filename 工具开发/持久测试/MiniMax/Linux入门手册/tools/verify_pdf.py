import json, pathlib, sys, warnings
warnings.filterwarnings("ignore")
from pypdf import PdfReader

pdf_path = pathlib.Path(sys.argv[1])
reader = PdfReader(str(pdf_path))
print("pages:", len(reader.pages))
p0 = reader.pages[0]
w = float(p0.mediabox.width); h = float(p0.mediabox.height)
print(f"page size: {w:.2f} x {h:.2f} pt  -> {'A4' if abs(w-595.276)<2 and abs(h-841.89)<2 else 'NOT A4'}")

total_links = 0
internal = []
external = []
for i, page in enumerate(reader.pages):
    annots = page.get("/Annots") or []
    for a in annots:
        a = a.get_object()
        total_links += 1
        act = a.get("/A")
        if act:
            act = act.get_object()
            uri = act.get("/URI")
            if uri:
                external.append((i+1, str(uri)))
            elif act.get("/S") == "/GoTo":
                internal.append((i+1, "dest"))
        elif a.get("/Dest") is not None:
            internal.append((i+1, "dest"))
print("total link annotations:", total_links)
print("external links:", len(external))
print("internal (goto) links:", len(internal))
from collections import Counter
c = Counter(u for _, u in external)
for u, n in c.most_common():
    print(f"   {n:>2}x {u}")
internal_by_page = Counter(p for p, _ in internal)
print("internal links per page:", dict(internal_by_page))

# outline / bookmarks
try:
    ol = reader.outline
    print("outline entries:", len(ol))
except Exception as e:
    print("outline: none", e)
