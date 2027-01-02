// Spielt jedes Spiel mehrfach mit Gastgeber + 3 Bots durch, mit simulierter Uhr (dauert Sekunden).
// In jeder zweiten Runde schaut jemand zu: Er darf nichts Geheimes sehen und nicht mitspielen.
// In jeder vierten Runde steigt er mitten im Spiel ein.
let now = 0, seq = 0;
const jobs = new Map();
Date.now = () => now;
globalThis.setTimeout = (fn, ms = 0) => { jobs.set(++seq, { at: now + ms, fn }); return seq; };
globalThis.setInterval = (fn, ms) => { jobs.set(++seq, { at: now + ms, fn, ms }); return seq; };
globalThis.clearTimeout = globalThis.clearInterval = id => jobs.delete(id);
for (const k of ['localStorage', 'sessionStorage']) {
  const m = new Map();
  Object.defineProperty(globalThis, k, { value: { getItem: x => m.get(x) ?? null, setItem: (x, v) => m.set(x, v), removeItem: x => m.delete(x) }, configurable: true });
}
globalThis.window = { Peer: class { on(e, f) { if (e === 'open') queueMicrotask(f); } destroy() {} } };
const flush = async () => { for (let i = 0; i < 4; i++) await null; };
async function step() {
  const [id, j] = [...jobs].reduce((a, b) => (b[1].at < a[1].at ? b : a));
  now = j.at;
  if (j.ms) j.at += j.ms; else jobs.delete(id);
  j.fn();
  await flush();
}
const { FIREBASE } = await import('../js/online-config.js');
Object.assign(FIREBASE, { apiKey: '', projectId: '' }); // der Test spricht nie mit einer echten Datenbank
globalThis.fetch = async () => { throw new Error('kein Netz im Test'); };
const { Host } = await import('../js/host.js');
const { GAMES } = await import('../js/games/index.js');
const check = (ok, msg) => { if (!ok) { console.error('FEHLER:', msg); process.exit(1); } };
const problems = new Set(); // Verstöße sammeln, damit alle Spiele geprüft werden

// Was darf in der Ansicht eines Zuschauers nicht stehen?
const SECRETS = {
  malen: v => !v.choices && (v.phase === 'reveal' || !v.word),
  stadt: v => (v.phase === 'write' ? !v.table && v.mine.every(a => !a) : v.phase === 'draw' || v.table.every((rows, i) => i === v.at || !rows.length)),
  spion: v => v.role === 'watch' && !v.options && !v.tipps && (v.phase === 'reveal' || !v.word) && (['guess', 'reveal'].includes(v.phase) || !v.spy),
  sauger: v => !v.offers.length && !v.host,
  quiz: v => v.mine == null && !v.pts && (v.phase !== 'ask' || (v.right == null && !v.who)),
  schlecht: v => !v.tasks.length && !v.mine && !v.can && v.choice == null && (v.phase === 'aufloesung' || (!v.voters.length && !v.sweep &&
    v.sides.every((s, i) => s.id == null && s.name == null && !s.votes && !s.gain && (i < v.shown || s.text == null)))),
  galgen: v => !v.can && !v.master && (v.phase === 'reveal' || (!v.word && !v.result && v.slots.every(s => s.c !== null || !s.neu))),
  karten: v => !v.ich && !v.hand.length && !v.spielbar.length && !v.rein.length && v.gezogen == null && !v.kann.ziehen && !v.kann.passen && !v.kann.rufen && (v.phase === 'ende' || !v.ergebnis),
  meme: v => !v.mine && !v.can && v.choice == null && (['galerie', 'sieger'].includes(v.phase) || !v.cards.length) &&
    (v.phase === 'sieger' || v.cards.every(c => c.id == null && c.name == null && !c.votes && !c.gain && !c.me)),
  schaetz: v => v.mine == null && (v.phase === 'wahr' || (v.answer === null && v.fact === '' &&
    v.people.every(p => !p.gain && !p.win && (p.open || (p.guess === null && !p.joker && !p.wild))))),
};
function watcher(h, token) {
  const conn = { open: true, inbox: [], send(s) { this.inbox.push(JSON.parse(s)); }, close() {} };
  h.receive(conn, { t: 'hello', token, name: 'Zora', fig: { c: 2 }, stats: { me: 'c'.repeat(16), list: {} } });
  conn.act = m => h.receive(conn, { t: 'act', m });
  return conn;
}
function spy(h, g, conn) {
  const fresh = conn.inbox.splice(0);
  for (const m of fresh) {
    const v = m.t === 'state' && m.state.game?.view;
    if (!v) continue;
    if (v.watch !== true) problems.add(`${g.id}: view liefert kein watch:true für Zuschauer`);
    if (SECRETS[g.id] && !SECRETS[g.id](v)) problems.add(`${g.id}: Zuschauer sieht Geheimes (Phase ${v.phase})`);
  }
  if (!h.game) return;
  // Das gesuchte Wort darf auch an keiner anderen Stelle auftauchen, auch nicht in Ereignissen
  const me = h.players.find(p => p.conn === conn).id, mine = h.game.run.view(me);
  const word = h.players.filter(p => p.id !== me).map(p => h.game.run.view(p.id).word).find(Boolean);
  if (word && mine.phase !== 'reveal' && JSON.stringify([mine, fresh.filter(m => m.ev?.k !== 'ranks')]).includes(JSON.stringify(word))) {
    if (!fresh.some(m => m.state?.game?.view.phase === 'reveal')) problems.add(`${g.id}: Lösungswort beim Zuschauer`);
  }
  // Zuschauer versucht trotzdem mitzuspielen
  const n = mine.n ?? 0, r = mine.round ?? 0;
  for (const m of [{ a: 'pick', n, i: 0 }, { a: 'tipp', n, v: 1, x: true }, { a: 'guess', g: word ?? 'x' }, { a: 'vote', p: 'p2' }, { a: 'say', r, h: 'x' },
    { a: 'ans', r, i: 0, v: 'Xaver' }, { a: 'stop', r }, { a: 'veto', r, i: mine.at, p: 'p2' }, { a: 'ready', r, i: mine.at }, { a: 'skip', r, i: mine.at }]) conn.act(m);
  if (h.players.find(p => p.id === me).score) problems.add(`${g.id}: Zuschauer bekommt Punkte`);
}

// Geheime Einstellungen (secret: true) dürfen nie bei Gästen ankommen
for (const g of GAMES) {
  const h = new Host({ code: 'ABCDE', name: 'Ich', onState() {}, onEvent() {}, onOpen() {}, onFail() {} });
  const zora = watcher(h, 'geheim');
  h.act('p1', { room: 'pick', id: g.id });
  for (const f of g.settings) {
    if (f.secret) h.act('p1', { room: 'set', key: f.key, value: 'Zauberkeks, Cola/Zauberpepsi' });
    // Eigene Wörter ohne Kennzeichnung wären für Gäste lesbar
    else if (f.key === 'words') problems.add(`${g.id}: Einstellung "words" ist nicht mit secret: true markiert`);
  }
  await flush();
  const state = zora.inbox.filter(m => m.t === 'state').at(-1).state;
  for (const f of g.settings.filter(f => f.secret)) if (state.settings[f.key] !== true) problems.add(`${g.id}: ${f.key} geht an Gäste`);
  if (JSON.stringify(zora.inbox).includes('Zauber')) problems.add(`${g.id}: eigene Wörter gehen an Gäste`);
  h.close();
}

// Chat: kommt bei allen an, auch bei später Gekommenen, und verrät beim Malen nichts
{
  const mine = [], h = new Host({ code: 'ABCDE', name: 'Ich', onState() {}, onEvent: e => mine.push(e), onOpen() {}, onFail() {} });
  const zora = watcher(h, 'chat'), lines = c => c.inbox.filter(m => m.ev?.k === 'chat').length;
  zora.act({ me: 'chat', t: '  Hallo   zusammen ' + 'x'.repeat(500) });
  zora.act({ me: 'chat', t: 'zu schnell' });
  for (const t of [null, {}, [], 5, '', '   ']) { now += 1000; zora.act({ me: 'chat', t }); }
  const got = mine.filter(e => e.k === 'chat');
  check(got.length === 1 && got[0].line.name === 'Zora' && got[0].line.t.startsWith('Hallo zusammen x') && got[0].line.t.length === 200 && lines(zora) === 1, 'Chat kommt nicht richtig an');
  h.act('p1', { room: 'pick', id: 'malen' }); h.act('p1', { room: 'start' });
  now += 1000; zora.act({ me: 'chat', t: 'geheim' });
  check(lines(zora) === 1, 'Chat ist beim Malen offen');
  h.act('p1', { room: 'stop' });
  for (let i = 0; i < 80; i++) { now += 1000; h.act('p1', { me: 'chat', t: 'Zeile ' + i }); }
  const late = watcher(h, 'spät');
  const log = late.inbox.find(m => m.ev?.k === 'chatlog').ev.list;
  check(log.length === 60 && log.at(-1).t === 'Zeile 79', 'Verlauf fehlt bei später Gekommenen');
  h.close();
}

for (const g of GAMES) for (let run = 0; run < 20; run++) {
  let state; const seen = new Set(), toasts = new Set();
  const h = new Host({ code: 'ABCDE', name: 'Ich', onState: s => { state = s; if (s.game) seen.add(s.game.view.phase); }, onEvent: e => e.k === 'toast' && toasts.add(e.text), onOpen() {}, onFail() { check(false, 'Raum'); } });
  await flush();
  h.act('p1', { room: 'bots' }); h.act('p1', { room: 'pick', id: g.id });
  // In offenen Spielen macht jeder sofort mit; wer zuschauen will, sagt das schon in der Lobby
  const early = g.open && run % 2 ? watcher(h, 'zu' + run) : null;
  if (early) early.act({ me: 'watch', on: true });
  h.act('p1', { room: 'start' });
  await flush();
  check(state.players.length === (early ? 5 : 4) && state.game, g.id + ' startet nicht');
  const zora = early ?? (run % 2 ? watcher(h, 'zu' + run) : null);
  const joins = run % 4 === 3;
  let inside = false, steps = 0;
  await flush();
  const t0 = now;
  let doubted = false;
  while (!state.podium) {
    check(now - t0 < 3600e3, g.id + ' endet nicht');
    await step();
    if (zora && !inside && state.game) {
      spy(h, g, zora);
      await flush();
      if (joins && ++steps === 20 && h.game) { zora.act({ me: 'watch', on: false }); inside = true; await flush(); }
    }
    const v = state.game?.view;
    if (g.id === 'sauger' && v) {
      for (const k of ['size', 'bag', 'robot', 'turbo']) h.act('p1', { a: 'buy', k });
      if (now - t0 > 40e3) { h.act('p1', { a: 'end' }); await flush(); }
    }
    // Pfand-Chaos läuft endlos, bis der Gastgeber Feierabend macht
    if (g.id === 'pfand' && v) {
      for (const k of ['greif', 'kumpel']) h.act('p1', { a: 'kauf', k });
      if (now - t0 > 40e3) { h.act('p1', { a: 'ende' }); await flush(); }
    }
    // Keller-Claim läuft endlos, bis der Gastgeber zur Siegerehrung ruft
    if (g.id === 'claim' && v) {
      h.act('p1', { a: 'los', skin: run % 11, name: 'Ich' });
      if (now - t0 > 40e3) { h.act('p1', { a: 'ende' }); await flush(); }
    }
    // Keller-Verräter: der Gastgeber startet, stimmt mit und ruft am Ende zur Siegerehrung
    if (g.id === 'verrat' && v) {
      if (v.phase === 'lobby') h.act('p1', { a: 'start' });
      if (v.phase === 'sitzung') h.act('p1', { a: 'stimme', nr: 0 });
      if (v.phase === 'ende' || now - t0 > 1200e3) h.act('p1', { a: v.phase === 'ende' ? 'ende' : 'sync' });
      await flush();
    }
    if (g.id === 'farbe' && v?.phase === 'bereit' && !v.ready.includes('p1')) { h.act('p1', { a: 'ready' }); await flush(); }
    if (inside && g.id === 'stadt' && ['review', 'board'].includes(v?.phase)) { zora.act({ a: 'ready', r: v.round, i: v.at }); await flush(); }
    if (v?.phase === 'board') h.act('p1', { a: 'ready', r: v.round, i: v.at });
    // Mal wird die Uhr abgewartet, mal früher abgestimmt
    if (g.id === 'spion' && v?.phase === 'talk' && !v.ready && run % 3) { h.act('p1', { a: 'ready', r: v.round }); await flush(); }
    if (g.id === 'stadt' && v?.phase === 'review' && !v.ready) {
      // Ein Zweifel des Gastgebers muss reichen, weil die Bots mitziehen
      const row = v.table[v.at].find(r => r.text && !r.me);
      if (row && !row.voted) h.act('p1', { a: 'veto', r: v.round, i: v.at, p: row.id });
      else if (row && !row.ok) { doubted = true; h.act('p1', { a: 'ready', r: v.round, i: v.at }); }
      else if (!row) h.act('p1', { a: 'ready', r: v.round, i: v.at });
      await flush();
    }
  }
  if (g.id === 'stadt') check(doubted, 'Zweifel greift nicht');
  // Sobald ein zweiter Mensch dabei ist, verraten die Bots das Wort nicht mehr
  if (g.id === 'malen') check(zora ? !toasts.size || toasts.size < 6 : toasts.size >= 6, 'Wort wird falsch eingeblendet');
  if (g.id !== 'stadt') check(state.podium.list.some(p => p.score > 0) || g.id === 'quiz', g.id + ' ohne Punkte');
  if (run === 0) console.log(g.id, [...seen].join(' > '), state.podium.list.map(p => `${p.name} ${p.score}`).join(', '), `(${Math.round((now - t0) / 1000)} s Spielzeit)`);
  if (zora) check(state.podium.list.length === (inside ? 5 : 4), g.id + ': Zuschauer im Podium falsch gezählt');
  h.act('p1', { room: 'lobby' }); h.act('p1', { room: 'bots' }); await flush();
  check(state.players.length === (zora ? 2 : 1), 'Bots lassen sich nicht entfernen');
  h.close();
}
for (const p of problems) console.error('FEHLER:', p);
if (!problems.size) console.log('Alles in Ordnung');
process.exit(problems.size ? 1 : 0);
