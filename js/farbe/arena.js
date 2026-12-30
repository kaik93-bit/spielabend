// Keller-Farbchaos: die Keller-Arena als reine Daten (28 x 20 m). Form siehe docs/farbe.md
// Möbel stehen als Bauform in FORMS (eigene Mitte bei 0, Vorderseite +z) und werden mit put() gedreht hingestellt.
// Zusätzlich zu docs/farbe.md: ARENA.props = [{ name, pos:[x,y,z], turn: 0..3 (Vierteldrehungen wie rotation.y), no }] für die Kulisse.
const b = (x0, x1, y0, y1, z0, z1, kind, part) => ({ min: [x0, y0, z0], max: [x1, y1, z1], kind, part });
const mid = (w, h, d, kind, part) => [b(-w / 2, w / 2, 0, h, -d / 2, d / 2, kind, part)];
const legs = (x, z, h, s, kind) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => b(i * x - s / 2, i * x + s / 2, 0, h, j * z - s / 2, j * z + s / 2, kind, 'bein'));
const couch = (w, kind) => [
  b(-w / 2 + 0.2, w / 2 - 0.2, 0, 0.45, -0.2, 0.5, kind, 'sitz'), b(-w / 2 + 0.2, w / 2 - 0.2, 0, 0.95, -0.5, -0.2, kind, 'lehne'),
  b(-w / 2, -w / 2 + 0.2, 0, 0.64, -0.5, 0.5, kind, 'arm'), b(w / 2 - 0.2, w / 2, 0, 0.64, -0.5, 0.5, kind, 'arm'),
  b(w / 2 - 0.62, w / 2 - 0.24, 0.45, 0.8, -0.2, -0.06, kind, 'kissen')];

export const FORMS = {
  saeule: mid(0.6, 4.6, 0.6, 'saeule'),
  karton: mid(1, 0.8, 0.8, 'karton'), kartonM: mid(0.8, 0.6, 0.7, 'karton'), kartonS: mid(0.6, 0.45, 0.5, 'karton'),
  sofa: couch(2.3, 'sofa'), sessel: couch(1.1, 'sofa'),
  couchtisch: mid(1.2, 0.4, 0.7, 'tisch'),
  tischtennis: [b(-1.37, 1.37, 0.68, 0.76, -0.76, 0.76, 'tisch', 'platte'), b(-0.02, 0.02, 0.76, 0.91, -0.76, 0.76, 'tisch', 'netz'), ...legs(1.1, 0.58, 0.68, 0.08, 'tisch')],
  kicker: [b(-0.72, 0.72, 0.5, 0.92, -0.4, 0.4, 'kicker', 'kasten'), ...legs(0.62, 0.3, 0.5, 0.12, 'kicker')],
  waschmaschine: mid(0.6, 0.86, 0.6, 'waschmaschine'),
  waschturm: [b(-0.3, 0.3, 0, 0.86, -0.3, 0.3, 'waschmaschine', 'unten'), b(-0.3, 0.3, 0.86, 1.72, -0.3, 0.3, 'waschmaschine', 'oben')],
  kuehlschrank: mid(0.7, 1.86, 0.66, 'kuehlschrank'),
  automat: [b(-0.4, 0.4, 0, 1, -0.4, 0.4, 'automat', 'unten'), b(-0.4, 0.4, 1, 1.95, -0.4, 0.12, 'automat', 'oben')],
  regal: mid(2, 2.05, 0.5, 'regal'),
  werkbank: mid(2, 0.92, 0.7, 'werkbank'),
  lowboard: mid(1.8, 0.5, 0.45, 'lowboard'),
  box: mid(0.7, 1.25, 0.6, 'box'),
  kaesten: mid(1.2, 0.96, 0.8, 'kaesten'),
  holzkiste: mid(1.1, 1.05, 1.1, 'holzkiste'),
  mauer: mid(2.6, 4.6, 0.3, 'mauer'), mauerHalb: mid(3, 2.3, 0.3, 'mauer'),
  podest: mid(3.4, 1.05, 2.8, 'podest'),
  stufe: mid(0.5, 0.35, 1.4, 'palette'), stufe2: mid(0.5, 0.7, 1.4, 'palette'),
};

const props = [], boxes = [];
const spin = (x, z, t) => [[x, z], [z, -x], [-x, -z], [-z, x]][t];
const num = n => Math.round(n * 1000) / 1000;
function put(name, x, z, turn = 0, y = 0) {
  const no = props.length;
  props.push({ name, pos: [x, y, z], turn, no });
  for (const q of FORMS[name]) {
    const [x0, z0] = spin(q.min[0], q.min[2], turn), [x1, z1] = spin(q.max[0], q.max[2], turn);
    boxes.push({ min: [num(x + Math.min(x0, x1)), num(y + q.min[1]), num(z + Math.min(z0, z1))], max: [num(x + Math.max(x0, x1)), num(y + q.max[1]), num(z + Math.max(z0, z1))], kind: q.kind, part: q.part, prop: no });
  }
}

// ---- Mitte: Tischtennis zwischen vier Säulen ----
put('tischtennis', 0, 0);
for (const [x, z] of [[-3.4, -2.2], [3.4, -2.2], [-3.4, 2.2], [3.4, 2.2]]) put('saeule', x, z);
// ---- Nordwest: Podest mit Brett und Palettentreppe ----
put('podest', -8.9, -4); put('stufe2', -10.85, -4); put('stufe', -11.35, -4);
put('karton', -9.95, -4.95, 0, 1.05); put('kartonS', -7.6, -2.95, 1, 1.05);
put('regal', -9, -9.75); put('holzkiste', -5.6, -7.7); put('kartonM', -5.6, -7.7, 1, 1.05);
put('karton', -13.5, -9.5, 1); put('kartonM', -13.5, -9.5, 0, 0.8);
// ---- Südost: das zweite Podest ----
put('podest', 8.9, 4); put('stufe2', 10.85, 4); put('stufe', 11.35, 4);
put('kaesten', 9.9, 4.95, 0, 1.05); put('kartonS', 7.6, 2.95, 1, 1.05);
put('regal', 9, 9.75, 2); put('holzkiste', 5.6, 7.7); put('kartonM', 5.6, 7.7, 3, 1.05);
put('karton', 13.5, 9.5, 1); put('kartonM', 13.5, 9.5, 0, 0.8);
// ---- Südwest: Zockerecke ----
put('sofa', -9.2, 3.2); put('regal', -9.2, 2.45, 2); put('couchtisch', -9.2, 5.5); put('sessel', -11.85, 5.5, 1);
put('lowboard', -9.2, 9.775, 2); put('box', -7.8, 9.7, 2); put('box', -10.6, 9.7, 2);
put('automat', -13.0, 9.6, 2); put('automat', -12.15, 9.6, 2);
put('karton', -5, 5.9); put('karton', -5, 5.9, 2, 0.8); put('kartonM', -5, 5.9, 1, 1.6); put('karton', -4.1, 5.9, 1);
put('regal', -13.75, 0, 1);
// ---- Nordost: Waschküche und Werkstatt ----
put('kicker', 9.2, -2.95); put('regal', 9.2, -2.3); put('kaesten', 11.8, -5.6, 1);
put('regal', 5, -5.9); put('holzkiste', 8.4, -6.6); put('kartonM', 8.4, -6.6, 0, 1.05);
for (const x of [6.2, 6.8, 7.4]) put('waschmaschine', x, -9.7);
put('waschturm', 8, -9.7); put('kuehlschrank', 13.65, -9.6);
put('werkbank', 13.65, 0, 3);
// ---- Mitte Nord und Süd ----
put('mauerHalb', -0.3, -4.95); put('sofa', -0.3, -5.6, 2); put('karton', -2.4, -8, 1); put('karton', -2.4, -8, 3, 0.8); put('kartonM', -1.5, -8, 1); put('box', 2.4, -9.7); put('box', -5, -9.7);
put('mauerHalb', 0.3, 4.95); put('sofa', 0.3, 5.6); put('karton', 2.4, 8, 1); put('karton', 2.4, 8, 3, 0.8); put('kartonM', 1.5, 8, 1);
// ---- Halbhohe Deckung in den Seitengängen ----
put('mauer', -6.6, 0.2, 1); put('kartonM', -6.1, 0.9, 1);
put('mauer', 6.6, -0.2, 1); put('kartonM', 6.1, -0.9, 1);
put('holzkiste', -12, -7.2); put('kartonM', -12, -7.2, 1, 1.05); put('holzkiste', 12, 7.2); put('kartonM', 12, 7.2, 1, 1.05);

export const ARENA = {
  half: { x: 14, z: 10 }, height: 4.6, boxes, props,
  ramps: [
    { min: [-7.2, -4.7], max: [-4.4, -3.3], axis: 'x', from: 1.05, to: 0, kind: 'holz' },
    { min: [4.4, 3.3], max: [7.2, 4.7], axis: 'x', from: 0, to: 1.05, kind: 'holz' },
  ],
  spawns: [
    [12, -8.75, 2.2], [-12.75, 7.75, -1.02], [-10.25, -8.25, -2.25], [10.25, 8.25, 0.89], [-12.75, -2.75, -1.78], [12.75, -2.75, 1.78], [-6.75, 8.25, -0.69],
    [6, -8, 2.5], [-4.5, -6, -2.5], [3.75, 6.75, 0.51], [-2.5, 4, -0.56], [2, -3.5, 2.62], [8.25, 1.25, 1.42], [-8, 1, -1.45],
  ],
  nodes: [
    [12, -8.75], [-12.75, 7.75], [-10.25, -8.25], [10.25, 8.25], [-10.25, 8], [9.5, -8.75], [-12.75, -5.25],
    [12.75, 5.25], [-12.75, 3.75], [12.75, -3.75], [-7.75, -8.25], [7.75, 8.25], [-7.75, 8], [-12.75, -2.75],
    [12.75, 2.75], [10, -5.25], [7, -8], [-5.25, 8.75], [-12.25, 1.25], [4.5, -8.75], [12, -1.25],
    [-7.25, 5.5], [7.25, -5], [-10.75, -1.25], [10.75, 1.25], [-2.75, 8.75], [-9.5, 1], [-4.5, -6],
    [3.75, 6.75], [2, -8], [9.25, -0.75], [-6.75, 3], [-8.25, -1.25], [-0.25, 8.75], [4.75, -4.25],
    [-2.5, 6.25], [-4.25, 4], [2.5, -5.5], [-5.5, -2], [5.5, 2], [3, 4.25], [-3, -4],
    [-4.5, 1], [4.5, -1], [-1.75, 3.5], [2, -3], [-0.5, -3.5], [0.75, 3], [-2.5, -0.75],
    [2.5, 0.75], [6.25, 6], [8, 1.5], [-4, -8.5], [7, -2.5], [-0.5, -9], [13, -6.25],
    [-10.25, 4.5], [5, 9], [-2, -6.75], [-13, -8.25], [13, 8.25], [1.25, 6.75],
  ],
  // Punktlichter: Farbe, Stärke, Reichweite in m
  lights: [
    { pos: [-0.3, 3.4, -8.2], color: '#ff8a2a', power: 30, far: 13 }, { pos: [-10.4, 3, 7], color: '#3dff7a', power: 20, far: 12 },
    { pos: [10.4, 3, -7], color: '#22d8ff', power: 19, far: 12 }, { pos: [-11.2, 3.2, -5.4], color: '#22d8ff', power: 15, far: 11 },
    { pos: [11.2, 3.2, 6], color: '#ff8a2a', power: 26, far: 12 },
  ],
};
