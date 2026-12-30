// Keller-Farbchaos: Regeln, Schummelversuche, Pause, Kommen und Gehen, Bots, Abgleich. Mit simulierter Uhr, dauert Sekunden.
let now = 1e12, n = 0;
Date.now = () => now;
Object.defineProperty(performance, 'now', { value: () => now - 1e12 + 5000, configurable: true });
const { default: game } = await import('../js/games/farbe.js');
const { R, PALETTE, createBus, aim, anglesTo, ballAt, traceShot, canSee, chance } = await import('../js/farbe/basis.js');
const { ARENA } = await import('../js/farbe/arena.js');
const { freeSpot } = await import('../js/farbe/koerper.js');
const { createSync } = await import('../js/farbe/abgleich.js');
const ok = (c, msg) => { n++; if (!c) { console.error('FEHLER:', msg); process.exitCode = 1; } };
const BOTS = ['b1', 'b2', 'b3'];

function room(ids = ['p1', 'p2'], set = {}) {
  const r = { ids: [...ids], evs: [], own: [], pts: {}, done: false, timer: null, seq: {}, updates: 0, tick: null };
  r.run = game.create({
    hostId: 'p1', online: () => [...r.ids], isOnline: id => r.ids.includes(id), isBot: id => id[0] === 'b', name: id => id, fig: () => null,
    score: (id, k) => { r.pts[id] = (r.pts[id] ?? 0) + k; },
    phase: (ms, fn) => { r.timer = ms ? { at: now + ms, fn } : null; }, left: () => r.timer ? Math.max(0, r.timer.at - now) : 0,
    every: (ms, fn) => { r.tick = { ms, at: now + ms, fn }; }, update() { r.updates++; },
    emit: (e, not) => r.evs.push({ ...structuredClone(e), not }), to: (id, e) => r.own.push([id, structuredClone(e)]), finish: () => { r.done = true; r.timer = null; },
  }, { time: 90, level: 'normal', ...set });
  r.view = (id = 'p1') => r.run.view(id);
  r.man = id => r.view().players.find(p => p.id === id);
  r.act = (id, m) => r.run.act(id, m);
  r.wait = (ms, each) => { // läuft bis zum Ziel, in der Reihenfolge der Zeitgeber
    const end = now + ms;
    while (!r.done) {
      const t = r.timer && r.timer.at <= r.tick.at ? r.timer : r.tick;
      if (t.at > end) break;
      now = Math.max(now, t.at);
      if (t === r.tick) { t.at += t.ms; t.fn(); each?.(); } else { r.timer = null; t.fn(); }
    }
    now = Math.max(now, end);
  };
  r.changed = ids => { r.ids = ids; r.run.changed(); };
  r.begin = () => { for (const id of r.ids) if (id[0] !== 'b') r.act(id, { a: 'ready' }); r.wait(3010); };
  r.pos = (id, p, more = {}) => r.act(id, { a: 'pos', p, v: [0, 0, 0], y: 0, q: 0, g: 1, s: 0, ...more });
  // Kommt in erlaubtem Tempo hin (geprüft wird nur das Tempo, nicht der Weg), notfalls in Sätzen über Hindernisse
  r.go = (id, x, z) => {
    for (let i = 0; i < 40; i++) {
      const [a, , b] = r.man(id).p, far = Math.hypot(x - a, z - b);
      if (far < 0.02) return;
      r.wait(1100);
      for (const hop of [7, 6.3, 5.6, 4.9, 4.2]) {
        const k = Math.min(1, hop / far), next = [a + (x - a) * k, k < 1 ? 1.9 : 0, b + (z - b) * k];
        r.pos(id, next);
        if (Math.hypot(r.man(id).p[0] - next[0], r.man(id).p[2] - next[2]) < 0.02) break;
      }
    }
    ok(false, 'Test: ' + id + ' kommt nicht hin');
  };
  r.shot = (id, to, more = {}) => {
    const p = r.man(id).p, o = [p[0], p[1] + R.eye, p[2]], a = anglesTo(o, to), d = aim(a.yaw, a.pitch), no = r.seq[id] = (r.seq[id] ?? 0) + 1;
    r.act(id, { a: 'shot', n: no, o, d, ...more });
    return { id: `${id}:${no}`, o, d };
  };
  r.count = k => r.evs.filter(e => e.k === k).length;
  return r;
}
// Zwei Plätze mit freier Sicht, etwa 4 bis 7 m auseinander
const pair = (() => { for (const a of ARENA.nodes) for (const b of ARENA.nodes) { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 4 && d < 7 && canSee(ARENA, [a[0], 1.55, a[1]], [b[0], 1, b[1]]) && canSee(ARENA, [a[0], 0.5, a[1]], [b[0], 0.5, b[1]]) && canSee(ARENA, [b[0], 1.55, b[1]], [a[0], 1, a[1]])) return [a, b]; } })();
ok(pair, 'keine zwei Plätze mit Sicht');
function duel(ids = ['p1', 'p2']) { // beide stehen sich ohne Schutz gegenüber
  const r = room(ids);
  r.begin();
  r.go('p1', ...pair[0]); r.go('p2', ...pair[1]);
  r.wait(R.protect);
  return r;
}
const body = (r, id) => { const p = r.man(id).p; return [p[0], p[1] + 1, p[2]]; };
function strike(r, by, to, wait = 200) { // ehrlicher Schuss samt Treffermeldung
  const s = r.shot(by, body(r, to)), p = r.man(by).p, q = body(r, to), t = Math.hypot(q[0] - p[0], q[2] - p[2]) / R.ball;
  r.wait(t * 1000);
  r.act(by, { a: 'hit', s: s.id, to, p: ballAt(s.o, s.d, t) });
  r.wait(wait);
  return { ...s, t };
}

{ // Ablauf und Farben
  const r = room();
  let v = r.view();
  ok(v.phase === 'bereit' && !v.go && v.key === 'raum' && v.players.length === 2 && !v.solo && v.left === R.ready, 'Start falsch');
  ok(new Set(v.players.map(p => p.no)).size === 2, 'gleiche Farben');
  r.act('p1', { a: 'color', no: 5 });
  ok(r.man('p1').no === 5, 'Farbwunsch geht nicht');
  now += 1000;
  for (const no of [5, -1, 12, 1.5, '2', null, NaN]) { now += 1000; r.act('p2', { a: 'color', no }); }
  ok(r.man('p2').no === 1, 'unmögliche Farbe angenommen');
  r.act('p1', { a: 'ready' });
  ok(!r.view().go && r.view().ready.join() === 'p1', 'zählt schon mit einem an');
  r.act('p2', { a: 'ready' });
  ok(r.view().go && r.view().left === 3000, 'Anzählen fehlt');
  r.wait(3010);
  v = r.view();
  ok(v.phase === 'spiel' && v.total === 90000 && r.count('farbe-spawn') === 2, 'Spiel beginnt nicht');
  r.act('p1', { a: 'color', no: 7 });
  ok(r.man('p1').no === 5, 'Farbe mitten im Spiel gewechselt');
  r.wait(89000); ok(r.view().phase === 'spiel', 'zu früh vorbei');
  r.wait(1500); ok(r.view().phase === 'ende', 'endet nicht');
  r.wait(R.end); ok(r.done, 'finish fehlt');
  ok(r.updates < 110, 'zu viele Ansichten: ' + r.updates);
  // Wer nie „Spielen“ drückt, hält niemanden auf und ist nicht dabei
  const q = room(['p1', 'p2']);
  q.act('p1', { a: 'ready' });
  q.wait(R.ready + 3100);
  ok(q.view().phase === 'spiel' && q.man('p2').away && !q.man('p1').away, 'Schlafmütze falsch behandelt');
  q.wait(2500); q.act('p2', { a: 'ready' }); q.wait(100);
  ok(!q.man('p2').away && q.man('p2').alive, 'späteres Spielen geht nicht');
}
{ // Allein wartet das Spiel ohne Uhr, bis man „Spielen“ drückt
  const r = room(['p1', ...BOTS]);
  r.wait(R.ready * 3); ok(r.view().phase === 'bereit' && !r.view().go && r.view().left === 0, 'allein: startet von selbst');
  r.act('p1', { a: 'ready' }); r.wait(3200); ok(r.view().phase === 'spiel' && !r.man('p1').away, 'allein: startet nicht');
}
{ // Treffer, Ausschalten, Wiedereinstieg, Heilen, Fläche
  const r = duel(), bus = r.evs.length;
  strike(r, 'p1', 'p2');
  let h = r.evs.slice(bus).find(e => e.k === 'farbe-hit');
  ok(h && h.h === R.hp - R.damage && h.n === R.hitPoints && r.pts.p1 === R.hitPoints, 'Treffer falsch gezählt');
  ok(r.evs.slice(bus).find(e => e.k === 'farbe-shot').not === 'p1', 'eigener Schuss kommt zurück');
  for (let i = 1; i < R.hp / R.damage; i++) strike(r, 'p1', 'p2');
  ok(!r.man('p2').alive && r.man('p1').kos === 1 && r.man('p2').deaths === 1 && r.pts.p1 === 4 * R.hitPoints + R.koPoints, 'Ausschalten falsch');
  strike(r, 'p1', 'p2'); ok(r.pts.p1 === 4 * R.hitPoints + R.koPoints, 'Treffer auf Ausgeschalteten');
  const c = r.count('farbe-shot'); r.shot('p2', [0, 1, 0]); ok(r.count('farbe-shot') === c, 'Ausgeschalteter schießt');
  r.wait(R.respawn);
  const p2 = r.man('p2');
  ok(p2.alive && p2.hp === R.hp && p2.protect && Math.hypot(p2.p[0] - r.man('p1').p[0], p2.p[2] - r.man('p1').p[2]) > 8, 'Wiedereinstieg falsch');
  r.shot('p2', [0, 1, 0]); ok(!r.man('p2').protect, 'Schutz bleibt trotz Schuss');
  r.go('p2', ...pair[1]); r.wait(1000);
  strike(r, 'p1', 'p2'); ok(r.man('p2').hp === 75, 'zweites Leben');
  r.wait(R.healWait + 1000); ok(r.man('p2').hp > 80 && r.man('p2').hp < 100, 'heilt nicht: ' + r.man('p2').hp);
  r.wait(5000); ok(r.man('p2').hp === R.hp, 'heilt nicht ganz');
  const a0 = r.man('p1').area;
  for (let i = 0; i < 40; i++) { const s = r.man('p1').p; r.shot('p1', [s[0] + Math.sin(i * 1.3) * 3, 0.2, s[2] + Math.cos(i * 1.3) * 3]); r.wait(250); }
  ok(r.man('p1').area > a0 && r.view().painted >= r.man('p1').area, 'färbt nicht');
  // Übermalen: zusammen nie mehr als das Ganze
  for (let i = 0; i < 10; i++) { const s = r.man('p2').p; r.shot('p2', [s[0] + Math.sin(i), 0.1, s[2] + Math.cos(i)]); r.wait(200); }
  const v = r.view(); ok(Math.abs(v.players.reduce((s, p) => s + p.area, 0) - v.painted) < 0.2, 'Flächen gehen nicht auf');
  const before = r.pts.p1;
  r.wait(90000 - (90000 - r.view().left)); r.wait(50);
  const e = r.man('p1'); ok(r.view().phase === 'ende' && e.bonus > 0 && r.pts.p1 === before + e.bonus && e.score === r.pts.p1 && Math.abs(e.bonus - e.area * R.areaPoints) < 1, 'Flächenpunkte falsch');
}
{ // Schummeln
  const r = duel(), home = r.man('p1').p;
  // Teleport
  r.pos('p1', [-home[0] || 13, 0, home[2] > 0 ? -9.5 : 9.5]);
  ok(r.man('p1').p.join() === home.join(), 'Teleport angenommen');
  let far = 0, was = home;
  for (let i = 0; i < 300; i++) { r.wait(10); const p = r.man('p1').p; r.pos('p1', [Math.max(-13, Math.min(13, p[0] + (i % 100 < 50 ? 1 : -1))), 1.9, p[2]]); const q = r.man('p1').p; far += Math.hypot(q[0] - was[0], q[2] - was[2]); was = q; }
  ok(far < 3 * R.speed * 1.3 + 9, 'zu schnell gelaufen: ' + far);
  for (const p of [[99, 0, 0], [0, 4.2, 0], [0, -3, 0], [NaN, 0, 0], ['1', 0, 0], [0, 0], null, 'abc', { 0: 1 }, [Infinity, 0, 0], Array(1e5).fill(0)]) r.pos('p1', p);
  ok(r.man('p1').p.every(Number.isFinite) && r.man('p1').p[1] < 3, 'Unsinn als Ort');
  r.own.length = 0; for (let i = 0; i < 20; i++) { r.wait(100); r.pos('p1', [50, 0, 0]); }
  ok(r.own.some(([id, e]) => id === 'p1' && e.k === 'farbe-back'), 'wird nicht zurückgeholt');
  // Dauerfeuer
  r.wait(3000);
  let c = r.count('farbe-shot');
  for (let i = 0; i < 1000; i++) { r.shot('p1', [0, 3, 0]); r.wait(1); }
  ok(r.count('farbe-shot') - c <= 1000 / R.fireMs + 6, 'Schusstakt nicht begrenzt: ' + (r.count('farbe-shot') - c));
  r.wait(6000); c = r.count('farbe-shot');
  for (let i = 0; i < 300; i++) { r.shot('p1', [0, 3, 0]); r.wait(R.fireMs); }
  const got = r.count('farbe-shot') - c, fair = 300 * R.fireMs / (R.mag * R.fireMs + R.reloadMs) * R.mag;
  ok(got < fair * 1.05 + 14, `Nachladen umgangen: ${got} statt ${fair}`);
  // Unsinnige Schüsse
  r.wait(4000); c = r.count('farbe-shot');
  const p = r.man('p1').p, o = [p[0], 1.55, p[2]];
  for (const m of [{ n: 1e6, o: [o[0] + 5, 1.5, o[2]], d: [0, 0, 1] }, { n: 1e6, o, d: [0, 0, 0] }, { n: 1e6, o, d: [9, 0, 0] }, { n: 1e6, o, d: [NaN, 0, 1] }, { n: 1.5, o, d: [0, 0, 1] }, { n: '1', o, d: [0, 0, 1] }, { n: 1e6, o: null, d: 5 }, { n: 1e6, o: [0, 1], d: [0, 0, 1] }, { n: -1, o, d: [0, 0, 1] }, { n: 1e6, o, d: Array(1e5).fill(1) }]) r.act('p1', { a: 'shot', ...m });
  ok(r.count('farbe-shot') === c, 'unsinniger Schuss angenommen');
}
{ // Ehrliches Dauerfeuer mit Nachladen geht ganz durch, auch wenn die Leitung ruckelt
  const r = duel(), c = r.count('farbe-shot'), late = [];
  let fired = 0, t = now;
  for (let m = 0; m < 6; m++) { for (let i = 0; i < R.mag; i++) { late.push(t + (chance('x' + fired) * 120)); fired++; t += R.fireMs; } t += R.reloadMs - R.fireMs; }
  for (let at = 0; at < late.length; at++) { if (late[at] > now) r.wait(late[at] - now); r.shot('p1', [0, 3, 0]); }
  ok(r.count('farbe-shot') - c === fired, `ehrliche Schüsse verworfen: ${fired - r.count('farbe-shot') + c} von ${fired}`);
}
{ // Erfundene Treffer
  const r = duel(['p1', 'p2', 'p3']), base = () => r.count('farbe-hit');
  const target = body(r, 'p2');
  r.act('p1', { a: 'hit', s: 'p1:999', to: 'p2', p: target });
  const s = r.shot('p1', body(r, 'p2')), t = Math.hypot(target[0] - s.o[0], target[2] - s.o[2]) / R.ball, p = ballAt(s.o, s.d, t);
  r.wait(t * 1000);
  r.act('p2', { a: 'hit', s: s.id, to: 'p3', p });
  r.act('p1', { a: 'hit', s: s.id, to: 'p1', p });
  r.act('p1', { a: 'hit', s: s.id, to: 'p3', p });
  r.act('p1', { a: 'hit', s: s.id, to: 'p2', p: [p[0], p[1] + 2, p[2]] });
  r.act('p1', { a: 'hit', s: s.id, to: 'p2', p: ballAt(s.o, s.d, 0.01) });
  for (const x of [null, [NaN, 0, 0], 'x', Array(1e5).fill(0)]) r.act('p1', { a: 'hit', s: s.id, to: 'p2', p: x });
  r.act('p1', { a: 'hit', s: s.id, to: '__proto__', p }); r.act('p1', { a: 'hit', s: {}, to: [], p });
  ok(base() === 0, 'erfundener Treffer zählt');
  r.act('p1', { a: 'hit', s: s.id, to: 'p2', p }); r.act('p1', { a: 'hit', s: s.id, to: 'p2', p });
  ok(base() === 1, 'echter Treffer zählt nicht genau einmal: ' + base());
  // hinter dem Einschlag
  const w = r.shot('p1', [r.man('p1').p[0], 0, r.man('p1').p[2] + 0.5]);
  r.wait(150); r.act('p1', { a: 'hit', s: w.id, to: 'p2', p: body(r, 'p2') });
  // viel zu spät
  const l = r.shot('p1', body(r, 'p2')); r.wait(3000); r.act('p1', { a: 'hit', s: l.id, to: 'p2', p });
  ok(base() === 1, 'Treffer hinter dem Einschlag oder zu spät');
  // Ziel ist gerade weitergelaufen: zählt noch, eine Sekunde später nicht mehr
  const at = body(r, 'p2'), q = r.man('p2').p;
  const step = [q[0] + Math.sign(-q[0] || 1) * 0.4, 0, q[2]];
  for (let i = 0; i < 6; i++) { r.wait(66); r.pos('p2', [q[0] + (step[0] - q[0]) * (i + 1), 1.9, q[2]]); }
  const hitOld = () => { const s2 = r.shot('p1', at), t2 = Math.hypot(at[0] - s2.o[0], at[2] - s2.o[2]) / R.ball; r.wait(20); r.act('p1', { a: 'hit', s: s2.id, to: 'p2', p: ballAt(s2.o, s2.d, t2) }); };
  hitOld(); ok(base() === 2, 'Treffer mit Verzögerung zählt nicht');
  r.wait(1000); hitOld(); ok(base() === 2, 'Treffer auf alten Ort zählt');
  // Unsinn aller Art
  for (const m of [null, 5, 'x', [], {}, { a: 5 }, { a: 'constructor' }, { a: '__proto__' }, { a: 'toString' }, { a: 'pause' }, { a: 'pause', on: 1 }, { a: 'pos' }, { a: 'shot' }, { a: 'hit' }, { a: 'color' }, { a: ['pos'] }]) for (const id of ['p1', 'fremd', 'b1']) r.act(id, m);
  r.wait(200);
  ok(r.view('fremd').watch && !r.view('p1').watch, 'Zuschauer falsch erkannt');
}
{ // Pause allein: alles steht, danach geht es mit der Restzeit weiter
  const r = room(['p1', ...BOTS]);
  r.begin(); r.wait(10000);
  ok(r.view().solo, 'solo fehlt');
  r.act('p1', { a: 'pause', on: true });
  const v = r.view(), c = r.evs.length;
  ok(v.paused && !r.man('p1').away, 'hält nicht an');
  r.wait(200000);
  ok(r.evs.length === c && JSON.stringify(r.view()) === JSON.stringify(v), 'läuft in der Pause weiter');
  r.act('p1', { a: 'pause', on: false });
  ok(!r.view().paused && Math.abs(r.view().left - v.left) < 5, 'Restzeit falsch');
  r.wait(v.left - 500); ok(r.view().phase === 'spiel', 'nach der Pause zu früh vorbei');
  r.wait(600); ok(r.view().phase === 'ende', 'nach der Pause kein Ende');
  // Kommt in der Pause jemand dazu, läuft es weiter und der Pausierende ist weg
  const q = room(['p1', ...BOTS]);
  q.begin(); q.wait(3000); q.act('p1', { a: 'pause', on: true });
  q.changed(['p1', 'p2', ...BOTS]);
  ok(!q.view().paused && q.man('p1').away && q.man('p2').away, 'Zweiter kommt in der Pause');
  q.act('p2', { a: 'ready' }); q.wait(200);
  ok(q.man('p2').alive && !q.man('p2').away, 'Neuer steigt nicht ein');
  q.changed(['p1', ...BOTS]);
  ok(q.view().paused, 'allein übrig: steht nicht');
  q.act('p1', { a: 'pause', on: false }); q.wait(2200);
  ok(!q.view().paused && q.man('p1').alive && !q.man('p1').away, 'kommt nicht zurück');
}
{ // Pause zu zweit: weg, unverwundbar, tatenlos, zurück mit Wartezeit
  const r = duel();
  r.act('p2', { a: 'pause', on: true });
  ok(!r.view().paused && r.man('p2').away, 'nicht weg');
  strike(r, 'p1', 'p2'); ok(r.count('farbe-hit') === 0, 'Pausierender getroffen');
  const c = r.count('farbe-shot'); r.shot('p2', [0, 1, 0]); ok(r.count('farbe-shot') === c, 'Pausierender schießt');
  r.act('p2', { a: 'pause', on: false }); r.wait(100); ok(!r.man('p2').alive, 'Pause kürzt ab');
  r.wait(R.respawn); ok(r.man('p2').alive && !r.man('p2').away, 'kommt nicht wieder');
}
{ // Kommen und Gehen, Zuschauer, Kleckse nachholen
  const r = duel();
  for (let i = 0; i < 30; i++) { r.shot('p1', [Math.sin(i) * 9, 0.3, Math.cos(i) * 9]); r.wait(200); }
  r.wait(500);
  const no = r.man('p1').no;
  r.act('fremd', { a: 'sync' }); r.act('fremd', { a: 'sync' });
  const l = r.own.filter(([id, e]) => id === 'fremd' && e.k === 'farbe-splats');
  ok(l.length === 1 && l[0][1].l.length === 30 && l[0][1].l[0].length === 8 && l[0][1].l[0][1] === no, 'Kleckse kommen nicht');
  r.changed(['p2']); ok(r.view('p1').watch && r.view().players.length === 1, 'Gegangener bleibt');
  r.wait(500); r.changed(['p2', 'p3', 'p1']); r.act('p1', { a: 'ready' }); r.wait(2200);
  ok(r.man('p1').score === r.pts.p1 || !r.pts.p1, 'Punkte nach Rückkehr weg');
  ok(new Set(r.view().players.map(p => p.no)).size === 3, 'Farbe doppelt');
  r.changed([]); r.wait(1000); r.view();
  r.changed(['p1', ...BOTS]); r.changed(['p1']); r.wait(1000); ok(r.view().players.length === 1, 'Bots gehen nicht');
}
{ // Zwölf Spieler: klein genug und jeder mit eigener Farbe
  const r = room(['p1', ...Array.from({ length: 11 }, (_, i) => 'b' + (i + 10))]);
  r.begin(); r.wait(20000);
  const size = Math.max(...r.evs.filter(e => e.k === 'farbe').map(e => { const { not, ...x } = e; return JSON.stringify(x).length; }));
  ok(size < 1200, 'Schnappschuss zu groß: ' + size);
  ok(new Set(r.view().players.map(p => p.no)).size === 12, 'zwölf Farben');
  console.log('Schnappschuss mit 12:', size, 'Zeichen, Ansicht', JSON.stringify(r.view()).length);
}
// Passt ein Körper hierhin? Die Ansicht ist auf Zentimeter gerundet
const free = ([x, y, z]) => [[0, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b]) => freeSpot(ARENA, x + a * 0.01, Math.min(y + 0.02, ARENA.height - R.height), z + b * 0.01));
// Ganze Runden mit drei Bots, je Stärke. Der Mensch steht nur da bzw. ist weg.
for (const level of ['leicht', 'normal', 'schwer']) {
  const sum = { hits: 0, painted: 0, me: 0, deaths: 0 }, kinds = {}, t0 = process.hrtime.bigint();
  for (let k = 0; k < 4; k++) {
    const r = room(['p1', 'p2', ...BOTS], { level });
    r.wait(R.ready + 3100); // p1 und p2 drücken nie „Spielen“
    const way = Object.fromEntries(BOTS.map(b => [b, []]));
    let bad = 0;
    r.wait(89000, () => { for (const b of BOTS) { const p = r.man(b); if (!p.alive) { way[b].push(null); continue; } way[b].push(p.p); if (!free(p.p)) bad++; } });
    ok(!bad, `${level}: Bot in einer Kiste (${bad}x)`);
    const w = 210; // rund 14 s
    for (const b of BOTS) {
      let still = 0;
      for (let i = w; i < way[b].length; i += 15) { const part = way[b].slice(i - w, i); if (part.includes(null)) continue; if (Math.max(...part.map(p => Math.hypot(p[0] - part[0][0], p[2] - part[0][2]))) < 1) still++; }
      ok(!still, `${level}: ${b} steckt fest`);
    }
    r.wait(1200);
    const v = r.view();
    ok(v.phase === 'ende', 'Runde endet nicht');
    for (const b of BOTS) { const p = r.man(b); sum.hits += p.hits; (kinds[b] ??= { hits: 0, area: 0 }).hits += p.hits; kinds[b].area += p.area; ok(p.area > 0.5, `${level}: ${b} färbt nicht`); }
    sum.painted += v.painted;
    ok(r.evs.filter(e => e.k === 'farbe-hit').every(e => e.t[0] !== 'p'), 'Abwesender getroffen');
  }
  ok(sum.hits > 40, `${level}: Bots treffen sich kaum (${sum.hits})`);
  // Wie hart sind sie zu jemandem, der gemütlich hin und her läuft und nie schießt?
  const r = room(['p1', ...BOTS], { level });
  r.begin();
  let i = 0;
  r.wait(88000, () => { const p = r.man('p1'); if (!p.alive) return; i++; const x = p.p[0] + Math.sin(i / 12) * 0.3, z = p.p[2] + Math.cos(i / 31) * 0.2; if (freeSpot(ARENA, x, 0, z)) r.pos('p1', [x, 0, z], { v: [Math.sin(i / 12) * 4.5, 0, Math.cos(i / 31) * 3] }); });
  console.log(level.padEnd(7), 'Treffer je Runde', sum.hits / 4, '| gefärbt', Math.round(sum.painted / 4), '% | Draufgänger/Schütze/Maler', BOTS.map(b => `${kinds[b].hits / 4} T, ${(kinds[b].area / 4).toFixed(1)} %`).join(' / '), '| wehrloser Mensch ausgeschaltet:', r.man('p1').deaths, `| ${Number((process.hrtime.bigint() - t0) / 1000000n)} ms`);
}
{ // Abgleich: ein Gast hängt am echten Gastgeber
  const r = room(['p1', 'p2']), bus = createBus(), log = [], out = [];
  const g = { players: new Map(), locked: false, input: {} }, app = { game: g, bus, arena: ARENA };
  for (const k of ['shot', 'hit', 'ko', 'spawn', 'splats', 'phase', 'end', 'dash']) bus.on(k, e => log.push([k, e]));
  const sync = createSync(app, r.view('p2'), m => { out.push(m); r.act('p2', JSON.parse(JSON.stringify(m))); }, { who: id => ({ name: 'N' + id, fig: { c: 1 } }) });
  let seen = 0;
  const pump = () => { for (; seen < r.evs.length; seen++) if (r.evs[seen].not !== 'p2') sync.event(JSON.parse(JSON.stringify(r.evs[seen]))); for (const [id, e] of r.own.splice(0)) if (id === 'p2') sync.event(e); };
  const run = (ms, each) => { for (let t = 0; t < ms; t += 16) { r.wait(16); pump(); each?.(); sync.update(0.016); } };
  const last = k => log.filter(l => l[0] === k).at(-1)?.[1];
  ok(g.players.get('p2').me && g.players.get('p1').name === 'Np1' && g.players.get('p1').color === PALETTE[0][1] && out[0].a === 'sync' && !log.length, 'Aufbau falsch');
  sync.take(r.view('p2'));
  ok(last('phase').first && last('spawn').me, 'erste Phase fehlt');
  bus.emit('ui:play'); bus.emit('lock', { on: true });
  ok(out.filter(m => m.a === 'ready').length === 1, 'doppelt bereit');
  bus.emit('ui:color', { no: 8 }); r.act('p1', { a: 'ready' }); sync.take(r.view('p2'));
  ok(g.go > 2900 && g.players.get('p2').color === PALETTE[8][1], 'Anzählen oder Farbe fehlt');
  run(3050); sync.take(r.view('p2'));
  ok(last('phase').phase === 'spiel' && g.go === null && g.left > 89000, 'Phase kommt nicht an');
  const a = g.players.get('p1'), start = [...r.man('p1').p];
  const spot = r.man('p1').p; let x = spot[0], jumps = 0, was = a.pos.x, k = 0, dir = spot[0] > 0 ? -1 : 1;
  run(1500, () => { if (++k % 4 === 0) { x += dir * 0.3; r.pos('p1', [x, 1.9, start[2]]); } if (Math.abs(a.pos.x - was) > 0.25) jumps++; was = a.pos.x; });
  ok(Math.abs(a.pos.x - start[0]) > 4 && Math.abs(a.pos.x - x) < 1.6 && jumps <= 1 && Math.abs(a.vel.x) > 2, `Glättung ruckelt: ${jumps} Sprünge, ${Math.abs(a.pos.x - x)} m zurück`);
  ok(out.filter(m => m.a === 'pos').length >= 4, 'eigener Ort wird nicht gemeldet');
  const me = g.players.get('p2'), o = [me.pos.x, me.pos.y + R.eye, me.pos.z], c = r.count('farbe-shot');
  bus.emit('shot', { id: 'p2:1', by: 'p2', o, d: aim(1, 0), color: me.color, mine: true });
  ok(r.count('farbe-shot') === c + 1, 'eigener Schuss kommt nicht an');
  r.shot('p1', [0, 1, 0]); pump(); ok(last('shot').by === 'p1' && !last('shot').mine, 'fremder Schuss fehlt');
  bus.emit('lock', { on: false }); sync.take(r.view('p2')); ok(me.away && !g.paused, 'Pause kommt nicht an');
  bus.emit('lock', { on: true }); run(2300); ok(me.alive && !me.away, 'Wiedereinstieg kommt nicht an');
  now += 2500; bus.emit('x'); r.act('p2', { a: 'sync' }); pump(); ok(last('splats')?.list.length === 2 && last('splats').list[0].hit.face, 'Kleckse kommen nicht an');
  run(90000 - (90000 - r.view().left) + 100); sync.take(r.view('p2'));
  ok(last('end')?.list.length === 2 && last('end').winner === last('end').list[0].id && log.filter(l => l[0] === 'end').length === 1, 'Auswertung fehlt');
  sync.dispose(); const m = out.length; bus.emit('ui:play'); ok(out.length === m, 'nach dem Aufräumen noch aktiv');
  void traceShot;
}
if (!process.exitCode) console.log(n, 'Prüfungen, alles in Ordnung');
process.exit();
