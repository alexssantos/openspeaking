# Instalador do OpenSpeaking para Windows (R-183, D-46).
#   irm https://alexssantos.github.io/openspeaking/install.ps1 | iex
# Versão específica: $env:OPENSPEAKING_VERSION='0.2.0' (sem o "v"). Outro repositório: $env:OPENSPEAKING_REPO='dono/repo'.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Invoke-WebRequest fica muito mais rápido sem a barra
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$repo = if ($env:OPENSPEAKING_REPO) { $env:OPENSPEAKING_REPO } else { 'alexssantos/openspeaking' }
$ver  = $env:OPENSPEAKING_VERSION
$api  = "https://api.github.com/repos/$repo/releases"
$url  = if ($ver) { "$api/tags/v$($ver.TrimStart('v'))" } else { "$api/latest" }

if (-not [Environment]::Is64BitOperatingSystem) { throw 'O OpenSpeaking precisa do Windows 64 bits.' }
Write-Host "==> Procurando a versao $(if ($ver) { $ver } else { 'mais recente' }) em $repo" -ForegroundColor Cyan
try { $rel = Invoke-RestMethod -Uri $url -Headers @{ Accept = 'application/vnd.github+json' } }
catch { throw "Nao encontrei essa versao. Veja https://github.com/$repo/releases" }

$exe  = $rel.assets | Where-Object { $_.name -match '_x64-setup\.exe$' } | Select-Object -First 1
if (-not $exe) { throw "A versao $($rel.tag_name) nao tem instalador para Windows." }
$sums = $rel.assets | Where-Object { $_.name -match '^(SHA256SUMS|sha256sums)(\.txt)?$' } | Select-Object -First 1

$tmp = Join-Path ([IO.Path]::GetTempPath()) "openspeaking-$([guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  $file = Join-Path $tmp $exe.name
  Write-Host "==> Baixando $($exe.name) ($($rel.tag_name))" -ForegroundColor Cyan
  Invoke-WebRequest -Uri $exe.browser_download_url -OutFile $file

  if ($sums) {
    $list = (Invoke-WebRequest -Uri $sums.browser_download_url -UseBasicParsing).Content
    $line = ($list -split "`n") | Where-Object { $_ -match [regex]::Escape($exe.name) } | Select-Object -First 1
    if ($line) {
      $want = ($line.Trim() -split '\s+')[0].ToLower()
      $got  = (Get-FileHash -Algorithm SHA256 $file).Hash.ToLower()
      if ($want -ne $got) { throw "O SHA-256 nao confere (esperado $want, obtido $got)." }
      Write-Host '==> SHA-256 conferido' -ForegroundColor Cyan
    }
  } else { Write-Host '==> A release nao traz SHA256SUMS; seguindo sem conferir o hash.' -ForegroundColor Yellow }

  Write-Host '==> Instalando (silencioso)' -ForegroundColor Cyan
  $p = Start-Process -FilePath $file -ArgumentList '/S' -Wait -PassThru   # instalador NSIS, so para o seu usuario
  if ($p.ExitCode -ne 0) { throw "O instalador terminou com o codigo $($p.ExitCode)." }
  Write-Host '==> Pronto. Procure OpenSpeaking no menu Iniciar.' -ForegroundColor Green
} finally { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
