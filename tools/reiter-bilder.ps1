# Datei: tools/reiter-bilder.ps1 — Teile der Holz-Reiterleiste aus dem Entwurf des Nutzers (14.12.)
#
# Quelle: tools/entwurf/menue-regal.jpg (756 x 1344, Leiste unten ab y 1262, gewähltes Brett ab y 1250).
#   reiter-feld.png  – ein Feld der Leiste (Breite 189): sauberes Holz ohne Schrift (x 2..24) in die Breite gezogen
#                      – die Maserung läuft waagrecht –, rechts die Fuge (x 184..194)
#   reiter-an.png    – das gewählte, hellere Brett: Kanten links (566..590) und rechts (732..756) aus dem Entwurf,
#                      Mitte gezogen, abgeschrägte obere Ecken (außen durchsichtig)
#   reiter-text-*.png – die deutschen Schriftzüge (weiß mit Alpha)
#   reiter-pfad/trick/online.png – Symbole, vom Holz freigestellt (weiß mit Alpha; Farbe setzt die App)
#   reiter-regal.png – Pokal mit dem hellen Brett dahinter und weichem Rand (liegt nur auf dem gewählten Brett;
#                      Gold auf hellem Holz lässt sich nicht sauber freistellen)
# Alles 2-fach vergrößert (weich), damit es auf dem Handy scharf bleibt.
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/reiter-bilder.ps1

Add-Type -AssemblyName System.Drawing
$root = (Get-Location).Path
$quelle = Join-Path $root "tools/entwurf/menue-regal.jpg"
$ziel = Join-Path $root "assets/nav"
New-Item -ItemType Directory -Force $ziel | Out-Null
$bild = [System.Drawing.Bitmap]::FromFile($quelle)
$Z = 2

function Neu($breite, $hoehe) {
  return New-Object System.Drawing.Bitmap ([int]$breite), ([int]$hoehe), ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
}
# Ausschnitt (x, y, w, h im Entwurf) vergrößert an (dx, dy, dw, dh) im Ziel zeichnen
function Zeichne($leinwand, $x, $y, $w, $h, $dx, $dy, $dw, $dh) {
  $gr = [System.Drawing.Graphics]::FromImage($leinwand)
  $gr.InterpolationMode = 'HighQualityBicubic'
  $gr.PixelOffsetMode = 'Half'
  $attr = New-Object System.Drawing.Imaging.ImageAttributes
  $attr.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
  $gr.DrawImage($bild, (New-Object System.Drawing.Rectangle ([int]$dx), ([int]$dy), ([int]$dw), ([int]$dh)), $x, $y, $w, $h, 'Pixel', $attr)
  $gr.Dispose()
}

$BOT = 1344

# --- Feld (189 breit): Holz 2..24 auf 179 gezogen, Fuge 184..194 rechts
$T1 = 1264; $H1 = $BOT - $T1
$feld = Neu (189 * $Z) ($H1 * $Z)
Zeichne $feld 2 $T1 22 $H1 0 0 (179 * $Z) ($H1 * $Z)
Zeichne $feld 184 $T1 10 $H1 (179 * $Z) 0 (10 * $Z) ($H1 * $Z)
$feld.Save((Join-Path $ziel "reiter-feld.png"), [System.Drawing.Imaging.ImageFormat]::Png); $feld.Dispose()

# --- Gewähltes Brett (190 breit, ab y 1250): Kante links 566..590, Mitte 644..648 (zwischen Pokal und Schrift) gezogen, Kante rechts 732..756
$T2 = 1250; $H2 = $BOT - $T2
$an = Neu (190 * $Z) ($H2 * $Z)
Zeichne $an 566 $T2 24 $H2 0 0 (24 * $Z) ($H2 * $Z)
Zeichne $an 644 $T2 4 $H2 (24 * $Z) 0 (142 * $Z) ($H2 * $Z)
# rechts: die linke Kante gespiegelt (so passt die Maserung nahtlos an die gezogene Mitte)
$kante = Neu (24 * $Z) ($H2 * $Z)
Zeichne $kante 566 $T2 24 $H2 0 0 (24 * $Z) ($H2 * $Z)
$kante.RotateFlip([System.Drawing.RotateFlipType]::RotateNoneFlipX)
$gk = [System.Drawing.Graphics]::FromImage($an); $gk.DrawImage($kante, (166 * $Z), 0, $kante.Width, $kante.Height); $gk.Dispose(); $kante.Dispose()
# außerhalb des Brett-Umrisses (abgeschrägte Ecken oben) durchsichtig machen
$gr = [System.Drawing.Graphics]::FromImage($an)
$gr.SmoothingMode = 'AntiAlias'
$gr.CompositingMode = 'SourceCopy'
$innen = New-Object System.Drawing.Drawing2D.GraphicsPath
$pts = @((1, $H2), (1, 15), (16, 1), (174, 1), (189, 15), (189, $H2)) | ForEach-Object { New-Object System.Drawing.PointF ($_[0] * $Z), ($_[1] * $Z) }
$innen.AddPolygon([System.Drawing.PointF[]]$pts)
$aussen = New-Object System.Drawing.Region (New-Object System.Drawing.Rectangle 0, 0, $an.Width, $an.Height)
$aussen.Exclude($innen)
$gr.FillRegion((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::Transparent)), $aussen)
$gr.Dispose()
$an.Save((Join-Path $ziel "reiter-an.png"), [System.Drawing.Imaging.ImageFormat]::Png); $an.Dispose()

# --- Symbole freistellen: Holzfarbe = Mittel am Rand des Ausschnitts
function Freistellen($name, $x, $y, $w, $h, $farbig) {
  $b = Neu ($w * $Z) ($h * $Z)
  Zeichne $b $x $y $w $h 0 0 ($w * $Z) ($h * $Z)
  $bw = $b.Width; $bh = $b.Height
  $rs = 0; $gs = 0; $bs = 0; $n = 0
  for ($i = 0; $i -lt $bw; $i++) { foreach ($j in 0, ($bh - 1)) { $c = $b.GetPixel($i, $j); $rs += $c.R; $gs += $c.G; $bs += $c.B; $n++ } }
  for ($j = 0; $j -lt $bh; $j++) { foreach ($i in 0, ($bw - 1)) { $c = $b.GetPixel($i, $j); $rs += $c.R; $gs += $c.G; $bs += $c.B; $n++ } }
  $hr = $rs / $n; $hg = $gs / $n; $hb = $bs / $n
  $max = 1
  for ($j = 0; $j -lt $bh; $j++) { for ($i = 0; $i -lt $bw; $i++) {
    $c = $b.GetPixel($i, $j)
    $d = [Math]::Sqrt(($c.R - $hr) * ($c.R - $hr) + ($c.G - $hg) * ($c.G - $hg) + ($c.B - $hb) * ($c.B - $hb))
    if ($d -gt $max) { $max = $d }
  } }
  $out = Neu $bw $bh
  $lh = 0.3 * $hr + 0.59 * $hg + 0.11 * $hb
  for ($j = 0; $j -lt $bh; $j++) { for ($i = 0; $i -lt $bw; $i++) {
    $c = $b.GetPixel($i, $j)
    $d = [Math]::Sqrt(($c.R - $hr) * ($c.R - $hr) + ($c.G - $hg) * ($c.G - $hg) + ($c.B - $hb) * ($c.B - $hb))
    $a = [Math]::Min(1, [Math]::Max(0, ($d / $max - 0.18) / 0.32))
    if ($a -le 0) { continue }
    if ($farbig) {
      $nr = [Math]::Min(255, [Math]::Max(0, $hr + ($c.R - $hr) / $a))
      $ng = [Math]::Min(255, [Math]::Max(0, $hg + ($c.G - $hg) / $a))
      $nb = [Math]::Min(255, [Math]::Max(0, $hb + ($c.B - $hb) / $a))
      $out.SetPixel($i, $j, [System.Drawing.Color]::FromArgb([int]($a * 255), [int]$nr, [int]$ng, [int]$nb))
    } else {
      # nur helle Teile (das Symbol), dunkle Schatten nicht
      $lum = 0.3 * $c.R + 0.59 * $c.G + 0.11 * $c.B
      if ($lum -le $lh) { continue }
      $out.SetPixel($i, $j, [System.Drawing.Color]::FromArgb([int]($a * 255), 255, 255, 255))
    }
  } }
  $out.Save((Join-Path $ziel "reiter-$name.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $out.Dispose(); $b.Dispose()
}
Freistellen "pfad" 26 1276 58 58 $false
Freistellen "trick" 198 1278 52 56 $false
Freistellen "online" 392 1276 60 58 $false
# Schriftzüge (deutsch) wie im Entwurf – schmaler als Fredoka, darum als Bild
Freistellen "text-pfad" 83 1281 72 52 $false
Freistellen "text-trick" 246 1281 120 52 $false
Freistellen "text-online" 450 1281 116 52 $false
Freistellen "text-regal" 648 1281 94 52 $false
# Pokal: Ausschnitt mit Brett, Rand weich ausgeblendet (Ellipse)
$pw = 60; $ph = 68
$pokal = Neu ($pw * $Z) ($ph * $Z)
Zeichne $pokal 587 1269 $pw $ph 0 0 ($pw * $Z) ($ph * $Z)
for ($j = 0; $j -lt $pokal.Height; $j++) { for ($i = 0; $i -lt $pokal.Width; $i++) {
  $ex = ($i + 0.5 - $pokal.Width / 2) / ($pokal.Width / 2); $ey = ($j + 0.5 - $pokal.Height / 2) / ($pokal.Height / 2)
  $r = [Math]::Sqrt($ex * $ex + $ey * $ey)
  $a = [Math]::Min(1, [Math]::Max(0, (1 - $r) / 0.25))
  $c = $pokal.GetPixel($i, $j)
  $pokal.SetPixel($i, $j, [System.Drawing.Color]::FromArgb([int]($a * 255), $c.R, $c.G, $c.B))
} }
$pokal.Save((Join-Path $ziel "reiter-regal.png"), [System.Drawing.Imaging.ImageFormat]::Png); $pokal.Dispose()

$bild.Dispose()
Write-Output "fertig: $ziel"
