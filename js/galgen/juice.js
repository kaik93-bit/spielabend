// Keller-Galgen: Game-Juice. Felder poppen, Bühne wackelt, schwebende Schilder und Konfetti. Alles verschwindet mit 'ende'.
// Von fremden Elementen werden nur translate, scale, filter und eigene Klassen galgen-fx-* angefasst.

let library = null; // canvas-confetti, erst beim ersten Bedarf
const loadConfetti = () => library ??= import('canvas-confetti').then(m => m.default, () => null);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const JOKER = { buchstabe: 'Buchstabe aufgedeckt', tipp: 'Tipp geholt', dimmer: '50/50: Tasten weg', falle: 'Falle gestellt' };

export function createJuice(el, stand) {
  let alive = true, layer = null, fire = null, warnung = null;
  const timers = new Set(), frames = new Set(), motions = new Set(), dinge = new Set(), neue = new Set();

  const later = (ms, fn) => {
    const id = setTimeout(() => { timers.delete(id); if (alive) fn(); }, ms);
    timers.add(id);
  };
  const nextFrame = fn => {
    const id = requestAnimationFrame(() => { frames.delete(id); if (alive) fn(); });
    frames.add(id);
  };
  const seen = node => !!node && node.getClientRects().length > 0;
  const move = (node, keys, options) => {
    if (!node?.animate) return null;
    const a = node.animate(keys, options);
    motions.add(a);
    a.addEventListener('finish', () => motions.delete(a));
    return a;
  };
  const buehne = () => el.querySelector('.galgen-buehne');
  const slot = i => el.querySelector(`.galgen-wort [data-slot="${i}"]`);
  const row = id => document.querySelector(`#players [data-pid="${CSS.escape(String(id))}"]`);

  function shake(node, px) {
    if (calm() || !seen(node)) return;
    const d = innerWidth < 600 ? Math.min(px, 7) : px;
    move(node, [0, -1, 1, -0.8, 0.7, -0.45, 0.25, 0].map((k, i) => ({ translate: `${k * d}px ${i % 2 ? d * 0.25 : 0}px` })), { duration: 300 + px * 14, easing: 'linear' });
  }

  // ---- Schilder auf der Bühne ----
  function schild(klasse, text, ms, ort = buehne()) {
    if (!ort) return null;
    const b = document.createElement('span');
    b.className = `galgen-fx-schild galgen-fx-${klasse}`;
    b.setAttribute('aria-hidden', 'true');
    b.textContent = text;
    for (const alt of ort.querySelectorAll(`:scope > .galgen-fx-${klasse}`)) { alt.remove(); dinge.delete(alt); } // nie zwei übereinander
    ort.append(b);
    dinge.add(b);
    if (ms) {
      const keys = calm()
        ? [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
        : [{ opacity: 0, translate: '0 14px', scale: 0.5 }, { opacity: 1, translate: '0 0', scale: 1.15, offset: 0.14 },
          { opacity: 1, scale: 1, offset: 0.28 }, { opacity: 1, translate: '0 -10px', offset: 0.8 }, { opacity: 0, translate: '0 -26px' }];
      move(b, keys, { duration: ms, fill: 'forwards', easing: 'ease-out' })?.addEventListener('finish', () => { b.remove(); dinge.delete(b); });
    }
    return b;
  }
  function blitz(klasse) { // kurzer farbiger Rand um die Bühne
    const ort = buehne();
    if (!ort) return;
    const f = document.createElement('i');
    f.className = `galgen-fx-rand galgen-fx-${klasse}`;
    ort.append(f);
    dinge.add(f);
    move(f, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0 }], { duration: 700, fill: 'forwards' })
      ?.addEventListener('finish', () => { f.remove(); dinge.delete(f); });
  }
  function funken(n, farbe) {
    const ort = buehne();
    if (calm() || !seen(ort)) return;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.className = 'galgen-fx-funke';
      p.style.background = farbe;
      ort.append(p);
      dinge.add(p);
      const a = (i / n) * Math.PI * 2 + Math.random(), r = Math.min(ort.clientWidth, ort.clientHeight) * (0.18 + Math.random() * 0.22);
      const dx = Math.cos(a) * r, dy = Math.sin(a) * r;
      move(p, [
        { translate: '0 0', rotate: `${a}rad`, opacity: 1 },
        { translate: `${dx}px ${dy}px`, rotate: `${a}rad`, opacity: 1, offset: 0.55 },
        { translate: `${dx * 1.15}px ${dy + r * 0.5}px`, rotate: `${a}rad`, opacity: 0, scale: 0.3 },
      ], { duration: 550 + Math.random() * 250, easing: 'cubic-bezier(.2,.7,.5,1)', fill: 'forwards' })
        ?.addEventListener('finish', () => { p.remove(); dinge.delete(p); });
    }
  }

  // ---- Buchstabenfelder ----
  function glanz(node, klasse, delay) {
    node.classList.remove('galgen-fx-glow', 'galgen-fx-verpasst');
    node.style.setProperty('--galgen-fx-spaet', `${delay}ms`);
    void node.offsetWidth; // Animation neu starten
    node.classList.add(klasse);
    if (calm()) return;
    move(node, [
      { scale: 0.35, filter: 'brightness(.5)' },
      { scale: 1.38, translate: '0 -7px', filter: 'brightness(1.7)', offset: 0.45 },
      { scale: 0.92, translate: '0 1px', filter: 'brightness(1.1)', offset: 0.75 },
      { scale: 1, translate: '0 0', filter: 'brightness(1)' },
    ], { duration: 460, delay, fill: 'backwards', easing: 'ease-out' });
  }
  function aufdecken() {
    const liste = [...neue].sort((a, b) => a - b);
    neue.clear();
    liste.forEach((i, k) => { const n = slot(i); if (n) glanz(n, 'galgen-fx-glow', k * 110); });
  }
  const merke = indizes => {
    if (!neue.size) nextFrame(aufdecken);
    for (const i of indizes) neue.add(i);
  };

  // ---- Konfetti, nur grün ----
  async function konfetti() {
    const lib = await loadConfetti();
    if (!lib || !alive || calm() || document.hidden || stand.view.phase !== 'reveal') return;
    const box = (el.querySelector('.galgen') ?? el).getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return;
    if (!layer?.querySelector('canvas')) {
      const canvas = document.createElement('canvas');
      canvas.className = 'galgen-fx-konfetti';
      ebene().append(canvas);
      fire = lib.create(canvas, { useWorker: false, resize: false });
    }
    const canvas = layer.querySelector('canvas');
    Object.assign(canvas.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    canvas.width = Math.round(box.width);
    canvas.height = Math.round(box.height);
    const css = getComputedStyle(document.documentElement);
    const colors = [css.getPropertyValue('--mint').trim() || '#5fe0ab', css.getPropertyValue('--green').trim() || '#0c8059', '#a8f5a0', '#d8fff0'];
    const burst = o => fire({ colors, ticks: 160, gravity: 1.1, disableForReducedMotion: true, ...o });
    burst({ particleCount: 90, spread: 90, startVelocity: 32, origin: { x: 0.5, y: 0.55 } });
    later(220, () => {
      burst({ particleCount: 35, angle: 60, spread: 60, startVelocity: 40, origin: { x: 0, y: 0.8 } });
      burst({ particleCount: 35, angle: 120, spread: 60, startVelocity: 40, origin: { x: 1, y: 0.8 } });
    });
  }
  function ebene() {
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'galgen-fx-ebene';
      layer.setAttribute('aria-hidden', 'true');
      document.body.append(layer);
    }
    return layer;
  }

  // ---- Punkte an der Spielerliste ----
  function punkte({ id, gain }) {
    const zeile = row(id), liste = document.querySelector('#players');
    if (!seen(zeile)) return;
    const r = zeile.getBoundingClientRect(), rahmen = liste.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < rahmen.left || x > rahmen.right || y < rahmen.top || y > rahmen.bottom) return;
    const b = document.createElement('span');
    b.className = 'galgen-fx-plus';
    b.textContent = `+${gain}`;
    ebene().append(b);
    b.style.left = `${Math.max(4, r.right - 6 - b.offsetWidth)}px`;
    b.style.top = `${y - b.offsetHeight / 2}px`;
    const keys = calm()
      ? [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
      : [{ opacity: 0, translate: '0 8px', scale: 0.4 }, { opacity: 1, translate: '0 0', scale: 1.18, offset: 0.12 },
        { opacity: 1, scale: 1, offset: 0.25 }, { opacity: 1, translate: '0 -18px', offset: 0.8 }, { opacity: 0, translate: '0 -24px' }];
    move(b, keys, { duration: 2500, fill: 'forwards', easing: 'ease-out' })?.addEventListener('finish', () => b.remove());
  }

  // Warnschild, solange eine Falle auf mir liegt
  function falle(an) {
    if (an && !warnung?.isConnected) warnung = schild('warnung', 'Falle! Nächste Niete: 2 Leben', 0);
    if (!an && warnung) { warnung.remove(); dinge.delete(warnung); warnung = null; }
  }

  // ---- Ereignisse ----
  stand.on('stand', ({ view, old }) => {
    for (const a of motions) view.paused ? a.pause() : a.playState === 'paused' && a.play();
    nextFrame(() => falle(stand.view.trap && stand.view.phase === 'raten'));
    if (!old) return;
    if (view.phase !== old.phase && view.phase !== 'reveal') for (const n of el.querySelectorAll('.galgen-fx-glow,.galgen-fx-verpasst')) n.classList.remove('galgen-fx-glow', 'galgen-fx-verpasst');
    const auf = (view.slots ?? []).flatMap((z, i) => !z.fix && !z.neu && z.c !== null && old.slots?.[i] && old.slots[i].c === null ? [i] : []);
    if (auf.length) merke(auf);
  });

  stand.on('treffer', e => {
    merke(e.slots ?? []); // der Meister sieht alles schon, darum auch von hier
    if (e.combo >= 3) schild('combo', `Combo x${e.combo}`, 1500);
  });

  stand.on('niete', e => {
    const doppelt = e.lost > 1;
    shake(buehne(), doppelt ? 13 : 8);
    funken(doppelt ? 22 : 12, 'var(--sofa)');
    blitz(doppelt ? 'rot' : 'orange');
    schild('leben', `-${e.lost || 1} Leben`, doppelt ? 1900 : 1400);
  });

  stand.on('joker', e => nextFrame(() => {
    const v = stand.view, ziel = v.people.find(p => p.id === e.target);
    if (e.type === 'falle') {
      if (ziel?.me) return; // das meldet 'falle'
      schild('joker', e.me ? `Falle gestellt: ${ziel?.name ?? 'Gegner'}` : `${e.name} stellt ${ziel?.name ?? 'jemandem'} eine Falle`, 2000);
      if (ziel) regung(ziel.id, 'raus');
      return;
    }
    if (!e.me) { schild('joker', `${e.name}: ${JOKER[e.type] ?? 'Joker'}`, 1700); return regung(e.id, 'treffer'); }
    schild('joker', JOKER[e.type] ?? 'Joker', 1700);
    if (e.type === 'buchstabe') { funken(14, 'var(--lamp)'); blitz('gold'); }
    if (e.type === 'tipp') {
      blitz('gold');
      const h = el.querySelector('.galgen-hinweis');
      if (!calm() && seen(h)) move(h, [{ scale: 1, filter: 'brightness(1)' }, { scale: 1.12, filter: 'brightness(1.8) drop-shadow(0 0 10px var(--lamp))', offset: 0.35 }, { scale: 1, filter: 'brightness(1)' }], { duration: 900 });
    }
    if (e.type === 'dimmer') { // Tasten bleiben stehen, nur ein Lichtwisch
      blitz('dunkel');
      if (calm()) return;
      [...el.querySelectorAll('.galgen-tasten [data-taste]')].filter(k => v.keys[k.dataset.taste] === 'dim')
        .forEach((k, i) => move(k, [{ filter: 'brightness(1)' }, { filter: 'brightness(2.4) saturate(0)', offset: 0.25 }, { filter: 'brightness(1)' }], { duration: 420, delay: i * 45 }));
    }
  }));

  stand.on('falle', () => nextFrame(() => {
    falle(true);
    blitz('rot');
    shake(buehne(), 6);
    if (!calm() && warnung) move(warnung, [{ scale: 0.4 }, { scale: 1.25, offset: 0.5 }, { scale: 1 }], { duration: 500, easing: 'ease-out' });
  }));

  // Regung in der Spielerliste (Duell)
  function regung(id, art) {
    nextFrame(() => {
      const z = row(id);
      if (calm() || !seen(z)) return;
      const keys = art === 'treffer'
        ? [{ translate: '0 0', filter: 'none' }, { translate: '0 -4px', filter: 'brightness(1.35) drop-shadow(0 0 8px var(--mint))', offset: 0.35 }, { translate: '0 0', filter: 'none' }]
        : art === 'niete'
          ? [0, -5, 4, -3, 2, 0].map(x => ({ translate: `${x}px 0`, filter: x ? 'brightness(1.2) drop-shadow(0 0 6px var(--sofa))' : 'none' }))
          : [{ scale: 1, filter: 'none' }, { scale: 1.05, filter: 'brightness(1.4) drop-shadow(0 0 10px var(--red))', offset: 0.3 }, { scale: 1, filter: 'none' }];
      move(z, keys, { duration: art === 'raus' ? 800 : 450 });
    });
  }
  stand.on('gegner', e => regung(e.id, e.kind));

  stand.on('ergebnis', e => {
    nextFrame(() => { // die verpassten Buchstaben nacheinander
      const v = stand.view;
      let k = 0;
      v.slots.forEach((z, i) => { const n = z.neu && slot(i); if (n) glanz(n, 'galgen-fx-verpasst', 350 + k++ * 160); });
    });
    if (e.win) {
      later(250, () => {
        konfetti();
        if (e.streak >= 2) schild('serie', `Serie x${e.streak}`, 2600);
      });
    } else {
      blitz('orange');
    }
  });

  stand.on('punkte', p => nextFrame(() => { if (!document.hidden) punkte(p); }));

  stand.on('ende', () => {
    alive = false;
    for (const id of timers) clearTimeout(id);
    for (const id of frames) cancelAnimationFrame(id);
    for (const a of motions) a.cancel();
    for (const d of dinge) d.remove();
    for (const n of el.querySelectorAll('.galgen-fx-glow,.galgen-fx-verpasst')) n.classList.remove('galgen-fx-glow', 'galgen-fx-verpasst');
    timers.clear(); frames.clear(); motions.clear(); dinge.clear(); neue.clear();
    fire?.reset();
    layer?.remove();
    layer = fire = warnung = null;
  });
}
