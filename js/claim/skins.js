// Keller-Claim: Skins (Farben, Köpfe, Spuren, Flächen-Muster) und der Speicher dazu. Vertrag: docs/claim.md
// Lädt auch ohne Browser: Leinwände entstehen erst beim ersten Zeichnen.
import { R, klemm } from './basis.js';

export const SKINS = [
  ['neon', 'Neon-Orange'], ['toxic', 'Toxic-Green'], ['wolf', 'Cyber-Wolf'], ['pirat', 'Piraten-Flagge'],
  ['dose', 'Energy-Dose'], ['galaxie', 'Galaxie'], ['schach', 'Schachbrett'], ['lava', 'Lava'],
  ['geist', 'Pixel-Geist'], ['frosch', 'Kellerfrosch'], ['robo', 'Rostbot'], ['gold', 'Gold-Krone'],
].map(([id, name]) => ({
  id, name, frei: id !== 'gold',
  bedingung: id === 'gold' ? `${R.goldAnteil} % Fläche oder ${R.goldKills} Kills in einem Leben` : '',
}));
export const VARIANTEN = 4;

// Eine Zeile je Skin, eine Farbe je Variante. Die 48 Farben halten in OKLab Abstand zueinander.
const FARBEN = [
  '#ff8f1f #fc36bd #5a51fc #2de199', '#8ee81f #c62dcf #abbd1b #51fcd8', '#1fd0e8 #99e1f3 #fc6375 #7587d8',
  '#cc1745 #00a290 #3675b4 #bd7524', '#2f7bff #c60987 #2dcf09 #fcba72', '#9446e8 #0099c6 #f3007e #2d7e75',
  '#e6ecf2 #ab5a5a #7eabfc #87ab7e', '#ee4a12 #fc00fc #098700 #b47efc', '#ff86d0 #cfb4fc #bdfc90 #fce1a2',
  '#17b866 #bd90c6 #7e9012 #bdcf90', '#7f9bb0 #cf9087 #9963ab #876c24', '#ffd21f #fcb4bd #cf63a2 #fc6cfc',
].map(z => z.split(' '));

const nr = (v, n) => (Number.isInteger(v) && v >= 0 && v < n ? v : 0);
const mische = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const WEISS = '#ffffff', NACHT = '#0a1418';
const LOOKS = [];
export function look(skin, variante) {
  const s = nr(skin, SKINS.length), v = nr(variante, VARIANTEN);
  return LOOKS[s * VARIANTEN + v] ??= Object.freeze({
    farbe: FARBEN[s][v], hell: mische(FARBEN[s][v], WEISS, 0.5), dunkel: mische(FARBEN[s][v], NACHT, 0.48), spur: mische(FARBEN[s][v], WEISS, 0.22),
  });
}

// ---------- Zeichenhelfer ----------
const TAU = Math.PI * 2;
function leinwand(n) { const e = document.createElement('canvas'); e.width = e.height = n; return e; }
const zufall = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function kreis(g, x, y, r, farbe) { g.fillStyle = farbe; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function oval(g, x, y, rx, ry, farbe, dreh = 0) { g.fillStyle = farbe; g.beginPath(); g.ellipse(x, y, rx, ry, dreh, 0, TAU); g.fill(); }
function ring(g, x, y, r, farbe, breite) { g.strokeStyle = farbe; g.lineWidth = breite; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); }
function weg(g, p, zu) { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); if (zu) g.closePath(); }
function form(g, p, farbe, rand, breite = 0.09) {
  weg(g, p, true);
  if (rand) { g.strokeStyle = rand; g.lineWidth = breite * 2; g.lineJoin = 'round'; g.stroke(); }
  g.fillStyle = farbe; g.fill();
}
function linie(g, p, farbe, breite) { weg(g, p); g.strokeStyle = farbe; g.lineWidth = breite; g.lineCap = g.lineJoin = 'round'; g.stroke(); }
function verlauf(g, x, y, r, stufen) {
  const v = g.createRadialGradient(x, y, 0, x, y, r);
  stufen.forEach(([o, f]) => v.addColorStop(o, f));
  return v;
}
const glut = (g, x, y, r, farbe) => kreis(g, x, y, r, verlauf(g, x, y, r, [[0, farbe + 'cc'], [0.45, farbe + '55'], [1, farbe + '00']]));
// Runder Grundkopf mit dunklem Rand
function ball(g, l, farbe = l.farbe, r = 1) { kreis(g, 0, 0, r + 0.1, mische(l.dunkel, NACHT, 0.45)); kreis(g, 0, 0, r, farbe); }
// Augenpaar in Laufrichtung (+x), zu = geblinzelt
function augen(g, zu, x = 0.48, y = 0.36, r = 0.25) {
  for (const s of [-1, 1]) auge(g, zu, x, s * y, r);
}
function auge(g, zu, x, y, r) {
  if (zu) { linie(g, [x, y - r, x + r * 0.45, y, x, y + r], NACHT, 0.1); return; }
  kreis(g, x, y, r + 0.06, NACHT); kreis(g, x, y, r, WEISS);
  kreis(g, x + r * 0.34, y, r * 0.6, NACHT); kreis(g, x + r * 0.2, y - r * 0.24, r * 0.22, WEISS);
}

// ---------- Köpfe: Einheitskreis, Blick nach rechts ----------
const KOEPFE = [
  function neon(g, l, zu) {
    ball(g, l);
    ring(g, 0, 0, 0.74, l.hell, 0.09);
    linie(g, [-0.72, 0, 0.1, 0], l.hell, 0.16);
    augen(g, zu, 0.46, 0.34, 0.26);
    linie(g, [0.82, -0.17, 0.9, 0, 0.82, 0.17], NACHT, 0.08);
    linie(g, [-0.05, -1, -0.16, -0.5, -0.16, 0.5, -0.05, 1], '#1c2b31', 0.2); // Kopfhörer
    for (const s of [-1, 1]) {
      oval(g, -0.05, s * 1.04, 0.42, 0.25, NACHT); oval(g, -0.05, s * 1.06, 0.34, 0.18, '#31464e');
      linie(g, [-0.25, s * 1.08, 0.15, s * 1.08], l.hell, 0.09);
    }
  },
  function toxic(g, l, zu) {
    const blob = (r, farbe) => {
      g.fillStyle = farbe; g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const a = i / 60 * TAU, k = r * (1 + 0.07 * Math.sin(a * 7) + 0.22 * Math.max(0, -Math.cos(a)) ** 6);
        g.lineTo(Math.cos(a) * k, Math.sin(a) * k);
      }
      g.fill();
    };
    blob(1.12, mische(l.dunkel, NACHT, 0.4)); blob(1.01, l.farbe);
    kreis(g, -1.34, 0.34, 0.13, l.farbe); kreis(g, -1.25, -0.42, 0.08, l.farbe);
    for (const [x, y, r] of [[-0.5, -0.38, 0.22], [-0.62, 0.3, 0.15], [-0.1, 0.55, 0.12], [-0.05, -0.05, 0.09]]) {
      kreis(g, x, y, r, l.dunkel); kreis(g, x + 0.03, y + 0.03, r * 0.72, l.hell);
    }
    auge(g, zu, 0.46, -0.34, 0.34); auge(g, zu, 0.54, 0.42, 0.2);
    linie(g, [0.84, -0.04, 0.76, 0.12, 0.88, 0.2], NACHT, 0.08);
  },
  function wolf(g, l, zu) {
    const fell = mische(l.farbe, '#56687c', 0.38), rand = mische(fell, NACHT, 0.72), hell = mische(fell, WEISS, 0.7);
    for (const s of [-1, 1]) form(g, [0.34, s * 0.78, 0.02, s * 1.2, -0.12, s * 0.9, -0.42, s * 1.12, -0.5, s * 0.72], fell, rand); // Backenfell
    ball(g, l, fell, 0.94);
    form(g, [0.02, -0.86, 0.6, -0.72, 1.0, -0.3, 0.55, -0.12, 0.2, -0.3], hell);   // helle Wangen
    form(g, [0.02, 0.86, 0.6, 0.72, 1.0, 0.3, 0.55, 0.12, 0.2, 0.3], hell);
    g.fillStyle = hell; g.strokeStyle = rand; g.lineWidth = 0.1;                    // Schnauze
    g.beginPath(); g.moveTo(0.62, -0.38); g.quadraticCurveTo(1.34, -0.3, 1.4, 0); g.quadraticCurveTo(1.34, 0.3, 0.62, 0.38); g.stroke(); g.fill();
    form(g, [-0.55, 0, 0.1, -0.26, 1.06, -0.08, 1.06, 0.08, 0.1, 0.26], mische(fell, NACHT, 0.28));
    oval(g, 1.24, 0, 0.17, 0.22, NACHT); kreis(g, 1.27, -0.07, 0.045, '#ffffffb0');
    for (const s of [-1, 1]) { // spitze Ohren obendrauf
      form(g, [-0.02, s * 0.6, -1.24, s * 1.22, -0.68, s * 0.22], fell, rand, 0.1);
      form(g, [-0.26, s * 0.58, -0.98, s * 0.95, -0.65, s * 0.36], mische(l.farbe, WEISS, 0.15));
      form(g, [-0.42, s * 0.56, -0.8, s * 0.76, -0.63, s * 0.46], mische(l.dunkel, NACHT, 0.4));
      linie(g, [-0.3, s * 0.14, 0.02, s * 0.3, 0.02, s * 0.5], l.hell, 0.06); // Leiterbahn
      kreis(g, -0.3, s * 0.14, 0.07, l.hell);
      if (zu) { linie(g, [0.4, s * 0.6, 0.68, s * 0.3], l.hell, 0.1); continue; }
      glut(g, 0.54, s * 0.45, 0.34, '#ffe14a');
      form(g, [0.34, s * 0.65, 0.52, s * 0.33, 0.76, s * 0.27, 0.69, s * 0.52, 0.5, s * 0.64], '#ffe95a', NACHT, 0.055);
      oval(g, 0.58, s * 0.44, 0.1, 0.045, NACHT, -s * 0.7); kreis(g, 0.5, s * 0.55, 0.04, WEISS);
    }
  },
  function pirat(g, l, zu) {
    const haut = '#f0b98a', rand = mische(l.dunkel, NACHT, 0.45);
    form(g, [-0.85, -0.1, -1.46, -0.6, -1.22, -0.1], l.farbe, rand, 0.06); // Knoten mit Zipfeln
    form(g, [-0.85, 0.1, -1.4, 0.56, -1.12, 0.06], l.farbe, rand, 0.06);
    ball(g, l, haut);
    kreis(g, -0.12, 0.98, 0.14, '#ffd45a'); kreis(g, -0.12, 0.98, 0.06, haut);
    g.save(); g.beginPath(); g.arc(0, 0, 1.01, 0, TAU); g.clip();
    g.fillStyle = l.farbe; g.beginPath(); g.moveTo(-1.2, -1.2); g.lineTo(0.12, -1.2); g.quadraticCurveTo(0.5, 0, 0.12, 1.2); g.lineTo(-1.2, 1.2); g.fill();
    g.strokeStyle = l.dunkel; g.lineWidth = 0.13; g.beginPath(); g.moveTo(0.12, -1.2); g.quadraticCurveTo(0.5, 0, 0.12, 1.2); g.stroke();
    for (const [x, y] of [[-0.3, -0.55], [-0.66, -0.12], [-0.3, 0.34], [-0.62, 0.62], [-0.02, -0.14], [-0.68, -0.56]]) kreis(g, x, y, 0.095, '#fff4e8');
    g.restore();
    kreis(g, -0.92, 0, 0.2, rand); kreis(g, -0.92, 0, 0.14, l.farbe);
    linie(g, [0.16, -0.92, 0.55, -0.34, 0.86, 0.45], NACHT, 0.09); // Band der Augenklappe
    oval(g, 0.55, -0.36, 0.28, 0.31, NACHT);
    auge(g, zu, 0.54, 0.34, 0.23);
    linie(g, [0.84, -0.06, 0.8, 0.1, 0.86, 0.16], '#7a3b28', 0.08);
  },
  function dose(g, l, zu) {
    ball(g, l, '#cfd9df');
    kreis(g, 0, 0, 0.92, l.farbe);
    for (const s of [-1, 1]) form(g, [-0.2, s * 0.9, -0.52, s * 0.66, -0.4, s * 0.64, -0.78, s * 0.4, -0.3, s * 0.6, -0.42, s * 0.62], l.hell); // Blitze
    ring(g, -0.14, 0, 0.62, '#66777f', 0.08);
    kreis(g, -0.14, 0, 0.6, '#d9e2e7'); ring(g, -0.14, 0, 0.46, '#9fb0b8', 0.06); kreis(g, -0.14, 0, 0.42, '#c2ced5');
    oval(g, 0.08, 0, 0.14, 0.19, '#42525a'); // Öffnung
    form(g, [-0.52, -0.16, -0.4, -0.22, -0.02, -0.1, -0.02, 0.1, -0.4, 0.22, -0.52, 0.16], '#f4f8fa', '#66777f', 0.035);
    oval(g, -0.38, 0, 0.085, 0.11, '#8696a0'); kreis(g, -0.07, 0, 0.05, '#66777f');
    augen(g, zu, 0.62, 0.34, 0.23);
    for (const [x, y, r] of [[-0.62, 0.52, 0.07], [-0.78, -0.2, 0.05], [0.14, -0.76, 0.06]]) { kreis(g, x, y, r, l.hell); kreis(g, x - 0.02, y - 0.02, r * 0.45, WEISS); }
  },
  function galaxie(g, l, zu) {
    const tief = mische(l.dunkel, '#0b0726', 0.55);
    ball(g, l, tief);
    g.save(); g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.clip();
    glut(g, -0.3, -0.4, 1.1, l.farbe); glut(g, 0.4, 0.5, 1, l.farbe); glut(g, -0.5, 0.5, 0.6, l.hell);
    const z = zufall(5);
    for (let i = 0; i < 22; i++) kreis(g, z() * 2 - 1, z() * 2 - 1, 0.025 + z() * 0.035, WEISS);
    for (const [x, y, r] of [[-0.5, -0.45, 0.24], [-0.05, 0.6, 0.17]]) form(g, [x - r, y, x - r * 0.2, y - r * 0.2, x, y - r, x + r * 0.2, y - r * 0.2, x + r, y, x + r * 0.2, y + r * 0.2, x, y + r, x - r * 0.2, y + r * 0.2], WEISS);
    g.restore();
    const planet = (a, b) => { g.strokeStyle = l.hell; g.lineWidth = 0.11; g.beginPath(); g.ellipse(-0.18, 0, 0.42, 1.36, 0.22, a, b); g.stroke(); };
    planet(1.2, TAU - 1.2);
    for (const s of [-1, 1]) {
      if (zu) { linie(g, [0.5, s * 0.52, 0.6, s * 0.34, 0.5, s * 0.16], WEISS, 0.09); continue; }
      glut(g, 0.52, s * 0.34, 0.38, l.hell); oval(g, 0.52, s * 0.34, 0.19, 0.22, WEISS); kreis(g, 0.6, s * 0.34, 0.09, tief);
    }
  },
  function schach(g, l, zu) {
    const dunkel = mische(l.dunkel, NACHT, 0.35), hell = mische(l.farbe, WEISS, 0.45);
    ball(g, l, hell);
    g.save(); g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.clip(); g.beginPath(); g.rect(-1.1, -1.1, 1.34, 2.2); g.clip();
    for (let x = -4; x < 2; x++) for (let y = -3; y < 3; y++) { g.fillStyle = (x + y) & 1 ? dunkel : l.farbe; g.fillRect(x * 0.36 + 0.24, y * 0.36, 0.365, 0.365); }
    g.restore();
    linie(g, [0.24, -0.94, 0.24, 0.94], dunkel, 0.13);
    kreis(g, -0.3, 0, 0.34, dunkel); kreis(g, -0.3, 0, 0.26, hell); kreis(g, -0.3, 0, 0.13, l.farbe); // Knauf wie beim Bauern
    augen(g, zu, 0.57, 0.34, 0.23);
    linie(g, [0.82, -0.12, 0.88, 0.02], NACHT, 0.07);
  },
  function lava(g, l, zu) {
    const fels = mische(l.dunkel, '#140b0a', 0.72), zack = [];
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, r = i % 2 ? 0.99 : 1.13 + (i % 4) * 0.03; zack.push(Math.cos(a) * r, Math.sin(a) * r); }
    form(g, zack, fels, l.farbe, 0.055);
    glut(g, -0.2, 0, 1, l.farbe);
    const risse = [
      [-1.02, -0.22, -0.66, -0.16, -0.46, -0.44, -0.1, -0.36, 0.14, -0.7, 0.1, -0.98],
      [-0.66, -0.16, -0.5, 0.18, -0.74, 0.46, -0.66, 0.76], [-0.5, 0.18, -0.12, 0.14, 0.12, 0.46, 0.06, 0.98],
      [-0.1, -0.36, 0.06, -0.08, -0.12, 0.14], [0.12, 0.46, 0.5, 0.66, 0.66, 0.76], [0.06, -0.08, 0.4, 0],
    ];
    for (const p of risse) linie(g, p, l.farbe, 0.17);
    for (const p of risse) linie(g, p, mische(l.farbe, '#fff2a0', 0.7), 0.055);
    for (const s of [-1, 1]) {
      if (zu) { linie(g, [0.42, s * 0.56, 0.62, s * 0.2], '#ffe27a', 0.1); continue; }
      glut(g, 0.54, s * 0.38, 0.5, '#ffb030');
      oval(g, 0.54, s * 0.38, 0.27, 0.2, NACHT, -s * 0.55); oval(g, 0.54, s * 0.38, 0.22, 0.155, '#ffe85a', -s * 0.55);
      kreis(g, 0.62, s * 0.37, 0.085, '#fffbe0');
      linie(g, [0.34, s * 0.72, 0.84, s * 0.26], mische(fels, NACHT, 0.4), 0.14); // grimmige Braue
    }
  },
  function geist(g, l, zu) {
    const p = 0.165, drinn = (a, b) => {
      if (a < -5) return Math.abs(b) <= 6 && (a === -6 || [0, 1, 5, 6].includes(Math.abs(b)) || (a === -7 && Math.abs(b) < 2)); // drei Zipfel
      return (a * p) ** 2 + (b * p) ** 2 <= 1.14;
    };
    const zellen = [];
    for (let a = -8; a <= 7; a++) for (let b = -7; b <= 7; b++) if (drinn(a, b)) zellen.push([a, b]);
    const feld = (a, b, f, d = 0) => { g.fillStyle = f; g.fillRect((a - 0.5) * p - d, (b - 0.5) * p - d, p + 2 * d, p + 2 * d); };
    for (const [a, b] of zellen) feld(a, b, mische(l.dunkel, NACHT, 0.45), 0.1);
    for (const [a, b] of zellen) feld(a, b, a * a + b * b < 14 && (a + b) % 2 === 0 ? mische(l.farbe, WEISS, 0.14) : l.farbe, 0.004);
    for (const [a, b] of [[-2, -4], [-3, -3], [-1, -4], [-3, -4], [0, -5]]) feld(a, b, l.hell, 0.004);
    for (const [a, b] of zellen) if (b > 2 && a * a + b * b > 24) feld(a, b, '#00000030', 0.004); // Schattenkante in Pixeln
    for (const s of [-1, 1]) {
      const mitte = s * 2;
      if (zu) { for (let a = 2; a <= 3; a++) for (let b = -1; b <= 1; b++) if (a === 3) feld(a, mitte + b, NACHT); continue; }
      for (let a = 1; a <= 4; a++) for (let b = -1; b <= 1; b++) feld(a, mitte + b, WEISS, 0.004);
      for (let a = 3; a <= 4; a++) for (let b = 0; b <= 1; b++) feld(a, mitte + b - (s > 0 ? 1 : 0), '#14204a', 0.004);
    }
  },
  function frosch(g, l, zu) {
    const rand = mische(l.dunkel, NACHT, 0.45);
    for (const s of [-1, 1]) { // Hinterfüße
      oval(g, -0.72, s * 0.82, 0.5, 0.3, rand, -s * 0.6); oval(g, -0.72, s * 0.82, 0.42, 0.22, l.farbe, -s * 0.6);
      for (let i = 0; i < 3; i++) kreis(g, -1.14 + i * 0.05, s * (0.78 + i * 0.18), 0.1, l.farbe);
    }
    ball(g, l);
    for (const [x, y, rx, ry] of [[-0.52, -0.3, 0.24, 0.18], [-0.34, 0.42, 0.18, 0.15], [-0.74, 0.14, 0.13, 0.11], [0, 0, 0.14, 0.12]]) oval(g, x, y, rx, ry, l.dunkel);
    linie(g, [0.62, -0.5, 0.86, -0.26, 0.93, 0, 0.86, 0.26, 0.62, 0.5], rand, 0.09);
    for (const s of [-1, 1]) {
      kreis(g, 0.4, s * 0.68, 0.47, rand); kreis(g, 0.4, s * 0.68, 0.39, l.farbe);
      kreis(g, 0.3, s * 0.54, 0.05, rand);
      if (zu) linie(g, [0.46, s * 0.96, 0.68, s * 0.68, 0.46, s * 0.4], rand, 0.1);
      else auge(g, false, 0.48, s * 0.69, 0.27);
      kreis(g, 0.82, s * 0.14, 0.045, rand);
    }
  },
  function robo(g, l, zu) {
    const rand = mische(l.dunkel, NACHT, 0.45);
    linie(g, [-0.7, 0, -1.34, -0.3], '#aebbc2', 0.11);
    glut(g, -1.34, -0.3, 0.38, '#ff5a4a'); kreis(g, -1.34, -0.3, 0.15, '#ff6a58'); kreis(g, -1.38, -0.34, 0.05, WEISS);
    for (const s of [-1, 1]) { g.fillStyle = rand; g.fillRect(-0.42, s * 1.16 - 0.17, 0.66, 0.34); g.fillStyle = '#9fadb5'; g.fillRect(-0.34, s * 1.12 - 0.11, 0.5, 0.22); }
    const kasten = (d, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(-0.94 - d, -0.94 - d, 1.9 + 2 * d, 1.88 + 2 * d, 0.6 + d); g.fill(); };
    kasten(0.1, rand); kasten(0, l.farbe);
    linie(g, [-0.3, -0.92, -0.3, 0.92], l.dunkel, 0.07);
    for (const [x, y] of [[-0.62, -0.62], [-0.62, 0.62], [0.02, -0.66], [0.02, 0.66]]) { kreis(g, x, y, 0.11, rand); kreis(g, x - 0.02, y - 0.02, 0.065, l.hell); }
    for (let i = -1; i <= 1; i++) linie(g, [-0.72, i * 0.2, -0.48, i * 0.2], rand, 0.08);
    form(g, [0.2, -0.72, 0.8, -0.6, 0.94, 0, 0.8, 0.6, 0.2, 0.72], '#0d1d26', rand, 0.06);
    for (const s of [-1, 1]) {
      if (zu) { linie(g, [0.56, s * 0.48, 0.56, s * 0.2], '#8ffcff', 0.07); continue; }
      glut(g, 0.56, s * 0.33, 0.34, '#3fe8ff');
      g.fillStyle = '#9ffcff'; g.fillRect(0.45, s * 0.33 - 0.15, 0.27, 0.3);
      g.fillStyle = WEISS; g.fillRect(0.6, s * 0.33 - 0.1, 0.08, 0.1);
    }
  },
  function gold(g, l, zu) {
    ball(g, l);
    ring(g, 0, 0, 0.86, l.hell, 0.08);
    const metall = mische(l.farbe, '#fff6c0', 0.5), kante = mische(l.farbe, '#4a2a00', 0.66);
    // Krone, die Zacken zeigen nach hinten
    const zacken = [0.16, -0.8, -0.98, -1.12, -0.46, -0.42, -1.3, 0, -0.46, 0.42, -0.98, 1.12, 0.16, 0.8];
    form(g, zacken, metall, kante, 0.1);
    form(g, [0.16, -0.8, -0.2, -0.74, -0.2, 0.74, 0.16, 0.8], l.farbe, kante, 0.04);
    linie(g, [-0.2, -0.72, -0.2, 0.72], WEISS, 0.05);
    for (const [x, y] of [[-0.98, -1.12], [-1.3, 0], [-0.98, 1.12]]) { kreis(g, x, y, 0.19, kante); kreis(g, x, y, 0.13, metall); kreis(g, x - 0.04, y - 0.04, 0.045, WEISS); }
    for (const [y, f] of [[-0.46, '#35d6ff'], [0, '#ff2f62'], [0.46, '#35d6ff']]) { oval(g, -0.02, y, 0.14, y ? 0.12 : 0.17, kante); oval(g, -0.02, y, 0.1, y ? 0.085 : 0.125, f); kreis(g, -0.05, y - 0.04, 0.035, WEISS); }
    augen(g, zu, 0.63, 0.34, 0.22);
    linie(g, [0.88, -0.1, 0.92, 0, 0.88, 0.1], kante, 0.07);
  },
];

// Licht von oben links, bleibt stehen, während sich der Kopf dreht
function licht(g) {
  g.beginPath(); g.arc(0, 0, 0.99, 0, TAU); g.clip();
  const v = g.createRadialGradient(-0.4, -0.45, 0.1, -0.15, -0.2, 1.35);
  v.addColorStop(0, '#ffffff55'); v.addColorStop(0.38, '#ffffff00'); v.addColorStop(0.62, '#00000000'); v.addColorStop(1, '#00000080');
  g.fillStyle = v; g.fillRect(-1, -1, 2, 2);
  oval(g, -0.43, -0.54, 0.25, 0.14, '#ffffffa0', -0.7); kreis(g, -0.65, -0.26, 0.055, '#ffffff90');
}

// Vorabbilder: klein fürs Spiel, groß für die Vorschau. Sichtfeld ist der anderthalbfache Radius.
const RAND = 1.55, BILDER = new Map(), GEIST = SKINS.findIndex(s => s.id === 'geist');
function bild(key, radius, male) {
  let e = BILDER.get(key);
  if (e) return e;
  e = leinwand(Math.ceil(radius * RAND * 2));
  const g = e.getContext('2d');
  g.translate(e.width / 2, e.height / 2); g.scale(radius, radius);
  male(g);
  BILDER.set(key, e);
  return e;
}
export function kopf(c, skin, variante, { x, y, w = 0, r = R.kopf, zeit = 0, blinzeln }) {
  const s = nr(skin, SKINS.length), v = nr(variante, VARIANTEN), gross = r > 36 ? 1 : 0, radius = gross ? 170 : 72;
  const zu = (blinzeln === undefined ? (zeit + s * 0.7 + v * 1.3) % 3.8 < 0.13 : blinzeln > 0.5) ? 1 : 0;
  const e = r * RAND, leib = bild(((s * VARIANTEN + v) * 2 + zu) * 2 + gross, radius, g => KOEPFE[s](g, look(s, v), !!zu));
  c.save();
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  c.translate(x, y); c.rotate(w); c.drawImage(leib, -e, -e, 2 * e, 2 * e); c.rotate(-w);
  if (s !== GEIST) c.drawImage(bild(-1 - gross, radius, licht), -e, -e, 2 * e, 2 * e);
  c.restore();
}

// ---------- Flächen-Muster: Kachel von 8 x 8 Einheiten, alles läuft über den Rand weiter ----------
const WELT = 8, PX = 384, PRO = PX / WELT;
// Malt ein Motiv an (x, y) und an allen acht Nachbarstellen, damit nichts am Rand abreißt
function um(g, x, y, male) {
  for (let a = -WELT; a <= WELT; a += WELT) for (let b = -WELT; b <= WELT; b += WELT) { g.save(); g.translate(x + a, y + b); male(g); g.restore(); }
}
const HELL = '#ffffff24', MATT = '#ffffff15', TIEF = '#00000026';
const MUSTER = [
  function neon(g) {
    for (let i = -8; i <= 8; i += 2) { linie(g, [i - 1, -1, i + 9, 9], MATT, 0.5); linie(g, [i - 0.35, -1, i + 9.65, 9], HELL, 0.07); }
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) um(g, x * 2 + 1.55, y * 2 + 0.45, h => kreis(h, 0, 0, 0.1, HELL));
  },
  function toxic(g, l, z) {
    for (let i = 0; i < 16; i++) {
      const x = (i % 4) * 2 + z() * 1.2, y = Math.floor(i / 4) * 2 + z() * 1.2, r = 0.15 + z() * z() * 0.7;
      um(g, x, y, h => { kreis(h, 0, 0, r, TIEF); ring(h, 0, 0, r, HELL, 0.08); kreis(h, -r * 0.35, -r * 0.35, r * 0.18, '#ffffff40'); });
    }
  },
  function wolf(g, l, z) {
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
      const dx = z() < 0.5 ? -1 : 1, lang = 0.4 + z() * 0.6;
      um(g, x * 2 + 0.6, y * 2 + 0.6, h => {
        linie(h, [0, 0, lang, 0, lang + 0.5, dx * 0.5, lang + 0.9, dx * 0.5], x + y & 1 ? HELL : TIEF, 0.09);
        ring(h, -0.13, 0, 0.13, x + y & 1 ? HELL : TIEF, 0.08);
      });
    }
  },
  function pirat(g) {
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) um(g, x * 4 + 1 + y * 2, y * 4 + 2, h => {
      h.rotate(x + y & 1 ? 0.22 : -0.22);
      for (const s of [-1, 1]) { linie(h, [-0.85, s * 0.6, 0.85, -s * 0.6], HELL, 0.18); for (const e of [-1, 1]) kreis(h, e * 0.85, -e * s * 0.6, 0.14, HELL); }
      kreis(h, 0, -0.25, 0.56, '#ffffff30'); h.fillStyle = '#ffffff30'; h.fillRect(-0.28, 0.14, 0.56, 0.38);
      for (const s of [-1, 1]) kreis(h, s * 0.22, -0.2, 0.15, TIEF);
    });
  },
  function dose(g, l, z) {
    for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) um(g, x * 8 / 3 + 1.3 + (y & 1) * 1.33, y * 8 / 3 + 1.2, h => {
      form(h, [0.2, -0.8, -0.45, 0.12, -0.05, 0.12, -0.2, 0.8, 0.45, -0.14, 0.05, -0.14], HELL);
    });
    for (let i = 0; i < 26; i++) { const r = 0.05 + z() * 0.14; um(g, z() * WELT, z() * WELT, h => ring(h, 0, 0, r, HELL, 0.05)); }
  },
  function galaxie(g, l, z) {
    for (let i = 0; i < 7; i++) {
      const x = z() * WELT, y = z() * WELT, r = 1 + z() * 1.4, f = i % 2 ? '#ffffff' : '#05001c';
      um(g, x, y, h => kreis(h, 0, 0, r, verlauf(h, 0, 0, r, [[0, f + (i % 2 ? '1e' : '50')], [1, f + '00']])));
    }
    for (let i = 0; i < 46; i++) { const r = 0.03 + z() * z() * 0.09; um(g, z() * WELT, z() * WELT, h => kreis(h, 0, 0, r, '#ffffff66')); }
    for (let i = 0; i < 4; i++) um(g, i * 2 + z(), (i * 6 % 8) + z(), h => form(h, [-0.34, 0, -0.07, -0.07, 0, -0.34, 0.07, -0.07, 0.34, 0, 0.07, 0.07, 0, 0.34, -0.07, 0.07], '#ffffff55'));
  },
  function schach(g) {
    g.fillStyle = '#00000024';
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) if (x + y & 1) g.fillRect(x, y, 1, 1);
  },
  function lava(g, l, z) {
    const n = 4, ecken = [];
    for (let i = 0; i < n * n; i++) ecken.push([(i % n) * 2 + 0.3 + z() * 1.3, Math.floor(i / n) * 2 + 0.3 + z() * 1.3]);
    const ecke = (a, b) => { const e = ecken[((b + n) % n) * n + (a + n) % n]; return [e[0] + Math.floor(a / n) * WELT, e[1] + Math.floor(b / n) * WELT]; };
    const wege = [];
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (const [c, d] of [[a + 1, b], [a, b + 1]]) {
      const p = ecke(a, b), q = ecke(c, d);
      wege.push([p, q, (z() - 0.5) * 0.7, (z() - 0.5) * 0.7]);
    }
    for (const [f, breite] of [['#0000002c', 0.28], ['#ffd86a36', 0.085]]) for (const [p, q, dx, dy] of wege) {
      um(g, p[0], p[1], h => linie(h, [0, 0, (q[0] - p[0]) / 2 + dx, (q[1] - p[1]) / 2 + dy, q[0] - p[0], q[1] - p[1]], f, breite));
    }
  },
  function geist(g) {
    const figur = ['.###.', '#####', '#.#.#', '#####', '#.#.#'];
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) um(g, x * 4 + 0.6 + y * 2, y * 4 + 0.8, h => {
      h.fillStyle = HELL;
      figur.forEach((zeile, b) => [...zeile].forEach((p, a) => { if (p === '#') h.fillRect(a * 0.3, b * 0.3, 0.3, 0.3); }));
    });
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) um(g, x * 2 + (y & 1), y * 2 + 0.1, h => { h.fillStyle = TIEF; h.fillRect(-0.15, -0.15, 0.3, 0.3); });
  },
  function frosch(g, l, z) {
    for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) {
      const r = 0.55 + z() * 0.4, a = z() * TAU;
      um(g, x * 8 / 3 + 0.5 + z(), y * 8 / 3 + 0.5 + z(), h => { // Seerosenblätter
        h.rotate(a); h.fillStyle = TIEF; h.beginPath(); h.moveTo(0, 0); h.arc(0, 0, r, 0.3, TAU - 0.3); h.fill();
        for (const w of [1.4, 3.14, 4.9]) linie(h, [0, 0, Math.cos(w) * r * 0.75, Math.sin(w) * r * 0.75], MATT, 0.07);
        ring(h, 0, 0, r + 0.28, MATT, 0.07);
      });
    }
  },
  function robo(g) {
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) um(g, x * 2 + (y & 1), y * 2, h => {
      h.fillStyle = TIEF; h.fillRect(0, 0, 2, 0.1); h.fillRect(0, 0, 0.1, 2);
      h.fillStyle = MATT; h.fillRect(0.1, 0.1, 1.9, 0.08); h.fillRect(0.1, 0.1, 0.08, 1.9);
      for (const [a, b] of [[0.42, 0.42], [1.66, 0.42], [0.42, 1.66], [1.66, 1.66]]) { kreis(h, a + 0.03, b + 0.03, 0.11, TIEF); kreis(h, a, b, 0.085, HELL); }
    });
  },
  function gold(g, l, z) {
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) um(g, x * 4 + 1 + y * 2, y * 4 + 2, h => {
      form(h, [-0.8, 0.45, -0.95, -0.5, -0.4, -0.05, 0, -0.75, 0.4, -0.05, 0.95, -0.5, 0.8, 0.45], '#ffffff3c');
      h.fillStyle = '#ffffff3c'; h.fillRect(-0.8, 0.58, 1.6, 0.18);
    });
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) um(g, x * 2 + (y & 1) + 0.2, y * 2 + z() * 0.3, h => form(h, [0, -0.3, 0.2, 0, 0, 0.3, -0.2, 0], x + y & 1 ? HELL : TIEF));
  },
];

const KACHELN = [], PATTERNS = new WeakMap();
function kachel(s, v) {
  return KACHELN[s * VARIANTEN + v] ??= (() => {
    const e = leinwand(PX), g = e.getContext('2d'), l = look(s, v);
    g.fillStyle = mische(l.farbe, NACHT, 0.2); g.fillRect(0, 0, PX, PX);
    g.scale(PRO, PRO);
    MUSTER[s](g, l, zufall(11 + s * 97));
    return e;
  })();
}
function pattern(c, key, male) {
  let je = PATTERNS.get(c);
  if (!je) PATTERNS.set(c, je = new Map());
  let p = je.get(key);
  if (!p) {
    p = c.createPattern(male(), 'repeat');
    p.setTransform(new DOMMatrix([1 / PRO, 0, 0, 1 / PRO, 0, 0]));
    je.set(key, p);
  }
  return p;
}
export function muster(c, skin, variante) {
  const s = nr(skin, SKINS.length), v = nr(variante, VARIANTEN);
  return pattern(c, s * VARIANTEN + v, () => kachel(s, v));
}

// ---------- Spur ----------
// Zeichen auf der Spur, kleine helle Tupfen in Weltmaßen (Kachel 8 x 8, Raster 1 Einheit)
const TUPFEN = [
  g => kreis(g, 0, 0, 0.17, '#ffffff70'),                                              // neon
  g => { ring(g, 0, 0, 0.2, '#ffffff66', 0.08); },                                     // toxic
  g => linie(g, [-0.18, -0.26, 0.14, 0, -0.18, 0.26], '#ffffff70', 0.1),               // wolf
  g => { linie(g, [-0.18, -0.18, 0.18, 0.18], '#ffffff66', 0.11); linie(g, [-0.18, 0.18, 0.18, -0.18], '#ffffff66', 0.11); }, // pirat
  g => form(g, [0.08, -0.34, -0.2, 0.05, -0.02, 0.05, -0.08, 0.34, 0.2, -0.05, 0.02, -0.05], '#ffffff80'), // dose
  g => form(g, [-0.3, 0, -0.06, -0.06, 0, -0.3, 0.06, -0.06, 0.3, 0, 0.06, 0.06, 0, 0.3, -0.06, 0.06], '#ffffff90'), // galaxie
  g => { g.fillStyle = '#00000045'; g.fillRect(-0.25, -0.25, 0.5, 0.5); g.fillRect(0.25, 0.25, 0.5, 0.5); }, // schach
  g => form(g, [-0.22, 0.04, -0.04, -0.2, 0.22, -0.06, 0.08, 0.2], '#ffe27a99'),       // lava
  g => { g.fillStyle = '#ffffff70'; g.fillRect(-0.17, -0.17, 0.34, 0.34); },           // geist
  g => { oval(g, 0, 0, 0.24, 0.18, '#00000040'); },                                    // frosch
  g => { kreis(g, 0, 0, 0.18, '#00000050'); kreis(g, -0.03, -0.03, 0.1, '#ffffff70'); }, // robo
  g => form(g, [0, -0.3, 0.2, 0, 0, 0.3, -0.2, 0], '#ffffff99'),                       // gold
];
const SPUREN = [], TUPFKACHELN = [];
export function spurStil(skin, variante) {
  const s = nr(skin, SKINS.length), v = nr(variante, VARIANTEN), key = s * VARIANTEN + v;
  return SPUREN[key] ??= (() => {
    const l = look(s, v), stil = { farbe: l.spur, rand: l.dunkel };
    if (typeof document !== 'undefined') {
      const e = TUPFKACHELN[s] ??= (() => {
        const t = leinwand(PX), g = t.getContext('2d');
        g.scale(PRO, PRO);
        for (let x = 0; x < WELT; x++) for (let y = 0; y < WELT; y++) um(g, x + 0.5 + (y & 1) * 0.5, y + 0.5, TUPFEN[s]);
        return t;
      })();
      stil.muster = pattern(e.getContext('2d'), 0, () => e);
    }
    return stil;
  })();
}

// ---------- Speicher ----------
const KEY = 'kellerkinder-claim', NAME_MAX = 16;
const zahl = (v, max) => (typeof v === 'number' && Number.isFinite(v) ? klemm(v, 0, max) : 0);
const saubererName = t => (typeof t === 'string' ? t.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, NAME_MAX) : '');
function laden() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* kaputt oder gesperrt */ }
  if (!d || typeof d !== 'object') d = {};
  const frei = new Set(Array.isArray(d.frei) ? d.frei.filter(id => SKINS.some(s => s.id === id && !s.frei)) : []);
  const offen = i => Number.isInteger(i) && !!SKINS[i] && (SKINS[i].frei || frei.has(SKINS[i].id));
  return {
    skin: offen(d.skin) ? d.skin : 0, frei, name: saubererName(d.name),
    best: { anteil: zahl(d.best?.anteil, 100), kills: Math.floor(zahl(d.best?.kills, 999)) },
  };
}

export function createSpeicher(app) {
  const d = laden(), bus = app?.bus;
  const sichern = () => { try { localStorage.setItem(KEY, JSON.stringify({ skin: d.skin, frei: [...d.frei], best: d.best, name: d.name })); } catch { /* privates Fenster oder voll */ } };
  const istFrei = i => Number.isInteger(i) && !!SKINS[i] && (SKINS[i].frei || d.frei.has(SKINS[i].id));
  // Das laufende Leben: höchster Anteil, Kills, Rekord beim Einstieg
  let max = 0, kills = 0, vorher = d.best.anteil, gemeldet = false, neu = false;
  const leben = () => { max = 0; kills = 0; vorher = d.best.anteil; gemeldet = false; neu = false; };
  const ich = () => app.game?.leute?.get(app.game.nr);
  function pruefen() {
    if (max < R.goldAnteil && kills < R.goldKills) return;
    SKINS.forEach((s, i) => {
      if (istFrei(i)) return;
      d.frei.add(s.id); sichern();
      bus.emit('frei', { skin: i });
    });
  }
  function merke(anteil) {
    max = Math.max(max, zahl(anteil, 100));
    if (max > d.best.anteil) { d.best.anteil = max; sichern(); }
    pruefen();
  }
  function markiere() { if (neu && app.game?.leben) app.game.leben.neuerRekord = true; }
  function abschluss() {
    if (gemeldet || max <= Math.max(vorher, 0.5)) return; // die nackte Startfläche ist kein Rekord
    gemeldet = neu = true;
    markiere();
    bus.emit('rekord', { max });
  }
  const ab = !bus ? [] : [
    bus.on('da', e => { if (e.me) leben(); }),
    bus.on('land', e => { if (e.me && !e.start) merke(ich()?.anteil); }),
    bus.on('tot', e => {
      if (e.vonMir && !e.me) {
        kills = Math.min(999, kills + 1);
        if (kills > d.best.kills) { d.best.kills = kills; sichern(); }
        pruefen();
      }
      if (e.me) { if (app.game?.leben) merke(app.game.leben.max); abschluss(); }
    }),
    bus.on('lage', e => { if (e.lage === 'tot') markiere(); }),
    bus.on('ende', e => {
      const meins = e.ergebnis?.find(z => z.nr === app.game?.nr);
      if (meins && ich()?.lebt) merke(meins.anteil);
      abschluss();
    }),
    bus.on('runde', leben),
  ];
  return {
    get skin() { return d.skin; },
    get name() { return d.name; },
    get best() { return d.best; },
    istFrei,
    setzeSkin(i) { if (!istFrei(i)) return false; d.skin = i; sichern(); return true; },
    setzeName(t) { d.name = saubererName(t); sichern(); },
    dispose() { ab.forEach(f => f()); },
  };
}
