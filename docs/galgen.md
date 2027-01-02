# Keller-Galgen: Vertrag für alle vier Rollen

Schnelles Buchstabenraten. Spiel-ID `galgen`, CSS-Präfix `galgen-`, Tür Klassiker. Es gelten die Regeln aus [bauplan.md](bauplan.md). Vorbild für Aufbau, Stil und Qualität: `js/schlecht/`, `css/games/schlecht*.css`, [schlecht.md](schlecht.md). Runden von 30 bis 60 Sekunden, 100dvh, nie scrollen. Alle Texte Deutsch, kurz, einfach. Keine echten Marken, keine Titel fremder Spiele, Serien oder Filme, keine echten Personen. Am Galgen hängt eine lustige **Stoffpuppe** (Knopfaugen, Flicken, Nähte), kein Mensch: nichts Grausames.

## Dateien
| Rolle | Dateien (nur diese) |
| --- | --- |
| 1 Engine | `js/galgen/wordPool.js`, `js/galgen/regeln.js`, `js/galgen/bots.js`, `test/galgen.mjs`, `test/galgen-raum.mjs` |
| 2 Bühne und Juice | `js/galgen/buehne.js`, `js/galgen/juice.js`, `css/games/galgen-juice.css` |
| 3 Oberfläche | `js/galgen/ansicht.js`, `css/games/galgen.css` |
| 4 Ton | `js/galgen/ton.js` |
| Kai | `js/galgen/buchstaben.js`, `js/galgen/ereignisse.js`, `js/games/galgen.js`, alles andere |

Braucht jemand eine Änderung außerhalb seiner Dateien: nicht selbst ändern, im Bericht nennen.

## Regeln
- Einstellungen: `mode` koop/meister/duell, `topics` (multi), `rounds` 3/5/8, `time` 45/60/90 s, `lives` 6/7/8, `umlaut` basis/tasten, `joker` 1/0. Ungültiges auf den Standard (koop, alle, 5, 60, 7, basis, 1).
- **Umlaute:** immer über `taste()`, `eingabe()` aus buchstaben.js. `basis`: A deckt Ä mit auf, ß zählt als S. Gezeigt wird immer das echte Zeichen.
- **koop:** Alle raten am selben Brett, jeder darf jederzeit. Gemeinsame Fehler. Ein schon geratener Buchstabe wird ignoriert.
- **meister:** Je Runde ist reihum ein Mitspieler Meister (Menschen und Bots). Phase `wort` (45 s): Er schickt Wort und Hinweis. Kommt nichts, geht er weg oder ist er ein Bot: Wort aus dem Pool. Er rät nicht mit. Die anderen raten wie im Koop. Ist nur einer da, spielt der wie im Koop mit Pool-Wort (`masterId` null).
- **duell:** Alle dasselbe Wort, jeder ein eigenes Brett und eigene Fehler. Wer zuerst alles hat, gewinnt die Runde, sie endet sofort. Wer alle Fehler verbraucht hat, ist raus. Sind alle raus oder ist die Zeit um, gewinnt keiner.
- **Joker** (nur duell mit `joker`): je Person 2 Ladungen pro Runde, jede Sorte höchstens einmal pro Runde. `buchstabe` deckt einen zufälligen Buchstaben auf (nicht den letzten fehlenden) · `tipp` zeigt Kategorie und Hinweis · `dimmer` dunkelt die Hälfte der noch freien falschen Tasten ab · `falle` trifft den Gegner mit dem größten Fortschritt (nicht raus, noch keine Falle): Seine nächste Niete kostet 2 Leben. Geht ein Joker gerade nicht, kostet er nichts.
- Zwischen zwei Tipps derselben Person mindestens 150 ms (`ctx.now()`).
- **Punkte** über `ctx.score`. Koop/Meister: je aufgedecktem Feld 5 für den Ratenden; gelöst: alle Ratenden 40 + 5 je übrigem Leben + Serie (10 je Runde in Folge, höchstens 50). Meister: 8 je Niete, ungelöst zusätzlich 40. Duell: Sieger 100 + 5 je übrigem Leben + eigene Serie (20 je Sieg in Folge, höchstens 60); alle anderen 3 je offenem Feld.
- Nach `reveal` (7 s) geht es weiter. `weiter` von allen anwesenden Mitspielern (Bots drücken nach etwa 1 s) überspringt den Rest.
- Ausgelost werden erst ungespielte Wörter: `gefragt('galgen')` aus js/gefragt.js wie in js/schlecht/regeln.js.
- **Übergabe der Leitung:** Der neue Gastgeber spielt das Protokoll nach. Darum in regeln.js nur `Math.random`, `ctx.now()`, `ctx.phase`, `ctx.also`, niemals `Date.now`, `performance.now`, `setTimeout`, Datum oder Eingaben von woanders.

## Phasen
(`wort` →) `raten` → `reveal` → nächste Runde oder `ctx.finish()`.

## gameState = `view(pid)`
```
key 'g'+round      (je Runde gleich, die Ansicht bleibt stehen)
phase, round (ab 0), of, left, total, watch, mode, umlaut
slots[]            je Zeichen { c, fix, neu, um }  c: Zeichen oder null solange verdeckt; fix: Leerzeichen/Bindestrich (immer sichtbar);
                   neu: erst in reveal aufgedeckt (nicht erraten); um: bei sichtbarem Umlaut im Modus basis die Basis-Taste ('A'), sonst null
                   In 'wort' []. Der Meister sieht ab raten alles, Zuschauer sehen im Koop/Meister das gemeinsame Brett, im Duell nichts.
letters            Zahl der Buchstabenfelder
cat, hint          Kategoriename bzw. Hinweis oder null. Koop: cat immer, hint ab der Hälfte der Fehler. Meister: cat null außer bei Pool-Wort, hint sofort.
                   Duell mit Jokern: beide erst nach dem Joker tipp, ohne Joker: cat immer, hint nie. In reveal immer beide.
keys               { 'E':'hit', 'X':'miss', 'Q':'dim' }  (dim: abgedunkelt, nicht mehr wählbar) mein bzw. das gemeinsame Brett
misses, max        mein bzw. gemeinsamer Stand
can                darf ich gerade raten?
master             bin ich der Meister? masterId, masterName oder null
word               Lösung: nur für den Meister ab raten und für alle in reveal, sonst null
combo              Treffer in Folge (Duell: meine, sonst gemeinsame)
streak             gelöste Runden in Folge (Duell: meine Siege, sonst gemeinsam), in reveal schon mitgezählt
trap               auf mir liegt eine Falle
jokers             null oder { left, used: [Sorten] }
last               letzter Zug auf meinem bzw. dem gemeinsamen Brett: { n, id, name, me, l, ok, slots:[Index], lost } oder null; n zählt hoch
jokerLast          letzter Joker, für alle: { n, id, name, me, type, target (id|null) } oder null
people[]           feste Reihenfolge { id, name, me, bot, open, misses, out, solved, master, total, ready }  total ändert sich erst mit reveal
result             nur in reveal: { solved, by (id des Lösers oder null), byName, win (bool: ich gehöre zu den Gewinnern), word, gains:[{id,gain}] }
```
Vor `reveal` darf keine `view` das Wort oder verdeckte Zeichen verraten.

## Nachrichten
`{ a:'wort', r, w, h }` · `{ a:'rate', r, l }` · `{ a:'joker', r, t }` · `{ a:'weiter', r }` (r = round). Alles andere ignorieren.

## eventBus = `standFuer(el, v)` aus js/galgen/ereignisse.js
`{ view, left(), on, emit, take, close }`. Vom Stand: `stand {view, old}` (immer zuerst) · `wort {mine}` · `runde {round,of}` · `treffer {l,id,me,slots,combo}` · `niete {l,id,me,lost,misses,max}` · `joker {id,me,type,target,name}` · `falle {}` (liegt auf mir) · `gegner {id,kind:'treffer'|'niete'|'raus'}` · `ergebnis {solved,by,byName,win,word,gains,streak}` · `punkte {id,me,gain}` · `sekunde {sec}` (5 bis 1) · `zeit {left,total}` · `ende` (alles aufräumen)
Von der Oberfläche: `ui:taste {l}` · `ui:joker {type}` · `ui:abschicken {}` · `ui:fehler {}`

## Module
- `wordPool.js`: `KATEGORIEN [[id, Name]]` (gaming, anime, getraenke, alltag, musik, filme, technik), `WOERTER [[katId, 'Wort in normaler Schreibweise', 'kurzer Hinweis']]`
- `regeln.js`: `create(ctx, settings) -> { act, changed, view }` · `bots.js`: `bot(v, mem, age, helpers, id) -> [Nachrichten]`
- `ansicht.js`: `createAnsicht(el, stand, send, ui)` · `buehne.js`: `createBuehne(box, stand)` · `juice.js`: `createJuice(el, stand)` · `ton.js`: `createTon(stand)`
- Aufruf je Runde neu in dieser Reihenfolge: Ansicht, Bühne, Juice, Ton (js/games/galgen.js). Beim Aufruf steht `stand.view` schon, das erste `stand`-Ereignis kommt gleich danach.

## Fester HTML-Vertrag
`.galgen` (Wurzel, `data-phase`, `data-mode`) enthält: `.galgen-kopf` (Runde, Serie, Uhr, Kategorie) · `.galgen-mitte` mit `.galgen-buehne` (bleibt leer und `position:relative`, Rolle 2 hängt ihr Canvas hinein; im Duell/Meister trotzdem da) und `.galgen-wort` mit `[data-slot="i"]` · `.galgen-hinweis` · `.galgen-joker` mit `[data-joker="sorte"]` · `.galgen-tasten` mit `button[data-taste="E"]` · `.galgen-wortfeld` (Eingabe des Meisters) · `.galgen-finale` (Lösung, Punkte, Knopf „Nächste Runde“, ersetzt in reveal die Tastatur). Rolle 2 animiert die Felder nur mit eigenen Klassen `galgen-fx-*`, `transform`, `filter` und schwebenden Elementen mit `pointer-events:none`. Spielerliste links: `#players [data-pid="<id>"]`.
Die Uhr steht im Spielfeld. Ton-Knopf, Pause, „In Discord teilen“ und Reaktionen gibt es schon in der Hülle, nicht noch einmal bauen.
