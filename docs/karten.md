# Keller-Karten: Vertrag für alle fünf Rollen

Schnelles Ablegespiel mit 108 Karten und fiesen Hausregeln. Spiel-ID `karten`, CSS-Präfix `karten-`, Tür Klassiker, 1 bis 12 Leute, KI füllt auf. Es gelten die Regeln aus [bauplan.md](bauplan.md). Vorbild für Aufbau und Stil ist der Keller-Galgen ([galgen.md](galgen.md), `js/galgen/`, `css/games/galgen*.css`). 100dvh, nie scrollen. Texte Deutsch, kurz, einfach.

**Eigenes Spiel, eigener Look:** Kein Name, Logo, Kartenbild oder Schriftzug eines fremden Kartenspiels, auch nicht in Code, Kommentaren oder Klassennamen. Insbesondere keine schräge weiße Ellipse auf den Karten. Der Ruf bei der letzten Karte heißt **„KELLER!“**.

## Dateien
| Rolle | Dateien (nur diese) |
| --- | --- |
| 1 Regeln | `js/karten/regeln.js`, `test/karten.mjs` |
| 2 KI und Raum | `js/karten/bots.js`, `test/karten-raum.mjs` |
| 3 Karten, Tisch-Effekte | `js/karten/karte.js`, `js/karten/tisch.js`, `js/karten/juice.js`, `css/games/karten-karte.css`, `css/games/karten-juice.css` |
| 4 Oberfläche | `js/karten/ansicht.js`, `css/games/karten.css` |
| 5 Ton | `js/karten/ton.js` |
| Kai | `js/karten/deck.js`, `js/karten/ereignisse.js`, `js/games/karten.js`, alles andere |

Braucht jemand eine Änderung außerhalb seiner Dateien: nicht selbst ändern, im Bericht nennen.

## Regeln
- Einstellungen: `stapeln` 1/0 (1), `siebennull` 1/0 (0), `dazwischen` 1/0 (1), `tisch` 0/4/5/6 (4), `rounds` 1/3/5 (3), `time` 10/15/25 s (15), `ruecken` keller/cyber/energie (keller). Ungültiges auf den Standard.
- **Sitze:** alle `ctx.online()` in ausgeloster Reihenfolge, dazu KI-Sitze (`ki1`, `ki2` ..., eigene Namen, zufällige Figur mit `cleanFig`/`randomFig`) bis `tisch`, mindestens 2 Sitze. Testspieler des Raums (`ctx.isBot`) spielt auch die Regel-Engine über bots.js. Wer geht, dessen Hand spielt die KI weiter; kommt er zurück, übernimmt er wieder. Wer neu dazukommt, sitzt ab der nächsten Runde am Tisch (bis dahin `watch` in der view). Ist kein Mensch mehr da: `ctx.finish()`.
- 7 Karten je Sitz, ab 10 Sitzen 5. Die erste Karte auf der Ablage ist eine Zahl. Je Runde beginnt der nächste Sitz.
- **Legen:** gleiche Farbe wie die aktive, gleicher Wert wie die oberste, oder Farbwahl/+4 (immer). Farbwahl und +4 brauchen eine Farbe.
- **Ziehen:** Wer dran ist, darf immer eine ziehen. Passt genau diese, darf er sie legen oder passen; passt sie nicht, ist der Nächste dran.
- **Strafe:** +2 und +4 treffen den Nächsten: Er zieht alles und setzt aus. Mit `stapeln` darf er stattdessen +2 auf +2 bzw. +4 auf +4 legen, die Zahl wächst; sonst drückt er Ziehen und bekommt alles. Ohne `stapeln` zieht er nach kurzer Pause von selbst.
- **Aussetzen** überspringt einen. **Richtungswechsel** dreht um, zu zweit wirkt er wie Aussetzen.
- **siebennull:** Bei 7 Hand mit einem gewählten Mitspieler tauschen, bei 0 wandern alle Hände in Spielrichtung. Nicht, wenn es die letzte Karte war.
- **dazwischen:** Wer eine exakt gleiche Karte hat (`gleich()` aus deck.js, also nur farbige), darf sie jederzeit außer der Reihe legen; danach geht es nach ihm weiter. Auch eine gleiche +2 während einer Strafe, wenn `stapeln` an ist (ohne `stapeln` bei offener Strafe nicht).
- **KELLER!:** Rufen darf man mit 2 Karten, wenn man dran ist und eine legen kann, und mit 1 Karte. Wer auf 1 Karte kommt, ohne gerufen zu haben, ist `offen`: Jeder andere kann ihn nach 900 ms Schonzeit erwischen, +2 Karten. Offen endet mit dem Ruf oder sobald der Sitz nach ihm seinen Zug beendet hat. Kommt man durch Tausch auf 1 Karte, gilt man als gerufen. Bekommt man wieder Karten, verfällt der Ruf.
- Zeit um: eine ziehen (bzw. die Strafe) und weiter; hat man schon gezogen: passen.
- Nachziehstapel leer: Ablage außer der obersten neu mischen. Ist gar nichts mehr da, zieht man eben weniger.
- **Ende:** Wer keine Karte mehr hat, gewinnt sofort (eine letzte +2/+4 zählt noch, der Nächste zieht vorher). Plätze nach Kartenpunkten auf der Hand (`punkte()`), bei Gleichstand gleicher Platz. Punkte über `ctx.score`: Sieger Summe aller fremden Kartenpunkte, höchstens 300, plus 50; Platz 2: 30; Platz 3: 15 (ab 4 Sitzen). KI-Sitze bekommen keine.
- Nach `ende` (15 s) weiter; `weiter` von allen anwesenden Menschen überspringt den Rest. Testspieler gelten als bereit.
- **Übergabe der Leitung:** Der neue Gastgeber spielt das Protokoll nach. In regeln.js und bots.js nur `Math.random`, `ctx.now()`, `ctx.phase`, `ctx.also`; niemals `Date.now`, `performance.now`, `setTimeout` oder Modul-Zustand, der das Spiel beeinflusst.

## Phasen
`geben` (1,8 s) → `zug` (je Zug neues Zeitlimit) → `ende` → nächste Runde oder `ctx.finish()`.

## gameState = `view(pid)`
```
key 'k'+round      (je Runde gleich, die Ansicht bleibt stehen)
phase, round (ab 0), of, left, total, watch
regeln             { stapeln, siebennull, dazwischen } bool
ruecken            'keller' | 'cyber' | 'energie'
zug                zählt bei jedem Zugbeginn hoch
dran (Sitz-id), ich (bool: ich bin dran), richtung 1 | -1
farbe              aktive Farbe
oben               Nummer der obersten Ablagekarte
ablage[]           die letzten höchstens 6, älteste zuerst: { k, f (gewählte Farbe bei Farbwahl/+4, sonst null), id }
stapel             Karten im Nachziehstapel
strafe, strafeArt  offene Strafe (0 = keine) und '+2' | '+4' | null
hand[]             meine Karten (Nummern) in Zugreihenfolge, Zuschauer []
spielbar[]         davon jetzt als mein Zug legbar
rein[]             davon jetzt dazwischenwerfbar
gezogen            gerade gezogene Karte, die ich noch legen darf, sonst null
kann               { ziehen, passen, rufen } bool
people[]           Sitzreihenfolge, fest: { id, name, me, ki (KI spielt den Sitz), fig, n (Kartenzahl), dran, gerufen, offen, fangbar (offen und Schonzeit vorbei), total, ready }
log[]              die letzten höchstens 24 öffentlichen Ereignisse { n (zählt hoch), t, ... }, siehe unten
ergebnis           nur in ende: { sieger, name, plaetze: [{ id, name, platz, n, punkte, gain, karten:[Nummern] }] } nach Platz
```
Fremde Handkarten und die Reihenfolge des Stapels dürfen in keiner view stehen (auch nicht gezogene Karten anderer). Zuschauer sehen alle Zahlen, keine Hand.

`log`-Einträge: `leg {id,k,f,rein}` · `zieh {id,z,grund:'zug'|'strafe'|'erwischt'|'zeit'}` · `aussetzen {id}` (wer aussetzt) · `dreh {r}` · `tausch {id,mit}` · `rotation {r}` · `ruf {id}` · `erwischt {id,von}` · `passt {id}` · `mischen {}`

## Nachrichten
`{ a:'leg', r, k, f?, z? }` (f Farbe bei Farbwahl/+4, z Sitz-id bei 7 mit siebennull; gilt auch fürs Dazwischenwerfen) · `{ a:'zieh', r, n }` · `{ a:'pass', r, n }` (n = zug) · `{ a:'ruf', r }` · `{ a:'fang', r, p }` · `{ a:'weiter', r }`. Alles andere ignorieren.

## eventBus = `standFuer(el, v)` aus js/karten/ereignisse.js
`{ view, left(), on, emit, take, close }`. Vom Stand: `vor {view}` (direkt bevor sich das Bild ändert; `stand.view` ist noch der alte) · `stand {view, old}` · `geben {round,of}` · alle `log`-Arten als eigenes Ereignis mit `me` (bei `zieh` zusätzlich `karten`: meine neuen Nummern) · `farbe {f}` · `strafe {n,vorher}` · `dran {id,me}` · `ergebnis {sieger,name,plaetze,me}` · `sekunde {sec}` (5 bis 1, in jedem Zug) · `zeit {left,total}` · `ende` (alles aufräumen)
Von der Oberfläche: `ui:legen {k}` · `ui:ziehen {}` · `ui:rufen {}` · `ui:fangen {id}` · `ui:sortieren {art}` · `ui:farbe {f}` · `ui:fehler {k}` (Karte passt nicht)

## Module
- `deck.js` (fertig): `FARBEN, FARBNAME, WERTE, ANZAHL, karteVon(k), gleich(a,b), punkte(k), kartenName(k), sortiert(hand, 'farbe'|'wert')`
- `regeln.js`: `create(ctx, settings) -> { act, changed, view }`
- `bots.js`: `plan(v) -> [{ key, ms, m }]`, v ist die view dieses Sitzes, m eine Nachricht, ms die Bedenkzeit. Die Engine ruft es nach jeder Änderung für jeden KI-Sitz auf, plant jeden `key` (eindeutig je Sitz und Runde, z. B. `zug 17`, `fang ki2 31`) nur einmal ein und schickt m danach durch `act`; Ungültiges verfällt dort. `ctx.phase` löscht alle Zeitgeber, darum merkt sich die Engine die Fälligkeit und plant Offenes danach neu ein.
- `karte.js` (cardRenderer): `karte(k, { farbe, cls }) -> html-Raw` (farbe: gewählte Farbe bei Farbwahl/+4 auf der Ablage), `ruecken(design, { cls }) -> html-Raw`. Wurzel `.karten-k`, füllt die Breite ihres Kastens, Seitenverhältnis 5:7, alles in `em`/`cqw` oder SVG, damit sie von 26 px bis 160 px Breite scharf ist.
- `tisch.js`: `farbrad(box) -> Promise<farbe|null>` (Farbwahl-Rad über `box`, null bei Abbruch; Klick, Touch, Tasten 1 bis 4, Esc) mit Abbruch über `farbrad.zu()`; `createRing(box) -> { richtung(r, sofort), farbe(f), close() }` (Pfeilring, füllt `box`)
- `ansicht.js`: `createAnsicht(el, stand, send, ui)` · `juice.js`: `createJuice(el, stand)` · `ton.js`: `createTon(stand)`
- Aufruf je Runde neu in dieser Reihenfolge: Ansicht, Juice, Ton. `stand.view` steht schon, das erste `stand`-Ereignis kommt gleich danach.

## Fester HTML-Vertrag
`.karten` (Wurzel, `position:relative`, `data-phase`, `data-farbe`) enthält: `.karten-gegner` mit je Gegner `[data-sitz="<id>"]` (Figur, Name, `.karten-faecher`, Zahl) · `.karten-mitte` mit `.karten-ring` (leer, die Ansicht ruft dort `createRing`), `[data-ort="stapel"]`, `[data-ort="ablage"]` (jede Karte darin `[data-ablage="<k>"]` mit `karte()`, Drehung und Versatz über `--dreh --x --y`, fest aus der Nummer berechnet), `.karten-strafe`, `.karten-farbe` · `.karten-ich` (`data-sitz` = meine id) mit `.karten-hand` (jede Karte `button[data-karte="<k>"]`), `.karten-ruf` (Knopf KELLER!), `.karten-sortieren` · `.karten-sieg` (Ergebnis). Rolle 3 verändert fremde Elemente nur mit eigenen Klassen `karten-fx-*` und fliegenden Kopien mit `pointer-events:none`; eine gerade fliegende Karte blendet sie am Ziel mit `karten-fx-weg` aus.
Uhr, Strafe und Ergebnis stehen im Spielfeld. Ton-Knopf, Pause, „In Discord teilen“, Reaktionen, Lobby mit Hausregel-Schaltern und Startknopf gibt es schon in der Hülle, nicht noch einmal bauen.
