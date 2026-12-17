// Datei: i18n/book-facts.ts
//
// Eigene Fakten fürs Sammelbuch (app/buch.tsx) für alle Gegenstände ohne `fact`
// in constants/items.ts – sonst stand dort nur die kurze Begründung, bei vielen
// gleich. Test book-facts sichert: jeder Gegenstand hat einen eigenen Text.

export const BOOK_FACTS: Record<string, { de: string; en: string }> = {
  // Biomüll
  Laub: { de: "Ein Laubhaufen im Garten ist ein gutes Winterquartier für Igel.", en: "A pile of leaves in the garden is a good winter home for hedgehogs." },
  Apfelrest: { de: "Auch Kerne und Stiel dürfen mit – der Aufkleber vom Apfel aber nicht.", en: "Core and stem are fine – but not the sticker from the apple." },
  Karotte: { de: "Karotten bestehen zu fast 90 % aus Wasser.", en: "Carrots are almost 90 % water." },
  "Verwelkte Blumen": { de: "Draht, Band und Folie vorher abmachen – nur die Pflanze in die Biotonne.", en: "Remove wire, ribbon and wrap – only the plant goes in the organic bin." },
  Nussschalen: { de: "Harte Nussschalen verrotten langsam. Zerkleinert geht es schneller.", en: "Hard nut shells rot slowly. Crushed, they break down faster." },
  Maiskolben: { de: "Der harte Kolben braucht länger als weiche Reste, wird aber auch zu Kompost.", en: "The tough cob takes longer than soft scraps, but becomes compost too." },
  Zwiebel: { de: "Mit braunen Zwiebelschalen kann man Eier färben.", en: "You can dye eggs with brown onion skins." },
  "Altes Brot": { de: "Auch schimmeliges Brot darf in die Biotonne – aber ohne die Tüte.", en: "Mouldy bread can go in the organic bin too – but without the bag." },
  // Papier
  Zeitung: { de: "Neues Zeitungspapier wird vor allem aus Altpapier gemacht.", en: "New newsprint is made mostly from recycled paper." },
  "Sauberer Karton": { de: "Karton flach falten – dann passt viel mehr in die Tonne.", en: "Flatten boxes – then much more fits in the bin." },
  Briefumschlag: { de: "Das Sichtfenster darf dranbleiben, es wird beim Recycling aussortiert.", en: "The little window can stay on, it is filtered out during recycling." },
  Schreibpapier: { de: "Papierfasern lassen sich mehrmals recyceln, bis sie zu kurz werden.", en: "Paper fibres can be recycled several times until they get too short." },
  "Altes Buch": { de: "Gute Bücher lieber verschenken. Sonst feste Deckel abtrennen.", en: "Better give good books away. Otherwise tear off hard covers." },
  Werbeprospekt: { de: "„Keine Werbung“ am Briefkasten spart viel Papier.", en: "A “no advertising” sign on your letterbox saves a lot of paper." },
  Notizblock: { de: "Metallspirale abmachen – sie gehört in den Gelben Sack.", en: "Remove the metal spiral – it goes in the yellow bag." },
  Visitenkarte: { de: "Karten mit Plastikfolie überzogen gehören aber in den Restmüll.", en: "Cards coated in plastic film belong in residual waste instead." },
  Eierkarton: { de: "Eierkartons bestehen meist schon aus Altpapier.", en: "Egg cartons are usually made from recycled paper already." },
  Prospekt: { de: "Ist Folie darum, vorher abmachen – sie gehört in den Gelben Sack.", en: "If it is wrapped in film, remove it – the film goes in the yellow bag." },
  // Gelber Sack
  Konservendose: { de: "Dosen aus Weißblech werden mit Magneten aus dem Müll geholt.", en: "Tin cans are pulled out of the waste with magnets." },
  Shampooflasche: { de: "Leer reicht – ausspülen ist nicht nötig.", en: "Empty is enough – no need to rinse." },
  Plastiktüte: { de: "Eine Tüte oft benutzen ist noch besser als recyceln.", en: "Using a bag many times is even better than recycling it." },
  Alufolie: { de: "Aluminium zu recyceln spart rund 95 % der Energie.", en: "Recycling aluminium saves about 95 % of the energy." },
  Ketchupflasche: { de: "Auf den Kopf stellen und leer drücken, bevor sie in den Sack kommt.", en: "Turn it upside down and squeeze it empty before throwing it away." },
  Spülmittelflasche: { de: "Der Deckel darf draufbleiben, er wird mit sortiert.", en: "The cap can stay on, it gets sorted too." },
  Chipstüte: { de: "Innen glänzt oft eine hauchdünne Schicht aus Aluminium.", en: "The shiny inside is often a very thin layer of aluminium." },
  "Styropor-Verpackung": { de: "Styropor besteht zu etwa 98 % aus Luft.", en: "Polystyrene foam is about 98 % air." },
  "Eisverpackung (Plastik)": { de: "Die Packung muss nur leer sein – „löffelrein“ genügt.", en: "The tub only needs to be empty – scraped out is enough." },
  Milchkarton: { de: "Aus Getränkekartons wird vor allem die Pappe zurückgewonnen.", en: "The cardboard is the main thing recovered from drink cartons." },
  Plastikflasche: { de: "Mit Pfandzeichen? Dann zurück in den Laden statt in den Sack.", en: "Has a deposit symbol? Then return it to the shop instead." },
  "Einweg-Aluschale": { de: "Essensreste auskratzen reicht, spülen muss man die Schale nicht.", en: "Just scrape out leftovers, no need to wash the tray." },
  // Glas
  Weinflasche: { de: "Blaue und andere bunte Flaschen kommen zum Grünglas.", en: "Blue and other coloured bottles go with green glass." },
  Marmeladenglas: { de: "Deckel abschrauben: Er gehört in den Gelben Sack.", en: "Unscrew the lid: it goes in the yellow bag." },
  "Bierflasche (ohne Pfand)": { de: "Braunes Glas schützt das Getränk vor Licht.", en: "Brown glass protects the drink from light." },
  Parfümflasche: { de: "Pumpe und Deckel abnehmen, wenn es leicht geht.", en: "Remove pump and cap if they come off easily." },
  Gurkenglas: { de: "Ausspülen ist nicht nötig – leer genügt.", en: "No need to rinse – empty is enough." },
  Honigglas: { de: "Leere Gläser kann man gut zum Aufbewahren weiterbenutzen.", en: "Empty jars are great for storing things." },
  "Olivenölflasche (Glas)": { de: "Öl austropfen lassen, dann ab zum Glascontainer.", en: "Let the oil drip out, then take it to the bottle bank." },
  Senfglas: { de: "Manche Senfgläser kann man als Trinkglas weiterbenutzen.", en: "Some mustard jars can be reused as drinking glasses." },
  "Saftflasche (Glas)": { de: "Altes Glas schmilzt leichter als neue Rohstoffe und spart Energie.", en: "Old glass melts more easily than raw materials and saves energy." },
  // Restmüll
  Zigarettenkippe: { de: "Eine Kippe kann viele Liter Wasser vergiften – nie auf den Boden.", en: "One cigarette end can poison many litres of water – never drop it." },
  Pflaster: { de: "In einem Pflaster stecken Stoff, Kleber und Plastik zusammen.", en: "A plaster mixes fabric, glue and plastic." },
  Staubsaugerbeutel: { de: "Den vollen Beutel ganz wegwerfen, nicht ausleeren.", en: "Throw away the whole full bag, do not empty it." },
  Kugelschreiber: { de: "Stifte zum Nachfüllen halten viel länger.", en: "Refillable pens last much longer." },
  Einwegrasierer: { de: "Klinge abdecken, damit sich niemand schneidet.", en: "Cover the blade so nobody gets cut." },
  Wattestäbchen: { de: "Nie in die Toilette – sie können durch die Kläranlage rutschen.", en: "Never flush them – they can slip through the sewage works." },
  Katzenstreu: { de: "Nie in die Toilette: Streu kann die Rohre verstopfen.", en: "Never flush it: litter can block the pipes." },
  Windel: { de: "Waschbare Stoffwindeln sparen sehr viel Müll.", en: "Washable cloth nappies save a lot of waste." },
  "Alte Zahnbürste": { de: "Etwa alle drei Monate braucht man eine neue.", en: "You need a new one about every three months." },
  "Alte CD": { de: "Manche Wertstoffhöfe sammeln CDs und recyceln den Kunststoff.", en: "Some recycling centres collect CDs and recycle the plastic." },
  // Sondermüll
  Farbreste: { de: "Flüssige Farbe zur Schadstoff-Sammlung bringen – nie in den Ausguss.", en: "Take liquid paint to hazardous waste – never pour it down the drain." },
  "Alter Laptop": { de: "Darin stecken Gold und Kupfer. Vor dem Abgeben Daten löschen!", en: "It contains gold and copper. Delete your data before handing it in!" },
  "Fieberthermometer (Quecksilber)": { de: "Zerbrochen? Lüften und das Quecksilber nie mit dem Sauger aufnehmen.", en: "Broken? Air the room and never vacuum up the mercury." },
  Nagellackentferner: { de: "Er brennt leicht – gut verschlossen zur Sammelstelle bringen.", en: "It catches fire easily – take it in tightly closed." },
};

/** Fun Facts für „Wusstest du schon?“ – bei jedem Besuch des Sammelbuchs der nächste. */
export const FUN_FACTS: { de: string; en: string }[] = [
  { de: "Altglas kann immer wieder eingeschmolzen werden, ohne schlechter zu werden.", en: "Old glass can be melted down again and again without getting worse." },
  { de: "Wer Aluminium recycelt, spart rund 95 % der Energie für neues.", en: "Recycling aluminium saves about 95 % of the energy needed for new metal." },
  { de: "In einer Tonne alter Handys steckt mehr Gold als in einer Tonne Golderz.", en: "A tonne of old phones holds more gold than a tonne of gold ore." },
  { de: "Aus alten Plastikflaschen kann Stoff für warme Fleece-Pullover werden.", en: "Old plastic bottles can become fabric for warm fleece jumpers." },
  { de: "Aus Biomüll kann Biogas werden – und daraus Strom.", en: "Food and garden waste can become biogas – and then electricity." },
  { de: "In einer Handvoll Kompost leben mehr Kleinstlebewesen als Menschen auf der Erde.", en: "A handful of compost holds more tiny living things than there are people on Earth." },
  { de: "Eine Plastikflasche im Meer braucht Jahrhunderte, bis sie zerfällt.", en: "A plastic bottle in the sea takes centuries to break down." },
  { de: "Papierfasern kann man etwa fünf- bis siebenmal wiederverwenden.", en: "Paper fibres can be reused about five to seven times." },
  { de: "Recyclingpapier braucht viel weniger Wasser und Energie als neues Papier.", en: "Recycled paper needs far less water and energy than new paper." },
  { de: "Grünes Glas kann zu rund 90 % aus Altglas bestehen.", en: "Green glass can be made of about 90 % old glass." },
  { de: "Zigarettenkippen sind einer der häufigsten Abfälle auf der Welt.", en: "Cigarette ends are one of the most common kinds of litter on Earth." },
  { de: "Jeder Mensch in Deutschland verursacht über 400 kg Haushaltsmüll im Jahr.", en: "Each person in Germany produces over 400 kg of household waste a year." },
  { de: "In Deutschland landen jedes Jahr rund 11 Millionen Tonnen Lebensmittel im Abfall.", en: "About 11 million tonnes of food are wasted in Germany every year." },
  { de: "Stahl aus alten Dosen kann in Autos, Brücken oder neuen Dosen landen.", en: "Steel from old cans can end up in cars, bridges or new cans." },
  { de: "Ein Kaugummi auf der Straße kann dort jahrelang kleben bleiben.", en: "A piece of chewing gum can stick to the pavement for years." },
];

let visit = Math.floor(Math.random() * FUN_FACTS.length);
/** Nummer des Fakts für diesen Besuch (zufälliger Anfang, dann der Reihe nach). */
export function nextFunFact(): number {
  visit = (visit + 1) % FUN_FACTS.length;
  return visit;
}
