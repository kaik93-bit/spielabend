// Keller-Farbchaos: alle Geräusche, live mit Web Audio. createSynth sind die Klangrezepte (laufen auch
// mit OfflineAudioContext), createSound hängt sie an den Bus, die Kamera und den Ton-Schalter.
import { canSee } from './basis.js';
import { sound } from '../sauger/ton.js';

const VOICES = 24, VOLUME = 1, HUM = 0.028, GAP = 0.028;
const wobble = (v = 0.06) => 1 + (Math.random() * 2 - 1) * v;

// Wonach klingt ein Einschlag? [Filter-Start, Filter-Ende, Güte, Körper-Ton, Nachklang-Ton]
const SPLAT = {
  normal: [2400, 500, 1.1, 190, 0],
  karton: [900, 260, 0.9, 120, 0],
  stoff: [700, 220, 0.8, 100, 0],
  metall: [4200, 1500, 2.2, 320, 1850],
  boden: [1800, 260, 0.8, 130, 0],
  holz: [1500, 420, 1.4, 210, 0],
};
const material = kind => /karton|kiste|paket/.test(kind) ? 'karton' : /sofa|stoff|matratze|sessel|kissen/.test(kind) ? 'stoff'
  : /metall|rohr|heiz|fass|regal|kessel|saeule/.test(kind) ? 'metall' : /boden|matte|teppich/.test(kind) ? 'boden'
  : /holz|rampe|tisch|palette|brett/.test(kind) ? 'holz' : 'normal';

// Jedes Rezept bekommt die Stimme v (v.osc, v.noise) und die Angaben o
const RECIPES = {
  shot(v, o) { // Plop/Puff: eigener mit Druck, fremder schlanker
    const k = wobble(0.08);
    v.osc('sine', 300 * k, 70 * k, 0.11, o.own ? 0.75 : 0.5);
    v.noise('lowpass', 2600 * k, 420, 0.09, o.own ? 0.5 : 0.35, 0.7);
    if (o.own) { v.osc('triangle', 620 * k, 210, 0.05, 0.22); v.noise('highpass', 3200, 2000, 0.025, 0.14, 0.7); }
  },
  splat(v, o) { // nasses Splatsch plus ein paar Tropfen
    const [from, to, q, body, ring] = SPLAT[o.kind] ?? SPLAT.normal, k = wobble(0.12);
    v.noise('bandpass', from * k, to * k, 0.14, 0.75, q);
    v.osc('sine', body * k, body * 0.45, 0.09, o.kind === 'boden' ? 0.55 : 0.34);
    for (let i = 0; i < 2; i++) v.osc('sine', (500 + Math.random() * 500) * k, 1300 * k, 0.03, 0.09, 0.03 + i * 0.035 + Math.random() * 0.02);
    if (ring) v.osc('triangle', ring * k, ring * k * 0.98, 0.16, 0.12);
  },
  ding(v, o) { // Hitmarker, klettert bei Serien
    const f = 1320 * 2 ** (Math.min(o.row ?? 0, 7) * 2 / 12);
    v.osc('triangle', f, f, 0.09, 0.4);
    v.osc('sine', f * 2, f * 2, 0.14, 0.18, 0.012);
    v.noise('highpass', 5000, 5000, 0.012, 0.16, 0.7);
  },
  koMine(v) {
    for (const [f, w] of [[784, 0.07], [1175, 0.17]]) { v.osc('triangle', f, f, 0.24, 0.32, w); v.osc('sine', f * 1.5, f * 1.5, 0.2, 0.14, w); }
  },
  hurt(v) { // dumpf und nass
    v.osc('sine', 150, 48, 0.2, 0.7);
    v.noise('lowpass', 1100, 180, 0.18, 0.55, 1.2);
    v.noise('bandpass', 700, 300, 0.1, 0.25, 3, 0.04);
  },
  koMe(v) {
    v.osc('sawtooth', 330, 55, 0.7, 0.16, 0.05);
    v.osc('sine', 247, 41, 0.75, 0.4, 0.05);
    v.noise('lowpass', 900, 90, 0.6, 0.2, 0.7, 0.05);
  },
  dash(v) { v.noise('bandpass', 350, 2600, 0.28, 0.6, 1, 0, 0.09); v.osc('sine', 130, 260, 0.18, 0.12, 0, 0.05); },
  jump(v) { v.osc('sine', 190, 340, 0.1, 0.2, 0, 0.015); v.noise('bandpass', 600, 1400, 0.09, 0.14, 0.9, 0, 0.02); },
  land(v, o) {
    const s = Math.min(1, Math.max(0.15, (o.v ?? 4) / 11));
    v.osc('sine', 120, 45, 0.08 + s * 0.09, 0.55 * s);
    v.noise('lowpass', 900 + s * 700, 160, 0.07 + s * 0.08, 0.4 * s, 0.7);
  },
  step(v, o) {
    const k = (o.left ? 0.86 : 1.08) * wobble();
    v.noise('lowpass', 750 * k, 220, 0.055, 0.2, 0.9);
    v.osc('sine', 105 * k, 60, 0.05, 0.1);
  },
  reload(v, o) { // Klicken, dann gluckert der Tank voll
    const len = Math.min(4, Math.max(0.3, (o.ms ?? 1100) / 1000)), n = Math.max(3, Math.round(len * 9));
    v.noise('bandpass', 2600, 2000, 0.025, 0.4, 3);
    v.osc('square', 420, 300, 0.025, 0.08, 0.05);
    for (let i = 0; i < n; i++) {
      const at = 0.1 + (len - 0.22) * i / n, f = (240 + 420 * i / n) * wobble(0.1);
      v.osc('sine', f, f * 1.7, 0.055, 0.22, at, 0.012);
    }
    v.noise('bandpass', 400, 1100, len - 0.15, 0.07, 2, 0.08, len * 0.4);
  },
  snap(v) {
    v.noise('bandpass', 3000, 1700, 0.03, 0.5, 2.5);
    v.osc('triangle', 240, 130, 0.06, 0.35, 0.03);
    v.osc('square', 900, 700, 0.02, 0.07, 0.03);
  },
  empty(v) { v.noise('bandpass', 2200, 1800, 0.022, 0.75, 3); v.osc('square', 210, 180, 0.03, 0.18); },
  spawn(v) {
    [523, 659, 784, 1047, 1319].forEach((f, i) => v.osc('sine', f, f * 1.01, 0.22, 0.17, i * 0.055, 0.02));
    v.noise('highpass', 2500, 7000, 0.4, 0.09, 0.7, 0, 0.2);
  },
  tick(v, o) {
    const hot = o.sec <= 3, f = hot ? 1250 : 850;
    v.osc('square', f, f * 0.85, 0.05, hot ? 0.24 : 0.12);
    v.osc('sine', f * 0.5, f * 0.5, 0.07, hot ? 0.3 : 0.16);
  },
  count(v) { v.osc('triangle', 587, 587, 0.16, 0.34); v.osc('sine', 294, 294, 0.18, 0.2); },
  go(v) {
    for (const f of [587, 880, 1175]) v.osc('triangle', f, f, 0.45, 0.22);
    v.noise('bandpass', 800, 4000, 0.3, 0.2, 0.9, 0, 0.08);
  },
  buzzer(v) {
    v.osc('sawtooth', 165, 150, 0.7, 0.3, 0, 0.015);
    v.osc('square', 172, 156, 0.7, 0.2, 0, 0.015);
    v.osc('sine', 82, 76, 0.7, 0.3, 0, 0.015);
  },
  fanfare(v) {
    [[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.38, 0.55], [784, 0.38, 0.55], [1319, 0.52, 0.5]].forEach(([f, w, len]) => {
      v.osc('triangle', f, f, len, 0.24, w, 0.012);
      v.osc('square', f / 2, f / 2, len, 0.04, w, 0.012);
    });
  },
  close(v) { for (const [f, w] of [[659, 0], [523, 0.16], [784, 0.34]]) v.osc('triangle', f, f, 0.34, 0.22, w, 0.015); },
};

// Klangwerk an einem beliebigen AudioContext: play(name, o), hum(an), mute(stumm), dispose()
// o: { vol, pan (-1..1), muffle, at (Sekunden ab jetzt), key (fasst Gleiches zusammen), sowie Rezept-Angaben }
export function createSynth(ctx) {
  const rate = ctx.sampleRate;
  const comp = ctx.createDynamicsCompressor(), clip = ctx.createWaveShaper(), master = ctx.createGain();
  comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.14;
  // Sicherheitsnetz: bis 0.7 unverändert, darüber weich, nie über 0.97
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = i / 1024 - 1, a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27));
  }
  clip.curve = curve;
  master.gain.value = VOLUME;
  comp.connect(clip).connect(master).connect(ctx.destination);
  // Ein Rauschpuffer für alles
  const grain = ctx.createBuffer(1, rate * 2, rate), g0 = grain.getChannelData(0);
  for (let i = 0; i < g0.length; i++) g0[i] = Math.random() * 2 - 1;
  // Kurzer Kellerhall
  const hall = ctx.createConvolver(), send = ctx.createGain(), ir = ctx.createBuffer(2, Math.round(rate * 0.45), rate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0, low = 0; i < d.length; i++) { low += (Math.random() * 2 - 1 - low) * 0.45; d[i] = i < rate * 0.012 ? 0 : low * (1 - i / d.length) ** 3; }
  }
  hall.buffer = ir;
  send.gain.value = 0.22;
  send.connect(hall).connect(comp);

  const voices = new Set(), last = new Map();
  let drone = null;

  const free = voice => {
    if (!voices.delete(voice) && !voice.nodes.length) return;
    for (const n of voice.nodes) n.disconnect();
    voice.nodes.length = 0;
  };
  const stop = (voice, t) => { // kurz ausblenden, ohne Knacken
    voice.in.gain.setTargetAtTime(0, t, 0.006);
    for (const s of voice.sources) { try { s.stop(t + 0.04); } catch { /* schon fertig */ } }
    voices.delete(voice);
  };

  function play(name, o = {}) {
    const recipe = RECIPES[name], vol = o.vol ?? 1;
    if (!recipe || vol < 0.03) return null;
    const t = ctx.currentTime + (o.at ?? 0) + 0.005, key = o.key ?? name, before = last.get(key);
    if (before && Math.abs(t - before.t) < GAP && vol <= before.vol * 1.2) return null;
    for (const v of voices) if (v.end <= t) voices.delete(v);
    const rank = vol * (o.weight ?? 1);
    if (voices.size >= VOICES) {
      let weak = null;
      for (const v of voices) if (!weak || v.rank < weak.rank) weak = v;
      if (weak.rank > rank) return null;
      stop(weak, t);
    }
    last.set(key, { t, vol });

    const input = ctx.createGain(), voice = { in: input, nodes: [input], sources: [], rank, end: t, open: 0 };
    input.gain.value = vol;
    let tail = input;
    const chain = n => { tail.connect(n); voice.nodes.push(n); tail = n; return n; };
    if (o.muffle) { const f = chain(ctx.createBiquadFilter()); f.type = 'lowpass'; f.frequency.value = o.muffle; }
    if (o.pan && ctx.createStereoPanner) chain(ctx.createStereoPanner()).pan.value = Math.max(-1, Math.min(1, o.pan));
    tail.connect(comp);
    if (!o.dry) tail.connect(send);

    // Quelle mit Hüllkurve an die Stimme hängen
    const add = (src, head, len, level, wait, attack, offset) => {
      const g = ctx.createGain(), a = t + wait, rise = Math.min(attack, len * 0.6);
      g.gain.value = 0;
      g.gain.setValueAtTime(0, a);
      g.gain.linearRampToValueAtTime(level, a + rise);
      g.gain.exponentialRampToValueAtTime(0.001, a + len);
      g.gain.linearRampToValueAtTime(0, a + len + 0.01);
      head.connect(g).connect(input);
      voice.nodes.push(src, g);
      voice.sources.push(src);
      voice.open++;
      voice.end = Math.max(voice.end, a + len + 0.02);
      src.onended = () => { if (!--voice.open) free(voice); };
      if (offset === undefined) src.start(a); else src.start(a, offset);
      src.stop(a + len + 0.015);
    };
    recipe({
      osc(type, from, to, len, level, wait = 0, attack = 0.004) {
        const s = ctx.createOscillator(), a = t + wait;
        s.type = type;
        s.frequency.setValueAtTime(from, a);
        s.frequency.exponentialRampToValueAtTime(Math.max(20, to), a + len);
        add(s, s, len, level, wait, attack);
      },
      noise(type, from, to, len, level, q = 1, wait = 0, attack = 0.003) {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), a = t + wait;
        s.buffer = grain;
        s.loop = true;
        f.type = type;
        // Bei Hoch- und Tiefpass zählt Q in dB: kleiner Wert = keine Spitze
        f.Q.value = type === 'bandpass' ? q : q - 1;
        f.frequency.setValueAtTime(from, a);
        f.frequency.exponentialRampToValueAtTime(to, a + len);
        s.connect(f);
        voice.nodes.push(f);
        add(s, f, len, level, wait, attack, Math.random() * 1.5);
      },
    }, o);
    voices.add(voice);
    return { stop: () => { if (voices.has(voice)) stop(voice, ctx.currentTime); } };
  }

  // Leises Kellerbrummen: zwei tiefe Töne und dumpfes Rauschen
  function hum(on, at = 0) {
    if (!drone) {
      if (!on) return;
      const level = ctx.createGain(), air = ctx.createBiquadFilter(), airVol = ctx.createGain(), src = ctx.createBufferSource();
      level.gain.value = 0;
      src.buffer = grain;
      src.loop = true;
      air.type = 'lowpass';
      air.frequency.value = 220;
      airVol.gain.value = 0.7;
      src.connect(air).connect(airVol).connect(level).connect(comp);
      const oscs = [[55, 0.6], [82.7, 0.3], [110.4, 0.14]].map(([f, v]) => {
        const s = ctx.createOscillator(), g = ctx.createGain();
        s.frequency.value = f;
        g.gain.value = v;
        s.connect(g).connect(level);
        s.start();
        return s;
      });
      src.start();
      drone = { level, sources: [src, ...oscs] };
    }
    drone.level.gain.setTargetAtTime(on ? HUM : 0, ctx.currentTime + at, on ? 0.4 : 0.03);
  }

  return {
    play, hum,
    get voices() { return voices.size; },
    mute(off) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(off ? 0 : VOLUME, ctx.currentTime, 0.008); },
    dispose() {
      for (const v of [...voices]) stop(v, ctx.currentTime);
      for (const s of drone?.sources ?? []) { try { s.stop(); } catch { /* schon aus */ } }
      drone = null;
      for (const n of [send, hall, comp, clip, master]) n.disconnect();
    },
  };
}

export function createSound(app) {
  const { bus, game, camera, arena } = app;
  let ctx = null, synth = null, gone = false, humming = false, row = 0, rowAt = 0, left = false, filling = null, counted = 0;
  const seen = new Map(), offs = [];

  function wake() {
    if (gone) return;
    if (!ctx) {
      try { ctx = new AudioContext(); synth = createSynth(ctx); } catch { ctx?.close().catch(() => {}); ctx = null; return; }
      if (!sound.on) synth.mute(true);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
  const ready = () => synth && sound.on && ctx.state === 'running' && !document.hidden;
  const play = (name, o) => ready() ? synth.play(name, o) : null;

  // Lautstärke, Stereo-Lage und Dämpfung eines fremden Geräuschs an der Stelle p (lift = Höhe über p)
  function place(p, base = 1, lift = 0) {
    const e = camera.matrixWorld.elements, x = p.x ?? p[0], y = (p.y ?? p[1]) + lift, z = p.z ?? p[2];
    const dx = x - e[12], dy = y - e[13], dz = z - e[14], d = Math.hypot(dx, dy, dz) || 0.001;
    let vol = base / (1 + Math.max(0, d - 2) * 0.2), muffle = 0;
    const pan = (dx * e[0] + dy * e[1] + dz * e[2]) / d * Math.min(1, d / 2) * 0.85;
    if (dx * e[8] + dy * e[9] + dz * e[10] > d * 0.3) muffle = 4500; // hinter dir
    if (arena && d > 2 && vol > 0.08 && !visible(e, x, y, z, d)) { muffle = 800; vol *= 0.65; }
    return { vol, pan, muffle };
  }
  // Sichtprüfung, je Meterfeld für eine Viertelsekunde gemerkt
  function visible(e, x, y, z, d) {
    const key = `${Math.round(x)},${Math.round(y)},${Math.round(z)}`, now = performance.now(), old = seen.get(key);
    if (old && now - old.at < 250) return old.ok;
    const k = 1 - Math.min(0.5, 0.2 / d); // kurz vor dem Ziel, sonst verdeckt die getroffene Fläche sich selbst
    const ok = canSee(arena, [e[12], e[13], e[14]], [e[12] + (x - e[12]) * k, e[13] + (y - e[13]) * k, e[14] + (z - e[14]) * k]);
    if (seen.size > 80) seen.clear();
    seen.set(key, { at: now, ok });
    return ok;
  }
  // Bewegungsgeräusch: eigenes direkt, fremdes räumlich
  const move = (name, d, own, far, extra) => {
    if (!ready()) return;
    const at = d.me || !d.pos ? { vol: own, dry: name === 'step' } : place(d.pos, far, 0.5);
    synth.play(name, { ...at, ...extra, key: `${name}:${d.id}`, weight: d.me ? 1.5 : 0.7 });
  };

  const on = {
    'ui:play': wake,
    lock: wake,
    shot: d => ready() && synth.play('shot', d.mine ? { vol: 1, own: true, weight: 3, key: 'shot:me' } : { ...place(d.o, 0.7), key: 'shot' }),
    impact: d => {
      if (!ready()) return;
      const kind = material(String(d.kind ?? '')), at = place(d.p, d.mine ? 0.85 : 0.75);
      synth.play('splat', { ...at, kind, key: `splat:${kind}`, weight: d.mine ? 1.4 : 1 });
    },
    hit: d => {
      if (d.mine) {
        const now = performance.now();
        row = now - rowAt < 2500 ? row + 1 : 0;
        rowAt = now;
        play('ding', { row, vol: 1, weight: 6, dry: true });
      }
      if (d.me) play('hurt', { vol: 1, weight: 6 });
    },
    ko: d => {
      if (d.mine && !d.me) play('koMine', { weight: 6 });
      if (d.me) { row = 0; rowAt = 0; play('koMe', { weight: 7 }); }
    },
    spawn: d => d.me && play('spawn', { weight: 4 }),
    dash: d => move('dash', d, 0.8, 0.7),
    jump: d => move('jump', d, 0.6, 0.45),
    land: d => move('land', d, 0.8, 0.6, { v: d.v }),
    step: d => { left = !left; move('step', d, 0.5, 0.4, { left }); },
    reload: d => {
      filling?.stop();
      filling = null;
      if (d.on) filling = play('reload', { ms: d.ms, weight: 4, vol: 0.9 });
      else play('snap', { weight: 4 });
    },
    empty: () => play('empty', { weight: 3 }),
    tick: d => play('tick', { sec: d.sec, weight: 5, dry: true }),
    phase: d => {
      if (d.first) return;
      if (d.phase === 'spiel') { row = 0; if (!(game.go > 0)) play('go', { weight: 8 }); }
      if (d.phase === 'ende') { filling?.stop(); filling = null; play('buzzer', { weight: 8 }); }
    },
    end: d => play(d.mine ? 'fanfare' : 'close', { at: 0.85, weight: 8 }),
  };
  for (const [name, fn] of Object.entries(on)) offs.push(bus.on(name, fn));

  const toggled = () => { if (sound.on) wake(); synth?.mute(!sound.on); };
  const hidden = () => { if (document.hidden && humming) { humming = false; synth?.hum(false); } };
  const listen = (target, name, fn) => { target.addEventListener(name, fn, true); offs.push(() => target.removeEventListener(name, fn, true)); };
  listen(globalThis, 'pointerdown', wake);
  listen(globalThis, 'keydown', wake);
  listen(globalThis, 'kellerkinder-ton', toggled);
  listen(document, 'visibilitychange', hidden);

  return {
    wake,
    update() {
      if (!synth || ctx.state !== 'running') return;
      const want = game.phase === 'spiel' && !game.paused && !document.hidden;
      if (want !== humming) { humming = want; synth.hum(want); }
      // Anzählen: game.go = Restzeit bis zum Start in ms
      const sec = game.go > 0 ? Math.ceil(game.go / 1000) : 0;
      if (sec !== counted) {
        if (sec && sec <= 3) play('count', { weight: 8, key: `count:${sec}` });
        else if (!sec && counted <= 3 && game.phase === 'spiel') play('go', { weight: 8 });
        counted = sec;
      }
    },
    dispose() {
      if (gone) return;
      gone = true;
      for (const off of offs.splice(0)) off();
      synth?.dispose();
      ctx?.close().catch(() => {});
      ctx = synth = filling = null;
      seen.clear();
    },
  };
}
