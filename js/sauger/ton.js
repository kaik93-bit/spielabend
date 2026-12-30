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
let lastPlop = 0;
export const sound = {
  get on() { return on; },
  toggle() {
    on = !on;
    try { localStorage.setItem(KEY, on ? 'an' : 'aus'); } catch { /* privates Fenster */ }
    if (!on) this.quiet(); else wake();
    return on;
  },
  wake,
  // Leiser Klick für Knöpfe; strong für die wichtigen. Beim allerersten Klick muss der Ton erst anlaufen.
  click(strong) {
    if (!on) return;
    const play = () => { if (strong) { tone(330, 350, 0.09, 0.2, 'triangle'); tone(495, 520, 0.14, 0.2, 'triangle', 0.06); } else tone(620, 420, 0.05, 0.16, 'triangle'); };
    if (wake()) play(); else ac?.resume().then(play, () => {});
  },
  // je größer das Ding, desto tiefer; im Rausch klettert der Ton
  plop(tier, combo) {
    if (performance.now() - lastPlop < 45) return;
    lastPlop = performance.now();
    const f = (620 - tier * 75) * (1 + Math.min(combo, 40) * 0.012);
    tone(f * 0.55, f * 1.5, 0.09 + tier * 0.025, 0.3, 'sine');
  },
  gold() { [880, 1175, 1568].forEach((f, i) => tone(f, f, 0.22, 0.22, 'triangle', i * 0.06)); },
  buy() { tone(520, 540, 0.1, 0.25, 'triangle'); tone(780, 800, 0.16, 0.25, 'triangle', 0.07); },
  no() { tone(180, 130, 0.14, 0.2, 'square'); },
  turbo() { tone(140, 900, 0.5, 0.25, 'sawtooth'); },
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
