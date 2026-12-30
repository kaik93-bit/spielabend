// Schlechte Antwort gewinnt im Raum: echter Gastgeber, Testspieler und Gäste über nachgebaute Verbindungen. Simulierte Uhr, läuft in Sekunden.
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
const { text } = await import('../js/util.js');
const { GAMES } = await import('../js/games/index.js');
const { default: def } = await import('../js/games/schlecht.js');
if (!GAMES.some(g => g.id === 'schlecht')) GAMES.push(def); // vor dem ersten Gastgeber, der liest GAMES beim Start
const { bot } = await import('../js/schlecht/bots.js');

// ---- Testspieler für sich: Zeiten und genau einmal ----
{
  const memory = () => { const done = new Set(); return { once: k => !done.has(k) && !!done.add(k) }; };
  // Alle 100 ms fragen; liefert [Zeitpunkt, Nachricht]
  const run = (view, mem, ms, from = 0) => {
    const out = [];
    for (let age = from; age <= from + ms; age += 100) for (const m of bot(view, mem, age)) out.push([age - from, m]);
    return out;
  };
  for (let n = 0; n < 200; n++) {
    const total = [30000, 45000, 60000][n % 3], mem = memory();
    const tasks = [{ i: 0, q: 'Frage eins?', text: null }, { i: 1, q: 'Frage zwei?', text: null }].slice(0, 1 + n % 2);
    const view = { phase: 'schreiben', at: 0, round: 1, total, watch: false, tasks };
    const sent = [];
    for (let age = 0; age <= total; age += 100) for (const m of bot(view, mem, age)) { sent.push([age, m]); tasks.find(t => t.i === m.i).text = m.t; }
    check(sent.length === tasks.length, 'Testspieler schreibt nicht genau einmal je Aufgabe');
    check(sent.every(([age, m]) => age >= 4000 && age <= total * 0.7 + 100 && m.a === 'antwort' && m.r === 1 && text(m.t, 80)), 'Testspieler schreibt zur falschen Zeit oder Unsinn');
    check(sent.length < 2 || (sent[0][0] < sent[1][0] && sent[0][1].i !== sent[1][1].i), 'Zwei Antworten nicht nacheinander');
    // Dieselbe Merkhilfe für die ganze Runde: je Duell neu warten
    for (const at of [0, 1, 2]) {
      const votes = run({ phase: 'wahl', at, round: 1, watch: false, can: true, choice: null }, mem, 15000, 30000 + at * 30000);
      check(votes.length === 1 && votes[0][0] >= 2000 && votes[0][0] <= 8100 && votes[0][1].d === at && [0, 1].includes(votes[0][1].s), 'Testspieler stimmt falsch ab: ' + JSON.stringify(votes));
    }
    check(!run({ phase: 'wahl', at: 3, round: 1, watch: false, can: false, choice: null }, mem, 15000).length, 'Abstimmung ohne Recht');
    check(!run({ ...view, watch: true, tasks: [{ i: 0, q: 'x', text: null }] }, memory(), total).length, 'Zuschauender Testspieler handelt');
  }
}

// ---- Raum ----
let R; // der laufende Raum
const OWN_Q = /Eigenfrage/;
function room({ guests, bots, settings = {} }) {
  R = { conns: [], answers: new Map(), questions: new Map(), votes: new Map(), results: new Map(), totals: {}, teams: new Map(), game: null, state: null, seen: new Set(), loose: new Set() };
  const r = R;
  r.h = new Host({ code: 'ABCDE', name: 'Ich', fig: { c: 1 }, onState: s => { r.state = s; audit(r, 'p1', s); }, onEvent() {}, onOpen() {}, onFail() { check(false, 'Raum'); } });
  r.host = { name: 'Ich', act: m => r.h.act('p1', m), view: () => r.state.game?.view, id: () => 'p1' };
  r.conns = guests.map(n => guest(n));
  if (bots) {
    r.h.act('p1', { room: 'bots' });
    r.h.players.filter(p => p.bot).slice(bots).forEach(p => r.h.act('p1', { room: 'kick', id: p.id }));
  }
  r.h.act('p1', { room: 'pick', id: 'schlecht' });
  for (const [key, value] of Object.entries(settings)) r.h.act('p1', { room: 'set', key, value });
  return r;
}
function guest(name) {
  const r = R;
  const conn = { open: true, inbox: [], name, send(s) { const m = JSON.parse(s); this.inbox.push(m); if (m.t === 'state') { this.state = m.state; audit(r, m.state.you, m.state); } }, close() {} };
  const token = 'token-' + name;
  r.h.receive(conn, { t: 'hello', token, name, fig: { c: 2 }, stats: { me: [...name].map(c => c.charCodeAt(0).toString(16)).join('').padEnd(16, '0').slice(0, 16), list: {} } });
  conn.act = m => r.h.receive(conn, { t: 'act', m });
  conn.id = () => conn.state.you;
  conn.view = () => conn.state.game?.view;
  return conn;
}
const all = () => [R.host, ...R.conns];
const key = (round, at) => `${round}/${at}`;

// Mithören, was der Gastgeber annimmt. Jede Antwort bekommt eine eindeutige Kennung, damit man Lecks sieht.
function listen(r) {
  const run = r.h.game.run;
  if (run.heard) return;
  run.heard = true;
  const act = run.act.bind(run);
  run.act = (pid, m) => {
    const v = run.view(pid);
    if (m?.a === 'antwort' && m.r === v.round && typeof m.t === 'string' && m.t.trim()) {
      const task = v.tasks.find(t => t.i === m.i && t.text == null);
      if (task) {
        const t = text(`~${pid}.${v.round}.${m.i}~ ${m.t}`, 80);
        const list = r.answers.get(v.round) ?? [];
        r.answers.set(v.round, [...list, { pid, q: task.q, t }]);
        m = { ...m, t };
      }
    }
    if (m?.a === 'stimme' && v.phase === 'wahl' && v.can && m.r === v.round && m.d === v.at && (m.s === 0 || m.s === 1)) {
      const k = key(v.round, v.at);
      r.votes.set(k, { ...r.votes.get(k), [pid]: m.s });
    }
    act(pid, m);
  };
}

// Jede Ansicht, die irgendwer bekommt, wird geprüft
function audit(r, pid, s) {
  const v = s.game?.view;
  if (!v || !r.h.game?.run) return;
  if (r.game !== r.h.game) { // neues Spiel
    Object.assign(r, { game: r.h.game, answers: new Map(), questions: new Map(), votes: new Map(), results: new Map(), totals: {}, teams: new Map() });
  }
  listen(r);
  r.seen.add(v.phase);
  const sent = JSON.stringify(v), list = r.answers.get(v.round) ?? [];
  check(v.key === 'r' + v.round && v.watch === !v.people.some(p => p.id === pid), 'key oder watch falsch');
  check(v.people.every(p => p.me === (p.id === pid)), 'me falsch');
  const marks = def.marks(v) ?? {};

  if (v.phase === 'schreiben') {
    if (!r.teams.has(v.round)) r.teams.set(v.round, v.people.map(p => p.id));
    if (!r.questions.has(v.round)) r.questions.set(v.round, new Set(r.h.players.flatMap(p => r.h.game.run.view(p.id).tasks.map(t => t.q))));
    check(v.duels === 0 && v.q === '' && !v.mine && !v.can, 'schreiben verrät ein Duell');
    check(v.watch ? !v.tasks.length : v.tasks.length <= 2, 'Falsche Zahl von Aufgaben: ' + v.tasks.length);
    const mine = v.tasks.map(t => t.q);
    check([...r.questions.get(v.round)].every(q => mine.includes(q) || !sent.includes(JSON.stringify(q).slice(1, -1))), 'Fremde Frage sichtbar');
    check(list.every(a => a.pid === pid || !sent.includes(a.t)), 'Fremde Antwort in schreiben');
    check(same(Object.keys(marks).sort(), v.people.filter(p => p.done).map(p => p.id).sort()), 'marks in schreiben');
  } else check(v.tasks.length === 0, 'tasks außerhalb von schreiben');

  const pair = list.filter(a => a.q === v.q).map(a => a.pid);
  if (v.phase === 'zeigen' || v.phase === 'wahl') {
    check(v.sides.length === 2 && v.sides.every(x => x.id == null && !x.name && !x.me && !x.votes && !x.percent && !x.win && !x.gain), 'Seite verrät etwas: ' + JSON.stringify(v.sides));
    check(!v.voters.length && !v.sweep && !v.walkover, 'Auflösung zu früh');
    check(v.shown === (v.phase === 'wahl' ? 2 : v.shown) && v.sides.every((x, i) => i < v.shown ? typeof x.text === 'string' : x.text === null), 'Aufgedeckte Texte passen nicht zu shown');
    check(list.every(a => !sent.includes(a.t) || (a.q === v.q && v.sides.some((x, i) => i < v.shown && x.text === a.t))), 'Verdeckte Antwort sichtbar');
    check(v.mine === pair.includes(pid), 'mine falsch');
    const vote = r.votes.get(key(v.round, v.at))?.[pid] ?? null;
    check(v.choice === vote, 'Fremde oder falsche Stimme: ' + v.choice);
    check(v.can === (v.phase === 'wahl' && !v.mine && !v.watch && vote === null) || r.loose.has(pid), 'can falsch für ' + pid);
    check(v.phase !== 'zeigen' || !Object.keys(marks).length, 'marks in zeigen');
    if (v.phase === 'wahl') {
      check(same(Object.keys(marks).sort(), v.people.filter(p => p.done).map(p => p.id).sort()), 'marks in wahl');
      check(v.people.filter(p => p.done).every(p => p.id in (r.votes.get(key(v.round, v.at)) ?? {})), 'gewählt ohne Stimme');
    }
  }

  if (v.phase === 'aufloesung') {
    const k = key(v.round, v.at);
    const shared = JSON.stringify([v.q, v.duels, v.sides.map(({ me, ...x }) => x), v.voters.map(x => [x.id, x.side]), v.sweep, v.walkover]);
    if (!r.results.has(k)) {
      const votes = r.votes.get(k) ?? {}, n = Object.keys(votes).length;
      const count = [0, 1].map(i => Object.values(votes).filter(x => x === i).length);
      check(v.walkover === (pair.length === 1) && pair.length >= 1 && pair.length <= 2 && new Set(pair).size === pair.length, 'Duell falsch besetzt: ' + pair);
      check(same(v.voters.map(x => x.id).sort(), Object.keys(votes).sort()) && v.voters.every(x => votes[x.id] === x.side && !pair.includes(x.id)), 'Wählerliste falsch');
      v.sides.forEach((x, i) => {
        const a = list.find(a => a.q === v.q && a.pid === x.id);
        if (v.walkover) {
          check(a ? x.win && x.gain === 100 && x.text === a.t : !x.win && !x.gain && x.text === '', 'Kampflos falsch: ' + JSON.stringify(x));
          return;
        }
        const percent = n ? Math.round(count[i] / n * 100) : 0, win = count[i] > count[1 - i];
        const gain = percent + (win ? 50 : 0) + (n >= 2 && count[i] === n ? 100 : 0);
        check(a && x.text === a.t && x.votes === count[i] && x.percent === percent && x.win === win && x.gain === gain, `Wertung falsch: ${JSON.stringify(x)} erwartet ${gain}`);
      });
      check(v.sweep === (!v.walkover && n >= 2 && count.includes(n)), 'Sweep falsch');
      for (const x of v.sides) if (x.id && x.gain) r.totals[x.id] = (r.totals[x.id] ?? 0) + x.gain;
      r.results.set(k, { shared, round: v.round, q: v.q, ids: v.sides.map(x => x.id), walkover: v.walkover, sweep: v.sweep, tie: !v.sides.some(x => x.win) });
    } else check(r.results.get(k).shared === shared, 'Nicht alle sehen dasselbe Duell');
    check(v.sides.every(x => x.me === (x.id === pid)), 'me an der Seite falsch');
    for (const x of v.sides) if (x.id) check(same(marks[x.id], x.gain ? [`+${x.gain}`, 'delta'] : ['+0', 'delta zero']), 'marks in aufloesung');
  }
  for (const p of v.people) {
    check(p.total === (r.totals[p.id] ?? 0), `Gesamtpunkte falsch (${v.phase}): ${p.id} ${p.total} / ${r.totals[p.id] ?? 0}`);
    check(s.players.find(q => q.id === p.id)?.score === p.total, 'Spielerliste weicht ab');
  }
}

async function until(test, what, ms = 180000) {
  for (const end = now + ms; !test(); await wait(100)) if (now >= end) check(false, `Kommt nicht: ${what} (Phase ${R.host.view()?.phase})`);
}
const phase = p => until(() => R.host.view()?.phase === p, 'Phase ' + p);
const answer = (w, t) => w.view().tasks.filter(x => x.text == null).forEach(x => w.act({ a: 'antwort', r: w.view().round, i: x.i, t: t ?? `${w.name} meint etwas` }));
const vote = (w, s = 0) => { const v = w.view(); if (v?.can) w.act({ a: 'stimme', r: v.round, d: v.at, s }); };
// Die Menschen spielen von selbst: schreiben sofort, abstimmen je nach Duell einig oder geteilt
async function play(who = all, each = () => {}) {
  const start = now;
  while (!R.state.podium) {
    check(now - start < 3600e3, 'Spiel endet nicht');
    for (const [i, w] of who().entries()) {
      const v = w.view();
      if (!v || v.watch) continue;
      if (v.phase === 'schreiben') answer(w);
      if (v.phase === 'wahl') vote(w, v.at % 2 ? i % 2 : 0);
    }
    await each();
    await wait(250);
  }
}
// Paarungen, Fragen, Punkte und Podium eines ganzen Spiels
function finished(rounds, n) {
  const duels = [...R.results.values()];
  for (let round = 0; round < rounds; round++) {
    const team = R.teams.get(round), mine = duels.filter(d => d.round === round);
    check(team && mine.length === Math.ceil(team.length / 2), `Runde ${round + 1} mit ${n}: ${mine.length} Duelle`);
    const ids = mine.flatMap(d => d.ids);
    check(mine.every(d => d.ids[0] !== d.ids[1] && !d.walkover) && team.every(id => ids.includes(id)) && ids.length === 2 * mine.length, 'Nicht jeder hat ein Duell');
  }
  check(R.teams.size === rounds && new Set(duels.map(d => d.q)).size === duels.length, 'Rundenzahl falsch oder Frage doppelt');
  const list = R.state.podium.list;
  check(list.every(p => p.score === (R.totals[p.id] ?? 0) && p.score === R.state.players.find(q => q.id === p.id).score), 'Podium weicht ab');
  check(list.every((p, i, l) => !i || l[i - 1].score >= p.score), 'Podium falsch sortiert');
  for (const c of R.conns) {
    check(same(c.state.podium, R.state.podium), 'Gäste sehen ein anderes Podium');
    check(!JSON.stringify(c.inbox.filter(m => m.ev && m.ev.k !== 'ranks')).includes('~p'), 'Antworten in Ereignissen');
  }
  return duels;
}

// ---- Ganze Spiele ----
let sweeps = 0, ties = 0;
for (const { n, guests, bots, rounds, watch, join } of [
  { n: 3, guests: ['Anna'], bots: 1, rounds: 3 },
  { n: 4, guests: ['Anna', 'Ben'], bots: 1, rounds: 3, watch: true },
  { n: 5, guests: ['Anna'], bots: 3, rounds: 3, watch: true, join: true },
  { n: 12, guests: ['Anna', 'Ben', 'Cleo', 'Dora', 'Emil', 'Fritz', 'Gina', 'Hans'], bots: 3, rounds: 2 },
]) {
  room({ guests, bots, settings: { rounds, time: 30 } });
  await wait(10);
  check(R.state.players.length === n && R.state.picked === 'schlecht', `Raum mit ${n}`);
  R.h.act('p1', { room: 'start' }); await wait(10);
  const zora = watch ? guest('Zora') : null;
  await wait(10);
  let joined = false;
  await play(all, async () => {
    if (!zora || R.state.podium) return;
    const v = zora.view();
    if (!v) return;
    if (!joined) {
      check(v.watch && !v.can && !v.tasks.length, 'Zuschauer-Ansicht');
      zora.act({ a: 'antwort', r: v.round, i: 0, t: 'Zora mischt sich ein' });
      zora.act({ a: 'stimme', r: v.round, d: v.at, s: 1 });
      if (join && v.phase === 'aufloesung') {
        zora.act({ me: 'watch', on: false }); await wait(10);
        joined = true;
        check(!zora.view().watch && zora.view().people.some(p => p.me), 'Einstieg klappt nicht');
        R.conns.push(zora);
      }
    }
  });
  check(R.state.podium.list.length === n + (joined ? 1 : 0) && Boolean(join) === joined, 'Podium: falsche Zahl');
  const duels = finished(rounds, n);
  if (join) check(duels.some(d => d.round > 0 && d.ids.includes(zora.id())), 'Eingestiegene bekommt kein Duell');
  if (zora && !joined) check(!R.state.players.find(p => p.id === zora.id()).score, 'Zuschauer hat Punkte');
  sweeps += duels.filter(d => d.sweep).length;
  ties += duels.filter(d => d.tie).length;
  check(['schreiben', 'zeigen', 'wahl', 'aufloesung'].every(p => R.seen.has(p)), 'Phase fehlt');
  R.h.close();
}
check(sweeps > 0, 'Kein Keller-Sweep vorgekommen');

// ---- Eigene Fragen: lang, mehrzeilig, geheim ----
const OWN = Array.from({ length: 8 }, (_, i) => `Eigenfrage ${i}: Welcher Satz beendet jede Party im Partykeller sofort?`);
const own = OWN.join('\n');
room({ guests: ['Anna', 'Ben', 'Cleo'], settings: { rounds: 2, time: 30, own } });
await wait(10);
let [anna, ben, cleo] = R.conns;
check(own.length > 200 && R.state.settings.own === own, 'Lange Fragen oder Zeilenumbrüche gehen verloren');
check(anna.state.settings.own === true && !OWN_Q.test(JSON.stringify(anna.inbox)), 'Eigene Fragen gehen an Gäste');
anna.act({ room: 'set', key: 'rounds', value: 5 });
R.h.act('p1', { room: 'set', key: 'own', value: 'x'.repeat(5000) }); await wait(10);
check(R.state.settings.own.length === 1500 && R.state.settings.rounds === 2, 'Höchstlänge oder Gast darf einstellen');
for (const [k, value] of [['own', 7], ['rounds', 4], ['time', 5], ['topics', []], ['topics', ['quatsch']]]) R.h.act('p1', { room: 'set', key: k, value });
await wait(10);
check(R.state.settings.own.length === 1500 && R.state.settings.rounds === 2 && R.state.settings.time === 30 && R.state.settings.topics.length > 0, 'Unsinn als Einstellung angenommen');
R.h.act('p1', { room: 'set', key: 'own', value: own }); R.h.act('p1', { room: 'start' }); await wait(10);
check([...R.questions.get(0)].every(q => OWN.includes(q)), 'Eigene Fragen kommen nicht zuerst');
check(OWN.filter(q => JSON.stringify(anna.inbox).includes(q)).length === 1, 'Gast kennt mehr als seine eigene Frage');

// ---- Böse Nachrichten ----
const open = () => anna.view().tasks[0];
const i = open().i;
for (const bad of [null, 5, 'x', [], {}, { a: 'antwort' }, { a: 'antwort', r: 1, i, t: 'falsche Runde' }, { a: 'antwort', r: '0', i, t: 'Runde als Text' },
  { a: 'antwort', r: 0, i: 99, t: 'x' }, { a: 'antwort', r: 0, i: '__proto__', t: 'x' }, { a: 'antwort', r: 0, i: -1, t: 'x' }, { a: 'antwort', r: 0, i, t: 7 },
  { a: 'antwort', r: 0, i, t: ['x'] }, { a: 'antwort', r: 0, i, t: {} }, { a: 'antwort', r: 0, i, t: '   \n ' }, { a: 'antwort', r: 0, i, t: '' },
  { a: 'stimme', r: 0, d: 0, s: 0 }, { a: 'unbekannt', r: 0 }]) anna.act(bad);
// Fremde Aufgabe
for (let k = 0; k < 8; k++) if (k !== i) anna.act({ a: 'antwort', r: 0, i: k, t: 'fremd' });
await wait(10);
check(open().text === null && R.host.view().done === 0, 'Ungültige Antwort angenommen');
anna.act({ a: 'antwort', r: 0, i, t: '  viel \n zu    lang ' + 'y'.repeat(500) }); await wait(10);
const kept = open().text;
check(kept.length === 80 && !kept.includes('  ') && !kept.includes('\n'), 'Antwort nicht gesäubert oder gekürzt: ' + kept);
anna.act({ a: 'antwort', r: 0, i, t: 'zweiter Versuch' }); await wait(10);
check(open().text === kept, 'Antwort lässt sich überschreiben');

// ---- Abbruch und Rückkehr beim Schreiben ----
const annaId = anna.id();
R.h.offline(anna); await wait(200);
const back = name => { const k = R.conns.findIndex(c => c.name === name); return R.conns[k] = guest(name); };
anna = back('Anna'); await wait(10);
check(anna.id() === annaId && open().text === kept, 'Rückkehr verliert die Antwort');
[R.host, ben, cleo].forEach(w => answer(w));
await phase('wahl');
// ---- Abbruch und Rückkehr beim Abstimmen, böse Stimmen ----
const voter = all().find(w => !w.view().mine), duelist = all().find(w => w.view().mine);
const d = voter.view().at;
for (const bad of [{ s: 2 }, { s: '0' }, { s: null }, {}, { s: 0, d: d + 1 }, { s: 0, r: 1 }, { s: 0, d: String(d) }]) voter.act({ a: 'stimme', r: 0, d, ...bad });
duelist.act({ a: 'stimme', r: 0, d, s: 0 });
await wait(10);
check(R.host.view().done === 0 && voter.view().choice === null && duelist.view().choice === null, 'Ungültige Stimme angenommen');
vote(voter, 1); await wait(10);
voter.act({ a: 'stimme', r: 0, d, s: 0 }); await wait(10);
check(voter.view().choice === 1 && voter.view().done === 1, 'Stimme lässt sich ändern');
if (voter !== R.host) {
  R.h.offline(voter); await wait(200);
  const again = back(voter.name); await wait(10);
  check(again.view().choice === 1 && !again.view().can, 'Rückkehr verliert die Stimme');
  [anna, ben, cleo] = R.conns;
}
await play();
finished(2, 4);
R.h.close();

// ---- Lange weg: kampflos, danach wiederkommen ----
room({ guests: ['Anna', 'Ben', 'Cleo'], settings: { rounds: 3, time: 30 } });
await wait(10);
R.h.act('p1', { room: 'start' }); await wait(10);
[anna, ben, cleo] = R.conns;
const gone = anna.id();
R.h.offline(anna);
R.conns = [ben, cleo];
[R.host, ben, cleo].forEach(w => answer(w));
await until(() => R.host.view().phase === 'aufloesung' && R.host.view().walkover, 'kampfloses Duell');
const w = R.host.view().sides.find(x => x.win);
check(w && w.gain === 100 && w.id !== gone, 'Kampflos gibt nicht 100');
await until(() => R.host.view().phase === 'schreiben' && R.host.view().round === 1, 'Runde 2 ohne Anna');
check(!R.host.view().people.some(p => p.id === gone), 'Getrennte bleiben Mitspieler');
anna = guest('Anna'); R.conns.push(anna); await wait(10);
check(anna.id() === gone && anna.view(), 'Rückkehr nach langer Trennung');
await play();
check(R.state.podium.list.length === 4 && R.state.podium.list.every(p => p.score === (R.totals[p.id] ?? 0)), 'Punkte nach Trennung falsch');
R.h.close();

// ---- Beenden mitten in jeder Phase, sofort neu: kein alter Zeitgeber feuert ----
room({ guests: ['Anna', 'Ben', 'Cleo'], settings: { rounds: 2, time: 30 } });
await wait(10000);
const idle = jobs.size;
const start = () => R.h.act('p1', { room: 'start' });
const stop = () => R.h.act('p1', { room: 'stop' });
for (const stopAt of ['schreiben', 'zeigen', 'wahl', 'aufloesung']) {
  start(); await wait(10);
  if (stopAt !== 'schreiben') {
    all().forEach(w => answer(w));
    await phase(stopAt);
    if (stopAt === 'aufloesung') check(R.seen.has('wahl'), 'Keine Wahl');
  }
  await wait(300);
  stop(); await wait(10);
  check(!R.state.game && !R.state.podium, `Beenden in ${stopAt} klappt nicht`);
  await wait(1000);
  check(jobs.size === idle, `Nach Beenden in ${stopAt} laufen noch Zeitgeber: ${jobs.size - idle}`);

  start(); await wait(10); stop(); await wait(10); start(); await wait(10);
  const v = R.host.view();
  check(v.round === 0 && v.phase === 'schreiben' && v.done === 0 && v.tasks.every(t => t.text === null) && v.people.every(p => !p.done && !p.total), 'Neustart nicht sauber');
  check(R.state.players.every(p => !p.score), 'Punkte nicht zurückgesetzt');
  await wait(29800);
  check(R.host.view().round === 0 && R.host.view().phase === 'schreiben', `Alter Zeitgeber aus ${stopAt} feuert`);
  await wait(400);
  check(!R.host.view() || R.host.view().phase !== 'schreiben' || R.host.view().round === 1, 'Zeit um, aber nichts passiert');
  check(R.state.players.every(p => !p.score), 'Punkte ohne Antworten');
  stop(); await wait(1000);
  check(jobs.size === idle, 'Zeitgeber übrig');
}
R.h.close();

console.log(`${checks} Prüfungen, alles in Ordnung (${sweeps} Sweeps, ${ties} Gleichstände)`);
process.exit(0);
