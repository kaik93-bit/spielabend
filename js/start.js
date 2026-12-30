// Startseite: Logo, schwebender Hintergrund und kippende Karten
import { html } from './util.js';

// ---- Logo ---- Eigene Buchstaben, 100 hoch, mit gekappten Ecken: [Breite, Pfad]
const ABC = {
  K: [90, 'M0 0H28V35L55 0H89L55 47 90 100H56L28 60V100H0Z'],
  E: [70, 'M0 0H70L62 26H28V38H60V62H28V74H70V88L58 100H12L0 88Z'],
  L: [66, 'M0 0H28V74H66V88L54 100H12L0 88Z'],
  R: [84, 'M0 0H66L82 16V48L69 61 84 100H54L41 67H28V100H0ZM28 25V44H49L54 39V30L49 25Z'],
  I: [28, 'M0 0H28V88L16 100H0Z'],
  N: [84, 'M0 0H28L56 46V0H84V88L72 100H56L28 54V100H0Z'],
  D: [82, 'M0 0H60L82 22V78L60 100H0ZM28 26V74H47L54 67V33L47 26Z'],
};
function word(letters, id, from, to, deep) {
  let x = 0;
  const parts = [...letters].map(l => { const [w, p] = ABC[l], at = x; x += w + 7; return html`<path transform="translate(${at})" d="${p}"/>`; });
  return html`<svg viewBox="-4 -6 ${x + 24} 122"><defs><linearGradient id="${id}" x2="0" y2="100" gradientUnits="userSpaceOnUse"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
    <g transform="translate(16) skewX(-9)" fill-rule="evenodd"><g fill="${deep}" transform="translate(5 8)">${parts}</g><g fill="url(#${id})">${parts}</g></g></svg>`;
}
export const logo = () => html`<h1 class="logo"><span class="sr">Kellerkinder</span><span aria-hidden="true">${word('KELLER', 'lg-o', '#ffc06b', '#ff6426', '#7c2a0c')}${word('KINDER', 'lg-g', '#8ff5bf', '#22b57b', '#0b4a35')}</span></h1>`;

// ---- Hintergrund ---- Dünne Linien, halb durchsichtig
const line = (box, inner) => html`<svg viewBox="${box}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${inner}</svg>`;
const dot = (x, y) => html`<circle cx="${x}" cy="${y}" r="3.500" fill="currentColor" stroke="none"/>`;
const cube = () => line('0 0 100 112', html`<path fill="currentColor" fill-opacity=".1" d="M50 4 94 30V82L50 108 6 82V30Z"/><path d="M6 30 50 56 94 30M50 56V108"/>${dot(50, 30)}${dot(20, 56)}${dot(36, 82)}${dot(28, 69)}${dot(64, 82)}${dot(80, 56)}`);
const card = suit => line('0 0 80 112', html`<rect x="3" y="3" width="74" height="106" rx="11" fill="currentColor" fill-opacity=".08"/><path fill="currentColor" fill-opacity=".45" d="${suit}"/><path d="M13 16h10M57 96h10"/>`);
const HEART = 'M40 76C22 62 18 54 18 46a11 11 0 0 1 22-3 11 11 0 0 1 22 3c0 8-4 16-22 30Z';
const DIAMOND = 'M40 32 59 56 40 80 21 56Z';
const letter = l => html`<svg viewBox="-3 -3 ${ABC[l][0] + 6} 106" fill="currentColor" fill-opacity=".1" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill-rule="evenodd"><path d="${ABC[l][1]}"/></svg>`;
const bubble = () => line('0 0 110 100', html`<path fill="currentColor" fill-opacity=".08" d="M18 4H92A14 14 0 0 1 106 18V58A14 14 0 0 1 92 72H50L28 94V72H18A14 14 0 0 1 4 58V18A14 14 0 0 1 18 4Z"/><path stroke-width="5" d="M44 29a11 11 0 1 1 17 9c-5 3-6 5-6 9"/>${dot(55, 58)}`);
// Bild, links %, oben %, Breite px, Farbe, Dauer s, Drehung
const SHAPES = [
  [cube, 7, 12, 128, 'o', 26, 9], [() => card(HEART), 85, 9, 104, 'g', 31, -12], [() => letter('K'), 17, 40, 62, 'g', 23, 14], [bubble, 73, 27, 78, 'o', 28, 8],
  [() => letter('R'), 3, 47, 78, 'g', 29, -10], [() => card(DIAMOND), 14, 70, 94, 'o', 34, 13], [cube, 87, 53, 150, 'g', 30, -8], [() => letter('D'), 79, 82, 68, 'o', 25, 12],
  [bubble, 21, 90, 84, 'g', 32, -9], [cube, 70, 89, 64, 'o', 22, 15], [() => letter('N'), 94, 36, 54, 'o', 27, -14],
];
const LIGHTS = Array.from({ length: 22 }, (_, i) => [(i * 61.8 + 4) % 100, (i * 37.3 + 9) % 100, 3 + i % 3 * 2, i % 3 ? 'g' : 'o', 14 + i * 7 % 13]);
// --t: Beim Neuzeichnen der Seite schwebt alles an derselben Stelle weiter
export const backdrop = () => html`<div class="sky" aria-hidden="true" style="--t:${-Math.round(performance.now())}ms">
  ${LIGHTS.map(([x, y, w, c, s]) => html`<i class="${c}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${w}px;height:${w}px;--s:${s}s"></i>`)}
  ${SHAPES.map(([art, x, y, w, c, s, r]) => html`<div class="${c}" style="left:${x}%;top:${y}%;width:${w}px;--s:${s}s;--r:${r}deg">${art()}</div>`)}</div>`;

// ---- Karten ---- kippen zur Maus hin, der Glanz folgt ihr
export function tilt(row) {
  if (!matchMedia('(hover:hover)').matches || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  for (const c of row.children) {
    c.onpointermove = e => {
      const b = c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
      c.style.setProperty('--x', x.toFixed(3));
      c.style.setProperty('--y', y.toFixed(3));
    };
    c.onpointerleave = () => { c.style.removeProperty('--x'); c.style.removeProperty('--y'); };
  }
}
