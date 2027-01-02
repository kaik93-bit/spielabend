// Keller-Verräter: Lobby, Rollenkarte, Anzeige im Spiel, Endbild. Aussehen: css/games/verrat.css, Vertrag: docs/verrat.md
import { html, put, $ } from '../util.js';
import { R, FARBEN } from './basis.js';
import { ARTEN, AUFGABEN, STATIONEN, RAEUME, LUKEN, raumBei } from './karte.js';
import { PREISE } from './preise.js';
import { SKINS } from './skins.js';
import * as figuren from './figuren.js';

// Nur anfassen, was sich wirklich geändert hat
const txt = (el, v) => { if (el._t !== v) el.textContent = el._t = v; };
const show = (el, on) => { if (el.hidden === !!on) el.hidden = !on; };
const attr = (el, name, v) => { if (el.getAttribute(name) !== String(v)) el.setAttribute(name, v); };
const cls = (el, name, on) => { if (el.classList.contains(name) !== !!on) el.classList.toggle(name, !!on); };
const sek = ms => Math.ceil(ms / 1000);
const raumName = id => RAEUME.find(r => r.id === id)?.name ?? '';
const tippt = el => el?.matches?.('input,textarea,select,[contenteditable]:not([contenteditable=false])');

const svg = d => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const SACK = 'M9 8C4 11 3 21 12 21s8-10 3-13M8.500 8h7M9 8L7.500 4l2.700 1L12 3l1.800 2 2.700-1L15 8';
const BILD = {
  aufgabe: 'M11 13l9-9M9 11l4 4-6 5.500Q5 22 3.500 20.500T3.500 17z',
  reparatur: 'M12 4v4M7 4h10M12 8a6.500 6.500 0 1 0 .01 0M12 12.500v4M8.500 16.500l3.500-2 3.500 2',
  kamera: 'M4 8h16v11H4zM8 3l4 5 4-5M16.500 11.500v.01M16.500 15v.01M7 11h6v5H7z',
  glocke: 'M5 17q2-2 2-6a5 5 0 0 1 10 0q0 4 2 6zM10 20.500h4M12 6V3',
  melden: `${SACK}M12 11.500v4M12 18v.01`,
  einsacken: 'M5 12C3 21 7 21.500 12 21.500S21 21 19 12M5 12q7 4 14 0M5 12q2.500-2 4-2M19 12q-2.500-2-4-2M12 2v8M9 7l3 3 3-3',
  luke: 'M9 2.500V16M15 2.500V16M9 5.500h6M9 9.500h6M9 13.500h6M6.500 13C1 15 3 21 12 21s11-6 5.500-8',
  sabotage: 'M6 2.500V7M12 2.500V7M3.500 7h11v3.500a5.500 5.500 0 0 1-11 0zM9 16v5.500M18.500 10l-3 5.500h5L17.500 21',
  licht: 'M9 18h6M10 21.500h4M8.500 15.500A6.500 6.500 0 1 1 15.500 15.500V18h-7zM12 9l-1.500 3h3L12 15',
  knarren: 'M5 21.500V3h9v18.500M14 5l5 2v14l-5-1.500M11 12.500v.01M2.500 21.500H21',
  folgen: 'M2 12q4-6.500 10-6.500T22 12q-4 6.500-10 6.500T2 12zM12 9a3 3 0 1 0 .01 0',
  links: 'M15 5l-7 7 7 7', rechts: 'M9 5l7 7-7 7',
  haken: 'M5 12.500l4.500 4.500L19 7', pfeil: 'M6 9l6 6 6-6', zu: 'M5 5l14 14M19 5L5 19',
  teilen: 'M4 12v7h16v-7M12 15V3M8 7l4-4 4 4',
};
// Knöpfe im Spiel sind Kronkorken: Kreis mit gezacktem Rand
const KORKEN = Array.from({ length: 126 }, (_, i) => { const a = i / 126 * Math.PI * 2, r = 46.5 + 2.8 * Math.cos(a * 21); return `${i ? 'L' : 'M'}${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}`; }).join('') + 'z';
const SACKTIPP = `Sack ${matchMedia('(pointer:coarse)').matches ? 'antippen' : 'anklicken'} zum Melden`;
const TATEN = [['luke', 'Luke', 'F'], ['sabotage', 'Sabotage', 'Tab'], ['melden', 'Melden', 'R'], ['nutzen', 'Nutzen', 'E'], ['einsacken', 'Einsacken', 'Q'], ['licht', 'Licht', 'Q'], ['knarren', 'Tür', 'F'], ['folgen', 'Zuschauen', 'R']];
const NUTZEN = { aufgabe: 'Anpacken', reparatur: 'Reparieren', kamera: 'Ansehen', glocke: 'Läuten' };

const WAHL = [
  ['verraeter', 'Verräter', [[1, '1'], [2, '2']]],
  ['ki', 'KI-Mitspieler', [[0, 'Keine'], [5, '5'], [7, '7']]],
  ['aufgaben', 'Aufgaben pro Person', [[3, '3'], [4, '4'], [6, '6']]],
  ['abkling', 'Sack-Pause', [[20, '20 s'], [30, '30 s'], [40, '40 s']]],
  ['stimmzeit', 'Zeit zum Abstimmen', [[30, '30 s'], [45, '45 s'], [75, '75 s']]],
];
const GRUND = {
  aufgaben: 'Alle Aufgaben sind erledigt, der Bunker läuft.', erwischt: 'Im Keller ist kein Verräter mehr übrig.',
  ueberzahl: 'Es sind zu wenige Kellerkinder übrig.', heizung: 'Der Heizkessel wurde nicht rechtzeitig gerettet.',
};

// Figur in ein eigenes Canvas, denn portrait darf seine Bilder merken und mehrfach herausgeben
function male(canvas, farbe, skin) {
  const sig = `${farbe} ${skin}`;
  if (canvas._s === sig) return;
  const px = +canvas.dataset.px, d = Math.min(2, devicePixelRatio || 1), b = figuren.portrait?.(farbe, skin, px <= 48 ? px * 1.6 : px);
  if (!b) return;
  canvas._s = sig;
  canvas.width = canvas.height = Math.round(px * d);
  // Kleine Bilder zeigen nur Kopf und Hut, sonst erkennt man nichts
  const c = canvas.getContext('2d'), s = b.width * 0.64;
  if (px <= 48) c.drawImage(b, (b.width - s) / 2, b.height * 0.02, s, s, 0, 0, canvas.width, canvas.height);
  else c.drawImage(b, 0, 0, canvas.width, canvas.height);
}
const figur = (p, px) => html`<canvas data-px="${px}" data-f="${p.farbe}" data-s="${p.skin}" aria-hidden="true"></canvas>`;
const maleAlle = el => { for (const c of el.querySelectorAll('canvas[data-f]')) male(c, +c.dataset.f, +c.dataset.s); };

export function createHud(app) {
  const { game, bus, root } = app, touch = matchMedia('(pointer:coarse)').matches;
  // Eigene Ebene: in .verrat-hud liegen auch Karte, Warnungen und Sitzung
  const hud = document.createElement('div');
  hud.className = 'verrat-ui-anzeige' + (app.calm ? ' verrat-ui-ruhig' : '') + (touch ? ' verrat-ui-touch' : '');
  put(hud, html`
    <section class="verrat-ui-glas verrat-ui-stand" aria-label="Aufgaben" hidden>
      <button type="button" class="verrat-ui-kopf" aria-expanded="true" aria-controls="verrat-ui-liste">
        <span class="verrat-ui-rolle"></span><span class="verrat-ui-zahl"></span>${svg(BILD.pfeil)}
        <span class="verrat-ui-balken"><i></i></span>
      </button>
      <div class="verrat-ui-liste" id="verrat-ui-liste"><p></p><ul></ul></div>
    </section>
    <p class="verrat-ui-glas verrat-ui-info" role="status" hidden></p>
    <div class="verrat-ui-unten" hidden>
      <div class="verrat-ui-glas verrat-ui-folge" role="group" aria-label="Zuschauen" hidden>
        <button type="button" data-dir="-1" aria-label="Vorherige Person" title="Vorherige Person (T)">${svg(BILD.links)}</button><canvas data-px="36" aria-hidden="true"></canvas>
        <p aria-live="polite"><small>Du schaust zu</small><b></b></p>
        <button type="button" data-dir="1" aria-label="Nächste Person" title="Nächste Person (R)">${svg(BILD.rechts)}</button><button type="button" data-aus="1" aria-label="Zuschauen beenden" title="Zuschauen beenden">${svg(BILD.zu)}</button></div>
      <p class="verrat-ui-tipp" aria-live="polite" hidden></p>
      <div class="verrat-ui-netz" role="group" aria-label="Durch den Schacht kriechen" hidden></div>
      <div class="verrat-ui-taten">${TATEN.map(([was, name, taste]) => html`<button type="button" class="verrat-ui-tat" data-was="${was}" aria-keyshortcuts="${taste}" hidden>
        <svg class="verrat-ui-korken" viewBox="0 0 100 100" aria-hidden="true"><path d="${KORKEN}"/><circle cx="50" cy="50" r="38" pathLength="100"/></svg>
        ${svg(BILD[was] ?? BILD.aufgabe)}<b></b><span>${name}</span><kbd aria-hidden="true">${taste}</kbd></button>`)}</div>
    </div>

    <div class="verrat-ui-leiste" hidden><button type="button" class="btn quiet verrat-ui-glas verrat-ui-oeffnen">Aussehen und Regeln</button><button type="button" class="btn verrat-ui-start">Spiel starten</button></div>
    <div class="verrat-ui-schirm verrat-ui-lobby" hidden>
      <section class="verrat-ui-glas verrat-ui-karton" aria-labelledby="verrat-ui-titel" data-tab="ich">
        <header><h2 id="verrat-ui-titel">Keller-Verräter</h2>
          <div class="verrat-ui-tabs" role="group" aria-label="Bereich">${[['ich', 'Aussehen'], ['regeln', 'Regeln'], ['leute', 'Leute']].map(([k, n]) => html`<button type="button" data-tab="${k}">${n}</button>`)}</div>
          <button type="button" class="verrat-ui-umsehen" aria-label="Lobby einklappen und im Keller umsehen"><span>Umsehen</span>${svg(BILD.pfeil)}</button></header>
        <section class="verrat-ui-ich" aria-label="Dein Aussehen">
          <div class="verrat-ui-vorschau"><canvas data-px="220" aria-hidden="true"></canvas><p><b></b><span></span></p></div>
          <div class="verrat-ui-farben" role="group" aria-label="Farbe">${FARBEN.map(([name, f], i) => html`<button type="button" data-i="${i}" style="--c:${f}" aria-label="${name}">${svg(BILD.haken)}</button>`)}</div>
          <div class="verrat-ui-skins" role="group" aria-label="Kopfbedeckung">${SKINS.map((s, i) => html`<button type="button" data-i="${i}" aria-label="${s.name}" title="${s.name}"><canvas data-px="44" aria-hidden="true"></canvas></button>`)}</div>
          <p class="verrat-ui-voll" hidden>Der Keller ist voll, du schaust diese Runde zu.</p>
        </section>
        <section class="verrat-ui-regeln" aria-label="Regeln"><h3>Regeln</h3>
          <div>${WAHL.map(([r, name, l]) => html`<div class="verrat-ui-regel" role="group" aria-label="${name}"><span>${name}</span><p>${l.map(([v, t]) => html`<button type="button" data-r="${r}" data-v="${v}">${t}</button>`)}</p><b></b></div>`)}
          <p class="verrat-ui-klein"></p></div></section>
        <section class="verrat-ui-leute" aria-label="Leute im Keller"><h3></h3><ul></ul></section>
        <footer><button type="button" class="btn quiet verrat-ui-teilen" aria-label="In Discord teilen">${svg(BILD.teilen)}<span>In Discord teilen</span></button>
          <button type="button" class="btn big verrat-ui-start">SPIEL STARTEN</button><p class="verrat-ui-warte">Der Gastgeber startet gleich das Spiel.</p></footer>
      </section>
    </div>

    <div class="verrat-ui-schirm verrat-ui-rollen" hidden><section class="verrat-ui-ausweis" role="status"></section></div>

    <div class="verrat-ui-schirm verrat-ui-ende" hidden>
      <section class="verrat-ui-glas verrat-ui-karton" aria-labelledby="verrat-ui-sieger">
        <div class="verrat-ui-sieg"><p></p><h2 id="verrat-ui-sieger"></h2><span></span></div>
        <div class="verrat-ui-reiter" role="group" aria-label="Ansicht"><button type="button" data-seite="leute" aria-pressed="true">Ergebnis</button><button type="button" data-seite="preise" aria-pressed="false">Auszeichnungen</button></div>
        <ul></ul>
        <section class="verrat-ui-preise" aria-label="Auszeichnungen"><h3>Auszeichnungen</h3><ol></ol></section>
        <footer><button type="button" class="btn quiet verrat-ui-ehrung">Zur Siegerehrung</button><button type="button" class="btn verrat-ui-nochmal">Nochmal spielen</button>
          <p class="verrat-ui-warte">Gleich entscheidet der Gastgeber, wie es weitergeht.</p></footer>
      </section>
    </div>`);
  app.hudRoot.append(hud);

  const q = sel => $(sel, hud), all = sel => [...hud.querySelectorAll(sel)];
  const stand = q('.verrat-ui-stand'), kopf = q('.verrat-ui-kopf'), rolle = q('.verrat-ui-rolle'), zahl = q('.verrat-ui-zahl'), balken = q('.verrat-ui-balken i'), liste = q('.verrat-ui-liste'), [auftrag, punkte] = liste.children;
  const info = q('.verrat-ui-info'), unten = q('.verrat-ui-unten'), tipp = q('.verrat-ui-tipp'), netz = q('.verrat-ui-netz'), taten = q('.verrat-ui-taten');
  const tat = Object.fromEntries(all('.verrat-ui-tat').map(b => [b.dataset.was, { b, ring: $('circle', b), bild: $('svg:not(.verrat-ui-korken) path', b), zahl: $('b', b), name: $('span', b), art: '', rest: -1 }]));
  const lobby = q('.verrat-ui-lobby'), karton = $('.verrat-ui-karton', lobby), leiste = q('.verrat-ui-leiste'), tabs = all('.verrat-ui-tabs button'), teilen = q('.verrat-ui-teilen'), starts = all('.verrat-ui-start');
  const vorschau = q('.verrat-ui-vorschau canvas'), [vorName, vorText] = q('.verrat-ui-vorschau p').children, farben = all('.verrat-ui-farben button'), skins = all('.verrat-ui-skins button');
  const regeln = all('.verrat-ui-regel'), klein = q('.verrat-ui-klein'), leuteZahl = q('.verrat-ui-leute h3'), leute = q('.verrat-ui-leute ul');
  const rollen = q('.verrat-ui-rollen'), ausweis = q('.verrat-ui-ausweis'), ende = q('.verrat-ui-ende'), sieg = q('.verrat-ui-sieg'), alle = $('ul', ende), preisliste = $('.verrat-ui-preise ol', ende), endKarton = $('.verrat-ui-karton', ende), reiter = all('.verrat-ui-reiter button');
  const folge = q('.verrat-ui-folge'), folgeBild = $('canvas', folge), folgeName = $('b', folge), folgeAus = $('[data-aus]', folge);

  const offs = [];
  const listen = (el, name, fn) => { el.addEventListener(name, fn); offs.push(() => el.removeEventListener(name, fn)); };
  const on = (name, fn) => offs.push(bus.on(name, fn));
  const klick = () => bus.emit('klang', { was: 'klick' });
  const sende = m => { klick(); bus.emit('ui:sende', m); };
  const ich = () => game.leute.get(game.nr);

  let zu = false, wait = 1, geistZeit = 0, warGeist = false, listeSig = '', leuteSig = '', endeSig = '', netzSig = '';
  let eng = false, offen = null; // offen: eigene Wahl, sonst entscheidet der Platz

  // ---- Knöpfe ----
  for (const was in tat) {
    const { b } = tat[was], los = () => { if (b.getAttribute('aria-disabled') !== 'true') bus.emit('ui:tat', { was }); };
    // Schon beim Aufsetzen: mit dem zweiten Finger neben dem Lenken gibt es kein click
    listen(b, 'pointerdown', e => { if (e.button === 0) { e.preventDefault(); los(); } });
    listen(b, 'mousedown', e => e.preventDefault());
    listen(b, 'click', e => { if (!e.detail) los(); });
  }
  const schalte = b => { klick(); bus.emit('ui:tat', { was: 'folgen', dir: +b.dataset.dir || 1, aus: !!b.dataset.aus }); };
  listen(folge, 'pointerdown', e => { const b = e.target.closest('button'); if (b && e.button === 0) { e.preventDefault(); schalte(b); } });
  listen(folge, 'click', e => { const b = e.target.closest('button'); if (b && !e.detail) schalte(b); });
  const seite = k => { attr(endKarton, 'data-seite', k); for (const b of reiter) attr(b, 'aria-pressed', b.dataset.seite === k); };
  for (const b of reiter) listen(b, 'click', () => { klick(); seite(b.dataset.seite); });
  listen(netz, 'pointerdown', e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); bus.emit('ui:sende', { a: 'luke', id: +b.dataset.id }); } });
  listen(netz, 'click', e => { const b = e.target.closest('button'); if (b && !e.detail) bus.emit('ui:sende', { a: 'luke', id: +b.dataset.id }); });
  listen(kopf, 'click', () => { offen = kopf.getAttribute('aria-expanded') !== 'true'; klick(); klappe(); });
  const einklappen = an => { zu = an; klick(); zeige(); (an ? $('.verrat-ui-oeffnen', leiste) : q('.verrat-ui-umsehen')).focus({ preventScroll: true }); };
  listen(q('.verrat-ui-umsehen'), 'click', () => einklappen(true));
  listen($('.verrat-ui-oeffnen', leiste), 'click', () => einklappen(false));
  for (const t of tabs) listen(t, 'click', () => { klick(); tab(t.dataset.tab); });
  for (const b of starts) listen(b, 'click', () => sende({ a: 'start' }));
  listen(teilen, 'click', () => { klick(); document.getElementById('discord')?.click(); });
  for (const b of farben) listen(b, 'click', () => { if (b.getAttribute('aria-disabled') === 'true') return; figuren.merke?.('farbe', +b.dataset.i); sende({ a: 'farbe', i: +b.dataset.i }); });
  for (const b of skins) listen(b, 'click', () => { figuren.merke?.('skin', +b.dataset.i); sende({ a: 'skin', i: +b.dataset.i }); });
  for (const z of regeln) listen(z, 'click', e => { const b = e.target.closest('button'); if (b) sende({ a: 'regel', r: b.dataset.r, v: +b.dataset.v }); });
  listen(q('.verrat-ui-nochmal'), 'click', () => sende({ a: 'nochmal' }));
  listen(q('.verrat-ui-ehrung'), 'click', () => sende({ a: 'ende' }));
  // Nach einem Mausklick den Fokus abgeben, damit Leertaste und Pfeile wieder der Figur gehören
  listen(hud, 'click', e => { const b = e.target.closest('button'); if (b && e.detail) document.activeElement?.blur?.(); });
  listen(window, 'keydown', e => {
    if (e.key !== 'Escape' || lobby.hidden || app.fenster.name || tippt(e.target) || document.querySelector('dialog[open]')) return;
    if (e.target === document.body || root.contains(e.target)) einklappen(true);
  });

  function tab(k) { attr(karton, 'data-tab', k); for (const t of tabs) attr(t, 'aria-pressed', t.dataset.tab === k); }
  function klappe() { const auf = offen ?? !eng; attr(kopf, 'aria-expanded', auf); show(liste, auf && !!game.ich); }
  const platz = new ResizeObserver(([e]) => { const k = e.contentRect.width < 640 || e.contentRect.height < 420; if (k !== eng) { eng = k; klappe(); } });
  platz.observe(root);

  // ---- Lobby ----
  function zeigeLobby() {
    const m = ich(), da = [...game.leute.values()].sort((a, b) => a.ki - b.ki || a.nr - b.nr);
    show(teilen, document.getElementById('discord'));
    for (const b of starts) show(b, game.host);
    show($('.verrat-ui-warte', lobby), !game.host);
    show(q('.verrat-ui-voll'), !m);
    for (const k of ['.verrat-ui-vorschau', '.verrat-ui-farben', '.verrat-ui-skins']) show(q(k), m);
    if (m) {
      male(vorschau, m.farbe, m.skin);
      txt(vorName, m.name);
      txt(vorText, `${FARBEN[m.farbe]?.[0] ?? ''}, ${SKINS[m.skin]?.id === 'ohne' ? 'ohne Hut' : SKINS[m.skin]?.name ?? ''}`);
      farben.forEach((b, i) => {
        const wer = da.find(o => o !== m && !o.ki && o.farbe === i);
        attr(b, 'aria-pressed', i === m.farbe);
        attr(b, 'aria-disabled', !!wer);
        attr(b, 'title', wer ? `${FARBEN[i][0]}, hat schon ${wer.name}` : FARBEN[i][0]);
      });
      skins.forEach((b, i) => { attr(b, 'aria-pressed', i === m.skin); male(b.firstElementChild, m.farbe, i); });
    }
    cls(karton, 'verrat-ui-gast', !game.host);
    WAHL.forEach(([r, , l], i) => {
      for (const b of regeln[i].querySelectorAll('button')) attr(b, 'aria-pressed', +b.dataset.v === game.regeln[r]);
      txt(regeln[i].lastElementChild, l.find(o => o[0] === game.regeln[r])?.[1] ?? '');
    });
    txt(klein, game.regeln.verraeter > 1 && da.length < 7 ? 'Zwei Verräter gibt es erst ab 7 Leuten.' : game.host ? 'Ihr seid mindestens zu viert, sonst füllt die KI auf.' : 'Der Gastgeber stellt die Regeln ein.');
    txt(leuteZahl, `Im Keller: ${da.length} von ${R.max}`);
    const sig = da.map(p => `${p.nr}:${p.name}:${p.farbe}:${p.skin}:${p.ki}:${p.da}`).join() + game.nr + !!figuren.portrait;
    if (sig === leuteSig) return;
    leuteSig = sig;
    put(leute, html`${da.map(p => html`<li class="${p.nr === game.nr ? 'verrat-ui-selbst' : ''}">${figur(p, 36)}<span title="${p.name}">${p.name}</span>${p.nr === game.nr ? html`<em>Du</em>` : p.ki ? html`<em>KI</em>` : ''}</li>`)}`);
    maleAlle(leute);
  }

  // ---- Rollenkarte: nur auf dem eigenen Bildschirm ----
  function zeigeRolle() {
    const m = ich(), i = game.ich, boese = i?.rolle === 'verraeter', zahlB = Math.min(game.regeln.verraeter, game.leute.size >= 7 ? 2 : 1);
    attr(ausweis, 'data-rolle', i ? i.rolle : 'zuschauer');
    const mit = boese ? [...game.leute.values()].filter(o => o.rolle === 'verraeter' && o.nr !== game.nr) : [];
    put(ausweis, !i || !m ? html`<div><p>Kellerausweise werden verteilt</p><h2>Du schaust zu</h2><p class="verrat-ui-ziel">In der nächsten Runde spielst du mit.</p></div>` : html`
      ${figur(m, 180)}<div><p>${m.name}, du bist</p><h2>${boese ? 'Verräter' : 'Kellerkind'}</h2>
      <p class="verrat-ui-ziel">${boese ? `Steck die anderen heimlich in Säcke, bis ${mit.length ? 'ihr sie nicht mehr fürchten müsst' : 'kaum noch jemand übrig ist'}.` : `Macht alle Aufgaben fertig oder werft ${zahlB > 1 ? 'die' : 'den'} Verräter raus.`}</p>
      ${mit.length ? html`<p class="verrat-ui-mit">Mit dir: ${mit.map(o => html`<span>${figur(o, 32)}<b>${o.name}</b></span>`)}</p>` : html`<p class="verrat-ui-mit">${boese ? 'Du bist allein. Verrate dich nicht.' : zahlB > 1 ? 'Zwei Verräter sind unter euch.' : 'Ein Verräter ist unter euch.'}</p>`}</div>`);
    maleAlle(ausweis);
  }

  // ---- Im Spiel: oben links ----
  function zeigeStand() {
    const i = game.ich, boese = i?.rolle === 'verraeter', geist = i && !i.lebt, pz = `${Math.floor(game.fortschritt * 100)} %`;
    txt(rolle, !i ? 'Bunker' : geist ? 'Kellergeist' : boese ? 'Verräter' : 'Kellerkind');
    attr(stand, 'data-rolle', geist ? 'geist' : i?.rolle ?? 'zuschauer');
    txt(zahl, pz);
    if (kopf._p !== pz) { kopf._p = pz; kopf.setAttribute('aria-label', `Bunker zu ${pz} startklar, Aufgabenliste`); balken.style.transform = `scaleX(${game.fortschritt})`; }
    show(info, !i || geistZeit > 0);
    if (!i) { txt(info, 'Du schaust zu. In der nächsten Runde spielst du mit.'); return; }
    if (geistZeit > 0) txt(info, boese ? 'Du bist jetzt ein Kellergeist. Sabotieren kannst du noch.' : 'Du bist jetzt ein Kellergeist. Du kommst durch Wände und deine Aufgaben zählen weiter. Oder du schaust jemandem zu.');
    const sig = i.rolle + i.lebt + i.aufgaben.map(a => `${a.id}.${a.i}.${a.fertig}`);
    if (sig === listeSig) return;
    listeSig = sig;
    txt(auftrag, boese ? geist ? 'Hilf mit Sabotage nach' : 'Tarnung: Tu so, als ob' : i.aufgaben.every(a => a.fertig) ? 'Alles erledigt, halt die Augen auf' : 'Deine Aufgaben');
    put(punkte, html`${[...i.aufgaben].sort((a, b) => a.fertig - b.fertig).map(a => {
      const { orte, art } = AUFGABEN[a.id], s = STATIONEN[orte[Math.min(a.i, orte.length - 1)]];
      return html`<li class="${a.fertig ? 'verrat-ui-fertig' : ''}">${svg(a.fertig ? BILD.haken : 'M12 8a4 4 0 1 0 .01 0')}<span><b>${raumName(s.raum)}</b> ${ARTEN[art]}</span>${orte.length > 1 && !a.fertig ? html`<em>${a.i + 1}/${orte.length}</em>` : a.fertig ? html`<em class="verrat-ui-stumm">erledigt</em>` : ''}</li>`;
    })}`);
  }

  // ---- Im Spiel: unten rechts, läuft in jedem Bild und fasst nur Änderungen an ----
  function setze(was, da, geht, rest = 0, ganz = 1, mitZahl = false) {
    const t = tat[was];
    show(t.b, da);
    if (!da) return;
    attr(t.b, 'aria-disabled', !geht);
    const k = Math.round(Math.min(1, rest / ganz) * 100);
    if (t.rest !== k) { t.rest = k; t.ring.style.strokeDashoffset = 100 - k; cls(t.b, 'verrat-ui-kalt', k > 0); }
    cls(t.b, 'verrat-ui-zaehlt', mitZahl && rest > 0);
    txt(t.zahl, mitZahl && rest > 0 ? `${sek(rest)}` : '');
  }
  function zeigeTaten() {
    const i = game.ich, da = !(app.fenster.name && !app.fenster.frei), p = i?.lebt ? null : game.leute.get(game.folge || (i ? 0 : app.buehne.ziel));
    show(unten, da);
    if (!da) return;
    show(folge, p);
    cls(hud, 'verrat-ui-gucker', !i && p);
    if (p) { male(folgeBild, p.farbe, p.skin); txt(folgeName, p.name); show(folgeAus, game.folge); }
    show(taten, i);
    if (!i) { show(tipp, false); show(netz, false); return; }
    const n = game.nah, u = n.nutzen, boese = i.rolle === 'verraeter', drin = i.luke !== null, glocke = u?.typ === 'glocke';
    attr(taten, 'data-lage', !i.lebt ? 'geist' : drin ? 'luke' : i.rolle);
    setze('nutzen', !drin && (i.lebt || !boese), u && (!glocke || u.geht), glocke && i.knopf ? game.glockeAb : 0, R.glockeAb, true);
    const art = u?.typ ?? 'aufgabe', t = tat.nutzen;
    if (t.art !== art) { t.art = art; t.bild.setAttribute('d', BILD[art]); }
    txt(t.name, u ? NUTZEN[art] : 'Nutzen');
    setze('melden', i.lebt && !drin, n.melden !== null);
    setze('einsacken', boese && i.lebt && !drin, n.einsacken !== null && !i.sackAb, i.sackAb, game.regeln.abkling * 1000, true);
    setze('luke', boese && i.lebt, n.luke !== null);
    txt(tat.luke.name, drin ? 'Raus' : 'Luke');
    for (const k of ['licht', 'knarren']) setze(k, !i.lebt, i.spuk && !i.spukAb && (k === 'licht' || n.tuer !== null), i.spukAb, R.spuk, true);
    setze('folgen', !i.lebt, true);
    txt(tat.folgen.name, game.folge ? 'Wechseln' : 'Zuschauen');
    setze('sabotage', boese, true, game.sabAb, R.sabotageAb);

    const text = drin ? 'Weiter durch den Schacht nach' : n.melden !== null ? SACKTIPP
      : game.spukNein > game.zeit ? 'Hier hat es gerade erst gespukt'
      : !i.lebt && !u && !i.spuk ? 'Spuken geht ab der nächsten Krisensitzung'
      : game.zuWeit > game.zeit ? 'Zu weit weg, geh näher ran'
      : glocke ? u.geht ? 'Krisensitzung einberufen' : !i.knopf ? 'Du hast die Glocke schon geläutet' : game.sab?.art === 'heizung' ? 'Erst die Heizung retten' : 'Die Glocke schwingt noch nach'
      : u?.typ === 'aufgabe' ? ARTEN[u.art] : u?.typ === 'reparatur' ? u.art === 'strom' ? 'Sicherungen umlegen' : 'Ventil zudrehen' : u?.typ === 'kamera' ? 'Überwachungskameras' : '';
    show(tipp, text);
    if (text) txt(tipp, text);
    show(netz, drin);
    if (drin && netzSig !== i.luke) {
      netzSig = i.luke;
      put(netz, html`${LUKEN.filter(l => l.netz === LUKEN[i.luke].netz && l.id !== i.luke).map(l => html`<button type="button" class="verrat-ui-glas" data-id="${l.id}">${raumBei(l.x, l.y)?.name ?? 'Gang'}</button>`)}`);
    }
  }

  // ---- Ende ----
  function zeigeEnde() {
    const e = game.ende;
    if (!e) return;
    show(q('.verrat-ui-nochmal'), game.host);
    show(q('.verrat-ui-ehrung'), game.host);
    show($('.verrat-ui-warte', ende), !game.host);
    const l = [...game.leute.values()].sort((a, b) => (b.rolle === 'verraeter') - (a.rolle === 'verraeter') || (e.punkte[b.nr] ?? 0) - (e.punkte[a.nr] ?? 0) || a.nr - b.nr);
    const sig = l.map(p => `${p.nr}:${p.name}:${p.rolle}:${p.lebt}:${e.punkte[p.nr]}`).join() + game.nr + !!figuren.portrait;
    if (sig === endeSig) return;
    endeSig = sig;
    const kinder = e.sieger === 'kinder', mehrere = l.filter(p => p.rolle === 'verraeter').length > 1, i = game.ich;
    attr(ende, 'data-sieger', e.sieger);
    txt(sieg.children[0], !i ? 'Runde vorbei' : (i.rolle === 'kind') === kinder ? 'Gewonnen!' : 'Verloren');
    txt(sieg.children[1], kinder ? 'Die Kellerkinder siegen' : mehrere ? 'Die Verräter siegen' : 'Der Verräter siegt');
    txt(sieg.children[2], GRUND[e.grund] ?? '');
    put(alle, html`${l.map(p => html`<li class="${p.rolle === 'verraeter' ? 'verrat-ui-boese' : ''} ${p.nr === game.nr ? 'verrat-ui-selbst' : ''} ${p.lebt ? '' : 'verrat-ui-raus'}">${figur(p, 44)}
      <span title="${p.name}">${p.name}</span><small>${p.rolle === 'verraeter' ? 'Verräter' : 'Kellerkind'}${p.lebt ? '' : ', raus'}</small><b>${e.punkte[p.nr] ?? 0} P</b></li>`)}`);
    maleAlle(alle);
    const pl = (e.preise ?? []).filter(p => PREISE[p.art] && game.leute.has(p.nr));
    cls(endKarton, 'verrat-ui-ohne', !pl.length);
    put(preisliste, html`${pl.map(({ art, nr, zahl }) => { const p = game.leute.get(nr), [titel, text] = PREISE[art]; return html`<li class="${nr === game.nr ? 'verrat-ui-selbst' : ''}">${figur(p, 44)}<b>${titel}</b><span title="${p.name}">${p.name}</span><small>${text(zahl)}</small></li>`; })}`);
    maleAlle(preisliste);
  }

  function zeige() {
    const p = game.bereit ? game.phase : '';
    show(lobby, p === 'lobby' && !zu);
    show(leiste, p === 'lobby' && zu);
    show(rollen, p === 'rollen');
    show(stand, p === 'spiel');
    show(ende, p === 'ende');
    if (p !== 'spiel') { show(unten, false); show(info, false); }
    cls(hud, 'verrat-ui-alarm', p === 'spiel' && game.sab);
    if (p === 'lobby') zeigeLobby();
    if (p === 'spiel') { zeigeStand(); zeigeTaten(); }
    if (p === 'ende') zeigeEnde();
  }
  on('phase', ({ phase, alt }) => {
    if (phase === 'rollen') { zeigeRolle(); listeSig = ''; warGeist = false; geistZeit = 0; }
    if (phase === 'lobby') { zu = false; tab(game.watch ? 'leute' : 'ich'); }
    if (phase === 'spiel') klappe();
    if (phase === 'ende') seite('leute');
    if (alt && hud.contains(document.activeElement)) document.activeElement.blur();
    zeige();
  });
  on('fenster', () => { if (game.phase === 'spiel') zeigeTaten(); });
  tab('ich');

  return {
    update(dt, real = dt) { // real: auch bei wenigen Bildern zügig auffrischen
      const geist = !!game.ich && !game.ich.lebt;
      if (geist && !warGeist && game.phase === 'spiel') { warGeist = true; geistZeit = 9; }
      if (game.folge && geistZeit > 0) geistZeit = 0.01; // wer schon zuschaut, braucht den Hinweis nicht mehr
      if (geistZeit > 0 && game.phase === 'spiel') geistZeit -= real;
      if (game.phase === 'spiel') zeigeTaten();
      if ((wait += real) < 0.15) return; // alles andere ändert sich selten
      wait = 0;
      zeige();
    },
    dispose() { platz.disconnect(); for (const off of offs) off(); hud.remove(); },
  };
}
