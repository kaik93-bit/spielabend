// Keller-Farbchaos: Farbkleckse. Alle Kleckse in einem Zeichenaufruf, Umrisse aus einem selbst gebauten Atlas, Nasen rechnet der Shader
import * as THREE from 'three';
import { R, chance, rampHeight } from './basis.js';
import { takeGloss, dropGloss } from './blaster.js';

const MAX = 1500, DROP = 60;         // ist alles voll, werden mindestens 60 Plätze am Stück frei
const COLS = 4, ROWS = 3, CELL = 256; // 12 Formen, Atlas 1024 x 768
const REACH = 1.42;                  // halbe Kachel in Kleckradien: so weit fliegen Spritzer
const COVER = R.splat * 0.42;        // näher beieinander gilt der alte Klecks als verdeckt
const EDGE = 0.1;                    // Abstand zum Rand, den ein Kanal abbildet

// ---- Atlas: R = Abstand zum Umriss (0.5 = Rand), G/B = Neigung der Oberfläche, A = Dicke ----
let atlas = null, users = 0;
function shape(no) { // Bausteine in Kacheleinheiten (-1..1): [x0, y0, r0, x1, y1, r1]
  let s = 7919 * (no + 1);
  const rnd = () => { s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 | 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; };
  const parts = [], base = 0.36 + rnd() * 0.07, lean = rnd() * 6.283, pull = no % 4 === 3 ? 0.2 : 0.07; // jede vierte Form ist schräg getroffen
  parts.push([0, 0, base, Math.cos(lean) * pull, Math.sin(lean) * pull, base * 0.9]);
  for (let i = 0, n = 5 + rnd() * 3 | 0; i < n; i++) { const a = i / n * 6.283 + rnd(), d = base * (0.72 + rnd() * 0.32), r = 0.08 + rnd() * 0.1; parts.push([Math.cos(a) * d, Math.sin(a) * d, r, Math.cos(a) * d * 0.5, Math.sin(a) * d * 0.5, r]); }
  for (let i = 0, n = 9 + rnd() * 6 | 0; i < n; i++) { // Finger mit Tropfen am Ende
    const a = i / n * 6.283 + (rnd() - 0.5) * 0.5, far = Math.cos(a - lean) * (no % 4 === 3 ? 0.16 : 0.04), l = base + 0.1 + rnd() * rnd() * 0.4 + far, w = 0.012 + rnd() * 0.022, c = Math.cos(a), q = Math.sin(a), e = Math.min(0.84, l), tip = w * (1.25 + rnd() * 0.9);
    parts.push([c * base * 0.75, q * base * 0.75, w * 2.6, c * e, q * e, w * 0.75], [c * e, q * e, tip, c * (e - 0.03), q * (e - 0.03), tip * 0.8]);
    if (rnd() < 0.6) { const f = Math.min(0.92, e + 0.06 + rnd() * 0.12), r = 0.009 + rnd() * 0.017, b = a + (rnd() - 0.5) * 0.12; parts.push([Math.cos(b) * f, Math.sin(b) * f, r, Math.cos(b) * (f - r * 1.6), Math.sin(b) * (f - r * 1.6), r * 0.7]); }
  }
  for (let i = 0; i < 12; i++) { const a = rnd() * 6.283, d = base + 0.12 + rnd() * 0.42, r = 0.007 + rnd() * rnd() * 0.03; if (d + r < 0.94) parts.push([Math.cos(a) * d, Math.sin(a) * d, r, Math.cos(a) * d, Math.sin(a) * d, r]); }
  return { parts, waves: [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6] };
}
function buildAtlas() {
  const W = COLS * CELL, data = new Uint8Array(W * ROWS * CELL * 4), sd = new Float32Array(CELL * CELL), hi = new Float32Array(CELL * CELL);
  for (let no = 0; no < COLS * ROWS; no++) {
    const { parts, waves: w } = shape(no), K = 0.045;
    sd.fill(9);
    for (const [x0, y0, r0, x1, y1, r1] of parts) { // weiches Verschmelzen, nur in der Umgebung des Bausteins
      const pad = Math.max(r0, r1) + EDGE + K, px = v => (v + 1) / 2 * CELL, dx = x1 - x0, dy = y1 - y0, ll = dx * dx + dy * dy;
      const i0 = Math.max(0, px(Math.min(x0, x1) - pad) | 0), i1 = Math.min(CELL - 1, Math.ceil(px(Math.max(x0, x1) + pad))), j0 = Math.max(0, px(Math.min(y0, y1) - pad) | 0), j1 = Math.min(CELL - 1, Math.ceil(px(Math.max(y0, y1) + pad)));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) / CELL * 2 - 1, y = (j + 0.5) / CELL * 2 - 1, k = ll ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / ll)) : 0;
        const ex = x - x0 - dx * k, ey = y - y0 - dy * k, d = Math.sqrt(ex * ex + ey * ey) - r0 - (r1 - r0) * k, at = j * CELL + i, old = sd[at], m = Math.max(K - Math.abs(old - d), 0) / K;
        sd[at] = Math.min(old, d) - m * m * K * 0.25;
      }
    }
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) { // Höhe: runder Rand, wulstige Mitte
      const at = j * CELL + i, x = i / CELL * 2 - 1, y = j / CELL * 2 - 1, r = Math.hypot(x, y), a = Math.atan2(y, x);
      sd[at] += 0.006 * Math.sin(x * 23 + w[0]) * Math.sin(y * 21 + w[1]);
      const deep = Math.max(0, Math.min(1, -sd[at] / 0.075)), dome = Math.sqrt(deep * (2 - deep));
      const lumps = Math.sin(x * 9 + w[2] + 2 * Math.sin(y * 7 + w[0])) * Math.sin(y * 10 + w[3] + 2 * Math.sin(x * 6 + w[1])) * 0.09 + Math.sin(r * 34 + 2 * Math.sin(a * 3 + w[1])) * 0.045 * Math.max(0, 1 - r * 1.5) * Math.min(1, r * r * 40);
      hi[at] = dome * 0.75 + (0.16 + lumps) * dome * Math.min(1, Math.max(0, -sd[at] / 0.16));
    }
    const ox = no % COLS * CELL, oy = Math.floor(no / COLS) * CELL, h = (i, j) => hi[Math.max(0, Math.min(CELL - 1, j)) * CELL + Math.max(0, Math.min(CELL - 1, i))];
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
      const gx = (h(i - 1, j) - h(i + 1, j)) * 5.5, gy = (h(i, j - 1) - h(i, j + 1)) * 5.5, l = Math.hypot(gx, gy, 1), at = ((oy + j) * W + ox + i) * 4;
      data[at] = Math.max(0, Math.min(1, 0.5 - sd[j * CELL + i] / (EDGE * 2))) * 255;
      data[at + 1] = (gx / l * 0.5 + 0.5) * 255; data[at + 2] = (gy / l * 0.5 + 0.5) * 255; data[at + 3] = Math.min(1, h(i, j)) * 255;
    }
  }
  const t = new THREE.DataTexture(data, W, ROWS * CELL, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

const VERT_HEAD = `
attribute vec4 aForm;   // Kachel, Drehung, Radius, Geburt
attribute vec4 aBound;  // Grenzen der Fläche um den Einschlag, in Metern
attribute vec4 aExtra;  // Zufall, Länge der Nasen in Radien, Verschwinden ab, -
attribute vec3 aCut;    // zusätzliche Schnittlinie (Seiten von Rampen)
varying vec2 vAt; flat varying vec4 vForm, vMore; flat varying vec3 vCut, vSide, vUp;`;
const VERT = `
float kill = aExtra.z;
float size = aForm.z * ${REACH.toFixed(2)};
vec2 at = position.xy * size;
if (position.y < 0.0) at.y -= aForm.z * aExtra.y;
at = clamp(at, aBound.xz, aBound.yw) * step(0.001, kill);
vec3 transformed = vec3(at, 0.0);
vAt = at; vForm = aForm; vMore = aExtra; vMore.z = kill; vCut = aCut;
vSide = normalMatrix * mat3(instanceMatrix) * vec3(1.0, 0.0, 0.0);
vUp = normalMatrix * mat3(instanceMatrix) * vec3(0.0, 1.0, 0.0);`;
const FRAG_HEAD = `
uniform sampler2D uAtlas; uniform float uTime, uCalm;
varying vec2 vAt; flat varying vec4 vForm, vMore; flat varying vec3 vCut, vSide, vUp;
float rnd(float n) { return fract(sin(n * 78.233 + vMore.x * 43.17) * 4375.85); }`;
const FRAG = `
if (dot(vCut, vec3(vAt, 1.0)) < 0.0) discard;
float age = uTime - vForm.w, rad = vForm.z;
// Aufploppen mit leichtem Überschwingen
float pop = mix(1.0 - exp(-age * 26.0) * (cos(age * 34.0) * 0.8), 1.0, uCalm) * vMore.z;
float ca = cos(vForm.y), sa = sin(vForm.y);
vec2 q = vec2(ca * vAt.x + sa * vAt.y, -sa * vAt.x + ca * vAt.y) / (rad * ${REACH.toFixed(2)} * max(pop, 0.02));
vec2 tile = vec2(mod(vForm.x, ${COLS}.0), floor(vForm.x / ${COLS}.0));
vec4 tex = texture2D(uAtlas, (clamp(q * 0.5 + 0.5, 0.004, 0.996) + tile) / vec2(${COLS}.0, ${ROWS}.0));
float inTile = step(max(abs(q.x), abs(q.y)), 1.0);
float field = tex.r * inTile, thick = tex.a * inTile;
float soft = clamp(fwidth(field) * 0.75, 0.012, 0.3);
float cover = smoothstep(0.5 - soft, 0.5 + soft, field);
float shade = smoothstep(0.24, 0.5, field) * 0.34;
vec2 slope = (tex.gb * 2.0 - 1.0) * inTile;
slope = vec2(ca * slope.x - sa * slope.y, sa * slope.x + ca * slope.y);
if (vMore.y > 0.0 && vAt.y < 0.0 && abs(vAt.x) < rad * 0.75) { // Nasen laufen an der Wand herunter
  float px = max(fwidth(vAt.x), fwidth(vAt.y)) * 0.75 + 0.0006;
  for (int i = 0; i < 6; i++) {
    float f = float(i), a = rnd(f + 1.0), b = rnd(f + 11.0), c = rnd(f + 23.0);
    float x = ((f + 0.15 + 0.7 * a) / 6.0 - 0.5) * rad * 0.98;
    float full = rad * (0.42 + vMore.y * b * b * 0.92), run = full * mix(1.0 - exp(-max(age - 0.12, 0.0) * (0.45 + c * 1.1)), 1.0, uCalm) * vMore.z;
    float w = rad * (0.022 + 0.026 * c), down = -vAt.y, k = clamp(down / max(run, 0.001), 0.0, 1.0);
    x += sin(down * 9.0 / rad * 0.72 + a * 6.0) * rad * 0.008;
    float body = w * (0.72 + 1.5 * exp(-max(down - rad * 0.42, 0.0) / (rad * 0.12)) * step(0.0, down));
    body = mix(body, w * 0.62, smoothstep(0.35, 0.9, k));
    body *= smoothstep(0.0, 0.3, down / rad); // beginnt spitz mitten im Klecks
    float dy = down - clamp(down, 0.0, run);
    vec2 bead = vec2(vAt.x - x, (down - run) * (down > run ? 1.0 : 0.55));
    float d1 = length(vec2(vAt.x - x, dy)) - body, d2 = length(bead) - w * 1.45, d = min(d1, d2);
    float c1 = 1.0 - smoothstep(-px, px, d);
    if (c1 > 0.0) {
      float r2 = d2 < d1 ? w * 1.45 : body, side = clamp((vAt.x - x) / r2, -1.0, 1.0), tip = d2 < d1 ? clamp(-(down - run) / r2, -1.0, 1.0) : 0.0;
      float over = c1 * (1.0 - smoothstep(0.55, 0.85, field));
      slope = mix(slope, vec2(side, tip) * 0.8, over); thick = mix(thick, 0.55 + 0.4 * (1.0 - side * side), over);
    }
    cover = max(cover, c1); shade = max(shade, (1.0 - smoothstep(0.0, w * 1.3, d)) * 0.3);
  }
}
float alpha = max(cover, shade * vMore.z);
if (alpha < 0.004) discard;
vec3 paint = vColor * (0.80 + 0.26 * thick) * (0.93 + 0.14 * rnd(40.0));
diffuseColor.rgb = mix(vec3(0.0), paint, cover / max(alpha, 0.001));
diffuseColor.a = alpha;`;

export function createSplats(app) {
  const { scene, bus } = app;
  users++; atlas ??= buildAtlas();
  const geo = new THREE.PlaneGeometry(2, 2);
  const attr = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const form = attr('aForm', 4), bound = attr('aBound', 4), extra = attr('aExtra', 4), cut = attr('aCut', 3);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0, envMap: takeGloss(), envMapIntensity: 1.5, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const uniforms = { uAtlas: { value: atlas }, uTime: { value: 0 }, uCalm: { value: app.calm ? 1 : 0 } };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VERT_HEAD).replace('#include <begin_vertex>', VERT);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + FRAG_HEAD)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + FRAG)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.6, roughness + 0.1 * (1.0 - thick), cover);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normalize(vSide) * slope.x + normalize(vUp) * slope.y + normal * sqrt(max(0.05, 1.0 - dot(slope, slope))));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * cover * (0.26 + 0.12 * thick + 0.9 * exp(-age * 7.0) * (1.0 - uCalm));');
  };
  mat.customProgramCacheKey = () => 'farbklecks';
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.name = 'kleckse'; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = -1; mesh.count = 0; mesh.visible = false;
  scene.add(mesh);
  const all = [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3], [form, 4], [bound, 4], [extra, 4], [cut, 3]];

  const ids = [], faces = [], tint = new THREE.Color(), n = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3();
  let time = 0, lo = Infinity, hi = -1;                       // geänderter Bereich seit dem letzten Bild
  const touch = i => { lo = Math.min(lo, i); hi = Math.max(hi, i); };

  const hide = i => { extra.array[i * 4 + 2] = 0; touch(i); };

  // Alles voll: verdeckte Plätze schließen, reicht das nicht, fallen die ältesten weg
  function pack() {
    let seen = 0, n = 0;
    for (let i = 0; i < ids.length; i++) if (extra.array[i * 4 + 2]) seen++;
    let skip = Math.max(0, seen - (MAX - DROP));
    for (let i = 0; i < ids.length; i++) {
      if (!extra.array[i * 4 + 2] || skip-- > 0) continue;
      if (n !== i) { for (const [a, s] of all) a.array.copyWithin(n * s, i * s, (i + 1) * s); ids[n] = ids[i]; faces[n] = faces[i]; }
      n++;
    }
    ids.length = faces.length = n; touch(0); touch(Math.max(0, n - 1));
  }
  // Die Reihenfolge im Puffer ist die Malreihenfolge
  function add(hit, color, id, old) {
    if (!hit?.p || !hit.n) return;
    if (ids.length >= MAX) pack();
    // Ein neuer Klecks fast genau auf einem alten verdeckt ihn: weg damit, sonst stapeln sich die Lagen und kosten Rechenzeit
    const P = mesh.instanceMatrix.array, face = hit.face ?? '';
    for (let j = 0; j < ids.length; j++) {
      const o = j * 16 + 12;
      if (faces[j] === face && extra.array[j * 4 + 2] && Math.hypot(P[o] - hit.p[0], P[o + 1] - hit.p[1], P[o + 2] - hit.p[2]) < COVER) hide(j);
    }
    const i = ids.length, key = String(id), rad = R.splat * (0.86 + chance(key, 1) * 0.36);
    n.fromArray(hit.n);
    const wall = Math.abs(n.y) < 0.5;
    // Ebene: y zeigt an Wänden nach oben, sonst nach hinten
    y.set(0, wall ? 1 : 0, wall ? 0 : -1); y.addScaledVector(n, -y.dot(n)).normalize(); x.crossVectors(y, n);
    const M = mesh.instanceMatrix.array, o = i * 16, lift = 0.004;
    M.set([x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, n.x, n.y, n.z, 0, hit.p[0] + n.x * lift, hit.p[1] + n.y * lift, hit.p[2] + n.z * lift, 1], o);
    // Grenzen der Fläche in Meter auf der Ebene umrechnen (Rampen sind geneigt)
    const B = hit.bounds, lim = [-9, 9, -9, 9];
    if (B) {
      const U = hit.axis === 0 ? 1 : 0, W = hit.axis === 2 ? 1 : 2, range = { [U]: [B[0], B[1]], [W]: [B[2], B[3]] };
      [x, y].forEach((e, j) => {
        const c = e.toArray(), a = Math.abs(c[U]) > Math.abs(c[W]) ? U : W, p = (range[a][0] - hit.p[a]) / c[a], q = (range[a][1] - hit.p[a]) / c[a];
        lim[j * 2] = Math.min(p, q, 0); lim[j * 2 + 1] = Math.max(p, q, 0);
      });
    }
    bound.array.set(lim, i * 4);
    // Seite einer Rampe: oberhalb der Schräge wegschneiden
    let line = [0, 0, 1];
    const ramp = wall && /^r\d/.test(hit.face ?? '') ? app.arena?.ramps?.[parseInt(hit.face.slice(1), 10)] : null;
    if (ramp) {
      const cx = (ramp.min[0] + ramp.max[0]) / 2, cz = (ramp.min[1] + ramp.max[1]) / 2, sx = ramp.axis === 'x', px = Math.max(ramp.min[0], Math.min(ramp.max[0], hit.p[0])), pz = Math.max(ramp.min[1], Math.min(ramp.max[1], hit.p[2]));
      const h = rampHeight(ramp, sx ? px : cx, sx ? cz : pz), rise = (ramp.to - ramp.from) / (sx ? ramp.max[0] - ramp.min[0] : ramp.max[1] - ramp.min[1]);
      line = [rise * (sx ? x.x : x.z), -1, Math.max(0, h - hit.p[1])];
    }
    cut.array.set(line, i * 3);
    // Nasen: an Wänden bis gut einen Radius unter den Klecks, manche Kleckse tropfen kaum
    const drip = wall ? 0.35 + chance(key, 4) * 1.15 : 0;
    form.array.set([Math.floor(chance(key, 2) * COLS * ROWS), chance(key, 3) * Math.PI * 2, rad, old ? time - 60 : time], i * 4);
    extra.array.set([chance(key, 5) * 10, drip, 1, 0], i * 4);
    tint.set(color).toArray(mesh.instanceColor.array, i * 3);
    ids.push(key); faces.push(face); touch(i);
  }
  function clear() { ids.length = faces.length = 0; mesh.count = 0; mesh.visible = false; lo = Infinity; hi = -1; }

  const off = [
    bus.on('impact', e => add(e.hit ? { ...e.hit, p: e.p ?? e.hit.p, n: e.n ?? e.hit.n } : e, e.color, e.id)),
    bus.on('splats', e => { for (const s of (e.list ?? []).slice(-MAX)) add(s.hit, s.color, s.id, true); }),
    // Bestätigter Treffer kam erst nach dem Einschlag an: beim Gastgeber gibt es den Klecks nicht, also weg damit
    bus.on('hit', e => { for (let i = ids.length - 1; i >= Math.max(0, ids.length - 80); i--) if (ids[i] === e.shot) hide(i); }),
  ];

  return {
    mesh, clear,
    get count() { return ids.length; },
    update(dt) {
      time += dt; uniforms.uTime.value = time;
      mesh.count = ids.length; mesh.visible = ids.length > 0;
      if (hi < 0) return;
      for (const [a, s] of all) { a.clearUpdateRanges(); a.addUpdateRange(lo * s, (hi - lo + 1) * s); a.needsUpdate = true; }
      lo = Infinity; hi = -1;
    },
    dispose() {
      off.forEach(f => f()); mesh.removeFromParent(); mesh.dispose(); geo.dispose(); mat.dispose(); dropGloss();
      if (--users <= 0) { atlas.dispose(); atlas = null; users = 0; }
    },
  };
}
