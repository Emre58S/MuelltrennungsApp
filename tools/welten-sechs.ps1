# Datei: tools/welten-sechs.ps1 — die sechs Pfad-Welten 1:1 aus den Bildern des Nutzers (15.12.: „diese Welten 1 zu 1 mit
# unseren Tonnen nachbauen“). Quellen: tools/entwurf/welten/hd-welt1–6.jpg (756 × 1344, von schmutzig nach sauber).
# Je Bild werden die gemalten Tonnen entfernt – dort stehen im Spiel die 3D-Tonnen – und der Boden nach unten verlängert.
# Nutzer 15.12.: Boden durchgängig, ohne Formbrüche, nicht verschwommen, kein neues Design. Deshalb:
#  - Loch der Tonnen: aufrecht mit dem Boden darunter gefüllt (zur Ferne hin gestaucht, wie die Perspektive), Helligkeit
#    je Zeile an den Boden links/rechts angeglichen; Übergänge als „Naht des geringsten Unterschieds“ (Image Quilting)
#    statt weicher Ränder – so entstehen weder Rahmen noch Schlieren.
#  - Unten: der unterste Bodenstreifen aufrecht wiederholt (jede zweite Kachel seitenverkehrt), Anschluss ebenfalls per Naht.
#  - Oben Himmel verlängert, seitlich gespiegelt; 2× vergrößert (bikubisch, kein Filter).
# Ergebnis: assets/welten/weltN.jpg; Maße im Spiel: components/game/world-scene.tsx (WORLD_SCENES).
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/welten-sechs.ps1
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Imaging; using System.Drawing.Drawing2D;
public static class Welt {
  static Color Mix(Color a, Color b, double t) {
    return Color.FromArgb((int)(a.R + (b.R - a.R) * t), (int)(a.G + (b.G - a.G) * t), (int)(a.B + (b.B - a.B) * t));
  }
  static int Clamp(double v) { return (int)Math.Max(0, Math.Min(255, Math.Round(v))); }
  static double Diff(Color a, Color b) {
    double r = a.R - b.R, g = a.G - b.G, bl = a.B - b.B; return r * r + g * g + bl * bl;
  }
  public static Color[,] Load(Bitmap src) {
    var px = new Color[src.Width, src.Height];
    for (int y = 0; y < src.Height; y++) for (int x = 0; x < src.Width; x++) px[x, y] = src.GetPixel(x, y);
    return px;
  }
  // Naht des geringsten Unterschieds durch einen Überlappungsstreifen: err[i, j], i läuft entlang der Naht (n), j quer
  // dazu (m); Ergebnis je i die Stelle j, ab der der neue Inhalt gilt (Nachbarn höchstens 1 auseinander)
  static int[] Seam(double[,] err) {
    int n = err.GetLength(0), m = err.GetLength(1);
    var cost = new double[n, m]; var from = new int[n, m];
    for (int j = 0; j < m; j++) cost[0, j] = err[0, j];
    for (int i = 1; i < n; i++) for (int j = 0; j < m; j++) {
      int bj = j; double best = cost[i - 1, j];
      if (j > 0 && cost[i - 1, j - 1] < best) { best = cost[i - 1, j - 1]; bj = j - 1; }
      if (j < m - 1 && cost[i - 1, j + 1] < best) { best = cost[i - 1, j + 1]; bj = j + 1; }
      cost[i, j] = best + err[i, j]; from[i, j] = bj;
    }
    var path = new int[n]; int jj = 0;
    for (int j = 1; j < m; j++) if (cost[n - 1, j] < cost[n - 1, jj]) jj = j;
    for (int i = n - 1; i >= 0; i--) { path[i] = jj; jj = from[i, jj]; }
    return path;
  }
  // Gemalte Tonnen (Kasten x0..x1, y0..y1) entfernen: Loch aus Bodenstücken (P × P) der Umgebung zusammensetzen
  // (Image Quilting). Jedes Stück wird unter vielen Stellen neben und unter dem Loch so gewählt, dass es zu allem schon
  // Bekannten (Original und gesetzte Stücke) am besten passt; Überlappungen zu gesetzten Stücken laufen entlang der Naht
  // des geringsten Unterschieds. Stücke bleiben aufrecht und unverzerrt – keine Schlieren, keine Rahmen.
  public static void FillHole(Color[,] px, int x0, int y0, int x1, int y1, int P, int ov) {
    int w = px.GetLength(0), h = px.GetLength(1);
    var state = new byte[w, h]; // 0 = Original, 1 = Loch, 2 = gesetzt, 3 = Original am Rand (darf ersetzt werden)
    for (int y = y0 - ov; y < y1 + ov; y++) for (int x = x0 - ov; x < x1 + ov; x++)
      if (x >= 0 && y >= 0 && x < w && y < h) state[x, y] = (byte)(x >= x0 && x < x1 && y >= y0 && y < y1 ? 1 : 3);
    // Mögliche Quellen: Stücke ganz außerhalb des Lochs, ab knapp über dem Loch bis unten
    var rnd = new Random(7);
    var cands = new System.Collections.Generic.List<int[]>();
    for (int t = 0; t < 40000 && cands.Count < 1500; t++) {
      int sx = rnd.Next(0, w - P), sy = rnd.Next(Math.Max(0, y0 - 40), h - P);
      bool hit = sx + P > x0 - ov && sx < x1 + ov && sy + P > y0 - ov && sy < y1 + ov;
      if (!hit) cands.Add(new[] { sx, sy });
    }
    int step = P - ov;
    for (int py = y0 - ov; py < y1 + ov - ov; py += step) for (int px0 = x0 - ov; px0 < x1 + ov - ov; px0 += step) {
      double best = double.MaxValue; int bx = 0, by = 0;
      foreach (var c in cands) {
        double e = 0;
        for (int j = 0; j < P && e < best; j += 2) for (int i = 0; i < P; i += 2) {
          int x = px0 + i, y = py + j;
          if (x < 0 || y < 0 || x >= w || y >= h || state[x, y] == 1) continue;
          e += Diff(px[x, y], px[c[0] + i, c[1] + j]);
        }
        if (e < best) { best = e; bx = c[0]; by = c[1]; }
      }
      // Nähte zu allem Bekannten an allen vier Seiten des Stücks (je Zeile links/rechts, je Spalte oben/unten)
      var eL = new double[P, ov]; var eT = new double[P, ov]; var eR = new double[P, ov]; var eB = new double[P, ov];
      for (int a = 0; a < P; a++) for (int b = 0; b < ov; b++) {
        eL[a, b] = Cost(px, state, px0 + b, py + a, bx + b, by + a);
        eT[a, b] = Cost(px, state, px0 + a, py + b, bx + a, by + b);
        eR[a, b] = Cost(px, state, px0 + P - 1 - b, py + a, bx + P - 1 - b, by + a);
        eB[a, b] = Cost(px, state, px0 + a, py + P - 1 - b, bx + a, by + P - 1 - b);
      }
      int[] sL = Seam(eL), sT = Seam(eT), sR = Seam(eR), sB = Seam(eB);
      for (int j = 0; j < P; j++) for (int i = 0; i < P; i++) {
        int x = px0 + i, y = py + j;
        if (x < 0 || y < 0 || x >= w || y >= h || state[x, y] == 0) continue;
        bool inside = i >= sL[j] && i <= P - 1 - sR[j] && j >= sT[i] && j <= P - 1 - sB[i];
        if (state[x, y] != 1 && !inside) continue;
        px[x, y] = px[bx + i, by + j]; state[x, y] = 2;
      }
    }
  }
  static double Cost(Color[,] px, byte[,] state, int x, int y, int sx, int sy) {
    if (x < 0 || y < 0 || x >= px.GetLength(0) || y >= px.GetLength(1) || state[x, y] == 1) return 0;
    return Diff(px[x, y], px[sx, sy]);
  }
  public static Bitmap Extend(Color[,] px, int top, int bottom, int band, int ov, int fade, int side) {
    int w = px.GetLength(0), h = px.GetLength(1);
    int r = 0, g = 0, b = 0, n = 0;
    for (int y = 0; y < 4; y++) for (int x = 0; x < w; x++) { r += px[x, y].R; g += px[x, y].G; b += px[x, y].B; n++; }
    var sky = Color.FromArgb(r / n, g / n, b / n);
    int H = top + h + bottom;
    var o = new Color[w, H];
    for (int y = 0; y < top + h; y++) for (int x = 0; x < w; x++)
      o[x, y] = y < top ? Mix(sky, px[x, 0], Math.Max(0.0, 1.0 - (top - y) / (double)fade)) : px[x, y - top];
    // Unten: Kacheln aus dem untersten Bodenstreifen, jede mit ov Zeilen Überlappung und Naht
    int cursor = top + h, tile = 0;
    while (cursor < H) {
      int start = cursor - ov;
      bool flip = tile % 2 == 0;
      var err = new double[w, ov];
      for (int x = 0; x < w; x++) for (int j = 0; j < ov; j++)
        err[x, j] = Diff(o[x, start + j], px[flip ? w - 1 - x : x, h - band + j]);
      var seam = Seam(err);
      for (int t = 0; t < band && start + t < H; t++) for (int x = 0; x < w; x++)
        if (t >= ov || t >= seam[x]) o[x, start + t] = px[flip ? w - 1 - x : x, h - band + t];
      cursor = start + band; tile++;
    }
    int W = w + 2 * side;
    var res = new Bitmap(W, H, PixelFormat.Format24bppRgb);
    for (int y = 0; y < H; y++) for (int X = 0; X < W; X++) {
      int d = X - side, x = d < 0 ? -1 - d : d >= w ? 2 * w - 1 - d : d; // seitlich gespiegelt
      res.SetPixel(X, y, o[x, y]);
    }
    return res;
  }
  public static Bitmap Scale(Bitmap src, int f) {
    var res = new Bitmap(src.Width * f, src.Height * f, PixelFormat.Format24bppRgb);
    using (var gr = Graphics.FromImage(res)) {
      gr.InterpolationMode = InterpolationMode.HighQualityBicubic;
      gr.PixelOffsetMode = PixelOffsetMode.HighQuality;
      using (var ia = new ImageAttributes()) {
        ia.SetWrapMode(WrapMode.TileFlipXY);
        gr.DrawImage(src, new Rectangle(0, 0, res.Width, res.Height), 0, 0, src.Width, src.Height, GraphicsUnit.Pixel, ia);
      }
    }
    return res;
  }
}
"@
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$p = New-Object System.Drawing.Imaging.EncoderParameters 1
$p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]90)
New-Item -ItemType Directory -Force "$pwd\assets\welten" | Out-Null

# Gemalte Tonnen: x 122–647, Deckel-Oberkante und Rad-Unterkante je Bild. Entfernt wird nur der Tonnenkörper – dort
# stehen im Spiel unsere Tonnen davor; Boden und Schatten darunter bleiben original (Nutzer 15.12.: Boden durchgängig)
$binTop = @(896, 852, 866, 810, 806, 782); $binBottom = @(1120, 1099, 1105, 1038, 1036, 1024)
for ($i = 1; $i -le 6; $i++) {
  $px = [Welt]::Load((New-Object System.Drawing.Bitmap "$pwd\tools\entwurf\welten\hd-welt$i.jpg"))
  [Welt]::FillHole($px, 116, $binTop[$i - 1] - 4, 656, $binBottom[$i - 1] + 3, 48, 12)
  $big = [Welt]::Scale([Welt]::Extend($px, 60, 580, 240, 48, 60, 40), 2)
  $big.Save("$pwd\assets\welten\welt$i.jpg", $enc, $p)
}
# Trickwürfe-Hinterhof (Nutzer 15.12., hd-trick.jpg): gleiche Tonnenreihe wie Welt 6 (x 123–645, Deckel 782, Räder 1024)
$px = [Welt]::Load((New-Object System.Drawing.Bitmap "$pwd\tools\entwurf\welten\hd-trick.jpg"))
[Welt]::FillHole($px, 116, 782 - 4, 656, 1024 + 3, 48, 12)
$big = [Welt]::Scale([Welt]::Extend($px, 60, 580, 240, 48, 60, 40), 2)
$big.Save("$pwd\assets\welten\trick-hinterhof.jpg", $enc, $p)
Write-Output "fertig"
