// Steuerung und Ego-Kamera: Maus, Tastatur, Touch. Bewegt den eigenen Spieler und setzt die Kamera.
import { R } from './basis.js';
import { moveBody } from './koerper.js';

const SENS_KEY = 'kellerkinder-farbe-maus';
const PITCH = 1.5, BUFFER = 0.12, COYOTE = 0.1, STRIDE = 2.1;
const KEYS = { KeyW: 'vor', ArrowUp: 'vor', KeyS: 'rueck', ArrowDown: 'rueck', KeyA: 'links', ArrowLeft: 'links', KeyD: 'rechts', ArrowRight: 'rechts' };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const typing = el => !!el?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false])');
const dialogOpen = () => !!document.querySelector('dialog[open]');

const CSS = `
.farbe-pad{position:absolute;inset:0;z-index:1;pointer-events:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.farbe-pad[hidden]{display:none}
.farbe-pad>*{position:absolute;pointer-events:auto;touch-action:none}
.farbe-zone{left:0;bottom:0;width:45%;height:70%}
.farbe-ziel{right:0;top:0;width:55%;height:100%}
.farbe-stick{left:calc(20px + env(safe-area-inset-left));bottom:calc(36px + env(safe-area-inset-bottom));width:112px;height:112px;border-radius:50%;background:color-mix(in srgb,var(--panel) 50%,transparent);border:2px solid var(--glass-2);pointer-events:none!important}
.farbe-stick i{position:absolute;left:30px;top:30px;width:48px;height:48px;border-radius:50%;background:color-mix(in srgb,var(--text) 65%,transparent)}
.farbe-tb{display:grid;place-items:center;width:60px;height:60px;margin:0;padding:0;border:0;border-radius:50%;background:color-mix(in srgb,var(--raise-2) 72%,transparent);color:var(--text);font:700 12px/1 var(--display)}
.farbe-tb.on{background:var(--lamp);color:var(--ink)}
.farbe-tb.leer{opacity:.45}
.farbe-tb.farbe-feuer{right:calc(12px + env(safe-area-inset-right));bottom:calc(72px + env(safe-area-inset-bottom));width:80px;height:80px;background:color-mix(in srgb,var(--sofa) 85%,transparent);color:var(--ink);font-size:14px}
.farbe-tb.farbe-sprung{right:calc(104px + env(safe-area-inset-right));bottom:calc(16px + env(safe-area-inset-bottom))}
.farbe-tb.farbe-schub{right:calc(104px + env(safe-area-inset-right));bottom:calc(88px + env(safe-area-inset-bottom))}
.farbe-tb.farbe-laden{right:calc(24px + env(safe-area-inset-right));bottom:calc(8px + env(safe-area-inset-bottom));width:56px;height:56px}
`;

export function createControls(app) {
  const { game, bus, canvas, camera, arena, root } = app;
  const touch = matchMedia('(pointer: coarse)').matches;
  game.input ||= { x: 0, z: 0, fire: false, reload: false };

  const body = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, onGround: true, dashLeft: 0, dashDir: { x: 0, z: -1 } };
  const wish = { x: 0, z: 0, jump: false };
  const held = new Set();
  let yaw = 0, pitch = 0, placed = false;
  let mouseFire = false, fireTap = false, reloadTap = false, jumpBuffer = 0, coyote = 0, dashWait = 0, dashTap = false, walked = 0;
  // Kamera
  let bobTime = 0, bobAmount = 0, stepOff = 0, dip = 0, dipLeft = 0, roll = 0, kick = 0, dead = 0, orbit = 0;
  let baseFov = camera.fov, setFov = camera.fov;

  let sens = 1;
  try { const s = parseFloat(localStorage.getItem(SENS_KEY)); if (s > 0) sens = clamp(s, 0.2, 3); } catch {}
  function setSens(k) {
    if (!(+k > 0)) return;
    sens = clamp(+k, 0.2, 3);
    try { localStorage.setItem(SENS_KEY, String(sens)); } catch {}
  }

  const own = () => game.players.get(game.me);
  const blocked = () => typing(document.activeElement) || dialogOpen();
  const canLook = () => game.locked && !game.paused && (game.phase === 'spiel' || game.phase === 'bereit') && !dialogOpen();
  const canMove = () => game.phase === 'spiel' && !game.paused && !game.watch && game.locked && !!own()?.alive && !blocked();

  function look(dx, dy, k) {
    if (!canLook()) return;
    yaw = (yaw - dx * k * sens) % (Math.PI * 2);
    pitch = clamp(pitch - dy * k * sens, -PITCH, PITCH);
  }

  function release() { // alles loslassen, damit nichts hängen bleibt
    held.clear();
    mouseFire = fireTap = reloadTap = dashTap = false;
    jumpBuffer = 0;
    Object.assign(game.input, { x: 0, z: 0, fire: false, reload: false });
    resetTouch();
  }

  function setLocked(on) {
    if (game.locked === on) return;
    game.locked = on;
    if (!on) { release(); body.vel.x = body.vel.z = 0; body.dashLeft = 0; }
    if (ui) ui.hidden = !on;
    bus.emit('lock', { on });
  }

  const failed = () => { if (document.pointerLockElement !== canvas) bus.emit('lock', { on: false, failed: true }); };
  let promised = false; // Browser mit Promise melden Fehler dort, ältere über pointerlockerror
  function request(options) {
    let p;
    try { p = canvas.requestPointerLock(options); } catch { return options ? request() : failed(); }
    promised = !!p?.then;
    p?.then?.(undefined, e => options && e?.name === 'NotSupportedError' ? request() : failed());
  }
  function lock() {
    if (game.watch || dialogOpen()) return;
    document.activeElement?.blur?.(); // sonst drückt die Leertaste den letzten Knopf oder tippt in den Chat
    if (touch) return setLocked(true);
    canvas.focus({ preventScroll: true });
    if (document.pointerLockElement === canvas) return setLocked(true);
    request({ unadjustedMovement: true });
  }
  function unlock() {
    if (!touch && document.pointerLockElement === canvas) document.exitPointerLock();
    else setLocked(false);
  }

  // ---- Tastatur und Maus ----
  const onKeyDown = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (typing(e.target) || dialogOpen()) return;
    if (e.code === 'Escape') { if (game.locked) unlock(); return; }
    const t = e.target, free = t === document.body || t === document.documentElement || t === canvas;
    if ((e.code === 'Space' || e.code.startsWith('Arrow')) && (game.locked || (game.phase === 'spiel' && free && root.isConnected))) e.preventDefault();
    if (!game.locked) return;
    if (KEYS[e.code]) held.add(e.code);
    else if (e.repeat) return;
    else if (e.code === 'Space') jumpBuffer = BUFFER;
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') dashTap = true;
    else if (e.code === 'KeyR') { held.add(e.code); reloadTap = true; }
  };
  const onKeyUp = e => { held.delete(e.code); };
  const onMouseDown = e => {
    if (touch) return;
    if (!game.locked) { if (e.target === canvas && game.phase === 'spiel' && !game.paused) lock(); return; }
    if (e.button === 0) { mouseFire = fireTap = true; e.preventDefault(); }
  };
  const onMouseUp = e => { if (e.button === 0) mouseFire = false; };
  const onMouseMove = e => {
    if (touch || !game.locked) return;
    look(clamp(e.movementX || 0, -500, 500), clamp(e.movementY || 0, -500, 500), 0.0022);
  };
  const onLockChange = () => { if (!touch) setLocked(document.pointerLockElement === canvas); };
  const onLockError = () => { if (!promised) failed(); };
  const onBlur = () => release();
  const onHide = () => { if (document.hidden) { release(); if (game.locked) unlock(); } };
  const onMenu = e => { if (game.locked) e.preventDefault(); };

  const offs = [];
  const listen = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); offs.push(() => el.removeEventListener(type, fn, opt)); };
  listen(window, 'keydown', onKeyDown);
  listen(window, 'keyup', onKeyUp);
  listen(window, 'mouseup', onMouseUp);
  listen(window, 'blur', onBlur);
  listen(document, 'mousedown', onMouseDown);
  listen(document, 'mousemove', onMouseMove);
  listen(document, 'pointerlockchange', onLockChange);
  listen(document, 'pointerlockerror', onLockError);
  listen(document, 'visibilitychange', onHide);
  listen(canvas, 'contextmenu', onMenu);

  // ---- Touch: Stick links, Wischen rechts, Knöpfe (den Pausenknopf stellt das HUD) ----
  let ui = null, style = null, knob = null, stickEl = null, dashButton = null;
  const stick = { id: null, x0: 0, y0: 0, x: 0, z: 0 };
  const fingers = new Map(); // Zeiger -> { art: 'ziel'|'feuer', x, y }
  const buttons = [];
  function resetStick() {
    stick.id = null; stick.x = stick.z = 0;
    if (!stickEl) return;
    stickEl.style.left = stickEl.style.top = stickEl.style.bottom = '';
    knob.style.transform = '';
  }
  function resetTouch() {
    resetStick();
    fingers.clear();
    for (const b of buttons) b.classList.remove('on');
  }
  if (touch) {
    style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    ui = document.createElement('div');
    ui.className = 'farbe-pad'; // nicht farbe-touch: so heißt das HUD auf Touch
    ui.hidden = true;
    const make = (cls, parent = ui, tag = 'div') => { const el = document.createElement(tag); el.className = cls; parent.append(el); return el; };
    const zone = make('farbe-zone'), aimZone = make('farbe-ziel');
    stickEl = make('farbe-stick');
    knob = make('', stickEl, 'i');
    const grab = (el, e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} };
    const ends = (el, fn) => { for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(el, t, fn); };

    listen(zone, 'pointerdown', e => {
      if (stick.id !== null) return;
      grab(zone, e);
      const r = ui.getBoundingClientRect();
      Object.assign(stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, z: 0 });
      Object.assign(stickEl.style, { left: `${e.clientX - r.left - 56}px`, top: `${e.clientY - r.top - 56}px`, bottom: 'auto' });
    });
    listen(zone, 'pointermove', e => {
      if (e.pointerId !== stick.id) return;
      let x = (e.clientX - stick.x0) / 52, z = (e.clientY - stick.y0) / 52;
      const l = Math.hypot(x, z);
      if (l > 1) { x /= l; z /= l; }
      knob.style.transform = `translate(${x * 40}px,${z * 40}px)`;
      stick.x = l < 0.15 ? 0 : x; stick.z = l < 0.15 ? 0 : z;
    });
    ends(zone, e => { if (e.pointerId === stick.id) resetStick(); });

    const drag = e => {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      look(e.clientX - f.x, e.clientY - f.y, 0.0058);
      f.x = e.clientX; f.y = e.clientY;
    };
    listen(aimZone, 'pointerdown', e => { grab(aimZone, e); fingers.set(e.pointerId, { art: 'ziel', x: e.clientX, y: e.clientY }); });
    listen(aimZone, 'pointermove', drag);
    ends(aimZone, e => fingers.delete(e.pointerId));

    const button = (cls, text, label, down) => {
      const b = make(`farbe-tb ${cls}`, ui, 'button');
      b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', label);
      buttons.push(b);
      listen(b, 'pointerdown', e => { grab(b, e); b.classList.add('on'); down(e); });
      ends(b, e => { b.classList.remove('on'); fingers.delete(e.pointerId); });
      listen(b, 'contextmenu', e => e.preventDefault());
      return b;
    };
    const fire = button('farbe-feuer', 'Feuer', 'Feuern', e => { fingers.set(e.pointerId, { art: 'feuer', x: e.clientX, y: e.clientY }); fireTap = true; });
    listen(fire, 'pointermove', drag);
    button('farbe-sprung', 'Sprung', 'Springen', () => { jumpBuffer = BUFFER; });
    dashButton = button('farbe-schub', 'Dash', 'Dash', () => { dashTap = true; });
    button('farbe-laden', 'Laden', 'Nachladen', () => { reloadTap = true; });
    root.append(ui);
  }

  // ---- Setzen ----
  function teleport(pos, to) {
    const [x, y, z] = Array.isArray(pos) ? pos : [pos.x, pos.y, pos.z];
    Object.assign(body.pos, { x, y, z });
    Object.assign(body.vel, { x: 0, y: 0, z: 0 });
    body.onGround = true; body.dashLeft = 0;
    if (Number.isFinite(to)) yaw = to;
    pitch = 0; placed = true;
    dashWait = coyote = jumpBuffer = walked = 0;
    stepOff = dip = dipLeft = roll = dead = bobAmount = 0;
    game.dash = 1;
    write(own());
  }
  function write(me) {
    if (!me) return;
    for (const key of ['pos', 'vel']) {
      const to = me[key] ||= { x: 0, y: 0, z: 0 }, from = body[key];
      to.x = from.x; to.y = from.y; to.z = from.z;
    }
    me.yaw = yaw; me.pitch = pitch; me.onGround = body.onGround; me.dashing = body.dashLeft > 0;
  }
  offs.push(bus.on('spawn', e => { if (e.me || e.id === game.me) teleport(e.pos, e.yaw); }));

  const event = (name, me, more) => bus.emit(name, { id: me.id, me: true, pos: [body.pos.x, body.pos.y, body.pos.z], ...more });

  // ---- Je Bild ----
  function step(me, dt) {
    const move = canMove(), input = game.input;
    let x = 0, z = 0;
    if (move) {
      const has = art => { for (const code of held) if (KEYS[code] === art) return 1; return 0; };
      x = has('rechts') - has('links'); z = has('rueck') - has('vor'); // Gegenrichtungen heben sich auf
      if (stick.x || stick.z) { x = stick.x; z = stick.z; }
      const l = Math.hypot(x, z);
      if (l > 1) { x /= l; z /= l; }
    }
    input.x = x; input.z = z;
    let firing = mouseFire || fireTap;
    if (touch && !firing) for (const f of fingers.values()) if (f.art === 'feuer') firing = true;
    input.fire = move && firing;
    input.reload = move && (reloadTap || held.has('KeyR'));
    fireTap = reloadTap = false;

    // Blickrichtung: vorwärts = (-sin, -cos), rechts = (cos, -sin)
    const s = Math.sin(yaw), c = Math.cos(yaw);
    wish.x = c * x + s * z; wish.z = -s * x + c * z;

    dashWait = Math.max(0, dashWait - dt);
    if (dashTap && move && !dashWait) {
      const l = Math.hypot(wish.x, wish.z);
      body.dashDir.x = l > 0.1 ? wish.x / l : -s;
      body.dashDir.z = l > 0.1 ? wish.z / l : -c;
      body.dashLeft = R.dashMs / 1000;
      dashWait = R.dashWait / 1000;
      event('dash', me);
    }
    dashTap = false;
    game.dash = 1 - dashWait * 1000 / R.dashWait;

    coyote = body.onGround ? COYOTE : Math.max(0, coyote - dt);
    wish.jump = move && jumpBuffer > 0 && coyote > 0 && body.vel.y <= 0.01;
    jumpBuffer = Math.max(0, jumpBuffer - dt);
    if (wish.jump) { body.onGround = true; jumpBuffer = coyote = 0; }

    const ox = body.pos.x, oy = body.pos.y, oz = body.pos.z, was = body.onGround;
    const out = moveBody(arena, body, wish, dt);
    const moved = Math.hypot(body.pos.x - ox, body.pos.z - oz);

    if (out.jumped) { event('jump', me); coyote = 0; }
    if (out.landed > 2.5) {
      event('land', me, { v: out.landed });
      dipLeft = Math.min(0.2, out.landed * 0.017);
    } else if (was && body.onGround && !out.jumped) stepOff = clamp(stepOff - (body.pos.y - oy), -0.4, 0.4);
    if (move && body.onGround && !(body.dashLeft > 0)) {
      walked += moved;
      if (walked >= STRIDE) { walked %= STRIDE; event('step', me); }
    }

    const speed = dt > 0 ? moved / dt : 0;
    bobAmount += ((body.onGround && body.dashLeft <= 0 ? Math.min(1, speed / R.speed) : 0) - bobAmount) * ease(10, dt);
    bobTime += moved * Math.PI / STRIDE;
  }

  function view(me, dt) {
    const calm = app.calm, p = body.pos;
    stepOff *= 1 - ease(16, dt);
    dip += (dipLeft - dip) * ease(22, dt);
    dipLeft *= 1 - ease(9, dt);
    dead += ((me.alive ? 0 : 1) - dead) * ease(me.alive ? 30 : 6, dt);
    roll += (-game.input.x * 0.022 - roll) * ease(9, dt);
    kick += ((body.dashLeft > 0 ? 9 : 0) - kick) * ease(body.dashLeft > 0 ? 18 : 7, dt);

    let up = 0, side = 0;
    if (!calm) {
      up = Math.abs(Math.sin(bobTime)) * 0.055 * bobAmount - 0.027 * bobAmount - dip;
      side = Math.sin(bobTime) * 0.022 * bobAmount;
    }
    const height = Math.max(0.3, R.eye - dead * 1.1 + stepOff + up);
    camera.position.set(p.x + Math.cos(yaw) * side, Math.min(p.y + height, arena.height - 0.06), p.z - Math.sin(yaw) * side);
    camera.rotation.set(pitch, yaw, calm ? 0 : roll + dead * 0.55, 'YXZ');
    fov(calm ? 0 : kick);
  }

  function fov(add) {
    if (Math.abs(camera.fov - setFov) > 1e-6) baseFov = camera.fov; // die Engine hat es beim Größenwechsel neu gesetzt
    const next = baseFov + (add < 0.01 ? 0 : add);
    if (Math.abs(next - camera.fov) > 1e-6) { camera.fov = next; camera.updateProjectionMatrix(); }
    setFov = camera.fov;
  }

  function flyover(dt) { // Zuschauer: langsam von oben um die Arena
    orbit += dt * (app.calm ? 0.02 : 0.09);
    camera.position.set(Math.cos(orbit) * arena.half.x * 0.82, arena.height - 0.35, Math.sin(orbit) * arena.half.z * 0.82);
    camera.rotation.order = 'YXZ';
    camera.lookAt(0, 0.4, 0);
    fov(0);
  }

  function update(dt) {
    const me = own();
    if (ui) {
      ui.hidden = !game.locked || game.watch;
      dashButton.classList.toggle('leer', game.dash < 1);
    }
    if (game.watch || !me) { placed = false; return flyover(dt); }
    if (!placed) {
      teleport(me.pos, me.yaw);
      pitch = me.pitch || 0;
    }
    if (blocked() && held.size) held.clear();
    step(me, dt);
    write(me);
    view(me, dt);
  }

  function dispose() {
    release();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    game.locked = false;
    for (const off of offs.splice(0)) off();
    ui?.remove();
    style?.remove();
    fov(0);
  }

  return { update, dispose, lock, unlock, teleport, setSens, touch, get sens() { return sens; } };
}
