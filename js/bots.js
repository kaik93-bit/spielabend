// Testmodus: Mitspieler vom Computer, damit man allein ausprobieren kann.
// Jede Funktion bekommt die Ansicht des Bots und liefert die Nachrichten, die er schickt.
import { pick } from './util.js';
import { DRAW_WORDS, SPY_WORDS } from './games/woerter.js';

export const BOT_NAMES = ['Bot Robo', 'Bot Blechi', 'Bot Pixel'];
const HINTS = ['Kennt jeder', 'Mag ich', 'Hatte ich gestern', 'Eher groß', 'Ganz typisch', 'Oft im Sommer', 'Denk an früher', 'Macht Spaß', 'Lieber nicht', 'Na klar'];
const rand = (a, b) => a + Math.random() * (b - a);

const PLAY = {
  malen(v, mem, age, h) {
    if (v.phase === 'pick') return v.mine && age > 2000 && mem.once('pick') ? [{ a: 'pick', i: Math.floor(rand(0, 3)) }] : [];
    if (v.phase !== 'draw') return [];
    if (v.mine) {
      if (mem.every('tell', 12000)) h.tell(`Testmodus: Gesucht ist „${v.word}“`);
      // Kritzelt eine Spirale, Stück für Stück
      mem.step ??= 0;
      if (mem.step >= 40) return [];
      const p = [];
      for (let k = 0; k <= 4; k++) {
        const t = (mem.step * 4 + k) / 8;
        p.push(Math.round(500 + Math.cos(t) * t * 15), Math.round(350 + Math.sin(t) * t * 15));
      }
      mem.step++;
      return [{ a: 'seg', n: 1, c: mem.ink ??= Math.floor(rand(2, 9)), w: 1, p }];
    }
    if (!v.can) return [];
    mem.solve ??= rand(15000, 35000);
    if (age > mem.solve) return mem.once('solve') ? [{ a: 'guess', g: h.word() }] : [];
    return age > 3000 && mem.every('try', 7000) ? [{ a: 'guess', g: pick(DRAW_WORDS) }] : [];
  },

  stadt(v, mem, age, h) {
    if (v.phase === 'write') {
      return age > 2500 && mem.once('write')
        ? v.cats.map((_, i) => ({ a: 'ans', r: v.round, i, v: Math.random() < 0.15 ? '' : v.letter + pick(['abumm', 'ingsda', 'uselfix', 'otteria', 'amalama']) }))
        : [];
    }
    // Zweifelt mit, wenn der Gastgeber zweifelt. Sonst ließe sich allein nichts überstimmen.
    const boss = h.hostView().table, out = [];
    v.table.forEach((rows, i) => rows.forEach(r => {
      const b = boss[i].find(x => x.id === r.id);
      if (!r.me && b && !b.me && b.voted !== r.voted) out.push({ a: 'veto', i, p: r.id });
    }));
    if (age > 1500 && mem.once('ready')) out.push({ a: 'ready', r: v.round });
    return out;
  },

  spion(v, mem, age) {
    mem.wait ??= rand(1500, 4000);
    if (age < mem.wait || !mem.once('go')) return [];
    if (v.myTurn) return [{ a: 'hint', at: v.at, h: pick(HINTS) }];
    if (v.phase === 'vote' && v.role !== 'watch') return [{ a: 'vote', p: pick(v.people.filter(p => !p.me)).id }];
    if (v.phase === 'guess' && v.role === 'spy') return [{ a: 'guess', g: pick(SPY_WORDS[v.cat]) }];
    return [];
  },

  quiz(v, mem, age) {
    mem.wait ??= rand(1500, 6000);
    return v.phase === 'ask' && age > mem.wait && mem.once('go') ? [{ a: 'pick', n: v.n, i: Math.floor(rand(0, 4)) }] : [];
  },
};

const memory = key => {
  const done = {};
  return {
    key, since: Date.now(),
    once: k => !done[k] && (done[k] = true),
    every: (k, ms) => Date.now() - (done[k] ?? -Infinity) >= ms && !!(done[k] = Date.now()),
  };
};

// Wird vom Host mehrmals pro Sekunde aufgerufen
export function playBots(host) {
  const g = host.game;
  if (!g?.run) return;
  const helpers = {
    hostView: () => g.run.view('p1'),
    word: () => host.players.map(p => g.run.view(p.id).word).find(Boolean) ?? '',
    // Das Lösungswort nur verraten, wenn der Gastgeber wirklich allein testet
    tell: text => { if (!host.players.some(p => !p.bot && p.id !== 'p1')) host.onEvent({ k: 'toast', text }); },
  };
  for (const p of host.players.filter(q => q.bot)) {
    if (host.game !== g) return;
    const v = g.run.view(p.id);
    if (p.mem?.game !== g || p.mem.key !== v.key) p.mem = Object.assign(memory(v.key), { game: g });
    for (const m of PLAY[g.def.id]?.(v, p.mem, Date.now() - p.mem.since, helpers) ?? []) {
      if (host.game === g) g.run.act(p.id, m);
    }
  }
}
