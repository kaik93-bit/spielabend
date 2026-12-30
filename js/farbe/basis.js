// Keller-Farbchaos: gemeinsame Grundlage aller Teile. Reine Rechnung ohne Bild, Ton und Netz.
// Läuft beim Gastgeber, in der Anzeige und im Node-Test. Beschreibung: docs/farbe.md
export const R = {
  round: 90000, ready: 30000, end: 9000,          // Phasen in ms
  radius: 0.38, height: 1.7, eye: 1.55,           // Körper: pos ist immer der Punkt zwischen den Füßen
  speed: 6.2, accel: 60, air: 14, gravity: 21, jump: 7.4, step: 0.36,
  dash: 15, dashMs: 210, dashWait: 1700,
  ball: 36, ballGravity: 9, ballRadius: 0.09, ballLife: 2.5, // Kugel: m/s, m/s², m, s
  fireMs: 135, mag: 30, reloadMs: 1100, spread: 0.012,
  hp: 100, damage: 25, heal: 12, healWait: 4000,  // heal je Sekunde, wenn healWait lang nichts traf
  respawn: 2000, protect: 1500,
  hitPoints: 10, koPoints: 15, areaPoints: 6,     // Punkte je Treffer, je Ausschalten, je Prozent Fläche am Ende
  cell: 0.5, splat: 0.72,                         // Raster der Farbfläche, Radius eines Kleckses in m
  sendMs: 66,
};
// Kräftige Kugelfarben: [Name, Farbe]. Jede gibt es je Runde nur einmal.
export const PALETTE = [['Orange', '#ff7a1a'], ['Giftgrün', '#4dff5e'], ['Cyan', '#1ee8ff'], ['Pink', '#ff3fa4'], ['Gelb', '#ffe02e'], ['Violett', '#a45cff'],
  ['Rot', '#ff3b3b'], ['Blau', '#3d7bff'], ['Türkis', '#1fffc0'], ['Limette', '#c6ff2e'], ['Rosa', '#ff9ed8'], ['Weiß', '#f4f6ff']];

// ---- Ereignisse zwischen den Teilen ----
export function createBus() {
  const all = new Map();
  return {
    on(name, fn) { if (!all.has(name)) all.set(name, new Set()); all.get(name).add(fn); return () => all.get(name)?.delete(fn); },
    emit(name, data = {}) { for (const fn of [...all.get(name) ?? []]) { try { fn(data); } catch (e) { console.error('Farbchaos', name, e); } } },
    clear() { all.clear(); },
  };
}

// ---- Richtung: yaw 0 schaut nach -z, positiv dreht nach links (wie die Three.js-Kamera), pitch positiv = nach oben ----
export const aim = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
export const anglesTo = (from, to) => { const x = to[0] - from[0], y = to[1] - from[1], z = to[2] - from[2]; return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) }; };

// ---- Fester Zufall: gleiche Kennung, gleiche Zahl bei allen Mitspielern ----
export function chance(text, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// ---- Rampen: Höhe der Oberfläche ----
export function rampHeight(r, x, z) {
  if (x < r.min[0] || x > r.max[0] || z < r.min[1] || z > r.max[1]) return -Infinity;
  const i = r.axis === 'x' ? 0 : 1, k = ((i ? z : x) - r.min[i]) / (r.max[i] - r.min[i]);
  return r.from + (r.to - r.from) * k;
}
export function rampNormal(r) {
  const i = r.axis === 'x' ? 0 : 1, s = (r.to - r.from) / (r.max[i] - r.min[i]), l = Math.hypot(1, s);
  return i ? [0, 1 / l, -s / l] : [-s / l, 1 / l, 0];
}

// ---- Strecke gegen die Arena. Liefert den ersten Treffer oder null ----
// Treffer: { k: 0..1 auf der Strecke, p, n, face, axis, bounds: [u0, u1, v0, v1], kind }
// face: '<Teil>:<Achse><+|->', Teil = Nummer der Kiste, 'raum' oder 'r<Nummer der Rampe>'. u und v sind die beiden anderen Achsen in Reihenfolge x, y, z.
const ROOM = a => [[-a.half.x, a.half.x], [0, a.height], [-a.half.z, a.half.z]];
const others = axis => axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1];
export function castArena(arena, a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  let best = null;
  const take = (k, axis, sign, part, bounds, kind, n) => {
    if (k < 0 || k > 1 || (best && k >= best.k)) return;
    const p = [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
    best = { k, p, n: n ?? [0, 1, 2].map(i => i === axis ? sign : 0), face: `${part}:${'xyz'[axis]}${sign > 0 ? '+' : '-'}`, axis, bounds, kind };
  };
  // Raum von innen
  const room = ROOM(arena);
  for (let i = 0; i < 3; i++) {
    if (!d[i]) continue;
    const up = d[i] > 0, k = (room[i][up ? 1 : 0] - a[i]) / d[i], [u, v] = others(i);
    take(Math.max(0, k), i, up ? -1 : 1, 'raum', [...room[u], ...room[v]], i === 1 ? (up ? 'decke' : 'boden') : 'wand');
  }
  arena.boxes.forEach((q, no) => {
    let near = -Infinity, far = Infinity, axis = 0, sign = 1;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (a[i] <= q.min[i] || a[i] >= q.max[i]) return; continue; }
      let k0 = (q.min[i] - a[i]) / d[i], k1 = (q.max[i] - a[i]) / d[i];
      const s = d[i] > 0 ? -1 : 1;
      if (k0 > k1) [k0, k1] = [k1, k0];
      if (k0 > near) { near = k0; axis = i; sign = s; }
      far = Math.min(far, k1);
    }
    if (near >= far || near < 0) return;
    const [u, v] = others(axis);
    take(near, axis, sign, no, [q.min[u], q.max[u], q.min[v], q.max[v]], q.kind);
  });
  (arena.ramps ?? []).forEach((r, no) => {
    const over = k => a[1] + d[1] * k - rampHeight(r, a[0] + d[0] * k, a[2] + d[2] * k);
    const n = Math.max(2, Math.ceil(Math.hypot(...d) / 0.12));
    let last = 0;
    if (over(0) <= 0) return;
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      if (over(k) > 0) { last = k; continue; }
      let lo = last, hi = k;
      for (let j = 0; j < 14; j++) { const m = (lo + hi) / 2; if (over(m) > 0) lo = m; else hi = m; }
      const x = a[0] + d[0] * lo, z = a[2] + d[2] * lo, bounds = [r.min[0], r.max[0], r.min[1], r.max[1]];
      if (Number.isFinite(over(lo)) && over(lo) < 0.05) take(lo, 1, 1, 'r' + no, bounds, r.kind ?? 'rampe', rampNormal(r));
      else { // seitlich getroffen
        const gaps = [[x - r.min[0], 0, -1], [r.max[0] - x, 0, 1], [z - r.min[1], 2, -1], [r.max[1] - z, 2, 1]].sort((p, q) => Math.abs(p[0]) - Math.abs(q[0]))[0], top = Math.max(r.from, r.to);
        take(lo, gaps[1], gaps[2], 'r' + no, gaps[1] ? [r.min[0], r.max[0], 0, top] : [0, top, r.min[1], r.max[1]], r.kind ?? 'rampe');
      }
      return;
    }
  });
  return best;
}
export const canSee = (arena, a, b) => !castArena(arena, a, b);

// ---- Flugbahn: für alle gleich, darum kennt jeder den Einschlag schon beim Schuss ----
export const ballAt = (o, d, t) => [o[0] + d[0] * R.ball * t, o[1] + d[1] * R.ball * t - R.ballGravity * t * t / 2, o[2] + d[2] * R.ball * t];
export function traceShot(arena, o, d) { // liefert castArena-Treffer mit t (Sekunden bis zum Einschlag) oder null
  const dt = 1 / 60;
  let a = o;
  for (let t = dt; t <= R.ballLife + 1e-9; t += dt) {
    const b = ballAt(o, d, t), hit = castArena(arena, a, b);
    if (hit) return { ...hit, t: t - dt + dt * hit.k };
    a = b;
  }
  return null;
}
// Berührt die Strecke a-b einen Spieler mit den Füßen bei feet = [x, y, z]? Liefert k (0..1) oder -1
export function hitsBody(a, b, feet, radius = 0.46) {
  let best = -1, near = radius;
  for (let i = 0; i <= 8; i++) {
    const k = i / 8, x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, z = a[2] + (b[2] - a[2]) * k;
    const cy = Math.max(feet[1] + 0.35, Math.min(feet[1] + R.height - 0.3, y)), d = Math.hypot(x - feet[0], y - cy, z - feet[2]);
    if (d < near) { near = d; best = k; }
  }
  return best;
}

// ---- Farbfläche: Raster aus Feldern von R.cell auf allen erreichbaren Flächen (ohne Decke) ----
const inside = (arena, p) => p[1] < 0 || arena.boxes.some(q => p.every((c, i) => c > q.min[i] && c < q.max[i])) || (arena.ramps ?? []).some(r => p[1] < rampHeight(r, p[0], p[2]));
export function paintField(arena) {
  const cells = new Set(), C = R.cell;
  const add = (face, axis, at, sign, [u0, u1, v0, v1], y) => {
    const [u, v] = others(axis);
    for (let i = Math.floor(u0 / C); i * C < u1; i++) for (let j = Math.floor(v0 / C); j * C < v1; j++) {
      const cu = (i + 0.5) * C, cv = (j + 0.5) * C, p = [0, 0, 0];
      if (cu <= u0 || cu >= u1 || cv <= v0 || cv >= v1) continue;
      p[axis] = (y ? y(cu, cv) : at) + sign * 0.03; p[u] = cu; p[v] = cv;
      if (Math.abs(p[0]) > arena.half.x || Math.abs(p[2]) > arena.half.z || p[1] > arena.height || inside(arena, p)) continue;
      cells.add(`${face}:${i}:${j}`);
    }
  };
  const room = ROOM(arena);
  add('raum:y+', 1, 0, 1, [...room[0], ...room[2]]);
  for (const i of [0, 2]) for (const s of [-1, 1]) { const [u, v] = others(i); add(`raum:${'xyz'[i]}${s > 0 ? '-' : '+'}`, i, room[i][s > 0 ? 1 : 0], -s, [...room[u], ...room[v]]); }
  arena.boxes.forEach((q, no) => {
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const [u, v] = others(i); add(`${no}:${'xyz'[i]}${s > 0 ? '+' : '-'}`, i, s > 0 ? q.max[i] : q.min[i], s, [q.min[u], q.max[u], q.min[v], q.max[v]]); }
  });
  (arena.ramps ?? []).forEach((r, no) => add(`r${no}:y+`, 1, 0, 1, [r.min[0], r.max[0], r.min[1], r.max[1]], (x, z) => rampHeight(r, x, z)));
  return cells;
}
// Welche Felder färbt ein Einschlag (Treffer aus castArena/traceShot)?
export function cellsAt(cells, hit, radius = R.splat) {
  const out = [], C = R.cell, [u, v] = others(hit.axis), pu = hit.p[u], pv = hit.p[v];
  for (let i = Math.floor((pu - radius) / C); i * C < pu + radius; i++) for (let j = Math.floor((pv - radius) / C); j * C < pv + radius; j++) {
    const key = `${hit.face}:${i}:${j}`;
    if (Math.hypot((i + 0.5) * C - pu, (j + 0.5) * C - pv) <= radius && cells.has(key)) out.push(key);
  }
  return out;
}
