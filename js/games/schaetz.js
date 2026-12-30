// Schätz-Duell: Eintrag für den Raum. Regeln und Aufbau: docs/schaetz.md
import { TOPICS } from '../schaetz/fragen.js';
import { create } from '../schaetz/regeln.js';
import { createStand } from '../schaetz/stand.js';
import { createAnsicht } from '../schaetz/ansicht.js';
import { createTon } from '../schaetz/ton.js';
import { createJuice } from '../schaetz/juice.js';

// Die Ansicht bleibt je Frage stehen, alles Weitere läuft über den Stand (eventBus)
function mount(el, v, send, ui) {
  const stand = createStand(el, v);
  createAnsicht(el, stand, send, ui);
  createTon(stand);
  createJuice(el, stand);
  return { update: v => stand.take(v) };
}

// Abzeichen in der Spielerliste: erst wer eingeloggt ist, am Ende die Punkte der Runde
function marks(v) {
  if (v.phase === 'frage') return Object.fromEntries(v.people.filter(p => p.done).map(p => [p.id, ['bereit', 'part']]));
  if (v.phase !== 'wahr') return null;
  return Object.fromEntries(v.people.map(p => [p.id,
    p.gain > 0 ? [`+${p.gain}`, 'delta'] : p.gain < 0 ? [`−${-p.gain}`, 'delta minus'] : ['+0', 'delta zero']]));
}

export default {
  id: 'schaetz', name: 'Schätz-Duell', group: 'klassiker', color: 3, min: 2, fit: true,
  desc: 'Alle schätzen geheim eine Zahl. Wer liegt am nächsten dran?',
  how: 'Jeder tippt geheim eine Zahl, dann klappen die Tipps nacheinander auf. Am nächsten dran bringt 100 Punkte, genau getroffen 50 extra. Der Joker ×2 verdoppelt einmal pro Spiel, liegst du damit nicht vorn, kostet er 50.',
  steps: [['frage', 'Frage', 'Gesucht ist eine Zahl'], ['stift', 'Schätzen', 'Geheim tippen und einloggen'], ['lupe', 'Aufdecken', 'Am nächsten dran gewinnt']],
  settings: [
    { key: 'topics', label: 'Themen', multi: true, options: TOPICS, def: TOPICS.map(t => t[0]) },
    { key: 'count', label: 'Fragen', options: [[5, '5'], [7, '7'], [10, '10']], def: 7 },
    { key: 'time', label: 'Zeit pro Frage', options: [[15, '15 Sek.'], [25, '25 Sek.'], [40, '40 Sek.']], def: 25 },
    { key: 'joker', label: 'Joker ×2', options: [['an', 'An'], ['aus', 'Aus']], def: 'an' },
    { key: 'own', label: 'Eigene Fragen (eine je Zeile)', text: true, secret: true, long: true, max: 1500, hint: 'Wie weit ist es zum Mond? = 384400 km', def: '' },
  ],
  marks, create, mount,
};
