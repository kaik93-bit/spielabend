// Keller-Farbchaos: eigene 3D-Modelle einsetzen.
//
// So geht es:
//   1. Modell als .glb speichern (in Blender: Datei > Exportieren > glTF 2.0, Format „glTF-Binär“).
//   2. Die Datei in den Ordner assets/farbe/ legen, zum Beispiel assets/farbe/sofa.glb
//   3. Unten in der Tabelle in der passenden Zeile url: null durch den Dateinamen ersetzen: url: 'sofa.glb'
// Fertig. Fehlt die Datei oder ist sie kaputt, erscheint automatisch wieder das eingebaute Modell.
//
// Die übrigen Angaben:
//   scale  Größe: 1 = wie eingebaut, 2 = doppelt so groß
//   turn   Drehung um die Hochachse in Grad, falls das Modell in die falsche Richtung schaut (0, 90, 180, 270)
//   lift   Anheben in Metern (negativ = absenken)
//   fit    Wunschmaß [Breite, Höhe, Tiefe] in Metern. Das Modell wird ohne Verzerren hineingepasst und mittig auf den
//          Boden gestellt. null = Größe und Nullpunkt aus der Datei übernehmen.
// Richtung: Figuren und Blaster schauen nach -Z (in Blender: nach +Y).
// Einfärben: Ein Material namens „farbe“ bekommt bei Figur und Blaster die Farbe des Spielers.
// Draco- oder Meshopt-gepackte Dateien gehen nicht, beim Export also die Komprimierung auslassen.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const MODELS = {
  blaster:       { url: null, scale: 1, turn: 0, lift: 0, fit: null },            // Nullpunkt am Griff
  figur:         { url: null, scale: 1, turn: 0, lift: 0, fit: [1.2, 1.7, 1.2] },   // Nullpunkt zwischen den Füßen
  // Möbel der Arena: Die Größe gibt die Arena vor, scale also bei 1 lassen, sonst passen Bild und Deckung nicht zusammen
  sofa:          { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  sessel:        { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  tisch:         { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  tischtennis:   { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  lowboard:      { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  karton:        { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  holzkiste:     { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  kaesten:       { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  palette:       { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  regal:         { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  werkbank:      { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  podest:        { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  saeule:        { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  mauer:         { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  automat:       { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  kicker:        { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  box:           { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  kuehlschrank:  { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  waschmaschine: { url: null, scale: 1, turn: 0, lift: 0, fit: null },
  waschturm:     { url: null, scale: 1, turn: 0, lift: 0, fit: null },
};

const ROOT = new URL('../../assets/farbe/', import.meta.url).href;
const files = new Map(); // Name -> { job, users, scene }

function fetchModel(name, url) {
  let f = files.get(name);
  if (!f) {
    f = { users: 0, scene: null };
    f.job = new GLTFLoader().loadAsync(new URL(url, ROOT).href).then(({ scene }) => f.scene = scene);
    f.job.catch(() => { if (files.get(name) === f) files.delete(name); }); // beim nächsten Mal neu versuchen
    files.set(name, f);
  }
  return f;
}
// Klon, der Geometrie und Material teilt. Modelle mit Knochen bekommen ein eigenes Skelett.
function copy(scene) {
  const out = scene.clone(true), from = [], to = new Map();
  scene.traverse(o => from.push(o));
  let i = 0;
  out.traverse(o => to.set(from[i++], o));
  for (const [a, b] of to) if (a.isSkinnedMesh) b.bind(new THREE.Skeleton(a.skeleton.bones.map(q => to.get(q) ?? q), a.skeleton.boneInverses), a.bindMatrix);
  out.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.isSkinnedMesh) o.frustumCulled = false; } });
  return out;
}

// Liefert immer ein Promise<Object3D>. build() baut das eingebaute Modell und darf selbst ein Promise liefern.
// size (freiwillig) = [Breite, Höhe, Tiefe] geht vor fit, etwa für Kisten verschiedener Größe.
export async function loadModel(name, build, size) {
  const def = MODELS[name];
  if (def?.url) {
    const f = fetchModel(name, def.url);
    f.users++;
    try {
      const obj = copy(await f.job), out = new THREE.Group(), fit = size ?? def.fit;
      let s = def.scale ?? 1;
      obj.rotation.y += (def.turn ?? 0) * Math.PI / 180;
      if (fit) {
        const box = new THREE.Box3().setFromObject(obj), d = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
        s *= Math.min(...['x', 'y', 'z'].map((a, i) => d[a] > 1e-6 ? fit[i] / d[a] : Infinity).filter(Number.isFinite), 1e4);
        obj.position.sub(mid.setY(box.min.y));
      }
      const hold = new THREE.Group();
      hold.add(obj);
      hold.scale.setScalar(s);
      hold.position.y = def.lift ?? 0;
      out.add(hold);
      out.name = name;
      out.userData.file = name;
      out.userData.source = f;
      return out;
    } catch (e) {
      f.users--;
      console.warn(`Modell „${name}“ (${def.url}) geht nicht, nehme das eingebaute.`, e);
    }
  }
  return build();
}

// Räumt ein Modell weg. Geladene Dateien werden erst frei, wenn der letzte Klon weg ist.
export function disposeModel(obj) {
  if (!obj) return;
  obj.removeFromParent();
  const f = obj.userData.source;
  if (f) {
    obj.traverse(o => o.skeleton?.dispose());
    obj.userData.source = null;
    if (--f.users > 0) return;
    for (const [k, v] of files) if (v === f) files.delete(k);
    free(f.scene);
  } else if (obj.userData.dispose) obj.userData.dispose(); else free(obj);
}
function free(obj) {
  obj?.traverse(o => {
    o.geometry?.dispose();
    o.skeleton?.dispose();
    for (const m of [o.material].flat()) if (m) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); }
  });
}
