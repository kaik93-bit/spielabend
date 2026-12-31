// Pfand-Chaos: alle Regeln und Preise, rein rechnerisch. Zum Umbalancieren reicht diese Datei.
// s = Spielstand { id, geld, weg, dosen, up: { key: Stufe }, runde, zeit, saved }
export const BERG = 1e9;             // Dosen je Lieferung
export const GRIFF_MS = 260;         // Pause zwischen zwei Griffen am Anfang
export const COMBO_PAUSE = 1100;     // so lange hält die Combo ohne Griff (ms)
export const COMBO_SCHRITT = 0.1;    // je Griff mehr
export const GOLD_MS = 9000;         // so lange liegt die Gold-Dose bereit
export const FIEBER = 5, FIEBER_MS = 15000;
export const HAPPY = 2;

export const GRUPPEN = [['klick', 'Klick-Power'], ['auto', 'Automation'], ['gross', 'Großgerät'], ['wert', 'Pfand & Events']];

// preis = erste Stufe, mal = Faktor je Stufe. rate = Dosen/s je Stufe, alle = Abstand der Fuhren in ms (sonst Dauerlauf)
export const UPGRADES = [
  { key: 'greif', gruppe: 'klick', name: 'Doppelte Greif-Technik', max: 20, preis: 8, mal: 11 },
  { key: 'handschuh', gruppe: 'klick', name: 'Pfand-Handschuhe', max: 10, preis: 60, mal: 9 },
  { key: 'sack', gruppe: 'klick', name: 'Blauer Müllsack', max: 10, preis: 150, mal: 10 },
  { key: 'wagen', gruppe: 'klick', name: 'Klappriger Einkaufswagen', max: 8, preis: 400, mal: 14 },

  { key: 'kumpel', gruppe: 'auto', name: 'Discord-Kumpel', max: 100, preis: 25, mal: 1.17, rate: 1 },
  { key: 'automat', gruppe: 'auto', name: 'Zweiter Pfandautomat', max: 5, preis: 6000, mal: 45 },
  { key: 'band', gruppe: 'auto', name: 'Alu-Förderband', max: 100, preis: 700, mal: 1.18, rate: 6 },
  { key: 'blaeser', gruppe: 'auto', name: 'Laubbläser-Umbau', max: 100, preis: 12000, mal: 1.19, rate: 28, alle: 6000 },

  { key: 'presse', gruppe: 'gross', name: 'Dosen-Presse', max: 100, preis: 120000, mal: 1.2, rate: 85 },
  { key: 'bagger', gruppe: 'gross', name: 'Mini-Radlader', max: 100, preis: 1.1e6, mal: 1.21, rate: 280, alle: 10000 },
  { key: 'trichter', gruppe: 'gross', name: 'Mega-Saugrohr', max: 100, preis: 9e6, mal: 1.22, rate: 950 },
  { key: 'lkw', gruppe: 'gross', name: 'Pfand-LKW mit Rampe', max: 100, preis: 6e7, mal: 1.23, rate: 3200, alle: 30000 },

  { key: 'politur', gruppe: 'wert', name: 'Etiketten-Polierer', max: 4, preis: 900, mal: 60 },
  { key: 'scanner', gruppe: 'wert', name: 'Schnell-Scanner', max: 10, preis: 4000, mal: 20 },
  { key: 'magnet', gruppe: 'wert', name: 'Gold-Dosen-Magnet', max: 5, preis: 1500, mal: 20 },
  { key: 'happy', gruppe: 'wert', name: '„Chef schaut weg“', max: 5, preis: 5000, mal: 22 },
];
export const upgrade = key => UPGRADES.find(u => u.key === key);
export const MASCHINEN = UPGRADES.filter(u => u.rate).map(u => u.key);

const WERTE = [0.25, 0.35, 0.5, 0.75, 1];
const MEILEN = [10, 25, 50, 75, 100]; // hier verdoppelt sich die Maschine
const L = (s, key) => s.up[key] ?? 0;
export const stufe = L;

export const preis = (s, key) => { const u = upgrade(key), p = u.preis * u.mal ** L(s, key); return p < 100 ? Math.ceil(p) : Number(p.toPrecision(3)); };
export const voll = (s, key) => L(s, key) >= upgrade(key).max;
// Erst zeigen, wenn es in Reichweite kommt: der nächste Kauf bleibt als Ziel sichtbar
export const offen = (s, key) => L(s, key) > 0 || s.dosen * 0.25 >= upgrade(key).preis * 0.12;
export const meile = (s, key) => MEILEN.find(m => m > L(s, key)) ?? null;

export const bonus = s => 2 ** s.runde;                       // „Neue Lieferung“: dauerhaft doppelt
export const wert = s => WERTE[Math.min(L(s, 'politur'), WERTE.length - 1)]; // € je Dose ohne Ereignisse
export const tempo = s => 1.5 ** L(s, 'scanner') * 2 ** L(s, 'automat') * bonus(s); // alle Maschinen
// Dosen je Sekunde einer Maschine (Fuhren im Schnitt)
export function rate(s, key) {
  const u = upgrade(key), n = L(s, key);
  return u.rate && n ? u.rate * n * 2 ** MEILEN.filter(m => m <= n).length * tempo(s) : 0;
}
export const autoRate = s => MASCHINEN.reduce((sum, k) => sum + rate(s, k), 0);
export const fuhre = (s, key) => rate(s, key) * upgrade(key).alle / 1000; // Dosen einer Fuhre

export const griffMs = s => Math.max(110, GRIFF_MS * 0.93 ** L(s, 'handschuh'));
// Dosen je Griff ohne Combo. Handschuhe greifen mit, was die Maschinen lostreten, so bleibt Klicken immer lohnend.
export const griff = s => 2 ** L(s, 'greif') * (1 + 0.15 * L(s, 'handschuh')) * bonus(s) + autoRate(s) * 0.003 * L(s, 'handschuh');
// Viele Hände stehen sich im Weg: mehr Leute sind schneller fertig, aber nicht viermal so schnell
export const team = leute => Math.max(1, leute) ** -0.5;
export const sackMal = s => L(s, 'sack') ? 1 + L(s, 'sack') : 0; // jeder 5. Griff zählt zusätzlich so oft
export const comboMax = s => 3 + 0.5 * L(s, 'wagen');
export const comboMal = (s, n) => Math.min(comboMax(s), 1 + Math.max(0, n - 1) * COMBO_SCHRITT);

export const goldAbstand = s => [30000 * 0.86 ** L(s, 'magnet'), 45000 * 0.86 ** L(s, 'magnet')];
export const happyMs = s => L(s, 'happy') ? 8000 + 4000 * L(s, 'happy') : 0;
export const happyAbstand = () => [60000, 100000];

// Sichtbare Größe des Bergs, 1 = voll, 0 = weg. Halb logarithmisch, damit man schon die ersten Tausend sieht.
export function berg(weg) {
  const x = Math.min(1, Math.max(0, weg / BERG));
  return 1 - (0.42 * Math.log10(1 + weg / 40) / Math.log10(1 + BERG / 40) + 0.58 * x);
}

// Kurzer Text für die Karte: was die nächste Stufe bringt
export function wirkung(s, key) {
  const n = L(s, key), next = { ...s, up: { ...s.up, [key]: n + 1 } }, u = upgrade(key);
  if (voll(s, key)) return 'Voll ausgebaut';
  if (u.rate) return `+${zahl(rate(next, key) - rate(s, key))} Dosen/s`;
  return {
    greif: () => 'Doppelt so viel je Griff',
    handschuh: () => `Schneller, +${zahl(griff(next) - griff(s))} je Griff`,
    sack: () => `Jeder 5. Griff bringt ×${sackMal(next) + 1}`,
    wagen: () => `Combo bis ×${komma(comboMax(next))}`,
    automat: () => 'Maschinen ×2',
    politur: () => `${euro(wert(next))} je Dose`,
    scanner: () => 'Maschinen ×1,5',
    magnet: () => 'Gold-Dosen kommen öfter',
    happy: () => `${happyMs(next) / 1000} s lang doppelt Geld`,
  }[key]();
}

const komma = v => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });
// 1234 -> 1.234, 1234567 -> 1,23 Mio.
export function zahl(v) {
  if (v < 10 && v % 1) return komma(v);
  if (v < 1e5) return Math.floor(v).toLocaleString('de-DE');
  const [t, name] = v < 1e6 ? [1e3, 'Tsd.'] : v < 1e9 ? [1e6, 'Mio.'] : v < 1e12 ? [1e9, 'Mrd.'] : [1e12, 'Bio.'];
  const x = Math.floor(v / t * 100) / 100;
  return `${x.toLocaleString('de-DE', { maximumFractionDigits: x < 10 ? 2 : x < 100 ? 1 : 0 })} ${name}`;
}
export const euro = v => v < 1000 ? v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €' : zahl(v) + ' €';

export const neu = (runde = 0) => ({ id: Math.random().toString(36).slice(2, 12), geld: 0, weg: 0, dosen: 0, up: {}, runde, zeit: 0, saved: 0 });
// Spielstand aus dem Browser prüfen, null = unbrauchbar
export function sauber(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  const n = (v, max) => Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0;
  const s = { ...neu(Math.floor(n(raw.runde, 60))), id: raw.id.slice(0, 16), geld: n(raw.geld, 1e18), weg: n(raw.weg, BERG), dosen: n(raw.dosen, 1e18), zeit: n(raw.zeit, 1e9), saved: n(raw.saved, 1e15) };
  for (const u of UPGRADES) { const v = Math.floor(n(raw.up?.[u.key], u.max)); if (v) s.up[u.key] = v; }
  return s;
}
