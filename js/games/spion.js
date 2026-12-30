import { html, put, $, shuffle, pick, text, norm } from '../util.js';
import { SPY_WORDS } from './woerter.js';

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
  let round = 0, phase, cat, word, fake, spies, team, options, said, ready, votes, result, guesses, caught;

  function next() {
    team = shuffle(ctx.online());
    if (++round > s.rounds || team.length < 3) return ctx.finish();
    [cat, word, fake] = cards[(round - 1) % cards.length];
    spies = shuffle(team).slice(0, s.spies === 2 && team.length >= TWO_FROM ? 2 : 1);
    said = new Map(); ready = new Set(); options = []; votes = new Map(); result = null; guesses = new Map(); caught = [];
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
        starter: phase === 'talk' ? ctx.name(voters()[0]) : null, host: pid === ctx.hostId,
        ready: ready.has(pid), count: voters().filter(p => ready.has(p)).length, need: need(),
        people: team.map(p => ({
          id: p, name: ctx.name(p), said: said.get(p) ?? null,
          me: p === pid, my: votes.get(pid) === p, starts: phase === 'talk' && p === voters()[0],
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

// Überlebt den Neuaufbau zwischen den Zügen: welche Runde schon aufgedeckt wurde und ob die Karte zu ist
let dealt = null, covered = false;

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
  const theme = html`<small>Thema: ${v.cat}</small>`;
  if (v.role === 'spy') return v.mode === 'under'
    ? html`${theme}<b>Du warst der Spion!</b><span>Dein Wort war „${v.own}“. Die anderen hatten ein ähnliches.</span>`
    : html`${theme}<b>Du bist Spion!</b><span>${v.mates.length ? `Dein Mitspion: ${v.mates.join(', ')}. ` : ''}Lass dir nichts anmerken und finde das Wort heraus.</span>`;
  return html`${theme}<b>${v.word}</b><span>${v.mode === 'under'
    ? `Nicht alle haben dieses Wort. ${v.spyCount > 1 ? 'Zwei haben' : 'Einer hat'} ein ähnliches. Vielleicht du?`
    : `${v.spyCount > 1 ? 'Zwei von euch kennen' : 'Einer von euch kennt'} dieses Wort nicht.`}</span>`;
}

function mount(el, v, send, ui) {
  const flip = v.deal !== dealt;
  if (flip) { dealt = v.deal; covered = false; }
  const head = html`<p class="spion-head">Runde ${v.round} von ${v.rounds}${v.spyCount > 1 ? ', zwei Spione' : ''}</p>
    ${v.note && html`<p class="spion-note">${v.note}</p>`}`;
  const top = v.phase === 'reveal'
    ? html`<div class="spion-result ${v.result === 'escaped' || v.result === 'stolen' || v.result === 'half' ? 'spion-bad' : ''}" role="status">
        <small>Das Wort war „${v.word}“${v.fake ? `, das ähnliche „${v.fake}“` : ''}</small>
        <small>${v.spyCount > 1 ? 'Die Spione waren' : 'Der Spion war'} <strong>${v.spy}</strong></small>
        <b>${results(v)[0]}</b><span>${v.guess ? `Geraten wurde „${v.guess}“. ` : ''}${results(v)[1]}</span></div>`
    : v.role === 'watch'
      ? html`<div class="spion-result"><small>Thema: ${v.cat}</small><b>Du schaust zu</b><span>${v.watch ? 'Das Wort siehst du bei der Auflösung.' : 'In der nächsten Runde bist du dabei.'}</span></div>`
      : html`<div class="spion-deal">
          <div class="spion-card ${flip ? 'spion-flip' : ''} ${covered ? 'spion-covered' : ''}">
            <div class="spion-back" aria-hidden="${String(!covered)}"><b>Geheim</b><span>Zugedeckt</span></div>
            <div class="spion-front ${v.role === 'spy' ? 'spion-isspy' : ''}" aria-hidden="${String(covered)}">${face(v)}</div></div>
          <button type="button" class="btn quiet" id="cover" aria-pressed="${String(covered)}">${covered ? 'Karte aufdecken' : 'Karte zudecken'}</button></div>`;
  put(el, html`<div class="spion-game">${head}${top}
    ${v.phase === 'talk' && v.role !== 'watch' && html`<div class="row spion-go"><button type="button" class="btn big" id="ready"></button>${v.host && html`<button type="button" class="btn quiet" id="skip">Sofort abstimmen</button>`}</div>`}
    ${v.canGuess && html`<div class="spion-options" role="group" aria-label="Welches Wort war es?">${v.options.map((w, i) => html`<button type="button" class="btn quiet" data-w="${i}">${w}</button>`)}</div>`}
    <div id="board"></div></div>`);

  const cover = $('#cover', el);
  if (cover) cover.onclick = () => {
    covered = !covered;
    const card = $('.spion-card', el);
    card.classList.remove('spion-flip');
    card.classList.toggle('spion-covered', covered);
    $('.spion-back', el).setAttribute('aria-hidden', String(!covered));
    $('.spion-front', el).setAttribute('aria-hidden', String(covered));
    cover.setAttribute('aria-pressed', String(covered));
    cover.textContent = covered ? 'Karte aufdecken' : 'Karte zudecken';
  };
  const go = $('#ready', el), skip = $('#skip', el), choose = $('.spion-options', el);
  if (go) go.onclick = () => send({ a: 'ready', r: v.round });
  if (skip) skip.onclick = () => send({ a: 'skip', r: v.round });
  if (choose) choose.onclick = e => { const b = e.target.closest('[data-w]'); if (b) send({ a: 'guess', g: v.options[b.dataset.w] }); };
  const board = $('#board', el);
  board.onclick = e => { const b = e.target.closest('[data-p]'); if (b) send({ a: 'vote', p: b.dataset.p }); };

  let shown = '';
  return {
    update(v) {
      const status = {
        talk: `Redet miteinander! ${v.starter} fängt an.`,
        vote: `Wer ist ${v.spyCount > 1 ? 'ein' : 'der'} Spion? (${v.voted}/${v.of} Stimmen)`,
        guess: v.canGuess ? 'Erwischt! Tippe das richtige Wort an und rette dich' : `${v.spy} ist enttarnt. Jetzt wird geraten.`,
        reveal: 'So habt ihr abgestimmt',
      }[v.phase];
      const canVote = v.phase === 'vote' && v.role !== 'watch';
      if (go) {
        go.disabled = v.ready;
        go.textContent = `${v.ready ? 'Warte auf die anderen' : 'Bereit zum Abstimmen'} (${v.count}/${v.need})`;
      }
      const seat = p => html`<div data-seat="${p.id}" class="spion-seat ${p.starts ? 'spion-turn' : ''} ${p.spy ? 'spion-caught' : ''} ${p.gone ? 'spion-gone' : ''}">
        <div class="spion-bubbles">${p.said && html`<p>${p.said}</p>`}</div>
        ${avatar(ui, p.id)}
        <h3>${p.name}${p.me ? ' (du)' : ''}</h3>
        ${p.starts && html`<span class="spion-badge">fängt an</span>`}
        ${p.spy && html`<span class="spion-badge spion-red">Spion</span>`}
        ${v.phase === 'vote' && p.done && html`<span class="spion-badge spion-ok">hat gewählt</span>`}
        ${p.byIds && p.byIds.length > 0 && html`<div class="spion-votes" aria-label="Verdächtigt von ${p.by.join(', ')}">${p.byIds.map((from, i) => html`<span style="animation-delay:${0.4 + i * 0.35}s">${avatar(ui, from)}<small>${p.by[i]}</small></span>`)}</div>
          <b class="spion-num">${p.byIds.length} ${p.byIds.length === 1 ? 'Stimme' : 'Stimmen'}</b>`}
        ${canVote && !p.me && html`<button type="button" class="btn quiet" data-p="${p.id}" aria-pressed="${String(p.my)}">${p.my ? 'Dein Verdacht' : 'Verdächtigen'}</button>`}</div>`;
      const half = Math.ceil(v.people.length / 2);
      const markup = html`<div class="spion-room">
        <div class="spion-seats">${v.people.slice(0, half).map(seat)}</div>
        <div class="spion-table"><h2 role="status">${status}</h2></div>
        <div class="spion-seats">${v.people.slice(half).map(seat)}</div></div>`;
      if (markup.s === shown) return;
      shown = markup.s;
      const focus = board.contains(document.activeElement) && document.activeElement.dataset.p;
      put(board, markup);
      if (focus) board.querySelector(`[data-p="${focus}"]`)?.focus({ preventScroll: true });
    },
  };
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
  create, mount,
};
