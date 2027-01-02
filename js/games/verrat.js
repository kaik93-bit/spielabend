// Keller-Verräter: Eintrag für den Raum. Regeln: js/verrat/regeln.js, Anzeige: js/verrat/spiel.js, Vertrag: docs/verrat.md
import { html, put, $ } from '../util.js';
import { create } from '../verrat/regeln.js';

function mount(el, v, send, ui) {
  let game = null, last = v, dead = false;
  put(el, html`<div class="verrat verrat-wait"><div role="status"><h2>Der Bunker wird aufgeschlossen</h2><p>Einen Moment, gleich geht das Licht an.</p></div></div>`);
  const root = $('.verrat', el);
  import('../verrat/spiel.js').then(({ start }) => {
    if (dead || !root.isConnected) return;
    root.classList.remove('verrat-wait'); // vor dem Start, damit das Canvas gleich die richtige Größe misst
    game = start(root, last, send, ui);
  }).catch(e => {
    if (dead || !root.isConnected) return; // Spiel wurde während des Ladens beendet
    console.error(e);
    dead = true;
    put(el, html`<div class="verrat verrat-wait"><div><h2>Die Kellertür klemmt</h2><p role="alert">Das Spiel konnte nicht geladen werden. Prüfe dein Internet und lade die Seite neu.</p></div></div>`);
  });
  return {
    update(n) { last = n; game?.update(n); },
    event(e) { if (typeof e?.k === 'string' && e.k.startsWith('verrat')) game?.event(e); },
    close() { dead = true; game?.close(); game = null; },
  };
}

export default {
  id: 'verrat', name: 'Keller-Verräter', group: 'selfmade', color: 3, min: 1,
  save: true, loose: true, // zieht mit run.save() um, statt die Runde nachzuspielen
  resume: 3000,
  fit: true, fold: true,
  open: true, // wer später kommt, schaut als Geist zu und spielt in der nächsten Runde mit
  unit: 'Punkte',
  desc: 'Macht den Bunker startklar. Aber einer von euch hat einen Sack dabei.',
  how: 'Erledigt zusammen alle Aufgaben im Bunker. Unter euch sind ein oder zwei Verräter: Sie stecken Leute in Kartoffelsäcke, kriechen durch Kohlenluken und legen den Strom lahm. Wer einen Sack findet, ruft alle an den Stammtisch, dann wird geredet und abgestimmt. Du läufst mit WASD, Pfeiltasten oder dem Finger. Die Kellerkinder gewinnen mit allen Aufgaben oder wenn alle Verräter draußen sind, die Verräter, wenn sie in der Überzahl sind.',
  steps: [['stern', 'Aufgaben machen', 'Der Balken muss voll werden'], ['lupe', 'Augen auf', 'Wer schleicht an der Luke?'], ['wahl', 'Abstimmen', 'Raus mit dem Verräter']],
  settings: [
    { key: 'verraeter', label: 'Verräter', options: [[1, '1'], [2, '2 (ab 7 Leuten)']], def: 1 },
    { key: 'ki', label: 'KI-Mitspieler', options: [[0, 'Keine'], [5, '5'], [7, '7']], def: 5 },
    { key: 'aufgaben', label: 'Aufgaben pro Person', options: [[3, '3'], [4, '4'], [6, '6']], def: 4 },
    { key: 'abkling', label: 'Sack-Pause', options: [[20, '20 Sek.'], [30, '30 Sek.'], [40, '40 Sek.']], def: 30 },
    { key: 'stimmzeit', label: 'Zeit zum Abstimmen', options: [[30, '30 Sek.'], [45, '45 Sek.'], [75, '75 Sek.']], def: 45 },
  ],
  marks: v => Object.fromEntries(v.leute.filter(p => !p.ki && !p.lebt).map(p => [p.id, ['draußen', '']])),
  create, mount,
};
