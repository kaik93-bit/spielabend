# Keller-Claim: Vertrag für alle Rollen

Flächenspiel von oben auf einem 2D-Canvas: Lauf aus deiner Fläche, zieh eine Spur, komm zurück, und alles Umrundete gehört dir. Wer eine offene Spur kreuzt, wirft ihren Besitzer raus. Spiel-ID `claim`, CSS-Präfix `claim-`, Ereignis-Präfix `claim`, Tür Selfmade. Echte Mitspieler und KI-Gegner laufen in derselben Arena.
Zuerst lesen: `js/claim/basis.js` (Maße, Gitter, `lauf`, `packe`, Bus), `js/claim/spiel.js` (Zusammenbau und Reihenfolge), `css/tokens.css`, dann diese Seite.

## Regeln für diese Arbeit
- Nur die eigenen Dateien anlegen und ändern (Tabelle unten). Alle sechs arbeiten gleichzeitig im selben Ordner. Fremde Teile, die noch fehlen, in der eigenen Testseite nachahmen, nicht anlegen. Fehler in Kais Dateien im Bericht nennen, nicht ändern.
- Kein git, nichts löschen außer eigenen Testdateien, nichts installieren, herunterladen oder hochladen. Keine weiteren Agenten. Nur selbst gestartete Programme beenden.
- ES-Module ohne Build, keine neuen Bibliotheken, keine externen Bilder, Schriften oder Töne. Alles wird gezeichnet oder berechnet.
- Eigene Gestaltung: keine Namen, Logos oder Grafiken anderer Spiele oder Marken, auch nicht im Code oder Text.
- Oberfläche und Kommentare Deutsch, Du-Form, kurz, keine Gedankenstriche. Code knapp wie im Bestand (Muster: `js/pfand/`), keine Platzhalter, kein TODO. Text von Mitspielern nur über `html` aus `js/util.js`, `textContent` oder `fillText`.
- 60 Bilder je Sekunde bei 14 Figuren, vielen Spuren und Partikeln, scharf mit `devicePixelRatio`. Keine neuen Objekte je Bild in heißen Schleifen, Partikel aus einem festen Vorrat, kein `shadowBlur` und kein `filter` je Bild (Leuchten vorher in ein kleines Canvas zeichnen), nichts zeichnen, was außerhalb von `app.buehne.sicht` liegt.
- `app.calm` (reduzierte Bewegung): Wackeln, Einfrieren, Blitzen und Dauerpulsieren aus.
- `dispose()` räumt Zuhörer, Zeitgeber, Beobachter und DOM weg.
- Testen: Der Server läuft auf `http://127.0.0.1:8123` (nicht beenden, keinen neuen starten). Eigene Testseite `test/claim-<rolle>.html`. Bild mit Edge ohne Fenster: `"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --user-data-dir=<eigener Temp-Ordner> --window-size=1280,720 --virtual-time-budget=6000 --screenshot=<Temp-Datei> <Adresse>`, das Bild mit Read ansehen und nachbessern. Testseite und Temp-Ordner am Ende löschen. Jeder Testlauf höchstens eine Minute, unabhängige Läufe gleichzeitig in einem Aufruf.

## Spielregeln
- Runde Arena. Man läuft immer mit `R.tempo`, gelenkt wird stufenlos (`lauf` in basis.js). Am Rand gleitet man entlang.
- Verlässt der Kopf die eigene Fläche, entsteht eine Spur. Kommt er zurück, gehören die Spur (Breite `R.spur`) und alles, was Spur und eigene Fläche einschließen, ihm. Auch fremde Fläche wird dabei geklaut. Zellen außerhalb der Arena schließen nichts ein und gehören niemandem.
- Tod: Ein fremder Kopf kreuzt die eigene Spur (`spur`, Kill für ihn), man kreuzt die eigene Spur jenseits des jüngsten Stücks `R.eigene` (`selbst`), zwei Köpfe prallen zusammen (`kopf`: wer auf eigener Fläche steht, gewinnt den Kill; sonst fallen beide, und beide bekommen den Kill), oder die letzte eigene Zelle wird geklaut (`kessel`, Kill für den Dieb). Kreuzung heißt: Strecke des Kopfes in diesem Schritt gegen Spurstrecken mit Abstand unter etwa `R.spur / 2`, nichts darf durchrutschen. Mit `schutz` kann man nicht sterben und nicht durch Kopfstoß töten.
- Wer stirbt, dessen Fläche und Spur verschwinden. Wiedereinstieg nach `R.wieder` mit runder Startfläche an einer freien Stelle, weit weg von anderen Köpfen und Spuren.
- Krone: wer lebt und die größte Fläche hat.
- Modus `endlos`: läuft, bis der Gastgeber beendet. Punkte = bestes Leben: höchster Anteil × `jeProzent` + Kills × `jeKill`. Modus `showdown`: `R.showdown` lang, am Ende zählt die Fläche beim Abpfiff × `jeProzent` + alle Kills der Runde × `jeKill`. Danach Phase `ende` mit Ergebnis.

## Teile
Jeder Teil exportiert `createX(app[, ui])` (nicht async) und gibt ein Objekt mit beliebigen von `update(dt)`, `draw(c)` (Weltmaße, Kamera ist gesetzt), `oben(c)` (CSS-Pixel über allem), `dispose()` und den Funktionen unten zurück. `dt` in Sekunden, höchstens 0.05. Andere Teile immer mit `?.` aufrufen.

`app = { root, canvas, karte (Canvas der Minimap), hudRoot, bus, c (2D-Kontext), calm, halt(ms) friert das Bild kurz ein, game }`, dazu die Teile unter ihrem Namen: `abgleich, steuerung, buehne, speicher, flaechen, bild, juice, minimap, ton, hud`.

`game` (gameState, geschrieben von Rolle 2, `ziel` von Rolle 1, `leben.neuerRekord` von Rolle 3):
```
{ me (Raum-ID), nr (eigene Nummer im Gitter, 0 = keine), watch, host, solo, bereit (Stand ist da),
  phase: 'spiel'|'ende', modus: 'endlos'|'showdown', rest (ms bis Abpfiff, 0 = ohne Uhr),
  lage: 'start' (Overlay über laufender Arena) | 'spiel' | 'tot' (Game-Over-Karte) | 'zu' (schaut nur zu),
  leute: Map nr -> { nr, id, name, ki (bool: gehört nicht zum Raum), skin, variante, lebt, x, y, w,
           draussen, spur: [x, y, x, y, ...] geglättet und fortlaufend, letzter Punkt = Kopf,
           zellen, anteil (Prozent), kills, seit (game.zeit beim Einstieg), geschuetzt (bool) },
  gitter: Uint8Array(N * N) Besitzer je Zelle,
  rang: [nr, ...] Lebende nach Fläche absteigend, krone: nr oder 0,
  zeit (s, läuft mit dem Bild), ziel (Wunschwinkel des Spielers),
  leben: null | { max (höchster Anteil), kills, platz, leute, von (Name), grund, sekunden, neuerRekord } nach dem Tod für die Karte,
  ergebnis: null | [{ nr, id, name, ki, skin, variante, anteil, kills, punkte }] sortiert, in Phase 'ende' }
```

`bus` (eventBus):
| Ereignis | Inhalt | sendet |
| --- | --- | --- |
| `stand` | alles neu geladen, Gitter und Leute komplett anders | 2 |
| `da` | `{ nr, me, x, y }` steigt ein | 2 |
| `spur` | `{ nr, me }` verlässt die eigene Fläche | 2 |
| `land` | `{ nr, me, neu: Int32Array Zellen (aufsteigend), plus (Prozentpunkte), geklaut (Zahl der Zellen), x, y (Kopf), start: bool Startfläche }`, das Gitter ist schon geändert | 2 |
| `tot` | `{ nr, me, von (nr oder 0), vonMir, grund, x, y, skin, variante, name, alt: Int32Array Zellen seiner Fläche, spur: [...] }`, Gitter ist schon geleert | 2 |
| `krone` | `{ nr, me, alt }` | 2 |
| `lage` | `{ lage, alt }` | 2 |
| `runde` | neue Runde oder neuer Modus | 2 |
| `sekunde` | `{ sec }` 10 bis 1 vor dem Abpfiff | 2 |
| `ende` | `{ ergebnis }` | 2 |
| `frei` | `{ skin }` neuer Skin freigeschaltet, `rekord` `{ max }` | 3 |
| `ui:los` | `{ skin, name }`, `ui:modus` `{ modus }`, `ui:runde`, `ui:ende` (Siegerehrung), `ui:start` (zurück ins Start-Overlay) | 5 |
| `ui:klick` | `{ was: 'skin'\|'knopf'\|'zu', i }` nur für den Ton | 5 |

### 1 Engine und Fläche
- `js/claim/welt.js`: reine Simulation ohne Browser, benutzt vom Gastgeber (Rolle 2). `createWelt({ zufall = Math.random } = {})` liefert
  `gitter`, `leute` (Map nr -> `f = { nr, x, y, w, ziel, lebt, draussen, spur: [x,y,...], zellen, schutz (ms Rest) }`), `rein(nr, ort?) -> { f, neu, geklaut }` (neu = Zellen der Startfläche), `platz() -> [x, y]`, `raus(nr)` (Fläche und Spur weg), `lenke(nr, w)`, `anteil(nr)`, `besitzer(x, y)`, `schritt(dt) -> [ereignisse]` mit `{ art:'spur', nr }`, `{ art:'land', nr, neu: Int32Array aufsteigend, geklaut: [[nr, zahl], ...] }`, `{ art:'tot', nr, von, grund, x, y }` (`raus` ist dann schon passiert; Fläche war `alt: Int32Array`). Flächen füllen mit Flut von außen über wiederverwendete Puffer, unter 3 ms im schlimmsten Fall; ein ganzer Schritt mit 14 Leuten unter 1 ms im Schnitt.
- `js/claim/flaeche.js`: `createFlaechen(app)` mit `pfad(nr) -> Path2D | null` in Weltmaßen: Umriss aus dem Gitter, geglättet, ohne Treppen, mit Löchern (`evenodd`), Nachbarn ohne Spalt; `kasten(nr) -> [x0,y0,x1,y1]`; `pfadAus(zellen) -> Path2D` für Effekte. Neu berechnet wird nur bei `land`, `tot`, `stand` und nur, was sich geändert hat, höchstens etwa 2 ms je Bild.
- `js/claim/buehne.js`: `createBuehne(app)`: Größe und Schärfe des Canvas (ResizeObserver, `devicePixelRatio` höchstens 2, wird bei dauerhaft unter 45 Bildern selbst weniger), Kamera, Boden (dunkles, weiches Raster, runde Arena mit leuchtendem Rand, außerhalb dunkler). `beginn(c)`, `schluss(c)`, `sicht: [x0,y0,x1,y1]`, `kamera: { x, y, zoom (CSS-Pixel je Einheit) }`, `shake(n)` 0..1, `zuWelt(px, py)`, `zuBild(x, y)`. Kamera folgt der eigenen Figur mit leichtem Vorausblick, zoomt mit wachsender Fläche sanft heraus (Bildhöhe anfangs etwa 46 Einheiten, bei 40 % etwa 85); in `start` und `zu` folgt sie ruhig der Krone, in `tot` bleibt sie am Todesort und zoomt leicht heraus. Auf schmalen Bildschirmen zählt die kleinere Seite sinnvoll mit.
- `js/claim/steuerung.js`: `createSteuerung(app)`: Maus (Richtung vom Kopf zum Zeiger, ohne Klick), WASD und Pfeile (auch schräg), Touch (überall ziehen, Richtung vom Aufsetzpunkt, der Punkt wandert mit). Schreibt `game.ziel`. Zuletzt benutztes Gerät gilt. Tasten nie abfangen, wenn in ein Eingabefeld getippt wird.

### 2 Netz, Regeln, KI
- `js/games/claim.js`: Spielmodul nach dem Muster von `js/games/pfand.js` (ohne Lazy-Import geht auch, aber `spiel.js` erst beim Spielstart laden). `id:'claim'`, `name:'Keller-Claim'`, `group:'selfmade'`, `color: 1`, `min: 1`, `fit: true`, `fold: true`, `open: true`, `unit:'Punkte'`, `marks` (Anteil in Prozent), Einstellungen `modus` (Endlos, 2-Minuten-Showdown) und `ki` (0, 5, 9, Vorgabe 9), drei `steps` mit vorhandenen Symbolen aus `ICONS` in js/app.js.
- `js/claim/regeln.js`: `create(ctx, settings)` beim Gastgeber. Hält `createWelt()`, taktet mit `ctx.every(R.takt, …)` nach echter Uhr (Rückstand in gleichen Schritten aufholen, höchstens 0,5 s). KI-Leute haben IDs `k1`…, eigene lustige Kellernamen, füllen bis `ki` auf, zusammen mit dem Raum höchstens 14 Figuren. Testspieler des Raums (`ctx.isBot`) steuert auch die KI, sie steigen von selbst ein. Menschen steigen erst mit `los` ein. Jede Nachricht streng prüfen. Vergibt `skin`/`variante` so, dass keine zwei Figuren gleich aussehen: Wunsch des Menschen zuerst, KI nimmt freie Skins.
  Nachrichten der Spieler: `{ a:'sync' }` (auch Zuschauer, höchstens 1 je Sekunde), `{ a:'los', skin, name }`, `{ a:'w', w }` (höchstens 20 je Sekunde), `{ a:'start' }` zurück ins Overlay; nur Gastgeber: `{ a:'modus', m }` und `{ a:'runde' }` (Arena neu, Uhr neu; Lebende steigen gleich wieder ein), `{ a:'ende' }` (Punkte vergeben, `ctx.finish()`).
  Ereignisse: `claim-stand` (nur an den Fragenden: alles samt gepacktem Gitter), `claim` (Takt, 15 je Sekunde: flache Liste nr, x, y, w, draussen als kleine Ganzzahlen), `claim-land`, `claim-da`, `claim-tot`, `claim-krone`, `claim-runde`, `claim-ende`, `claim-weg` (Figur verlässt das Spiel).
  `view(pid)`: klein, ohne Gitter: `{ key:'raum', phase, modus, watch, me, host, solo, leute: [{ nr, id, name, ki, skin, variante, lebt, anteil, kills }] }`. `ctx.update()` höchstens einmal je Sekunde und bei Phasenwechsel. Showdown-Uhr über `ctx.phase`.
- `js/claim/bots.js`: `createBots(welt)`: Stile Jäger, Bauer, Schlaufuchs mit eigener Geduld, Reichweite, Vorsicht. Können: runde, abwechslungsreiche Schleifen ziehen, bei nahem Gegner umkehren, eigene Spur nicht kreuzen, offene Spuren in Reichweite abfangen, aber nur, wenn sie wahrscheinlich zuerst da sind, Kopfstößen ausweichen, Fläche klauen. Menschlich: Reaktionszeit und kleine Fehler, Neulinge nicht sofort jagen. Zusammen unter 1 ms je Schritt (nicht jeder denkt in jedem Schritt).
- `js/claim/abgleich.js`: `createAbgleich(app, view, send, ui)` mit `take(view)`, `event(ev)`, `update(dt)`. Schreibt `game`, sendet den Bus. Fremde Figuren werden etwa 100 ms versetzt weich dargestellt, die eigene sofort mit `lauf` vorausberechnet und unmerklich zum Gastgeber hin korrigiert, auch die eigene Spur. Nach langer Pause oder Tabwechsel neuer `sync`.
- `test/claim.mjs` (Welt, KI, Regeln: viele Zufallsspiele ohne Absturz, Summe der Zellen stimmt immer) und `test/claim-raum.mjs` (Muster `test/pfand-raum.mjs`), je unter 30 s.

### 3 Skins
`js/claim/skins.js`: `SKINS = [{ id, name, frei: bool, bedingung }]` mit mindestens 12 Skins: Neon-Orange, Toxic-Green, Cyber-Wolf, Piraten-Flagge, Energy-Dose, Galaxie, Schachbrett, Lava, Pixel-Geist, Gold-Krone (als letzter, gesperrt bis `R.goldAnteil` Prozent oder `R.goldKills` Kills in einem Leben) und weitere eigene. `VARIANTEN = 4`: Jeder Skin kommt in 4 deutlich verschiedenen Farbstimmungen, 0 = Original. Diese Datei muss auch ohne Browser ladbar sein (Rolle 2 braucht `SKINS.length` und `VARIANTEN`), also kein DOM auf Modulebene.
- `look(skin, variante) -> { farbe, hell, dunkel, spur }` (Hex, gemerkt), alle kräftig auf dunklem Boden und untereinander gut unterscheidbar.
- `muster(c, skin, variante) -> CanvasPattern` nahtlose Fläche, in Weltmaßen skaliert (per `setTransform`), dezent genug, dass man Figuren darauf gut sieht. Gemerkt, scharf bis Zoom 30.
- `kopf(c, skin, variante, { x, y, w, r, zeit, blinzeln })` zeichnet die Figur von oben in Weltmaßen, plastisch, mit Gesicht in Laufrichtung, aus einem gemerkten Vorabbild, damit es schnell ist.
- `spurStil(skin, variante) -> { farbe, rand, muster? }` für die Spur.
- `createSpeicher(app)`: `localStorage` `kellerkinder-claim`: `{ skin, frei: [ids], best: { anteil, kills }, name }`, alles beim Laden geprüft. `skin`, `setzeSkin(i)`, `name`, `setzeName(t)`, `istFrei(i)`, `best`. Hört auf `land`, `tot`, `ende`, schaltet frei (auch mitten im Leben) und sendet `frei` und `rekord`.

### 4 Bild und Game-Juice
- `js/claim/bild.js`: `createBild(app)`, `draw(c)`: alle Flächen mit weichem Schlagschatten und sichtbarer Kante nach unten (wie dicke Platten), Muster, feinem Glanz und hellem Rand oben; Spuren mit runden Enden, weicher Kante, leichtem Puls; Köpfe (Größe `R.kopf`, kleiner Einstiegs-Plopp, Schutz sichtbar) mit Schatten, Namen darüber (lesbar bei jedem Zoom) und Krone über dem Ersten.
- `js/claim/juice.js`: `createJuice(app)`: Einnehmen: Welle vom Kopf aus über die neue Fläche, Glühen am Rand, Partikel, kleiner Plopp, `+2,4 %`. Kill: Figur platzt in Dutzende Teile ihrer Farbe, ihre Fläche zerbröselt oder verblasst; bei eigenem Kill dazu `app.halt(40)`, `buehne.shake`, schwebendes `+1 KILL!`. Eigener Tod: kräftiger. Krone übernommen: kurzer goldener Glanz. Fernes nur sparsam.
- `js/claim/minimap.js`: `createMinimap(app)`: eigenes Canvas `.claim-karte`, rund, zeigt alle Flächen in Spielerfarbe, eigenen Punkt mit Richtung und die Krone. Fläche nur bei Änderung neu zeichnen (`ImageData`), Punkte etwa 20-mal je Sekunde. Unsichtbar im Start-Overlay.

### 5 HUD
`js/claim/hud.js`, `css/games/claim.css`: `createHud(app, ui)`. Die CSS-Datei legt auch Größe und Ort von `.claim` (Bühne: füllt `#stage` ganz, `container-type:size`, Muster `css/games/pfand.css`), `.claim-wait` (Ladehinweis), `.claim-bild` und `.claim-karte` (unten rechts) fest.
- Start-Overlay (`lage === 'start'`) aus Glas über der laufenden Arena: Name, Skin-Karussell mit großer, lebendiger Vorschau (Kopf, Spur, Fläche), gesperrte Skins mit Schloss und Bedingung, Modus-Wahl (nur Gastgeber, Gäste sehen den Modus), großer Knopf „SPIELEN“ (auch Enter und Leertaste), Tasten kurz erklärt.
- Im Spiel: oben links eigene Fläche in Prozent, Kills, Rekord; oben Mitte im Showdown die Uhr; oben rechts Top 5 mit Balken in Spielerfarbe, eigene Zeile dazu, wenn man nicht drin ist; kleine Meldungen („Du hast Rostlaube erwischt“). Gastgeber: kleines Menü mit „Neue Runde“ und „Siegerehrung“.
- Game-Over-Karte: Platz, höchster Anteil, Kills, wer es war, Rekord, neuer Skin, „Nochmal“ (Leertaste, erst nach `R.wieder`), „Skin wechseln“. Ergebnis nach dem Showdown mit Rangliste; Gastgeber: „Neue Runde“, „Siegerehrung“.
- Leertaste und Enter nie abfangen, wenn in ein Feld getippt wird. Alles passt ohne Scrollen von 360 × 560 bis 1920 × 1080, auch 740 × 300 quer. HUD nimmt beim Lenken keine Klicks weg (`pointer-events`). Zahlen nur bei Änderung ins DOM schreiben.

### 6 Ton
`js/claim/ton.js`: `createTon(app)`, Muster `js/pfand/ton.js` (nutzt `sound` aus `js/sauger/ton.js`, Schalter der Kopfzeile). Einnehmen: Plopp und Swoosh, Tonhöhe und Fülle nach `plus`. Kill: elektrischer Schnitt und Bass-Pop. Eigener Tod: tiefer Schlag mit Glitch. Krone und neuer Skin: Arpeggio. Dazu Einstieg, leises Zischen beim Verlassen der Fläche, letzte Sekunden, Abpfiff, Menüklicks. Ereignisse anderer Figuren nur in der Nähe, leiser und selten. Begrenzte Stimmen, `dispose()` stoppt alles.

## Dateien
| Rolle | Dateien |
| --- | --- |
| 1 Engine und Fläche | `js/claim/welt.js`, `flaeche.js`, `buehne.js`, `steuerung.js` |
| 2 Netz, Regeln, KI | `js/games/claim.js`, `js/claim/regeln.js`, `bots.js`, `abgleich.js`, `test/claim.mjs`, `test/claim-raum.mjs` |
| 3 Skins | `js/claim/skins.js` |
| 4 Bild und Juice | `js/claim/bild.js`, `juice.js`, `minimap.js` |
| 5 HUD | `js/claim/hud.js`, `css/games/claim.css` |
| 6 Ton | `js/claim/ton.js` |
| Kai | `basis.js`, `spiel.js`, Titelbild, Einbau in index.html, host.js, games/index.js, css/style.css, css/shell.css, zeitraffer.mjs, README |
