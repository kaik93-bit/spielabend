// Keller-Galgen: alle Töne, live mit Web Audio. Der Ton-Schalter ist der gemeinsame aus der Kopfzeile.
import { sound } from '../sauger/ton.js';

// Ein AudioContext für die ganze Seite, jedes createTon bekommt nur einen eigenen Regler
let ac = null, out = null, grain = null;
const VOLUME = 0.35, MAX = 24; // MAX: Quellen gleichzeitig
const STAIR = [0, 2, 4, 7, 9]; // Tonleiter ohne schiefe Töne

function audio() {
  if (ac && ac.state !== 'closed') return ac;
  try { ac = new AudioContext(); } catch { ac = null; return null; }
  // Gleiche Kette wie js/sauger/ton.js, damit alles gleich laut ist
  out = ac.createDynamicsCompressor();
  const vol = ac.createGain();
  vol.gain.value = VOLUME;
  out.connect(vol).connect(ac.destination);
  grain = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = grain.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ac;
}

export function createTon(stand) {
  let alive = true, bus = null, lastOther = 0;
  const live = new Set(), offs = [];

  function wake() {
    if (!alive || !sound.on || !audio()) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  }
  const ready = () => alive && sound.on && !document.hidden && !stand.view?.paused && ac?.state === 'running';
  // Für Klicks: beim allerersten muss der Ton erst anlaufen. Verspätetes wird verworfen.
  function now(play) {
    wake();
    if (ready()) return play();
    const at = performance.now();
    if (alive && sound.on && ac) ac.resume().then(() => { if (ready() && performance.now() - at < 300) play(); }, () => {});
  }

  // Quelle merken, damit Stumm, Pause, Tab-Wechsel und Ende sie erwischen
  function run(src, nodes, t, len, { offset = 0, ziel } = {}) {
    if (!bus) { bus = ac.createGain(); bus.connect(out); }
    nodes.at(-1).connect(ziel ?? bus);
    live.add(src);
    src.onended = () => { live.delete(src); src.disconnect(); for (const n of nodes) n.disconnect(); };
    if (offset) src.start(t, offset);
    else src.start(t);
    src.stop(t + len + 0.02);
  }
  const room = (n = 1) => ready() && live.size + n <= MAX;
  function envelope(t, len, vol, attack) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(attack, len / 2));
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    return g;
  }
  function filter(type, q, t, from, to, len) {
    const f = ac.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + len);
    return f;
  }
  function tone(from, to, len, vol, { type = 'sine', wait = 0, attack = 0.004 } = {}) {
    if (!room()) return;
    const t = ac.currentTime + wait, o = ac.createOscillator(), g = envelope(t, len, vol, attack);
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    o.connect(g);
    run(o, [g], t, len);
  }
  function noise(from, to, len, vol, { q = 1.2, wait = 0, type = 'bandpass', attack = 0.003 } = {}) {
    if (!room()) return;
    const t = ac.currentTime + wait, s = ac.createBufferSource(), f = filter(type, q, t, from, to, len), g = envelope(t, len, vol, attack);
    s.buffer = grain;
    s.connect(f).connect(g);
    run(s, [f, g], t, len, { offset: Math.random() * 0.4 });
  }
  // Knarzen: tiefer Sägezahn, der ruckelt, durch einen engen Filter
  function creak(wait, vol) {
    if (!room()) return;
    const t = ac.currentTime + wait, len = 0.28, o = ac.createOscillator(), f = filter('bandpass', 8, t, 500, 950, len), g = envelope(t, len, vol, 0.05);
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t);
    for (let i = 1; i <= 7; i++) o.frequency.linearRampToValueAtTime(62 + i * 6 + Math.random() * 30, t + len * i / 7);
    o.connect(f).connect(g);
    run(o, [f, g], t, len);
  }
  // Posaune: Sägezahn, der Filter geht auf und wieder zu („wah“), wobble lässt sie jammern
  function horn(from, to, len, vol, wait, wobble = 0) {
    if (!room(wobble ? 2 : 1)) return;
    const t = ac.currentTime + wait, o = ac.createOscillator(), g = envelope(t, len, vol, 0.04), f = ac.createBiquadFilter();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + len);
    f.type = 'lowpass';
    f.Q.value = 5;
    f.frequency.setValueAtTime(300, t);
    f.frequency.linearRampToValueAtTime(1300, t + len * 0.35);
    f.frequency.exponentialRampToValueAtTime(350, t + len);
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.04);
    g.gain.setValueAtTime(vol, t + len * 0.7);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(f).connect(g);
    run(o, [f, g], t, len);
    if (wobble) {
      const lfo = ac.createOscillator(), depth = ac.createGain();
      lfo.frequency.value = 6;
      depth.gain.value = wobble;
      lfo.connect(depth);
      run(lfo, [depth], t, len, { ziel: o.frequency }); // wirkt auf die Tonhöhe, nicht auf den Ausgang
    }
  }
  // Alles sofort aus: Regler wegblenden, der nächste Ton bekommt einen neuen
  function silence() {
    const old = bus;
    if (!old) return;
    bus = null;
    old.gain.setTargetAtTime(0, ac.currentTime, 0.008);
    for (const src of live) { try { src.stop(ac.currentTime + 0.03); } catch { /* schon aus */ } }
    live.clear();
    setTimeout(() => old.disconnect(), 80);
  }

  // Note n auf der Leiter, gedeckelt
  const step = n => { const i = Math.min(Math.max(n, 0), 8); return 587 * 2 ** (Math.floor(i / 5) + STAIR[i % 5] / 12); };
  const note = (f, len, vol, wait = 0) => tone(f, f, len, vol, { type: 'triangle', wait, attack: 0.01 });
  function thud(wait, v) {
    tone(175, 52, 0.2, 0.75 * v, { wait });
    noise(1100, 220, 0.09, 0.5 * v, { wait, q: 0.8, type: 'lowpass' });
    tone(430, 190, 0.035, 0.16 * v, { type: 'triangle', wait });
    creak(wait + 0.06, 0.45 * v);
  }

  stand.on('treffer', ({ me, slots, combo }) => {
    const n = (combo || 1) - 1, count = Math.min(Math.max(slots?.length ?? 1, 1), 4), v = me ? 0.26 : 0.1;
    for (let i = 0; i < count; i++) {
      const f = step(n + i), wait = i * 0.065;
      note(f, 0.22, v, wait);
      tone(f * 2, f * 2, 0.08, v * 0.25, { wait });
    }
  });
  stand.on('niete', ({ me, lost, misses, max }) => {
    const v = me ? 1 : 0.6;
    thud(0, v);
    if (lost > 1) thud(0.19, v * 0.9);
    if (max - misses !== 1) return;
    for (const [wait, w] of [[0.48, 0.5], [0.66, 0.36]]) tone(82, 44, 0.16, w, { wait, attack: 0.012 }); // Herzschlag
  });
  stand.on('joker', ({ me, type, target }) => {
    if (type === 'falle' && target && stand.view.people?.some(p => p.me && p.id === target)) return; // dafür gibt es 'falle'
    const v = me ? 1 : 0.4;
    noise(500, 3400, 0.22, 0.17 * v, { attack: 0.1 });
    if (type === 'buchstabe') { note(1175, 0.12, 0.14 * v, 0.14); note(1568, 0.22, 0.14 * v, 0.22); }
    else if (type === 'tipp') { tone(880, 880, 0.4, 0.16 * v, { wait: 0.14 }); tone(2217, 2217, 0.18, 0.04 * v, { wait: 0.14 }); }
    else if (type === 'dimmer') tone(700, 180, 0.34, 0.17 * v, { type: 'triangle', wait: 0.12 });
    else if (type === 'falle') { note(220, 0.14, 0.2 * v, 0.14); note(233, 0.24, 0.2 * v, 0.24); }
  });
  stand.on('falle', () => { // fieses Zuschnappen: zwei Kiefer und ein kurzes Scheppern
    noise(4200, 1500, 0.04, 0.32, { q: 2 });
    tone(340, 80, 0.07, 0.24, { type: 'square' });
    noise(2800, 900, 0.05, 0.3, { q: 3, wait: 0.07 });
    tone(140, 55, 0.16, 0.42, { wait: 0.07 });
    tone(1244, 1180, 0.22, 0.07, { type: 'square', wait: 0.08 });
  });
  stand.on('gegner', ({ kind }) => {
    if (kind === 'raus') return tone(330, 90, 0.35, 0.14, { type: 'triangle' });
    if (performance.now() - lastOther < 250) return;
    lastOther = performance.now();
    if (kind === 'treffer') tone(1300, 1000, 0.025, 0.05, { type: 'triangle' });
    else tone(210, 110, 0.05, 0.16);
  });
  stand.on('sekunde', ({ sec }) => {
    const hot = 5 - sec, f = 720 + hot * 110, v = 0.12 + hot * 0.03;
    tone(f, f * 0.8, 0.05, v, { type: 'triangle' });
    tone(f / 4, f / 5, 0.08, v);
  });

  stand.on('ergebnis', ({ win, solved, streak }) => {
    const w = 0.35; // der letzte Buchstabe klingt erst aus
    if (win) {
      [523, 659, 784, 1047].forEach((f, i) => {
        note(f, i === 3 ? 0.6 : 0.17, 0.24, w + i * 0.11);
        tone(f / 2, f / 2, i === 3 ? 0.55 : 0.14, 0.11, { wait: w + i * 0.11 });
      });
      for (let i = 0; i < Math.min((streak || 0) - 1, 4); i++) tone(step(5 + i), step(5 + i), 0.16, 0.08, { wait: w + 0.62 + i * 0.08 }); // Serie
    } else if (solved) {
      note(440, 0.16, 0.18, w);
      note(587, 0.32, 0.18, w + 0.13);
    } else { // wah - wah - waaah - plumps
      horn(233, 224, 0.28, 0.16, w);
      horn(208, 200, 0.28, 0.16, w + 0.32);
      horn(185, 123, 0.85, 0.17, w + 0.64, 7);
      tone(150, 42, 0.24, 0.5, { wait: w + 1.52 });
      noise(900, 160, 0.14, 0.24, { wait: w + 1.52, q: 0.7, type: 'lowpass' });
    }
  });
  stand.on('runde', () => {
    noise(600, 2600, 0.2, 0.09, { attack: 0.08 });
    [392, 523, 784].forEach((f, i) => note(f, i === 2 ? 0.3 : 0.12, 0.17, 0.07 + i * 0.09));
  });
  stand.on('wort', ({ mine }) => { // mine: ich bin der Meister und muss tippen
    note(mine ? 659 : 494, 0.16, mine ? 0.22 : 0.13);
    note(mine ? 988 : 659, 0.3, mine ? 0.22 : 0.13, 0.12);
  });

  stand.on('ui:taste', () => now(() => noise(2600, 1700, 0.022, 0.2, { q: 1.5 })));
  stand.on('ui:joker', () => now(() => {
    tone(500, 900, 0.07, 0.16, { type: 'triangle' });
    noise(1200, 3000, 0.09, 0.07, { attack: 0.03 });
  }));
  stand.on('ui:abschicken', () => now(() => {
    tone(300, 690, 0.09, 0.3);
    note(880, 0.14, 0.16, 0.08);
  }));
  stand.on('ui:fehler', () => now(() => {
    tone(200, 170, 0.1, 0.24, { type: 'triangle' });
    tone(165, 130, 0.16, 0.26, { type: 'triangle', wait: 0.11 });
  }));

  const listen = (target, name, fn) => {
    target.addEventListener(name, fn, true);
    offs.push(() => target.removeEventListener(name, fn, true));
  };
  listen(globalThis, 'pointerdown', wake);
  listen(globalThis, 'keydown', wake);
  listen(globalThis, 'kellerkinder-ton', () => { if (sound.on) wake(); else silence(); });
  listen(document, 'visibilitychange', () => { if (document.hidden) silence(); });
  stand.on('stand', ({ view }) => { if (view.paused) silence(); });
  stand.on('ende', () => {
    for (const off of offs.splice(0)) off();
    silence();
    alive = false;
  });
  wake();
}
