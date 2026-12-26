// Datei: app/start.tsx — früherer Startschirm (Tonnen als Menü). Seit dem Umbau zur Reiterleiste (Nutzer, 13.12.)
// ist der Hinterhof der Reiter „Trickwurf“ in der Hülle (components/start/trick-arena.tsx); alte Links landen dort.

import { Redirect } from "expo-router";

export default function StartScreen() {
  return <Redirect href="/bereiche?start=trick" />;
}
