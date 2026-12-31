// Keller-Claim: Effekte beim Einnehmen, bei Kills, beim eigenen Tod und für die Krone. Vertrag: docs/claim.md
import { R, N, mitte, klemm } from './basis.js';
import { look, muster } from './skins.js';
import { DICKE, scheibe, leinwand, imBild, federn } from './bild.js';

const MAX = 520;                             // Teile im Vorrat
const GOLD = ['#ffcf5a', '#fff1b0', '#e08a1c'];
const ringe = (n, neu) => Array.from({ length: n }, neu);

export function createJuice(app) {
  const { game, bus, c: haupt } = app, ruhig = app.calm;
  const sicht = () => app.buehne?.sicht ?? [0, 0, 0, 0];

  // ---- Teile: fester Vorrat, der älteste Platz wird überschrieben ----
  const F = () => new Float32Array(MAX);
  const px = F(), py = F(), pz = F(), vx = F(), vy = F(), vz = F(), gr = F(), dr = F(), dv = F(), rest = F(), farben = new Array(MAX).fill('');
  let kopfNr = 0, lebend = 0;
  function teil(x, y, w, tempo, hoch, groesse, dauer, farbe) {
    const i = kopfNr;
    kopfNr = (kopfNr + 1) % MAX;
    px[i] = x; py[i] = y; pz[i] = 0.3;
    vx[i] = Math.cos(w) * tempo; vy[i] = Math.sin(w) * tempo; vz[i] = hoch;
    gr[i] = groesse; dr[i] = Math.random() * 6.3; dv[i] = (Math.random() - 0.5) * 16; rest[i] = dauer; farben[i] = farbe;
    lebend = Math.max(lebend, dauer);
  }
  const zahl = n => Math.ceil(ruhig ? n * 0.3 : n);
  // Farbe je Block statt je Teil: gleiche Farben liegen hintereinander und werden in einem Zug gefüllt
  function schwall(x, y, n, l, kraft = 1) {
    n = zahl(n);
    for (let i = 0; i < n; i++) teil(x, y, Math.random() * 6.3, (4 + Math.random() * 17) * kraft, 5 + Math.random() * 13, (0.22 + Math.random() * 0.5) * (0.7 + 0.3 * kraft), 0.55 + Math.random() * 0.6, l[Math.floor(i * l.length / n)]);
  }
  function bewege(dt) {
    if (lebend <= 0) return;
    lebend -= dt;
    const bremse = Math.exp(-2.6 * dt);
    for (let i = 0; i < MAX; i++) {
      if (rest[i] <= 0) continue;
      rest[i] -= dt;
      vx[i] *= bremse; vy[i] *= bremse; vz[i] -= 42 * dt;
      px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt; dr[i] += dv[i] * dt;
      if (pz[i] < 0) { pz[i] = 0; vz[i] *= -0.4; vx[i] *= 0.6; vy[i] *= 0.6; dv[i] *= 0.5; }
    }
  }
  function teile(c, s) {
    if (lebend <= 0) return;
    c.fillStyle = 'rgba(0,0,0,.3)';
    c.beginPath();
    for (let i = 0; i < MAX; i++) if (rest[i] > 0 && imBild(s, px[i], py[i], 1)) { const g = gr[i] * Math.min(1, rest[i] * 4); c.rect(px[i] - g / 2 + 0.1, py[i] - g / 3 + 0.25, g, g * 0.7); }
    c.fill();
    let farbe = '';
    for (let i = 0; i < MAX; i++) {
      const y = py[i] - pz[i] * 0.7;
      if (rest[i] <= 0 || !imBild(s, px[i], y, 1)) continue;
      if (farbe !== farben[i]) { if (farbe) c.fill(); c.fillStyle = farbe = farben[i]; c.beginPath(); }
      const g = gr[i] * Math.min(1, rest[i] * 4) * 0.7, a = Math.cos(dr[i]) * g, b = Math.sin(dr[i]) * g, x = px[i];
      c.moveTo(x + a, y + b); c.lineTo(x - b, y + a); c.lineTo(x - a, y - b); c.lineTo(x + b, y - a); c.closePath();
    }
    if (farbe) c.fill();
  }

  // ---- Wellen über neue Flächen, vergehende Flächen, Lichter, Texte ----
  const ring = scheibe(256, [[0, 'rgba(255,255,255,.05)'], [0.55, 'rgba(255,255,255,.1)'], [0.8, 'rgba(255,255,255,.4)'], [0.93, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']]);
  const ringMuster = haupt.createPattern(ring, 'no-repeat'), matrix = new DOMMatrix();
  const druck = scheibe(256, [[0, 'rgba(255,255,255,0)'], [0.68, 'rgba(255,255,255,0)'], [0.9, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]);
  const goldRing = scheibe(256, [[0, 'rgba(255,225,130,.55)'], [0.5, 'rgba(255,207,90,.25)'], [0.88, 'rgba(255,225,130,.9)'], [1, 'rgba(255,207,90,0)']]);
  const blitz = scheibe(128, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,250,225,.75)'], [1, 'rgba(255,220,150,0)']]);
  const rot = scheibe(128, [[0, 'rgba(210,40,30,0)'], [0.55, 'rgba(210,40,30,.12)'], [1, 'rgba(190,25,20,.75)']]);
  const wellen = ringe(6, () => ({ t: 9, dauer: 0 })), reste = ringe(6, () => ({ t: 9, dauer: 0 })), lichter = ringe(12, () => ({ t: 9, dauer: 0 }));
  const texte = ringe(5, () => ({ t: 9, dauer: 0, cv: leinwand(560, 120) }));
  let schreck = 0;
  const frei = liste => { let alt = liste[0]; for (const e of liste) if (e.t - e.dauer > alt.t - alt.dauer) alt = e; alt.t = 0; return alt; };
  const licht = (bild, x, y, r, dauer, stark = 1) => Object.assign(frei(lichter), { bild, x, y, r, dauer, stark });
  function schreibe(cv, worte, farbe) {
    const c = cv.getContext('2d');
    c.clearRect(0, 0, 560, 120);
    c.font = '800 72px "Segoe UI Variable Display","Segoe UI",ui-rounded,system-ui,sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = 16; c.strokeStyle = '#0a1a1d'; c.strokeText(worte, 280, 62, 520);
    c.fillStyle = farbe; c.fillText(worte, 280, 62, 520);
  }
  function text(worte, gross, farbe) {
    const ich = game.leute.get(game.nr), t = frei(texte);
    let platz = 0;
    for (const o of texte) if (o !== t && o.t < o.dauer) platz = Math.max(platz, o.platz + 1);
    Object.assign(t, { dauer: 1.25, gross, platz, x: ich?.x ?? 0, y: ich?.y ?? 0 });
    schreibe(t.cv, worte, farbe);
  }

  // Kasten einer Zellenliste in Weltmaßen
  const kasten = [0, 0, 0, 0];
  function messe(zellen) {
    let a0 = N, a1 = 0, b0 = N, b1 = 0;
    for (let i = 0; i < zellen.length; i++) {
      const a = zellen[i] % N, b = (zellen[i] - a) / N;
      if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < b0) b0 = b; if (b > b1) b1 = b;
    }
    kasten[0] = mitte(a0); kasten[1] = mitte(b0); kasten[2] = mitte(a1); kasten[3] = mitte(b1);
    const s = sicht();
    return kasten[0] < s[2] && kasten[2] > s[0] && kasten[1] < s[3] && kasten[3] > s[1];
  }
  const wahl = new Int32Array(48);
  // Zufällige Randzellen der neuen Fläche, die im Bild liegen
  function randzellen(zellen, nr, menge) {
    const g = game.gitter, s = sicht();
    let n = 0, gesehen = 0;
    for (let i = 0; i < zellen.length; i++) {
      const z = zellen[i];
      if (g[z - 1] === nr && g[z + 1] === nr && g[z - N] === nr && g[z + N] === nr) continue;
      if (!imBild(s, mitte(z % N), mitte(Math.floor(z / N)))) continue;
      gesehen++;
      if (n < menge) wahl[n++] = z;
      else { const k = Math.floor(Math.random() * gesehen); if (k < menge) wahl[k] = z; }
    }
    return n;
  }

  function land({ nr, me, neu, plus, x, y, start }) {
    const f = game.leute.get(nr);
    if (!f || !neu?.length) return;
    if (me && !start && plus >= 0.05) text(`+${plus.toFixed(1).replace('.', ',')} %`, klemm(22 + plus * 2.5, 22, 40), '#8ff0c4');
    if (!messe(neu)) return;
    const l = look(f.skin, f.variante);
    if (start) {
      if (!ruhig) licht(druck, x, y, R.start * 1.9, 0.5, 0.7);
      return schwall(x, y, me ? 20 : 8, [l.farbe, l.hell], 0.8);
    }
    const weit = Math.hypot(Math.max(x - kasten[0], kasten[2] - x), Math.max(y - kasten[1], kasten[3] - y));
    if (me || neu.length > 60) {
      const lauf = klemm(weit / 75, 0.3, 0.75);
      Object.assign(frei(wellen), { f: { skin: f.skin, variante: f.variante }, l, pfad: app.flaechen.pfadAus(neu), x, y, weit: weit + 3, lauf, dauer: lauf + 0.3, stark: me ? 1 : 0.5 });
    }
    const n = randzellen(neu, nr, zahl(me ? klemm(14 + neu.length / 60, 14, 48) : 10));
    for (let i = 0; i < n; i++) {
      const a = mitte(wahl[i] % N), b = mitte(Math.floor(wahl[i] / N));
      teil(a, b, Math.atan2(b - y, a - x) + (Math.random() - 0.5), 2 + Math.random() * 6, 6 + Math.random() * 8, 0.18 + Math.random() * 0.3, 0.45 + Math.random() * 0.4, i < n / 2 ? l.hell : l.farbe);
    }
    if (me && !ruhig && plus > 4) app.buehne.shake?.(Math.min(0.25, plus / 40));
  }

  function tot({ me, vonMir, x, y, skin, variante, alt, spur }) {
    const s = sicht(), l = look(skin, variante), nah = imBild(s, x, y, 4), stark = me || vonMir;
    if (vonMir) {
      text('+1 KILL!', 38, '#ffcf5a');
      app.halt?.(40);
      if (!ruhig) app.buehne.shake?.(0.4);
    }
    if (me) {
      schreck = 1;
      app.halt?.(90);
      if (!ruhig) app.buehne.shake?.(0.85);
    }
    if (alt?.length && messe(alt)) {
      Object.assign(frei(reste), { f: { skin, variante }, l, pfad: app.flaechen.pfadAus(alt), spur: null, dauer: 0.75 });
      const n = zahl(klemm(12 + alt.length / 120, 12, stark ? 70 : 36));
      for (let i = 0; i < n; i++) {
        const z = alt[Math.floor(Math.random() * alt.length)], a = mitte(z % N), b = mitte(Math.floor(z / N));
        if (imBild(s, a, b)) teil(a, b, Math.random() * 6.3, 1 + Math.random() * 5, 3 + Math.random() * 8, 0.35 + Math.random() * 0.55, 0.5 + Math.random() * 0.6, i < n / 2 ? l.farbe : l.dunkel);
      }
    }
    if (spur?.length >= 4) {
      const p = new Path2D(), schritt = Math.max(2, 2 * Math.ceil(spur.length / 2 / zahl(stark ? 44 : 20)));
      p.moveTo(spur[0], spur[1]);
      for (let i = 2; i < spur.length; i += 2) p.lineTo(spur[i], spur[i + 1]);
      Object.assign(frei(reste), { l, pfad: null, spur: p, dauer: 0.35 });
      for (let i = 0; i < spur.length; i += schritt) if (imBild(s, spur[i], spur[i + 1])) teil(spur[i], spur[i + 1], Math.random() * 6.3, 2 + Math.random() * 5, 4 + Math.random() * 7, 0.25 + Math.random() * 0.3, 0.4 + Math.random() * 0.4, l.spur ?? l.farbe);
    }
    if (!nah) return;
    schwall(x, y, me ? 84 : vonMir ? 64 : 34, [l.farbe, l.hell, l.dunkel, '#ffffff'], me ? 1.35 : 1);
    if (ruhig) return;
    licht(blitz, x, y, stark ? 7 : 4.5, 0.2);
    licht(druck, x, y, stark ? 11 : 7, 0.45);
    if (me) licht(druck, x, y, 19, 0.75, 0.7);
  }

  function krone({ nr, me }) {
    const f = game.leute.get(nr);
    if (!me || !f?.lebt) return;
    licht(goldRing, f.x, f.y, 7, 0.8);
    schwall(f.x, f.y, 26, GOLD, 0.8);
  }

  function leer() {
    rest.fill(0);
    lebend = schreck = 0;
    for (const liste of [wellen, reste, lichter, texte]) for (const e of liste) e.t = 9;
  }
  const off = [bus.on('land', land), bus.on('tot', tot), bus.on('krone', krone), bus.on('stand', leer), bus.on('runde', leer)];

  function welle(c, e) {
    const k = e.t / e.dauer, r = e.weit * Math.min(1.1, e.t / e.lauf);
    if (!ruhig) {
      // Die neue Fläche springt kurz als Platte hoch und setzt sich wieder
      const h = e.stark * 0.9 * Math.sin(Math.PI * Math.min(1, e.t / 0.3));
      if (h > 0.02) {
        c.fillStyle = e.l.dunkel; c.fill(e.pfad, 'evenodd');
        c.translate(0, -h);
        c.fillStyle = muster(c, e.f.skin, e.f.variante) ?? e.l.farbe; c.fill(e.pfad, 'evenodd');
      }
      const m = 2 * r / 256;
      matrix.a = matrix.d = Math.max(0.001, m); matrix.e = e.x - r; matrix.f = e.y - r;
      ringMuster.setTransform(matrix);
      c.globalAlpha = e.stark * 0.7 * (1 - k * k);
      c.fillStyle = ringMuster; c.fill(e.pfad, 'evenodd');
      if (h > 0.02) c.translate(0, h);
    } else {
      c.globalAlpha = 0.3 * e.stark * (1 - k);
      c.fillStyle = e.l.hell; c.fill(e.pfad, 'evenodd');
    }
    // Glühen am Rand: breit und zart, darüber schmal und hell
    c.strokeStyle = e.l.hell;
    c.globalAlpha = 0.28 * e.stark * (1 - k); c.lineWidth = 1.5; c.stroke(e.pfad);
    c.globalAlpha = 0.85 * e.stark * (1 - k); c.lineWidth = 0.35; c.stroke(e.pfad);
    c.globalAlpha = 1;
  }
  function vergeht(c, e) {
    const k = e.t / e.dauer;
    c.globalAlpha = 1 - k;
    if (e.spur) {
      c.strokeStyle = e.l.hell; c.lineWidth = R.spur * (1 - 0.6 * k); c.stroke(e.spur);
    } else {
      const tief = ruhig ? 0 : DICKE * k;                // sackt in den Boden
      c.translate(0, DICKE);
      c.fillStyle = e.l.dunkel; c.fill(e.pfad, 'evenodd');
      c.translate(0, tief - DICKE);
      c.fillStyle = muster(c, e.f.skin, e.f.variante) ?? e.l.farbe; c.fill(e.pfad, 'evenodd');
      if (!ruhig && k < 0.25) { c.globalAlpha = 0.55 * (1 - k * 4); c.fillStyle = '#fff'; c.fill(e.pfad, 'evenodd'); }
      c.translate(0, -tief);
    }
    c.globalAlpha = 1;
  }

  // Jeder Effekt einmal fast unsichtbar vorab: sonst lädt die Grafikkarte erst beim ersten Treffer und das Bild stockt
  let warm = 0;
  for (const t of texte) schreibe(t.cv, '+1 KILL! 0,23456789 %', '#ffcf5a');
  function vorab(c) {
    const s = sicht(), x = (s[0] + s[2]) / 2, y = (s[1] + s[3]) / 2, p = new Path2D(), l = look(0, 0);
    p.moveTo(x - 4, y - 4); p.lineTo(x + 5, y - 3); p.lineTo(x + 1, y + 4); p.closePath();
    matrix.a = matrix.d = 0.05; matrix.e = x - 6; matrix.f = y - 6;
    ringMuster.setTransform(matrix);
    c.globalAlpha = 0.004;
    for (const farbe of [ringMuster, l.farbe, muster(c, 0, 0) ?? l.farbe]) { c.fillStyle = farbe; c.fill(p, 'evenodd'); }
    c.strokeStyle = l.hell; c.lineWidth = 1.5; c.stroke(p);
    c.beginPath();
    for (let i = 0; i < 60; i++) { const a = x - 5 + i % 10, b = y - 3 + Math.floor(i / 10); c.moveTo(a + 0.4, b); c.lineTo(a, b + 0.3); c.lineTo(a - 0.3, b); c.lineTo(a, b - 0.4); c.closePath(); }
    c.fill();
    for (const b of [druck, goldRing, blitz, rot, ...texte.map(t => t.cv)]) c.drawImage(b, x - 3, y - 3, 6, 6);
    c.globalAlpha = 1;
  }

  return {
    update(dt) {
      bewege(dt);
      schreck = Math.max(0, schreck - dt * 1.4);
      for (const liste of [wellen, reste, lichter, texte]) for (const e of liste) if (e.t < e.dauer && (e.t += dt) >= e.dauer) e.pfad = e.spur = null;
    },
    boden(c) {                                           // von bild.js zwischen Flächen und Spuren gerufen
      c.lineJoin = c.lineCap = 'round';
      if (warm < 3 && game.bereit) { warm++; vorab(c); }
      for (const e of reste) if (e.t < e.dauer) vergeht(c, e);
      for (const e of wellen) if (e.t < e.dauer) welle(c, e);
    },
    draw(c) {
      for (const e of lichter) {
        if (e.t >= e.dauer) continue;
        const k = e.t / e.dauer, r = e.r * (ruhig ? 1 : 0.15 + 0.85 * (1 - (1 - k) ** 3));
        c.globalAlpha = e.stark * (1 - k);
        c.drawImage(e.bild, e.x - r, e.y - r, 2 * r, 2 * r);
      }
      c.globalAlpha = 1;
      teile(c, sicht());
    },
    oben(c) {
      if (schreck > 0) {
        c.globalAlpha = schreck * (ruhig ? 0.3 : 0.6);
        c.drawImage(rot, 0, 0, app.canvas.clientWidth, app.canvas.clientHeight);
        c.globalAlpha = 1;
      }
      const ich = game.leute.get(game.nr);
      for (const e of texte) {
        if (e.t >= e.dauer) continue;
        if (ich?.lebt) { e.x = ich.x; e.y = ich.y; }     // bleibt bei der eigenen Figur
        const [x, y] = app.buehne.zuBild(e.x, e.y), k = e.t / e.dauer, m = e.gross / 72 * (ruhig ? 1 : Math.max(0.05, federn(e.t / 0.3)));
        const w = 560 * m, h = 120 * m;
        c.globalAlpha = Math.min(1, (1 - k) * 3);
        c.drawImage(e.cv, x - w / 2, y - 78 - e.platz * 40 - (ruhig ? 0 : 34 * k) - h / 2, w, h);
      }
      c.globalAlpha = 1;
    },
    dispose() { for (const f of off) f(); leer(); },
  };
}
