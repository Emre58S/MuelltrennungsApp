# Datei: tools/schild-fuss.ps1 — Holzschild ohne Grasinsel (Nutzer, 13.12.: „Untergrund besser in den Boden“)
#
# Aufruf: powershell -File tools/schild-fuss.ps1 <schild.png aus pfad-schilder.ps1> <ausgabe.png>
# Unterhalb von Y0 bleiben nur Holz-Pixel (Pfosten und Streben, kein Gras, keine Steine); ab CUT ist Schluss,
# die letzten Pixel laufen weich aus. Darunter ein weicher Schatten, damit der Pfosten im Weg steht.
param([string]$Src, [string]$Out, [int]$Y0 = 300, [int]$Cut = 392)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class Fuss {
  public static Bitmap Run(Bitmap src, int y0, int cut) {
    int w = src.Width, h = cut + 26;
    var a = new int[src.Width * src.Height];
    var d = src.LockBits(new Rectangle(0, 0, src.Width, src.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    Marshal.Copy(d.Scan0, a, 0, a.Length); src.UnlockBits(d);
    var keep = new bool[w * h];
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
      if (y >= src.Height || y > cut) continue;
      int p = a[y * w + x]; int al = (p >> 24) & 255, r = (p >> 16) & 255, g = (p >> 8) & 255, b = p & 255;
      if (al < 20) continue;
      if (y < y0) { keep[y * w + x] = true; continue; }
      int mx = Math.Max(r, Math.Max(g, b)), mn = Math.Min(r, Math.Min(g, b));
      bool wood = r > g + 18 && g >= b - 4 && mx - mn > 40 && g < 170;
      keep[y * w + x] = wood;
    }
    // kleine Reste (Erdkrümel, braune Grasschatten) unterhalb von Y0 weg: nur was am Pfosten hängt, bleibt
    var seen = new bool[w * h]; var stack = new int[w * h];
    int top = 0; for (int x = 0; x < w; x++) { int i = (y0 - 1) * w + x; if (keep[i]) { seen[i] = true; stack[top++] = i; } }
    while (top > 0) {
      int i = stack[--top]; int x = i % w, y = i / w;
      for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
        int nx = x + dx, ny = y + dy; if (nx < 0 || ny < y0 || nx >= w || ny >= h) continue;
        int j = ny * w + nx; if (keep[j] && !seen[j]) { seen[j] = true; stack[top++] = j; }
      }
    }
    var o = new int[w * h];
    // Schatten: flache Ellipse um den Fuß (Mitte des Pfostens an der Schnittkante)
    int sx = 0, sn = 0; for (int x = 0; x < w; x++) if (seen[(cut - 30) * w + x]) { sx += x; sn++; }
    double cx = sn > 0 ? (double)sx / sn : w / 2.0, cy = cut - 2, rx = w * 0.30, ry = 15;
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
      double e = Math.Pow((x - cx) / rx, 2) + Math.Pow((y - cy) / ry, 2);
      double sa = e < 1 ? 0.42 * Math.Pow(1 - e, 1.4) : 0;
      int sh = (int)(sa * 255) << 24 | 0x2A1A0C;
      int i = y * w + x; bool k = y < y0 ? keep[i] : seen[i];
      if (!k) { o[i] = sa > 0 ? sh : 0; continue; }
      int p = a[i]; double al = ((p >> 24) & 255) / 255.0;
      if (y > cut - 8) al *= (cut + 1 - y) / 9.0; // weich auslaufen
      // Pixel über den Schatten legen
      double oa = al + sa * (1 - al);
      if (oa <= 0) { o[i] = 0; continue; }
      double R = (((p >> 16) & 255) * al + 0x2A * sa * (1 - al)) / oa;
      double G = (((p >> 8) & 255) * al + 0x1A * sa * (1 - al)) / oa;
      double B = ((p & 255) * al + 0x0C * sa * (1 - al)) / oa;
      o[i] = (int)(oa * 255) << 24 | (int)R << 16 | (int)G << 8 | (int)B;
    }
    var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb);
    var od = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
    Marshal.Copy(o, 0, od.Scan0, o.Length); bmp.UnlockBits(od);
    return bmp;
  }
}
"@
$s = [System.Drawing.Bitmap]::new($Src)
$r = [Fuss]::Run($s, $Y0, $Cut)
$s.Dispose()
$r.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
"{0} {1}x{2}" -f $Out, $r.Width, $r.Height
