// Keller-Claim: die Simulation. Läuft ohne Browser beim Gastgeber. Vertrag: docs/claim.md
// Bewegung, Spuren, Kollision und Flächen; jede Änderung am Gitter geht durch nimm() oder raus(), damit f.zellen immer stimmt.
import { R, N, ARENA, lauf, spalte, mitte, zelleBei, dreh, prozent, packe, entpacke } from './basis.js';

const NAH = R.spur / 2;            // so nah an der Mittellinie gilt eine Spur als gekreuzt
const STOSS = R.kopf * 1.6;        // Abstand zweier Köpfe beim Zusammenprall
const INNEN = R.radius - R.kopf;   // weiter außen kommt kein Kopf hin
const ANFANG = 2;                  // Stück am Beginn der eigenen Spur, an dem man beim Heimkommen nicht hängen bleibt

const zuStrecke = (px, py, ax, ay, bx, by) => { // Abstand zum Quadrat
  const ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey;
  let t = l ? ((px - ax) * ex + (py - ay) * ey) / l : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - ax - ex * t, dy = py - ay - ey * t;
  return dx * dx + dy * dy;
};
const seite = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
function beruehrt(ax, ay, bx, by, cx, cy, dx, dy) { // zwei Strecken näher als NAH?
  const n = NAH * NAH;
  if (zuStrecke(ax, ay, cx, cy, dx, dy) < n || zuStrecke(bx, by, cx, cy, dx, dy) < n || zuStrecke(cx, cy, ax, ay, bx, by) < n || zuStrecke(dx, dy, ax, ay, bx, by) < n) return true;
  return seite(ax, ay, bx, by, cx, cy) * seite(ax, ay, bx, by, dx, dy) < 0 && seite(cx, cy, dx, dy, ax, ay) * seite(cx, cy, dx, dy, bx, by) < 0;
}
// Schritt eines Kopfes gegen die Spurpunkte i0 bis i1 (Punktnummern). glied = längstes Glied der Spur:
// Wer weit weg ist, überspringt so viele Punkte, wie sicher nicht herankommen.
function kreuzt(ax, ay, bx, by, spur, i0, i1, glied) {
  const mx = (ax + bx) / 2, my = (ay + by) / 2, rand = NAH + Math.hypot(bx - ax, by - ay) / 2 + 1e-6;
  for (let i = i0; i < i1;) {
    const x = spur[i * 2], y = spur[i * 2 + 1], frei = Math.floor((Math.hypot(x - mx, y - my) - rand) / glied);
    if (frei >= 1) { i += frei; continue; }
    if (beruehrt(ax, ay, bx, by, x, y, spur[i * 2 + 2], spur[i * 2 + 3])) return true;
    i++;
  }
  return false;
}

export function createWelt({ zufall = Math.random } = {}) {
  const gitter = new Uint8Array(N * N), leute = new Map();
  // Wiederverwendete Puffer: Marken beim Füllen, Stapel der Flut, Sammelliste, Zähler je Nummer
  const marke = new Uint8Array(N * N), stapel = new Int32Array(N * N), liste = new Int32Array(N * N), zahl = new Int32Array(256), fest = new Uint8Array(256);

  const besitzer = (x, y) => { const z = zelleBei(x, y); return z < 0 ? 0 : gitter[z]; };
  const anteil = nr => prozent(leute.get(nr)?.zellen ?? 0);
  const merkFest = nr => { fest.fill(0); for (const f of leute.values()) if (f.lebt && f.schutz > 0 && f.nr !== nr) fest[f.nr] = 1; };

  // Übergibt die ersten n Zellen der Liste an f. Liefert [[nr, zahl], ...] der Bestohlenen.
  function nimm(f, n) {
    zahl.fill(0);
    for (let i = 0; i < n; i++) { const z = liste[i]; zahl[gitter[z]]++; gitter[z] = f.nr; }
    f.zellen += n - zahl[f.nr];
    const geklaut = [];
    for (let nr = 1; nr < 256; nr++) if (zahl[nr] && nr !== f.nr) {
      geklaut.push([nr, zahl[nr]]);
      const o = leute.get(nr);
      if (o) { o.zellen -= zahl[nr]; o.dieb = f.nr; }
    }
    return geklaut;
  }

  // Spur und alles, was sie mit der eigenen Fläche einschließt, geht an f
  function schliesse(f) {
    const { spur, nr, box } = f, g = NAH + R.kopf + R.zelle;
    for (let i = 0; i < spur.length; i += 2) {
      box[0] = Math.min(box[0], spalte(spur[i] - g)); box[2] = Math.max(box[2], spalte(spur[i] + g));
      box[1] = Math.min(box[1], spalte(spur[i + 1] - g)); box[3] = Math.max(box[3], spalte(spur[i + 1] + g));
    }
    // Die Arena beginnt erst drei Zellen innerhalb des Gitters, der Rahmen um die Box ist also immer frei
    box[0] = Math.max(2, box[0]); box[1] = Math.max(2, box[1]); box[2] = Math.min(N - 3, box[2]); box[3] = Math.min(N - 3, box[3]);
    const x0 = box[0] - 1, y0 = box[1] - 1, x1 = box[2] + 1, y1 = box[3] + 1;
    // 0 = unbekannt, 1 = eigen, 2 = Spur, 3 = von außen erreichbar, 4 = eingeschlossen und an der Spur
    for (let b = y0; b <= y1; b++) for (let z = b * N + x0, e = b * N + x1; z <= e; z++) marke[z] = gitter[z] === nr ? 1 : 0;
    let n = 0;
    const n2 = NAH * NAH;
    for (let i = 0; i + 3 < spur.length; i += 2) {
      const ax = spur[i], ay = spur[i + 1], bx = spur[i + 2], by = spur[i + 3];
      // Ganz außen reicht die Spur bis an den Rand, sonst bliebe dort ein Streifen, den niemand erreicht
      const w = Math.max(Math.hypot(ax, ay), Math.hypot(bx, by)) > INNEN - NAH ? g : NAH;
      const a0 = spalte(Math.min(ax, bx) - w), a1 = spalte(Math.max(ax, bx) + w), b1 = spalte(Math.max(ay, by) + w);
      for (let b = spalte(Math.min(ay, by) - w); b <= b1; b++) for (let a = a0; a <= a1; a++) {
        const z = b * N + a;
        if (!ARENA[z] || marke[z]) continue;
        let x = mitte(a), y = mitte(b);
        const weit = Math.sqrt(x * x + y * y);
        if (weit > INNEN) { x *= INNEN / weit; y *= INNEN / weit; }
        if (zuStrecke(x, y, ax, ay, bx, by) <= n2) { marke[z] = 2; liste[n++] = z; }
      }
    }
    // Flut von außen, der Rahmen dient als Zaun
    let s = 0;
    for (let a = x0; a <= x1; a++) { marke[y0 * N + a] = 3; marke[y1 * N + a] = 3; }
    for (let b = y0; b <= y1; b++) { marke[b * N + x0] = 3; marke[b * N + x1] = 3; }
    const giess = (z, m) => { if (!marke[z]) { marke[z] = m; stapel[s++] = z; } };
    const flut = m => { while (s) { const z = stapel[--s]; giess(z - 1, m); giess(z + 1, m); giess(z - N, m); giess(z + N, m); } };
    for (let a = x0 + 1; a < x1; a++) { giess((y0 + 1) * N + a, 3); giess((y1 - 1) * N + a, 3); }
    for (let b = y0 + 1; b < y1; b++) { giess(b * N + x0 + 1, 3); giess(b * N + x1 - 1, 3); }
    flut(3);
    // Nur was an die neue Spur grenzt: ältere Inseln in der Fläche (frisch Eingestiegene) bleiben unberührt
    for (let i = 0; i < n; i++) { const z = liste[i]; giess(z - 1, 4); giess(z + 1, 4); giess(z - N, 4); giess(z + N, 4); }
    flut(4);
    merkFest(nr);
    n = 0;
    for (let b = y0 + 1; b < y1; b++) for (let z = b * N + x0 + 1, e = b * N + x1; z < e; z++) {
      const m = marke[z];
      if ((m === 2 || m === 4) && ARENA[z] && !fest[gitter[z]]) liste[n++] = z;
    }
    const neu = liste.slice(0, n), geklaut = nimm(f, n);
    f.spur = []; f.draussen = false; f.glied = 0;
    return { art: 'land', nr, neu, geklaut };
  }

  // Freie Stelle weit weg von Köpfen und Spuren; ist alles belegt, dort, wo am wenigsten fremde Fläche liegt
  function platz() {
    const weg = 5, grenze = R.radius - R.start - 2, ox = zufall() * weg, oy = zufall() * weg;
    let best = -Infinity, bx = 0, by = 0;
    for (let y = -grenze - weg + oy; y < grenze; y += weg) for (let x = -grenze - weg + ox; x < grenze; x += weg) {
      if (x * x + y * y > grenze * grenze) continue;
      let wert = zufall() * 10 + 32;
      if (besitzer(x, y)) wert -= 40;
      for (let i = 0; i < 12; i++) { const w = i * Math.PI / 6, r = i & 1 ? R.start + 1.5 : R.start * 0.6; if (besitzer(x + Math.cos(w) * r, y + Math.sin(w) * r)) wert -= 15; }
      if (wert <= best) continue;
      let d = 32 * 32;
      for (const f of leute.values()) {
        if (!f.lebt) continue;
        d = Math.min(d, (f.x - x) ** 2 + (f.y - y) ** 2);
        for (let i = 0; i < f.spur.length; i += 12) d = Math.min(d, (f.spur[i] - x) ** 2 + (f.spur[i + 1] - y) ** 2);
      }
      d = Math.sqrt(d);
      wert += d - 32 - (d < 12 ? 60 : 0);
      if (wert > best) { best = wert; bx = x; by = y; }
    }
    return [bx, by];
  }

  function rein(nr, ort) {
    if (leute.get(nr)?.lebt) raus(nr);
    const [x, y] = ort ?? platz();
    const w = dreh(Math.atan2(-y, -x) + (zufall() - 0.5) * 2); // ungefähr zur Mitte
    const f = { nr, x, y, w, ziel: w, lebt: true, draussen: false, spur: [], zellen: 0, schutz: R.schutz, ax: x, ay: y, glied: 0, grund: '', von: 0, dieb: 0, box: [spalte(x - R.start), spalte(y - R.start), spalte(x + R.start), spalte(y + R.start)] };
    leute.set(nr, f);
    merkFest(nr);
    let n = 0;
    for (let b = Math.max(0, f.box[1]); b <= Math.min(N - 1, f.box[3]); b++) for (let a = Math.max(0, f.box[0]); a <= Math.min(N - 1, f.box[2]); a++) {
      const z = b * N + a;
      if (ARENA[z] && !fest[gitter[z]] && (mitte(a) - x) ** 2 + (mitte(b) - y) ** 2 <= R.start ** 2) liste[n++] = z;
    }
    const neu = liste.slice(0, n);
    return { f, neu, geklaut: nimm(f, n) };
  }

  // Fläche und Spur weg. Der Eintrag bleibt mit lebt = false stehen. Liefert die Zellen, die ihm gehörten.
  function raus(nr) {
    const f = leute.get(nr);
    if (!f?.lebt) return new Int32Array(0);
    let n = 0;
    for (let b = Math.max(0, f.box[1]); b <= Math.min(N - 1, f.box[3]); b++) for (let z = b * N + Math.max(0, f.box[0]), e = b * N + Math.min(N - 1, f.box[2]); z <= e; z++) if (gitter[z] === nr) { gitter[z] = 0; liste[n++] = z; }
    f.lebt = f.draussen = false; f.spur = []; f.zellen = 0; f.schutz = 0;
    return liste.slice(0, n);
  }

  const lenke = (nr, w) => { const f = leute.get(nr); if (f && Number.isFinite(w)) f.ziel = dreh(w); };

  function schritt(dt) {
    const aus = [], da = [];
    for (const f of leute.values()) if (f.lebt) da.push(f);
    for (const f of da) {
      f.ax = f.x; f.ay = f.y; f.grund = ''; f.von = 0; f.heim = false;
      lauf(f, dt);
      f.schutz = Math.max(0, f.schutz - dt * 1000);
      f.zuhause = besitzer(f.x, f.y) === f.nr;
      if (f.draussen) {
        f.spur.push(f.x, f.y);
        // Auf halber Strecke auch nachsehen, damit schmale Streifen zählen
        f.heim = f.zuhause || besitzer((f.ax + f.x) / 2, (f.ay + f.y) / 2) === f.nr;
      } else if (!f.zuhause) {
        f.draussen = true; f.schutz = 0; f.spur = [f.ax, f.ay, f.x, f.y];
        aus.push({ art: 'spur', nr: f.nr });
      }
      f.glied = Math.max(f.glied, Math.hypot(f.x - f.ax, f.y - f.ay), 1e-3);
    }
    const stirb = (f, grund, von) => { if (!f.grund && f.schutz <= 0) { f.grund = grund; f.von = von; } };
    // Köpfe: kleinster Abstand während des Schritts. Wer zu Hause steht, fällt nicht.
    for (let i = 0; i < da.length; i++) for (let j = i + 1; j < da.length; j++) {
      const a = da[i], b = da[j];
      if (a.schutz > 0 || b.schutz > 0) continue;
      const dx = a.ax - b.ax, dy = a.ay - b.ay;
      if (Math.abs(dx) > STOSS + 4 || Math.abs(dy) > STOSS + 4) continue;
      if (zuStrecke(0, 0, dx, dy, a.x - b.x, a.y - b.y) >= STOSS * STOSS) continue;
      if (!a.zuhause) stirb(a, 'kopf', b.nr);
      if (!b.zuhause) stirb(b, 'kopf', a.nr);
    }
    // Spuren: alle gleichzeitig prüfen, erst danach räumen, damit die Reihenfolge niemanden bevorzugt
    for (const o of da) {
      if (!o.draussen) continue;
      const punkte = o.spur.length / 2;
      for (const f of da) if (f !== o && kreuzt(f.ax, f.ay, f.x, f.y, o.spur, 0, punkte - 1, o.glied)) { stirb(o, 'spur', f.nr); break; }
      if (o.grund || o.zuhause) continue;
      let ab = 0, bis = punkte - 1;
      for (let l = 0; bis > 0 && l < R.eigene; bis--) l += Math.hypot(o.spur[bis * 2] - o.spur[bis * 2 - 2], o.spur[bis * 2 + 1] - o.spur[bis * 2 - 1]);
      for (let l = 0; ab < bis && l < ANFANG; ab++) l += Math.hypot(o.spur[ab * 2 + 2] - o.spur[ab * 2], o.spur[ab * 2 + 3] - o.spur[ab * 2 + 1]);
      if (ab < bis && kreuzt(o.ax, o.ay, o.x, o.y, o.spur, ab, bis, o.glied)) stirb(o, 'selbst', 0);
    }
    const falle = f => { const { nr, von, grund, x, y } = f; aus.push({ art: 'tot', nr, von, grund, x, y, alt: raus(nr) }); };
    for (const f of da) if (f.grund) falle(f);
    for (const f of da) if (f.lebt && f.heim) aus.push(schliesse(f));
    for (const f of da) if (f.lebt && !f.zellen) { f.grund = 'kessel'; f.von = f.dieb; falle(f); }
    return aus;
  }

  // Für die Übergabe an einen anderen Gastgeber
  function sichern() {
    const zellen = {};
    for (let z = 0; z < gitter.length; z++) if (gitter[z]) (zellen[gitter[z]] ??= []).push(z);
    return { leute: [...leute.values()], zellen: Object.entries(zellen).map(([nr, l]) => [+nr, packe(l)]) };
  }
  function laden(s) {
    for (const f of s.leute) leute.set(f.nr, f);
    for (const [nr, l] of s.zellen) for (const z of entpacke(l)) gitter[z] = nr;
  }

  return { sichern, laden, gitter, leute, rein, platz, raus, lenke, anteil, besitzer, schritt };
}
