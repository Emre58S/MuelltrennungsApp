// Datei: app/missionen.tsx — Tagesmissionen als eigene Seite (nur die Missionen, ohne die Reiter der Sammlung)

import { TodayPanel } from "@/components/areas/today-panel";
import { PlaquePage } from "@/components/ui/plaque-page";
import { useI18n } from "@/providers/app-settings";

export default function MissionsScreen() {
  const { t } = useI18n();
  return (
    <PlaquePage title={t("mission.title")}>
      <TodayPanel framed={false} />
    </PlaquePage>
  );
}
