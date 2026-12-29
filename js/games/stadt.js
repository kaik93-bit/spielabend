import { html, put, $, shuffle, text, norm } from '../util.js';

const LETTERS = [...'ABDEFGHIJKLMNOPRSTUVWZ'];
const first = s => (s.trim()[0] || '').normalize('NFD')[0]?.toUpperCase() ?? '';

function create(ctx, s) {
  let cats = String(s.cats).split(',').map(c => text(c, 24)).filter(Boolean).slice(0, 8);
  if (!cats.length) cats = ['Stadt', 'Land', 'Fluss'];
  const letters = shuffle(LETTERS);
  let round = 0, phase, letter, answers, vetos, ready, stopper;

  function next() {
    if (++round > s.rounds) return ctx.finish();
    letter = letters[round - 1];
    phase = 'write'; answers = new Map(); vetos = new Map(); ready = new Set(); stopper = null;
    ctx.phase(s.time * 1000, review);
  }
  function review() { phase = 'review'; ctx.phase(0); }
  const get = (pid, i) => answers.get(pid)?.[i] ?? '';
  const fits = (pid, i) => norm(get(pid, i)).length > 1 && first(get(pid, i)) === letter;

  // Punkte je Kategorie: 20 allein, 10 einmalig, 5 doppelt
  function judge(i) {
    const others = ctx.online().length - 1;
    const rows = [...answers.keys()].map(id => {
      const votes = vetos.get(i + '|' + id)?.size ?? 0;
      return { id, votes, ok: fits(id, i) && !(votes > 0 && votes > others / 2) };
    });
    const ok = rows.filter(r => r.ok);
    rows.forEach(r => {
      const same = ok.filter(o => norm(get(o.id, i)) === norm(get(r.id, i))).length;
      r.pts = !r.ok ? 0 : ok.length === 1 && rows.length > 1 ? 20 : same > 1 ? 5 : 10;
    });
    return rows;
  }
  function close() {
    cats.forEach((_, i) => judge(i).forEach(r => ctx.score(r.id, r.pts)));
    next();
  }
  const allReady = () => ctx.online().every(id => ready.has(id));

  next();
  return {
    act(pid, m) {
      if (phase === 'write') {
        if (!answers.has(pid)) answers.set(pid, cats.map(() => ''));
        if (m.a === 'ans' && m.r === round && Number.isInteger(m.i) && m.i >= 0 && m.i < cats.length) answers.get(pid)[m.i] = text(m.v, 40);
        if (m.a === 'stop' && m.r === round && !stopper && cats.every((_, i) => fits(pid, i))) {
          stopper = pid;
          ctx.phase(Math.min(6000, ctx.left()), review);
          ctx.update();
        }
        return;
      }
      if (m.a === 'veto' && Number.isInteger(m.i) && cats[m.i] && answers.has(m.p) && m.p !== pid) {
        const k = m.i + '|' + m.p, set = vetos.get(k) ?? new Set();
        if (!set.delete(pid)) set.add(pid);
        vetos.set(k, set);
      }
      if (m.a === 'ready' && m.r === round) ready.add(pid);
      if (allReady() || (m.a === 'skip' && m.r === round && pid === ctx.hostId)) close();
      ctx.update();
    },
    changed() { if (phase === 'review' && allReady()) close(); },
    view(pid) {
      const v = { key: phase[0] + round, phase, round, rounds: s.rounds, letter, cats };
      if (phase === 'write') return { ...v, mine: cats.map((_, i) => get(pid, i)), stopper: stopper && ctx.name(stopper) };
      return {
        ...v, host: pid === ctx.hostId, ready: ready.has(pid), count: ctx.online().filter(id => ready.has(id)).length, of: ctx.online().length,
        table: cats.map((_, i) => judge(i).map(r => ({
          ...r, name: ctx.name(r.id), text: get(r.id, i), me: r.id === pid, voted: !!vetos.get(i + '|' + r.id)?.has(pid),
        }))),
      };
    },
  };
}

function mount(el, v, send) {
  if (v.phase === 'write') {
    put(el, html`<div class="slf"><div class="letter" aria-label="Buchstabe ${v.letter}">${v.letter}</div>
      <form id="sf"><p>Runde ${v.round} von ${v.rounds}. Alles mit <b>${v.letter}</b>!</p>
        ${v.cats.map((c, i) => html`<label for="a${i}">${c}<input id="a${i}" data-i="${i}" maxlength="40" autocomplete="off" value="${v.mine[i]}"></label>`)}
        <button class="btn big" id="stop">Stopp!</button><p id="info" class="muted"></p></form></div>`);
    const inputs = [...el.querySelectorAll('input')], stop = $('#stop', el), info = $('#info', el);
    const full = () => inputs.every(i => i.value.trim().length > 1 && first(i.value) === v.letter);
    const check = () => {
      stop.disabled = !full();
      inputs.forEach(i => i.classList.toggle('bad', !!i.value.trim() && first(i.value) !== v.letter));
    };
    el.oninput = e => { send({ a: 'ans', r: v.round, i: +e.target.dataset.i, v: e.target.value }); check(); };
    $('#sf', el).onsubmit = e => {
      e.preventDefault();
      if (document.activeElement === stop || full()) return send({ a: 'stop', r: v.round });
      inputs.find(i => !i.value.trim())?.focus();
    };
    if (matchMedia('(pointer:fine)').matches) inputs[0].focus();
    check();
    return { update(v) { info.textContent = v.stopper ? `${v.stopper} hat Stopp gerufen! Noch ein paar Sekunden.` : 'Sobald alle Felder passen, kannst du Stopp rufen.'; } };
  }
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.p) send({ a: 'veto', i: +b.dataset.i, p: b.dataset.p });
    if (b.id === 'ready') send({ a: 'ready', r: v.round });
    if (b.id === 'skip') send({ a: 'skip', r: v.round });
  };
  return {
    update(v) {
      put(el, html`<div class="review"><h2>Auswertung: ${v.letter}</h2><p>Eine Antwort gilt nicht? Zweifle sie an. Ist mehr als die Hälfte der anderen dagegen, zählt sie nicht.</p>
        <div class="cats">${v.cats.map((c, i) => html`<section><h3>${c}</h3>${v.table[i].length ? v.table[i].map(r => html`
          <div class="ans ${r.ok ? '' : 'no'}"><span><small>${r.name}</small><b>${r.text || 'nichts'}</b></span>
          ${!r.me && r.text && html`<button class="veto" data-i="${i}" data-p="${r.id}" aria-pressed="${String(r.voted)}">Zweifel${r.votes ? ` (${r.votes})` : ''}</button>`}
          <strong>${r.pts}</strong></div>`) : html`<p class="muted">Keine Antworten</p>`}</section>`)}</div>
        <div class="row"><button class="btn big" id="ready" ${v.ready ? 'disabled' : ''}>${v.ready ? `Warte auf die anderen (${v.count}/${v.of})` : `Passt so (${v.count}/${v.of})`}</button>
        ${v.host && html`<button class="btn quiet" id="skip">Für alle weiter</button>`}</div></div>`);
    },
  };
}

export default {
  id: 'stadt', name: 'Stadt Land Fluss', color: 1, min: 2,
  desc: 'Ein Buchstabe, viele Kategorien, wenig Zeit.',
  how: '20 Punkte, wenn nur du etwas hast. 10 für eine einmalige Antwort, 5 für doppelte. Seltsame Antworten könnt ihr gemeinsam anzweifeln.',
  settings: [
    { key: 'rounds', label: 'Runden', options: [[3, '3'], [5, '5'], [8, '8']], def: 5 },
    { key: 'time', label: 'Zeit pro Runde', options: [[60, '60 Sek.'], [90, '90 Sek.'], [150, '150 Sek.']], def: 90 },
    { key: 'cats', label: 'Kategorien (mit Komma getrennt, höchstens 8)', text: true, def: 'Stadt, Land, Fluss, Tier, Essen, Videospiel' },
  ],
  create, mount,
};
