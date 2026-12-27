# Schneidet die Ansicht „Wettkampf“ aus dem Entwurf des Nutzers (tools/entwurf/wettkampf.png, 964 × 1632).
# Ergebnis in assets/online/wettkampf/: tafel.png (Rahmen, Schild, Pokal; Schrift und Zeilen entfernt) und
# zeile1..4.png (Zeile mit Symbol und Play-Knopf, Texte entfernt – die App schreibt sie selbst, DE und EN).
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/wettkampf-bilder.ps1
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging;

public static class Cut {
  // Fläche waagrecht zwischen den Spalten links und rechts neu verlaufen lassen (entfernt Schrift auf Holz/Pergament)
  public static void Fill(Bitmap b, int x0, int y0, int x1, int y1) {
    for (int y = y0; y <= y1; y++) {
      Color l = Avg(b, x0, y), r = Avg(b, x1, y);
      for (int x = x0; x <= x1; x++) {
        double t = (x - x0) / (double)(x1 - x0);
        b.SetPixel(x, y, Color.FromArgb((int)(l.R + (r.R - l.R) * t), (int)(l.G + (r.G - l.G) * t), (int)(l.B + (r.B - l.B) * t)));
      }
    }
  }
  static Color Avg(Bitmap b, int x, int y) {
    int r = 0, g = 0, bl = 0;
    for (int d = -1; d <= 1; d++) { var c = b.GetPixel(x, y + d); r += c.R; g += c.G; bl += c.B; }
    return Color.FromArgb(r / 3, g / 3, bl / 3);
  }
  // Ausschnitt mit weichem Rand (Deckkraft läuft über `soft` Pixel auf 0 aus)
  public static void Soft(Bitmap src, Rectangle r, int soft, string path) {
    var o = new Bitmap(r.Width, r.Height, PixelFormat.Format32bppArgb);
    for (int y = 0; y < r.Height; y++) for (int x = 0; x < r.Width; x++) {
      var c = src.GetPixel(r.X + x, r.Y + y);
      int edge = Math.Min(Math.Min(x, y), Math.Min(r.Width - 1 - x, r.Height - 1 - y));
      int a = edge >= soft ? 255 : 255 * (edge + 1) / (soft + 1);
      o.SetPixel(x, y, Color.FromArgb(a, c));
    }
    o.Save(path, ImageFormat.Png);
  }
  // Umriss als Vieleck (geglättet) – alles außerhalb wird durchsichtig
  public static void Shape(Bitmap src, Rectangle r, Point[] poly, string path, int keyBelow) {
    var o = new Bitmap(r.Width, r.Height, PixelFormat.Format32bppArgb);
    using (var g = Graphics.FromImage(o)) {
      g.SmoothingMode = SmoothingMode.AntiAlias; g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      var pts = new PointF[poly.Length];
      for (int i = 0; i < poly.Length; i++) pts[i] = new PointF(poly[i].X - r.X, poly[i].Y - r.Y);
      using (var br = new TextureBrush(src.Clone(r, PixelFormat.Format32bppArgb))) g.FillPolygon(br, pts);
    }
    // Himmel-Reste rund um den Pokal (bläulich, oberhalb des Schilds) durchsichtig machen
    for (int y = 0; y < keyBelow; y++) for (int x = 0; x < o.Width; x++) {
      var c = o.GetPixel(x, y);
      if (c.A > 0 && c.B > c.R + 8 && c.B > 140) o.SetPixel(x, y, Color.FromArgb(0, c));
    }
    o.Save(path, ImageFormat.Png);
  }
}
"@

$out = "assets/online/wettkampf"
New-Item -ItemType Directory -Force $out | Out-Null
$src = New-Object System.Drawing.Bitmap "$pwd\tools\entwurf\wettkampf.png"

# Zeilen: erst die Schrift entfernen, dann ausschneiden (Ausschnitt 772 × 192, Zeile i ab y = Oberkante)
$texts = @(
  @(@(322, 598, 600, 646), @(322, 649, 470, 692)),
  @(@(322, 803, 512, 851), @(322, 857, 470, 895)),
  @(@(322, 996, 600, 1044), @(322, 1046, 590, 1112)),
  @(@(322, 1205, 694, 1255), @(322, 1259, 512, 1296))
)
foreach ($row in $texts) { foreach ($t in $row) { [Cut]::Fill($src, $t[0], $t[1], $t[2], $t[3]) } }
$tops = 552, 752, 952, 1152
for ($i = 0; $i -lt 4; $i++) {
  [Cut]::Soft($src, (New-Object System.Drawing.Rectangle 96, $tops[$i], 772, 192), 6, "$pwd\$out\zeile$($i + 1).png")
}

# Tafel: Schild-Schrift und Zeilen entfernen, dann den Umriss ausschneiden
[Cut]::Fill($src, 270, 413, 698, 486)
[Cut]::Fill($src, 93, 545, 871, 1346)
$left = @(@(430, 284), @(402, 304), @(374, 314), @(354, 334), @(360, 386), @(276, 386), @(213, 390), @(207, 418), @(167, 423),
  @(170, 449), @(127, 444), @(87, 447), @(40, 484), @(39, 537), @(46, 549), @(46, 1310), @(39, 1325), @(43, 1340), @(37, 1346),
  @(38, 1395), @(80, 1434), @(122, 1434), @(128, 1427))
$poly = New-Object System.Collections.Generic.List[System.Drawing.Point]
foreach ($p in $left) { $poly.Add((New-Object System.Drawing.Point $p[0], $p[1])) }
for ($i = $left.Count - 1; $i -ge 0; $i--) { $poly.Add((New-Object System.Drawing.Point (965 - $left[$i][0]), $left[$i][1])) }
[Cut]::Shape($src, (New-Object System.Drawing.Rectangle 36, 280, 893, 1156), $poly.ToArray(), "$pwd\$out\tafel.png", 108)
$src.Dispose()
Write-Output "fertig"
