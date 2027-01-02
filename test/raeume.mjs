// Offene Räume: Melden, Privat, Absturz, falsche Uhr, fremde Daten. Simulierte Uhr und nachgebauter Server.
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
// Nachgebauter Server: Anmeldung und rooms, mit den wichtigsten Regeln
const raeume = new Map(), rufe = []; let kaputt = 0, uid = 'U'.repeat(28), versatz = 0, anmeldungen = 0;
const antwort = (status, body) => ({ ok: status < 400, status, json: async () => body });
globalThis.fetch = async (url, { method, body } = {}) => {
  rufe.push({ url, method, body, at: now });
  if (url.includes('identitytoolkit')) { anmeldungen++; return antwort(200, { localId: uid, idToken: 'T', refreshToken: 'R', expiresIn: '3600' }); }
  if (url.includes('securetoken')) return antwort(200, { user_id: uid, id_token: 'T', refresh_token: 'R', expires_in: '3600' });
  if (!url.includes('/rooms') && !/"rooms"|\/rooms\//.test(body ?? '')) return antwort(500, {});
  if (kaputt) return antwort(kaputt, { error: { message: 'X' } });
  const zeit = now + versatz;
  if (url.endsWith(':commit')) {
    const f = JSON.parse(body).writes[0].update.fields, alt = raeume.get(uid);
    if (alt && zeit <= alt.at + 2000) return antwort(403, { error: { message: 'X' } });
    if (Object.keys(f).sort().join() !== 'busy,code,game,host,n' || !/^[A-Z0-9]{5}$/.test(f.code.stringValue) || !f.host.stringValue || +f.n.integerValue > 12) return antwort(403, { error: { message: 'X' } });
    raeume.set(uid, { at: zeit, f });
    return antwort(200, {});
  }
  if (method === 'DELETE') { raeume.delete(uid); return antwort(200, {}); }
  const q = JSON.parse(body).structuredQuery, ab = Date.parse(q.where.fieldFilter.value.timestampValue), readTime = new Date(zeit).toISOString();
  const da = [...raeume].filter(([, r]) => r.at > ab).map(([, r]) => ({ readTime, document: { fields: { ...r.f, updated: { timestampValue: new Date(r.at).toISOString() } } } }));
  return antwort(200, da.length ? da : [{ readTime }]);
};
const flush = async () => { for (let i = 0; i < 60; i++) await null; };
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
const ok = (c, msg, detail = '') => { n++; if (!c) { bad++; console.error('FEHLER: ' + msg, detail); } };
console.warn = (...a) => ok(false, 'Warnung', a.join(' '));
const { FIREBASE } = await import('../js/online-config.js');
Object.assign(FIREBASE, { apiKey: 'test', projectId: 'test' }); // nachgebauter Server, nie die echte Datenbank
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const { Host } = await import('../js/host.js');
const { GAMES } = await import('../js/games/index.js');
const R = await import('../js/raeume.js'), O = await import('../js/online.js');
const { readFileSync } = await import('node:fs');

// Gastgeber wie in app.js: jeder neue Stand wird gemeldet
const auf = (code, saved) => { const r = {}; r.h = new Host({ code, saved, name: 'Kai', fig: { c: 1 }, onState: s => { r.s = s; R.raumMelden(s); }, onEvent() {}, onOpen() {}, onFail() {} }); return r; };
const meldungen = () => rufe.filter(c => c.url.endsWith(':commit') && /\/rooms\//.test(c.body)).length;
const liste = async () => R.saeubern(await O.getRooms(150000));

let r = auf('ABCDE'); await wait(6000);
ok(r.s.isOpen === true, 'Neuer Raum ist nicht offen');
let l = await liste();
ok(l.length === 1 && l[0].code === 'ABCDE' && l[0].host === 'Kai' && l[0].n === 1 && !l[0].game && !l[0].busy, 'Raum fehlt', JSON.stringify(l));
ok(anmeldungen === 1, 'Mehr als eine Anmeldung', anmeldungen);
// Viele Änderungen gehen gebündelt hinaus, das Lebenszeichen kommt jede Minute
let vor = meldungen();
r.h.act('p1', { room: 'door', id: 'klassiker' });
for (const id of ['malen', 'quiz', 'karten']) { r.h.act('p1', { room: 'pick', id }); await wait(200); }
r.h.act('p1', { room: 'bots' }); await wait(6000);
l = await liste();
ok(l[0].game.id === 'karten' && l[0].n === r.s.players.length && l[0].n > 1, 'Spiel oder Spielerzahl falsch', JSON.stringify(l));
ok(meldungen() - vor <= 2, 'Zu viele Meldungen', meldungen() - vor);
vor = meldungen(); await wait(600000);
ok(Math.abs(meldungen() - vor - 10) <= 1, 'Lebenszeichen nicht jede Minute', meldungen() - vor);
ok((await liste()).length === 1, 'Ruhiger Raum fällt heraus');
// Privat: sofort weg, Code nirgends; Gäste dürfen nicht umschalten
const gast = { open: true, close() {}, send(s) { const m = JSON.parse(s); if (m.t === 'state') this.state = m.state; } };
r.h.receive(gast, { t: 'hello', token: 'tok', name: 'Anna', fig: { c: 2 } }); await wait(0);
r.h.receive(gast, { t: 'act', m: { room: 'open', on: false } }); await wait(0);
ok(r.s.isOpen && gast.state.isOpen, 'Gast schaltet um');
for (const on of [0, 'nein', null, undefined]) r.h.act('p1', { room: 'open', on });
await wait(0); ok(r.s.isOpen, 'Unsinn schaltet um');
r.h.act('p1', { room: 'open', on: false }); await wait(0);
ok(!raeume.size && !r.s.isOpen && !gast.state.isOpen, 'Privater Raum steht noch da');
vor = meldungen(); await wait(300000); ok(meldungen() === vor, 'Privater Raum meldet sich');
ok(R.eintrag(r.s) === null && R.eintrag({ ...r.s, isOpen: true, you: 'p2' }) === null, 'Gast oder privater Raum wird gemeldet');
// Nach dem Neuladen und bei einer Übergabe bleibt es privat
ok(JSON.parse(sessionStorage.getItem('kellerkinder-host')).isOpen === false, 'Privat wird nicht gespeichert');
ok(r.h.pack(r.h.players.at(-1), false, 'x').isOpen === false, 'Privat geht bei der Übergabe verloren');
// Im Spiel: steht als laufend da
r.h.act('p1', { room: 'open', on: true }); r.h.act('p1', { room: 'start' }); await wait(12000);
l = await liste(); ok(l[0]?.busy === true && l[0].game.id === 'karten', 'Laufendes Spiel nicht zu sehen', JSON.stringify(l));
// Schließen räumt auf
r.h.close(); R.raumMelden(null); await wait(6000); ok(!raeume.size, 'Geschlossener Raum bleibt stehen');
vor = rufe.length; R.raumMelden(null); await wait(60000); ok(rufe.length === vor, 'Ohne Raum wird etwas geschickt');
// Absturz: fällt nach 150 Sekunden heraus
raeume.set('fremd', { at: now, f: { code: { stringValue: 'FREMD' }, host: { stringValue: 'Lea' }, n: { integerValue: '3' }, game: { stringValue: 'malen' }, busy: { booleanValue: false } } });
await wait(140000); ok((await liste()).length === 1, 'Zu früh weg'); await wait(20000); ok((await liste()).length === 0, 'Toter Raum bleibt');
// Die Uhr des Handys geht 10 Minuten falsch, in beide Richtungen
for (const v of [600000, -600000]) { versatz = v; raeume.get('fremd').at = now + v - 20000; ok((await liste()).length === 1, 'Falsche Uhr, Raum fehlt ' + v); raeume.get('fremd').at = now + v - 200000; ok(!(await liste()).length, 'Falsche Uhr, toter Raum ' + v); }
versatz = 0; raeume.clear();
// Regeln fehlen noch: höchstens drei Versuche, der Raum selbst läuft weiter
kaputt = 403; vor = meldungen(); r = auf('ZZZZZ'); await wait(600000);
ok(meldungen() - vor === 3 && r.s.code === 'ZZZZZ', 'Klopft ohne Regeln weiter an', meldungen() - vor);

// Fremde Daten
const roh = (x = {}) => ({ code: 'AAAAA', host: 'Lea', n: 2, game: 'malen', busy: false, updated: 1, ...x });
ok(R.saeubern([roh({ code: 'aaaaa' }), roh({ code: '<b>x' }), roh({ code: undefined }), roh({ code: 'ABCDEF' })]).length === 0, 'Falscher Code kommt durch');
const s1 = R.saeubern([roh({ host: 'x'.repeat(99), n: 999, game: '__proto__', busy: 'ja' })])[0];
ok(s1.host.length === 16 && s1.n === 12 && s1.game === null && s1.busy === false, 'Werte nicht geprüft', JSON.stringify(s1));
ok(R.saeubern([roh({ n: NaN, host: 5 })])[0].n === 1 && R.saeubern([roh({ host: '' })])[0].host === 'Gast', 'Leere Werte');
const d = R.saeubern([roh({ host: 'Alt', updated: 1 }), roh({ host: 'Neu', updated: 2 })]);
ok(d.length === 1 && d[0].host === 'Neu', 'Doppelter Code nach der Übergabe');
ok(R.saeubern([roh({ code: 'VOLLL', n: 12 }), roh({ code: 'BUSYY', busy: true }), roh({ code: 'OFFEN' })]).map(x => x.code).join() === 'OFFEN,BUSYY,VOLLL', 'Reihenfolge');
const such = R.saeubern([roh(), roh({ code: 'BBBBB', host: 'Tom', game: 'karten' })]);
ok(R.suchen(such, 'lea').length === 1 && R.suchen(such, 'bbb').length === 1 && R.suchen(such, 'karten').length === 1 && R.suchen(such, ' ').length === 2 && !R.suchen(such, 'xyz').length, 'Suche');

// Regeln passen zum Code
const regeln = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
ok(regeln.includes('match /rooms/{uid}') && regeln.includes('d.n <= 12') && regeln.includes('request.query.limit <= 20'), 'Regeln: Räume');
ok(GAMES.every(g => g.id.length <= 12), 'Regeln: Spielname zu lang');
console.log(bad ? `${n} Prüfungen, ${bad} Fehler` : `${n} Prüfungen, alles in Ordnung`);
process.exit(bad ? 1 : 0);
