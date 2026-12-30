// „Schlechte Antwort gewinnt“: Was ist neu? Vertrag: docs/schlecht.md
import { createStand } from '../stand.js';
export const standFuer = (root, v) => createStand(root, v, { diff, ticks: ['schreiben', 'wahl'] });

function diff(v, old, emit) {
  const neu = !old || old.phase !== v.phase || old.at !== v.at;
  if (neu && v.total - v.left < 1500) {
    if (v.phase === 'schreiben') emit('runde', { round: v.round, of: v.of });
    if (v.phase === 'zeigen') emit('duell', { at: v.at, of: v.duels });
    if (v.phase === 'wahl') emit('wahl', { can: v.can });
  }
  if (!old) return; // mitten hinein: nichts nachspielen
  for (const p of v.people) {
    const was = old.people.find(q => q.id === p.id);
    if (p.done && was && !was.done && old.phase === v.phase) emit('fertig', { id: p.id, me: p.me, done: v.done, all: v.all });
  }
  if (v.phase === 'zeigen' && v.shown > (neu ? 0 : old.shown)) emit('aufdecken', { side: v.shown - 1 });
  if (v.phase === 'aufloesung' && neu) {
    const s = v.sides, w = s.findIndex(x => x.win);
    emit('ergebnis', { winner: w < 0 ? null : w, id: s[w]?.id ?? null, sweep: v.sweep, tie: w < 0, walkover: v.walkover, me: s[w]?.me ? 'sieg' : s.some(x => x.me) ? 'niederlage' : null });
    for (const x of s) if (x.gain) emit('punkte', { id: x.id, me: x.me, gain: x.gain, side: s.indexOf(x) });
  }
}
