# Kellerkinder

Partyspiele für die Discord-Runde, direkt im Browser. Ohne Anmeldung, ohne Installation, ohne eigenen Server.

**Hier spielen:** https://kaik93-bit.github.io/spielabend/

## So geht's

1. Namen eingeben und deine Figur zusammenstellen.
2. Raum öffnen und auf „In Discord teilen“ klicken (oder Link kopieren und selbst schicken). Kanal und Text stehen in `js/discord.js`.
3. Wer den Link öffnet, ist dabei (bis zu 12 Leute).
4. Der Gastgeber wählt das Spiel und startet.

## Die elf Spiele

| Spiel | Ab | Worum es geht |
| --- | --- | --- |
| Montagsmaler | 2 | Einer malt, alle anderen raten um die Wette |
| Stadt Land Fluss | 2 | Ein Buchstabe, eigene Kategorien, Antworten gemeinsam anzweifeln |
| Der Spion | 3 | Alle kennen das Wort, nur einer blufft. Geredet wird über Discord. Der Spion bekommt heimlich Tipps |
| Blitzquiz | 2 | Vier Antworten, eine stimmt, schnell sein lohnt sich |
| Schätz-Duell | 2 | Alle schätzen geheim eine Zahl, wer am nächsten liegt, punktet |
| Schlechte Antwort gewinnt | 3 | Zwei antworten auf dieselbe absurde Frage, der Rest stimmt ab |
| Keller-Galgen | 1 | Buchstaben raten, bevor die Stoffpuppe baumelt: zusammen, mit Wort-Meister oder im Duell |
| Keller-Karten | 1 | Karten loswerden, Strafen stapeln, „KELLER!“ rufen, KI füllt den Tisch auf |
| Keller-Farbchaos | 2 | 3D-Paintball: 90 Sekunden jeder gegen jeden, treffen und den Keller färben |
| Keller-Claim | 1 | Lauf Schleifen, nimm Fläche ein und kapp die Spuren der anderen, auch gegen KI |
| Keller-Verräter | 1 | Aufgaben erledigen, Verräter entlarven, auch gegen KI |

Die ersten acht sind die Klassiker, Keller-Farbchaos, Keller-Claim und Keller-Verräter stehen hinter der Tür „Selfmade“.

### Montagsmaler

Über 1800 Wörter in `js/games/woerter.js`. Wer malt, sucht sich eins von vier aus (einstellbar: 3, 4 oder 5).

- **Farben:** 32 Töne, dazu die letzten sechs als Schnellzugriff. Das große Farbfeld in der Leiste zeigt die aktive Farbe und öffnet die ganze Palette.
- **Pipette (I):** nimmt genau den Ton vom Blatt auf, auch gemischte vom Marker. **Fülleimer (F):** füllt geschlossene Flächen.
- Palette ändern: `PALETTE` in `js/games/malen.js`.

### Schätz-Duell

- **Ablauf:** Frage, alle tippen geheim eine Zahl, dann klappen die Tipps vom kleinsten zum größten auf, zum Schluss kommt die Antwort. Haben alle getippt, geht es sofort weiter.
- **Punkte:** Wer am nächsten dran ist, bekommt 100 (bei Gleichstand alle), genau getroffen gibt es 50 dazu. Ohne Tipp keine Punkte.
- **Joker ×2:** einmal pro Spiel, du schickst ihn mit deinem Tipp ab. Liegst du vorn, zählt die Runde doppelt, sonst kostet er 50 Punkte (nie unter 0). Der Gastgeber kann ihn abschalten.
- **Einstellungen:** Themen, 5, 7 oder 10 Fragen, 15, 25 oder 40 Sekunden.
- **Musik:** Bei Musikfragen gibt es den Knopf „Beat“. Er spielt ein paar Sekunden frei erfundene Musik zur Einstimmung, nur bei dir und nur mit eingeschaltetem Ton. Ein Hinweis auf die Antwort ist er nicht.
- **Eigene Fragen:** eine je Zeile oder mit `;` getrennt, hinter dem `=` die Zahl und wenn du willst die Einheit:

```
Wie weit ist es zum Mond? = 384400 km
In welchem Jahr kam Minecraft raus? = 2011 Jahr
```

  Sie kommen zuerst dran, der Rest aus dem Fragenvorrat. Mitspieler sehen sie nicht vorab, wer sie schreibt, kennt aber die Antworten. Die rund 1000 eingebauten Fragen stehen in `js/schaetz/fragen.js`.

### Schlechte Antwort gewinnt

- **Ablauf:** Immer zwei bekommen heimlich dieselbe absurde Frage. Danach stehen beide Antworten ohne Namen nebeneinander und alle anderen stimmen ab. Bei ungerader Spielerzahl schreibt einer zwei Antworten.
- **Punkte:** Prozent der Stimmen sind die Punkte, die Mehrheit bringt 50 dazu. Holt jemand alle Stimmen (mindestens zwei), gibt der Keller-Sweep noch 100. Kommt nur eine Antwort, gewinnt sie kampflos 100.
- **Einstellungen:** Themen, 2, 3 oder 5 Runden, 45, 60 oder 90 Sekunden zum Schreiben (20 zum Abstimmen), eigene Fragen (eine je Zeile). Eingebaute Fragen stehen in `js/schlecht/prompts.js`.

### Keller-Galgen
- Buchstaben raten, bevor die Stoffpuppe baumelt. Mit der Tastatur oder per Antippen. Runden dauern 45, 60 oder 90 Sekunden.
- **Koop-Runde:** Alle raten zusammen ein Wort, Fehler zählen gemeinsam. **Wort-Meister:** Reihum gibt einer ein eigenes Wort mit Hinweis ein, die anderen raten. **Sabotage-Duell:** Alle dasselbe Wort, jeder sein eigener Galgen, wer zuerst löst, punktet.
- Keller-Joker im Duell (abschaltbar, zwei je Runde): Buchstabe aufdecken, Kategorie-Tipp, Tasten abdunkeln, Falle für den Führenden (seine nächste Niete kostet zwei Leben).
- Umlaute: A öffnet auch Ä, oder eigene Tasten (Einstellung).
- Eigene Wörter: `js/galgen/wordPool.js`. Technik: [docs/galgen.md](docs/galgen.md).

### Keller-Karten
- 108 Karten in vier Farben. Leg gleiche Farbe oder gleichen Wert, wer zuerst keine Karte mehr hat, gewinnt. Mit der letzten Karte „KELLER!“ rufen, sonst können dich die anderen erwischen (zwei Strafkarten).
- **Hausregeln (je An/Aus):** Strafen stapeln (+2 auf +2, +4 auf +4), 7 tauscht und 0 dreht alle Hände, Dazwischenwerfen mit der exakt gleichen Karte.
- Einstellungen: KI füllt den Tisch auf 4, 5 oder 6, Runden, Zeit pro Zug, drei Kartenrücken. Wer geht, dessen Hand spielt die KI weiter.
- **Tasten:** Pfeile wählen, Enter legt, Z zieht, B behält, K ruft, S sortiert nach Farbe oder Wert.
- Technik: [docs/karten.md](docs/karten.md).

### Keller-Verräter
- Die Kellerkinder machen den Bunker mit kleinen Aufgaben startklar. Ein oder zwei Verräter stecken sie in Kartoffelsäcke, kriechen durch Kohlenluken, schalten den Strom ab, überdrehen die Heizung und schließen Türen.
- **Steuerung:** WASD oder Pfeiltasten, am Handy der Finger. E nutzen, R melden (oder den Sack anklicken), M Karte. Verräter: Q einsacken, F Luke, Tab Sabotage. Alles gibt es auch als Knopf.
- Wer einen Sack findet oder die Glocke am Stammtisch läutet, ruft die Krisensitzung ein: reden, dann abstimmen. Wer rausfliegt, fährt mit dem Kohlenaufzug nach oben. Kellergeister dürfen weiter Aufgaben machen, ab der nächsten Krisensitzung spuken (Q Licht, F Tür) und jemandem zuschauen (R oder Figur anklicken, R und T wechseln, Loslaufen löst es).
- Am Ende gibt es bis zu sechs Auszeichnungen, zum Beispiel „Größter Lügner“. Texte und Regeln: `js/verrat/preise.js`.
- KI-Mitspieler füllen auf (mindestens vier Leute), damit kann man auch allein testen. Wer das Spiel verlässt, dessen Figur spielt die KI weiter.
- Ein eigenes Video für den Rauswurf: in `js/verrat/rauswurf.js` bei `rauswurfVideo.url` eintragen, sonst läuft die gezeichnete Szene.
- Zeiten und Reichweiten: `js/verrat/basis.js`, Karte: `js/verrat/karte.js`, Technik: [docs/verrat.md](docs/verrat.md). Tests: `node test/verrat.mjs`, `node test/verrat-bots.mjs`.

### Keller-Claim
- Lenken mit Maus, WASD, Pfeiltasten oder dem Finger. Lauf aus deiner Fläche und komm zurück: Alles Umrundete gehört dir, auch fremde Fläche.
- Wer eine offene Spur kreuzt, wirft ihren Besitzer raus. Deine eigene Spur ist genauso gefährlich.
- **Endlos** läuft, bis der Gastgeber beendet, dein bestes Leben zählt. **2-Minuten-Showdown:** Die Fläche beim Abpfiff zählt, Kills geben Punkte dazu.
- Neben euch laufen bis zu neun KI-Gegner herum (in den Einstellungen abschaltbar).
- Der Skin „Gold-Krone“ wird ab 15 % Fläche oder 3 Kills in einem Leben frei.
- Tempo, Größe und Punkte ändern: `js/claim/basis.js`. Technik: [docs/claim.md](docs/claim.md).

### Keller-Farbchaos

- Eine Runde dauert 90 Sekunden. Treffer und Ausschalten geben Punkte, am Ende kommt ein Bonus für die gefärbte Fläche dazu. Wer erwischt wird, ist nach 2 Sekunden wieder da.
- **Steuerung:** WASD laufen, Maus zielen, Klick schießen, R nachladen, Leertaste springen, Umschalt für den Dash, Esc für Pause. Am Handy gibt es Knöpfe auf dem Bildschirm.
- Mit „Allein testen“ spielst du gegen drei Bots. Allein hält die Pause das ganze Spiel an, mit anderen läuft die Runde weiter.
- Eigene 3D-Modelle (.glb) kommen nach `assets/farbe/`, dann in `js/farbe/modelle.js` bei `url` den Dateinamen eintragen.

## Figuren

Jeder baut sich seine Figur aus Farbe, Gesicht, Hut, Oberteil und Extra (zum Beispiel Brille oder Schnurrbart). Wer in der Rangliste bei den Punkten ganz oben steht, darf die Krone tragen.

## Zuschauer und Reaktionen

- Wer mitten im Spiel dazukommt, schaut erst zu. Er kann sofort einsteigen oder bis zur nächsten Runde warten.
- In der Lobby kann jeder außer dem Gastgeber zwischen Mitspielen und Zuschauen wechseln.
- Zuschauer bekommen keine Punkte und zählen nicht für Mindestzahl, Podium oder Rangliste.
- Alle, auch Zuschauer, können mit 😂 🔥 👏 😱 🤔 💀 ❤️ 🤡 reagieren.

## Chat

Vor dem Spiel stimmen die Gäste ab, was sie spielen möchten: eine Stimme je Person, noch einmal tippen nimmt sie zurück. Der Gastgeber sieht die Zahlen auf den Spielkarten und darüber eine Liste mit Namen; ein Klick darauf öffnet das Spiel. Aussuchen und starten kann weiterhin nur er. Nach jedem Spielstart wird neu abgestimmt. Testspieler stimmen nur mit ab, solange keine echten Gäste da sind. Geprüft von `test/wunsch.mjs`.

**Bereit und Countdown:** Hat der Gastgeber ein Spiel ausgesucht, drücken alle „Bereit“, dann zählt es zehn Sekunden herunter. Der Gastgeber kann den Start erzwingen oder abbrechen. Ein anderes Spiel setzt alle zurück, Zuschauer und Testspieler zählen nicht. Geprüft von `test/bereit.mjs`.

**Leitung übergeben:** Der Gastgeber kann die Gruppe an einen Mitspieler abgeben, über die zwei Pfeile in seiner Zeile oder über „Verlassen“. Das Spiel hält kurz an und läuft beim Neuen mit demselben Stand und demselben Raumcode weiter. Dafür schreibt `js/host.js` jede Runde mit (Startwert, Aktionen, Zeitgeber), und der Neue spielt sie nach; Keller-Claim übergibt stattdessen seinen Stand (`save`). Regeln dürfen deshalb nur `ctx.now`, `Math.random` und `ctx` benutzen, keine eigene Uhr. Schließt der Gastgeber einfach den Tab, ohne zu übergeben, endet der Raum weiterhin. Geprüft von `test/uebergabe.mjs`.

In jedem Spiel gibt es oben den Pause-Knopf (vor „Beenden“). Anhalten darf jeder, der mitspielt; weiter geht es, wenn derjenige oder der Gastgeber auf „Weiterspielen“ drückt. Solange stehen Uhr, Testspieler und Eingaben still, nur der Chat läuft weiter. Die Pause sitzt in `js/host.js` (`pause`) und `js/app.js` (`drawBreak`), geprüft von `test/pause.mjs`.

Für alle ohne Mikro gibt es im Raum einen Chat (am Handy über den Knopf „Chat“). Er geht über den Gastgeber direkt an die Mitspieler, wird nirgends gespeichert und ist weg, sobald der Raum zu ist. Beim Malen macht er Pause, damit niemand das Wort verrät.

## Rangliste und Abzeichen

Die Rangliste liegt online bei Google Firebase (kostenloser Tarif, Frankfurt), dazu eine Kopie in jedem Browser. Ohne Netz zu Firebase gleichen sich die Listen ab, wenn ihr zusammen spielt.

Oben lässt sich ein einzelnes Spiel auswählen. Diese Listen je Spiel liegen nicht bei Firebase, sie gleichen sich zwischen den Browsern ab, sobald ihr zusammen in einem Raum seid. Gezählt wird seit Januar 2027; ältere Ergebnisse stehen nur unter „Alle Spiele“. Ein neues Spiel muss in `js/rangliste.js` bei `SPIELE` eingetragen werden.

- Gezählt werden unter anderem Spielzeit, Punkte, Siege, Niederlagen und Spieltage.
- Testspieler zählen nicht. Allein mit Testspielern wird nichts gewertet.
- Die Liste ist **nicht fälschungssicher**: Wer sich auskennt, kann seinen eigenen Eintrag schönen. Regeln in der Datenbank bremsen das (Punkte je Spiel, Spielzeit nach der Uhr) und schützen die Einträge der anderen. Sie ist zum Spaß da.
- Abzeichen wie „Erster Sieg“, „Pechvogel“ oder „Zehn Abende dabei“ werden aus diesen Zahlen berechnet.
- Deine Einträge hängen an deinem Browser. Löschst du die Browserdaten oder wechselst du das Gerät, fängst du neu an.

## Testmodus

Auf der Startseite „Allein testen“ wählen oder im Raum „Testspieler dazuholen“. Drei Computer-Mitspieler machen dann in jedem Spiel mit. Malt ein Testspieler, wird dir das Wort eingeblendet, denn er kritzelt nur.

## Datenschutz und Technik

- **IP-Adressen:** Die Browser verbinden sich direkt (WebRTC). Dabei sind die IP-Adressen der Mitspieler technisch sichtbar. Spielt nur mit Leuten, denen ihr vertraut.
- Den ersten Kontakt vermittelt der kostenlose öffentliche Server von [PeerJS](https://peerjs.com).
- **Online-Rangliste:** Sobald du einen Namen gespeichert hast, bekommt dein Browser bei Firebase ein anonymes Konto, ohne E-Mail und Passwort. Nach dem ersten gewerteten Spiel stehen dort Name, Figur und Spielzahlen, **öffentlich lesbar**. Nimm einen Spitznamen.
- **Löschen:** „Alles auf diesem Gerät löschen“ im Figurenfenster entfernt auch deinen Online-Eintrag. Kopien in den Browsern der Mitspieler können bleiben.
- Die 3D-Technik ([Three.js](https://threejs.org)) und PeerJS lädt dein Browser vom Dienst unpkg.com. Der sieht dabei deine IP-Adresse.
- **Speicherung im Browser:** Name, Figur, die Zugangsschlüssel und die Rangliste liegen im lokalen Speicher deines Browsers. Die Schlüssel gehen nie an Mitspieler.
- **Weitergabe:** Mitspieler bekommen beim Spielen deine Kopie der Rangliste, also auch Namen und Zahlen anderer.
- Das Spiel läuft im Browser des Gastgebers. Schließt er den Tab, ist der Raum zu. Lädt er neu, kommt der Raum samt Mitspielern zurück, ein laufendes Spiel aber nicht.
- Manche Firmen-, Schul- und Mobilfunknetze blockieren direkte Verbindungen. Dann hilft ein anderes Netz.

## Eigene Inhalte

- Wörter für Montagsmaler (`DRAW_WORDS`) und Spion (`SPY_WORDS`): `js/games/woerter.js`. Tipps für den Spion: `js/spion/aussagen-a.js` und `aussagen-b.js` (neue Spion-Wörter dort mit eintragen)
- Quizfragen: `js/games/fragen.js`, eine Zeile je Frage:

```js
['natur', 'Wie viele Beine hat ein Insekt?', 'Sechs', 'Vier', 'Acht', 'Zehn'],
```

Zuerst das Thema, dann die Frage, die richtige und drei falsche Antworten. Die Themen stehen in `TOPICS` in derselben Datei. Die Antworten werden beim Spielen gemischt.

## Neues Spiel bauen

Datei in `js/games/` anlegen und in `js/games/index.js` eintragen. Die genauen Regeln und Schnittstellen stehen in [docs/bauplan.md](docs/bauplan.md). Für die Karte braucht es ein Bild `assets/teile/spiel-<id>.webp` und eine Farbe `.b-<id>` in `css/style.css`.

Farben und Maße stehen in `css/tokens.css`. Die 3D-Bilder kommen aus Blender, die Skripte liegen in `assets/quelle/`.

## Lokal starten

```
python test/server.py
```

Dann http://localhost:8123 öffnen. Mehrere Tabs zählen als mehrere Spieler.

## Als App auf dem Handy

Die Seite erkennt das Gerät. Auf Android (Chrome, Samsung Internet) erscheint auf der Startseite und in der Lobby „App installieren“. Danach startet die Seite ohne Adressleiste. Fehlt der Knopf: Browser-Menü, „App installieren“ oder „Zum Startbildschirm“. Auf iPhone und iPad öffnet der Knopf eine Anleitung: Teilen, „Zum Home-Bildschirm“, „Hinzufügen“. Am PC und in der fertigen App gibt es keinen Knopf.

`manifest.json` beschreibt die App, `sw.js` macht sie installierbar und speichert nichts, Spieldateien kommen immer frisch aus dem Netz. Symbol: `assets/quelle/icon.svg`, daraus `icon-192.png`, `icon-512.png` und für Apple `icon-180.png` (ohne Transparenz). Code: `js/installieren.js`.

## Offene Räume

Handys und Tablets sehen auf der Startseite alle offenen Räume mit Gastgeber, Spielerzahl und Spiel und treten mit einem Tipp bei. Jeder neue Raum ist offen, der Gastgeber stellt ihn in der Lobby mit „Raum offen“ auf privat. „Allein testen“ ist immer privat. Code: `js/raeume.js`, Einträge in Firestore unter `rooms`. Die Liste geht erst, wenn `firestore.rules` in der Firebase-Konsole veröffentlicht ist.

## Eigene Datenbank

Die Zugangsdaten stehen in `js/online-config.js` (der Web-Schlüssel ist öffentlich gedacht), die Schutzregeln in `firestore.rules`. Änderungen an den Regeln gelten erst, wenn sie in der Firebase-Konsole veröffentlicht sind. Leere Werte schalten die Online-Rangliste aus.

## Tests

- `node test/zeitraffer.mjs` spielt alle Spiele mit den Testspielern im Zeitraffer durch.
- `node test/rangliste.mjs` prüft die Rangliste.
- `node test/raeume.mjs` prüft die offenen Räume.
- `node test/stapel.mjs` prüft die Buchstaben-Ziehung von Stadt Land Fluss.
- `node test/malen.mjs` prüft Farben und Fülleimer vom Montagsmaler.
- `node test/schaetz.mjs` prüft Fragen und Regeln vom Schätz-Duell, `node test/schaetz-raum.mjs` das Spiel im Raum mit Gästen und Testspielern.
- `node test/schlecht.mjs` und `node test/schlecht-raum.mjs` prüfen „Schlechte Antwort gewinnt“.
- `node test/galgen.mjs` und `node test/galgen-raum.mjs` prüfen Wörter, Regeln, Joker und Raum vom Keller-Galgen.
- `node test/karten.mjs` und `node test/karten-raum.mjs` prüfen Regeln, KI und Raum von Keller-Karten.
- `node test/sauger.mjs` prüft Regeln und Spielstände vom Staubsauger-Simulator (gerade nicht in der Auswahl).
- `node test/spion.mjs` und `node test/spion-raum.mjs` prüfen Tipps, Punkte und Geheimhaltung beim Spion.
- `node test/pfand.mjs` und `node test/pfand-raum.mjs` prüfen Regeln, Speichern und Raum von Pfand-Chaos (gerade nicht in der Auswahl).
- `node test/claim.mjs` und `node test/claim-raum.mjs` prüfen Fläche, KI-Gegner, Regeln und Raum von Keller-Claim.
- `node test/farbe.mjs` prüft Regeln, Bots und Abgleich vom Keller-Farbchaos.
- `test/figuren.html` zeigt die Figuren (über den lokalen Server öffnen).
