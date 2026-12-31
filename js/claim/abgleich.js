// Keller-Claim: bringt den Stand des Gastgebers nach app.game und auf den bus und meldet die eigene Lenkung zurück. Vertrag: docs/claim.md
// Fremde laufen rund 100 ms hinterher, damit zwischen zwei Meldungen geglättet werden kann. Die eigene Figur läuft sofort los:
// Sie rechnet mit lauf() voraus und wird mit dem verglichen, was der Gastgeber über denselben Moment sagt.
import { R, N, prozent, entpacke, lauf, dreh, naeher, klemm, zelleBei } from './basis.js';

const FEIN = 50, WFEIN = 100;       // wie in regeln.js
const HINTER = 100, VORAUS = 100;   // Puffer und längstes Weiterrechnen für Fremde (ms)
const SENDEN = 49, RUHIG = 400;     // Lenkung höchstens und mindestens so oft (ms)
const FENSTER = 60;                 // so genau ist die Laufzeit der Leitung bekannt (ms)
const SPRUNG = 7;                   // größere Abweichungen werden gesetzt statt gezogen
const PAUSE = 1000;                 // länger ohne Bild: alles neu holen (ms)
const GLIED = 0.55;                 // Abstand der Spurpunkte
const LEER = new Int32Array(0), jetzt = () => performance.now();

export function createAbgleich(app, view, send) {
  const { game, bus } = app, offs = [], wege = new Map(); // nr -> die letzten Meldungen { t, x, y, w, d }
  let dead = false, letzt = 0, gefragt = -Infinity, ende = 0, sek = 0, schief = 0, bild = -1;
  let drift = null, uhr = null;                           // Uhr des Gastgebers gegen die eigene, Zeitpunkt der Darstellung
  const ich = { x: 0, y: 0, w: 0, ziel: 0, dx: 0, dy: 0 }; // Vorhersage; dx, dy: Rest einer Korrektur, der noch ausgeblendet wird
  const HN = 256, ht = new Float64Array(HN), hx = new Float64Array(HN), hy = new Float64Array(HN); // eigener Weg der letzten Zeit
  let hn = 0, schuld = 0, leitung = 60, folge = 0, bestaetigt = -1, gesendet = -Infinity, winkel = 9;
  const zeiten = new Float64Array(64);
  let drin = 0, abIndex = 0, draussenBeimHost = false;    // drin: seit wann wieder zu Hause, bevor das Land bestätigt ist

  const mein = () => game.leute.get(game.nr);
  const frage = () => { if (jetzt() - gefragt < 1100) return; gefragt = jetzt(); send({ a: 'sync' }); };
  function setLage(neu) {
    if (game.lage === neu) return;
    const alt = game.lage;
    game.lage = neu;
    bus.emit('lage', { lage: neu, alt });
  }
  function rang() {
    game.rang = [...game.leute.values()].filter(f => f.lebt).sort((a, b) => b.zellen - a.zellen || (b.nr === game.krone) - (a.nr === game.krone) || a.nr - b.nr).map(f => f.nr);
  }
  const zaehle = (f, n) => { f.zellen = n; f.anteil = prozent(n); };
  const figur = e => ({
    nr: e.nr, id: e.id, name: e.name, ki: !!e.ki, skin: e.s, variante: e.v, lebt: false, x: 0, y: 0, w: 0,
    draussen: false, spur: [], zellen: 0, anteil: 0, kills: 0, seit: 0, geschuetzt: false,
  });
  const uhrStellen = rest => { ende = rest > 0 ? jetzt() + rest : 0; game.rest = rest; sek = 0; };

  // ---- Gitter ----
  function gib(f, zellen) {
    const g = game.gitter, weg = new Map();
    let neu = 0;
    for (const z of zellen) {
      const alt = g[z];
      if (alt === f.nr) continue;
      if (alt) weg.set(alt, (weg.get(alt) ?? 0) + 1);
      g[z] = f.nr;
      neu++;
    }
    let geklaut = 0;
    for (const [nr, n] of weg) { geklaut += n; const o = game.leute.get(nr); if (o) zaehle(o, o.zellen - n); }
    zaehle(f, f.zellen + neu);
    return geklaut;
  }
  function raeume(nr) {
    const g = game.gitter, n = game.leute.get(nr)?.zellen ?? 0;
    if (!n) return LEER;
    const alt = new Int32Array(n);
    let k = 0;
    for (let i = g.indexOf(nr); i >= 0 && i < g.length; i++) if (g[i] === nr) { g[i] = 0; if (k < n) alt[k++] = i; }
    return alt;
  }

  // ---- Eigene Figur ----
  function setzeMich(f, x, y, w) {
    Object.assign(ich, { x, y, w, ziel: w, dx: 0, dy: 0 });
    f.x = x; f.y = y; f.w = w;
    hn = 0; schuld = 0; drin = 0; abIndex = 0; draussenBeimHost = false; winkel = 9; bestaetigt = -1;
  }
  function weiter(f, dt) {
    ich.ziel = Number.isFinite(game.ziel) ? game.ziel : ich.w;
    // Nach einem kurzen Aussetzer in wenigen Bildern aufholen statt springen
    schuld += dt;
    let vor = schuld > 0.4 ? schuld : Math.min(schuld, Math.max(0.004, dt * 1.35));
    schuld -= vor;
    while (vor > 0) { const s = Math.min(vor, R.takt / 1000); lauf(ich, s); vor -= s; }
    ich.dx = naeher(ich.dx, 0, 7, dt); ich.dy = naeher(ich.dy, 0, 7, dt);
    ht[hn % HN] = jetzt(); hx[hn % HN] = ich.x; hy[hn % HN] = ich.y; hn++;
    f.x = ich.x + ich.dx; f.y = ich.y + ich.dy; f.w = ich.w;
  }
  // Wo war ich, als der Gastgeber mich bei x,y sah? Der nächste Punkt des eigenen Wegs in diesem Zeitfenster gilt.
  function vergleiche(x, y, ack) {
    const t = jetzt();
    if (ack !== bestaetigt) {
      if (ack === folge || (folge - ack & 63) < 32) { const l = t - zeiten[ack] - 33; if (l < 1500) leitung = klemm(leitung + (l - leitung) * 0.15, 0, 900); }
      bestaetigt = ack;
    }
    if (hn < 2) return;
    let best = Infinity, ex = 0, ey = 0;
    for (let i = hn - 1; i > Math.max(0, hn - HN); i--) {
      const b = i % HN, a = (i - 1) % HN;
      if (ht[b] < t - leitung - FENSTER) { if (best === Infinity) { best = 0; ex = x - hx[b]; ey = y - hy[b]; } break; }
      if (ht[a] > t - leitung + FENSTER) continue;
      const vx = hx[b] - hx[a], vy = hy[b] - hy[a], l = vx * vx + vy * vy, k = l ? klemm(((x - hx[a]) * vx + (y - hy[a]) * vy) / l, 0, 1) : 0;
      const qx = x - hx[a] - vx * k, qy = y - hy[a] - vy * k, d = qx * qx + qy * qy;
      if (d < best) { best = d; ex = qx; ey = qy; }
    }
    if (best === Infinity) return;
    const weit = Math.hypot(ex, ey);
    if (weit < 0.04) return;
    const k = weit > SPRUNG ? 1 : 0.3;
    ex *= k; ey *= k;
    ich.x += ex; ich.y += ey;
    for (let i = 0; i < HN; i++) { hx[i] += ex; hy[i] += ey; }
    if (weit <= SPRUNG) { ich.dx -= ex; ich.dy -= ey; }
  }
  function melde() {
    const t = jetzt(), seit = t - gesendet;
    if (seit < SENDEN || (seit < RUHIG && Math.abs(dreh(ich.ziel - winkel)) < 0.008)) return;
    gesendet = t; winkel = ich.ziel;
    folge = folge + 1 & 63;
    zeiten[folge] = t;
    send({ a: 'w', w: Math.round(dreh(winkel) * 1000) / 1000, n: folge });
  }

  // ---- Spuren ----
  function zieh(f) {
    const s = f.spur, n = s.length;
    if (n < 4) { s.push(f.x, f.y, f.x, f.y); return; }
    s[n - 2] = f.x; s[n - 1] = f.y;
    if ((s[n - 4] - f.x) ** 2 + (s[n - 3] - f.y) ** 2 > GLIED * GLIED) s.push(f.x, f.y);
  }
  function hinaus(f, x, y) {
    f.draussen = true;
    f.spur = [x, y, f.x, f.y];
    bus.emit('spur', { nr: f.nr, me: f.nr === game.nr });
  }
  // Die eigene Spur beginnt und endet sofort, das Land kommt erst mit der Bestätigung. So lange bleibt sie liegen.
  function meineSpur(f, x, y) {
    const heim = game.gitter[zelleBei(f.x, f.y)] === f.nr;
    if (!f.draussen) { if (!heim) { drin = 0; abIndex = 0; hinaus(f, x, y); } return; }
    zieh(f);
    if (heim) {
      drin ||= jetzt();
      // Der Gastgeber fand, dass man gar nicht draußen war: dann kommt auch kein Land
      if (!draussenBeimHost && jetzt() - drin > leitung + 300) { f.draussen = false; f.spur = []; drin = 0; }
    } else if (drin) { drin = 0; abIndex = f.spur.length - 2; }
  }

  // ---- Fremde Figuren ----
  function gleite(f, t) {
    const w = wege.get(f.nr);
    if (!w?.length) return;
    let i = w.length - 1;
    while (i > 0 && w[i - 1].t >= t) i--;
    const b = w[i], a = w[i - 1];
    let d = b.d;
    if (!a || t <= a.t) { const p = a ?? b; f.x = p.x; f.y = p.y; f.w = p.w; d = p.d; }
    else if (t > b.t) {
      const s = Math.min(VORAUS, t - b.t) / 1000 * R.tempo;
      f.x = b.x + Math.cos(b.w) * s; f.y = b.y + Math.sin(b.w) * s; f.w = b.w;
      const weit = Math.hypot(f.x, f.y), max = R.radius - R.kopf;
      if (weit > max) { f.x *= max / weit; f.y *= max / weit; }
    } else {
      // Kurve durch beide Punkte in Laufrichtung
      const lang = b.t - a.t, k = (t - a.t) / lang, sehne = Math.hypot(b.x - a.x, b.y - a.y), k2 = k * k, k3 = k2 * k;
      const h1 = 2 * k3 - 3 * k2 + 1, h2 = k3 - 2 * k2 + k, h3 = 3 * k2 - 2 * k3, h4 = k3 - k2;
      f.x = h1 * a.x + h2 * sehne * Math.cos(a.w) + h3 * b.x + h4 * sehne * Math.cos(b.w);
      f.y = h1 * a.y + h2 * sehne * Math.sin(a.w) + h3 * b.y + h4 * sehne * Math.sin(b.w);
      f.w = dreh(a.w + dreh(b.w - a.w) * k);
      d = a.d && b.d ? 1 : k < 0.5 ? a.d : b.d;
    }
    return d;
  }

  // ---- Ereignisse vom Gastgeber ----
  function tot(f, e, alt, von) {
    const me = f.nr === game.nr, spur = f.spur;
    f.lebt = f.draussen = f.geschuetzt = false;
    f.spur = [];
    zaehle(f, 0);
    wege.delete(f.nr);
    rang();
    bus.emit('tot', { nr: f.nr, me, von, vonMir: !!von && von === game.nr, grund: e.grund, x: e.x / FEIN, y: e.y / FEIN, skin: f.skin, variante: f.variante, name: f.name, alt, spur });
  }
  const EV = {
    'claim-stand'(e) {
      game.gitter.fill(0);
      game.leute.clear();
      wege.clear();
      drift = uhr = null;
      const warDa = game.lage === 'spiel';
      for (const p of e.leute) {
        const f = figur(p);
        for (const z of entpacke(p.z)) { game.gitter[z] = f.nr; f.zellen++; }
        zaehle(f, f.zellen);
        Object.assign(f, { lebt: !!p.l, x: p.x / FEIN, y: p.y / FEIN, w: p.w / WFEIN, kills: p.kills, seit: game.zeit - Math.max(1, p.sec), draussen: !!(p.f & 1), geschuetzt: !!(p.f & 2), spur: p.spur.map(v => v / FEIN) });
        if (f.lebt) wege.set(f.nr, [{ t: e.t, x: f.x, y: f.y, w: f.w, d: p.f & 1 }]);
        game.leute.set(f.nr, f);
      }
      Object.assign(game, { phase: e.phase, modus: e.modus, krone: e.krone, nr: e.nr, ergebnis: e.erg, bereit: true });
      uhrStellen(e.rest);
      schief = 0;
      rang();
      const f = mein();
      if (f?.lebt) { setzeMich(f, f.x, f.y, f.w); game.ziel = f.w; game.leben = null; draussenBeimHost = f.draussen; }
      bus.emit('stand');
      // Nach dem Neuladen lebt die Figur vielleicht noch, nach einer Pause kann sie gefallen sein
      if (game.watch) setLage('zu');
      else if (f?.lebt) setLage('spiel');
      else if (warDa || game.lage === 'zu') setLage('start');
    },
    claim(e) {
      const t = jetzt(), luecke = t - e.t;
      drift = drift === null || Math.abs(luecke - drift) > 400 ? luecke : drift + (luecke - drift) * (luecke < drift ? 0.25 : 0.04);
      for (let i = 0; i + 4 < e.p.length; i += 5) {
        const f = game.leute.get(e.p[i]);
        if (!f?.lebt) continue;
        const x = e.p[i + 1] / FEIN, y = e.p[i + 2] / FEIN, w = e.p[i + 3] / WFEIN, z = e.p[i + 4];
        f.geschuetzt = !!(z & 2);
        let l = wege.get(f.nr);
        if (!l) wege.set(f.nr, l = []);
        if (l.length && l.at(-1).t >= e.t) l.length = 0;
        const p = l.length > 7 ? l.shift() : {};
        p.t = e.t; p.x = x; p.y = y; p.w = w; p.d = z & 1;
        l.push(p);
        if (f.nr === game.nr) { draussenBeimHost = !!(z & 1); vergleiche(x, y, z >> 2); }
      }
    },
    'claim-da'(e) {
      let f = game.leute.get(e.nr);
      if (!f || f.id !== e.id) game.leute.set(e.nr, f = figur(e));
      const me = e.id === game.me, x = e.x / FEIN, y = e.y / FEIN, w = e.w / WFEIN;
      Object.assign(f, { name: e.name, skin: e.s, variante: e.v, lebt: true, x, y, w, draussen: false, spur: [], zellen: 0, kills: 0, seit: game.zeit, geschuetzt: true });
      wege.set(e.nr, [{ t: e.t, x, y, w, d: 0 }]);
      if (me) { game.nr = e.nr; game.leben = null; game.ziel = w; setzeMich(f, x, y, w); }
      const neu = entpacke(e.z), geklaut = gib(f, neu);
      rang();
      bus.emit('da', { nr: f.nr, me, x, y });
      bus.emit('land', { nr: f.nr, me, neu, plus: f.anteil, geklaut, x, y, start: true });
      if (me) setLage('spiel');
    },
    'claim-land'(e) {
      const f = game.leute.get(e.nr);
      if (!f) return;
      const me = f.nr === game.nr, neu = entpacke(e.z), vorher = f.anteil, geklaut = gib(f, neu);
      if (me && abIndex && !drin) f.spur = f.spur.slice(abIndex); // schon wieder draußen: die neue Spur bleibt
      else { f.draussen = false; f.spur = []; }
      abIndex = me ? 0 : abIndex;
      if (me) { drin = 0; draussenBeimHost = false; }
      for (const p of wege.get(f.nr) ?? []) p.d = 0;     // die Darstellung hinkt nach und soll keine alte Spur neu beginnen
      rang();
      bus.emit('land', { nr: f.nr, me, neu, plus: f.anteil - vorher, geklaut, x: f.x, y: f.y, start: false });
    },
    'claim-tot'(e) {
      const f = game.leute.get(e.nr), v = e.von !== e.nr && game.leute.get(e.von);
      if (v) v.kills++;
      if (!f) return;
      const alt = raeume(f.nr), me = f.nr === game.nr, [max, kills, platz, leute, sekunden] = e.l;
      if (me) game.leben = { max, kills, platz, leute, von: v ? v.name : '', grund: e.grund, sekunden, neuerRekord: false };
      tot(f, e, alt, e.von);
      if (me) setLage('tot');
    },
    'claim-weg'(e) {
      const f = game.leute.get(e.nr);
      if (!f) return;
      const me = f.nr === game.nr, lebte = f.lebt, alt = raeume(f.nr);
      if (lebte && !me) tot(f, { grund: 'weg', x: f.x * FEIN, y: f.y * FEIN }, alt, 0);
      game.leute.delete(e.nr);
      wege.delete(e.nr);
      if (me) { game.nr = 0; if (!game.watch) setLage('start'); }
      rang();
      if (me && lebte) bus.emit('stand');                // ohne Knall, nur neu zeichnen
    },
    'claim-krone'(e) {
      const alt = game.krone;
      game.krone = e.nr;
      rang();
      bus.emit('krone', { nr: e.nr, me: !!e.nr && e.nr === game.nr, alt });
    },
    'claim-runde'(e) {
      game.gitter.fill(0);
      wege.clear();
      for (const f of game.leute.values()) { Object.assign(f, { lebt: false, draussen: false, spur: [], kills: 0, geschuetzt: false }); zaehle(f, 0); }
      Object.assign(game, { phase: 'spiel', modus: e.modus, krone: 0, ergebnis: null, rang: [] });
      uhrStellen(e.rest);
      bus.emit('runde', {});
      bus.emit('stand');
    },
    'claim-ende'(e) {
      Object.assign(game, { phase: 'ende', ergebnis: e.erg });
      uhrStellen(0);
      bus.emit('ende', { ergebnis: e.erg });
    },
  };

  const on = (name, fn) => offs.push(bus.on(name, fn));
  on('ui:los', e => { if (!game.watch) send({ a: 'los', skin: e.skin, name: e.name }); });
  on('ui:start', () => { send({ a: 'start' }); if (game.lage === 'tot') setLage('start'); });
  on('ui:modus', e => { if (game.host) send({ a: 'modus', m: e.modus }); });
  on('ui:runde', () => { if (game.host) send({ a: 'runde' }); });
  on('ui:ende', () => { if (game.host) send({ a: 'ende' }); });

  return {
    take(v) {
      Object.assign(game, { me: v.me, watch: v.watch, host: v.host, solo: v.solo });
      if (v.watch) setLage('zu'); else if (game.lage === 'zu') setLage('start');
      if (!game.bereit) { game.phase = v.phase; game.modus = v.modus; return; }
      // Ansicht und Ereignisse kommen in fester Reihenfolge an. Passt etwas zweimal nicht zusammen, wird alles neu geholt.
      let gleich = v.leute.length === game.leute.size;
      for (const p of v.leute) {
        const f = game.leute.get(p.nr);
        if (!f) { gleich = false; continue; }
        f.name = p.name; f.kills = p.kills;
        if (f.zellen !== p.zellen || f.lebt !== p.lebt) gleich = false;
      }
      schief = gleich ? 0 : schief + 1;
      if (schief > 1) { schief = 0; frage(); }
      if (ende && v.rest > 0) ende = jetzt() + v.rest;
    },
    event(ev) { if (!dead && ev && Object.hasOwn(EV, ev.k) && (game.bereit || ev.k === 'claim-stand')) EV[ev.k](ev); },
    update(dt) {
      const t = jetzt(), echt = bild < 0 ? dt * 1000 : t - bild;
      bild = t;
      if (!game.bereit) return frage();
      if (echt > PAUSE) { uhr = null; schuld = 0; gefragt = -Infinity; frage(); }
      if (ende) {
        game.rest = Math.max(0, ende - t);
        const s = Math.ceil(game.rest / 1000);
        if (s !== sek) { sek = s; if (s >= 1 && s <= 10 && game.phase === 'spiel') bus.emit('sekunde', { sec: s }); }
      }
      if (game.phase !== 'spiel') return;
      const soll = drift === null ? null : t - drift - HINTER;
      uhr = soll === null ? null : uhr === null || Math.abs(soll - uhr - echt) > 250 ? soll : uhr + echt + (soll - uhr - echt) * (1 - Math.exp(-echt / 200));
      for (const f of game.leute.values()) {
        if (!f.lebt) continue;
        const x = f.x, y = f.y;
        if (f.nr === game.nr) {
          if (echt <= PAUSE) weiter(f, echt / 1000);
          meineSpur(f, x, y);
          melde();
        } else if (uhr !== null) {
          const d = gleite(f, uhr);
          if (d === undefined) continue;
          if (d) { if (f.draussen) zieh(f); else hinaus(f, x, y); }
        }
      }
    },
    dispose() { dead = true; offs.forEach(off => off()); wege.clear(); },
  };
}
