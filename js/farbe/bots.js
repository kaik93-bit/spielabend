// Keller-Farbchaos: Computer-Gegner. Läuft nur beim Gastgeber, im selben Takt wie die Simulation, ohne Bild und Ton.
// Laufen dürfen sie nur mit moveBody, sehen nur, was nicht verdeckt ist, und schießen echte Kugeln mit Flugzeit.
import { R, aim, anglesTo, canSee, traceShot, rampHeight } from './basis.js';
import { moveBody, freeSpot } from './koerper.js';

// Stärke: Reaktionszeit (ms), Zielfehler (rad), Drehtempo (rad/s), Vorhalt, Lauftempo, Pause zwischen Salven (ms), Ausweichen
const LEVELS = {
  leicht: { react: 800, miss: 0.1, turn: 3.6, lead: 0.5, speed: 0.72, rest: 1250, dodge: 0.25 },
  normal: { react: 520, miss: 0.062, turn: 5.5, lead: 0.8, speed: 0.86, rest: 850, dodge: 0.55 },
  schwer: { react: 280, miss: 0.032, turn: 9, lead: 1, speed: 1, rest: 420, dodge: 0.9 },
};
// Charaktere: Wunschabstand (m), Salve, Rückzug unter hp, Lust auf Dash, Sprung und Färben, Verweilen am Ziel (ms)
const KINDS = [
  { name: 'draufgaenger', near: 3, far: 7, burst: [4, 7], flee: 25, dash: 0.9, jump: 0.35, paint: 0.35, stay: [0, 400], miss: 1.15, rest: 0.8, sight: 40 },
  { name: 'schuetze', near: 10, far: 20, burst: [1, 3], flee: 55, dash: 0.3, jump: 0.05, paint: 0.3, stay: [1200, 2800], miss: 0.6, rest: 1, sight: 40 },
  { name: 'maler', near: 5, far: 11, burst: [3, 5], flee: 40, dash: 0.5, jump: 0.5, paint: 1, stay: [300, 1100], miss: 1.1, rest: 1.1, sight: 11 },
];
const REACH = 8.5; // so weit dürfen verbundene Laufpunkte auseinanderliegen
const rand = (a, b) => a + Math.random() * (b - a);
const wrap = v => Math.atan2(Math.sin(v), Math.cos(v));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const bell = () => (Math.random() + Math.random() + Math.random()) * 2 / 3 - 1; // etwa Glocke, -1 bis 1

// ---- Wegenetz: einmal je Arena. Verbunden ist, was ein Körper wirklich geradeaus ablaufen kann. ----
const nets = new WeakMap();
function standOn(arena, x, z) {
  let y = 0;
  for (const b of arena.boxes) if (b.max[1] < arena.height - R.height && x > b.min[0] - R.radius && x < b.max[0] + R.radius && z > b.min[2] - R.radius && z < b.max[2] + R.radius) y = Math.max(y, b.max[1]);
  for (const r of arena.ramps ?? []) y = Math.max(y, rampHeight(r, x, z));
  return y;
}
function walk(arena, from, to) {
  const far = Math.hypot(to[0] - from.x, to[1] - from.z), body = { pos: { ...from }, vel: { x: 0, y: 0, z: 0 }, onGround: true, dashLeft: 0, dashDir: { x: 0, z: 0 } };
  const wish = { x: (to[0] - from.x) / (far || 1), z: (to[1] - from.z) / (far || 1), jump: false };
  for (let t = far / R.speed + 0.25; t > 0; t -= 1 / 20) {
    moveBody(arena, body, wish, 1 / 20);
    if (Math.hypot(to[0] - body.pos.x, to[1] - body.pos.z) < 0.5) return true;
  }
  return false;
}
function network(arena) {
  let net = nets.get(arena);
  if (net) return net;
  const flat = { ...arena, ramps: [] }, spots = arena.nodes.map(([x, z]) => ({ x, y: standOn(arena, x, z), z }));
  const links = spots.map(() => []), seen = spots.map(() => new Uint8Array(spots.length));
  spots.forEach((a, i) => spots.forEach((b, j) => {
    if (i === j) return;
    if (i < j) seen[i][j] = seen[j][i] = +canSee(arena, [a.x, a.y + R.eye, a.z], [b.x, b.y + R.eye, b.z]);
    const far = Math.hypot(a.x - b.x, a.z - b.z);
    if (far > REACH || (Math.abs(a.y - b.y) < 0.1 && !canSee(flat, [a.x, a.y + R.step + 0.05, a.z], [b.x, b.y + R.step + 0.05, b.z]))) return;
    if (walk(arena, a, [b.x, b.z])) links[i].push([j, far]);
  }));
  nets.set(arena, net = { spots, links, seen });
  return net;
}
function route(net, from, to, bad) {
  const n = net.spots.length, cost = new Float64Array(n).fill(Infinity), prev = new Int16Array(n).fill(-1), done = new Uint8Array(n);
  cost[from] = 0;
  for (;;) {
    let at = -1;
    for (let i = 0; i < n; i++) if (!done[i] && cost[i] < Infinity && (at < 0 || cost[i] < cost[at])) at = i;
    if (at < 0) return null;
    if (at === to) break;
    done[at] = 1;
    for (const [j, far] of net.links[at]) {
      const c = cost[at] + far + (bad.get(at * n + j) ?? 0);
      if (c < cost[j]) { cost[j] = c; prev[j] = at; }
    }
  }
  const path = [];
  for (let i = to; i >= 0; i = prev[i]) path.unshift(i);
  return path;
}

// m ist der Spieler aus js/games/farbe.js: Der Bot schreibt pos, vel, yaw, pitch, ground und dash direkt hinein.
export function createBots(arena) {
  const all = new Map();
  let made = 0;

  function reset(b, now = 0) {
    Object.assign(b, {
      path: [], goal: -1, stay: 0, target: null, sawAt: 0, readyAt: 0, lost: null, foe: null, foeAt: -1e9, look: 0, left: 0, nextShot: 0, ammo: R.mag, side: Math.random() < 0.5 ? -1 : 1, sideAt: 0,
      errY: 0, errP: 0, errAt: 0, spot: null, paintAt: 0, dashAt: now + rand(500, 3000), jumpAt: now + rand(500, 3000), checkAt: now + 700, checkX: b.m.pos.x, checkZ: b.m.pos.z, fleeEnd: -1e9, shiftAt: now + 4000, shiftEnd: 0, free: 0, freeX: 0, freeZ: 0, moved: 0, flee: false, bad: new Map(),
    });
    b.body.onGround = true;
    b.body.dashLeft = 0;
  }

  // ---- Laufen ----
  function nearest(net, m) {
    const list = net.spots.map((s, i) => [Math.hypot(s.x - m.pos.x, s.z - m.pos.z), i]).sort((a, b) => a[0] - b[0]);
    for (const [far, i] of list.slice(0, 8)) if (far < 0.6 || walk(arena, m.pos, [net.spots[i].x, net.spots[i].z])) return i;
    return list[0][1];
  }
  function go(b, net, to) {
    const from = nearest(net, b.m);
    b.path = route(net, from, to, b.bad) ?? [from];
    b.goal = to;
  }
  function choose(b, net, world) { // nächstes Ziel zum Umherlaufen
    const m = b.m, spots = net.spots, far = i => Math.hypot(spots[i].x - m.pos.x, spots[i].z - m.pos.z);
    const foes = world.list().filter(o => o !== m && world.fair(o));
    let best = 0, top = -Infinity;
    // Der Draufgänger hört, wo etwas los ist, der Schütze sucht Abstand mit langer Sicht, der Maler neue Ecken
    const prey = foes.length ? foes[Math.floor(Math.random() * foes.length)] : null;
    for (let i = 0; i < spots.length; i++) {
      if (!net.links[i].length || far(i) < 2) continue;
      let v = rand(0, 6) - Math.abs(far(i) - 8) * 0.25;
      if (prey) {
        const d = Math.hypot(spots[i].x - prey.pos.x, spots[i].z - prey.pos.z);
        if (b.kind.name === 'draufgaenger') v -= d * 0.8;
        else if (b.kind.name === 'schuetze') v -= Math.abs(d - 13) * 0.5;
        else v -= d * 0.1;
      }
      if (b.kind.name === 'schuetze') v += net.seen[i].reduce((a, c) => a + c, 0) / spots.length * 8;
      if (b.kind.name === 'maler') v += rand(0, 8);
      if (v > top) { top = v; best = i; }
    }
    go(b, net, best);
  }
  function hide(b, net, from) { // Deckung: vom Gegner aus nicht zu sehen
    const m = b.m, eye = [from.pos.x, from.pos.y + R.eye, from.pos.z];
    let best = -1, top = -Infinity;
    net.spots.forEach((s, i) => {
      const own = Math.hypot(s.x - m.pos.x, s.z - m.pos.z), foe = Math.hypot(s.x - from.pos.x, s.z - from.pos.z);
      if (own > 13 || !net.links[i].length) return;
      const v = foe * 0.6 - own + rand(0, 2);
      if (v > top && !canSee(arena, eye, [s.x, s.y + 1, s.z])) { top = v; best = i; }
    });
    if (best >= 0) go(b, net, best);
    return best >= 0;
  }

  // ---- Sehen ----
  function sees(m, o, wide) {
    const x = o.pos.x - m.pos.x, z = o.pos.z - m.pos.z;
    if (!wide && Math.hypot(x, z) > 4 && Math.abs(wrap(Math.atan2(-x, -z) - m.yaw)) > 1.5) return false;
    const eye = [m.pos.x, m.pos.y + R.eye, m.pos.z];
    return canSee(arena, eye, [o.pos.x, o.pos.y + 1, o.pos.z]) || canSee(arena, eye, [o.pos.x, o.pos.y + 1.5, o.pos.z]);
  }
  function watch(b, world) {
    const m = b.m, now = world.now;
    let best = null, top = Infinity;
    for (const o of world.list()) {
      if (o === m || !world.fair(o)) continue;
      const d = Math.hypot(o.pos.x - m.pos.x, o.pos.z - m.pos.z);
      if (d > b.kind.sight && o !== b.foe) continue;
      let crowd = 0; // nicht alle auf denselben
      for (const c of all.values()) if (c !== b && c.target === o) crowd++;
      const v = d + crowd * 7 - (o === b.target ? 3 : 0) - (o === b.foe && now - b.foeAt < 3000 ? 5 : 0);
      if (v < top && sees(m, o, o === b.target || (o === b.foe && now - b.foeAt < 1500))) { top = v; best = o; }
    }
    if (best !== b.target) {
      if (b.target && !best) b.lost = { x: b.target.pos.x, z: b.target.pos.z };
      b.target = best;
      if (best) { b.readyAt = now + b.level.react * rand(0.8, 1.35); b.errAt = 0; b.left = 0; b.spot = null; }
    }
  }

  // ---- Schießen ----
  const muzzle = (m, d) => [m.pos.x + d[0] * 0.4, m.pos.y + R.eye - 0.1 + d[1] * 0.4, m.pos.z + d[2] * 0.4];
  function fire(b, world, yaw, pitch) {
    const m = b.m, d = aim(yaw, pitch), o = muzzle(m, d);
    if (world.now < b.nextShot || !canSee(arena, [m.pos.x, m.pos.y + R.eye, m.pos.z], o)) return false;
    b.nextShot = world.now + R.fireMs;
    if (--b.ammo <= 0) { b.ammo = R.mag; b.nextShot = world.now + R.reloadMs; }
    world.shoot(m, o, d);
    return true;
  }
  function face(b, yaw, pitch, dt) { // dreht mit begrenztem Tempo, liefert den Restfehler
    const m = b.m, max = b.level.turn * dt, y = wrap(yaw - m.yaw), p = pitch - m.pitch;
    m.yaw = wrap(m.yaw + clamp(y, -max, max));
    m.pitch = clamp(m.pitch + clamp(p, -max, max), -1.4, 1.4);
    return Math.abs(wrap(yaw - m.yaw)) + Math.abs(pitch - m.pitch);
  }
  function fight(b, world, dt) {
    const m = b.m, o = b.target, now = world.now, L = b.level;
    if (now > b.errAt) { // der Fehler wandert, damit auch gute Schützen mal danebenliegen
      const k = L.miss * b.kind.miss * (1 + Math.min(1, Math.hypot(o.vel.x, o.vel.z) / R.speed) * 0.5);
      b.errY = bell() * 1.8 * k; b.errP = bell() * 1.2 * k;
      b.errAt = now + rand(250, 550);
    }
    const from = [m.pos.x, m.pos.y + R.eye - 0.1, m.pos.z], far = Math.hypot(o.pos.x - from[0], o.pos.z - from[2]), t = far / R.ball;
    const at = [o.pos.x + o.vel.x * t * L.lead, o.pos.y + 1 + R.ballGravity * t * t / 2, o.pos.z + o.vel.z * t * L.lead];
    const a = anglesTo(from, at), off = face(b, a.yaw + b.errY, a.pitch + b.errP, dt);
    if (now < b.readyAt || off > 0.12) return;
    if (b.left <= 0) b.left = Math.round(rand(...b.kind.burst));
    if (fire(b, world, m.yaw + bell() * R.spread, m.pitch + bell() * R.spread) && --b.left <= 0) b.nextShot = Math.max(b.nextShot, now + L.rest * b.kind.rest * rand(0.7, 1.4));
  }
  function paint(b, world, dt, heading) {
    const m = b.m, now = world.now;
    if (!b.spot && now > b.paintAt) {
      b.paintAt = now + rand(180, 320) / b.kind.paint;
      const yaw = (b.kind.name === 'maler' ? m.yaw + rand(-1.8, 1.8) : heading + rand(-0.9, 0.9)), pitch = rand(-0.75, 0.3), d = aim(yaw, pitch), hit = traceShot(arena, muzzle(m, d), d);
      if (hit && Math.hypot(hit.p[0] - m.pos.x, hit.p[2] - m.pos.z) > 1 && world.gain(m.id, hit) >= 4) b.spot = { yaw, pitch, n: 1 + Math.round(Math.random() * 2 * b.kind.paint), end: now + 1200 };
    }
    if (!b.spot) { face(b, heading, -0.08, dt * 0.6); return; }
    if (now > b.spot.end) { b.spot = null; return; }
    if (face(b, b.spot.yaw, b.spot.pitch, dt) < 0.08 && fire(b, world, m.yaw, m.pitch)) {
      b.spot.yaw += rand(-0.2, 0.2); b.spot.pitch += rand(-0.1, 0.1);
      if (--b.spot.n <= 0) b.spot = null;
    }
  }

  // ---- Ein Schritt ----
  function step(b, net, world, dt) {
    const m = b.m, now = world.now, K = b.kind, wish = { x: 0, z: 0, jump: false };
    if (now > b.look) { b.look = now + 120; watch(b, world); }
    if (b.target && !world.fair(b.target)) b.target = null;
    const danger = b.target ?? (now - b.foeAt < 2500 ? b.foe : null);
    if (!b.flee && m.hp <= K.flee && danger && now > b.fleeEnd + 5000) { b.flee = true; b.fleeEnd = now + 5500; if (!hide(b, net, danger)) choose(b, net, world); }
    else if (b.flee && (m.hp > K.flee + 25 || now > b.fleeEnd)) { b.flee = false; b.goal = -1; b.stay = 0; }

    // Kämpft er zu lange an derselben Stelle, wechselt er im Laufen die Deckung. In die Enge getrieben wehrt er sich.
    const battle = b.target && (!b.flee || !b.path.length);
    if (!battle) b.shiftAt = now + rand(2500, 6000);
    else if (now > b.shiftAt) { b.shiftAt = now + rand(5000, 9000); b.shiftEnd = now + 2500; choose(b, net, world); }
    if (battle && (now > b.shiftEnd || !b.path.length)) {
      const x = b.target.pos.x - m.pos.x, z = b.target.pos.z - m.pos.z, far = Math.hypot(x, z) || 1;
      if (now > b.sideAt) { b.side = -b.side; b.sideAt = now + rand(450, 1500); }
      const push = far > K.far ? 1 : far < K.near ? -0.9 : 0;
      const hold = K.name === 'schuetze' && now - b.foeAt > 1500 ? 0.25 : 0.55 + b.level.dodge * 0.45;
      wish.x = x / far * push - z / far * b.side * hold;
      wish.z = z / far * push + x / far * b.side * hold;
      b.path = [];
      b.goal = -1;
      b.stay = 0;
    } else {
      if (!b.path.length && now >= b.stay) {
        if (b.goal >= 0 && !b.flee) { b.goal = -1; b.stay = now + rand(...K.stay); }
        else if (b.lost && !b.flee && K.name !== 'maler') { // dort nachsehen, wo der Gegner zuletzt war
          let best = 0;
          net.spots.forEach((s, i) => { if (net.links[i].length && Math.hypot(s.x - b.lost.x, s.z - b.lost.z) < Math.hypot(net.spots[best].x - b.lost.x, net.spots[best].z - b.lost.z)) best = i; });
          b.lost = null;
          go(b, net, best);
        } else if (!b.flee) choose(b, net, world);
      }
      while (b.path.length && Math.hypot(net.spots[b.path[0]].x - m.pos.x, net.spots[b.path[0]].z - m.pos.z) < 0.5) b.from = b.path.shift();
      if (b.path.length) {
        const s = net.spots[b.path[0]], x = s.x - m.pos.x, z = s.z - m.pos.z, far = Math.hypot(x, z) || 1;
        wish.x = x / far; wish.z = z / far;
      }
    }

    // Steckt er fest? Kurz seitlich heraus und einen anderen Weg nehmen
    if (now > b.checkAt) {
      const gone = Math.hypot(m.pos.x - b.checkX, m.pos.z - b.checkZ);
      if (b.moved > 0.45 && gone < 0.5) {
        if (battle) { b.side = -b.side; b.sideAt = now + 900; }
        else if (b.path.length) { b.bad.set((b.from ?? b.path[0]) * net.spots.length + b.path[0], 30); b.path = []; b.goal = -1; b.stay = 0; }
        const a = Math.random() * Math.PI * 2;
        b.free = now + 450; b.freeX = Math.cos(a); b.freeZ = Math.sin(a);
        wish.jump = true;
      }
      Object.assign(b, { checkAt: now + 700, checkX: m.pos.x, checkZ: m.pos.z, moved: 0 });
    }
    if (now < b.free) { wish.x = b.freeX; wish.z = b.freeZ; }
    const len = Math.hypot(wish.x, wish.z), slow = b.level.speed / Math.max(1, len);
    if (len > 0.3) b.moved += dt;
    wish.x *= slow; wish.z *= slow;

    // Springen und Dash: im Kampf zum Ausweichen, sonst selten
    const hot = battle || b.flee || now - b.foeAt < 700;
    if (now > b.jumpAt) { b.jumpAt = now + rand(1800, 5200); if (len > 0.3 && Math.random() < K.jump * (hot ? 1 : 0.3)) wish.jump = true; }
    if (now > b.dashAt) {
      b.dashAt = now + R.dashWait * rand(1.1, 2.4);
      if (len > 0.3 && Math.random() < K.dash * b.level.dodge * (hot ? 1.2 : 0.15)) {
        const x = wish.x / (len * slow), z = wish.z / (len * slow), reach = R.dash * R.dashMs / 1000;
        if (freeSpot(arena, m.pos.x + x * reach, m.pos.y, m.pos.z + z * reach)) { b.body.dashDir = { x, z }; b.body.dashLeft = R.dashMs / 1000; }
      }
    }
    moveBody(arena, b.body, wish, dt);
    m.ground = b.body.onGround;
    m.dash = b.body.dashLeft > 0;

    if (b.target) fight(b, world, dt);
    else if (now - b.foeAt < 1200 && b.foe && world.fair(b.foe)) { const a = anglesTo([m.pos.x, 0, m.pos.z], [b.foe.pos.x, 0, b.foe.pos.z]); face(b, a.yaw, 0, dt); } // Wer schießt da?
    else paint(b, world, dt, len > 0.3 ? Math.atan2(-wish.x, -wish.z) : m.yaw);
  }

  return {
    add(m, level) {
      const b = { m, kind: KINDS[made++ % KINDS.length], level: LEVELS[level] ?? LEVELS.normal, body: { pos: m.pos, vel: m.vel, onGround: true, dashLeft: 0, dashDir: { x: 0, z: 0 } } };
      all.set(m.id, b);
      reset(b);
      network(arena); // rechnet etwa eine Zehntelsekunde, darum schon vor dem Start
    },
    remove(id) { all.delete(id); },
    spawn(id) { const b = all.get(id); if (b) reset(b, b.at ?? 0); },
    hurt(id, by) { const b = all.get(id); if (b) { b.foe = by; b.foeAt = b.at ?? 0; b.sideAt = Math.min(b.sideAt, (b.at ?? 0) + 200); b.dashAt = Math.min(b.dashAt, (b.at ?? 0) + rand(100, 900)); } },
    kind: id => all.get(id)?.kind.name,
    // world = { now, list(), fair(m), shoot(m, o, d), gain(id, hit) }
    update(dt, world) {
      if (!all.size) return;
      const net = network(arena);
      for (const b of all.values()) {
        b.at = world.now;
        if (!b.m.alive || b.m.away) continue;
        step(b, net, world, dt);
      }
    },
  };
}
