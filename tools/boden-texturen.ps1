# Datei: tools/boden-texturen.ps1 — Boden des Startschirms im Stil des Pfads (Nutzer, 13.12.)
#
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/boden-texturen.ps1
# Schneidet Sand mit Wagenspuren aus der Pfad-Karte (assets/pfad/karte-5.jpg) und facettierte Wiese aus der
# Regal-Kulisse (assets/regal/kulisse.jpg). In der Szene werden sie gespiegelt wiederholt (keine Nähte).
Add-Type -AssemblyName System.Drawing
function Save-Crop([string]$Quelle, [int[]]$Rect, [int]$W, [int]$H, [string]$Ziel) {
  $bild = New-Object Drawing.Bitmap ((Resolve-Path $Quelle).Path)
  $o = New-Object Drawing.Bitmap($W, $H)
  $g = [Drawing.Graphics]::FromImage($o)
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.DrawImage($bild, (New-Object Drawing.Rectangle(0, 0, $W, $H)), (New-Object Drawing.Rectangle($Rect[0], $Rect[1], $Rect[2], $Rect[3])), [Drawing.GraphicsUnit]::Pixel)
  $enc = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
  $p = New-Object Drawing.Imaging.EncoderParameters(1)
  $p.Param[0] = New-Object Drawing.Imaging.EncoderParameter([Drawing.Imaging.Encoder]::Quality, [long]86)
  $o.Save((Join-Path (Get-Location) $Ziel), $enc, $p)
  $bild.Dispose()
}
Save-Crop 'assets/pfad/karte-5.jpg' @(598, 636, 96, 64) 192 128 'assets/start/sand.jpg'
Save-Crop 'assets/regal/kulisse.jpg' @(130, 1566, 1150, 80) 512 64 'assets/start/gras.jpg'
