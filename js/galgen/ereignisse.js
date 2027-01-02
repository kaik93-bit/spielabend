// Keller-Galgen: Was ist neu? Vertrag: docs/galgen.md
import { createStand } from '../stand.js';
export const standFuer = (root, v) => createStand(root, v, { diff, ticks: ['wort', 'raten'] });

function diff(v, old, emit) {
  const neu = !old || old.phase !== v.phase || old.round !== v.round;
  if (neu && v.total - v.left < 1500) {
    if (v.phase === 'wort') emit('wort', { mine: v.master });
    if (v.phase === 'raten') emit('runde', { round: v.round, of: v.of });
  }
  if (!old || old.round !== v.round) return; // mitten hinein: nichts nachspielen
  const z = v.last;
  if (z && z.n !== old.last?.n) {
    if (z.ok) emit('treffer', { l: z.l, id: z.id, me: z.me, slots: z.slots, combo: v.combo });
    else emit('niete', { l: z.l, id: z.id, me: z.me, lost: z.lost, misses: v.misses, max: v.max });
  }
  if (v.jokerLast && v.jokerLast.n !== old.jokerLast?.n) emit('joker', { ...v.jokerLast });
  if (v.trap && !old.trap) emit('falle', {});
  if (v.mode === 'duell') for (const p of v.people) {
    const was = old.people.find(q => q.id === p.id);
    if (!was || p.me) continue;
    if (p.out && !was.out) emit('gegner', { id: p.id, kind: 'raus' });
    else if (p.misses > was.misses) emit('gegner', { id: p.id, kind: 'niete' });
    else if (p.open > was.open) emit('gegner', { id: p.id, kind: 'treffer' });
  }
  if (v.phase === 'reveal' && neu && v.result) {
    emit('ergebnis', { ...v.result, streak: v.streak });
    for (const g of v.result.gains) if (g.gain) emit('punkte', { ...g, me: v.people.some(p => p.me && p.id === g.id) });
  }
}
