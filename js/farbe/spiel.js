// Keller-Farbchaos: baut alle Teile zusammen und hält sie im Takt. Beschreibung: docs/farbe.md
import { createBus, R } from './basis.js';
import { ARENA } from './arena.js';
import { createEngine } from './engine.js';
import { createStage } from './kulisse.js';
import { createFigures } from './figuren.js';
import { createControls } from './steuerung.js';
import { createBlaster } from './blaster.js';
import { createBalls } from './kugeln.js';
import { createSplats } from './kleckse.js';
import { createSync } from './abgleich.js';
import { createHud } from './hud.js';
import { createEffects } from './effekte.js';
import { createSound } from './ton.js';

export async function start(root, view, send, ui) {
  const canvas = document.createElement('canvas');
  canvas.tabIndex = -1;
  canvas.setAttribute('aria-label', 'Spielfläche');
  root.replaceChildren(canvas);
  const engine = createEngine(root, canvas), bus = createBus();
  const app = {
    root, canvas, engine, bus, arena: ARENA, scene: engine.scene, camera: engine.camera, renderer: engine.renderer,
    calm: matchMedia('(prefers-reduced-motion:reduce)').matches,
    game: {
      phase: view.phase, paused: false, left: 0, total: R.round, me: view.me, watch: view.watch, solo: false, ready: [], players: new Map(), painted: 0,
      locked: false, input: { x: 0, z: 0, fire: false, reload: false }, dash: 1, ammo: { n: R.mag, max: R.mag, reloading: false, k: 1 },
    },
  };
  const parts = [];
  let closed = false, ticked = 0;
  const close = () => {
    if (closed) return;
    closed = true;
    engine.stop();
    for (const p of parts.reverse()) { try { p.dispose(); } catch (e) { console.error('Farbchaos aufräumen', e); } }
    bus.clear();
    engine.dispose();
  };
  const add = (name, part) => { parts.push(part); return app[name] = part; };
  try {
    // Reihenfolge = Reihenfolge je Bild: erst Stand und Bewegung, dann alles, was darauf schaut
    add('stage', await createStage(app));
    const sync = add('sync', createSync(app, view, send, ui));
    add('controls', createControls(app));
    add('figures', await createFigures(app));
    add('blaster', createBlaster(app));
    add('splats', createSplats(app));
    add('balls', createBalls(app));
    add('effects', createEffects(app));
    add('sound', createSound(app));
    add('hud', createHud(app, ui));
    bus.on('phase', e => { if (e.phase === 'bereit' || (e.phase === 'spiel' && !e.first)) app.splats.clear(); });
    sync.take(view);
    engine.start(dt => {
      if (closed) return;
      if (!root.isConnected) return close();
      for (const p of parts) p.update?.(dt);
      const g = app.game, sec = Math.ceil(g.left / 1000);
      if (g.phase === 'spiel' && !g.paused && sec !== ticked && sec > 0 && sec <= 10) bus.emit('tick', { sec });
      ticked = sec;
    });
    return { update: v => { if (!closed) sync.take(v); }, event: e => { if (!closed) sync.event(e); }, close, app };
  } catch (e) { close(); throw e; }
}
