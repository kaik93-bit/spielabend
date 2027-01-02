// Sicherung kalibrieren: drei Ringe nacheinander anhalten, wenn die Marke oben in der Lücke steht.
const RADIEN = [86, 63, 40], TOLERANZ = 24; // Grad zu jeder Seite
const FARBE = ['#e0955a', '#ffcf5a', '#5fe0ab'];
const punkt = (r, grad) => [100 + Math.sin(grad * Math.PI / 180) * r, 100 - Math.cos(grad * Math.PI / 180) * r];
const bogen = (r, a, b) => `M${punkt(r, a)}A${r} ${r} 0 0 1 ${punkt(r, b)}`;

export default function takt(k) {
  const f = k.feld;
  const ringe = RADIEN.map((r, i) => ({ r, w: 90 + Math.random() * 270, v: (145 + i * 20 + Math.random() * 30) * (Math.random() < 0.5 ? -1 : 1), halt: false }));
  f.innerHTML = `<div class="verrat-a-innen"><svg class="verrat-a-uhr" viewBox="0 0 200 200" aria-hidden="true">
      <circle cx="100" cy="100" r="99" class="verrat-a-gehaeuse"/>
      ${ringe.map(o => `<circle cx="100" cy="100" r="${o.r}" class="verrat-a-spur"/><path d="${bogen(o.r, -TOLERANZ, TOLERANZ)}" class="verrat-a-luecke"/>`).join('')}
      ${ringe.map((o, i) => `<g class="verrat-a-ring" style="--ring:${FARBE[i]}"><path d="${bogen(o.r, -16, 16)}"/><circle cx="100" cy="${100 - o.r}" r="8"/></g>`).join('')}
      <path d="M94 1h12l-6 11z" fill="#f2f8f7"/><circle cx="100" cy="100" r="17" class="verrat-a-birne"/>
    </svg>
    <button type="button" class="verrat-a-stopp">Stopp!<small>Leertaste</small></button></div>`;
  const uhr = f.querySelector('svg'), marken = [...f.querySelectorAll('.verrat-a-ring')], knopf = f.querySelector('.verrat-a-stopp');
  let i = 0, blitz = 0;
  const male = () => ringe.forEach((o, n) => marken[n].setAttribute('transform', `rotate(${o.w.toFixed(1)} 100 100)`));
  const aktiv = () => marken.forEach((m, n) => m.classList.toggle('verrat-a-dran', n === i));
  k.tipp('Stopp, wenn der helle Ring oben in der Lücke ist.');

  function stopp() {
    if (k.aus || blitz > 0) return;
    const o = ringe[i], ab = ((o.w % 360) + 540) % 360 - 180;
    if (Math.abs(ab) > TOLERANZ) {
      blitz = 0.4;
      marken[i].classList.add('verrat-a-daneben');
      uhr.classList.add('verrat-a-nein');
      k.klang('falsch'); k.tipp((ab * o.v < 0) ? 'Zu früh. Nochmal.' : 'Zu spät. Nochmal.', 'falsch');
      return;
    }
    o.halt = true;
    o.w = 0;
    marken[i].classList.add('verrat-a-fest');
    i++;
    male(); aktiv();
    k.klang('ring');
    if (i < 3) return k.tipp(`Sitzt. Noch ${3 - i}.`, 'gut');
    f.classList.add('verrat-a-an');
    k.tipp('Die Sicherung läuft wieder rund.', 'gut');
    k.fertig();
  }
  k.lauf(dt => {
    for (const o of ringe) if (!o.halt) o.w = (o.w + o.v * dt + 360) % 360;
    if (blitz > 0 && (blitz -= dt) <= 0) { marken[i].classList.remove('verrat-a-daneben'); uhr.classList.remove('verrat-a-nein'); }
    male();
  });
  // pointerdown statt click: der Moment des Drückens zählt
  for (const el of [knopf, uhr]) el.addEventListener('pointerdown', e => { if (!e.button) stopp(); });
  knopf.addEventListener('click', e => { if (!e.detail) stopp(); }); // Bedienhilfen ohne Zeiger
  k.taste(e => { if (e.key !== ' ' && e.key !== 'Enter') return false; if (e.target.classList?.contains('verrat-a-zu')) return false; if (!e.repeat) stopp(); return true; });
  male(); aktiv();
  knopf.focus({ preventScroll: true });
}
