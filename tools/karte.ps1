# Baut die Pfad-Karte (assets/pfad/karte-N.jpg) aus den sechs Welt-Bildern in tools/karte-quellen.
#
# Einheitliches Bild über alle Welten, Maßstab ist Welt 6 (die letzte):
#   - jede Welt bekommt eigenen Zoom (aus Steinabstand und Steingröße), Steine werden einzeln auf
#     Welt-6-Größe gebracht, zu große Lücken bekommen einen Stein dazu;
#   - jede Welt hat genau 21 Steine (Level auf jedem dritten), zu lange Welten werden oben gekürzt;
#   - an den Nähten wird der Weg (per Farbe erkannt) auf gleiche Breite und Lage gebracht, der Schnitt
#     läuft unregelmäßig dort, wo sich beide Bilder am ähnlichsten sind.
#
# Vorher die Bilder mit Real-ESRGAN vierfach vergrößern (nach <hi>, gleiche Namen als .png):
#   realesrgan-ncnn-vulkan.exe -i tools/karte-quellen -o <hi> -n realesrgan-x4plus -f png
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/karte.ps1 <hi> tools/karte-quellen <ausgabe>
# Steinlisten (<id>.man): x,y je Zeile im Original (756 breit), in Wegreihenfolge von unten nach oben.
# Ausgabe: karte-N.jpg, info.txt (Steine, Teile, Welten) für tools/karte-layout.js, ueber.png (Übersicht)
param([string]$Hi, [string]$Src, [string]$OutDir)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
using System.Text; using System.Collections.Generic; using System.Linq;

public class Stone { public double X, Y, F = 1; public bool Added; public Stone(double x, double y, bool a) { X = x; Y = y; Added = a; } }

public class World {
  public string Id; public int Num;          // Weltnummer 1..6
  public byte[] P; public int W4, H4;        // Bild in vierfacher Größe (RGB)
  public List<Stone> Stones = new List<Stone>(), Dropped = new List<Stone>();
  public double StoneW, StoneH;              // Steingröße im Original (756 breit)
  public int Add, Keep, DropBot, DropTop;                      // Steine dazu / behalten (0 = alle)
  public double Z = 1, S = 1, X0 = 0, Top, Bot, SA, SB;
  public double[] Up, Down;                  // Naht: {Lsrc, Rsrc, Cout, PW}
  public double[] Mean = new double[3]; public double[,] Inv = new double[3,3];
  public int Rows; public int Off; public byte[] Out; public int[] Swatch; public double[] SwatchMean, SwatchBlur; public List<int[]> Bank; public double[] BankMean;
}

public static class Karte {
  const int W = 756, H = 1344, OW = 1008; const double Q = OW / (double)W;
  const int OV = 60, D = 320;                // Überlappung und Auslauf der Wegangleichung (Einheiten)
  const double TS = 80, TP = 96;             // Steingröße und Steinabstand von Welt 6
  public static StringBuilder Log = new StringBuilder(); public static double Thr = 0.6; public static bool LevelsOnly = true; public static int LevelCount = 39; public static double LevelScale = 1.5; public static bool EvenSpacing = false;   // gleiche Weglängen: sichtbare Abstände schwanken trotzdem, Level rutschen in Nachbarwelten

  static double Sm(double t) { t = Math.Max(0, Math.Min(1, t)); return t * t * (3 - 2 * t); }

  public static void Load(World w, string png) {
    var b = new Bitmap(png); w.W4 = b.Width; w.H4 = b.Height;
    var d = b.LockBits(new Rectangle(0, 0, w.W4, w.H4), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
    w.P = new byte[w.W4 * 3 * w.H4];
    for (int y = 0; y < w.H4; y++) Marshal.Copy(IntPtr.Add(d.Scan0, y * d.Stride), w.P, y * w.W4 * 3, w.W4 * 3);
    b.UnlockBits(d); b.Dispose();
  }

  // ---- Wegfarbe -------------------------------------------------------------------------------
  static double[] Px(World w, int x, int y) { x = Math.Max(0, Math.Min(w.W4 - 1, x)); y = Math.Max(0, Math.Min(w.H4 - 1, y)); int i = (y * w.W4 + x) * 3; return new double[] { w.P[i + 2], w.P[i + 1], w.P[i] }; }
  static double Dist(World w, double[] s) { double[] d = { s[0] - w.Mean[0], s[1] - w.Mean[1], s[2] - w.Mean[2] }; double v = 0; for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) v += d[i] * w.Inv[i, j] * d[j]; return Math.Sqrt(Math.Max(0, v)); }
  static bool InStone(World w, double x, double y, double grow) { foreach (var s in w.Stones) { double sw = SizeAt(w, s.Y) * s.F, a = (x - s.X) / (sw * 0.5 * grow), b = (y - s.Y) / (sw * w.StoneH / w.StoneW * 0.5 * grow); if (a * a + b * b < 1) return true; } return false; }
  // ist (x,y) im Original-Maßstab Weg? (Steine zählen als Weg)
  public static bool IsPath(World w, double x, double y) {
    if (InStone(w, x, y, 1.15)) return true;
    double sum = 0; int n = 0;
    for (int dy = -2; dy <= 2; dy += 2) for (int dx = -2; dx <= 2; dx += 2) { sum += Dist(w, Px(w, (int)(x * 4) + dx, (int)(y * 4) + dy)) < 3.2 ? 1 : 0; n++; }
    return sum / n > 0.5;
  }
  public static void Learn(World w) {
    var samples = new List<double[]>();
    foreach (var a in w.Stones) {
      Stone nb = null; double best = 1e9;
      foreach (var b in w.Stones) { if (a == b) continue; double d = Math.Pow(a.X - b.X, 2) + Math.Pow(a.Y - b.Y, 2); if (d < best) { best = d; nb = b; } }
      if (nb == null) continue;
      for (int k = 1; k <= 3; k++) {
        double t = k / 4.0, mx = a.X + (nb.X - a.X) * t, my = a.Y + (nb.Y - a.Y) * t;
        if (InStone(w, mx, my, 1.1)) continue;
        for (int dy = -8; dy <= 8; dy += 4) for (int dx = -8; dx <= 8; dx += 4) samples.Add(Px(w, (int)(mx * 4) + dx, (int)(my * 4) + dy));
      }
    }
    for (int pass = 0; pass < 2; pass++) {
      var m = new double[3]; foreach (var s in samples) for (int c = 0; c < 3; c++) m[c] += s[c] / samples.Count;
      var cov = new double[3, 3]; foreach (var s in samples) for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) cov[i, j] += (s[i] - m[i]) * (s[j] - m[j]) / samples.Count;
      for (int i = 0; i < 3; i++) cov[i, i] += 25;
      w.Mean = m; w.Inv = Invert(cov);
      if (pass == 0) samples = samples.Where(s => Dist(w, s) < 3).ToList();
    }
  }
  static double[,] Invert(double[,] a) {
    double det = a[0,0]*(a[1,1]*a[2,2]-a[1,2]*a[2,1]) - a[0,1]*(a[1,0]*a[2,2]-a[1,2]*a[2,0]) + a[0,2]*(a[1,0]*a[2,1]-a[1,1]*a[2,0]);
    var r = new double[3,3];
    r[0,0]=(a[1,1]*a[2,2]-a[1,2]*a[2,1])/det; r[0,1]=(a[0,2]*a[2,1]-a[0,1]*a[2,2])/det; r[0,2]=(a[0,1]*a[1,2]-a[0,2]*a[1,1])/det;
    r[1,0]=(a[1,2]*a[2,0]-a[1,0]*a[2,2])/det; r[1,1]=(a[0,0]*a[2,2]-a[0,2]*a[2,0])/det; r[1,2]=(a[0,2]*a[1,0]-a[0,0]*a[1,2])/det;
    r[2,0]=(a[1,0]*a[2,1]-a[1,1]*a[2,0])/det; r[2,1]=(a[0,1]*a[2,0]-a[0,0]*a[2,1])/det; r[2,2]=(a[0,0]*a[1,1]-a[0,1]*a[1,0])/det;
    return r;
  }
  /// Wegkanten über mehrere Zeilen um y, Median
  public static double[] EdgesMed(World w, double y, double x) {
    var L = new List<double>(); var Rr = new List<double>();
    for (int d = -16; d <= 16; d += 4) { var e = Edges(w, y + d, x); L.Add(e[0]); Rr.Add(e[1]); }
    L.Sort(); Rr.Sort(); return new double[] { L[L.Count / 2], Rr[Rr.Count / 2] };
  }
  /// Wegkanten in Zeile y (Original), der Lauf, der x am nächsten liegt
  public static double[] Edges(World w, double y, double x) {
    var runs = new List<double[]>(); double start = -1, last = -1;
    for (double px = 0; px <= W; px += 1) {
      bool p = px < W && IsPath(w, px, y);
      if (p) { if (start < 0) start = px; last = px; }
      else if (start >= 0 && px - last > 6) { if (last - start > 25) runs.Add(new double[] { start, last }); start = -1; }
    }
    double[] best = null; double bd = 1e9;
    foreach (var r in runs) { double d = x < r[0] ? r[0] - x : x > r[1] ? x - r[1] : 0; if (d < bd) { bd = d; best = r; } }
    return best ?? new double[] { x - 60, x + 60 };
  }

  // ---- Steine ändern (im Bild) -------------------------------------------------------------------
  static double Sample(byte[] p, int pw, int ph, double x, double y, int c) {
    x = Math.Max(0, Math.Min(pw - 1.001, x)); y = Math.Max(0, Math.Min(ph - 1.001, y));
    int ix = (int)x, iy = (int)y; double fx = x - ix, fy = y - iy; int i = (iy * pw + ix) * 3 + c, n = pw * 3;
    return (p[i] * (1 - fx) + p[i + 3] * fx) * (1 - fy) + (p[i + n] * (1 - fx) + p[i + n + 3] * fx) * fy;
  }
  /// Stein (mit etwas Umgebung) aus (fx,fy) nach (tx,ty) kopieren, um s vergrößert, weicher Rand
  static void Stamp(World w, byte[] src, double fx, double fy, double tx, double ty, double s) { Stamp(w, src, fx, fy, tx, ty, s, false); }
  /// occlude: was in der unteren Hälfte nicht Weg ist (Baum, Schild, Wiese davor), bleibt vorne
  static void Stamp(World w, byte[] src, double fx, double fy, double tx, double ty, double s, bool occlude) {
    double bw = SizeAt(w, fy), rx = bw * 0.5 * s * 4 * 1.18, ry = bw * w.StoneH / w.StoneW * 0.5 * s * 4 * 1.32;
    int x0 = (int)(tx * 4 - rx) - 2, x1 = (int)(tx * 4 + rx) + 2, y0 = (int)(ty * 4 - ry) - 2, y1 = (int)(ty * 4 + ry) + 2;
    for (int y = Math.Max(0, y0); y <= Math.Min(w.H4 - 1, y1); y++)
      for (int x = Math.Max(0, x0); x <= Math.Min(w.W4 - 1, x1); x++) {
        double dx = (x - tx * 4) / rx, dy = (y - ty * 4) / ry, r = Math.Sqrt(dx * dx + dy * dy);
        if (r >= 1) continue;
        double a = r < 0.9 ? 1 : Sm((1 - r) / 0.1);
        double sx = fx * 4 + (x - tx * 4) / s, sy = fy * 4 + (y - ty * 4) / s;
        int i = (y * w.W4 + x) * 3;
        if (occlude) {
          double front = Sm((y - (ty * 4 - ry * 0.15)) / (ry * 0.3));
          double[] o = { src[i + 2], src[i + 1], src[i] };
          double notPath = Math.Max(0, Math.Min(1, (Dist(w, o) - 2.6) / 1.2));
          // innerhalb des alten (kleineren) Steins ist nichts „davor“ – sonst scheint sein Rand durch
          if (r * s < 1.05) notPath = 0;
          a *= 1 - front * notPath;
        }
        if (occlude) {
          // nur den Stein selbst (grau, Rand, Schatten) übernehmen: Weg und Wiese aus der Vorlage nicht mit
          // vergrößern – sonst wirkt der Stein mit dem Hintergrund verwischt
          double[] sc = { Sample(src, w.W4, w.H4, sx, sy, 2), Sample(src, w.W4, w.H4, sx, sy, 1), Sample(src, w.W4, w.H4, sx, sy, 0) };
          double stoneLike = Greenish(sc[0], sc[1], sc[2]) ? 0 : Sm((Dist(w, sc) - 2.8) / 0.6);
          a *= stoneLike;
          // vergrößerter Stein: leicht nachschärfen (Unschärfemaske), sonst wirkt er weich
          for (int c = 0; c < 3; c++) {
            double v = Sample(src, w.W4, w.H4, sx, sy, c), d = 1.6;
            double bl = (Sample(src, w.W4, w.H4, sx - d, sy, c) + Sample(src, w.W4, w.H4, sx + d, sy, c) + Sample(src, w.W4, w.H4, sx, sy - d, c) + Sample(src, w.W4, w.H4, sx, sy + d, c)) / 4;
            double sv = Math.Max(0, Math.Min(255, v + 0.9 * (v - bl)));
            w.P[i + c] = (byte)Math.Round(w.P[i + c] * (1 - a) + sv * a);
          }
          continue;
        }
        for (int c = 0; c < 3; c++) w.P[i + c] = (byte)Math.Round(w.P[i + c] * (1 - a) + Sample(src, w.W4, w.H4, sx, sy, c) * a);
      }
  }
  static double PathShare(World w, double x, double y) {
    int n = 0, k = 0;
    // die ganze Fläche, die der neue Stein samt Rand überdeckt, muss Weg sein (Schilder, Büsche usw. nicht zudecken)
    for (double a = 0; a < Math.PI * 2; a += Math.PI / 12) for (double r = 0; r <= 1.15; r += 0.23) {
      n++; if (Dist(w, Px(w, (int)((x + Math.Cos(a) * r * w.StoneW * 0.6) * 4), (int)((y + Math.Sin(a) * r * w.StoneH * 0.7) * 4))) < 2.4) k++; }
    return k / (double)n;
  }
  static bool IsPathColor(World w, double x, double y) { return Dist(w, Px(w, (int)(x * 4), (int)(y * 4))) < 3.2; }

  /// Abstand mit Blick auf die Schräg-Ansicht: senkrecht wirkt alles gestaucht
  static double Iso(Stone a, Stone b) { return Math.Sqrt(Math.Pow(a.X - b.X, 2) + Math.Pow((a.Y - b.Y) * 1.6, 2)); }
  public static void AddStones(World w) {
    if (w.Add <= 0) return;
    var src = (byte[])w.P.Clone();
    // Vorlage: der Stein mit dem meisten Weg ringsum
    Stone tpl = null; double bestShare = -1;
    foreach (var s in w.Stones) { int n = 0, k = 0;
      for (double a = 0; a < Math.PI * 2; a += Math.PI / 12) { n++; if (IsPathColor(w, s.X + Math.Cos(a) * w.StoneW * 0.85, s.Y + Math.Sin(a) * w.StoneH * 1.0)) k++; }
      double sh = k / (double)n; if (sh > bestShare) { bestShare = sh; tpl = s; } }
    var skip = new HashSet<Stone>();
    for (int t = 0; t < w.Add; t++) {
      var ord = w.Stones; // Listen stehen in Wegreihenfolge (von unten nach oben)
      var iso = new List<double>(); for (int i = 1; i < ord.Count; i++) iso.Add(Iso(ord[i], ord[i - 1]));
      double med = iso.OrderBy(v => v).ElementAt(iso.Count / 2);
      double best = 0; Stone a0 = null, b0 = null;
      for (int i = 1; i < ord.Count - 1; i++) { // Endsteine bleiben, wie sie sind (Nähte)
        double d = Iso(ord[i], ord[i - 1]);
        if (d > best && !skip.Contains(ord[i])) { best = d; a0 = ord[i - 1]; b0 = ord[i]; } }
      if (a0 == null || best < med * 1.3) break;
      double mx = (a0.X + b0.X) / 2, my = (a0.Y + b0.Y) / 2, bx = mx, by = my, bs = -1;
      for (double dy = -22; dy <= 22; dy += 2) for (double dx = -36; dx <= 36; dx += 3) {
        // nicht zu nah an einen der beiden Nachbarn rücken
        var cand = new Stone(mx + dx, my + dy, true);
        if (Math.Min(Iso(cand, a0), Iso(cand, b0)) < best * 0.4) continue;
        double sh = PathShare(w, mx + dx, my + dy) - 0.0015 * (Math.Abs(dx) + Math.Abs(dy)); if (sh > bs) { bs = sh; bx = mx + dx; by = my + dy; } }
      // liegt dort etwas (Schild, Busch …), diese Lücke lassen
      if (bs < Thr) { skip.Add(b0); t--; Log.AppendLine("  Welt " + w.Num + ": Lücke bei " + (int)mx + "," + (int)my + " bleibt (dort steht etwas, Weg " + bs.ToString("0.00") + ")"); continue; }
      Stamp(w, src, tpl.X, tpl.Y, bx, by, SizeAt(w, by) / SizeAt(w, tpl.Y), true);   // Größe passend zur Stelle (Perspektive)
      w.Stones.Insert(w.Stones.IndexOf(b0), new Stone(bx, by, true));
      Log.AppendLine("  Welt " + w.Num + ": Stein dazu bei " + (int)bx + "," + (int)by + " (Lücke " + (int)best + ", sonst " + (int)med + ", Weg " + bs.ToString("0.00") + ")");
    }
  }
  /// jeden Stein auf Zielgröße TS (nach Zoom) bringen, nur vergrößern
  public static void ScaleStones(World w) {
    var src = (byte[])w.P.Clone(); double sum = 0; int n = 0;
    foreach (var s in w.Stones) {
      double f = Math.Max(1, Math.Min(1.4, TS / (SizeAt(w, s.Y) * w.Z)));
      sum += f; n++;
      if (f > 1.02) { s.F = f; Stamp(w, src, s.X, s.Y, s.X, s.Y, f); }
    }
    w.S = n > 0 ? sum / n : 1;
  }
  /// Gemaltes Schild überdecken: Rechteck (Original-Maßstab) von (dx,dy) daneben holen, weicher Rand
  // ---- Steine ohne Level entfernen ----------------------------------------------------------------
  /// Wiese, Bäume, Wasser (bunt, grün/blau) – graue Steine und Schatten zählen nicht dazu
  static double Lum(byte[] p, int i) { return 0.3 * p[i + 2] + 0.59 * p[i + 1] + 0.11 * p[i]; }
  static double PathLum(World w) { return 0.3 * w.Mean[0] + 0.59 * w.Mean[1] + 0.11 * w.Mean[2]; }
  /// nah an irgendeinem gemalten Stein (auch weggelassene, Rand und Schatten eingerechnet)?
  static bool NearAnyStone(World w, double x, double y) {
    foreach (var s in w.Stones.Concat(w.Dropped)) { double sw = SizeAt(w, s.Y) * s.F, a = (x - s.X) / (sw * 0.85), b = (y - s.Y - sw * 0.06) / (sw * w.StoneH / w.StoneW * 1.05); if (a * a + b * b < 1) return true; }
    return false;
  }
  static int GreyAt(byte[] p, int i) { int b = p[i], g = p[i + 1], r = p[i + 2]; return Math.Max(r, Math.Max(g, b)) - Math.Min(r, Math.Min(g, b)); }
  static bool Greenish(double r, double g, double b) {
    double sat = Math.Max(r, Math.Max(g, b)) - Math.Min(r, Math.Min(g, b));
    if (sat < 28) return false;
    return (g > r * 1.02 && g > b) || (b > r + 8 && b > g * 0.9);
  }
  /// Stein samt Schatten durch Weg ersetzen: echte Wegstruktur von einer Stelle daneben kopieren (kein Verwischen),
  /// Helligkeit an die Umgebung angleichen; Wiese, Bäume usw. bleiben stehen
  public static void Erase(World w, Stone st, HashSet<Stone> keep) {
    var near = w.Stones.Where(q => keep.Contains(q) && Math.Abs(q.X - st.X) < 200 && Math.Abs(q.Y - st.Y) < 150).ToList();
    double sw = SizeAt(w, st.Y) * st.F, sh = sw * w.StoneH / w.StoneW;
    double rx = sw * 0.5 * 1.32 * 4, ry = sh * 0.5 * 1.85 * 4, cx = st.X * 4, cy = st.Y * 4 + ry * 0.14;
    const double OUT = 2.0;   // bis hierhin werden graue Reste (Steinrand) mitgenommen
    int x0 = (int)(cx - rx * OUT) - 1, x1 = (int)(cx + rx * OUT) + 1, y0 = (int)(cy - ry * OUT) - 1, y1 = (int)(cy + ry * OUT) + 1;
    var src = w.P; var pts = new List<int[]>();
    var grey = new bool[(x1 - x0 + 1) * (y1 - y0 + 1)];
    for (int y = Math.Max(0, y0); y <= Math.Min(w.H4 - 1, y1); y++) for (int x = Math.Max(0, x0); x <= Math.Min(w.W4 - 1, x1); x++) {
      double dx = (x - cx) / rx, dy = (y - cy) / ry, r = Math.Sqrt(dx * dx + dy * dy); if (r >= OUT) continue;
      int i = (y * w.W4 + x) * 3; if (Greenish(src[i + 2], src[i + 1], src[i])) continue;
      // außerhalb der Ellipse nur graue Steinreste und den Schatten knapp darunter mitnehmen (nicht Schlamm, Erde …)
      if (r >= 1) {
        bool greyRest = GreyAt(src, i) < 36 && r < 1.6;
        double lu = Lum(src, i) / PathLum(w);
        bool shadow = !Greenish(src[i + 2], src[i + 1], src[i]) && GreyAt(src, i) >= 36 &&
          ((r < 1.3 && dy > -0.2 && lu < 0.9 && lu > 0.12) || (r < 1.6 && dy > 0.25 && lu < 0.85 && lu > 0.45));
        double[] c1 = { src[i + 2], src[i + 1], src[i] };
        bool edgePath = r < 1.3 && Dist(w, c1) < 3.6;   // Übergangsband zum Überblenden
        if (!greyRest && !shadow && !edgePath) continue;
      }

      bool onLevel = false;   // Level-Steine (samt Rand) nie anfassen
      foreach (var q in near) { double qw = SizeAt(w, q.Y) * q.F, ea = (x / 4.0 - q.X) / (qw * 0.62), eb = (y / 4.0 - q.Y - qw * 0.04) / (qw * w.StoneH / w.StoneW * 0.72); if (ea * ea + eb * eb < 1) { onLevel = true; break; } }
      if (onLevel) continue;
      pts.Add(new[] { x, y });
    }
    if (pts.Count == 0) return;
    // Füllung: Grundton glatt aus dem umgebenden Weg (Laplace), darauf echte Wegstücke dieser Welt als Flicken
    // (je 56 px, schmale Übergänge) – volle Struktur mit Kieseln und Streifen, nichts weichgezeichnet
    if (w.Bank == null) BuildBank(w);
    var copy = (byte[])src.Clone();
    int G = 4, gx0 = Math.Max(0, x0), gy0 = Math.Max(0, y0), gw = (Math.Min(w.W4 - 1, x1) - gx0) / G + 1, gh = (Math.Min(w.H4 - 1, y1) - gy0) / G + 1;
    var inMask = new bool[(x1 - x0 + 3) * (y1 - y0 + 3)];
    Func<int, int, int> mi = (x, y) => (y - y0 + 1) * (x1 - x0 + 3) + (x - x0 + 1);
    foreach (var p in pts) inMask[mi(p[0], p[1])] = true;
    var kind = new int[gw * gh]; var val = new double[gw * gh, 3];
    for (int gy = 0; gy < gh; gy++) for (int gxx = 0; gxx < gw; gxx++) {
      int m = 0, pth = 0; double[] sum = new double[3];
      for (int yy = gy0 + gy * G; yy < Math.Min(w.H4, gy0 + gy * G + G); yy++) for (int xx = gx0 + gxx * G; xx < Math.Min(w.W4, gx0 + gxx * G + G); xx++) {
        bool insideBox = xx >= x0 && xx <= x1 && yy >= y0 && yy <= y1;
        if (insideBox && inMask[mi(xx, yy)]) { m++; continue; }
        int i = (yy * w.W4 + xx) * 3; double[] c = { copy[i + 2], copy[i + 1], copy[i] };
        if (!Greenish(c[0], c[1], c[2]) && GreyAt(copy, i) >= 30 && Dist(w, c) < 3.2) { pth++; for (int k = 0; k < 3; k++) sum[k] += copy[i + k]; }
      }
      int id = gy * gw + gxx;
      if (m > 0) { kind[id] = 1; for (int k = 0; k < 3; k++) val[id, k] = w.Mean[2 - k]; }
      else if (pth > 0) { kind[id] = 0; for (int k = 0; k < 3; k++) val[id, k] = sum[k] / pth; }
      else kind[id] = 2;
    }
    for (int it = 0; it < 700; it++) {
      for (int gy = 0; gy < gh; gy++) for (int gxx = 0; gxx < gw; gxx++) {
        int id = gy * gw + gxx; if (kind[id] != 1) continue;
        double[] sum = new double[3]; int nn = 0;
        int[][] nb = { new[] { gxx - 1, gy }, new[] { gxx + 1, gy }, new[] { gxx, gy - 1 }, new[] { gxx, gy + 1 } };
        foreach (var q in nb) { if (q[0] < 0 || q[1] < 0 || q[0] >= gw || q[1] >= gh) continue; int j = q[1] * gw + q[0]; if (kind[j] == 2) continue; for (int k = 0; k < 3; k++) sum[k] += val[j, k]; nn++; }
        if (nn > 0) for (int k = 0; k < 3; k++) val[id, k] = val[id, k] + 1.6 * (sum[k] / nn - val[id, k]);
      }
    }
    // Wegstücke aus ähnlicher Bildhöhe (gleiche Perspektive) bevorzugen
    var bankNear = w.Bank.OrderBy(q2 => Math.Abs(q2[1] - cy)).Take(40).ToList();
    const int T = 44, O = 8;
    Func<int, int, int[]> pick = (cxI, cyI) => {
      uint h = (uint)(cxI * 73856093 ^ cyI * 19349663 ^ w.Num * 83492791 ^ (int)st.X * 2654435761u);
      h ^= h >> 13; h *= 0x5bd1e995; h ^= h >> 15; return bankNear[(int)(h % (uint)bankNear.Count)]; };
    foreach (var p in pts) {
      int x = p[0], y = p[1];
      double fx = (x - gx0) / (double)G - 0.5, fy = (y - gy0) / (double)G - 0.5;
      int ix = Math.Max(0, Math.Min(gw - 2, (int)Math.Floor(fx))), iy = Math.Max(0, Math.Min(gh - 2, (int)Math.Floor(fy)));
      double tx = Math.Max(0, Math.Min(1, fx - ix)), ty = Math.Max(0, Math.Min(1, fy - iy));
      double dx = (x - cx) / rx, dy = (y - cy) / ry, r = Math.Sqrt(dx * dx + dy * dy);
      int i = (y * w.W4 + x) * 3;
      double[] c2 = { copy[i + 2], copy[i + 1], copy[i] };
      bool rest = GreyAt(copy, i) < 36 || Dist(w, c2) >= 3.2;
      double a = r < 1.15 ? 1 : rest ? Sm((2.0 - r) / 0.2) : Sm((1.3 - r) / 0.15);
      // Flicken: Zelle (x/T, y/T), Nachbarzellen nur im schmalen Übergang (O px) dazumischen
      var tex = new double[3]; double tw = 0;
      int kx = (int)Math.Floor(x / (double)T), ky = (int)Math.Floor(y / (double)T);
      if (bankNear.Count > 0) for (int bx = kx - 1; bx <= kx + 1; bx++) for (int by = ky - 1; by <= ky + 1; by++) {
        double ux = x - bx * T, uy = y - by * T;   // Lage in der Zelle (0..T), Übergang reicht O darüber hinaus
        if (ux < -O || ux > T + O || uy < -O || uy > T + O) continue;
        double wx = Sm(Math.Min(ux + O, T + O - ux) / (2.0 * O)), wy = Sm(Math.Min(uy + O, T + O - uy) / (2.0 * O));
        double wt = wx * wy; if (wt <= 0) continue;
        var bp = pick(bx, by); int sx = bp[0] + O + (int)ux, sy = bp[1] + O + (int)uy;
        int j = (sy * w.W4 + sx) * 3;
        for (int k = 0; k < 3; k++) tex[k] += wt * (copy[j + k] - w.BankMean[bp[2] * 3 + k]);
        tw += wt;
      }
      for (int k = 0; k < 3; k++) {
        double baseV = 0, wsum = 0;
        for (int u = 0; u < 2; u++) for (int v2 = 0; v2 < 2; v2++) {
          int id = (iy + v2) * gw + (ix + u); if (kind[id] == 2) continue;
          double wt = (u == 0 ? 1 - tx : tx) * (v2 == 0 ? 1 - ty : ty) + 1e-6; baseV += val[id, k] * wt; wsum += wt; }
        baseV = wsum > 0 ? baseV / wsum : w.Mean[2 - k];
        double v = baseV + (tw > 0 ? tex[k] / tw : 0);
        w.P[i + k] = (byte)Math.Max(0, Math.Min(255, Math.Round(copy[i + k] * (1 - a) + v * a)));
      }
    }
    Log.AppendLine("  Welt " + w.Num + ": Stein bei " + (int)st.X + "," + (int)st.Y + " entfernt");
  }
  /// Sammlung sauberer Wegstücke (T + 2·O Kantenlänge): nur Weg-Farbe, keine Steine, keine Wiese
  static void BuildBank(World w) {
    const int S = 44 + 16; w.Bank = new List<int[]>(); var means = new List<double>();
    for (int y = 8; y + S < w.H4 - 8; y += 12) for (int x = 8; x + S < w.W4 - 8; x += 12) {
      bool ok = true; double[] m = new double[3]; int n = 0, off = 0;
      for (int yy = y; yy < y + S && ok; yy += 5) for (int xx = x; xx < x + S; xx += 5) {
        int i = (yy * w.W4 + xx) * 3; double[] c = { w.P[i + 2], w.P[i + 1], w.P[i] };
        if (Greenish(c[0], c[1], c[2]) || NearAnyStone(w, xx / 4.0, yy / 4.0)) { ok = false; break; }
        if (GreyAt(w.P, i) < 30 || Dist(w, c) > 2.8) off++;   // Kiesel und Streifen gehören dazu
        for (int k = 0; k < 3; k++) m[k] += w.P[i + k]; n++;
      }
      if (!ok || off > n * 0.1) continue;
      w.Bank.Add(new[] { x, y + S / 2 - S / 2, w.Bank.Count }); for (int k = 0; k < 3; k++) means.Add(m[k] / n);
    }
    // Lage für die Sortierung nach Höhe: Mitte des Stücks (Index 1), Ecke für das Kopieren getrennt halten
    w.BankMean = means.ToArray();
    Log.AppendLine("Welt " + w.Num + ": " + w.Bank.Count + " saubere Wegstücke");
  }
  /// größtes reines Wegstück der Welt (für die Füllung), Steine und Ränder ausgeschlossen
  static void FindSwatch(World w) {
    int bw = 40 * 4, bh = 26 * 4; double best = -1; int bx = 0, by = 0;   // typischer Weg mit Kieseln und Streifen (glatter Sand sah wie ein verwischter Fleck aus), keine Wiese
    for (int y = 40; y + bh < w.H4 - 40; y += 24) for (int x = 40; x + bw < w.W4 - 40; x += 24) {
      int ok = 0, n = 0; bool bad = false;
      for (int yy = y; yy < y + bh && !bad; yy += 6) for (int xx = x; xx < x + bw; xx += 6) {
        n++; int i = (yy * w.W4 + xx) * 3; double[] c = { w.P[i + 2], w.P[i + 1], w.P[i] };
        if (Dist(w, c) < 2.8) ok++; if (Greenish(c[0], c[1], c[2])) { bad = true; break; }
        if (NearAnyStone(w, xx / 4.0, yy / 4.0)) { bad = true; break; }
      }
      if (bad) continue;
      double sc = ok / (double)n; if (sc > best) { best = sc; bx = x; by = y; }
    }
    w.Swatch = new[] { bx, by, bw, bh }; w.SwatchMean = new double[3]; int m = 0;
    for (int yy = by; yy < by + bh; yy += 2) for (int xx = bx; xx < bx + bw; xx += 2) { int i = (yy * w.W4 + xx) * 3; for (int c = 0; c < 3; c++) w.SwatchMean[c] += w.P[i + c]; m++; }
    for (int c = 0; c < 3; c++) w.SwatchMean[c] /= m;
    // geglättete Version (Kasten, Radius 6 px) für die Körnung
    w.SwatchBlur = new double[bw * bh * 3]; const int RB = 12;
    for (int yy = 0; yy < bh; yy++) for (int xx = 0; xx < bw; xx++) {
      double[] sm = new double[3]; int cnt = 0;
      for (int v = Math.Max(0, yy - RB); v <= Math.Min(bh - 1, yy + RB); v += 2) for (int u = Math.Max(0, xx - RB); u <= Math.Min(bw - 1, xx + RB); u += 2) {
        int i = ((by + v) * w.W4 + bx + u) * 3; for (int c = 0; c < 3; c++) sm[c] += w.P[i + c]; cnt++; }
      for (int c = 0; c < 3; c++) w.SwatchBlur[(yy * bw + xx) * 3 + c] = sm[c] / cnt;
    }
    Log.AppendLine("Welt " + w.Num + ": Wegmuster bei " + bx / 4 + "," + by / 4 + " (rein " + best.ToString("0.00") + ")");
  }

  /// Level in genau gleichen Weg-Abständen über die ganze Karte: alle gemalten Steine entfernen, dann je Welt einen
  /// Musterstein (gleiche Größe überall) an die neuen Stellen setzen, jeweils auf die Wegmitte geschoben
  static void PlaceEvenLevels(World[] ws) {
    int n = ws.Length; var off = new int[n];
    for (int k = 1; k < n; k++) off[k] = off[k - 1] + ws[k - 1].Rows - OV;
    // Weg als Linie durch die Steinmitten (Ausgabe-Einheiten), Welt 1 unten zuerst
    var px = new List<double>(); var py = new List<double>();
    for (int k = n - 1; k >= 0; k--) foreach (var st in ws[k].Stones) { px.Add((st.X - ws[k].X0) * ws[k].Z); py.Add((st.Y - ws[k].Top) * ws[k].Z + off[k]); }
    var cum = new double[px.Count]; for (int i = 1; i < px.Count; i++) cum[i] = cum[i - 1] + Math.Sqrt(Math.Pow(px[i] - px[i - 1], 2) + Math.Pow(py[i] - py[i - 1], 2));
    double L = cum[px.Count - 1], step = L / (LevelCount - 1);
    // Musterstein je Welt (aus dem Bild vor dem Entfernen): der mit dem meisten Weg ringsum
    var tpl = new Stone[n]; var orig = new byte[n][];
    for (int k = 0; k < n; k++) {
      var w = ws[k]; orig[k] = (byte[])w.P.Clone(); double best = -1;
      foreach (var st in w.Stones) { int m = 0, q = 0;
        for (double a = 0; a < Math.PI * 2; a += Math.PI / 12) { m++; if (IsPathColor(w, st.X + Math.Cos(a) * SizeAt(w, st.Y) * st.F * 0.75, st.Y + Math.Sin(a) * SizeAt(w, st.Y) * st.F * w.StoneH / w.StoneW * 0.95)) q++; }
        double sh = q / (double)m; if (sh > best) { best = sh; tpl[k] = st; } }
    }
    // alle gemalten Steine entfernen
    var none = new HashSet<Stone>();
    for (int k = 0; k < n; k++) foreach (var st in ws[k].Stones.ToList()) Erase(ws[k], st, none);
    var placed = new List<Stone>[n]; for (int k = 0; k < n; k++) placed[k] = new List<Stone>();
    for (int li = 0; li < LevelCount; li++) {
      double sL = li * step; int i = 1; while (i < px.Count - 1 && cum[i] < sL) i++;
      double t = cum[i] > cum[i - 1] ? (sL - cum[i - 1]) / (cum[i] - cum[i - 1]) : 0; t = Math.Max(0, Math.Min(1, t));
      double xo = px[i - 1] + (px[i] - px[i - 1]) * t, yo = py[i - 1] + (py[i] - py[i - 1]) * t;
      int kk = 0; double bestD = 1e9;
      for (int k = 0; k < n; k++) { double lo = off[k] + (k > 0 ? OV : 0), hi = off[k] + ws[k].Rows - (k < n - 1 ? OV : 0);
        double d = yo < lo ? lo - yo : yo > hi ? yo - hi : 0; if (d < bestD) { bestD = d; kk = k; } }
      var w = ws[kk]; double X = xo / w.Z + w.X0, Y = (yo - off[kk]) / w.Z + w.Top;
      Y = Math.Max(w.Top + OV * 1.2 / w.Z, Math.Min(w.Bot - OV * 1.2 / w.Z, Y));
      // auf die Wegmitte schieben (waagrecht), Weg nach dem Entfernen der alten Steine
      double bx = X, bs = -1;
      for (double dx = -24; dx <= 24; dx += 2) { double sh = PathShare(w, X + dx, Y) - 0.004 * Math.Abs(dx); if (sh > bs) { bs = sh; bx = X + dx; } }
      placed[kk].Add(new Stone(bx, Y, false));
    }
    for (int k = 0; k < n; k++) {
      var w = ws[k]; var tp = tpl[k]; double tw = SizeAt(w, tp.Y) * tp.F, target = TS * LevelScale / w.Z;
      foreach (var st in placed[k]) { StampW(w, orig[k], tp.X, tp.Y, st.X, st.Y, tw, target / tw, true); st.F = target / SizeAt(w, st.Y); }
      // in Wegreihenfolge (unten zuerst)
      w.Stones = placed[k].OrderByDescending(q => q.Y).ToList();
      Log.AppendLine("Welt " + w.Num + ": " + placed[k].Count + " Level, Musterstein " + (int)tp.X + "," + (int)tp.Y);
    }
    Log.AppendLine("Level gleichmäßig: Abstand " + step.ToString("0") + " Einheiten, Weg " + L.ToString("0"));
  }
  static void StampW(World w, byte[] src, double fx, double fy, double tx, double ty, double bw, double s, bool occlude) {
    double rx = bw * 0.5 * s * 4 * 1.12, ry = bw * w.StoneH / w.StoneW * 0.5 * s * 4 * 1.28;
    int x0 = (int)(tx * 4 - rx) - 2, x1 = (int)(tx * 4 + rx) + 2, y0 = (int)(ty * 4 - ry) - 2, y1 = (int)(ty * 4 + ry) + 2;
    var cur = (byte[])w.P.Clone();
    for (int y = Math.Max(0, y0); y <= Math.Min(w.H4 - 1, y1); y++)
      for (int x = Math.Max(0, x0); x <= Math.Min(w.W4 - 1, x1); x++) {
        double dx = (x - tx * 4) / rx, dy = (y - ty * 4) / ry, r = Math.Sqrt(dx * dx + dy * dy);
        if (r >= 1) continue;
        double a = r < 0.8 ? 1 : Sm((1 - r) / 0.2);
        double sx = fx * 4 + (x - tx * 4) / s, sy = fy * 4 + (y - ty * 4) / s;
        int i = (y * w.W4 + x) * 3;
        if (occlude) {
          double front = Sm((y - (ty * 4 - ry * 0.15)) / (ry * 0.3));
          double[] o = { cur[i + 2], cur[i + 1], cur[i] };
          double notPath = Greenish(o[0], o[1], o[2]) ? 1 : 0;
          a *= 1 - front * notPath;
        }
        for (int c = 0; c < 3; c++) w.P[i + c] = (byte)Math.Round(cur[i + c] * (1 - a) + Sample(src, w.W4, w.H4, sx, sy, c) * a);
      }
  }

  public static void Patch(World w, int x0, int y0, int ww, int hh, int dx, int dy) {
    var copy = (byte[])w.P.Clone();
    for (int y = y0 * 4; y < (y0 + hh) * 4; y++) for (int x = x0 * 4; x < (x0 + ww) * 4; x++) {
      double a = Sm(Math.Min(Math.Min(x - x0 * 4, (x0 + ww) * 4 - x), Math.Min(y - y0 * 4, (y0 + hh) * 4 - y)) / 48.0);
      int di = (y * w.W4 + x) * 3, si = ((y + dy * 4) * w.W4 + (x + dx * 4)) * 3;
      for (int c = 0; c < 3; c++) w.P[di + c] = (byte)Math.Round(copy[di + c] * (1 - a) + copy[si + c] * a);
    }
  }

  // Steinbreite am Ort messen (Steine sind grau = wenig Sättigung); 0 = nicht messbar
  static int Sat(World w, int x, int y) { int i = (y * w.W4 + x) * 3; int b = w.P[i], g = w.P[i + 1], r = w.P[i + 2]; return Math.Max(r, Math.Max(g, b)) - Math.Min(r, Math.Min(g, b)); }
  static double StoneWidth(World w, Stone s) {
    var ws = new List<double>();
    for (int dy = -8; dy <= 8; dy += 4) {
      int cx = (int)(s.X * 4), cy = (int)(s.Y * 4) + dy, l = cx, r = cx, run = 0;
      if (cy < 4 || cy >= w.H4 - 4) continue;
      for (int x = cx; x > 4; x--) { if (Sat(w, x, cy) > 42) { if (++run >= 4) { l = x + 4; break; } } else run = 0; }
      run = 0; for (int x = cx; x < w.W4 - 4; x++) { if (Sat(w, x, cy) > 42) { if (++run >= 4) { r = x - 4; break; } } else run = 0; }
      ws.Add((r - l) / 4.0);
    }
    if (ws.Count == 0) return 0; double m = ws.Max(); return m > 30 && m < 160 ? m : 0;
  }
  /// Breite über Bildhöhe: w(y) = A + B*y (Perspektive), robust
  public static void FitSize(World w) {
    var pts = w.Stones.Select(s => new double[] { s.Y, StoneWidth(w, s) }).Where(p => p[1] > 0).ToList();
    double a = w.StoneW, b = 0;
    for (int it = 0; it < 3; it++) {
      int n = pts.Count; double my = pts.Average(p => p[0]), mw = pts.Average(p => p[1]);
      double sxy = pts.Sum(p => (p[0] - my) * (p[1] - mw)), sxx = pts.Sum(p => (p[0] - my) * (p[0] - my));
      b = sxx > 0 ? sxy / sxx : 0; a = mw - b * my;
      var res = pts.Select(p => Math.Abs(p[1] - (a + b * p[0]))).OrderBy(v => v).ToList(); double lim = Math.Max(4, res[res.Count * 3 / 4] * 1.5);
      double aa = a, bb = b; pts = pts.Where(p => Math.Abs(p[1] - (aa + bb * p[0])) <= lim).ToList();
    }
    w.SA = a; w.SB = b;
    Log.AppendLine("Welt " + w.Num + ": Steinbreite oben " + (a + b * 100).ToString("0") + ", unten " + (a + b * 1250).ToString("0") + " (" + pts.Count + " gemessen)");
  }
  public static double SizeAt(World w, double y) { return w.SA + w.SB * y; }

  static double MedianNN(World w) {
    var v = new List<double>();
    foreach (var a in w.Stones) { double b = 1e9; foreach (var c in w.Stones) if (a != c) b = Math.Min(b, Math.Sqrt(Math.Pow(a.X - c.X, 2) + Math.Pow(a.Y - c.Y, 2))); v.Add(b); }
    v.Sort(); return v[v.Count / 2];
  }

  // ---- Zeichnen ------------------------------------------------------------------------------------
  static double MapX(World p, double x, double r) {
    double b0 = p.X0, b1 = p.X0 + W / p.Z, baseX = p.X0 + x / p.Z;
    double[] seam = null; double s = 0;
    if (p.Up != null && r < OV + D) { seam = p.Up; s = r < OV ? 1 : Sm(1 - (r - OV) / D); }
    if (p.Down != null && r > p.Rows - OV - D) { double t = r > p.Rows - OV ? 1 : Sm(1 - (p.Rows - OV - r) / D); if (t > s) { seam = p.Down; s = t; } }
    if (seam == null || s <= 0) return baseX;
    double pw = seam[3], l = seam[2] - pw / 2, rr = seam[2] + pw / 2, m;
    if (x <= l) m = b0 + x * (seam[0] - b0) / l;
    else if (x <= rr) m = seam[0] + (x - l) * (seam[1] - seam[0]) / pw;
    else m = seam[1] + (x - rr) * (b1 - seam[1]) / (W - rr);
    return baseX + (m - baseX) * s;
  }
  static double Inverse(World p, double xs, double r) { double lo = -200, hi = W + 200; for (int i = 0; i < 40; i++) { double m = (lo + hi) / 2; if (MapX(p, m, r) < xs) lo = m; else hi = m; } return lo; }
  static void Render(World p) {
    int oh = (int)Math.Round(p.Rows * Q); var o = new byte[OW * 3 * oh];
    for (int y = 0; y < oh; y++) {
      double r = y / Q;
      for (int x = 0; x < OW; x++) {
        double s0 = 0, s1 = 0, s2 = 0;
        for (int a = 0; a < 2; a++) for (int b = 0; b < 2; b++) {
          double rr = r + (0.25 + 0.5 * a) / Q, ox = (x + 0.25 + 0.5 * b) / Q;
          double px = MapX(p, ox, rr) * 4 - 0.5, py = (p.Top + rr / p.Z) * 4 - 0.5;
          s0 += Sample(p.P, p.W4, p.H4, px, py, 0); s1 += Sample(p.P, p.W4, p.H4, px, py, 1); s2 += Sample(p.P, p.W4, p.H4, px, py, 2);
        }
        int di = (y * OW + x) * 3; o[di] = (byte)Math.Round(s0 / 4); o[di + 1] = (byte)Math.Round(s1 / 4); o[di + 2] = (byte)Math.Round(s2 / 4);
      }
    }
    p.Out = o;
  }

  public static string Run(World[] ws, string outFile) {
    System.Threading.Thread.CurrentThread.CurrentCulture = System.Globalization.CultureInfo.InvariantCulture;
    int n = ws.Length;                 // von oben (Welt 6) nach unten (Welt 1)
    foreach (var w in ws) { FitSize(w); Learn(w); }
    if (Environment.GetEnvironmentVariable("KARTE_NUR_MESSEN") == "1") return "";
    // 1) Steine ergänzen, Zoom und Steingröße
    foreach (var w in ws) {
      // erst die gewählten Steine an den Nähten weglassen, dann Lücken füllen
      var ord = w.Stones.OrderByDescending(s => s.Y).ToList();
      for (int i = 0; i < w.DropTop; i++) { w.Dropped.Add(ord[ord.Count - 1]); w.Stones.Remove(ord[ord.Count - 1]); ord.RemoveAt(ord.Count - 1); }
      for (int i = 0; i < w.DropBot; i++) { w.Dropped.Add(ord[0]); w.Stones.Remove(ord[0]); ord.RemoveAt(0); }
      AddStones(w);
      double nn = MedianNN(w), zs = TS / SizeAt(w, w.Stones.Select(q => q.Y).OrderBy(q => q).ElementAt(w.Stones.Count / 2)), zp = TP / nn;
      w.Z = w.Num == 6 ? 1 : Math.Pow(zp, 0.6) * Math.Pow(zs, 0.4);
      ScaleStones(w);
      Log.AppendLine("Welt " + w.Num + ": Abstand " + nn.ToString("0") + " Stein " + w.StoneW.ToString("0") + " -> Zoom " + w.Z.ToString("0.00") + ", Steine x" + w.S.ToString("0.00") + " => Abstand " + (nn * w.Z).ToString("0") + ", Stein " + (TS).ToString("0"));
    }
    // 2) Steine behalten (von unten), Ausschnitt
    foreach (var w in ws) {
      var ord = w.Stones.OrderByDescending(s => s.Y).ToList();
      double gap0 = 0; for (int i = 1; i < ord.Count; i++) gap0 += ord[i - 1].Y - ord[i].Y; gap0 /= Math.Max(1, ord.Count - 1);
      double need = gap0 * 0.5 + OV / 2.0 / w.Z + 2;
      while (w.Num != 1 && ord.Count > 19 && ord[0].Y > H - need) { w.Dropped.Add(ord[0]); w.Stones.Remove(ord[0]); ord.RemoveAt(0); Log.AppendLine("  Welt " + w.Num + ": unterster Stein zu nah am Rand"); }
      while (w.Num != 6 && ord.Count > 19 && ord[ord.Count - 1].Y < need) { w.Dropped.Add(ord[ord.Count - 1]); w.Stones.Remove(ord[ord.Count - 1]); ord.RemoveAt(ord.Count - 1); Log.AppendLine("  Welt " + w.Num + ": oberster Stein zu nah am Rand"); }
      if (w.Keep > 0 && ord.Count > w.Keep) { var drop = ord.Skip(w.Keep).ToList(); foreach (var d in drop) { w.Dropped.Add(d); w.Stones.Remove(d); } ord = ord.Take(w.Keep).ToList(); }
      double dy = 0; for (int i = 1; i < ord.Count; i++) dy += ord[i - 1].Y - ord[i].Y; dy /= Math.Max(1, ord.Count - 1);
      double half = OV / 2.0 / w.Z;
      w.Top = w.Num == 6 ? 0 : Math.Max(half + 2, ord[ord.Count - 1].Y - dy * 0.55) - half;
      w.Bot = w.Num == 1 ? H : Math.Min(H - half - 2, ord[0].Y + dy * 0.55) + half;
      double minX = ord.Min(s => s.X), maxX = ord.Max(s => s.X);
      w.X0 = w.Num == 6 ? 0 : Math.Max(0, Math.Min(W - W / w.Z, (minX + maxX) / 2 - W / 2.0 / w.Z));
      w.Rows = (int)Math.Round((w.Bot - w.Top) * w.Z);
      Log.AppendLine("Welt " + w.Num + ": " + ord.Count + " Steine, Zeilen " + (int)w.Top + "-" + (int)w.Bot + ", x ab " + (int)w.X0);
    }
    // 2b) Level auf jedem dritten Stein (über die ganze Karte, Welt 1 unten zuerst); die übrigen Steine verschwinden,
    //     die Level-Steine werden etwas größer
    if (LevelsOnly && EvenSpacing) PlaceEvenLevels(ws);
    else if (LevelsOnly) {
      var all = new List<KeyValuePair<World, Stone>>();
      for (int k = n - 1; k >= 0; k--) foreach (var s in ws[k].Stones) all.Add(new KeyValuePair<World, Stone>(ws[k], s));
      var levelSet = new HashSet<Stone>(); for (int i = 0; i < all.Count && levelSet.Count < LevelCount; i += 3) levelSet.Add(all[i].Value);
      foreach (var kv in all) if (!levelSet.Contains(kv.Value)) Erase(kv.Key, kv.Value, levelSet);
      foreach (var w in ws) {
        foreach (var s in w.Stones.Where(q => !levelSet.Contains(q)).ToList()) w.Stones.Remove(s);
        var src = (byte[])w.P.Clone();
        // jeden Level-Stein einzeln auf die Zielgröße (gemessen, nicht geschätzt)
        foreach (var s in w.Stones) {
          double cur = StoneWidth(w, s); if (cur <= 0) cur = SizeAt(w, s.Y) * s.F;
          double f = Math.Max(1.0, Math.Min(2.0, TS * LevelScale / w.Z / cur));
          Stamp(w, src, s.X, s.Y, s.X, s.Y, f * s.F, true); s.F *= f;   // f * F: laut Kontrollmessung im fertigen Bild überall gleich groß
        }
      }
      Log.AppendLine("Level-Steine: " + levelSet.Count + " von " + all.Count + ", Größe x" + LevelScale);
    }
    // 3) Nähte: Weg an beiden Seiten messen, auf gleiche Lage und Breite bringen
    for (int k = 0; k < n - 1; k++) {
      World u = ws[k], l = ws[k + 1];
      double yu = u.Bot - OV / 2.0 / u.Z, yl = l.Top + OV / 2.0 / l.Z;
      var su = u.Stones.OrderByDescending(s => s.Y).First(); var sl = l.Stones.OrderBy(s => s.Y).First();
      var eu = EdgesMed(u, yu, su.X); var el = EdgesMed(l, yl, sl.X);
      double cu = ((eu[0] + eu[1]) / 2 - u.X0) * u.Z, cl = ((el[0] + el[1]) / 2 - l.X0) * l.Z;
      double wu = (eu[1] - eu[0]) * u.Z, wl = (el[1] - el[0]) * l.Z;
      double c = (cu + cl) / 2, pw = Math.Max(70, (wu + wl) / 2);
      // keine starke Dehnung: Breite höchstens 20 % anders als auf jeder Seite
      pw = Math.Min(pw, Math.Min(wu, wl) * 1.2); pw = Math.Max(pw, Math.Max(wu, wl) / 1.2);
      if (pw > Math.Min(wu, wl) * 1.2) { /* zu verschieden: Mitte nehmen */ pw = Math.Sqrt(wu * wl); }
      if (Math.Abs(cu - cl) > 90) { Log.AppendLine("Naht Welt " + u.Num + "/" + l.Num + ": Wege liegen zu weit auseinander, ohne Angleichung"); continue; }
      u.Down = new double[] { eu[0], eu[1], c, pw }; l.Up = new double[] { el[0], el[1], c, pw };
      Log.AppendLine("Naht Welt " + u.Num + "/" + l.Num + ": oben " + (int)cu + " breit " + (int)wu + ", unten " + (int)cl + " breit " + (int)wl + " -> " + (int)c + " breit " + (int)pw);
    }
    // 4) Teile zeichnen, zusammensetzen
    int total = 0;
    for (int k = 0; k < n; k++) { ws[k].Off = k == 0 ? 0 : ws[k - 1].Off + ws[k - 1].Rows - OV; Render(ws[k]); total = ws[k].Off + ws[k].Rows; }
    int oTotal = (int)Math.Round(total * Q), ov = (int)Math.Round(OV * Q);
    var res = new byte[OW * 3 * oTotal]; var cuts = new int[n][];
    // Steine in Ausgabe-Einheiten (für Schnitt und Liste)
    var outStones = new List<double[]>[n]; var outDropped = new List<double[]>[n];
    for (int k = 0; k < n; k++) {
      var w = ws[k]; outStones[k] = new List<double[]>(); outDropped[k] = new List<double[]>();
      foreach (var s in w.Dropped) { double r = (s.Y - w.Top) * w.Z; if (r < -TS || r > w.Rows + TS) continue; outDropped[k].Add(new double[] { Inverse(w, s.X, r), r, SizeAt(w, s.Y) * s.F * w.Z }); }
      foreach (var s in w.Stones) { double r = (s.Y - w.Top) * w.Z; if (r < 0 || r > w.Rows) continue; outStones[k].Add(new double[] { Inverse(w, s.X, r), r, s.Added ? 1 : 0 }); }
    }
    for (int k = 0; k < n; k++) {
      var w = ws[k]; int oy = (int)Math.Round(w.Off * Q), h = w.Out.Length / (OW * 3); var cut = new int[OW];
      if (k > 0) {
        var cost = new double[OW, ov]; var from = new int[OW, ov];
        double sw = TS * 0.62, sh = TS * 0.36;
        for (int x = 0; x < OW; x++) for (int t = 0; t < ov; t++) {
          int iu = ((oy + t) * OW + x) * 3, il = (t * OW + x) * 3;
          double d = Math.Abs(res[iu] - w.Out[il]) + Math.Abs(res[iu + 1] - w.Out[il + 1]) + Math.Abs(res[iu + 2] - w.Out[il + 2]);
          double ux = x / Q, ur = w.Off + t / Q - ws[k - 1].Off, lr = t / Q;
          foreach (var s in outStones[k - 1]) { double a = (ux - s[0]) / sw, b = (ur - s[1]) / sh; if (a * a + b * b < 1) d += 20000; }
          foreach (var s in outStones[k]) { double a = (ux - s[0]) / sw, b = (lr - s[1]) / sh; if (a * a + b * b < 1) d += 20000; }
          // weggelassene Steine dürfen nicht zu sehen sein: oben über ihnen schneiden, unten unter ihnen
          foreach (var s in outDropped[k - 1]) { double hw = s[2] * 0.62, a = (ux - s[0]) / hw; if (a * a < 1 && ur > s[1] - s[2] * 0.36 * Math.Sqrt(1 - a * a) - 3) d += 20000; }
          foreach (var s in outDropped[k]) { double hw = s[2] * 0.62, a = (ux - s[0]) / hw; if (a * a < 1 && lr < s[1] + s[2] * 0.36 * Math.Sqrt(1 - a * a) + 3) d += 20000; }
          if (x == 0) { cost[x, t] = d; continue; }
          double best = double.MaxValue; int bt = t;
          for (int j = -3; j <= 3; j++) { int uu = t + j; if (uu < 0 || uu >= ov) continue; double v = cost[x - 1, uu] + Math.Abs(j) * 4; if (v < best) { best = v; bt = uu; } }
          cost[x, t] = d + best; from[x, t] = bt;
        }
        int e = 0; for (int t = 1; t < ov; t++) if (cost[OW - 1, t] < cost[OW - 1, e]) e = t;
        for (int x = OW - 1; x >= 0; x--) { cut[x] = e; e = from[x, e]; }
      }
      cuts[k] = cut;
      for (int y = 0; y < h && oy + y < oTotal; y++) for (int x = 0; x < OW; x++) {
        double a = (k == 0 || y >= ov) ? 1 : Math.Max(0, Math.Min(1, (y - cut[x] + 1.0) / 2.0));
        if (a <= 0) continue;
        int di = ((oy + y) * OW + x) * 3, si = (y * OW + x) * 3;
        for (int c = 0; c < 3; c++) res[di + c] = (byte)Math.Round(res[di + c] * (1 - a) + w.Out[si + c] * a);
      }
    }
    var sb = new StringBuilder();
    Func<int, int, int> sat = (x, y) => { int i = (y * OW + x) * 3; int b = res[i], g = res[i + 1], r = res[i + 2]; return Math.Max(r, Math.Max(g, b)) - Math.Min(r, Math.Min(g, b)); };
    for (int k = 0; k < n; k++) {
      var w = ws[k];
      // Kontrolle: Steinbreite und Abstand im fertigen Bild (Ausgabe-Einheiten, Ziel TS / TP)
      var widths = new List<double>(); var pos = new List<double[]>();
      foreach (var s in outStones[k]) {
        int cx = (int)(s[0] * Q), cy0 = (int)((s[1] + w.Off) * Q); double best = 0;
        for (int dy = -9; dy <= 9; dy += 3) { int cy = cy0 + dy, l = cx, r = cx, run = 0; if (cy < 2 || cy >= oTotal - 2 || cx < 4 || cx >= OW - 4) continue;
          for (int x = cx; x > 3; x--) { if (sat(x, cy) > 42) { if (++run >= 3) { l = x + 3; break; } } else run = 0; }
          run = 0; for (int x = cx; x < OW - 3; x++) { if (sat(x, cy) > 42) { if (++run >= 3) { r = x - 3; break; } } else run = 0; }
          best = Math.Max(best, (r - l) / Q); }
        if (best > 40 && best < 200) widths.Add(best); pos.Add(new double[] { s[0], s[1] });
      }
      var gaps = new List<double>();
      foreach (var p in pos) { double b = 1e9; foreach (var q in pos) if (p != q) b = Math.Min(b, Math.Sqrt(Math.Pow(p[0] - q[0], 2) + Math.Pow(p[1] - q[1], 2))); gaps.Add(b); }
      widths.Sort(); gaps.Sort();
      if (widths.Count > 0 && gaps.Count > 0) Log.AppendLine("Kontrolle Welt " + w.Num + ": Stein " + widths[widths.Count / 2].ToString("0") + " (" + widths[0].ToString("0") + "-" + widths[widths.Count - 1].ToString("0") + "), Abstand " + gaps[gaps.Count / 2].ToString("0") + " (" + gaps[0].ToString("0") + "-" + gaps[gaps.Count - 1].ToString("0") + ")");
      foreach (var s in outStones[k]) {
        int x = (int)Math.Max(0, Math.Min(OW - 1, s[0] * Q)); bool vis = true;
        if (k > 0 && s[1] < OV && s[1] * Q < cuts[k][x] + 14) vis = false;
        if (k < n - 1 && s[1] > w.Rows - OV && (s[1] - (w.Rows - OV)) * Q > cuts[k + 1][x] - 14) vis = false;
        if (vis) sb.AppendLine((s[2] > 0 ? "stone+ " : "stone ") + w.Num + " " + s[0].ToString("0.0") + " " + (s[1] + w.Off).ToString("0.0"));
      }
      sb.AppendLine("world " + w.Num + " " + (w.Off + (k == 0 ? 0 : OV / 2)));
      if (w.Num == 6) sb.AppendLine("boss " + ((384 - w.X0) * w.Z).ToString("0.0") + " " + ((418 - w.Top) * w.Z + w.Off).ToString("0.0"));
    }
    sb.AppendLine("total " + total + " " + oTotal);
    var bmp = new Bitmap(OW, oTotal, PixelFormat.Format24bppRgb);
    var od = bmp.LockBits(new Rectangle(0, 0, OW, oTotal), ImageLockMode.WriteOnly, PixelFormat.Format24bppRgb);
    for (int y = 0; y < oTotal; y++) Marshal.Copy(res, y * OW * 3, IntPtr.Add(od.Scan0, y * od.Stride), OW * 3);
    bmp.UnlockBits(od); bmp.Save(outFile); bmp.Dispose();
    return sb.ToString();
  }
}
"@

# Welten von oben nach unten; Steingröße (Breite, Höhe) im Original, gemessen
$defs = @(
# drop/droptop: so viele Steine unten/oben weglassen – gewählt, damit der Weg an jeder Naht in dieselbe Richtung läuft
# add: höchstens so viele Steine in zu große Lücken setzen (nur wo eine Lücke 1,6-mal größer ist als üblich)
  @{ id = "52"; num = 6; sw = 79; sh = 45; add = 3; drop = 4 },
  @{ id = "53"; num = 5; sw = 66; sh = 37; add = 3; droptop = 3 },
  @{ id = "58"; num = 4; sw = 56; sh = 29; add = 3; droptop = 2; drop = 1 },
  @{ id = "59"; num = 3; sw = 50; sh = 27; add = 3; droptop = 5 },
  @{ id = "60"; num = 2; sw = 61; sh = 35; add = 3 },
  @{ id = "61"; num = 1; sw = 71; sh = 35; add = 0; droptop = 4 }
)
$ws = foreach ($d in $defs) {
  $w = [World]::new(); $w.Id = $d.id; $w.Num = $d.num; $w.StoneW = $d.sw; $w.StoneH = $d.sh; $w.Add = $d.add; $w.Keep = [int]$d.keep; $w.DropBot = [int]$d.drop; $w.DropTop = [int]$d.droptop
  [Karte]::Load($w, "$Hi/$($d.id).png")
  Get-Content "$Src/$($d.id).man" | Where-Object { $_.Trim() -ne "" } | ForEach-Object { $q = $_.Split(","); $w.Stones.Add([Stone]::new([double]$q[0], [double]$q[1], $false)) }
  if ($d.id -eq "53") {
    [Karte]::Patch($w, 14, 258, 170, 190, 0, -190)     # Schild „Welt 5“
  }
  $w
}
New-Item -ItemType Directory -Force $OutDir | Out-Null
$info = [Karte]::Run([World[]]$ws, "$OutDir/strip-all.png")
[Karte]::Log.ToString()
$s = [System.Drawing.Image]::FromFile("$OutDir/strip-all.png")
$h = $s.Height; $count = [int][Math]::Ceiling($h / 1400); $part = [int][Math]::Floor($h / $count)
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$ep = [System.Drawing.Imaging.EncoderParameters]::new(1); $ep.Param[0] = [System.Drawing.Imaging.EncoderParameter]::new([System.Drawing.Imaging.Encoder]::Quality, [long]90)
Get-ChildItem "$OutDir/karte-*.jpg" -ErrorAction SilentlyContinue | Remove-Item
$parts = @()
for ($i = 0; $i -lt $count; $i++) {
  $ph = if ($i -eq $count - 1) { $h - ($count - 1) * $part } else { $part }; $parts += $ph
  $t = [System.Drawing.Bitmap]::new(1008, $ph); $g = [System.Drawing.Graphics]::FromImage($t)
  $g.DrawImage($s, [System.Drawing.Rectangle]::new(0, 0, 1008, $ph), [System.Drawing.Rectangle]::new(0, $i * $part, 1008, $ph), [System.Drawing.GraphicsUnit]::Pixel)
  $t.Save("$OutDir/karte-$($i + 1).jpg", $enc, $ep); $g.Dispose(); $t.Dispose()
}
($info + "parts " + ($parts -join " ")) | Set-Content -Encoding ascii "$OutDir/info.txt"
# Übersicht in drei Spalten
$cw = 336; $ch = [int][Math]::Ceiling($h / 3); $o = [System.Drawing.Bitmap]::new($cw * 3 + 20, [int]($ch / 3)); $g = [System.Drawing.Graphics]::FromImage($o)
for ($i = 0; $i -lt 3; $i++) { $g.DrawImage($s, [System.Drawing.Rectangle]::new($i * ($cw + 10), 0, $cw, [int]($ch / 3)), [System.Drawing.Rectangle]::new(0, $i * $ch, 1008, $ch), [System.Drawing.GraphicsUnit]::Pixel) }
$o.Save("$OutDir/ueber.png")
"Höhe $h, $count Teile"
