// Keller-Galgen im Raum: echter Gastgeber, Gäste, Testspieler, Zuschauer, Abgang, alle drei Modi bis zum Podium
// und einmal je Modus die Leitung übergeben. Simulierte Uhr, läuft in Sekunden.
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
    const due = [...jobs].filter(([, j]) => j.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
    if (!due) break;
    const [id, j] = due;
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
const { GAMES } = await import('../js/games/index.js');
const def = GAMES.find(g => g.id === 'galgen');
const { gross, istBuchstabe, taste, tasten } = await import('../js/galgen/buchstaben.js');

let R; // der laufende Raum
function room({ guests, bots, settings }) {
  R = { conns: [], seen: new Set(), totals: {}, rounds: new Set(), jokers: new Set(), solved: 0, failed: 0, packs: [] };
  const r = R;
  r.h = new Host({ code: 'ABCDE', name: 'Ich', fig: { c: 1 }, onState: s => { r.state = s; audit(r, 'p1', s); }, onEvent() {}, onOpen() {}, onFail() { check(false, 'Raum'); } });
  r.host = { name: 'Ich', act: m => r.h.act('p1', m), view: () => r.state.game?.view };
  r.conns = guests.map(n => guest(n));
  if (bots) {
    r.h.act('p1', { room: 'bots' });
    r.h.players.filter(p => p.bot).slice(bots).forEach(p => r.h.act('p1', { room: 'kick', id: p.id }));
  }
  r.h.act('p1', { room: 'pick', id: 'galgen' });
  for (const [key, value] of Object.entries(settings)) r.h.act('p1', { room: 'set', key, value });
  return r;
}
function guest(name) {
  const r = R;
  const conn = { open: true, name, send(s) {
    const m = JSON.parse(s);
    if (m.t === 'state') { this.state = m.state; audit(r, m.state.you, m.state); }
    if (m.t === 'take') r.packs[m.i] = m.s;
  }, close() {} };
  r.h.receive(conn, { t: 'hello', token: 'token-' + name, name, fig: { c: 2 } });
  conn.act = m => r.h.receive(conn, { t: 'act', m });
  conn.id = () => conn.state.you;
  conn.view = () => conn.state.game?.view;
  return conn;
}

// Jede Ansicht, die irgendwer bekommt, wird geprüft
function audit(r, pid, s) {
  const v = s.game?.view;
  if (!v) return;
  r.seen.add(v.phase);
  check(v.key === 'g' + v.round && v.watch === !v.people.some(p => p.id === pid) && v.people.every(p => p.me === (p.id === pid)), 'key, watch oder me falsch');
  check(v.misses <= v.max && v.left >= 0 && v.left <= v.total, 'Zahlen falsch');
  def.marks(v);
  if (v.jokerLast) r.jokers.add(v.jokerLast.type);
  if (v.phase === 'reveal') {
    check(v.word && v.result.word === v.word && v.slots.every(x => x.c !== null), 'Auflösung unvollständig');
    for (const p of v.people) check(s.players.find(q => q.id === p.id)?.score === p.total, `Punkte weichen ab: ${p.id} ${p.total}`);
    if (OWN.some(w => gross(w) === v.word)) r.own = true;
    const k = `${r.h.game?.uid} ${v.round}`;
    if (!r.rounds.has(k)) { r.rounds.add(k); v.result.solved ? r.solved++ : r.failed++; }
    return;
  }
  check(v.result === null && (v.word === null || v.master && !v.watch), 'Wort verraten an ' + pid);
  if (v.phase === 'wort') return check(!v.slots.length && v.cat === null && v.hint === null && !v.can, 'Wortphase verrät etwas');
  if (v.master) return check(!v.can && v.slots.every(x => x.c !== null), 'Meister');
  for (const x of v.slots) check(x.fix || x.c === null || v.keys[taste(x.c, v.umlaut)] === 'hit', 'Verdecktes Zeichen für ' + pid);
  if (v.watch && v.mode === 'duell') check(v.slots.every(x => x.fix || x.c === null) && !v.jokers, 'Zuschauer im Duell sieht etwas');
}

const OWN = ['Kellerfest', 'Öl im Getriebe', 'Süßer Brei'];
const all = () => [R.host, ...R.conns];
let turn = 0;
// Die Menschen spielen von selbst: Wort geben, raten, ab und zu ein Joker
function play(who) {
  for (const w of who) {
    const v = w.view();
    if (!v || v.watch) continue;
    turn++;
    if (v.phase === 'wort' && v.master && turn % 7 === 0) w.act({ a: 'wort', r: v.round, w: OWN[v.round % 3], h: 'Selbst ausgedacht' });
    if (v.phase !== 'raten' || !v.can || turn % 3) continue;
    if (v.jokers?.left && turn % 4 === 0) w.act({ a: 'joker', r: v.round, t: ['falle', 'tipp', 'dimmer', 'buchstabe'][turn % 16 / 4] });
    const l = [...'ENISRATDHULCGMOBWFKZPVJYXQÄÖÜẞ'].find(l => tasten(v.umlaut).includes(l) && !v.keys[l]);
    if (l) w.act({ a: 'rate', r: v.round, l });
    w.act({ a: 'rate', r: v.round, l: 5 }); w.act({ a: 'wort', r: v.round, w: 'Unsinn' }); w.act(null);
  }
}
async function until(test, what, who = all, ms = 600000) {
  for (const end = now + ms; !test(); await wait(500)) {
    if (now >= end) check(false, `Kommt nicht: ${what} (Phase ${R.host.view()?.phase})`);
    play(who());
  }
}

// ---- Alle drei Modi bis zum Podium ----
for (const [mode, umlaut] of [['koop', 'basis'], ['meister', 'tasten'], ['duell', 'basis']]) {
  room({ guests: ['Anna', 'Ben'], bots: 2, settings: { mode, umlaut, rounds: 5, time: 60 } });
  await wait(10);
  R.h.act('p1', { room: 'start' }); await wait(10);
  check(R.host.view()?.mode === mode && R.host.view().people.length === 5, 'Start ' + mode);
  const zora = guest('Zora'); await wait(10);
  check(zora.view().watch && !zora.view().can, 'Zuschauer ' + mode);
  zora.act({ a: 'rate', r: 0, l: 'E' }); await wait(10);
  check(!Object.keys(zora.view().keys).length, 'Zuschauer hat geraten');
  await until(() => R.host.view().round === 1, 'Runde 2');
  zora.act({ me: 'watch', on: false }); await wait(10);
  R.conns.push(zora);
  check(!zora.view().watch && zora.view().people.some(p => p.me), 'Einstieg klappt nicht');
  if (mode === 'duell' && zora.view().phase === 'raten') check(!Object.keys(zora.view().keys).length && zora.view().jokers.left === 2, 'kein frisches Brett');
  // Ben geht mitten im Spiel, im Meistermodus auch als Meister
  await until(() => R.host.view().round === 2, 'Runde 3');
  const ben = R.conns.find(c => c.name === 'Ben'), benId = ben.id();
  R.conns = R.conns.filter(c => c !== ben);
  R.h.offline(ben); await wait(9000);
  check(!R.host.view().people.some(p => p.id === benId), 'Ben zählt noch mit');

  // Leitung an Anna: sie spielt das Protokoll nach und sieht dasselbe
  await until(() => R.host.view().phase === 'raten', 'Raten');
  const annaId = R.conns[0].id(), old = R.h;
  R.packs = [];
  old.act('p1', { room: 'give', id: annaId, stay: true, token: 'token-Ich' }); await wait(10);
  const ids = old.players.map(p => p.id), views = ids.map(p => JSON.stringify(old.game.run.view(p)));
  const neu = new Host({ code: 'ABCDE', name: 'Anna', take: JSON.parse(R.packs.join('')), onState() {}, onEvent() {}, onOpen() {}, onFail() {}, onMoved() {} });
  check(!neu.lost && neu.game, 'Übergabe verloren ' + mode);
  check(ids.every((p, i) => JSON.stringify(neu.game.run.view(p)) === views[i]), 'Übergabe: anderer Stand ' + mode);
  neu.discard();
  old.stay(); await wait(5000); // doch nicht übernommen: hier geht es weiter

  await until(() => !!R.state.podium, 'Podium');
  check(R.rounds.size === 5 && R.state.podium.list.length >= 5, `Runden ${R.rounds.size}`);
  check(R.state.podium.list.some(p => p.score > 0), 'niemand hat Punkte');
  check(['raten', 'reveal', ...mode === 'meister' ? ['wort'] : []].every(p => R.seen.has(p)), 'Phase fehlt in ' + mode);
  check(mode !== 'meister' || R.own, 'Eigenes Wort kam nie dran');
  console.log(`${mode}: ${R.solved} gelöst, ${R.failed} nicht, Joker: ${[...R.jokers].join(' ') || 'keine'}`);
  R.h.close();
}

// ---- Nur der Gastgeber: Testspieler spielen mit, er tut nichts ----
for (const mode of ['koop', 'meister', 'duell']) {
  room({ guests: [], bots: 3, settings: { mode, rounds: 3, time: 45 } });
  await wait(10);
  R.h.act('p1', { room: 'start' });
  for (let i = 0; i < 600 && !R.state.podium; i++) await wait(500);
  check(R.state.podium?.list.length === 4 && R.rounds.size === 3, 'Bots allein: ' + mode);
  R.h.close();
}
// ---- Ganz allein, ohne Testspieler ----
for (const mode of ['koop', 'meister', 'duell']) {
  room({ guests: [], bots: 0, settings: { mode, rounds: 3 } });
  await wait(10);
  R.h.act('p1', { room: 'start' }); await wait(10);
  check(R.host.view()?.phase === 'raten' && R.host.view().can, 'allein: ' + mode);
  await until(() => !!R.state.podium, 'Podium allein', all);
  R.h.close();
}

console.log(`${checks} Prüfungen, alles in Ordnung`);
process.exit(0);
