// Staubsauger-Simulator: alle saugen gemeinsam, Beute und Verbesserungen gehören allen.
// Hier läuft nur der Teil des Gastgebers. Zahlen: js/sauger/zahlen.js, Bild und Bedienung: js/sauger/spiel.js
import { html, put, $ } from '../util.js';
import * as Z from '../sauger/zahlen.js';

const TICK = 100, SECOND = 1000, SAVE_EVERY = 5000, SHARE_EVERY = 30000;
const POINTS_MAX = 1500; // Punkte je Runde, sonst würde Dauersaugen die Rangliste sprengen
const KEY = 'kellerkinder-sauger-', COPIES = 'kellerkinder-sauger-kopien';
const readJson = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const writeJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privates Fenster oder voll */ } };
const sum = s => ({ id: s.id, place: s.place, runs: s.runs, time: s.time, size: s.up.size ?? 0 });
const real = v => Number.isFinite(v) ? v : 0;
const clamp = (v, m) => Math.max(-m, Math.min(m, real(v)));

// Kopien der Spielstände von anderen Gastgebern: höchstens drei, die neuesten
export function keepCopy(raw) {
  const s = Z.cleanSave(raw);
  if (!s) return;
  const all = [s, ...copies().filter(c => c.id !== s.id)].sort((a, b) => b.saved - a.saved).slice(0, 3);
  writeJson(COPIES, all);
}
export const copies = () => { const l = readJson(COPIES); return Array.isArray(l) ? l.map(Z.cleanSave).filter(Boolean) : []; };

function create(ctx, settings) {
  const slot = KEY + settings.slot;
  let s, away = null, gens, gold, boss, zones, now = Date.now();
  const men = new Map();    // Spieler: Ort, Rausch, Wartezeiten
  const offers = new Map(); // Spielstände, die Mitspieler mitgebracht haben
  let got = [], back = [], lastSave = now, lastShare = now, lastSecond = now, asked = 0;

  const man = id => {
    let m = men.get(id);
    if (!m) {
      const i = men.size;
      men.set(id, m = { x: (i % 4) * 2.4 - 3.6, z: 4 + Math.floor(i / 4) * 2.4, r: Math.PI, on: false, combo: 0, last: 0, turbo: 0, turboEnd: 0, magnet: 0, stun: 0, n: 0, pts: 0, sum: 0 });
    }
    return m;
  };
  const people = () => ctx.online().length;
  const size = () => s.up.size ?? 0;

  function load(save) {
    s = save ?? Z.newSave();
    s.up.size ??= s.place * Z.TIERS;
    away = null;
    const gone = s.saved ? Math.max(0, (Date.now() - s.saved) / 1000) : 0;
    if (gone > 60 && s.up.robot) {
      const sec = Math.min(gone, Z.nightHours(s) * 3600), dust = Z.autoRate(s) * sec * Z.nightShare(s);
      earn(dust);
      away = { sec: Math.round(gone), dust };
    }
    fill();
  }
  function fill() {
    gens = Array.from({ length: Z.SLOTS }, () => Math.floor(Math.random() * 5000) * 2); // gerade = liegt da, ungerade = weg
    gold = new Set();
    back = [];
    boss = null;
    zones = [];
  }
  function earn(n) { s.dust += n; s.total += n; }
  function store() {
    s.saved = Date.now();
    writeJson(slot, s);
  }

  // Ein Ding einsammeln. Gibt zurück, was es wert war.
  function take(id, i) {
    const m = man(id), t = Z.thing(s.place, i, gens[i]), shiny = gold.has(i);
    m.combo = now - m.last < 2500 ? m.combo + 1 : 1;
    m.last = now;
    const n = Z.worth(s.place * Z.TIERS + t.tier) * Z.times(s, people()) * Z.crowd(people()) * Z.comboTimes(s, m.combo) * (shiny ? Z.goldTimes(s) : 1);
    earn(n);
    m.sum += n;
    s.album[t.kind] = (s.album[t.kind] ?? 0) + 1;
    if (++m.n % 5 === 0 && m.pts < POINTS_MAX) { m.pts++; ctx.score(id, 1); }
    gens[i]++;
    gold.delete(i);
    back.push([now + Z.respawnMs(s) * (0.7 + Math.random() * 0.6) * (1 + t.tier * 0.15), i]);
    got.push([i, gens[i], id, n, shiny ? 1 : 0, m.combo]);
  }
  const free = i => gens[i] % 2 === 0 && Z.SLOT_TIER[i] <= Z.localSize(s);

  const ACT = {
    pos(id, m) {
      const p = man(id);
      p.x = clamp(m.x, Z.HALF.x); p.z = clamp(m.z, Z.HALF.z); p.r = real(m.r) % (Math.PI * 2); p.on = true;
    },
    take(id, m) {
      if (!Array.isArray(m.l)) return;
      const p = man(id), far = Z.rangeOf(s) * 1.6 + 7; // Spielraum für die Leitung
      for (const e of m.l.slice(0, 40)) {
        const [i, gen] = Array.isArray(e) ? e : [];
        if (!Number.isInteger(i) || i < 0 || i >= Z.SLOTS || gens[i] !== gen || !free(i)) continue;
        const t = Z.thing(s.place, i, gen);
        if (Math.hypot(t.x - p.x, t.z - p.z) <= far) take(id, i);
      }
    },
    buy(id, m) {
      const u = Z.UPGRADES.find(x => x.key === m.k);
      if (!u || s.place + (s.runs ? 9 : 0) < u.from) return;
      let n = 0;
      for (const max = m.n === 10 ? 10 : 1; n < max && !Z.maxed(s, u.key); n++) {
        const c = Z.price(s, u.key);
        if (s.dust < c) break;
        s.dust -= c;
        s.up[u.key] = (s.up[u.key] ?? 0) + 1;
      }
      if (n) { ctx.emit({ k: 'sauger-buy', key: u.key, by: id, level: s.up[u.key] }); ctx.update(); }
    },
    perk(id, m) {
      const p = Z.PERKS.find(x => x.key === m.k), c = p && Z.perkPrice(s, p.key);
      if (!p || (s.perks[p.key] ?? 0) >= p.max || s.gold < c) return;
      s.gold -= c;
      s.perks[p.key] = (s.perks[p.key] ?? 0) + 1;
      Z.startLevels(s);
      ctx.emit({ k: 'sauger-buy', key: p.key, by: id, level: s.perks[p.key] });
      ctx.update();
    },
    turbo(id) {
      const p = man(id);
      if (!s.up.turbo || now < p.turbo) return;
      p.turboEnd = now + Z.turboMs(s);
      p.turbo = p.turboEnd + Z.TURBO_WAIT;
      ctx.emit({ k: 'sauger-turbo', id, ms: Z.turboMs(s), wait: p.turbo - now });
    },
    magnet(id) {
      const p = man(id);
      if (!s.up.magnet || now < p.magnet) return;
      p.magnet = now + Z.MAGNET_WAIT;
      const r = Z.magnetRange(s);
      ctx.emit({ k: 'sauger-magnet', id, r, wait: Z.MAGNET_WAIT });
      for (let i = 0; i < Z.SLOTS; i++) {
        if (!free(i)) continue;
        const t = Z.thing(s.place, i, gens[i]);
        if (Math.hypot(t.x - p.x, t.z - p.z) <= r) take(id, i);
      }
    },
    boss() {
      if (boss || s.done || Z.localSize(s) < Z.TIERS - 1) return;
      if (!s.baited) {
        const c = Z.baitPrice(s);
        if (s.dust < c) return;
        s.dust -= c;
        s.baited = true; // wer verliert, muss den Köder nicht noch einmal zahlen
      }
      const hp = Z.bossHp(s, people());
      boss = { hp, max: hp, x: 0, z: -4, ends: now + Z.BOSS_MS, next: now + 4000, t: 0, hits: new Map(), n: people() };
      ctx.emit({ k: 'sauger-boss', on: true });
      ctx.update();
    },
    bang(id) {
      if (id !== ctx.hostId || !s.done) return;
      const plus = Z.goldFor(s);
      s = Z.bigBang(s);
      s.up.size ??= 0;
      fill();
      store();
      ctx.emit({ k: 'sauger-place', place: 0, bang: plus });
      ctx.update();
    },
    // Mitspieler bringen Spielstände mit, die sie von früheren Runden haben
    bring(id, m) {
      if (id === ctx.hostId || !Array.isArray(m.l)) return;
      for (const raw of m.l.slice(0, 3)) {
        const o = Z.cleanSave(raw);
        if (!o || offers.size >= 12 || (o.id === s.id && o.time <= s.time + 30)) continue;
        const old = offers.get(o.id);
        if (!old || old.save.time < o.time) offers.set(o.id, { save: o, by: id });
      }
      ctx.update();
    },
    adopt(id, m) {
      const o = id === ctx.hostId && offers.get(m.id);
      if (!o) return;
      if (s.time > 60) keepCopy(s); // der bisherige Stand bleibt als Kopie erhalten
      offers.clear();
      load(o.save);
      store();
      ctx.emit({ k: 'sauger-place', place: s.place });
      ctx.update();
    },
    fresh(id) {
      if (id !== ctx.hostId) return;
      if (s.time > 60) keepCopy(s);
      load(null);
      store();
      ctx.emit({ k: 'sauger-place', place: 0 });
      ctx.update();
    },
    end(id) { if (id === ctx.hostId) ctx.finish(); },
  };

  function fight(dt) {
    if (now > boss.ends) {
      boss = null; zones = [];
      s.fails++;
      ctx.emit({ k: 'sauger-boss', on: false, won: false });
      return ctx.update();
    }
    boss.t += dt;
    const sp = 1 + s.place * 0.12, reach = Z.bossRange(s);
    boss.x = Math.sin(boss.t * 0.31 * sp) * 13; boss.z = Math.sin(boss.t * 0.47 * sp + 1) * 8;
    for (const id of ctx.online()) {
      const p = man(id);
      if (!p.on || now < p.stun || Math.hypot(p.x - boss.x, p.z - boss.z) > reach) continue;
      const d = Z.bossHit(s) * dt * (now < p.turboEnd ? 2 : 1);
      boss.hp -= d;
      boss.hits.set(id, (boss.hits.get(id) ?? 0) + d);
    }
    // Schläge kündigen sich als roter Kreis an. Wer drin bleibt, ist kurz außer Gefecht.
    if (now > boss.next) {
      boss.next = now + Math.max(2200, 4200 - s.place * 350);
      const aims = ctx.online().filter(id => man(id).on).sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(people() / 4));
      for (const id of aims) {
        const z = { x: man(id).x, z: man(id).z, r: 2.6 + s.place * 0.15, at: now + 1300 };
        zones.push(z);
        ctx.emit({ k: 'sauger-zone', x: z.x, z: z.z, r: z.r, ms: 1300 });
      }
    }
    zones = zones.filter(z => {
      if (now < z.at) return true;
      for (const id of ctx.online()) {
        const p = man(id);
        if (p.on && Math.hypot(p.x - z.x, p.z - z.z) < z.r) { p.stun = now + 1800; p.combo = 0; ctx.emit({ k: 'sauger-stun', id, ms: 1800 }); }
      }
      return false;
    });
    if (boss.hp > 0) return;
    // Geschafft
    const gain = Z.worth(size()) * 400 * Z.times(s, people());
    for (const id of boss.hits.keys()) { const p = man(id), n = Math.min(40, POINTS_MAX - p.pts); if (n > 0) { p.pts += n; ctx.score(id, n); } }
    boss = null; zones = [];
    s.baited = false;
    s.fails = 0;
    earn(gain);
    ctx.emit({ k: 'sauger-boss', on: false, won: true, dust: gain });
    if (s.place < Z.PLACES.length - 1) {
      s.place++;
      s.up.size = s.place * Z.TIERS;
      fill();
      ctx.emit({ k: 'sauger-place', place: s.place });
    } else s.done = true;
    store();
    ctx.update();
  }

  function tick() {
    const t = Date.now(), dt = Math.min(5, (t - now) / 1000); // im Hintergrund-Tab laufen Zeitgeber seltener
    now = t;
    if (boss) fight(Math.min(dt, 1));
    const fresh = [];
    back = back.filter(([at, i]) => {
      if (at > now) return true;
      gens[i]++;
      if (Math.random() < Z.goldChance(s)) gold.add(i);
      fresh.push([i, gens[i], gold.has(i) ? 1 : 0]);
      return false;
    });
    if (now - lastSecond >= SECOND) {
      const sec = Math.min(120, (now - lastSecond) / 1000);
      lastSecond = now;
      s.time += sec;
      earn(Z.autoRate(s, people()) * sec);
      ctx.update();
    }
    const r2 = v => Math.round(v * 100) / 100;
    ctx.emit({
      k: 'sauger', d: s.dust, g: got, f: fresh,
      p: ctx.online().filter(id => men.get(id)?.on).map(id => { const m = man(id); return [id, r2(m.x), r2(m.z), r2(m.r)]; }),
      ...boss && { b: [r2(boss.x), r2(boss.z), Math.max(0, Math.round(boss.hp)), boss.max, boss.ends - now] },
    });
    got = [];
    if (now - lastSave >= SAVE_EVERY) { lastSave = now; store(); }
    if (now - lastShare >= SHARE_EVERY) { lastShare = now; ctx.emit({ k: 'sauger-save', s }); }
  }

  load(Z.cleanSave(readJson(slot)));
  for (const c of copies()) if (c.id !== s.id || c.time > s.time + 30) offers.set(c.id, { save: c, by: ctx.hostId });
  ctx.every(TICK, tick);

  return {
    act(pid, m) {
      if (!Object.hasOwn(ACT, m.a) || !ctx.isOnline(pid)) return;
      now = Date.now();
      ACT[m.a](pid, m);
    },
    // Wird auch beim Abbrechen gerufen, damit nichts verloren geht
    end() { store(); ctx.emit({ k: 'sauger-save', s }); },
    view(pid) {
      const online = ctx.online(), host = pid === ctx.hostId;
      return {
        key: 'raum', phase: boss ? 'boss' : 'saugen', watch: !online.includes(pid), host, me: pid,
        s: { place: s.place, dust: s.dust, total: s.total, up: s.up, perks: s.perks, gold: s.gold, runs: s.runs, baited: s.baited, done: s.done, time: s.time, album: s.album },
        auto: Z.autoRate(s, online.length), people: online.length, gens, shiny: [...gold], away,
        boss: boss && { x: boss.x, z: boss.z, hp: boss.hp, max: boss.max, left: boss.ends - Date.now(), zones: zones.map(({ x, z, r }) => ({ x, z, r })) },
        team: online.map(id => { const m = men.get(id); return { id, name: ctx.name(id), n: m?.n ?? 0, sum: m?.sum ?? 0 }; }),
        offers: host ? [...offers.values()].map(o => ({ ...sum(o.save), by: o.by === ctx.hostId ? '' : ctx.name(o.by) })) : [],
      };
    },
  };
}

// Die 3D-Technik ist groß und wird erst geladen, wenn wirklich jemand spielt
function mount(el, v, send, ui) {
  let game = null, last = v, dead = false;
  const early = [];
  put(el, html`<div class="saug saug-wait"><div role="status"><h2>Der Keller wird aufgeschlossen</h2><p>Einen Moment, die 3D-Modelle laden.</p></div></div>`);
  import('../sauger/spiel.js').then(async ({ start }) => {
    game = await start($('.saug', el), last, send, ui);
    early.forEach(e => game.event(e));
    game.update(last);
  }).catch(e => {
    console.error(e);
    dead = true;
    put(el, html`<div class="saug saug-wait"><div><h2>3D klappt hier nicht</h2><p role="alert">${e.message === 'webgl' ? 'Dein Browser kann gerade kein 3D anzeigen. Schalte in den Browser-Einstellungen die Hardwarebeschleunigung ein.' : 'Die 3D-Modelle konnten nicht geladen werden. Prüfe dein Internet und lade die Seite neu.'}</p></div></div>`);
  });
  return {
    update(v) { last = v; game?.update(v); },
    event(e) {
      if (e.k === 'sauger-save') return v.host || keepCopy(e.s);
      if (game) game.event(e); else if (!dead && early.length < 50 && e.k !== 'sauger') early.push(e);
    },
  };
}

export default {
  id: 'sauger', name: 'Staubsauger-Simulator', group: 'selfmade', color: 6, min: 1,
  fit: true, fold: true,
  open: true, // wer später kommt, saugt sofort mit
  coop: true, // alle zusammen: keine Siege und Niederlagen
  desc: 'Erst Krümel, dann Sofas, irgendwann Planeten: Saugt gemeinsam alles weg.',
  how: 'Fahrt über kleine Sachen, um sie einzusaugen. Vom Staub kauft ihr zusammen Verbesserungen, bis auch Häuser und Berge in den Beutel passen. Am Ende jedes Orts wartet ein Boss. Der Spielstand bleibt erhalten, und eure Saugroboter arbeiten weiter, wenn ihr weg seid. Fahren mit WASD, Pfeiltasten oder gedrückter Maus, am Handy mit dem Finger.',
  steps: [['sog', 'Einsaugen', 'Erst klein, dann riesig'], ['hoch', 'Verbessern', 'Vom gemeinsamen Staub'], ['krone', 'Boss', 'Weiter zum nächsten Ort']],
  settings: [{ key: 'slot', label: 'Spielstand', options: [[1, 'Keller 1'], [2, 'Keller 2'], [3, 'Keller 3']], def: 1 }],
  create, mount,
};
