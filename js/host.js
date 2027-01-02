// Läuft nur beim Gastgeber: verwaltet Spieler, Punkte und das laufende Spiel.
// Jeder Spieler bekommt nur die Ansicht, die er sehen darf.
import { openRoom } from './net.js';
import { gefragt } from './gefragt.js';
import { GAMES } from './games/index.js';
import { pick, text, ticker } from './util.js';
import { BOT_NAMES, playBots } from './bots.js';
import { cleanFig, randomFig } from './figur.js';
import { myId, isPub, myStats, loadRanks, mergeRanks, top, addResult } from './rangliste.js';

export const MAX_PLAYERS = 12;
const GRACE = 8000; // so lange darf jemand neu laden, bevor das Spiel ohne ihn weitergeht
const SAVE = 'kellerkinder-host';
const COUNT = 10000; // vom letzten „Bereit“ bis zum Start
const WAIT_TOOK = 15000, WAIT_BACK = 12000, BACK = 20000, PART = 100000; // Übergabe: Antwort, Warten auf alle, Schonfrist, Stückgröße
const REACT_EVERY = 700, CHAT_EVERY = 500, CHAT_KEEP = 60, STATS_EVERY = 1000;

export const savedRoom = () => { try { return JSON.parse(sessionStorage.getItem(SAVE)); } catch { return null; } };
export const forgetRoom = () => sessionStorage.removeItem(SAVE);

const defaults = game => Object.fromEntries(game.settings.map(s => [s.key, s.multi ? [...s.def] : s.def]));
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');

// Einstellung prüfen; undefined = ungültig
function setting(field, value) {
  if (!field) return;
  // Nicht trimmen, sonst verschwindet beim Tippen jedes Leerzeichen
  if (field.text) return typeof value === 'string' ? value.slice(0, field.max ?? 200) : undefined;
  const known = field.options.map(([v]) => v);
  if (!field.multi) return known.includes(value) ? value : undefined;
  if (!Array.isArray(value)) return;
  const picked = known.filter(v => value.includes(v));
  return picked.length ? picked : undefined;
}

// Zufall mit Startwert: Der neue Gastgeber kann eine Runde damit genau nachspielen
function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const here = p => p.online || p.due;

export class Host {
  constructor({ code, saved, take, name, fig, onState, onEvent, onOpen, onFail, onMoved }) {
    this.boss = 'p1'; // wer hier am Rechner sitzt und die Gruppe leitet
    this.players = [];
    this.banned = new Set();
    this.nextId = 1;
    this.picked = GAMES[0].id;
    this.isOpen = true; // steht in der Liste „Offene Räume“; false = privat, nur mit Code oder Link
    this.door = null; // offene Tür beim Gastgeber; ohne Tür ist noch kein Spiel gewählt
    this.settings = Object.fromEntries(GAMES.map(g => [g.id, defaults(g)]));
    this.game = null;
    this.podium = null;
    this.count = null; // Countdown vor dem Start: { at, forced, timer }
    this.chat = [];
    this.onState = onState;
    this.onEvent = onEvent;
    this.onMoved = onMoved;
    if (take) this.adopt(take);
    else if (saved) {
      this.boss = saved.boss ?? 'p1';
      this.nextId = saved.nextId;
      this.isOpen = saved.isOpen !== false;
      this.players = saved.players.map(p => {
        const look = cleanFig(p.fig ?? { c: p.color });
        return { ...p, fig: look, color: look.c, score: 0, online: p.id === this.boss || !!p.bot, conn: null };
      });
      this.leader.name = this.leader.nick = name;
      if (fig) this.dress(this.leader, fig);
    } else this.add(name, null, null, fig);
    const me = this.leader;
    me.pub = myId();
    myStats(me.nick, me.fig);
    Object.assign(this, { code, onOpen, onFail });
    this.botTimer = setInterval(() => playBots(this), 300);
    if (!take) this.connect(!!saved);
  }
  get leader() { return this.players.find(p => p.id === this.boss); }

  connect(resume, takeover) {
    const { code, onOpen, onFail } = this;
    this.net = openRoom(code, resume, {
      open: c => { this.code = c; onOpen(c); this.update(); },
      fail: onFail,
      message: (conn, m) => this.receive(conn, m),
      leave: conn => this.offline(conn),
    }, takeover);
  }

  // ---- Spieler ----
  add(name, token, conn, fig) {
    const look = cleanFig(fig);
    const p = {
      id: 'p' + this.nextId++, token, conn, name, nick: name, fig: look, color: look.c, score: 0, wins: 0, online: true,
      pub: null, crownOn: true, watch: false, late: false, want: null,
    };
    this.players.push(p);
    return p;
  }

  dress(p, fig) {
    p.fig = cleanFig(fig);
    p.color = p.fig.c;
  }

  receive(conn, m) {
    if (m.t === 'hello') return this.hello(conn, m);
    const p = this.players.find(q => q.conn === conn);
    if (p && m.t === 'act') this.act(p.id, m.m);
    if (p && m.t === 'took' && this.moving?.id === p.id) this.moved(!!m.game);
  }

  hello(conn, m) {
    const token = text(m.token, 64);
    if (!token) return;
    const no = why => { this.net.send(conn, { t: 'bye', why }); this.net.drop(conn); };
    if (this.banned.has(token)) return no('Der Gastgeber hat dich aus dem Raum entfernt.');
    if (this.players.some(q => q.conn === conn && q.token !== token)) return;
    let p = this.players.find(q => q.token === token);
    if (p) {
      if (p.conn && p.conn !== conn) {
        const old = p.conn;
        p.conn = null;
        this.net.send(old, { t: 'bye', why: 'Du bist in einem anderen Tab beigetreten.' });
        this.net.drop(old);
      }
      p.conn = conn;
      p.online = true;
      p.due = false;
      clearTimeout(p.grace);
      if (m.fig) this.dress(p, m.fig);
      this.clock(p, true);
    } else {
      if (this.players.length >= MAX_PLAYERS) return no('Der Raum ist voll (12 Spieler).');
      let name = text(m.name, 16) || 'Gast';
      const base = name.slice(0, 13);
      for (let i = 2; this.players.some(q => q.name === name); i++) name = `${base} ${i}`;
      const nick = text(m.name, 16) || 'Gast';
      p = this.add(name, token, conn, m.fig);
      p.nick = nick;
      // Wer mitten im Spiel kommt, schaut erst zu. Offene Spiele lassen jeden gleich mitmachen.
      p.watch = p.late = !!this.game && !this.game.def.open;
      this.clock(p, true);
    }
    const pub = m.stats?.me;
    if (isPub(pub)) p.pub = pub;
    if (!this.merge(m.stats?.list, p.pub)) this.event(p, { k: 'ranks', list: loadRanks() });
    this.event(p, { k: 'chatlog', list: this.chat });
    p.pending?.forEach(r => this.event(p, r));
    p.pending = null;
    this.back();
    this.changed();
  }

  offline(conn) {
    const p = this.players.find(q => q.conn === conn);
    if (!p) return;
    p.conn = null;
    p.online = false;
    p.due = true; // lädt vielleicht nur neu und zählt so lange noch als anwesend
    this.clock(p, false);
    clearTimeout(p.grace);
    p.grace = setTimeout(() => {
      p.due = false;
      if (!this.game && !this.podium) this.players = this.players.filter(q => q !== p);
      if (this.moving?.id === p.id) this.stay();
      this.changed();
    }, GRACE);
    this.update();
  }

  changed() {
    this.muster();
    if (this.game && !this.game.halt) this.call(this.game, 'c', null, () => this.game.run.changed?.()); // in der Pause darf jeder kurz neu laden
    this.update();
  }

  // ---- Aktionen ----
  act(pid, m) {
    if (!m || typeof m !== 'object') return;
    if (m.room) { if (pid === this.boss && !this.moving) this.control(m); return; }
    const p = this.players.find(q => q.id === pid);
    if (!p) return;
    if (m.me) return this.personal(p, m);
    if (this.game?.halt && !['sync', ...this.game.def.still ?? []].includes(m.a)) return;
    // Zuschauer spielen nicht. Ausnahme: Das bisherige Bild, alte Farbkleckse und die Arena dürfen sie abholen.
    if (this.game && (!p.watch || (['malen', 'farbe', 'claim', 'verrat'].includes(this.game.def.id) && m.a === 'sync'))) this.play(pid, m);
  }
  // Jede Aktion läuft hier durch, damit sie mitgeschrieben wird. sync ändert nichts am Spiel.
  play(pid, m) {
    const g = this.game;
    if (m.a === 'sync') g.run.act(pid, m);
    else this.call(g, 'a', [pid, m], () => g.run.act(pid, m), +!!g.def.brief?.includes(m.a));
  }

  // Was jeder für sich selbst einstellen darf
  personal(p, m) {
    if (m.me === 'fig') {
      this.dress(p, m.fig);
      const entry = p.pub && loadRanks()[p.pub];
      if (p.id === this.boss) { myStats(p.nick, p.fig); this.share(); }
      else if (entry) this.merge({ [p.pub]: { ...entry, name: p.nick, fig: p.fig } }, p.pub);
    } else if (m.me === 'crown') {
      p.crownOn = m.on === true;
    } else if (m.me === 'watch') {
      if ((p.id === this.boss && m.on) || typeof m.on !== 'boolean' || p.watch === m.on || (this.game && m.on)) return;
      p.watch = m.on;
      p.late = p.ready = false;
      this.muster();
      if (this.game) { this.clock(p, true); return this.changed(); }
    } else if (m.me === 'want') {
      // Wunsch für das nächste Spiel, eine Stimme je Spieler. Der Gastgeber sucht selbst aus.
      if (this.game || p.id === this.boss || !(m.id === null || GAMES.some(g => g.id === m.id))) return;
      p.want = m.id;
    } else if (m.me === 'ready') {
      if (typeof m.on !== 'boolean' || this.game || this.podium || p.watch || !this.chosen()) return;
      p.ready = m.on;
      this.muster();
    } else if (m.me === 'pause') {
      return this.pause(p, m.on);
    } else if (m.me === 'react') {
      if (!Number.isInteger(m.r) || m.r < 0 || m.r > 7 || Date.now() - (p.reacted ?? -Infinity) < REACT_EVERY) return;
      p.reacted = Date.now();
      this.players.forEach(q => this.event(q, { k: 'react', id: p.id, r: m.r }));
      return;
    } else if (m.me === 'chat') {
      const t = text(m.t, 200);
      if (!t || Date.now() - (p.wrote ?? -Infinity) < CHAT_EVERY) return;
      if (this.mute()) return this.event(p, { k: 'toast', text: 'Der Chat macht beim Malen kurz Pause.' });
      p.wrote = Date.now();
      const line = { id: p.id, name: p.name, t };
      this.chat = [...this.chat, line].slice(-CHAT_KEEP);
      this.players.forEach(q => this.event(q, { k: 'chat', line }));
      return;
    } else if (m.me === 'stats') {
      const pub = m.stats?.me;
      if (!p.pub || !isPub(pub) || Date.now() - (p.sent ?? -Infinity) < STATS_EVERY) return;
      // Eine neue ID gilt nur beim Umzug auf das Online-Konto (was = bisherige ID)
      if (pub !== p.pub && m.stats.list?.[pub]?.was !== p.pub) return;
      p.pub = pub;
      p.sent = Date.now();
      this.merge(m.stats.list, p.pub);
    } else return;
    this.update();
  }

  // Manche Spiele wären mit Chat zu leicht zu verraten
  mute() { return !!this.game?.run && !!this.game.def.mute?.(this.game.run.view(this.boss)); }

  // ---- Rangliste ----
  // Fremde Liste übernehmen; true, wenn sich etwas geändert hat und alle sie neu bekommen
  merge(list, from) {
    const before = JSON.stringify(loadRanks());
    if (JSON.stringify(mergeRanks(list, from)) === before) return false;
    this.share();
    return true;
  }

  // Gebündelt verschicken, sonst ginge nach jedem Spiel die Liste zwölfmal an alle
  share() {
    this.sharing ??= setTimeout(() => {
      this.sharing = null;
      const list = loadRanks();
      this.players.forEach(p => { if (p.id !== this.boss) this.event(p, { k: 'ranks', list }); });
      this.update();
    }, 300);
  }

  // Spielzeit je Mitspieler mitschreiben (nur Online-Zeit, ohne Zuschauen)
  clock(p, run) {
    const g = this.game;
    if (!g || p.bot || p.watch) return;
    let t = g.part.get(p);
    if (!t) g.part.set(p, t = { ms: 0, since: null });
    if (t.since !== null) t.ms += Date.now() - t.since;
    t.since = run && p.online && !g.halt ? Date.now() : null;
  }

  // Nach einem Spiel jedem Menschen sein Ergebnis melden. Allein mit Bots zählt nichts.
  settle(finished) {
    const g = this.game;
    if (!g) return;
    const humans = [...g.part.keys()];
    if (new Set(humans.map(p => p.pub || p.id)).size < 2) return;
    const best = Math.max(0, ...this.players.filter(p => !p.watch).map(p => p.score));
    for (const p of humans) {
      if (!this.players.includes(p)) continue;
      this.clock(p, false);
      const race = finished && best > 0 && !g.def.coop, won = race && p.score === best;
      const result = {
        k: 'result', id: g.uid, game: g.def.id, name: p.nick, fig: p.fig, sec: Math.round(g.part.get(p).ms / 1000),
        pts: finished ? p.score : 0, won: +won, lost: +(race && !won), games: +finished,
      };
      if (p.id === this.boss) { if (addResult(result)) this.share(); }
      else if (p.conn) this.event(p, result);
      else (p.pending ??= []).push(result);
    }
  }

  control(m) {
    const before = this.chosen() && this.picked;
    if (m.room === 'open' && typeof m.on === 'boolean') this.isOpen = m.on;
    if (m.room === 'door') this.door = typeof m.id === 'string' ? m.id : null;
    if (m.room === 'pick' && !this.game && GAMES.some(g => g.id === m.id)) this.picked = m.id;
    if ((this.chosen() && this.picked) !== before) this.calm(); // anderes Spiel: alle müssen neu zustimmen
    if (m.room === 'force' && !this.game && !this.podium && this.chosen()) this.countdown(true);
    if (m.room === 'halt') { this.leader.ready = false; this.uncount(); }
    if (m.room === 'set' && !this.game) {
      const value = setting(GAMES.find(g => g.id === this.picked).settings.find(f => f.key === m.key), m.value);
      if (value !== undefined) this.settings[this.picked][m.key] = value;
    }
    if (m.room === 'bots' && !this.game && !this.podium) {
      if (this.players.some(p => p.bot)) this.players = this.players.filter(p => !p.bot);
      else BOT_NAMES.slice(0, Math.max(0, MAX_PLAYERS - this.players.length)).forEach(n => { this.add(n, null, null, randomFig()).bot = true; });
    }
    if (m.room === 'give') return this.give(m.id, m.stay !== false, m.token);
    if (m.room === 'start' && !this.game) this.start();
    if (m.room === 'stop') { this.settle(false); this.end(); this.podium = null; this.players = this.players.filter(here); }
    if (m.room === 'lobby') {
      this.podium = null;
      this.players = this.players.filter(here);
      this.calm();
      this.leader.ready = m.again === true; // „Nochmal“: der Gastgeber ist schon bereit
    }
    if (m.room === 'kick' && m.id !== this.boss) {
      const p = this.players.find(q => q.id === m.id);
      if (p) {
        if (p.token) this.banned.add(p.token);
        this.players = this.players.filter(q => q !== p);
        clearTimeout(p.grace);
        if (p.conn) { this.net.send(p.conn, { t: 'bye', why: 'Der Gastgeber hat dich aus dem Raum entfernt.' }); this.net.drop(p.conn); }
        return this.changed();
      }
    }
    this.muster();
    if (!this.game) this.players.forEach(p => { if (p.bot) p.want ??= pick(GAMES).id; }); // Testspieler wünschen sich irgendwas
    this.update();
  }

  // ---- Bereit und Countdown ----
  // Ausgesucht ist ein Spiel erst, wenn der Gastgeber auch die passende Tür geöffnet hat
  chosen() { return (GAMES.find(g => g.id === this.picked).group ?? 'klassiker') === this.door; }
  calm() { this.players.forEach(p => { p.ready = false; }); this.uncount(); }
  uncount() { clearTimeout(this.count?.timer); this.count = null; }
  enough() { return this.players.filter(p => p.online && !p.watch).length >= GAMES.find(g => g.id === this.picked).min; }
  // Sind alle bereit? Dann zählt es herunter. Nimmt einer zurück, hält es an, außer der Gastgeber hat es erzwungen.
  muster() {
    if (this.game || this.podium || this.moving) return this.uncount();
    const all = this.chosen() && this.players.every(p => p.bot || p.watch || p.ready);
    if (this.count ? !this.enough() || !(all || this.count.forced) : false) this.uncount();
    else if (!this.count && all) this.countdown(false);
  }
  countdown(forced) {
    if (!this.enough()) return;
    if (this.count) { this.count.forced ||= forced; return; }
    this.count = { at: Date.now() + COUNT, forced, timer: setTimeout(() => { this.count = null; this.start(); this.update(); }, COUNT) };
  }

  start() {
    this.uncount();
    const def = GAMES.find(g => g.id === this.picked);
    this.players = this.players.filter(here);
    const team = this.players.filter(p => p.online && !p.watch);
    if (team.length < def.min) return;
    this.podium = null;
    this.players.forEach(p => { p.score = 0; p.want = null; p.ready = false; }); // nach dem Spiel wird neu abgestimmt
    const g = this.build(def, { seed: crypto.getRandomValues(new Uint32Array(1))[0], settings: structuredClone(this.settings[def.id]), used: [...gefragt(def.id)] });
    team.forEach(p => this.clock(p, true));
    this.begin(g);
    this.update();
  }

  // ---- Spiel aufsetzen ----
  // Die Runde wird mitgeschrieben (log), damit ein anderer Gastgeber sie nachspielen kann: Startwert, Aktionen, Zeitgeber, Takte.
  // recipe: { seed, settings, used, save? }. sim: Spielzeit beim Nachspielen, dann gehen auch keine Meldungen raus.
  build(def, recipe, sim) {
    const alive = fn => () => { if (this.game === g) { fn(); this.update(); } };
    const g = this.game = {
      def, recipe, timers: [], ticks: [], stops: [], ends: 0, total: 0, run: null, uid: newId(), part: new Map(), halt: null, off: 0,
      rand: dice(recipe.seed), log: def.save ? null : [], env: [], sig: null, serial: 0, sim,
    };
    g.now = () => g.sim ?? (g.halt ? g.halt.at : Date.now()) - g.off;
    // Zeitgeber merken sich ihre Spielzeit, damit die Pause sie anhalten und wieder stellen kann
    g.arm = t => { t.id = setTimeout(alive(() => this.ring(g, t)), Math.max(0, t.at - g.now())); };
    const later = (ms, fn) => { const t = { n: ++g.serial, at: g.now() + ms, fn }; g.timers.push(t); if (!g.halt && g.sim === undefined) g.arm(t); };
    const live = () => g.sim === undefined;
    // Beim Nachspielen gilt, wer damals da war
    const crew = () => live() ? this.players.map(p => [p.id, p.name, !!p.bot, here(p) && !p.watch, p.fig]) : g.env;
    const who = id => crew().find(p => p[0] === id);
    g.ctx = {
      get hostId() { return g.boss(); },
      online: () => crew().filter(p => p[3]).map(p => p[0]),
      isOnline: id => !!who(id)?.[3],
      name: id => who(id)?.[1] ?? 'Jemand',
      isBot: id => !!who(id)?.[2],
      fig: id => who(id)?.[4] ?? null,
      score: (id, n) => { if (!live()) return; const p = this.players.find(q => q.id === id); if (p && !p.watch) p.score += n; },
      now: g.now, // Spielzeit: steht in der Pause still
      // Neue Phase mit Zeitlimit; alte Zeitgeber verfallen. ms=0: ohne Limit
      phase: (ms, fn) => {
        g.timers.forEach(t => clearTimeout(t.id));
        g.timers = [];
        g.total = ms;
        g.ends = g.now() + ms;
        if (ms) later(ms, fn);
      },
      every: (ms, fn) => { const i = g.ticks.push(fn) - 1; g.stops.push(ticker(ms, () => { if (this.game === g && g.run && !g.halt && live()) this.call(g, 'k', i, fn); })); }, // ohne neue Ansicht
      also: later,
      left: () => Math.max(0, g.ends - g.now()),
      update: () => { if (live()) this.update(); },
      emit: (ev, except) => live() && this.players.forEach(p => { if (p.id !== except) this.event(p, ev); }),
      to: (id, ev) => { if (!live()) return; const p = this.players.find(q => q.id === id); if (p) this.event(p, ev); },
      finish: () => { if (live()) this.finish(); },
    };
    g.boss = () => g.env.boss ?? this.boss;
    return g;
  }
  begin(g) {
    const { settings, save } = g.recipe;
    this.call(g, 's', null, () => { g.run = g.def.create(g.ctx, settings, save); });
  }
  ring(g, t) {
    g.timers = g.timers.filter(o => o !== t);
    this.call(g, 't', t.n, t.fn);
  }
  // Wer ist gerade da? Kommt nur ins Protokoll, wenn sich etwas geändert hat
  census(g) {
    const sig = this.boss + this.players.map(p => `|${p.id},${+!!(here(p) && !p.watch)},${p.name}`).join('');
    if (sig === g.sig) return;
    g.sig = sig;
    g.log.push(['e', g.now(), JSON.stringify([this.boss, this.players.map(p => [p.id, p.name, !!p.bot, !!here(p) && !p.watch, p.fig])])]);
  }
  // Ruft das Spiel auf: mit dem Zufall der Runde und einem Eintrag im Protokoll
  call(g, kind, x, fn, brief = 0) {
    if (g.log && g.sim === undefined) {
      this.census(g);
      g.log.push([kind, g.now(), kind === 'a' ? JSON.stringify(x) : x, brief]);
    }
    const real = Math.random;
    Math.random = g.rand;
    try { return fn(); } finally { Math.random = real; }
  }

  // ---- Leitung übergeben ----
  // 1. give: Spiel anhalten, alles an den Neuen schicken. 2. Der Neue baut es auf (adopt) und meldet 'took'.
  // 3. moved: alle bekommen 'move', der alte Raum schließt, der Neue öffnet denselben Code, alle verbinden sich neu (back).
  give(id, stay, token) {
    const p = this.players.find(q => q.id === id), g = this.game;
    if (!p || p.bot || !p.conn || id === this.boss || this.moving) return;
    this.calm();
    this.moving = { id, stay, timer: setTimeout(() => this.stay(), WAIT_TOOK) };
    if (g) {
      clearTimeout(g.halt?.timer);
      if (!g.halt || g.halt.go) this.hold(g, p, true, g.halt?.at);
    }
    const text = JSON.stringify(this.pack(p, stay, token)), n = Math.ceil(text.length / PART);
    for (let i = 0; i < n; i++) this.net.send(p.conn, { t: 'take', i, n, s: text.slice(i * PART, (i + 1) * PART) });
    this.update();
  }
  // Hat nicht geklappt: alles bleibt, wie es war
  stay() {
    const { id, timer } = this.moving ?? {}, g = this.game;
    if (!id) return;
    clearTimeout(timer);
    this.moving = null;
    const p = this.players.find(q => q.id === id);
    if (p?.conn) this.net.send(p.conn, { t: 'keep' });
    this.onEvent({ k: 'toast', text: `${p?.name ?? 'Der andere'} konnte nicht übernehmen. Die Seite dort einmal neu laden hilft meistens.` });
    if (g?.halt?.move) this.resume(g);
    this.update();
  }
  moved(game) {
    const { id, stay, timer } = this.moving, g = this.game, me = this.leader, name = this.players.find(p => p.id === id).name;
    clearTimeout(timer);
    for (const p of this.players) if (p.conn) this.net.send(p.conn, { t: 'move', name });
    // Wer geht, nimmt seine Spielzeit mit. Der Neue zählt ihn dafür nicht mehr.
    if (g && !stay && g.part.has(me) && g.part.size > 1) addResult({ id: g.uid, game: g.def.id, name: me.nick, fig: me.fig, sec: Math.round(g.part.get(me).ms / 1000) });
    this.end();
    this.shut();
    const net = this.net;
    setTimeout(() => net.close(), 300); // die letzten Nachrichten sollen noch raus
    forgetRoom();
    this.onMoved?.({ name, stay, lost: !!g && !game });
  }
  pack(to, stay, token) {
    const g = this.game, now = g?.now();
    if (g) this.players.forEach(p => this.clock(p, false));
    if (g?.log) this.census(g);
    return {
      code: this.code, boss: to.id, old: this.boss, stay, nextId: this.nextId, picked: this.picked, door: this.door, isOpen: this.isOpen, settings: this.settings,
      podium: this.podium, chat: this.chat, banned: [...this.banned],
      players: this.players.map(p => ({
        id: p.id, token: p.id === this.boss ? token : p.token, name: p.name, nick: p.nick, fig: p.fig, score: p.score, wins: p.wins, bot: !!p.bot,
        pub: p.id === this.boss ? myId() : p.pub, crownOn: p.crownOn, watch: p.watch, late: p.late, want: p.want,
        ms: p.id === this.boss && !stay ? null : g?.part.get(p)?.ms ?? null, there: !!p.conn || !!p.bot || (p.id === this.boss && stay),
      })),
      game: g && {
        id: g.def.id, uid: g.uid, now, halt: g.halt.move ? null : { id: g.halt.id, name: g.halt.name },
        recipe: g.def.save ? { ...g.recipe, seed: Math.floor(g.rand() * 2 ** 32), save: g.run.save() } : g.recipe, log: g.log,
        views: g.def.loose ? null : JSON.stringify(this.players.map(p => g.run.view(p.id))),
      },
    };
  }
  // Der Neue: Raum und Runde aus dem Paket aufbauen, noch ohne Netz
  adopt(k) {
    Object.assign(this, { boss: k.boss, nextId: k.nextId, podium: k.podium, chat: Array.isArray(k.chat) ? k.chat : [], banned: new Set(k.banned) });
    this.door = typeof k.door === 'string' ? k.door : null;
    this.isOpen = k.isOpen !== false;
    if (GAMES.some(g => g.id === k.picked)) this.picked = k.picked;
    for (const g of GAMES) for (const f of g.settings) { const v = setting(f, k.settings?.[g.id]?.[f.key]); if (v !== undefined) this.settings[g.id][f.key] = v; }
    this.players = k.players.filter(p => p.there || (k.game || k.podium)).map(p => {
      const me = p.id === k.boss, fig = cleanFig(p.fig);
      return {
        id: p.id, token: me ? null : p.token, name: text(p.name, 16) || 'Gast', nick: text(p.nick, 16) || 'Gast', fig, color: fig.c, score: +p.score || 0, wins: +p.wins || 0,
        bot: p.bot || undefined, pub: isPub(p.pub) ? p.pub : null, crownOn: !!p.crownOn, watch: !!p.watch, late: !!p.late, want: p.want ?? null,
        conn: null, online: me || p.bot, due: !me && !p.bot && p.there,
      };
    });
    if (!this.leader) throw new Error('Übergabe ohne neuen Leiter');
    // Wer leitet, spielt ab der nächsten Runde mit
    if (this.leader.watch) this.leader.watch = this.leader.late = !!k.game;
    this.lost = false;
    if (k.game) {
      try { this.replay(k); } catch (e) {
        console.warn('Übergabe', e);
        this.end();
        this.lost = true;
      }
    }
  }
  replay(k) {
    const { id, uid, now, recipe, log, views, halt } = k.game, def = GAMES.find(g => g.id === id);
    if (!def || !!def.save !== !log) throw new Error('unbekanntes Spiel');
    const g = this.build(def, recipe, log ? log[0][1] : now), asked = gefragt(id), own = [...asked];
    const env = x => { const [boss, list] = JSON.parse(x); g.env = list; g.env.boss = boss; };
    g.uid = uid;
    if (log) {
      asked.clear();
      recipe.used.forEach(q => asked.add(q));
      for (const [kind, t, x] of log) {
        g.sim = t;
        try {
          if (kind === 'e') env(x);
          else if (kind === 's') this.begin(g);
          else if (kind === 'c') this.call(g, 'c', null, () => g.run.changed?.());
          else if (kind === 'a') { const [pid, m] = JSON.parse(x); this.call(g, 'a', null, () => g.run.act(pid, m)); }
          else if (kind === 'k') this.call(g, 'k', null, g.ticks[x]);
          else if (kind === 't') { const timer = g.timers.find(o => o.n === x); if (!timer) throw new Error('Zeitgeber fehlt'); this.ring(g, timer); }
        } catch (e) { if (kind === 's' || kind === 't') throw e; } // was damals einen Fehler warf, tut es jetzt auch
      }
      g.sim = now;
      if (views && JSON.stringify(k.players.map(p => g.run.view(p.id))) !== views) throw new Error('Nachspielen ergibt etwas anderes');
      own.forEach(q => asked.add(q));
      g.log = log;
    } else {
      g.env = k.players.map(p => [p.id, p.name, p.bot, (p.there || p.id === k.old) && !p.watch, p.fig]);
      g.env.boss = k.boss;
      this.begin(g);
    }
    for (const p of k.players) { const q = this.players.find(o => o.id === p.id); if (q && Number.isFinite(p.ms)) g.part.set(q, { ms: p.ms, since: null }); }
    const at = Date.now();
    g.halt = { at, id: halt?.id ?? this.boss, name: halt?.name ?? this.leader.name, go: 0, timer: 0, move: !halt };
    g.off = at - now;
    g.sim = undefined;
    g.env = [];
  }
  // Nach der Übergabe geht es weiter, sobald alle wieder verbunden sind, spätestens nach einer Weile
  takeover() {
    for (const p of this.players.filter(q => q.due)) {
      p.grace = setTimeout(() => {
        p.due = false;
        if (!this.game && !this.podium) this.players = this.players.filter(q => q !== p);
        this.back();
        this.changed();
      }, BACK);
    }
    this.connect(true, true);
    const g = this.game;
    if (g?.halt?.move) g.halt.timer = setTimeout(() => this.back(true), WAIT_BACK);
    this.back();
    this.update();
  }
  back(now) {
    const g = this.game;
    if (!g?.halt?.move || g.halt.go || this.moving || (!now && this.players.some(p => p.due))) return;
    clearTimeout(g.halt.timer);
    this.soon(g, g.def.resume ?? 3000);
  }
  soon(g, ms) {
    g.halt.go = Date.now() + ms;
    g.halt.timer = setTimeout(() => { if (this.game === g) this.resume(g); }, ms);
  }

  // ---- Pause ----
  // Anhalten darf jeder, der mitspielt. Weiter geht es nur durch ihn selbst oder den Gastgeber.
  pause(p, on) {
    const g = this.game;
    if (!g?.run || p.watch || this.moving || typeof on !== 'boolean') return;
    if (on) {
      if (g.halt && !g.halt.go) return;
      if (g.halt) clearTimeout(g.halt.timer); // jemand drückt noch beim Herunterzählen
      this.hold(g, p, false, g.halt?.at);
    } else {
      if (!g.halt || g.halt.go || !this.mayResume(p)) return;
      if (!g.def.resume) return this.resume(g);
      // Spiele ohne Runden zählen kurz herunter, damit alle die Hände an der Steuerung haben
      clearTimeout(g.halt.timer);
      this.soon(g, g.def.resume);
    }
    this.update();
  }
  hold(g, p, move, at = Date.now()) {
    g.timers.forEach(t => clearTimeout(t.id));
    g.halt = { at, id: p.id, name: p.name, go: 0, timer: 0, move };
    this.players.forEach(q => this.clock(q, false));
  }
  mayResume(p) { return p.id === this.boss || p.id === this.game.halt.id; }
  resume(g) {
    clearTimeout(g.halt.timer);
    g.off += Date.now() - g.halt.at;
    g.halt = null;
    g.timers.forEach(g.arm);
    this.players.forEach(p => this.clock(p, true));
    this.changed(); // vielleicht ist in der Pause jemand gegangen
  }

  end() {
    if (!this.game) return;
    clearTimeout(this.game.halt?.timer);
    this.game.timers.forEach(t => clearTimeout(t.id));
    this.game.stops.forEach(stop => stop());
    try { this.game.run?.end?.(); } catch (e) { console.warn('Spielende', e); } // letzte Gelegenheit zum Speichern
    this.game = null;
    // Zu spät Gekommene spielen ab der nächsten Runde mit
    this.players.forEach(p => { if (p.late) p.watch = p.late = false; });
  }

  finish() {
    const name = this.game.def.name;
    const team = this.players.filter(p => !p.watch);
    const best = Math.max(0, ...team.map(p => p.score));
    const coop = !!this.game.def.coop;
    if (best > 0 && !coop) team.forEach(p => { if (p.score === best) p.wins++; });
    this.settle(true);
    const may = this.crowns();
    this.podium = {
      name, coop,
      list: team.map(p => ({ id: p.id, name: p.name, fig: p.fig, color: p.color, score: p.score, crown: p.crownOn && may.has(p) }))
        .sort((a, b) => b.score - a.score),
    };
    this.end();
    this.update();
  }

  // Wer darf die Krone tragen? Platz 1 bei den Punkten in der Rangliste, Bots nie.
  crowns() {
    const ranks = loadRanks(), best = top(ranks, 'pts', 1)[0]?.pts;
    const used = new Set();
    return new Set(this.players.filter(p => {
      // Die eigene ID kann sich ändern, wenn die Online-Anmeldung erst später klappt
      const pub = p.id === this.boss ? myId() : p.pub;
      if (p.bot || !best || used.has(pub) || ranks[pub]?.pts !== best) return false;
      return used.add(pub);
    }));
  }

  // ---- Senden ----
  event(p, ev) {
    if (p.id === this.boss) this.onEvent(ev);
    else if (p.conn) this.net.send(p.conn, { t: 'ev', ev });
  }

  update() {
    if (this.queued || this.closed) return;
    this.queued = true;
    queueMicrotask(() => { this.queued = false; if (!this.closed) this.flush(); });
  }

  // Geheime Einstellungen (eigene Wörter) sieht nur der Gastgeber, Gäste nur ob etwas gesetzt ist
  hidden(settings) {
    const out = { ...settings };
    for (const f of GAMES.find(g => g.id === this.picked).settings) {
      if (f.secret) out[f.key] = !!String(out[f.key] ?? '').trim();
    }
    return out;
  }

  flush() {
    const g = this.game;
    // Abgeschlossene Abschnitte kürzen (Striche der letzten Zeichnung)
    if (g?.log && g.run && g.def.brief) {
      const key = g.run.view(this.boss).key;
      if (g.key !== undefined && key !== g.key) g.log = g.log.filter(e => !e[3]);
      g.key = key;
    }
    const mine = this.settings[this.picked], theirs = this.hidden(mine);
    const may = this.crowns();
    // Sind echte Gäste da, zählen die Wünsche der Testspieler nicht
    const guests = this.players.some(p => !p.bot && p.id !== this.boss && p.online);
    const players = this.players.map(p => {
      const { id, name, fig, color, score, wins, online, bot, watch } = p;
      return { id, name, fig, color, score, wins, online, bot, watch, crown: p.crownOn && may.has(p), want: p.online && !(p.bot && guests) ? p.want ?? null : null, ready: !!(p.bot || p.ready) };
    });
    for (const p of this.players) {
      if (p.id !== this.boss && !p.conn) continue;
      const state = {
        code: this.code, you: p.id, host: this.boss, players, mayCrown: may.has(p), mute: this.mute(),
        picked: this.picked, door: this.door, isOpen: this.isOpen, settings: p.id === this.boss ? mine : theirs, podium: this.podium,
        chosen: this.chosen(), count: this.count && { left: Math.max(0, this.count.at - Date.now()), forced: this.count.forced },
        game: g && g.run && {
          id: g.def.id, view: g.halt ? { ...g.run.view(p.id), paused: true } : g.run.view(p.id), total: g.total, left: Math.max(0, g.ends - g.now()),
          paused: g.halt && { name: g.halt.name, leader: this.leader.name, move: !!g.halt.move, mine: this.mayResume(p), soon: g.halt.go ? Math.max(1, g.halt.go - Date.now()) : 0 },
        },
      };
      if (p.id === this.boss) this.onState(state); else this.net.send(p.conn, { t: 'state', state });
    }
    sessionStorage.setItem(SAVE, JSON.stringify({
      code: this.code, boss: this.boss, nextId: this.nextId, isOpen: this.isOpen,
      players: this.players.map(({ id, token, name, nick, fig, color, wins, bot, pub, crownOn, watch, late, want }) =>
        // Nach einem Neuladen läuft kein Spiel mehr, also spielen Zuspätgekommene mit
        ({ id, token, name, nick, fig, color, wins, bot, pub, crownOn, want, watch: watch && !late })),
    }));
  }

  shut() {
    this.closed = true;
    this.uncount();
    clearTimeout(this.sharing);
    clearInterval(this.botTimer);
    this.players.forEach(p => clearTimeout(p.grace));
  }
  // Doch nicht übernommen: weg damit, ohne etwas zu zählen
  discard() { this.end(); this.shut(); }
  close() {
    this.settle(false);
    clearTimeout(this.moving?.timer);
    this.end();
    this.shut();
    this.net?.close();
    forgetRoom();
  }
}
