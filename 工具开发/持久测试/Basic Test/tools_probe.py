import pymupdf, json, collections
p = r"attachments/5a96fb27809f/後期カレンダー_IH12B (1).pdf"
d = pymupdf.open(p)
print("pages", d.page_count)
for i,pg in enumerate(d):
    print("page",i,"size",pg.rect)
    ws = pg.get_text("words")
    print("words",len(ws))
    # unique y bands
    ys = sorted(set(round(w[1],1) for w in ws))
    print("y count",len(ys))
    xs = sorted(set(round(w[0],1) for w in ws))
    print("x count",len(xs))
    dr = pg.get_drawings()
    print("drawings",len(dr))
