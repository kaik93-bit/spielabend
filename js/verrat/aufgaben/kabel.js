// Lüsterklemme: vier Adern auf die passende Klemme ziehen. Farbe und Zeichen gehören zusammen.
import { shuffle } from '../../util.js';

const ADERN = [['Rot', '#e5483b', '●'], ['Blau', '#4f8bff', '▲'], ['Gelb', '#f2c93a', '■'], ['Grün', '#3fbf7a', '✚']];
const Y = i => 12.5 + i * 25;

export default function kabel(k) {
  const links = shuffle([0, 1, 2, 3]);
  let rechts = shuffle([0, 1, 2, 3]);
  if (rechts.every((a, i) => a === links[i])) rechts = [...rechts.slice(1), rechts[0]];
  const f = k.feld, fertig = new Set();
  let wahl = null;
  const knopf = (a, seite, i) => `<button type="button" class="verrat-a-${seite}" data-a="${a}" style="top:${Y(i)}%;--ader:${ADERN[a][1]}" aria-label="${seite === 'ader' ? 'Ader' : 'Klemme'} ${ADERN[a][0]}, Taste ${i + 1}"><i>${ADERN[a][2]}</i></button>`;
  f.innerHTML = `<div class="verrat-a-klemmleiste"></div><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${links.map((a, i) => `<path class="verrat-a-mantel" d="M0 ${Y(i)}H12" stroke="${ADERN[a][1]}"/>`).join('')}<g></g><path class="verrat-a-lose" stroke="none" d=""/></svg>
    ${links.map((a, i) => knopf(a, 'ader', i)).join('')}${rechts.map((a, i) => knopf(a, 'klemme', i)).join('')}`;
  const svg = f.querySelector('svg'), fest = svg.querySelector('g'), lose = svg.querySelector('.verrat-a-lose');
  const ader = [...f.querySelectorAll('.verrat-a-ader')], klemme = [...f.querySelectorAll('.verrat-a-klemme')];
  k.tipp('Zieh jede Ader auf die Klemme mit dem gleichen Zeichen.');

  const bogen = (i, x, y) => `M12 ${Y(i)}C40 ${Y(i)} ${x - 28} ${y} ${x} ${y}`;
  const zeige = (x, y) => { lose.setAttribute('d', bogen(links.indexOf(wahl), x, y)); lose.setAttribute('stroke', ADERN[wahl][1]); };
  const prozent = (cx, cy) => { const r = f.getBoundingClientRect(); return [(cx - r.left - f.clientLeft) / f.clientWidth * 100, (cy - r.top - f.clientTop) / f.clientHeight * 100]; };
  function waehle(a) {
    wahl = a;
    ader.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.a === a)));
    if (a === null) lose.setAttribute('d', ''); else { zeige(24, Y(links.indexOf(a))); k.klang('zupf'); }
  }
  function stecke(b) {
    const a = +b.dataset.a;
    if (wahl === null || k.aus || b.disabled) return;
    if (a !== wahl) {
      k.klang('falsch'); k.tipp(`${ADERN[wahl][0]} passt nicht auf ${ADERN[a][0]}.`, 'falsch');
      b.classList.remove('verrat-a-nein'); void b.offsetWidth; b.classList.add('verrat-a-nein');
      return waehle(null);
    }
    fest.insertAdjacentHTML('beforeend', `<path d="${bogen(links.indexOf(a), 80, Y(rechts.indexOf(a)))}" stroke="${ADERN[a][1]}"/>`);
    fertig.add(a);
    ader[links.indexOf(a)].disabled = b.disabled = true;
    b.classList.add('verrat-a-sitzt');
    waehle(null);
    k.klang('rast');
    if (fertig.size === 4) { k.tipp('Strom liegt an.', 'gut'); k.fertig(); }
    else { k.tipp(`${ADERN[a][0]} sitzt. Noch ${4 - fertig.size}.`, 'gut'); ader.find(x => !x.disabled)?.focus({ preventScroll: true }); }
  }

  ader.forEach(b => {
    const a = +b.dataset.a;
    b.addEventListener('click', () => { if (!k.aus) waehle(wahl === a ? null : a); });
    k.ziehen(b, {
      zug(x, y) { if (wahl !== a) waehle(a); zeige(...prozent(x, y)); },
      schluss(x, y, abbruch) {
        // nächste Klemme in Reichweite
        let best = 42, ziel = null;
        for (const z of klemme) { const r = z.getBoundingClientRect(), d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2); if (d < best) { best = d; ziel = z; } }
        if (ziel && !abbruch && !ziel.disabled) stecke(ziel); else waehle(null);
      },
    });
  });
  klemme.forEach(b => b.addEventListener('click', () => stecke(b)));
  k.taste(e => {
    const i = '1234'.indexOf(e.key);
    if (i < 0 || e.repeat) return false;
    if (wahl === null) { if (!ader[i].disabled) waehle(links[i]); } else stecke(klemme[i]);
    return true;
  });
}
