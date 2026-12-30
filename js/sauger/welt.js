// Die 3D-Welt des Staubsauger-Simulators: Orte, Dinge, Sauger mit Figuren, Boss, Schmutz.
// Modelle kommen aus assets/quelle/sauger.py (Blender). Kennt weder Netz noch Knöpfe.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { skin, cleanFig } from '../figur.js';
import { COLORS } from '../util.js';
import * as Z from './zahlen.js';

const LOOK = [
  { sky: '#173a40', sun: '#fff0dc', power: 2.4, hemi: ['#f4f3f0', '#56605f', 1.9], dirt: '176,158,142', fog: [40, 75] },
  { sky: '#9edbf5', sun: '#fff3d0', power: 3, hemi: ['#d9f3ff', '#5f8a4a', 1.5], dirt: '150,92,38', fog: [45, 95] },
  { sky: '#f0b48c', sun: '#ffecd6', power: 2.7, hemi: ['#f3ecf2', '#5a6480', 1.9], dirt: '34,31,42', fog: [42, 85] },
  { sky: '#a9e0fb', sun: '#fff6dc', power: 3, hemi: ['#e8f8ff', '#3f86a8', 1.5], dirt: '240,250,255', fog: [48, 100] },
  { sky: '#120c2c', sun: '#fff0d8', power: 2.6, hemi: ['#c9bcff', '#3a2a70', 1.7], dirt: '196,150,255', fog: [55, 120] },
];
const ROOT = new URL('../../assets/sauger/', import.meta.url).href;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const START = []; // erster Platz jeder Stufe
Z.SLOT_TIER.forEach((t, i) => { START[t] ??= i; });

const MATS = {
  matt: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
  glanz: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32 }),
  leucht: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
const loader = new GLTFLoader(), files = new Map();
// Datei laden; liefert je Modell eine Liste [Geometrie, Material]
function load(name) {
  if (!files.has(name)) {
    const job = loader.loadAsync(ROOT + name + '.glb').then(({ scene }) => {
      const out = {};
      for (const node of scene.children) {
        const list = [];
        node.traverse(o => { if (o.isMesh) list.push([o.geometry, MATS[o.material.name.split('.')[0]] ?? MATS.matt]); });
        out[node.name] = list;
      }
      return out;
    });
    job.catch(() => files.delete(name)); // beim nächsten Mal neu versuchen
    files.set(name, job);
  }
  return files.get(name);
}
const model = (list, shadow = true) => {
  const g = new THREE.Group();
  for (const [geo, mat] of list) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow && mat !== MATS.leucht;
    m.receiveShadow = mat !== MATS.leucht;
    g.add(m);
  }
  return g;
};

// ---- Figur: Umriss aus js/figur.js als Drehkörper, von vorn und hinten bemalt ----
const BODY = [[0.1, 68], [10, 79], [17.6, 94], [24.6, 110], [33, 126], [35, 133], [32, 139], [24, 142], [0.1, 142]];
let shapes;
function figureShapes() {
  if (shapes) return shapes;
  const pts = BODY.map(([r, y]) => new THREE.Vector2(r / 100, (150 - y) / 100)).reverse();
  const make = (geo, back) => {
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.25 + (back ? 0.5 : 0) + p.getX(i) * 0.47 * (back ? -1 : 1), p.getY(i) / 1.5);
    return geo;
  };
  const half = back => {
    const start = back ? Math.PI / 2 : -Math.PI / 2;
    const head = new THREE.SphereGeometry(0.27, 14, 16, back ? Math.PI : 0, Math.PI).translate(0, 0.96, 0);
    return [make(new THREE.LatheGeometry(pts, 14, start, Math.PI), back), make(head, back)];
  };
  return shapes = [...half(false), ...half(true)];
}
const picture = svg => new Promise((ok, no) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = no;
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
});
function figure3d(raw, crown, basis) {
  const fig = cleanFig(raw), g = new THREE.Group(), cv = document.createElement('canvas');
  cv.width = 512; cv.height = 384;
  const c2 = cv.getContext('2d');
  c2.fillStyle = COLORS[fig.c];
  c2.fillRect(0, 0, 512, 384);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.6 });
  for (const geo of figureShapes()) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); }
  Promise.all([picture(skin(fig, false)), picture(skin(fig, true))]).then(([a, b]) => {
    c2.drawImage(a, 0, 0, 256, 384);
    c2.drawImage(b, 256, 0, 256, 384);
    map.needsUpdate = true;
  }).catch(() => {});
  const hat = crown ? 'krone' : fig.h ? 'hut-' + fig.h : '';
  if (basis[hat]) g.add(model(basis[hat]));
  if (fig.x === 4) g.add(model(basis.kopfhoerer));
  g.userData.free = () => { map.dispose(); mat.dispose(); };
  return g;
}
function nameTag(name) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  cv.width = 512; cv.height = 96;
  c.font = '800 52px "Segoe UI",system-ui,sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 12;
  c.lineJoin = 'round';
  c.strokeStyle = '#0a2024d0';
  c.strokeText(name, 256, 48, 490);
  c.fillStyle = '#fff';
  c.fillText(name, 256, 48, 490);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }));
  s.renderOrder = 5;
  return s;
}

// Kellerdielen: Helligkeit angleichen und Fugen aufhellen, damit der Boden nicht mit den Sachen konkurriert
function calmFloor(list) {
  const plank = new THREE.Color('#7a6250'), c = new THREE.Color();
  for (const [geo] of list) {
    const p = geo.attributes.position, col = geo.attributes.color;
    if (!col || geo.userData.calm) continue;
    geo.userData.calm = true;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y > 0.02) continue;
      c.fromBufferAttribute(col, i).lerp(plank, 0.72);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }
}

export async function openWorld(canvas) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { throw new Error('webgl'); }
  const basis = await load('basis');
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  let ratio = Math.min(devicePixelRatio || 1, 1.75);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 1, 160);
  const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 });
  sun.shadow.intensity = 0.5; // weich und hell, damit der Boden ruhig bleibt
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(hemi, sun, sun.target);
  scene.fog = new THREE.Fog('#000', 40, 80);

  // ---- Ort und Dinge ----
  let place = -1, wanted = -1, stageSet = null, kinds = {}, boss = null, token = 0;
  let size = 0, scale = 1;
  const items = Array.from({ length: Z.SLOTS }, () => ({ gen: 1, on: false, mode: 'gone', t: 0 }));
  const middle = {}, off = new THREE.Vector3(); // halbe Höhe je Ding, zum Drehen um die eigene Mitte
  const dummy = new THREE.Object3D(), GOLD = new THREE.Color(2.6, 1.7, 0.25), WHITE = new THREE.Color(1, 1, 1);

  function clearPlace() {
    if (!stageSet) return;
    scene.remove(stageSet);
    stageSet.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    stageSet = null; boss = null; kinds = {};
  }
  async function setPlace(i) {
    if (i === wanted) return;
    wanted = i;
    const mine = ++token, set = await load(Z.PLACES[i].id);
    if (mine !== token) return;
    clearPlace();
    place = i;
    stageSet = new THREE.Group();
    if (i === 0) calmFloor(set.kulisse);
    const room = model(set.kulisse, false);
    stageSet.add(room);
    for (const [kind, , tier] of Z.PLACES[i].items) {
      middle[kind] = Math.max(...set[kind].map(([geo]) => { geo.boundingBox ?? geo.computeBoundingBox(); return geo.boundingBox.max.y; })) / 2;
      const n = Z.SLOT_TIER.filter(t => t === tier).length;
      kinds[kind] = set[kind].map(([geo, mat]) => {
        const m = new THREE.InstancedMesh(geo, mat, n);
        m.castShadow = mat !== MATS.leucht;
        m.receiveShadow = mat !== MATS.leucht;
        m.frustumCulled = false;
        for (let k = 0; k < n; k++) { m.setMatrixAt(k, dummy.matrix.makeScale(0, 0, 0)); m.setColorAt(k, WHITE); }
        stageSet.add(m);
        return m;
      });
    }
    boss = model(set.boss);
    boss.visible = false;
    stageSet.add(boss);
    scene.add(stageSet);
    const L = LOOK[i];
    scene.background = new THREE.Color(L.sky);
    scene.fog.color.set(L.sky);
    [scene.fog.near, scene.fog.far] = L.fog;
    sun.color.set(L.sun);
    sun.intensity = L.power;
    hemi.color.set(L.hemi[0]);
    hemi.groundColor.set(L.hemi[1]);
    hemi.intensity = L.hemi[2];
    soil(true);
    items.forEach((it, k) => { const { gen, shiny } = it; it.gen = -1; setItem(k, gen, shiny); });
    // Den nächsten Ort schon im Hintergrund holen
    if (Z.PLACES[i + 1]) setTimeout(() => load(Z.PLACES[i + 1].id).catch(() => {}), 8000);
  }
  function draw(i, x, y, z, s, turn, tilt = 0, roll = 0) {
    const it = items[i], list = kinds[it.kind];
    if (!list) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(tilt, turn, roll);
    dummy.scale.setScalar(s);
    if (tilt || roll) {
      const h = middle[it.kind] * s;
      dummy.position.y += h;
      dummy.position.sub(off.set(0, h, 0).applyEuler(dummy.rotation));
    }
    dummy.updateMatrix();
    for (const m of list) { m.setMatrixAt(i - START[it.tier], dummy.matrix); m.instanceMatrix.needsUpdate = true; }
  }
  const hide = i => draw(i, 0, -50, 0, 0, 0);
  // Stand eines Platzes übernehmen (gerade = da, ungerade = weg)
  function setItem(i, gen, shiny, soft) {
    const it = items[i];
    if (it.gen === gen && it.shiny === shiny) return;
    if (it.kind && kinds[it.kind]) hide(i);
    Object.assign(it, { gen, shiny, on: gen % 2 === 0 });
    if (place < 0) return;
    if (!it.on) { it.mode = 'gone'; return; }
    Object.assign(it, Z.thing(place, i, gen), { mode: soft && !calm ? 'in' : 'idle', t: 0 });
    for (const m of kinds[it.kind] ?? []) { m.setColorAt(i - START[it.tier], shiny ? GOLD : WHITE); m.instanceColor.needsUpdate = true; }
    if (it.mode === 'idle') draw(i, it.x, 0, it.z, it.size, it.turn);
  }
  // Ding fliegt zum Sauger von who; danach done()
  function pull(i, who, ms, done) {
    const it = items[i];
    if (it.mode === 'gone' || it.mode === 'pull') return false;
    Object.assign(it, { mode: 'pull', t: 0, ms, who, done });
    return true;
  }

  // ---- Schmutzschicht, die man wegsaugt ----
  const dirtCv = document.createElement('canvas'), dirt = dirtCv.getContext('2d');
  dirtCv.width = 384; dirtCv.height = 288;
  const dirtMap = new THREE.CanvasTexture(dirtCv);
  dirtMap.colorSpace = THREE.SRGBColorSpace;
  const dirtMesh = new THREE.Mesh(new THREE.PlaneGeometry(Z.HALF.x * 2 + 2, Z.HALF.z * 2 + 2), new THREE.MeshLambertMaterial({ map: dirtMap, transparent: true, depthWrite: false }));
  dirtMesh.rotation.x = -Math.PI / 2;
  dirtMesh.position.y = 0.045;
  dirtMesh.receiveShadow = true;
  scene.add(dirtMesh);
  let dirtAt = 0, dirtDue = false;
  const toDirt = (x, z) => [(x + Z.HALF.x + 1) / (Z.HALF.x * 2 + 2) * 384, (z + Z.HALF.z + 1) / (Z.HALF.z * 2 + 2) * 288];
  function soil(all) {
    if (all) dirt.clearRect(0, 0, 384, 288);
    dirt.globalCompositeOperation = 'source-over';
    for (let i = 0; i < (all ? 420 : 5); i++) {
      const x = Math.random() * 384, y = Math.random() * 288, r = 8 + Math.random() * 30, g = dirt.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${LOOK[place].dirt},.08)`);
      g.addColorStop(1, `rgba(${LOOK[place].dirt},0)`);
      dirt.fillStyle = g;
      dirt.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < (all ? 800 : 6); i++) {
      dirt.fillStyle = `rgba(${LOOK[place].dirt},${0.1 + Math.random() * 0.2})`;
      dirt.fillRect(Math.random() * 384, Math.random() * 288, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6);
    }
    dirtDue = true;
  }
  function clean(x, z, r) {
    const [u, v] = toDirt(x, z), k = r * 11, g = dirt.createRadialGradient(u, v, k * 0.2, u, v, k);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    dirt.globalCompositeOperation = 'destination-out';
    dirt.fillStyle = g;
    dirt.fillRect(u - k, v - k, k * 2, k * 2);
    dirtDue = true;
  }

  // ---- Staubflocken und Funken ----
  const PUFFS = 220, puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85 }), PUFFS);
  const SPARKS = ['#ffcf5a', '#fff3c4', '#ff9d3f'].map(c => new THREE.Color(c)), DUST = new THREE.Color('#efe6dc');
  for (let i = 0; i < PUFFS; i++) puffs.setColorAt(i, DUST);
  puffs.frustumCulled = false;
  const puff = Array.from({ length: PUFFS }, () => ({ t: 1 }));
  let puffAt = 0;
  scene.add(puffs);
  function blow(x, y, z, to, ms = 380, burst = false, spark = false) {
    const n = puffAt++ % PUFFS;
    puffs.setColorAt(n, spark ? SPARKS[puffAt % 3] : DUST);
    puffs.instanceColor.needsUpdate = true;
    Object.assign(puff[n], { x, y, z, to, ms, t: 0, burst, vx: (Math.random() - 0.5) * 9, vy: 3 + Math.random() * 5, vz: (Math.random() - 0.5) * 9, s: 0.6 + Math.random() });
  }

  // ---- Sauger der Spieler ----
  const men = new Map();
  function setMan(id, { name, fig, crown, me }) {
    const sig = JSON.stringify([name, fig, crown]);
    let m = men.get(id);
    if (m?.sig === sig) return m;
    const old = m;
    if (old) dropMan(id);
    const g = new THREE.Group(), hull = basis['sauger-farbe'], tint = new THREE.MeshStandardMaterial({ vertexColors: true, color: COLORS[cleanFig(fig).c], roughness: 0.3 });
    for (const [geo] of hull) { const h = new THREE.Mesh(geo, tint); h.castShadow = h.receiveShadow = true; g.add(h); }
    g.add(model(basis['sauger-teile']));
    const pic = figure3d(fig, crown, basis);
    pic.position.set(0, 0.55, -0.32);
    pic.scale.setScalar(0.98);
    g.add(pic);
    let tag = null;
    if (!me) { tag = nameTag(name); scene.add(tag); }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 56), new THREE.MeshBasicMaterial({ color: '#ffcf5a', transparent: true, opacity: 0.5, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.07;
    ring.visible = !!me;
    scene.add(g, ring);
    m = { id, sig, g, pic, tag, ring, me, tint, x: old?.x ?? 0, z: old?.z ?? 0, r: old?.r ?? 0, tx: old?.tx ?? 0, tz: old?.tz ?? 0, tr: old?.tr ?? 0, seen: old?.seen ?? false, turbo: old?.turbo ?? 0, stun: old?.stun ?? 0, gulp: 0, speed: 0 };
    g.visible = !!me || m.seen;
    if (tag) tag.visible = g.visible;
    men.set(id, m);
    return m;
  }
  function dropMan(id) {
    const m = men.get(id);
    if (!m) return;
    scene.remove(m.g, m.ring);
    m.ring.geometry.dispose();
    m.ring.material.dispose();
    m.pic.userData.free();
    m.tint.dispose();
    if (m.tag) { scene.remove(m.tag); m.tag.material.map.dispose(); m.tag.material.dispose(); }
    men.delete(id);
  }
  const mouth = m => [m.x + Math.sin(m.r) * 1.0 * scale, m.z + Math.cos(m.r) * 1.0 * scale];

  // ---- Saugroboter: fahren nur zur Zierde herum ----
  const bots = [];
  function setBots(n) {
    while (bots.length < n) {
      const g = model(basis.roboter);
      g.scale.setScalar(1.15);
      scene.add(g);
      bots.push({ g, x: (Math.random() - 0.5) * 30, z: (Math.random() - 0.5) * 22, r: Math.random() * 6.3, turn: 0 });
    }
    while (bots.length > n) scene.remove(bots.pop().g);
  }

  // ---- Boss und seine Schläge ----
  const foe = { on: false, x: 0, z: 0, tx: 0, tz: 0, hurt: 0, dying: 0 }, zones = [];
  const zoneGeo = new THREE.CircleGeometry(1, 40), edgeGeo = new THREE.RingGeometry(0.94, 1, 48);
  function zone(x, z, r, ms) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(zoneGeo, new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.38, depthWrite: false })),
      new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color: '#ff2a1a', depthWrite: false })));
    g.rotation.x = -Math.PI / 2;
    g.position.set(x, 0.09, z);
    g.children[1].scale.setScalar(r);
    scene.add(g);
    zones.push({ g, r, ms, t: 0, x, z });
  }
  const waves = [];
  function wave(x, z, r, color) {
    const m = new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.12, z);
    scene.add(m);
    waves.push({ m, r, t: 0 });
  }

  // ---- Kamera ----
  const eye = { x: 0, z: 0, d: 18, shake: 0 };
  let wide = 1;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    wide = Math.max(0.92, Math.min(1.55, 1.25 / Math.sqrt(camera.aspect)));
    camera.updateProjectionMatrix();
  }
  const watchSize = new ResizeObserver(resize);
  watchSize.observe(canvas);
  resize();

  // Zu langsam? Erst weniger Bildpunkte, dann ohne Schatten
  let slow = 0, frames = 0;
  function pace(dt) {
    if (document.hidden || ++frames < 90) return;
    slow = dt > 1 / 38 ? slow + 1 : Math.max(0, slow - 1);
    if (slow < 60) return;
    slow = 0;
    frames = 0;
    if (ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.75); resize(); } else if (sun.castShadow) sun.castShadow = false;
  }

  const ease = (a, b, k) => a + (b - a) * k;
  const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  const v3 = new THREE.Vector3();
  let time = 0;

  function frame(dt, focus) {
    time += dt;
    // Spieler
    for (const m of men.values()) {
      if (!m.me) {
        const px = m.x, pz = m.z, k = 1 - Math.exp(-11 * dt);
        m.x = ease(m.x, m.tx, k); m.z = ease(m.z, m.tz, k); m.r = turnTo(m.r, m.tr, k);
        m.speed = Math.hypot(m.x - px, m.z - pz) / Math.max(dt, 0.001);
      }
      m.gulp = Math.max(0, m.gulp - dt * 5);
      m.stun = Math.max(0, m.stun - dt);
      m.turbo = Math.max(0, m.turbo - dt);
      const go = Math.min(1, m.speed / 6), wob = calm ? 0 : Math.sin(time * 16 + m.x) * 0.02 * go;
      m.g.position.set(m.x, m.stun ? Math.abs(Math.sin(time * 9)) * 0.25 : 0, m.z);
      m.g.rotation.set(0, m.r + (m.stun ? Math.sin(time * 12) * 0.9 : 0), wob);
      const s = scale * (1 + m.gulp * 0.07);
      m.g.scale.set(s, scale * (1 + wob - m.gulp * 0.04), s);
      m.pic.rotation.x = calm ? 0 : go * 0.1 + Math.sin(time * 9) * 0.02;
      if (m.tag) { m.tag.position.set(m.x, 2.75 * scale, m.z); m.tag.scale.set(3.4 * scale ** 0.5, 0.64 * scale ** 0.5, 1); }
      if (m.g.visible && place >= 0) {
        const [x, z] = mouth(m);
        if (go > 0.15) clean(x, z, 0.85 * scale);
        if (go > 0.15 && Math.random() < dt * (m.me ? 26 : 9)) {
          const a = m.r + (Math.random() - 0.5) * 2, d = (1 + Math.random()) * scale;
          blow(x + Math.sin(a) * d, 0.1 + Math.random() * 0.3, z + Math.cos(a) * d, m);
        }
        if (m.turbo && Math.random() < dt * 50) blow(m.x - Math.sin(m.r) * scale, 0.4, m.z - Math.cos(m.r) * scale, null, 350, true, Math.random() < 0.6);
      }
    }
    // Dinge
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.mode === 'in') {
        it.t += dt / 0.45;
        const k = Math.min(1, it.t), b = 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
        draw(i, it.x, 0, it.z, it.size * Math.max(0.01, b), it.turn);
        if (k === 1) it.mode = 'idle';
      } else if (it.mode === 'pull') {
        it.t += dt * 1000 / it.ms;
        // Erst hebt es ab, dann trudelt es in einem Bogen in die Düse und wird kurz davor klein
        const m = men.get(it.who), k = Math.min(1, it.t), e = k ** 2.2, spin = calm ? 1 : 1 + (i % 3) * 0.35;
        const [x, z] = m ? mouth(m) : [it.x, it.z], arc = Math.sin(k * Math.PI), side = arc * (1 - k) * (i % 2 ? 1 : -1) * 0.9;
        const dx = x - it.x, dz = z - it.z, d = Math.hypot(dx, dz) || 1, fx = ease(it.x, x, e) - dz / d * side, fz = ease(it.z, z, e) + dx / d * side;
        const small = 1 - Math.max(0, (e - 0.35) / 0.65) ** 1.6 * 0.9;
        draw(i, fx, arc * (0.55 + it.tier * 0.25) + e * 0.15 * scale, fz, it.size * small, it.turn + e * 8 * spin, e * 5 * spin, k * k * 4 * (i % 2 ? 1 : -1));
        if (!calm && Math.random() < dt * (14 + it.tier * 8)) blow(fx, 0.2 + arc * 0.5, fz, m, 300);
        if (k === 1) {
          it.mode = 'gone';
          hide(i);
          if (m) m.gulp = 1;
          for (let q = 0; q < 2 + it.tier; q++) blow(x + (Math.random() - 0.5), 0.3, z + (Math.random() - 0.5), m, 260);
          if (!calm) for (let q = 0; q < (m?.me ? 4 : 2) + it.tier * 2 + (it.shiny ? 8 : 0); q++) blow(x, 0.25 + Math.random() * 0.3, z, null, 380 + Math.random() * 220, true, true);
          it.done?.();
        }
      } else if (it.mode === 'shake') {
        it.t += dt * 3;
        const k = Math.max(0, 1 - it.t);
        draw(i, it.x + Math.sin(it.t * 26) * 0.09 * k, 0, it.z, it.size, it.turn + Math.sin(it.t * 20) * 0.08 * k);
        if (!k) it.mode = 'idle';
      } else if (it.mode === 'idle' && it.shiny && !calm) draw(i, it.x, 0.15 + Math.sin(time * 4 + i) * 0.12, it.z, it.size * 1.15, it.turn + time * 1.6);
    }
    // Flocken
    puff.forEach((p, i) => {
      if (p.t >= 1) { dummy.scale.setScalar(0); } else {
        p.t = Math.min(1, p.t + dt * 1000 / p.ms);
        const k = p.t;
        if (p.burst) dummy.position.set(p.x + p.vx * k * 0.35, Math.max(0.05, p.y + (p.vy * k - 7 * k * k) * 0.4), p.z + p.vz * k * 0.35);
        else {
          const [x, z] = p.to ? mouth(p.to) : [p.x, p.z];
          dummy.position.set(ease(p.x, x, k * k), ease(p.y, 0.25, k), ease(p.z, z, k * k));
        }
        dummy.scale.setScalar(p.s * scale * (1 - k * 0.7));
      }
      dummy.rotation.set(0, i, i);
      dummy.updateMatrix();
      puffs.setMatrixAt(i, dummy.matrix);
    });
    puffs.instanceMatrix.needsUpdate = true;
    // Roboter
    for (const b of bots) {
      b.turn = ease(b.turn, (Math.random() - 0.5) * 5, dt * 2);
      b.r += b.turn * dt;
      if (Math.abs(b.x) > Z.HALF.x - 1 || Math.abs(b.z) > Z.HALF.z - 1) b.r = turnTo(b.r, Math.atan2(-b.x, -b.z), Math.min(1, dt * 4));
      b.x += Math.sin(b.r) * dt * 2.4; b.z += Math.cos(b.r) * dt * 2.4;
      b.g.position.set(b.x, 0, b.z);
      b.g.rotation.y = b.r;
      if (place >= 0 && Math.random() < dt * 15) clean(b.x, b.z, 0.6);
    }
    // Boss
    if (boss) {
      if (foe.on) { foe.x = ease(foe.x, foe.tx, 1 - Math.exp(-8 * dt)); foe.z = ease(foe.z, foe.tz, 1 - Math.exp(-8 * dt)); }
      if (foe.dying) foe.dying = Math.max(0, foe.dying - dt / 1.1);
      boss.visible = foe.on || foe.dying > 0;
      foe.hurt = Math.max(0, foe.hurt - dt * 4);
      const near = men.get(focus) ?? { x: 0, z: 9 }, k = foe.on ? 1 : foe.dying;
      boss.position.set(foe.x + (calm ? 0 : Math.sin(time * 45) * foe.hurt * 0.12), calm ? 0 : Math.abs(Math.sin(time * 3.2)) * 0.35, foe.z);
      boss.rotation.y = foe.on ? turnTo(boss.rotation.y, Math.atan2(near.x - foe.x, near.z - foe.z), Math.min(1, dt * 3)) : boss.rotation.y + dt * 14;
      boss.scale.setScalar(1.15 * k * (1 + Math.sin(time * 6.4) * 0.02));
    }
    for (let i = zones.length - 1; i >= 0; i--) {
      const z = zones[i];
      z.t += dt * 1000;
      z.g.children[0].scale.setScalar(z.r * Math.min(1, z.t / z.ms));
      if (z.t < z.ms) continue;
      scene.remove(z.g);
      z.g.children.forEach(c => c.material.dispose());
      zones.splice(i, 1);
      wave(z.x, z.z, z.r * 1.5, '#ffb02e');
      for (let q = 0; q < 14; q++) blow(z.x + (Math.random() - 0.5) * z.r, 0.2, z.z + (Math.random() - 0.5) * z.r, null, 700, true);
      eye.shake = Math.max(eye.shake, 0.35);
    }
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      w.t += dt / 0.55;
      w.m.scale.setScalar(Math.max(0.01, w.r * (1 - (1 - Math.min(1, w.t)) ** 3)));
      w.m.material.opacity = Math.max(0, 1 - w.t);
      if (w.t >= 1) { scene.remove(w.m); w.m.material.dispose(); waves.splice(i, 1); }
    }
    if (dirtDue && time - dirtAt > 0.09) { dirtMap.needsUpdate = true; dirtAt = time; dirtDue = false; }
    if (place >= 0 && Math.random() < dt * 1.2) soil(false);
    // Kamera
    const f = men.get(focus) ?? [...men.values()].find(m => m.g.visible) ?? { x: 0, z: 0 }, k = 1 - Math.exp(-6 * dt);
    const dist = (15.5 + (scale - 1) * 9 + (foe.on ? 4 : 0)) * wide, limX = Math.max(0, Z.HALF.x + 1.5 - dist * 0.32 * camera.aspect), limZ = Math.max(0, Z.HALF.z - dist * 0.22);
    eye.x = ease(eye.x, Math.max(-limX, Math.min(limX, f.x)), k);
    eye.z = ease(eye.z, Math.max(-limZ, Math.min(limZ + 1, f.z)), k);
    eye.d = ease(eye.d, dist, 1 - Math.exp(-2 * dt));
    eye.shake = calm ? 0 : Math.max(0, eye.shake - dt * 1.4);
    const sx = (Math.random() - 0.5) * eye.shake, sz = (Math.random() - 0.5) * eye.shake;
    const fov = ease(camera.fov, f.turbo && !calm ? 44 : 38, 1 - Math.exp(-7 * dt));
    if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.position.set(eye.x + sx, eye.d * 0.8, eye.z + eye.d * 0.66 + sz);
    camera.lookAt(eye.x + sx, 0.4, eye.z - eye.d * 0.03 + sz);
    sun.position.set(eye.x - 11, 24, eye.z + 9);
    sun.target.position.set(eye.x, 0, eye.z);
    renderer.render(scene, camera);
    pace(dt);
  }

  return {
    items, men, foe, scene, renderer, setPlace, setItem, pull, setMan, dropMan, setBots, mouth, zone, wave, blow, frame, resize,
    get place() { return place; },
    get scale() { return scale; },
    setSize(tier, sc) { size = tier; this.goal = sc; },
    grow(dt) { scale = ease(scale, this.goal ?? 1, Math.min(1, dt * 4)); },
    get size() { return size; },
    shake: n => { eye.shake = Math.max(eye.shake, n); },
    jolt(i) { const it = items[i]; if (it.mode === 'idle') Object.assign(it, { mode: 'shake', t: 0 }); },
    // Punkt der Welt in Bildschirm-Prozent und zurück
    toScreen(x, y, z) { v3.set(x, y, z).project(camera); return [(v3.x + 1) * 50, (1 - v3.y) * 50]; },
    toFloor(px, py) {
      v3.set(px * 2 - 1, 1 - py * 2, 0.5).unproject(camera).sub(camera.position);
      const t = -camera.position.y / v3.y;
      return [camera.position.x + v3.x * t, camera.position.z + v3.z * t];
    },
    close() {
      token++;
      watchSize.disconnect();
      clearPlace();
      [...men.keys()].forEach(dropMan);
      dirtMap.dispose();
      dirtMesh.geometry.dispose();
      dirtMesh.material.dispose();
      puffs.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
