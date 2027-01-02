// Keller-Karten: Regeln, Punkte, Geheimhaltung, KI-Anschluss, Unsinn und tausende Zufallspartien.
// Mit nachgebautem ctx und eigener Uhr.
const { create } = await import('../js/karten/regeln.js');
const { ANZAHL, FARBEN, karteVon, gleich, punkte } = await import('../js/karten/deck.js');

let now = 0, n = 0, fehler = 0;
const ok = (c, msg) => { n++; if (!c) { if (fehler++ < 20) console.error('FEHLER:', msg); process.exitCode = 1; } return !!c; };
const same = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`);
const any = list => list[Math.floor(Math.random() * list.length)];
const still = () => [];

function room(k = 3, set = {}, { bots = [], denk = still } = {}) {
  const r = { ids: Array.from({ length: k }, (_, i) => 'p' + (i + 1)), bots, pts: {}, done: 0, timers: [], upd: 0 };
  let ende = 0;
  r.ctx = {
    online: () => [...r.ids], isBot: id => r.bots.includes(id), name: id => 'N' + id, fig: () => ({ c: 1 }),
    score: (id, x) => { r.pts[id] = (r.pts[id] ?? 0) + x; }, now: () => now,
    phase: (ms, fn) => { r.timers = []; ende = now + ms; if (ms) r.ctx.also(ms, fn); },
    also: (ms, fn) => r.timers.push({ at: now + ms, fn }), left: () => Math.max(0, ende - now),
    update: () => { r.upd++; }, finish: () => { r.done++; r.timers = []; },
  };
  r.run = create(r.ctx, { tisch: 0, rounds: 3, time: 15, ...set }, undefined, denk);
  r.v = (id = 'p1') => r.run.view(id);
  r.send = (id, m) => r.run.act(id, { r: r.v(id).round, ...m });
  // Nächsten Zeitgeber auslösen
  r.fire = () => {
    let t = null;
    for (const x of r.timers) if (!t || x.at < t.at) t = x;
    if (!t) return false;
    r.timers.splice(r.timers.indexOf(t), 1);
    now = Math.max(now, t.at);
    t.fn();
    return true;
  };
  r.vor = ms => {
    const end = now + ms;
    while (r.timers.some(t => t.at <= end)) r.fire();
    now = end;
  };
  r.changed = ids => { r.ids = ids; r.run.changed(); };
  return r;
}

function zaehl(r, wo) {
  const { haende, stapel, ablage } = r.run.intern();
  const alle = [...haende.values()].flat().concat(stapel, ablage.map(a => a.k));
  ok(alle.length === ANZAHL && new Set(alle).size === ANZAHL && alle.every(k => karteVon(k)), `108 Karten (${wo}): ${alle.length}, ${new Set(alle).size}`);
}

// Karten nach Namen: r5, g+2, baus, ydreh (y = gelb), wahl, +4
const F = { r: 'rot', y: 'gelb', g: 'gruen', b: 'blau' };
const passt = name => k => {
  const c = karteVon(k);
  return name === 'wahl' || name === '+4' ? c.w === name : c.f === F[name[0]] && c.w === name.slice(1);
};
// Ein Spiel mit gestellten Händen. s = Sitze in Reihenfolge, s[0] ist dran
function lage(haende, { top = 'r5', set = {}, zieh = [], leerStapel = false, ...opt } = {}) {
  const r = room(haende.length, set, opt);
  r.vor(1800);
  r.s = r.v().people.map(p => p.id);
  const q = r.run.intern(), pool = [...Array(ANZAHL).keys()];
  const nimm = name => pool.splice(pool.findIndex(passt(name)), 1)[0];
  const t = nimm(top), nach = zieh.map(nimm);
  const h = haende.map(l => l.map(nimm));
  q.ablage.splice(0, q.ablage.length, { k: t, f: null, id: null });
  h.forEach((l, i) => q.haende.get(r.s[i]).splice(0, 99, ...l));
  if (leerStapel) q.haende.get(r.s.at(-1)).push(...pool.splice(0));
  q.stapel.splice(0, q.stapel.length, ...pool, ...nach.reverse());
  zaehl(r, 'gestellt');
  r.p = i => r.v(r.s[i]);
  r.k = (i, name) => r.p(i).hand.find(passt(name));
  r.leg = (i, name, m = {}) => { r.send(r.s[i], { a: 'leg', k: r.k(i, name), ...m }); zaehl(r, 'leg'); };
  r.zieh = i => { r.send(r.s[i], { a: 'zieh', n: r.p(i).zug }); zaehl(r, 'zieh'); };
  r.pass = i => r.send(r.s[i], { a: 'pass', n: r.p(i).zug });
  r.ruf = i => r.send(r.s[i], { a: 'ruf' });
  r.fang = (i, j) => { r.send(r.s[i], { a: 'fang', p: r.s[j] }); zaehl(r, 'fang'); };
  r.wer = () => r.s.indexOf(r.v().dran);
  r.n = () => r.s.map((_, i) => r.p(i).hand.length);
  return r;
}
const VOLL = ['y1', 'y2', 'y3']; // passt nicht auf r5

{ // Start, Geben, Einstellungen
  const r = room(3);
  let v = r.v();
  ok(v.phase === 'geben' && v.key === 'k0' && v.total === 1800 && v.dran === null && !v.ich && v.hand.length === 7 && v.stapel === 108 - 22, 'Geben');
  ok(/^\d$/.test(karteVon(v.oben).w) && v.farbe === karteVon(v.oben).f && v.ablage.length === 1 && v.ablage[0].id === null, 'erste Karte ist eine Zahl');
  ok(!v.kann.ziehen && !v.kann.rufen && !v.spielbar.length && !v.rein.length, 'beim Geben geht nichts');
  r.send('p1', { a: 'zieh', n: 0 });
  ok(r.v().hand.length === 7, 'ziehen beim Geben');
  r.vor(1800);
  v = r.v();
  ok(v.phase === 'zug' && v.zug === 1 && v.total === 15000 && v.dran === v.people[0].id && v.people[0].dran, 'erster Zug');
  zaehl(r, 'Start');
  const x = room(2, { tisch: 9, rounds: 7, time: 3, ruecken: 'x', stapeln: 'nein', siebennull: 5 }).v();
  same([x.people.length, x.of, x.regeln, x.ruecken], [4, 3, { stapeln: true, siebennull: false, dazwischen: true }, 'keller'], 'Standard');
  const y = room(1, { tisch: 6 }).v();
  ok(y.people.length === 6 && y.people.filter(p => p.ki).length === 5 && y.people.every(p => p.name && p.fig) && new Set(y.people.map(p => p.name)).size === 6, 'KI füllt auf');
  ok(room(1).v().people.length === 2, 'mindestens zwei Sitze');
  ok(room(12).v().hand.length === 5 && room(9).v().hand.length === 7 && room(12, { tisch: 4 }).v().people.length === 12, '12 Sitze');
}
{ // Legen: Farbe, Wert, Farbwahl; falsche Züge
  const r = lage([['r1', 'y5', 'b7', 'wahl', 'r9'], VOLL, VOLL]);
  same(r.p(0).spielbar.map(k => karteVon(k).w), ['1', '5', 'wahl'].concat('9'), 'spielbar');
  same(r.p(1).spielbar, [], 'nicht dran');
  r.leg(0, 'b7');
  r.leg(0, 'wahl');
  r.leg(0, 'wahl', { f: 'lila' });
  r.send(r.s[1], { a: 'leg', k: r.k(1, 'y1') });
  r.send(r.s[0], { a: 'leg', k: '3' });
  r.send(r.s[0], { a: 'leg', r: 7, k: r.k(0, 'r1') });
  same([r.n()[0], r.wer()], [5, 0], 'Ungültiges verfällt');
  r.leg(0, 'wahl', { f: 'gelb' });
  let v = r.p(1);
  ok(v.farbe === 'gelb' && v.ablage.at(-1).f === 'gelb' && r.wer() === 1 && v.spielbar.length === 3 && r.upd === 1, 'Farbwahl');
  same(v.log.map(e => [e.t, e.id, e.f, e.rein]), [['leg', r.s[0], 'gelb', false]], 'log');
  const doppelt = r.k(1, 'y1');
  r.send(r.s[1], { a: 'leg', k: doppelt, f: 'rot' });
  r.send(r.s[1], { a: 'leg', k: doppelt });
  ok(r.p(1).hand.length === 2 && r.p(1).farbe === 'gelb' && r.p(1).ablage.at(-1).f === null, 'doppelt ignoriert');
}
{ // Ziehen und Passen, alte n
  const r = lage([['y1', 'y2'], VOLL, VOLL], { zieh: ['r3', 'b1'] });
  const alt = r.p(0).zug;
  r.zieh(0);
  let v = r.p(0);
  ok(v.gezogen !== null && passt('r3')(v.gezogen) && r.wer() === 0 && v.kann.passen && !v.kann.ziehen && v.spielbar.length === 1, 'passende Karte darf bleiben');
  r.zieh(0);
  ok(r.p(0).hand.length === 3, 'nur eine ziehen');
  ok(r.p(1).gezogen === null && r.p(1).log.at(-1).z === 1, 'fremd gezogen bleibt geheim');
  r.send(r.s[0], { a: 'pass', n: alt - 1 });
  ok(r.wer() === 0, 'altes n');
  r.pass(0);
  ok(r.wer() === 1 && r.p(0).gezogen === null, 'gepasst');
  r.send(r.s[1], { a: 'zieh', n: alt });
  ok(r.p(1).hand.length === 3, 'altes zieh');
  r.zieh(1); // b1 passt nicht
  ok(r.wer() === 2 && r.p(1).hand.length === 4, 'unpassende: weiter');
}
{ // Zeit um
  const r = lage([['r1', 'y2'], VOLL, VOLL], { zieh: ['b1', 'r3'] });
  r.vor(15000);
  ok(r.wer() === 1 && r.n()[0] === 3 && r.p(0).log.at(-1).grund === 'zeit', 'Zeit: eine ziehen');
  r.zieh(1);
  ok(r.p(1).gezogen !== null, 'gezogen');
  r.vor(15000);
  ok(r.wer() === 2 && r.n()[1] === 4 && r.p(0).log.at(-1).t === 'passt', 'Zeit nach Ziehen: passen');
}
{ // Stapeln
  const r = lage([['r+2', 'y1', 'y2'], ['g+2', '+4', 'r9'], ['b+2', 'y3', 'y4']]);
  r.leg(0, 'r+2');
  let v = r.p(1);
  ok(v.strafe === 2 && v.strafeArt === '+2' && v.total === 15000 && v.spielbar.length === 1 && passt('g+2')(v.spielbar[0]), 'nur +2 auf +2');
  r.leg(1, 'r9');
  r.leg(1, '+4', { f: 'rot' });
  ok(r.n()[1] === 3, 'Strafe sperrt anderes');
  r.leg(1, 'g+2');
  r.leg(2, 'b+2');
  ok(r.p(0).strafe === 6 && r.wer() === 0 && !r.p(0).spielbar.length, 'wächst');
  r.zieh(0);
  ok(r.n()[0] === 8 && r.p(0).strafe === 0 && r.wer() === 1 && r.p(0).log.at(-1).z === 6, 'alles ziehen und aussetzen');
  const q = lage([['+4', 'y1', 'y2'], ['+4', 'g+2', 'y3'], VOLL]);
  q.leg(0, '+4', { f: 'gruen' });
  same(q.p(1).spielbar.map(k => karteVon(k).w), ['+4'], 'nur +4 auf +4');
  q.leg(1, '+4', { f: 'blau' });
  ok(q.p(2).strafe === 8 && q.p(2).farbe === 'blau', '+8');
  q.vor(15000);
  ok(q.n()[2] === 11 && q.wer() === 0, 'Zeit: Strafe');
}
{ // Ohne Stapeln
  const r = lage([['r+2', 'y1', 'y2'], ['g+2', 'r9', 'y3'], VOLL], { set: { stapeln: 0 } });
  r.leg(0, 'r+2');
  ok(r.p(1).total === 1800 && !r.p(1).spielbar.length && r.p(1).kann.ziehen, 'kurze Pause');
  r.leg(1, 'g+2');
  r.vor(1800);
  ok(r.n()[1] === 5 && r.wer() === 2 && r.p(0).strafe === 0, 'zieht von selbst');
}
{ // Aussetzen und Richtungswechsel, zu dritt und zu zweit
  const r = lage([['raus', 'y1', 'y2'], VOLL, ['rdreh', 'y1', 'y2']]);
  r.leg(0, 'raus');
  ok(r.wer() === 2 && r.p(0).log.at(-1).id === r.s[1], 'aussetzen');
  r.leg(2, 'rdreh');
  ok(r.wer() === 1 && r.p(0).richtung === -1, 'dreht');
  r.vor(15000);
  ok(r.wer() === 0, 'andersherum');
  const z = lage([['raus', 'rdreh', 'r1', 'y1'], VOLL]);
  const alt = z.p(0).zug;
  z.leg(0, 'raus');
  ok(z.wer() === 0 && z.p(0).zug === alt + 1, 'zu zweit: aussetzen');
  z.leg(0, 'rdreh');
  ok(z.wer() === 0 && z.p(0).log.some(e => e.t === 'aussetzen' && e.id === z.s[1]), 'zu zweit: drehen wie aussetzen');
}
{ // 7 und 0
  const set = { siebennull: 1 };
  const r = lage([['r7', 'y1'], ['b1', 'b2', 'b3', 'b4'], ['g0', 'g1', 'g2']], { set });
  r.leg(0, 'r7');
  r.leg(0, 'r7', { z: r.s[0] });
  r.leg(0, 'r7', { z: 'niemand' });
  ok(r.n()[0] === 2, '7 braucht ein Ziel');
  r.leg(0, 'r7', { z: r.s[2] });
  same(r.n(), [3, 4, 1], 'getauscht');
  ok(r.p(0).people[2].gerufen && !r.p(0).people[2].offen && r.p(0).log.at(-1).t === 'tausch', 'durch Tausch gerufen');
  const z = lage([['r0', 'y1'], ['b1', 'b2', 'b3'], ['g1', 'g2', 'g3', 'g4']], { set });
  const vorher = z.s.map((_, i) => z.p(i).hand);
  z.leg(0, 'r0');
  same(z.s.map((_, i) => z.p(i).hand), [vorher[2], vorher[0].slice(1), vorher[1]], 'rotiert in Spielrichtung');
  ok(z.p(0).people[1].gerufen && !z.p(0).people[0].offen && z.p(0).log.at(-1).t === 'rotation', 'Rotation: gerufen');
  const l = lage([['r7'], VOLL], { set });
  l.leg(0, 'r7');
  ok(l.p(0).phase === 'ende' && l.p(0).ergebnis.sieger === l.s[0], 'letzte 7 tauscht nicht');
  const o = lage([['r7', 'y1'], VOLL]);
  o.leg(0, 'r7');
  same(o.n(), [1, 3], 'ohne Hausregel bleibt 7 eine Zahl');
}
{ // Dazwischenwerfen
  const r = lage([['r1', 'y2', 'y3'], VOLL, ['r5', 'r5', 'b1']], { top: 'g5' });
  ok(!r.p(2).rein.length, 'gleicher Wert reicht nicht');
  const a = lage([['r3', 'y2', 'y3'], VOLL, ['r3', 'b1', 'b2']], { top: 'r5' });
  a.leg(0, 'r3');
  ok(a.p(2).rein.length === 1 && a.wer() === 1, 'rein');
  a.leg(2, 'r3');
  ok(a.wer() === 0 && a.p(0).log.at(-1).rein && a.n()[2] === 2, 'danach geht es nach ihm weiter');
  const e = lage([['r1', 'y2', 'y3'], VOLL, ['r5', 'b1']], { set: { dazwischen: 0 } });
  ok(!e.p(2).rein.length, 'aus');
  e.leg(2, 'r5');
  ok(e.n()[2] === 2, 'aus: abgelehnt');
  // Während einer Strafe
  const p = lage([['r+2', 'y2', 'y3'], VOLL, ['r+2', 'b1', 'b2']]);
  p.leg(0, 'r+2');
  p.leg(2, 'r+2');
  ok(p.p(0).strafe === 4 && p.wer() === 0, '+2 dazwischen');
  const q = lage([['r+2', 'y2', 'y3'], VOLL, ['r+2', 'b1', 'b2']], { set: { stapeln: 0 } });
  q.leg(0, 'r+2');
  ok(!q.p(2).rein.length, 'ohne Stapeln nicht');
  q.leg(2, 'r+2');
  ok(q.n()[2] === 3, 'ohne Stapeln abgelehnt');
  // Als letzte Karte, mit 7
  const l = lage([['r3', 'y2'], VOLL, ['r3']]);
  l.leg(0, 'r3');
  l.leg(2, 'r3');
  ok(l.p(0).phase === 'ende' && l.p(0).ergebnis.sieger === l.s[2], 'letzte Karte dazwischen');
  const s = lage([['r7', 'y1', 'y2'], VOLL, ['r7', 'b1', 'b2', 'b3']], { set: { siebennull: 1 } });
  s.leg(0, 'r7', { z: s.s[1] });
  s.leg(2, 'r7', { z: s.s[0] });
  same(s.n(), [3, 2, 3], '7 dazwischen');
  // Ziehender wird unterbrochen
  const u = lage([['y1', 'y2'], ['r5', 'b1'], VOLL], { top: 'r5', zieh: ['r3'] });
  u.zieh(0);
  u.leg(1, 'r5');
  ok(u.wer() === 2 && u.p(0).gezogen === null, 'Zug des anderen verfällt');
}
{ // KELLER!: rufen, Schonzeit, erwischen
  const r = lage([['r1', 'y2'], VOLL, VOLL]);
  ok(r.p(0).kann.rufen && !r.p(1).kann.rufen, 'rufen mit 2, wenn dran');
  r.ruf(1);
  r.leg(0, 'r1');
  ok(r.p(1).people[0].offen && !r.p(1).people[0].fangbar, 'offen');
  r.fang(1, 0);
  ok(r.n()[0] === 1, 'Schonzeit');
  r.vor(899);
  r.fang(1, 0);
  ok(r.n()[0] === 1, '899 ms');
  r.vor(30);
  ok(r.p(1).people[0].fangbar, 'fangbar');
  r.fang(0, 0);
  r.fang(1, 0);
  ok(r.n()[0] === 3 && !r.p(1).people[0].offen && r.p(1).log.some(e => e.t === 'erwischt' && e.id === r.s[0] && e.von === r.s[1]), 'erwischt: +2');
  r.fang(2, 0);
  ok(r.n()[0] === 3, 'nur einmal');
  const a = lage([['r1', 'y2'], VOLL, VOLL]);
  a.ruf(0);
  ok(a.p(1).people[0].gerufen && a.p(0).log.at(-1).t === 'ruf', 'gerufen');
  a.leg(0, 'r1');
  ok(!a.p(1).people[0].offen && !a.p(0).kann.rufen, 'nicht offen');
  const b = lage([['r1', 'y2'], VOLL, VOLL]);
  b.leg(0, 'r1');
  ok(b.p(0).kann.rufen, 'mit 1 nachrufen');
  b.ruf(0);
  b.vor(1000);
  b.fang(1, 0);
  ok(b.n()[0] === 1, 'nachgerufen');
  const c = lage([['r1', 'y2'], VOLL, VOLL], { zieh: ['b9'] });
  c.leg(0, 'r1');
  c.vor(1000);
  c.zieh(1); // der Nächste ist fertig
  c.fang(2, 0);
  ok(c.n()[0] === 1 && !c.p(1).people[0].offen, 'zu spät');
  const d = lage([['y1', 'y2'], VOLL, VOLL]);
  ok(!d.p(0).kann.rufen, 'mit 2 ohne passende Karte nicht');
  const e = lage([['r1', 'y2'], VOLL, VOLL], { zieh: ['b1'] });
  e.ruf(0);
  e.zieh(0);
  ok(!e.p(1).people[0].gerufen, 'Ruf verfällt beim Ziehen');
}
{ // Ende, Punkte, Plätze, weiter
  const r = lage([['r1'], ['b9', 'baus'], ['y4'], ['g9', 'gaus']]);
  r.leg(0, 'r1');
  let v = r.p(0);
  ok(v.phase === 'ende' && v.total === 15000 && v.ergebnis.name === 'N' + r.s[0], 'Ende');
  same(v.ergebnis.plaetze.map(p => [r.s.indexOf(p.id), p.platz, p.n, p.punkte, p.gain]), [[0, 1, 0, 0, 112], [2, 2, 1, 4, 30], [1, 3, 2, 29, 15], [3, 3, 2, 29, 15]], 'Plätze');
  same([r.pts[r.s[0]], r.pts[r.s[2]], r.pts[r.s[1]]], [112, 30, 15], 'score');
  ok(v.people.find(p => p.id === r.s[0]).total === 112, 'total');
  for (const id of r.s.slice(0, 3)) r.send(id, { a: 'weiter' });
  ok(r.p(0).phase === 'ende' && r.p(0).people[0].ready, 'wartet auf alle');
  r.send(r.s[3], { a: 'weiter' });
  ok(r.p(0).round === 1 && r.p(0).phase === 'geben' && r.p(0).key === 'k1', 'nächste Runde');
  r.vor(1800);
  ok(r.p(0).dran === r.s[1], 'nächster Sitz beginnt');
  zaehl(r, 'neue Runde');
  // Höchstens 300 + 50, unter 4 Sitzen kein dritter Platz, letzte +4 zählt
  const h = lage([['+4'], ['wahl', 'wahl', 'wahl', 'wahl', '+4'], ['+4', '+4']]);
  h.leg(0, '+4', { f: 'rot' });
  v = h.p(0);
  same(v.ergebnis.plaetze.map(p => [p.platz, p.n, p.gain]), [[1, 0, 350], [2, 2, 30], [3, 9, 0]], 'Deckel und letzte +4');
  const z = lage([['r+2'], VOLL, VOLL]);
  z.leg(0, 'r+2');
  ok(z.p(0).phase === 'ende' && z.n()[1] === 5, 'letzte +2: der Nächste zieht');
  const g = room(1, { rounds: 1, tisch: 4 });
  for (let i = 0; i < 2000 && !g.done; i++) g.fire();
  ok(g.done === 1, 'allein und untätig: endet');
}
{ // Leerer Stapel: neu mischen, und wenn gar nichts mehr geht, nicht hängen
  const r = lage([['y1'], VOLL], { top: 'r5' });
  const q = r.run.intern();
  q.ablage.unshift(...q.stapel.splice(0).map(k => ({ k, f: null, id: null })));
  r.zieh(0);
  ok(r.n()[0] === 2 && r.p(0).log.some(e => e.t === 'mischen') && r.p(0).stapel > 80 && r.p(0).ablage.length === 1, 'gemischt');
  const l = lage([['y1', 'y2'], ['y3', 'y4']], { top: 'r5', leerStapel: true });
  l.zieh(0);
  ok(l.wer() === 1 && l.n()[0] === 2, 'nichts zu ziehen: weiter');
  const h = l.run.intern(), s1 = h.haende.get(l.s[1]);
  // Alles Legbare in die erste Hand, sie bleibt aber untätig
  h.haende.get(l.s[0]).push(...s1.splice(2));
  for (let i = 0; i < 4 && l.p(0).phase === 'zug'; i++) l.vor(15000);
  ok(l.p(0).phase === 'ende' && l.p(0).ergebnis.plaetze[0].platz === 1, 'Stillstand beendet die Runde');
}
{ // Geheimes
  const r = lage([['r1', 'y2', 'wahl'], ['b1', 'b2', 'b3'], ['g1', 'g2', 'g3']]);
  const fremd = r.v('wer');
  ok(fremd.watch && !fremd.hand.length && !fremd.spielbar.length && !fremd.rein.length && fremd.gezogen === null && !Object.values(fremd.kann).some(Boolean) && fremd.people.every(p => p.n === 3), 'Zuschauer');
  const v = r.p(1);
  same(Object.keys(v).sort(), ['key', 'phase', 'round', 'of', 'left', 'total', 'watch', 'regeln', 'ruecken', 'zug', 'dran', 'ich', 'richtung', 'farbe', 'oben', 'ablage', 'stapel', 'strafe', 'strafeArt', 'hand', 'spielbar', 'rein', 'gezogen', 'kann', 'people', 'log', 'ergebnis'].sort(), 'Felder');
  ok(v.ergebnis === null && v.people.every(p => !('hand' in p) && !('karten' in p)), 'keine fremden Karten');
  v.hand.length = 0;
  ok(r.p(1).hand.length === 3, 'view ist eine Kopie');
}
{ // Abgang, Wiederkommen, Neuankömmling, KI-Anschluss
  let sah = [];
  const denk = v => {
    sah.push(v.people.find(p => p.me).id);
    return v.ich ? [{ key: 'zug ' + v.zug, ms: 2000, m: { a: 'zieh', r: v.round, n: v.zug } }] : [];
  };
  const r = lage([VOLL, VOLL, VOLL], { top: 'r5', denk, zieh: ['b1', 'b2', 'b3', 'b4'] });
  ok(!sah.length, 'Menschen plant niemand');
  const [a, b, c] = r.s;
  r.changed([b, c]); // mitten im eigenen Zug
  ok(sah.includes(a) && r.v(b).people[0].ki && r.v(a).watch && !r.v(a).hand.length, 'KI übernimmt');
  r.vor(2000);
  ok(r.wer() === 1 && r.run.intern().haende.get(a).length === 4, 'KI zieht');
  r.changed([a, b, c]);
  ok(!r.v(a).watch && r.v(a).hand.length === 4 && !r.v(b).people[0].ki, 'wieder da');
  // Geht und kommt im selben Zug: kein doppelter Zug, beim zweiten Gehen plant die KI neu
  r.changed([a, c]);
  r.changed([a, b, c]);
  r.vor(2000);
  ok(r.wer() === 1 && r.run.intern().haende.get(b).length === 3, 'zurück: KI lässt die Finger davon');
  r.changed([a, c]);
  r.vor(2000);
  ok(r.wer() === 2, 'erneut weg: KI spielt');
  r.changed([a, c, 'neu']);
  ok(r.v('neu').watch && r.v('neu').people.length === 3 && !r.v('neu').hand.length, 'Neue schauen zu');
  r.send('neu', { a: 'zieh', n: r.v('neu').zug });
  zaehl(r, 'Neuer');
  const q = lage([['r1'], VOLL, VOLL], { denk: still });
  q.changed([...q.s, 'neu']);
  q.leg(0, 'r1');
  q.changed([q.s[0], q.s[1], 'neu']);
  for (const id of [q.s[0], q.s[1]]) q.send(id, { a: 'weiter' });
  const v = q.v('neu');
  ok(v.round === 1 && !v.watch && v.hand.length === 7 && v.people.length === 3 && !v.people.some(p => p.id === q.s[2]), 'nächste Runde: neu dabei, Fortgegangener weg');
  q.changed([]);
  ok(q.done === 1, 'kein Mensch mehr');
  const t = room(2, {}, { bots: ['p2'] });
  t.changed(['p2']);
  ok(t.done === 1, 'nur Testspieler: Ende');
  // Fälligkeit bleibt über ctx.phase erhalten, jeder key nur einmal
  let mal = 0;
  const spaet = v => [{ key: 'einmal', ms: 20000, m: { a: 'ruf', r: v.round } }];
  const s = room(2, { tisch: 4 }, { denk: v => { mal++; return spaet(v); } });
  s.vor(1800);
  s.vor(15000);
  ok(mal > 2 && s.timers.length === 3, 'offene Züge neu eingeplant: ' + s.timers.length); // Zug + 2 KI
  s.vor(20000);
  ok(s.timers.length === 1, 'key nur einmal');
  // Fehler in plan halten nichts auf
  const laut = console.error;
  console.error = () => {};
  const f = room(1, { tisch: 4, rounds: 1 }, { denk: () => { throw new Error('kaputt'); } });
  for (let i = 0; i < 3000 && !f.done; i++) f.fire();
  console.error = laut;
  ok(f.done === 1, 'Fehler in plan');
}

{ // KI-Sitze schrumpfen und wachsen zwischen den Runden: nie zwei Sitze mit derselben Nummer
  for (let g = 0; g < 200; g++) {
    const r = room(1, { tisch: 6, rounds: 5 });
    for (const k of [4, 1, 5, 2]) {
      r.changed(Array.from({ length: k }, (_, i) => 'p' + (i + 1)));
      const runde = r.v().round;
      for (let i = 0; i < 20000 && r.v().round === runde; i++) r.fire();
      const ids = r.v().people.map(p => p.id), namen = r.v().people.map(p => p.name);
      ok(ids.length === 6 && new Set(ids).size === 6 && new Set(namen).size === 6, `Sitze doppelt: ${ids}`);
      zaehl(r, 'Sitzwechsel');
    }
  }
}

// ---------- Zufallspartien ----------
// Einfacher Ersatz für die KI
function ersatz(v) {
  const ich = v.people.find(p => p.me).id, r = v.round, out = [];
  const legen = k => {
    const c = karteVon(k), m = { a: 'leg', r, k };
    if (c.f === null) m.f = any(FARBEN);
    if (c.w === '7') m.z = any(v.people.filter(p => p.id !== ich)).id;
    return m;
  };
  const dazu = (key, m, ms = 200 + Math.random() * 1500) => out.push({ key, ms, m });
  if (v.phase === 'ende') dazu('weiter', { a: 'weiter', r });
  if (v.kann.rufen && Math.random() < 0.7) dazu('ruf ' + v.zug, { a: 'ruf', r }, 100 + Math.random() * 1500);
  for (const p of v.people) if (p.fangbar && !p.me) dazu(`fang ${p.id} ${v.zug}`, { a: 'fang', r, p: p.id });
  if (v.ich) {
    const key = `zug ${v.zug} ${v.gezogen}`;
    if (v.spielbar.length && Math.random() < 0.95) dazu(key, legen(any(v.spielbar)));
    else dazu(key, v.kann.passen ? { a: 'pass', r, n: v.zug } : { a: 'zieh', r, n: v.zug });
  } else if (v.rein.length) dazu(`rein ${v.zug} ${v.oben}`, legen(v.rein[0]), 100 + Math.random() * 1200);
  return out;
}
const unsinn = (raum, r) => {
  const k = () => any([Math.floor(Math.random() * 120) - 5, any(raum.v(any(raum.ids) ?? 'x').hand), '3', null, 1.5, NaN, {}]);
  return any([null, 7, 'leg', [], {}, { a: 'leg' }, { a: 'x', r }, { a: any(['leg', 'zieh', 'pass', 'ruf', 'fang', 'weiter']), r: any([r, r, r, -1, String(r)]),
    k: k(), f: any(['rot', 'lila', null, 3]), z: any([...raum.ids, 'ki1', 'x', null]), n: any([0, 1, '2', null]), p: any(['ki1', 'p1', 'p2', null, '__proto__']) }]);
};

const start = Date.now(), zahl = { partien: 0, runden: 0, schritte: 0, leg: 0, rein: 0, erwischt: 0, mischen: 0, tausch: 0, rotation: 0, strafe: 0 };
for (let g = 0; g < 4000 && Date.now() - start < 20000; g++) {
  const set = { stapeln: g & 1, siebennull: g >> 1 & 1, dazwischen: g >> 2 & 1, tisch: any([0, 4, 5, 6]), rounds: any([1, 1, 3]), time: any([10, 15, 25]) };
  const k = g % 12 + 1, bots = Array.from({ length: Math.floor(Math.random() * Math.min(3, k)) }, (_, i) => 'p' + (k - i));
  const r = room(k, set, { bots, denk: ersatz });
  zahl.partien++;
  let bis = 0, s = 0, runde = -1, neu = k;
  const ruhe = Math.random() < 0.2; // manche Partien ohne Kommen und Gehen
  for (; s < 20000 && !r.done; s++) { // selten dauert eine Partie über 5000 Schritte
    const x = Math.random();
    if (x < 0.5) r.fire();
    else if (x < 0.8) { // ein Mensch spielt
      const id = any(r.ids.filter(id => !r.bots.includes(id)));
      now += Math.random() * 300;
      const plan = ersatz({ ...r.v(id), people: r.v(id).people.length && r.v(id).watch ? [{ id, me: true }] : r.v(id).people });
      if (plan.length) r.run.act(id, any(plan).m);
    } else if (x < 0.999 || ruhe) r.run.act(any([...r.ids, 'fremd', 'ki1']), unsinn(r, r.v('fremd').round));
    else {
      const weg = r.ids.length > 1 && (Math.random() < 0.5 || r.ids.length >= 12);
      const draussen = Array.from({ length: neu }, (_, i) => 'p' + (i + 1)).filter(id => !r.ids.includes(id));
      if (weg) { const id = any(r.ids.filter(id => id !== 'p1')); r.changed(r.ids.filter(q => q !== id)); }
      else if (r.ids.length < 12) r.changed([...r.ids, draussen.length && Math.random() < 0.7 ? any(draussen) : 'p' + ++neu]);
    }
    zaehl(r, `Partie ${g}, Schritt ${s}`);
    const v = r.v(any(r.ids) ?? 'x');
    if (v.round !== runde) { runde = v.round; zahl.runden++; bis = 0; }
    for (const e of v.log) if (e.n > bis) {
      bis = e.n;
      if (e.t === 'leg') { zahl.leg++; if (e.rein) zahl.rein++; } else if (e.t === 'zieh') { if (e.grund === 'strafe') zahl.strafe++; } else if (e.t in zahl) zahl[e.t]++;
    }
    const q = r.run.intern(), ich = v.people.find(p => p.me);
    ok(!v.watch ? v.hand.join() === q.haende.get(ich.id).join() : !v.hand.length, 'nur eigene Hand');
    ok([...v.spielbar, ...v.rein, ...v.gezogen === null ? [] : [v.gezogen]].every(c => v.hand.includes(c)), 'spielbar aus eigener Hand');
    ok(v.rein.every(c => gleich(c, v.oben)) && v.stapel === q.stapel.length && (v.phase !== 'zug' || v.people.filter(p => p.dran).length === 1), 'Ansicht stimmt');
    ok(v.phase !== 'zug' || v.people.every(p => p.n > 0), 'leere Hand beendet');
    if (v.phase === 'ende') ok(v.ergebnis.plaetze.every(p => p.punkte === p.karten.reduce((a, c) => a + punkte(c), 0) && p.gain <= 350), 'Ergebnis');
  }
  ok(r.done === 1, `Partie ${g} endet: ${JSON.stringify(set)} k=${k} Schritt ${s} ${r.v('x').phase}`);
  zahl.schritte += s;
}
ok(zahl.partien >= 1000 && zahl.rein && zahl.erwischt && zahl.mischen && zahl.tausch && zahl.rotation && zahl.strafe, 'alles kam vor');
console.log(Object.entries(zahl).map(e => e.join(' ')).join(', '));
console.log(fehler ? `${n} Prüfungen, ${fehler} Fehler` : `${n} Prüfungen, alles in Ordnung`);
