// Läuft nur beim Gastgeber: verwaltet Spieler, Punkte und das laufende Spiel.
// Jeder Spieler bekommt nur die Ansicht, die er sehen darf.
import { openRoom } from './net.js';
import { GAMES } from './games/index.js';
import { pick, text, ticker } from './util.js';
import { BOT_NAMES, playBots } from './bots.js';
import { cleanFig, randomFig } from './figur.js';
import { myId, isPub, myStats, loadRanks, mergeRanks, top, addResult } from './rangliste.js';

export const MAX_PLAYERS = 12;
const GRACE = 8000; // so lange darf jemand neu laden, bevor das Spiel ohne ihn weitergeht
const SAVE = 'kellerkinder-host';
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

const here = p => p.online || p.due;

export class Host {
  constructor({ code, saved, name, fig, onState, onEvent, onOpen, onFail }) {
    this.players = [];
    this.banned = new Set();
    this.nextId = 1;
    this.picked = GAMES[0].id;
    this.door = null; // offene Tür beim Gastgeber; ohne Tür ist noch kein Spiel gewählt
    this.settings = Object.fromEntries(GAMES.map(g => [g.id, defaults(g)]));
    this.game = null;
    this.podium = null;
    this.chat = [];
    this.onState = onState;
    this.onEvent = onEvent;
    if (saved) {
      this.nextId = saved.nextId;
      this.players = saved.players.map(p => {
        const look = cleanFig(p.fig ?? { c: p.color });
        return { ...p, fig: look, color: look.c, score: 0, online: p.id === 'p1' || !!p.bot, conn: null };
      });
      this.players[0].name = this.players[0].nick = name;
      if (fig) this.dress(this.players[0], fig);
    } else this.add(name, null, null, fig);
    const me = this.players[0];
    me.pub = myId();
    myStats(me.nick, me.fig);
    this.code = code;
    this.botTimer = setInterval(() => playBots(this), 300);
    this.net = openRoom(code, !!saved, {
      open: c => { this.code = c; onOpen(c); this.update(); },
      fail: onFail,
      message: (conn, m) => this.receive(conn, m),
      leave: conn => this.offline(conn),
    });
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
      this.changed();
    }, GRACE);
    this.update();
  }

  changed() {
    if (this.game && !this.game.halt) this.game.run.changed?.(); // in der Pause darf jeder kurz neu laden
    this.update();
  }

  // ---- Aktionen ----
  act(pid, m) {
    if (!m || typeof m !== 'object') return;
    if (m.room) { if (pid === 'p1') this.control(m); return; }
    const p = this.players.find(q => q.id === pid);
    if (!p) return;
    if (m.me) return this.personal(p, m);
    if (this.game?.halt && !['sync', ...this.game.def.still ?? []].includes(m.a)) return;
    // Zuschauer spielen nicht. Ausnahme: Das bisherige Bild, alte Farbkleckse und die Arena dürfen sie abholen.
    if (this.game && (!p.watch || (['malen', 'farbe', 'claim'].includes(this.game.def.id) && m.a === 'sync'))) this.game.run.act(pid, m);
  }

  // Was jeder für sich selbst einstellen darf
  personal(p, m) {
    if (m.me === 'fig') {
      this.dress(p, m.fig);
      const entry = p.pub && loadRanks()[p.pub];
      if (p.id === 'p1') { myStats(p.nick, p.fig); this.share(); }
      else if (entry) this.merge({ [p.pub]: { ...entry, name: p.nick, fig: p.fig } }, p.pub);
    } else if (m.me === 'crown') {
      p.crownOn = m.on === true;
    } else if (m.me === 'watch') {
      if (p.id === 'p1' || typeof m.on !== 'boolean' || p.watch === m.on || (this.game && m.on)) return;
      p.watch = m.on;
      p.late = false;
      if (this.game) { this.clock(p, true); return this.changed(); }
    } else if (m.me === 'want') {
      // Wunsch für das nächste Spiel, eine Stimme je Spieler. Der Gastgeber sucht selbst aus.
      if (this.game || p.id === 'p1' || !(m.id === null || GAMES.some(g => g.id === m.id))) return;
      p.want = m.id;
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
  mute() { return !!this.game?.run && !!this.game.def.mute?.(this.game.run.view('p1')); }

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
      this.players.forEach(p => { if (p.id !== 'p1') this.event(p, { k: 'ranks', list }); });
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
      if (p.id === 'p1') { if (addResult(result)) this.share(); }
      else if (p.conn) this.event(p, result);
      else (p.pending ??= []).push(result);
    }
  }

  control(m) {
    if (m.room === 'door') this.door = typeof m.id === 'string' ? m.id : null;
    if (m.room === 'pick' && !this.game && GAMES.some(g => g.id === m.id)) this.picked = m.id;
    if (m.room === 'set' && !this.game) {
      const value = setting(GAMES.find(g => g.id === this.picked).settings.find(f => f.key === m.key), m.value);
      if (value !== undefined) this.settings[this.picked][m.key] = value;
    }
    if (m.room === 'bots' && !this.game && !this.podium) {
      if (this.players.some(p => p.bot)) this.players = this.players.filter(p => !p.bot);
      else BOT_NAMES.slice(0, Math.max(0, MAX_PLAYERS - this.players.length)).forEach(n => { this.add(n, null, null, randomFig()).bot = true; });
    }
    if (m.room === 'start' && !this.game) this.start();
    if (m.room === 'stop') { this.settle(false); this.end(); this.podium = null; this.players = this.players.filter(here); }
    if (m.room === 'lobby') { this.podium = null; this.players = this.players.filter(here); }
    if (m.room === 'kick' && m.id !== 'p1') {
      const p = this.players.find(q => q.id === m.id);
      if (p) {
        if (p.token) this.banned.add(p.token);
        this.players = this.players.filter(q => q !== p);
        clearTimeout(p.grace);
        if (p.conn) { this.net.send(p.conn, { t: 'bye', why: 'Der Gastgeber hat dich aus dem Raum entfernt.' }); this.net.drop(p.conn); }
        return this.changed();
      }
    }
    if (!this.game) this.players.forEach(p => { if (p.bot) p.want ??= pick(GAMES).id; }); // Testspieler wünschen sich irgendwas
    this.update();
  }

  start() {
    const def = GAMES.find(g => g.id === this.picked);
    this.players = this.players.filter(here);
    const team = this.players.filter(p => p.online && !p.watch);
    if (team.length < def.min) return;
    this.podium = null;
    this.players.forEach(p => { p.score = 0; p.want = null; }); // nach dem Spiel wird neu abgestimmt
    const alive = fn => () => { if (this.game === g) { fn(); this.update(); } };
    const g = this.game = { def, timers: [], stops: [], ends: 0, total: 0, run: null, uid: newId(), part: new Map(), halt: null, off: 0 };
    g.now = () => (g.halt ? g.halt.at : Date.now()) - g.off;
    // Zeitgeber merken sich ihre Spielzeit, damit die Pause sie anhalten und wieder stellen kann
    g.arm = t => { t.id = setTimeout(alive(() => { g.timers = g.timers.filter(o => o !== t); t.fn(); }), Math.max(0, t.at - g.now())); };
    const later = (ms, fn) => { const t = { at: g.now() + ms, fn }; g.timers.push(t); if (!g.halt) g.arm(t); };
    team.forEach(p => this.clock(p, true));
    const playing = p => here(p) && !p.watch;
    const ctx = {
      hostId: 'p1',
      online: () => this.players.filter(playing).map(p => p.id),
      isOnline: id => this.players.some(p => p.id === id && playing(p)),
      name: id => this.players.find(p => p.id === id)?.name ?? 'Jemand',
      isBot: id => !!this.players.find(p => p.id === id)?.bot,
      fig: id => this.players.find(p => p.id === id)?.fig ?? null,
      score: (id, n) => { const p = this.players.find(q => q.id === id); if (p && !p.watch) p.score += n; },
      now: g.now, // Spielzeit: steht in der Pause still
      // Neue Phase mit Zeitlimit; alte Zeitgeber verfallen. ms=0: ohne Limit
      phase: (ms, fn) => {
        g.timers.forEach(t => clearTimeout(t.id));
        g.timers = [];
        g.total = ms;
        g.ends = g.now() + ms;
        if (ms) later(ms, fn);
      },
      every: (ms, fn) => g.stops.push(ticker(ms, () => { if (this.game === g && !g.halt) fn(); })), // ohne neue Ansicht
      also: later,
      left: () => Math.max(0, g.ends - g.now()),
      update: () => this.update(),
      emit: (ev, except) => this.players.forEach(p => { if (p.id !== except) this.event(p, ev); }),
      to: (id, ev) => { const p = this.players.find(q => q.id === id); if (p) this.event(p, ev); },
      finish: () => this.finish(),
    };
    g.run = def.create(ctx, { ...this.settings[def.id] });
    this.update();
  }

  // ---- Pause ----
  // Anhalten darf jeder, der mitspielt. Weiter geht es nur durch ihn selbst oder den Gastgeber.
  pause(p, on) {
    const g = this.game;
    if (!g?.run || p.watch || typeof on !== 'boolean') return;
    if (on) {
      if (g.halt && !g.halt.go) return;
      if (g.halt) clearTimeout(g.halt.timer); // jemand drückt noch beim Herunterzählen
      const at = g.halt?.at ?? Date.now();
      g.timers.forEach(t => clearTimeout(t.id));
      g.halt = { at, id: p.id, name: p.name, go: 0, timer: 0 };
      this.players.forEach(q => this.clock(q, false));
    } else {
      if (!g.halt || g.halt.go || !this.mayResume(p)) return;
      if (!g.def.resume) return this.resume(g);
      // Spiele ohne Runden zählen kurz herunter, damit alle die Hände an der Steuerung haben
      g.halt.go = Date.now() + g.def.resume;
      g.halt.timer = setTimeout(() => { if (this.game === g) this.resume(g); }, g.def.resume);
    }
    this.update();
  }
  mayResume(p) { return p.id === 'p1' || p.id === this.game.halt.id; }
  resume(g) {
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
      const pub = p.id === 'p1' ? myId() : p.pub;
      if (p.bot || !best || used.has(pub) || ranks[pub]?.pts !== best) return false;
      return used.add(pub);
    }));
  }

  // ---- Senden ----
  event(p, ev) {
    if (p.id === 'p1') this.onEvent(ev);
    else if (p.conn) this.net.send(p.conn, { t: 'ev', ev });
  }

  update() {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => { this.queued = false; this.flush(); });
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
    const mine = this.settings[this.picked], theirs = this.hidden(mine);
    const may = this.crowns();
    // Sind echte Gäste da, zählen die Wünsche der Testspieler nicht
    const guests = this.players.some(p => !p.bot && p.id !== 'p1' && p.online);
    const players = this.players.map(p => {
      const { id, name, fig, color, score, wins, online, bot, watch } = p;
      return { id, name, fig, color, score, wins, online, bot, watch, crown: p.crownOn && may.has(p), want: p.online && !(p.bot && guests) ? p.want ?? null : null };
    });
    for (const p of this.players) {
      if (p.id !== 'p1' && !p.conn) continue;
      const state = {
        code: this.code, you: p.id, host: 'p1', players, mayCrown: may.has(p), mute: this.mute(),
        picked: this.picked, door: this.door, settings: p.id === 'p1' ? mine : theirs, podium: this.podium,
        game: g && g.run && {
          id: g.def.id, view: g.halt ? { ...g.run.view(p.id), paused: true } : g.run.view(p.id), total: g.total, left: Math.max(0, g.ends - g.now()),
          paused: g.halt && { name: g.halt.name, leader: this.players[0].name, mine: this.mayResume(p), soon: g.halt.go ? Math.max(1, g.halt.go - Date.now()) : 0 },
        },
      };
      if (p.id === 'p1') this.onState(state); else this.net.send(p.conn, { t: 'state', state });
    }
    sessionStorage.setItem(SAVE, JSON.stringify({
      code: this.code, nextId: this.nextId,
      players: this.players.map(({ id, token, name, nick, fig, color, wins, bot, pub, crownOn, watch, late, want }) =>
        // Nach einem Neuladen läuft kein Spiel mehr, also spielen Zuspätgekommene mit
        ({ id, token, name, nick, fig, color, wins, bot, pub, crownOn, want, watch: watch && !late })),
    }));
  }

  close() {
    this.settle(false);
    this.end();
    clearTimeout(this.sharing);
    clearInterval(this.botTimer);
    this.net.close();
    forgetRoom();
  }
}
