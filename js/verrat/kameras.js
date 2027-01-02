// Keller-Verräter: Überwachung im Serverraum, vier alte Röhrenbilder. Vertrag: docs/verrat.md
import { KAMERAS } from './karte.js';
import * as figuren from './figuren.js';

const TAKT = 1 / 15, QUER = 1.6;     // Bilder je Sekunde, Seitenverhältnis
const CSS = `
.verrat-monitor{display:flex;flex-direction:column;gap:8px;width:min(96cqw,(96cqh - 74px)*${QUER},900px);padding:10px 14px 14px;border:2px solid #4b3a2a;border-radius:20px;background:linear-gradient(#3a2d22,#251c15);box-shadow:var(--drop)}
.verrat-monitor header{display:flex;align-items:center;gap:10px;min-height:44px}
.verrat-monitor h2{flex:1;min-width:0;font-size:clamp(16px,4cqmin,21px);color:var(--lamp)}
.verrat-monitor i{width:12px;height:12px;border-radius:50%;background:#ff5340;box-shadow:0 0 10px #ff5340}
.verrat-monitor button{min-width:44px;min-height:44px;padding:0 14px;border:0;border-radius:12px;background:var(--raise);color:var(--text);font:700 15px var(--display);cursor:pointer}
.verrat-monitor button:hover{background:var(--raise-2)}.verrat-monitor button:focus-visible{outline:3px solid var(--lamp)}
.verrat-monitor canvas{display:block;width:100%;aspect-ratio:${QUER};border-radius:12px;background:#071210}`;

export function createKameras(app) {
  const { game, bus, fenster } = app;
  const stil = document.createElement('style');
  stil.textContent = CSS; app.root.append(stil);
  let cv = null, c = null, uhr = 0, boden = [], rahmen = null, w = 0, h = 0, los = 0;
  const figur = { farbe: 0, skin: 0, x: 0, y: 0, r: 0.4, links: false, laeuft: false, zeit: 0, geist: false, name: '', blick: 0 };

  function zu() { cv = c = rahmen = null; boden = []; w = 0; }
  function auf() {
    const f = fenster.auf('kamera', zu), box = document.createElement('div'), kopf = document.createElement('header'), t = document.createElement('h2'), ende = document.createElement('button');
    box.className = 'verrat-monitor'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Überwachung');
    t.textContent = 'Überwachung'; ende.type = 'button'; ende.textContent = 'Schließen'; ende.onclick = () => fenster.zu();
    cv = document.createElement('canvas'); c = cv.getContext('2d', { alpha: false });
    kopf.append(document.createElement('i'), t, ende); box.append(kopf, cv); f.append(box);
    uhr = 0; los = game.zeit;
    ende.focus({ preventScroll: true });
  }
  // Ausschnitt einer Kamera in Weltmaßen: die Höhe zeigt etwas weniger als den ganzen Kreis
  const hoehe = k => k.r * 1.72;
  function baue() {
    w = Math.round(cv.clientWidth * Math.min(1.5, devicePixelRatio || 1)); h = Math.round(w / QUER);
    if (!w) return;
    cv.width = w; cv.height = h;
    const bw = w >> 1, bh = h >> 1;
    boden = KAMERAS.map(k => {
      const b = document.createElement('canvas'), x = b.getContext('2d'), z = bh / hoehe(k), hw = bw / z / 2, hh = bh / z / 2;
      b.width = bw; b.height = bh;
      x.setTransform(z, 0, 0, z, bw / 2 - k.x * z, bh / 2 - k.y * z);
      app.kulisse.malBoden?.(x, k.x - hw, k.y - hh, k.x + hw, k.y + hh);
      return b;
    });
    // Streifen, Ränder und Namen liegen fertig in einem Bild darüber
    rahmen = document.createElement('canvas'); rahmen.width = w; rahmen.height = h;
    const x = rahmen.getContext('2d'), s = Math.max(1, Math.round(h / 300));
    x.fillStyle = 'rgba(0,12,8,.24)';
    for (let y = 0; y < h; y += s * 3) x.fillRect(0, y, w, s);
    KAMERAS.forEach((k, i) => {
      const X = (i & 1) * bw, Y = (i >> 1) * bh, g = x.createRadialGradient(X + bw / 2, Y + bh / 2, bh * 0.3, X + bw / 2, Y + bh / 2, bw * 0.62);
      g.addColorStop(0, 'rgba(0,10,8,0)'); g.addColorStop(1, 'rgba(0,10,8,.78)');
      x.fillStyle = g; x.fillRect(X, Y, bw, bh);
      x.strokeStyle = '#17110c'; x.lineWidth = bh * 0.045; x.beginPath(); x.roundRect(X + bh * 0.012, Y + bh * 0.012, bw - bh * 0.024, bh - bh * 0.024, bh * 0.08); x.stroke();
      const f = Math.max(11, bh * 0.075);
      x.font = `700 ${f}px ui-monospace,Consolas,monospace`; x.textBaseline = 'top'; x.fillStyle = '#04140ecc';
      x.fillRect(X + bh * 0.07, Y + bh * 0.07, x.measureText(k.name).width + f, f * 1.5);
      x.fillStyle = '#b8ffd9'; x.fillText(k.name, X + bh * 0.07 + f / 2, Y + bh * 0.07 + f * 0.28);
    });
  }
  function male() {
    if (!w || Math.abs(cv.clientWidth * Math.min(1.5, devicePixelRatio || 1) - w) > 1) baue();
    if (!w) return;
    const bw = w >> 1, bh = h >> 1, ruhig = app.calm, warm = Math.min(1, (game.zeit - los) * 2.5);
    c.globalAlpha = 1;
    KAMERAS.forEach((k, i) => {
      const X = (i & 1) * bw, Y = (i >> 1) * bh, z = bh / hoehe(k);
      c.save();
      c.beginPath(); c.rect(X, Y, bw, bh); c.clip();
      c.drawImage(boden[i], X, Y);
      c.translate(X + bw / 2 - k.x * z, Y + bh / 2 - k.y * z); c.scale(z, z);
      app.kulisse.malTueren?.(c, k.x - 9, k.y - 7, k.x + 9, k.y + 7);
      const l = game.kameras?.[i];
      if (l) {
        l.sort((a, b) => a.y - b.y);
        for (const o of l) {
          const p = game.leute.get(o.nr);
          if (!p || !figuren.malFigur) continue;
          figur.farbe = p.farbe; figur.skin = p.skin; figur.x = o.x; figur.y = o.y; figur.links = o.links; figur.laeuft = o.laeuft; figur.zeit = game.zeit + o.nr;
          figuren.malFigur(c, figur);
        }
      }
      c.restore();
    });
    // Grünstich, wandernder Streifen, Aufnahmepunkt
    c.globalCompositeOperation = 'color'; c.globalAlpha = 0.55; c.fillStyle = '#4fa886'; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    if (!ruhig) { c.globalAlpha = 0.07; c.fillStyle = '#d8ffe9'; c.fillRect(0, (game.zeit * 0.16 % 1.2 - 0.1) * h, w, h * 0.06); }
    if (game.sab?.art === 'strom') { c.globalAlpha = 0.72; c.fillStyle = '#02080a'; c.fillRect(0, 0, w, h); }
    c.globalAlpha = 1;
    c.drawImage(rahmen, 0, 0);
    if (ruhig || game.zeit % 1.2 < 0.7) { c.fillStyle = '#ff5340'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(((i & 1) + 1) * bw - bh * 0.12, (i >> 1) * bh + bh * 0.13, bh * 0.028, 0, 7); c.fill(); } }
    if (warm < 1 && !ruhig) { c.globalAlpha = 1 - warm; c.fillStyle = '#061410'; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
  }
  const weg = bus.on('auf', e => { if (e.typ === 'kamera') auf(); });
  return {
    update(dt) { if (cv && (uhr -= dt) <= 0) { uhr = TAKT; male(); } },
    dispose() { weg(); zu(); stil.remove(); },
  };
}
