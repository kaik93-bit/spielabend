// Gemeinsamer Stand (gameState) und Ereignisse (eventBus) für Spiele mit fit. Muster: js/schaetz/stand.js
// Der Gastgeber schickt view, take() meldet Unterschiede. diff(v, old, emit) steht je Spiel in dessen ereignisse.js.
// ticks: Phasen, in denen die letzten 5 Sekunden als 'sekunde' gemeldet werden.
export function createStand(root, first, { diff, ticks = [] }) {
  const ears = new Map();
  let ends = 0, sec = 0, timer = 0, dead = false, started = false;
  const stand = {
    view: first,
    left: () => stand.view.paused ? stand.view.left : Math.max(0, ends - performance.now()), // ms bis zum Ende der Phase
    on(name, fn) { ears.set(name, [...ears.get(name) ?? [], fn]); },
    emit(name, data = {}) {
      for (const fn of ears.get(name) ?? []) { try { fn(data); } catch (e) { console.error('Spiel', name, e); } }
    },
    take(v) {
      if (dead) return;
      const old = started ? stand.view : null; // null: gerade dazugekommen oder neu aufgebaut
      started = true;
      stand.view = v;
      ends = performance.now() + v.left;
      stand.emit('stand', { view: v, old });
      diff(v, old, stand.emit);
    },
    close() {
      if (dead) return;
      dead = true;
      clearInterval(timer);
      stand.emit('ende');
      ears.clear();
    },
  };
  timer = setInterval(() => {
    if (!root.isConnected) return stand.close();
    if (!started || stand.view.paused) return;
    const left = stand.left(), now = Math.ceil(left / 1000);
    stand.emit('zeit', { left, total: stand.view.total });
    if (ticks.includes(stand.view.phase) && now !== sec && now > 0 && now <= 5) stand.emit('sekunde', { sec: now });
    sec = now;
  }, 100);
  return stand;
}
