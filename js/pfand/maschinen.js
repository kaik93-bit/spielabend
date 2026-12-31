// Pfand-Chaos: alle gekauften Maschinen in 3D. Modelle: assets/quelle/pfand-maschinen.py
// Ein Material für alles: Eckenfarben, in der UV stehen Rauheit und Metall (v = 1 leuchtet). Alle Dosen der Maschinen sind EINE InstancedMesh.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PLAN, FARBEN, DOSE, mix, naeher } from './basis.js';
import { upgrade, berg as bergK, BERG, MASCHINEN } from './zahlen.js';
import { dosenGeo, dosenMat } from './dose.js';

const PI = Math.PI, { sin, cos, min, max, floor, abs, hypot, random } = Math;
const klemm = (v, a = 0, b = 1) => min(b, max(a, v)), weich = k => (k = klemm(k)) * k * (3 - 2 * k);
const teil = (t, a, b) => klemm((t - a) / (b - a)); // Fortschritt zwischen zwei Zeitpunkten
const streu = n => (random() * 2 - 1) * n;
const winkel = (a, b) => a + ((b - a + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; // b so, dass der Weg von a aus der kurze ist
const AUSBAU = [10, 25, 50];

// Lage, wo sie vom PLAN abweicht: Radlader braucht eine freie Gasse zwischen Band und Bläser, die Presse rückt vom LKW weg,
// und der LKW steht mit dem Heck zur Kamera am hinteren Tor. Neben PLAN.lkw hätten ihn die beiden Automaten verdeckt.
const ORT = {
  band: [3.02, -1.76, -0.178], blaeser: [0.5, 1.2], presse: [2.6, -5.2], kasten: [4.86, -0.28],
  gasse: -0.3, wende: 1.95, kippen: 3.35, laderFuss: [0.8, -0.3],
  lkw: { x: 6.4, z: -9.6, dreh: 2.65 }, trommel: [-5.5, 8.9, -6.8],
};
const FLUG = 170, BAND = 84, WIRBEL = 70, ROHR = 36, SCHAUFEL = 18, RAMPE = 14; // Plätze in der Dosen-InstancedMesh
const AB = { band: 0, wirbel: BAND, rohr: BAND + WIRBEL, schaufel: BAND + WIRBEL + ROHR, rampe: BAND + WIRBEL + ROHR + SCHAUFEL, flug: BAND + WIRBEL + ROHR + SCHAUFEL + RAMPE };
const DOSEN = AB.flug + FLUG, WUERFEL = 14, LADUNG = 120;
const BOTFARBEN = ['#ff7a47', '#35d98a', '#4fd0e6', '#ffcf5a', '#b58cff', '#ff6f9d'];

const ZQ = new THREE.Quaternion();

export async function createMaschinen(app) {
  const { scene, bus, game, calm } = app, wurzel = new THREE.Group();
  wurzel.name = 'maschinen';
  const gltf = await new GLTFLoader().loadAsync(new URL('../../assets/pfand/maschinen.glb', import.meta.url).href);
  const alt = new Set(), modell = {};
  gltf.scene.traverse(o => { if (o.isMesh) { modell[o.name] = { geo: o.geometry, pos: o.position.clone() }; alt.add(o.material); } });
  for (const m of alt) m.dispose();

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true });
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vArt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvArt = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vArt;')
      .replace('#include <roughnessmap_fragment>', 'float hell = step( 0.97, vArt.y ); float roughnessFactor = mix( vArt.x, 0.6, hell );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vArt.y * ( 1.0 - hell );')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vColor.rgb * hell * vArt.x * 2.1; diffuseColor.rgb *= 1.0 - hell * 0.7;');
  };
  mat.customProgramCacheKey = () => 'pfand-maschine';
  const glas = new THREE.MeshStandardMaterial({ color: '#a9e4ff', transparent: true, opacity: 0.2, roughness: 0.08, metalness: 0.1, depthWrite: false });
  const frei = [mat, glas, ...Object.values(modell).map(m => m.geo)];

  // ---- Bauen ----
  const gruppen = {}, ausbau = Object.fromEntries(MASCHINEN.map(k => [k, []]));
  const gruppe = key => { const g = new THREE.Group(); g.name = key; g.visible = false; wurzel.add(g); return gruppen[key] = g; };
  const stueck = (name, eltern, schatten = true) => {
    const { geo, pos } = modell[name], m = new THREE.Mesh(geo, name.endsWith('_glas') ? glas : mat);
    m.name = name; m.position.copy(pos); m.castShadow = schatten; m.receiveShadow = schatten;
    eltern.add(m);
    const st = /_(\d+)$/.exec(name);
    if (st) { m.castShadow = false; ausbau[name.split('_')[0]]?.push([m, +st[1]]); }
    return m;
  };
  const viele = (geo, material, n, eltern, schatten = true) => {
    const m = new THREE.InstancedMesh(geo, material, n);
    m.frustumCulled = false; m.castShadow = schatten; m.receiveShadow = schatten; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i++) m.setMatrixAt(i, NIX);
    eltern.add(m); frei.push(m);
    return m;
  };
  const NIX = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), G = new THREE.Vector3(), H = new THREE.Vector3(), C = new THREE.Color();
  const matrix = (x, y, z, rx, ry, rz, s = 1) => M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), G.set(s, s, s));
  const wo = (o, x, y, z) => { o.localToWorld(H.set(x, y, z)); return [H.x, H.y, H.z]; };

  // ---- Dosen: feste Bereiche für Band, Wirbel, Rohr, Schaufel und Rampe, der Rest fliegt ----
  const dosen = viele(dosenGeo(false), dosenMat(), DOSEN, wurzel);
  const bunt = [FARBEN.schwarz, FARBEN.orange, FARBEN.gruen, FARBEN.cyan, FARBEN.orange, FARBEN.schwarz, FARBEN.gruen];
  for (let i = 0; i < DOSEN; i++) dosen.setColorAt(i, C.set(bunt[i * 5 % 7]));
  const leer = (ab, n) => { for (let i = 0; i < n; i++) dosen.setMatrixAt(ab + i, NIX); };
  const flug = Array.from({ length: FLUG }, () => ({ an: false, t: 0, dauer: 1, hoch: 1, a: [0, 0, 0], b: [0, 0, 0], r: 0, s: 1 }));
  let flugNr = 0;
  function wurf(a, b, dauer, hoch, s = 1) {
    const f = flug[flugNr++ % FLUG];
    f.an = true; f.t = 0; f.dauer = dauer; f.hoch = hoch; f.s = s; f.r = random() * 6;
    for (let i = 0; i < 3; i++) { f.a[i] = a[i]; f.b[i] = b[i]; }
  }
  function fliegen(dt) {
    for (let i = 0; i < FLUG; i++) {
      const f = flug[i];
      if (!f.an) continue;
      f.t += dt / f.dauer;
      if (f.t >= 1) { f.an = false; dosen.setMatrixAt(AB.flug + i, NIX); continue; }
      const k = f.t, r = f.r + k * f.dauer * 9;
      dosen.setMatrixAt(AB.flug + i, matrix(mix(f.a[0], f.b[0], k), mix(f.a[1], f.b[1], k) + 4 * f.hoch * k * (1 - k), mix(f.a[2], f.b[2], k), r, f.r, r * 0.7, f.s * min(1, k * 8, (1 - k) * 8)));
    }
  }

  // ---- Berg: Höhe und Fußpunkt, mit Ersatzformel, solange der Berg fehlt ----
  const B = PLAN.berg;
  const hoehe = (x, z) => {
    const h = app.berg?.hoehe?.(x, z);
    if (Number.isFinite(h)) return h;
    const k = bergK(game.weg ?? 0);
    return max(0, B.hoch * k * (1 - hypot(x - B.x, z - B.z) / (B.radius * max(0.05, k ** 0.4))));
  };
  // Vom Punkt [x, z] auf die Bergmitte zu bis zur ersten Stelle mit Dosen
  function fuss(x, z, ab = 0.3, ziel = [B.x, B.z]) {
    const l = hypot(ziel[0] - x, ziel[1] - z), dx = (ziel[0] - x) / l, dz = (ziel[1] - z) / l;
    let d = 0;
    while (d < l - 0.4 && hoehe(x + dx * d, z + dz * d) < ab) d += 0.2;
    return [x + dx * d, z + dz * d, dx, dz];
  }
  const schlitz = nr => {
    const s = app.szene?.schlitz?.(nr);
    if (s) return s;
    const a = PLAN.automat[nr], [x, y, z] = PLAN.schlitz;
    return [a.x + x * cos(a.dreh) + z * sin(a.dreh), y, a.z - x * sin(a.dreh) + z * cos(a.dreh)];
  };
  let rampeUnten = [0, 0, 0], rampeOben = [0, 0, 0, 0, 0]; // setzt der LKW, in Koordinaten der Presse
  const melden = (key, was, pos) => bus.emit('maschine', { key, was, pos });

  // ---- Uhr einer Fuhre: läuft auf 1 zu und wartet dort auf den Gastgeber. Bei 0 kippt, pustet oder fährt die Maschine ----
  const uhr = key => {
    const alle = upgrade(key).alle / 1000;
    return {
      k: 0.6, rest: alle * 0.4, faellig: false,
      start(k) { this.k = k; this.rest = alle * 0.4; this.faellig = false; }, // die erste Fuhre kommt nach 40 % der Zeit
      lauf(dt) {
        if (this.faellig) {
          this.k += dt * 1.5;
          if (this.k < 1 && this.k > 0.75) return false;
          this.k = 0; this.rest = alle; this.faellig = false;
          return true;
        }
        this.k = min(0.985, this.k + (1 - this.k) * min(1, dt / max(dt, this.rest)));
        this.rest -= dt;
        return false;
      },
    };
  };

  // ================= Discord-Kumpel =================
  const kumpel = (() => {
    const N = 6, g = gruppe('kumpel'), T = {};
    for (const [k, n] of [['rumpf', N], ['farbe', N], ['kopf', N], ['arm', N * 2], ['bein', N * 2], ['z_10', N], ['z_25', N], ['z_50', N]]) {
      T[k] = viele(modell['kumpel_' + k].geo, mat, n, g, k[0] !== 'z');
      if (k[0] === 'z') ausbau.kumpel.push([T[k], +k.slice(2)]);
    }
    for (let i = 0; i < N; i++) T.farbe.setColorAt(i, C.set(BOTFARBEN[i]));
    // Ein Gelenkpuppen-Satz, der für jeden Bot neu gestellt wird
    const puppe = new THREE.Object3D(), kopf = new THREE.Object3D(), arme = [0, 1].map(() => new THREE.Object3D()), beine = [0, 1].map(() => new THREE.Object3D());
    puppe.rotation.order = 'YXZ'; puppe.add(kopf, ...arme); kopf.position.y = 0.85;
    arme.forEach((a, i) => a.position.set(i ? 0.27 : -0.27, 0.72, 0));
    beine.forEach((b, i) => { b.position.set(i ? 0.1 : -0.1, 0.36, 0); });
    const stand = new THREE.Object3D(); stand.add(puppe, ...beine);
    const bots = Array.from({ length: N }, (_, i) => ({ k: 0, dreh: 0, wurf: 0, alter: 0, i }));
    const gelenke = [['rumpf', puppe], ['farbe', puppe], ['kopf', kopf], ['z_10', puppe], ['z_25', puppe], ['z_50', kopf]];
    let ziel = null, neu = 0, ff = [0, 0];
    const { von, bis } = PLAN.kumpel;
    const start = [von[0], von[1] + 0.15];
    return {
      g,
      zeig(sofort) { bots.forEach(b => { b.alter = sofort ? 1 : 0; }); },
      update(dt, n, t) {
        const anzahl = min(N, n), tempo = min(3.4, 1.5 + n * 0.02);
        if ((neu -= dt) <= 0 || !ziel) { neu = 1; ff = fuss(...start, 0.14, [B.x, B.z + 3]); ziel ??= ff; }
        ziel[0] = naeher(ziel[0], ff[0], 2, dt); ziel[1] = naeher(ziel[1], ff[1], 2, dt);
        const l1 = hypot(start[0] - ziel[0], start[1] - ziel[1]), l2 = hypot(bis[0] - start[0], bis[1] - start[1]), weg = l1 + l2, dauer = 2 * weg / tempo + 1.7;
        const buecken = 0.8 / dauer, hin = buecken + weg / tempo / dauer, wirf = hin + 0.9 / dauer;
        for (let i = 0; i < N; i++) {
          const b = bots[i];
          if (i >= anzahl) { b.alter = 0; for (const k in T) { if (T[k].count === N) T[k].setMatrixAt(i, NIX); else { T[k].setMatrixAt(i * 2, NIX); T[k].setMatrixAt(i * 2 + 1, NIX); } } continue; }
          b.alter += dt / 0.55;
          const vor = b.k;
          b.k = (t / dauer + i / anzahl) % 1; // bei neuer Anzahl rückt jeder sanft nach
          b.k = vor + (((b.k - vor) % 1 + 1.5) % 1 - 0.5) * min(1, dt * 6);
          b.k = ((b.k % 1) + 1) % 1;
          const k = b.k;
          let s, seite, runter = 0, arm = 0, gang = 0;
          if (k < buecken) { s = 0; seite = 1; runter = sin(PI * k / buecken); arm = -1.1 * runter; }
          else if (k < hin) { s = (k - buecken) / (hin - buecken); seite = 1; gang = 1; arm = -0.9; }
          else if (k < wirf) { s = 1; seite = 1; const w = (k - hin) / (wirf - hin); arm = -0.9 - 1.6 * sin(PI * min(1, w * 1.4)); }
          else { s = 1 - (k - wirf) / (1 - wirf); seite = -1; gang = 1; }
          b.seite = naeher(b.seite ?? seite, seite, 5, dt);
          const d = s * weg, vorn = d > l1, q = vorn ? (d - l1) / l2 : d / l1, A = vorn ? start : ziel, Z = vorn ? bis : start;
          const dx = Z[0] - A[0], dz = Z[1] - A[1], l = hypot(dx, dz) || 1;
          const x = mix(A[0], Z[0], q) - dz / l * 0.24 * b.seite, z = mix(A[1], Z[1], q) + dx / l * 0.24 * b.seite;
          const blick = k < buecken ? Math.atan2(-dx, -dz) : k >= hin && k < wirf ? Math.atan2(PLAN.automat[0].x - x, PLAN.automat[0].z - z) : seite > 0 ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz);
          b.dreh = naeher(b.dreh, winkel(b.dreh, blick), 9, dt);
          const takt = t * tempo * 4.2 + i, fall = max(0, 1 - b.alter), huepf = gang * abs(sin(takt)) * 0.05;
          stand.position.set(x, 6 * fall * fall, z); stand.rotation.y = b.dreh;
          const platt = b.alter > 1 && b.alter < 1.6 ? sin((b.alter - 1) / 0.6 * PI) * 0.22 : 0;
          stand.scale.set(1 + platt, 1 - platt, 1 + platt).multiplyScalar(1.12);
          puppe.position.set(0, huepf - runter * 0.08, -runter * 0.06); puppe.rotation.set(runter * 0.75 + gang * 0.08, 0, gang * sin(takt) * 0.05);
          kopf.rotation.set(-runter * 0.3, calm ? 0 : sin(t * 1.3 + i * 2) * 0.25, 0);
          for (let j = 0; j < 2; j++) {
            const v = j ? 1 : -1;
            beine[j].rotation.x = gang * sin(takt) * 0.75 * v;
            arme[j].rotation.set(gang && seite < 0 ? -sin(takt) * 0.6 * v : arm, 0, v * 0.12);
          }
          stand.updateMatrixWorld(true);
          for (const [name, o] of gelenke) T[name].setMatrixAt(i, o.matrixWorld);
          for (let j = 0; j < 2; j++) { T.arm.setMatrixAt(i * 2 + j, arme[j].matrixWorld); T.bein.setMatrixAt(i * 2 + j, beine[j].matrixWorld); }
          // Einwurf: je Stufe ein paar Dosen mehr
          if (k >= hin && k < wirf) {
            const m = min(6, 1 + floor(n / 8)), j = floor((k - hin) / (wirf - hin) * (m + 0.6));
            if (j > b.wurf && j <= m) { b.wurf = j; wurf(wo(arme[j % 2], 0, -0.3, 0.05), schlitz(0), 0.42, 0.45, 0.85); }
          } else b.wurf = 0;
        }
        for (const k in T) T[k].instanceMatrix.needsUpdate = true;
      },
    };
  })();

  // ================= Förderband =================
  const band = (() => {
    const g = gruppe('band'), RIPPEN = 34, L = 5.0;
    g.position.set(ORT.band[0], 0, ORT.band[1]); g.rotation.y = ORT.band[2];
    stueck('band_gestell', g);
    const oben = stueck('band_z_50', g);
    stueck('band_z_10', g); stueck('band_z_25', g);
    const rippen = viele(modell.band_rippe.geo, mat, RIPPEN, g, false), rollen = viele(modell.band_rolle.geo, mat, 4, g);
    const jit = Array.from({ length: BAND }, () => [streu(0.18), random() * 6, streu(0.5)]);
    let weg = 0, nach = 0, ff = null, neu = 0;
    return {
      g, dosenAb: AB.band, dosenN: BAND,
      update(dt, n) {
        const v = min(2.4, 0.8 + n * 0.022), zwei = n >= 50, menge = min(BAND, 14 + n * 1.1), je = zwei ? menge / 2 : menge;
        weg += v * dt;
        for (let i = 0; i < RIPPEN; i++) {
          const o = zwei && i >= RIPPEN / 2, c = zwei ? RIPPEN / 2 : RIPPEN;
          rippen.setMatrixAt(i, matrix(((i % c) / c * L + weg) % L - L / 2, o ? 1.925 : 0.995, 0, 0, 0, 0));
        }
        rippen.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < 4; i++) rollen.setMatrixAt(i, i < 2 || zwei ? matrix(i % 2 ? 2.46 : -2.46, i < 2 ? 0.94 : 1.87, 0, 0, 0, -weg / 0.09) : NIX);
        rollen.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < BAND; i++) {
          if (i >= floor(menge)) { dosen.setMatrixAt(AB.band + i, NIX); continue; }
          const o = zwei && i % 2, LL = L + 0.55, q = zwei ? floor(i / 2) : i;
          const s = ((q + jit[i][2] * 0.6) / je * LL + weg) % LL, x = s - L / 2 + 0.05;
          const rutsch = max(0, x - 2.35), y = (o ? 1.92 : 1.0) + DOSE.r - rutsch * (o ? 1.1 : 0.5);
          matrix(x, y, jit[i][0] + (q % 2 ? 0.1 : -0.1), PI / 2 + jit[i][2] * 0.5, 0, 0, 0.92 * min(1, s * 5, (LL - s) * 5));
          Q.setFromAxisAngle(P.set(0, 0, 1), -(s / DOSE.r) * 0.35 - jit[i][1]); // rollt mit
          H.setFromMatrixPosition(M); G.setFromMatrixScale(M);
          E.set(PI / 2 + jit[i][2] * 0.25, 0, 0); M.compose(H, Q.multiply(ZQ.setFromEuler(E)), G);
          dosen.setMatrixAt(AB.band + i, M.premultiply(g.matrixWorld));
        }
        // Nachschub hüpft vom Bergfuß aufs Band
        if ((neu -= dt) <= 0) { neu = 1.5; ff = fuss(0.2, -2.4, 0.8); }
        if ((nach -= dt) <= 0) {
          nach = max(0.09, 0.5 - n * 0.008);
          const x = ff[0] + streu(0.4), z = ff[1] + streu(0.5);
          wurf([x, hoehe(x, z) + 0.1, z], wo(g, -2.3, zwei && random() < 0.5 ? 2.05 : 1.15, streu(0.15)), 0.4 + hypot(x - 0.4, z + 2.2) * 0.12, 0.7, 0.92);
        }
      },
    };
  })();

  // ================= Laubbläser =================
  const blaeser = (() => {
    const g = gruppe('blaeser'), u = uhr('blaeser');
    g.position.set(ORT.blaeser[0], 0, ORT.blaeser[1]); g.scale.setScalar(1.18);
    const RICHTUNG = Math.atan2(-6.8, -3.6);
    stueck('blaeser_stativ', g).rotation.y = RICHTUNG + PI;
    g.children[0].rotation.y = RICHTUNG;
    const kopf = stueck('blaeser_kopf', g), fan = stueck('blaeser_fan', kopf, false);
    kopf.rotation.order = 'YXZ';
    for (const s of AUSBAU) stueck('blaeser_z_' + s, kopf);
    const RINGE = 9, windGeo = new THREE.TorusGeometry(0.16, 0.012, 5, 20), windMat = new THREE.MeshBasicMaterial({ color: '#d8fbff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const wind = viele(windGeo, windMat, RINGE, kopf, false);
    frei.push(windGeo, windMat);
    for (let i = 0; i < RINGE; i++) wind.setColorAt(i, C.set('#000'));
    let puste = 9, los = 0;
    return {
      g, uhr: u,
      update(dt, n, t) {
        if (u.lauf(dt)) {
          puste = 0; los = min(34, 12 + floor(n * 0.45));
          melden('blaeser', 'puste', wo(kopf, 0, 0.3, 1.3));
        }
        puste += dt;
        const kurz = teil(u.k, 0.86, 1), stoss = max(0, 1 - puste / 0.9);
        kopf.rotation.y = RICHTUNG + sin(t * 0.7) * 0.3 * (1 - kurz * 0.6);
        kopf.rotation.x = -0.16 + (calm ? 0 : (kurz * 0.6 + stoss) * sin(t * 70) * 0.012) + stoss * -0.12;
        kopf.position.z = 0; kopf.scale.setScalar(1 + (calm ? 0 : kurz * 0.03 * sin(t * 50)));
        fan.rotation.z += dt * (5 + kurz * 30 + stoss * 45);
        for (let i = 0; i < RINGE; i++) {
          const k = puste * 1.7 - i * 0.09, an = k > 0 && k < 1;
          wind.setMatrixAt(i, an ? matrix(0, 0.29, 1.25 + k * 3.4, 0, 0, i, 1 + k * 3.5) : NIX);
          wind.setColorAt(i, C.setScalar(an ? (1 - k) * 0.55 : 0));
        }
        wind.instanceMatrix.needsUpdate = wind.instanceColor.needsUpdate = true;
        if (puste > 0.12 && los > 0) {
          const anzahl = min(los, max(1, floor(dt * 60))), dx = sin(kopf.rotation.y), dz = cos(kopf.rotation.y);
          const F = fuss(ORT.blaeser[0], ORT.blaeser[1], 0.5, [ORT.blaeser[0] + dx * 9, ORT.blaeser[1] + dz * 9]);
          if (los > 30 || (los % 12 === 0)) app.berg?.rutsch?.([F[0], hoehe(F[0], F[1]), F[1]], 0.7);
          for (let i = 0; i < anzahl; i++, los--) {
            const x = F[0] + dx * random() * 1.4 + streu(1), z = F[1] + dz * random() * 1.4 + streu(1), s = schlitz(0);
            wurf([x, hoehe(x, z) + 0.15, z], [s[0] + streu(0.2), s[1] + streu(0.15), s[2]], 0.9 + random() * 0.6, 1.6 + random() * 1.6);
          }
        }
      },
    };
  })();

  // ================= Dosen-Presse =================
  const presse = (() => {
    const g = gruppe('presse');
    g.position.set(ORT.presse[0], 0, ORT.presse[1]);
    const rahmen = stueck('presse_gestell', g), kolben = stueck('presse_kolben', rahmen), rad = stueck('presse_rad', rahmen), y0 = kolben.position.y;
    for (const s of AUSBAU) stueck('presse_z_' + s, rahmen);
    const mesh = viele(modell.wuerfel.geo, mat, WUERFEL, g);
    // Stapel vor der Presse: 3 x 2 unten, 2 x 2 in der Mitte, oben zwei
    const platz = i => i < 6 ? [(i % 3 - 1) * 0.42, 0.19, 1.62 + floor(i / 3) * 0.42] : i < 10 ? [(i % 2 - 0.5) * 0.42, 0.56, 1.62 + floor((i - 6) / 2) * 0.42] : [(i - 10.5) * 0.42, 0.93, 1.83];
    const w = Array.from({ length: WUERFEL }, (_, i) => ({ an: false, t: 0, dreh: streu(0.3), weg: 0, lkw: false, platz: null, i }));
    let k = 0, schub = 0, nach = 0, ff = null, neu = 0, staub = 0;
    return {
      g,
      weg() { for (const x of w) { x.an = false; } },
      update(dt, n, t) {
        const T = max(0.75, 1.7 - n * 0.016), vor = k;
        k = (k + dt / T) % 1;
        const tief = k < 0.5 ? weich(k / 0.5) * 0.0 : k < 0.6 ? teil(k, 0.5, 0.6) ** 2 : k < 0.72 ? 1 : 1 - weich(teil(k, 0.72, 1));
        kolben.position.y = y0 + mix(0.42, -0.2, tief);
        rad.rotation.x += dt * 4 / T;
        staub = max(0, staub - dt * 6);
        rahmen.scale.set(1 + staub * 0.012, 1 - staub * 0.02, 1 + staub * 0.012);
        if (vor < 0.6 && k >= 0.6) {
          staub = calm ? 0 : 1;
          melden('presse', 'stampf', [ORT.presse[0], 1, ORT.presse[1] + 0.5]);
          if ((schub = (schub + 1) % 2) === 0 || n >= 10) {
            const mitnehmen = lkw.laedt(), liegt = w.filter(x => x.an && !x.lkw && !x.weg);
            if (liegt.length >= 12) for (const x of liegt) x.weg = 0.01; // Stapel voll: abgeholt
            const x = w.find(x => !x.an);
            if (x) { x.an = true; x.t = 0; x.weg = 0; x.lkw = mitnehmen; let p = 0; while (w.some(y => y !== x && y.an && !y.lkw && !y.weg && y.platz === p)) p++; x.platz = mitnehmen ? -1 : min(11, p); }
          }
        }
        for (const x of w) {
          if (!x.an) { mesh.setMatrixAt(x.i, NIX); continue; }
          x.t += dt;
          if (x.weg && (x.weg += dt * 2.5) >= 1) { x.an = false; mesh.setMatrixAt(x.i, NIX); continue; }
          let px = 0, py = 0.48, pz = 0.6, dreh = 0, s = 1 - x.weg;
          if (x.t < 0.5) { const q = x.t / 0.5; pz = mix(0.5, 1.08, q); py = mix(0.5, 0.36, q); }
          else {
            const q = weich((x.t - 0.5) / (x.lkw ? 0.8 : 0.4)), Z = x.lkw ? rampeUnten : platz(x.platz);
            px = Z[0] * q; pz = mix(1.08, Z[2], q); py = mix(0.36, Z[1], q) + sin(PI * q) * (x.lkw ? 0.9 : 0.45 + Z[1] * 0.4); dreh = x.dreh * q;
            if (x.lkw && x.t > 1.3) { // fährt die Rampe hoch und fällt in den Container
              const r = teil(x.t, 1.3, 3.3), f = teil(x.t, 3.3, 3.7), o = rampeOben;
              px = mix(Z[0], o[0], r) + f * o[3]; py = mix(Z[1], o[1], r) + sin(f * PI) * 0.3 - f * f * 0.7; pz = mix(Z[2], o[2], r) + f * o[4];
              if (x.t > 3.7) { x.an = false; mesh.setMatrixAt(x.i, NIX); continue; }
            }
          }
          mesh.setMatrixAt(x.i, matrix(px, py + x.weg * 0.6, pz, 0, dreh, 0, s));
        }
        mesh.instanceMatrix.needsUpdate = true;
        if ((neu -= dt) <= 0) { neu = 1.5; ff = fuss(ORT.presse[0] - 0.9, ORT.presse[1], 0.9); }
        if ((nach -= dt) <= 0) {
          nach = max(0.07, 0.3 - n * 0.005);
          const x = ff[0] + streu(0.5), z = ff[1] + streu(0.7);
          wurf([x, hoehe(x, z) + 0.1, z], [ORT.presse[0] + streu(0.4), 2.75, ORT.presse[1] + streu(0.3)], 0.75 + hypot(x - ORT.presse[0], z - ORT.presse[1]) * 0.05, 1.7);
        }
      },
    };
  })();

  // ================= Mini-Radlader =================
  const bagger = (() => {
    const g = gruppe('bagger'), lader = new THREE.Group(), u = uhr('bagger');
    g.add(lader); lader.scale.setScalar(0.88);
    const kasten = stueck('kasten', g); kasten.position.set(ORT.kasten[0], 0, ORT.kasten[1]); kasten.scale.setScalar(0.95);
    const rumpf = stueck('bagger_rumpf', lader), arm = stueck('bagger_arm', rumpf), schaufel = stueck('bagger_schaufel', arm), licht = stueck('bagger_licht', rumpf, false);
    const achsen = [0.62, -0.6].map(z => { const a = stueck('bagger_achse', lader); a.position.set(0, 0.32, z); return a; });
    for (const s of AUSBAU) stueck('bagger_z_' + s, rumpf);
    const last = Array.from({ length: SCHAUFEL }, (_, i) => [((i % 6) - 2.5) * 0.17 + streu(0.03), -0.12 + floor(i / 6) * 0.1 + streu(0.03), 0.16 + (i % 3) * 0.1 + streu(0.05), random() * 3, streu(0.6), PI / 2]);
    let ff = null, neu = 0, x0 = 0, z0 = 0, geschaufelt = false, gekippt = 0, x = 0, z = 0;
    const F = [0, 0], W = [ORT.wende + 0.35, ORT.gasse], K = [ORT.kippen, ORT.gasse], RE = PI / 2;
    const geh = (A, Z, k) => { x = mix(A[0], Z[0], k); z = mix(A[1], Z[1], k); };
    return {
      g, uhr: u, dosenAb: AB.schaufel, dosenN: SCHAUFEL,
      update(dt, n, t) {
        if (u.lauf(dt)) { gekippt = 16; geschaufelt = false; melden('bagger', 'kippen', [ORT.kasten[0], 1, ORT.kasten[1]]); }
        if ((neu -= dt) <= 0) { neu = 1; ff = fuss(...ORT.laderFuss, 0.25); }
        // Schaufelspitze reicht 1,6 m vor die Mitte
        const Fx = min(ORT.wende - 0.5, ff[0] - ff[2] * 1.45), Fz = ff[1] - ff[3] * 1.45;
        F[0] = F[0] ? naeher(F[0], Fx, 2, dt) : Fx; F[1] = F[1] ? naeher(F[1], Fz, 2, dt) : Fz;
        const s = u.k * 10, LI = 2 * PI + Math.atan2(ff[2], ff[3]);
        let dreh;
        if (s < 1.1) { geh(K, K, 0); dreh = RE; }
        else if (s < 2.9) { geh(K, W, weich(teil(s, 1.1, 2.3))); dreh = mix(RE, LI, weich(teil(s, 1.7, 2.9))); }
        else if (s < 4.8) { geh(W, F, weich(teil(s, 2.9, 4.8))); dreh = LI; }
        else if (s < 5.7) { geh(F, F, 0); dreh = LI; }
        else if (s < 8) { geh(F, W, weich(teil(s, 5.7, 7.5))); dreh = mix(LI, RE, weich(teil(s, 6.8, 8.2))); }
        else { geh(W, K, weich(teil(s, 8, 9.4))); dreh = mix(LI, RE, weich(teil(s, 6.8, 8.2))); }
        // Arm hoch = negativ um x, Schaufel gleicht aus
        const heben = s < 1.1 ? 1 : s < 3.4 ? 1 - weich(teil(s, 2.3, 3.4)) : s < 5 ? 0 : s < 6 ? 0.45 * weich(teil(s, 5, 6)) : mix(0.45, 1, weich(teil(s, 8, 9.3)));
        const kipp = s > 9.5 ? weich(teil(s, 9.6, 10)) * 0.6 : s < 1 ? mix(0.6, 1, teil(s, 0, 0.25)) : 1 - weich(teil(s, 1.1, 1.8));
        const holen = s > 4.5 && s < 9.6 ? weich(teil(s, 4.6, 5.3)) : s >= 9.6 ? 1 - weich(teil(s, 9.6, 10)) : 0;
        const a = -heben * 0.98, b = -a - holen * 0.75 + kipp * 1.05;
        arm.rotation.x = a + 0.02; schaufel.rotation.x = b;
        const stoss = s > 4.5 && s < 5.2 ? sin(teil(s, 4.5, 5.2) * PI) : 0;
        x += sin(dreh) * stoss * 0.22; z += cos(dreh) * stoss * 0.22;
        const v = (x - x0) * sin(dreh) + (z - z0) * cos(dreh);
        if (abs(v) < 0.5) for (const c of achsen) c.rotation.x += v / 0.27;
        x0 = x; z0 = z;
        lader.position.set(x, 0, z); lader.rotation.y = dreh;
        rumpf.rotation.x = stoss * -0.04 + klemm(v / max(dt, 0.001) * -0.01, -0.03, 0.03);
        rumpf.position.y = calm ? 0 : sin(t * 38) * 0.004;
        licht.rotation.y += calm ? 0 : dt * 7;
        lader.updateMatrixWorld(true);
        if (!geschaufelt && s > 4.9 && s < 7) {
          geschaufelt = true;
          const p = wo(schaufel, 0, 0, 0.4);
          melden('bagger', 'schaufel', p); app.berg?.rutsch?.([p[0], hoehe(p[0], p[2]), p[2]], 0.5);
          for (let i = 0; i < 8; i++) wurf([p[0] + streu(0.5), p[1] + 0.2, p[2] + streu(0.5)], [p[0] + streu(1.1), 0.12, p[2] + streu(1.1)], 0.5 + random() * 0.3, 0.6);
        }
        const voll = s > 5 ? teil(s, 5, 5.3) : gekippt / 16;
        for (let i = 0; i < SCHAUFEL; i++) {
          const L = last[i];
          dosen.setMatrixAt(AB.schaufel + i, i < voll * SCHAUFEL - 0.01 ? matrix(L[0], L[1], L[2], L[3], L[4], L[5], 1).premultiply(schaufel.matrixWorld) : NIX);
        }
        if (gekippt > 0 && s > 0.1) { gekippt--; const p = wo(schaufel, streu(0.4), 0, 0.5); wurf(p, [ORT.kasten[0] + streu(0.25), 0.6, ORT.kasten[1] + streu(0.25)], 0.32, 0.12); }
      },
    };
  })();

  // ================= Mega-Saugrohr =================
  const trichter = (() => {
    const g = gruppe('trichter');
    g.position.set(...ORT.trommel);
    const rohr = stueck('trichter_rohr', g), fan = stueck('trichter_fan', rohr, false);
    const scheibe = stueck('trichter_glas', rohr, false); scheibe.renderOrder = 2;
    stueck('trichter_z_10', rohr); stueck('trichter_z_50', rohr);
    const pendel = new THREE.Group(); pendel.position.y = -0.7; g.add(pendel);
    const schlauch = stueck('trichter_schlauch', pendel), ruessel = stueck('trichter_ruessel', pendel); stueck('trichter_ruessel_z_25', ruessel);
    const saat = Array.from({ length: WIRBEL + ROHR }, () => [random(), random() * 6, random()]);
    let l = 1, k = 0;
    return {
      g, dosenAb: AB.wirbel, dosenN: WIRBEL + ROHR,
      update(dt, n, t) {
        const boden = hoehe(ORT.trommel[0], ORT.trommel[2]), ziel = klemm(ORT.trommel[1] - 0.7 - (boden + 0.75 + 1.42), 0.25, 5.6);
        l = naeher(l, ziel, 1.5, dt); k += dt;
        const w = calm ? 0 : 1;
        pendel.rotation.set(sin(t * 1.1) * 0.05 * w, 0, sin(t * 0.8 + 1) * 0.07 * w);
        schlauch.scale.set(1, l, 1); ruessel.position.y = -l; ruessel.rotation.set(sin(t * 2.3) * 0.05 * w, t * 0.15, sin(t * 1.9) * 0.05 * w);
        ruessel.scale.setScalar(1 + sin(t * 9) * 0.008 * w);
        fan.rotation.y += dt * (8 + n * 0.1);
        pendel.updateWorldMatrix(true, true);
        const menge = min(WIRBEL, 26 + n), mund = 1.42 + 0.75;
        for (let i = 0; i < WIRBEL; i++) {
          if (i >= menge) { dosen.setMatrixAt(AB.wirbel + i, NIX); continue; }
          const [a, b, c] = saat[i], q = (a + k * (0.5 + c * 0.25)) % 1, r = mix(1.35 + c * 0.7, 0.2, min(1, q * 1.15) ** 0.8), y = -l - mund + q * q * (mund - 0.2) + (1 - q) * 0.1, w2 = b + q * 9 + t * 1.5;
          dosen.setMatrixAt(AB.wirbel + i, matrix(cos(w2) * r, y, sin(w2) * r, w2, q * 11 + b, w2 * 0.6, min(1, q * 6, (1 - q) * 8)).premultiply(pendel.matrixWorld));
        }
        const m = min(ROHR, 14 + n * 0.45);
        for (let i = 0; i < ROHR; i++) {
          const [a, b, c] = saat[WIRBEL + i], q = (a + k * (0.55 + n * 0.004)) % 1, w2 = b + q * 8;
          dosen.setMatrixAt(AB.rohr + i, i < m ? matrix(1.55 + q * 4, cos(w2) * 0.2, sin(w2) * 0.2, q * 10 + b, b, PI / 2 + sin(q * 12 + b) * 0.6, 0.95).premultiply(g.matrixWorld) : NIX);
        }
      },
    };
  })();

  // ================= Pfand-LKW mit Rampe =================
  const lkw = (() => {
    const g = gruppe('lkw'), wagen = new THREE.Group(), u = uhr('lkw'), O = ORT.lkw, hx = sin(O.dreh), hz = cos(O.dreh);
    g.add(wagen);
    const rumpf = stueck('lkw_rumpf', wagen), klappe = stueck('lkw_klappe', rumpf);
    stueck('lkw_container', rumpf); for (const s of AUSBAU) stueck('lkw_z_' + s, rumpf);
    const achsen = [2.3, -1.05, -2.15].map(z => { const a = stueck('lkw_achse', wagen); a.position.set(0, 0.5, z); return a; });
    const ladung = viele(dosenGeo(false), dosen.material, LADUNG, rumpf, false);
    for (let i = 0; i < LADUNG; i++) {
      const x = streu(0.86), z = -0.94 + streu(1.85), h = 0.2 * max(0, 1 - (x / 1.05) ** 2 - ((z + 0.94) / 2.1) ** 2);
      ladung.setMatrixAt(i, matrix(x, h + streu(0.05), z, PI / 2 + streu(0.5), streu(3), 0)); ladung.setColorAt(i, C.set(bunt[i * 3 % 7]));
    }
    const rampe = stueck('rampe', g); stueck('rampe_z_10', rampe); ausbau.lkw.push([rampe.children[0], 10]);
    // Rampe: ihre +x-Achse läuft zum Heck, oben steht sie über der Bordwand
    rampe.position.set(O.x - hx * 5.05, 0, O.z - hz * 5.05); rampe.rotation.y = O.dreh - PI / 2;
    const pr = ORT.presse, unten = [0.25, 0.62, 0], oben = [2.25, 2.7, 0], hin = v => { rampe.updateMatrixWorld(true); const p = wo(rampe, ...v); return [p[0] - pr[0], p[1], p[2] - pr[1]]; };
    rampeUnten = hin(unten); rampeOben = [...hin(oben), hx * 1.3, hz * 1.3];
    const R = 8, BIS = 8, W0 = O.dreh, pfad = [0, 0, 0];
    // Strecke d ab Rampe: erst gerade durchs hintere Tor, dann rechts herum
    const fahr = d => {
      const a = klemm((d - BIS) / R, 0, W0 - PI / 2), g1 = min(d, BIS), g2 = max(0, d - BIS - (W0 - PI / 2) * R), w = W0 - a;
      pfad[0] = O.x + hx * g1 + R * (cos(w) - cos(W0)) + g2 * sin(w); pfad[1] = O.z + hz * g1 - R * (sin(w) - sin(W0)) + g2 * cos(w); pfad[2] = w;
      return pfad;
    };
    const heck = () => wo(rumpf, 0, 1.5, 0);
    let d0 = 0, was = 0, band = 0, nach = 0, ff = null, neu = 0, laedt = false;
    const saat = Array.from({ length: RAMPE }, () => [streu(0.22), random() * 6]);
    return {
      g, uhr: u, dosenAb: AB.rampe, dosenN: RAMPE,
      laedt: () => g.visible && laedt,
      update(dt, n, t) {
        if (u.lauf(dt)) { was = 1; melden('lkw', 'hupe', heck()); }
        const s = u.k * 30, d = s < 8 ? 30 * teil(s, 0.6, 6.6) ** 2 : s < 15 ? 30 * (1 - teil(s, 8.6, 15)) ** 2 : 0;
        if (was === 1 && s > 0.6) { was = 2; melden('lkw', 'abfahrt', heck()); }
        if (was !== 3 && s > 13.2 && s < 16) { was = 3; melden('lkw', 'ankunft', heck()); }
        const p = fahr(d), v = d - d0; d0 = d;
        wagen.position.set(p[0], 0, p[1]); wagen.rotation.y = p[2]; wagen.visible = d < 27;
        if (abs(v) < 2) for (const a of achsen) a.rotation.x += v / 0.46;
        const rollt = abs(v) > 0.002;
        rumpf.position.y = calm ? 0 : sin(t * (rollt ? 31 : 24)) * (rollt ? 0.012 : 0.004);
        rumpf.rotation.x = klemm((s > 0.6 && s < 2 ? -0.02 : 0) + (s > 14 && s < 15 ? 0.02 : 0), -0.03, 0.03);
        const auf = weich(teil(s, 15.2, 16)) * (1 - weich(teil(s, 28.4, 29.3)));
        klappe.rotation.x = auf * -1.9;
        laedt = s > 16 && s < 28.2;
        const fuell = s < 8 ? 1 : teil(s, 16.6, 28.4);
        ladung.position.y = mix(0.72, 2.3, fuell); ladung.visible = fuell > 0.02;
        // Dosen auf der Rampe, sie läuft nur beim Laden
        if (laedt) band += dt * (0.3 + min(0.35, n * 0.006));
        const m = min(RAMPE, 7 + n * 0.2);
        for (let i = 0; i < RAMPE; i++) {
          const q = (i / floor(m) + band) % 1, f = max(0, q - 0.88) / 0.12, x = 0.1 + min(q, 0.88) / 0.88 * 2.2 + f * 0.9, y = 0.52 + min(q, 0.88) / 0.88 * 2.27 + sin(f * PI) * 0.25 - f * f * 0.5;
          dosen.setMatrixAt(AB.rampe + i, i < floor(m) && (laedt || f === 0) ? matrix(x, y, saat[i][0], PI / 2, saat[i][1] * 0.1, q * 14, min(1, q * 12)).premultiply(rampe.matrixWorld) : NIX);
        }
        if ((neu -= dt) <= 0) { neu = 1.5; ff = fuss(rampe.position.x - 1, rampe.position.z - 0.6, 0.8); }
        if (laedt && (nach -= dt) <= 0) {
          nach = max(0.08, 0.32 - n * 0.005);
          const x = ff[0] + streu(0.5), z = ff[1] + streu(0.6);
          wurf([x, hoehe(x, z) + 0.1, z], wo(rampe, 0.1, 0.6, streu(0.2)), 0.8, 1.1);
        }
      },
    };
  })();

  // ================= Kleine Zeichen am Automaten: Laser (Scanner) und Polierbürste =================
  const laserGeo = new THREE.BoxGeometry(0.86, 0.022, 0.012), laserMat = new THREE.MeshBasicMaterial({ color: '#ff2a3a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  frei.push(laserGeo, laserMat);
  const laser = PLAN.automat.map(a => { const o = new THREE.Group(), m = new THREE.Mesh(laserGeo, laserMat); o.position.set(a.x, 0, a.z); o.rotation.y = a.dreh; o.visible = false; o.add(m); wurzel.add(o); return o; });
  const buerste = laser.map(o => { const b = stueck('politur', o, false); b.position.set(0.73, 1.62, 0.66); return b; });

  // ---- Stufen und Auftritt ----
  const teile = { kumpel, band, blaeser, presse, bagger, trichter, lkw }, stufe = {}, auftritt = {}, seit = {};
  let zeit = 0, sperre = 0;
  function zeigen(key, n, sofort) {
    const m = teile[key];
    m.g.visible = true; seit[key] = zeit; stufe[key] = n;
    auftritt[key] = sofort || key === 'kumpel' || key === 'lkw' ? 1 : 0;
    m.zeig?.(sofort);
    m.uhr?.start(!sofort && key === 'lkw' ? 0.29 : 0.6);
    ausbauen(key, n);
  }
  function verstecken(key) {
    const m = teile[key];
    m.g.visible = false; stufe[key] = 0; m.weg?.();
    if (m.dosenN) leer(m.dosenAb, m.dosenN);
  }
  function ausbauen(key, n) {
    for (const [o, ab] of ausbau[key]) o.visible = n >= ab;
    stufe[key] = n;
  }
  const alleWeg = () => { for (const k of MASCHINEN) verstecken(k); for (const f of flug) f.an = false; leer(AB.flug, FLUG); sperre = 1.2; };
  for (const k of MASCHINEN) verstecken(k);
  const ohren = [
    bus.on('kauf', ({ key, stufe: n, neu }) => {
      if (!teile[key]) return;
      if (neu || !stufe[key]) zeigen(key, max(1, n ?? 1), false); else ausbauen(key, n);
    }),
    bus.on('fuhre', ({ key }) => { const u = teile[key]?.uhr; if (u && stufe[key]) u.faellig = true; }),
    bus.on('lieferung', alleWeg), bus.on('neu', alleWeg),
  ];
  scene.add(wurzel);
  app.renderer?.compile?.(wurzel, app.camera, scene); // sonst ruckelt der erste Kauf

  // Fällt von oben, staucht sich, steht
  const fall = (key, g, dt, y0 = 0) => {
    const a = auftritt[key];
    if (a >= 2) return;
    const b = auftritt[key] = a + dt / 0.6, s = g.userData.s ??= g.scale.x;
    if (key === 'trichter') { g.position.y = y0 + 5 * (1 - weich(b / 2)) ** 2; return; }
    if (b < 1) g.position.y = 8 * (1 - b * b);
    else {
      if (a < 1) { app.engine?.shake?.(key === 'presse' ? 0.35 : 0.22); for (let i = 0; i < 10; i++) { const p = [g.position.x + streu(0.6), 0.1, g.position.z + streu(0.6)]; if (key !== 'bagger') wurf(p, [p[0] + streu(1.6), 0.1, p[2] + streu(1.2)], 0.5 + random() * 0.3, 0.8); } }
      const k = sin((b - 1) * PI) * (2 - b) * 0.22;
      g.position.y = 0; g.scale.set(s * (1 + k * 0.5), s * (1 - k), s * (1 + k * 0.5));
      if (b >= 2) g.scale.setScalar(s);
    }
  };

  return {
    update(dt) {
      zeit += dt; sperre -= dt;
      const up = game.s?.up ?? {};
      if (sperre <= 0) for (const k of MASCHINEN) {
        const n = up[k] ?? 0;
        if (n > 0 && !stufe[k]) zeigen(k, n, true);
        else if (n > stufe[k]) ausbauen(k, n);
        else if (n < stufe[k] && zeit - seit[k] > 1.5) { if (n) ausbauen(k, n); else verstecken(k); }
      }
      for (const k of MASCHINEN) {
        if (!stufe[k]) continue;
        const m = teile[k];
        fall(k, m.g, dt, k === 'trichter' ? ORT.trommel[1] : 0);
        m.g.updateWorldMatrix(false, false);
        m.update(dt, stufe[k], zeit);
      }
      fliegen(dt);
      dosen.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 2; i++) {
        const da = !i || up.automat >= 1, strich = laser[i].children[0];
        strich.visible = da && up.scanner >= 1; buerste[i].visible = da && up.politur >= 1; laser[i].visible = strich.visible || buerste[i].visible;
        strich.position.set(0, 1.55 + (calm ? 0 : sin(zeit * (3 + min(6, up.scanner ?? 0)) + i) * 0.36), 0.73);
        buerste[i].rotation.z -= dt * (4 + (up.politur ?? 0) * 2);
      }
    },
    dispose() {
      for (const o of ohren) o();
      scene.remove(wurzel);
      for (const f of frei) f.dispose();
    },
  };
}
