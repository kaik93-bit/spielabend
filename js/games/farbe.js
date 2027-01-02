// Keller-Farbchaos: Paintball in Ego-Sicht, jeder gegen jeden. Hier läuft nur der Teil des Gastgebers.
// Regeln: js/farbe/basis.js, Computer-Gegner: js/farbe/bots.js, Anzeige: js/farbe/spiel.js, Schnittstelle: docs/farbe.md
import { html, put, $ } from '../util.js';
import { R, PALETTE, traceShot, ballAt, hitsBody, paintField, cellsAt, canSee } from '../farbe/basis.js';
import { ARENA } from '../farbe/arena.js';
import { createBots } from '../farbe/bots.js';

const COUNT = 3000;                       // Anzählen vor dem Start in ms
const KEEP = 500;                         // so viele Kleckse bekommt ein Späteinsteiger
const TRAIL = 500;                        // so lange zurück gilt ein Treffer noch (Leitung und Glättung)
const LATE = 700, EARLY = 250;            // Spielraum für Treffermeldungen in ms
const PAINT_WAIT = 200;                   // erst dann färben, damit eine Treffermeldung noch ankommt
const PACE = R.speed * 1.3;               // Dauertempo samt Dash in m/s
const LEAP = R.speed * 0.8 + R.dash * R.dashMs / 1000; // Vorrat, wenn die Leitung stockt
const BURST = 5;                          // so viele Schüsse dürfen auf einmal ankommen
const MAG_RATE = R.mag / (R.mag * R.fireMs + R.reloadMs) * 1.05, MAG_ROOM = 12; // Dauertakt samt Nachladen
const BODY = 1.1;                         // Abstand Kugel zu Körpermitte bei gemeldeten Treffern in m

const vec = (a, max) => Array.isArray(a) && a.length === 3 && a.every(v => Number.isFinite(v) && Math.abs(v) <= max);
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000, r4 = v => Math.round(v * 1e4) / 1e4;
const turn = v => Math.atan2(Math.sin(v), Math.cos(v));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const arr = p => [p.x, p.y, p.z];
let field = null; // Raster der Farbfläche, für alle Runden gleich

function create(ctx, settings) {
  const total = (settings.time ?? R.round / 1000) * 1000;
  const cells = field ??= paintField(ARENA);
  const top = Math.max(0, ...ARENA.boxes.map(b => b.max[1]).filter(h => h < ARENA.height - R.height), ...(ARENA.ramps ?? []).flatMap(r => [r.from, r.to]));
  const men = new Map(), shots = new Map(), owner = new Map(), count = new Map();
  const bots = createBots(ARENA);
  let phase = 'bereit', go = false, frozen = false, splats = [];
  let ends = 0, off = 0, stopped = 0, last = 0, shown = 0, serial = 0;

  // Spielzeit in ms; steht still, solange das Spiel angehalten ist
  const jetzt = ctx.now ?? Date.now; // steht in der Pause des Raums still
  const start = jetzt();
  const clock = () => (frozen ? stopped : jetzt()) - start - off;
  let now = 0;
  const here = () => ctx.online().map(id => men.get(id)).filter(Boolean);
  const humans = () => here().filter(m => !m.bot);
  const area = id => Math.round((count.get(id) ?? 0) / cells.size * 1000) / 10;
  const fair = m => m.alive && !m.away;

  // ---- Spieler ----
  function color(id) {
    const used = new Set(here().filter(m => m.id !== id).map(m => m.color)), ever = new Set([...men.values()].filter(m => m.id !== id).map(m => m.color));
    const all = PALETTE.map((_, i) => i);
    return all.find(i => !ever.has(i)) ?? all.find(i => !used.has(i)) ?? 0;
  }
  function join(id) {
    let m = men.get(id);
    if (m) { if (here().some(o => o !== m && o.color === m.color)) m.color = color(id); return; }
    const bot = ctx.isBot(id);
    m = {
      id, bot, color: color(id), pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, ground: true, dash: false,
      hp: R.hp, alive: true, away: false, ready: bot, paused: false, protect: 0, back: 0, hurt: -Infinity, trail: [],
      score: 0, hits: 0, kos: 0, deaths: 0, bonus: 0, seen: now, room: 0, bad: null, burst: BURST, mag: MAG_ROOM, shotAt: now, asked: -Infinity, wished: -Infinity,
    };
    men.set(id, m);
    if (bot) bots.add(m, settings.level);
    place(m);
    if (phase === 'spiel' && !bot) m.away = true; // steigt mit „Spielen“ ein
    else if (phase === 'spiel') tell(m);
  }
  // Startplatz weit weg von allen, die gerade spielen
  function place(m) {
    const others = here().filter(o => o !== m && fair(o));
    const spots = ARENA.spawns.map(s => [Math.min(99, ...others.map(o => Math.hypot(o.pos.x - s[0], o.pos.z - s[1]))), s]);
    const best = Math.max(...spots.map(s => s[0])), good = spots.filter(s => s[0] >= best * 0.85);
    const [x, z, yaw] = good[Math.floor(Math.random() * good.length)][1];
    Object.assign(m.pos, { x, y: 0, z });
    Object.assign(m.vel, { x: 0, y: 0, z: 0 });
    Object.assign(m, { yaw, pitch: 0, ground: true, dash: false, hp: R.hp, alive: true, away: false, protect: now + R.protect, hurt: -Infinity, seen: now, room: 2, bad: null, trail: [] });
    if (m.bot) bots.spawn(m.id);
  }
  const tell = m => ctx.emit({ k: 'farbe-spawn', i: m.id, p: arr(m.pos).map(r2), y: r2(m.yaw) });
  function enter(m) { place(m); tell(m); }

  // Wer pausiert? Ist nur ein Mensch da, steht das ganze Spiel, sonst ist nur er weg.
  function settle() {
    const men = humans(), stop = phase === 'spiel' && men.length === 1 && men[0].paused;
    if (stop && !frozen) {
      stopped = jetzt();
      frozen = true;
      ctx.phase(0, () => {});
    } else if (!stop && frozen) {
      off += jetzt() - stopped;
      frozen = false;
      now = clock();
      last = now;
      if (phase === 'spiel') ctx.phase(Math.max(1, ends - now), finish);
    }
    now = clock();
    if (phase !== 'spiel') return;
    for (const m of men) {
      if ((m.paused || !m.ready) && !frozen && !m.away) {
        m.away = true;
        m.back = Math.max(m.alive ? 0 : m.back, now + R.respawn); // Pause ist keine Abkürzung zum Wiedereinstieg
      } else if (m.away && m.ready && !m.paused) {
        m.away = false;
        m.alive = false;
        if (now >= m.back) enter(m);
      }
    }
  }

  // ---- Phasen ----
  function limit(ms, fn) { ends = now + ms; ctx.phase(ms, fn); }
  // Allein wartet das Spiel ohne Uhr, bis man „Spielen“ drückt. Mit anderen läuft die Zeit.
  let hurry = false;
  function open() {
    hurry = humans().length > 1;
    if (hurry) return limit(R.ready, countdown);
    ends = now;
    ctx.phase(0, () => {});
  }
  function check() { // alle Menschen bereit?
    if (phase !== 'bereit') return;
    const all = humans();
    if (!go && all.length && all.every(m => m.ready)) countdown();
    else if (go && all.length === 1 && !all[0].ready) { go = false; open(); }
    else if (!go && hurry !== humans().length > 1) open();
  }
  function countdown() { now = clock(); go = true; limit(COUNT, begin); }
  function begin() {
    now = last = shown = clock();
    phase = 'spiel';
    go = false;
    const all = here();
    all.forEach(m => { m.alive = false; });
    all.forEach(enter);
    limit(total, finish);
    settle();
  }
  function finish() {
    now = clock();
    land(true);
    phase = 'ende';
    for (const m of here()) {
      m.bonus = Math.round((count.get(m.id) ?? 0) / cells.size * 100 * R.areaPoints);
      score(m, m.bonus);
    }
    limit(R.end, () => ctx.finish());
  }
  function score(m, n) { if (n) { m.score += n; ctx.score(m.id, n); } }

  // ---- Kugeln und Farbe ----
  function shoot(m, o, d, n) {
    const id = `${m.id}:${n}`, hit = traceShot(ARENA, o, d);
    shots.set(id, { id, by: m, o, d, hit, at: now, done: 0, used: false, inked: false });
    m.protect = 0;
    ctx.emit({ k: 'farbe-shot', i: id, b: m.id, o, d }, m.id);
  }
  function ink(s) {
    s.inked = true;
    if (!s.hit) return;
    const id = s.by.id;
    for (const key of cellsAt(cells, s.hit)) {
      const old = owner.get(key);
      if (old === id) continue;
      if (old) count.set(old, count.get(old) - 1);
      owner.set(key, id);
      count.set(id, (count.get(id) ?? 0) + 1);
    }
    splats.push([s.id, s.by.color, ...s.o, ...s.d]);
    if (splats.length > KEEP * 2) splats = splats.slice(-KEEP);
  }
  function land(all = false) {
    for (const s of shots.values()) {
      const over = now - s.at - (s.hit?.t ?? R.ballLife) * 1000;
      if (!s.used && !s.inked && over >= (all ? 0 : PAINT_WAIT)) ink(s);
      if (over > LATE) shots.delete(s.id);
    }
  }
  function strike(s, to, p) {
    const by = s.by;
    s.used = true;
    to.hp = Math.max(0, to.hp - R.damage);
    to.hurt = now;
    by.hits++;
    score(by, R.hitPoints);
    if (!to.hp) { by.kos++; score(by, R.koPoints); }
    ctx.emit({ k: 'farbe-hit', s: s.id, b: by.id, t: to.id, p: p.map(r2), h: Math.round(to.hp), n: by.score });
    if (to.hp) { if (to.bot) bots.hurt(to.id, by); return; }
    to.alive = false;
    to.deaths++;
    to.back = now + R.respawn;
    ctx.emit({ k: 'farbe-ko', b: by.id, t: to.id });
  }
  // Kugeln der Computer-Gegner rechnet der Gastgeber selbst
  function fly() {
    for (const s of shots.values()) {
      if (!s.by.bot || s.used) continue;
      const end = Math.min((now - s.at) / 1000, s.hit?.t ?? R.ballLife);
      while (s.done < end && !s.used) {
        const next = Math.min(end, s.done + 1 / 30), a = ballAt(s.o, s.d, s.done), b = ballAt(s.o, s.d, next);
        s.done = next;
        for (const m of here()) {
          if (m === s.by || !fair(m) || now < m.protect) continue;
          const k = hitsBody(a, b, arr(m.pos));
          if (k >= 0) { strike(s, m, a.map((v, i) => v + (b[i] - v) * k)); break; }
        }
      }
    }
  }

  // ---- Nachrichten der Spieler ----
  const blocked = p => ARENA.boxes.some(b => p.every((v, i) => v > b.min[i] + 0.02 && v < b.max[i] - 0.02));
  const busy = m => phase === 'spiel' && !frozen && fair(m);
  const ACT = {
    pos(m, e) {
      if (!busy(m) || !vec(e.p, 100) || !vec(e.v, 100) || !Number.isFinite(e.y) || !Number.isFinite(e.q)) return;
      const [x, y, z] = e.p, edge = 0.05;
      m.room = Math.min(LEAP, m.room + (now - m.seen) / 1000 * PACE);
      m.seen = now;
      const far = Math.hypot(x - m.pos.x, z - m.pos.z);
      if (far > m.room || Math.abs(x) > ARENA.half.x + edge || Math.abs(z) > ARENA.half.z + edge || y < -edge || y > top + 1.8 || blocked([x, y + 0.5, z])) {
        // Bleibt jemand am falschen Ort, holt ihn der Gastgeber zurück
        m.bad ??= now;
        if (now - m.bad > LATE) { m.bad = now; ctx.to(m.id, { k: 'farbe-back', p: arr(m.pos).map(r2), y: r2(m.yaw) }); }
        return;
      }
      m.room -= far;
      m.bad = null;
      Object.assign(m.pos, { x, y: Math.max(0, y), z });
      const fast = Math.min(1, R.dash / (Math.hypot(e.v[0], e.v[2]) || 1));
      Object.assign(m.vel, { x: e.v[0] * fast, y: clamp(e.v[1], -20, R.jump), z: e.v[2] * fast });
      m.yaw = turn(e.y);
      m.pitch = clamp(e.q, -1.56, 1.56);
      m.ground = !!e.g;
      m.dash = !!e.s;
    },
    shot(m, e) {
      if (!busy(m) || !Number.isInteger(e.n) || e.n < 0 || e.n > 1e9 || shots.has(`${m.id}:${e.n}`) || !vec(e.o, 100) || !vec(e.d, 2)) return;
      const len = Math.hypot(...e.d);
      if (len < 0.5 || len > 1.5) return;
      const gone = now - m.shotAt;
      m.shotAt = now;
      m.burst = Math.min(BURST, m.burst + gone / R.fireMs * 1.05);
      m.mag = Math.min(MAG_ROOM, m.mag + gone * MAG_RATE);
      if (m.burst < 1 || m.mag < 1) return;
      const o = e.o.map(r3), eye = [m.pos.x, m.pos.y + R.eye, m.pos.z];
      if (Math.hypot(...o.map((v, i) => v - eye[i])) > 1.7 || Math.abs(o[0]) > ARENA.half.x || Math.abs(o[2]) > ARENA.half.z || blocked(o)) return;
      // Nicht durch die Wand; beim Laufen um die Ecke hinkt die gemeldete Position etwas nach
      if (!canSee(ARENA, eye, o) && !canSee(ARENA, [eye[0] + m.vel.x * 0.1, eye[1], eye[2] + m.vel.z * 0.1], o)) return;
      m.burst--;
      m.mag--;
      shoot(m, o, e.d.map(v => r4(v / len)), e.n);
    },
    hit(m, e) {
      if (phase !== 'spiel' || frozen || typeof e.s !== 'string' || typeof e.to !== 'string' || !vec(e.p, 100)) return;
      const s = shots.get(e.s), to = men.get(e.to);
      if (!s || s.by !== m || s.used || !to || to === m || !ctx.isOnline(to.id) || !fair(to) || now < to.protect) return;
      // Wo auf der Bahn liegt der gemeldete Ort?
      const life = s.hit?.t ?? R.ballLife;
      let near = 0.6, at = -1;
      for (let t = 0; t <= life + 0.01; t += 1 / 90) {
        const q = ballAt(s.o, s.d, Math.min(t, life)), d = Math.hypot(q[0] - e.p[0], q[1] - e.p[1], q[2] - e.p[2]);
        if (d < near) { near = d; at = Math.min(t, life); }
      }
      if (at < 0 || now < s.at + at * 1000 - EARLY || now > s.at + at * 1000 + LATE) return;
      const q = ballAt(s.o, s.d, at);
      if (![arr(to.pos), ...to.trail.filter(h => now - h.t <= TRAIL).map(h => h.p)].some(f => hitsBody(q, q, f, BODY) >= 0)) return;
      strike(s, to, q);
    },
    ready(m) {
      m.ready = true;
      m.paused = false;
      settle(); check();
      ctx.update();
    },
    pause(m, e) {
      if (typeof e.on !== 'boolean' || phase === 'ende') return;
      if (!e.on) return ACT.ready(m);
      if (phase === 'bereit') m.ready = false; else m.paused = true;
      settle(); check();
      ctx.update();
    },
    color(m, e) {
      if (phase !== 'bereit' || !Number.isInteger(e.no) || !PALETTE[e.no] || here().some(o => o !== m && !o.bot && o.color === e.no) || now - m.wished < 150) return;
      m.wished = now;
      const bot = here().find(o => o.bot && o.color === e.no);
      if (bot) bot.color = m.color; // Computer-Gegner tauschen gern
      m.color = e.no;
      ctx.update();
    },
  };
  const asked = new Map();
  function sync(pid) {
    if (Date.now() - (asked.get(pid) ?? -Infinity) < 2000) return;
    asked.set(pid, Date.now());
    const list = splats.slice(-KEEP);
    for (let i = 0; i < list.length; i += 100) ctx.to(pid, { k: 'farbe-splats', l: list.slice(i, i + 100) });
  }

  // ---- Takt ----
  const world = {
    get now() { return now; },
    list: here, fair: m => fair(m) && now >= m.protect,
    shoot(m, o, d) { shoot(m, o.map(r3), d.map(r4), ++serial); },
    gain: (id, hit) => cellsAt(cells, hit).filter(key => owner.get(key) !== id).length, // so viele Felder brächte ein Klecks
  };
  function tick() {
    if (phase !== 'spiel' || frozen) return;
    now = clock();
    const dt = clamp((now - last) / 1000, 0, 0.25), all = here(); // im Hintergrund-Tab laufen Zeitgeber seltener
    last = now;
    for (const m of all) {
      if (m.away) continue;
      if (!m.alive) { if (now >= m.back) enter(m); continue; }
      if (m.hp < R.hp && now - m.hurt > R.healWait) m.hp = Math.min(R.hp, m.hp + R.heal * dt);
    }
    bots.update(dt, world);
    fly();
    land();
    for (const m of all) {
      if (!fair(m)) continue;
      m.trail.push({ t: now, p: arr(m.pos) });
      while (now - m.trail[0].t > TRAIL) m.trail.shift();
    }
    ctx.emit({ k: 'farbe', t: Math.round(now), p: all.map(m => [m.id, r2(m.pos.x), r2(m.pos.y), r2(m.pos.z), r2(m.yaw), r2(m.pitch), flags(m), Math.round(m.hp)]) });
    if (now - shown >= 1000) { shown = now; ctx.update(); }
  }
  const flags = m => +m.alive | m.away << 1 | (now < m.protect) << 2 | m.ground << 3 | m.dash << 4;

  ctx.online().forEach(join);
  open();
  check();
  ctx.every(R.sendMs, tick);

  return {
    act(pid, m) {
      if (!m || typeof m !== 'object') return;
      if (m.a === 'sync') return sync(pid); // auch Zuschauer dürfen die Kleckse abholen
      const p = men.get(pid);
      if (!p || p.bot || typeof m.a !== 'string' || !Object.hasOwn(ACT, m.a) || !ctx.isOnline(pid)) return;
      now = clock();
      ACT[m.a](p, m);
    },
    changed() {
      now = clock();
      ctx.online().forEach(join);
      for (const m of men.values()) if (m.bot && !ctx.isOnline(m.id)) { bots.remove(m.id); men.delete(m.id); }
      settle(); check();
    },
    view(pid) {
      const all = here(), t = clock();
      return {
        key: 'raum', phase, watch: !all.some(m => m.id === pid), me: pid, go, paused: frozen, solo: all.filter(m => !m.bot).length < 2,
        left: Math.round(Math.max(0, ends - t)), total: phase === 'spiel' ? total : phase === 'ende' ? R.end : go ? COUNT : R.ready,
        painted: Math.round(owner.size / cells.size * 1000) / 10, ready: all.filter(m => m.ready).map(m => m.id),
        players: all.map(m => ({
          id: m.id, no: m.color, bot: m.bot, p: arr(m.pos).map(r2), y: r2(m.yaw), hp: Math.round(m.hp), alive: m.alive, away: m.away, protect: t < m.protect,
          score: m.score, hits: m.hits, kos: m.kos, deaths: m.deaths, area: area(m.id), bonus: m.bonus,
        })),
      };
    },
  };
}

// Die 3D-Technik ist groß und wird erst geladen, wenn wirklich jemand spielt
function mount(el, v, send, ui) {
  let game = null, last = v, dead = false;
  const early = [];
  put(el, html`<div class="farbe farbe-wait"><div role="status"><h2>Die Arena wird aufgebaut</h2><p>Einen Moment, Farbe und Blaster kommen gleich.</p></div></div>`);
  import('../farbe/spiel.js').then(async ({ start }) => {
    const root = $('.farbe', el);
    const g = await start(root, last, send, ui);
    if (dead) return g.close?.();
    root.classList.remove('farbe-wait');
    game = g;
    game.update(last);
    early.splice(0).forEach(e => game.event(e));
  }).catch(e => {
    console.error(e);
    if (dead) return;
    dead = true;
    put(el, html`<div class="farbe farbe-wait"><div><h2>3D klappt hier nicht</h2><p role="alert">${e.message === 'webgl' ? 'Dein Browser kann gerade kein 3D anzeigen. Schalte in den Browser-Einstellungen die Hardwarebeschleunigung ein.' : 'Das Spiel konnte nicht geladen werden. Prüfe dein Internet und lade die Seite neu.'}</p></div></div>`);
  });
  return {
    resume() { if (last.phase === 'spiel') game?.app.controls.lock(); }, // im Klick auf „Weiterspielen“ gleich die Maus fangen
    update(v) { last = v; game?.update(v); },
    // Positionen und Schüsse von vor dem Laden sind veraltet, die Kleckse holt sich der Abgleich
    event(e) {
      if (typeof e?.k !== 'string' || !e.k.startsWith('farbe')) return;
      if (game) game.event(e); else if (!dead && early.length < 50 && e.k !== 'farbe' && e.k !== 'farbe-shot') early.push(e);
    },
    close() { dead = true; game?.close?.(); game = null; },
  };
}

export default {
  id: 'farbe', name: 'Keller-Farbchaos', group: 'selfmade', color: 5, min: 2,
  loose: true, // nach einer Übergabe darf gerechnete Bewegung in der letzten Stelle abweichen
  fit: true, fold: 'zu',
  open: true, // wer später kommt, steigt sofort ein
  unit: 'Punkte',
  desc: 'Paintball im Keller: Triff die anderen und färbe alles in deiner Farbe.',
  how: `Jeder gegen jeden. Ein Treffer bringt ${R.hitPoints} Punkte, Ausschalten noch einmal ${R.koPoints}. Am Ende zählt jedes Prozent Fläche in deiner Farbe ${R.areaPoints} Punkte. Laufen mit WASD, zielen und schießen mit der Maus, springen mit der Leertaste, Dash mit Shift. Allein? Hol dir Computer-Gegner dazu.`,
  steps: [['blitz', 'Treffen', `${R.hitPoints} Punkte je Treffer`], ['pinsel', 'Färben', 'Jede Fläche zählt am Ende'], ['krone', 'Gewinnen', 'Meiste Punkte nach Ablauf']],
  settings: [
    { key: 'time', label: 'Rundenzeit', options: [[60, '60 s'], [90, '90 s'], [180, '3 min']], def: 90 },
    { key: 'level', label: 'Computer-Gegner', options: [['leicht', 'Leicht'], ['normal', 'Normal'], ['schwer', 'Schwer']], def: 'normal' },
  ],
  marks: v => Object.fromEntries(v.players.map(p => [p.id, [`${Math.round(p.area)} %`, 'got']])),
  create, mount,
};
