// „Schlechte Antwort gewinnt“: Oberfläche. Baut das HTML einmal je Runde und setzt danach nur noch Werte. Vertrag: docs/schlecht.md
import { html, put, $, text } from '../util.js';

const MAX = 80, HALTEN = 5000; // ms, bis eine unbestätigte Nachricht noch einmal geschickt werden darf
const HAKEN = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>`;
const SCHLOSS = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z"/></svg>`;
const KRONE = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 18V7l4.500 4L12 5l3.500 6L20 7v11Z"/></svg>`;

export function createAnsicht(el, stand, send, ui) {
  const first = stand.view;
  const face = p => { const f = ui?.fig?.(p.id); return html`<span class="schlecht-kopf">${f || html`<i>${String(p.name ?? '?').slice(0, 1)}</i>`}</span>`; };
  const touch = matchMedia('(pointer:coarse)').matches;

  const karte = s => html`<button type="button" class="schlecht-karte" data-seite="${s}" aria-pressed="false" disabled>
    <span class="schlecht-band" hidden></span><span class="schlecht-meine" hidden>${HAKEN}</span>
    <span class="schlecht-dreh">
      <span class="schlecht-rueck" aria-hidden="true"><b>?</b></span>
      <span class="schlecht-vorn"><span class="schlecht-strahlen" aria-hidden="true"></span>
        <span class="schlecht-text"><span></span></span>
        <span class="schlecht-fuss">
          <span class="schlecht-anonym">Von wem wohl?</span>
          <span class="schlecht-knopf"><span></span><kbd aria-hidden="true">${s + 1}</kbd></span>
          <span class="schlecht-wer"><span class="schlecht-autor"><span class="schlecht-figur"></span><b></b><strong></strong></span>
            <span class="schlecht-stimmen"><b></b><span class="schlecht-balken"><i></i><span></span></span></span><span class="schlecht-kampflos"></span></span>
        </span>
      </span>
    </span></button>`;

  put(el, html`<div class="schlecht schlecht-still"><div class="schlecht-in">
    <header class="schlecht-oben">
      <div class="schlecht-lauf"><b>Runde ${first.round + 1} von ${first.of}</b><span class="schlecht-schritte" aria-hidden="true">${Array.from({ length: first.of }, (_, i) => html`<i class="${i < first.round ? 'war' : i === first.round ? 'jetzt' : ''}"></i>`)}</span></div>
      <span class="schlecht-schild"></span>
      <div class="schlecht-uhr"><span><i></i></span><b></b></div>
    </header>
    <h2 class="schlecht-frage"><span class="schlecht-platz"><span></span></span></h2>
    <div class="schlecht-box">
      <form class="schlecht-form" autocomplete="off" novalidate>
        <div class="schlecht-feld"><textarea rows="2" maxlength="${MAX}" enterkeyhint="send" autocomplete="off" autocapitalize="sentences" lang="de" aria-label="Deine Antwort" aria-describedby="schlecht-tipp" placeholder="Schreib was herrlich Schlechtes"></textarea><span class="schlecht-zahl"><b>0</b>/${MAX}</span></div>
        <p class="schlecht-tipp" id="schlecht-tipp"></p>
        <button class="schlecht-los">Abschicken</button>
      </form>
      <div class="schlecht-fest" hidden></div>
    </div>
    <section class="schlecht-buehne" aria-label="Duell" hidden>${karte(0)}<span class="schlecht-vs">VS.</span>${karte(1)}</section>
    <div class="schlecht-leute"><p class="schlecht-ansage"></p><p class="schlecht-stand"><b></b> <span></span></p><ul></ul></div>
    <div class="schlecht-sweep" aria-hidden="true"><b>Keller-Sweep</b><span>Alle Stimmen, 100 extra</span></div>
    <p class="sr" role="status"></p>
  </div></div>`);

  const root = $('.schlecht', el), q = s => $(s, root);
  const input = q('textarea'), form = q('form'), fest = q('.schlecht-fest'), tipp = q('.schlecht-tipp'), zahl = q('.schlecht-zahl');
  const frage = q('.schlecht-frage'), platz = q('.schlecht-platz'), box = q('.schlecht-box'), buehne = q('.schlecht-buehne');
  const balken = q('.schlecht-uhr i'), sek = q('.schlecht-uhr b'), uhr = q('.schlecht-uhr'), sagen = q('[role=status]');
  const schild = q('.schlecht-schild'), ansage = q('.schlecht-ansage'), leute = q('.schlecht-leute ul');
  const karten = [0, 1].map(s => {
    const k = q(`[data-seite="${s}"]`), f = c => $(c, k);
    return { k, rueck: f('.schlecht-rueck'), vorn: f('.schlecht-vorn'), text: f('.schlecht-text'), band: f('.schlecht-band'), meine: f('.schlecht-meine'), knopf: f('.schlecht-knopf>span'),
      figur: f('.schlecht-figur'), name: f('.schlecht-autor b'), plus: f('.schlecht-autor strong'), prozent: f('.schlecht-stimmen>b'), fuell: f('.schlecht-balken i'), koepfe: f('.schlecht-balken span'), kampflos: f('.schlecht-kampflos') };
  });
  root.classList.toggle('schlecht-touch', touch);

  let aktuell = null, wrong = '', leuteSig = '', festSig = '', stimme = null, stimmeZeit = 0, lauf = 0, frageSig = '';
  const gesendet = new Map(), zeiten = new Map(), entwurf = new Map();
  const once = (node, s) => { if (node.textContent !== s) node.textContent = s; };
  const setz = (node, raw) => { if (node.dataset.s !== raw.s) { node.dataset.s = raw.s; put(node, raw); } };
  const fertigText = t => t.text ?? gesendet.get(t.i) ?? null;
  const offen = v => v.phase === 'schreiben' && !v.watch ? v.tasks.find(t => fertigText(t) == null) ?? null : null;
  const gewaehlt = v => v.choice ?? (stimme?.at === v.at ? stimme.side : null);
  const darf = v => v.phase === 'wahl' && v.can && gewaehlt(v) == null;
  // Neu starten, auch wenn die Klasse noch dran ist
  const spiele = (node, cls) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); };

  // ---- Schrift so groß wie möglich, aber immer ganz zu sehen ----
  // Erst ohne Wörter zu zerreißen, nur wenn das zu klein würde, wird mitten im Wort umgebrochen
  function passend(area, max, min) {
    const t = area.firstElementChild, w = area.clientWidth, h = area.clientHeight;
    if (!w || !h) return;
    max = Math.max(min, Math.round(max));
    for (const wrap of ['normal', 'anywhere']) {
      area.style.overflowWrap = wrap;
      let lo = wrap === 'normal' ? Math.min(max, Math.max(min, 16)) : min, hi = max, best = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        area.style.fontSize = `${mid}px`;
        if (t.offsetHeight + 3 <= h && t.scrollWidth <= t.clientWidth) { best = mid; lo = mid + 1; } else hi = mid - 1;
      }
      if (best || wrap === 'anywhere') { area.style.fontSize = `${best || min}px`; return; }
    }
  }
  function fit() {
    const w = root.clientWidth, h = root.clientHeight, ask = stand.view.phase === 'schreiben';
    if (!w) return;
    passend(platz, ask ? Math.min(58, w * .062 + 6, h * .11 + 6) : Math.min(38, w * .034 + 9, h * .07 + 7), 11);
    if (ask) return;
    for (const c of karten) passend(c.text, Math.min(50, c.text.clientWidth * .115 + 4, c.text.clientHeight * .42 + 5), 11);
    const a = karten.map(c => parseFloat(c.text.style.fontSize)), klein = Math.min(...a); // keine Antwort soll durch Schriftgröße gewinnen
    for (const c of karten) c.text.style.fontSize = `${Math.min(parseFloat(c.text.style.fontSize), klein * 1.35)}px`;
  }

  // ---- Schreiben ----
  function zaehlen() {
    const n = input.value.length;
    once(zahl.firstElementChild, String(n));
    zahl.classList.toggle('knapp', n >= MAX - 10);
    root.classList.toggle('schlecht-falsch', !!wrong);
    const v = stand.view, vor = v.tasks.find(t => t.i !== aktuell && fertigText(t) != null);
    setz(tipp, wrong ? html`<b>${wrong}</b>`
      : vor ? html`Schon drin: <strong>${fertigText(vor)}</strong>`
      : v.tasks.length > 1 ? html`Du bist doppelt dran: zwei Fragen, zwei Duelle`
      : touch ? html`Je schlechter, desto besser` : html`Je schlechter, desto besser. <kbd>Enter</kbd> schickt ab`);
  }
  function abschicken() {
    const v = stand.view, t = offen(v);
    if (!t) return;
    const s = text(input.value, MAX);
    if (!s) {
      wrong = 'Schreib erst eine Antwort';
      once(sagen, wrong);
      zaehlen();
      input.focus({ preventScroll: true });
      return stand.emit('ui:fehler', {});
    }
    gesendet.set(t.i, s);
    entwurf.delete(t.i);
    send({ a: 'antwort', r: v.round, i: t.i, t: s });
    stand.emit('ui:abschicken', { i: t.i });
    // Kommt vom Gastgeber nichts zurück, steht die Antwort wieder im Feld
    clearTimeout(zeiten.get(t.i));
    zeiten.set(t.i, setTimeout(() => {
      const now = stand.view;
      if (now.phase !== 'schreiben' || now.tasks.find(x => x.i === t.i)?.text != null) return;
      gesendet.delete(t.i);
      if (!entwurf.get(t.i)) entwurf.set(t.i, s);
      render(now);
    }, HALTEN));
    render(v);
    if (offen(v)) spiele(root, 'schlecht-neu'); else spiele(fest, 'neu');
    once(sagen, offen(v) ? `Antwort abgeschickt. Nächste Frage: ${offen(v).q}` : 'Antwort abgeschickt');
  }
  form.onsubmit = e => { e.preventDefault(); abschicken(); };
  input.onkeydown = e => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (!e.repeat) abschicken();
  };
  input.oninput = () => { // Zeilenumbrüche aus der Zwischenablage oder von Handytastaturen
    if (/[\r\n]/.test(input.value)) { const at = input.selectionStart; input.value = input.value.replace(/[\r\n]/g, ' '); input.setSelectionRange(at, at); }
    wrong = '';
    if (aktuell != null) entwurf.set(aktuell, input.value);
    zaehlen();
  };

  function drawBox(v) {
    const t = offen(v);
    form.hidden = !t;
    fest.hidden = !!t;
    if (t) {
      if (t.i !== aktuell) { aktuell = t.i; wrong = ''; input.value = entwurf.get(t.i) ?? ''; }
      return zaehlen();
    }
    aktuell = null;
    const viele = v.tasks.length > 1;
    fest.classList.toggle('zwei', viele);
    setz(fest, v.tasks.length && !v.watch
      ? html`<small>${SCHLOSS} ${viele ? 'Deine Antworten stehen' : 'Deine Antwort steht'}</small><div>${v.tasks.map(x => html`<p class="${fertigText(x).length > 34 ? 'lang' : ''}">${viele ? html`<span>${x.q}</span>` : ''}<b>${fertigText(x)}</b></p>`)}</div>`
      : html`<p class="schlecht-zu"><b>${v.watch ? 'Du schaust zu' : 'Kurze Pause für dich'}</b><span>Gleich kommen die Duelle auf die Bühne</span></p>`);
  }

  // ---- Wer ist fertig, was passiert gerade ----
  function drawPeople(v) {
    const ask = v.phase === 'schreiben', wahl = v.phase === 'wahl', me = v.people.find(p => p.me);
    const sig = html`${v.people.map(p => html`<li class="${p.me ? 'ich' : ''}" title="${p.name}">${face(p)}<span class="schlecht-haken">${HAKEN}</span><b>${p.name}</b><span class="sr"></span></li>`)}`;
    if (sig.s !== leuteSig) { leuteSig = sig.s; put(leute, sig); leute.style.setProperty('--n', v.people.length); }
    const ich = ask ? v.tasks.length > 0 && !v.watch && !offen(v) : wahl && gewaehlt(v) != null;
    v.people.forEach((p, i) => {
      const li = leute.children[i], done = (ask || wahl) && (p.done || (p.me && ich));
      li.classList.toggle('drin', done);
      once(li.lastElementChild, ask ? done ? 'fertig' : 'schreibt noch' : wahl && done ? 'hat gewählt' : '');
    });
    const zeile = q('.schlecht-stand');
    zeile.hidden = !(ask || wahl);
    once(zeile.firstElementChild, `${Math.min(v.all, v.done + (ich && me && !me.done ? 1 : 0))}/${v.all}`);
    once(zeile.lastElementChild, ask ? 'fertig' : v.all === 1 ? 'Stimme' : 'Stimmen');
    ansage.hidden = ask;
    if (!ask) once(ansage, ansagen(v));
    root.classList.toggle('schlecht-meins', !ask && v.mine);
  }
  function ansagen(v) {
    if (v.phase === 'aufloesung') {
      const w = v.sides.find(s => s.win), name = w?.me ? 'Du' : w?.name, tut = w?.me ? 'gewinnst' : 'gewinnt';
      if (!w) return v.sides.some(s => s.votes) ? 'Gleichstand, kein Bonus' : 'Keine Stimme, keine Punkte';
      return v.walkover ? `${name} ${tut} kampflos` : v.sweep ? `${name} ${w.me ? 'räumst' : 'räumt'} alles ab` : `${name} ${tut} das Duell`;
    }
    if (v.mine) return 'Dein Duell, Daumen drücken';
    if (v.watch) return v.phase === 'wahl' ? 'Die anderen stimmen ab' : 'Du schaust zu';
    if (v.phase === 'zeigen') return v.shown < 2 ? 'Wer war das wohl?' : 'Gleich wird gewählt';
    if (gewaehlt(v) != null) return 'Deine Stimme sitzt';
    return darf(v) ? 'Wer soll gewinnen?' : 'Die anderen stimmen ab';
  }

  // ---- Voting-Bühne ----
  function drawStage(v, frisch) {
    const aus = v.phase === 'aufloesung', wahl = darf(v), mine = gewaehlt(v), gleich = aus && !v.walkover && !v.sides.some(s => s.win);
    buehne.classList.toggle('wahl', wahl);
    root.classList.toggle('schlecht-gefegt', aus && v.sweep);
    karten.forEach((c, i) => {
      const s = v.sides[i] ?? {}, auf = aus || v.phase === 'wahl' || i < v.shown, leer = auf && !s.text;
      const cls = { offen: auf, ohne: leer, gewaehlt: mine === i, andere: mine != null && mine !== i && !aus, sieg: aus && s.win, verloren: aus && !s.win && !gleich, gleich, kampflos: aus && v.walkover };
      for (const k in cls) c.k.classList.toggle(k, !!cls[k]);
      once(c.text.firstElementChild, !auf ? '' : s.text || 'Keine Antwort');
      c.vorn.setAttribute('aria-hidden', String(!auf));
      c.k.disabled = !wahl;
      c.k.setAttribute('aria-pressed', String(mine === i));
      c.k.setAttribute('aria-label', auf ? `Antwort ${i + 1}: ${s.text || 'keine'}${aus ? `, von ${s.name}, ${v.walkover ? '' : `${s.percent} Prozent, `}${s.gain} Punkte` : ''}` : `Antwort ${i + 1}, noch verdeckt`);
      c.meine.hidden = mine !== i;
      once(c.knopf, mine === i ? 'Deine Stimme' : 'Die gewinnt');
      const band = !aus ? '' : v.walkover ? s.win ? 'Kampflos' : '' : s.win ? v.sweep ? 'Keller-Sweep' : 'Gewinnt' : gleich && s.votes ? 'Gleichstand' : '';
      c.band.hidden = !band;
      setz(c.band, html`${s.win ? KRONE : ''}${band}`);
      setz(c.figur, aus ? face(s) : html``);
      once(c.name, aus ? s.name ?? '' : '');
      c.name.className = aus && s.me ? 'ich' : '';
      once(c.plus, aus ? `+${s.gain}` : '');
      c.plus.classList.toggle('null', !s.gain);
      once(c.kampflos, aus && v.walkover ? s.win ? 'Kein Gegner, volle Punkte' : 'Nichts abgeschickt' : '');
      const teil = aus ? s.percent : 0;
      c.fuell.style.transform = `scaleX(${teil / 100})`;
      c.koepfe.style.width = `${teil}%`;
      setz(c.koepfe, aus ? html`${v.voters.filter(w => w.side === i).map((w, n) => html`<span class="${v.people.find(p => p.id === w.id)?.me ? 'ich' : ''}" title="${w.name}" style="--i:${n}">${face(w)}</span>`)}` : html``);
      if (!frisch) once(c.prozent, `${teil} %`);
    });
    if (frisch && !v.walkover) hochzaehlen(v.sides.map(s => s.percent));
  }
  function hochzaehlen(ziel) { // läuft mit dem Balken mit
    cancelAnimationFrame(lauf);
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, start = performance.now() + 150;
    const step = now => {
      const x = calm ? 1 : Math.max(0, Math.min(1, (now - start) / 900)), y = 1 - (1 - x) ** 3;
      karten.forEach((c, i) => once(c.prozent, `${Math.round(ziel[i] * y)} %`));
      if (x < 1 && root.isConnected) lauf = requestAnimationFrame(step);
    };
    step(performance.now());
  }

  function waehlen(side) {
    const v = stand.view;
    if (!darf(v)) return;
    stimme = { at: v.at, side };
    send({ a: 'stimme', r: v.round, d: v.at, s: side });
    stand.emit('ui:stimme', { side });
    clearTimeout(stimmeZeit);
    stimmeZeit = setTimeout(() => { stimme = null; render(stand.view); }, HALTEN);
    render(v);
    once(sagen, `Deine Stimme für Antwort ${side + 1} sitzt`);
  }
  buehne.onclick = e => { const k = e.target.closest('[data-seite]'); if (k) waehlen(+k.dataset.seite); };

  function onKey(e) {
    if (!root.isConnected || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
    if (e.target.closest?.('input,textarea,select,[contenteditable],dialog') || document.querySelector('dialog[open]')) return;
    const v = stand.view;
    if (offen(v)) { // Lostippen, ohne erst ins Feld zu klicken. Der Buchstabe landet von selbst im Feld.
      if (e.key.length === 1 && e.key !== ' ') input.focus({ preventScroll: true });
      return;
    }
    const side = { 1: 0, 2: 1, ArrowLeft: 0, ArrowRight: 1 }[e.key];
    if (side == null || !darf(v)) return;
    e.preventDefault();
    waehlen(side);
  }
  document.addEventListener('keydown', onKey);

  // ---- Rahmen ----
  function tick(left, total) {
    const p = stand.view.phase, hot = (p === 'schreiben' || p === 'wahl') && left <= 5000 && left > 0;
    balken.style.transform = `scaleX(${Math.min(1, left / (total || 1))})`;
    once(sek, String(Math.ceil(left / 1000)));
    uhr.classList.toggle('heiss', hot);
  }
  function render(v, frisch = false) {
    const ask = v.phase === 'schreiben', t = offen(v);
    root.dataset.phase = v.phase;
    box.hidden = !ask;
    buehne.hidden = ask;
    uhr.classList.toggle('aus', v.phase === 'zeigen');
    once(schild, !ask ? `Duell ${v.at + 1} von ${Math.max(v.duels, v.at + 1)}` : v.tasks.length > 1 && t ? `Antwort ${v.tasks.indexOf(t) + 1} von ${v.tasks.length}` : t ? 'Schreibphase' : 'Warten');
    const satz = !ask ? v.q : t ? t.q : v.watch || !v.tasks.length ? 'Die anderen schreiben gerade ihre schlechtesten Antworten' : v.tasks.length > 1 ? 'Beide Antworten sind drin. Jetzt heißt es zittern.' : v.tasks[0].q;
    once(platz.firstElementChild, satz);
    frage.classList.toggle('lang', satz.length > 75);
    if (ask) drawBox(v); else drawStage(v, frisch);
    drawPeople(v);
    // Schrift nur neu messen, wenn sich etwas geändert hat, das Platz braucht
    const sig = [v.phase === 'schreiben', satz, box.offsetHeight, ...v.sides.map(s => s.text)].join('\n');
    if (sig !== frageSig) { frageSig = sig; fit(); }
    tick(stand.left() || v.left, v.total);
  }

  const calm = () => { // Zustand ohne Bewegung einnehmen
    root.classList.add('schlecht-still');
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('schlecht-still')));
  };
  const sizes = new ResizeObserver(() => { fit(); });

  stand.on('stand', ({ view: v, old }) => {
    const wechsel = !old || old.phase !== v.phase || old.at !== v.at;
    if (!old || old.at !== v.at) calm(); // Karten klappen für ein neues Duell nicht erst zurück
    for (const t of v.tasks) if (t.text != null) { clearTimeout(zeiten.get(t.i)); gesendet.delete(t.i); }
    if (v.choice != null || v.phase !== 'wahl') { clearTimeout(stimmeZeit); stimme = null; }
    const frisch = !!old && wechsel && v.phase === 'aufloesung';
    if (wechsel) {
      cancelAnimationFrame(lauf);
      root.classList.toggle('schlecht-frisch', frisch); // Aufklappen, Bänder und Sweep nur beim Dabeisein
      root.classList.remove('schlecht-neu');
    }
    render(v, frisch);
  });
  stand.on('runde', () => spiele(root, 'schlecht-neu'));
  stand.on('duell', () => spiele(root, 'schlecht-neu'));
  stand.on('zeit', ({ left, total }) => {
    tick(left, total);
    if (left > 0 && left <= 900 && offen(stand.view) && text(input.value, MAX)) abschicken(); // kurz vor Schluss: Angefangenes zählt
  });
  stand.on('wahl', ({ can }) => { if (can) once(sagen, `Abstimmung. Antwort 1: ${stand.view.sides[0].text}. Antwort 2: ${stand.view.sides[1].text}.`); });
  stand.on('ergebnis', () => {
    const v = stand.view;
    once(sagen, `${ansagen(v)}. ${v.walkover ? '' : v.sides.map(s => `${s.name}: ${s.percent} Prozent`).join(', ')}`);
  });
  stand.on('ende', () => {
    document.removeEventListener('keydown', onKey);
    for (const id of zeiten.values()) clearTimeout(id);
    clearTimeout(stimmeZeit);
    cancelAnimationFrame(lauf);
    sizes.disconnect();
  });

  calm();
  render(first);
  sizes.observe(root);
  sizes.observe(box); // Fehlerzeile oder Sperre ändern den Platz für die Frage
  const wach = document.activeElement?.closest?.('input,textarea,select,[contenteditable],dialog'); // Chat behält den Cursor
  if (offen(first) && !touch && !wach) input.focus({ preventScroll: true });
}
