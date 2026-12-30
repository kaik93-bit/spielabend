// Schlechte Antwort gewinnt: Testspieler. Muster: PLAY in js/bots.js, Vertrag: docs/schlecht.md
import { botAntwort } from './prompts.js';

const rand = (a, b) => a + Math.random() * (b - a);

export function bot(v, mem, age) {
  if (v.watch) return [];
  // mem gilt für die ganze Runde (view.key), darum je Phase und Duell selbst die Zeit merken
  const step = `${v.phase} ${v.at}`;
  if (mem.step !== step) Object.assign(mem, { step, from: age, wait: null });
  const since = age - mem.from;

  if (v.phase === 'schreiben') {
    const open = v.tasks.filter(t => t.text == null);
    if (!open.length) return [];
    // Zwischen 4 s und etwa 70 % der Zeit; bei zwei Aufgaben nacheinander
    if (mem.wait == null) {
      const last = Math.max(4000, (v.total || 45000) * 0.7);
      mem.wait = open.length > 1 ? rand(4000, (4000 + last) / 2) : rand(4000, last);
      mem.next = open.length > 1 ? rand((4000 + last) / 2, last) : null;
    }
    const due = open.length < v.tasks.length ? mem.next ?? mem.wait : mem.wait;
    const t = open[0];
    return since >= due && mem.once(`antwort ${v.round} ${t.i}`) ? [{ a: 'antwort', r: v.round, i: t.i, t: botAntwort(t.q) }] : [];
  }

  if (v.phase === 'wahl' && v.can && v.choice == null) {
    mem.wait ??= rand(2000, 8000);
    return since >= mem.wait && mem.once(`stimme ${v.round} ${v.at}`) ? [{ a: 'stimme', r: v.round, d: v.at, s: Math.random() < 0.5 ? 0 : 1 }] : [];
  }
  return [];
}
