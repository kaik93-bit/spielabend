import { gefragt } from '../gefragt.js';
import { html, put, $, shuffle } from '../util.js';
import { sound } from '../sauger/ton.js';
import { TOPICS, QUESTIONS } from './fragen.js';

const TOPIC_MS = 2000, SOLVE_MS = 7000;
const used = gefragt('quiz'); // schon gestellte Fragen, gilt bis der Gastgeber die Seite neu lädt

// Fragen ziehen: erst ungestellte, reihum aus jedem gewählten Thema. [thema, Frage, richtig, falsch ×3]
function draw(topics, count) {
  let pool = QUESTIONS.filter(q => Array.isArray(topics) && topics.includes(q[0]));
  if (!pool.length) pool = QUESTIONS;
  const list = [], max = Math.min(count, pool.length);
  while (list.length < max) {
    let fresh = pool.filter(q => !used.has(q[1]) && !list.includes(q));
    if (!fresh.length) { // Vorrat aufgebraucht: von vorn
      pool.forEach(q => used.delete(q[1]));
      fresh = pool.filter(q => !list.includes(q));
    }
    const by = new Map();
    shuffle(fresh).forEach(q => by.set(q[0], [...(by.get(q[0]) ?? []), q]));
    // Themen, die in diesem Spiel noch seltener dran waren, zuerst
    const seen = t => list.filter(q => q[0] === t).length;
    const next = shuffle([...by.keys()]).sort((a, b) => seen(a) - seen(b))[0];
    list.push(by.get(next)[0]);
  }
  return list;
}

function create(ctx, s) {
  const list = draw(s.topics, s.count);
  const streaks = new Map(), totals = new Map(), gains = new Map();
  let n = -1, phase, q, options, right, picks;
  const final = () => n > 0 && n === list.length - 1;

  function next() {
    if (++n >= list.length) return ctx.finish();
    q = list[n];
    used.add(q[1]);
    options = shuffle(q.slice(2));
    right = options.indexOf(q[2]);
    picks = new Map();
    gains.clear();
    phase = 'topic';
    ctx.phase(TOPIC_MS, ask);
  }
  function ask() {
    phase = 'ask';
    ctx.phase(s.time * 1000, solve);
  }
  function solve() {
    phase = 'solve';
    for (const id of new Set([...streaks.keys(), ...picks.keys()])) {
      const p = picks.get(id);
      if (p?.i !== right) { streaks.set(id, 0); continue; }
      const before = streaks.get(id) ?? 0, bonus = Math.min(before, 4) * 10;
      const pts = (p.pts + bonus) * (final() ? 2 : 1);
      streaks.set(id, before + 1);
      gains.set(id, { pts, bonus });
      totals.set(id, (totals.get(id) ?? 0) + pts);
      ctx.score(id, pts);
    }
    ctx.phase(SOLVE_MS, next);
  }
  const all = () => ctx.online().every(id => picks.has(id));

  next();
  return {
    act(pid, m) {
      if (phase !== 'ask' || m.a !== 'pick' || m.n !== n || picks.has(pid) || ![0, 1, 2, 3].includes(m.i) || !ctx.online().includes(pid)) return;
      picks.set(pid, { i: m.i, pts: 50 + Math.round(50 * ctx.left() / (s.time * 1000)) });
      if (all()) solve();
      ctx.update();
    },
    changed() { if (phase === 'ask' && all()) solve(); },
    view(pid) {
      const online = ctx.online(), shown = phase !== 'topic', open = phase === 'solve';
      const mine = picks.get(pid), gain = gains.get(pid);
      return {
        key: 'q' + n + (shown ? '' : 't'), phase, n, of: list.length, final: final(),
        topic: TOPICS.find(t => t[0] === q[0])?.[1] ?? '',
        q: shown ? q[1] : '', options: shown ? options : [],
        mine: mine?.i ?? null, right: open ? right : null,
        pts: gain?.pts ?? 0, bonus: gain?.bonus ?? 0, watch: !online.includes(pid),
        done: online.filter(id => picks.has(id)).length, all: online.length,
        // Wer was gewählt hat, erst bei der Auflösung
        people: online.map(id => ({
          id, name: ctx.name(id), me: id === pid, done: picks.has(id), pick: open ? picks.get(id)?.i ?? null : null,
          streak: streaks.get(id) ?? 0, gain: gains.get(id)?.pts ?? 0, total: totals.get(id) ?? 0,
        })),
      };
    },
  };
}

// Vier Formen, damit die Antworten auch ohne Farbe unterscheidbar sind
const SHAPES = [
  ['Dreieck', 'M12 2 23 21H1Z'],
  ['Raute', 'M12 1 22 12 12 23 2 12Z'],
  ['Kreis', 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20Z'],
  ['Quadrat', 'M3 3H21V21H3Z'],
];
let onKey;

function mount(el, v, send, ui) {
  const face = p => html`<span class="quiz-fig" title="${p.name}">${ui?.fig(p.id) ?? html`<i>${p.name.slice(0, 1)}</i>`}</span>`;
  const head = v => html`<div class="quiz-head"><p><b>Frage ${v.n + 1} von ${v.of}</b> <span>${v.topic}</span>${v.final && html` <strong>Finale: doppelte Punkte</strong>`}</p>
    <div class="quiz-steps" aria-hidden="true">${Array.from({ length: v.of }, (_, i) => html`<i class="${i < v.n ? 'past' : i === v.n ? 'now' : ''}"></i>`)}</div></div>`;
  if (onKey) document.removeEventListener('keydown', onKey);
  onKey = null;

  if (v.phase === 'topic') {
    put(el, html`<div class="quiz">${head(v)}<div class="quiz-card ${v.final ? 'quiz-final' : ''}" role="status">
      <p>${v.final ? 'Finalfrage' : 'Nächstes Thema'}</p><h2>${v.topic}</h2>${v.final && html`<p>Doppelte Punkte!</p>`}</div></div>`);
    return { update() {} };
  }

  put(el, html`<div class="quiz">${head(v)}<h2 class="quiz-question">${v.q}</h2><div class="quiz-options">
    ${v.options.map((o, i) => html`<button class="quiz-opt quiz-o${i}" data-i="${i}" aria-keyshortcuts="${i + 1}">
      <span class="quiz-label"><svg viewBox="0 0 24 24" role="img" aria-label="${SHAPES[i][0]}"><path d="${SHAPES[i][1]}"/></svg><kbd aria-hidden="true">${i + 1}</kbd></span>
      <b>${o}</b><span class="quiz-tag"></span><span class="quiz-who"></span></button>`)}</div>
    <p class="quiz-status" aria-live="polite"></p><div class="quiz-people"></div></div>`);
  el.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return;
    // Sinkt sofort ein, auch wenn die Antwort noch zum Gastgeber unterwegs ist
    b.classList.add('quiz-press');
    setTimeout(() => b.classList.remove('quiz-press'), 400);
    sound.lock();
    send({ a: 'pick', n: v.n, i: +b.dataset.i });
  };
  onKey = e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea')) return;
    if (el.isConnected && /^[1-4]$/.test(e.key)) $(`[data-i="${e.key - 1}"]`, el)?.click();
  };
  document.addEventListener('keydown', onKey);

  let shown = '', phase = v.phase;
  return {
    update(v) {
      const open = v.phase === 'solve';
      if (open && phase !== 'solve') {
        sound.gong();
        if (!v.watch) { if (v.mine === v.right) sound.right(); else sound.wrong(); }
        if (v.n + 1 === v.of) setTimeout(() => sound.win(), 900);
      }
      phase = v.phase;
      el.querySelectorAll('.quiz-opt').forEach((b, i) => {
        const mine = v.mine === i, ok = open && v.right === i;
        b.disabled = v.watch || open || v.mine != null;
        b.setAttribute('aria-pressed', String(mine));
        b.classList.toggle('quiz-mine', mine);
        b.classList.toggle('quiz-right', ok);
        b.classList.toggle('quiz-wrong', open && !ok);
        b.classList.toggle('quiz-dim', !open && v.mine != null && !mine);
        $('.quiz-tag', b).textContent = ok ? (mine ? 'Dein Treffer' : 'Richtig') : mine ? 'Deine Wahl' : '';
        put($('.quiz-who', b), html`${v.people.filter(p => p.pick === i).map(face)}`);
      });
      $('.quiz-status', el).textContent = !open
        ? `${v.watch ? 'Du schaust zu. ' : ''}${v.done} von ${v.all} haben geantwortet`
        : v.watch ? `Richtig ist: ${v.options[v.right]}`
        : v.pts ? `Richtig! +${v.pts} Punkte${v.bonus ? `, davon Serienbonus ${v.bonus * (v.final ? 2 : 1)}` : ''}`
        : v.mine == null ? 'Zeit ist um.' : 'Leider falsch.';

      const streak = p => p.streak > 1 && html`<em>${p.streak}er-Serie</em>`;
      const rows = open
        ? html`<h3>${v.n + 1 === v.of ? 'Endstand' : 'Zwischenstand'}</h3><ol class="quiz-ranks">${[...v.people].sort((a, b) => b.total - a.total).map(p => html`<li class="${p.me ? 'quiz-me' : ''}">
            ${face(p)}<div><b>${p.name}</b>${streak(p)}</div><span>${p.gain ? `+${p.gain}` : ''}</span><strong>${p.total}</strong></li>`)}</ol>`
        : html`<ul class="quiz-waiting">${v.people.map(p => html`<li class="${p.done ? 'quiz-done' : ''}">
            ${face(p)}<b>${p.name}</b><small>${p.done ? 'fertig' : 'überlegt'}</small>${streak(p)}</li>`)}</ul>`;
      if (rows.s !== shown) { shown = rows.s; put($('.quiz-people', el), rows); }
    },
  };
}

export default {
  id: 'quiz', name: 'Blitzquiz', group: 'klassiker', color: 4, min: 2,
  desc: 'Vier Antworten, eine stimmt. Schnell sein lohnt sich.',
  how: 'Alle antworten gleichzeitig. Richtig bringt 50 bis 100 Punkte, je schneller, desto mehr. Serien geben bis zu 40 Extra, die letzte Frage zählt doppelt. Am PC gehen die Tasten 1 bis 4.',
  steps: [['frage', 'Frage', 'Vier Antworten, eine stimmt'], ['blitz', 'Antworten', 'Alle gleichzeitig'], ['flamme', 'Serie', 'Mehrmals richtig gibt Extra']],
  settings: [
    { key: 'topics', label: 'Themen', multi: true, options: TOPICS, def: TOPICS.map(t => t[0]) },
    { key: 'count', label: 'Fragen', options: [[10, '10'], [15, '15'], [25, '25']], def: 10 },
    { key: 'time', label: 'Zeit pro Frage', options: [[10, '10 Sek.'], [20, '20 Sek.'], [30, '30 Sek.']], def: 20 },
  ],
  hurry: v => v.phase === 'ask' && 5,
  // Bei der Auflösung: Punkte dieser Frage und Serie an den Spielerkarten
  marks: v => v.phase === 'solve' ? Object.fromEntries(v.people.map(p => [p.id, [`+${p.gain}`, p.gain ? 'delta' : 'delta zero', p.streak > 1 && html`<span title="${p.streak} richtige in Folge">🔥 ${p.streak}er</span>`]])) : null,
  create, mount,
};
