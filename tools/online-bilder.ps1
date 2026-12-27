# Datei: tools/online-bilder.ps1 — Teile für den Online-Bereich (app/online.tsx) aus dem Entwurf des Nutzers (13.12.)
#
# Aufruf: powershell -ExecutionPolicy Bypass -File tools/online-bilder.ps1 <entwurf.jpg 756x1344> <entwurf-4x.png> <ausgabe-ordner>
# Nutzt die Bild-Werkzeuge aus tools/regal-bilder.ps1 (Laplace-Füllung, Freistellen). Ergebnis:
#   kulisse.jpg      Wiese mit Bäumen ohne Karten (Lücken glatt gefüllt – liegt ohnehin unter den Karten)
#   tafel.png        Pergament im Holzrahmen mit Kopfbrett „Parcours des Tages“ (leer)
#   brett-breit.png  helles Holzbrett (Wettkampf, Tagesaufgaben)   brett.png  kleines Brett (Freunde, Rangliste)
#   knopf-gross.png / knopf.png  blaue Knöpfe (Spielen, Start)     knopf-holz.png  Holzknopf (Fordern, Ansehen)
#   ziel.png, flaggen.png, freunde.png, pokal.png, uhr.png, pokal-klein.png, liste.png  Bilder aus dem Entwurf
#   spieler.png, sterne.png  Chips oben rechts (ohne Beschriftung)
param([string]$Src, [string]$Hi, [string]$Out)
Add-Type -AssemblyName System.Drawing
# C#-Klasse Regal aus dem Regal-Skript übernehmen (eine Quelle für beide)
$regal = Get-Content -Raw (Join-Path $PSScriptRoot "regal-bilder.ps1")
$code = [regex]::Match($regal, '(?s)-TypeDefinition @"\r?\n(.*?)\r?\n"@').Groups[1].Value
$brett = @"
public static class Brett {
  static int R(int c) { return (c >> 16) & 255; }
  static int G(int c) { return (c >> 8) & 255; }
  static int B(int c) { return c & 255; }
  /// Holz/Pergament freistellen: grüne und blaue Pixel (Gras, Bäume, Himmel) werden durchsichtig, weicher Rand
  /// über den Abstand der Farbe; dazu abgeschrägte Ecken.
  public static Bitmap Key(int[] img, int w, int x0, int y0, int x1, int y1, int bevel) {
    int cw = x1 - x0, ch = y1 - y0;
    var al = new double[cw * ch];
    for (int y = 0; y < ch; y++)
      for (int x = 0; x < cw; x++) {
        int p = img[(y + y0) * w + x + x0];
        double warm = Math.Min(R(p) - G(p) + 6, R(p) - B(p) + 2);
        double a = Math.Max(0, Math.Min(1, warm / 10.0));
        int dx = Math.Min(x, cw - 1 - x), dy = Math.Min(y, ch - 1 - y);
        double inside = dx + dy - bevel;
        a *= Math.Max(0, Math.Min(1, (inside + 1) / 2));
        al[y * cw + x] = a;
      }
    // Einzelne Inseln (Stamm, Steine) weg: nur, was mit der Mitte verbunden ist
    var keep = new bool[cw * ch];
    var q = new System.Collections.Generic.Queue<int>();
    int c0 = (ch / 2) * cw + cw / 2; keep[c0] = true; q.Enqueue(c0);
    while (q.Count > 0) {
      int i = q.Dequeue(); int x = i % cw, y = i / cw;
      int[] nx = { x - 1, x + 1, x, x }; int[] ny = { y, y, y - 1, y + 1 };
      for (int k = 0; k < 4; k++) {
        if (nx[k] < 0 || ny[k] < 0 || nx[k] >= cw || ny[k] >= ch) continue;
        int j = ny[k] * cw + nx[k];
        if (!keep[j] && al[j] > 0.5) { keep[j] = true; q.Enqueue(j); }
      }
    }
    var res = new int[cw * ch];
    for (int i = 0; i < res.Length; i++) {
      int p = img[(i / cw + y0) * w + i % cw + x0];
      int a = keep[i] ? (int)(255 * al[i]) : 0;
      res[i] = (a << 24) | (p & 0xFFFFFF);
    }
    return Regal.Write(res, cw, ch);
  }

  static int Bounce(int d, int a) { int m = d % (2 * a); return m < a ? m : 2 * a - 1 - m; }
  /// Loch (Karte) mit echter Landschaft füllen: obere Hälfte aus den `above` Zeilen darüber gespiegelt, untere aus
  /// den `below` Zeilen darunter, Naht weich überblendet. Kein glatter „Nebel“, wo das Loch unter der Karte hervorschaut.
  public static void Mirror(int[] img, int w, int x0, int y0, int x1, int y1, int above, int below, int blend) {
    int mid = (y0 + y1) / 2;
    for (int y = y0; y < y1; y++) {
      int ya = y0 - 1 - Bounce(y - y0, above), yb = y1 + Bounce(y1 - 1 - y, below);
      double t = Math.Max(0, Math.Min(1, (y - (mid - blend)) / (2.0 * blend)));
      for (int x = x0; x < x1; x++) {
        int a = img[ya * w + x], b = img[yb * w + x];
        int r = (int)(R(a) * (1 - t) + R(b) * t), g = (int)(G(a) * (1 - t) + G(b) * t), bb = (int)(B(a) * (1 - t) + B(b) * t);
        img[y * w + x] = (255 << 24) | (r << 16) | (g << 8) | bb;
      }
    }
  }
}
"@
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition ($code + "`n" + $brett)

$srcBmp = [System.Drawing.Bitmap]::FromFile((Resolve-Path $Src).Path)
$hiBmp = [System.Drawing.Bitmap]::FromFile((Resolve-Path $Hi).Path)
$W1 = $srcBmp.Width; $H1 = $srcBmp.Height
$W2 = $W1 * 2; $H2 = $H1 * 2
$two = [System.Drawing.Bitmap]::new($W2, $H2)
$g = [System.Drawing.Graphics]::FromImage($two); $g.InterpolationMode = "HighQualityBicubic"
$g.DrawImage($hiBmp, 0, 0, $W2, $H2); $g.Dispose()
$base = [Regal]::Read($two)
$one = [Regal]::Read($srcBmp)
$png = [System.Drawing.Imaging.ImageFormat]::Png

# ── Kulisse: Kopf und alle Karten weg (glatt gefüllt – liegt genau unter den Karten) ──
$bgRects = @(
  24, 42, 126, 146,     # Zurück
  212, 44, 544, 164,    # Titel-Schild
  556, 38, 732, 146,    # Spieler und Sterne
  50, 302, 710, 804,    # Tafel (Rahmen; die Ecken neben dem Kopfbrett bleiben Bäume)
  118, 258, 642, 304,   # Kopfbrett der Tafel
  44, 820, 712, 1000,   # Wettkampf
  44, 1014, 712, 1238   # Freunde und Rangliste
)
$f1 = $one.Clone()
[Regal]::Fill($f1, $W1, $H1, [int[]]$bgRects, 2500)
$bg = $base.Clone()
[Regal]::Paste($bg, $W2, $H2, $f1, $W1, $H1, [int[]]$bgRects, 1.6, 3)
$kul = [Regal]::Write($bg, $W2, $H2)
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$ep = [System.Drawing.Imaging.EncoderParameters]::new(1)
$ep.Param[0] = [System.Drawing.Imaging.EncoderParameter]::new([System.Drawing.Imaging.Encoder]::Quality, [long]84)
# Einfache Größe; oben $PAD Zeilen Himmel, unten $PAD Zeilen gespiegelte Wiese dazu – so deckt die Kulisse auch
# hohe Bildschirme, ohne gestreckt zu werden (app: components/online/online-board.tsx, SCENE_PAD)
$PAD = 200
$small = [System.Drawing.Bitmap]::new($W1, $H1 + 2 * $PAD)
$g = [System.Drawing.Graphics]::FromImage($small); $g.InterpolationMode = "HighQualityBicubic"; $g.PixelOffsetMode = "Half"
$g.DrawImage($kul, 0, $PAD, $W1, $H1)
# Himmel oben: Zeile 4 (2x) unverändert gestreckt (Bikubisch hellt den Rand auf)
$g.InterpolationMode = "NearestNeighbor"
$g.DrawImage($kul, [System.Drawing.Rectangle]::new(0, 0, $W1, $PAD + 3), [System.Drawing.Rectangle]::new(0, 8, $W2, 1), [System.Drawing.GraphicsUnit]::Pixel)
$g.InterpolationMode = "HighQualityBicubic"
$foot = $kul.Clone([System.Drawing.Rectangle]::new(0, $H2 - 2 * $PAD, $W2, 2 * $PAD), $kul.PixelFormat)
$foot.RotateFlip([System.Drawing.RotateFlipType]::RotateNoneFlipY)
$g.DrawImage($foot, 0, $PAD + $H1, $W1, $PAD)
$g.Dispose()
$small.Save((Join-Path $Out "kulisse.jpg"), $enc, $ep)

# ── Leere Bretter und Tafel: Inhalte glatt füllen ──
$emptyRects = @(
  150, 282, 606, 340,   # Text im Kopfbrett
  92, 372, 664, 760,    # Inhalt der Tafel (Ziel, Pillen, Knopf)
  70, 846, 690, 974,    # Inhalt Wettkampf
  404, 1040, 690, 1214, # Inhalt Rangliste
  570, 106, 634, 132,   # „Level 12“
  664, 104, 710, 132    # „125“
)
$fA = $one.Clone()
[Regal]::Fill($fA, $W1, $H1, [int[]]$emptyRects, 2500)
$pa = $base.Clone()
[Regal]::Paste($pa, $W2, $H2, $fA, $W1, $H1, [int[]]$emptyRects, 2.2, 5)
function Save-Cut($img, $name, $x0, $y0, $x1, $y1, $tol) {
  $b = [Regal]::Cut($img, $W2, $x0 * 2, $y0 * 2, $x1 * 2, $y1 * 2, $tol, $true, $true, $true)
  $b.Save((Join-Path $Out $name), $png)
}
function Save-Key($img, $name, $x0, $y0, $x1, $y1, $bevel) {
  $b = [Brett]::Key($img, $W2, $x0 * 2, $y0 * 2, $x1 * 2, $y1 * 2, $bevel)
  $b.Save((Join-Path $Out $name), $png)
}
Save-Key $pa "tafel.png" 50 258 710 804 20
Save-Key $pa "brett-breit.png" 46 822 710 998 16
Save-Key $pa "brett.png" 386 1016 706 1228 16
Save-Cut $pa "spieler.png" 558 40 646 146 -60
Save-Cut $pa "sterne.png" 648 52 730 144 -60

# ── Knöpfe ohne Schrift ──
$btnRects = @(
  266, 668, 494, 722,   # ▶ SPIELEN
  546, 886, 640, 932,   # Start
  224, 1158, 326, 1190  # Fordern
)
$fB = $one.Clone()
[Regal]::Fill($fB, $W1, $H1, [int[]]$btnRects, 1500)
$pb = $base.Clone()
[Regal]::Paste($pb, $W2, $H2, $fB, $W1, $H1, [int[]]$btnRects, 1.2, 9)
Save-Cut $pb "knopf-gross.png" 220 640 536 748 22
Save-Cut $pb "knopf.png" 508 862 682 956 22
Save-Cut $pb "knopf-holz.png" 202 1140 346 1208 16

# ── Bilder aus dem Entwurf ──
Save-Cut $base "ziel.png" 118 380 350 620 -34
Save-Cut $base "flaggen.png" 72 846 226 972 9
Save-Cut $base "freunde.png" 68 1108 202 1210 16
Save-Cut $base "pokal.png" 416 1094 520 1210 16
Save-Cut $base "uhr.png" 370 402 428 466 16
Save-Cut $base "pokal-klein.png" 370 470 428 532 16
Save-Cut $base "liste.png" 372 534 426 598 16
"fertig"
