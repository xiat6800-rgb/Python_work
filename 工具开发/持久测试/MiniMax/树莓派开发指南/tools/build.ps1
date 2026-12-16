$ErrorActionPreference = "Stop"
$base = Split-Path -Parent $PSScriptRoot
$out = Join-Path $base "build/guide_decorated.pdf"
$py = "python"

Write-Output "[1/5] render pass1"
& powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "render.ps1") `
    -Src (Join-Path $base "src/guide.html") -Dst (Join-Path $base "build/pass1.pdf")

Write-Output "[2/5] measure chapter pages"
& $py (Join-Path $PSScriptRoot "measure.py") (Join-Path $base "build/pass1.pdf") --write (Join-Path $base "build/toc_pages.json")
if ($LASTEXITCODE -ne 0) { throw "measure failed" }

Write-Output "[3/5] patch TOC numbers"
& $py (Join-Path $PSScriptRoot "patch_toc.py") `
    (Join-Path $base "src/guide.html") (Join-Path $base "build/toc_pages.json") (Join-Path $base "src/guide_final.html")
if ($LASTEXITCODE -ne 0) { throw "patch failed" }

Write-Output "[4/5] render final body"
& powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "render.ps1") `
    -Src (Join-Path $base "src/guide_final.html") -Dst (Join-Path $base "build/body.pdf")

Write-Output "[5/5] verify pagination + decorate"
& $py (Join-Path $PSScriptRoot "verify_pages.py") (Join-Path $base "build/body.pdf") (Join-Path $base "build/toc_pages.json")
if ($LASTEXITCODE -ne 0) { throw "pagination drifted" }
& $py (Join-Path $PSScriptRoot "decorate.py") `
    (Join-Path $base "build/body.pdf") $out (Join-Path $base "build/sections.json")
if ($LASTEXITCODE -ne 0) { throw "decorate failed" }

Write-Output "done -> $out"
# PowerShell 向 python 传中文参数会被转成 ANSI，所以先写 ASCII 名再复制
Copy-Item -LiteralPath $out -Destination (Join-Path $base "树莓派开发指南.pdf") -Force
Write-Output ("copied -> {0}" -f (Join-Path $base "树莓派开发指南.pdf"))
