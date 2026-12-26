# Datei: tools/pfad-schilder.ps1 — Pfad mit Holzschildern statt Steinen (Nutzer, 13.12.)
#
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/pfad-schilder.ps1 <schild.jpg> <karten-ordner> <ausgabe-ordner> <steine.txt> [<hi/53.png>]
#   hi/53.png    Welt 5 vierfach vergrößert (wie für tools/karte.ps1) – ersetzt den Block am Schild „Welt 5“
#   schild.jpg   Entwurf des Holzschilds (heller Hintergrund)  → schild.png (freigestellt, 360 breit)
#   karten-ordner  karte-1.jpg … karte-8.jpg (1008 breit, mit Steinen)  → dieselben Namen ohne Steine
#   steine.txt   je Zeile „x y“ der Steine in Karten-Einheiten (1000 breit), z. B. aus der bisherigen game/path-layout.ts
# Steine werden aus dem umgebenden Sand aufgefüllt (Laplace) und bekommen die Sand-Struktur einer Spender-Stelle daneben.
param([string]$Sign, [string]$Maps, [string]$Out, [string]$StoneList, [string]$World5Hi)
Add-Type -AssemblyName System.Drawing
$regal = Get-Content -Raw (Join-Path $PSScriptRoot "regal-bilder.ps1")
$code = [regex]::Match($regal, '(?s)-TypeDefinition @"\r?\n(.*?)\r?\n"@').Groups[1].Value
$pfad = @"
public static class Pfad {
  static int R(int c) { return (c >> 16) & 255; }
  static int G(int c) { return (c >> 8) & 255; }
  static int B(int c) { return c & 255; }
  /// Heller, grauer Hintergrund (auch der weiche Schatten) von den Rändern her weg.
  public static Bitmap Key(int[] a, int w, int h) {
    var bg = new bool[w * h]; var q = new Queue<int>();
    Func<int, bool> isBg = p => { int mx = Math.Max(R(p), Math.Max(G(p), B(p))), mn = Math.Min(R(p), Math.Min(G(p), B(p))); return mx - mn < 18 && mx > 168; };
    for (int x = 0; x < w; x++) { q.Enqueue(x); q.Enqueue((h - 1) * w + x); }
    for (int y = 0; y < h; y++) { q.Enqueue(y * w); q.Enqueue(y * w + w - 1); }
    foreach (int i in q) bg[i] = true;
    while (q.Count > 0) {
      int i = q.Dequeue(); int x = i % w, y = i / w;
      int[] nx = { x - 1, x + 1, x, x }; int[] ny = { y, y, y - 1, y + 1 };
      for (int k = 0; k < 4; k++) {
        if (nx[k] < 0 || ny[k] < 0 || nx[k] >= w || ny[k] >= h) continue;
        int j = ny[k] * w + nx[k];
        if (!bg[j] && isBg(a[j])) { bg[j] = true; q.Enqueue(j); }
      }
    }
    var res = new int[w * h];
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++) {
        int i = y * w + x;
        if (bg[i]) continue;
        int nb = 0;
        for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
          int xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h && bg[yy * w + xx]) nb++;
        }
        int al = nb == 0 ? 255 : Math.Max(70, 255 - nb * 28);
        res[i] = (al << 24) | (a[i] & 0xFFFFFF);
      }
    return Regal.Write(res, w, h);
  }

  /// Steine füllen: Fläche = graue (wenig gesättigte) Pixel, die von der Mitte aus zusammenhängen, mindestens die
  /// Grund-Ellipse (0,6 · rx, ry; Grünes bleibt stehen), höchstens die Ellipse rx, ry; um 5 Punkte erweitert. Gefüllt aus dem Rand, mit Körnung.
  public static void Ellipses(int[] img, int w, int h, double[] c, double rx, double ry, int iters, double grain) {
    Prepare(w, h);
    // zwei Durchgänge: erst alle Flächen als Sperre für Spender merken, dann füllen
    for (int pass = 0; pass < 2; pass++)
    for (int e = 0; e < c.Length; e += 2) {
      int x0 = (int)(c[e] - rx) - 8, x1 = (int)(c[e] + rx) + 9, y0 = (int)(c[e + 1] - ry) - 8, y1 = (int)(c[e + 1] + ry) + 9;
      x0 = Math.Max(1, x0); y0 = Math.Max(1, y0); x1 = Math.Min(w - 1, x1); y1 = Math.Min(h - 1, y1);
      int rw = x1 - x0, rh = y1 - y0;
      var m = new bool[rw * rh];
      var ch = new double[3][]; for (int k = 0; k < 3; k++) ch[k] = new double[rw * rh];
      Func<int, int, double> el = (x, y) => { double dx = (x + x0 - c[e]) / rx, dy = (y + y0 - c[e + 1]) / ry; return dx * dx + dy * dy; };
      Func<int, int, double> core = (x, y) => { double dx = (x + x0 - c[e]) / (rx * 0.6), dy = (y + y0 - c[e + 1]) / (ry * 0.6); return dx * dx + dy * dy; };
      Func<int, bool> gray = p => Math.Max(R(p), Math.Max(G(p), B(p))) - Math.Min(R(p), Math.Min(G(p), B(p))) < 52;
      var stone = new bool[rw * rh];
      var q = new Queue<int>();
      for (int y = 0; y < rh; y++)
        for (int x = 0; x < rw; x++) {
          int p = img[(y + y0) * w + x + x0];
          ch[0][y * rw + x] = R(p); ch[1][y * rw + x] = G(p); ch[2][y * rw + x] = B(p);
          if (core(x, y) <= 1) { stone[y * rw + x] = true; q.Enqueue(y * rw + x); }
        }
      while (q.Count > 0) {
        int i = q.Dequeue(); int x = i % rw, y = i / rw;
        int[] nx = { x - 1, x + 1, x, x }; int[] ny = { y, y, y - 1, y + 1 };
        for (int k = 0; k < 4; k++) {
          if (nx[k] < 0 || ny[k] < 0 || nx[k] >= rw || ny[k] >= rh) continue;
          int j = ny[k] * rw + nx[k];
          if (!stone[j] && el(nx[k], ny[k]) <= 1 && gray(img[(ny[k] + y0) * w + nx[k] + x0])) { stone[j] = true; q.Enqueue(j); }
        }
      }
      // um 5 Punkte erweitern (weicher Rand, Schatten des Steins)
      for (int y = 1; y < rh - 1; y++)
        for (int x = 1; x < rw - 1; x++) {
          bool near = false;
          for (int dy = -5; dy <= 5 && !near; dy++)
            for (int dx = -5; dx <= 5 && !near; dx++) {
              int xx = x + dx, yy = y + dy;
              if (xx >= 0 && yy >= 0 && xx < rw && yy < rh && dx * dx + dy * dy <= 25 && stone[yy * rw + xx]) near = true;
            }
          // Grünes (Bäume, Büsche, Gras vor oder neben dem Stein) bleibt stehen
          int gp = img[(y + y0) * w + x + x0];
          m[y * rw + x] = near && !(G(gp) > R(gp) + 10 && G(gp) > B(gp) + 20) && !Wood(x + x0, y + y0, gp);
        }
      if (pass == 0) {
        for (int y = 0; y < rh; y++) for (int x = 0; x < rw; x++) if (m[y * rw + x]) forbid[(y + y0) * w + x + x0] = true;
        continue;
      }
      double sr = 0, sg = 0, sb = 0; int n = 0;
      for (int y = 1; y < rh - 1; y++)
        for (int x = 1; x < rw - 1; x++)
          if (!m[y * rw + x] && (m[y * rw + x - 1] || m[y * rw + x + 1] || m[(y - 1) * rw + x] || m[(y + 1) * rw + x])) { sr += ch[0][y * rw + x]; sg += ch[1][y * rw + x]; sb += ch[2][y * rw + x]; n++; }
      if (n == 0) n = 1;
      for (int i = 0; i < m.Length; i++) if (m[i]) { ch[0][i] = sr / n; ch[1][i] = sg / n; ch[2][i] = sb / n; }
      for (int it = 0; it < iters; it++)
        for (int y = 1; y < rh - 1; y++)
          for (int x = 1; x < rw - 1; x++) {
            int i = y * rw + x; if (!m[i]) continue;
            for (int k = 0; k < 3; k++) { var a = ch[k]; a[i] += 1.9 * ((a[i - 1] + a[i + 1] + a[i - rw] + a[i + rw]) / 4 - a[i]); }
          }
      // Laplace als Startwert, dann die Umgebung in Stücken hineintragen (Nutzer, 13.12.: Flecken wirkten
      // verschwommen, eingesetzte Sand-Struktur passte nicht zu den Streifen daneben)
      for (int y = 0; y < rh; y++)
        for (int x = 0; x < rw; x++) {
          int i = y * rw + x; if (!m[i]) continue;
          int r = Math.Max(0, Math.Min(255, (int)ch[0][i])), gg = Math.Max(0, Math.Min(255, (int)ch[1][i])), b = Math.Max(0, Math.Min(255, (int)ch[2][i]));
          img[(y + y0) * w + x + x0] = (255 << 24) | (r << 16) | (gg << 8) | b;
        }
      Inpaint.Fill(img, w, h, m, x0, y0, rw, rh, forbid, 11 + e);
    }
  }

  /// Sperre für Quellen beim Füllen: alle Stein-Flächen (im ersten Durchgang gesetzt).
  static bool[] forbid;
  /// Holz in diesen Rechtecken (x0, y0, x1, y1 in Bildpunkten) bleibt beim Füllen stehen – Holzschilder der Karte,
  /// die halb auf einem Stein standen (Nutzer, 13.12.: Schild neben Level 44 war halb ausgeschnitten).
  public static int[] Keep = new int[0];
  static bool Wood(int x, int y, int p) {
    for (int k = 0; k + 3 < Keep.Length; k += 4)
      if (x >= Keep[k] && y >= Keep[k + 1] && x < Keep[k + 2] && y < Keep[k + 3])
        return R(p) < 232 && R(p) > G(p) + 18 && G(p) > B(p) + 5;
    return false;
  }
  /// Kopierten Block aus tools/karte.ps1 ersetzen (Nutzer, 13.12.: Wasserfall versetzt, Baum halb – dort lag das gemalte
  /// Schild „Welt 5“, überdeckt mit einem Stück von weiter oben): Ausschnitt rect (x0, y0, x1, y1 in Kartenpunkten) aus
  /// dem vierfach vergrößerten Welt-Bild neu einsetzen – Karte(x, y) = Quelle((x - ox) / s, (y - oy) / s) – mit weichem
  /// Rand; nur das gemalte Schild darin (Holz, weiße Schrift, in sign) wird durch ein Waldstück desselben Bildes ersetzt,
  /// um (ddx, ddy) Quellpunkte versetzt, mit weichem Rand (Auffüllen aus der Umgebung setzte Weg und Steine wild zusammen).
  public static void Restore(int[] img, int w, int h, int[] src, int sw, int sh, double s, double ox, double oy, int[] rect, int[] sign, double ddx, double ddy) {
    int x0 = rect[0], y0 = rect[1], rw = rect[2] - x0, rh = rect[3] - y0;
    var m = new bool[rw * rh];
    for (int y = 0; y < rh; y++)
      for (int x = 0; x < rw; x++) {
        int X = x + x0, Y = y + y0; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        double fx = (X - ox) / s, fy = (Y - oy) / s;
        int ix = (int)Math.Floor(fx), iy = (int)Math.Floor(fy); if (ix < 0 || iy < 0 || ix + 1 >= sw || iy + 1 >= sh) continue;
        double tx = fx - ix, ty = fy - iy; double[] v = new double[3];
        for (int k = 0; k < 3; k++) {
          int sh2 = 16 - 8 * k;
          double p00 = (src[iy * sw + ix] >> sh2) & 255, p10 = (src[iy * sw + ix + 1] >> sh2) & 255;
          double p01 = (src[(iy + 1) * sw + ix] >> sh2) & 255, p11 = (src[(iy + 1) * sw + ix + 1] >> sh2) & 255;
          v[k] = (p00 * (1 - tx) + p10 * tx) * (1 - ty) + (p01 * (1 - tx) + p11 * tx) * ty;
        }
        // weicher Rand zum Rest der Karte (am Bildrand links nicht nötig)
        double d = Math.Min(Math.Min(X == 0 ? 99 : x, rw - 1 - x), Math.Min(y, rh - 1 - y));
        double a = d >= 16 ? 1 : d / 16.0; a = a * a * (3 - 2 * a);
        int p = img[Y * w + X];
        int r = (int)(v[0] * a + R(p) * (1 - a)), g = (int)(v[1] * a + G(p) * (1 - a)), bb = (int)(v[2] * a + B(p) * (1 - a));
        img[Y * w + X] = (255 << 24) | (r << 16) | (g << 8) | bb;
        // gemaltes Schild: Holz (warmes Braun) oder weiße Schrift, nur im Schild-Rechteck
        if (X >= sign[0] && Y >= sign[1] && X < sign[2] && Y < sign[3]) {
          bool wood = v[0] > 70 && v[0] < 215 && v[0] > v[1] + 12 && v[1] > v[2] + 8;
          bool text = Math.Min(v[0], Math.Min(v[1], v[2])) > 175 && v[0] >= v[2] - 4;
          m[y * rw + x] = wood || text;
        }
      }
    // Schild erweitern (Buchstaben-Ränder, Maserung), dann weich ausblenden
    var mm = new bool[rw * rh];
    for (int y = 0; y < rh; y++)
      for (int x = 0; x < rw; x++) {
        bool near = false;
        for (int dy = -5; dy <= 5 && !near; dy++) for (int dx = -5; dx <= 5; dx++) {
          int xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < rw && yy < rh && dx * dx + dy * dy <= 25 && m[yy * rw + xx]) { near = true; break; }
        }
        mm[y * rw + x] = near;
      }
    // Schild-Pixel, deren Umgebung (außerhalb des Schilds, 14 Punkte entfernt) überwiegend Weg-Sand ist, bekommen Sand
    var sandy = new bool[rw * rh];
    for (int y = 0; y < rh; y++)
      for (int x = 0; x < rw; x++) {
        if (!mm[y * rw + x]) continue;
        int ns = 0, no = 0;
        for (int k = 0; k < 16; k++) {
          int xx = x + (int)Math.Round(14 * Math.Cos(k * Math.PI / 8)), yy = y + (int)Math.Round(14 * Math.Sin(k * Math.PI / 8));
          if (xx < 0 || yy < 0 || xx >= rw || yy >= rh || mm[yy * rw + xx]) continue;
          int X0 = xx + x0, Y0 = yy + y0; if (X0 < 0 || X0 >= w) continue;
          int p = img[Y0 * w + X0];
          if (R(p) > 150 && R(p) >= G(p) && G(p) > B(p) + 20) ns++; else no++;
        }
        sandy[y * rw + x] = ns > no;
      }
    for (int y = 0; y < rh; y++)
      for (int x = 0; x < rw; x++) {
        if (sandy[y * rw + x]) continue;
        int n = 0, c = 0;
        for (int dy = -4; dy <= 4; dy++) for (int dx = -4; dx <= 4; dx++) {
          int xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= rw || yy >= rh) continue; n++; if (mm[yy * rw + xx]) c++;
        }
        double a = n > 0 ? (double)c / n : 0; if (a <= 0) continue;
        int X = x + x0, Y = y + y0; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        int sx = (int)Math.Round((X - ox) / s + ddx * 4), sy = (int)Math.Round((Y - oy) / s + ddy * 4);
        if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) continue;
        int q = src[sy * sw + sx], p = img[Y * w + X];
        int r = (int)(R(q) * a + R(p) * (1 - a)), g = (int)(G(q) * a + G(p) * (1 - a)), bb = (int)(B(q) * a + B(p) * (1 - a));
        img[Y * w + X] = (255 << 24) | (r << 16) | (g << 8) | bb;
      }
    if (forbid == null) forbid = new bool[w * h];
    Inpaint.Fill(img, w, h, sandy, x0, y0, rw, rh, forbid, 5);
  }
  static void Prepare(int w, int h) { forbid = new bool[w * h]; }
}
/// Lücke füllen, indem die Umgebung in Stücken (7 × 7) hineingetragen wird (PatchMatch + Abstimmung, grob → fein,
/// nach Wexler/Barnes): Sandstreifen, Wegränder und Gras laufen weiter, statt verschwommen oder fremd zu wirken.
/// Quelle ist nur unberührtes Bild (keine Stein-Fläche, `forbid`), im Umkreis MARGIN um die Lücke.
public static class Inpaint {
  const int PR = 3, MARGIN = 90, GROW = 7, SAND = 60, HARD = 55;
  class Lv { public int W, H; public float[][] C; public bool[] hole, src, okc; }

  public static void Fill(int[] img, int w, int h, bool[] m, int mx, int my, int mw, int mh, bool[] forbid, int seed) {
    var rnd = new Random(seed);
    int ax = Math.Max(0, mx - MARGIN), ay = Math.Max(0, my - MARGIN);
    int bx = Math.Min(w, mx + mw + MARGIN), by = Math.Min(h, my + mh + MARGIN);
    var L0 = new Lv { W = bx - ax, H = by - ay };
    int N = L0.W * L0.H;
    L0.C = new float[3][]; for (int k = 0; k < 3; k++) L0.C[k] = new float[N];
    L0.hole = new bool[N]; L0.src = new bool[N];
    for (int y = 0; y < L0.H; y++)
      for (int x = 0; x < L0.W; x++) {
        int g = (ay + y) * w + ax + x, i = y * L0.W + x;
        int lx = ax + x - mx, ly = ay + y - my;
        bool inHole = lx >= 0 && ly >= 0 && lx < mw && ly < mh && m[ly * mw + lx];
        L0.hole[i] = inHole; L0.src[i] = !inHole && !forbid[g];
        int p = img[g];
        L0.C[0][i] = (p >> 16) & 255; L0.C[1][i] = (p >> 8) & 255; L0.C[2][i] = p & 255;
      }
    // Schattenrand des Steins mit in die Lücke (GROW Punkte), Quelle nur Sand (Farbe am Rand):
    // sonst wachsen Felsen, Gegenstände und Schattenreste in den Weg.
    var grown = (bool[])L0.hole.Clone();
    for (int y = 0; y < L0.H; y++)
      for (int x = 0; x < L0.W; x++) {
        if (L0.hole[y * L0.W + x]) continue;
        for (int dy = -GROW; dy <= GROW && !grown[y * L0.W + x]; dy++)
          for (int dx = -GROW; dx <= GROW; dx++) {
            int xx = x + dx, yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < L0.W && yy < L0.H && dx * dx + dy * dy <= GROW * GROW && L0.hole[yy * L0.W + xx]) { grown[y * L0.W + x] = true; break; }
          }
      }
    // eindeutig Sand: hell, rot ≥ grün > blau (kein Gras, kein Schatten, kein grauer Stein)
    Func<int, bool> sandLike = i => L0.C[0][i] > 150 && L0.C[0][i] >= L0.C[1][i] && L0.C[1][i] > L0.C[2][i] + 20;
    double mr = 0, mg = 0, mb = 0; int mn = 0;
    for (int y = 1; y < L0.H - 1; y++)
      for (int x = 1; x < L0.W - 1; x++) {
        int i = y * L0.W + x; if (grown[i] || !L0.src[i]) continue;
        if (grown[i - 1] || grown[i + 1] || grown[i - L0.W] || grown[i + L0.W]) {
          if (!sandLike(i)) continue;
          mr += L0.C[0][i]; mg += L0.C[1][i]; mb += L0.C[2][i]; mn++;
        }
      }
    if (mn > 0) { mr /= mn; mg /= mn; mb /= mn; }
    for (int i = 0; i < N; i++) {
      // fremde Stein-Flächen und Grünes (Bäume, Gras) nicht anfassen
      if (grown[i] && !L0.hole[i] && (!L0.src[i] || (L0.C[1][i] > L0.C[0][i] + 10 && L0.C[1][i] > L0.C[2][i] + 20))) grown[i] = false;
      L0.hole[i] = grown[i];
      // nur Sand in der Farbe am Rand der Lücke – kein Gras (wuchs als grüner Teich zwischen Bäume), keine grauen
      // Steine, Felsen, dunklen Streifen und Schatten; Grünes vor dem Stein bleibt ohnehin stehen
      double dr = L0.C[0][i] - mr, dg = L0.C[1][i] - mg, db = L0.C[2][i] - mb;
      bool sand = sandLike(i) && (mn == 0 || dr * dr + dg * dg + db * db < SAND * SAND);
      L0.src[i] = L0.src[i] && !grown[i] && sand;
    }
    // Pyramide
    var lv = new List<Lv> { L0 };
    while (true) {
      var a = lv[lv.Count - 1];
      if (Math.Min(a.W, a.H) < 48) break;
      var b = new Lv { W = a.W / 2, H = a.H / 2 };
      int n = b.W * b.H;
      b.C = new float[3][]; for (int k = 0; k < 3; k++) b.C[k] = new float[n];
      b.hole = new bool[n]; b.src = new bool[n];
      for (int y = 0; y < b.H; y++)
        for (int x = 0; x < b.W; x++) {
          int i = y * b.W + x; bool hh = false, ss = true;
          for (int dy = 0; dy < 2; dy++) for (int dx = 0; dx < 2; dx++) {
            int j = (2 * y + dy) * a.W + 2 * x + dx;
            hh |= a.hole[j]; ss &= a.src[j];
            for (int k = 0; k < 3; k++) b.C[k][i] += a.C[k][j] / 4;
          }
          b.hole[i] = hh; b.src[i] = ss && !hh;
        }
      lv.Add(b);
      if (lv.Count >= 4) break;
    }
    foreach (var l in lv) Centers(l);
    int[] nnx = null, nny = null; int pw = 0, ph = 0;
    for (int li = lv.Count - 1; li >= 0; li--) {
      var l = lv[li];
      int n = l.W * l.H;
      var tx = new int[n]; var ty = new int[n];
      var tgt = Targets(l);
      // Startwerte: von der gröberen Stufe hochgerechnet, sonst zufällig
      foreach (int i in tgt) {
        int x = i % l.W, y = i / l.W; int sx = -1, sy = -1;
        if (nnx != null) {
          int cx = Math.Min(pw - 1, x / 2), cy = Math.Min(ph - 1, y / 2), ci = cy * pw + cx;
          if (nnx[ci] >= 0) { sx = nnx[ci] * 2 + (x & 1); sy = nny[ci] * 2 + (y & 1); }
        }
        if (sx < 0 || sy < 0 || sx >= l.W || sy >= l.H || !l.okc[sy * l.W + sx]) RandomCenter(l, rnd, out sx, out sy);
        tx[i] = sx; ty[i] = sy;
      }
      if (nnx != null) Vote(l, tgt, tx, ty);
      int em = li == lv.Count - 1 ? 8 : 4;
      for (int it = 0; it < em; it++) {
        Match(l, tgt, tx, ty, rnd, it);
        Vote(l, tgt, tx, ty);
      }
      nnx = new int[n]; nny = new int[n];
      for (int i = 0; i < n; i++) nnx[i] = -1;
      foreach (int i in tgt) { nnx[i] = tx[i]; nny[i] = ty[i]; }
      pw = l.W; ph = l.H;
    }
    // nahtlos an den Rand angleichen: Korrektur D glatt (Laplace) in der Lücke, am Rand = Original − Füllung
    var orig0 = new float[3][];
    for (int k = 0; k < 3; k++) { orig0[k] = new float[N]; }
    for (int y = 0; y < L0.H; y++)
      for (int x = 0; x < L0.W; x++) {
        int p = img[(ay + y) * w + ax + x], i = y * L0.W + x;
        orig0[0][i] = (p >> 16) & 255; orig0[1][i] = (p >> 8) & 255; orig0[2][i] = p & 255;
      }
    var hl = new List<int>();
    for (int y = 1; y < L0.H - 1; y++) for (int x = 1; x < L0.W - 1; x++) if (L0.hole[y * L0.W + x]) hl.Add(y * L0.W + x);
    // Randpunkte, deren Farbe stark von der Füllung abweicht (Gras, Baum, Fels an Sand), gleichen nicht an –
    // sonst verschmiert ihre Farbe weit in die Lücke; dort bleibt die Kante wie ein Wegrand stehen.
    var hard = new bool[N * 4];
    foreach (int i in hl) {
      int[] nb = { i - 1, i + 1, i - L0.W, i + L0.W };
      for (int q = 0; q < 4; q++) {
        int j = nb[q]; if (L0.hole[j]) continue;
        float d0 = orig0[0][j] - L0.C[0][i], d1 = orig0[1][j] - L0.C[1][i], d2 = orig0[2][j] - L0.C[2][i];
        hard[i * 4 + q] = d0 * d0 + d1 * d1 + d2 * d2 > HARD * HARD;
      }
    }
    for (int k = 0; k < 3; k++) {
      var D = new float[N]; var C = L0.C[k]; var O = orig0[k];
      for (int it = 0; it < 1200; it++)
        foreach (int i in hl) {
          int[] nb = { i - 1, i + 1, i - L0.W, i + L0.W };
          float sum = 0;
          for (int q = 0; q < 4; q++) { int j = nb[q]; sum += L0.hole[j] ? D[j] : hard[i * 4 + q] ? D[i] : O[j] - C[i]; }
          D[i] += 1.9f * (sum / 4 - D[i]);
        }
      foreach (int i in hl) C[i] += D[i];
    }
    for (int y = 0; y < L0.H; y++)
      for (int x = 0; x < L0.W; x++) {
        int i = y * L0.W + x; if (!L0.hole[i]) continue;
        int r = Clamp(L0.C[0][i]), g = Clamp(L0.C[1][i]), b = Clamp(L0.C[2][i]);
        img[(ay + y) * w + ax + x] = (255 << 24) | (r << 16) | (g << 8) | b;
      }
  }
  static int Clamp(float v) { return v < 0 ? 0 : v > 255 ? 255 : (int)(v + 0.5f); }

  /// gültige Quell-Mitten: ganzes Stück aus Quell-Pixeln
  static void Centers(Lv l) {
    l.okc = new bool[l.W * l.H];
    for (int y = PR; y < l.H - PR; y++)
      for (int x = PR; x < l.W - PR; x++) {
        bool ok = true;
        for (int dy = -PR; dy <= PR && ok; dy++) for (int dx = -PR; dx <= PR; dx++) if (!l.src[(y + dy) * l.W + x + dx]) { ok = false; break; }
        l.okc[y * l.W + x] = ok;
      }
  }
  /// Ziel-Mitten: Stücke, die die Lücke berühren
  static List<int> Targets(Lv l) {
    var t = new List<int>();
    for (int y = PR; y < l.H - PR; y++)
      for (int x = PR; x < l.W - PR; x++) {
        bool touch = false;
        for (int dy = -PR; dy <= PR && !touch; dy++) for (int dx = -PR; dx <= PR; dx++) if (l.hole[(y + dy) * l.W + x + dx]) { touch = true; break; }
        if (touch) t.Add(y * l.W + x);
      }
    return t;
  }
  static void RandomCenter(Lv l, Random rnd, out int sx, out int sy) {
    for (int k = 0; k < 2000; k++) { sx = rnd.Next(l.W); sy = rnd.Next(l.H); if (l.okc[sy * l.W + sx]) return; }
    for (int i = 0; i < l.okc.Length; i++) if (l.okc[i]) { sx = i % l.W; sy = i / l.W; return; }
    sx = l.W / 2; sy = l.H / 2;
  }
  static float Dist(Lv l, int x, int y, int sx, int sy, float best) {
    float d = 0;
    for (int dy = -PR; dy <= PR; dy++) {
      int a = (y + dy) * l.W + x, b = (sy + dy) * l.W + sx;
      for (int dx = -PR; dx <= PR; dx++)
        for (int k = 0; k < 3; k++) { float e = l.C[k][a + dx] - l.C[k][b + dx]; d += e * e; }
      if (d >= best) return d;
    }
    return d;
  }
  static void Match(Lv l, List<int> tgt, int[] tx, int[] ty, Random rnd, int it) {
    int n = l.W * l.H;
    var dist = new float[n]; var isT = new bool[n];
    foreach (int i in tgt) { isT[i] = true; dist[i] = Dist(l, i % l.W, i / l.W, tx[i], ty[i], float.MaxValue); }
    for (int pass = 0; pass < 2; pass++) {
      bool fwd = ((it + pass) & 1) == 0; int step = fwd ? 1 : -1;
      for (int q = 0; q < tgt.Count; q++) {
        int i = tgt[fwd ? q : tgt.Count - 1 - q]; int x = i % l.W, y = i / l.W;
        // Weitergeben vom Nachbarn (links/oben bzw. rechts/unten)
        int[] nb = { i - step, i - step * l.W };
        int[] ox = { step, 0 }, oy = { 0, step };
        for (int k = 0; k < 2; k++) {
          int j = nb[k]; if (j < 0 || j >= n || !isT[j]) continue;
          int sx = tx[j] + ox[k], sy = ty[j] + oy[k];
          if (sx < 0 || sy < 0 || sx >= l.W || sy >= l.H || !l.okc[sy * l.W + sx]) continue;
          float d = Dist(l, x, y, sx, sy, dist[i]);
          if (d < dist[i]) { dist[i] = d; tx[i] = sx; ty[i] = sy; }
        }
        // Zufallssuche mit schrumpfendem Radius
        for (int r = Math.Max(l.W, l.H); r >= 1; r /= 2) {
          int sx = tx[i] + rnd.Next(-r, r + 1), sy = ty[i] + rnd.Next(-r, r + 1);
          if (sx < 0 || sy < 0 || sx >= l.W || sy >= l.H || !l.okc[sy * l.W + sx]) continue;
          float d = Dist(l, x, y, sx, sy, dist[i]);
          if (d < dist[i]) { dist[i] = d; tx[i] = sx; ty[i] = sy; }
        }
      }
    }
  }
  /// Abstimmen: jedes Lücken-Pixel = gewichtetes Mittel aller Stücke, die es abdecken
  static void Vote(Lv l, List<int> tgt, int[] tx, int[] ty) {
    int n = l.W * l.H;
    var acc = new float[3][]; for (int k = 0; k < 3; k++) acc[k] = new float[n];
    var wsum = new float[n];
    var ds = new float[tgt.Count];
    for (int q = 0; q < tgt.Count; q++) { int i = tgt[q]; ds[q] = Dist(l, i % l.W, i / l.W, tx[i], ty[i], float.MaxValue); }
    var sorted = (float[])ds.Clone(); Array.Sort(sorted);
    float s2 = Math.Max(1f, sorted[(int)(sorted.Length * 0.75)]);
    for (int q = 0; q < tgt.Count; q++) {
      int i = tgt[q]; int x = i % l.W, y = i / l.W;
      float wt = (float)Math.Exp(-ds[q] / (2 * s2));
      for (int dy = -PR; dy <= PR; dy++)
        for (int dx = -PR; dx <= PR; dx++) {
          int p = (y + dy) * l.W + x + dx; if (!l.hole[p]) continue;
          int s = (ty[i] + dy) * l.W + tx[i] + dx;
          for (int k = 0; k < 3; k++) acc[k][p] += wt * l.C[k][s];
          wsum[p] += wt;
        }
    }
    for (int p = 0; p < n; p++) if (l.hole[p] && wsum[p] > 0) for (int k = 0; k < 3; k++) l.C[k][p] = acc[k][p] / wsum[p];
  }
}
"@
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition ($code + "`n" + $pfad)
$png = [System.Drawing.Imaging.ImageFormat]::Png
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$ep = [System.Drawing.Imaging.EncoderParameters]::new(1)
$ep.Param[0] = [System.Drawing.Imaging.EncoderParameter]::new([System.Drawing.Imaging.Encoder]::Quality, [long]86)

# ── Schild freistellen und auf den Inhalt zuschneiden ──
$sb = [System.Drawing.Bitmap]::FromFile((Resolve-Path $Sign).Path)
$keyed = [Pfad]::Key([Regal]::Read($sb), $sb.Width, $sb.Height)
$px = [Regal]::Read($keyed)
$minX = $keyed.Width; $minY = $keyed.Height; $maxX = 0; $maxY = 0
for ($y = 0; $y -lt $keyed.Height; $y += 2) {
  for ($x = 0; $x -lt $keyed.Width; $x += 2) {
    if ((($px[$y * $keyed.Width + $x] -shr 24) -band 255) -gt 100) {
      if ($x -lt $minX) { $minX = $x }; if ($x -gt $maxX) { $maxX = $x }; if ($y -lt $minY) { $minY = $y }; if ($y -gt $maxY) { $maxY = $y }
    }
  }
}
$cw = $maxX - $minX + 4; $chh = $maxY - $minY + 4
$tw = 360; $th = [int]($chh * $tw / $cw)
$signBmp = [System.Drawing.Bitmap]::new($tw, $th)
$g = [System.Drawing.Graphics]::FromImage($signBmp); $g.InterpolationMode = "HighQualityBicubic"; $g.PixelOffsetMode = "Half"
$g.DrawImage($keyed, [System.Drawing.Rectangle]::new(0, 0, $tw, $th), [System.Drawing.Rectangle]::new($minX - 2, $minY - 2, $cw, $chh), [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()
$signBmp.Save((Join-Path $Out "schild.png"), $png)
"schild.png {0}x{1} (Ausschnitt {2},{3} {4}x{5})" -f $tw, $th, $minX, $minY, $cw, $chh

# ── Steine aus der Karte nehmen ──
$tiles = 1..8 | ForEach-Object { [System.Drawing.Bitmap]::FromFile((Resolve-Path (Join-Path $Maps "karte-$_.jpg")).Path) }
$TW = $tiles[0].Width; $TH = ($tiles | Measure-Object -Property Height -Sum).Sum
$all = [System.Drawing.Bitmap]::new($TW, $TH)
$g = [System.Drawing.Graphics]::FromImage($all); $yy = 0
foreach ($t in $tiles) { $g.DrawImageUnscaled($t, 0, $yy); $yy += $t.Height }
$g.Dispose()
$img = [Regal]::Read($all)
$f = $TW / 1000.0
$cs = New-Object System.Collections.Generic.List[double]
foreach ($l in Get-Content $StoneList) { $q = $l.Trim() -split "\s+"; if ($q.Length -ge 2) { $cs.Add([double]$q[0] * $f); $cs.Add([double]$q[1] * $f) } }
# Welt 5 links am Wasserfall (Level 51/52): Block aus tools/karte.ps1 durch das Original ersetzen, Schild „Welt 5“ füllen
if ($World5Hi) {
  $hb = [System.Drawing.Bitmap]::FromFile((Resolve-Path $World5Hi).Path)
  [Pfad]::Restore($img, $TW, $TH, [Regal]::Read($hb), $hb.Width, $hb.Height, 0.379, -59, 1139, [int[]]@(0, 1440, 236, 1835), [int[]]@(0, 1540, 205, 1820), 60, 238)
  $hb.Dispose()
}
# Holzschild der Karte neben Level 44 (stand halb auf einem Stein)
[Pfad]::Keep = [int[]]@(350, 2925, 445, 3025)
[Pfad]::Ellipses($img, $TW, $TH, $cs.ToArray(), 92, 50, 1500, 5)

$clean = [Regal]::Write($img, $TW, $TH)
$yy = 0; $i = 1
foreach ($t in $tiles) {
  $part = $clean.Clone([System.Drawing.Rectangle]::new(0, $yy, $TW, $t.Height), $clean.PixelFormat)
  $part.Save((Join-Path $Out "karte-$i.jpg"), $enc, $ep)
  $yy += $t.Height; $i++
}
"fertig: {0} Steine" -f ($cs.Count / 2)

# ── Welt-Schild (hängt oben über dem Pfad): nur das Brett, gerade gerichtet, Mitte in die Breite gezogen ──
# Das Brett steht im Entwurf schräg (rechts höher): Scherung y' = y + SLOPE · x richtet es aus.
$SLOPE = 0.178
$desk = [System.Drawing.Bitmap]::new($cw, $chh + [int]($SLOPE * $cw) + 4)
$g = [System.Drawing.Graphics]::FromImage($desk); $g.InterpolationMode = "HighQualityBicubic"; $g.PixelOffsetMode = "Half"
$g.Transform = [System.Drawing.Drawing2D.Matrix]::new(1, $SLOPE, 0, 1, 0, 0)
$g.DrawImage($keyed, [System.Drawing.Rectangle]::new(0, 0, $cw, $chh), [System.Drawing.Rectangle]::new($minX - 2, $minY - 2, $cw, $chh), [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()
# Ober- und Unterkante des Bretts: deckende Zeilen nahe den Enden (5 % und 95 % der Breite)
$dp = [Regal]::Read($desk); $DW = $desk.Width
function Get-Edges([int]$col) {
  $top = -1; $bot = -1
  for ($y = 0; $y -lt $desk.Height; $y++) { if ((($dp[$y * $DW + $col] -shr 24) -band 255) -gt 160) { if ($top -lt 0) { $top = $y }; $bot = $y } }
  return @($top, $bot)
}
$eL = Get-Edges ([int]($cw * 0.05)); $eR = Get-Edges ([int]($cw * 0.95))
$by = [Math]::Min($eL[0], $eR[0]) - 2
# Unterkante: Ende der Planken (der Pfosten darunter gehört nicht dazu) – kleinere der beiden Randkanten
$bb = [Math]::Max($eL[1], $eR[1]) + 2
"Brett: Kanten links {0}..{1}, rechts {2}..{3}" -f $eL[0], $eL[1], $eR[0], $eR[1]
$bx = 0; $bw = $cw; $bh = $bb - $by
$WH = 250; $WW = 760; $s2 = $WH / $bh
$lw = [int](0.30 * $bw); $rw = $bw - [int](0.62 * $bw)
$world = [System.Drawing.Bitmap]::new($WW, $WH)
$g = [System.Drawing.Graphics]::FromImage($world); $g.InterpolationMode = "HighQualityBicubic"; $g.PixelOffsetMode = "Half"
$dl = [int]($lw * $s2); $dr = [int]($rw * $s2)
$g.DrawImage($desk, [System.Drawing.Rectangle]::new(0, 0, $dl, $WH), [System.Drawing.Rectangle]::new($bx, $by, $lw, $bh), [System.Drawing.GraphicsUnit]::Pixel)
$g.DrawImage($desk, [System.Drawing.Rectangle]::new($dl - 1, 0, $WW - $dl - $dr + 2, $WH), [System.Drawing.Rectangle]::new($bx + $lw, $by, [int](0.08 * $bw), $bh), [System.Drawing.GraphicsUnit]::Pixel)
$g.DrawImage($desk, [System.Drawing.Rectangle]::new($WW - $dr, 0, $dr, $WH), [System.Drawing.Rectangle]::new($bx + $bw - $rw, $by, $rw, $bh), [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()
$world.Save((Join-Path $Out "welt-schild.png"), $png)
"welt-schild.png {0}x{1}" -f $WW, $WH
