// Keller-Claim: der Teil des Gastgebers. Hält die Welt im Takt, lässt Leute ein und aus, zählt Punkte. Vertrag: docs/claim.md
// Ohne DOM. Alles, was über act kommt, gilt als unsicher.
import { R, prozent, packe, dreh } from './basis.js';
import { createWelt } from './welt.js';
import { createBots } from './bots.js';
import { SKINS, VARIANTEN } from './skins.js';

const VOLL = 14;            // höchstens so viele Figuren
const RUECKSTAND = 500;     // mehr verpasste Zeit wird nicht aufgeholt (ms)
const ZEIGEN = 1000, SYNC = 900;
const STUMM = 2500;         // so lange ohne Lenkung (Tab im Hintergrund, lädt neu), dann läuft die Figur allein nach Hause
const JE_SEK = 22, STAU = 6; // Lenkbefehle: Dauertakt und was sich in der Leitung stauen darf
const MODI = ['endlos', 'showdown'];
const FEIN = 50, WFEIN = 100; // Ganzzahlen im Netz: 1/50 Einheit, 1/100 rad
const NAMEN = ['Rostlaube', 'Kabelsalat', 'Kellerassel', 'Staubfänger', 'Moderator', 'Gurkenglas', 'Kohlenkalle', 'Spinnweb-Sven',
  'Heizungs-Heinz', 'Sicherungs-Susi', 'Rohrzange', 'Waschküche', 'Ratten-Rita', 'Flaschenpost', 'Lichtschalter', 'Partykeller', 'Dosen-Doris', 'Feuchter Fred'];

const mischen = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const r1 = v => Math.round(v * 10) / 10;
const ganz = v => Math.round(v * FEIN);
// Name aus dem Netz: keine Steuerzeichen und keine Zeichen, die die Schreibrichtung drehen
const sauber = v => typeof v !== 'string' ? '' : [...v.slice(0, 200).toWellFormed().replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();

// alt: Stand aus save(), wenn ein anderer Gastgeber übernimmt
export function create(ctx, settings, alt) {
  const welt = createWelt(), bots = createBots(welt);
  const men = new Map(), fig = new Map();      // id -> Mitspieler oder KI, Nummer im Gitter -> dasselbe
  const namen = mischen([...NAMEN]), fragt = new Map();
  const jetzt = ctx.now ?? Date.now;           // Spielzeit, steht in der Pause still
  let modus = MODI.includes(settings.modus) ? settings.modus : 'endlos', phase = 'spiel';
  let last = jetzt(), rueck = 0, zeit = 0, offen = 0, krone = 0, gezeigt = last, kiNr = 0, ergebnis = null, laeuft = false; // laeuft: Showdown-Uhr

  const lebt = m => !!m.nr && !!welt.leute.get(m.nr)?.lebt;
  const rest = () => laeuft && phase === 'spiel' ? Math.round(ctx.left()) : 0;
  const zeig = () => { gezeigt = jetzt(); ctx.update(); };

  // ---- Wer dabei ist ----
  function neu(id, name, ki, auto) {
    const m = { id, name, ki, auto, nr: 0, skin: 0, variante: 0, kills: 0, runde: 0, max: 0, seit: 0, tot: -Infinity, will: auto, best: 0, hilf: false, gehoert: 0, eimer: STAU, at: 0, ack: 0 };
    men.set(id, m);
    if (auto) aussehen(m, null);
    return m;
  }
  // Wunsch eines Menschen: genau dieser Skin im Original. Die KI nimmt nur Varianten, damit Originale frei bleiben.
  function aussehen(m, wunsch) {
    const weg = new Set(), skins = new Map();
    for (const o of men.values()) if (o !== m && (o.auto || o.nr || o.will)) { weg.add(o.skin * VARIANTEN + o.variante); skins.set(o.skin, (skins.get(o.skin) ?? 0) + 1); }
    let beste = null, wert = Infinity;
    SKINS.forEach((s, skin) => {
      if (m.auto && !s.frei) return;
      for (let v = 0; v < VARIANTEN; v++) {
        if (weg.has(skin * VARIANTEN + v)) continue;
        const w = m.auto ? (skins.get(skin) ?? 0) * 10 + (v ? 0 : 100) + Math.random() : (skin === wunsch ? 0 : 100 + (s.frei ? 0 : 50) + (skins.get(skin) ?? 0) * 10) + v;
        if (w < wert) { wert = w; beste = [skin, v]; }
      }
    });
    [m.skin, m.variante] = beste ?? [0, 0];
  }
  function eindeutig(name, m) {
    const da = new Set([...men.values()].filter(o => o !== m && (o.auto || o.nr || o.will)).map(o => o.name));
    let n = name;
    for (let i = 2; da.has(n); i++) n = `${[...name].slice(0, 13).join('').trim()} ${i}`;
    return n;
  }
  function rein(m) {
    if (!m.nr) { let nr = 1; while (fig.has(nr)) nr++; m.nr = nr; fig.set(nr, m); }
    const { f, neu: zellen } = welt.rein(m.nr);
    Object.assign(m, { kills: 0, max: welt.anteil(m.nr), seit: zeit, will: false, hilf: false, gehoert: jetzt() });
    if (m.auto) bots.rein(m.nr);
    ctx.emit({ k: 'claim-da', t: Math.round(zeit), nr: m.nr, id: m.id, name: m.name, ki: +m.ki, s: m.skin, v: m.variante, x: ganz(f.x), y: ganz(f.y), w: Math.round(f.w * WFEIN), z: packe(zellen) });
    kroneNeu();
  }
  // Verlässt das Spiel ganz, die Nummer wird frei
  function weg(m) {
    m.will = false;
    if (!m.nr) return;
    werte(m);
    const nr = m.nr;
    bots.raus(nr);
    welt.raus(nr);
    fig.delete(nr);
    m.nr = 0;
    ctx.emit({ k: 'claim-weg', nr });
    kroneNeu();
  }
  function besetzung() {
    const da = ctx.online();
    for (const m of [...men.values()]) if (!m.ki && !da.includes(m.id)) { weg(m); if (m.auto) men.delete(m.id); }
    for (const id of da) if (!men.has(id)) neu(id, eindeutig(ctx.name(id), null), false, ctx.isBot(id));
    const ki = [...men.values()].filter(m => m.ki), soll = Math.max(0, Math.min(settings.ki | 0, VOLL - da.length));
    // Zu viele: erst Tote, dann die Kleinsten
    ki.sort((a, b) => (lebt(a) ? welt.leute.get(a.nr).zellen : -1) - (lebt(b) ? welt.leute.get(b.nr).zellen : -1));
    for (const m of ki.splice(0, Math.max(0, ki.length - soll))) { weg(m); men.delete(m.id); namen.push(m.name); }
    for (let i = ki.length; i < soll; i++) neu('k' + ++kiNr, eindeutig(namen.shift(), null), true, true);
  }

  // ---- Punkte ----
  // Endlos: Das beste Leben zählt. Gutgeschrieben wird laufend, damit die Spielerliste mitzählt.
  function werte(m) {
    if (m.ki || modus !== 'endlos' || !m.nr) return;
    const p = Math.round(m.max * R.jeProzent + m.kills * R.jeKill);
    if (p > m.best) { ctx.score(m.id, p - m.best); m.best = p; }
  }
  function abrechnen() {
    ergebnis = [...fig.values()].map(m => {
      const anteil = lebt(m) ? welt.anteil(m.nr) : 0;
      return { nr: m.nr, id: m.id, name: m.name, ki: m.ki, skin: m.skin, variante: m.variante, anteil: Math.round(anteil * 100) / 100, kills: m.runde, punkte: Math.round(anteil * R.jeProzent + m.runde * R.jeKill) };
    }).sort((a, b) => b.punkte - a.punkte || b.anteil - a.anteil || a.nr - b.nr);
    for (const e of ergebnis) if (!e.ki && e.punkte) ctx.score(e.id, e.punkte);
  }
  function abpfiff() {
    if (phase !== 'spiel') return;
    netz();
    phase = 'ende';
    laeuft = false;
    abrechnen();
    ctx.emit({ k: 'claim-ende', erg: ergebnis });
    ctx.phase(R.schluss, () => ctx.finish());
    zeig();
  }
  function runde(neuer = modus) {
    for (const m of fig.values()) werte(m);
    const vorher = phase, wieder = [...men.values()].filter(m => m.auto || m.will || (m.nr && (vorher === 'ende' || lebt(m))));
    for (const m of fig.values()) { bots.raus(m.nr); welt.raus(m.nr); }
    modus = neuer;
    phase = 'spiel';
    ergebnis = null;
    krone = rueck = offen = 0;
    last = jetzt();
    for (const m of men.values()) Object.assign(m, { kills: 0, runde: 0, max: 0, tot: -Infinity });
    // Die Uhr läuft erst, wenn ein Mensch mitspielt. Bis dahin ist es die Vorführung hinter dem Startbild.
    laeuft = modus === 'showdown' && wieder.some(m => !m.auto);
    ctx.phase(laeuft ? R.showdown : 0, abpfiff);
    ctx.emit({ k: 'claim-runde', modus, rest: rest() });
    for (const m of mischen(wieder)) rein(m);
    zeig();
  }

  // ---- Ablauf ----
  function kroneNeu() {
    let top = welt.leute.get(krone)?.lebt ? krone : 0, zellen = top ? welt.leute.get(top).zellen : 0;
    for (const nr of fig.keys()) { const f = welt.leute.get(nr); if (f?.lebt && f.zellen > zellen) { top = nr; zellen = f.zellen; } }
    if (top !== krone) ctx.emit({ k: 'claim-krone', nr: krone = top });
  }
  function stirbt(e, vorher) {
    const m = fig.get(e.nr);
    if (!m) return;
    let platz = 1, leute = 1;
    for (const nr of fig.keys()) { const f = welt.leute.get(nr); if (nr !== e.nr && f?.lebt) { leute++; if (f.zellen > vorher) platz++; } }
    m.tot = zeit;
    m.will = m.auto;
    m.pause = R.wieder + 600 + Math.random() * 2200; // die KI lässt sich etwas Zeit
    if (m.auto) bots.raus(m.nr); else if (m.hilf) { bots.raus(m.nr); m.hilf = false; }
    werte(m);
    ctx.emit({ k: 'claim-tot', nr: e.nr, von: e.von || 0, grund: e.grund, x: ganz(e.x), y: ganz(e.y), l: [Math.round(m.max * 100) / 100, m.kills, platz, leute, Math.round((zeit - m.seit) / 1000)] });
  }
  function schritt() {
    zeit += R.takt;
    const t = jetzt();
    for (const m of men.values()) {
      if (m.will && zeit - m.tot >= (m.auto ? m.pause ?? 0 : R.wieder)) rein(m);
      else if (!m.auto && !m.hilf && lebt(m) && t - m.gehoert > STUMM) { m.hilf = true; bots.rein(m.nr, 'heim'); }
    }
    bots.update(R.takt / 1000);
    const evs = welt.schritt(R.takt / 1000);
    // Erst alle Kills zählen: Bei einem Kopfstoß bekommen ihn auch die, die selbst fallen
    for (const e of evs) if (e.art === 'tot' && e.von && e.von !== e.nr) { const v = fig.get(e.von); if (v) { v.kills++; v.runde++; } }
    for (const e of evs) {
      if (e.art === 'land') {
        const m = fig.get(e.nr);
        if (m) m.max = Math.max(m.max, welt.anteil(e.nr));
        if (e.neu.length || m) ctx.emit({ k: 'claim-land', nr: e.nr, z: packe(e.neu) });
      } else if (e.art === 'tot') stirbt(e, e.alt?.length ?? 0);
    }
    if (evs.length) kroneNeu();
    offen++;
  }
  // flache Liste: nr, x, y, w, Zeichen (1 draußen, 2 geschützt, ab 4 zuletzt gehörte Lenkung)
  const zeichen = (m, f) => +!!f.draussen | (f.schutz > 0) << 1 | m.ack << 2;
  function netz() {
    offen = 0;
    const p = [];
    for (const [nr, m] of fig) { const f = welt.leute.get(nr); if (f?.lebt) p.push(nr, ganz(f.x), ganz(f.y), Math.round(dreh(f.w) * WFEIN), zeichen(m, f)); }
    ctx.emit({ k: 'claim', t: Math.round(zeit), p });
  }
  function takt() {
    const t = jetzt(), lang = Math.max(0, t - last);
    last = t;
    if (phase !== 'spiel') return;
    rueck = Math.min(RUECKSTAND, rueck + lang);
    while (rueck >= R.takt) { rueck -= R.takt; schritt(); }
    if (offen >= R.netz) netz();
    if (Math.abs(t - gezeigt) >= ZEIGEN) { for (const m of fig.values()) werte(m); zeig(); }
  }

  // ---- Nachrichten ----
  function stand(pid) {
    const zellen = new Map([...fig.keys()].map(nr => [nr, []])), g = welt.gitter;
    for (let i = 0; i < g.length; i++) if (g[i]) zellen.get(g[i])?.push(i);
    ctx.to(pid, {
      k: 'claim-stand', t: Math.round(zeit), phase, modus, rest: rest(), krone, nr: men.get(pid)?.nr ?? 0, erg: ergebnis,
      leute: [...fig].map(([nr, m]) => {
        const f = welt.leute.get(nr), da = !!f?.lebt;
        return {
          nr, id: m.id, name: m.name, ki: +m.ki, s: m.skin, v: m.variante, l: +da, x: ganz(f?.x ?? 0), y: ganz(f?.y ?? 0), w: Math.round((f?.w ?? 0) * WFEIN),
          f: da ? zeichen(m, f) : 0, kills: m.kills, sec: Math.round((zeit - m.seit) / 1000), z: packe(zellen.get(nr)), spur: da ? duenn(f.spur) : [],
        };
      }),
    });
  }
  function duenn(s) { const out = []; for (let i = 0; i < s.length; i += 2) if (i % 4 === 0 || i >= s.length - 2) out.push(ganz(s[i]), ganz(s[i + 1])); return out; }

  const ACT = {
    los(m, e) {
      if (phase !== 'spiel' || lebt(m) || m.will || !Number.isInteger(e.skin) || e.skin < 0 || e.skin >= SKINS.length) return;
      m.name = eindeutig(sauber(e.name) || ctx.name(m.id), m);
      aussehen(m, e.skin);
      m.will = true; // steigt mit dem nächsten Schritt ein, nach einem Tod erst nach R.wieder
      if (modus === 'showdown' && !laeuft) runde();
    },
    w(m, e) {
      if (!Number.isFinite(e.w) || Math.abs(e.w) > 10 || !lebt(m)) return;
      const t = jetzt();
      m.eimer = Math.min(STAU, m.eimer + Math.max(0, t - m.at) / 1000 * JE_SEK);
      m.at = t;
      if (m.eimer < 1) return;
      m.eimer--;
      m.gehoert = t;
      if (Number.isInteger(e.n) && e.n >= 0 && e.n < 64) m.ack = e.n;
      if (m.hilf) { m.hilf = false; bots.raus(m.nr); }
      welt.lenke(m.nr, dreh(e.w));
    },
    start(m) { if (phase === 'spiel') weg(m); },
    modus(m, e) { if (m.id === ctx.hostId && MODI.includes(e.m) && e.m !== modus) runde(e.m); },
    runde(m) { if (m.id === ctx.hostId) runde(); },
    ende(m) {
      if (m.id !== ctx.hostId) return;
      if (phase === 'spiel' && laeuft) abrechnen();
      for (const o of fig.values()) werte(o);
      ctx.finish();
    },
  };

  function laden() {
    welt.laden(alt.welt);
    bots.laden(alt.bots);
    for (const m of alt.men) { m.tot ??= -Infinity; m.gehoert = m.at = jetzt(); men.set(m.id, m); if (m.nr) fig.set(m.nr, m); }
    namen.splice(0, Infinity, ...alt.namen);
    ({ modus, phase, zeit, krone, kiNr, ergebnis, laeuft } = alt);
    if (phase === 'ende') ctx.phase(alt.left, () => ctx.finish()); else ctx.phase(laeuft ? alt.left : 0, abpfiff);
  }
  if (alt) laden();
  else { besetzung(); runde(); }
  ctx.every(R.takt, takt);

  return {
    act(pid, m) {
      if (!m || typeof m !== 'object' || typeof m.a !== 'string') return;
      if (m.a === 'sync') { // auch für Zuschauer
        const t = Date.now();
        if (Math.abs(t - (fragt.get(pid) ?? -Infinity)) < SYNC) return;
        fragt.set(pid, t);
        return stand(pid);
      }
      const p = men.get(pid);
      if (!p || p.auto || !Object.hasOwn(ACT, m.a) || !ctx.isOnline(pid)) return;
      ACT[m.a](p, m);
    },
    changed: besetzung,
    save: () => ({
      modus, phase, zeit, krone, kiNr, ergebnis, laeuft, namen, left: ctx.left(), welt: welt.sichern(), bots: bots.sichern(),
      men: [...men.values()].map(m => ({ ...m, tot: Number.isFinite(m.tot) ? m.tot : null })),
    }),
    view(pid) {
      const da = ctx.online();
      return {
        key: 'raum', phase, modus, rest: rest(), watch: !da.includes(pid), me: pid, host: pid === ctx.hostId, solo: da.filter(id => !ctx.isBot(id)).length < 2,
        leute: [...fig].map(([nr, m]) => { const n = lebt(m) ? welt.leute.get(nr).zellen : 0; return { nr, id: m.id, name: m.name, ki: m.ki, skin: m.skin, variante: m.variante, lebt: lebt(m), zellen: n, anteil: r1(prozent(n)), kills: m.kills }; }),
      };
    },
  };
}
