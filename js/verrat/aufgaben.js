// Keller-Verräter: die sechs Aufgabenfenster. Rahmen, Eingaben und Abschluss hier, je Art eine Datei in aufgaben/. Vertrag: docs/verrat.md
import { R } from './basis.js';
import { ARTEN } from './karte.js';
import kabel from './aufgaben/kabel.js';
import pfand from './aufgaben/pfand.js';
import pin from './aufgaben/pin.js';
import takt from './aufgaben/takt.js';
import muell from './aufgaben/muell.js';
import laden from './aufgaben/laden.js';

const SPIELE = { kabel, pfand, pin, takt, muell, laden };
const GESCHAFFT = 850; // so lange bleibt der Stempel stehen

export function createAufgaben(app) {
  const { bus, game } = app;
  let offen = null; // { s, seit }

  function oeffne({ s, art, schritt = 0 }) {
    const spiel = SPIELE[art];
    if (!spiel) return;
    // Nochmal dieselbe Station (Taste erneut gedrückt): Fenster bleibt, der Gastgeber misst aber neu
    if (offen?.s === s && app.fenster.name === 'aufgabe') { offen.seit = performance.now(); return; }

    const jobs = new Set(), warten = [], ab = [];
    let job = 0, last = performance.now(), geloest = false, gesendet = false, ende = null, taste = null, los = null;
    const sende = () => { if (gesendet || !geloest) return; gesendet = true; bus.emit('ui:sende', { a: 'fertig', s }); bus.emit('aufgabe:schritt', { art }); };
    const raeume = () => {
      cancelAnimationFrame(job);
      ab.forEach(f => f());
      ende?.();
      if (game.phase === 'spiel') sende(); // gelöst und beim Stempel schon zugemacht: zählt trotzdem
      offen = null;
      app.canvas.focus?.({ preventScroll: true });
    };

    const el = app.fenster.auf('aufgabe', raeume);
    el.innerHTML = `<section class="verrat-a-geraet verrat-a-g-${art}${app.calm ? ' verrat-a-ruhig' : ''}" role="dialog" aria-label="${ARTEN[art]}" tabindex="-1">
      <header><div><h2>${ARTEN[art]}</h2><p class="verrat-a-tipp" aria-live="polite"></p></div><button type="button" class="verrat-a-zu" aria-label="Schließen">&#10005;</button></header>
      <div class="verrat-a-feld"></div></section>`;
    const geraet = el.firstElementChild, feld = geraet.querySelector('.verrat-a-feld'), tipp = geraet.querySelector('.verrat-a-tipp');
    offen = { s, seit: performance.now() };
    // Nach dem Aufmachen neu melden: das Schließen eines anderen Fensters hat die Meldung sonst gelöscht
    bus.emit('ui:sende', { a: 'auf', s });
    geraet.querySelector('.verrat-a-zu').addEventListener('click', () => app.fenster.zu());

    const k = {
      feld, schritt, calm: app.calm,
      get aus() { return geloest || game.paused; },
      tipp(t, art_ = '') { tipp.textContent = t; tipp.dataset.art = art_; },
      klang(was) { bus.emit('klang', { was }); },
      lauf(fn) { jobs.add(fn); },                                   // fn(dt in s) jedes Bild, nicht in der Pause
      spaeter(ms, fn) { warten.push({ ms, fn }); },                 // Zeitgeber, der mit dem Fenster endet
      taste(down, up) { taste = down; los = up; },                  // down(e) gibt true zurück, wenn die Taste verbraucht ist
      ende(fn) { ende = fn; },
      // Ziehen mit Maus oder Finger. Bleibt der Zeiger liegen, ist es ein Tippen (kommt als click).
      ziehen(ziel, { start, zug, schluss }) {
        let p = null, gezogen = false;
        ziel.addEventListener('pointerdown', e => {
          gezogen = false;
          if (k.aus || e.button > 0 || start?.(e) === false) return;
          p = { id: e.pointerId, x: e.clientX, y: e.clientY };
          try { ziel.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ }
        });
        ziel.addEventListener('pointermove', e => {
          if (!p || e.pointerId !== p.id || game.paused) return;
          const dx = e.clientX - p.x, dy = e.clientY - p.y;
          if (!gezogen && Math.hypot(dx, dy) < 7) return;
          gezogen = true;
          zug?.(e.clientX, e.clientY, dx, dy);
        });
        const los_ = e => { if (!p || e.pointerId !== p.id) return; p = null; if (gezogen) schluss?.(e.clientX, e.clientY, e.type === 'pointercancel'); };
        ziel.addEventListener('pointerup', los_);
        ziel.addEventListener('pointercancel', los_);
        ziel.addEventListener('click', e => { if (gezogen && e.detail) e.stopImmediatePropagation(); gezogen = false; }, true);
      },
      fertig() {
        if (geloest) return;
        geloest = true;
        const stempel = document.createElement('div');
        stempel.className = 'verrat-a-geschafft';
        stempel.setAttribute('role', 'status');
        stempel.innerHTML = '<b>Geschafft</b>';
        feld.append(stempel);
        k.klang('stempel'); k.klang('fertig');
        // Der Gastgeber nimmt nichts an, was zu schnell geht
        const rest = Math.max(0, R.aufgabeMin + 300 - (performance.now() - offen.seit));
        k.spaeter(Math.max(GESCHAFFT, rest), () => { sende(); app.fenster.zu(); });
      },
    };

    // Tasten: im Fenster verbraucht, damit sie nicht als Spielsteuerung gelten. Tippen in ein Feld bleibt unberührt.
    const meine = e => { const t = e.target; return (t === document.body || app.root.contains(t)) && !t.closest?.('input,textarea,select'); };
    const unten = e => {
      if (!meine(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); app.fenster.zu(); return; }
      if (e.key === 'Tab') return e.stopPropagation();
      const knopf = e.key === 'Enter' || e.key === ' ';
      if (!game.paused && !geloest && taste?.(e)) { e.preventDefault(); e.stopPropagation(); }
      else if (knopf || e.key.length === 1) { e.stopPropagation(); if (knopf && (e.repeat || geloest)) e.preventDefault(); }
    };
    const oben = e => { if (meine(e)) los?.(e); };
    addEventListener('keydown', unten, true);
    addEventListener('keyup', oben, true);
    ab.push(() => { removeEventListener('keydown', unten, true); removeEventListener('keyup', oben, true); });

    function bild(now) {
      job = requestAnimationFrame(bild);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (geraet.inert !== game.paused) geraet.inert = game.paused;
      if (game.paused) return;
      for (const fn of jobs) fn(dt);
      for (let i = warten.length - 1; i >= 0; i--) if ((warten[i].ms -= dt * 1000) <= 0) warten.splice(i, 1)[0].fn();
    }
    job = requestAnimationFrame(bild);
    geraet.focus({ preventScroll: true });
    spiel(k);
    k.klang('klick');
  }

  const stopp = bus.on('auf', e => { if (e.typ === 'aufgabe') oeffne(e); });
  return { dispose() { stopp(); if (app.fenster.name === 'aufgabe') app.fenster.zu(); } };
}
