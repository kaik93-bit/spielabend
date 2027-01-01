// Kleine Helfer. html`...` maskiert alle eingesetzten Werte automatisch.
class Raw { constructor(s) { this.s = s; } }
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const one = x => x instanceof Raw ? x.s
  : x == null || x === false ? ''
  : String(x).replace(/[&<>"']/g, c => MAP[c]);

export function html(parts, ...values) {
  let out = parts[0];
  values.forEach((v, i) => { out += (Array.isArray(v) ? v.map(one).join('') : one(v)) + parts[i + 1]; });
  return new Raw(out);
}
export const put = (el, raw) => { el.innerHTML = one(raw); };
export const $ = (sel, root = document) => root.querySelector(sel);

export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const pick = list => list[Math.floor(Math.random() * list.length)];

// Takt, der auch weiterläuft, wenn der Tab im Hintergrund ist (dort bremst der Browser setInterval).
// Gibt eine Funktion zum Anhalten zurück.
export function ticker(ms, fn) {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${+ms})`], { type: 'text/javascript' }));
    const w = new Worker(url);
    w.onmessage = fn;
    return () => { w.terminate(); URL.revokeObjectURL(url); };
  } catch {
    const id = setInterval(fn, ms);
    return () => clearInterval(id);
  }
}

export const text = (v, max) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';

// Zum Vergleichen von Antworten: "Öl-Fass" == "oelfass"
export const norm = s => s.toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .normalize('NFD').replace(/[^a-z0-9]/g, '');

// Tippfehler zählen. Zwei vertauschte Nachbarn sind ein Fehler: "puzzel" ist nah an "puzzle".
export function distance(a, b) {
  let old, row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], old[j - 2] + 1);
    }
    old = row;
    row = next;
  }
  return row[b.length];
}

export const COLORS = ['#e63b2e', '#1f5fd0', '#128a5a', '#8a3fb5', '#e0701a', '#d6317f',
  '#0d8c9c', '#7a4a21', '#4a5568', '#6b8e12', '#b3204d', '#3a3fae'];

// Die Spielfigur: Avatar jedes Mitspielers
export function pawn(colorIndex, cls = '') {
  const c = COLORS[colorIndex % COLORS.length];
  const mouth = ['M42 43Q50 51 58 43', 'M43 45H57', 'M42 42Q50 54 58 42Z', 'M45 46Q50 41 56 45'][colorIndex % 4];
  const look = [[2, 1], [-2, 0], [0, 2], [2, -1], [-1, 2]][colorIndex % 5];
  return html`<svg class="pawn ${cls}" viewBox="0 0 100 130" aria-hidden="true">
    <ellipse cx="54" cy="121" rx="42" ry="7" fill="#1d1a2b" opacity=".18"/>
    <path fill="${c}" d="M50 44C66 60 70 88 84 108Q88 122 74 122H26Q12 122 16 108C30 88 34 60 50 44Z"/>
    <path fill="#000" opacity=".18" d="M60 58C68 80 74 96 84 108Q88 122 74 122H58C70 104 68 82 60 58Z"/>
    <circle cx="50" cy="32" r="25" fill="${c}"/>
    <path fill="#000" opacity=".18" d="M58 8.400A25 25 0 0 1 58 55.600A34 34 0 0 0 58 8.400Z"/>
    <path fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round" d="M31 25Q34 16 42 13"/>
    <circle cx="41" cy="30" r="7" fill="#fff"/><circle cx="59" cy="30" r="7" fill="#fff"/>
    <circle cx="${41 + look[0]}" cy="${30 + look[1]}" r="3.500" fill="#1d1a2b"/>
    <circle cx="${59 + look[0]}" cy="${30 + look[1]}" r="3.500" fill="#1d1a2b"/>
    <path d="${mouth}" fill="none" stroke="#1d1a2b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}
