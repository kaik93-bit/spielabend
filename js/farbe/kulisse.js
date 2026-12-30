// Keller-Farbchaos: die sichtbare Kellerwelt. Baut jede Bauform aus ARENA als mehrteiliges Low-Poly-Möbel und fügt alles je Stoff zusammen.
// Regel: Nichts ragt mehr als 3 mm über die Kollisionskisten hinaus (die Kleckse liegen 4 mm davor), höchstens 2 cm liegt es dahinter.
import * as THREE from 'three';
import { FORMS } from './arena.js';
import { rampHeight } from './basis.js';
import { loadModel, disposeModel } from './modelle.js';
import { stoff, freeStoffe, zufall, BILD, SCHIRM } from './stoffe.js';

const ORANGE = '#ff7a1a', GREEN = '#3dff6a', CYAN = '#1ee0ff', NEON = ['neonorange', 'neoncyan', 'neongruen'];
const tint = new THREE.Color();
const pick = (rnd, list) => list[rnd() * list.length | 0];
const smooth = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// ---- Bauhelfer: sammelt Ecken je Stoff, Farbton steckt in den Ecken ----
function kit(rnd = Math.random) {
  const parts = new Map();
  const of = mat => { let p = parts.get(mat); if (!p) parts.set(mat, p = { pos: [], nor: [], uv: [], col: [], idx: [] }); return p; };
  const me = {
    parts, warp: null,
    vert(p, x, y, z, nx, ny, nz, u, v) { if (me.warp) [x, y, z, nx, ny, nz] = me.warp(x, y, z, nx, ny, nz); p.pos.push(x, y, z); p.nor.push(nx, ny, nz); p.uv.push(u, v); p.col.push(tint.r, tint.g, tint.b); return p.pos.length / 3 - 1; },
    // Quader mit gebrochenen, weich schattierten Kanten. grain: Maserung läuft längs
    box(mat, x0, x1, y0, y1, z0, z1, color = '#ffffff', r = 0.006, grain = mat === 'holz' || mat === 'metall') {
      const p = of(mat), lo = [x0, y0, z0], hi = [x1, y1, z1], size = [x1 - x0, y1 - y0, z1 - z0], id = {};
      r = Math.min(r, ...size.map(s => s * 0.45));
      const ou = rnd() * 3, ov = rnd() * 3, fix = mat === 'ziegel';
      tint.set(color);
      for (let a = 0; a < 3; a++) for (const s of [0, 1]) {
        let [u, v] = a === 0 ? [2, 1] : a === 1 ? [0, 2] : [0, 1];
        if (grain && size[v] > size[u]) [u, v] = [v, u];
        const n = [0, 0, 0]; n[a] = s ? 1 : -1;
        const q = [];
        for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          const c = [0, 0, 0]; c[a] = s ? hi[a] : lo[a]; c[u] = i ? hi[u] - r : lo[u] + r; c[v] = j ? hi[v] - r : lo[v] + r;
          const k = me.vert(p, ...c, ...n, c[u] + (fix ? 0 : ou), c[v] + (fix ? 0 : ov));
          const bits = [0, 0, 0]; bits[a] = s; bits[u] = i; bits[v] = j; id[a + ':' + bits.join('')] = k; q.push(k);
        }
        // u x v zeigt für (z,y) nach -x, (x,z) nach -y, (x,y) nach +z
        const flip = ((u === 2 && v === 1) || (u === 0 && v === 2) || (u === 1 && v === 0)) !== (s === 0);
        if (flip) p.idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); else p.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      }
      if (r <= 0) return me;
      const tri = (a, b, c, out) => { // Umlauf nach außen
        const P = p.pos, g = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], A = g(a), B = g(b), C = g(c);
        const e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], f = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
        const d = (e[1] * f[2] - e[2] * f[1]) * out[0] + (e[2] * f[0] - e[0] * f[2]) * out[1] + (e[0] * f[1] - e[1] * f[0]) * out[2];
        p.idx.push(a, d > 0 ? b : c, d > 0 ? c : b);
      };
      for (let a = 0; a < 3; a++) { // Kanten entlang a zwischen den Flächen b und c
        const b = (a + 1) % 3, c = (a + 2) % 3;
        for (const i of [0, 1]) for (const j of [0, 1]) {
          const bits = k => { const t = [0, 0, 0]; t[a] = k; t[b] = i; t[c] = j; return t.join(''); }, out = [0, 0, 0];
          out[b] = i ? 1 : -1; out[c] = j ? 1 : -1;
          const q = [id[b + ':' + bits(0)], id[b + ':' + bits(1)], id[c + ':' + bits(1)], id[c + ':' + bits(0)]];
          tri(q[0], q[1], q[2], out); tri(q[0], q[2], q[3], out);
        }
      }
      for (let k = 0; k < 8; k++) { const t = [k & 1, k >> 1 & 1, k >> 2 & 1], s = t.join(''); tri(id['0:' + s], id['1:' + s], id['2:' + s], t.map(v => v ? 1 : -1)); }
      return me;
    },
    // Ebenes Bild aus einem Bogen (BILD oder SCHIRM) auf einer Seite: dir = '+x' '-x' '+z' '-z' '+y', (x,y,z) = Mitte
    sign(mat, name, dir, x, y, z, w, h, color = '#ffffff', turn = 0) {
      const p = of(mat), S = mat === 'schirm' ? 512 : 1024, [bx, by, bw, bh] = (mat === 'schirm' ? SCHIRM : BILD)[name];
      h ??= w * bh / bw; tint.set(color);
      const s = dir[0] === '+' ? 1 : -1, a = dir[1], n = a === 'x' ? [s, 0, 0] : a === 'y' ? [0, 1, 0] : [0, 0, s];
      const U = a === 'x' ? [0, 0, -s] : a === 'y' ? [1, 0, 0] : [s, 0, 0], V = a === 'y' ? [0, 0, -1] : [0, 1, 0], q = [];
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const uv = [[i, j], [j, -i], [-i, -j], [-j, i]][turn], ww = i * w / 2, hh = j * h / 2;
        q.push(me.vert(p, x + U[0] * ww + V[0] * hh, y + U[1] * ww + V[1] * hh, z + U[2] * ww + V[2] * hh, ...n, (bx + 1 + (uv[0] + 1) / 2 * (bw - 2)) / S, 1 - (by + 1 + (1 - uv[1]) / 2 * (bh - 2)) / S));
      }
      p.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      return me;
    },
    // Lichtschein: Rechteck mit dem ganzen Bild
    glow(dir, x, y, z, w, h, color) {
      const p = of('schein'), s = dir[0] === '+' ? 1 : -1, a = dir[1], U = a === 'x' ? [0, 0, -s] : a === 'y' ? [1, 0, 0] : [s, 0, 0], V = a === 'y' ? [0, 0, -s] : [0, 1, 0], q = []; tint.set(color);
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const k = (i - 0.5) * w, l = (j - 0.5) * h; q.push(me.vert(p, x + U[0] * k + V[0] * l, y + V[1] * l, z + U[2] * k + V[2] * l, 0, 0, 1, i, j)); }
      p.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      return me;
    },
    // Schlauch oder Rohr durch Punkte, mit runden Enden, wenn caps
    tube(mat, pts, r, color = '#ffffff', seg = 6, caps = false) {
      const p = of(mat), P = pts.map(a => new THREE.Vector3(...a)), side = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3(), rings = []; tint.set(color);
      let run = 0;
      P.forEach((c, i) => {
        dir.copy(P[Math.min(i + 1, P.length - 1)]).sub(P[Math.max(i - 1, 0)]).normalize();
        if (i) run += c.distanceTo(P[i - 1]);
        side.set(0, 1, 0); if (Math.abs(dir.y) > 0.9) side.set(1, 0, 0);
        side.cross(dir).normalize(); up.crossVectors(dir, side);
        const ring = [];
        for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), nx = side.x * x + up.x * y, ny = side.y * x + up.y * y, nz = side.z * x + up.z * y; ring.push(me.vert(p, c.x + nx * r, c.y + ny * r, c.z + nz * r, nx, ny, nz, run, a * r)); }
        rings.push(ring);
      });
      for (let i = 1; i < rings.length; i++) for (let k = 0; k < seg; k++) { const a = rings[i - 1][k], b = rings[i - 1][k + 1], c = rings[i][k + 1], d = rings[i][k]; p.idx.push(a, b, c, a, c, d); }
      if (caps) for (const e of [0, P.length - 1]) { dir.copy(P[e]).sub(P[e ? e - 1 : 1]).normalize(); const m = me.vert(p, ...P[e].toArray(), dir.x, dir.y, dir.z, 0, 0), ring = rings[e].map(i => me.vert(p, p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2], dir.x, dir.y, dir.z, 0.1, 0.1)); for (let k = 0; k < seg; k++) e ? p.idx.push(m, ring[k], ring[k + 1]) : p.idx.push(m, ring[k + 1], ring[k]); }
      return me;
    },
    group() { const g = new THREE.Group(); for (const [mat, p] of parts) { const o = new THREE.Mesh(shape(p), stoff(mat)); o.name = mat; g.add(o); } return g; },
  };
  return me;
}
function shape(p) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
  g.setIndex(p.idx);
  return g;
}

// ---- Möbel: (Bauhelfer, Kisten der Bauform, Zufall, Nummer) ----
const dims = q => [q.min[0], q.max[0], q.min[1], q.max[1], q.min[2], q.max[2]];
const BUILD = {
  karton(m, [q], rnd) {
    const [x0, x1, y0, y1, z0, z1] = dims(q), c = pick(rnd, ['#ffffff', '#f2e2cc', '#e6cfae', '#fff0dc', '#d8bd98']), w = x1 - x0, h = y1 - y0, d = z1 - z0, t = 0.012;
    m.box('wellpappe', x0 + 0.002, x1 - 0.002, y0, y1 - t - 0.003, z0 + 0.002, z1 - 0.002, c, 0.008);
    m.box('wellpappe', x0, x1, y1 - t, y1, z0, -0.003, c, 0.004); m.box('wellpappe', x0, x1, y1 - t, y1, 0.003, z1, c, 0.004); // Deckellaschen
    m.box('klebeband', x0 + 0.001, x1 - 0.001, y1 - 0.004, y1 + 0.001, -0.035, 0.035, '#ffffff', 0);
    for (const s of [x0 - 0.001, x1 - 0.002]) m.box('klebeband', s, s + 0.003, y1 - 0.17, y1, -0.035, 0.035, '#ffffff', 0);
    const all = ['zerbrechlich', 'kram', 'weihnachten', 'kabel', 'umzug', 'stapeln'], a = pick(rnd, all), b = pick(rnd, all), k = Math.min(w * 0.5, h * 0.8);
    m.sign('schild', a, '+z', (rnd() - 0.5) * w * 0.2, y0 + h * 0.56, z1 + 0.001, k); m.sign('schild', b, '-z', (rnd() - 0.5) * w * 0.2, y0 + h * 0.5, z0 - 0.001, k);
    m.sign('schild', 'pfeile', '+z', x1 - 0.12, y0 + 0.13, z1 + 0.001, 0.15); m.sign('schild', 'glas', '-z', x0 + 0.13, y0 + 0.13, z0 - 0.001, 0.15);
    for (const [e, x] of [['+x', x1 + 0.001], ['-x', x0 - 0.001]]) { m.sign('schild', 'griff', e, x, y1 - 0.24, 0, 0.17); m.sign('schild', rnd() < 0.5 ? 'pfeile' : 'glas', e, x, y0 + 0.16, d * 0.28, 0.16); }
  },
  sofa(m, list, rnd, no) {
    const c = ['#c8603a', '#3f7d86', '#7a8c4a', '#8a4f6e'][no % 4], dark = new THREE.Color(c).multiplyScalar(0.6), pad = new THREE.Color(c).multiplyScalar(1.1), extra = pick(rnd, [ORANGE, '#e8c84a', '#38c8d8']);
    for (const q of list) {
      const [x0, x1, y0, y1, z0, z1] = dims(q), w = x1 - x0, n = w > 1 ? 2 : 1;
      if (q.part === 'sitz') {
        m.box('holz', x0, x1, 0.02, 0.09, z0, z1 - 0.03, '#5a3a22'); m.box('polster', x0, x1, 0.08, 0.24, z0, z1 - 0.004, dark, 0.015);
        for (let i = 0; i < n; i++) m.box('polster', x0 + i * w / n + 0.003, x0 + (i + 1) * w / n - 0.003, 0.235, y1, z0, z1, pad, 0.045);
      } else if (q.part === 'lehne') {
        m.box('polster', x0, x1, 0.06, y1 - 0.06, z0, z1 - 0.08, dark, 0.02);
        for (let i = 0; i < n; i++) m.box('polster', x0 + i * w / n + 0.003, x0 + (i + 1) * w / n - 0.003, 0.44, y1, z0 + 0.012, z1, pad, 0.05);
        for (let i = 0; i < n; i++) m.box('gummi', x0 + (i + 0.5) * w / n - 0.016, x0 + (i + 0.5) * w / n + 0.016, 0.7, 0.732, z1 - 0.02, z1 + 0.002, extra, 0.008); // Knöpfe
      } else if (q.part === 'arm') {
        m.box('polster', x0, x1, 0.06, y1 - 0.09, z0, z1, c, 0.018); m.box('polster', x0, x1, y1 - 0.1, y1, z0, z1, pad, 0.035);
        for (const z of [z0 + 0.05, z1 - 0.1]) m.box('holz', x0 + 0.06, x1 - 0.06, 0, 0.07, z, z + 0.05, '#4a2f1a');
      } else { m.box('polster', x0, x1, y0, y1, z0, z1, extra, 0.05); m.sign('schild', 'herz', '+z', (x0 + x1) / 2, (y0 + y1) / 2, z1 + 0.002, 0.2); }
    }
  },
  saeule(m, [q], rnd, no) {
    const c = NEON[no % 3], col = [ORANGE, CYAN, GREEN][no % 3];
    m.box('sichtbeton', -0.29, 0.29, 0, 4.6, -0.29, 0.29, '#d6d2ca', 0.02);
    m.box('sichtbeton', -0.3, 0.3, 0, 0.28, -0.3, 0.3, '#8f8c86', 0.015); m.box('sichtbeton', -0.3, 0.3, 4.2, 4.6, -0.3, 0.3, '#b5b1aa', 0.02);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.box('lack', x * 0.3 - (x > 0 ? 0.07 : 0), x * 0.3 + (x < 0 ? 0.07 : 0), 0.28, 1.15, z * 0.3 - (z > 0 ? 0.07 : 0), z * 0.3 + (z < 0 ? 0.07 : 0), '#e0a51a', 0.006); // Kantenschutz
    for (const [d, x, z] of [['+z', 0, 0.2925], ['-z', 0, -0.2925], ['+x', 0.2925, 0], ['-x', -0.2925, 0]]) m.sign('schild', 'punkt', d, x, 1.05, z, 0.46, 0.2);
    for (const y of [2.62, 2.74]) m.box(c, -0.3, 0.3, y, y + 0.028, -0.3, 0.3, '#ffffff', 0.004);
    m.box('gummi', 0.12, 0.15, 0.28, 4.2, 0.28, 0.302, '#777777', 0.004); m.box('gummi', 0.17, 0.19, 1.3, 4.2, 0.28, 0.3, '#b05020', 0.004); m.box('lack', 0.08, 0.22, 1.24, 1.44, 0.28, 0.302, '#c9ccd0', 0.006); // Kabel mit Schalterdose
    for (const d of ['+z', '-z', '+x', '-x']) { const s = d[0] === '+' ? 1 : -1, x = d[1] === 'x' ? s * 0.315 : 0, z = d[1] === 'z' ? s * 0.315 : 0; m.glow(d, x, 2.69, z, 1.3, 1, new THREE.Color(col).multiplyScalar(0.32)); }
  },
  tisch(m, [q]) { // Palettentisch
    const [x0, x1, , y1, z0, z1] = dims(q);
    m.box('holz', x0 + 0.03, x1 - 0.03, 0.04, y1 - 0.02, z0 + 0.03, z1 - 0.03, '#3a2616', 0);
    for (const y of [0, 0.19]) { for (const z of [z0, -0.05, z1 - 0.1]) m.box('holz', x0, x1, y, y + 0.03, z, z + 0.1, '#c79a66'); for (const x of [x0 + 0.01, -0.07, x1 - 0.15]) m.box('holz', x, x + 0.14, y + 0.03, y + 0.16, z0, z1, '#b98a56'); m.box('holz', x0, x1, y + 0.16, y + 0.19, z0, z1, '#cda06c'); }
    for (let i = 0; i < 6; i++) { const w = (z1 - z0) / 6; m.box('holz', x0, x1, y1 - 0.025, y1, z0 + i * w + 0.003, z0 + (i + 1) * w - 0.003, i % 2 ? '#e2b680' : '#cfa06a'); }
  },
  tischtennis(m, list) {
    for (const q of list) {
      const [x0, x1, y0, y1, z0, z1] = dims(q);
      if (q.part === 'platte') {
        m.box('lack', x0, x1, y0 + 0.03, y1, z0, z1, '#1b5f8f', 0.006); m.box('metall', x0 + 0.02, x1 - 0.02, y0, y0 + 0.035, z0 + 0.02, z1 - 0.02, '#8a9097');
        const l = (a, b, c, d) => m.box('lack', a, b, y1 - 0.004, y1 + 0.001, c, d, '#ffffff', 0);
        l(x0 + 0.004, x1 - 0.004, z0 + 0.004, z0 + 0.026); l(x0 + 0.004, x1 - 0.004, z1 - 0.026, z1 - 0.004); l(x0 + 0.004, x0 + 0.026, z0 + 0.026, z1 - 0.026); l(x1 - 0.026, x1 - 0.004, z0 + 0.026, z1 - 0.026); l(x0 + 0.026, -0.02, -0.006, 0.006); l(0.02, x1 - 0.026, -0.006, 0.006);
      } else if (q.part === 'netz') {
        m.box('polster', x0, x1, y1 - 0.02, y1, z0, z1, '#ffffff', 0.004); m.box('gummi', x0 + 0.012, x1 - 0.012, y0, y1 - 0.02, z0 + 0.02, z1 - 0.02, '#5a6a78', 0);
        for (const z of [z0, z1 - 0.02]) m.box('metall', x0, x1, y0, y1, z, z + 0.02, '#c0c6cc');
      } else { m.box('metall', x0, x1, 0.05, y1, z0, z1, '#a8b0b8', 0.01); m.box('gummi', x0, x1, 0, 0.06, z0, z1, '#888888', 0.01); }
    }
  },
  kicker(m, list) {
    for (const q of list) {
      const [x0, x1, y0, y1, z0, z1] = dims(q);
      if (q.part === 'kasten') {
        m.box('holz', x0 + 0.004, x1 - 0.004, y0, y1 - 0.03, z0 + 0.004, z1 - 0.004, '#7a4a28', 0.01); m.box('lack', x0, x1, y1 - 0.13, y1 - 0.1, z0, z1, '#ff7a1a', 0.004);
        for (const [a, b, c, d] of [[x0, x1, z0, z0 + 0.06], [x0, x1, z1 - 0.06, z1], [x0, x0 + 0.06, z0 + 0.06, z1 - 0.06], [x1 - 0.06, x1, z0 + 0.06, z1 - 0.06]]) m.box('holz', a, b, y1 - 0.05, y1, c, d, '#4a2b16', 0.008);
        m.sign('schild', 'feld', '+y', 0, y1 - 0.012, 0, x1 - x0 - 0.12, z1 - z0 - 0.12);
        for (let i = 0; i < 8; i++) { const x = x0 + 0.13 + i * (x1 - x0 - 0.26) / 7, s = [1, 1, -1, 1, -1, 1, -1, -1][i]; m.tube('metall', [[x, y1 - 0.07, s * 0.39], [x, y1 - 0.07, s * 0.43]], 0.009, '#ffffff', 6); m.tube('gummi', [[x, y1 - 0.07, s * 0.42], [x, y1 - 0.07, s * 0.5]], 0.018, '#aaaaaa', 7, true); }
        m.sign('schild', 'chaos', '+z', 0, y0 + 0.14, z1 + 0.001, 0.4, 0.2);
      } else { m.box('holz', x0, x1, 0.05, y1, z0, z1, '#5d3820', 0.012); m.box('gummi', x0, x1, 0, 0.055, z0, z1, '#777777', 0.01); }
    }
  },
  waschmaschine(m, list, rnd) {
    for (const q of list) {
      const [x0, x1, y0, y1, z0, z1] = dims(q), h = y1 - y0, y = y0 + 0.435;
      m.box('lack', x0, x1, y0 + 0.05, y1, z0, z1, pick(rnd, ['#ffffff', '#f4ead8', '#e6eef2']), 0.018); m.box('gummi', x0 + 0.03, x1 - 0.03, y0, y0 + 0.05, z0 + 0.02, z1 - 0.02, '#777777');
      m.sign('schild', 'wasch', '+z', 0, y0 + h * 0.52, z1 + 0.001, 0.53, 0.75);
      const ring = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI * 2; ring.push([Math.cos(a) * 0.19, y - 0.02 + Math.sin(a) * 0.19, z1 - 0.004]); }
      m.tube('metall', ring, 0.014, '#ffffff', 6); m.box('neongruen', x0 + 0.5, x0 + 0.53, y1 - 0.07, y1 - 0.055, z1 - 0.01, z1 + 0.002, '#ffffff', 0);
    }
  },
  kuehlschrank(m, [q]) {
    const [x0, x1, , y1, z0, z1] = dims(q), c = '#4fa39a';
    m.box('lack', x0, x1, 0.06, y1, z0, z1 - 0.05, c, 0.03); m.box('gummi', x0 + 0.03, x1 - 0.03, 0, 0.07, z0 + 0.02, z1 - 0.05, '#777777');
    m.box('lack', x0, x1, 0.08, 1.24, z1 - 0.045, z1, c, 0.02); m.box('lack', x0, x1, 1.255, y1, z1 - 0.045, z1, c, 0.02);
    m.box('metall', x0 + 0.06, x0 + 0.085, 0.75, 1.15, z1 - 0.01, z1 + 0.003, '#ffffff', 0.003); m.box('metall', x0 + 0.06, x0 + 0.085, 1.32, 1.56, z1 - 0.01, z1 + 0.003, '#ffffff', 0.003);
    m.sign('schild', 'magnete', '+z', 0.1, 0.98, z1 + 0.002, 0.3); m.sign('schild', 'herz', '+z', 0.14, 1.62, z1 + 0.002, 0.22); m.sign('schild', 'zerbrechlich', x1 > 0 ? '-x' : '+x', x0 - 0.001, 1.3, 0, 0.3);
  },
  automat(m, list, rnd, no) {
    const k = no % 2, c = k ? '#c2286b' : '#1f6fc0', neon = k ? 'neonorange' : 'neongruen';
    for (const q of list) {
      const [x0, x1, y0, y1, z0, z1] = dims(q);
      m.box('lack', x0, x0 + 0.045, y0, y1, z0, z1, c, 0.01); m.box('lack', x1 - 0.045, x1, y0, y1, z0, z1, c, 0.01);
      m.box('kunststoff', x0 + 0.04, x1 - 0.04, y0 + (q.part === 'unten' ? 0.05 : 0), y1 - 0.004, z0, z1 - 0.012, '#24242c', 0.008);
      if (q.part === 'unten') { m.sign('schild', 'pult', '+y', 0, y1 + 0.001, 0.26, 0.68, 0.24); m.box('metall', -0.12, 0.12, 0.3, 0.55, z1 - 0.02, z1 - 0.004, '#9aa0a8', 0.008); for (const x of [-0.05, 0.05]) m.box('neonorange', x - 0.015, x + 0.015, 0.43, 0.48, z1 - 0.01, z1 - 0.001, '#ffffff', 0); m.sign('schild', k ? 'lan' : 'chaos', '-x', x0 - 0.001, 0.6, 0, 0.5); m.sign('schild', k ? 'chaos' : 'lan', '+x', x1 + 0.001, 0.6, 0, 0.5); }
      else { m.sign('schirm', k ? 'automat2' : 'automat1', '+z', 0, 1.36, z1 - 0.008, 0.62, 0.62); m.sign('schirm', k ? 'kopf2' : 'kopf1', '+z', 0, 1.82, z1 - 0.004, 0.68, 0.17); }
      for (const x of [x0 + 0.045, x1 - 0.057]) m.box(neon, x, x + 0.012, y0 + 0.06, y1 - 0.05, z1 - 0.014, z1 - 0.002, '#ffffff', 0);
    }
    m.glow('+z', 0, 1.45, 0.16, 1.7, 1.7, new THREE.Color(k ? ORANGE : CYAN).multiplyScalar(0.22));
  },
  regal(m, [q], rnd) {
    const [x0, x1, , y1, z0, z1] = dims(q), rows = [0.06, 0.56, 1.06, 1.55, y1 - 0.03];
    for (const x of [x0, 0, x1 - 0.04]) for (const z of [z0, z1 - 0.04]) if (x || z === z0) m.box('metall', x, x + 0.04, 0, y1, z, z + 0.04, '#7d8790', 0.005);
    m.box('gummi', x0 + 0.03, x1 - 0.03, 0.06, y1 - 0.03, -0.01, 0.01, '#555555', 0);
    for (const y of rows) { m.box('holz', x0, x1, y, y + 0.03, z0, z1, '#d6ab76', 0.005); }
    for (let r = 0; r < 4; r++) for (let x = x0 + 0.045; x < x1 - 0.16;) {
      const lo = rows[r] + 0.03, room = rows[r + 1] - lo, left = x1 - 0.045 - x, w = left < 0.42 ? left : 0.2 + rnd() * 0.3, h = room * (0.8 + rnd() * 0.15), a = x + 0.006, b = x + w - 0.006, kind = rnd(), f = z1 - 0.008, e = z0 + 0.008;
      if (kind < 0.42) { m.box('wellpappe', a, b, lo, lo + h, e, f, pick(rnd, ['#ffffff', '#e8d0ac', '#d8bd98']), 0.006); m.box('klebeband', (a + b) / 2 - 0.03, (a + b) / 2 + 0.03, lo + 0.002, lo + h + 0.001, e - 0.001, f + 0.001, '#ffffff', 0); if (w > 0.26) for (const [d, z] of [['+z', f + 0.002], ['-z', e - 0.002]]) m.sign('schild', pick(rnd, ['kram', 'kabel', 'weihnachten', 'umzug']), d, (a + b) / 2, lo + h * 0.55, z, Math.min(0.3, w * 0.86)); }
      else if (kind < 0.75) { const c = pick(rnd, ['#e2622a', '#2f9e58', '#2b7fc4', '#d8a92a', '#8e3f9e']); m.box('kunststoff', a, b, lo, lo + h * 0.9, e, f, c, 0.016); m.box('kunststoff', a, b, lo + h * 0.86, lo + h, e - 0.003, f + 0.003, '#dfe3e6', 0.008); for (const [d, z] of [['+z', f + 0.001], ['-z', e - 0.001]]) m.sign('schild', 'griff', d, (a + b) / 2, lo + h * 0.6, z, Math.min(0.14, w * 0.5)); }
      else for (let i = a; i < b - 0.02;) { const t = Math.min(b - i, 0.03 + rnd() * 0.035), hh = h * (0.78 + rnd() * 0.22); m.box('lack', i, i + t - 0.002, lo, lo + hh, e, f, pick(rnd, ['#c43d32', '#e8dcc0', '#2f5f8a', '#3b7a4c', '#d99a2a', '#6a4a7c', '#22262c']), 0.003); m.box('lack', i, i + t - 0.002, lo + hh * 0.7, lo + hh * 0.8, e - 0.001, f + 0.001, '#f0e6cc', 0); i += t; }
      x += w;
    }
  },
  werkbank(m, [q]) {
    const [x0, x1, , y1, z0, z1] = dims(q), n = 3, w = (x1 - x0) / n;
    m.box('holz', x0, x1, y1 - 0.07, y1, z0, z1, '#d9a868', 0.01); m.box('lack', x0 + 0.01, x1 - 0.01, 0.06, y1 - 0.07, z0, z1 - 0.018, '#3d4650', 0.006); m.box('gummi', x0 + 0.02, x1 - 0.02, 0, 0.06, z0, z1 - 0.02, '#666666', 0);
    for (let i = 0; i < n; i++) for (let j = 0, y = 0.08; j < 3; j++) { const h = [0.34, 0.22, 0.17][j], a = x0 + i * w + 0.014, b = a + w - 0.028; m.box('lack', a, b, y, y + h - 0.012, z1 - 0.03, z1 - 0.006, i === 1 ? '#e0662a' : '#5a6873', 0.006); m.box('metall', (a + b) / 2 - 0.11, (a + b) / 2 + 0.11, y + h - 0.06, y + h - 0.04, z1 - 0.012, z1 + 0.002, '#ffffff', 0.004); y += h; }
    m.box('neoncyan', x0, x1, y1 - 0.09, y1 - 0.072, z1 - 0.012, z1, '#ffffff', 0);
  },
  lowboard(m, [q]) {
    const [x0, x1, , y1, z0, z1] = dims(q);
    m.box('holz', x0, x1, y1 - 0.04, y1, z0, z1, '#8a5a34', 0.006); m.box('holz', x0 + 0.01, x1 - 0.01, 0.05, y1 - 0.04, z0, z1 - 0.02, '#5f3c22', 0.004); m.box('gummi', x0 + 0.04, x1 - 0.04, 0, 0.05, z0, z1 - 0.02, '#555555', 0);
    for (const [a, b] of [[x0 + 0.01, x0 + 0.58], [x1 - 0.58, x1 - 0.01]]) { m.box('holz', a, b, 0.06, y1 - 0.05, z1 - 0.025, z1 - 0.003, '#a87444', 0.006); m.box('metall', (a + b) / 2 - 0.06, (a + b) / 2 + 0.06, y1 - 0.12, y1 - 0.1, z1 - 0.01, z1 + 0.002, '#ffffff', 0.003); }
    m.box('kunststoff', -0.28, 0.28, 0.09, 0.27, z1 - 0.03, z1 - 0.006, '#30323a', 0.01); m.box('neongruen', 0.2, 0.225, 0.2, 0.215, z1 - 0.01, z1 - 0.004, '#ffffff', 0); m.box('gummi', -0.2, 0.08, 0.2, 0.215, z1 - 0.01, z1 - 0.005, '#222222', 0); m.sign('schild', 'herz', '+z', 0.12, 0.36, z1 - 0.015, 0.12);
  },
  box(m, [q], rnd, no) { // Lautsprecher
    const [x0, x1, , y1, z0, z1] = dims(q), neon = NEON[no % 3];
    m.box('kunststoff', x0, x1, 0.03, y1, z0, z1 - 0.014, '#2c2d34', 0.016); m.box('gummi', x0 + 0.03, x1 - 0.03, 0, 0.03, z0 + 0.03, z1 - 0.05, '#555555', 0);
    for (const [y, r] of [[0.4, 0.25], [0.93, 0.17]]) {
      const ring = (k, z) => { const l = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2; l.push([Math.cos(a) * k, y + Math.sin(a) * k, z]); } return l; };
      m.tube(neon, ring(r + 0.012, z1 - 0.01), 0.008, '#ffffff', 5); m.tube('metall', ring(r - 0.014, z1 - 0.014), 0.014, '#b9bec4', 6);
      m.tube('gummi', [[0, y, z1 - 0.02], [0, y, z1 - 0.0125]], r - 0.02, '#4a4a50', 24, true); m.tube('kunststoff', [[0, y, z1 - 0.02], [0, y, z1 - 0.007]], r * 0.42, '#7a7d86', 18, true);
    }
    for (const x of [-0.27, 0.27]) for (const y of [0.09, y1 - 0.07]) m.box('metall', x - 0.012, x + 0.012, y - 0.012, y + 0.012, z1 - 0.02, z1 - 0.004, '#ffffff', 0);
    m.glow('+z', 0, 0.55, z1 + 0.01, 1.1, 1.4, new THREE.Color([ORANGE, CYAN, GREEN][no % 3]).multiplyScalar(0.12));
  },
  kaesten(m, [q], rnd) { // Getränkekästen, 3 breit, 2 tief, 3 hoch
    const [x0, , y0, , z0] = dims(q), w = 0.4, h = 0.32, d = 0.4;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 3; k++) {
      const x = x0 + i * w, z = z0 + j * d, y = y0 + k * h, c = pick(rnd, ['#c93a2c', '#d99a1e', '#2a8a4e', '#2b6fc0', '#c93a2c']);
      m.box('kunststoff', x + 0.002, x + w - 0.002, y + 0.003, y + h - (k === 2 ? 0.03 : 0.004), z + 0.002, z + d - 0.002, c, 0.014);
      for (const [a, zz] of [['-z', z - 0.0005], ['+z', z + d + 0.0005]]) if ((a === '-z') === (j === 0)) { m.sign('schild', 'griff', a, x + w / 2, y + 0.24, zz, 0.15, 0.06); m.sign('schild', 'herz', a, x + w / 2, y + 0.12, zz, 0.15); }
      for (const [a, xx] of [['-x', x - 0.0005], ['+x', x + w + 0.0005]]) if ((a === '-x' && !i) || (a === '+x' && i === 2)) m.sign('schild', 'griff', a, xx, y + 0.24, z + d / 2, 0.15, 0.06);
      if (k === 2) { for (const [a, b, e, f] of [[x + 0.002, x + w - 0.002, z + 0.002, z + 0.02], [x + 0.002, x + w - 0.002, z + d - 0.02, z + d - 0.002], [x + 0.002, x + 0.02, z + 0.02, z + d - 0.02], [x + w - 0.02, x + w - 0.002, z + 0.02, z + d - 0.02]]) m.box('kunststoff', a, b, y + h - 0.05, y + h, e, f, c, 0.004); m.sign('schild', 'flaschen', '+y', x + w / 2, y + h - 0.016, z + d / 2, 0.36, 0.36); }
    }
  },
  holzkiste(m, [q], rnd) {
    const [x0, x1, , y1, z0, z1] = dims(q), e = 0.09, i0 = 0.016, n = 6, c = pick(rnd, ['#ffffff', '#ecd6b4', '#d2b48c']);
    m.box('holz', x0 + 0.03, x1 - 0.03, 0.02, y1 - 0.03, z0 + 0.03, z1 - 0.03, '#3a2616', 0);
    for (let i = 0; i < n; i++) { const a = 0.01 + i * (y1 - 0.02) / n, b = a + (y1 - 0.02) / n - 0.006, k = i % 2 ? c : '#e0c194'; m.box('holz', x0 + i0, x1 - i0, a, b, z0 + i0, z0 + 0.04, k, 0.003); m.box('holz', x0 + i0, x1 - i0, a, b, z1 - 0.04, z1 - i0, k, 0.003); m.box('holz', x0 + i0, x0 + 0.04, a, b, z0 + i0, z1 - i0, k, 0.003); m.box('holz', x1 - 0.04, x1 - i0, a, b, z0 + i0, z1 - i0, k, 0.003); const g = z0 + i * (z1 - z0) / n; m.box('holz', x0, x1, y1 - 0.03, y1, g + 0.003, g + (z1 - z0) / n - 0.003, k, 0.004); }
    for (const [x, z] of [[x0, z0], [x1 - e, z0], [x0, z1 - e], [x1 - e, z1 - e]]) m.box('holz', x, x + e, 0, y1 - 0.03, z, z + e, '#c99a62', 0.006);
    for (const y of [0, y1 - 0.12]) { for (const z of [z0, z1 - 0.02]) m.box('holz', x0 + e, x1 - e, y, y + e, z, z + 0.02, '#c99a62', 0.004); for (const x of [x0, x1 - 0.02]) m.box('holz', x, x + 0.02, y, y + e, z0 + e, z1 - e, '#c99a62', 0.004); }
    for (const [d, x, z] of [['+z', 0, z1], ['-z', 0, z0], ['+x', x1, 0], ['-x', x0, 0]]) m.sign('schild', 'fracht', d, x * (1 - 0.013 / 0.55), y1 * 0.5, z * (1 - 0.013 / 0.55), 0.7);
  },
  mauer(m, [q]) {
    const [x0, x1, , y1, z0, z1] = dims(q), half = y1 < 4;
    m.box('ziegel', x0 + 0.004, x1 - 0.004, 0, half ? y1 - 0.08 : y1, z0 + 0.004, z1 - 0.004, '#f2e6dc', 0.008); m.box('sichtbeton', x0, x1, 0, 0.12, z0, z1, '#8b8781', 0.008);
    if (half) m.box('sichtbeton', x0, x1, y1 - 0.09, y1, z0, z1, '#cfcac2', 0.012);
    m.box(half ? 'neongruen' : 'neonorange', x0, x1, half ? y1 - 0.115 : 2.9, half ? y1 - 0.095 : 2.925, z0, z1, '#ffffff', 0);
    m.sign('schild', half ? 'regeln' : 'wlan', '+z', half ? -0.7 : 0.4, 1.55, z1 - 0.001, 0.62); m.sign('schild', half ? 'chaos' : 'lan', '-z', half ? 0.7 : -0.4, 1.55, z0 + 0.001, 0.62);
    if (!half) for (const [d, z] of [['+z', z1 + 0.02], ['-z', z0 - 0.02]]) m.glow(d, 0, 2.91, z, 3.2, 0.9, new THREE.Color(ORANGE).multiplyScalar(0.25));
  },
  podest(m, [q], rnd, no) {
    const [x0, x1, , y1, z0, z1] = dims(q), n = 14, w = (z1 - z0) / n, neon = NEON[no % 2];
    m.box('holz', x0 + 0.05, x1 - 0.05, 0, y1 - 0.04, z0 + 0.05, z1 - 0.05, '#2c1d12', 0);
    for (let i = 0; i < n; i++) { const s = x0 + (x1 - x0) * (i % 2 ? 0.36 : 0.62), a = z0 + i * w + 0.003, b = a + w - 0.006; for (const [p, r] of [[x0, s - 0.003], [s + 0.003, x1]]) m.box('holz', p, r, y1 - 0.035, y1, a, b, pick(rnd, ['#d8ab76', '#c39058', '#b98650', '#e6bf8c']), 0.004); }
    for (let i = 0; i < 4; i++) { const a = 0.02 + i * 0.225, b = a + 0.212, c = pick(rnd, ['#b07f4c', '#9c6c3c', '#c4935c']); m.box('holz', x0 + 0.004, x1 - 0.004, a, b, z0 + 0.004, z0 + 0.04, c, 0.005); m.box('holz', x0 + 0.004, x1 - 0.004, a, b, z1 - 0.04, z1 - 0.004, c, 0.005); m.box('holz', x0 + 0.004, x0 + 0.04, a, b, z0 + 0.004, z1 - 0.004, c, 0.005); m.box('holz', x1 - 0.04, x1 - 0.004, a, b, z0 + 0.004, z1 - 0.004, c, 0.005); }
    for (let i = 0; i <= 4; i++) { const x = x0 + 0.02 + i * (x1 - x0 - 0.12) / 4; for (const z of [z0 + 0.001, z1 - 0.012]) m.box('holz', x, x + 0.08, 0, 0.93, z, z + 0.011, '#7a5230', 0.002); }
    m.box(neon, x0 + 0.001, x1 - 0.001, 0.955, 0.985, z0 + 0.001, z1 - 0.001, '#ffffff', 0);
    for (const [d, z] of [['+z', z1 + 0.02], ['-z', z0 - 0.02]]) m.glow(d, 0, 0.95, z, 4.2, 0.9, new THREE.Color(no % 2 ? CYAN : ORANGE).multiplyScalar(0.2));
  },
  palette(m, [q], rnd) {
    const [x0, x1, , y1, z0, z1] = dims(q);
    m.box('holz', x0 + 0.03, x1 - 0.03, 0.02, y1 - 0.02, z0 + 0.03, z1 - 0.03, '#2c1d12', 0);
    for (let y = 0; y < y1 - 0.1; y += 0.175) {
      for (const [z, w] of [[z0, 0.12], [-0.06, 0.12], [z1 - 0.12, 0.12]]) m.box('holz', x0 + 0.003, x1 - 0.003, y, y + 0.115, z, z + w, '#a87844', 0.005);
      for (let i = 0; i < 6; i++) { const w = (z1 - z0) / 6; m.box('holz', x0, x1, y + 0.115, y + 0.175, z0 + i * w + 0.004, z0 + (i + 1) * w - 0.004, pick(rnd, ['#d8ab76', '#c39058', '#e2ba86']), 0.005); }
    }
  },
};
// Bauform -> [Baumeister, Name für loadModel]
const PLAN = { kartonM: ['karton', 'karton'], kartonS: ['karton', 'karton'], sessel: ['sofa', 'sessel'], couchtisch: ['tisch', 'tisch'], waschturm: ['waschmaschine', 'waschturm'], mauerHalb: ['mauer', 'mauer'], stufe: ['palette', 'palette'], stufe2: ['palette', 'palette'] };

const STROKES = { // Leuchtschrift: Linienzüge je Buchstabe
  K: [[[0, 0], [0, 1]], [[0.56, 1], [0.05, 0.5], [0.56, 0]]], E: [[[0.5, 1], [0, 1], [0, 0], [0.5, 0]], [[0.02, 0.5], [0.42, 0.5]]], L: [[[0, 1], [0, 0], [0.48, 0]]],
  R: [[[0, 0], [0, 1], [0.38, 1], [0.52, 0.88], [0.52, 0.62], [0.38, 0.5], [0.02, 0.5]], [[0.26, 0.48], [0.55, 0]]], I: [[[0.1, 0], [0.1, 1]]],
  N: [[[0, 0], [0, 1], [0.52, 0], [0.52, 1]]], D: [[[0, 0], [0, 1], [0.32, 1], [0.54, 0.76], [0.54, 0.24], [0.32, 0], [0, 0]]],
};

// ---- Hülle: Boden, Wände, Decke mit weichem Schatten in den Ecken ----
const RUGS = [[-10.8, -7.4, 4, 7], [-1.8, 1.8, -8.4, -6.2], [-1.4, 2, 6.2, 8.2]]; // liegen in Bodenhöhe, der Boden ist dort ausgespart
function shell(m, arena) {
  const { half: { x: X, z: Z }, height: H, boxes } = arena, S = 0.2, P = new Map();
  const near = (x, z) => { let d = Math.min(X - Math.abs(x), Z - Math.abs(z)); for (const q of boxes) if (q.min[1] < 0.2) d = Math.min(d, Math.hypot(Math.max(q.min[0] - x, 0, x - q.max[0]), Math.max(q.min[2] - z, 0, z - q.max[2]))); return 1 - 0.62 * Math.exp(-d / 0.24); };
  const list = mat => { let p = m.parts.get(mat); if (!p) m.parts.set(mat, p = { pos: [], nor: [], uv: [], col: [], idx: [] }); return p; };
  const nx = Math.round(2 * X / S), nz = Math.round(2 * Z / S), shade = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) shade[j * (nx + 1) + i] = near(-X + i * S, -Z + j * S);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = -X + (i + 0.5) * S, z = -Z + (j + 0.5) * S, rug = RUGS.find(r => x > r[0] && x < r[1] && z > r[2] && z < r[3]), p = list(rug ? 'teppich' : 'beton');
    const at = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => {
      const k = (j + b) * (nx + 1) + i + a, wx = -X + (i + a) * S, wz = -Z + (j + b) * S, id = (rug ? 'r' + RUGS.indexOf(rug) : 'b') + k;
      if (!P.has(id)) { tint.setScalar(shade[k] * (rug ? 1.2 : 0.68)); P.set(id, m.vert(p, wx, 0, wz, 0, 1, 0, rug ? (wx - rug[0]) / (rug[1] - rug[0]) : wx, rug ? (wz - rug[2]) / (rug[3] - rug[2]) : wz)); }
      return P.get(id);
    });
    p.idx.push(at[0], at[2], at[1], at[0], at[3], at[2]);
  }
  // Wände: unten Ölsockel mit Farbstreifen, oben Ziegel (Nord/Süd) oder Putz (Ost/West)
  const wall = (mat, len, place, n, paint) => {
    const p = list(mat), rows = [[0, 0.25], [0.25, 0.7], [0.7, 1.2], [1.2, 1.28], [1.28, 2.2], [2.2, 3.4], [3.4, 4.2], [4.2, H]], cols = Math.round(len / 0.5);
    for (const [y0, y1] of rows) for (let i = 0; i < cols; i++) {
      const q = [[i, y0], [i + 1, y0], [i + 1, y1], [i, y1]].map(([c, y]) => {
        const u = c * 0.5, edge = Math.min(u, len - u), dark = (1 - 0.5 * Math.exp(-edge / 0.3)) * (1 - 0.5 * Math.exp(-y / 0.25)) * (1 - 0.45 * Math.exp(-(H - y) / 0.4));
        tint.set(y1 <= 1.2 ? paint[0] : y1 <= 1.28 ? paint[1] : paint[2]).multiplyScalar(dark);
        return m.vert(p, ...place(u, y), ...n, u, y);
      });
      p.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  };
  wall('ziegel', 2 * X, (u, y) => [-X + u, y, -Z], [0, 0, 1], ['#8fa3a6', '#ff9a4a', '#ffffff']);
  wall('ziegel', 2 * X, (u, y) => [X - u, y, Z], [0, 0, -1], ['#8fa3a6', '#58d8a0', '#ffffff']);
  wall('putz', 2 * Z, (u, y) => [X, y, -Z + u], [-1, 0, 0], ['#5f8f8c', '#ff9a4a', '#dcd6c8']);
  wall('putz', 2 * Z, (u, y) => [-X, y, Z - u], [1, 0, 0], ['#a8623e', '#58d8e8', '#dcd6c8']);
  const c = list('sichtbeton'); tint.set('#7d7a76');
  const q = [[-X, -Z], [X, -Z], [X, Z], [-X, Z]].map(([x, z]) => m.vert(c, x, H, z, 0, -1, 0, x, z)); c.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
}
function ramps(m, arena) {
  arena.ramps.forEach((r, no) => {
    const s = (r.to - r.from) / (r.max[0] - r.min[0]), l = Math.hypot(1, s), [x0, z0] = r.min, [x1, z1] = r.max, n = 5, w = (z1 - z0) / n, mid = (z0 + z1) / 2;
    m.warp = (x, y, z, a, b, c) => { const h = r.from + s * (x - r.min[0]); return [x, Math.max(0, y + h), z, (a - s * b) / l, (b + s * a) / l, c]; };
    for (let i = 0; i < n; i++) m.box('holz', x0, x1, -0.045, 0, z0 + i * w + 0.003, z0 + (i + 1) * w - 0.003, ['#d8ab76', '#c39058', '#e2ba86'][i % 3], 0.004);
    for (let k = 1; k < 9; k++) { const x = x0 + k * (x1 - x0) / 9; m.box('gummi', x - 0.025, x + 0.025, -0.01, 0.003, z0 + 0.12, z1 - 0.12, k % 2 ? '#e0a51a' : '#888888', 0); } // Rutschstreifen
    for (const z of [z0 + 0.001, z1 - 0.013]) m.box(NEON[no], x0, x1, -0.075, -0.05, z, z + 0.012, '#ffffff', 0);
    m.warp = null;
    // Seiten: massive Bretterwange
    const p = (m.box('holz', x0, x0 + 0.01, 0, 0.01, mid, mid + 0.01), m.parts.get('holz')); tint.set('#8a5f38');
    for (const [z, d] of [[z1 - 0.004, 1], [z0 + 0.004, -1]]) { const q = [[x0, 0], [x1, 0], [x1, Math.max(0, r.to - 0.01)], [x0, Math.max(0, r.from - 0.01)]].map(([x, y]) => m.vert(p, x, y, z, 0, 0, d, x, y)); d > 0 ? p.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]) : p.idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
  });
}
// ---- Wandschmuck und alles oberhalb von 3 m ----
function decor(m, arena) {
  const { x: X, z: Z } = arena.half, dim = (c, k) => new THREE.Color(c).multiplyScalar(k);
  // Leuchtschrift an der Nordwand
  let x = -4.62;
  [...'KELLERKINDER'].forEach((ch, i) => {
    const mat = i < 6 ? 'neonorange' : 'neoncyan', y = 3.2, h = 0.92;
    for (const line of STROKES[ch]) m.tube(i === 7 ? 'flacker' : mat, line.map(([u, v]) => [x + u * 0.95, y + v * h, -Z + 0.09]), 0.027, '#ffffff', 7, true);
    m.box('metall', x + 0.02, x + 0.05, y + h * 0.5, y + h * 0.5 + 0.03, -Z, -Z + 0.08, '#777777', 0);
    x += ch === 'I' ? 0.42 : 0.8;
  });
  m.box('metall', -4.75, 4.5, 3.08, 3.12, -Z, -Z + 0.05, '#555b62'); m.box('metall', -4.75, 4.5, 4.2, 4.24, -Z, -Z + 0.05, '#555b62');
  m.glow('+z', -2.4, 3.65, -Z + 0.03, 7.5, 3.6, dim(ORANGE, 0.75)); m.glow('+z', 2.3, 3.65, -Z + 0.03, 7, 3.6, dim(CYAN, 0.55));
  // Poster, Dartscheibe, Fernseher, Lochwand, Tür
  const N = -Z + 0.002, Q = Z - 0.002, W = -X + 0.002, E = X - 0.002;
  m.sign('schild', 'lan', '+z', -11.6, 1.75, N, 0.85); m.sign('schild', 'wlan', '+z', -3.4, 1.8, N, 0.8); m.sign('schild', 'regeln', '+z', 3.6, 1.75, N, 0.85); m.sign('schild', 'dart', '+z', 0.4, 1.75, N, 0.72); m.sign('schild', 'chaos', '+z', 10.4, 1.75, N, 0.9);
  m.sign('schirm', 'tv', '-z', -9.2, 1.35, Q, 1.9); m.box('kunststoff', -10.2, -8.2, 0.74, 0.775, Z - 0.004, Z, '#26262c', 0); m.box('kunststoff', -10.2, -8.2, 1.925, 1.96, Z - 0.004, Z, '#26262c', 0); m.glow('-z', -9.2, 1.4, Z - 0.05, 4, 3, dim('#2a9aa0', 0.35));
  m.sign('schild', 'lan', '-z', -4.6, 1.75, Q, 0.85); m.sign('schild', 'dart', '-z', -1.2, 1.75, Q, 0.72); m.sign('schild', 'wlan', '-z', 4, 1.75, Q, 0.85); m.sign('schild', 'chaos', '-z', 6.6, 1.75, Q, 0.85); m.sign('schild', 'regeln', '-z', 11.6, 1.7, Q, 0.85);
  m.sign('schild', 'lochwand', '-x', E, 1.72, 0, 2.3); m.sign('schild', 'tuer', '-x', E, 1.06, -5.6, 1.06); m.sign('schirm', 'exit', '-x', E, 2.36, -5.6, 0.62); m.glow('-x', X - 0.04, 2.36, -5.6, 1.9, 1.3, dim(GREEN, 0.3)); m.sign('schild', 'chaos', '-x', E, 1.75, 4.4, 0.95);
  m.sign('schild', 'tuer', '+x', W, 1.06, 5, 1.06); m.sign('schirm', 'exit', '+x', W, 2.36, 5, 0.62); m.glow('+x', -X + 0.04, 2.36, 5, 1.9, 1.3, dim(GREEN, 0.3)); m.sign('schild', 'lan', '+x', W, 1.75, -5.2, 0.95); m.sign('schild', 'punkt', '+x', W, 1.24, -2.4, 0.9, 0.14); m.sign('schild', 'regeln', '+x', W, 1.75, 2.6, 0.85);
  // Kellerfenster mit Mondlicht
  for (const [d, wx, wz] of [['+x', -X, -6.4], ['+x', -X, 0], ['+x', -X, 6.4], ['-x', X, -2.6], ['-x', X, 3], ['-x', X, 7.4]]) {
    const s = d === '+x' ? 1 : -1, a = wx + s * 0.05; m.sign('schirm', 'fenster', d, wx + s * 0.02, 3.62, wz, 1.5, 0.8);
    for (const y of [3.16, 4.03]) m.box('sichtbeton', Math.min(wx, a), Math.max(wx, a), y, y + 0.08, wz - 0.85, wz + 0.85, '#c8c4bc', 0.01); for (const z of [wz - 0.84, wz + 0.76]) m.box('sichtbeton', Math.min(wx, a), Math.max(wx, a), 3.2, 4.06, z, z + 0.08, '#c8c4bc', 0.01);
    m.glow(d, wx + s * 0.08, 3.5, wz, 3.6, 2.6, dim('#4a80d8', 0.4));
  }
  // Leuchtlinien rundum in 3 m Höhe
  for (const [mat, a, b, c, d, dir, gx, gz, w, col] of [['neongruen', -12.9, -5.6, Z - 0.03, Z, '-z', -9.2, Z - 0.05, 8.4, GREEN], ['neonorange', 5.2, 12.9, Z - 0.03, Z, '-z', 9, Z - 0.05, 8.8, ORANGE], ['neoncyan', 6.2, 13, -Z, -Z + 0.03, '+z', 9.6, -Z + 0.05, 8, CYAN], ['neongruen', -13, -6, -Z, -Z + 0.03, '+z', -9.5, -Z + 0.05, 8, GREEN]]) { m.box(mat, a, b, 3.02, 3.05, c, d, '#ffffff', 0); m.glow(dir, gx, 3.03, gz, w, 1.5, dim(col, 0.45)); }
  // Unterzüge, Lüftungsschacht, Rohre
  for (const bx of [-10.2, -3.4, 3.4, 10.2]) m.box('sichtbeton', bx - 0.17, bx + 0.17, 4.3, 4.6, -Z, Z, '#97938c', 0.015);
  m.box('metall', -X, X, 3.72, 4.22, 4.2, 4.85, '#c4cad0', 0.02); for (let i = -13; i < 14; i += 1.6) m.box('metall', i, i + 0.05, 3.7, 4.24, 4.18, 4.87, '#8f969d', 0.005);
  for (const i of [-8.2, -1, 6.2]) { m.sign('schild', 'gitter', '-z', i, 3.97, 4.198, 0.8, 0.34); m.sign('schild', 'gitter', '+z', i, 3.97, 4.852, 0.8, 0.34); }
  for (const i of [-11, -5.5, 1, 5.4, 11.6]) for (const z of [4.24, 4.8]) m.box('metall', i, i + 0.02, 4.2, 4.6, z, z + 0.02, '#777777', 0);
  for (const [z, y, r, c] of [[-4.5, 4.02, 0.075, '#c8553a'], [-4.72, 4.02, 0.055, '#c9ced4'], [-4.28, 4.05, 0.04, '#4a90b8']]) { m.tube('lack', [[-X, y, z], [X, y, z]], r, c, 10); for (let i = -13.4; i < 14; i += 2.6) m.tube('metall', [[i, y, z], [i + 0.06, y, z]], r + 0.014, '#888888', 10, true); }
  for (const [px, pz, c] of [[-X + 0.12, -8.6, '#c8553a'], [X - 0.12, 9.2, '#4a90b8']]) m.tube('lack', [[px, 3.05, pz], [px, 4.6, pz]], 0.06, c, 10, true);
  // Deckenleuchten: Wannen mit Röhre
  for (const [lx, lz] of [[-7, -1.2], [0, 0], [7, 1.2], [-8.6, 7.6], [8.6, -7.6], [0.6, -7.4], [-0.6, 7.4]]) {
    m.box('lack', lx - 0.75, lx + 0.75, 3.62, 3.7, lz - 0.13, lz + 0.13, '#7a8086', 0.02); m.box('licht', lx - 0.7, lx + 0.7, 3.585, 3.625, lz - 0.07, lz + 0.07, '#ffffff', 0.01);
    for (const s of [-0.6, 0.6]) m.tube('gummi', [[lx + s, 3.7, lz], [lx + s, 4.6, lz]], 0.008, '#777777', 4); m.glow('-y', lx, 3.57, lz, 3.4, 2, dim('#ffe0b0', 0.45));
  }
}
// ---- Lichterketten: durchhängende Kabel und Birnen ----
function chains(m) {
  const spots = [], C = ['#ffb35a', '#ff7a1a', '#3dff6a', '#1ee0ff', '#ffd27a'];
  const hang = [[[-3.4, 3.5, -2.2], [3.4, 3.5, -2.2]], [[-3.4, 3.5, 2.2], [3.4, 3.5, 2.2]], [[-3.4, 3.5, -2.2], [-14, 3.9, -3.4]], [[3.4, 3.5, 2.2], [14, 3.9, 0.4]], [[-3.4, 3.5, 2.2], [-10.4, 3.95, 10]], [[3.4, 3.5, -2.2], [10.4, 3.95, -10]], [[-3.4, 3.5, -2.2], [-3.4, 3.5, 2.2]], [[3.4, 3.5, -2.2], [3.4, 3.5, 2.2]], [[3.4, 3.5, 2.2], [4.4, 3.95, 10]], [[-3.4, 3.5, -2.2], [-6.6, 3.95, -10]]];
  for (const [a, b] of hang) {
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]), sag = Math.min(0.4, 0.05 * len), n = Math.round(len / 0.42), pts = [];
    for (let i = 0; i <= n; i++) { const k = i / n, p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k]; pts.push(p); if (i && i < n) { spots.push([p[0], p[1] - 0.075, p[2], C[spots.length % C.length]]); m.tube('gummi', [[p[0], p[1], p[2]], [p[0], p[1] - 0.05, p[2]]], 0.014, '#666666', 5); } }
    m.tube('gummi', pts, 0.009, '#555555', 4);
  }
  return spots;
}

export async function createStage(app) {
  const { scene, renderer, arena, calm } = app, root = new THREE.Group(), own = [], models = [];
  root.name = 'kulisse';
  const keep = o => (own.push(o), o);

  // ---- Möbel bauen oder laden, je Stoff einsammeln ----
  const all = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3(), hold = new THREE.Group();
  const collect = (mat, geo, matrix) => {
    let p = all.get(mat); if (!p) all.set(mat, p = { pos: [], nor: [], uv: [], col: [], idx: [] });
    const { position: P, normal: N, uv: U, color: C } = geo.attributes, base = p.pos.length / 3, soft = !/neon|schein|schirm|licht/.test(mat);
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(matrix); const y = v.y; p.pos.push(v.x, y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); p.nor.push(v.x, v.y, v.z);
      const k = soft && v.y < 0.5 ? 0.5 + 0.5 * smooth(-0.05, 0.75, y) : 1; // zum Boden hin dunkler
      p.uv.push(U.getX(i), U.getY(i)); p.col.push(C.getX(i) * k, C.getY(i) * k, C.getZ(i) * k);
    }
    for (const i of geo.index.array) p.idx.push(base + i);
  };
  const built = await Promise.all(arena.props.map(prop => {
    const [maker, name] = PLAN[prop.name] ?? [prop.name, prop.name], form = FORMS[prop.name], rnd = zufall(prop.no * 7919 + 13);
    const size = [0, 1, 2].map(i => Math.max(...form.map(q => q.max[i])) - Math.min(...form.map(q => q.min[i])));
    return loadModel(name, () => { const m = kit(rnd); BUILD[maker](m, form, rnd, prop.no); return m.group(); }, size);
  }));
  built.forEach((obj, i) => {
    const { pos, turn } = arena.props[i];
    hold.position.set(...pos); hold.rotation.y = turn * Math.PI / 2; hold.updateMatrixWorld(true);
    if (obj.userData.file) { obj.position.set(...pos); obj.rotation.y = turn * Math.PI / 2; root.add(obj); models.push(obj); return; } // eigene .glb bleibt ganz
    obj.children.forEach(o => { collect(o.name, o.geometry, hold.matrixWorld); o.geometry.dispose(); });
  });
  const world = kit(zufall(4711));
  ramps(world, arena); decor(world, arena);
  const spots = chains(world);
  for (const [mat, p] of world.parts) { let q = all.get(mat); if (!q) all.set(mat, q = { pos: [], nor: [], uv: [], col: [], idx: [] }); const base = q.pos.length / 3; for (const k of ['pos', 'nor', 'uv', 'col']) for (const n of p[k]) q[k].push(n); for (const n of p.idx) q.idx.push(base + n); }
  const hull = kit(zufall(1)); shell(hull, arena);

  let flick = null;
  const add = (mat, p) => {
    const src = stoff(mat === 'flacker' ? 'neoncyan' : mat), mt = keep(src.clone()), o = new THREE.Mesh(keep(shape(p)), mt);
    mt.vertexColors = !/^neon|^flacker|^licht|^schirm/.test(mat); mt.name = mat;
    if (mat === 'flacker') flick = mt;
    if (mat === 'schild') o.renderOrder = -2; // unter den Klecksen
    o.receiveShadow = !/neon|schein|schirm|licht|flacker/.test(mat);
    o.name = 'keller-' + mat; o.matrixAutoUpdate = false;
    root.add(o);
  };
  for (const [mat, p] of all) add(mat, p);
  for (const [mat, p] of hull.parts) add(mat, p);

  // ---- Schatten: ein unsichtbarer Körper aus allen Kisten wirft sie, das kostet nur einen Zeichenaufruf ----
  const dummy = kit(zufall(2));
  for (const q of arena.boxes) dummy.box('beton', q.min[0] + 0.01, q.max[0] - 0.01, q.min[1], q.max[1] - 0.01, q.min[2] + 0.01, q.max[2] - 0.01, '#ffffff', 0);
  for (const r of arena.ramps) { dummy.warp = (x, y, z, ...n) => [x, y > 0 ? Math.max(0.001, rampHeight(r, x, z) - 0.02) : 0, z, ...n]; dummy.box('beton', r.min[0], r.max[0], 0, 1, r.min[1], r.max[1], '#ffffff', 0); }
  const caster = new THREE.Mesh(keep(shape(dummy.parts.get('beton'))), keep(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })));
  caster.castShadow = true; caster.name = 'keller-schatten'; root.add(caster);

  // ---- Birnen: eine Instanzliste, dazu weiche Scheine ----
  const bulbs = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(0.042, 1)), keep(new THREE.MeshBasicMaterial({ toneMapped: false })), spots.length), mx = new THREE.Matrix4(), c = new THREE.Color();
  const base = new Float32Array(spots.length * 3), halo = new Float32Array(spots.length * 3), at = new Float32Array(spots.length * 3);
  spots.forEach(([x, y, z, col], i) => { bulbs.setMatrixAt(i, mx.makeScale(1, 1.3, 1).setPosition(x, y, z)); c.set(col); base.set([c.r, c.g, c.b], i * 3); at.set([x, y, z], i * 3); bulbs.setColorAt(i, c); });
  bulbs.frustumCulled = false; root.add(bulbs);
  const hg = keep(new THREE.BufferGeometry()); hg.setAttribute('position', new THREE.BufferAttribute(at, 3)); hg.setAttribute('color', new THREE.BufferAttribute(halo, 3));
  const halos = new THREE.Points(hg, keep(new THREE.PointsMaterial({ map: stoff('schein').map, size: 0.75, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false })));
  root.add(halos);
  let time = 0, wait = 0;
  function twinkle() {
    for (let i = 0; i < spots.length; i++) {
      const s = i * 2.399, k = calm ? 0.9 : 0.8 + 0.14 * Math.sin(time * 2.1 + s) + (Math.sin(time * 0.7 + s * 5) > 0.985 ? -0.5 : 0);
      for (let j = 0; j < 3; j++) { const b = base[i * 3 + j]; bulbs.instanceColor.array[i * 3 + j] = (b * 0.55 + 0.45) * k * 1.15; halo[i * 3 + j] = b * k * 0.42; }
    }
    bulbs.instanceColor.needsUpdate = true; hg.attributes.color.needsUpdate = true;
  }
  twinkle();

  // ---- Licht: Grundlicht, ein Schattenlicht, fünf farbige Lampen ----
  root.add(new THREE.HemisphereLight('#c9d4ea', '#7a6656', 1.35));
  const fill = new THREE.DirectionalLight('#a9c4ff', 0.7); fill.position.set(-9, 7, -7); root.add(fill); // Gegenlicht ohne Schatten, damit Rückseiten lesbar bleiben
  const sun = new THREE.DirectionalLight('#ffe6c8', 2.5), small = matchMedia('(pointer:coarse)').matches;
  sun.position.set(11, 16, 7.5); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 2, far: 36 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
  root.add(sun, sun.target);
  const lamps = arena.lights.map(l => { const p = new THREE.PointLight(l.color, l.power, l.far, 1.8); p.position.set(...l.pos); root.add(p); return p; });

  // ---- Umgebung: kleiner Leuchtraum, damit Metall und Lack etwas zu spiegeln haben ----
  const room = new THREE.Scene(), cube = new THREE.BoxGeometry(1, 1, 1), mats = [], old = { env: scene.environment, power: scene.environmentIntensity, bg: scene.background, fog: scene.fog, auto: renderer.shadowMap.autoUpdate };
  const slab = (col, k, x, y, z, w, h, d, side = THREE.FrontSide) => { const mt = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side }), o = new THREE.Mesh(cube, mt); mats.push(mt); o.position.set(x, y, z); o.scale.set(w, h, d); room.add(o); };
  slab('#5a5660', 0.55, 0, 2, 0, 20, 9, 16, THREE.BackSide); slab('#ffe6c4', 7, 0, 5.6, 0, 5, 0.2, 1.4); slab('#ffe6c4', 5, -5, 5.6, 3, 3, 0.2, 1); slab(ORANGE, 5, -3, 3, -7.6, 7, 0.8, 0.2); slab(CYAN, 5, 9.4, 3, 0, 0.2, 0.8, 8); slab(GREEN, 4, -9.4, 3, 1, 0.2, 0.7, 7);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(room, 0.03);
  pm.dispose(); cube.dispose(); mats.forEach(mt => mt.dispose());
  scene.environment = env.texture; scene.environmentIntensity = 0.55;
  scene.background = new THREE.Color('#0d0f16'); scene.fog = new THREE.FogExp2('#161a26', 0.016);
  scene.add(root);

  // Schattenkarte nur jedes zweite Bild: Figuren werfen Schatten, die Rechenzeit halbiert sich
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  let odd = false;
  return {
    root, lamps,
    update(dt) {
      if (odd = !odd) renderer.shadowMap.needsUpdate = true;
      time += dt;
      if (calm || (wait += dt) < 0.066) return;
      wait = 0; twinkle();
      const n = Math.sin(time * 1.7) + Math.sin(time * 4.3); // Wackelkontakt im I
      if (flick) flick.emissiveIntensity = n > 1.55 ? (Math.sin(time * 61) > 0 ? 0.4 : 1.7) : 1.7;
    },
    dispose() {
      root.removeFromParent();
      models.forEach(disposeModel);
      for (const o of own) o.dispose();
      bulbs.dispose(); sun.shadow.dispose(); sun.dispose(); env.dispose();
      scene.environment = old.env; scene.environmentIntensity = old.power; scene.background = old.bg; scene.fog = old.fog; renderer.shadowMap.autoUpdate = old.auto;
      freeStoffe();
    },
  };
}
