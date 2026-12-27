# Datei: tools/welt-voll.ps1 — Level-Hintergründe Welt 2 (Scheune) und 3 (Blumenwiese) als ganzes Bild, wie Welt 1
# (tools/welt1-kulisse.ps1). Quelle: tools/entwurf/welten/weltN-entwurf.png (768 × 1376, mit Figma erzeugt, ohne
# Tonnen). Der gemalte Basketballkorb wird entfernt (Nutzer, 14.12.: nur im Hinterhof): jede Zeile zwischen den Spalten
# links und rechts aufgefüllt. Unten wird der Boden gespiegelt verlängert (nicht verwischt, Nutzer 14.12.); damit dabei
# nichts doppelt erscheint, werden Gegenstände am unteren Rand vorher mit Boden daneben übermalt.
# Ergebnis: assets/start/weltN-voll.jpg (768 × 1976). Maße im Spiel: components/game/world-scene.tsx (WORLD_SCENES).
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/welt-voll.ps1
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Imaging;
public static class Retouch {
  static int Bounce(int d, int a) { int m = d % (2 * a); return m < a ? m : 2 * a - 1 - m; }
  static Color Mix(Color a, Color b, double t) {
    return Color.FromArgb((int)(a.R + (b.R - a.R) * t), (int)(a.G + (b.G - a.G) * t), (int)(a.B + (b.B - a.B) * t));
  }
  public static Color[,] Load(Bitmap src) {
    var px = new Color[src.Width, src.Height];
    for (int y = 0; y < src.Height; y++) for (int x = 0; x < src.Width; x++) px[x, y] = src.GetPixel(x, y);
    return px;
  }
  // Zeilenweise zwischen Spalte xa und xb auffüllen (Korb vor Himmel, schmaler Mast)
  public static void Bridge(Color[,] px, int xa, int xb, int y0, int y1) {
    for (int y = y0; y < y1; y++) for (int x = xa + 1; x < xb; x++) px[x, y] = Mix(px[xa, y], px[xb, y], (x - xa) / (double)(xb - xa));
  }
  // Fläche mit dem Boden daneben übermalen (gleiche Zeilen, um dx verschoben), Rand weich
  public static void Clone(Color[,] px, int x0, int y0, int x1, int y1, int dx) {
    int w = px.GetLength(0);
    var copy = (Color[,])px.Clone();
    for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) {
      int sx = Math.Max(0, Math.Min(w - 1, x + dx));
      int edge = Math.Min(Math.Min(x - x0, x1 - 1 - x), Math.Min(y - y0, y1 - 1 - y));
      double e = (x0 == 0 && x - x0 < 12) || (x1 == w && x1 - 1 - x < 12) ? Math.Min(1.0, Math.Min(y - y0, y1 - 1 - y) / 12.0) : Math.Min(1.0, edge / 12.0);
      px[x, y] = Mix(copy[x, y], copy[sx, y], e);
    }
  }
  // Kleinkram (Stroh, Steinchen, Mastschatten) entfernen: Pixel, die stark vom Boden der Zeile (Median) abweichen,
  // samt 2 px Rand durch den Median ersetzen – die flachen Bodenfacetten bleiben erhalten
  public static void Clean(Color[,] px, int x0, int y0, int x1, int y1, int thr) {
    for (int y = y0; y < y1; y++) {
      int n = x1 - x0;
      var r = new int[n]; var g = new int[n]; var b = new int[n];
      for (int x = x0; x < x1; x++) { r[x - x0] = px[x, y].R; g[x - x0] = px[x, y].G; b[x - x0] = px[x, y].B; }
      Array.Sort(r); Array.Sort(g); Array.Sort(b);
      var med = Color.FromArgb(r[n / 2], g[n / 2], b[n / 2]);
      var bad = new bool[n];
      for (int x = x0; x < x1; x++) {
        var c = px[x, y];
        if (Math.Abs(c.R - med.R) + Math.Abs(c.G - med.G) + Math.Abs(c.B - med.B) > thr)
          for (int k = -2; k <= 2; k++) if (x - x0 + k >= 0 && x - x0 + k < n) bad[x - x0 + k] = true;
      }
      for (int x = x0; x < x1; x++) if (bad[x - x0]) px[x, y] = med;
    }
  }
  public static Bitmap Save(Color[,] px, int bottom, int mirror) {
    int w = px.GetLength(0), h = px.GetLength(1);
    var res = new Bitmap(w, h + bottom, PixelFormat.Format24bppRgb);
    for (int y = 0; y < h + bottom; y++) {
      int sy = y < h ? y : h - 1 - Bounce(y - h, mirror);
      for (int x = 0; x < w; x++) res.SetPixel(x, y, px[x, sy]);
    }
    return res;
  }
}
"@
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$p = New-Object System.Drawing.Imaging.EncoderParameters 1
$p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]86)

# Welt 2: Scheune
$px = [Retouch]::Load((New-Object System.Drawing.Bitmap "$pwd\tools\entwurf\welten\welt2-entwurf.png"))
[Retouch]::Bridge($px, 305, 463, 440, 566)       # Brett + Netz
[Retouch]::Bridge($px, 372, 394, 566, 798)       # Mast
[Retouch]::Clone($px, 0, 1080, 200, 1262, 260)   # Brett links unten
[Retouch]::Clone($px, 0, 1205, 75, 1300, 280)    # Gras links
[Retouch]::Clone($px, 215, 1240, 295, 1295, 120) # Stein
[Retouch]::Clone($px, 545, 1095, 768, 1265, -260) # Mistgabel + Stein rechts
[Retouch]::Clone($px, 640, 1210, 768, 1376, -330) # Gras rechts
[Retouch]::Clean($px, 0, 1180, 768, 1376, 40)      # Stroh und Steinchen am Rand (sonst gespiegelt doppelt)
[Retouch]::Clean($px, 90, 770, 400, 805, 30)       # Schatten des Mastes
[Retouch]::Save($px, 600, 420).Save("$pwd\assets\start\welt2-voll.jpg", $enc, $p)

# Welt 3: Blumenwiese (Blumen laufen gespiegelt natürlich weiter)
$px = [Retouch]::Load((New-Object System.Drawing.Bitmap "$pwd\tools\entwurf\welten\welt3-entwurf.png"))
[Retouch]::Bridge($px, 318, 450, 512, 626)
[Retouch]::Bridge($px, 373, 393, 626, 818)
[Retouch]::Clean($px, 160, 785, 420, 822, 24)      # Schatten des Mastes
[Retouch]::Save($px, 600, 420).Save("$pwd\assets\start\welt3-voll.jpg", $enc, $p)
Write-Output "fertig"
