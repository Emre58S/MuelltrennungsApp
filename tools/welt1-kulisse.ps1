# Datei: tools/welt1-kulisse.ps1 — Level-Hintergrund Welt 1 aus dem Entwurf des Nutzers (14.12., 756 × 1344):
# Müllhalde mit Zäunen und rissigem Boden (der gemalte Basketballkorb wird entfernt). Die drei gemalten Tonnen werden entfernt (dort stehen im Spiel die
# 3D-Tonnen): die Fläche wird aus dem rissigen Boden darunter gespiegelt, oben kurz in den Boden darüber überblendet.
# Oben kommt Himmel, unten gespiegelter Boden dazu, damit das Bild jedes Handy füllt.
# Ergebnis: assets/start/welt1-voll.jpg (756 × 2144). Maße für das Spiel (components/game/backyard.tsx, FULL_SCENES):
# Tonnen im Bild je 150 px breit, Unterkante y = 815 + TOP, Mitte x = 378.
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/welt1-kulisse.ps1
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Imaging;
public static class Fill {
  static int Bounce(int d, int a) { int m = d % (2 * a); return m < a ? m : 2 * a - 1 - m; }
  static void Bridge(Color[,] px, int xa, int xb, int y0, int y1) {
    for (int y = y0; y < y1; y++) {
      Color a = px[xa, y], b = px[xb, y];
      for (int x = xa + 1; x < xb; x++) {
        double t = (x - xa) / (double)(xb - xa);
        px[x, y] = Color.FromArgb((int)(a.R + (b.R - a.R) * t), (int)(a.G + (b.G - a.G) * t), (int)(a.B + (b.B - a.B) * t));
      }
    }
  }
  public static Bitmap Run(Bitmap src, int x0, int y0, int x1, int y1, int above, int below, int blend, int top, int bottom) {
    int w = src.Width, h = src.Height;
    var px = new Color[w, h];
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) px[x, y] = src.GetPixel(x, y);
    // Tonnen weg: obere Hälfte aus den Zeilen darüber gespiegelt, untere aus den Zeilen darunter, Naht überblendet
    int mid = y0 + blend; // fast alles aus dem Boden darunter, nur oben ein kurzer Übergang
    var fill = new Color[w, h];
    for (int y = y0; y < y1; y++) {
      int ya = y0 - 1 - Bounce(y - y0, above), yb = y1 + Bounce(y1 - 1 - y, below);
      double t = Math.Max(0, Math.Min(1, (y - (mid - blend)) / (2.0 * blend)));
      for (int x = x0; x < x1; x++) {
        Color a = px[x, ya], b = px[x, yb];
        fill[x, y] = Color.FromArgb((int)(a.R * (1 - t) + b.R * t), (int)(a.G * (1 - t) + b.G * t), (int)(a.B * (1 - t) + b.B * t));
      }
    }
    // seitlich weich ins Bild übergehen
    for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) {
      double e = Math.Min(1.0, Math.Min(x - x0, x1 - 1 - x) / 12.0);
      Color o = px[x, y], f = fill[x, y];
      px[x, y] = Color.FromArgb((int)(o.R + (f.R - o.R) * e), (int)(o.G + (f.G - o.G) * e), (int)(o.B + (f.B - o.B) * e));
    }
    // Basketballkorb weg (Nutzer, 14.12.: nur im Hinterhof): Brett + Netz vor dem Himmel, dann der schmale Mast –
    // jede Zeile linear zwischen den Spalten links und rechts davon aufgefüllt
    Bridge(px, 305, 450, 255, 398);
    Bridge(px, 364, 390, 398, 602);
    var res = new Bitmap(w, h + top + bottom, PixelFormat.Format24bppRgb);
    for (int y = 0; y < h + top + bottom; y++) {
      int sy = y - top;
      if (sy < 0) sy = 0;                                   // Himmel: oberste Zeile verlängert
      else if (sy >= h) sy = h - 1 - Bounce(sy - h, 300);   // Boden: untere Zeilen gespiegelt
      for (int x = 0; x < w; x++) res.SetPixel(x, y, px[x, sy]);
    }
    return res;
  }
}
"@
$src = New-Object System.Drawing.Bitmap "$pwd\tools\entwurf\welten\welt1-entwurf.jpg"
$res = [Fill]::Run($src, 34, 572, 646, 830, 120, 260, 16, 400, 400)
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$p = New-Object System.Drawing.Imaging.EncoderParameters 1
$p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]86)
$res.Save("$pwd\assets\start\welt1-voll.jpg", $enc, $p)
Write-Output "fertig $($res.Width)x$($res.Height)"
