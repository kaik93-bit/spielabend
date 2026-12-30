// Staubsauger-Simulator: Regeln, Schummelversuche, Speichern, Bosse, Urknall. Mit simulierter Uhr, dauert Sekunden.
let now = 1e12, seq = 0, n = 0;
const jobs = new Map(), store = new Map();
Date.now = () => now;
globalThis.localStorage = undefined;
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) } });
const Z = await import('../js/sauger/zahlen.js');
const { default: game, keepCopy, copies } = await import('../js/games/sauger.js');
const ok = (c, msg) => { n++; if (!c) { console.error('FEHLER:', msg); process.exitCode = 1; } };
const near = (a, b) => Math.abs(a - b) <= Math.abs(b) * 1e-9;

function room(ids = ['p1', 'p2'], slot = 1) {
  const r = { ids, evs: [], pts: {}, done: false, ticks: [] };
  r.run = game.create({
    hostId: 'p1', online: () => r.ids, isOnline: id => r.ids.includes(id), name: id => id, score: (id, k) => { r.pts[id] = (r.pts[id] ?? 0) + k; },
    every: (ms, fn) => r.ticks.push(fn), update() {}, emit: e => r.evs.push(structuredClone(e)), finish: () => { r.done = true; },
  }, { slot });
  r.view = (id = 'p1') => r.run.view(id);
  r.act = (id, m) => r.run.act(id, m);
  r.wait = ms => { for (let t = 0; t < ms; t += 100) { now += 100; r.ticks.forEach(f => f()); } };
  r.find = (tier, skip = 0) => { const v = r.view(); return Z.SLOT_TIER.map((t, i) => i).filter(i => Z.SLOT_TIER[i] === tier && v.gens[i] % 2 === 0)[skip]; };
  r.grab = (id, i, at) => { const g = r.view().gens[i], t = Z.thing(r.view().s.place, i, g); r.act(id, { a: 'pos', x: at?.x ?? t.x, z: at?.z ?? t.z, r: 0 }); r.act(id, { a: 'take', l: [[i, g]] }); return g; };
  return r;
}
const stand = (o, slot = 1) => store.set('kellerkinder-sauger-' + slot, JSON.stringify({ ...Z.newSave(), saved: now, ...o }));

{ // Einsammeln
  const r = room();
  let i = r.find(0), g = r.grab('p1', i);
  ok(near(r.view().s.dust, Z.crowd(2)), 'erstes Ding falsch bezahlt');
  ok(r.view().gens[i] === g + 1, 'Ding liegt noch da');
  const d = r.view().s.dust;
  r.act('p2', { a: 'pos', x: 0, z: 0, r: 0 });
  r.act('p1', { a: 'take', l: [[i, g]] });
  r.act('p1', { a: 'take', l: [[i, g + 1]] });
  ok(r.view().s.dust === d, 'doppelt eingesammelt');
  r.grab('p1', r.find(3));
  ok(r.view().s.dust === d, 'zu Großes eingesammelt');
  const v = r.view(), weit = Z.SLOT_TIER.map((t, k) => k).find(k => Z.SLOT_TIER[k] === 0 && v.gens[k] % 2 === 0 && Z.thing(0, k, v.gens[k]).x > 5);
  r.act('p1', { a: 'pos', x: -20, z: 0, r: 0 });
  r.act('p1', { a: 'take', l: [[weit, v.gens[weit]]] });
  ok(r.view().s.dust === d, 'aus der Ferne eingesammelt');
  r.wait(14000);
  ok(r.view().gens[i] === g + 2, 'nichts Neues nachgewachsen');
  // Unsinn darf nichts kaputt machen
  for (const m of [{}, { a: 'take' }, { a: 'take', l: 5 }, { a: 'take', l: [null, 3, [], [NaN, 1], [-1, 0], [999, 0], ['0', 0]] }, { a: 'pos', x: 'a', z: NaN, r: Infinity }, { a: 'pos', x: 1e9, z: -1e9, r: 1e9 },
    { a: 'buy' }, { a: 'buy', k: '__proto__' }, { a: 'buy', k: 'size', n: 1e9 }, { a: 'perk', k: 'wert' }, { a: 'turbo' }, { a: 'magnet' }, { a: 'boss' }, { a: 'bang' }, { a: 'bring', l: [null, 1, {}, { v: 1 }] }, { a: 'adopt', id: 'x' },
    { a: 'constructor' }, { a: 'toString' }]) for (const id of ['p1', 'p2', 'fremd']) r.act(id, m);
  r.wait(300);
  const s = r.view().s;
  ok(Number.isFinite(s.dust) && s.dust >= 0 && s.place === 0 && !r.view().boss, 'Unsinn verändert den Stand');
  const p = r.evs.filter(e => e.k === 'sauger').at(-1).p;
  ok(p.every(([, x, z, w]) => Math.abs(x) <= Z.HALF.x && Math.abs(z) <= Z.HALF.z && Number.isFinite(w)), 'Ort nicht begrenzt');
  for (const a of ['fresh', 'end', 'bang', 'adopt']) r.act('p2', { a });
  ok(!r.done, 'Gast kann das Spiel beenden');
  ok(!r.view('p2').host && !r.view('fremd').host && r.view('fremd').watch, 'Rechte falsch');
}
{ // Kaufen, Turbo, Magnet, Punkte
  stand({ dust: 1000 });
  const r = room(['p1']);
  const c = Z.price(r.view().s, 'bag');
  r.act('p1', { a: 'buy', k: 'bag' });
  ok(r.view().s.up.bag === 1 && near(r.view().s.dust, 1000 - c), 'Kauf falsch verrechnet');
  r.act('p1', { a: 'buy', k: 'luck' });
  ok(!r.view().s.up.luck, 'gesperrte Verbesserung gekauft');
  r.act('p1', { a: 'buy', k: 'bag', n: 10 });
  ok(r.view().s.dust >= 0, 'Kasse im Minus');
  stand({ place: 1, dust: 1e12, up: { size: 9, turbo: 1, magnet: 1, bag: 0 } });
  const q = room(['p1']);
  q.act('p1', { a: 'pos', x: 0, z: 0, r: 0 });
  q.act('p1', { a: 'magnet' }); q.act('p1', { a: 'magnet' });
  ok(q.evs.filter(e => e.k === 'sauger-magnet').length === 1 && q.view().team[0].n > 0, 'Magnet geht falsch');
  q.act('p1', { a: 'turbo' }); q.act('p1', { a: 'turbo' });
  ok(q.evs.filter(e => e.k === 'sauger-turbo').length === 1, 'Turbo ohne Wartezeit');
  for (let k = 0; k < 400; k++) { for (const t of [0, 1, 2, 3]) { const i = q.find(t); if (i !== undefined) q.grab('p1', i); } q.wait(4000); }
  ok(q.pts.p1 > 100 && q.pts.p1 <= 1500, 'Punkte je Runde nicht begrenzt: ' + q.pts.p1);
  q.act('p1', { a: 'end' });
  ok(q.done, 'Feierabend geht nicht');
}
// Alle Bosse: gewinnen führt weiter, verlieren macht ihn schwächer und kostet keinen zweiten Köder
for (let place = 0; place < Z.PLACES.length; place++) {
  stand({ place, dust: Z.baitPrice({ place }) * 50, up: { size: place * 6 + 4, ram: 40, robot: 3 }, perks: { boss: 10 } });
  const r = room(['p1', 'p2', 'p3']);
  r.act('p2', { a: 'boss' });
  ok(!r.view().boss, 'Boss zu früh');
  r.act('p1', { a: 'buy', k: 'size' }); r.act('p1', { a: 'buy', k: 'size' });
  ok(r.view().s.up.size === place * 6 + 5, 'Größe über das Ende hinaus gekauft');
  const before = r.view().s.dust;
  r.act('p2', { a: 'boss' });
  const hp = r.view().boss.max;
  ok(r.view().s.dust < before, 'Köder war umsonst');
  r.wait(Z.BOSS_MS + 500);
  ok(!r.view().boss && r.view().s.place === place && r.evs.some(e => e.won === false), 'Boss läuft nicht ab');
  const after = r.view().s.dust;
  r.act('p1', { a: 'boss' });
  ok(r.view().s.dust === after && r.view().boss.max < hp, 'zweiter Versuch falsch');
  for (let t = 0; t < 700 && r.view().boss; t++) { const b = r.view().boss; for (const id of r.ids) r.act(id, { a: 'pos', x: b.x, z: b.z, r: 0 }); r.wait(100); }
  ok(r.evs.some(e => e.won === true), 'Boss nicht besiegbar an Ort ' + place);
  const s = r.view().s;
  if (place < Z.PLACES.length - 1) ok(s.place === place + 1 && s.up.size === s.place * 6 && !s.baited, 'Ortswechsel falsch');
  else {
    ok(s.done && s.place === place, 'Finale falsch');
    r.act('p2', { a: 'bang' });
    ok(r.view().s.done, 'Gast kann den Urknall auslösen');
    r.act('p1', { a: 'bang' });
    const b = r.view().s;
    ok(b.gold === 12 && b.runs === 1 && b.place === 0 && b.dust === 0 && b.perks.boss === 10 && !b.up.robot, 'Urknall falsch');
    r.act('p1', { a: 'perk', k: 'start' });
    ok(r.view().s.gold === 8 && r.view().s.up.nozzle === 2, 'Goldstaub falsch');
  }
}
{ // Speichern, Offline-Ertrag, Kopien
  stand({ dust: 5, up: { size: 2, robot: 4 }, time: 500 });
  let r = room(['p1']);
  r.wait(6000);
  const s1 = r.view().s;
  r.run.end();
  const alt = JSON.parse(store.get('kellerkinder-sauger-1'));
  ok(near(alt.dust, s1.dust), 'beim Beenden nicht gespeichert');
  now += 3600e3;
  r = room(['p1']);
  const rate = Z.autoRate(r.view().s), v = r.view();
  ok(v.away && near(v.away.dust, rate * 3600 * Z.nightShare(v.s)) && near(v.s.dust, alt.dust + v.away.dust), 'Offline-Ertrag falsch');
  now += 90 * 86400e3; r.run.end(); now += 90 * 86400e3;
  ok(near(room(['p1']).view().away.dust, rate * Z.nightHours(v.s) * 3600 * Z.nightShare(v.s)), 'Offline-Ertrag nicht begrenzt');
  store.set('kellerkinder-sauger-2', '{kaputt');
  ok(room(['p1'], 2).view().s.place === 0, 'kaputter Spielstand bricht ab');
  for (const raw of [null, 5, [], {}, { v: 1, id: '<b>' }, { v: 2, id: '0123456789ab' }]) ok(Z.cleanSave(raw) === null, 'Unsinn als Spielstand angenommen');
  const wild = Z.cleanSave({ v: 1, id: '0123456789ab', place: 99, dust: Infinity, gold: -5, up: { size: 1e9, bag: 1e9, evil: 3 }, album: { evil: 1 }, fails: 'x', saved: 9e99 });
  ok(wild.place === 4 && wild.dust === 0 && wild.gold === 0 && wild.up.size === 29 && wild.up.bag === 200 && !wild.up.evil && !wild.album.evil && wild.saved <= now, 'Spielstand nicht begrenzt');
  store.clear();
  const h = room();
  const mit = { ...Z.newSave(), id: 'aaaaaaaaaaaa', place: 2, time: 9000, up: { size: 13 }, saved: now };
  h.act('p2', { a: 'bring', l: [mit] });
  ok(h.view().offers.length === 1 && h.view('p2').offers.length === 0, 'Angebot falsch gezeigt');
  h.act('p2', { a: 'adopt', id: mit.id });
  ok(h.view().s.place === 0, 'Gast übernimmt selbst');
  h.act('p1', { a: 'adopt', id: mit.id });
  ok(h.view().s.place === 2 && h.view().s.up.size === 13 && !h.view().offers.length, 'Übernehmen geht nicht');
  h.act('p1', { a: 'fresh' });
  ok(h.view().s.place === 0 && copies().some(c => c.id === mit.id), 'Neu anfangen löscht den alten Stand');
  for (let k = 0; k < 6; k++) keepCopy({ ...Z.newSave(), saved: now - k });
  ok(copies().length === 3, 'zu viele Kopien');
}
{ // Zahlen
  ok(Z.short(999) === '999' && Z.short(1000) === '1,00 Tsd.' && Z.short(1234567) === '1,23 Mio.' && Z.short(0) === '0' && Z.short(999999) === '999 Tsd.', 'Zahlen falsch geschrieben');
  for (let p = 0; p < 5; p++) for (let i = 0; i < Z.SLOTS; i++) for (let g = 0; g < 40; g += 2) {
    const t = Z.thing(p, i, g);
    if (!t.kind || Math.abs(t.x) > Z.HALF.x || Math.abs(t.z) > Z.HALF.z) { ok(false, 'Ding liegt außerhalb'); break; }
  }
}
if (!process.exitCode) console.log(n, 'Prüfungen, alles in Ordnung');
process.exit();
