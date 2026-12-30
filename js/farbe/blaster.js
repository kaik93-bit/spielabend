// Keller-Farbchaos: Farbblaster. buildBlaster = Modell (auch für die Figuren), createBlaster = Ansicht rechts unten samt Schießlogik
import * as THREE from 'three';
import { R, aim } from './basis.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const AXIS = 0.075;                       // Höhe der Laufachse über dem Griff
const TANK = V(0, 0.186, -0.055);         // Mitte des Farbtanks
const TANK_R = 0.05;

// ---- Gemeinsame Texturen: einmal gebaut, vom letzten Nutzer weggeräumt ----
let kit = null, users = 0;
function canvasTex(w, h, draw, srgb = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function brushed(g, w, h, rough) { // gebürstetes Metall: feine Längsstreifen, dazu ein paar Kratzer
  g.fillStyle = rough ? '#8c8c8c' : '#d2d2d2'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) {
    const v = Math.random() * 255 | 0;
    g.fillStyle = `rgba(${v},${v},${v},${0.05 + Math.random() * 0.1})`;
    g.fillRect(Math.random() * w - 40, Math.random() * h, 30 + Math.random() * w * 0.7, 1);
  }
  scratches(g, w, h, 16, rough ? '#e8e8e8' : '#fff');
}
function scratches(g, w, h, n, color) {
  g.strokeStyle = color; g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.3, l = 6 + Math.random() * 34;
    g.globalAlpha = 0.12 + Math.random() * 0.4; g.lineWidth = 0.4 + Math.random();
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  g.globalAlpha = 1;
}
function grain(g, w, h) { // Kunststoff: feine Narbung, helle Schrammen
  g.fillStyle = '#c4c4c4'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 7000; i++) { const v = 130 + Math.random() * 125 | 0; g.fillStyle = `rgba(${v},${v},${v},.3)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  scratches(g, w, h, 26, '#fff');
}
// Spiegelbild des Kellers: dunkler Raum mit Neonröhren, damit Metall und nasse Farbe glänzen
function room(g, w, h) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  [[0, '#4a4658'], [0.45, '#2b2a38'], [0.55, '#1d1b24'], [1, '#241d1a']].forEach(([k, c]) => sky.addColorStop(k, c));
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const tube = (x, y, l, d, c) => { g.shadowColor = c; g.shadowBlur = 14; g.fillStyle = c; g.fillRect(x * w, y * h, l * w, d * h); g.fillRect(x * w, y * h, l * w, d * h); };
  tube(0.05, 0.3, 0.16, 0.035, '#ff8a2a'); tube(0.31, 0.27, 0.14, 0.03, '#46f0ff'); tube(0.56, 0.3, 0.16, 0.035, '#66ff70'); tube(0.8, 0.26, 0.13, 0.03, '#ffb060');
  for (const x of [0.12, 0.4, 0.64, 0.9]) tube(x, 0.1, 0.07, 0.07, '#fff6e6');
  g.shadowBlur = 0;
}
function takeKit() {
  users++;
  if (kit) return kit;
  const env = canvasTex(512, 256, room, true);
  env.mapping = THREE.EquirectangularReflectionMapping;
  return kit = { metal: canvasTex(256, 256, (g, w, h) => brushed(g, w, h, false), true), metalRough: canvasTex(256, 256, (g, w, h) => brushed(g, w, h, true)), poly: canvasTex(256, 256, grain, true), polyRough: canvasTex(256, 256, grain), env };
}
function dropKit() { if (--users > 0) return; for (const t of Object.values(kit)) t.dispose(); kit = null; }
// Spiegelung für andere Teile (Kugeln, Kleckse): takeGloss() holen, dropGloss() zurückgeben
export const takeGloss = () => takeKit().env;
export const dropGloss = dropKit;

// ---- Kleine Bauteile zu einem Netz je Material verschmelzen ----
function merge(parts) {
  const list = parts.map(([geo, color, at]) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (at) g.applyMatrix4(at);
    return [g, new THREE.Color(color)];
  });
  const n = list.reduce((s, [g]) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
  let i = 0;
  for (const [g, c] of list) {
    const p = g.attributes.position, q = g.attributes.normal;
    for (let k = 0; k < p.count; k++, i++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k), a = q.getX(k), b = q.getY(k), d = q.getZ(k);
      pos.set([x, y, z], i * 3); nor.set([a, b, d], i * 3); col.set([c.r, c.g, c.b], i * 3);
      const A = Math.abs(a), B = Math.abs(b), D = Math.abs(d); // Bürstung läuft überall entlang des Laufs
      uv.set(A >= B && A >= D ? [z * 5, y * 5] : B >= D ? [z * 5, x * 5] : [x * 5, y * 5], i * 2);
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const rod = (r0, r1, l, n = 14, open = false) => new THREE.CylinderGeometry(r0, r1, l, n, 1, open);  // steht auf y
const ALONG = -Math.PI / 2;                                                                         // legt sie nach -z
// Seitenansicht [vorwärts, hoch] mit gebrochenen Kanten in die Breite ziehen
function plate(points, width, bevel = 0.005, holes = []) {
  const path = (s, list) => { list.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s; };
  const s = path(new THREE.Shape(), points);
  for (const h of holes) s.holes.push(path(new THREE.Path(), h));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 5 });
  g.translate(0, 0, bevel - width / 2);
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 0, -1), V(0, 1, 0), V(1, 0, 0)));
}

export function buildBlaster(color = '#ff7a1a', { lite = false } = {}) {
  const K = takeKit(), group = new THREE.Group(), mats = [], geos = [];
  group.name = 'blaster';
  const std = o => { const m = new THREE.MeshStandardMaterial({ envMap: K.env, ...o }); mats.push(m); return m; };
  const add = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = lite; geos.push(geo); group.add(m); return m; };
  const metal = [], poly = [], paint = [], glow = [];
  const seg = lite ? 8 : 18;

  // Gehäuse
  poly.push([plate([[-0.095, 0.05], [-0.08, 0.1], [-0.02, 0.116], [0.15, 0.116], [0.215, 0.1], [0.232, 0.066], [0.2, 0.036], [0.06, 0.028], [-0.07, 0.028]], 0.05, 0.006), '#5b6375']);
  paint.push([plate([[-0.062, 0.05], [-0.05, 0.086], [0.05, 0.086], [0.066, 0.074], [0.13, 0.074], [0.15, 0.056], [0.13, 0.042], [-0.045, 0.042]], 0.06, 0.004, lite ? [] : [[[0.085, 0.052], [0.09, 0.064], [0.125, 0.064], [0.13, 0.052]]]), '#ffffff']);
  for (const s of [-1, 1]) {
    glow.push([box(0.003, 0.006, 0.15), '#fff', at(s * 0.0262, 0.099, -0.085)]);
    glow.push([box(0.003, 0.02, 0.005), '#fff', at(s * 0.0262, 0.06, -0.185, 0.5)], [box(0.003, 0.02, 0.005), '#fff', at(s * 0.0262, 0.06, -0.197, 0.5)]);
  }
  // Lauf mit Mantel, Ringen, Bohrungen und Mündung
  metal.push([rod(0.0165, 0.0165, 0.25, seg, true), '#aeb6c4', at(0, AXIS, -0.33, ALONG)]);
  metal.push([rod(0.026, 0.029, 0.075, seg), '#8a92a4', at(0, AXIS, -0.262, ALONG)]);
  metal.push([rod(0.0225, 0.0225, 0.05, seg, true), '#c9d0dc', at(0, AXIS, -0.437, ALONG)], [new THREE.RingGeometry(0.012, 0.0225, seg), '#8d95a5', at(0, AXIS, -0.462, 0, Math.PI)], [new THREE.RingGeometry(0.0165, 0.0225, seg), '#8d95a5', at(0, AXIS, -0.412)]);
  poly.push([rod(0.012, 0.012, 0.03, seg, true).scale(-1, 1, 1), '#050608', at(0, AXIS, -0.447, ALONG)], [new THREE.CircleGeometry(0.0125, seg), '#050608', at(0, AXIS, -0.445, 0, Math.PI)]);
  glow.push([new THREE.TorusGeometry(0.0228, 0.0028, 6, seg), '#fff', at(0, AXIS, -0.45)]);
  if (!lite) {
    for (const z of [-0.236, -0.25, -0.274, -0.288]) metal.push([new THREE.TorusGeometry(0.0278, 0.0022, 6, 20), '#7e8696', at(0, AXIS, z)]);
    glow.push([new THREE.TorusGeometry(0.0275, 0.0022, 6, 20), '#fff', at(0, AXIS, -0.262)]);
    for (let r = 0; r < 5; r++) for (let i = 0; i < 6; i++) { // Bohrungen: dunkle Senkungen mit hellem Rand
      const a = (i + r % 2 / 2) / 6 * Math.PI * 2, m = d => at(Math.cos(a) * d, AXIS + Math.sin(a) * d, -0.318 - r * 0.02, 0, 0, a - Math.PI / 2);
      metal.push([rod(0.0052, 0.0052, 0.001, 8), '#dfe5ef', m(0.0164)]); poly.push([rod(0.0039, 0.0039, 0.0014, 8), '#050608', m(0.0166)]);
    }
  }
  // Griff mit Gummirillen, Vordergriff
  poly.push([plate([[-0.034, 0.034], [0.022, 0.034], [0.014, -0.01], [0.004, -0.088], [-0.054, -0.088], [-0.04, -0.02]], 0.04, 0.007), '#33363f']);
  poly.push([plate([[0.155, 0.04], [0.19, 0.04], [0.184, -0.035], [0.158, -0.035]], 0.032, 0.007), '#33363f']);
  if (!lite) {
    for (let i = 0; i < 7; i++) {
      const y = 0.012 - i * 0.0135, f = 0.017 - i * 0.0021;
      poly.push([box(0.034, 0.006, 0.006), '#565c6b', at(0, y, -f, 0.12)], [box(0.0425, 0.005, 0.034), '#565c6b', at(0, y - 0.004, 0.017 + i * 0.0022, 0.12)]);
    }
    for (let i = 0; i < 4; i++) poly.push([box(0.0345, 0.006, 0.0275), '#565c6b', at(0, 0.02 - i * 0.014, -0.172)]);
  }
  // Abzug mit Bügel
  metal.push([plate([[0.04, 0.034], [0.052, 0.034], [0.05, 0.012], [0.058, -0.006], [0.049, -0.008], [0.04, 0.01]], 0.011, 0.002), '#d8dde6']);
  const guard = new THREE.CatmullRomCurve3([V(0, 0.032, -0.093), V(0, 0.006, -0.094), V(0, -0.017, -0.078), V(0, -0.02, -0.045), V(0, -0.014, -0.012)]);
  metal.push([new THREE.TubeGeometry(guard, lite ? 6 : 16, 0.0038, 6), '#9aa2b2']);
  // CO2-Flasche am Griffboden, Ventil, Schlauch nach vorn
  poly.push([box(0.036, 0.022, 0.075), '#444955', at(0, -0.098, 0.034)]);
  metal.push([rod(0.013, 0.013, 0.02, seg), '#c8a25a', at(0, -0.098, 0.08, ALONG)]);
  const bottle = [[0, 0], [0.017, 0.001], [0.026, 0.008], [0.029, 0.02], [0.029, 0.1], [0.024, 0.116], [0.013, 0.126], [0, 0.126]].map(([r, y]) => new THREE.Vector2(r, y)).reverse();
  metal.push([new THREE.LatheGeometry(bottle, seg + 2).rotateX(Math.PI), '#97a0b0', at(0, -0.098, 0.082, ALONG)]);
  glow.push([rod(0.0294, 0.0294, 0.007, seg, true), '#fff', at(0, -0.098, 0.12, ALONG)]);
  paint.push([rod(0.0293, 0.0293, 0.03, seg, true), '#ffffff', at(0, -0.098, 0.15, ALONG)]);
  const hose = new THREE.CatmullRomCurve3([V(0.012, -0.1, 0.0), V(0.03, -0.105, -0.05), V(0.034, -0.07, -0.11), V(0.032, -0.012, -0.135), V(0.024, 0.036, -0.14)]);
  poly.push([new THREE.TubeGeometry(hose, lite ? 8 : 28, 0.0055, lite ? 5 : 8), '#111318']);
  metal.push([rod(0.0085, 0.0085, 0.014, 6), '#c8a25a', at(0.012, -0.1, 0.0, ALONG)], [rod(0.0085, 0.0085, 0.014, 6), '#c8a25a', at(0.024, 0.036, -0.14)]);
  // Tankhalter, Zufuhr, Deckel
  metal.push([rod(0.017, 0.02, 0.03, seg), '#9aa2b2', at(0, 0.126, TANK.z)]);
  poly.push([rod(0.0235, 0.0235, 0.01, 8), '#444955', at(0, 0.131, TANK.z)]);
  poly.push([rod(0.026, 0.03, 0.012, seg), '#444955', at(0, TANK.y, TANK.z - 0.094, ALONG)], [rod(0.03, 0.026, 0.012, seg), '#444955', at(0, TANK.y, TANK.z + 0.094, ALONG)]);
  metal.push([new THREE.TorusGeometry(TANK_R + 0.0012, 0.0028, 6, seg + 6), '#8d95a5', at(0, TANK.y, TANK.z - 0.036)], [new THREE.TorusGeometry(TANK_R + 0.0012, 0.0028, 6, seg + 6), '#8d95a5', at(0, TANK.y, TANK.z + 0.036)]);
  if (!lite) {
    metal.push([rod(0.009, 0.009, 0.01, 6), '#c8a25a', at(0, TANK.y, TANK.z + 0.102, ALONG)]);
    // Schrauben mit Schlitz
    for (const s of [-1, 1]) for (const [f, y] of [[-0.075, 0.062], [-0.03, 0.105], [0.17, 0.087], [0.215, 0.07], [0.06, 0.036], [-0.038, 0.055], [0.036, 0.077]]) {
      const x = f > -0.05 && f < 0.05 && y < 0.09 ? 0.0302 : 0.0254;
      metal.push([rod(0.0042, 0.0046, 0.0026, 8), '#e6eaf2', at(s * x, y, -f, 0, 0, s * ALONG)]);
      poly.push([box(0.0006, 0.0012, 0.0068), '#08090c', at(s * (x + 0.0014), y, -f, f * 40)]);
    }
    for (let i = 0; i < 5; i++) poly.push([box(0.03, 0.006, 0.007), '#3a3f4a', at(0, 0.118, -0.13 - i * 0.0135)]); // Schiene vorn
    for (let i = 0; i < 4; i++) poly.push([box(0.052, 0.022, 0.0035), '#0b0c10', at(0, 0.075, 0.066 + i * 0.0065, 0.2)]); // Kühlschlitze hinten
  }
  // Visier: Kimme und Korn
  metal.push([box(0.004, 0.026, 0.01), '#9aa2b2', at(0, AXIS + 0.032, -0.425)]);
  glow.push([box(0.0046, 0.0055, 0.0046), '#fff', at(0, AXIS + 0.047, -0.425)]);

  const M = {
    metal: std({ vertexColors: true, map: K.metal, roughnessMap: K.metalRough, bumpMap: K.metalRough, bumpScale: 0.25, metalness: 0.92, roughness: 0.62, envMapIntensity: 3.2 }),
    poly: std({ vertexColors: true, map: K.poly, roughnessMap: K.polyRough, bumpMap: K.polyRough, bumpScale: 0.4, metalness: 0.15, roughness: 0.72, envMapIntensity: 2.4 }),
    paint: std({ map: K.poly, roughnessMap: K.polyRough, metalness: 0.25, roughness: 0.42, envMapIntensity: 1.4 }),
    glow: std({ color: '#111', roughness: 0.4 }),
    fluid: std({ roughness: 0.25, metalness: 0, side: THREE.DoubleSide }),
  };
  add(merge(metal), M.metal, 'metall'); add(merge(poly), M.poly, 'kunststoff'); add(merge(paint), M.paint, 'lack'); add(merge(glow), M.glow, 'leuchte');

  // Farbe im Tank: über dem Spiegel wird weggeschnitten, die Rückseiten ergeben die Oberfläche
  const u = { uLevel: { value: 0.03 }, uUp: { value: V(0, 1, 0) }, uWave: { value: 0 } };
  M.fluid.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTank;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTank = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTank; uniform float uLevel, uWave; uniform vec3 uUp;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat above = dot(vTank, uUp) - uLevel - uWave * sin(vTank.z * 70.0 + uWave * 300.0); if (above > 0.0) discard;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (!gl_FrontFacing) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.18); totalEmissiveRadiance *= 1.5; } else totalEmissiveRadiance *= 1.0 + 1.2 * smoothstep(-0.006, 0.0, above);');
  };
  M.fluid.customProgramCacheKey = () => 'farbtank';
  const capsule = (r, l) => new THREE.CapsuleGeometry(r, l, lite ? 4 : 8, lite ? 10 : 22).rotateX(Math.PI / 2);
  add(capsule(TANK_R - 0.004, 0.092), M.fluid, 'farbe').position.copy(TANK);
  let led = null, shown = '';
  if (!lite) {
    M.glass = std({ color: '#dfeaf5', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 2.6 });
    add(capsule(TANK_R, 0.092), M.glass, 'glas').position.copy(TANK);
    // LED-Anzeige hinten, zum Schützen geneigt
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    led = { g: c.getContext('2d'), tex: new THREE.CanvasTexture(c) };
    led.tex.colorSpace = THREE.SRGBColorSpace;
    M.led = std({ color: '#000', emissive: '#fff', emissiveMap: led.tex, emissiveIntensity: 1.5, roughness: 0.5, envMapIntensity: 0.2 });
    const lay = at(0, 0.123, 0.078, -0.6);
    const frame = merge([[box(0.062, 0.036, 0.012), '#15171d', lay], [box(0.066, 0.004, 0.015), '#565c6b', at(0, 0.139, 0.069, -0.6)], [box(0.066, 0.004, 0.015), '#565c6b', at(0, 0.1075, 0.0905, -0.6)]]);
    add(frame, M.poly, 'anzeigerahmen');
    const face = new THREE.PlaneGeometry(0.054, 0.027);
    face.applyMatrix4(lay).translate(0, Math.sin(0.6) * 0.0064, Math.cos(0.6) * 0.0064);
    add(face, M.led, 'anzeige');
  }
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, AXIS, -0.47); group.add(muzzle);

  let tint = color, count = [R.mag, R.mag];
  const drawLed = () => {
    if (!led) return;
    const [n, max] = count, key = tint + n + '/' + max, low = n <= 5;
    if (key === shown) return;
    shown = key;
    const { g, tex } = led, c = low ? '#ff3b30' : tint;
    g.fillStyle = '#05070a'; g.fillRect(0, 0, 128, 64);
    g.fillStyle = c; g.font = '900 46px "Consolas","Courier New",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = c; g.shadowBlur = 8; g.fillText(String(n).padStart(2, '0'), 64, 26); g.shadowBlur = 0;
    for (let i = 0; i < 10; i++) { g.globalAlpha = i < Math.ceil(n / max * 10) ? 1 : 0.16; g.fillRect(8 + i * 11.4, 51, 9, 7); }
    g.globalAlpha = 1; tex.needsUpdate = true;
  };
  group.userData = {
    muzzle, tank: u,
    setColor(hex) {
      tint = hex;
      M.paint.color.set(hex); M.glow.emissive.set(hex); M.glow.emissiveIntensity = 1.25;
      M.fluid.color.set(hex); M.fluid.emissive.set(hex); M.fluid.emissiveIntensity = 0.3;
      drawLed();
    },
    setAmmo(n, max = R.mag) { count = [n, max]; drawLed(); },
    setFill(k) { u.uLevel.value = -TANK_R + 0.003 + Math.max(0, Math.min(1, k)) * (TANK_R * 1.72); },
    dispose() { geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); led?.tex.dispose(); if (geos.length) dropKit(); geos.length = mats.length = 0; group.removeFromParent(); },
  };
  group.userData.setColor(color); group.userData.setFill(1);
  return group;
}

// ---- Ansicht rechts unten ----
// Tiefe in den vordersten Bereich drücken: der Blaster steckt nie sichtbar in Wänden
function pullForward(m) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? '';
  m.onBeforeCompile = (s, r) => { before.call(m, s, r); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = gl_Position.z * 0.04 - gl_Position.w * 0.96;'); };
  m.customProgramCacheKey = () => key + 'vorn';
}
function flashTexture() {
  return canvasTex(128, 128, g => {
    g.translate(64, 64); g.globalCompositeOperation = 'lighter';
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 44);
    glow.addColorStop(0, '#fff'); glow.addColorStop(0.3, 'rgba(255,255,255,.55)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow; g.fillRect(-64, -64, 128, 128);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * 6.283 + (i % 3) * 0.13, l = 34 + (i * 37 % 26), w = 4 + i % 3 * 2;
      g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(Math.cos(a + 1.57) * w, Math.sin(a + 1.57) * w); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.lineTo(Math.cos(a - 1.57) * w, Math.sin(a - 1.57) * w); g.fill();
    }
  }, true);
}
let serial = 0; // Schussnummer läuft über Neuaufbauten weiter, damit Kennungen nie doppelt sind
const r3 = v => Math.round(v * 1e3) / 1e3, r4 = v => Math.round(v * 1e4) / 1e4;
const ease = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
const bump = (k, a, b, c, d) => THREE.MathUtils.smoothstep(k, a, b) * (1 - THREE.MathUtils.smoothstep(k, c, d));

export function createBlaster(app) {
  const { game, bus, camera, calm } = app;
  let color = game.players.get(game.me)?.color ?? '#ff7a1a';
  const holder = new THREE.Group(), gun = buildBlaster(color), tank = gun.userData.tank;
  holder.name = 'blaster-ansicht'; holder.add(gun); camera.add(holder); holder.visible = false;
  const done = new Set();
  gun.traverse(m => { if (!m.isMesh) return; m.frustumCulled = false; if (!done.has(m.material)) { done.add(m.material); pullForward(m.material); } });
  gun.getObjectByName('glas').renderOrder = 5;

  // Mündungsblitz: Stern quer zum Lauf, zwei Flammen längs
  const star = new THREE.PlaneGeometry(0.2, 0.2), flame = new THREE.PlaneGeometry(0.22, 0.09).rotateY(Math.PI / 2).translate(0, 0, -0.08);
  const flashGeo = merge([[star, '#fff'], [flame, '#fff'], [flame.clone().rotateZ(Math.PI / 2), '#fff']]);
  const uv = flashGeo.attributes.uv;
  for (let i = 0; i < 18; i++) { const c = i % 6; uv.setXY(i, c === 2 || c === 4 || c === 5 ? 1 : 0, c === 0 || c === 2 || c === 5 ? 1 : 0); }
  const flashMat = new THREE.MeshBasicMaterial({ map: flashTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  pullForward(flashMat);
  const flash = new THREE.Mesh(flashGeo, flashMat);
  flash.frustumCulled = false; flash.visible = false; flash.renderOrder = 6; gun.userData.muzzle.add(flash);

  const ammo = game.ammo = { n: R.mag, max: R.mag, reloading: false, k: 0 };
  let wait = 0, held = false, left = 0, flashLeft = 0, kick = 0, kickV = 0, roll = 0, low = 0, raise = 1, walk = 0, stride = 0;
  let yaw = null, pitch = 0, swayX = 0, swayY = 0, lean = 0, fall = 0, sloshX = 0, sloshXV = 0, sloshZ = 0, sloshZV = 0, oldSide = 0, oldFront = 0, fill = 1;
  const q = new THREE.Quaternion(), up = V(0, 1, 0), tmp = V(0, 0, 0);

  function reload() {
    if (ammo.reloading || ammo.n >= ammo.max) return;
    ammo.reloading = true; ammo.k = 0; left = R.reloadMs;
    bus.emit('reload', { on: true, ms: R.reloadMs });
  }
  function full() {
    const was = ammo.reloading;
    ammo.n = ammo.max; ammo.reloading = false; ammo.k = 0; left = 0;
    if (was) bus.emit('reload', { on: false, ms: 0 });
  }
  function shoot(me) {
    const a = Math.random() * Math.PI * 2, s = Math.sqrt(Math.random()) * R.spread;
    const d = aim(me.yaw + Math.cos(a) * s, me.pitch + Math.sin(a) * s).map(r4), o = [me.pos.x, me.pos.y + R.eye, me.pos.z].map(r3); // so rundet auch der Versand
    ammo.n--;
    kickV += calm ? 5 : 13; roll = (Math.random() - 0.5) * (calm ? 0 : 0.09); sloshZV += 2.2; sloshXV += (Math.random() - 0.5) * 1.5;
    if (!calm) { flashLeft = 0.055; flash.rotation.z = Math.random() * 6.28; flash.scale.setScalar(0.75 + Math.random() * 0.5); }
    bus.emit('shot', { id: `${game.me}:${++serial}`, by: game.me, o, d, color: me.color, mine: true });
    if (ammo.n <= 0) { bus.emit('empty'); reload(); }
  }
  const off = [
    bus.on('spawn', e => { if (e.me || e.id === game.me) { if (!e.back) { full(); raise = 1; } yaw = null; } }),
    bus.on('phase', e => { if (e.phase === 'spiel') full(); }),
    bus.on('ko', e => { if (e.me && ammo.reloading) { ammo.reloading = false; ammo.k = 0; bus.emit('reload', { on: false, ms: 0 }); } }),
  ];

  const api = {
    group: gun,
    // Weltposition der Mündung
    muzzle(out = new THREE.Vector3()) { return gun.userData.muzzle.getWorldPosition(out); },
    update(dt) {
      const me = game.players.get(game.me), on = !!me && me.alive && !game.watch;
      holder.visible = on;
      if (!on) { flash.visible = false; held = game.input.reload; return; }
      if (me.color !== color) gun.userData.setColor(color = me.color);

      // Schießen und Nachladen
      const free = game.phase === 'spiel' && !game.paused && game.locked;
      if (free && game.input.reload && !held) reload();
      held = game.input.reload;
      if (ammo.reloading && !game.paused) {
        left -= dt * 1000; ammo.k = Math.min(1, 1 - left / R.reloadMs);
        if (left <= 0) full();
      }
      wait = Math.max(wait - dt * 1000, -dt * 1000);
      if (free && game.input.fire && !me.dashing && !ammo.reloading && wait <= 0) {
        if (ammo.n > 0) { shoot(me); wait += R.fireMs; } else reload();
      }

      // Nachschwingen bei Mausbewegung, Schritten, Sprung und Dash
      if (yaw === null) { yaw = me.yaw; pitch = me.pitch; }
      const turn = Math.atan2(Math.sin(me.yaw - yaw), Math.cos(me.yaw - yaw)), tip = me.pitch - pitch, m = calm ? 0.25 : 1;
      yaw = me.yaw; pitch = me.pitch;
      const safe = Math.max(dt, 1e-3), lim = v => Math.max(-1, Math.min(1, v));
      swayX = ease(swayX, lim(turn / safe * 0.12) * m, 11, dt); swayY = ease(swayY, lim(tip / safe * 0.12) * m, 11, dt);
      const cy = Math.cos(me.yaw), sy = Math.sin(me.yaw), side = me.vel.x * cy - me.vel.z * sy, front = -me.vel.x * sy - me.vel.z * cy, speed = Math.hypot(side, front);
      lean = ease(lean, side / R.speed * m, 9, dt); fall = ease(fall, lim(me.vel.y / 9) * m, 9, dt);
      stride = ease(stride, me.onGround && !me.dashing ? Math.min(1, speed / R.speed) : 0, 10, dt); walk += dt * speed * 1.55;
      low = ease(low, me.dashing ? 1 : 0, me.dashing ? 26 : 9, dt); raise = ease(raise, 0, 7, dt);
      // Rückstoß als gedämpfte Feder
      kickV += (-kick * 520 - kickV * 34) * dt; kick += kickV * dt; roll = ease(roll, 0, 14, dt);

      const k = ammo.reloading ? ammo.k : 0, tilt = bump(k, 0, 0.2, 0.78, 1), shake = calm ? 0 : tilt * Math.sin(k * 46) * 0.012;
      const bobX = Math.sin(walk) * 0.009 * stride * m, bobY = -Math.abs(Math.cos(walk)) * 0.011 * stride * m, breathe = calm ? 0 : Math.sin(performance.now() / 900) * 0.0016;
      holder.scale.setScalar(Math.min(1, 0.5 + 0.5 * camera.aspect)); // Hochformat: kleiner
      holder.position.set(Math.min(0.205, 0.155 * camera.aspect) + swayX * 0.03 + bobX - lean * 0.008 - tilt * 0.035,
        -0.238 + swayY * -0.022 + bobY + breathe - fall * 0.022 - low * 0.1 - raise * 0.32 + tilt * 0.035 + shake,
        -0.4 + kick * 0.11 + low * 0.05);
      holder.rotation.set(0.045 + kick * 0.17 - swayY * 0.1 - low * 0.5 - raise * 0.9 + fall * 0.05 + tilt * 0.42, 0.075 + swayX * 0.12 + tilt * 0.38, -lean * 0.07 + roll + swayX * 0.08 + low * 0.35 + tilt * 0.62, 'YXZ');

      // Farbe im Tank: Spiegel bleibt waagerecht, schwappt bei Beschleunigung
      sloshXV += (side - oldSide) * 1.1 + turn * 9; sloshZV += (front - oldFront) * 1.1; oldSide = side; oldFront = front;
      sloshXV += (-sloshX * 130 - sloshXV * 4.2) * dt; sloshZV += (-sloshZ * 130 - sloshZV * 4.2) * dt;
      sloshX = lim((sloshX + sloshXV * dt) / 0.6) * 0.6; sloshZ = lim((sloshZ + sloshZV * dt) / 0.6) * 0.6;
      gun.getWorldQuaternion(q).invert();
      tmp.set(sloshX * m, 0, sloshZ * m);
      tank.uUp.value.copy(up).applyQuaternion(q).add(tmp).normalize();
      tank.uWave.value = calm ? 0 : Math.min(0.004, (Math.abs(sloshXV) + Math.abs(sloshZV)) * 0.0007) * Math.sin(performance.now() / 60);

      // Tank füllt sich, Anzeige zählt hoch
      const grow = THREE.MathUtils.smoothstep(k, 0.22, 0.8), shown = ammo.reloading ? Math.round(ammo.n + (ammo.max - ammo.n) * grow) : ammo.n;
      fill = ease(fill, shown / ammo.max, 14, dt);
      gun.userData.setFill(fill); gun.userData.setAmmo(shown, ammo.max);

      flashLeft -= dt; flash.visible = flashLeft > 0;
      if (flash.visible) flashMat.color.set(color).lerp(tmp2, 0.25).multiplyScalar(0.5 + flashLeft * 18);
    },
    dispose() {
      off.forEach(f => f()); flashGeo.dispose(); flashMat.map.dispose(); flashMat.dispose(); star.dispose(); flame.dispose();
      gun.userData.dispose(); holder.removeFromParent();
      if (app.blaster === api) delete app.blaster;
    },
  };
  const tmp2 = new THREE.Color('#fff');
  app.blaster = api; // Kugeln fragen hier nach der Mündung
  return api;
}
