// Schlechte Antwort gewinnt: Fragen, Antworten der Testspieler und eigene Fragen. Vertrag: docs/schlecht.md
import { pick, text } from '../util.js';

export const TOPICS = [['alltag', 'Alltag'], ['gaming', 'Gaming'], ['arbeit', 'Arbeit'], ['keller', 'Keller-Vibe']];

const FRAGEN = {
  alltag: [
    'Der schlechteste Name für ein Haustier?',
    'Die schlechteste Ausrede fürs Zuspätkommen?',
    'Das schlechteste Geschenk zum Geburtstag?',
    'Der schlechteste Satz beim ersten Treffen mit den Schwiegereltern?',
    'Der schlechteste Ort für ein Nickerchen?',
    'Was sollte man niemals in die Mikrowelle stellen?',
    'Der schlechteste Name für eine Bäckerei?',
    'Das Schlechteste, was der Zahnarzt während der Behandlung sagen kann?',
    'Die schlechteste Pizza-Sorte der Welt?',
    'Der schlechteste Werbespruch für Toilettenpapier?',
    'Die schlechteste Ausrede, um nicht beim Umzug zu helfen?',
    'Was will man nicht hören, wenn man beim Friseur sitzt?',
    'Der schlechteste Name für ein WLAN?',
    'Das Schlechteste, was man im Aufzug sagen kann?',
    'Der schlechteste Titel für ein Kochbuch?',
    'Womit sollte man auf keinen Fall die Wohnung putzen?',
    'Die schlechteste Durchsage im Flugzeug?',
    'Der schlechteste Ort, um den Haustürschlüssel zu verstecken?',
    'Ein richtig schlechtes Motto für eine Hochzeit?',
    'Das schlechteste Souvenir aus dem Urlaub?',
    'Die schlechteste Entschuldigung an den Nachbarn um drei Uhr nachts?',
    'Der schlechteste Name für ein Parfüm?',
  ],
  gaming: [
    'Der schlechteste Name für einen Bosskampf-Endgegner?',
    'Die schlechteste Ausrede nach einer Niederlage?',
    'Das nutzloseste Item in einem Rollenspiel?',
    'Der schlechteste Titel für ein neues Videospiel?',
    'Der schlechteste Satz im Voice-Chat?',
    'Die schlechteste Spezialfähigkeit für einen Helden?',
    'Der schlechteste Benutzername im Online-Spiel?',
    'Was steht in der schlechtesten Patchnote aller Zeiten?',
    'Der schlechteste Ort für einen Speicherpunkt?',
    'Die schlechteste Belohnung nach 80 Stunden Spielzeit?',
    'Der schlechteste Werbespruch für eine neue Konsole?',
    'Ein Tutorial-Tipp, der wirklich niemandem hilft?',
    'Der schlechteste Name für einen Gaming-Clan?',
    'Die schlechteste Begründung, warum man gerade AFK war?',
    'Was schreit niemand, der gleich gewinnt?',
    'Das schlechteste Extra in einer Sammleredition?',
    'Die schlechteste Waffe in der Zombie-Apokalypse?',
    'Der schlechteste Satz eines Spielehändlers in der Fantasiewelt?',
    'Die nervigste Erfolgsmeldung, die ein Spiel anzeigen könnte?',
    'Ein schlechtes Spielprinzip für den nächsten Simulator?',
    'Der schlechteste Name für ein Reittier?',
    'Die schlechteste Ausrede, warum man noch eine Runde spielen muss?',
  ],
  arbeit: [
    'Der schlechteste Satz im Vorstellungsgespräch?',
    'Die schlechteste Ausrede für eine Krankmeldung?',
    'Der schlechteste Name für eine Firma?',
    'Das Schlechteste, was man versehentlich an alle im Büro schicken kann?',
    'Die schlechteste Idee für das Teambuilding?',
    'Der schlechteste Slogan für ein Bestattungsunternehmen?',
    'Was sollte ein Pilot niemals laut sagen?',
    'Das schlechteste Geschenk vom Chef zum Jubiläum?',
    'Der schlechteste Betreff für eine E-Mail an den Chef?',
    'Die schlechteste Begründung für eine Gehaltserhöhung?',
    'Der schlechteste Ort für ein Meeting?',
    'Was möchte man nicht vom Handwerker hören?',
    'Der schlechteste Name für einen Büro-Drucker?',
    'Die schlechteste Entschuldigung, warum die Aufgabe nicht fertig ist?',
    'Ein Jobtitel, bei dem sofort alle misstrauisch werden?',
    'Der schlechteste erste Satz einer Kündigung?',
    'Was steht auf dem schlechtesten Motivationsposter?',
    'Die schlechteste Erfindung für das Großraumbüro?',
    'Was sollte im Lebenslauf besser nicht unter „Stärken“ stehen?',
    'Das Schlechteste, was ein Kellner beim Servieren sagen kann?',
    'Der schlechteste Werbespruch für eine Zahnarztpraxis?',
    'Die schlechteste Ansage am Anfang einer Videokonferenz?',
  ],
  keller: [
    'Das Gruseligste, was man im Keller finden kann?',
    'Der schlechteste Name für eine Kellerbar?',
    'Die schlechteste Sache, die man seit 1998 aufhebt?',
    'Was flüstert die alte Kühltruhe nachts?',
    'Der schlechteste Snack für den Spieleabend?',
    'Das schlechteste Versteck für die letzte Tüte Chips?',
    'Der schlechteste Spruch auf dem Schild an der Kellertür?',
    'Die schlechteste Ausrede, warum man den Keller nicht aufräumt?',
    'Was wohnt hinter dem Heizungsrohr?',
    'Der schlechteste Name für eine Kellerspinne?',
    'Das schlechteste Möbelstück für den Partykeller?',
    'Der schlechteste Titel für einen Horrorfilm, der im Keller spielt?',
    'Was riecht hier eigentlich so?',
    'Die schlechteste Deko für eine Kellerparty?',
    'Der schlechteste Satz, wenn plötzlich das Licht ausgeht?',
    'Womit sollte man ein Loch im Sofa lieber nicht stopfen?',
    'Das schlechteste Getränk aus dem Kellerregal?',
    'Der schlechteste Name für eine Band, die im Keller probt?',
    'Die schlechteste Regel für den Spieleabend?',
    'Was steht in dem Karton mit der Aufschrift „Nicht öffnen“?',
    'Der schlechteste Ort im Haus für ein Aquarium?',
    'Ein richtig schlechtes Motto für unseren Keller?',
  ],
};
export const PROMPTS = TOPICS.flatMap(([id]) => FRAGEN[id].map(q => [id, q]));

// Nach Fragetyp sortiert, damit die Antwort halbwegs passt
const ANTWORTEN = {
  name: [
    'Steuerbescheid', 'Gerhard der Zerstörer', 'Restmüll', 'Bitte nicht', 'Herr Schimmel', 'Mettwurst 3000', 'Untermieter',
    'Fußpilz Royal', 'Dr. Pfusch und Söhne', 'Wurstwasser', 'Jürgen, aber in laut', 'Die feuchten Socken', 'Passwort123',
    'Onkel Mahnung', 'Krümel des Grauens', 'Zum röchelnden Abfluss', 'Sir Pupsalot', 'Nachzahlung', 'Kalter Kaffee GmbH',
    'xX_Mutti_Xx', 'Der Lappen', 'Käsefuß', 'Ernst. Einfach nur Ernst.', 'Formular B7', 'Schnitzel ohne Plan',
  ],
  ausrede: [
    'Mein Toast hat mich ausgesperrt', 'Die Schildkröte hatte Vorfahrt', 'Ich war innerlich schon da', 'Merkur ist rückläufig. Wieder.',
    'Meine Hose und ich hatten Streit', 'Der Kühlschrank wollte reden', 'Ich dachte, es wäre 2019', 'Eine Taube hat mich beleidigt',
    'Mein Sofa lässt mich nicht gehen', 'Lag, ganz klar Lag. Auch in echt.', 'Ich musste erst zu Ende seufzen',
    'Die Katze sitzt auf mir', 'Ich habe blinzeln geübt', 'Mein linker Schuh ist im Urlaub', 'Das war mein Zwilling, der Faule',
    'Ich hatte Termin mit meiner Decke', 'Der Controller war nervös', 'Ich habe das Internet gegossen',
    'Mein Horoskop hat es verboten', 'Die Pizza brauchte Beistand', 'Ich habe mich im Pulli verlaufen', 'Das stand so nicht im Traum',
    'Ein Schwan. Mehr sage ich nicht.', 'Ich war kurz eine Topfpflanze',
  ],
  ort: [
    'Im Gemüsefach', 'Unter dem nassen Hund', 'Direkt neben der Kreissäge', 'Im Bällebad bei IKEA', 'Auf der Rolltreppe, ganz oben',
    'Im Dixi-Klo auf dem Festival', 'Hinter dem Heizungsrohr, bei Günther', 'In der Lasagne', 'Im Glascontainer',
    'Auf dem Wertstoffhof, Spur 3', 'Im Handschuhfach vom Nachbarn', 'Zwischen den Sofakissen', 'In der Waschtrommel, Schleudergang',
    'Im Wartezimmer, für immer', 'Auf der Herdplatte', 'Mitten im Kreisverkehr', 'Im Briefkasten vom Finanzamt',
    'Unterm Bett, bei den anderen', 'In der linken Socke', 'Auf Level 1, ganz am Anfang',
  ],
  satz: [
    'Ups. Na ja.', 'Das riecht man gar nicht, oder?', 'Ich habe da ein Video, 40 Minuten', 'Keine Sorge, ich habe das mal gegoogelt',
    'Wir müssen reden. Über Magerquark.', 'Das sollte eigentlich nicht wackeln', 'Ist das Ihre Niere oder meine?',
    'Ich bin übrigens Veganer und CrossFitter', 'Mahlzeit!', 'Halten Sie mal kurz mein Frettchen', 'Das hat gestern noch gebrannt',
    'Wer von euch war das mit der Suppe?', 'Ich kann das auch mit Füßen', 'Liebes Tagebuch, es eskaliert', 'Läuft bei mir. Also aus.',
    'Erst mal speichern. Nein, doch nicht.', 'Schmeckt wie früher, nur abgelaufen', 'Ich hab da so ein Gefühl im Knie',
    'Nicht erschrecken, ich wohne hier', 'Das war der letzte Klebestreifen', 'Könnt ihr mich hören? Ich euch leider.',
    'Ich habe Zeit mitgebracht. Sehr viel.', 'Ohne Gewähr und ohne Hose', 'Frag nicht. Wisch einfach.',
  ],
  titel: [
    'Jetzt mit 10 % weniger Enttäuschung', 'Hauptsache, es klebt', 'Wird schon irgendwie', 'Teuer, aber dafür schlecht',
    'Der Lauch erwacht', 'Fifty Shades of Raufaser', 'Jetzt auch ohne Inhalt', 'Weinen, aber günstig', 'Seit 1998 nicht gelüftet',
    'Pfusch mit Herz', 'Die Rückkehr der Mahngebühr', 'Kaum zu glauben, kaum zu gebrauchen', 'Mit Stücken!', 'Riecht nach Erfolg. Oder Harz.',
    'Operation Butterbrot', 'Ein Fall für die Versicherung', 'Gemeinsam gegen Freude', 'Einmal und nie wieder, Teil 4',
    'Du hattest sowieso nichts vor', 'Nass, kalt, unser',
  ],
  sache: [
    'Ein einzelner nasser Waschlappen', 'Drei Kilo lose Rosinen', 'Ein Gutschein über 1,50 Euro', 'Warmer Kartoffelsalat von Dienstag',
    'Ein Föhn voller Glitzer', 'Eine Tüte Tüten', 'Die Bedienungsanleitung, finnisch', 'Ein Kaktus zum Kuscheln',
    'Ein angebissener Radiergummi', 'Lauwarme Leberwurst', 'Ein Faxgerät mit Gefühlen', 'Ein Sack voller linker Handschuhe',
    'Zahnpasta mit Zwiebelgeschmack', 'Ein Glas Gurkenwasser, Jahrgang 2004', 'Eine Vuvuzela', 'Ein Aktenordner voll Fußnägel',
    'Ein Diddl-Blatt, leicht klebrig', 'Die Fernbedienung ohne Fernseher', 'Ein Schnitzel im Umschlag', 'Sehr viel Sagrotan',
    'Ein Stuhl mit drei Beinen', 'Der Ladekabelsalat des Todes', 'Ein Toast. Nur einer.', 'Selbstgehäkelte Unterhosen',
    'Ein Eimer lauwarme Luft',
  ],
};
export const BOT_ANTWORTEN = Object.values(ANTWORTEN).flat();

// Reihenfolge zählt: „Werbespruch“ ist ein Titel, kein Satz
const TYPEN = [
  ['titel', /titel|slogan|motto|werbespruch|betreff|poster/i],
  ['name', /name/i],
  ['ausrede', /ausrede|entschuldigung|begründung/i],
  ['ort', /\bort\b|versteck|^wo\b/i],
  ['satz', /satz|spruch|sagt|sagen|hören|durchsage|ansage|flüstert|schreit|steht/i],
];
const gesagt = new Set(); // schon benutzte Antworten, gilt bis die Seite neu lädt

export function botAntwort(frage) {
  const typ = TYPEN.find(([, muster]) => muster.test(String(frage)))?.[0] ?? 'sache';
  let frei = ANTWORTEN[typ].filter(a => !gesagt.has(a));
  if (!frei.length) { // Vorrat leer: von vorn
    ANTWORTEN[typ].forEach(a => gesagt.delete(a));
    frei = ANTWORTEN[typ];
  }
  const a = pick(frei);
  gesagt.add(a);
  return a;
}

// Eigene Fragen: eine je Zeile, 5 bis 120 Zeichen, ohne Doppelte
export function parseOwn(s) {
  if (typeof s !== 'string') return [];
  return [...new Set(s.split(/[\n\r]+/).map(z => text(z, 200)).filter(z => z.length >= 5 && z.length <= 120))];
}
