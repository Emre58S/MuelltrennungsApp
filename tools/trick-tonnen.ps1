# Datei: tools/trick-tonnen.ps1 — Abdeckbild der Hinterhof-Trickrunde MIT unseren Tonnen (Nutzer 15.12.: Hintergrund und
# Tonnen sollen gleichzeitig da sein). Quelle: ein Bild der fertigen Runde (1170 × 2532, Deckel zu), aufgenommen mit
#   node tools/shot.mjs "http://localhost:8083/runde?mode=trick&level=99" <runde.png> "" 7000 1170 2532
# Wo das Bild der Runde vom gemalten Hintergrund abweicht (Tonnen, Schatten), wird es in assets/welten/trick-hinterhof.jpg
# übernommen – weich ausgeblendet. Lage wie WorldScene: s = Tonnenbreite / 314, Reihe mittig, Unterkante 2168.
# Aufruf: powershell -File tools/trick-tonnen.ps1 <runde.png>
param([string]$shot)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class Tonnen {
  static int[] Px(Bitmap b) { var d = b.LockBits(new Rectangle(0,0,b.Width,b.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb); var a = new int[b.Width*b.Height]; Marshal.Copy(d.Scan0, a, 0, a.Length); b.UnlockBits(d); return a; }
  public static Bitmap Run(Bitmap bg, Bitmap shot, double s, double left, double top, int x0, int y0, int x1, int y1, double[] rects) {
    int W = bg.Width, H = bg.Height, SW = shot.Width, SH = shot.Height;
    var B = Px(bg); var S = Px(shot);
    int bx0 = (int)((x0 - left) / s), bx1 = (int)((x1 - left) / s), by0 = (int)((y0 - top) / s), by1 = (int)((y1 - top) / s);
    int rw = bx1 - bx0, rh = by1 - by0;
    var col = new int[rw*rh]; var a = new double[rw*rh];
    for (int y = 0; y < rh; y++) for (int x = 0; x < rw; x++) {
      double sx = left + (bx0 + x + 0.5) * s - 0.5, sy = top + (by0 + y + 0.5) * s - 0.5;
      int ix = (int)Math.Floor(sx), iy = (int)Math.Floor(sy); double fx = sx - ix, fy = sy - iy;
      double r = 0, g = 0, bl = 0;
      for (int k = 0; k < 4; k++) { int dx = k & 1, dy = k >> 1; int px = Math.Min(SW-1, Math.Max(0, ix+dx)), py = Math.Min(SH-1, Math.Max(0, iy+dy));
        double w = (dx==1?fx:1-fx) * (dy==1?fy:1-fy); int c = S[py*SW+px]; r += w*((c>>16)&255); g += w*((c>>8)&255); bl += w*(c&255); }
      int bc = B[(by0+y)*W + bx0 + x];
      double diff = Math.Abs(r - ((bc>>16)&255)) + Math.Abs(g - ((bc>>8)&255)) + Math.Abs(bl - (bc&255));
      a[y*rw+x] = Math.Min(1, Math.Max(0, (diff - 18) / 40.0));
      col[y*rw+x] = (255<<24) | ((int)r<<16) | ((int)g<<8) | (int)bl;
    }
    // In den Tonnenrechtecken alles übernehmen (heller Deckel ≈ Steinfarbe; außerhalb der Tonne zeigt das Bild der
    // Runde ohnehin denselben Hintergrund)
    for (int y = 0; y < rh; y++) for (int x = 0; x < rw; x++) {
      double sx = left + (bx0 + x + 0.5) * s, sy = top + (by0 + y + 0.5) * s;
      for (int k = 0; k + 3 < rects.Length; k += 4) if (sx > rects[k] + 2 && sx < rects[k] + rects[k+2] - 2 && sy > rects[k+1] + 2 && sy < rects[k+1] + rects[k+3] - 2) a[y*rw+x] = 1;
    }
    // Maske 3 px weiten, dann 3 px weich machen (keine harten Kanten, keine Löcher in den Tonnen)
    a = Max(a, rw, rh, 3); a = Box(a, rw, rh, 3);
    for (int y = 0; y < rh; y++) for (int x = 0; x < rw; x++) {
      int i = (by0+y)*W + bx0 + x; double t = a[y*rw+x]; if (t <= 0) continue; int c = col[y*rw+x], b = B[i];
      int R = (int)(((c>>16)&255)*t + ((b>>16)&255)*(1-t)), G = (int)(((c>>8)&255)*t + ((b>>8)&255)*(1-t)), Bl = (int)((c&255)*t + (b&255)*(1-t));
      B[i] = (255<<24) | (R<<16) | (G<<8) | Bl;
    }
    var outb = new Bitmap(W, H, PixelFormat.Format32bppArgb); var d = outb.LockBits(new Rectangle(0,0,W,H), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
    Marshal.Copy(B, 0, d.Scan0, B.Length); outb.UnlockBits(d); return outb;
  }
  static double[] Max(double[] a, int w, int h, int r) { var o = new double[a.Length]; for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { double m = 0; for (int dy = -r; dy <= r; dy++) for (int dx = -r; dx <= r; dx++) { int X = x+dx, Y = y+dy; if (X<0||Y<0||X>=w||Y>=h) continue; m = Math.Max(m, a[Y*w+X]); } o[y*w+x] = m; } return o; }
  static double[] Box(double[] a, int w, int h, int r) { var o = new double[a.Length]; for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { double m = 0; int n = 0; for (int dy = -r; dy <= r; dy++) for (int dx = -r; dx <= r; dx++) { int X = x+dx, Y = y+dy; if (X<0||Y<0||X>=w||Y>=h) continue; m += a[Y*w+X]; n++; } o[y*w+x] = m / n; } return o; }
}
"@
$bg = New-Object System.Drawing.Bitmap "$pwd\assets\welten\trick-hinterhof.jpg"
$sh = New-Object System.Drawing.Bitmap $shot
# Tonnenrechteck bei 1170 × 2532 (computeLayout mit TRICK_LAYOUT): erste Tonne x 194,7, Breite 238,6, Unterkante 1316,1
$s = 238.57509236911505 / 314
$left = 1170 / 2 - 849 * $s
$top = 919.2766857722331 + 396.78214124135525 - 2168 * $s
# nur die Tonnenreihe samt Schatten (Bildschirm-Punkte des Bilds der Runde)
$rects = [double[]]@(194.687, 919.277, 238.575, 396.782, 466.209, 919.277, 236.809, 396.782, 737.731, 919.277, 235.043, 396.782)
$out = [Tonnen]::Run($bg, $sh, $s, $left, $top, 150, 760, 1010, 1380, $rects)
$bg.Dispose(); $sh.Dispose()
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$p = New-Object System.Drawing.Imaging.EncoderParameters 1
$p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]88)
$out.Save("$pwd\assets\welten\trick-hinterhof-tonnen.jpg", $enc, $p)
Write-Output "fertig"
