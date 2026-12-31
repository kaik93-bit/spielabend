// Pfand-Chaos: baut alle Teile zusammen und hält sie im Takt. Beschreibung: docs/pfand.md
import { createEngine } from '../farbe/engine.js';
import { createBus, PLAN } from './basis.js';
import { createSzene } from './szene.js';
import { createBerg } from './berg.js';
import { createMaschinen } from './maschinen.js';
import { createTeam } from './team.js';
import { createAbgleich } from './abgleich.js';
import { createGriff } from './griff.js';
import { createJuice } from './juice.js';
import { createHud } from './hud.js';
import { createTon } from './ton.js';

export async function start(root, view, send, ui) {
  root.innerHTML = '<div class="pfand-bild"><canvas tabindex="-1" aria-label="Garage mit Dosenberg"></canvas></div><div class="pfand-hud"></div>';
  const bild = root.firstElementChild, canvas = bild.firstElementChild;
  const engine = createEngine(bild, canvas), bus = createBus(), k = PLAN.kamera;
  engine.camera.fov = k.fov;
  engine.camera.position.set(...k.pos);
  engine.camera.lookAt(...k.ziel);
  engine.camera.updateProjectionMatrix();
  const app = {
    root, bild, canvas, hudRoot: root.lastElementChild, engine, bus, scene: engine.scene, camera: engine.camera, renderer: engine.renderer,
    calm: matchMedia('(prefers-reduced-motion:reduce)').matches,
    game: { me: view.me, watch: view.watch, host: view.host, solo: view.solo, phase: view.phase, s: view.s, geld: view.s.geld, weg: view.s.weg, team: view.team, leute: view.leute, gold: null, fieber: 0, happy: 0, combo: { n: 0, mal: 1, k: 0 }, proSek: { dosen: 0, geld: 0 } },
  };
  const parts = [];
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    engine.stop();
    for (const p of parts.reverse()) { try { p.dispose(); } catch (e) { console.error('Pfand-Chaos aufräumen', e); } }
    bus.clear();
    engine.dispose();
  };
  const add = (name, part) => { parts.push(part); return app[name] = part; };
  try {
    // Reihenfolge = Reihenfolge je Bild: erst Stand, dann alles, was darauf schaut
    const abgleich = add('abgleich', createAbgleich(app, view, send, ui));
    add('szene', await createSzene(app));
    add('berg', await createBerg(app));
    add('maschinen', await createMaschinen(app));
    add('team', await createTeam(app, ui));
    add('griff', createGriff(app));
    add('juice', createJuice(app));
    add('ton', createTon(app));
    add('hud', createHud(app, ui));
    if (!root.isConnected) throw new Error('weg');
    abgleich.take(view);
    engine.start(dt => {
      if (closed) return;
      if (!root.isConnected) return close();
      for (const p of parts) p.update?.(dt);
    });
    return { update: v => { if (!closed) abgleich.take(v); }, event: e => { if (!closed) abgleich.event(e); }, close, app };
  } catch (e) { close(); throw e; }
}
