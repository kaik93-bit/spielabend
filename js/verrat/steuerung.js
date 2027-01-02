// Keller-Verräter: Laufen mit Tasten oder Finger, dazu die Tasten für alle Taten. Schreibt x, y, links, laeuft der eigenen Figur. Vertrag: docs/verrat.md
import { R, naeher } from './basis.js';
import { LUKEN, bewege } from './karte.js';

const LAUF = { KeyW: [0, -1], ArrowUp: [0, -1], KeyD: [1, 0], ArrowRight: [1, 0], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0] };
const TATEN = { KeyE: 'nutzen', Space: 'nutzen', KeyR: 'melden', KeyQ: 'einsacken', KeyF: 'luke', KeyV: 'luke', KeyC: 'sabotage', Tab: 'sabotage' };
const GEISTER = { KeyQ: 'licht', KeyF: 'knarren', KeyV: 'knarren', KeyR: 'folgen', KeyT: 'folgen' };
const HUB = 52;          // px, so weit reicht der Stick
const RUHE = 8;          // px, kleinere Fingerbewegungen zählen nicht
const FELD = 'input,textarea,select,[contenteditable=""],[contenteditable=true]';
const KNOPF = 'button,a,label,summary,[role=button],' + FELD;

// Luke im selben Netz, die am besten in Richtung x, y liegt (null = dort ist keine)
export function lukeIn(von, x, y) {
  const a = LUKEN[von], l = Math.hypot(x, y);
  let best = null, wert = 0.25; // mindestens grob die Richtung
  if (!a || !l) return null;
  for (const b of LUKEN) {
    if (b === a || b.netz !== a.netz) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), w = (dx * x + dy * y) / (d * l) - d * 0.002;
    if (w > wert) { wert = w; best = b.id; }
  }
  return best;
}

export function createSteuerung(app) {
  const { canvas, root, bus, game, fenster } = app, stopp = new AbortController(), o = { signal: stopp.signal };
  const unten = new Set();
  let finger = -1, fx = 0, fy = 0, hx = 0, hy = 0, links = 0, oben = 0, schau = 0; // Finger jetzt, Aufsetzpunkt, Ecke des Bildes
  let gewischt = false, geuebt = false;                                          // Stick in der Luke schon benutzt; Stick je benutzt
  const grob = matchMedia('(pointer:coarse)').matches;

  const ich = () => game.leute.get(game.nr);
  const laufzeit = () => (game.phase === 'lobby' || game.phase === 'spiel') && !game.watch && !game.paused;
  const offen = () => !fenster.name || fenster.frei;
  const inLuke = () => game.phase === 'spiel' && game.ich?.lebt && game.ich.luke !== null && game.ich.luke !== undefined;
  const tippt = e => !!(e?.target?.closest?.(FELD) || document.activeElement?.matches?.(FELD));
  const leer = () => { unten.clear(); finger = -1; };
  // ---- Zuschauen: Geister fliegen über jemandem mit, Zuschauer ohne Figur lenken nur die Kamera ----
  const schautZu = () => game.phase === 'spiel' && !game.paused && !game.ich?.lebt;
  const ziele = () => [...game.leute.values()].filter(p => p.lebt && !p.ich && p.nr !== game.nr).sort((a, b) => a.nr - b.nr);
  function folge(e) { // { nr } jemand Bestimmtes, { aus } loslassen, sonst { dir } weiter oder zurück
    if (!schautZu()) return;
    if (e.aus) { game.folge = 0; return; }
    const l = ziele(), m = ich(), da = game.folge || (m ? 0 : app.buehne.ziel);
    if (!l.length) { game.folge = 0; return; }
    if (e.nr) { if (l.some(p => p.nr === e.nr)) game.folge = e.nr; return; }
    const i = l.findIndex(p => p.nr === da);
    if (i >= 0) game.folge = l[(i + (e.dir ?? 1) + l.length) % l.length].nr;
    else game.folge = (m ? l.reduce((a, b) => Math.hypot(b.x - m.x, b.y - m.y) < Math.hypot(a.x - m.x, a.y - m.y) ? b : a) : l[0]).nr; // zuerst, wer am nächsten ist
  }
  const abFolge = bus.on('ui:tat', e => { if (e.was === 'folgen') folge(e); });
  function pflege() { // wer nicht mehr da ist, wird abgelöst
    if (!game.folge) return;
    if (game.ich?.lebt || ['lobby', 'rollen', 'ende'].includes(game.phase)) { game.folge = 0; return; }
    if (game.phase === 'spiel' && !ziele().some(p => p.nr === game.folge)) game.folge = (ziele().find(p => p.nr > game.folge) ?? ziele()[0])?.nr ?? 0;
  }
  function flieg(m, dt) { // schwebt über dem Kopf mit
    const p = game.leute.get(game.folge), x = p.x, y = p.y - 1.25, dx = x - m.x, dy = y - m.y, d = Math.hypot(dx, dy);
    if (d < 0.01) return;
    const s = Math.min(naeher(0, d, 9, dt), R.flug * dt);
    [m.x, m.y] = bewege(m.x, m.y, dx / d * s, dy / d * s, game.zu, true);
    if (Math.abs(dx) > 0.15) m.links = dx < 0;
  }
  function wechsle(x, y) { const id = lukeIn(game.ich.luke, x, y); if (id !== null) bus.emit('ui:sende', { a: 'luke', id }); }

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || tippt(e)) return;
    if (e.code === 'Escape') { if (fenster.name) { e.preventDefault(); fenster.zu(); } return; }
    if (schautZu() && offen() && GEISTER[e.code]) { e.preventDefault(); if (!e.repeat) bus.emit('ui:tat', { was: GEISTER[e.code], dir: e.code === 'KeyT' ? -1 : 1 }); return; }
    if (!laufzeit() || !offen()) return;
    const r = LAUF[e.code];
    if (r) {
      e.preventDefault(); // sonst scrollt die Seite
      unten.add(e.code);
      if (!e.repeat && inLuke()) wechsle(r[0], r[1]);
      return;
    }
    const was = TATEN[e.code];
    if (!was || game.phase !== 'spiel') return;
    if (e.code === 'Space' && document.activeElement?.matches?.('button:focus-visible,a:focus-visible')) return; // mit der Tastatur angewählter Knopf
    if (e.code === 'Tab' && (e.shiftKey || game.ich?.rolle !== 'verraeter')) return;                             // sonst normal weiterspringen
    e.preventDefault();
    if (e.repeat) return;
    if (was === 'sabotage' && fenster.name === 'sabotage') fenster.zu(); else bus.emit('ui:tat', { was });
  }, o);
  addEventListener('keyup', e => unten.delete(e.code), o);
  addEventListener('blur', leer, o);
  document.addEventListener('visibilitychange', () => { if (document.hidden) leer(); }, o);
  document.addEventListener('focusin', e => { if (e.target?.matches?.(FELD)) leer(); }, o);

  // Liegender Sack unter dem Zeiger. Kleine Säcke auf dem Handy bekommen mindestens 26 px Umkreis
  const tippbar = () => game.phase === 'spiel' && laufzeit() && offen() && game.ich?.lebt && !inLuke();
  function sackBei(e) {
    if (e.target !== canvas || !tippbar()) return null;
    const r = canvas.getBoundingClientRect(), [x, y] = app.buehne.zuWelt(e.clientX - r.left, e.clientY - r.top);
    let best = null, d = Math.max(0.8, 26 / app.buehne.kamera.zoom);
    for (const s of game.saecke) { const l = Math.hypot(s.x + 0.18 - x, s.y - 0.4 - y); if (l < d) { d = l; best = s.id; } }
    return best;
  }
  // Als Geist oder Zuschauer: die Figur unter dem Zeiger
  function personBei(e) {
    if (e.target !== canvas || !schautZu() || !offen()) return null;
    const r = canvas.getBoundingClientRect(), [x, y] = app.buehne.zuWelt(e.clientX - r.left, e.clientY - r.top);
    let best = null, d = Math.max(0.8, 26 / app.buehne.kamera.zoom);
    for (const p of ziele()) { const l = Math.hypot(p.x - x, p.y - 0.55 - y); if (l < d) { d = l; best = p.nr; } }
    return best;
  }
  const treffer = e => { const id = sackBei(e); if (id !== null) return { was: 'melden', id }; const nr = personBei(e); return nr === null ? null : { was: 'folgen', nr }; };
  // Maus: sofort. Finger: erst beim Loslassen und nur ohne Wischen, sonst meldet man beim Lenken aus Versehen
  const tipp = { finger: -1, tat: null, x: 0, y: 0, t: 0 };
  root.addEventListener('pointerdown', e => {
    const tat = e.button === 0 ? treffer(e) : null;
    if (!tat) return;
    if (e.pointerType === 'mouse') bus.emit('ui:tat', tat); else Object.assign(tipp, { finger: e.pointerId, tat, x: e.clientX, y: e.clientY, t: e.timeStamp });
  }, o);
  addEventListener('pointerup', e => {
    if (e.pointerId !== tipp.finger) return;
    tipp.finger = -1;
    if ((tipp.tat.was === 'melden' ? tippbar() : schautZu() && offen()) && e.timeStamp - tipp.t < 450 && Math.hypot(e.clientX - tipp.x, e.clientY - tipp.y) < 12) bus.emit('ui:tat', tipp.tat);
  }, o);
  addEventListener('pointercancel', e => { if (e.pointerId === tipp.finger) tipp.finger = -1; }, o);
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') canvas.style.cursor = treffer(e) ? 'pointer' : ''; }, o);

  root.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || finger >= 0 || !laufzeit() || !offen() || e.target.closest?.(KNOPF + ',.verrat-fenster > *')) return;
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (x > r.width * 0.55 || y < r.height * 0.25) return;
    links = r.left; oben = r.top;
    finger = e.pointerId; gewischt = false;
    fx = hx = x; fy = hy = y;
  }, o);
  addEventListener('pointermove', e => {
    if (e.pointerId !== finger) return;
    fx = e.clientX - links; fy = e.clientY - oben;
    const dx = fx - hx, dy = fy - hy, l = Math.hypot(dx, dy);
    if (l > HUB * 1.5) { hx = fx - dx / l * HUB * 1.5; hy = fy - dy / l * HUB * 1.5; } // der Kreis kommt nach
  }, o);
  const los = e => { if (e.pointerId === finger) finger = -1; };
  addEventListener('pointerup', los, o);
  addEventListener('pointercancel', los, o);
  canvas.addEventListener('contextmenu', e => e.preventDefault(), o);
  canvas.style.touchAction = 'none';

  return {
    update(dt) {
      schau += ((finger >= 0 ? 1 : 0) - schau) * Math.min(1, dt * 14);
      const m = ich();
      pflege();
      if (!m) return;
      if (!laufzeit() || !offen()) { finger = -1; m.laeuft = false; return; }
      let x = 0, y = 0;
      for (const t of unten) { const r = LAUF[t]; x += r[0]; y += r[1]; }
      x = Math.sign(x); y = Math.sign(y); // W und Pfeil hoch zusammen zählen einmal
      let l = Math.hypot(x, y), kraft = 1;
      if (!l && finger >= 0) {
        x = fx - hx; y = fy - hy; l = Math.hypot(x, y);
        if (l < RUHE) { l = 0; gewischt = false; } else { geuebt = true; kraft = Math.min(1, 0.35 + 0.65 * (l - RUHE) / (HUB * 0.7 - RUHE)); }
      }
      if (inLuke()) {
        m.laeuft = false;
        if (l && finger >= 0 && !gewischt && l > HUB * 0.6) { gewischt = true; wechsle(x, y); }
        return;
      }
      if (!l) { m.laeuft = false; if (game.folge && !m.lebt && game.phase === 'spiel') flieg(m, dt); return; }
      game.folge = 0; // wer sich bewegt, fliegt wieder allein
      const s = (m.lebt ? R.tempo : R.geist) * kraft * dt, ax = m.x, ay = m.y, p = bewege(ax, ay, x / l * s, y / l * s, game.zu, !m.lebt);
      m.x = p[0]; m.y = p[1];
      m.laeuft = Math.hypot(m.x - ax, m.y - ay) > s * 0.15; // gegen die Wand drücken ist kein Laufen
      if (Math.abs(x) > l * 0.1) m.links = x < 0;
    },
    // Stick unter dem Finger, bis zum ersten Mal blass als Hinweis
    oben(c) {
      const wink = grob && !geuebt && finger < 0 && game.phase === 'spiel' && !game.watch && offen() ? 0.22 : 0, a = Math.max(schau * 0.55, wink);
      if (a < 0.02) return;
      const still = a === wink, kx = still ? 84 : hx, ky = still ? app.buehne.h - 92 : hy;
      let dx = still ? 0 : fx - hx, dy = still ? 0 : fy - hy;
      const l = Math.hypot(dx, dy);
      if (l > HUB) { dx *= HUB / l; dy *= HUB / l; }
      c.globalAlpha = a;
      c.lineWidth = 2.5; c.strokeStyle = '#f2f8f7'; c.fillStyle = '#0b2024';
      c.beginPath(); c.arc(kx, ky, HUB, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = a * 0.5; c.fill();
      c.globalAlpha = a; c.fillStyle = '#ffb454';
      c.beginPath(); c.arc(kx + dx, ky + dy, 21, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
    },
    dispose() { abFolge(); stopp.abort(); leer(); },
  };
}
