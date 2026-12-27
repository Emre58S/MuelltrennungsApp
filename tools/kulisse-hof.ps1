# Datei: tools/kulisse-hof.ps1 — gemalte Kulisse hinter dem Zaun des Startschirms (components/game/backyard.tsx)
#
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/kulisse-hof.ps1 assets/regal/kulisse.jpg assets/start/kulisse-hof.jpg
# Oberer Teil der Regal-Kulisse (Himmel, Tannen, Bäume, 0…600 px). Die leere Himmelsmitte wird herausgeschnitten
# (links 0…L, rechts R…Ende, weich überblendet), damit die Bäume auf dem Handy größer und näher am Bild stehen.
param([string]$Src, [string]$Out, [int]$L = 600, [int]$R = 930, [int]$H = 600, [int]$Blend = 60)
Add-Type -AssemblyName System.Drawing
$bild = New-Object Drawing.Bitmap ((Resolve-Path $Src).Path)
$w = $L + ($bild.Width - $R) - $Blend
$o = New-Object Drawing.Bitmap($w, $H)
for ($y = 0; $y -lt $H; $y++) {
  for ($x = 0; $x -lt $w; $x++) {
    $lx = $x; $rx = $x - ($L - $Blend) + $R
    if ($x -lt $L - $Blend) { $c = $bild.GetPixel($lx, $y) }
    elseif ($x -ge $L) { $c = $bild.GetPixel($rx, $y) }
    else {
      $t = ($x - ($L - $Blend)) / $Blend; $a = $bild.GetPixel($lx, $y); $b = $bild.GetPixel($rx, $y)
      $c = [Drawing.Color]::FromArgb([int]($a.R * (1 - $t) + $b.R * $t), [int]($a.G * (1 - $t) + $b.G * $t), [int]($a.B * (1 - $t) + $b.B * $t))
    }
    # grauer Fleck im Himmel der Vorlage (rechts über der Wolke): Himmel von weiter oben nehmen
    if ($x -ge 700 -and $x -lt 900 -and $y -ge 262 -and $y -lt 350) { $c = $o.GetPixel($x, $y - 90) }
    $o.SetPixel($x, $y, $c)
  }
}
$enc = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$p = New-Object Drawing.Imaging.EncoderParameters(1)
$p.Param[0] = New-Object Drawing.Imaging.EncoderParameter([Drawing.Imaging.Encoder]::Quality, [long]88)
$o.Save((Join-Path (Get-Location) $Out), $enc, $p)
Write-Output "$w x $H"
