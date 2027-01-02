// Schätz-Duell: Regeln beim Gastgeber. frage -> auf -> wahr, Punkte, Joker, Testspieler. Vertrag: docs/schaetz.md
import { gefragt } from '../gefragt.js';
import { shuffle } from '../util.js';
import { TOPICS, QUESTIONS, parseOwn } from './fragen.js';

const WIN = 100, EXACT = 50, FAIL = 50, WAHR_MS = 7000;
const AUF_MS = 9000, STEP_MIN = 550, STEP_MAX = 1300;
const used = gefragt('schaetz'); // schon gestellte Fragen, gilt bis der Gastgeber die Seite neu lädt

// Erst eigene Fragen, dann aus dem Pool: ungestellte zuerst, Themen gleichmäßig gemischt
function draw(topics, count, own) {
  const list = parseOwn(own)
    .map(o => ({ topicId: 'eigene', q: o.q, answer: o.answer, unit: o.unit, fact: '' }))
    .sort((a, b) => used.has(a.q) - used.has(b.q))
    .slice(0, count);
  let pool = QUESTIONS.filter(q => Array.isArray(topics) && topics.includes(q[0]));
  if (!pool.length) pool = QUESTIONS;
  pool = pool.map(([topicId, q, answer, unit, fact = '', beat = '']) => ({ topicId, q, answer, unit, fact, beat }));
  const taken = new Set(list.map(q => q.q)), seen = new Map();
  while (list.length < count) {
    let fresh = pool.filter(q => !used.has(q.q) && !taken.has(q.q));
    if (!fresh.length) { // Vorrat aufgebraucht: von vorn
      pool.forEach(q => used.delete(q.q));
      fresh = pool.filter(q => !taken.has(q.q));
      if (!fresh.length) break;
    }
    const least = Math.min(...fresh.map(q => seen.get(q.topicId) ?? 0));
    const q = shuffle(fresh.filter(q => (seen.get(q.topicId) ?? 0) === least))[0];
    list.push(q);
    taken.add(q.q);
    seen.set(q.topicId, least + 1);
  }
  return list;
}

// ---- Testspieler ----
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const between = (a, b) => a + Math.random() * (b - a);

// Musik schätzt man anders: Tempo gern doppelt oder halb gezählt, Längen in runden Sekunden, Jahre im richtigen Jahrzehnt
function guessMusic({ answer: a, unit }) {
  const r = Math.random(), near = r < 0.08, far = r > 0.93, side = Math.random() < 0.5 ? -1 : 1;
  if (unit === 'BPM') {
    const beat = far ? (a > 110 ? a / 2 : a * 2) : a;
    const v = beat + gauss() * (near ? 2 : 16);
    return Math.round(Math.max(50, Math.min(220, Math.random() < 0.6 ? Math.round(v / 5) * 5 : v)));
  }
  if (unit === 'Jahr' && a >= 1950) {
    const v = a + (far ? side * between(9, 18) : gauss() * (near ? 0.6 : a >= 2000 ? 3 : 4.5));
    return Math.round(Math.max(1950, Math.min(2026, v)));
  }
  if (unit === 'Sekunden' && a >= 60) {
    const v = a * Math.exp(far ? side * between(0.5, 0.9) : gauss() * (near ? 0.03 : 0.2));
    return Math.max(30, Math.round(v / 5) * 5);
  }
  return null; // alles andere wie sonst
}

function guess(q) {
  const { answer: a, unit } = q, music = q.topicId === 'musik' ? guessMusic(q) : null;
  if (music !== null) return music;
  const r = Math.random(), near = r < 0.06, far = r > 0.94;
  const side = Math.random() < 0.5 ? -1 : 1;
  if (unit === 'Jahr') {
    const sd = Math.min(150, Math.max(5, (2026 - a) * 0.2));
    const off = far ? side * sd * between(3, 6) : gauss() * sd * (near ? 0.1 : 1);
    const v = Math.round(a + off);
    return a <= 2026 ? Math.min(v, 2026) : v;
  }
  const size = Math.abs(a);
  let v;
  if (unit === '°C' || size <= 20) { // kleine Zahlen und Grad: Abstand absolut
    const sd = Math.max(size * 0.4, unit === '°C' ? 4 : Number.isInteger(a) ? 1.6 : size < 1 ? 0.2 : 1);
    v = a + (far ? side * sd * between(3, 6) : gauss() * sd * (near ? 0.15 : 1));
  } else { // große Zahlen: verhältnismäßig
    v = a * Math.exp(far ? side * Math.log(between(2.5, 6)) : gauss() * (near ? 0.03 : 0.3));
  }
  // So genau, wie jemand tippen würde
  const digits = Number.isInteger(a) ? 0 : Math.min(2, String(a).split('.')[1]?.length ?? 2);
  const step = Math.abs(v) >= 100 ? 10 ** (Math.floor(Math.log10(Math.abs(v))) - (near ? 2 : 1)) : 10 ** -digits;
  const tidy = x => Number((Math.round(x / step) * step).toFixed(digits));
  v = tidy(v);
  if (a === 0 && unit !== '°C') v = Math.abs(v);
  if (a > 0 && unit !== '°C' && v <= 0) v = Number((10 ** -digits).toFixed(digits));
  if (unit === 'Prozent' && a <= 100) v = Math.min(v, 100);
  return Math.max(-1e15, Math.min(1e15, v)) || 0;
}

// Tipp extrem daneben?
function isWild(v, a, unit) {
  const d = Math.abs(v - a);
  if (unit === 'Jahr') return d >= 100;
  return d >= Math.max(2 * Math.abs(a), 5) || (Math.abs(v) <= Math.abs(a) / 5 && d >= 5);
}

export function create(ctx, s = {}) {
  const count = Math.min(20, Math.max(1, Math.floor(Number(s.count)) || 7));
  const time = (Number(s.time) || 25) * 1000;
  const jokers = s.joker !== 'aus';
  const list = draw(s.topics, count, s.own);
  const totals = new Map(), spent = new Set(); // Gesamtpunkte und verbrauchte Joker je Person
  let n = -1, q, phase, tips, order, step, stepMs, result, bots;

  // Tipps von Gegangenen fallen weg
  function prune() {
    const online = new Set(ctx.online());
    for (const [id, t] of tips) {
      if (online.has(id) || phase === 'wahr') continue;
      if (phase === 'frage' && t.x) spent.delete(id); // noch nichts gezeigt: Joker zurück
      tips.delete(id);
      const i = order.indexOf(id);
      if (i < 0) continue;
      order.splice(i, 1);
      if (i < step) step--;
    }
  }
  const everyone = () => { const on = ctx.online(); return on.length > 0 && on.every(id => tips.has(id)); };

  function next() {
    if (n + 1 >= list.length) return ctx.finish();
    q = list[++n];
    used.add(q.q);
    tips = new Map(); // id -> { v, x }
    result = new Map();
    bots = new Map();
    order = [];
    step = 0;
    phase = 'frage';
    ctx.phase(time, reveal);
  }
  function reveal() {
    prune();
    if (!tips.size) return solve();
    phase = 'auf';
    order = [...tips.keys()].sort((a, b) => tips.get(a).v - tips.get(b).v);
    stepMs = Math.round(Math.min(STEP_MAX, Math.max(STEP_MIN, AUF_MS / (order.length + 1))));
    ctx.phase(stepMs, flip);
  }
  // Eine Karte aufklappen; nach der letzten noch eine Atempause
  function flip() {
    prune();
    if (step >= order.length) return solve();
    step++;
    ctx.phase(stepMs, flip);
  }
  function solve() {
    prune();
    phase = 'wahr';
    step = order.length;
    const a = q.answer, eps = 1e-9 * Math.max(1, Math.abs(a));
    const off = order.map(id => Math.abs(tips.get(id).v - a));
    const best = Math.min(...off), worst = Math.max(...off);
    order.forEach((id, i) => {
      const t = tips.get(id), win = off[i] - best <= eps, exact = off[i] <= eps, had = totals.get(id) ?? 0;
      let gain = win ? WIN + (exact ? EXACT : 0) : 0;
      if (t.x) gain = win ? gain * 2 : -Math.min(FAIL, had);
      totals.set(id, had + gain);
      if (gain) ctx.score(id, gain);
      result.set(id, { win, exact, gain, wild: isWild(t.v, a, q.unit), worst: false });
    });
    if (worst - best > eps) result.get(order[off.lastIndexOf(worst)]).worst = true;
    ctx.phase(WAHR_MS, next);
  }

  next();
  return {
    act(pid, m) {
      if (phase !== 'frage' || m?.a !== 'tipp' || m.n !== n || typeof m.x !== 'boolean') return;
      if (typeof m.v !== 'number' || !(Math.abs(m.v) <= 1e15) || !ctx.online().includes(pid)) return;
      prune();
      if (tips.has(pid)) return;
      const x = m.x && jokers && !spent.has(pid);
      if (x) spent.add(pid);
      tips.set(pid, { v: m.v || 0, x });
      if (everyone()) reveal();
      ctx.update();
    },
    changed() {
      prune();
      if (phase === 'frage' && everyone()) reveal();
    },
    botTip(pid) {
      if (phase !== 'frage' || !ctx.online().includes(pid)) return { v: null, x: false, wait: 0 };
      let b = bots.get(pid);
      if (!b) {
        const x = jokers && !spent.has(pid) && Math.random() < (n === list.length - 1 ? 0.5 : 0.12);
        bots.set(pid, b = { v: guess(q), x, wait: Math.round(between(2500, Math.max(2500, time * 0.6))) });
      }
      return { ...b };
    },
    view(pid) {
      prune();
      const online = ctx.online(), watch = !online.includes(pid);
      const solved = phase === 'wahr', flipping = phase === 'auf';
      const open = new Set(order.slice(0, step));
      const mine = watch ? undefined : tips.get(pid);
      return {
        key: 'q' + n, phase, n, of: list.length,
        topic: TOPICS.find(t => t[0] === q.topicId)?.[1] ?? 'Eigene Frage', topicId: q.topicId, q: q.q, unit: q.unit, beat: q.beat ?? '',
        // Beim Aufklappen zählt die ganze Bühne, nicht nur der laufende Schritt
        left: flipping ? (order.length - step) * stepMs + ctx.left() : ctx.left(),
        total: flipping ? stepMs * (order.length + 1) : solved ? WAHR_MS : time,
        watch, mine: mine?.v ?? null,
        joker: !jokers || watch ? 'aus' : mine?.x ? 'gesetzt' : spent.has(pid) ? 'weg' : 'frei',
        done: online.filter(id => tips.has(id)).length, all: online.length,
        step: solved || flipping ? step : 0, steps: solved || flipping ? order.length : 0,
        answer: solved ? q.answer : null, fact: solved ? q.fact : '',
        people: online.map(id => {
          const t = tips.get(id), shown = open.has(id), r = solved ? result.get(id) : undefined;
          return {
            id, name: ctx.name(id), me: id === pid, done: !!t, open: shown,
            guess: shown ? t.v : null, joker: shown && t.x,
            wild: r?.wild ?? false, win: r?.win ?? false, exact: r?.exact ?? false, worst: r?.worst ?? false,
            gain: r?.gain ?? 0, total: totals.get(id) ?? 0,
          };
        }),
      };
    },
  };
}
