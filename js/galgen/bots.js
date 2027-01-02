// Keller-Galgen: Testspieler. Sie sehen nur ihre eigene view und den bekannten Wortpool. Vertrag: docs/galgen.md
import { pick } from '../util.js';
import { gross, istBuchstabe, taste, tasten } from './buchstaben.js';
import { KATEGORIEN, WOERTER } from './wordPool.js';

const rand = (a, b) => a + Math.random() * (b - a);
const HAEUFIG = [...'ENISRATDHULCGMOBWFKZPVÜÄÖẞJYXQ']; // Deutsch, häufigste zuerst

// Welche Wörter aus dem Pool passen zu dem, was zu sehen ist?
function passend(v) {
  const kat = KATEGORIEN.find(k => k[1] === v.cat)?.[0];
  return WOERTER.flatMap(([k, wort]) => {
    const w = [...gross(wort)];
    if (kat && k !== kat || w.length !== v.slots.length) return [];
    return w.every((c, i) => {
      const s = v.slots[i];
      return s.c !== null ? s.c === c : istBuchstabe(c) && !v.keys[taste(c, v.umlaut)];
    }) ? [w] : [];
  });
}

function buchstabe(v) {
  const frei = tasten(v.umlaut).filter(l => !v.keys[l]);
  const oft = HAEUFIG.filter(l => frei.includes(l));
  if (Math.random() < 0.15) return pick(frei); // mal daneben
  // Erst wenn etwas zu sehen ist, denkt er über passende Wörter nach
  if (v.slots.filter(s => !s.fix && s.c).length >= 2 && Math.random() < 0.5) {
    const count = new Map();
    for (const w of passend(v)) for (const l of new Set(w.map(c => taste(c, v.umlaut)))) if (frei.includes(l)) count.set(l, (count.get(l) ?? 0) + 1);
    const best = [...count].sort((a, b) => b[1] - a[1])[0];
    if (best) return best[0];
  }
  return pick(oft.slice(0, 5)) ?? pick(frei);
}

function joker(v, mem) {
  if (!v.jokers?.left || Math.random() > (v.max - v.misses <= 2 ? 0.4 : 0.12)) return null;
  const offen = v.slots.filter(s => !s.fix && !s.c).length;
  const passt = {
    falle: v.people.some(p => !p.me && !p.out && p.open > 0),
    buchstabe: offen >= 3,
    dimmer: offen >= 2,
    tipp: v.misses >= 2,
  };
  const t = pick(Object.keys(passt).filter(t => passt[t] && !v.jokers.used.includes(t)));
  return t && mem.once('joker ' + t) ? t : null;
}

export function bot(v, mem, age) {
  if (v.watch) return [];
  // mem gilt für die ganze Runde (view.key), darum je Phase selbst die Zeit merken
  const pace = () => v.mode === 'duell' ? rand(3000, 6000) : rand(5000, 9000);
  if (mem.phase !== v.phase) Object.assign(mem, { phase: v.phase, next: age + (v.phase === 'reveal' ? rand(800, 1300) : pace()) });
  if (age < mem.next) return [];
  if (v.phase === 'reveal') return mem.once('weiter') ? [{ a: 'weiter', r: v.round }] : [];
  if (v.phase !== 'raten' || !v.can) return [];
  mem.next = age + pace();
  const t = joker(v, mem);
  if (t) return [{ a: 'joker', r: v.round, t }];
  const l = buchstabe(v);
  return l ? [{ a: 'rate', r: v.round, l }] : [];
}
