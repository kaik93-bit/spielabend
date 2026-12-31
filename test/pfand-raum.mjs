// Pfand-Chaos im Raum: echter Gastgeber, Testspieler und Gäste über nachgebaute Verbindungen. Simulierte Uhr, läuft in Sekunden.
let now = Date.parse('2026-12-30T20:00:00'), seq = 0;
const jobs = new Map();
Date.now = () => now;
globalThis.setTimeout = (fn, ms = 0) => { jobs.set(++seq, { at: now + ms, fn }); return seq; };
globalThis.setInterval = (fn, ms) => { jobs.set(++seq, { at: now + ms, fn, ms }); return seq; };
globalThis.clearTimeout = globalThis.clearInterval = id => jobs.delete(id);
globalThis.Worker = undefined; // der Takt soll über die simulierte Uhr laufen
const speicher = {};
for (const k of ['localStorage', 'sessionStorage']) {
  const m = speicher[k] = new Map();
  Object.defineProperty(globalThis, k, { value: { getItem: x => m.get(x) ?? null, setItem: (x, v) => m.set(x, String(v)), removeItem: x => m.delete(x) }, configurable: true });
}
globalThis.window = { Peer: class { on(e, f) { if (e === 'open') queueMicrotask(f); } destroy() {} } };
globalThis.fetch = async () => { throw new Error('kein Netz im Test'); };
const flush = async () => { for (let i = 0; i < 4; i++) await null; };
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
const { FIREBASE } = await import('../js/online-config.js');
Object.assign(FIREBASE, { apiKey: '', projectId: '' }); // der Test spricht nie mit einer echten Datenbank
const { Host } = await import('../js/host.js');
const { GAMES } = await import('../js/games/index.js');
const Z = await import('../js/pfand/zahlen.js');
const { default: def } = await import('../js/games/pfand.js');
if (!GAMES.some(g => g.id === 'pfand')) GAMES.push(def); // vor dem ersten Gastgeber, der liest GAMES beim Start
const warn = console.warn;
console.warn = (...a) => { if (a[0] === 'Testspieler') check(false, 'Testspieler stürzt ab: ' + a[2]?.stack); warn(...a); };

const gross = { state: 0, ev: 0, bytes: 0 };
function gast(h, name) {
  const c = {
    open: true, evs: [], state: null, bye: null, close() {},
    send(s) {
      const m = JSON.parse(s);
      if (m.t === 'state') { this.state = m.state; if (m.state.game) gross.state = Math.max(gross.state, s.length); }
      if (m.t === 'bye') this.bye = m.why;
      if (m.t === 'ev' && m.ev.k.startsWith('pfand')) { this.evs.push(m.ev); gross.ev = Math.max(gross.ev, s.length); }
      if (m.t === 'state' || m.ev?.k?.startsWith('pfand')) gross.bytes += s.length;
    },
    act(m) { h.receive(this, { t: 'act', m: JSON.parse(JSON.stringify(m)) }); },
    hallo() { h.receive(this, { t: 'hello', token: 'token-' + name, name, fig: { c: 2, h: 3 }, stats: { me: [...name].map(x => x.charCodeAt(0).toString(16)).join('').padEnd(16, '0').slice(0, 16), list: {} } }); return this; },
    view() { return this.state?.game?.view; },
    id() { return this.state.you; },
  };
  return c.hallo();
}
let state;
const evs = [];
const h = new Host({ code: 'ABCDE', name: 'Ich', fig: { c: 1 }, onState: s => { state = s; }, onEvent: e => { if (e.k.startsWith('pfand')) evs.push(e); }, onOpen() {}, onFail() { check(false, 'Raum'); } });
const ich = m => h.act('p1', m), v = () => state.game?.view;
await flush();
const ruhig = jobs.size; // nur der Zeitgeber der Testspieler

// ---- Allein mit Testspielern ----
ich({ room: 'pick', id: 'pfand' });
ich({ room: 'bots' });
ich({ room: 'start' });
await flush();
check(state.game?.id === 'pfand' && v().solo && v().leute === 4 && v().team.filter(p => p.bot).length === 3, 'Solo-Start falsch');
await wait(30000);
check(v().team.filter(p => p.bot).every(p => p.griffe > 15 && p.griffe < 110 && p.dosen > 0), 'Testspieler packen nicht mit an: ' + v().team.map(p => p.griffe));
check(v().s.weg > 0 && !Object.keys(v().s.up).length, 'Testspieler kaufen ein oder nichts passiert');
const marks = def.marks(v());
check(v().team.filter(p => p.bot).every(p => marks[p.id]?.length === 2 && marks[p.id][0]), 'Abzeichen fehlt');
ich({ room: 'stop' });
await wait(500);
check(!state.game && jobs.size === ruhig, 'Beenden lässt Zeitgeber laufen: ' + jobs.size + ' statt ' + ruhig);
const gespeichert = JSON.parse(speicher.localStorage.get('kellerkinder-pfand-1'));
check(gespeichert.weg > 0, 'Beenden speichert nicht');
ich({ room: 'bots' });

// ---- Mit Gästen und einem Zuschauer, voller Raum ----
const [anna, ben, zoe] = ['Anna', 'Ben', 'Zoe'].map(n => gast(h, n));
await flush();
zoe.act({ me: 'watch', on: true });
ich({ room: 'start' });
await flush();
check(v().s.weg >= gespeichert.weg - 0.02 && v().leute === 3 && !v().solo, 'Spielstand geht nicht weiter');
check(zoe.view().watch && !zoe.view().host && !anna.view().watch && !zoe.view().team.some(p => p.id === zoe.id()), 'Zuschauer falsch');
const weg = v().s.weg;
zoe.act({ a: 'griff', n: 5 }); zoe.act({ a: 'kauf', k: 'greif' }); zoe.act({ a: 'neu' });
anna.act({ a: 'neu' }); anna.act({ a: 'lieferung' }); anna.act({ a: { toString: 1 } }); anna.act({ a: 'griff', n: 'x' });
await wait(400);
check(v().s.weg === weg, 'Zuschauer oder Gast greift ein');
// Späteinsteiger spielen sofort mit
const spaet = ['Cem', 'Dana', 'Emil', 'Fine', 'Gero', 'Hana', 'Ivo', 'Jule'].map(n => gast(h, n));
await flush();
check(state.players.length === 12 && !spaet[0].view().watch && v().leute === 11 && spaet[7].view().s.weg === v().s.weg, 'Späteinsteiger falsch');
zoe.act({ me: 'watch', on: false });
await flush();
check(!zoe.view().watch && v().leute === 12, 'Einstieg vom Zuschauer geht nicht');

// Zwei Minuten Vollbetrieb: alle klicken, wer kann, der kauft
const alle = [anna, ben, zoe, ...spaet];
gross.bytes = 0;
for (let t = 0; t < 120000; t += 300) {
  ich({ a: 'griff', n: 1, c: 5 });
  alle.forEach((c, i) => { if ((t / 300 + i) % 9) c.act({ a: 'griff', n: 1, c: 9 }); });
  if (t % 3000 === 0) for (const u of Z.UPGRADES) if (Z.offen(v().s, u.key) && v().s.geld >= Z.preis(v().s, u.key)) { alle[t / 3000 % 11].act({ a: 'kauf', k: u.key }); break; }
  const g = alle[3].view().gold;
  if (g && g.left < 6000) alle[3].act({ a: 'gold', id: g.id });
  await wait(300);
}
const gleich = [state, ...alle.map(c => c.state)].map(s => JSON.stringify([s.game.view.s, s.game.view.team, s.game.view.phase]));
check(new Set(gleich).size === 1, 'nicht alle sehen denselben Stand');
check(Object.keys(v().s.up).length >= 2 && v().s.geld >= 0, 'nichts gekauft');
check(evs.some(e => e.k === 'pfand-kauf') && anna.evs.some(e => e.k === 'pfand-kauf') && anna.evs.some(e => e.k === 'pfand-fieber' && e.by === alle[3].id()), 'Ereignisse kommen nicht bei allen an');
check(state.players.every(p => p.score > 0 && p.score < 100), 'Punkte falsch: ' + state.players.map(p => p.score));
const kb = gross.bytes / 11 / 120 / 1024;
check(gross.ev < 900 && gross.state < 6500 && kb < 8, `Nachrichten zu groß: Ereignis ${gross.ev}, Ansicht ${gross.state}, ${kb.toFixed(1)} KB/s`);

// ---- Neu laden, gehen, rauswerfen ----
const beitrag = v().team.find(p => p.id === ben.id()).dosen;
h.offline(ben);
await wait(2000);
const ben2 = gast(h, 'Ben');
await flush();
check(beitrag > 0 && ben2.view().team.find(p => p.id === ben2.id()).dosen >= beitrag && v().leute === 12, 'Beitrag nach dem Neuladen weg');
h.offline(spaet[7]);
await wait(9000);
check(v().leute === 11, 'Gegangener zählt weiter');
ich({ room: 'kick', id: spaet[6].id() });
await flush();
check(v().leute === 10 && spaet[6].bye && !v().team.some(p => p.id === spaet[6].id()), 'Rauswerfen falsch');

// ---- Mittendrin beenden und mit dem letzten Rest des Bergs neu starten ----
ich({ room: 'stop' });
await wait(9000);
check(!state.game && !anna.state.game && !state.podium && jobs.size === ruhig, 'Beenden lässt Zeitgeber laufen: ' + jobs.size);
const stumm = anna.evs.length;
anna.act({ a: 'griff', n: 1 });
await wait(3000);
check(anna.evs.length === stumm, 'nach dem Ende kommen noch Ereignisse');
speicher.localStorage.set('kellerkinder-pfand-2', JSON.stringify({ ...Z.neu(), weg: Z.BERG - 1, dosen: Z.BERG - 1 }));
ich({ room: 'set', key: 'slot', value: 2 });
ich({ room: 'start' });
await flush();
for (let i = 0; i < 8; i++) { anna.act({ a: 'griff', n: 1 }); await wait(300); }
check(anna.view().phase === 'fertig' && anna.view().s.weg === Z.BERG && anna.evs.some(e => e.k === 'pfand-fertig'), 'Berg wird nicht fertig');
anna.act({ a: 'lieferung' });
await flush();
check(v().phase === 'fertig', 'Gast bestellt die Lieferung');
ich({ a: 'lieferung' });
await flush();
check(anna.view().phase === 'sammeln' && anna.view().s.runde === 1 && anna.view().team.every(p => p.dosen === 0 && p.griffe === 0), 'neue Lieferung kommt nicht an');
h.close();
await wait(1000);
check(jobs.size === 0, 'nach dem Schließen laufen Zeitgeber: ' + jobs.size);
console.log(checks, `Prüfungen, alles in Ordnung. Größtes Ereignis ${gross.ev} Zeichen, größte Ansicht ${gross.state}, je Gast ${kb.toFixed(1)} KB/s bei 12 Leuten`);
process.exit();
