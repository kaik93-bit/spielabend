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
console.log(process.exitCode ? `${n} Prüfungen, es gab Fehler` : `${n} Prüfungen, alles in Ordnung`);
