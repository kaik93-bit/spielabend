// Schätz-Duell: Fragenpool, Zahlen lesen/zeigen, Regeln, Joker, Geheimhaltung, Kommen und Gehen, böse Nachrichten, Testspieler.
// Mit nachgebautem ctx und eigener Uhr, dauert Sekunden.
const { TOPICS, QUESTIONS, parseOwn, show, read } = await import('../js/schaetz/fragen.js');
const { create } = await import('../js/schaetz/regeln.js');
const { BEATS, makeBeat, seedOf } = await import('../js/schaetz/beat.js');
let now = 0, n = 0;
const ok = (c, msg) => { n++; if (!c) { console.error('FEHLER:', msg); process.exitCode = 1; } };
const same = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`);

function room(ids = ['p1', 'p2', 'p3'], set = {}) {
  const r = { ids: [...ids], pts: {}, done: false, timer: null, updates: 0 };
  r.run = create({
    hostId: 'p1', online: () => [...r.ids], isOnline: id => r.ids.includes(id), isBot: id => id[0] === 'b', name: id => 'N' + id, fig: () => null,
    score: (id, k) => { if (r.ids.includes(id)) r.pts[id] = (r.pts[id] ?? 0) + k; },
    phase: (ms, fn) => { r.timer = ms ? { at: now + ms, fn } : null; }, left: () => r.timer ? Math.max(0, r.timer.at - now) : 0,
    update() { r.updates++; }, finish: () => { r.done = true; r.timer = null; },
  }, { topics: TOPICS.map(t => t[0]), count: 7, time: 25, joker: 'an', own: '', ...set });
  r.view = (id = 'p1') => r.run.view(id);
  r.man = (id, as = id) => r.view(as).people.find(p => p.id === id);
  r.tip = (id, v, x = false, more = {}) => r.run.act(id, { a: 'tipp', n: r.view().n, v, x, ...more });
  r.fire = () => { const t = r.timer; ok(t, 'kein Zeitgeber läuft'); if (!t) { r.done = true; return; } now = t.at; r.timer = null; t.fn(); };
  r.until = phase => { for (let i = 0; i < 60 && !r.done && r.view().phase !== phase; i++) r.fire(); };
  r.changed = ids => { r.ids = ids; r.run.changed(); };
  return r;
}
const own = (...a) => a.map((v, i) => `Frage ${++own.no} ${i} = ${v}`).join('\n');
own.no = 0;

{ // Fragenpool
  ok(TOPICS.length === 7 && TOPICS.every(t => /^M[\d .a-zA-Z-]+$/.test(t[2])), 'sieben Themen mit Symbol');
  ok(QUESTIONS.length >= 990, 'mindestens 990 Fragen, sind ' + QUESTIONS.length);
  for (const [id, name] of TOPICS) ok(QUESTIONS.filter(q => q[0] === id).length >= 130, 'zu wenig in ' + name);
  ok(new Set(QUESTIONS.map(q => q[1])).size === QUESTIONS.length, 'doppelte Frage');
  for (const [t, q, a, u, f = ''] of QUESTIONS) {
    ok(TOPICS.some(x => x[0] === t), 'Thema ' + t);
    ok(q.length > 10 && q.length <= 110, 'Länge: ' + q);
    ok(Number.isFinite(a) && Math.abs(a) <= 1e15, 'Zahl: ' + q);
    ok(typeof u === 'string' && u.length <= 12, 'Einheit: ' + q);
    ok(f.length <= 90, 'Zusatz zu lang: ' + q);
    ok(read(show(a, '')) === a, 'show/read: ' + q);
  }
}
{ // Musik: genug Fragen, jede mit Beat. Das Tempo verrät keine Antwort.
  const music = QUESTIONS.filter(q => q[0] === 'musik');
  ok(music.length >= 25, 'mindestens 25 Musikfragen, sind ' + music.length);
  ok(QUESTIONS.every(q => q[0] === 'musik' ? BEATS.includes(q[5]) : !q[5]), 'Beat nur und immer bei Musik');
  for (const [, q, a, unit, , style] of music) {
    const b = makeBeat(style, seedOf(q));
    same(makeBeat(style, seedOf(q)), b, 'gleicher Beat bei allen');
    ok(b.ms >= 3000 && b.ms <= 9000 && b.notes.length > 8 && b.notes.length < 220, `Beat ${style}: ${b.ms} ms, ${b.notes.length} Noten`);
    ok(b.notes.every(n => n.at >= 0 && n.len > 0 && (n.at + n.len) * 1000 <= b.ms + 400 && n.vol > 0 && n.vol <= 0.5 && (n.kind !== 'ton' || (n.f > 25 && n.f < 4000))), 'Noten ' + q);
    if (unit === 'BPM') ok(b.bpm !== a, 'Tempo verrät die Antwort: ' + q);
  }
  const bots = ['b1', 'b2', 'b3'], tips = new Map();
  for (let i = 0; i < 1500; i++) {
    const r = room(bots, { topics: ['musik'], count: 5 }), { q, topicId, beat } = r.view();
    ok(topicId === 'musik' && BEATS.includes(beat), 'Beat in der view');
    for (const id of bots) tips.set(q, [...tips.get(q) ?? [], r.run.botTip(id).v]);
    r.run.act('b1', null);
    const all = music.find(m => m[1] === q);
    ok(all, 'Frage aus dem Musiktopf');
  }
  ok(tips.size > 5, 'viele verschiedene Musikfragen');
  for (const [q, list] of tips) {
    const [, , a, unit] = music.find(m => m[1] === q), sorted = [...list].sort((x, y) => x - y), mid = sorted[list.length >> 1];
    ok(sorted[0] > 0 && list.every(Number.isFinite) && (list.length < 30 || new Set(list).size > 2), 'Bot-Tipps ' + q);
    if (list.length >= 60) ok(Math.abs(mid - a) <= (unit === 'Jahr' ? 4 : Math.max(1, a * 0.2)), `Musik-Mitte ${q}: ${mid}`);
    if (unit === 'BPM') ok(sorted[0] >= 50 && sorted.at(-1) <= 220, 'BPM-Bereich ' + sorted[0] + ' bis ' + sorted.at(-1));
    if (unit === 'Jahr') ok(sorted[0] >= 1950 && sorted.at(-1) <= 2026, 'Musikjahre');
  }
  ok(room(['p1'], { own: 'Eigene Musik = 5' }).view().beat === '', 'eigene Fragen ohne Beat');
}
{ // read
  const cases = {
    '42': 42, ' 42 ': 42, '-18': -18, '−18': -18, '- 5': -5, '+7': 7, '0': 0, '-0': 0, '1.234': 1234, '1,234': 1.234, '1.234,5': 1234.5,
    '1,234.5': 1234.5, '1234.5': 1234.5, '1234,5': 1234.5, '1.234.567': 1234567, '1,234,567': 1234567, '0.500': 0.5, '0,5': 0.5, ',5': 0.5,
    '.5': 0.5, '5,': 5, '1 234': 1234, "1'234": 1234, '12.34': 12.34, '1234.567': 1234.567,
  };
  for (const [t, v] of Object.entries(cases)) same(read(t), v, 'read ' + t);
  for (const t of ['', ' ', '-', '.', ',', 'abc', '12a', '42 km', '1.23.4', '1,2,3', '1.234,5,6', '--1', '1e5', 'Infinity', 'NaN', '0x10', '1 2', '9'.repeat(30), null, undefined, 5, {}]) {
    same(read(t), null, 'read kaputt ' + String(t));
  }
}
{ // show
  same(show(1234.5, 'km'), '1.234,5 km', 'show km');
  same(show(1989, 'Jahr'), '1989', 'show Jahr');
  same(show(-273.15, '°C'), '-273,15 °C', 'show Grad');
  same(show(9000), '9.000', 'show ohne Einheit');
  same(show(-0, 'm'), '0 m', 'show -0');
  for (const v of [NaN, Infinity, null, undefined, '5']) same(show(v, 'm'), '', 'show kaputt ' + v);
}
{ // parseOwn
  same(parseOwn('Wie weit? = 42 km'), [{ q: 'Wie weit?', answer: 42, unit: 'km' }], 'einfach');
  same(parseOwn('A = 1.234,5; B=1234.5 m\nC =  -3 °C\r\nD = 1989 Jahr; E = 7'), [
    { q: 'A', answer: 1234.5, unit: '' }, { q: 'B', answer: 1234.5, unit: 'm' }, { q: 'C', answer: -3, unit: '°C' },
    { q: 'D', answer: 1989, unit: 'Jahr' }, { q: 'E', answer: 7, unit: '' }], 'mehrere');
  same(parseOwn('Was ist x=y? = 1 000 000 €'), [{ q: 'Was ist x=y?', answer: 1000000, unit: '€' }], 'Gleich und Leerzeichen');
  same(parseOwn('F = 5km'), [{ q: 'F', answer: 5, unit: 'km' }], 'ohne Leerzeichen');
  for (const t of ['', ';;\n', 'keine Antwort', '= 5', 'F =', 'F = viel', 'F = 5 Einheitenmonster', 'F = 1.2.3', 'F = 5 6', 'F = 1e99', 'F = ' + '9'.repeat(30), null, undefined, 7, {}, []]) {
    same(parseOwn(t), [], 'unbrauchbar ' + String(t).slice(0, 30));
  }
  same(parseOwn('F = 1; F = 2').length, 1, 'doppelt');
  ok(parseOwn('x'.repeat(500) + ' = 1')[0].q.length === 110, 'gekürzt');
}
{ // Ganzes Spiel aus dem Pool: keine Wiederholung, Themen gemischt, auch über Spiele hinweg
  const seen = new Set();
  for (let game = 0; game < 4; game++) {
    const r = room(['p1'], { count: 10 }), topics = {};
    let rounds = 0;
    while (!r.done) {
      const v = r.view();
      ok(v.phase === 'frage' && v.key === 'q' + rounds && v.n === rounds && v.of === 10, 'Runde ' + rounds);
      ok(!seen.has(v.q), 'Frage wiederholt: ' + v.q);
      seen.add(v.q);
      topics[v.topicId] = (topics[v.topicId] ?? 0) + 1;
      r.tip('p1', 1);
      r.until('wahr');
      r.fire();
      rounds++;
    }
    ok(rounds === 10, 'zehn Runden');
    ok(Object.keys(topics).length === 7 && Math.max(...Object.values(topics)) <= 2, 'Themen gemischt ' + JSON.stringify(topics));
  }
  const r = room(['p1'], { topics: ['anime'] });
  ok(r.view().topicId === 'anime' && r.view().topic === 'Anime', 'nur gewähltes Thema');
  for (const set of [{ topics: null }, { topics: ['quatsch'] }, { count: 'x', time: 'y' }]) ok(room(['p1'], set).view().of === 7, 'kaputte Einstellungen ' + JSON.stringify(set));
  // Ein Thema leer spielen: fängt von vorn an
  for (let i = 0; i < 5; i++) ok(room(['p1'], { topics: ['anime'], count: 10 }).view().of === 10, 'Vorrat leer');
}
{ // Eigene Fragen zuerst, dann Pool
  const r = room(['p1'], { count: 5, own: 'Eigene Eins = 3 km; Eigene Zwei = 4' });
  const qs = [];
  while (!r.done) { const v = r.view(); qs.push(v); r.until('wahr'); r.fire(); }
  same(qs.slice(0, 2).map(v => [v.q, v.topicId, v.topic, v.unit]), [['Eigene Eins', 'eigene', 'Eigene Frage', 'km'], ['Eigene Zwei', 'eigene', 'Eigene Frage', '']], 'eigene zuerst');
  ok(qs.length === 5 && qs[2].topicId !== 'eigene', 'Rest aus dem Pool');
  const text = own(1, 2, 3, 4, 5, 6, 7, 8);
  const first = room(['p1'], { count: 5, own: text });
  const a = [];
  while (!first.done) { a.push(first.view().q); first.until('wahr'); first.fire(); }
  ok(!a.includes(room(['p1'], { count: 5, own: text }).view().q), 'ungestellte eigene zuerst');
}
{ // Ablauf, Aufklappen aufsteigend, Punkte
  const r = room(['p1', 'p2', 'p3'], { own: own(100, 100, 100, 100, 100), count: 5 });
  let v = r.view();
  ok(v.phase === 'frage' && v.left === 25000 && v.total === 25000 && v.answer === null && v.joker === 'frei' && v.mine === null && !v.watch, 'Start');
  r.tip('p1', 130); r.tip('p2', 90);
  v = r.view('p1');
  ok(v.done === 2 && v.all === 3 && v.mine === 130 && v.phase === 'frage', 'zwei getippt');
  r.tip('p1', 100);
  same(r.view('p1').mine, 130, 'kein Doppel-Tipp');
  r.tip('p3', 500);
  v = r.view();
  ok(v.phase === 'auf' && v.step === 0 && v.steps === 3 && v.answer === null && v.left === v.total && v.total <= 9100, 'alle getippt: auf ' + v.total);
  const seen = [];
  let span = 0;
  while (r.view().phase === 'auf') {
    const before = now, left = r.view().left;
    ok(left <= r.view().total && left > 0, 'left in auf');
    r.fire();
    ok(now - before >= 550 && now - before <= 1300, 'Schrittdauer ' + (now - before));
    span += now - before;
    const open = r.view().people.filter(p => p.open).map(p => p.id);
    if (r.view().phase === 'auf') seen.push(open.filter(id => !seen.includes(id))[0]);
  }
  same(seen, ['p2', 'p1', 'p3'], 'Reihenfolge aufsteigend');
  ok(span <= 9100, 'auf höchstens 9 s: ' + span);
  v = r.view('p2');
  ok(v.phase === 'wahr' && v.answer === 100 && v.total === 7000 && v.step === 3, 'wahr');
  same(v.people.map(p => [p.gain, p.total, p.win, p.exact, p.worst, p.wild, p.guess]), [
    [0, 0, false, false, false, false, 130], [100, 100, true, false, false, false, 90], [0, 0, false, false, true, true, 500]], 'Punkte Runde 1');
  r.tip('p1', 100);
  same(r.view('p1').mine, 130, 'in wahr kein Tipp');
  r.fire();
  v = r.view('p2');
  ok(v.key === 'q1' && v.phase === 'frage' && v.answer === null && v.fact === '' && v.mine === null && v.done === 0, 'nächste Frage');
  ok(v.people[1].total === 100 && v.people[1].gain === 0 && !v.people[1].win && !v.people[1].open, 'zurückgesetzt');

  // Exakt und Gleichstand
  r.tip('p1', 100); r.tip('p2', 100); r.tip('p3', 101);
  r.until('wahr');
  same(r.view().people.map(p => [p.gain, p.exact]), [[150, true], [150, true], [0, false]], 'exakt für beide');
  r.fire();
  r.tip('p1', 90); r.tip('p2', 110); r.tip('p3', 110);
  r.until('wahr');
  same(r.view().people.map(p => [p.gain, p.win, p.worst]), [[100, true, false], [100, true, false], [100, true, false]], 'Gleichstand, kein Schlechtester');
  r.fire();
  // Zwei gleich weit daneben: genau einer ist worst
  r.tip('p1', 99); r.tip('p2', 150); r.tip('p3', 50);
  r.until('wahr');
  same(r.view().people.filter(p => p.worst).length, 1, 'genau ein worst');
  r.fire();
  r.until('wahr'); // niemand tippt
  r.fire();
  ok(r.done, 'fertig');
  same([r.pts.p1, r.pts.p2, r.pts.p3], [350, 350, 100], 'ctx.score');
}
{ // Joker: Gewinn, Verlust, Untergrenze 0, einmal pro Spiel
  const r = room(['p1', 'p2'], { own: own(10, 10, 10, 10, 10), count: 5 });
  r.tip('p1', 10, true); r.tip('p2', 50, true);
  ok(r.view('p1').joker === 'gesetzt', 'gesetzt');
  r.until('wahr');
  same(r.view().people.map(p => [p.gain, p.total, p.joker]), [[300, 300, true], [0, 0, true]], 'exakt mal 2, Verlust bei 0 Punkten');
  r.fire();
  ok(r.view('p1').joker === 'weg' && r.view('p2').joker === 'weg', 'weg');
  r.tip('p1', 11, true); r.tip('p2', 50);
  r.until('wahr');
  same(r.view().people.map(p => [p.gain, p.joker]), [[100, false], [0, false]], 'zweiter Joker zählt nicht, Tipp schon');
  ok(r.pts.p2 === undefined, 'nie unter 0');

  const s = room(['p1', 'p2'], { own: own(10, 10, 10, 10, 10), count: 5 });
  s.tip('p2', 10); s.tip('p1', 90);
  s.until('wahr'); s.fire();
  s.tip('p1', 10); s.tip('p2', 90, true); // p2 hat 150
  s.until('wahr');
  same(s.man('p2').gain, -50, 'Verlust 50');
  same([s.man('p2').total, s.pts.p2], [100, 100], 'Summe nach Verlust');
  const u = room(['p1', 'p2'], { own: own(10, 10), count: 5 });
  u.tip('p1', 11, true); u.tip('p2', 90);
  u.until('wahr');
  same(u.man('p1').gain, 200, 'Nächster mit Joker');

  const off = room(['p1'], { joker: 'aus' });
  ok(off.view().joker === 'aus', 'abgeschaltet');
  off.tip('p1', 1, true);
  off.until('wahr');
  ok(off.view().people[0].joker === false && off.view().people[0].total >= 0, 'kein Joker wenn aus');
}
{ // Geheimhaltung in jeder Phase, Zuschauer
  const r = room(['p1', 'p2', 'p3'], { own: own('918273 km', 5), count: 5 });
  const secret = (list, msg) => { for (const id of ['p1', 'p2', 'p3', 'zz', undefined]) {
    const s = JSON.stringify(r.run.view(id));
    for (const [owner, v] of list) if (owner !== id) ok(!s.includes(String(v)), `${msg}: ${v} sichtbar für ${id}`);
  } };
  secret([['', 918273]], 'Start');
  r.tip('p1', 700001, true); r.tip('p2', 800002);
  secret([['', 918273], ['p1', 700001], ['p2', 800002]], 'frage');
  for (const id of ['p2', 'p3', 'zz']) ok(r.view(id).people.every(p => p.joker === false && p.guess === null), 'Joker geheim');
  r.tip('p3', 900003);
  secret([['', 918273], ['p1', 700001], ['p2', 800002], ['p3', 900003]], 'auf 0');
  ok(r.view('p2').people[0].joker === false, 'Joker vor dem Aufklappen geheim');
  r.fire();
  secret([['', 918273], ['p2', 800002], ['p3', 900003]], 'auf 1');
  ok(r.view('p2').people[0].joker === true && r.view('p2').people[1].joker === false, 'Joker nach dem Aufklappen');
  r.fire(); r.fire();
  secret([['', 918273]], 'auf alle offen');
  ok(r.view().people.every(p => !p.wild && !p.win && p.gain === 0 && p.total === 0), 'vor wahr nichts gewertet');
  r.fire();
  ok(r.view('zz').answer === 918273, 'Antwort in wahr');

  const z = r.view('zz');
  ok(z.watch && z.mine === null && z.joker === 'aus' && z.people.every(p => !p.me), 'Zuschauer');
  r.fire();
  const before = r.view().done;
  r.tip('zz', 5);
  ok(r.view().done === before && r.view('zz').mine === null, 'Zuschauer tippt nicht');
}
{ // Gehen und Kommen in jeder Phase
  const set = () => ({ own: own(10, 10, 10, 10, 10), count: 5 });
  let r = room(['p1', 'p2', 'p3'], set());
  r.tip('p1', 1); r.tip('p2', 2);
  r.changed(['p1', 'p2']); // der Letzte ohne Tipp geht
  ok(r.view().phase === 'auf', 'weiter, sobald alle da getippt haben');
  r = room(['p1', 'p2', 'p3'], set());
  r.tip('p1', 1); r.tip('p2', 2, true);
  r.changed(['p1', 'p3']);
  ok(r.view().phase === 'frage' && r.view().done === 1, 'Tipp fällt weg');
  r.changed(['p1', 'p2', 'p3', 'p4']);
  ok(r.view('p2').mine === null && r.view('p2').joker === 'frei' && r.view().all === 4, 'zurück: Joker noch da');
  r.changed([]);
  ok(r.view().phase === 'frage', 'leerer Raum wartet auf die Uhr');
  r.until('wahr');
  ok(r.view().phase === 'wahr', 'läuft allein weiter');
  // Während 'auf': jede Kombination aus Schritt und Person
  for (let at = 0; at <= 3; at++) for (const gone of ['p1', 'p2', 'p3']) {
    r = room(['p1', 'p2', 'p3'], set());
    r.tip('p1', 1); r.tip('p2', 2); r.tip('p3', 3);
    for (let i = 0; i < at; i++) r.fire();
    const rest = r.ids.filter(id => id !== gone);
    r.changed(rest);
    let v = r.view(rest[0]);
    ok(v.steps === 2 && v.step <= 2 && v.left <= v.total && v.left >= 0, `gegangen ${gone} bei ${at}: ${v.step}/${v.steps} ${v.left}/${v.total}`);
    ok(v.people.filter(p => p.open).length === v.step, 'Karten passen zum Schritt');
    r.until('wahr');
    v = r.view(rest[0]);
    ok(v.phase === 'wahr' && v.people.length === 2 && v.people.filter(p => p.win).length === 1 && v.people.every(p => p.open), 'nach Weggang gewertet');
    ok(r.pts[gone] === undefined, 'Gegangene bekommen nichts');
  }
  r = room(['p1', 'p2'], set());
  r.tip('p1', 1); r.tip('p2', 2);
  r.fire();
  r.changed(['p9']);
  r.until('wahr');
  ok(r.view().phase === 'wahr' && r.view('p9').steps === 0, 'alle Tipper weg');
  r.changed(['p1', 'p9']);
  r.fire();
  ok(r.view().phase === 'frage', 'nächste Runde');
  r.changed(['p1', 'p9', 'p10']);
  r.tip('p10', 4);
  ok(r.view('p10').mine === 4, 'Neue spielen mit');
  r.until('wahr');
  r.changed([]);
  r.view();
  while (!r.done) r.fire();
}
{ // Böse Nachrichten, niemand tippt
  const r = room(['p1', 'p2']);
  const u = r.updates;
  for (const m of [null, undefined, 0, 'tipp', [], {}, { a: 'tipp' }, { a: 'x', n: 0, v: 1, x: false }]) r.run.act('p1', m);
  for (const v of [NaN, Infinity, -Infinity, 1e16, -1e16, '5', null, undefined, [5], {}, true]) r.tip('p1', v);
  for (const x of [undefined, 1, 'true', null]) r.run.act('p1', { a: 'tipp', n: 0, v: 1, x });
  for (const k of [1, -1, '0', null, 0.5]) r.tip('p1', 1, false, { n: k });
  r.tip('__proto__', 1); r.tip(undefined, 1); r.tip('p9', 1);
  ok(r.view().done === 0 && r.view().phase === 'frage' && r.updates === u, 'alles ignoriert');
  r.tip('p1', 1e15); r.tip('p2', -1e15);
  ok(r.view().phase === 'auf', 'Grenzen erlaubt');
  r.tip('p1', 1);
  r.until('wahr');
  ok(r.view().people[0].guess === 1e15, 'bleibt');

  const s = room(['p1', 'p2']);
  s.fire();
  const v = s.view();
  ok(v.phase === 'wahr' && typeof v.answer === 'number' && v.steps === 0 && v.people.every(p => !p.open && !p.win && !p.worst && p.gain === 0), 'niemand tippt: nur die Antwort');
  let rounds = 1;
  while (!s.done && rounds < 30) { s.fire(); if (s.view().phase === 'wahr') rounds++; }
  ok(s.done && Object.keys(s.pts).length === 0, 'läuft durch');
}
{ // Große Runde: Aufklappen bleibt im Rahmen
  const ids = Array.from({ length: 12 }, (_, i) => 'p' + (i + 1)), r = room(ids);
  ids.forEach((id, i) => r.tip(id, i));
  const start = now;
  r.until('wahr');
  ok(now - start <= 9100, '12 Spieler: ' + (now - start));
}
{ // Testspieler
  const bots = ['b1', 'b2', 'b3'];
  const answers = [1989, -753, 1, 7, 0, 0.4, 7.5, -273.15, -18, 71, 100, 206, 40075, 3333360, 1e15, -5000];
  const units = [a => a === 1989 || a === -753 ? 'Jahr' : a < -10 ? '°C' : a === 71 ? 'Prozent' : 'm'];
  const sample = new Map(answers.map(a => [a, []]));
  for (let i = 0; i < 300; i++) for (const a of answers) {
    const r = room(bots, { own: `B${i} ${a} = ${a} ${units[0](a)}`, count: 5, time: 15 });
    for (const id of bots) {
      const t = r.run.botTip(id);
      same(r.run.botTip(id), t, 'je Frage fest');
      if (!(Number.isFinite(t.v) && Math.abs(t.v) <= 1e15 && typeof t.x === 'boolean' && t.wait >= 2500 && t.wait <= 9000)) ok(false, 'Bot ' + JSON.stringify(t) + ' bei ' + a);
      sample.get(a).push(t.v);
    }
  }
  for (const [a, list] of sample) {
    const sorted = [...list].sort((x, y) => x - y), mid = sorted[list.length >> 1];
    ok(Math.abs(mid - a) <= Math.max(Math.abs(a) * 0.15, a === 1989 ? 4 : a === -753 ? 60 : a === -18 ? 3 : a === 0 ? 1 : 0.5), `Mitte bei ${a}: ${mid}`);
    ok(new Set(list).size > 3, 'Streuung bei ' + a);
    if (a > 0) ok(sorted[0] > 0, `nicht negativ bei ${a}: ${sorted[0]}`);
    if (a === 1989) ok(sorted.at(-1) <= 2026 && sorted[0] > 1850 && list.every(Number.isInteger), `Jahre: ${sorted[0]} bis ${sorted.at(-1)}`);
    if (a === 71) ok(sorted.at(-1) <= 100, 'Prozent höchstens 100');
    if (a === 206) ok(list.every(Number.isInteger) && list.filter(v => Math.abs(v - a) <= 10).length > 30 && list.some(v => v > 400 || v < 100), 'mal nah, mal weit');
  }
  const r = room(['p1', ...bots], { count: 5 });
  ok(r.run.botTip('zz').v === null, 'kein Bot-Tipp für Fremde');
  ok(!JSON.stringify(r.view()).includes('wait'), 'nicht in der view');
  let jokers = 0;
  while (!r.done) {
    for (const id of bots) { const t = r.run.botTip(id); jokers += t.x; r.tip(id, t.v, t.x); }
    r.tip('p1', 1);
    ok(r.run.botTip('b1').v === null, 'nach der Frage kein Tipp');
    r.until('wahr'); r.fire();
  }
  ok(jokers <= 3, 'jeder Bot höchstens ein Joker: ' + jokers);
}

console.log(process.exitCode ? `${n} Prüfungen, es gab Fehler` : `${n} Prüfungen, alles in Ordnung`);
