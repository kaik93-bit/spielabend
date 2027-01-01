// Keller-Farbchaos: bringt den Stand des Gastgebers (view und Netzereignisse) nach app.game und auf den bus und meldet die eigenen Taten zurück.
// Fremde Spieler laufen rund 110 ms hinterher, damit zwischen zwei Schnappschüssen geglättet werden kann.
import { R, PALETTE, traceShot } from './basis.js';

const DELAY = 110, AHEAD = 120;       // Puffer und längstes Weiterrechnen in ms
const JUMP = 3.2;                     // größere Sprünge zwischen zwei Schnappschüssen werden gesetzt statt geglättet
const STILL = 400;                    // wer steht, meldet sich seltener
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000, r4 = v => Math.round(v * 1e4) / 1e4;
const paint = no => PALETTE[no]?.[1] ?? '#f4f6ff';
const wrap = v => Math.atan2(Math.sin(v), Math.cos(v));

export function createSync(app, view, send, ui) {
  const { game, bus, arena } = app, ways = new Map(), offs = []; // ways: Schnappschüsse je Spieler
  if (!(game.players instanceof Map)) game.players = new Map();
  let last = view, started = false, drift = null, ends = 0, goEnds = 0, active = false, wait = 0, quiet = 0, sent = '', dead = false;

  const me = () => game.players.get(game.me);
  const place = (p, a) => { p.pos.x = a[0]; p.pos.y = a[1]; p.pos.z = a[2]; };

  // ---- Stand übernehmen ----
  function fill(v) {
    last = v;
    const now = performance.now();
    game.phase = v.phase; game.me = v.me; game.watch = !!v.watch; game.solo = !!v.solo;
    game.paused = !!v.paused; game.total = v.total; game.painted = v.painted; game.ready = v.ready;
    ends = now + (!v.paused && ui?.left ? ui.left() : v.left);
    goEnds = v.go ? ends : 0;
    clock(now);
    const seen = new Set();
    for (const q of v.players) {
      seen.add(q.id);
      let p = game.players.get(q.id);
      if (!p) {
        p = { id: q.id, name: '', fig: null, color: '', colorNo: 0, bot: q.bot, me: q.id === v.me, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: q.y, pitch: 0, onGround: true, dashing: false };
        place(p, q.p);
        game.players.set(q.id, p);
      }
      const who = ui?.who?.(q.id);
      p.name = who?.name ?? ui?.name?.(q.id) ?? 'Jemand';
      p.fig = who?.fig ?? null;
      p.colorNo = q.no; p.color = paint(q.no);
      p.hp = q.hp; p.alive = q.alive; p.away = q.away; p.protect = q.protect;
      p.score = q.score; p.hits = q.hits; p.kos = q.kos; p.deaths = q.deaths; p.area = q.area; p.bonus = q.bonus;
      // Vor dem Start gibt es keine Schnappschüsse
      if (v.phase === 'bereit') { p.yaw = p.me ? p.yaw : q.y; if (!p.me) place(p, q.p); }
    }
    for (const id of game.players.keys()) if (!seen.has(id)) { game.players.delete(id); ways.delete(id); }
  }
  function clock(now) {
    game.left = game.paused ? last.left : Math.max(0, ends - now);
    game.go = goEnds ? Math.max(0, goEnds - now) : null; // Restzeit beim Anzählen in ms, sonst null
  }
  function appear(p, pos, yaw) {
    place(p, pos);
    p.vel.x = p.vel.y = p.vel.z = 0;
    p.yaw = yaw; p.pitch = 0; p.onGround = true; p.dashing = false;
    ways.delete(p.id);
    sent = '';
  }
  function take(v) {
    const was = game.phase, first = !started, held = game.paused;
    fill(v);
    started = true;
    if (first || was !== v.phase) bus.emit('phase', { phase: v.phase, first });
    if (first) {
      const p = me(), q = v.players.find(o => o.id === v.me);
      if (p?.alive) { appear(p, q.p, q.y); bus.emit('spawn', { id: p.id, pos: q.p, yaw: q.y, me: true }); }
      // Neu geladen, aber beim Gastgeber noch im Spiel: erst wieder „Spielen“ drücken
      if (!active && p && v.ready.includes(v.me) && !v.paused && !p.away && v.phase !== 'ende') send({ a: 'pause', on: true });
    }
    // Nach der Pause des Raums: wer die Maus noch nicht wieder gefangen hat, bleibt solange unsichtbar
    else if (held && !v.paused && !active && v.phase === 'spiel' && me() && !me().away) send({ a: 'pause', on: true });
    if (v.phase === 'ende' && (first || was !== 'ende')) {
      const list = [...game.players.values()].sort((a, b) => b.score - a.score || b.kos - a.kos || b.area - a.area);
      bus.emit('end', { list, winner: list[0]?.id, mine: !!list[0]?.me });
    }
  }

  // ---- Ereignisse vom Gastgeber ----
  const EV = {
    farbe(e) {
      const now = performance.now(), gap = now - e.t;
      // Laufzeit der Leitung langsam nachführen, bei Pausen und Aussetzern neu setzen
      drift = drift === null || Math.abs(gap - drift) > 400 ? gap : drift + (gap - drift) * (gap < drift ? 0.25 : 0.04);
      for (const [id, x, y, z, yaw, pitch, f, hp] of e.p) {
        const p = game.players.get(id);
        if (!p) continue;
        p.hp = hp; p.alive = !!(f & 1); p.away = !!(f & 2); p.protect = !!(f & 4);
        if (p.me) continue;
        if (f & 16 && !p.dashing) bus.emit('dash', { id, me: false, pos: [x, y, z] });
        p.onGround = !!(f & 8); p.dashing = !!(f & 16);
        let w = ways.get(id);
        if (!w) ways.set(id, w = []);
        const old = w.at(-1);
        if (old && (e.t <= old.t || Math.hypot(x - old.x, z - old.z) > JUMP)) w.length = 0;
        w.push({ t: e.t, x, y, z, yaw, pitch });
        if (w.length > 12) w.shift();
      }
    },
    'farbe-shot'(e) { bus.emit('shot', { id: e.i, by: e.b, o: e.o, d: e.d, color: game.players.get(e.b)?.color ?? paint(-1), mine: false }); },
    'farbe-hit'(e) {
      const by = game.players.get(e.b), to = game.players.get(e.t);
      if (by) { by.hits++; by.score = e.n; }
      if (to) to.hp = e.h;
      bus.emit('hit', { shot: e.s, by: e.b, to: e.t, p: e.p, hp: e.h, color: by?.color ?? paint(-1), mine: e.b === game.me, me: e.t === game.me });
    },
    'farbe-ko'(e) {
      const by = game.players.get(e.b), to = game.players.get(e.t);
      if (by) by.kos++;
      if (to) { to.deaths++; to.alive = false; to.hp = 0; }
      bus.emit('ko', { by: e.b, to: e.t, mine: e.b === game.me, me: e.t === game.me });
    },
    'farbe-spawn'(e) {
      const p = game.players.get(e.i);
      if (!p) return;
      appear(p, e.p, e.y);
      p.alive = true; p.away = false; p.protect = true; p.hp = R.hp;
      bus.emit('spawn', { id: e.i, pos: e.p, yaw: e.y, me: p.me });
    },
    'farbe-back'(e) { // der Gastgeber hat die eigene Position nicht angenommen
      const p = me();
      if (!p) return;
      appear(p, e.p, e.y);
      bus.emit('spawn', { id: p.id, pos: e.p, yaw: e.y, me: true, back: true });
    },
    'farbe-splats'(e) {
      const list = [];
      for (const [id, no, ox, oy, oz, dx, dy, dz] of e.l) { const hit = traceShot(arena, [ox, oy, oz], [dx, dy, dz]); if (hit) list.push({ hit, color: paint(no), id }); }
      bus.emit('splats', { list });
    },
  };

  // ---- Eigene Taten melden ----
  function play(on) {
    if (on === active || game.watch || game.phase === 'ende') return;
    active = on;
    send(on ? game.phase === 'bereit' ? { a: 'ready' } : { a: 'pause', on: false } : { a: 'pause', on: true });
  }
  const on = (name, fn) => offs.push(bus.on(name, fn));
  on('ui:play', () => play(true));
  on('ui:pause', () => play(false));
  on('lock', e => play(!!e.on));
  on('ui:color', e => { if (game.phase === 'bereit' && !game.watch) send({ a: 'color', no: e.no }); });
  on('shot', e => {
    if (!e.mine) return;
    report(); // erst der Ort, dann der Schuss, sonst passt der Ursprung beim Gastgeber nicht
    send({ a: 'shot', n: +e.id.slice(e.id.lastIndexOf(':') + 1), o: e.o.map(r3), d: e.d.map(r4) });
  });
  on('claim', e => send({ a: 'hit', s: e.shot, to: e.to, p: e.p.map(r3) }));

  function report() {
    const p = me();
    if (!p || game.phase !== 'spiel' || game.paused || game.watch || !p.alive || p.away) return;
    const m = { a: 'pos', p: [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z)], v: [r2(p.vel.x), r2(p.vel.y), r2(p.vel.z)], y: r2(wrap(p.yaw)), q: r2(p.pitch), g: +!!p.onGround, s: +!!p.dashing };
    const text = JSON.stringify(m), now = performance.now();
    if (text === sent && now - quiet < STILL) return;
    sent = text; quiet = now; wait = 0;
    send(m);
  }

  function glide(p, w, t) {
    let i = w.length - 1;
    while (i > 0 && w[i - 1].t >= t) i--;
    const b = w[i], a = w[i - 1];
    if (!a) { place3(p, b.x, b.y, b.z); p.vel.x = p.vel.y = p.vel.z = 0; p.yaw = b.yaw; p.pitch = b.pitch; return; }
    const span = b.t - a.t, over = t > b.t, k = over ? 1 + Math.min(AHEAD, t - b.t) / span : Math.max(0, (t - a.t) / span), turn = Math.min(1, k), halt = t - b.t > AHEAD ? 0 : 1000 / span;
    // Höhe nicht weiterrechnen, sonst sinkt jemand in den Boden
    place3(p, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * turn, a.z + (b.z - a.z) * k);
    p.vel.x = (b.x - a.x) * halt; p.vel.y = (b.y - a.y) * halt; p.vel.z = (b.z - a.z) * halt;
    p.yaw = wrap(a.yaw + wrap(b.yaw - a.yaw) * turn);
    p.pitch = a.pitch + (b.pitch - a.pitch) * turn;
  }
  function place3(p, x, y, z) { p.pos.x = x; p.pos.y = y; p.pos.z = z; }

  fill(view); // damit die anderen Teile beim Aufbau schon alle Spieler finden
  send({ a: 'sync' });

  return {
    take,
    event(ev) { if (!dead && Object.hasOwn(EV, ev?.k)) EV[ev.k](ev); },
    update(dt) {
      const now = performance.now();
      clock(now);
      if (game.paused) return;
      for (const p of game.players.values()) {
        const w = !p.me && ways.get(p.id);
        if (w?.length) glide(p, w, now - drift - DELAY);
      }
      wait += dt * 1000;
      if (wait >= R.sendMs) { wait %= R.sendMs; report(); }
    },
    dispose() { dead = true; offs.forEach(off => off()); ways.clear(); },
  };
}
