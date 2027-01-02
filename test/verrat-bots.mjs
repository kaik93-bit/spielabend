// Keller-Verräter, KI und Steuerung: viele Runden nur mit KI beim echten Gastgeber, simulierte Uhr, verteilt auf mehrere Kerne. Aufruf: node test/verrat-bots.mjs [Runden je Art]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { registerHooks } from 'node:module';
import { availableParallelism } from 'node:os';

const SORTEN = [
  { name: '1 Verräter, 6 Leute', verraeter: 1, ki: 5, teil: 1 },
  { name: '2 Verräter, 8 Leute', verraeter: 2, ki: 7, teil: 1 },
  { name: '1 Verräter, 8 Leute', verraeter: 1, ki: 7, teil: 0.25, frei: true },
  { name: '1 Verräter, 6 Leute, kurz', verraeter: 1, ki: 5, aufgaben: 3, abkling: 20, teil: 0.25, frei: true },
  { name: '2 Verräter, 8 Leute, lang', verraeter: 2, ki: 7, aufgaben: 6, abkling: 40, teil: 0.25, frei: true },
];
const pruef = (ok, was) => { if (!ok) throw new Error(was); };

if (isMainThread) {
  const jeArt = +process.argv[2] || 160, t0 = performance.now(), auftraege = [];
  SORTEN.forEach((s, art) => { for (let i = 0; i < jeArt * s.teil; i++) auftraege.push({ art, saat: 1000 * (art + 1) + i }); });
  const summe = SORTEN.map(() => ({ n: 0, kinder: 0, gruende: {}, dauer: 0, sitzungen: 0, raus: 0, richtig: 0, saecke: 0, schritt: 0, lang: 0, saetze: 0 })), proben = [];
  let fehler = null;
  try { await steuerung(); await mitMensch(); } catch (e) { console.error('FEHLER:', e.stack); process.exit(1); }
  await Promise.all(Array.from({ length: Math.min(8, Math.max(2, availableParallelism() - 4)) }, () => new Promise(fertig => {
    const w = new Worker(new URL(import.meta.url), { workerData: {} });
    const gib = () => { const a = fehler ? null : auftraege.shift(); w.postMessage(a ?? null); };
    w.on('message', r => {
      if (r.fehler) fehler ??= r.fehler;
      else if (r.art !== undefined) {
        const s = summe[r.art];
        s.n++; s.kinder += r.sieger === 'kinder'; s.gruende[r.grund] = (s.gruende[r.grund] ?? 0) + 1;
        for (const k of ['dauer', 'sitzungen', 'raus', 'richtig', 'saecke', 'schritt', 'saetze']) s[k] += r[k];
        s.lang = Math.max(s.lang, r.lang);
        if (r.probe) proben.push(...r.probe);
      }
      gib();
    });
    w.on('error', e => { fehler ??= e.stack; fertig(); });
    w.on('exit', fertig);
  })));
  if (fehler) { console.error('FEHLER:', fehler); process.exit(1); }
  if (process.argv[3]) console.log(proben.slice(0, 60).join('\n'));
  let gut = true;
  SORTEN.forEach((s, i) => {
    const r = summe[i], q = r.kinder / r.n * 100, ok = s.frei ? q >= 15 && q <= 85 : q >= 35 && q <= 65;
    gut &&= ok;
    console.log(`${ok ? 'ok    ' : 'FEHLER'} ${s.name}: Kellerkinder ${q.toFixed(0)} %, Verräter ${(100 - q).toFixed(0)} % (${r.n} Runden, ${JSON.stringify(r.gruende)}), im Schnitt ${(r.dauer / r.n).toFixed(0)} s, ${(r.sitzungen / r.n).toFixed(1)} Sitzungen, ${(r.saecke / r.n).toFixed(1)} Säcke, ${(r.saetze / (r.sitzungen || 1)).toFixed(1)} Sätze je Sitzung, Rauswurf trifft ${(r.richtig / (r.raus || 1) * 100).toFixed(0)} %, je Schritt ${(r.schritt / r.n).toFixed(3)} ms, längster ${r.lang.toFixed(1)} ms`);
    if (r.schritt / r.n > 1) { gut = false; console.error('FEHLER: zu langsam je Schritt'); }
  });
  console.log(`${((performance.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(gut ? 0 : 1);
}

// ---- Steuerung mit nachgebautem app ----
async function steuerung() {
  const fenster_ = new EventTarget(), dok = Object.assign(new EventTarget(), { activeElement: null, hidden: false });
  Object.assign(globalThis, { addEventListener: fenster_.addEventListener.bind(fenster_), document: dok, matchMedia: () => ({ matches: true }) });
  const { createSteuerung, lukeIn } = await import('../js/verrat/steuerung.js');
  const { createBus, R } = await import('../js/verrat/basis.js');
  const { KACHEL, W, H, LUKEN, RAEUME, TUEREN, STATIONEN, weg } = await import('../js/verrat/karte.js');
  const bus = createBus(), gesendet = [], m = { nr: 1, x: 30.5, y: 24.5, lebt: true };
  bus.on('ui:tat', e => gesendet.push(e.was)); bus.on('ui:sende', e => gesendet.push(e));
  const canvas = Object.assign(new EventTarget(), { style: {}, getBoundingClientRect: () => ({ left: 10, top: 20, width: 400, height: 800 }) }), root = new EventTarget();
  const game = { nr: 1, phase: 'spiel', watch: false, paused: false, zu: new Set(), leute: new Map([[1, m]]), ich: { rolle: 'verraeter', lebt: true, luke: null } };
  const fenster = { name: null, frei: false, zu() { this.name = null; this.frei = false; } };
  const teil = createSteuerung({ canvas, root, bus, game, fenster, buehne: { h: 800 } });
  const taste = (art, code, mehr = {}) => { const e = Object.assign(new Event(art, { cancelable: true }), { code }, mehr); fenster_.dispatchEvent(e); return e; };
  const finger = (ziel, art, x, y, id = 1, typ = 'touch') => ziel.dispatchEvent(Object.assign(new Event(art), { pointerType: typ, pointerId: id, clientX: x, clientY: y }));
  const lauf = (s, dt = 1 / 60) => { const x = m.x, y = m.y; for (let t = 0; t < s - 1e-9; t += dt) teil.update(dt); return Math.hypot(m.x - x, m.y - y); };
  const hin = (x, y) => { m.x = x; m.y = y; }, nahe = (a, b, wo) => pruef(Math.abs(a - b) < 0.12, `${wo}: ${a} statt ${b}`);

  pruef(taste('keydown', 'KeyD').defaultPrevented, 'Lauftaste nicht abgefangen');
  nahe(lauf(0.5), R.tempo / 2, 'Tempo geradeaus'); pruef(m.laeuft && !m.links, 'läuft nach rechts');
  hin(30.5, 23.5); taste('keydown', 'ArrowDown'); nahe(lauf(0.3), R.tempo * 0.3, 'Tempo schräg');
  taste('keyup', 'KeyD'); taste('keyup', 'ArrowDown'); pruef(lauf(0.2) === 0 && !m.laeuft, 'bleibt nach dem Loslassen stehen');
  hin(30.5, 23.5); taste('keydown', 'KeyA'); lauf(0.1); pruef(m.links, 'schaut nach links'); fenster_.dispatchEvent(new Event('blur')); pruef(lauf(0.2) === 0, 'Fenster verlassen hält an');
  // Fenster, Pause, Sitzung, Tippen
  taste('keydown', 'KeyD'); fenster.name = 'aufgabe'; pruef(lauf(0.2) === 0, 'steht bei offenem Fenster'); fenster.frei = true; pruef(lauf(0.1) > 0, 'läuft bei freiem Fenster');
  taste('keydown', 'Escape'); pruef(!fenster.name, 'Esc schließt');
  for (const ph of ['sitzung', 'rollen', 'ende', 'alarm']) { game.phase = ph; pruef(lauf(0.1) === 0, 'steht in ' + ph); }
  game.phase = 'spiel'; game.paused = true; pruef(lauf(0.1) === 0, 'steht in der Pause'); game.paused = false; taste('keyup', 'KeyD');
  dok.activeElement = { matches: q => q.includes('input') }; pruef(!taste('keydown', 'KeyW').defaultPrevented && lauf(0.1) === 0, 'Tippen ins Feld läuft nicht'); dok.activeElement = null;
  // Taten
  gesendet.length = 0;
  for (const c of ['KeyE', 'Space', 'KeyR', 'KeyQ', 'KeyF', 'KeyV', 'KeyC', 'Tab']) { taste('keydown', c); taste('keydown', c, { repeat: true }); taste('keyup', c); }
  pruef(gesendet.join() === 'nutzen,nutzen,melden,einsacken,luke,luke,sabotage,sabotage', 'Tatentasten: ' + gesendet);
  game.ich.rolle = 'kind'; pruef(!taste('keydown', 'Tab').defaultPrevented, 'Tab bleibt für Kellerkinder normal'); game.ich.rolle = 'verraeter';
  // Luken: Taste und Wisch wechseln im selben Netz in die passende Richtung, niemand läuft
  for (const l of LUKEN) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = lukeIn(l.id, x, y); if (n !== null) pruef(LUKEN[n].netz === l.netz && n !== l.id && (LUKEN[n].x - l.x) * x + (LUKEN[n].y - l.y) * y > 0, 'Luke in falscher Richtung'); }
  for (const l of LUKEN) pruef([[1, 0], [-1, 0], [0, 1], [0, -1]].some(r => lukeIn(l.id, ...r) !== null), 'Luke ohne Ausweg ' + l.id);
  game.ich.luke = 0; gesendet.length = 0; taste('keydown', 'KeyS'); taste('keydown', 'KeyS', { repeat: true }); pruef(gesendet.length === 1 && gesendet[0].a === 'luke' && lauf(0.2) === 0, 'Lukenwechsel mit Taste'); taste('keyup', 'KeyS');
  gesendet.length = 0; finger(root, 'pointerdown', 100, 700); finger(fenster_, 'pointermove', 100, 760); lauf(0.3); pruef(gesendet.length === 1, 'ein Wisch ist ein Lukenwechsel'); finger(fenster_, 'pointerup', 100, 760);
  game.ich.luke = null;
  // Stick
  hin(30.5, 24.5); finger(root, 'pointerdown', 100, 700); pruef(lauf(0.1) === 0, 'Aufsetzen allein läuft nicht');
  finger(fenster_, 'pointermove', 160, 700); nahe(lauf(0.5), R.tempo / 2, 'Stick ganz gedrückt'); hin(30.5, 24.5);
  finger(fenster_, 'pointermove', 118, 700, 2); nahe(lauf(0.2), R.tempo * 0.2, 'fremder Finger stört nicht'); hin(30.5, 24.5);
  finger(fenster_, 'pointermove', 118, 700); const sacht = lauf(0.5); pruef(sacht > 0.5 && sacht < R.tempo * 0.4, 'sachter Stick läuft langsam'); finger(fenster_, 'pointerup', 118, 700); pruef(lauf(0.1) === 0, 'Finger weg hält an');
  for (const [x, y, typ] of [[380, 700, 'touch'], [100, 60, 'touch'], [100, 700, 'mouse']]) { finger(root, 'pointerdown', x, y, 1, typ); finger(fenster_, 'pointermove', x + 50, y); pruef(lauf(0.1) === 0, 'Stick nur links unten und nur mit dem Finger'); finger(fenster_, 'pointerup', x, y); }
  // Kollision: wildes Laufen von überall, nie in Wand oder Möbel, auch bei 20 Bildern; zu heißt zu; Geister dürfen durch
  const voll = (x, y) => { const r = R.radius - 0.02; for (const [a, b] of [[-r, 0], [r, 0], [0, -r], [0, r]]) if (KACHEL[((y + b) | 0) * W + ((x + a) | 0)] !== 1) return true; return false; };
  for (const s of STATIONEN) {
    const p = weg(30.5, 24.5, s.x, s.y, game.zu).at(-1); pruef(p, 'kein Weg zu Station ' + s.id); hin(...p);
    for (let i = 0; i < 60; i++) { const t = ['KeyW', 'KeyA', 'KeyS', 'KeyD'].filter(() => Math.random() < 0.4); t.forEach(c => taste('keydown', c)); lauf(0.3, 0.05); t.forEach(c => taste('keyup', c)); pruef(!voll(m.x, m.y), `Figur steckt bei ${m.x}, ${m.y}`); }
  }
  const d = TUEREN.find(t => t.w === 1), r = RAEUME.find(q => q.id === d.raum), rechts = d.x > r.x + r.w / 2;
  hin(d.x + (rechts ? -1.5 : 2.5), d.y + 1.5); game.zu.add(d.id); taste('keydown', rechts ? 'KeyD' : 'KeyA'); lauf(1); pruef(rechts ? m.x < d.x : m.x > d.x + 1, 'geschlossene Tür hält'); pruef(!m.laeuft, 'gegen die Tür drücken ist kein Laufen');
  game.zu.clear(); lauf(0.6); pruef(rechts ? m.x > d.x : m.x < d.x + 1, 'offene Tür lässt durch'); taste('keyup', 'KeyD'); taste('keyup', 'KeyA');
  m.lebt = false; hin(2, 2); taste('keydown', 'KeyS'); nahe(lauf(1), R.geist, 'Geist schwebt'); lauf(20); pruef(m.y <= H - 1, 'Geist bleibt im Keller');
  teil.dispose(); pruef(!taste('keydown', 'KeyD').defaultPrevented, 'dispose räumt die Tasten weg');
  console.log('ok     Steuerung: Tasten, Stick, Luken, Fenster, Türen, Kollision');
}

// ---- Ein Mensch am Tisch: die KI hört auf ihn und antwortet ----
async function mitMensch() {
  const { create } = await import('../js/verrat/regeln.js'), { R } = await import('../js/verrat/basis.js');
  let antwort = 0, folgt = 0, lager = 0;
  for (let n = 0; n < 24; n++) {
    let now = 1e6, takt;
    const raum = create({ now: () => now, online: () => ['h'], isOnline: () => true, name: () => 'Kai', isBot: () => false, fig: () => null, hostId: 'h', every: (_, f) => { takt = f; }, phase() {}, left: () => 0, update() {}, to() {}, emit() {}, score() {}, finish() {} }, { verraeter: 1, ki: 5 });
    const bis = (p, max = 60) => { for (let i = 0; i < max * 30; i++) { now += R.takt; takt(); if (raum.view('h').phase === p) return true; } return false; };
    raum.act('h', { a: 'start' }); pruef(bis('spiel'), 'Runde beginnt');
    for (let i = 0; i < 17 * 30 && raum.view('h').phase === 'spiel'; i++) { now += R.takt; takt(); }
    raum.act('h', { a: 'glocke' });
    if (!bis('sitzung', 5)) continue;
    const v = raum.view('h'), wen = v.leute.find(l => l.ki && l.lebt);
    for (let i = 0; i < 30; i++) { now += R.takt; takt(); }
    raum.act('h', { a: 'sag', t: `${wen.name} ist aus der Luke gekrochen, hab ich gesehen!` });
    for (const t of ['((((', '<b>wo</b>?', '\\p{L}+*?', 'x'.repeat(5000)]) { for (let i = 0; i < 24; i++) { now += R.takt; takt(); } raum.act('h', { a: 'sag', t }); }
    bis('ergebnis', 90);
    const s = raum.save().sitzung; lager++;
    antwort += s.chat.some(c => c.nr === wen.nr && /Kai|Ich|ich|War /.test(c.t));
    folgt += s.ergebnis.filter(([wer, w]) => wer !== v.nr && w === wen.nr).length > 0;
  }
  pruef(lager >= 12 && antwort / lager > 0.7, `Beschuldigte antworten zu selten: ${antwort} von ${lager}`);
  pruef(folgt / lager > 0.3, `Niemand hört auf Menschen: ${folgt} von ${lager}`);
  console.log(`ok     Mensch am Tisch: ${antwort} von ${lager} Beschuldigten antworten, in ${folgt} Sitzungen stimmt jemand mit`);
}

// ---- Arbeiter ----
// Zwischen Gastgeber und KI sitzt ein Aufpasser: Wer Fremdes liest, das die Figur nicht wissen kann, fliegt auf.
registerHooks({
  resolve(s, c, weiter) { return s === './bots.js' && c.parentURL?.endsWith('/regeln.js') ? { url: new URL('../js/verrat/bots.js?aufpasser', import.meta.url).href, shortCircuit: true } : weiter(s, c); },
  load(u, c, weiter) { return u.endsWith('?aufpasser') ? { format: 'module', shortCircuit: true, source: `import { createBots as echt } from ${JSON.stringify(u.replace('?aufpasser', ''))}; export const createBots = api => globalThis.aufpasser(echt, api);` } : weiter(u, c); },
});
const OFFEN = new Set(['id', 'nr', 'name', 'farbe', 'skin', 'ki', 'auto', 'dabei']);
const mess = { ms: 0, n: 0, lang: 0 };
let aktiv = null, strengAus = false;
globalThis.aufpasser = (echt, api) => {
  const huellen = new WeakMap(), kern = new WeakMap();
  const darf = (m, k) => strengAus || typeof k !== 'string' || OFFEN.has(k) || m === aktiv || (k === 'rolle' && (aktiv?.rolle === 'verraeter' && m.rolle === 'verraeter' || (api.phase === 'rauswurf' && !m.lebt))) || (k === 'lebt' && api.phase !== 'spiel');
  const huelle = m => {
    let h = huellen.get(m);
    if (!h) { huellen.set(m, h = new Proxy(m, { get(o, k) { if (k === 'rolle' && aktiv?.rolle === 'verraeter' && !darf(o, k)) return 'kind'; pruef(darf(o, k), `${aktiv?.name} liest ${String(k)} von ${o.name} in ${api.phase}`); return o[k]; }, set() { throw new Error('KI schreibt an einer Figur'); } })); kern.set(h, m); }
    return h;
  };
  let tiefe = 0;
  const men = {
    get size() { return api.men.size; },
    *values() { // die äußere Schleife bestimmt, wer gerade denkt
      const aussen = tiefe++ === 0, vor = aktiv;
      try { for (const m of api.men.values()) { if (aussen) aktiv = m; yield huelle(m); } } finally { tiefe--; if (aussen) aktiv = vor; }
    },
  };
  const a = Object.create(api, {
    men: { value: men },
    act: { value: (m, e) => { const k = kern.get(m); pruef(k === aktiv, 'KI handelt für eine fremde Figur'); return api.act(k, e); } },
    laufe: { value: (m, x, y, dt) => { const k = kern.get(m); pruef(k === aktiv, 'KI bewegt eine fremde Figur'); return api.laufe(k, x, y, dt); } },
    sieht: { value: m => { const k = kern.get(m); pruef(k === aktiv, 'KI schaut mit fremden Augen'); const v = api.sieht(k); return { leute: v.leute.map(o => new Proxy({ nr: o.nr, x: o.x, y: o.y, name: o.name, farbe: o.farbe }, { get(t, f) { pruef(typeof f !== 'string' || f in t, 'KI liest an Gesehenem: ' + String(f)); return t[f]; } })), saecke: v.saecke.map(s => ({ ...s })) }; } },
    sitzung: { get() { const s = api.sitzung; return s && { ...s, stimmen: { has: nr => s.stimmen.has(nr), get size() { return s.stimmen.size; } } }; } },
  });
  const bots = echt(a);
  return { ...bots, update(dt) {
    // Chatten verteilt eine Aussage an alle Köpfe am Tisch; jeder liest dabei nur seine eigene Rolle
    strengAus = api.phase === 'sitzung' || api.phase === 'alarm' || api.phase === 'rauswurf';
    const t = performance.now();
    bots.update(dt);
    const d = performance.now() - t;
    mess.ms += d; mess.n++; if (mess.n > 3000) mess.lang = Math.max(mess.lang, d);
  } };
};
const { create } = await import('../js/verrat/regeln.js');
const { SAETZE } = await import('../js/verrat/bots.js');
const { R, KI_NAMEN } = await import('../js/verrat/basis.js');
const { KACHEL, W } = await import('../js/verrat/karte.js');
const SPRACHE = /undefined|null|NaN|\b(ORT|TUN)\b|\b[NOV]\b/;

function runde({ art, saat }) {
  let s = saat * 2654435761 >>> 0; // fester Zufall: jeder Lauf ist gleich
  Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  let now = 1e6, takt = null, istKi = false, raum;
  const ctx = { now: () => now, online: () => ['h'], isOnline: () => true, name: () => 'Kai', isBot: () => istKi, fig: () => null, hostId: 'h', every: (_, f) => { takt = f; }, phase() {}, left: () => 0, update() {}, to() {}, emit() {}, score() {}, finish() {} };
  const regeln = Object.fromEntries(Object.entries(SORTEN[art]).filter(([k]) => ['verraeter', 'ki', 'aufgaben', 'abkling'].includes(k)));
  raum = create(ctx, regeln);
  for (let i = 0; i < 90; i++) { now += R.takt; takt(); } // kurz durch die Lobby laufen
  raum.act('h', { a: 'start' });
  istKi = true; raum.changed();
  const out = { art, sitzungen: 0, raus: 0, richtig: 0, saecke: 0, saetze: 0, probe: saat % 1000 < 2 ? ['---- ' + SORTEN[art].name] : null }, ruhe = new Map();
  mess.ms = mess.n = 0;
  let alt = '', chat = 0, sicherung = false, v, letzterSchritt = now;
  const start = now;
  for (;;) {
    now += R.takt; takt();
    v = raum.view('h');
    if (v.phase !== alt) {
      if (v.phase === 'sitzung') { out.sitzungen++; chat = 0; }
      if (v.phase === 'rauswurf') { if (v.rauswurf.nr) { out.raus++; out.richtig += v.rauswurf.verraeter; } out.probe?.push(`   => ${v.rauswurf.nr ? v.leute.find(l => l.nr === v.rauswurf.nr).name + (v.rauswurf.verraeter ? ' war ein Verräter' : ' war unschuldig') : v.rauswurf.grund}`); }
      alt = v.phase; ruhe.clear(); letzterSchritt = now;
    }
    if (v.phase === 'ende') break;
    const men = Math.round(now / R.takt) % 30 === 0 ? raum.save().men : [];
    if (v.phase === 'spiel') for (const m of men) { // jede Sekunde: steckt jemand fest oder in der Wand?
      const r = ruhe.get(m.nr);
      if (m.lebt && m.luke === null) pruef(KACHEL[(m.y | 0) * W + (m.x | 0)] === 1, `${m.name} steckt in der Wand`);
      if (!r || Math.hypot(r.x - m.x, r.y - m.y) > 0.3) ruhe.set(m.nr, { x: m.x, y: m.y, t: now });
      else pruef(now - r.t < 30000, `${m.name} (${m.rolle}, lebt ${m.lebt}) steht seit 30 s bei ${m.x.toFixed(1)}, ${m.y.toFixed(1)}: ` + JSON.stringify(raum.save().bots.koepfe.find(b => b.nr === m.nr).ziel));
    }
    if (v.phase === 'sitzung') {
      const l = raum.save().sitzung.chat;
      for (; chat < l.length; chat++) { const c = l[chat]; out.saetze++; pruef(!SPRACHE.test(c.t) && c.t.length < R.chat, 'kaputter Satz: ' + c.t); out.probe?.push(`${v.leute.find(p => p.nr === c.nr).name}${c.geist ? ' (Geist)' : ''}: ${c.t}`); }
    }
    // Mitten in Runde und Sitzung sichern und weiterspielen
    if (saat % 8 === 0 && !sicherung && v.phase === (saat % 16 ? 'spiel' : 'sitzung') && now - letzterSchritt > 9000) {
      sicherung = true;
      const roh = raum.save(), text = JSON.stringify(roh);
      pruef(JSON.stringify(JSON.parse(text).bots) === JSON.stringify(roh.bots) && !/null,"NaN"/.test(text), 'Sicherung ist kein reines JSON');
      const koepfe = JSON.parse(text).bots.koepfe;
      raum = create(ctx, regeln, JSON.parse(text));
      pruef(JSON.stringify(raum.save().bots.koepfe) === JSON.stringify(koepfe), 'Gedächtnis nach dem Laden anders');
      ruhe.clear();
    }
    pruef(now - start < 45 * 60000, 'Runde endet nicht');
  }
  out.saecke = raum.save().men.reduce((n, m) => n + m.saecke, 0);
  return { ...out, sieger: v.ende.sieger, grund: v.ende.grund, dauer: (now - start) / 1000, schritt: mess.ms / mess.n, lang: mess.lang };
}
const LANG = KI_NAMEN.reduce((a, b) => b.length > a.length ? b : a);
for (const [art, l] of Object.entries(SAETZE)) pruef(l.some(s => s.replace(/\b[NOV]\b/g, LANG).replace(/\bORT\b/, 'im Gang bei der Gaming-Ecke').replace(/\bTUN\b/, 'auf einen Ladebalken gestarrt').length < R.chat), 'Kein kurzer Satz für ' + art);
parentPort.on('message', a => {
  if (!a) return parentPort.close();
  try { parentPort.postMessage(runde(a)); } catch (e) { parentPort.postMessage({ fehler: `Runde ${JSON.stringify(a)}: ${e.stack}` }); }
});
parentPort.postMessage({});
