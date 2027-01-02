// Keller-Galgen: Regeln beim Gastgeber. (wort ->) raten -> reveal. Vertrag: docs/galgen.md
// Nur Math.random und ctx-Zeit, damit ein neuer Gastgeber die Runde nachspielen kann.
import { gefragt } from '../gefragt.js';
import { pick, shuffle, text } from '../util.js';
import { HINWEIS_MAX, eingabe, gross, istBuchstabe, pruefeWort, taste, tasten } from './buchstaben.js';
import { KATEGORIEN, WOERTER } from './wordPool.js';

const WORT_MS = 45000, SOLVE_MS = 7000, TIPP_ABSTAND = 150, LADUNGEN = 2;
const JOKER = ['buchstabe', 'tipp', 'dimmer', 'falle'];
const used = gefragt('galgen'); // schon gespielte Wörter, gilt bis der Gastgeber die Seite neu lädt

// Gibt der Meister das Wort (oder einen längeren Teil davon) im Hinweis preis, stehen dort Punkte
function verdeckt(hinweis, wort) {
  const muster = c => ({ Ä: '(?:ä|ae)', Ö: '(?:ö|oe)', Ü: '(?:ü|ue)', ẞ: '(?:ß|ẞ|ss)' }[c] ?? c);
  const teile = [wort, ...wort.split(/[ -]/).filter(t => t !== wort && t.length >= 4)];
  return teile.reduce((h, t) => h.replace(new RegExp([...t].filter(istBuchstabe).map(muster).join('[^\\p{L}]*'), 'giu'), '…'), hinweis);
}

export function create(ctx, s = {}) {
  const one = (v, list, def) => list.includes(v) ? v : def;
  const mode = one(s.mode, ['koop', 'meister', 'duell'], 'koop');
  const of = one(Number(s.rounds), [3, 5, 8], 5);
  const time = one(Number(s.time), [45, 60, 90], 60) * 1000;
  const max = one(Number(s.lives), [6, 7, 8], 7);
  const umlaut = one(s.umlaut, ['basis', 'tasten'], 'basis');
  const joker = mode === 'duell' && s.joker !== 0 && s.joker !== '0';
  const duell = mode === 'duell';
  let pool = WOERTER.filter(([k]) => Array.isArray(s.topics) && s.topics.includes(k));
  if (!pool.length) pool = WOERTER;

  const totals = new Map();   // Gesamtpunkte je Person
  const siege = new Map();    // Duell: Siege in Folge je Person
  const meister = new Map();  // wie oft jemand Meister war
  const lastTip = new Map();  // Zeit des letzten Tipps je Person
  const katCount = new Map();
  const asked = new Set();    // in diesem Spiel schon gespielt
  let serie = 0;              // gemeinsam gelöste Runden in Folge
  let round = -1, phase, masterId, wort, boards, shared, gains, ready, result, jokerLast = null, seq = 0, over = false;

  const brett = () => ({ keys: {}, misses: 0, combo: 0, last: null, trap: false, left: LADUNGEN, used: [] });
  // Im Duell hat jeder sein eigenes Brett, wer dazukommt bekommt ein frisches
  const boardOf = id => {
    if (!duell) return shared;
    if (!boards.has(id)) boards.set(id, brett());
    return boards.get(id);
  };
  const guessers = () => ctx.online().filter(id => id !== masterId);
  const isOpen = (b, c) => !istBuchstabe(c) || b?.keys[taste(c, umlaut)] === 'hit';
  const openCount = b => wort ? [...wort.w].filter(c => istBuchstabe(c) && isOpen(b, c)).length : 0;
  const solved = b => !!wort && [...wort.w].every(c => isOpen(b, c));
  const missing = b => [...new Set([...wort.w].filter(c => !isOpen(b, c)).map(c => taste(c, umlaut)))];
  const gain = (id, n) => gains.set(id, (gains.get(id) ?? 0) + n);

  // Ein Wort aus dem Pool: ungespielte zuerst, Kategorien gleichmäßig
  function draw() {
    const open = () => pool.filter(([, w]) => !asked.has(w));
    let fresh = open().filter(([, w]) => !used.has(w));
    if (!fresh.length) { // Vorrat aufgebraucht: von vorn
      pool.forEach(([, w]) => used.delete(w));
      fresh = open();
    }
    if (!fresh.length) fresh = pool;
    const least = Math.min(...fresh.map(([k]) => katCount.get(k) ?? 0));
    const k = pick([...new Set(fresh.map(x => x[0]).filter(k => (katCount.get(k) ?? 0) === least))]);
    const [, w, h] = pick(fresh.filter(x => x[0] === k));
    katCount.set(k, least + 1);
    used.add(w);
    asked.add(w);
    return { w: gross(w), h, cat: KATEGORIEN.find(x => x[0] === k)[1] };
  }

  function next() {
    if (over) return;
    // Beim Start darf noch nicht beendet werden
    if (round >= 0 && (round + 1 >= of || !ctx.online().length)) { over = true; return ctx.finish(); }
    round++;
    boards = new Map();
    shared = brett();
    gains = new Map();
    ready = new Set();
    result = null;
    wort = null;
    masterId = null;
    jokerLast = null;
    const team = ctx.online();
    if (mode === 'meister' && team.length > 1) {
      const least = Math.min(...team.map(id => meister.get(id) ?? 0));
      masterId = team.find(id => (meister.get(id) ?? 0) === least);
      meister.set(masterId, least + 1);
      if (!ctx.isBot(masterId)) {
        phase = 'wort';
        return ctx.phase(WORT_MS, () => raten());
      }
    }
    raten();
  }
  function raten(own) {
    wort = own ?? draw();
    phase = 'raten';
    ctx.phase(time, () => reveal(null));
  }

  // Runde vorbei. by: wer gelöst hat, sonst null
  function reveal(by) {
    const ok = by !== null;
    if (duell) {
      for (const id of new Set([...ctx.online(), ...boards.keys()])) {
        const b = boardOf(id);
        if (id === by) {
          siege.set(id, (siege.get(id) ?? 0) + 1);
          gain(id, 100 + 5 * (max - b.misses) + Math.min(60, 20 * siege.get(id)));
        } else {
          siege.set(id, 0);
          gain(id, 3 * openCount(b));
        }
      }
    } else {
      serie = ok ? serie + 1 : 0;
      if (ok) for (const id of guessers()) gain(id, 40 + 5 * (max - shared.misses) + Math.min(50, 10 * serie));
      // Ohne Ratende gibt es für den Meister nichts zu gewinnen
      else if (masterId && guessers().length) gain(masterId, 40);
    }
    for (const id of ctx.online()) gain(id, 0);
    for (const [id, n] of gains) {
      if (!n) continue;
      totals.set(id, (totals.get(id) ?? 0) + n);
      ctx.score(id, n);
    }
    result = { solved: ok, by, byName: ok ? ctx.name(by) : null, word: wort.w, gains: [...gains].map(([id, n]) => ({ id, gain: n })) };
    phase = 'reveal';
    ctx.phase(SOLVE_MS, next);
  }

  // Geht es ohne Warten weiter?
  function check() {
    const team = ctx.online();
    if (phase === 'wort') {
      if (!team.includes(masterId) || team.length < 2) { masterId = null; raten(); }
    } else if (phase === 'raten') {
      if (!guessers().length || duell && guessers().every(id => boardOf(id).misses >= max)) reveal(null);
    } else if (team.every(id => ready.has(id))) next();
  }

  function rate(pid, l) {
    const b = boardOf(pid);
    if (!l || !tasten(umlaut).includes(l) || b.keys[l] || duell && b.misses >= max) return false;
    const now = ctx.now();
    if (now - (lastTip.get(pid) ?? -Infinity) < TIPP_ABSTAND) return false;
    lastTip.set(pid, now);
    const slots = [...wort.w].flatMap((c, i) => istBuchstabe(c) && taste(c, umlaut) === l ? [i] : []);
    const ok = slots.length > 0;
    let lost = 0;
    b.keys[l] = ok ? 'hit' : 'miss';
    if (ok) {
      b.combo++;
      if (!duell) gain(pid, 5 * slots.length);
    } else {
      lost = Math.min(b.trap ? 2 : 1, max - b.misses);
      b.misses += lost;
      b.trap = false;
      b.combo = 0;
      if (masterId) gain(masterId, 8);
    }
    b.last = { n: ++seq, id: pid, name: ctx.name(pid), l, ok, slots, lost };
    if (solved(b)) reveal(pid);
    else if (duell) check();
    else if (b.misses >= max) reveal(null);
    return true;
  }

  // Keller-Joker. Geht einer gerade nicht, kostet er nichts.
  function use(pid, type) {
    const b = boardOf(pid);
    if (!joker || !JOKER.includes(type) || !b.left || b.used.includes(type) || b.misses >= max) return false;
    let target = null;
    if (type === 'buchstabe') {
      const open = missing(b);
      if (open.length < 2) return false; // den letzten Buchstaben rät man selbst
      b.keys[pick(open)] = 'hit';
    } else if (type === 'dimmer') {
      const need = missing(b);
      const wrong = tasten(umlaut).filter(l => !b.keys[l] && !need.includes(l));
      if (wrong.length < 2) return false;
      for (const l of shuffle(wrong).slice(0, Math.floor(wrong.length / 2))) b.keys[l] = 'dim';
    } else if (type === 'falle') {
      const foes = ctx.online().filter(id => id !== pid && boardOf(id).misses < max && !boardOf(id).trap);
      if (!foes.length) return false;
      const best = Math.max(...foes.map(id => openCount(boardOf(id))));
      target = pick(foes.filter(id => openCount(boardOf(id)) === best));
      boardOf(target).trap = true;
    }
    b.left--;
    b.used.push(type);
    jokerLast = { n: ++seq, id: pid, name: ctx.name(pid), type, target };
    return true;
  }

  next();
  return {
    act(pid, m) {
      if (over || !m || typeof m !== 'object' || m.r !== round || !ctx.online().includes(pid)) return;
      if (m.a === 'wort' && phase === 'wort' && pid === masterId) {
        if (typeof m.w !== 'string' || m.w.length > 100) return;
        const { wort: w } = pruefeWort(m.w);
        if (!w) return;
        const h = typeof m.h === 'string' ? text(verdeckt(text(m.h, 200).normalize('NFC'), w), HINWEIS_MAX) : '';
        raten({ w, h, cat: null });
      } else if (m.a === 'rate' && phase === 'raten' && pid !== masterId) {
        if (!rate(pid, eingabe(m.l, umlaut))) return;
      } else if (m.a === 'joker' && phase === 'raten') {
        if (!use(pid, m.t)) return;
      } else if (m.a === 'weiter' && phase === 'reveal' && !ready.has(pid)) {
        ready.add(pid);
        check();
      } else return;
      ctx.update();
    },
    changed() {
      if (!over) check();
    },
    view(pid) {
      const online = ctx.online(), watch = !online.includes(pid);
      const done = phase === 'reveal', master = !watch && pid === masterId;
      // Mein bzw. das gemeinsame Brett; Außenstehende haben im Duell keins
      const b = duell ? (watch ? null : boards.get(pid) ?? brett()) : shared;
      const chars = wort ? [...wort.w] : [];
      const slots = chars.map(c => {
        const fix = !istBuchstabe(c), open = isOpen(b, c), show = open || done || master;
        const base = taste(c, umlaut);
        return { c: show ? c : null, fix, neu: done && !open, um: show && !fix && base !== c ? base : null };
      });
      let cat = null, hint = null;
      if (wort) {
        if (done || !duell || !joker || b?.used.includes('tipp')) cat = wort.cat;
        if (done || mode === 'meister' || mode === 'koop' && shared.misses * 2 >= max || joker && b?.used.includes('tipp')) hint = wort.h || null;
      }
      const last = b?.last;
      return {
        key: 'g' + round, phase, round, of,
        left: ctx.left(), total: phase === 'wort' ? WORT_MS : done ? SOLVE_MS : time,
        watch, mode, umlaut,
        slots, letters: chars.filter(istBuchstabe).length,
        cat, hint,
        keys: { ...b?.keys },
        misses: b?.misses ?? 0, max,
        can: phase === 'raten' && !watch && !master && !(duell && b.misses >= max),
        master, masterId, masterName: masterId ? ctx.name(masterId) : null,
        word: wort && (done || master) ? wort.w : null,
        combo: b?.combo ?? 0,
        streak: duell ? siege.get(pid) ?? 0 : serie,
        trap: !!b?.trap,
        jokers: joker && !watch ? { left: b.left, used: [...b.used] } : null,
        last: last ? { ...last, slots: [...last.slots], me: last.id === pid } : null,
        jokerLast: jokerLast && { ...jokerLast, me: jokerLast.id === pid },
        people: online.map(id => {
          const p = duell ? boards.get(id) ?? brett() : shared;
          return {
            id, name: ctx.name(id), me: id === pid, bot: ctx.isBot(id),
            open: openCount(p), misses: p.misses, out: duell && p.misses >= max,
            solved: duell ? solved(p) : done && result.solved,
            master: id === masterId, total: totals.get(id) ?? 0, ready: done && ready.has(id),
          };
        }),
        result: done ? {
          ...result, gains: result.gains.map(g => ({ ...g })),
          win: !watch && (duell ? result.by === pid : result.solved ? !master : master),
        } : null,
      };
    },
  };
}
