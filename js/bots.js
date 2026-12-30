// Testmodus: Mitspieler vom Computer, damit man allein ausprobieren kann.
// Jede Funktion bekommt die Ansicht des Bots und liefert die Nachrichten, die er schickt.
import { pick } from './util.js';
import { DRAW_WORDS } from './games/woerter.js';
import * as Z from './sauger/zahlen.js';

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
      // Eine Kategorie nach der anderen, damit man den Fortschritt sieht
      mem.n ??= 0;
      mem.pace ??= rand(1800, 4500);
      if (age < 2000 || mem.n >= v.cats.length || !mem.every('ans', mem.pace)) return [];
      return [{ a: 'ans', r: v.round, i: mem.n++, v: Math.random() < 0.15 ? '' : v.letter + pick(['abumm', 'ingsda', 'uselfix', 'otteria', 'amalama']) }];
    }
    // Zweifelt mit, wenn der Gastgeber zweifelt. Sonst ließe sich allein nichts überstimmen.
    const boss = h.hostView().table, out = [];
    v.table.forEach((rows, i) => rows.forEach(r => {
      const b = boss[i].find(x => x.id === r.id);
      if (!r.me && b && !b.me && b.voted !== r.voted) out.push({ a: 'veto', r: v.round, i, p: r.id });
    }));
    if (age > 1500 && mem.once('ready')) out.push({ a: 'ready', r: v.round, i: v.at });
    return out;
  },

  spion(v, mem, age, h) {
    mem.wait ??= rand(1500, 4000);
    if (v.phase === 'talk' && h.hostView().ready && mem.once('ready')) return [{ a: 'ready', r: v.round }];
    if (v.phase === 'talk') { // Hinweis erst, wenn er an der Reihe ist
      if (!v.people.some(p => p.me && p.turn)) return [];
      mem.from ??= age;
      if (age - mem.from < mem.wait) return [];
    }
    if (age < mem.wait || !mem.once('go')) return [];
    if (v.phase === 'talk' && v.role !== 'watch') return [{ a: 'say', r: v.round, h: pick(HINTS) }];
    if (v.phase === 'vote' && v.role !== 'watch') return [{ a: 'vote', p: pick(v.people.filter(p => !p.me)).id }];
    if (v.canGuess) return [{ a: 'guess', g: pick(v.options) }];
    return [];
  },

  quiz(v, mem, age) {
    mem.wait ??= rand(1500, 6000);
    return v.phase === 'ask' && age > mem.wait && mem.once('go') ? [{ a: 'pick', n: v.n, i: Math.floor(rand(0, 4)) }] : [];
  },

  // Tipp und Bedenkzeit kommen aus den Regeln (botTip), damit die Streuung zur Frage passt
  schaetz(v, mem, age, h, id) {
    if (v.phase !== 'frage' || v.watch || v.mine != null) return [];
    mem.tip ??= h.botTip(id);
    const t = mem.tip;
    return t && t.v != null && age >= t.wait && mem.once('go') ? [{ a: 'tipp', n: v.n, v: t.v, x: t.x }] : [];
  },

  // Fährt zum nächsten passenden Ding, beim Boss hinter ihm her. Einkaufen dürfen nur Menschen.
  sauger(v, mem) {
    const now = Date.now(), dt = Math.min(1, (now - (mem.at ?? now)) / 1000), s = v.s;
    mem.at = now;
    mem.x ??= rand(-8, 8);
    mem.z ??= rand(-6, 6);
    mem.lazy ??= rand(0.55, 0.8);
    const things = [];
    v.gens.forEach((gen, i) => { if (gen % 2 === 0 && Z.SLOT_TIER[i] <= Z.localSize(s)) things.push({ i, gen, ...Z.thing(s.place, i, gen) }); });
    const far = t => Math.hypot(t.x - mem.x, t.z - mem.z);
    if (mem.place !== s.place || !things.some(t => t.i === mem.aim && t.gen === mem.gen)) mem.aim = null;
    if (mem.aim == null) {
      const next = things.map(t => [far(t) + rand(0, 5), t]).sort((a, b) => a[0] - b[0])[0]?.[1];
      Object.assign(mem, { aim: next?.i, gen: next?.gen, place: s.place });
    }
    const trap = v.boss?.zones.find(q => far(q) < q.r + 0.4); // meistens weichen sie aus
    const goal = trap && mem.lazy > 0.6 ? { x: mem.x * 2 - trap.x + 0.1, z: mem.z * 2 - trap.z } : v.boss ?? things.find(t => t.i === mem.aim);
    if (goal) {
      const d = far(goal), go = Math.min(Math.max(0, d - (goal === v.boss ? 2.2 : 0.3)), Z.speedOf(s) * mem.lazy * dt);
      if (d > 0.01) { mem.x += (goal.x - mem.x) / d * go; mem.z += (goal.z - mem.z) / d * go; mem.r = Math.atan2(goal.x - mem.x, goal.z - mem.z); }
    }
    const near = things.filter(t => far(t) < Z.rangeOf(s)).slice(0, 2);
    return [{ a: 'pos', x: mem.x, z: mem.z, r: mem.r ?? 0 }, ...near.length ? [{ a: 'take', l: near.map(t => [t.i, t.gen]) }] : []];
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
    botTip: id => g.run.botTip?.(id), // was ein Bot schätzt, steht in keiner view
    word: () => host.players.map(p => g.run.view(p.id).word).find(Boolean) ?? '',
    // Das Lösungswort nur verraten, wenn der Gastgeber wirklich allein testet
    tell: text => { if (!host.players.some(p => !p.bot && p.id !== 'p1')) host.onEvent({ k: 'toast', text }); },
  };
  for (const p of host.players.filter(q => q.bot)) {
    if (host.game !== g) return;
    // Je Bot abfangen: ein Fehler darf weder den Gastgeber noch die anderen Bots anhalten
    try {
      const v = g.run.view(p.id);
      if (p.mem?.game !== g || p.mem.key !== v.key) p.mem = Object.assign(memory(v.key), { game: g });
      for (const m of (PLAY[g.def.id] ?? g.def.bot)?.(v, p.mem, Date.now() - p.mem.since, helpers, p.id) ?? []) {
        if (host.game === g) g.run.act(p.id, m);
      }
    } catch (e) {
      console.warn('Testspieler', p.name, e);
    }
  }
}
