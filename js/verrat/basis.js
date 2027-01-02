// Keller-Verräter: Maße, Regeln und kleine Helfer für Gastgeber und Anzeige. Läuft ohne Browser. Vertrag: docs/verrat.md
// Weltmaß: 1 Einheit = 1 Kachel (etwa 1 Meter), x nach rechts, y nach unten. Zeiten in ms.
export const R = {
  takt: 1000 / 30, netz: 2,            // Schritt der Simulation, jeder wievielte geht ins Netz
  radius: 0.4, tempo: 4.7, geist: 5.6, // Figur, Einheiten je Sekunde
  sicht: 8, sichtVerraeter: 9.5, sichtDunkel: 2.6,
  sack: 1.7, melden: 3, nutzen: 1.7, luke: 1.3, glocke: 3, // Reichweiten
  tuer: 10000, tuerAb: 22000,          // so lange zu, so lange danach gesperrt
  sabotageAb: 26000, heizung: 48000,   // Abklingzeit, Countdown beim Heizungsalarm
  flug: 16,                            // so schnell holt ein Geist jemanden ein, dem er zuschaut
  spuk: 14000, spukRuhe: 10000, spukTuer: 4.5, spukLicht: 2400, // Pause je Geist, Pause je Ort, Reichweite zur Tür, Dauer des Flackerns
  glockeAb: 15000,                     // so lange nach Beginn und nach jeder Sitzung ist die Glocke still
  aufgabeMin: 1200,                    // schneller kann niemand eine Aufgabe lösen
  rollen: 5000, alarm: 3600, ergebnis: 5000, rauswurf: 7500, reden: 12000, // Dauer der Phasen
  max: 12, chat: 90,
};
export const FARBEN = [
  ['Ziegelrot', '#e5483b'], ['Blaumann', '#3f7cf0'], ['Flaschengrün', '#22a06b'], ['Pflaume', '#9a5be0'], ['Kupfer', '#f08a3c'], ['Himbeer', '#ee5c9f'],
  ['Türkis', '#27b9c4'], ['Kakao', '#94603a'], ['Zement', '#93a1ad'], ['Senf', '#e3c33a'], ['Limette', '#9bd03f'], ['Kreide', '#eef0e6'],
];
export const KI_NAMEN = ['Rostlaube', 'Kabelsalat', 'Gurkenglas', 'Dosen-Doris', 'Kohlenkalle', 'Ratten-Rita', 'Feuchter Fred', 'Spinnweb-Sven', 'Sicherungs-Susi', 'Rohrzange', 'Waschküche', 'Flaschenpost'];

export const mix = (a, b, k) => a + (b - a) * k;
export const klemm = (v, a, b) => Math.max(a, Math.min(b, v));
export const naeher = (a, b, tempo, dt) => a + (b - a) * (1 - Math.exp(-tempo * dt)); // weich, unabhängig von der Bildrate
export const weit = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createBus() {
  const ears = new Map();
  return {
    on(name, fn) { (ears.get(name) ?? ears.set(name, new Set()).get(name)).add(fn); return () => ears.get(name)?.delete(fn); },
    // Ein Fehler in einem Zuhörer darf die anderen nicht aufhalten
    emit(name, data = {}) { for (const fn of [...ears.get(name) ?? []]) { try { fn(data); } catch (e) { console.error('Verrat', name, e); } } },
    clear() { ears.clear(); },
  };
}
