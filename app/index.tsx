// Datei: app/index.tsx — Einstieg: die Hülle mit dem Pfad (wie bei Lern-Apps üblich, Nutzer 13.12.).
// Trickwurf, Online und Regal liegen als Reiter in der unteren Holzleiste (app/bereiche.tsx).

import { Redirect } from "expo-router";

export default function IndexScreen() {
  return <Redirect href="/bereiche" />;
}
