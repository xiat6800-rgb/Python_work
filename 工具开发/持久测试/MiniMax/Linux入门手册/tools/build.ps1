$ErrorActionPreference = 'Continue'
$base = Split-Path -Parent $PSScriptRoot
$render = "C:\Users\12764\.minimax\.builtin-skills\pdf\scripts\render_html.cjs"
$out = Join-Path $base "Linux入门学习手册.pdf"
$log = Join-Path $base "build/build.log"

Write-Output "[1/6] render pass1 (unpatched TOC)"
node $render --in "$base/src/body.html" --out "$base/build/body_pass1.pdf" --format A4 --margin "18mm 16mm 16mm 16mm" --wait 1500
if ($LASTEXITCODE -ne 0) { Write-Error "render pass1 failed"; exit 1 }

Write-Output "[2/6] measure page map"
python "$base/tools/measure.py" "$base/build/body_pass1.pdf" --write "$base/build/toc_pages.json" > "$base/build/measure.txt" 2>> $log
if ($LASTEXITCODE -ne 0) { Write-Error "measure failed"; exit 1 }

Write-Output "[3/6] patch TOC page numbers"
python "$base/tools/patch_toc.py" "$base/src/body.html" "$base/build/toc_pages.json" "$base/src/body_final.html"
if ($LASTEXITCODE -ne 0) { throw "patch failed" }

Write-Output "[4/6] render final body (no header/footer)"
node $render --in "$base/src/body_final.html" --out "$base/build/body_naked.pdf" --format A4 --margin "18mm 16mm 16mm 16mm" --wait 1500
if ($LASTEXITCODE -ne 0) { throw "render final failed" }

Write-Output "[5/6] verify pagination unchanged"
python "$base/tools/check_pagination.py" "$base/build/body_naked.pdf" "$base/build/toc_pages.json" 2>> $log
if ($LASTEXITCODE -ne 0) { Write-Error "pagination drifted - re-run needed"; exit 1 }

Write-Output "[6/6] decorate (header/footer + bookmarks)"
python "$base/tools/decorate.py" "$base/build/body_naked.pdf" $out "$base/build/sections.json"
if ($LASTEXITCODE -ne 0) { throw "decorate failed" }

Write-Output "done -> $out"
