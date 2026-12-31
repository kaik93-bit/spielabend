// Pfand-Chaos: die Energy-Dose. Form, Aufdruck, Metall und die kleine Neonwelt, die sich darin spiegelt.
// Mitte der Dose = Ursprung, Achse = y, Maße aus DOSE. Farbe je Instanz über setColorAt.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DOSE, FARBEN } from './basis.js';

export const DOSEN_FARBEN = [FARBEN.schwarz, FARBEN.orange, FARBEN.gruen, FARBEN.cyan].map(c => new THREE.Color(c));
const HELL = 0.955, LOCH = 0.985; // Zeilen im Aufdruck: blankes Metall, dunkles Trinkloch
const teile = {};

// Profile [Radius, Höhe, Zeile im Aufdruck] um die Achse drehen, jedes Profil mit eigenen weichen Normalen
function drehen(profile, n) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const p of profile) {
    const start = pos.length / 3;
    p.forEach(([r, y, v], j) => {
      const a = p[Math.max(0, j - 1)], b = p[Math.min(p.length - 1, j + 1)];
      const l = Math.hypot(b[1] - a[1], a[0] - b[0]) || 1, nr = (b[1] - a[1]) / l, ny = (a[0] - b[0]) / l;
      for (let i = 0; i <= n; i++) {
        const w = i / n * Math.PI * 2, s = Math.sin(w), c = Math.cos(w);
        pos.push(s * r, y, c * r); nor.push(s * nr, ny, c * nr); uv.push(i / n, v);
      }
    });
    for (let j = 0; j < p.length - 1; j++) for (let i = 0; i < n; i++) {
      const a = start + j * (n + 1) + i, b = a + n + 1;
      if (p[j][0]) idx.push(a, a + 1, b);
      if (p[j + 1][0]) idx.push(a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
const zeile = (g, v) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5, v); return g; };

export function dosenGeo(fein = false) {
  const key = fein ? 'fein' : 'grob';
  if (teile[key]) return teile[key];
  const { r, h } = DOSE, o = h / 2, M = HELL;
  if (!fein) return teile[key] = drehen([
    [[0, -o + 0.01, M], [r * 0.86, -o, M]],
    [[r * 0.92, -o, 0], [r, -o + 0.05, 0.1], [r, o - 0.05, 0.84], [r * 0.82, o, 0.91]],
    [[r * 0.82, o, M], [0, o - 0.012, M]],
  ], 8);
  const dose = drehen([
    [[0, -o + 0.03, M], [r * 0.66, -o + 0.006, M], [r * 0.8, -o + 0.006, M]],
    [[r * 0.8, -o + 0.006, 0], [r * 0.97, -o + 0.034, 0.05], [r, -o + 0.055, 0.1], [r, o - 0.055, 0.84], [r * 0.96, o - 0.034, 0.9]],
    [[r * 0.96, o - 0.034, M], [r * 0.82, o - 0.012, M], [r * 0.86, o, M], [r * 0.79, o, M]],
    [[r * 0.79, o, M], [r * 0.75, o - 0.016, M], [0, o - 0.013, M]],
  ], 12);
  const lasche = zeile(new THREE.TorusGeometry(r * 0.17, r * 0.055, 3, 7).rotateX(Math.PI / 2).scale(1, 1, 1.45).translate(0, o - 0.004, -r * 0.2), M);
  const loch = zeile(new THREE.CircleGeometry(r * 0.24, 7).rotateX(-Math.PI / 2).scale(1.15, 1, 1).translate(0, o - 0.0105, r * 0.4), LOCH);
  teile[key] = mergeGeometries([dose, lasche, loch]);
  for (const g of [dose, lasche, loch]) g.dispose();
  return teile[key];
}

// Aufdruck als Masken: Rot = Lack in Dosenfarbe, Grün = Helligkeit, Blau = Blitz in Gegenfarbe
function aufdruck() {
  if (teile.bild) return teile.bild;
  const c = document.createElement('canvas'), W = c.width = 512, H = c.height = 256, g = c.getContext('2d');
  const f = (r, gr, b) => `rgb(${r},${gr},${b})`;
  g.fillStyle = f(255, 200, 0); g.fillRect(0, 0, W, H);
  for (const x of [0, W / 2]) {
    g.save(); g.translate(x, 0);
    // schräge Zacken unten und oben
    g.fillStyle = f(255, 105, 0);
    g.beginPath(); g.moveTo(0, 256); g.lineTo(0, 205);
    for (let i = 0; i < 8; i++) { g.lineTo(i * 32 + 22, 186); g.lineTo(i * 32 + 32, 212); }
    g.lineTo(256, 256); g.fill();
    g.fillStyle = f(0, 225, 0); g.fillRect(0, 36, 256, 5); g.fillRect(0, 238, 256, 6);
    // Blitz
    g.beginPath();
    [[142, 48], [88, 128], [122, 128], [98, 196], [172, 106], [134, 106], [166, 48]].forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b));
    g.closePath(); g.lineJoin = 'round';
    g.strokeStyle = f(0, 245, 0); g.lineWidth = 12; g.stroke();
    g.fillStyle = f(0, 255, 255); g.fill();
    // Schriftzug quer zur Dose, wie bei schmalen Dosen üblich
    g.fillStyle = f(0, 250, 0); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.translate(222, 128); g.rotate(-Math.PI / 2);
    g.font = '900 38px Arial, sans-serif'; g.fillText('KELLER', 0, -10, 150);
    g.font = '700 20px Arial, sans-serif'; g.fillText('ENERGY', 0, 18, 120);
    g.restore();
  }
  g.fillStyle = f(0, 215, 0); g.fillRect(0, 0, W, 21);   // blankes Metall
  g.fillStyle = f(0, 8, 0); g.fillRect(0, 0, W, 7);      // Trinkloch
  const t = teile.bild = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

export function dosenMat() {
  if (teile.mat) return teile.mat;
  const m = teile.mat = new THREE.MeshStandardMaterial({ map: aufdruck(), metalness: 0.72, roughness: 0.3, envMapIntensity: 1.25 });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec3 druck = texture2D( map, vMapUv ).rgb;')
      .replace('#include <color_fragment>', `
        vec3 lack = diffuseColor.rgb;
        #ifdef USE_COLOR
          lack *= vColor.rgb;
        #endif
        float tief = max( lack.r, max( lack.g, lack.b ) );
        vec3 blitz = tief < 0.03 ? vec3( 1.0, 0.24, 0.05 ) : vec3( 0.012, 0.013, 0.02 );
        vec3 blank = mix( vec3( druck.g * druck.g ), blitz, druck.b );
        diffuseColor.rgb = mix( blank, lack * ( 0.25 + druck.g ), druck.r );`);
  };
  m.customProgramCacheKey = () => 'pfand-dose';
  return m;
}
export function goldMat() {
  return teile.gold ??= new THREE.MeshStandardMaterial({ color: '#ffc540', emissive: '#ff9d1a', emissiveIntensity: 0.55, metalness: 1, roughness: 0.16, envMapIntensity: 2.2 });
}

// Umgebungslicht: ein dunkler Raum mit Neonflächen, einmal gerechnet. Ohne das wäre Metall schwarz.
export function umgebung(renderer) {
  const s = new THREE.Scene(), geo = new THREE.PlaneGeometry(1, 1), mats = [];
  const flaeche = (farbe, kraft, x, y, z, b, h) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(farbe).multiplyScalar(kraft), side: THREE.DoubleSide });
    const p = new THREE.Mesh(geo, m); p.position.set(x, y, z); p.scale.set(b, h, 1); p.lookAt(0, 0, 0); mats.push(m); s.add(p);
  };
  s.background = new THREE.Color('#1b2030');
  flaeche('#fff1dc', 9, 3, 8, 5, 7, 2.2);        // Deckenlampen
  flaeche('#e6efff', 5, -5, 9, -1, 6, 1.6);
  flaeche('#ff7a47', 9, -9, 2.5, 3, 1.4, 8);     // Neon links orange, rechts grün
  flaeche('#35f08f', 7, 9, 2.5, 2, 1.4, 8);
  flaeche('#4fd0e6', 4, 2, 3, -10, 9, 2);
  flaeche('#8a7f78', 0.8, 0, -6, 0, 20, 20);     // Boden
  const p = new THREE.PMREMGenerator(renderer), ziel = p.fromScene(s, 0.02);
  p.dispose(); geo.dispose(); for (const m of mats) m.dispose();
  return ziel; // ziel.texture für scene.environment, ziel.dispose() am Ende
}

export function freeDosen() { for (const k of Object.keys(teile)) { teile[k].dispose(); delete teile[k]; } }
