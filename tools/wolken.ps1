# Datei: tools/wolken.ps1 — Wolkendecke über noch gesperrten Welten im Pfad (Nutzer, 13.12.)
#
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/wolken.ps1 <ausgabe.png>
# Ein Band aus Comic-Wolken (1000 × 330) in drei Reihen: dezent, ohne Kontur, weiche
# Unterkante; hinten zart blau, vorn weiß – im Stil der gemalten Karte. Darüber setzt die App eine Fläche in WOLKE_OBEN fort.
param([string]$Out)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class Wolken {
  public static Bitmap Run(int w, int h) {
    var rnd = new Random(11);
    // Puffs: vier Reihen, vorn (Reihe 0, unten) groß und weiß, hinten kleiner und blauer
    const int ROWS = 3;
    var rows = new System.Collections.Generic.List<double[]>[ROWS];
    for (int row = 0; row < ROWS; row++) {
      rows[row] = new System.Collections.Generic.List<double[]>();
      double baseY = h - 95 - row * 62, x = -60 + rnd.Next(40) + row * 29;
      while (x < w + 120) {
        double r = 55 + rnd.NextDouble() * 40 - row * 6;
        rows[row].Add(new double[] { x, baseY - rnd.NextDouble() * 45, r });
        x += r * (1.2 + rnd.NextDouble() * 0.5);
      }
    }
    double[][] tint = { new double[] { 255, 255, 255 }, new double[] { 246, 249, 253 }, new double[] { 236, 243, 251 } };
    double topFill = h - 95 - (ROWS - 1) * 62 - 25;
    var o = new int[w * h];
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
      double cr = 0, cg = 0, cb = 0, ca = 0;
      for (int row = ROWS - 1; row >= 0; row--) {
        double best = 1e9; double[] near = null;
        foreach (var c in rows[row]) {
          double d = Math.Sqrt((x - c[0]) * (x - c[0]) + (y - c[1]) * (y - c[1])) - c[2];
          if (d < best) { best = d; near = c; }
        }
        bool flat = false;
        if (row == ROWS - 1 && y - topFill < best) { best = y - topFill; flat = true; }
        if (best > 4) continue;
        double ny = Math.Max(-1, Math.Min(1, (y - near[1]) / near[2]));
        double rim = Math.Max(0, 1 - (-best) / 26.0);
        double sh = flat ? 0 : Math.Max(0, ny + 0.1) / 1.1 * rim * rim;
        double r = tint[row][0] - 16 * sh, g = tint[row][1] - 10 * sh, b = tint[row][2] - 2 * sh;
        double edge = 0;
        r = r * (1 - edge) + 118 * edge; g = g * (1 - edge) + 165 * edge; b = b * (1 - edge) + 212 * edge;
        double soft = row == 0 ? 7.0 : 3.0; double a = Math.Max(0, Math.Min(1, 0.5 - best / soft));
        cr = cr * (1 - a) + r * a; cg = cg * (1 - a) + g * a; cb = cb * (1 - a) + b * a; ca = ca * (1 - a) + a;
      }
      if (ca <= 0) continue;
      o[y * w + x] = ((int)(ca * 255) << 24) | ((int)(cr / ca) << 16) | ((int)(cg / ca) << 8) | (int)(cb / ca);
    }
    var bm = new Bitmap(w, h, PixelFormat.Format32bppArgb);
    var dt = bm.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
    Marshal.Copy(o, 0, dt.Scan0, o.Length); bm.UnlockBits(dt);
    return bm;
  }
}
"@
$bm = [Wolken]::Run(1000, 330)
$bm.Save([IO.Path]::GetFullPath($Out), [Drawing.Imaging.ImageFormat]::Png)
