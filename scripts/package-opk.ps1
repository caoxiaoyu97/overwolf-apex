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

Add-Type -AssemblyName System.Drawing
foreach ($iconName in @('assets/icon.png', 'assets/icon_gray.png')) {
  $iconPath = Join-Path $source $iconName
  if (-not (Test-Path -LiteralPath $iconPath)) {
    throw "icon not found: $iconPath"
  }
  $icon = [System.Drawing.Image]::FromFile($iconPath)
  try {
    if ($icon.Width -ne 256 -or $icon.Height -ne 256) {
      throw "$iconName must be 256x256, got $($icon.Width)x$($icon.Height)"
    }
  }
  finally {
    $icon.Dispose()
  }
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
Add-Type -AssemblyName System.IO.Compression
$archive = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  $sourceRoot = (Resolve-Path -LiteralPath $source).Path
  Get-ChildItem -LiteralPath $sourceRoot -Recurse -File | ForEach-Object {
    $relative = $_.FullName.Substring($sourceRoot.Length + 1).Replace('\', '/')
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
      $archive,
      $_.FullName,
      $relative,
      [IO.Compression.CompressionLevel]::Optimal
    ) | Out-Null
  }
}
finally {
  $archive.Dispose()
}

if (Test-Path -LiteralPath $opkPath) {
  Remove-Item -LiteralPath $opkPath -Force
}
Move-Item -LiteralPath $zipPath -Destination $opkPath

$archive = [IO.Compression.ZipFile]::OpenRead($opkPath)
try {
  $names = $archive.Entries | ForEach-Object { $_.FullName -replace '\\', '/' }
  $required = @(
    'manifest.json',
    'background.html',
    'background.js',
    'config.js',
    'settings.html',
    'settings.js',
    'assets/icon.png',
    'assets/icon_gray.png',
    'assets/launcher.ico'
  )
  foreach ($name in $required) {
    if ($names -notcontains $name) {
      throw "required file missing from OPK root: $name"
    }
  }
}
finally {
  $archive.Dispose()
}

Write-Output $opkPath
