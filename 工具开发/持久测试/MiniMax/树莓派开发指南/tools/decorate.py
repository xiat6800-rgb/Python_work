"""Stamp running header / footer and PDF bookmarks onto the rendered guide."""
import json
import pathlib
import sys
from io import BytesIO

from pypdf import PdfReader, PdfWriter
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

FONT_REG = r"C:\Windows\Fonts\msyh.ttc"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
pdfmetrics.registerFont(TTFont("MSYH", FONT_REG, subfontIndex=0))
pdfmetrics.registerFont(TTFont("MSYHBD", FONT_BOLD, subfontIndex=0))

MM = 72 / 25.4
M_TOP, M_BOT, M_SIDE = 18 * MM, 16 * MM, 16 * MM

DOC_TITLE = "树莓派开发指南"
FOOTER_LEFT = "Raspberry Pi OS Trixie 基线 · v1.0"
ACCENT = (0.639, 0.086, 0.259)   # #A31642
GREY = (0.478, 0.424, 0.455)
RULE = (0.898, 0.855, 0.871)


def section_for_page(page_no, ordered):
    starts = [t for _pid, start, t in ordered if start == page_no]
    if starts:
        return starts[0]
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
    ordered = sorted(([pid, v["page"], v["title"]] for pid, v in meta.items()),
                     key=lambda x: x[1])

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
            c.setStrokeColorRGB(*RULE)
            c.setLineWidth(0.5)
            c.line(M_SIDE, h - M_TOP, w - M_SIDE, h - M_TOP)
            c.setFont("MSYH", 7.6)
            c.setFillColorRGB(*GREY)
            c.drawString(M_SIDE, h - M_TOP + 11, DOC_TITLE)
            if sec:
                c.drawRightString(w - M_SIDE, h - M_TOP + 11, sec)
            c.line(M_SIDE, M_BOT, w - M_SIDE, M_BOT)
            c.drawString(M_SIDE, M_BOT - 13, FOOTER_LEFT)
            c.setFillColorRGB(*ACCENT)
            c.setFont("MSYHBD", 8)
            c.drawRightString(w - M_SIDE, M_BOT - 13, f"第 {page_no} 页 / 共 {total} 页")
            c.save()
            buf.seek(0)
            overlay = PdfReader(buf).pages[0]
            writer.add_page(page)
            writer.pages[-1].merge_page(overlay)
        else:
            writer.add_page(page)

    for pid, pno, title in ordered:
        writer.add_outline_item(title, pno - 1)

    writer.add_metadata({
        "/Title": DOC_TITLE,
        "/Subject": "Raspberry Pi OS Trixie 上的装机、GPIO、总线、服务化与云安全实验台",
        "/Author": "Chatbox",
        "/Creator": "Chrome headless + PyMuPDF/pypdf",
    })
    with open(dst, "wb") as f:
        writer.write(f)
    print(f"decorated {total} pages -> {dst} (bookmarks: {len(ordered)})")


if __name__ == "__main__":
    main()
