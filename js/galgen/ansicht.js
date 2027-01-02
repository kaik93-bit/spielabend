// Keller-Galgen: Oberfläche. Baut das HTML einmal je Runde und setzt danach nur noch Werte. Vertrag: docs/galgen.md
import { html, put, $ } from '../util.js';
import { REIHEN, taste, eingabe, istBuchstabe, pruefeWort, gross, WORT_MAX, HINWEIS_MAX } from './buchstaben.js';

const SPEICHER = 'kellerkinder-galgen';
const ABSTAND = 170; // ms zwischen zwei Tipps, der Gastgeber verlangt mindestens 150
const SPERRE = 500;  // ms, bis „Nächste Runde“ nach der Auflösung reagiert
const svg = d => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const JOKER = [
  ['buchstabe', 'Buchstabe', 'Einen Buchstaben aufdecken', 'M4 20l3-1L19 7a2.1 2.1 0 0 0-3-3L4 16ZM14 6l4 4'],
  ['tipp', 'Tipp', 'Kategorie und Hinweis zeigen', 'M9 18h6M10 21.500h4M12 2.500a6.500 6.500 0 0 0-3.500 12c.5.5.5 1 .5 1.500h6c0-.5 0-1 .5-1.500a6.500 6.500 0 0 0-3.500-12Z'],
  ['dimmer', 'Dimmer', 'Die Hälfte der falschen Tasten abdunkeln', 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18ZM12 3v18M12 7l6.500 2M12 12h9M12 17l6.500-2'],
  ['falle', 'Falle', 'Dem Führenden eine Falle stellen', 'M3 18h18M4 18l2-8 3 5 3-9 3 9 3-5 2 8'],
];

let umlautGezeigt = false; // der Umlaut-Hinweis kommt nur einmal je Besuch

function merken(best, serie) {
  let alt = { best: 0, serie: 0 };
  try { const a = JSON.parse(localStorage.getItem(SPEICHER)); alt = { best: +a?.best || 0, serie: +a?.serie || 0 }; } catch { /* leer oder gesperrt */ }
  const neu = { best: Math.max(alt.best, best), serie: Math.max(alt.serie, serie) };
  try { localStorage.setItem(SPEICHER, JSON.stringify(neu)); } catch { /* privates Fenster */ }
  return { ...neu, rekordBest: neu.best > alt.best && alt.best > 0, rekordSerie: neu.serie > alt.serie && alt.serie > 0 };
}

export function createAnsicht(el, stand, send, ui) {
  const first = stand.view;
  const umlaut = first.umlaut, duell = first.mode === 'duell';
  const touch = matchMedia('(pointer:coarse)').matches;
  const face = id => { const f = ui?.fig?.(id); return f ? html`<span class="galgen-kopfbild">${f}</span>` : ''; };
  const reihen = umlaut === 'tasten' ? [REIHEN[0] + 'Ü', REIHEN[1] + 'ÖÄ', REIHEN[2] + 'ẞ'] : REIHEN;

  put(el, html`<div class="galgen" data-phase="${first.phase}" data-mode="${first.mode}">
    <header class="galgen-kopf">
      <b class="galgen-runde">Runde ${first.round + 1}/${first.of}</b>
      <span class="galgen-serie"></span>
      <span class="galgen-leben" role="img"></span>
      <span class="galgen-kategorie"></span>
      <div class="galgen-uhr"><span aria-hidden="true"><i></i></span><b role="timer"></b></div>
    </header>
    <ul class="galgen-gegner" aria-label="Gegner" hidden></ul>
    <div class="galgen-mitte"><div class="galgen-buehne"></div><div class="galgen-wort" role="group"></div></div>
    <p class="galgen-hinweis"></p>
    <div class="galgen-joker" role="group" aria-label="Keller-Joker" hidden><span class="galgen-ladungen"><b></b><small>Joker</small></span>
      ${JOKER.map(([t, name, was, d], i) => html`<button type="button" data-joker="${t}" title="${was} (Taste ${i + 1})">${svg(d)}<span>${name}</span><kbd aria-hidden="true">${i + 1}</kbd></button>`)}</div>
    <div class="galgen-unten">
      <div class="galgen-tasten" role="group" aria-label="Tastatur" hidden>${reihen.map(r => html`<div class="galgen-reihe">${[...r].map(l => html`<button type="button" data-taste="${l}">${l}</button>`)}</div>`)}</div>
      <p class="galgen-raus" hidden><b>Du bist raus</b><span>Die anderen raten weiter.</span></p>
      <div class="galgen-geraten" hidden><p></p><ul></ul></div>
      <form class="galgen-wortfeld" autocomplete="off" novalidate hidden>
        <label class="galgen-feld-wort"><span>Dein Wort <small class="galgen-zahl">0/${WORT_MAX}</small></span><input name="wort" maxlength="40" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="characters" lang="de" enterkeyhint="send" aria-describedby="galgen-fehler"></label>
        <label><span>Hinweis für die anderen</span><input name="hinweis" maxlength="${HINWEIS_MAX}" autocomplete="off" lang="de" enterkeyhint="send"></label>
        <div class="galgen-vorschau" aria-hidden="true"></div>
        <p class="galgen-fehler" id="galgen-fehler"></p>
        <button class="btn">Abschicken</button>
      </form>
      <div class="galgen-finale" hidden>
        <h2></h2>
        <p class="galgen-loesung"></p>
        <ul class="galgen-punkte" aria-label="Punkte"></ul>
        <p class="galgen-rekord"></p>
        <button type="button" class="btn big galgen-weiter"></button>
        <div class="galgen-warten"><p></p><span aria-hidden="true"><i></i></span></div>
      </div>
    </div>
    <p class="sr" role="status"></p>
  </div>`);

  const root = $('.galgen', el), q = s => $(s, root);
  const mitte = q('.galgen-mitte'), wort = q('.galgen-wort'), hinweis = q('.galgen-hinweis'), jokerBox = q('.galgen-joker');
  const tastatur = q('.galgen-tasten'), geraten = q('.galgen-geraten'), form = q('.galgen-wortfeld'), finale = q('.galgen-finale');
  const gegner = q('.galgen-gegner'), raus = q('.galgen-raus'), leben = q('.galgen-leben'), uhr = q('.galgen-uhr');
  const balken = q('.galgen-uhr i'), sek = q('.galgen-uhr b'), warteBalken = q('.galgen-warten i'), sagen = q('[role=status]');
  const inWort = form.elements.wort, inHinweis = form.elements.hinweis, los = $('button', form), weiterKnopf = q('.galgen-weiter');
  const keys = new Map([...tastatur.querySelectorAll('button')].map(b => [b.dataset.taste, b]));

  const once = (node, s) => { if (node.textContent !== s) node.textContent = s; };
  const setz = (node, raw) => { if (node.dataset.s !== raw.s) { node.dataset.s = raw.s; put(node, raw); } };
  const attr = (node, k, s) => { if (node.getAttribute(k) !== s) node.setAttribute(k, s); };

  const wartend = new Map(), jokerGesendet = new Set(), zeiten = new Set();
  let letzter = -1e9, slotSig = '', frei = 0, revealDa = false, geschickt = false, weiterZeit = -1e9, rekord = null, notiz = '';
  const spaeter = (ms, fn) => { const t = setTimeout(() => { zeiten.delete(t); fn(); }, ms); zeiten.add(t); return t; };

  // Die Hinweiszeile hat festen Platz: eine kurze Notiz ersetzt den Hinweis für ein paar Sekunden
  function melde(satz) {
    notiz = sagen.textContent = satz;
    drawHinweis(stand.view);
    spaeter(3200, () => { notiz = ''; drawHinweis(stand.view); });
  }
  function drawHinweis(v) {
    const satz = notiz || (v.phase === 'wort' ? ''
      : v.hint ? `Hinweis: ${v.hint}`
      : v.phase !== 'raten' ? ''
      : duell ? (v.jokers ? 'Der Joker „Tipp“ zeigt den Hinweis' : 'Im Duell gibt es keinen Hinweis')
      : 'Hinweis ab der Hälfte der Fehler');
    once(hinweis, satz);
    attr(hinweis, 'title', v.hint ?? '');
    hinweis.classList.toggle('echt', !!v.hint && !notiz);
    hinweis.classList.toggle('notiz', !!notiz);
  }

  // ---- Wortfelder ----
  function baueWort(v) {
    // Wörter bleiben zusammen, umbrochen wird nur nach Leerzeichen oder Bindestrich
    const teile = [[]];
    v.slots.forEach((s, i) => {
      teile.at(-1).push(i);
      if (s.fix && i < v.slots.length - 1) teile.push([]);
    });
    put(wort, html`${teile.map(t => html`<span class="galgen-teil${v.slots[t.at(-1)].c === ' ' ? ' leer' : ''}">${t.map(i => html`<span data-slot="${i}"><span></span></span>`)}</span>`)}`);
  }
  function drawWort(v) {
    const sig = v.slots.map(s => s.fix ? s.c : '_').join('');
    if (v.phase === 'wort') {
      slotSig = '';
      return setz(wort, v.master ? html`` : html`<p class="galgen-denkt">${face(v.masterId)}<span><b>${v.masterName ?? 'Jemand'}</b> denkt sich ein Wort aus</span><i aria-hidden="true"></i></p>`);
    }
    if (sig !== slotSig) { slotSig = sig; delete wort.dataset.s; baueWort(v); spaeter(0, fit); }
    const alles = v.master && v.phase === 'raten';
    for (const node of wort.querySelectorAll('[data-slot]')) {
      const s = v.slots[+node.dataset.slot];
      if (!s) continue;
      const da = s.c != null, zu = alles && !s.fix && v.keys[taste(s.c, umlaut)] !== 'hit';
      node.classList.add('galgen-slot');
      node.classList.toggle('offen', da && !s.fix);
      node.classList.toggle('fix', !!s.fix);
      node.classList.toggle('strich', s.c === '-');
      node.classList.toggle('neu', !!s.neu);
      node.classList.toggle('zu', zu);
      once(node.firstElementChild, da ? s.c : '');
      if (s.um) attr(node, 'data-um', s.um); else node.removeAttribute('data-um');
    }
    attr(wort, 'aria-label', `Wort mit ${v.letters} Buchstaben: ${v.slots.map(s => s.c === ' ' ? ', ' : s.c ?? '_').join(' ')}`);
    const um = !umlautGezeigt && v.phase === 'raten' && v.slots.find(s => s.um);
    if (um) { umlautGezeigt = true; melde(`${um.um} öffnet auch ${um.c}`); }
  }
  // Feldgröße so groß wie möglich: Zeilenumbruch vorausrechnen statt messen
  function fit() {
    if (!root.isConnected) return;
    const quer = getComputedStyle(mitte).display === 'contents';
    mitte.classList.toggle('breit', !quer && mitte.clientWidth > 560 && mitte.clientHeight < 270);
    const w = wort.clientWidth - 4;
    // Im Querformat hat das Wort eine eigene Zeile, sonst teilt es sich den Platz mit der Bühne
    const h = quer ? wort.clientHeight : root.clientHeight * (mitte.classList.contains('breit') ? .34 : duell && root.clientHeight < 520 ? .17 : .23);
    const teile = [...wort.querySelectorAll('.galgen-teil')].map(t => ({ n: t.querySelectorAll('[data-slot]').length - t.classList.contains('leer'), leer: t.classList.contains('leer') }));
    if (!teile.length || w <= 0) return;
    let s = 48;
    for (; s > 14; s--) {
      const luecke = s > 24 ? 4 : 2;
      let zeilen = 1, x = 0, abstand = 0, passt = true;
      for (const t of teile) {
        const breite = t.n * s + (t.n - 1) * luecke;
        if (breite > w) { passt = false; break; }
        if (x && x + abstand + breite > w) { zeilen++; x = breite; } else x += (x ? abstand : 0) + breite;
        abstand = t.leer ? Math.round(s * .6) : luecke;
      }
      if (passt && zeilen * s * 1.3 + (zeilen - 1) * 7 <= h) break;
    }
    wort.style.setProperty('--s', `${s}px`);
    wort.style.setProperty('--l', `${s > 24 ? 4 : 2}px`);
  }

  // ---- Kopf ----
  function drawKopf(v) {
    const dabei = v.people.some(p => p.me) && !v.watch;
    once(q('.galgen-serie'), v.streak > 0 ? `Serie ${v.streak}` : '');
    const zeigen = v.phase !== 'wort' && v.max > 0 && !(duell && !dabei);
    leben.hidden = !zeigen;
    if (zeigen) {
      const rest = Math.max(0, v.max - v.misses);
      setz(leben, html`${Array.from({ length: v.max }, (_, i) => html`<i class="${i < rest ? '' : 'weg'}"></i>`)}`);
      attr(leben, 'aria-label', `${rest} von ${v.max} Leben`);
    }
    const kategorie = q('.galgen-kategorie');
    once(kategorie, v.cat ?? (v.phase === 'wort' ? 'Wort-Meister'
      : v.mode === 'meister' && v.masterName ? (v.master ? 'Dein Wort' : `Wort von ${v.masterName}`) : ''));
    kategorie.hidden = !kategorie.textContent;
    drawHinweis(v);
  }
  function tick(left, total) {
    const v = stand.view, anteil = Math.max(0, Math.min(1, left / (total || 1)));
    balken.style.transform = warteBalken.style.transform = `scaleX(${anteil})`;
    once(sek, String(Math.ceil(left / 1000)));
    uhr.classList.toggle('heiss', v.phase !== 'reveal' && left > 0 && left <= 5000);
  }

  // ---- Gegner im Duell ----
  function drawGegner(v) {
    const leute = duell ? v.people.filter(p => !p.me) : [];
    gegner.hidden = !leute.length || v.phase === 'wort';
    if (gegner.hidden) return;
    setz(gegner, html`${leute.map(p => html`<li data-gegner="${p.id}">${face(p.id)}<span><b>${p.name}</b><span class="galgen-stand"><i></i></span></span><small></small></li>`)}`);
    gegner.style.setProperty('--n', leute.length);
    leute.forEach((p, i) => {
      const li = gegner.children[i], rest = Math.max(0, v.max - p.misses);
      li.classList.toggle('raus', !!p.out);
      li.classList.toggle('fertig', !!p.solved);
      $('.galgen-stand i', li).style.transform = `scaleX(${p.solved ? 1 : p.open / (v.letters || 1)})`;
      once(li.lastElementChild, p.solved ? 'gelöst' : p.out ? 'raus' : String(rest));
      attr(li, 'aria-label', `${p.name}: ${p.solved ? 'gelöst' : p.out ? 'raus' : `${p.open} von ${v.letters} offen, ${rest} Leben`}`);
    });
  }

  // ---- Tastatur und Joker ----
  const darf = v => v.phase === 'raten' && v.can && !v.watch && !v.paused;
  function drawTasten(v) {
    for (const [l, b] of keys) {
      const k = v.keys[l], w = !k && wartend.has(l);
      b.classList.toggle('hit', k === 'hit');
      b.classList.toggle('miss', k === 'miss');
      b.classList.toggle('dim', k === 'dim');
      b.classList.toggle('drin', w);
      attr(b, 'aria-disabled', String(!!k || w || !darf(v)));
      attr(b, 'aria-label', k === 'hit' ? `${l}, Treffer` : k === 'miss' ? `${l}, nicht drin` : k === 'dim' ? `${l}, abgedunkelt` : l);
    }
  }
  function drawGeraten(v) {
    const liste = Object.entries(v.keys).filter(([, k]) => k !== 'dim').sort((a, b) => a[0].localeCompare(b[0], 'de'));
    once(geraten.firstElementChild, v.watch ? duell ? 'Du schaust zu. Im Duell bleiben die Bretter verdeckt.' : 'Du schaust zu' : liste.length ? 'Schon geraten' : 'Noch hat niemand geraten');
    setz(geraten.lastElementChild, html`${liste.map(([l, k]) => html`<li class="${k}" aria-label="${l}, ${k === 'hit' ? 'Treffer' : 'nicht drin'}">${l}</li>`)}`);
  }
  function drawJoker(v) {
    const j = v.jokers;
    jokerBox.hidden = !j || v.phase !== 'raten' || v.watch;
    if (jokerBox.hidden) return;
    once($('.galgen-ladungen b', jokerBox), String(j.left));
    for (const b of jokerBox.querySelectorAll('button')) {
      const t = b.dataset.joker, benutzt = j.used.includes(t), aus = benutzt || j.left < 1 || !darf(v) || jokerGesendet.has(t);
      b.classList.toggle('benutzt', benutzt);
      attr(b, 'aria-disabled', String(aus));
      attr(b, 'aria-label', `${b.title}. ${benutzt ? 'Benutzt.' : `${j.left} Ladungen übrig.`}`);
    }
  }

  function tippen(l) {
    const v = stand.view;
    if (!darf(v) || !keys.has(l) || v.keys[l] || wartend.has(l)) return;
    const jetzt = performance.now(), wann = Math.max(jetzt, letzter + ABSTAND);
    letzter = wann;
    const raus = () => {
      const now = stand.view;
      if (now.round !== v.round || now.phase !== 'raten') return;
      send({ a: 'rate', r: v.round, l });
      // Bleibt die Antwort aus, ist die Taste wieder frei
      wartend.set(l, spaeter(2500, () => { wartend.delete(l); drawTasten(stand.view); }));
    };
    wartend.set(l, wann > jetzt ? spaeter(wann - jetzt, raus) : 0);
    drawTasten(v);
    if (wann === jetzt) { clearTimeout(wartend.get(l)); raus(); }
    stand.emit('ui:taste', { l });
  }
  function joker(t) {
    const v = stand.view, j = v.jokers;
    if (!j || !darf(v) || j.left < 1 || j.used.includes(t) || jokerGesendet.has(t)) return;
    jokerGesendet.add(t);
    send({ a: 'joker', r: v.round, t });
    stand.emit('ui:joker', { type: t });
    // Ging der Joker nicht, ist der Knopf gleich wieder da
    spaeter(1200, () => { jokerGesendet.delete(t); drawJoker(stand.view); });
    drawJoker(v);
  }
  // Maus und Finger: sofort beim Drücken. Der Fokus bleibt frei, damit die echte Tastatur weiter tippt.
  const druck = (box, sel, fn) => {
    box.addEventListener('pointerdown', e => {
      const b = e.target.closest(sel);
      if (!b || e.button) return;
      e.preventDefault();
      if (document.activeElement?.matches?.('input,textarea,select')) document.activeElement.blur();
      fn(b);
    });
    box.addEventListener('click', e => { const b = e.target.closest(sel); if (b && !e.detail) fn(b); }); // Enter und Leertaste auf dem Knopf
  };
  druck(tastatur, '[data-taste]', b => tippen(b.dataset.taste));
  druck(jokerBox, '[data-joker]', b => joker(b.dataset.joker));

  // ---- Wort-Meister ----
  function pruefen() {
    const roh = inWort.value, r = pruefeWort(roh), leer = !roh.trim();
    const zeichen = gross(roh).replace(/\s+/g, ' ').replace(/ ?- ?/g, '-').trim();
    const zahl = q('.galgen-zahl'), fehler = q('.galgen-fehler');
    once(zahl, `${zeichen.length}/${WORT_MAX}`);
    zahl.classList.toggle('voll', zeichen.length > WORT_MAX);
    // „Zu kurz“ ist beim Tippen noch kein Fehler
    const rot = !leer && !!r.fehler && !r.fehler.startsWith('Mindestens');
    once(fehler, leer ? 'Buchstaben, Leerzeichen und Bindestrich' : r.fehler ?? 'Sieht gut aus');
    fehler.classList.toggle('rot', rot);
    fehler.classList.toggle('gut', !!r.wort);
    attr(inWort, 'aria-invalid', String(rot));
    setz(q('.galgen-vorschau'), html`${zeichen.split(' ').map(w => html`<span>${[...w].slice(0, WORT_MAX).map(c => html`<i class="${istBuchstabe(c) ? '' : c === '-' ? 'strich' : 'falsch'}">${c}</i>`)}</span>`)}`);
    los.disabled = geschickt;
    once(los, geschickt ? 'Abgeschickt' : 'Abschicken');
    return r;
  }
  function abschicken() {
    const v = stand.view;
    if (v.phase !== 'wort' || !v.master || geschickt || v.paused) return;
    const r = pruefen();
    if (!r.wort) {
      once(q('.galgen-fehler'), r.fehler);
      q('.galgen-fehler').classList.add('rot');
      sagen.textContent = r.fehler;
      inWort.focus({ preventScroll: true });
      return stand.emit('ui:fehler', {});
    }
    geschickt = true;
    send({ a: 'wort', r: v.round, w: r.wort, h: inHinweis.value.replace(/\s+/g, ' ').trim().slice(0, HINWEIS_MAX) });
    stand.emit('ui:abschicken', {});
    pruefen();
    spaeter(5000, () => { geschickt = false; if (stand.view.phase === 'wort') pruefen(); });
  }
  form.onsubmit = e => { e.preventDefault(); abschicken(); };
  inWort.oninput = pruefen;
  for (const i of [inWort, inHinweis]) i.onkeydown = e => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (!e.repeat) abschicken();
  };

  // ---- Auflösung ----
  function titel(v) {
    const r = v.result;
    if (r.solved) return duell && !v.people.some(p => p.me && p.id === r.by) ? `${r.byName ?? 'Jemand'} war schneller` : 'Gelöst!';
    const haengt = duell ? v.people.length > 0 && v.people.every(p => p.out) : v.misses >= v.max;
    return haengt ? 'Der Galgen steht' : 'Zeit um';
  }
  function drawFinale(v) {
    const r = v.result, ich = v.watch ? null : v.people.find(p => p.me);
    if (!r) return;
    if (!revealDa) {
      revealDa = true;
      frei = performance.now() + SPERRE;
      if (ich) rekord = merken(r.gains.find(g => g.id === ich.id)?.gain ?? 0, v.streak);
      sagen.textContent = `${titel(v)}. Das Wort war ${r.word}.`;
      // Fokus erst nach der Sperre, und nie aus dem Chat wegholen
      spaeter(SPERRE, () => {
        const a = document.activeElement;
        if (!weiterKnopf.hidden && (!a || a === document.body || root.contains(a))) weiterKnopf.focus({ preventScroll: true });
      });
    }
    const h = $('h2', finale);
    once(h, titel(v));
    h.classList.toggle('gut', !!r.win);
    once(q('.galgen-loesung'), r.word);
    const punkte = r.gains.filter(g => g.gain).sort((a, b) => b.gain - a.gain);
    setz(q('.galgen-punkte'), punkte.length ? html`${punkte.map(g => {
      const p = v.people.find(x => x.id === g.id);
      return html`<li class="${p?.me ? 'ich' : ''}">${face(g.id)}<span>${p?.me ? 'Du' : p?.name ?? ui?.name?.(g.id) ?? 'Jemand'}</span><b>+${g.gain}</b></li>`;
    })}` : html`<li>Diesmal keine Punkte</li>`);
    setz(q('.galgen-rekord'), !rekord ? html`` : html`<span class="${rekord.rekordBest ? 'neu' : ''}">${rekord.rekordBest ? 'Neuer Rekord: ' : 'Beste Runde '}${rekord.best}</span><span class="${rekord.rekordSerie ? 'neu' : ''}">${rekord.rekordSerie ? 'Neue längste Serie: ' : 'Längste Serie '}${rekord.serie}</span>`);
    const fertig = !!ich && (ich.ready || performance.now() - weiterZeit < 4000);
    weiterKnopf.hidden = !ich || fertig;
    once(weiterKnopf, v.round + 1 >= v.of ? 'Zum Ergebnis' : 'Nächste Runde');
    const bereit = v.people.filter(p => p.ready || (p.me && fertig)).length;
    once(q('.galgen-warten p'), !ich ? 'Gleich geht es weiter' : fertig ? `Warte auf die anderen ${bereit}/${v.people.length}` : '');
  }
  function weiter() {
    const v = stand.view;
    if (v.phase !== 'reveal' || v.watch || v.paused || performance.now() < frei) return;
    const ich = v.people.find(p => p.me);
    if (!ich || ich.ready || performance.now() - weiterZeit < 4000) return;
    weiterZeit = performance.now();
    send({ a: 'weiter', r: v.round });
    spaeter(4050, () => drawFinale(stand.view));
    drawFinale(v);
  }
  weiterKnopf.onclick = weiter;

  // ---- Echte Tastatur ----
  function onKey(e) {
    if (!root.isConnected || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
    if (e.target.closest?.('input,textarea,select,[contenteditable],dialog') || document.querySelector('dialog[open]') || root.closest('[inert]')) return;
    const v = stand.view, bestaetigen = e.key === 'Enter' || e.key === ' ';
    if (bestaetigen) {
      if (e.target.closest?.('button,a,summary')) return; // der Knopf löst sich selbst aus
      e.preventDefault();
      if (v.phase === 'reveal') weiter();
      return;
    }
    if (v.phase !== 'raten') return;
    const j = JOKER[['1', '2', '3', '4'].indexOf(e.key)];
    if (j) { e.preventDefault(); return joker(j[0]); }
    const l = eingabe(e.key, umlaut);
    if (l) { e.preventDefault(); tippen(l); }
  }
  document.addEventListener('keydown', onKey);

  // ---- Rahmen ----
  function render(v) {
    const raten = v.phase === 'raten', reveal = v.phase === 'reveal', wortPhase = v.phase === 'wort';
    const ich = v.people.find(p => p.me), out = duell && raten && !v.watch && !!ich?.out;
    root.dataset.phase = v.phase;
    root.classList.toggle('galgen-meister', !!v.master);
    const schreibt = wortPhase && v.master && !v.watch;
    form.hidden = !schreibt;
    finale.hidden = !reveal;
    tastatur.hidden = !(raten && !v.watch && !v.master);
    geraten.hidden = !(raten && (v.watch || v.master));
    raus.hidden = !out;
    tastatur.classList.toggle('aus', out);
    tastatur.classList.toggle('falle', raten && !!v.trap);
    drawKopf(v);
    drawWort(v);
    drawGegner(v);
    drawJoker(v);
    if (!tastatur.hidden) drawTasten(v);
    if (!geraten.hidden) drawGeraten(v);
    if (schreibt) pruefen();
    if (reveal) drawFinale(v);
    tick(stand.left() || v.left, v.total);
  }

  stand.on('stand', ({ view: v, old }) => {
    for (const [l, t] of wartend) if (v.keys[l] || v.phase !== 'raten') { clearTimeout(t); wartend.delete(l); }
    for (const t of jokerGesendet) if (v.jokers?.used.includes(t)) jokerGesendet.delete(t);
    const wechsel = !old || old.phase !== v.phase;
    render(v);
    if (wechsel) fit();
  });
  stand.on('zeit', ({ left, total }) => {
    tick(left, total);
    if (left > 0 && left <= 900 && stand.view.phase === 'wort' && pruefeWort(inWort.value).wort) abschicken(); // kurz vor Schluss: Angefangenes zählt
  });
  // Die Schilder auf der Bühne macht juice.js, hier nur zum Vorlesen
  stand.on('joker', ({ me, name, type, target }) => {
    const j = JOKER.find(x => x[0] === type)?.[1] ?? type;
    const ziel = stand.view.people.find(p => p.id === target);
    sagen.textContent = `${me ? 'Du' : name}: Joker ${j}${type === 'falle' && ziel ? ziel.me ? ' gegen dich' : ` gegen ${ziel.name}` : ''}`;
  });
  stand.on('falle', () => { sagen.textContent = 'Falle! Deine nächste Niete kostet 2 Leben'; });

  const sizes = new ResizeObserver(() => fit());
  stand.on('ende', () => {
    document.removeEventListener('keydown', onKey);
    for (const t of zeiten) clearTimeout(t);
    sizes.disconnect();
  });

  render(first);
  fit();
  sizes.observe(root);
  sizes.observe(mitte);
  sizes.observe(wort);
  const wach = document.activeElement?.closest?.('input,textarea,select,[contenteditable],dialog'); // Chat behält den Cursor
  if (first.phase === 'wort' && first.master && !touch && !wach) inWort.focus({ preventScroll: true });
}
