// Keller-Verräter: Dunkel außerhalb der Sicht. Strahlen gegen blind(), weicher Rand, getroffene Wände und Möbel bleiben ganz zu sehen. Vertrag: docs/verrat.md
import { R, naeher } from './basis.js';
import { W, H, MOEBEL, KACHEL, TUEREN, blind, tuerBei } from './karte.js';

const STRAHLEN = 720, FEIN = 12;      // Bildpunkte je Einheit im groben Lichtbild
const DUNKEL = 'rgb(5,13,16)';
const COS = new Float32Array(STRAHLEN), SIN = new Float32Array(STRAHLEN);
for (let i = 0; i < STRAHLEN; i++) { COS[i] = Math.cos(i / STRAHLEN * Math.PI * 2); SIN[i] = Math.sin(i / STRAHLEN * Math.PI * 2); }
// Flächen, die als Ganzes aufleuchten: erst die Möbel, dann die Türen, dann jede Wandkachel für sich
const GRUPPE = new Int32Array(W * H);
for (let i = 0; i < W * H; i++) GRUPPE[i] = i;
const FLAECHEN = new Map();
for (const m of MOEBEL) if (m.hoch) { const g = m.y * W + m.x; FLAECHEN.set(g, m); for (let y = m.y; y < m.y + m.h; y++) for (let x = m.x; x < m.x + m.w; x++) GRUPPE[y * W + x] = g; }
for (const t of TUEREN) { const g = t.y * W + t.x; FLAECHEN.set(g, t); for (let y = t.y; y < t.y + t.h; y++) for (let x = t.x; x < t.x + t.w; x++) GRUPPE[y * W + x] = g; }
const fels = (x, y) => x < 0 || y < 0 || x >= W || y >= H || KACHEL[y * W + x] === 0;

export function createLicht(app) {
  const { game } = app;
  const a = document.createElement('canvas'), b = document.createElement('canvas'), ca = a.getContext('2d'), cb = b.getContext('2d');
  const px = new Float32Array(STRAHLEN), py = new Float32Array(STRAHLEN);
  const hell = new Float32Array(W * H), treffer = new Uint8Array(W * H), aktiv = new Set();
  let an = 0, weite = R.sicht, schwarz = 0.84, nacht = 0;       // an: 0 alles hell, 1 Dunkel voll da
  let kern = null;                                             // vorgezeichneter Lichtkreis
  {
    kern = document.createElement('canvas'); kern.width = kern.height = 256;
    const k = kern.getContext('2d'), g = k.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [s, v] of [[0, 1], [0.62, 1], [0.76, 0.9], [0.87, 0.6], [0.95, 0.2], [1, 0]]) g.addColorStop(s, `rgba(0,0,0,${v})`);
    k.fillStyle = g; k.fillRect(0, 0, 256, 256);
  }
  const ohne = () => { const m = game.leute.get(game.nr); return !m || game.watch || !m.lebt || m.geist || game.phase === 'lobby' || game.phase === 'ende'; };
  const soll = () => game.ich?.rolle === 'verraeter' ? R.sichtVerraeter : game.sab?.art === 'strom' ? R.sichtDunkel : R.sicht;

  // Von Kachel zu Kachel bis zur ersten, die nicht durchsichtig ist
  function strahl(i, x, y, max) {
    const dx = COS[i], dy = SIN[i], sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1;
    const ex = Math.abs(dx) < 1e-6 ? 1e9 : Math.abs(1 / dx), ey = Math.abs(dy) < 1e-6 ? 1e9 : Math.abs(1 / dy);
    let a = Math.floor(x), b = Math.floor(y), t = 0;
    let nx = (dx < 0 ? x - a : a + 1 - x) * ex, ny = (dy < 0 ? y - b : b + 1 - y) * ey;
    while (t < max) {
      if (nx < ny) { t = nx; nx += ex; a += sx; } else { t = ny; ny += ey; b += sy; }
      if (t >= max) break;
      if (blind(a, b, game.zu)) {
        if (a >= 0 && b >= 0 && a < W && b < H) treffer[GRUPPE[b * W + a]] = 1;
        break;
      }
    }
    t = Math.min(t, max);
    px[i] = x + dx * t; py[i] = y + dy * t;
  }
  function wurf(x, y, max) {
    treffer.fill(0);
    for (let i = 0; i < STRAHLEN; i++) strahl(i, x, y, max);
    // Innere Ecken trifft kein Strahl: Fels zwischen zwei beleuchteten Nachbarn gehört dazu
    const x0 = Math.max(1, Math.floor(x - max)), x1 = Math.min(W - 2, Math.ceil(x + max)), y0 = Math.max(1, Math.floor(y - max)), y1 = Math.min(H - 2, Math.ceil(y + max));
    for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) {
      const k = b * W + a;
      if (!treffer[k] && fels(a, b) && ((treffer[k - 1] === 1 || treffer[k + 1] === 1) && (treffer[k - W] === 1 || treffer[k + W] === 1)) && (!fels(a - 1, b - 1) || !fels(a + 1, b - 1) || !fels(a - 1, b + 1) || !fels(a + 1, b + 1))) treffer[k] = 2;
    }
    for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) if (treffer[b * W + a]) aktiv.add(b * W + a);
  }

  return {
    // Ist diese Stelle für die eigene Figur gerade zu sehen? Kulisse und andere nutzen das.
    get an() { return an > 0.5; },
    get weite() { return weite; },
    draw(c, dt) {
      const m = game.leute.get(game.nr), aus = ohne();
      an = naeher(an, aus ? 0 : 1, 5, dt);
      weite = naeher(weite, soll(), 4, dt);
      const strom = game.sab?.art === 'strom' && !aus;
      schwarz = naeher(schwarz, strom ? 0.95 : 0.84, 4, dt);
      nacht = naeher(nacht, strom ? 0.34 : 0, 5, dt);
      if (an < 0.01 || !m) return;
      const s = app.buehne.sicht;
      // Raster an der Welt ausgerichtet, damit der Rand beim Laufen nicht flimmert
      const x0 = Math.floor(s[0] * 2) / 2 - 0.5, y0 = Math.floor(s[1] * 2) / 2 - 0.5, bw = Math.ceil((s[2] - x0) * 2) / 2 + 0.5, bh = Math.ceil((s[3] - y0) * 2) / 2 + 0.5;
      const aw = Math.ceil(bw * FEIN / 2) * 2, ah = Math.ceil(bh * FEIN / 2) * 2;
      if (a.width < aw || a.height < ah) { a.width = Math.max(a.width, aw + 24); a.height = Math.max(a.height, ah + 24); b.width = a.width / 2; b.height = a.height / 2; }
      const max = weite + 0.5;
      wurf(m.x, m.y, max);
      ca.setTransform(1, 0, 0, 1, 0, 0);
      ca.globalCompositeOperation = 'copy'; ca.globalAlpha = 1;
      // Lichtkreis, dann alles wegschneiden, was nicht in der Sicht liegt, dann die getroffenen Flächen dazu
      ca.fillStyle = '#000';
      ca.setTransform(FEIN, 0, 0, FEIN, -x0 * FEIN, -y0 * FEIN);
      ca.beginPath();
      ca.moveTo(px[0], py[0]);
      for (let i = 1; i < STRAHLEN; i++) ca.lineTo(px[i], py[i]);
      ca.closePath(); ca.fill();
      ca.globalCompositeOperation = 'source-over';
      for (const k of aktiv) {
        const v = hell[k] = naeher(hell[k], treffer[k] ? 1 : 0, treffer[k] ? 14 : 9, dt);
        if (v < 0.02 && !treffer[k]) { hell[k] = 0; aktiv.delete(k); continue; }
        const f = FLAECHEN.get(k);
        ca.globalAlpha = v;
        if (f) ca.fillRect(f.x - 0.06, f.y - (f.hoch ? 0.45 : 0.1), f.w + 0.12, f.h + (f.hoch ? 0.55 : 0.2));
        else ca.fillRect(k % W - 0.02, (k / W | 0) - 0.02, 1.04, 1.04);
      }
      ca.globalAlpha = 1;
      ca.globalCompositeOperation = 'destination-in';
      ca.drawImage(kern, m.x - max, m.y - max, max * 2, max * 2);
      // Umkehren: Dunkel überall, wo kein Licht ist
      ca.globalCompositeOperation = 'source-out';
      ca.fillStyle = DUNKEL;
      ca.fillRect(x0, y0, a.width / FEIN, a.height / FEIN);
      cb.globalCompositeOperation = 'copy';
      cb.imageSmoothingQuality = 'low';
      cb.drawImage(a, 0, 0, b.width, b.height);
      if (nacht > 0.01) { c.globalAlpha = nacht * an; c.fillStyle = '#071c2c'; c.fillRect(s[0], s[1], s[2] - s[0], s[3] - s[1]); }
      c.globalAlpha = schwarz * an;
      c.imageSmoothingEnabled = true;
      c.drawImage(b, 0, 0, aw / 2, ah / 2, x0, y0, aw / FEIN, ah / FEIN);
      c.globalAlpha = 1;
    },
    dispose() { a.width = b.width = kern.width = 0; },
  };
}
