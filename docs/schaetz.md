# Schätz-Duell: Vertrag für alle vier Rollen

Alle schätzen geheim eine Zahl. Dann klappen die Tipps nacheinander auf, zuletzt erscheint die Antwort. Wer am nächsten dran ist, bekommt 100 Punkte. Spiel-ID `schaetz`, CSS-Präfix `schaetz-`, Tür Klassiker. Es gelten die Regeln aus [bauplan.md](bauplan.md) (nur eigene Dateien ändern, Geheimes nie in fremder `view`, kein Commit, Du-Form, keine Emojis als Symbole, Farben aus css/tokens.css, 360 px, `prefers-reduced-motion`).

## Dateien
| Rolle | Dateien (nur diese) |
| --- | --- |
| 1 Fragen und Regeln | `js/schaetz/fragen.js`, `js/schaetz/regeln.js`, `test/schaetz.mjs` |
| 2 Oberfläche | `js/schaetz/ansicht.js`, `css/games/schaetz.css` |
| 3 Raum, Bots, Abgleich | `js/games/schaetz.js`, `js/games/index.js`, `js/bots.js`, `js/host.js`, `js/app.js`, `css/shell.css`, `css/style.css`, `test/zeitraffer.mjs`, `test/schaetz-raum.mjs`, `README.md`, `docs/bauplan.md` |
| 4 Ton und Juice | `js/schaetz/ton.js`, `js/schaetz/juice.js`, `css/games/schaetz-juice.css` |
| Kai (fertig) | `js/schaetz/stand.js`, `docs/schaetz.md`, `index.html` |

Three-Dateien, andere Spiele und `js/sauger/ton.js` bleiben unangetastet. index.html bindet beide CSS-Dateien schon ein, `canvas-confetti` steht mit Prüfsumme in der importmap.

## Regeln
- Einstellungen: `topics` (multi), `count` 5/7/10 (7), `time` 15/25/40 s (25), `joker` 'an'/'aus' ('an'), `own` (eigene Fragen, `text:true, secret:true, max:1500, long:true, def:''`).
- Eigene Fragen: eine je Zeile oder mit `;` getrennt, `Frage = 42 km`. Zahl deutsch oder englisch (`1.234,5`, `1234.5`), Einheit frei und darf fehlen (höchstens 12 Zeichen). Unbrauchbares wird still übergangen. Eigene Fragen kommen zuerst dran, der Rest aus dem Pool. Der Schreiber kennt die Antworten, das ist gewollt.
- Ein Tipp je Frage und Person, danach gesperrt. Haben alle Anwesenden getippt, geht es sofort weiter.
- Nächster dran (kleinster Abstand, Gleichstand: alle) +100, exakt getroffen zusätzlich +50.
- Joker „×2“: einmal pro Spiel, wird mit dem Tipp abgeschickt. Als Nächster dran: Punkte dieser Runde mal 2. Sonst −50, aber nie unter 0 Punkte insgesamt.
- Ohne Tipp keine Punkte. Hat niemand getippt, wird nur die Antwort gezeigt.

## Phasen
`frage` (Zeitlimit) → `auf` (Tipps klappen nacheinander auf, aufsteigend nach Wert, je Schritt 550 bis 1300 ms, zusammen höchstens etwa 9 s) → `wahr` (Antwort, Punkte, Rangliste, etwa 7 s) → nächste Frage oder `ctx.finish()`. Hat niemand getippt, entfällt `auf`.

## gameState = `view(pid)`
```
key 'q'+n   (je Frage gleich, die Ansicht bleibt über alle Phasen stehen)
phase, n (ab 0), of, topic (Anzeigename), topicId, q (Text), unit ('' möglich)
left, total   ms der laufenden Phase
watch         bool, Zuschauer
mine          eigener Tipp oder null
joker         'frei' | 'gesetzt' (in dieser Frage) | 'weg' | 'aus' (abgeschaltet oder Zuschauer)
done, all     eingeloggt / Mitspieler
beat          Stil des Beats zur Musikfrage (js/schaetz/beat.js), sonst ''
step, steps   schon aufgeklappte / alle Karten (0 außerhalb von auf und wahr)
answer        Zahl, erst in 'wahr', sonst null
fact          kurzer Zusatz zur Antwort, erst in 'wahr', sonst ''
people[]      feste Reihenfolge wie ctx.online():
  id, name, me, done, open (Karte aufgeklappt), guess (erst wenn open, sonst null),
  joker (erst wenn open, sonst false), wild (Tipp extrem daneben, erst in 'wahr', sonst false),
  win, exact, worst (nur in 'wahr' true; worst = weitester Tipp, nur bei mindestens 2 verschiedenen Abständen, genau einer),
  gain (Punkte dieser Runde, darf negativ sein, erst in 'wahr', sonst 0), total (Gesamtpunkte; ändert sich erst mit 'wahr')
```
Zahlen zeigen: `show(zahl, unit)` aus `js/schaetz/fragen.js` (`1.234,5 km`; Einheit 'Jahr' = Jahreszahl ohne Tausenderpunkt und ohne Einheit). Eingabe lesen: `read(text) -> Zahl|null` ebendort (deutsch und englisch, Minus erlaubt, „1.234“ ist 1234).

## Nachricht an den Gastgeber
`{ a:'tipp', n, v, x }` mit `v` endliche Zahl, Betrag höchstens 1e15, `x` bool Joker. Alles andere ignoriert der Gastgeber.

## eventBus = `stand` aus js/schaetz/stand.js
`createStand(root, view)` → `{ view, left(), on(name, fn), emit(name, daten), take(view), close() }`. `ende` kommt, wenn die Fläche verschwindet: dort alles aufräumen (Zeitgeber, Töne, Tastatur, Ebenen).

Vom Stand: `stand {view, old}` (immer zuerst) · `frage {n,of}` · `getippt {id,me,done,all}` · `sekunde {sec}` (5 bis 1, nur Phase frage) · `zeit {left,total}` (alle 100 ms) · `buehne {of}` · `aufdecken {id,me,step,of,last,wild}` · `wahr {answer,winners[],worst,me:{win,exact,worst,gain}|null}` · `punkte {id,me,gain,exact,joker}` · `ende`

Von der Oberfläche: `ui:taste {}` (Ziffer am Nummernblock) · `ui:joker {on}` · `ui:tipp {v,x}` (eingeloggt, sofort beim Klick) · `ui:fehler {}` (Eingabe leer oder unlesbar)

## Module
- `fragen.js`: `TOPICS [[id, Name, Symbol]]`, `QUESTIONS [[topicId, Frage, Antwort, Einheit, Zusatz?, Beat?]]`, `parseOwn(text) -> [{q,answer,unit}]`, `show`, `read`
- `regeln.js`: `create(ctx, settings) -> { act, changed, view, botTip(pid) }`. `botTip(pid) -> { v, x, wait }` je Frage fest, Streuung passend zur Größenordnung; `v` null, wenn der Bot nicht tippt. Steht nie in einer `view`.
- `ansicht.js`: `createAnsicht(el, stand, send, ui)`, baut das HTML und hört auf `stand`
- `beat.js`: `makeBeat(stil, seed) -> { bpm, ms, notes }`, frei gewürfelt, keinem Song nachgebaut. `ui:beat` startet und stoppt ihn, ton.js meldet `beat {on, ms, stumm}` zurück
- `ton.js`: `createTon(stand)`; `juice.js`: `createJuice(el, stand)`
- `js/games/schaetz.js`: `mount(el, v, send, ui)` ruft der Reihe nach `createStand(el, v)`, `createAnsicht`, `createTon`, `createJuice` und liefert `{ update: v => stand.take(v) }`. app.js ruft `update` gleich nach `mount` auf.

## Fester HTML-Vertrag für den Juice
`.schaetz` (Wurzel im `el`), `.schaetz-box` (Schätz-Box), `.schaetz-los` (Einloggen-Knopf), `.schaetz-buehne`, `[data-karte="<id>"]` (Karte je Spieler auf der Bühne), `.schaetz-wahr` (Antwort). In der linken Spielerliste trägt jede Zeile `data-pid="<id>"` (`#players [data-pid]`, Rolle 3). Die Zeilen haben `overflow:hidden` und sortieren sich um: Schwebende Badges gehören in eine eigene feste Ebene. Am Handy quer ist die Liste ausgeblendet, dann an der Karte zeigen.
Der Kopfzeilen-Balken `.clock` ist für `.schaetz` ausgeblendet (Rolle 3), die Uhr steht im Spielfeld. Der Ton-Knopf in der Kopfzeile bleibt der einzige.
