// Testspieler beim Spion. Jeder nutzt nur, was in seiner view steht (und die öffentlichen Wortlisten).
import { pick, norm } from '../util.js';
import { SPY_WORDS } from '../games/woerter.js';
import { passend } from './tipps.js';

const HINTS = ['Kennt jeder', 'Mag ich', 'Hatte ich gestern', 'Eher groß', 'Ganz typisch', 'Oft im Sommer', 'Denk an früher', 'Macht Spaß', 'Lieber nicht', 'Na klar'];
const MAX = 45;          // mehr Zeichen lassen die Regeln nicht durch
const USE_TIP = 0.45;    // so oft verwendet ein Spion einen Tipp, sonst redet er allgemein (und fällt eher auf)
const PLAIN = 0.15;      // so oft redet auch ein Nicht-Spion allgemein, damit das allein nichts verrät
const BUY = 0.3;         // so oft holt ein Spion in einer Runde einen weiteren Tipp
const ODD = 8;           // so viel verdächtiger ist ein Hinweis, der nicht zum eigenen Wort passt
const rand = (a, b) => a + Math.random() * (b - a);

// Nur Texte, die noch niemand gesagt hat
function fresh(v, list) {
  const used = new Set(v.people.map(p => norm(p.said ?? '')));
  return list.filter(t => !used.has(norm(t)));
}

function hint(v) {
  const general = () => { const free = fresh(v, HINTS); return pick(free.length ? free : HINTS); };
  if (v.role === 'spy') {
    const tips = fresh(v, v.tipps?.list ?? []).filter(t => t.length <= MAX);
    return tips.length && Math.random() < USE_TIP ? pick(tips) : general();
  }
  const true_ = fresh(v, passend(v.cat, v.word)).filter(t => t.length <= MAX);
  if (!true_.length || Math.random() < PLAIN) return general();
  // Je mehr Wörter eine Aussage trifft, desto weniger verrät sie: aus der vageren Hälfte wählen
  const all = (SPY_WORDS[v.cat] ?? []).map(w => passend(v.cat, w));
  const hits = t => all.filter(l => l.includes(t)).length;
  const vague = true_.map(t => [hits(t), t]).sort((a, b) => b[0] - a[0]);
  return pick(vague.slice(0, Math.max(3, Math.ceil(vague.length / 2))))[1];
}

// Los unter den anderen. Wer etwas Unpassendes gesagt hat, hat mehr Lose.
// Wer nichts sagen konnte (Menschen), zählt wie ein passender Hinweis.
function suspect(v) {
  const others = v.people.filter(p => !p.me && !v.mates.includes(p.name));
  const known = v.role === 'crew' ? passend(v.cat, v.word) : [];
  const weight = p => known.length && p.said && !known.includes(p.said) ? ODD : 1;
  let at = Math.random() * others.reduce((sum, p) => sum + weight(p), 0);
  return others.find(p => (at -= weight(p)) < 0) ?? pick(others);
}

// Das Wort, zu dem die meisten eigenen Tipps passen, bei Gleichstand (oder ohne Treffer) Zufall
function guess(v) {
  const tips = v.tipps?.list ?? [];
  const scored = v.options.map(w => { const l = passend(v.cat, w); return [tips.filter(t => l.includes(t)).length, w]; });
  const best = Math.max(...scored.map(s => s[0]));
  return pick(scored.filter(s => s[0] === best))[1];
}

export function bot(v, mem, age, h) {
  if (v.paused) return [];
  mem.wait ??= rand(1500, 4000);
  const out = [];
  // Weiteren Tipp holen: läuft nebenher, damit sich an den Wartezeiten nichts ändert
  if (v.phase === 'talk' && v.role === 'spy' && v.tipps?.kann && age >= mem.wait && mem.once('tipp') && Math.random() < BUY) {
    out.push({ a: 'tipp', r: v.round, n: v.tipps.list.length });
  }
  if (v.phase === 'talk' && h.hostView().ready && mem.once('ready')) return [...out, { a: 'ready', r: v.round }];
  // Nach der Auflösung drängeln sie nicht, sondern ziehen mit dem Gastgeber mit
  if (v.phase === 'reveal') return v.role !== 'watch' && h.hostView().ready && mem.once('weiter') ? [{ a: 'weiter', r: v.round }] : out;
  if (v.phase === 'talk') { // Hinweis erst, wenn er an der Reihe ist
    if (!v.people.some(p => p.me && p.turn)) return out;
    if (mem.lap !== v.lap) { mem.lap = v.lap; mem.from = age; } // jede Fragerunde neu überlegen
    if (age - mem.from < mem.wait) return out;
  }
  if (age < mem.wait || !mem.once('go' + (v.phase === 'talk' ? v.lap : ''))) return out;
  if (v.phase === 'talk' && v.role !== 'watch') out.push({ a: 'say', r: v.round, h: hint(v) });
  else if (v.phase === 'vote' && v.role !== 'watch') out.push({ a: 'vote', p: suspect(v).id });
  else if (v.canGuess) out.push({ a: 'guess', g: guess(v) });
  return out;
}
