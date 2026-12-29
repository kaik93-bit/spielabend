import { html, put, $, shuffle, text, norm, distance } from '../util.js';
import { DRAW_WORDS } from './woerter.js';

const INKS = ['#1d1a2b', '#8b8b94', '#e63b2e', '#f28c1b', '#ffd21f', '#1fa355', '#1f5fd0', '#59b7f0', '#8a3fb5', '#f58fb8', '#7a4a21', '#ffffff'];
const SIZES = [6, 16, 40];
const W = 1000, H = 700, MAX_POINTS = 60000;

function create(ctx, s) {
  const order = shuffle(ctx.online());
  let deck = shuffle(DRAW_WORDS);
  let round = 1, idx = -1, turn = 0, phase, drawer, word, choices, strokes, points, guessed, log, shown;

  function next() {
    ctx.online().forEach(id => { if (!order.includes(id)) order.push(id); });
    do { idx++; } while (idx < order.length && !ctx.isOnline(order[idx]));
    if (idx >= order.length) {
      if (++round > s.rounds) return ctx.finish();
      idx = -1;
      return next();
    }
    turn++;
    drawer = order[idx];
    if (deck.length < 3) deck = shuffle(DRAW_WORDS);
    choices = deck.splice(0, 3);
    phase = 'pick';
    strokes = []; points = 0; guessed = new Map(); log = []; shown = new Set();
    ctx.phase(15000, () => draw(0));
  }
  function draw(i) {
    word = choices[i];
    phase = 'draw';
    const ms = s.time * 1000;
    ctx.phase(ms, reveal);
    const letters = [...word].map((c, k) => k).filter(k => /\p{L}/u.test(word[k]));
    const hints = shuffle(letters).slice(0, Math.min(3, Math.floor(letters.length / 3)));
    hints.forEach((k, n) => ctx.also(ms * (0.45 + n * 0.18), () => shown.add(k)));
  }
  function reveal() { phase = 'reveal'; ctx.phase(6000, next); }
  const guessers = () => ctx.online().filter(id => id !== drawer);
  const done = () => guessers().length > 0 && guessers().every(id => guessed.has(id));

  function guess(pid, raw) {
    const g = text(raw, 60);
    if (!g || pid === drawer || guessed.has(pid)) return;
    const a = norm(g), b = norm(word);
    if (a === b) {
      const pts = 50 + Math.round(50 * ctx.left() / (s.time * 1000));
      guessed.set(pid, pts);
      ctx.score(pid, pts);
      ctx.score(drawer, 25);
      log.push({ id: pid, ok: true });
      if (done()) reveal();
    } else {
      log.push({ id: pid, g });
      if (b.length > 3 && distance(a, b) === 1) ctx.to(pid, { k: 'toast', text: `„${g}“ ist ganz nah dran!` });
    }
    log = log.slice(-40);
    ctx.update();
  }

  function paint(pid, m) {
    if (pid !== drawer || phase !== 'draw') return;
    if (m.a === 'undo') strokes.pop();
    else if (m.a === 'clear') strokes = [];
    else {
      if (!Array.isArray(m.p) || m.p.length < 2 || m.p.length % 2 || m.p.length > 2000 || !INKS[m.c] || !SIZES[m.w] || !Number.isInteger(m.n)) return;
      if (!m.p.every(v => Number.isInteger(v) && v >= -200 && v <= 1200) || (points += m.p.length) > MAX_POINTS) return;
      add(strokes, m);
    }
    ctx.emit({ k: m.a, n: m.n, c: m.c, w: m.w, p: m.p }, pid);
  }

  next();
  return {
    act(pid, m) {
      if (m.a === 'pick' && pid === drawer && phase === 'pick' && [0, 1, 2].includes(m.i)) { draw(m.i); ctx.update(); }
      else if (m.a === 'guess' && phase === 'draw') guess(pid, m.g);
      else if (m.a === 'sync') ctx.to(pid, { k: 'all', strokes });
      else if (['seg', 'undo', 'clear'].includes(m.a)) paint(pid, m);
    },
    changed() {
      if ((phase === 'draw' && done()) || (phase === 'draw' && !ctx.isOnline(drawer))) reveal();
      else if (phase === 'pick' && !ctx.isOnline(drawer)) next();
    },
    view(pid) {
      const mine = pid === drawer, open = mine || phase === 'reveal' || guessed.has(pid);
      return {
        key: turn + (phase === 'pick' ? 'p' : 'd'), phase, round, rounds: s.rounds, mine, drawer: ctx.name(drawer),
        choices: mine && phase === 'pick' ? choices : null,
        word: phase === 'pick' ? null : open ? word : null,
        mask: phase === 'pick' ? null : [...word].map((c, k) => /\p{L}/u.test(c) && !shown.has(k) ? '_' : c),
        can: !mine && phase === 'draw' && !guessed.has(pid),
        log: log.map(l => ({ name: ctx.name(l.id), g: l.g, ok: l.ok })),
        gains: phase === 'reveal' ? [...guessed].map(([id, p]) => ({ name: ctx.name(id), p })) : null,
      };
    },
  };
}

function add(strokes, m) {
  const last = strokes[strokes.length - 1];
  if (last && last.n === m.n) last.p.push(...m.p);
  else strokes.push({ n: m.n, c: m.c, w: m.w, p: [...m.p] });
}

function mount(el, v, send) {
  if (v.phase === 'pick') {
    put(el, v.mine
      ? html`<div class="center"><h2>Was willst du malen?</h2><div class="row">${v.choices.map((w, i) => html`<button class="btn big" data-i="${i}">${w}</button>`)}</div></div>`
      : html`<div class="center"><h2>${v.drawer} sucht sich ein Wort aus</h2><p>Gleich geht es los. Tippe deine Ideen unter das Bild.</p></div>`);
    el.onclick = e => { const b = e.target.closest('[data-i]'); if (b) send({ a: 'pick', i: +b.dataset.i }); };
    return {};
  }
  put(el, html`
    <div class="drawtop"><p id="who"></p><div id="word" class="word"></div></div>
    <div class="draw">
      <div class="board">
        <canvas id="cv" width="${W}" height="${H}" aria-label="Zeichenfläche"></canvas>
        <div id="gains" class="gains" hidden></div>
        ${v.mine && html`<div id="tools" class="tools">
          <div class="inks">${INKS.map((c, i) => html`<button class="ink" data-c="${i}" style="background:${c}" aria-label="${i === 11 ? 'Radierer (Weiß)' : 'Farbe ' + (i + 1)}"></button>`)}</div>
          <div class="row">${SIZES.map((w, i) => html`<button class="size" data-w="${i}" aria-label="Strichstärke ${i + 1}"><i style="width:${8 + i * 8}px;height:${8 + i * 8}px"></i></button>`)}
          <button class="btn quiet" data-do="undo">Rückgängig</button><button class="btn quiet" data-do="clear">Alles löschen</button></div></div>`}
      </div>
      <div class="chat"><div id="log" class="log" aria-live="polite"></div>
        ${!v.mine && html`<form id="gf"><input id="guess" maxlength="60" autocomplete="off" placeholder="Was ist das?" aria-label="Dein Tipp"><button class="btn">Raten</button></form>`}</div>
    </div>`);
  const cv = $('#cv', el), g = cv.getContext('2d');
  let strokes = [], ink = 0, size = 1, n = 1, open = v.phase === 'draw';
  g.lineCap = g.lineJoin = 'round';

  function line(st, from) {
    const p = st.p;
    g.strokeStyle = INKS[st.c]; g.lineWidth = SIZES[st.w];
    g.beginPath();
    g.moveTo(p[from], p[from + 1]);
    if (p.length - from <= 2) g.lineTo(p[from], p[from + 1] + 0.1);
    for (let i = from + 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.stroke();
  }
  const redraw = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); strokes.forEach(st => line(st, 0)); };
  function extend(m) {
    const last = strokes[strokes.length - 1];
    const from = last && last.n === m.n ? last.p.length - 2 : 0;
    add(strokes, m);
    line(strokes[strokes.length - 1], from);
  }
  redraw();
  send({ a: 'sync' });

  if (v.mine) {
    let active = false, buf = [], timer;
    const flush = () => { clearTimeout(timer); timer = 0; if (buf.length) { send({ a: 'seg', n, c: ink, w: size, p: buf }); buf = []; } };
    const point = e => {
      const r = cv.getBoundingClientRect(), lim = (x, hi) => Math.max(0, Math.min(hi, Math.round(x)));
      const p = [lim((e.clientX - r.left) / r.width * W, W), lim((e.clientY - r.top) / r.height * H, H)];
      extend({ n, c: ink, w: size, p });
      buf.push(...p);
      if (buf.length > 400) flush();
      timer ||= setTimeout(flush, 50);
    };
    cv.classList.add('mine');
    cv.onpointerdown = e => { if (!open || e.button) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { /* egal */ } active = true; point(e); };
    cv.onpointermove = e => { if (active && open) { const all = e.getCoalescedEvents?.() ?? []; (all.length ? all : [e]).forEach(point); } };
    cv.onpointerup = cv.onpointercancel = () => { if (active) { active = false; flush(); n++; } };
    const mark = () => {
      el.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.c === ink));
      el.querySelectorAll('[data-w]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.w === size));
    };
    mark();
    $('#tools', el).onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.c) ink = +b.dataset.c;
      if (b.dataset.w) size = +b.dataset.w;
      if (b.dataset.do) {
        flush(); n++;
        if (b.dataset.do === 'undo') strokes.pop(); else strokes = [];
        redraw();
        send({ a: b.dataset.do });
      }
      mark();
    };
  } else {
    $('#gf', el).onsubmit = e => { e.preventDefault(); const i = $('#guess', el); if (i.value.trim()) send({ a: 'guess', g: i.value }); i.value = ''; i.focus(); };
    if (matchMedia('(pointer:fine)').matches) $('#guess', el).focus();
  }

  return {
    update(v) {
      open = v.phase === 'draw';
      $('#who', el).textContent = `Runde ${v.round} von ${v.rounds}: ` + (v.mine ? 'Du malst' : `${v.drawer} malt`);
      put($('#word', el), v.word ? html`<b>${v.word}</b>` : html`${v.mask.map(c => c === ' ' ? html`<i class="gap"></i>` : html`<i>${c === '_' ? '' : c}</i>`)}<small>${v.mask.filter(c => c !== ' ').length}</small>`);
      const log = $('#log', el);
      put(log, v.log.length ? html`${v.log.map(l => l.ok ? html`<p class="ok">${l.name} hat es erraten!</p>` : html`<p><b>${l.name}</b> ${l.g}</p>`)}` : html`<p class="muted">Hier stehen gleich die Tipps.</p>`);
      log.scrollTop = log.scrollHeight;
      if (!v.mine) {
        const i = $('#guess', el);
        i.disabled = !v.can;
        i.placeholder = v.can ? 'Was ist das?' : v.phase === 'draw' ? 'Richtig! Warte auf die anderen' : 'Zeit ist um';
      }
      const gains = $('#gains', el);
      gains.hidden = !v.gains;
      if (v.gains) put(gains, html`<p>Das war</p><h2>${v.word}</h2>${v.gains.length ? v.gains.map(x => html`<p>${x.name} <b>+${x.p}</b></p>`) : html`<p>Niemand hat es erraten.</p>`}`);
    },
    event(ev) {
      if (ev.k === 'all') { strokes = ev.strokes; n = strokes.reduce((m, s) => Math.max(m, s.n), 0) + 1; redraw(); }
      if (ev.k === 'seg') extend(ev);
      if (ev.k === 'undo') { strokes.pop(); redraw(); }
      if (ev.k === 'clear') { strokes = []; redraw(); }
    },
  };
}

export default {
  id: 'malen', name: 'Montagsmaler', color: 0, min: 2,
  desc: 'Einer malt, alle anderen raten um die Wette.',
  how: 'Wer malt, sucht sich eins von drei Wörtern aus. Je schneller ihr es erratet, desto mehr Punkte gibt es. Der Maler bekommt für jeden richtigen Tipp 25 Punkte.',
  settings: [
    { key: 'rounds', label: 'Runden', options: [[1, '1'], [2, '2'], [3, '3']], def: 2 },
    { key: 'time', label: 'Zeit zum Malen', options: [[50, '50 Sek.'], [80, '80 Sek.'], [120, '120 Sek.']], def: 80 },
  ],
  create, mount,
};
