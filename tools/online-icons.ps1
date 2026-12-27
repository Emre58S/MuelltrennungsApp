# Zeichnet die Low-Poly-Symbole für den Bereich „Online“ (assets/online/*.png, 192 px).
# Flächen werden als Fächer aus Dreiecken gezeichnet, jedes Dreieck je nach Richtung zum Licht
# (oben links) etwas heller oder dunkler – wie die facettierten Felsen und Bäume auf der Pfad-Karte.
# Außen eine dunkle Kontur (#33313F). Aufruf: powershell -ExecutionPolicy Bypass -File tools/online-icons.ps1
param([string]$Out = "assets/online")
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging; using System.Collections.Generic;

public class Icon {
  const int S = 1024;                       // gezeichnet in 4-facher Größe (256 Einheiten), dann verkleinert
  static readonly Color Ink = Color.FromArgb(0x33, 0x31, 0x3F);
  Bitmap bmp; Graphics g; List<PointF[]> outline = new List<PointF[]>(); List<Action> fills = new List<Action>();
  public Icon() { bmp = new Bitmap(S, S, PixelFormat.Format32bppArgb); g = Graphics.FromImage(bmp); g.SmoothingMode = SmoothingMode.AntiAlias; g.Clear(Color.Transparent); }
  static PointF P(double x, double y) { return new PointF((float)(x * 4), (float)(y * 4)); }
  static Color Shade(Color c, double f) { return Color.FromArgb(c.A, Clamp(c.R * f), Clamp(c.G * f), Clamp(c.B * f)); }
  static int Clamp(double v) { return (int)Math.Max(0, Math.Min(255, Math.Round(v))); }
  public static Color Hex(string h, int a = 255) { int v = Convert.ToInt32(h.TrimStart('#'), 16); return Color.FromArgb(a, (v >> 16) & 255, (v >> 8) & 255, v & 255); }

  /// Facettierte Fläche: Fächer vom Schwerpunkt, jedes Dreieck noch einmal geteilt; Licht von oben links
  public void Facets(double[] xy, Color c, bool outlined = true, double depth = 0.16) {
    int n = xy.Length / 2; var pts = new PointF[n]; double cx = 0, cy = 0;
    for (int i = 0; i < n; i++) { pts[i] = P(xy[2 * i], xy[2 * i + 1]); cx += xy[2 * i]; cy += xy[2 * i + 1]; }
    cx /= n; cy /= n; var ctr = P(cx, cy);
    if (outlined) outline.Add(pts);
    fills.Add(() => {
      for (int i = 0; i < n; i++) {
        PointF a = pts[i], b = pts[(i + 1) % n], m = new PointF((a.X + b.X) / 2, (a.Y + b.Y) / 2);
        double ang1 = Math.Atan2((a.Y + m.Y) / 2 - ctr.Y, (a.X + m.X) / 2 - ctr.X), ang2 = Math.Atan2((b.Y + m.Y) / 2 - ctr.Y, (b.X + m.X) / 2 - ctr.X);
        double L = Math.Atan2(-1, -1.1);
        double f1 = 1 + depth * Math.Cos(ang1 - L) + 0.03, f2 = 1 + depth * Math.Cos(ang2 - L) - 0.03;
        using (var br = new SolidBrush(Shade(c, f1))) g.FillPolygon(br, new[] { ctr, a, m });
        using (var br = new SolidBrush(Shade(c, f2))) g.FillPolygon(br, new[] { ctr, m, b });
        // feine Fuge zwischen den Facetten schließen
        using (var pen = new Pen(Shade(c, (f1 + f2) / 2), 1.5f)) { g.DrawLine(pen, ctr, m); }
      }
    });
  }
  /// regelmäßiges Vieleck (Kreis in Low-Poly)
  public static double[] Ngon(double cx, double cy, double rx, double ry, int n, double rot = 0) {
    var r = new double[2 * n];
    for (int i = 0; i < n; i++) { double a = rot + i * 2 * Math.PI / n - Math.PI / 2; r[2 * i] = cx + rx * Math.Cos(a); r[2 * i + 1] = cy + ry * Math.Sin(a); }
    return r;
  }
  public void Line(double[] xy, Color c, double w) {
    var pts = new PointF[xy.Length / 2]; for (int i = 0; i < pts.Length; i++) pts[i] = P(xy[2 * i], xy[2 * i + 1]);
    fills.Add(() => {
      using (var pen = new Pen(Ink, (float)(w * 4 + 20))) { pen.LineJoin = LineJoin.Round; pen.StartCap = pen.EndCap = LineCap.Round; g.DrawLines(pen, pts); }
      using (var pen = new Pen(c, (float)(w * 4))) { pen.LineJoin = LineJoin.Round; pen.StartCap = pen.EndCap = LineCap.Round; g.DrawLines(pen, pts); }
    });
  }
  public void Save(string path) {
    using (var pen = new Pen(Ink, 26)) { pen.LineJoin = LineJoin.Round; foreach (var o in outline) g.DrawPolygon(pen, o); }
    using (var br = new SolidBrush(Ink)) foreach (var o in outline) g.FillPolygon(br, o);
    foreach (var f in fills) f();
    var small = new Bitmap(192, 192, PixelFormat.Format32bppArgb);
    using (var sg = Graphics.FromImage(small)) { sg.InterpolationMode = InterpolationMode.HighQualityBicubic; sg.PixelOffsetMode = PixelOffsetMode.HighQuality; sg.DrawImage(bmp, new Rectangle(0, 0, 192, 192)); }
    small.Save(path, ImageFormat.Png);
  }
}
"@

New-Item -ItemType Directory -Force $Out | Out-Null
function C($h, $a = 255) { [Icon]::Hex($h, $a) }
function N($cx, $cy, $rx, $ry, $n, $rot = 0) { , ([Icon]::Ngon($cx, $cy, $rx, $ry, $n, $rot)) }

# Zielscheibe mit Wurfbogen (Parcours des Tages)
$i = [Icon]::new()
$i.Facets((N 150 106 92 92 12 0.13), (C "#E2483D"))
$i.Facets((N 150 106 70 70 12 0.13), (C "#FFF3DC"), $false)
$i.Facets((N 150 106 48 48 12 0.13), (C "#E2483D"), $false)
$i.Facets((N 150 106 26 26 10 0.1), (C "#FFC83A"), $false)
# Wurfbogen als Punkte (quadratische Kurve vom Papierball zur Mitte)
foreach ($t in 0.24, 0.42, 0.6, 0.78) {
  $x = (1 - $t) * (1 - $t) * 44 + 2 * $t * (1 - $t) * 22 + $t * $t * 118
  $y = (1 - $t) * (1 - $t) * 212 + 2 * $t * (1 - $t) * 40 + $t * $t * 92
  $i.Facets((N $x $y 10 10 6), (C "#FFFFFF"))
}
$i.Facets((N 42 214 26 26 7 0.3), (C "#E9EEF3"))
$i.Save("$Out/ziel.png")

# Stoppuhr (Zeit-Sprint)
$i = [Icon]::new()
$i.Facets(@(112, 20, 144, 20, 144, 44, 112, 44), (C "#3E4D72"))
$i.Facets(@(186, 50, 206, 66, 192, 82, 172, 66), (C "#3E4D72"))
# kantiger (10 statt 14 Ecken, kräftigere Facetten) mit Tageslicht-Glanz oben links (Nutzer, 14.12.)
$i.Facets((N 128 144 100 100 10 0.31), (C "#3FB55A"), $true, 0.3)
$i.Facets((N 128 144 74 74 10 0.31), (C "#FFF8E6"), $false, 0.12)
$i.Facets(@(50, 120, 74, 74, 112, 50, 96, 76, 70, 112), (C "#FFFFFF" 120), $false, 0)
$i.Line(@(128, 144, 128, 92), (C "#3E4D72"), 9)
$i.Line(@(128, 144, 162, 164), (C "#E2483D"), 8)
$i.Facets((N 128 144 11 11 8), (C "#3E4D72"), $false)
$i.Save("$Out/uhr.png")

# Schild (Survival)
$i = [Icon]::new()
$shield = @(128, 16, 224, 50, 216, 140, 128, 240, 40, 140, 32, 50)
$i.Facets($shield, (C "#D9443A"), $true, 0.3)
$i.Facets(@(128, 46, 196, 70, 190, 134, 128, 206), (C "#B8352D"), $false, 0.2)
$i.Facets(@(128, 46, 60, 70, 66, 134, 128, 206), (C "#F06A55"), $false, 0.2)
$i.Facets(@(46, 56, 122, 26, 122, 44, 62, 68), (C "#FFFFFF" 140), $false, 0)
$i.Facets(@(66, 76, 92, 66, 84, 120, 70, 128), (C "#FFFFFF" 90), $false, 0)
$i.Line(@(88, 128, 116, 156, 170, 98), (C "#FFFFFF"), 13)
$i.Save("$Out/schild.png")

# Geister-Tonne (10er-Rennen): halb durchsichtige blaue Tonne mit Augen und gewelltem Saum
$i = [Icon]::new()
$i.Facets(@(56, 60, 200, 60, 206, 86, 50, 86), (C "#5E9FE8"), $true, 0.3)
$body = @(62, 86, 194, 86, 186, 210, 166, 192, 146, 214, 128, 194, 110, 214, 90, 192, 70, 210)
$i.Facets($body, (C "#8CC3F5" 235), $true, 0.28)
$i.Facets(@(64, 64, 128, 64, 124, 72, 62, 72), (C "#FFFFFF" 150), $false, 0)
$i.Facets(@(74, 96, 88, 96, 84, 176, 74, 182), (C "#FFFFFF" 130), $false, 0)
$i.Facets((N 102 136 13 19 8), (C "#3E4D72"), $false)
$i.Facets((N 154 136 13 19 8), (C "#3E4D72"), $false)
$i.Facets((N 98 128 4 6 6), (C "#FFFFFF"), $false, 0)
$i.Facets((N 150 128 4 6 6), (C "#FFFFFF"), $false, 0)
$i.Save("$Out/geist.png")

# Freunde: zwei Köpfe mit Schultern
$i = [Icon]::new()
$i.Facets(@(124, 230, 132, 168, 170, 146, 212, 168, 222, 230), (C "#F29A38"))
$i.Facets((N 172 112 34 34 9), (C "#FFD3A6"))
$i.Facets(@(28, 232, 38, 160, 84, 134, 132, 160, 140, 232), (C "#3D82D9"))
$i.Facets((N 86 94 40 40 9), (C "#FFD3A6"))
$i.Save("$Out/freunde.png")

# Pokal (Rangliste)
$i = [Icon]::new()
$i.Facets(@(76, 214, 180, 214, 188, 238, 68, 238), (C "#3E4D72"))
$i.Facets(@(112, 150, 144, 150, 150, 214, 106, 214), (C "#E7A51E"))
$i.Line(@(70, 50, 34, 56, 40, 100, 84, 126), (C "#FFC83A"), 10)
$i.Line(@(186, 50, 222, 56, 216, 100, 172, 126), (C "#FFC83A"), 10)
$i.Facets(@(62, 26, 194, 26, 186, 96, 164, 144, 128, 160, 92, 144, 70, 96), (C "#FFC83A"))
$i.Facets((N 128 78 20 20 5), (C "#FFF3B0"), $false, 0.05)
$i.Save("$Out/pokal.png")
Write-Output "fertig: $Out"

# Papierball (Startschirm: zum Werfen auf die Tonnen)
$i = [Icon]::new()
$i.Facets((N 128 132 100 94 9 0.2), (C "#EEF1F4"))
$i.Facets(@(70, 96, 128, 74, 150, 120, 104, 150), (C "#FFFFFF"), $false, 0.1)
$i.Facets(@(150, 120, 196, 112, 186, 176, 128, 190), (C "#D9DEE5"), $false, 0.1)
$i.Facets(@(104, 150, 128, 190, 80, 196, 52, 150), (C "#E3E7EC"), $false, 0.1)
$i.Save("$Out/ball.png")
Write-Output "ball fertig"
