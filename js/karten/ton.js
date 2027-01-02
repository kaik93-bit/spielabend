// Keller-Karten: alle Töne, live mit Web Audio. Der Ton-Schalter ist der gemeinsame aus der Kopfzeile.
import { sound } from '../sauger/ton.js';
import { karteVon } from './deck.js';

// Ein AudioContext für die ganze Seite, jedes createTon bekommt nur einen eigenen Regler
let ac = null, out = null, grain = null;
const VOLUME = 0.35, MAX = 24, LEISE = 18; // Quellen gleichzeitig; Nebengeräusche lassen Platz für Wichtiges
const NOTE = { rot: 523, gelb: 659, gruen: 784, blau: 440 };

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
  let alive = true, bus = null;
  const live = new Set(), offs = [], zuletzt = {};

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
  // Drossel für schnelle Folgen
  function frei(name, ms) {
    const t = performance.now();
    if (t - (zuletzt[name] ?? -1e9) < ms) return false;
    zuletzt[name] = t;
    return true;
  }

  // Quelle merken, damit Stumm, Pause, Tab-Wechsel und Ende sie erwischen
  function run(src, nodes, t, len, offset = 0) {
    if (!bus) { bus = ac.createGain(); bus.connect(out); }
    nodes.at(-1).connect(bus);
    live.add(src);
    src.onended = () => { live.delete(src); src.disconnect(); for (const n of nodes) n.disconnect(); };
    if (offset) src.start(t, offset);
    else src.start(t);
    src.stop(t + len + 0.02);
  }
  const room = max => ready() && live.size < max;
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
  // Stereo: Wanderung von a nach b (-1 links, 1 rechts)
  function pan(t, len, [a, b]) {
    const p = ac.createStereoPanner();
    p.pan.setValueAtTime(a, t);
    p.pan.linearRampToValueAtTime(b, t + len);
    return p;
  }
  function tone(from, to, len, vol, { type = 'sine', wait = 0, attack = 0.004, max = MAX } = {}) {
    if (!room(max)) return;
    const t = ac.currentTime + wait, o = ac.createOscillator(), g = envelope(t, len, vol, attack);
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    o.connect(g);
    run(o, [g], t, len);
  }
  function noise(from, to, len, vol, { q = 1.2, wait = 0, type = 'bandpass', attack = 0.003, seite, max = MAX } = {}) {
    if (!room(max)) return;
    const t = ac.currentTime + wait, s = ac.createBufferSource(), f = filter(type, q, t, from, to, len), g = envelope(t, len, vol, attack);
    const nodes = seite ? [f, g, pan(t, len, seite)] : [f, g];
    s.buffer = grain;
    s.connect(f);
    for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i]);
    run(s, nodes, t, len, Math.random() * 0.3);
  }
  // Mehrere Karten hintereinander: eine Rauschquelle, ein Puls je Karte
  function folge(anzahl, abstand, from, to, vol, { wait = 0, max = LEISE } = {}) {
    if (!room(max)) return;
    const t = ac.currentTime + wait, len = anzahl * abstand + 0.04, s = ac.createBufferSource(), f = filter('bandpass', 1.1, t, from, to, len), g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    for (let i = 0; i < anzahl; i++) {
      const at = t + i * abstand;
      g.gain.setValueAtTime(0.001, at);
      g.gain.linearRampToValueAtTime(vol * (0.8 + Math.random() * 0.35), at + Math.min(0.012, abstand * 0.4));
      g.gain.exponentialRampToValueAtTime(0.001, at + abstand * 0.95);
    }
    g.gain.linearRampToValueAtTime(0, t + len);
    s.buffer = grain;
    s.connect(f).connect(g);
    run(s, [f, g], t, len);
  }
  // Alarm: eine Quelle, abwechselnd hoch und tief
  function alarm(f, stoesse, takt, vol) {
    if (!room(MAX)) return;
    const t = ac.currentTime + 0.09, len = stoesse * takt, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'square';
    g.gain.setValueAtTime(0, t);
    for (let i = 0; i < stoesse; i++) {
      const at = t + i * takt;
      o.frequency.setValueAtTime(i % 2 ? f * 0.75 : f, at);
      g.gain.setValueAtTime(0.001, at);
      g.gain.linearRampToValueAtTime(vol, at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, at + takt * 0.95);
    }
    g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(g);
    run(o, [g], t, len);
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

  const note = (f, len, vol, wait = 0, max) => tone(f, f, len, vol, { type: 'triangle', wait, attack: 0.01, max });
  const klick = (f, vol = 0.09) => tone(f, f * 0.7, 0.035, vol, { type: 'triangle', max: LEISE });

  stand.on('leg', ({ me, k, f, rein }) => {
    if (!frei(me ? 'legIch' : 'leg', 70)) return;
    const v = me ? 1 : 0.6, hoch = 0.9 + Math.random() * 0.22;
    noise(3400 * hoch, 1500 * hoch, 0.055, 0.65 * v, { q: 0.9, max: LEISE }); // Flip
    tone(230 * hoch, 90, 0.06, 0.45 * v, { wait: 0.028, max: LEISE });        // trockener Aufschlag
    noise(1500 * hoch, 500, 0.03, 0.2 * v, { wait: 0.028, type: 'lowpass', max: LEISE });
    if (rein) noise(500, 5200, 0.17, 0.24 * v, { attack: 0.07 });
    // Note zur gewählten Farbe (auch wenn sie gleich bleibt)
    if (karteVon(k)?.f === null && NOTE[f]) { note(NOTE[f], 0.2, 0.15 * v, 0.1); note(NOTE[f] * 1.5, 0.24, 0.08 * v, 0.17); }
  });
  stand.on('zieh', ({ me, z, grund, karten }) => {
    if (!frei(me ? 'ziehIch' : 'zieh', 90)) return;
    const n = Math.min(Math.max(Number(z) || karten?.length || 1, 1), 8), v = me ? 1 : 0.55;
    folge(n, 0.085, 1900, 2600, 0.55 * v);
    if (grund !== 'strafe') return;
    const wait = n * 0.085 + 0.03;
    tone(130, 45, 0.22, 0.55 * v, { wait });
    noise(600, 130, 0.14, 0.32 * v, { wait, q: 0.7, type: 'lowpass' });
  });
  stand.on('geben', () => folge(8, 0.13, 2600, 2000, 0.34));
  stand.on('mischen', () => { folge(16, 0.028, 1600, 3600, 0.3); noise(900, 3000, 0.12, 0.1, { wait: 0.47, max: LEISE }); });

  stand.on('dreh', ({ r }) => {
    if (!frei('dreh', 150)) return;
    const a = r === -1 ? 0.85 : -0.85;
    noise(450, 3000, 0.32, 0.3, { attack: 0.13, q: 1.8, seite: [a, -a] });
    tone(330, 660, 0.22, 0.09, { type: 'triangle', wait: 0.04, attack: 0.05 });
  });
  stand.on('aussetzen', () => {
    if (!frei('aussetzen', 150)) return;
    tone(520, 130, 0.13, 0.34, { wait: 0.09 });
    noise(1800, 600, 0.025, 0.12, { wait: 0.09 });
  });
  stand.on('passt', ({ me }) => { if (frei('passt', 200)) tone(300, 230, 0.06, me ? 0.07 : 0.035, { max: LEISE }); });
  const kreuz = () => { // zwei gegenläufige Swooshs
    if (!frei('kreuz', 150)) return;
    noise(500, 3200, 0.34, 0.24, { wait: 0.08, attack: 0.14, q: 1.8, seite: [-0.9, 0.9] });
    noise(3200, 500, 0.34, 0.24, { wait: 0.08, attack: 0.14, q: 1.8, seite: [0.9, -0.9] });
  };
  stand.on('tausch', kreuz);
  stand.on('rotation', kreuz);

  // Strafe wächst: von 2 bis 12 tiefer, länger, mehr Alarmstöße
  stand.on('strafe', ({ n, vorher }) => {
    if (!(n > vorher)) return;
    const h = Math.min(Math.max((n - 2) / 10, 0), 1), len = 0.38 + h * 0.42;
    tone(150 - h * 40, 44 - h * 8, len, 0.42 + h * 0.2, { wait: 0.06, attack: 0.012 });
    tone(300 - h * 70, 90 - h * 20, len * 0.7, 0.1 + h * 0.07, { type: 'triangle', wait: 0.06 }); // hörbar auch auf kleinen Boxen
    alarm(370 + h * 260, 3 + Math.round(h * 5), 0.085 - h * 0.025, 0.07 + h * 0.05);
  });

  stand.on('ruf', ({ me }) => {
    const v = me ? 1 : 0.55;
    [784, 1175, 1568].forEach((f, i) => note(f, i === 2 ? 0.34 : 0.1, 0.24 * v, i * 0.075));
    tone(392, 392, 0.3, 0.12 * v);
  });
  stand.on('erwischt', () => { // Buzzer, danach ein schlaffes „Määh“
    tone(155, 148, 0.34, 0.2, { type: 'sawtooth' });
    tone(163, 156, 0.34, 0.15, { type: 'square' });
    tone(330, 150, 0.3, 0.14, { type: 'sawtooth', wait: 0.37 });
    tone(247, 112, 0.3, 0.14, { type: 'triangle', wait: 0.37 });
  });

  stand.on('dran', ({ me }) => {
    if (!me || !frei('dran', 400)) return;
    note(659, 0.12, 0.13, 0.16);
    note(988, 0.24, 0.13, 0.25);
  });
  stand.on('sekunde', ({ sec }) => {
    if (!stand.view.ich) return;
    const hot = 5 - sec, f = 720 + hot * 110, v = 0.1 + hot * 0.025;
    tone(f, f * 0.8, 0.05, v, { type: 'triangle' });
    tone(f / 4, f / 5, 0.07, v);
  });
  stand.on('ergebnis', ({ me }) => {
    const w = 0.4; // die letzte Karte klingt erst aus
    if (!me) { note(440, 0.16, 0.15, w); note(554, 0.34, 0.15, w + 0.13); return; }
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => {
      const wait = w + [0, 0.11, 0.22, 0.33, 0.52, 0.63, 0.74][i], len = i === 6 ? 0.7 : i === 3 ? 0.18 : 0.12;
      note(f, len, 0.22, wait);
      if (i % 3 === 0) tone(f / 2, f / 2, i === 6 ? 0.65 : 0.4, 0.11, { wait }); // Bass auf 1, 4, 7
    });
  });

  // Klicks sofort und leise, der eigentliche Ton kommt mit dem Ereignis
  stand.on('ui:legen', () => now(() => klick(900)));
  stand.on('ui:ziehen', () => now(() => klick(560)));
  stand.on('ui:rufen', () => now(() => klick(1200)));
  stand.on('ui:fangen', () => now(() => klick(420, 0.09)));
  stand.on('ui:farbe', () => now(() => klick(740)));
  stand.on('ui:sortieren', () => now(() => { if (frei('sortieren', 150)) folge(7, 0.032, 1500, 4200, 0.34); }));
  stand.on('ui:fehler', () => now(() => {
    if (!frei('fehler', 150)) return;
    tone(190, 160, 0.08, 0.24, { type: 'triangle' });
    tone(150, 115, 0.13, 0.26, { type: 'triangle', wait: 0.09 });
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
