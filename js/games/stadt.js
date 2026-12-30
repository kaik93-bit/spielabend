import { html, put, $, shuffle, pick, text, norm } from '../util.js';
import { sound } from '../sauger/ton.js';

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
  const filled = pid => cats.filter((_, i) => fits(pid, i)).length;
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
        if (m.a === 'ans' && Number.isInteger(m.i) && m.i >= 0 && m.i < cats.length) {
          const before = filled(pid);
          sheet(pid)[m.i] = text(m.v, 40);
          if (filled(pid) !== before) ctx.update(); // die anderen sehen nur die Anzahl
        }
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
      if (phase === 'write') return { ...v, mine: cats.map((_, i) => get(pid, i)), stopper: stopper && ctx.name(stopper), filled: Object.fromEntries(on.map(id => [id, filled(id)])) };
      const state = {
        ...v, host: pid === ctx.hostId, ready: ready.has(pid), fine: on.filter(id => ready.has(id)), count: on.filter(id => ready.has(id)).length, of: on.length,
        // Was noch kommt, bleibt leer und damit auch in der Konsole geheim
        table: cats.map((_, i) => i !== at ? [] : judge(i).map(r => ({
          ...r, name: ctx.name(r.id), text: get(r.id, i), me: r.id === pid,
          voted: !!vetos.get(i + '|' + r.id)?.has(pid), lobbed: lobs.get(pid) === i + '|' + r.id,
        }))),
      };
      // Eigene Punkte dieser Runde, nur aus den schon gezeigten Kategorien
      if (phase === 'review') return { ...state, sofar: roundPoints(cats.slice(0, at + 1).map((_, i) => judge(i))).get(pid) ?? 0 };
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

// Wann rückt die Walze weiter? Gleiche Kurve wie stadt-roll im CSS: cubic-bezier(.12,.6,.18,1), 2,3 s
function reelTimes() {
  const out = [];
  let cell = 0, last = -1;
  for (let t = 0; t <= 1; t += 0.002) {
    const u = 1 - t, x = 3 * u * u * t * 0.12 + 3 * u * t * t * 0.18 + t ** 3, y = 3 * u * u * t * 0.6 + 3 * u * t * t + t ** 3;
    if (Math.floor(y * 17 + 0.5) <= cell) continue;
    cell = Math.floor(y * 17 + 0.5);
    if (x * 2300 - last >= 45) out.push(last = x * 2300);
  }
  return out;
}
const CHECK = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>`;
const badge = l => html`<span class="stadt-letter" aria-label="Buchstabe ${l}">${l}</span>`;

function mount(el, v, send, ui) {
  const title = { draw: 'Buchstabe', write: 'Schreiben', review: 'Prüfen', board: 'Zwischenstand' }[v.phase];
  put(ui.hud, html`<p class="hud-who"><small>Runde ${v.round} von ${v.rounds}</small><b>${title}</b></p>`);
  if (v.phase === 'review') sound.page();
  if (v.phase === 'draw') {
    put(el, html`<div class="stadt-draw"><h2>Welcher Buchstabe wird es?</h2>
      <div class="stadt-reel" aria-hidden="true"><div>${reel(v.letter).map(l => html`<span>${l}</span>`)}</div></div>
      <p class="stadt-result" role="status">Es ist das <b>${v.letter}</b>!</p>
      <ul class="stadt-chiplist">${v.cats.map(c => html`<li>${c}</li>`)}</ul></div>`);
    const play = (ms, fn) => setTimeout(() => { if (el.isConnected) fn(); }, ms);
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) play(0, () => sound.land());
    else { reelTimes().forEach(ms => play(ms, () => sound.reel())); play(2300, () => sound.land()); }
    return { update() {} };
  }
  if (v.phase === 'write') {
    const n = v.cats.length;
    put(el, html`<form id="sf" class="stadt-write" autocomplete="off">
      <header class="stadt-head">${badge(v.letter)}<div><h2>Alles mit ${v.letter}</h2>${v.watch ? html`<p>Du schaust zu. Links siehst du, wie weit alle sind.</p>` : html`<p id="done"></p>`}</div></header>
      <div class="stadt-cards" style="--rows:${Math.ceil(n / 2)}">${v.cats.map((c, i) => v.watch ? html`<div class="stadt-card"><b>${c}</b></div>`
        : html`<label class="stadt-card" for="a${i}"><b>${c}</b><span class="stadt-state"></span><input id="a${i}" data-i="${i}" maxlength="40" placeholder="${v.letter} …" autocomplete="off" enterkeyhint="next" value="${v.mine[i]}"></label>`)}</div>
      ${!v.watch && html`<button class="stadt-stop" id="stop"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2.500h8L21.500 8v8L16 21.500H8L2.500 16V8Z"/></svg><b>Stopp!</b><small id="info"></small></button>`}
      </form><div class="stadt-count-over" id="over" hidden><p role="status"></p><strong aria-hidden="true"></strong></div>`);
    const inputs = [...el.querySelectorAll('input')], stop = $('#stop', el), info = $('#info', el), over = $('#over', el);
    const fits = i => norm(i.value).length > 1 && first(i.value) === v.letter;
    const full = () => inputs.every(fits);
    let called = v.stopper;
    const check = () => {
      if (v.watch) return;
      const open = inputs.filter(i => !fits(i)).length;
      inputs.forEach(i => {
        const wrong = !!i.value.trim() && first(i.value) !== v.letter, ok = fits(i), card = i.parentNode, s = ok ? 'ok' : wrong ? 'bad' : '';
        if (card.dataset.s === s) return;
        card.dataset.s = s;
        put(card.querySelector('.stadt-state'), ok ? html`${CHECK}<i>erledigt</i>` : wrong ? html`nicht mit ${v.letter}` : html`offen`);
      });
      $('#done', el).textContent = open ? `${n - open} von ${n} erledigt` : 'Alles erledigt!';
      stop.disabled = !!called || open > 0;
      info.textContent = called ? 'Schnell fertig schreiben!' : open ? `Noch ${open} ${open === 1 ? 'Feld' : 'Felder'} offen` : 'Runde beenden';
    };
    el.oninput = e => { send({ a: 'ans', r: v.round, i: +e.target.dataset.i, v: e.target.value }); check(); };
    $('#sf', el).onsubmit = e => {
      e.preventDefault();
      if (v.watch || called) return;
      if (full()) return send({ a: 'stop', r: v.round });
      (inputs.slice(inputs.indexOf(document.activeElement) + 1).find(i => !fits(i)) ?? inputs.find(i => !fits(i)))?.focus();
    };
    // Letzte Sekunden groß über dem Blatt. Tippen geht darunter weiter.
    let shown = 0;
    const count = () => {
      if (!el.isConnected) return clearInterval(timer);
      const s = Math.ceil(ui.left() / 1000);
      if (!called || s === shown) return;
      shown = s;
      const old = $('strong', over), num = old.cloneNode();
      num.textContent = s || '';
      old.replaceWith(num); // neues Element, damit die Animation neu startet
    };
    const timer = setInterval(count, 100);
    if (!v.watch && matchMedia('(pointer:fine)').matches) inputs.find(i => !fits(i))?.focus();
    const show = () => {
      over.hidden = !called;
      if (called) $('p', over).textContent = `${called} ruft Stopp!`;
      check();
      count();
    };
    show();
    return { update(v) {
      if (v.stopper && !called) { called = v.stopper; sound.buzzer(); show(); }
    } };
  }

  // Auswertung: immer nur eine Kategorie, danach der Zwischenstand
  let last = v, shown = '';
  const button = v => {
    if (v.watch) return html`<p class="muted">Du schaust zu (${v.count}/${v.of} fertig).</p>`;
    const next = v.phase === 'board' ? 'Weiter' : v.table[v.at].some(r => r.voted) ? 'Fertig gezweifelt' : 'Passt alles';
    return html`<div class="row stadt-foot"><button type="button" class="btn big" id="ready" data-k="ready" ${v.ready ? 'disabled' : ''}>${v.ready ? `Warte auf die anderen (${v.count}/${v.of})` : `${next} (${v.count}/${v.of})`}</button>
      ${v.host && html`<button type="button" class="btn quiet" id="skip" data-k="skip">Für alle weiter</button>`}</div>`;
  };
  const answer = (v, r) => {
    const match = first(r.text) === v.letter, votes = Math.min(r.votes, r.need); // mehr als nötig zählt nicht
    return html`<div class="stadt-ans ${r.ok ? '' : 'stadt-no'} ${r.text ? '' : 'stadt-none'} ${r.me ? 'stadt-mine' : ''}">
      <header>${avatar(ui, r.id)}<span>${r.name}${r.me ? ' (du)' : ''}</span><strong aria-label="${r.pts} Punkte für diese Antwort">+${r.pts}</strong></header>
      <div class="stadt-word"><b>${r.text || 'keine Antwort'}</b>
        <p>${r.text && html`<em class="${match ? 'stadt-hit' : 'stadt-miss'}">${match ? html`${CHECK}mit ${v.letter}` : `nicht mit ${v.letter}`}</em>`}
          ${r.votes >= r.need && html`<em class="stadt-miss">abgelehnt</em>`}${r.lobs > 0 && html`<em class="stadt-lobs">${r.lobs} × Lob</em>`}</p></div>
      ${r.text && html`<div class="stadt-acts">${!r.me && !v.watch
        ? html`<button type="button" data-k="v${r.id}" data-veto="${r.id}" aria-pressed="${String(r.voted)}">Zweifel ${votes}/${r.need}</button>
          <button type="button" class="stadt-lobbtn" data-k="l${r.id}" data-lob="${r.id}" aria-pressed="${String(r.lobbed)}">${r.lobbed ? 'Gelobt' : 'Lustig!'}</button>`
        : r.votes > 0 && html`<span class="stadt-count">Zweifel ${votes}/${r.need}</span>`}</div>`}</div>`;
  };
  const draw = () => {
    const v = last;
    const markup = v.phase === 'board'
      ? html`<div class="stadt-review"><header class="stadt-head"><div><h2>Zwischenstand</h2><p>Nach Runde ${v.round} von ${v.rounds}</p></div></header>
        <section class="stadt-board stadt-scroll"><ol>${v.standings.map(p => html`<li class="${p.me ? 'stadt-me' : ''}">${avatar(ui, p.id)}
          <span>${p.name}<small>${p.gone ? 'weg' : p.ready ? 'ist fertig' : 'schaut noch'}</small></span><em>+${p.round}</em><strong>${p.total}</strong></li>`)}</ol></section>${button(v)}</div>`
      : html`<div class="stadt-review"><header class="stadt-head">${badge(v.letter)}<div><h2>${v.cats[v.at]}</h2><p>Kategorie ${v.at + 1} von ${v.cats.length}<span class="stadt-hint">. Gilt etwas nicht? Zweifle es an. Ein Lob pro Runde hast du auch (+${LOB}).</span></p></div>${!v.watch && html`<p class="stadt-sofar"><small>Diese Runde</small><b>+${v.sofar}</b></p>`}</header>
        <ol class="stadt-path" aria-hidden="true">${v.cats.map((c, i) => html`<li class="${i < v.at ? 'stadt-done' : i === v.at ? 'stadt-now' : ''}"></li>`)}</ol>
        <div class="stadt-list stadt-scroll">${[...v.table[v.at]].sort((a, b) => b.me - a.me).map(r => answer(v, r))}</div>${button(v)}</div>`;
    if (markup.s === shown) return;
    shown = markup.s;
    const focus = el.contains(document.activeElement) && document.activeElement.dataset.k;
    const top = $('.stadt-scroll', el)?.scrollTop ?? 0;
    put(el, markup);
    $('.stadt-scroll', el).scrollTop = top;
    if (focus) el.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
  };
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const at = { r: last.round, i: last.at };
    if (b.dataset.veto) sound.doubt();
    if (b.dataset.lob) sound.praise();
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
  steps: [['stift', 'Schreiben', 'Ein Buchstabe, viele Kategorien'], ['lupe', 'Prüfen', 'Eine Kategorie nach der anderen'], ['stern', 'Punkten', 'Einmaliges zählt mehr']],
  settings: [
    { key: 'rounds', label: 'Runden', options: [[3, '3'], [5, '5'], [8, '8']], def: 5 },
    { key: 'time', label: 'Zeit pro Runde', options: [[60, '60 Sek.'], [90, '90 Sek.'], [150, '150 Sek.']], def: 90 },
    { key: 'pack', label: 'Vorlage', options: [[1, 'Klassisch'], [2, 'Gaming'], [3, 'Party'], [4, 'Schule'], [0, 'Nur eigene']], def: 1 },
    { key: 'cats', label: 'Eigene Kategorien dazu (mit Komma, zusammen höchstens 8)', text: true, def: '' },
    { key: 'hard', label: 'Schwere Buchstaben Q, X, Y', options: [[0, 'Ohne'], [1, 'Mit']], def: 0 },
  ],
  fit: true,
  unit: 'gesamt', // in der Spielerliste, damit es nicht mit den Rundenpunkten verwechselt wird
  hurry: v => v.phase === 'write',
  marks: v => Object.fromEntries(v.phase === 'write' ? Object.entries(v.filled).map(([id, n]) => [id, [`${n}/${v.cats.length}`, n === v.cats.length ? 'got' : 'part']])
    : (v.fine ?? []).map(id => [id, ['fertig', 'got']])),
  create, mount,
};
