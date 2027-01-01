// Geräusche, live erzeugt mit Web Audio. Keine Dateien nötig.
const KEY = 'kellerkinder-ton';
let ac, out, hum, on = true;
try { on = localStorage.getItem(KEY) !== 'aus'; } catch { /* privates Fenster */ }

function wake() {
  if (!on) return null;
  if (!ac) {
    try { ac = new AudioContext(); } catch { return null; }
    out = ac.createDynamicsCompressor();
    const vol = ac.createGain();
    vol.gain.value = 0.35;
    out.connect(vol).connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac.state === 'running' ? ac : null;
}
function tone(from, to, len, vol, type = 'sine', wait = 0) {
  if (!wake()) return;
  const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + len);
}
// Rauschen durch einen wandernden Filter: Swoosh
let grain;
function noise(from, to, len, vol, q = 1.2, wait = 0) {
  if (!wake()) return;
  if (!grain) {
    grain = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = grain.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ac.currentTime + wait, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = grain;
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + len * 0.35);
  g.gain.linearRampToValueAtTime(0.0001, t + len);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.3, len + 0.02);
}
const STAIR = [0, 2, 4, 7, 9]; // Tonleiter ohne schiefe Töne
let lastPlop = 0, row = 0;
export const sound = {
  get on() { return on; },
  toggle() {
    on = !on;
    try { localStorage.setItem(KEY, on ? 'an' : 'aus'); } catch { /* privates Fenster */ }
    if (!on) this.quiet(); else wake();
    globalThis.dispatchEvent?.(new Event('kellerkinder-ton'));
    return on;
  },
  wake,
  // Zweimal leise auf Holz klopfen
  knock() { for (const [w, v] of [[0, 0.34], [0.12, 0.24]]) { tone(210, 95, 0.075, v, 'sine', w); tone(900, 300, 0.018, v * 0.3, 'triangle', w); } },
  // Klinke, dann knarrt die Tür: ein ruckelnder, gefilterter Sägezahn
  creak() {
    if (!wake()) return;
    tone(1500, 500, 0.03, 0.2, 'triangle');
    tone(260, 120, 0.06, 0.25, 'sine', 0.03);
    const t = ac.currentTime + 0.07, len = 0.62, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth';
    f.type = 'bandpass';
    f.Q.value = 7;
    f.frequency.setValueAtTime(620, t);
    f.frequency.linearRampToValueAtTime(1350, t + len);
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i <= 15; i++) {
      const at = t + len * i / 15;
      o.frequency.linearRampToValueAtTime(58 + i * 4.5 + Math.random() * 26, at + 0.001);
      g.gain.linearRampToValueAtTime((i % 2 ? 0.5 : 0.2) * Math.sin(Math.PI * (i + 0.6) / 16.2), at + 0.001);
    }
    g.gain.linearRampToValueAtTime(0.0001, t + len + 0.05);
    o.connect(f).connect(g).connect(out);
    o.start(t);
    o.stop(t + len + 0.06);
  },
  // Der Spion: Akte auf, Akte zu, Abstimmung beginnt. Für alle gleich, damit das Mikro niemanden verrät.
  flip() { this.swish(); tone(150, 85, 0.1, 0.3, 'sine', 0.24); },
  shut() { tone(420, 150, 0.09, 0.14, 'triangle'); tone(125, 55, 0.16, 0.42, 'sine', 0.06); },
  ballot() { tone(196, 194, 0.9, 0.3, 'triangle'); tone(392, 390, 0.7, 0.2, 'sine'); tone(147, 145, 1.2, 0.34, 'triangle', 0.32); tone(294, 292, 1, 0.2, 'sine', 0.32); },
  // Blitzquiz: Taste rastet ein, Frage vorbei, richtig, falsch
  lock() { tone(190, 95, 0.07, 0.36, 'sine'); tone(740, 990, 0.09, 0.16, 'triangle', 0.03); },
  gong() { tone(330, 326, 0.4, 0.22, 'triangle'); tone(660, 655, 0.3, 0.1, 'sine'); },
  right() { [659, 880, 1319].forEach((f, i) => tone(f, f, 0.26, 0.24, 'triangle', 0.16 + i * 0.08)); },
  wrong() { tone(233, 220, 0.2, 0.2, 'square', 0.16); tone(175, 150, 0.36, 0.22, 'square', 0.36); },
  // Stadt Land Fluss, Prüfen: loben, anzweifeln, nächste Kategorie
  praise() { [988, 1319, 1760].forEach((f, i) => tone(f, f, 0.16, 0.17, 'sine', i * 0.05)); },
  doubt() { tone(300, 230, 0.13, 0.26, 'triangle'); tone(240, 165, 0.2, 0.26, 'triangle', 0.12); },
  page() { this.swish(); tone(587, 587, 0.16, 0.14, 'triangle', 0.12); },
  // Karte wechseln: kurzes Rauschen wie eine gezogene Spielkarte, dann ein weiches Plopp
  swish() {
    if (!wake()) return;
    const len = Math.round(ac.sampleRate * 0.16), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len) ** 2;
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
    src.buffer = buf;
    f.type = 'bandpass';
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(700, t);
    f.frequency.exponentialRampToValueAtTime(3200, t + 0.15);
    g.gain.value = 0.4;
    src.connect(f).connect(g).connect(out);
    src.start(t);
    tone(300, 520, 0.09, 0.2, 'sine', 0.1);
  },
  // Leiser Klick für Knöpfe; strong für die wichtigen. Beim allerersten Klick muss der Ton erst anlaufen.
  click(strong) {
    if (!on) return;
    const play = () => { if (strong) { tone(330, 350, 0.09, 0.2, 'triangle'); tone(495, 520, 0.14, 0.2, 'triangle', 0.06); } else tone(620, 420, 0.05, 0.16, 'triangle'); };
    if (wake()) play(); else ac?.resume().then(play, () => {});
  },
  // Einladung an Discord verschickt: kurzer Klick, dann saust sie davon
  send() { tone(620, 420, 0.04, 0.16, 'triangle'); noise(600, 3600, 0.24, 0.16, 1.2, 0.03); tone(660, 660, 0.1, 0.16, 'sine', 0.12); tone(990, 990, 0.2, 0.18, 'sine', 0.2); },
  // Montagsmaler: Werkzeug wechseln, Blatt abwischen, Treffer (mine: selbst erraten), letzte Sekunden
  tool() { tone(880, 1180, 0.05, 0.13, 'triangle'); },
  wipe() { this.swish(); tone(520, 130, 0.22, 0.16, 'triangle', 0.02); },
  ping(mine) { (mine ? [784, 1047, 1568] : [1047, 1568]).forEach((f, i) => tone(f, f, 0.3, mine ? 0.26 : 0.18, 'sine', i * 0.08)); },
  tick(left) { const f = left <= 3 ? 1150 : 820; tone(f, f * 0.8, 0.05, left <= 3 ? 0.26 : 0.15, 'square'); },
  // Stadt Land Fluss: Walze rastet weiter, Buchstabe steht fest, Stopp
  reel() { tone(1300, 700, 0.028, 0.16, 'square'); },
  land() { [523, 784, 1047].forEach((f, i) => tone(f, f, 0.28, 0.24, 'triangle', i * 0.07)); },
  buzzer() { tone(165, 150, 0.65, 0.42, 'sawtooth'); tone(172, 156, 0.65, 0.3, 'square'); },
  // Weiches Plopp mit Swoosh: je größer das Ding, desto tiefer; in einer Serie klettert der Ton die Leiter hoch
  plop(tier) {
    if (performance.now() - lastPlop < 45) return;
    const now = performance.now();
    row = now - lastPlop < 1100 ? row + 1 : 0;
    lastPlop = now;
    const n = row < 13 ? row : 8 + (row - 13) % 5, f = (330 - tier * 32) * 2 ** (Math.floor(n / 5) + STAIR[n % 5] / 12);
    noise(500 + n * 60, 1700 + n * 130, 0.11 + tier * 0.03, 0.13);
    tone(f * 0.6, f * 1.25, 0.1 + tier * 0.025, 0.3, 'sine', 0.02);
    tone(f * 2.5, f * 2.5, 0.05, 0.05, 'sine', 0.06);
  },
  gold() { [880, 1175, 1568].forEach((f, i) => tone(f, f, 0.22, 0.22, 'triangle', i * 0.06)); },
  // Kaufen: satter Schlag, dann klingelt die Kasse. Von Mitspielern nur leise.
  buy(mine = true) {
    const v = mine ? 1 : 0.35;
    tone(170, 52, 0.2, 0.6 * v, 'sine');
    noise(2600, 900, 0.07, 0.2 * v);
    [523, 784, 1047].forEach((f, i) => tone(f, f, 0.3, 0.17 * v, 'triangle', 0.05 + i * 0.045));
    tone(2093, 2093, 0.35, 0.07 * v, 'sine', 0.18);
  },
  no() { tone(180, 130, 0.14, 0.2, 'square'); },
  // Zünden, aufheulen, Luftstoß
  turbo() {
    tone(120, 45, 0.22, 0.6, 'sine');
    tone(95, 520, 0.6, 0.16, 'sawtooth', 0.03);
    tone(142, 780, 0.6, 0.1, 'sawtooth', 0.03);
    noise(300, 4200, 0.75, 0.5, 0.8);
    noise(3200, 700, 0.6, 0.2, 0.8, 0.6);
  },
  magnet() { tone(900, 90, 0.6, 0.3, 'sawtooth'); },
  boss() { [0, 0.35, 0.7].forEach(w => tone(150, 85, 0.32, 0.4, 'sawtooth', w)); },
  hit() { tone(200, 40, 0.3, 0.5, 'square'); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.35, 0.28, 'triangle', i * 0.1)); },
  // Dauerbrummen des Saugers, wird beim Fahren lauter
  drive(speed) {
    if (!on || !ac || ac.state !== 'running') return;
    if (!hum) {
      const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = buf;
      src.loop = true;
      f.type = 'bandpass';
      f.Q.value = 1.2;
      g.gain.value = 0;
      src.connect(f).connect(g).connect(out);
      src.start();
      hum = { f, g };
    }
    hum.f.frequency.setTargetAtTime(260 + speed * 420, ac.currentTime, 0.12);
    hum.g.gain.setTargetAtTime(0.025 + speed * 0.05, ac.currentTime, 0.12);
  },
  quiet() { if (hum) hum.g.gain.setTargetAtTime(0, ac.currentTime, 0.05); },
};
