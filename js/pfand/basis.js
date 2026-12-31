// Pfand-Chaos: Lageplan der Garage und Ereignis-Verteiler für alle Teile. Vertrag: docs/pfand.md
// Meter, y nach oben, die Kamera schaut nach -Z. Links hinten der Berg, rechts die Automaten, vorne die Spieler.
export const PLAN = {
  kamera: { pos: [1.2, 4.6, 14.5], ziel: [0.2, 2.5, -1.5], fov: 46 },
  raum: { x: [-15, 13], z: [-16, 13], hoch: 9 },      // begehbare Fläche, hinten offen zur Einfahrt
  berg: { x: -5.5, z: -6, radius: 8.5, hoch: 8 },     // bei voller Größe; Fuß reicht vorne bis z = 2.5
  automat: [{ x: 6.6, z: -0.6, dreh: -0.35 }, { x: 9.1, z: 0.6, dreh: -0.55 }], // dreh um y, 0 = schaut nach +Z
  schlitz: [0, 1.55, 0.62],                           // Einwurf am Automaten, in dessen eigenen Koordinaten
  spieler: { x: [-4.2, 3.4], z: [3.4, 6.2] },         // hier stehen die Figuren
  kumpel: { von: [-1.2, 2.2], bis: [5.4, 1.4] },      // Laufweg [x, z] zwischen Bergfuß und Automat 1
  band: { von: [0.6, -2.2], bis: [5.6, -1.6], hoch: 1.0 },
  blaeser: { x: 0.5, z: 1.2 },                        // pustet Richtung Berg
  presse: { x: 2.6, z: -5.2 },
  bagger: { x: 0.8, z: -0.3, bis: [3.35, -0.3] },     // pendelt zwischen Bergfuß und Kasten am Automaten
  trichter: { x: -5.5, y: 8.9, z: -6.8 },             // Saugrohr hängt über dem Berg, Rohr läuft nach rechts hinten
  lkw: { x: 6.4, z: -9.6 },                           // Heck zur Kamera, fährt durchs hintere Tor ab
  gold: [[-0.6, 3.1], [1.6, 2.5], [-2.8, 3.9], [2.9, 3.6], [-4.4, 3.4], [0.6, 4.4]], // Ruheplätze der Gold-Dose [x, z]
};
export const DOSE = { r: 0.13, h: 0.42 };             // etwas größer als echt, damit man sie erkennt
export const FARBEN = { orange: '#ff7a47', gruen: '#35f08f', cyan: '#4fd0e6', schwarz: '#15161c', gold: '#ffcf5a' };

export function createBus() {
  const ears = new Map();
  return {
    on(name, fn) { (ears.get(name) ?? ears.set(name, new Set()).get(name)).add(fn); return () => ears.get(name)?.delete(fn); },
    // Ein Fehler in einem Zuhörer darf die anderen nicht aufhalten
    emit(name, data = {}) { for (const fn of [...ears.get(name) ?? []]) { try { fn(data); } catch (e) { console.error('Pfand', name, e); } } },
    clear() { ears.clear(); },
  };
}
export const mix = (a, b, k) => a + (b - a) * k;
export const naeher = (a, b, tempo, dt) => a + (b - a) * (1 - Math.exp(-tempo * dt)); // weich nachziehen, unabhängig von der Bildrate
