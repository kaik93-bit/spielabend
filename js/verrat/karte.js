// Keller-Verräter: der Kellerbunker. Kacheln, Kollision, Sichtlinien und Wege. Läuft ohne Browser. Vertrag: docs/verrat.md
import { R } from './basis.js';

export const W = 60, H = 44;
export const RAEUME = [
  { id: 'strom', name: 'Stromkeller', x: 3, y: 3, w: 15, h: 10 },
  { id: 'server', name: 'Serverraum', x: 24, y: 2, w: 13, h: 9 },
  { id: 'gaming', name: 'Gaming-Ecke', x: 43, y: 3, w: 14, h: 10 },
  { id: 'lueftung', name: 'Lüftung', x: 3, y: 17, w: 11, h: 8 },
  { id: 'zentrale', name: 'Zentrale', x: 23, y: 15, w: 15, h: 11 },
  { id: 'heizung', name: 'Heizungsraum', x: 3, y: 30, w: 14, h: 11 },
  { id: 'lager', name: 'Pfandlager', x: 23, y: 31, w: 15, h: 10 },
  { id: 'werkstatt', name: 'Werkstatt', x: 43, y: 29, w: 14, h: 12 },
];
// Gänge, drei Kacheln breit, am Ende zwei Nischen
export const GAENGE = [[18, 6, 6, 3], [37, 5, 6, 3], [7, 13, 3, 4], [14, 20, 9, 3], [7, 25, 3, 5], [29, 11, 3, 4], [29, 26, 3, 5], [17, 35, 6, 3], [38, 34, 5, 3], [49, 13, 3, 16], [38, 19, 11, 3], [52, 23, 2, 2], [20, 38, 2, 2]];
// Vorsprünge: gemauerte Ecken, die in die Räume ragen und sie verwinkeln
export const ECKEN = [[16, 10, 2, 3], [24, 9, 2, 2], [43, 10, 2, 3], [3, 23, 2, 2], [14, 30, 3, 2], [36, 39, 2, 2], [55, 29, 2, 2]];
// Je Öffnung eine Tür: Kacheln x, y, w, h. Geschlossen wird immer ein ganzer Raum.
export const TUEREN = [
  ['strom', 18, 6, 1, 3], ['strom', 7, 13, 3, 1], ['server', 23, 6, 1, 3], ['server', 37, 5, 1, 3], ['server', 29, 11, 3, 1],
  ['gaming', 42, 5, 1, 3], ['gaming', 49, 13, 3, 1], ['lueftung', 7, 16, 3, 1], ['lueftung', 14, 20, 1, 3], ['lueftung', 7, 25, 3, 1],
  ['heizung', 7, 29, 3, 1], ['heizung', 17, 35, 1, 3], ['lager', 22, 35, 1, 3], ['lager', 38, 34, 1, 3], ['lager', 29, 30, 3, 1],
  ['werkstatt', 42, 34, 1, 3], ['werkstatt', 49, 28, 3, 1],
].map(([raum, x, y, w, h], id) => ({ id, raum, x, y, w, h }));
// Möbel: versperren den Weg, hohe auch die Sicht
export const MOEBEL = [
  ['trafo', 6, 6, 3, 3, 1], ['schaltschrank', 12, 3, 4, 1, 1], ['kabelrolle', 13, 10, 2, 2, 0],
  ['serverschrank', 26, 4, 1, 4, 1], ['serverschrank', 34, 4, 1, 4, 1], ['monitore', 29, 2, 3, 1, 0],
  ['sofa', 46, 9, 4, 1, 0], ['tv', 46, 3, 4, 1, 0], ['couchtisch', 47, 6, 2, 1, 0], ['automat', 55, 6, 2, 3, 1], ['tischkicker', 52, 10, 3, 2, 0],
  ['ventilator', 5, 20, 2, 2, 1], ['rohre', 11, 17, 3, 1, 1], ['pult', 12, 24, 1, 1, 0],
  ['tisch', 28, 18, 5, 4, 0], ['regal', 23, 23, 1, 3, 1], ['pflanze', 36, 15, 2, 1, 0], ['regal', 37, 23, 1, 3, 1], ['pult', 36, 25, 1, 1, 0],
  ['kessel', 8, 34, 4, 3, 1], ['kohle', 3, 38, 3, 3, 0], ['fass', 15, 32, 2, 2, 0], ['pult', 15, 40, 1, 1, 0],
  ['kisten', 26, 33, 2, 3, 1], ['kisten', 33, 33, 2, 3, 1], ['pfandautomat', 29, 40, 3, 1, 1], ['palette', 24, 39, 2, 2, 0],
  ['werkbank', 46, 33, 4, 2, 0], ['regal', 56, 32, 1, 4, 1], ['motorblock', 52, 36, 3, 2, 1], ['pult', 55, 40, 1, 1, 0], ['holz', 46, 40, 4, 1, 0],
  ['bank', 53, 23, 1, 2, 0], ['geruempel', 20, 39, 2, 1, 0],
].map(([art, x, y, w, h, hoch], id) => ({ id, art, x, y, w, h, hoch: !!hoch }));
export const TISCH = { x: 30.5, y: 20, r: 2.6 };                  // Stammtisch mit der Kellerglocke
export const START = Array.from({ length: R.max }, (_, i) => { const a = -Math.PI / 2 + i / R.max * Math.PI * 2; return [TISCH.x + Math.cos(a) * 4.3, TISCH.y + Math.sin(a) * 3.3]; });
// Stationen: Ort, an dem das Gerät steht. Man muss näher als R.nutzen sein.
export const STATIONEN = [
  ['kabel', 'strom', 4.5, 3.6], ['takt', 'strom', 16.9, 3.6], ['kabel', 'gaming', 53.5, 3.6], ['kabel', 'werkstatt', 44.5, 29.6],
  ['pin', 'server', 25, 2.6], ['laden', 'server', 35.8, 2.6], ['laden', 'gaming', 44.6, 3.6], ['laden', 'lueftung', 4.2, 17.6],
  ['pfand', 'lager', 30.5, 39.6], ['pfand', 'lager', 24, 31.6], ['takt', 'heizung', 15.5, 40.4], ['takt', 'lueftung', 12.5, 24.5],
  ['muell', 'zentrale', 24.6, 15.6], ['muell', 'lager', 36.6, 31.6], ['muell', 'werkstatt', 55.5, 40.5], ['pin', 'heizung', 4, 30.6], ['kabel', 'zentrale', 36.5, 25.5],
].map(([art, raum, x, y], id) => ({ id, art, raum, x, y }));
export const ARTEN = { kabel: 'Kabel verbinden', pfand: 'Pfand sortieren', pin: 'Server-Code eingeben', takt: 'Sicherung kalibrieren', muell: 'Müll runterbringen', laden: 'Daten übertragen' };
// Aufgaben, die man bekommen kann: nacheinander an diesen Stationen zu erledigen
export const AUFGABEN = [[0], [1], [2], [3], [4], [5, 6], [7, 5], [8], [9], [10], [11], [12, 14], [13], [15], [16]].map((orte, id) => ({ id, art: STATIONEN[orte[0]].art, orte }));
// Kohlenluken: in einem Netz kommt man von jeder zu jeder
export const LUKEN = [[0, 4.5, 11.5], [0, 12, 23], [0, 4.5, 32.5], [1, 35.8, 9.5], [1, 55.5, 11.8], [1, 36.3, 17.5], [2, 24.5, 33.5], [2, 44.5, 39.5], [2, 27, 24.8]].map(([netz, x, y], id) => ({ id, netz, x, y }));
// wand: dort hängt das Gerät
export const KAMERAS = [
  { id: 0, name: 'Gang West', x: 8.5, y: 15, r: 6, wand: [6.75, 14.1] }, { id: 1, name: 'Zentrale', x: 30.5, y: 20, r: 7, wand: [28.3, 14.35] },
  { id: 2, name: 'Gang Ost', x: 50.5, y: 20, r: 7, wand: [52.25, 18.6] }, { id: 3, name: 'Gang Süd', x: 20, y: 36.5, r: 6, wand: [20, 34.35] },
];
export const MONITOR = { x: 30.5, y: 3.2 };                        // Überwachung im Serverraum
export const REPARATUR = { strom: [{ x: 14, y: 4.3 }], heizung: [{ x: 9.1, y: 37.5 }, { x: 53.5, y: 29.6 }] }; // zwei Ventile, weit auseinander

// ---- Kacheln: 0 Fels, 1 Boden, 2 niedriges Möbel, 3 hohes Möbel ----
export const KACHEL = new Uint8Array(W * H);
const TUER = new Int16Array(W * H).fill(-1);
const fuell = (x, y, w, h, v, feld = KACHEL) => { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) feld[b * W + a] = v; };
for (const r of RAEUME) fuell(r.x, r.y, r.w, r.h, 1);
for (const g of GAENGE) fuell(...g, 1);
for (const e of ECKEN) fuell(...e, 0);
for (const m of MOEBEL) fuell(m.x, m.y, m.w, m.h, m.hoch ? 3 : 2);
for (const t of TUEREN) fuell(t.x, t.y, t.w, t.h, t.id, TUER);
const kachel = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : KACHEL[(y | 0) * W + (x | 0)];
export const tuerBei = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? -1 : TUER[(y | 0) * W + (x | 0)];
// zu: Set geschlossener Türen (ids)
const fest = (x, y, zu) => kachel(x, y) !== 1 || (zu?.size > 0 && zu.has(tuerBei(x, y)));
export const blind = (x, y, zu) => { const k = kachel(x, y); return k === 0 || k === 3 || (zu?.size > 0 && zu.has(tuerBei(x, y))); };

// Kreis aus allen festen Kacheln schieben. So gleitet man an Kanten und Ecken entlang.
const ort = [0, 0];
function schieb(x, y, zu, r) {
  for (let n = 0; n < 3; n++) {
    let ruhig = true;
    for (let b = Math.floor(y - r); b <= Math.floor(y + r); b++) for (let a = Math.floor(x - r); a <= Math.floor(x + r); a++) {
      if (!fest(a, b, zu)) continue;
      const nx = Math.max(a, Math.min(a + 1, x)), ny = Math.max(b, Math.min(b + 1, y)), dx = x - nx, dy = y - ny, d = Math.hypot(dx, dy);
      if (d >= r - 1e-6) continue;
      ruhig = false;
      if (d > 1e-6) { x = nx + dx / d * r; y = ny + dy / d * r; } else { // Mittelpunkt steckt drin: zur nächsten Seite hinaus
        const s = [x - a, a + 1 - x, y - b, b + 1 - y], i = s.indexOf(Math.min(...s));
        if (i === 0) x = a - r; else if (i === 1) x = a + 1 + r; else if (i === 2) y = b - r; else y = b + 1 + r;
      }
    }
    if (ruhig) break;
  }
  ort[0] = x; ort[1] = y;
  return ort;
}
// Strecke laufen, nie durch Wände. Liefert immer dieselbe Liste [x, y], also gleich auslesen.
export function bewege(x, y, dx, dy, zu, geist = false) {
  if (geist) { ort[0] = Math.max(1, Math.min(W - 1, x + dx)); ort[1] = Math.max(1, Math.min(H - 1, y + dy)); return ort; }
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.25));
  ort[0] = x; ort[1] = y;
  for (let i = 0; i < n; i++) schieb(ort[0] + dx / n, ort[1] + dy / n, zu, R.radius);
  return ort;
}
// Freie Sicht von Punkt zu Punkt
export function sicht(x1, y1, x2, y2, zu) {
  const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 0.2);
  for (let i = 1; i < n; i++) if (blind(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n, zu)) return false;
  return true;
}
// Nächste Tür im Umkreis, sonst null
export function tuerNahe(x, y, max) {
  let best = null;
  for (const t of TUEREN) { const d = Math.hypot(t.x + t.w / 2 - x, t.y + t.h / 2 - y); if (d < max) { max = d; best = t; } }
  return best;
}
export const raumBei = (x, y) => RAEUME.find(r => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h) ?? null;

// ---- Wege (A*) ----
const kosten = new Float32Array(W * H), her = new Int32Array(W * H), fertig = new Uint8Array(W * H);
const SCHRITT = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]];
function naechste(x, y) { // nächste freie Kachel
  let best = -1, wert = Infinity;
  for (let b = Math.floor(y) - 3; b <= y + 3; b++) for (let a = Math.floor(x) - 3; a <= x + 3; a++) {
    if (kachel(a, b) !== 1 || a < 0 || b < 0) continue;
    const d = Math.hypot(a + 0.5 - x, b + 0.5 - y);
    if (d < wert) { wert = d; best = b * W + a; }
  }
  return best;
}
// Liste von Punkten [[x, y], ...] bis in die Nähe des Ziels, leer wenn es keinen Weg gibt. Geschlossene Türen kosten nur extra.
export function weg(x1, y1, x2, y2, zu) {
  const von = naechste(x1, y1), nach = naechste(x2, y2);
  if (von < 0 || nach < 0) return [];
  kosten.fill(Infinity); fertig.fill(0);
  const zx = nach % W, zy = (nach / W) | 0, offen = [von], f = new Map([[von, 0]]);
  kosten[von] = 0; her[von] = -1;
  while (offen.length) {
    let bi = 0;
    for (let i = 1; i < offen.length; i++) if (f.get(offen[i]) < f.get(offen[bi])) bi = i;
    const k = offen[bi];
    offen[bi] = offen.at(-1); offen.pop();
    if (k === nach) break;
    if (fertig[k]) continue;
    fertig[k] = 1;
    const x = k % W, y = (k / W) | 0;
    for (const [dx, dy, d] of SCHRITT) {
      const a = x + dx, b = y + dy, n = b * W + a;
      if (kachel(a, b) !== 1 || (dx && dy && (kachel(a, y) !== 1 || kachel(x, b) !== 1)) || fertig[n]) continue;
      const g = kosten[k] + d + (zu?.has(TUER[n]) ? 20 : 0);
      if (g >= kosten[n]) continue;
      kosten[n] = g; her[n] = k;
      f.set(n, g + Math.hypot(zx - a, zy - b));
      offen.push(n);
    }
  }
  if (kosten[nach] === Infinity) return [];
  const out = [];
  for (let k = nach; k !== von && k >= 0; k = her[k]) out.push([k % W + 0.5, ((k / W) | 0) + 0.5]);
  return out.reverse();
}
