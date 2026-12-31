# Pfand-Chaos: Vertrag für alle Rollen

3D-Koop-Incremental: Eine Garage, ein Berg aus 1.000.000.000 leeren Energy-Dosen, alle räumen zusammen ab und kaufen vom Pfand immer größere Maschinen. Spiel-ID `pfand`, CSS-Präfix `pfand-`, Ereignis-Präfix `pfand`, Tür Selfmade.
Zuerst lesen: `js/pfand/zahlen.js` (alle Regeln, Preise, Formeln, Zahlenformat), `js/pfand/basis.js` (Lageplan `PLAN`, `DOSE`, `FARBEN`, `createBus`, `mix`, `naeher`), `js/pfand/spiel.js` (Zusammenbau), dann diese Seite.

## Regeln für diese Arbeit
- Nur die eigenen Dateien anlegen und ändern (Tabelle unten). Alle sechs arbeiten gleichzeitig im selben Ordner. Fremde Teile, die noch fehlen, in der eigenen Testseite nachahmen, nicht anlegen. Fehler in Kais Dateien im Bericht nennen, nicht ändern.
- Kein git, nichts löschen außer eigenen Testdateien, nichts installieren, herunterladen oder hochladen. Keine weiteren Agenten. Nur selbst gestartete Programme beenden.
- ES-Module ohne Build. Erlaubte Importe: `three`, `three/addons/loaders/GLTFLoader.js`, `three/addons/utils/BufferGeometryUtils.js` und Projektdateien. Keine externen Bilder, Schriften oder Töne.
- Keine echten Marken: keine Logos, Krallen, Bullen oder Namen echter Getränke, Automaten oder Fahrzeuge. Aufdruck nur Eigenes, z. B. „KELLER ENERGY“, „DEAZY“, „NACHTSCHICHT“.
- Oberfläche und Kommentare Deutsch, Du-Form, kurz, keine Gedankenstriche. Code knapp wie im Bestand, keine Platzhalter, kein TODO. Text von Mitspielern nur über `html` aus `js/util.js` oder `textContent`.
- Qualität: Der Nutzer will schöne, erkennbare 3D-Modelle statt nackter Würfel. Gerundete Kanten, Details, eigene Materialien, Leuchtteile. Größere Modelle in Blender bauen.
- 60 Bilder je Sekunde auf einem Mittelklasse-Laptop: keine neuen Objekte je Bild, InstancedMesh für alles Viele, EIN Schattenlicht und höchstens 5 Punkt-/Spotlichter in der ganzen Szene (alle gehören Rolle 1, sonst nur emissive), Texturen höchstens 1024 px, zusammen unter 200 Zeichenaufrufe und 700.000 Dreiecke.
- `app.calm` (reduzierte Bewegung): Wackeln, Blitzen und Dauerpulsieren aus.
- `dispose()` räumt alles weg: Geometrien, Materialien, Texturen, Zuhörer, Zeitgeber, DOM.
- Blender: `blender -b --factory-startup -P <skript> -- <ziel>`. Muster: `assets/quelle/sauger.py`. Ausgabe `.glb` ohne Draco/Meshopt, Texturen als WebP oder gar keine, je Datei höchstens 1,5 MB. Vorne ist in Three.js +Z. Bewegliche Teile als eigene, benannte Objekte mit passendem Drehpunkt.
- Testen: Server läuft auf `http://127.0.0.1:8123` (nicht beenden, keinen neuen starten). Eigene Testseite `test/pfand-<rolle>.html` mit der `importmap` aus `index.html`. Bild mit Edge ohne Fenster: `"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --enable-unsafe-swiftshader --user-data-dir=<eigener Temp-Ordner> --window-size=1280,720 --virtual-time-budget=8000 --screenshot=<Temp-Datei> <Adresse>`, das Bild mit Read ansehen und nachbessern. Testseite und Temp-Ordner am Ende löschen. Jeder Testlauf höchstens eine Minute, unabhängige Läufe gleichzeitig in einem Aufruf.

## Bauweise
Jeder Teil exportiert `createX(app[, ui])` (Szene, Berg, Maschinen, Team dürfen ein Promise liefern) und gibt `{ update(dt), dispose(), ... }` zurück. `dt` in Sekunden, höchstens 0.05.

`app = { root, bild, canvas, hudRoot, scene, camera, renderer, engine, bus, game, calm }` und nach dem Bau die Teile unter ihrem Namen (`app.berg`, `app.szene`, `app.maschinen`, `app.team`, `app.griff`, `app.juice`, `app.ton`, `app.hud`, `app.abgleich`). Andere Teile immer mit `?.` aufrufen.
- `root` = `.pfand`; darin `.pfand-bild` (3D-Fläche mit Canvas, dorthin auch schwebende Zahlen) und `.pfand-hud` (Rolle 5). Die Maße der Flächen legt `css/games/pfand.css` fest: Der Shop deckt das 3D-Bild nicht zu, der Canvas bekommt den Platz links daneben.
- `engine.shake(n)` wackelt (0.2 spürbar, 0.5 kräftig). `engine` stammt aus `js/farbe/engine.js`. Kamera steht fest wie in `PLAN.kamera`; Rolle 1 darf sie im `update` leicht mit der Maus schwenken und bei schmalem Bild weiter zurücksetzen.

`game` (gameState; in Klammern, wer schreibt):
```
{ me, watch, host, solo, phase: 'sammeln'|'fertig', leute (Zahl der Mitspieler)         (4)
  s: { geld, weg, dosen, up, runde, zeit }   letzter Stand vom Gastgeber, für die Formeln in zahlen.js (4)
  geld, weg: geglättete Werte für Anzeige und Berg, laufen je Bild weich weiter          (4)
  team: [{ id, name, fig, bot, dosen, griffe }]                                          (4)
  gold: null | { id, platz (Nummer in PLAN.gold), left ms }                              (4)
  fieber, happy: Restzeit in ms, 0 = aus                                                 (4)
  proSek: { dosen, geld }  tatsächliche Einnahmen, über 2 s gemittelt                     (4)
  combo: { n, mal, k: 1..0 Restzeit }  eigene Combo                                      (2)
}
```

`bus` (eventBus). Orte als `[x,y,z]` in Weltkoordinaten:
| Ereignis | Inhalt | sendet |
| --- | --- | --- |
| `griff` | `{ id, me, dosen, geld, n, mal, sack, von:[x,y,z] }` jemand greift zu; `sack` = Bonus-Ladung. Eigene sofort, fremde vom Netz (zusammengefasst, höchstens 5 je Sekunde und Person) | 2 (eigene), 4 (fremde) |
| `einwurf` | `{ id, me, dosen, geld, n, mal, automat: 0\|1, sack }` Ladung kommt am Automaten an | 2 |
| `combo` | `{ n, mal, max: bool }`, `combo-weg` `{ n }` | 2 |
| `fuhre` | `{ key, dosen, geld }` Laubbläser, Radlader oder LKW hat seine Ladung | 4 |
| `maschine` | `{ key, was }` Zeitpunkt in der Animation, für Ton und Funken: `stampf`, `schaufel`, `kippen`, `hupe`, `ankunft`, `abfahrt`, `puste`; mit `pos` | 3 |
| `kauf` | `{ key, by, me, stufe, neu: bool (Stufe 1), meile: bool }` | 4 |
| `gold` | `{ id, platz, ms }` erscheint, `gold-weg` `{ id }` verpasst | 4 |
| `fieber` | `{ by, me, ms }` beginnt, `fieber-ende` | 4 |
| `happy` | `{ ms }` beginnt, `happy-ende` | 4 |
| `berg` | `{ k }` Berg ist um mindestens 1 % der Höhe geschrumpft | 1 |
| `fertig` | Berg ist weg, `lieferung` `{ runde, by }` neuer Berg kommt, `neu` Spielstand zurückgesetzt | 4 |
| `ui:kauf` | `{ key }` Knopf im Shop, `ui:lieferung`, `ui:neu`, `ui:ende`, `ui:gold` `{ id }` (2) | 5 |
| `nein` | `{ key }` Geld reicht nicht | 5 |

Öffentliche Zusatzfunktionen:
- `app.szene.schlitz(nr) -> [x,y,z]` Weltort des Einwurfs, `app.szene.piep(nr)` lässt die Anzeige aufleuchten, `app.szene.anzeige(nr, text)`. Der zweite Automat ist unsichtbar bis `up.automat >= 1`.
- `app.berg.punkt(zufall) -> [x,y,z]` Ort auf der sichtbaren Oberfläche vorne, `app.berg.rutsch(ort, staerke 0..1)` lässt dort Dosen kullern, `app.berg.hoehe(x, z)`.
- `js/pfand/dose.js` (Rolle 1): `dosenGeo(fein)` geteilte Geometrie (`fein` für Nahes, sonst wenige Dreiecke), `dosenMat()` geteiltes Material mit Instanzfarben, `goldMat()`, `freeDosen()`. Rollen 2 und 3 nutzen das für fliegende und rollende Dosen.
- `app.team.hand(id) -> [x,y,z]` Hand der Figur, `app.team.greif(id)` spielt die Greif-Bewegung.

## Netz (Rolle 4)
Der Gastgeber hält den Stand (`js/pfand/regeln.js`), Takt 200 ms über `ctx.every`. Spieler schicken:
`{ a:'griff', n, c }` gesammelte Griffe seit dem letzten Mal (höchstens alle 150 ms, der Gastgeber prüft das Tempo gegen `griffMs`; `c` = eigener Combo-Zähler, kann die Combo beim Gastgeber nur senken), `{ a:'gold', id }`, `{ a:'kauf', k }`, nur Gastgeber: `{ a:'lieferung' }`, `{ a:'neu' }`, `{ a:'ende' }` (Feierabend mit Siegerehrung).
Ereignisse vom Gastgeber beginnen mit `pfand`: `pfand` (Takt: Geld, weg, Griffe der letzten 200 ms), `pfand-kauf`, `pfand-fuhre`, `pfand-gold`, `pfand-gold-weg`, `pfand-fieber`, `pfand-happy`, `pfand-fertig`, `pfand-lieferung`, `pfand-neu`.
`view(pid)`: `{ key:'raum', phase, watch, me, host, solo, leute, s, team, gold, fieber, happy }` (Zeiten als Restzeit in ms).
Geld je Dose = `wert(s)` × `FIEBER` × `HAPPY`, soweit aktiv. Dosen je Griff = `griff(s)` × `comboMal` × `team(leute)`, jeder 5. Griff zusätzlich `sackMal`-fach. Mehr als im Berg liegt, kann niemand holen. Bei `weg >= BERG`: Phase `fertig`, danach `lieferung`: `runde + 1`, Geld und Upgrades weg.

## Dateien
| Rolle | Dateien | Exporte |
| --- | --- | --- |
| 1 Engine und Berg | `js/pfand/szene.js`, `berg.js`, `dose.js`, `assets/quelle/pfand-garage.py`, `assets/pfand/garage.glb` | `createSzene(app)`, `createBerg(app)` |
| 2 Gameplay und Juice | `js/pfand/griff.js`, `juice.js`, `css/games/pfand-juice.css` | `createGriff(app)` mit `los()`, `createJuice(app)` |
| 3 Maschinen | `js/pfand/maschinen.js`, `assets/quelle/pfand-maschinen.py`, `assets/pfand/maschinen.glb` | `createMaschinen(app)` |
| 4 Netz, Bots, Team | `js/games/pfand.js`, `js/pfand/regeln.js`, `abgleich.js`, `team.js`, `test/pfand.mjs`, `test/pfand-raum.mjs` | Spielmodul; `create(ctx, settings)`; `createAbgleich(app, view, send, ui)` mit `take(view)`, `event(ev)`; `createTeam(app, ui)` |
| 5 HUD und Shop | `js/pfand/hud.js`, `css/games/pfand.css` | `createHud(app, ui)` |
| 6 Ton | `js/pfand/ton.js` | `createTon(app)` |
| Kai | `zahlen.js`, `basis.js`, `spiel.js`, Titelbild, Einbau in index.html, app.js, host.js, games/index.js, css/style.css, css/shell.css | |
