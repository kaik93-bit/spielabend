// Schätz-Duell: Oberfläche. Baut das HTML einmal je Frage und setzt danach nur noch Werte. Vertrag: docs/schaetz.md
import { html, put, $ } from '../util.js';
import { sound } from '../sauger/ton.js';
import { read, show, TOPICS } from './fragen.js';

const MAX = 1e15;
const KEYS = ['1', '2', '3', 'weg', '4', '5', '6', '-', '7', '8', '9', ',', '0'];
const KEY_NAME = { weg: 'Letztes Zeichen löschen', '-': 'Minus', ',': 'Komma' };
const HAKEN = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>`;
const SCHLOSS = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z"/></svg>`;
const LOESCHEN = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7ZM11.500 9.500l5 5M16.500 9.500l-5 5"/></svg>`;
const kurz = new Intl.NumberFormat('de-DE', { notation: 'compact', maximumSignificantDigits: 5 });

export function createAnsicht(el, stand, send, ui) {
  const first = stand.view, symbol = TOPICS.find(t => t[0] === first.topicId)?.[2];
  const face = p => { const f = ui?.fig?.(p.id); return html`<span class="schaetz-kopf">${f || html`<i>${p.name.slice(0, 1)}</i>`}</span>`; };
  // Zahl und Einheit getrennt, damit enge Karten die Einheit weglassen können
  const zahl = (v, unit) => Math.abs(v) >= 1e10 && unit !== 'Jahr' ? kurz.format(v) : show(v, unit === 'Jahr' ? unit : '');
  const einheit = unit => unit && unit !== 'Jahr' ? html` <small>${unit}</small>` : '';
  // Die Einheit steht schon beim Tipp darüber
  const abstand = (d, unit) => { const s = zahl(d, ''); return unit === 'Jahr' ? `${s} ${d === 1 ? 'Jahr' : 'Jahre'} daneben` : `${s} ${s.length > 8 ? 'weg' : 'daneben'}`; };
  const punkte = n => n < 0 ? `−${-n}` : `+${n}`;

  put(el, html`<div class="schaetz schaetz-still"><div class="schaetz-in">
    <header class="schaetz-oben">
      <div class="schaetz-lauf"><b>Frage ${first.n + 1} von ${first.of}</b><span class="schaetz-schritte" aria-hidden="true">${Array.from({ length: first.of }, (_, i) => html`<i class="${i < first.n ? 'war' : i === first.n ? 'jetzt' : ''}"></i>`)}</span></div>
      <div class="schaetz-kat"><span class="schaetz-thema">${symbol && html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${symbol}"/></svg>`}${first.topic}</span>${first.beat
        && html`<button type="button" class="schaetz-beat" aria-pressed="false" aria-label="Beat anhören" title="Ein kurzer Beat zur Einstimmung, kein Hinweis"><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i><b>Beat</b></button>`}</div>
      <div class="schaetz-uhr"><span><i></i></span><b></b></div><p class="schaetz-folge" hidden></p>
    </header>
    <h2 class="schaetz-frage"><span>${first.q}</span></h2>
    <div class="schaetz-box">
      <form class="schaetz-form" autocomplete="off" novalidate>
        <div class="schaetz-feld"><input type="text" inputmode="decimal" enterkeyhint="send" maxlength="26" autocomplete="off" spellcheck="false" aria-label="Deine Schätzung${first.unit ? ` in ${first.unit}` : ''}" aria-describedby="schaetz-vor" placeholder="0">${first.unit && html`<span>${first.unit}</span>`}</div>
        <button type="button" class="schaetz-joker" aria-pressed="false"><b>×2 <span>Risiko</span></b><small><span>Nächster dran: doppelt, </span><i></i></small></button>
        <p class="schaetz-vor" id="schaetz-vor"></p>
        ${KEYS.map(k => html`<button type="button" class="schaetz-taste" data-taste="${k}" tabindex="-1" ${KEY_NAME[k] ? html`aria-label="${KEY_NAME[k]}"` : ''}>${k === 'weg' ? LOESCHEN : k === '-' ? '−' : k}</button>`)}
        <button class="schaetz-los">Einloggen</button>
      </form>
      <div class="schaetz-fest" hidden></div>
    </div>
    <div class="schaetz-leute"><p><b></b> <span>eingeloggt</span></p><ul></ul></div>
    <section class="schaetz-buehne" aria-label="Aufdecken" hidden>
      <div class="schaetz-tafel"><p class="schaetz-nochmal">${first.q}</p><div class="schaetz-wahr"><small>Die Antwort</small><b></b></div><p class="schaetz-zusatz"></p></div>
      <div class="schaetz-skala" aria-hidden="true"><small>kleiner</small><div class="schaetz-bahn"><i class="schaetz-einschlag"><b>Antwort</b></i></div><small>größer</small></div>
      <ul class="schaetz-karten"></ul>
    </section>
    <p class="sr" role="status"></p>
  </div></div>`);

  const root = $('.schaetz', el), q = s => $(s, root);
  const input = q('input'), form = q('form'), fest = q('.schaetz-fest'), joker = q('.schaetz-joker'), vor = q('.schaetz-vor');
  const frage = q('.schaetz-frage'), bahn = q('.schaetz-bahn'), treffer = q('.schaetz-einschlag'), karten = q('.schaetz-karten');
  const balken = q('.schaetz-uhr i'), sek = q('.schaetz-uhr b'), uhr = q('.schaetz-uhr'), sagen = q('[role=status]');
  const touch = matchMedia('(pointer:coarse)').matches;
  root.classList.toggle('schaetz-touch', touch);
  if (touch) input.inputMode = 'none'; // eigener Nummernblock statt der Systemtastatur
  if (first.unit) input.parentNode.style.setProperty('--u', first.unit.length);

  let live = false, risiko = false, sent = null, back = 0, wrong = '', leuteSig = '', kartenSig = '', festSig = '';
  const marken = new Map();
  const once = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const offen = v => v.phase === 'frage' && !v.watch && v.mine == null && !sent;

  // ---- Eingabe ----
  function preview() {
    const v = stand.view, n = read(input.value), text = input.value.trim();
    input.style.setProperty('--len', Math.max(input.value.length, 5));
    root.classList.toggle('schaetz-falsch', !!wrong);
    joker.setAttribute('aria-pressed', String(risiko));
    if (wrong) return put(vor, html`<b>${wrong}</b>`);
    if (!text) return put(vor, risiko ? html`Risiko: nur als Nächster dran doppelt` : touch ? html`Wer am nächsten dran ist, gewinnt` : html`Zahl eintippen, <kbd>Enter</kbd> loggt ein`);
    put(vor, n == null ? text === '-' ? html`…` : html`Das ist noch keine Zahl` : html`Dein Tipp: <strong>${show(n, v.unit)}</strong>${risiko && html` <em>×2</em>`}`);
  }
  function insert(key) {
    const old = input.value, a = input.selectionStart ?? old.length, b = input.selectionEnd ?? old.length;
    let from = a, text = key;
    if (key === 'weg') { text = ''; if (a === b) from = Math.max(0, a - 1); }
    if (old.length - (b - from) + text.length > input.maxLength) return;
    input.value = old.slice(0, from) + text + old.slice(b);
    input.setSelectionRange(from + text.length, from + text.length);
    wrong = '';
    preview();
  }
  function login() {
    const v = stand.view;
    if (!offen(v)) return;
    const n = read(input.value);
    if (n == null || Math.abs(n) > MAX) {
      wrong = input.value.trim() ? 'Das ist keine Zahl. Beispiel: 1.234,5' : 'Tipp erst eine Zahl ein';
      once(sagen, wrong);
      preview();
      input.focus({ preventScroll: true });
      return stand.emit('ui:fehler');
    }
    sent = { v: n, x: risiko && v.joker === 'frei' };
    fest.classList.add('neu');
    send({ a: 'tipp', n: v.n, v: sent.v, x: sent.x });
    stand.emit('ui:tipp', { ...sent });
    // Kommt vom Gastgeber nichts zurück, darf man es noch einmal versuchen
    clearTimeout(back);
    back = setTimeout(() => { sent = null; if (stand.view.mine == null) render(stand.view); }, 5000);
    render(v);
    once(sagen, `Eingeloggt: ${show(n, v.unit)}`);
  }
  form.onsubmit = e => { e.preventDefault(); login(); };
  input.oninput = () => { wrong = ''; preview(); };
  joker.onclick = () => {
    if (stand.view.joker !== 'frei' || !offen(stand.view)) return;
    risiko = !risiko;
    preview();
    stand.emit('ui:joker', { on: risiko });
  };
  // Tasten nehmen dem Feld den Cursor nicht weg
  form.onpointerdown = form.onmousedown = e => { if (e.target.closest('[data-taste]')) e.preventDefault(); };
  form.onclick = e => {
    const b = e.target.closest('[data-taste]');
    if (!b || !offen(stand.view)) return;
    insert(b.dataset.taste);
    stand.emit('ui:taste');
  };
  // Beat zur Musikfrage. Der Ton-Schalter oben gilt auch hier.
  const beat = q('.schaetz-beat');
  const beatText = text => { once($('b', beat), text); beat.setAttribute('aria-label', text === 'Beat' ? 'Beat anhören' : text); };
  const mute = () => { beat.classList.toggle('stumm', !sound.on); beatText(sound.on ? 'Beat' : 'Ton ist aus'); };
  if (beat) {
    beat.onclick = () => { stand.emit('ui:beat'); if (offen(stand.view) && !touch) input.focus({ preventScroll: true }); };
    stand.on('beat', ({ on, stumm }) => {
      beat.setAttribute('aria-pressed', String(on));
      if (on) beatText('Stopp'); else mute();
      if (stumm) once(sagen, 'Der Ton ist aus. Schalte ihn oben in der Leiste ein.');
    });
    addEventListener('kellerkinder-ton', mute);
    mute();
  }
  function onKey(e) {
    if (!root.isConnected || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !offen(stand.view)) return;
    if (e.target.closest?.('input,textarea,select,[contenteditable],dialog') || document.querySelector('dialog[open]')) return;
    if (e.key === 'Enter') {
      if (e.target.closest?.('button,a')) return;
      e.preventDefault();
      return login();
    }
    const key = e.key === 'Backspace' ? 'weg' : e.code === 'NumpadDecimal' ? ',' : e.key;
    if (!/^([\d,.-]|weg)$/.test(key)) return;
    e.preventDefault();
    input.focus({ preventScroll: true });
    insert(key);
  }
  document.addEventListener('keydown', onKey);

  // ---- Phase frage ----
  function drawBox(v) {
    const open = offen(v), mine = v.mine ?? sent?.v;
    form.hidden = !open;
    fest.hidden = open;
    joker.hidden = v.joker === 'aus';
    form.classList.toggle('schaetz-ohne', joker.hidden);
    joker.disabled = v.joker !== 'frei';
    if (v.joker !== 'frei') risiko = false;
    $('small', joker).firstElementChild.hidden = v.joker === 'weg';
    once($('small', joker).lastElementChild, v.joker === 'weg' ? 'schon weg' : 'sonst −50');
    joker.title = v.joker === 'weg' ? 'Den Joker hast du schon eingesetzt' : 'Als Nächster dran: doppelte Punkte. Sonst 50 Punkte weniger. Geht einmal pro Spiel.';
    if (open) return preview();
    const x = v.joker === 'gesetzt' || sent?.x;
    const inner = mine == null
      ? html`<p class="schaetz-zu"><b>Du schaust zu</b><span>Gleich klappen die Tipps auf</span></p>`
      : html`<small>${SCHLOSS} Dein Tipp ist eingeloggt</small><p style="--len:${show(mine, v.unit).length}"><b>${show(mine, v.unit)}</b></p>${x ? html`<em>×2 Risiko</em>` : ''}`;
    if (inner.s !== festSig) { festSig = inner.s; put(fest, inner); }
  }
  function drawPeople(v) {
    const list = q('.schaetz-leute ul'), sig = html`${v.people.map(p => html`<li class="${p.me ? 'ich' : ''}" title="${p.name}">${face(p)}<span class="schaetz-haken">${HAKEN}</span><b>${p.name}</b><span class="sr"></span></li>`)}`;
    if (sig.s !== leuteSig) { leuteSig = sig.s; put(list, sig); list.style.setProperty('--n', v.people.length); }
    v.people.forEach((p, i) => {
      const done = p.done || (p.me && !!sent);
      list.children[i].classList.toggle('drin', done);
      once(list.children[i].lastElementChild, done ? 'eingeloggt' : 'überlegt noch');
    });
    const more = sent && v.mine == null && !v.people.find(p => p.me)?.done ? 1 : 0;
    once(q('.schaetz-leute p b'), `${Math.min(v.all, v.done + more)}/${v.all}`);
  }

  // ---- Aufdeck-Bühne ----
  function drawStage(v) {
    const wahr = v.phase === 'wahr', n = v.people.length, up = Math.ceil(n / 2);
    root.classList.toggle('schaetz-leer', wahr && !v.people.some(p => p.guess != null));
    const antwort = wahr ? html`${show(v.answer, v.unit)}` : html`<i>?</i>`;
    const tafel = q('.schaetz-wahr'), wert = $('b', tafel);
    if (wert.dataset.s !== antwort.s) { wert.dataset.s = antwort.s; put(wert, antwort); }
    tafel.style.setProperty('--len', wahr ? Math.max(4, show(v.answer, v.unit).length) : 4);
    once(q('.schaetz-zusatz'), wahr ? v.fact || (root.classList.contains('schaetz-leer') ? 'Diesmal hat niemand getippt' : '') : 'Erst die Tipps, dann die Auflösung');

    const sig = v.people.map(p => p.id + '\n' + p.name + face(p).s).join();
    if (sig !== kartenSig) {
      kartenSig = sig;
      put(karten, html`${v.people.map(p => html`<li class="schaetz-tipp ${p.me ? 'ich' : ''}" data-karte="${p.id}"><p class="schaetz-band" hidden></p><div class="schaetz-dreh">
        <div class="schaetz-rueck">${face(p)}<b>${p.name}</b><strong>?</strong></div>
        <div class="schaetz-vorn" aria-hidden="true"><header>${face(p)}<b title="${p.name}">${p.name}</b><em hidden>×2</em></header><p class="schaetz-wert"></p><p class="schaetz-weg"></p><footer><strong></strong><span></span></footer></div></div></li>`)}`);
      // Spalten je Anordnung: breit, neben der Tafel, schmal
      const set = (k, x) => karten.style.setProperty(k, x);
      set('--breit', n <= 6 ? n : up);
      set('--seite', n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4);
      set('--schmal', n <= 1 ? 1 : 2);
      karten.dataset.viele = String(n > 6);
    }
    v.people.forEach((p, i) => {
      const c = karten.children[i], front = $('.schaetz-vorn', c), has = p.guess != null, open = p.open || (!p.done && !has);
      const cls = { offen: open, ohne: open && !has, sieg: p.win, exakt: p.exact, letzt: p.worst, fertig: wahr };
      for (const k in cls) c.classList.toggle(k, !!cls[k]);
      front.setAttribute('aria-hidden', String(!open));
      $('.schaetz-rueck', c).setAttribute('aria-hidden', String(open));
      const wertEl = $('.schaetz-wert', c), inhalt = has ? html`<b>${zahl(p.guess, v.unit)}</b>${einheit(v.unit)}` : open ? html`<b>Kein Tipp</b>` : html``;
      if (wertEl.dataset.s !== inhalt.s) {
        wertEl.dataset.s = inhalt.s;
        put(wertEl, inhalt);
        wertEl.title = has ? show(p.guess, v.unit) : '';
        const len = has ? zahl(p.guess, v.unit).length : 9;
        wertEl.style.setProperty('--len', Math.max(4, len));
        wertEl.style.setProperty('--lang', Math.max(5, len + (has && v.unit && v.unit !== 'Jahr' ? 1 + v.unit.length * .7 : 0)));
      }
      const weg = wahr && has ? p.exact ? 'genau getroffen' : abstand(Math.abs(p.guess - v.answer), v.unit) : '';
      once($('.schaetz-weg', c), weg);
      c.classList.toggle('weit', weg.length > 10);
      $('em', c).hidden = !p.joker;
      const band = $('.schaetz-band', c);
      band.hidden = !(p.win || p.worst);
      once(band, p.exact ? 'Volltreffer' : p.win ? 'Am nächsten dran' : p.worst ? 'Am weitesten weg' : '');
      const plus = $('footer strong', c);
      once(plus, wahr ? punkte(p.gain) : '');
      plus.className = p.gain > 0 ? 'plus' : p.gain < 0 ? 'minus' : '';
      put($('footer span', c), wahr ? html`<i>Gesamt </i>${p.total}` : html``);
    });
    drawScale(v);
  }

  // Gestauchte Skala: Reihenfolge stimmt, Abstände sind logarithmisch und nie kleiner als eine Marke
  function drawScale(v) {
    const list = v.people.filter(p => p.guess != null).sort((a, b) => a.guess - b.guess), wahr = v.phase === 'wahr';
    for (const [id, m] of marken) if (!list.some(p => p.id === id)) { m.remove(); marken.delete(id); }
    for (const p of list) {
      let m = marken.get(p.id);
      if (!m) {
        m = document.createElement('span');
        put(m, html`<span>${face(p)}</span><b>${zahl(p.guess, v.unit)}</b>`);
        marken.set(p.id, m);
        bahn.append(m);
        if (live) m.firstElementChild.className = 'neu';
      }
      m.className = `schaetz-marke ${p.me ? 'ich' : ''} ${p.win ? 'sieg' : ''} ${p.worst ? 'letzt' : ''}`;
    }
    if (wahr && live && !treffer.classList.contains('da')) treffer.classList.add('neu');
    treffer.classList.toggle('da', wahr);
    const w = bahn.clientWidth;
    if (!w || !list.length) return;
    const size = marken.get(list[0].id).offsetWidth, at = new Map(), avail = w - size;
    let small = Infinity, ax = w / 2;
    if (!wahr) {
      const of = Math.max(v.steps, list.length);
      list.forEach((p, i) => at.set(p.id, of < 2 ? w / 2 : size / 2 + avail * (i + .5) / of));
      small = avail / of;
    } else {
      const exact = list.some(p => p.guess === v.answer);
      const pts = list.map(p => ({ id: p.id, v: p.guess }));
      if (!exact) pts.push({ id: null, v: v.answer });
      pts.sort((a, b) => a.v - b.v);
      const gaps = pts.slice(1).map((p, i) => p.v - pts[i].v), mid = [...gaps].filter(Boolean).sort((a, b) => a - b)[Math.floor(gaps.filter(Boolean).length / 2)] || 1;
      const min = pts.slice(1).map((p, i) => p.id === null || pts[i].id === null ? size / 2 + 9 : size + 3), need = min.reduce((a, b) => a + b, 0);
      const weight = gaps.map(g => Math.log1p(g / mid)), sum = weight.reduce((a, b) => a + b, 0) || 1;
      const squeeze = Math.min(1, avail / (need || 1)), extra = Math.max(0, avail - need);
      const spread = gaps.some(Boolean) ? extra : 0; // alle gleich: beieinander in der Mitte
      let x = gaps.some(Boolean) ? size / 2 : (w - need * squeeze) / 2;
      pts.forEach((p, i) => {
        if (i) { const d = min[i - 1] * squeeze + spread * weight[i - 1] / sum; x += d; small = Math.min(small, d); }
        if (p.id === null) ax = x; else at.set(p.id, x);
      });
      if (exact) { const on = list.filter(p => p.guess === v.answer).map(p => at.get(p.id)); ax = on.reduce((a, b) => a + b, 0) / on.length; }
      treffer.style.left = `${ax}px`;
      treffer.style.setProperty('--schub', `${Math.max(0, 34 - ax) - Math.max(0, ax + 34 - w)}px`); // Schild bleibt im Feld
      treffer.classList.toggle('genau', exact);
    }
    bahn.classList.toggle('mitzahl', small >= Math.max(64, 9 * Math.max(...list.map(p => zahl(p.guess, v.unit).length)))); // nur mit Platz
    for (const [id, x] of at) marken.get(id).style.left = `${x}px`;
  }

  // ---- Rahmen ----
  function fit() { // Frage so groß wie möglich, aber immer ganz zu sehen
    if (frage.hidden) return;
    const span = frage.firstElementChild;
    frage.style.fontSize = '';
    let size = parseFloat(getComputedStyle(frage).fontSize);
    const room = getComputedStyle(frage), high = frage.clientHeight - parseFloat(room.paddingTop) - parseFloat(room.paddingBottom);
    while (size > 12 && span.offsetHeight > high) frage.style.fontSize = `${--size}px`;
  }
  function tick(left, total) {
    const v = stand.view, hot = v.phase === 'frage' && left <= 5000 && left > 0;
    balken.style.transform = `scaleX(${Math.min(1, left / (total || 1))})`;
    once(sek, String(Math.ceil(left / 1000)));
    uhr.classList.toggle('heiss', hot);
  }
  function render(v) {
    const ask = v.phase === 'frage';
    root.dataset.phase = v.phase;
    frage.hidden = q('.schaetz-box').hidden = q('.schaetz-leute').hidden = !ask;
    q('.schaetz-buehne').hidden = ask;
    uhr.hidden = v.phase === 'auf';
    const folge = q('.schaetz-folge');
    folge.hidden = v.phase !== 'auf';
    once(folge, `Tipp ${Math.max(1, v.step)} von ${v.steps}`);
    if (beat) beat.disabled = v.phase === 'auf'; // da läuft der Trommelwirbel
    if (ask) { drawBox(v); drawPeople(v); fit(); } else drawStage(v);
    tick(stand.left() || v.left, v.total);
  }

  const calm = () => { // Zustand ohne Bewegung einnehmen
    root.classList.add('schaetz-still');
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('schaetz-still')));
  };
  const sizes = new ResizeObserver(() => { if (stand.view.phase === 'frage') fit(); else { calm(); drawScale(stand.view); } });

  stand.on('stand', ({ view, old }) => {
    if (!old) calm();
    live = !!old;
    if (old && old.phase !== 'wahr' && view.phase === 'wahr') root.classList.add('schaetz-frisch'); // Bänder ploppen nur beim Dabeisein auf
    if (view.mine != null || view.phase !== 'frage') { clearTimeout(back); sent = null; }
    render(view);
  });
  stand.on('frage', () => { root.classList.remove('schaetz-still'); root.classList.add('schaetz-neu'); });
  stand.on('zeit', ({ left, total }) => tick(left, total));
  stand.on('aufdecken', ({ id }) => {
    for (const c of karten.children) c.classList.toggle('frisch', c.dataset.karte === String(id));
  });
  stand.on('wahr', ({ answer, winners, me }) => {
    for (const c of karten.children) c.classList.remove('frisch');
    const v = stand.view, names = v.people.filter(p => winners.includes(p.id)).map(p => p.me ? 'du' : p.name);
    once(sagen, `Die Antwort: ${show(answer, v.unit)}. ${names.length ? `Am nächsten dran: ${names.join(', ')}.` : 'Niemand hat getippt.'}${me?.gain ? ` Du bekommst ${punkte(me.gain)} Punkte.` : ''}`);
  });
  stand.on('ende', () => {
    document.removeEventListener('keydown', onKey);
    removeEventListener('kellerkinder-ton', mute);
    clearTimeout(back);
    sizes.disconnect();
  });

  calm();
  render(first);
  sizes.observe(root);
  if (offen(first) && !touch) input.focus({ preventScroll: true });
}
