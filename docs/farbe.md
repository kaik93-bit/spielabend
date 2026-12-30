# Keller-Farbchaos: Schnittstelle für alle Rollen

Paintball in Ego-Sicht für den Kellerkinder-Raum. Jeder gegen jeden, 90 Sekunden. Spiel-ID `farbe`, CSS-Präfix `farbe-`, Tür Selfmade.
Zuerst lesen: `js/farbe/basis.js` (Regeln `R`, `PALETTE`, `createBus`, `aim`, `chance`, `castArena`, `traceShot`, `ballAt`, `hitsBody`, `paintField`, `cellsAt`), dann diese Seite. Projektregeln: Abschnitt „Regeln für alle“ in `docs/bauplan.md`.

## Regeln für diese Arbeit
- Nur die eigenen Dateien anlegen und ändern (Tabelle unten). Alle acht arbeiten gleichzeitig im selben Ordner. Fremde Dateien, die noch fehlen, selbst in der eigenen Testseite nachahmen, nicht anlegen. Fällt in `basis.js` ein Fehler auf: im Bericht nennen.
- Kein git, nichts löschen außer eigenen Testdateien, nichts installieren, nichts herunterladen, nichts hochladen. Keine weiteren Agenten starten.
- ES-Module ohne Build. Erlaubte Importe: `three`, `three/addons/loaders/GLTFLoader.js`, Projektdateien. Keine anderen Addons, keine Bibliotheken, keine externen Bilder oder Töne.
- Oberfläche und Kommentare Deutsch, Du-Form, kurz. Code knapp wie im Bestand, keine Platzhalter und kein TODO. Alles Text von Mitspielern nur über `html` aus `js/util.js` oder `textContent`.
- `prefers-reduced-motion`: Wackeln, Blitzen und Kopfwippen aus.
- 60 Bilder je Sekunde auf einem Mittelklasse-Laptop: keine neuen Objekte je Bild in Schleifen, InstancedMesh für alles Viele, höchstens 6 Punktlichter in der ganzen Szene und EIN Schattenlicht (gehört Rolle 2), Texturen höchstens 1024 px.
- `dispose()` räumt alles weg: Geometrien, Materialien, Texturen, Zuhörer, DOM.
- Testen: Server läuft auf `http://127.0.0.1:8123` (nicht beenden, keinen neuen starten). Eigene Testseite `test/farbe-<rolle>.html` mit der `importmap` aus `index.html`. Bilder mit Edge ohne Fenster: `"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --enable-unsafe-swiftshader --user-data-dir=<eigener Temp-Ordner> --window-size=1280,720 --virtual-time-budget=8000 --screenshot=<Temp-Datei> <Adresse>`, danach das Bild mit Read ansehen und nachbessern. Testseite am Ende löschen. Jeder Testlauf unter einer Minute.

## Bauweise
Jeder Teil exportiert `createX(app)` und liefert `{ update(dt), dispose(), ... }`. `dt` in Sekunden, höchstens 0.05. `js/farbe/spiel.js` (Kai) baut `app`, ruft alles in fester Reihenfolge auf und verbindet es:

`app = { root, canvas, scene, camera, renderer, bus, game, arena, engine, calm }`
- `root`: Element `.farbe` (position:relative, füllt die Spielfläche), `canvas` liegt darin
- `camera`: PerspectiveCamera, in `scene` eingehängt (Kinder der Kamera werden gezeichnet, dort hängt der Blaster)
- `calm`: true bei reduzierter Bewegung

`game` (gameState, von allen lesbar; in Klammern, wer schreibt):
```
{ phase: 'bereit'|'spiel'|'ende', paused, left (ms), total (ms)        (Abgleich, 5)
  me: eigene ID, watch: bool, solo: bool (kein anderer Mensch dabei)   (5)
  ready: [IDs, die schon „Spielen“ gedrückt haben]                     (5)
  players: Map id -> Spieler, painted: 0..100 gefärbte Fläche gesamt   (5)
  locked: Maus gefangen oder Touch-Spiel aktiv                         (3)
  input: { x, z (-1..1, z=-1 vorwärts), fire: bool, reload: bool }     (3)
  dash: 0..1 (1 = bereit)                                             (3)
  ammo: { n, max, reloading: bool, k: 0..1 Fortschritt Nachladen }     (4)
}
Spieler = { id, name, fig, color: '#rrggbb', colorNo, bot, me, pos: {x,y,z} Füße, vel: {x,y,z}, yaw, pitch,
  hp: 0..100, alive, away (pausiert, unsichtbar), protect: bool, onGround, dashing,
  score, hits, kos, deaths, area (Prozent der ganzen Fläche in seiner Farbe) }
```
Eigener Spieler: `pos, vel, yaw, pitch, onGround, dashing` schreibt Rolle 3, alle anderen Rolle 5 (geglättet).

`bus` (eventBus), Name und Inhalt. Vektoren als Array `[x,y,z]`:
| Ereignis | Inhalt | sendet |
| --- | --- | --- |
| `shot` | `{ id, by, o, d, color, mine }` Kugel fliegt los (eigene sofort, fremde vom Netz) | 4 (eigene), 5 (fremde) |
| `impact` | `{ id, by, p, n, color, kind, mine, hit }` Kugel platzt an der Arena; `hit` = Treffer aus `traceShot` | 4 |
| `claim` | `{ shot, to, p }` meine Kugel berührt einen Gegner, der Gastgeber soll es prüfen | 4 |
| `hit` | `{ shot, by, to, p, hp, color, mine, me }` bestätigt; `mine` = ich habe getroffen, `me` = ich wurde getroffen | 5 |
| `ko` | `{ by, to, mine, me }` ausgeschaltet | 5 |
| `spawn` | `{ id, pos, yaw, me }` | 5 |
| `splats` | `{ list: [{ hit, color, id }] }` Kleckse von früher für Späteinsteiger | 5 |
| `dash`, `jump`, `land`, `step` | `{ id, me, pos }`, `land` mit `v` (Fallgeschwindigkeit) | 3 (eigene), 5 (nur `dash` fremder) |
| `reload` | `{ on: bool, ms }`, `empty` ohne Inhalt | 4 |
| `phase` | `{ phase, first }` | 5 |
| `tick` | `{ sec }` letzte 10 Sekunden je einmal | Kai |
| `end` | `{ list: [Spieler sortiert], winner: id, mine: bool }` | 5 |
| `lock` | `{ on }` Maus gefangen oder frei | 3 |
| `ui:play`, `ui:pause` | Knopf „Klicken zum Spielen“/„Weiter“ | 6 |
| `ui:color` | `{ no }` Farbwunsch (Nummer in PALETTE) | 6 |

Arena (`ARENA` in `arena.js`): `{ half: {x,z}, height, boxes: [{ min:[x,y,z], max:[x,y,z], kind, ...}], ramps: [{ min:[x,z], max:[x,z], axis:'x'|'z', from, to, kind }], spawns: [[x,z,yaw]] (mindestens 12), nodes: [[x,z]] Laufpunkte der Bots, lights }`. Reine Daten ohne Three.js, auch der Gastgeber rechnet damit. `ramps.from/to` = Höhe am kleinen/großen Ende der Achse, darunter ist alles massiv.

## Dateien
| Rolle | Dateien | Exporte |
| --- | --- | --- |
| 1 Engine | `js/farbe/engine.js`, `js/farbe/modelle.js`, `js/farbe/figuren.js` | `createEngine(root, canvas) -> { renderer, scene, camera, start(fn(dt)), stop(), resize(), shake(n), dispose() }`; `loadModel(name, build) -> Promise<Object3D>`, `MODELS`; `createFigures(app)` |
| 2 Arena | `js/farbe/arena.js`, `js/farbe/stoffe.js`, `js/farbe/kulisse.js` | `ARENA`; `stoff(name) -> MeshStandardMaterial` (geteilt), `freeStoffe()`; `createStage(app)` |
| 3 Steuerung | `js/farbe/koerper.js`, `js/farbe/steuerung.js` | `moveBody(arena, body, wish, dt)`; `createControls(app)` mit `lock()`, `unlock()`, `teleport(pos, yaw)` |
| 4 Farbe | `js/farbe/blaster.js`, `js/farbe/kugeln.js`, `js/farbe/kleckse.js` | `createBlaster(app)`, `buildBlaster(color) -> Group` (auch für die Figuren), `createBalls(app)`, `createSplats(app)` mit `clear()` |
| 5 Logik | `js/games/farbe.js`, `js/farbe/bots.js`, `js/farbe/abgleich.js`, `test/farbe.mjs` | Spielmodul; `createBots(arena)`; `createSync(app, view, send, ui)` mit `take(view)`, `event(ev)` |
| 6 HUD | `js/farbe/hud.js`, `css/games/farbe.css` | `createHud(app, ui)` |
| 7 Effekte | `js/farbe/effekte.js` | `createEffects(app)` |
| 8 Ton | `js/farbe/ton.js` | `createSound(app)` |
| Kai | `basis.js`, `spiel.js`, Einbau in index.html, app.js, host.js, games/index.js | |

`moveBody(arena, body, wish, dt)`: rein rechnerisch, auch für Bots beim Gastgeber. `body = { pos:{x,y,z}, vel:{x,y,z}, onGround, dashLeft (s) , dashDir:{x,z} }`, `wish = { x, z (Weltrichtung, Länge ≤ 1), jump: bool }`. Verändert `body` und liefert `{ landed: Fallgeschwindigkeit oder 0, jumped: bool }`. Kisten bis `R.step` Höhe werden hochgestiegen, an Kanten wird entlanggeglitten, bei großem dt wird in Schritte ≤ 1/60 s geteilt.

## Netz (Rolle 5)
Der Gastgeber hält den Stand. Spieler schicken über `send(m)`:
- `{ a:'pos', p:[x,y,z], v:[x,y,z], y, q, g, s }` alle `R.sendMs` (y = yaw, q = pitch, g = am Boden, s = Dash)
- `{ a:'shot', n, o, d }`, n läuft hoch; Kennung `id = '<Spieler>:<n>'`
- `{ a:'hit', s: Schuss, to, p }`, `{ a:'ready' }`, `{ a:'pause', on }`, `{ a:'color', no }`, `{ a:'sync' }`
Ereignisse vom Gastgeber beginnen mit `farbe`. Eingefärbt wird beim Gastgeber über `traceShot` + `cellsAt`; die Anzeige rechnet denselben Einschlag selbst aus.
