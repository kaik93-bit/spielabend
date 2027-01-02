// Keller-Verräter: Kartoffelsäcke, Staub, Funken, Dampf und Jubel. Vertrag: docs/verrat.md
// Zeichnet vor dem Licht: was im Dunkeln liegt, bleibt dunkel. Ereignisse kommen nur für Sichtbares.
import { R, FARBEN, klemm } from './basis.js';
import { LUKEN, REPARATUR, RAEUME, TUEREN } from './karte.js';
import { malFigur } from './figuren.js';

const MAX = 260, TAU = Math.PI * 2, TINTE = '#1b1a24';
const STAUB = 0, DAMPF = 1, FUNKE = 2, SCHNIPSEL = 3;
const BUNT = ['#ffcf5a', '#ff7a47', '#5fe0ab', '#f2f8f7', '#27b9c4'];
const WURF = 1.25, SELBST = 2.9;           // Sekunden: Sack übergestülpt bis umgefallen; großes Bild beim Opfer
const KASTEN = [-4, 0, 108, 134], SACKHOCH = 1.25; // Sackbild in eigenen Maßen, Höhe in der Welt
const JUTE = new Map();                    // `Farbe * 4096 + Pixel` -> gemerktes Sackbild

const leinwand = (w, h = w) => { const e = document.createElement('canvas'); e.width = Math.max(1, Math.round(w)); e.height = Math.max(1, Math.round(h)); return e; };
function weich(farbe, kern = 0) {
  const e = leinwand(64), g = e.getContext('2d'), v = g.createRadialGradient(32, 32, kern, 32, 32, 32);
  v.addColorStop(0, `rgba(${farbe},.9)`); v.addColorStop(0.5, `rgba(${farbe},.42)`); v.addColorStop(1, `rgba(${farbe},0)`);
  g.fillStyle = v; g.fillRect(0, 0, 64, 64);
  return e;
}
// Zugebundener Kartoffelsack, Schleife und Flicken in der Farbe des Opfers
function sackBild(farbe, px) {
  const key = farbe * 4096 + px, da = JUTE.get(key);
  if (da) return da;
  const e = leinwand(px * KASTEN[2] / KASTEN[3], px), g = e.getContext('2d'), s = px / KASTEN[3], f = (FARBEN[farbe] ?? FARBEN[0])[1];
  const rumpf = new Path2D('M26 46C9 62 1 98 13 119Q19 129 50 129Q81 129 87 119C99 98 91 62 74 46Q50 39 26 46Z');
  const zipfel = new Path2D('M38 45C36 32 27 21 21 15Q31 17 36 8Q43 16 50 6Q58 16 65 8Q69 17 79 15C73 21 64 32 62 45Z');
  g.scale(s, s); g.translate(-KASTEN[0], -KASTEN[1]);
  g.lineJoin = g.lineCap = 'round';
  for (const p of [zipfel, rumpf]) {
    g.fillStyle = p === rumpf ? '#c79a5d' : '#b28449'; g.fill(p);
    g.save(); g.clip(p);
    g.lineWidth = 1; g.strokeStyle = 'rgba(92,58,24,.3)'; g.beginPath();
    for (let i = -40; i < 150; i += 5) { g.moveTo(i, 0); g.quadraticCurveTo(i + 6, 70, i, 134); g.moveTo(-6, i); g.quadraticCurveTo(50, i + 9, 106, i); }
    g.stroke();
    g.fillStyle = 'rgba(60,32,10,.28)'; g.beginPath(); g.ellipse(92, 92, 26, 52, 0.25, 0, TAU); g.fill(); // Schattenseite
    g.fillStyle = 'rgba(255,233,185,.28)'; g.beginPath(); g.ellipse(28, 76, 10, 24, 0.3, 0, TAU); g.fill();
    g.restore();
    g.strokeStyle = TINTE; g.lineWidth = 3.4; g.stroke(p);
  }
  // Falten unter der Schnur
  g.lineWidth = 2.2; g.strokeStyle = 'rgba(60,32,10,.6)'; g.stroke(new Path2D('M40 50Q36 58 34 68M50 50V62M60 50Q65 58 67 66'));
  // Flicken mit Stichen
  g.save(); g.translate(61, 100); g.rotate(-0.16);
  g.fillStyle = f; g.strokeStyle = TINTE; g.lineWidth = 2.4; g.beginPath(); g.rect(-13, -11, 26, 22); g.fill(); g.stroke();
  g.strokeStyle = '#fff6e2'; g.lineWidth = 2; g.setLineDash([3.5, 4]); g.strokeRect(-9.5, -7.5, 19, 15); g.restore();
  // Schleife
  const schleife = new Path2D('M50 45C38 33 24 35 25 45C26 55 40 54 50 45C60 54 74 55 75 45C76 35 62 33 50 45ZM47 47L37 65L46 62ZM53 47L64 64L55 62Z');
  g.fillStyle = f; g.fill(schleife); g.lineWidth = 2.8; g.stroke(schleife);
  g.beginPath(); g.ellipse(50, 45, 6, 5, 0, 0, TAU); g.fill(); g.stroke();
  JUTE.set(key, e);
  return e;
}
function stoff() {
  const e = leinwand(48), g = e.getContext('2d');
  g.fillStyle = '#8a6233'; g.fillRect(0, 0, 48, 48);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = (x + y) % 2 ? '#a87a43' : '#775127';
    if ((x + y) % 2) g.fillRect(x * 12 + 1, y * 12 + 3, 12, 6); else g.fillRect(x * 12 + 3, y * 12 + 1, 6, 12);
  }
  return e;
}

export function createEffekte(app) {
  const { game, bus } = app, ruhig = app.calm;
  const sicht = () => app.buehne?.sicht ?? [0, 0, 0, 0];
  const imBild = (x, y, rand = 1.5) => { const s = sicht(); return x > s[0] - rand && y > s[1] - rand && x < s[2] + rand && y < s[3] + rand; };

  // ---- Teile: fester Vorrat, der älteste Platz wird überschrieben ----
  const F = () => new Float32Array(MAX);
  const px = F(), py = F(), pz = F(), vx = F(), vy = F(), vz = F(), gr = F(), dr = F(), dv = F(), rest = F(), dauer = F(), art = new Uint8Array(MAX), farben = new Array(MAX).fill('');
  const wolken = [weich('214,190,148'), weich('236,240,236')];
  let naechster = 0, lebend = 0;
  function teil(a, x, y, z, w, tempo, hoch, groesse, zeit, farbe = '') {
    const i = naechster;
    naechster = (naechster + 1) % MAX;
    art[i] = a; px[i] = x; py[i] = y; pz[i] = z; vx[i] = Math.cos(w) * tempo; vy[i] = Math.sin(w) * tempo * 0.6; vz[i] = hoch;
    gr[i] = groesse; dr[i] = Math.random() * TAU; dv[i] = (Math.random() - 0.5) * 14; rest[i] = dauer[i] = zeit; farben[i] = farbe;
    lebend = Math.max(lebend, zeit);
  }
  const zahl = n => ruhig ? Math.ceil(n * 0.3) : n, z = (a, b) => a + Math.random() * (b - a);
  const staub = (x, y, n, kraft = 1) => { for (let i = zahl(n); i > 0; i--) teil(STAUB, x + z(-0.2, 0.2), y, z(0, 0.3), z(0, TAU), z(0.6, 2.4) * kraft, z(0.2, 0.9), z(0.18, 0.42), z(0.45, 0.95)); };
  const funken = (x, y, n, hoch = 0.6) => { for (let i = zahl(n); i > 0; i--) teil(FUNKE, x, y, hoch, z(0, TAU), z(1, 4.5), z(0.5, 4), z(0.03, 0.06), z(0.25, 0.6), i % 3 ? '#ffd873' : '#fff6d8'); };
  const jubel = (x, y, n) => { for (let i = zahl(n); i > 0; i--) teil(SCHNIPSEL, x, y, 0.8, z(0, TAU), z(0.6, 2.8), z(3, 6.5), z(0.07, 0.13), z(0.7, 1.3), BUNT[i % BUNT.length]); };
  function bewege(dt) {
    if (lebend <= 0) return;
    lebend -= dt;
    const bremse = Math.exp(-2.4 * dt);
    for (let i = 0; i < MAX; i++) {
      if (rest[i] <= 0) continue;
      rest[i] -= dt;
      vx[i] *= bremse; vy[i] *= bremse;
      if (art[i] >= FUNKE) vz[i] -= 11 * dt;
      px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt; dr[i] += dv[i] * dt;
      if (pz[i] < 0) { pz[i] = 0; vz[i] *= -0.35; dv[i] *= 0.4; }
    }
  }
  function teile(c) {
    if (lebend <= 0) return;
    for (let i = 0; i < MAX; i++) {
      if (rest[i] <= 0 || !imBild(px[i], py[i])) continue;
      const k = rest[i] / dauer[i], x = px[i], y = py[i] - pz[i], g = gr[i];
      if (art[i] <= DAMPF) {
        const r = g * (1.9 - k * 0.9);
        c.globalAlpha = Math.min(k * 1.5, (1 - k) * 8, 1) * (art[i] === DAMPF ? 0.5 : 0.62);
        c.drawImage(wolken[art[i]], x - r, y - r, r * 2, r * 2);
      } else if (art[i] === FUNKE) {
        c.globalAlpha = Math.min(1, k * 3); c.strokeStyle = farben[i]; c.lineWidth = g;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x - vx[i] * 0.05, y - (vy[i] - vz[i]) * 0.05); c.stroke();
      } else {
        const a = Math.cos(dr[i]) * g, b = Math.sin(dr[i]) * g;
        c.globalAlpha = Math.min(1, k * 4); c.fillStyle = farben[i];
        c.beginPath(); c.moveTo(x + a, y + b); c.lineTo(x - b * 0.6, y + a * 0.6); c.lineTo(x - a, y - b); c.lineTo(x + b * 0.6, y - a * 0.6); c.closePath(); c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  // ---- Säcke ----
  const wuerfe = Array.from({ length: 4 }, () => ({ t: 9, nr: 0, farbe: 0, skin: 0, x: 0, y: 0, phase: 0 })), figur = { r: 0.4, farbe: 0, skin: 0, x: 0, y: 0, links: false, laeuft: false, zeit: 0 };
  let nurOben = false;                     // boden() hat die liegenden Säcke in diesem Bild schon gezeichnet
  const wurfVon = s => { for (const w of wuerfe) if (w.t < WURF && w.nr === s.nr && Math.abs(w.x - s.x) + Math.abs(w.y - s.y) < 1) return w; return null; };
  const farbeVon = nr => game.leute.get(nr)?.farbe ?? 0;
  // Sack mit dem Fuß bei x, y. kipp 0 steht, 1 liegt. breit und hoch fürs Stauchen.
  function malSack(c, farbe, x, y, kipp, dreh, breit = 1, hoch = 1) {
    const b = SACKHOCH * KASTEN[2] / KASTEN[3] * breit, h = SACKHOCH * hoch;
    c.globalAlpha = 0.32; c.fillStyle = '#000';
    c.beginPath(); c.ellipse(x + kipp * 0.12, y + 0.03, 0.46 * breit + kipp * 0.16, 0.19, 0, 0, TAU); c.fill();
    c.globalAlpha = 1;
    c.save(); c.translate(x - kipp * 0.42, y - kipp * 0.28); c.rotate(kipp * 1.32 + dreh);
    c.drawImage(sackBild(farbe, 224), -b / 2, -h, b, h);
    c.restore();
  }
  const zappeln = (nr, t) => { if (ruhig) return 0; const p = (t * 0.55 + nr * 0.37) % 1; return p < 0.32 ? Math.sin(p * 88) * 0.11 * Math.sin(p / 0.32 * Math.PI) : 0; };
  function liegende(c) {
    for (const s of game.saecke) {
      if (!imBild(s.x, s.y) || wurfVon(s)) continue;
      const d = zappeln(s.nr, game.zeit);
      if (s.id === game.nah.melden) { // in Reichweite: Ring zeigt, dass man ihn anklicken kann
        const p = ruhig ? 0 : Math.sin(game.zeit * 5) * 0.05;
        c.globalAlpha = 0.9; c.lineWidth = 0.07; c.strokeStyle = '#ffd35a';
        c.beginPath(); c.ellipse(s.x + 0.18, s.y - 0.3, 0.98 + p, 0.62 + p, 0, 0, TAU); c.stroke();
        c.globalAlpha = 1;
      }
      malSack(c, farbeVon(s.nr), s.x, s.y, 1, d, 1 + Math.abs(d) * 0.4, 1 - Math.abs(d) * 0.3);
    }
  }
  function wurf(c, w) {
    const t = w.t, fall = klemm(t / 0.17, 0, 1), um = klemm((t - 0.82) / 0.3, 0, 1);
    if (fall < 1) { Object.assign(figur, { farbe: w.farbe, skin: w.skin, x: w.x, y: w.y, zeit: game.zeit }); malFigur(c, figur); }
    const druck = t > 0.17 && t < 0.42 ? Math.sin((t - 0.17) / 0.25 * Math.PI) * 0.24 : 0;                    // landet und staucht sich
    const ringt = !ruhig && t > 0.4 && t < 0.82 ? Math.sin(t * 46) * 0.13 : 0;                              // drinnen wird gezappelt
    const oben = (1 - fall * fall) * 1.5;
    malSack(c, w.farbe, w.x + ringt * 0.4, w.y - oben, um * um, ringt, 1 + druck, 1 - druck);
  }

  // ---- Großes Bild, wenn es einen selbst trifft ----
  const selbst = { t: 9, farbe: 0, wer: '' };
  let muster = null, flacker = 9, dampfIn = 0, funkeIn = 0, rand = null, warm = 0;
  const schrift = (c, t, x, y, px_, farbe, w) => { c.font = `900 ${px_}px "Segoe UI Variable Display","Segoe UI",ui-rounded,system-ui,sans-serif`; c.lineWidth = px_ * 0.2; c.strokeStyle = TINTE; c.strokeText(t, x, y, w); c.fillStyle = farbe; c.fillText(t, x, y, w); };
  function eingesackt(c, w, h) {
    const t = selbst.t, auf = klemm((t - (SELBST - 0.45)) / 0.45, 0, 1), zu = ruhig ? 1 : 1 - (1 - klemm(t / 0.26, 0, 1)) ** 3;
    const unten = h * zu - h * 1.06 * (ruhig ? 0 : auf * auf), alpha = ruhig ? Math.min(1, t * 5) * (1 - auf) : 1;
    muster ??= c.createPattern(stoff(), 'repeat');
    c.save();
    c.globalAlpha = alpha; c.translate(0, unten - h);
    c.fillStyle = muster; c.fillRect(0, -40, w, h + 40);
    c.fillStyle = 'rgba(20,9,2,.66)'; c.fillRect(0, -40, w, h + 40);
    c.fillStyle = '#5b3d1c'; c.fillRect(0, h, w, 12); c.fillStyle = TINTE; c.fillRect(0, h + 12, w, 3);       // Saum
    const quer = w > h * 1.5, eng = quer && w < 900, p = Math.min(quer ? h * (eng ? 0.62 : 0.74) : h * 0.44, w * 0.62, 400), sx = quer ? w * 0.27 : w / 2, sy = quer ? h * (eng ? 0.77 : 0.9) : h * 0.57;
    const wackel = ruhig ? 0 : Math.sin(t * 21) * 0.07 * Math.max(0, Math.sin(t * 3.1)), hops = ruhig ? 0 : Math.abs(Math.sin(t * 6.2)) * p * 0.035;
    c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(sx, sy, p * 0.42, p * 0.07, 0, 0, TAU); c.fill();
    c.save(); c.translate(sx, sy - hops); c.rotate(wackel); c.scale(p / KASTEN[3], p / KASTEN[3]);
    c.drawImage(sackBild(selbst.farbe, 640), -KASTEN[2] / 2, -KASTEN[3] + 4, KASTEN[2], KASTEN[3]);
    // Zwei Gucklöcher: verdutzte Augen schauen hin und her
    const blick = ruhig ? 2 : Math.sin(t * 4.2) * 4, blinzelt = !ruhig && t % 1.1 < 0.1;
    c.strokeStyle = TINTE; c.lineWidth = 3;
    for (let i = -1; i <= 1; i += 2) {
      c.fillStyle = '#2b190b'; c.beginPath(); c.ellipse(i * 14 - 2, -62, 12, 13, i * 0.2, 0, TAU); c.fill(); c.stroke();
      if (blinzelt) { c.beginPath(); c.moveTo(i * 14 - 10, -61); c.lineTo(i * 14 + 6, -61); c.strokeStyle = '#f2f8f7'; c.stroke(); c.strokeStyle = TINTE; continue; }
      c.fillStyle = '#fff'; c.beginPath(); c.arc(i * 14 - 2, -62, 8.5, 0, TAU); c.fill();
      c.fillStyle = TINTE; c.beginPath(); c.arc(i * 14 - 2 + blick, -61, 3.8, 0, TAU); c.fill();
    }
    c.restore();
    const gross = klemm(quer ? w * 0.065 : w * 0.125, 30, 76), tx = quer ? w * (eng ? 0.62 : 0.7) : w / 2, ty = quer ? h * 0.38 : h * 0.68, breit = quer ? w * (eng ? 0.42 : 0.5) : w - 32;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    schrift(c, 'Eingesackt!', tx, ty, gross, '#ffcf5a', breit);
    if (selbst.wer) schrift(c, `${selbst.wer} hatte den Sack dabei`, tx, ty + gross * 0.95, klemm(gross * 0.42, 16, 28), '#f2f8f7', breit);
    schrift(c, 'Du spukst jetzt als Kellergeist weiter', tx, ty + gross * 0.95 + klemm(gross * 0.6, 24, 42), klemm(gross * 0.36, 15, 24), '#adc9ca', breit);
    c.restore();
  }
  function glut() {                        // roter Rand beim Heizungsalarm
    const e = leinwand(160, 100), g = e.getContext('2d'), v = g.createRadialGradient(80, 50, 36, 80, 50, 96);
    v.addColorStop(0, 'rgba(255,92,30,0)'); v.addColorStop(0.5, 'rgba(255,92,30,.14)'); v.addColorStop(1, 'rgba(214,48,16,.72)');
    g.fillStyle = v; g.fillRect(0, 0, 160, 100);
    return e;
  }

  // ---- Spuk: das Licht im Raum flackert, höchstens drei Mal hell und dunkel ----
  const spuk = [], FLACKERN = [[0, 0.72], [0.2, 0.15], [0.6, 0.78], [0.85, 0.2], [1.35, 0.82], [2.1, 0.2], [2.3, 0]];
  function malSpuk(c) {
    for (const s of spuk) {
      const k = ruhig ? Math.sin(s.t / (R.spukLicht / 1000) * Math.PI) * 0.5 : FLACKERN.findLast(f => s.t >= f[0])[1];
      if (k <= 0.01) continue;
      c.globalAlpha = k;
      if (s.raum) { c.fillStyle = '#040b12'; c.fillRect(s.raum.x - 1, s.raum.y - 1, s.raum.w + 2, s.raum.h + 2); } else c.drawImage(nachtKreis, s.x - 5, s.y - 5, 10, 10);
    }
    c.globalAlpha = 1;
  }
  const nachtKreis = weich('4,11,18');

  // ---- Ereignisse ----
  function sack(e) {
    const o = game.leute.get(e.nr);
    let w = wuerfe[0];
    for (const k of wuerfe) if (k.t > w.t) w = k;
    Object.assign(w, { t: 0, nr: e.nr, farbe: o?.farbe ?? 0, skin: o?.skin ?? 0, x: e.x, y: e.y, phase: 0 });
    if (e.ich) { Object.assign(selbst, { t: 0, farbe: o?.farbe ?? 0, wer: game.leute.get(e.von)?.name ?? '' }); sackBild(selbst.farbe, 640); }
    else if (e.vonMir) app.buehne?.shake?.(0.25);
  }
  function leer() {
    rest.fill(0); lebend = 0; flacker = 9; spuk.length = 0;
    for (const w of wuerfe) w.t = 9;
    if (game.phase !== 'spiel' && game.phase !== 'ende') selbst.t = 9; // beim letzten Sack läuft das Bild über die Auflösung aus
  }
  const ab = [
    bus.on('spuk', e => {
      if (e.art === 'licht') { if (spuk.length < 6) spuk.push({ t: 0, x: e.x, y: e.y, raum: RAEUME.find(r => r.id === e.raum) ?? null }); if (imBild(e.x, e.y)) funken(e.x, e.y - 1, 8, 1); }
      else if (TUEREN[e.tuer]) staub(e.x, e.y, 10, 0.6);
    }),
    bus.on('sack', sack), bus.on('phase', leer), bus.on('stand', leer),
    bus.on('luke', e => { const l = LUKEN[e.id]; if (l) staub(l.x, l.y + 0.1, 14, e.rein ? 0.8 : 1.15); }),
    bus.on('aufgabe', () => { const m = game.leute.get(game.nr); if (m) jubel(m.x, m.y, 34); }),
    bus.on('sabotage', e => {
      if (game.phase !== 'spiel') return;
      if (e.art === 'strom' && e.an) { flacker = 0; for (const o of REPARATUR.strom) if (imBild(o.x, o.y)) funken(o.x, o.y, 26); }
      if (!e.an) { const m = game.leute.get(game.nr); for (const o of REPARATUR[e.art] ?? []) if (m && imBild(o.x, o.y) && Math.hypot(o.x - m.x, o.y - m.y) < 3) jubel(o.x, o.y, 20); }
    }),
  ];

  return {
    update(dt) {
      bewege(dt);
      for (const w of wuerfe) {
        if (w.t >= WURF) continue;
        w.t += dt;
        if (w.phase === 0 && w.t > 0.17) { w.phase = 1; staub(w.x, w.y, 18, 1.3); }      // Plumps
        if (w.phase === 1 && w.t > 1.08) { w.phase = 2; staub(w.x + 0.4, w.y, 9); }       // umgefallen
      }
      if (selbst.t < SELBST) selbst.t += dt;
      if (flacker < 1) flacker += dt;
      for (let i = spuk.length - 1; i >= 0; i--) if ((spuk[i].t += dt) * 1000 >= R.spukLicht) spuk.splice(i, 1);
      const s = game.phase === 'spiel' ? game.sab : null;
      if (s?.art === 'heizung' && (dampfIn -= dt) <= 0) {
        dampfIn = ruhig ? 0.3 : 0.07;
        const l = REPARATUR.heizung;
        for (let i = 0; i < l.length; i++) if (!s.ok[i] && imBild(l[i].x, l[i].y, 3)) teil(DAMPF, l[i].x + z(-0.25, 0.25), l[i].y, 0.5, z(0, TAU), z(0.2, 0.9), z(0.9, 2.1), z(0.28, 0.55), z(0.8, 1.5));
      }
      if (s?.art === 'strom' && (funkeIn -= dt) <= 0) {
        funkeIn = z(0.5, 1.7);
        for (const o of REPARATUR.strom) if (imBild(o.x, o.y)) funken(o.x + z(-0.3, 0.3), o.y, 8);
      }
    },
    // Darf vor den Figuren gerufen werden, dann stehen Leute richtig vor liegenden Säcken. Sonst macht draw es selbst.
    boden(c) { liegende(c); nurOben = true; },
    draw(c) {
      if (warm < 2) { warm++; c.globalAlpha = 0.004; const s = sicht(); for (const b of wolken) c.drawImage(b, s[0], s[1], 1, 1); c.drawImage(sackBild(0, 224), s[0], s[1], 1, 1); c.globalAlpha = 1; } // Bilder schon vor dem ersten Sack laden
      if (!nurOben) liegende(c);
      nurOben = false;
      for (const w of wuerfe) if (w.t < WURF && imBild(w.x, w.y)) wurf(c, w);
      if (spuk.length) malSpuk(c);
      c.lineCap = 'round';
      teile(c);
    },
    oben(c) {
      const w = app.canvas.clientWidth, h = app.canvas.clientHeight;
      if (flacker < 0.6 && !ruhig) { // die Birnen geben auf, höchstens zweimal kurz dunkel
        const k = flacker < 0.1 || (flacker > 0.26 && flacker < 0.4) ? 0.5 : 0.1;
        c.globalAlpha = k; c.fillStyle = '#04090a'; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
      }
      if (game.phase === 'spiel' && game.sab?.art === 'heizung') {
        rand ??= glut();
        const eng = 1 - klemm(game.sab.rest / 48000, 0, 1);
        c.globalAlpha = 0.3 + eng * 0.4 + (ruhig ? 0 : 0.12 * Math.sin(game.zeit * 3.2));
        c.drawImage(rand, 0, 0, w, h); c.globalAlpha = 1;
      }
      if (selbst.t < SELBST) eingesackt(c, w, h);
    },
    dispose() { ab.forEach(f => f()); rest.fill(0); JUTE.clear(); },
  };
}
