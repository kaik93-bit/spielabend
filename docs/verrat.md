# Keller-Verräter: Vertrag für alle Rollen

Verdeckte Rollen im Kellerbunker, von oben auf einem 2D-Canvas. Die Kellerkinder machen den Bunker startklar (Aufgaben), ein oder zwei Verräter stecken sie in Kartoffelsäcke. Spiel-ID `verrat`, CSS-Präfix `verrat-`, Tür Selfmade.
Zuerst lesen: `js/verrat/basis.js`, `karte.js`, `spiel.js` (Zusammenbau, `app`), `abgleich.js`, `regeln.js` (Gastgeber), `css/tokens.css`, dann diese Seite.

## Eigenes Spiel, kein Nachbau
Das Prinzip (verdeckte Rollen, Aufgaben, Abstimmung) gehört allen, das Aussehen machen wir selbst. Keine Anlehnung an bekannte Spiele dieser Art, auch nicht im Code oder Text:
- **Figuren:** unsere Kellerkinder wie in `js/figur.js`: Spielkegel aus Körper, runder Kopf, Gesicht mit Augen und Mund, dicker dunkler Rand. Keine Raumanzüge, keine Visiere, keine Bohnenform, keine Rucksäcke, keine Haustiere.
- **Ort und Stimmung:** ein warmer, verwinkelter Hobbykeller: Backstein, Beton, Holzregale, Kupferrohre, Glühbirnen, Petrol und Lampengelb. Kein Raumschiff, kein Weltall, keine Sterne.
- **Ausscheiden:** Der Verräter stülpt jemandem einen Kartoffelsack über, der zugebundene Sack bleibt liegen und zappelt. Kein Blut, keine Knochen, keine Messer.
- **Rauswurf:** mit dem Kohlenaufzug nach oben vor die Kellertür (siehe Rolle 5). Kein Treiben durch leeren Raum.
- **Wörter:** Kellerkind, Verräter, einsacken, Sack, Kohlenluke, Glocke, Krisensitzung, Rauswurf, Kellergeist. Kein Englisch an Knöpfen. Aufgaben, Symbole und Töne selbst ausdenken.

## Regeln für diese Arbeit
- Nur die eigenen Dateien anlegen und ändern (Tabelle unten). Alle acht arbeiten gleichzeitig im selben Ordner, Platzhalter liegen schon da. Fremde Teile können noch leer sein: immer mit `?.` aufrufen. Fehler in Kais Dateien im Bericht nennen, nicht ändern.
- Kein git, nichts löschen außer eigenen Testdateien, nichts installieren, herunterladen oder hochladen. Keine weiteren Agenten. Nur selbst gestartete Programme beenden.
- ES-Module ohne Build, keine Bibliotheken, keine externen Bilder, Schriften oder Töne. Alles wird gezeichnet oder berechnet.
- Oberfläche und Kommentare Deutsch, Du-Form, kurz, keine Gedankenstriche. Code knapp wie im Bestand (Muster: `js/claim/`), keine Platzhalter, kein TODO. Text von Mitspielern nur über `html` aus `js/util.js`, `textContent` oder `fillText`.
- 60 Bilder je Sekunde, scharf mit `devicePixelRatio`. Keine neuen Objekte je Bild in heißen Schleifen, kein `shadowBlur` und kein `filter` je Bild (vorher in ein kleines Canvas zeichnen), nichts außerhalb von `app.buehne.sicht` zeichnen. DOM nur bei Änderung anfassen.
- `app.calm` (reduzierte Bewegung): Wackeln, Blitzen und Dauerpulsieren aus. `dispose()` räumt Zuhörer, Zeitgeber, Beobachter und DOM weg.
- Alles passt ohne Scrollen von 360 × 560 bis 1920 × 1080, auch 740 × 300 quer. Maße über Container-Einheiten (`.verrat` ist der Container). Knöpfe mindestens 44 px, mit Maus, Touch und Tastatur bedienbar.
- **Nichts verraten:** Anzeige und Ton dürfen nichts zeigen, was die eigene Figur nicht weiß. Der Gastgeber schickt nur Sichtbares, `rolle` ist sonst `null`. Ton läuft über Discord mit: nichts Rollenverräterisches laut abspielen.
- Testen: Server läuft auf `http://127.0.0.1:8123` (nicht beenden, keinen neuen starten; er verschluckt bei vielen gleichzeitigen Anfragen manchmal eine Datei, dann neu laden). Eigene Testseite `test/verrat-<rolle>.html`, die `spiel.js` oder den eigenen Teil mit nachgebautem `app` startet. Echten Gastgeber ohne Netz bekommt man mit `create(ctx, settings)` aus regeln.js und einem kleinen `ctx` (`now, online, isOnline, name, isBot, fig, hostId, every, phase, left, update, to, emit, score, finish`). Bild mit Edge ohne Fenster: `"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --user-data-dir=<eigener Temp-Ordner> --window-size=1280,720 --virtual-time-budget=6000 --screenshot=<Temp-Datei> <Adresse>`, das Bild mit Read ansehen und nachbessern. Testseite und Temp-Ordner am Ende löschen. Jeder Testlauf höchstens eine Minute.
- Bericht am Ende: höchstens 15 Zeilen, was fertig ist, was geprüft ist, was nicht, Wünsche an andere Rollen.

## Ablauf (Phasen, nur der Gastgeber schaltet weiter)
`lobby` (frei herumlaufen, Aussehen und Regeln wählen, Gastgeber drückt „Spiel starten“) → `rollen` (5 s, jeder erfährt seine Rolle) → `spiel` → `alarm` (3,6 s, wer ruft und warum) → `sitzung` (erst `redenRest` nur reden, dann abstimmen) → `ergebnis` (5 s, wer wen gewählt hat) → `rauswurf` (7,5 s) → `spiel` oder `ende` (Auflösung, „Nochmal“ oder „Zur Siegerehrung“).

## app und game
`app = { root, canvas, hudRoot, fensterRoot, szeneRoot, bus, c, calm, fenster, game }` plus alle Teile unter ihrem Namen. Jeder Teil exportiert `createX(app)` und gibt beliebige von `update(dt, real)`, `draw(c, dt)` (Weltmaße, Kamera gesetzt), `oben(c, dt)` (CSS-Pixel), `dispose()` zurück. `dt` in Sekunden, höchstens 0.05.

`app.fenster.auf(name, beimSchliessen, { frei })` liefert das leere `.verrat-fenster` (mittig, deckt die Bühne ab, `pointer-events` nur auf Kindern). Ein Fenster zur Zeit, `zu()` schließt. Bei jedem Phasenwechsel schließt es von selbst.

`app.game` (schreibt nur abgleich.js, `leute[nr].x/y/links/laeuft` der eigenen Figur schreibt Rolle 2):
```
{ me, nr (eigene Nummer, 0 = Zuschauer), watch, host, solo, paused, phase, rest (ms der Phase, zählt herunter), zeit (s), regeln: { verraeter, ki, aufgaben, abkling, stimmzeit },
  leute: Map nr -> { nr, id, name, ki, farbe (Index FARBEN), skin (Index SKINS), lebt (so weit man es weiß), rolle: 'kind'|'verraeter'|null, da, ich,
           x, y, links, laeuft, geist, sichtbar (gerade zu sehen), inLuke },
  ich: null | { rolle, lebt, aufgaben: [{ id (AUFGABEN), i (nächster Ort), fertig }], sackAb (ms), knopf, luke (id oder null), kamera },
  saecke: [{ id, nr, x, y }] sichtbare, kameras: null | [[{ nr, x, y, laeuft, links }], ...] je KAMERAS, kameraAn (jemand schaut zu, Lampe an den Kameras rot),
  fortschritt (0..1), glockeAb, sab: null | { art: 'strom'|'heizung', rest, ok: [bool] }, sabAb, tuerAb: { raum: ms }, zu: Set geschlossener Tür-ids,
  sitzung: null | { von, grund: 'glocke'|'fund', opfer, redenRest, gestimmt: [nr], meine: nr|0|null, ergebnis: null | [[wer, wen (0 = niemand)]], chat: [{ nr, t, geist }] },
  rauswurf: null | { nr (0 = niemand), grund: 'wahl'|'gleichstand'|'niemand', verraeter: bool, rest (verbliebene Verräter) },
  ende: null | { sieger: 'kinder'|'verraeter', grund: 'aufgaben'|'erwischt'|'ueberzahl'|'heizung', punkte: { nr: n } },
  nah: { nutzen: null | { typ: 'aufgabe'|'reparatur'|'kamera'|'glocke', ... }, melden: sackId|null, einsacken: nr|null, luke: id|null } }
```

Für Geister: `ich.spuk` (darf spuken), `ich.spukAb` (ms), `nah.tuer` (id oder null), `folge` (nr, der man zuschaut, 0 = niemand; schreibt steuerung.js). `ende.preise: [{ art, nr, zahl }]`, Texte in preise.js.

## bus
Spuk: `spuk` `{ art: 'licht'|'knarren', x, y, raum, tuer }`, nur wer es sehen oder hören kann. `ui:tat` kennt dazu `licht`, `knarren` und `folgen` `{ dir: 1|-1 } | { nr } | { aus: true }`.

| Ereignis | Inhalt | sendet |
| --- | --- | --- |
| `stand`, `phase` | erster Stand da; `{ phase, alt }` | Kai |
| `auf` | bitte Fenster öffnen: `{ typ:'aufgabe', s, art, schritt }` (Rolle 3), `{ typ:'reparatur', art, i }` und `{ typ:'sabotage' }` (Rolle 4), `{ typ:'kamera' }` (Rolle 1) | Kai |
| `fenster` | `{ name, auf: bool }` | Kai |
| `aufgabe` | `{ id, art }` eigene Aufgabe ganz fertig; `fortschritt` `{ wert }` | Kai |
| `sack` | `{ nr, von, x, y, ich (bin das Opfer), vonMir }` nur wenn sichtbar | Kai |
| `luke` | `{ id, rein, nr, ich }` nur wenn sichtbar | Kai |
| `sabotage` `{ art, an }`, `tuer` `{ zu }`, `stimme` `{ nr }`, `chat` `{ nr, t }`, `sekunde` `{ sec }` (10 bis 1 in der Sitzung), `ende`, `schritt` `{ nr, x, y, ich }` | | Kai |
| `klang` | `{ was }` Geräusch eines Fensters oder einer Szene. Werte: `klick, zupf, rast, piep, richtig, falsch, dose, hebel, rumpeln, laden, ring, fertig, tippen, stempel, aufzug, flackern, tuerauf, sturm` | 3, 4, 5, 7 |
| `ui:tat` | `{ was: 'nutzen'\|'melden'\|'einsacken'\|'luke'\|'sabotage', id? }` Aktionsknopf, `id` = angeklickter Sack | 2 (Tasten), 7 (Knöpfe) |
| `ui:sende` | Nachricht an den Gastgeber: `{a:'fertig',s}` Aufgabe an Station s gelöst, `{a:'repariere',i}`, `{a:'sabotage',art:'strom'\|'heizung'}`, `{a:'sabotage',art:'tueren',raum}`, `{a:'luke',id}` im Netz wechseln, `{a:'stimme',nr}` (0 = niemand), `{a:'sag',t}`, `{a:'farbe',i}`, `{a:'skin',i}`, `{a:'regel',r,v}`, `{a:'start'}`, `{a:'nochmal'}`, `{a:'ende'}` | 3 bis 7 |
| `aufgabe:schritt` | `{ art }` eine Station gelöst | 3 |

Ein Fenster für Aufgaben oder Reparatur muss mindestens `R.aufgabeMin` offen sein, sonst zählt `fertig` nicht.

## Rollen
### 1 Karte, Licht, Kamera
`karte.js` (Kacheln, Kollision, Sicht, Wege: die Exporte bleiben so, Maße und Möbel darfst du verfeinern, alles muss erreichbar bleiben), `buehne.js` (`createBuehne`: Größe, Schärfe höchstens 2 und Absenken unter 45 Bildern, weiche Kamera auf die eigene Figur, Bildhöhe etwa 15 Einheiten, schmale Bilder passend; `beginn(c)`, `schluss(c)`, `sicht`, `kamera {x,y,zoom}`, `w`, `h`, `shake(n)`, `zuBild(x, y)`, `zuWelt(px, py)`; Zuschauer und Geister ohne Figur folgen ruhig jemandem), `kulisse.js` (Boden je Raum, Wände mit sichtbarer Vorderkante, Möbel nach `MOEBEL`, Türen mit Auf- und Zugehen, Stationen mit Leuchten, wenn dort die eigene nächste Aufgabe ist, Kohlenluken, Stammtisch mit Messingglocke, Kameras, Raumnamen; Festes einmal in Kacheln vorgezeichnet; `malBoden(c, x0, y0, x1, y1)` für die Kamerabilder), `licht.js` (Dunkel außerhalb der Sicht: Sichtvieleck aus Strahlen gegen `blind()`, weicher Rand, Reichweite wie im Gastgeber, sanfter Übergang bei Stromausfall, aus für Geister, Zuschauer, Lobby und `ende`), `minimap.js` (kleine Karte oben rechts unter der Kopfzeile der Anzeige, Taste M oder Tippen öffnet sie groß über `app.fenster` mit `frei: true`: Räume, Namen, eigener Punkt, eigene offene Aufgaben, Sabotageort; nie andere Spieler), `kameras.js` (Fenster mit vier Röhrenbildern aus `game.kameras`, Streifen, Name, Lampe).
### 2 Bewegung und KI
`steuerung.js`: WASD, Pfeile, auch schräg; Touch-Stick links unten (erscheint beim Aufsetzen, auf Touchgeräten); bewegt die eigene Figur mit `bewege()` aus karte.js (Tempo `R.tempo`, Geist `R.geist`), setzt `x, y, links, laeuft`. Steht still bei offenem Fenster (außer `app.fenster.frei`), in Luken und in allen Phasen außer `lobby` und `spiel`. Tasten: E oder Leertaste nutzen, R melden, Q einsacken, F oder V Luke, Tab oder C Sabotage, Esc Fenster zu; in Luken Pfeile oder WASD wechseln zur Luke in dieser Richtung. Nie abfangen, wenn in ein Feld getippt wird. `bots.js`: `createBots(api)` mit `update(dt)`, `sichern()`, `laden(x)` (reines JSON). `api` siehe regeln.js: Bots handeln nur über `api.act(m, nachricht)` (auch `auf` und `fertig`) und `api.laufe`, und wissen nur, was `api.sieht(m)` je Bot gezeigt hat (Gedächtnis: wer wann wo mit wem). Kellerkinder: Aufgaben mit Wegen und Arbeitszeit, in Grüppchen oder allein, melden Säcke, reparieren Sabotage, drücken bei Verdacht die Glocke. Verräter: tun so als ob, sabotieren, schließen Türen, schlagen nur ohne Zeugen zu, fliehen durch Luken, melden manchmal selbst. Sitzung: kurze deutsche Hinweise mit Raum und Person, die zum Gesehenen passen (Verräter lügen), Reaktion auf Beschuldigungen, Stimmen nach Verdacht mit Streuung, versetzt in der Zeit. Kellergeister machen Aufgaben weiter. Zusammen unter 1 ms je Schritt (nicht jeder denkt jedes Mal, Wege nur bei neuem Ziel). Ziel: in Runden nur mit KI gewinnt jede Seite zwischen 35 und 65 Prozent.
### 3 Aufgaben
`aufgaben.js`, `js/verrat/aufgaben/*.js`, `css/games/verrat-aufgaben.css`. Hört auf `auf` mit `typ:'aufgabe'`, öffnet das passende Fenster, sendet nach Erfolg kurz „Geschafft“, dann `ui:sende {a:'fertig', s}` und schließt. Sechs Arten nach `ARTEN`: `kabel` (Lüsterklemme: vier Adern per Ziehen verbinden, auch mit Symbolen für Farbenblinde), `pfand` (Dosen, PET und Glas vom Band in die richtige Kiste ziehen), `pin` (Code steht auf einem schiefen Klebezettel, Tastenfeld, auch Tastatur), `takt` (drei Ringe im richtigen Moment anhalten), `muell` (Hebel ziehen und halten, bis der Schacht leer ist), `laden` (USB-Stick einstecken, Balken etwa 6 s mit lustigem Status; Schritt 0 Herunterladen, Schritt 1 Hochladen). Jede 4 bis 12 s, jedes Mal anders gewürfelt, Maus, Touch und Tastatur.
### 4 Sabotage, Einsacken, Regeltest
`sabotage.js`, `css/games/verrat-sabotage.css`: Sabotagefenster für Verräter (Schaltplan des Kellers: Strom, Heizung, Türen je Raum, Abklingzeiten, `frei: true`), Warnanzeige für alle (Heizung: Countdown, Ort, Richtungspfeil; Strom: Hinweis), Reparaturfenster `strom` (Sicherungen in Reihe umlegen) und `heizung` (Ventilrad drehen und halten). `effekte.js`: `createEffekte`: Partikel aus festem Vorrat, Sack über den Kopf (Staub, Schleife, Zappeln), liegende Säcke aus `game.saecke` in Farbe des Opfers, großes Bild, wenn es einen selbst trifft, Staub an Luken, Funken bei Stromausfall, Dampf bei Heizungsalarm, Jubel bei fertigen Aufgaben. `test/verrat.mjs`: Regeln mit simulierter Uhr (Muster `test/claim-raum.mjs`), viele Zufallsrunden, böswillige Nachrichten, Geheimhaltung der `view` und der Takte, Sieg auf allen vier Wegen, `save()` und Wiederherstellen in jeder Phase, unter 40 s.
### 5 Sitzung und Rauswurf
`sitzung.js`, `css/games/verrat-sitzung.css`: in `.verrat-szene` oder der Anzeige: `alarm` (Banner mit Glocke oder Sack, wer ruft), `sitzung` (Stammtisch: Karten aller Leute mit Figur, Farbe, Name, lebt oder nicht, hat gestimmt; Auswählen und Bestätigen, „Niemanden rauswerfen“, Uhr, Chat mit Schnellsätzen), `ergebnis` (Stimmen fallen nacheinander als Kronkorken auf die Karten). `rauswurf.js`: eigenes Canvas, 7,5 s: Der Gewählte sitzt schaukelnd im Korb des Kohlenaufzugs und fährt durch den gemauerten Schacht nach oben, flackernde Neonröhren, Rohre und Etagenschilder ziehen vorbei, Staub und Funken, oben geht die Klappe auf, Morgenlicht, er landet im Schneehaufen vor der Kellertür. Ein Pappschild zeigt Zeichen für Zeichen „<Name> war der Verräter.“ oder „<Name> war kein Verräter.“, bei zwei Verrätern „war ein Verräter“, darunter „Noch 1 Verräter im Keller.“ Ohne Rauswurf: Kamera schwenkt über den leeren Stammtisch, die Glocke schwingt aus, Schild „Niemand fliegt raus.“ mit Grund. Optionaler Videoplatz: `export const rauswurfVideo = { url: '' }`, geladenes Video liegt hinter dem Text, sonst und bei Fehler das Canvas. Zeit aus `game.rest`, damit alle dasselbe sehen.
### 6 Figuren und Skins
`skins.js`: `SKINS` (ohne Browser ladbar) mit `ohne` und mindestens 10 eigenen Kopfbedeckungen (Dosenhelm ohne echte Marke, Bauhelm, Krone, Piratenhut, Stirnband, Kopfhörer, Hörner, Partyhut, Lampenschirm, Kochtopf …), `malSkin(c, i, …)`. `figuren.js`: `malFigur(c, { farbe, skin, x, y, r, links, laeuft, zeit, geist, name, blick })` Figur schräg von oben in Weltmaßen (auch in anderen Canvas benutzbar), aus gemerkten Vorabbildern; `portrait(farbe, skin, px) -> HTMLCanvasElement` scharf für Karten; `createFiguren(app)`: alle sichtbaren Leute nach y sortiert, Watscheln beim Laufen, Atmen, Blinzeln, Glanz auf den Augen, Schatten, Namensschild (Verräter sehen die Namen ihrer Mitverräter rot), Kellergeister halb durchsichtig mit Bettlaken, kleiner Stapfstaub. `gemerkt`: `localStorage` `kellerkinder-verrat` `{ farbe, skin }`, geprüft beim Laden, Export `merke(was, i)` und `gemerkt()`; beim ersten `stand` in der Lobby sendet createFiguren den gemerkten Wunsch.
### 7 Anzeige und Lobby
`hud.js`, `css/games/verrat.css`. Lobby: Glasfläche über dem Keller mit Vorschau (`portrait`), 12 Farben, Skins, Regeln (Gastgeber stellt ein, Gäste sehen sie), Liste der Leute, Knopf „In Discord teilen“ (löst `#discord` der Kopfzeile aus, falls vorhanden), großer Knopf „SPIEL STARTEN“, einklappbar, damit man herumlaufen kann. `rollen`: eigene Rolle groß, Ziel in einem Satz, Mitverräter; nur auf dem eigenen Bildschirm. Spiel: oben links Aufgabenbalken und eigene Liste (einklappbar), unten rechts runde Aktionsknöpfe (Nutzen, Melden, Einsacken mit Abklingring, Luke, Sabotage), nur die passenden, mit Tastenhinweis, eigene Symbole; Kellergeist-Hinweis. `ende`: Sieger, Grund, alle Rollen aufgedeckt mit Punkten, „Nochmal spielen“ und „Zur Siegerehrung“ (Gastgeber), Gäste warten.
### 8 Ton und Titelbild
`ton.js`: Muster `js/claim/ton.js`, am Schalter der Kopfzeile. Schritte je nach Boden, Glocke und Krisenalarm, Aufgabentöne (`klang`), Erfolg, Sack (Stoff, Rumpeln), Luke, Sabotagewarnung, Türen, Tick in der Sitzung, Kellerbrummen, Aufzug (Kettenrasseln, tiefes Brummen, Rauschen, Flackern, Klappe, Plumps in den Schnee), Sieg und Niederlage. Fremdes nur in der Nähe und leise. Einsacken beim Verräter selbst nur ganz leise. Dazu das Titelbild `assets/teile/spiel-verrat.webp` mit Blender nach dem Muster der anderen Spielbilder: Funktion in `assets/quelle/teile.py` ergänzen (ein Kellerkind mit Kartoffelsack und Unschuldsblick, eigene Idee), nur dieses eine Bild rendern, 480 Pixel wie die anderen, unter 60 KB.

## Dateien
| Rolle | Dateien |
| --- | --- |
| 1 | `js/verrat/karte.js`, `buehne.js`, `kulisse.js`, `licht.js`, `minimap.js`, `kameras.js` |
| 2 | `js/verrat/steuerung.js`, `bots.js`, `test/verrat-bots.mjs` |
| 3 | `js/verrat/aufgaben.js`, `js/verrat/aufgaben/`, `css/games/verrat-aufgaben.css` |
| 4 | `js/verrat/sabotage.js`, `effekte.js`, `css/games/verrat-sabotage.css`, `test/verrat.mjs` |
| 5 | `js/verrat/sitzung.js`, `rauswurf.js`, `css/games/verrat-sitzung.css` |
| 6 | `js/verrat/skins.js`, `figuren.js` |
| 7 | `js/verrat/hud.js`, `css/games/verrat.css` |
| 8 | `js/verrat/ton.js`, `assets/teile/spiel-verrat.webp`, Ergänzung in `assets/quelle/teile.py` |
| Kai | `basis.js`, `regeln.js`, `abgleich.js`, `spiel.js`, `js/games/verrat.js`, Einbau, README |
