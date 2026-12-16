param(
    [string]$Src = "",
    [string]$Dst = ""
)
# Chrome headless 打印为 PDF。@page 控制 A4 与页边距。
$base = Split-Path -Parent $PSScriptRoot

if (-not $Src) { $Src = Join-Path $base "src/guide.html" }
if (-not $Dst) { $Dst = Join-Path $base "build/pass1.pdf" }

$srcPath = (Resolve-Path -LiteralPath $Src).ProviderPath
if (-not [System.IO.Path]::IsPathRooted($Dst)) {
    $Dst = Join-Path (Get-Location).ProviderPath $Dst
}
$dstPath = [System.IO.Path]::GetFullPath($Dst)

$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
if (-not (Test-Path $chrome)) { $chrome = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" }

New-Item -ItemType Directory -Force -Path (Split-Path $dstPath) | Out-Null
if (Test-Path $dstPath) { Remove-Item $dstPath -Force }

$url = ([uri]$srcPath).AbsoluteUri
$chromeArgs = @(
    "--headless=new",
    "--disable-gpu",
    "--no-pdf-header-footer",
    "--print-to-pdf=$dstPath",
    $url
)
Write-Host "render: $url"
# Chrome 会往 stderr 打无关的扩展告警，别让它中断脚本
$ErrorActionPreference = "Continue"
& $chrome @chromeArgs 2>$null | Out-Null
$ErrorActionPreference = "Stop"
if (-not (Test-Path $dstPath)) { throw "render failed: $dstPath" }
Write-Output ("rendered -> {0} ({1:N0} bytes)" -f $dstPath, (Get-Item $dstPath).Length)
