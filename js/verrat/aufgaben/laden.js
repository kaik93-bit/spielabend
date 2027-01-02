// USB-Stick einstecken und warten. Schritt 0 lädt herunter, Schritt 1 lädt hoch.
import { shuffle } from '../../util.js';

const STATUS = [
  ['Suche den Treiber von 2003 …', 'Kopiere Katzenbilder …', 'Frage Kalle nach dem WLAN …', 'Puste Staub aus dem Lüfter …', 'Entpacke Kellerbier_final_v7 …', 'Noch 3 Minuten. Oder 3 Jahre …'],
  ['Lade Urlaubsfotos von Oma hoch …', 'Drücke die Daten durchs Rohr …', 'Das Modem pfeift ein Lied …', 'Sortiere Nullen und Einsen …', 'Verscheuche eine Ratte vom Kabel …', 'Fast oben, nur noch die Treppe …'],
];
const USB = `<svg viewBox="0 0 120 50" aria-hidden="true"><rect x="2" y="6" width="80" height="38" rx="9" fill="#ff7a47" stroke="#1d1008" stroke-width="3"/><rect x="82" y="12" width="34" height="26" rx="2" fill="#cfd8dc" stroke="#1d1008" stroke-width="3"/><rect x="92" y="18" width="8" height="5" fill="#455a64"/><rect x="92" y="28" width="8" height="5" fill="#455a64"/><rect x="16" y="15" width="46" height="20" rx="3" fill="#f3e6c4"/><path d="M22 22h32M22 29h22" stroke="#5a3a1e" stroke-width="3" stroke-linecap="round"/><circle cx="9" cy="25" r="3" fill="#1d1008"/></svg>`;

export default function laden(k) {
  const hoch = k.schritt ? 1 : 0, f = k.feld, dauer = 5.6 + Math.random() * 0.8, texte = shuffle(STATUS[hoch]).slice(0, 4);
  const rechts = Math.random() < 0.5; // wo die Buchse sitzt
  let verkehrt = Math.random() < 0.5;
  f.classList.toggle('verrat-a-spiegel', !rechts);
  f.innerHTML = `<div class="verrat-a-schirm"><b>${hoch ? '↑ Hochladen' : '↓ Herunterladen'}</b>
      <div class="verrat-a-balken" role="progressbar" aria-label="${hoch ? 'Hochladen' : 'Herunterladen'}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>
      <div class="verrat-a-zeile"><span>Kein Stick gefunden.</span><output>0 %</output></div></div>
    <div class="verrat-a-pult"><button type="button" class="verrat-a-stick" aria-label="USB-Stick einstecken">${USB}</button><button type="button" class="verrat-a-buchse" aria-label="USB-Buchse"><i></i><small>USB</small></button></div>`;
  const stick = f.querySelector('.verrat-a-stick'), buchse = f.querySelector('.verrat-a-buchse'), balken = f.querySelector('.verrat-a-balken'), zeile = f.querySelector('.verrat-a-zeile span'), zahl = f.querySelector('output');
  k.tipp('Steck den Stick in die Buchse.');

  let drin = false, zeit = 0, gezeigt = -1, satz = -1, tick = 0;
  function stecke() {
    if (k.aus || drin) return;
    stick.style.translate = '';
    if (verkehrt) {
      verkehrt = false;
      stick.classList.add('verrat-a-dreh');
      k.klang('falsch');
      return k.tipp('Falsch herum. Natürlich. Nochmal.', 'falsch');
    }
    drin = true;
    // bis in die Buchse gleiten
    const a = stick.getBoundingClientRect(), b = buchse.getBoundingClientRect();
    stick.style.translate = `${(rechts ? b.left - a.right + 16 : b.right - a.left - 16)}px ${b.top + b.height / 2 - a.top - a.height / 2}px`;
    stick.classList.add('verrat-a-drin');
    stick.disabled = buchse.disabled = true;
    k.klang('rast'); k.klang('laden');
    k.tipp('Stick sitzt. Finger weg, das dauert kurz.', 'gut');
  }
  stick.addEventListener('click', stecke);
  buchse.addEventListener('click', stecke);
  k.ziehen(stick, {
    zug(x, y, dx, dy) { if (drin) return; stick.classList.add('verrat-a-hand'); stick.style.translate = `${dx}px ${dy}px`; },
    schluss(x, y, abbruch) {
      stick.classList.remove('verrat-a-hand');
      if (drin) return;
      const r = buchse.getBoundingClientRect();
      if (!abbruch && x > r.left - 45 && x < r.right + 45 && y > r.top - 40 && y < r.bottom + 40) stecke(); else stick.style.translate = '';
    },
  });
  k.taste(e => { if ((e.key !== ' ' && e.key !== 'Enter') || e.target.classList?.contains('verrat-a-zu')) return false; if (!e.repeat) stecke(); return true; });
  k.lauf(dt => {
    if (!drin || k.aus) return;
    zeit += dt;
    // Der Balken ruckelt wie im echten Leben
    const t = Math.min(1, zeit / dauer), p = Math.floor(100 * Math.max(0, Math.min(1, t + Math.sin(t * Math.PI * 4) * 0.05)));
    const n = Math.min(texte.length - 1, Math.floor(t * texte.length));
    if (n !== satz) { satz = n; zeile.textContent = texte[n]; }
    if (p !== gezeigt) { gezeigt = p; balken.firstElementChild.style.transform = `scaleX(${p / 100})`; balken.setAttribute('aria-valuenow', p); zahl.textContent = `${p} %`; }
    if ((tick += dt) > 1.4 && t < 0.9) { tick = 0; k.klang('laden'); }
    if (t >= 1) { zeile.textContent = hoch ? 'Alles oben.' : 'Alles auf dem Stick.'; k.tipp('Übertragung fertig.', 'gut'); k.klang('richtig'); k.fertig(); }
  });
  stick.focus({ preventScroll: true });
}
