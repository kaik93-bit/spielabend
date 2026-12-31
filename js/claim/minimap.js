// Keller-Claim: runde Übersichtskarte unten rechts mit allen Flächen, eigenem Punkt und Krone. Vertrag: docs/claim.md
import { R, N } from './basis.js';
import { look } from './skins.js';
import { leinwand } from './bild.js';

const WEIT = N * R.zelle / 2;                // halbe Breite des Gitters in Weltmaßen

export function createMinimap(app) {
  const { game, bus, karte } = app, c = karte.getContext('2d');
  const feld = leinwand(N), fc = feld.getContext('2d'), daten = fc.createImageData(N, N), punkte = new Uint32Array(daten.data.buffer), farben = new Uint32Array(256);
  let neu = true, flaecheAb = 0, punktAb = 0, gross = 0, an = null;

  // Uint32 liegt im Speicher als A B G R
  const zahl = hex => { const v = parseInt(hex.slice(1), 16); return (0xff000000 | (v & 255) << 16 | v & 0xff00 | v >> 16) >>> 0; };
  function flaeche() {
    farben.fill(0);
    for (const f of game.leute.values()) farben[f.nr] = zahl(look(f.skin, f.variante).farbe);
    const g = game.gitter;
    for (let i = 0; i < g.length; i++) punkte[i] = farben[g[i]];
    fc.putImageData(daten, 0, 0);
  }
  function kroneBei(x, y, s) {
    c.beginPath();
    c.moveTo(x - s, y + s * 0.6); c.lineTo(x - s * 1.15, y - s * 0.5); c.lineTo(x - s * 0.5, y); c.lineTo(x, y - s * 0.9);
    c.lineTo(x + s * 0.5, y); c.lineTo(x + s * 1.15, y - s * 0.5); c.lineTo(x + s, y + s * 0.6);
    c.closePath();
    c.lineJoin = 'round'; c.lineWidth = s * 0.55; c.strokeStyle = '#2a1504'; c.stroke();
    c.fillStyle = '#ffcf5a'; c.fill();
  }
  function male() {
    const m = gross / 2, r = m - gross * 0.02, k = (r - gross * 0.015) / R.radius, e = gross / 150;
    c.clearRect(0, 0, gross, gross);
    c.save();
    c.beginPath(); c.arc(m, m, r, 0, 7);
    c.fillStyle = 'rgba(6,22,26,.92)'; c.fill();
    c.clip();
    c.imageSmoothingQuality = 'medium';
    c.drawImage(feld, m - WEIT * k, m - WEIT * k, 2 * WEIT * k, 2 * WEIT * k);
    c.restore();
    c.beginPath(); c.arc(m, m, r, 0, 7);
    c.lineWidth = 2 * e; c.strokeStyle = 'rgba(173,201,202,.55)'; c.stroke();
    const ich = game.leute.get(game.nr), erster = game.leute.get(game.krone);
    if (ich?.lebt) {
      c.save();
      c.translate(m + ich.x * k, m + ich.y * k); c.rotate(ich.w);
      c.beginPath(); c.moveTo(8 * e, 0); c.lineTo(-5 * e, 5.4 * e); c.lineTo(-2.6 * e, 0); c.lineTo(-5 * e, -5.4 * e); c.closePath();
      c.lineJoin = 'round'; c.lineWidth = 3.4 * e; c.strokeStyle = '#08181b'; c.stroke();
      c.fillStyle = '#fff'; c.fill();
      c.restore();
    }
    if (erster?.lebt) kroneBei(m + erster.x * k, m + erster.y * k - (erster === ich ? 11 * e : 0), 5.5 * e);
  }
  const mass = () => {
    const px = Math.round(karte.clientWidth * Math.min(2, devicePixelRatio || 1));
    if (px && px !== gross) { karte.width = karte.height = gross = px; punktAb = 0; }
  };
  const waechter = new ResizeObserver(mass);
  waechter.observe(karte);
  mass();
  const dreck = () => neu = true;
  const off = ['stand', 'land', 'tot', 'da', 'runde'].map(n => bus.on(n, dreck));
  return {
    update(dt, real = dt) {
      const zeigen = game.lage !== 'start' && game.bereit;
      if (zeigen !== an) karte.style.visibility = (an = zeigen) ? '' : 'hidden';
      flaecheAb -= real; punktAb -= real;
      if (!an || !gross || punktAb > 0) return;
      punktAb = 0.05;
      if (neu && flaecheAb <= 0) { neu = false; flaecheAb = 0.2; flaeche(); }
      male();
    },
    dispose() { waechter.disconnect(); for (const f of off) f(); },
  };
}
