# Local preview only. Does not download, publish, or modify images.
param(
  [Parameter(ValueFromRemainingArguments=$true)]
  [string[]]$DevArgs
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $root
$oldPreview = $env:VITE_HYAKUNIN_KARUTA_PREVIEW
$oldImages = $env:VITE_HYAKUNIN_KARUTA_IMAGES
try {
  node tools/hyakunin-card-preview/check-assets.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Restore the existing approved local card assets before starting the image preview.' }
  $env:VITE_HYAKUNIN_KARUTA_PREVIEW = '1'
  $env:VITE_HYAKUNIN_KARUTA_IMAGES = '1'
  npm run dev --workspace=@koten/hyakunin -- @DevArgs
  if ($LASTEXITCODE -ne 0) { throw 'Preview server exited with an error.' }
} finally {
  $env:VITE_HYAKUNIN_KARUTA_PREVIEW = $oldPreview
  $env:VITE_HYAKUNIN_KARUTA_IMAGES = $oldImages
  Pop-Location
}
