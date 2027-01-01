// Der Spion im Raum: echter Gastgeber, Testspieler, Gäste und Zuschauer. Alles, was irgendwer bekommt, wird geprüft:
// vor der Auflösung darf niemand Tipps, Rolle oder Wort erfahren, die er nicht kennen darf. Simulierte Uhr.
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
let n = 0;
const bad = new Map();
const ok = (c, msg, detail = '') => { n++; if (!c) { const e = bad.get(msg) ?? [0, String(detail).slice(0, 160)]; e[0]++; bad.set(msg, e); } return !!c; };
const report = () => {
  for (const [msg, [c, d]] of [...bad].slice(0, 14)) console.error(`FEHLER (${c}x): ${msg}${d ? ' | ' + d : ''}`);
  console.log(bad.size ? `${n} Prüfungen, ${bad.size} Fehlerarten` : `${n} Prüfungen, alles in Ordnung (${stats.rounds} Runden, ${stats.tips} Tipps geholt)`);
  process.exit(bad.size ? 1 : 0);
};
const stats = { rounds: 0, tips: 0 };
const stop = msg => { ok(false, msg); report(); };
const { FIREBASE } = await import('../js/online-config.js');
Object.assign(FIREBASE, { apiKey: '', projectId: '' }); // der Test spricht nie mit einer echten Datenbank
const { Host } = await import('../js/host.js');
const { SPY_WORDS } = await import('../js/games/woerter.js');
const { passend } = await import('../js/spion/tipps.js');

let R;
function room({ guests, bots = 0, settings = {} }) {
  const r = R = { conns: [], state: null, log: new Map(), events: [] };
  r.h = new Host({ code: 'ABCDE', name: 'Ich', fig: { c: 1 }, onState: s => { r.state = s; record(r, 'p1', s); }, onEvent: ev => r.events.push(['p1', ev]), onOpen() {}, onFail() { stop('Raum'); } });
  r.host = { name: 'Ich', act: m => r.h.act('p1', m), view: () => r.state.game?.view, id: () => 'p1' };
  if (bots) {
    r.h.act('p1', { room: 'bots' });
    r.h.players.filter(p => p.bot).slice(bots).forEach(p => r.h.act('p1', { room: 'kick', id: p.id }));
  }
  r.conns = guests.map(name => guest(name));
  r.h.act('p1', { room: 'pick', id: 'spion' });
  for (const [key, value] of Object.entries(settings)) r.h.act('p1', { room: 'set', key, value });
  return r;
}
function guest(name) {
  const r = R;
  const conn = { open: true, name, state: null, send(s) { const m = JSON.parse(s); if (m.t === 'state') { this.state = m.state; record(r, m.state.you, m.state); } else r.events.push([this.id?.() ?? name, m.ev ?? m]); }, close() {} };
  conn.id = () => conn.state?.you;
  conn.act = m => r.h.receive(conn, { t: 'act', m });
  conn.view = () => conn.state.game?.view;
  r.h.receive(conn, { t: 'hello', token: 'token-' + name, name, fig: { c: 2 }, stats: { me: [...name].map(c => c.charCodeAt(0).toString(16)).join('').padEnd(16, '0').slice(0, 16), list: {} } });
  return conn;
}
const all = () => [R.host, ...R.conns];

// Jede Nachricht je Runde aufheben. Bei der Auflösung steht die Wahrheit fest, dann wird rückwirkend geprüft.
function record(r, pid, s) {
  const v = s.game?.view;
  if (!v || s.game.id !== 'spion') return;
  if (v.phase !== 'reveal') {
    if (!r.log.has(v.deal)) r.log.set(v.deal, []);
    r.log.get(v.deal).push([pid, structuredClone(s)]);
  } else if (r.log.has(v.deal)) {
    const seen = r.log.get(v.deal);
    r.log.delete(v.deal);
    judge(r, v, seen);
  }
}
function judge(r, end, seen) {
  if (end.result === 'gone' && !end.spy) return;
  stats.rounds++;
  const spies = end.people.filter(p => p.spy).map(p => p.id), { word, cat } = end, fake = end.fake, set = r.tipps;
  ok(spies.length >= 1 && word, 'Auflösung ohne Spion oder Wort', JSON.stringify([spies, word]));
  const tips = [...new Set([...(end.alleTipps ?? []), ...passend(cat, word), ...(fake ? passend(cat, fake) : [])])];
  if (set === 0) ok(end.alleTipps === null, 'tipps=0: alleTipps nicht null', JSON.stringify(end.alleTipps));
  else if (cat !== 'Eure Wörter') ok(end.alleTipps?.length === 3 && end.alleTipps.every(t => passend(cat, word).includes(t)), 'alleTipps fehlt oder unwahr', `${word} ${JSON.stringify(end.alleTipps)}`);
  else ok(Array.isArray(end.alleTipps), 'eigene Wörter: alleTipps fehlt', JSON.stringify(end.alleTipps));
  for (const [pid, s] of seen) {
    const v = s.game.view, spy = spies.includes(pid) && !v.watch;
    // Selbst geschriebene Hinweise und die Wortauswahl zählen nicht als Verrat
    const copy = structuredClone(s);
    copy.game.view.people.forEach(p => { p.said = null; });
    copy.game.view.options = null;
    copy.game.view.liste = null; // alle Wörter des Themas, verrät nichts
    if (copy.settings) copy.settings.words = '';
    const json = JSON.stringify(copy), at = `${pid} ${v.phase} ${word}`;
    const knows = spy && (!end.fake || v.phase === 'guess' && v.role === 'spy');
    ok(v.alleTipps === null && v.people.every(p => p.tipps === null) && v.fake === null, 'alleTipps, people.tipps oder fake vor der Auflösung', at);
    ok(!!v.liste === (spy && !end.fake && (v.phase === 'talk' || v.phase === 'vote')), 'Wortliste bei der falschen Person', at);
    if (!knows) {
      ok(v.tipps === null && v.gewinn === null, 'tipps/gewinn bei jemandem, der nichts wissen darf', `${at} ${JSON.stringify([v.tipps, v.gewinn])}`);
      ok(v.role !== 'spy' && v.own === null && !v.mates.length, 'Rolle verraten', at);
      const leak = tips.find(t => json.includes(JSON.stringify(t).slice(1, -1)));
      ok(!leak, 'Tipp-Text in Nachricht an Nichtwissende', `${at} "${leak}"`);
    } else {
      ok(v.word === null || !!end.fake, 'Spion bekommt das Wort', at);
      if (set === 0) ok(v.tipps === null, 'tipps=0: Spion bekommt Tipps', at);
      else if (cat !== 'Eure Wörter') ok(v.tipps && v.tipps.list.length >= 1 && v.tipps.list.every((t, i) => t === end.alleTipps?.[i]), 'Spion: Tipps fehlen oder passen nicht zur Auflösung', `${at} ${JSON.stringify(v.tipps)}`);
    }
    if (v.watch) ok(v.word === null && !json.includes(JSON.stringify(word)), 'Zuschauer erfährt das Wort', at);
    else if (spy && !end.fake) ok(!json.includes(JSON.stringify(word)), 'Wort in Nachricht an den Spion', at);
  }
  for (const p of end.people) ok(spies.includes(p.id) ? Number.isInteger(p.tipps) || set === 0 || !!fake : p.tipps === null, 'people.tipps in der Auflösung', `${p.id} ${p.tipps}`);
  // Ereignisse (Meldungen, Klänge) dürfen nie einen Tipp enthalten
  const ev = JSON.stringify(r.events);
  ok(!tips.some(t => ev.includes(t)), 'Tipp-Text in einem Ereignis');
}

async function until(test, what, ms = 600000) {
  for (const limit = now + ms; !test(); await wait(100)) if (now >= limit) stop(`Kommt nicht: ${what} (Phase ${R.host.view()?.phase})`);
}
// Der wissende Spion holt einen Tipp. Ohne Zeitvorlauf: was die anderen danach bekommen, muss identisch sein.
async function fetchTip(who) {
  R.h.update(); await flush(); // erst alle auf denselben Stand bringen (Restzeit)
  const v = who.view();
  const others = () => JSON.stringify([all().filter(w => w !== who).map(w => w === R.host ? R.state : w.state)]);
  const before = others(), events = R.events.length, len = v.tipps.list.length;
  who.act({ a: 'tipp', r: v.round, n: len });
  await flush();
  stats.tips++;
  ok(who.view().tipps?.list.length === len + 1, 'Tipp holen klappt im Raum nicht', `${len} -> ${who.view().tipps?.list.length}`);
  ok(others() === before, 'Tipp holen ändert, was andere sehen');
  ok(R.events.length === events, 'Tipp holen löst Meldung oder Klang aus', JSON.stringify(R.events.slice(events)));
}
// Menschen spielen: Spion holt Tipps, alle stimmen ab; in geraden Runden wird der Spion erwischt
async function play(who = all, each = async () => {}) {
  const start = now;
  let step = 0;
  while (!R.state.podium) {
    if (now - start > 3600e3) stop('Spiel endet nicht');
    step++;
    for (const w of who()) {
      const v = w.view();
      if (!v || v.watch) { w.act({ a: 'tipp', r: v?.round, n: 1 }); continue; }
      if (v.phase === 'talk' || v.phase === 'vote') {
        if (v.tipps?.kann && step % 3 === 0) await fetchTip(w);
        else if (!v.tipps) w.act({ a: 'tipp', r: v.round, n: 1 }); // Unbefugte versuchen es auch
      }
      if (w.view().phase === 'talk' && step > 12) w.act({ a: 'ready', r: v.round });
      if (w.view().phase === 'vote' && !w.view().people.some(p => p.my)) {
        // Wahrheit aus Sicht des Gastgebers: Spion ist, wessen eigenes Wort fehlt oder abweicht
        const views = v.people.map(p => [p.id, R.h.game.run.view(p.id)]);
        const tally = {};
        views.forEach(([, x]) => { tally[x.word] = (tally[x.word] ?? 0) + 1; });
        const main = Object.keys(tally).filter(k => k !== 'null').sort((a, b) => tally[b] - tally[a])[0];
        const spy = views.filter(([, x]) => x.word !== main).map(([id]) => id);
        const other = v.people.filter(p => !p.me && !spy.includes(p.id));
        const target = v.round % 2 ? other[0].id : spy.find(id => id !== w.id()) ?? other[0].id;
        w.act({ a: 'vote', p: target });
      }
      if (w.view().phase === 'guess' && w.view().canGuess) {
        hiddenCheck();
        w.act({ a: 'guess', g: w.view().options[step % w.view().options.length] });
      }
    }
    await each(step);
    await wait(500);
  }
}
function hiddenCheck() {
  for (const w of all()) {
    const v = w.view();
    if (v.phase === 'guess' && v.role === 'spy' && v.tipps) ok(!v.tipps.kann, 'beim Raten noch ein Tipp holbar');
  }
}

// Pause im echten Raum: die Uhr steht für alle und läuft mit der Restzeit weiter, Testspieler warten
room({ guests: ['Anna', 'Ben'], bots: 2, settings: { talk: 1 } });
R.h.act('p1', { room: 'start' }); await wait(1000);
{
  const left = () => R.h.act('p1', {}) ?? R.state.game.left, round = R.host.view().round, [anna] = R.conns;
  anna.act({ a: 'pause', r: round, on: true }); await wait(10);
  const had = left(), seen = JSON.stringify(R.host.view());
  ok(R.state.game.paused && anna.state.game.paused && had > 50000 && R.host.view().paused === 'Anna', 'Pause im Raum', had);
  await wait(300000); R.h.update(); await flush();
  ok(left() === had && JSON.stringify(R.host.view()) === seen, 'in der Pause läuft etwas weiter', left());
  R.conns[1].act({ a: 'pause', r: round, on: false }); await wait(10);
  ok(R.state.game.paused && !R.conns[1].view().canResume && anna.view().canResume && R.host.view().canResume, 'Ben beendet Annas Pause');
  R.host.act({ a: 'pause', r: round, on: false }); await wait(10);
  ok(!R.state.game.paused && Math.abs(R.state.game.left - had) < 500, 'nach der Pause falsche Restzeit', R.state.game.left);
  const turn = R.host.view().nowId;
  await wait(had + 100); ok(R.host.view().nowId !== turn, 'nach der Pause läuft die Uhr nicht ab');
  R.h.close(); jobs.clear();
}

for (const cfg of [
  { name: 'klassisch', guests: ['Anna', 'Ben'], bots: 2, watch: true, set: { rounds: 5 } },
  { name: 'klassisch, mehr Testspieler', guests: ['Anna'], bots: 4, set: { rounds: 8 } },
  { name: 'zwei Spione', guests: ['Anna', 'Ben', 'Cleo', 'Dora', 'Emil'], bots: 2, watch: true, set: { rounds: 5, spies: 2 } },
  { name: 'ähnliches Wort', guests: ['Anna', 'Ben', 'Cleo'], bots: 1, watch: true, set: { rounds: 8, mode: 1 } },
  { name: 'ein Tipp', guests: ['Anna', 'Ben', 'Cleo'], set: { rounds: 3, tipps: 1 } },
  { name: 'keine Tipps', guests: ['Anna', 'Ben', 'Cleo'], set: { rounds: 3, tipps: 0 } },
  { name: 'eigene Wörter', guests: ['Anna', 'Ben', 'Cleo'], set: { rounds: 3, words: 'Gartenzwerg, Lavalampe, Partykeller, Nebelmaschine' } },
]) {
  room({ guests: cfg.guests, bots: cfg.bots, settings: { talk: 1, ...cfg.set } });
  R.tipps = cfg.set.tipps ?? 3;
  await wait(10);
  ok(R.state.settings.tipps === R.tipps, `${cfg.name}: Einstellung tipps nicht übernommen`, R.state.settings.tipps);
  if (cfg.name === 'ein Tipp') { R.conns[0].act({ room: 'set', key: 'tipps', value: 3 }); R.h.act('p1', { room: 'set', key: 'tipps', value: 2 }); await wait(10); ok(R.state.settings.tipps === 1, 'Gast oder Unsinn ändert tipps'); }
  R.h.act('p1', { room: 'start' }); await wait(10);
  const zora = cfg.watch ? guest('Zora') : null;
  if (zora) R.conns.push(zora);
  await wait(10);
  if (zora) ok(zora.view()?.watch && zora.view().tipps === null, `${cfg.name}: Zuschauer-Ansicht`);
  let rejoined = false;
  await play(all, async () => {
    // Der Spion lädt neu: danach dieselben Tipps
    if (rejoined || R.state.podium) return;
    const k = R.conns.findIndex(c => c.view()?.phase === 'talk' && c.view().role === 'spy' && c.view().tipps?.list.length > 1);
    if (k < 0) return;
    rejoined = true;
    const old = R.conns[k], had = JSON.stringify(old.view().tipps), id = old.id();
    R.h.offline(old); await wait(200);
    R.conns[k] = guest(old.name); await wait(10);
    ok(R.conns[k].id() === id && JSON.stringify(R.conns[k].view().tipps) === had, 'nach Neuladen andere Tipps', had);
  });
  R.h.close();
  jobs.clear();
}
ok(stats.rounds >= 20, 'zu wenige Runden bewertet', stats.rounds);
report();
