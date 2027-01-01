// Schätz-Duell: kurzer Beat zu jeder Musikfrage. Hier entstehen nur die Noten, gespielt werden sie in ton.js.
// Alles ist gewürfelt und keinem Song nachgebaut. Das Tempo kommt vom Stil und verrät nie die Antwort.
const STYLES = { // bpm: Grundtempo, hinzu kommen 0 bis 5. lead/bass: Klangfarbe. drums: je Sechzehntel
  pop: { bpm: 112, lead: 'triangle', bass: 'triangle', dur: true, kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', tune: 0.5 },
  rock: { bpm: 140, lead: 'sawtooth', bass: 'sawtooth', dur: false, kick: 'x..x..x.x..x....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', tune: 0.4 },
  techno: { bpm: 126, lead: 'square', bass: 'sawtooth', dur: false, kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...xx', tune: 0.75 },
  hiphop: { bpm: 84, lead: 'sine', bass: 'sine', dur: false, kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.x.x.xxx.x.x.x.', tune: 0.3 },
  chip: { bpm: 150, lead: 'square', bass: 'square', dur: true, kick: 'x...x...x...x...', snare: '....x.......x.x.', hat: '', tune: 0.85 },
  anime: { bpm: 164, lead: 'sawtooth', bass: 'triangle', dur: true, kick: 'x...x..xx...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', tune: 0.65 },
  orchester: { bpm: 76, lead: 'sine', bass: 'triangle', dur: false, kick: 'x...............', snare: '', hat: '', tune: 0.45 },
};
export const BEATS = Object.keys(STYLES);
const DUR = { scale: [0, 2, 4, 7, 9], chords: [[0, 7, 9, 5], [0, 5, 7, 5], [9, 5, 0, 7]], third: c => (c === 9 ? 3 : 4) };
const MOLL = { scale: [0, 3, 5, 7, 10], chords: [[0, 8, 3, 10], [0, 5, 8, 7], [0, 10, 8, 10]], third: c => ([3, 8, 10].includes(c) ? 4 : 3) };

// Gleiche Frage, gleicher Beat bei allen
export function seedOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
// -> { bpm, ms, notes: [{ at, len (Sekunden), kind: 'kick'|'snare'|'hat'|'ton', f, vol, type }] }
export function makeBeat(style, seed) {
  const s = STYLES[style] ?? STYLES.pop, mode = s.dur ? DUR : MOLL;
  let x = seed >>> 0 || 1;
  const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  for (let i = 0; i < 4; i++) rnd();
  const bpm = s.bpm + Math.floor(rnd() * 6), step = 15 / bpm, bars = Math.max(2, Math.round(5 / (step * 16)));
  const root = 48 + Math.floor(rnd() * 8), chords = mode.chords[Math.floor(rnd() * mode.chords.length)];
  const hz = n => 440 * 2 ** ((n - 69) / 12), notes = [];
  const ton = (at, len, n, vol, type) => notes.push({ at, len, kind: 'ton', f: hz(n), vol, type });
  // Ein Motiv über einen Takt, das sich wiederholt: so klingt es nach Lied und nicht nach Zufall
  const motif = Array.from({ length: 16 }, (_, i) => (rnd() < (i % 4 === 0 ? 0.9 : i % 2 ? s.tune * 0.45 : s.tune) ? Math.floor(rnd() * 6) : -1));
  const loud = s.lead === 'triangle' || s.lead === 'sine' ? 0.17 : 0.06, low = s.bass === 'triangle' || s.bass === 'sine' ? 0.32 : 0.11;
  for (let b = 0; b < bars; b++) {
    const chord = chords[b % chords.length];
    for (let i = 0; i < 16; i++) {
      const at = (b * 16 + i) * step;
      if (s.kick[i] === 'x') notes.push({ at, len: 0.18, kind: 'kick', vol: 0.5 });
      if (s.snare[i] === 'x') notes.push({ at, len: 0.13, kind: 'snare', vol: 0.24 });
      if (s.hat[i] === 'x') notes.push({ at, len: 0.04, kind: 'hat', vol: 0.1 });
      if (i % 4 === (style === 'techno' ? 2 : 0)) ton(at, step * 3, root - 12 + (chord > 7 ? chord - 12 : chord), low, s.bass);
      if (motif[i] >= 0) ton(at, step * (style === 'orchester' ? 5 : 1.8), root + 12 + mode.scale[motif[i] % 5] + 12 * Math.floor(motif[i] / 5), loud, s.lead);
    }
    for (const n of [0, mode.third(chord), 7]) ton(b * 16 * step, step * 15, root + chord + n - (chord > 7 ? 12 : 0), 0.045, 'triangle');
  }
  const end = bars * 16 * step;
  for (const n of [0, 7, 12]) ton(end, 0.7, root + n, 0.09, 'triangle');
  return { bpm, ms: Math.round((end + 0.7) * 1000), notes };
}
