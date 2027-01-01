// Schätz-Duell: gemeinsamer Stand (gameState) und Ereignisse (eventBus) im Browser. Vertrag: docs/schaetz.md
// Der Stand kommt vom Gastgeber als view. take() vergleicht mit dem vorigen und meldet, was neu ist.
export function createStand(root, first) {
  const ears = new Map();
  let ends = 0, sec = 0, timer = 0, dead = false;
  const stand = {
    view: first,
    left: () => stand.view.paused ? stand.view.left : Math.max(0, ends - performance.now()), // ms bis zum Ende der Phase
    on(name, fn) { ears.set(name, [...ears.get(name) ?? [], fn]); },
    emit(name, data = {}) {
      for (const fn of ears.get(name) ?? []) { try { fn(data); } catch (e) { console.error('Schätz-Duell', name, e); } }
    },
    take, close,
  };
  function take(v) {
    if (dead) return;
    const old = started ? stand.view : null; // null: gerade dazugekommen oder neue Frage
    started = true;
    stand.view = v;
    ends = performance.now() + v.left;
    stand.emit('stand', { view: v, old });
    if (!old) {
      if (v.phase === 'frage' && v.total - v.left < 1500) stand.emit('frage', { n: v.n, of: v.of });
      return; // mitten hinein: nichts nachspielen
    }
    for (const p of v.people) {
      const was = old.people.find(q => q.id === p.id);
      if (p.done && was && !was.done) stand.emit('getippt', { id: p.id, me: p.me, done: v.done, all: v.all });
    }
    if (v.phase === 'auf' && old.phase !== 'auf') stand.emit('buehne', { of: v.steps });
    for (const p of v.people.filter(p => p.open && !old.people.find(q => q.id === p.id)?.open)) {
      stand.emit('aufdecken', { id: p.id, me: p.me, step: v.step, of: v.steps, last: v.step === v.steps, wild: p.wild });
    }
    if (v.phase === 'wahr' && old.phase !== 'wahr') {
      const me = v.people.find(p => p.me);
      stand.emit('wahr', {
        answer: v.answer, winners: v.people.filter(p => p.win).map(p => p.id), worst: v.people.find(p => p.worst)?.id ?? null,
        me: me ? { win: me.win, exact: me.exact, worst: me.worst, gain: me.gain } : null,
      });
      for (const p of v.people) if (p.gain) stand.emit('punkte', { id: p.id, me: p.me, gain: p.gain, exact: p.exact, joker: p.joker });
    }
  }
  let started = false;
  function close() {
    if (dead) return;
    dead = true;
    clearInterval(timer);
    stand.emit('ende');
    ears.clear();
  }
  timer = setInterval(() => {
    if (!root.isConnected) return close();
    if (!started || stand.view.paused) return;
    const left = stand.left(), now = Math.ceil(left / 1000);
    stand.emit('zeit', { left, total: stand.view.total });
    if (stand.view.phase === 'frage' && now !== sec && now > 0 && now <= 5) stand.emit('sekunde', { sec: now });
    sec = now;
  }, 100);
  return stand;
}
