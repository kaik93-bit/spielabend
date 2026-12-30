// „Schlechte Antwort gewinnt“: alle Töne, live mit Web Audio. Der Ton-Schalter ist der gemeinsame aus der Kopfzeile.
import { sound } from '../sauger/ton.js';

// Ein AudioContext für die ganze Seite, jedes createTon bekommt nur einen eigenen Regler
let ac = null, out = null, grain = null;
const VOLUME = 0.35;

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
    if (!bus) {
      bus = ac.createGain();
      bus.connect(out);
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  }
  const ready = () => alive && sound.on && !document.hidden && !!bus && ac.state === 'running';
  // Für Klicks: beim allerersten muss der Ton erst anlaufen. Verspätetes wird verworfen.
  function now(play) {
    wake();
    if (ready()) return play();
    const at = performance.now();
    if (alive && sound.on && ac) ac.resume().then(() => { if (ready() && performance.now() - at < 300) play(); }, () => {});
  }

  // Quelle merken, damit Stumm, Tab-Wechsel und Ende sie erwischen. pan: -1 links, 1 rechts
  function connect(src, nodes, last, pan) {
    if (pan && ac.createStereoPanner) {
      const p = ac.createStereoPanner();
      p.pan.value = pan;
      last.connect(p).connect(bus);
      nodes.push(p);
    } else last.connect(bus);
    const item = { src };
    live.add(item);
    src.onended = () => { live.delete(item); for (const n of nodes) n.disconnect(); };
  }
  function envelope(t, len, vol, attack) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(attack, len / 2));
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    return g;
  }
  function tone(from, to, len, vol, { type = 'sine', wait = 0, attack = 0.004, pan = 0 } = {}) {
    if (!ready()) return;
    const t = ac.currentTime + wait, o = ac.createOscillator(), g = envelope(t, len, vol, attack);
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    o.connect(g);
    connect(o, [o, g], g, pan);
    o.start(t);
    o.stop(t + len + 0.01);
  }
  function noise(from, to, len, vol, { q = 1.2, wait = 0, type = 'bandpass', attack = 0.003, pan = 0 } = {}) {
    if (!ready()) return;
    const t = ac.currentTime + wait, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = envelope(t, len, vol, attack);
    s.buffer = grain;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + len);
    s.connect(f).connect(g);
    connect(s, [s, f, g], g, pan);
    s.start(t, Math.random() * 0.4, len + 0.02);
  }
  // Tröte: Sägezahn durch einen Filter, der sich öffnet und wieder schließt („wah“), mit etwas Zittern
  function horn(from, to, len, vol, wait = 0, wobble = 0) {
    if (!ready()) return;
    const t = ac.currentTime + wait, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + len);
    f.type = 'lowpass';
    f.Q.value = 6;
    f.frequency.setValueAtTime(320, t);
    f.frequency.linearRampToValueAtTime(1500, t + len * 0.3);
    f.frequency.exponentialRampToValueAtTime(380, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.setValueAtTime(vol, t + len * 0.7);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(f).connect(g);
    if (wobble) {
      const lfo = ac.createOscillator(), depth = ac.createGain();
      lfo.frequency.value = 6.5;
      depth.gain.value = wobble;
      lfo.connect(depth).connect(o.frequency);
      connectLfo(lfo, depth, t, len);
    }
    connect(o, [o, f, g], g, 0);
    o.start(t);
    o.stop(t + len + 0.01);
  }
  function connectLfo(lfo, depth, t, len) {
    const item = { src: lfo };
    live.add(item);
    lfo.onended = () => { live.delete(item); lfo.disconnect(); depth.disconnect(); };
    lfo.start(t);
    lfo.stop(t + len + 0.01);
  }
  function silence() {
    for (const { src } of [...live]) { try { src.stop(ac.currentTime + 0.03); } catch { /* schon aus */ } }
  }

  const plopp = (f, v) => { // sattes Plopp mit Klick
    tone(f, f * 2.3, 0.09, v);
    noise(3200, 1600, 0.025, v * 0.5, { q: 2 });
  };
  function drumHit(wait) {
    tone(160, 40, 0.55, 0.6, { wait });
    noise(2000, 130, 0.4, 0.34, { wait, q: 0.7, type: 'lowpass' });
  }
  function fanfare(notes, vol, start, mine) {
    notes.forEach((f, i) => {
      const last = i === notes.length - 1, wait = start + i * 0.11;
      tone(f, f, last ? 0.6 : 0.18, vol, { type: 'triangle', wait, attack: 0.012 });
      if (mine) tone(f / 2, f / 2, last ? 0.6 : 0.16, vol * 0.5, { type: 'triangle', wait, attack: 0.012 });
    });
  }
  function sadHorn(wait, vol) { // zwei Schritte abwärts
    horn(294, 285, 0.22, vol, wait);
    horn(247, 208, 0.55, vol, wait + 0.24, 5);
  }

  function ergebnis(e) {
    const w = 0.3; // ein Atemzug, bis die Balken wachsen
    const mine = e.me === 'sieg', lost = e.me === 'niederlage';
    if (e.walkover) { // kurz und trocken
      tone(420, 300, 0.07, 0.24, { type: 'square', wait: w });
      noise(900, 500, 0.06, 0.22, { wait: w, q: 3 });
      if (lost) sadHorn(w + 0.25, 0.1);
      return;
    }
    if (e.tie) { // Wah-wah
      horn(233, 220, 0.3, 0.17, w);
      horn(220, 155, 0.75, 0.17, w + 0.34, 8);
      return;
    }
    if (e.sweep) {
      for (let i = 0; i < 9; i++) noise(1500, 900, 0.05, 0.08 + i * 0.022, { wait: w + i * 0.045, q: 0.9 }); // Wirbel
      const hit = w + 0.44;
      drumHit(hit);
      noise(7000, 4000, 1.1, 0.13, { wait: hit, type: 'highpass', q: 0.5 }); // Becken
      fanfare([523, 659, 784], 0.17, hit + 0.02, true);
      for (const f of [523, 659, 784, 1047]) tone(f, f, 1.15, mine ? 0.15 : 0.12, { type: 'triangle', wait: hit + 0.36, attack: 0.02 });
      tone(131, 131, 1.1, 0.24, { wait: hit + 0.36 });
      [2093, 2637, 3136, 3520, 4186, 3136, 3520, 4186].forEach((f, i) =>
        tone(f, f, 0.2, 0.07, { wait: hit + 0.42 + i * 0.07, pan: i % 2 ? 0.6 : -0.6 })); // Glitzern
      if (lost) sadHorn(hit + 1.35, 0.12);
      return;
    }
    drumHit(w);
    if (lost) return sadHorn(w + 0.25, 0.15);
    fanfare(mine ? [523, 659, 784, 1047] : [659, 784, 1047], mine ? 0.27 : 0.16, w + 0.14, mine);
    if (mine) {
      tone(1568, 1568, 0.45, 0.09, { wait: w + 0.5 });
      noise(7000, 5000, 0.5, 0.07, { wait: w + 0.47, type: 'highpass', q: 0.5 });
    }
  }

  stand.on('ui:abschicken', () => now(() => {
    plopp(300, 0.42);
    tone(880, 880, 0.14, 0.16, { type: 'triangle', wait: 0.08 });
  }));
  stand.on('ui:stimme', ({ side }) => now(() => {
    plopp(side ? 420 : 360, 0.4);
    tone(side ? 990 : 830, side ? 990 : 830, 0.1, 0.12, { type: 'triangle', wait: 0.07, pan: side ? 0.4 : -0.4 });
  }));
  stand.on('ui:fehler', () => now(() => {
    tone(200, 170, 0.11, 0.3, { type: 'triangle' });
    tone(165, 130, 0.18, 0.32, { type: 'triangle', wait: 0.11 });
  }));
  stand.on('fertig', d => {
    if (d.me || performance.now() - lastOther < 70) return;
    lastOther = performance.now();
    tone(900, 540, 0.04, 0.09, { type: 'triangle' });
  });
  stand.on('runde', () => {
    noise(600, 2600, 0.24, 0.1, { attack: 0.09 });
    [392, 523, 784].forEach((f, i) => tone(f, f, i === 2 ? 0.34 : 0.14, 0.18, { type: 'triangle', wait: 0.08 + i * 0.11 }));
  });
  stand.on('duell', () => {
    noise(400, 2200, 0.22, 0.11, { attack: 0.1 });
    tone(587, 587, 0.1, 0.15, { type: 'triangle', wait: 0.12 });
    tone(880, 880, 0.24, 0.16, { type: 'triangle', wait: 0.21 });
  });
  stand.on('aufdecken', ({ side }) => { // links tiefer, rechts heller
    const pan = side ? 0.75 : -0.75;
    noise(side ? 3000 : 1900, side ? 1800 : 1100, 0.045, 0.4, { q: 2, pan });
    tone(side ? 230 : 170, side ? 110 : 75, 0.16, 0.45, { pan });
    tone(side ? 740 : 554, side ? 740 : 554, 0.18, 0.13, { type: 'triangle', wait: 0.06, pan });
  });
  stand.on('wahl', () => { // kurzer Gong
    tone(392, 390, 0.9, 0.22);
    tone(1082, 1078, 0.45, 0.07);
    tone(196, 196, 0.6, 0.14);
    noise(900, 700, 0.05, 0.12, { q: 2 });
  });
  stand.on('sekunde', ({ sec }) => { // 5..1: abwechselnd Tick und Tack, lauter und höher, ab 2 doppelt
    const hot = 5 - sec, f = (sec % 2 ? 820 : 640) + hot * 110, v = 0.12 + hot * 0.035;
    tone(f, f * 0.8, 0.05, v, { type: 'triangle' });
    tone(f / 4, f / 5, 0.09, v * 1.2);
    if (sec <= 2) tone(f * 1.12, f * 0.9, 0.04, v * 0.7, { type: 'triangle', wait: sec === 1 ? 0.25 : 0.5 });
  });
  stand.on('ergebnis', ergebnis);

  const listen = (target, name, fn) => {
    target.addEventListener(name, fn, true);
    offs.push(() => target.removeEventListener(name, fn, true));
  };
  listen(globalThis, 'pointerdown', wake);
  listen(globalThis, 'keydown', wake);
  listen(globalThis, 'kellerkinder-ton', () => {
    if (sound.on) wake();
    if (!bus) return;
    bus.gain.cancelScheduledValues(ac.currentTime);
    bus.gain.setTargetAtTime(sound.on ? 1 : 0, ac.currentTime, 0.008);
    if (!sound.on) silence(); // sonst kämen geplante Töne nach dem Wiedereinschalten
  });
  listen(document, 'visibilitychange', () => { if (document.hidden) silence(); });

  stand.on('ende', () => {
    for (const off of offs.splice(0)) off();
    if (bus) {
      bus.gain.setTargetAtTime(0, ac.currentTime, 0.008);
      silence();
      const old = bus;
      setTimeout(() => old.disconnect(), 80);
      bus = null;
    }
    alive = false;
  });
  wake();
}
