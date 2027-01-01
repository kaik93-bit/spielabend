# Der Spion: Vertrag für den Umbau „Tipps für den Spion“

Ziel: Der Spion hat es zu schwer und weiß nicht, was er sagen soll. Er bekommt Tipps, ohne dass jemand merkt, dass er welche liest. Gespielt wird am PC in einem Discord-Anruf, oft überträgt jemand den Bildschirm. Sprache: einfaches Deutsch, kurz, ohne „–“ als Satzzeichen.

## Regeln
- Es gibt zu jedem Wort drei **Tipps**, von grob nach genau. Alle drei zusammen treffen immer noch auf mindestens zwei Wörter des Themas zu. Ein Tipp verrät das Wort nie.
- Einstellung `tipps`: `0` Keine, `1` Einer, `3` Drei. Vorgabe `3`. Label „Tipps für den Spion“.
- Klassischer Modus: Tipp 1 bekommt der Spion sofort und gratis. Tipp 2 und 3 holt er selbst mit `{ a:'tipp', r: round, n }`. Jeder kostet ihn 50 Punkte vom Entkommen-Bonus: entkommen gibt `200 - 50 * geholt`. Nur beim Besprechen und Abstimmen, immer nur der nächste, doppelte Klicks kosten nichts extra (`n` = Anzahl, die er schon hat; passt sie nicht, passiert nichts).
- Zwei Spione: gleiche Tipps, aber jeder holt und bezahlt für sich.
- „Ähnliches Wort“: Der Spion weiß nicht, dass er einer ist, also vorher keine Tipps und kein einziges Zeichen davon. Erst wenn er geschnappt ist, sieht er beim Raten Tipp 1 gratis.
- Beim Raten (`guess`) sieht der geschnappte Spion seine Tipps weiter, kann aber keine neuen holen.
- **Auflösen:** Im klassischen Modus darf der Spion beim Besprechen und Abstimmen jederzeit das Wort auflösen: `{ a:'solve', r: round, g: wort }`, genau ein Versuch. Richtig (`solved`): jeder Spion bekommt seinen Entkommen-Bonus. Falsch (`failed`): alle Nicht-Spione bekommen 100. Die Auswahl steht in `view.liste` (alle Wörter des Themas, nach dem Alphabet), nur beim Spion, sonst `null`. Die anderen merken vorher nichts, auch kein Ton.
- **Ablauf:** Jeder ist zweimal reihum je 1 Minute dran (`lap` von `laps`), dann läuft die Zeit für die freie Diskussion. Nach der Auflösung geht es mit `{ a:'weiter', r }` weiter, sobald mehr als die Hälfte gedrückt hat.
- **Pause:** Jeder am Tisch darf mit `{ a:'pause', r, on }` anhalten. Weiterspielen darf nur, wer angehalten hat, oder der Gastgeber (`canResume`). Solange `paused` gesetzt ist, zählt keine andere Aktion und die Testspieler warten.
- Die übrigen Punkte bleiben, wie sie sind. Mindestpunkte nie unter 0.

## Geheimhaltung (am wichtigsten)
- `view` aller anderen (auch Zuschauer, auch im Modus „Ähnliches Wort“ der ahnungslose Spion) hat `tipps: null`. Niemand außer dem Spion erfährt vor der Auflösung, dass ein Tipp geholt wurde, auch nicht über Zähler, Meldungen oder Klänge.
- Klänge sind für alle gleich. Beim Tipp-Holen kommt **kein** Ton (Mikro!).
- Die geschlossene Akte sieht bei allen gleich aus. Tipps stehen nur auf der offenen Seite. Nichts außerhalb der Akte darf sich beim Spion anders verhalten oder eine andere Größe haben.

## Felder in `view(pid)`, neu
- `tipps`: `null` oder `{ list: ['…'], max: 3, preis: 50, kann: true }`. `list` nur die freigeschalteten, `kann` = jetzt noch einer holbar.
- `gewinn`: beim Besprechen und Abstimmen für den wissenden Spion die Punkte, die es beim Entkommen gerade gäbe, sonst `null`.
- `people[].tipps`: Anzahl gesehener Tipps bei Spionen, nur in `reveal`, sonst `null`.
- `alleTipps`: in `reveal` die drei Tipps zum Nachlesen (bei `tipps`=0 `null`), sonst `null`.
Alle vorhandenen Felder behalten Namen und Bedeutung.

## Dateien und Schnittstellen (jeder ändert nur seine)
| Datei | Wer | Inhalt |
|---|---|---|
| `js/games/spion.js` | Kevin | Regeln: `create`, Einstellungen, Definition |
| `js/spion/ansicht.js`, `css/games/spion.css` | Timo | `mount(el, v, send, ui)` |
| `js/spion/karte.js`, `css/games/spion-tipps.css` | Toby | `tippKarte(v)` liefert `html`-Baustein für die offene Akte (Klassen `spion-tipp…`) |
| `js/spion/tipps.js` | Anna | Auswahl der Tipps |
| `js/spion/aussagen-a.js` | Jane | Aussagen: Tiere, Essen, Orte, Berufe, Zuhause |
| `js/spion/aussagen-b.js` | Tim | Aussagen: Freizeit, Internet, Fantasie, Fahrzeuge, Sport |
| `js/spion/bots.js` | Bot-Trainer | `bot(v, mem, age, h)` |
| `test/spion.mjs`, `test/spion-raum.mjs` | Izaak | Tests |

- Aussagen: `export default { Tiere: [['Es kann fliegen', 'Papagei, Fledermaus, Eule, Biene, Wespe'], …], … }`. Der zweite Eintrag nennt **alle** Wörter des Themas (genau wie in `SPY_WORDS`, `js/games/woerter.js`), auf die die Aussage zutrifft.
- `tipps(cat, word, alle)` → genau 3 verschiedene Texte, grob nach genau. `alle` = Wörterliste des Themas. Bei eigenen Wörtern (keine Aussagen vorhanden) werden sie aus dem Wort gebaut (Länge, Buchstaben). Sind keine drei möglich, ohne das Wort zu verraten, kommen weniger zurück (auch `[]`).
- `passend(cat, word)` → alle wahren Aussagen zum Wort (`string[]`, bei unbekannten Wörtern `[]`).
- Knopf zum Holen: `<button type="button" data-k="tipp">` in `tippKarte`. Den Klick verarbeitet `ansicht.js` und sendet `{ a:'tipp', r: v.round, n: v.tipps.list.length }`.
- `ansicht.js` baut die Akte so um, dass die offene Seite einen Knopf enthalten kann (kein Knopf im Knopf). Neue Tipps erscheinen ohne Neuaufbau über `update(v)`, die Akte bleibt dabei offen.
- Layout: nie scrollen bei 1440×800, 1366×640, 390×700, 740×360. Klickflächen mindestens 44 px. `prefers-reduced-motion` beachten.
