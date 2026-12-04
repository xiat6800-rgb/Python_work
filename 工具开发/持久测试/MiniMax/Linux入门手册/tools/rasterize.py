import pathlib, sys
import pypdfium2 as pdfium

pdf_path = pathlib.Path(sys.argv[1])
out_dir = pathlib.Path(sys.argv[2])
pages = [int(x) for x in sys.argv[3].split(",")]
out_dir.mkdir(parents=True, exist_ok=True)
pdf = pdfium.PdfDocument(str(pdf_path))
for p in pages:
    page = pdf[p - 1]
    bitmap = page.render(scale=110 / 72)
    img = bitmap.to_pil()
    out = out_dir / f"page-{p:02d}.png"
    img.save(out)
    print(out, img.size)
