"""Check for content that spills outside the printable area, and list block heights."""
import pymupdf

MM = 72 / 25.4
LEFT, RIGHT, TOP, BOT = 16 * MM, 16 * MM, 18 * MM, 16 * MM

doc = pymupdf.open("build/pass1.pdf")
w, h = doc[0].rect.width, doc[0].rect.height
print(f"page {w/MM:.1f} x {h/MM:.1f} mm, {doc.page_count} pages")

bad = 0
for pno, page in enumerate(doc, 1):
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            for span in line["spans"]:
                x0, y0, x1, y1 = span["bbox"]
                if x1 > w - RIGHT + 3 or x0 < LEFT - 3 or y1 > h - BOT + 6:
                    bad += 1
                    print(f"p{pno} overflow x0={x0/MM:.1f} x1={x1/MM:.1f} "
                          f"y1={y1/MM:.1f} :: {span['text'][:40]!r}")
print("overflow spans:", bad)
