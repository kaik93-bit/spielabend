// Serverraum: der Code klebt schief auf einem Zettel, getippt wird am Tastenfeld.
import { pick, shuffle } from '../../util.js';

const ZETTEL = ['Nicht an Kalle weitersagen!', 'Server. NICHT den vom WLAN.', 'Bitte Zettel wegwerfen.', 'Neu seit dem Bierunfall.', 'Passwort 1234 war zu unsicher.'];

export default function pin(k) {
  // verschiedene Ziffern, vorn keine Null
  let code;
  do code = shuffle([...'0123456789']).slice(0, 5).join(''); while (code[0] === '0');
  const f = k.feld;
  f.innerHTML = `<div class="verrat-a-links">
      <div class="verrat-a-zettel" style="--schief:${(Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 4)}deg"><b aria-label="Code ${[...code].join(' ')}">${code}</b><small>${pick(ZETTEL)}</small></div>
      <output class="verrat-a-anzeige" aria-label="Eingabe">${'<i></i>'.repeat(code.length)}</output>
    </div>
    <div class="verrat-a-tasten">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-z="${n}">${n}</button>`).join('')}
      <button type="button" data-z="weg" aria-label="Letzte Ziffer löschen">&#9003;</button><button type="button" data-z="0">0</button><button type="button" data-z="leer" aria-label="Alles löschen">C</button></div>`;
  const anzeige = f.querySelector('.verrat-a-anzeige'), felder = [...anzeige.children];
  k.tipp('Tipp den Code vom Zettel ein.');

  let eingabe = '', sperre = false;
  const male = () => felder.forEach((el, i) => el.textContent = eingabe[i] ?? '');
  function tippe(z) {
    if (k.aus || sperre) return;
    anzeige.dataset.art = '';
    if (z === 'weg') eingabe = eingabe.slice(0, -1);
    else if (z === 'leer') eingabe = '';
    else eingabe += z;
    male();
    k.klang('piep');
    if (eingabe.length < code.length) return;
    if (eingabe === code) { anzeige.dataset.art = 'gut'; k.klang('richtig'); k.tipp('Der Server summt zufrieden.', 'gut'); return k.fertig(); }
    sperre = true;
    anzeige.dataset.art = 'falsch';
    k.klang('falsch');
    k.tipp('Falscher Code. Schau nochmal auf den Zettel.', 'falsch');
    k.spaeter(550, () => { eingabe = ''; sperre = false; anzeige.dataset.art = ''; male(); });
  }
  f.querySelectorAll('[data-z]').forEach(b => b.addEventListener('click', () => tippe(b.dataset.z)));
  k.taste(e => {
    const z = /^[0-9]$/.test(e.key) ? e.key : { Backspace: 'weg', Delete: 'leer' }[e.key];
    if (!z) return false;
    tippe(z);
    return true;
  });
}
