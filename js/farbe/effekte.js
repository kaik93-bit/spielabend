// Keller-Farbchaos: Effekte und Game-Juice (Rolle 7). Drei Instanz-Vorräte plus Kellerstaub = 4 Zeichenaufrufe.
import * as THREE from 'three';

const DROPS = 900, BITS = 500, GLOWS = 256, DUST = 140;
const BLOB = 0, RING = 1, STREAK = 2, BEAM = 3;            // Form des Leuchtens
const FACE = 0, FLAT = 1, ALONG = 2, UPRIGHT = 3, LENS = 4; // Ausrichtung: zur Kamera, auf Fläche, Strich, Säule, vor der Linse
const rnd = (a, b) => a + Math.random() * (b - a);

const DROP_VS = `varying vec3 vN; varying vec3 vC;
void main() {
  vC = instanceColor;
  vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const DROP_FS = `varying vec3 vN; varying vec3 vC;
void main() {
  vec3 n = normalize(vN), l = normalize(vec3(-0.45, 0.65, 0.6));
  float d = 0.55 + 0.55 * max(dot(n, l), 0.0);
  float s = pow(max(reflect(-l, n).z, 0.0), 14.0);
  gl_FragColor = vec4(vC * d + vC * 0.45 * pow(1.0 - abs(n.z), 2.0) + vec3(s * 0.75), 1.0);
  #include <colorspace_fragment>
}`;
const GLOW_VS = `attribute vec3 aCol; attribute float aShape; varying vec3 vC; varying float vS; varying vec2 vP;
void main() {
  vC = aCol; vS = aShape; vP = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const GLOW_FS = `varying vec3 vC; varying float vS; varying vec2 vP;
void main() {
  float r = length(vP), a;
  if (vS < 0.5) a = exp(-r * r * 3.5) * smoothstep(1.0, 0.7, r);
  else if (vS < 1.5) { float w = atan(vP.y, vP.x); float g = 0.5 + 0.5 * sin(vP.x * 21.0 + 2.0 * sin(vP.y * 15.0)) * sin(vP.y * 19.0 + 2.0 * sin(vP.x * 13.0)); // Sprühkorn\n    a = smoothstep(0.24, 0.0, abs(r - 0.72)) * (0.55 + 0.35 * sin(w * 9.0) * sin(w * 4.0 + 1.7)) * (0.45 + 0.9 * g) + 0.1 * smoothstep(0.8, 0.0, r); }
  else if (vS < 2.5) { vec2 q = max(1.0 - vP * vP, 0.0); a = q.x * q.x * q.y * q.y; }
  else { float x = max(1.0 - abs(vP.x), 0.0); a = x * x * pow(max(0.5 - vP.y * 0.5, 0.0), 1.4) * smoothstep(-1.0, -0.9, vP.y); }
  gl_FragColor = vec4(vC * a, 1.0);
  #include <colorspace_fragment>
}`;
const DUST_VS = `attribute float aSeed; uniform float uTime, uScale; uniform vec3 uBox; varying float vA;
void main() {
  vec3 p = position;
  float t = uTime * (0.04 + 0.05 * aSeed);
  p.x += sin(t * 3.0 + aSeed * 40.0) * 0.5;
  p.z += cos(t * 2.3 + aSeed * 71.0) * 0.5;
  p.y = mod(p.y - t, uBox.y);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vA = (0.55 + 0.45 * sin(uTime * (0.4 + aSeed) + aSeed * 90.0)) * smoothstep(0.6, 2.0, -mv.z);
  gl_PointSize = min(uScale * (0.008 + 0.014 * aSeed) / -mv.z, 7.0);
  gl_Position = projectionMatrix * mv;
}`;
const DUST_FS = `varying float vA;
void main() {
  float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vA * 0.3;
  gl_FragColor = vec4(vec3(1.0, 0.82, 0.6) * a, 1.0);
  #include <colorspace_fragment>
}`;

// Ringpuffer für Instanzen: Matrizen starten leer, gezeichnet und hochgeladen wird nur der belegte Bereich
function pool(mesh, cap, stride, extra = []) {
  mesh.instanceMatrix.array.fill(0);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; mesh.visible = false;
  const attrs = [mesh.instanceMatrix, ...extra], d = new Float32Array(cap * stride);
  let next = 0, top = 0, live = 0;
  return {
    mesh, d, attrs,
    get top() { return top; },
    slot() { const i = next; next = (next + 1) % cap; if (i >= top) top = i + 1; live = 1; mesh.visible = true; return i; },
    flush(alive) {
      if (!live) return;
      mesh.count = top;
      for (const a of attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, top * a.itemSize); a.needsUpdate = true; }
      if (!alive) { live = 0; top = 0; next = 0; mesh.visible = false; }
    },
    clear() { d.fill(0); mesh.instanceMatrix.array.fill(0); this.flush(false); },
  };
}

// Matrix direkt schreiben: drei Achsen (schon skaliert) und Ort
function put(a, i, xx, xy, xz, yx, yy, yz, zx, zy, zz, px, py, pz) {
  const o = i * 16;
  a[o] = xx; a[o + 1] = xy; a[o + 2] = xz; a[o + 4] = yx; a[o + 5] = yy; a[o + 6] = yz;
  a[o + 8] = zx; a[o + 9] = zy; a[o + 10] = zz; a[o + 12] = px; a[o + 13] = py; a[o + 14] = pz; a[o + 15] = 1;
}
const hide = (a, i) => a.fill(0, i * 16, i * 16 + 16);

export function createEffects(app) {
  const { scene, camera, bus, game } = app;
  const calm = () => app.calm;
  const tint = new THREE.Color();
  const offs = [];

  // ---- Tropfen ---- [x y z vx vy vz Alter Dauer Größe Schwere Bremse]
  const dropGeo = new THREE.IcosahedronGeometry(1, 1);
  const dropMat = new THREE.ShaderMaterial({ vertexShader: DROP_VS, fragmentShader: DROP_FS });
  const dropMesh = new THREE.InstancedMesh(dropGeo, dropMat, DROPS);
  dropMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(DROPS * 3), 3);
  const drops = pool(dropMesh, DROPS, 11, [dropMesh.instanceColor]);

  // ---- Konfetti ---- [x y z vx vy vz Alter Dauer Größe Winkel Drall Phase]
  const bitGeo = new THREE.PlaneGeometry(1, 0.62);
  const bitMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
  const bitMesh = new THREE.InstancedMesh(bitGeo, bitMat, BITS);
  bitMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(BITS * 3), 3);
  const bits = pool(bitMesh, BITS, 12, [bitMesh.instanceColor]);

  // ---- Leuchten ---- [x y z ax ay az Alter Dauer Größe0 Größe1 Breite Art Form r g b vx vy vz]
  const G = 19;
  const glowGeo = new THREE.PlaneGeometry(1, 1);
  const glowCol = new THREE.InstancedBufferAttribute(new Float32Array(GLOWS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const glowShape = new THREE.InstancedBufferAttribute(new Float32Array(GLOWS), 1).setUsage(THREE.DynamicDrawUsage);
  glowGeo.setAttribute('aCol', glowCol); glowGeo.setAttribute('aShape', glowShape);
  const glowMat = new THREE.ShaderMaterial({ vertexShader: GLOW_VS, fragmentShader: GLOW_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const glows = pool(new THREE.InstancedMesh(glowGeo, glowMat, GLOWS), GLOWS, G, [glowCol, glowShape]);
  glows.mesh.renderOrder = 2;

  // ---- Kellerstaub ----
  const half = app.arena?.half ?? { x: 14, z: 10 }, high = app.arena?.height ?? 4.6;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(DUST * 3), dustSeed = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) { dustPos.set([rnd(-half.x, half.x), rnd(0, high), rnd(-half.z, half.z)], i * 3); dustSeed[i] = Math.random(); }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeed, 1));
  const dustMat = new THREE.ShaderMaterial({ vertexShader: DUST_VS, fragmentShader: DUST_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uScale: { value: 720 }, uBox: { value: new THREE.Vector3(half.x, high, half.z) } } });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false; dust.renderOrder = 1;

  scene.add(drops.mesh, bits.mesh, glows.mesh, dust);

  // ---- Erzeugen ----
  function color(i, mesh, boost = 1) {
    mesh.instanceColor.setXYZ(i, tint.r * boost, tint.g * boost, tint.b * boost);
  }
  function drop(x, y, z, vx, vy, vz, life, size, grav = 14, drag = 0.6, boost = 1) {
    const i = drops.slot(), d = drops.d, o = i * 11;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
    d[o + 6] = 0; d[o + 7] = life; d[o + 8] = size; d[o + 9] = grav; d[o + 10] = drag;
    color(i, dropMesh, boost);
  }
  // Fächer entlang der Normale
  function spray(p, nx, ny, nz, count, speed, size, col) {
    tint.set(col);
    for (let k = 0; k < count; k++) {
      let rx = rnd(-1, 1), ry = rnd(-1, 1), rz = rnd(-1, 1);
      const along = rx * nx + ry * ny + rz * nz;          // nur der Anteil quer zur Normale
      rx -= along * nx; ry -= along * ny; rz -= along * nz;
      const out = rnd(0.35, 1.1), s = speed * rnd(0.55, 1.25), big = k % 5 === 0 ? 1.6 : rnd(0.55, 1.1);
      drop(p[0] + nx * 0.07, p[1] + ny * 0.07, p[2] + nz * 0.07,
        (nx * out + rx) * s, (ny * out + ry) * s + speed * 0.25, (nz * out + rz) * s, rnd(0.4, 0.85), size * big);
    }
  }
  function glow(shape, mode, x, y, z, col, alpha, life, s0, s1, width = 1, ax = 0, ay = 1, az = 0, vx = 0, vy = 0, vz = 0) {
    const i = glows.slot(), d = glows.d, o = i * G;
    tint.set(col);
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = ax; d[o + 4] = ay; d[o + 5] = az; d[o + 6] = 0; d[o + 7] = life;
    d[o + 8] = s0; d[o + 9] = s1; d[o + 10] = width; d[o + 11] = mode; d[o + 12] = shape;
    d[o + 13] = tint.r * alpha; d[o + 14] = tint.g * alpha; d[o + 15] = tint.b * alpha;
    d[o + 16] = vx; d[o + 17] = vy; d[o + 18] = vz;
    glowShape.array[i] = shape;
  }
  function bit(x, y, z, vx, vy, vz, col) {
    const i = bits.slot(), d = bits.d, o = i * 12;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = 0; d[o + 7] = rnd(3.5, 5.5);
    d[o + 8] = rnd(0.09, 0.17); d[o + 9] = rnd(0, 6.3); d[o + 10] = rnd(4, 11) * (Math.random() < 0.5 ? -1 : 1); d[o + 11] = rnd(0, 6.3);
    tint.set(col); color(i, bitMesh);
  }

  const distance = p => Math.hypot(p[0] - camera.matrixWorld.elements[12], p[1] - camera.matrixWorld.elements[13], p[2] - camera.matrixWorld.elements[14]);
  const who = id => game.players?.get(id);

  // ---- Einschlag ----
  offs.push(bus.on('impact', e => {
    const [x, y, z] = e.p, [nx, ny, nz] = e.n, far = distance(e.p);
    if (calm()) { spray(e.p, nx, ny, nz, far > 14 ? 3 : 5, 1.8, 0.028, e.color); return; }
    spray(e.p, nx, ny, nz, far > 22 ? 5 : far > 13 ? 8 : 10 + Math.random() * 7 | 0, 3.6, 0.05, e.color);
    glow(RING, FLAT, x + nx * 0.03, y + ny * 0.03, z + nz * 0.03, e.color, 0.75, 0.3, 0.25, 1.35, 1, nx, ny, nz);
    glow(BLOB, FACE, x + nx * 0.16, y + ny * 0.16, z + nz * 0.16, e.color, 0.65, 0.24, 0.45, 1.15);
  }));

  // ---- Treffer ----
  offs.push(bus.on('hit', e => {
    const [x, y, z] = e.p, from = who(e.by)?.pos;
    let nx = from ? from.x - x : 0, nz = from ? from.z - z : 0;
    const l = Math.hypot(nx, nz) || 1;
    nx = nx / l * 0.85; nz = nz / l * 0.85;
    if (distance(e.p) > 1.1) { // direkt vor der Linse würde alles verdecken
      if (calm()) spray(e.p, nx, 0.52, nz, 7, 2, 0.032, e.color);
      else {
        spray(e.p, nx, 0.52, nz, 24, 4.6, 0.062, e.color);
        glow(RING, FACE, x, y, z, e.color, 1, 0.32, 0.3, 1.9);
        glow(BLOB, FACE, x, y, z, e.color, 0.9, 0.26, 0.7, 1.6);
        glow(BLOB, FACE, x, y, z, '#ffffff', 0.5, 0.12, 0.35, 0.6);
      }
    }
    if (e.me) { wound(e.color, e.by, 0.8); if (!calm()) app.engine?.shake(0.25); }
  }));

  offs.push(bus.on('ko', e => {
    const pl = who(e.to);
    if (!pl) return;
    const col = who(e.by)?.color ?? pl.color, p = [pl.pos.x, pl.pos.y + 1, pl.pos.z];
    tint.set(col);
    const many = calm() ? 12 : 40;
    for (let k = 0; k < many; k++) {
      const a = rnd(0, 6.283), up = rnd(-0.3, 1), side = Math.sqrt(1 - up * up), s = rnd(2, calm() ? 3 : 6.5);
      tint.set(k % 4 === 3 ? pl.color : col);
      drop(p[0], p[1], p[2], Math.cos(a) * side * s, up * s + 1.5, Math.sin(a) * side * s, rnd(0.7, 1.4), k % 6 === 0 ? 0.13 : rnd(0.045, 0.085));
    }
    if (e.me) wound(col, e.by, 1.25);
    if (calm()) return;
    if (!e.me) {
      glow(BLOB, FACE, p[0], p[1], p[2], col, 0.55, 0.35, 1, 2.6);
      glow(BLOB, FACE, p[0], p[1], p[2], '#ffffff', 0.7, 0.16, 0.6, 1.3);
      glow(RING, FACE, p[0], p[1], p[2], col, 0.7, 0.45, 0.5, 4.2);
    }
    glow(RING, FLAT, p[0], pl.pos.y + 0.05, p[2], col, 0.6, 0.7, 0.6, 4.6);
  }));

  offs.push(bus.on('spawn', e => {
    const pl = who(e.id), pos = e.pos, col = pl?.color ?? '#ffffff';
    if (!pos) return;
    const x = pos[0] ?? pos.x, y = pos[1] ?? pos.y, z = pos[2] ?? pos.z;
    glow(RING, FLAT, x, y + 0.04, z, col, e.me ? 0.6 : 1, 0.8, 0.5, 2.6);
    if (calm() || e.me) return; // die eigene Säule stünde mitten im Bild
    glow(BEAM, UPRIGHT, x, y + 1.5, z, col, 0.9, 0.9, 1.5, 0.35, 3);
    glow(BEAM, UPRIGHT, x, y + 1.2, z, '#ffffff', 0.35, 0.5, 0.45, 0.1, 2.4);
    glow(RING, FLAT, x, y + 0.06, z, col, 0.7, 0.45, 2.2, 0.5);
    for (let k = 0; k < 14; k++) glow(BLOB, FACE, x + rnd(-0.55, 0.55), y + rnd(0.1, 1.4), z + rnd(-0.55, 0.55), col, 1, rnd(0.45, 0.9), 0.16, 0.04, 1, 0, 1, 0, 0, rnd(0.9, 2.2), 0);
  }));

  // ---- Dash ---- fremde Figuren ziehen kurz eine Spur
  const trails = Array.from({ length: 8 }, () => ({ id: null, left: 0, wait: 0 }));
  let trailNo = 0;
  offs.push(bus.on('dash', e => {
    if (calm()) return;
    if (!e.me) { const t = trails[trailNo++ % trails.length]; t.id = e.id; t.left = 0.22; t.wait = 0; return; }
    const col = who(e.id)?.color ?? '#ffffff', wide = camera.aspect || 1.78, tall = Math.tan((camera.fov || 75) * Math.PI / 360);
    for (let k = 0; k < 34; k++) {
      const a = k / 34 * 6.283 + rnd(-0.08, 0.08), r = rnd(0.62, 0.96), cx = Math.cos(a), cy = Math.sin(a);
      // Ort und Richtung im Kameraraum, 1 m vor der Linse
      glow(STREAK, LENS, cx * r * tall * wide * 1.08, cy * r * tall * 1.12, -1, k % 3 ? col : '#ffffff', rnd(0.3, 0.65), rnd(0.2, 0.34), rnd(0.18, 0.34), rnd(0.4, 0.6), rnd(0.006, 0.011), cx * wide, cy, 0, cx * wide * 0.55, cy * 0.55, 0);
    }
  }));
  function trail(t, dt) {
    const pl = who(t.id);
    t.left -= dt; t.wait -= dt;
    if (!pl || !pl.alive || pl.away || t.wait > 0) return;
    t.wait = 0.03;
    let dx = pl.vel.x, dz = pl.vel.z, l = Math.hypot(dx, dz);
    if (l < 0.5) { dx = -Math.sin(pl.yaw); dz = -Math.cos(pl.yaw); l = 1; }
    dx /= l; dz /= l;
    for (let k = 0; k < 4; k++) {
      const back = rnd(0.4, 0.9), side = rnd(-0.42, 0.42);
      glow(STREAK, ALONG, pl.pos.x - dx * back - dz * side, pl.pos.y + rnd(0.2, 1.55), pl.pos.z - dz * back + dx * side, pl.color, 0.85, 0.24, 1.3, 0.5, 0.07, dx, 0, dz);
    }
  }

  offs.push(bus.on('land', e => {
    if (calm() || !(e.v > 7) || !e.pos) return;
    const x = e.pos[0] ?? e.pos.x, y = e.pos[1] ?? e.pos.y, z = e.pos[2] ?? e.pos.z, k = Math.min(1.6, e.v / 8);
    glow(RING, FLAT, x, y + 0.05, z, '#b89c7c', 0.55, 0.45, 0.5, 2.4 * k);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * 6.283 + rnd(-0.2, 0.2), s = rnd(1.4, 2.6) * k;
      glow(BLOB, FACE, x + Math.cos(a) * 0.3, y + 0.12, z + Math.sin(a) * 0.3, '#9c8468', 0.3, rnd(0.35, 0.6), 0.2, 0.65, 1, 0, 1, 0, Math.cos(a) * s, 0.35, Math.sin(a) * s);
    }
  }));

  // ---- Rundenende: Salven rund um die Kamera ----
  const show = { left: 0, wait: 0, no: 0, mine: false, colors: ['#ff7a1a', '#4dff5e', '#1ee8ff'] };
  const pick = () => show.colors[Math.random() * show.colors.length | 0];
  const inside = (v, h) => Math.max(1 - h, Math.min(h - 1, v));
  offs.push(bus.on('end', e => {
    const list = (e.list ?? []).map(p => p.color).filter(Boolean);
    if (list.length) show.colors = [list[0], ...list];
    show.mine = !!e.mine; show.no = 0; show.wait = 0; show.left = calm() ? 0 : 5;
    fade.t = 0;
    if (!calm()) return;
    const m = camera.matrixWorld.elements;
    for (let k = 0; k < 24; k++) bit(m[12] - m[8] * 3 + rnd(-2, 2), Math.min(high - 0.2, m[13] + rnd(0.6, 1.6)), m[14] - m[10] * 3 + rnd(-2, 2), 0, -0.2, 0, pick());
  }));
  function salvo() {
    const m = camera.matrixWorld.elements, ahead = Math.atan2(-m[10], -m[8]);
    // jede zweite Salve genau im Blick, die anderen ringsum
    const a = ahead + (show.no % 2 ? rnd(-2.6, 2.6) : rnd(-0.6, 0.6)), far = rnd(3.5, 7.5);
    const x = inside(m[12] + Math.cos(a) * far, half.x), z = inside(m[14] + Math.sin(a) * far, half.z), y = Math.min(high - 0.7, m[13] + rnd(0.5, 1.8));
    const col = pick(), sparks = show.mine ? 60 : 38;
    tint.set(col);
    for (let k = 0; k < sparks; k++) {
      const t = rnd(0, 6.283), up = rnd(-1, 1), side = Math.sqrt(1 - up * up), s = k % 3 ? 4.2 : rnd(1.5, 3);
      drop(x, y, z, Math.cos(t) * side * s, up * s + 0.8, Math.sin(t) * side * s, rnd(0.8, 1.5), rnd(0.03, 0.055), 4.5, 1.8, 1.25);
    }
    glow(BLOB, FACE, x, y, z, col, 0.6, 0.35, 0.8, 2.4);
    glow(RING, FACE, x, y, z, col, 0.35, 0.45, 0.3, 3.4);
    glow(BLOB, FACE, x, y, z, '#ffffff', 0.7, 0.14, 0.4, 0.9);
    // Konfetti platzt mit auf und segelt herunter
    const n = show.mine ? 55 : 30;
    for (let k = 0; k < n; k++) bit(x + rnd(-0.3, 0.3), y + rnd(-0.2, 0.3), z + rnd(-0.3, 0.3), rnd(-3.4, 3.4), rnd(-0.5, 4), rnd(-3.4, 3.4), pick());
    show.no++;
  }

  // ---- Bildschirmrand ----
  const veil = document.createElement('div');
  veil.className = 'farbe-vignette';
  veil.setAttribute('aria-hidden', 'true');
  veil.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1;opacity:0;visibility:hidden';
  const layer = css => { const n = veil.appendChild(document.createElement('div')); n.style.cssText = 'position:absolute;' + css; return n; };
  const rim = layer('inset:0;background:radial-gradient(ellipse 72% 72% at 50% 50%,transparent 58%,color-mix(in srgb,currentColor 38%,transparent) 82%,currentColor 118%)');
  // Kleckse: unregelmäßiger Fleck mit Nasen und losen Tropfen
  function splatSvg() {
    let path = '', dots = '';
    const n = 22;
    for (let i = 0; i <= n; i++) {
      const a = i / n * 6.283, r = i % n === 0 ? 28 : i % 3 === 0 ? rnd(34, 46) : rnd(19, 29), m = a - 3.1416 / n, q = i % n === 0 ? 28 : r;
      path += i ? `Q${(50 + Math.cos(m) * q * 1.08).toFixed(1)} ${(50 + Math.sin(m) * q * 1.08).toFixed(1)} ${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}` : `M${50 + r} 50`;
    }
    for (let i = 0; i < 9; i++) { const a = rnd(0, 6.283), r = rnd(38, 56); dots += `<circle cx="${(50 + Math.cos(a) * r).toFixed(1)}" cy="${(50 + Math.sin(a) * r).toFixed(1)}" r="${rnd(1.5, 5).toFixed(1)}"/>`; }
    return `<svg viewBox="-10 -10 120 120" width="100%" height="100%" fill="currentColor"><path d="${path}Z"/>${dots}<ellipse cx="42" cy="40" rx="9" ry="5" transform="rotate(-35 42 40)" fill="#fff" opacity=".28"/></svg>`;
  }
  const splats = Array.from({ length: 9 }, () => { const n = layer('aspect-ratio:1;display:none'); n.innerHTML = splatSvg(); return n; });
  const arrow = layer('left:50%;top:50%;width:min(52vmin,62%);aspect-ratio:1;display:none;opacity:.8');
  arrow.innerHTML = '<svg viewBox="0 0 200 200" width="100%" height="100%" overflow="visible"><path d="M58 24Q100 2 142 24L134 36Q100 20 66 36Z" fill="currentColor" stroke="#000" stroke-opacity=".45" stroke-width="3" stroke-linejoin="round"/><path d="M100 0L112 13H88Z" fill="currentColor"/></svg>';
  app.root.appendChild(veil);
  const fade = { t: 0, max: 1, strong: 1, by: null, shown: -1 };
  function wound(col, by, strong) {
    fade.strong = strong; fade.by = by; fade.max = fade.t = calm() ? 1.6 : 0.85 * strong;
    veil.style.color = col; // nur als CSS-Eigenschaft, nie als Text ins Dokument
    const count = calm() ? 0 : strong > 1 ? 9 : 5;
    splats.forEach((n, i) => {
      n.style.display = i < count ? 'block' : 'none';
      if (i >= count) return;
      // am Rand entlang, Mitte bleibt frei
      const side = (i + (Math.random() * 4 | 0)) % 4, t = rnd(5, 95), x = side === 0 ? rnd(-1, 4) : side === 1 ? rnd(96, 101) : t, y = side === 2 ? rnd(-2, 5) : side === 3 ? rnd(95, 102) : t;
      n.style.left = x + '%'; n.style.top = y + '%';
      n.style.width = rnd(15, 31) * Math.min(1.2, strong) + 'vmin';
      n.style.transform = `translate(-50%,-50%) rotate(${rnd(0, 360) | 0}deg)`;
    });
  }
  function veilUpdate(dt) {
    fade.t = Math.max(0, fade.t - dt);
    const k = fade.t / fade.max;
    const a = fade.t ? Math.round((calm() ? 0.45 * Math.min(1, k * 2.5) * Math.min(1, (1 - k) * 4 + 0.25) : Math.min(1, k * 1.7) * Math.min(1, 0.75 * fade.strong + 0.15)) * 100) / 100 : 0;
    if (a !== fade.shown) { fade.shown = a; veil.style.opacity = a; veil.style.visibility = a ? 'visible' : 'hidden'; }
    if (!a) return;
    const from = who(fade.by)?.pos;
    arrow.style.display = from ? 'block' : 'none';
    if (!from) return;
    const m = camera.matrixWorld.elements, dx = from.x - m[12], dz = from.z - m[14];
    const angle = Math.atan2(dx * m[0] + dz * m[2], -(dx * m[8] + dz * m[10]));
    arrow.style.transform = `translate(-50%,-50%) rotate(${angle.toFixed(3)}rad)`;
  }

  offs.push(bus.on('phase', e => {
    if (e.phase === 'ende') return;
    show.left = 0; fade.t = 0;
    for (const t of trails) t.left = 0;
    drops.clear(); bits.clear(); glows.clear();
  }));

  // ---- je Bild ----
  function moveDrops(dt) {
    const d = drops.d, a = dropMesh.instanceMatrix.array, m = camera.matrixWorld.elements;
    let alive = false;
    for (let i = 0, n = drops.top; i < n; i++) {
      const o = i * 11;
      if (!d[o + 7]) continue;
      const age = d[o + 6] += dt, slow = Math.max(0, 1 - d[o + 10] * dt);
      d[o + 3] *= slow; d[o + 4] = d[o + 4] * slow - d[o + 9] * dt; d[o + 5] *= slow;
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
      if (age >= d[o + 7] || (d[o + 1] <= 0.02 && d[o + 4] < 0)) { d[o + 7] = 0; hide(a, i); continue; }
      alive = true;
      const vx = d[o + 3], vy = d[o + 4], vz = d[o + 5], v = Math.hypot(vx, vy, vz) || 1e-3, k = age / d[o + 7];
      // nah an der Linse kleiner, damit nichts das Bild zudeckt
      const near = Math.max(0, Math.min(1, (Math.hypot(d[o] - m[12], d[o + 1] - m[13], d[o + 2] - m[14]) - 0.35) / 1.8));
      const r = d[o + 8] * (1 - k * k * 0.85) * near, len = r * (1 + Math.min(2.2, v * 0.28)), thin = r / (1 + Math.min(0.35, v * 0.04));
      const fx = vx / v, fy = vy / v, fz = vz / v;
      // zwei Querachsen zur Flugrichtung
      let xx = fz, xz = -fx, l = Math.hypot(xx, xz);
      if (l < 1e-3) { xx = 1; xz = 0; l = 1; }
      xx /= l; xz /= l;
      put(a, i, xx * thin, 0, xz * thin, fy * xz * thin, (fz * xx - fx * xz) * thin, -fy * xx * thin, fx * len, fy * len, fz * len, d[o], d[o + 1], d[o + 2]);
    }
    drops.flush(alive);
  }
  function moveBits(dt) {
    const d = bits.d, a = bitMesh.instanceMatrix.array, m = camera.matrixWorld.elements;
    let alive = false;
    for (let i = 0, n = bits.top; i < n; i++) {
      const o = i * 12;
      if (!d[o + 7]) continue;
      const age = d[o + 6] += dt;
      if (age >= d[o + 7]) { d[o + 7] = 0; hide(a, i); continue; }
      alive = true;
      const down = d[o + 1] <= 0.02;
      if (!down) {
        const slow = Math.max(0, 1 - 2.4 * dt), sway = Math.sin(age * 4 + d[o + 11]);
        d[o + 3] *= slow; d[o + 4] = d[o + 4] * slow - 2.6 * dt; d[o + 5] *= slow;
        d[o] += (d[o + 3] + sway * 0.35) * dt; d[o + 1] = Math.max(0.015, d[o + 1] + d[o + 4] * dt); d[o + 2] += (d[o + 5] + Math.cos(age * 3 + d[o + 11]) * 0.3) * dt;
        d[o + 9] += d[o + 10] * dt;
      }
      // taumeln: erst um die x-Achse kippen, dann um y drehen; am Boden liegt das Stück flach
      const near = Math.max(0, Math.min(1, (Math.hypot(d[o] - m[12], d[o + 1] - m[13], d[o + 2] - m[14]) - 0.35) / 2));
      const s = d[o + 8] * Math.min(1, (d[o + 7] - age) * 2) * near, tilt = down ? -1.5708 : d[o + 9], turn = d[o + 11] + (down ? 0 : age * 1.7);
      const ct = Math.cos(tilt), st = Math.sin(tilt), cy = Math.cos(turn), sy = Math.sin(turn);
      put(a, i, cy * s, 0, -sy * s, sy * st * s, ct * s, cy * st * s, sy * ct * s, -st * s, cy * ct * s, d[o], d[o + 1], d[o + 2]);
    }
    bits.flush(alive);
  }
  function moveGlows(dt) {
    const d = glows.d, a = glows.mesh.instanceMatrix.array, m = camera.matrixWorld.elements, c = glowCol.array;
    let alive = false;
    for (let i = 0, n = glows.top; i < n; i++) {
      const o = i * G;
      if (!d[o + 7]) continue;
      const age = d[o + 6] += dt, k = age / d[o + 7];
      if (k >= 1) { d[o + 7] = 0; hide(a, i); continue; }
      alive = true;
      d[o] += d[o + 16] * dt; d[o + 1] += d[o + 17] * dt; d[o + 2] += d[o + 18] * dt;
      const size = d[o + 8] + (d[o + 9] - d[o + 8]) * (1 - (1 - k) * (1 - k)), width = d[o + 10], mode = d[o + 11], alpha = (1 - k) * Math.min(1, 0.4 + age * 14);
      c[i * 3] = d[o + 13] * alpha; c[i * 3 + 1] = d[o + 14] * alpha; c[i * 3 + 2] = d[o + 15] * alpha;
      let x = d[o], y = d[o + 1], z = d[o + 2];
      if (mode === FACE) put(a, i, m[0] * size, m[1] * size, m[2] * size, m[4] * size, m[5] * size, m[6] * size, m[8], m[9], m[10], x, y, z);
      else if (mode === FLAT) {
        const nx = d[o + 3], ny = d[o + 4], nz = d[o + 5];
        // erste Achse quer zur Normale
        let ux = ny, uy = -nx, uz = 0;
        if (Math.abs(nz) > 0.9) { ux = nz; uy = 0; uz = -nx; }
        const l = Math.hypot(ux, uy, uz);
        ux /= l; uy /= l; uz /= l;
        put(a, i, ux * size, uy * size, uz * size, (ny * uz - nz * uy) * size, (nz * ux - nx * uz) * size, (nx * uy - ny * ux) * size, nx, ny, nz, x, y, z);
      } else if (mode === UPRIGHT) {
        const l = Math.hypot(m[0], m[2]) || 1;
        put(a, i, m[0] / l * size, 0, m[2] / l * size, 0, width, 0, -m[2] / l, 0, m[0] / l, x, y, z);
      } else {
        let ax = d[o + 3], ay = d[o + 4], az = d[o + 5];
        if (mode === LENS) { // Kameraraum in Weltraum
          const lx = x, ly = y, lz = z, bx = ax, by = ay;
          x = m[0] * lx + m[4] * ly + m[8] * lz + m[12]; y = m[1] * lx + m[5] * ly + m[9] * lz + m[13]; z = m[2] * lx + m[6] * ly + m[10] * lz + m[14];
          ax = m[0] * bx + m[4] * by; ay = m[1] * bx + m[5] * by; az = m[2] * bx + m[6] * by;
        }
        const al = Math.hypot(ax, ay, az) || 1;
        ax /= al; ay /= al; az /= al;
        const ex = m[12] - x, ey = m[13] - y, ez = m[14] - z;
        let sx = ay * ez - az * ey, sy = az * ex - ax * ez, sz = ax * ey - ay * ex;
        const sl = (Math.hypot(sx, sy, sz) || 1) / width;
        sx /= sl; sy /= sl; sz /= sl;
        put(a, i, ax * size, ay * size, az * size, sx, sy, sz, 0, 0, 1, x, y, z);
      }
    }
    glows.flush(alive);
  }

  let time = 0;
  return {
    update(dt) {
      camera.updateMatrixWorld();
      if (!calm()) time += dt;
      dustMat.uniforms.uTime.value = time;
      dustMat.uniforms.uScale.value = app.renderer?.domElement.height || 720;
      if (show.left > 0) {
        show.left -= dt; show.wait -= dt;
        if (show.wait <= 0) { salvo(); show.wait = show.mine ? rnd(0.28, 0.42) : rnd(0.45, 0.65); }
      }
      for (const t of trails) if (t.left > 0) trail(t, dt);
      moveDrops(dt); moveBits(dt); moveGlows(dt);
      veilUpdate(dt);
    },
    dispose() {
      for (const off of offs) off();
      veil.remove();
      for (const o of [drops.mesh, bits.mesh, glows.mesh, dust]) { scene.remove(o); o.dispose?.(); }
      for (const x of [dropGeo, dropMat, bitGeo, bitMat, glowGeo, glowMat, dustGeo, dustMat]) x.dispose();
    },
  };
}
