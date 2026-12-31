// Pfand-Chaos: der Teil des Gastgebers. Hält Berg, Kasse, Maschinen und Ereignisse. Zahlen: zahlen.js, Vertrag: docs/pfand.md
// Ohne DOM und Three.js. Alles, was über act kommt, gilt als unsicher.
import * as Z from './zahlen.js';

const TAKT = 200, SAVE = 5000, ZEIGEN = 3000;
const PAUSE = 5000;       // länger zählt keine Lücke zwischen zwei Takten (Ruhezustand, gebremster Tab)
const LEITUNG = 400;      // Nachsicht für den Weg durchs Netz (ms)
const JE_NACHRICHT = 20;  // mehr Griffe auf einmal schickt kein echter Spieler
const PUNKTE_MAX = 1500, GRIFFE_JE_PUNKT = 10, GOLD_PUNKTE = 5; // je Runde, sonst würde Dauerklicken die Rangliste sprengen
const KEY = 'kellerkinder-pfand-';
const FUHREN = Z.UPGRADES.filter(u => u.alle), DAUER = Z.UPGRADES.filter(u => u.rate && !u.alle);
const readJson = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const writeJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privates Fenster oder voll */ } };
const rand = ([a, b]) => a + Math.random() * (b - a);
const r2 = v => Math.round(v * 100) / 100;

export function create(ctx, settings) {
  const slot = KEY + settings.slot, men = new Map();
  let s = Z.sauber(readJson(slot)) ?? Z.neu();
  let phase = s.weg >= Z.BERG ? 'fertig' : 'sammeln';
  let last = Date.now(), lastSave = last, lastShow = last;
  let gold, fieber, happy, naechste, goldNr = 0, platz = -1; // Zeitpunkte, 0 = aus
  let griffe = new Map(), plus = [0, 0], neues = true;       // was der nächste Takt meldet

  function ruhe(t) {
    gold = null;
    fieber = happy = 0;
    naechste = { gold: t + rand(Z.goldAbstand(s)) }; // dazu happy und je Fuhre ein Zeitpunkt
    griffe.clear();
    plus = [0, 0];
    neues = true;
  }
  ruhe(last);

  const eimer = () => 2 + 1200 / Z.griffMs(s); // so viele Griffe dürfen sich in der Leitung stauen
  const man = id => men.get(id) ?? men.set(id, { voll: eimer(), at: Date.now(), n: 0, last: -Infinity, dosen: 0, griffe: 0, sack: 0, punkte: 0 }).get(id);
  const punkte = (id, n) => { const m = man(id), k = Math.min(n, PUNKTE_MAX - m.punkte); if (k > 0) { m.punkte += k; ctx.score(id, k); } };
  const leute = () => Math.max(1, ctx.online().length);
  function store() { s.saved = Date.now(); writeJson(slot, s); }

  // Dosen vom Berg in die Kasse. Mehr als da liegt, gibt es nicht.
  function hole(n, t) {
    const rest = Z.BERG - s.weg, dosen = Math.min(n, rest);
    if (!(dosen > 0)) return [0, 0];
    const geld = dosen * Z.wert(s) * (t < fieber ? Z.FIEBER : 1) * (t < happy ? Z.HAPPY : 1);
    s.weg = n >= rest ? Z.BERG : s.weg + dosen;
    s.dosen += dosen;
    s.geld += geld;
    neues = true;
    return [dosen, geld];
  }
  function schluss() {
    if (phase === 'fertig' || s.weg < Z.BERG) return;
    phase = 'fertig';
    gold = null;
    fieber = happy = 0;
    store();
    ctx.emit({ k: 'pfand-fertig' });
    ctx.update();
  }

  const ACT = {
    griff(id, { n, c }, t) {
      if (phase !== 'sammeln' || !Number.isInteger(n) || n < 1) return;
      const m = man(id);
      m.voll = Math.min(eimer(), m.voll + Math.max(0, t - m.at) / Z.griffMs(s) * 1.05); // eine Spur mehr für ungenaue Uhren
      m.at = t;
      const zahl = Math.min(n, JE_NACHRICHT, Math.floor(m.voll));
      if (zahl < 1) return;
      m.voll -= zahl;
      if (t - m.last > Z.COMBO_PAUSE + LEITUNG) m.n = 0;
      m.last = t;
      const g = griffe.get(id) ?? griffe.set(id, { n: 0, dosen: 0, geld: 0, combo: 0, sack: 0 }).get(id);
      const hand = Z.griff(s) * Z.team(leute()), sack = Z.sackMal(s);
      const grenze = Number.isInteger(c) && c >= 0 ? c : Infinity; // gehaltene Griffe treiben die Combo nicht hoch, c kann sie nur senken
      for (let i = 0; i < zahl; i++) {
        m.n = Math.min(m.n + 1, grenze); m.griffe++;
        const bonus = sack && ++m.sack % 5 === 0 ? sack : 0; // zählt wie griff.js erst ab dem Kauf
        const [dosen, geld] = hole(hand * Z.comboMal(s, m.n) * (1 + bonus), t);
        m.dosen += dosen;
        g.n++; g.dosen += dosen; g.geld += geld;
        plus[0] += dosen; plus[1] += geld;
        if (bonus) g.sack = 1;
        if (m.griffe % GRIFFE_JE_PUNKT === 0) punkte(id, 1);
      }
      g.combo = m.n;
      schluss();
    },
    gold(id, m, t) {
      if (!gold || m.id !== gold.id || phase !== 'sammeln') return;
      gold = null;
      fieber = t + Z.FIEBER_MS;
      punkte(id, GOLD_PUNKTE);
      ctx.emit({ k: 'pfand-fieber', by: id, ms: Z.FIEBER_MS });
      ctx.update();
    },
    kauf(id, { k }, t) {
      if (phase !== 'sammeln' || typeof k !== 'string' || !Z.upgrade(k) || Z.voll(s, k) || !Z.offen(s, k)) return;
      const p = Z.preis(s, k);
      if (s.geld + 0.006 < p) return; // die Anzeige rundet auf Cent
      s.geld = Math.max(0, s.geld - p);
      s.up[k] = Z.stufe(s, k) + 1;
      if (k === 'magnet') naechste.gold = Math.min(naechste.gold, t + Z.goldAbstand(s)[1]);
      if (k === 'happy' && s.up[k] === 1) naechste.happy = t + 8000; // der erste Kauf zeigt gleich, was er kann
      neues = true;
      ctx.emit({ k: 'pfand-kauf', key: k, by: id, stufe: s.up[k], geld: r2(s.geld) });
      ctx.update();
    },
    lieferung(id, m, t) {
      if (id !== ctx.hostId || phase !== 'fertig') return;
      s = { ...Z.neu(Math.min(60, s.runde + 1)), id: s.id, dosen: s.dosen, zeit: s.zeit };
      anfang(t);
      ctx.emit({ k: 'pfand-lieferung', runde: s.runde, by: id });
      ctx.update();
    },
    neu(id, m, t) {
      if (id !== ctx.hostId) return;
      s = Z.neu();
      anfang(t);
      ctx.emit({ k: 'pfand-neu', by: id });
      ctx.update();
    },
    ende(id) { if (id === ctx.hostId) ctx.finish(); }, // Feierabend mit Siegerehrung, der Spielstand bleibt
  };
  function anfang(t) {
    phase = 'sammeln';
    for (const m of men.values()) m.n = m.dosen = m.griffe = m.sack = 0; // Beiträge gelten je Lieferung, Punkte und Deckel bleiben
    ruhe(t);
    store();
  }

  // Eine zu lange Lücke überspringen: alle Fristen rücken mit
  function schiebe(ms) {
    if (gold) gold.ends += ms;
    if (fieber) fieber += ms;
    if (happy) happy += ms;
    for (const k in naechste) naechste[k] += ms;
  }

  function maschinen(t, dt) {
    const [d, g] = hole(DAUER.reduce((sum, u) => sum + Z.rate(s, u.key), 0) * dt, t);
    plus[0] += d; plus[1] += g;
    for (const { key, alle } of FUHREN) {
      if (!Z.stufe(s, key)) continue;
      naechste[key] ??= t + alle * 0.4; // die erste Fuhre lässt nicht lange warten
      if (t < naechste[key]) continue;
      naechste[key] += alle;
      const [dosen, geld] = hole(Z.fuhre(s, key), t);
      if (dosen) ctx.emit({ k: 'pfand-fuhre', key, dosen: r2(dosen), geld: r2(geld) });
    }
  }
  function ereignisse(t) {
    if (gold && t > gold.ends + LEITUNG) {
      ctx.emit({ k: 'pfand-gold-weg', id: gold.id });
      gold = null;
      ctx.update();
    }
    if (t >= naechste.gold) {
      platz = (platz + 1 + Math.floor(Math.random() * 5)) % 6; // nie zweimal derselbe Ort, PLAN.gold hat sechs
      gold = { id: ++goldNr, platz, ends: t + Z.GOLD_MS };
      naechste.gold = t + rand(Z.goldAbstand(s));
      ctx.emit({ k: 'pfand-gold', id: gold.id, platz, ms: Z.GOLD_MS });
      ctx.update();
    }
    if (Z.happyMs(s)) {
      naechste.happy ??= t + rand(Z.happyAbstand());
      if (t >= naechste.happy) {
        happy = t + Z.happyMs(s);
        naechste.happy = t + rand(Z.happyAbstand());
        ctx.emit({ k: 'pfand-happy', ms: Z.happyMs(s) });
        ctx.update();
      }
    }
  }

  function takt() {
    const t = Date.now(), gap = t - last, ms = Math.min(PAUSE, Math.max(0, gap));
    last = t;
    if (gap !== ms) schiebe(gap - ms);
    if (phase === 'sammeln') {
      s.zeit += ms / 1000;
      maschinen(t, ms / 1000);
      schluss();
    }
    if (phase === 'sammeln') ereignisse(t);
    if (neues) {
      const gr = [...griffe].map(([id, g]) => [id, g.n, r2(g.dosen), r2(g.geld), g.combo, g.sack]);
      ctx.emit({ k: 'pfand', g: r2(s.geld), w: r2(s.weg), d: r2(s.dosen), e: plus.map(r2), ...gr.length && { gr } });
      griffe.clear();
      plus = [0, 0];
      neues = false;
    }
    if (Math.abs(t - lastSave) >= SAVE) { lastSave = t; store(); }
    if (Math.abs(t - lastShow) >= ZEIGEN) { lastShow = t; ctx.update(); } // Punkte und Beiträge in der Spielerliste
  }
  ctx.every(TAKT, takt);

  return {
    act(pid, m) {
      if (!m || typeof m !== 'object' || typeof m.a !== 'string' || !Object.hasOwn(ACT, m.a) || !ctx.isOnline(pid)) return;
      ACT[m.a](pid, m, Date.now());
    },
    // Wer weg ist, verliert seine Combo. Sein Beitrag bleibt, falls er wiederkommt.
    changed() { for (const [id, m] of men) if (!ctx.isOnline(id)) m.n = 0; },
    // Läuft auch beim Abbrechen, damit nichts verloren geht
    end() { store(); },
    view(pid) {
      const online = ctx.online(), t = Date.now(), rest = at => Math.max(0, Math.round(at - t));
      return {
        key: 'raum', phase, watch: !online.includes(pid), me: pid, host: pid === ctx.hostId,
        solo: online.filter(id => !ctx.isBot(id)).length < 2, leute: Math.max(1, online.length),
        s: { geld: r2(s.geld), weg: r2(s.weg), dosen: r2(s.dosen), up: { ...s.up }, runde: s.runde, zeit: Math.round(s.zeit) },
        team: online.map(id => { const m = men.get(id); return { id, name: ctx.name(id), fig: ctx.fig(id), bot: ctx.isBot(id), dosen: r2(m?.dosen ?? 0), griffe: m?.griffe ?? 0 }; }),
        gold: gold && { id: gold.id, platz: gold.platz, left: rest(gold.ends) }, fieber: rest(fieber), happy: rest(happy),
      };
    },
  };
}
