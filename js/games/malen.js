import { html, put, $, shuffle, text, norm, distance } from '../util.js';
import { DRAW_WORDS } from './woerter.js';
import { sound } from '../sauger/ton.js';

// Palette in zwei Gruppen. Im Netz steht immer der Farbwert selbst (#rrggbb), so sehen alle genau denselben Ton.
const PALETTE = [
  ['Basis', [['#14131a', 'Schwarz'], ['#3a3d46', 'Anthrazit'], ['#ffffff', 'Weiß'], ['#ff6a13', 'Neon-Orange'],
    ['#6fe01e', 'Toxic-Grün'], ['#e3211c', 'Signal-Rot'], ['#1f4fd8', 'Kobalt'], ['#ffd91f', 'Gelb']]],
  ['Zwischentöne', [['#ffe0c7', 'Pfirsich'], ['#f5c9a0', 'Haut hell'], ['#d99a6c', 'Haut mittel'], ['#8d5a3a', 'Haut dunkel'],
    ['#c9a06a', 'Karton'], ['#9a6536', 'Holz'], ['#6f431f', 'Braun'], ['#45291a', 'Dunkelbraun'],
    ['#9fe8c9', 'Mint'], ['#2fc4bf', 'Türkis'], ['#0d6f7d', 'Petrol'], ['#15703a', 'Dunkelgrün'],
    ['#8cc9f7', 'Hellblau'], ['#1b2c66', 'Marineblau'], ['#7331b8', 'Violett'], ['#bd9cf0', 'Flieder'],
    ['#d81b84', 'Magenta'], ['#f792c0', 'Rosa'], ['#ff7f6b', 'Koralle'], ['#8a1530', 'Weinrot'],
    ['#e0a60f', 'Gold'], ['#b5781b', 'Ocker'], ['#64748b', 'Slate'], ['#c3c7d0', 'Hellgrau']]],
];
const INK_NAMES = new Map(PALETTE.flatMap(([, list]) => list));
export const INKS = [...INK_NAMES.keys()];
const isHex = c => typeof c === 'string' && /^#[0-9a-f]{6}$/.test(c);
const inkName = c => INK_NAMES.get(c) ?? 'Eigener Ton';
const SIZES = [5, 14, 36];
const RECENT = 6; // so viele zuletzt benutzte Farben
const PEN = 0, MARKER = 1, RUBBER = 2;
const SHAPES = ['line', 'rect', 'oval'];
const W = 1000, H = 700, TOL = 48, SAME = 6;
// Obergrenzen pro Bild: Punktezahlen, gemalte Länge, Schritte, Füllungen
const MAX_VALUES = 50000, MAX_LENGTH = 200000, MAX_OPS = 1500, MAX_FILLS = 150, CHUNK = 400;

// ---- Bildverlauf (Gastgeber und Geräte führen ihn gleich) ----
const copy = op => (op.p ? { ...op, p: [...op.p] } : { ...op });
const joins = (op, m) => m.k === 'seg' && op?.k === 's' && op.n === m.n && op.c === m.c && op.w === m.w && op.t === (m.t || 0);

// Wendet eine Änderung an. Liefert { op, from } für neu zu Zeichnendes, true nach Rückgängig, null wenn nichts passiert.
function edit(book, m) {
  const { ops, redo } = book;
  const last = ops[ops.length - 1];
  if (m.k === 'undo') return ops.length ? (redo.push(ops.pop()), true) : null;
  if (m.k === 'redo') {
    if (!redo.length) return null;
    ops.push(redo.pop());
    return { op: ops[ops.length - 1], from: 0 };
  }
  if (m.k === 'clear' && (!last || last.k === 'clear')) return null;
  book.redo = [];
  if (joins(last, m)) {
    const from = last.p.length;
    last.p.push(...m.p);
    return { op: last, from };
  }
  const op = m.k === 'seg' ? { k: 's', n: m.n, c: m.c, w: m.w, t: m.t || 0, p: [...m.p] }
    : m.k === 'shape' ? { k: m.s, n: m.n, c: m.c, w: m.w, p: [...m.p] }
      : m.k === 'fill' ? { k: 'fill', n: m.n, c: m.c, p: [...m.p] }
        : { k: 'clear', n: m.n };
  ops.push(op);
  return { op, from: 0 };
}

// ---- Eigener Rasterer: nur Grundrechenarten und Wurzel, damit jedes Gerät pixelgleich malt ----
const WHITE = 0xffffffff;
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const hexOf = p => '#' + [p & 255, p >>> 8 & 255, p >>> 16 & 255].map(v => v.toString(16).padStart(2, '0')).join('');
const pack = (r, g, b) => (0xff000000 | b << 16 | g << 8 | r) >>> 0;
const diff = (a, b) => Math.max(Math.abs((a & 255) - (b & 255)), Math.abs((a >>> 8 & 255) - (b >>> 8 & 255)), Math.abs((a >>> 16 & 255) - (b >>> 16 & 255)));

function outline(kind, [x1, y1, x2, y2]) {
  if (kind === 'line') return [x1, y1, x2, y2];
  if (kind === 'rect') return [x1, y1, x2, y1, x2, y2, x1, y2, x1, y1];
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2, out = [];
  // Kreis ohne Sinus: rationale Parameterform je Viertel
  const quarter = [];
  for (let i = 0; i < 24; i++) { const t = i / 24, d = 1 + t * t; quarter.push([(1 - t * t) / d, 2 * t / d]); }
  for (let q = 0; q < 4; q++) {
    for (const [a, b] of quarter) {
      const [u, v] = q === 0 ? [a, b] : q === 1 ? [-b, a] : q === 2 ? [-a, -b] : [b, -a];
      out.push(cx + u * rx, cy + v * ry);
    }
  }
  out.push(out[0], out[1]);
  return out;
}

// Gemalt und gefüllt wird immer auf 1000 × 700, egal wie groß oder scharf (devicePixelRatio) der Bildschirm ist.
// So füllt der Eimer bei allen dieselben Pixel. Auf Bildschirmgröße bringt das Blatt erst der Browser.
export function surface() {
  const px = new Uint32Array(W * H).fill(WHITE);
  const under = new Uint32Array(W * H), mask = new Uint8Array(W * H);
  let used = null, dirty = null;
  const grow = (b, x0, y0, x1, y1) => b ? [Math.min(b[0], x0), Math.min(b[1], y0), Math.max(b[2], x1), Math.max(b[3], y1)] : [x0, y0, x1, y1];
  const all = () => { dirty = [0, 0, W - 1, H - 1]; };

  // Neuer Strich: Maske leeren. Sie merkt sich die Deckung, damit Teilstücke sich nicht doppelt färben.
  function begin() {
    if (used) for (let y = used[1]; y <= used[3]; y++) mask.fill(0, y * W + used[0], y * W + used[2] + 1);
    used = null;
  }
  function piece(ax, ay, bx, by, r, [cr, cg, cb], alpha) {
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r - 1)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + r + 1));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - r - 1)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + r + 1));
    if (x0 > x1 || y0 > y1) return;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, outer = (r + 0.5) * (r + 0.5), inner = (r - 0.5) * (r - 0.5);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const ux = x + 0.5 - ax, uy = y + 0.5 - ay;
        const t = l2 ? Math.max(0, Math.min(1, (ux * dx + uy * dy) / l2)) : 0;
        const ex = ux - t * dx, ey = uy - t * dy, q = ex * ex + ey * ey;
        if (q >= outer) continue;
        const cov = q <= inner ? 255 : Math.round((r + 0.5 - Math.sqrt(q)) * 255);
        const i = y * W + x;
        if (cov <= mask[i]) continue;
        if (!mask[i]) under[i] = px[i];
        mask[i] = cov;
        const a = Math.round(cov * alpha), u = under[i], k = 255 - a;
        px[i] = pack(((u & 255) * k + cr * a + 127) / 255 | 0, ((u >>> 8 & 255) * k + cg * a + 127) / 255 | 0, ((u >>> 16 & 255) * k + cb * a + 127) / 255 | 0);
      }
    }
    used = grow(used, x0, y0, x1, y1);
    dirty = grow(dirty, x0, y0, x1, y1);
  }
  function segment(ax, ay, bx, by, r, col, alpha) {
    // In kurze Stücke teilen, sonst kostet eine lange Schräge das ganze Blatt
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / 48));
    for (let i = 0; i < n; i++) {
      piece(ax + (bx - ax) * i / n, ay + (by - ay) * i / n, ax + (bx - ax) * (i + 1) / n, ay + (by - ay) * (i + 1) / n, r, col, alpha);
    }
  }

  function fill(sx, sy, col) {
    const target = px[sy * W + sx], paint = pack(...col);
    if (diff(target, paint) <= 2) return;
    const done = new Uint8Array(W * H), spans = [], stack = [sx, sy];
    // Ähnliche Farbflächen (Pfirsich neben Haut) sind eigene Flächen, nur die weichen Ränder dazwischen gehören dazu
    const flat = i => { const p = px[i], x = i % W; return (x > 0 && px[i - 1] === p || x < W - 1 && px[i + 1] === p) && (i >= W && px[i - W] === p || i < W * (H - 1) && px[i + W] === p); };
    const free = i => { if (done[i]) return false; const d = diff(px[i], target); return d <= SAME || d <= TOL && !flat(i); };
    while (stack.length) {
      const y = stack.pop(), x = stack.pop(), row = y * W;
      if (!free(row + x)) continue;
      let l = x, r = x;
      while (l > 0 && free(row + l - 1)) l--;
      while (r < W - 1 && free(row + r + 1)) r++;
      done.fill(1, row + l, row + r + 1);
      spans.push(l, r, y);
      for (const ny of [y - 1, y + 1]) {
        if (ny < 0 || ny >= H) continue;
        for (let i = l, run = false; i <= r; i++) {
          const f = free(ny * W + i);
          if (f && !run) stack.push(i, ny);
          run = f;
        }
      }
    }
    // Geglättete Ränder: den Untergrund-Anteil der Randpixel mit umfärben, sonst bleibt ein heller Saum
    const edge = new Map();
    const around = (i, fn) => { const x = i % W; if (x > 0) fn(i - 1); if (x < W - 1) fn(i + 1); if (i >= W) fn(i - W); if (i < W * (H - 1)) fn(i + W); };
    const soften = i => {
      if (done[i] === 1 || edge.has(i)) return;
      const d = diff(px[i], target);
      let far = d;
      around(i, q => { if (done[q] !== 1) far = Math.max(far, diff(px[q], target)); });
      if (far <= d + 8) return;
      const k = 1 - d / far;
      const mix = s => Math.max(0, Math.min(255, Math.round((px[i] >>> s & 255) + ((paint >>> s & 255) - (target >>> s & 255)) * k)));
      edge.set(i, pack(mix(0), mix(8), mix(16)));
    };
    for (let s = 0; s < spans.length; s += 3) {
      const l = spans[s], r = spans[s + 1], y = spans[s + 2], row = y * W;
      for (let i = row + l; i <= row + r; i++) around(i, soften);
      dirty = grow(dirty, Math.max(0, l - 1), Math.max(0, y - 1), Math.min(W - 1, r + 1), Math.min(H - 1, y + 1));
    }
    for (let s = 0; s < spans.length; s += 3) px.fill(paint, spans[s + 2] * W + spans[s], spans[s + 2] * W + spans[s + 1] + 1);
    for (const [i, v] of edge) px[i] = v;
  }

  return {
    px,
    reset(data) { if (data) px.set(data); else px.fill(WHITE); begin(); all(); },
    draw(op, from = 0) {
      if (op.k === 'clear') { px.fill(WHITE); all(); return; }
      if (op.k === 'fill') { fill(op.p[0], op.p[1], rgb(op.c)); return; }
      if (from === 0) begin();
      const shape = op.k !== 's';
      const col = op.t === RUBBER ? [255, 255, 255] : rgb(op.c);
      const r = SIZES[op.w] * (!shape && op.t ? 2 : 1) / 2, alpha = op.t === MARKER ? 0.4 : 1;
      const p = shape ? outline(op.k, op.p) : op.p;
      if (p.length === 2) segment(p[0], p[1], p[0], p[1], r, col, alpha);
      for (let i = Math.max(2, from); i < p.length; i += 2) segment(p[i - 2], p[i - 1], p[i], p[i + 1], r, col, alpha);
    },
    takeDirty() { const d = dirty; dirty = null; return d; },
  };
}

// Sichtbares Blatt: Verlauf, Zwischenstände für schnelles Rückgängig, Ausgabe auf die Leinwand
function painter(canvas, changed) {
  const s = surface(), g = canvas.getContext('2d');
  const img = new ImageData(new Uint8ClampedArray(s.px.buffer), W, H);
  let book = { ops: [], redo: [] }, saves = [], cost = 0, stale = false, raf = 0;
  const weight = op => (op.k === 'fill' ? 4 : 1);

  function rebuild() {
    if (!stale) return;
    stale = false;
    const { ops } = book;
    saves = saves.filter(c => c.len < ops.length);
    const from = saves[saves.length - 1];
    s.reset(from?.data);
    cost = 0;
    for (let i = from?.len ?? 0; i < ops.length; i++) { s.draw(ops[i]); cost += weight(ops[i]); }
  }
  function show() {
    raf = 0;
    rebuild();
    const d = s.takeDirty();
    if (d) g.putImageData(img, 0, 0, d[0], d[1], d[2] - d[0] + 1, d[3] - d[1] + 1);
  }
  const later = () => { raf ||= requestAnimationFrame(show); };
  g.putImageData(img, 0, 0);

  return {
    get ops() { return book.ops; },
    get redo() { return book.redo; },
    colorAt: (x, y) => { rebuild(); return hexOf(s.px[y * W + x]); },
    apply(m) {
      if (m.k === 'undo') {
        if (!edit(book, m)) return;
        saves = saves.filter(c => c.len < book.ops.length);
        stale = true;
      } else {
        rebuild();
        const more = joins(book.ops[book.ops.length - 1], m);
        if (more) saves = saves.filter(c => c.len < book.ops.length);
        else if (cost >= 8) {
          saves.push({ len: book.ops.length, data: s.px.slice() });
          if (saves.length > 12) saves = saves.filter((c, i) => i % 2);
          cost = 0;
        }
        const res = edit(book, m);
        if (!res) return;
        s.draw(res.op, res.from);
        if (!more) cost += weight(res.op);
      }
      later();
      changed();
    },
    load(ops, redo = []) {
      book = { ops: ops.map(copy), redo: redo.map(copy) };
      saves = [];
      stale = true;
      later();
      changed();
    },
  };
}

// ---- Gastgeber ----
const ownWords = raw => {
  const seen = new Set();
  return String(raw ?? '').slice(0, 400).split(/[,;\n]/).map(w => text(w, 24))
    .filter(w => { const k = norm(w); return k.length > 1 && !seen.has(k) && seen.add(k); });
};

// Zu nah, um es allen zu zeigen?
export const close = (a, b) => a.includes(b) || (b.length === 3 && a.length >= 3 && distance(a, b) === 1) || (b.length > 3 && (distance(a, b) <= (b.length >= 8 ? 2 : 1) || (a.length >= 4 && a.length >= b.length * 0.6 && b.includes(a))));

function create(ctx, s) {
  const jetzt = ctx.now ?? Date.now;
  const order = shuffle(ctx.online());
  const count = [3, 5].includes(s.pickn) ? s.pickn : 4;
  const own = ownWords(s.words);
  const onlyOwn = s.only === 1 && own.length > 0;
  const builtin = DRAW_WORDS.filter(w => !own.some(o => norm(o) === norm(w)));
  let deck = shuffle(builtin), ownDeck = shuffle(own);
  const totals = new Map(), lastGuess = new Map(), lastSync = new Map();
  let round = 1, idx = -1, turn = 0, phase, drawer, word, choices, book, guessed, liked, earned, log, shown, budget, bucket, resync;

  function deal() {
    if (onlyOwn) {
      if (ownDeck.length < Math.min(count, own.length)) ownDeck = shuffle(own);
      return ownDeck.splice(0, count);
    }
    // Eigene Wörter sollen auch wirklich drankommen
    const mixed = ownDeck.splice(0, count === 5 ? 2 : 1);
    if (deck.length < count) deck = shuffle(builtin);
    return shuffle([...mixed, ...deck.splice(0, count - mixed.length)]);
  }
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
    choices = deal();
    phase = 'pick';
    book = { ops: [], redo: [] }; guessed = new Map(); liked = new Set(); earned = 0; log = []; shown = new Set();
    budget = { values: 0, length: 0, ops: 0, fills: 0, told: false };
    bucket = { left: 150, at: jetzt() };
    resync = false;
    ctx.phase(15000, () => draw(0));
  }
  function draw(i) {
    word = choices[i];
    if (!onlyOwn) ownDeck.push(...choices.filter(w => w !== word && own.includes(w)));
    phase = 'draw';
    const ms = s.time * 1000;
    ctx.phase(ms, reveal);
    if (s.hints === 0) return;
    const letters = [...word].map((c, k) => k).filter(k => /[\p{L}\p{N}]/u.test([...word][k]));
    const hints = shuffle(letters).slice(0, Math.min(3, Math.floor(letters.length / 3)));
    hints.forEach((k, n) => ctx.also(ms * (0.45 + n * 0.18), () => shown.add(k)));
  }
  function reveal() { phase = 'reveal'; resync = false; ctx.phase(7000, next); }
  const guessers = () => ctx.online().filter(id => id !== drawer);
  const done = () => guessers().length > 0 && guessers().every(id => guessed.has(id));
  const give = (id, n) => { ctx.score(id, n); totals.set(id, (totals.get(id) ?? 0) + n); };

  function guess(pid, raw) {
    const g = text(raw, 60);
    if (!g || pid === drawer || guessed.has(pid) || jetzt() - (lastGuess.get(pid) ?? -1000) < 300) return;
    lastGuess.set(pid, jetzt());
    const a = norm(g), b = norm(word);
    if (a === b) {
      const pts = 50 + Math.round(50 * ctx.left() / (s.time * 1000));
      guessed.set(pid, pts);
      give(pid, pts);
      give(drawer, 25);
      earned += 25;
      log.push({ id: pid, ok: true });
      if (done()) reveal();
    } else {
      const near = b.length > 0 && close(a, b);
      log.push({ id: pid, g, near });
      if (near) ctx.to(pid, { k: 'toast', text: `„${g}“ ist ganz nah dran!` });
    }
    log = log.slice(-60);
    ctx.update();
  }

  const whole = () => ({ k: 'all', strokes: book.ops.map(copy), redo: book.redo.map(copy) });
  // Hat der Gastgeber etwas abgelehnt, bekommt der Maler das gültige Bild zurück
  function correct() {
    if (resync) return;
    resync = true;
    ctx.also(600, () => { resync = false; ctx.to(drawer, whole()); });
  }

  // Prüft eine Zeichennachricht und baut sie neu auf, damit nichts Fremdes durchgereicht wird
  function clean(m) {
    const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    const points = (p, min, max) => Array.isArray(p) && p.length >= min && p.length <= max && p.length % 2 === 0 && p.every(v => int(v, -200, 1200));
    const k = m.a;
    if (k === 'undo' || k === 'redo') return { k };
    if (!int(m.n, 0, 1e9)) return null;
    if (k === 'clear') return { k, n: m.n };
    if (!isHex(m.c)) return null;
    if (k === 'fill') return points(m.p, 2, 2) && int(m.p[0], 0, W - 1) && int(m.p[1], 0, H - 1) ? { k, n: m.n, c: m.c, p: [...m.p] } : null;
    if (!int(m.w, 0, SIZES.length - 1)) return null;
    if (k === 'shape') return SHAPES.includes(m.s) && points(m.p, 4, 4) ? { k, s: m.s, n: m.n, c: m.c, w: m.w, p: [...m.p] } : null;
    const t = m.t === undefined ? PEN : m.t;
    return k === 'seg' && int(t, PEN, RUBBER) && points(m.p, 2, CHUNK) ? { k, n: m.n, c: m.c, w: m.w, t, p: [...m.p] } : null;
  }

  function paint(pid, m) {
    if (pid !== drawer || phase !== 'draw') return;
    const now = jetzt();
    bucket.left = Math.min(150, bucket.left + (now - bucket.at) * 0.06);
    bucket.at = now;
    const price = m.a === 'seg' || m.a === 'shape' ? 1 : 4;
    if (bucket.left < price) return correct();
    bucket.left -= price;
    const op = clean(m);
    if (!op) return correct();
    if (op.p) {
      const last = book.ops[book.ops.length - 1], more = joins(last, op);
      const p = op.k === 'shape' ? outline(op.s, op.p) : more ? [...last.p.slice(-2), ...op.p] : op.p;
      let length = 0;
      if (op.k !== 'fill') for (let i = 2; i < p.length; i += 2) length += Math.abs(p[i] - p[i - 2]) + Math.abs(p[i + 1] - p[i - 1]);
      const fresh = more ? 0 : 1, fills = op.k === 'fill' ? 1 : 0;
      if (budget.values + op.p.length > MAX_VALUES || budget.length + length > MAX_LENGTH || budget.ops + fresh > MAX_OPS || budget.fills + fills > MAX_FILLS) {
        if (!budget.told) ctx.to(pid, { k: 'toast', text: 'Das Blatt ist voll.' });
        budget.told = true;
        return correct();
      }
      budget.values += op.p.length; budget.length += length; budget.ops += fresh; budget.fills += fills;
    }
    if (edit(book, op)) ctx.emit(op, pid);
  }

  next();
  return {
    act(pid, m) {
      if (m.a === 'pick') {
        if (pid === drawer && phase === 'pick' && Number.isInteger(m.i) && m.i >= 0 && m.i < choices.length) { draw(m.i); ctx.update(); }
      } else if (m.a === 'guess') { if (phase === 'draw') guess(pid, m.g); } else if (m.a === 'like') {
        if (phase === 'pick' || pid === drawer || liked.has(pid) || !ctx.online().includes(pid)) return;
        liked.add(pid);
        give(drawer, 5);
        earned += 5;
        ctx.update();
      } else if (m.a === 'sync') {
        if (Date.now() - (lastSync.get(pid) ?? -1000) < 500) return;
        lastSync.set(pid, Date.now());
        ctx.to(pid, whole());
      } else if (['seg', 'shape', 'fill', 'undo', 'redo', 'clear'].includes(m.a)) paint(pid, m);
    },
    changed() {
      if (phase === 'draw' && (done() || !ctx.isOnline(drawer))) reveal();
      else if (phase === 'pick' && !ctx.isOnline(drawer)) next();
    },
    view(pid) {
      const mine = pid === drawer, open = mine || phase === 'reveal' || guessed.has(pid);
      const here = ctx.online().includes(pid);
      const gain = (id, p, isDrawer) => ({ id, name: ctx.name(id), p, total: totals.get(id) ?? 0, draw: isDrawer });
      return {
        key: turn + (phase === 'pick' ? 'p' : 'd'), phase, round, rounds: s.rounds, mine, drawer: ctx.name(drawer), drawerId: drawer, watch: !here,
        choices: mine && phase === 'pick' ? choices : null,
        word: phase === 'pick' ? null : open ? word : null,
        mask: phase === 'pick' ? null : [...word].map((c, k) => /[\p{L}\p{N}]/u.test(c) && !shown.has(k) ? '_' : c),
        can: here && !mine && phase === 'draw' && !guessed.has(pid),
        log: log.filter(l => !l.near || l.id === pid).slice(-40).map(l => ({ id: l.id, name: ctx.name(l.id), g: l.g, ok: l.ok, near: l.near })),
        gains: phase === 'reveal' ? [...[...guessed].map(([id, p]) => gain(id, p, false)), ...(earned ? [gain(drawer, earned, true)] : [])] : null,
        me: pid, got: [...guessed.keys()], likes: liked.size, liked: liked.has(pid), canLike: here && !mine && phase !== 'pick' && !liked.has(pid),
      };
    },
  };
}

// ---- Oberfläche ----
const icon = body => html`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const TOOLS = [
  ['pen', 'Stift', 'b', icon(html`<path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/>`)],
  ['marker', 'Marker', 'm', icon(html`<path d="M9 14l-2 4h5l2-2zM9 14l8-10 4 4-7 8M3 21h9"/>`)],
  ['fill', 'Füllen', 'f', icon(html`<path d="M5 11l7-7 7 7-7 7zM5 11h14M12 4V2"/><path d="M20 15s2 3 2 4a2 2 0 01-4 0c0-1 2-4 2-4z"/>`)],
  ['rubber', 'Radierer', 'e', icon(html`<path d="M4 15l9-10 7 7-7 8H9zM9 10l7 7M13 20h8"/>`)],
  ['line', 'Linie', 'l', icon(html`<path d="M5 19L19 5"/>`)],
  ['rect', 'Rechteck', 'r', icon(html`<path d="M4 6h16v12H4z"/>`)],
  ['oval', 'Ellipse', 'o', icon(html`<ellipse cx="12" cy="12" rx="9" ry="7"/>`)],
  ['pick', 'Pipette', 'i', icon(html`<path d="M4 20l1-4 9-9 3 3-9 9zM13 4l7 7M16 7l3-4 2 2-4 3"/>`)],
];
const ICON_UNDO = icon(html`<path d="M9 7L4 12l5 5M4 12h10a6 6 0 016 6"/>`);
const ICON_REDO = icon(html`<path d="M15 7l5 5-5 5M20 12H10a6 6 0 00-6 6"/>`);
const ICON_CLEAR = icon(html`<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>`);
const ICON_THUMB = icon(html`<path d="M7 11v9H3v-9zM7 11l5-8c2 0 3 1.500 2 4l-.500 2H19c2 0 2.500 1.500 2 3l-2 7c-.300 1-1 1.500-2 1.500H7"/>`);
const PANELS = [['tool', 'Werkzeug'], ['size', 'Strichstärke']];
const prefs = { tool: 'pen', c: INKS[0], w: 1, recent: [] }; // bleibt von Bild zu Bild

const ink = (c, label = '') => html`<button type="button" class="malen-ink" data-c="${c}" style="--i:${c}" title="${inkName(c)}" aria-label="${label}${inkName(c)}"></button>`;

// Eine flache Leiste. Ist sie schmal, klappen Werkzeuge und Stärken nach oben auf.
function toolbar() {
  return html`<div class="malen-tools" id="malen-tools" data-open="" role="toolbar" aria-label="Malwerkzeuge">
    ${PANELS.map(([p, l]) => html`<button type="button" class="malen-b malen-toggle" data-panel="${p}" aria-label="${l} wählen" aria-expanded="false"></button>`)}
    <div class="malen-group malen-kinds" data-p="tool">${TOOLS.map(([id, l, k, svg]) => html`<button type="button" class="malen-b" data-tool="${id}" title="${l} (${k.toUpperCase()})" aria-label="${l}">${svg}</button>`)}</div>
    <div class="malen-group malen-sizes" data-p="size">${SIZES.map((w, i) => html`<button type="button" class="malen-b" data-w="${i}" title="${['Dünn', 'Mittel', 'Dick'][i]} (${i + 1})" aria-label="Strichstärke ${['dünn', 'mittel', 'dick'][i]}"><i class="malen-dot malen-d${i}"></i></button>`)}</div>
    <div class="malen-group malen-acts">
      <button type="button" class="malen-b" data-do="undo" title="Rückgängig (Strg+Z)" aria-label="Rückgängig">${ICON_UNDO}</button>
      <button type="button" class="malen-b" data-do="redo" title="Wiederholen (Strg+Y)" aria-label="Wiederholen">${ICON_REDO}</button>
      <button type="button" class="malen-b" data-do="clear" title="Alles löschen (lässt sich rückgängig machen)" aria-label="Alles löschen">${ICON_CLEAR}</button>
    </div>
    <div class="malen-group malen-paint">
      <button type="button" class="malen-b malen-more" data-panel="color" title="Mehr Farben" aria-label="Mehr Farben zeigen" aria-expanded="false"><i class="malen-swatch"></i><span>Mehr Farben</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <div class="malen-quick" role="group" aria-label="Grundfarben">${PALETTE[0][1].map(([c]) => ink(c))}</div>
      <div class="malen-recent" role="group" aria-label="Zuletzt benutzte Farben"></div>
    </div>
    <div class="malen-colors" data-p="color">
      ${PALETTE.map(([name, list]) => html`<div class="malen-inks" role="group" aria-label="${name}"><small>${name}</small><div>${list.map(([c]) => ink(c))}</div></div>`)}
      <div class="malen-inks malen-last" role="group" aria-label="Zuletzt benutzte Farben"><small>Zuletzt</small><div></div></div>
    </div>
  </div>`;
}

function mount(el, v, send, ui) {
  const fig = id => ui?.fig?.(id, { cls: 'malen-fig' });
  put(ui.hud, html`<p id="malen-who" class="hud-who"></p><div id="malen-word" class="malen-word"></div>`);
  const who = v => html`<small>Runde ${v.round} von ${v.rounds}</small><b>${v.mine ? 'Du malst' : `${v.drawer} malt`}</b>`;
  if (v.phase === 'pick') {
    put($('#malen-who'), who(v));
    put(ui.panel, html`<div class="malen-chat"><div class="malen-log"><p class="muted">${v.mine ? 'Hier siehst du gleich, was die anderen tippen.' : 'Hier rätst du gleich mit.'}</p></div></div>`);
    put(el, v.mine
      ? html`<div class="center"><h2>Was willst du malen?</h2><div class="row malen-words">${v.choices.map((w, i) => html`<button class="btn big malen-word-btn" data-i="${i}">${w}</button>`)}</div></div>`
      : html`<div class="center">${v.drawerId && fig(v.drawerId)}<h2>${v.drawer} sucht sich ein Wort aus</h2><p>Gleich geht es los.</p></div>`);
    el.onclick = e => { const b = e.target.closest('[data-i]'); if (b) send({ a: 'pick', i: +b.dataset.i }); };
    return {};
  }
  put(el, html`<div class="malen-main">
      <div class="malen-easel"><div class="malen-sheet">
        <canvas id="malen-cv" width="${W}" height="${H}" aria-label="Zeichenfläche"></canvas>
        ${v.mine && html`<canvas id="malen-over" class="malen-over" width="${W}" height="${H}" aria-hidden="true"></canvas><i id="malen-cursor" class="malen-cursor" hidden></i>`}
        <div id="malen-gains" class="malen-gains" hidden></div>
      </div></div>
      <div class="malen-dock">${v.mine ? toolbar()
        : html`<button type="button" id="malen-like" class="btn quiet">${ICON_THUMB} Daumen hoch</button>`}<p id="malen-likes" class="malen-likes" aria-live="polite"></p></div>
    </div>`);
  put(ui.panel, html`<div class="malen-chat">
      <div id="malen-log" class="malen-log" role="log" aria-live="polite" aria-label="Tipps"></div>
      ${!v.mine && html`<form id="malen-form" class="malen-form"><input id="malen-guess" maxlength="60" autocomplete="off" enterkeyhint="send" placeholder="Dein Tipp" aria-label="Dein Tipp"><button class="btn">Raten</button></form>`}
    </div>`);

  const cv = $('#malen-cv', el);
  let open = v.phase === 'draw', n = 1, finish = () => {};
  let buttons = () => {};
  const sheet = painter(cv, () => buttons());
  const newest = () => { n = [...sheet.ops, ...sheet.redo].reduce((m, o) => Math.max(m, o.n || 0), 0) + 1; };
  queueMicrotask(() => send({ a: 'sync' })); // auch Zuschauer dürfen nach dem Bild fragen

  if (v.mine) {
    const over = $('#malen-over', el), og = over.getContext('2d'), ring = $('#malen-cursor', el), tools = $('#malen-tools', el);
    let act = null, buf = [], style = null, timer = 0, before = 'pen';

    const flush = () => {
      clearTimeout(timer);
      timer = 0;
      while (buf.length) send({ a: 'seg', ...style, p: buf.splice(0, CHUNK) });
    };
    const add = pts => {
      sheet.apply({ k: 'seg', ...style, p: pts });
      buf.push(...pts);
      if (buf.length >= CHUNK) flush();
      timer ||= setTimeout(flush, 50);
    };
    const at = e => {
      const r = cv.getBoundingClientRect(), lim = (x, hi) => Math.max(0, Math.min(hi, Math.round(x)));
      return [lim((e.clientX - r.left) / r.width * W, W - 1), lim((e.clientY - r.top) / r.height * H, H - 1)];
    };
    const used = c => {
      prefs.recent = [c, ...prefs.recent.filter(x => x !== c)].slice(0, RECENT);
      recent();
    };
    const recent = () => {
      const list = html`${Array.from({ length: RECENT }, (_, i) => prefs.recent[i] ? ink(prefs.recent[i], 'Zuletzt benutzt: ') : html`<i class="malen-ink malen-free"></i>`)}`;
      put($('.malen-recent', tools), list);
      put($('.malen-last div', tools), list);
      mark();
    };

    // Glättung: Kurven durch die Mitten der Mauspunkte, verschickt wird schon die fertige Linie
    const smooth = p => {
      const [cx, cy] = act.last, [fx, fy] = act.mid;
      if (Math.abs(p[0] - cx) + Math.abs(p[1] - cy) < 3) return;
      const mx = (cx + p[0]) / 2, my = (cy + p[1]) / 2;
      const steps = Math.max(1, Math.ceil((Math.abs(cx - fx) + Math.abs(cy - fy) + Math.abs(mx - cx) + Math.abs(my - cy)) / 7));
      const out = [];
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, u = 1 - t;
        const x = Math.round(u * u * fx + 2 * u * t * cx + t * t * mx), y = Math.round(u * u * fy + 2 * u * t * cy + t * t * my);
        if (x !== act.tip[0] || y !== act.tip[1]) { out.push(x, y); act.tip = [x, y]; }
      }
      act.last = p;
      act.mid = [mx, my];
      if (out.length) add(out);
    };
    // Vorschau beim Ziehen einer Form
    const preview = () => {
      og.clearRect(0, 0, W, H);
      if (!act?.to) return;
      const p = outline(act.shape, [...act.from, ...act.to]);
      og.strokeStyle = style.c;
      og.lineWidth = SIZES[style.w];
      og.lineCap = og.lineJoin = 'round';
      og.beginPath();
      og.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) og.lineTo(p[i], p[i + 1]);
      og.stroke();
    };
    const squared = (e, from, to) => {
      if (!e.shiftKey || act.shape === 'line') return to;
      const d = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]));
      return [from[0] + Math.sign(to[0] - from[0]) * d, from[1] + Math.sign(to[1] - from[1]) * d];
    };

    finish = (cancel = false) => {
      if (!act) return;
      const a = act;
      if (a.shape) {
        act = null;
        preview();
        if (!cancel && open && a.to && Math.abs(a.to[0] - a.from[0]) + Math.abs(a.to[1] - a.from[1]) > 3) {
          const op = { ...style, p: [...a.from, ...a.to] };
          sheet.apply({ k: 'shape', s: a.shape, ...op });
          send({ a: 'shape', s: a.shape, ...op });
          used(style.c);
          n++;
        }
      } else {
        if (open && (a.last[0] !== a.tip[0] || a.last[1] !== a.tip[1])) add([...a.last]);
        act = null;
        flush();
        n++;
      }
    };

    const cursor = e => {
      const brush = !['fill', 'pick'].includes(prefs.tool);
      ring.hidden = !open || !brush || !e || e.pointerType === 'touch';
      cv.classList.toggle('malen-brush', brush);
      if (prefs.tool === 'pick') swatch(e && open && e.pointerType !== 'touch' ? sheet.colorAt(...at(e)) : prefs.c); // Vorschau unter der Pipette
      if (ring.hidden) return;
      const r = cv.getBoundingClientRect();
      const d = SIZES[prefs.w] * (prefs.tool === 'marker' || prefs.tool === 'rubber' ? 2 : 1);
      ring.style.width = Math.max(4, d * r.width / W) + 'px';
      ring.style.left = e.clientX - r.left + 'px';
      ring.style.top = e.clientY - r.top + 'px';
    };

    const swatch = c => {
      const b = $('.malen-more', tools);
      $('i', b).style.setProperty('--i', c);
      b.title = `Aktive Farbe: ${inkName(c)}. Klick zeigt mehr Farben`;
    };
    const mark = () => {
      tools.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === prefs.tool)));
      tools.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === prefs.c)));
      tools.querySelectorAll('[data-w]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.w === prefs.w)));
      const [, , , svg] = TOOLS.find(t => t[0] === prefs.tool);
      put($('[data-panel=tool]', el), svg);
      swatch(prefs.c);
      put($('[data-panel=size]', el), html`<i class="malen-dot malen-d${prefs.w}"></i>`);
    };
    const choose = tool => {
      finish();
      if (tool === 'pick' && prefs.tool !== 'pick') before = prefs.tool;
      prefs.tool = tool;
      mark();
      cursor();
    };
    const color = c => {
      prefs.c = c;
      if (prefs.tool === 'rubber' || prefs.tool === 'pick') prefs.tool = prefs.tool === 'pick' && before !== 'rubber' ? before : 'pen';
      mark();
    };
    const step = what => {
      if (!open) return;
      finish();
      if (what === 'undo' && !sheet.ops.length || what === 'redo' && !sheet.redo.length) return;
      if (what === 'clear') sound.wipe(); else sound.tool();
      sheet.apply({ k: what, n });
      send({ a: what, n });
      n++;
    };
    buttons = () => {
      const last = sheet.ops[sheet.ops.length - 1];
      $('[data-do=undo]', tools).disabled = !sheet.ops.length;
      $('[data-do=redo]', tools).disabled = !sheet.redo.length;
      $('[data-do=clear]', tools).disabled = !last || last.k === 'clear';
    };

    cv.classList.add('malen-mine');
    cv.onpointerdown = e => {
      if (!open || e.button || act) return;
      e.preventDefault();
      shut();
      const p = at(e), tool = prefs.tool;
      if (tool === 'pick') {
        const c = sheet.colorAt(...p); // genau der Ton vom Blatt, auch gemischte vom Marker
        sound.tool();
        color(c);
        used(c);
        return cursor(e);
      }
      if (tool === 'fill') {
        const m = { n, c: prefs.c, p };
        sheet.apply({ k: 'fill', ...m });
        send({ a: 'fill', ...m });
        used(prefs.c);
        n++;
        return;
      }
      try { cv.setPointerCapture(e.pointerId); } catch { /* egal */ }
      if (SHAPES.includes(tool)) {
        style = { n, c: prefs.c, w: prefs.w };
        act = { id: e.pointerId, shape: tool, from: p, to: null };
      } else {
        style = { n, c: prefs.c, w: prefs.w, t: tool === 'marker' ? MARKER : tool === 'rubber' ? RUBBER : PEN };
        act = { id: e.pointerId, last: p, mid: p, tip: p };
        add([...p]);
        if (tool !== 'rubber') used(prefs.c);
      }
    };
    cv.onpointermove = e => {
      cursor(e);
      if (!act || !open || e.pointerId !== act.id) return;
      if (act.shape) { act.to = squared(e, act.from, at(e)); preview(); return; }
      const all = e.getCoalescedEvents?.() ?? [];
      (all.length ? all : [e]).forEach(x => smooth(at(x)));
    };
    cv.onpointerup = e => { if (act && e.pointerId === act.id) finish(); };
    cv.onpointercancel = e => { if (act && e.pointerId === act.id) finish(true); };
    cv.onpointerleave = () => { ring.hidden = true; if (prefs.tool === 'pick') swatch(prefs.c); };
    cv.oncontextmenu = e => e.preventDefault();

    const shut = () => {
      tools.dataset.open = '';
      tools.querySelectorAll('[data-panel]').forEach(b => b.setAttribute('aria-expanded', 'false'));
    };
    tools.onclick = e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const d = b.dataset;
      if (d.panel) {
        const want = tools.dataset.open === d.panel ? '' : d.panel;
        shut();
        tools.dataset.open = want;
        b.setAttribute('aria-expanded', String(!!want));
        return;
      }
      if (d.tool || d.c || d.w) sound.tool();
      if (d.tool) choose(d.tool);
      if (d.c) { finish(); color(d.c); }
      if (d.w) { finish(); prefs.w = +d.w; mark(); }
      if (d.do) step(d.do);
      shut();
    };

    const key = e => {
      if (!cv.isConnected) return removeEventListener('keydown', key);
      if (!open || e.altKey || e.target.closest?.('input,textarea,select')) return;
      const k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (k !== 'z' && k !== 'y') return;
        e.preventDefault();
        return step(k === 'y' || e.shiftKey ? 'redo' : 'undo');
      }
      const tool = TOOLS.find(t => t[2] === k);
      if (e.key === 'Escape') shut();
      if (tool) { sound.tool(); choose(tool[0]); }
      else if (k >= '1' && k <= String(SIZES.length)) { sound.tool(); finish(); prefs.w = +k - 1; mark(); }
    };
    addEventListener('keydown', key);
    recent();
    mark();
    cursor();
    buttons();
  } else {
    $('#malen-form').onsubmit = e => {
      e.preventDefault();
      const i = $('#malen-guess');
      if (i.value.trim()) send({ a: 'guess', g: i.value });
      i.value = '';
      i.focus();
    };
    $('#malen-like', el).onclick = () => send({ a: 'like' });
    if (!v.watch && matchMedia('(pointer:fine)').matches) $('#malen-guess').focus();
  }

  // Nur neu schreiben, was sich geändert hat, sonst flackert die Liste und Screenreader lesen alles doppelt
  const seen = {};
  let hits = null;
  const set = (id, markup) => { if (seen[id] !== markup.s) { seen[id] = markup.s; put($('#' + id), markup); return true; } return false; };

  return {
    update(v) {
      if (open && v.phase !== 'draw') { open = false; finish(); }
      open = v.phase === 'draw';
      if (hits && v.got.length > hits.length) sound.ping(v.got.some(id => id === v.me && !hits.includes(id)));
      hits = v.got;
      set('malen-who', who(v));
      set('malen-word', v.word ? html`<b>${v.word}</b>`
        : html`${v.mask.map(c => c === ' ' ? html`<i class="malen-gap"></i>` : html`<i>${c === '_' ? '' : c}</i>`)}<small>${v.mask.filter(c => c !== ' ').length} Zeichen</small>`);
      const changed = set('malen-log', v.log.length ? html`${v.log.map(l => l.ok
        ? html`<p class="malen-ok">${l.id && fig(l.id)}<span><b>${l.name}</b> hat es erraten!</span></p>`
        : html`<p class="${l.near ? 'malen-near' : ''}">${l.id && fig(l.id)}<span><b>${l.name}</b> ${l.g}${l.near && html`<small>Ganz nah! Nur du siehst das.</small>`}</span></p>`)}`
        : html`<p class="muted">${v.watch ? 'Du schaust zu.' : 'Hier stehen gleich die Tipps.'}</p>`);
      if (changed) { const log = $('#malen-log'); log.scrollTop = log.scrollHeight; }

      if (v.mine) {
        $('#malen-tools', el).hidden = !open;
        set('malen-likes', v.likes ? html`${ICON_THUMB}<b>${v.likes}</b><span class="sr"> mal Daumen hoch</span>` : html``);
      } else {
        $('#malen-form').hidden = !!v.watch;
        const i = $('#malen-guess');
        i.disabled = !v.can;
        i.placeholder = v.can ? 'Dein Tipp' : v.phase === 'draw' ? 'Erraten!' : 'Vorbei';
        const like = $('#malen-like', el);
        like.hidden = !!v.watch;
        like.disabled = !v.canLike;
        like.setAttribute('aria-pressed', String(!!v.liked));
        set('malen-likes', html`${v.likes ? `${v.likes} mal Daumen hoch` : ''}`);
      }

      $('#malen-gains', el).hidden = !v.gains;
      if (v.gains) {
        set('malen-gains', html`<p>Das war <b class="malen-answer">${v.word}</b></p>
          ${v.gains.some(x => !x.draw) ? '' : html`<p>Niemand hat es erraten.</p>`}
          <ul>${[...v.gains].sort((a, b) => b.p - a.p).map(x => html`<li>${x.id && fig(x.id)}<b>${x.name}</b><strong>+${x.p}</strong><small>${x.draw ? 'fürs Malen' : ''}${x.total ? `${x.draw ? ', ' : ''}gesamt ${x.total}` : ''}</small></li>`)}</ul>`);
      }
    },
    event(ev) {
      if (ev.k === 'all') { sheet.load(ev.strokes, ev.redo); newest(); } else if (['seg', 'shape', 'fill', 'undo', 'redo', 'clear'].includes(ev.k)) sheet.apply(ev);
    },
  };
}

export default {
  id: 'malen', name: 'Montagsmaler', group: 'klassiker', color: 0, min: 2,
  desc: 'Einer malt, alle anderen raten um die Wette.',
  how: 'Wer malt, sucht sich ein Wort aus. Je schneller ihr es erratet, desto mehr Punkte gibt es. Der Maler bekommt 25 Punkte je richtigem Tipp und 5 je Daumen hoch.',
  steps: [['pinsel', 'Malen', 'Einer malt sein Wort'], ['rede', 'Raten', 'Alle tippen um die Wette'], ['stern', 'Punkten', 'Schnell sein bringt mehr']],
  settings: [
    { key: 'rounds', label: 'Runden', options: [[1, '1'], [2, '2'], [3, '3']], def: 2 },
    { key: 'time', label: 'Zeit zum Malen', options: [[50, '50 Sek.'], [80, '80 Sek.'], [120, '120 Sek.']], def: 80 },
    { key: 'pickn', label: 'Wörter zur Auswahl', options: [[3, '3'], [4, '4'], [5, '5']], def: 4 },
    { key: 'hints', label: 'Buchstaben-Hinweise', options: [[1, 'An'], [0, 'Aus']], def: 1 },
    { key: 'words', label: 'Eigene Wörter (mit Komma trennen)', text: true, secret: true, def: '' },
    { key: 'only', label: 'Nur eigene Wörter', options: [[0, 'Nein'], [1, 'Ja']], def: 0 },
  ],
  brief: ['seg', 'shape', 'fill', 'undo', 'redo', 'clear'], // zählt nur, bis der Nächste malt (js/host.js, Übergabe)
  still: ['seg', 'shape', 'fill', 'undo', 'redo', 'clear'], // ein angefangener Strich darf in der Pause noch ankommen
  fit: true, // passt immer in ein Fenster, ohne Scrollen
  hurry: v => v.phase === 'draw', // letzte Sekunden ticken
  marks: v => ({ ...Object.fromEntries((v.got ?? []).map(id => [id, ['erraten', 'got']])), [v.drawerId]: [v.phase === 'pick' ? 'wählt' : 'malt', 'turn'] }),
  // Im Chat könnte jemand das Wort verraten. Tipps haben ihr eigenes Feld.
  mute: v => v.phase !== 'reveal',
  create, mount,
};
