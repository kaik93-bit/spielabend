// Keller-Verräter: baut alle Teile zusammen und hält sie im Takt. Vertrag: docs/verrat.md
import { createBus } from './basis.js';
import { createAbgleich } from './abgleich.js';
import { createSteuerung } from './steuerung.js';
import { createBuehne } from './buehne.js';
import { createKulisse } from './kulisse.js';
import { createFiguren } from './figuren.js';
import { createEffekte } from './effekte.js';
import { createLicht } from './licht.js';
import { createMinimap } from './minimap.js';
import { createKameras } from './kameras.js';
import { createAufgaben } from './aufgaben.js';
import { createSabotage } from './sabotage.js';
import { createSitzung } from './sitzung.js';
import { createRauswurf } from './rauswurf.js';
import { createHud } from './hud.js';
import { createTon } from './ton.js';

export function start(root, view, send, ui) {
  root.innerHTML = '<canvas class="verrat-bild" tabindex="-1" aria-label="Der Kellerbunker von oben"></canvas><div class="verrat-hud"></div><div class="verrat-fenster" hidden></div><div class="verrat-szene" hidden></div>';
  const [canvas, hudRoot, fensterRoot, szeneRoot] = root.children, bus = createBus();
  let zuFn = null;
  const app = {
    root, canvas, hudRoot, fensterRoot, szeneRoot, bus, c: canvas.getContext('2d', { alpha: false }),
    calm: matchMedia('(prefers-reduced-motion:reduce)').matches,
    // Ein Fenster zur Zeit (Aufgabe, Reparatur, Kamera, Sabotage, Karte). Solange es offen ist, läuft die Figur nicht, außer frei = true.
    fenster: {
      name: null, frei: false,
      // Leert .verrat-fenster, zeigt es und gibt es zurück. beimSchliessen räumt auf.
      auf(name, beimSchliessen, { frei = false } = {}) { this.zu(); this.name = name; this.frei = frei; zuFn = beimSchliessen ?? null; fensterRoot.replaceChildren(); fensterRoot.hidden = false; fensterRoot.dataset.art = name; bus.emit('fenster', { name, auf: true }); return fensterRoot; },
      zu() {
        if (!this.name) return;
        const name = this.name, f = zuFn;
        this.name = null; this.frei = false; zuFn = null;
        try { f?.(); } catch (e) { console.error('Verrat Fenster', e); }
        fensterRoot.hidden = true; fensterRoot.replaceChildren();
        bus.emit('fenster', { name, auf: false });
      },
    },
    game: {
      me: view.me, nr: 0, watch: view.watch, host: view.host, solo: view.solo, bereit: false, paused: !!view.paused, phase: view.phase, rest: 0, zeit: 0, regeln: view.regeln,
      leute: new Map(), saecke: [], kameras: null, ich: null, fortschritt: 0, glockeAb: 0, kameraAn: false, sab: null, sabAb: 0, tuerAb: {}, zu: new Set(),
      sitzung: null, rauswurf: null, ende: null, nah: { nutzen: null, melden: null, einsacken: null, luke: null, tuer: null }, folge: 0, // folge: nr, der ein Geist oder Zuschauer zusieht
    },
  };
  const parts = [];
  let closed = false, job = 0, last = 0;
  const close = () => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(job);
    app.fenster.zu();
    for (const p of parts.reverse()) { try { p.dispose?.(); } catch (e) { console.error('Verrat aufräumen', e); } }
    bus.clear();
  };
  const add = (name, part) => { parts.push(part); return app[name] = part; };
  function loop(now) {
    if (closed) return;
    if (!root.isConnected) return close();
    job = requestAnimationFrame(loop);
    const real = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, real), c = app.c;
    last = now;
    if (app.game.paused) return;          // Pause im Raum: das Bild steht
    app.game.zeit += dt;
    for (const p of parts) p.update?.(dt, real);
    app.buehne.beginn(c);                 // Größe, Hintergrund, Kamera
    for (const p of parts) p.draw?.(c, dt);   // in Weltmaßen
    app.buehne.schluss(c);                // zurück zu CSS-Pixeln
    for (const p of parts) p.oben?.(c, dt);   // in CSS-Pixeln über allem
  }
  try {
    // Reihenfolge = Reihenfolge je Bild: erst Stand und Lenkung, dann Kamera, dann von unten nach oben zeichnen
    const abgleich = add('abgleich', createAbgleich(app, view, send));
    add('steuerung', createSteuerung(app));
    add('buehne', createBuehne(app));
    add('kulisse', createKulisse(app));
    add('figuren', createFiguren(app));
    add('effekte', createEffekte(app));
    add('licht', createLicht(app));
    add('minimap', createMinimap(app));
    add('kameras', createKameras(app));
    add('aufgaben', createAufgaben(app));
    add('sabotage', createSabotage(app));
    add('sitzung', createSitzung(app));
    add('rauswurf', createRauswurf(app));
    add('ton', createTon(app));
    add('hud', createHud(app, ui));
    abgleich.take(view);
    last = performance.now();
    job = requestAnimationFrame(loop);
    return { update: v => { if (!closed) abgleich.take(v); }, event: e => { if (!closed) abgleich.event(e); }, close, app };
  } catch (e) { close(); throw e; }
}
