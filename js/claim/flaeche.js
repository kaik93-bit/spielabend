// Keller-Claim: macht aus dem Gitter glatte Umrisse. Vertrag: docs/claim.md
// Jeder Umriss läuft die Zellkanten ab, nimmt die Kantenmitten und glättet sie entlang des Umrisses. Das hängt nur von der
// Umgebung ab: Beide Seiten einer gemeinsamen Grenze bekommen dieselbe Linie, und ferne Änderungen lassen sie in Ruhe.
import { R, N, ARENA } from './basis.js';

const HALB = N * R.zelle / 2, WEIT = 4;      // Halbbreite des gleitenden Mittels in Kanten
const NAHT = 0.05;                           // so weit überlappen sich Nachbarn
const FEIN = 0.008 ** 2;                     // erlaubte Abweichung beim Ausdünnen, zum Quadrat
const ZEIT = 2;                              // ms je Bild
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; // rechts, unten, links, oben; das Innere liegt immer rechts der Laufrichtung

let ax = new Float64Array(8192), ay = new Float64Array(8192), bx = new Float64Array(8192), by = new Float64Array(8192), cx = new Float64Array(8192), cy = new Float64Array(8192);
const besucht = new Uint8Array(N * N);
function wachse() {
  const mehr = a => { const b = new Float64Array(a.length * 2); b.set(a); return b; };
  ax = mehr(ax); ay = mehr(ay); bx = mehr(bx); by = mehr(by); cx = mehr(cx); cy = mehr(cy);
}
// Gleitendes Mittel im Kreis herum
function mittel(von, nach, n, w) {
  const k = 1 / (2 * w + 1);
  let s = 0;
  for (let i = -w; i <= w; i++) s += von[(i + n) % n];
  for (let i = 0, vor = w + 1, weg = n - w; i < n; i++) {
    nach[i] = s * k;
    s += von[vor >= n ? vor - n : vor] - von[weg >= n ? weg - n : weg];
    vor++; weg++;
  }
}
// Zweimal mitteln und den Schwund herausrechnen (2S - SS), damit Kreise und schmale Streifen ihre Größe behalten
function glatt(p, q, r, n, w) {
  mittel(p, q, n, w); mittel(q, r, n, w);
  mittel(r, q, n, w); mittel(q, p, n, w);
  for (let i = 0; i < n; i++) p[i] = 2 * r[i] - p[i];
}
function schleife(pfad, n) {
  const w = Math.min(WEIT, Math.floor((n - 1) / 8));
  if (w > 0) { glatt(ax, bx, cx, n, w); glatt(ay, by, cy, n, w); }
  // Um eine halbe Haaresbreite nach außen (links der Laufrichtung), nie über den Rand der Arena
  for (let i = 0; i < n; i++) {
    const v = i ? i - 1 : n - 1, h = i + 1 < n ? i + 1 : 0, tx = ax[h] - ax[v], ty = ay[h] - ay[v], l = Math.hypot(tx, ty) || 1;
    let x = ax[i] + ty / l * NAHT, y = ay[i] - tx / l * NAHT;
    const weit = Math.sqrt(x * x + y * y), max = R.radius + NAHT;
    if (weit > max) { x *= max / weit; y *= max / weit; }
    bx[i] = x; by[i] = y;
  }
  // Ausdünnen: Punkte weglassen, solange alle übersprungenen nah an der Sehne liegen
  pfad.moveTo(bx[0], by[0]);
  for (let a = 0, i = 2; i <= n; i++) {
    const j = i < n ? i : 0, ex = bx[j] - bx[a], ey = by[j] - by[a], l2 = ex * ex + ey * ey;
    let gut = i - a <= 16;
    for (let k = a + 1; gut && k < i; k++) { const q = (bx[k] - bx[a]) * ey - (by[k] - by[a]) * ex; if (q * q > FEIN * l2) gut = false; }
    if (!gut) { a = i - 1; pfad.lineTo(bx[a], by[a]); }
  }
  pfad.closePath();
}
// Alle Umrisse von wert im Feld innerhalb der Box. Löcher laufen andersherum, evenodd und nonzero passen beide.
function umriss(feld, wert, x0, y0, x1, y1) {
  const pfad = new Path2D(), kasten = [Infinity, Infinity, -Infinity, -Infinity];
  for (let b = y0; b <= y1; b++) besucht.fill(0, b * N + x0, b * N + x1 + 1);
  for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) {
    const z = b * N + a;
    if (feld[z] !== wert || feld[z - N] === wert || besucht[z]) continue;
    let px = a, py = b, r = 0, n = 0; // Ecke und Richtung
    do {
      // Zelle rechts und links der Kante, die von der Ecke in Richtung r läuft
      const innen = r === 0 ? py * N + px : r === 1 ? py * N + px - 1 : r === 2 ? (py - 1) * N + px - 1 : (py - 1) * N + px;
      const aussen = r === 0 ? innen - N : r === 1 ? innen + 1 : r === 2 ? innen + N : innen - 1;
      if (r === 0) besucht[innen] = 1;
      let x = (px + DX[r] * 0.5) * R.zelle - HALB, y = (py + DY[r] * 0.5) * R.zelle - HALB;
      if (!ARENA[aussen]) { const k = R.radius / Math.sqrt(x * x + y * y); x *= k; y *= k; } // am Rand genau auf den Kreis
      if (n === ax.length) wachse();
      ax[n] = x; ay[n++] = y;
      if (x < kasten[0]) kasten[0] = x; if (x > kasten[2]) kasten[2] = x;
      if (y < kasten[1]) kasten[1] = y; if (y > kasten[3]) kasten[3] = y;
      px += DX[r]; py += DY[r];
      // Voraus: rechts nicht mehr eigen = rechts abbiegen, links auch eigen = links abbiegen
      const vr = innen + DX[r] + DY[r] * N, vl = aussen + DX[r] + DY[r] * N;
      if (feld[vr] !== wert) r = (r + 1) & 3; else if (feld[vl] === wert) r = (r + 3) & 3;
    } while (px !== a || py !== b || r !== 0);
    if (n > 6) schleife(pfad, n); // Krümel aus ein oder zwei Zellen zeigt niemand
  }
  if (kasten[0] > kasten[2]) return null;
  kasten[0] -= 0.4; kasten[1] -= 0.4; kasten[2] += 0.4; kasten[3] += 0.4;
  return { pfad, kasten };
}

export function createFlaechen(app) {
  const { bus } = app, LEER = [0, 0, 0, 0];
  const bild = new Uint8Array(N * N);       // Stand, zu dem die Umrisse gehören
  const maske = new Uint8Array(N * N);      // für pfadAus
  const fertig = new Map(), neu = new Map(); // nr -> { pfad, kasten }
  const offen = new Set(), boxen = new Map();
  let laeuft = false;                       // es gibt berechnete Umrisse, die noch nicht gezeigt werden

  const weite = (nr, z) => {
    const a = z % N, b = (z - a) / N, k = boxen.get(nr);
    if (!k) boxen.set(nr, [a, b, a, b]);
    else { if (a < k[0]) k[0] = a; if (b < k[1]) k[1] = b; if (a > k[2]) k[2] = a; if (b > k[3]) k[3] = b; }
  };
  function rechne(nr) {
    const k = boxen.get(nr);
    offen.delete(nr);
    neu.set(nr, k ? umriss(bild, nr, k[0], k[1], k[2], k[3]) : null);
    laeuft = true;
  }
  function zeige() { // alle auf einmal, sonst klaffen oder flackern gemeinsame Grenzen
    for (const [nr, f] of neu) { if (f) fertig.set(nr, f); else { fertig.delete(nr); boxen.delete(nr); } }
    neu.clear();
    laeuft = false;
  }
  function alles() {
    bild.set(app.game.gitter);
    fertig.clear(); neu.clear(); offen.clear(); boxen.clear();
    for (let z = 0; z < bild.length; z++) if (bild[z]) weite(bild[z], z);
    for (const nr of boxen.keys()) rechne(nr);
    zeige();
  }
  const weg = [
    bus.on('stand', alles),
    bus.on('land', e => {
      for (const z of e.neu) {
        const alt = bild[z];
        if (alt === e.nr) continue;
        if (alt) offen.add(alt);
        bild[z] = e.nr;
        weite(e.nr, z);
      }
      offen.add(e.nr);
    }),
    bus.on('tot', e => {
      for (const z of e.alt) if (bild[z] === e.nr) bild[z] = 0;
      fertig.delete(e.nr); neu.delete(e.nr); offen.delete(e.nr); boxen.delete(e.nr);
    }),
  ];

  return {
    update() {
      if (!offen.size && !laeuft) return;
      const bis = performance.now() + ZEIT;
      if (offen.delete(app.game.nr)) rechne(app.game.nr);
      for (const nr of offen) { if (performance.now() > bis) break; rechne(nr); }
      if (!offen.size) zeige();
    },
    pfad: nr => fertig.get(nr)?.pfad ?? null,
    kasten: nr => fertig.get(nr)?.kasten ?? LEER,
    pfadAus(zellen) {
      let x0 = N, y0 = N, x1 = -1, y1 = -1;
      for (const z of zellen) {
        const a = z % N, b = (z - a) / N;
        maske[z] = 1;
        if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b;
      }
      const u = x1 < 0 ? null : umriss(maske, 1, x0, y0, x1, y1);
      for (const z of zellen) maske[z] = 0;
      return u?.pfad ?? new Path2D();
    },
    dispose() { for (const f of weg) f(); fertig.clear(); neu.clear(); offen.clear(); boxen.clear(); },
  };
}
