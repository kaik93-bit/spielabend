// Keller-Verräter: der Teil des Gastgebers. Rollen, Bewegung, Aufgaben, Einsacken, Sabotage, Krisensitzung, Sieg. Vertrag: docs/verrat.md
// Ohne DOM. Alles, was über act kommt, gilt als unsicher. Jeder Spieler bekommt nur, was seine Figur sehen und wissen darf.
import { R, FARBEN, KI_NAMEN, klemm, weit } from './basis.js';
import { AUFGABEN, STATIONEN, LUKEN, TUEREN, RAEUME, START, TISCH, KAMERAS, MONITOR, REPARATUR, bewege, sicht, raumBei, tuerNahe } from './karte.js';
import { preise, leereWerte } from './preise.js';
import { createBots } from './bots.js';
import { SKINS } from './skins.js';

const mischen = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const FEIN = 50, RUECKSTAND = 500, SYNC = 300;
export const REGELN = { verraeter: [1, 2], ki: [0, 5, 7], aufgaben: [3, 4, 6], abkling: [20, 30, 40], stimmzeit: [30, 45, 75] };
const PUNKTE = { sieg: 100, verraeterSieg: 150, aufgabe: 10, sack: 20, riecher: 25 };
const sauber = v => typeof v !== 'string' ? '' : [...v.slice(0, 400).toWellFormed().replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, R.chat).join('');

export function create(ctx, settings, alt) {
  const jetzt = ctx.now ?? Date.now, men = new Map(), gaeste = new Set(), fragt = new Map();
  const regeln = Object.fromEntries(Object.entries(REGELN).map(([k, l]) => [k, l.includes(settings[k]) ? settings[k] : l[1]]));
  let phase = 'lobby', bis = 0, zeit = 0, last = jetzt(), rueck = 0, offen = 0, kiNr = 0, sackNr = 0;
  let saecke = [], sab = null, sabAb = 0, glockeAb = 0, sitzung = null, rauswurf = null, ende = null;
  const zu = new Set(), tuerBis = new Map(), tuerAb = new Map(), spukAb = new Map(); // geschlossene Türen; Raum -> Zeit; Ort -> Zeit
  const namen = mischen([...KI_NAMEN]);

  const api = {
    men, zu, regeln, act: (m, e) => tu(m, e), laufe, sieht,
    get phase() { return phase; }, get zeit() { return zeit; }, get rest() { return bis ? Math.max(0, bis - zeit) : 0; }, get saecke() { return saecke; },
    get sab() { return sab; }, get sabAb() { return sabAb; }, get glockeAb() { return glockeAb; }, get sitzung() { return sitzung; }, tuerAb,
  };
  const bots = createBots(api);
  const alle = () => [...men.values()], lebende = () => alle().filter(m => m.dabei && m.lebt);
  const bei = nr => alle().find(m => m.nr === nr);
  const zeig = () => ctx.update();
  const setze = (p, ms) => { phase = p; bis = ms ? zeit + ms : 0; zeig(); };
  // Ereignis an alle, die die Stelle sehen (wer: zusätzlich sicher an diese)
  function funke(e, x, y, wer = []) { for (const m of alle()) if (!m.auto && (wer.includes(m) || !m.lebt || kannSehen(m, x, y))) ctx.to(m.id, e); for (const g of gaeste) ctx.to(g, e); }

  // ---- Wer dabei ist ----
  function neu(id, name, ki) {
    const weg = new Set(alle().map(m => m.farbe)), wunsch = ctx.fig?.(id)?.c;
    let farbe = Number.isInteger(wunsch) && wunsch < FARBEN.length && !weg.has(wunsch) ? wunsch : FARBEN.findIndex((_, i) => !weg.has(i));
    if (ki) { const frei = FARBEN.map((_, i) => i).filter(i => !weg.has(i)); farbe = frei[Math.floor(Math.random() * frei.length)]; }
    let nr = 1;
    while (bei(nr)) nr++;
    const s = START[(nr - 1) % START.length];
    const m = { id, name, ki, auto: ki, nr, farbe, skin: ki ? Math.floor(Math.random() * SKINS.length) : 0, x: s[0], y: s[1], vx: 0, links: false, geht: 0, vorrat: 0, at: zeit, wn: 0,
      dabei: phase === 'lobby', lebt: true, bekannt: true, rolle: 'kind', aufgaben: [], sackAb: 0, knopf: 1, luke: null, kamera: false, auf: null, saecke: 0, riecher: 0, spukAb: 0, werte: leereWerte() };
    men.set(id, m);
    return m;
  }
  function besetzung() {
    const da = ctx.online();
    for (const id of da) if (!men.has(id)) {
      if (men.size >= R.max) { const k = alle().find(m => m.ki && (phase === 'lobby' || !m.dabei)); if (!k) continue; men.delete(k.id); }
      const m = neu(id, ctx.name(id), false);
      if (!m.dabei) m.lebt = false; // kommt mitten in der Runde: schaut als Geist zu
    }
    for (const m of alle()) if (!m.ki) {
      const weg = !da.includes(m.id);
      if (weg && phase === 'lobby') { men.delete(m.id); continue; }
      m.auto = weg || ctx.isBot(m.id); // wer geht, dessen Figur spielt die KI weiter
      if (weg) m.kamera = false;
    }
    if (phase === 'lobby') {
      const echte = alle().filter(m => !m.ki).length, soll = klemm(Math.max(regeln.ki, 4 - echte), 0, R.max - echte), ki = alle().filter(m => m.ki);
      for (const m of ki.splice(soll)) { men.delete(m.id); namen.push(m.name); }
      for (let i = ki.length; i < soll; i++) neu('k' + ++kiNr, namen.shift() ?? 'Kellerkind ' + kiNr, true);
    }
    zeig();
  }

  // ---- Runde ----
  function start() {
    saecke = []; sab = sitzung = rauswurf = ende = null;
    zu.clear(); tuerBis.clear(); tuerAb.clear(); spukAb.clear();
    const team = mischen(alle()), boese = Math.min(regeln.verraeter, team.length >= 7 ? 2 : 1);
    team.forEach((m, i) => {
      Object.assign(m, { dabei: true, lebt: true, bekannt: true, rolle: i < boese ? 'verraeter' : 'kind', knopf: 1, luke: null, kamera: false, auf: null, saecke: 0, riecher: 0, spukAb: 0, werte: leereWerte(), vorrat: 0 });
      m.aufgaben = mischen([...AUFGABEN]).slice(0, regeln.aufgaben).map(a => ({ id: a.id, i: 0, fertig: false }));
    });
    hinsetzen();
    setze('rollen', R.rollen);
  }
  function hinsetzen() { const l = alle().filter(m => m.dabei); l.forEach((m, i) => { const s = START[Math.floor(i * START.length / l.length)]; Object.assign(m, { x: s[0], y: s[1], geht: 0, luke: null, kamera: false, auf: null, wn: m.wn + 1, vorrat: 0 }); }); }
  function los() {
    for (const m of alle()) m.sackAb = zeit + regeln.abkling * 1000 * (sitzung ? 1 : 0.6);
    glockeAb = zeit + R.glockeAb;
    sabAb = Math.max(sabAb, zeit + 12000);
    sitzung = rauswurf = null;
    setze('spiel');
  }
  const fortschritt = () => { let n = 0, f = 0; for (const m of men.values()) if (m.dabei && m.rolle === 'kind') for (const a of m.aufgaben) { n++; f += +a.fertig; } return n ? f / n : 0; };
  function pruefeSieg() {
    if (ende || phase === 'lobby') return false;
    const l = lebende(), boese = l.filter(m => m.rolle === 'verraeter').length;
    if (!boese) return schluss('kinder', 'erwischt');
    if (boese >= l.length - boese) return schluss('verraeter', 'ueberzahl');
    if (fortschritt() >= 1) return schluss('kinder', 'aufgaben');
    return false;
  }
  function schluss(sieger, grund) {
    ende = { sieger, grund, punkte: {}, preise: preise(alle().filter(m => m.dabei)) };
    for (const m of men.values()) if (m.dabei) {
      const gut = (m.rolle === 'kind') === (sieger === 'kinder');
      const p = (gut ? m.rolle === 'kind' ? PUNKTE.sieg : PUNKTE.verraeterSieg : 0) + (m.rolle === 'kind' ? m.aufgaben.filter(a => a.fertig).length * PUNKTE.aufgabe + m.riecher * PUNKTE.riecher : m.saecke * PUNKTE.sack);
      ende.punkte[m.nr] = p;
      if (!m.ki && p) ctx.score(m.id, p);
    }
    sab = null; zu.clear();
    setze('ende');
    return true;
  }

  // ---- Bewegung und Sicht ----
  function versetze(m, x, y) {
    const ax = m.x, [nx, ny] = bewege(m.x, m.y, x - m.x, y - m.y, zu, !m.lebt);
    m.x = nx; m.y = ny;
    if (Math.abs(nx - ax) > 0.004) m.links = nx < ax;
    m.geht = zeit;
  }
  // Für die KI: geradeaus Richtung Punkt, liefert den Rest der Strecke
  function laufe(m, x, y, dt) {
    if (m.luke !== null) return Infinity;
    const d = Math.hypot(x - m.x, y - m.y), s = Math.min(d, (m.lebt ? R.tempo : R.geist) * dt);
    if (d > 0.01) versetze(m, m.x + (x - m.x) / d * s, m.y + (y - m.y) / d * s);
    return Math.hypot(x - m.x, y - m.y);
  }
  const reichweite = m => m.rolle === 'verraeter' ? R.sichtVerraeter : sab?.art === 'strom' ? R.sichtDunkel : R.sicht;
  const kannSehen = (m, x, y) => Math.hypot(m.x - x, m.y - y) <= reichweite(m) && sicht(m.x, m.y, x, y, zu);
  // Was m gerade sieht. Nur das dürfen auch die Bots benutzen.
  function sieht(m) {
    const frei = !m.lebt || phase !== 'spiel';
    return {
      leute: alle().filter(o => o !== m && o.dabei && (frei ? (o.lebt || !m.lebt) : o.lebt && o.luke === null && kannSehen(m, o.x, o.y))),
      saecke: saecke.filter(s => !m.lebt || kannSehen(m, s.x, s.y)),
    };
  }
  const zeichen = m => +(zeit - m.geht < 120) | m.links << 1 | !m.lebt << 2 | (m.luke !== null) << 3;
  const flach = (l, out = []) => { for (const m of l) out.push(m.nr, Math.round(m.x * FEIN), Math.round(m.y * FEIN), zeichen(m)); return out; };
  function netz() {
    offen = 0;
    const s = l => l.map(k => [k.id, k.nr, Math.round(k.x * FEIN), Math.round(k.y * FEIN)]);
    for (const m of alle()) {
      if (m.auto) continue;
      const v = sieht(m), e = { k: 'verrat', t: Math.round(zeit), w: m.wn, p: flach(m.dabei || phase === 'lobby' ? [m, ...v.leute] : v.leute), s: s(v.saecke) };
      if (m.kamera) e.c = KAMERAS.map(k => flach(lebende().filter(o => o.luke === null && weit(o, k) <= k.r)));
      ctx.to(m.id, e);
    }
    if (gaeste.size) { const e = { k: 'verrat', t: Math.round(zeit), w: 0, p: flach(alle().filter(m => m.dabei)), s: s(saecke) }; for (const g of gaeste) ctx.to(g, e); }
  }

  // ---- Sitzung ----
  function rufe(m, grund, opfer = 0) {
    for (const o of alle()) if (!o.lebt) o.bekannt = false;
    saecke = [];
    if (sab?.art === 'heizung') { sab = null; sabAb = zeit + R.sabotageAb; }
    zu.clear(); tuerBis.clear();
    hinsetzen();
    sitzung = { von: m.nr, grund, opfer, redenBis: 0, stimmen: new Map(), chat: [], ergebnis: null };
    setze('alarm', R.alarm);
  }
  function zaehle() {
    const z = new Map();
    for (const nr of sitzung.stimmen.values()) z.set(nr, (z.get(nr) ?? 0) + 1);
    const [top, zweiter] = [...z].sort((a, b) => b[1] - a[1]);
    const weg = top && top[0] && top[1] !== zweiter?.[1] ? bei(top[0]) : null;
    sitzung.ergebnis = [...sitzung.stimmen];
    for (const [nr, s] of sitzung.stimmen) { const wer = bei(nr), wen = s && bei(s); if (!wer || !wen) continue; wen.werte.stimmen++; if (wer.rolle === 'kind' && wen.rolle === 'kind') wer.werte.falsch++; else if (wer.rolle === 'kind') wer.werte.richtig++; }
    if (weg?.rolle === 'verraeter') for (const [nr, s] of sitzung.stimmen) if (s === weg.nr) { const m = bei(nr); if (m) m.riecher++; }
    rauswurf = { nr: weg?.nr ?? 0, grund: weg ? 'wahl' : top && top[0] ? 'gleichstand' : 'niemand', verraeter: weg?.rolle === 'verraeter', rest: 0 };
    setze('ergebnis', R.ergebnis);
  }
  function wirfRaus() {
    const m = bei(rauswurf.nr);
    if (m) { m.lebt = false; m.bekannt = false; }
    rauswurf.rest = lebende().filter(o => o.rolle === 'verraeter').length;
    setze('rauswurf', R.rauswurf);
  }
  function weiter() {
    bis = 0;
    if (phase === 'rollen') los();
    else if (phase === 'alarm') { sitzung.redenBis = zeit + R.reden; setze('sitzung', R.reden + regeln.stimmzeit * 1000); }
    else if (phase === 'sitzung') zaehle();
    else if (phase === 'ergebnis') wirfRaus();
    else if (phase === 'rauswurf' && !pruefeSieg()) los();
  }

  // ---- Takt ----
  function schritt() {
    zeit += R.takt;
    if (bis && zeit >= bis) weiter();
    if (phase === 'spiel') {
      for (const [raum, t] of tuerBis) if (zeit >= t) { tuerBis.delete(raum); for (const d of TUEREN) if (d.raum === raum) zu.delete(d.id); zeig(); }
      if (sab?.art === 'heizung' && zeit >= sab.bis) { schluss('verraeter', 'heizung'); return; }
    }
    bots.update(R.takt / 1000);
    if (phase === 'sitzung' && zeit > sitzung.redenBis && bis - zeit > 1500 && lebende().every(m => sitzung.stimmen.has(m.nr))) bis = zeit + 1200;
    offen++;
  }
  function takt() {
    const t = jetzt(), lang = Math.max(0, t - last);
    last = t;
    rueck = Math.min(RUECKSTAND, rueck + lang);
    while (rueck >= R.takt) { rueck -= R.takt; schritt(); }
    if (offen >= R.netz) netz();
  }

  // ---- Nachrichten ----
  const spielt = m => phase === 'spiel' && m.dabei, frei = m => m.lebt && m.luke === null;
  const ganz = v => Number.isInteger(v);
  const ACT = {
    // Die eigene Figur läuft beim Spieler, hier wird nachgerechnet: nie schneller als erlaubt, nie durch Wände
    p(m, e) {
      if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || e.w !== m.wn || m.luke !== null || !(phase === 'lobby' || spielt(m))) return;
      m.vorrat = Math.min(m.lebt ? 1.6 : 4, m.vorrat + (zeit - m.at) / 1000 * (m.lebt ? R.tempo : R.flug) * 1.12); // Geister holen schnell ein, wem sie zuschauen
      m.at = zeit;
      const dx = e.x - m.x, dy = e.y - m.y, d = Math.hypot(dx, dy), s = Math.min(d, m.vorrat);
      if (d < 0.005) return;
      m.vorrat -= s;
      m.kamera = false;
      versetze(m, m.x + dx / d * s, m.y + dy / d * s);
      if (Math.hypot(e.x - m.x, e.y - m.y) > 1.2) ctx.to(m.id, { k: 'verrat-ort', x: m.x, y: m.y, w: ++m.wn });
    },
    farbe(m, e) { if (phase === 'lobby' && ganz(e.i) && FARBEN[e.i] && !alle().some(o => o !== m && !o.ki && o.farbe === e.i)) { const k = alle().find(o => o.farbe === e.i); if (k && k !== m) k.farbe = m.farbe; m.farbe = e.i; zeig(); } },
    skin(m, e) { if (phase === 'lobby' && ganz(e.i) && SKINS[e.i]) { m.skin = e.i; zeig(); } },
    regel(m, e) { if (m.id === ctx.hostId && phase === 'lobby' && Object.hasOwn(REGELN, e.r) && REGELN[e.r].includes(e.v)) { regeln[e.r] = e.v; besetzung(); } },
    start(m) { if (m.id === ctx.hostId && phase === 'lobby') { besetzung(); start(); } },
    nochmal(m) { if (m.id === ctx.hostId && phase === 'ende') { phase = 'lobby'; saecke = []; sitzung = rauswurf = ende = null; for (const o of alle()) Object.assign(o, { dabei: true, lebt: true, bekannt: true, rolle: 'kind', aufgaben: [], saecke: 0 }); besetzung(); hinsetzen(); setze('lobby'); } },
    ende(m) { if (m.id === ctx.hostId && (phase === 'ende' || phase === 'lobby')) ctx.finish(); },

    auf(m, e) { if (spielt(m) && m.luke === null) { const o = !ganz(e.s) ? null : e.s < 0 ? sab && REPARATUR[sab.art][-1 - e.s] : STATIONEN[e.s]; m.auf = o && weit(m, o) <= R.nutzen + 0.8 ? { s: e.s, at: zeit } : null; } },
    fertig(m, e) {
      const s = ganz(e.s) && STATIONEN[e.s];
      if (!spielt(m) || m.luke !== null || m.rolle !== 'kind' || !s || m.auf?.s !== e.s || zeit - m.auf.at < R.aufgabeMin || weit(m, s) > R.nutzen + 0.8) return;
      const a = m.aufgaben.find(o => !o.fertig && AUFGABEN[o.id].orte[o.i] === e.s);
      if (!a) return;
      m.auf = null;
      if (++a.i >= AUFGABEN[a.id].orte.length) a.fertig = true;
      if (!pruefeSieg()) zeig();
    },
    sack(m, e) {
      const o = bei(e.nr);
      if (!spielt(m) || !frei(m) || m.rolle !== 'verraeter' || zeit < m.sackAb || !o?.dabei || !o.lebt || o.rolle === 'verraeter' || o.luke !== null || weit(m, o) > R.sack + 0.5 || !sicht(m.x, m.y, o.x, o.y, zu)) return;
      o.lebt = false; o.kamera = false; o.auf = null; o.wn++;
      m.saecke++; o.werte.sack = zeit;
      m.sackAb = zeit + regeln.abkling * 1000;
      saecke.push({ id: ++sackNr, nr: o.nr, x: o.x, y: o.y });
      funke({ k: 'verrat-sack', nr: o.nr, von: m.nr, x: o.x, y: o.y }, o.x, o.y, [m, o]);
      versetze(m, o.x, o.y); m.wn++;
      ctx.to(m.id, { k: 'verrat-ort', x: m.x, y: m.y, w: m.wn });
      ctx.to(o.id, { k: 'verrat-ort', x: o.x, y: o.y, w: o.wn });
      if (!pruefeSieg()) zeig();
    },
    melde(m, e) { const s = saecke.find(o => o.id === e.id); if (spielt(m) && frei(m) && s && weit(m, s) <= R.melden + 0.6 && sicht(m.x, m.y, s.x, s.y, zu)) rufe(m, 'fund', s.nr); },
    glocke(m) { if (spielt(m) && frei(m) && m.knopf > 0 && zeit >= glockeAb && sab?.art !== 'heizung' && weit(m, TISCH) <= R.glocke + 0.8) { m.knopf--; rufe(m, 'glocke'); } },
    // Luke: rein, im Netz wechseln, raus (id null)
    luke(m, e) {
      if (!spielt(m) || !m.lebt || m.rolle !== 'verraeter') return;
      const l = ganz(e.id) ? LUKEN[e.id] : undefined, alt_ = m.luke === null ? null : LUKEN[m.luke];
      if (e.id === null && alt_) m.luke = null;
      else if (!ganz(e.id) || !l || (alt_ ? l.netz !== alt_.netz : weit(m, l) > R.luke + 0.6)) return;
      else m.luke = l.id;
      const o = l ?? alt_;
      m.x = o.x; m.y = o.y; m.wn++;
      if (!alt_ || !l) funke({ k: 'verrat-luke', id: o.id, rein: !!l, nr: m.nr }, o.x, o.y, [m]);
      ctx.to(m.id, { k: 'verrat-ort', x: m.x, y: m.y, w: m.wn });
      zeig();
    },
    sabotage(m, e) {
      if (!spielt(m) || !m.dabei || m.rolle !== 'verraeter') return;
      if (e.art === 'tueren') {
        if (!RAEUME.some(r => r.id === e.raum) || e.raum === 'zentrale' || sab?.art === 'heizung' || zeit < (tuerAb.get(e.raum) ?? 0)) return;
        for (const d of TUEREN) if (d.raum === e.raum) zu.add(d.id);
        for (const o of lebende()) { const [x, y] = bewege(o.x, o.y, 0, 0, zu); if (Math.hypot(x - o.x, y - o.y) > 0.01) { o.x = x; o.y = y; o.wn++; ctx.to(o.id, { k: 'verrat-ort', x, y, w: o.wn }); } }
        tuerBis.set(e.raum, zeit + R.tuer); tuerAb.set(e.raum, zeit + R.tuer + R.tuerAb);
      } else if (['strom', 'heizung'].includes(e.art) && !sab && zeit >= sabAb) sab = { art: e.art, bis: e.art === 'heizung' ? zeit + R.heizung : 0, ok: REPARATUR[e.art].map(() => false) };
      else return;
      zeig();
    },
    repariere(m, e) {
      const s = sab && ganz(e.i) && REPARATUR[sab.art][e.i];
      if (!spielt(m) || !frei(m) || !s || sab.ok[e.i] || m.auf?.s !== -1 - e.i || zeit - m.auf.at < R.aufgabeMin || weit(m, s) > R.nutzen + 0.8) return;
      sab.ok[e.i] = true; m.werte.repariert++;
      m.auf = null;
      if (sab.ok.every(Boolean)) { sab = null; sabAb = zeit + R.sabotageAb; }
      zeig();
    },
    // Kellergeister spuken: Licht im Raum flackert oder die nächste Tür knarrt. Erst wenn alle wissen, dass es den Geist gibt, sonst verrät der Spuk einen unentdeckten Sack.
    spuk(m, e) {
      if (!spielt(m) || m.lebt || m.bekannt || zeit < m.spukAb || !['licht', 'knarren'].includes(e.art)) return;
      const t = e.art === 'knarren' ? tuerNahe(m.x, m.y, R.spukTuer) : null, raum = raumBei(m.x, m.y)?.id ?? null;
      if (e.art === 'knarren' && (!t || zu.has(t.id))) return;
      const ort = t ? 't' + t.id : raum ?? 'gang';
      if (zeit < (spukAb.get(ort) ?? 0)) return ctx.to(m.id, { k: 'verrat-spuk', art: 'nein' });
      spukAb.set(ort, zeit + R.spukRuhe);
      m.spukAb = zeit + R.spuk; m.werte.spuk++;
      const x = t ? t.x + t.w / 2 : m.x, y = t ? t.y + t.h / 2 : m.y;
      funke({ k: 'verrat-spuk', art: e.art, x, y, raum: t ? null : raum, tuer: t ? t.id : null }, x, y, lebende().filter(o => t ? weit(o, { x, y }) < 9 : raum && raumBei(o.x, o.y)?.id === raum));
      zeig();
    },
    kamera(m, e) { if (spielt(m) && frei(m)) { const an = e.an === true && weit(m, MONITOR) <= R.nutzen + 0.8; if (an !== m.kamera) { m.kamera = an; zeig(); } } },
    stimme(m, e) { if (phase === 'sitzung' && m.dabei && m.lebt && zeit >= sitzung.redenBis && !sitzung.stimmen.has(m.nr) && (e.nr === 0 || (bei(e.nr)?.lebt && bei(e.nr).dabei))) { sitzung.stimmen.set(m.nr, e.nr); zeig(); } },
    sag(m, e) {
      const t = sauber(e.t);
      if (!['sitzung', 'ergebnis'].includes(phase) || !m.dabei || !t || zeit - (m.sagt ?? -9999) < 700) return;
      m.sagt = zeit;
      if (m.lebt) m.werte.chat++;
      sitzung.chat.push({ n: sitzung.folge = (sitzung.folge ?? 0) + 1, nr: m.nr, t, geist: !m.lebt });
      const art = sitzung.chat.filter(c => c.geist === !m.lebt); // Geister verdrängen die Lebenden nicht
      if (art.length > 50) sitzung.chat.splice(sitzung.chat.indexOf(art[0]), 1);
      zeig();
    },
  };
  function tu(m, e) { if (Object.hasOwn(ACT, e.a)) ACT[e.a](m, e); }

  if (alt) {
    for (const m of alt.men) men.set(m.id, m);
    namen.splice(0, Infinity, ...alt.namen);
    Object.assign(regeln, alt.regeln);
    ({ phase, bis, zeit, kiNr, sackNr, saecke, sab, sabAb, glockeAb, rauswurf, ende } = alt);
    sitzung = alt.sitzung && { ...alt.sitzung, stimmen: new Map(alt.sitzung.stimmen) };
    alt.zu.forEach(i => zu.add(i)); alt.tuerBis.forEach(([k, v]) => tuerBis.set(k, v)); alt.tuerAb.forEach(([k, v]) => tuerAb.set(k, v)); alt.spukAb?.forEach(([k, v]) => spukAb.set(k, v));
    bots.laden(alt.bots);
  } else besetzung();
  ctx.every(R.takt, takt);

  return {
    act(pid, e) {
      if (!e || typeof e !== 'object' || typeof e.a !== 'string') return;
      if (e.a === 'sync') { // Anzeige ist da oder war weg: eigenen Ort neu setzen
        const t = Date.now(), m = men.get(pid);
        if (Math.abs(t - (fragt.get(pid) ?? -Infinity)) < SYNC) return;
        fragt.set(pid, t);
        if (m) ctx.to(pid, { k: 'verrat-ort', x: m.x, y: m.y, w: m.wn });
        return;
      }
      const m = men.get(pid);
      if (m && !m.auto) tu(m, e);
    },
    changed: besetzung,
    save: () => ({
      phase, bis, zeit, kiNr, sackNr, saecke, sab, sabAb, glockeAb, rauswurf, ende, namen, regeln, men: alle(), zu: [...zu], tuerBis: [...tuerBis], tuerAb: [...tuerAb], spukAb: [...spukAb],
      sitzung: sitzung && { ...sitzung, stimmen: [...sitzung.stimmen] }, bots: bots.sichern(),
    }),
    view(pid) {
      const m = men.get(pid), zuschauer = !m, geist = !!m && !m.lebt, alles = phase === 'ende', rest = t => Math.max(0, Math.round(t - zeit));
      if (zuschauer) gaeste.add(pid); else gaeste.delete(pid);
      const boese = m?.rolle === 'verraeter' && m.dabei;
      return {
        key: 'raum', phase, rest: bis ? rest(bis) : 0, watch: zuschauer, me: pid, nr: m?.nr ?? 0, host: pid === ctx.hostId, solo: ctx.online().filter(id => !ctx.isBot(id)).length < 2, regeln,
        // lebt: was man wissen darf. Wer unentdeckt im Sack liegt, gilt als da.
        leute: alle().filter(o => o.dabei || phase === 'lobby').map(o => ({ nr: o.nr, id: o.id, name: o.name, ki: o.ki, farbe: o.farbe, skin: o.skin, da: o.ki || !o.auto || ctx.isBot(o.id),
          lebt: o.lebt || !(o === m || geist || zuschauer || alles || !o.bekannt), rolle: phase !== 'lobby' && (alles || o === m || (boese && o.rolle === 'verraeter')) ? o.rolle : null })),
        ich: m && m.dabei && phase !== 'lobby' ? { rolle: m.rolle, lebt: m.lebt, aufgaben: m.aufgaben, sackAb: boese ? rest(m.sackAb) : 0, knopf: m.knopf, luke: m.luke, kamera: m.kamera, spukAb: geist ? rest(m.spukAb) : 0, spuk: geist && !m.bekannt } : null,
        fortschritt: Math.round(fortschritt() * 1000) / 1000, glockeAb: rest(glockeAb), zu: [...zu], kameraAn: alle().some(o => o.kamera),
        sab: sab && { art: sab.art, rest: sab.bis ? rest(sab.bis) : 0, ok: sab.ok },
        sabAb: boese ? rest(sabAb) : 0, tuerAb: boese ? Object.fromEntries([...tuerAb].map(([k, t]) => [k, rest(t)])) : null,
        sitzung: sitzung && { von: sitzung.von, grund: sitzung.grund, opfer: sitzung.opfer, redenRest: sitzung.redenBis ? rest(sitzung.redenBis) : R.reden, gestimmt: [...sitzung.stimmen.keys()], meine: sitzung.stimmen.get(m?.nr) ?? null,
          ergebnis: sitzung.ergebnis, chat: sitzung.chat.filter(c => !c.geist || geist || zuschauer) },
        rauswurf: phase === 'rauswurf' ? rauswurf : null, ende,
      };
    },
  };
}
