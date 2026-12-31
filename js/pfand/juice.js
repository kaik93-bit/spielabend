// Pfand-Chaos: Game-Juice. Fliegende Dosen, Glitzer, schwebende Zahlen, Combo, Gold-Dose, Fieber, Happy Hour, Finale.
// Alles aus festen Vorräten: 4 Instanz-/Punktwolken in 3D plus Gold-Dose, Zahlen und Ränder als DOM im Bild.
import * as THREE from 'three';
import { PLAN, FARBEN } from './basis.js';
import { GOLD_MS, FIEBER, FIEBER_MS, HAPPY, happyMs, zahl, euro } from './zahlen.js';
import { dosenGeo, dosenMat, goldMat } from './dose.js';

const DOSEN = 120, SAECKE = 8, FUNKEN = 420, KONFETTI = 220, MUENZEN = 90, LADUNGEN = 64, ZAHLEN = 14;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const BUNT = [FARBEN.orange, FARBEN.gruen, FARBEN.cyan, FARBEN.gold, '#ffffff'];
const LACK = [FARBEN.schwarz, FARBEN.orange, FARBEN.gruen, FARBEN.cyan].map(c => new THREE.Color(c));

const FUNKEN_VS = `attribute vec3 aCol; attribute vec3 aDat; uniform float uScale; varying vec3 vC; varying float vW;
void main() {
  vC = aCol * aDat.y; vW = aDat.z;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = min(aDat.x * uScale / -mv.z, 140.0);
  gl_Position = projectionMatrix * mv;
}`;
const FUNKEN_FS = `varying vec3 vC; varying float vW;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float c = cos(vW), s = sin(vW), r = length(p);
  p = mat2(c, -s, s, c) * p;
  float a = exp(-r * r * 9.0) + 0.7 * max(0.0, 1.0 - 14.0 * abs(p.x * p.y)) * max(0.0, 1.0 - r);
  gl_FragColor = vec4(vC * a, 1.0);
  #include <colorspace_fragment>
}`;
const SAEULE_VS = `varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SAEULE_FS = `uniform float uA; varying vec2 vU;
void main() {
  float a = pow(1.0 - vU.y, 1.8) * (0.75 + 0.25 * sin(vU.x * 75.4)) * uA;
  gl_FragColor = vec4(vec3(1.0, 0.72, 0.18) * a, 1.0);
  #include <colorspace_fragment>
}`;
const RING_FS = `uniform float uK, uA; varying vec2 vU;
void main() {
  vec2 p = vU * 2.0 - 1.0;
  float r = length(p), w = fract(atan(p.x, p.y) / 6.28318 + 1.0);
  float ring = smoothstep(0.1, 0.02, abs(r - 0.82)), glut = 0.35 * smoothstep(1.0, 0.0, r);
  gl_FragColor = vec4(vec3(1.0, 0.75, 0.2) * (ring * (w < uK ? 1.0 : 0.16) + glut) * uA, 1.0);
  #include <colorspace_fragment>
}`;

export function createJuice(app) {
  const { scene, camera, bus, game } = app;
  const offs = [], on = (name, fn) => offs.push(bus.on(name, fn));
  const dummy = new THREE.Object3D(), farbe = new THREE.Color(), v = new THREE.Vector3(), w = new THREE.Vector3();
  let zeit = 0;

  // ---- DOM ----
  const dom = document.createElement('div');
  dom.className = 'pfand-juice' + (app.calm ? ' ruhig' : '');
  dom.setAttribute('aria-hidden', 'true');
  dom.innerHTML = `<div class="pfand-rand pfand-rand-happy"></div><div class="pfand-rand pfand-rand-fieber"></div><div class="pfand-blitz"></div>
    <div class="pfand-banner-stapel">
      <div class="pfand-banner pfand-banner-fieber" hidden><b>PFAND-FIEBER ×${FIEBER}</b><span></span><i></i></div>
      <div class="pfand-banner pfand-banner-happy" hidden><b>Chef schaut weg! ×${HAPPY}</b><i></i></div>
    </div>
    <div class="pfand-goldinfo" hidden><b>Gold-Dose</b><span></span></div>
    <div class="pfand-combo" hidden><b></b><span>Combo</span></div>
    <div class="pfand-gross" hidden><b></b><span></span></div>`;
  app.bild.appendChild(dom);
  const q = s => dom.querySelector(s);
  const blitz = q('.pfand-blitz'), rand = { fieber: q('.pfand-rand-fieber'), happy: q('.pfand-rand-happy') };
  const banner = { fieber: q('.pfand-banner-fieber'), happy: q('.pfand-banner-happy') };
  const stapel = q('.pfand-banner-stapel'), goldInfo = q('.pfand-goldinfo'), combo = q('.pfand-combo'), gross = q('.pfand-gross');
  const neuEl = cls => { const n = dom.appendChild(document.createElement('div')); n.className = cls; n.hidden = true; return n; };

  let breit = 1, hoch = 1;
  const messen = () => { breit = app.bild.clientWidth || 1; hoch = app.bild.clientHeight || 1; };
  const groesse = new ResizeObserver(messen);
  groesse.observe(app.bild);
  messen();
  // Oben liegt die Anzeige des HUD über dem Bild, Banner und Schilder bleiben darunter
  let kopf = 10;
  function kopfMessen() {
    const top = app.hudRoot?.querySelector('.pfand-top')?.getBoundingClientRect();
    kopf = top?.height ? Math.max(10, top.bottom - app.bild.getBoundingClientRect().top + 8) : 10;
    dom.style.setProperty('--kopf', `${Math.round(kopf)}px`);
  }
  // Weltort -> Bildpunkte im Bild, am Rand festgehalten
  function aufBild(p, rein = 48) {
    v.set(p[0], p[1], p[2]).project(camera);
    return [Math.max(rein, Math.min(breit - rein, (v.x + 1) / 2 * breit)), Math.max(rein, Math.min(hoch - rein, (1 - v.y) / 2 * hoch))];
  }

  // ---- fliegende Dosen und Säcke ----
  function instanzen(geo, mat, cap) {
    const m = new THREE.InstancedMesh(geo, mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceMatrix.array.fill(0);
    m.frustumCulled = false; m.visible = false;
    scene.add(m);
    return m;
  }
  const dosen = instanzen(dosenGeo(true), dosenMat(), DOSEN);
  for (let i = 0; i < DOSEN; i++) dosen.setColorAt(i, LACK[i % LACK.length]);
  // Müllsack: knautschige Kugel mit Zipfel
  const sackGeo = new THREE.SphereGeometry(0.34, 20, 16), ecke = sackGeo.attributes.position;
  for (let i = 0; i < ecke.count; i++) {
    v.fromBufferAttribute(ecke, i);
    const oben = Math.max(0, v.y / 0.34), beule = 1 + 0.09 * Math.sin(v.x * 31) * Math.sin(v.y * 27 + v.z * 23);
    const enge = 1 - 0.82 * Math.max(0, oben - 0.55) / 0.45;
    ecke.setXYZ(i, v.x * beule * enge, v.y * (v.y < 0 ? 0.82 : 1) * beule + (oben > 0.9 ? 0.09 : 0), v.z * beule * enge);
  }
  sackGeo.computeVertexNormals();
  const sackMat = new THREE.MeshStandardMaterial({ color: '#2a6de6', roughness: 0.32, metalness: 0.15, emissive: '#0b2a6b', emissiveIntensity: 0.6 });
  const saecke = instanzen(sackGeo, sackMat, SAECKE);

  const flug = (cap, mesh) => ({ mesh, next: 0, live: 0, list: Array.from({ length: cap }, () => ({ an: false, t: 0, dauer: 1, a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), dreh: 0, gr: 1 })) });
  const fDosen = flug(DOSEN, dosen), fSaecke = flug(SAECKE, saecke);
  function werfen(f, von, ziel, warte, dauer, gr, streu) {
    const o = f.list[f.next];
    f.next = (f.next + 1) % f.list.length;
    if (!o.an) f.live++;
    o.an = true; o.t = -warte; o.dauer = dauer; o.gr = gr; o.dreh = rnd(0, 6.3);
    o.a.set(von[0] + rnd(-streu, streu), von[1] + rnd(-streu, streu) * 0.6, von[2] + rnd(-streu, streu));
    o.b.set(ziel[0], ziel[1], ziel[2]);
    o.c.addVectors(o.a, o.b).multiplyScalar(0.5);
    o.c.y = Math.max(o.a.y, o.b.y) + rnd(2.2, 3.8);
    o.c.x += rnd(-0.7, 0.7); o.c.z += rnd(0.2, 1.4);
    f.mesh.visible = true;
  }
  function fliegen(f, dt) {
    if (!f.live) return;
    for (let i = 0; i < f.list.length; i++) {
      const o = f.list[i];
      if (!o.an) continue;
      o.t += dt;
      const k = Math.max(0, o.t) / o.dauer;
      if (k >= 1) { o.an = false; f.live--; dummy.scale.setScalar(0); }
      else {
        const u = 1 - k;
        dummy.position.set(0, 0, 0).addScaledVector(o.a, u * u).addScaledVector(o.c, 2 * u * k).addScaledVector(o.b, k * k);
        // beim Start aufpoppen, vor dem Schlitz schmal werden
        const pop = app.calm ? 1 : 1 + 0.45 * Math.max(0, 1 - Math.max(0, o.t) * 9), rein = Math.min(1, (1 - k) * 5.5);
        const s = o.t < 0 ? 0 : o.gr * pop * (0.35 + 0.65 * rein);
        dummy.scale.set(s * (0.55 + 0.45 * rein), s, s * (0.55 + 0.45 * rein));
        dummy.rotation.set(o.dreh + k * 7, o.dreh * 2 + k * 3, o.dreh * 0.5 + k * 5);
      }
      dummy.updateMatrix();
      f.mesh.setMatrixAt(i, dummy.matrix);
    }
    f.mesh.instanceMatrix.needsUpdate = true;
    if (!f.live) f.mesh.visible = false;
  }

  // ---- Glitzer und Funken: Punktwolke ----
  const fPos = new Float32Array(FUNKEN * 3), fCol = new Float32Array(FUNKEN * 3), fDat = new Float32Array(FUNKEN * 3);
  const fD = new Float32Array(FUNKEN * 9); // vx vy vz Alter Dauer Größe Schwere Drall Helligkeit
  const funkenGeo = new THREE.BufferGeometry();
  const attr = (name, a) => { const b = new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage); funkenGeo.setAttribute(name, b); return b; };
  const fAttr = [attr('position', fPos), attr('aCol', fCol), attr('aDat', fDat)];
  const funkenMat = new THREE.ShaderMaterial({ vertexShader: FUNKEN_VS, fragmentShader: FUNKEN_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uScale: { value: 700 } } });
  const funken = new THREE.Points(funkenGeo, funkenMat);
  funken.frustumCulled = false; funken.visible = false; funken.renderOrder = 3;
  scene.add(funken);
  let fNext = 0, fLive = 0;
  function funke(x, y, z, vx, vy, vz, dauer, gr, col, schwere = 7, hell = 1) {
    const i = fNext; fNext = (fNext + 1) % FUNKEN;
    const o = i * 9, j = i * 3;
    if (!fD[o + 4]) fLive++;
    fD[o] = vx; fD[o + 1] = vy; fD[o + 2] = vz; fD[o + 3] = 0; fD[o + 4] = dauer; fD[o + 5] = gr; fD[o + 6] = schwere; fD[o + 7] = rnd(-5, 5); fD[o + 8] = hell;
    fPos[j] = x; fPos[j + 1] = y; fPos[j + 2] = z;
    farbe.set(col);
    fCol[j] = farbe.r; fCol[j + 1] = farbe.g; fCol[j + 2] = farbe.b;
    fDat[j] = fDat[j + 1] = 0; fDat[j + 2] = rnd(0, 3);
    funken.visible = true;
  }
  function sprueh(p, anzahl, tempo, col, gr = 0.22, hell = 1) {
    const n = app.calm ? Math.ceil(anzahl / 3) : anzahl;
    for (let i = 0; i < n; i++) funke(p[0], p[1], p[2], rnd(-1, 1) * tempo, rnd(-0.2, 1.4) * tempo, rnd(-0.4, 1) * tempo, rnd(0.3, 0.7), gr * rnd(0.6, 1.4), col ?? (i % 3 ? '#dfefff' : pick(BUNT)), 7, hell);
  }
  function funkeln(dt) {
    if (!fLive) return;
    for (let i = 0; i < FUNKEN; i++) {
      const o = i * 9, j = i * 3;
      if (!fD[o + 4]) continue;
      const k = (fD[o + 3] += dt) / fD[o + 4];
      if (k >= 1) { fD[o + 4] = 0; fDat[j] = fDat[j + 1] = 0; fLive--; continue; }
      fD[o + 1] -= fD[o + 6] * dt;
      const bremse = Math.max(0, 1 - 1.6 * dt);
      fD[o] *= bremse; fD[o + 2] *= bremse;
      fPos[j] += fD[o] * dt; fPos[j + 1] += fD[o + 1] * dt; fPos[j + 2] += fD[o + 2] * dt;
      fDat[j] = fD[o + 5] * (1 - k * 0.5);
      fDat[j + 1] = fD[o + 8] * (1 - k * k) * (app.calm ? 0.8 : 0.75 + 0.25 * Math.sin(k * 30 + i));
      fDat[j + 2] += fD[o + 7] * dt;
    }
    for (const a of fAttr) a.needsUpdate = true;
    if (!fLive) funken.visible = false;
  }

  // ---- Konfetti und Münzregen ---- [x y z vx vy vz Alter Dauer Größe Winkel Drall]
  const schnipselGeo = new THREE.PlaneGeometry(0.17, 0.11);
  const schnipselMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
  const muenzeGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.045, 18);
  const muenzeMat = new THREE.MeshStandardMaterial({ color: FARBEN.gold, metalness: 0.85, roughness: 0.28, emissive: '#8a5a00', emissiveIntensity: 0.7 });
  const regen = (geo, mat, cap) => ({ mesh: instanzen(geo, mat, cap), cap, d: new Float32Array(cap * 11), next: 0, live: 0 });
  const konfetti = regen(schnipselGeo, schnipselMat, KONFETTI), muenzen = regen(muenzeGeo, muenzeMat, MUENZEN);
  for (let i = 0; i < KONFETTI; i++) konfetti.mesh.setColorAt(i, farbe.set(BUNT[i % BUNT.length]));
  function wirf(r, x, y, z, vx, vy, vz, dauer) {
    const i = r.next; r.next = (r.next + 1) % r.cap;
    const d = r.d, o = i * 11;
    if (!d[o + 7]) r.live++;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = 0; d[o + 7] = dauer;
    d[o + 8] = rnd(0.75, 1.25); d[o + 9] = rnd(0, 6.3); d[o + 10] = rnd(3, 10) * (Math.random() < 0.5 ? -1 : 1);
    r.mesh.visible = true;
  }
  function platzen(x, y, z, anzahl) {
    for (let i = 0; i < (app.calm ? anzahl / 4 : anzahl); i++) wirf(konfetti, x, y, z, rnd(-3.5, 3.5), rnd(-0.5, 5), rnd(-2, 3), rnd(2.2, 3.8));
  }
  function rieseln(r, dt, fall, bremse) {
    if (!r.live) return;
    const d = r.d;
    for (let i = 0; i < r.cap; i++) {
      const o = i * 11;
      if (!d[o + 7]) continue;
      const alter = d[o + 6] += dt;
      if (alter >= d[o + 7] || d[o + 1] < -0.2) { d[o + 7] = 0; r.live--; dummy.scale.setScalar(0); }
      else {
        const k = Math.max(0, 1 - bremse * dt);
        d[o + 3] *= k; d[o + 4] = d[o + 4] * k - fall * dt; d[o + 5] *= k;
        d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
        d[o + 9] += d[o + 10] * dt;
        dummy.position.set(d[o], d[o + 1], d[o + 2]);
        dummy.rotation.set(d[o + 9], d[o + 9] * 0.6, i);
        dummy.scale.setScalar(d[o + 8] * Math.min(1, (d[o + 7] - alter) * 3));
      }
      dummy.updateMatrix();
      r.mesh.setMatrixAt(i, dummy.matrix);
    }
    r.mesh.instanceMatrix.needsUpdate = true;
    if (!r.live) r.mesh.visible = false;
  }

  // ---- Schwebende Zahlen und Klick-Ringe ----
  const zahlen = Array.from({ length: ZAHLEN }, () => ({ el: neuEl('pfand-zahl'), art: '', wert: 0, t: 0, dauer: 0, seit: 0, x: 0, y: 0, dx: 0, halb: 0, gr: 1 }));
  const text = o => { o.el.textContent = o.art === 'dosen' ? `+${zahl(Math.max(1, Math.round(o.wert)))} ${Math.round(o.wert) > 1 ? 'Dosen' : 'Dose'}` : `+${euro(o.wert)}`; };
  // art: 'dosen' am Berg, 'geld0'/'geld1' am Automaten. Bei hohem Tempo wird gebündelt.
  function schweben(art, wert, ort, gr, extra = '', buendeln = 0.3) {
    let o = zahlen.find(z => z.dauer && z.art === art && zeit - z.seit < buendeln && !extra);
    if (o) { o.wert += wert; o.t = 0.06; o.gr = Math.max(o.gr, gr); text(o); return; }
    o = zahlen.find(z => !z.dauer) ?? zahlen.reduce((a, b) => b.t / b.dauer > a.t / a.dauer ? b : a);
    const [x, y] = aufBild(ort, 62);
    o.art = art; o.wert = wert; o.seit = zeit; o.t = 0; o.dauer = 1.05; o.gr = gr;
    o.el.className = `pfand-zahl ${art === 'dosen' ? 'dosen' : 'geld'} ${extra}`;
    o.el.hidden = false;
    text(o);
    // ganz im Bild bleiben und beim Steigen nicht unter Anzeige oder Banner rutschen
    const halb = Math.min(breit / 2, o.el.offsetWidth * gr * 0.55 + 8);
    const decke = game.fieber > 0 || game.happy > 0 ? stapel.offsetTop + stapel.offsetHeight : kopf;
    o.x = Math.max(halb, Math.min(breit - halb, x + rnd(-26, 26)));
    o.halb = halb;
    // Freie Höhe suchen, damit Zahlen nicht übereinander stehen. Ist alles voll, weicht die ältere.
    const nah = h => zahlen.filter(z => z !== o && z.dauer && Math.abs(z.x - o.x) < z.halb + halb && Math.abs(jetztY(z) - h) < 36 * gr);
    const basis = Math.max(decke + 92, y), frei = [0, 38, 76, -38].map(d => Math.max(decke + 60, basis + d * gr)).find(h => !nah(h).length);
    o.y = frei ?? basis;
    if (frei == null) for (const z of nah(basis)) z.t = Math.max(z.t, z.dauer * 0.8);
    o.dx = rnd(-18, 18) * (o.x > halb && o.x < breit - halb ? 1 : 0);
    zeige(o);
  }
  const jetztY = o => o.y - 74 * (1 - (1 - o.t / o.dauer) ** 2);
  function zeige(o) {
    const k = o.t / o.dauer, pop = app.calm ? 1 : 1 + 0.55 * Math.max(0, 1 - o.t * 8);
    const klein = Math.min(1, breit / 700) * 0.35 + 0.65;
    o.el.style.transform = `translate(${(o.x + o.dx * k).toFixed(1)}px,${jetztY(o).toFixed(1)}px) translate(-50%,-50%) scale(${(o.gr * pop * klein).toFixed(3)})`;
    o.el.style.opacity = Math.min(1, (1 - k) * 2.6).toFixed(2);
  }

  const ringe = Array.from({ length: 6 }, () => neuEl('pfand-ring'));
  let ringNr = 0;
  function tipp(x, y) {
    const r = app.bild.getBoundingClientRect(), n = ringe[ringNr++ % ringe.length];
    n.style.left = `${x - r.left}px`; n.style.top = `${y - r.top}px`;
    n.hidden = false;
    for (const a of n.getAnimations()) a.cancel();
    n.animate([{ transform: 'translate(-50%,-50%) scale(.25)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], { duration: 300, easing: 'ease-out', fill: 'forwards' });
  }

  // ---- Wackeln und Blitzen, dosiert ----
  let ruckelBis = 0;
  function ruckel(staerke, pause) {
    if (app.calm || zeit < ruckelBis) return;
    ruckelBis = zeit + pause;
    app.engine?.shake(staerke);
  }
  function aufblitzen(col) {
    if (app.calm) return;
    blitz.style.setProperty('--farbe', col);
    for (const a of blitz.getAnimations()) a.cancel();
    blitz.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
  }
  const hopsen = (el, von = 1.35) => { if (!app.calm) el.animate([{ scale: von }, { scale: 1 }], { duration: 220, easing: 'ease-out' }); };

  // ---- Griff: Dosen losschicken, Ankunft löst „einwurf“ aus ----
  const ladungen = Array.from({ length: LADUNGEN }, () => ({ an: false, rest: 0, e: null, automat: 0 }));
  let automatNr = 0, fremdZeit = 0;
  const schlitz = nr => {
    const p = app.szene?.schlitz?.(nr);
    if (p) return p;
    const a = PLAN.automat[nr], s = PLAN.schlitz;
    return [a.x + Math.sin(a.dreh) * s[2], s[1], a.z + Math.cos(a.dreh) * s[2]];
  };
  function ankunft(l) {
    const e = l.e, nr = l.automat, ziel = schlitz(nr);
    l.an = false; l.e = null;
    bus.emit('einwurf', { id: e.id, me: e.me, dosen: e.dosen, geld: e.geld, n: e.n, mal: e.mal, automat: nr, sack: e.sack });
    app.szene?.piep?.(nr);
    sprueh(ziel, e.me ? 9 : 3, e.me ? 1.7 : 1, game.fieber > 0 ? FARBEN.gold : null, 0.2, e.me ? 1 : 0.5);
    if (!e.me) return;
    funke(ziel[0], ziel[1], ziel[2] + 0.1, 0, 0, 0, 0.22, e.sack ? 2.4 : 1.3, game.fieber > 0 ? FARBEN.gold : FARBEN.gruen, 0, 0.8); // Aufpoppen am Schlitz
    schweben('geld' + nr, e.geld, [ziel[0], ziel[1] + 0.5, ziel[2]], 1 + Math.min(0.25, (e.mal - 1) * 0.12) + (e.sack ? 0.2 : 0), e.sack ? 'sack' : game.fieber > 0 ? 'fieber' : '', 0.45);
  }
  on('griff', e => {
    const von = e.von ?? [PLAN.berg.x, 2, PLAN.berg.z + 6];
    const nr = (game.s.up.automat ?? 0) >= 1 ? automatNr++ % 2 : 0, ziel = schlitz(nr);
    const anzahl = Math.max(1, Math.min(14, Math.round(1 + Math.log2(Math.max(1, e.dosen)) * 1.1)));
    const zeigen = e.me ? anzahl : Math.min(4, Math.ceil(anzahl / 3));
    const dauer = e.sack ? 0.7 : 0.52;
    if (e.sack) {
      werfen(fSaecke, von, ziel, 0, dauer, e.me ? 1.3 : 0.8, 0.1);
      for (let i = 0; i < Math.min(5, zeigen); i++) werfen(fDosen, von, ziel, 0.04 + i * 0.03, dauer, e.me ? 1.3 : 0.8, 0.5);
    } else for (let i = 0; i < zeigen; i++) werfen(fDosen, von, ziel, i * 0.022, dauer + rnd(-0.03, 0.05), e.me ? 1.5 : 0.85, i ? 0.45 : 0);
    const l = ladungen.find(x => !x.an);
    if (l) { l.an = true; l.rest = dauer; l.e = e; l.automat = nr; }
    else ankunft({ e, automat: nr }); // Vorrat voll: sofort gutschreiben
    if (e.me) {
      sprueh(von, e.sack ? 26 : 10, e.sack ? 3 : 2.1, null, e.sack ? 0.3 : 0.24);
      funke(von[0], von[1], von[2] + 0.2, 0, 0, 0, 0.16, 1.5, '#cfe8ff', 0, 0.6);
      schweben('dosen', e.dosen, [von[0], von[1] + 0.5, von[2]], 1 + Math.min(0.25, (e.mal - 1) * 0.12) + (e.sack ? 0.25 : 0), e.sack ? 'sack' : '');
      if (e.sack) ruckel(0.22, 1.4);
    } else if (zeit - fremdZeit > 0.25) { fremdZeit = zeit; sprueh(von, 4, 1.2, null, 0.16, 0.5); }
    // app.berg lässt an der Stelle ein paar Dosen nachrutschen
    if (e.me) app.berg?.rutsch?.(von, e.sack ? 0.7 : Math.min(0.5, 0.15 + e.n * 0.02));
  });

  // ---- Combo-Anzeige ----
  let comboN = 0, comboK = -1;
  on('combo', e => {
    if (e.n < 2) return;
    comboN = e.n;
    combo.hidden = false;
    combo.classList.remove('weg');
    combo.firstElementChild.textContent = '×' + e.mal.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    combo.classList.toggle('heiss', e.mal >= 2);
    combo.classList.toggle('max', e.max || e.mal >= 3);
    hopsen(combo, 1.2);
    for (const a of combo.getAnimations()) if (a.id === 'weg') a.cancel();
  });
  on('combo-weg', () => {
    if (!comboN) return;
    comboN = 0;
    combo.classList.add('weg');
    const a = combo.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 16px' }], { duration: 260, fill: 'forwards' });
    a.id = 'weg';
  });

  // ---- Große Ladungen der Maschinen ----
  let fuhreZeit = -9;
  on('fuhre', e => {
    if (zeit - fuhreZeit < 1.2) return;
    fuhreZeit = zeit;
    const p = [PLAN.berg.x + 3, 4.2, PLAN.berg.z + 3];
    if (e.dosen >= 1) schweben('dosen', e.dosen, p, 1.15, 'fuhre', 0);
    sprueh(p, 18, 2.6, null, 0.28);
    ruckel(0.12, 5);
  });
  on('kauf', e => {
    const col = e.meile ? FARBEN.gold : FARBEN.gruen;
    if (e.me) aufblitzen(col);
    if (!e.meile) { for (let i = 0; i < (app.calm ? 4 : 14); i++) funke(rnd(-1, 8), rnd(0.4, 3), rnd(-2, 3), 0, rnd(0.6, 1.8), 0, rnd(0.5, 1), rnd(0.2, 0.45), col, 0, 0.8); return; }
    platzen(0, 5.5, 2, 80); platzen(5, 5, 0, 50);
    ruckel(0.35, 1);
  });

  // ---- Gold-Dose ----
  const goldGruppe = new THREE.Group();
  const goldGeo = dosenGeo(true);
  goldGeo.computeBoundingBox();
  const goldMitte = goldGeo.boundingBox.getCenter(new THREE.Vector3()), GROSS = 1.9;
  const goldDose = new THREE.Group(), goldKern = new THREE.Mesh(goldGeo, goldMat());
  goldKern.position.copy(goldMitte).multiplyScalar(-1);
  goldDose.add(goldKern);
  goldDose.scale.setScalar(GROSS);
  const halbe = (goldGeo.boundingBox.max.y - goldGeo.boundingBox.min.y) / 2 * GROSS;
  const additiv = { vertexShader: SAEULE_VS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
  const saeuleGeo = new THREE.CylinderGeometry(0.34, 0.5, 4.6, 24, 1, true).translate(0, 2.3, 0);
  const saeuleMat = new THREE.ShaderMaterial({ ...additiv, side: THREE.BackSide, fragmentShader: SAEULE_FS, uniforms: { uA: { value: 0.45 } } });
  const ringGeo = new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2);
  const ringMat = new THREE.ShaderMaterial({ ...additiv, fragmentShader: RING_FS, uniforms: { uK: { value: 1 }, uA: { value: 0.9 } } });
  const saeule = new THREE.Mesh(saeuleGeo, saeuleMat), boden = new THREE.Mesh(ringGeo, ringMat);
  saeule.renderOrder = boden.renderOrder = 2;
  goldGruppe.add(goldDose, saeule, boden);
  goldGruppe.visible = false;
  scene.add(goldGruppe);
  const gold = { id: null, t: 0, rest: 0, von: [0, 0, 0], sek: -1, weg: null, glitzer: 0 };
  const hoehe = (x, z) => app.berg?.hoehe?.(x, z) || 0;
  function goldStart(g) {
    const p = app.berg?.punkt?.(Math.random()), ziel = PLAN.gold[g.platz] ?? PLAN.gold[0];
    gold.von = p ? [p[0], p[1], p[2]] : [PLAN.berg.x + 4, 3, PLAN.berg.z + 5];
    gold.id = g.id;
    gold.rest = g.left ?? GOLD_MS;
    gold.t = gold.rest < GOLD_MS - 1500 ? 9 : 0; // später dazugekommen: liegt schon da
    gold.sek = -1;
    goldGruppe.visible = true;
    goldInfo.hidden = false;
    kopfMessen();
    saeule.position.set(ziel[0], hoehe(...ziel), ziel[1]);
    boden.position.set(ziel[0], hoehe(...ziel) + 0.05, ziel[1]);
    sprueh(gold.von, 24, 2.4, FARBEN.gold, 0.35);
    app.berg?.rutsch?.(gold.von, 0.5);
  }
  function goldAus() {
    if (!goldGruppe.visible) return;
    sprueh([goldDose.position.x, goldDose.position.y, goldDose.position.z], 30, 2.6, FARBEN.gold, 0.32);
    goldGruppe.visible = false;
    goldInfo.hidden = true;
  }
  function goldUpdate(dt) {
    const g = game.gold;
    if (g && g.id !== gold.weg && g.id !== gold.id) goldStart(g);
    if (!goldGruppe.visible) return;
    if (!g || g.id !== gold.id) return goldAus();
    gold.t += dt;
    gold.rest = Math.max(0, Math.min(gold.rest - dt * 1000, g.left ?? Infinity));
    const ziel = PLAN.gold[g.platz] ?? PLAN.gold[0], k = Math.min(1, gold.t / 1.25), rest = gold.rest / GOLD_MS;
    if (k < 1) { // kullert in Sprüngen vom Berg
      const x = gold.von[0] + (ziel[0] - gold.von[0]) * k, z = gold.von[2] + (ziel[1] - gold.von[2]) * k;
      const grund = Math.max(hoehe(x, z), gold.von[1] * (1 - k) * (1 - k));
      goldDose.position.set(x, grund + halbe + Math.abs(Math.sin(k * Math.PI * 3)) * 0.9 * (1 - k), z);
      goldDose.rotation.set(0, Math.atan2(ziel[0] - gold.von[0], ziel[1] - gold.von[2]), (1 - k) * 14);
    } else {
      const hops = app.calm ? 0 : Math.max(0, Math.sin(gold.t * 4.4)) * 0.45;
      goldDose.position.set(ziel[0], hoehe(...ziel) + halbe + 0.06 + hops, ziel[1]);
      goldDose.rotation.set(0, app.calm ? 0 : gold.t * 2.4, app.calm ? 0 : Math.sin(gold.t * 8.8) * 0.12);
    }
    const knapp = gold.rest < 3000 && !app.calm ? 0.65 + 0.35 * Math.sin(gold.t * 14) : 1;
    saeuleMat.uniforms.uA.value = 0.45 * knapp * k;
    ringMat.uniforms.uA.value = knapp * k;
    ringMat.uniforms.uK.value = rest;
    if ((gold.glitzer -= dt) <= 0) {
      gold.glitzer = app.calm ? 0.4 : 0.07;
      const p = goldDose.position;
      funke(p.x + rnd(-0.45, 0.45), p.y + rnd(-0.35, 0.55), p.z + rnd(-0.2, 0.45), 0, rnd(0.2, 0.9), 0, rnd(0.35, 0.8), rnd(0.18, 0.5), Math.random() < 0.3 ? '#ffffff' : FARBEN.gold, 0);
    }
    const sek = Math.ceil(gold.rest / 1000);
    if (sek !== gold.sek) { gold.sek = sek; goldInfo.lastElementChild.textContent = `Schnapp sie! ${sek} s`; }
    const [x, y] = aufBild([goldDose.position.x, hoehe(...ziel) + 1.55, goldDose.position.z], 62);
    goldInfo.style.transform = `translate(${x.toFixed(1)}px,${Math.max(y, kopf + 46).toFixed(1)}px) translate(-50%,-100%)`;
  }
  const goldOrt = () => goldGruppe.visible ? w.copy(goldDose.position) : null;
  on('gold-weg', e => { gold.weg = e.id; if (e.id === gold.id) goldAus(); });

  // ---- Fieber und Happy Hour ----
  const zustand = { fieber: { an: false, max: FIEBER_MS }, happy: { an: false, max: 0 } };
  let fieberVon = '', regenZeit = 0;
  on('fieber', e => {
    gold.weg = game.gold?.id ?? gold.id;
    goldAus();
    const t = game.team?.find(m => m.id === e.by);
    fieberVon = e.me ? 'Du hast die Gold-Dose!' : t ? `${t.name} hat die Gold-Dose!` : '';
    banner.fieber.querySelector('span').textContent = fieberVon;
    zustand.fieber.max = e.ms || FIEBER_MS;
    aufblitzen(FARBEN.gold);
    ruckel(0.4, 1);
    platzen(PLAN.gold[0][0], 3, PLAN.gold[0][1], 70);
  });
  on('happy', e => { zustand.happy.max = e.ms; aufblitzen(FARBEN.gruen); });
  function ereignis(name, dt) {
    const z = zustand[name], ms = game[name], an = ms > 0 && game.phase === 'sammeln';
    if (an !== z.an) {
      z.an = an;
      if (an) kopfMessen();
      banner[name].hidden = !an;
      rand[name].classList.toggle('an', an);
      if (an) { z.max = Math.max(ms, name === 'fieber' ? FIEBER_MS : happyMs(game.s)); hopsen(banner[name], 1.3); }
      else if (name === 'fieber') banner.fieber.querySelector('span').textContent = '';
    }
    if (!an) return;
    banner[name].lastElementChild.style.transform = `scaleX(${Math.min(1, ms / z.max).toFixed(3)})`;
    if (name !== 'fieber' || app.calm || (regenZeit -= dt) > 0) return;
    regenZeit = 0.09;
    wirf(muenzen, rnd(-7, 9), rnd(7.5, 9), rnd(-3, 5), 0, rnd(-2, -0.5), 0, 4);
    funke(rnd(-7, 9), rnd(2, 7), rnd(-2, 5), 0, -rnd(0.5, 1.5), 0, rnd(0.6, 1.1), rnd(0.2, 0.45), FARBEN.gold, 0);
  }

  // ---- Finale und neue Lieferung ----
  let show = 0, salve = 0, grossRest = 0;
  function ansage(titel, unter, dauer) {
    gross.firstElementChild.textContent = titel;
    gross.lastElementChild.textContent = unter;
    gross.hidden = false;
    grossRest = dauer;
    hopsen(gross, 1.6);
  }
  on('fertig', () => {
    goldAus();
    show = 6; salve = 0;
    ansage('Berg ist weg!', 'Eine Milliarde Dosen abgegeben', 3.2);
    aufblitzen(FARBEN.gold);
    ruckelBis = 0; ruckel(0.6, 2);
  });
  on('lieferung', e => {
    show = 0;
    ansage('Neue Lieferung!', `Ab jetzt alles ×${zahl(2 ** (e.runde ?? game.s.runde))}`, 3.5);
    platzen(PLAN.berg.x + 3, 7, 0, 90);
    ruckelBis = 0; ruckel(0.5, 1.5);
  });
  on('neu', () => {
    show = 0; grossRest = 0; gross.hidden = true;
    for (const l of ladungen) { l.an = false; l.e = null; }
  });

  return {
    tipp,
    goldOrt,
    update(dt) {
      zeit += dt;
      funkenMat.uniforms.uScale.value = (app.renderer?.domElement.height || 720) / (2 * Math.tan(camera.fov * Math.PI / 360));
      for (const l of ladungen) if (l.an && (l.rest -= dt) <= 0) ankunft(l);
      goldUpdate(dt);
      ereignis('fieber', dt);
      ereignis('happy', dt);
      if (show > 0) {
        show -= dt;
        if ((salve -= dt) <= 0) {
          salve = app.calm ? 1.2 : 0.32;
          const x = rnd(-6, 7), y = rnd(3, 6.5), z = rnd(-2, 3);
          platzen(x, y, z, 45);
          sprueh([x, y, z], 22, 3.5, pick(BUNT), 0.4);
          for (let i = 0; i < 4 && !app.calm; i++) wirf(muenzen, x, y, z, rnd(-2, 2), rnd(1, 4), rnd(-1, 2), 3);
        }
      }
      if (grossRest > 0 && (grossRest -= dt) <= 0) gross.hidden = true;
      if (comboN) {
        const k = Math.round(game.combo.k * 100) / 100;
        if (k !== comboK) { comboK = k; combo.style.setProperty('--k', k); }
      }
      fliegen(fDosen, dt);
      fliegen(fSaecke, dt);
      funkeln(dt);
      rieseln(konfetti, dt, 3.2, 1.5);
      rieseln(muenzen, dt, 5.5, 0.35);
      for (const o of zahlen) {
        if (!o.dauer) continue;
        o.t += dt;
        if (o.t >= o.dauer) { o.dauer = 0; o.el.hidden = true; } else zeige(o);
      }
    },
    dispose() {
      for (const off of offs) off();
      groesse.disconnect();
      dom.remove();
      // Dosen-Geometrie und -Materialien gehören dose.js, die anderen Teile nutzen sie mit
      for (const m of [dosen, saecke, konfetti.mesh, muenzen.mesh]) { scene.remove(m); m.dispose(); }
      scene.remove(funken, goldGruppe);
      for (const x of [sackGeo, sackMat, funkenGeo, funkenMat, schnipselGeo, schnipselMat, muenzeGeo, muenzeMat, saeuleGeo, saeuleMat, ringGeo, ringMat]) x.dispose();
    },
  };
}
