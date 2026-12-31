// Pfand-Chaos: der Dosenberg. Eine Höhenfläche mit Dosenmuster, darauf Tausende feste Plätze für Dosen.
// Schrumpft der Berg, sinkt jeder Platz mit und zeigt je Schicht eine andere Dose. Gerechnet wird in Portionen.
import * as THREE from 'three';
import { berg as groesse } from './zahlen.js';
import { PLAN, DOSE, naeher } from './basis.js';
import { dosenGeo, dosenMat, DOSEN_FARBEN } from './dose.js';

const { x: CX, z: CZ, radius: RADIUS, hoch: HOCH } = PLAN.berg, { r: DR } = DOSE;
const SCHICHT = 0.26, PORTION = 420, KULLER = 240;
const DN = 44, DB = 22, DX = CX - DB / 2, DZ = CZ - DB / 2; // Dellen: Raster über der Grundfläche
const NX = 64, NZ = 60, FX = 20, FZ = 19.4;                 // Höhenfläche

const zufall = (i, j) => { let h = Math.imul(i + 1, 374761393) ^ Math.imul(j + 7, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

export function createBerg(app) {
  const { bus, game, scene, calm } = app;
  let k = groesse(game.weg), R = 0, H = 0, schmal = 0, gemeldet = k;
  const delle = new Float32Array(DN * DN);
  let dellen = false;

  function setze(neu) { k = neu; R = RADIUS * k ** 0.55; H = HOCH * k ** 0.9; schmal = Math.min(1, H / 2.5); }
  setze(k);

  // ---- Form: Schüttkegel mit runder Kuppe, unrundem Fuß, Schulter, Mulde und Buckeln. Außerhalb negativ. ----
  function roh(x, z) {
    if (R < 0.05) return -1;
    const dx = x - CX, dz = z - CZ, d = Math.hypot(dx, dz) || 1e-3, s = dx / d, c = dz / d;
    const rand = R * (0.93 + 0.07 * (0.55 * (4 * s * s * s - 3 * s) + 0.45 * Math.sin(5 * c + 2.3 * s + 1 + k * 5)));
    const t = d / rand, b = 1 - t - 0.11 * Math.exp(-t * t * 20);
    if (b < 0) return b * 1.2;
    const u = dx / R, v = dz / R, e = (u - 0.42) ** 2 + (v - 0.16) ** 2, f = (u + 0.3) ** 2 + (v - 0.42) ** 2;
    const innen = Math.min(1, b * 3.5);
    let h = b * 1.06 + innen * (0.13 * Math.exp(-e * 11) - 0.09 * Math.exp(-f * 14));
    h *= H;
    h += innen * schmal * (0.24 * Math.sin(x * 0.95 + k * 7) * Math.cos(z * 0.8 - k * 5) + 0.13 * Math.sin(x * 1.9 - z * 1.4 + k * 11) + 0.06 * Math.sin(x * 3.7 + z * 3.1));
    if (dellen) h -= tiefe(x, z) * Math.min(1, h * 1.5);
    return h;
  }
  function tiefe(x, z) {
    const u = Math.min(DN - 1.01, Math.max(0, (x - DX) / DB * (DN - 1))), v = Math.min(DN - 1.01, Math.max(0, (z - DZ) / DB * (DN - 1)));
    const i = u | 0, j = v | 0, a = u - i, b = v - j, n = j * DN + i;
    return (delle[n] * (1 - a) + delle[n + 1] * a) * (1 - b) + (delle[n + DN] * (1 - a) + delle[n + DN + 1] * a) * b;
  }
  const hoehe = (x, z) => Math.max(0, roh(x, z));
  function druecken(x, z, r, t) {
    const zelle = DB / (DN - 1);
    for (let j = Math.max(0, Math.floor((z - r * 2 - DZ) / zelle)); j < DN && DZ + j * zelle < z + r * 2; j++) for (let i = Math.max(0, Math.floor((x - r * 2 - DX) / zelle)); i < DN && DX + i * zelle < x + r * 2; i++) {
      const q = ((DX + i * zelle - x) ** 2 + (DZ + j * zelle - z) ** 2) / (r * r);
      delle[j * DN + i] = Math.min(1.1, delle[j * DN + i] + t * Math.exp(-q * 1.6));
    }
    dellen = true; anstossen();
  }

  // ---- Untergrund ----
  const muster = malen();
  const grund = new THREE.MeshStandardMaterial({ map: muster, bumpMap: muster, bumpScale: 3, color: '#8b8b95', metalness: 0.45, roughness: 0.5 });
  const flaeche = new THREE.PlaneGeometry(FX, FZ, NX - 1, NZ - 1).rotateX(-Math.PI / 2).translate(CX, 0, CZ + 0.6);
  const fp = flaeche.attributes.position, fn = flaeche.attributes.normal, fu = flaeche.attributes.uv;
  for (let i = 0; i < fp.count; i++) fu.setXY(i, fp.getX(i) / 3.2, fp.getZ(i) / 3.2);
  fp.setUsage(THREE.DynamicDrawUsage); fn.setUsage(THREE.DynamicDrawUsage);
  const boden = new THREE.Mesh(flaeche, grund);
  boden.castShadow = boden.receiveShadow = true; boden.frustumCulled = false;
  scene.add(boden);
  // Weicher Schatten rund um den Fuß
  const schattenBild = malenSchatten(), schattenMat = new THREE.MeshBasicMaterial({ map: schattenBild, transparent: true, depthWrite: false, color: '#000' }), schattenGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const schatten = new THREE.Mesh(schattenGeo, schattenMat);
  schatten.position.set(CX, 0.008, CZ); schatten.renderOrder = -1; scene.add(schatten);
  function bodenZeilen(von, bis) {
    for (let i = von * NX; i < bis * NX; i++) {
      const x = fp.getX(i), z = fp.getZ(i), h = roh(x, z), e = 0.3;
      const nx = h - roh(x + e, z), nz = h - roh(x, z + e), l = Math.hypot(nx, e, nz);
      fp.setY(i, Math.max(-0.5, h - 0.1)); fn.setXYZ(i, nx / l, e / l, nz / l);
    }
    for (const a of [fp, fn]) { a.addUpdateRange(von * NX * 3, (bis - von) * NX * 3); a.needsUpdate = true; }
  }

  // ---- Feste Plätze: vorne dicht, hinter der Kuppe nur, was man bei kleinem Berg sieht ----
  const plaetze = { fein: [], grob: [] };
  let nr = 0;
  const RASTER = 0.23;
  for (let z = CZ - 5; z < CZ + RADIUS + 1.6; z += RASTER) for (let x = CX - RADIUS - 1.8; x < CX + RADIUS + 1.6; x += RASTER) {
    nr++;
    const px = x + (zufall(nr, 1) - 0.5) * RASTER * 1.5, pz = z + (zufall(nr, 2) - 0.5) * RASTER * 1.5, d = Math.hypot(px - CX, pz - CZ);
    const hinten = CZ - 1.2 - pz;
    if (hinten > 0 && (d > 5 || zufall(nr, 3) < 0.45)) continue;
    if (d > RADIUS * 0.97 && zufall(nr, 4) < 0.72) continue; // außen nur Verstreute
    if (px < -14.6 || d > RADIUS + 1.7) continue;
    plaetze[pz > 0.6 && Math.abs(px - CX) < 7 ? 'fein' : 'grob'].push({ nr, x: px, z: pz, weit: zufall(nr, 5) ** 2.2 * 1.7, tief: zufall(nr, 6) });
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), A = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), HOCHACHSE = new THREE.Vector3(0, 1, 0), F = new THREE.Color();
  const farbe = (a, hell) => F.copy(DOSEN_FARBEN[a < 0.42 ? 0 : a < 0.67 ? 1 : a < 0.86 ? 2 : 3]).multiplyScalar(hell);
  const lagen = Object.entries(plaetze).map(([art, liste]) => {
    const mesh = new THREE.InstancedMesh(dosenGeo(art === 'fein'), dosenMat(), liste.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.receiveShadow = true;
    scene.add(mesh);
    const lage = { mesh, liste, schicht: new Int16Array(liste.length).fill(-99), stelle: 0, runden: 0 };
    for (let i = 0; i < liste.length; i++) mesh.setColorAt(i, F.set('#fff'));
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    return lage;
  });
  function platz(lage, i) {
    const p = lage.liste[i], h = roh(p.x, p.z);
    let y, gross = 1, s;
    if (h > 0.03) {
      s = Math.floor((h + p.tief * SCHICHT) / SCHICHT);
      const e = 0.25, nx = h - roh(p.x + e, p.z), nz = h - roh(p.x, p.z + e);
      N.set(nx, e, nz).normalize();
      y = Math.max(DR * 0.9, h + DR * (zufall(p.nr, s + 60) * 1.15 - 0.35));
    } else {
      // Verstreute am Fuß: je näher am Berg, desto mehr
      const d = Math.hypot(p.x - CX, p.z - CZ) - R * 0.95;
      gross = R > 0.05 ? Math.min(1, Math.max(0, (p.weit * Math.min(1, k * 9) - d) * 6)) : 0;
      s = -1; y = DR; N.set(0, 1, 0);
    }
    if (gross <= 0) { M.makeScale(0, 0, 0); lage.mesh.setMatrixAt(i, M); return; }
    const a = zufall(p.nr, s + 20) * Math.PI * 2, kipp = s < 0 ? 0 : (zufall(p.nr, s + 33) - 0.42) * 1.25;
    T.set(Math.cos(a), 0, Math.sin(a)); T.addScaledVector(N, -T.dot(N)).normalize();
    A.copy(T).addScaledVector(N, kipp).normalize();
    if (s < 0 && zufall(p.nr, 9) < 0.14) { A.copy(HOCHACHSE); y = DOSE.h / 2; }
    Q.setFromUnitVectors(HOCHACHSE, A).multiply(Q2.setFromAxisAngle(HOCHACHSE, zufall(p.nr, s + 47) * 6.28));
    M.compose(P.set(p.x, y, p.z), Q, S.setScalar(gross));
    lage.mesh.setMatrixAt(i, M);
    if (lage.schicht[i] !== s) {
      lage.schicht[i] = s;
      lage.mesh.setColorAt(i, farbe(zufall(p.nr, s + 80), s < 0 ? 0.9 : 0.5 + 0.6 * zufall(p.nr, s + 60)));
      lage.bunt = true;
    }
  }

  // ---- In Portionen nachziehen: nach jeder Änderung noch eine volle Runde, dann Ruhe ----
  let zeile = 0, zeilenRest = 0;
  function anstossen() { for (const l of lagen) l.runden = Math.max(l.runden, l.liste.length); zeilenRest = NZ; }
  function nachziehen(viel) {
    for (const l of lagen) {
      if (l.runden <= 0) continue;
      const n = l.liste.length, m = Math.min(n - l.stelle, Math.ceil(viel * n / nr * 1.6));
      l.bunt = false;
      for (let i = 0; i < m; i++) platz(l, l.stelle + i);
      const { instanceMatrix: im, instanceColor: ic } = l.mesh;
      im.addUpdateRange(l.stelle * 16, m * 16); im.needsUpdate = true;
      if (l.bunt) { ic.addUpdateRange(l.stelle * 3, m * 3); ic.needsUpdate = true; }
      l.stelle = (l.stelle + m) % n; l.runden -= m;
    }
    if (zeilenRest > 0) {
      const m = Math.min(NZ - zeile, viel > PORTION ? 20 : 8);
      bodenZeilen(zeile, zeile + m); zeile = (zeile + m) % NZ; zeilenRest -= m;
    }
  }
  function alles() { anstossen(); for (const l of lagen) l.stelle = 0; zeile = 0; while (zeilenRest > 0 || lagen.some(l => l.runden > 0)) nachziehen(1e5); }

  // ---- Kullernde Dosen: kleiner Vorrat, einfache Physik gegen die Höhenfläche ----
  const roll = new THREE.InstancedMesh(dosenGeo(), dosenMat(), KULLER);
  roll.instanceMatrix.setUsage(THREE.DynamicDrawUsage); roll.frustumCulled = false; roll.castShadow = true; roll.count = 0;
  for (let i = 0; i < KULLER; i++) roll.setColorAt(i, farbe(zufall(i, 3), 1));
  scene.add(roll);
  const lose = Array.from({ length: KULLER }, () => ({ an: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), ruhe: 0, alt: 0, gross: 1 }));
  let naechste = 0;
  function wirf(x, y, z, vx, vy, vz) {
    let c = lose[naechste];
    for (let i = 0; i < 8 && c.an; i++) c = lose[naechste = (naechste + 1) % KULLER];
    if (c.an) return; // Vorrat unterwegs: lieber auslassen als sichtbare Dosen wegnehmen
    c.an = true; c.p.set(x, y, z); c.v.set(vx, vy, vz); c.ruhe = c.alt = 0; c.gross = 1;
    c.q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    c.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(14);
  }
  function kullern(dt) {
    let n = 0;
    for (const c of lose) {
      if (!c.an) continue;
      c.alt += dt; c.v.y -= 11 * dt; c.p.addScaledVector(c.v, dt);
      const h = roh(c.p.x, c.p.z), unten = Math.max(0, h) + DR;
      if (c.p.y < unten) {
        if (h > 0) N.set(h - roh(c.p.x + 0.3, c.p.z), 0.3, h - roh(c.p.x, c.p.z + 0.3)).normalize(); else N.set(0, 1, 0);
        c.p.y = unten;
        const auf = c.v.dot(N);
        if (auf < 0) c.v.addScaledVector(N, -auf * (auf < -1.2 ? 1.38 : 1));
        const brems = Math.exp(-dt * (h > 0 ? 0.7 : 1.9)); c.v.x *= brems; c.v.z *= brems;
        const tempo = Math.hypot(c.v.x, c.v.z);
        if (tempo > 6) { c.v.x *= 6 / tempo; c.v.z *= 6 / tempo; }
        // Rollen statt Schleifen: Drehung aus der Bewegung, die Achse legt sich quer
        A.set(0, 1, 0).applyQuaternion(c.q);
        T.set(N.y * c.v.z - N.z * c.v.y, N.z * c.v.x - N.x * c.v.z, N.x * c.v.y - N.y * c.v.x);
        c.w.copy(T).multiplyScalar(1 / DR);
        if (tempo > 0.05) { T.normalize(); if (A.dot(T) < 0) T.negate(); P.crossVectors(A, T); c.w.addScaledVector(P, 7); }
        if (h <= 0 && tempo < 0.35) c.ruhe += dt;
      }
      const l = c.w.length();
      if (l > 0.01) c.q.premultiply(Q.setFromAxisAngle(A.copy(c.w).multiplyScalar(1 / l), Math.min(l, 24) * dt));
      if (c.ruhe > (roll.count > 150 ? 0.4 : 1.6) || c.alt > (roll.count > 150 ? 4 : 9)) c.gross -= dt * 2.5;
      if (c.gross <= 0 || c.p.x < -14.7) { c.an = false; continue; }
      roll.setMatrixAt(n++, M.compose(c.p, c.q, S.setScalar(c.gross)));
    }
    if (n) { roll.instanceMatrix.clearUpdateRanges(); roll.instanceMatrix.addUpdateRange(0, n * 16); roll.instanceMatrix.needsUpdate = true; }
    roll.count = n; roll.visible = n > 0;
  }
  function rutsch(ort, staerke = 0.4) {
    if (R < 0.3) return;
    const [x, , z] = ort, viel = Math.round((3 + 26 * staerke) * (calm ? 0.35 : 1) * Math.min(1, 0.25 + k * 2)), weit = 0.25 + staerke * 1.3;
    for (let i = 0; i < viel; i++) {
      const px = x + (Math.random() - 0.5) * 2 * weit, pz = z + (Math.random() - 0.5) * 2 * weit, h = hoehe(px, pz);
      if (h < 0.05) continue;
      const dx = px - CX, dz = pz - CZ + 1, d = Math.hypot(dx, dz) || 1, tempo = 0.5 + Math.random() * (1 + staerke * 1.6);
      wirf(px, h + DR + Math.random() * 0.3, pz, dx / d * tempo, 0.6 + Math.random() * 2.2 * (0.5 + staerke), dz / d * tempo);
    }
  }
  // Ort vorne auf der Oberfläche. zufall: Zahl 0 bis 1, Funktion oder nichts
  function punkt(z) {
    const a = typeof z === 'function' ? z() : z ?? Math.random(), b = typeof z === 'function' ? z() : (a * 7.31 + 0.17) % 1;
    const w = 0.3 + (a - 0.5) * 1.9, t = R * (0.5 + 0.36 * b), x = CX + Math.sin(w) * t, y = CZ + Math.cos(w) * t;
    return [x, hoehe(x, y) + 0.1, y];
  }

  // ---- Ereignisse ----
  const an = (name, fn) => weg.push(bus.on(name, fn)), weg = [];
  let letzter = 0, waechst = 0, regen = 0;
  an('griff', e => {
    const [x, , z] = e.von ?? punkt();
    druecken(x, z, e.sack ? 1.2 : 0.75, e.sack ? 0.34 : 0.14);
    if (zeit - letzter < 0.12 && !e.sack) return;
    letzter = zeit;
    rutsch([x, 0, z], e.sack ? 0.3 : 0.06); // den großen Schwung löst juice.js aus
  });
  an('fuhre', e => {
    if (R < 0.3) return;
    const von = e.key === 'blaeser' ? PLAN.blaeser : e.key === 'bagger' ? PLAN.bagger : null;
    if (!von) { rutsch(punkt(), 0.6); return; }
    // vom Gerät Richtung Bergmitte bis kurz hinter den Fuß
    const dx = von.x - CX, dz = von.z - CZ, d = Math.hypot(dx, dz), t = R * 0.72, x = CX + dx / d * t, z = CZ + dz / d * t;
    druecken(x, z, e.key === 'bagger' ? 1.7 : 1.4, 0.5); rutsch([x, 0, z], 0.85);
  });
  function neuerBerg() { delle.fill(0); dellen = false; setze(0); gemeldet = 0; alles(); waechst = calm ? 0.8 : 2.8; regen = 0; if (!calm) app.engine?.shake?.(0.3); }
  an('lieferung', neuerBerg);
  an('neu', () => { if (k < 0.9) neuerBerg(); });

  let zeit = 0, stand = k, vonSelbst = 3, erholen = 0;
  alles();

  return {
    punkt, rutsch, hoehe,
    get k() { return k; },
    update(dt) {
      zeit += dt;
      const ziel = groesse(app.game.weg);
      if (waechst > 0) {
        // Neue Lieferung: es prasselt von oben, der Berg wächst darunter mit
        waechst -= dt; regen += dt * (calm ? 12 : 85);
        const dauer = calm ? 0.8 : 2.8, f = 1 - Math.max(0, waechst) / dauer;
        setze(ziel * f * f * (3 - 2 * f));
        for (; regen > 1; regen--) { const a = Math.random() * 6.28, t = Math.sqrt(Math.random()) * (1.5 + R * 0.75); wirf(CX + Math.sin(a) * t, 10 + Math.random() * 3, CZ + Math.cos(a) * t, Math.sin(a) * 1.5, -5, Math.cos(a) * 1.5); }
        if (waechst <= 0) { if (!calm) app.engine?.shake?.(0.35); gemeldet = k; }
        anstossen();
      } else if (Math.abs(ziel - k) > 1e-7) {
        if (ziel - k > 0.25) neuerBerg(); else setze(Math.abs(ziel - k) < 1e-5 ? ziel : naeher(k, ziel, 3, dt));
      }
      if (Math.abs(k - stand) > 4e-4 || (k <= 0 && stand > 0)) { stand = k; anstossen(); }
      if (gemeldet - k >= 0.01) { gemeldet = k; bus.emit('berg', { k }); rutsch(punkt(), 0.5); }
      if (dellen && (erholen += dt) > 0.5) {
        erholen = 0; let max = 0;
        for (let i = 0; i < delle.length; i++) max = Math.max(max, delle[i] *= 0.965);
        if (max < 0.01) { delle.fill(0); dellen = false; }
        anstossen();
      }
      if ((vonSelbst -= dt) < 0) { vonSelbst = 2.5 + Math.random() * 4; if (waechst <= 0) rutsch(punkt(), 0.12 + Math.random() * 0.3); }
      nachziehen(waechst > 0 ? 2400 : PORTION);
      kullern(dt);
      schatten.scale.setScalar(R * 1.22 + 0.01); schatten.visible = R > 0.2;
    },
    dispose() {
      for (const f of weg) f();
      for (const m of [boden, schatten, roll, ...lagen.map(l => l.mesh)]) { scene.remove(m); m.dispose?.(); }
      for (const x of [flaeche, grund, muster, schattenGeo, schattenMat, schattenBild]) x.dispose();
    },
  };
}

function malenSchatten() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), v = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  v.addColorStop(0, 'rgba(0,0,0,.9)'); v.addColorStop(0.72, 'rgba(0,0,0,.85)'); v.addColorStop(0.84, 'rgba(0,0,0,.4)'); v.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = v; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
// Kachel voller liegender Dosen für den Untergrund, nahtlos
function malen() {
  const c = document.createElement('canvas'), n = c.width = c.height = 1024, g = c.getContext('2d');
  g.fillStyle = '#08090d'; g.fillRect(0, 0, n, n);
  const L = 135, B = 80, FARB = [['#0c0d12', '#3b3e4a'], ['#b8431a', '#ff9a6a'], ['#158a4e', '#6cffb4'], ['#1f7f95', '#8deaff'], ['#777d86', '#eef2f6']];
  for (let i = 0; i < 520; i++) {
    const x = zufall(i, 1) * n, y = zufall(i, 2) * n, w = zufall(i, 3) * 6.28, [a, b] = FARB[zufall(i, 4) * 4.4 | 0], hell = 0.35 + 0.65 * i / 520;
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
      if (Math.abs(x + ox - n / 2) > n / 2 + 90 || Math.abs(y + oy - n / 2) > n / 2 + 90) continue;
      g.save(); g.translate(x + ox, y + oy); g.rotate(w); g.globalAlpha = 1;
      const v = g.createLinearGradient(0, -B / 2, 0, B / 2); v.addColorStop(0, '#050609'); v.addColorStop(0.3, a); v.addColorStop(0.42, b); v.addColorStop(0.55, a); v.addColorStop(1, '#030407');
      g.fillStyle = v; g.beginPath(); g.roundRect(-L / 2, -B / 2, L, B, 12); g.fill();
      g.fillStyle = '#aab2bc'; g.fillRect(-L / 2 + 2, -B / 2 + 8, 7, B - 16); g.fillRect(L / 2 - 9, -B / 2 + 8, 7, B - 16);
      g.fillStyle = `rgba(4,5,9,${1 - hell})`; g.fillRect(-L / 2 - 1, -B / 2 - 1, L + 2, B + 2);
      g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
