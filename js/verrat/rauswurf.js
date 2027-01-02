// Keller-Verräter: Rauswurf mit dem Kohlenaufzug, oder Schwenk über den leeren Stammtisch. Vertrag: docs/verrat.md
// Maße in Einheiten, y nach unten, 0 = Hof vor der Kellertür. Alles hängt an game.rest, damit alle dasselbe sehen.
import { R, FARBEN, klemm, mix } from './basis.js';
import { malFigur } from './figuren.js';
import { FAHRT } from './ton.js';

// Optionaler Film statt der gezeichneten Fahrt: Adresse eintragen, 7,5 s, stumm. Lädt er nicht, läuft das Canvas.
export const rauswurfVideo = { url: '' };

const TAU = Math.PI * 2, DAUER = R.rauswurf / 1000, KLAPPE = FAHRT.klappe, PLUMPS = FAHRT.plumps;
const RAUS = KLAPPE + 0.28, KIPP = RAUS + 0.34, FLUG = KIPP + 0.14; // ab hier im Hof, Korb kippt, Figur fliegt
const HINTEN = 0.72, HALB = 3.6, TIEF = 9.7, FERN = 7, KACHEL = 7.2;  // Rückwand, halbe Schachtbreite, Tiefe der Wände, Abstand des Auges
const KORB = -1.7, HAUFEN = 2;       // x im Hof
const SOHLEN = [['-4', 'Ganz unten'], ['-3', 'Waschküche'], ['-2', 'Kartoffelkeller'], ['-1', 'Kohlenkeller']];
const zufall = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const sanft = k => { k = klemm(k, 0, 1); return k * k * (3 - 2 * k); };

export function createRauswurf(app) {
  const { bus, game, szeneRoot, calm } = app, weg0 = calm ? 9 : 22; // ruhig: kürzere, langsame Fahrt
  let el = null, cv, c, s1, s2, laut, film = null, schau = null, B = null, w = 0, h = 0, z = 1, res = 1, guete = 1, zaeh = 0, t = 0, groesse = null;
  let satz1 = '', satz2 = '', halt = 0, n1 = -1, n2 = -1, letzte = 0, gelandet = false;
  // Teilchen aus festem Vorrat: x, y, vx, vy, Alter, Dauer, Art (0 Funke, 1 Schnee)
  const MAX = 150, P = new Float32Array(MAX * 7);
  let pn = 0;
  function wirf(x, y, vx, vy, dauer, art) { const i = pn++ % MAX * 7; P[i] = x; P[i + 1] = y; P[i + 2] = vx; P[i + 3] = vy; P[i + 4] = 0; P[i + 5] = dauer; P[i + 6] = art; }

  // ---- Vorgezeichnetes ----
  function blatt(b, hh, mal, fein = res) { const e = document.createElement('canvas'), g = e.getContext('2d'); e.width = Math.max(1, Math.ceil(b * fein)); e.height = Math.max(1, Math.ceil(hh * fein)); g.scale(e.width / b, e.height / hh); g.lineJoin = g.lineCap = 'round'; mal(g); return { e, b, h: hh }; }
  const stufen = (v, f) => { f.forEach((a, i) => v.addColorStop(i / (f.length - 1), a)); return v; };
  const verlauf = (g, x0, y0, x1, y1, ...f) => stufen(g.createLinearGradient(x0, y0, x1, y1), f);
  const rund = (g, x, y, r, ...f) => stufen(g.createRadialGradient(x, y, 0, x, y, r), f);
  const box = (g, x, y, b, hh, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, b, hh, r); g.fill(); };
  const oval = (g, x, y, rx, ry, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); };
  const zug = (g, d, f, rand, dick = 0.05) => { const p = new Path2D(d); if (f) { g.fillStyle = f; g.fill(p); } if (rand) { g.strokeStyle = rand; g.lineWidth = dick; g.stroke(p); } };
  const schein = f => blatt(2, 2, g => { g.fillStyle = rund(g, 1, 1, 1, f + 'ff', f + '8c', f + '33', f + '00'); g.fillRect(0, 0, 2, 2); }, 64);
  const schrift = n => `800 ${n}px "Segoe UI",system-ui,sans-serif`;

  function ziegel(g, b, hh, saat) {
    g.fillStyle = '#4b3f38'; g.fillRect(0, 0, b, hh);
    const bb = 0.6, bh = 0.3, spalten = Math.round(b / bb);
    for (let r = 0; r < Math.round(hh / bh); r++) for (let k = -1; k < spalten; k++) {
      const q = zufall(r * 31 + (k + spalten) % spalten * 7 + saat), x = k * bb + (r % 2) * bb / 2, y = r * bh;
      box(g, x + 0.025, y + 0.025, bb - 0.05, bh - 0.05, 0.035, `hsl(${12 + q * 12} ${34 + zufall(q * 99) * 16}% ${31 + zufall(q * 51) * 15}%)`);
      g.fillStyle = '#ffffff1f'; g.fillRect(x + 0.05, y + 0.03, bb - 0.1, 0.03); g.fillStyle = '#00000038'; g.fillRect(x + 0.05, y + bh - 0.07, bb - 0.1, 0.04);
      if (q > 0.86) box(g, x + 0.03, y + 0.03, bb - 0.06, bh - 0.06, 0.03, '#16100c55');
    }
    for (let i = 0; i < 7; i++) { const x = zufall(i + saat) * (b - 0.8), y = zufall(i * 3 + saat) * hh * 0.6, l = 0.8 + zufall(i * 5) * 1.6; g.fillStyle = verlauf(g, 0, y, 0, y + l, i % 3 ? '#0d0a0855' : '#3f5f4366', '#0000'); g.fillRect(x, y, 0.25 + zufall(i * 9) * 0.5, l); }
  }
  function rohr(g, x, hh, d, hell, mitte, tief) {
    g.fillStyle = '#0006'; g.fillRect(x + 0.1, 0, d, hh);
    g.fillStyle = verlauf(g, x, 0, x + d, 0, tief, hell, mitte, tief); g.fillRect(x, 0, d, hh);
    for (let y = 1.1; y < hh; y += 2.4) { g.fillStyle = verlauf(g, x, 0, x + d, 0, '#1b1411', mitte, tief, '#120d0b'); g.fillRect(x - 0.05, y, d + 0.1, 0.22); g.fillStyle = '#0005'; g.fillRect(x, y + 0.22, d, 0.07); }
  }
  const mauer = (saat, k) => blatt(KACHEL, 6, g => ziegel(g, KACHEL, 6, saat), res * k);

  function baueSchacht() {
    B.seite = mauer(3, 0.8);
    B.wand = blatt(KACHEL, 6, g => {
      g.drawImage(B.seite.e, 0, 0, KACHEL, 6);
      rohr(g, 0.35, 6, 0.28, '#f0a26a', '#b5643a', '#5d2c19'); rohr(g, 0.78, 6, 0.16, '#a9bfbb', '#5f7b79', '#263b3b'); rohr(g, 6.5, 6, 0.38, '#8fb0a8', '#3f6a66', '#173130');
      for (const [x, f] of [[1.1, '#191512'], [1.2, '#8f3125'], [6.25, '#1a1714']]) zug(g, `M${x} 0C${x + 0.14} 2 ${x - 0.1} 4 ${x} 6`, null, f);
    }, res * 0.8);
    B.schiene = blatt(0.5, 2, g => {
      box(g, 0.02, 0.85, 0.46, 0.3, 0.04, '#2b2624');
      g.fillStyle = verlauf(g, 0.13, 0, 0.37, 0, '#1f1e20', '#a9a7a2', '#57585a', '#1b1a1c'); g.fillRect(0.13, 0, 0.24, 2); g.fillStyle = '#0007'; g.fillRect(0.22, 0, 0.05, 2);
      for (const x of [0.08, 0.42]) oval(g, x, 1, 0.04, 0.04, '#9d8d78');
    });
    B.nische = blatt(2.2, 1.7, g => {
      const bogen = 'M.15 1.6V.95A.95 .8 0 0 1 2.050 .95V1.6Z';
      zug(g, bogen, '#1c1109', '#6e5245', 0.18); g.save(); g.clip(new Path2D(bogen)); g.fillStyle = rund(g, 1.55, 0.95, 1.5, '#ffdf8a', '#c4752f', '#3a1c0d', '#1c1109'); g.fillRect(0, 0, 2.2, 1.7);
      g.fillStyle = '#2b1a10'; g.fillRect(0, 1.38, 2.2, 0.3);
      for (const [x, f] of [[0.3, '#a8c24a'], [0.58, '#c8503a'], [1.8, '#e0a83e']]) { box(g, x, 1, 0.22, 0.38, 0.05, f); g.fillStyle = '#fff5'; g.fillRect(x + 0.03, 1.06, 0.04, 0.26); g.fillStyle = '#d9c9a6'; g.fillRect(x + 0.01, 0.95, 0.2, 0.07); }
      // Kellerratte mit Grubenlampe schaut zu
      zug(g, 'M.92 1.4C.88 1.1 1 .95 1.120 .95C1.250 .95 1.340 1.120 1.320 1.4Z', '#57504e', '#1b1411', 0.03); zug(g, 'M.93 .9A.19 .17 0 0 1 1.310 .9L1.120 1.090Z', '#6a625f', '#1b1411', 0.03);
      for (const x of [0.96, 1.28]) { oval(g, x, 0.78, 0.085, 0.085, '#1b1411'); oval(g, x, 0.78, 0.06, 0.06, '#d79a90'); }
      for (const x of [1.05, 1.19]) { oval(g, x, 0.9, 0.045, 0.045, '#fff'); oval(g, x + 0.01, 0.9, 0.022, 0.022, '#000'); }
      zug(g, 'M1.300 1.150L1.480 1.050', null, '#57504e', 0.06); box(g, 1.43, 1.08, 0.2, 0.28, 0.05, '#fff3c0'); g.restore();
    });
    B.sohlen = SOHLEN.map(([nr, name]) => blatt(2, 1, g => {
      box(g, 0.06, 0.08, 1.9, 0.9, 0.1, '#0006'); box(g, 0.02, 0.02, 1.9, 0.9, 0.1, '#1f5a5c'); box(g, 0.08, 0.08, 1.78, 0.78, 0.07, '#efe7d0');
      g.fillStyle = '#1f5a5c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.scale(0.01, 0.01); g.font = schrift(46); g.fillText(nr, 97, 37); g.font = schrift(19); g.fillText(name, 97, 70, 160); g.scale(100, 100);
      g.fillStyle = '#7a3c1e55'; g.fillRect(0.15, 0.2, 0.05, 0.45);
    }));
    B.kohle = blatt(3, 1.1, g => { for (let i = 0; i < 46; i++) { const q = zufall(i), x = 0.25 + q * 2.5, hoch = 0.95 * (1 - ((x - 1.5) / 1.4) ** 2), y = 1.05 - zufall(i * 7) * hoch, r = 0.12 + zufall(i * 3) * 0.13; g.fillStyle = `hsl(210 8% ${9 + zufall(i * 5) * 12}%)`; g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(x + Math.cos(k * 1.05 + q * 6) * r * (0.75 + zufall(i + k) * 0.35), y + Math.sin(k * 1.05 + q * 6) * r * 0.8); g.fill(); zug(g, `M${x - r * 0.5} ${y - r * 0.4}L${x + r * 0.3} ${y - r * 0.55}`, null, '#ffffff24', 0.02); } });
    B.strahl = blatt(6, 10, g => { g.fillStyle = verlauf(g, 0, 0, 0, 10, '#ffe9bcd0', '#ffd99a50', '#ffcf8a00'); g.beginPath(); g.moveTo(1.9, 0); g.lineTo(4.1, 0); g.lineTo(6, 10); g.lineTo(0, 10); g.fill(); }, 24);
  }
  function baueKorb() {
    B.kette = blatt(0.24, 0.6, g => { zug(g, 'M.12 .02A.06 .13 0 0 1 .12 .28A.06 .13 0 0 1 .12 .02', null, '#1a1614', 0.1); zug(g, 'M.12 .02A.06 .13 0 0 1 .12 .28A.06 .13 0 0 1 .12 .02', null, '#a49a8b', 0.05); g.fillStyle = '#1a1614'; g.fillRect(0.07, 0.27, 0.1, 0.34); g.fillStyle = '#8b8174'; g.fillRect(0.095, 0.25, 0.05, 0.38); });
    B.laterne = blatt(0.5, 0.8, g => { zug(g, 'M.25 .03V.16M.12 .3Q.25 .02 .38 .3', null, '#1b1411', 0.05); box(g, 0.07, 0.24, 0.36, 0.5, 0.07, '#1b1411'); box(g, 0.12, 0.34, 0.26, 0.28, 0.05, '#ffd873'); oval(g, 0.25, 0.49, 0.06, 0.1, '#fffbe2'); zug(g, 'M.25 .34V.62', null, '#1b141199', 0.025); });
    const buegel = 'M.3 2.150C.3 1.100 .8 .5 1.300 .3C1.800 .5 2.300 1.100 2.300 2.150', rand = 'M.2 .25Q1.300 .78 2.400 .25';
    B.korb = [blatt(2.6, 3.4, g => { // hinten: Bügel, Öse, Innenraum
      zug(g, buegel, null, '#171311', 0.17); zug(g, buegel, null, '#8c8479', 0.08); oval(g, 1.3, 0.28, 0.17, 0.17, '#171311'); oval(g, 1.3, 0.28, 0.1, 0.1, '#b8ad9c');
      oval(g, 1.3, 2.2, 1.14, 0.33, '#3b3431'); oval(g, 1.3, 2.2, 1.02, 0.23, '#1b120d');
    }), blatt(2.6, 1.5, g => { // vorn: Bretter und Eisenbänder
      const wanne = new Path2D('M.2 .25Q1.300 .78 2.400 .25L2.120 1.200Q1.300 1.540 .48 1.200Z');
      g.save(); g.clip(wanne); g.fillStyle = verlauf(g, 0.2, 0, 2.4, 0, '#5a3418', '#b97b42', '#9a6132', '#4a2a14'); g.fillRect(0, 0, 2.6, 1.5);
      for (let i = 1; i < 8; i++) { const a = 0.2 + i * 0.275, b = 0.48 + i * 0.205; zug(g, `M${a} .2L${b} 1.5`, null, '#2a170b', 0.035); zug(g, `M${a + 0.04} .2L${b + 0.04} 1.5`, null, '#ffffff1c', 0.025); }
      for (const d of ['M.1 .48Q1.300 1.020 2.500 .48', 'M.3 .95Q1.300 1.370 2.300 .95']) { zug(g, d, null, '#1c1918', 0.17); zug(g, d, null, '#6c6862', 0.09); }
      for (let i = 0; i < 6; i++) { const k = (i + 0.5) / 6; oval(g, 0.15 + k * 2.3, 0.48 + 1.08 * k * (1 - k), 0.035, 0.035, '#c9c0b2'); }
      g.restore(); g.strokeStyle = '#1b120d'; g.lineWidth = 0.07; g.stroke(wanne); zug(g, rand, null, '#171311', 0.15); zug(g, rand, null, '#9b938a', 0.06);
    })];
  }

  function baueHof() {
    const b = w / z + 0.6, hh = h / z + 0.6, x0 = -b / 2, y0 = -hh * 0.62; // Ursprung: Bodenlinie in der Bildmitte
    B.hof = blatt(b, hh, g => {
      g.translate(-x0, -y0);
      const unten = hh + y0, sx = 2.7, sy = -2.1;
      g.fillStyle = verlauf(g, 0, y0, 0, 0.1, '#35618a', '#7fa3b8', '#f3c795', '#ffd58c'); g.fillRect(x0, y0, b, hh);
      g.fillStyle = rund(g, sx, sy, 5, '#fff7da', '#ffe3a0aa', '#ffc46a44', '#ffc46a00'); g.fillRect(x0, y0, b, hh); oval(g, sx, sy, 0.5, 0.5, '#fffbe8');
      for (let i = 0; i < 6; i++) oval(g, x0 + zufall(i + 40) * b, y0 * (0.55 + zufall(i + 9) * 0.35), 1 + zufall(i) * 1.6, 0.07 + zufall(i * 3) * 0.08, '#ffe9c866');
      // Dächer der Nachbarschaft in zwei Tiefen
      for (const [f, schnee, basis, gr, saat] of [['#8d8ba0', '#dfdde0', -0.9, 0.8, 5], ['#5f6480', '#eee9e6', -0.25, 1.15, 23]]) for (let x = x0 - 1, i = saat; x < x0 + b + 1; i++) {
        const br = (1.5 + zufall(i) * 1.1) * gr, y = basis - (0.9 + zufall(i * 3) * 0.9) * gr, dach = `M${x - 0.12} ${y}L${x + br / 2} ${y - 0.7 * gr}L${x + br + 0.12} ${y}`;
        g.fillStyle = f; g.fillRect(x, y, br, 3); g.fillRect(x + br * 0.7, y - 0.85 * gr, 0.2 * gr, 0.6 * gr); zug(g, dach, f, schnee, 0.11 * gr);
        g.fillStyle = '#ffdc86'; for (let k = 0; k < 2; k++) if (zufall(i * 7 + k) > 0.45) g.fillRect(x + br * (0.22 + k * 0.38), y + 0.28 * gr, 0.2 * gr, 0.26 * gr);
        x += br + zufall(i * 11) * 0.5;
      }
      // Lattenzaun und kahler Baum
      for (let x = 0.5; x < x0 + b; x += 0.42) { box(g, x, -0.95, 0.27, 1.1, 0.04, '#6b4a3c'); oval(g, x + 0.135, -0.96, 0.16, 0.08, '#f6efe8'); } g.fillStyle = '#573a2f'; g.fillRect(0.4, -0.62, b, 0.11);
      const ast = (x, y, a, l, d) => { const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; zug(g, `M${x} ${y}L${nx} ${ny}`, null, '#43302d', d); if (l > 0.25) { ast(nx, ny, a - 0.42, l * 0.72, d * 0.66); ast(nx, ny, a + 0.38, l * 0.7, d * 0.66); } };
      ast(5.6, 0.1, -1.62, 1.25, 0.24);
      // Hauswand mit Kellertür und Ausleger für die Kette
      const m = mauer(3, 0.6), wx = -3;
      for (let y = 0; y > y0 - 6; y -= 6) for (let x = wx - KACHEL; x > x0 - KACHEL; x -= KACHEL) g.drawImage(m.e, x, y - 6, KACHEL + 0.03, 6.03);
      g.fillStyle = '#2a2f4a55'; g.fillRect(x0, y0, wx - x0, -y0); g.fillStyle = '#ffd9a0'; g.fillRect(wx - 0.08, y0, 0.08, -y0);
      box(g, wx - 1.75, -2.25, 1.5, 2.3, 0.1, '#3a241a'); box(g, wx - 1.63, -2.13, 1.26, 2.2, 0.07, '#2f6b60'); g.fillStyle = '#1d4842'; for (const y of [-1.98, -1.02]) g.fillRect(wx - 1.5, y, 1, 0.82); oval(g, wx - 0.5, -1.06, 0.07, 0.07, '#e0a73a');
      box(g, wx - 1.72, -2.85, 1.44, 0.44, 0.06, '#efe7d0'); g.fillStyle = '#1f5a5c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(wx - 1, -2.62); g.scale(0.01, 0.01); g.font = schrift(30); g.fillText('KELLER', 0, 0, 130); g.restore();
      const arm = `M${wx - 0.3} -4.400H${KORB + 0.35}M${wx - 0.1} -3.400L${KORB - 0.35} -4.300`; zug(g, arm, null, '#241812', 0.3); zug(g, arm, null, '#8a5a34', 0.19); zug(g, `M${wx - 0.1} -4.580H${KORB + 0.3}`, null, '#fbf6f0', 0.13);
      oval(g, KORB, -4.2, 0.27, 0.27, '#241812'); oval(g, KORB, -4.2, 0.17, 0.17, '#9b938a');
      // Schnee mit blauen Schatten, darin der offene Schacht mit zwei Klappen
      g.fillStyle = verlauf(g, 0, -0.1, 0, unten, '#fff4e4', '#dfe6f0', '#9fb4cf'); g.beginPath(); g.moveTo(x0, unten); for (let x = x0; x <= x0 + b + 0.5; x += 0.5) g.lineTo(x, 0.04 * Math.sin(x * 1.7)); g.lineTo(x0 + b, unten); g.fill();
      for (let i = 0; i < 16; i++) oval(g, x0 + zufall(i + 3) * b, 0.35 + zufall(i * 13) * (unten - 0.4), 0.5 + zufall(i * 7) * 1.1, 0.05 + zufall(i) * 0.07, i % 2 ? '#8ba3c644' : '#ffffff99');
      zug(g, 'M.9 .25C-.5 .5 -2.500 1 -4.500 1.700L-3 2C-1 1.300 1.500 .9 3.300 .45Z', '#7f99c055');
      zug(g, `M${KORB - 1.15} .05H${KORB + 1.15}L${KORB + 1.4} .62H${KORB - 1.4}Z`, '#17110f');
      for (const s of [-1, 1]) { const a = KORB + s * 1.15, f = KORB + s * 1.4; zug(g, `M${a} .05L${a + s * 0.75} -.72L${f + s * 0.85} -.3L${f} .62Z`, '#5f4130', '#2a1a12', 0.06); zug(g, `M${a + s * 0.35} -.3L${f + s * 0.42} .17`, null, '#9b938a', 0.07); zug(g, `M${a + s * 0.75} -.74L${f + s * 0.85} -.32`, null, '#fbf6f0', 0.12); }
    }, res * 0.85);
    B.hof.x0 = x0; B.hof.y0 = y0;
    B.lippe = blatt(3.4, 0.5, g => { zug(g, 'M0 .3Q.1 .05 .5 .12Q1.700 .24 2.900 .1Q3.300 .05 3.400 .3Q2.600 .48 1.700 .46Q.8 .48 0 .3Z', verlauf(g, 0, 0, 0, 0.5, '#fff8ee', '#e6ebf3')); });
    const haufen = d => blatt(3.6, 1.7, g => {
      const p = new Path2D(d); g.fillStyle = verlauf(g, 3.2, 0, 0.3, 1.5, '#fff8e8', '#f1eeee', '#a9bcd8'); g.fill(p); g.clip(p);
      for (let i = 0; i < 14; i++) oval(g, zufall(i + 60) * 3.6, 0.4 + zufall(i * 5 + 1) * 1.2, 0.2 + zufall(i) * 0.3, 0.07, i % 3 ? '#ffffffb0' : '#86a0c744');
    });
    B.haufen = [haufen('M.2 1.500C.5 .9 .8 .7 1.100 .5C1.400 .15 2.100 .1 2.500 .45C2.900 .7 3.100 1 3.400 1.500Z'), haufen('M0 1.500C.3 1.200 .5 .95 .9 .85C1.200 .7 1.350 .95 1.800 .9C2.200 .86 2.350 .68 2.750 .9C3.100 1.050 3.300 1.300 3.600 1.500Q1.800 1.800 0 1.500Z')];
  }

  function baueTisch() {
    const b = w / z + 4, hh = h / z + 1;
    B.stube = blatt(b, hh, g => {
      const boden = hh * 0.62, m = mauer(9, 0.6);
      for (let y = boden - 6; y > -6; y -= 6) for (let x = 0; x < b; x += KACHEL) g.drawImage(m.e, x, y, KACHEL + 0.03, 6.03);
      g.fillStyle = '#4a3222'; g.fillRect(0, boden, b, hh); for (let i = 0; i < 26; i++) zug(g, `M${b / 2 + (i - 13) * 0.9} ${boden}L${b / 2 + (i - 13) * 2.4} ${hh}`, null, '#2a1a10', 0.04); g.fillStyle = '#2b1a10'; g.fillRect(0, boden - 0.16, b, 0.2);
      for (const y of [0.55, 0.85]) { g.fillStyle = verlauf(g, 0, y, 0, y + 0.2, '#f0a26a', '#b5643a', '#4c2415'); g.fillRect(0, y, b, 0.19); } for (let x = 0.8; x < b; x += 2.7) box(g, x, 0.48, 0.16, 0.62, 0.03, '#35201a');
      const rx = b / 2 - 3.6, px = b / 2 + 1.5; // Regal mit Eingemachtem, Hausordnung
      for (const y of [boden - 2.9, boden - 1.8]) { g.fillStyle = '#6b4526'; g.fillRect(rx, y, 2.7, 0.13); g.fillStyle = '#0006'; g.fillRect(rx, y + 0.13, 2.7, 0.1); for (let i = 0; i < 7; i++) { const x = rx + 0.1 + i * 0.37, k = 0.4 + zufall(i * 3 + y) * 0.25; box(g, x, y - k, 0.27, k, 0.06, ['#a8c24a', '#c8503a', '#e0a83e', '#3f8f86', '#b9743f'][Math.floor(zufall(i + y) * 5)]); g.fillStyle = '#fff4'; g.fillRect(x + 0.04, y - k + 0.06, 0.05, k - 0.14); } }
      box(g, px, boden - 2.9, 1.5, 1.9, 0.03, '#e9dcc0'); g.fillStyle = '#7b6a55'; for (let i = 0; i < 6; i++) g.fillRect(px + 0.2, boden - 2 + i * 0.15, 0.7 + zufall(i) * 0.4, 0.05);
      g.fillStyle = '#1f5a5c'; g.textAlign = 'center'; g.translate(px + 0.75, boden - 2.5); g.scale(0.01, 0.01); g.font = schrift(25); g.fillText('HAUS-', 0, 0); g.fillText('ORDNUNG', 0, 28, 130);
    }, res * 0.75);
    const stuhl = (g, x, y, k) => { zug(g, `M${x - 0.5 * k} ${y}V${y - 1.35 * k}Q${x} ${y - 1.7 * k} ${x + 0.5 * k} ${y - 1.35 * k}V${y}`, '#5a3418', '#1f120a', 0.08); g.fillStyle = '#26150b'; for (const d of [-0.2, 0.2]) g.fillRect(x + d * k - 0.03, y - 1.35 * k, 0.07, 1.2 * k); };
    B.tisch = blatt(9.4, 5, g => {
      for (const [x, y] of [[1.9, 1.95], [3.6, 1.6], [5.8, 1.6], [7.5, 1.95]]) stuhl(g, x, y, 0.95);
      oval(g, 4.7, 4, 3.6, 0.8, '#0007'); box(g, 4.2, 2.6, 1, 1.5, 0.1, '#3a2212'); oval(g, 4.7, 2.52, 4, 1.13, '#3a2212');
      g.save(); oval(g, 4.7, 2.3, 4, 1.12, verlauf(g, 0, 1.2, 0, 3.4, '#8a5730', '#b67a44', '#9a6234')); g.clip(); for (let y = 1.3; y < 3.5; y += 0.27) zug(g, `M0 ${y}H9.4`, null, '#5b361a', 0.035); g.fillStyle = rund(g, 4.7, 2.1, 3, '#ffdf9a77', '#ffdf9a00'); g.fillRect(0, 0, 9.4, 5); g.restore();
      for (const [x, y, f] of [[1.9, 2.1, '#2f8f83'], [3, 2.85, '#d8693c'], [6.7, 2.75, '#e0b04a'], [7.6, 2.05, '#7b9fc4']]) { oval(g, x + 0.08, y + 0.03, 0.3, 0.1, '#0005'); zug(g, `M${x + 0.17} ${y - 0.4}q.27 .1 0 .28`, null, f, 0.08); box(g, x - 0.19, y - 0.5, 0.38, 0.52, 0.07, f); oval(g, x, y - 0.47, 0.16, 0.05, '#24120a'); }
      for (let i = 0; i < 9; i++) { const x = 2.2 + zufall(i + 2) * 5, y = 1.85 + zufall(i * 7) * 1.1; oval(g, x + 0.03, y + 0.03, 0.13, 0.065, '#0005'); oval(g, x, y, 0.12, 0.06, FARBEN[i][1]); oval(g, x, y - 0.01, 0.06, 0.025, '#fff6'); }
      const galgen = 'M3.900 2.230V.25M5.500 2.230V.25M3.650 .22H5.750'; oval(g, 4.8, 2.32, 0.95, 0.2, '#0005'); zug(g, galgen, null, '#1f120a', 0.25); zug(g, galgen, null, '#85552c', 0.15);
    });
    B.glocke = blatt(1.5, 1.4, g => { zug(g, 'M.75 .08C1.150 .08 1.150 .5 1.200 .8C1.230 1.010 1.320 1.110 1.430 1.220H.07C.18 1.110 .27 1.010 .3 .8C.35 .5 .35 .08 .75 .08Z', verlauf(g, 0.2, 0, 1.3, 0, '#8a5a1c', '#ffe59b', '#d99b31', '#7a4a14'), '#1d1008', 0.06); zug(g, 'M.2 1.050H1.300M.33 .68H1.170', null, '#7a4a1499', 0.05); });
    B.stuhl = blatt(2.6, 3.4, g => { stuhl(g, 1.3, 3.5, 2); });
    B.lampe = blatt(2.2, 1.1, g => { zug(g, 'M1.100 0V.3', null, '#15100d', 0.07); zug(g, 'M.8 .28H1.400L2.100 .95H.1Z', '#2f6b60', '#15100d', 0.05); oval(g, 1.1, 0.95, 0.5, 0.11, '#fff3c0'); });
    B.strahl = blatt(6, 10, g => { g.fillStyle = verlauf(g, 0, 0, 0, 10, '#ffe9bcb0', '#ffd99a40', '#ffcf8a00'); g.beginPath(); g.moveTo(2.5, 0); g.lineTo(3.5, 0); g.lineTo(6, 10); g.lineTo(0, 10); g.fill(); }, 24);
  }

  function baue() {
    w = el.clientWidth; h = el.clientHeight; B = null;
    if (!w || !h) return;
    let fein = Math.min(2, devicePixelRatio || 1) * guete;
    fein *= Math.min(1, Math.sqrt(3.4e6 / (w * h * fein * fein))); // sehr große Bildschirme: etwas weicher statt ruckelig
    cv.width = Math.round(w * fein); cv.height = Math.round(h * fein);
    z = Math.min(h / 8.5, w / 7.2);
    res = fein * z; B = {};
    B.licht = document.createElement('canvas'); B.licht.width = Math.ceil(w / 8); B.licht.height = Math.ceil(h / 8); B.l = B.licht.getContext('2d');
    B.kalt = schein('#cffff0'); B.warm = schein('#ffc873'); B.korn = blatt(1, 1, g => { g.fillStyle = rund(g, 0.5, 0.5, 0.5, '#fff6e0', '#fff6e088', '#fff6e000'); g.fillRect(0, 0, 1, 1); }, 24);
    if (schau.nr) { baueSchacht(); baueKorb(); baueHof(); } else baueTisch();
    res = fein; // ab jetzt Bildpunkte je CSS-Pixel
  }

  // ---- Zeichnen in CSS-Pixeln; cx, cy: Bildmitte der Kamera, kx, ky: Ort der Kamera, s: Maßstab der Tiefe ----
  let cx = 0, cy = 0, kx = 0, ky = 0;
  const X = (x, s = 1) => cx + (x - kx) * s * z, Y = (y, s = 1) => cy + (y - ky) * s * z;
  const lege = (b, x, y, s = 1) => c.drawImage(b.e, X(x, s), Y(y, s), b.b * s * z, b.h * s * z);
  const glimm = (g, b, x, y, r, a) => { if (a <= 0) return; g.globalAlpha = Math.min(1, a); g.drawImage(b.e, x - r, y - r, r * 2, r * 2); };
  const dreheUm = (x, y, a) => { const u = res * z; c.setTransform(u, 0, 0, u, x * res, y * res); c.rotate(a); };
  const korn = (x, y, r) => c.drawImage(B.korn.e, x - r, y - r, r * 2, r * 2);
  function dunkelheit(f) { const l = B.l; l.globalCompositeOperation = 'source-over'; l.globalAlpha = 1; l.fillStyle = f; l.fillRect(0, 0, B.licht.width, B.licht.height); l.globalCompositeOperation = 'lighter'; return l; }
  // Neon: alle zucken genau mit der Tonspur, jede dritte hat dazu einen trägen Wackelkontakt
  function neon(n) {
    if (calm) return 0.9;
    let an = n % 3 === 1 && zufall(Math.floor(t * 1.6 + n * 0.37) + n * 17) < 0.4 ? 0.3 : 1;
    for (const f of FAHRT.flackern) if (t >= f && t < f + 0.24) an *= 0.3;
    return an;
  }
  const roehre = n => 1.6 + n * 3.6, ROEHREN = Math.ceil((weg0 + 1) / 3.6);
  function korbHoehe() { const k = klemm((t - FAHRT.ruck) / (KLAPPE + 0.2 - FAHRT.ruck), 0, 1); return weg0 * (1 - (0.35 * k + 0.65 * k ** 1.7)) + 0.9; }

  const blick = { x: 0, y: 0 }, figur = { farbe: 0, skin: 0, x: 0, y: 0, r: 0.62, zeit: 0, ruhig: calm, blick };
  function malKorb(x, y, winkel, besetzt, drehpunkt) { // x, y: Boden des Korbs
    c.save(); dreheUm(X(x), Y(y + drehpunkt), winkel); c.translate(0, -drehpunkt);
    for (let i = 0; i < 20; i++) c.drawImage(B.kette.e, -0.12, -3.6 - i * 0.58, 0.24, 0.6);
    c.drawImage(B.korb[0].e, -1.3, -3.35, 2.6, 3.4);
    if (besetzt) { c.save(); c.rotate(-winkel * 0.6); figur.x = 0; figur.y = -0.28; malFigur(c, figur); c.restore(); }
    c.drawImage(B.korb[1].e, -1.3, -1.4, 2.6, 1.5); c.drawImage(B.laterne.e, 0.73, -1.75, 0.5, 0.8);
    c.restore();
  }
  function flaeche(y, r, f, rand) { // waagerechte Ebene quer durch den Schacht, bis an den Bildrand
    const yy = Y(y, HINTEN);
    if (r > 0 ? yy > h : yy < 0) return;
    const s = Math.max(HINTEN, Math.abs(rand - cy) / Math.max(0.01, r * (y - ky) * z));
    c.fillStyle = f; c.beginPath(); c.moveTo(X(-HALB, HINTEN), yy); c.lineTo(X(HALB, HINTEN), yy); c.lineTo(X(HALB, s), rand); c.lineTo(X(-HALB, s), rand); c.fill();
  }

  function malSchacht(dt) {
    const y = korbHoehe(), a0 = calm ? 0.012 : 0.05 + 0.07 * Math.exp(-t * 0.5), a = a0 * (Math.sin(t * 2.5) + 0.35 * Math.sin(t * 5.3 + 1)), ruck = calm || t < FAHRT.ruck ? 0 : Math.exp((FAHRT.ruck - t) * 5);
    kx = calm ? 0 : Math.sin(t * 1.3) * 0.13; ky = y - 1.35 + ruck * 0.16 * Math.sin(t * 46); cx = w / 2; cy = h * 0.43;
    const grund = weg0 + 1.5, oben = Math.max(0, ky - cy / (HINTEN * z)), unten = Math.min(grund, ky + (h - cy) / (HINTEN * z));
    c.fillStyle = '#0c0807'; c.fillRect(0, 0, w, h);
    for (let n = Math.floor(oben / 6); n * 6 < unten; n++) lege(B.wand, -HALB, n * 6, HINTEN);
    for (let n = 0; n < SOHLEN.length; n++) { const q = 2.6 + (SOHLEN.length - 1 - n) * (weg0 - 2) / SOHLEN.length, links = n % 2 ? 0.55 : -2.2; if (q > oben - 2 && q < unten) { lege(B.sohlen[n], links, q, HINTEN); if (n < 3) lege(B.nische, links < 0 ? 0.35 : -2.3, q - 0.2, HINTEN); } }
    for (let n = 0; n < ROEHREN; n++) { const yy = Y(roehre(n), HINTEN), x = X(0, HINTEN), b = 1.9 * HINTEN * z, d = 0.13 * HINTEN * z; if (yy < -z || yy > h + z) continue; c.fillStyle = '#1d2424'; c.fillRect(x - b / 2 - d, yy - d * 1.3, b + 2 * d, d * 2.6); c.fillStyle = '#5f706c'; c.fillRect(x - b / 2, yy - d / 2, b, d); c.globalAlpha = neon(n); c.fillStyle = '#f4fffb'; c.fillRect(x - b / 2, yy - d / 2, b, d); c.globalAlpha = 1; }
    // Seitenwände: schmale Streifen mit wachsendem Maßstab ergeben echte Flucht
    const breit = Math.max(3, z * 0.1), q = B.seite.e.width / KACHEL;
    for (let r = HALB * HINTEN * z; r < w / 2 + Math.abs(kx) * 4 * z + breit; r += breit) {
      const s = r / (HALB * z), u = ((TIEF - FERN / s) % KACHEL + KACHEL) % KACHEL, u2 = FERN / s - FERN / (s + breit / (HALB * z)), sw = Math.max(1, Math.min(u2 * q, B.seite.e.width - u * q)), su = Math.min(u * q, B.seite.e.width - 1), hh = 6 * s * z;
      for (let n = Math.floor(Math.max(0, ky - cy / (s * z)) / 6), bis = Math.min(grund, ky + (h - cy) / (s * z)); n * 6 < bis; n++) { const yy = Y(n * 6, s); c.drawImage(B.seite.e, su, 0, sw, B.seite.e.height, cx - r - breit - kx * s * z, yy, breit + 1, hh); c.drawImage(B.seite.e, su, 0, sw, B.seite.e.height, cx + r - kx * s * z, yy, breit + 1, hh); }
    }
    flaeche(grund, 1, '#2a211c', h);
    if (Y(grund - 1, 0.85) < h) { lege(B.kohle, -3.5, grund - 1, 0.85); lege(B.kohle, 1, grund - 0.9, 0.9); }
    flaeche(0, -1, '#2e1f15', 0); // Unterseite der Kellerklappe
    const auf = sanft((t - KLAPPE) / 0.22), bisY = Math.min(grund, ky + (h - cy) / z);
    for (let n = Math.floor(Math.max(0, ky - cy / z) / 2); n * 2 < bisY; n++) { lege(B.schiene, -2.27, n * 2); lege(B.schiene, 1.77, n * 2); }
    blick.x = t < 1 ? 0.2 : Math.sin(t * 1.7); blick.y = t > 3.4 ? -0.9 : Math.sin(t * 1.1) * 0.5;
    malKorb(0, y, a, true, -5);
    // Licht: kleine Karte aus Lampen, mal Bild. nah: der Morgen sickert durch die Ritzen
    const l = dunkelheit('#3b3a4c'), f = B.licht.width / w, lx = X(0.98 + a * -3.7), ly = Y(y - 1.3), nah = sanft(1 - ky / 7);
    for (let n = 0; n < ROEHREN; n++) glimm(l, B.kalt, X(0, HINTEN) * f, Y(roehre(n) + 0.2, HINTEN) * f, 4.6 * z * f, neon(n) * 0.85);
    glimm(l, B.warm, lx * f, ly * f, 3.3 * z * f, 0.85); glimm(l, B.warm, cx * f, Y(0) * f, (4 + 8 * auf) * z * f, nah * (0.45 + auf));
    c.globalCompositeOperation = 'multiply'; c.drawImage(B.licht, 0, 0, w, h);
    // Was selbst leuchtet
    c.globalCompositeOperation = 'lighter';
    for (let n = 0; n < ROEHREN; n++) { const yy = Y(roehre(n), HINTEN); if (yy > -2 * z && yy < h + 2 * z) glimm(c, B.kalt, X(0, HINTEN), yy, 1.9 * z, neon(n) * 0.26); }
    glimm(c, B.warm, lx, ly, 0.7 * z, 0.45);
    if (nah > 0) {
      const b = 2.2 * HINTEN * z, yy = Y(0, HINTEN);
      c.globalAlpha = nah * 0.8; c.fillStyle = '#ffdca0'; if (yy > 0) c.fillRect(X(0) - 1.5, 0, 3, yy);
      c.globalAlpha = nah * (0.4 + 0.6 * auf); c.drawImage(B.strahl.e, cx - b * (1.4 + auf), yy, b * (2.8 + 2 * auf), 8 * z);
      if (auf > 0 && yy > 0) { c.globalAlpha = auf; c.fillStyle = '#fff0cc'; c.beginPath(); c.moveTo(cx - b * auf, yy); c.lineTo(cx + b * auf, yy); c.lineTo(cx + b * auf * 4, 0); c.lineTo(cx - b * auf * 4, 0); c.fill(); }
    }
    for (let i = 0; i < 46; i++) { const s = 0.75 + (i % 3) * 0.4, sp = h + 30, yy = ((zufall(i + 200) * sp * 3 - (ky + t * 0.12) * s * z) % sp + sp) % sp - 15; c.globalAlpha = 0.32 + 0.22 * Math.sin(t * 1.4 + i * 2); korn(w * zufall(i + 300) + Math.sin(t * 0.7 + i) * 9, yy, (0.03 + 0.03 * (i % 3)) * z); } // Staub in drei Tiefen
    if (!calm && t > 0.3 && t < KLAPPE && dt > 0 && zufall(Math.floor(t * 30)) > 0.75) { const s = zufall(Math.floor(t * 2.2)) > 0.5 ? 1 : -1; for (let i = 0; i < 3; i++) wirf(s * 1.78, y - 0.9, -s * (0.6 + Math.random() * 2.6), Math.random() * 2.5 - 1.2, 0.35 + Math.random() * 0.5, 0); }
    teilchen(dt);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    if (!calm) for (let n = 0; n < 3; n++) { const yy = Y(1.5 + n * 6.3, 1.9); if (yy > -z && yy < h + z) { c.fillStyle = '#080605'; c.fillRect(0, yy, w, 0.34 * z); c.fillStyle = '#2b2522'; c.fillRect(0, yy, w, 0.05 * z); } } // Streben dicht vor dem Auge
    blende(sanft((t - KLAPPE - 0.04) / 0.24));
  }
  function blende(a) { if (a <= 0) return; c.globalAlpha = a; c.fillStyle = '#fff3d8'; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
  function teilchen(dt) {
    for (let i = 0; i < MAX * 7; i += 7) {
      if (P[i + 4] >= P[i + 5]) continue;
      const schnee = P[i + 6] === 1, k = 1 - (P[i + 4] += dt) / P[i + 5];
      P[i + 3] += (schnee ? 7 : 9) * dt; P[i] += P[i + 2] * dt; P[i + 1] += P[i + 3] * dt;
      if (k <= 0) continue;
      const x = X(P[i]), y = Y(P[i + 1]);
      c.globalAlpha = k;
      if (schnee) korn(x, y, 0.13 * z * (0.5 + k * 0.5));
      else { c.strokeStyle = k > 0.55 ? '#fff0b8' : '#ff9a3c'; c.lineWidth = Math.max(1, 0.035 * z); c.beginPath(); c.moveTo(x, y); c.lineTo(x - P[i + 2] * 0.045 * z, y - P[i + 3] * 0.045 * z); c.stroke(); }
    }
    c.globalAlpha = 1;
  }

  function malHof(dt) {
    const k = t - RAUS, H = B.hof;
    cx = w / 2; cy = h * 0.6; kx = calm ? 0 : mix(-0.25, 0.12, sanft(k / 1.3)); ky = calm || t < PLUMPS ? 0 : Math.exp((PLUMPS - t) * 9) * 0.1 * Math.sin(t * 60);
    c.drawImage(H.e, X(H.x0), Y(H.y0), H.b * z, H.h * z);
    // Korb schießt heraus, hält mit einem Ruck, kippt
    const e = klemm(k / 0.34, 0, 1), y = mix(2.6, -0.75, 1 - (1 - e) ** 3), nachher = Math.max(0, t - FLUG - 0.1), kipp = 0.62 * sanft((t - KIPP) / 0.16) * Math.exp(-nachher * 1.9) * (calm ? 1 : Math.cos(nachher * 6)), fliegt = t >= FLUG;
    c.save(); c.beginPath(); c.rect(0, Y(-4.1), w, 4.6 * z); c.clip(); blick.x = 0.7; blick.y = -0.4; malKorb(KORB, y, kipp, !fliegt, -3.1); c.restore();
    lege(B.lippe, KORB - 1.7, 0.42);
    lege(B.haufen[0], HAUFEN - 1.8, -1.05);
    if (fliegt) {
      const f = klemm((t - FLUG) / (PLUMPS - FLUG), 0, 1), nach = Math.max(0, t - PLUMPS), druck = f < 1 ? 0 : Math.exp(-nach * 7) * Math.cos(nach * 22) * (calm ? 0.05 : 0.22);
      const dreh = f < 1 ? (calm ? 0.2 : TAU + 0.22) * f : 0.22 + (calm ? 0 : Math.sin(nach * 16) * 0.05 * Math.exp(-nach * 1.5));
      c.save(); dreheUm(X(mix(KORB + 0.7, HAUFEN, f)), Y(mix(-1.5, 0.35, f) - Math.sin(Math.PI * f) * 1.7 - 0.9), dreh); c.scale(1 + druck, 1 - druck); c.translate(0, 0.9); c.beginPath(); c.rect(-3, -6, 6, 6.15); c.clip();
      figur.x = figur.y = 0; blick.x = f < 1 ? 1 : -1; blick.y = f < 1 ? 0.6 : 0.1; malFigur(c, figur);
      c.restore();
      if (f >= 1 && !gelandet) { gelandet = true; for (let i = 0; i < (calm ? 20 : 70); i++) { const q = -Math.PI * (0.08 + Math.random() * 0.84), v = 1.6 + Math.random() * 3.6; wirf(HAUFEN + Math.cos(q) * 0.8, -0.3, Math.cos(q) * v, Math.sin(q) * v * 1.15, 0.6 + Math.random() * 0.7, 1); } }
    }
    lege(B.haufen[1], HAUFEN - 1.8, -1.05);
    teilchen(dt);
    c.globalAlpha = 0.85;
    for (let i = 0; i < 60; i++) { const s = 0.5 + (i % 4) * 0.3; korn((zufall(i + 30) * w + Math.sin(t * 0.9 + i) * 14 * s + w) % w, (zufall(i + 90) * h + t * 42 * s) % (h + 12) - 6, 0.05 * z * s + 1); }
    c.globalCompositeOperation = 'lighter'; glimm(c, B.warm, X(2.7), Y(-2.1), 4.5 * z, 0.16); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    blende(1 - sanft(k / 0.38));
  }

  // ---- Niemand fliegt: leerer Stammtisch, die Glocke schwingt aus ----
  function malStube() {
    const pan = calm ? 0 : mix(-1.5, 0.9, sanft(t / 6.6)), st = B.stube;
    cx = w / 2; cy = h * 0.43; kx = ky = 0;
    c.drawImage(st.e, cx - st.b * z / 2 - pan * 0.45 * z, -0.5 * z, st.b * z, st.h * z);
    kx = pan; lege(B.tisch, -4.7, -1.1);
    const g = (calm ? 0.1 : 0.55) * Math.exp(-t * 0.5), w0 = t * TAU / 1.95;
    c.save(); dreheUm(X(0), Y(-0.85), -g * 1.25 * Math.cos(w0 - 0.7)); c.fillStyle = '#4a2d10'; c.fillRect(-0.04, 0, 0.08, 1.15); c.beginPath(); c.arc(0, 1.2, 0.13, 0, TAU); c.fill(); dreheUm(X(0), Y(-0.85), g * Math.cos(w0)); c.drawImage(B.glocke.e, -0.75, -0.06, 1.5, 1.4); c.restore();
    lege(B.stuhl, -4.9, 0.9, 1.25); lege(B.stuhl, 2.5, 1, 1.25);
    const lx = X(calm ? 0 : Math.sin(t * 1.2) * 0.15), l = dunkelheit('#35323f'), f = B.licht.width / w;
    glimm(l, B.warm, lx * f, Y(0.6) * f, 5.4 * z * f, 1); glimm(l, B.warm, lx * f, Y(0.2) * f, 2.8 * z * f, 0.5);
    c.globalCompositeOperation = 'multiply'; c.drawImage(B.licht, 0, 0, w, h); c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.3; c.drawImage(B.strahl.e, lx - 2.7 * z, Y(-2.6), 5.4 * z, 5.6 * z); glimm(c, B.warm, lx, Y(-2.6), 1.2 * z, 0.55);
    for (let i = 0; i < 34; i++) { const q = (zufall(i + 7) + t * 0.018 * (1 + i % 3)) % 1; c.globalAlpha = 0.35 + 0.25 * Math.sin(t + i * 2); korn(lx + (zufall(i + 70) - 0.5) * (1.5 + 3.6 * q) * z + Math.sin(t * 0.6 + i) * 7, Y(-2.4 + q * 4.8), (0.025 + 0.015 * (i % 3)) * z); }
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    const hoch = Y(-3.5); c.fillStyle = '#15100d'; c.fillRect(lx - 1.5, 0, 3, Math.max(0, hoch)); c.drawImage(B.lampe.e, lx - 1.1 * z, hoch, 2.2 * z, 1.1 * z);
  }

  // ---- Pappschild ----
  function texte() {
    const r = schau, zwei = game.regeln?.verraeter === 2 && game.leute.size >= 7;
    if (!r.nr) { satz1 = 'Niemand fliegt raus.'; satz2 = r.grund === 'gleichstand' ? 'Gleichstand, der Aufzug bleibt unten.' : 'Es gab keine Mehrheit für einen Rauswurf.'; halt = 0; return; }
    satz1 = `${r.name} war ${r.verraeter ? zwei ? 'ein' : 'der' : 'kein'} Verräter.`; halt = [...r.name].length;
    satz2 = r.rest ? `Noch ${r.rest} Verräter im Keller.` : 'Kein Verräter mehr im Keller.';
  }
  function zeile(p, zeichen, n) { p.firstChild.textContent = zeichen.slice(0, n).join(''); p.lastChild.textContent = zeichen.slice(n).join(''); }
  function schreibe() {
    const ab = schau.nr ? 2.3 : 0.9, l1 = [...satz1], l2 = [...satz2], k = (t - ab) * 21;
    const a = klemm(Math.floor(k <= halt ? k : Math.max(halt, k - 9)), 0, l1.length), b = klemm(Math.floor((t - (schau.nr ? PLUMPS - 0.9 : 2.5)) * 32), 0, l2.length); // kurze Pause nach dem Namen
    s1.parentNode.classList.toggle('weg', t < ab - 0.4);
    if (a !== n1) { zeile(s1, l1, a); if (n1 >= 0 && a % 2 && a - n1 < 4) bus.emit('klang', { was: 'tippen' }); n1 = a; if (a === l1.length) laut.textContent = satz1; }
    if (b !== n2) { zeile(s2, l2, b); n2 = b; if (b === l2.length) laut.textContent = satz1 + ' ' + satz2; }
  }

  // ---- Auf und zu ----
  function weg() {
    groesse?.disconnect(); groesse = null;
    if (film) { film.onplaying = film.onerror = null; film.pause(); film.removeAttribute('src'); film.load(); film = null; }
    if (!el) return;
    el.remove(); el = B = schau = c = cv = null;
    if (!szeneRoot.childElementCount) szeneRoot.hidden = true;
  }
  const jetzt = () => klemm(DAUER - game.rest / 1000, 0, DAUER);
  function phase() {
    weg();
    const r = game.rauswurf;
    if (game.phase !== 'rauswurf' || !r) return;
    const p = game.leute.get(r.nr);
    schau = { ...r, name: p?.name ?? 'Jemand' }; figur.farbe = p?.farbe ?? 0; figur.skin = p?.skin ?? 0;
    el = document.createElement('div'); el.className = 'verrat-raus';
    el.innerHTML = '<canvas aria-hidden="true"></canvas><div class="verrat-schild weg" aria-hidden="true"><p><span></span><u></u></p><p><span></span><u></u></p></div><div class="verrat-nur-laut" role="status"></div>';
    cv = el.firstChild; c = cv.getContext('2d', { alpha: false }); [s1, s2] = el.children[1].children; laut = el.lastChild;
    szeneRoot.append(el); szeneRoot.hidden = false;
    P.fill(0); pn = 0; n1 = n2 = -1; zaeh = 0; t = letzte = jetzt(); gelandet = t > PLUMPS + 0.3;
    texte(); zeile(s1, [...satz1], 0); zeile(s2, [...satz2], 0);
    if (r.nr && rauswurfVideo.url) {
      const v = film = document.createElement('video');
      v.muted = v.playsInline = v.autoplay = true; v.preload = 'auto'; v.setAttribute('aria-hidden', 'true');
      v.onplaying = () => { if (Math.abs(v.currentTime - t) > 0.4) v.currentTime = t; v.classList.add('da'); };
      v.onerror = () => { v.remove(); if (film === v) film = null; };
      v.src = rauswurfVideo.url; cv.after(v); v.play().catch(() => {});
    }
    baue();
    groesse = new ResizeObserver(() => { if (el && (el.clientWidth !== w || el.clientHeight !== h)) baue(); });
    groesse.observe(el);
  }
  const stopp = bus.on('phase', phase);
  return {
    update(dt, real) {
      if (!el) return;
      if (szeneRoot.hidden) szeneRoot.hidden = false;
      t = letzte = Math.max(letzte, jetzt()); // die Uhr des Gastgebers springt nie zurück
      schreibe();
      if (!B || film?.classList.contains('da')) return;
      // Dauerhaft unter 45 Bildern: gröber zeichnen, höchstens zwei Stufen
      if (real > 1 / 45 && real < 0.2) { if (++zaeh > 40 && guete > 0.6) { guete *= 0.75; zaeh = 0; baue(); } } else if (zaeh) zaeh--;
      c.setTransform(res, 0, 0, res, 0, 0);
      figur.zeit = t;
      if (!schau.nr) malStube(); else if (t < RAUS) malSchacht(dt); else malHof(dt);
    },
    dispose() { stopp(); weg(); },
  };
}
