// Schlechte Antwort gewinnt: Texte, Paarungen, Punkte, Ausfälle, Geheimhaltung, Kommen und Gehen, böse Nachrichten.
// Mit nachgebautem ctx und eigener Uhr, dauert Sekunden.
const { TOPICS, PROMPTS, BOT_ANTWORTEN, botAntwort, parseOwn } = await import('../js/schlecht/prompts.js');
const { create } = await import('../js/schlecht/regeln.js');
let now = 0, n = 0;
const ok = (c, msg) => { n++; if (!c) { console.error('FEHLER:', msg); process.exitCode = 1; } };
const same = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`);
const ids = k => Array.from({ length: k }, (_, i) => 'p' + (i + 1));
const any = list => list[Math.floor(Math.random() * list.length)];

function room(k = 4, set = {}) {
  const r = { ids: ids(k), pts: {}, done: 0, timer: null, updates: 0 };
  r.run = create({
    hostId: 'p1', online: () => [...r.ids], isOnline: id => r.ids.includes(id), isBot: () => false, name: id => 'N' + id, fig: () => null,
    score: (id, x) => { r.pts[id] = (r.pts[id] ?? 0) + x; },
    phase: (ms, fn) => { r.timer = ms ? { at: now + ms, fn } : null; }, left: () => r.timer ? Math.max(0, r.timer.at - now) : 0,
    update() { r.updates++; }, finish: () => { r.done++; r.timer = null; },
  }, { rounds: 3, time: 60, own: '', topics: TOPICS.map(t => t[0]), ...set });
  r.view = (id = 'p1') => r.run.view(id);
  r.fire = () => { const t = r.timer; ok(t, 'kein Zeitgeber läuft'); if (!t) { r.done++; return; } now = t.at; r.timer = null; t.fn(); };
  r.until = phase => { for (let i = 0; i < 200 && !r.done && r.view().phase !== phase; i++) r.fire(); };
  r.changed = list => { r.ids = list; r.run.changed(); };
  r.answer = (id, t, i) => {
    const v = r.view(id);
    for (const task of v.tasks) if (i === undefined || task.i === i) r.run.act(id, { a: 'antwort', r: v.round, i: task.i, t: t ?? `Text-${id}-${task.i}` });
  };
  r.writeAll = () => { for (const id of [...r.ids]) if (r.view().phase === 'schreiben') r.answer(id); };
  r.vote = (id, side, more = {}) => { const v = r.view(id); r.run.act(id, { a: 'stimme', r: v.round, d: v.at, s: side, ...more }); };
  // Wer steht im laufenden Duell?
  r.duelists = () => r.ids.filter(id => r.view(id).mine);
  return r;
}

{ // Texte
  same(TOPICS.map(t => t[0]), ['alltag', 'gaming', 'arbeit', 'keller'], 'Themen');
  ok(PROMPTS.length >= 80, 'mindestens 80 Fragen, sind ' + PROMPTS.length);
  for (const [id, name] of TOPICS) ok(PROMPTS.filter(p => p[0] === id).length >= 20, 'zu wenig in ' + name);
  ok(new Set(PROMPTS.map(p => p[1])).size === PROMPTS.length, 'doppelte Frage');
  for (const [t, q] of PROMPTS) ok(TOPICS.some(x => x[0] === t) && q.length >= 5 && q.length <= 110 && q === q.trim(), 'Frage: ' + q);
  ok(BOT_ANTWORTEN.length >= 120, 'mindestens 120 Antworten, sind ' + BOT_ANTWORTEN.length);
  ok(new Set(BOT_ANTWORTEN).size === BOT_ANTWORTEN.length, 'doppelte Antwort');
  for (const a of BOT_ANTWORTEN) ok(a.length >= 1 && a.length <= 80 && a === a.trim(), 'Antwort: ' + a);
  const run = Array.from({ length: 20 }, () => botAntwort('Der schlechteste Name für ein Haustier?'));
  ok(new Set(run).size === 20, 'Bot wiederholt sich nicht');
  for (const [, q] of PROMPTS) ok(BOT_ANTWORTEN.includes(botAntwort(q)), 'botAntwort ' + q);
  for (const q of ['', undefined, null]) ok(typeof botAntwort(q) === 'string', 'botAntwort kaputt');
  for (let i = 0; i < 500; i++) ok(botAntwort('Die schlechteste Ausrede?'), 'Vorrat leer');
  same(parseOwn('Erste Frage?\n\n  Zweite   Frage? \r\nabc\nErste Frage?\n' + 'x'.repeat(121)), ['Erste Frage?', 'Zweite Frage?'], 'parseOwn');
  same(parseOwn('x'.repeat(120)).length, 1, '120 erlaubt');
  for (const t of [null, undefined, 5, {}, [], '']) same(parseOwn(t), [], 'parseOwn kaputt');
}
{ // Paarungen für 3 bis 12 Spieler über viele Spiele
  for (let k = 3; k <= 12; k++) {
    const twice = {}, partners = new Set();
    let repeats = 0;
    for (let game = 0; game < 8; game++) {
      const r = room(k, { rounds: 5 }), seenQ = new Set(), count = {};
      let before = new Set();
      while (!r.done) {
        const tasks = r.ids.map(id => r.view(id).tasks), duels = {};
        r.ids.forEach((id, p) => {
          ok(tasks[p].length >= 1 && tasks[p].length <= 2, `${k}: ${tasks[p].length} Aufgaben`);
          if (tasks[p].length === 2) count[id] = (count[id] ?? 0) + 1;
          for (const t of tasks[p]) (duels[t.i] ??= { q: t.q, ids: [] }).ids.push(id);
        });
        const list = Object.values(duels), keys = list.map(d => d.ids.join(' '));
        ok(list.length === Math.ceil(k / 2), `${k}: ${list.length} Duelle`);
        ok(list.every(d => d.ids.length === 2 && d.ids[0] !== d.ids[1]), `${k}: immer zwei verschiedene`);
        ok(new Set(keys).size === keys.length, `${k}: Paar doppelt in der Runde`);
        ok(tasks.filter(t => t.length === 2).length === k % 2, `${k}: Doppelschreiber`);
        for (const d of list) { ok(!seenQ.has(d.q), 'Frage wiederholt'); seenQ.add(d.q); }
        if (k > 4) repeats += keys.filter(x => before.has(x)).length;
        before = new Set(keys);
        keys.forEach(x => partners.add(x));
        r.writeAll();
        r.until('schreiben');
      }
      if (k % 2) ok(Math.max(...Object.values(count)) === 1 || k < 5, `${k}: Doppelschreiber wechselt ${JSON.stringify(count)}`);
      if (k === 3) ok(Object.keys(count).length === 3 && Math.max(...Object.values(count)) === 2, 'drei: reihum ' + JSON.stringify(count));
    }
    ok(repeats === 0, `${k}: ${repeats} Paare direkt wiederholt`);
    ok(partners.size >= 0.9 * k * (k - 1) / 2, `${k}: nur ${partners.size} verschiedene Paare`);
  }
}
{ // Fragen: eigene zuerst, Themenwahl, kaputte Einstellungen
  const r = room(4, { own: 'Eigene Eins?\nEigene Zwei?\nEigene Drei?', topics: ['gaming'], rounds: 2 });
  const pool = new Set(PROMPTS.filter(p => p[0] === 'gaming').map(p => p[1])), qs = [];
  while (!r.done) { r.ids.forEach(id => r.view(id).tasks.forEach(t => qs.push(t.q))); r.writeAll(); r.until('schreiben'); }
  const uniq = [...new Set(qs)];
  same(uniq.filter(q => q.startsWith('Eigene')).sort(), ['Eigene Drei?', 'Eigene Eins?', 'Eigene Zwei?'], 'alle eigenen');
  ok(uniq.length === 4 && uniq.filter(q => pool.has(q)).length === 1, 'Rest aus dem gewählten Thema');
  for (const set of [{ rounds: 'x', time: null, topics: null, own: 7 }, { topics: ['quatsch'] }]) {
    const v = room(4, set).view();
    ok(v.of === 3 && v.total === 60000 && v.tasks[0].q.length > 4, 'kaputte Einstellungen');
  }
  for (let i = 0; i < 30; i++) ok(room(12, { topics: ['keller'] }).view().tasks[0].q, 'Vorrat leer');
}
{ // Ablauf, Punkte, Sweep
  const r = room(4, { rounds: 2 });
  let v = r.view();
  ok(v.phase === 'schreiben' && v.key === 'r0' && v.round === 0 && v.of === 2 && v.left === 60000 && v.duels === 0 && v.sides.length === 0 && v.q === '', 'Start');
  ok(v.all === 4 && v.done === 0 && v.people.every(p => !p.done && p.total === 0), 'Zähler');
  r.answer('p1', '  Zu   viel  ' + 'x'.repeat(100));
  v = r.view();
  ok(v.tasks[0].text.length === 80 && v.tasks[0].text.startsWith('Zu viel x') && v.done === 1 && v.people[0].done, 'gesäubert');
  r.answer('p1', 'anders');
  ok(r.view().tasks[0].text !== 'anders', 'fest');
  r.answer('p2'); r.answer('p3'); r.answer('p4');
  v = r.view();
  ok(v.phase === 'zeigen' && v.shown === 0 && v.at === 0 && v.duels === 2 && v.q && v.left === 4000 && v.total === 4000, 'zeigen');
  ok(v.sides.every(s => s.text === null && s.id === null), 'noch verdeckt');
  r.fire(); v = r.view();
  ok(v.shown === 1 && v.sides[0].text !== null && v.sides[1].text === null && v.left === 2800, 'links');
  r.fire(); ok(r.view().shown === 2 && r.view().left === 1500, 'rechts');
  r.fire(); v = r.view();
  ok(v.phase === 'wahl' && v.total === 20000 && v.left === 20000 && v.done === 0 && v.all === 2, 'wahl');
  const duo = r.duelists(), rest = r.ids.filter(id => !duo.includes(id));
  ok(duo.length === 2 && duo.every(id => !r.view(id).can) && rest.every(id => r.view(id).can), 'wer darf');
  r.vote(duo[0], 0);
  ok(r.view().done === 0, 'Duellanten wählen nicht');
  r.vote(rest[0], 1);
  v = r.view(rest[0]);
  ok(v.choice === 1 && !v.can && v.done === 1 && v.people.find(p => p.id === rest[0]).done, 'gewählt');
  r.vote(rest[0], 0);
  ok(r.view(rest[0]).choice === 1, 'nicht änderbar');
  r.vote(rest[1], 1);
  v = r.view(rest[0]);
  ok(v.phase === 'aufloesung' && v.total === 7000 && v.sweep && !v.walkover, 'Sweep');
  same(v.sides.map(s => [s.votes, s.percent, s.win, s.gain]), [[0, 0, false, 0], [2, 100, true, 250]], 'Sweep-Punkte');
  same(v.voters, rest.map(id => ({ id, name: 'N' + id, side: 1 })), 'voters');
  const winner = v.sides[1].id;
  ok(r.pts[winner] === 250 && v.people.find(p => p.id === winner).total === 250 && r.view(winner).sides[1].me && duo.includes(winner), 'gutgeschrieben');
  r.fire(); v = r.view();
  ok(v.phase === 'zeigen' && v.at === 1 && !v.sweep && v.voters.length === 0 && v.sides.every(s => !s.win && !s.gain && !s.votes), 'zweites Duell');
  r.until('wahl');
  r.ids.filter(id => !r.duelists().includes(id)).forEach((id, i) => r.vote(id, i % 2));
  v = r.view();
  same(v.sides.map(s => [s.votes, s.percent, s.win, s.gain]), [[1, 50, false, 50], [1, 50, false, 50]], 'Gleichstand');
  r.fire();
  v = r.view();
  ok(v.phase === 'schreiben' && v.key === 'r1' && v.tasks.every(t => t.text === null) && v.at === 0 && v.duels === 0, 'Runde 2');
  ok(v.people.reduce((a, p) => a + p.total, 0) === 350, 'Summe bleibt');
  r.writeAll(); r.until('wahl'); r.fire(); // niemand wählt
  v = r.view();
  same(v.sides.map(s => [s.percent, s.win, s.gain]), [[0, false, 0], [0, false, 0]], 'keine Stimme');
  r.until('schreiben');
  ok(r.done === 1, 'fertig nach zwei Runden');
}
{ // Mehrheit ohne Sweep, eine Stimme allein ist kein Sweep
  const r = room(5);
  r.writeAll(); r.until('wahl');
  const rest = r.ids.filter(id => !r.duelists().includes(id));
  r.vote(rest[0], 0); r.vote(rest[1], 0); r.vote(rest[2], 1);
  same(r.view().sides.map(s => [s.percent, s.gain]), [[67, 117], [33, 33]], 'Mehrheit');
  ok(!r.view().sweep, 'kein Sweep');
  const s = room(3);
  s.writeAll(); s.until('wahl');
  s.vote(s.ids.find(id => !s.duelists().includes(id)), 0);
  same(s.view().sides.map(x => x.gain), [150, 0], 'eine Stimme: 100 + 50');
  ok(!s.view().sweep, 'eine Stimme ist kein Sweep');
}
{ // Kampflos und ausgefallen
  const r = room(4, { rounds: 2 });
  const lazy = 'p1', i = r.view(lazy).tasks[0].i;
  r.ids.filter(id => id !== lazy).forEach(id => r.answer(id));
  r.fire();
  let walk;
  for (let k = 0; k < 2; k++) {
    r.until('aufloesung');
    let v = r.view(lazy);
    if (!v.walkover) { r.fire(); continue; }
    walk = v;
    r.fire();
  }
  ok(walk, 'kampflos ' + i);
  same(walk.sides.map(s => s.gain).sort(), [0, 100], 'kampflos 100');
  ok(walk.shown === 2 && walk.sides.some(s => s.text === '') && walk.sides.find(s => s.win).text && walk.voters.length === 0 && !walk.sweep, 'kampflos Ansicht');
  const s = room(4, { rounds: 2 });
  s.fire(); // niemand schreibt
  ok(s.view().phase === 'schreiben' && s.view().round === 1 && Object.keys(s.pts).length === 0, 'alle Duelle fallen aus');
  s.fire();
  ok(s.done === 1, 'fertig');
}
{ // Gehen und Kommen an heiklen Stellen
  let r = room(4);
  r.changed(['p1', 'p2', 'p3']);
  r.answer('p1'); r.answer('p2'); r.answer('p3');
  ok(r.view().phase !== 'schreiben', 'Weggegangene halten nicht auf');

  r = room(4); // Beide im Duell gehen während der Wahl
  r.writeAll(); r.until('wahl');
  const duo = r.duelists(), rest = r.ids.filter(id => !duo.includes(id));
  r.changed(rest);
  r.vote(rest[0], 0); r.vote(rest[1], 0);
  ok(r.view(rest[0]).phase === 'aufloesung' && r.view(rest[0]).sweep, 'Duell ohne die beiden');

  r = room(4); // Wähler gehen
  r.writeAll(); r.until('wahl');
  r.changed(r.duelists());
  ok(r.view(r.ids[0]).phase === 'aufloesung', 'keine Wähler mehr');

  r = room(3); // nur noch zwei: Duell ohne Wahl
  r.writeAll();
  r.changed(r.duelists());
  r.until('aufloesung');
  ok(r.view(r.ids[0]).sides.every(s => !s.gain), 'ohne Wähler keine Punkte');

  r = room(4); // Neuer steigt ein
  r.changed(ids(5));
  let v = r.view('p5');
  ok(!v.watch && v.tasks.length === 0 && v.all === 4, 'neu: keine Aufgabe');
  ids(4).forEach(id => r.answer(id));
  r.until('wahl');
  ok(r.view('p5').can, 'neu darf wählen');
  r.until('schreiben');
  ok(r.view('p5').tasks.length >= 1, 'ab nächster Runde dabei');

  for (const left of [[], ['p1']]) { // nur einer oder niemand
    r = room(4);
    r.changed(left);
    for (let k = 0; k < 40 && !r.done; k++) r.fire();
    ok(r.done === 1, 'endet mit ' + left.length);
  }
  r = room(1); // Start allein: nicht sofort beenden, nicht abstürzen
  r.changed(['p1']);
  ok(!r.done && r.view().tasks.length === 0, 'allein wartet');
  r.fire();
  ok(r.done === 1, 'dann Ende');
}
{ // Geheimhaltung in jeder Phase, Zuschauer
  for (const k of [3, 6, 7]) {
    const r = room(k, { rounds: 2 });
    let checks = 0;
    const look = () => {
      const v0 = r.view();
      for (const id of [...r.ids, 'zz', undefined]) {
        const v = r.run.view(id), s = JSON.stringify(v);
        const own = v.tasks.map(t => t.text);
        const open = v.sides.map(x => x.text);
        for (const t of s.match(/Text-p\d+-\d+/g) ?? []) ok(own.includes(t) || open.includes(t), `fremder Text ${t} für ${id} in ${v.phase}`);
        if (v.phase !== 'aufloesung') {
          ok(v.sides.every(x => x.id === null && x.name === null && !x.me && !x.win && !x.gain && !x.votes && !x.percent), 'Urheber geheim in ' + v.phase);
          ok(v.voters.length === 0 && !v.sweep && !v.walkover, 'Stimmen geheim');
          // außer im eigenen Text darf kein Autorenkürzel auftauchen
          const bare = JSON.stringify({ ...v, people: null, sides: null, tasks: null });
          ok(!/p\d/.test(bare), 'Kennung in ' + v.phase + ': ' + bare);
        }
        checks++;
      }
      const z = r.view('zz');
      ok(z.watch && !z.mine && !z.can && z.choice === null && z.tasks.length === 0 && z.people.every(p => !p.me), 'Zuschauer');
      return v0;
    };
    while (!r.done) {
      const v = look();
      if (v.phase === 'schreiben') { for (const id of r.ids) { r.answer(id); if (r.view().phase === 'schreiben') look(); else break; } }
      else if (v.phase === 'wahl') {
        r.vote('zz', 0);
        for (const id of r.ids) { if (r.view().phase !== 'wahl') break; look(); r.vote(id, 0); }
      } else r.fire();
    }
    ok(checks > 50, 'geprüft');
  }
}
{ // Böse Nachrichten
  const r = room(4);
  const u = r.updates, i = r.view().tasks[0].i;
  for (const m of [null, undefined, 0, 'antwort', [], {}, { a: 'antwort' }, { a: 'x', r: 0, i, t: 'a' }]) r.run.act('p1', m);
  for (const t of [undefined, null, 5, {}, ['a'], '', '   ']) r.run.act('p1', { a: 'antwort', r: 0, i, t });
  for (const bad of [-1, 2, 99, 0.5, '0', null, '__proto__', 'length']) r.run.act('p1', { a: 'antwort', r: 0, i: bad, t: 'a' });
  for (const round of [1, -1, '0', null]) r.run.act('p1', { a: 'antwort', r: round, i, t: 'a' });
  r.run.act('zz', { a: 'antwort', r: 0, i, t: 'a' });
  r.run.act('p1', { a: 'antwort', r: 0, i: 1 - i, t: 'fremdes Duell' });
  r.run.act('p1', { a: 'stimme', r: 0, d: 0, s: 0 });
  ok(r.updates === u && r.view().done === 0 && r.view().phase === 'schreiben', 'alles ignoriert');
  r.writeAll(); r.until('wahl');
  const w = r.ids.find(id => !r.duelists().includes(id)), x = r.updates;
  for (const s of [2, -1, '0', null, undefined, true]) r.vote(w, s);
  for (const d of [1, '0', null]) r.vote(w, 0, { d });
  r.vote(w, 0, { r: 1 }); r.vote('zz', 0); r.vote('__proto__', 0);
  r.answer(w, 'spät');
  ok(r.updates === x && r.view().done === 0, 'Stimmen ignoriert');
}
{ // Zufallsspiel: Kommen, Gehen und Unsinn in jeder Phase
  for (let game = 0; game < 400; game++) {
    const all = ids(12), r = room(3 + (game % 10), { rounds: any([2, 3, 5]) });
    let steps = 0;
    try {
      while (!r.done && steps++ < 600) {
        const dice = Math.random(), id = any(all), v = r.run.view(id);
        if (dice < 0.04) r.changed(r.ids.includes(id) ? r.ids.filter(x => x !== id) : all.filter(x => x === id || r.ids.includes(x)));
        else if (dice < 0.042) r.changed([]);
        else if (dice < 0.05) r.changed(all.slice(0, 3 + Math.floor(Math.random() * 10)));
        else if (dice < 0.6) r.answer(id);
        else if (dice < 0.85) r.vote(id, any([0, 1]));
        else r.fire();
        if (r.done) break;
        const w = r.view(id);
        ok(w.done <= w.all && w.left >= 0 && w.left <= w.total && w.at >= 0 && (w.phase === 'schreiben' || w.sides.length === 2), 'Ansicht stimmig ' + JSON.stringify(w));
        if (w.phase === 'wahl') ok(w.all > 0 && w.done < w.all, 'Wahl hängt nicht');
      }
      while (!r.done && steps++ < 1000) r.fire();
      ok(r.done === 1, 'Spiel endet: ' + r.done);
    } catch (e) { ok(false, 'Absturz ' + e.stack); }
    if (process.exitCode) break;
  }
}

console.log(process.exitCode ? `${n} Prüfungen, es gab Fehler` : `${n} Prüfungen, alles in Ordnung`);
