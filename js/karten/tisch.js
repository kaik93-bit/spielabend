// Keller-Karten: Farbwahl-Rad und Richtungsring. Aussehen in css/games/karten-juice.css
import { FARBEN, FARBNAME } from './deck.js';
import { ZEICHEN, karte } from './karte.js';

const zeichen = f => `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><use href="#kk-${ZEICHEN[f]}"/></svg>`;
let schliessen = null; // das offene Rad

// Rad über box: Promise<farbe|null>. Klick, Touch, 1 bis 4, Pfeile + Enter, Esc oder daneben tippen bricht ab
export function farbrad(box) {
  farbrad.zu();
  karte(0); // legt die Zeichen-Vorlagen an
  return new Promise(fertig => {
    const vorher = document.activeElement, lage = getComputedStyle(box).position === 'static';
    const rad = document.createElement('div');
    rad.className = 'karten-rad';
    rad.setAttribute('role', 'dialog');
    rad.setAttribute('aria-modal', 'true');
    rad.setAttribute('aria-label', 'Farbe wählen');
    rad.innerHTML = `<div class="karten-rad-kreis">${FARBEN.map((f, i) => `<button type="button" class="karten-rad-teil karten-rad-${f}" data-f="${f}" aria-keyshortcuts="${i + 1}">${zeichen(f)}<span>${FARBNAME[f]}</span><kbd aria-hidden="true">${i + 1}</kbd></button>`).join('')}<b aria-hidden="true">Farbe?</b></div>`;
    if (lage) box.classList.add('karten-fx-anker');
    box.append(rad);
    const knoepfe = [...rad.querySelectorAll('button')];
    const ende = f => {
      if (schliessen !== ende) return;
      schliessen = null;
      document.removeEventListener('keydown', taste, true);
      rad.remove();
      if (lage) box.classList.remove('karten-fx-anker');
      if (vorher?.isConnected) vorher.focus({ preventScroll: true });
      fertig(f);
    };
    const taste = e => {
      if (!rad.isConnected) return ende(null);
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const i = knoepfe.indexOf(document.activeElement), n = +e.key - 1;
      if (e.key === 'Escape') ende(null);
      else if (i < 0 && e.target.matches?.('input,textarea')) return; // Chat bleibt benutzbar
      else if (FARBEN[n]) ende(FARBEN[n]);
      else if (e.key.startsWith('Arrow')) knoepfe[i < 0 ? 0 : e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? i ^ 1 : i ^ 2].focus();
      else if (e.key === 'Tab') knoepfe[(i + (e.shiftKey ? 3 : 1)) % 4].focus();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    schliessen = ende;
    document.addEventListener('keydown', taste, true);
    rad.addEventListener('click', e => {
      e.stopPropagation();
      const b = e.target.closest('[data-f]');
      if (b) ende(b.dataset.f);
      else if (e.target === rad) ende(null);
    });
    knoepfe[0].focus({ preventScroll: true });
  });
}
farbrad.zu = () => schliessen?.(null);

// Pfeilring um die Mitte: läuft in Spielrichtung (1 = Uhrzeigersinn), klappt bei Wechsel um, nimmt die Farbe an
export function createRing(box) {
  const ring = document.createElement('div');
  ring.className = 'karten-pfeile';
  ring.setAttribute('aria-hidden', 'true');
  const bogen = [0, 120, 240].map(a => `<g transform="rotate(${a} 100 100)"><path class="karten-pfeile-schein" d="M100 8A92 92 0 0 1 184.800 64.300"/><path class="karten-pfeile-bahn" d="M100 8A92 92 0 0 1 184.800 64.300"/><path class="karten-pfeile-kopf" d="M176 70L192.500 60.500L196 85Z"/></g>`).join('');
  ring.innerHTML = `<div class="karten-pfeile-oval"><div class="karten-pfeile-dreh"><svg viewBox="0 0 200 200" focusable="false">${bogen}</svg></div></div>`;
  box.append(ring);
  const mass = new ResizeObserver(([e]) => {
    const { width: w, height: h } = e.contentRect;
    if (w && h) ring.style.setProperty('--flach', Math.min(1, h / w).toFixed(3));
  });
  mass.observe(ring);
  let r = 1;
  return {
    richtung(neu, sofort) {
      const x = neu < 0 ? -1 : 1;
      if (x === r && !sofort) return;
      const wechsel = x !== r && !sofort;
      r = x;
      ring.style.transform = `scaleX(${r})`;
      if (wechsel && ring.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) ring.animate([
        { transform: `scaleX(${-r}) scale(1)`, opacity: 1 },
        { transform: 'scaleX(0) scale(1.14)', opacity: 0.5 },
        { transform: `scaleX(${r}) scale(1.08)`, opacity: 1, offset: 0.8 },
        { transform: `scaleX(${r}) scale(1)` },
      ], { duration: 520, easing: 'ease-in-out' });
    },
    farbe(f) { ring.dataset.f = f ?? ''; },
    close() { mass.disconnect(); ring.remove(); },
  };
}
