"""Overlay running header / footer + PDF bookmarks onto a rendered HTML->PDF.

Usage: python decorate.py <in.pdf> <out.pdf> <section_map.json>
Section map: {section_id: {"page": n, "title": "..."}}  (page = 1-based)
Page 1 (cover) keeps a clean page: no header, no footer.
"""
import json, pathlib, sys
from io import BytesIO
from pypdf import PdfReader, PdfWriter
from pypdf.generic import RectangleObject
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

FONT_REG = r"C:\Windows\Fonts\msyh.ttc"
FONT_BOLD = r"C:\Windows\12764\.minimax\fonts\msyhbd.ttc"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"

pdfmetrics.registerFont(TTFont("MSYH", FONT_REG, subfontIndex=0))
pdfmetrics.registerFont(TTFont("MSYHBD", FONT_BOLD, subfontIndex=0))

MM = 72 / 25.4
M_TOP, M_BOT, M_SIDE = 18 * MM, 16 * MM, 16 * MM

DOC_TITLE = "Linux 入门学习手册"
FOOTER_LEFT = "基于微信读书 Linux 主题书目精选 · v1.0"
ACCENT = (0.086, 0.396, 0.204)   # #166534
GREY = (0.478, 0.525, 0.553)    # #7A868E
RULE = (0.863, 0.890, 0.906)    # #DCE3E7


def section_for_page(page_no, ordered):
    """Section that owns most of the page: if a section starts on this page it
    wins (it owns the top of the page), otherwise the last one started earlier."""
    starts_here = [t for _pid, start, t in ordered if start == page_no]
    if starts_here:
        return starts_here[0]
    title = None
    for _pid, start, stitle in ordered:
        if start <= page_no:
            title = stitle
        else:
            break
    return title


def main():
    src, dst, mapfile = sys.argv[1], sys.argv[2], sys.argv[3]
    meta = json.loads(pathlib.Path(mapfile).read_text(encoding="utf-8"))
    ordered = sorted(([pid, v["page"], v["title"]] for pid, v in meta.items()), key=lambda x: x[1])

    reader = PdfReader(src)
    writer = PdfWriter()
    total = len(reader.pages)

    for idx, page in enumerate(reader.pages):
        page_no = idx + 1
        w = float(page.mediabox.width)
        h = float(page.mediabox.height)

        if page_no > 1:
            buf = BytesIO()
            c = canvas.Canvas(buf, pagesize=(w, h))
            sec = section_for_page(page_no, ordered)
            # header rule + text
            c.setStrokeColorRGB(*RULE)
            c.setLineWidth(0.5)
            c.line(M_SIDE, h - M_TOP, w - M_SIDE, h - M_TOP)
            c.setFont("MSYH", 8)
            c.setFillColorRGB(*GREY)
            c.drawString(M_SIDE, h - M_TOP + 12, DOC_TITLE)
            if sec:
                c.setFont("MSYH", 8)
                c.drawRightString(w - M_SIDE, h - M_TOP + 12, sec)
            # footer rule + text
            c.line(M_SIDE, M_BOT, w - M_SIDE, M_BOT)
            c.setFont("MSYH", 8)
            c.setFillColorRGB(*GREY)
            c.drawString(M_SIDE, M_BOT - 13, FOOTER_LEFT)
            c.setFillColorRGB(*ACCENT)
            c.drawRightString(w - M_SIDE, M_BOT - 13, f"第 {page_no} 页 / 共 {total} 页")
            c.save()
            buf.seek(0)
            overlay = PdfReader(buf).pages[0]
            writer.add_page(page)
            writer.pages[-1].merge_page(overlay)
        else:
            writer.add_page(page)

    # bookmarks mirroring the visible TOC
    for pid, pno, title in ordered:
        writer.add_outline_item(title, pno - 1)

    with open(dst, "wb") as f:
        writer.write(f)
    print(f"decorated {total} pages -> {dst} (bookmarks: {len(ordered)})")


if __name__ == "__main__":
    main()
