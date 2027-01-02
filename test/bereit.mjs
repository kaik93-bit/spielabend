// Bereit, Start erzwingen und Countdown: für jedes Spiel. Simulierte Uhr.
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
const ok = (c, msg, d = '') => { n++; if (!c) { bad++; console.error('FEHLER: ' + msg, d); } };
console.warn = (...a) => ok(false, 'Warnung', a.map(x => x?.stack ?? x).join(' '));
const { FIREBASE } = await import('../js/online-config.js');
Object.assign(FIREBASE, { apiKey: '', projectId: '' });
const { Host } = await import('../js/host.js');
const { GAMES } = await import('../js/games/index.js');
for (const def of GAMES) {
  const say = m => `${def.id}: ${m}`;
  let mine = null;
  const h = new Host({ code: 'ABCDE', name: 'Kai', fig: { c: 1 }, onState: s => { mine = s; }, onEvent() {}, onOpen() {}, onFail() {} });
  const wire = name => {
    const c = { open: true, state: null, close() {}, send(s) { const m = JSON.parse(s); if (m.t === 'state') c.state = m.state; } };
    c.act = m => h.receive(c, { t: 'act', m });
    c.join = () => h.receive(c, { t: 'hello', token: 't-' + name, name, fig: { c: 2 } });
    c.join(); return c;
  };
  const host = m => h.act('p1', m), ready = (on = true) => ({ me: 'ready', on });
  const anna = wire('Anna'), ben = wire('Ben'); await wait(0);
  host(ready()); anna.act(ready()); await wait(0);
  ok(!mine.chosen && !mine.players.some(p => p.ready), say('bereit, obwohl nichts ausgesucht ist'));
  host({ room: 'door', id: def.group ?? 'klassiker' }); host({ room: 'pick', id: def.id }); await wait(0);
  ok(mine.chosen && anna.state.chosen && !mine.count, say('nicht ausgesucht'));
  for (const on of [1, 'ja', null, undefined]) anna.act({ me: 'ready', on });
  anna.act({ room: 'force' }); await wait(0); ok(!mine.players.some(p => p.ready) && !mine.count, say('Unsinn oder Gast erzwingt'));
  host(ready()); anna.act(ready()); await wait(0); ok(!mine.count && mine.players.filter(p => p.ready).length === 2, say('startet zu früh'));
  ben.act(ready()); await wait(0);
  ok(mine.count?.left === 10000 && !mine.count.forced && ben.state.count.left === 10000 && !mine.game, say('kein Countdown'), JSON.stringify(mine.count));
  // Zurücknehmen hält an
  await wait(5000); ben.act(ready(false)); await wait(0); ok(!mine.count, say('läuft trotz Rückzieher'));
  await wait(20000); ok(!mine.game, say('startet trotz Rückzieher'));
  ben.act(ready()); await wait(9900); ok(!mine.game, say('startet vor 10 Sekunden')); await wait(200);
  ok(mine.game?.id === def.id && !mine.count && mine.players.every(p => !p.ready), say('startet nicht'));
  host({ room: 'stop' }); await wait(0); ok(!mine.game && !mine.count, say('nach dem Beenden'));
  // Erzwingen: Rückzieher egal, Gastgeber kann abbrechen
  host({ room: 'force' }); await wait(0); ok(mine.count?.forced, say('Erzwingen geht nicht'));
  anna.act(ready()); await wait(1000); anna.act(ready(false)); await wait(0); ok(mine.count?.left === 9000, say('Gast hält erzwungenen Start auf'));
  host({ room: 'halt' }); await wait(12000); ok(!mine.count && !mine.game, say('Abbrechen'));
  host({ room: 'force' }); await wait(10100); ok(mine.game, say('erzwungener Start')); host({ room: 'stop' });
  // Anderes Spiel oder Tür zu: alles auf Anfang
  for (const act of [{ room: 'pick', id: GAMES.find(g => g !== def).id }, { room: 'door', id: null }]) {
    host({ room: 'door', id: def.group ?? 'klassiker' }); host({ room: 'pick', id: def.id });
    for (const a of [host, anna.act, ben.act]) a(ready());
    await wait(3000); ok(mine.count, say('Countdown')); host(act); await wait(12000);
    ok(!mine.count && !mine.game && !mine.players.some(p => p.ready), say('läuft nach dem Wechsel weiter'), act.room);
  }
  // Zuschauer zählen nicht, wer neu lädt bleibt bereit, wer ganz geht hält niemanden auf
  host({ room: 'door', id: def.group ?? 'klassiker' }); host({ room: 'pick', id: def.id }); host({ room: 'bots' });
  ben.act({ me: 'watch', on: true }); host(ready()); anna.act(ready()); await wait(0); ok(mine.count, say('wartet auf Zuschauer'));
  h.offline(anna); await wait(500); anna.join(); await wait(0); ok(mine.count, say('Neuladen bricht ab'));
  ben.act({ me: 'watch', on: false }); await wait(0); ok(!mine.count, say('zählt trotz neuem Mitspieler'));
  h.offline(ben); await wait(8100); ok(mine.count, say('wartet auf jemanden, der weg ist'));
  host({ room: 'give', id: 'p2', stay: true, token: 'x' }); await wait(12000); ok(!mine.count && !mine.game, say('startet während der Übergabe')); await wait(5000);
  h.close(); jobs.clear();
}
{ // Zu wenige Leute, Nochmal
  let mine = null;
  const h = new Host({ code: 'ABCDE', name: 'Kai', fig: { c: 1 }, onState: s => { mine = s; }, onEvent() {}, onOpen() {}, onFail() {} });
  h.act('p1', { room: 'door', id: 'klassiker' }); h.act('p1', { room: 'pick', id: 'spion' }); h.act('p1', { me: 'ready', on: true }); h.act('p1', { room: 'force' });
  await wait(12000); ok(!mine.count && !mine.game, 'allein startet der Spion');
  h.act('p1', { room: 'bots' }); await wait(0); ok(mine.count, 'mit Testspielern geht es nicht los'); await wait(10100); ok(mine.game, 'Allein testen');
  h.podium = { name: 'x', list: [] }; h.end(); h.act('p1', { room: 'lobby', again: true }); await wait(0); ok(!mine.podium && mine.count, 'Nochmal');
  h.close();
}
console.log(bad ? `${n} Prüfungen, ${bad} Fehler` : `${n} Prüfungen, alles in Ordnung`);
process.exit(bad ? 1 : 0);
