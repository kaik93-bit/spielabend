// Keller-Verräter: kleine Karte oben rechts, mit M oder Tippen groß. Zeigt nie andere Leute. Vertrag: docs/verrat.md
import { W, H, KACHEL, RAEUME, MOEBEL, TUEREN, AUFGABEN, STATIONEN, ARTEN, REPARATUR, raumBei } from './karte.js';

const FARBE = { strom: '#3f6f78', server: '#3c5f8c', gaming: '#7a4a86', lueftung: '#5d7a72', zentrale: '#9a6a3c', heizung: '#9c4a34', lager: '#6f8a58', werkstatt: '#a58a44' };
const CSS = `
.verrat-karte{position:absolute;z-index:1;right:max(8px,env(safe-area-inset-right));top:var(--verrat-kopf,8px);width:clamp(104px,26cqmin,196px);aspect-ratio:${W}/${H};padding:0;border:2px solid #ffffff2b;border-radius:12px;background:#0a1a1ee0;overflow:hidden;cursor:pointer;pointer-events:auto;box-shadow:0 6px 18px -8px #000c}
.verrat-karte canvas{display:block;width:100%;height:100%}
.verrat-karte:hover{border-color:var(--lamp)}.verrat-karte:focus-visible{outline:3px solid var(--lamp);outline-offset:2px}
.verrat-karte kbd{position:absolute;right:5px;bottom:4px;padding:0 5px;border-radius:5px;background:#000a;color:var(--dim);font:700 11px/16px var(--display)}
@media (hover:none){.verrat-karte kbd{display:none}}
@container (max-width:820px) or (max-height:460px){.verrat-karte kbd{display:none}}
.verrat-plan{display:flex;flex-direction:column;gap:8px;width:min(94cqw,(94cqh - 86px)*${(W / H).toFixed(4)},980px);padding:10px 12px 12px;border:1px solid #ffffff26;border-radius:18px;background:#0b2227e8;box-shadow:var(--drop)}
.verrat-plan header{display:flex;align-items:center;gap:10px;min-height:44px}
.verrat-plan h2{flex:1;min-width:0;font-size:clamp(16px,4cqmin,22px);color:var(--lamp)}
.verrat-plan button{flex:none;min-width:44px;min-height:44px;padding:0 14px;border:0;border-radius:12px;background:var(--raise);color:var(--text);font:700 15px var(--display);cursor:pointer}
.verrat-plan button:hover{background:var(--raise-2)}.verrat-plan button:focus-visible{outline:3px solid var(--lamp)}
.verrat-plan canvas{display:block;width:100%;aspect-ratio:${W}/${H};border-radius:10px}`;

// Grundriss in ein Canvas der Breite px, mit Namen wenn gross
function grundriss(px, gross) {
  const cv = document.createElement('canvas'), k = px / W, c = cv.getContext('2d');
  cv.width = px; cv.height = Math.round(px * H / W);
  c.setTransform(k, 0, 0, k, 0, 0);
  c.fillStyle = '#0b1e23'; c.fillRect(0, 0, W, H);
  const boden = new Path2D();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (KACHEL[y * W + x]) boden.rect(x, y, 1.02, 1.02);
  c.strokeStyle = '#d9c9a4'; c.lineJoin = 'round'; c.lineWidth = gross ? 0.7 : 1.1; c.stroke(boden);
  c.fillStyle = '#4a5553'; c.fill(boden);
  c.save(); c.clip(boden);
  for (const r of RAEUME) { c.fillStyle = FARBE[r.id]; c.fillRect(r.x, r.y, r.w, r.h); }
  c.restore();
  if (gross) {
    c.fillStyle = '#0003';
    for (const m of MOEBEL) c.fillRect(m.x + 0.08, m.y + 0.08, m.w - 0.16, m.h - 0.16);
    c.fillStyle = '#d9c9a4';
    for (const t of TUEREN) t.w > t.h ? c.fillRect(t.x, t.y + 0.4, t.w, 0.2) : c.fillRect(t.x + 0.4, t.y, 0.2, t.h);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 0.4; c.strokeStyle = '#0b1e23'; c.fillStyle = '#fff4d8';
    const s = Math.max(1.35, 11 / k);
    c.font = `800 ${s}px "Segoe UI",system-ui,sans-serif`;
    for (const r of RAEUME) { const x = r.x + r.w / 2, y = r.y + r.h / 2 + (r.id === 'zentrale' ? 3.6 : 0); c.strokeText(r.name, x, y, r.w + 3); c.fillText(r.name, x, y, r.w + 3); }
  }
  return cv;
}

export function createMinimap(app) {
  const { game, bus, hudRoot, fenster } = app;
  const stil = document.createElement('style');
  stil.textContent = CSS;
  const knopf = document.createElement('button');
  knopf.type = 'button'; knopf.className = 'verrat-karte'; knopf.hidden = true;
  knopf.title = 'Karte öffnen (M)'; knopf.setAttribute('aria-label', 'Karte groß öffnen');
  const klein = document.createElement('canvas'), taste = document.createElement('kbd');
  taste.textContent = 'M';
  knopf.append(klein, taste);
  app.root.append(stil); hudRoot.append(knopf);
  const kc = klein.getContext('2d');
  let kBild = null, gBild = null, plan = null, pc = null, text = null, uhr = 0, offen = false, alt = '';

  const mass = (cv, gross, bild) => {
    const px = Math.round(cv.clientWidth * Math.min(2, devicePixelRatio || 1));
    if (!px || (bild && bild.width === px)) return bild;
    const b = grundriss(px, gross);
    cv.width = b.width; cv.height = b.height;
    return b;
  };
  function marke(c, x, y, r, farbe, zeichen) {
    c.beginPath(); c.arc(x, y, r, 0, 7);
    c.fillStyle = farbe; c.fill();
    c.lineWidth = r * 0.3; c.strokeStyle = '#1d1008'; c.stroke();
    if (!zeichen) return;
    c.fillStyle = '#1d1008'; c.fillText(zeichen, x, y + r * 0.08);
  }
  function male(c, bild, gross) {
    const k = bild.width / W, e = bild.width / (gross ? 620 : 150), puls = app.calm ? 0.5 : (Math.sin(game.zeit * 4) + 1) / 2;
    c.drawImage(bild, 0, 0);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${(gross ? 12 : 6) * e}px "Segoe UI",system-ui,sans-serif`;
    const g = game.ich;
    if (g?.aufgaben) for (const a of g.aufgaben) if (!a.fertig) { const s = STATIONEN[AUFGABEN[a.id].orte[a.i]]; marke(c, s.x * k, s.y * k, (gross ? 9 : 4.2) * e, '#ffcf5a', gross ? '!' : ''); }
    if (game.sab) REPARATUR[game.sab.art].forEach((o, i) => {
      if (game.sab.ok[i]) return;
      c.beginPath(); c.arc(o.x * k, o.y * k, (gross ? 13 : 7) * e * (1 + puls * 0.6), 0, 7); c.strokeStyle = '#ff6a4d'; c.globalAlpha = 1 - puls * 0.7; c.lineWidth = 2 * e; c.stroke(); c.globalAlpha = 1;
      marke(c, o.x * k, o.y * k, (gross ? 10 : 5) * e, '#ff6a4d', gross ? '!' : '');
    });
    const m = game.leute.get(game.nr);
    if (!m) return;
    c.beginPath(); c.arc(m.x * k, m.y * k, (gross ? 7 : 4) * e, 0, 7);
    c.fillStyle = '#5fe0ab'; c.fill(); c.lineWidth = (gross ? 3 : 1.8) * e; c.strokeStyle = '#fff'; c.stroke();
  }
  function auf() {
    if (fenster.name === 'karte') return fenster.zu();
    if (game.phase !== 'spiel' || fenster.name) return;
    const f = fenster.auf('karte', () => { plan = pc = gBild = text = null; offen = false; alt = ''; }, { frei: true });
    const box = document.createElement('div'), kopf = document.createElement('header'), h = document.createElement('h2'), zu = document.createElement('button');
    box.className = 'verrat-plan'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Karte vom Bunker');
    zu.type = 'button'; zu.textContent = 'Schließen'; zu.onclick = () => fenster.zu();
    plan = document.createElement('canvas'); pc = plan.getContext('2d'); text = h;
    kopf.append(h, zu); box.append(kopf, plan); f.append(box);
    offen = true; uhr = 0;
  }
  function titel() {
    const m = game.leute.get(game.nr), r = m && raumBei(m.x, m.y), n = (game.ich?.aufgaben ?? []).filter(a => !a.fertig);
    const t = (r ? 'Du bist hier: ' + r.name : 'Du bist im Gang') + (n.length === 1 ? ', offen: ' + ARTEN[AUFGABEN[n[0].id].art] : '');
    if (t !== alt) text.textContent = alt = t;
  }
  const taster = e => {
    if (e.key !== 'm' && e.key !== 'M' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target?.closest?.('input,textarea,select,[contenteditable]') || game.paused || !(game.phase === 'spiel')) return;
    e.preventDefault(); auf();
  };
  const klick = () => { knopf.blur(); auf(); };
  knopf.addEventListener('click', klick);
  addEventListener('keydown', taster);
  return {
    update(dt, real = dt) {
      const zeigen = game.phase === 'spiel';
      if (knopf.hidden === zeigen) { knopf.hidden = !zeigen; uhr = 0; }
      if ((uhr -= real) > 0 || !zeigen) return;
      uhr = 0.08;
      if (offen) { gBild = mass(plan, true, gBild); if (gBild) { male(pc, gBild, true); titel(); } return; }
      kBild = mass(klein, false, kBild);
      if (kBild) male(kc, kBild, false);
    },
    dispose() { removeEventListener('keydown', taster); knopf.remove(); stil.remove(); },
  };
}
