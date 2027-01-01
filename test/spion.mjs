// Der Spion: Aussagen, Auswahl der Tipps und Regeln gegen den Vertrag (docs/spion.md). Nachgebauter ctx, eigene Uhr.
const { SPY_WORDS } = await import('../js/games/woerter.js');
const WORDS = Object.fromEntries(Object.entries(SPY_WORDS));
let n = 0;
const bad = new Map(); // Meldung -> [Anzahl, erstes Beispiel]
const ok = (c, msg, detail = '') => { n++; if (!c) { const e = bad.get(msg) ?? [0, String(detail).slice(0, 160)]; e[0]++; bad.set(msg, e); process.exitCode = 1; } return !!c; };
const part = (name, fn) => { try { fn(); } catch (e) { ok(false, name + ' bricht ab', `${e.message} ${e.stack?.split('\n')[1]?.trim()}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const low = s => String(s).toLowerCase();
const RANGE = /\p{Lu} bis \p{Lu}(?![\p{L}])/gu;
const tokens = s => low(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

const A = (await import('../js/spion/aussagen-a.js')).default;
const B = (await import('../js/spion/aussagen-b.js')).default;
const { tipps, passend } = await import('../js/spion/tipps.js');
const def = (await import('../js/games/spion.js')).default;
const AUS = { ...A, ...B };
const hits = entry => String(entry).split(',').map(w => w.trim()).filter(Boolean);
const truth = (cat, word) => (AUS[cat] ?? []).filter(([, w]) => hits(w).includes(word)).map(([t]) => t);
const count = (cat, t) => hits((AUS[cat] ?? []).find(a => a[0] === t)?.[1] ?? '').length;

// Wortteile. Teile, die mehrere Wörter eines Themas teilen (Ball, Kuchen, Bahn, Arzt), verraten keines und fehlen hier.
// "=" nur als ganzes Wort, "^" am Wortanfang, sonst irgendwo im Text.
const TEILE = {
  Fledermaus: 'fleder =maus', Maulwurf: '^maul', Flammkuchen: '^flamm', Pfannkuchen: '^pfann', Currywurst: 'curry wurst', Hotdog: '=hot =dog', Frühlingsrolle: 'frühling',
  Flughafen: '^flug hafen', Bahnhof: '=hof', Schwimmbad: 'schwimm =bad =baden', Krankenhaus: '^kranke =haus', Arztpraxis: 'praxis', Bäckerei: '^back ^bäck', Campingplatz: 'camping',
  Jugendherberge: 'jugend herberge', Lokführer: '=lok führer', Zahnarzt: '^zahn ^zähn', Tierarzt: '^tier', Feuerwehrmann: '^feuer =wehr', Bäcker: '^back ^bäck', Gärtner: '^garten ^gärt',
  Gefriertruhe: 'frier truhe', Badewanne: '^bade =bad wanne', Staubsauger: 'staub ^saug', Bettdecke: '^bett =decke', Wasserkocher: '^wasser ^koch', Wanduhr: '=wand =uhr', Wecker: '^weck', Kühlschrank: 'kühl schrank',
  Angeln: 'angel', Tauchen: 'tauch', Schnorcheln: 'schnorch', Minigolf: '^mini golf', Tanzen: '^tanz ^tänz', Klettern: 'kletter', Wandern: '^wander', Grillen: 'grill', Skifahren: '^ski', Rodeln: 'rodel', Fotografieren: 'foto',
  Passwort: '=pass =wort', 'PIN-Code': '=pin code', Livestream: '=live stream', Videoanruf: 'video anruf', Profilbild: 'profil ^bild', Hörbuch: '=buch', Meerjungfrau: '^meer jungfrau =frau', Werwolf: '^wolf', Zauberer: 'zauber', Hexe: 'hexe hexen',
  Segelboot: 'segel =boot', Hubschrauber: 'schraub', Flugzeug: '^flug', Skateboard: 'board', Inlineskates: 'inline', Fußball: '^fuß ^füß', Handball: '^hand', Basketball: 'basket =korb', Tischtennis: '^tisch', Boxen: '^box', Ringen: '^ring', Surfen: 'surf', Segeln: 'segel',
};
const leak = (text, word) => {
  const t = tokens(text), all = low(text);
  const w = low(word);
  if (w.length <= 3 ? t.some(x => x === w || x.startsWith(w) && x.length <= w.length + 2) : all.includes(w)) return word;
  for (const raw of (TEILE[word] ?? '').split(' ').filter(Boolean)) {
    const p = raw.replace(/^[=^]/, '');
    if (raw[0] === '=' ? t.includes(p) : raw[0] === '^' ? t.some(x => x.startsWith(p)) : all.includes(p)) return p;
  }
  return null;
};

part('Aussagen', () => {
  ok(same(Object.keys(AUS).sort(), Object.keys(WORDS).sort()), 'Aussagen: Themen fehlen oder sind falsch', Object.keys(AUS).join());
  ok(!Object.keys(A).some(k => k in B), 'Aussagen: Thema in beiden Dateien');
  for (const [cat, list] of Object.entries(AUS)) {
    const seen = new Set();
    for (const [t, raw] of list) {
      const w = hits(raw), at = `${cat}: "${t}"`;
      ok(typeof t === 'string' && t.trim() === t && t.length > 0 && t.length <= 45, 'Aussage leer oder über 45 Zeichen', at);
      ok(!/ [–—-] |[–—]/.test(t), 'Aussage mit Gedankenstrich', at);
      ok(!seen.has(low(t)), 'Aussage doppelt', at); seen.add(low(t));
      ok(w.every(x => WORDS[cat]?.includes(x)), 'Aussage nennt Wort, das es im Thema nicht gibt', `${at} ${w.filter(x => !WORDS[cat]?.includes(x))}`);
      ok(new Set(w).size === w.length, 'Wort doppelt in einer Aussage', at);
      ok(w.length >= 2 && w.length <= 11, 'Aussage trifft nicht 2 bis 11 Wörter', `${at} ${w.length}`);
      for (const x of w) { const l = leak(t, x); ok(!l, 'Aussage verrät Wort oder Wortteil', `${at} -> ${x} (${l})`); }
    }
  }
});

part('tipps() eingebaut', () => {
  for (const [cat, words] of Object.entries(WORDS)) for (const word of words) {
    const all = truth(cat, word), at = `${cat}/${word}`;
    ok(all.length >= 3, 'Wort hat weniger als 3 wahre Aussagen', `${at} ${all.length}`);
    ok(same([...passend(cat, word)].sort(), [...all].sort()), 'passend() liefert nicht alle wahren Aussagen', at);
    for (let i = 0; i < 40; i++) {
      const t = tipps(cat, word, [...words]);
      if (!ok(Array.isArray(t) && t.length === 3 && new Set(t).size === 3, 'tipps(): nicht 3 verschiedene', `${at} ${JSON.stringify(t)}`)) break;
      if (!ok(t.every(x => all.includes(x)), 'tipps(): Aussage, die nicht aus passend() stammt', `${at} ${JSON.stringify(t)}`)) continue;
      const c = t.map(x => count(cat, x));
      ok(c[0] >= c[1] && c[1] >= c[2], 'tipps(): nicht von grob nach genau', `${at} ${c} ${JSON.stringify(t)}`);
      const rest = words.filter(x => t.every(s => truth(cat, x).includes(s)));
      ok(rest.length >= 2, 'tipps(): alle drei zusammen verraten das Wort', `${at} ${JSON.stringify(t)}`);
    }
  }
  ok(same(passend('Tiere', 'Lavalampe'), []) && same(passend('Gibtsnicht', 'x'), []), 'passend() bei Unbekanntem nicht leer');
});

part('tipps() eigene Wörter', () => {
  const OWN = ['Gartenzwerg', 'Lavalampe', 'Döner Kebab', 'Coca-Cola', 'Cola', 'Pepsi', 'Pizza', 'Jörg', 'Straße', 'Aaaaaa', 'R2D2', 'Ei', 'Ab', 'A', '42', '2024', '🎲🎲🎲', 'Über-Ich', 'xxxxxxxxxxxxxxxxxxxxxxxx'];
  for (const word of OWN) for (let i = 0; i < 40; i++) {
    const t = tipps('Eure Wörter', word, [...OWN]), at = `${word} ${JSON.stringify(t)}`;
    if (!ok(Array.isArray(t) && t.length <= 3 && new Set(t).size === t.length && t.every(x => typeof x === 'string' && x.trim()), 'eigene Wörter: keine saubere Liste', at)) break;
    ok(t.every(x => x.length <= 60 && !/undefined|NaN|null|\[object/.test(x)), 'eigene Wörter: Unsinn oder zu lang', at);
    const letters = [...word].filter(c => /[\p{L}\p{N}]/u.test(c)).length;
    const plain = t.map(x => x.replace(RANGE, '')); // "A bis M" ist ein Bereich, kein genannter Buchstabe
    ok(plain.every(x => word.length <= 2 ? !tokens(x).includes(low(word)) : !low(x).includes(low(word))), 'eigene Wörter: Tipp nennt das Wort', at);
    for (const x of t) {
      const range = x.match(/(\p{Lu}) bis (\p{Lu})(?![\p{L}])/u), c = low(word)[0];
      if (range && /beginnt|fängt/.test(x) && /[a-z]/.test(c)) ok(c >= low(range[1]) && c <= low(range[2]), 'eigene Wörter: falscher Buchstabenbereich', at);
      const min = x.match(/mindestens (\d+) (?:Zeichen|Buchstaben)/);
      if (min) ok([...word].length >= +min[1], 'eigene Wörter: falsche Mindestlänge', at);
      const max = x.match(/höchstens (\d+) (?:Zeichen|Buchstaben)/);
      if (max) ok(letters <= +max[1], 'eigene Wörter: falsche Höchstlänge', at);
    }
    if (['Gartenzwerg', 'Lavalampe', 'Pepsi'].includes(word)) ok(t.length === 3, 'eigene Wörter: normales Wort ohne 3 Tipps', at);
    for (const x of t) {
      const len = !/mindestens|höchstens/.test(x) && x.match(/(\d+) (?:Buchstaben|Zeichen)/);
      if (len) ok([letters, [...word].length].includes(+len[1]), 'eigene Wörter: falsche Länge', at);
      const first = x.match(/(?:beginnt|fängt)[^„"']*?(?:mit|:)\s+(?:einem |dem Buchstaben )?[„"']?(\p{Lu})(?![\p{L}])(?! bis)/u);
      if (first) ok(low(word).startsWith(low(first[1])), 'eigene Wörter: falscher Anfang', at);
    }
    // Bei sehr kurzen Wörtern dürfen die genannten Einzelbuchstaben nicht das ganze Wort ergeben
    if (letters >= 1 && letters <= 2) {
      const named = new Set(plain.flatMap(x => [...x.matchAll(/(?<![\p{L}])(\p{Lu})(?![\p{L}])/gu)].map(m => low(m[1]))));
      ok(![...low(word)].every(c => named.has(c)), 'eigene Wörter: kurzes Wort aus den Tipps ablesbar', at);
    }
  }
});

// ---- Regeln ----
const ids = k => Array.from({ length: k }, (_, i) => 'p' + (i + 1));
function room(k = 5, set = {}) {
  const r = { ids: ids(k), pts: {}, done: 0, timer: null, phases: 0 };
  r.run = def.create({
    hostId: 'p1', online: () => [...r.ids], isOnline: id => r.ids.includes(id), isBot: () => false, name: id => 'N' + id, fig: () => null,
    score: (id, x) => { r.pts[id] = (r.pts[id] ?? 0) + x; },
    phase: (ms, fn) => { r.phases++; r.ms = ms; r.timer = fn; }, pause: on => { r.halt = on; }, left: () => 1000, update() {}, emit() {}, to() {}, also() {}, every() {}, finish: () => { r.done++; r.timer = null; },
  }, { rounds: 3, talk: 3, mode: 0, spies: 1, words: '', tipps: 3, ...set });
  r.view = (id = 'p1') => r.run.view(id);
  r.all = () => [...r.ids, 'zz'];
  r.fire = () => { const f = r.timer; r.timer = null; f?.(); };
  r.changed = list => { r.ids = list; r.run.changed(); };
  // Wer ist Spion? Klassisch an der Rolle, beim ähnlichen Wort am abweichenden Wort
  r.spies = () => {
    const vs = r.ids.map(id => [id, r.view(id)]);
    if (!set.mode) return vs.filter(([, v]) => v.role === 'spy').map(([id]) => id);
    const c = {}; vs.forEach(([, v]) => { c[v.word] = (c[v.word] ?? 0) + 1; });
    const main = Object.keys(c).sort((a, b) => c[b] - c[a])[0];
    return vs.filter(([, v]) => v.word !== main).map(([id]) => id);
  };
  r.crew = () => { const s = r.spies(); return r.ids.filter(i => !s.includes(i)); };
  r.tip = (id, more = {}) => { const v = r.view(id); r.run.act(id, { a: 'tipp', r: v.round, n: v.tipps?.list.length ?? 0, ...more }); };
  r.toVote = () => r.run.act('p1', { a: 'skip', r: r.view().round });
  const vote = (id, p) => r.run.act(id, { a: 'vote', r: r.view(id).round, p });
  // targets: diese werden verdächtigt; leer: alle zeigen auf Unschuldige
  r.voteOut = (...targets) => {
    if (r.view().phase === 'talk') r.toVote();
    const crew = r.crew(), list = [...r.ids];
    list.forEach((id, i) => {
      let p;
      if (!targets.length) p = id === crew[0] ? crew[1] : crew[0];
      else { p = targets[i % targets.length]; if (p === id) p = targets[(i + 1) % targets.length] === id ? crew.find(c => c !== id) : targets[(i + 1) % targets.length]; }
      vote(id, p);
    });
  };
  return r;
}
const hidden = (r, id, why) => {
  const v = r.view(id);
  ok(v.tipps === null, `${why}: tipps nicht null`, JSON.stringify(v.tipps));
  ok(v.gewinn === null, `${why}: gewinn nicht null`, v.gewinn);
  ok(v.alleTipps === null && v.people.every(p => p.tipps === null), `${why}: alleTipps/people.tipps vor Auflösung`, JSON.stringify([v.alleTipps, v.people.map(p => p.tipps)]));
};
const shape = (r, id, len, max, kann, why) => {
  const t = r.view(id).tipps;
  return ok(t && t.list?.length === len && t.max === max && t.preis === 50 && t.kann === kann, why, `${JSON.stringify(t)} erwartet ${len}/${max}/${kann}`);
};
const snap = (r, skip) => JSON.stringify(r.all().filter(i => !skip.includes(i)).map(i => r.view(i)));
const points = (r, want, why) => ok(r.ids.every(i => (r.pts[i] ?? 0) === (want[i] ?? 0)), why, `${JSON.stringify(r.pts)} erwartet ${JSON.stringify(want)}`);

part('Einstellung', () => {
  const f = def.settings.find(s => s.key === 'tipps');
  ok(f && f.def === 3 && same(f.options.map(o => o[0]), [0, 1, 3]) && f.label === 'Tipps für den Spion', 'Einstellung tipps fehlt oder falsch', JSON.stringify(f));
});

part('Tipp holen', () => {
  for (let i = 0; i < 40; i++) {
    const r = room(5), [spy] = r.spies(), crew = r.crew();
    const word = r.view(crew[0]).word, cat = r.view().cat, all = truth(cat, word);
    crew.concat('zz').forEach(id => hidden(r, id, 'Nicht-Spion/Zuschauer beim Besprechen'));
    if (!shape(r, spy, 1, 3, true, 'Tipp 1 nicht sofort und gratis')) return;
    ok(r.view(spy).gewinn === 200 && r.view(spy).word === null, 'gewinn zu Beginn nicht 200 oder Spion kennt Wort', r.view(spy).gewinn);
    const first = r.view(spy).tipps.list[0], others = snap(r, [spy]), phases = r.phases;
    for (const c of crew) { r.tip(c, { n: 0 }); r.tip(c, { n: 1 }); }
    r.run.act('zz', { a: 'tipp', r: 1, n: 1 });
    shape(r, spy, 1, 3, true, 'Nicht-Spion schaltet dem Spion einen Tipp frei');
    for (const m of [{ r: 2 }, { r: '1' }, { r: undefined }, { n: '1' }, { n: 0 }, { n: 2 }, { n: 3 }, { n: null }, { n: undefined }, { n: 1.5 }, { n: [1] }]) r.tip(spy, m);
    shape(r, spy, 1, 3, true, 'falsche Runde/Typen schalten frei');
    r.tip(spy, { n: 1 });
    shape(r, spy, 2, 3, true, 'Tipp 2 holen geht nicht');
    r.tip(spy, { n: 1 });
    shape(r, spy, 2, 3, true, 'Doppelklick kostet extra');
    ok(r.view(spy).gewinn === 150, 'gewinn nach 1 geholtem nicht 150', r.view(spy).gewinn);
    r.toVote();
    ok(r.view().phase === 'vote', 'keine Abstimmung nach skip');
    r.tip(spy);
    shape(r, spy, 3, 3, false, 'Tipp 3 beim Abstimmen holen geht nicht');
    r.tip(spy); r.tip(spy, { n: 2 });
    shape(r, spy, 3, 3, false, 'mehr als 3 Tipps');
    const list = r.view(spy).tipps.list;
    ok(r.view(spy).gewinn === 100 && list[0] === first && new Set(list).size === 3 && list.every(t => all.includes(t)), 'Tipps wechseln, sind unwahr oder gewinn nicht 100', `${word} ${JSON.stringify(list)} ${r.view(spy).gewinn}`);
    ok(phases + 1 === r.phases && same(r.pts, {}), 'Tipp holen startet Phase oder vergibt Punkte', r.phases - phases);
    crew.concat('zz').forEach(id => hidden(r, id, 'Nicht-Spion/Zuschauer beim Abstimmen'));
    ok(others.length > 0, '');
  }
});

part('Holen ändert für andere nichts', () => {
  for (const phase of ['talk', 'vote']) {
    const r = room(5), [spy] = r.spies();
    if (phase === 'vote') r.toVote();
    for (let k = 0; k < 2; k++) { const before = snap(r, [spy]); r.tip(spy); ok(snap(r, [spy]) === before, 'Tipp holen ändert die Ansicht anderer', phase); }
  }
});

part('Punkte beim Entkommen', () => {
  for (const got of [0, 1, 2]) {
    const r = room(5), [spy] = r.spies();
    for (let k = 0; k < got; k++) r.tip(spy);
    r.voteOut();
    const v = r.view(spy);
    ok(v.phase === 'reveal' && v.result === 'escaped', 'nicht entkommen', v.result);
    points(r, { [spy]: 200 - 50 * got }, `Punkte nach ${got} geholten falsch`);
    for (const id of r.all()) {
      const x = r.view(id);
      ok(x.alleTipps?.length === 3 && x.alleTipps.every(t => truth(x.cat, x.word).includes(t)), 'alleTipps in reveal falsch', JSON.stringify(x.alleTipps));
      ok(x.people.every(p => p.tipps === (p.id === spy ? got + 1 : null)), 'people.tipps in reveal falsch', JSON.stringify(x.people.map(p => p.tipps)));
    }
    const before = JSON.stringify(r.view(spy).alleTipps);
    r.tip(spy, { n: got + 1 });
    ok(JSON.stringify(r.view(spy).alleTipps) === before && r.view(spy).people.find(p => p.id === spy).tipps === got + 1, 'Holen in reveal möglich');
    r.fire();
    const [next] = r.spies();
    shape(r, next, 1, 3, true, 'neue Runde beginnt nicht wieder mit 1 Tipp');
    ok(r.view(next).gewinn === 200, 'gewinn neue Runde', r.view(next).gewinn);
  }
});

part('Geschnappt und Raten', () => {
  for (const right of [false, true]) for (const got of [0, 2]) {
    const r = room(5), [spy] = r.spies(), crew = r.crew(), word = r.view(crew[0]).word;
    for (let k = 0; k < got; k++) r.tip(spy);
    const had = JSON.stringify(r.view(spy).tipps?.list);
    r.voteOut(spy);
    ok(r.view().phase === 'guess' && r.view(spy).canGuess, 'geschnappter Spion darf nicht raten', r.view().phase);
    shape(r, spy, got + 1, 3, false, 'beim Raten: Tipps weg oder noch holbar');
    ok(JSON.stringify(r.view(spy).tipps?.list) === had, 'beim Raten andere Tipps');
    r.tip(spy);
    shape(r, spy, got + 1, 3, false, 'beim Raten neuen Tipp geholt');
    crew.concat('zz').forEach(id => hidden(r, id, 'Nicht-Spion beim Raten'));
    r.run.act(spy, { a: 'guess', r: 1, g: right ? word : r.view(spy).options.find(o => o !== word) });
    ok(r.view().phase === 'reveal', 'Raten beendet die Runde nicht');
    points(r, right ? Object.fromEntries([[spy, 100], ...crew.map(c => [c, 50])]) : Object.fromEntries(crew.map(c => [c, 100])), right ? 'Punkte bei richtig geraten' : 'Punkte bei geschnappt');
  }
});

part('Einstellung 0 und 1', () => {
  for (const set of [0, 1]) {
    const r = room(5, { tipps: set }), [spy] = r.spies();
    if (set) shape(r, spy, 1, 1, false, 'tipps=1: nicht genau ein Tipp'); else ok(r.view(spy).tipps === null, 'tipps=0: Spion bekommt Tipps', JSON.stringify(r.view(spy).tipps));
    ok(r.view(spy).gewinn === 200, `tipps=${set}: gewinn nicht 200`, r.view(spy).gewinn);
    r.tip(spy); r.tip(spy, { n: 0 }); r.tip(spy, { n: 1 });
    ok((r.view(spy).tipps?.list.length ?? 0) === set, `tipps=${set}: doch geholt`, JSON.stringify(r.view(spy).tipps));
    r.crew().forEach(c => hidden(r, c, `tipps=${set} Nicht-Spion`));
    r.voteOut();
    points(r, { [spy]: 200 }, `tipps=${set}: Punkte beim Entkommen`);
    const v = r.view();
    ok(set ? v.alleTipps?.length === 3 : v.alleTipps === null, `tipps=${set}: alleTipps in reveal falsch`, JSON.stringify(v.alleTipps));
    const seen = v.people.find(p => p.id === spy).tipps;
    ok(set ? seen === 1 : !seen, `tipps=${set}: people.tipps in reveal`, seen);
  }
});

part('Zwei Spione', () => {
  for (let i = 0; i < 20; i++) {
    const r = room(7, { spies: 2 }), [a, b] = r.spies();
    if (!ok(a && b, 'keine zwei Spione')) return;
    ok(same(r.view(a).tipps?.list, r.view(b).tipps?.list), 'zwei Spione: verschiedene erste Tipps');
    r.crew().concat('zz').forEach(c => hidden(r, c, 'zwei Spione, Nicht-Spion'));
    const before = snap(r, [a]);
    r.tip(a);
    ok(snap(r, [a]) === before, 'zwei Spione: Holen ändert die Ansicht des anderen oder der Crew');
    shape(r, a, 2, 3, true, 'zwei Spione: holen geht nicht'); shape(r, b, 1, 3, true, 'zwei Spione: Partner bekommt Tipp mit');
    ok(r.view(a).gewinn === 150 && r.view(b).gewinn === 200, 'zwei Spione: gewinn nicht getrennt', `${r.view(a).gewinn}/${r.view(b).gewinn}`);
    r.tip(b); r.tip(b);
    ok(same(r.view(a).tipps?.list, r.view(b).tipps?.list.slice(0, 2)), 'zwei Spione: nicht die gleichen Tipps');
    r.voteOut();
    points(r, { [a]: 150, [b]: 100 }, 'zwei Spione: jeder zahlt für sich');
    ok(r.view().people.find(p => p.id === a).tipps === 2 && r.view().people.find(p => p.id === b).tipps === 3, 'zwei Spione: people.tipps');
  }
  // Einer geschnappt, einer entkommen
  const r = room(7, { spies: 2 }), [a, b] = r.spies(), [c] = r.crew();
  r.tip(b);
  r.toVote();
  r.ids.forEach((id, i) => r.run.act(id, { a: 'vote', r: 1, p: id === a ? c : i % 4 === 3 && id !== c ? c : a }));
  if (r.view().phase !== 'guess') r.fire();
  if (ok(r.view().phase === 'guess' && r.view(a).canGuess && !r.view(b).canGuess, 'zwei Spione: halb geschnappt klappt nicht', r.view().phase)) {
    r.tip(b);
    shape(r, b, 2, 3, false, 'entkommener Spion holt während des Ratens');
    hidden(r, c, 'halb geschnappt, Crew');
    r.run.act(a, { a: 'guess', r: 1, g: r.view(a).options.find(o => o !== r.view(c).word) });
    ok((r.pts[b] ?? 0) === 150 && !r.pts[a] && r.pts[c] === 50, 'halb geschnappt: Punkte', JSON.stringify(r.pts));
  }
});

part('Ähnliches Wort', () => {
  for (let i = 0; i < 20; i++) for (const set of [3, 1, 0]) {
    const r = room(5, { mode: 1, tipps: set }), [spy] = r.spies();
    const blind = why => r.all().forEach(id => hidden(r, id, 'Ähnliches Wort ' + why));
    blind('beim Besprechen');
    ok(r.view(spy).role === 'crew', 'Ähnliches Wort: Spion weiß Bescheid');
    const before = snap(r, []);
    r.tip(spy, { n: 0 }); r.tip(spy, { n: 1 });
    ok(snap(r, []) === before, 'Ähnliches Wort: Tipp-Nachricht ändert etwas');
    r.toVote(); blind('beim Abstimmen'); r.tip(spy, { n: 1 });
    if (i % 2) {
      r.voteOut();
      points(r, { [spy]: 200 }, 'Ähnliches Wort: Entkommen nicht 200');
      const seen = r.view().people.find(p => p.id === spy).tipps;
      ok(!seen, 'Ähnliches Wort: entkommen, aber Tipps gezählt', seen);
    } else {
      r.voteOut(spy);
      if (!ok(r.view().phase === 'guess', 'Ähnliches Wort: nicht beim Raten')) continue;
      if (set) shape(r, spy, 1, set, false, 'Ähnliches Wort: geschnappt, Tipp 1 fehlt oder holbar'); else ok(r.view(spy).tipps === null, 'Ähnliches Wort tipps=0: Tipps beim Raten');
      r.tip(spy);
      ok((r.view(spy).tipps?.list.length ?? 0) === (set ? 1 : 0), 'Ähnliches Wort: beim Raten geholt');
      r.crew().concat('zz').forEach(c => hidden(r, c, 'Ähnliches Wort, Crew beim Raten'));
      const word = r.view(r.crew()[0]).word;
      r.run.act(spy, { a: 'guess', r: 1, g: word });
      ok(r.pts[spy] === 100, 'Ähnliches Wort: richtig geraten nicht 100', r.pts[spy]);
      ok(set ? r.view().alleTipps?.length === 3 && r.view().alleTipps.every(t => truth(r.view().cat, word).includes(t)) : r.view().alleTipps === null, 'Ähnliches Wort: alleTipps falsch', JSON.stringify(r.view().alleTipps));
    }
  }
});

part('Eigene Wörter im Spiel', () => {
  for (const words of ['Gartenzwerg, Lavalampe, Partykeller', 'Ei, Ab, Oh', 'A, B, C']) for (let i = 0; i < 15; i++) {
    const r = room(4, { words }), [spy] = r.spies(), word = r.view(r.crew()[0]).word;
    let got = 0;
    for (let k = 0; k < 3; k++) {
      const t = r.view(spy).tipps, before = t?.list.length ?? 0;
      ok(!t || t.list.length <= 3 && (!t.kann || t.list.length < 3), 'eigene Wörter: tipps falsch', JSON.stringify(t));
      ok(!t || t.list.every(x => word.length <= 2 ? !tokens(x.replace(RANGE, '')).includes(low(word)) : !low(x).includes(low(word))), 'eigene Wörter: Tipp im Spiel nennt das Wort', `${word} ${JSON.stringify(t)}`);
      const could = !!t?.kann;
      r.tip(spy);
      const after = r.view(spy).tipps?.list.length ?? 0;
      ok(after === before + (could ? 1 : 0), 'eigene Wörter: kann stimmt nicht', `${word} kann=${could} ${before}->${after}`);
      if (after > before) got++;
    }
    r.voteOut();
    points(r, { [spy]: 200 - 50 * got }, 'eigene Wörter: Punkte');
  }
});

part('Aussteiger', () => {
  let r = room(5), [spy] = r.spies();
  r.tip(spy);
  const list = JSON.stringify(r.view(spy).tipps?.list);
  r.changed(r.ids.filter(i => i !== r.crew()[0]));
  ok(r.view().phase === 'talk' && JSON.stringify(r.view(spy).tipps?.list) === list && r.view(spy).gewinn === 150, 'Aussteiger (Crew) stört die Tipps');
  const all = [...r.ids];
  r.changed(all.filter(i => i !== spy));
  ok(r.view().result === 'gone' && same(r.pts, {}), 'Spion weg: nicht gone oder Punkte', r.view().result);
  r.tip(spy, { n: 2 });
  r.changed(all); r.fire();
  ok(r.view().round === 2 && r.view(r.spies()[0]).gewinn === 200, 'nach Aussteiger keine saubere neue Runde');

  r = room(5); [spy] = r.spies();
  r.tip(spy);
  const everyone = [...r.ids];
  r.ids = everyone.filter(i => i !== spy);
  r.run.act(spy, { a: 'tipp', r: 1, n: 2 });
  r.ids = everyone;
  shape(r, spy, 2, 3, true, 'getrennter Spion konnte holen');

  r = room(5); [spy] = r.spies(); r.voteOut(spy);
  const crew = r.crew();
  r.changed(r.ids.filter(i => i !== spy));
  ok(r.view(crew[0]).phase === 'reveal' && r.view(crew[0]).result === 'caught' && r.pts[crew[0]] === 100, 'Rater weg: nicht als geschnappt gewertet');
});

part('Wort auflösen', () => {
  const solve = (r, id, g, n = r.view().round) => r.run.act(id, { a: 'solve', r: n, g });
  const fresh = (set, k = 5) => { const r = room(k, set), spies = r.spies(), crew = r.crew(); return { r, spies, crew, word: r.view(crew[0]).word }; };
  for (const phase of ['talk', 'vote']) {
    let { r, spies: [spy], crew, word } = fresh();
    if (phase === 'vote') r.toVote();
    const list = r.view(spy).liste;
    ok(list.length === WORDS[r.view().cat].length && list.includes(word) && same(list, [...list].sort((a, b) => a.localeCompare(b, 'de'))), 'Liste unvollständig oder unsortiert');
    ok(crew.concat('zz').every(i => r.view(i).liste === null), 'Liste bei anderen');
    const before = snap(r, []);
    crew.concat('zz').forEach(i => solve(r, i, word)); solve(r, spy, word, 2); solve(r, spy, 'Quatsch'); solve(r, spy); solve(r, spy, 'constructor');
    ok(snap(r, []) === before, 'Unbefugte, falsche Runde oder fremdes Wort lösen auf');
    r.tip(spy); solve(r, spy, word);
    ok(r.view().phase === 'reveal' && r.view().result === 'solved' && r.view().guess === word && r.view().liste === null, 'richtig aufgelöst zählt nicht', r.view().result);
    points(r, { [spy]: 150 }, 'richtig aufgelöst: Punkte');
    solve(r, spy, word); points(r, { [spy]: 150 }, 'zweimal aufgelöst');
    ({ r, spies: [spy], crew, word } = fresh());
    if (phase === 'vote') r.toVote();
    solve(r, spy, r.view(spy).liste.find(w => w !== word)); solve(r, spy, word);
    ok(r.view().result === 'failed', 'falsch aufgelöst zählt nicht', r.view().result);
    points(r, Object.fromEntries(crew.map(i => [i, 100])), 'falsch aufgelöst: Punkte');
  }
  const two = fresh({ spies: 2 }, 6);
  solve(two.r, two.spies[0], two.word); points(two.r, Object.fromEntries(two.spies.map(i => [i, 200])), 'zwei Spione aufgelöst: Punkte');
  const u = fresh({ mode: 1 });
  ok(u.r.ids.every(i => u.r.view(i).liste === null), 'ähnliches Wort: Liste verrät den Spion');
  u.spies.forEach(i => solve(u.r, i, u.word)); ok(u.r.view().phase === 'talk', 'ähnliches Wort: auflösen möglich');
});

part('Pause', () => {
  const r = room(5), pause = (id, on, n = r.view().round) => r.run.act(id, { a: 'pause', r: n, on });
  const [spy] = r.spies(), crew = r.crew().filter(i => i !== 'p1'), word = r.view(r.crew()[0]).word;
  pause('zz', true); pause(crew[0], true, 2); ok(!r.view().paused && !r.halt, 'Zuschauer oder falsche Runde hält an');
  pause(crew[0], true); ok(r.view().paused === 'N' + crew[0] && r.halt === true, 'Pause geht nicht');
  const before = snap(r, []);
  r.ids.forEach(i => { r.run.act(i, { a: 'ready', r: 1 }); r.run.act(i, { a: 'pass', r: 1, p: r.view().nowId }); });
  r.run.act('p1', { a: 'skip', r: 1 }); r.run.act(spy, { a: 'solve', r: 1, g: word }); r.tip(spy); pause(crew[1], true);
  ok(snap(r, []) === before, 'in der Pause zählen noch Klicks');
  const all = [...r.ids];
  r.changed(all.filter(i => i !== spy)); ok(r.view().phase === 'talk', 'kurz weg in der Pause bricht ab');
  r.changed(all); pause(crew[1], false); pause('zz', false);
  ok(r.view().paused && r.halt === true, 'ein anderer beendet die Pause');
  ok(r.all().every(i => r.view(i).canResume === (i === crew[0] || i === 'p1')), 'canResume bei den Falschen');
  pause(crew[0], false);
  ok(!r.view().paused && r.halt === false && r.view().phase === 'talk', 'weiterspielen geht nicht');
  pause(crew[0], true); r.changed(all.filter(i => i !== spy)); pause(spy === 'p1' ? crew[0] : 'p1', false);
  ok(r.view().result === 'gone', 'nach der Pause fehlt der Spion, es geht trotzdem weiter', r.view().phase);
});

part('Jeder hat seine Minute', () => {
  const r = room(5), order = [];
  for (let i = 0; i < 10; i++) {
    const v = r.view(), before = r.phases; order.push(v.nowId);
    ok(v.phase === 'talk' && v.nowId && r.ms === 60000, 'keine eigene Minute', `${v.phase} ${v.nowId} ${r.ms}`);
    if (i < 2) r.run.act(order[i], { a: 'ready', r: 1 }); // zwei von fünf sind keine Mehrheit
    ok(v.lap === (i < 5 ? 1 : 2) && v.laps === 2, 'falsche Fragerunde', `${i} ${v.lap}`);
    ok(r.phases === before, 'bereit startet die Minute neu');
    r.fire();
  }
  ok(new Set(order).size === 5 && same(order.slice(0, 5), order.slice(5)), 'nicht jeder war zweimal in gleicher Reihe dran', order.join());
  const q = room(5), now = () => q.view().nowId;
  const first = now(); q.run.act(first, { a: 'pass', r: 1, p: first });
  ok(now() !== first && q.ms === 60000 && q.phases === 2, 'fertig startet keine frische Minute', q.phases);
  const gone = now(); q.changed(q.ids.filter(i => i !== gone));
  ok(q.view().phase !== 'talk' || (now() !== gone && q.ms === 60000 && q.phases === 3), 'Aussteiger hält die Runde auf', q.phases);
  const z = room(5, { talk: 2 }); for (let i = 0; i < 10; i++) z.fire();
  ok(z.view().phase === 'talk' && z.view().nowId === null && z.ms === 120000, 'freie Diskussion hat nicht ihre eigene Zeit', z.ms);
  z.fire();
  ok(z.view().phase === 'vote', 'nach der Diskussion keine Abstimmung');
});

part('Weiter nach der Auflösung', () => {
  const press = (r, id, a = 'weiter', n = r.view().round) => r.run.act(id, { a, r: n });
  let r = room(5);
  press(r, 'p1'); press(r, 'p1', 'weiter');
  ok(r.view().phase === 'talk' && r.view().count === 0, 'weiter wirkt schon beim Besprechen');
  r.voteOut();
  ok(r.view().phase === 'reveal' && r.view().count === 0 && r.view().need === 3, 'Auflösung startet nicht bei 0 von 3');
  const pts = JSON.stringify(r.pts), [a, b, c, d] = r.ids;
  press(r, a); press(r, a); press(r, 'zz'); press(r, b, 'weiter', 2);
  ok(r.view().phase === 'reveal' && r.view().count === 1 && r.view(a).ready && !r.view(b).ready, 'Doppelklick, Zuschauer oder falsche Runde zählt', r.view().count);
  press(r, b);
  ok(r.view().phase === 'reveal' && r.view().round === 1, 'zu früh weiter');
  press(r, c);
  ok(r.view().phase === 'talk' && r.view().round === 2 && r.view().count === 0, 'Mehrheit kommt nicht weiter');
  press(r, d, 'weiter', 1); press(r, 'p1', 'skip', 1);
  ok(r.view().phase === 'talk' && r.view().round === 2, 'verspäteter Klick überspringt die nächste Runde');
  ok(JSON.stringify(r.pts) === pts, 'weiter ändert Punkte');
  r.voteOut();
  press(r, r.ids.find(i => i !== 'p1'), 'skip');
  ok(r.view().phase === 'reveal', 'Gast darf für alle weiter drücken');
  press(r, 'p1', 'skip');
  ok(r.view().phase === 'talk' && r.view().round === 3, 'Gastgeber kann nicht für alle weiter');
  r.voteOut(); r.fire();

  r = room(5); r.voteOut(); // jemand geht, damit reichen die bisherigen Klicks
  press(r, r.ids[0]); press(r, r.ids[1]);
  r.changed(r.ids.slice(0, 3));
  ok(r.view().phase === 'talk' && r.view().round === 2, 'Aussteiger hält alle auf');
});

for (const [msg, [c, d]] of [...bad].slice(0, 14)) console.error(`FEHLER (${c}x): ${msg}${d ? ' | ' + d : ''}`);
if (bad.size > 14) console.error(`... und ${bad.size - 14} weitere Arten`);
console.log(bad.size ? `${n} Prüfungen, ${bad.size} Fehlerarten` : `${n} Prüfungen, alles in Ordnung`);
process.exit(bad.size ? 1 : 0);
