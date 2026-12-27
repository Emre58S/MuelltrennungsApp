import { expect, test } from "@jest/globals";

import { ITEMS } from "@/constants/items";
import { itemFact } from "@/i18n";
import { BOOK_FACTS } from "@/i18n/book-facts";

test.each(["de", "en"] as const)("Sammelbuch: jeder Gegenstand hat einen eigenen Fakt (%s)", (lang) => {
  const texts = ITEMS.map((item) => itemFact(lang, item) ?? BOOK_FACTS[item.name]?.[lang]);
  expect(ITEMS.filter((_, i) => !texts[i]).map((item) => item.name)).toEqual([]);
  expect(texts.filter((text, i) => texts.indexOf(text) !== i)).toEqual([]);
  // passt auf die rechte Buchseite
  expect(texts.filter((text) => (text?.length ?? 0) > 110)).toEqual([]);
});
