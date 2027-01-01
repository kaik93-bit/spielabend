// Schätz-Duell: alle Töne, live mit Web Audio. Der Ton-Schalter ist der gemeinsame aus der Kopfzeile.
import { sound } from '../sauger/ton.js';
import { makeBeat, seedOf } from './beat.js';

// Ein AudioContext für das ganze Spiel: createTon läuft bei jeder Frage neu und bekommt nur einen eigenen Regler
let ac = null, out = null, grain = null, drums = null;
const VOLUME = 0.35, ROLL_MAX = 12; // Sekunden: länger läuft der Wirbel nie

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
  drums = drumLoop();
  return ac;
}
// Eine Sekunde Trommelwirbel (16 Schläge), in Schleife. Schneller abgespielt wird er höher und dichter.
function drumLoop() {
  const rate = ac.sampleRate, buf = ac.createBuffer(1, rate, rate), d = buf.getChannelData(0), hits = 16;
  for (let n = 0; n < hits; n++) {
    const from = Math.floor((n + (n ? Math.random() * 0.12 : 0)) * rate / hits), amp = n % 2 ? 0.7 : 1;
    let low = 0;
    for (let i = 0; i < rate / hits * 1.6; i++) {
      const s = i / rate;
      low += (Math.random() * 2 - 1 - low) * 0.5;
      d[(from + i) % rate] += amp * Math.min(1, s / 0.002) * (low * Math.exp(-s / 0.016) + 0.5 * Math.sin(2 * Math.PI * 185 * s) * Math.exp(-s / 0.022));
    }
  }
  return buf;
}

export function createTon(stand) {
  let alive = true, bus = null, roll = null, teaser = null, into = null, lastTap = 0, lastFlip = 0, lastGet = 0;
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

  // Quelle merken, damit Stumm, Tab-Wechsel und Ende sie erwischen
  function keep(src, nodes) {
    const item = { src, nodes, into };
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
  function tone(from, to, len, vol, type = 'sine', wait = 0, attack = 0.004) {
    if (!ready()) return;
    const t = ac.currentTime + wait, o = ac.createOscillator(), g = envelope(t, len, vol, attack);
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    o.connect(g).connect(into ?? bus);
    keep(o, [o, g]);
    o.start(t);
    o.stop(t + len + 0.01);
  }
  function noise(from, to, len, vol, q = 1.2, wait = 0, type = 'bandpass', attack = 0.003) {
    if (!ready()) return;
    const t = ac.currentTime + wait, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = envelope(t, len, vol, attack);
    s.buffer = grain;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + len);
    s.connect(f).connect(g).connect(into ?? bus);
    keep(s, [s, f, g]);
    s.start(t, Math.random() * 0.4, len + 0.02);
  }

  // ---- Trommelwirbel mit steigendem Ton ----
  function startRoll() {
    if (roll || !ready()) return;
    const t = ac.currentTime, gain = ac.createGain(), drum = ac.createBufferSource(), drumVol = ac.createGain();
    const soft = ac.createBiquadFilter(), riseVol = ac.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + 0.35);
    gain.connect(bus);
    drum.buffer = drums;
    drum.loop = true;
    drumVol.gain.value = 0.2;
    drum.connect(drumVol).connect(gain);
    soft.type = 'lowpass';
    soft.frequency.value = 900;
    riseVol.gain.value = 0.05;
    soft.connect(riseVol).connect(gain);
    const oscs = [1, 1.008].map(detune => {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 98 * detune;
      o.connect(soft);
      return o;
    });
    const sources = [drum, ...oscs];
    roll = { gain, drum, drumVol, riseVol, soft, oscs, nodes: [gain, drum, drumVol, soft, riseVol, ...oscs] };
    for (const s of sources) { s.start(t); s.stop(t + ROLL_MAX); }
    const mine = roll;
    keep(drum, []);
    keep(oscs[1], []);
    keep(oscs[0], mine.nodes);
    oscs[0].addEventListener('ended', () => { if (roll === mine) roll = null; });
    stepRoll(0);
  }
  function stepRoll(p) { // p 0..1: wie viele Karten schon offen sind
    if (!roll) return;
    const t = ac.currentTime;
    roll.drum.playbackRate.setTargetAtTime(0.95 + p * 0.85, t, 0.12);
    roll.drumVol.gain.setTargetAtTime(0.2 + p * 0.16, t, 0.12);
    roll.riseVol.gain.setTargetAtTime(0.05 + p * 0.05, t, 0.15);
    roll.soft.frequency.setTargetAtTime(900 + p * 1500, t, 0.2);
    roll.oscs.forEach((o, i) => o.frequency.setTargetAtTime(98 * 2 ** (p * 1.6) * (i ? 1.008 : 1), t, 0.25));
  }
  function stopRoll(fade = 0.02, wait = 0) {
    if (!roll) return;
    const r = roll, t = ac.currentTime + wait;
    roll = null;
    r.gain.gain.cancelScheduledValues(t);
    r.gain.gain.setTargetAtTime(0, t, fade);
    for (const s of [r.drum, ...r.oscs]) { try { s.stop(t + fade * 5); } catch { /* schon aus */ } }
  }
  // ---- Beat zur Musikfrage: auf Knopfdruck, nur bei einem selbst ----
  function startBeat() {
    const v = stand.view;
    if (teaser || !v.beat || v.phase === 'auf' || !ready()) return;
    const { ms, notes } = makeBeat(v.beat, seedOf(v.q)), g = ac.createGain();
    g.gain.value = 0.8;
    g.connect(bus);
    into = g;
    for (const n of notes) {
      const at = n.at + 0.04;
      if (n.kind === 'kick') tone(140, 45, n.len, n.vol, 'sine', at);
      else if (n.kind === 'snare') noise(1900, 1300, n.len, n.vol, 0.8, at);
      else if (n.kind === 'hat') noise(7000, 8000, n.len, n.vol, 1, at, 'highpass');
      else tone(n.f, n.f, n.len, n.vol, n.type, at, 0.008);
    }
    into = null;
    teaser = { g, end: setTimeout(stopBeat, ms + 60) };
    stand.emit('beat', { on: true, ms });
  }
  function stopBeat() {
    if (!teaser) return;
    const { g, end } = teaser, t = ac.currentTime;
    teaser = null;
    clearTimeout(end);
    g.gain.setTargetAtTime(0, t, 0.015);
    for (const item of [...live]) if (item.into === g) { try { item.src.stop(t + 0.08); } catch { /* schon aus */ } }
    setTimeout(() => g.disconnect(), 150);
    stand.emit('beat', { on: false });
  }
  function silence() {
    stopBeat();
    stopRoll(0.008);
    for (const { src } of [...live]) { try { src.stop(ac.currentTime + 0.03); } catch { /* schon aus */ } }
  }

  function reveal(d) {
    stopRoll(0.008);
    const w = 0.12; // ein Atemzug
    if (!d.winners.length) { tone(392, 392, 0.35, 0.2, 'triangle', w); tone(330, 330, 0.55, 0.2, 'triangle', w + 0.18); return; }
    // Einschlag
    tone(150, 42, 0.5, 0.6, 'sine', w);
    noise(1800, 140, 0.35, 0.32, 0.7, w, 'lowpass');
    const mine = !!d.me?.win, exact = !!d.me?.exact;
    const v = mine ? 0.26 : 0.15, start = w + 0.22;
    tone(1319, 1319, 0.5, v, 'sine', start);
    tone(2637, 2637, 0.3, v * 0.25, 'sine', start);
    const notes = exact ? [523, 659, 784, 1047, 1319, 1568] : mine ? [523, 659, 784, 1047] : [659, 784, 1047];
    notes.forEach((f, i) => {
      const last = i === notes.length - 1;
      tone(f, f, last ? (exact ? 0.9 : 0.55) : 0.2, v, 'triangle', start + 0.12 + i * 0.1, 0.012);
      if (mine) tone(f / 2, f / 2, last ? 0.55 : 0.18, v * 0.5, 'triangle', start + 0.12 + i * 0.1, 0.012);
    });
    if (exact || stand.view.people.some(p => p.exact)) {
      const at = start + 0.12 + notes.length * 0.1;
      [2093, 2637, 3136, 2637, 3520].forEach((f, i) => tone(f, f, 0.18, exact ? 0.09 : 0.05, 'sine', at + i * 0.06));
    }
    // Weitester Tipp: dumpfes Plopp
    if (d.worst !== null) {
      const u = d.me?.worst ? 1 : 0.6;
      tone(230, 62, 0.22, 0.5 * u, 'sine', 1.15);
      noise(500, 120, 0.12, 0.25 * u, 0.8, 1.15, 'lowpass');
    }
  }

  stand.on('ui:taste', () => now(() => {
    if (performance.now() - lastTap < 30) return;
    lastTap = performance.now();
    tone(760, 620, 0.035, 0.07, 'triangle');
  }));
  stand.on('ui:tipp', () => now(() => { // sattes Einrasten
    tone(190, 70, 0.12, 0.5);
    noise(3000, 1400, 0.03, 0.25, 2);
    tone(660, 660, 0.09, 0.18, 'triangle', 0.04);
    tone(990, 990, 0.2, 0.2, 'triangle', 0.11);
  }));
  stand.on('ui:beat', () => {
    if (teaser) return stopBeat();
    if (!sound.on) return stand.emit('beat', { on: false, stumm: true });
    now(startBeat);
  });
  stand.on('ui:joker', d => now(() => {
    const [a, b] = d.on ? [520, 1040] : [620, 310];
    tone(a, a, 0.08, 0.17, 'triangle');
    tone(b, b, 0.16, 0.19, 'triangle', 0.07);
  }));
  stand.on('ui:fehler', () => now(() => { tone(200, 170, 0.11, 0.3, 'triangle'); tone(165, 130, 0.18, 0.32, 'triangle', 0.11); }));
  stand.on('getippt', d => {
    if (d.me || performance.now() - lastGet < 70) return;
    lastGet = performance.now();
    tone(900, 540, 0.04, 0.09, 'triangle');
  });
  stand.on('frage', () => {
    noise(600, 2600, 0.22, 0.1, 1.2, 0, 'bandpass', 0.09);
    tone(440, 440, 0.12, 0.16, 'triangle', 0.08);
    tone(660, 660, 0.28, 0.18, 'triangle', 0.18);
  });
  stand.on('sekunde', ({ sec }) => { // 5..1: höher, lauter, ab 2 doppelt
    const hot = 5 - sec, f = 760 + hot * 110, v = 0.12 + hot * 0.035;
    tone(f, f * 0.8, 0.05, v, 'triangle');
    tone(f / 4, f / 5, 0.09, v * 1.2);
    if (sec <= 2) tone(f * 1.12, f * 0.9, 0.04, v * 0.7, 'triangle', sec === 1 ? 0.25 : 0.5);
  });
  stand.on('buehne', () => { stopBeat(); wake(); startRoll(); });
  stand.on('aufdecken', d => {
    if (performance.now() - lastFlip > 60) { // Flip-Klack
      lastFlip = performance.now();
      noise(2400, 1500, 0.035, 0.34, 2.5);
      tone(320, 190, 0.06, 0.22, 'triangle', 0.02);
    }
    if (d.wild) tone(280, 130, 0.28, 0.14, 'triangle', 0.08);
    startRoll(); // falls unterwegs stumm oder im Hintergrund gewesen
    stepRoll(d.step / d.of);
    if (d.last) stopRoll(0.025, 0.4); // kurz hochdrehen, dann Stille bis zur Antwort
  });
  stand.on('wahr', d => { stopBeat(); reveal(d); });
  stand.on('stand', ({ view }) => { if (view.phase !== 'auf') stopRoll(); });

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
