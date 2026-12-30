import { html, put, $, shuffle, pick, text, norm } from '../util.js';
import { SPY_WORDS } from './woerter.js';
import { sound } from '../sauger/ton.js';

const OWN = 'Eure Wörter';   // neutrales Thema für eigene Wörter
const VOTE_MS = 60000, GUESS_MS = 30000, REVEAL_MS = 14000, GONE_MS = 6000;
const OPTIONS = 12;          // so viele Wörter stehen einem erwischten Spion zur Auswahl
const TWO_FROM = 6;          // ab so vielen Spielern gibt es zwei Spione

// "Cola/Pepsi, Zelt" -> Wörter ['Cola','Pepsi','Zelt'], Paare [['Cola','Pepsi']]
function ownWords(input) {
  const seen = new Set(), words = [], pairs = [];
  for (const entry of String(input ?? '').split(',')) {
    const parts = entry.split('/').map(w => text(w, 24)).filter(w => norm(w));
    for (const w of parts) if (!seen.has(norm(w))) { seen.add(norm(w)); words.push(w); }
    if (parts.length > 1 && norm(parts[0]) !== norm(parts[1])) pairs.push([parts[0], parts[1]]);
  }
  return { words, pairs };
}

// Was aus den Einstellungen wirklich gilt. Unpassende Kombinationen fallen auf die eingebauten Wörter zurück.
function deck(s) {
  const under = !!s.mode, { words, pairs } = ownWords(s.words);
  const wanted = !!text(s.words, 200);
  let note = null, cards = null;
  if (wanted && under) {
    if (pairs.length) cards = shuffle(pairs).map(p => { const [a, b] = shuffle(p); return [OWN, a, b]; });
    else note = 'Für „Ähnliches Wort“ brauchen eigene Wörter Paare wie Cola/Pepsi. Es gelten die eingebauten Wörter.';
  } else if (wanted) {
    if (words.length >= 3) cards = shuffle(words).map(w => [OWN, w, null]);
    else note = 'Zu wenige eigene Wörter (mindestens 3). Es gelten die eingebauten Wörter.';
  }
  // Nicht aufzählbar, damit es nie unter die eingebauten Themen gerät. Testspieler raten daraus.
  if (cards) Object.defineProperty(SPY_WORDS, OWN, { value: words, configurable: true, writable: true });
  else cards = shuffle(Object.entries(SPY_WORDS).flatMap(([cat, list]) => list.map(w => [cat, w, under ? pick(list.filter(o => o !== w)) : null])));
  return { cards, note };
}

function create(ctx, s) {
  const under = !!s.mode, { cards, note } = deck(s), id = Math.random().toString(36).slice(2, 7);
  let round = 0, phase, cat, word, fake, spies, team, options, said, ready, votes, result, guesses, caught, turn;

  function next() {
    team = shuffle(ctx.online());
    if (++round > s.rounds || team.length < 3) return ctx.finish();
    [cat, word, fake] = cards[(round - 1) % cards.length];
    spies = shuffle(team).slice(0, s.spies === 2 && team.length >= TWO_FROM ? 2 : 1);
    said = new Map(); ready = new Set(); options = []; votes = new Map(); result = null; guesses = new Map(); caught = []; turn = 0;
    // Besprochen wird über Discord. Hier laufen nur die Karte und die Uhr.
    phase = 'talk';
    ctx.phase(s.talk * 60000, ballot);
  }
  function ballot() { phase = 'vote'; ctx.phase(VOTE_MS, count); }
  const isSpy = pid => spies.includes(pid);
  const voters = () => team.filter(p => ctx.online().includes(p));
  // Mehr als die Hälfte will abstimmen: dann muss niemand die Uhr abwarten
  const need = () => Math.floor(voters().length / 2) + 1;
  const enough = () => voters().filter(p => ready.has(p)).length >= need();
  // Wer gibt gerade seinen Hinweis? Danach (null) wird frei geredet. Die Uhr läuft unabhängig davon.
  const current = () => {
    while (turn < team.length && !ctx.online().includes(team[turn])) turn++;
    return team[turn] ?? null;
  };
  const waiting = () => caught.filter(p => ctx.online().includes(p) && !guesses.has(p));
  // Geschnappt ist ein Spion nur, wenn er eindeutig unter den meistverdächtigten ist
  // (bei einem Spion: allein vorne, bei zwei: unter den ersten zwei). Gleichstand an der Grenze: entkommen.
  function count() {
    const tally = {};
    votes.forEach(to => { tally[to] = (tally[to] || 0) + 1; });
    caught = spies.filter(p => tally[p] && Object.values(tally).filter(n => n >= tally[p]).length <= spies.length);
    if (!caught.length) return end('escaped');
    // Zum Antippen, damit niemand schreiben muss. Das eigene ähnliche Wort kann es nicht sein.
    options = shuffle([word, ...shuffle(SPY_WORDS[cat].filter(w => w !== word && w !== fake)).slice(0, OPTIONS - 1)]);
    if (options.length < 3) return end(outcome());
    phase = 'guess';
    if (!waiting().length) return end(outcome());
    ctx.phase(GUESS_MS, () => end(outcome()));
  }
  const outcome = () => caught.length === spies.length ? 'caught' : 'half';
  function end(r, thief) {
    result = r;
    phase = 'reveal';
    spies.filter(p => !caught.includes(p)).forEach(p => ctx.score(p, 200));
    if (r === 'stolen') {
      ctx.score(thief, 100);
      votes.forEach((to, from) => { if (caught.includes(to) && !isSpy(from)) ctx.score(from, 50); });
    } else if (caught.length) {
      const bonus = 100 * caught.length / spies.length;
      team.forEach(p => { if (!isSpy(p)) ctx.score(p, bonus); });
    }
    ctx.phase(REVEAL_MS, next);
  }

  next();
  return {
    act(pid, m) {
      if (!ctx.online().includes(pid)) return;
      if (phase === 'talk' && m.r === round && team.includes(pid)) {
        // Sprechblasen nutzen nur die Testspieler, denn die können nicht reden
        if (m.a === 'say' && !said.has(pid)) said.set(pid, text(m.h, 30));
        if ((m.a === 'say' && pid === current()) || (m.a === 'pass' && m.p && m.p === current() && (pid === m.p || pid === ctx.hostId))) turn++;
        if (m.a === 'ready') ready.add(pid);
        if (enough() || (m.a === 'skip' && pid === ctx.hostId)) ballot();
      } else if (phase === 'vote' && m.a === 'vote' && team.includes(pid) && team.includes(m.p) && m.p !== pid) {
        votes.set(pid, m.p);
        if (voters().every(p => votes.has(p))) count();
      } else if (phase === 'guess' && m.a === 'guess' && caught.includes(pid) && !guesses.has(pid)) {
        if (!options.includes(m.g)) return;
        guesses.set(pid, m.g);
        if (m.g === word) end('stolen', pid);
        else if (!waiting().length) end(outcome());
      }
      ctx.update();
    },
    changed() {
      if (phase === 'reveal') return;
      if (phase === 'guess') { if (!waiting().length) end(outcome()); return; }
      const on = ctx.online();
      if (!spies.some(p => on.includes(p)) || voters().length < 3) { result = 'gone'; phase = 'reveal'; ctx.phase(GONE_MS, next); }
      else if (phase === 'talk' && enough()) ballot();
      else if (phase === 'vote' && voters().every(p => votes.has(p))) count();
    },
    view(pid) {
      const watch = !ctx.online().includes(pid), inside = team.includes(pid), over = phase === 'reveal';
      // Im ähnlichen-Wort-Modus erfährt ein Spion erst, dass er einer ist, wenn er geschnappt wurde
      const knows = inside && isSpy(pid) && (!under || over || caught.includes(pid));
      const role = !inside ? 'watch' : knows ? 'spy' : 'crew';
      const exposed = over ? spies : phase === 'guess' ? caught : [];
      return {
        key: id + round + phase + (watch ? 'z' : ''),
        deal: id + round, phase, round, rounds: s.rounds, cat, watch, role, note,
        mode: under ? 'under' : 'classic', spyCount: spies.length,
        word: over ? word : !inside ? null : role === 'crew' ? (isSpy(pid) ? fake : word) : null,
        own: inside && isSpy(pid) && under && (over || caught.includes(pid)) ? fake : null,
        fake: over && under ? fake : null,
        mates: knows && !under && !over ? spies.filter(p => p !== pid).map(ctx.name) : [],
        now: phase === 'talk' && current() ? ctx.name(current()) : null, nowId: phase === 'talk' ? current() : null, host: pid === ctx.hostId,
        ready: ready.has(pid), count: voters().filter(p => ready.has(p)).length, need: need(),
        people: team.map(p => ({
          id: p, name: ctx.name(p), said: said.get(p) ?? null,
          me: p === pid, my: votes.get(pid) === p, turn: phase === 'talk' && p === current(), ready: phase === 'talk' && ready.has(p),
          done: votes.has(p), gone: !ctx.online().includes(p), spy: exposed.includes(p),
          by: over ? [...votes].filter(([, to]) => to === p).map(([from]) => ctx.name(from)) : null,
          byIds: over ? [...votes].filter(([, to]) => to === p).map(([from]) => from) : null,
        })),
        voted: voters().filter(p => votes.has(p)).length, of: voters().length,
        spy: exposed.length ? exposed.map(ctx.name).join(' und ') : null,
        canGuess: phase === 'guess' && waiting().includes(pid),
        options: phase === 'guess' && waiting().includes(pid) ? options : null,
        result, guess: over && guesses.size ? [...guesses.values()].join('“ und „') : null,
      };
    },
  };
}

const avatar = (ui, id) => html`<span class="spion-av">${ui?.fig(id)}</span>`;

// Überlebt den Neuaufbau zwischen den Phasen: ob die Akte offen ist und wen ich verdächtige.
// Der Verdacht bleibt in diesem Browser und wird nie verschickt.
let dealt = null, open = false, suspects = new Set();

function results(v) {
  const two = v.spyCount > 1;
  return {
    caught: [two ? 'Beide Spione geschnappt!' : 'Spion geschnappt!', 'Alle anderen bekommen 100 Punkte.'],
    half: ['Einer geschnappt, einer entkommen!', 'Der entkommene Spion bekommt 200 Punkte, alle Nicht-Spione 50.'],
    stolen: ['Erwischt, aber das Wort erraten!', `Fürs Erraten gibt es 100 Punkte. Wer richtig verdächtigt hat, bekommt 50.${two ? ' Ein entkommener Spion bekommt 200.' : ''}`],
    escaped: [two ? 'Die Spione sind entkommen!' : 'Der Spion ist entkommen!', 'Dafür gibt es 200 Punkte.'],
    gone: ['Runde abgebrochen', 'Es fehlen Mitspieler. Gleich geht es weiter.'],
  }[v.result];
}

function face(v) {
  if (v.role === 'spy') return v.mode === 'under'
    ? html`<small>Enttarnt</small><b>Du warst der Spion!</b><span>Dein Wort war „${v.own}“. Die anderen hatten ein ähnliches.</span>`
    : html`<small>Alarm</small><b>Du bist Spion!</b><span>${v.mates.length ? `Dein Mitspion: ${v.mates.join(', ')}. ` : ''}Lass dir nichts anmerken und finde das Wort heraus.</span>`;
  return html`<small>Euer Wort</small><b>${v.word}</b><span>${v.mode === 'under'
    ? `Nicht alle haben dieses Wort. ${v.spyCount > 1 ? 'Zwei haben' : 'Einer hat'} ein ähnliches. Vielleicht du?`
    : `${v.spyCount > 1 ? 'Zwei von euch kennen' : 'Einer von euch kennt'} dieses Wort nicht.`}</span>`;
}
const FLAG = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z"/><circle cx="12" cy="12" r="3"/></svg>`;

function mount(el, v, send, ui) {
  if (v.deal !== dealt) { dealt = v.deal; open = false; suspects = new Set(); }
  if (v.mode === 'under' && v.role === 'spy') open = true; // die Akte hat sich geändert
  if (v.phase === 'vote') sound.ballot();
  put(ui.hud, html`<p class="hud-who"><small>Runde ${v.round} von ${v.rounds}</small><b>${{ talk: 'Besprechen', vote: 'Abstimmen', guess: 'Letzte Chance', reveal: 'Auflösung' }[v.phase]}</b></p>
    <p class="spion-theme"><small>Thema${v.spyCount > 1 ? ' · zwei Spione' : ''}</small><b>${v.cat}</b></p>`);
  const top = v.phase === 'reveal'
    ? html`<div class="spion-result ${v.result === 'escaped' || v.result === 'stolen' || v.result === 'half' ? 'spion-bad' : ''}" role="status">
        <small>Das Wort war „${v.word}“${v.fake ? `, das ähnliche „${v.fake}“` : ''}. ${v.spyCount > 1 ? 'Die Spione waren' : 'Der Spion war'} <strong>${v.spy}</strong>.</small>
        <b>${results(v)[0]}</b><span>${v.guess ? `Geraten wurde „${v.guess}“. ` : ''}${results(v)[1]}</span></div>`
    : html`${v.role === 'watch' ? '' : html`<button type="button" id="file" class="spion-file">
          <span class="spion-cover"><i>Streng geheim</i><b>Deine Akte</b><small>Antippen zum Öffnen</small></span>
          <span class="spion-page ${v.role === 'spy' ? 'spion-alarm' : ''}">${face(v)}<em>Antippen zum Zudecken</em></span></button>`}
        <div class="spion-side" id="side"></div>`;
  put(el, html`<div class="spion-game">${v.note && v.phase === 'talk' && html`<p class="spion-note">${v.note}</p>`}<div class="spion-top">${top}</div>
    ${v.canGuess && html`<div class="spion-options" role="group" aria-label="Welches Wort war es?">${v.options.map((w, i) => html`<button type="button" class="btn quiet" data-w="${i}">${w}</button>`)}</div>`}
    <div class="spion-seats" id="board"></div></div>`);

  const file = $('#file', el), side = $('#side', el), board = $('#board', el), choose = $('.spion-options', el);
  const paint = () => {
    file.classList.toggle('spion-open', open);
    file.setAttribute('aria-expanded', String(open));
    $('.spion-cover', file).setAttribute('aria-hidden', String(open));
    $('.spion-page', file).setAttribute('aria-hidden', String(!open));
  };
  if (file) {
    paint();
    file.onclick = () => { open = !open; if (open) sound.flip(); else sound.shut(); paint(); };
  }
  let last = v;
  if (side) side.onclick = e => {
    const k = e.target.closest('button')?.dataset.k;
    if (k === 'ready') send({ a: 'ready', r: last.round });
    if (k === 'skip') send({ a: 'skip', r: last.round });
    if (k === 'pass') send({ a: 'pass', r: last.round, p: last.nowId });
  };
  if (choose) choose.onclick = e => { const b = e.target.closest('[data-w]'); if (b) send({ a: 'guess', g: v.options[b.dataset.w] }); };
  board.onclick = e => {
    const b = e.target.closest('button');
    if (b?.dataset.p) send({ a: 'vote', p: b.dataset.p });
    if (b?.dataset.s) {
      if (!suspects.delete(b.dataset.s)) suspects.add(b.dataset.s);
      sound.click();
      draw();
    }
  };

  const shown = new Map();
  // Nur neu schreiben, was sich geändert hat, und den Fokus behalten
  const fill = (box, markup) => {
    if (!box || shown.get(box) === markup.s) return;
    shown.set(box, markup.s);
    const focus = box.contains(document.activeElement) && document.activeElement.dataset.k;
    put(box, markup);
    if (focus) box.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
  };
  const draw = () => {
    const v = last, inside = v.role !== 'watch', mine = v.people.some(p => p.me && p.turn);
    const [title, line] = {
      talk: mine ? ['Du bist dran!', 'Gib über Discord einen Hinweis zum Wort, aber verrate nicht zu viel.']
        : v.now ? [`${v.now} ist dran`, 'Hört auf den Hinweis. Ihr redet über Discord.']
          : ['Freie Diskussion', 'Alle Hinweise sind raus. Wer klang verdächtig?'],
      vote: [`Wer ist ${v.spyCount > 1 ? 'ein' : 'der'} Spion?`, `${v.voted} von ${v.of} haben abgestimmt.`],
      guess: v.canGuess ? ['Erwischt!', 'Tippe das richtige Wort an und rette dich.'] : [`${v.spy} ist enttarnt`, 'Jetzt wird das Wort geraten.'],
      reveal: ['', ''],
    }[v.phase];
    fill(side, html`<h2 role="status">${title}</h2><p>${inside || v.phase !== 'talk' ? line : v.watch ? 'Du schaust zu. Das Wort siehst du bei der Auflösung.' : 'In der nächsten Runde bist du dabei.'}</p>
      ${v.phase === 'talk' && inside && html`<div class="row">
        ${mine && html`<button type="button" class="btn" data-k="pass">Hinweis gegeben</button>`}
        <button type="button" class="btn ${mine ? 'quiet' : ''}" data-k="ready" ${v.ready ? 'disabled' : ''}>${v.ready ? 'Du bist bereit' : 'Bereit zum Abstimmen'} (${v.count}/${v.need})</button>
        ${v.host && !mine && v.now && html`<button type="button" class="btn quiet" data-k="pass">Nächster</button>`}
        ${v.host && html`<button type="button" class="btn quiet" data-k="skip">Sofort abstimmen</button>`}</div>`}`);
    const canVote = v.phase === 'vote' && inside, canMark = inside && v.phase !== 'reveal';
    fill(board, html`${v.people.map(p => {
      const sus = suspects.has(p.id);
      const tags = [p.turn && ['dran', 'spion-now'], p.ready && ['bereit', 'spion-ok'], p.spy && ['Spion', 'spion-red'], v.phase === 'vote' && p.done && ['hat gewählt', 'spion-ok']].filter(Boolean);
      return html`<div data-seat="${p.id}" class="spion-seat ${p.turn ? 'spion-turn' : ''} ${p.spy ? 'spion-caught' : ''} ${p.gone ? 'spion-gone' : ''} ${sus && !p.me ? 'spion-sus' : ''}">
        ${avatar(ui, p.id)}
        <div class="spion-who"><b>${p.name}${p.me ? ' (du)' : ''}</b>
          <p>${tags.map(([t, c]) => html`<span class="spion-badge ${c}">${t}</span>`)}${p.said && html`<q>${p.said}</q>`}
            ${p.byIds && html`<strong>${p.byIds.length} ${p.byIds.length === 1 ? 'Stimme' : 'Stimmen'}</strong>`}</p></div>
        ${canMark && !p.me && html`<button type="button" class="spion-eye" data-k="s${p.id}" data-s="${p.id}" aria-pressed="${String(sus)}" aria-label="${p.name} verdächtig" title="${sus ? 'Verdacht zurücknehmen' : 'Verdächtig? Siehst nur du.'}">${FLAG}</button>`}
        ${p.byIds && p.byIds.length > 0 && html`<div class="spion-votes" aria-label="Verdächtigt von ${p.by.join(', ')}">${p.byIds.map((from, i) => html`<span style="animation-delay:${0.4 + i * 0.35}s" title="${p.by[i]}">${avatar(ui, from)}</span>`)}</div>`}
        ${canVote && !p.me && html`<button type="button" class="btn quiet spion-vote" data-k="v${p.id}" data-p="${p.id}" aria-pressed="${String(p.my)}">${p.my ? 'Deine Stimme' : 'Abstimmen'}</button>`}</div>`;
    })}`);
  };
  return { update(v) { last = v; draw(); } };
}

export default {
  id: 'spion', name: 'Der Spion', group: 'klassiker', color: 3, min: 3,
  desc: 'Alle kennen das Wort, nur einer blufft.',
  how: 'Redet über Discord: Reihum gibt jeder einen Hinweis zum geheimen Wort, dann wird diskutiert. Der Spion kennt nur das Thema. Ist die Zeit um, stimmt ihr hier ab, wer es ist. Bei „Ähnliches Wort“ weiß der Spion selbst nicht, dass er einer ist.',
  steps: [['rede', 'Hinweise', 'Reihum über Discord'], ['uhr', 'Diskutieren', 'Bis die Zeit um ist'], ['wahl', 'Abstimmen', 'Wer ist der Spion?']],
  settings: [
    { key: 'rounds', label: 'Runden', options: [[3, '3'], [5, '5'], [8, '8']], def: 3 },
    { key: 'talk', label: 'Zeit zum Reden', options: [[1, '1 Min.'], [2, '2 Min.'], [3, '3 Min.'], [5, '5 Min.']], def: 3 },
    { key: 'mode', label: 'Der Spion bekommt', options: [[0, 'Nur das Thema'], [1, 'Ähnliches Wort']], def: 0 },
    { key: 'spies', label: 'Spione', options: [[1, 'Einer'], [2, `Zwei (ab ${TWO_FROM})`]], def: 1 },
    { key: 'words', label: 'Eigene Wörter (mit Komma, Paare wie Cola/Pepsi)', text: true, secret: true, def: '' },
  ],
  fit: true,
  hurry: v => v.phase === 'talk' || v.phase === 'vote',
  marks: v => Object.fromEntries(v.people.map(p => [p.id, p.spy ? ['Spion', 'spy'] : p.ready ? ['bereit', p.turn ? 'got turn' : 'got'] : p.turn ? ['dran', 'turn'] : v.phase === 'vote' && p.done ? ['gewählt', 'got'] : null])),
  create, mount,
};
