// Keller-Karten im Raum: echter Gastgeber, Gäste, Testspieler, KI-Sitze, Zuschauer, Abgang und Rückkehr, Pause,
// Übergabe, alle Hausregeln bis zum Podium. Danach Messwerte aus vielen reinen KI-Partien. Simulierte Uhr.
let now = Date.parse('2026-12-30T20:00:00'), seq = 0;
const jobs = new Map();
Date.now = () => now;
globalThis.setTimeout = (fn, ms = 0) => { jobs.set(++seq, { at: now + ms, fn }); return seq; };
globalThis.setInterval = (fn, ms) => { jobs.set(++seq, { at: now + ms, fn, ms }); return seq; };
globalThis.clearTimeout = globalThis.clearInterval = id => jobs.delete(id);
for (const k of ['localStorage', 'sessionStorage']) {
  const m = new Map();
  Object.defineProperty(globalThis, k, { value: { getItem: x => m.get(x) ?? null, setItem: (x, v) => m.set(x, String(v)), removeItem: x => m.delete(x) }, configurable: true });
}
globalThis.window = { Peer: class { on(e, f) { if (e === 'open') queueMicrotask(f); } destroy() {} } };
globalThis.fetch = async () => { throw new Error('kein Netz im Test'); };
const flush = async () => { for (let i = 0; i < 4; i++) await null; };
// Uhr um ms vorstellen und dabei alle fälligen Zeitgeber ausführen
async function wait(ms) {
  const end = now + ms;
  for (;;) {
    await flush();
    let id, j;
    for (const [i, x] of jobs) if (x.at <= end && (!j || x.at < j.at)) [id, j] = [i, x];
    if (!j) break;
    now = j.at;
    if (j.ms) j.at += j.ms; else jobs.delete(id);
    j.fn();
  }
  now = end;
  await flush();
}
let checks = 0;
const check = (ok, msg) => { checks++; if (!ok) { console.error('FEHLER:', msg); process.exit(1); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const { FIREBASE } = await import('../js/online-config.js');
Object.assign(FIREBASE, { apiKey: '', projectId: '' }); // der Test spricht nie mit einer echten Datenbank
const { Host } = await import('../js/host.js');
const { create } = await import('../js/karten/regeln.js');
const { plan } = await import('../js/karten/bots.js');

// ---- Prüfung jeder Ansicht ----
const FELDER = 'ablage,dran,ergebnis,farbe,gezogen,hand,ich,kann,key,left,log,of,oben,people,phase,regeln,rein,richtung,round,ruecken,spielbar,stapel,strafe,strafeArt,total,watch,zug'.split(',');
const LEUTE = 'dran,fangbar,fig,gerufen,id,ki,me,n,name,offen,ready,total'.split(',');
const LOG = { leg: 'id,k,f,rein', zieh: 'id,z,grund', aussetzen: 'id', dreh: 'r', tausch: 'id,mit', rotation: 'r', ruf: 'id', erwischt: 'id,von', passt: 'id', mischen: '' };
function audit(pid, v) {
  for (const k of Object.keys(v)) check(FELDER.includes(k) || k === 'paused', 'unbekanntes Feld ' + k);
  check(v.key === 'k' + v.round && v.watch === !v.people.some(p => p.id === pid) && v.people.every(p => p.me === (p.id === pid)), 'key, watch oder me: ' + pid);
  for (const p of v.people) for (const k of Object.keys(p)) check(LEUTE.includes(k), 'Feld in people: ' + k);
  check(v.log.length <= 24 && v.ablage.length <= 6, 'log oder ablage zu lang');
  for (const e of v.log) {
    check(e.t in LOG, 'unbekanntes Ereignis ' + e.t);
    for (const k of Object.keys(e)) check(['n', 't', ...LOG[e.t].split(',')].includes(k), `log ${e.t} verrät ${k}`);
    if (e.t === 'zieh') check(Number.isInteger(e.z), 'zieh ohne Anzahl');
  }
  const ich = v.people.find(p => p.me);
  check(v.hand.length === (ich?.n ?? 0), 'Hand passt nicht zur Zahl');
  check([...v.spielbar, ...v.rein, ...(v.gezogen === null ? [] : [v.gezogen])].every(k => v.hand.includes(k)), 'spielbar/rein/gezogen außerhalb der Hand');
  check(v.phase === 'ende' ? !!v.ergebnis : !v.ergebnis, 'Ergebnis zur falschen Zeit');
}
// Alle Sitze zusammen: keine Karte doppelt, nichts Abgelegtes auf einer Hand, höchstens 108
function karten(view) {
  const v0 = view('niemand');
  if (v0.phase === 'ende') return;
  const alle = v0.people.flatMap(p => view(p.id).hand);
  check(new Set(alle).size === alle.length, 'Karte doppelt');
  check(v0.ablage.every(a => !alle.includes(a.k)) && !alle.includes(v0.oben), 'abgelegte Karte noch auf einer Hand');
  const offen = new Set(v0.ablage.map(a => a.k)).size;
  check(v0.people.every(p => p.n >= 0) && alle.length + v0.stapel + offen <= 108, `Kartenzahl: ${alle.length} + ${v0.stapel} + ${offen}`);
}

// ---- Raum ----
let R;
function room({ guests = [], bots = 0, settings = {} }) {
  R = { bytes: 0, seen: new Set(), rounds: new Set() };
  const r = R;
  r.h = new Host({ code: 'ABCDE', name: 'Ich', fig: { c: 1 }, onState: s => { r.state = s; see(r, s); }, onEvent() {}, onOpen() {}, onFail() { check(false, 'Raum'); } });
  r.host = { act: m => r.h.act('p1', m), view: () => r.state.game?.view, mem: new Set() };
  r.conns = guests.map(n => guest(n));
  if (bots) {
    r.h.act('p1', { room: 'bots' });
    r.h.players.filter(p => p.bot).slice(bots).forEach(p => r.h.act('p1', { room: 'kick', id: p.id }));
  }
  r.h.act('p1', { room: 'door', id: 'klassiker' });
  r.h.act('p1', { room: 'pick', id: 'karten' });
  for (const [key, value] of Object.entries(settings)) r.h.act('p1', { room: 'set', key, value });
  return r;
}
function see(r, s) {
  const v = s.game?.view;
  if (!v) return;
  r.seen.add(v.phase);
  audit(s.you, v);
  if (v.phase === 'ende') r.rounds.add(v.round);
}
function guest(name) {
  const r = R;
  const conn = { open: true, name, mem: new Set(), send(s) {
    const m = JSON.parse(s);
    if (m.t === 'state') { this.state = m.state; see(r, m.state); }
    if (m.t === 'take') r.packs[m.i] = m.s;
  }, close() {} };
  r.h.receive(conn, { t: 'hello', token: 'token-' + name, name, fig: { c: 2 } });
  conn.act = m => r.h.receive(conn, { t: 'act', m });
  conn.id = () => conn.state.you;
  conn.view = () => conn.state.game?.view;
  return conn;
}
const start = async () => { await wait(10); R.h.act('p1', { room: 'start' }); await wait(10); check(R.host.view()?.phase === 'geben', 'Start'); };
const all = () => [R.host, ...R.conns];
let turn = 0;
// Die Menschen spielen wie die KI (mit derselben Bedenkzeit), dazu ab und zu Unsinn
function play(who) {
  for (const w of who) {
    const v = w.view();
    if (!v || v.paused) continue;
    if (v.phase === 'ende' && !w.mem.has('weiter' + v.key)) { w.mem.add('weiter' + v.key); setTimeout(() => w.act({ a: 'weiter', r: v.round }), 1500); }
    for (const p of plan(v)) {
      const key = `${R.h.game?.uid} ${v.round} ${p.key}`;
      if (w.mem.has(key)) continue;
      w.mem.add(key);
      setTimeout(() => w.act(p.m), p.ms);
    }
    if (++turn % 13 === 0) for (const m of [
      null, 5, { a: 'leg', r: v.round, k: 999 }, { a: 'leg', r: v.round, k: '3' }, { a: 'leg', r: v.round, k: v.oben }, { a: 'leg', r: 99, k: v.hand[0] },
      { a: 'leg', r: v.round, k: v.hand[0], f: 'lila', z: 'x' }, { a: 'zieh', r: v.round, n: -1 }, { a: 'fang', r: v.round, p: 'niemand' }, { a: 'ruf' },
    ]) w.act(m);
  }
}
async function until(test, what, ms = 1800000) {
  for (const end = now + ms; !test(); await wait(250)) {
    if (now >= end) check(false, `Kommt nicht: ${what} (Phase ${R.host.view()?.phase}, Runde ${R.host.view()?.round})`);
    play(all());
    if (R.h.game?.run && !R.h.game.halt) karten(id => R.h.game.run.view(id));
  }
}
// Leitung an einen Gast: Er spielt das Protokoll nach und muss für alle dasselbe sehen. Danach bleibt sie doch hier.
async function uebergabe(c, what) {
  const old = R.h;
  R.packs = [];
  old.act('p1', { room: 'give', id: c.id(), stay: true, token: 'token-Ich' }); await wait(10);
  const ids = old.players.map(p => p.id), views = ids.map(p => JSON.stringify(old.game.run.view(p)));
  const neu = new Host({ code: 'ABCDE', name: c.name, take: JSON.parse(R.packs.join('')), onState() {}, onEvent() {}, onOpen() {}, onFail() {}, onMoved() {} });
  check(!neu.lost && neu.game, 'Übergabe verloren ' + what);
  check(ids.every((p, i) => JSON.stringify(neu.game.run.view(p)) === views[i]), 'Übergabe: anderer Stand ' + what);
  neu.discard();
  old.stay(); await wait(5000);
}

// ---- Ein Abend mit allem ----
{
  room({ guests: ['Anna', 'Ben'], bots: 2, settings: { siebennull: 1, tisch: 6, rounds: 5 } });
  await start();
  let v = R.host.view();
  check(v.people.length === 6 && v.people.filter(p => p.ki).length >= 1 && v.people.every(p => p.n === 7) && v.regeln.siebennull === true, 'Start: Sitze ' + v.people.length);
  const zora = guest('Zora'); await wait(10);
  check(zora.view().watch && !zora.view().hand.length && !zora.view().kann.ziehen, 'Zuschauer');
  const vorher = JSON.stringify(R.host.view().people.map(p => p.n));
  zora.act({ a: 'zieh', r: 0, n: zora.view().zug }); await wait(10);
  check(JSON.stringify(R.host.view().people.map(p => p.n)) === vorher, 'Zuschauer hat gezogen');

  // Ben geht mitten in seinem Zug, die KI spielt weiter, dann kommt er zurück
  const ben = R.conns.find(c => c.name === 'Ben'), benId = ben.id(), sitz = () => R.host.view().people.find(p => p.id === benId);
  await until(() => R.host.view().phase === 'zug' && R.host.view().dran === benId, 'Ben dran');
  R.conns = R.conns.filter(c => c !== ben);
  const zugVorher = R.host.view().zug;
  R.h.offline(ben); await wait(9500);
  check(sitz()?.ki, 'KI übernimmt Bens Sitz nicht');
  await until(() => R.host.view().zug > zugVorher + 3, 'weiter ohne Ben');
  const wieder = guest('Ben'); R.conns.push(wieder); await wait(10);
  check(wieder.id() === benId && !sitz().ki && !wieder.view().watch && wieder.view().hand.length === sitz().n, 'Ben übernimmt nicht wieder');

  // Pause: nichts bewegt sich
  await until(() => R.host.view().phase === 'zug', 'Zug');
  R.h.act(R.conns[0].id(), { me: 'pause', on: true }); await wait(10);
  const stand = JSON.stringify(R.host.view());
  await wait(60000); play(all()); await wait(5000);
  check(R.host.view().paused && JSON.stringify(R.host.view()) === stand, 'Pause hält nicht an');
  R.h.act(R.conns[0].id(), { me: 'pause', on: false }); await wait(10);

  await uebergabe(R.conns[0], 'im Zug');
  await until(() => R.host.view().phase === 'ende', 'Rundenende');
  await uebergabe(R.conns[0], 'am Ende');
  await until(() => R.host.view().round === 1, 'Runde 2');
  zora.act({ me: 'watch', on: false }); await wait(10);
  R.conns.push(zora);
  await until(() => R.host.view().round === 2, 'Runde 3');
  check(!zora.view().watch && zora.view().people.some(p => p.me), 'Einstieg klappt nicht');
  await until(() => R.host.view().people.some(p => p.offen) || !!R.state.podium || R.host.view().round === 4, 'jemand vergisst', 3600000);
  if (!R.state.podium) await uebergabe(R.conns[0], 'mit offenem Ruf');
  await until(() => !!R.state.podium, 'Podium', 3600000);
  check(R.rounds.size === 5 && R.state.podium.list.some(p => p.score > 0), `Runden ${R.rounds.size} oder keine Punkte`);
  R.h.close();
}

// ---- Alle Hausregeln bis zum Podium ----
for (let i = 0; i < 8; i++) {
  const settings = { stapeln: i & 1, siebennull: i >> 1 & 1, dazwischen: i >> 2 & 1, rounds: 3, time: [10, 15, 25][i % 3] };
  room({ guests: ['Anna'], bots: i % 3, settings });
  await start();
  check(same(R.host.view().regeln, { stapeln: !!settings.stapeln, siebennull: !!settings.siebennull, dazwischen: !!settings.dazwischen }), 'Regeln nicht übernommen');
  await until(() => !!R.state.podium, 'Podium ' + JSON.stringify(settings), 3600000);
  check(R.rounds.size === 3, 'Runden ' + R.rounds.size);
  R.h.close();
}

// ---- Nur der Gastgeber, er tut nichts: Die Uhr und die KI bringen es zu Ende ----
{
  room({ settings: { rounds: 1, tisch: 4 } });
  await start();
  for (let i = 0; i < 3600 && !R.state.podium; i++) await wait(500);
  check(R.state.podium, 'Untätiger Gastgeber: kein Ende');
  R.h.close();
}

// ---- 12 Sitze: Größe der Nachrichten ----
{
  room({ guests: ['Anna', 'Ben', 'Cem', 'Dana', 'Emil', 'Finn', 'Gina', 'Hans'], bots: 3, settings: { siebennull: 1, rounds: 1 } });
  await start();
  check(R.host.view().people.length === 12 && R.host.view().people.every(p => p.n === 5), '12 Sitze, 5 Karten: ' + R.host.view().people.map(p => p.n));
  let max = 0;
  await until(() => {
    const run = R.h.game?.run;
    if (run) for (const p of R.h.players) max = Math.max(max, Buffer.byteLength(JSON.stringify(run.view(p.id))));
    return !!R.state.podium;
  }, 'Podium mit 12', 3600000);
  console.log(`view bei 12 Sitzen: höchstens ${max} Byte`);
  check(max < 12000, 'view zu groß');
  R.h.close();
}

// ---- Messwerte: viele reine KI-Partien direkt an der Engine (Sitz p1 spielt ebenfalls mit plan) ----
jobs.clear();
async function partie(settings, stat) {
  let timers = [], ende = 0, done = false, run;
  const mine = [], mem = new Set(), score = {};
  const ctx = {
    hostId: 'p1', online: () => ['p1'], isOnline: id => id === 'p1', name: () => 'Ich', isBot: () => false, fig: () => null,
    score: (id, n) => { score[id] = (score[id] ?? 0) + n; }, now: () => now,
    phase: (ms, fn) => { timers.forEach(clearTimeout); timers = []; ende = now + ms; if (ms) timers = [setTimeout(fn, ms)]; },
    also: (ms, fn) => { timers.push(setTimeout(fn, ms)); },
    left: () => Math.max(0, ende - now), update() {}, emit() {}, to() {}, every() {}, finish: () => { done = true; },
  };
  run = create(ctx, settings);
  let seit = now, key = '', log = 0, offen = new Set();
  for (let i = 0; !done; i++) {
    if (i > 40000) check(false, 'Partie endet nicht ' + JSON.stringify(settings));
    const v = run.view('p1');
    if (v.key !== key) { key = v.key; seit = now; log = 0; offen = new Set(); mine.length = 0; }
    for (const e of v.log) {
      if (e.n <= log) continue;
      log = e.n;
      stat.n[e.t] = (stat.n[e.t] ?? 0) + 1;
      if (e.t === 'leg' && e.rein) stat.n.rein = (stat.n.rein ?? 0) + 1;
      if (e.t === 'zieh' && e.grund === 'zeit') stat.n.zeit = (stat.n.zeit ?? 0) + 1;
    }
    for (const p of v.people) {
      if (p.offen && !offen.has(p.id)) { offen.add(p.id); stat.offen++; }
      if (!p.offen) offen.delete(p.id);
    }
    if (v.phase === 'ende' && !mine.length) {
      mine.push(1);
      stat.dauer.push((now - seit) / 1000);
      const s = v.ergebnis.sieger;
      stat.sieg[s === 'p1' ? 'p1' : 'andere']++;
    }
    for (const p of plan(v)) {
      const k = `${v.round} ${p.key}`;
      if (!mem.has(k)) { mem.add(k); setTimeout(() => run.act('p1', p.m), p.ms); }
    }
    await wait(100);
  }
  timers.forEach(clearTimeout);
}
const mittel = a => a.reduce((s, x) => s + x, 0) / a.length;
for (const [name, extra, partien] of [
  ['4 Sitze, Standard', {}, 20], ['4 Sitze, 7-0', { siebennull: 1 }, 8], ['4 Sitze, ohne Extras', { stapeln: 0, dazwischen: 0 }, 8], ['6 Sitze, Standard', { tisch: 6 }, 6],
]) {
  const stat = { dauer: [], n: {}, offen: 0, sieg: { p1: 0, andere: 0 } };
  for (let i = 0; i < partien; i++) await partie({ stapeln: 1, siebennull: 0, dazwischen: 1, tisch: 4, rounds: 3, time: 15, ruecken: 'keller', ...extra }, stat);
  const d = stat.dauer.sort((a, b) => a - b), r = d.length;
  console.log(`${name}: ${r} Runden, Dauer im Mittel ${Math.round(mittel(d))} s (${Math.round(d[0])} bis ${Math.round(d.at(-1))} s), Sitz p1 siegt ${Math.round(100 * stat.sieg.p1 / r)} %, `
    + `vergessen ${stat.offen}, davon erwischt ${stat.n.erwischt ?? 0}, Rufe ${stat.n.ruf ?? 0}, dazwischen ${stat.n.rein ?? 0}, Zeit um ${stat.n.zeit ?? 0}`);
}

console.log(`${checks} Prüfungen, alles in Ordnung`);
process.exit(0);
