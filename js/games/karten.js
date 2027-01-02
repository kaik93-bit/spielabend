// Keller-Karten: Eintrag für den Raum. Regeln und Aufbau: docs/karten.md
import { create } from '../karten/regeln.js';
import { standFuer } from '../karten/ereignisse.js';
import { createAnsicht } from '../karten/ansicht.js';
import { createJuice } from '../karten/juice.js';
import { createTon } from '../karten/ton.js';

// Die Ansicht bleibt je Runde stehen, alles Weitere läuft über den Stand (eventBus)
function mount(el, v, send, ui) {
  const stand = standFuer(el, v);
  createAnsicht(el, stand, send, ui);
  createJuice(el, stand);
  createTon(stand);
  return { update: v => stand.take(v) };
}

// Abzeichen in der Spielerliste: Karten auf der Hand, am Ende die Punkte
function marks(v) {
  if (v.phase === 'ende') return Object.fromEntries(v.ergebnis.plaetze.map(p => [p.id, p.gain ? [`+${p.gain}`, 'delta'] : ['+0', 'delta zero']]));
  return Object.fromEntries(v.people.map(p => [p.id, [p.n === 1 ? '1 Karte' : `${p.n} Karten`, p.dran ? 'turn' : p.n === 1 ? 'minus' : 'part']]));
}

const schalter = (key, label, def) => ({ key, label, options: [[1, 'An'], [0, 'Aus']], def });
export default {
  id: 'karten', name: 'Keller-Karten', group: 'klassiker', color: 1, min: 1, fit: true,
  desc: 'Karten loswerden und die anderen ziehen lassen.',
  how: 'Leg eine Karte mit gleicher Farbe oder gleichem Wert. Wer zuerst keine mehr hat, gewinnt. Bei der letzten Karte „KELLER!“ rufen, sonst gibt es Strafkarten.',
  steps: [['stift', 'Legen', 'Gleiche Farbe oder gleicher Wert'], ['frage', 'Ärgern', 'Strafen stapeln, aussetzen, drehen'], ['wahl', 'KELLER!', 'Rufen bei der letzten Karte']],
  settings: [
    schalter('stapeln', 'Strafen stapeln', 1),
    schalter('siebennull', '7 tauscht, 0 dreht alle Hände', 0),
    schalter('dazwischen', 'Dazwischenwerfen', 1),
    { key: 'tisch', label: 'KI füllt den Tisch auf', options: [[0, 'Aus'], [4, 'bis 4'], [5, 'bis 5'], [6, 'bis 6']], def: 4 },
    { key: 'rounds', label: 'Runden', options: [[1, '1'], [3, '3'], [5, '5']], def: 3 },
    { key: 'time', label: 'Zeit pro Zug', options: [[10, '10 Sek.'], [15, '15 Sek.'], [25, '25 Sek.']], def: 15 },
    { key: 'ruecken', label: 'Kartenrücken', options: [['keller', 'Keller'], ['cyber', 'Cyber'], ['energie', 'Energie']], def: 'keller' },
  ],
  marks, create, mount,
};
