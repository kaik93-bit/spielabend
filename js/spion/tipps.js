// Auswahl der Tipps für den Spion: drei wahre Aussagen, grob nach genau, nach allen bleiben mindestens zwei Wörter übrig.
import A from './aussagen-a.js';
import B from './aussagen-b.js';
import { shuffle, pick, norm } from '../util.js';

// Vergleichsschlüssel. Reine Emoji-Wörter wären nach norm() leer.
const key = w => norm(w) || w.toLowerCase();

// Wahre Aussagen zum Wort mit den Wörtern, auf die sie zutreffen
function wahre(cat, word) {
  const list = Object.hasOwn(A, cat) ? A[cat] : Object.hasOwn(B, cat) ? B[cat] : [];
  const k = key(word);
  return list.map(([t, woerter]) => ({ t, set: new Set(woerter.split(',').map(w => key(w.trim()))) })).filter(a => a.set.has(k));
}

export const passend = (cat, word) => wahre(cat, word).map(a => a.t);

const zeichen = new Intl.Segmenter('de');
const laenge = w => [...zeichen.segment(w.replace(/[\s-]/g, ''))].length;
const buchstaben = w => new Set(w.toLowerCase().match(/\p{L}/gu));
const BEREICHE = ['am', 'nz', 'af', 'gl', 'mr', 'sz', 'ah', 'iq', 'rz'];

// Aussagen aus dem Wort selbst, für eigene Wörter und dünne Daten
function ausDemWort(word) {
  const out = [];
  const add = (art, t, test) => { if (test(word)) out.push({ art, t, test }); };
  for (const n of [5, 8]) {
    add('laenge', `Es hat höchstens ${n} Zeichen`, w => laenge(w) <= n);
    add('laenge', `Es hat mindestens ${n + 1} Zeichen`, w => laenge(w) > n);
  }
  add('woerter', 'Es besteht aus mehreren Wörtern', w => /\s/.test(w.trim()));
  add('woerter', 'Es ist ein einziges Wort', w => !/\s/.test(w.trim()));
  add('strich', 'Es hat einen Bindestrich', w => w.includes('-'));
  add('zahl', 'Es enthält eine Zahl', w => /\p{Nd}/u.test(w));
  add('emoji', 'Es enthält ein Emoji', w => /\p{Extended_Pictographic}/u.test(w));
  for (const c of buchstaben(word)) {
    add('buchstabe', `Darin steckt ein ${c === 'ß' ? c : c.toUpperCase()}`, w => buchstaben(w).has(c));
  }
  for (const [von, bis] of BEREICHE) {
    add('anfang', `Es fängt mit ${von.toUpperCase()} bis ${bis.toUpperCase()} an`, w => {
      const c = norm(w)[0];
      return c >= von && c <= bis;
    });
  }
  return out;
}

// Beste Kombination aus k Aussagen, unter fast gleich guten zufällig. null, wenn keine geht.
function waehle(cands, k, gesamt) {
  const gut = [];
  let best = Infinity;
  function bewerte(combo) {
    const c = [...combo].sort((a, b) => b.hits.length - a.hits.length);
    let rest = c[0].hits;
    let p = Math.max(0, 6 - rest.length) + (rest.length === gesamt ? 10 : 0);
    for (let i = 1; i < k; i++) {
      const next = rest.filter(w => c[i].set.has(w));
      if (next.length < 2) return;
      if (next.length === rest.length) p += 10; // grenzt nicht weiter ein
      rest = next;
    }
    if (rest.length < 2) return;
    if (k > 1) p += Math.min(6, Math.max(0, c[k - 1].hits.length - 3));
    const arten = c.map(a => a.art).filter(Boolean);
    p += 5 * arten.length + 3 * (arten.length - new Set(arten).size);
    if (p < best) best = p;
    if (p <= best + 1) gut.push({ p, c });
  }
  (function baue(start, combo) {
    if (combo.length === k) return bewerte(combo);
    for (let i = start; i < cands.length; i++) baue(i + 1, [...combo, cands[i]]);
  })(0, []);
  return gut.length ? pick(gut.filter(g => g.p <= best + 1)).c.map(a => a.t) : null;
}

export function tipps(cat, word, alle) {
  const woerter = [...new Map(alle.map(w => [key(w), w])).values()];
  const keys = woerter.map(key);
  const geheim = word.toLowerCase();
  // Trefferliste je Aussage. Was das Wort verrät oder kaum passt, fliegt raus.
  const fertig = list => list.map(a => {
    const hits = a.test ? keys.filter((_, i) => a.test(woerter[i])) : keys.filter(x => a.set.has(x));
    return { ...a, hits, set: new Set(hits) };
  }).filter(a => a.hits.length >= 2 && a.hits.length < keys.length && !a.t.toLowerCase().includes(geheim));

  const echt = fertig(wahre(cat, word));
  const erst = waehle(shuffle(echt), 3, keys.length);
  if (erst) return erst;
  const pool = shuffle([...echt, ...fertig(ausDemWort(word))]);
  for (let k = 3; k > 0; k--) {
    const c = waehle(pool, k, keys.length);
    if (c) return c;
  }
  return [];
}
