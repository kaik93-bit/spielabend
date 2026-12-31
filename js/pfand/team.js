// Pfand-Chaos: alle Mitspieler als Kellerkinder vor dem Berg. Sie greifen, werfen, hüpfen und jubeln.
// Körper und Gesicht wie js/figur.js, Hüte aus assets/sauger/basis.glb. Arme, Handschuhe und Dosen aller Figuren sind je EIN Netz.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { skin, cleanFig } from '../figur.js';
import { COLORS } from '../util.js';
import { PLAN, FARBEN, naeher, mix } from './basis.js';

const PI = Math.PI, MAX = 12, GROSS = 1.25; // Maßstab der Figuren
// Plätze [x, z]. Die vorderen lassen von der Kamera aus die Ruheplätze der Gold-Dose frei. Man selbst steht immer auf dem ersten.
const PLATZ = [[-1.3, 5], [1.08, 5.5], [-2.9, 5.3], [2.1, 4.9], [0.15, 5.9], [3.3, 5.4], [-4, 5.7], [-2, 3.5], [1.95, 3.7], [-3.75, 4.2], [0.2, 3.5], [3.4, 4.4]];
const KOERPER = [[0.1, 68], [10, 79], [17.6, 94], [24.6, 110], [33, 126], [35, 133], [32, 139], [24, 142], [0.1, 142]];
const HUT = [0.02, 0.1, 0.24, 0.14, 0.3, 0.26, 0.14, 0.02]; // so weit ragt der Hut über den Kopf
const SCHULTER = [0.175, 0.6, 0.01], ARM = 0.4;
const DOSEN = [FARBEN.orange, FARBEN.gruen, FARBEN.cyan, '#c9ced6'].map(c => new THREE.Color(c));
const weich = k => k * k * (3 - 2 * k);
const nah = a => Math.atan2(Math.sin(a), Math.cos(a)); // Winkel auf -PI..PI

const bild = svg => new Promise((ok, no) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = no;
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
});

// Umriss als Drehkörper, links im Blatt von vorn bemalt, rechts von hinten. Dazu Schuhe, ihr Farbfeld liegt in der Ecke
function koerperGeo() {
  const pts = KOERPER.map(([r, y]) => new THREE.Vector2(r / 100, (150 - y) / 100)).reverse(), teile = [];
  const uv = (geo, fn) => { const p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, ...fn(p.getX(i), p.getY(i))); teile.push(geo); };
  for (const h of [0, 1]) {
    const seite = (x, y) => [0.25 + h * 0.5 + x * 0.47 * (h ? -1 : 1), y / 1.5];
    uv(new THREE.LatheGeometry(pts, 18, h ? PI / 2 : -PI / 2, PI), seite);
    uv(new THREE.SphereGeometry(0.27, 18, 20, h ? PI : 0, PI).translate(0, 0.96, 0), seite);
  }
  for (const s of [-1, 1]) uv(new THREE.SphereGeometry(0.12, 12, 8).scale(1, 0.62, 1.4).translate(s * 0.15, 0.065, 0.1), () => [0.02, 0.975]);
  const geo = mergeGeometries(teile);
  teile.forEach(g => g.dispose());
  return geo;
}
// Hängt vom Schultergelenk nach unten
const armGeo = () => new THREE.CapsuleGeometry(0.072, ARM - 0.1, 5, 12).translate(0, -ARM / 2 + 0.02, 0);
function handGeo() {
  const teile = [new THREE.SphereGeometry(0.1, 14, 10).scale(1, 1.05, 0.82), new THREE.SphereGeometry(0.045, 8, 6).translate(0, 0.02, 0.09), new THREE.CylinderGeometry(0.088, 0.1, 0.07, 14).translate(0, 0.09, 0)];
  const geo = mergeGeometries(teile).translate(0, -ARM - 0.03, 0);
  teile.forEach(g => g.dispose());
  return geo;
}
const dosenGeo = () => new THREE.LatheGeometry([[0.001, -0.15], [0.055, -0.15], [0.07, -0.13], [0.07, 0.12], [0.055, 0.15], [0.001, 0.145]].map(p => new THREE.Vector2(...p)), 14).rotateZ(PI / 2).translate(0, -ARM - 0.12, 0.05);

export async function createTeam(app, ui) {
  const { game, bus, calm } = app, gruppe = new THREE.Group(), men = new Map(), off = [];
  const geo = koerperGeo(), huete = {};
  const hutMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const viele = (g, m, schatten) => {
    const n = new THREE.InstancedMesh(g, m, MAX * 2);
    n.count = 0; n.frustumCulled = false; n.castShadow = schatten;
    n.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    gruppe.add(n);
    return n;
  };
  const arme = viele(armGeo(), new THREE.MeshStandardMaterial({ roughness: 0.6 }), true);
  const haende = viele(handGeo(), new THREE.MeshStandardMaterial({ color: '#f1e4c8', roughness: 0.85 }), false);
  const dosen = viele(dosenGeo(), new THREE.MeshStandardMaterial({ metalness: 0.75, roughness: 0.28 }), false);
  const weiss = new THREE.Color('#fff');
  for (const n of [arme, dosen]) for (let i = 0; i < MAX * 2; i++) n.setColorAt(i, weiss);
  // Ring unter der eigenen Figur
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.62, 48).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: FARBEN.orange, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.position.y = 0.03;
  ring.visible = false;
  gruppe.add(ring);
  app.scene.add(gruppe);

  // Klappt das Laden nicht, geht es ohne Hut
  await new GLTFLoader().loadAsync(new URL('../../assets/sauger/basis.glb', import.meta.url).href).then(({ scene }) => {
    for (const node of scene.children) {
      const passt = /^(hut-|kopfhoerer)/.test(node.name), list = [];
      node.traverse(o => { if (!o.isMesh) return; if (passt) list.push(o.geometry); else o.geometry.dispose(); o.material.dispose(); });
      if (!list.length) continue;
      const ganz = list.length > 1 ? mergeGeometries(list) : null; // ein Zeichenaufruf je Hut
      if (ganz) list.forEach(g => g.dispose());
      huete[node.name] = ganz ? [ganz] : list;
    }
  }).catch(e => console.warn('Pfand: Hüte fehlen', e));

  // ---- Eine Figur ----
  function neu(id) {
    const frei = PLATZ.findIndex((_, i) => (i > 0 || id === game.me || men.size >= MAX - 1) && ![...men.values()].some(m => m.platz === i));
    if (frei < 0) return null;
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 384;
    const map = new THREE.CanvasTexture(cv);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.6, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.1 }); // hebt sie aus der dunklen Garage
    const g = new THREE.Group(), kipp = new THREE.Group(), leib = new THREE.Mesh(geo, mat), hut = new THREE.Group();
    leib.castShadow = true;
    kipp.add(leib, hut);
    g.add(kipp);
    const schildCv = document.createElement('canvas');
    schildCv.width = 320; schildCv.height = 64;
    const schildMap = new THREE.CanvasTexture(schildCv);
    schildMap.colorSpace = THREE.SRGBColorSpace;
    const schild = new THREE.Sprite(new THREE.SpriteMaterial({ map: schildMap, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
    schild.scale.set(1.5, 0.3, 1);
    schild.renderOrder = 5;
    gruppe.add(g, schild);
    const [x, z] = PLATZ[frei];
    g.position.set(x, 0, z);
    const berg = Math.atan2(PLAN.berg.x - x, PLAN.berg.z - z), kamera = Math.atan2(PLAN.kamera.pos[0] - x, PLAN.kamera.pos[2] - z);
    const m = { id, platz: frei, x, z, g, kipp, leib, hut, cv, map, mat, schild, schildCv, schildMap, berg, kamera, look: '', name: '', job: 0, hoch: 0, farbe: new THREE.Color(),
      da: 0, yaw: berg, t: 1, nach: 0, tempo: 1, ruhe: 9, jubel: 0, seite: -1, beuge: 0, dreh: 0, seed: frei * 1.7, arm: [new THREE.Matrix4(), new THREE.Matrix4()], rx: [0, 0], rz: [0.3, 0.3], dose: DOSEN[frei % 4] };
    men.set(id, m);
    return m;
  }
  function weg(m) {
    men.delete(m.id);
    m.job++;
    gruppe.remove(m.g, m.schild);
    m.mat.dispose(); m.map.dispose(); m.schild.material.dispose(); m.schildMap.dispose();
  }
  function kleide(m, fig) {
    const job = ++m.job, c = m.cv.getContext('2d'), farbe = COLORS[fig.c];
    const schuhe = () => { c.fillStyle = '#20222b'; c.fillRect(0, 0, 40, 24); m.map.needsUpdate = true; };
    c.fillStyle = farbe;
    c.fillRect(0, 0, 512, 384);
    schuhe();
    m.farbe.set(farbe);
    Promise.all([bild(skin(fig, false)), bild(skin(fig, true))]).then(([vorn, hinten]) => {
      if (job !== m.job) return;
      c.drawImage(vorn, 0, 0, 256, 384);
      c.drawImage(hinten, 256, 0, 256, 384);
      schuhe();
    }).catch(() => {});
    m.hut.clear();
    for (const name of [fig.h && 'hut-' + fig.h, fig.x === 4 && 'kopfhoerer']) for (const g of huete[name] ?? []) m.hut.add(new THREE.Mesh(g, hutMat));
    m.hoch = (1.23 + HUT[fig.h]) * GROSS + 0.22;
  }
  function beschrifte(m, name, ich) {
    const c = m.schildCv.getContext('2d');
    c.clearRect(0, 0, 320, 64);
    c.font = '800 34px "Segoe UI",system-ui,sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const b = Math.min(312, c.measureText(name).width + 34); // dunkles Schild, sonst geht der Name vor den Dosen unter
    c.fillStyle = 'rgba(10,14,20,.8)'; c.beginPath(); c.roundRect(160 - b / 2, 6, b, 52, 26); c.fill();
    c.fillStyle = ich ? FARBEN.orange : '#ffffff'; c.fillText(name, 160, 34, 280);
    m.schildMap.needsUpdate = true;
  }

  // ---- Wer ist da? Nur wenn eine neue Ansicht kam ----
  let liste = null;
  function abgleich() {
    if (liste === game.team) return;
    liste = game.team;
    const da = new Set(liste.map(p => p.id));
    for (const m of [...men.values()]) if (!da.has(m.id)) weg(m);
    // Man selbst zuerst, damit der beste Platz sicher ist
    for (const p of [...liste].sort((a, b) => (b.id === game.me) - (a.id === game.me))) {
      const m = men.get(p.id) ?? neu(p.id);
      if (!m) continue;
      const fig = cleanFig(p.fig ?? ui?.who?.(p.id)?.fig), look = Object.values(fig).join(), name = String(p.name ?? '').slice(0, 20), ich = p.id === game.me;
      if (look !== m.look) { m.look = look; kleide(m, fig); }
      if (name + ich !== m.name) { m.name = name + ich; beschrifte(m, name, ich); }
    }
    const i = men.get(game.me);
    ring.visible = !!i;
    if (i) { ring.position.x = i.x; ring.position.z = i.z; }
  }

  // ---- Bewegung ----
  function greif(id) {
    const m = men.get(id);
    if (!m) return;
    m.ruhe = 0;
    if (m.t < 1) { m.nach = 1; m.tempo = 1.6; return; } // schnelles Klicken: gleich noch einmal, nur flotter
    m.t = 0;
    m.tempo = 1;
    m.dose = DOSEN[Math.floor(Math.random() * DOSEN.length)];
  }
  function jubel(id, sek) {
    for (const m of men.values()) if (id == null || m.id === id) m.jubel = Math.max(m.jubel, sek);
  }
  off.push(
    bus.on('griff', e => greif(e.id)),
    bus.on('kauf', e => { jubel(e.by, 1.5); if (e.neu || e.meile) jubel(null, 1.3); }),
    bus.on('fieber', () => jubel(null, 1.2)),
    bus.on('fertig', () => jubel(null, 6)),
    bus.on('lieferung', () => jubel(null, 1.5)),
  );

  const O = new THREE.Object3D(), M = new THREE.Matrix4(), NULL = new THREE.Matrix4().makeScale(0, 0, 0), P = new THREE.Vector3();
  O.rotation.order = 'XYZ'; // erst zur Seite, dann nach vorn: erhobene Arme zeigen nach außen
  let zeit = 0;
  function bewege(m, dt, nr) {
    m.da = Math.min(1, m.da + dt * 2.5);
    m.ruhe += dt;
    m.jubel = Math.max(0, m.jubel - dt);
    if (m.t < 1) {
      m.t += dt * m.tempo / 0.42;
      if (m.t >= 1) { if (m.nach) { m.nach = 0; m.t = 0; } else m.t = 1; }
    }
    const froh = m.jubel > 0, wirft = m.t < 1, atmen = calm ? 0 : Math.sin(zeit * 2.1 + m.seed);
    let ziel = m.berg, beuge = 0, dreh = 0, rx = -0.12 + atmen * 0.05, rz = 0.3, wurf = rx, hoch = 0;
    if (wirft && !froh) {
      if (m.t < 0.45) { // bücken und zugreifen
        const k = weich(m.t / 0.45);
        beuge = 0.42 * k; rx = wurf = mix(-0.3, -1.25, k); rz = 0.12;
      } else {          // aufrichten und zum Automaten werfen
        const k = weich((m.t - 0.45) / 0.55);
        beuge = 0.42 * (1 - k); dreh = -0.95 * Math.sin(k * PI); rx = mix(-1.25, -0.3, k); wurf = mix(-1.25, -2.7, Math.sin(k * PI)); rz = 0.2;
      }
    } else if (froh) {  // zur Kamera drehen und die Arme hochreißen
      ziel = m.kamera; rx = wurf = -2.85 + (calm ? 0 : Math.sin(zeit * 14 + m.seed) * 0.22); rz = 0.4;
      if (!calm) hoch = Math.abs(Math.sin(zeit * 8 + m.seed)) * 0.3;
    } else if (m.ruhe > 3) ziel = m.berg + nah(m.kamera - m.berg) * 0.45; // Pause: halb umdrehen, dann sieht man das Gesicht
    if (game.fieber > 0 && !froh && !calm) hoch = Math.abs(Math.sin(zeit * 9 + m.seed)) * 0.2;

    m.yaw += nah(ziel - m.yaw) * (1 - Math.exp(-9 * dt));
    m.beuge = naeher(m.beuge, beuge, 22, dt);
    m.dreh = naeher(m.dreh, dreh, 22, dt);
    const s = GROSS * weich(m.da);
    m.g.position.y = hoch;
    m.g.rotation.y = m.yaw + m.dreh;
    m.g.scale.set(s, s * (1 + atmen * 0.008), s);
    m.kipp.rotation.x = m.beuge;
    m.kipp.updateWorldMatrix(true, false);
    for (let i = 0; i < 2; i++) {
      const seite = i ? 1 : -1; // -1 = rechts vom Betrachter aus, diese Hand wirft
      m.rx[i] = naeher(m.rx[i], seite < 0 ? wurf : rx, 26, dt);
      m.rz[i] = naeher(m.rz[i], rz, 18, dt);
      O.position.set(seite * SCHULTER[0], SCHULTER[1], SCHULTER[2]);
      O.rotation.set(m.rx[i], 0, seite * m.rz[i]);
      O.updateMatrix();
      M.multiplyMatrices(m.kipp.matrixWorld, O.matrix);
      m.arm[i].copy(M);
      arme.setMatrixAt(nr * 2 + i, M);
      arme.setColorAt(nr * 2 + i, m.farbe);
      haende.setMatrixAt(nr * 2 + i, M);
    }
    const hat = wirft && !froh && m.t > 0.35 && m.t < 0.72;
    dosen.setMatrixAt(nr, hat ? m.arm[0] : NULL);
    dosen.setColorAt(nr, m.dose);
    m.schild.position.set(m.x, m.hoch + hoch, m.z);
    m.schild.material.opacity = m.da;
  }

  abgleich();
  return {
    greif,
    hand(id) { const m = men.get(id); return m && P.set(0, -ARM - 0.05, 0).applyMatrix4(m.arm[0]).toArray(); },
    update(dt) {
      zeit += dt;
      abgleich();
      let nr = 0;
      for (const m of men.values()) bewege(m, dt, nr++);
      arme.count = haende.count = nr * 2;
      dosen.count = nr;
      for (const n of [arme, haende, dosen]) { n.instanceMatrix.needsUpdate = true; if (n.instanceColor) n.instanceColor.needsUpdate = true; }
      if (ring.visible) ring.material.opacity = calm ? 0.8 : 0.7 + Math.sin(zeit * 3) * 0.18;
    },
    dispose() {
      off.forEach(f => f());
      for (const m of [...men.values()]) weg(m);
      app.scene.remove(gruppe);
      for (const n of [arme, haende, dosen]) { n.geometry.dispose(); n.material.dispose(); n.dispose(); }
      ring.geometry.dispose(); ring.material.dispose();
      Object.values(huete).flat().forEach(g => g.dispose());
      geo.dispose(); hutMat.dispose();
    },
  };
}
