import { html, put, $, shuffle, pick, text, norm, distance } from '../util.js';
import { SPY_WORDS } from './woerter.js';

function create(ctx, s) {
  const pool = shuffle(Object.entries(SPY_WORDS).flatMap(([cat, words]) => words.map(w => [cat, w])));
  let round = 0, phase, cat, word, spy, team, order, at, hints, votes, result, guess;

  function next() {
    if (++round > s.rounds) return ctx.finish();
    [cat, word] = pool[round % pool.length];
    team = shuffle(ctx.online());
    spy = pick(team);
    order = Array.from({ length: s.laps }, () => team).flat();
    at = -1; hints = []; votes = new Map(); result = null; guess = null;
    phase = 'hint';
    turn();
  }
  function turn() {
    do { at++; } while (at < order.length && !ctx.isOnline(order[at]));
    if (at >= order.length) { phase = 'vote'; ctx.phase(60000, count); return; }
    ctx.phase(45000, () => { hints.push({ id: order[at], text: null }); turn(); });
  }
  const voters = () => team.filter(ctx.isOnline);
  function count() {
    const tally = {};
    votes.forEach(id => { tally[id] = (tally[id] || 0) + 1; });
    const top = Math.max(0, ...Object.values(tally));
    const most = Object.keys(tally).filter(id => tally[id] === top);
    if (most.length === 1 && most[0] === spy) { phase = 'guess'; ctx.phase(30000, () => end('caught')); } else end('escaped');
  }
  function end(r) {
    result = r;
    phase = 'reveal';
    if (r === 'caught') team.forEach(id => { if (id !== spy) ctx.score(id, 100); });
    if (r === 'stolen') { ctx.score(spy, 100); votes.forEach((to, id) => { if (to === spy && id !== spy) ctx.score(id, 50); }); }
    if (r === 'escaped') ctx.score(spy, 200);
    ctx.phase(14000, next);
  }

  next();
  return {
    act(pid, m) {
      if (phase === 'hint' && m.a === 'hint' && pid === order[at] && m.at === at) {
        const h = text(m.h, 30);
        if (!h) return;
        if (pid !== spy && norm(h).includes(norm(word))) return ctx.to(pid, { k: 'toast', text: 'Das Wort selbst darfst du nicht verraten.' });
        hints.push({ id: pid, text: h });
        turn();
      } else if (phase === 'vote' && m.a === 'vote' && team.includes(pid) && team.includes(m.p) && m.p !== pid) {
        votes.set(pid, m.p);
        if (voters().every(id => votes.has(id))) count();
      } else if (phase === 'guess' && m.a === 'guess' && pid === spy) {
        guess = text(m.g, 40);
        if (!guess) return;
        const a = norm(guess), b = norm(word);
        end(a === b || (b.length > 4 && distance(a, b) === 1) ? 'stolen' : 'caught');
      }
      ctx.update();
    },
    changed() {
      if (phase === 'reveal') return;
      if (!ctx.isOnline(spy) || voters().length < 3) { result = 'gone'; phase = 'reveal'; ctx.phase(6000, next); }
      else if (phase === 'hint' && !ctx.isOnline(order[at])) turn();
      else if (phase === 'vote' && voters().every(id => votes.has(id))) count();
    },
    view(pid) {
      const inside = team.includes(pid), over = phase === 'reveal';
      return {
        key: round + phase + (phase === 'hint' && pid === order[at] ? 'me' + at : ''), phase, round, rounds: s.rounds, cat, at,
        role: !inside ? 'watch' : pid === spy ? 'spy' : 'crew',
        word: over || (inside && pid !== spy) ? word : null,
        now: phase === 'hint' ? ctx.name(order[at]) : null, myTurn: phase === 'hint' && pid === order[at],
        people: team.map(id => ({ id, name: ctx.name(id), hints: hints.filter(h => h.id === id).map(h => h.text ?? '(nichts gesagt)'),
          me: id === pid, my: votes.get(pid) === id, turn: phase === 'hint' && id === order[at],
          by: over ? [...votes].filter(([, to]) => to === id).map(([from]) => ctx.name(from)) : null })),
        voted: votes.size, of: voters().length,
        spy: over || phase === 'guess' ? ctx.name(spy) : null, result, guess: over ? guess : null,
      };
    },
  };
}

function mount(el, v, send) {
  const card = v.role === 'spy' ? html`<div class="secret spy"><small>Thema: ${v.cat}</small><b>Du bist der Spion!</b><span>Lass dir nichts anmerken und finde das Wort heraus.</span></div>`
    : v.role === 'crew' ? html`<div class="secret"><small>Thema: ${v.cat}</small><b>${v.word}</b><span>Einer von euch kennt dieses Wort nicht.</span></div>`
    : html`<div class="secret"><small>Thema: ${v.cat}</small><b>Du schaust zu</b><span>In der nächsten Runde bist du dabei.</span></div>`;
  const results = {
    caught: ['Spion geschnappt!', 'Alle anderen bekommen 100 Punkte.'],
    stolen: ['Erwischt, aber das Wort erraten!', 'Der Spion bekommt 100 Punkte. Wer ihn richtig verdächtigt hat, bekommt 50.'],
    escaped: ['Der Spion ist entkommen!', 'Dafür gibt es 200 Punkte.'],
    gone: ['Runde abgebrochen', 'Es fehlen Mitspieler. Gleich geht es weiter.'],
  };
  put(el, html`<div class="spygame"><p>Runde ${v.round} von ${v.rounds}</p>
    ${v.phase === 'reveal' ? html`<div class="secret ${v.result === 'escaped' || v.result === 'stolen' ? 'spy' : ''}"><small>Das Wort war „${v.word}“, der Spion war ${v.spy}</small><b>${results[v.result][0]}</b><span>${v.guess ? `Geraten wurde „${v.guess}“. ` : ''}${results[v.result][1]}</span></div>` : card}
    <h2 id="todo"></h2>
    ${v.myTurn && html`<form id="hf" class="inline"><input id="hint" maxlength="30" autocomplete="off" placeholder="Ein Wort als Hinweis" aria-label="Dein Hinweis"><button class="btn">Sagen</button></form>`}
    ${v.phase === 'guess' && v.role === 'spy' && html`<form id="wf" class="inline"><input id="wg" maxlength="40" autocomplete="off" placeholder="Welches Wort war es?" aria-label="Dein Tipp"><button class="btn">Raten</button></form>`}
    <div id="people" class="people"></div></div>`);
  const hf = $('#hf', el), wf = $('#wf', el);
  if (hf) { hf.onsubmit = e => { e.preventDefault(); send({ a: 'hint', at: v.at, h: $('#hint', el).value }); }; $('#hint', el).focus(); }
  if (wf) { wf.onsubmit = e => { e.preventDefault(); send({ a: 'guess', g: $('#wg', el).value }); }; $('#wg', el).focus(); }
  $('#people', el).onclick = e => { const b = e.target.closest('[data-p]'); if (b) send({ a: 'vote', p: b.dataset.p }); };
  return {
    update(v) {
      $('#todo', el).textContent = {
        hint: v.myTurn ? 'Du bist dran: Gib einen Hinweis' : `${v.now} überlegt sich einen Hinweis`,
        vote: `Wer ist der Spion? (${v.voted}/${v.of} Stimmen)`,
        guess: v.role === 'spy' ? 'Erwischt! Rate das Wort und rette dich' : `${v.spy} ist der Spion und darf noch das Wort raten`,
        reveal: 'So habt ihr abgestimmt',
      }[v.phase];
      const canVote = v.phase === 'vote' && v.role !== 'watch';
      put($('#people', el), html`${v.people.map(p => html`<div class="person ${p.turn ? 'turn' : ''} ${v.spy === p.name ? 'isspy' : ''}">
        <h3>${p.name}${p.me ? ' (du)' : ''}</h3>${p.hints.map(h => html`<p>${h}</p>`)}
        ${p.by && p.by.length > 0 && html`<small>Verdächtigt von ${p.by.join(', ')}</small>`}
        ${canVote && !p.me && html`<button class="btn quiet" data-p="${p.id}" aria-pressed="${String(p.my)}">${p.my ? 'Dein Verdacht' : 'Verdächtigen'}</button>`}</div>`)}`);
    },
  };
}

export default {
  id: 'spion', name: 'Der Spion', color: 3, min: 3,
  desc: 'Alle kennen das Wort, nur einer blufft.',
  how: 'Reihum gibt jeder einen Hinweis zum geheimen Wort. Der Spion kennt nur das Thema. Danach stimmt ihr ab, wer es ist. Im Sprachkanal macht das Verdächtigen am meisten Spaß.',
  settings: [
    { key: 'rounds', label: 'Runden', options: [[3, '3'], [5, '5'], [8, '8']], def: 3 },
    { key: 'laps', label: 'Hinweise pro Spieler', options: [[1, '1'], [2, '2'], [3, '3']], def: 2 },
  ],
  create, mount,
};
