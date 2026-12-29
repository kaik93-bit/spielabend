// Spielt jedes Spiel mehrfach mit Gastgeber + 3 Bots durch, mit simulierter Uhr (dauert Sekunden).
let now = 0, seq = 0;
const jobs = new Map();
Date.now = () => now;
globalThis.setTimeout = (fn, ms = 0) => { jobs.set(++seq, { at: now + ms, fn }); return seq; };
globalThis.setInterval = (fn, ms) => { jobs.set(++seq, { at: now + ms, fn, ms }); return seq; };
globalThis.clearTimeout = globalThis.clearInterval = id => jobs.delete(id);
globalThis.sessionStorage = { setItem() {}, getItem: () => null, removeItem() {} };
globalThis.window = { Peer: class { on(e, f) { if (e === 'open') queueMicrotask(f); } destroy() {} } };
const flush = async () => { for (let i = 0; i < 4; i++) await null; };
async function step() {
  const [id, j] = [...jobs].reduce((a, b) => (b[1].at < a[1].at ? b : a));
  now = j.at;
  if (j.ms) j.at += j.ms; else jobs.delete(id);
  j.fn();
  await flush();
}
const { Host } = await import('../js/host.js');
const { GAMES } = await import('../js/games/index.js');
const check = (ok, msg) => { if (!ok) { console.error('FEHLER:', msg); process.exit(1); } };

for (const g of GAMES) for (let run = 0; run < 20; run++) {
  let state; const seen = new Set(), toasts = new Set();
  const h = new Host({ code: 'ABCDE', name: 'Ich', onState: s => { state = s; if (s.game) seen.add(s.game.view.phase); }, onEvent: e => e.k === 'toast' && toasts.add(e.text), onOpen() {}, onFail() { check(false, 'Raum'); } });
  await flush();
  h.act('p1', { room: 'bots' }); h.act('p1', { room: 'pick', id: g.id }); h.act('p1', { room: 'start' });
  await flush();
  check(state.players.length === 4 && state.game, g.id + ' startet nicht');
  const t0 = now;
  let doubted = false;
  while (!state.podium) {
    check(now - t0 < 3600e3, g.id + ' endet nicht');
    await step();
    const v = state.game?.view;
    if (g.id === 'stadt' && v?.phase === 'review' && !v.ready) {
      // Ein Zweifel des Gastgebers muss reichen, weil die Bots mitziehen
      const row = v.table[0].find(r => r.text && !r.me);
      if (row && !row.voted) h.act('p1', { a: 'veto', i: 0, p: row.id });
      else if (row && !row.ok) { doubted = true; h.act('p1', { a: 'ready', r: v.round }); }
      else if (!row) h.act('p1', { a: 'ready', r: v.round });
      await flush();
    }
  }
  if (g.id === 'stadt') check(doubted, 'Zweifel greift nicht');
  if (g.id === 'malen') check(toasts.size >= 6, 'Wort wird nicht eingeblendet');
  if (g.id !== 'stadt') check(state.podium.list.some(p => p.score > 0) || g.id === 'quiz', g.id + ' ohne Punkte');
  if (run === 0) console.log(g.id, [...seen].join(' > '), state.podium.list.map(p => `${p.name} ${p.score}`).join(', '), `(${Math.round((now - t0) / 1000)} s Spielzeit)`);
  h.act('p1', { room: 'lobby' }); h.act('p1', { room: 'bots' }); await flush();
  check(state.players.length === 1, 'Bots lassen sich nicht entfernen');
  h.close();
}
console.log('Alles in Ordnung');
process.exit(0);
