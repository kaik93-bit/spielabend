// Pfand-Chaos: Eintrag für den Raum. Regeln: js/pfand/regeln.js, Preise: js/pfand/zahlen.js, 3D und Bedienung: js/pfand/spiel.js
import { html, put, $ } from '../util.js';
import { create } from '../pfand/regeln.js';
import { griffMs, zahl } from '../pfand/zahlen.js';

const rand = (a, b) => a + Math.random() * (b - a);

// Testspieler: klicken wie Menschen in Schüben. Eingekauft wird nur von echten Leuten.
function bot(v, mem, age) {
  if (v.watch || v.phase !== 'sammeln') return [];
  const out = [];
  mem.next ??= rand(800, 2500);
  mem.schub ??= Math.round(rand(8, 25));
  if (age - mem.next > 3000) mem.next = age; // nach einer Unterbrechung nichts nachholen
  let n = 0;
  while (mem.next <= age) {
    n++;
    mem.next += Math.max(griffMs(v.s) * 1.15, rand(260, 480));
    if (--mem.schub < 1) { mem.schub = Math.round(rand(8, 25)); mem.next += rand(1500, 5000); }
  }
  if (n) out.push({ a: 'griff', n });
  // Die Gold-Dose holen sie selten und erst spät, damit man selbst eine Chance hat
  if (v.gold && mem.gold !== v.gold.id) { mem.gold = v.gold.id; mem.holt = Math.random() < 0.12 ? age + rand(4000, 7000) : Infinity; }
  if (v.gold && age >= mem.holt) { mem.holt = Infinity; out.push({ a: 'gold', id: v.gold.id }); }
  return out;
}

// Die 3D-Technik ist groß und wird erst geladen, wenn wirklich jemand spielt
function mount(el, v, send, ui) {
  let game = null, last = v, dead = false;
  put(el, html`<div class="pfand pfand-wait"><div role="status"><h2>Die Garage wird aufgeschlossen</h2><p>Einen Moment, eine Milliarde Dosen rollt an.</p></div></div>`);
  const root = $('.pfand', el);
  import('../pfand/spiel.js').then(async ({ start }) => {
    if (dead || !root.isConnected) return;
    const g = await start(root, last, send, ui);
    if (dead) return g.close?.();
    root.classList.remove('pfand-wait');
    game = g;
    game.update(last);
  }).catch(e => {
    if (dead || !root.isConnected) return; // Spiel wurde während des Ladens beendet
    console.error(e);
    dead = true;
    put(el, html`<div class="pfand pfand-wait"><div><h2>3D klappt hier nicht</h2><p role="alert">${e.message === 'webgl' ? 'Dein Browser kann gerade kein 3D anzeigen. Schalte in den Browser-Einstellungen die Hardwarebeschleunigung ein.' : 'Das Spiel konnte nicht geladen werden. Prüfe dein Internet und lade die Seite neu.'}</p></div></div>`);
  });
  return {
    update(n) { last = n; game?.update(n); },
    // Ereignisse von vor dem Laden braucht niemand, der ganze Stand steckt in der Ansicht
    event(e) { if (typeof e?.k === 'string' && e.k.startsWith('pfand')) game?.event(e); },
    close() { dead = true; game?.close?.(); game = null; },
  };
}

export default {
  id: 'pfand', name: 'Pfand-Chaos', group: 'selfmade', color: 4, min: 1,
  fit: true, fold: 'zu',
  open: true, // wer später kommt, packt sofort mit an
  coop: true, // alle zusammen: keine Siege und Niederlagen
  unit: 'Punkte',
  desc: 'Eine Milliarde leere Dosen in der Garage: Räumt den Berg gemeinsam ab.',
  how: 'Klicke auf den Berg oder drücke die Leertaste, um Dosen in den Pfandautomaten zu werfen. Wer schnell bleibt, baut eine Combo auf. Vom Pfand kauft ihr zusammen Helfer und immer größere Maschinen. Rollt eine goldene Dose aus dem Berg, klick sie an: Dann gibt es für alle 15 Sekunden lang fünffachen Pfand. Der Spielstand bleibt beim Gastgeber gespeichert.',
  steps: [['blitz', 'Greifen', 'Schnell klicken gibt Combo'], ['hoch', 'Ausbauen', 'Vom Kumpel bis zum LKW'], ['stern', 'Gold-Dose', '15 Sekunden fünffach Pfand']],
  settings: [{ key: 'slot', label: 'Spielstand', options: [[1, 'Garage 1'], [2, 'Garage 2'], [3, 'Garage 3']], def: 1 }],
  marks: v => Object.fromEntries(v.team.filter(p => p.dosen >= 1).map(p => [p.id, [zahl(Math.floor(p.dosen)), 'got']])),
  bot, create, mount,
};
