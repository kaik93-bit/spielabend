// Müll runterbringen: Hebel nach unten ziehen und halten, bis der Schacht leer ist.
const SACK = c => `<svg viewBox="0 0 60 56" aria-hidden="true"><path d="M22 12L18 2q8 5 12 1 5 5 13-1l-5 11c14 6 20 19 18 30q-2 11-26 11T4 43C2 31 8 18 22 12z" fill="${c}" stroke="#000a" stroke-width="3"/><path d="M22 12q8 4 16 1" fill="none" stroke="#ffcf5a" stroke-width="3"/><path d="M13 36q2-10 9-15" fill="none" stroke="#fff" stroke-width="3" opacity=".25" stroke-linecap="round"/></svg>`;
const DOSE = `<svg viewBox="0 0 30 30" aria-hidden="true"><g transform="rotate(38 15 15)" stroke="#000a" stroke-width="1.5"><rect x="8" y="5" width="14" height="21" rx="2" fill="#9fb0b8"/><rect x="8" y="11" width="14" height="8" fill="#d8453a"/><ellipse cx="15" cy="5.5" rx="7" ry="2.5" fill="#dfe6ea"/></g></svg>`;
const KARTON = `<svg viewBox="0 0 40 34" aria-hidden="true"><path d="M3 10l17-7 17 7v18l-17 4-17-4z" fill="#b7864f" stroke="#000a" stroke-width="2.5"/><path d="M3 10l17 5 17-5M20 15v17" fill="none" stroke="#0007" stroke-width="2"/></svg>`;

export default function muell(k) {
  const f = k.feld, dauer = 3.4 + Math.random() * 1.6;
  const teile = Array.from({ length: 13 }, (_, i) => {
    const art = i % 4 === 3 ? DOSE : i % 5 === 2 ? KARTON : SACK(['#2d3b42', '#3b4a34', '#4a3a52'][Math.random() * 3 | 0]);
    return `<div style="left:${(i % 4) * 22 + 2 + Math.random() * 12}%;bottom:${Math.floor(i / 4) * 19 + Math.random() * 6}%;rotate:${Math.random() * 40 - 20}deg">${art}</div>`;
  }).join('');
  f.innerHTML = `<div class="verrat-a-schacht"><div class="verrat-a-haufen">${teile}</div><div class="verrat-a-klappe"><i></i><i></i></div><div class="verrat-a-pegel"><i></i></div></div>
    <div class="verrat-a-hebel"><div class="verrat-a-schlitz"></div><div class="verrat-a-stange"></div><button type="button" class="verrat-a-griff" aria-label="Müllhebel, nach unten ziehen und halten"><span>Ziehen</span></button></div>`;
  const haufen = f.querySelector('.verrat-a-haufen'), hebel = f.querySelector('.verrat-a-hebel'), griff = f.querySelector('.verrat-a-griff'), pegel = f.querySelector('.verrat-a-pegel i');
  k.tipp('Zieh den Hebel nach unten und halte ihn fest.');

  let zug = 0, ziel = 0, leer = 0, offen = false, hand = false, taste = false, rumpeln = 0, gezeigt = -1;
  const setze = v => hebel.style.setProperty('--zug', v.toFixed(3));
  function auf(an) {
    if (an === offen) return;
    offen = an;
    f.classList.toggle('verrat-a-offen', an);
    k.klang('hebel');
    if (an) { rumpeln = 0; k.tipp('Weiter festhalten.', 'gut'); }
    else if (leer < 1) k.tipp('Losgelassen. Zieh wieder ganz nach unten.', 'falsch');
  }
  k.lauf(dt => {
    if (!hand) ziel = taste ? 1 : 0;
    zug += (ziel - zug) * Math.min(1, dt * (hand ? 30 : 12));
    setze(zug);
    if (k.aus) return;
    auf(zug > 0.82);
    if (!offen) return;
    leer = Math.min(1, leer + dt / dauer);
    if ((rumpeln -= dt) <= 0) { rumpeln = 0.9; k.klang('rumpeln'); }
    const p = Math.round(leer * 100);
    if (p !== gezeigt) { gezeigt = p; haufen.style.transform = `translateY(${p * 1.05}%)`; pegel.style.height = `${100 - p}%`; }
    if (leer >= 1) { k.tipp('Der Schacht ist leer. Riecht fast gut.', 'gut'); k.fertig(); }
  });

  let y0 = 0, z0 = 0;
  const weg = () => hebel.clientHeight - griff.offsetHeight;
  griff.addEventListener('pointerdown', e => {
    if (k.aus || e.button > 0) return;
    e.preventDefault();
    hand = true; y0 = e.clientY; z0 = zug; ziel = zug;
    try { griff.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ }
  });
  griff.addEventListener('pointermove', e => { if (hand) ziel = Math.max(0, Math.min(1, z0 + (e.clientY - y0) / Math.max(40, weg()))); });
  const los = () => { hand = false; };
  griff.addEventListener('pointerup', los);
  griff.addEventListener('pointercancel', los);
  griff.addEventListener('lostpointercapture', los);
  griff.addEventListener('contextmenu', e => e.preventDefault());
  const TASTEN = [' ', 'Enter', 'ArrowDown', 's', 'S'];
  k.taste(e => { if (!TASTEN.includes(e.key) || e.target.classList?.contains('verrat-a-zu')) return false; taste = true; return true; },
    e => { if (TASTEN.includes(e.key)) taste = false; });
  // Fenster verliert den Fokus: Taste und Maus gelten als losgelassen
  const weck = () => { taste = hand = false; };
  addEventListener('blur', weck);
  k.ende(() => removeEventListener('blur', weck));
  griff.focus({ preventScroll: true });
}
