// Pfand-Chaos: Formeln, Regeln des Gastgebers, Schummeln, Ereignisse, Speichern, Abgleich. Mit simulierter Uhr, dauert Sekunden.
let now = 1e12, n = 0, zufall = 0.5;
const store = new Map();
Date.now = () => now;
Math.random = () => zufall;
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }, configurable: true });
const Z = await import('../js/pfand/zahlen.js');
const { createBus, PLAN } = await import('../js/pfand/basis.js');
const { create } = await import('../js/pfand/regeln.js');
const { createAbgleich } = await import('../js/pfand/abgleich.js');
const { default: def } = await import('../js/games/pfand.js');
const ok = (c, msg) => { n++; if (!c) { console.error('FEHLER:', msg); process.exitCode = 1; } };
const near = (a, b, eps = 0.011) => Math.abs(a - b) <= eps + Math.abs(b) * 1e-9;
const KEY = 'kellerkinder-pfand-1';

function raum(ids = ['p1'], slot = 1) {
  const r = { ids, evs: [], pts: {}, takte: [], updates: 0 };
  r.run = create({
    hostId: 'p1', online: () => r.ids, isOnline: id => r.ids.includes(id), isBot: id => id.startsWith('b'), name: id => id, fig: () => ({ c: 1 }),
    score: (id, k) => { r.pts[id] = (r.pts[id] ?? 0) + k; }, every: (ms, fn) => r.takte.push([ms, fn]), update() { r.updates++; }, emit: e => { r.evs.push(structuredClone(e)); r.hoert?.(structuredClone(e)); },
  }, { slot });
  r.view = (id = 'p1') => r.run.view(id);
  r.act = (id, m) => r.run.act(id, m);
  r.takt = () => r.takte.forEach(([, f]) => f());
  r.wait = ms => { for (let t = 0; t < ms; t += 200) { now += 200; r.takt(); } };
  r.von = k => r.evs.filter(e => e.k === k);
  return r;
}
const stand = (o, slot = 1) => store.set('kellerkinder-pfand-' + slot, JSON.stringify({ ...Z.neu(), saved: now, ...o }));

{ // Formeln
  const s = { ...Z.neu(), dosen: 1e9 };
  for (const u of Z.UPGRADES) for (let i = 0, alt = 0; i < u.max; i++) { const p = Z.preis({ up: { [u.key]: i } }, u.key); if (!(p > alt && Number.isFinite(p))) { ok(false, 'Preis steigt nicht: ' + u.key + i); break; } alt = p; }
  ok(Z.griff(s) === 1 && Z.wert(s) === 0.25 && Z.autoRate(s) === 0 && Z.comboMal(s, 1) === 1 && Z.comboMal(s, 99) === 3 && near(Z.comboMal(s, 11), 2), 'Startwerte falsch');
  ok(Z.berg(0) === 1 && near(Z.berg(Z.BERG), 0, 1e-9) && Z.berg(1000) < 1, 'Berg schrumpft falsch');
  ok(Z.sauber(null) === null && Z.sauber({ id: 5 }) === null, 'Unsinn als Spielstand angenommen');
  const wild = Z.sauber({ id: 'x', geld: Infinity, weg: 1e99, dosen: -4, runde: 1e9, up: { greif: 1e9, band: 'a', evil: 3 } });
  ok(wild.geld === 0 && wild.weg === Z.BERG && wild.dosen === 0 && wild.runde === 60 && wild.up.greif === 20 && !wild.up.band && !wild.up.evil, 'Spielstand nicht begrenzt');
}
{ // Greifen, Tempo, Combo
  store.clear();
  let r = raum();
  r.act('p1', { a: 'griff', n: 1 });
  ok(near(r.view().s.weg, 1) && near(r.view().s.geld, 0.25), 'erster Griff falsch');
  r.takt();
  const t = r.von('pfand').at(-1);
  ok(near(t.g, 0.25) && near(t.w, 1) && t.gr.length === 1 && t.gr[0][0] === 'p1' && t.gr[0][1] === 1, 'Takt meldet den Griff nicht');
  const vor = r.von('pfand').length;
  r.wait(2000);
  ok(r.von('pfand').length === vor, 'Takt redet, obwohl nichts passiert');
  // Dauerfeuer: nur so viel, wie Hände schaffen
  for (let k = 0; k < 1000; k++) { now += 10; r.act('p1', { a: 'griff', n: 20 }); }
  const g = r.view().team[0].griffe, max = 10000 / 260 * 1.05 + 9;
  ok(g <= max && g > 30, 'Tempo nicht begrenzt: ' + g);
  // Ehrliches Tempo mit schwankender Leitung geht nicht verloren
  now += 5000;
  const a = r.view().team[0].griffe;
  for (let k = 0; k < 20; k++) { now += k % 2 ? 260 : 1300; r.act('p1', { a: 'griff', n: k % 2 ? 1 : 5 }); }
  ok(r.view().team[0].griffe - a === 60, 'ehrliche Griffe verworfen: ' + (r.view().team[0].griffe - a));
  // Combo
  store.clear(); r = raum();
  for (let k = 0; k < 11; k++) { r.act('p1', { a: 'griff', n: 1 }); now += 260; }
  ok(near(r.view().s.weg, 11 + 5.5), 'Combo falsch: ' + r.view().s.weg);
  now += 2000; let w = r.view().s.weg;
  r.act('p1', { a: 'griff', n: 1 });
  ok(near(r.view().s.weg - w, 1), 'Combo endet nicht');
  // c senkt die Combo, hebt sie aber nie
  store.clear(); r = raum();
  for (let k = 0; k < 30; k++) { r.act('p1', { a: 'griff', n: 1, c: Math.min(k + 1, 6) }); now += 580; }
  ok(near(r.view().s.weg, 1 + 1.1 + 1.2 + 1.3 + 1.4 + 1.5 * 25), 'Halten treibt die Combo hoch: ' + r.view().s.weg);
  w = r.view().s.weg;
  r.act('p1', { a: 'griff', n: 1, c: 1e6 });
  ok(near(r.view().s.weg - w, 1.6), 'c hebt die Combo');
  for (const [c, soll] of [[undefined, 1.7], ['1', 1.8], [NaN, 1.9], [-3, 2], [1.5, 2.1], [0, 1], [5, 1]]) {
    now += 300; w = r.view().s.weg;
    r.act('p1', { a: 'griff', n: 1, c });
    ok(near(r.view().s.weg - w, soll), `c = ${c} falsch: ${r.view().s.weg - w}`);
  }
  // Müllsack: jeder fünfte zählt mehr
  stand({ dosen: 1e6, up: { sack: 2 } }); r = raum();
  for (let k = 0; k < 5; k++) { r.act('p1', { a: 'griff', n: 1, c: 1 }); now += 300; }
  ok(near(r.view().s.weg, 4 + 1 + Z.sackMal({ up: { sack: 2 } })), 'Bonus-Ladung falsch');
  // Zu viert je halb so viel
  store.clear(); r = raum(['p1', 'p2', 'p3', 'b1']);
  r.act('p2', { a: 'griff', n: 1 });
  ok(near(r.view().s.weg, 0.5) && r.view().leute === 4 && !r.view().solo && raum(['p1', 'b1']).view().solo, 'Mannschaft falsch gerechnet');
}
{ // Unsinn und fremde Rechte
  stand({ geld: 1e6, dosen: 1e6, weg: 1e6 });
  const r = raum(['p1', 'p2']), vor = JSON.stringify(r.view().s);
  const boese = [null, 5, {}, { a: 5 }, { a: { toString: 1 } }, { a: ['griff'], n: 1 }, { a: 'constructor' }, { a: '__proto__' }, { a: 'toString' },
    ...[undefined, 0, -5, 1.5, NaN, Infinity, '3', [1], {}].map(k => ({ a: 'griff', n: k })),
    ...[undefined, 5, {}, ['greif'], '__proto__', 'constructor', 'nix', ''].map(k => ({ a: 'kauf', k })), { a: 'gold' }, { a: 'gold', id: 1 }, { a: 'gold', id: null }, { a: 'lieferung' }];
  for (const m of boese) for (const id of ['p1', 'p2', 'fremd']) r.act(id, m);
  r.act('fremd', { a: 'griff', n: 1 }); r.act('fremd', { a: 'kauf', k: 'greif' }); r.act('fremd', { a: 'neu' }); r.act('p2', { a: 'neu' });
  ok(JSON.stringify(r.view().s) === vor && !r.evs.length, 'Unsinn verändert den Stand');
  ok(r.view('fremd').watch && !r.view('fremd').host && !r.view('p2').host && r.view().host, 'Rechte falsch');
  r.view().s.up.greif = 9;
  ok(!r.view().s.up.greif, 'Ansicht gibt den echten Stand heraus');
}
{ // Kaufen
  stand({ geld: 8, dosen: 32, weg: 32 });
  let r = raum(['p1', 'p2']);
  r.act('p2', { a: 'kauf', k: 'greif' });
  const e = r.von('pfand-kauf')[0];
  ok(r.view().s.up.greif === 1 && r.view().s.geld === 0 && e.key === 'greif' && e.by === 'p2' && e.stufe === 1, 'Kauf falsch');
  r.act('p1', { a: 'kauf', k: 'greif' });
  ok(r.view().s.up.greif === 1, 'ohne Geld gekauft');
  stand({ geld: 1e12, dosen: 40 }); r = raum();
  r.act('p1', { a: 'kauf', k: 'lkw' });
  ok(!r.view().s.up.lkw, 'Verdecktes gekauft');
  stand({ geld: 1e17, dosen: 1e12, up: { politur: 4 } }); r = raum();
  r.act('p1', { a: 'kauf', k: 'politur' });
  ok(r.view().s.up.politur === 4 && r.view().s.geld === 1e17, 'über die Höchststufe gekauft');
}
{ // Maschinen, Fuhren, lange Pausen
  stand({ dosen: 1e6, up: { kumpel: 5, band: 2, blaeser: 3, bagger: 2, lkw: 1 } });
  let r = raum();
  const s = r.view().s, dauer = Z.rate(s, 'kumpel') + Z.rate(s, 'band');
  r.wait(120000);
  for (const [k, alle] of [['blaeser', 6000], ['bagger', 10000], ['lkw', 30000]]) {
    const l = r.von('pfand-fuhre').filter(e => e.key === k);
    ok(Math.abs(l.length - 120000 / alle) <= 1 && l.every(e => near(e.dosen, Z.fuhre(s, k)) && near(e.geld, e.dosen * 0.25, 0.02)), 'Fuhren falsch: ' + k + ' ' + l.length);
  }
  const fuhren = r.von('pfand-fuhre').reduce((a, e) => a + e.dosen, 0);
  ok(near(r.view().s.weg, dauer * 120 + fuhren, 1), 'Dauerlauf falsch');
  const w = r.view().s.weg, f = r.von('pfand-fuhre').length;
  now += 8 * 3600e3; r.takt();
  ok(r.view().s.weg - w <= dauer * 5 + Z.fuhre(s, 'blaeser') + Z.fuhre(s, 'bagger') + Z.fuhre(s, 'lkw') + 1 && r.von('pfand-fuhre').length - f <= 3, 'lange Pause nicht begrenzt');
  const v = r.view().s.weg;
  now -= 3600e3; r.takt(); r.wait(400);
  ok(r.view().s.weg >= v && r.view().s.weg - v < dauer + 1e6, 'Uhr rückwärts bringt alles durcheinander');
  // Speichern alle 5 s und am Ende, nichts verdienen, während zu ist
  stand({ dosen: 1e6, up: { kumpel: 5 } }); r = raum();
  r.wait(5000);
  ok(JSON.parse(store.get(KEY)).weg > 0, 'nicht alle 5 s gespeichert');
  r.wait(1000); r.run.end();
  const zu = JSON.parse(store.get(KEY));
  ok(near(zu.weg, r.view().s.weg) && zu.zeit > 5, 'am Ende nicht gespeichert');
  now += 86400e3;
  ok(near(raum().view().s.geld, zu.geld), 'Einnahmen, während das Spiel aus war');
  store.set('kellerkinder-pfand-2', '{kaputt');
  ok(raum(['p1'], 2).view().s.weg === 0 && near(raum().view().s.weg, zu.weg), 'Spielstände vermischt oder kaputter Stand bricht ab');
}
{ // Gold, Fieber, Happy Hour
  stand({ dosen: 1e6, geld: 1e6 });
  let r = raum(['p1', 'p2']);
  r.wait(37600);
  const g = r.von('pfand-gold');
  ok(g.length === 1 && g[0].ms === Z.GOLD_MS && PLAN.gold[g[0].platz] && r.view().gold.id === g[0].id, 'Gold-Dose kommt nicht');
  r.act('p2', { a: 'gold', id: g[0].id + 1 });
  ok(!r.view().fieber, 'falsche Gold-Dose zählt');
  r.act('p2', { a: 'gold', id: g[0].id }); r.act('p1', { a: 'gold', id: g[0].id });
  ok(r.von('pfand-fieber').length === 1 && r.von('pfand-fieber')[0].by === 'p2' && r.view('p1').fieber === Z.FIEBER_MS && !r.view().gold && r.pts.p2 === 5, 'Fieber falsch');
  let vor = r.view().s.geld;
  r.act('p1', { a: 'griff', n: 1 });
  ok(near(r.view().s.geld - vor, Z.team(2) * 0.25 * Z.FIEBER), 'Fieber zahlt nicht fünffach');
  r.wait(15000); vor = r.view().s.geld;
  r.act('p1', { a: 'griff', n: 1 });
  ok(!r.view().fieber && near(r.view().s.geld - vor, Z.team(2) * 0.25), 'Fieber hört nicht auf');
  r.wait(35000);
  ok(r.von('pfand-gold').length === 2 && r.von('pfand-gold-weg').length === 1 && !r.view().gold && r.von('pfand-gold')[1].platz !== g[0].platz, 'verpasste Dose bleibt liegen');
  r.act('p1', { a: 'gold', id: r.von('pfand-gold')[1].id });
  ok(!r.view().fieber, 'verpasste Dose zählt noch');
  ok(!r.von('pfand-happy').length, 'Happy Hour ohne Kauf');
  r.act('p1', { a: 'kauf', k: 'happy' }); r.wait(8200);
  ok(r.von('pfand-happy').length === 1 && r.view().happy > 0, 'Happy Hour kommt nicht');
  vor = r.view().s.geld; r.act('p1', { a: 'griff', n: 1 });
  ok(near(r.view().s.geld - vor, Z.team(2) * 0.25 * Z.HAPPY), 'Happy Hour zahlt nicht doppelt');
  r.wait(12200);
  ok(!r.view().happy, 'Happy Hour hört nicht auf');
}
{ // Ende, neue Lieferung, Punkte
  stand({ dosen: 5e9, weg: Z.BERG - 3, geld: 7, runde: 1, up: { greif: 5, kumpel: 3 } });
  const r = raum(['p1', 'p2']);
  r.act('p1', { a: 'lieferung' });
  ok(r.view().s.runde === 1, 'Lieferung zu früh');
  r.act('p2', { a: 'griff', n: 1 }); r.act('p2', { a: 'griff', n: 1 });
  ok(r.view().phase === 'fertig' && r.view().s.weg === Z.BERG && near(r.view().s.geld, 7.75) && near(r.view().team[1].dosen, 3) && r.von('pfand-fertig').length === 1, 'mehr geholt, als im Berg lag');
  r.wait(120000);
  ok(!r.von('pfand-gold').length && near(r.view().s.geld, 7.75), 'nach dem Ende läuft es weiter');
  ok(raum().view().phase === 'fertig', 'fertiger Spielstand lädt falsch');
  r.act('p2', { a: 'lieferung' });
  ok(r.view().phase === 'fertig', 'Gast bestellt die Lieferung');
  r.act('p1', { a: 'lieferung' });
  const v = r.view();
  ok(v.phase === 'sammeln' && v.s.runde === 2 && v.s.geld === 0 && v.s.weg === 0 && !Object.keys(v.s.up).length && Z.bonus(v.s) === 4 && JSON.parse(store.get(KEY)).runde === 2, 'neue Lieferung falsch');
  ok(v.team.every(p => p.dosen === 0 && p.griffe === 0), 'Beiträge bleiben nach der Lieferung');
  r.act('p1', { a: 'griff', n: 1 });
  ok(r.view().team[0].griffe === 1, 'Beitrag zählt nicht neu');
  r.act('p1', { a: 'neu' });
  ok(r.view().s.runde === 0 && r.view().s.dosen === 0 && r.von('pfand-neu').length === 1 && r.view().team.every(p => p.dosen === 0 && p.griffe === 0), 'neu setzt nicht zurück');
  store.clear();
  const q = raum();
  const klick = k => { for (let i = 0; i < k; i++) { now += 1300; q.act('p1', { a: 'griff', n: 5 }); } };
  klick(100);
  ok(q.pts.p1 === 50, 'Punkte falsch: ' + q.pts.p1);
  klick(3500); q.act('p1', { a: 'neu' }); klick(200);
  ok(q.pts.p1 === 1500, 'Punkte nicht gedeckelt: ' + q.pts.p1);
}
{ // Abgleich: Stand, Ereignisse, Glättung
  stand({ dosen: 1e6, geld: 5000, up: { kumpel: 9 } });
  const r = raum(['p1', 'p2']), bus = createBus(), log = [], raus = [], start = r.view();
  for (const k of ['griff', 'fuhre', 'kauf', 'gold', 'gold-weg', 'fieber', 'fieber-ende', 'happy', 'happy-ende', 'fertig', 'lieferung', 'neu']) bus.on(k, d => log.push([k, d]));
  const app = { bus, game: { me: 'p1', phase: 'sammeln', s: start.s, team: start.team, watch: false, host: true } }, g = app.game;
  const a = createAbgleich(app, start, m => { raus.push(m); r.act('p1', m); });
  r.hoert = a.event; // Ereignisse dürfen schon vor der ersten Ansicht kommen
  const lauf = (ms, zeigen = true) => { for (let t = 0; t < ms; t += 20) { now += 20; if (now % 200 === 0) { r.takt(); if (zeigen) a.take(r.view()); } const alt = [g.geld, g.weg]; a.update(0.02); if (g.geld < alt[0] - 1e-9 || g.weg < alt[1] - 1e-9) lauf.zittert = true; } };
  const zahl = k => log.filter(e => e[0] === k).length, letzte = k => log.filter(e => e[0] === k).at(-1)?.[1];
  now = Math.ceil(now / 200) * 200;
  lauf(400, false); a.take(start); a.take(r.view());
  ok(!log.length, 'erste Ansicht löst Ereignisse aus');
  ok(g.s !== start.s && g.s.up !== start.s.up, 'schreibt in die fremde Ansicht');
  lauf(3000);
  ok(!lauf.zittert && near(g.weg, g.s.weg, 8), 'Anzeige zittert oder hängt');
  ok(near(g.proSek.dosen, Z.autoRate(g.s), 1) && near(g.proSek.geld, Z.autoRate(g.s) * 0.25, 0.3), 'je Sekunde falsch: ' + g.proSek.dosen);
  bus.emit('ui:kauf', { key: 'kumpel' });
  ok(raus.at(-1).a === 'kauf' && raus.at(-1).k === 'kumpel' && g.s.up.kumpel === 10 && letzte('kauf').me && letzte('kauf').meile && !letzte('kauf').neu && near(g.geld, g.s.geld, 8) && g.geld <= g.s.geld, 'Kauf kommt nicht sofort an');
  a.take(r.view());
  ok(zahl('kauf') === 1, 'Kauf doppelt gemeldet');
  // Fremde Griffe gebündelt, eigene nie
  const vor = log.length;
  for (let k = 0; k < 20; k++) { r.act('p1', { a: 'griff', n: 1 }); r.act('p2', { a: 'griff', n: 1 }); lauf(200, false); }
  const gr = log.slice(vor).filter(e => e[0] === 'griff');
  ok(gr.length > 5 && gr.length <= 20 && gr.every(([, d]) => d.id === 'p2' && !d.me && d.von.length === 3 && d.dosen > 0 && d.mal >= 1), 'fremde Griffe falsch: ' + gr.length);
  ok(near(gr.reduce((x, [, d]) => x + d.dosen, 0), r.view().team[1].dosen, 3) && near(g.team[0].dosen, r.view().team[0].dosen, 0.2), 'Beiträge gehen verloren');
  // Gold und Fieber je genau einmal, gleich ob Ansicht oder Ereignis zuerst kommt
  while (!r.view().gold) lauf(200);
  a.take(r.view());
  ok(zahl('gold') === 1 && g.gold.left > 0, 'Gold doppelt oder gar nicht gemeldet');
  bus.emit('ui:gold', { id: g.gold.id });
  a.take(r.view());
  ok(zahl('fieber') === 1 && letzte('fieber').me && !g.gold && !zahl('gold-weg') && g.fieber > 14000, 'Fieber falsch gemeldet');
  lauf(15600);
  ok(zahl('fieber') === 1 && zahl('fieber-ende') === 1 && g.fieber === 0, 'Fieber endet falsch: ' + zahl('fieber-ende'));
  while (zahl('gold') < 2) lauf(200);
  lauf(10000);
  ok(zahl('gold') === 2 && zahl('gold-weg') === 1 && !g.gold, 'verpasste Dose falsch gemeldet');
  // Ende und neue Lieferung, nur über Ansichten
  r.hoert = null;
  a.take({ ...r.view(), phase: 'fertig', s: { ...r.view().s, weg: Z.BERG } });
  a.take({ ...r.view(), s: { ...Z.neu(1) } });
  ok(zahl('fertig') === 1 && zahl('lieferung') === 1 && g.weg === 0 && g.geld === 0 && g.phase === 'sammeln', 'Lieferung aus der Ansicht falsch');
  a.event({ k: 'pfand-lieferung', runde: 1, by: 'p1' });
  ok(zahl('lieferung') === 1, 'Lieferung doppelt gemeldet');
  for (const e of [null, {}, { k: 5 }, { k: 'constructor' }, { k: 'pfand-kauf', key: 'nix' }]) a.event(e);
  a.take({ ...r.view(), watch: true });
  const m = raus.length;
  bus.emit('ui:kauf', { key: 'kumpel' }); a.send({ a: 'griff', n: 1 });
  ok(raus.length === m, 'Zuschauer schickt Nachrichten');
  a.dispose(); g.watch = false;
  bus.emit('ui:kauf', { key: 'kumpel' });
  ok(raus.length === m, 'hört nach dem Abbau noch zu');
}
{ // Testspieler: menschliches Tempo, kein Einkauf, Gold selten
  let samen = 7;
  Math.random = () => (samen = samen * 16807 % 2147483647) / 2147483647;
  const v = { watch: false, phase: 'sammeln', s: Z.neu(), gold: null }, mem = {};
  let klicks = 0, gold = 0, pausen = 0, still = 0;
  for (let age = 0; age < 600000; age += 300) {
    v.gold = age % 40000 < 9000 ? { id: Math.floor(age / 40000) + 1 } : null;
    const l = def.bot(v, mem, age);
    ok(l.every(m => (m.a === 'griff' && m.n >= 1 && m.n <= 2) || (m.a === 'gold' && age % 40000 >= 3900)), 'Testspieler tut Unerwartetes');
    const k = l.find(m => m.a === 'griff')?.n ?? 0;
    klicks += k; gold += l.some(m => m.a === 'gold');
    still = k ? 0 : still + 300; if (still === 1500) pausen++;
  }
  ok(klicks > 600 && klicks < 2000 && pausen > 10 && gold < 8, `Testspieler unmenschlich: ${klicks} Klicks, ${pausen} Pausen, ${gold} Gold`);
  ok(!def.bot({ ...v, watch: true }, {}, 9000).length && !def.bot({ ...v, phase: 'fertig' }, {}, 9000).length, 'Testspieler handelt ohne Recht');
}
if (!process.exitCode) console.log(n, 'Prüfungen, alles in Ordnung');
process.exit();
