# Spielabend

Partyspiele für die Discord-Runde, direkt im Browser. Ohne Anmeldung, ohne eigenen Server.

**So geht's:** Raum öffnen, Link kopieren, in Discord schicken. Wer den Link öffnet, ist dabei (bis zu 12 Spieler).

| Spiel | Ab | Worum es geht |
| --- | --- | --- |
| Montagsmaler | 2 | Einer malt, alle anderen raten |
| Stadt Land Fluss | 2 | Eigene Kategorien, Antworten gemeinsam anzweifeln |
| Der Spion | 3 | Alle kennen das Wort, nur einer blufft |
| Blitzquiz | 2 | Vier Antworten, schnell sein lohnt sich |

## Allein testen

Auf der Startseite „Allein testen“ wählen oder im Raum „Testspieler dazuholen“. Drei Computer-Mitspieler machen dann in jedem Spiel mit. Malt ein Bot, wird dir das Wort eingeblendet, denn er kritzelt nur.

## Gut zu wissen

- Das Spiel läuft im Browser des Gastgebers. Schließt er den Tab, ist der Raum zu. Lädt er neu, kommt der Raum samt Mitspielern zurück, ein laufendes Spiel aber nicht.
- Die Browser verbinden sich direkt (WebRTC). Dabei sind die IP-Adressen der Mitspieler technisch sichtbar. Den Kontakt vermittelt der kostenlose öffentliche Server von [PeerJS](https://peerjs.com).
- Manche Firmen-, Schul- und Mobilfunknetze blockieren direkte Verbindungen. Dann hilft ein anderes Netz.

## Eigene Inhalte

- Wörter für Montagsmaler und Spion: `js/games/woerter.js`
- Quizfragen: `js/games/fragen.js`

## Lokal starten

```
python -m http.server 8123
```

Dann http://localhost:8123 öffnen. Mehrere Tabs zählen als mehrere Spieler. `import('/test/bot.js')` in der Konsole lässt einen Tab von selbst spielen.

`node test/zeitraffer.mjs` spielt alle Spiele mit den Testspielern im Zeitraffer durch.

## Neues Spiel bauen

Datei in `js/games/` anlegen und in `js/games/index.js` eintragen. Ein Spiel exportiert Name, Beschreibung, `settings` und zwei Funktionen:

- `create(ctx, settings)` läuft nur beim Gastgeber und liefert `act(spieler, nachricht)`, `view(spieler)` und optional `changed()`. `view` gibt nur zurück, was dieser Spieler sehen darf.
- `mount(element, view, send)` läuft bei jedem und zeichnet die Ansicht. Ändert sich `view.key`, wird neu aufgebaut, sonst nur `update(view)` aufgerufen.
- Damit die Testspieler mitmachen, kommt eine Funktion in `js/bots.js` dazu.
