// Schätz-Duell im Raum: echter Gastgeber, Testspieler und Gäste über nachgebaute Verbindungen. Simulierte Uhr, läuft in Sekunden.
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

// ---- Raum ----
let state;
const h = new Host({ code: 'ABCDE', name: 'Ich', fig: { c: 1 }, onState: s => { state = s; record('p1', s); }, onEvent() {}, onOpen() {}, onFail() { check(false, 'Raum'); } });
const order = new Map(); // je Empfänger: in welcher Reihenfolge die Karten aufgeklappt sind
function record(who, s) {
  const v = s.game?.view;
  if (!v) return;
  const key = `${who} ${round} ${v.n}`, list = order.get(key) ?? [];
  const fresh = v.people.filter(p => p.open && !list.includes(p.id)).map(p => p.id);
  if (fresh.length) order.set(key, [...list, ...fresh]);
}
let round = 0;
function guest(token, name) {
  const conn = { open: true, inbox: [], who: token, send(s) { const m = JSON.parse(s); this.inbox.push(m); if (m.t === 'state') { this.state = m.state; record(token, m.state); } }, close() {} };
  h.receive(conn, { t: 'hello', token, name, fig: { c: 2 }, stats: { me: token.charCodeAt(0).toString(16).padStart(16, '0'), list: {} } });
  conn.act = m => h.receive(conn, { t: 'act', m });
  conn.id = () => conn.state.you;
  conn.view = () => conn.state.game?.view;
  return conn;
}
const host = { act: m => h.act('p1', m), view: () => state.game?.view, id: () => 'p1' };
const set = (key, value) => h.act('p1', { room: 'set', key, value });
const score = id => state.players.find(p => p.id === id).score;
const person = (v, id) => v.people.find(p => p.id === id);
await wait(10);
let anna = guest('a-anna', 'Anna');
const ben = guest('b-ben', 'Ben');
h.act('p1', { room: 'bots' });
h.act('p1', { room: 'pick', id: 'schaetz' });
await wait(10);
check(state.players.length === 6 && state.picked === 'schaetz', 'Raum mit zwei Gästen und drei Testspielern');

// ---- Eigene Fragen: lang, mehrzeilig, geheim ----
const OWN = [
  ['Wie viele Stufen hat die lange Kellertreppe im Nachbarhaus wirklich?', 987001, 'Stufen'],
  ['Wie viele Flaschen stehen gerade im hintersten Regal vom Partykeller?', 987002, ''],
  ['Wie weit ist es von unserem Sofa bis zum Kiosk an der alten Ecke?', 987003, 'm'],
  ['Wie viele Kabel liegen verknotet in der grossen Kiste unter dem Tisch?', 987004, 'Kabel'],
  ['Wie schwer ist der alte Röhrenfernseher, den niemand tragen will?', 987005, 'kg'],
];
const own = OWN.map(([q, a, u]) => `${q} = ${a} ${u}`.trim()).join('\n');
check(own.length > 200, 'Testtext zu kurz');
set('own', own); set('count', 5); set('time', 15);
await wait(10);
check(state.settings.own === own && state.settings.own.split('\n').length === 5, 'Lange Fragen oder Zeilenumbrüche gehen verloren');
check(anna.state.settings.own === true && !JSON.stringify(anna.inbox).includes('Kellertreppe'), 'Eigene Fragen gehen an Gäste');
set('own', 'x'.repeat(5000)); await wait(10);
check(state.settings.own.length === 1500, 'Höchstlänge 1500 gilt nicht');
set('own', 7); set('count', 6); await wait(10);
check(state.settings.own.length === 1500 && state.settings.count === 5, 'Unsinn als Einstellung angenommen');
anna.act({ room: 'set', key: 'count', value: 10 }); await wait(10);
check(state.settings.count === 5, 'Gast darf einstellen');
set('own', own); await wait(10);

const all = () => [host, anna, ben];
const answerOf = v => OWN.find(o => o[0] === v.q)?.[1];
// Warten, bis der Gastgeber die Bedingung sieht
async function until(test, what, ms = 60000) {
  for (const end = now + ms; !test(); await wait(100)) if (now >= end) check(false, 'Kommt nicht: ' + what);
}
const phase = p => until(() => host.view()?.phase === p, 'Phase ' + p);
const question = n => until(() => host.view()?.n === n && host.view().phase === 'frage', 'Frage ' + (n + 1));
const tip = (who, v, x = false) => who.act({ a: 'tipp', n: who.view().n, v, x });
const asked = new Set();
// Am Anfang jeder Frage darf niemand die Antwort oder spätere Fragen kennen
function fresh(who) {
  const v = who.view(), a = answerOf(v);
  check(a, 'Eigene Fragen kommen nicht zuerst: ' + v.q);
  asked.add(v.q);
  check(v.answer === null && v.fact === '' && v.mine === null && v.step === 0, 'Antwort zu früh');
  const sent = JSON.stringify(v);
  check(!sent.includes(String(a)) && OWN.every(o => asked.has(o[0]) || !sent.includes(o[0])), 'Geheimes in der view');
  check(v.people.every(p => !p.open && p.guess === null && !p.joker && !p.wild && !p.win && !p.gain), 'Zugeklappte Karte verrät etwas');
}
let before = {};
const remember = () => { before = Object.fromEntries(state.players.map(p => [p.id, p.score])); };
// Nach der Auflösung: Punkte überall gleich und passend zur Spielerliste
function settled(who = all()) {
  const a = answerOf(host.view());
  for (const w of who) {
    const v = w.view();
    check(v.phase === 'wahr' && v.answer === a, 'Antwort fehlt oder falsch');
    for (const p of v.people) {
      check(p.total === score(p.id), `Punkte und Spielerliste weichen ab: ${p.name} ${p.total} / ${score(p.id)}`);
      check(p.total === Math.max(0, (before[p.id] ?? 0) + p.gain), `Rundenpunkte passen nicht zum Stand: ${p.name}`);
    }
  }
}
// Alle haben dieselben Karten in derselben Reihenfolge gesehen, vom kleinsten Tipp zum größten
function sameOrder(n, who = [['p1', host], ['a-anna', anna], ['b-ben', ben]]) {
  const want = order.get(`p1 ${round} ${n}`), v = host.view();
  check(want?.length === v.people.filter(p => p.done).length && want.length > 0, 'Nicht alle Tipps aufgeklappt');
  for (const [key] of who) check(same(order.get(`${key} ${round} ${n}`), want), 'Aufdeck-Reihenfolge verschieden');
  const values = want.map(id => person(v, id).guess);
  check(values.every((x, i) => !i || values[i - 1] <= x), 'Nicht aufsteigend aufgedeckt: ' + values);
}

// ---- Frage 1: Lock-Status, ungültige Tipps, Punkte, Joker ----
round++;
remember();
h.act('p1', { room: 'start' }); await wait(10);
check(host.view()?.phase === 'frage' && host.view().of === 5 && host.view().all === 6 && host.view().key === 'q0', 'Spiel startet nicht');
all().forEach(fresh);
const a1 = answerOf(host.view());
for (const bad of [{ v: '5' }, { v: null }, { v: NaN }, { v: Infinity }, { v: 2e15 }, { v: [1] }, { v: 5, n: 3 }]) anna.act({ a: 'tipp', n: 0, x: false, ...bad });
anna.act({ a: 'tipp' }); anna.act(null); anna.act({ a: 'x', n: 0, v: 1 });
await wait(10);
check(host.view().done === 0 && anna.view().mine === null, 'Ungültiger Tipp angenommen');
tip(anna, a1 + 10, true); await wait(10);
tip(anna, a1); await wait(10);
check(anna.view().mine === a1 + 10 && anna.view().joker === 'gesetzt', 'Zweiter Tipp überschreibt den ersten');
for (const w of all()) {
  const v = w.view(), p = person(v, anna.id());
  check(v.done === 1 && p.done && !p.open && p.guess === null && !p.joker, 'Lock-Status kommt nicht an');
}
check(host.view().mine === null && ben.view().mine === null && !JSON.stringify(ben.view()).includes(String(a1 + 10)), 'Fremder Tipp sichtbar');
tip(host, a1); tip(ben, a1 + 500000); await wait(10);
check(anna.view().done === 3 && anna.view().phase === 'frage', 'Testspieler tippen sofort oder Phase zu früh vorbei');
await phase('auf');
check(host.view().steps === 6 && host.view().done === 6, 'Testspieler tippen nicht alle: ' + host.view().done);
check(all().every(w => w.view().answer === null && w.view().people.every(p => !p.gain && !p.win && p.total === 0)), 'Beim Aufdecken schon Punkte oder Antwort');
await phase('wahr'); await wait(10);
sameOrder(0);
settled();
check(person(host.view(), 'p1').win && person(host.view(), 'p1').exact && person(host.view(), 'p1').gain === 150, 'Volltreffer gibt nicht 150');
check(score(anna.id()) === 0 && anna.view().joker === 'gesetzt', 'Verlorener Joker: nie unter 0 und verbraucht');

// ---- Frage 2: Joker gewinnt, verbrauchter Joker wirkt nicht ----
await question(1); await wait(10);
remember();
all().forEach(fresh);
const a2 = answerOf(host.view());
check(anna.view().joker === 'weg' && ben.view().joker === 'frei', 'Joker-Stand');
tip(ben, a2, true); tip(anna, a2, true); tip(host, a2 + 100000);
await phase('wahr'); await wait(10);
sameOrder(1);
settled();
check(person(host.view(), ben.id()).gain === 300 && person(host.view(), anna.id()).gain === 150, `Joker: ${person(host.view(), ben.id()).gain} und ${person(host.view(), anna.id()).gain}`);

// ---- Frage 3: Verbindungsabbruch und Rückkehr, Zuschauer steigt ein ----
await question(2); await wait(10);
remember();
all().forEach(fresh);
const a3 = answerOf(host.view()), annaId = anna.id(), annaScore = score(annaId);
tip(anna, a3 + 3); await wait(10);
h.offline(anna); await wait(200);
anna = guest('a-anna', 'Anna'); await wait(10);
check(anna.id() === annaId && anna.view().mine === a3 + 3 && score(annaId) === annaScore && person(anna.view(), annaId).done, 'Rückkehr verliert Tipp oder Punkte');
const zora = guest('z-zora', 'Zora'); await wait(10);
const zv = () => zora.view();
check(zv().watch === true && zv().mine === null && zv().joker === 'aus' && zv().answer === null, 'Zuschauer-Ansicht');
check(zv().people.every(p => p.open || (p.guess === null && !p.joker)) && !JSON.stringify(zv()).includes(String(a3 + 3)), 'Zuschauer sieht Tipps');
tip(zora, a3); await wait(10);
check(!person(host.view(), zora.id()) && !score(zora.id()), 'Zuschauer spielt mit');
zora.act({ me: 'watch', on: false }); await wait(10);
check(zv().watch === false && person(host.view(), zora.id()) && host.view().all === 7, 'Einstieg klappt nicht');
tip(zora, a3); tip(host, a3 + 7); tip(ben, a3 + 9);
await phase('wahr'); await wait(10);
settled([...all(), zora]);
check(person(zv(), zora.id()).win && person(zv(), zora.id()).total === score(zora.id()), 'Eingestiegener bekommt keine Punkte');

// ---- Frage 4: Abbruch ohne Rückkehr, danach wiederkommen ----
await question(3); await wait(10);
remember();
h.offline(anna);
await wait(9000); // länger als die Schonfrist
check(!person(host.view(), annaId) && host.view().phase === 'frage', 'Getrennte bleiben Mitspieler');
const a4 = answerOf(host.view());
tip(host, a4); tip(ben, a4 + 1); tip(zora, a4 + 2);
await phase('wahr'); await wait(10);
settled([host, ben, zora]);
anna = guest('a-anna', 'Anna'); await wait(10);
check(anna.id() === annaId && score(annaId) === before[annaId] && person(anna.view(), annaId).total === score(annaId), 'Punkte nach langer Trennung weg');

// ---- Frage 5 und Ende: Punkte = Spielerliste = Podium ----
await question(4); await wait(10);
remember();
all().forEach(fresh);
const a5 = answerOf(host.view());
[host, anna, ben, zora].forEach((w, i) => tip(w, a5 + i));
await phase('wahr'); await wait(10);
settled([...all(), zora]);
const totals = Object.fromEntries(host.view().people.map(p => [p.id, p.total]));
await until(() => state.podium, 'Podium');
check(state.podium.list.length === 7, 'Podium: nicht alle dabei');
check(state.podium.list.every(p => p.score === totals[p.id] && p.score === score(p.id)), 'Podium weicht von Punkten oder Spielerliste ab');
check(state.podium.list.every((p, i, l) => !i || l[i - 1].score >= p.score), 'Podium falsch sortiert');
check(same(anna.state.podium, state.podium), 'Gäste sehen ein anderes Podium');

// ---- Beenden in jeder Phase, sofort neu: kein alter Zeitgeber feuert ----
h.act('p1', { room: 'lobby' }); h.act('p1', { room: 'bots' }); // ohne Testspieler, damit nur die Uhr zählt
await wait(10000);
const idle = jobs.size;
for (const stopAt of ['frage', 'auf', 'wahr']) {
  h.act('p1', { room: 'start' }); await wait(10);
  if (stopAt !== 'frage') {
    all().concat(zora).forEach((w, i) => tip(w, 100 + i));
    await phase(stopAt);
  }
  await wait(300);
  h.act('p1', { room: 'stop' }); await wait(10);
  check(!state.game && !state.podium, `Beenden in ${stopAt} klappt nicht`);
  await wait(1000);
  check(jobs.size === idle, `Nach Beenden in ${stopAt} laufen noch Zeitgeber: ${jobs.size - idle}`);

  h.act('p1', { room: 'start' }); await wait(10);
  h.act('p1', { room: 'stop' }); await wait(10);
  h.act('p1', { room: 'start' }); await wait(10);
  const v = host.view();
  check(v.n === 0 && v.phase === 'frage' && v.done === 0 && v.mine === null && v.people.every(p => !p.done && !p.total && !p.open), 'Neustart nicht sauber');
  check(anna.view().joker === 'frei' && state.players.every(p => !p.score), 'Joker oder Punkte nicht zurückgesetzt');
  await wait(14900);
  check(host.view().n === 0 && host.view().phase === 'frage', `Alter Zeitgeber aus ${stopAt} feuert`);
  await wait(200);
  check(host.view().phase === 'wahr', 'Ohne Tipps nicht direkt zur Antwort: ' + host.view().phase);
  check(host.view().people.every(p => !p.win && !p.gain), 'Punkte ohne Tipp');
  h.act('p1', { room: 'stop' }); await wait(1000);
  check(jobs.size === idle, 'Zeitgeber übrig');
}

// ---- Joker abgeschaltet ----
set('joker', 'aus'); await wait(10);
h.act('p1', { room: 'start' }); await wait(10);
check(all().every(w => w.view().joker === 'aus'), 'Joker nicht abgeschaltet');
const a = answerOf(host.view());
tip(host, a, true); tip(anna, a + 5, true); tip(ben, a + 5); tip(zora, a + 6);
await phase('wahr'); await wait(10);
check(person(host.view(), 'p1').gain === 150 && score('p1') === 150 && !person(host.view(), 'p1').joker, 'Abgeschalteter Joker wirkt');
h.act('p1', { room: 'stop' }); await wait(500);
h.close();

console.log(`${checks} Prüfungen, alles in Ordnung`);
process.exit(0);
