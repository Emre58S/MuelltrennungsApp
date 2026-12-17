# Datei: tools/welt-kulissen.ps1 — gemalte Level-Kulissen je Pfad-Welt (components/game/backyard.tsx, WORLD_BACKDROPS)
# Quelle: tools/entwurf/welten/weltN.png (1536 × 864, mit Figma erzeugt). Unten wird ebener Boden abgeschnitten
# (verdeckt ohnehin Hecke und Zaun), verkleinert auf 1152 × 585. Gibt die Himmelsfarbe oben aus (Feld `top`).
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/welt-kulissen.ps1
Add-Type -AssemblyName System.Drawing
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$p = New-Object System.Drawing.Imaging.EncoderParameters 1
$p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]88)
foreach ($n in 1..4) {
  $b = New-Object System.Drawing.Bitmap "$pwd\tools\entwurf\welten\welt$n.png"
  $o = $b.Clone((New-Object System.Drawing.Rectangle 0, 0, 1536, 780), $b.PixelFormat)
  $s = New-Object System.Drawing.Bitmap $o, 1152, 585
  $s.Save("$pwd\assets\start\welt$n.jpg", $enc, $p)
  $c = $b.GetPixel(768, 2)
  Write-Output ("welt{0}: top #{1:X2}{2:X2}{3:X2}" -f $n, $c.R, $c.G, $c.B)
}
