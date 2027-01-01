// Schlechte Antwort gewinnt: Eintrag für den Raum. Regeln und Aufbau: docs/schlecht.md
import { TOPICS } from '../schlecht/prompts.js';
import { create } from '../schlecht/regeln.js';
import { standFuer } from '../schlecht/ereignisse.js';
import { createAnsicht } from '../schlecht/ansicht.js';
import { createTon } from '../schlecht/ton.js';
import { createJuice } from '../schlecht/juice.js';
import { bot } from '../schlecht/bots.js';

// Die Ansicht bleibt je Runde stehen, alles Weitere läuft über den Stand (eventBus)
function mount(el, v, send, ui) {
  const stand = standFuer(el, v);
  createAnsicht(el, stand, send, ui);
  createTon(stand);
  createJuice(el, stand);
  return { update: v => stand.take(v) };
}

// Abzeichen in der Spielerliste: wer fertig ist oder gewählt hat, am Ende die Punkte der beiden aus dem Duell
function marks(v) {
  if (v.phase === 'schreiben' || v.phase === 'wahl') {
    const word = v.phase === 'schreiben' ? 'fertig' : 'gewählt';
    return Object.fromEntries(v.people.filter(p => p.done).map(p => [p.id, [word, 'part']]));
  }
  if (v.phase !== 'aufloesung') return null;
  return Object.fromEntries(v.sides.filter(s => s.id).map(s =>
    [s.id, s.gain > 0 ? [`+${s.gain}`, 'delta'] : ['+0', 'delta zero']]));
}

export default {
  id: 'schlecht', name: 'Schlechte Antwort gewinnt', group: 'klassiker', color: 2, min: 3, fit: true,
  desc: 'Zwei antworten auf dieselbe Frage. Wer ist schlechter?',
  how: 'Zwei bekommen heimlich dieselbe absurde Frage. Die anderen wählen anonym die bessere, also schlechtere Antwort. Jedes Prozent bringt einen Punkt, die Mehrheit 50 dazu. Alle Stimmen bei mindestens zwei Wählern sind ein Keller-Sweep: noch einmal 100.',
  steps: [['frage', 'Frage', 'Zwei bekommen dieselbe'], ['stift', 'Schreiben', 'Antworte geheim'], ['wahl', 'Abstimmen', 'Die anderen küren die schlechteste']],
  settings: [
    { key: 'topics', label: 'Themen', multi: true, options: TOPICS, def: TOPICS.map(t => t[0]) },
    { key: 'rounds', label: 'Runden', options: [[2, '2'], [3, '3'], [5, '5']], def: 3 },
    { key: 'time', label: 'Schreibzeit', options: [[45, '45 Sek.'], [60, '60 Sek.'], [90, '90 Sek.']], def: 60 },
    { key: 'own', label: 'Eigene Fragen (eine je Zeile)', text: true, secret: true, long: true, max: 1500, hint: 'Der schlechteste Name für ein Haustier?', def: '' },
  ],
  marks, create, bot, mount,
};
