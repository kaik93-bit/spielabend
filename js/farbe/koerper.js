// Körperbewegung in der Arena: aufrechte Säule (R.radius, R.height) gegen Kisten, Rampen, Wände und Decke.
// Reine Rechnung, läuft in der Anzeige, bei den Bots des Gastgebers und im Node-Test.
import { R, rampHeight } from './basis.js';

const EPS = 1e-5;
const AIR_STEP = 0.12;   // so knapp darf man im Sprung eine Kante verfehlen
const MAX_PART = 1 / 60; // größere Zeitschritte werden geteilt, damit nichts durch Wände rutscht

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// Ragt der Kreis um (x, z) in das Rechteck?
const touches = (x, z, x0, x1, z0, z1) => {
  const dx = x - clamp(x, x0, x1), dz = z - clamp(z, z0, z1), r = R.radius - EPS;
  return dx * dx + dz * dz < r * r;
};
const onBox = (q, x, z) => touches(x, z, q.min[0], q.max[0], q.min[2], q.max[2]);
// Rampe: Oberfläche am nächsten Punkt der Grundfläche, -Infinity ohne Berührung
const rampTop = (r, x, z) => touches(x, z, r.min[0], r.max[0], r.min[1], r.max[1])
  ? rampHeight(r, clamp(x, r.min[0], r.max[0]), clamp(z, r.min[1], r.max[1])) : -Infinity;

// Niedrigste Decke über einem Körper, dessen Kopf bei head ist
function ceiling(arena, x, z, head) {
  let c = arena.height;
  for (const q of arena.boxes) if (q.min[1] >= head - EPS && q.min[1] < c && onBox(q, x, z)) c = q.min[1];
  return c;
}

// Höchste Standfläche unter (oder auf) der Höhe y
function floorBelow(arena, x, z, y) {
  let f = 0;
  for (const q of arena.boxes) if (q.max[1] > f && q.max[1] <= y + EPS && onBox(q, x, z)) f = q.max[1];
  for (const r of arena.ramps ?? []) { const t = rampTop(r, x, z); if (t > f && t <= y + EPS) f = t; }
  return f;
}

// Passt ein Körper mit den Füßen bei (x, y, z) hierhin?
export function freeSpot(arena, x, y, z) {
  const hx = arena.half.x - R.radius + EPS, hz = arena.half.z - R.radius + EPS;
  if (!(Math.abs(x) <= hx && Math.abs(z) <= hz && y >= -EPS && y + R.height <= arena.height + EPS)) return false;
  for (const q of arena.boxes) if (q.max[1] > y + EPS && q.min[1] < y + R.height - EPS && onBox(q, x, z)) return false;
  for (const r of arena.ramps ?? []) if (rampTop(r, x, z) > y + EPS) return false;
  return true;
}

// Kann man von y aus auf die Höhe top steigen?
const steps = (arena, x, z, y, top, limit) => top <= y + limit && top + R.height <= ceiling(arena, x, z, y + R.height) + EPS;

// Aus einem Rechteck herausschieben und die Geschwindigkeit in die Wand hinein streichen
function pushOut(p, v, x0, x1, z0, z1) {
  let nx = p.x - clamp(p.x, x0, x1), nz = p.z - clamp(p.z, z0, z1), d = Math.hypot(nx, nz), by;
  if (d >= R.radius - EPS) return false;
  if (d > 1e-9) { nx /= d; nz /= d; by = R.radius - d; }
  else { // Mitte liegt im Rechteck: zur nächsten Seite
    const a = p.x - x0, b = x1 - p.x, c = p.z - z0, e = z1 - p.z, m = Math.min(a, b, c, e);
    nx = m === a ? -1 : m === b ? 1 : 0; nz = nx ? 0 : m === c ? -1 : 1; by = m + R.radius;
  }
  p.x += nx * by; p.z += nz * by;
  const into = v.x * nx + v.z * nz;
  if (into < 0) { v.x -= into * nx; v.z -= into * nz; }
  return true;
}

// Waagrecht bewegen und an allem entlanggleiten
function slide(arena, p, v, h, limit) {
  const ox = p.x, oz = p.z, hx = arena.half.x - R.radius, hz = arena.half.z - R.radius;
  p.x += v.x * h; p.z += v.z * h;
  for (let pass = 0; pass < 5; pass++) {
    let hit = false;
    if (Math.abs(p.x) > hx) { p.x = clamp(p.x, -hx, hx); v.x = 0; hit = true; }
    if (Math.abs(p.z) > hz) { p.z = clamp(p.z, -hz, hz); v.z = 0; hit = true; }
    for (const q of arena.boxes) {
      if (q.max[1] <= p.y + EPS || q.min[1] >= p.y + R.height - EPS || !onBox(q, p.x, p.z)) continue;
      if (steps(arena, p.x, p.z, p.y, q.max[1], limit)) continue;
      if (pushOut(p, v, q.min[0], q.max[0], q.min[2], q.max[2])) hit = true;
    }
    for (const r of arena.ramps ?? []) {
      const top = rampTop(r, p.x, p.z);
      if (top <= p.y + EPS || steps(arena, p.x, p.z, p.y, top, limit)) continue;
      if (pushOut(p, v, r.min[0], r.max[0], r.min[1], r.max[1])) hit = true;
    }
    if (!hit) return;
  }
  p.x = ox; p.z = oz; // zu eng: lieber stehen bleiben als in etwas stecken
}

// Stufe hinauf: höchste erreichbare Kante, auf der man jetzt steht
function stepUp(arena, p, limit) {
  let up = p.y;
  for (const q of arena.boxes) if (q.max[1] > up && onBox(q, p.x, p.z) && steps(arena, p.x, p.z, p.y, q.max[1], limit)) up = q.max[1];
  for (const r of arena.ramps ?? []) { const t = rampTop(r, p.x, p.z); if (t > up && steps(arena, p.x, p.z, p.y, t, limit)) up = t; }
  if (up === p.y || !freeSpot(arena, p.x, up, p.z)) return false;
  p.y = up;
  return true;
}

// Falls doch einmal etwas feststeckt (z. B. in eine Kiste gesetzt): sanft zum nächsten freien Platz
function unstick(arena, body, dt) {
  const p = body.pos;
  for (let d = 0.05; d < 12; d += 0.05) {
    for (let i = -1; i < 16; i++) {
      const a = i * Math.PI / 8;
      const x = i < 0 ? p.x : p.x + Math.cos(a) * d, y = i < 0 ? p.y + d : Math.max(0, p.y), z = i < 0 ? p.z : p.z + Math.sin(a) * d;
      if (!freeSpot(arena, x, y, z)) continue;
      const dist = Math.hypot(x - p.x, y - p.y, z - p.z), k = dist > 6 * dt ? 6 * dt / dist : 1;
      p.x += (x - p.x) * k; p.y += (y - p.y) * k; p.z += (z - p.z) * k;
      body.vel.x = body.vel.y = body.vel.z = 0;
      return;
    }
  }
}

// wish = { x, z (Weltrichtung, Länge ≤ 1), jump }. Verändert body, liefert { landed, jumped }
export function moveBody(arena, body, wish, dt) {
  const p = body.pos, v = body.vel, out = { landed: 0, jumped: false };
  if (!(dt > 0)) return out;
  if (!freeSpot(arena, p.x, p.y, p.z)) { unstick(arena, body, dt); return out; }
  let wx = +wish.x || 0, wz = +wish.z || 0;
  const len = Math.hypot(wx, wz);
  if (len > 1) { wx /= len; wz /= len; }
  if (wish.jump && body.onGround) { v.y = R.jump; body.onGround = false; out.jumped = true; }

  const parts = Math.max(1, Math.ceil(dt / MAX_PART - 1e-6)), h = dt / parts;
  for (let n = 0; n < parts; n++) {
    if (body.dashLeft > 0) {
      v.x = body.dashDir.x * R.dash; v.z = body.dashDir.z * R.dash;
      body.dashLeft = Math.max(0, body.dashLeft - h);
    } else {
      const fast = Math.hypot(v.x, v.z) > R.speed + 0.01;
      // Am Boden: beschleunigen und bremsen. In der Luft ohne Eingabe bleibt der Schwung.
      const a = body.onGround ? R.accel : len > 0.01 || fast ? R.air : R.air * 0.15;
      const dx = wx * R.speed - v.x, dz = wz * R.speed - v.z, d = Math.hypot(dx, dz), k = d > a * h ? a * h / d : 1;
      v.x += dx * k; v.z += dz * k;
    }

    const limit = body.onGround ? R.step : AIR_STEP;
    slide(arena, p, v, h, limit);
    if (stepUp(arena, p, limit) && !body.onGround && v.y <= 0) { out.landed = Math.max(out.landed, -v.y); v.y = 0; body.onGround = true; }

    if (body.onGround) { // am Boden kleben: Rampen und Stufen abwärts ohne Hüpfen
      v.y = 0;
      const f = floorBelow(arena, p.x, p.z, p.y);
      if (p.y - f <= R.step) p.y = f; else body.onGround = false;
      continue;
    }
    v.y -= R.gravity * h;
    const ny = p.y + v.y * h;
    if (v.y > 0) {
      const top = ceiling(arena, p.x, p.z, p.y + R.height) - R.height;
      if (ny > top) { p.y = Math.max(p.y, top); v.y = 0; } else p.y = ny;
    } else {
      const f = floorBelow(arena, p.x, p.z, p.y);
      if (ny <= f) { p.y = f; out.landed = Math.max(out.landed, -v.y); v.y = 0; body.onGround = true; } else p.y = ny;
    }
  }
  return out;
}
