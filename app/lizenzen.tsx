// Datei: app/lizenzen.tsx
//
// Open-Source-Lizenzen: Liste der Bausteine, auf denen die App aufbaut (constants/licenses.ts, erzeugt mit
// tools/make-licenses.mjs). Die MIT- und BSD-Lizenzen verlangen, dass auf Urheber und Lizenz hingewiesen wird.
// Holz-Look wie die Einstellungen (Nutzer, 14.12.).

import * as WebBrowser from "expo-web-browser";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { PlaquePage } from "@/components/ui/plaque-page";
import { WoodCard, woodDivider, woodText } from "@/components/ui/wood";
import { LICENSES } from "@/constants/licenses";
import { useI18n } from "@/providers/app-settings";

export default function LizenzenScreen() {
  const { t } = useI18n();
  return (
    <PlaquePage title={t("licenses.title")}>
      <WoodCard>
        <Text style={woodText.body}>{t("licenses.subtitle")}</Text>
        <Text style={[woodText.muted, styles.own]}>{t("licenses.own")}</Text>
      </WoodCard>
      <WoodCard style={styles.list}>
        {LICENSES.map((row, i) => (
          <Pressable
            key={row.name}
            accessibilityRole={row.url ? "link" : "text"}
            accessibilityLabel={`${row.name} ${row.version}, ${row.license}`}
            disabled={!row.url}
            onPress={() => void WebBrowser.openBrowserAsync(row.url)}
            style={({ pressed }) => [styles.row, i > 0 && woodDivider, pressed && styles.pressed]}
          >
            <View style={styles.flex}>
              <Text style={woodText.title} numberOfLines={1}>
                {row.name}
              </Text>
              <Text style={woodText.muted}>{row.version}</Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{row.license}</Text>
            </View>
          </Pressable>
        ))}
      </WoodCard>
    </PlaquePage>
  );
}

const styles = StyleSheet.create({
  own: { marginTop: 6 },
  list: { paddingVertical: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, minHeight: 52 },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  badge: { maxWidth: 120, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: "rgba(122,74,36,0.16)" },
  badgeText: { fontFamily: "Fredoka_700Bold", fontSize: 12, color: "#7A4A24", textAlign: "center" },
});
