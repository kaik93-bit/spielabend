// Keller-Claim: Karte, Regeln und kleine Helfer, die Gastgeber und Anzeige teilen. Läuft auch ohne Browser. Vertrag: docs/claim.md
// Weltmaße: Mitte der runden Arena ist 0,0, x nach rechts, y nach unten, Winkel in rad (0 = rechts, wie Math.atan2(y, x)).
export const R = {
  radius: 80,          // Arena
  zelle: 0.4,          // Kantenlänge einer Zelle im Gitter
  tempo: 15,           // je Sekunde
  drehen: 6.5,         // höchstens rad je Sekunde
  kopf: 1.15,          // Radius der Figur
  spur: 1.5,           // Breite der Spur
  start: 4.6,          // Radius der Startfläche
  takt: 1000 / 30,     // Schritt der Simulation in ms
  netz: 2,             // jeder wievielte Schritt geht ins Netz
  schutz: 1500,        // ms unverwundbar nach dem Einstieg, solange man auf der eigenen Fläche ist
  eigene: 5,           // so lang ist das jüngste Stück der eigenen Spur ungefährlich
  wieder: 900,         // frühestens so viele ms nach dem Tod wieder rein
  showdown: 120000,    // ms
  schluss: 25000,      // ms Ergebnis nach dem Showdown, dann Siegerehrung
  goldAnteil: 15, goldKills: 3, // schaltet den Gold-Skin frei
  jeProzent: 10, jeKill: 20,    // Punkte
};
// Gitter: N x N Zellen, eine Zelle = Nummer des Besitzers (0 = frei). Außen bleibt ein Rand aus freien Zellen.
export const N = Math.ceil(2 * R.radius / R.zelle) + 6;
const HALB = N * R.zelle / 2;
export const spalte = x => Math.floor((x + HALB) / R.zelle);            // auch für Zeilen (y)
export const mitte = i => (i + 0.5) * R.zelle - HALB;                   // Mitte der Spalte oder Zeile i
export const zelleBei = (x, y) => { const a = spalte(x), b = spalte(y); return a < 0 || b < 0 || a >= N || b >= N ? -1 : b * N + a; };
export const drin = (x, y, rand = 0) => x * x + y * y <= (R.radius - rand) ** 2;
// Alle Zellen der Arena, einmal berechnet: 1 = gehört zur Arena
export const ARENA = new Uint8Array(N * N);
let summe = 0;
for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) if (drin(mitte(a), mitte(b))) { ARENA[b * N + a] = 1; summe++; }
export const ZELLEN = summe;
export const prozent = zellen => zellen / ZELLEN * 100;

export const dreh = w => Math.atan2(Math.sin(w), Math.cos(w));
export const mix = (a, b, k) => a + (b - a) * k;
export const klemm = (v, a, b) => Math.max(a, Math.min(b, v));
export const naeher = (a, b, tempo, dt) => a + (b - a) * (1 - Math.exp(-tempo * dt)); // weich, unabhängig von der Bildrate

// Ein Bewegungsschritt für { x, y, w, ziel }: weich zum Ziel drehen, laufen, am Rand entlanggleiten.
// Gastgeber und Vorhersage beim Spieler benutzen genau diese Funktion.
export function lauf(f, dt) {
  f.w = dreh(f.w + klemm(dreh(f.ziel - f.w), -R.drehen * dt, R.drehen * dt));
  f.x += Math.cos(f.w) * R.tempo * dt;
  f.y += Math.sin(f.w) * R.tempo * dt;
  const weit = Math.hypot(f.x, f.y), max = R.radius - R.kopf;
  if (weit > max) { f.x *= max / weit; f.y *= max / weit; }
}
// Aufsteigend sortierte Zellnummern <-> kurze Liste [Abstand zum letzten Ende, Länge, ...]
export function packe(zellen) {
  const out = [];
  let ende = 0;
  for (let i = 0; i < zellen.length;) {
    let j = i + 1;
    while (j < zellen.length && zellen[j] === zellen[j - 1] + 1) j++;
    out.push(zellen[i] - ende, j - i);
    ende = zellen[j - 1] + 1;
    i = j;
  }
  return out;
}
export function entpacke(liste) {
  const out = [];
  let at = 0;
  for (let i = 0; i + 1 < liste.length; i += 2) { at += liste[i]; for (let k = 0; k < liste[i + 1]; k++) out.push(at++); }
  return Int32Array.from(out);
}
export function createBus() {
  const ears = new Map();
  return {
    on(name, fn) { (ears.get(name) ?? ears.set(name, new Set()).get(name)).add(fn); return () => ears.get(name)?.delete(fn); },
    // Ein Fehler in einem Zuhörer darf die anderen nicht aufhalten
    emit(name, data = {}) { for (const fn of [...ears.get(name) ?? []]) { try { fn(data); } catch (e) { console.error('Claim', name, e); } } },
    clear() { ears.clear(); },
  };
}
