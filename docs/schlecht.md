# Schlechte Antwort gewinnt: Vertrag für alle vier Rollen

Zwei Spieler beantworten heimlich dieselbe absurde Frage. Die anderen wählen anonym die bessere (also schlechtere) Antwort. Spiel-ID `schlecht`, CSS-Präfix `schlecht-`, Tür Klassiker, ab 3 Spielern. Es gelten die Regeln aus [bauplan.md](bauplan.md). Vorbild für Aufbau, Stil und Qualität ist das Schätz-Duell ([schaetz.md](schaetz.md), `js/schaetz/`, `css/games/schaetz*.css`, `js/games/schaetz.js`).

## Dateien
| Rolle | Dateien (nur diese) |
| --- | --- |
| 1 Prompts und Regeln | `js/schlecht/prompts.js`, `js/schlecht/regeln.js`, `test/schlecht.mjs` |
| 2 Oberfläche | `js/schlecht/ansicht.js`, `css/games/schlecht.css` |
| 3 Raum und Abgleich | `js/games/schlecht.js`, `js/schlecht/bots.js`, `test/schlecht-raum.mjs` |
| 4 Ton und Juice | `js/schlecht/ton.js`, `js/schlecht/juice.js`, `css/games/schlecht-juice.css` |
| Kai | `js/stand.js`, `js/schlecht/ereignisse.js`, docs, index.html, `js/games/index.js`, `js/bots.js`, `js/host.js`, `js/app.js`, `css/style.css`, `css/shell.css`, README, `test/zeitraffer.mjs`, Titelbild |

## Regeln
- Einstellungen: `rounds` 2/3/5 (3), `time` 45/60/90 s (60), `own` (eigene Fragen: `text:true, secret:true, long:true, max:1500, def:''`), `topics` (multi).
- Je Runde bilden alle Mitspieler Paare, jedes Paar bekommt eine eigene Frage. Bei ungerader Zahl schreibt einer zwei Antworten für zwei verschiedene Duelle (reihum wechselnd, nie gegen sich selbst). So hat jeder jede Runde ein Duell. Paarungen wechseln zwischen den Runden so gut es geht.
- Eigene Fragen: eine je Zeile, 5 bis 120 Zeichen, sie kommen zuerst dran, dann der Pool. Keine Wiederholung, solange Vorrat da ist.
- Antwort: 1 bis 80 Zeichen, gesäubert mit `text()` aus js/util.js. Einmal abgeschickt ist sie fest. Haben alle alles abgeschickt, geht es sofort weiter.
- Abstimmen dürfen alle Mitspieler außer den beiden im Duell, einmal, nicht änderbar. Haben alle Berechtigten gewählt, geht es sofort weiter.
- Punkte: Prozent der Stimmen = Punkte (gerundet, 0 bis 100). Wer mehr Stimmen hat, bekommt 50 dazu. Keller-Sweep: 100 % bei mindestens 2 abgegebenen Stimmen, noch einmal 100 dazu. Gleichstand oder keine Stimme: kein Bonus.
- Fehlt eine Antwort (Zeit um oder Spieler weg): Der andere gewinnt kampflos 100, ohne Abstimmung (`walkover`), gleich `aufloesung`. Fehlen beide, fällt das Duell aus.
- Welche Antwort links steht, ist ausgelost.

## Phasen
`schreiben` (Zeitlimit) → je Duell: `zeigen` (Frage, dann Antwort links, dann rechts, zusammen etwa 4 s) → `wahl` (20 s) → `aufloesung` (etwa 7 s) → nächste Runde oder `ctx.finish()`.

## gameState = `view(pid)`
```
key 'r'+round  (je Runde gleich, die Ansicht bleibt über alle Phasen stehen)
phase, round (ab 0), of, left, total, watch
tasks[]        nur in schreiben und nur die eigenen: { i, q, text (abgeschickt) oder null }, 1 bis 2 Stück; sonst []
done, all      schreiben: Spieler mit allen Antworten / alle; wahl: Stimmen / Stimmberechtigte
at, duels      laufendes Duell (ab 0) und Zahl der gezeigten Duelle dieser Runde (0 in schreiben)
q              Frage des laufenden Duells, sonst ''
shown          0, 1, 2 aufgedeckte Antworten (ab wahl immer 2)
sides[2]       ab zeigen: { text (null solange nicht aufgedeckt, '' wenn keine kam),
                 id, name, me, votes, percent, win, gain }  id bis gain erst in aufloesung, vorher null bzw. 0/false.
                 Das eigene Duell erkennt man an `mine`, nicht an der Seite.
mine           bool: Ich bin in diesem Duell
can            bool: Ich darf jetzt noch wählen (nur in wahl)
choice         0 | 1 | null, meine Stimme
voters[]       nur in aufloesung: { id, name, side }
sweep, walkover  bool, erst in aufloesung
people[]       feste Reihenfolge: { id, name, me, done, total }   done: schreiben = alles abgeschickt, wahl = hat gewählt, sonst false. Die beiden im Duell haben in wahl done:false wie
                 alle, die noch nicht gewählt haben.
               total: Gesamtpunkte; ändert sich erst mit aufloesung
```
Vor `aufloesung` darf keine `view` verraten, wer geschrieben hat (auch nicht indirekt, `all` in wahl ist in Ordnung). Vor `zeigen` darf niemand fremde Antworten sehen.

## Nachrichten
`{ a:'antwort', r, i, t }` (r = round) · `{ a:'stimme', r, d, s }` (d = at, s = 0|1). Alles andere ignoriert der Gastgeber.

## eventBus = `standFuer(el, v)` aus js/schlecht/ereignisse.js
`{ view, left(), on, emit, take, close }`. Vom Stand: `stand {view, old}` (immer zuerst) · `runde {round,of}` · `duell {at,of}` · `wahl {can}` · `fertig {id,me,done,all}` · `aufdecken {side}` · `sekunde {sec}` (5 bis 1 in schreiben und wahl) · `zeit {left,total}` · `ergebnis {winner,id,sweep,tie,walkover,me:'sieg'|'niederlage'|null}` · `punkte {id,me,gain,side}` · `ende` (alles aufräumen)
Von der Oberfläche: `ui:abschicken {i}` · `ui:stimme {side}` · `ui:fehler {}` (leer)

## Module
- `prompts.js`: `TOPICS [[id, Name]]`, `PROMPTS [[topicId, Frage]]`, `BOT_ANTWORTEN` (Liste), `botAntwort(frage) -> string`, `parseOwn(text) -> [string]`
- `regeln.js`: `create(ctx, settings) -> { act, changed, view }`
- `bots.js`: `bot(v, mem, age, helpers, id) -> [Nachrichten]`, Muster `PLAY` in js/bots.js; das Modul trägt sie als Feld `bot`, js/bots.js ruft es auf
- `ansicht.js`: `createAnsicht(el, stand, send, ui)` · `ton.js`: `createTon(stand)` · `juice.js`: `createJuice(el, stand)`
- `js/games/schlecht.js`: `mount` ruft `standFuer`, `createAnsicht`, `createTon`, `createJuice` der Reihe nach, liefert `{ update: v => stand.take(v) }`

## Fester HTML-Vertrag für den Juice
`.schlecht` (Wurzel), `.schlecht-box` (Schreibfeld-Karte), `.schlecht-los` (Abschicken), `[data-seite="0"]` / `[data-seite="1"]` (äußere Antwort-Karten, Rolle 2 animiert nur Inneres), `.schlecht-vs`. Spielerliste links: `#players [data-pid="<id>"]`. Die Uhr steht im Spielfeld, `.clock` ist ausgeblendet, der Ton-Knopf in der Kopfzeile bleibt der einzige.
