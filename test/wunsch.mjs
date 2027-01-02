// Wünsche fürs nächste Spiel: echter Gastgeber, Gäste und Testspieler. Simulierte Uhr.
let now = Date.parse('2026-12-31T20:00:00'), seq = 0;
const T0 = now, jobs = new Map();
Date.now = () => Math.floor(now);
performance.now = () => now - T0;
globalThis.setTimeout = (fn, ms = 0) => { jobs.set(++seq, { at: now + ms, fn }); return seq; };
globalThis.setInterval = (fn, ms) => { jobs.set(++seq, { at: now + ms, fn, ms }); return seq; };
globalThis.clearTimeout = globalThis.clearInterval = id => jobs.delete(id);
globalThis.Worker = undefined; // der Takt soll über die simulierte Uhr laufen
for (const k of ['localStorage', 'sessionStorage']) {
  const m = new Map();
  Object.defineProperty(globalThis, k, { value: { getItem: x => m.get(x) ?? null, setItem: (x, v) => m.set(x, String(v)), removeItem: x => m.delete(x) }, configurable: true });
}
globalThis.window = { Peer: class { on(e, f) { if (e === 'open') queueMicrotask(f); } destroy() {} } };
globalThis.fetch = async () => { throw new Error('kein Netz im Test'); };
const flush = async () => { for (let i = 0; i < 4; i++) await null; };
async function wait(ms) {
  const end = now + ms;
  for (;;) {
    let id = 0, j = null;
    for (const [i, k] of jobs) if (k.at <= end && (!j || k.at < j.at)) { id = i; j = k; }
    if (!j) break;
    now = Math.max(now, j.at);
    if (j.ms) j.at += j.ms; else jobs.delete(id);
    j.fn();
    await flush();
  }
  now = end;
  await flush();
}
let n = 0, bad = 0;
const ok = (c, msg, detail = '') => { n++; if (!c) { bad++; console.error('FEHLER: ' + msg, detail); } };
console.warn = (...a) => ok(false, 'Warnung', a.join(' '));
const { FIREBASE } = await import('../js/online-config.js');
Object.assign(FIREBASE, { apiKey: '', projectId: '' }); // der Test spricht nie mit einer echten Datenbank
const { Host } = await import('../js/host.js');
const { GAMES } = await import('../js/games/index.js');

const open = saved => {
  const r = { mine: null };
  r.h = new Host({ code: 'ABCDE', saved, name: 'Kai', fig: { c: 1 }, onState: s => { r.mine = s; }, onEvent() {}, onOpen() {}, onFail() {} });
  r.want = name => r.mine.players.find(p => p.name === name)?.want;
  r.guest = name => {
    const c = { open: true, state: null, close() {}, send(s) { const m = JSON.parse(s); if (m.t === 'state') c.state = m.state; } };
    c.act = m => r.h.receive(c, { t: 'act', m });
    c.join = () => r.h.receive(c, { t: 'hello', token: 'token-' + name, name, fig: { c: 2 } });
    c.join(); return c;
  };
  return r;
};
let r = open();
r.h.act('p1', { room: 'bots' }); await wait(0);
ok(r.mine.players.filter(p => p.bot).every(p => GAMES.some(g => g.id === p.want)), 'Testspieler wünschen sich nichts');
const anna = r.guest('Anna'), ben = r.guest('Ben'); await wait(0);
ok(r.mine.players.every(p => p.want === null), 'Testspieler zählen trotz echter Gäste', JSON.stringify(r.mine.players.map(p => p.want)));
for (const g of GAMES) { anna.act({ me: 'want', id: g.id }); await wait(0); ok(r.want('Anna') === g.id && ben.state.players.find(p => p.name === 'Anna').want === g.id, 'Stimme kommt nicht an', g.id); }
ben.act({ me: 'want', id: 'quiz' }); await wait(0);
for (const id of ['gibtsnicht', 7, undefined, {}, ['quiz'], '__proto__', 'meme', 'pfand']) ben.act({ me: 'want', id });
await wait(0); ok(r.want('Ben') === 'quiz', 'Unsinn angenommen', r.want('Ben'));
r.h.act('p1', { me: 'want', id: 'quiz' }); await wait(0); ok(r.want('Kai') === null, 'Gastgeber stimmt ab');
ben.act({ me: 'want', id: null }); await wait(0); ok(r.want('Ben') === null, 'Zurücknehmen');
ben.act({ me: 'want', id: 'spion' }); ok(r.h.picked === GAMES[0].id, 'Stimme ändert die Auswahl');
// Neu laden: Stimme bleibt, solange jemand weg ist zählt sie nicht
r.h.offline(ben); await wait(100); ok(r.want('Ben') === null, 'Abwesende zählen');
ben.join(); await wait(0); ok(r.want('Ben') === 'spion', 'Stimme beim Neuladen weg');
const saved = JSON.parse(sessionStorage.getItem('kellerkinder-host'));
ok(saved.players.find(p => p.name === 'Ben').want === 'spion', 'Stimme nicht gesichert');
// Start räumt auf, im Spiel wird nicht abgestimmt, danach neu
r.h.act('p1', { room: 'pick', id: 'quiz' }); r.h.act('p1', { room: 'start' }); await wait(50);
ok(r.mine.game && r.mine.players.every(p => p.want === null), 'Stimmen nach dem Start');
anna.act({ me: 'want', id: 'quiz' }); await wait(0); ok(r.want('Anna') === null, 'Abstimmen im Spiel');
r.h.act('p1', { room: 'stop' }); await wait(0);
anna.act({ me: 'want', id: 'malen' }); await wait(0); ok(r.want('Anna') === 'malen', 'danach neu abstimmen');
r.h.close(); jobs.clear();
// Gastgeber lädt neu
r = open(saved); await wait(0);
ok(r.h.players.find(p => p.name === 'Ben').want === 'spion', 'Stimme nach dem Neuladen des Gastgebers weg');
r.h.close();
console.log(bad ? `${n} Prüfungen, ${bad} Fehler` : `${n} Prüfungen, alles in Ordnung`);
process.exit(bad ? 1 : 0);
