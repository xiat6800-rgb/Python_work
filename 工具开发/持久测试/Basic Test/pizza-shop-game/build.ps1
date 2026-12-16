$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$threePath = Join-Path $root 'src\three.min.js'
$gamePath  = Join-Path $root 'src\game.js'
$tplPath   = Join-Path $root 'src\template.html'
$outPath   = Join-Path $root 'index.html'

foreach ($p in @($threePath,$gamePath,$tplPath)) {
  if (-not (Test-Path $p)) { throw "missing: $p" }
}

$three = [System.IO.File]::ReadAllText($threePath, [System.Text.Encoding]::UTF8)
$game  = [System.IO.File]::ReadAllText($gamePath,  [System.Text.Encoding]::UTF8)
$tpl   = [System.IO.File]::ReadAllText($tplPath,   [System.Text.Encoding]::UTF8)

if ($three -match '</script') { throw 'three.min.js contains a script terminator' }
if ($game  -match '</script') { throw 'game.js contains a script terminator' }

$out = $tpl.Replace('<!--THREE_LIB-->', "<script>`n$three`n</script>")
$out = $out.Replace('<!--GAME_JS-->',   "<script>`n$game`n</script>")

[System.IO.File]::WriteAllText($outPath, $out, (New-Object System.Text.UTF8Encoding($false)))
"built: $outPath  ($([math]::Round((Get-Item $outPath).Length/1KB)) KB)"
