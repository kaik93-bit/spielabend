// Pfandlager: was vom Band kommt, wandert in die richtige Kiste (Dosen, PET, Glas).
import { shuffle, pick } from '../../util.js';

const SVG = (inhalt) => `<svg viewBox="0 0 40 80" aria-hidden="true">${inhalt}</svg>`;
const DING = {
  dose: c => SVG(`<rect x="7" y="20" width="26" height="54" rx="5" fill="${c}"/><ellipse cx="20" cy="21" rx="13" ry="4" fill="#d5dde2"/><path d="M17 20h8" stroke="#5c6a72" stroke-width="3" stroke-linecap="round"/><rect x="7" y="38" width="26" height="16" fill="#fff" opacity=".75"/><path d="M12 25v42" stroke="#fff" stroke-width="3" opacity=".45"/><ellipse cx="20" cy="73" rx="13" ry="3" fill="#0004"/>`),
  pet: c => SVG(`<rect x="15" y="2" width="10" height="7" rx="2" fill="${c}"/><path d="M16 9h8v8c8 5 9 9 9 16v38q0 7-6 7H13q-6 0-6-7V33c0-7 1-11 9-16z" fill="#bfeaf5" fill-opacity=".45" stroke="#d9f6ff" stroke-width="2"/><rect x="7" y="38" width="26" height="17" fill="${c}"/><path d="M8 62q12 4 24 0M8 69q12 4 24 0M12 24v10" fill="none" stroke="#fff" stroke-width="2" opacity=".7"/>`),
  glas: c => SVG(`<rect x="15" y="1" width="10" height="5" rx="1" fill="#d9a62e"/><path d="M16 6h8v18c0 6 9 9 9 19v31q0 5-5 5H12q-5 0-5-5V43c0-10 9-13 9-19z" fill="${c}"/><rect x="7" y="48" width="26" height="18" fill="#f3e6c4"/><circle cx="20" cy="57" r="5" fill="${c}"/><path d="M12 42v28M18 9v14" stroke="#fff" stroke-width="3" opacity=".4" stroke-linecap="round"/>`),
};
const FARBE = { dose: ['#d8453a', '#2f8fd0', '#8a58c9', '#3a9d6a'], pet: ['#2f7de0', '#e8603a', '#2aa36b', '#d8457f'], glas: ['#2f7a3c', '#8a4f1e', '#4a7f3a'] };
const KISTEN = [['dose', 'Dosen'], ['pet', 'PET'], ['glas', 'Glas']];
const NAME = { dose: 'Dose', pet: 'PET-Flasche', glas: 'Glasflasche' };

export default function pfand(k) {
  const arten = shuffle(['dose', 'dose', 'pet', 'pet', 'glas', 'glas', pick(['dose', 'pet', 'glas'])]);
  const band = arten.map(art => ({ art, farbe: pick(FARBE[art]) }));
  const f = k.feld;
  f.innerHTML = `<div class="verrat-a-band"><div class="verrat-a-gurt"></div><div class="verrat-a-schlange"></div></div>
    <div class="verrat-a-kisten">${KISTEN.map(([a, n], i) => `<button type="button" class="verrat-a-kiste" data-k="${a}" aria-label="In die Kiste ${n}, Taste ${i + 1}"><i></i><span>${n}</span><small>${i + 1}</small></button>`).join('')}</div>`;
  const schlange = f.querySelector('.verrat-a-schlange'), kisten = [...f.querySelectorAll('.verrat-a-kiste')];
  k.tipp(`Zieh das vorderste Stück in seine Kiste oder tippe die Kiste an.`);

  let vorn = null;
  function zeige() {
    schlange.innerHTML = band.slice(0, 4).map((d, i) => `<div class="verrat-a-ding" style="--i:${i}">${DING[d.art](d.farbe)}</div>`).join('');
    vorn = schlange.firstElementChild;
    if (!vorn) return;
    vorn.setAttribute('role', 'img');
    vorn.setAttribute('aria-label', NAME[band[0].art]);
    const d = vorn;
    k.ziehen(d, {
      zug(x, y, dx, dy) { d.classList.add('verrat-a-hand'); d.style.translate = `${dx}px ${dy}px`; kisten.forEach(z => z.classList.toggle('verrat-a-drueber', z === unter(x, y))); },
      schluss(x, y, abbruch) {
        const z = abbruch ? null : unter(x, y);
        kisten.forEach(b => b.classList.remove('verrat-a-drueber'));
        d.classList.remove('verrat-a-hand');
        d.style.translate = '';
        if (z) wirf(z);
      },
    });
  }
  const unter = (x, y) => kisten.find(z => { const r = z.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top - 12 && y <= r.bottom + 12; }) ?? null;
  function wirf(z) {
    if (k.aus || !band.length) return;
    const d = band[0];
    z.classList.remove('verrat-a-nein', 'verrat-a-plumps'); void z.offsetWidth;
    if (z.dataset.k !== d.art) {
      z.classList.add('verrat-a-nein'); k.klang('falsch');
      return k.tipp(`Das ist eine ${NAME[d.art]}. Falsche Kiste.`, 'falsch');
    }
    z.classList.add('verrat-a-plumps'); k.klang('dose');
    band.shift();
    zeige();
    if (band.length) k.tipp(`Noch ${band.length} Stück.`, 'gut');
    else { k.tipp('Alles sortiert. Das gibt ordentlich Pfand.', 'gut'); k.fertig(); }
  }
  kisten.forEach(z => z.addEventListener('click', () => wirf(z)));
  k.taste(e => {
    const i = { 1: 0, 2: 1, 3: 2, ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2 }[e.key];
    if (i === undefined) return false;
    if (!e.repeat) wirf(kisten[i]);
    return true;
  });
  zeige();
}
