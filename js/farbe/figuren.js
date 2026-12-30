// Keller-Farbchaos: die Gegner als mehrteilige Kellerkinder mit Weste, Maske und Blaster.
// Jede Figur ist EIN Netz mit Knochen: Geometrie, Prägung und Programm teilen sich alle, eigen sind nur Bemalung und Knochen.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { skin, cleanFig } from '../figur.js';
import { COLORS } from '../util.js';
import { R, canSee } from './basis.js';
import { ARENA } from './arena.js';
import { MODELS, loadModel, disposeModel } from './modelle.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
const ease = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const near = a => Math.atan2(Math.sin(a), Math.cos(a)); // Winkel auf -PI..PI
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

// ---- Bemalung: ein Blatt je Figur, alle Netze greifen auf dieselben Felder zu [x, y, Breite, Höhe] ----
const SHEET = [1024, 512];
const T = {
  face: [0, 0, 320, 320], back: [320, 0, 192, 192], logo: [320, 192, 192, 192], sleeve: [512, 0, 256, 256], pants: [768, 0, 256, 256],
  vest: [512, 256, 256, 256], rubber: [768, 256, 128, 128], glove: [896, 256, 128, 128], metal: [768, 384, 64, 64], paint: [832, 384, 64, 64],
  dark: [896, 384, 64, 64], strap: [960, 384, 64, 64], sole: [768, 448, 64, 64], skin: [832, 448, 64, 64], cape: [896, 448, 128, 64],
  camo: [0, 320, 320, 192], belt: [320, 384, 192, 64], light: [320, 448, 64, 64],
};
const sheet = () => { const cv = document.createElement('canvas'); [cv.width, cv.height] = SHEET; return cv; };
function box(c, name, fill) {
  const [x, y, w, h] = T[name];
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y);
  if (fill) { c.fillStyle = fill; c.fillRect(0, 0, w, h); }
  return [w, h];
}
// Webart und Nähte als Grauwerte, einmal für alle (Prägung)
function drawBump(cv) {
  const c = cv.getContext('2d');
  c.fillStyle = '#808080'; c.fillRect(0, 0, ...SHEET);
  for (const [name, step] of [['sleeve', 6], ['pants', 5], ['camo', 5], ['strap', 5], ['belt', 5], ['glove', 7]]) {
    const [w, h] = box(c, name);
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) { c.fillStyle = (x / step + y / step) % 2 ? '#929292' : '#6e6e6e'; c.fillRect(x, y, step - 1, step - 1); }
    c.restore();
  }
  for (const name of ['vest', 'logo']) { // Schlaufenband
    const [w, h] = box(c, name, '#7a7a7a');
    for (let y = 10; y < h; y += 26) {
      c.fillStyle = '#b4b4b4'; c.fillRect(0, y, w, 14);
      c.fillStyle = '#3c3c3c'; c.fillRect(0, y + 14, w, 3);
      for (let x = 8; x < w; x += 26) { c.fillStyle = '#4c4c4c'; c.fillRect(x, y, 3, 14); }
    }
    c.restore();
  }
  const [w, h] = box(c, 'rubber');
  for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) { c.fillStyle = '#5a5a5a'; c.fillRect(x, y, 4, 16); c.fillRect(x, y, 16, 4); }
  c.restore();
}
const picture = svg => new Promise((ok, no) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = no;
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
});
let speck; // feines Korn, das über allen Stoffen liegt
function grain(c, w, h, a) {
  if (!speck) {
    speck = document.createElement('canvas'); speck.width = speck.height = 128;
    const q = speck.getContext('2d');
    for (let i = 0; i < 5200; i++) { q.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.22)'; q.fillRect(Math.random() * 128, Math.random() * 128, 1.5, 1.5); }
  }
  c.globalAlpha = a; c.fillStyle = c.createPattern(speck, 'repeat'); c.fillRect(0, 0, w, h); c.globalAlpha = 1;
}
const SHIRT = ['', '#e4dcc6', '#f1eee4', '#2f2e40', '#ffd23f', ''];
function drawSheet(cv, fig, color, faces) {
  const c = cv.getContext('2d'), body = COLORS[fig.c], shirt = SHIRT[fig.o] || body;
  const flat = (name, fill, a = 0.5) => { const [w, h] = box(c, name, fill); grain(c, w, h, a); c.restore(); };
  c.globalAlpha = 1;
  flat('skin', body, 0.12); flat('metal', '#a9b2bc', 0.4); flat('paint', color, 0.1); flat('dark', '#272c34', 0.25); flat('light', '#eef2f5', 0.2);
  flat('strap', '#4a525e', 0.35); flat('sole', '#0f1114', 0.6); flat('rubber', '#3a4049', 0.3); flat('glove', '#454c57', 0.35); flat('belt', '#6b5640', 0.35); flat('cape', '#4a3880', 0.12);
  // Kopf: nur der runde Ausschnitt der flachen Figur, außen Körperfarbe
  ['face', 'back'].forEach((name, i) => {
    const [w, h] = box(c, name, body);
    if (faces) { c.beginPath(); c.arc(w / 2, h / 2, w * 0.468, 0, 7); c.clip(); c.drawImage(faces[i], (50 - 27) * 2.56, (54 - 27) * 2.56, 54 * 2.56, 54 * 2.56, 0, 0, w, h); }
    c.restore();
  });
  // Ärmel und Rumpf je nach Oberteil
  let [w, h] = box(c, 'sleeve', shirt);
  if (fig.o === 2) { c.fillStyle = '#26355f'; for (let y = 14; y < h; y += 44) c.fillRect(0, y, w, 22); }
  if (fig.o === 4) { c.fillStyle = '#23202c'; c.fillRect(w * 0.2, 0, 14, h); c.fillRect(w * 0.7, 0, 14, h); }
  if (fig.o === 1) { c.fillStyle = 'rgba(110,95,60,.35)'; for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 3, h); }
  c.fillStyle = color; c.fillRect(0, h * 0.62, w, 9);
  grain(c, w, h, 0.2); c.restore();
  // Hose: dunkles Fleckmuster mit ein paar Farbspritzern
  const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(fig.c * 977 + 31);
  for (const [name, tones] of [['pants', ['#66717f', '#4d5663', '#7f8b99', '#414955']], ['camo', ['#66717f', '#4d5663', '#7f8b99', '#414955']]]) {
    [w, h] = box(c, name, tones[0]);
    for (let i = 0; i < 46; i++) { c.fillStyle = tones[1 + i % 3]; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 22, 6 + rnd() * 11, rnd() * 3, 0, 7); c.fill(); }
    c.fillStyle = color;
    for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(rnd() * w, rnd() * h, 1.5 + rnd() * 4, 0, 7); c.fill(); }
    grain(c, w, h, 0.25); c.restore();
  }
  // Weste vorn: Bänder, Nähte, farbiger Saum
  const webbing = (w, h) => {
    for (let y = 10; y < h; y += 26) { c.fillStyle = '#5d6877'; c.fillRect(0, y, w, 14); c.fillStyle = '#2a3038'; c.fillRect(0, y + 14, w, 2.5); c.strokeStyle = 'rgba(210,220,230,.22)'; c.lineWidth = 1; c.setLineDash([4, 3]); c.strokeRect(-2, y + 2, w + 4, 10); c.setLineDash([]); }
  };
  [w, h] = box(c, 'vest', '#434c59');
  webbing(w, h); c.fillStyle = color; c.fillRect(0, h - 9, w, 9); grain(c, w, h, 0.25); c.restore();
  // Rücken: Farbklecks als Abzeichen
  [w, h] = box(c, 'logo', '#434c59');
  webbing(w, h); grain(c, w, h, 0.25);
  c.translate(w * 0.6, h * 0.46); c.scale(0.86, 0.86); // rechts neben der Luftflasche
  c.fillStyle = color; c.beginPath();
  for (let i = 0; i <= 40; i++) { const a = i / 40 * PI * 2, r = 42 + Math.sin(a * 5) * 9 + Math.sin(a * 9 + 1) * 7; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  c.fill();
  for (const [x, y, r] of [[-62, -34, 7], [58, 30, 9], [-50, 48, 6], [46, -52, 6]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  c.fillStyle = '#14171c'; c.font = '900 50px "Segoe UI",system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('KK', 0, 3);
  c.restore();
}

// ---- Baukasten: Teile werden zu einem Netz verschmolzen ----
// Stoffwerte [Rauheit, Metall, Leuchten in Spielerfarbe]
const CLOTH = [0.92, 0, 0], SKIN = [0.5, 0, 0], RUBBER = [0.72, 0.05, 0], PLASTIC = [0.38, 0.1, 0], METAL = [0.28, 0.9, 0], GLOW = [0.4, 0, 1], TINT = [0.35, 0.05, 0.22];
const B = { root: 0, torso: 1, head: 2, arms: 3, hipL: 4, kneeL: 5, footL: 6, hipR: 7, kneeR: 8, footR: 9, cape: 10 };
const HEAD = 1.42, HEAD_R = 0.255, ARM_Y = 1.07;
const TALL = [0, 0.06, 0.24, 0.12, 0.3, 0.26, 0.12, 0]; // so weit ragt der Hut über den Kopf, danach richtet sich das Namensschild
const JOINT = [[0, 0.7, 0], [0, 0.76, 0], [0, 1.18, 0], [0, ARM_Y, 0], [0.105, 0.68, 0], [0.115, 0.39, 0.012], [0.12, 0.1, 0], [-0.105, 0.68, 0], [-0.115, 0.39, 0.012], [-0.12, 0.1, 0], [0, 1.1, -0.17]];
const PARENT = [-1, 0, 1, 1, 0, 4, 5, 0, 7, 8, 1];

// Querschnitte [y, Halbbreite, Halbtiefe, z-Mitte, x-Mitte] zu einer Haut verbinden. from/to: Winkel, 0 = vorn
function loft(rings, { seg = 16, n = 2.4, from = -PI, to = PI, tuck = 0 } = {}) {
  const open = to - from < PI * 2 - 1e-6, cols = seg + 1 + (tuck ? 2 : 0), pos = [], uv = [], idx = [], len = [0];
  for (let j = 1; j < rings.length; j++) len[j] = len[j - 1] + Math.hypot(rings[j][0] - rings[j - 1][0], rings[j][1] - rings[j - 1][1]);
  rings.forEach(([y, rx, rz, cz = 0, cx = 0], j) => {
    for (let i = 0; i < cols; i++) {
      const edge = tuck && (i === 0 || i === cols - 1), k = clamp((i - (tuck ? 1 : 0)) / seg, 0, 1), a = from + (to - from) * k, s = Math.sin(a), c = Math.cos(a), f = edge ? 1 - tuck : 1;
      pos.push(cx + Math.sign(s) * Math.abs(s) ** (2 / n) * rx * f, y, cz + Math.sign(c) * Math.abs(c) ** (2 / n) * rz * f);
      uv.push(k, len[j] / (len.at(-1) || 1));
    }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i, b = a + 1, c = b + cols, d = a + cols; idx.push(a, b, c, a, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (!open) { // Naht glätten
    const q = g.attributes.normal, a = V(), b = V();
    for (let j = 0; j < rings.length; j++) { const l = j * cols, r = l + cols - 1; a.fromBufferAttribute(q, l).add(b.fromBufferAttribute(q, r)).normalize(); q.setXYZ(l, a.x, a.y, a.z); q.setXYZ(r, a.x, a.y, a.z); }
  }
  return g;
}
// Glied mit runden Enden zwischen zwei Punkten
function limb(a, b, ra, rb, seg = 10) {
  const d = b.clone().sub(a), l = d.length(), rings = [];
  for (let i = 0; i <= 2; i++) { const w = i / 2 * PI / 2; rings.push([-ra * Math.cos(w), ra * Math.sin(w) + 1e-4, ra * Math.sin(w) + 1e-4]); }
  for (let i = 0; i <= 2; i++) { const w = i / 2 * PI / 2; rings.push([l + rb * Math.sin(w), rb * Math.cos(w) + 1e-4, rb * Math.cos(w) + 1e-4]); }
  return loft(rings, { seg, n: 2 }).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z);
}
// Kiste mit runden Kanten
function block(w, h, d, r = 0.015, turn = [0, 0, 0], at = [0, 0, 0]) {
  const k = r > 0.0065 ? 3 : 1; // winzige Teile bleiben einfache Kisten
  const g = new THREE.BoxGeometry(w, h, d, k, k, k), p = g.attributes.position, n = g.attributes.normal, q = V(), e = V(), half = [w / 2, h / 2, d / 2];
  if (k > 1) for (let i = 0; i < p.count; i++) {
    // die mittleren Unterteilungen an den Rand der Rundung rücken
    for (let a = 0; a < 3; a++) { const v = p.getComponent(i, a), s = Math.sign(v); q.setComponent(a, Math.abs(Math.abs(v) - half[a]) < 1e-5 ? v : s * (half[a] - r)); }
    for (let a = 0; a < 3; a++) e.setComponent(a, clamp(q.getComponent(a), r - half[a], half[a] - r));
    q.sub(e);
    if (q.lengthSq() > 1e-12) { q.normalize(); n.setXYZ(i, q.x, q.y, q.z); }
    p.setXYZ(i, e.x + q.x * r, e.y + q.y * r, e.z + q.z * r);
  }
  return g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at));
}
const tube = (pts, r, closed = false, n = 18, seg = 5) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), n, r, seg, closed);
const can = (ra, rb, h, at, turn = [0, 0, 0], seg = 10) => new THREE.CylinderGeometry(ra, rb, h, seg).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at));
const orb = (r, at, s = [1, 1, 1], a = 12, b = 8) => new THREE.SphereGeometry(r, a, b).scale(...s).translate(...at);

function merge(parts) {
  let nv = 0, ni = 0;
  for (const { geo } of parts) { nv += geo.attributes.position.count; ni += geo.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), stuff = new Float32Array(nv * 3), bone = new Uint16Array(nv * 4), weight = new Float32Array(nv * 4), idx = new Uint32Array(ni);
  let v = 0, i = 0;
  for (const { geo, tile, look, at, rep } of parts) {
    const p = geo.attributes, [x, y, w, h] = T[tile], pad = 4;
    pos.set(p.position.array, v * 3); nor.set(p.normal.array, v * 3);
    for (let k = 0; k < p.position.count; k++) {
      const u = clamp(p.uv.getX(k), 0, 1), t = clamp(p.uv.getY(k), 0, 1);
      uv[(v + k) * 2] = (x + pad + u * (w - pad * 2) * rep) / SHEET[0];
      uv[(v + k) * 2 + 1] = 1 - (y + h - pad - t * (h - pad * 2) * rep) / SHEET[1];
      stuff.set(look, (v + k) * 3);
      bone[(v + k) * 4] = at; weight[(v + k) * 4] = 1;
    }
    for (let k = 0; k < geo.index.count; k++) idx[i + k] = geo.index.getX(k) + v;
    v += p.position.count; i += geo.index.count;
    geo.dispose();
  }
  const g = new THREE.BufferGeometry();
  for (const [name, arr, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['stuff', stuff, 3], ['skinIndex', bone, 4], ['skinWeight', weight, 4]]) g.setAttribute(name, new THREE.BufferAttribute(arr, n));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(V(0, 0.9, 0), 1.6);
  return g;
}

// ---- Der Körper in Zielhaltung, Blick nach +z (die rechte Hand liegt bei -x) ----
const ball = (az, el, r) => V(Math.sin(az) * Math.cos(el) * r, HEAD + Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r);
const RIM = { az: 1.0, el: 0.66, mid: -0.3, r: HEAD_R * 1.12, n: 2.8 }; // Maskenscheibe: Halbwinkel, Mitte, Abstand
const rimAt = (a, k = 1, r = RIM.r) => { const c = Math.cos(a), s = Math.sin(a); return ball(Math.sign(c) * Math.abs(c) ** (2 / RIM.n) * RIM.az * k, RIM.mid + Math.sign(s) * Math.abs(s) ** (2 / RIM.n) * RIM.el * k, r); };
const HAND = { r: V(-0.1, 0.975, 0.27), l: V(0.0, 0.985, 0.47) };
function bodyGeometry() {
  const parts = [], add = (at, tile, look, geo, rep = 1) => parts.push({ geo, tile, look, at: B[at], rep });
  // Kopf: Halbkugeln, flach von vorn und hinten bemalt
  for (const back of [false, true]) {
    const g = new THREE.SphereGeometry(HEAD_R, 14, 18, back ? PI : 0, PI), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / HEAD_R * 0.47 * (back ? -1 : 1), 0.5 + p.getY(i) / HEAD_R * 0.47);
    add('head', back ? 'back' : 'face', SKIN, g.translate(0, HEAD, 0));
  }
  add('head', 'skin', SKIN, loft([[1.12, 0.085, 0.08], [1.24, 0.08, 0.075]], { seg: 12, n: 2 }));
  // Maske: Rahmen, Leuchtlinie, Riemen mit Schnallen, Kinnschutz mit Filter
  const ring = (k, r) => Array.from({ length: 28 }, (_, i) => rimAt(i / 28 * PI * 2, k, r));
  add('head', 'dark', RUBBER, tube(ring(1, HEAD_R * 1.075), 0.017, true, 40, 6));
  add('head', 'paint', GLOW, tube(ring(1.035, HEAD_R * 1.13), 0.0055, true, 40, 4));
  for (const s of [-1, 1]) {
    add('head', 'strap', CLOTH, tube(Array.from({ length: 7 }, (_, i) => ball(s * (RIM.az + 0.02 + i / 6 * (PI - RIM.az - 0.02)), -0.18 + i * 0.03, HEAD_R * 1.02)), 0.016, false, 16, 6));
    add('head', 'metal', METAL, can(0.026, 0.026, 0.02, ball(s * 1.12, -0.19, HEAD_R * 1.05).toArray(), [0, 0, PI / 2]));
    add('head', 'paint', GLOW, can(0.013, 0.013, 0.024, ball(s * 1.12, -0.19, HEAD_R * 1.055).toArray(), [0, 0, PI / 2]));
    const f = ball(s * 0.5, -1.02, HEAD_R * 1.06).toArray();
    add('head', 'dark', PLASTIC, can(0.036, 0.042, 0.045, f, [1.25, 0, -s * 0.35]));
    add('head', 'metal', METAL, can(0.026, 0.026, 0.05, f, [1.25, 0, -s * 0.35]));
  }
  // Rumpf mit Oberteil, Kragen
  add('torso', 'sleeve', CLOTH, loft([[0.71, 0.13, 0.1], [0.74, 0.165, 0.125], [0.84, 0.17, 0.13], [0.98, 0.195, 0.14], [1.08, 0.2, 0.135], [1.13, 0.16, 0.115], [1.165, 0.1, 0.09], [1.17, 0.06, 0.06]], { seg: 20 }));
  add('torso', 'dark', CLOTH, tube(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * PI * 2; return V(Math.sin(a) * 0.105, 1.155 + Math.cos(a) * -0.012, Math.cos(a) * 0.1); }), 0.024, true, 16, 6));
  // Schutzweste: Vorder- und Rückenplatte, Seitenriemen, Träger
  const plate = [[0.79, 0.15, 0.11], [0.79, 0.198, 0.158], [0.81, 0.206, 0.166], [0.92, 0.214, 0.176], [1.03, 0.208, 0.17], [1.09, 0.16, 0.155], [1.1, 0.13, 0.12]];
  add('torso', 'vest', CLOTH, loft(plate, { seg: 14, from: -1.2, to: 1.2, tuck: 0.14, n: 2.7 }));
  add('torso', 'logo', CLOTH, loft(plate, { seg: 14, from: PI - 1.2, to: PI + 1.2, tuck: 0.14, n: 2.7 }));
  for (const s of [-1, 1]) {
    for (const y of [0.85, 0.96]) { add('torso', 'strap', CLOTH, block(0.018, 0.035, 0.17, 0.006, [0, 0, 0], [s * (y < 0.9 ? 0.185 : 0.205), y, 0])); add('torso', 'metal', METAL, block(0.014, 0.045, 0.035, 0.005, [0, 0, 0], [s * (y < 0.9 ? 0.196 : 0.216), y, 0.012])); }
    add('torso', 'vest', CLOTH, tube([V(s * 0.12, 1.07, 0.155), V(s * 0.135, 1.14, 0.09), V(s * 0.14, 1.165, 0), V(s * 0.135, 1.14, -0.09), V(s * 0.12, 1.07, -0.15)], 0.027, false, 8, 6), 0.4);
    add('torso', 'metal', METAL, block(0.06, 0.03, 0.014, 0.005, [-0.5, 0, 0], [s * 0.127, 1.107, 0.152]));
    // Taschen
    add('torso', 'camo', CLOTH, block(0.098, 0.1, 0.05, 0.014, [0, s * 0.32, 0], [s * 0.098, 0.855, 0.182]), 0.35);
    add('torso', 'dark', CLOTH, block(0.104, 0.036, 0.056, 0.01, [0, s * 0.32, 0], [s * 0.098, 0.9, 0.183]));
    add('torso', 'paint', GLOW, block(0.02, 0.014, 0.008, 0.003, [0, s * 0.32, 0], [s * 0.107, 0.89, 0.212]));
  }
  // Reißverschluss mit Zähnen und Zipper
  add('torso', 'metal', METAL, block(0.016, 0.27, 0.01, 0.004, [0.02, 0, 0], [0, 0.94, 0.176]));
  for (let i = 0; i < 9; i++) add('torso', 'dark', PLASTIC, block(0.024, 0.006, 0.013, 0.002, [0, 0, 0], [0, 0.825 + i * 0.027, 0.176]));
  add('torso', 'paint', TINT, block(0.02, 0.045, 0.012, 0.005, [0.15, 0, 0.12], [0.004, 1.03, 0.186]));
  // Brustgurt mit Schnalle, Funkgerät
  add('torso', 'strap', CLOTH, tube(Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - 0.5) * 2.1; return V(Math.sin(a) * 0.212, 1.0, 0.015 + Math.cos(a) * 0.168); }), 0.013, false, 18, 6));
  add('torso', 'dark', PLASTIC, block(0.07, 0.04, 0.02, 0.007, [0, 0, 0], [0, 1.0, 0.187]));
  add('torso', 'dark', PLASTIC, block(0.046, 0.075, 0.03, 0.008, [0, 0.35, 0], [0.128, 1.045, 0.165]));
  add('torso', 'dark', PLASTIC, can(0.005, 0.006, 0.09, [0.142, 1.115, 0.16], [0, 0, -0.1], 6));
  add('torso', 'paint', GLOW, block(0.026, 0.014, 0.006, 0.002, [0, 0.35, 0], [0.134, 1.058, 0.182]));
  // Luftflasche auf dem Rücken
  add('torso', 'metal', METAL, limb(V(0.115, 0.84, -0.205), V(0.115, 1.03, -0.205), 0.04, 0.04));
  add('torso', 'paint', GLOW, can(0.0415, 0.0415, 0.02, [0.115, 0.93, -0.205]));
  add('torso', 'dark', PLASTIC, can(0.017, 0.02, 0.045, [0.115, 1.085, -0.205]));
  add('torso', 'dark', RUBBER, tube([V(0.115, 1.1, -0.205), V(0.17, 1.17, -0.16), V(0.2, 1.17, -0.06), V(0.21, 1.1, 0.04)], 0.009, false, 14, 5));
  // Hüfte, Gürtel mit Schnalle und Kugelröhren
  add('root', 'pants', CLOTH, loft([[0.6, 0.06, 0.07], [0.62, 0.13, 0.11], [0.68, 0.175, 0.128], [0.74, 0.168, 0.126], [0.765, 0.15, 0.11]], { seg: 18 }), 0.7);
  add('root', 'belt', RUBBER, loft([[0.722, 0.15, 0.11], [0.722, 0.186, 0.142], [0.768, 0.186, 0.142], [0.768, 0.15, 0.11]], { seg: 22 }));
  add('root', 'metal', METAL, block(0.075, 0.056, 0.018, 0.007, [0, 0, 0], [0, 0.745, 0.146]));
  add('root', 'paint', GLOW, block(0.034, 0.022, 0.008, 0.003, [0, 0, 0], [0, 0.745, 0.156]));
  for (let i = 0; i < 4; i++) {
    const a = PI + (i - 1.5) * 0.4, x = Math.sin(a) * 0.2, z = Math.cos(a) * 0.178;
    add('root', 'light', PLASTIC, can(0.03, 0.028, 0.15, [x, 0.69, z], [0, 0, 0], 9));
    add('root', 'paint', GLOW, can(0.0312, 0.0312, 0.05, [x, 0.655, z], [0, 0, 0], 9));
    add('root', 'dark', PLASTIC, can(0.033, 0.033, 0.026, [x, 0.775, z], [0, 0, 0], 9));
    add('root', 'dark', PLASTIC, can(0.033, 0.03, 0.02, [x, 0.612, z], [0, 0, 0], 9));
  }
  for (const s of [-1, 1]) add('root', 'camo', CLOTH, block(0.05, 0.1, 0.1, 0.014, [0, 0, 0], [s * 0.198, 0.71, 0.02]), 0.35);
  // Beine: Hose, Beintasche, Knieschoner, Stiefel
  for (const [q, s] of [['L', 1], ['R', -1]]) {
    const hip = V(s * 0.1, 0.67, 0), knee = V(s * 0.115, 0.39, 0.012), foot = V(s * 0.12, 0.13, 0);
    add('hip' + q, 'pants', CLOTH, limb(hip, knee, 0.094, 0.074, 14));
    add('hip' + q, 'strap', CLOTH, can(0.09, 0.087, 0.026, [s * 0.107, 0.54, 0.005]));
    add('hip' + q, 'camo', CLOTH, block(0.036, 0.105, 0.085, 0.012, [0, 0, s * 0.05], [s * 0.198, 0.52, 0]), 0.35);
    add('hip' + q, 'dark', CLOTH, block(0.042, 0.032, 0.09, 0.01, [0, 0, s * 0.05], [s * 0.199, 0.562, 0]));
    add('knee' + q, 'pants', CLOTH, limb(knee, foot, 0.073, 0.066, 14), 0.9);
    add('knee' + q, 'dark', PLASTIC, orb(0.062, [s * 0.115, 0.39, 0.052], [0.98, 1.15, 0.62]));
    add('knee' + q, 'paint', TINT, block(0.05, 0.05, 0.016, 0.007, [0, 0, PI / 4], [s * 0.115, 0.392, 0.087]));
    add('knee' + q, 'strap', CLOTH, can(0.078, 0.076, 0.02, [s * 0.116, 0.352, 0.006]));
    // Schaft und Fuß
    add('knee' + q, 'rubber', RUBBER, loft([[0.09, 0.07, 0.075], [0.12, 0.076, 0.08], [0.2, 0.079, 0.082], [0.225, 0.086, 0.09], [0.24, 0.084, 0.088], [0.24, 0.06, 0.06]].map(r => [...r, 0.0, s * 0.12]), { seg: 16, n: 2.2 }));
    for (let i = 0; i < 4; i++) add(i < 2 ? 'foot' + q : 'knee' + q, 'light', CLOTH, block(0.06, 0.009, 0.012, 0.004, [i < 2 ? -0.6 : 0, 0, i % 2 ? 0.16 : -0.16], [s * 0.12, 0.105 + i * 0.03, i < 2 ? 0.092 - i * 0.006 : 0.08]));
    add('foot' + q, 'rubber', RUBBER, new THREE.SphereGeometry(1, 16, 10, 0, PI * 2, 0, PI / 2).scale(0.082, 0.105, 0.142).translate(s * 0.123, 0.026, 0.045));
    add('foot' + q, 'sole', RUBBER, loft([[0, 0.001, 0.001], [0, 0.082, 0.144], [0.014, 0.088, 0.15], [0.03, 0.088, 0.15], [0.034, 0.07, 0.13]].map(r => [...r, 0.045, s * 0.123]), { seg: 18, n: 2.5 }));
    add('foot' + q, 'paint', GLOW, loft([[0.031, 0.07, 0.13], [0.031, 0.0885, 0.1505], [0.041, 0.0865, 0.1485], [0.041, 0.07, 0.13]].map(r => [...r, 0.045, s * 0.123]), { seg: 18, n: 2.5 }));
  }
  // Arme halten den Blaster: rechts am Griff, links vorn am Schaft
  for (const [s, hand, elbow] of [[-1, HAND.r, V(-0.315, 0.885, 0.06)], [1, HAND.l, V(0.285, 0.88, 0.22)]]) {
    const top = V(s * 0.222, ARM_Y, 0), wrist = hand.clone().lerp(elbow, 0.26), cuff = hand.clone().lerp(elbow, 0.46), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), hand.clone().sub(elbow).normalize()));
    add('arms', 'sleeve', CLOTH, limb(elbow, top, 0.058, 0.074, 12));
    add('arms', 'sleeve', CLOTH, limb(wrist, elbow, 0.036, 0.057, 12), 0.6);
    add('arms', 'dark', PLASTIC, orb(0.052, elbow.clone().add(V(s * 0.018, -0.012, -0.024)).toArray(), [0.95, 1.05, 0.8], 12, 8));
    // Schulterschutz in Spielerfarbe
    add('arms', 'paint', TINT, new THREE.SphereGeometry(0.098, 16, 8, 0, PI * 2, 0, 1.45).scale(0.95, 0.88, 1.08).rotateZ(-s * 0.62).translate(s * 0.232, ARM_Y + 0.004, 0));
    add('arms', 'dark', RUBBER, new THREE.TorusGeometry(0.096, 0.009, 5, 18).rotateX(PI / 2).scale(0.95, 0.88, 1.08).rotateZ(-s * 0.62).translate(s * 0.24, ARM_Y + 0.016, 0));
    // Handschuh: Stulpe, Handrücken, Knöchelschutz, Finger
    add('arms', 'glove', CLOTH, limb(cuff, wrist, 0.052, 0.046, 12));
    add('arms', 'paint', GLOW, can(0.058, 0.058, 0.014, cuff.toArray(), [q.x, q.y, q.z]));
    add('arms', 'glove', RUBBER, orb(0.05, hand.toArray(), s < 0 ? [0.82, 1, 1] : [1.05, 0.85, 1]));
    for (let i = 0; i < 4; i++) {
      if (s < 0) add('arms', 'glove', RUBBER, limb(V(-0.128, 0.998 - i * 0.021, 0.296), V(-0.078, 0.995 - i * 0.021, 0.31), 0.0125, 0.0115, 5));
      else add('arms', 'glove', RUBBER, limb(V(0.034, 0.972, 0.436 + i * 0.024), V(0.032, 1.012, 0.438 + i * 0.024), 0.0125, 0.011, 5));
    }
    add('arms', 'dark', PLASTIC, s < 0 ? block(0.02, 0.08, 0.034, 0.008, [0, 0.3, 0], [-0.143, 0.968, 0.283]) : block(0.022, 0.034, 0.088, 0.008, [0, 0, 0], [0.05, 0.975, 0.472]));
  }
  return merge(parts);
}
function capeGeometry() {
  const g = loft([[0.38, 0.27, 0.2, -0.05], [0.6, 0.245, 0.17, -0.035], [0.85, 0.225, 0.145, -0.03], [1.05, 0.2, 0.13, -0.025], [1.14, 0.15, 0.1, -0.02]], { seg: 22, n: 2.2, from: PI - 1.35, to: PI + 1.35 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const low = 1 - (p.getY(i) - 0.38) / 0.76, a = Math.atan2(p.getX(i), -p.getZ(i)); p.setZ(i, p.getZ(i) - 0.06 - smooth(0, 0.22, low) * 0.055 - low * 0.03 + Math.sin(a * 11) * 0.02 * low); }
  g.computeVertexNormals();
  return merge([{ geo: g, tile: 'cape', look: CLOTH, at: B.cape, rep: 1 }]);
}
// Scheibe der Maske, gewölbt; uv für die gemalten Spiegelungen
function glassGeometry() {
  const pos = [], uv = [], idx = [], A = 28, K = 6;
  for (let k = 0; k <= K; k++) for (let i = 0; i <= A; i++) { const a = i / A * PI * 2, p = rimAt(a, k / K, HEAD_R * (1.09 + 0.05 * (1 - (k / K) ** 2))); pos.push(...p.toArray()); uv.push(0.5 + Math.cos(a) * k / K / 2, 0.5 + Math.sin(a) * k / K / 2); }
  for (let k = 0; k < K; k++) for (let i = 0; i < A; i++) { const a = k * (A + 1) + i, b = a + A + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g.translate(0, -JOINT[B.head][1], 0);
}
function glassTexture() {
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  cv.width = cv.height = 128;
  const edge = c.createRadialGradient(64, 64, 30, 64, 64, 92);
  edge.addColorStop(0, 'rgba(190,235,255,.05)'); edge.addColorStop(1, 'rgba(190,235,255,.42)');
  c.fillStyle = edge; c.fillRect(0, 0, 128, 128);
  for (const [x, w, a] of [[16, 15, 0.42], [40, 5, 0.3]]) { c.fillStyle = `rgba(255,255,255,${a})`; c.beginPath(); c.moveTo(x + 22, 0); c.lineTo(x + 22 + w, 0); c.lineTo(x - 8 + w, 62); c.lineTo(x - 8, 62); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- Stoff der Figur: Standardmaterial plus Leuchten, Farbkleckse, Schutzschimmer und Auflösen ----
const SPOTS = 8;
function suitMaterial(map, bump, uni) {
  const mat = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.4, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  mat.shadowSide = THREE.FrontSide;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 stuff; varying vec3 vStuff; varying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStuff = stuff; vBind = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vStuff; varying vec3 vBind;
uniform vec3 uColor, uFlash, uSpotColor[${SPOTS}]; uniform vec4 uSpot[${SPOTS}]; uniform float uGone, uShield, uHurt, uTime;
float fHash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(fHash(i), fHash(i + vec3(1,0,0)), f.x), mix(fHash(i + vec3(0,1,0)), fHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(fHash(i + vec3(0,0,1)), fHash(i + vec3(1,0,1)), f.x), mix(fHash(i + vec3(0,1,1)), fHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float gWet = 0.; vec3 gPaint = vec3(0.); float gEdge = 0.;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (uGone > 0.) { float n = fNoise(vBind * 16.) * .7 + fNoise(vBind * 41.) * .3; if (n < uGone * 1.05) discard; gEdge = 1. - smoothstep(0., .1, n - uGone * 1.05); }
float wob = 0.;
if (uSpot[0].w > 0.) wob = (fNoise(vBind * 22.) - .5) * .11 + (fNoise(vBind * 60.) - .5) * .035;
for (int i = 0; i < ${SPOTS}; i++) { if (uSpot[i].w <= 0.) break; vec3 q = vBind - uSpot[i].xyz; if (q.y < 0.) q.y *= .62;
  float k = 1. - smoothstep(uSpot[i].w * .93, uSpot[i].w, length(q) + wob); gPaint = mix(gPaint, uSpotColor[i], k); gWet = max(gWet, k); }
diffuseColor.rgb = mix(diffuseColor.rgb, gPaint, gWet);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vStuff.x, .16, gWet);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vStuff.y * (1. - gWet) * .75;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float rim = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 3.);
totalEmissiveRadiance += diffuseColor.rgb * .1 + uColor * (vStuff.z * (1. - gWet) * .85 + rim * .3) + gPaint * gWet * .22 + uFlash * uHurt * .6;
totalEmissiveRadiance += uColor * uShield * (rim * 1.1 + .05 + .4 * smoothstep(.93, 1., sin(vBind.y * 14. - uTime * 7.)));
totalEmissiveRadiance = mix(totalEmissiveRadiance, uFlash * 1.6, gEdge);`);
  };
  mat.customProgramCacheKey = () => 'farbe-figur';
  return mat;
}

// Ersatz, bis der echte Blaster geladen ist (oder falls er fehlt). Lauf nach -z, Nullpunkt am Griff
function spareBlaster(color) {
  const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: '#23272e', roughness: 0.5, metalness: 0.4 }), lit = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.3 });
  for (const [geo, mat] of [[block(0.05, 0.08, 0.3, 0.012, [0, 0, 0], [0, 0.06, -0.1]), dark], [block(0.04, 0.11, 0.05, 0.012, [0.25, 0, 0], [0, -0.03, 0.01]), dark], [can(0.018, 0.018, 0.26, [0, 0.07, -0.36], [PI / 2, 0, 0]), dark], [orb(0.06, [0, 0.15, -0.08]), lit]]) g.add(new THREE.Mesh(geo, mat));
  return g;
}

export function createFigures(app) {
  const { scene, camera, bus, game, calm } = app, arena = app.arena?.boxes ? app.arena : ARENA;
  const men = new Map(), off = [], group = new THREE.Group();
  group.name = 'figuren';
  scene.add(group);
  let over = false, time = 0, basis = null, buildBlaster = null;

  const geo = bodyGeometry(), capeGeo = capeGeometry(), glassGeo = glassGeometry(), glassMap = glassTexture();
  const glass = new THREE.MeshStandardMaterial({ map: glassMap, transparent: true, depthWrite: false, roughness: 0.08, metalness: 0.1, emissive: '#ffffff', emissiveMap: glassMap, emissiveIntensity: 0.12 });
  const bumpCv = sheet();
  drawBump(bumpCv);
  const bump = new THREE.CanvasTexture(bumpCv);
  const hatMats = { matt: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), glanz: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32 }) };

  // Hüte und Krone kommen aus dem Staubsauger-Spiel. Klappt das nicht, geht es ohne Hut
  new GLTFLoader().loadAsync(new URL('../../assets/sauger/basis.glb', import.meta.url).href).then(({ scene: s }) => {
    basis = {};
    for (const node of s.children) {
      const keep = /^(hut-|krone|kopfhoerer)/.test(node.name), list = [];
      node.traverse(o => { if (!o.isMesh) return; if (keep && !over) list.push([o.geometry, hatMats[o.material.name.split('.')[0]] ?? hatMats.matt]); else o.geometry.dispose(); o.material.dispose(); });
      if (keep) basis[node.name] = list;
    }
    if (!over) for (const m of men.values()) dress(m);
  }).catch(() => {});
  import('./blaster.js').then(q => { buildBlaster = q.buildBlaster; }).catch(() => {}).finally(() => { if (!over) for (const m of men.values()) arm(m); });

  // ---- Eine Figur auf- und abbauen ----
  function make(id) {
    const cv = sheet(), map = new THREE.CanvasTexture(cv);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const uni = { uColor: { value: new THREE.Color() }, uFlash: { value: new THREE.Color() }, uSpot: { value: Array.from({ length: SPOTS }, () => new THREE.Vector4()) }, uSpotColor: { value: Array.from({ length: SPOTS }, () => new THREE.Color()) }, uGone: { value: 0 }, uShield: { value: 0 }, uHurt: { value: 0 }, uTime: { value: 0 } };
    const mat = suitMaterial(map, bump, uni), g = new THREE.Group(), tilt = new THREE.Group(), bones = JOINT.map(() => new THREE.Bone());
    JOINT.forEach((p, i) => {
      const up = PARENT[i], q = up < 0 ? [0, 0, 0] : JOINT[up];
      bones[i].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      if (up < 0) tilt.add(bones[i]); else bones[up].add(bones[i]);
    });
    const skeleton = new THREE.Skeleton(bones), skins = [];
    for (const q of [geo, capeGeo]) {
      const mesh = new THREE.SkinnedMesh(q, mat);
      mesh.boundingSphere = geo.boundingSphere.clone();
      mesh.castShadow = mesh.receiveShadow = true;
      tilt.add(mesh);
      skins.push(mesh);
    }
    tilt.updateMatrixWorld(true);
    skeleton.calculateInverses();
    for (const mesh of skins) mesh.bind(skeleton, new THREE.Matrix4());
    const pane = new THREE.Mesh(glassGeo, glass), hat = new THREE.Group(), gun = new THREE.Group();
    pane.renderOrder = 1;
    bones[B.head].add(pane, hat);
    bones[B.arms].add(gun);
    gun.position.set(HAND.r.x, HAND.r.y - ARM_Y, HAND.r.z);
    gun.rotation.y = PI;
    g.add(tilt);
    g.visible = false;
    const tagCv = document.createElement('canvas');
    tagCv.width = 320; tagCv.height = 84;
    const tagMap = new THREE.CanvasTexture(tagCv);
    tagMap.colorSpace = THREE.SRGBColorSpace;
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagMap, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
    tag.renderOrder = 5;
    tag.visible = false;
    group.add(g, tag);
    const m = { id, g, tilt, bones, skeleton, skins, mat, map, cv, uni, pane, hat, gun, tag, tagCv, tagMap, blaster: null, own: null, mouth: V(0, 0.06, -0.5), look: '', color: '', label: '', fig: null, crown: false, job: 0, gunJob: 0,
      state: 'weg', t: 0, x: 0, y: 0, z: 0, yaw: 0, hip: 0, step: false, dir: 1, phase: Math.random() * 6, go: 0, air: 0, dash: 0, kick: 0, hurt: 0, fall: V(0, 0, 1), jolt: V(), spots: 0, see: false, show: 0, seed: Math.random() * 9, hatY: 0 };
    men.set(id, m);
    if (MODELS.figur?.url) loadModel('figur', () => null).then(obj => {
      if (!obj) return;
      if (men.get(id) !== m) return disposeModel(obj);
      m.own = obj; // eigenes Modell schaut nach -z und ersetzt den eingebauten Körper samt Blaster
      obj.rotation.y = PI;
      m.tilt.add(obj);
      for (const q of [...skins, pane, hat, gun]) q.visible = false;
      tint(m, obj, true);
    });
    return m;
  }
  // Material „farbe“ eigener Dateien in Spielerfarbe, je Figur ein eigenes
  function tint(m, obj, clear) {
    if (!obj?.userData.file) return;
    if (clear) (obj.userData.tints ??= []).splice(0).forEach(q => q.dispose());
    obj.traverse(o => {
      if (!o.isMesh || Array.isArray(o.material) || !/^farbe/i.test(o.material.name)) return;
      o.material = o.material.clone();
      o.material.color.set(m.color);
      (obj.userData.tints ??= []).push(o.material);
    });
  }
  function drop(m) {
    men.delete(m.id);
    m.job++; m.gunJob++;
    group.remove(m.g, m.tag);
    if (m.own) { m.own.userData.tints?.forEach(q => q.dispose()); disposeModel(m.own); }
    dropGun(m);
    m.skeleton.dispose(); m.mat.dispose(); m.map.dispose();
    m.tag.material.dispose(); m.tagMap.dispose();
  }
  function dropGun(m) {
    m.blaster?.userData.tints?.forEach(q => q.dispose());
    disposeModel(m.blaster);
    m.blaster = null;
  }
  function paint(m) {
    const job = ++m.job, { fig, color } = m;
    drawSheet(m.cv, fig, color);
    m.map.needsUpdate = true;
    Promise.all([picture(skin(fig, false)), picture(skin(fig, true))]).then(faces => {
      if (job !== m.job) return;
      drawSheet(m.cv, fig, color, faces);
      m.map.needsUpdate = true;
    }).catch(() => {});
    m.uni.uColor.value.set(color);
    m.skins[1].visible = !m.own && fig.o === 5;
  }
  function dress(m) {
    m.hat.clear();
    if (!basis || !m.fig) return;
    const s = HEAD_R / 0.27, names = [m.crown ? 'krone' : 'hut-' + m.fig.h, m.fig.x === 4 ? 'kopfhoerer' : ''];
    for (const name of names) for (const [q, mat] of basis[name] ?? []) { const mesh = new THREE.Mesh(q, mat); mesh.castShadow = true; m.hat.add(mesh); }
    m.hat.scale.setScalar(s * 1.04);
    m.hat.position.y = m.hatY = HEAD - JOINT[B.head][1] - 0.96 * s * 1.04 + 0.012;
  }
  async function arm(m) {
    const job = ++m.gunJob, color = m.color;
    let obj;
    try { obj = await loadModel('blaster', () => buildBlaster ? buildBlaster(color, { lite: true }) : spareBlaster(color)); } catch { obj = spareBlaster(color); }
    if (job !== m.gunJob || over) return disposeModel(obj);
    dropGun(m);
    obj.updateMatrixWorld(true);
    // Mündung: eigener Punkt des Modells, sonst die Mitte ganz vorn
    const mark = obj.getObjectByName('muendung') ?? obj.getObjectByName('muzzle') ?? obj.userData.muzzle;
    if (mark?.isObject3D) mark.getWorldPosition(m.mouth);
    else if (mark) m.mouth.fromArray(mark.isVector3 ? mark.toArray() : mark);
    else { const b = new THREE.Box3().setFromObject(obj); m.mouth.set((b.min.x + b.max.x) / 2, 0.07, b.min.z); }
    m.blaster = obj;
    tint(m, obj);
    obj.traverse(o => { if (o.isMesh && /^(leuchte|lack|farbe)$/.test(o.name)) o.castShadow = false; }); // Schatten von Gehäuse und Lauf reicht
    m.gun.add(obj);
  }

  // ---- Namensschild mit Lebensbalken ----
  function label(m, p) {
    const life = Math.round(clamp(p.hp, 0, 100) / 4), sig = p.name + '|' + p.color + '|' + life;
    if (sig === m.label) return;
    m.label = sig;
    const c = m.tagCv.getContext('2d'), w = m.tagCv.width;
    c.clearRect(0, 0, w, 84);
    c.font = '800 38px "Segoe UI",system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = 9; c.strokeStyle = 'rgba(8,10,14,.85)'; c.strokeText(p.name, w / 2, 27, w - 16);
    c.fillStyle = p.color; c.fillText(p.name, w / 2, 27, w - 16);
    c.fillStyle = 'rgba(8,10,14,.8)'; c.beginPath(); c.roundRect(60, 56, w - 120, 18, 9); c.fill();
    if (life) { c.fillStyle = life <= 7 ? '#ff4646' : p.color; c.beginPath(); c.roundRect(64, 60, Math.max(10, (w - 128) * life / 25), 10, 5); c.fill(); }
    m.tagMap.needsUpdate = true;
  }

  // ---- Ereignisse ----
  const a3 = V(), b3 = V(), q4 = new THREE.Quaternion(), UP = V(0, 1, 0);
  const local = (m, v) => v.sub(a3.set(m.x, m.y, m.z)).applyAxisAngle(UP, -(m.yaw + PI));
  function splat(m, p, color) {
    // Trefferpunkt auf die nächste Stelle der Haut ziehen, die vorgestreckten Arme fangen sonst alles ab
    const at = local(m, b3.fromArray(p)), v = geo.attributes.position, part = geo.attributes.skinIndex;
    let best = Infinity, x = 0, y = 1, z = 0.2;
    for (let i = 0; i < v.count; i += 2) { if (part.getX(i) === B.arms) continue; const dx = v.getX(i) - at.x, dy = v.getY(i) - at.y, dz = v.getZ(i) - at.z, d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; x = v.getX(i); y = v.getY(i); z = v.getZ(i); } }
    const { uSpot, uSpotColor } = m.uni, n = m.spots++ % SPOTS;
    uSpot.value[n].set(x, y, z, 0.11 + Math.random() * 0.045);
    uSpotColor.value[n].set(color);
  }
  const wash = m => { m.spots = 0; m.uni.uSpot.value.forEach(s => s.set(0, 0, 0, 0)); };
  const colorOf = (id, or) => game.players.get(id)?.color ?? or;
  function die(m, by) {
    if (m.state !== 'da' && m.state !== 'rein') return;
    const s = game.players.get(by)?.pos;
    if (s) { local(m, b3.set(s.x, m.y, s.z)).negate().setY(0); m.fall.copy(b3.lengthSq() > 1e-4 ? b3.normalize() : b3.set(0, 0, -1)); } else m.fall.set(0, 0, -1);
    m.uni.uFlash.value.set(colorOf(by, m.color));
    m.state = 'tot'; m.t = 0;
  }
  function born(m, p) {
    wash(m);
    m.state = 'rein'; m.t = 0;
    m.x = p.pos.x; m.y = p.pos.y; m.z = p.pos.z; m.yaw = p.yaw; m.hip = m.kick = m.hurt = 0;
  }
  off.push(
    bus.on('shot', e => { const m = men.get(e.by); if (m) m.kick = 1; }),
    bus.on('hit', e => {
      const m = men.get(e.to);
      if (!m) return;
      const color = e.color ?? colorOf(e.by, '#ffffff'), s = game.players.get(e.by)?.pos;
      if (e.p) splat(m, e.p, color);
      if (s) { local(m, b3.set(s.x, m.y, s.z)).setY(0).normalize(); m.jolt.copy(b3); }
      m.uni.uFlash.value.set(color);
      m.hurt = 1;
    }),
    bus.on('ko', e => { const m = men.get(e.to); if (m) die(m, e.by); }),
    bus.on('spawn', e => { const m = men.get(e.id), p = game.players.get(e.id); if (m && p) { born(m, p); if (e.pos) { const q = Array.isArray(e.pos) ? e.pos : [e.pos.x, e.pos.y, e.pos.z]; [m.x, m.y, m.z] = q; } } }),
  );

  // ---- Haltung ----
  function pose(m, p, dt) {
    const b = m.bones, v = p.vel ?? { x: 0, y: 0, z: 0 }, sin = Math.sin(m.yaw), cos = Math.cos(m.yaw), fast = m.state === 'tot' ? 0 : Math.hypot(v.x, v.z);
    const f = -(v.x * sin + v.z * cos), r = v.x * cos - v.z * sin, k = 1 - Math.exp(-12 * dt);
    m.go = ease(m.go, clamp(fast / R.speed, 0, 1.25), k);
    m.air = ease(m.air, p.onGround === false && m.state !== 'tot' ? 1 : 0, 1 - Math.exp(-14 * dt));
    m.dash = ease(m.dash, p.dashing ? 1 : 0, 1 - Math.exp(-18 * dt));
    // Unterkörper dreht sich in die Laufrichtung, im Stehen bleibt er kurz zurück und trippelt nach
    if (fast > 0.4) {
      if (Math.abs(f) > fast * 0.25) m.dir = Math.sign(f);
      m.hip = ease(m.hip, clamp(-Math.atan2(r * m.dir, f * m.dir), -1.15, 1.15), 1 - Math.exp(-10 * dt));
      m.step = false;
    } else {
      if (Math.abs(m.hip) > 0.65) m.step = true;
      if (m.step) { m.hip = ease(m.hip, 0, 1 - Math.exp(-9 * dt)); if (Math.abs(m.hip) < 0.06) m.step = false; }
      m.hip = clamp(m.hip, -0.8, 0.8);
    }
    m.phase += dt * (fast > 0.4 ? m.dir * fast * 2.05 : m.step ? 11 : 0);
    const go = Math.min(1, m.go), run = go * (1 - m.air) * (1 - m.dash), trip = m.step && fast <= 0.4 ? 0.28 : 0, still = 1 - clamp(go * 3, 0, 1);
    const ahead = clamp(f / R.speed, -1, 1) * go, sway = clamp(r / R.speed, -1, 1) * go, lean = ahead * 0.16 + m.dash * ahead * 0.3 + m.air * 0.08, tip = lean * 0.4 * Math.cos(m.hip), h = m.hurt * (calm ? 0.3 : 1);
    let low = 9;
    for (const [q, s] of [[4, 0], [7, PI]]) {
      const ph = m.phase + s, side = q === 4 ? 1 : -1;
      let hip = -Math.sin(ph) * (0.82 * run) - 0.1 * run, knee = 0.12 + run * (0.3 + Math.max(0, Math.cos(ph) * m.dir) * 1.25);
      if (trip) { hip -= Math.max(0, Math.sin(ph)) * trip; knee += Math.max(0, Math.sin(ph)) * trip * 2; }
      hip = ease(hip - 0.06 * still, side > 0 ? -1.0 : 0.1, m.air); knee = ease(knee, side > 0 ? 1.35 : 0.75, m.air);
      hip = ease(hip, side > 0 ? -1.15 : 0.75, m.dash); knee = ease(knee, side > 0 ? 0.75 : 0.55, m.dash);
      b[q].rotation.set(hip, 0, side * (0.05 + 0.06 * still));
      b[q + 1].rotation.x = knee;
      const foot = ease(-(hip + knee + tip) * (run > 0.2 && m.dash < 0.5 ? 0.55 : 1), 0.5, m.air), a = hip + tip, down = Math.sin(a + knee + foot);
      b[q + 2].rotation.x = foot;
      // Wie tief reicht dieses Bein? Danach richtet sich die Höhe der Hüfte, so stehen die Füße immer auf
      low = Math.min(low, 0.68 - 0.29 * Math.cos(a) - 0.29 * Math.cos(a + knee) - 0.1 - (down > 0 ? down * 0.14 : -down * 0.07));
    }
    const breath = calm ? 0 : Math.sin(time * 2.2 + m.seed) * still;
    b[0].position.y = JOINT[0][1] - low * (1 - m.air * 0.6) + (calm ? 0 : Math.abs(Math.cos(m.phase)) * 0.035 * run);
    b[0].rotation.set(tip, m.hip, 0);
    const twist = calm ? 0 : Math.sin(m.phase) * 0.09 * run * m.dir;
    b[1].rotation.set(lean * 0.6 - m.jolt.z * h * 0.28 + breath * 0.008, -m.hip + twist - m.jolt.x * h * 0.2, sway * (0.12 + m.dash * 0.2) + m.jolt.x * h * 0.28, 'YXZ');
    const up = clamp(p.pitch ?? 0, -1.45, 1.45), rest = m.state === 'tot' ? 1 : 0;
    b[2].rotation.set(-up * 0.62 - lean * 0.9 - m.jolt.z * h * 0.35, -twist, -sway * 0.1, 'YXZ');
    b[3].rotation.set(-up * (1 - rest) - lean * 0.95 - m.kick * 0.13 + rest * 0.5 + breath * 0.012 + (calm ? 0 : Math.sin(m.phase * 2) * 0.03 * run), -twist, 0, 'YXZ');
    b[3].position.z = -m.kick * 0.05;
    b[3].position.y = JOINT[3][1] - JOINT[1][1] + breath * 0.004;
    b[10].rotation.x = Math.min(0.95, 0.06 + m.go * 0.7 * Math.max(0.25, ahead) + m.air * 0.4 + m.dash * 0.3) + (calm ? 0 : Math.sin(time * 9 + m.seed) * 0.07 * m.go);
    m.kick = Math.max(0, m.kick - dt * 8);
    m.hurt = Math.max(0, m.hurt - dt * 4.5);
  }

  let turn = 0; // reihum wird die freie Sicht geprüft
  function update(dt) {
    time += dt;
    for (const m of men.values()) { const p = game.players.get(m.id); if (!p || p.me || m.id === game.me) drop(m); }
    const eye = camera.getWorldPosition(a3).toArray(), many = men.size;
    let i = 0;
    for (const p of game.players.values()) {
      if (p.me || p.id === game.me) continue;
      const m = men.get(p.id) ?? make(p.id), fig = cleanFig(p.fig), look = JSON.stringify([fig, p.color, !!p.crown]);
      if (look !== m.look) {
        const fresh = p.color !== m.color;
        Object.assign(m, { look, fig, crown: !!p.crown, color: p.color });
        paint(m);
        dress(m);
        if (m.own) tint(m, m.own, true);
        if (fresh) arm(m);
      }
      // Zustand: weg, rein (wächst), da, tot (fällt und löst sich auf), geht (schrumpft)
      if (p.away) { if (m.state !== 'weg' && m.state !== 'geht') { m.state = 'geht'; m.t = 0; } }
      else if (!p.alive) { if (m.state === 'geht') m.state = 'weg'; else die(m, null); }
      else if (m.state === 'weg' || m.state === 'geht' || (m.state === 'tot' && m.t > 0.25)) born(m, p); // 'ko' kann kurz vor dem neuen Stand kommen
      m.t += dt;
      let size = 1, gone = 0, lie = 0;
      if (m.state === 'rein') { const k = Math.min(1, m.t / 0.42); size = calm ? 1 : Math.max(0.02, 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2); if (k === 1) m.state = 'da'; }
      if (m.state === 'geht') { size = Math.max(0.02, 1 - m.t / 0.2); if (m.t >= 0.2) m.state = 'weg'; }
      if (m.state === 'tot') {
        const k = Math.min(1, m.t / 0.42);
        lie = k * k + (k === 1 ? -Math.sin(clamp((m.t - 0.42) / 0.22, 0, 1) * PI) * 0.09 : 0);
        gone = smooth(0.5, 1.25, m.t);
        if (m.t > 1.3) m.state = 'weg';
      }
      m.g.visible = m.state !== 'weg';
      if (!m.g.visible) { m.tag.visible = false; m.show = 0; continue; }
      if (m.state !== 'tot' && m.state !== 'geht') {
        const yaw = near(p.yaw - m.yaw);
        m.hip -= Math.hypot(p.vel?.x ?? 0, p.vel?.z ?? 0) > 0.4 ? 0 : yaw; // Füße bleiben beim Umschauen stehen
        m.yaw = near(m.yaw + yaw);
        m.x = p.pos.x; m.y = p.pos.y; m.z = p.pos.z;
      }
      pose(m, p, dt);
      m.g.position.set(m.x, m.y + lie * 0.14, m.z);
      m.g.rotation.y = m.yaw + PI;
      m.g.scale.set(size, size * (size > 1 ? 1.03 : 1), size);
      m.tilt.quaternion.copy(q4.setFromAxisAngle(b3.set(m.fall.z, 0, -m.fall.x), lie * 1.48));
      // Beim Ausschalten fliegt der Hut weg, Scheibe und Blaster verschwinden
      const cast = gone < 0.4;
      if (m.skins[0].castShadow !== cast) for (const q of m.skins) q.castShadow = cast;
      m.hat.position.y = m.hatY + (m.state === 'tot' ? Math.sin(Math.min(1, m.t / 0.9) * PI) * 0.7 : 0);
      m.hat.rotation.x = m.state === 'tot' ? -m.t * 5 : 0;
      m.hat.visible = !m.own && m.t * (m.state === 'tot') < 0.8;
      m.pane.visible = !m.own && gone < 0.15;
      m.gun.visible = !m.own;
      m.gun.scale.setScalar(1 - smooth(0.35, 0.8, gone) * 0.99);
      const u = m.uni;
      u.uGone.value = gone; u.uTime.value = calm ? 0 : time; u.uHurt.value = calm ? 0 : m.hurt;
      u.uShield.value = ease(u.uShield.value, p.protect && m.state !== 'tot' ? 1 : 0, 1 - Math.exp(-9 * dt));
      // Namensschild nur bei freier Sicht
      if (many <= 3 || (i + turn) % Math.ceil(many / 3) === 0) m.see = m.state !== 'tot' && canSee(arena, eye, [m.x, m.y + 1.45, m.z]);
      i++;
      m.show = ease(m.show, m.see && m.state !== 'geht' ? 1 : 0, 1 - Math.exp(-14 * dt));
      m.tag.visible = m.show > 0.02;
      if (m.tag.visible) {
        label(m, p);
        const d = Math.hypot(eye[0] - m.x, eye[1] - m.y - 1.9, eye[2] - m.z), w = clamp(0.4 + d * 0.09, 0.6, 2.2);
        m.tag.position.set(m.x, m.y + 1.76 + w * 0.14 + (m.crown ? 0.14 : TALL[m.fig.h]), m.z);
        m.tag.scale.set(w, w * 84 / 320, 1);
        m.tag.material.opacity = m.show;
      }
    }
    turn++;
  }

  return {
    update,
    muzzle(id) {
      const m = men.get(id);
      if (!m?.g.visible) return null;
      m.gun.updateWorldMatrix(true, false);
      return m.gun.localToWorld(m.mouth.clone());
    },
    dispose() {
      over = true;
      off.forEach(f => f());
      [...men.values()].forEach(drop);
      scene.remove(group);
      for (const list of Object.values(basis ?? {})) for (const [q] of list) q.dispose();
      for (const q of [geo, capeGeo, glassGeo, glassMap, glass, bump, ...Object.values(hatMats)]) q.dispose();
    },
  };
}
