// Keller-Galgen: Eintrag für den Raum. Regeln und Aufbau: docs/galgen.md
import { KATEGORIEN } from '../galgen/wordPool.js';
import { create } from '../galgen/regeln.js';
import { standFuer } from '../galgen/ereignisse.js';
import { createAnsicht } from '../galgen/ansicht.js';
import { createTon } from '../galgen/ton.js';
import { createBuehne } from '../galgen/buehne.js';
import { createJuice } from '../galgen/juice.js';
import { bot } from '../galgen/bots.js';

// Die Ansicht bleibt je Runde stehen, alles Weitere läuft über den Stand (eventBus)
function mount(el, v, send, ui) {
  const stand = standFuer(el, v);
  createAnsicht(el, stand, send, ui);
  createBuehne(el.querySelector('.galgen-buehne'), stand);
  createJuice(el, stand);
  createTon(stand);
  return { update: v => stand.take(v) };
}

// Abzeichen in der Spielerliste
function marks(v) {
  if (v.phase === 'reveal') return v.result && Object.fromEntries(v.people.map(p => [p.id, v.result.gains.find(g => g.id === p.id)?.gain ?? 0])
    .map(([id, n]) => [id, n > 0 ? [`+${n}`, 'delta'] : ['+0', 'delta zero']]));
  if (v.masterId) return { [v.masterId]: ['Meister', 'turn got'] };
  if (v.mode !== 'duell') return null;
  return Object.fromEntries(v.people.map(p => [p.id, p.out ? ['raus', 'minus'] : [`${p.open}/${v.letters}`, 'part']]));
}

export default {
  id: 'galgen', name: 'Keller-Galgen', group: 'klassiker', color: 5, min: 1, fit: true,
  desc: 'Buchstaben raten, bevor die Puppe baumelt.',
  how: 'Ratet das Wort Buchstabe für Buchstabe. Jeder Fehler baut den Galgen weiter. Zusammen, mit einem Wort-Meister oder im Duell mit Jokern.',
  steps: [['frage', 'Wort', 'Wie viele Buchstaben?'], ['stift', 'Raten', 'Tippen oder Tastatur'], ['wahl', 'Lösen', 'Bevor der Galgen steht']],
  settings: [
    { key: 'mode', label: 'Modus', options: [['koop', 'Koop-Runde'], ['meister', 'Wort-Meister'], ['duell', 'Sabotage-Duell']], def: 'koop' },
    { key: 'topics', label: 'Kategorien', multi: true, options: KATEGORIEN, def: KATEGORIEN.map(t => t[0]) },
    { key: 'rounds', label: 'Runden', options: [[3, '3'], [5, '5'], [8, '8']], def: 5 },
    { key: 'time', label: 'Ratezeit', options: [[45, '45 Sek.'], [60, '60 Sek.'], [90, '90 Sek.']], def: 60 },
    { key: 'lives', label: 'Fehlversuche', options: [[6, '6'], [7, '7'], [8, '8']], def: 7 },
    { key: 'umlaut', label: 'Umlaute', options: [['basis', 'A öffnet auch Ä'], ['tasten', 'Eigene Tasten']], def: 'basis' },
    { key: 'joker', label: 'Keller-Joker im Duell', options: [[1, 'An'], [0, 'Aus']], def: 1 },
  ],
  marks, create, bot, mount,
};
