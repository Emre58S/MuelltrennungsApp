# Datei: tools/regal-bilder.ps1 — Teile für das Regal (app/buch.tsx) aus dem Entwurf des Nutzers (13.12.)
#
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/regal-bilder.ps1 <entwurf.jpg 756x1344> <entwurf-4x.png> <ausgabe-ordner>
# (4x: Real-ESRGAN realesrgan-x4plus). Arbeitet in doppelter Auflösung (1512 breit). Eingemalte Inhalte (Dose, Texte,
# Gegenstände, Reiter, Kopf) werden aus der Kulisse entfernt: glatte Flächen per Laplace-Füllung (in 1x gerechnet),
# die Regal-Rückwand zeilenweise aus ihrer eigenen Farbe mit Maserung, die Rahmenleiste über der Dose aus ihren Nachbarn.
# Ergebnis: kulisse.jpg, zurueck.png, schild.png, reiter-an.png, reiter-aus.png, kachel.png, dazu das leere Pergament im
# Holzrahmen (pergament.png, Missionen) und eine breite Fassung (pergament-breit.png, Tagesmission im Hauptmenü).
param([string]$Src, [string]$Hi, [string]$Out)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Collections.Generic;
public static class Regal {
  public static int[] Read(Bitmap b) {
    var d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    var a = new int[b.Width * b.Height];
    System.Runtime.InteropServices.Marshal.Copy(d.Scan0, a, 0, a.Length);
    b.UnlockBits(d);
    return a;
  }
  public static Bitmap Write(int[] a, int w, int h) {
    var b = new Bitmap(w, h, PixelFormat.Format32bppArgb);
    var d = b.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
    System.Runtime.InteropServices.Marshal.Copy(a, 0, d.Scan0, a.Length);
    b.UnlockBits(d);
    return b;
  }
  static int R(int c) { return (c >> 16) & 255; }
  static int G(int c) { return (c >> 8) & 255; }
  static int B(int c) { return c & 255; }
  static int Pack(double r, double g, double b, int a) {
    int ri = Math.Max(0, Math.Min(255, (int)Math.Round(r))), gi = Math.Max(0, Math.Min(255, (int)Math.Round(g))), bi = Math.Max(0, Math.Min(255, (int)Math.Round(b)));
    return (a << 24) | (ri << 16) | (gi << 8) | bi;
  }

  /// Laplace-Füllung der Rechtecke (x0,y0,x1,y1 in 1x) – Rand bleibt, Inneres glatt.
  public static void Fill(int[] img, int w, int h, int[] rects, int iters) {
    for (int k = 0; k < rects.Length; k += 4) {
      int x0 = rects[k], y0 = rects[k + 1], x1 = rects[k + 2], y1 = rects[k + 3];
      int rw = x1 - x0, rh = y1 - y0;
      var c = new double[3][];
      for (int ch = 0; ch < 3; ch++) c[ch] = new double[(rw + 2) * (rh + 2)];
      Func<int, int, int> at = (x, y) => (y - y0 + 1) * (rw + 2) + (x - x0 + 1);
      // Rand aus dem Bild, Inneres zeilenweise zwischen linkem und rechtem Rand vorbelegt
      for (int y = y0 - 1; y <= y1; y++)
        for (int x = x0 - 1; x <= x1; x++) {
          int px = img[Math.Max(0, Math.Min(h - 1, y)) * w + Math.Max(0, Math.Min(w - 1, x))];
          bool inside = x >= x0 && x < x1 && y >= y0 && y < y1;
          if (inside) {
            int l = img[y * w + x0 - 1], r = img[y * w + Math.Min(w - 1, x1)];
            double t = (x - x0 + 1.0) / (rw + 1.0);
            c[0][at(x, y)] = R(l) * (1 - t) + R(r) * t;
            c[1][at(x, y)] = G(l) * (1 - t) + G(r) * t;
            c[2][at(x, y)] = B(l) * (1 - t) + B(r) * t;
          } else {
            c[0][at(x, y)] = R(px); c[1][at(x, y)] = G(px); c[2][at(x, y)] = B(px);
          }
        }
      for (int it = 0; it < iters; it++)
        for (int y = y0; y < y1; y++)
          for (int x = x0; x < x1; x++) {
            int i = at(x, y);
            for (int ch = 0; ch < 3; ch++) {
              var a = c[ch];
              a[i] = a[i] + 1.9 * ((a[i - 1] + a[i + 1] + a[i - (rw + 2)] + a[i + (rw + 2)]) / 4 - a[i]);
            }
          }
      for (int y = y0; y < y1; y++)
        for (int x = x0; x < x1; x++) {
          int i = at(x, y);
          img[y * w + x] = Pack(c[0][i], c[1][i], c[2][i], 255);
        }
    }
  }

  /// Gefüllte 1x-Flächen in das 2x-Bild übernehmen (bilinear), mit feinem Rauschen gegen „Plastik“.
  public static void Paste(int[] big, int bw, int bh, int[] small, int sw, int sh, int[] rects, double grain, int seed) {
    var rnd = new Random(seed);
    for (int k = 0; k < rects.Length; k += 4)
      for (int y = rects[k + 1] * 2; y < rects[k + 3] * 2; y++)
        for (int x = rects[k] * 2; x < rects[k + 2] * 2; x++) {
          double fx = (x + 0.5) / 2 - 0.5, fy = (y + 0.5) / 2 - 0.5;
          int ix = (int)Math.Floor(fx), iy = (int)Math.Floor(fy);
          double tx = fx - ix, ty = fy - iy;
          double r = 0, g = 0, b = 0;
          for (int dy = 0; dy < 2; dy++)
            for (int dx = 0; dx < 2; dx++) {
              int p = small[Math.Max(0, Math.Min(sh - 1, iy + dy)) * sw + Math.Max(0, Math.Min(sw - 1, ix + dx))];
              double wgt = (dx == 1 ? tx : 1 - tx) * (dy == 1 ? ty : 1 - ty);
              r += R(p) * wgt; g += G(p) * wgt; b += B(p) * wgt;
            }
          double n = (rnd.NextDouble() - 0.5) * 2 * grain;
          big[y * bw + x] = Pack(r + n, g + n, b + n, 255);
        }
  }

  /// Rahmenleiste: Spalten x0..x1 (2x) aus x0+shift kopieren, Zeilen y0..y1.
  public static void CopyCols(int[] img, int w, int x0, int x1, int y0, int y1, int shift) {
    for (int y = y0; y < y1; y++)
      for (int x = x0; x < x1; x++) img[y * w + x] = img[y * w + x + shift];
  }

  /// Zeile `from` nach Zeile `to` kopieren (Spalten x0..x1).
  public static void CopyRow(int[] img, int w, int x0, int x1, int from, int to) {
    for (int x = x0; x < x1; x++) img[to * w + x] = img[from * w + x];
  }

  /// Regal-Rückwand (2x): je Zeile die mittlere Holzfarbe der Rückwand, dazu Maserung und dunklere Ränder.
  public static void Wood(int[] img, int w, int x0, int y0, int x1, int y1) {
    int rows = y1 - y0;
    var mr = new double[rows]; var mg = new double[rows]; var mb = new double[rows];
    for (int y = y0; y < y1; y++) {
      var rs = new List<int>(); var gs = new List<int>(); var bs = new List<int>();
      for (int x = x0; x < x1; x++) {
        int p = img[y * w + x]; int r = R(p), g = G(p), b = B(p);
        // Rückwand: mittel- bis dunkelbraun (keine cremefarbenen Kacheln, kein Grün)
        if (r > 70 && r < 175 && g > 40 && g < 120 && b > 20 && b < 90 && r - b > 45) { rs.Add(r); gs.Add(g); bs.Add(b); }
      }
      int i = y - y0;
      if (rs.Count > 8) { rs.Sort(); gs.Sort(); bs.Sort(); mr[i] = rs[rs.Count / 2]; mg[i] = gs[gs.Count / 2]; mb[i] = bs[bs.Count / 2]; }
      else { mr[i] = -1; }
    }
    // Lücken auffüllen und glätten
    for (int i = 0; i < rows; i++) if (mr[i] < 0) { int j = i; while (j < rows && mr[j] < 0) j++; int s = j < rows ? j : i - 1; mr[i] = mr[s]; mg[i] = mg[s]; mb[i] = mb[s]; }
    var sr = new double[rows]; var sg = new double[rows]; var sb = new double[rows];
    for (int i = 0; i < rows; i++) {
      double a = 0, b2 = 0, c = 0; int n = 0;
      for (int k = -14; k <= 14; k++) { int j = Math.Max(0, Math.Min(rows - 1, i + k)); a += mr[j]; b2 += mg[j]; c += mb[j]; n++; }
      sr[i] = a / n; sg[i] = b2 / n; sb[i] = c / n;
    }
    var rnd = new Random(7);
    // Maserung: lange waagrechte Streifen (Rauschen, in x stark gestreckt) und Plankenfugen
    int lw = (x1 - x0) / 48 + 3, lh = rows / 3 + 3;
    var lat = new double[lw * lh];
    for (int i = 0; i < lat.Length; i++) lat[i] = rnd.NextDouble() - 0.5;
    for (int y = y0; y < y1; y++)
      for (int x = x0; x < x1; x++) {
        int i = y - y0;
        double gx = (x - x0) / 48.0, gy = i / 3.0;
        int ix = (int)gx, iy = (int)gy; double tx = gx - ix, ty = gy - iy;
        tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        double v = lat[iy * lw + ix] * (1 - tx) * (1 - ty) + lat[iy * lw + ix + 1] * tx * (1 - ty) + lat[(iy + 1) * lw + ix] * (1 - tx) * ty + lat[(iy + 1) * lw + ix + 1] * tx * ty;
        double f = 1 + 0.09 * v;
        // Fugen zwischen Planken (alle ~110 px, 2x) – leicht dunkler
        int seam = i % 112; if (seam < 3) f *= 0.86;
        // Schatten an den Seiten
        double edge = Math.Min(x - x0, x1 - 1 - x);
        f *= 1 - 0.22 * Math.Exp(-edge / 26.0);
        img[y * w + x] = Pack(sr[i] * f, sg[i] * f, sb[i] * f, 255);
      }
  }

  /// Rechteckiger Ausschnitt (2x) mit abgeschrägten Ecken (Holzrahmen): außerhalb der Schräge durchsichtig.
  /// Oben zusätzlich alles freistellen, was dem Himmel (Farbe `sky`) gleicht – die Rahmenkante ist wellig.
  public static Bitmap Framed(int[] img, int w, int x0, int y0, int x1, int y1, int bevel, int skyRows, double tol) {
    int cw = x1 - x0, ch = y1 - y0;
    var res = new int[cw * ch];
    for (int y = 0; y < ch; y++)
      for (int x = 0; x < cw; x++) {
        int p = img[(y + y0) * w + x + x0];
        int dx = Math.Min(x, cw - 1 - x), dy = Math.Min(y, ch - 1 - y);
        double inside = dx + dy - bevel;
        int al = inside >= 1 ? 255 : inside <= -1 ? 0 : (int)(255 * (inside + 1) / 2);
        // helle, blaue Pixel oben = Himmel zwischen den Wellen der Leiste
        if (y < skyRows && B(p) > R(p) + tol && B(p) > 180) al = 0;
        // Randstreifen: Gras und Himmel neben dem Rahmen weg (Holz und Seile sind rötlich)
        if (Math.Min(dx, dy) < 22 && (G(p) > R(p) + 4 || B(p) > R(p))) al = 0;
        res[y * cw + x] = (al << 24) | (p & 0xFFFFFF);
      }
    return Write(res, cw, ch);
  }

  /// Ausschnitt (2x) mit freigestelltem Hintergrund: Flutfüllung von den Rändern über Pixel, die der
  /// Randfarbe ähneln; weicher Übergang über die Distanz.
  public static Bitmap Cut(int[] img, int w, int x0, int y0, int x1, int y1, double tol, bool top, bool bottom, bool sides) {
    int cw = x1 - x0, ch = y1 - y0;
    var a = new int[cw * ch];
    for (int y = 0; y < ch; y++) for (int x = 0; x < cw; x++) a[y * cw + x] = img[(y + y0) * w + x + x0];
    var bg = new bool[cw * ch];
    var q = new Queue<int>();
    Action<int, int> seed = (x, y) => { int i = y * cw + x; if (!bg[i]) { bg[i] = true; q.Enqueue(i); } };
    for (int x = 0; x < cw; x++) { if (top) seed(x, 0); if (bottom) seed(x, ch - 1); }
    for (int y = 0; y < ch; y++) if (sides) { seed(0, y); seed(cw - 1, y); }
    // Bezugsfarbe: Mittel der Randpixel (Himmel/Gras); `tol` < 0 = Vergleich mit ihr statt mit dem Nachbarn
    double rr = 0, rg = 0, rb = 0; int rn = 0;
    foreach (int i0 in q) { rr += R(a[i0]); rg += G(a[i0]); rb += B(a[i0]); rn++; }
    rr /= rn; rg /= rn; rb /= rn;
    bool global = tol < 0; double t2 = Math.Abs(tol);
    while (q.Count > 0) {
      int i = q.Dequeue(); int x = i % cw, y = i / cw; int p = a[i];
      int[] nx = { x - 1, x + 1, x, x }; int[] ny = { y, y, y - 1, y + 1 };
      for (int k = 0; k < 4; k++) {
        if (nx[k] < 0 || ny[k] < 0 || nx[k] >= cw || ny[k] >= ch) continue;
        int j = ny[k] * cw + nx[k]; if (bg[j]) continue;
        int o = a[j];
        double d = global
          ? Math.Sqrt(Math.Pow(R(o) - rr, 2) + Math.Pow(G(o) - rg, 2) + Math.Pow(B(o) - rb, 2))
          : Math.Sqrt(Math.Pow(R(o) - R(p), 2) + Math.Pow(G(o) - G(p), 2) + Math.Pow(B(o) - B(p), 2));
        if (d < t2) { bg[j] = true; q.Enqueue(j); }
      }
    }
    // Kante weich: Pixel neben dem Hintergrund halb durchsichtig
    var res = new int[cw * ch];
    for (int y = 0; y < ch; y++)
      for (int x = 0; x < cw; x++) {
        int i = y * cw + x;
        if (bg[i]) { res[i] = 0; continue; }
        int nb = 0;
        for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
          int xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < cw && yy < ch && bg[yy * cw + xx]) nb++;
        }
        int al = nb == 0 ? 255 : Math.Max(60, 255 - nb * 30);
        res[i] = (al << 24) | (a[i] & 0xFFFFFF);
      }
    return Write(res, cw, ch);
  }
}
"@

$srcBmp = [System.Drawing.Bitmap]::FromFile((Resolve-Path $Src).Path)
$hiBmp = [System.Drawing.Bitmap]::FromFile((Resolve-Path $Hi).Path)
$W1 = $srcBmp.Width; $H1 = $srcBmp.Height
$W2 = $W1 * 2; $H2 = $H1 * 2
# Arbeitsbild in 2x aus dem 4x-Bild
$two = [System.Drawing.Bitmap]::new($W2, $H2)
$g = [System.Drawing.Graphics]::FromImage($two); $g.InterpolationMode = "HighQualityBicubic"
$g.DrawImage($hiBmp, 0, 0, $W2, $H2); $g.Dispose()
$base = [Regal]::Read($two)
$one = [Regal]::Read($srcBmp)

# ── Kulisse: Kopf, Inhalt des Schilds, Reiter und Regal-Inneres weg ──
$bgRects = @(
  24, 40, 126, 150,     # Zurück-Knopf
  208, 40, 550, 168,    # Titel-Schild
  545, 34, 742, 160,    # Spieler und Sterne
  262, 212, 500, 305,   # Dose und Funkeln über dem Schild (Himmel)
  150, 332, 612, 724,   # Inhalt des Pergaments
  88, 790, 376, 833     # drei Reiter (Gras dahinter)
)
$f1 = $one.Clone()
# Erst Holz ergänzen (Rahmenleiste über der Dose, Oberseite des Regals hinter den Reitern) – dann ist es Rand der Füllungen
[Regal]::CopyCols($f1, $W1, 262, 386, 305, 333, -150)
[Regal]::CopyCols($f1, $W1, 386, 500, 305, 333, 140)
# Himmel über der Dose: Unterkante aus dem Himmel darüber (nicht die Rahmenleiste)
[Regal]::CopyRow($f1, $W1, 262, 500, 211, 305)
[Regal]::CopyCols($f1, $W1, 88, 376, 833, 850, 290)
# Unterkante der Gras-Füllung: Gras aus der Zeile darüber statt Regal-Holz
[Regal]::CopyRow($f1, $W1, 88, 376, 789, 833)
[Regal]::Fill($f1, $W1, $H1, [int[]]$bgRects, 900)
$bg = $base.Clone()
[Regal]::Paste($bg, $W2, $H2, $f1, $W1, $H1, [int[]]$bgRects, 1.6, 3)
# dasselbe Holz in 2x
[Regal]::CopyCols($bg, $W2, 524, 772, 610, 666, -300)
[Regal]::CopyCols($bg, $W2, 772, 1000, 617, 666, 280)
[Regal]::CopyCols($bg, $W2, 176, 752, 1666, 1700, 580)
# Regal-Rückwand
[Regal]::Wood($bg, $W2, 146, 1740, 1366, 2546)
$kul = [Regal]::Write($bg, $W2, $H2)
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$ep = [System.Drawing.Imaging.EncoderParameters]::new(1)
$ep.Param[0] = [System.Drawing.Imaging.EncoderParameter]::new([System.Drawing.Imaging.Encoder]::Quality, [long]86)
$kul.Save((Join-Path $Out "kulisse.jpg"), $enc, $ep)

# ── Teile: Inhalte heraus, Hintergrund freistellen ──
$pieceRects = @(
  284, 64, 476, 120,    # Text „REGAL“ im Schild
  112, 806, 160, 848,   # Symbol Reiter 1
  206, 808, 256, 848,   # Symbol Reiter 2
  262, 1038, 352, 1128  # Gegenstand in der Kachel
)
$f2 = $one.Clone()
[Regal]::Fill($f2, $W1, $H1, [int[]]$pieceRects, 900)
$pc = $base.Clone()
[Regal]::Paste($pc, $W2, $H2, $f2, $W1, $H1, [int[]]$pieceRects, 1.2, 5)
function Save-Cut($name, $x0, $y0, $x1, $y1, $tol, $top, $bottom, $sides) {
  $b = [Regal]::Cut($pc, $W2, $x0 * 2, $y0 * 2, $x1 * 2, $y1 * 2, $tol, $top, $bottom, $sides)
  $b.Save((Join-Path $Out $name), [System.Drawing.Imaging.ImageFormat]::Png)
}
Save-Cut "zurueck.png" 28 45 122 142 26 $true $true $true
Save-Cut "schild.png" 212 44 546 164 -60 $true $true $true
Save-Cut "reiter-an.png" 94 797 179 849 -70 $true $false $true
Save-Cut "reiter-aus.png" 187 797 273 849 -70 $true $false $true
Save-Cut "kachel.png" 243 1019 370 1146 22 $true $true $true
# ── Leeres Pergament im Holzrahmen (aus der fertigen Kulisse) ──
$perg = [Regal]::Framed($bg, $W2, 104, 604, 1410, 1550, 30, 18, 25)
$perg.Save((Join-Path $Out "pergament.png"), [System.Drawing.Imaging.ImageFormat]::Png)
# Breite Fassung: neun Teile – Ecken (mit den Seilen) verkleinert, Ränder und Mitte gestreckt
function New-NineSlice([System.Drawing.Bitmap]$nsImg, [int]$l, [int]$t, [int]$r, [int]$b, [double]$scale, [int]$outW, [int]$outH) {
  $o = [System.Drawing.Bitmap]::new($outW, $outH)
  $gg = [System.Drawing.Graphics]::FromImage($o)
  $gg.InterpolationMode = "HighQualityBicubic"; $gg.PixelOffsetMode = "Half"
  $sw = [int]$nsImg.Width; $sh = [int]$nsImg.Height
  $xs = @(0, $l, ($sw - $r), $sw); $ys = @(0, $t, ($sh - $b), $sh)
  $dl = [int]($l * $scale); $dt = [int]($t * $scale); $dr = [int]($r * $scale); $db = [int]($b * $scale)
  $xd = @(0, $dl, ($outW - $dr), $outW); $yd = @(0, $dt, ($outH - $db), $outH)
  $ia = [System.Drawing.Imaging.ImageAttributes]::new(); $ia.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
  for ($i = 0; $i -lt 3; $i++) {
    for ($j = 0; $j -lt 3; $j++) {
      $dst = [System.Drawing.Rectangle]::new($xd[$i], $yd[$j], $xd[$i + 1] - $xd[$i], $yd[$j + 1] - $yd[$j])
      $gg.DrawImage($nsImg, $dst, $xs[$i], $ys[$j], $xs[$i + 1] - $xs[$i], $ys[$j + 1] - $ys[$j], [System.Drawing.GraphicsUnit]::Pixel, $ia)
    }
  }
  $gg.Dispose()
  return $o
}
$wide = New-NineSlice $perg 230 250 230 230 0.62 900 360
$wide.Save((Join-Path $Out "pergament-breit.png"), [System.Drawing.Imaging.ImageFormat]::Png)
"fertig"
