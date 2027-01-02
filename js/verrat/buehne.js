// Keller-Verräter: Canvas, Schärfe und Kamera. Vertrag: docs/verrat.md
import { klemm } from './basis.js';
import { W, H, TISCH } from './karte.js';

const HOEHE = 15, BREITE = 12.5;  // so viele Einheiten sieht man mindestens etwa
const SPRUNG = 2.5;               // größere Sätze (Luke, Krisensitzung) gleitet die Kamera nach

export function createBuehne(app) {
  const { canvas, bus, game } = app;
  const kamera = { x: TISCH.x, y: TISCH.y, zoom: 40 }, sicht = [0, 0, 1, 1];
  let w = 0, h = 0, neu = true, erst = true;
  let guete = 1, ratio = 1, dpr = 0, tx = 0, ty = 0, k = 1;
  let zx = TISCH.x, zy = TISCH.y, ox = 0, oy = 0, vx = 0, vy = 0, wen = -1, seit = 0;
  let schreck = 0, bilder = 0, dauer = 0, zuletzt = 0, lahm = 0, fest = false, dtBild = 0;

  const messe = () => { const a = canvas.clientWidth, b = canvas.clientHeight; if (a !== w || b !== h) { w = a; h = b; neu = true; } };
  const wache = new ResizeObserver(messe);
  wache.observe(canvas);
  messe();

  // Dauerhaft unter 45 Bildern: weniger Pixel. Hilft das nichts, zurück und Ruhe.
  function pruefe(real) {
    if (fest || real <= 0 || real > 0.25 || game.zeit < 2 || document.hidden) return;
    bilder++; dauer += real;
    if (dauer < 3) return;
    const fps = bilder / dauer;
    bilder = dauer = 0;
    if (zuletzt && fps < zuletzt * 1.1) { guete = Math.min(1, guete / 0.8); fest = neu = true; return; }
    if (fps >= 45) { zuletzt = lahm = 0; return; }
    if (!zuletzt && ++lahm < 2) return; // ein einzelner Hänger beim Laden zählt nicht
    if (guete * Math.min(2, dpr || 1) <= 0.7) { fest = true; return; }
    zuletzt = fps; guete *= 0.8; neu = true;
  }

  // Wem folgt die Kamera? Sich selbst, sonst ruhig jemandem, den man sieht
  function suche(dt) {
    const ich = game.leute.get(game.nr);
    if (ich) { zx = ich.x; zy = ich.y; return game.nr; }
    if (game.phase !== 'spiel') { zx = TISCH.x; zy = TISCH.y; return 0; }
    seit += dt;
    let f = game.leute.get(game.folge || wen);
    if (game.folge) seit = 0;
    if (!f?.sichtbar || !f.lebt || seit > 14) {
      let erster = null, n = null;
      for (const o of game.leute.values()) if (o.sichtbar && o.lebt) { erster ??= o; if (!n && o.nr > wen) n = o; }
      f = n ?? erster; seit = 0;
    }
    if (!f) return wen;
    zx = f.x; zy = f.y;
    return f.nr;
  }
  function fuehre(dt) {
    const ax = zx, ay = zy, neuer = suche(dt);
    if (neuer !== wen || Math.hypot(zx - ax, zy - ay) > SPRUNG) { ox += ax - zx; oy += ay - zy; wen = neuer; }
    if (erst) { ox = oy = vx = vy = 0; erst = false; }
    // Versatz klingt mit Schwung ab (kritisch gedämpft), sonst klebt die Kamera genau an der Figur
    const o = game.nr ? 7 : 2, e = Math.exp(-o * dt);
    let q = (vx + o * ox) * dt;
    ox = (ox + q) * e; vx = (vx - o * q) * e;
    q = (vy + o * oy) * dt;
    oy = (oy + q) * e; vy = (vy - o * q) * e;
    kamera.x = zx + ox; kamera.y = zy + oy;
    schreck = Math.max(0, schreck - dt * 1.8);
  }
  function groesse() {
    neu = false;
    ratio = Math.min(2, dpr || 1) * guete;
    const a = Math.max(1, Math.round(w * ratio)), b = Math.max(1, Math.round(h * ratio));
    if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; }
    // Hochkant zählt die Breite, flach quer etwas näher heran. Ganze Gerätepixel je Einheit: der Boden bleibt gestochen scharf.
    const z = Math.min(h / (HOEHE - klemm((520 - h) / 90, 0, 2.5)), w / BREITE);
    kamera.zoom = Math.max(8, Math.round(z * ratio)) / ratio;
  }

  const weg = bus.on('stand', () => { erst = true; });
  return {
    kamera, sicht,
    get ziel() { return wen; },
    get w() { return w; }, get h() { return h; }, get ratio() { return ratio; }, get dt() { return dtBild; },
    shake(n) { if (!app.calm) schreck = Math.min(1, Math.max(schreck, n)); },
    zuWelt: (px, py) => [(px - w / 2) / kamera.zoom + kamera.x, (py - h / 2) / kamera.zoom + kamera.y],
    zuBild: (x, y) => [(x - kamera.x) * kamera.zoom + w / 2, (y - kamera.y) * kamera.zoom + h / 2],
    update(dt, real = dt) { dtBild = dt; pruefe(real); },
    beginn(c) {
      if (dpr !== devicePixelRatio) { dpr = devicePixelRatio; neu = true; }
      if (neu) groesse();
      fuehre(dtBild);
      const s = schreck * schreck * 10, t = game.zeit, z = kamera.zoom;
      k = z * ratio;
      tx = Math.round((w / 2 + s * Math.sin(t * 71)) * ratio - kamera.x * k);
      ty = Math.round((h / 2 + s * Math.sin(t * 83 + 2)) * ratio - kamera.y * k);
      sicht[0] = -tx / k; sicht[1] = -ty / k; sicht[2] = sicht[0] + canvas.width / k; sicht[3] = sicht[1] + canvas.height / k;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      if (sicht[0] < 0 || sicht[1] < 0 || sicht[2] > W || sicht[3] > H) { c.fillStyle = '#0d1618'; c.fillRect(0, 0, canvas.width, canvas.height); }
      c.setTransform(k, 0, 0, k, tx, ty);
    },
    schluss(c) { c.setTransform(ratio, 0, 0, ratio, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; },
    dispose() { wache.disconnect(); weg(); },
  };
}
