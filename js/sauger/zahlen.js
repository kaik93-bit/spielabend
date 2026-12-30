// Alle Zahlen und Regeln des Staubsauger-Simulators. Reine Rechnung ohne Bild und Netz,
// wird vom Gastgeber, von der Anzeige und von den Testspielern benutzt.
export const HALF = { x: 20, z: 15 }; // halbe Größe der Spielfläche
export const TIERS = 6;               // Größenstufen je Ort
export const BOSS_MS = 75000;

// Je Ort: Dinge als [Modell, Name, Stufe]
export const PLACES = [
  { id: 'keller', name: 'Der Keller', dirt: 'Staub', boss: 'Die wilde Waschmaschine',
    items: [['wollmaus', 'Wollmaus', 0], ['chips', 'Chips', 0], ['socke', 'Einzelne Socke', 1], ['stein', 'Bauklotz', 1], ['dose', 'Leere Dose', 2], ['controller', 'Controller', 2], ['karton', 'Umzugskarton', 3], ['fernseher', 'Röhrenfernseher', 4], ['sofa', 'Altes Sofa', 5]] },
  { id: 'garten', name: 'Der Garten', dirt: 'Laub', boss: 'Der Riesenmaulwurf',
    items: [['blatt', 'Herbstlaub', 0], ['blume', 'Blume', 0], ['zwerg', 'Gartenzwerg', 1], ['kanne', 'Gießkanne', 1], ['ball', 'Fußball', 2], ['grill', 'Grill', 2], ['karre', 'Schubkarre', 3], ['baum', 'Apfelbaum', 4], ['huette', 'Gartenhütte', 5]] },
  { id: 'stadt', name: 'Die Stadt', dirt: 'Ruß', boss: 'Der Müllschlucker',
    items: [['huetchen', 'Verkehrshütchen', 0], ['tonne', 'Mülltonne', 0], ['hydrant', 'Hydrant', 1], ['laterne', 'Laterne', 1], ['auto', 'Auto', 2], ['taxi', 'Taxi', 2], ['bus', 'Linienbus', 3], ['haus', 'Wohnhaus', 4], ['hochhaus', 'Hochhaus', 5]] },
  { id: 'erde', name: 'Die ganze Welt', dirt: 'Wolken', boss: 'Der Riesenkrake',
    items: [['wald', 'Wald', 0], ['boot', 'Segelboot', 0], ['windrad', 'Windrad', 1], ['dorf', 'Dorf', 1], ['eisberg', 'Eisberg', 2], ['pyramide', 'Pyramide', 2], ['berg', 'Berg', 3], ['vulkan', 'Vulkan', 4], ['burg', 'Burginsel', 5]] },
  { id: 'weltall', name: 'Das Weltall', dirt: 'Sternenstaub', boss: 'Das Schwarze Loch',
    items: [['asteroid', 'Asteroid', 0], ['satellit', 'Satellit', 0], ['rakete', 'Rakete', 1], ['ufo', 'Ufo', 1], ['mond', 'Mond', 2], ['eisplanet', 'Eisplanet', 2], ['planet', 'Planet', 3], ['ringplanet', 'Ringplanet', 4], ['sonne', 'Sonne', 5]] },
];
export const RADIUS = [0.34, 0.45, 0.65, 0.95, 1.35, 1.9]; // Platzbedarf je Stufe

// Welcher Platz welche Stufe trägt: viel Kleinkram, wenig Großes
const COUNTS = [22, 16, 12, 8, 6, 4];
export const SLOT_TIER = COUNTS.flatMap((n, t) => Array(n).fill(t));
export const SLOTS = SLOT_TIER.length;
const BIG = SLOT_TIER.indexOf(3);

// ---- Verbesserungen: [Schlüssel, Name, Text, höchste Stufe, Grundpreis, Preisfaktor, ab Ort] ----
export const UPGRADES = [
  ['size', 'Größerer Sauger', 'Saugt die nächstgrößeren Sachen ein', 99, 0, 0, 0],
  ['bag', 'Dickerer Beutel', 'Alles ist 15 % mehr wert', 200, 25, 1.7, 0],
  ['nozzle', 'Breitere Düse', 'Größere Reichweite', 25, 30, 1.9, 0],
  ['motor', 'Schnellere Räder', 'Mehr Tempo', 15, 40, 2.3, 0],
  ['pull', 'Stärkerer Sog', 'Sachen fliegen schneller rein', 15, 35, 2.2, 0],
  ['robot', 'Saugroboter', 'Sammelt von allein, auch wenn ihr weg seid', 40, 120, 3, 0],
  ['turbo', 'Turbo', 'Leertaste: kurz doppelt so schnell und weiter saugen', 8, 250, 4, 0],
  ['respawn', 'Mehr Unordnung', 'Neue Sachen tauchen schneller auf', 15, 200, 2.4, 0],
  ['combo', 'Saugrausch', 'Ohne Pause saugen bringt immer mehr', 12, 400, 2.9, 0],
  ['ram', 'Stahldüse', 'Mehr Schaden gegen Bosse', 40, 300, 2.1, 0],
  ['luck', 'Goldrausch', 'Öfter goldene Sachen, 10-mal so viel wert', 15, 2500, 3, 1],
  ['magnet', 'Riesenmagnet', 'Taste E: zieht alles in der Nähe auf einmal ein', 8, 4000, 5, 1],
  ['battery', 'Bessere Akkus', 'Roboter schaffen 15 % mehr', 30, 5000, 4, 1],
  ['team', 'Teamgeist', 'Mehr Ertrag für jeden, der gerade mitspielt', 10, 8000, 4, 1],
  ['night', 'Nachtschicht', 'Roboter arbeiten länger und besser, wenn ihr weg seid', 10, 10000, 4, 1],
].map(([key, name, text, max, base, grow, from]) => ({ key, name, text, max, base, grow, from }));

// Dauerhaft, bezahlt mit Goldstaub nach einem Urknall
export const PERKS = [
  ['wert', 'Goldbeutel', 'Alles ist dauerhaft 60 % mehr wert', 30, 3, 1.35],
  ['robo', 'Roboterfamilie', 'Roboter schaffen doppelt so viel', 15, 4, 1.6],
  ['start', 'Guter Start', 'Düse, Räder und Sog starten 2 Stufen höher', 5, 4, 1.8],
  ['boss', 'Bosschreck', '40 % mehr Schaden gegen Bosse', 10, 3, 1.6],
  ['glanz', 'Feingold', 'Goldene Sachen sind noch mehr wert', 10, 4, 1.6],
].map(([key, name, text, max, base, grow]) => ({ key, name, text, max, base, grow }));

const has = (o, k) => o[k] ?? 0;
export const worth = level => 2.4 ** level;             // Grundwert eines Dings der Gesamtstufe (Ort * 6 + Stufe)
export const localSize = s => Math.min(TIERS - 1, has(s.up, 'size') - s.place * TIERS);
// Preis der Größe: wächst stärker als der Wert der Sachen, damit die Beutel-Stufen ihn einholen müssen
const HARD = [1, 12, 80, 180, 220]; // je Ort
const sizePrice = n => 25 * 3.6 ** n * HARD[Math.min(HARD.length - 1, Math.floor(n / TIERS))];
export function price(s, key) {
  const u = UPGRADES.find(x => x.key === key), n = has(s.up, key);
  if (!u) return Infinity;
  if (key === 'size') return Math.ceil(sizePrice(n));
  const start = ['nozzle', 'motor', 'pull'].includes(key) ? has(s.perks, 'start') * 2 : 0;
  return Math.ceil(u.base * u.grow ** Math.max(0, n - start));
}
export function maxed(s, key) {
  if (key === 'size') return localSize(s) >= TIERS - 1;
  return has(s.up, key) >= UPGRADES.find(x => x.key === key).max;
}
export const baitPrice = s => Math.ceil(sizePrice(s.place * TIERS + TIERS - 1) * 1.6);
export const perkPrice = (s, key) => { const p = PERKS.find(x => x.key === key); return Math.ceil(p.base * p.grow ** has(s.perks, key)); };
export const goldFor = s => 12 + 4 * s.runs;

// ---- Wirkung ----
export const scaleOf = s => 1 + localSize(s) * 0.17;
export const rangeOf = s => 1.5 * scaleOf(s) * (1 + has(s.up, 'nozzle') * 0.055);
export const speedOf = s => 6.2 * (1 + has(s.up, 'motor') * 0.06) * (1 + localSize(s) * 0.05);
export const pullMs = (s, tier) => (330 + 130 * Math.max(0, tier)) / (1 + has(s.up, 'pull') * 0.16);
export const respawnMs = s => 9000 / (1 + has(s.up, 'respawn') * 0.14);
export const goldChance = s => has(s.up, 'luck') * 0.008;
export const goldTimes = s => 10 + 5 * has(s.perks, 'glanz');
export const comboTimes = (s, n) => 1 + Math.min(n, 60) * 0.004 * has(s.up, 'combo');
export const turboMs = s => 3000 + 450 * has(s.up, 'turbo');
export const TURBO_WAIT = 16000, MAGNET_WAIT = 25000;
export const magnetRange = s => 5 + has(s.up, 'magnet') * 0.9;
export const nightHours = s => 2 + has(s.up, 'night') * 1.4;
export const nightShare = s => 0.25 + has(s.up, 'night') * 0.05;

// Sammelalbum: 10, 100 und 1000 Stück je Sache bringen je 2 % mehr
export const STEPS = [10, 100, 1000];
export const ALBUM = PLACES.flatMap(p => p.items.map(i => i[0]));
export const stars = n => STEPS.filter(x => (n ?? 0) >= x).length;
export const albumTimes = s => 1 + 0.02 * ALBUM.reduce((sum, k) => sum + stars(s.album[k]), 0);

export const times = (s, people = 1) => 1.15 ** has(s.up, 'bag') * 1.6 ** has(s.perks, 'wert') * albumTimes(s)
  * (1 + 0.04 * has(s.up, 'team') * Math.max(0, people - 1));
// Viele Sauger: jeder bekommt je Ding etwas weniger, zusammen seid ihr trotzdem klar schneller
export const crowd = people => Math.max(1, people) ** -0.35;
// Roboter: Ertrag je Sekunde. Wächst mit dem Ort, damit sie nie wertlos werden.
export const autoRate = (s, people = 1) => has(s.up, 'robot') * 0.045 * worth(has(s.up, 'size')) * (1 + 0.15 * has(s.up, 'battery'))
  * 2 ** has(s.perks, 'robo') * times(s, people);
// Nach jeder Niederlage startet er schwächer, damit niemand für immer hängen bleibt
export const bossHp = (s, people) => Math.round(1000 * Math.max(0.25, 0.88 ** s.fails) * 1.6 ** s.place * Math.max(1, people) ** 0.85);
export const bossHit = s => 26 * (1 + has(s.up, 'ram') * 0.13) * 1.4 ** has(s.perks, 'boss'); // je Sekunde und Spieler
export const bossRange = s => rangeOf(s) + 2.6;

// ---- Verteilung der Dinge: aus Weltnummer, Platz und Durchgang berechnet, darum bei allen gleich ----
function hash(a, b, c, d) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 1, 0x27d4eb2f) ^ Math.imul(d + 11, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const ANY_WAY = ['chips', 'blatt', 'karton', 'auto', 'taxi', 'bus', 'boot', 'rakete', 'karre', 'controller', 'stein']; // der Rest zeigt sein Gesicht zur Kamera
export function thing(place, slot, gen) {
  const tier = SLOT_TIER[slot], kinds = PLACES[place].items.filter(i => i[2] === tier), r = RADIUS[tier];
  const kind = kinds[Math.floor(hash(place, slot, gen, 1) * kinds.length)][0], turn = (hash(place, slot, gen, 4) - 0.5) * (ANY_WAY.includes(kind) ? 6.28 : 2.2), size = 0.9 + hash(place, slot, gen, 5) * 0.2;
  if (tier > 2) { // Großes steht in einem lockeren Raster von 6 x 3 Feldern, damit nichts ineinandersteckt
    const cell = (slot - BIG) * 7 % 18, w = HALF.x / 3, h = HALF.z * 2 / 3, dx = Math.max(0.2, w / 2 - r - 0.1), dz = h / 2 - r - 0.1;
    return { tier, kind, turn, size, x: -HALF.x + w * (cell % 6 + 0.5) + (hash(place, slot, gen, 2) * 2 - 1) * dx, z: -HALF.z + h * (Math.floor(cell / 6) + 0.5) + (hash(place, slot, gen, 3) * 2 - 1) * dz };
  }
  return {
    tier, kind, turn, size,
    x: (hash(place, slot, gen, 2) * 2 - 1) * (HALF.x - r - 0.3), z: (hash(place, slot, gen, 3) * 2 - 1) * (HALF.z - r - 0.3),
  };
}

// ---- Spielstand ----
const fresh = () => ({ v: 1, id: Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join(''),
  place: 0, dust: 0, total: 0, up: {}, perks: {}, gold: 0, runs: 0, baited: false, fails: 0, done: false, time: 0, saved: 0, album: {} });
export const newSave = fresh;
const num = (v, max, whole) => Number.isFinite(v) && v > 0 ? Math.min(max, whole ? Math.floor(v) : v) : 0;
// Spielstände kommen auch von Mitspielern: nur Bekanntes übernehmen, alles begrenzen
export function cleanSave(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || typeof raw.id !== 'string' || !/^[0-9a-f]{12}$/.test(raw.id)) return null;
  const s = fresh();
  s.id = raw.id;
  s.place = num(raw.place, PLACES.length - 1, true);
  for (const k of ['dust', 'total']) s[k] = num(raw[k], 1e60);
  for (const k of ['gold', 'runs', 'fails']) s[k] = num(raw[k], 1e6, true);
  s.time = num(raw.time, 1e9);
  s.saved = num(raw.saved, Date.now());
  s.baited = raw.baited === true;
  s.done = raw.done === true && s.place === PLACES.length - 1;
  for (const u of UPGRADES) { const n = num(raw.up?.[u.key], u.max, true); if (n) s.up[u.key] = n; }
  s.up.size = Math.min(s.place * TIERS + TIERS - 1, Math.max(s.place * TIERS, has(s.up, 'size')));
  for (const p of PERKS) { const n = num(raw.perks?.[p.key], p.max, true); if (n) s.perks[p.key] = n; }
  for (const k of ALBUM) { const n = num(raw.album?.[k], 1e9, true); if (n) s.album[k] = n; }
  return s;
}
export const bigBang = s => {
  const n = { ...fresh(), id: s.id, gold: s.gold + goldFor(s), runs: s.runs + 1, perks: s.perks, album: s.album, time: s.time };
  return startLevels(n);
};
export function startLevels(s) {
  const n = has(s.perks, 'start') * 2;
  if (n) for (const k of ['nozzle', 'motor', 'pull']) s.up[k] = Math.max(has(s.up, k), n);
  return s;
}

const NAMES = ['', ' Tsd.', ' Mio.', ' Mrd.', ' Bio.', ' Brd.', ' Trio.', ' Trd.', ' Quad.', ' Quadrd.'];
export function short(n) {
  if (n < 1000) return (n < 10 && n % 1 ? n.toFixed(1).replace('.', ',') : String(Math.floor(n)));
  let i = Math.floor(Math.log10(n) / 3 + 1e-9);
  if (i >= NAMES.length) return n.toExponential(2).replace('.', ',').replace('e+', ' × 10^');
  const v = n / 1000 ** i, d = v < 10 ? 2 : v < 100 ? 1 : 0, f = 10 ** d;
  return (Math.floor(v * f) / f).toFixed(d).replace('.', ',') + NAMES[i];
}
