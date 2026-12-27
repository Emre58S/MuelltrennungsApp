# Zeichnet den Titel „Dunk the Junk!“ für den Startschirm (assets/start/titel.png, durchsichtig):
# weiße Fredoka-Schrift, dicke grüne Kontur, dunkelgrüner Schatten darunter – wie im Entwurf.
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/start-titel.ps1
param([string]$Out = "assets/start/titel.png")
Add-Type -AssemblyName System.Drawing
$fonts = [System.Drawing.Text.PrivateFontCollection]::new()
$fonts.AddFontFile((Resolve-Path "node_modules/@expo-google-fonts/fredoka/700Bold/Fredoka_700Bold.ttf"))
$fam = $fonts.Families[0]
$W = 1500; $H = 900
$bmp = [System.Drawing.Bitmap]::new($W, $H, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = "AntiAlias"; $g.Clear([System.Drawing.Color]::Transparent)
$fmt = [System.Drawing.StringFormat]::new(); $fmt.Alignment = "Center"

function TextPath($text, $y, $size) {
  $p = [System.Drawing.Drawing2D.GraphicsPath]::new([System.Drawing.Drawing2D.FillMode]::Winding)
  $p.AddString($text, $fam, 0, $size, [System.Drawing.RectangleF]::new(0, $y, $W, $size * 1.4), $fmt)
  return $p
}
$p1 = TextPath "Dunk the" 40 330
$p2 = TextPath "Junk!" 380 330
$green = [System.Drawing.Color]::FromArgb(255, 0x3B, 0xA5, 0x3A)
$dark = [System.Drawing.Color]::FromArgb(255, 0x24, 0x6E, 0x27)
$join = [System.Drawing.Drawing2D.LineJoin]::Round
foreach ($p in $p1, $p2) {
  # Schatten (versetzt nach unten), dann grüne Kontur, dann weiße Füllung
  $m = [System.Drawing.Drawing2D.Matrix]::new(); $m.Translate(0, 22)
  $sh = $p.Clone(); $sh.Transform($m)
  $pen = [System.Drawing.Pen]::new($dark, 86); $pen.LineJoin = $join; $g.DrawPath($pen, $sh); $g.FillPath([System.Drawing.SolidBrush]::new($dark), $sh)
}
foreach ($p in $p1, $p2) {
  $pen = [System.Drawing.Pen]::new($green, 86); $pen.LineJoin = $join; $g.DrawPath($pen, $p)
}
foreach ($p in $p1, $p2) { $g.FillPath([System.Drawing.SolidBrush]::new([System.Drawing.Color]::White), $p) }

# eng zuschneiden
$minX = $W; $minY = $H; $maxX = 0; $maxY = 0
for ($y = 0; $y -lt $H; $y += 2) { for ($x = 0; $x -lt $W; $x += 2) { if ($bmp.GetPixel($x, $y).A -gt 10) { if ($x -lt $minX) { $minX = $x }; if ($x -gt $maxX) { $maxX = $x }; if ($y -lt $minY) { $minY = $y }; if ($y -gt $maxY) { $maxY = $y } } } }
$rect = [System.Drawing.Rectangle]::new($minX, $minY, $maxX - $minX + 2, $maxY - $minY + 2)
$crop = $bmp.Clone($rect, $bmp.PixelFormat)
$crop.Save((Join-Path (Get-Location) $Out), [System.Drawing.Imaging.ImageFormat]::Png)
Write-Output ("titel: " + $rect.Width + " x " + $rect.Height)
