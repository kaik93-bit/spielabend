// Keller-Karten: Oberfläche. Baut das HTML einmal je Runde, behält die Knoten und setzt nur Werte. Vertrag: docs/karten.md
import { html, put, $ } from '../util.js';
import { figure } from '../figur.js';
import { karteVon, kartenName, sortiert, FARBNAME } from './deck.js';
import { karte, ruecken } from './karte.js';
import { farbrad, createRing } from './tisch.js';

const SPEICHER = 'kellerkinder-karten';
const SPERRE = 500;   // ms, bis „Nächste Runde“ nach dem Ergebnis reagiert
const FAECHER = 7;    // höchstens so viele Rücken je Gegner
const STREIFEN = 23;  // so viel bleibt von jeder Handkarte mindestens antippbar
const REGELN = [['stapeln', 'Stapeln'], ['siebennull', '7 und 0'], ['dazwischen', 'Reinwerfen']];

const art0 = () => { try { return localStorage.getItem(SPEICHER) === 'wert' ? 'wert' : 'farbe'; } catch { return 'farbe'; } };
const zahl = n => n === 1 ? '1 Karte' : `${n} Karten`;

export function createAnsicht(el, stand, send, ui) {
  const first = stand.view;
  let art = art0();

  put(el, html`<div class="karten" data-phase="${first.phase}">
    <div class="karten-gegner" role="group" aria-label="Mitspieler"></div>
    <div class="karten-mitte">
      <div class="karten-status">
        <b class="karten-dran"></b>
        <span class="karten-uhr" aria-hidden="true"><span><i></i></span><b></b></span>
        <small class="karten-runde">Runde ${first.round + 1}/${first.of}</small>
        <span class="karten-regeln">${REGELN.filter(([k]) => first.regeln[k]).map(([, t]) => html`<small>${t}</small>`)}</span>
      </div>
      <div class="karten-tisch">
        <div class="karten-ring" aria-hidden="true"></div>
        <button type="button" data-ort="stapel"><span class="karten-deck">${ruecken(first.ruecken)}</span><b></b><span class="karten-zieh">Ziehen</span></button>
        <div data-ort="ablage" role="img"></div>
      </div>
      <div class="karten-fuss">
        <span class="karten-farbe"></span>
        <strong class="karten-strafe" hidden></strong>
        <button type="button" class="btn karten-behalten" aria-keyshortcuts="B" hidden>Behalten</button>
      </div>
    </div>
    <div class="karten-ich">
      <button type="button" class="karten-sortieren" aria-keyshortcuts="S"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16m0 0-3.500-3.500M7 20l3.500-3.500M17 20V4m0 0-3.500 3.500M17 4l3.500 3.500"/></svg><span>Sortieren</span><b></b></button>
      <div class="karten-hand" role="group" aria-label="Deine Hand"></div>
      <button type="button" class="karten-ruf" aria-keyshortcuts="K">KELLER!</button>
      <p class="karten-schauen" hidden><b>Du schaust zu</b><span>Wer mitspielt, sitzt ab der nächsten Runde am Tisch.</span></p>
    </div>
    <div class="karten-wahl" hidden></div>
    <div class="karten-sieg" hidden>
      <div class="karten-held"></div>
      <h2></h2>
      <ol></ol>
      <div class="karten-weiterzeile">
        <button type="button" class="btn big karten-weiter"></button>
        <div class="karten-warten" hidden><p></p><span aria-hidden="true"><i></i></span></div>
      </div>
    </div>
    <p class="sr" role="status"></p>
  </div>`);

  const root = $('.karten', el), q = s => $(s, root);
  const gegner = q('.karten-gegner'), mitte = q('.karten-mitte'), ich = q('.karten-ich'), hand = q('.karten-hand');
  const stapel = q('[data-ort="stapel"]'), ablage = q('[data-ort="ablage"]'), strafe = q('.karten-strafe');
  const behalten = q('.karten-behalten'), ruf = q('.karten-ruf'), sortKnopf = q('.karten-sortieren');
  const wahlBox = q('.karten-wahl'), sieg = q('.karten-sieg'), weiterKnopf = q('.karten-weiter'), sagen = q('[role=status]');
  const ring = createRing(q('.karten-ring'));

  const once = (node, s) => { if (node.textContent !== s) node.textContent = s; };
  const attr = (node, k, s) => { if (node.getAttribute(k) !== s) node.setAttribute(k, s); };
  const zeiten = new Set();
  const spaeter = (ms, fn) => { const t = setTimeout(() => { zeiten.delete(t); fn(); }, ms); zeiten.add(t); };
  // Nichts doppelt schicken, während die Antwort unterwegs ist
  const unterwegs = new Map();
  const einmal = (key, ms = 900) => {
    const now = performance.now();
    if (now - (unterwegs.get(key) ?? -1e9) < ms) return false;
    unterwegs.set(key, now);
    return true;
  };

  const karten = new Map(), oben = new Map(), gaeste = new Map(); // Knoten je Karte, Ablagekarte, Gegner
  let wahlKarte = null;     // Handkarte, die die Pfeiltasten gerade meinen
  let offen = null;         // laufende Auswahl: { k, art: 'farbe'|'ziel' }
  let frei = 0, siegDa = false, weiterZeit = -1e9, ringRichtung = 0, ringFarbe = '';

  const spielt = v => !v.watch && v.people.some(p => p.me);
  const aktiv = v => v.phase === 'zug' && !v.paused && spielt(v);
  const legbar = (v, k) => v.spielbar.includes(k) || v.rein.includes(k);

  // ---- Gegner, in Sitzreihenfolge ab mir ----
  function reihe(v) {
    const i = v.people.findIndex(p => p.me);
    return i < 0 ? v.people : [...v.people.slice(i + 1), ...v.people.slice(0, i)];
  }
  function drawGegner(v) {
    const leute = reihe(v);
    const sig = leute.map(p => p.id).join();
    if (gegner.dataset.sig !== sig) {
      gegner.dataset.sig = sig;
      gaeste.clear();
      put(gegner, html`${leute.map(p => html`<div class="karten-gast" data-sitz="${p.id}" role="group">
        <span class="karten-kopf">${figure(p.fig)}</span><b class="karten-name">${p.name}</b>
        <span class="karten-stand" aria-hidden="true"><span class="karten-faecher"></span><b class="karten-zahl"></b></span>
        <span class="karten-gerufen" hidden>KELLER!</span>
        <span class="karten-zeit" aria-hidden="true"><i></i></span>
        <button type="button" class="karten-fang" hidden>Erwischt!</button></div>`)}`);
      for (const node of gegner.children) gaeste.set(node.dataset.sitz, node);
    }
    for (const p of leute) {
      const node = gaeste.get(p.id), faecher = $('.karten-faecher', node), n = Math.min(p.n, FAECHER);
      node.classList.toggle('dran', p.dran && v.phase === 'zug');
      node.classList.toggle('letzte', p.n === 1);
      once($('.karten-zahl', node), String(p.n));
      while (faecher.children.length > n) faecher.lastElementChild.remove();
      while (faecher.children.length < n) {
        faecher.insertAdjacentHTML('beforeend', ruecken(v.ruecken).s);
      }
      [...faecher.children].forEach((c, i) => c.style.setProperty('--i', String(i - (n - 1) / 2)));
      node.classList.toggle('fangbar', !!p.fangbar && aktiv(v));
      $('.karten-gerufen', node).hidden = !(p.gerufen && p.n <= 2);
      const fang = $('.karten-fang', node);
      fang.hidden = !(p.fangbar && aktiv(v));
      attr(fang, 'aria-label', `${p.name} erwischt: ohne KELLER!-Ruf`);
      attr(node, 'aria-label', `${p.name}: ${zahl(p.n)}${p.dran ? ', ist dran' : ''}${p.ki ? ', KI' : ''}`);
    }
  }
  gegner.addEventListener('click', e => {
    const b = e.target.closest('.karten-fang'), v = stand.view;
    if (!b || !aktiv(v)) return;
    fangen(b.closest('[data-sitz]').dataset.sitz);
  });
  function fangen(p) {
    if (!einmal(`fang ${p}`)) return;
    send({ a: 'fang', r: stand.view.round, p });
    stand.emit('ui:fangen', { id: p });
  }

  // ---- Mitte ----
  function drawMitte(v) {
    const p = v.people.find(x => x.id === v.dran);
    once(q('.karten-dran'), v.phase === 'geben' ? 'Karten werden gegeben'
      : v.phase === 'ende' ? 'Runde vorbei'
      : v.ich && !v.watch ? v.gezogen != null ? 'Legen oder behalten?' : 'Du bist dran' : `${p?.name ?? 'Jemand'} ist dran`);
    mitte.classList.toggle('meins', v.ich && !v.watch && v.phase === 'zug');
    q('.karten-uhr').classList.toggle('aus', v.phase !== 'zug');

    // Ablage: Drehung und Versatz stehen fest je Karte, Knoten bleiben liegen
    const da = new Set(v.ablage.map(a => a.k));
    for (const [k, node] of oben) if (!da.has(k)) { node.remove(); oben.delete(k); }
    v.ablage.forEach((a, i) => {
      let node = oben.get(a.k);
      if (!node) {
        node = document.createElement('div');
        node.dataset.ablage = a.k;
        node.style.setProperty('--dreh', `${(a.k * 47) % 31 - 15}deg`);
        node.style.setProperty('--x', `${(a.k * 29) % 13 - 6}px`);
        node.style.setProperty('--y', `${(a.k * 13) % 11 - 5}px`);
        put(node, karte(a.k, { farbe: a.f }));
        oben.set(a.k, node);
        ablage.append(node);
      }
      node.style.zIndex = i + 1;
    });
    attr(ablage, 'aria-label', `Oben liegt ${kartenName(v.oben)}. Aktive Farbe ${FARBNAME[v.farbe] ?? ''}`);

    const farbe = q('.karten-farbe');
    attr(farbe, 'data-farbe', v.farbe ?? '');
    once(farbe, FARBNAME[v.farbe] ?? '');
    strafe.hidden = !v.strafe;
    once(strafe, v.strafe ? `STRAFE +${v.strafe}` : '');

    const ziehen = aktiv(v) && v.kann.ziehen, nur = ziehen && !v.spielbar.length && !v.rein.length;
    once($('b', stapel), String(v.stapel));
    once($('.karten-zieh', stapel), ziehen && v.strafe ? `+${v.strafe} ziehen` : 'Ziehen');
    stapel.classList.toggle('kann', ziehen);
    stapel.classList.toggle('muss', nur);
    attr(stapel, 'aria-disabled', String(!ziehen));
    attr(stapel, 'aria-keyshortcuts', 'Z');
    attr(stapel, 'aria-label', `${ziehen && v.strafe ? `${v.strafe} Karten ziehen` : 'Eine Karte ziehen'}. Noch ${v.stapel} im Stapel`);

    const passen = aktiv(v) && v.kann.passen;
    if (!passen && document.activeElement === behalten) zurHand();
    behalten.hidden = !passen;

    if (v.richtung !== ringRichtung) { ring.richtung(v.richtung, !ringRichtung); ringRichtung = v.richtung; }
    if (v.farbe !== ringFarbe) { ring.farbe(v.farbe); ringFarbe = v.farbe; }
  }
  function ziehen() {
    const v = stand.view;
    if (!aktiv(v) || !v.kann.ziehen || !einmal(`zieh ${v.zug} ${v.hand.length}`)) return;
    send({ a: 'zieh', r: v.round, n: v.zug });
    stand.emit('ui:ziehen', {});
  }
  function passen() {
    const v = stand.view;
    if (!aktiv(v) || !v.kann.passen || !einmal(`pass ${v.zug}`)) return;
    send({ a: 'pass', r: v.round, n: v.zug });
  }
  function rufen() {
    const v = stand.view;
    if (!aktiv(v) || !v.kann.rufen || !einmal('ruf')) return;
    send({ a: 'ruf', r: v.round });
    stand.emit('ui:rufen', {});
  }
  stapel.onclick = ziehen;
  behalten.onclick = passen;
  ruf.onclick = rufen;

  // ---- Meine Hand ----
  const folge = v => sortiert(v.hand, art);
  const zurHand = () => karten.get(wahlKarte)?.focus({ preventScroll: true });

  function drawHand(v) {
    const da = new Set(v.hand), liste = folge(v);
    // Fällt die gewählte Karte weg, rückt der Nachbar an ihre Stelle
    const hatFokus = hand.contains(document.activeElement);
    const alt = [...karten.keys()].sort((a, b) => karten.get(a).dataset.i - karten.get(b).dataset.i).indexOf(wahlKarte);
    for (const [k, node] of karten) if (!da.has(k)) { node.remove(); karten.delete(k); }
    for (const k of liste) {
      if (karten.has(k)) continue;
      const node = document.createElement('button');
      node.type = 'button';
      node.dataset.karte = k;
      node.className = 'neu';
      node.tabIndex = -1;
      put(node, html`<span class="karten-bild">${karte(k)}<em aria-hidden="true">Rein!</em></span>`);
      karten.set(k, node);
      hand.append(node);
    }
    if (!da.has(wahlKarte)) {
      wahlKarte = (alt >= 0 ? liste[Math.min(alt, liste.length - 1)] : liste.find(k => legbar(v, k)) ?? liste[0]) ?? null;
    }
    const mein = aktiv(v) && v.ich;
    hand.classList.toggle('meins', !!mein);
    liste.forEach((k, i) => {
      const node = karten.get(k), spielbar = aktiv(v) && v.spielbar.includes(k), rein = aktiv(v) && v.rein.includes(k);
      node.dataset.i = i;
      node.classList.toggle('spielbar', spielbar);
      node.classList.toggle('rein', rein);
      node.classList.toggle('matt', !!mein && !spielbar && !rein);
      node.classList.toggle('gezogen', v.gezogen === k);
      node.tabIndex = k === wahlKarte ? 0 : -1;
      attr(node, 'aria-disabled', String(!spielbar && !rein));
      attr(node, 'aria-label', `${kartenName(k)}${rein ? ', dazwischenwerfen' : spielbar ? ', passt' : ''}, ${i + 1} von ${liste.length}`);
    });
    if (hatFokus && !hand.contains(document.activeElement)) zurHand();

    const darf = aktiv(v) && v.kann.rufen;
    const selbst = v.people.find(p => p.me);
    ruf.classList.toggle('kann', darf);
    ruf.classList.toggle('gerufen', !!selbst?.gerufen);
    attr(ruf, 'aria-disabled', String(!darf));
    attr(ruf, 'aria-label', selbst?.gerufen ? 'KELLER! ist gerufen' : 'KELLER! rufen');
    once($('b', sortKnopf), art === 'wert' ? 'Wert' : 'Farbe');
    attr(sortKnopf, 'aria-label', `Sortiert nach ${art === 'wert' ? 'Wert' : 'Farbe'}. Umschalten`);
    legeHand(v);
  }

  // Plätze der Handkarten: nur transform, damit Sortieren von selbst gleitet
  function legeHand(v) {
    const liste = folge(v), n = liste.length, m = masse;
    if (!n || !m) return;
    const je = Math.ceil(n / m.reihen), breite = hand.clientWidth;
    const schritt = je > 1 ? Math.min(m.kb + 5, (breite - m.kb - 2 * m.rand) / (je - 1)) : 0;
    liste.forEach((k, i) => {
      const r = Math.floor(i / je), j = i - r * je, in_ = Math.min(je, n - r * je), mitten = (in_ - 1) / 2;
      const node = karten.get(k);
      if (!node) return; // wird gleich erst gebaut
      const x = (breite - ((in_ - 1) * schritt + m.kb)) / 2 + j * schritt;
      const bogen = m.reihen === 1 && in_ > 2 ? ((j - mitten) / mitten) ** 2 : 0;
      const dreh = m.reihen === 1 ? (j - mitten) * Math.min(2, 12 / in_) : 0;
      node.style.transform = `translate(${Math.round(x)}px,${Math.round(m.hub + r * m.tritt + bogen * m.bogen)}px) rotate(${dreh.toFixed(2)}deg)`;
      node.style.zIndex = i + 1;
      // Neue Karten liegen sofort an ihrem Platz, erst danach gleiten sie
      if (node.classList.contains('neu')) { void node.offsetWidth; node.classList.remove('neu'); }
    });
  }

  function legen(k) {
    const v = stand.view;
    if (!aktiv(v) || offen) return;
    const node = karten.get(k);
    if (!legbar(v, k)) {
      node?.classList.remove('wackel');
      void node?.offsetWidth;
      node?.classList.add('wackel');
      stand.emit('ui:fehler', { k });
      return;
    }
    const { w } = karteVon(k);
    if (w === 'wahl' || w === '+4') return waehleFarbe(k);
    if (w === '7' && v.regeln.siebennull && v.hand.length > 1) return waehleZiel(k);
    schicke(k);
  }
  function schicke(k, mehr = {}) {
    const v = stand.view;
    if (!aktiv(v) || !legbar(v, k) || !einmal(`leg ${k}`)) return;
    send({ a: 'leg', r: v.round, k, ...mehr });
    stand.emit('ui:legen', { k });
  }
  hand.addEventListener('click', e => {
    const b = e.target.closest('[data-karte]');
    if (!b) return;
    merke(+b.dataset.karte);
    legen(+b.dataset.karte);
  });
  hand.addEventListener('focusin', e => { const b = e.target.closest('[data-karte]'); if (b) merke(+b.dataset.karte); });
  function merke(k) {
    wahlKarte = k;
    for (const [n, node] of karten) node.tabIndex = n === k ? 0 : -1;
  }

  sortKnopf.onclick = () => {
    art = art === 'farbe' ? 'wert' : 'farbe';
    try { localStorage.setItem(SPEICHER, art); } catch { /* privates Fenster */ }
    drawHand(stand.view);
    stand.emit('ui:sortieren', { art });
  };

  // ---- Auswahl: Farbe oder Mitspieler ----
  function zu() {
    if (!offen) return;
    const { art: was } = offen;
    offen = null;
    if (was === 'farbe') farbrad.zu?.();
    const drin = wahlBox.contains(document.activeElement) || document.activeElement === document.body;
    wahlBox.hidden = true;
    wahlBox.replaceChildren();
    if (drin) zurHand();
  }
  async function waehleFarbe(k) {
    const meins = offen = { k, art: 'farbe', zug: stand.view.zug };
    wahlBox.hidden = false;
    const f = await farbrad(wahlBox);
    if (offen !== meins) return; // inzwischen abgebrochen
    offen = null;
    wahlBox.hidden = true;
    wahlBox.replaceChildren();
    zurHand();
    if (!f) return;
    stand.emit('ui:farbe', { f });
    schicke(k, { f });
  }
  function waehleZiel(k) {
    const v = stand.view;
    offen = { k, art: 'ziel', zug: v.zug };
    put(wahlBox, html`<div class="karten-blatt" role="dialog" aria-modal="true" aria-labelledby="karten-zieltitel">
      <h3 id="karten-zieltitel">Mit wem tauschst du die Hand?</h3>
      <div class="karten-ziele">${reihe(v).map(p => html`<button type="button" data-ziel="${p.id}" aria-label="${p.name}, ${zahl(p.n)}">${figure(p.fig)}<b>${p.name}</b><small>${zahl(p.n)}</small></button>`)}</div>
      <button type="button" class="btn quiet" data-ab>Abbrechen</button></div>`);
    wahlBox.hidden = false;
    $('[data-ziel]', wahlBox)?.focus({ preventScroll: true });
  }
  wahlBox.addEventListener('click', e => {
    if (offen?.art !== 'ziel') return;
    const ziel = e.target.closest('[data-ziel]');
    if (ziel) { const { k } = offen; zu(); schicke(k, { z: ziel.dataset.ziel }); }
    else if (e.target === wahlBox || e.target.closest('[data-ab]')) zu();
  });

  // ---- Ergebnis ----
  function drawSieg(v) {
    const r = v.ergebnis;
    sieg.hidden = !r;
    for (const node of [gegner, mitte, ich]) node.inert = !!r;
    if (!r) return;
    const selbst = spielt(v) ? v.people.find(p => p.me) : null;
    if (!siegDa) {
      siegDa = true;
      zu();
      frei = performance.now() + SPERRE;
      const sieger = v.people.find(p => p.id === r.sieger), titel = selbst?.id === r.sieger ? 'Du gewinnst!' : `${r.name} gewinnt!`;
      put(q('.karten-held'), html`${figure(sieger?.fig ?? {})}`);
      once($('h2', sieg), titel);
      put($('ol', sieg), html`${r.plaetze.map(p => html`<li class="${p.id === selbst?.id ? 'ich' : ''}">
        <i>${p.platz}.</i><span class="karten-kopf">${figure(v.people.find(x => x.id === p.id)?.fig ?? {})}</span><b>${p.name}</b>
        <span class="karten-rest" role="img" aria-label="${p.n ? p.karten.map(kartenName).join(', ') : 'keine Karte'}">${p.karten.slice(0, 8).map(k => karte(k))}${p.karten.length > 8 ? html`<small>+${p.karten.length - 8}</small>` : ''}</span>
        <small class="karten-punkte">${zahl(p.n)}, ${p.punkte} Pkt.</small><strong>${p.gain ? `+${p.gain}` : '+0'}</strong></li>`)}`);
      sagen.textContent = titel;
      spaeter(SPERRE + 20, () => {
        const a = document.activeElement;
        if (!weiterKnopf.hidden && (!a || a === document.body || root.contains(a))) weiterKnopf.focus({ preventScroll: true });
      });
    }
    const fertig = !!selbst && (selbst.ready || performance.now() - weiterZeit < 4000);
    const menschen = v.people.filter(p => !p.ki);
    weiterKnopf.hidden = !selbst || fertig;
    once(weiterKnopf, v.round + 1 >= v.of ? 'Zum Ergebnis' : 'Nächste Runde');
    const bereit = menschen.filter(p => p.ready || (p.me && fertig)).length;
    q('.karten-warten').hidden = !weiterKnopf.hidden;
    once(q('.karten-warten p'), !selbst ? 'Gleich geht es weiter' : `Warte auf die anderen ${bereit}/${menschen.length}`);
    passeSieg();
  }
  // So viel zeigen, wie ohne Scrollen passt
  function passeSieg() {
    if (sieg.hidden) return;
    for (let stufe = 0; stufe < 6; stufe++) {
      sieg.dataset.enge = stufe;
      if (sieg.scrollHeight <= sieg.clientHeight && sieg.scrollWidth <= sieg.clientWidth) break;
    }
  }
  function weiter() {
    const v = stand.view, selbst = v.people.find(p => p.me);
    if (v.phase !== 'ende' || v.paused || !spielt(v) || selbst.ready || performance.now() < frei || performance.now() - weiterZeit < 4000) return;
    weiterZeit = performance.now();
    send({ a: 'weiter', r: v.round });
    spaeter(4050, () => drawSieg(stand.view));
    drawSieg(v);
  }
  weiterKnopf.onclick = weiter;

  // ---- Tastatur ----
  function onKey(e) {
    if (!root.isConnected || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input,textarea,select,[contenteditable],dialog,#chat') || document.querySelector('dialog[open]') || root.closest('[inert]')) return;
    const v = stand.view;
    if (v.paused) return;
    if (offen) {
      if (e.key === 'Escape' && offen.art === 'ziel') { e.preventDefault(); zu(); }
      return;
    }
    const drueck = e.key === 'Enter' || e.key === ' ';
    if (drueck && e.repeat) { if (root.contains(e.target)) e.preventDefault(); return; }
    if (e.repeat) return;
    if (v.phase === 'ende') {
      if (drueck && !e.target.closest?.('button,a,summary')) { e.preventDefault(); weiter(); }
      return;
    }
    if (!spielt(v)) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const liste = folge(v);
      if (!liste.length) return;
      e.preventDefault();
      let i = liste.indexOf(wahlKarte);
      if (hand.contains(e.target)) i = (i + (e.key === 'ArrowLeft' ? -1 : 1) + liste.length) % liste.length;
      merke(liste[Math.max(0, i)]);
      return zurHand();
    }
    if (drueck) { // nur wenn nichts anderes den Fokus hat
      if (e.target === document.body && wahlKarte != null) { e.preventDefault(); legen(wahlKarte); }
      return;
    }
    const tat = { z: ziehen, k: rufen, s: () => sortKnopf.click(), b: passen }[e.key.toLowerCase()];
    if (tat) { e.preventDefault(); tat(); }
  }
  document.addEventListener('keydown', onKey);

  // ---- Maße: alles passt ohne Scrollen ----
  let masse = null;
  function layout() {
    if (!root.isConnected) return;
    const W = root.clientWidth, H = root.clientHeight, v = stand.view;
    if (!W || !H) return;
    const schmal = W < 640, flach = H < 380, leute = reihe(v), m = leute.length;
    const seiten = !schmal && W >= 650 && H >= 400 && m >= 3;
    const je = seiten ? (m <= 5 ? 1 : m <= 7 ? 2 : 3) : 0, obenZahl = m - 2 * je;
    const sb = seiten ? Math.min(140, Math.max(104, W * .13)) : 0;
    // Oben: so viele nebeneinander, wie mit mindestens 52 px gehen
    const proReihe = Math.max(1, Math.min(obenZahl, Math.floor((W + 4) / 56)));
    const zeilen = obenZahl ? Math.ceil(obenZahl / proReihe) : 0;
    const gh = H >= 600 ? 108 : H >= 450 && !schmal ? 94 : zeilen > 1 ? 62 : H < 450 ? 66 : 80;
    const gb = Math.min(132, (W - 2 * (seiten ? 8 : 0) - (proReihe - 1) * 4) / Math.max(1, proReihe));
    const o = zeilen ? zeilen * gh + (zeilen - 1) * 4 : 0;

    // Hand: erst eine Reihe, dann zwei, notfalls drei
    const schauen = !spielt(v), n = v.hand.length || 1;
    const knopf = schmal ? 0 : flach ? 84 : 104;
    const hb = Math.max(100, W - 2 * knopf - (knopf ? 16 : 0));
    let ch = Math.round(Math.min(schmal ? 104 : 140, Math.max(56, H * (flach ? .27 : .22))));
    let kb = ch / 1.4, reihen = 1;
    const rand = () => reihen > 1 ? 4 : 4 + Math.ceil(ch * .1); // Platz für die gedrehten Ecken außen
    const passt = () => Math.ceil(n / reihen) < 2 || (hb - kb - 2 * rand()) / (Math.ceil(n / reihen) - 1) >= STREIFEN;
    // Lieber erst etwas kleinere Karten als gleich eine Reihe mehr
    const voll = ch;
    for (;;) {
      ch = voll; kb = ch / 1.4;
      while (!passt() && ch > voll * .8) { ch -= 2; kb = ch / 1.4; }
      if (passt() || reihen === 3) break;
      reihen++;
    }
    const hub = reihen > 1 ? 12 : 18, bogen = reihen > 1 ? 0 : 8, anteil = schmal ? .58 : .62;
    ch = Math.max(44, Math.min(ch, (H * .42 - hub - bogen) / (1 + (reihen - 1) * anteil)));
    kb = ch / 1.4;
    while (!passt() && kb > 30) { kb -= 2; ch = kb * 1.4; }
    const tritt = ch * anteil;
    const u = schauen ? (schmal ? 78 : 58) : Math.ceil(Math.max(hub + ch + bogen + (reihen - 1) * tritt + 7, schmal ? 0 : 96));
    masse = { kb, ch, reihen, hub, bogen, tritt, rand: rand() };

    // Mitte
    const mb = W - 2 * sb, mh = H - u - o;
    const quer = mb > 460 && mh < 210;
    const fuss = schmal && !schauen ? 60 : 42;
    const kartenB = Math.round(Math.max(44, Math.min(112, quer ? (mh - 22) / 1.5 : (mh - 30 - fuss - 14) / 1.5, mb * (quer ? .12 : .2))));

    root.classList.toggle('schmal', schmal);
    root.classList.toggle('quer', quer);
    root.classList.toggle('flach', flach);
    root.classList.toggle('viele', reihen > 1);
    root.classList.toggle('eng', mh < 200 || mb < 560);
    root.classList.toggle('knapp', mh < 130);
    for (const [k, w] of [['--u', u], ['--o', o], ['--s', sb], ['--kb', kb], ['--ch', ch], ['--cm', kartenB]]) root.style.setProperty(k, `${Math.round(w * 10) / 10}px`);

    // Gegner: links von unten nach oben, dann oben, dann rechts hinunter (Uhrzeigersinn)
    const platz = (node, x, y, b, h) => {
      Object.assign(node.style, { left: `${Math.round(x)}px`, top: `${Math.round(y)}px`, width: `${Math.floor(b)}px`, height: `${Math.floor(h)}px` });
      node.classList.toggle('klein', h < 90 || b < 84);
      node.classList.toggle('winzig', h < 74);
      node.classList.toggle('schlank', b < 84);
    };
    const seitenH = H - u, sh = je ? Math.min(112, (seitenH - (je - 1) * 6) / je) : 0, start = (seitenH - (je * sh + (je - 1) * 6)) / 2;
    const obenB = W - 2 * sb;
    leute.forEach((p, i) => {
      const node = gaeste.get(p.id);
      if (!node) return;
      if (i < je) platz(node, 0, start + (je - 1 - i) * (sh + 6), sb - 6, sh);
      else if (i >= m - je) platz(node, W - sb + 6, start + (i - (m - je)) * (sh + 6), sb - 6, sh);
      else {
        const j = i - je, z = Math.floor(j / proReihe), inZ = Math.min(proReihe, obenZahl - z * proReihe);
        const b = Math.min(gb, (obenB - (proReihe - 1) * 4) / proReihe);
        const abstand = Math.max(4, Math.min(22, (obenB - inZ * b) / (inZ + 1)));
        platz(node, sb + (obenB - (inZ * b + (inZ - 1) * abstand)) / 2 + (j - z * proReihe) * (b + abstand), z * (gh + 4), b, gh);
      }
    });
    legeHand(v);
    passeSieg();
  }

  // ---- Rahmen ----
  function tick(left, total) {
    const v = stand.view, anteil = Math.max(0, Math.min(1, left / (total || 1))), heiss = v.phase === 'zug' && left <= 5000;
    const balken = [q('.karten-uhr i'), q('.karten-warten i')];
    const p = gaeste.get(v.dran);
    if (p) balken.push($('.karten-zeit i', p));
    for (const b of balken) b.style.transform = `scaleX(${anteil})`;
    once(q('.karten-uhr b'), v.phase === 'zug' ? String(Math.ceil(left / 1000)) : '');
    q('.karten-uhr').classList.toggle('heiss', heiss);
  }
  function render(v) {
    const dabei = spielt(v), selbst = v.people.find(p => p.me);
    root.dataset.phase = v.phase;
    root.dataset.farbe = v.farbe ?? '';
    if (selbst && dabei) ich.dataset.sitz = selbst.id; else ich.removeAttribute('data-sitz');
    q('.karten-schauen').hidden = dabei;
    for (const node of [hand, ruf, sortKnopf]) node.hidden = !dabei;
    ich.classList.toggle('dran', dabei && v.ich && v.phase === 'zug');
    if (offen && (v.zug !== offen.zug && !v.rein.includes(offen.k) || !aktiv(v) || !legbar(v, offen.k))) zu();
    drawGegner(v);
    drawMitte(v);
    layout();
    if (dabei) drawHand(v);
    drawSieg(v);
    tick(stand.left() || v.left, v.total);
  }

  stand.on('stand', ({ view }) => render(view));
  stand.on('zeit', ({ left, total }) => tick(left, total));
  stand.on('dran', ({ me }) => { if (me && !stand.view.watch) sagen.textContent = 'Du bist dran'; });
  stand.on('strafe', ({ n, vorher }) => { if (n > vorher) sagen.textContent = `Strafe: ${n} Karten`; });

  const groesse = new ResizeObserver(layout);
  stand.on('ende', () => {
    document.removeEventListener('keydown', onKey);
    zu();
    for (const t of zeiten) clearTimeout(t);
    groesse.disconnect();
    ring.close();
  });

  render(first);
  groesse.observe(root);
}
