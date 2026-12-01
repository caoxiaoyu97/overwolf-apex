param(
  [string]$Version
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'overwolf-app'
$dist = Join-Path $root 'dist'

if (-not (Test-Path -LiteralPath $source)) {
  throw "overwolf-app directory not found: $source"
}

$manifestPath = Join-Path $source 'manifest.json'
$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not $Version) {
  $Version = $manifest.meta.version
}

New-Item -ItemType Directory -Force -Path $dist | Out-Null
$zipPath = Join-Path $dist "apex-gep-probe-$Version.zip"
$opkPath = Join-Path $dist "apex-gep-probe-$Version.opk"

if (Test-Path -LiteralPath $zipPath) {
  Remove-Item -LiteralPath $zipPath -Force
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory(
  $source,
  $zipPath,
  [IO.Compression.CompressionLevel]::Optimal,
  $false
)

if (Test-Path -LiteralPath $opkPath) {
  Remove-Item -LiteralPath $opkPath -Force
}
Move-Item -LiteralPath $zipPath -Destination $opkPath

$archive = [IO.Compression.ZipFile]::OpenRead($opkPath)
try {
  $names = $archive.Entries | ForEach-Object { $_.FullName }
  if ($names -notcontains 'manifest.json') {
    throw 'manifest.json is not at the archive root'
  }
}
finally {
  $archive.Dispose()
}

Write-Output $opkPath
