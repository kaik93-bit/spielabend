// Schlechte Antwort gewinnt: Regeln beim Gastgeber. schreiben -> je Duell zeigen, wahl, aufloesung. Vertrag: docs/schlecht.md
import { gefragt } from '../gefragt.js';
import { shuffle, text } from '../util.js';
import { PROMPTS, parseOwn } from './prompts.js';

const WIN = 50, SWEEP = 100, KAMPFLOS = 100;
const WAHL_MS = 20000, SOLVE_MS = 7000;
const ZEIGEN = [1200, 1300, 1500]; // Frage, Antwort links, Antwort rechts
const used = gefragt('schlecht'); // schon gestellte Fragen, gilt bis der Gastgeber die Seite neu lädt

const pairKey = (a, b) => [a, b].sort().join(' ');

export function create(ctx, s = {}) {
  const of = [2, 3, 5].includes(Number(s.rounds)) ? Number(s.rounds) : 3;
  const time = ([45, 60, 90].includes(Number(s.time)) ? Number(s.time) : 60) * 1000;
  const own = parseOwn(s.own).sort((a, b) => used.has(a) - used.has(b));
  let pool = PROMPTS.filter(([t]) => Array.isArray(s.topics) && s.topics.includes(t));
  if (!pool.length) pool = PROMPTS;

  const totals = new Map();  // Gesamtpunkte je Person
  const doubles = new Map(); // wie oft jemand zwei Antworten schreiben musste
  const met = new Map();     // Paar -> Runde des letzten Treffens und Anzahl
  const topicCount = new Map();
  const asked = new Set();     // in diesem Spiel schon gestellt
  let round = -1, phase, duels, at, shown, over = false;

  // count Fragen: erst eigene, dann aus dem Pool (ungestellte zuerst, Themen gleichmäßig)
  function draw(count) {
    const out = own.splice(0, count);
    while (out.length < count) {
      const open = () => pool.filter(([, q]) => !asked.has(q) && !out.includes(q));
      let fresh = open().filter(([, q]) => !used.has(q));
      if (!fresh.length) { // Vorrat aufgebraucht: von vorn
        pool.forEach(([, q]) => used.delete(q));
        fresh = open();
      }
      if (!fresh.length) fresh = pool.filter(([, q]) => !out.includes(q)); // ein Thema, sehr langes Spiel
      const least = Math.min(...fresh.map(([t]) => topicCount.get(t) ?? 0));
      const [t, q] = shuffle(fresh.filter(([t]) => (topicCount.get(t) ?? 0) === least))[0];
      topicCount.set(t, least + 1);
      out.push(q);
    }
    out.forEach(q => { used.add(q); asked.add(q); });
    return out;
  }

  // Paare bilden. Ungerade Zahl: Wer am seltensten doppelt war, schreibt zweimal.
  function pairUp(ids) {
    if (ids.length < 2) return [];
    const list = [...ids];
    if (list.length % 2) {
      const least = Math.min(...ids.map(id => doubles.get(id) ?? 0));
      const twice = shuffle(ids.filter(id => (doubles.get(id) ?? 0) === least))[0];
      doubles.set(twice, least + 1);
      list.push(twice);
    }
    // Von vielen ausgelosten Paarungen die mit den wenigsten Wiederholungen
    let best, cost = Infinity;
    for (let n = 0; n < 400 && cost > 0; n++) {
      const l = shuffle(list), pairs = [];
      for (let i = 0; i < l.length; i += 2) pairs.push([l[i], l[i + 1]]);
      const keys = pairs.map(([a, b]) => pairKey(a, b));
      if (pairs.some(([a, b]) => a === b) || new Set(keys).size < keys.length) continue;
      const c = keys.reduce((sum, k) => {
        const m = met.get(k);
        return m ? sum + m.n * 10 + (m.round === round - 1 ? 100 : 0) : sum;
      }, 0);
      if (c < cost) { best = pairs; cost = c; }
    }
    for (const [a, b] of best) met.set(pairKey(a, b), { n: (met.get(pairKey(a, b))?.n ?? 0) + 1, round });
    return best;
  }

  const tasksOf = id => duels.flatMap((d, i) => {
    const side = d.ids.indexOf(id);
    return side < 0 ? [] : [{ i, q: d.q, text: d.texts[side] }];
  });
  const wrote = id => tasksOf(id).every(t => t.text !== null);
  const writers = () => ctx.online().filter(id => duels.some(d => d.ids.includes(id)));
  const voters = d => ctx.online().filter(id => !d.ids.includes(id));

  function next() {
    if (over) return;
    // Allein gibt es kein Duell mehr. Beim Start darf noch nicht beendet werden.
    if (round >= 0 && (round + 1 >= of || ctx.online().length < 2)) { over = true; return ctx.finish(); }
    round++;
    const pairs = pairUp(ctx.online()), qs = draw(pairs.length);
    duels = pairs.map((ids, i) => ({ q: qs[i], ids, texts: [null, null], votes: new Map(), res: null }));
    phase = 'schreiben';
    at = 0;
    ctx.phase(time, collect);
  }
  // Schreibzeit vorbei: Duelle ohne jede Antwort fallen aus
  function collect() {
    duels = duels.filter(d => d.texts.some(t => t !== null));
    at = -1;
    advance();
  }
  function advance() {
    if (++at >= duels.length) return next();
    if (duels[at].texts.includes(null)) return solve(); // kampflos
    phase = 'zeigen';
    shown = 0;
    ctx.phase(ZEIGEN[0], flip);
  }
  function flip() {
    if (shown < 2) return ctx.phase(ZEIGEN[++shown], flip);
    phase = 'wahl';
    if (!voters(duels[at]).length) return solve();
    ctx.phase(WAHL_MS, solve);
  }
  function solve() {
    const d = duels[at], walkover = d.texts.includes(null);
    const votes = [0, 1].map(side => [...d.votes.values()].filter(v => v === side).length);
    const all = votes[0] + votes[1];
    const sides = votes.map((n, side) => {
      const percent = all ? Math.round(n / all * 100) : 0;
      const win = walkover ? d.texts[side] !== null : n > votes[1 - side];
      const sweep = all >= 2 && n === all;
      const gain = walkover ? (win ? KAMPFLOS : 0) : percent + (win ? WIN : 0) + (sweep ? SWEEP : 0);
      return { votes: n, percent, win, gain, sweep };
    });
    d.res = { sides, walkover, sweep: sides.some(x => x.sweep) };
    sides.forEach(({ gain }, side) => {
      if (!gain) return;
      const id = d.ids[side];
      totals.set(id, (totals.get(id) ?? 0) + gain);
      ctx.score(id, gain);
    });
    phase = 'aufloesung';
    shown = 2;
    ctx.phase(SOLVE_MS, advance);
  }

  // Geht es ohne Warten weiter?
  function check() {
    if (phase === 'schreiben' && duels.length && writers().every(wrote)) collect();
    else if (phase === 'wahl' && voters(duels[at]).every(id => duels[at].votes.has(id))) solve();
  }

  next();
  return {
    act(pid, m) {
      if (over || !m || typeof m !== 'object' || m.r !== round || !ctx.online().includes(pid)) return;
      if (m.a === 'antwort' && phase === 'schreiben' && Number.isInteger(m.i)) {
        const d = duels[m.i], side = d ? d.ids.indexOf(pid) : -1, t = text(m.t, 80);
        if (side < 0 || d.texts[side] !== null || !t) return;
        d.texts[side] = t;
      } else if (m.a === 'stimme' && phase === 'wahl' && m.d === at && (m.s === 0 || m.s === 1)) {
        const d = duels[at];
        if (d.ids.includes(pid) || d.votes.has(pid)) return;
        d.votes.set(pid, m.s);
      } else return;
      check();
      ctx.update();
    },
    changed() {
      if (!over) check();
    },
    view(pid) {
      const online = ctx.online(), watch = !online.includes(pid);
      const writing = phase === 'schreiben', voting = phase === 'wahl', solved = phase === 'aufloesung';
      const d = writing ? undefined : duels[at];
      const res = solved ? d?.res : undefined;
      const mine = !watch && !!d?.ids.includes(pid);
      const choice = watch ? null : d?.votes.get(pid) ?? null;
      const eligible = voting ? voters(d) : writing ? writers() : [];
      const done = id => voting ? d.votes.has(id) && eligible.includes(id) : writing && eligible.includes(id) && wrote(id);
      // In zeigen zählt die ganze Bühne, nicht nur der laufende Schritt
      const rest = phase === 'zeigen' ? ZEIGEN.slice(shown + 1).reduce((a, b) => a + b, 0) : 0;
      return {
        key: 'r' + round, phase, round, of,
        left: ctx.left() + rest,
        total: writing ? time : voting ? WAHL_MS : solved ? SOLVE_MS : ZEIGEN.reduce((a, b) => a + b, 0),
        watch,
        tasks: writing && !watch ? tasksOf(pid) : [],
        done: eligible.filter(done).length, all: eligible.length,
        at: writing ? 0 : at, duels: writing ? 0 : duels.length,
        q: d?.q ?? '',
        shown: writing ? 0 : shown,
        sides: !d ? [] : d.ids.map((id, side) => {
          const r = res?.sides[side];
          return {
            text: side < shown ? d.texts[side] ?? '' : null,
            id: r ? id : null, name: r ? ctx.name(id) : null, me: !!r && id === pid,
            votes: r?.votes ?? 0, percent: r?.percent ?? 0, win: r?.win ?? false, gain: r?.gain ?? 0,
          };
        }),
        mine,
        can: voting && !watch && !mine && choice === null,
        choice,
        voters: res ? [...d.votes].map(([id, side]) => ({ id, name: ctx.name(id), side })) : [],
        sweep: res?.sweep ?? false, walkover: res?.walkover ?? false,
        people: online.map(id => ({ id, name: ctx.name(id), me: id === pid, done: done(id), total: totals.get(id) ?? 0 })),
      };
    },
  };
}
