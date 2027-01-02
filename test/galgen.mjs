// Keller-Galgen: Wortpool, Umlaute, Regeln, Punkte, Joker, Geheimhaltung, Testspieler, Unsinn.
// Mit nachgebautem ctx und eigener Uhr, dauert Sekunden.
const { KATEGORIEN, WOERTER } = await import('../js/galgen/wordPool.js');
const { create } = await import('../js/galgen/regeln.js');
const { bot } = await import('../js/galgen/bots.js');
const { gefragt } = await import('../js/gefragt.js');
const { eingabe, gross, istBuchstabe, pruefeWort, taste, tasten } = await import('../js/galgen/buchstaben.js');
let now = 0, n = 0;
const ok = (c, msg) => { n++; if (!c) { console.error('FEHLER:', msg); process.exitCode = 1; } };
const same = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`);
const ids = k => Array.from({ length: k }, (_, i) => 'p' + (i + 1));
const any = list => list[Math.floor(Math.random() * list.length)];
const ALL = KATEGORIEN.map(k => k[0]);

function room(k = 3, set = {}, bots = []) {
  const r = { ids: ids(k), pts: {}, done: 0, timer: null };
  r.run = create({
    online: () => [...r.ids], isOnline: id => r.ids.includes(id), isBot: id => bots.includes(id), name: id => 'N' + id,
    score: (id, x) => { r.pts[id] = (r.pts[id] ?? 0) + x; }, now: () => now,
    phase: (ms, fn) => { r.timer = ms ? { at: now + ms, fn } : null; }, left: () => r.timer ? Math.max(0, r.timer.at - now) : 0,
    update() {}, finish: () => { r.done++; r.timer = null; },
  }, { mode: 'koop', rounds: 3, time: 60, lives: 7, umlaut: 'basis', joker: 1, topics: ALL, ...set });
  r.view = (id = 'p1') => r.run.view(id);
  r.fire = () => { const t = r.timer; ok(t, 'kein Zeitgeber'); if (!t) { r.done++; return; } now = t.at; r.timer = null; t.fn(); };
  r.send = (id, m) => r.run.act(id, { r: r.view(id).round, ...m });
  r.tip = (id, l) => { now += 200; r.send(id, { a: 'rate', l }); };
  r.joker = (id, t) => r.send(id, { a: 'joker', t });
  r.changed = list => { r.ids = list; r.run.changed(); };
  r.next = () => { for (const id of [...r.ids]) r.send(id, { a: 'weiter' }); };
  return r;
}
// Im Meisterspiel bzw. nach reveal steht das Wort in der view. Sonst finden wir es über eine Kopie: Meister gibt es vor.
function meister(word, k = 3, set = {}, hint = 'Ein Hinweis') {
  const r = room(k, { mode: 'meister', ...set });
  r.send('p1', { a: 'wort', w: word, h: hint });
  return r;
}
// Im Duell und Koop kommt das Wort aus dem Pool: Math.random kurz festhalten, dann zieht fn genau dieses
function zwinge(word, fn) {
  const alle = WOERTER.filter(w => w[0] === WOERTER.find(x => x[1] === word)[0]), real = Math.random;
  gefragt('galgen').clear();
  Math.random = () => (alle.findIndex(w => w[1] === word) + 0.5) / alle.length;
  try { return fn(); } finally { Math.random = real; }
}
const mitWort = (word, k, set) => zwinge(word, () => room(k, { topics: [WOERTER.find(w => w[1] === word)[0]], ...set }));

// Das zuletzt gezogene Wort, seine Buchstaben und Tasten, die sicher danebengehen
const wort = () => gross([...gefragt('galgen')].at(-1));
const richtig = () => [...new Set([...wort()].filter(istBuchstabe).map(c => taste(c, 'basis')))];
const falsch = () => tasten('basis').filter(l => !richtig().includes(l));

{ // Wortpool
  ok(WOERTER.length >= 170, 'mindestens 170, sind ' + WOERTER.length);
  same(ALL, ['gaming', 'anime', 'getraenke', 'alltag', 'musik', 'filme', 'technik'], 'Kategorien');
  for (const k of ALL) ok(WOERTER.filter(w => w[0] === k).length >= 24, 'zu wenig in ' + k);
  const seen = new Set();
  for (const [k, w, h] of WOERTER) {
    const p = pruefeWort(w);
    ok(!p.fehler && p.wort === gross(w) && ALL.includes(k), `Wort ${w}: ${p.fehler}`);
    ok(/^[A-Za-zÄÖÜäöüß \-]+$/.test(w) && w === w.trim() && !/\d/.test(h), 'Zeichen ' + w);
    ok(h && h.length <= 60 && h === h.trim(), 'Hinweis ' + w);
    for (const t of w.toLowerCase().split(/[ -]/)) ok(t.length < 4 || !h.toLowerCase().includes(t), `Hinweis verrät ${w}: ${h}`);
    ok(!seen.has(p.wort), 'doppelt ' + w);
    seen.add(p.wort);
  }
  ok(WOERTER.filter(w => /[äöüÄÖÜ]/.test(w[1])).length >= 25, 'Umlaute');
  ok(WOERTER.filter(w => w[1].includes('ß')).length >= 6, 'ß');
}
{ // Normalisierung
  same(['a', 'ä', 'Ö', 'ü', 'ß', 'é', '1', 'ab', '', null, 5].map(k => eingabe(k, 'basis')), ['A', 'A', 'O', 'U', 'S', 'E', '', '', '', '', ''], 'basis');
  same(['a', 'ä', 'ß'].map(k => eingabe(k, 'tasten')), ['A', 'Ä', 'ẞ'], 'tasten');
  ok(taste('Ä', 'basis') === 'A' && taste('Ä', 'tasten') === 'Ä' && tasten('basis').length === 26 && tasten('tasten').length === 30, 'taste');
}
{ // Umlaute im Spiel
  const r = meister('Süße Äpfel');
  r.tip('p2', 'S');
  let v = r.view('p2');
  same(v.slots.filter(s => s.c).map(s => [s.c, s.um]), [['S', null], ['ẞ', 'S'], [' ', null]], 'basis: S öffnet ß');
  r.tip('p2', 'ü');
  v = r.view('p2');
  ok(v.keys.U === 'hit' && v.slots[1].c === 'Ü' && v.slots[1].um === 'U', 'ü wird U');
  const s = meister('Süße Äpfel', 3, { umlaut: 'tasten' });
  s.tip('p2', 'S');
  ok(s.view('p2').slots.filter(x => x.c && !x.fix).length === 1, 'tasten: S öffnet kein ß');
  s.tip('p2', 'ß');
  ok(s.view('p2').keys['ẞ'] === 'hit' && s.view('p2').slots[2].c === 'ẞ' && s.view('p2').slots[2].um === null, 'ß eigene Taste');
}
{ // Koop: Punkte, Serie, Sperre, Ablauf
  const r = mitWort('Ohrwurm', 3, { rounds: 3, lives: 6 });
  let v = r.view();
  ok(v.phase === 'raten' && v.key === 'g0' && v.letters === 7 && v.cat === 'Musik' && v.hint === null && v.word === null && v.max === 6 && v.can && v.total === 60000, 'Start');
  ok(v.slots.every(s => s.c === null && !s.fix) && v.jokers === null && v.masterId === null, 'verdeckt');
  r.tip('p1', 'r'); // zweimal im Wort
  v = r.view();
  ok(v.keys.R === 'hit' && v.combo === 1 && v.last.ok && v.last.me && v.last.slots.length === 2 && v.last.lost === 0, 'Treffer');
  r.send('p1', { a: 'rate', l: 'O' });
  ok(!r.view().keys.O, '150 ms Sperre');
  r.tip('p2', 'R');
  ok(r.view().last.n === v.last.n, 'doppelt ignoriert');
  for (const l of ['X', 'Y', 'Q']) r.tip('p2', l);
  v = r.view();
  ok(v.misses === 3 && v.combo === 0 && v.hint === 'Geht dir nicht mehr aus dem Kopf' && v.last.lost === 1 && !v.last.me, 'Hinweis ab der Hälfte');
  for (const l of ['O', 'H', 'W', 'U', 'M']) r.tip('p2', l);
  v = r.view();
  ok(v.phase === 'reveal' && v.word === 'OHRWURM' && v.result.solved && v.result.by === 'p2' && v.result.win && v.streak === 1 && v.total === 7000, 'gelöst');
  // p1: 2 Felder, p2: 5 Felder; alle 40 + 5*3 + 10
  same([r.pts.p1, r.pts.p2, r.pts.p3], [75, 90, 65], 'Punkte');
  ok(v.people.find(p => p.id === 'p2').total === 90, 'total');
  r.send('p1', { a: 'weiter' });
  r.send('p2', { a: 'weiter' });
  ok(r.view().phase === 'reveal' && r.view().people[0].ready, 'wartet auf alle');
  r.send('p3', { a: 'weiter' });
  ok(r.view().round === 1 && r.view().phase === 'raten' && r.view().misses === 0 && r.view().streak === 1, 'nächste Runde');
  r.fire(); // Zeit um
  v = r.view();
  ok(v.phase === 'reveal' && !v.result.solved && v.result.by === null && !v.result.win && v.streak === 0 && v.slots.every(s => s.fix || s.neu), 'Zeit um');
  r.fire(); r.fire(); r.fire();
  ok(r.done === 1, 'Ende');
}
{ // Koop: alle Leben weg; kaputte Einstellungen
  const r = mitWort('Ohrwurm', 1, { lives: 6 });
  for (const l of 'XYQJKZ') r.tip('p1', l);
  ok(r.view().phase === 'reveal' && r.view().misses === 6 && !r.view().result.solved && !r.view().can, 'gehängt');
  const s = room(1, { mode: 'x', rounds: 7, time: null, lives: 99, umlaut: 7, topics: 'q' });
  const v = s.view();
  ok(v.mode === 'koop' && v.of === 5 && v.total === 60000 && v.max === 7 && v.umlaut === 'basis' && v.cat, 'Standard');
}
{ // Meister
  const r = room(3, { mode: 'meister', rounds: 3 });
  let v = r.view('p1');
  ok(v.phase === 'wort' && v.master && v.masterId === 'p1' && v.slots.length === 0 && v.total === 45000 && v.word === null, 'Wortphase');
  r.send('p2', { a: 'wort', w: 'Hallo', h: '' });
  for (const w of [5, null, 'ab', 'aaaa', 'x1y2z3', 'x'.repeat(200)]) r.send('p1', { a: 'wort', w, h: 'h' });
  ok(r.view().phase === 'wort', 'nur der Meister, nur gültig');
  r.send('p1', { a: 'wort', w: '  kalter   kaffee ', h: '  Ein Kaffee, kalter Kaffee, K-A-L-T-E-R!  ' + 'y'.repeat(80) });
  v = r.view('p1');
  ok(v.phase === 'raten' && v.word === 'KALTER KAFFEE' && v.slots.every(s => s.c) && !v.can && v.cat === null, 'Meister sieht alles');
  v = r.view('p2');
  ok(v.word === null && v.can && v.hint.length <= 60 && !/kaffee|kalter|k-a-l/i.test(v.hint) && v.hint.includes('…'), 'Hinweis gesäubert: ' + v.hint);
  r.tip('p1', 'K');
  ok(!r.view().keys.K, 'Meister rät nicht');
  r.tip('p2', 'X'); r.tip('p3', 'Y');
  for (const l of 'KALTERF') r.tip('p2', l);
  v = r.view('p1');
  ok(v.phase === 'reveal' && v.result.solved && !v.result.win && r.view('p2').result.win, 'gelöst');
  same(r.pts.p1, 16, 'Meister je Niete');
  same(r.pts.p2, 12 * 5 + 40 + 25 + 10, 'Ratende');
  r.next();
  v = r.view('p2');
  ok(v.phase === 'wort' && v.masterId === 'p2', 'reihum');
  r.fire(); // kommt nichts
  ok(r.view('p2').phase === 'raten' && r.view('p2').word && r.view('p1').cat && r.view('p1').masterId === 'p2', 'Pool-Wort');
  r.fire(); // ungelöst
  ok(r.pts.p2 === 135 + 40 && r.view('p2').result.win, 'Meister ungelöst +40');
  r.next();
  ok(r.view().masterId === 'p3', 'reihum 3');
  r.changed(['p1', 'p2']);
  v = r.view();
  ok(v.phase === 'raten' && v.masterId === null && v.word === null && v.can, 'Meister weg: Pool-Wort');
  const s = room(1, { mode: 'meister' });
  ok(s.view().phase === 'raten' && s.view().masterId === null && s.view().can, 'allein');
  const b = room(2, { mode: 'meister' }, ['p1']);
  ok(b.view().phase === 'raten' && b.view().masterId === 'p1' && b.view('p1').master, 'Bot-Meister: sofort Pool');
  const c = room(3, { mode: 'meister' });
  c.changed(['p1']);
  ok(c.view().phase === 'raten' && c.view().masterId === null && c.view().can, 'alle anderen weg in wort');
  const d = meister('Kellerkind');
  d.changed(['p1']);
  ok(d.view().phase === 'reveal' && !d.pts.p1, 'alle Ratenden weg: ohne Meisterbonus');
}
{ // Duell: Bretter, Sieger, Punkte, raus
  const r = mitWort('Ohrwurm', 3, { mode: 'duell', joker: 0, lives: 6 });
  let v = r.view();
  ok(v.cat === 'Musik' && v.hint === null && v.jokers === null, 'ohne Joker');
  r.tip('p2', 'O'); r.tip('p3', 'X');
  ok(!r.view().keys.O && r.view().last === null && r.view('p2').misses === 0 && r.view('p3').misses === 1, 'eigene Bretter');
  ok(r.view().people[1].open === 1 && r.view().people[2].misses === 1, 'Stand der anderen');
  for (const l of 'HRWU') r.tip('p2', l);
  ok(r.view('p2').phase === 'raten', 'noch offen ohne M');
  r.tip('p1', 'R');
  r.tip('p2', 'M');
  ok(r.view().phase === 'reveal' && r.view().result.by === 'p2' && r.view().people[1].solved && !r.view().result.win && r.view('p2').result.win, 'Sieger');
  same([r.pts.p1, r.pts.p2, r.pts.p3], [6, 100 + 30 + 20, undefined], 'Punkte Duell');
  r.next();
  // Alle raus
  const daneben = falsch().slice(0, 6);
  for (const l of daneben) r.tip('p1', l);
  ok(r.view().people[0].out && !r.view().can && r.view().phase === 'raten', 'raus');
  for (const id of ['p2', 'p3']) for (const l of daneben) r.tip(id, l);
  ok(r.view().phase === 'reveal' && !r.view().result.solved && r.view('p2').streak === 0, 'alle raus');
}
{ // Duell: Serie bis 60
  const r = mitWort('Ohrwurm', 1, { mode: 'duell', rounds: 5 });
  const gains = [];
  for (let i = 0; i < 4; i++) {
    for (const l of richtig()) r.tip('p1', l);
    gains.push(r.view().result.gains[0].gain);
    r.next();
  }
  same(gains, [155, 175, 195, 195], 'Serie');
}
{ // Joker
  const r = mitWort('Ohrwurm', 3, { mode: 'duell', lives: 8 });
  let v = r.view();
  ok(v.cat === null && v.hint === null && v.jokers.left === 2 && !v.jokers.used.length, 'erst nach tipp');
  r.joker('p1', 'quatsch');
  r.joker('p1', 'falle');
  v = r.view();
  ok(v.jokers.left === 1 && v.jokerLast.type === 'falle' && v.jokerLast.me && ['p2', 'p3'].includes(v.jokerLast.target), 'falle');
  const t = v.jokerLast.target;
  ok(r.view(t).trap && !r.view().trap && !r.view(t).jokerLast.me, 'liegt auf dem Gegner');
  r.joker('p1', 'falle');
  ok(r.view().jokers.left === 1, 'jede Sorte einmal');
  r.tip(t, 'R');
  ok(r.view(t).trap, 'Treffer löst nicht aus');
  r.tip(t, 'X');
  ok(r.view(t).misses === 2 && r.view(t).last.lost === 2 && !r.view(t).trap, 'kostet 2');
  r.joker('p1', 'tipp');
  v = r.view();
  ok(v.jokers.left === 0 && v.cat === 'Musik' && v.hint && r.view('p2').cat === null, 'tipp');
  r.joker('p1', 'dimmer');
  ok(r.view().jokers.used.length === 2, 'keine Ladung mehr');
  r.joker('p2', 'dimmer');
  v = r.view('p2');
  const dim = Object.keys(v.keys).filter(k => v.keys[k] === 'dim');
  ok(dim.length === Math.floor((20 - (t === 'p2' ? 1 : 0)) / 2) && dim.every(l => !'OHRWUM'.includes(l)), 'dimmer ' + dim.length);
  r.tip('p2', dim[0]);
  ok(r.view('p2').keys[dim[0]] === 'dim', 'abgedunkelt nicht wählbar');
  for (const l of 'OHRW') r.tip('p3', l);
  const before = r.view('p3').jokers.left;
  r.joker('p3', 'buchstabe');
  v = r.view('p3');
  ok(v.jokers.left === before - 1 && v.phase === 'raten' && v.slots.filter(s => s.c === null).length === 1, 'ein Buchstabe');
  r.joker('p2', 'buchstabe');
  const q = mitWort('Ohrwurm', 1, { mode: 'duell' });
  for (const l of 'OHRWU') q.tip('p1', l);
  q.joker('p1', 'buchstabe'); q.joker('p1', 'falle');
  ok(q.view().jokers.left === 2 && q.view().phase === 'raten', 'nicht der letzte, falle ohne Gegner: kostet nichts');
  const k = room(2);
  k.joker('p1', 'tipp');
  ok(k.view().jokerLast === null && k.view().jokers === null, 'Joker nur im Duell');
}
{ // Kommen und Gehen
  const r = mitWort('Ohrwurm', 2, { mode: 'duell' });
  r.tip('p1', 'O');
  let z = r.view('p3');
  ok(z.watch && !z.can && z.jokers === null && !Object.keys(z.keys).length && z.slots.every(s => s.c === null), 'Zuschauer im Duell sieht nichts');
  r.changed(['p1', 'p2', 'p3']);
  ok(!r.view('p3').watch && r.view('p3').can && r.view('p3').jokers.left === 2 && !r.view('p3').keys.O, 'frisches Brett');
  for (const l of 'XYQJKZV') r.tip('p1', l);
  r.changed(['p1']);
  ok(r.view().phase === 'reveal', 'Rest raus');
  r.changed([]);
  ok(r.done === 1, 'niemand mehr da');
  const k = room(2);
  k.tip('p1', 'E');
  ok(k.view('zz').watch && !k.view('zz').can && 'E' in k.view('zz').keys, 'Zuschauer im Koop sieht das Brett');
  k.fire(); k.send('p1', { a: 'weiter' }); k.changed(['p1']);
  ok(k.view().round === 1, 'Weggegangene halten weiter nicht auf');
}
{ // Zufallsläufe mit Unsinn, Geheimhaltung, Testspieler
  const junk = [null, undefined, 0, 'x', [], {}, { a: 'rate' }, { a: 'rate', l: 5 }, { a: 'rate', l: 'ab' }, { a: 'rate', l: '__proto__' }, { a: 'joker', t: '__proto__' },
    { a: 'joker' }, { a: 'wort' }, { a: 'wort', w: {} }, { a: 'wort', w: 'Hallo Welt', h: {} }, { a: 'x' }];
  let solves = 0, fails = 0, botJokers = 0;
  for (let g = 0; g < 300; g++) {
    const mode = any(['koop', 'meister', 'duell']), all = ids(6), bots = g % 2 ? ['p2', 'p3'] : [];
    const r = room(1 + g % 5, { mode, umlaut: any(['basis', 'tasten']), joker: any([0, 1]), rounds: any([3, 5]), lives: any([6, 7, 8]) }, bots);
    const mems = {}, totals = {};
    let last = '', steps = 0;
    try {
      while (!r.done && steps++ < 1500) {
        const id = any(all), dice = Math.random();
        now += 100 + Math.floor(Math.random() * 1500);
        if (r.timer && now >= r.timer.at) r.fire();
        else if (dice < 0.01) r.changed(r.ids.includes(id) ? r.ids.filter(x => x !== id) : all.filter(x => x === id || r.ids.includes(x)));
        else if (dice < 0.15) r.run.act(id, Math.random() < 0.5 ? any(junk) : { r: r.view(id).round, ...any(junk) });
        else if (dice < 0.2) r.joker(id, any(['buchstabe', 'tipp', 'dimmer', 'falle']));
        else if (dice < 0.22) r.send(id, { a: 'weiter' });
        else if (dice < 0.25) r.send(id, { a: 'wort', w: any(['Kellerfest', 'Süßer Brei', 'Öl-Kanne']), h: 'nur so' });
        else {
          const v = r.run.view(id), mem = mems[id + v.key] ??= { since: now, done: new Set(), once(k) { return !this.done.has(k) && !!this.done.add(k); } };
          for (const m of bot(v, mem, now - mem.since + Math.floor(10000 * Math.random()))) {
            ok(['rate', 'joker', 'weiter'].includes(m.a) && m.r === v.round, 'Bot-Nachricht');
            if (m.a === 'rate') ok(v.can && !v.keys[m.l] && tasten(v.umlaut).includes(m.l), 'Bot rät Unsinn ' + m.l);
            if (m.a === 'joker') botJokers++;
            r.run.act(id, m);
          }
        }
        if (r.done) break;
        for (const pid of [any(all), 'zz']) {
          const v = r.run.view(pid);
          ok(v.misses <= v.max && v.left >= 0 && v.left <= v.total && v.watch === !r.ids.includes(pid), 'Ansicht stimmig');
          if (v.phase === 'reveal') continue;
          ok(v.result === null && (v.word === null || v.master), 'Lösung geheim');
          if (v.phase === 'wort') ok(!v.slots.length && v.cat === null && v.hint === null, 'wort leer');
          else if (!v.master) v.slots.forEach(s => {
            if (s.fix || s.c === null) return ok(s.um === null || s.c !== null, 'um verdeckt');
            ok(v.keys[taste(s.c, v.umlaut)] === 'hit', `verdecktes Zeichen für ${pid} (${mode})`);
          });
          if (v.watch && mode === 'duell') ok(v.slots.every(s => s.fix || s.c === null), 'Zuschauer Duell');
        }
        const v = r.view(any(all));
        if (v.phase === 'reveal' && last !== v.key) {
          last = v.key;
          v.result.solved ? solves++ : fails++;
          for (const x of v.result.gains) { ok(x.gain >= 0 && Number.isInteger(x.gain), 'Punkte'); totals[x.id] = (totals[x.id] ?? 0) + x.gain; }
          same(Object.entries(r.pts).sort(), Object.entries(totals).filter(([, n]) => n).sort(), 'Punktesumme');
        }
      }
      while (!r.done && steps++ < 2000) r.fire();
      ok(r.done === 1, 'Spiel endet');
    } catch (e) { ok(false, 'Absturz ' + e.stack); }
    if (process.exitCode) break;
  }
  ok(solves > 10 && fails > 50 && botJokers > 0, `gemischt: ${solves} gelöst, ${fails} nicht, ${botJokers} Bot-Joker`);
}
{ // Testspieler: Tempo, Stärke allein
  for (const [mode, lo, hi] of [['koop', 5000, 9000], ['duell', 3000, 6000]]) {
    let solved = 0, rounds = 0, time = 0;
    for (let g = 0; g < 100; g++) {
      const r = room(1, { mode, rounds: 3, time: 90 });
      const done = new Set(), mem = { once: k => !done.has(k) && !!done.add(k) }, sent = [];
      for (let age = 0; r.view().phase === 'raten' && age < 90000; age += 300) {
        now += 300;
        for (const m of bot(r.view(), mem, age)) { sent.push(age); r.run.act('p1', m); }
      }
      ok(sent.every((a, i) => a - (sent[i - 1] ?? 0) >= lo - 1 && a - (sent[i - 1] ?? 0) <= hi + 300), 'Tempo ' + mode);
      rounds++;
      if (r.view().result?.solved) { solved++; time += sent.at(-1); }
    }
    console.log(`Bot allein (${mode}): ${solved} von ${rounds} gelöst, im Mittel nach ${Math.round(time / solved / 1000)} s`);
    ok(solved > 20 && solved < 98, 'Bot weder hilflos noch unschlagbar: ' + solved);
  }
}

console.log(process.exitCode ? `${n} Prüfungen, es gab Fehler` : `${n} Prüfungen, alles in Ordnung`);
