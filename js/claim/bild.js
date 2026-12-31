// Keller-Claim: zeichnet Flächen als dicke Platten, Spuren, Figuren, Namen und Krone. Vertrag: docs/claim.md
import { R, klemm } from './basis.js';
import { look, muster, kopf, spurStil } from './skins.js';

export const DICKE = 0.85;                   // Seitenkante der Platten
const RAND = 0.17;                           // heller Streifen an der Oberkante
const TEXEL = 0.6, S = Math.ceil((2 * R.radius + 8) / TEXEL), S0 = -S * TEXEL / 2; // Schattenkarte der ganzen Arena
const PLOPP = 0.38;

export const leinwand = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });
export const imBild = (s, x, y, r = 0) => x > s[0] - r && x < s[2] + r && y > s[1] - r && y < s[3] + r;
export const federn = t => { const u = klemm(t, 0, 1) - 1; return 1 + 2.7 * u * u * u + 1.7 * u * u; }; // schießt leicht über
// Runder Verlauf als kleines Vorabbild. stufen = [[Stelle, Farbe], ...]
export function scheibe(px, stufen) {
  const cv = leinwand(px), c = cv.getContext('2d'), g = c.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2);
  for (const [at, farbe] of stufen) g.addColorStop(at, farbe);
  c.fillStyle = g;
  c.fillRect(0, 0, px, px);
  return cv;
}
function glanzKachel(c) {
  const cv = leinwand(256), g = cv.getContext('2d'), verlauf = g.createLinearGradient(0, 0, 256, 256);
  // Schräge Lichtstreifen. Von 0 bis 1 genau zwei Durchgänge, dadurch ist die Kachel nahtlos
  for (let i = 0; i < 2; i++) for (const [at, a] of [[0, 0], [0.12, 0], [0.2, 0.13], [0.3, 0.13], [0.34, 0.02], [0.37, 0.09], [0.41, 0.09], [0.47, 0]]) verlauf.addColorStop(i / 2 + at, `rgba(255,255,255,${a})`);
  verlauf.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = verlauf;
  g.fillRect(0, 0, 256, 256);
  const p = c.createPattern(cv, 'repeat');
  p.setTransform(new DOMMatrix().scale(34 / 256));
  return p;
}
function kronenBild() {
  const cv = leinwand(128, 104), c = cv.getContext('2d'), g = c.createLinearGradient(0, 10, 0, 96);
  g.addColorStop(0, '#fff1b0'); g.addColorStop(0.45, '#ffcf5a'); g.addColorStop(1, '#e08a1c');
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(22, 90); c.lineTo(12, 34); c.lineTo(40, 56); c.lineTo(64, 16); c.lineTo(88, 56); c.lineTo(116, 34); c.lineTo(106, 90);
  c.closePath();
  c.lineWidth = 12; c.strokeStyle = '#5a2c08'; c.stroke();
  c.fillStyle = g; c.fill();
  c.fillStyle = '#b8620f'; c.fillRect(23, 76, 82, 6);
  for (const [x, y, r, farbe] of [[12, 33, 8, '#fff1b0'], [64, 15, 9, '#fff1b0'], [116, 33, 8, '#fff1b0'], [64, 66, 7, '#ff5a47'], [40, 70, 4.5, '#5fe0ab'], [88, 70, 4.5, '#5fe0ab']]) {
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = farbe; c.fill();
    c.lineWidth = 3; c.strokeStyle = '#5a2c08'; c.stroke();
  }
  return cv;
}

export function createBild(app) {
  const { game, bus, c: haupt } = app;
  const glanz = glanzKachel(haupt), krone = kronenBild();
  const kopfSchatten = scheibe(64, [[0, 'rgba(0,0,0,.6)'], [0.45, 'rgba(0,0,0,.45)'], [1, 'rgba(0,0,0,0)']]);
  const blase = scheibe(128, [[0, 'rgba(190,240,255,.05)'], [0.7, 'rgba(190,240,255,.16)'], [0.88, 'rgba(220,250,255,.85)'], [0.94, 'rgba(190,240,255,.35)'], [1, 'rgba(190,240,255,0)']]);
  const schatten = leinwand(S), sc = schatten.getContext('2d');
  const gesehen = new Map(), namen = new Map(), start = new Map();
  const reihe = [], platten = [];
  let kroneAb = -9;

  // Der Schatten aller Flächen liegt in einer groben Karte: das Hochziehen macht ihn weich. Neu nur, wenn sich ein Umriss ändert
  function schattenKarte() {
    let neu = false;
    for (const nr of gesehen.keys()) if (!game.leute.get(nr)?.lebt) { gesehen.delete(nr); neu = true; }
    for (const f of game.leute.values()) {
      if (!f.lebt) continue;
      const p = start.has(f.nr) ? null : app.flaechen?.pfad(f.nr) ?? null; // der Einstiegs-Plopp hat noch keinen Schatten
      if (gesehen.get(f.nr) !== p) { gesehen.set(f.nr, p); neu = true; }
    }
    if (!neu) return;
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.clearRect(0, 0, S, S);
    sc.setTransform(1 / TEXEL, 0, 0, 1 / TEXEL, -S0 / TEXEL, -S0 / TEXEL);
    sc.fillStyle = '#000';
    for (const p of gesehen.values()) if (p) sc.fill(p, 'evenodd');
  }
  function platte(c, f, art) {
    const l = look(f.skin, f.variante), t = start.get(f.nr);
    c.save();
    if (t) {
      const k = Math.max(0.01, federn((game.zeit - t.ab) / PLOPP));
      c.translate(t.x, t.y); c.scale(k, k); c.translate(-t.x, -t.y);
    }
    if (art === 0) {
      c.fillStyle = l.dunkel;
      c.translate(0, DICKE); c.fill(f.pfad, 'evenodd');
      c.translate(0, -DICKE / 2); c.fill(f.pfad, 'evenodd');
    } else if (art === 1) {
      c.fillStyle = l.hell; c.fill(f.pfad, 'evenodd');
    } else {
      c.translate(0, RAND);
      c.fillStyle = muster(c, f.skin, f.variante) ?? l.farbe; c.fill(f.pfad, 'evenodd');
      c.fillStyle = glanz; c.fill(f.pfad, 'evenodd');
    }
    c.restore();
  }
  function flaechen(c, sicht) {
    schattenKarte();
    c.globalAlpha = 0.3;
    c.drawImage(schatten, S0 + 0.35, S0 + 1.3, S * TEXEL, S * TEXEL);
    c.drawImage(schatten, S0 + 0.7, S0 + 2.2, S * TEXEL, S * TEXEL);
    c.globalAlpha = 1;
    platten.length = 0;
    for (const f of game.leute.values()) {
      const pfad = f.lebt && app.flaechen?.pfad(f.nr), k = pfad && app.flaechen.kasten(f.nr);
      if (!k || k[0] > sicht[2] || k[2] < sicht[0] || k[1] > sicht[3] || k[3] + DICKE < sicht[1]) continue;
      const p = platten[platten.length] = reihe[platten.length] ??= {};
      p.nr = f.nr; p.skin = f.skin; p.variante = f.variante; p.pfad = pfad;
    }
    // Erst alle Kanten, dann alle Oberseiten: so stoßen Nachbarn als gleich hohe Platten aneinander
    for (let art = 0; art < 3; art++) for (const p of platten) platte(c, p, art);
  }

  function linie(c, s, dx, dy, grob) {
    let x = s[0], y = s[1];
    c.beginPath();
    c.moveTo(x + dx, y + dy);
    for (let i = 2; i < s.length; i += 2) {
      const a = s[i] - x, b = s[i + 1] - y;
      if (a * a + b * b < grob && i < s.length - 2) continue;
      c.lineTo((x = s[i]) + dx, (y = s[i + 1]) + dy);
    }
  }
  function sichtbar(s, sicht) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < s.length; i += 2) {
      if (s[i] < x0) x0 = s[i]; if (s[i] > x1) x1 = s[i];
      if (s[i + 1] < y0) y0 = s[i + 1]; if (s[i + 1] > y1) y1 = s[i + 1];
    }
    return x0 < sicht[2] + 2 && x1 > sicht[0] - 2 && y0 < sicht[3] + 2 && y1 > sicht[1] - 2;
  }
  function spuren(c, sicht) {
    const grob = (2.5 / app.buehne.kamera.zoom) ** 2;
    c.lineCap = c.lineJoin = 'round';
    for (const f of game.leute.values()) {
      const s = f.spur;
      if (!f.lebt || !s || s.length < 4 || !sichtbar(s, sicht)) continue;
      const stil = spurStil(f.skin, f.variante), puls = app.calm ? 0.5 : 0.5 + 0.5 * Math.sin(game.zeit * 5 + f.nr);
      linie(c, s, 0.15, 0.5, grob * 4);
      c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = R.spur; c.stroke();
      linie(c, s, 0, 0, grob);
      c.strokeStyle = stil.farbe; c.globalAlpha = 0.14 + 0.1 * puls; c.lineWidth = R.spur + 0.9; c.stroke();
      c.globalAlpha = 1;
      c.strokeStyle = stil.rand; c.lineWidth = R.spur; c.stroke();
      c.strokeStyle = stil.farbe; c.lineWidth = R.spur - 0.36; c.stroke();
      if (stil.muster && typeof stil.muster === 'object') { c.strokeStyle = stil.muster; c.stroke(); }
      c.strokeStyle = '#fff'; c.globalAlpha = 0.2 + 0.16 * puls; c.lineWidth = 0.3; c.stroke();
      c.globalAlpha = 1;
    }
  }

  function schild(f) {
    let n = namen.get(f.nr);
    if (n?.text === f.name) return n;
    const text = String(f.name ?? ''), px = 2, schrift = `700 ${14 * px}px "Segoe UI Variable Display","Segoe UI",ui-rounded,system-ui,sans-serif`;
    const cv = leinwand(8), c = cv.getContext('2d');
    c.font = schrift;
    const breit = Math.min(180, c.measureText(text).width / px);
    cv.width = Math.ceil((breit + 10) * px); cv.height = 24 * px;
    c.font = schrift; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = 4 * px; c.strokeStyle = 'rgba(6,20,23,.8)';
    c.strokeText(text, cv.width / 2, cv.height / 2, breit * px);
    c.fillStyle = f.nr === game.nr ? '#ffe9ad' : '#f2f8f7';
    c.fillText(text, cv.width / 2, cv.height / 2, breit * px);
    namen.set(f.nr, n = { text: f.name, cv, w: cv.width / px, h: cv.height / px });
    return n;
  }
  const figuren = [], opt = { x: 0, y: 0, w: 0, r: 0, zeit: 0, blinzeln: false };
  function koepfe(c, sicht) {
    const zoom = app.buehne.kamera.zoom;
    figuren.length = 0;
    for (const f of game.leute.values()) {
      if (!f.lebt || !imBild(sicht, f.x, f.y, 6)) continue;
      let i = figuren.push(f) - 1;                       // nach y einsortiert, vorne liegt oben
      while (i > 0 && figuren[i - 1].y > f.y) { figuren[i] = figuren[i - 1]; i--; }
      figuren[i] = f;
    }
    for (const f of figuren) {
      const r = R.kopf * Math.max(0.05, app.calm ? 1 : federn((game.zeit - (f.seit ?? -9)) / PLOPP));
      c.drawImage(kopfSchatten, f.x - r * 1.35 + 0.15, f.y - r * 1.2 + 0.65, r * 2.7, r * 2.6);
      opt.x = f.x; opt.y = f.y; opt.w = f.w; opt.r = r; opt.zeit = game.zeit;
      opt.blinzeln = (game.zeit + f.nr * 1.7) % 3.6 < 0.13;
      kopf(c, f.skin, f.variante, opt);
      if (f.geschuetzt) {
        const b = r * (app.calm ? 1.9 : 1.85 + 0.1 * Math.sin(game.zeit * 9));
        c.globalAlpha = 0.85; c.drawImage(blase, f.x - b, f.y - b, 2 * b, 2 * b); c.globalAlpha = 1;
      }
    }
    // Schilder zuletzt, damit keine Figur einen Namen verdeckt
    for (const f of figuren) {
      let oben = f.y - R.kopf - 6 / zoom;
      if (f.nr === game.krone) {
        const k = app.calm ? 1 : federn((game.zeit - kroneAb) / 0.5), w = Math.max(1.9, 30 / zoom) * Math.max(0.05, k), h = w * 104 / 128;
        const y = f.y - R.kopf - h - (app.calm ? 0 : 0.1 + 0.1 * Math.sin(game.zeit * 3));
        c.drawImage(krone, f.x - w / 2, y, w, h);
        oben = y;
      }
      const n = schild(f);
      c.globalAlpha = f.nr === game.nr ? 0.8 : 1;
      c.drawImage(n.cv, f.x - n.w / 2 / zoom, oben - n.h / zoom, n.w / zoom, n.h / zoom);
      c.globalAlpha = 1;
    }
  }

  const off = [
    bus.on('land', e => { if (e.start && !app.calm) start.set(e.nr, { x: e.x, y: e.y, ab: game.zeit }); }),
    bus.on('tot', e => start.delete(e.nr)),
    bus.on('krone', () => kroneAb = game.zeit),
    bus.on('stand', () => { start.clear(); gesehen.clear(); namen.clear(); }),
  ];
  return {
    update() {
      for (const [nr, t] of start) if (game.zeit - t.ab > PLOPP) start.delete(nr);
      for (const nr of namen.keys()) if (!game.leute.has(nr)) namen.delete(nr);
    },
    draw(c) {
      const sicht = app.buehne.sicht;
      flaechen(c, sicht);
      app.juice?.boden?.(c);                             // Wellen und zerfallende Flächen liegen unter Spuren und Figuren
      spuren(c, sicht);
      koepfe(c, sicht);
    },
    dispose() { for (const f of off) f(); gesehen.clear(); namen.clear(); start.clear(); },
  };
}
