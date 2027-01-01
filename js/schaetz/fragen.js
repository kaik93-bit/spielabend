// Schätz-Duell: Themen, Fragenpool, eigene Fragen und Zahlen lesen/zeigen. Vertrag: docs/schaetz.md
// Themen: [id, Name, Symbol (SVG-Pfad, 24 × 24)]
export const TOPICS = [
  ['gaming', 'Gaming', 'M7 8h10a5 5 0 0 1 5 5c0 5-3.500 5.500-5 3l-1-1H8l-1 1c-1.500 2.500-5 2-5-3a5 5 0 0 1 5-5ZM8 10.500v3M6.500 12h3M16 11v.100M18 13v.100'],
  ['anime', 'Anime', 'M2.500 12S6 6 12 6s9.500 6 9.500 6S18 18 12 18s-9.500-6-9.500-6ZM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6'],
  ['alltag', 'Alltag', 'M5 8h12v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4ZM17 10h1.500a2.500 2.500 0 0 1 0 5H17M9 5V3M13 5V3'],
  ['erde', 'Geografie', 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18'],
  ['wissen', 'Wissen', 'M9 18h6M10 21h4M8.500 15C5 12 5.500 4 12 4s7 8 3.500 11Z'],
  ['musik', 'Musik', 'M9 18V5l11-2v13M9 9l11-2M6.500 15.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5ZM17.500 13.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5'],
  ['keller', 'Keller-Chaos', 'M3 20h5v-5h5v-5h5V5h3'],
];

// [thema, Frage, Antwort, Einheit, Zusatz?, Beat?]. Einheit 'Jahr' = Jahreszahl. Beat (nur Musik): Stil aus beat.js
export const QUESTIONS = [
  ['gaming', 'In welchem Jahr erschien „Super Mario Bros.“ in Japan?', 1985, 'Jahr', 'Seitdem ist die Prinzessin ständig in einem anderen Schloss.'],
  ['gaming', 'In welchem Jahr kam der erste Game Boy in Japan in die Läden?', 1989, 'Jahr', 'Vier Batterien und Grüntöne, mehr brauchte es nicht.'],
  ['gaming', 'In welchem Jahr stellte Atari den Spielautomaten „Pong“ auf?', 1972, 'Jahr'],
  ['gaming', 'In welchem Jahr kam die erste PlayStation in Japan auf den Markt?', 1994, 'Jahr'],
  ['gaming', 'In welchem Jahr erschien die Vollversion 1.0 von Minecraft?', 2011, 'Jahr'],
  ['gaming', 'In welchem Jahr erschien die Wii in Europa?', 2006, 'Jahr', 'Und kurz darauf flog der erste Controller in den Fernseher.'],
  ['gaming', 'Wie viele verschiedene Steinformen gibt es bei Tetris?', 7, 'Stück'],
  ['gaming', 'Wie viele Pokémon gab es in der ersten Generation?', 151, 'Stück', 'Mew war die Nummer 151.'],
  ['gaming', 'Wie viele Obsidianblöcke braucht ein Netherportal in Minecraft mindestens?', 10, 'Stück', 'Die vier Ecken darfst du dir sparen.'],
  ['gaming', 'Wie viele Plätze hat das Minecraft-Inventar samt Schnellleiste, ohne Rüstung und Nebenhand?', 36, 'Stück'],
  ['gaming', 'Wie viele Enderperlen passen in Minecraft in einen Stapel?', 16, 'Stück'],
  ['gaming', 'Wie viele Level hat das erste „Super Mario Bros.“ (alle Welten zusammen)?', 32, 'Stück', '8 Welten mit je 4 Leveln.'],
  ['gaming', 'Wie viele Punkte bringt ein perfektes Spiel beim Original-Pac-Man?', 3333360, 'Punkte'],
  ['gaming', 'Wie viele freie BASIC-Bytes meldet der C64 beim Einschalten?', 38911, 'Bytes', '„38911 BASIC BYTES FREE“'],
  ['gaming', 'Wie viele Pixel breit ist der Bildschirm des ersten Game Boy?', 160, 'Pixel'],
  ['gaming', 'Wie viele Ringe bringen in „Sonic the Hedgehog“ ein Extraleben?', 100, 'Stück'],

  ['anime', 'Wie viele Dragon Balls braucht man, um Shenlong zu rufen?', 7, 'Stück'],
  ['anime', 'In welchem Jahr startete der Manga „One Piece“ in Japan?', 1997, 'Jahr', 'Und ein Ende ist schon sehr lange „bald“.'],
  ['anime', 'In welchem Jahr startete der Manga „Dragon Ball“ in Japan?', 1984, 'Jahr'],
  ['anime', 'In welchem Jahr gewann „Chihiros Reise ins Zauberland“ den Oscar?', 2003, 'Jahr'],
  ['anime', 'In welchem Jahr kam „Mein Nachbar Totoro“ in Japan ins Kino?', 1988, 'Jahr'],
  ['anime', 'Wie viele Folgen hat die Anime-Serie „Death Note“?', 37, 'Folgen'],
  ['anime', 'Wie viele Folgen hat die Serie „Neon Genesis Evangelion“?', 26, 'Folgen'],
  ['anime', 'Wie viele Folgen hat das erste „Naruto“ (ohne Shippuden)?', 220, 'Folgen'],
  ['anime', 'Wie viele Folgen hat „Naruto Shippuden“?', 500, 'Folgen', 'Filler inklusive. Sehr inklusive.'],
  ['anime', 'Wie viele Folgen hat „Fullmetal Alchemist: Brotherhood“?', 64, 'Folgen'],
  ['anime', 'Wie viele Schwänze hat Kurama, der Fuchsgeist in „Naruto“?', 9, 'Stück'],
  ['anime', 'Wie viel wiegt Pikachu laut Pokédex?', 6, 'kg'],
  ['anime', 'Wie groß ist Pikachu laut Pokédex?', 0.4, 'm'],
  ['anime', 'Wie viel wiegt Relaxo laut Pokédex?', 460, 'kg', 'Und er liegt genau im Weg.'],
  ['anime', 'Welche Kraftzahl übertrifft Goku, als Vegeta in der US-Fassung losbrüllt?', 9000, '', '„It’s over 9000!“ Im Original waren es noch 8000.'],
  ['anime', 'Wie hoch sind die Mauern in „Attack on Titan“?', 50, 'm'],
  ['anime', 'Wie alt ist Shinichi Kudo, bevor er zu Conan Edogawa schrumpft?', 17, 'Jahre'],
  ['anime', 'Wie alt ist Ash Ketchum, als er zu seiner ersten Pokémon-Reise aufbricht?', 10, 'Jahre', 'Und er blieb es erstaunlich lange.'],

  ['alltag', 'Wie viel wiegt eine 1-Euro-Münze?', 7.5, 'Gramm'],
  ['alltag', 'Welchen Durchmesser hat eine 2-Euro-Münze?', 25.75, 'mm'],
  ['alltag', 'Wie lang ist die lange Seite eines DIN-A4-Blatts?', 297, 'mm'],
  ['alltag', 'Wie viele Karten hat ein Skatblatt?', 32, 'Karten'],
  ['alltag', 'Wie viele Augen haben alle Seiten eines normalen Würfels zusammen?', 21, 'Augen'],
  ['alltag', 'Wie viele Steine hat ein Domino-Spiel bis zur Doppel-Sechs?', 28, 'Stück'],
  ['alltag', 'Wie viele Tasten hat ein normales Klavier?', 88, 'Stück'],
  ['alltag', 'Wie viele Zähne hat ein vollständiges Erwachsenengebiss samt Weisheitszähnen?', 32, 'Stück'],
  ['alltag', 'Welche Temperatur wird für das Gefrierfach empfohlen?', -18, '°C'],
  ['alltag', 'Wie viel Bier steckt in einem Kasten mit 20 Flaschen zu je einem halben Liter?', 10, 'Liter'],
  ['alltag', 'Wie viel passt in eine normale Weinflasche?', 0.75, 'Liter'],
  ['alltag', 'Wie hoch hängt ein Basketballkorb?', 3.05, 'm'],
  ['alltag', 'Wie breit ist ein Fußballtor (innen)?', 7.32, 'm'],
  ['alltag', 'Wie hoch ist eine Tischtennisplatte nach Turnierregeln?', 76, 'cm'],
  ['alltag', 'Wie viel wiegt ein Tischtennisball nach Turnierregeln?', 2.7, 'Gramm'],
  ['alltag', 'Wie viele Felder hat ein klassisches Scrabble-Brett?', 225, 'Felder'],
  ['alltag', 'Wie hoch ist der ermäßigte Mehrwertsteuersatz in Deutschland?', 7, 'Prozent'],

  ['erde', 'Wie hoch ist die Zugspitze?', 2962, 'm'],
  ['erde', 'Wie hoch ist der Mount Everest laut Messung von 2020 (gerundet)?', 8849, 'm'],
  ['erde', 'Wie hoch ist der Kilimandscharo?', 5895, 'm'],
  ['erde', 'Wie hoch ist der Brocken im Harz?', 1141, 'm'],
  ['erde', 'Wie hoch ist der Eiffelturm samt Antenne (Stand 2022)?', 330, 'm'],
  ['erde', 'Wie hoch ist der Berliner Fernsehturm?', 368, 'm'],
  ['erde', 'Wie hoch ist der Kölner Dom?', 157, 'm'],
  ['erde', 'Wie viele Stufen führen auf den Südturm des Kölner Doms?', 533, 'Stufen', 'Aufzug? Gibt es nicht.'],
  ['erde', 'Wie hoch ist der Burj Khalifa in Dubai?', 828, 'm'],
  ['erde', 'Wie tief ist der Baikalsee an seiner tiefsten Stelle?', 1642, 'm'],
  ['erde', 'Wie lang ist der Äquator?', 40075, 'km'],
  ['erde', 'Wie lang ist der Gotthard-Basistunnel?', 57, 'km'],
  ['erde', 'Wie groß ist die Fläche Deutschlands (gerundet)?', 357600, 'km²'],
  ['erde', 'An wie viele Staaten grenzt Deutschland an Land?', 9, 'Staaten'],
  ['erde', 'Wie weit spannt das Mittelstück der Golden Gate Bridge?', 1280, 'm'],
  ['erde', 'Wie viele Sterne hat die Europaflagge?', 12, 'Sterne', 'Egal wie viele Länder dabei sind.'],

  ['wissen', 'Wie viele Knochen hat ein erwachsener Mensch üblicherweise?', 206, 'Stück'],
  ['wissen', 'In welchem Jahr fiel die Berliner Mauer?', 1989, 'Jahr'],
  ['wissen', 'In welchem Jahr betraten die ersten Menschen den Mond?', 1969, 'Jahr'],
  ['wissen', 'In welchem Jahr sank die Titanic?', 1912, 'Jahr'],
  ['wissen', 'In welchem Jahr erreichte Kolumbus Amerika?', 1492, 'Jahr'],
  ['wissen', 'In welchem Jahr wurde die Bundesrepublik Deutschland gegründet?', 1949, 'Jahr'],
  ['wissen', 'Wie schnell ist das Licht im Vakuum?', 299792, 'km/s'],
  ['wissen', 'Wie schnell ist der Schall in Luft bei 20 °C?', 343, 'm/s'],
  ['wissen', 'Wo liegt der absolute Nullpunkt?', -273.15, '°C', 'Kälter wird es nicht, auch nicht im Keller.'],
  ['wissen', 'Bei welcher Temperatur schmilzt Gold?', 1064, '°C'],
  ['wissen', 'Wie viele Elemente hat das Periodensystem (Stand 2020)?', 118, 'Stück'],
  ['wissen', 'Wie viele Herzen hat ein Oktopus?', 3, 'Stück'],
  ['wissen', 'Wie viele Minuten braucht das Licht von der Sonne zur Erde?', 8.3, 'Minuten'],
  ['wissen', 'Wie viel Prozent der Luft sind Sauerstoff?', 21, 'Prozent'],
  ['wissen', 'Wie viele Chromosomen hat eine normale menschliche Körperzelle?', 46, 'Stück'],
  ['wissen', 'Wie weit ist der Mond im Mittel von der Erde entfernt?', 384400, 'km'],

  ['musik', 'In welchem Jahr erschien Michael Jacksons Album „Thriller“?', 1982, 'Jahr', '', 'pop'],
  ['musik', 'In welchem Jahr erschien „Nevermind“ von Nirvana?', 1991, 'Jahr', '', 'rock'],
  ['musik', 'In welchem Jahr erschien „99 Luftballons“ von Nena?', 1983, 'Jahr', '', 'pop'],
  ['musik', 'In welchem Jahr kam „Du hast“ von Rammstein heraus?', 1997, 'Jahr', '', 'rock'],
  ['musik', 'In welchem Jahr ging MTV in den USA auf Sendung?', 1981, 'Jahr', 'Damals liefen dort noch Musikvideos.', 'pop'],
  ['musik', 'In welchem Jahr stellte Apple den ersten iPod vor?', 2001, 'Jahr', '', 'techno'],
  ['musik', 'In welchem Jahr erschien „A Cruel Angel’s Thesis“, der Song aus „Evangelion“?', 1995, 'Jahr', '', 'anime'],
  ['musik', 'In welchem Jahr erschien „Gurenge“, das erste Opening von „Demon Slayer“?', 2019, 'Jahr', '', 'anime'],
  ['musik', 'In welchem Jahr knackte erstmals ein Song eine Milliarde Streams bei Spotify?', 2016, 'Jahr', 'Das war „One Dance“ von Drake.', 'hiphop'],
  ['musik', 'Welches Tempo hat „Sandstorm“ von Darude?', 136, 'BPM', '', 'techno'],
  ['musik', 'Welches Tempo hat „Blinding Lights“ von The Weeknd?', 171, 'BPM', '', 'pop'],
  ['musik', 'Welches Tempo hat „Stayin’ Alive“ von den Bee Gees (gerundet)?', 103, 'BPM', 'Genau richtig für eine Herzdruckmassage.', 'pop'],
  ['musik', 'Wie lang ist „Bohemian Rhapsody“ von Queen in der Albumfassung?', 355, 'Sekunden', 'Also 5:55 Minuten.', 'rock'],
  ['musik', 'Wie lang ist „You Suffer“ von Napalm Death, der kürzeste Song der Welt?', 1.316, 'Sekunden', 'Schon vorbei.', 'rock'],
  ['musik', 'Wie lange soll das Orgelstück von John Cage in Halberstadt insgesamt dauern?', 639, 'Jahre', 'Es läuft seit 2001 und endet 2640.', 'orchester'],
  ['musik', 'Wie lang ist das Stück „4′33″“ von John Cage, in dem niemand spielt?', 273, 'Sekunden', '4 Minuten und 33 Sekunden Stille.', 'orchester'],
  ['musik', 'Wie lang ist das Album „Minecraft – Volume Alpha“ von C418 (gerundet)?', 59, 'Minuten', '', 'chip'],
  ['musik', 'Wie viele Stücke hat das Album „Minecraft – Volume Alpha“?', 24, 'Stücke', '', 'chip'],
  ['musik', 'Wie viele Stücke hat der Soundtrack von „Undertale“?', 101, 'Stücke', '', 'chip'],
  ['musik', 'Wie lang ist der komplette Soundtrack von „Undertale“ (gerundet)?', 130, 'Minuten', '', 'chip'],
  ['musik', 'Wie viele Stücke hat der Original-Soundtrack von „Final Fantasy VII“ (1997)?', 85, 'Stücke', 'Verteilt auf vier CDs.', 'orchester'],
  ['musik', 'Wie viele Stimmen kann der Soundchip des C64 gleichzeitig spielen?', 3, 'Stimmen', '', 'chip'],
  ['musik', 'Wie viele Wochen stand „Old Town Road“ auf Platz 1 der US-Charts?', 19, 'Wochen', '', 'hiphop'],
  ['musik', 'Wie viele Wochen war „Blinding Lights“ insgesamt in den US-Single-Charts?', 90, 'Wochen', '', 'pop'],
  ['musik', 'Wie viele Wochen am Stück war „Idol“ von YOASOBI 2023 die Nr. 1 in Japan?', 21, 'Wochen', 'Der Song gehört zum Anime „Oshi no Ko“.', 'anime'],
  ['musik', 'Wie viele Punkte holte Lena 2010 beim Eurovision Song Contest?', 246, 'Punkte', '', 'pop'],
  ['musik', 'Wie viele Zuschauer passen in die Berliner Waldbühne?', 22290, 'Leute', '', 'rock'],
  ['musik', 'Wie viele Plätze hat der Große Saal der Elbphilharmonie (gerundet)?', 2100, 'Plätze', '', 'orchester'],
  ['musik', 'Wie viele Tickets gab es für das Wacken Open Air 2025?', 85000, 'Tickets', 'Ausverkauft, trotz Schlamm.', 'rock'],
  ['musik', 'Wie viele Konzerte spielte Taylor Swift auf ihrer „Eras Tour“?', 149, 'Konzerte', 'Insgesamt kamen gut zehn Millionen Leute.', 'pop'],
  ['musik', 'Wie viele Streams im Jahr braucht ein Song bei Spotify mindestens, um Geld zu bringen?', 1000, 'Streams', 'Regel seit 2024.', 'hiphop'],
  ['musik', 'Wie viele Vinyl-LPs wurden 2023 in Deutschland verkauft (gerundet)?', 4600000, 'LPs', '', 'hiphop'],
  ['musik', 'Wie viele Platten von „God Save the Queen“ ließ A&M 1977 pressen und fast alle vernichten?', 25000, 'Platten', 'Die übrigen sind heute ein Vermögen wert.', 'rock'],
  ['musik', 'Wie oft dreht sich eine LP pro Minute (auf eine Stelle gerundet)?', 33.3, 'mal', '', 'hiphop'],

  ['keller', 'Wie viele Sekunden hat ein ganzer Tag?', 86400, 'Sekunden'],
  ['keller', 'Wie viele Minuten hat eine Woche?', 10080, 'Minuten'],
  ['keller', 'Wie viele Stunden hat ein Jahr mit 365 Tagen?', 8760, 'Stunden', 'Davon gezockt: kein Kommentar.'],
  ['keller', 'Wie viele Sekunden dauert eine durchzockte Nacht von 22 bis 6 Uhr?', 28800, 'Sekunden'],
  ['keller', 'Wie viele Stunden dauern 500 Folgen zu je 24 Minuten am Stück?', 200, 'Stunden', 'Nur noch eine Folge!'],
  ['keller', 'Wie viele Tage sind eine Million Sekunden (auf eine Stelle gerundet)?', 11.6, 'Tage'],
  ['keller', 'Wie viele Jahre sind eine Milliarde Sekunden (auf eine Stelle gerundet)?', 31.7, 'Jahre'],
  ['keller', 'Wie viele KiB stecken in einem GiB?', 1048576, 'KiB'],
  ['keller', 'Wie viele 25 cm lange Spaghetti ergeben aneinandergelegt einen Kilometer?', 4000, 'Stück'],
  ['keller', 'Wie viele 0,33-Liter-Dosen braucht es mindestens für eine 150-Liter-Badewanne?', 455, 'Dosen'],
  ['keller', 'Wie hoch ist ein Turm aus 1.000 Cent-Münzen, jede 1,67 mm dick?', 1.67, 'm'],
  ['keller', 'Ein 0,1 mm dünnes Blatt wird (theoretisch) 20-mal gefaltet. Wie dick ist es dann?', 104.9, 'm'],
  ['keller', '1 Reiskorn auf Schachfeld 1, dann immer doppelt so viele. Wie viele liegen auf Feld 11?', 1024, 'Körner'],
  ['keller', 'Wie oft schlägt ein Herz bei 70 Schlägen pro Minute an einem Tag?', 100800, 'Schläge'],
  ['keller', '10 Kellerkinder geben sich alle einmal die Hand. Wie viele Händedrücke sind das?', 45, 'Stück'],
  ['keller', 'Eine Schnecke schafft 3 m pro Stunde, ohne Pause. Wie viele Tage braucht sie für 1 km?', 13.9, 'Tage'],
  ['keller', 'Wie viele Stücke entstehen, wenn du 13 Pizzen in je 8 Teile schneidest?', 104, 'Stück'],
];

const MAX = 1e15; // größter erlaubter Betrag

// Eingabe lesen, deutsch oder englisch. „1.234“ ist 1234, „1,234“ ist 1,234. Unlesbar: null
export function read(text) {
  if (typeof text !== 'string' || text.length > 40) return null;
  let s = text.trim().replace(/^−/, '-').replace(/^([+-])\s+/, '$1');
  if (/^[+-]?\d{1,3}([ \u00a0\u202f']\d{3})+([.,]\d*)?$/.test(s)) s = s.replace(/[ \u00a0\u202f']/g, '');
  const m = /^([+-]?)([\d.,]+)$/.exec(s);
  if (!m || !/\d/.test(m[2])) return null;
  let body = m[2], dec = '';
  const dot = body.lastIndexOf('.'), comma = body.lastIndexOf(',');
  const times = c => body.split(c).length - 1;
  // Welches Zeichen ist das Komma? Bei beiden das hintere, sonst ein einzelnes (außer Tausenderpunkt)
  if (dot >= 0 && comma >= 0) dec = dot > comma ? '.' : ',';
  else if (comma >= 0 && times(',') === 1) dec = ',';
  else if (dot >= 0 && times('.') === 1 && !/^[1-9]\d{0,2}\.\d{3}$/.test(body)) dec = '.';
  let frac = '';
  if (dec) {
    if (times(dec) !== 1) return null;
    [body, frac] = body.split(dec);
  }
  if (/[.,]/.test(body)) { // Tausenderblöcke müssen stimmen
    if (!/^\d{1,3}(\.\d{3})+$|^\d{1,3}(,\d{3})+$/.test(body)) return null;
    body = body.replace(/[.,]/g, '');
  }
  const n = Number(m[1] + (body || '0') + '.' + (frac || '0'));
  return Number.isFinite(n) && Math.abs(n) <= MAX ? n || 0 : null;
}

export function show(n, unit = '') {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '';
  const year = unit === 'Jahr';
  const s = (n || 0).toLocaleString('de-DE', { maximumFractionDigits: 6, useGrouping: !year });
  return year || !unit ? s : s + ' ' + unit;
}

// Eigene Fragen: „Frage = 42 km“, je Zeile oder mit ; getrennt. Unbrauchbares fällt still weg.
export function parseOwn(text) {
  if (typeof text !== 'string') return [];
  const out = [], seen = new Set();
  for (const line of text.split(/[\n\r;]+/)) {
    const at = line.lastIndexOf('=');
    if (at < 0) continue;
    const q = line.slice(0, at).replace(/\s+/g, ' ').trim().slice(0, 110);
    const m = /^([-+−]?\s*(?:\d{1,3}(?:[ \u00a0']\d{3})+(?:[.,]\d+)?|[.,]?\d(?:[\d.,']*[\d.,])?))\s*(.*)$/.exec(line.slice(at + 1).trim());
    if (!q || !m) continue;
    const answer = read(m[1]), unit = m[2].trim();
    if (answer === null || unit.length > 12 || /^([\d.,=]|e[-+]?\d)/i.test(unit) || seen.has(q)) continue;
    seen.add(q);
    out.push({ q, answer, unit });
  }
  return out;
}
