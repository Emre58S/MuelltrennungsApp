# Datei: tools/kulisse-rand.ps1 — Repariert assets/online/entwurf/kulisse.jpg: Der obere Rand der geglätteten Stelle
# (unter der Tafel „Parcours des Tages“ / „Wettkampf“) schaute neben dem Kopfbrett verschwommen hervor (Nutzer, 14.12.).
# Jede Spalte wird ab der letzten scharfen Zeile nach unten fortgeführt (Busch,
# Himmel), die kleine Tanne bekommt ihre unterste Stufe; seitlich und unten weich überblendet. Aufruf: powershell -ExecutionPolicy Bypass -File tools/kulisse-rand.ps1
Add-Type -AssemblyName System.Drawing
$path = "$pwd\assets\online\entwurf\kulisse.jpg"
$bytes = [System.IO.File]::ReadAllBytes($path)
$bmp = New-Object System.Drawing.Bitmap (New-Object System.IO.MemoryStream (, $bytes))
$clean = 456; $y1 = 660; $x0 = 58; $x1 = 704; $side = 24.0
for ($x = $x0; $x -lt $x1; $x++) {
  $top = $bmp.GetPixel($x, $clean)
  $wx = [math]::Min(1.0, [math]::Min($x - $x0, $x1 - 1 - $x) / $side)
  for ($y = $clean + 1; $y -lt $y1; $y++) {
    $o = $bmp.GetPixel($x, $y)
    $a = $wx * [math]::Min(1.0, ($y1 - $y) / 30.0)
    $bmp.SetPixel($x, $y, [System.Drawing.Color]::FromArgb([int]($o.R + ($top.R - $o.R) * $a), [int]($o.G + ($top.G - $o.G) * $a), [int]($o.B + ($top.B - $o.B) * $a)))
  }
}
# kleine Tanne links: unterste Stufe ergänzen (sonst stünde nur ein schmaler Streifen da)
$g = [System.Drawing.Graphics]::FromImage($bmp); $g.SmoothingMode = 'AntiAlias'
function Pt($x, $y) { New-Object System.Drawing.PointF ([single]$x), ([single]$y) }
$light = $bmp.GetPixel(122, 450); $dark = $bmp.GetPixel(134, 450)
$g.FillPolygon((New-Object System.Drawing.SolidBrush $light), [System.Drawing.PointF[]]@((Pt 128 436), (Pt 128 516), (Pt 92 510)))
$g.FillPolygon((New-Object System.Drawing.SolidBrush $dark), [System.Drawing.PointF[]]@((Pt 128 436), (Pt 164 510), (Pt 128 516)))
$g.Dispose()
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$p = New-Object System.Drawing.Imaging.EncoderParameters 1
$p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]92)
$bmp.Save($path, $enc, $p)
Write-Output "fertig"
