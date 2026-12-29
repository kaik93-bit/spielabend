// Läuft nur beim Gastgeber: verwaltet Spieler, Punkte und das laufende Spiel.
// Jeder Spieler bekommt nur die Ansicht, die er sehen darf.
import { openRoom } from './net.js';
import { GAMES } from './games/index.js';
import { text } from './util.js';
import { BOT_NAMES, playBots } from './bots.js';

const MAX_PLAYERS = 12;
const GRACE = 8000; // so lange darf jemand neu laden, bevor das Spiel ohne ihn weitergeht
const SAVE = 'spielabend-host';

export const savedRoom = () => { try { return JSON.parse(sessionStorage.getItem(SAVE)); } catch { return null; } };
export const forgetRoom = () => sessionStorage.removeItem(SAVE);

const defaults = game => Object.fromEntries(game.settings.map(s => [s.key, s.def]));

export class Host {
  constructor({ code, saved, name, onState, onEvent, onOpen, onFail }) {
    this.players = [];
    this.banned = new Set();
    this.nextId = 1;
    this.picked = GAMES[0].id;
    this.settings = Object.fromEntries(GAMES.map(g => [g.id, defaults(g)]));
    this.game = null;
    this.podium = null;
    this.onState = onState;
    this.onEvent = onEvent;
    if (saved) {
      this.nextId = saved.nextId;
      this.players = saved.players.map(p => ({ ...p, score: 0, online: p.id === 'p1' || !!p.bot, conn: null }));
      this.players[0].name = name;
    } else this.add(name, null, null);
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
  add(name, token, conn) {
    const used = new Set(this.players.map(p => p.color));
    let color = 0;
    while (used.has(color)) color++;
    const p = { id: 'p' + this.nextId++, token, conn, name, color, score: 0, wins: 0, online: true };
    this.players.push(p);
    return p;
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
      clearTimeout(p.grace);
    } else {
      if (this.players.filter(q => q.online).length >= MAX_PLAYERS) return no('Der Raum ist voll (12 Spieler).');
      let name = text(m.name, 16) || 'Gast';
      const base = name.slice(0, 13);
      for (let i = 2; this.players.some(q => q.name === name); i++) name = `${base} ${i}`;
      p = this.add(name, token, conn);
    }
    this.changed();
  }

  offline(conn) {
    const p = this.players.find(q => q.conn === conn);
    if (!p) return;
    p.conn = null;
    p.online = false;
    clearTimeout(p.grace);
    p.grace = setTimeout(() => {
      if (!this.game && !this.podium) this.players = this.players.filter(q => q !== p);
      this.changed();
    }, GRACE);
    this.update();
  }

  changed() {
    if (this.game) this.game.run.changed?.();
    this.update();
  }

  // ---- Aktionen ----
  act(pid, m) {
    if (!m || typeof m !== 'object') return;
    if (m.room) { if (pid === 'p1') this.control(m); return; }
    if (this.game) this.game.run.act(pid, m);
  }

  control(m) {
    if (m.room === 'pick' && !this.game && GAMES.some(g => g.id === m.id)) this.picked = m.id;
    if (m.room === 'set' && !this.game) this.settings[this.picked][m.key] = m.value;
    if (m.room === 'bots' && !this.game && !this.podium) {
      if (this.players.some(p => p.bot)) this.players = this.players.filter(p => !p.bot);
      else BOT_NAMES.slice(0, MAX_PLAYERS - this.players.length).forEach(n => { this.add(n, null, null).bot = true; });
    }
    if (m.room === 'start' && !this.game) this.start();
    if (m.room === 'stop') { this.end(); this.podium = null; }
    if (m.room === 'lobby') { this.podium = null; this.players = this.players.filter(p => p.online); }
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
    this.update();
  }

  start() {
    const def = GAMES.find(g => g.id === this.picked);
    this.players = this.players.filter(p => p.online);
    if (this.players.length < def.min) return;
    this.podium = null;
    this.players.forEach(p => { p.score = 0; });
    const g = this.game = { def, timers: [], ends: 0, total: 0, run: null };
    const alive = fn => () => { if (this.game === g) { fn(); this.update(); } };
    const ctx = {
      hostId: 'p1',
      online: () => this.players.filter(p => p.online).map(p => p.id),
      isOnline: id => this.players.some(p => p.id === id && p.online),
      name: id => this.players.find(p => p.id === id)?.name ?? 'Jemand',
      score: (id, n) => { const p = this.players.find(q => q.id === id); if (p) p.score += n; },
      // Neue Phase mit Zeitlimit; alte Zeitgeber verfallen. ms=0: ohne Limit
      phase: (ms, fn) => {
        g.timers.forEach(clearTimeout);
        g.timers = ms ? [setTimeout(alive(fn), ms)] : [];
        g.total = ms;
        g.ends = Date.now() + ms;
      },
      also: (ms, fn) => g.timers.push(setTimeout(alive(fn), ms)),
      left: () => Math.max(0, g.ends - Date.now()),
      update: () => this.update(),
      emit: (ev, except) => this.players.forEach(p => { if (p.id !== except) this.event(p, ev); }),
      to: (id, ev) => { const p = this.players.find(q => q.id === id); if (p) this.event(p, ev); },
      finish: () => this.finish(),
    };
    g.run = def.create(ctx, { ...this.settings[def.id] });
    this.update();
  }

  end() {
    if (this.game) this.game.timers.forEach(clearTimeout);
    this.game = null;
  }

  finish() {
    const name = this.game.def.name;
    this.end();
    const top = Math.max(...this.players.map(p => p.score));
    if (top > 0) this.players.forEach(p => { if (p.score === top) p.wins++; });
    this.podium = {
      name,
      list: this.players.map(p => ({ id: p.id, name: p.name, color: p.color, score: p.score }))
        .sort((a, b) => b.score - a.score),
    };
    this.update();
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

  flush() {
    const g = this.game;
    const players = this.players.map(({ id, name, color, score, wins, online, bot }) => ({ id, name, color, score, wins, online, bot }));
    for (const p of this.players) {
      if (p.id !== 'p1' && !p.conn) continue;
      const state = {
        code: this.code, you: p.id, host: 'p1', players,
        picked: this.picked, settings: this.settings[this.picked], podium: this.podium,
        game: g && g.run && { id: g.def.id, view: g.run.view(p.id), total: g.total, left: Math.max(0, g.ends - Date.now()) },
      };
      if (p.id === 'p1') this.onState(state); else this.net.send(p.conn, { t: 'state', state });
    }
    sessionStorage.setItem(SAVE, JSON.stringify({
      code: this.code, nextId: this.nextId,
      players: this.players.map(({ id, token, name, color, wins, bot }) => ({ id, token, name, color, wins, bot })),
    }));
  }

  close() { this.end(); clearInterval(this.botTimer); this.net.close(); forgetRoom(); }
}
