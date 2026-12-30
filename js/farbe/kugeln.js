// Keller-Farbchaos: fliegende Farbkugeln mit Leuchtschweif. Zwei Zeichenaufrufe für alle Kugeln
import * as THREE from 'three';
import { R, traceShot, hitsBody } from './basis.js';
import { takeGloss, dropGloss } from './blaster.js';

const MAX = 256, BLEND = 0.12, TAIL = 0.062; // Einlaufzeit in die echte Bahn, Länge des Schweifs in s
const GIVE_UP = 0.8;                          // so lange wartet eine gemeldete Kugel auf die Bestätigung

export function createBalls(app) {
  const { scene, bus, game } = app;
  const list = Array.from({ length: MAX }, () => ({ on: false, id: '', by: '', mine: false, color: '', c: new THREE.Color(), o: [0, 0, 0], d: [0, 0, 0], off: [0, 0, 0], t: 0, end: 0, claimed: 0, hit: null, born: 0 }));
  let born = 0;

  const ballGeo = new THREE.SphereGeometry(R.ballRadius, 16, 12);
  const ballMat = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0, envMap: takeGloss(), envMapIntensity: 1.8 });
  ballMat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * (0.35 + 0.5 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0));'); };
  ballMat.customProgramCacheKey = () => 'farbkugel';
  const balls = new THREE.InstancedMesh(ballGeo, ballMat, MAX);

  // Schweif: Kegel von z=0 (Kugel) nach z=1 (Spitze), verblasst über die Eckfarben
  const RINGS = [[0, 0.94, 0.75], [0.12, 0.8, 0.6], [0.4, 0.5, 0.26], [1, 0.02, 0]], SIDES = 10, pos = [], col = [], idx = [];
  for (const [z, r, a] of RINGS) for (let i = 0; i < SIDES; i++) { const w = i / SIDES * Math.PI * 2; pos.push(Math.cos(w) * r * R.ballRadius, Math.sin(w) * r * R.ballRadius, z); col.push(a, a, a); }
  for (let r = 0; r < RINGS.length - 1; r++) for (let i = 0; i < SIDES; i++) { const a = r * SIDES + i, b = r * SIDES + (i + 1) % SIDES; idx.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
  const tailGeo = new THREE.BufferGeometry();
  tailGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tailGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); tailGeo.setIndex(idx);
  const tailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const tails = new THREE.InstancedMesh(tailGeo, tailMat, MAX);
  for (const m of [balls, tails]) {
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.count = 0; m.visible = false; scene.add(m);
  }
  tails.renderOrder = 2;

  const cam = app.camera.matrixWorld, from = new THREE.Vector3(), a = [0, 0, 0], b = [0, 0, 0], feet = [0, 0, 0];
  const path = (q, t, out) => { const s = R.ball * t; out[0] = q.o[0] + q.d[0] * s; out[1] = q.o[1] + q.d[1] * s - R.ballGravity * t * t / 2; out[2] = q.o[2] + q.d[2] * s; return out; };
  // Sichtbarer Ort: startet an der Mündung und läuft in die echte Bahn ein
  const seen = (q, t, out) => {
    path(q, t, out);
    const k = Math.max(0, 1 - t / Math.min(BLEND, q.end)), w = k * k * (3 - 2 * k);
    out[0] += q.off[0] * w; out[1] += q.off[1] * w; out[2] += q.off[2] * w;
    return out;
  };

  function launch({ id, by, o, d, color, mine }) {
    let q = list[0];
    for (const x of list) { if (!x.on) { q = x; break; } if (x.born < q.born) q = x; }
    const hit = traceShot(app.arena, o, d);
    q.on = true; q.id = id; q.by = by; q.mine = !!mine; q.color = color; q.c.set(color); q.t = 0; q.claimed = 0; q.hit = hit; q.end = hit ? Math.max(hit.t, 1e-3) : R.ballLife; q.born = ++born;
    for (let i = 0; i < 3; i++) { q.o[i] = o[i]; q.d[i] = d[i]; }
    let m = null;
    try { m = mine ? app.blaster?.muzzle?.(from) : app.figures?.muzzle?.(by, from); } catch { m = null; }
    const x = m?.x ?? m?.[0] ?? o[0], y = m?.y ?? m?.[1] ?? o[1], z = m?.z ?? m?.[2] ?? o[2];
    const near = Math.hypot(x - o[0], y - o[1], z - o[2]) < 2.5; // Figur gerade woanders: dann lieber die echte Bahn
    q.off[0] = near ? x - o[0] : 0; q.off[1] = near ? y - o[1] : 0; q.off[2] = near ? z - o[2] : 0;
  }
  const land = q => {
    q.on = false;
    if (q.hit) bus.emit('impact', { id: q.id, by: q.by, p: q.hit.p, n: q.hit.n, color: q.color, kind: q.hit.kind, mine: q.mine, hit: q.hit });
  };
  // Eigene Kugel gegen alle anderen auf der Teilstrecke t0..t1
  function touch(q, t0, t1) {
    let best = null, near = 2;
    path(q, t0, a); path(q, t1, b);
    for (const p of game.players.values()) {
      if (p.id === q.by || !p.alive || p.away || p.protect) continue;
      feet[0] = p.pos.x; feet[1] = p.pos.y; feet[2] = p.pos.z;
      const k = hitsBody(a, b, feet);
      if (k >= 0 && k < near) { near = k; best = p; }
    }
    if (!best) return false;
    bus.emit('claim', { shot: q.id, to: best.id, p: [0, 1, 2].map(i => Math.round((a[i] + (b[i] - a[i]) * near) * 1e3) / 1e3) });
    return true;
  }

  const off = [
    bus.on('shot', launch),
    bus.on('hit', e => { for (const q of list) if (q.on && q.id === e.shot) q.on = false; }),
    bus.on('phase', e => { if (e.phase !== 'ende') for (const q of list) q.on = false; }),
  ];

  return {
    update(dt) {
      const M = balls.instanceMatrix.array, T = tails.instanceMatrix.array, C = balls.instanceColor.array, D = tails.instanceColor.array;
      let n = 0;
      for (const q of list) {
        if (!q.on) continue;
        const t0 = q.t, t1 = Math.min(t0 + dt, q.end);
        q.t += dt;
        if (q.claimed) { // unsichtbar: lehnt der Gastgeber den Treffer ab, klatscht sie doch noch an die Wand
          q.claimed += dt;
          if (q.claimed > GIVE_UP && q.t >= q.end) land(q);
          continue;
        }
        // claim kann sofort (Gastgeber) mit 'hit' beantwortet werden, darum vorher merken
        if (q.mine) { q.claimed = 1e-6; if (touch(q, t0, t1)) continue; q.claimed = 0; }
        if (q.t >= q.end) { land(q); continue; }
        seen(q, q.t, b); seen(q, Math.max(0, q.t - TAIL), a);
        let zx = a[0] - b[0], zy = a[1] - b[1], zz = a[2] - b[2];
        const l = Math.hypot(zx, zy, zz) || 1e-4;
        zx /= l; zy /= l; zz /= l;
        let xx = zz, xz = -zx; // Querachse = hoch × Flugrichtung
        const h = Math.hypot(xx, xz);
        if (h < 1e-4) { xx = 1; xz = 0; } else { xx /= h; xz /= h; }
        const yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx, i = n * 16, s = 1 + 0.12 * Math.sin(q.t * 60), w = 2 - s;
        for (const [A, k, kz] of [[M, w, 1.12 * s], [T, 1, l]]) {
          A[i] = xx * k; A[i + 1] = 0; A[i + 2] = xz * k; A[i + 3] = 0;
          A[i + 4] = yx * k; A[i + 5] = yy * k; A[i + 6] = yz * k; A[i + 7] = 0;
          A[i + 8] = zx * kz; A[i + 9] = zy * kz; A[i + 10] = zz * kz; A[i + 11] = 0;
          A[i + 12] = b[0]; A[i + 13] = b[1]; A[i + 14] = b[2]; A[i + 15] = 1;
        }
        C[n * 3] = D[n * 3] = q.c.r; C[n * 3 + 1] = D[n * 3 + 1] = q.c.g; C[n * 3 + 2] = D[n * 3 + 2] = q.c.b;
        // Von hinten gesehen liegt der ganze Schweif über der Kugel: dann schwächer, sonst überstrahlt er die Farbe
        const e = cam.elements, ex = e[12] - b[0], ey = e[13] - b[1], ez = e[14] - b[2], dot = (ex * zx + ey * zy + ez * zz) / (Math.hypot(ex, ey, ez) || 1), g = 0.16 + 0.84 * Math.sqrt(Math.max(0, 1 - dot * dot));
        D[n * 3] *= g; D[n * 3 + 1] *= g; D[n * 3 + 2] *= g;
        n++;
      }
      for (const m of [balls, tails]) {
        m.count = n; m.visible = n > 0;
        if (!n) continue;
        for (const [at, size] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * size); at.needsUpdate = true; }
      }
    },
    clear() { for (const q of list) q.on = false; },
    dispose() {
      off.forEach(f => f());
      for (const m of [balls, tails]) { m.removeFromParent(); m.dispose(); }
      ballGeo.dispose(); ballMat.dispose(); tailGeo.dispose(); tailMat.dispose(); dropGloss();
    },
  };
}
