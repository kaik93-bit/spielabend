// Prüft Rangliste, Krone, Zuschauer, Reaktionen und Einstellungen. Simulierte Uhr, läuft in Sekunden.
let now = Date.parse('2026-12-29T20:00:00'), seq = 0;
const jobs = new Map();
Date.now = () => now;
globalThis.setTimeout = (fn, ms = 0) => { jobs.set(++seq, { at: now + ms, fn }); return seq; };
globalThis.setInterval = (fn, ms) => { jobs.set(++seq, { at: now + ms, fn, ms }); return seq; };
globalThis.clearTimeout = globalThis.clearInterval = id => jobs.delete(id);
const box = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear() }; };
for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(globalThis, k, { value: box(), configurable: true });
globalThis.window = { Peer: class { on(e, f) { if (e === 'open') queueMicrotask(f); } destroy() {} } };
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

// Ohne Konfiguration darf nichts ins Netz gehen
let strays = 0;
globalThis.fetch = async () => { strays++; throw new Error('kein Netz im Test'); };
const { FIREBASE } = await import('../js/online-config.js');
Object.assign(FIREBASE, { apiKey: '', projectId: '' }); // auch wenn schon echte Werte eingetragen sind

const R = await import('../js/rangliste.js');
const { badges } = await import('../js/abzeichen.js');
const { Host, savedRoom } = await import('../js/host.js');
const { GAMES } = await import('../js/games/index.js');
const { cleanFig } = await import('../js/figur.js');

const ME = R.myId(), A = 'a'.repeat(16), B = 'b'.repeat(16);
const id = n => n.toString(16).padStart(16, '0');
const entry = (name, more = {}) => ({ name, fig: cleanFig(), sec: 0, pts: 0, lost: 0, won: 0, games: 0, days: 0, ...more });

// ---- Schlüssel und ID ----
const secret = JSON.parse(localStorage.getItem('kellerkinder-key')).local;
check(/^[0-9a-f]{64}$/.test(secret) && /^[0-9a-f]{16}$/.test(ME), 'Schlüssel und ID fehlen');
check(!secret.includes(ME), 'ID darf kein Teil des Schlüssels sein');
R.myStats('Ich', { c: 3 });
check(!JSON.stringify(R.myStats()).includes(secret), 'Schlüssel wird verschickt');

// ---- Ergebnisse, doppelte Meldungen ----
const res = { k: 'result', id: id(1), name: 'Ich', fig: { c: 3 }, sec: 100, pts: 200, won: 1, lost: 0, games: 1 };
let sent = [];
check(R.rankEvent(res, m => sent.push(m)) && R.rankEvent(res, m => sent.push(m)), 'Ergebnis nicht erkannt');
let me = R.loadRanks()[ME];
check(sent.length === 1 && sent[0].me === 'stats' && sent[0].stats.me === ME, 'Eigener Eintrag wird nicht genau einmal zurückgeschickt');
check(me.sec === 100 && me.pts === 200 && me.won === 1 && me.games === 1 && me.days === 1, 'Doppelte Meldung zählt doppelt');
R.addResult({ ...res, id: id(2) });
check(R.loadRanks()[ME].days === 1, 'Derselbe Tag zählt zweimal');
now += 24 * 3600e3;
R.addResult({ ...res, id: id(3) });
check(R.loadRanks()[ME].days === 2, 'Neuer Tag zählt nicht');
R.addResult({ ...res, id: id(4), sec: 1e12, pts: -50, won: 99, lost: 7, games: 1e9 });
me = R.loadRanks()[ME];
check(me.sec <= 300 + 6 * 3600 && me.pts === 600 && me.won === 4 && me.lost === 0 && me.games === 4, 'Übertriebenes Ergebnis wird nicht begrenzt');
check(!R.addResult({ ...res, id: '__proto__' }) && !R.addResult(null) && !R.addResult({ sec: 5 }), 'Ergebnis ohne gültige ID zählt');
check(!R.rankEvent({ k: 'toast', text: 'x' }) && !R.rankEvent(null), 'Fremde Ereignisse werden geschluckt');

// ---- Rangliste je Spiel ----
{
  const { GAMES: alle } = await import('../js/games/index.js');
  check(JSON.stringify(alle.map(g => g.id).sort()) === JSON.stringify([...R.SPIELE].sort()), 'SPIELE in js/rangliste.js passt nicht zu js/games');
  const vor = R.loadRanks()[ME], C = 'c'.repeat(16);
  R.addResult({ ...res, id: id(20), game: 'quiz', pts: 70 });
  R.addResult({ ...res, id: id(21), game: 'quiz', pts: 30, won: 0, lost: 1 });
  R.addResult({ ...res, id: id(22), game: 'malen', pts: 5 });
  for (const [i, game] of ['gibtsnicht', '__proto__', 'constructor', 7, ['quiz']].entries()) R.addResult({ ...res, id: id(23 + i), game });
  let ich = R.loadRanks()[ME];
  check(JSON.stringify(ich.by) === JSON.stringify({ malen: [100, 5, 1, 0, 1], quiz: [200, 100, 1, 1, 2] }), 'Zähler je Spiel: ' + JSON.stringify(ich.by));
  check(ich.pts === vor.pts + 105 + 5 * 200 && ich.games === vor.games + 8, 'Gesamtliste zählt nicht mehr alles');
  R.mergeRanks({ [C]: entry('Cleo', { pts: 900, sec: 9, by: { quiz: [5, 80, 1, 0, 1], spion: [4, 9, 0, 0, 1], quatsch: [1, 1, 1, 1, 1], malen: 'x', stadt: [-5, NaN, 'a', null] } }) });
  R.mergeRanks({ [C]: entry('Cleo', { by: { quiz: [9, 20, 0, 3, 2] } }) });
  check(JSON.stringify(R.loadRanks()[C].by) === JSON.stringify({ spion: [4, 9, 0, 0, 1], quiz: [9, 80, 1, 3, 2] }), 'Zusammenführen je Spiel: ' + JSON.stringify(R.loadRanks()[C].by));
  const names = (f, g) => R.top(R.loadRanks(), f, 10, g).map(e => e.name + e[f]).join();
  check(names('pts', 'quiz') === 'Ich100,Cleo80' && names('lost', 'quiz') === 'Cleo3,Ich1' && names('pts', 'spion') === 'Cleo9' && !names('pts', 'claim') && !names('pts', 'constructor'), 'Liste je Spiel: ' + names('pts', 'quiz'));
  R.mergeRanks({ [ME]: entry('Ich', { by: { quiz: [9e5, 9e5, 1, 1, 1] } }) });
  check(R.loadRanks()[ME].by.quiz[1] === 100, 'Fremde ändern die eigenen Zähler je Spiel');
  // Aufräumen, die folgenden Prüfungen rechnen mit dem alten Stand
  const roh = JSON.parse(localStorage.getItem('kellerkinder-rang')); roh[ME] = vor; delete roh[C]; localStorage.setItem('kellerkinder-rang', JSON.stringify(roh));
}

// ---- Zusammenführen und Manipulation ----
me = JSON.stringify(R.loadRanks()[ME]);
R.mergeRanks({ [ME]: entry('Fälscher', { pts: 9e9, lost: 50 }), [A]: entry('Anna', { pts: 10, sec: 50 }) }, ME);
check(JSON.stringify(R.loadRanks()[ME]) === me, 'Fremde Liste verändert den eigenen Eintrag');
R.mergeRanks({ [A]: entry('Anna', { pts: 5, sec: 80 }) });
check(R.loadRanks()[A].pts === 10 && R.loadRanks()[A].sec === 80, 'Nicht das Maximum je Feld');
R.mergeRanks({ [A]: entry('Anni') }, A);
check(R.loadRanks()[A].name === 'Anni' && R.loadRanks()[A].pts === 10, 'Name des Absenders gilt nicht');
R.mergeRanks({ [A]: entry('Uralt') });
check(R.loadRanks()[A].name === 'Anni', 'Veraltete Liste überschreibt den Namen');
R.mergeRanks(JSON.parse(`{"__proto__":{"pts":5},"constructor":{"pts":5},"toString":{"pts":5},"${'G'.repeat(16)}":{},
  "${B}":{"name":"${'x'.repeat(80)}","pts":1e308,"sec":"999","lost":-3,"won":2.9,"games":null,"fig":"böse","extra":1}}`));
let ranks = R.loadRanks();
check(Object.keys(ranks).sort().join() === [ME, A, B].sort().join(), 'Fremde Schlüssel werden übernommen');
check(({}).pts === undefined && Object.getPrototypeOf(ranks) === Object.prototype, 'Prototyp verändert');
const bad = ranks[B];
check(bad.name.length === 16 && bad.pts === 1e7 && bad.sec === 0 && bad.lost === 0 && bad.won === 2 && bad.games === 0 && !('extra' in bad), 'Werte nicht geprüft');
for (const junk of [null, 5, 'x', [1, 2], { [A]: null }, { [A]: 'x' }]) R.mergeRanks(junk);
check(Object.keys(R.loadRanks()).length === 3, 'Müll verändert die Liste');
R.mergeRanks(Object.fromEntries(Array.from({ length: 500 }, (_, i) => [id(1000 + i), entry('Flut', { sec: 1e6 })])));
ranks = R.loadRanks();
check(Object.keys(ranks).length === 200 && ranks[ME], 'Mehr als 200 Einträge oder eigener Eintrag weg');
localStorage.setItem('kellerkinder-rang', 'kaputt{');
check(Object.keys(R.loadRanks()).length === 0, 'Kaputter Speicher stürzt ab');
R.mergeRanks({ [A]: entry('Anna', { pts: 5 }), [B]: entry('Bo', { pts: 9 }) });
check(R.top(R.loadRanks(), 'pts', 5).map(e => e.pub).join() === [B, A].join() && R.top(R.loadRanks(), 'name').length === 0, 'top sortiert falsch');
R.clearRanks();
check(Object.keys(R.loadRanks()).length === 0, 'clearRanks');
check(badges().length === 10 && badges().every(b => !b.got && b.name && b.desc), 'Abzeichen ohne Eintrag');
check(badges(entry('x', { won: 1, days: 10 })).filter(b => b.got).map(b => b.id).join() === 'sieg1,abende1', 'Abzeichen falsch');

// ---- Gastgeber mit eigenem Testspiel ----
let ctx, acted = [];
const testGame = {
  id: 'test', name: 'Test', color: 0, min: 2,
  settings: [
    { key: 'n', label: 'n', options: [[3, '3'], [5, '5']], def: 3 },
    { key: 't', label: 't', text: true, def: 'a' },
    { key: 'm', label: 'm', multi: true, options: [['a', 'A'], ['b', 'B'], ['c', 'C']], def: ['a', 'b'] },
    { key: 'w', label: 'w', text: true, secret: true, def: '' },
  ],
  create(c) {
    ctx = c; c.phase(0);
    return { act: (pid, m) => acted.push([pid, m.a]), changed() {}, view: pid => ({ key: 'k', watch: !c.online().includes(pid) }) };
  },
};
GAMES.push(testGame);

localStorage.clear();
R.myStats('Ich', { c: 1 });
let state; const events = [];
const h = new Host({ code: 'ABCDE', name: 'Ich', fig: { c: 1, h: 2 }, onState: s => { state = s; }, onEvent: e => events.push(e), onOpen() {}, onFail() {} });
const guest = (token, name, more = {}) => {
  const conn = { open: true, inbox: [], send(s) { this.inbox.push(JSON.parse(s)); }, close() {} };
  h.receive(conn, { t: 'hello', token, name, ...more });
  conn.act = m => h.receive(conn, { t: 'act', m });
  conn.ev = k => conn.inbox.filter(m => m.t === 'ev' && m.ev.k === k).map(m => m.ev);
  conn.state = () => conn.inbox.filter(m => m.t === 'state').at(-1)?.state;
  return conn;
};
const player = name => state.players.find(p => p.name === name);
await wait(10);
check(player('Ich').fig.h === 2 && player('Ich').color === 1 && state.mayCrown === false, 'Figur des Gastgebers fehlt');

const anna = guest('t-anna', 'Anna', { fig: { c: 1, f: 99 }, stats: { me: A, list: { [A]: entry('Anna', { pts: 100 }), [ME]: entry('Falsch', { pts: 9999 }) } } });
await wait(500);
check(player('Anna').color === 1 && player('Anna').fig.f === 0, 'Figur nicht geprüft oder Farbe nicht doppelt erlaubt');
check(anna.ev('ranks').at(-1).list[A].pts === 100 && R.loadRanks()[ME].pts === 0, 'Liste beim Beitritt');
check(!('ranks' in anna.state()), 'Rangliste steckt im state');

// Krone
check(player('Anna').crown && anna.state().mayCrown && !state.mayCrown && !player('Ich').crown, 'Krone für Platz 1 fehlt');
anna.act({ me: 'crown', on: false }); await wait(10);
check(!player('Anna').crown && anna.state().mayCrown, 'Krone lässt sich nicht absetzen');
anna.act({ me: 'crown', on: true }); await wait(10);
R.addResult({ id: id(50), pts: 500, games: 1, sec: 60 });
h.update(); await wait(10);
check(player('Ich').crown && !player('Anna').crown && !anna.state().mayCrown, 'Überholte Krone bleibt');
h.act('p1', { me: 'fig', fig: { c: 7 } }); await wait(500);
check(player('Ich').color === 7 && anna.ev('ranks').at(-1).list[ME].fig.c === 7, 'Figurwechsel kommt nicht an');
anna.act({ me: 'fig', fig: { c: 4, o: 'x' } }); await wait(500);
check(player('Anna').color === 4 && player('Anna').fig.o === 0 && R.loadRanks()[A].fig.c === 4, 'Figurwechsel Gast');

// Rangliste vom Gast: gedrosselt, nur unter eigener ID
anna.act({ me: 'stats', stats: { me: A, list: { [B]: entry('Bo', { pts: 1 }) } } }); await wait(400);
check(R.loadRanks()[B], 'stats wird nicht übernommen');
anna.act({ me: 'stats', stats: { me: A, list: { [id(9)]: entry('Zu schnell') } } });
await wait(2000);
check(!R.loadRanks()[id(9)], 'stats nicht gedrosselt');
anna.act({ me: 'stats', stats: { me: B, list: { [id(8)]: entry('Falsche ID') } } });
anna.act({ me: 'stats', stats: null });
await wait(2000);
check(!R.loadRanks()[id(8)], 'stats unter fremder ID angenommen');

// Einstellungen
h.act('p1', { room: 'pick', id: 'test' });
const set = async (key, value) => { h.act('p1', { room: 'set', key, value }); await wait(10); return state.settings[key]; };
check(await set('n', 5) === 5 && await set('n', 4) === 5 && await set('n', '3') === 5 && await set('n', [3]) === 5, 'options');
check(await set('t', ' Stadt,  Land ') === ' Stadt,  Land ' && (await set('t', 'x'.repeat(999))).length === 200 && (await set('t', 7)).length === 200, 'text');
check((await set('m', ['c', 'a', 'a', 'zzz'])).join() === 'a,c' && (await set('m', [])).join() === 'a,c' && (await set('m', 'a')).join() === 'a,c', 'multi');
await set('__proto__', { x: 1 }); await set('nix', 1);
check(!('nix' in state.settings) && Object.keys(state.settings).join() === 'n,t,m,w', 'Unbekannte Einstellung angenommen');
check(anna.state().settings.w === false, 'Leere geheime Einstellung');
await set('w', 'Geheimwort, Zauberkeks');
check(state.settings.w === 'Geheimwort, Zauberkeks' && anna.state().settings.w === true && anna.state().settings.t === state.settings.t, 'Geheime Einstellung');
check(!JSON.stringify(anna.inbox).includes('Zauberkeks'), 'Eigene Wörter gehen an Gäste');
await set('w', '   ');
check(anna.state().settings.w === false, 'Nur Leerzeichen gilt als gesetzt');
await set('w', 'Zauberkeks');
anna.act({ room: 'set', key: 'n', value: 3 }); await wait(10);
check(state.settings.n === 5, 'Gast darf einstellen');

// Zuschauer in der Lobby
h.act('p1', { me: 'watch', on: true }); await wait(10);
check(!player('Ich').watch, 'Gastgeber darf nicht zuschauen');
anna.act({ me: 'watch', on: true }); await wait(10);
h.act('p1', { room: 'start' }); await wait(10);
check(player('Anna').watch && !state.game, 'Zuschauer zählt für die Mindestzahl');
anna.act({ me: 'watch', on: false }); await wait(10);
check(!player('Anna').watch, 'Zurück zum Mitspielen');

// Spiel: zwei Menschen, dazu kommt ein Zuschauer
h.act('p1', { room: 'start' }); await wait(10);
const zora = guest('t-zora', 'Zora', { stats: { me: id(7), list: {} } });
await wait(400);
check(player('Zora').watch && zora.state().game.view.watch && ctx.online().length === 2, 'Neuling schaut nicht zu');
zora.act({ a: 'guess' });
check(acted.length === 0, 'Aktion eines Zuschauers kommt an');
anna.act({ a: 'guess' });
check(acted.length === 1, 'Aktion eines Mitspielers fehlt');
ctx.score(player('Zora').id, 100);
ctx.score('p1', 30); ctx.score(player('Anna').id, 10);
anna.act({ me: 'watch', on: true }); await wait(10);
check(!player('Anna').watch && player('Zora').score === 0, 'Im Spiel geht nur der Einstieg');

// Reaktionen
const reacts = () => anna.ev('react').length;
zora.act({ me: 'react', r: 0 }); zora.act({ me: 'react', r: 1 });
check(reacts() === 1 && events.filter(e => e.k === 'react').length === 1 && zora.ev('react').length === 1, 'Zuschauer-Reaktion oder Drosselung');
now += 699; zora.act({ me: 'react', r: 1 });
check(reacts() === 1, 'Zu früh durchgelassen');
now += 1; zora.act({ me: 'react', r: 7 });
check(reacts() === 2, 'Nach 700 ms nicht erlaubt');
anna.act({ me: 'react', r: 2 });
check(reacts() === 3, 'Drosselung gilt nicht je Person');
now += 800;
for (const r of [8, -1, 1.5, '1', null, undefined]) anna.act({ me: 'react', r });
check(reacts() === 3, 'Ungültige Reaktion');

// Ende: Ergebnis an jeden Mitspieler, nicht an Zuschauer
await wait(60000);
const games0 = R.loadRanks()[ME].games;
ctx.finish(); await wait(500);
const got = anna.ev('result');
check(got.length === 1 && got[0].lost === 1 && got[0].won === 0 && got[0].pts === 10 && got[0].games === 1 && got[0].sec >= 60, 'Ergebnis für Gast falsch: ' + JSON.stringify(got));
check(zora.ev('result').length === 0, 'Zuschauer bekommt ein Ergebnis');
check(R.loadRanks()[ME].games === games0 + 1 && R.loadRanks()[ME].won === 1, 'Gastgeber zählt nicht');
check(state.podium.list.length === 2 && state.podium.list[0].fig && !player('Zora').watch, 'Zuschauer im Podium oder bleibt Zuschauer');

// Abbruch: nur Zeit
h.act('p1', { room: 'start' }); await wait(90000);
ctx.score('p1', 40);
const before = R.loadRanks()[ME];
h.act('p1', { room: 'stop' }); await wait(500);
let after = R.loadRanks()[ME];
check(after.sec === before.sec + 90 && after.pts === before.pts && after.won === before.won && after.lost === before.lost && after.games === before.games, 'Abbruch zählt falsch');
const abort = anna.ev('result').at(-1);
check(abort.pts === 0 && !abort.won && !abort.lost && !abort.games && abort.sec === 90, 'Abbruch beim Gast');

// Wer am Ende getrennt ist, bekommt das Ergebnis beim Wiederkommen. Die getrennte Zeit zählt nicht.
h.act('p1', { room: 'start' }); await wait(30000);
h.offline(anna); await wait(60000);
ctx.finish(); await wait(500);
const n = anna.ev('result').length;
const anna2 = guest('t-anna', 'Anna', { stats: { me: A, list: {} } });
await wait(500);
check(anna2.ev('result').length === 1 && anna2.ev('result')[0].sec === 30 && anna.ev('result').length === n, 'Nachgereichtes Ergebnis fehlt');

// Speichern und Wiederherstellen
h.act('p1', { room: 'lobby' }); anna2.act({ me: 'watch', on: true }); await wait(10);
const saved = savedRoom();
const back = saved.players.find(p => p.name === 'Anna');
check(back.watch && back.fig.c === 4 && back.pub === A, 'Sichern unvollständig');
let again;
const h2 = new Host({ code: 'ABCDE', saved, name: 'Ich', onState: s => { again = s; }, onEvent() {}, onOpen() {}, onFail() {} });
h2.update(); await wait(10);
check(again.players.find(p => p.name === 'Anna').fig.c === 4 && again.players[0].fig.c === 7 && again.players.find(p => p.name === 'Anna').watch, 'Wiederherstellen');
h2.close();

// Allein mit Testspielern zählt nirgends
localStorage.clear();
const solo = new Host({ code: 'ABCDE', name: 'Ich', fig: {}, onState: s => { state = s; }, onEvent() {}, onOpen() {}, onFail() {} });
solo.act('p1', { room: 'bots' }); solo.act('p1', { room: 'pick', id: 'test' }); solo.act('p1', { room: 'start' }); await wait(120000);
check(state.players.filter(p => p.bot).every(p => p.fig && p.color === p.fig.c && !p.crown), 'Bots ohne Figur');
ctx.score('p1', 100); ctx.finish(); await wait(500);
after = R.loadRanks()[ME];
check(!after.sec && !after.games && !after.pts && !after.won && !after.days, 'Testrunde zählt');
solo.close(); h.close();

check((await R.syncOnline()) === false && strays === 0, 'Netzzugriff ohne Konfiguration');

// ---- Online, mit nachgebautem fetch ----
const O = await import('../js/online.js');
const UID = 'U'.repeat(28), FRIEND = 'F'.repeat(28), TOKEN = 'geheimes-refresh-token';
const server = new Map(), calls = [];
let offline = false, deny = false;
const int = v => ({ integerValue: String(v) });
const doc = (uid, e) => ({ name: `projects/p/databases/(default)/documents/ranks/${uid}`, fields: {
  name: { stringValue: e.name }, fig: { mapValue: { fields: Object.fromEntries(Object.entries(e.fig).map(([k, v]) => [k, int(v)])) } },
  ...Object.fromEntries(['sec', 'pts', 'lost', 'won', 'games', 'days'].map(f => [f, int(e[f])])),
  ...(e.updated && { updated: { timestampValue: new Date(e.updated).toISOString() } }) } });
const plain = fields => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.stringValue ?? (v.mapValue ? plain(v.mapValue.fields) : Number(v.integerValue))]));
const reply = (status, body) => ({ ok: status === 200, status, json: async () => body });
globalThis.fetch = async (url, { method, body, headers }) => {
  if (offline) throw new TypeError('offline');
  calls.push({ url, method, body, headers });
  if (url.includes('accounts:signUp')) return reply(200, { localId: UID, idToken: 'id-token', refreshToken: TOKEN, expiresIn: '3600' });
  if (url.includes('securetoken')) return reply(200, { user_id: UID, id_token: 'id-token', refresh_token: TOKEN, expires_in: '3600' });
  check(headers.Authorization === 'Bearer id-token', 'Firestore ohne Anmeldung');
  if (url.endsWith(':runQuery')) {
    const q = JSON.parse(body).structuredQuery;
    check(q.limit <= 50, 'Abfrage ohne Limit');
    const f = q.orderBy[0].field.fieldPath;
    return reply(200, [...server].sort((a, b) => b[1][f] - a[1][f]).slice(0, q.limit).map(([id, e]) => ({ document: doc(id, e) })));
  }
  if (url.endsWith(':commit')) {
    if (deny) return reply(403, { error: { message: 'PERMISSION_DENIED ' + TOKEN } });
    const w = JSON.parse(body).writes[0];
    check(w.update.name.endsWith('/ranks/' + UID), 'Fremdes Dokument beschrieben');
    check(w.updateTransforms[0].setToServerValue === 'REQUEST_TIME', 'Serverzeit fehlt');
    const next = plain(w.update.fields), old = server.get(UID);
    check(Object.keys(next).sort().join() === 'days,fig,games,lost,name,pts,sec,won', 'Falsche Felder: ' + Object.keys(next));
    for (const [f, step] of Object.entries(R.STEP)) check(next[f] >= (old?.[f] ?? 0) && next[f] <= (old?.[f] ?? 0) + step, 'Schritt zu groß oder rückwärts: ' + f);
    check(next.pts <= next.games * R.PTS_PER_GAME && next.won + next.lost <= next.games, 'Punkte passen nicht zu den Spielen');
    if (old?.updated) check(next.sec - old.sec <= 300 + (Date.now() - old.updated) / 1000, 'Spielzeit läuft schneller als die Uhr');
    next.updated = Date.now();
    server.set(UID, next);
    return reply(200, {});
  }
  const id = url.split('/').pop();
  if (method === 'DELETE') { server.delete(id); return reply(200, {}); }
  return server.has(id) ? reply(200, doc(id, server.get(id))) : reply(404, { error: { message: 'NOT_FOUND' } });
};
const writes = () => calls.filter(c => c.url.endsWith(':commit')).length;
const queries = () => calls.filter(c => c.url.endsWith(':runQuery')).length;

localStorage.removeItem('kellerkinder-rang'); localStorage.removeItem('kellerkinder-gezaehlt');
const LOCAL = R.myId();
server.set(FRIEND, entry('Freund', { pts: 300, sec: 1000, games: 3 }));
server.set('__proto__', entry('Böse', { pts: 9 }));
server.set('x', entry('Kurz', { pts: 9 }));
R.myStats('Ich', { c: 2 });
for (let i = 0; i < 9; i++) R.addResult({ id: id(200 + i), sec: 100, pts: 5000, games: 1, won: 1 });

localStorage.setItem('kellerkinder-name', 'Test');
FIREBASE.apiKey = 'test-key'; FIREBASE.projectId = 'test-projekt';
offline = true;
check((await R.syncOnline()) === false && R.myId() === LOCAL && R.loadRanks()[LOCAL].pts === 45000, 'Ohne Netz geht etwas verloren');
offline = false;
check(await R.syncOnline(), 'Abgleich meldet keine Änderung');
let list = R.loadRanks();
check(R.myId() === UID && !list[LOCAL] && list[UID].pts === 45000 && list[UID].was === LOCAL, 'Umzug auf die uid');
check(Object.keys(list).sort().join() === [FRIEND, UID].sort().join() && list[FRIEND].pts === 300, 'Online-Liste nicht oder ungeprüft übernommen');
check(server.get(UID).pts === 20000 && writes() === 1 && queries() === 3, 'Erster Schreibschritt');
await R.syncOnline();
check(writes() === 1 && queries() === 3, 'Zu oft gelesen oder geschrieben');
for (let i = 0; i < 3; i++) { await wait(16000); await R.syncOnline(); }
check(server.get(UID).pts === 45000 && writes() === 3, 'Rest wird nicht in Schritten nachgereicht: ' + writes());
await wait(6 * 60000); await R.syncOnline();
check(queries() === 6 && writes() === 3, 'Zwischenspeicher oder unnötiges Schreiben');

// Mehr Spielzeit, als Zeit vergangen ist: kommt erst nach und nach an
R.addResult({ id: id(209), sec: 5000 });
await wait(20000); await R.syncOnline();
check(server.get(UID).sec > 900 && server.get(UID).sec < 2000, 'Spielzeit nicht gebremst: ' + server.get(UID).sec);
await wait(90 * 60000); await R.syncOnline(); await wait(20000); await R.syncOnline();
check(server.get(UID).sec === 5900, 'Spielzeit kommt nicht an: ' + server.get(UID).sec);
const vorher = writes();

// Mehrere Änderungen kurz nacheinander: ein Schreibvorgang
R.addResult({ id: id(210), pts: 5, games: 1 });
R.myStats('Neu', { c: 5 });
await wait(20000); await R.syncOnline();
check(writes() === vorher + 1 && server.get(UID).name === 'Neu' && server.get(UID).fig.c === 5 && server.get(UID).pts === 45005, 'Zusammengefasstes Speichern');

// Alter Eintrag bei anderen verschwindet, größere fremde Einträge lassen sich damit nicht löschen
const OLD = id(77), NEW = 'N'.repeat(28), VICTIM = id(78);
R.mergeRanks({ [OLD]: entry('Umzieher', { pts: 50, sec: 5 }), [VICTIM]: entry('Opfer', { pts: 500 }) });
R.mergeRanks({ [NEW]: entry('Umzieher', { pts: 50, sec: 5, was: OLD }), [id(79)]: entry('Dieb', { pts: 1, was: VICTIM }), [id(80)]: entry('Mich', { pts: 9e6, was: UID }) });
list = R.loadRanks();
check(!list[OLD] && list[NEW] && list[VICTIM] && list[UID], 'was löscht falsch');
R.mergeRanks({ [OLD]: entry('Umzieher', { pts: 50, sec: 5 }) });
check(!R.loadRanks()[OLD], 'Alter Eintrag kommt zurück');

// Ablehnung: nichts geht verloren, kein Token in Meldungen
deny = true;
R.addResult({ id: id(211), pts: 5, games: 1 });
await wait(20000);
check((await R.syncOnline()) === false && R.loadRanks()[UID].pts === 45010, 'Ablehnung zerstört Daten');
const message = await O.putOwn(entry('x')).catch(e => e.message + e.stack);
check(message.includes('403') && !message.includes(TOKEN) && !message.includes('id-token') && !message.includes('test-key'), 'Geheimes in der Fehlermeldung');
deny = false;
check(!JSON.stringify(R.myStats()).includes(TOKEN) && !calls.some(c => c.url.includes(TOKEN) || (c.url.includes('firestore') && c.body?.includes(TOKEN))), 'Refresh-Token geht raus');

// Je Spiel: bleibt beim Lesen aus dem Netz erhalten und geht nicht an Firestore
{
  R.addResult({ id: id(220), game: 'claim', pts: 3, games: 1 });
  R.mergeRanks({ [FRIEND]: { ...entry('F'), by: { claim: [1, 7, 1, 0, 1] } } });
  const freund = R.loadRanks()[FRIEND]?.by?.claim?.[1];
  await wait(6 * 60000); await R.syncOnline();
  check(freund === 7 && R.loadRanks()[FRIEND].by?.claim[1] === 7 && R.loadRanks()[UID].by?.claim[1] === 3, 'Je Spiel geht beim Abgleich verloren');
  check(!calls.some(c => c.url.includes('firestore') && /claim|"by"/.test(c.body ?? '')), 'Je Spiel geht an Firestore, die Regeln lehnen das ab');
}

// Alles löschen
check(await R.clearRanks() && !server.has(UID) && server.has(FRIEND) && !Object.keys(R.loadRanks()).length, 'Löschen');
offline = true;
check(await R.clearRanks() === false, 'Fehlgeschlagenes Löschen wird nicht gemeldet');
offline = false;
server.set(UID, entry('Ich', { pts: 1, games: 1 }));
await R.syncOnline();
check(!server.has(UID) && !R.loadRanks()[UID], 'Löschen wird nicht nachgeholt');

// Regeln passen zum Code
const { readFileSync } = await import('node:fs');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const { PARTS } = await import('../js/figur.js');
for (const p of PARTS) check(rules.includes(`zahl(d.fig, '${p.key}', ${p.names.length - 1})`), 'Regeln: Figurteil ' + p.key);
for (const [f, max] of Object.entries(R.LIMITS)) check(rules.includes(`zahl(d, '${f}', ${max})`), 'Regeln: Obergrenze ' + f);
for (const [f, step] of Object.entries(R.STEP)) check(rules.includes(`d.${f} <= ${f} + ${step}`), 'Regeln: Schritt ' + f);

check(rules.includes(`d.games * ${R.PTS_PER_GAME}`), 'Regeln: Punkte je Spiel');
console.log(`Rangliste in Ordnung (${checks} Prüfungen)`);
process.exit(0);
