// Montagsmaler: Farben im Netz, Fülleimer, Pipettenfarben. Dauert Sekunden.
const { default: malen, surface, INKS } = await import('../js/games/malen.js');
let n = 0;
const ok = (c, msg) => { n++; if (!c) { console.error('FEHLER:', msg); process.exitCode = 1; } };
const W = 1000, H = 700;
const at = (s, x, y) => { const p = s.px[y * W + x]; return '#' + [p & 255, p >>> 8 & 255, p >>> 16 & 255].map(v => v.toString(16).padStart(2, '0')).join(''); };

ok(INKS.length === 32 && new Set(INKS).size === 32 && INKS.every(c => /^#[0-9a-f]{6}$/.test(c)), '32 verschiedene Farben');
{ // Jede Farbe kommt auf dem Blatt genau so an, auch beim Füllen
  for (const c of INKS) {
    const s = surface();
    s.draw({ k: 's', c, w: 2, t: 0, p: [100, 100, 300, 100] });
    ok(at(s, 200, 100) === c, 'Strich ' + c);
    s.draw({ k: 'oval', c: '#14131a', w: 1, p: [400, 200, 800, 600] });
    s.draw({ k: 'fill', c, p: [600, 400] });
    ok(at(s, 600, 400) === c && at(s, 600, 205) !== '#ffffff' && at(s, 20, 20) === '#ffffff', 'Füllen ' + c);
    ok(!s.px.slice(400 * W + 405, 400 * W + 795).includes(0xffffffff) || c === '#ffffff', 'kein heller Saum bei ' + c);
  }
}
{ // Geschlossene Form läuft nicht aus, offene schon
  const s = surface();
  s.draw({ k: 'rect', c: '#14131a', w: 0, p: [100, 100, 300, 300] });
  s.draw({ k: 'fill', c: '#ff6a13', p: [200, 200] });
  ok(at(s, 200, 200) === '#ff6a13' && at(s, 400, 200) === '#ffffff', 'geschlossen');
  s.draw({ k: 'fill', c: '#1f4fd8', p: [0, 0] });
  ok(at(s, W - 1, H - 1) === '#1f4fd8' && at(s, 200, 200) === '#ff6a13', 'außen herum bis in die Ecke');
}
{ // Ähnliche Töne nebeneinander bleiben getrennt: jedes Paar der Palette
  for (const a of INKS) for (const b of INKS) {
    if (a === b) continue;
    const s = surface();
    s.draw({ k: 's', c: a, w: 2, t: 0, p: [100, 100, 160, 100] });
    s.draw({ k: 's', c: b, w: 2, t: 0, p: [100, 130, 160, 130] });
    s.draw({ k: 'fill', c: '#00ff00', p: [130, 95] });
    ok(at(s, 130, 95) === '#00ff00' && at(s, 130, 135) === b, `${a} läuft in ${b}`);
  }
}
{ // Gastgeber: der Farbwert geht unverändert an alle, Unsinn wird abgelehnt
  const sent = [], direct = [];
  const run = malen.create({
    online: () => ['p1', 'p2'], isOnline: () => true, name: id => id, score() {}, phase() {}, also: (ms, fn) => fn(), left: () => 1000,
    update() {}, finish() {}, emit: op => sent.push(op), to: (id, m) => direct.push([id, m]),
  }, { rounds: 1, time: 80, pickn: 3, hints: 0, words: '', only: 0 });
  const painter = run.view('p1').mine ? 'p1' : 'p2', other = painter === 'p1' ? 'p2' : 'p1';
  run.act(painter, { a: 'pick', i: 0 });
  for (const [i, c] of [...INKS, '#123abc'].entries()) run.act(painter, { a: 'seg', n: i + 1, c, w: 1, t: 0, p: [i, 5] });
  ok([...INKS, '#123abc'].every((c, i) => sent[i].c === c), 'Farbwert kommt an');
  const before = sent.length;
  for (const c of [0, 5, null, undefined, 'red', '#fff', '#FFFFFF', '#12345g', '#1234567', 'url(x)', {}, ['#ffffff']]) run.act(painter, { a: 'seg', n: 99, c, w: 1, t: 0, p: [1, 1] });
  run.act(other, { a: 'seg', n: 99, c: '#ffffff', w: 1, t: 0, p: [1, 1] });
  ok(sent.length === before, 'Unsinn und Fremde abgelehnt');
  direct.length = 0;
  run.act(other, { a: 'sync' });
  ok(direct[0]?.[1].k === 'all' && direct[0][1].strokes.map(o => o.c).join() === [...INKS, '#123abc'].join(), 'Späteinsteiger bekommen dieselben Farben');
}
{ // Wörter: viele, keins doppelt, kurz genug; vier zur Auswahl
  const { DRAW_WORDS } = await import('../js/games/woerter.js'), { norm, distance } = await import('../js/util.js');
  ok(DRAW_WORDS.length > 1500 && new Set(DRAW_WORDS.map(norm)).size === DRAW_WORDS.length, 'Wörter doppelt oder zu wenige');
  ok(DRAW_WORDS.every(w => w.length <= 24 && norm(w).length > 1), 'Wortlänge');
  ok(malen.settings.find(f => f.key === 'pickn').def === 4, 'Vorgabe vier Wörter');
  for (const [pickn, want] of [[3, 3], [4, 4], [5, 5], [undefined, 4]]) {
    const run = malen.create({ online: () => ['p1', 'p2'], isOnline: () => true, name: id => id, phase() {}, left: () => 1 }, { rounds: 1, time: 80, pickn, hints: 0, words: '', only: 0 });
    const c = [run.view('p1'), run.view('p2')].find(v => v.mine).choices;
    ok(c.length === want && new Set(c).size === want, 'Auswahl ' + pickn);
  }
  ok(distance('puzzel', 'puzzle') === 1 && distance('abcd', 'badc') === 2 && distance('hund', 'hand') === 1 && distance('', 'abc') === 3 && distance('abc', 'abc') === 0, 'Abstand');
  const { close } = await import('../js/games/malen.js');
  for (const w of DRAW_WORDS.map(norm)) { // bei jedem Wort: zwei Nachbarn vertauscht oder ein Buchstabe falsch
    for (let i = 0; i < w.length - 1 && w.length > 2; i++) ok(close(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2), w), `vertauscht: ${w} ab ${i}`);
    for (let i = 0; i < w.length && w.length > 2; i++) ok(close(w.slice(0, i) + 'q' + w.slice(i + 1), w), `falscher Buchstabe: ${w} bei ${i}`);
  }
  ok(!close('hund', 'katze') && !close('ha', 'hai') && !close('bus', 'hai'), 'Falsches ist nicht nah');
  // Knapp daneben: nur wer getippt hat, erfährt es
  const told = [];
  const run = malen.create({
    online: () => ['p1', 'p2', 'p3'], isOnline: () => true, name: id => id, score() {}, phase() {}, also() {}, left: () => 1, update() {}, finish() {}, emit() {}, to: (id, m) => told.push([id, m.text]),
  }, { rounds: 1, time: 80, pickn: 4, hints: 0, words: 'Puzzle', only: 1 });
  const [painter, a, b] = ['p1', 'p2', 'p3'].sort((x, y) => run.view(y).mine - run.view(x).mine);
  run.act(painter, { a: 'pick', i: 0 });
  run.act(a, { a: 'guess', g: 'Puzzel' });
  ok(told.length === 1 && told[0][0] === a && /nah dran/.test(told[0][1]), 'Puzzel ist nah an Puzzle');
  ok(run.view(a).log.at(-1)?.near && !run.view(b).log.length, 'Hinweis bleibt beim Tippenden');
  run.act(b, { a: 'guess', g: 'Banane' });
  ok(told.length === 1, 'Banane ist nicht nah');
}
console.log(process.exitCode ? `${n} Prüfungen, es gab Fehler` : `${n} Prüfungen, alles in Ordnung`);
