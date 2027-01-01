# Bauplan Kellerkinder

Statische Seite für GitHub Pages: reines HTML, CSS und ES-Module, kein Build, keine neuen Abhängigkeiten, keine Google Fonts, keine externen Bilder. Oberfläche auf Deutsch, Du-Form, kurze Sätze, keine Emojis als Symbole. Die Seite heißt jetzt **Kellerkinder** (vorher Spielabend). Thema: gemütlicher Hobbykeller am Abend.

Bestand verstehen: README.md, js/host.js (Gastgeber hält den Spielstand, jeder bekommt nur seine `view`), js/app.js, js/games/*.js.

## Regeln für alle
- Nur die eigenen Dateien ändern. Braucht es woanders etwas, im Abschlussbericht nennen.
- Kein git commit, push, checkout, stash, reset. Nichts löschen, was man nicht selbst angelegt hat. Keine Programme installieren, keine fremden Prozesse beenden.
- Alles, was von Mitspielern kommt, gilt als unsicher: Beim Gastgeber Typ, Bereich und Länge prüfen; in HTML nur über `html\`\`` aus js/util.js einsetzen.
- Geheimes (Lösungswort, Spion, richtige Antwort) darf nie in der `view` eines Spielers stehen, der es nicht wissen darf.
- Farben nur aus css/tokens.css (`--bg --panel --raise --raise-2 --field --text --dim --ink --lamp --sofa --blue --green --violet --red --mint --rose --glass --r --r-l --display`). Spielflächen liegen dunkel auf `--panel` mit Text in `--text`, Karten auf `--raise`; `--ink` nur auf `--lamp` und `--sofa`. Keine harten Ränder und Schatten. Kontrast mindestens 4,5:1.
- Muss bei 360px Breite ohne seitliches Scrollen gehen, Tippflächen mindestens 44px, Eingaben 16px Schrift, sichtbarer Fokus, `aria-pressed` als `String(bool)`. Bewegung aus bei `prefers-reduced-motion`.
- CSS-Klassen eines Spiels beginnen mit seinem Präfix (`malen-`, `stadt-`, `spion-`, `quiz-`), damit nichts kollidiert. Allgemein vorhanden sind: `.btn .btn.big .btn.quiet .row .center .inline .muted .seg`.
- Eigene Prüfung: eigenständig lauffähig testen, da andere gleichzeitig ändern. Bilder: Edge headless (`"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --screenshot=... --window-size=...` mit eigenem `--user-data-dir` im Temp-Ordner). Eigene Prüfskripte unter einer Minute halten.

## Schnittstellen

### Figur (js/figur.js)
`fig = { c, f, h, o, x }`, alles ganze Zahlen ab 0 (Farbe 12, Gesicht 8, Hut 8, Oberteil 6, Extra 5; Hut 0, Oberteil 0, Extra 0 = keins).
- `PARTS`: `[{ key:'c', label:'Farbe', names:[...] }, ...]` in der Reihenfolge c, f, h, o, x
- `cleanFig(any) -> fig` (immer gültig), `randomFig() -> fig`
- `figure(fig, { cls = '', crown = false } = {}) -> html-Raw` (SVG, viewBox `0 0 100 150`, `aria-hidden`; Krone ersetzt den Hut)
`js/util.js` behält `pawn()` vorerst für Altes.

### Spielerobjekt im `state.players`
`{ id, name, fig, color, score, wins, online, bot, crown, watch }`. `color` ist `fig.c`. `crown` = trägt gerade die Krone.

### state
Wie bisher, dazu `ranks` (siehe Rangliste) und `mayCrown` (bool: dieser Spieler darf die Krone tragen).
Nachrichten vom Spieler zum Gastgeber über `link.act`: `{ me:'fig', fig }`, `{ me:'crown', on }`.
`joinRoom`-hello: `{ t:'hello', token, name, fig, stats }`.

### Rangliste (js/rangliste.js), ohne Server
Jeder Browser speichert in localStorage unter `kellerkinder-rang` alle bekannten Einträge: `{ [pub]: { name, fig, sec, pts, lost, won, games, days } }`. `pub` ist die öffentliche ID des Spielers, abgeleitet aus einem geheimen, dauerhaften Schlüssel. Zähler wachsen nur, darum werden Listen durch Maximum je Feld zusammengeführt. Gastgeber und Gäste tauschen ihre Listen beim Beitritt und nach jedem Spiel aus.
- `myId()`, `loadRanks()`, `mergeRanks(incoming)`, `clearRanks()`, `top(ranks, 'sec'|'pts'|'lost', n)` -> sortierte Liste mit `pub`
- Ranghöchster (für die Krone) = Platz 1 bei `pts`. Bots zählen nie.

### Spiel-Modul
`export default { id, name, group:'klassiker'|'selfmade', color, min, desc, how, steps, settings, create(ctx, settings), mount(el, view, send, ui) }`

Freiwillig: `fit: true` (Spiel füllt genau ein Fenster ohne Scrollen, Gestaltung in `css/shell.css`; `ui.hud` und `ui.panel` sind dann Plätze in der Kopfzeile und unter der Spielerliste), `fold: true` (mit `fit`: linke Spalte mit Spielern und Chat ist per Knopf ganz einklappbar), `hurry(view)` (letzte 10 Sekunden ticken, eine Zahl als Ergebnis verkürzt das), `marks(view)` (Abzeichen in der Spielerliste: `{ id: [Text, Klasse, zweites Abzeichen] }`), `unit` (Wort hinter der Punktzahl).
- `steps`: genau drei Schritte `[[Symbol, Titel, Text], ...]` für die Spielauswahl, die Symbole stehen in `ICONS` in js/app.js. Farben: `.b-<id>` mit `--c` (Fläche) und `--g` (Licht) in css/style.css.
- `mount` gibt `{ update(view), event(ev) }` zurück. Neu aufgebaut wird bei geändertem `view.key`.
- `ui.fig(id, opts)` liefert die Figur eines Mitspielers als html-Raw, `ui.name(id)` seinen Namen. Dafür IDs in die `view` aufnehmen. Robust bleiben, falls `ui` fehlt: `ui?.fig(id)`.
- Einstellungen: `{ key,label,options:[[wert,text]],def }`, `{ key,label,text:true,def }` oder neu `{ key,label,multi:true,options:[[wert,text]],def:[werte] }` (Mehrfachauswahl, Wert ist ein Array).
- Zusätze für `text`: `max` (Höchstlänge, sonst 200), `long:true` (mehrzeiliges Feld, Enter macht eine neue Zeile), `hint` (kurzes Beispiel als Platzhalter), `secret:true` (Gäste erfahren nur, ob etwas gesetzt ist).
- Der Gastgeber prüft: `options`-Werte müssen vorkommen, `text` höchstens `max` oder 200 Zeichen (Zeilenumbrüche bleiben), `multi` nur bekannte Werte und mindestens einer.
- In der Spielerliste trägt jede Zeile `data-pid="<id>"` (`#players [data-pid]`), damit ein Spiel etwas an ihr zeigen kann.

### Zuschauer
`players[].watch` (bool). Wer mitten im Spiel dazukommt, schaut erst zu und kann mit `{ me:'watch', on:false }` einsteigen. In der Lobby kann jeder außer dem Gastgeber zwischen Mitspielen und Zuschauen wechseln (`{ me:'watch', on }`), im laufenden Spiel geht nur der Einstieg. `ctx.online()` enthält keine Zuschauer, ihre Spielaktionen verwirft der Gastgeber, für Mindestzahl, Podium und Rangliste zählen sie nicht. Zuschauer bekommen `view(pid)` wie Außenstehende: Jedes Spiel muss mit einer fremden `pid` klarkommen, ohne Geheimes zu verraten, und in der `view` `watch:true` liefern, wenn `pid` nicht mitspielt (`!ctx.online().includes(pid)`). Steigt jemand ein, ruft der Gastgeber `run.changed()` auf.

### Reaktionen
`{ me:'react', r }` mit r = 0..7, höchstens eine alle 700 ms je Person, auch für Zuschauer. Der Gastgeber schickt allen das Ereignis `{ k:'react', id, r }`; app.js zeigt sie kurz an der Figur in der Spielerliste. Hier sind Emojis gewollt: 😂 🔥 👏 😱 🤔 💀 ❤️ 🤡

### Abzeichen (js/abzeichen.js, Jane)
Werden nur aus den Zählern der Rangliste berechnet, nichts extra gespeichert. Dafür kommt der Zähler `days` dazu (Kalendertage mit mindestens einem Spiel, Ortszeit; das zuletzt gezählte Datum nur lokal merken). `badges(eintrag) -> [{ id, name, desc, got }]`, etwa 10 Stück, z. B. Erster Sieg, Zehn Abende dabei, Pechvogel, Punktejäger. Die Oberfläche zeigt sie neben der Rangliste, offene ausgegraut mit Bedingung.

### Gruppe Selfmade
Die Tür ist nur mit Kette und Schloss zu, solange kein Spiel mit `group:'selfmade'` eingetragen ist.

### Zusätze für lange Spiele
- `open:true`: Wer mitten im Spiel dazukommt, spielt sofort mit. `coop:true`: keine Siege und Niederlagen, das Podium zeigt den Fleißigsten.
- `ctx.every(ms, fn)`: Takt, der auch im Hintergrund-Tab läuft und am Spielende von selbst stoppt. Er schickt keine neue Ansicht, dafür `ctx.update()` rufen.
- `run.end()` (freiwillig) wird aufgerufen, wenn das Spiel endet oder abgebrochen wird, zum Beispiel zum Speichern.
- `ui.who(id)` liefert `{ name, fig }` als Rohdaten, `skin(fig, back)` aus js/figur.js die Bemalung für 3D-Figuren.

### Schätz-Duell
- Vertrag für Phasen, `view`, Nachrichten und Ereignisse steht in [schaetz.md](schaetz.md). Eintrag für den Raum: `js/games/schaetz.js`, alles andere in `js/schaetz/`.
- Testspieler holen sich Tipp und Bedenkzeit über `run.botTip(pid)`, das nie in einer `view` steht.

### Schlechte Antwort gewinnt
- Vertrag: [schlecht.md](schlecht.md). Nutzt `js/stand.js` (Stand und Ereignisbus), was neu ist, steht in `js/schlecht/ereignisse.js`.
- Testspieler liefert das Spielmodul selbst im Feld `bot(v, mem, age, helpers, id)`, js/bots.js ruft es auf.

### Staubsauger-Simulator (nicht in der Auswahl)
- Herausgenommen, die Dateien bleiben: `js/sauger/ton.js` und `assets/sauger/basis.glb` brauchen auch die anderen Spiele.
- `js/sauger/zahlen.js`: alle Regeln und Preise, rein rechnerisch. Zum Umbalancieren reicht diese Datei.
- `js/games/sauger.js`: Gastgeberlogik, prüft Reichweite, Größe und Preise. `js/sauger/spiel.js`: Bedienung. `js/sauger/welt.js`: 3D (Three.js, wird erst beim Spielstart geladen). `js/sauger/ton.js`: Töne.
- Wo etwas liegt, rechnet jeder Browser aus `thing(ort, platz, generation)` selbst aus. Übertragen werden nur die Generationen.
- Modelle neu bauen: `blender -b --factory-startup -P assets/quelle/sauger.py -- "<projekt>/assets/sauger"`
- Three.js steht in der `importmap` von index.html mit Prüfsummen. Bei einer neuen Version die Adressen und alle Prüfsummen ändern.

### Keller-Farbchaos
- Aufbau, Dateien und Netzereignisse stehen in [farbe.md](farbe.md). Regeln und Zahlen: `js/farbe/basis.js`. Gastgeberlogik: `js/games/farbe.js`.
- `fold: 'zu'` startet mit eingeklappter linker Spalte. `ctx.isBot(id)` und `ctx.fig(id)` gibt es für alle Spiele.
- Allein wartet das Spiel ohne Uhr auf „Spielen“, mit mehreren Menschen startet es spätestens nach `R.ready`.

### Pfand-Chaos (gerade nicht in der Auswahl)
- Aufbau, Dateien und Netzereignisse stehen in [pfand.md](pfand.md). Alle Preise und Formeln: `js/pfand/zahlen.js`, zum Umbalancieren reicht diese Datei. Gastgeberlogik: `js/pfand/regeln.js`.
- Modelle neu bauen: `assets/quelle/pfand-garage.py` und `assets/quelle/pfand-maschinen.py` mit Blender.

### Keller-Claim
- Aufbau, Dateien und Netzereignisse stehen in [claim.md](claim.md). Maße und Regeln: `js/claim/basis.js`. Simulation: `js/claim/welt.js`, Gastgeberlogik: `js/claim/regeln.js`, KI-Gegner: `js/claim/bots.js`.
- Die KI-Gegner gehören nicht zum Raum: Sie stehen nicht in der Spielerliste und zählen nirgends mit.

### Testspieler (js/bots.js)
Lesen dieselben `view`-Felder. Wer eine `view` ändert, hält vorhandene Feldnamen stabil und nennt neue Schritte, die ein Bot können muss, im Bericht. `node test/zeitraffer.mjs` spielt alles durch.

### localStorage
`kellerkinder-name`, `kellerkinder-fig`, `kellerkinder-key` (geheimer Schlüssel), `kellerkinder-rang`, `kellerkinder-sauger-1` bis `-3` (Spielstände), `kellerkinder-sauger-kopien` (Stände von Mitspielern), `kellerkinder-pfand-1` bis `-3` (Spielstände Pfand-Chaos), `kellerkinder-claim` (Skin, Freischaltungen und Rekord), `kellerkinder-ton`, `kellerkinder-spalte` (linke Spalte zu/auf), `kellerkinder-farbe-maus` (Maus-Tempo). Alte `spielabend-name` einmal übernehmen.

## Wer hat welche Dateien
| Wer | Dateien |
| --- | --- |
| Toby | js/figur.js, test/figuren.html |
| Timo | index.html, css/style.css, js/app.js, js/figurbau.js (Auswahlfenster) |
| Jane | js/host.js, js/net.js, js/rangliste.js, js/abzeichen.js, test/rangliste.mjs, test/zeitraffer.mjs |
| Kevin | js/games/malen.js, css/games/malen.css |
| Spiele-Entwickler | js/games/stadt.js, js/games/spion.js, css/games/stadt.css, css/games/spion.css |
| Anna | js/games/quiz.js, css/games/quiz.css, js/bots.js |
| Tim | js/games/fragen.js, js/games/woerter.js, README.md |
| Kai | css/tokens.css, js/util.js, js/games/index.js, assets/ |

`fragen.js` exportiert künftig `TOPICS = [['wissen','Allgemeinwissen'], ['gaming','Gaming'], ['film','Filme & Serien'], ['musik','Musik'], ['sport','Sport'], ['erde','Länder & Städte'], ['natur','Natur & Tiere'], ['technik','Technik & Internet']]` und `QUESTIONS = [[thema, Frage, richtig, falsch, falsch, falsch], ...]`.
