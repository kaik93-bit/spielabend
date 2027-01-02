// Keller-Karten: Kartenbild (cardRenderer). Alle Zeichen und Rücken liegen einmal als Vorlage in der Seite, jede Karte holt sie per <use>.
import { html } from '../util.js';
import { FARBNAME, karteVon, kartenName } from './deck.js';

// Je Farbe ein eigenes Zeichen (auch ohne Farbsehen lesbar): Flamme, Blitz, Blatt, Tropfen
export const ZEICHEN = { rot: 'flamme', gelb: 'blitz', gruen: 'blatt', blau: 'tropfen' };

const FORM = {
  flamme: 'M48 1C54 19 68 23 66 42C75 38 78 28 74 16C88 29 94 47 92 64C89 86 72 99 50 99C27 99 8 86 8 62C8 48 13 37 21 29C19 43 24 52 33 54C27 32 35 14 48 1ZM50 90C61 90 68 83 68 74C68 64 57 59 53 49C49 62 33 64 33 76C33 84 40 90 50 90Z',
  blitz: 'M44 1H80L59 35H87L26 99L41 55H14Z',
  blatt: 'M93 6C50 6 13 24 13 60C13 68 15 74 19 79L4 94L12 100L27 86C33 90 40 91 46 91C80 89 95 52 93 6ZM30 76C41 58 55 44 73 31L76 35C60 48 47 62 36 81Z',
  tropfen: 'M50 2C50 2 15 45 15 65C15 84 31 98 50 98S85 84 85 65C85 45 50 2 50 2ZM27 65C27 77 36 85 47 86V78C40 77 35 72 35 65Z',
};
const sym = (id, inhalt, box = '0 0 100 100') => `<symbol id="kk-${id}" viewBox="${box}">${inhalt}</symbol>`;
const u = (id, x, y, w, h = w, mehr = '') => `<use href="#kk-${id}" x="${x}" y="${y}" width="${w}" height="${h}" ${mehr}/>`;
const farbig = (f, x, y, s) => u(ZEICHEN[f], x, y, s, s, `style="color:var(--karten-${f})"`);

// Überspringen (Sprung über einen Punkt) und Richtungswechsel (Wende). --kk-r macht die Linien für den Neonrand dicker
const linie = d => `<path d="${d}" fill="none" style="stroke:currentColor;stroke-width:calc(13px + var(--kk-r,0px))" stroke-linecap="round"/>`;
const spitze = d => `<path d="${d}" fill="currentColor" style="stroke:currentColor;stroke-width:var(--kk-r,0px)" stroke-linejoin="round"/>`;

function ruecken_keller() {
  let steine = '';
  for (let y = 0, z = 0; y < 140; y += 14, z++) for (let x = z % 2 ? -13 : 0; x < 100; x += 26)
    steine += `<rect x="${x + 1}" y="${y + 1}" width="24" height="12" rx="2" fill="${['#b9481d', '#a63f19', '#c65524'][(z * 7 + (x + 13) / 13) % 3 | 0]}"/>`;
  return `<rect width="100" height="140" fill="#4a1c0c"/>${steine}
    <circle cx="50" cy="70" r="33" fill="#0e3b2c" stroke="#4be39a" stroke-width="4"/>
    <path d="M37 51H63Q72 70 63 89H37Q28 70 37 51Z" fill="#ff8a3d" stroke="#2a0f05" stroke-width="3" stroke-linejoin="round"/>
    <path d="M44 53Q39 70 44 87M56 53Q61 70 56 87" fill="none" stroke="#2a0f05" stroke-opacity=".45" stroke-width="2"/>
    <path d="M34 60H66M34 80H66" stroke="#4be39a" stroke-width="4.500" stroke-linecap="round"/>
    <rect x="4" y="4" width="92" height="132" rx="7" fill="none" stroke="#4be39a" stroke-width="3"/>`;
}
const RUECKEN = {
  keller: ruecken_keller(),
  cyber: `<rect width="100" height="140" fill="#06080d"/>
    <path d="M0 28H22L34 40V56M100 28H74L66 20H52M0 112H26L34 104H46M100 112H78L66 100V86M16 0V14L28 26M84 140V126L72 114M0 70H14M86 70H100" fill="none" stroke="#2de8ff" stroke-width="2.500" stroke-linejoin="round"/>
    <path d="M0 48H12L22 58V90L12 100H0M100 44L84 60V80L100 96M40 0V12H62V0M40 140V126H60V140" fill="none" stroke="#ff3fd0" stroke-width="2" stroke-linejoin="round"/>
    <g fill="#2de8ff"><circle cx="34" cy="56" r="3"/><circle cx="52" cy="20" r="3"/><circle cx="46" cy="104" r="3"/><circle cx="66" cy="86" r="3"/></g>
    <path d="M50 44L73 57V83L50 96L27 83V57Z" fill="#0b121c" stroke="#2de8ff" stroke-width="7" stroke-opacity=".25"/>
    <path d="M50 44L73 57V83L50 96L27 83V57Z" fill="none" stroke="#2de8ff" stroke-width="2.500"/>
    <path d="M50 55L63 70L50 85L37 70Z" fill="none" stroke="#ff3fd0" stroke-width="3"/><circle cx="50" cy="70" r="4" fill="#fff"/>
    <rect x="4" y="4" width="92" height="132" rx="7" fill="none" stroke="#2de8ff" stroke-width="2.500"/>`,
  energie: `<rect width="100" height="140" fill="#3a0f7a"/>
    <path d="M50 70L-10 22V-10H14ZM50 70L38 -10H62ZM50 70L86 -10H110V22ZM50 70L110 56V84ZM50 70L110 118V150H86ZM50 70L62 150H38ZM50 70L14 150H-10V118ZM50 70L-10 84V56Z" fill="#6a1fc4"/>
    <circle cx="50" cy="70" r="34" fill="#ff7a1f" opacity=".45"/><circle cx="50" cy="70" r="25" fill="#ff9d2e" opacity=".6"/>
    <path d="M54 26H80L62 58H84L30 116L42 78H20Z" fill="#ffe14a" stroke="#240850" stroke-width="5" stroke-linejoin="round"/>
    <path d="M56 31L37 72H48" fill="none" stroke="#fff" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="4" y="4" width="92" height="132" rx="7" fill="none" stroke="#ffb02e" stroke-width="3.500"/>`,
};

function vorlagen() {
  if (typeof document === 'undefined' || !document.body || document.getElementById('kk-vorlagen')) return;
  const alle = Object.entries(FORM).map(([n, d]) => sym(n, `<path fill="currentColor" fill-rule="evenodd" d="${d}"/>`))
    + sym('aus', linie('M14 66C18 10 78 6 84 52') + spitze('M67 50L86 80L101 46Z') + '<circle cx="46" cy="76" r="15" fill="currentColor" style="stroke:currentColor;stroke-width:var(--kk-r,0px)"/>')
    + sym('dreh', linie('M25 88V40C25 4 73 4 73 40V56') + spitze('M52 54L73 90L94 54Z'))
    + sym('wahl', farbig('rot', 31, 0, 38) + farbig('gelb', 62, 31, 38) + farbig('blau', 31, 62, 38) + farbig('gruen', 0, 31, 38))
    + Object.entries(RUECKEN).map(([n, s]) => sym(`r-${n}`, s, '0 0 100 140')).join('');
  document.body.insertAdjacentHTML('beforeend', `<svg id="kk-vorlagen" aria-hidden="true" width="0" height="0" style="position:absolute;overflow:hidden">${alle}</svg>`);
}

const wort = (t, x, y, s, cls = '') => `<text x="${x}" y="${y}" font-size="${s}" class="${cls}">${t}</text>`;
// Großes Zeichen in der Mitte: weiß mit farbigem Neonrand
const icon = (id, x, y, s) => u(id, x, y, s, s, 'class="kk-neon"') + u(id, x, y, s, s, 'class="kk-weiss"');

function mitte(w, f) {
  if (w === 'wahl') return f ? u(ZEICHEN[f], 17, 37, 66, 66, 'class="kk-gross"') : u('wahl', 14, 34, 72);
  if (w === '+4') return (f ? u(ZEICHEN[f], 12, 32, 76, 76, 'class="kk-marke kk-stark"') : '')
    + (f ? '' : u('wahl', 29, 24, 42))
    + wort('+4', 50, f ? 87 : 96, 48, 'kk-zahl');
  const marke = u(ZEICHEN[f], 15, 35, 70, 70, 'class="kk-marke"');
  if (w === 'aus' || w === 'dreh') return marke + icon(w, 23, 43, 54);
  if (w === '+2') return marke + wort(w, 50, 82, 46, 'kk-zahl')
    + '<g fill="#fff" stroke="var(--kf)" stroke-width="3"><rect x="36" y="92" width="15" height="21" rx="3" transform="rotate(-12 43 102)"/><rect x="49" y="92" width="15" height="21" rx="3" transform="rotate(12 57 102)"/></g>';
  return marke + wort(w, 50, 93, 66, 'kk-zahl') + (w === '6' || w === '9' ? '<path d="M36 102H64" stroke="#fff" stroke-width="5" stroke-linecap="round"/>' : '');
}
// Eckzeichen: oben links Wert über Farbzeichen, unten rechts gespiegelt gesetzt, aber aufrecht
function ecke(w, f, unten) {
  const x = unten ? 82 : 18, y = unten ? 108 : 8, zeichen = f ? u(ZEICHEN[f], x - 13, unten ? 81 : 32, 26, 26, 'class="kk-farbe"') : '';
  if (w === 'aus' || w === 'dreh') return u(w, x - 10.500, y + 1, 21, 21, 'class="kk-weiss"') + zeichen;
  if (w === 'wahl') return u('wahl', x - 12, f ? y - 1 : unten ? 105 : 8, 24) + zeichen;
  const breit = w.length > 1;
  return wort(w, breit ? (unten ? 80 : 20) : x, y + 20, breit ? 23 : 26, 'kk-eck') + zeichen;
}

// farbe: gewählte Farbe bei Farbwahl/+4 auf der Ablage
export function karte(k, { farbe = null, cls = '' } = {}) {
  vorlagen();
  const { f: eigen, w } = karteVon(k), f = eigen ?? (FARBNAME[farbe] ? farbe : null);
  const rand = f ? '<rect class="kk-rand" x="3.500" y="3.500" width="93" height="133" rx="7"/>'
    : ['M50 3.500H89.500Q96.500 3.500 96.500 10.500V70', 'M96.500 70V129.500Q96.500 136.500 89.500 136.500H50', 'M50 136.500H10.500Q3.500 136.500 3.500 129.500V70', 'M3.500 70V10.500Q3.500 3.500 10.500 3.500H50']
      .map((d, i) => `<path class="kk-rand" style="stroke:var(--karten-${['gelb', 'blau', 'gruen', 'rot'][i]})" d="${d}"/>`).join('');
  const name = kartenName(k) + (!eigen && f ? `, gewählt: ${FARBNAME[f]}` : '');
  // Alles hier stammt aus dem Deck, nichts von Mitspielern
  const bild = `<svg viewBox="0 0 100 140" aria-hidden="true" focusable="false"><rect class="kk-grund" width="100" height="140" rx="9"/>${f ? `<rect class="kk-ton${eigen ? '' : ' kk-voll'}" width="100" height="140" rx="9"/>` : ''}<path class="kk-glanz" d="M0 9Q0 0 9 0H91Q100 0 100 9V30Q52 48 0 84Z"/>${rand}${mitte(w, f)}${ecke(w, f)}${ecke(w, f, true)}</svg>`;
  return html`<span class="karten-k karten-f-${f ?? 'schwarz'} ${cls}" role="img" aria-label="${name}">${svg(bild)}</span>`;
}
export function ruecken(design, { cls = '' } = {}) {
  vorlagen();
  const d = Object.hasOwn(RUECKEN, design) ? design : 'keller';
  return html`<span class="karten-k karten-rueck karten-r-${d} ${cls}" aria-hidden="true">${svg(`<svg viewBox="0 0 100 140" focusable="false"><use href="#kk-r-${d}" width="100" height="140"/></svg>`)}</span>`;
}
// Eigenes, festes SVG als Raw durchreichen (html`` maskiert sonst)
function svg(s) { const r = html``; r.s = s; return r; }
