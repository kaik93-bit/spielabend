// Pfand-Chaos: das eigene Zugreifen. Klick, Tipp oder Leertaste, Halten greift langsamer weiter, Combo, Bonus-Ladung.
// Jeder Griff erscheint sofort lokal (Ereignis „griff“), gesammelt geht er höchstens alle 150 ms an den Gastgeber.
import * as THREE from 'three';
import { PLAN } from './basis.js';
import { BERG, FIEBER, HAPPY, COMBO_PAUSE, griff, griffMs, comboMal, comboMax, team, sackMal, wert } from './zahlen.js';

const HALTEN = 0.45;      // gedrückt halten: Anteil am Höchsttempo
const HALT_COMBO = 1.5;   // so weit baut Halten die Combo höchstens auf
const SENDEN = 150;       // ms zwischen zwei Nachrichten
const GOLD_PX = 44;       // mindestens so groß ist die Trefferfläche der Gold-Dose (Radius in Bildpunkten)
const TIPPFELD = 'input,textarea,select,[contenteditable],[role="textbox"]';
const KNOPF = 'button,a[href],summary,[role="button"],[role="tab"]';

export function createGriff(app) {
  const { bus, game, canvas, camera } = app;
  const finger = new Set(), v = new THREE.Vector3();
  let taste = false, bereit = 0, vorgemerkt = false, halt = 0; // halt: nächster Griff durchs Gedrückthalten
  let n = 0, ende = 0, zaehler = 0, offen = 0, gesendet = 0, goldId = null, goldZeit = 0;

  const darf = () => !game.watch && game.phase === 'sammeln' && app.root.isConnected;
  const jetzt = () => performance.now();

  function ort() {
    const p = app.berg?.punkt?.(Math.random());
    if (p && Number.isFinite(p[0] + p[1] + p[2])) return [p[0], p[1], p[2]];
    const b = PLAN.berg;
    return [b.x + 1 + Math.random() * 5, 0.6 + Math.random() * 2.6, b.z + 4 + Math.random() * 2.5];
  }

  function comboAus() {
    if (!n) return;
    const alt = n;
    n = 0; game.combo.n = 0; game.combo.mal = 1; game.combo.k = 0;
    bus.emit('combo-weg', { n: alt });
  }

  function greife(t, gehalten) {
    const s = game.s, rest = BERG - game.weg;
    if (rest <= 0) return;
    bereit = t + griffMs(s);
    halt = t + griffMs(s) / HALTEN;
    // Combo: schnelles Klicken baut auf, Halten nur bis HALT_COMBO und frischt Höheres nicht auf
    const zuHoch = gehalten && n && comboMal(s, n) > HALT_COMBO;
    if (!zuHoch) {
      if (!gehalten || comboMal(s, n + 1) <= HALT_COMBO + 1e-6) n++;
      ende = t + COMBO_PAUSE;
    }
    const mal = comboMal(s, n);
    const sack = sackMal(s) > 0 && ++zaehler % 5 === 0;
    const dosen = Math.min(rest, griff(s) * mal * team(game.leute) * (sack ? 1 + sackMal(s) : 1));
    const geld = dosen * wert(s) * (game.fieber > 0 ? FIEBER : 1) * (game.happy > 0 ? HAPPY : 1);
    offen++;
    game.combo.n = n; game.combo.mal = mal;
    game.combo.k = Math.max(0, (ende - t) / COMBO_PAUSE);
    bus.emit('griff', { id: game.me, me: true, dosen, geld, n, mal, sack, von: ort() });
    bus.emit('combo', { n, mal, max: mal >= comboMax(s) });
    senden(t);
  }

  // Ein Klick oder Tastendruck: sofort greifen, sonst kurz vormerken
  function los() {
    if (!darf()) return;
    const t = jetzt();
    if (t >= bereit) greife(t, false); else vorgemerkt = true;
  }

  function senden(t) {
    if (!offen || t - gesendet < SENDEN) return;
    gesendet = t;
    app.abgleich?.send({ a: 'griff', n: offen, c: n }); // c: eigene Combo, Halten baut sie nicht weiter auf
    offen = 0;
  }

  // ---- Gold-Dose: Abstand auf dem Bildschirm, großzügig ----
  function goldTreffer(x, y) {
    const g = game.gold;
    if (!g || !PLAN.gold[g.platz]) return false;
    const p = app.juice?.goldOrt?.() ?? v.set(PLAN.gold[g.platz][0], 0.35, PLAN.gold[g.platz][1]);
    const r = canvas.getBoundingClientRect(), weit = camera.position.distanceTo(p);
    v.copy(p).project(camera);
    if (v.z > 1) return false;
    const px = r.left + (v.x + 1) / 2 * r.width, py = r.top + (1 - v.y) / 2 * r.height;
    const radius = Math.max(GOLD_PX, 0.6 * r.height / (2 * weit * Math.tan(camera.fov * Math.PI / 360)));
    return Math.hypot(x - px, y - py) <= radius;
  }
  function goldNehmen() {
    const t = jetzt(), id = game.gold.id;
    if (id === goldId && t - goldZeit < 1000) return; // schon gemeldet
    goldId = id; goldZeit = t;
    bus.emit('ui:gold', { id });
  }

  // ---- Zeiger ----
  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault(); // kein Markieren, kein Doppeltipp-Zoom
    canvas.focus({ preventScroll: true }); // Leertaste gehört danach wieder dem Spiel
    if (!game.watch && goldTreffer(e.clientX, e.clientY)) { goldNehmen(); return; }
    if (!darf()) return;
    finger.add(e.pointerId);
    app.juice?.tipp?.(e.clientX, e.clientY);
    halt = jetzt() + griffMs(game.s) / HALTEN;
    los();
  }
  const onUp = e => finger.delete(e.pointerId);
  function onMove(e) {
    if (e.pointerType === 'mouse') canvas.style.cursor = !game.watch && goldTreffer(e.clientX, e.clientY) ? 'pointer' : darf() ? 'grab' : '';
  }
  const stopp = e => e.preventDefault();

  // ---- Leertaste ----
  function meins(e) {
    const z = e.target;
    if (!(z instanceof Element)) return true;
    if (z.closest(TIPPFELD)) return false;
    const knopf = z.closest(KNOPF);
    // Ein mit der Maus gedrückter Shop-Knopf behält den Fokus: dort würde die Leertaste sonst ungewollt kaufen
    return !knopf || (app.root.contains(knopf) && !knopf.matches(':focus-visible'));
  }
  function onKey(e) {
    if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey || !app.root.isConnected || !app.root.clientWidth || !meins(e)) return;
    e.preventDefault(); // Seite scrollt nicht, fokussierter Knopf löst nicht aus
    if (e.repeat || taste) return;
    taste = true;
    halt = jetzt() + griffMs(game.s) / HALTEN;
    los();
  }
  function onKeyUp(e) {
    if (e.code !== 'Space' || !taste) return;
    e.preventDefault();
    taste = false;
  }
  const loslassen = () => { finger.clear(); taste = false; vorgemerkt = false; };

  const hoerer = [
    [canvas, 'pointerdown', onDown], [canvas, 'pointermove', onMove],
    [canvas, 'dblclick', stopp], [canvas, 'contextmenu', stopp], [canvas, 'touchend', stopp, { passive: false }],
    [window, 'pointerup', onUp], [window, 'pointercancel', onUp],
    [window, 'keydown', onKey], [window, 'keyup', onKeyUp],
    [window, 'blur', loslassen], [document, 'visibilitychange', loslassen],
  ];
  for (const [ziel, art, fn, opt] of hoerer) ziel.addEventListener(art, fn, opt);
  const offs = ['neu', 'lieferung'].map(name => bus.on(name, () => { zaehler = 0; offen = 0; vorgemerkt = false; comboAus(); }));

  return {
    los,
    update() {
      const t = jetzt();
      if (!darf()) vorgemerkt = false;
      else if (t >= bereit) {
        if (vorgemerkt) { vorgemerkt = false; greife(t, false); }
        else if ((finger.size || taste) && t >= halt) greife(t, true);
      }
      if (n) {
        const k = (ende - t) / COMBO_PAUSE;
        if (k <= 0) {
          comboAus();
        } else game.combo.k = k;
      }
      senden(t);
    },
    dispose() {
      for (const [ziel, art, fn, opt] of hoerer) ziel.removeEventListener(art, fn, opt);
      for (const off of offs) off();
      canvas.style.cursor = '';
      loslassen();
    },
  };
}
