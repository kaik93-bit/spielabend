// Buchstaben-Stapel von Stadt Land Fluss: keine schnellen Wiederholungen, auch über Spiele, Neuladen und Übergabe hinweg.
const box = new Map();
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)) }, configurable: true });
const KEY = 'kellerkinder-stadt';
let n = 0, bad = 0;
const ok = (c, msg, d = '') => { n++; if (!c && bad++ < 20) console.error('FEHLER: ' + msg, d); };
const { gefragt } = await import('../js/gefragt.js');
const S = await import('../js/stapel.js');
const stadt = (await import('../js/games/stadt.js')).default;
const stand = gefragt('stadt');
// Kleinster Abstand zwischen zwei gleichen Buchstaben
const abstand = l => { const zuletzt = new Map(); let min = Infinity; l.forEach((x, i) => { if (zuletzt.has(x)) min = Math.min(min, i - zuletzt.get(x)); zuletzt.set(x, i); }); return min; };
const viele = (k, hard) => Array.from({ length: k }, () => S.ziehen(hard));

// Jeder Stapel enthält jeden Buchstaben genau einmal
for (const hard of [false, true]) {
  const pool = hard ? [...S.LETTERS, ...S.HARD] : S.LETTERS;
  for (let g = 0; g < 300; g++) {
    stand.clear();
    const l = viele(pool.length * 4, hard);
    for (let i = 0; i < 4; i++) ok([...l.slice(i * pool.length, (i + 1) * pool.length)].sort().join('') === [...pool].sort().join(''), 'Stapel unvollständig', l.join(''));
    ok(abstand(l) > 6, 'Zu schnell wieder da', abstand(l) + ' ' + l.join(''));
  }
}
// Alle Buchstaben kommen gleich oft als Erstes, der Schutz bevorzugt keinen
stand.clear();
const zahl = {}; for (let i = 0; i < 22000; i++) { stand.clear(); const l = S.ziehen(false); zahl[l] = (zahl[l] ?? 0) + 1; }
ok(Object.keys(zahl).length === S.LETTERS.length && Object.values(zahl).every(z => z > 800 && z < 1200), 'Ungleich verteilt', JSON.stringify(zahl));
// Schwere Buchstaben mitten im Stapel an und aus
for (let g = 0; g < 500; g++) {
  stand.clear();
  const l = []; let hard = false;
  for (let i = 0; i < 90; i++) { if (Math.random() < 0.1) hard = !hard; const x = S.ziehen(hard); ok(hard || !S.HARD.includes(x), 'Schwerer Buchstabe trotz „Ohne“'); l.push(x); }
  ok(abstand(l) > 6, 'Wechsel der Einstellung wiederholt zu früh', l.join(''));
}

// Echte Spiele hintereinander, wie in der Lobby
function spiel(rounds, hard = 0) {
  const l = []; let fn = null, fertig = false;
  const ctx = { online: () => ['p1', 'p2'], name: x => x, score() {}, update() {}, left: () => 0, hostId: 'p1', phase: (ms, f) => { fn = f; }, finish: () => { fertig = true; } };
  const run = stadt.create(ctx, { rounds, time: 60, pack: 1, cats: '', hard });
  for (let i = 0; i < 500 && !fertig; i++) { const v = run.view('p2'); if (v.phase === 'draw') l.push(v.letter); ok(!JSON.stringify(v).includes(box.get(KEY)), 'Gast sieht den Stapel'); fn(); }
  return l;
}
stand.clear();
const abend = [3, 5, 8, 5, 3, 8, 8, 5, 5].flatMap(r => spiel(r));
ok(abend.length === 50 && abstand(abend) > 6 && new Set(abend.slice(0, S.LETTERS.length)).size === S.LETTERS.length, 'Wiederholung über mehrere Spiele', abend.join(''));

// Neuladen: eine frische Seite macht mit demselben Stapel weiter
const vorher = spiel(5), gemerkt = box.get(KEY);
ok(gemerkt === [...stand][0] && S.lesen(gemerkt).recentLetters.join('') === [...abend, ...vorher].slice(-6).join(''), 'Stand nicht gespeichert', gemerkt);
stand.clear();
const neu = await import('../js/stapel.js?neu');
ok([...stand][0] === gemerkt, 'Stand nach dem Neuladen weg');
const rest = S.lesen(gemerkt).remainingLetters;
ok(rest.includes(neu.ziehen(false)), 'Nach dem Neuladen neuer Stapel');
// Kaputter Speicher, kein Speicher
for (const s of ['', '|', 'quatsch', '<b>|ÄÖ', 'AAAA|BBBBBBBBB', '||||', 'Q|', '|ABDEFGHIJKLMNOPRSTUVWZ']) { stand.clear(); stand.add(s); const l = viele(60, false); ok(l.every(x => S.LETTERS.includes(x)) && abstand(l.slice(1)) > 6, 'Kaputter Stand: ' + s, l.join('')); }
localStorage.setItem = () => { throw new Error('voll'); };
ok(S.LETTERS.includes(S.ziehen(false)), 'Ohne Speicher geht nichts');

// Übergabe: gleicher Startwert und gleicher Stand ergeben dieselben Buchstaben; der eigene Stand des Neuen steht hinten und zählt nicht
const echt = Math.random, wuerfel = a => () => { a = a * 16807 % 2147483647; return a / 2147483647; };
const mit = s => { stand.clear(); stand.add(s); Math.random = wuerfel(4711); const l = viele(40, false).join(''); Math.random = echt; return l; };
ok(mit(gemerkt) === mit(gemerkt), 'Nachspielen ergibt andere Buchstaben');
stand.clear(); stand.add('ABD|KLM'); stand.add('Z|ABD'); ok('ABD'.includes(S.ziehen(false)), 'Falscher Stand nach der Übergabe');
console.log(bad ? `${n} Prüfungen, ${bad} Fehler` : `${n} Prüfungen, alles in Ordnung`);
process.exit(bad ? 1 : 0);
