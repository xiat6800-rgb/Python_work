$p = (Resolve-Path -LiteralPath 'src\guide.html').Path
Write-Host "PATH=[$p]"
$u1 = ([uri]$p).AbsoluteUri
Write-Host "U1=[$u1]"
$u2 = ([uri]"$p").AbsoluteUri
Write-Host "U2=[$u2]"
$u3 = "file:///" + $p.Replace('\', '/')
Write-Host "U3=[$u3]"
