// Pfand-Chaos: Garage bei Nacht, Licht, Leuchtschrift, die beiden Pfandautomaten und die Kamera.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PLAN, FARBEN, naeher, mix } from './basis.js';
import { wert, FIEBER, HAPPY } from './zahlen.js';
import { umgebung, freeDosen } from './dose.js';

const DATEI = new URL('../../assets/pfand/garage.glb', import.meta.url).href;
const HINTEN = -14.5, DECKE = 10.65, SCHRIFT = [7.6, 8.75, HINTEN + 0.3];
const farbe = (c, n = 1) => new THREE.Color(c).multiplyScalar(n);
const rnd = (a, b) => a + Math.random() * (b - a);

export async function createSzene(app) {
  const { scene, camera, renderer, game, calm, bild } = app;
  const muell = [], merke = x => (muell.push(x), x);
  const gltf = await new GLTFLoader().loadAsync(DATEI);
  const welt = new THREE.Group();
  scene.add(welt);

  // ---- Himmel, Nebel, Spiegelwelt ----
  const NACHT = farbe('#10131f');
  scene.background = NACHT.clone();
  scene.fog = new THREE.Fog('#141827', 24, 78);
  const umwelt = umgebung(renderer);
  scene.environment = umwelt.texture;
  scene.environmentIntensity = 0.62;

  // ---- Licht: ein Schattenlicht, vier Farbtupfer ----
  const haupt = new THREE.SpotLight('#ffeeda', 3.3, 0, 0.86, 0.75, 0);
  haupt.position.set(4.5, 11.5, 13); haupt.target.position.set(-0.8, 0.5, -3.4);
  haupt.castShadow = true; haupt.shadow.mapSize.set(2048, 2048); haupt.shadow.camera.near = 4; haupt.shadow.camera.far = 36;
  haupt.shadow.bias = -0.0006; haupt.shadow.normalBias = 0.04; haupt.shadow.radius = 3;
  const links = new THREE.PointLight(FARBEN.orange, 90, 26, 1.7), rechts = new THREE.PointLight(FARBEN.gruen, 34, 16, 1.7);
  links.position.set(-12.5, 6.2, 2.5); rechts.position.set(9.2, 4.6, 2.6);
  const schein = new THREE.PointLight('#ff9a62', 60, 24, 1.6), mond = new THREE.PointLight('#8fb4ff', 110, 34, 1.5);
  schein.position.set(6.4, 7.8, -11); mond.position.set(9, 8, -20);
  const rund = new THREE.HemisphereLight('#93a4d8', '#4a3a34', 0.75);
  welt.add(haupt, haupt.target, links, rechts, schein, mond, rund);

  // ---- Werkstoffe des Modells ----
  const stoff = {
    matt: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }),
    glanz: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.1 }),
    metall: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.8 }),
  };
  const leucht = (c, n) => new THREE.MeshBasicMaterial({ color: farbe(c, n) });
  Object.assign(stoff, {
    licht: leucht('#fff4e2', 1.7), laterne: leucht('#ffd9a0', 2), 'neon-orange': leucht(FARBEN.orange, 1.7), 'neon-gruen': leucht(FARBEN.gruen, 1.25),
    'schrift-orange': leucht('#ff6a30', 2.1), 'schrift-gruen': leucht('#22f082', 1.5),
  });
  Object.values(stoff).forEach(merke);
  const kleiden = (o, eigen = {}) => o.traverse(m => {
    if (!m.isMesh) return;
    const name = m.material.name;
    m.material = eigen[name] ?? stoff[name] ?? m.material;
    m.castShadow = m.receiveShadow = !m.material.isMeshBasicMaterial;
  });
  const teil = name => gltf.scene.getObjectByName(name);
  const automatBau = teil('automat'), halle = teil('garage');
  gltf.scene.traverse(o => { if (o.geometry) merke(o.geometry); if (o.material) merke(o.material); });
  kleiden(halle);
  halle.traverse(m => { m.matrixAutoUpdate = false; m.updateMatrix(); });
  welt.add(halle);
  const schrift = ['schrift-orange', 'schrift-gruen'].map(n => { const o = teil(n); kleiden(o); o.position.set(...SCHRIFT); o.scale.setScalar(0.84); welt.add(o); return o; });

  // ---- Bemalte Flächen ----
  const bildTextur = (b, h, malen, srgb = true) => {
    const c = document.createElement('canvas'); c.width = b; c.height = h; malen(c.getContext('2d'), b, h);
    const t = merke(new THREE.CanvasTexture(c)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  const kachel = (t, x, y) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); return t; };
  const flaeche = (b, h, mat, x, y, z, rx = 0, ry = 0) => {
    const m = new THREE.Mesh(merke(new THREE.PlaneGeometry(b, h)), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = !!mat.isMeshStandardMaterial; welt.add(m); return m;
  };
  const beton = bildTextur(1024, 1024, malBeton), nass = bildTextur(512, 512, malNass, false);
  const bodenMat = merke(new THREE.MeshStandardMaterial({ map: kachel(beton, 4, 6), roughnessMap: kachel(nass, 1.4, 2.1), roughness: 1, metalness: 0.12, color: '#a9adba', envMapIntensity: 1.05 }));
  flaeche(28, 46, bodenMat, -1, 0, HINTEN + 23, -Math.PI / 2);
  const hof = merke(new THREE.MeshStandardMaterial({ map: beton, roughnessMap: nass, color: '#5a6072', roughness: 1, metalness: 0.15, envMapIntensity: 1.2 }));
  flaeche(110, 34, hof, 8, -0.02, HINTEN - 17, -Math.PI / 2); flaeche(40, 46, hof, 33, -0.02, HINTEN + 23, -Math.PI / 2);
  const stein = bildTextur(1024, 512, malStein);
  const wand = (b, h, x, y, z, ry) => {
    const t = merke(stein.clone()); kachel(t, b / 6.4, h / 3.2);
    flaeche(b, h, merke(new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 2, roughness: 0.88, color: '#a4a9bd' })), x, y, z, 0, ry);
  };
  wand(17.6, DECKE, -6.2, DECKE / 2, HINTEN, 0); wand(10.4, 4.2, 7.8, DECKE - 2.1, HINTEN, 0);
  wand(46, DECKE, -15, DECKE / 2, HINTEN + 23, Math.PI / 2); wand(26, DECKE, 13, DECKE / 2, 8.7, -Math.PI / 2); wand(10.2, 4.2, 13, DECKE - 2.1, -9.4, -Math.PI / 2);
  flaeche(28, 30, merke(new THREE.MeshStandardMaterial({ color: '#1d2130', roughness: 0.95 })), -1, DECKE, HINTEN + 15, Math.PI / 2);
  const nacht = merke(new THREE.MeshBasicMaterial({ map: bildTextur(1024, 512, malNacht), fog: false, color: '#ffffff' }));
  flaeche(96, 34, nacht, 14, 15, -44);
  const oel = merke(new THREE.MeshStandardMaterial({ map: bildTextur(256, 256, malOel), transparent: true, depthWrite: false, roughness: 0.42, metalness: 0.1 }));
  for (const [x, z, b, h, w] of [[2.6, 5.6, 3.4, 1.9, 0.4], [-7.4, 6.8, 2.2, 2, 2], [9.4, -5.6, 3.2, 4.2, 1.1], [-3.6, -8, 4, 3, 0.8]]) flaeche(b, h, oel, x, 0.006, z, -Math.PI / 2).rotation.z = w;
  // dunkle Tafel hinter der Leuchtschrift
  flaeche(9.6, 2.1, merke(new THREE.MeshStandardMaterial({ color: '#12141d', roughness: 0.6, metalness: 0.3 })), SCHRIFT[0], SCHRIFT[1], HINTEN + 0.06);

  // ---- Lichthöfe und Spiegelungen auf dem nassen Boden: weiche Flecken, die sich aufaddieren ----
  const fleck = bildTextur(128, 128, g => { const v = g.createRadialGradient(64, 64, 0, 64, 64, 64); v.addColorStop(0, '#fff'); v.addColorStop(0.3, '#777'); v.addColorStop(0.65, '#1c1c1c'); v.addColorStop(1, '#000'); g.fillStyle = v; g.fillRect(0, 0, 128, 128); });
  const hofMat = (c, n) => merke(new THREE.MeshBasicMaterial({ map: fleck, color: farbe(c, n), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  const glueh = { orange: hofMat('#ff5a1e', 0.62), gruen: hofMat('#16d873', 0.45), weiss: hofMat('#ffe6c0', 0.4), boden: hofMat('#ff6a30', 0.3), bodenGruen: hofMat('#20e080', 0.24), laterne: hofMat('#ffc27a', 0.9) };
  flaeche(8, 4.6, glueh.orange, SCHRIFT[0] - 2.3, SCHRIFT[1], HINTEN + 0.12); flaeche(8, 4.6, glueh.gruen, SCHRIFT[0] + 2.4, SCHRIFT[1], HINTEN + 0.12);
  flaeche(2.4, 7.5, glueh.orange, 2.9, 3.6, HINTEN + 0.45); flaeche(2.4, 7.5, glueh.gruen, 12.4, 3.6, HINTEN + 0.45);
  flaeche(19, 2.6, glueh.gruen, -6.2, 7.6, HINTEN + 0.1);
  flaeche(7, 15, glueh.boden, 4.6, 0.012, -8.5, -Math.PI / 2); flaeche(6, 14, glueh.bodenGruen, 11, 0.014, -8.5, -Math.PI / 2);
  for (const [x, z] of [[3.2, -3], [8.6, -3.4], [7, -10.5]]) flaeche(6, 2.4, glueh.weiss, x, 8.95, z + 0.24);
  flaeche(6, 6, glueh.laterne, 8.2, 5.4, -23.9); flaeche(9, 12, glueh.boden, 8.2, 0.01, -22, -Math.PI / 2);

  // Staub im Licht
  const staubGeo = merke(new THREE.BufferGeometry()), staubOrte = new Float32Array(170 * 3);
  for (let i = 0; i < staubOrte.length; i += 3) { staubOrte[i] = rnd(-13, 12); staubOrte[i + 1] = rnd(0.5, 9.5); staubOrte[i + 2] = rnd(-12, 7); }
  staubGeo.setAttribute('position', new THREE.BufferAttribute(staubOrte, 3));
  const staub = new THREE.Points(staubGeo, merke(new THREE.PointsMaterial({ map: fleck, size: 0.11, color: '#8f8271', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  staub.frustumCulled = false; welt.add(staub);

  // ---- Pfandautomaten ----
  const kastenSchrift = merke(leucht('#fff6e8', 1.6));
  const automaten = PLAN.automat.map((ort, nr) => {
    const g = automatBau.clone(), ring = merke(leucht(FARBEN.gruen, 1.2)), rundum = merke(leucht('#ff9b2f', 0.35)), kasten = merke(leucht('#e84f16', 1.1));
    kleiden(g, { ring, rundum, kasten, kastenschrift: kastenSchrift });
    g.position.set(ort.x, 0, ort.z); g.rotation.set(0, ort.dreh, 0);
    const c = document.createElement('canvas'); c.width = 512; c.height = 200;
    const t = merke(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const schirm = new THREE.Mesh(merke(new THREE.PlaneGeometry(1.34, 0.523)), merke(new THREE.MeshBasicMaterial({ map: t, color: farbe('#fff', 1.25) })));
    schirm.position.set(0, 2.32, 0.655); g.add(schirm);
    const lichthof = new THREE.Mesh(merke(new THREE.PlaneGeometry(2.1, 2.1)), hofMat(FARBEN.gruen, 0.4)); lichthof.position.set(0, 1.55, 0.72); g.add(lichthof);
    const pfuetze = new THREE.Mesh(merke(new THREE.PlaneGeometry(4.4, 4.2)), hofMat('#ff7a47', 0.26)); pfuetze.rotation.x = -Math.PI / 2; pfuetze.position.set(0, 0.02 + nr * 0.004, 1.9); g.add(pfuetze);
    welt.add(g);
    return { g, ort, c, t, ring, rundum, lichthof, blitz: 0, text: null, textZeit: 0, war: '', da: nr === 0 ? 1 : 0 };
  });
  const GRUEN = farbe(FARBEN.gruen), WEISS = farbe('#eafff4'), GOLD = farbe(FARBEN.gold), ROSA = farbe('#ff5fa8'), F = new THREE.Color(), F2 = new THREE.Color();
  const zweiter = () => (game.s?.up?.automat ?? 0) >= 1;
  if (zweiter()) automaten[1].da = 1;

  function zeige(a) {
    const mal = (game.fieber > 0 ? FIEBER : 1) * (game.happy > 0 ? HAPPY : 1);
    const euro = (wert(game.s) * mal).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
    const gross = a.text ?? euro, zeile = a.text ? '' : '/ Dose', status = game.fieber > 0 ? 'PFAND-FIEBER ×' + mal : game.happy > 0 ? 'CHEF SCHAUT WEG ×' + mal : 'DOSE EINWERFEN';
    const ton = game.fieber > 0 ? '#ffc93c' : game.happy > 0 ? '#ff7ab8' : '#45ffa0', hell = a.blitz > 0.45, key = gross + status + hell;
    if (key === a.war) return;
    a.war = key;
    const g = a.c.getContext('2d');
    g.shadowBlur = 0; g.fillStyle = hell ? ton : '#04110c'; g.fillRect(0, 0, 512, 200);
    if (!hell) { g.fillStyle = 'rgba(255,255,255,.035)'; for (let y = 0; y < 200; y += 6) g.fillRect(0, y, 512, 2); }
    g.fillStyle = hell ? '#04110c' : ton; g.shadowColor = ton; g.shadowBlur = hell ? 0 : 16; g.textBaseline = 'middle';
    g.font = '900 112px Consolas, "Courier New", monospace';
    g.textAlign = zeile ? 'left' : 'center'; g.fillText(gross, zeile ? 18 : 256, 72, zeile ? 345 : 480);
    if (zeile) { g.font = '700 46px Consolas, "Courier New", monospace'; g.textAlign = 'right'; g.fillText(zeile, 502, 90, 135); }
    g.font = '700 42px Consolas, "Courier New", monospace'; g.textAlign = 'center'; g.fillText(status, 256, 163, 490);
    a.t.needsUpdate = true;
  }

  // ---- Kamera: bei schmalem Bild weiter weg, dazu ein leichter Schwenk mit der Maus ----
  const ziel = new THREE.Vector3(...PLAN.kamera.ziel), start = new THREE.Vector3(...PLAN.kamera.pos), basis = start.clone();
  let seite = 0, mx = 0, my = 0, sx = 0, sy = 0;
  function rahmen() {
    if (Math.abs(camera.aspect - seite) < 0.001) return;
    seite = camera.aspect;
    camera.fov = PLAN.kamera.fov + 16 * Math.min(1, Math.max(0, (1.25 - seite) / 0.7));
    const breit = mix(7.2, 10.7, Math.min(1, Math.max(0, (seite - 0.55) / 0.7))); // halbe Breite, die bei z = 0 zu sehen sein soll
    const weit = Math.min(26, Math.max(start.z, breit / (Math.tan(camera.fov * Math.PI / 360) * seite)));
    basis.copy(start).sub(ziel).multiplyScalar((weit - ziel.z) / (start.z - ziel.z)).add(ziel);
    camera.updateProjectionMatrix();
  }
  const maus = e => { const r = bild.getBoundingClientRect(); mx = (e.clientX - r.left) / (r.width || 1) * 2 - 1; my = (e.clientY - r.top) / (r.height || 1) * 2 - 1; };
  const raus = () => { mx = my = 0; };
  if (!calm) { bild.addEventListener('pointermove', maus); bild.addEventListener('pointerleave', raus); }

  // ---- Stimmung ----
  let zeit = 0, fieber = 0, happy = 0, flacker = 6;
  const HAUPT = farbe('#ffeeda'), ORANGE = farbe(FARBEN.orange), HIMMEL = farbe('#93a4d8'), LUFT = farbe('#141827');
  function stimmung(dt) {
    fieber = naeher(fieber, game.fieber > 0 ? 1 : 0, 4, dt); happy = naeher(happy, game.happy > 0 ? 1 : 0, 4, dt);
    const puls = calm ? 0 : Math.sin(zeit * 7), misch = (l, c, f, h) => l.color.copy(c).lerp(GOLD, fieber * f).lerp(ROSA, happy * (1 - fieber) * h);
    misch(haupt, HAUPT, 0.6, 0.28); misch(links, ORANGE, 0.85, 0.9); misch(rechts, GRUEN, 0.9, 0.25); misch(schein, F2.set('#ff9a62'), 0.9, 0.9); misch(rund, HIMMEL, 0.6, 0.45);
    haupt.intensity = 3.3 + fieber * (0.7 + puls * 0.15);
    links.intensity = 90 * (1 + fieber * (0.9 + puls * 0.35) + happy * 0.5); rechts.intensity = 34 * (1 + fieber * (0.8 - puls * 0.35) + happy * 0.5);
    schein.intensity = 60 * (1 + fieber * 0.8 + happy * 0.5);
    scene.environmentIntensity = 0.62 + fieber * 0.22;
    scene.fog.color.copy(LUFT).lerp(F2.set('#4a3210'), fieber * 0.7).lerp(F2.set('#3a1530'), happy * (1 - fieber) * 0.6);
    stoff['neon-orange'].color.set(FARBEN.orange).lerp(GOLD, fieber).multiplyScalar(1.7 + fieber * puls * 0.4);
    stoff['neon-gruen'].color.set(FARBEN.gruen).lerp(GOLD, fieber).lerp(ROSA, happy * (1 - fieber)).multiplyScalar(1.25 - fieber * puls * 0.3);
    for (const g of Object.values(glueh)) g.color.copy(g.userData.c ??= g.color.clone()).lerp(F2.set('#ffb52e').multiplyScalar(0.5), fieber * 0.75).lerp(F2.set('#ff4f9c').multiplyScalar(0.4), happy * (1 - fieber) * 0.5);
    // Ab und zu flackert ein Wort der Leuchtschrift
    let an = 1;
    if (!calm) { flacker -= dt; if (flacker < 0.5) an = Math.sin(flacker * 61) * Math.sin(flacker * 23) > 0.1 ? 0.25 : 1; if (flacker < 0) flacker = rnd(7, 16); }
    stoff['schrift-orange'].color.set('#ff6a30').lerp(GOLD, fieber * 0.8).multiplyScalar(2.1);
    stoff['schrift-gruen'].color.set('#22f082').lerp(GOLD, fieber * 0.8).lerp(ROSA, happy * (1 - fieber) * 0.8).multiplyScalar(1.5 * an);
  }

  rahmen(); camera.position.copy(basis); camera.lookAt(ziel);
  automaten.forEach(zeige);

  return {
    automaten: automaten.map(a => a.g),
    schlitz(nr = 0) {
      const { x, z, dreh } = PLAN.automat[nr] ?? PLAN.automat[0], [a, y, b] = PLAN.schlitz, s = Math.sin(dreh), c = Math.cos(dreh);
      return [x + a * c + b * s, y, z - a * s + b * c];
    },
    piep(nr = 0) { const a = automaten[nr]; if (a) a.blitz = 1; },
    anzeige(nr, text, sek = 1.6) { const a = automaten[nr]; if (a) { a.text = text == null || text === '' ? null : String(text); a.textZeit = sek; } },
    update(dt) {
      zeit += dt;
      stimmung(dt);
      automaten.forEach((a, nr) => {
        const soll = nr === 0 || zweiter() ? 1 : 0;
        a.da = soll ? Math.min(1, a.da + dt * 1.8) : 0;
        a.g.visible = a.da > 0;
        if (!a.g.visible) return;
        const u = a.da - 1; a.g.scale.setScalar(a.da < 1 && !calm ? Math.max(0.01, 1 + 2.7 * u * u * u + 1.7 * u * u) : 1);
        a.blitz = Math.max(0, a.blitz - dt * 4.5);
        if (a.text && (a.textZeit -= dt) <= 0) a.text = null;
        const atem = calm ? 1 : 0.88 + 0.12 * Math.sin(zeit * 2.4 + nr * 2);
        F.copy(GRUEN).lerp(GOLD, fieber).lerp(ROSA, happy * (1 - fieber));
        a.ring.color.copy(F).multiplyScalar(1.2 * atem).lerp(WEISS, a.blitz * 0.8).multiplyScalar(1 + a.blitz);
        a.lichthof.material.color.copy(F).multiplyScalar(0.3 * atem + a.blitz * 0.75);
        a.rundum.color.set('#ff9b2f').multiplyScalar(0.35 + fieber * (calm ? 1.2 : 1.2 + Math.sin(zeit * 11 + nr * 3)) + a.blitz * 0.5);
        zeige(a);
      });
      if (!calm) {
        for (let i = 0; i < staubOrte.length; i += 3) { staubOrte[i] += Math.sin(zeit * 0.3 + i) * dt * 0.09; staubOrte[i + 1] += Math.cos(zeit * 0.23 + i * 1.7) * dt * 0.07; }
        staubGeo.attributes.position.needsUpdate = true;
      }
      rahmen();
      sx = naeher(sx, mx, 3, dt); sy = naeher(sy, my, 3, dt);
      camera.position.set(basis.x + sx * 0.7, basis.y - sy * 0.35, basis.z);
      camera.lookAt(ziel);
    },
    dispose() {
      bild.removeEventListener('pointermove', maus); bild.removeEventListener('pointerleave', raus);
      scene.remove(welt); scene.environment = null; scene.fog = null; scene.background = null;
      haupt.shadow.dispose(); umwelt.dispose();
      for (const x of new Set(muell)) x.dispose();
      freeDosen();
    },
  };
}

// ---- Gemalte Texturen ----
function malBeton(g, b, h) {
  g.fillStyle = '#777a82'; g.fillRect(0, 0, b, h);
  for (let i = 0; i < 260; i++) { // Wolken, über den Rand hinaus wiederholt, damit die Kachel nahtlos bleibt
    const x = rnd(0, b), y = rnd(0, h), r = rnd(30, 170), c = Math.random() < 0.5 ? '20,22,30' : '190,194,205';
    for (const ox of [-b, 0, b]) for (const oy of [-h, 0, h]) {
      if (x + ox < -r || x + ox > b + r || y + oy < -r || y + oy > h + r) continue;
      const v = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); v.addColorStop(0, `rgba(${c},.075)`); v.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = v; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < 0.55 ? 'rgba(15,17,24,.22)' : 'rgba(225,228,238,.14)'; g.fillRect(rnd(0, b), rnd(0, h), rnd(1, 3), rnd(1, 3)); }
  g.strokeStyle = 'rgba(12,13,20,.5)'; g.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) { let x = rnd(100, b - 100), y = rnd(100, h - 100), w = rnd(0, 6.3); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 16; j++) { w += rnd(-0.6, 0.6); x += Math.cos(w) * 15; y += Math.sin(w) * 15; g.lineTo(x, y); } g.stroke(); }
  g.fillStyle = '#23262f'; g.fillRect(0, 0, b, 7); g.fillRect(0, 0, 7, h); g.fillStyle = 'rgba(210,214,226,.25)'; g.fillRect(0, 7, b, 2); g.fillRect(7, 0, 2, h);
}
function malOel(g, b, h) { // aus vielen kleinen Tupfen, sonst wirkt der Fleck wie gestempelt
  for (let j = 0; j < 90; j++) {
    const d = rnd(0, 1) ** 1.4 * b * 0.36, a = rnd(0, 6.3), x = b / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d, r = rnd(6, 48) * (1.1 - d / b * 2), v = g.createRadialGradient(x, y, 0, x, y, r);
    v.addColorStop(0, 'rgba(9,9,15,.2)'); v.addColorStop(0.7, 'rgba(9,9,15,.12)'); v.addColorStop(1, 'rgba(9,9,15,0)'); g.fillStyle = v; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
function malNass(g, b, h) { // dunkel = glatt und nass
  g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, b, h);
  for (let i = 0; i < 9; i++) { // Pfützen aus überlappenden Tupfen, sonst sehen sie wie Ellipsen aus
    const x = rnd(0, b), y = rnd(0, h), w = rnd(0, 3.1), lang = rnd(40, 105);
    for (let j = 0; j < 20; j++) {
      const t = rnd(-1, 1), q = rnd(-0.4, 0.4) * (1 - t * t), px = x + (Math.cos(w) * t - Math.sin(w) * q) * lang, py = y + (Math.sin(w) * t + Math.cos(w) * q) * lang, r = rnd(12, 40) * (1.15 - Math.abs(t) * 0.7);
      for (const ox of [-b, 0, b]) for (const oy of [-h, 0, h]) {
        const X = px + ox, Y = py + oy, v = g.createRadialGradient(X, Y, 0, X, Y, r); v.addColorStop(0, 'rgba(52,52,52,.42)'); v.addColorStop(0.6, 'rgba(56,56,56,.3)'); v.addColorStop(1, 'rgba(70,70,70,0)');
        g.fillStyle = v; g.fillRect(X - r, Y - r, r * 2, r * 2);
      }
    }
  }
}
function malStein(g, b, h) { // Betonsteine im Verband, unten dunkel vom Schmutz
  g.fillStyle = '#2e313c'; g.fillRect(0, 0, b, h);
  const n = 8, m = 8, sb = b / n, sh = h / m;
  for (let j = 0; j < m; j++) for (let i = -1; i < n; i++) {
    const x = (i + (j % 2) / 2) * sb, y = j * sh, t = 84 + ((i + n) % n * 37 + j * 53) % 26;
    g.fillStyle = `rgb(${t},${t + 3},${t + 13})`; g.beginPath(); g.roundRect(x + 3, y + 3, sb - 6, sh - 6, 5); g.fill();
    if (i === -1) { g.beginPath(); g.roundRect(x + b + 3, y + 3, sb - 6, sh - 6, 5); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x + 6, y + 4, sb - 12, 3); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x + 6, y + sh - 8, sb - 12, 4);
  }
  for (let i = 0; i < 6000; i++) { g.fillStyle = Math.random() < 0.6 ? 'rgba(0,0,0,.15)' : 'rgba(255,255,255,.07)'; g.fillRect(rnd(0, b), rnd(0, h), rnd(1, 3), rnd(1, 4)); }
}
function malNacht(g, b, h) { // Himmel, Mond, Sterne, Nachbarhäuser
  const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, '#0a0e22'); v.addColorStop(0.55, '#1d2a52'); v.addColorStop(0.85, '#4b4a6e'); v.addColorStop(1, '#7a5a62'); g.fillStyle = v; g.fillRect(0, 0, b, h);
  for (let i = 0; i < 170; i++) { g.fillStyle = `rgba(225,232,255,${rnd(0.25, 0.95)})`; g.fillRect(rnd(0, b), rnd(0, h * 0.85), 1.2, 1.5); }
  const mx = 540, my = 396, s = g.createRadialGradient(mx, my, 6, mx, my, 90); s.addColorStop(0, 'rgba(205,220,255,.6)'); s.addColorStop(0.3, 'rgba(140,165,235,.22)'); s.addColorStop(1, 'rgba(120,150,230,0)'); g.fillStyle = s; g.fillRect(mx - 130, my - 130, 260, 260);
  g.fillStyle = '#eef2ff'; g.beginPath(); g.arc(mx, my, 15, 0, 7); g.fill(); g.fillStyle = 'rgba(170,185,220,.6)'; for (const [x, y, r] of [[-5, -3, 4], [4, 5, 3], [3, -7, 2]]) { g.beginPath(); g.arc(mx + x, my + y, r, 0, 7); g.fill(); }
  for (let x = -20; x < b;) {
    const w = rnd(44, 72), y = h - rnd(68, 88); g.fillStyle = '#0d1020'; g.fillRect(x, y, w, h); g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + w / 2, y - rnd(12, 22)); g.lineTo(x + w + 4, y); g.fill(); g.fillRect(x + w * 0.7, y - 19, 6, 17);
    for (let i = 0; i < 3; i++) { g.fillStyle = Math.random() < 0.5 ? ['#ffcf7a', '#ffb45e', '#9fd6ff'][Math.random() * 3 | 0] : '#1c2238'; g.fillRect(x + 7 + i * (w - 12) / 3, y + 6, 8, 11); }
    x += w + rnd(3, 18);
  }
}
