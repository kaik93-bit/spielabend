import { html, put, $, shuffle, pick, text, norm } from '../util.js';

const LETTERS = [...'ABDEFGHIJKLMNOPRSTUVWZ'];
const HARD = ['Q', 'X', 'Y'];
const PACKS = {
  1: ['Stadt', 'Land', 'Fluss', 'Tier', 'Essen', 'Beruf'],
  2: ['Videospiel', 'Spielfigur', 'Item oder Waffe', 'Gegner oder Boss', 'Spielwelt', 'Gamertag'],
  3: ['Getränk', 'Snack', 'Partysong', 'Ausrede', 'Kosename', 'Peinlicher Moment'],
  4: ['Schulfach', 'Im Ranzen', 'Berühmte Person', 'Land', 'Tier', 'Hausaufgaben-Ausrede'],
};
const DRAW_MS = 2900, CAT_MS = 45000, BOARD_MS = 20000, LOB = 5, MAX_CATS = 8;
const first = s => (s.trim()[0] || '').normalize('NFD')[0]?.toUpperCase() ?? '';

// Vorlage plus eigene Kategorien, höchstens 8. Eigene haben Vorrang.
function categories(pack, own) {
  const seen = new Set();
  const unique = list => list.filter(c => { const k = norm(c) || c; return c && !seen.has(k) && !!seen.add(k); });
  const mine = unique(String(own ?? '').split(',').map(c => text(c, 24))).slice(0, MAX_CATS);
  const base = unique(PACKS[pack] ?? []).slice(0, MAX_CATS - mine.length);
  const cats = [...base, ...mine];
  return cats.length ? cats : [...PACKS[1]];
}

function create(ctx, s) {
  const cats = categories(s.pack ?? 1, s.cats);
  const letters = shuffle(s.hard ? [...LETTERS, ...HARD] : LETTERS);
  const totals = new Map();
  let round = 0, phase, letter, answers, vetos, lobs, ready, stopper, at;

  function next() {
    if (++round > s.rounds) return ctx.finish();
    letter = letters[(round - 1) % letters.length];
    phase = 'draw'; answers = new Map(); vetos = new Map(); lobs = new Map(); ready = new Set(); stopper = null; at = 0;
    ctx.phase(DRAW_MS, write);
  }
  function write() { phase = 'write'; ctx.phase(s.time * 1000, review); }
  function review() {
    phase = 'review';
    ctx.online().forEach(sheet);
    ctx.phase(CAT_MS, forward);
  }
  // Eine Kategorie nach der anderen, dann der Zwischenstand, dann die nächste Runde
  function forward() {
    if (phase === 'board') return close();
    ready = new Set();
    if (++at < cats.length) return ctx.phase(CAT_MS, forward);
    phase = 'board';
    ctx.phase(BOARD_MS, forward);
  }
  const sheet = pid => { if (!answers.has(pid)) answers.set(pid, cats.map(() => '')); return answers.get(pid); };
  const get = (pid, i) => answers.get(pid)?.[i] ?? '';
  const fits = (pid, i) => norm(get(pid, i)).length > 1 && first(get(pid, i)) === letter;
  const doubts = (pid, i) => {
    const on = ctx.online();
    const votes = [...vetos.get(i + '|' + pid) ?? []].filter(id => on.includes(id)).length;
    // Mehr als die Hälfte der anderen muss zweifeln
    return { votes, need: Math.floor(on.filter(id => id !== pid).length / 2) + 1 };
  };

  // Punkte je Kategorie: 20 allein, 10 einmalig, 5 doppelt
  function judge(i) {
    const rows = [...answers.keys()].map(id => {
      const d = doubts(id, i);
      return { id, ...d, ok: fits(id, i) && d.votes < d.need };
    });
    const ok = rows.filter(r => r.ok);
    rows.forEach(r => {
      const same = ok.filter(o => norm(get(o.id, i)) === norm(get(r.id, i))).length;
      r.pts = !r.ok ? 0 : ok.length === 1 && rows.length > 1 ? 20 : same > 1 ? 5 : 10;
      r.lobs = [...lobs.values()].filter(k => k === i + '|' + r.id).length;
    });
    return rows;
  }
  function roundPoints(table) {
    const sum = new Map([...answers.keys()].map(id => [id, 0]));
    table.forEach(rows => rows.forEach(r => sum.set(r.id, sum.get(r.id) + r.pts + r.lobs * LOB)));
    return sum;
  }
  function close() {
    roundPoints(cats.map((_, i) => judge(i))).forEach((n, id) => { totals.set(id, (totals.get(id) ?? 0) + n); ctx.score(id, n); });
    next();
  }
  const allReady = () => ctx.online().every(id => ready.has(id));

  next();
  return {
    act(pid, m) {
      if (!ctx.online().includes(pid)) return;
      if (phase === 'write') {
        if (m.r !== round) return;
        if (m.a === 'ans' && Number.isInteger(m.i) && m.i >= 0 && m.i < cats.length) sheet(pid)[m.i] = text(m.v, 40);
        if (m.a === 'stop' && !stopper && cats.every((_, i) => fits(pid, i))) {
          stopper = pid;
          ctx.phase(Math.max(1, Math.min(6000, ctx.left())), review);
          ctx.update();
        }
        return;
      }
      // Nur zur gerade gezeigten Kategorie, sonst überspringt ein Doppelklick die nächste
      if ((phase !== 'review' && phase !== 'board') || m.r !== round || m.i !== at) return;
      const valid = phase === 'review' && answers.has(m.p) && m.p !== pid && !!get(m.p, m.i);
      if (m.a === 'veto' && valid) {
        const k = m.i + '|' + m.p, set = vetos.get(k) ?? new Set();
        if (!set.delete(pid)) set.add(pid);
        vetos.set(k, set);
      }
      // Ein Lob pro Person und Runde; nochmal tippen nimmt es zurück
      if (m.a === 'lob' && valid) {
        const k = m.i + '|' + m.p;
        if (lobs.get(pid) === k) lobs.delete(pid); else lobs.set(pid, k);
      }
      if (m.a === 'ready') ready.add(pid);
      if (allReady() || (m.a === 'skip' && pid === ctx.hostId)) forward();
      ctx.update();
    },
    changed() { if ((phase === 'review' || phase === 'board') && allReady()) forward(); },
    view(pid) {
      const on = ctx.online(), watch = !on.includes(pid);
      const v = { key: phase[0] + round + (phase === 'review' ? '-' + at : '') + (watch ? 'z' : ''), phase, at, round, rounds: s.rounds, letter, cats, watch };
      // table bleibt beim Auslosen leer, damit Testspieler nicht stolpern
      if (phase === 'draw') return { ...v, table: [], ready: false };
      if (phase === 'write') return { ...v, mine: cats.map((_, i) => get(pid, i)), stopper: stopper && ctx.name(stopper) };
      const state = {
        ...v, host: pid === ctx.hostId, ready: ready.has(pid), count: on.filter(id => ready.has(id)).length, of: on.length,
        // Was noch kommt, bleibt leer und damit auch in der Konsole geheim
        table: cats.map((_, i) => i !== at ? [] : judge(i).map(r => ({
          ...r, name: ctx.name(r.id), text: get(r.id, i), me: r.id === pid,
          voted: !!vetos.get(i + '|' + r.id)?.has(pid), lobbed: lobs.get(pid) === i + '|' + r.id,
        }))),
      };
      if (phase === 'review') return state;
      const sum = roundPoints(cats.map((_, i) => judge(i)));
      return {
        ...state,
        standings: [...sum].map(([id, n]) => ({ id, name: ctx.name(id), me: id === pid, round: n, total: (totals.get(id) ?? 0) + n, ready: ready.has(id), gone: !on.includes(id) }))
          .sort((a, b) => b.total - a.total),
      };
    },
  };
}

const avatar = (ui, id) => html`<span class="stadt-av">${ui?.fig(id)}</span>`;

// Walze: zufällige Buchstaben, der letzte ist der ausgeloste
function reel(letter) {
  const strip = [];
  while (strip.length < 17) {
    const l = pick(LETTERS);
    if (l !== strip.at(-1) && l !== letter) strip.push(l);
  }
  return [...strip, letter];
}

function mount(el, v, send, ui) {
  if (v.phase === 'draw') {
    put(el, html`<div class="stadt-draw"><p>Runde ${v.round} von ${v.rounds}</p><h2>Welcher Buchstabe wird es?</h2>
      <div class="stadt-reel" aria-hidden="true"><div>${reel(v.letter).map(l => html`<span>${l}</span>`)}</div></div>
      <p class="stadt-result" role="status">Es ist das <b>${v.letter}</b>!</p>
      <ul class="stadt-chiplist">${v.cats.map(c => html`<li>${c}</li>`)}</ul></div>`);
    return { update() {} };
  }
  if (v.phase === 'write') {
    if (v.watch) {
      put(el, html`<div class="stadt-watch"><div class="stadt-letter">${v.letter}</div><p>Runde ${v.round} von ${v.rounds}. Du schaust zu.</p>
        <ul class="stadt-chiplist">${v.cats.map(c => html`<li>${c}</li>`)}</ul><p class="muted" id="info"></p></div>`);
      return { update(v) { $('#info', el).textContent = v.stopper ? `${v.stopper} hat Stopp gerufen!` : 'Gleich siehst du alle Antworten.'; } };
    }
    put(el, html`<div class="stadt-write"><div class="stadt-letter" aria-label="Buchstabe ${v.letter}">${v.letter}</div>
      <form id="sf" class="stadt-form"><p>Runde ${v.round} von ${v.rounds}. Alles mit <b>${v.letter}</b>!</p>
        ${v.cats.map((c, i) => html`<label for="a${i}">${c}<input id="a${i}" data-i="${i}" maxlength="40" autocomplete="off" value="${v.mine[i]}"></label>`)}
        <button class="btn big" id="stop">Stopp!</button><p id="info" class="muted" role="status"></p></form></div>`);
    const inputs = [...el.querySelectorAll('input')], stop = $('#stop', el), info = $('#info', el);
    const full = () => inputs.every(i => norm(i.value).length > 1 && first(i.value) === v.letter);
    const check = () => {
      stop.disabled = !full();
      inputs.forEach(i => i.classList.toggle('stadt-bad', !!i.value.trim() && first(i.value) !== v.letter));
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

  // Auswertung: immer nur eine Kategorie, danach der Zwischenstand
  let last = v, shown = '';
  const button = v => {
    if (v.watch) return html`<p class="muted">Du schaust zu (${v.count}/${v.of} fertig).</p>`;
    const next = v.phase === 'board' ? 'Weiter' : v.table[v.at].some(r => r.voted) ? 'Fertig gezweifelt' : 'Passt alles';
    return html`<div class="row"><button type="button" class="btn big" id="ready" data-k="ready" ${v.ready ? 'disabled' : ''}>${v.ready ? `Warte auf die anderen (${v.count}/${v.of})` : `${next} (${v.count}/${v.of})`}</button>
      ${v.host && html`<button type="button" class="btn quiet" id="skip" data-k="skip">Für alle weiter</button>`}</div>`;
  };
  const answer = (v, r) => html`<div class="stadt-ans ${r.ok ? '' : 'stadt-no'}">${avatar(ui, r.id)}
    <div class="stadt-word"><small>${r.name}${r.me ? ' (du)' : ''}</small><b>${r.text || 'nichts'}</b>
      ${r.lobs > 0 && html`<em class="stadt-lobs">${r.lobs} × Lob</em>`}</div>
    <strong aria-label="${r.pts} Punkte">${r.pts}</strong>
    ${r.text && html`<div class="stadt-acts">${!r.me && !v.watch
      ? html`<button type="button" data-k="v${r.id}" data-veto="${r.id}" aria-pressed="${String(r.voted)}">Zweifel ${r.votes}/${r.need}</button>
        <button type="button" class="stadt-lobbtn" data-k="l${r.id}" data-lob="${r.id}" aria-pressed="${String(r.lobbed)}">${r.lobbed ? 'Gelobt' : 'Lustig!'}</button>`
      : r.votes > 0 && html`<span class="stadt-count">Zweifel ${r.votes}/${r.need}</span>`}</div>`}</div>`;
  const draw = () => {
    const v = last;
    const markup = v.phase === 'board'
      ? html`<div class="stadt-review"><h2>Zwischenstand nach Runde ${v.round} von ${v.rounds}</h2>
        <section class="stadt-board"><ol>${v.standings.map(p => html`<li class="${p.me ? 'stadt-me' : ''}">${avatar(ui, p.id)}
          <span>${p.name}<small>${p.gone ? 'weg' : p.ready ? 'ist fertig' : 'schaut noch'}</small></span><em>+${p.round}</em><strong>${p.total}</strong></li>`)}</ol></section>${button(v)}</div>`
      : html`<div class="stadt-review"><ol class="stadt-path" aria-hidden="true">${v.cats.map((c, i) => html`<li class="${i < v.at ? 'stadt-done' : i === v.at ? 'stadt-now' : ''}"></li>`)}</ol>
        <p class="muted">Kategorie ${v.at + 1} von ${v.cats.length}</p>
        <h2 class="stadt-cat">${v.cats[v.at]} <span>mit</span> <span class="stadt-tag">${v.letter}</span></h2>
        <p class="muted">Gilt etwas nicht? Zweifle es an. Ein Lob pro Runde hast du auch (+${LOB} Punkte).</p>
        <div class="stadt-list">${v.table[v.at].map(r => answer(v, r))}</div>${button(v)}</div>`;
    if (markup.s === shown) return;
    shown = markup.s;
    const focus = el.contains(document.activeElement) && document.activeElement.dataset.k;
    put(el, markup);
    if (focus) el.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
  };
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const at = { r: last.round, i: last.at };
    if (b.dataset.veto) send({ a: 'veto', ...at, p: b.dataset.veto });
    if (b.dataset.lob) send({ a: 'lob', ...at, p: b.dataset.lob });
    if (b.id === 'ready') send({ a: 'ready', ...at });
    if (b.id === 'skip') send({ a: 'skip', ...at });
  };
  return { update(v) { last = v; draw(); } };
}

export default {
  id: 'stadt', name: 'Stadt Land Fluss', group: 'klassiker', color: 1, min: 2,
  desc: 'Ein Buchstabe, viele Kategorien, wenig Zeit.',
  how: '20 Punkte, wenn nur du etwas hast. 10 für eine einmalige Antwort, 5 für doppelte. Danach schaut ihr euch eine Kategorie nach der anderen an: Seltsames könnt ihr gemeinsam anzweifeln, die lustigste bekommt ein Lob.',
  settings: [
    { key: 'rounds', label: 'Runden', options: [[3, '3'], [5, '5'], [8, '8']], def: 5 },
    { key: 'time', label: 'Zeit pro Runde', options: [[60, '60 Sek.'], [90, '90 Sek.'], [150, '150 Sek.']], def: 90 },
    { key: 'pack', label: 'Vorlage', options: [[1, 'Klassisch'], [2, 'Gaming'], [3, 'Party'], [4, 'Schule'], [0, 'Nur eigene']], def: 1 },
    { key: 'cats', label: 'Eigene Kategorien dazu (mit Komma, zusammen höchstens 8)', text: true, def: '' },
    { key: 'hard', label: 'Schwere Buchstaben Q, X, Y', options: [[0, 'Ohne'], [1, 'Mit']], def: 0 },
  ],
  create, mount,
};
