// Die Spielfigur (Pöppel): Farbe, Gesicht, Hut, Oberteil, Extra. Reines SVG ohne IDs, läuft auch ohne DOM.
import { html, COLORS } from './util.js';

export const PARTS = [
  { key: 'c', label: 'Farbe', names: ['Rot', 'Blau', 'Grün', 'Lila', 'Orange', 'Pink', 'Türkis', 'Braun', 'Grau', 'Oliv', 'Himbeer', 'Indigo'] },
  { key: 'f', label: 'Gesicht', names: ['Fröhlich', 'Müde', 'Frech', 'Schockiert', 'Verliebt', 'Zwinkernd', 'Cool', 'Grummelig'] },
  { key: 'h', label: 'Hut', names: ['Kein Hut', 'Cap', 'Zylinder', 'Wollmütze', 'Partyhut', 'Kochmütze', 'Cowboyhut', 'Kopftuch'] },
  { key: 'o', label: 'Oberteil', names: ['Ohne', 'Hoodie', 'Streifenshirt', 'Anzug', 'Trikot', 'Umhang'] },
  { key: 'x', label: 'Extra', names: ['Nichts', 'Brille', 'Sonnenbrille', 'Schnurrbart', 'Kopfhörer'] },
];

export function cleanFig(any) {
  const src = any !== null && typeof any === 'object' ? any : {};
  return Object.fromEntries(PARTS.map(({ key, names }) => {
    const v = src[key];
    return [key, Number.isInteger(v) && v >= 0 && v < names.length ? v || 0 : 0];
  }));
}

export const randomFig = () =>
  Object.fromEntries(PARTS.map(({ key, names }) => [key, Math.floor(Math.random() * names.length)]));

// ---------- Bausteine ----------
const INK = '#1b1a24';
const edge = html`stroke="${INK}" stroke-width="2.400" stroke-linejoin="round" stroke-linecap="round"`;
const line = (d, w = 3) => html`<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
// Linie mit hellem Saum darunter, damit sie auch auf dunklen Figuren lesbar bleibt
const mark = (d, w = 3.2) => html`<path d="${d}" transform="translate(0 1.600)" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>${line(d, w)}`;
const shade = (d, o = .2) => html`<path d="${d}" fill="#000" opacity="${o}"/>`;
const shine = (d, w = 3.5, o = .5) => html`<path d="${d}" fill="none" stroke="#fff" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"/>`;

// Körper und Oberteil teilen sich dieselben Flanken
const BODY = 'M50 68C66 80 70 106 83 126Q90 142 74 142H26Q10 142 17 126C30 106 34 80 50 68Z';
const TOP = 'M50 68C66 80 70 106 83 126Q50 137 17 126C30 106 34 80 50 68Z';
const TOP_SHADE = 'M57 76C66 90 71 108 83 126Q76 129 66 130.500C68 112 66 92 57 76Z';

// ---------- Gesichter ----------
const ball = (x, y = 52, r = 8) => html`<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="1.600"/>`;
const dot = (x, y, r = 4.2) => html`<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${x - r * .35}" cy="${y - r * .4}" r="${r * .32}" fill="#fff"/>`;
const eye = (x, dx = 0, dy = 0) => html`${ball(x)}${dot(x + dx, 52 + dy)}`;
// Auge mit Lid in Körperfarbe: unterer Halbkreis plus Lidkante
const lidded = (x, c, dx = 0) => html`${ball(x)}${dot(x + dx, 55, 3.8)}
  <path d="M${x - 8} 52A8 8 0 0 1 ${x + 8} 52Z" fill="${c}"/>${shade(`M${x - 8} 52A8 8 0 0 1 ${x + 8} 52Z`, .16)}${line(`M${x - 9} 52H${x + 9}`, 2.8)}`;
const heart = x => html`<path d="M${x} 61C${x - 15} 52 ${x - 10} 40 ${x} 47C${x + 10} 40 ${x + 15} 52 ${x} 61Z" fill="#ff3d6e" stroke="#fff" stroke-width="3.600" stroke-linejoin="round"/>
  <path d="M${x} 61C${x - 15} 52 ${x - 10} 40 ${x} 47C${x + 10} 40 ${x + 15} 52 ${x} 61Z" fill="none" stroke="${INK}" stroke-width="1.200"/>
  <circle cx="${x - 4.5}" cy="49" r="1.800" fill="#fff"/>`;
const blush = html`<g fill="#ff6b8a" opacity=".45"><ellipse cx="31" cy="63" rx="5" ry="3"/><ellipse cx="69" cy="63" rx="5" ry="3"/></g>`;

const FACES = [
  // fröhlich
  () => html`${eye(39, 1, 0)}${eye(61, -1, 0)}${blush}
    <path d="M38 65.500Q50 68 62 65.500Q60 77 50 77Q40 77 38 65.500Z" fill="#fff" ${edge}/>
    <path d="M42.500 73Q50 69 57.500 73Q54 76.500 50 76.500Q46 76.500 42.500 73Z" fill="#e8566c"/>`,
  // müde
  c => html`${lidded(39, c)}${lidded(61, c)}${line('M33 63.500Q39 66 45 63.500', 1.6)}${line('M55 63.500Q61 66 67 63.500', 1.6)}
    <ellipse cx="50" cy="71.500" rx="4.500" ry="3.800" fill="${INK}"/><ellipse cx="50" cy="73" rx="2.500" ry="1.500" fill="#e8566c"/>`,
  // frech
  () => html`${eye(39, 3, 0)}${eye(61, 3, 0)}${mark('M31 42Q38 40 46 43')}${mark('M55 39Q62 34 69 39')}
    <path d="M38 67Q50 72 63 65Q61 74 50 74.500Q41 75 38 67Z" fill="#fff" ${edge}/>
    <path d="M49 72.500Q50 83 56 81.500Q62 80 58 71Z" fill="#ff7b8c" ${edge}/>${line('M54 73L55 78', 1.4)}`,
  // schockiert
  () => html`${ball(39, 51, 9.5)}${ball(61, 51, 9.5)}${dot(39, 51, 2.6)}${dot(61, 51, 2.6)}${mark('M31 39Q37 35 44 37', 3)}${mark('M56 37Q63 35 69 39', 3)}
    <ellipse cx="50" cy="71" rx="6.500" ry="7.500" fill="${INK}" stroke="#fff" stroke-width="1.800"/><ellipse cx="50" cy="74.500" rx="3.800" ry="2.500" fill="#e8566c"/>`,
  // verliebt
  () => html`${heart(38)}${heart(62)}${blush}
    <path d="M40 67Q50 70 60 67Q58 77 50 77Q42 77 40 67Z" fill="#fff" ${edge}/>`,
  // zwinkernd
  () => html`${eye(39, 1, 0)}${ball(61)}<circle cx="61" cy="52" r="8" fill="#fff"/>${line('M54 54Q61 46 68 54', 3.6)}${blush}
    <path d="M39 66Q50 71 63 63Q62 76 51 76.500Q42 76 39 66Z" fill="#fff" ${edge}/>`,
  // cool
  c => html`${lidded(39, c, 2)}${lidded(61, c, 2)}${mark('M31 44H46', 3.4)}${mark('M54 42L69 41', 3.4)}
    ${mark('M41 71Q53 74 62 66', 3.6)}${mark('M60 64.500L65 68', 2.4)}`,
  // grummelig
  () => html`${eye(39, 1, 2)}${eye(61, -1, 2)}${mark('M29 40L47 47', 4.6)}${mark('M71 40L53 47', 4.6)}
    ${mark('M40 74Q50 64 60 74', 3.8)}`,
];

// ---------- Oberteile ----------
const tops = [
  () => '',
  // Hoodie
  () => html`<path d="${TOP}" fill="#e9e2cf" ${edge}/>${shade(TOP_SHADE, .16)}
    <path d="M32 82Q50 100 68 82Q66 94 50 96Q34 94 32 82Z" fill="#cfc5ab" ${edge}/>
    ${line('M44 93V106', 2)}${line('M56 93V104', 2)}<circle cx="44" cy="108" r="2.400" fill="${INK}"/><circle cx="56" cy="106" r="2.400" fill="${INK}"/>
    <path d="M34 128L39 114H61L66 128" fill="none" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>${shine('M32 96Q29 108 23 120', 3, .7)}`,
  // Streifenshirt
  () => html`<path d="${TOP}" fill="#f6f3ea"/>
    <g fill="#26355f"><path d="M32 89Q50 97 68 89L70.500 97Q50 105 29.500 97Z"/><path d="M27 104Q50 113 73 104L77 112Q50 122 23 112Z"/><path d="M20.500 119Q50 129 79.500 119L83 126Q50 137 17 126Z"/></g>
    <path d="${TOP}" fill="none" ${edge}/>${shade(TOP_SHADE, .16)}${line('M36 82Q50 92 64 82', 2.4)}`,
  // Anzug mit Krawatte
  () => html`<path d="${TOP}" fill="#2c2b3b" ${edge}/>
    <path d="M34 80Q50 86 66 80L52 118H48Z" fill="#fff" ${edge}/>
    <path d="M45.500 84H54.500L52.500 91L57 111L50 120L43 111L47.500 91Z" fill="#e63b2e" ${edge}/>
    <path d="M34 79L48 114L38 106L40 100L32 95Z" fill="#45435c" stroke="#d9d6ea" stroke-width="1.500" stroke-linejoin="round"/>
    <path d="M66 79L52 114L62 106L60 100L68 95Z" fill="#38364d" stroke="#d9d6ea" stroke-width="1.500" stroke-linejoin="round"/>
    <circle cx="50" cy="126" r="2.200" fill="#d9d6ea"/>${shade(TOP_SHADE, .2)}
    <path d="M17 126Q50 137 83 126" fill="none" stroke="#d9d6ea" stroke-width="1.400"/>`,
  // Trikot
  () => html`<path d="${TOP}" fill="#ffd23f" ${edge}/>${shade(TOP_SHADE, .17)}
    <path d="M35 81L50 96L65 81" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M35 81L50 96L65 81" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>
    ${line('M31 98Q27 110 21.500 120', 3.5)}${line('M69 98Q73 110 78.500 120', 3.5)}
    <path d="M42 103H58L49 125" fill="none" stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`,
  // Umhang: nur Kragen und Spange vorne, der Stoff liegt hinter dem Körper
  () => html`<path d="M35 79Q50 92 65 79L69 90Q50 104 31 90Z" fill="#3b2c63" ${edge}/>
    <path d="M32 89Q50 103 68 89" fill="none" stroke="#ffcf4a" stroke-width="3" stroke-linecap="round"/>
    <circle cx="50" cy="96" r="6" fill="#ffcf4a" ${edge}/><circle cx="48" cy="94" r="1.800" fill="#fff"/>`,
];

const cape = html`<path d="M37 76Q50 70 63 76C78 88 88 112 96 137Q84 132 78 141Q66 133 50 141Q34 133 22 141Q16 133 4 137C12 112 22 88 37 76Z" fill="#3b2c63" ${edge}/>
  ${shade('M63 76C78 88 88 112 96 137Q84 132 78 141Q76 108 63 76Z', .28)}
  <path d="M6 135.500Q17 130.500 22 138.500Q34 131 50 138.500Q66 131 78 138.500Q83 131.500 94 135.500" fill="none" stroke="#ffcf4a" stroke-width="2.600" stroke-linecap="round"/>
  ${shine('M29 90Q18 108 12 127', 3, .28)}`;

// ---------- Extras ----------
const extras = [
  () => '',
  // Brille
  () => html`<g fill="#bfe6ff" fill-opacity=".2" stroke="${INK}" stroke-width="3"><circle cx="38.500" cy="52" r="10.500"/><circle cx="61.500" cy="52" r="10.500"/></g>
    ${line('M48.500 50Q50 48 51.500 50', 3)}${line('M28 51L23.500 49', 3)}${line('M72 51L76.500 49', 3)}
    ${shine('M32 49Q33.500 45.500 37 44.500', 2, .9)}${shine('M55 49Q56.500 45.500 60 44.500', 2, .9)}`,
  // Sonnenbrille
  () => html`<path d="M27 45H49V53Q48 63 38 63Q28 63 27 52ZM51 45H73L73 52Q72 63 62 63Q52 63 51 53Z" fill="${INK}" stroke="#fff" stroke-opacity=".55" stroke-width="3.400" stroke-linejoin="round"/>
    <path d="M27 45H49V53Q48 63 38 63Q28 63 27 52ZM51 45H73L73 52Q72 63 62 63Q52 63 51 53Z" fill="${INK}"/>
    ${line('M27 46H73', 3.4)}${line('M27 47L23.500 46', 3)}${line('M73 47L76.500 46', 3)}
    ${shine('M31 55L38 48', 2.6, .75)}${shine('M55 55L62 48', 2.6, .75)}`,
  // Schnurrbart
  () => html`<path d="M50 61C54 57 60 58 63 62Q68 67 74 60Q74 70 64 70Q55 70 50 65Q45 70 36 70Q26 70 26 60Q32 67 37 62C40 58 46 57 50 61Z" fill="#3a2418" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>
    <path d="M50 61C54 57 60 58 63 62Q68 67 74 60Q74 70 64 70Q55 70 50 65Q45 70 36 70Q26 70 26 60Q32 67 37 62C40 58 46 57 50 61Z" fill="#3a2418" stroke="${INK}" stroke-width="1.400" stroke-linejoin="round"/>
    ${shine('M39 63Q43 60.500 47 62', 1.6, .45)}`,
  // Kopfhörer (wird vor dem Hut gezeichnet)
  () => html`<path d="M22 54C17 14 83 14 78 54" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
    <path d="M22 54C17 14 83 14 78 54" fill="none" stroke="#c9c6da" stroke-width="3.500" stroke-linecap="round"/>
    <rect x="13" y="45" width="15" height="23" rx="7" fill="#f0ede4" ${edge}/><rect x="72" y="45" width="15" height="23" rx="7" fill="#d5d1c6" ${edge}/>
    <rect x="16.500" y="50" width="8" height="13" rx="4" fill="#e63b2e"/><rect x="75.500" y="50" width="8" height="13" rx="4" fill="#b92b21"/>
    ${shine('M17 52V59', 2, .65)}`,
];

// ---------- Hüte ----------
const hats = [
  () => '',
  // Cap, Schirm nach rechts
  () => html`<path d="M26 39C24 9 75 9 74 38Q50 32 26 39Z" fill="#f4f1e8" ${edge}/>
    ${shade('M55 17C72 20 75 30 74 38L62 35.500Q66 24 55 17Z', .17)}
    <path d="M50 35Q75 29 92 38Q95 43 88 42Q70 38 50 39Z" fill="#e63b2e" ${edge}/>
    <circle cx="50" cy="16.500" r="3" fill="#e63b2e" ${edge}/><circle cx="50" cy="26" r="5" fill="#e63b2e" ${edge}/>
    ${shine('M31 30Q33 23 40 20', 3, .9)}`,
  // Zylinder
  () => html`<ellipse cx="50" cy="34" rx="33" ry="6.500" fill="#2b2939" ${edge}/>
    <path d="M32 33L30 6Q50 0 70 6L68 33Q50 39 32 33Z" fill="#2b2939" ${edge}/>
    <path d="M31.500 24Q50 29 68.500 24L68 33Q50 39 32 33Z" fill="#e63b2e" ${edge}/>
    <ellipse cx="50" cy="6" rx="20" ry="3" fill="#4a475f"/>
    ${shade('M60 8L70 6L68 33L59 35.500Z', .28)}${shine('M36 10L37 22', 3.5, .45)}${shine('M21 34Q24 37.500 34 39', 2, .5)}`,
  // Wollmütze
  () => html`<path d="M27 34C25 8 75 8 73 34Z" fill="#f0a63a" ${edge}/>
    ${shade('M57 15C72 20 74 28 73 34H63Q66 23 57 15Z', .18)}
    <path d="M25 30Q50 23 75 30L74 39Q50 33 26 39Z" fill="#ffc35c" ${edge}/>
    <g stroke="#a9691c" stroke-width="1.800" stroke-linecap="round"><path d="M32 30.500V36"/><path d="M41 28.500V34.500"/><path d="M50 28V34"/><path d="M59 28.500V34.500"/><path d="M68 30.500V36"/></g>
    <circle cx="50" cy="11" r="9" fill="#fff3d6" ${edge}/>${shade('M54 3.500A9 9 0 0 1 54 18.500Q61 11 54 3.500Z', .14)}
    ${shine('M32 25Q35 19 41 17', 3, .7)}`,
  // Partyhut
  () => html`<g transform="rotate(12 50 32)"><path d="M33 34L50 4L67 34Q50 40 33 34Z" fill="#ff4f8b" ${edge}/>
    <path d="M44.500 13.700L55.500 13.700L59 19.900Q50 23 41 19.900ZM37.500 26L62.500 26L66 32.500Q50 39 34 32.500Z" fill="#ffd23f"/>
    <path d="M33 34L50 4L67 34Q50 40 33 34Z" fill="none" ${edge}/>${shade('M50 4L67 34Q62 36 57 36.500Z', .2)}${shine('M40 29L48 14', 2.6, .6)}
    <circle cx="50" cy="5" r="5" fill="#63d6e0" ${edge}/></g>`,
  // Kochmütze
  () => html`<path d="M34 30C18 31 17 10 33 11C35 0 53 -1 58 7C66 0 85 7 80 19C83 27 74 32 66 30Z" fill="#fff" ${edge}/>
    <path d="M68 8C82 9 84 26 68 29Q78 18 68 8Z" fill="#cdd2e4"/>${line('M40 30Q37 22 39 18', 1.8)}${line('M58 30Q62 23 60 18', 1.8)}
    <path d="M32 27Q50 23 68 27L69 38Q50 33 31 38Z" fill="#fff" ${edge}/>${shade('M58 25.500L68 27L69 38L59 36Z', .13)}`,
  // Cowboyhut
  () => html`<path d="M30 33C29 17 31 7 39 8Q45 9 50 13Q55 9 61 8C69 7 71 17 70 33Z" fill="#c98b4c" ${edge}/>
    ${shade('M58 9C69 6 71 17 70 33H61Q65 19 58 9Z', .22)}
    <path d="M30.500 25Q50 29 69.500 25L70 33Q50 37 30 33Z" fill="#5a3216" ${edge}/><circle cx="50" cy="31" r="3" fill="#ffcf4a"/>
    <path d="M6 27Q17 36 30 33Q50 37 70 33Q83 36 94 27Q96 43 72 41Q50 37 28 41Q4 43 6 27Z" fill="#c98b4c" ${edge}/>
    ${shine('M36 22Q35 15 39 12', 3, .5)}${shine('M11 34Q16 38.500 25 37.500', 2.4, .45)}`,
  // Kopftuch
  () => html`<path d="M72 33Q85 30 93 35Q88 39 92 45Q81 45 72 38Z" fill="#2f5d9e" ${edge}/>
    <path d="M72 36Q82 43 83 55Q77 51 73 54Q73 45 68 39Z" fill="#264d85" ${edge}/>
    <path d="M24 42C19 14 81 14 76 42Q64 36 50 36Q36 36 24 42Z" fill="#2f5d9e" ${edge}/>
    ${shade('M58 23C74 27 77 35 76 42L66 38.500Q68 30 58 23Z', .22)}
    <g fill="#fff"><circle cx="37" cy="30" r="2.400"/><circle cx="50" cy="25" r="2.400"/><circle cx="63" cy="31" r="2.400"/><circle cx="50" cy="32.500" r="1.600"/><circle cx="30" cy="36" r="1.600"/></g>
    <circle cx="74" cy="36" r="4.500" fill="#3a6db4" ${edge}/>`,
];

// Anheben je Hut, damit auch die Augenbrauen frei bleiben
const HAT_LIFT = [0, 3, 0, 2, 0, 2, 6, 1];

// Krone des Ranghöchsten. Funkeln nur, wenn Bewegung erlaubt ist.
const spark = (x, y, r, delay) => html`<path class="fig-spark" style="animation-delay:${delay}s" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="#fff6c2" stroke="#b87a00" stroke-width=".800"/>`;
const crownArt = () => html`<style>@media (prefers-reduced-motion:no-preference){.fig-spark{transform-box:fill-box;transform-origin:center;animation:fig-spark 2.400s ease-in-out infinite}@keyframes fig-spark{0%,100%{transform:scale(.350);opacity:.350}50%{transform:scale(1);opacity:1}}}</style>
  <path d="M29 36L24 11L39 22L50 4L61 22L76 11L71 36Q50 30 29 36Z" fill="#ffcf2e" ${edge}/>
  ${shade('M61 22L76 11L71 36L62 34Z', .18)}
  <path d="M29 30Q50 24 71 30L71 37Q50 31 29 37Z" fill="#f2a900" ${edge}/>
  <g fill="#ffcf2e" ${edge}><circle cx="24" cy="11" r="3.800"/><circle cx="50" cy="5" r="4.200"/><circle cx="76" cy="11" r="3.800"/></g>
  <ellipse cx="50" cy="22" rx="4" ry="5" fill="#e63b2e" stroke="${INK}" stroke-width="1.600"/>
  <circle cx="38" cy="30.500" r="2.400" fill="#3fb6ff"/><circle cx="62" cy="30.500" r="2.400" fill="#3fdc8a"/>
  ${shine('M29 18L32 28', 2.6, .8)}${spark(17, 24, 6, 0)}${spark(84, 26, 5, -.8)}${spark(64, 8, 4.5, -1.6)}`;

// Bemalung für die 3D-Figur: flach von vorne oder hinten, ohne Hut und Bodenschatten
const BACKS = ['', '#e9e2cf', '', '#2c2b3b', '#ffd23f', '#3b2c63'];
export function skin(fig, back) {
  const { c, f, o, x } = cleanFig(fig), color = COLORS[c % COLORS.length];
  return html`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 150" width="256" height="384"><rect width="100" height="150" fill="${color}"/>
    ${back && BACKS[o] ? html`<path d="${TOP}" fill="${BACKS[o]}" ${edge}/>` : tops[o]()}<circle cx="50" cy="54" r="27" fill="${color}" ${edge}/>
    ${!back && html`${FACES[f](color)}${x !== 4 && extras[x]()}`}</svg>`.s;
}

export function figure(fig, { cls = '', crown = false } = {}) {
  const { c, f, h, o, x } = cleanFig(fig);
  const color = COLORS[c % COLORS.length];
  return html`<svg class="fig ${cls}" viewBox="0 0 100 150" overflow="visible" aria-hidden="true" focusable="false">
    <ellipse cx="53" cy="143" rx="42" ry="6.500" fill="#1d1a2b" opacity=".2"/>
    ${o === 5 ? cape : ''}
    <path d="${BODY}" fill="${color}" ${edge}/>
    ${shade('M60 84C68 100 72 112 83 126Q90 141 74 141H57C72 124 70 104 60 84Z')}
    ${shine('M30 134Q21 135 22.500 129', 3, .4)}
    ${tops[o]()}
    <circle cx="50" cy="54" r="27" fill="${color}" ${edge}/>
    ${shade('M60 29C73 34 78 45 76.500 57C75 71 63 80.500 50 80C66 73 72 60 70 48C68.500 39 65 33 60 29Z')}
    ${shine('M29 47Q32 35 43 31')}
    ${FACES[f](color)}
    ${extras[x]()}
    ${crown === true ? crownArt() : html`<g transform="translate(0 -${HAT_LIFT[h]})">${hats[h]()}</g>`}
  </svg>`;
}
