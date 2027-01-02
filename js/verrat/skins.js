// Keller-Verräter: Kopfbedeckungen. Lädt auch ohne Browser (der Gastgeber braucht SKINS), Pfade entstehen erst beim Zeichnen. Vertrag: docs/verrat.md
// Maße wie in js/figur.js: Kopfmitte (50, 54), Radius 27, Augen ab y = 44. Blick nach rechts. hoch = oberster Punkt, für das Namensschild.
export const SKINS = [
  ['ohne', 'Ohne', 25], ['dose', 'Dosenhelm', 2], ['bau', 'Bauhelm', 8], ['krone', 'Krone', 4], ['pirat', 'Piratenhut', 2], ['ninja', 'Stirnband', 25], ['kopfhoerer', 'Kopfhörer', 15],
  ['hoerner', 'Hörner', 3], ['party', 'Partyhut', -4], ['lampe', 'Lampenschirm', -2], ['topf', 'Kochtopf', 2], ['pylon', 'Warnhütchen', -5], ['socke', 'Verlorene Socke', -3], ['karton', 'Pappkarton', 1],
].map(([id, name, hoch]) => ({ id, name, hoch }));

export const TINTE = '#1b1a24';
const pfade = new Map();
const pfad = d => pfade.get(d) ?? pfade.set(d, new Path2D(d)).get(d);
// Fläche mit Rand, Schatten, Glanz, Linie
export function teil(c, d, farbe, rand = 2.4) { const p = pfad(d); if (farbe) { c.fillStyle = farbe; c.fill(p); } if (rand) { c.strokeStyle = TINTE; c.lineWidth = rand; c.stroke(p); } }
export const dunkel = (c, d, k = 0.2) => teil(c, d, `rgba(0,0,0,${k})`, 0);
export function strich(c, d, farbe = TINTE, breite = 2.4) { c.strokeStyle = farbe; c.lineWidth = breite; c.stroke(pfad(d)); }
export const glanz = (c, d, breite = 3, k = 0.6) => strich(c, d, `rgba(255,255,255,${k})`, breite);
export function kreis(c, x, y, r, farbe, rand = 0) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = farbe; c.fill(); if (rand) { c.strokeStyle = TINTE; c.lineWidth = rand; c.stroke(); } }
function oval(c, x, y, rx, ry, farbe, rand = 2.4) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = farbe; c.fill(); if (rand) { c.strokeStyle = TINTE; c.lineWidth = rand; c.stroke(); } }

// Was hinter dem Kopf liegt
const HINTEN = {
  ninja(c) { teil(c, 'M27 38Q12 32 2 39Q9 42 6 49Q17 48 28 43Z', '#d8402f'); teil(c, 'M27 41Q15 46 12 58Q19 55 23 59Q24 50 30 44Z', '#a92c20'); },
  kopfhoerer(c) { strich(c, 'M23 52C18 10 82 10 77 52', TINTE, 9); strich(c, 'M23 52C18 10 82 10 77 52', '#dcd7c8', 4.4); },
};
const VORN = {
  // Zerbeulte Blechdose mit Zackendeckel, Etikett aus eigener Küche
  dose(c) {
    teil(c, 'M67 14L70 7Q86 -2 89 9Q90 20 76 19Z', '#aebcc2'); glanz(c, 'M77 8Q83 5 84 11', 2);
    teil(c, 'M29 12L30 34Q50 43 70 34L71 12Z', '#c9d4d8');
    teil(c, 'M29.5 17Q50 25 70.5 17L70 31Q50 39 30 31Z', '#e88b2e', 1.6);
    teil(c, 'M53 21L45 29L50 29.500L47 36L57 27.500L51.500 27Z', '#fff2c4', 1.4);
    dunkel(c, 'M60 12L71 12L70 34Q66 36.500 61 37.500Z');
    oval(c, 50, 12, 21, 6.5, '#8d9ca3'); oval(c, 50, 13.500, 16, 4, '#4c5a61', 1.2); glanz(c, 'M33.500 16V31', 2.6, 0.7);
  },
  bau(c) {
    teil(c, 'M25 37C22 4 78 4 75 37Q50 31 25 37Z', '#ffc531'); dunkel(c, 'M60 14C73 19 76 28 75 37L64 34.500Q68 23 60 14Z', 0.16);
    teil(c, 'M43 33C41 20 42 12 45 9Q50 7 55 9C58 12 59 20 57 33Q50 32 43 33Z', '#ffd968', 2);
    teil(c, 'M21 36Q50 26 82 35Q92 39 88 43Q70 36.500 50 37Q32 37 22 42Q17 39 21 36Z', '#f0a91c');
    glanz(c, 'M31 29Q32 19 39 15', 3.4, 0.8);
  },
  krone(c) {
    teil(c, 'M28 36L22 12L38 23L50 5L62 23L78 12L72 36Q50 29 28 36Z', '#ffcf2e'); dunkel(c, 'M62 23L78 12L72 36L62 33.500Z', 0.17);
    teil(c, 'M28 30Q50 23 72 30L72 38Q50 31 28 38Z', '#ee9f12');
    for (const [x, y] of [[22, 12], [50, 6], [78, 12]]) kreis(c, x, y, 4, '#fff0b0', 2.2);
    oval(c, 50, 20, 4.2, 5.2, '#27b9c4', 1.800); for (const x of [36, 64]) kreis(c, x, 31.500, 2.600, '#e5483b', 1.2); glanz(c, 'M29 19L32 28', 2.600, 0.8);
  },
  // Dreispitz mit Schlüssel statt Totenkopf
  pirat(c) {
    teil(c, 'M30 32C28 10 40 5 50 5S72 10 70 32Z', '#3a3550');
    teil(c, 'M8 30Q20 27 30 15Q50 23 70 15Q80 27 92 30Q86 43 68 39Q50 34 32 39Q14 43 8 30Z', '#2b2740'); dunkel(c, 'M70 15Q80 27 92 30Q86 43 68 39L62 37Z', 0.25);
    strich(c, 'M10.500 30.500Q22 28 31 18Q50 26 69 18Q78 28 89.500 30.500', '#ffcf5a', 2.4);
    c.strokeStyle = '#f4ead0'; c.lineWidth = 2.6; c.beginPath(); c.arc(43, 30, 3.600, 0, 7); c.stroke(); strich(c, 'M47 30H60V34M55 30V33.500', '#f4ead0', 2.6);
    glanz(c, 'M36 15Q38 10 44 9', 2.6, 0.4);
  },
  ninja(c) {
    teil(c, 'M25 36Q50 27 75 36L77 44.500Q50 35 23 44.500Z', '#e5483b'); dunkel(c, 'M62 33L75 36L77 44.500L64 40.500Z', 0.17);
    teil(c, 'M40 31.500H60V40H40Z', '#d3dde0', 2); strich(c, 'M45 36Q47.500 32.500 50 36T55 36', '#4c5a61', 1.800); kreis(c, 27, 40, 4, '#c23325', 2.2); glanz(c, 'M31 36.500L36 35', 2, 0.6);
  },
  kopfhoerer(c) {
    for (const [x, f, g] of [[20, '#f0ede4', '#5fe0ab'], [80, '#cfcabb', '#2fa57a']]) { teil(c, `M${x - 7} 48Q${x - 7} 42 ${x} 42T${x + 7} 48V63Q${x + 7} 69 ${x} 69T${x - 7} 63Z`, f); teil(c, `M${x - 3} 49H${x + 3}V62H${x - 3}Z`, g, 1.4); }
    strich(c, 'M80 68Q78 77 66 76', TINTE, 2.4); kreis(c, 65, 76, 2.8, '#5fe0ab', 1.6);
  },
  hoerner(c) {
    for (const s of [0, 1]) {
      c.save(); if (s) { c.translate(100, 0); c.scale(-1, 1); }
      teil(c, 'M27 36C17 29 14 15 21 4C24 15 30 21 42 26Q36 34 27 36Z', '#d8392c'); strich(c, 'M21 23Q26 25 30 21M24.500 30Q31 30 35 25', '#7d1a14', 2); glanz(c, 'M19.500 14Q19.500 21 23 26', 2.2, 0.55); c.restore();
    }
    strich(c, 'M25 41Q50 20 75 41', TINTE, 5.4); strich(c, 'M25 41Q50 20 75 41', '#6b4a8a', 2.4);
  },
  party(c) {
    teil(c, 'M30 36L52 1L71 36Q50 43 30 36Z', '#8347dc'); teil(c, 'M44 13.700L59 13.700L63 21.500Q50 26 39 21.500ZM34.500 28.500L67 28.500L71 36Q50 43 30 36Z', '#5fe0ab', 0);
    strich(c, 'M30 36L52 1L71 36Q50 43 30 36Z'); dunkel(c, 'M52 1L71 36Q64 39 59 39.500Z'); glanz(c, 'M38 31L48 14', 2.600);
    for (const [x, y, f] of [[46, 2, '#ffcf5a'], [57, 1, '#ff7a47'], [52, -3, '#fff3d6']]) kreis(c, x, y, 4.4, f, 1.8);
  },
  // Stehlampe aus dem Sperrmüll, mit Troddeln
  lampe(c) {
    strich(c, 'M50 7V-1', TINTE, 6); strich(c, 'M50 7V0', '#c98b4c', 2.6);
    for (const x of [24, 33, 42, 50, 58, 67, 76]) { strich(c, `M${x} 36V41`, '#b5542d', 2.6); kreis(c, x, 42, 2, '#ff9a5a', 1); }
    teil(c, 'M36 8L17 34Q50 45 83 34L64 8Z', '#ffdf8a'); strich(c, 'M43 9L33 37.500M57 9L67 37.500M50 9V39', 'rgba(150,85,20,.45)', 1.800); dunkel(c, 'M58 10L64 8L83 34Q75 37 69 38Z', 0.13);
    strich(c, 'M18 33Q50 44 82 33', '#c4572f', 3); oval(c, 50, 8, 14, 4, '#fff3cc'); glanz(c, 'M33 16L25 29', 3, 0.8);
  },
  topf(c) {
    strich(c, 'M72 23Q88 16 97 19', TINTE, 9); strich(c, 'M73 23Q88 16 96 19', '#6b4026', 4.8);
    teil(c, 'M26 13L28 36Q50 44 72 36L74 13Z', '#4f8f95'); dunkel(c, 'M61 13L74 13L72 36Q68 38.500 62 39.500Z');
    oval(c, 50, 13, 24, 7, '#7fbcc0'); oval(c, 50, 14, 18.500, 4.4, '#254d52', 1.2); oval(c, 24, 22, 4, 5, '#3a7176', 2); glanz(c, 'M33 22L34.500 33', 3.2, 0.5);
    strich(c, 'M29 31.500Q50 40 71 31.500', 'rgba(255,255,255,.3)', 1.800);
  },
  pylon(c) {
    teil(c, 'M21 33Q50 25 79 33L82 39Q50 31.500 18 39Z', '#c4461c'); teil(c, 'M31 33L45 -2Q50 -5 55 -2L69 33Q50 40 31 33Z', '#ff7430');
    teil(c, 'M41.500 7Q50 11 58.500 7L62 16Q50 21 38 16ZM35 23Q50 30 65 23L67.500 29.500Q50 37 32.500 29.500Z', '#fff6e6', 0); dunkel(c, 'M53 -3L55 -2L69 33Q63 36 58 36.500Z');
    strich(c, 'M31 33L45 -2Q50 -5 55 -2L69 33Q50 40 31 33Z'); glanz(c, 'M39 25L46 6', 2.400, 0.6);
  },
  // Die eine, die nach der Wäsche immer fehlt
  socke(c) {
    teil(c, 'M28 36C27 18 32 10 34 2Q50 -7 62 3C66 9 78 7 88 11Q97 18 88 26Q78 29 70 25L72 36Q50 28 28 36Z', '#d7e3dc');
    teil(c, 'M79 8.500Q84 9.500 88 11Q97 18 88 26Q84 27.500 80 27.500Q75 18 79 8.500Z', '#e5584a', 2); strich(c, 'M31 17Q45 12 62 17M33 9Q46 4 62 9', '#3f8fa3', 4);
    dunkel(c, 'M62 17Q66 21 70 25L72 36L61 33Z', 0.15); teil(c, 'M26 31Q50 22 74 31L74 39.500Q50 31 26 39.500Z', '#e5584a'); strich(c, 'M35 30V34M45 28V32M55 28V32M65 30V34', '#8e2a20', 1.600); strich(c, 'M69 12L74 17M74 12L69 17', TINTE, 1.800);
  },
  karton(c) {
    teil(c, 'M26 13L10 8L17 2L32 7ZM74 13L91 9L84 2L68 7Z', '#b98449'); teil(c, 'M26 13L50 18L50 41Q37 40 28 36Z', '#d9a565'); teil(c, 'M74 13L50 18L50 41Q63 40 72 36Z', '#bd8847');
    teil(c, 'M26 13L50 7L74 13L50 18Z', '#5f3d1e'); teil(c, 'M30 20L44 23V29L31 26Z', '#f3e6cb', 1.4); strich(c, 'M33 23.500L41 25.500', '#8a5a2c', 1.600);
    strich(c, 'M62 33V24M58.500 27.500L62 23.500L65.500 26.500', '#5f3d1e', 2); glanz(c, 'M28.500 31L29 34', 2, 0.5);
  },
};

// Zeichnet Kopfbedeckung i in Figurmaßen. hinten = true: nur was hinter dem Kopf liegt.
export function malSkin(c, i, hinten = false) {
  const f = (hinten ? HINTEN : VORN)[SKINS[i]?.id];
  if (!f) return;
  c.save(); c.lineJoin = c.lineCap = 'round'; f(c); c.restore();
}
