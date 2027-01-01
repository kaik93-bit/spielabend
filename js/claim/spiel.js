// Keller-Claim: baut alle Teile zusammen und hält sie im Takt. Beschreibung: docs/claim.md
import { createBus, N } from './basis.js';
import { createBuehne } from './buehne.js';
import { createFlaechen } from './flaeche.js';
import { createSteuerung } from './steuerung.js';
import { createAbgleich } from './abgleich.js';
import { createSpeicher } from './skins.js';
import { createBild } from './bild.js';
import { createJuice } from './juice.js';
import { createMinimap } from './minimap.js';
import { createHud } from './hud.js';
import { createTon } from './ton.js';

export function start(root, view, send, ui) {
  root.innerHTML = '<canvas class="claim-bild" tabindex="-1" aria-label="Arena von oben"></canvas><canvas class="claim-karte" aria-hidden="true"></canvas><div class="claim-hud"></div>';
  const [canvas, karte, hudRoot] = root.children, bus = createBus();
  const app = {
    root, canvas, karte, hudRoot, bus, c: canvas.getContext('2d', { alpha: false }),
    calm: matchMedia('(prefers-reduced-motion:reduce)').matches,
    game: {
      me: view.me, watch: view.watch, host: view.host, solo: view.solo, phase: view.phase, modus: view.modus, lage: 'start',
      bereit: false, nr: 0, leute: new Map(), gitter: new Uint8Array(N * N), rang: [], krone: 0, rest: 0, zeit: 0, ziel: 0, leben: null, ergebnis: null,
    },
  };
  const parts = [];
  let closed = false, job = 0, last = 0, halt = 0;
  const close = () => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(job);
    for (const p of parts.reverse()) { try { p.dispose?.(); } catch (e) { console.error('Claim aufräumen', e); } }
    bus.clear();
  };
  const add = (name, part) => { parts.push(part); return app[name] = part; };
  // Kurzes Einfrieren bei einem Treffer: nur das Bild steht, das Spiel beim Gastgeber läuft weiter
  app.halt = ms => { if (!app.calm) halt = Math.max(halt, ms / 1000); };
  function loop(now) {
    if (closed) return;
    if (!root.isConnected) return close();
    job = requestAnimationFrame(loop);
    const real = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, real), c = app.c;
    last = now;
    if (app.game.paused && app.game.bereit) return;      // Pause im Raum: das Bild steht
    if (halt > 0) { halt -= real; return; }
    app.game.zeit += dt;
    for (const p of parts) p.update?.(dt, real);
    app.buehne.beginn(c);                                // Größe, Hintergrund, Kamera
    for (const p of parts) p.draw?.(c, dt);              // in Weltmaßen
    app.buehne.schluss(c);                               // zurück zu CSS-Pixeln
    for (const p of parts) p.oben?.(c, dt);              // in CSS-Pixeln über allem
  }
  try {
    // Reihenfolge = Reihenfolge je Bild: erst Stand, dann Kamera, dann von unten nach oben zeichnen
    const abgleich = add('abgleich', createAbgleich(app, view, send, ui));
    add('steuerung', createSteuerung(app));
    add('buehne', createBuehne(app));
    add('speicher', createSpeicher(app));
    add('flaechen', createFlaechen(app));
    add('bild', createBild(app));
    add('juice', createJuice(app));
    add('minimap', createMinimap(app));
    add('ton', createTon(app));
    add('hud', createHud(app, ui));
    abgleich.take(view);
    last = performance.now();
    job = requestAnimationFrame(loop);
    return { update: v => { if (!closed) { app.game.paused = !!v.paused; abgleich.take(v); } }, event: e => { if (!closed) abgleich.event(e); }, close, app };
  } catch (e) { close(); throw e; }
}
