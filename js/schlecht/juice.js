// „Schlechte Antwort gewinnt“: Game-Juice. Wackeln, Pulsen, schwebende Punkte und Konfetti. Alles verschwindet mit 'ende'.
// Von den Karten wird nur die äußere [data-seite] bewegt, und nur über translate/scale (stört kein transform).

let library = null; // canvas-confetti, erst beim ersten Bedarf
const loadConfetti = () => library ??= import('canvas-confetti').then(m => m.default, () => null);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createJuice(el, stand) {
  let alive = true, layer = null, canvas = null, fire = null, show = 0; // show: zählt Duelle, Verspätetes verfällt
  const timers = new Set(), frames = new Set(), motions = new Set();

  const later = (ms, fn) => {
    const id = setTimeout(() => { timers.delete(id); if (alive) fn(); }, ms);
    timers.add(id);
  };
  const nextFrame = fn => {
    const id = requestAnimationFrame(() => { frames.delete(id); if (alive) fn(); });
    frames.add(id);
  };
  const seen = node => !!node && node.getClientRects().length > 0;
  const card = side => el.querySelector(`[data-seite="${side}"]`);
  const move = (node, keys, options) => {
    if (!node?.animate) return null;
    const a = node.animate(keys, options);
    motions.add(a);
    a.addEventListener('finish', () => motions.delete(a));
    return a;
  };

  function shake(node, px) {
    if (calm() || !seen(node)) return;
    const d = innerWidth < 600 ? Math.min(px, 7) : px; // am Handy ist wenig Rand
    move(node, [0, -1, 1, -0.8, 0.7, -0.45, 0.25, 0].map(k => ({ translate: `${k * d}px 0` })), { duration: 340 + px * 14, easing: 'linear' });
  }

  function ebene() {
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'schlecht-ebene';
      layer.setAttribute('aria-hidden', 'true');
      document.body.append(layer);
    }
    return layer;
  }
  const field = () => el.querySelector('.schlecht') ?? el;

  // ---- Schwebende Punkte ----
  // Zeile in der Spielerliste, wenn sie wirklich zu sehen ist, sonst die Karte
  function anchor(id, side) {
    const row = document.querySelector(`#players [data-pid="${CSS.escape(String(id))}"]`);
    if (seen(row)) {
      const r = row.getBoundingClientRect(), box = document.querySelector('#players').getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (x > box.left && x < box.right && y > box.top && y < box.bottom) return { x: r.right - 6, y, row: true };
    }
    const c = card(side);
    if (!seen(c)) return null;
    const r = c.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + 34, row: false };
  }
  function badge({ id, gain, side }) {
    const at = anchor(id, side);
    if (!at) return;
    const b = document.createElement('span');
    b.className = `schlecht-plus${gain >= 150 ? ' gross' : ''}`;
    b.textContent = `+${gain}`;
    b.dataset.fuer = id;
    ebene().append(b);
    const w = b.offsetWidth, h = b.offsetHeight;
    const head = document.querySelector('.bar')?.getBoundingClientRect().bottom ?? 0;
    const left = Math.max(4, Math.min(innerWidth - w - 4, at.row ? at.x - w : at.x - w / 2));
    const top = Math.max(head + 2, Math.min(innerHeight - h - 4, at.y - h / 2));
    b.style.left = `${left}px`;
    b.style.top = `${top}px`;
    const rise = Math.max(0, Math.min(26, top - head - 2)); // nie in die Kopfzeile
    const keys = calm()
      ? [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
      : [{ opacity: 0, translate: '0 8px', scale: 0.4 }, { opacity: 1, translate: '0 0', scale: 1.18, offset: 0.12 },
        { opacity: 1, translate: `0 ${-rise * 0.3}px`, scale: 1, offset: 0.25 },
        { opacity: 1, translate: `0 ${-rise * 0.75}px`, offset: 0.8 }, { opacity: 0, translate: `0 ${-rise}px` }];
    move(b, keys, { duration: 2600, fill: 'forwards', easing: 'ease-out' })?.addEventListener('finish', () => b.remove());
  }

  // ---- Blitz beim Sweep: liegt nur über dem Spielfeld ----
  function flash() {
    const box = field().getBoundingClientRect();
    if (calm() || box.width < 1) return;
    const f = document.createElement('div');
    f.className = 'schlecht-blitz';
    Object.assign(f.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    ebene().append(f);
    // ein heller Schlag, danach glimmt nur noch der Rand zweimal nach (kein Flackern)
    move(f, [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 0.2, offset: 0.35 }, { opacity: 0.6, offset: 0.6 }, { opacity: 0 }],
      { duration: 1300, fill: 'forwards', easing: 'ease-out' })?.addEventListener('finish', () => f.remove());
  }

  // ---- Konfetti ----
  async function confetti(e) {
    const mine = e.me === 'sieg', nr = show;
    const lib = await loadConfetti();
    if (!lib || !alive || nr !== show || calm() || document.hidden) return;
    const box = field().getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'schlecht-konfetti';
      ebene().append(canvas);
      fire = lib.create(canvas, { useWorker: false, resize: false });
    }
    // Nur über dem Spielfeld, damit Kopfzeile und Spalte frei bleiben
    Object.assign(canvas.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    canvas.width = Math.round(box.width);
    canvas.height = Math.round(box.height);
    const target = card(e.winner);
    let origin = { x: e.winner ? 0.75 : 0.25, y: 0.6 };
    if (seen(target)) {
      const r = target.getBoundingClientRect(), clamp = v => Math.max(0.05, Math.min(0.95, v));
      origin = { x: clamp((r.left + r.width / 2 - box.left) / box.width), y: clamp((r.top + r.height * 0.3 - box.top) / box.height) };
    }
    const css = getComputedStyle(document.documentElement), colors = ['--sofa', '--mint', '--lamp', '--green'].map(n => css.getPropertyValue(n).trim()).filter(Boolean);
    const burst = o => fire({ origin, colors, ticks: 170, gravity: 1.1, disableForReducedMotion: true, ...o });
    const sides = (n, speed) => {
      burst({ particleCount: n, angle: 60, spread: 60, origin: { x: 0, y: 0.85 }, startVelocity: speed });
      burst({ particleCount: n, angle: 120, spread: 60, origin: { x: 1, y: 0.85 }, startVelocity: speed });
    };
    if (e.walkover) return burst({ particleCount: mine ? 30 : 16, spread: 50, startVelocity: 20, scalar: 0.8 });
    if (mine) burst({ particleCount: 120, spread: 85, startVelocity: 38 });
    else burst({ particleCount: 36, spread: 60, startVelocity: 24, scalar: 0.85 });
    if (mine) later(220, () => sides(40, 46));
    if (e.sweep) {
      later(420, () => sides(mine ? 70 : 45, 50));
      later(800, () => burst({ particleCount: mine ? 80 : 45, spread: 360, startVelocity: 28, gravity: 0.7, shapes: ['star'], scalar: 1.2, origin: { x: 0.5, y: 0.4 } }));
      later(1150, () => sides(mine ? 50 : 30, 42));
    }
  }

  function clearShow() { // neues Duell: nichts vom alten Jubel mitnehmen
    show++;
    for (const id of timers) clearTimeout(id);
    timers.clear();
    fire?.reset();
    layer?.querySelector('.schlecht-blitz')?.remove();
  }

  stand.on('stand', ({ view, old }) => {
    // Hover-Lift der Karten nur, solange ich wählen kann (css/games/schlecht-juice.css)
    el.toggleAttribute('data-schlecht-wahl', view.phase === 'wahl' && !!view.can && view.choice === null);
    if (old && (old.phase !== view.phase || old.at !== view.at) && view.phase !== 'aufloesung') clearShow();
  });

  stand.on('ui:fehler', () => shake(el.querySelector('.schlecht-box'), 8));

  stand.on('sekunde', () => { // Abschicken-Knopf drängelt, solange noch etwas fehlt
    const v = stand.view;
    if (v.phase !== 'schreiben' || v.watch || calm() || !v.tasks.some(t => t.text === null)) return;
    for (const b of el.querySelectorAll('.schlecht-los')) {
      if (b.disabled || !seen(b)) continue;
      move(b, [
        { scale: 1, boxShadow: '0 0 0 0 var(--lamp)' },
        { scale: 1.06, offset: 0.25 },
        { scale: 1, boxShadow: '0 0 0 12px #0000' },
      ], { duration: 700, easing: 'ease-out' });
    }
  });

  stand.on('aufdecken', ({ side }) => nextFrame(() => { // Karte knallt von ihrer Seite herein und wackelt nach
    const c = card(side);
    if (calm() || !seen(c)) return;
    const d = (side ? 1 : -1) * (innerWidth < 600 ? 7 : 22);
    move(c, [
      { translate: `${d}px 0`, scale: 0.9 },
      { translate: `${-d * 0.3}px -6px`, scale: 1.05, offset: 0.4 },
      { translate: `${d * 0.18}px 0`, scale: 0.98, offset: 0.62 },
      { translate: `${-d * 0.08}px 0`, scale: 1.01, offset: 0.8 },
      { translate: '0 0', scale: 1 },
    ], { duration: 520, easing: 'ease-out' });
  }));

  stand.on('ergebnis', e => {
    const nr = show;
    later(320, () => { // gleichzeitig mit dem Tusch aus ton.js
      if (e.tie) { shake(card(0), 6); shake(card(1), 6); return; }
      if (e.walkover) return void confetti(e);
      const winner = card(e.winner);
      if (!calm() && seen(winner)) {
        const top = e.sweep ? 1.07 : 1.04;
        move(winner, [{ scale: 1 }, { scale: top, offset: 0.35 }, { scale: 0.99, offset: 0.65 }, { scale: 1 }], { duration: 560, easing: 'ease-out' });
      }
      shake(card(1 - e.winner), e.sweep ? 12 : 6);
      if (e.sweep) {
        later(440, () => { // zum Trommelschlag
          if (nr !== show) return;
          flash();
          shake(el.querySelector('.schlecht-vs'), 14);
          confetti(e);
        });
      } else confetti(e);
    });
  });

  // Erst im nächsten Bild messen: die Liste sortiert sich gerade um
  stand.on('punkte', p => nextFrame(() => { if (!document.hidden) badge(p); }));

  stand.on('ende', () => {
    alive = false;
    for (const id of timers) clearTimeout(id);
    for (const id of frames) cancelAnimationFrame(id);
    for (const a of motions) a.cancel();
    timers.clear();
    frames.clear();
    motions.clear();
    fire?.reset();
    layer?.remove();
    el.removeAttribute('data-schlecht-wahl');
    layer = canvas = fire = null;
  });
}
