// Keller-Verräter: Böden, Wände, Möbel, Türen, Stationen und Luken. Festes liegt einmal vorgezeichnet in Platten. Vertrag: docs/verrat.md
import { klemm, naeher } from './basis.js';
import { W, H, KACHEL, RAEUME, GAENGE, MOEBEL, TUEREN, STATIONEN, AUFGABEN, LUKEN, KAMERAS, TISCH, REPARATUR, raumBei, sicht as freieSicht } from './karte.js';

const TAU = Math.PI * 2, RAND = '#0d1517';
const PLATTE = 6, VORRAT = 50, FEINST = 112; // Einheiten je Platte, so viele bleiben im Speicher, höchstens so viele Punkte je Einheit
const SCHRIFT = '"Segoe UI",system-ui,sans-serif';
const zufall = (a, b, s = 0) => { let n = Math.imul(a * 374761393 + b * 668265263 + s * 982451653 | 0, 1274126177); n ^= n >>> 13; n = Math.imul(n, 1103515245); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
const fels = (x, y) => x < 0 || y < 0 || x >= W || y >= H || !KACHEL[y * W + x];
const ecke = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const kreis = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };
const strich = (c, ...p) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };

// ---- Flächen ----
let BODEN = null, GESICHT = null, OFFEN = null, KANTE = null;
function pfade() {
  if (BODEN) return;
  BODEN = new Path2D(); GESICHT = new Path2D(); OFFEN = new Path2D();
  for (let y = 0; y < H; y++) for (let x = 0; x < W;) { // zusammenhängende Streifen, sonst blitzen Fugen
    let e = x;
    if (!fels(x, y)) { while (!fels(e, y)) e++; BODEN.rect(x, y, e - x, 1.01); OFFEN.rect(x, y, e - x, 1.01); } else if (!fels(x, y + 1)) { while (fels(e, y) && !fels(e, y + 1)) e++; GESICHT.rect(x, y, e - x, 1.01); OFFEN.rect(x, y, e - x, 1.01); } else e++;
    x = e;
  }
  // Weicher Schatten entlang der Wände: Abstand zum nächsten Fels, einmal klein ausgerechnet
  KANTE = document.createElement('canvas'); KANTE.width = W * 8; KANTE.height = H * 8;
  const c = KANTE.getContext('2d'), b = c.createImageData(KANTE.width, KANTE.height);
  for (let v = 0; v < H * 8; v++) for (let u = 0; u < W * 8; u++) {
    const x = (u + 0.5) / 8, y = (v + 0.5) / 8, kx = Math.floor(x), ky = Math.floor(y);
    let d = 1.3;
    for (let n = ky - 1; n <= ky + 1; n++) for (let m = kx - 1; m <= kx + 1; m++) if (fels(m, n)) d = Math.min(d, Math.hypot(x - klemm(x, m, m + 1), y - klemm(y, n, n + 1)));
    b.data[(v * W * 8 + u) * 4 + 3] = 150 * (1 - d / 1.3) ** 2.2;
  }
  c.putImageData(b, 0, 0);
}

// ---- Böden: je Raum ein eigenes Muster. Gezeichnet wird in den Ausschnitt a, b, e, f ----
function dielen(c, a, b, e, f, farben, breit, lang, fuge) {
  for (let j = Math.floor(b / breit); j * breit < f; j++) {
    const v = zufall(j, 3) * lang;
    for (let i = Math.floor((a - v) / lang); i * lang + v < e; i++) {
      const x = i * lang + v, y = j * breit;
      c.fillStyle = farben[zufall(i, j, 5) * farben.length | 0]; c.fillRect(x, y, lang, breit + 0.01);
      c.strokeStyle = fuge; c.lineWidth = 0.035; c.strokeRect(x, y, lang, breit);
      c.globalAlpha = 0.35; c.lineWidth = 0.018;
      const g = y + breit * (0.25 + zufall(i, j, 6) * 0.5);
      c.beginPath(); c.moveTo(x + 0.15, g); c.bezierCurveTo(x + lang * 0.3, g - 0.06, x + lang * 0.6, g + 0.07, x + lang - 0.15, g); c.stroke();
      c.globalAlpha = 1;
      c.fillStyle = fuge; c.fillRect(x + 0.07, y + breit / 2 - 0.02, 0.04, 0.04); c.fillRect(x + lang - 0.11, y + breit / 2 - 0.02, 0.04, 0.04);
    }
  }
}
function fliesen(c, a, b, e, f, m, farbe, fuge, dick = 0.04) {
  for (let y = Math.floor(b / m) * m; y < f; y += m) for (let x = Math.floor(a / m) * m; x < e; x += m) { c.fillStyle = farbe(Math.round(x / m), Math.round(y / m)); c.fillRect(x, y, m + 0.01, m + 0.01); }
  c.strokeStyle = fuge; c.lineWidth = dick; c.beginPath();
  for (let y = Math.floor(b / m) * m; y <= f; y += m) { c.moveTo(a, y); c.lineTo(e, y); }
  for (let x = Math.floor(a / m) * m; x <= e; x += m) { c.moveTo(x, b); c.lineTo(x, f); }
  c.stroke();
}
function flecken(c, a, b, e, f, farbe, dichte, gross, s = 9) {
  c.fillStyle = farbe;
  for (let y = Math.floor(b) - 1; y < f + 1; y++) for (let x = Math.floor(a) - 1; x < e + 1; x++) if (zufall(x, y, s) < dichte) {
    const r = gross * (0.4 + zufall(x, y, s + 1)), u = x + zufall(x, y, s + 2), v = y + zufall(x, y, s + 3);
    c.beginPath(); c.ellipse(u, v, r, r * 0.65, zufall(x, y, s + 4) * 3, 0, TAU); c.fill();
  }
}
function risse(c, a, b, e, f, farbe) {
  c.strokeStyle = farbe; c.lineWidth = 0.03;
  for (let y = Math.floor(b) - 1; y < f; y++) for (let x = Math.floor(a) - 1; x < e; x++) if (zufall(x, y, 21) < 0.07) {
    let u = x, v = y; c.beginPath(); c.moveTo(u, v);
    for (let i = 0; i < 4; i++) { u += zufall(x, y, 22 + i) * 0.4; v += (zufall(x, y, 30 + i) - 0.35) * 0.5; c.lineTo(u, v); }
    c.stroke();
  }
}
const aus = (...l) => (x, y) => l[zufall(x, y, 1) * l.length | 0];
const MUSTER = {
  gang(c, a, b, e, f) { fliesen(c, a, b, e, f, 1, aus('#6b6258', '#675e55', '#70675c', '#645c54'), '#4b443e', 0.05); flecken(c, a, b, e, f, '#3b352f22', 0.3, 0.4); risse(c, a, b, e, f, '#4b443e'); },
  strom(c, a, b, e, f) {
    fliesen(c, a, b, e, f, 2, aus('#4b6367', '#47605f', '#4f676a'), '#34484b', 0.06); flecken(c, a, b, e, f, '#22353a33', 0.25, 0.5); risse(c, a, b, e, f, '#34484b');
    // Warnstreifen um den Trafo
    c.save(); c.beginPath(); c.rect(5.3, 5.3, 4.4, 4.5); c.rect(5.65, 5.65, 3.7, 3.8); c.clip('evenodd');
    c.fillStyle = '#e0b23c'; c.fillRect(5, 5, 5, 5); c.strokeStyle = '#26292a'; c.lineWidth = 0.22;
    for (let i = -6; i < 12; i++) strich(c, 5 + i * 0.55, 10, 10 + i * 0.55, 5);
    c.restore();
    c.strokeStyle = '#1e2a2c'; c.lineWidth = 0.13; c.beginPath(); c.moveTo(9, 7.4); c.bezierCurveTo(11, 7.6, 11.4, 5, 13, 4.1); c.moveTo(14, 4.1); c.bezierCurveTo(14.4, 7, 12.6, 8.6, 13.8, 10.4); c.stroke();
    c.strokeStyle = '#c9542f'; c.lineWidth = 0.07; c.beginPath(); c.moveTo(9, 7.8); c.bezierCurveTo(11.6, 8, 11.8, 5.6, 13.5, 4.1); c.stroke();
  },
  server(c, a, b, e, f) {
    fliesen(c, a, b, e, f, 1, aus('#3e5a75', '#3a5570', '#425f7a'), '#26394d', 0.05);
    c.fillStyle = '#26394d88';
    for (let y = Math.floor(b); y < f; y++) for (let x = Math.floor(a); x < e; x++) { if (zufall(x, y, 4) < 0.16) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) c.fillRect(x + 0.2 + i * 0.18, y + 0.2 + j * 0.18, 0.08, 0.08); }
    c.lineWidth = 0.06;
    ['#e08a3c', '#5fe0ab', '#e0c04a'].forEach((v, i) => { c.strokeStyle = v; c.globalAlpha = 0.8; c.beginPath(); c.moveTo(27, 7.3 + i * 0.13); c.bezierCurveTo(29, 7.4 + i * 0.13, 29.5 + i * 0.1, 9, 30 + i * 0.13, 3); c.moveTo(31 + i * 0.12, 3); c.bezierCurveTo(31.4, 6, 32, 6 + i * 0.12, 34, 6 + i * 0.13); c.stroke(); });
    c.globalAlpha = 1;
  },
  gaming(c, a, b, e, f) {
    c.fillStyle = '#4a3358'; c.fillRect(a, b, e - a, f - b);
    for (let y = Math.floor(b); y < f; y++) for (let x = Math.floor(a); x < e; x++) {
      const z = zufall(x, y, 2), u = x + 0.2 + zufall(x, y, 3) * 0.6, v = y + 0.2 + zufall(x, y, 4) * 0.6;
      c.strokeStyle = c.fillStyle = z < 0.33 ? '#e07b4a66' : z < 0.66 ? '#4fc4b866' : '#e3c33a66'; c.lineWidth = 0.06;
      if (z * 7 % 1 < 0.34) { kreis(c, u, v, 0.11); c.stroke(); } else if (z * 7 % 1 < 0.67) { c.beginPath(); c.moveTo(u, v - 0.12); c.lineTo(u + 0.12, v + 0.1); c.lineTo(u - 0.12, v + 0.1); c.closePath(); c.stroke(); } else strich(c, u - 0.16, v, u - 0.05, v - 0.1, u + 0.05, v + 0.05, u + 0.16, v - 0.06);
    }
    // Flauschteppich vor dem Sofa
    teppich(c, 45.4, 4.7, 5.2, 4.1, '#d8703f', '#f3cf7a', '#8e3d2c');
  },
  lueftung(c, a, b, e, f) {
    fliesen(c, a, b, e, f, 1, aus('#566b62', '#52675e', '#5b7067'), '#3a4a44', 0.05);
    c.lineWidth = 0.045;
    for (let y = Math.floor(b); y < f; y++) for (let x = Math.floor(a); x < e; x++) {
      if (x % 4 === 1 || y === 21) { c.fillStyle = '#26322e'; c.fillRect(x + 0.06, y + 0.06, 0.88, 0.88); c.strokeStyle = '#7f958b'; for (let i = 1; i < 6; i++) { strich(c, x + 0.06, y + i / 6, x + 0.94, y + i / 6); } strich(c, x + 0.5, y + 0.06, x + 0.5, y + 0.94); } else { c.fillStyle = '#3a4a44'; for (const [i, j] of [[0.1, 0.1], [0.86, 0.1], [0.1, 0.86], [0.86, 0.86]]) c.fillRect(x + i, y + j, 0.05, 0.05); }
    }
  },
  zentrale(c, a, b, e, f) {
    dielen(c, a, b, e, f, ['#9c6a3e', '#a87346', '#93623a', '#b07c4c', '#8b5b35'], 0.5, 3.4, '#5b381f');
    // Runder Läufer unter dem Stammtisch
    for (const [r, v] of [[1, '#6d2f27'], [0.95, '#c2553a'], [0.84, '#f0c56a'], [0.79, '#2f6f6b'], [0.64, '#f0c56a'], [0.6, '#b24a34']]) { c.fillStyle = v; c.beginPath(); c.ellipse(TISCH.x, TISCH.y + 0.1, 5.1 * r, 3.95 * r, 0, 0, TAU); c.fill(); }
    c.fillStyle = '#f6dfa6';
    for (let i = 0; i < 24; i++) { const w = i / 24 * TAU; c.save(); c.translate(TISCH.x + Math.cos(w) * 3.65, TISCH.y + 0.1 + Math.sin(w) * 2.83); c.rotate(Math.PI / 4); c.fillRect(-0.12, -0.12, 0.24, 0.24); c.restore(); }
    c.strokeStyle = '#6d2f27'; c.lineWidth = 0.05;
    for (let i = 0; i < 90; i++) { const w = i / 90 * TAU; strich(c, TISCH.x + Math.cos(w) * 5.08, TISCH.y + 0.1 + Math.sin(w) * 3.93, TISCH.x + Math.cos(w) * 5.25, TISCH.y + 0.1 + Math.sin(w) * 4.08); }
  },
  heizung(c, a, b, e, f) {
    for (let j = Math.floor(b / 0.5); j * 0.5 < f; j++) for (let i = Math.floor(a) - 1; i < e; i++) { const x = i + (j & 1) * 0.5; c.fillStyle = aus('#8a4a36', '#7f4331', '#95523b', '#77402f')(i, j); c.fillRect(x, j * 0.5, 1.01, 0.51); c.strokeStyle = '#542c20'; c.lineWidth = 0.05; c.strokeRect(x, j * 0.5, 1, 0.5); }
    flecken(c, a, b, e, f, '#1a100c33', 0.3, 0.45);
    // Ruß und Kohlebrösel um den Kohlenhaufen
    c.fillStyle = '#150f0d55'; c.beginPath(); c.ellipse(5, 39.6, 3.4, 2.3, 0.2, 0, TAU); c.fill();
    c.fillStyle = '#1b1715'; for (let i = 0; i < 26; i++) { const r = 0.05 + zufall(i, 1) * 0.08; c.fillRect(5.7 + zufall(i, 2) * 2.2, 37 + zufall(i, 3) * 3.6, r * 1.4, r); }
  },
  lager(c, a, b, e, f) {
    fliesen(c, a, b, e, f, 1, (x, y) => (x + y) & 1 ? '#a9a98a' : '#7f8f72', '#63705a', 0.045); flecken(c, a, b, e, f, '#4d452c26', 0.25, 0.45);
    c.strokeStyle = '#e8c65a99'; c.lineWidth = 0.14; c.setLineDash([0.5, 0.3]); ecke(c, 25.5, 32.5, 10, 4.1, 0.3); c.stroke(); c.setLineDash([]);
  },
  werkstatt(c, a, b, e, f) {
    for (let j = Math.floor(b / 2); j * 2 < f; j++) for (let i = Math.floor(a / 3) - 1; i * 3 < e; i++) { const x = i * 3 + (j & 1) * 1.5; c.fillStyle = aus('#b08d52', '#a98549', '#b7955a')(i, j); c.fillRect(x, j * 2, 3.01, 2.01); c.strokeStyle = '#6e5228'; c.lineWidth = 0.045; c.strokeRect(x, j * 2, 3, 2); }
    // Spanplatte: lauter kurze Späne
    for (let y = Math.floor(b); y < f; y++) for (let x = Math.floor(a); x < e; x++) for (let i = 0; i < 7; i++) { c.save(); c.translate(x + zufall(x, y, 40 + i), y + zufall(x, y, 50 + i)); c.rotate(zufall(x, y, 60 + i) * 3); c.fillStyle = i & 1 ? '#8a68334d' : '#e0c07a40'; c.fillRect(-0.16, -0.03, 0.32, 0.07); c.restore(); }
    c.fillStyle = '#2b201580'; c.beginPath(); c.ellipse(51.3, 38.3, 0.9, 0.5, 0.3, 0, TAU); c.ellipse(53.4, 39.1, 0.5, 0.3, 0, 0, TAU); c.fill();
    c.fillStyle = '#ecd08a'; for (let i = 0; i < 60; i++) c.fillRect(45.4 + zufall(i, 7) * 5.4, 35 + zufall(i, 8) ** 2 * 1.3, 0.09, 0.05);
  },
};
function teppich(c, x, y, w, h, farbe, streif, rand) {
  c.strokeStyle = farbe; c.lineWidth = 0.05;
  for (let i = 0; i <= w * 8; i++) { strich(c, x + i / 8, y - 0.13, x + i / 8, y); strich(c, x + i / 8, y + h, x + i / 8, y + h + 0.13); }
  c.fillStyle = rand; ecke(c, x, y, w, h, 0.12); c.fill();
  c.fillStyle = farbe; ecke(c, x + 0.14, y + 0.14, w - 0.28, h - 0.28, 0.08); c.fill();
  c.strokeStyle = streif; c.lineWidth = 0.1; ecke(c, x + 0.42, y + 0.42, w - 0.84, h - 0.84, 0.08); c.stroke();
}

// ---- Wandflächen, eine Kachel hoch ----
function ziegel(c, x, y, farben, fuge) {
  c.fillStyle = fuge; c.fillRect(x, y, 1, 1);
  for (let r = 0; r < 4; r++) for (let i = -1; i < 2; i++) { const u = x + i * 0.5 + (r & 1) * 0.25; c.fillStyle = farben[zufall(Math.round(u * 4), y * 4 + r, 7) * farben.length | 0]; c.fillRect(u + 0.02, y + r * 0.25 + 0.02, 0.46, 0.21); }
}
const WAND = {
  gang: (c, x, y) => ziegel(c, x, y, ['#8d5a45', '#84523e', '#96624c', '#7a4b39'], '#4f372d'),
  heizung: (c, x, y) => ziegel(c, x, y, ['#9a4a33', '#8c412d', '#a5533a', '#70362a'], '#40221b'),
  strom(c, x, y) { ziegel(c, x, y, ['#7f979a', '#788f92', '#87a0a2'], '#566c70'); c.fillStyle = '#e0b23c'; c.fillRect(x, y + 0.72, 1, 0.09); },
  server(c, x, y) { c.fillStyle = '#31475d'; c.fillRect(x, y, 1, 1); c.fillStyle = '#3d5670'; c.fillRect(x + 0.05, y + 0.07, 0.9, 0.8); c.fillStyle = '#2a3c50'; for (const i of [0.14, 0.82]) for (const j of [0.15, 0.74]) c.fillRect(x + i, y + j, 0.05, 0.05); },
  gaming(c, x, y) { c.fillStyle = '#6a4480'; c.fillRect(x, y, 1, 1); c.fillStyle = '#5c3a71'; if (x & 1) c.fillRect(x, y, 1, 1); c.fillStyle = '#ff9f5a'; c.fillRect(x, y + 0.03, 1, 0.07); c.fillStyle = '#ff9f5a3a'; c.fillRect(x, y + 0.1, 1, 0.22); },
  lueftung(c, x, y) { c.fillStyle = '#7e948a'; c.fillRect(x, y, 1, 1); for (let i = 0; i < 5; i++) { c.fillStyle = '#93a99f'; c.fillRect(x + i * 0.2, y, 0.08, 1); c.fillStyle = '#62776d'; c.fillRect(x + i * 0.2 + 0.14, y, 0.05, 1); } },
  zentrale(c, x, y) { c.fillStyle = '#e2c996'; c.fillRect(x, y, 1, 1); c.fillStyle = '#d6ba84'; for (let i = 0; i < 4; i++) c.fillRect(x + i * 0.25, y, 0.1, 0.5); c.fillStyle = '#7c4f2c'; c.fillRect(x, y + 0.48, 1, 0.52); c.fillStyle = '#9a6639'; c.fillRect(x, y + 0.48, 1, 0.07); c.fillStyle = '#8e5c34'; c.fillRect(x + 0.06, y + 0.6, 0.4, 0.28); c.fillRect(x + 0.54, y + 0.6, 0.4, 0.28); },
  lager(c, x, y) { c.fillStyle = '#c9d0b8'; c.fillRect(x, y, 1, 1); c.strokeStyle = '#94a086'; c.lineWidth = 0.03; for (let i = 0; i < 4; i++) { strich(c, x, y + i * 0.25, x + 1, y + i * 0.25); strich(c, x + i * 0.25, y, x + i * 0.25, y + 1); } c.fillStyle = '#4f7d54'; c.fillRect(x, y + 0.5, 1, 0.12); },
  werkstatt(c, x, y) { c.fillStyle = '#a77f46'; c.fillRect(x, y, 1, 1); c.fillStyle = '#7d5c2e'; for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { c.fillRect(x + 0.08 + i * 0.2, y + 0.1 + j * 0.2, 0.05, 0.05); } },
};
const wandArt = (x, y) => raumBei(x + 0.5, y + 1.5)?.id ?? 'gang';

// ---- Dinge an der Wand: Art, Mitte x, Reihe y der Wand, Text ----
const DEKO = [
  ...[['strom', 7.6], ['server', 33.3], ['gaming', 51.5], ['lueftung', 5.9], ['zentrale', 27], ['heizung', 11.7], ['lager', 26.6], ['werkstatt', 46.6]].map(([id, x]) => { const r = RAEUME.find(o => o.id === id); return ['schild', x, r.y - 1, r.name]; }),
  ['lampe', 5.7, 2], ['lampe', 11, 2], ['lampe', 27.4, 1], ['lampe', 34.9, 1], ['lampe', 45.6, 2], ['lampe', 56, 2], ['lampe', 10.5, 16], ['lampe', 25.5, 14], ['lampe', 35.3, 14],
  ['lampe', 6, 29], ['lampe', 13.6, 29], ['lampe', 15.5, 31], ['lampe', 28.4, 30], ['lampe', 32.6, 30], ['lampe', 45.3, 28], ['lampe', 52.5, 28],
  ['lampe', 21.3, 5], ['lampe', 40.5, 4], ['lampe', 18.5, 19], ['lampe', 43, 18], ['lampe', 21.2, 34], ['lampe', 40.5, 33], ['lampe', 53, 22],
  ['poster', 54.7, 2], ['wimpel', 47.9, 2], ['dart', 33.6, 14], ['uhr', 23.5, 14], ['glaeser', 34.4, 30], ['werkzeug', 48.25, 28], ['plan', 12.4, 16], ['plakat', 19.4, 5], ['plakat', 38.6, 18], ['rohr', 16, 19, 7], ['rohr', 39, 4, 3], ['rohr', 39.6, 18, 2.4], ['ventile', 4.9, 29], ['spinne', 53.6, 22], ['plakat', 18.4, 34], ['fenster', 9.8, 2], ['fenster', 46.2, 18],
];
const AMWAND = {
  schild(c, x, y, t) {
    c.font = `800 0.34px ${SCHRIFT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(t).width + 0.44;
    c.fillStyle = '#0006'; ecke(c, x - w / 2 + 0.04, y + 0.25, w, 0.52, 0.1); c.fill();
    c.fillStyle = '#16383d'; c.strokeStyle = '#f3dfae'; c.lineWidth = 0.05; ecke(c, x - w / 2, y + 0.18, w, 0.52, 0.1); c.fill(); c.stroke();
    c.fillStyle = '#ffe9b8'; c.fillText(t, x, y + 0.455);
  },
  lampe(c, x, y) {
    const g = c.createRadialGradient(x, y + 0.45, 0, x, y + 0.45, 1); g.addColorStop(0, '#ffdf8ecc'); g.addColorStop(0.4, '#ffc55a55'); g.addColorStop(1, '#ffc55a00');
    c.fillStyle = g; c.fillRect(x - 1, y - 0.5, 2, 1.5);
    c.strokeStyle = RAND; c.lineWidth = 0.06; c.fillStyle = '#3b3029'; ecke(c, x - 0.11, y + 0.1, 0.22, 0.18, 0.04); c.fill(); c.stroke();
    c.fillStyle = '#fff3c4'; kreis(c, x, y + 0.42, 0.16); c.fill(); c.strokeStyle = '#7a5a2c'; c.lineWidth = 0.035; c.stroke(); strich(c, x - 0.16, y + 0.42, x + 0.16, y + 0.42); strich(c, x, y + 0.26, x, y + 0.58);
  },
  rohr(c, x, y, w) {
    for (const [h, v] of [[0.16, '#b5683a'], [0.3, '#9a5530']]) { c.fillStyle = '#0005'; c.fillRect(x, y + h + 0.08, w, 0.06); c.fillStyle = v; c.fillRect(x, y + h, w, 0.1); c.fillStyle = '#f0a873'; c.fillRect(x, y + h + 0.015, w, 0.025); }
    for (let i = 0.5; i < w; i += 1.5) { c.fillStyle = '#5f6b6b'; c.fillRect(x + i, y + 0.12, 0.09, 0.32); }
  },
  poster(c, x, y) { c.fillStyle = '#21364a'; c.fillRect(x - 0.28, y + 0.14, 0.56, 0.72); c.fillStyle = '#ff7a47'; kreis(c, x, y + 0.42, 0.17); c.fill(); c.fillStyle = '#ffe08a'; c.fillRect(x - 0.2, y + 0.68, 0.4, 0.07); },
  plakat(c, x, y) { c.save(); c.translate(x, y + 0.5); c.rotate(-0.06); c.fillStyle = '#efe0b8'; c.fillRect(-0.24, -0.33, 0.48, 0.64); c.fillStyle = '#c2553a'; c.fillRect(-0.18, -0.26, 0.36, 0.16); c.fillStyle = '#5b4a38'; for (let i = 0; i < 4; i++) c.fillRect(-0.18, -0.03 + i * 0.08, 0.36 - (i & 1) * 0.1, 0.03); c.restore(); },
  plan(c, x, y) { c.fillStyle = '#2f6a8a'; c.fillRect(x - 0.45, y + 0.15, 0.9, 0.66); c.strokeStyle = '#cfe9f3'; c.lineWidth = 0.03; c.strokeRect(x - 0.35, y + 0.25, 0.4, 0.3); strich(c, x + 0.05, y + 0.4, x + 0.3, y + 0.4, x + 0.3, y + 0.7, x - 0.2, y + 0.7); },
  wimpel(c, x, y) { c.strokeStyle = '#e8dcc0'; c.lineWidth = 0.03; c.beginPath(); c.moveTo(x - 2.6, y + 0.08); c.quadraticCurveTo(x, y + 0.34, x + 2.1, y + 0.08); c.stroke(); for (let i = 0; i < 9; i++) { const u = x - 2.4 + i * 0.52, s = (u - x) / 2.5, v = y + 0.2 - s * s * 0.11; c.fillStyle = ['#ffcf5a', '#5fe0ab', '#ff7a47'][i % 3]; c.beginPath(); c.moveTo(u - 0.13, v); c.lineTo(u + 0.13, v); c.lineTo(u, v + 0.24); c.fill(); } },
  dart(c, x, y) { for (const [r, v] of [[0.36, '#1d1a18'], [0.28, '#efe0b8'], [0.2, '#b8432f'], [0.12, '#2f7a55'], [0.05, '#b8432f']]) { c.fillStyle = v; kreis(c, x, y + 0.45, r); c.fill(); } c.strokeStyle = '#e8e8e8'; c.lineWidth = 0.035; strich(c, x + 0.07, y + 0.38, x + 0.26, y + 0.26); },
  uhr(c, x, y) { c.fillStyle = '#5b381f'; kreis(c, x, y + 0.42, 0.3); c.fill(); c.fillStyle = '#fff2d0'; kreis(c, x, y + 0.42, 0.23); c.fill(); c.strokeStyle = '#2a1a10'; c.lineWidth = 0.04; strich(c, x, y + 0.26, x, y + 0.42, x + 0.12, y + 0.48); },
  glaeser(c, x, y) { c.fillStyle = '#0005'; c.fillRect(x - 0.9, y + 0.7, 1.8, 0.08); c.fillStyle = '#7c4f2c'; c.fillRect(x - 0.9, y + 0.62, 1.8, 0.1); ['#7fae4a', '#c9542f', '#e3b04a', '#7fae4a', '#8e3d5c'].forEach((v, i) => { const u = x - 0.78 + i * 0.34; c.fillStyle = v; ecke(c, u, y + 0.3, 0.24, 0.32, 0.05); c.fill(); c.fillStyle = '#e8ead0'; c.fillRect(u + 0.02, y + 0.24, 0.2, 0.07); c.fillStyle = '#fff6'; c.fillRect(u + 0.04, y + 0.34, 0.04, 0.2); }); },
  werkzeug(c, x, y) { c.lineWidth = 0.07; c.strokeStyle = '#d5dadb'; strich(c, x - 0.4, y + 0.2, x - 0.4, y + 0.65); kreis(c, x - 0.4, y + 0.2, 0.08); c.stroke(); c.strokeStyle = '#8a4d2a'; strich(c, x - 0.1, y + 0.25, x - 0.1, y + 0.75); c.fillStyle = '#55626a'; c.fillRect(x - 0.24, y + 0.16, 0.28, 0.14); c.fillStyle = '#c9542f'; ecke(c, x + 0.16, y + 0.16, 0.13, 0.28, 0.04); c.fill(); c.strokeStyle = '#d5dadb'; c.lineWidth = 0.04; strich(c, x + 0.225, y + 0.44, x + 0.225, y + 0.78); },
  fenster(c, x, y) { c.fillStyle = '#5b381f'; c.fillRect(x - 0.5, y + 0.1, 1, 0.56); const g = c.createLinearGradient(0, y + 0.15, 0, y + 0.6); g.addColorStop(0, '#41577e'); g.addColorStop(1, '#d98a63'); c.fillStyle = g; c.fillRect(x - 0.44, y + 0.16, 0.88, 0.44); c.fillStyle = '#eef4f5'; c.beginPath(); c.moveTo(x - 0.44, y + 0.6); c.quadraticCurveTo(x - 0.1, y + 0.42, x + 0.44, y + 0.54); c.lineTo(x + 0.44, y + 0.6); c.fill(); c.fillStyle = '#5b381f'; c.fillRect(x - 0.025, y + 0.16, 0.05, 0.44); },
  ventile(c, x, y) { c.strokeStyle = '#b5683a'; c.lineWidth = 0.09; strich(c, x - 0.2, y, x - 0.2, y + 1); strich(c, x + 0.15, y, x + 0.15, y + 1); c.strokeStyle = '#c9542f'; c.lineWidth = 0.05; kreis(c, x + 0.15, y + 0.5, 0.12); c.stroke(); },
  spinne(c, x, y) { c.strokeStyle = '#ffffff55'; c.lineWidth = 0.02; for (const [a, b] of [[-0.5, 0], [-0.45, 0.3], [-0.2, 0.5], [0, 0.55]]) strich(c, x + 0.4, y, x + 0.4 + a, y + b); c.beginPath(); c.moveTo(x + 0.1, y); c.quadraticCurveTo(x + 0.2, y + 0.2, x + 0.4, y + 0.3); c.moveTo(x - 0.05, y); c.quadraticCurveTo(x + 0.1, y + 0.35, x + 0.4, y + 0.45); c.stroke(); },
};
// Lichtkegel auf dem Boden: unter jeder Wandlampe und unter den Deckenlampen der Räume
const LICHTER = [
  ...DEKO.filter(d => d[0] === 'lampe').map(d => [d[1], d[2] + 1.4, 3.1, '255,190,92', 0.34]),
  [10.5, 8.5, 5.5, '255,222,150', 0.3], [30.5, 7, 4.5, '140,215,255', 0.3], [48, 6.4, 5, '255,150,90', 0.34], [53.3, 11, 3, '120,230,210', 0.22], [8.5, 21, 4.4, '200,240,205', 0.26],
  [30.5, 20, 7, '255,205,110', 0.42], [10, 38.2, 4.6, '255,120,50', 0.44], [30.5, 36, 6, '255,225,150', 0.3], [48, 35, 5, '255,215,130', 0.36], [53, 39, 3.4, '255,215,130', 0.26],
  [50.5, 16, 3.4, '255,190,92', 0.24], [50.5, 26, 3, '255,190,92', 0.22], [8.5, 27.5, 2.6, '255,190,92', 0.24], [8.5, 15, 2.6, '255,190,92', 0.24], [30.5, 12.8, 2.8, '255,190,92', 0.24], [30.5, 28.4, 2.8, '255,190,92', 0.24],
];

// ---- Möbel ----
// Kasten schräg von oben: Deckfläche und vordere Fläche der Höhe v, oben = so weit ragt er über seine Kacheln
function kasten(c, x, y, w, h, v, deck, front, r = 0.1, oben = 0) {
  c.lineJoin = 'round'; c.strokeStyle = RAND; c.lineWidth = 0.09;
  c.fillStyle = front; ecke(c, x, y - oben, w, h + oben, r); c.fill(); c.stroke();
  c.fillStyle = deck; ecke(c, x + 0.02, y - oben + 0.02, w - 0.04, h + oben - v, r); c.fill();
  c.fillStyle = '#ffffff2b'; c.fillRect(x + r, y - oben + 0.06, w - 2 * r, 0.05);
  c.fillStyle = '#0000002e'; c.fillRect(x + 0.03, y + h - v + 0.02, w - 0.06, 0.08);
}
function schatten(c, m) {
  const d = m.hoch ? 0.42 : 0.26, r = m.art === 'tisch' ? 1.2 : 0.3;
  c.fillStyle = '#04080a12';
  for (let i = 0; i < 10; i++) { const g = i * 0.04; ecke(c, m.x - 0.16 + g, m.y + 0.06 + g, m.w + d + 0.2 - 2 * g, m.h + d + 0.06 - 2 * g, r); c.fill(); }
}
const KISTEN = ['#d9a441', '#c9542f', '#3f8f6a', '#3f6fb0'];
const MAL = {
  trafo(c, w, h) {
    kasten(c, 0.1, 0.1, 2.8, 2.8, 0.95, '#6f8a80', '#4b6159', 0.14, 0.4);
    c.fillStyle = '#3b4d46'; for (let i = 0; i < 9; i++) c.fillRect(0.35 + i * 0.27, 2.08, 0.12, 0.66);
    for (const u of [0.75, 1.5, 2.25]) { c.fillStyle = '#0004'; c.beginPath(); c.ellipse(u + 0.08, 0.98, 0.34, 0.24, 0, 0, TAU); c.fill(); for (const [v, r, f] of [[0.9, 0.31, '#8d4a33'], [0.74, 0.26, '#b0603f'], [0.58, 0.21, '#cf7a50'], [0.46, 0.1, '#e9c9a0']]) { c.fillStyle = f; c.strokeStyle = RAND; c.lineWidth = 0.05; c.beginPath(); c.ellipse(u, v, r, r * 0.72, 0, 0, TAU); c.fill(); c.stroke(); } }
    c.fillStyle = '#f0c23c'; c.strokeStyle = RAND; c.lineWidth = 0.06; c.beginPath(); c.moveTo(1.5, 1.18); c.lineTo(1.86, 1.78); c.lineTo(1.14, 1.78); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = RAND; c.beginPath(); c.moveTo(1.56, 1.3); c.lineTo(1.37, 1.58); c.lineTo(1.5, 1.58); c.lineTo(1.43, 1.74); c.lineTo(1.64, 1.48); c.lineTo(1.51, 1.48); c.fill();
  },
  schaltschrank(c, w) {
    kasten(c, 0.05, 0, w - 0.1, 0.95, 0.85, '#9fb0a8', '#788c84', 0.06, 0.5);
    for (let i = 0; i < 4; i++) { const u = 0.13 + i * 0.95; c.strokeStyle = '#3f4f49'; c.lineWidth = 0.05; c.strokeRect(u, 0.14, 0.88, 0.74); c.fillStyle = '#26322e'; c.fillRect(u + 0.1, 0.22, 0.42, 0.22); c.fillStyle = ['#5fe0ab', '#ffcf5a', '#5fe0ab', '#ff6a4d'][i]; c.fillRect(u + 0.14, 0.27, 0.2, 0.05); c.fillStyle = '#26322e'; c.fillRect(u + 0.66, 0.42, 0.07, 0.26); c.fillStyle = '#c9542f'; c.fillRect(u + 0.14, 0.56, 0.1, 0.2); c.fillRect(u + 0.3, 0.56, 0.1, 0.2); }
  },
  kabelrolle(c) {
    c.strokeStyle = RAND; c.lineWidth = 0.08; c.fillStyle = '#7c4f2c'; kreis(c, 1, 1.08, 0.92); c.fill(); c.stroke(); c.fillStyle = '#b07c4c'; kreis(c, 1, 0.94, 0.9); c.fill(); c.stroke();
    c.strokeStyle = '#7c4f2c'; c.lineWidth = 0.04; for (let i = -2; i < 3; i++) { const l = Math.sqrt(0.74 - i * i * 0.09); strich(c, 1 - l, 0.94 + i * 0.3, 1 + l, 0.94 + i * 0.3); }
    c.strokeStyle = '#1e2a2c'; c.lineWidth = 0.13; for (const r of [0.34, 0.48, 0.62]) { kreis(c, 1, 0.94, r); c.stroke(); } c.strokeStyle = '#55686b'; c.lineWidth = 0.03; for (const r of [0.34, 0.48, 0.62]) { c.beginPath(); c.arc(1, 0.92, r, 3.4, 5.4); c.stroke(); } c.fillStyle = '#26170d'; kreis(c, 1, 0.94, 0.16); c.fill();
  },
  serverschrank(c, w, h) {
    kasten(c, 0.05, 0, 0.9, h - 0.05, 0.9, '#2b3a47', '#1a252f', 0.07, 0.35);
    c.strokeStyle = '#3f5364'; c.lineWidth = 0.05; for (let i = 0; i < 5; i++) { ecke(c, 0.18, 0 + i * 0.56, 0.64, 0.38, 0.05); c.stroke(); for (let j = 0; j < 3; j++) { c.fillStyle = '#3f5364'; c.fillRect(0.27 + j * 0.18, 0.08 + i * 0.56, 0.09, 0.2); } }
    c.fillStyle = '#0c1318'; for (let i = 0; i < 4; i++) c.fillRect(0.14, h - 0.86 + i * 0.19, 0.72, 0.13);
  },
  monitore(c, w) {
    kasten(c, 0.04, 0.1, w - 0.08, 0.84, 0.32, '#8b5b35', '#5b381f', 0.08);
    for (let i = 0; i < 3; i++) { c.fillStyle = '#d7cdb8'; c.strokeStyle = RAND; c.lineWidth = 0.06; ecke(c, 0.16 + i * 0.93, -0.62, 0.82, 0.72, 0.1); c.fill(); c.stroke(); c.fillStyle = '#0c2a24'; ecke(c, 0.24 + i * 0.93, -0.54, 0.66, 0.5, 0.08); c.fill(); }
    c.fillStyle = '#2b3238'; ecke(c, 1, 0.24, 0.9, 0.26, 0.05); c.fill(); c.fillStyle = '#9fb0b8'; for (let i = 0; i < 7; i++) c.fillRect(1.06 + i * 0.115, 0.29, 0.08, 0.06), c.fillRect(1.06 + i * 0.115, 0.38, 0.08, 0.06);
    c.fillStyle = '#c2553a'; kreis(c, 2.3, 0.34, 0.12); c.fill(); c.fillStyle = '#3b2013'; kreis(c, 2.3, 0.34, 0.08); c.fill();
  },
  sofa(c, w) {
    kasten(c, 0.05, 0.02, w - 0.1, 0.94, 0.36, '#d8703f', '#97442a', 0.24);
    c.fillStyle = '#b9552f'; c.strokeStyle = '#6d2f1d'; c.lineWidth = 0.05; for (const u of [0.1, w - 0.5]) { ecke(c, u, -0.02, 0.4, 0.86, 0.16); c.fill(); c.stroke(); }
    for (let i = 0; i < 3; i++) { c.fillStyle = '#e88650'; ecke(c, 0.54 + i * 0.98, 0.02, 0.94, 0.44, 0.12); c.fill(); c.stroke(); }
    c.save(); c.translate(0.95, 0.22); c.rotate(0.3); c.fillStyle = '#2f8f86'; ecke(c, -0.22, -0.2, 0.44, 0.4, 0.1); c.fill(); c.stroke(); c.restore(); c.fillStyle = '#ffcf5a'; ecke(c, 2.85, 0.02, 0.42, 0.38, 0.1); c.fill(); c.stroke();
  },
  tv(c, w) {
    kasten(c, 0.05, 0.1, w - 0.1, 0.84, 0.42, '#6f4526', '#4a2c17', 0.07);
    c.fillStyle = '#2a180c'; c.fillRect(0.3, 0.6, 1.1, 0.24); c.fillRect(2.6, 0.6, 1.1, 0.24); c.fillStyle = '#5fe0ab'; c.fillRect(0.4, 0.68, 0.06, 0.06); c.fillStyle = '#e8e4d8'; ecke(c, 1.65, 0.6, 0.7, 0.18, 0.04); c.fill();
    c.fillStyle = '#17191c'; c.strokeStyle = RAND; c.lineWidth = 0.07; ecke(c, 0.95, -0.72, 2.1, 1.02, 0.08); c.fill(); c.stroke(); c.fillStyle = '#123'; c.fillRect(1.05, -0.63, 1.9, 0.82);
    for (const u of [0.32, 3.28]) { c.fillStyle = '#2b2b30'; ecke(c, u, -0.2, 0.42, 0.56, 0.05); c.fill(); c.stroke(); c.fillStyle = '#6a6a72'; kreis(c, u + 0.21, 0.14, 0.13); c.fill(); kreis(c, u + 0.21, -0.07, 0.06); c.fill(); }
  },
  couchtisch(c) { kasten(c, 0.1, 0.1, 1.8, 0.8, 0.22, '#a87346', '#6d4526', 0.14); c.fillStyle = '#e8dcc0'; c.save(); c.translate(0.55, 0.38); c.rotate(-0.2); c.fillRect(-0.24, -0.16, 0.48, 0.32); c.fillStyle = '#c2553a'; c.fillRect(-0.18, -0.1, 0.2, 0.2); c.restore(); c.fillStyle = '#dfe6e6'; c.strokeStyle = '#3b4d52'; c.lineWidth = 0.03; kreis(c, 1.3, 0.36, 0.13); c.fill(); c.stroke(); c.fillStyle = '#e8a83a'; kreis(c, 1.3, 0.36, 0.08); c.fill(); c.fillStyle = '#26292f'; ecke(c, 1.5, 0.42, 0.3, 0.16, 0.07); c.fill(); },
  automat(c, w, h) {
    kasten(c, 0.08, 0, 1.84, 2.92, 1.15, '#b5402c', '#8e2f20', 0.12, 0.3);
    c.fillStyle = '#f5d27a'; c.strokeStyle = RAND; c.lineWidth = 0.05; ecke(c, 0.3, 0.0, 1.4, 1.35, 0.08); c.stroke(); c.fillStyle = '#9a3322'; c.fill(); c.fillStyle = '#ffe6a6'; ecke(c, 0.2, 1.92, 1.12, 0.78, 0.06); c.fill(); c.stroke();
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { c.fillStyle = ['#3f8f6a', '#e07b3a', '#3f6fb0', '#c9542f', '#8e5cb0'][(i + j * 2) % 5]; ecke(c, 0.27 + i * 0.2, 1.99 + j * 0.34, 0.13, 0.24, 0.03); c.fill(); }
    c.fillStyle = '#2a1512'; c.fillRect(1.44, 2.0, 0.34, 0.22); c.fillStyle = '#ffcf5a'; c.fillRect(1.5, 2.34, 0.2, 0.06); c.save(); c.translate(1, 0.66); c.rotate(-0.15); c.fillStyle = '#ffcf5a'; c.font = `900 0.42px ${SCHRIFT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LIMO', 0, 0); c.restore();
  },
  tischkicker(c, w, h) {
    kasten(c, 0.25, 0.12, 2.5, 1.74, 0.42, '#8b5b35', '#5b381f', 0.1);
    c.fillStyle = '#3f9a5f'; c.fillRect(0.45, 0.28, 2.1, 0.98); c.strokeStyle = '#dff0d8'; c.lineWidth = 0.03; c.strokeRect(0.5, 0.33, 2, 0.88); kreis(c, 1.5, 0.77, 0.2); c.stroke(); strich(c, 1.5, 0.33, 1.5, 1.21);
    for (let i = 0; i < 6; i++) { const u = 0.68 + i * 0.33; c.strokeStyle = '#cfd6d8'; c.lineWidth = 0.05; strich(c, u, -0.06 + (i & 1) * 0.16, u, 1.62 + (i & 1) * 0.16); c.fillStyle = '#1d1a18'; c.fillRect(u - 0.06, (i & 1) ? 1.7 : -0.1, 0.12, 0.18); c.fillStyle = i & 1 ? '#e5483b' : '#3f7cf0'; for (const v of [0.45, 0.72, 0.99]) { ecke(c, u - 0.06, v, 0.12, 0.15, 0.03); c.fill(); } } c.fillStyle = '#fff'; kreis(c, 1.72, 0.88, 0.05); c.fill();
  },
  ventilator(c) { kasten(c, 0.05, 0, 1.9, 1.94, 0.4, '#7d9188', '#566a61', 0.12, 0.25); c.fillStyle = '#1b2623'; kreis(c, 1, 0.66, 0.76); c.fill(); c.strokeStyle = RAND; c.lineWidth = 0.06; c.stroke(); c.fillStyle = '#3a4a44'; for (let i = 0; i < 6; i++) c.fillRect(0.3 + i * 0.25, 1.64, 0.14, 0.2); },
  rohre(c, w) {
    for (const [v, r, f, g] of [[0.02, 0.44, '#93a79d', '#61756b'], [0.5, 0.42, '#b5683a', '#7d4525']]) { c.fillStyle = g; c.strokeStyle = RAND; c.lineWidth = 0.07; ecke(c, -0.02, v - 0.25, w + 0.02, r + 0.2, 0.18); c.fill(); c.stroke(); c.fillStyle = f; ecke(c, 0.03, v - 0.21, w - 0.08, r * 0.6, 0.12); c.fill(); c.fillStyle = '#ffffff55'; c.fillRect(0.15, v - 0.14, w - 0.3, 0.05); for (const u of [0.5, 1.6, 2.5]) { c.fillStyle = g; c.fillRect(u, v - 0.27, 0.14, r + 0.22); c.strokeRect(u, v - 0.27, 0.14, r + 0.22); } }
  },
  tisch(c, w, h) {
    c.strokeStyle = RAND; c.lineWidth = 0.1; c.fillStyle = '#5b381f'; ecke(c, 0.06, 0.1, w - 0.12, h - 0.1, 1.15); c.fill(); c.stroke();
    c.fillStyle = '#b47a45'; ecke(c, 0.06, 0, w - 0.12, h - 0.34, 1.15); c.fill(); c.save(); c.clip(); c.lineWidth = 0.035; c.strokeStyle = '#8a5a30';
    for (let i = 1; i < 7; i++) { strich(c, 0, i * 0.55, w, i * 0.55); c.globalAlpha = 0.4; c.beginPath(); c.moveTo(0.2, i * 0.55 - 0.28); c.bezierCurveTo(1.6, i * 0.55 - 0.4, 3, i * 0.55 - 0.15, 4.8, i * 0.55 - 0.3); c.stroke(); c.globalAlpha = 1; } c.restore();
    c.strokeStyle = '#d9a468'; c.lineWidth = 0.05; ecke(c, 0.18, 0.11, w - 0.36, h - 0.56, 1.05); c.stroke();
    // Krüge, Karten, Knabberzeug
    for (const [u, v, f] of [[0.95, 0.8, '#2f8f86'], [4.1, 0.75, '#c9542f'], [0.9, 2.7, '#e3b04a'], [4.15, 2.75, '#5f7fb8']]) { c.fillStyle = '#0003'; kreis(c, u + 0.07, v + 0.08, 0.21); c.fill(); c.strokeStyle = RAND; c.lineWidth = 0.05; c.fillStyle = f; kreis(c, u, v, 0.2); c.fill(); c.stroke(); c.fillStyle = '#fff0c4'; kreis(c, u, v, 0.13); c.fill(); }
    for (const [u, v, a, f] of [[1.5, 0.6, 0.3, '#f6edd6'], [1.72, 0.66, 0.6, '#f6edd6'], [3.3, 3.05, -0.4, '#f6edd6'], [3.5, 2.95, 0.1, '#c2553a'], [1.6, 3, 0.2, '#c2553a']]) { c.save(); c.translate(u, v); c.rotate(a); c.fillStyle = f; c.strokeStyle = '#4a3526'; c.lineWidth = 0.025; ecke(c, -0.1, -0.14, 0.2, 0.28, 0.03); c.fill(); c.stroke(); c.restore(); }
    c.fillStyle = '#dfe6e6'; c.strokeStyle = RAND; c.lineWidth = 0.04; kreis(c, 2.5, 3.05, 0.26); c.fill(); c.stroke(); c.fillStyle = '#e8b04a'; for (let i = 0; i < 7; i++) { kreis(c, 2.4 + zufall(i, 4) * 0.22, 2.94 + zufall(i, 5) * 0.2, 0.06); c.fill(); }
  },
  regal(c, w, h) {
    kasten(c, 0.05, 0, 0.9, h - 0.04, 0.7, '#8b5b35', '#6d4526', 0.05, 0.35);
    for (let i = 0; i < h * 2 - 1; i++) { const v = -0.18 + i * 0.5; c.fillStyle = '#4a2c17'; c.fillRect(0.14, v, 0.72, 0.38); for (let j = 0; j < 3; j++) { c.fillStyle = ['#c9542f', '#3f8f6a', '#e3b04a', '#3f6fb0', '#a56bb0', '#d8d0b8'][zufall(i, j, h) * 6 | 0]; ecke(c, 0.17 + j * 0.23, v + 0.05, 0.19, 0.28, 0.04); c.fill(); } }
    c.fillStyle = '#4a2c17'; c.fillRect(0.14, h - 0.62, 0.72, 0.5); c.fillStyle = '#d8d0b8'; c.fillRect(0.2, h - 0.5, 0.26, 0.36); c.fillStyle = '#c2553a'; c.fillRect(0.5, h - 0.44, 0.28, 0.3);
  },
  pflanze(c) {
    for (const [u, r] of [[0.52, 0.42], [1.46, 0.36]]) {
      c.fillStyle = '#a5532f'; c.strokeStyle = RAND; c.lineWidth = 0.06; ecke(c, u - 0.28, 0.4, 0.56, 0.52, 0.1); c.fill(); c.stroke();
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + u; c.save(); c.translate(u, 0.3); c.rotate(a); c.fillStyle = i & 1 ? '#3f8f5a' : '#57ab6c'; c.strokeStyle = '#1d4a30'; c.lineWidth = 0.035; c.beginPath(); c.ellipse(r * 0.62, 0, r * 0.55, r * 0.24, 0, 0, TAU); c.fill(); c.stroke(); c.restore(); }
    }
  },
  kessel(c, w, h) {
    // Liegender Kupferkessel mit Feuerklappe, Ventilrad und dicken Rohren
    c.strokeStyle = RAND; c.lineWidth = 0.1; c.fillStyle = '#7d4525'; for (const u of [0.5, 3]) { ecke(c, u, -0.9, 0.5, 1.2, 0.12); c.fill(); c.stroke(); c.fillStyle = '#d98a55'; c.fillRect(u + 0.08, -0.84, 0.1, 1); c.fillStyle = '#7d4525'; }
    c.fillStyle = '#6f3a20'; ecke(c, 0.06, -0.3, w - 0.12, h + 0.24, 0.5); c.fill(); c.stroke();
    const g = c.createLinearGradient(0, -0.3, 0, 1.9); g.addColorStop(0, '#9a5530'); g.addColorStop(0.35, '#e59a62'); g.addColorStop(1, '#9a5530'); c.fillStyle = g; ecke(c, 0.1, -0.26, w - 0.2, 2.1, 0.5); c.fill();
    c.strokeStyle = '#6f3a20'; c.lineWidth = 0.09; for (const u of [0.9, 2, 3.1]) strich(c, u, -0.24, u, 1.84); c.fillStyle = '#f3c08f'; for (const u of [0.9, 2, 3.1]) for (let i = 0; i < 6; i++) { kreis(c, u, 0 + i * 0.34, 0.035); c.fill(); }
    c.fillStyle = '#4b4a48'; c.strokeStyle = RAND; c.lineWidth = 0.07; ecke(c, 1.3, 1.72, 1.4, 1, 0.2); c.fill(); c.stroke(); c.fillStyle = '#1b0f0a'; ecke(c, 1.48, 1.9, 1.04, 0.66, 0.14); c.fill();
    for (const [u, a] of [[0.72, 2.4], [3.3, 3.9]]) { c.fillStyle = '#f2e8cf'; c.strokeStyle = RAND; kreis(c, u, 2.2, 0.26); c.fill(); c.stroke(); c.strokeStyle = '#c9352a'; c.lineWidth = 0.045; strich(c, u, 2.2, u + Math.cos(a) * 0.19, 2.2 + Math.sin(a) * 0.19); c.lineWidth = 0.07; }
  },
  kohle(c, w, h) {
    c.fillStyle = '#5b381f'; c.strokeStyle = RAND; c.lineWidth = 0.08; ecke(c, 0.04, 0.05, w - 0.1, h - 0.12, 0.08); c.fill(); c.stroke(); c.fillStyle = '#1a1614'; c.fillRect(0.18, 0.2, w - 0.38, h - 0.6);
    for (let i = 0; i < 70; i++) { const u = 0.32 + zufall(i, 1) * 2.25, v = 0.3 + zufall(i, 2) * 1.95, r = 0.13 + zufall(i, 3) * 0.13; c.fillStyle = ['#2b2624', '#383230', '#211d1c', '#45403d'][i & 3]; c.beginPath(); c.moveTo(u - r, v); c.lineTo(u - r * 0.3, v - r); c.lineTo(u + r * 0.9, v - r * 0.5); c.lineTo(u + r * 0.7, v + r * 0.7); c.lineTo(u - r * 0.5, v + r * 0.8); c.fill(); c.fillStyle = '#8b848033'; c.fillRect(u - r * 0.3, v - r * 0.7, r * 0.7, r * 0.25); }
    c.strokeStyle = '#a87346'; c.lineWidth = 0.1; strich(c, 2.1, 0.5, 1.2, 1.5); c.fillStyle = '#8e9ca0'; c.strokeStyle = RAND; c.lineWidth = 0.05; c.save(); c.translate(1.05, 1.68); c.rotate(0.75); ecke(c, -0.25, -0.2, 0.5, 0.5, 0.1); c.fill(); c.stroke(); c.restore();
  },
  fass(c) { for (const [u, v, f, g] of [[0.55, 0.5, '#3f7f8a', '#2a5962'], [1.45, 0.72, '#c9712f', '#8e4a1c'], [0.62, 1.4, '#8d9a8f', '#5f6b62']]) { c.fillStyle = g; c.strokeStyle = RAND; c.lineWidth = 0.07; ecke(c, u - 0.42, v - 0.3, 0.84, 0.82, 0.3); c.fill(); c.stroke(); c.fillStyle = f; c.beginPath(); c.ellipse(u, v - 0.18, 0.42, 0.32, 0, 0, TAU); c.fill(); c.stroke(); c.strokeStyle = '#0004'; c.lineWidth = 0.04; c.beginPath(); c.ellipse(u, v - 0.18, 0.32, 0.23, 0, 0, TAU); c.stroke(); c.fillStyle = '#0006'; kreis(c, u + 0.14, v - 0.24, 0.06); c.fill(); } },
  kisten(c, w, h) {
    for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) { // gestapelte Getränkekisten mit Flaschenhälsen
      const u = 0.05 + i * 0.96, v = -0.35 + j * 0.9, f = KISTEN[(i * 2 + j + w * h) % 4], unten = j === 2 ? 0.85 : 0.35;
      kasten(c, u, v, 0.92, 0.72 + unten, unten, f, f, 0.07); c.fillStyle = '#0000003a'; c.fillRect(u + 0.02, v + 0.72, 0.88, unten - 0.03); c.fillStyle = '#1a1412aa'; c.fillRect(u + 0.1, v + 0.1, 0.72, 0.52);
      for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { c.fillStyle = zufall(a + i * 9, b + j * 9) < 0.25 ? '#1a1412' : '#3f7f4a'; kreis(c, u + 0.22 + a * 0.24, v + 0.23 + b * 0.26, 0.09); c.fill(); c.fillStyle = '#d9e6b0'; if (zufall(a + i * 9, b + j * 9) >= 0.25) { kreis(c, u + 0.22 + a * 0.24, v + 0.22 + b * 0.26, 0.04); c.fill(); } }
      if (j === 2) { c.fillStyle = '#1a141299'; ecke(c, u + 0.28, v + 0.95, 0.36, 0.16, 0.07); c.fill(); }
    }
  },
  pfandautomat(c, w) {
    kasten(c, 0.05, 0, w - 0.1, 0.96, 0.2, '#e8e4d2', '#b9b39c', 0.1, 0.5); c.fillStyle = '#2f7a55'; c.fillRect(0.1, -0.4, w - 0.2, 0.3); c.fillStyle = '#fff6da'; c.font = `900 0.26px ${SCHRIFT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PFAND ZURÜCK', w / 2, -0.24);
    for (const u of [0.55, 1.5, 2.45]) { c.fillStyle = '#26322e'; c.strokeStyle = RAND; c.lineWidth = 0.06; kreis(c, u, 0.34, 0.25); c.fill(); c.stroke(); c.fillStyle = '#0a1210'; kreis(c, u, 0.36, 0.16); c.fill(); c.fillStyle = '#5fe0ab'; c.fillRect(u - 0.12, 0.64, 0.24, 0.06); }
  },
  palette(c) { kasten(c, 0.05, 0.1, 1.9, 1.8, 0.26, '#a87f4e', '#7d5a32', 0.04); c.strokeStyle = '#5f4322'; c.lineWidth = 0.07; for (let i = 1; i < 5; i++) strich(c, 0.1, 0.1 + i * 0.3, 1.9, 0.1 + i * 0.3); c.fillStyle = '#cfe3e388'; c.strokeStyle = RAND; c.lineWidth = 0.06; ecke(c, 0.35, 0.16, 1.1, 1.16, 0.22); c.fillStyle = '#8fb8b0'; c.fill(); c.stroke(); c.fillStyle = '#d9ece6'; for (let i = 0; i < 9; i++) { ecke(c, 0.45 + i % 3 * 0.32, 0.26 + (i / 3 | 0) * 0.33, 0.24, 0.18, 0.07); c.fill(); } },
  werkbank(c, w, h) {
    kasten(c, 0.05, 0.05, w - 0.1, h - 0.1, 0.5, '#c29a5e', '#7a5527', 0.06); c.strokeStyle = '#8a6632'; c.lineWidth = 0.04; strich(c, 0.1, 0.5, w - 0.1, 0.5); strich(c, 0.1, 0.96, w - 0.1, 0.96); c.fillStyle = '#5b3d1a'; for (let i = 0; i < 3; i++) { ecke(c, 0.3 + i * 1.2, 1.52, 1, 0.3, 0.05); c.fill(); } c.fillStyle = '#d9b46a'; for (let i = 0; i < 3; i++) c.fillRect(0.68 + i * 1.2, 1.63, 0.24, 0.06);
    c.fillStyle = '#4b6f8a'; c.strokeStyle = RAND; c.lineWidth = 0.06; ecke(c, 0.3, 0.3, 0.62, 0.5, 0.08); c.fill(); c.stroke(); c.fillStyle = '#9fb0b8'; c.fillRect(0.36, 0.5, 0.5, 0.1); strich(c, 0.62, 0.8, 0.62, 1.05); // Schraubstock
    c.strokeStyle = '#8a4d2a'; c.lineWidth = 0.09; strich(c, 1.5, 1.1, 2.1, 0.6); c.fillStyle = '#55626a'; c.save(); c.translate(2.14, 0.56); c.rotate(0.9); c.fillRect(-0.24, -0.09, 0.48, 0.18); c.restore();
    c.fillStyle = '#c9ced0'; c.beginPath(); c.moveTo(2.6, 1); c.lineTo(3.5, 0.62); c.lineTo(3.5, 0.95); c.lineTo(2.6, 1.14); c.fill(); c.fillStyle = '#c9542f'; ecke(c, 3.42, 0.5, 0.34, 0.5, 0.1); c.fill();
  },
  motorblock(c, w, h) {
    kasten(c, 0.1, 0, 2.8, 1.92, 0.72, '#7f8a90', '#555f66', 0.14, 0.35); c.strokeStyle = RAND; c.lineWidth = 0.05;
    for (let i = 0; i < 4; i++) { c.fillStyle = '#3a4248'; kreis(c, 0.55 + i * 0.62, 0.34, 0.24); c.fill(); c.stroke(); c.fillStyle = '#c9ced0'; kreis(c, 0.55 + i * 0.62, 0.32, 0.15); c.fill(); } c.fillStyle = '#c9542f'; ecke(c, 0.35, 0.72, 2.3, 0.34, 0.1); c.fill(); c.stroke(); c.fillStyle = '#ffe9b8'; c.font = `900 0.24px ${SCHRIFT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TRECKER 72', 1.5, 0.9);
    c.fillStyle = '#2b3238'; kreis(c, 2.35, 1.52, 0.27); c.fill(); c.stroke(); kreis(c, 1.6, 1.58, 0.17); c.fill(); c.stroke(); c.strokeStyle = '#15191c'; c.lineWidth = 0.06; strich(c, 2.35, 1.25, 1.6, 1.41); strich(c, 2.35, 1.79, 1.6, 1.75); c.strokeStyle = '#3d474d'; for (let i = 0; i < 4; i++) strich(c, 0.3 + i * 0.22, 1.36, 0.3 + i * 0.22, 1.8);
  },
  pult(c) { kasten(c, 0.08, 0.05, 0.84, 0.88, 0.42, '#5d7a80', '#3a5258', 0.08); },
  holz(c, w) { for (let j = 0; j < 2; j++) for (let i = 0; i < 9 - j; i++) { const u = 0.26 + i * 0.43 + j * 0.2, v = 0.7 - j * 0.38; c.fillStyle = '#7a5130'; c.strokeStyle = RAND; c.lineWidth = 0.05; kreis(c, u, v, 0.22); c.fill(); c.stroke(); c.fillStyle = '#dcae6e'; kreis(c, u, v, 0.16); c.fill(); c.strokeStyle = '#a87842'; c.lineWidth = 0.025; kreis(c, u, v, 0.09); c.stroke(); } },
  bank(c, w, h) { kasten(c, 0.18, 0.1, 0.7, h - 0.25, 0.25, '#a87346', '#6d4526', 0.06); c.strokeStyle = '#6d4526'; c.lineWidth = 0.05; strich(c, 0.42, 0.14, 0.42, h - 0.42); strich(c, 0.64, 0.14, 0.64, h - 0.42); c.fillStyle = '#2f8f86'; ecke(c, 0.24, 0.2, 0.56, 0.5, 0.1); c.fill(); },
  geruempel(c) { kasten(c, 0.08, 0.05, 1, 0.9, 0.4, '#c49a5e', '#94703e', 0.04); c.strokeStyle = '#7a5a2c'; c.lineWidth = 0.05; strich(c, 0.1, 0.3, 1.06, 0.3); c.fillStyle = '#1f2224'; c.strokeStyle = RAND; kreis(c, 1.5, 0.54, 0.42); c.fill(); c.stroke(); c.fillStyle = '#8e9ca0'; kreis(c, 1.5, 0.54, 0.22); c.fill(); c.fillStyle = '#4b555a'; for (let i = 0; i < 5; i++) { kreis(c, 1.5 + Math.cos(i * 1.257) * 0.13, 0.54 + Math.sin(i * 1.257) * 0.13, 0.035); c.fill(); } },
};

// ---- Geräte der Stationen: hängen an der Wand, auf einem Pult stehen sie frei ----
const GERAET = {
  kabel(c) { kasten(c, -0.42, -0.34, 0.84, 0.72, 0, '#c8ccc0', '#8e948a', 0.06); c.fillStyle = '#2b3230'; c.fillRect(-0.32, -0.24, 0.64, 0.52); ['#e5483b', '#3f7cf0', '#ffcf5a', '#5fe0ab'].forEach((v, i) => { c.strokeStyle = v; c.lineWidth = 0.055; c.beginPath(); c.moveTo(-0.3, -0.16 + i * 0.12); c.bezierCurveTo(-0.05, -0.16 + i * 0.12, 0, 0.2 - i * 0.12, 0.3, 0.2 - i * 0.12); c.stroke(); }); },
  takt(c) { kasten(c, -0.42, -0.34, 0.84, 0.74, 0, '#47646a', '#2f474c', 0.1); for (const [u, a, f] of [[-0.2, 0.5, '#ffcf5a'], [0.2, 2, '#5fe0ab']]) { c.fillStyle = '#f2e8cf'; c.strokeStyle = RAND; c.lineWidth = 0.05; kreis(c, u, -0.08, 0.16); c.fill(); c.stroke(); c.strokeStyle = '#c9352a'; c.lineWidth = 0.035; strich(c, u, -0.08, u + Math.cos(a) * 0.12, -0.08 - Math.sin(a) * 0.12); c.fillStyle = f; c.fillRect(u - 0.1, 0.2, 0.2, 0.08); } },
  pin(c) { kasten(c, -0.34, -0.38, 0.68, 0.82, 0, '#3a4650', '#262f36', 0.08); c.fillStyle = '#0d3a2c'; c.fillRect(-0.24, -0.29, 0.48, 0.16); c.fillStyle = '#5fe0ab'; for (let i = 0; i < 4; i++) c.fillRect(-0.19 + i * 0.11, -0.23, 0.06, 0.04); c.fillStyle = '#dfe6e6'; for (let i = 0; i < 9; i++) c.fillRect(-0.21 + i % 3 * 0.155, -0.06 + (i / 3 | 0) * 0.15, 0.11, 0.1); c.save(); c.translate(0.36, -0.28); c.rotate(0.25); c.fillStyle = '#ffe27a'; c.fillRect(-0.12, -0.12, 0.24, 0.24); c.restore(); },
  laden(c) { kasten(c, -0.44, -0.36, 0.88, 0.62, 0, '#d7cdb8', '#a89d86', 0.08); c.fillStyle = '#123a3f'; c.fillRect(-0.35, -0.28, 0.7, 0.44); c.strokeStyle = '#5fe0ab'; c.lineWidth = 0.06; strich(c, 0, -0.2, 0, 0.04); strich(c, -0.1, -0.06, 0, 0.05, 0.1, -0.06); c.fillStyle = '#4a4e50'; c.fillRect(-0.3, 0.28, 0.6, 0.12); c.fillStyle = '#ffcf5a'; c.fillRect(0.1, 0.31, 0.12, 0.06); },
  pfand(c) { kasten(c, -0.46, -0.3, 0.92, 0.74, 0, '#3f8f6a', '#2a6248', 0.08); c.fillStyle = '#12261d'; c.beginPath(); c.ellipse(0, -0.02, 0.3, 0.16, 0, 0, TAU); c.fill(); c.strokeStyle = '#d9f0dc'; c.lineWidth = 0.05; c.beginPath(); c.arc(0, 0.28, 0.08, 0.4, 5.4); c.stroke(); },
  muell(c) { kasten(c, -0.42, -0.36, 0.84, 0.8, 0, '#8e9ca0', '#616e72', 0.06); c.fillStyle = '#4b585c'; ecke(c, -0.3, -0.24, 0.6, 0.42, 0.05); c.fill(); c.strokeStyle = RAND; c.lineWidth = 0.04; c.stroke(); c.fillStyle = '#d9dfe0'; c.fillRect(-0.16, -0.2, 0.32, 0.06); c.strokeStyle = '#c9352a'; c.lineWidth = 0.08; strich(c, 0.34, 0.24, 0.5, -0.14); c.fillStyle = '#e5483b'; kreis(c, 0.5, -0.16, 0.08); c.fill(); },
};
function geraet(c, s) {
  const pult = KACHEL[(s.y | 0) * W + (s.x | 0)] === 2;
  if (s.id === 8) return; // der Pfandautomat ist selbst das Gerät
  c.save();
  c.translate(s.x, pult ? Math.floor(s.y) + 0.14 : Math.floor(s.y) - 0.42);
  c.fillStyle = '#0005'; ecke(c, -0.4, -0.28, 0.94, 0.86, 0.1); c.fill();
  GERAET[s.art](c);
  c.restore();
}
function ventil(c, x, y) {
  c.strokeStyle = '#7d4525'; c.lineWidth = 0.22; strich(c, x, y - 1, x, y); c.strokeStyle = '#d98a55'; c.lineWidth = 0.06; strich(c, x - 0.04, y - 1, x - 0.04, y);
  c.strokeStyle = RAND; c.lineWidth = 0.18; kreis(c, x, y - 0.46, 0.3); c.stroke(); c.strokeStyle = '#d23a28'; c.lineWidth = 0.1; c.stroke(); strich(c, x - 0.28, y - 0.46, x + 0.28, y - 0.46); strich(c, x, y - 0.74, x, y - 0.18); c.fillStyle = '#ffcf5a'; kreis(c, x, y - 0.46, 0.08); c.fill();
}
function lukenRahmen(c, l) {
  c.fillStyle = '#0d0b0a44'; c.beginPath(); c.ellipse(l.x, l.y + 0.05, 0.86, 0.66, 0, 0, TAU); c.fill();
  c.fillStyle = '#4d5557'; c.strokeStyle = RAND; c.lineWidth = 0.07; ecke(c, l.x - 0.62, l.y - 0.48, 1.24, 0.96, 0.12); c.fill(); c.stroke();
  c.fillStyle = '#8e9a9c'; for (const [a, b] of [[-0.54, -0.4], [0.47, -0.4], [-0.54, 0.33], [0.47, 0.33]]) { kreis(c, l.x + a + 0.035, l.y + b + 0.035, 0.045); c.fill(); }
  c.fillStyle = '#060505'; ecke(c, l.x - 0.47, l.y - 0.34, 0.94, 0.68, 0.06); c.fill();
}
function lukenDeckel(c, l, auf) { // zwei Flügel klappen zur Seite
  const b = 0.47 * (1 - auf * 0.78);
  for (const s of [-1, 1]) {
    const x = s < 0 ? l.x - 0.47 - auf * 0.1 : l.x + 0.47 + auf * 0.1 - b;
    c.fillStyle = auf > 0.05 ? '#8a6a4c' : '#6e5a48'; c.strokeStyle = RAND; c.lineWidth = 0.05; c.beginPath(); c.rect(x, l.y - 0.34 - auf * 0.08, b, 0.68 + auf * 0.16); c.fill(); c.stroke();
    c.fillStyle = '#937a61'; for (let i = 0; i < 4; i++) c.fillRect(x + b * 0.18, l.y - 0.25 + i * 0.15, b * 0.64, 0.045);
  }
}
function kameraKasten(c, k) {
  const [x, y] = k.wand, a = Math.atan2(k.y - y, k.x - x);
  c.strokeStyle = RAND; c.lineWidth = 0.06; c.fillStyle = '#3b464a'; kreis(c, x, y, 0.16); c.fill(); c.stroke();
  c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = '#d9d4c4'; ecke(c, -0.12, -0.15, 0.56, 0.3, 0.07); c.fill(); c.stroke(); c.fillStyle = '#10191c'; c.fillRect(0.4, -0.11, 0.1, 0.22); c.restore();
}
// Zarge und Schwelle, immer zu sehen
function tuerRahmen(c, t) {
  c.fillStyle = '#4b555a'; c.strokeStyle = '#242c2f'; c.lineWidth = 0.05;
  if (t.w > t.h) { c.fillRect(t.x, t.y + 0.36, t.w, 0.34); strich(c, t.x, t.y + 0.53, t.x + t.w, t.y + 0.53); for (const x of [t.x - 0.16, t.x + t.w - 0.1]) kasten(c, x, t.y - 0.1, 0.26, 1.1, 0.5, '#9a8a6c', '#6d5f48', 0.04); } else { c.fillRect(t.x + 0.33, t.y, 0.34, t.h); strich(c, t.x + 0.5, t.y, t.x + 0.5, t.y + t.h); kasten(c, t.x + 0.12, t.y - 0.75, 0.76, 0.85, 0.5, '#9a8a6c', '#6d5f48', 0.04); kasten(c, t.x + 0.12, t.y + t.h - 0.12, 0.76, 0.4, 0.1, '#9a8a6c', '#6d5f48', 0.04); }
}
function blatt(c, x, y, w, h, v) {
  kasten(c, x, y, w, h, v, '#a0602f', '#7e4922', 0.03);
  c.fillStyle = '#5b3317'; if (w > h) { for (let i = 0.3; i < w; i += 0.3) c.fillRect(x + i, y + h - v + 0.05, 0.03, v - 0.08); c.fillStyle = '#39444a'; c.fillRect(x + 0.04, y + h - v * 0.8, w - 0.08, 0.09); c.fillRect(x + 0.04, y + h - v * 0.32, w - 0.08, 0.09); } else { c.fillStyle = '#39444a'; for (let i = 0.25; i < h - v; i += 0.55) c.fillRect(x + 0.03, y + i, w - 0.06, 0.1); }
}
function tuer(c, t, p) { // p: 0 offen, 1 zu. Zwei Flügel fahren aus den Zargen.
  if (p < 0.01) return;
  if (t.w > t.h) { const l = t.w / 2 * p; blatt(c, t.x, t.y - 0.06, l, 0.98, 0.72); blatt(c, t.x + t.w - l, t.y - 0.06, l, 0.98, 0.72); } else { const l = t.h / 2 * p; blatt(c, t.x + 0.24, t.y, 0.52, l, 0.3); blatt(c, t.x + 0.24, t.y + t.h - l, 0.52, l, 0.3); }
}

// ---- Alles Feste in einen Ausschnitt ----
const imBild = (x0, y0, x1, y1, x, y, w, h) => x < x1 && y < y1 && x + w > x0 && y + h > y0;
const REIHE = [...MOEBEL].sort((a, b) => a.y + a.h - b.y - b.h);
export function malFest(c, x0, y0, x1, y1) {
  pfade();
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'butt';
  // Erdreich und Mauerwerk von oben
  c.fillStyle = '#0d1618'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  flecken(c, x0, y0, x1, y1, '#16232680', 0.5, 0.34, 70);
  c.strokeStyle = '#05090a'; c.lineWidth = 1.35; c.stroke(OFFEN);
  c.strokeStyle = '#57463b'; c.lineWidth = 1.12; c.stroke(OFFEN);
  c.strokeStyle = '#75604f'; c.lineWidth = 0.86; c.stroke(OFFEN);
  c.strokeStyle = '#8b7461'; c.lineWidth = 0.5; c.setLineDash([0.52, 0.045]); c.stroke(OFFEN); c.setLineDash([]);
  c.strokeStyle = '#2a211c'; c.lineWidth = 0.13; c.stroke(OFFEN);
  // Böden
  c.save(); c.clip(BODEN);
  for (const g of GAENGE) if (imBild(x0, y0, x1, y1, ...g)) bodenIn(c, 'gang', g[0], g[1], g[2], g[3], x0, y0, x1, y1);
  for (const r of RAEUME) if (imBild(x0, y0, x1, y1, r.x, r.y, r.w, r.h)) bodenIn(c, r.id, r.x, r.y, r.w, r.h, x0, y0, x1, y1);
  // Lichtkegel
  c.globalCompositeOperation = 'soft-light';
  for (const [x, y, r, f, v] of LICHTER) { if (!imBild(x0, y0, x1, y1, x - r, y - r, 2 * r, 2 * r)) continue; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${f},${Math.min(1, v * 2.4)})`); g.addColorStop(0.5, `rgba(${f},${v})`); g.addColorStop(1, `rgba(${f},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
  c.globalCompositeOperation = 'lighter';
  for (const [x, y, r, f, v] of LICHTER) { if (!imBild(x0, y0, x1, y1, x - r, y - r, 2 * r, 2 * r)) continue; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${f},${v * 0.42})`); g.addColorStop(1, `rgba(${f},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
  c.globalCompositeOperation = 'source-over';
  // Weicher Schatten entlang der Wände
  c.imageSmoothingEnabled = true; c.drawImage(KANTE, 0, 0, W, H);
  c.restore();
  // Wandflächen
  c.save(); c.clip(GESICHT);
  for (let y = Math.floor(y0); y < y1; y++) for (let x = Math.floor(x0); x < x1; x++) if (fels(x, y) && !fels(x, y + 1)) {
    WAND[wandArt(x, y)](c, x, y);
    c.fillStyle = '#0000001f'; c.fillRect(x, y + 0.84, 1, 0.16); c.fillRect(x, y + 0.92, 1, 0.08); c.fillStyle = '#00000030'; c.fillRect(x, y, 1, 0.06);
  }
  c.restore();
  for (const d of DEKO) if (imBild(x0, y0, x1, y1, d[1] - 3, d[2] - 1, d[0] === 'rohr' ? 11 : 6, 3)) AMWAND[d[0]](c, d[1], d[2], d[3]);
  for (const t of TUEREN) if (imBild(x0, y0, x1, y1, t.x - 1, t.y - 1, t.w + 2, t.h + 2)) tuerRahmen(c, t);
  for (const l of LUKEN) if (imBild(x0, y0, x1, y1, l.x - 1, l.y - 1, 2, 2)) { lukenRahmen(c, l); lukenDeckel(c, l, 0); }
  for (const s of STATIONEN) if (KACHEL[(s.y | 0) * W + (s.x | 0)] === 1 && imBild(x0, y0, x1, y1, s.x - 1, s.y - 2, 2, 3)) geraet(c, s);
  for (const m of REIHE) if (imBild(x0, y0, x1, y1, m.x - 1, m.y - 1, m.w + 2, m.h + 2)) { c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip(BODEN); schatten(c, m); c.restore(); }
  for (const m of REIHE) if (imBild(x0, y0, x1, y1, m.x - 1, m.y - 1.5, m.w + 2, m.h + 2.5)) { c.save(); c.translate(m.x, m.y); MAL[m.art](c, m.w, m.h); c.restore(); }
  for (const s of STATIONEN) if (KACHEL[(s.y | 0) * W + (s.x | 0)] !== 1 && imBild(x0, y0, x1, y1, s.x - 1, s.y - 2, 2, 3)) geraet(c, s);
  ventil(c, REPARATUR.heizung[1].x, 29); ventil(c, REPARATUR.heizung[0].x, 36.95);
  for (const k of KAMERAS) if (imBild(x0, y0, x1, y1, k.wand[0] - 1, k.wand[1] - 1, 2, 2)) kameraKasten(c, k);
  c.restore();
}
function bodenIn(c, id, x, y, w, h, x0, y0, x1, y1) {
  const a = Math.max(x, x0 - 0.1), b = Math.max(y, y0 - 0.1), e = Math.min(x + w, x1 + 0.1), f = Math.min(y + h, y1 + 0.1);
  if (e <= a || f <= b) return;
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); MUSTER[id](c, a, b, e, f); c.restore();
}

// Kleines fertiges Leuchtbild, je Farbe einmal
function schein(farbe) {
  const b = document.createElement('canvas'), c = b.getContext('2d'); b.width = b.height = 96;
  const g = c.createRadialGradient(48, 48, 0, 48, 48, 48); g.addColorStop(0, `rgba(${farbe},.85)`); g.addColorStop(0.35, `rgba(${farbe},.38)`); g.addColorStop(1, `rgba(${farbe},0)`);
  c.fillStyle = g; c.fillRect(0, 0, 96, 96);
  return b;
}

export function createKulisse(app) {
  const { game, bus } = app;
  const platten = new Map(), frei = [], stand = new Float32Array(TUEREN.length), gezeigt = new Uint8Array(TUEREN.length), knarrt = new Float32Array(TUEREN.length), offen = new Float32Array(LUKEN.length), klappt = new Float32Array(LUKEN.length);
  const gelb = schein('255,207,90'), rot = schein('255,92,62'), gruen = schein('95,224,171'), feuer = schein('255,140,50');
  const naechste = new Uint8Array(STATIONEN.length);
  let fein = 0, bild = 0, glocke = 0, grob = null;

  // Der ganze Keller einmal klein: liegt darunter, falls eine Platte noch fehlt
  function vorschau() { grob = document.createElement('canvas'); grob.width = W * 14; grob.height = H * 14; const c = grob.getContext('2d', { alpha: false }); c.setTransform(14, 0, 0, 14, 0, 0); malFest(c, 0, 0, W, H); }
  function platte(i, j) {
    const k = j * 64 + i;
    let p = platten.get(k);
    if (p) { p.bild = bild; return p; }
    if (platten.size >= VORRAT) { // die am längsten nicht gebrauchte weicht
      let alt = -1, wert = bild;
      for (const [n, q] of platten) if (q.bild < wert) { wert = q.bild; alt = n; }
      if (alt >= 0) { frei.push(platten.get(alt).cv); platten.delete(alt); }
    }
    const cv = frei.pop() ?? document.createElement('canvas'), g = PLATTE * fein + 2;
    if (cv.width !== g) cv.width = cv.height = g;
    const c = cv.getContext('2d', { alpha: false }), e = 1 / fein;
    c.setTransform(fein, 0, 0, fein, 1 - i * PLATTE * fein, 1 - j * PLATTE * fein);
    malFest(c, i * PLATTE - e, j * PLATTE - e, (i + 1) * PLATTE + e, (j + 1) * PLATTE + e);
    platten.set(k, p = { cv, bild });
    return p;
  }
  function grund(c, s) {
    const f = Math.min(FEINST, Math.max(16, Math.round(app.buehne.kamera.zoom * (app.buehne.ratio ?? 1))));
    bild++;
    const erste = !fein;
    if (f !== fein) { fein = f; platten.clear(); frei.length = 0; }
    if (!grob) vorschau();
    const i0 = Math.max(0, Math.floor(s[0] / PLATTE)), j0 = Math.max(0, Math.floor(s[1] / PLATTE)), i1 = Math.min(Math.ceil(W / PLATTE) - 1, Math.floor(s[2] / PLATTE)), j1 = Math.min(Math.ceil(H / PLATTE) - 1, Math.floor(s[3] / PLATTE));
    let darf = erste ? 99 : 1;
    c.imageSmoothingEnabled = true;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (!platten.has(j * 64 + i) && darf-- <= 0) { const x = i * PLATTE, y = j * PLATTE, w = Math.min(PLATTE, W - x), h = Math.min(PLATTE, H - y); c.drawImage(grob, x * 14, y * 14, w * 14, h * 14, x, y, w, h); continue; }
      const e = 1 / fein;
      c.drawImage(platte(i, j).cv, i * PLATTE - e, j * PLATTE - e, PLATTE + 2 * e, PLATTE + 2 * e);
    }
    // In ruhigen Bildern die Nachbarn vorbereiten, damit beim Laufen nichts nachlädt
    if (darf > 0 && (bild & 3) === 0) for (let j = Math.max(0, j0 - 1); j <= Math.min(Math.ceil(H / PLATTE) - 1, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(Math.ceil(W / PLATTE) - 1, i1 + 1); i++) if (!platten.has(j * 64 + i)) { if ((i1 - i0 + 3) * (j1 - j0 + 3) <= VORRAT) platte(i, j); return; }
  }
  const drin = (s, x, y, r) => x + r > s[0] && y + r > s[1] && x - r < s[2] && y - r < s[3];
  const leuchte = (c, b, x, y, r, v) => { c.globalAlpha = v; c.drawImage(b, x - r, y - r, r * 2, r * 2); };
  // Türen zeigt das Bild so, wie man sie zuletzt gesehen hat. Ein Blick auf die Kacheln davor oder dahinter genügt.
  function sehe(t) {
    const m = game.leute.get(game.nr);
    if (!app.licht?.an || !m) return true;
    const x = t.x + t.w / 2, y = t.y + t.h / 2, q = t.w > t.h;
    if (Math.hypot(m.x - x, m.y - y) > app.licht.weite + 1) return false;
    for (let i = -1; i < 2; i++) for (let s = -1; s < 2; s += 2) if (freieSicht(m.x, m.y, q ? x + i : x + s * 0.75, q ? y + s * 0.75 : y + i, game.zu)) return true;
    return false;
  }
  function geraete(c, s, t) {
    const ruhig = app.calm, an = game.sab?.art !== 'strom';
    for (const m of MOEBEL) {
      if (!drin(s, m.x + m.w / 2, m.y + m.h / 2, 3)) continue;
      const x = m.x, y = m.y;
      if (m.art === 'serverschrank' && an) for (let i = 0; i < 20; i++) { const z = ruhig ? i * 0.37 % 1 : zufall(i, Math.floor(t * (2 + i % 3)), m.id); if (z < 0.35) continue; c.globalAlpha = 1; c.fillStyle = z < 0.75 ? '#5fe0ab' : z < 0.92 ? '#ffcf5a' : '#5ab4ff'; if (i < 10) c.fillRect(x + 0.24 + (i & 1) * 0.44, y + 0.3 + (i >> 1) * 0.56, 0.07, 0.05); else c.fillRect(x + 0.2 + (i - 10) % 5 * 0.13, y + 3.19 + (i > 14) * 0.38, 0.06, 0.05); } else if (m.art === 'monitore' && an) {
        for (let i = 0; i < 3; i++) { const u = x + 0.24 + i * 0.93, v = y - 0.54; c.globalAlpha = 1; c.fillStyle = '#1f6b55'; c.fillRect(u + 0.03, v + 0.03, 0.6, 0.44); c.fillStyle = '#9ff0cc'; for (let j = 0; j < 4; j++) c.fillRect(u + 0.08, v + 0.08 + j * 0.095, 0.16 + zufall(i, j + (ruhig ? 0 : Math.floor(t * 1.5))) * 0.3, 0.035); }
        leuchte(c, gruen, x + 1.5, y + 0.3, 2, 0.28);
      } else if (m.art === 'tv' && an) { // ein Hüpfspiel läuft in Dauerschleife
        const u = x + 1.05, v = y - 0.63, z = ruhig ? 0 : t, hue = Math.abs(Math.sin(z * 2.6)) * 0.3;
        c.globalAlpha = 1; c.fillStyle = '#2b7f9a'; c.fillRect(u, v, 1.9, 0.82); c.fillStyle = '#ffcf5a'; c.fillRect(u + 1.5, v + 0.1, 0.18, 0.18); c.fillStyle = '#2f9a5f'; c.fillRect(u, v + 0.64, 1.9, 0.18); c.fillStyle = '#7a4426'; for (let i = 0; i < 3; i++) { const q = 1.75 - (z * 0.7 + i * 0.68) % 1.85; if (q > 0) c.fillRect(u + q, v + 0.5, Math.min(0.13, 1.9 - q), 0.14); } c.fillStyle = '#e5483b'; c.fillRect(u + 0.34, v + 0.44 - hue, 0.15, 0.2);
        leuchte(c, feuer, x + 2, y + 1, 2.4, 0.16 + (ruhig ? 0 : Math.sin(t * 7) * 0.02));
      } else if (m.art === 'automat' && an) leuchte(c, gelb, x + 0.8, y + 2.6, 1.5, 0.3);
      else if (m.art === 'ventilator') {
        c.globalAlpha = 1; c.save(); c.translate(x + 1, y + 0.66); c.rotate(ruhig || !an ? 0.4 : t * 5); c.fillStyle = '#9fb3a9';
        for (let i = 0; i < 5; i++) { c.rotate(TAU / 5); c.beginPath(); c.ellipse(0.38, 0.06, 0.32, 0.14, 0.3, 0, TAU); c.fill(); } c.fillStyle = '#4b5f56'; kreis(c, 0, 0, 0.14); c.fill(); c.restore();
        c.strokeStyle = '#26322e'; c.lineWidth = 0.035; for (const r of [0.3, 0.55]) { kreis(c, x + 1, y + 0.66, r); c.stroke(); }
      } else if (m.art === 'kessel') {
        const w = ruhig ? 0.7 : 0.62 + Math.sin(t * 9) * 0.07 + Math.sin(t * 23) * 0.05;
        c.globalAlpha = 1; c.fillStyle = '#ff7a2a'; for (let i = 0; i < 5; i++) { const h = 0.24 + (ruhig ? i % 2 * 0.12 : Math.abs(Math.sin(t * 6 + i * 1.7)) * 0.3); c.fillStyle = i & 1 ? '#ffcf5a' : '#ff7a2a'; c.beginPath(); c.moveTo(x + 1.52 + i * 0.19, y + 2.52); c.lineTo(x + 1.62 + i * 0.19, y + 2.54 - h); c.lineTo(x + 1.74 + i * 0.19, y + 2.52); c.fill(); }
        c.fillStyle = '#26221f'; for (let i = 0; i < 4; i++) c.fillRect(x + 1.66 + i * 0.22, y + 1.9, 0.045, 0.66);
        leuchte(c, feuer, x + 2, y + 3, 2.6, w * 0.75);
      }
    }
    c.globalAlpha = 1;
  }
  function malGlocke(c, t) {
    const x = TISCH.x, y = TISCH.y - 0.35, laut = game.phase === 'alarm' && game.sitzung?.grund === 'glocke';
    glocke = naeher(glocke, laut && !app.calm ? 1 : 0, 6, 0.016);
    c.fillStyle = '#0004'; c.beginPath(); c.ellipse(x + 0.08, y + 0.42, 0.62, 0.26, 0, 0, TAU); c.fill();
    c.fillStyle = '#5b381f'; c.strokeStyle = RAND; c.lineWidth = 0.06; c.beginPath(); c.ellipse(x, y + 0.34, 0.58, 0.24, 0, 0, TAU); c.fill(); c.stroke();
    c.save(); c.translate(x, y - 0.3); c.rotate(Math.sin(t * 26) * 0.28 * glocke);
    c.fillStyle = '#e0a63a'; c.lineWidth = 0.07; c.beginPath(); c.moveTo(-0.5, 0.58); c.quadraticCurveTo(-0.34, 0.42, -0.33, 0.1); c.quadraticCurveTo(-0.3, -0.26, 0, -0.27); c.quadraticCurveTo(0.3, -0.26, 0.33, 0.1); c.quadraticCurveTo(0.34, 0.42, 0.5, 0.58); c.quadraticCurveTo(0, 0.74, -0.5, 0.58); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#ffe49a'; c.beginPath(); c.ellipse(-0.13, 0.08, 0.06, 0.22, 0.12, 0, TAU); c.fill(); c.strokeStyle = '#a06f1e'; c.lineWidth = 0.04; c.beginPath(); c.moveTo(-0.37, 0.4); c.quadraticCurveTo(0, 0.53, 0.37, 0.4); c.stroke();
    c.strokeStyle = RAND; c.lineWidth = 0.05; c.fillStyle = '#b5402c'; kreis(c, 0, -0.33, 0.1); c.fill(); c.stroke(); c.restore();
  }
  function malTueren(c, x0, y0, x1, y1) { for (const t of TUEREN) if (stand[t.id] > 0.01 && imBild(x0, y0, x1, y1, t.x, t.y, t.w, t.h)) tuer(c, t, stand[t.id]); }
  // Was die eigene Figur angeht: nächste Aufgaben, kaputte Geräte, Ziele in der Luke
  function hinweise(c, s, t) {
    const g = game.ich, p = app.calm ? 0.5 : (Math.sin(t * 3.4) + 1) / 2;
    if (game.phase !== 'spiel' || !g) return;
    naechste.fill(0);
    for (const a of g.aufgaben ?? []) if (!a.fertig) naechste[AUFGABEN[a.id].orte[a.i]] = 1;
    for (const o of STATIONEN) if (naechste[o.id] && drin(s, o.x, o.y, 2)) {
      const y = geraetY(o);
      leuchte(c, gelb, o.x, y + 0.1, 1.25, 0.5 + p * 0.35);
      c.globalAlpha = 1; c.strokeStyle = '#ffcf5a'; c.lineWidth = 0.07 + p * 0.03; ecke(c, o.x - (o.id === 8 ? 1.5 : 0.52), y - 0.46, o.id === 8 ? 3 : 1.04, 1, 0.14); c.stroke();
      pfeil(c, o.x, y - 0.74 - p * 0.12, '#ffcf5a');
    }
    if (game.sab) { const l = REPARATUR[game.sab.art]; for (let i = 0; i < l.length; i++) if (!game.sab.ok[i] && drin(s, l[i].x, l[i].y, 2)) { leuchte(c, rot, l[i].x, l[i].y - 0.6, 1.5, 0.55 + p * 0.4); c.globalAlpha = 1; pfeil(c, l[i].x, l[i].y - 1.5 - p * 0.14, '#ff6a4d'); } }
    c.globalAlpha = 1;
    if (g.luke === null || g.luke === undefined) return;
    const hier = LUKEN[g.luke];
    for (const l of LUKEN) if (hier && l !== hier && l.netz === hier.netz) { // Pfeile am Boden zu den anderen Luken
      c.save(); c.translate(hier.x, hier.y); c.rotate(Math.atan2(l.y - hier.y, l.x - hier.x)); c.translate(1.25 + p * 0.12, 0); c.fillStyle = '#ffcf5a'; c.strokeStyle = RAND; c.lineWidth = 0.07; c.beginPath(); c.moveTo(0.36, 0); c.lineTo(-0.16, -0.27); c.lineTo(-0.04, 0); c.lineTo(-0.16, 0.27); c.closePath(); c.fill(); c.stroke(); c.restore();
    }
  }
  const geraetY = o => KACHEL[(o.y | 0) * W + (o.x | 0)] === 2 ? Math.floor(o.y) + 0.14 : o.id === 8 ? 40.2 : Math.floor(o.y) - 0.42;
  function pfeil(c, x, y, f) { c.fillStyle = f; c.strokeStyle = RAND; c.lineWidth = 0.07; c.beginPath(); c.moveTo(x, y + 0.18); c.lineTo(x - 0.2, y - 0.14); c.lineTo(x + 0.2, y - 0.14); c.closePath(); c.fill(); c.stroke(); }

  const weg = [
    bus.on('spuk', e => { if (TUEREN[e.tuer]) knarrt[e.tuer] = 1.6; }), // die Flügel schieben sich ein Stück vor und zurück
    bus.on('luke', e => { if (LUKEN[e.id]) klappt[e.id] = 0.55; }),
    bus.on('stand', () => { for (const t of TUEREN) { gezeigt[t.id] = +game.zu.has(t.id); stand[t.id] = gezeigt[t.id]; } }),
  ];
  return {
    malBoden: malFest, malTueren,
    update(dt) {
      for (const t of TUEREN) {
        const soll = +game.zu.has(t.id);
        if (gezeigt[t.id] !== soll && sehe(t)) gezeigt[t.id] = soll;
        knarrt[t.id] = Math.max(0, knarrt[t.id] - dt);
        const k = knarrt[t.id];
        stand[t.id] = k > 0 && !gezeigt[t.id] && stand[t.id] < 0.6 ? Math.sin(k / 1.6 * Math.PI) * 0.42 + (app.calm ? 0 : Math.sin(k * 30) * 0.03 * k) : klemm(stand[t.id] + (gezeigt[t.id] ? dt : -dt) * 5, 0, 1);
        if (stand[t.id] < 0) stand[t.id] = 0;
      }
      for (let i = 0; i < LUKEN.length; i++) { klappt[i] = Math.max(0, klappt[i] - dt); offen[i] = naeher(offen[i], klappt[i] > 0 || game.ich?.luke === i ? 1 : 0, 14, dt); }
    },
    draw(c) {
      const s = app.buehne.sicht, t = game.zeit;
      grund(c, s);
      geraete(c, s, t);
      for (const l of LUKEN) if (offen[l.id] > 0.01 && drin(s, l.x, l.y, 1)) { c.fillStyle = '#060505'; c.fillRect(l.x - 0.47, l.y - 0.34, 0.94, 0.68); lukenDeckel(c, l, offen[l.id]); }
      malTueren(c, s[0], s[1], s[2], s[3]);
      if (drin(s, TISCH.x, TISCH.y, 1)) malGlocke(c, t);
      for (const k of KAMERAS) if (game.kameraAn && drin(s, k.wand[0], k.wand[1], 1)) { leuchte(c, rot, k.wand[0], k.wand[1], 0.55, app.calm || t % 1 < 0.6 ? 0.95 : 0.35); c.globalAlpha = 1; c.fillStyle = '#ff5340'; kreis(c, k.wand[0], k.wand[1], 0.08); c.fill(); }
      hinweise(c, s, t);
      c.globalAlpha = 1;
    },
    dispose() { weg.forEach(f => f()); for (const p of platten.values()) p.cv.width = 0; platten.clear(); if (grob) grob.width = 0; },
  };
}
