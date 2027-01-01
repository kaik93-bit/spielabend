// Der Spion: alles, was man sieht. Regeln stehen in js/games/spion.js.
import { html, put, $ } from '../util.js';
import { sound } from '../sauger/ton.js';
import { tippKarte } from './karte.js';

const avatar = (ui, id) => html`<span class="spion-av">${ui?.fig(id)}</span>`;

// Ab hier liegt die offene Akte als Blatt über dem Bildschirm (wie in spion.css)
let small; // genau eine Abfrage, sonst hält jeder Neuaufbau den alten fest

// Überlebt den Neuaufbau zwischen den Phasen: ob die Akte offen ist und wen ich verdächtige.
// Der Verdacht bleibt in diesem Browser und wird nie verschickt.
let dealt = null, open = false, suspects = new Set(), safe = new Set();
let solving = false, choice = null; // löst der Spion gerade auf, und mit welchem Wort
let bought = 0; // wann zuletzt ein Tipp geholt wurde: ein Doppelklick soll nicht gleich zwei kaufen

// Geholte Tipps: der erste ist gratis, jeder weitere kostet 50 vom Entkommen-Bonus
const paid = p => Math.max(0, (p.tipps || 0) - 1);

function results(v) {
  const two = v.spyCount > 1, spies = v.people.filter(p => p.spy), n = spies[0] ? paid(spies[0]) : 0;
  const any = spies.some(p => paid(p));
  const escaped = !any ? (two ? 'Dafür gibt es je 200 Punkte.' : 'Dafür gibt es 200 Punkte.')
    : two ? `${spies.map(p => `${p.name} bekommt ${200 - 50 * paid(p)}`).join(', ')} Punkte. Jeder geholte Tipp kostet 50.`
      : `Dafür gibt es ${200 - 50 * n} Punkte: 200 minus ${50 * n} für ${n === 1 ? 'einen geholten Tipp' : `${n} geholte Tipps`}.`;
  return {
    caught: [two ? 'Beide Spione geschnappt!' : 'Spion geschnappt!', 'Alle anderen bekommen 100 Punkte.'],
    half: ['Einer geschnappt, einer entkommen!', `Der entkommene Spion bekommt 200 Punkte${any ? ', minus 50 je geholtem Tipp' : ''}. Wer kein Spion war, bekommt 50.`],
    stolen: ['Erwischt, aber das Wort erraten!', `Fürs Erraten gibt es 100 Punkte. Wer richtig verdächtigt hat, bekommt 50.${two ? ` Ein entkommener Spion bekommt 200${any ? ', minus 50 je geholtem Tipp' : ''}.` : ''}`],
    solved: ['Der Spion hat das Wort aufgelöst!', escaped],
    failed: ['Falsch aufgelöst!', `${two ? 'Die Spione gehen' : 'Der Spion geht'} leer aus. Alle anderen bekommen 100 Punkte.`],
    escaped: [two ? 'Die Spione sind entkommen!' : 'Der Spion ist entkommen!', escaped],
    gone: ['Runde abgebrochen', 'Es fehlen Mitspieler. Gleich geht es weiter.'],
  }[v.result];
}

// In der Auflösung: wie viele Tipps gesehen wurden und alle zum Nachlesen
function review(v) {
  if (!v.alleTipps?.length) return '';
  const seen = v.people.filter(p => p.spy && p.tipps != null)
    .map(p => `${p.me ? 'Du hast' : `${p.name} hat`} ${p.tipps} von ${v.alleTipps.length} Tipps gesehen.`);
  return html`<div class="spion-review"><p>${seen.join(' ')}</p>
    <ol aria-label="Alle Tipps zum Wort">${v.alleTipps.map(t => html`<li>${t}</li>`)}</ol></div>`;
}

function face(v) {
  if (v.role === 'spy') return v.mode === 'under'
    ? html`<small>Enttarnt</small><b>Du warst ${v.spyCount > 1 ? 'ein' : 'der'} Spion!</b><span>Dein Wort war „${v.own}“. Die anderen hatten ein ähnliches.</span>`
    : html`<small>Alarm</small><b>Du bist Spion!</b><span>${v.mates.length ? `Dein Mitspion: ${v.mates.join(', ')}. ` : ''}${v.canGuess ? 'Deine Tipps helfen dir beim Raten.' : 'Lass dir nichts anmerken und finde das Wort heraus.'}</span>`;
  return html`<small>Euer Wort</small><b>${v.word}</b><span>${v.mode === 'under'
    ? `Nicht alle haben dieses Wort. ${v.spyCount > 1 ? 'Zwei haben' : 'Einer hat'} ein ähnliches. Vielleicht du?`
    : `${v.spyCount > 1 ? 'Zwei von euch kennen' : 'Einer von euch kennt'} dieses Wort nicht.`}</span>`;
}
const FLAG = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z"/><circle cx="12" cy="12" r="3"/></svg>`;

const PAUSE = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>`;
const CHECK = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>`;

export function mount(el, v, send, ui) {
  small ??= matchMedia('(max-width:1100px)');
  if (v.deal !== dealt) { dealt = v.deal; open = solving = false; choice = null; suspects = new Set(); safe = new Set(); }
  if (v.phase === 'vote' && small.matches) open = false; // sonst verdeckt die Akte die Abstimmung
  // die Akte hat sich geändert, beim Raten liegen die Tipps gleich offen
  if ((v.mode === 'under' && v.role === 'spy') || v.canGuess) open = true;
  if (v.phase === 'vote') sound.ballot();
  put(ui.hud, html`<p class="hud-who"><small>Runde ${v.round} von ${v.rounds}</small><b>${{ talk: 'Besprechen', vote: 'Abstimmen', guess: 'Letzte Chance', reveal: 'Auflösung' }[v.phase]}</b></p>
    <p class="spion-theme"><small>Thema${v.spyCount > 1 ? ' · zwei Spione' : ''}</small><b>${v.cat}</b></p>
    ${v.canPause && html`<button type="button" class="spion-pause" id="pause" aria-label="Pause" title="Pause">${PAUSE}</button>`}`);

  const halt = $('#pause', ui.hud);
  if (halt) halt.onclick = () => send({ a: 'pause', r: last.round, on: !last.paused });
  const over = v.phase === 'reveal', folder = !over && v.role !== 'watch';
  // Die Hülle der Akte ist kein Knopf: auf der offenen Seite liegen eigene Knöpfe
  put(el, html`<div class="spion-game ${folder ? 'spion-has-file' : ''} ${v.canGuess ? 'spion-guessing' : ''} ${v.phase === 'vote' ? 'spion-voting' : ''}">
    ${v.note && v.phase === 'talk' && html`<p class="spion-note">${v.note}</p>`}
    ${over && html`<div class="spion-result ${v.result === 'escaped' || v.result === 'stolen' || v.result === 'solved' || v.result === 'half' ? 'spion-bad' : ''}" role="status">
      <div class="spion-verdict"><small>Das Wort war „${v.word}“${v.fake ? `, das ähnliche „${v.fake}“` : ''}. ${v.spyCount > 1 ? 'Die Spione waren' : 'Der Spion war'} <strong>${v.spy}</strong>.</small>
        <b>${results(v)[0]}</b><span>${v.guess ? `Geraten wurde „${v.guess}“. ` : ''}${results(v)[1]}</span></div>${review(v)}<div class="row spion-next" id="next"></div></div>`}
    ${folder && html`<div class="spion-file" id="file">
      <button type="button" class="spion-cover" aria-controls="page"><i>Streng geheim</i><b>Deine Akte</b><small>Antippen zum Öffnen</small></button>
      <div class="spion-page ${v.role === 'spy' ? 'spion-alarm' : ''}" id="page" tabindex="-1">
        <div class="spion-face">${face(v)}</div>
        <div class="spion-tips" id="tips" aria-live="polite"></div>
        ${v.liste && html`<div class="spion-solve" role="group" aria-label="Welches Wort ist es?"><p><strong>Welches Wort ist es?</strong> Nur ein Versuch. Falsch heißt verloren.</p>
          <div>${v.liste.map((w, i) => html`<button type="button" data-l="${i}">${w}</button>`)}</div></div>`}
        <div class="spion-foot">${v.liste && html`<button type="button" class="spion-go" data-k="solve">Wort auflösen</button>`}
          <button type="button" class="spion-close" data-k="close">Zudecken</button></div></div></div>`}
    <div class="spion-main">
      ${!over && html`<div class="spion-side" id="side"></div>`}
      ${v.canGuess && html`<div class="spion-options" role="group" aria-label="Welches Wort war es?">${v.options.map((w, i) => html`<button type="button" class="btn quiet" data-w="${i}">${w}</button>`)}</div>`}
      <div class="spion-seats" id="board"></div></div>
    <div class="spion-break" id="break" role="status" hidden></div></div>`);
  const rest = $('#break', el);
  rest.onclick = e => { if (e.target.closest('button')) send({ a: 'pause', r: last.round, on: false }); };

  const file = $('#file', el), side = $('#side', el), board = $('#board', el), choose = $('.spion-options', el), more = $('#next', el), tips = $('#tips', el);
  const cover = file && $('.spion-cover', file), page = file && $('.spion-page', file), close = file && $('.spion-close', file);
  const paint = () => {
    file.classList.toggle('spion-open', open);
    cover.setAttribute('aria-expanded', String(open));
    cover.inert = open;
    page.inert = !open;
    if (v.liste) {
      page.classList.toggle('spion-solving', solving);
      page.querySelectorAll('[data-l]').forEach(b => b.setAttribute('aria-pressed', String(v.liste[b.dataset.l] === choice)));
      const go = $('.spion-go', page);
      go.textContent = !solving ? 'Wort auflösen' : choice ? `„${choice}“ auflösen` : 'Wort antippen';
      go.disabled = solving && !choice;
      close.textContent = solving ? 'Zurück' : 'Zudecken';
    }
    // Auf kleinen Schirmen deckt die offene Akte alles ab, dann darf dahinter nichts den Fokus bekommen
    const hidden = open && !v.canGuess && small.matches;
    [side, choose, board].forEach(x => { if (x) x.inert = hidden; });
  };
  const flip = to => {
    const focused = file.contains(document.activeElement);
    open = to;
    if (open) sound.flip(); else sound.shut();
    paint();
    if (focused) (open ? close : cover).focus({ preventScroll: true });
  };
  if (file) {
    paint();
    small.onchange = paint;
    file.onclick = e => {
      const b = e.target.closest('button');
      if (b?.dataset.l) { choice = v.liste[b.dataset.l]; return paint(); } // ohne Ton, sonst hören es die anderen
      if (b?.dataset.k === 'solve') {
        if (solving && choice) send({ a: 'solve', r: last.round, g: choice });
        else { solving = true; paint(); }
        return;
      }
      if (solving && b?.dataset.k === 'close') { solving = false; choice = null; return paint(); }
      if (e.target.closest('.spion-solving')) return; // daneben getippt
      if (e.target.closest('[data-k="tipp"]')) {
        if (!last.tipps?.kann || Date.now() - bought < 800) return;
        bought = Date.now();
        send({ a: 'tipp', r: last.round, n: last.tipps.list.length }); // bewusst ohne Ton
      } else if (!e.target.closest('.spion-tips')) flip(!open); // Antippen der Tipps klappt nichts zu
    };
    file.onkeydown = e => {
      if (e.key === 'Escape' && open) { if (solving) { solving = false; choice = null; paint(); } else flip(false); }
      if (e.repeat && e.target.closest('[data-k="tipp"]')) e.preventDefault(); // gehaltene Taste kauft nur einmal
    };
  }
  let last = v;
  if (side) side.onclick = e => {
    const k = e.target.closest('button')?.dataset.k;
    if (k === 'ready') send({ a: 'ready', r: last.round });
    if (k === 'skip') send({ a: 'skip', r: last.round });
    if (k === 'pass') send({ a: 'pass', r: last.round, p: last.nowId });
  };
  if (more) more.onclick = e => {
    const k = e.target.closest('button')?.dataset.k;
    if (k) send({ a: k, r: last.round });
  };
  if (choose) choose.onclick = e => { const b = e.target.closest('[data-w]'); if (b) send({ a: 'guess', g: v.options[b.dataset.w] }); };
  board.onclick = e => {
    const b = e.target.closest('button');
    if (b?.dataset.p) send({ a: 'vote', p: b.dataset.p });
    // Auge und Haken schließen sich aus: wer sicher ist, ist nicht mehr verdächtig
    const id = b?.dataset.s ?? b?.dataset.t;
    if (id) {
      const [on, off] = b.dataset.s ? [suspects, safe] : [safe, suspects];
      if (!on.delete(id)) { on.add(id); off.delete(id); }
      sound.click();
      draw();
    }
  };

  const shown = new Map();
  // Nur neu schreiben, was sich geändert hat, und den Fokus behalten.
  // Gibt es den Knopf danach nicht mehr, geht der Fokus an den Ersatz.
  const fill = (box, markup, spare) => {
    const next = markup.s ?? markup;
    if (!box || shown.get(box) === next) return;
    shown.set(box, next);
    const focus = box.contains(document.activeElement) && document.activeElement.dataset.k;
    put(box, markup);
    if (focus) (box.querySelector(`[data-k="${focus}"]:not(:disabled)`) ?? spare)?.focus({ preventScroll: true });
  };
  const draw = () => {
    rest.hidden = !last.paused;
    [...rest.parentNode.children].forEach(x => { if (x !== rest) x.inert = !!last.paused; });
    halt?.classList.toggle('spion-halt', !!last.paused);
    if (halt) halt.disabled = !!last.paused && !last.canResume;
    fill(rest, last.paused ? html`<h2>Pause</h2><p>${last.paused} hat die Uhr angehalten.</p>
      ${last.canResume ? html`<button type="button" class="btn big" data-k="go">Weiterspielen</button>`
        : html`<p>Weiter geht es, wenn ${last.paused === last.leader ? last.leader : `${last.paused} oder ${last.leader}`} auf „Weiterspielen“ drückt.</p>`}` : '');
    const v = last, inside = v.role !== 'watch', mine = v.people.some(p => p.me && p.turn);
    const [title, line] = {
      talk: mine ? ['Du bist dran!', `Fragerunde ${v.lap} von ${v.laps}. Du hast 1 Minute für deine Frage oder deinen Hinweis.`]
        : v.now ? [`${v.now} ist dran`, `Fragerunde ${v.lap} von ${v.laps}. Jeder hat 1 Minute.`]
          : ['Freie Diskussion', 'Alle waren zweimal dran. Wer klang verdächtig?'],
      vote: [`Wer ist ${v.spyCount > 1 ? 'ein' : 'der'} Spion?`, `${v.voted} von ${v.of} haben abgestimmt.`],
      guess: v.canGuess ? ['Erwischt!', 'Tippe das richtige Wort an und rette dich.'] : [`${v.spy} ${v.people.filter(p => p.spy).length > 1 ? 'sind' : 'ist'} enttarnt`, 'Jetzt wird das Wort geraten.'],
      reveal: ['', ''],
    }[v.phase];
    // Die Karte merkt sich, welcher Tipp neu ist. Darum nur bei neuem Inhalt aufrufen.
    const stamp = JSON.stringify([v.tipps, v.gewinn]);
    if (tips && tips.dataset.stamp !== stamp) { tips.dataset.stamp = stamp; fill(tips, tippKarte(v), close); }
    if (choose) choose.hidden = !v.canGuess;
    side?.classList.toggle('spion-me', v.phase === 'talk' && mine);
    fill(side, html`<h2 role="status">${title}</h2><p>${inside || v.phase !== 'talk' ? line : v.watch ? 'Du schaust zu. Das Wort siehst du bei der Auflösung.' : 'In der nächsten Runde bist du dabei.'}</p>
      ${v.phase === 'talk' && inside && html`<div class="row">
        ${mine && html`<button type="button" class="btn" data-k="pass">Ich bin fertig</button>`}
        <button type="button" class="btn ${mine ? 'quiet' : ''}" data-k="ready" ${v.ready ? 'disabled' : ''}>${v.ready ? 'Du bist bereit' : 'Bereit zum Abstimmen'} (${v.count}/${v.need})</button>
        ${v.host && !mine && v.now && html`<button type="button" class="btn quiet" data-k="pass">Nächster</button>`}
        ${v.host && html`<button type="button" class="btn quiet" data-k="skip">Sofort abstimmen</button>`}</div>`}`);
    const end = v.round >= v.rounds ? 'Zum Ergebnis' : 'Weiter';
    fill(more, html`${inside && html`<button type="button" class="btn" data-k="weiter" ${v.ready ? 'disabled' : ''}>${v.ready ? 'Warten auf die anderen' : end} (${v.count}/${v.need})</button>`}
      ${v.host && html`<button type="button" class="btn quiet" data-k="skip">Für alle weiter</button>`}`);
    const canVote = v.phase === 'vote' && inside, canMark = inside && v.phase !== 'reveal';
    fill(board, html`${v.people.map(p => {
      const sus = suspects.has(p.id), sure = safe.has(p.id);
      const tags = [p.turn && ['dran', 'spion-now', '🎤'], p.ready && ['bereit', 'spion-ok', '✋'], p.spy && ['Spion', 'spion-red'], v.phase === 'vote' && p.done && ['gewählt', 'spion-ok', '🗳️']].filter(Boolean);
      return html`<div data-seat="${p.id}" class="spion-seat ${p.turn ? 'spion-turn' : ''} ${p.spy ? 'spion-caught' : ''} ${p.gone ? 'spion-gone' : ''} ${sus && !p.me ? 'spion-sus' : ''} ${sure && !p.me ? 'spion-sure' : ''} ${canMark && !p.me ? 'spion-can' : ''}">
        ${avatar(ui, p.id)}
        <div class="spion-who"><b>${p.name}${p.me ? ' (du)' : ''}</b>
          <p>${tags.map(([t, c, icon]) => html`<span class="spion-badge ${c}" title="${t}">${canMark && !p.me && icon && html`<i aria-hidden="true">${icon}</i>`}<span>${t}</span></span>`)}${p.said && html`<q>${p.said}</q>`}
            ${p.byIds && html`<strong>${p.byIds.length} ${p.byIds.length === 1 ? 'Stimme' : 'Stimmen'}</strong>`}</p></div>
        ${canMark && !p.me && html`<div class="spion-marks"><button type="button" class="spion-eye" data-k="s${p.id}" data-s="${p.id}" aria-pressed="${String(sus)}" aria-label="${p.name} verdächtig" title="${sus ? 'Verdacht zurücknehmen' : 'Verdächtig? Siehst nur du.'}">${FLAG}</button>
          <button type="button" class="spion-eye spion-check" data-k="t${p.id}" data-t="${p.id}" aria-pressed="${String(sure)}" aria-label="${p.name} sicher" title="${sure ? 'Haken wegnehmen' : 'Hältst du für sicher? Siehst nur du.'}">${CHECK}</button></div>`}
        ${p.byIds && p.byIds.length > 0 && html`<div class="spion-votes" aria-label="Verdächtigt von ${p.by.join(', ')}">${p.byIds.map((from, i) => html`<span style="animation-delay:${0.4 + i * 0.35}s" title="${p.by[i]}">${avatar(ui, from)}</span>`)}</div>`}
        ${canVote && !p.me && html`<button type="button" class="btn quiet spion-vote" data-k="v${p.id}" data-p="${p.id}" aria-pressed="${String(p.my)}">${p.my ? 'Gewählt' : 'Wählen'}</button>`}</div>`;
    })}`);
  };
  return { update(v) { last = v; draw(); } };
}
