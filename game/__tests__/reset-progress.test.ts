import { expect, jest, test } from "@jest/globals";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { queueThrowRecord, resetProgress, StorageKeys } from "@/utils/storage";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const KEPT: string[] = [
  StorageKeys.SOUND_ENABLED,
  StorageKeys.MUSIC_ENABLED,
  StorageKeys.THEME_MODE,
  StorageKeys.LANGUAGE,
  StorageKeys.REDUCE_MOTION,
  StorageKeys.LEARN_REASON,
  StorageKeys.LAST_MODE,
  StorageKeys.HAS_SEEN_TUTORIAL,
  StorageKeys.SEEN_TIPS,
  StorageKeys.SEEN_DUEL,
  StorageKeys.USER_NAME,
  StorageKeys.PLAYER_ID,
  StorageKeys.PLAYER_NAME,
];

test("Alles zurücksetzen löscht den Fortschritt und behält Einstellungen und Online-Profil", async () => {
  for (const key of Object.values(StorageKeys)) await AsyncStorage.setItem(key, "1");
  // Noch nicht gespeicherter Wurf darf das Zurücksetzen nicht überleben.
  queueThrowRecord({ correct: true, xp: 10, item: "Banane" });

  await resetProgress();

  expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual([...KEPT].sort());
});
