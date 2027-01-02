// Keller-Claim: die KI. Drei Stile, jede Figur mit eigener Geduld, Reichweite und Vorsicht. Läuft beim Gastgeber. Vertrag: docs/claim.md
// Überlegt wird nur alle paar Schritte (das ist zugleich die Reaktionszeit), gelenkt und ausgewichen in jedem.
import { R, N, spalte, dreh, klemm } from './basis.js';

// tiefe: wie weit eine Schleife hinausreicht. jagd: so weit weg darf eine offene Spur sein. mut: unter 1 nur sichere Jagden.
// vorsicht: ab wann ein naher Gegner zur Umkehr zwingt. klau: Lust auf fremde Fläche. patzer: so oft passt sie eine Schleife lang nicht auf.
export const STILE = {
  jaeger: { tiefe: [4, 9], jagd: 36, mut: 0.95, vorsicht: 0.85, klau: 0.7, patzer: 0.2, wach: [0.13, 0.22], lust: 0.8 },
  bauer: { tiefe: [4, 10], jagd: 9, mut: 0.7, vorsicht: 1.35, klau: 0.1, patzer: 0.1, wach: [0.16, 0.28], lust: 0.35 },
  fuchs: { tiefe: [5, 13], jagd: 20, mut: 0.8, vorsicht: 1.1, klau: 1.1, patzer: 0.13, wach: [0.13, 0.24], lust: 0.6 },
};
const ARTEN = Object.keys(STILE);
const TAU = Math.PI * 2, RAND = R.radius - R.kopf - 0.6;
const SCHONZEIT = 9;             // Sekunden nach dem Einstieg werden Menschen nicht gejagt
const NAH = R.spur / 2;
const SICHER = NAH + 0.75; // so viel Abstand hält sie zur eigenen Spur
const WEICHEN = [0, 0.35, -0.35, 0.75, -0.75, 1.2, -1.2, 1.8, -1.8, 2.6, -2.6];

export function createBots(welt, { zufall = Math.random } = {}) {
  const bots = new Map(), heimweg = new Map(), alter = new Map(); // alter: wie lange lebt eine Figur schon (s)
  const rand = (a, b) => a + zufall() * (b - a);
  let zeit = 0, folge = Math.floor(zufall() * 3);

  const eigen = (nr, x, y) => welt.besitzer(x, y) === nr;
  // Von x,y in Richtung w: wie weit bis zur eigenen Fläche (rein = true) oder bis zu ihrem Ende. Kommt nichts, dann Infinity.
  function strahl(nr, x, y, w, max, rein) {
    const g = welt.gitter, cx = Math.cos(w), cy = Math.sin(w);
    for (let d = 0.6; d <= max; d += 0.8) {
      const a = spalte(x + cx * d), b = spalte(y + cy * d);
      if (a < 0 || b < 0 || a >= N || b >= N) return rein ? Infinity : d;
      if ((g[b * N + a] === nr) === rein) return d;
    }
    return rein ? Infinity : max;
  }
  // Kürzester Weg nach Hause: [Abstand, Winkel]. Für alle gemerkt, damit nicht jeder neu misst.
  function heim(f) {
    let h = heimweg.get(f.nr);
    if (h && zeit - h.at < 0.12) return h;
    if (!h) heimweg.set(f.nr, h = { at: 0, d: 0, w: 0 });
    h.at = zeit; h.d = Infinity;
    for (let i = 0; i < 20; i++) {
      const w = f.w + i * TAU / 20, d = strahl(f.nr, f.x, f.y, w, Math.min(70, h.d), true);
      if (d < h.d) { h.d = d; h.w = w; }
    }
    if (h.d === Infinity) { h.d = 70; h.w = Math.atan2(f.spur[1] - f.y || 0, f.spur[0] - f.x || 1); }
    return h;
  }
  // Nächster Punkt einer Spur zu x,y: schreibt nach nah
  const nah = { d: 0, x: 0, y: 0 };
  function spurNah(s, x, y) {
    nah.d = Infinity;
    for (let i = 0; i < s.length; i += 6) {
      const d = (s[i] - x) ** 2 + (s[i + 1] - y) ** 2;
      if (d < nah.d) { nah.d = d; nah.x = s[i]; nah.y = s[i + 1]; }
    }
    nah.d = Math.sqrt(nah.d);
    return nah;
  }

  // ---- Schleife planen ----
  function plane(b) {
    const { f, art } = b, groesse = Math.sqrt(f.zellen) * R.zelle;
    let best = null, wert = -Infinity;
    for (let i = 0; i < 9; i++) {
      const s = zufall() < 0.5 ? 1 : -1, w1 = f.w + rand(-1.5, 1.5), auf = rand(0.6, 1.5) * s, w2 = w1 + auf;
      const r1 = strahl(f.nr, f.x, f.y, w1, 60, false), r2 = strahl(f.nr, f.x, f.y, w2, 60, false);
      const t = rand(...art.tiefe) * b.gier * klemm(0.75 + groesse / 40, 0.8, 1.6);
      // Ein Bogen über der Fläche: hinaus, herum, wieder hinein
      const weg = [];
      let neu = 0, fremd = 0, raus = 0;
      for (let k = 0; k <= 6; k++) {
        const q = k / 6, w = w1 + auf * q, r = r1 + (r2 - r1) * q + t * (0.35 + 0.65 * Math.sin(Math.PI * klemm(q * 1.1, 0.12, 1)));
        let x = f.x + Math.cos(w) * r, y = f.y + Math.sin(w) * r;
        const weit = Math.hypot(x, y);
        if (weit > RAND) { raus++; x *= RAND / weit; y *= RAND / weit; }
        weg.push(x, y);
        for (const m of [0.35, 0.75]) { // Stichprobe zwischen Rand und Bogen
          const ab = r1 + (r2 - r1) * q, z = welt.besitzer(f.x + Math.cos(w) * (ab + (r - ab) * m), f.y + Math.sin(w) * (ab + (r - ab) * m));
          if (z !== f.nr) neu++;
          if (z && z !== f.nr) fremd++;
        }
      }
      const tief = Math.max(1, r2 - 2.5);
      weg.push(f.x + Math.cos(w2) * tief, f.y + Math.sin(w2) * tief);
      let gefahr = 0;
      for (const o of welt.leute.values()) if (o !== f && o.lebt) { const d = Math.hypot(o.x - weg[6], o.y - weg[7]); if (d < 22) gefahr += (22 - d) / 22; }
      const v = neu * t * 0.12 + fremd * art.klau * 0.9 - raus * 0.9 - r1 * 0.14 - gefahr * 3.2 * art.vorsicht + rand(0, 2.5);
      if (v > wert) { wert = v; best = weg; }
    }
    b.weg = best; b.punkt = 0; b.plan = 'schleife';
    b.traeumt = zufall() < art.patzer;
    b.seit = zeit;
  }

  // ---- Überlegen ----
  function bedroht(b) { // Sekunden, bis jemand die eigene Spur erreicht
    const f = b.f;
    let t = Infinity;
    for (const g of welt.leute.values()) {
      if (g === f || !g.lebt || Math.abs(g.x - f.x) > 70 || Math.abs(g.y - f.y) > 70) continue;
      const n = spurNah(f.spur, g.x, g.y), blick = Math.cos(Math.atan2(n.y - g.y, n.x - g.x) - g.w);
      t = Math.min(t, Math.max(0, n.d - NAH) * (1.5 - 0.5 * blick) / R.tempo); // wer wegschaut, ist weniger gefährlich
    }
    return t;
  }
  function beute(b) {
    const { f, art } = b;
    let ziel = null, wert = -Infinity;
    for (const g of welt.leute.values()) {
      if (g === f || !g.lebt || !g.draussen || g.schutz > 0 || g.spur.length < 8) continue;
      if (Math.abs(g.x - f.x) > art.jagd * 2 || Math.abs(g.y - f.y) > art.jagd * 2) continue;
      if (!bots.has(g.nr) && (alter.get(g.nr) ?? 0) < SCHONZEIT) continue;
      const n = spurNah(g.spur, f.x, f.y);
      if (n.d > art.jagd * b.weite) continue;
      let jaeger = 0;
      for (const o of bots.values()) if (o !== b && o.opfer === g.nr) jaeger++;
      if (jaeger > 1) continue;
      const drehung = Math.abs(dreh(Math.atan2(n.y - f.y, n.x - f.x) - f.w)) / R.drehen;
      const ich = n.d / R.tempo + drehung * 0.6, er = heim(g).d / R.tempo;
      const luft = er * art.mut - ich;
      if (luft < 0) continue;
      // Bin ich selbst offen, muss die eigene Spur das aushalten
      if (f.draussen && bedroht(b) < ich * 1.2 + 0.4) continue;
      const v = luft - ich * 0.8 + (b.opfer === g.nr ? 0.6 : 0);
      if (v > wert) { wert = v; ziel = g; }
    }
    return ziel;
  }
  function denke(b) {
    const { f, art } = b, zuhause = eigen(f.nr, f.x, f.y);
    if (b.nurHeim) { b.plan = 'heim'; return; }
    if (b.plan === 'jagd') {
      const g = welt.leute.get(b.opfer);
      if (g?.lebt && g.draussen && zeit - b.seit < b.geduld && beute(b) === g) return;
      b.opfer = 0; b.plan = 'heim'; b.ruhe = zeit + rand(1, 4);
    } else if (zeit > b.ruhe) {
      const g = beute(b);
      if (g && zufall() < art.lust) { b.plan = 'jagd'; b.opfer = g.nr; b.seit = zeit; return; }
      if (g) b.ruhe = zeit + rand(0.6, 2); // diesmal nicht
    }
    if (f.draussen && b.plan !== 'heim') {
      const lang = f.spur.length / 2 * R.tempo * R.takt / 1000;
      if (lang > b.mass) { b.plan = 'heim'; return; }
      const zurueck = heim(f).d / R.tempo;
      if (!b.traeumt && bedroht(b) < zurueck * art.vorsicht + b.angst) b.plan = 'heim';
    }
    // Wieder zu Hause: noch ein Stück weiter, dann die nächste Schleife
    if (zuhause && b.plan === 'heim') { if (!b.daheim) b.daheim = zeit + rand(0, 0.35); if (zeit >= b.daheim) { b.daheim = 0; plane(b); } }
    else if (!zuhause) b.daheim = 0;
    if (b.plan === 'schleife' && zuhause && zeit - b.seit > 6) plane(b);
  }

  // ---- Lenken ----
  function wunsch(b) {
    const f = b.f;
    if (b.plan === 'jagd') {
      const g = welt.leute.get(b.opfer);
      if (g?.lebt && g.spur.length > 3) { const n = spurNah(g.spur, f.x, f.y); return Math.atan2(n.y - f.y, n.x - f.x); }
      b.plan = 'heim';
    }
    if (b.plan === 'schleife') {
      const p = b.weg;
      while (b.punkt < p.length && Math.hypot(p[b.punkt] - f.x, p[b.punkt + 1] - f.y) < 2.6) b.punkt += 2;
      if (b.punkt < p.length) return Math.atan2(p[b.punkt + 1] - f.y, p[b.punkt] - f.x);
      b.plan = 'heim';
    }
    if (!eigen(f.nr, f.x, f.y)) return heim(f).w;
    // Zu Hause ohne Plan: im Bogen in der Fläche bleiben
    if (strahl(f.nr, f.x, f.y, f.w, 5, false) >= 5) return f.w + 0.25 * b.seite;
    let w = f.w, weit = -1;
    for (let i = 0; i < 12; i++) { const v = f.w + i * TAU / 12, d = strahl(f.nr, f.x, f.y, v, 12, false) - Math.abs(dreh(v - f.w)) * 0.8; if (d > weit) { weit = d; w = v; } }
    return w;
  }
  const enge = new Float64Array(400); // Stücke der eigenen Spur in der Nähe des Kopfes
  // Wie lange geht Richtung w gut? Rechnet die eigene Bewegung ein Stück voraus.
  function frei(b, ziel, n, koepfe) {
    const f = b.f, dt = 0.055;
    let x = f.x, y = f.y, w = f.w;
    for (let k = 1; k <= 11; k++) {
      w += klemm(dreh(ziel - w), -R.drehen * dt, R.drehen * dt);
      x += Math.cos(w) * R.tempo * dt; y += Math.sin(w) * R.tempo * dt;
      const daheim = eigen(f.nr, x, y);
      if (f.draussen && daheim) return 99;
      for (let i = 0; i < n; i += 2) if ((enge[i] - x) ** 2 + (enge[i + 1] - y) ** 2 < SICHER * SICHER) return k;
      if (koepfe && !daheim) for (const o of welt.leute.values()) {
        if (o === f || !o.lebt || o.schutz > 0) continue;
        const s = R.tempo * dt * k;
        if ((o.x + Math.cos(o.w) * s - x) ** 2 + (o.y + Math.sin(o.w) * s - y) ** 2 < 6.5) return k + 0.5;
      }
    }
    return 99;
  }
  function lenke(b) {
    const f = b.f;
    let w = wunsch(b);
    if (b.plan !== 'jagd') w += Math.sin(zeit * b.takt + b.nr) * b.zitter;
    let n = 0;
    if (f.draussen) {
      const s = f.spur;
      let weg = 0;
      for (let i = s.length - 4; i >= 0 && n < 398; i -= 2) {
        weg += R.tempo * R.takt / 1000;
        if (weg < R.eigene - 1) continue;
        if (Math.abs(s[i] - f.x) < 12 && Math.abs(s[i + 1] - f.y) < 12) { enge[n++] = s[i]; enge[n++] = s[i + 1]; }
      }
    }
    let koepfe = false;
    for (const o of welt.leute.values()) if (o !== f && o.lebt && Math.abs(o.x - f.x) < 19 && Math.abs(o.y - f.y) < 19) { koepfe = true; break; }
    if (n || koepfe) {
      let beste = w, lang = -1;
      for (const a of WEICHEN) { const l = frei(b, w + a, n, koepfe); if (l > lang) { lang = l; beste = w + a; if (l === 99) break; } }
      w = beste;
    }
    welt.lenke(b.nr, w);
  }

  return {
    // stil: einer aus STILE, 'heim' = nur auf die eigene Fläche und dort bleiben (für Menschen, die gerade nicht lenken)
    rein(nr, stil) {
      const f = welt.leute.get(nr);
      if (!f?.lebt) return;
      const nurHeim = stil === 'heim', name = STILE[stil] ? stil : ARTEN[folge++ % ARTEN.length], art = STILE[name];
      bots.set(nr, {
        nr, f, stil: name, art, nurHeim, plan: 'heim', weg: [], punkt: 0, opfer: 0, seit: zeit, ruhe: zeit + rand(1, 3), daheim: 0, traeumt: false,
        gier: rand(0.8, 1.25), weite: rand(0.75, 1.15), angst: rand(0.1, 0.45), geduld: rand(1.8, 4), mass: rand(38, 75), seite: zufall() < 0.5 ? -1 : 1,
        takt: rand(1.2, 2.6), zitter: rand(0.05, 0.16), next: zeit + rand(0, 0.25),
      });
    },
    raus(nr) { bots.delete(nr); heimweg.delete(nr); },
    stil: nr => bots.get(nr)?.stil,
    sichern: () => ({ zeit, folge, alter: [...alter], bots: [...bots.values()].map(({ f, art, ...b }) => b) }),
    laden(s) {
      ({ zeit, folge } = s);
      for (const [nr, a] of s.alter) alter.set(nr, a);
      for (const b of s.bots) bots.set(b.nr, { ...b, f: welt.leute.get(b.nr), art: STILE[b.stil] });
    },
    update(dt) {
      zeit += dt;
      for (const f of welt.leute.values()) alter.set(f.nr, f.lebt ? (alter.get(f.nr) ?? 0) + dt : 0);
      for (const b of bots.values()) {
        const f = welt.leute.get(b.nr);
        if (!f?.lebt) { bots.delete(b.nr); continue; }
        b.f = f;
        if (zeit >= b.next) { b.next = zeit + rand(...b.art.wach); denke(b); }
        lenke(b);
      }
    },
  };
}
