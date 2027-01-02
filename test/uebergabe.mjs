// Übergabe der Leitung mitten im Spiel: alle Spiele, echter Gastgeber, Gäste, Testspieler. Simulierte Uhr.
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
const ok = (c, msg, detail = '') => { n++; if (!c) { const e = bad.get(msg) ?? [0, String(detail).slice(0, 300)]; e[0]++; bad.set(msg, e); } return !!c; };
console.warn = (...a) => ok(false, 'Warnung', a.map(x => x?.stack ?? x).join(' '));
const { FIREBASE } = await import('../js/online-config.js');
Object.assign(FIREBASE, { apiKey: '', projectId: '' });
const { Host } = await import('../js/host.js');
const { GAMES } = await import('../js/games/index.js');

const only = process.argv[2], RUNS = 6;
for (const def of GAMES.filter(g => !only || g.id === only)) for (let run = 0; run < RUNS; run++) {
  const id = def.id, say = m => `${id}: ${m}`;
  let h, mine = null, gone = null, packs = [];
  const guests = new Map();
  const wire = name => {
    const c = { name, open: true, state: null, close() { this.open = false; }, send(s) {
      const m = JSON.parse(s);
      if (m.t === 'state') c.state = m.state;
      if (m.t === 'take') { c.parts ??= []; c.parts[m.i] = m.s; if (m.i + 1 === m.n) { packs.push(c.parts.join('')); c.parts = null; } }
      if (m.t === 'move') c.moved = m.name;
    } };
    c.act = m => h.receive(c, { t: 'act', m });
    guests.set(name, c);
    h.receive(c, { t: 'hello', token: 'token-' + name, name, fig: { c: 2 } });
    return c;
  };
  const host = more => new Host({ code: 'ABCDE', name: 'Kai', fig: { c: 1 }, onState: s => { mine = s; }, onEvent: e => { if (e.k === 'result') ok(false, say('Ergebnis an den Gastgeber')); }, onOpen() {}, onFail() {}, onMoved: m => { gone = m; }, ...more });
  h = host({});
  wire('Anna'); wire('Ben');
  h.act('p1', { room: 'bots' });
  h.act('p1', { room: 'pick', id });
  if (def.settings.some(f => f.key === 'modus') && run % 2) h.act('p1', { room: 'set', key: 'modus', value: 'showdown' });
  if (id === 'galgen') h.act('p1', { room: 'set', key: 'mode', value: ['koop', 'meister', 'duell'][run % 3] });
  if (id === 'karten') for (const key of ['siebennull', 'stapeln']) h.act('p1', { room: 'set', key, value: run % 2 });
  h.act('p1', { room: 'start' }); await wait(50);
  const all = m => { h.act(h.boss, m); for (const c of guests.values()) if (c.open) c.act(m); };
  if (id === 'farbe') all({ a: 'ready' });
  if (id === 'verrat') { await wait(300); h.act('p1', { a: 'start' }); await wait(5200); }
  // Etwas spielen: gezielte und wahllose Eingaben
  let k = 0;
  const play = async ms => {
    for (let t = 0; t < ms && h.game; t += 500) {
      k++;
      for (const pid of [h.boss, ...h.players.filter(p => p.conn).map(p => p.id)]) {
        const v = h.game?.run.view(pid); if (!v) break;
        const say2 = { malen: v.phase === 'pick' ? { a: 'pick', i: 0 } : v.mine ? { a: 'seg', n: k, c: '#e3211c', w: 1, p: [10 + k % 50, 10, 40, 60 + k % 9] } : { a: 'guess', g: 'Test' + k },
          stadt: v.phase === 'write' ? { a: 'ans', r: v.round, i: k % 6, v: (v.letter ?? 'A') + 'abc' + k } : { a: 'ready', r: v.round, i: v.at },
          spion: { a: k % 3 ? 'say' : 'tipp', r: v.round }, quiz: { a: 'pick', n: v.n, i: k % 4 }, schaetz: { a: 'tipp', n: v.n, v: 100 + k }, schlecht: { a: 'antwort', r: v.round, d: 0, t: 'Quatsch ' + k },
          karten: v.phase === 'ende' ? { a: 'weiter', r: v.round } : v.kann?.rufen && k % 2 ? { a: 'ruf', r: v.round } : v.people?.some(p => p.fangbar && !p.me) ? { a: 'fang', r: v.round, p: v.people.find(p => p.fangbar && !p.me).id } : v.spielbar?.length ? { a: 'leg', r: v.round, k: v.spielbar[0], f: 'blau', z: v.people.find(p => !p.me).id } : { a: k % 2 ? 'zieh' : 'pass', r: v.round, n: v.zug },
          galgen: v.phase === 'wort' ? { a: 'wort', r: v.round, w: 'Kellertür', h: 'Knarzt' } : v.phase === 'reveal' ? { a: 'weiter', r: v.round } : k % 5 ? { a: 'rate', r: v.round, l: 'ENRSTAIUL'[k % 9] } : { a: 'joker', r: v.round, t: ['falle', 'buchstabe', 'tipp'][k % 3] },
          farbe: { a: 'shot', n: k, o: [v.players?.find(p => p.id === pid)?.p[0] ?? 0, 1.5, v.players?.find(p => p.id === pid)?.p[2] ?? 0], d: [0.6, 0, 0.8] }, verrat: v.phase === 'sitzung' ? { a: 'stimme', nr: h.game.run.save().men.find(m => m.lebt && m.rolle === 'verraeter')?.nr ?? 0 } : k % 4 ? { a: 'sag', t: 'Test ' + k } : { a: 'auf', s: k % 17 }, claim: k % 8 === 1 ? { a: 'los', skin: 0, name: 'Ich' } : { a: 'w', w: k % 6, n: k % 64 } }[id];
        if (pid === h.boss) h.act(pid, say2); else h.players.find(p => p.id === pid).conn.act(say2);
      }
      await wait(500);
    }
  };
  await play(4000 + run * 7300);
  if (!h.game) { h.close(); jobs.clear(); continue; }

  const hand = async (to, stay, token) => {
    const old = h, chef = h.leader.name, wer = old.players.find(p => p.name === to), ids = old.players.map(p => p.id);
    if (run === 4) old.act(old.boss, { me: 'pause', on: true });
    packs = []; gone = null;
    old.act(old.boss, { room: 'give', id: wer.id, stay, token }); await wait(20);
    ok(mine.game.paused, say('hält beim Übergeben nicht an'));
    const views = ids.map(p => JSON.stringify(old.game.run.view(p))), scores = JSON.stringify(old.players.map(p => p.score)), left = old.game.ctx.left();
    if (!ok(packs.length === 1, say('kein Paket'))) return false;
    await wait(900);
    const start = performance.now(), neu = host({ take: JSON.parse(packs[0]), name: to });
    if (!ok(!neu.lost && neu.game, say('Runde geht verloren'))) return false;
    // Der Neue sieht genau denselben Stand. Gerechnete Bewegung nur grob, gerade vor dem Start
    const after = ids.map(p => JSON.stringify(neu.game.run.view(p)));
    const land = l => l.map(v => JSON.parse(v).leute.map(l => [l.nr, l.zellen, l.name, l.lebt].join()).sort().join()).join();
    const same = !stay || (id === 'verrat' ? after.every((v, i) => { const a = JSON.parse(v), b = JSON.parse(views[i]), x = o => JSON.stringify([o.phase, o.nr, o.ich?.rolle, o.ich?.aufgaben, o.fortschritt, o.leute.map(p => [p.nr, p.name, p.farbe, p.lebt, p.rolle]), o.sitzung?.chat]); return x(a) === x(b); }) : id === 'claim' ? land(after) === land(views)
      : ids.every((p, i) => p === old.boss || p === wer.id || after[i] === views[i]));
    ok(same, say('anderer Stand nach der Übergabe'), after[1].slice(0, 140) + ' <> ' + views[1].slice(0, 140));
    ok(JSON.stringify(neu.players.map(p => p.score)) === scores && neu.boss === wer.id, say('Punkte'));
    ok(Math.abs(neu.game.ctx.left() - left) < 2, say('Restzeit'), `${left} ${neu.game.ctx.left()}`);
    old.receive(wer.conn, { t: 'took', game: true }); await wait(400);
    ok(gone?.name === to && !old.game && [...guests.values()].filter(c => c.open).every(c => c.moved === to), say('Alter Gastgeber schließt nicht ab'));
    const names = [...guests.keys()].filter(x => x !== to);
    guests.clear(); h = neu; h.takeover(); await wait(1500);
    for (const x of names) wire(x);
    if (stay) wire(chef);
    await wait(0);
    ok(h.players.filter(p => !p.bot).length === 3 && h.players.find(p => p.name === chef).online === stay, say('falsche Leute'), JSON.stringify(h.players.map(p => [p.name, p.online])));
    if (run === 4) { ok(mine.game.paused && !mine.game.paused.move, say('alte Pause weg')); h.act(h.boss, { me: 'pause', on: false }); }
    await wait(3500);
    ok(mine.game && !mine.game.paused && mine.host === wer.id && mine.you === wer.id, say('geht nicht weiter'), JSON.stringify(mine.game?.paused));
    return true;
  };
  if (await hand('Anna', !!(run % 2), 'token-Kai')) {
    await play(3000);
    if (h.game && await hand('Ben', true, 'token-Anna')) { // und noch einmal weiter
      await play(1500);
      const limit = id === 'claim' ? 30 : 400;
      // Nach einer Weile die Glocke läuten, sonst wartet die Runde auf untätige Menschen
      const glocke = () => { const s = h.game?.run.save(); if (s?.phase !== 'spiel') return; for (const c of [{ act: m => h.act(h.boss, m) }, ...guests.values()]) { c.act({ a: 'p', x: 30.5, y: 22.5, w: s.men[0].wn }); c.act({ a: 'glocke' }); for (const m of s.men) c.act({ a: 'sack', nr: m.nr }); } };
      for (let i = 0; i < limit && h.game; i++) { await play(3000); if (id === 'verrat') glocke(); if (id === 'verrat' && h.game?.run.view(h.boss).phase === 'ende') h.act(h.boss, { a: 'ende' }); }
      if (id === 'claim' && h.game) h.act(h.boss, { a: 'ende' });
      await wait(100);
      ok(!h.game && h.podium, say('läuft nicht bis zum Ende'));
      ok(h.podium?.list.length >= 2, say('Siegerehrung'));
    }
  }
  h.close(); jobs.clear();
  if (run === RUNS - 1) console.log(id, 'geprüft');
}
// Sonderfälle
if (!only || only === 'rest') {
  let mine = null, gone = null, toasts = [];
  const opts = { code: 'ABCDE', name: 'Kai', fig: { c: 1 }, onState: s => { mine = s; }, onEvent: e => { if (e.k === 'toast') toasts.push(e.text); }, onOpen() {}, onFail() {}, onMoved: m => { gone = m; } };
  let h = new Host(opts);
  const wire = (name, host = h) => {
    const c = { got: [], open: true, close() {}, send(s) { const m = JSON.parse(s); c.got.push(m); if (m.t === 'state') c.state = m.state; } };
    host.receive(c, { t: 'hello', token: 'token-' + name, name, fig: { c: 2 } });
    return c;
  };
  const pack = c => JSON.parse(c.got.filter(m => m.t === 'take').map(m => m.s).join(''));
  const anna = wire('Anna'), ben = wire('Ben');
  h.act('p1', { room: 'bots' }); await wait(10);
  for (const id of ['p1', 'p4', 'p99', undefined, null]) h.act('p1', { room: 'give', id });
  h.receive(anna, { t: 'act', m: { room: 'give', id: 'p2' } }); h.receive(ben, { t: 'took', game: true });
  ok(!h.moving && !gone, 'rest: falsches Ziel oder falscher Absender');
  // Keine Antwort (alte Version der Seite): alles läuft weiter
  h.act('p1', { room: 'pick', id: 'quiz' }); h.act('p1', { room: 'start' }); await wait(2000);
  const left = mine.game.left;
  h.act('p1', { room: 'give', id: 'p2', stay: true, token: 'x' }); await wait(1000);
  ok(mine.game.paused?.move && !mine.game.paused.soon, 'rest: wartet nicht');
  h.act('p1', { room: 'stop' }); h.receive(ben, { t: 'took', game: true }); h.receive(ben, { t: 'act', m: { me: 'pause', on: false } });
  ok(h.game && !gone, 'rest: Eingriff während der Übergabe');
  await wait(15000);
  ok(!h.moving && mine.game && !mine.game.paused && anna.got.some(m => m.t === 'keep') && toasts.length === 1 && Math.abs(mine.game.left + 1000 - left) < 1100, 'rest: geht ohne Antwort nicht weiter', `${left} ${mine.game?.left}`);
  // Ziel verschwindet
  h.act('p1', { room: 'give', id: 'p2', stay: true, token: 'x' }); await wait(100); h.offline(anna); await wait(8100);
  ok(!h.moving && !mine.game?.paused, 'rest: Ziel weg');
  // Kaputte Runde: Raum und Punkte ziehen trotzdem um
  h.act('p1', { room: 'give', id: 'p3', stay: false, token: 'x' }); await wait(10);
  for (const breaks of [k => { k.game.log = k.game.log.slice(0, 3); k.game.views = '[]'; }, k => { k.game.id = 'gibtsnicht'; }, k => { k.game.log = null; }]) {
    const k = pack(ben), warn = console.warn; breaks(k); console.warn = () => {};
    const neu = new Host({ ...opts, take: k, name: 'Ben' }); console.warn = warn;
    ok(neu.lost && !neu.game && neu.players.length === h.players.length && neu.boss === 'p3', 'rest: kaputte Runde'); neu.discard();
  }
  h.stay(); h.act('p1', { room: 'stop' }); await wait(10); ben.got.length = 0;
  // In der Lobby: wer geht, ist weg; Tür, Einstellungen und Chat bleiben
  h.act('p1', { room: 'pick', id: 'stadt' }); h.act('p1', { room: 'door', id: 'klassiker' }); h.act('p1', { room: 'set', key: 'rounds', value: 3 });
  h.receive(ben, { t: 'act', m: { me: 'chat', t: 'Hallo' } });
  h.act('p1', { room: 'give', id: 'p3', stay: false, token: 'x' }); await wait(10);
  const k = pack(ben), neu = new Host({ ...opts, take: k, name: 'Ben' });
  h.receive(ben, { t: 'took', game: true }); await wait(400);
  ok(gone && !gone.stay && !gone.lost, 'rest: Lobby');
  neu.takeover(); await wait(50);
  ok(mine.host === 'p3' && mine.you === 'p3' && !mine.players.some(p => p.name === 'Kai') && mine.picked === 'stadt' && mine.door === 'klassiker' && neu.chat.at(-1)?.t === 'Hallo', 'rest: Lobby nicht vollständig', JSON.stringify([mine.host, mine.you, mine.picked, mine.door, neu.chat, mine.players.map(p => p.name)]));
  neu.act('p3', { room: 'pick', id: 'quiz' }); await wait(10); ok(mine.picked === 'quiz', 'rest: neuer Leiter darf nichts');
  const again = wire('Kai', neu); await wait(10); ok(again.state.you !== 'p1' && !again.state.players.find(p => p.id === again.state.you).watch, 'rest: alter Leiter kommt neu dazu');
  const saved = JSON.parse(sessionStorage.getItem('kellerkinder-host')); neu.close();
  const re = new Host({ ...opts, saved, name: 'Ben' }); await wait(10); ok(re.boss === 'p3' && re.leader.online, 'rest: Neuladen des neuen Leiters'); re.close();
  jobs.clear();
}
for (const [msg, [c, d]] of [...bad].slice(0, 20)) console.error(`FEHLER (${c}x): ${msg}${d ? ' | ' + d : ''}`);
console.log(bad.size ? `${n} Prüfungen, ${bad.size} Fehlerarten` : `${n} Prüfungen, alles in Ordnung`);
process.exit(bad.size ? 1 : 0);
