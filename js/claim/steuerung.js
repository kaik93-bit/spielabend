// Keller-Claim: Lenken mit Maus, Tasten oder Finger. Schreibt nur game.ziel. Vertrag: docs/claim.md
import { R, dreh } from './basis.js';

const TASTEN = { KeyW: 0, ArrowUp: 0, KeyD: 1, ArrowRight: 1, KeyS: 2, ArrowDown: 2, KeyA: 3, ArrowLeft: 3 };
const NACH = 0.07;       // s, so lange gilt eine Schräge noch, wenn eine der beiden Tasten zuerst losgeht
const LEINE = 56;        // px, weiter bleibt der Aufsetzpunkt nicht zurück
const RUHE = 9;          // px, kleinere Fingerbewegungen zählen nicht
const FELD = 'input,textarea,select,[contenteditable=""],[contenteditable=true]';

export function createSteuerung(app) {
  const { canvas, root, bus, game } = app, stopp = new AbortController(), o = { signal: stopp.signal };
  const unten = new Set();
  let geraet = '', mx = 0, my = 0, links = 0, oben = 0, gemessen = -1;
  let kurs = null, wartet = null, warteZeit = 0;                   // Tasten
  let finger = -1, fx = 0, fy = 0, hx = 0, hy = 0, sicht = 0;      // Finger jetzt und Aufsetzpunkt

  const an = () => game.lage === 'spiel' && !game.watch;
  const tippt = e => !!(e.target?.closest?.(FELD) || document.activeElement?.matches?.(FELD));
  const messe = () => { const r = canvas.getBoundingClientRect(); links = r.left; oben = r.top; gemessen = game.zeit; };

  // Richtung aus allen gedrückten Tasten, null = keine oder sie heben sich auf
  function richtung() {
    let x = 0, y = 0;
    const da = [0, 0, 0, 0];
    for (const t of unten) da[TASTEN[t]] = 1;
    x = da[1] - da[3]; y = da[2] - da[0];
    return x || y ? Math.atan2(y, x) : null;
  }
  addEventListener('keydown', e => {
    if (!(e.code in TASTEN) || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || !an() || tippt(e)) return;
    e.preventDefault(); // sonst scrollt die Seite
    if (e.repeat && unten.has(e.code)) return;
    unten.add(e.code);
    geraet = 'tasten'; wartet = null; kurs = richtung() ?? kurs;
  }, o);
  addEventListener('keyup', e => {
    if (!unten.delete(e.code)) return;
    const r = richtung();
    if (r !== null) { wartet = r; warteZeit = NACH; } else wartet = null; // ohne Taste geht es geradeaus weiter
  }, o);
  addEventListener('blur', () => { unten.clear(); wartet = null; finger = -1; }, o);

  // Maus zählt auch neben dem Spielfeld, dort gilt weiter die Richtung zum Zeiger
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') {
      if (e.pointerId !== finger) return;
      fx = e.clientX - links; fy = e.clientY - oben;
      const dx = fx - hx, dy = fy - hy, l = Math.hypot(dx, dy);
      if (l > LEINE) { hx = fx - dx / l * LEINE; hy = fy - dy / l * LEINE; }
      return;
    }
    // Ein Zittern der Maus nimmt den Tasten das Lenken nicht weg
    if (geraet === 'tasten' && Math.hypot(e.clientX - mx, e.clientY - my) < 6) return;
    mx = e.clientX; my = e.clientY;
    if (an()) geraet = 'maus';
  }, o);
  root.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !an() || e.target.closest?.('button,a,label,' + FELD)) return;
    messe();
    finger = e.pointerId; geraet = 'finger';
    fx = hx = e.clientX - links; fy = hy = e.clientY - oben;
  }, o);
  const los = e => { if (e.pointerId === finger) finger = -1; };
  addEventListener('pointerup', los, o);
  addEventListener('pointercancel', los, o);
  canvas.addEventListener('contextmenu', e => e.preventDefault(), o);
  canvas.style.touchAction = 'none';

  const weg = bus.on('da', e => {
    if (!e.me) return;
    // Neuer Einstieg: geradeaus los, bis wieder jemand lenkt; die Maus zeigt sowieso
    const f = game.leute.get(e.nr);
    if (f) game.ziel = f.w;
    kurs = richtung(); wartet = null;
  });

  // Zeiger nah am Kopf: Je näher, desto träger folgt die Richtung, ganz nah bleibt sie stehen
  function maus(dt) {
    if (gemessen < 0 || game.zeit - gemessen > 0.5) messe();
    const { kopf, kamera } = app.buehne, dx = mx - links - kopf[0], dy = my - oben - kopf[1], l = Math.hypot(dx, dy), innen = R.kopf * kamera.zoom;
    if (l <= innen) return;
    const k = Math.min(1, (l - innen) / (innen * 1.5)), w = Math.atan2(dy, dx);
    game.ziel = k === 1 ? w : dreh(game.ziel + dreh(w - game.ziel) * (1 - Math.exp(-dt * (3 + 45 * k * k))));
  }

  return {
    get geraet() { return geraet; },
    update(dt) {
      sicht += ((finger >= 0 && an() ? 1 : 0) - sicht) * Math.min(1, dt * 14);
      if (!an()) { finger = -1; if (unten.size && game.lage !== 'tot') unten.clear(); return; }
      if (!game.leute.get(game.nr)?.lebt) return;
      if (geraet === 'tasten') {
        if (wartet !== null && (warteZeit -= dt) <= 0) { kurs = wartet; wartet = null; }
        if (kurs !== null) game.ziel = kurs;
      } else if (geraet === 'finger') {
        const dx = fx - hx, dy = fy - hy;
        if (finger >= 0 && Math.hypot(dx, dy) > RUHE) game.ziel = Math.atan2(dy, dx);
      } else if (geraet === 'maus' && app.buehne) maus(dt);
    },
    // Dezenter Lenkkreis unter dem Finger
    oben(c) {
      if (sicht < 0.03) return;
      c.globalAlpha = sicht * 0.5;
      c.lineWidth = 2; c.strokeStyle = '#f2f8f7'; c.fillStyle = '#ff7a47';
      c.beginPath(); c.arc(hx, hy, LEINE, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(fx, fy, 17, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
    },
    dispose() { stopp.abort(); weg(); },
  };
}
