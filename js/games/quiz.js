import { html, put, $, shuffle } from '../util.js';
import { QUESTIONS } from './fragen.js';

function create(ctx, s) {
  const list = shuffle(QUESTIONS).slice(0, s.count);
  let n = -1, phase, q, options, right, picks;

  function next() {
    if (++n >= list.length) return ctx.finish();
    q = list[n];
    options = shuffle(q.slice(1));
    right = options.indexOf(q[1]);
    picks = new Map();
    phase = 'ask';
    ctx.phase(s.time * 1000, solve);
  }
  function solve() {
    phase = 'solve';
    picks.forEach((p, id) => { if (p.i === right) ctx.score(id, p.pts); });
    ctx.phase(6000, next);
  }
  const all = () => ctx.online().every(id => picks.has(id));

  next();
  return {
    act(pid, m) {
      if (phase !== 'ask' || m.a !== 'pick' || m.n !== n || picks.has(pid) || ![0, 1, 2, 3].includes(m.i)) return;
      picks.set(pid, { i: m.i, pts: 50 + Math.round(50 * ctx.left() / (s.time * 1000)) });
      if (all()) solve();
      ctx.update();
    },
    changed() { if (phase === 'ask' && all()) solve(); },
    view(pid) {
      const mine = picks.get(pid), open = phase === 'solve';
      return {
        key: 'q' + n, n, of: list.length, q: q[0], options, phase, mine: mine?.i ?? null,
        right: open ? right : null, pts: open && mine?.i === right ? mine.pts : 0,
        done: ctx.online().filter(id => picks.has(id)).length, all: ctx.online().length,
        who: open ? options.map((_, i) => [...picks].filter(([, p]) => p.i === i).map(([id]) => ctx.name(id))) : null,
      };
    },
  };
}

function mount(el, v, send) {
  put(el, html`<div class="quiz"><p>Frage ${v.n + 1} von ${v.of}</p><h2>${v.q}</h2><div class="options">
    ${v.options.map((o, i) => html`<button class="opt o${i}" data-i="${i}"><b>${o}</b><small></small></button>`)}</div><p id="qs" aria-live="polite"></p></div>`);
  el.onclick = e => { const b = e.target.closest('[data-i]'); if (b) send({ a: 'pick', n: v.n, i: +b.dataset.i }); };
  return {
    update(v) {
      const open = v.phase === 'solve';
      el.querySelectorAll('.opt').forEach((b, i) => {
        b.disabled = open || v.mine != null;
        b.classList.toggle('mine', v.mine === i);
        b.classList.toggle('right', open && v.right === i);
        b.classList.toggle('dim', open ? v.right !== i : v.mine != null && v.mine !== i);
        $('small', b).textContent = v.who ? v.who[i].join(', ') : '';
      });
      $('#qs', el).textContent = !open ? `${v.done} von ${v.all} haben geantwortet`
        : v.pts ? `Richtig! +${v.pts} Punkte` : v.mine == null ? 'Zeit ist um.' : 'Leider falsch.';
    },
  };
}

export default {
  id: 'quiz', name: 'Blitzquiz', color: 4, min: 2,
  desc: 'Vier Antworten, eine stimmt. Schnell sein lohnt sich.',
  how: 'Alle antworten gleichzeitig. Eine richtige Antwort bringt 50 bis 100 Punkte, je nachdem, wie schnell du bist.',
  settings: [
    { key: 'count', label: 'Fragen', options: [[10, '10'], [15, '15'], [25, '25']], def: 10 },
    { key: 'time', label: 'Zeit pro Frage', options: [[10, '10 Sek.'], [20, '20 Sek.'], [30, '30 Sek.']], def: 20 },
  ],
  create, mount,
};
