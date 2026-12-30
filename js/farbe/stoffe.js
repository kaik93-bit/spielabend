// Keller-Farbchaos: gemalte Stoffe. stoff(name) liefert ein geteiltes MeshStandardMaterial, alle Bilder entstehen per Canvas.
// UV-Einheit ist Meter (map.repeat = 1 / Kachelgröße). Fester Zufall: der Keller sieht bei allen gleich aus.
import * as THREE from 'three';

export function zufall(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const FONT = '"Arial Black", Impact, "Segoe UI", sans-serif';
const sheet = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d'); };
const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

// Weiche, kachelbare Wolken: kleines Zufallsbild groß gezogen
function clouds(g, rnd, n, alpha, dark = 0, light = 255) {
  const s = g.canvas.width, m = sheet(n + 2), d = m.createImageData(n + 2, n + 2), v = Array.from({ length: n * n }, rnd);
  for (let y = 0; y < n + 2; y++) for (let x = 0; x < n + 2; x++) {
    const k = v[(y + n - 1) % n * n + (x + n - 1) % n], i = (y * (n + 2) + x) * 4;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = k < 0.5 ? dark : light; d.data[i + 3] = Math.abs(k - 0.5) * 2 * alpha * 255;
  }
  m.putImageData(d, 0, 0);
  g.imageSmoothingQuality = 'high';
  g.drawImage(m.canvas, 0.5, 0.5, n + 1, n + 1, -s / n / 2, -s / n / 2, s + s / n, s + s / n);
}
function specks(g, rnd, n, max, dark, light) {
  const s = g.canvas.width;
  for (let i = 0; i < n; i++) { g.fillStyle = rnd() < 0.5 ? dark : light; const r = 0.4 + rnd() * max; g.fillRect(rnd() * s, rnd() * s, r, r); }
}
function crack(gs, rnd, x, y, len, a) { // läuft in alle Bilder zugleich
  let w = 2.2;
  while (len > 0) {
    const l = 5 + rnd() * 14, nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l;
    for (const [g, c] of gs) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); }
    if (rnd() < 0.08) crack(gs, rnd, nx, ny, len * 0.4, a + (rnd() < 0.5 ? 0.9 : -0.9));
    x = nx; y = ny; len -= l; a += (rnd() - 0.5) * 0.9; w = Math.max(0.7, w * 0.98);
  }
}
const fill = (g, c) => { g.fillStyle = c; g.fillRect(0, 0, g.canvas.width, g.canvas.height); };

// ---- Bilder: (Farbbild, Höhenbild, Zufall, Kantenlänge) ----
const PAINT = {
  beton(g, h, rnd, s) {
    fill(g, '#96938c'); fill(h, '#808080');
    clouds(g, rnd, 5, 0.12, 40, 235); clouds(g, rnd, 17, 0.12, 30, 230); clouds(g, rnd, 70, 0.14); clouds(g, rnd, 160, 0.12); clouds(h, rnd, 90, 0.2);
    specks(g, rnd, 9000, 1.6, grey(40, 0.22), grey(245, 0.2)); specks(h, rnd, 5000, 2, grey(40, 0.4), grey(230, 0.25));
    for (let i = 0; i < 9; i++) { // Ölflecken und Ränder von Pfützen
      const x = s * (0.15 + rnd() * 0.7), y = s * (0.15 + rnd() * 0.7), r = 14 + rnd() * 46, q = g.createRadialGradient(x, y, 0, x, y, r);
      const ring = rnd() < 0.5;
      q.addColorStop(0, `rgba(38,34,30,${ring ? 0.04 : 0.3})`); q.addColorStop(0.75, `rgba(38,34,30,${ring ? 0.1 : 0.16})`); q.addColorStop(0.92, 'rgba(38,34,30,.2)'); q.addColorStop(1, 'rgba(38,34,30,0)');
      g.fillStyle = q; g.save(); g.translate(x, y); g.scale(1, 0.6 + rnd() * 0.5); g.translate(-x, -y); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore();
    }
    for (let i = 0; i < 6; i++) crack([[g, 'rgba(30,27,25,.6)'], [h, '#202020']], rnd, s * (0.1 + rnd() * 0.8), s * (0.1 + rnd() * 0.8), 130 + rnd() * 260, rnd() * 7);
    for (const k of [0, 0.5]) { // Dehnfugen alle 2 m
      for (const [q, c, l] of [[g, 'rgba(30,28,26,.75)', 'rgba(235,230,220,.28)'], [h, '#101010', '#909090']]) {
        q.fillStyle = l; q.fillRect(0, s * k + 5, s, 2); q.fillRect(s * k + 5, 0, 2, s);
        q.fillStyle = c; q.fillRect(0, s * k, s, 5); q.fillRect(s * k, 0, 5, s);
      }
    }
  },
  sichtbeton(g, h, rnd, s) {
    fill(g, '#a3a099'); fill(h, '#808080');
    clouds(g, rnd, 4, 0.18, 40, 235); clouds(g, rnd, 24, 0.12); clouds(h, rnd, 30, 0.2);
    for (let i = 0; i < 8; i++) { const y = i * s / 8; g.fillStyle = grey(rnd() < 0.5 ? 20 : 240, 0.05 + rnd() * 0.05); g.fillRect(0, y, s, s / 8); g.fillStyle = 'rgba(40,38,35,.4)'; g.fillRect(0, y, s, 1.5); h.fillStyle = '#5a5a5a'; h.fillRect(0, y, s, 2); } // Schalbretter
    for (let i = 0; i < 90; i++) { const x = rnd() * s, y = rnd() * s, r = 1 + rnd() * 3; g.fillStyle = 'rgba(45,42,40,.45)'; h.fillStyle = '#383838'; for (const q of [g, h]) { q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); } }
    specks(g, rnd, 3000, 1.4, grey(40, 0.2), grey(245, 0.18));
  },
  putz(g, h, rnd, s) {
    fill(g, '#c9c2b4'); fill(h, '#808080');
    clouds(g, rnd, 3, 0.16, 60, 250); clouds(g, rnd, 9, 0.12, 50, 250); clouds(h, rnd, 70, 0.4); clouds(h, rnd, 24, 0.25);
    specks(g, rnd, 5000, 1.8, grey(60, 0.14), grey(255, 0.2)); specks(h, rnd, 6000, 2.6, grey(50, 0.3), grey(230, 0.3));
    for (let i = 0; i < 7; i++) { // Wasserläufer
      const x = rnd() * s, y = rnd() * s * 0.4, w = 8 + rnd() * 30, l = s * (0.2 + rnd() * 0.4), q = g.createLinearGradient(0, y, 0, y + l);
      q.addColorStop(0, 'rgba(90,72,50,0)'); q.addColorStop(0.2, 'rgba(90,72,50,.2)'); q.addColorStop(1, 'rgba(90,72,50,0)'); g.fillStyle = q; g.fillRect(x, y, w, l);
    }
    for (let i = 0; i < 4; i++) crack([[g, 'rgba(70,60,50,.55)'], [h, '#303030']], rnd, s * (0.1 + rnd() * 0.8), s * rnd(), 90 + rnd() * 200, 1 + rnd());
  },
  ziegel(g, h, rnd, s) { // 2 m Kachel: 8 Steine breit, 24 Lagen
    fill(g, '#8b847a'); fill(h, '#404040'); clouds(g, rnd, 30, 0.2);
    const w = s / 8, r = s / 24;
    for (let y = 0; y < 24; y++) for (let x = 0; x <= 8; x++) {
      if (x === 8 && !(y % 2)) continue;
      const px = (x - (y % 2) / 2) * w, no = zufall(y * 31 + (x % 8) * 7 + 5), k = no(), hue = 10 + no() * 12, l = 32 + no() * 16;
      g.fillStyle = k < 0.07 ? `hsl(${hue},14%,${l - 6}%)` : `hsl(${hue},${34 + no() * 16}%,${l}%)`;
      const box = [px + 3 + no() * 1.5, y * r + 3 + no(), w - 6.5, r - 6.5];
      g.beginPath(); g.roundRect(...box, 3); g.fill();
      g.fillStyle = grey(255, 0.09); g.fillRect(box[0] + 2, box[1], box[2] - 4, 2); g.fillStyle = grey(0, 0.18); g.fillRect(box[0] + 2, box[1] + box[3] - 2, box[2] - 4, 2);
      h.fillStyle = grey(170 + no() * 50 | 0); h.beginPath(); h.roundRect(...box, 4); h.fill();
    }
    clouds(g, rnd, 5, 0.16, 20, 220); clouds(g, rnd, 90, 0.12); clouds(h, rnd, 110, 0.25);
    specks(g, rnd, 7000, 2, grey(20, 0.2), 'rgba(240,215,190,.16)');
  },
  wellpappe(g, h, rnd, s) {
    fill(g, '#b98a56'); fill(h, '#808080');
    clouds(g, rnd, 4, 0.12, 60, 250); clouds(g, rnd, 40, 0.06);
    for (let x = 0; x < s; x += 4) { g.fillStyle = 'rgba(80,48,18,.13)'; g.fillRect(x, 0, 1.6, s); g.fillStyle = 'rgba(255,225,175,.09)'; g.fillRect(x + 2, 0, 1.4, s); h.fillStyle = '#6a6a6a'; h.fillRect(x, 0, 1.6, s); }
    for (let i = 0; i < 1500; i++) { g.strokeStyle = rnd() < 0.5 ? 'rgba(70,42,18,.25)' : 'rgba(255,230,185,.2)'; g.lineWidth = 0.7; const x = rnd() * s, y = rnd() * s, a = rnd() * 7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); g.stroke(); }
    for (let i = 0; i < 5; i++) { const y = rnd() * s; g.fillStyle = 'rgba(70,42,18,.16)'; g.fillRect(0, y, s, 1.5); } // Knicke
  },
  holz(g, h, rnd, s) { // Maserung läuft entlang u
    fill(g, '#b58a58'); fill(h, '#909090'); clouds(g, rnd, 4, 0.14, 60, 240);
    const knots = Array.from({ length: 5 }, () => [rnd() * s, rnd() * s, 5 + rnd() * 9]);
    for (let y = -4; y < s + 4; y += 2.4 + rnd() * 3) {
      const dark = rnd(), wave = rnd() * 7, f = 1 + (rnd() * 2 | 0);
      for (const [q, c] of [[g, `rgba(${dark < 0.75 ? '84,50,22' : '240,200,145'},${0.12 + rnd() * 0.3})`], [h, grey(70, 0.35)]]) {
        q.strokeStyle = c; q.lineWidth = 0.7 + dark * 1.4; q.beginPath();
        for (let x = 0; x <= s; x += 16) {
          let d = Math.sin(x / s * Math.PI * 2 * f + wave) * 5;
          for (const [kx, ky, kr] of knots) { const e = Math.exp(-(((x - kx) / (kr * 4)) ** 2) - ((y - ky) / (kr * 2.2)) ** 2); d += Math.sign(y - ky) * e * kr * 1.7; }
          x ? q.lineTo(x, y + d) : q.moveTo(x, y + d);
        }
        q.stroke();
      }
    }
    for (const [x, y, r] of knots) { const q = g.createRadialGradient(x, y, 0, x, y, r * 1.5); q.addColorStop(0, 'rgba(48,24,8,.95)'); q.addColorStop(0.5, 'rgba(80,44,18,.7)'); q.addColorStop(1, 'rgba(100,60,28,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(x, y, r * 1.8, r * 1.1, 0, 0, 7); g.fill(); }
    specks(g, rnd, 900, 1.6, 'rgba(50,28,10,.35)', 'rgba(255,225,180,.18)');
  },
  polster(g, h, rnd, s) { // Köper, hell: Farbe kommt aus der Geometrie
    fill(g, '#cfcac2'); fill(h, '#404040');
    const n = 64, c = s / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const up = (x + y) % 4 < 2, l = (up ? 214 : 176) + rnd() * 34 | 0;
      g.fillStyle = grey(l); g.fillRect(x * c, y * c, c - 1, c - 1); h.fillStyle = grey(up ? 215 : 130); h.beginPath(); h.roundRect(x * c, y * c, c - 1, c - 1, 2); h.fill();
    }
    clouds(g, rnd, 6, 0.13); clouds(g, rnd, 30, 0.08);
  },
  teppich(g, h, rnd, s) { // Perser im Zockerkeller, liegt genau einmal auf dem Teppich
    fill(g, '#5b1f2a'); fill(h, '#707070');
    const ring = (m, c, l) => { g.strokeStyle = c; g.lineWidth = l; g.strokeRect(m, m, s - 2 * m, s - 2 * m); };
    ring(10, '#d9b36a', 7); ring(30, '#1c2c46', 24); ring(48, '#d9b36a', 4);
    for (let i = 0; i < 22; i++) for (const [x, y] of [[i, 0], [i, 1], [0, i], [1, i]]) { const px = y < 2 && x === i ? 30 + i * (s - 60) / 21 : x ? s - 30 : 30, py = y < 2 && x === i ? (y ? s - 30 : 30) : 30 + i * (s - 60) / 21; g.fillStyle = i % 2 ? '#e0703a' : '#e8d9b0'; g.save(); g.translate(px, py); g.rotate(Math.PI / 4); g.fillRect(-5, -5, 10, 10); g.restore(); }
    g.save(); g.translate(s / 2, s / 2);
    for (const [r, c] of [[180, '#1c2c46'], [168, '#d9b36a'], [160, '#7c2a33'], [118, '#1f5a55'], [108, '#e8d9b0'], [100, '#5b1f2a'], [52, '#d9b36a'], [44, '#1c2c46'], [18, '#e0703a']]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 32; i++) { const a = i / 32 * Math.PI * 2, q = r * (i % 2 ? 0.86 : 1); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); }
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillStyle = '#d9b36a'; g.beginPath(); g.ellipse(0, -138, 8, 16, 0, 0, 7); g.fill(); }
    g.restore();
    for (let i = 0; i < 42; i++) { const x = 66 + rnd() * (s - 132), y = 66 + rnd() * (s - 132); if (Math.hypot(x - s / 2, y - s / 2) < 195) continue; g.fillStyle = ['#d9b36a', '#1f5a55', '#e0703a'][i % 3]; g.beginPath(); g.arc(x, y, 5, 0, 7); g.arc(x + 9, y + 5, 3, 0, 7); g.fill(); }
    for (let i = 0; i < 16000; i++) { g.fillStyle = grey(rnd() < 0.5 ? 0 : 255, 0.1); g.fillRect(rnd() * s, rnd() * s, 1.2, 3); h.fillStyle = grey(rnd() * 255 | 0, 0.5); h.fillRect(rnd() * s, rnd() * s, 1.5, 3); }
    clouds(g, rnd, 7, 0.14);
  },
  metall(g, h, rnd, s) { // gebürstet entlang u
    fill(g, '#a9adb2'); fill(h, '#808080');
    for (let i = 0; i < 2600; i++) { const y = rnd() * s, x = rnd() * s, l = 60 + rnd() * 300, c = grey(rnd() < 0.5 ? 60 : 250, 0.05 + rnd() * 0.12); g.fillStyle = c; h.fillStyle = c; for (const q of [g, h]) { q.fillRect(x, y, l, 1); q.fillRect(x - s, y, l, 1); } }
    clouds(g, rnd, 5, 0.12);
    for (let i = 0; i < 14; i++) { const x = rnd() * s, y = rnd() * s, r = 4 + rnd() * 16, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(120,66,34,.35)'); q.addColorStop(1, 'rgba(120,66,34,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  },
  lack(g, h, rnd, s) { // hell, mit Kratzern und Macken
    fill(g, '#dcdcda'); fill(h, '#909090'); clouds(g, rnd, 5, 0.09); clouds(h, rnd, 90, 0.12);
    for (let i = 0; i < 60; i++) { const x = rnd() * s, y = rnd() * s, a = rnd() * 7, l = 6 + rnd() * 40; for (const [q, c] of [[g, rnd() < 0.6 ? grey(255, 0.35) : grey(30, 0.3)], [h, '#505050']]) { q.strokeStyle = c; q.lineWidth = 0.8; q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); q.stroke(); } }
    for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(60,50,45,.5)'; g.beginPath(); g.arc(rnd() * s, rnd() * s, 0.8 + rnd() * 2, 0, 7); g.fill(); }
  },
  gummi(g, h, rnd, s) {
    fill(g, '#3a3b3f'); fill(h, '#505050'); clouds(g, rnd, 12, 0.14);
    const n = 16, c = s / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const px = (x + 0.5) * c, py = (y + 0.5) * c; g.fillStyle = grey(85); h.fillStyle = grey(220); for (const q of [g, h]) { q.beginPath(); q.arc(px, py, c * 0.27, 0, 7); q.fill(); } }
    specks(g, rnd, 1500, 1.5, grey(10, 0.3), grey(200, 0.14));
  },
  kunststoff(g, h, rnd, s) {
    fill(g, '#d8d8d8'); fill(h, '#808080'); clouds(g, rnd, 6, 0.08); clouds(h, rnd, 120, 0.4); specks(g, rnd, 1600, 1.4, grey(40, 0.14), grey(255, 0.2));
  },
  klebeband(g, h, rnd, s) {
    fill(g, '#cfa364'); fill(h, '#808080');
    for (let i = 0; i < 40; i++) { const x = rnd() * s; g.fillStyle = grey(rnd() < 0.5 ? 255 : 60, 0.1); g.fillRect(x, 0, 1 + rnd() * 5, s); h.fillStyle = grey(rnd() * 255 | 0, 0.4); h.fillRect(x, 0, 2, s); }
  },
};
// Bild, Kachel in m, Kante in px, Rauheit, Metall, Höhe
const LIST = {
  beton: [4, 1024, 0.86, 0, 2.2], sichtbeton: [2.4, 512, 0.88, 0, 2.5], putz: [3, 512, 0.93, 0, 2.5], ziegel: [2, 1024, 0.9, 0, 4],
  wellpappe: [0.8, 512, 0.88, 0, 1], holz: [1.2, 512, 0.68, 0, 1.4], polster: [0.42, 512, 0.96, 0, 2], teppich: [1, 512, 1, 0, 2],
  metall: [0.9, 512, 0.42, 0.65, 0.5], lack: [0.9, 512, 0.36, 0.1, 0.5], gummi: [0.4, 256, 0.82, 0, 2], kunststoff: [0.6, 256, 0.5, 0, 0.4], klebeband: [0.4, 256, 0.3, 0, 0.6],
};
const GLOW = { neonorange: '#ff5c0c', neongruen: '#3dff6a', neoncyan: '#1ee0ff', birne: '#ffffff', licht: '#ffe9c8' };

// ---- Bilderbogen: Aufdrucke, Poster, Geräte. Rechteck [x, y, Breite, Höhe] in px von 1024 ----
export const BILD = {
  zerbrechlich: [0, 0, 256, 128], pfeile: [256, 0, 128, 128], kram: [384, 0, 256, 128], weihnachten: [640, 0, 256, 128], glas: [896, 0, 128, 128],
  kabel: [0, 128, 256, 128], umzug: [256, 128, 256, 128], stapeln: [512, 128, 256, 128], griff: [768, 128, 128, 64], gitter: [768, 192, 128, 64], herz: [896, 128, 128, 128],
  lan: [0, 256, 208, 304], chaos: [208, 256, 208, 304], wlan: [416, 256, 208, 304], regeln: [624, 256, 208, 304], tuer: [832, 256, 192, 384],
  dart: [0, 560, 256, 256], feld: [256, 560, 416, 240], wasch: [672, 640, 192, 270], flaschen: [864, 640, 160, 160], magnete: [864, 800, 160, 224],
  lochwand: [256, 800, 416, 224], fracht: [0, 816, 256, 208], pult: [672, 910, 192, 114], punkt: [672, 560, 160, 80],
};
export const SCHIRM = { automat1: [0, 0, 192, 224], automat2: [192, 0, 192, 224], kopf1: [0, 224, 256, 64], kopf2: [256, 224, 256, 64], tv: [0, 288, 320, 192], fenster: [320, 288, 192, 128], exit: [384, 0, 128, 64], rot: [384, 64, 128, 64] };

function text(g, t, x, y, px, c, { font = FONT, rot = 0, max, align = 'center' } = {}) { g.save(); g.translate(x, y); g.rotate(rot); g.font = `${px}px ${font}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, 0, 0, max); g.restore(); }
function each(g, rects, name, fn) { const [x, y, w, h] = rects[name]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); }
function drop(g, x, y, r, c, rnd) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + rnd() * 0.4, l = r * (1 + rnd() * 0.8), q = r * (0.08 + rnd() * 0.16); g.lineWidth = q * 1.4; g.strokeStyle = c; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); g.beginPath(); g.arc(x + Math.cos(a) * l, y + Math.sin(a) * l, q, 0, 7); g.fill(); } }

function drawSigns(g) {
  const rnd = zufall(77), ink = 'rgba(48,28,14,.88)', red = 'rgba(176,32,24,.92)', on = (n, f) => each(g, BILD, n, f);
  on('zerbrechlich', (w, h) => { g.strokeStyle = red; g.lineWidth = 7; g.strokeRect(8, 16, w - 16, h - 32); text(g, 'ZERBRECHLICH', w / 2, 52, 30, red, { max: w - 36 }); text(g, 'nicht werfen!', w / 2, 88, 21, red, { max: w - 50 }); });
  on('pfeile', (w, h) => { g.fillStyle = ink; for (const x of [34, 94]) { g.beginPath(); g.moveTo(x, 14); g.lineTo(x + 24, 48); g.lineTo(x + 9, 48); g.lineTo(x + 9, 98); g.lineTo(x - 9, 98); g.lineTo(x - 9, 48); g.lineTo(x - 24, 48); g.fill(); } g.fillRect(8, 106, w - 16, 7); });
  const pen = (n, a, b, c = '#1b1b24') => on(n, (w, h) => { const f = { font: '"Segoe Print", "Comic Sans MS", cursive', max: w - 20 }; text(g, a, w / 2, h * 0.4, 42, c, { ...f, rot: -0.04 }); text(g, b, w / 2, h * 0.76, 22, c, { ...f, rot: -0.02 }); });
  pen('kram', 'Kellerkram', '(nie wieder öffnen)'); pen('weihnachten', 'Weihnachten', 'Lichterketten, verknotet', '#8c1717'); pen('kabel', 'Kabel', 'braucht man noch!');
  on('umzug', (w, h) => { text(g, 'UMZUG', w / 2, 46, 48, 'rgba(24,60,120,.9)', { max: w - 20 }); g.fillStyle = 'rgba(24,60,120,.9)'; g.fillRect(16, 76, w - 32, 5); text(g, 'KELLERKINDER & CO.', w / 2, 100, 17, 'rgba(24,60,120,.9)', { max: w - 30 }); });
  on('stapeln', (w, h) => { g.fillStyle = 'rgba(224,150,20,.95)'; g.fillRect(6, 22, w - 12, h - 44); text(g, 'NICHT STAPELN', w / 2, h / 2, 27, '#221a10', { max: w - 34 }); });
  on('glas', w => { g.strokeStyle = g.fillStyle = ink; g.lineWidth = 7; g.strokeRect(6, 6, w - 12, w - 12); g.beginPath(); g.moveTo(40, 24); g.lineTo(88, 24); g.quadraticCurveTo(88, 66, 68, 68); g.lineTo(68, 92); g.lineTo(84, 104); g.lineTo(44, 104); g.lineTo(60, 92); g.lineTo(60, 68); g.quadraticCurveTo(40, 66, 40, 24); g.fill(); });
  on('griff', (w, h) => { g.fillStyle = '#1c120a'; g.beginPath(); g.roundRect(14, 14, w - 28, h - 28, 18); g.fill(); g.strokeStyle = 'rgba(255,225,180,.35)'; g.lineWidth = 3; g.stroke(); });
  on('gitter', (w, h) => { g.fillStyle = '#0c0d10'; g.fillRect(0, 0, w, h); for (let y = 4; y < h; y += 10) { g.fillStyle = '#6d7278'; g.fillRect(0, y, w, 4); } });
  on('herz', () => { drop(g, 64, 64, 26, '#ff3fa4', rnd); });
  const poster = (n, bg, f) => on(n, (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, bg[0]); q.addColorStop(1, bg[1]); g.fillStyle = q; g.fillRect(3, 3, w - 6, h - 6); f(w, h); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2; g.strokeRect(9, 9, w - 18, h - 18); for (const [x, y] of [[0, 0], [w - 34, 0], [0, h - 16], [w - 34, h - 16]]) { g.fillStyle = 'rgba(232,220,170,.75)'; g.fillRect(x, y, 34, 16); } });
  poster('lan', ['#1a1147', '#c2286b'], (w, h) => { for (let i = 0; i < 9; i++) { g.strokeStyle = 'rgba(30,232,255,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2 + (i - 4) * 12, 190); g.lineTo(w / 2 + (i - 4) * 60, h); g.stroke(); g.beginPath(); g.moveTo(0, 190 + i * i * 1.8); g.lineTo(w, 190 + i * i * 1.8); g.stroke(); } g.fillStyle = '#ffc93d'; g.beginPath(); g.arc(w / 2, 150, 46, Math.PI, 0); g.fill(); g.fillRect(w / 2 - 46, 150, 92, 36); text(g, 'LAN', w / 2, 62, 58, '#fff'); text(g, 'PARTY', w / 2, 210, 42, '#1ee8ff', { max: w - 36 }); text(g, 'jeden Freitag im Keller', w / 2, 272, 15, '#fff', { max: w - 36 }); });
  poster('chaos', ['#f3efe4', '#ddd6c4'], (w, h) => { drop(g, 72, 104, 34, '#ff7a1a', rnd); drop(g, 142, 142, 30, '#1ee8ff', rnd); drop(g, 88, 186, 28, '#4dcf5e', rnd); text(g, 'FARB', w / 2, 44, 46, '#16161c'); text(g, 'CHAOS', w / 2, 246, 46, '#16161c', { max: w - 32 }); text(g, '90 Sekunden. Kein Erbarmen.', w / 2, 280, 13, '#16161c', { max: w - 36 }); });
  poster('wlan', ['#0f2f3a', '#071319'], (w, h) => { g.strokeStyle = '#4dff5e'; g.lineCap = 'round'; for (const r of [28, 54, 80]) { g.lineWidth = 14; g.beginPath(); g.arc(w / 2, 172, r, -2.35, -0.8); g.stroke(); } g.fillStyle = '#4dff5e'; g.beginPath(); g.arc(w / 2, 172, 11, 0, 7); g.fill(); g.strokeStyle = '#ff3b3b'; g.lineWidth = 13; g.beginPath(); g.moveTo(40, 196); g.lineTo(w - 40, 76); g.stroke(); text(g, 'KEIN EMPFANG', w / 2, 232, 24, '#fff', { max: w - 34 }); text(g, 'Redet halt miteinander', w / 2, 266, 15, '#b9e9c1', { max: w - 36 }); });
  poster('regeln', ['#e8b53a', '#d38b1e'], (w, h) => { text(g, 'KELLERREGELN', w / 2, 40, 25, '#1d150a', { max: w - 32 }); ['1. Schuhe aus', '2. Licht aus', '3. Farbe marsch', '4. Pizza teilen', '5. Mama nicht', '    wecken'].forEach((t, i) => text(g, t, 24, 90 + i * 34, 20, '#1d150a', { align: 'left', max: w - 44 })); });
  on('tuer', (w, h) => { g.fillStyle = '#55636b'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2b343a'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10); g.lineWidth = 3; for (const y of [30, 210]) { g.strokeStyle = 'rgba(20,26,30,.7)'; g.strokeRect(30, y, w - 60, 146); g.strokeStyle = 'rgba(255,255,255,.13)'; g.strokeRect(33, y + 3, w - 60, 146); } g.fillStyle = '#c9ccd0'; g.beginPath(); g.roundRect(w - 32, 188, 16, 34, 5); g.fill(); g.fillRect(w - 52, 200, 34, 7); g.fillStyle = 'rgba(224,170,30,.95)'; g.beginPath(); g.moveTo(w / 2, 62); g.lineTo(w / 2 + 34, 122); g.lineTo(w / 2 - 34, 122); g.fill(); text(g, '!', w / 2, 104, 34, '#1d150a'); for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(120,70,40,.3)'; g.fillRect(rnd() * w, h - rnd() * rnd() * 160, 2 + rnd() * 8, 2 + rnd() * 5); } });
  on('dart', w => { const c = w / 2, seg = (r0, r1, a, col) => { g.fillStyle = col; g.beginPath(); g.arc(c, c, r1, a, a + Math.PI / 10); g.arc(c, c, r0, a + Math.PI / 10, a, true); g.fill(); }; g.fillStyle = '#14100e'; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill(); [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5].forEach((n, i) => { const a = -Math.PI / 2 - Math.PI / 20 + i * Math.PI / 10, m = a + Math.PI / 20, k = i % 2; seg(10, 96, a, k ? '#e9dcb8' : '#1d1a18'); seg(56, 63, a, k ? '#1e8a4a' : '#c42a2a'); seg(90, 97, a, k ? '#1e8a4a' : '#c42a2a'); text(g, String(n), c + Math.cos(m) * 111, c + Math.sin(m) * 111, 17, '#f1ead8'); }); g.fillStyle = '#1e8a4a'; g.beginPath(); g.arc(c, c, 12, 0, 7); g.fill(); g.fillStyle = '#c42a2a'; g.beginPath(); g.arc(c, c, 6, 0, 7); g.fill(); });
  on('feld', (w, h) => { g.fillStyle = '#1f7a3c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i += 2) { g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(i * w / 8, 0, w / 8, h); } g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20); g.beginPath(); g.moveTo(w / 2, 10); g.lineTo(w / 2, h - 10); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 34, 0, 7); g.stroke(); g.strokeRect(10, h / 2 - 46, 52, 92); g.strokeRect(w - 62, h / 2 - 46, 52, 92); [1, 2, 3, 5, 5, 3, 2, 1].forEach((n, i) => { const x = 30 + i * (w - 60) / 7, own = [1, 1, 0, 1, 0, 1, 0, 0][i]; g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x + 3, 0, 5, h); g.fillStyle = '#d5d9dd'; g.fillRect(x - 3, 0, 6, h); for (let k = 0; k < n; k++) { const y = h * (k + 1) / (n + 1); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - 5, y - 8, 17, 22); g.fillStyle = own ? '#ff7a1a' : '#2f6bff'; g.beginPath(); g.roundRect(x - 8, y - 11, 16, 22, 5); g.fill(); g.fillStyle = '#f0c9a0'; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); } }); g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2 + 40, h / 2 + 26, 6, 0, 7); g.fill(); });
  on('wasch', (w, h) => { g.fillStyle = '#c3c8cc'; g.fillRect(0, 0, w, 48); g.fillStyle = '#eef0f1'; g.fillRect(8, 8, 56, 32); g.fillStyle = '#20252a'; g.beginPath(); g.arc(94, 24, 14, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(92, 10, 4, 12); g.fillStyle = '#0c1713'; g.fillRect(120, 10, 60, 28); text(g, '1:33', 150, 25, 20, '#4dff5e', { font: 'Consolas, monospace' }); const x = w / 2, y = 162; g.fillStyle = '#80868c'; g.beginPath(); g.arc(x, y, 76, 0, 7); g.fill(); const q = g.createRadialGradient(x - 20, y - 26, 4, x, y, 60); q.addColorStop(0, '#6d93a6'); q.addColorStop(0.5, '#22343e'); q.addColorStop(1, '#0a1014'); g.fillStyle = q; g.beginPath(); g.arc(x, y, 58, 0, 7); g.fill(); for (const [c, dx, dy, r] of [['#b04a5a', -20, 26, 22], ['#4a78b0', 14, 32, 24], ['#d7c25a', 28, 12, 13]]) { g.globalAlpha = 0.65; g.fillStyle = c; g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); } g.globalAlpha = 1; g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 46, 3.5, 4.5); g.stroke(); });
  on('flaschen', w => { g.fillStyle = '#15110e'; g.fillRect(0, 0, w, w); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const px = 20 + x * 40, py = 20 + y * 40; g.fillStyle = '#3a2614'; g.beginPath(); g.arc(px, py, 16, 0, 7); g.fill(); g.fillStyle = (x * 3 + y) % 5 ? '#c9a13c' : '#b8342c'; g.beginPath(); g.arc(px, py, 9, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.arc(px - 3, py - 3, 2.5, 0, 7); g.fill(); } });
  on('magnete', (w, h) => { g.fillStyle = '#fff6c9'; g.save(); g.translate(20, 26); g.rotate(-0.06); g.fillRect(0, 0, 66, 72); text(g, 'Pizza', 33, 24, 16, '#26324a', { font: 'cursive' }); text(g, 'holen!', 33, 46, 16, '#26324a', { font: 'cursive' }); g.restore(); g.fillStyle = '#f2f2f2'; g.fillRect(92, 60, 54, 70); g.fillStyle = '#3d7bff'; g.fillRect(97, 65, 44, 42); g.fillStyle = '#ffcf40'; g.beginPath(); g.arc(119, 88, 10, 0, 7); g.fill(); [['#ff7a1a', 52, 24], ['#4dcf5e', 118, 56], ['#ff3fa4', 40, 150], ['#1ec0e8', 92, 176]].forEach(([c, x, y]) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }); text(g, 'KELLER', 80, 200, 26, '#d0342c', { max: 130 }); });
  on('lochwand', (w, h) => { g.fillStyle = '#4b5a63'; g.fillRect(0, 0, w, h); g.fillStyle = '#1e262b'; for (let y = 10; y < h; y += 16) for (let x = 10; x < w; x += 16) g.fillRect(x, y, 4, 4); const st = '#c7ccd1'; g.fillStyle = st; g.fillRect(40, 60, 10, 104); g.fillStyle = '#ff7a1a'; g.beginPath(); g.roundRect(36, 116, 18, 70, 6); g.fill(); g.fillStyle = '#8a5a2c'; g.fillRect(92, 50, 13, 140); g.fillStyle = st; g.fillRect(70, 36, 58, 26); g.fillStyle = st; g.beginPath(); g.moveTo(160, 60); g.lineTo(290, 86); g.lineTo(160, 104); g.fill(); g.fillStyle = '#c42a2a'; g.beginPath(); g.roundRect(146, 52, 34, 60, 10); g.fill(); g.strokeStyle = st; g.lineWidth = 11; g.beginPath(); g.arc(326, 66, 17, 0.9, 5.4); g.stroke(); g.fillStyle = st; g.fillRect(320, 82, 12, 100); g.strokeStyle = '#ffcf40'; g.lineWidth = 9; g.beginPath(); g.arc(226, 160, 26, 0, 7); g.stroke(); g.fillStyle = '#4dcf5e'; g.beginPath(); g.roundRect(366, 40, 26, 130, 6); g.fill(); g.fillStyle = '#ffec8a'; g.fillRect(372, 60, 14, 22); });
  on('fracht', (w, h) => { text(g, 'FARBE', w / 2, 56, 62, 'rgba(28,22,16,.82)', { font: 'Impact, "Arial Narrow", sans-serif' }); text(g, '24 x 500 KUGELN', w / 2, 108, 26, 'rgba(28,22,16,.82)', { font: 'Impact, sans-serif' }); g.fillStyle = 'rgba(28,22,16,.82)'; g.fillRect(20, 130, w - 40, 6); text(g, 'KELLER 3 / LINKS', w / 2, 160, 24, 'rgba(28,22,16,.82)', { font: 'Impact, sans-serif' }); });
  on('pult', (w, h) => { g.fillStyle = '#17171d'; g.fillRect(0, 0, w, h); g.fillStyle = '#33343c'; g.beginPath(); g.arc(46, 58, 24, 0, 7); g.fill(); g.fillStyle = '#ff3b3b'; g.beginPath(); g.arc(46, 56, 15, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(41, 50, 4, 0, 7); g.fill(); [['#ffe02e', 92, 50], ['#4dff5e', 124, 42], ['#1ee8ff', 156, 40], ['#ff7a1a', 96, 82], ['#ff3fa4', 128, 74], ['#f4f6ff', 160, 72]].forEach(([c, x, y]) => { g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, 14, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); }); });
  on('punkt', (w, h) => { g.fillStyle = '#e0a51a'; g.fillRect(0, 0, w, h); g.fillStyle = '#17150f'; for (let x = -h; x < w; x += 40) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.lineTo(x + h + 20, 0); g.lineTo(x + 20, h); g.fill(); } });
}
function drawScreens(g) {
  const on = (n, f) => each(g, SCHIRM, n, f), rnd = zufall(5), scan = (w, h) => { g.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1.6); };
  fill(g, '#000');
  on('automat1', (w, h) => { g.fillStyle = '#070b1e'; g.fillRect(0, 0, w, h); const alien = ['0100010', '1111111', '1011101', '1111111', '0101010']; ['#4dff5e', '#ff3fa4', '#1ee8ff'].forEach((c, r) => { for (let i = 0; i < 5; i++) alien.forEach((l, y) => [...l].forEach((q, x) => { if (q === '1') { g.fillStyle = c; g.fillRect(16 + i * 33 + x * 3.4, 40 + r * 30 + y * 3.6, 3.4, 3.6); } })); }); g.fillStyle = '#ff7a1a'; g.fillRect(84, 196, 26, 8); g.fillRect(94, 188, 6, 8); g.fillStyle = '#fff'; g.fillRect(96, 150, 3, 14); text(g, '33 330', w / 2, 20, 18, '#ffe02e', { font: 'Consolas, monospace' }); scan(w, h); });
  on('automat2', (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#2b0a55'); q.addColorStop(0.55, '#d43a7c'); q.addColorStop(0.56, '#150a30'); q.addColorStop(1, '#2a1260'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd23d'; g.beginPath(); g.arc(w / 2, 124, 34, Math.PI, 0); g.fill(); g.fillStyle = '#30303c'; g.beginPath(); g.moveTo(88, 125); g.lineTo(104, 125); g.lineTo(178, h); g.lineTo(14, h); g.fill(); g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) g.fillRect(96 - i, 130 + i * i * 5, 1 + i * 2, 6 + i * 3); g.fillStyle = '#ff3b3b'; g.beginPath(); g.roundRect(76, 176, 42, 24, 5); g.fill(); g.fillStyle = '#ffe02e'; g.fillRect(80, 186, 9, 6); g.fillRect(105, 186, 9, 6); text(g, 'KELLER-GP', w / 2, 24, 22, '#fff', { max: w - 20 }); scan(w, h); });
  const head = (n, a, b, t) => on(n, (w, h) => { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, w, h); text(g, t, w / 2, h / 2 + 2, 34, '#fff', { max: w - 24 }); });
  head('kopf1', '#0c7a4c', '#1ee8ff', 'INVASION'); head('kopf2', '#c2286b', '#ff7a1a', 'KELLER-GP');
  on('tv', (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#123a6b'); q.addColorStop(1, '#0a7a62'); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { g.fillStyle = `hsla(${rnd() * 360},85%,60%,.75)`; const r = 5 + rnd() * 16; g.beginPath(); g.arc(rnd() * w, 60 + rnd() * h * 0.6, r, 0, 7); g.fill(); } g.fillStyle = 'rgba(4,8,16,.55)'; g.fillRect(40, 56, w - 80, 84); text(g, 'SPIELER 1', w / 2, 82, 30, '#fff'); text(g, 'START DRÜCKEN', w / 2, 116, 19, '#ffe02e'); scan(w, h); });
  on('fenster', (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#5f8fd0'); q.addColorStop(1, '#24406e'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#e8f1ff'; g.beginPath(); g.arc(138, 36, 15, 0, 7); g.fill(); g.fillStyle = '#0c1626'; for (let i = 0; i < 46; i++) { const x = rnd() * w, t = 20 + rnd() * 44; g.beginPath(); g.moveTo(x - 3, h); g.lineTo(x + (rnd() - 0.5) * 18, h - t); g.lineTo(x + 3, h); g.fill(); } g.fillStyle = '#10161f'; g.fillRect(0, 0, w, 7); g.fillRect(0, h - 7, w, 7); for (let i = 0; i <= 4; i++) g.fillRect(i * (w - 7) / 4, 0, 7, h); });
  on('exit', (w, h) => { g.fillStyle = '#067a3c'; g.fillRect(0, 0, w, h); text(g, 'AUSGANG', w / 2, h / 2 + 2, 24, '#eafff0', { max: w - 16 }); });
  on('rot', (w, h) => { g.fillStyle = '#ff4326'; g.fillRect(0, 0, w, h); });
}

let made = new Map(), junk = [];
const texture = (g, size, color) => { const t = new THREE.CanvasTexture(g.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (size) t.repeat.set(1 / size, 1 / size); if (color) t.colorSpace = THREE.SRGBColorSpace; junk.push(t); return t; };
// Namen: beton sichtbeton putz ziegel wellpappe holz polster teppich metall lack gummi kunststoff klebeband,
// neonorange neongruen neoncyan birne licht, schild (Bilderbogen BILD), schirm (leuchtende Bilder SCHIRM), schein (weicher Lichtfleck)
export function stoff(name) {
  let m = made.get(name);
  if (m) return m;
  if (LIST[name]) {
    const [size, px, rough, metal, bump] = LIST[name], g = sheet(px), h = sheet(px);
    PAINT[name](g, h, zufall(name.length * 977 + name.charCodeAt(0) * 31 + name.charCodeAt(1)), px);
    const high = texture(h, size);
    m = new THREE.MeshStandardMaterial({ map: texture(g, size, true), bumpMap: high, bumpScale: bump, roughness: rough, metalness: metal, envMapIntensity: 1 });
    if (name === 'metall' || name === 'gummi') m.roughnessMap = high, m.roughness = Math.min(1, rough * 1.7);
  } else if (GLOW[name]) m = new THREE.MeshStandardMaterial({ color: '#111111', emissive: GLOW[name], emissiveIntensity: name === 'licht' ? 1.5 : 1.7, roughness: 0.4 });
  else if (name === 'schild') { const g = sheet(1024); drawSigns(g); m = new THREE.MeshStandardMaterial({ map: texture(g, 0, true), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, roughness: 0.62 }); }
  else if (name === 'schirm') { const g = sheet(512); drawScreens(g); const t = texture(g, 0, true); m = new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 1.25, roughness: 0.25 }); }
  else if (name === 'schein') { const g = sheet(128), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); [[0, 1], [0.15, 0.62], [0.4, 0.2], [0.7, 0.045], [1, 0]].forEach(([k, a]) => q.addColorStop(k, grey(a * 255 | 0))); g.fillStyle = q; g.fillRect(0, 0, 128, 128); m = new THREE.MeshBasicMaterial({ map: texture(g, 0, true), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false }); }
  else throw new Error('Stoff fehlt: ' + name);
  m.name = name;
  made.set(name, m);
  return m;
}
export function freeStoffe() {
  for (const m of made.values()) m.dispose();
  for (const t of junk) t.dispose();
  made = new Map(); junk = [];
}
