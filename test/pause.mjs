// Pause in jedem Spiel: echter Gastgeber, Gäste, Testspieler und ein Zuschauer. Simulierte Uhr.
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
let n = 0;
const bad = new Map();
const ok = (c, msg, detail = '') => { n++; if (!c) { const e = bad.get(msg) ?? [0, String(detail).slice(0, 200)]; e[0]++; bad.set(msg, e); } return !!c; };
console.warn = (...a) => ok(false, 'Warnung', a.map(x => x?.stack ?? x).join(' '));
const { FIREBASE } = await import('../js/online-config.js');
Object.assign(FIREBASE, { apiKey: '', projectId: '' }); // der Test spricht nie mit einer echten Datenbank
const { Host } = await import('../js/host.js');
const { GAMES } = await import('../js/games/index.js');

for (const def of GAMES) {
  const id = def.id, say = m => `${id}: ${m}`;
  let mine = null, events = [];
  const conns = [];
  const h = new Host({ code: 'ABCDE', name: 'Kai', fig: { c: 1 }, onState: s => { mine = s; }, onEvent: e => events.push(['p1', e]), onOpen() {}, onFail() { ok(false, say('Raum')); } });
  const guest = name => {
    const c = { name, open: true, state: null, close() {}, send(s) { const m = JSON.parse(s); if (m.t === 'state') c.state = m.state; else events.push([name, m.ev ?? m]); } };
    c.act = m => h.receive(c, { t: 'act', m });
    c.join = () => h.receive(c, { t: 'hello', token: 'token-' + name, name, fig: { c: 2 } });
    c.join(); conns.push(c); return c;
  };
  const anna = guest('Anna'), ben = guest('Ben');
  h.act('p1', { room: 'bots' });
  h.players.filter(p => p.bot).slice(3).forEach(p => h.act('p1', { room: 'kick', id: p.id }));
  h.act('p1', { room: 'pick', id });
  anna.act({ me: 'pause', on: true }); ok(!h.game, say('Pause ohne Spiel')); // darf nichts kaputtmachen
  h.act('p1', { room: 'start' }); await wait(50);
  if (!ok(h.game, say('startet nicht'))) continue;
  const zora = def.open ? null : guest('Zora');
  if (id === 'farbe') for (const a of [m => h.act('p1', m), anna.act, ben.act]) a({ a: 'ready' });
  await wait(id === 'farbe' ? 6000 : 1200);
  const game = h.game, left = () => mine.game.left, views = () => JSON.stringify([mine, ...conns.map(c => c.state)].map(s => s.game.view));
  if (id === 'farbe') ok(mine.game.view.phase === 'spiel', say('läuft noch nicht'), mine.game.view.phase);
  const live = () => events.filter(([, e]) => !['ranks', 'chat', 'chatlog', 'react'].includes(e.k)).length;

  // Anhalten: jeder Mitspieler, kein Zuschauer
  zora?.act({ me: 'pause', on: true }); await wait(0); ok(!mine.game.paused, say('Zuschauer hält an'));
  anna.act({ me: 'pause', on: 'ja' }); await wait(0); ok(!mine.game.paused, say('falscher Typ hält an'));
  anna.act({ me: 'pause', on: true }); await wait(0);
  ok(mine.game.paused?.name === 'Anna' && mine.game.view.paused === true && mine.game.paused.leader === 'Kai', say('Pause geht nicht'), JSON.stringify(mine.game.paused));
  ok(mine.game.paused?.mine && anna.state.game.paused.mine && !ben.state.game.paused.mine && !zora?.state.game.paused.mine, say('Weiterspielen bei den Falschen'));
  const had = left(), seen = views(), count = live(), sec = [...game.part.values()].map(t => t.ms).join();
  for (const c of conns) for (const a of ['ready', 'skip', 'vote', 'tipp', 'pick', 'guess', 'like', 'weiter', 'los', 'w', 'm', 'shot', 'stop', 'done', 'pass', 'write']) c.act({ a, r: 1, n: 0, i: 0, p: 'p1', g: 'x', w: 1, skin: 0, v: 1, on: true });
  ben.act({ me: 'pause', on: true }); ben.act({ me: 'pause', on: false }); zora?.act({ me: 'pause', on: false });
  await wait(20000); h.update(); await wait(0);
  ok(left() === had && views() === seen, say('in der Pause bewegt sich etwas'), `${had} ${left()}`);
  ok(live() === count, say('in der Pause kommen Ereignisse'), JSON.stringify(events.slice(-2)));
  ok([...game.part.values()].map(t => t.ms).join() === sec, say('Pause zählt als Spielzeit'));
  // Kurz neu laden geht, der Chat auch
  h.offline(ben); await wait(300); ben.join(); await wait(0);
  ok(h.game === game && ben.state.game.paused, say('Neuladen in der Pause'));

  // Weiter: erst der, der angehalten hat, danach der Gastgeber
  const go = async who => { who({ me: 'pause', on: false }); await wait(0);
    if (def.resume) { ok(mine.game.paused?.soon > 0, say('zählt nicht herunter')); await wait(def.resume); }
    ok(!mine.game?.paused, say('weiter geht nicht')); };
  await go(anna.act);
  ok(Math.abs((mine.game?.left ?? 0) - had) < 60, say('falsche Restzeit'), `${had} ${mine.game?.left}`);
  await wait(400);
  if (['farbe', 'claim'].includes(id)) ok(live() > count, say('geht nach der Pause nicht weiter'));
  h.act('p1', { me: 'pause', on: true }); await wait(0); ok(mine.game.paused?.name === 'Kai' && !anna.state.game.paused.mine, say('Pause des Gastgebers'));
  await wait(3000); await go(m => h.act('p1', m));
  ben.act({ me: 'pause', on: true }); await wait(1000); h.offline(ben); await wait(9000);
  ok(mine.game.paused, say('wer angehalten hat, geht: Pause weg'));
  if (def.resume) { h.act('p1', { me: 'pause', on: false }); await wait(1000); anna.act({ me: 'pause', on: true }); await wait(5000); ok(mine.game.paused?.name === 'Anna' && !mine.game.paused.soon, say('beim Herunterzählen noch einmal anhalten')); }
  await go(m => h.act('p1', m));
  // Die Uhr läuft danach wirklich ab
  if (h.game && mine.game.total) { const k = mine.game.view.key + mine.game.view.phase + (mine.game.view.nowId ?? ''), rest = left(); await wait(rest + 300); ok(!mine.game || mine.game.view.key + mine.game.view.phase + (mine.game.view.nowId ?? '') !== k || left() > 1000, say('die Uhr läuft nach der Pause nicht ab'), rest); }
  // Mitten in der Pause beenden
  if (h.game) { h.act('p1', { me: 'pause', on: true }); h.act('p1', { room: 'stop' }); await wait(5000); ok(!mine.game, say('Beenden in der Pause')); }
  h.close(); jobs.clear();
  console.log(id, 'geprüft');
}
for (const [msg, [c, d]] of [...bad].slice(0, 20)) console.error(`FEHLER (${c}x): ${msg}${d ? ' | ' + d : ''}`);
console.log(bad.size ? `${n} Prüfungen, ${bad.size} Fehlerarten` : `${n} Prüfungen, alles in Ordnung`);
process.exit(bad.size ? 1 : 0);
