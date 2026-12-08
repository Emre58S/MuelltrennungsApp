// Datei: app/index.tsx — Einstieg: testweise der neue Startschirm (app/start.tsx).
// Zurück zum alten Einstieg: href={HOME} aus "@/utils/nav" (Bereichs-Hülle).

import { Redirect } from "expo-router";

export default function IndexScreen() {
  return <Redirect href="/start" />;
}
