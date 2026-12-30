// Schätz-Duell: Game-Juice. Wackeln, Pulsen, schwebende Punkte und Konfetti. Alles verschwindet mit 'ende'.
// Von den Karten wird nur die äußere [data-karte] bewegt, und nur über translate/scale (stört kein transform).

let library = null; // canvas-confetti, erst beim ersten Bedarf
const loadConfetti = () => library ??= import('canvas-confetti').then(m => m.default, () => null);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const PLOPP = 1150; // ms nach 'wahr': gleichzeitig mit dem Plopp aus ton.js

export function createJuice(el, stand) {
  let alive = true, layer = null, canvas = null, fire = null;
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
  const card = id => el.querySelector(`[data-karte="${CSS.escape(String(id))}"]`);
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
      layer.className = 'schaetz-ebene';
      layer.setAttribute('aria-hidden', 'true');
      document.body.append(layer);
    }
    return layer;
  }

  // ---- Schwebende Punkte ----
  // Zeile in der Spielerliste, wenn sie wirklich zu sehen ist, sonst die Karte
  function anchor(id) {
    const row = document.querySelector(`#players [data-pid="${CSS.escape(String(id))}"]`);
    if (seen(row)) {
      const r = row.getBoundingClientRect(), box = document.querySelector('#players').getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (x > box.left && x < box.right && y > box.top && y < box.bottom) return { x: r.right - 6, y, side: true };
    }
    const c = card(id);
    if (!seen(c)) return null;
    const r = c.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + 42, side: false };
  }
  function badge({ id, gain, exact }) {
    const at = anchor(id);
    if (!at) return;
    const b = document.createElement('span');
    b.className = `schaetz-plus${gain < 0 ? ' minus' : exact ? ' exakt' : ''}`;
    b.textContent = gain < 0 ? `−${-gain}` : `+${gain}`;
    b.dataset.fuer = id;
    ebene().append(b);
    const w = b.offsetWidth, h = b.offsetHeight;
    const head = document.querySelector('.bar')?.getBoundingClientRect().bottom ?? 0;
    const left = Math.max(4, Math.min(innerWidth - w - 4, at.side ? at.x - w : at.x - w / 2));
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

  // ---- Konfetti ----
  async function confetti(winners, me) {
    const lib = await loadConfetti();
    if (!lib || !alive || calm() || document.hidden) return;
    const field = el.querySelector('.schaetz') ?? el, box = field.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'schaetz-konfetti';
      ebene().append(canvas);
    }
    // Nur über dem Spielfeld, damit Kopfzeile und Spalte frei bleiben
    Object.assign(canvas.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    if (!fire) {
      canvas.width = Math.round(box.width);
      canvas.height = Math.round(box.height);
      fire = lib.create(canvas, { useWorker: false, resize: false });
    }
    const mine = !!me?.win, target = card(mine ? stand.view.people.find(p => p.me)?.id : winners[0]);
    let origin = { x: 0.5, y: 0.6 };
    if (seen(target)) {
      const r = target.getBoundingClientRect(), clamp = v => Math.max(0.05, Math.min(0.95, v));
      origin = { x: clamp((r.left + r.width / 2 - box.left) / box.width), y: clamp((r.top + r.height * 0.3 - box.top) / box.height) };
    }
    const css = getComputedStyle(document.documentElement), colors = ['--sofa', '--mint', '--lamp', '--green'].map(n => css.getPropertyValue(n).trim()).filter(Boolean);
    const burst = o => fire({ origin, colors, ticks: 170, gravity: 1.1, ...o });
    if (mine) {
      burst({ particleCount: 110, spread: 85, startVelocity: 38 });
      later(220, () => {
        burst({ particleCount: 40, angle: 60, spread: 60, origin: { x: 0, y: 0.85 }, startVelocity: 46 });
        burst({ particleCount: 40, angle: 120, spread: 60, origin: { x: 1, y: 0.85 }, startVelocity: 46 });
      });
    } else burst({ particleCount: 34, spread: 60, startVelocity: 24, scalar: 0.85 });
    if (stand.view.people.some(p => p.exact)) {
      later(480, () => burst({
        particleCount: me?.exact ? 70 : 24, spread: 360, startVelocity: me?.exact ? 30 : 18, gravity: 0.7,
        shapes: ['star'], scalar: 1.2, colors: colors.filter((_, i) => i === 2 || i === 0),
      }));
    }
  }

  stand.on('ui:fehler', () => shake(el.querySelector('.schaetz-box'), 8));

  stand.on('sekunde', () => { // Einloggen-Knopf drängelt, solange mein Tipp fehlt
    const v = stand.view, b = el.querySelector('.schaetz-los');
    if (v.mine !== null || v.watch || calm() || !seen(b)) return;
    move(b, [
      { scale: 1, boxShadow: '0 0 0 0 var(--lamp)' },
      { scale: 1.06, offset: 0.25 },
      { scale: 1, boxShadow: '0 0 0 12px #0000' },
    ], { duration: 700, easing: 'ease-out' });
  });

  stand.on('wahr', d => {
    nextFrame(() => { // Einschlag
      if (!calm()) {
        move(el.querySelector('.schaetz-wahr'), [
          { scale: 0.7, boxShadow: '0 0 0 0 var(--lamp)' },
          { scale: 1.1, offset: 0.45 },
          { scale: 0.97, offset: 0.7 },
          { scale: 1, boxShadow: '0 0 0 22px #0000' },
        ], { duration: 520, easing: 'ease-out' });
      }
    });
    later(PLOPP, () => {
      for (const p of stand.view.people) {
        const lost = p.joker && !p.win; // Joker verzockt
        if (!p.worst && !p.wild && !lost) continue;
        shake(card(p.id), p.wild ? 13 : 8);
        if (p.me && (p.wild || lost)) shake(el.querySelector('.schaetz-box'), p.wild ? 11 : 8);
      }
    });
    if (d.winners.length && !calm()) later(360, () => confetti(d.winners, d.me));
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
    layer = canvas = fire = null;
  });
}
