// Keller-Claim: Eintrag für den Raum. Regeln: js/claim/regeln.js, KI: js/claim/bots.js, Anzeige: js/claim/spiel.js, Vertrag: docs/claim.md
import { html, put, $ } from '../util.js';
import { create } from '../claim/regeln.js';
import { R } from '../claim/basis.js';

function mount(el, v, send, ui) {
  let game = null, last = v, dead = false;
  put(el, html`<div class="claim claim-wait"><div role="status"><h2>Die Arena wird ausgerollt</h2><p>Einen Moment, gleich gehört dir der Keller.</p></div></div>`);
  const root = $('.claim', el);
  import('../claim/spiel.js').then(({ start }) => {
    if (dead || !root.isConnected) return;
    root.classList.remove('claim-wait'); // vor dem Start, damit das Canvas gleich die richtige Größe misst
    game = start(root, last, send, ui);
  }).catch(e => {
    if (dead || !root.isConnected) return; // Spiel wurde während des Ladens beendet
    console.error(e);
    dead = true;
    put(el, html`<div class="claim claim-wait"><div><h2>Die Arena klemmt</h2><p role="alert">Das Spiel konnte nicht geladen werden. Prüfe dein Internet und lade die Seite neu.</p></div></div>`);
  });
  return {
    update(n) { last = n; game?.update(n); },
    // Was vor dem Laden kommt, braucht niemand: Der Abgleich holt sich danach den ganzen Stand
    event(e) { if (typeof e?.k === 'string' && e.k.startsWith('claim')) game?.event(e); },
    close() { dead = true; game?.close(); game = null; },
  };
}

export default {
  id: 'claim', name: 'Keller-Claim', group: 'selfmade', color: 1, min: 1,
  save: true, loose: true, // zieht mit run.save() um, statt die Runde nachzuspielen
  resume: 3000, // nach der Pause kurz herunterzählen, sonst läuft man sofort in eine Spur
  fit: true, fold: true,
  open: true, // wer später kommt, steigt sofort ein
  unit: 'Punkte',
  desc: 'Zieh Linien, schließ Flächen und klau den anderen den Kellerboden.',
  how: `Lauf aus deiner Fläche heraus und zieh eine Spur. Kommst du zurück, gehört dir alles, was du umrundet hast, auch die Fläche der anderen. Kreuzt jemand deine offene Spur, bist du raus. Du lenkst mit Maus, WASD, Pfeiltasten oder Finger. Jedes Prozent Fläche bringt ${R.jeProzent} Punkte, jeder Kill ${R.jeKill}. Im Endlos-Modus zählt dein bestes Leben, im Showdown der Stand nach zwei Minuten.`,
  steps: [['stift', 'Spur ziehen', 'Raus aus deiner Fläche'], ['sog', 'Umrunden', 'Zurück, und alles ist deins'], ['krone', 'Krone holen', 'Größte Fläche führt']],
  settings: [
    { key: 'modus', label: 'Modus', options: [['endlos', 'Endlos'], ['showdown', '2-Minuten-Showdown']], def: 'endlos' },
    { key: 'ki', label: 'KI-Gegner', options: [[0, 'Keine'], [5, '5'], [9, '9']], def: 9 },
  ],
  marks: v => Object.fromEntries(v.leute.filter(f => !f.ki && f.lebt).map(f => [f.id, [`${Math.round(f.anteil)} %`, 'got']])),
  create, mount,
};
