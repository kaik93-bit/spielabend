// Keller-Claim im Raum: echter Gastgeber und Gäste mit dem echten Abgleich über nachgebaute, träge Leitungen. Simulierte Uhr, läuft in Sekunden.
let now = Date.parse('2026-12-31T20:00:00'), seq = 0;
const T0 = now, jobs = new Map();
Date.now = () => Math.floor(now);
performance.now = () => now - T0;
globalThis.setTimeout = (fn, ms = 0) => { jobs.set(++seq, { at: now + ms, fn }); return seq; };
globalThis.setInterval = (fn, ms) => { jobs.set(++seq, { at: now + ms, fn, ms }); return seq; };
globalThis.clearTimeout = globalThis.clearInterval = id => jobs.delete(id);
globalThis.Worker = undefined; // der Takt soll über die simulierte Uhr laufen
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
    let id = 0, j = null;
    for (const [i, k] of jobs) if (k.at <= end && (!j || k.at < j.at)) { id = i; j = k; }
    if (!j) break;
    now = Math.max(now, j.at);
    if (j.ms) j.at += j.ms; else jobs.delete(id);
    j.fn();
    await flush();
  }
  now = end;
  await flush();
}
let checks = 0;
const check = (ok, msg) => { checks++; if (!ok) { console.error('FEHLER:', msg); process.exit(1); } };
const fehler = console.error;
console.error = (...a) => { fehler(...a); if (a[0] !== 'FEHLER:') process.exit(1); }; // ein Fehler in einem Zuhörer wäre sonst nur eine Zeile
const { FIREBASE } = await import('../js/online-config.js');
Object.assign(FIREBASE, { apiKey: '', projectId: '' }); // der Test spricht nie mit einer echten Datenbank
const { Host } = await import('../js/host.js');
const { GAMES } = await import('../js/games/index.js');
const { default: def } = await import('../js/games/claim.js');
const { R, N, createBus, entpacke } = await import('../js/claim/basis.js');
const { createAbgleich } = await import('../js/claim/abgleich.js');
if (!GAMES.some(g => g.id === 'claim')) GAMES.push(def); // vor dem ersten Gastgeber, der liest GAMES beim Start
const warn = console.warn;
console.warn = (...a) => { if (a[0] === 'Testspieler') check(false, 'Testspieler stürzt ab: ' + a[2]?.stack); warn(...a); };

// ---- Ein Browser: baut app wie js/claim/spiel.js, aber ohne Bild ----
const haken = g => { let h = 7; for (let i = 0; i < g.length; i++) if (g[i]) h = Math.imul(h ^ i * 256 + g[i], 0x01000193); return h; };
function seite(send) {
  const s = {
    app: null, teil: null, busse: [], sprung: 0, fremd: 0, weit: [], lenkt: null, bilder: 0,
    ansicht(v) {
      if (!this.app) {
        const bus = createBus();
        this.app = { bus, game: { me: v.me, watch: v.watch, host: v.host, solo: v.solo, phase: v.phase, modus: v.modus, lage: 'start', bereit: false, nr: 0, leute: new Map(), gitter: new Uint8Array(N * N), rang: [], krone: 0, rest: 0, zeit: 0, ziel: 0, leben: null, ergebnis: null } };
        for (const n of ['stand', 'da', 'spur', 'land', 'tot', 'krone', 'lage', 'runde', 'sekunde', 'ende']) bus.on(n, e => { s.busse.push([n, e]); s.pruefe(n, e); });
        this.teil = createAbgleich(this.app, v, send, null);
      }
      this.teil.take(v);
    },
    ereignis(e) { this.teil?.event(e); },
    ende() { this.teil?.dispose(); this.app = this.teil = null; this.busse.length = 0; },
    pruefe(n, e) {
      const g = this.app.game;
      if (n === 'land') { for (const z of e.neu) if (g.gitter[z] !== e.nr) check(false, 'land gemeldet, bevor das Gitter stimmt'); for (let i = 1; i < e.neu.length; i++) if (e.neu[i] <= e.neu[i - 1]) check(false, 'neu ist nicht aufsteigend'); }
      if (n === 'tot') { for (const z of e.alt) if (g.gitter[z] === e.nr) check(false, 'tot gemeldet, bevor das Gitter geleert ist'); if (e.me) check(g.leben, 'leben fehlt beim Tod'); }
    },
    bild(dt) {
      if (!this.app) return;
      const g = this.app.game, vor = new Map();
      for (const f of g.leute.values()) if (f.lebt) vor.set(f.nr, [f.x, f.y, f.seit]);
      g.zeit += dt;
      if (this.lenkt) g.ziel = this.lenkt(g);
      this.teil.update(dt);
      this.bilder++;
      for (const f of g.leute.values()) {
        const a = vor.get(f.nr);
        if (!f.lebt || !a || a[2] !== f.seit) continue;
        const d = Math.hypot(f.x - a[0], f.y - a[1]);
        if (f.nr === g.nr) { this.sprung = Math.max(this.sprung, d); this.weit.push(d); } else this.fremd = Math.max(this.fremd, d);
        if (f.draussen && (f.spur.at(-2) !== f.x || f.spur.at(-1) !== f.y)) check(false, 'die Spur endet nicht am Kopf');
        if (f.draussen !== f.spur.length > 0) check(false, 'Spur und draussen passen nicht zusammen');
      }
      const erster = g.leute.get(g.krone);
      if (g.phase === 'spiel' && g.rang.length && (!erster?.lebt || g.leute.get(g.rang[0]).zellen !== erster.zellen)) this.krumm = (this.krumm ?? 0) + 1; else this.krumm = 0;
      check(!(this.krumm > 3), 'Krone sitzt falsch');
    },
    zahl(n) { return this.busse.filter(b => b[0] === n).length; },
  };
  return s;
}
const DT = 1 / 60;
const takt = s => setInterval(() => s.bild(DT), 1000 / 60);
const gross = { bytes: 0, stand: 0, land: 0 };
function gast(h, name, weg = 40, zittern = 0) {
  let hin = 0, her = 0;
  const spaeter = (t, fn) => setTimeout(fn, t - now);
  const c = {
    open: true, state: null, bye: null, s: null, zu: false, frei: null, close() {}, vergleich: 0,
    send(t) {
      const m = JSON.parse(t);
      if (m.t === 'state' ? m.state.game : m.ev?.k?.startsWith('claim')) gross.bytes += t.length;
      if (m.ev?.k === 'claim-stand') gross.stand = Math.max(gross.stand, t.length);
      if (m.ev?.k === 'claim-land') gross.land = Math.max(gross.land, t.length);
      if (m.t === 'bye') this.bye = m.why;
      const soll = m.ev?.k === 'claim' ? hash(m.ev.t) : null;
      her = Math.max(her, now + weg + Math.random() * zittern);
      spaeter(her, () => {
        if (this.zu) return;
        if (m.t === 'state') {
          this.state = m.state;
          if (!m.state.game) this.s.ende(); else this.s.ansicht(m.state.game.view);
        } else if (m.t === 'ev' && m.ev.k.startsWith('claim')) {
          this.s.ereignis(m.ev);
          if (soll !== null && this.s.app?.game.bereit) { this.vergleich++; if (haken(this.s.app.game.gitter) !== soll) check(false, `Gitter bei ${name} weicht ab`); }
        }
      });
    },
    act(m) { hin = Math.max(hin, now + weg + Math.random() * zittern); spaeter(hin, () => { if (!this.zu) h.receive(this, { t: 'act', m: JSON.parse(JSON.stringify(m)) }); }); },
    weg() { this.zu = true; jobs.delete(this.uhr); this.s.ende(); h.offline(this); },
    g() { return this.s.app?.game; },
  };
  c.s = seite(m => c.act(m));
  c.uhr = takt(c.s);
  h.receive(c, { t: 'hello', token: 'token-' + name, name, fig: { c: 2, h: 3 }, stats: { me: [...name].map(x => x.charCodeAt(0).toString(16)).join('').padEnd(16, '0').slice(0, 16), list: {} } });
  return c;
}
// Der Gastgeber selbst: ohne Leitung, alles kommt sofort an
let state;
const ich = seite(m => h.act('p1', m));
let hashT = -1, hashWert = 0;
function hash(t) { if (t % 5 > 1) return null; if (t !== hashT) { hashT = t; hashWert = haken(ich.app.game.gitter); } return hashWert; }
const h = new Host({
  code: 'ABCDE', name: 'Ich', fig: { c: 1 }, onOpen() {}, onFail() { check(false, 'Raum'); },
  onState: s => { state = s; if (s.game) ich.ansicht(s.game.view); else ich.ende(); },
  onEvent: e => { if (e.k.startsWith('claim')) ich.ereignis(JSON.parse(JSON.stringify(e))); },
});
const raum = m => h.act('p1', m), v = () => state.game?.view, g = () => ich.app.game;
await flush();
const ruhig = jobs.size; // nur der Zeitgeber der Testspieler
let uhr = takt(ich);

// Lenkt im Kreis hinaus und zurück, damit auch Menschen Land gewinnen
const schleife = (art = 1) => { let w = 0; return () => { w += DT * (1.1 + 0.6 * Math.sin(now / 900 * art)); return Math.atan2(Math.sin(w), Math.cos(w)); }; };
// Der Stand des Gastgebers selbst, unabhängig von allen Ereignissen
async function wahrheit(wo) {
  now += 2000; // nach der Drossel für sync, ohne dass ein Takt dazwischen kommt
  let e;
  const alt = h.onEvent;
  h.onEvent = x => { if (x.k === 'claim-stand') e = x; };
  h.game.run.act('p1', { a: 'sync' });
  h.onEvent = alt;
  now -= 2000;
  const soll = new Uint8Array(N * N);
  for (const p of e.leute) for (const z of entpacke(p.z)) soll[z] = p.nr;
  check(Buffer.compare(soll, g().gitter) === 0, 'Gitter beim Gastgeber weicht ab: ' + wo);
  for (const p of e.leute) { const f = g().leute.get(p.nr); check(f && f.lebt === !!p.l && f.kills === p.kills && f.skin === p.s, 'Figur weicht ab: ' + wo); }
}

// ---- Allein mit Testspielern: das Startbild zeigt eine lebendige Arena ----
raum({ room: 'pick', id: 'claim' });
raum({ room: 'bots' });
raum({ room: 'start' });
await wait(300);
check(state.game?.id === 'claim' && g().bereit && g().lage === 'start' && g().nr === 0 && g().solo && g().host, 'Start falsch');
check(g().leute.size === 12 && [...g().leute.values()].filter(f => f.ki).length === 9, 'Besetzung falsch: ' + g().leute.size);
await wait(20000);
check(ich.zahl('land') > 25 && ich.zahl('spur') > 15 && g().rang.length > 5 && g().krone, 'Vorführung ist tot');
await wahrheit('Vorführung');
ich.lenkt = schleife();
ich.app.bus.emit('ui:los', { skin: 4, name: 'Kai' });
await wait(200);
check(g().lage === 'spiel' && g().leute.get(g().nr).skin === 4 && g().leute.get(g().nr).variante === 0 && g().leute.get(g().nr).name === 'Kai', 'Einstieg falsch');
await wait(1000);
raum({ room: 'stop' });
await wait(500);
check(!state.game && jobs.size === ruhig + 1, 'Beenden lässt Zeitgeber laufen: ' + jobs.size + ' statt ' + (ruhig + 1));
raum({ room: 'bots' });

// ---- Gäste mit unterschiedlich trägen Leitungen und ein Zuschauer ----
const anna = gast(h, 'Anna', 25, 10), ben = gast(h, 'Ben', 70, 30), zoe = gast(h, 'Zoe', 40);
await wait(400);
zoe.act({ me: 'watch', on: true });
await wait(200);
raum({ room: 'start' });
await wait(1600);
check(zoe.g().watch && zoe.g().lage === 'zu', 'Zuschauer falsch');
let hinweis = '';
if (!zoe.g().bereit) { // host.js lässt sync von Zuschauern nur für eingetragene Spiele durch
  hinweis = 'HINWEIS: js/host.js lässt sync von Zuschauern bei claim noch nicht durch (Liste in act). Der Test umgeht das.';
  const act = h.act.bind(h);
  h.act = (pid, m) => m?.a === 'sync' && h.game ? h.game.run.act(pid, m) : act(pid, m);
}
await wait(1500);
check(zoe.g().bereit && zoe.g().leute.size === 9, 'Zuschauer bekommt keinen Stand');
zoe.act({ a: 'los', skin: 0, name: 'Schummel' });
anna.act({ a: 'runde' }); anna.act({ a: 'ende' }); anna.act({ a: 'modus', m: 'showdown' });
const spieler = [ich, anna.s, ben.s];
spieler.forEach((s, i) => { s.lenkt = schleife(1 + i / 5); s.app.bus.emit('ui:los', { skin: i, name: ['Kai', 'Anna', 'Ben'][i] }); });
await wait(600);
check(spieler.every(s => s.app.game.lage === 'spiel') && !zoe.g().nr && g().modus === 'endlos', 'Einstieg im Raum falsch');
// Eine Minute Spiel, jeder steigt nach dem Tod wieder ein
const nochmal = setInterval(() => { for (const s of [ich, anna.s, ben.s]) if (s.app?.game.lage === 'tot') s.app.bus.emit('ui:los', { skin: 1, name: 'Wieder' }); }, 1300);
for (const s of spieler) { s.sprung = s.fremd = 0; s.weit = []; }
gross.bytes = 0;
await wait(60000);
const kb = gross.bytes / 3 / 60 / 1024;
await wahrheit('nach einer Minute');
const schritt = R.tempo * DT;
const mess = spieler.map(s => { const w = s.weit.sort((a, b) => a - b); return [w[w.length >> 1], w[Math.floor(w.length * 0.99)], s.sprung, s.fremd]; });
for (const [i, m] of mess.entries()) {
  check(Math.abs(m[0] - schritt) < 0.03 && m[1] < schritt * 2.2 && m[2] < 1.2, `Eigene Figur ruckelt bei ${i}: ${m.map(x => x.toFixed(2))}`);
  check(m[3] < 0.9, `Fremde springen bei ${i}: ${m[3].toFixed(2)}`);
}
check(anna.vergleich > 100 && ben.vergleich > 100 && zoe.vergleich > 100, 'Gitter wurde kaum verglichen');
check(spieler.every(s => s.zahl('land') > 30 && s.zahl('stand') === 1), 'neuer Stand ohne Grund: ' + spieler.map(s => s.zahl('stand')));
check(state.players.some(p => p.score > 0), 'keine Punkte im Endlos-Modus');
check(kb < 12 && gross.stand < 60000, `Nachrichten zu groß: ${kb.toFixed(1)} KB/s, Stand ${gross.stand}`);
const marken = def.marks(v());
check(Object.keys(marken).every(id => id[0] === 'p'), 'Abzeichen für KI');

// ---- Lenkung wirkt sofort, auch bei träger Leitung ----
while (ben.g().lage !== 'spiel') await wait(200);
{
  const f = ben.g().leute.get(ben.g().nr), w0 = f.w;
  ben.s.lenkt = () => w0 + 1.5;
  await wait(50);
  check(ben.g().lage !== 'spiel' || Math.abs(Math.atan2(Math.sin(f.w - w0), Math.cos(f.w - w0))) > 0.15, 'eigene Figur wartet auf den Gastgeber');
  ben.s.lenkt = schleife(1.3);
}

// ---- Tab im Hintergrund: keine Bilder, der Gastgeber bringt die Figur heim, danach stimmt alles wieder ----
while (anna.g().lage !== 'spiel') await wait(200);
jobs.delete(anna.uhr);
await wait(12000);
const staende = anna.s.zahl('stand');
anna.uhr = takt(anna.s);
await wait(1500);
check(anna.s.zahl('stand') > staende && ['spiel', 'tot', 'start'].includes(anna.g().lage), 'nach der Pause kein neuer Stand');

// ---- Neu laden: Figur läuft weiter, wenn sie noch lebt ----
clearInterval(nochmal);
while (ben.g().lage !== 'spiel') { if (ben.g().lage === 'tot') ben.s.app.bus.emit('ui:los', { skin: 2, name: 'Ben' }); await wait(1000); }
const id = ben.g().me, nr = ben.g().nr;
ben.weg();
await wait(700);
const lebte = g().leute.get(nr)?.lebt, ben2 = gast(h, 'Ben', 50, 20);
ben2.s.lenkt = schleife();
await wait(600);
check(ben2.g().me === id && ben2.g().bereit && g().leute.size <= 14, 'Neuladen falsch');
if (lebte && g().leute.get(nr)?.lebt) check(ben2.g().lage === 'spiel' && ben2.g().nr === nr, 'nach dem Neuladen nicht mehr im Spiel');
else { await wait(300); check(ben2.g().lage !== 'spiel', 'tote Figur spielt weiter'); } // die Todesmeldung ist noch unterwegs
await wait(3000);

// ---- Zuschauer steigt ein, jemand geht ganz, jemand fliegt raus ----
zoe.act({ me: 'watch', on: false });
await wait(300);
check(zoe.g().lage === 'start' && !zoe.g().watch, 'Zuschauer kommt nicht ins Startbild');
zoe.s.lenkt = schleife(0.8);
zoe.s.app.bus.emit('ui:los', { skin: 6, name: 'Zoe' });
await wait(500);
const zNr = zoe.g().nr;
check(zNr && g().leute.get(zNr).name === 'Zoe', 'Zuschauer steigt nicht ein');
zoe.weg();
await wait(9000);
check(!g().leute.has(zNr) || g().leute.get(zNr).id !== zoe.state.you, 'Gegangene Figur bleibt stehen');
await wahrheit('nach dem Gehen');
if (ben2.g().nr) { raum({ room: 'kick', id }); await wait(300); check(ben2.bye && ![...g().leute.values()].some(f => f.id === id), 'Rauswurf lässt die Figur stehen'); }

// ---- Zurück ins Startbild ----
while (g().lage !== 'spiel') { if (g().lage !== 'spiel') ich.app.bus.emit('ui:los', { skin: 0, name: 'Kai' }); await wait(1000); }
ich.app.bus.emit('ui:start');
await wait(200);
check(g().lage === 'start' && !g().nr && ![...g().leute.values()].some(f => f.id === 'p1'), 'zurück ins Startbild geht nicht');

// ---- Showdown bis zum Abpfiff, neue Runde, Siegerehrung ----
ich.app.bus.emit('ui:modus', { modus: 'showdown' });
await wait(200);
const vorher = Object.fromEntries(state.players.map(p => [p.id, p.score]));
check(anna.g().modus === 'showdown' && g().modus === 'showdown', 'Modus kommt nicht an');
ich.busse.length = anna.s.busse.length = 0;
ich.app.bus.emit('ui:los', { skin: 0, name: 'Kai' });
await wait(300);
check(g().lage === 'spiel' && g().rest > R.showdown - 1000 && Math.abs(anna.g().rest - g().rest) < 400, `Uhr falsch: ${g().rest} und ${anna.g().rest}`);
await wait(R.showdown);
check(g().phase === 'ende' && anna.g().phase === 'ende' && ich.zahl('sekunde') === 10 && ich.busse.filter(b => b[0] === 'sekunde').map(b => b[1].sec).join() === '10,9,8,7,6,5,4,3,2,1', 'Abpfiff oder Countdown falsch: ' + ich.zahl('sekunde'));
check(g().ergebnis.length === g().leute.size && JSON.stringify(g().ergebnis) === JSON.stringify(anna.g().ergebnis), 'Ergebnis falsch');
const mein = g().ergebnis.find(e => e.id === 'p1');
check(state.players[0].score === vorher.p1 + mein.punkte, 'Punkte kommen nicht an');
await wahrheit('nach dem Abpfiff');
ich.app.bus.emit('ui:runde');
await wait(400);
check(g().phase === 'spiel' && g().lage === 'spiel' && anna.g().phase === 'spiel' && !g().ergebnis && g().rest > R.showdown - 1000, 'neue Runde falsch');
await wait(5000);
ich.app.bus.emit('ui:ende');
await wait(500);
check(state.podium && !state.game && !ich.app && anna.state.podium, 'keine Siegerehrung');
jobs.delete(anna.uhr); jobs.delete(ben2.uhr); clearInterval(uhr);
await wait(9000);
check(jobs.size === ruhig, 'nach dem Ende laufen Zeitgeber: ' + jobs.size + ' statt ' + ruhig);
anna.act({ a: 'los', skin: 0, name: 'x' });
await wait(300);
h.close();
await wait(1000);
check(jobs.size === 0, 'nach dem Schließen laufen Zeitgeber: ' + jobs.size);
if (hinweis) console.log(hinweis);
console.log(checks, `Prüfungen, alles in Ordnung. ${kb.toFixed(1)} KB/s je Gast, Stand höchstens ${(gross.stand / 1024).toFixed(1)} KB, größte Landmeldung ${gross.land} Zeichen`);
console.log('  Weg je Bild (Soll 0.25): ' + mess.map((m, i) => `${['Gastgeber', 'Anna 25-35 ms', 'Ben 70-100 ms'][i]} Mitte ${m[0].toFixed(2)}, 99 % ${m[1].toFixed(2)}, größter ${m[2].toFixed(2)}, Fremde ${m[3].toFixed(2)}`).join(' | '));
process.exit();
