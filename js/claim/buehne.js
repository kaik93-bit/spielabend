// Keller-Claim: Canvas, Kamera und Boden. Vertrag: docs/claim.md
import { R, klemm, naeher } from './basis.js';

const TAU = Math.PI * 2;
const VORAUS = 3.5;      // so weit schaut die Kamera in Laufrichtung voraus
const SPRUNG = 4;        // größere Sätze der Figur gleitet die Kamera nach, statt mitzuspringen
const FEIN = 4, GROB = 20; // Raster

export function createBuehne(app) {
  const { canvas, bus, game } = app;
  const kamera = { x: 0, y: 0, zoom: 12 }, sicht = [0, 0, 0, 0], kopf = [0, 0];
  let w = 0, h = 0, neu = true, gross = true, uhr = -1; // CSS-Pixel, Canvas anpassen, Größe geändert, letzte Bildzeit
  let guete = 1, ratio = 1, dpr = 1;                  // Schärfe
  // Versatz der Kamera zur verfolgten Stelle, mit Schwung (kritisch gedämpft)
  let ox = 0, oy = 0, vx = 0, vy = 0, zx = 0, zy = 0, ziel = -1, erst = true;
  let gezeigt = 0, seit = 9, lebte = false;                          // wen die Kamera im Overlay verfolgt und wie lange schon
  let schreck = 0, sx = 0, sy = 0;
  let bilder = 0, dauer = 0, zuletzt = 0, lahm = 0, fest = false;
  let boden = null, ring = null, hof = null;

  const messe = () => { const a = canvas.clientWidth, b = canvas.clientHeight; if (a !== w || b !== h) { w = a; h = b; neu = gross = true; } };
  const wache = new ResizeObserver(messe);
  wache.observe(canvas);
  messe();

  // Dauerhaft unter 45 Bildern: weniger Pixel. Hilft das nichts (Monitor oder Stromsparen bremst), zurück und Ruhe.
  function pruefe(real) {
    if (fest || real <= 0 || real > 0.25 || game.zeit < 2 || document.hidden) return;
    bilder++; dauer += real;
    if (dauer < 3) return;
    const fps = bilder / dauer;
    bilder = dauer = 0;
    if (zuletzt && fps < zuletzt * 1.1) { guete = Math.min(1, guete / 0.8); fest = neu = true; return; }
    if (fps >= 45) { zuletzt = lahm = 0; return; }
    if (!zuletzt && ++lahm < 2) return; // ein einzelner Hänger beim Laden zählt nicht
    if (guete * Math.min(2, devicePixelRatio || 1) <= 0.7) { fest = true; return; }
    zuletzt = fps; guete *= 0.8; neu = true;
  }

  const zoomFuer = hoehe => {
    const quer = w / Math.max(1, h);
    return Math.max(1, Math.min(h / hoehe, w / (hoehe * 0.8)) * klemm(Math.sqrt(quer / 1.8), 1, 1.35));
  };

  // Wohin schaut die Kamera? Schreibt zx, zy und liefert die Kennung der Stelle.
  function suche(dt) {
    const ich = game.leute.get(game.nr);
    if (game.lage === 'spiel' || game.lage === 'tot') {
      if (ich?.lebt && game.lage === 'spiel') { zx = ich.x; zy = ich.y; return game.nr; }
      return ziel < 0 ? 0 : ziel; // bleibt, wo es zuletzt war
    }
    // Der Krone nach, aber ruhig: nach einem Tod kurz verweilen, sonst höchstens alle 6 Sekunden wechseln
    seit += dt;
    const f = game.leute.get(gezeigt);
    if (!f?.lebt && lebte) { seit = 0; lebte = false; }
    if (seit > (f?.lebt ? 6 : 1.2)) {
      const n = game.leute.get(game.krone)?.lebt ? game.krone : game.rang[0] ?? 0;
      if (n && n !== gezeigt) { gezeigt = n; seit = 0; }
    }
    const g = game.leute.get(gezeigt);
    const nah = game.lage === 'start' ? 0.25 : 1; // im Startbild fast die ganze Arena, sonst verdeckt das Fenster alles
    if (g?.lebt) { lebte = true; zx = g.x * nah; zy = g.y * nah; return gezeigt; }
    return ziel < 0 ? 0 : ziel;
  }

  function fuehre(dt) {
    const altX = zx, altY = zy, wen = suche(dt);
    // Neue Person oder Sprung: Die Kamera bleibt erst, wo sie ist, und gleitet dann hin
    if (wen !== ziel || Math.hypot(zx - altX, zy - altY) > SPRUNG) { ox += altX - zx; oy += altY - zy; ziel = wen; }
    const f = game.leute.get(wen), selbst = game.lage === 'spiel' || game.lage === 'tot';
    const laeuft = f?.lebt && game.phase === 'spiel' ? VORAUS * (selbst ? 1 : 0.5) : 0;
    const tx = laeuft ? Math.cos(f.w) * laeuft : 0, ty = laeuft ? Math.sin(f.w) * laeuft : 0;
    if (erst) { ox = tx; oy = ty; vx = vy = 0; }
    const o = selbst ? (Math.hypot(ox, oy) > 12 ? 6 : 3) : 1.4, e = Math.exp(-o * dt);
    let d = ox - tx, k = (vx + o * d) * dt;
    ox = tx + (d + k) * e; vx = (vx - o * k) * e;
    d = oy - ty; k = (vy + o * d) * dt;
    oy = ty + (d + k) * e; vy = (vy - o * k) * e;
    kamera.x = zx + ox; kamera.y = zy + oy;
    const ich = game.leute.get(game.nr), a = klemm((ich?.lebt ? ich.anteil : 0) / 40, 0, 1.4);
    const hoehe = game.lage === 'spiel' ? 46 + 39 * a ** 0.6 : game.lage === 'tot' ? 60 : game.lage === 'start' ? 130 : 64;
    const z = zoomFuer(game.lage === 'tot' ? Math.max(hoehe, 46 * 1.2) : hoehe);
    kamera.zoom = erst || gross ? z : naeher(kamera.zoom, z, 1.6, dt);
    erst = gross = false;
    kopf[0] = w / 2 - ox * kamera.zoom; kopf[1] = h / 2 - oy * kamera.zoom;
  }

  function wackle(dt) {
    schreck = Math.max(0, schreck - dt * 1.7);
    const s = schreck * schreck * 13, t = game.zeit;
    sx = s * (Math.sin(t * 71) + Math.sin(t * 113 + 1)) / 2;
    sy = s * (Math.sin(t * 83 + 2) + Math.sin(t * 127)) / 2;
  }

  function farben(c) {
    // Lampenlicht in der Mitte, zum Rand hin Petrol
    boden = c.createRadialGradient(0, 0, 0, 0, 0, R.radius);
    boden.addColorStop(0, '#17404a'); boden.addColorStop(0.55, '#113239'); boden.addColorStop(1, '#0c272d');
    hof = c.createRadialGradient(0, 0, R.radius, 0, 0, R.radius + 16);
    hof.addColorStop(0, '#174047'); hof.addColorStop(0.25, '#0c272c'); hof.addColorStop(1, '#061418');
    ring = c.createConicGradient(-0.6, 0, 0);
    ring.addColorStop(0, '#ff7a47'); ring.addColorStop(0.25, '#ffcf5a'); ring.addColorStop(0.5, '#5fe0ab'); ring.addColorStop(0.75, '#2fc98a'); ring.addColorStop(1, '#ff7a47');
  }
  function raster(c, schritt) {
    const r = R.radius;
    c.beginPath();
    for (let x = Math.ceil(Math.max(-r, sicht[0]) / schritt) * schritt; x <= Math.min(r, sicht[2]); x += schritt) {
      const l = Math.sqrt(r * r - x * x), a = Math.max(-l, sicht[1]), b = Math.min(l, sicht[3]);
      if (a < b) { c.moveTo(x, a); c.lineTo(x, b); }
    }
    for (let y = Math.ceil(Math.max(-r, sicht[1]) / schritt) * schritt; y <= Math.min(r, sicht[3]); y += schritt) {
      const l = Math.sqrt(r * r - y * y), a = Math.max(-l, sicht[0]), b = Math.min(l, sicht[2]);
      if (a < b) { c.moveTo(a, y); c.lineTo(b, y); }
    }
    c.stroke();
  }
  function male(c) {
    const [x0, y0, x1, y1] = sicht, weit = Math.hypot(Math.max(-x0, x1), Math.max(-y0, y1));
    if (!boden) farben(c);
    c.fillStyle = weit > R.radius ? hof : boden;
    c.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (weit > R.radius) { c.fillStyle = boden; c.beginPath(); c.arc(0, 0, R.radius, 0, TAU); c.fill(); }
    // Weiches Raster: breite, kaum sichtbare Rille, darin eine feine Linie
    c.lineCap = 'butt';
    c.strokeStyle = '#04141733'; c.lineWidth = 0.55; raster(c, FEIN);
    c.strokeStyle = '#9fe3dc12'; c.lineWidth = 0.1; raster(c, FEIN);
    c.strokeStyle = '#9fe3dc1a'; c.lineWidth = 0.18; raster(c, GROB);
    if (weit <= R.radius - 4) return;
    // Rand: liegt außerhalb der Flächen, Leuchten aus mehreren breiten, durchsichtigen Strichen
    c.strokeStyle = ring;
    for (const [breite, alpha] of LEUCHTEN) { c.globalAlpha = alpha; c.lineWidth = breite; c.beginPath(); c.arc(0, 0, R.radius + 0.35, 0, TAU); c.stroke(); }
    c.globalAlpha = 1;
  }

  const weg = [
    bus.on('stand', () => { erst = true; gezeigt = 0; seit = 9; lebte = false; }),
    bus.on('lage', () => { seit = 9; gezeigt = 0; lebte = false; }),
  ];

  return {
    kamera, sicht,
    kopf, // Stelle der verfolgten Figur im Bild (CSS-Pixel), ruhig, ohne Wackeln
    get breite() { return w; }, get hoehe() { return h; }, get ratio() { return ratio; },
    shake(n) { if (!app.calm) schreck = Math.min(1, Math.max(schreck, n)); },
    zuWelt: (px, py) => [(px - w / 2) / kamera.zoom + kamera.x, (py - h / 2) / kamera.zoom + kamera.y],
    zuBild: (x, y) => [(x - kamera.x) * kamera.zoom + w / 2, (y - kamera.y) * kamera.zoom + h / 2],
    update(dt, real = dt) { pruefe(real); },
    beginn(c) {
      const dt = uhr < 0 ? 0 : klemm(game.zeit - uhr, 0, 0.05);
      uhr = game.zeit;
      if (dpr !== devicePixelRatio) { dpr = devicePixelRatio; neu = true; }
      fuehre(dt);
      wackle(dt);
      if (neu) {
        neu = false;
        ratio = Math.min(2, dpr || 1) * guete;
        const a = Math.max(1, Math.round(w * ratio)), b = Math.max(1, Math.round(h * ratio));
        if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; }
      }
      const z = kamera.zoom, bx = (w / 2 + sx) / z, by = (h / 2 + sy) / z;
      sicht[0] = kamera.x - bx; sicht[1] = kamera.y - by;
      sicht[2] = sicht[0] + w / z; sicht[3] = sicht[1] + h / z;
      const k = z * ratio;
      c.setTransform(k, 0, 0, k, -sicht[0] * k, -sicht[1] * k);
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      male(c);
    },
    schluss(c) { c.setTransform(ratio, 0, 0, ratio, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; },
    dispose() { wache.disconnect(); for (const f of weg) f(); },
  };
}
// Breite und Deckkraft der Striche, zusammen ein weicher Verlauf
const LEUCHTEN = [[7, 0.025], [6, 0.03], [5, 0.035], [4.1, 0.045], [3.3, 0.055], [2.6, 0.07], [2, 0.09], [1.4, 0.14], [0.7, 1]];
