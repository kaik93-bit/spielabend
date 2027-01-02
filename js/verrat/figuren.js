// Keller-Verräter: Kellerkinder schräg von oben, aus gemerkten Vorabbildern. Vertrag: docs/verrat.md
// Figurmaße wie js/figur.js, nur gestaucht: Boden bei (50, 134), Kopf um AB tiefer. Eine Figur mit r = 0.4 ist ohne Hut etwa 1,3 Einheiten hoch.
import { FARBEN, klemm, naeher } from './basis.js';
import { SKINS, TINTE, malSkin, teil, dunkel, strich, glanz, kreis } from './skins.js';

const TAU = Math.PI * 2, AB = 11, BODEN = 134, STUFEN = [0.35, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 9];
const KOERPER = 'M50 80C67 90 70 110 83 126Q89 136 77 140Q50 148 23 140Q11 136 17 126C30 110 33 90 50 80Z';
const SAUM = 'rgba(255,236,200,.2)'; // heller Saum außen, damit auch dunkle Farben auf dunklem Boden stehen
const LAKEN = 6;                      // Bilder für den wehenden Lakensaum
// Kasten je Art: x, y, Breite, Höhe in Figurmaßen
const KOPF = [-6, -4, 112, 100], RUMPF = [6, 76, 88, 72], GEIST = [-6, -4, 112, 156];

const mische = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const gueltig = (i, n) => Number.isInteger(i) && i >= 0 && i < n;

// ---------- Aussehen merken ----------
const FACH = 'kellerkinder-verrat';
// Gemerktes Aussehen, null = noch nie gewählt
export function gemerkt() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(FACH)); } catch { /* gesperrt oder kaputt */ }
  return { farbe: gueltig(v?.farbe, FARBEN.length) ? v.farbe : null, skin: gueltig(v?.skin, SKINS.length) ? v.skin : null };
}
export function merke(was, i) {
  if (!gueltig(i, { farbe: FARBEN.length, skin: SKINS.length }[was] ?? 0)) return;
  try { localStorage.setItem(FACH, JSON.stringify({ ...gemerkt(), [was]: i })); } catch { /* gesperrt */ }
}

// ---------- Vorabbilder ----------
const bilder = new Map();
function neu(kasten, s, mal) {
  const e = document.createElement('canvas'), g = e.getContext('2d');
  e.width = Math.ceil(kasten[2] * s); e.height = Math.ceil(kasten[3] * s);
  g.setTransform(s, 0, 0, s, -kasten[0] * s, -kasten[1] * s);
  g.lineJoin = g.lineCap = 'round';
  mal(g);
  return e;
}
// art 0 Rumpf, 1 Kopf, 2 Geist. Zahl als Schlüssel, damit je Bild nichts Neues entsteht.
function bild(art, stufe, farbe, skin, links, n) {
  const k = ((((stufe * 3 + art) * 16 + farbe) * 32 + skin) * 2 + links) * 8 + n, da = bilder.get(k);
  if (da) return da;
  if (bilder.size > 420) for (const alt of bilder.keys()) { bilder.delete(alt); if (bilder.size < 300) break; }
  const f = FARBEN[farbe][1], s = STUFEN[stufe];
  const e = art === 0 ? neu(RUMPF, s, g => malRumpf(g, f, links)) : art === 1 ? neu(KOPF, s, g => malKopf(g, f, farbe, skin, links)) : neu(GEIST, s, g => malLaken(g, f, skin, links, n));
  bilder.set(k, e);
  return e;
}
function spiegel(g, links) { if (links) { g.translate(100, 0); g.scale(-1, 1); } }

function malRumpf(g, f, links) {
  strich(g, KOERPER, SAUM, 5);
  teil(g, KOERPER, f, 0);
  dunkel(g, 'M60 92C68 104 71 114 83 126Q89 136 77 140Q66 143 54 143.500C72 130 70 110 60 92Z', 0.2);
  dunkel(g, 'M17 126Q50 141 83 126Q89 136 77 140Q50 148 23 140Q11 136 17 126Z', 0.17); // Fuß des Spielkegels
  glanz(g, 'M34 106Q31 114 25 122', 3.6, 0.42); glanz(g, 'M24 134.500Q32 138 41 139.500', 2.4, 0.3);
  strich(g, KOERPER, TINTE, 3);
  // Strickschal: heller Ton der eigenen Farbe
  const hell = mische(f, '#fff6e2', 0.62), tief = mische(f, '#1b1a24', 0.42);
  g.save(); spiegel(g, links);
  teil(g, 'M37 98L29 117Q35 122 42 119.500L46 102Z', hell); strich(g, 'M32.500 112L43 115', tief, 2); strich(g, 'M31 118.500V122M36 120V123.500M41 119.500V123', hell, 2);
  teil(g, 'M29 90Q50 104 71 90Q75 98 68 102Q50 111 32 102Q25 98 29 90Z', hell); strich(g, 'M39 99L37 104M47 101.500L46 106.500M56 101.500L57 106.500M64 98L66.500 102.500', tief, 2);
  g.restore();
}
function malKopf(g, f, farbe, skin, links) {
  g.translate(0, AB);
  g.save(); spiegel(g, links); malSkin(g, skin, true); g.restore();
  g.lineWidth = 1.6; g.strokeStyle = SAUM; g.beginPath(); g.arc(50, 54, 28.900, 0, TAU); g.stroke();
  kreis(g, 50, 54, 27, f);
  dunkel(g, 'M60 29C73 34 78 45 76.500 57C75 71 63 80.500 50 80C66 73 72 60 70 48C68.500 39 65 33 60 29Z', 0.18);
  glanz(g, 'M29 47Q32 35 43 31', 3.6, 0.5);
  kreis(g, 50, 54, 27, 'transparent', 3);
  spiegel(g, links);
  g.fillStyle = farbe === 0 || farbe === 5 ? 'rgba(150,10,50,.3)' : 'rgba(255,90,125,.42)';
  for (const x of [34, 70]) { g.beginPath(); g.ellipse(x, 64, 4, 2.8, 0, 0, TAU); g.fill(); }
  for (const x of AUGEN) kreis(g, x, 52, 8, '#fff', 2);
  // Vier Münder, damit nicht alle gleich gucken
  if (farbe % 4 === 0) { teil(g, 'M43 66Q54 69 65 66Q63 77 54 77Q45 77 43 66Z', '#fff', 2.2); teil(g, 'M47.500 73.500Q54 70 60.500 73.500Q58 76 54 76Q50 76 47.500 73.500Z', '#e8566c', 0); }
  else if (farbe % 4 === 1) { strich(g, 'M44 68Q55 75 65 65.500', TINTE, 3.2); strich(g, 'M63 63.500L67 67', TINTE, 2.4); }
  else if (farbe % 4 === 2) { strich(g, 'M44 67Q54 74 64 67', TINTE, 3); teil(g, 'M50.500 70.500H57.500V76H50.500Z', '#fff', 1.800); }
  else { teil(g, 'M49 66.500Q55 64.500 60 67Q61 75.500 54.500 75.500Q48.500 75.500 49 66.500Z', TINTE, 1.2); teil(g, 'M51 73.500Q54.500 70.500 58 73Q57 75 54.500 75T51 73.500Z', '#e8566c', 0); }
  malSkin(g, skin);
}
const AUGEN = [43, 64];
// Bettlaken in blasser Farbe mit Flicken, Hut bleibt auf
function malLaken(g, f, skin, links, n) {
  const w = n / LAKEN * TAU, hell = mische(f, '#ffffff', 0.58), b = i => 131 + 5 * Math.sin(w + i * 1.9), z = v => v.toFixed(1);
  let d = `M50 38C77 38 80 60 79 78Q81 104 90 ${z(b(0))}`;
  const xs = [90, 74, 58, 42, 26, 10];
  for (let i = 1; i < xs.length; i++) d += `Q${xs[i] + 8} ${z(b(i) + (i % 2 ? 13 : -9))} ${xs[i]} ${z(b(i))}`;
  d += 'Q19 104 21 78C20 60 23 38 50 38Z';
  g.save(); g.translate(0, AB); spiegel(g, links); malSkin(g, skin, true); g.restore();
  const p = new Path2D(d);
  g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 6; g.stroke(p); g.fillStyle = hell; g.fill(p);
  g.save(); g.clip(p);
  dunkel(g, 'M62 36C84 44 78 70 79 80Q82 110 96 140L70 146Q74 100 69 76Q68 50 62 36Z', 0.13);
  strich(g, 'M37 96Q33 114 30 134M52 100Q53 116 50 134M66 96Q69 112 70 130', 'rgba(20,20,40,.2)', 2.6); glanz(g, 'M30 66Q32 52 42 47', 4, 0.75);
  g.save(); spiegel(g, links); teil(g, 'M55 99L69 97L71 110L57 112Z', f, 1.600); strich(g, 'M59 96.500V101M65 95.500V100M58 109.500V114M67 108V113M53 104H58M68 103H73', TINTE, 1.400); g.restore();
  g.restore();
  g.strokeStyle = TINTE; g.lineWidth = 3; g.stroke(p);
  g.translate(0, AB); spiegel(g, links);
  for (const x of AUGEN) { g.beginPath(); g.ellipse(x, 52, 7, 9, 0, 0, TAU); g.fillStyle = TINTE; g.fill(); }
  g.beginPath(); g.ellipse(54, 69, 4, 5, 0, 0, TAU); g.fill();
  malSkin(g, skin);
}

// ---------- Namensschild ----------
const schilder = new Map();
const schrift = n => `700 ${n}px "Segoe UI",system-ui,sans-serif`;
// y = Unterkante, hoehe in den Maßen von c
function malSchild(c, name, x, y, hoehe, fein, rot) {
  const px = klemm(Math.round(hoehe * fein / 4) * 4, 12, 96), k = `${name}|${px}|${rot ? 1 : 0}`;
  let e = schilder.get(k);
  if (!e) {
    if (schilder.size > 60) schilder.clear();
    e = document.createElement('canvas');
    const g = e.getContext('2d'), f = Math.round(px * 0.68), l = [...String(name)], t = l.length > 16 ? l.slice(0, 15).join('') + '…' : l.join('');
    g.font = schrift(f);
    const b = Math.ceil(g.measureText(t).width + px * 0.7);
    e.width = b; e.height = px;
    g.beginPath(); g.roundRect(0.5, 0.5, b - 1, px - 1, px * 0.36); g.fillStyle = rot ? 'rgba(62,10,12,.86)' : 'rgba(7,20,23,.72)'; g.fill();
    if (rot) { g.strokeStyle = '#ff6b5c'; g.lineWidth = Math.max(1, px * 0.07); g.stroke(); }
    g.font = schrift(f); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = rot ? '#ff9c90' : '#f2f8f7'; g.fillText(t, b / 2, px * 0.54);
    schilder.set(k, e);
  }
  const b = e.width / e.height * hoehe;
  c.drawImage(e, x - b / 2, y - hoehe, b, hoehe);
}

// ---------- Figur ----------
const maszU = r => r / 34;
function stufeFuer(px) { let i = 0; while (i < STUFEN.length - 1 && STUFEN[i] < px * 0.95) i++; return i; }
const feinheit = c => { const m = c.getTransform(); return Math.hypot(m.a, m.b); };
const lege = (c, e, k) => c.drawImage(e, k[0], k[1], k[2], k[3]);

/* Zeichnet eine Figur, Füße bei (x, y), in den Maßen von c. Pflicht: farbe, skin, x, y.
   Dazu r (0.4), links, laeuft, zeit (s), geist, name, blick { x, y } je -1 bis 1, ruhig (keine Bewegung), alpha.
   Für glatte Übergänge: gang (Schrittphase), lauf (0 bis 1), dreh (-1 links bis 1 rechts), fein (Bildpunkte je Maß, spart die Abfrage), rot (Namensschild). */
export function malFigur(c, o) {
  const farbe = FARBEN[o.farbe] ? o.farbe : 0, skin = SKINS[o.skin] ? o.skin : 0, r = o.r ?? 0.4, u = maszU(r), zeit = o.zeit ?? 0, ruhig = !!o.ruhig, geist = !!o.geist;
  const fein = o.fein ?? feinheit(c), stufe = stufeFuer(fein * u), dreh = o.dreh ?? (o.links ? -1 : 1), links = dreh < 0 ? 1 : 0, breit = Math.max(0.3, Math.abs(dreh));
  const lauf = ruhig ? 0 : o.lauf ?? (o.laeuft ? 1 : 0), gang = o.gang ?? zeit * 16, alt = c.globalAlpha, alpha = alt * (o.alpha ?? 1), eigen = zeit + farbe * 1.7;
  c.save();
  c.translate(o.x, o.y); c.scale(u, u);
  // Blick: vorgegeben, sonst schaut sich die Figur im Stehen ab und zu um
  let bx = o.blick ? klemm(o.blick.x, -1, 1) : links ? -0.6 : 0.6, by = o.blick ? klemm(o.blick.y, -1, 1) : 0.1;
  if (!o.blick && !ruhig && lauf < 0.5 && eigen % 5.3 < 1.1) { bx = -bx; by = -0.25; }
  const zu = !ruhig && eigen % (3.1 + farbe * 0.23) < 0.13;

  if (geist) {
    const schweb = ruhig ? -8 : -8 + 4 * Math.sin(eigen * 2.2);
    c.globalAlpha = alpha * 0.16; c.fillStyle = '#000'; c.beginPath(); c.ellipse(0, 3, 26 + schweb * 0.4, 7, 0, 0, TAU); c.fill();
    c.globalAlpha = alpha * 0.62;
    c.translate(0, schweb); c.rotate((links ? -1 : 1) * 0.1 * lauf + (ruhig ? 0 : 0.03 * Math.sin(eigen * 1.6))); c.scale(breit, 1); c.translate(-50, -BODEN);
    lege(c, bild(2, stufe, farbe, skin, links, ruhig ? 0 : Math.floor(eigen * 8) % LAKEN), GEIST);
    if (!zu) augen(c, links, bx * 2.6, by * 3.4 + AB, '#fff', 2.6, 0, '');
  } else {
    const s = Math.sin(gang), h = Math.abs(Math.cos(gang)), atem = ruhig ? 0 : Math.sin(eigen * 2.3) * (1 - lauf), huepf = 6.5 * h * lauf, stauch = 1 + (h - 0.55) * 0.085 * lauf + atem * 0.014;
    c.globalAlpha = alpha * 0.34; c.fillStyle = '#000'; c.beginPath(); c.ellipse(3, 3, 38 - huepf, 11 - huepf * 0.3, 0, 0, TAU); c.fill();
    c.globalAlpha = alpha;
    c.translate(0, -huepf); c.rotate(s * 0.105 * lauf + (links ? -1 : 1) * 0.045 * lauf); c.scale(breit * (2 - stauch), stauch); c.translate(-50, -BODEN);
    lege(c, bild(0, stufe, farbe, 0, links, 0), RUMPF);
    // Der Kopf hinkt etwas nach und nickt gegen den Körper
    c.translate(50, 90 - atem * 0.9 + (h - 0.5) * 2.4 * lauf); c.rotate(-s * 0.075 * lauf + (ruhig ? 0 : Math.sin(eigen * 1.1) * 0.018)); c.translate(-50, -90);
    lege(c, bild(1, stufe, farbe, skin, links, 0), KOPF);
    if (zu) lider(c, links, FARBEN[farbe][1]); else augen(c, links, bx * 3, by * 3 + AB, TINTE, 4.5, 1.5, '#fff');
  }
  c.restore();
  if (o.name) { c.globalAlpha = alpha * (geist ? 0.7 : 1); malSchild(c, o.name, o.x, o.y - schildHoch(skin) * u, r * 0.72, fein, o.rot); }
  c.globalAlpha = alt;
}
const schildHoch = skin => BODEN - AB - SKINS[skin].hoch + 11;
function augen(c, links, dx, dy, farbe, r, glitzer, hell) {
  c.fillStyle = farbe; c.beginPath();
  for (let i = 0; i < 2; i++) { const x = (links ? 100 - AUGEN[i] : AUGEN[i]) + dx; c.moveTo(x + r, 52 + dy); c.arc(x, 52 + dy, r, 0, TAU); }
  c.fill();
  if (!glitzer) return;
  c.fillStyle = hell; c.beginPath();
  for (let i = 0; i < 2; i++) { const x = (links ? 100 - AUGEN[i] : AUGEN[i]) + dx - 1.5, y = 50.2 + dy; c.moveTo(x + glitzer, y); c.arc(x, y, glitzer, 0, TAU); c.moveTo(x + 3.7, y + 3.4); c.arc(x + 3, y + 3.4, 0.7, 0, TAU); }
  c.fill();
}
function lider(c, links, farbe) {
  c.fillStyle = farbe; c.beginPath();
  for (let i = 0; i < 2; i++) { const x = links ? 100 - AUGEN[i] : AUGEN[i]; c.moveTo(x + 9.2, 52 + AB); c.arc(x, 52 + AB, 9.2, 0, TAU); }
  c.fill(); c.strokeStyle = TINTE; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath();
  for (let i = 0; i < 2; i++) { const x = links ? 100 - AUGEN[i] : AUGEN[i]; c.moveTo(x - 7.5, 52 + AB); c.quadraticCurveTo(x, 57.500 + AB, x + 7.5, 52 + AB); }
  c.stroke();
}

// Ganze Figur auf einem eigenen Quadrat mit px CSS-Pixeln Kante, scharf nach devicePixelRatio. Jeder Aufruf liefert ein neues Element.
export function portrait(farbe, skin, px, { geist = false, links = false } = {}) {
  const e = document.createElement('canvas'), n = Math.max(1, Math.round(px * Math.min(3, globalThis.devicePixelRatio || 1))), c = e.getContext('2d');
  e.width = e.height = n; e.style.width = e.style.height = `${px}px`; e.setAttribute('aria-hidden', 'true');
  const u = n / 160;
  malFigur(c, { farbe, skin, geist, links, x: n / 2, y: n - 15 * u, r: u * 34, fein: 1, ruhig: true });
  return e;
}

// ---------- Alle Leute im Keller ----------
export function createFiguren(app) {
  const { bus, game } = app, lage = new Map(), reihe = [], o = {}, blick = { x: 0, y: 0 };
  let gewuenscht = false;
  // Stapfstaub: fester Vorrat, ein gemeinsames Bild
  const staub = Array.from({ length: 48 }, () => ({ x: 0, y: 0, vx: 0, alter: 1, r: 0 })), wolke = document.createElement('canvas');
  let naechster = 0;
  wolke.width = wolke.height = 32;
  { const g = wolke.getContext('2d'), v = g.createRadialGradient(16, 16, 2, 16, 16, 16); v.addColorStop(0, 'rgba(226,208,176,.9)'); v.addColorStop(1, 'rgba(226,208,176,0)'); g.fillStyle = v; g.fillRect(0, 0, 32, 32); }

  function wunsch() {
    const m = game.leute.get(game.nr);
    if (gewuenscht || !m || game.phase !== 'lobby') return;
    gewuenscht = true;
    const g = gemerkt();
    if (g.farbe !== null && g.farbe !== m.farbe) bus.emit('ui:sende', { a: 'farbe', i: g.farbe });
    if (g.skin !== null && g.skin !== m.skin) bus.emit('ui:sende', { a: 'skin', i: g.skin });
  }
  const stopps = [
    bus.on('stand', wunsch), bus.on('phase', wunsch),
    bus.on('schritt', e => {
      if (app.calm) return;
      for (let i = 0; i < 2; i++) { const s = staub[naechster = (naechster + 1) % staub.length]; s.x = e.x + (i - 0.5) * 0.3; s.y = e.y + 0.04; s.vx = (i - 0.5) * 0.7; s.alter = 0; s.r = 0.12 + Math.random() * 0.07; }
    }),
  ];
  const nachY = (a, b) => a.y - b.y || a.nr - b.nr;

  return {
    update(dt) {
      for (const p of game.leute.values()) {
        let l = lage.get(p.nr);
        if (!l) lage.set(p.nr, l = { x: p.x, y: p.y, gang: 0, lauf: 0, dreh: p.links ? -1 : 1, da: 0, tief: 0, bx: 0.6, by: 0.1 });
        const dx = p.x - l.x, dy = p.y - l.y, d = Math.hypot(dx, dy), echt = d < 1;
        l.x = p.x; l.y = p.y;
        if (echt) l.gang = (l.gang + d * Math.PI / 0.9) % TAU;
        const geht = p.laeuft && !p.inLuke;
        l.lauf = naeher(l.lauf, geht ? 1 : 0, 14, dt); l.dreh = app.calm ? (p.links ? -1 : 1) : naeher(l.dreh, p.links ? -1 : 1, 20, dt);
        l.da = klemm(l.da + (p.sichtbar ? dt : -dt) * 8, 0, 1); l.tief = klemm(l.tief + (p.inLuke ? dt : -dt) * 4.5, 0, 1);
        if (geht && echt && d > 0.001) { l.bx = naeher(l.bx, dx / d, 10, dt); l.by = naeher(l.by, dy / d, 10, dt); }
      }
      if (lage.size > game.leute.size) for (const nr of lage.keys()) if (!game.leute.has(nr)) lage.delete(nr);
      for (const s of staub) if (s.alter < 1) { s.alter += dt * 2.4; s.x += s.vx * dt; s.y -= 0.25 * dt; }
    },
    draw(c) {
      const [x0, y0, x1, y1] = app.buehne.sicht, fein = feinheit(c);
      reihe.length = 0;
      for (const p of game.leute.values()) if ((p.sichtbar || lage.get(p.nr)?.da > 0) && p.x > x0 - 1 && p.x < x1 + 1 && p.y > y0 - 1 && p.y < y1 + 2) reihe.push(p);
      reihe.sort(nachY);
      app.effekte?.boden?.(c); // liegende Säcke unter die Leute
      for (const s of staub) if (s.alter < 1) { const r = s.r * (1 + s.alter * 1.4); c.globalAlpha = 0.34 * (1 - s.alter); c.drawImage(wolke, s.x - r, s.y - r, r * 2, r * 2); }
      c.globalAlpha = 1;
      for (const p of reihe) {
        const l = lage.get(p.nr);
        if (!l) continue;
        if (p.ich && !p.inLuke && !p.geist) { c.strokeStyle = 'rgba(255,207,90,.55)'; c.lineWidth = 0.05; c.beginPath(); c.ellipse(p.x, p.y + 0.02, 0.56, 0.25, 0, 0, TAU); c.stroke(); }
        if (l.tief >= 1) { if (p.ich) lugt(c, p); continue; } // in der Luke: nur ich sehe meine Augen im Dunkeln
        o.farbe = p.farbe; o.skin = p.skin; o.x = p.x; o.y = p.y + l.tief * 0.2; o.r = 0.4 * (1 - l.tief * 0.85); o.zeit = game.zeit; o.geist = p.geist; o.gang = l.gang; o.lauf = l.lauf; o.dreh = l.dreh;
        o.fein = fein; o.ruhig = app.calm; o.alpha = l.da * (p.da === false ? 0.55 : 1); o.blick = l.lauf > 0.2 ? blick : null; blick.x = l.bx; blick.y = l.by;
        malFigur(c, o);
      }
      // Namen zuletzt, damit kein Kopf sie verdeckt. Lesbar auch bei kleinem Bild.
      const hoehe = Math.max(0.3, 15 / (app.buehne.kamera?.zoom || fein));
      for (const p of reihe) {
        const l = lage.get(p.nr);
        if (!l || !p.name || l.tief > 0.3) continue;
        c.globalAlpha = l.da * (p.geist ? 0.7 : 1);
        malSchild(c, p.name, p.x, p.y - schildHoch(SKINS[p.skin] ? p.skin : 0) * maszU(0.4) - (p.geist ? 0.1 : 0), hoehe, fein, p.rolle === 'verraeter' && !p.ich);
      }
      c.globalAlpha = 1;
    },
    dispose() { stopps.forEach(f => f()); lage.clear(); bilder.clear(); schilder.clear(); },
  };
  function lugt(c, p) {
    if (!app.calm && game.zeit % 3.4 < 0.14) return;
    c.fillStyle = '#fff'; c.beginPath(); c.arc(p.x - 0.12, p.y, 0.09, 0, TAU); c.arc(p.x + 0.12, p.y, 0.09, 0, TAU); c.fill();
    c.fillStyle = TINTE; c.beginPath(); c.arc(p.x - 0.1, p.y, 0.05, 0, TAU); c.arc(p.x + 0.14, p.y, 0.05, 0, TAU); c.fill();
  }
}
