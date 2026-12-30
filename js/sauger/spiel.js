// Bedienung und Anzeige des Staubsauger-Simulators beim einzelnen Spieler.
// Der eigene Sauger fährt sofort los, der Gastgeber zählt und bestätigt.
import { html, put, $ } from '../util.js';
import { openWorld } from './welt.js';
import { sound } from './ton.js';
import { copies } from '../games/sauger.js';
import * as Z from './zahlen.js';

const KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const ICONS = {
  turbo: 'M13 2 4 14h6l-1 8 9-12h-6z', magnet: 'M5 3v9a7 7 0 0 0 14 0V3h-5v9a2 2 0 0 1-4 0V3zM5 8h5M14 8h5',
  an: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11', aus: 'M4 9v6h4l5 4V5L8 9zM16.500 9.500l5 5M21.500 9.500l-5 5',
  size: 'M4 14v6h6M20 10V4h-6M4 20l6-6M20 4l-6 6', bag: 'M8 7h8l3 10a3 3 0 0 1-3 4H8a3 3 0 0 1-3-4ZM9 7 7.500 3h9L15 7', nozzle: 'M12 3v8M5 11h14l2 6H3ZM6 21v-1M12 21v-1M18 21v-1', motor: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 3v6M19.800 16.500 14.600 13.500M4.200 16.500l5.200-3', pull: 'M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7a2.500 2.500 0 1 1-2.500 2.500', robot: 'M4 13a8 8 0 0 1 16 0v4H4ZM7 20h.01M17 20h.01M9 12h.01M15 12h.01', respawn: 'M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5', combo: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-3 2-4 .5 2 1.500 2.500 2 2.500C10.500 9 10 6 12 3Z', ram: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6Z', luck: 'm12 3 2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8Z', battery: 'M3 8h15v8H3ZM21 11v2M7 11v2M11 11v2', team: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM3 20a6 6 0 0 1 12 0M16 4.500a3.500 3.500 0 0 1 0 6M17.500 14.500A6 6 0 0 1 21 20', night: 'M20 14A8.500 8.500 0 1 1 10 4a7 7 0 0 0 10 10Z',
  gross: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
};
const PERK_ICONS = {'wert': 'bag', 'robo': 'robot', 'start': 'motor', 'boss': 'ram', 'glanz': 'luck'};
const icon = n => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
const span = sec => sec < 5400 ? `${Math.max(1, Math.round(sec / 60))} Minuten` : sec < 172800 ? `${Math.round(sec / 3600)} Stunden` : `${Math.round(sec / 86400)} Tage`;
const placeOf = o => `${Z.PLACES[o.place].name}, Stufe ${o.size - o.place * Z.TIERS + 1}${o.runs ? `, ${o.runs}. Urknall` : ''}, ${span(o.time)} gespielt`;

export async function start(root, first, send, ui) {
  let v = first, s = v.s, dust = s.dust, shownDust = dust, auto = v.auto;
  root.classList.remove('saug-wait');
  put(root, html`<canvas tabindex="-1" aria-label="Spielfläche"></canvas>
    <div class="saug-floats" aria-hidden="true"></div>
    <div class="saug-top"><div class="saug-dust"><b id="sg-dust">0</b><small id="sg-auto"></small></div>
      <div class="saug-place"><b id="sg-place"></b><div class="saug-dots" id="sg-dots" role="img"></div></div>
      <div class="saug-tools"><button id="sg-ton" aria-label="Ton"></button><button id="sg-full" aria-label="Vollbild" title="Vollbild">${icon('gross')}</button></div></div>
    <div class="saug-boss" hidden><b></b><div><i></i></div><small></small></div>
    <div class="saug-way" hidden aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v17M5 10l7-7 7 7"/></svg></div>
    <div class="saug-msg" role="status"></div>
    <div class="saug-acts"><button class="saug-act" data-do="turbo" hidden>${icon('turbo')}<b>Turbo</b><small>Leertaste</small><i></i></button>
      <button class="saug-act" data-do="magnet" hidden>${icon('magnet')}<b>Magnet</b><small>Taste E</small><i></i></button></div>
    <p class="saug-hint" id="sg-hint"></p>
    <button class="btn saug-open" id="sg-open" aria-expanded="false" aria-controls="sg-shop">Verbessern<i hidden></i></button>
    <aside class="saug-shop" id="sg-shop" aria-label="Verbesserungen"><div class="saug-tabs" role="group" aria-label="Bereich"></div><button class="kick" id="sg-close" aria-label="Schließen">×</button><div class="saug-list"></div></aside>
    <div class="saug-stick" hidden><i></i></div>
    <div class="saug-card" hidden></div>`);
  const canvas = $('canvas', root), floats = $('.saug-floats', root), list = $('.saug-list', root), card = $('.saug-card', root), way = $('.saug-way', root), purse = $('#sg-dust', root);
  const W = await openWorld(canvas);
  await W.setPlace(s.place);

  const me = { id: v.me, x: 0, z: 6, r: Math.PI, vx: 0, vz: 0, stun: 0, turbo: 0, moved: 0, wait: { turbo: 0, magnet: 0 }, length: { turbo: 1, magnet: 1 } };
  const spot = v.team.findIndex(p => p.id === v.me);
  if (spot >= 0) { me.x = (spot % 4) * 2.4 - 3.6; me.z = 5 + Math.floor(spot / 4) * 2.4; }
  const pending = [], waiting = new Map(); // eingesaugt, aber noch nicht bestätigt
  let boss = null, tab = 'shop', many = 1, tabSig = '', closed = false, lastJolt = 0, floatN = 0, sumFloat = 0, sumAt = 0, combo = 0, bigFloat = false;
  const local = () => Z.localSize(s);

  // ---- Übernehmen, was der Gastgeber schickt ----
  function people() {
    const ids = new Set(v.team.map(p => p.id));
    for (const p of v.team) {
      const info = ui?.who?.(p.id);
      const m = W.setMan(p.id, { name: p.name, fig: info?.fig ?? { c: 1 }, crown: !!info?.crown, me: p.id === v.me });
      if (p.id === v.me) m.g.visible = true;
    }
    for (const id of [...W.men.keys()]) if (!ids.has(id)) W.dropMan(id);
  }
  function applySize() {
    W.setSize(local(), Z.scaleOf(s));
    W.setBots(Math.min(10, s.up.robot ?? 0));
  }
  function update(next) {
    if (closed) return;
    v = next;
    s = v.s;
    dust = s.dust;
    auto = v.auto;
    people();
    applySize();
    if (W.place === s.place) v.gens.forEach((g, i) => {
      if (W.items[i].mode === 'pull' || waiting.has(i)) return;
      W.setItem(i, g, v.shiny.includes(i));
    });
    if (!v.boss && boss) endBoss();
    drawTop();
    drawShop();
  }
  async function travel(place) {
    waiting.clear();
    pending.length = 0;
    try { await W.setPlace(place); } catch { say('Der nächste Ort lädt nicht. Prüfe dein Internet.', 6000); return; }
    v.gens.forEach((g, i) => W.setItem(i, g, v.shiny.includes(i)));
  }
  function endBoss() { boss = null; W.foe.on = false; $('.saug-boss', root).hidden = true; }

  function event(e) {
    if (closed) return;
    if (e.k === 'sauger') {
      dust = e.d;
      for (const [i, gen, id, n, shiny, c] of e.g) {
        const mine = id === v.me, it = W.items[i];
        v.gens[i] = gen;
        if (mine) {
          waiting.delete(i);
          combo = c;
          sumFloat += n;
          bigFloat ||= it.tier >= 3;
          if (shiny) { sound.gold(); float(`+${Z.short(n)}`, me.x, 2.2 * W.scale, me.z, 'gold'); }
        }
        if (it.mode === 'pull') it.gen = gen; // fliegt schon
        else if (it.mode === 'gone') { it.gen = gen; it.on = false; }
        else { it.gen = gen; it.on = false; W.pull(i, id, mine ? 260 : 330, mine ? () => sound.plop(it.tier) : null); }
      }
      for (const [i, gen, shiny] of e.f) { v.gens[i] = gen; waiting.delete(i); W.setItem(i, gen, !!shiny, true); }
      for (const [id, x, z, r] of e.p) {
        const m = W.men.get(id);
        if (!m || m.me) continue;
        if (!m.seen || Math.hypot(m.x - x, m.z - z) > 9) { m.x = x; m.z = z; m.r = r; }
        Object.assign(m, { tx: x, tz: z, tr: r, seen: true });
        m.g.visible = true;
        if (m.tag) m.tag.visible = true;
      }
      if (e.b) {
        const [x, z, hp, max, left] = e.b;
        if (!boss) { Object.assign(W.foe, { on: true, x, z }); $('.saug-boss', root).hidden = false; }
        if (boss && hp < boss.hp && Math.hypot(me.x - x, me.z - z) < Z.bossRange(s)) W.foe.hurt = 1;
        boss = { x, z, hp, max, left };
        Object.assign(W.foe, { tx: x, tz: z });
        $('.saug-boss b', root).textContent = Z.PLACES[s.place].boss;
        $('.saug-boss i', root).style.width = `${hp / max * 100}%`;
        $('.saug-boss small', root).textContent = `Noch ${Math.max(0, Math.ceil(left / 1000))} Sekunden`;
      }
    } else if (e.k === 'sauger-buy') {
      const u = [...Z.UPGRADES, ...Z.PERKS].find(x => x.key === e.key);
      sound.buy(e.by === v.me);
      const b = list.querySelector(`[data-buy="${e.key}"],[data-perk="${e.key}"]`);
      if (b) { b.classList.remove('bought'); void b.offsetWidth; b.classList.add('bought'); }
      if (e.by !== v.me) say(`${ui?.name(e.by) ?? 'Jemand'}: ${u.name} auf Stufe ${e.key === 'size' ? e.level - s.place * Z.TIERS + 1 : e.level}`, 1800, true);
      else if (e.key === 'size') say('Ihr seid gewachsen!', 1800);
    } else if (e.k === 'sauger-turbo') {
      const m = W.men.get(e.id);
      if (m) m.turbo = e.ms / 1000;
      if (e.id === v.me) { me.turbo = performance.now() + e.ms; cool('turbo', e.wait); sound.turbo(); W.shake(0.3); W.wave(me.x, me.z, 3.5 * W.scale, '#ff9d3f'); }
    } else if (e.k === 'sauger-magnet') {
      const m = W.men.get(e.id);
      if (m) W.wave(m.x, m.z, e.r, '#7fd6f0');
      if (e.id === v.me) { cool('magnet', e.wait); sound.magnet(); W.shake(0.25); }
    } else if (e.k === 'sauger-zone') W.zone(e.x, e.z, e.r, e.ms);
    else if (e.k === 'sauger-stun') {
      const m = W.men.get(e.id);
      if (m) m.stun = e.ms / 1000;
      if (e.id === v.me) { me.stun = performance.now() + e.ms; sound.hit(); W.shake(0.6); say('Autsch! Raus aus den roten Kreisen!', 1600); }
    } else if (e.k === 'sauger-boss') {
      if (e.on) { sound.boss(); W.shake(0.5); say(`${Z.PLACES[s.place].boss} ist da! Bleibt nah dran und saugt.`, 3500); openShop(false); } else {
        if (e.won) {
          for (let i = 0; i < 40; i++) W.blow(W.foe.x + Math.random() * 3 - 1.5, 1 + Math.random() * 2, W.foe.z + Math.random() * 3 - 1.5, null, 1000, true);
          W.wave(W.foe.x, W.foe.z, 9, '#ffcf5a');
          W.foe.dying = 1;
          sound.win();
          say(s.place === Z.PLACES.length - 1 ? 'Ihr habt das ganze Weltall eingesaugt!' : `Geschafft! +${Z.short(e.dust)} ${Z.PLACES[s.place].dirt}`, 4000);
        } else say('Entwischt, aber angeschlagen! Ruft ihn noch einmal, der Köder ist schon bezahlt. „Stahldüse“ hilft.', 5000);
        endBoss();
      }
    } else if (e.k === 'sauger-place') {
      const p = Z.PLACES[e.place];
      setTimeout(() => {
        if (closed) return;
        travel(e.place);
        say(e.bang ? `Urknall! Ihr bekommt ${e.bang} Goldstaub und fangt mit mehr Kraft von vorn an.` : `Neuer Ort: ${p.name}`, 5000);
        if (e.bang) { tab = 'gold'; drawTabs(); drawShop(); openShop(true); sound.win(); }
      }, e.place && !calm() ? 1300 : 0);
    }
  }
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

  // ---- Meldungen ----
  const msg = $('.saug-msg', root);
  function say(text, ms = 2500, small = false) {
    if (small && msg.classList.contains('on') && !msg.classList.contains('small')) return; // Wichtiges nicht verdrängen
    msg.textContent = text;
    msg.className = 'saug-msg on' + (small ? ' small' : '');
    clearTimeout(say.t);
    say.t = setTimeout(() => { msg.className = 'saug-msg'; }, ms);
  }
  function float(text, x, y, z, cls = '') {
    if (floatN > 13) return;
    const [l, t] = W.toScreen(x, y, z), b = document.createElement('b');
    b.textContent = text;
    b.className = cls;
    b.style.cssText = `left:${l}%;top:${t}%`;
    floats.append(b);
    floatN++;
    setTimeout(() => { b.remove(); floatN--; }, 900);
  }

  // ---- Anzeige oben ----
  function drawTop() {
    $('#sg-place', root).textContent = Z.PLACES[s.place].name;
    const dots = $('#sg-dots', root), n = local() + 1;
    if (dots.dataset.n !== String(n)) {
      dots.dataset.n = n;
      dots.setAttribute('aria-label', `Saugergröße ${n} von ${Z.TIERS}`);
      put(dots, html`${Array.from({ length: Z.TIERS }, (_, i) => html`<i class="${i < n ? 'on' : ''}"></i>`)}`);
    }
    $('#sg-auto', root).textContent = auto ? `+${Z.short(auto)} pro Sekunde` : Z.PLACES[s.place].dirt;
    for (const k of ['turbo', 'magnet']) $(`[data-do=${k}]`, root).hidden = !s.up[k] || v.watch;
  }

  // ---- Laden ----
  const hasGold = () => s.gold > 0 || s.runs > 0;
  function drawTabs() {
    const tabs = [['shop', 'Verbessern'], ...hasGold() ? [['gold', 'Goldstaub']] : [], ['album', 'Album'], ['team', 'Runde']], sig = tab + tabs.length;
    if (sig === tabSig) return;
    tabSig = sig;
    put($('.saug-tabs', root), html`${tabs.map(([k, n]) => html`<button data-tab="${k}" aria-pressed="${String(k === tab)}">${n}</button>`)}`);
    list.dataset.sig = '';
  }
  const open = u => s.runs > 0 || s.place >= u.from;
  function drawShop() {
    drawTabs();
    // Neu aufbauen nur, wenn sich mehr als Preise und Zahlen ändert. So bleibt der Fokus erhalten.
    const sig = tab + (tab === 'shop' ? [s.place, s.runs > 0, local() === Z.TIERS - 1, s.done, v.watch, v.host] : tab === 'team' ? JSON.stringify([v.offers, v.host, v.team.map(p => p.id)]) : [s.place]);
    if (list.dataset.sig !== sig) { list.dataset.sig = sig; BUILD[tab](); }
    FILL[tab]();
  }
  const tile = n => html`<i class="saug-ico">${icon(n)}</i>`;
  const row = (u, act) => html`<button class="saug-buy" data-${act}="${u.key}">${tile(PERK_ICONS[u.key] ?? u.key)}<span><b>${u.name}</b><small>${u.text}</small></span><em></em><strong></strong></button>`;
  const BUILD = {
    shop() {
      const next = s.done
        ? html`<div class="saug-goal"><h3>Alles eingesaugt!</h3><p>Ein neuer Urknall setzt Staub und Verbesserungen zurück. Dafür gibt es ${Z.goldFor(s)} Goldstaub für dauerhafte Boni. Das Album bleibt.</p>${v.host ? html`<button class="btn" id="sg-bang">Urknall auslösen</button>` : html`<p class="muted">Der Gastgeber löst ihn aus.</p>`}</div>`
        : local() >= Z.TIERS - 1 ? html`<button class="saug-buy saug-main" id="sg-callboss">${tile('ram')}<span><b>Boss rufen</b><small>${Z.PLACES[s.place].boss} bewacht den Weg zum nächsten Ort</small></span><em></em><strong></strong></button>`
        : html`<button class="saug-buy saug-main" data-buy="size">${tile('size')}<span><b>Größerer Sauger</b><small id="sg-next"></small></span><em></em><strong></strong></button>`;
      const later = Z.UPGRADES.filter(u => !open(u));
      put(list, html`${next}<div class="saug-many"><span>Gemeinsame Kasse</span><div class="seg" role="group" aria-label="Wie viele kaufen?"><button data-many="1">1 ×</button><button data-many="10">10 ×</button></div></div>
        ${Z.UPGRADES.filter(u => u.key !== 'size' && open(u)).map(u => row(u, 'buy'))}${later.length ? html`<p class="saug-later">Im Garten kommen ${later.length} weitere dazu.</p>` : ''}`);
    },
    gold() { put(list, html`<p class="saug-gold"><b id="sg-gold"></b> Goldstaub</p><p class="saug-later">Diese Boni bleiben für immer.</p>${Z.PERKS.map(p => row(p, 'perk'))}`); },
    album() {
      put(list, html`<p class="saug-later">10, 100 und 1000 Stück bringen je einen Stern. Jeder Stern macht alles 2 % mehr wert.</p>${Z.PLACES.map(p => html`<h3>${p.name}</h3><ul class="saug-album">${p.items.map(([k, n]) => html`<li data-kind="${k}"><span></span><b data-name="${n}"></b><small></small></li>`)}</ul>`)}`);
    },
    team() {
      put(list, html`<ul class="saug-team">${v.team.map(p => html`<li data-man="${p.id}">${ui?.fig(p.id)}<b>${p.name}</b><small></small></li>`)}</ul>
        <h3>Spielstand</h3><p class="saug-later" id="sg-time"></p>
        ${v.offers.map(o => html`<div class="saug-offer"><p>${o.by ? `${o.by} hat einen Spielstand dabei:` : 'In diesem Browser liegt noch ein Spielstand:'} <b>${placeOf(o)}</b></p><button class="btn quiet" data-adopt="${o.id}">Übernehmen</button></div>`)}
        ${v.host ? html`<div class="saug-ends"><button class="btn quiet" id="sg-end">Feierabend</button><button class="btn quiet" id="sg-fresh">Neu anfangen</button></div><p class="saug-later">Feierabend zeigt, wer am meisten gesaugt hat. Der Spielstand bleibt.</p>` : ''}`);
    },
  };
  const set = (el, txt) => { if (el && el.textContent !== txt) el.textContent = txt; };
  function fillRow(b, level, cost, max, purse, fmt = Z.short) {
    set($('em', b), level);
    set($('strong', b), max ? 'Voll' : fmt(cost));
    b.classList.toggle('can', !max && purse >= cost && !v.watch);
    b.classList.toggle('full', max);
    b.style.setProperty('--p', max ? 1 : (Math.floor(Math.min(1, purse / (cost || 1)) * 50) / 50)); // Balken: wie viel schon gespart ist
    b.setAttribute('aria-disabled', String(max || purse < cost || v.watch));
  }
  const FILL = {
    shop() {
      for (const b of list.querySelectorAll('[data-buy]')) {
        const k = b.dataset.buy, n = s.up[k] ?? 0;
        fillRow(b, k === 'size' ? `${local() + 1} von ${Z.TIERS}` : n ? `Stufe ${n}` : 'Neu', Z.price(s, k), Z.maxed(s, k), dust);
      }
      if ($('#sg-next', list)) set($('#sg-next', list), 'Dann passt rein: ' + Z.PLACES[s.place].items.filter(i => i[2] === local() + 1).map(i => i[1]).join(', '));
      const call = $('#sg-callboss', list);
      if (call) {
        fillRow(call, boss ? 'Kampf läuft' : 'Köder', s.baited ? 0 : Z.baitPrice(s), !!boss, dust, n => n ? Z.short(n) : 'Bezahlt');
        if (boss) set($('strong', call), 'Los!');
      }
      list.querySelectorAll('[data-many]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.many === many)));
    },
    gold() {
      set($('#sg-gold', list), String(s.gold));
      for (const b of list.querySelectorAll('[data-perk]')) {
        const k = b.dataset.perk, n = s.perks[k] ?? 0;
        fillRow(b, n ? `Stufe ${n}` : 'Neu', Z.perkPrice(s, k), n >= Z.PERKS.find(p => p.key === k).max, s.gold, n => `${n} Gold`);
      }
    },
    album() {
      for (const li of list.querySelectorAll('[data-kind]')) {
        const n = s.album[li.dataset.kind] ?? 0, st = Z.stars(n), next = Z.STEPS[st];
        li.classList.toggle('got', n > 0);
        set($('span', li), '★'.repeat(st) + '☆'.repeat(3 - st));
        $('span', li).setAttribute('aria-label', `${st} von 3 Sternen`);
        set($('b', li), n ? $('b', li).dataset.name : 'Noch unbekannt');
        set($('small', li), next ? `${Z.short(n)} von ${next}` : Z.short(n));
      }
    },
    team() {
      for (const li of list.querySelectorAll('[data-man]')) {
        const p = v.team.find(q => q.id === li.dataset.man);
        if (p) set($('small', li), `${p.n.toLocaleString('de-DE')} Sachen, ${Z.short(p.sum)}`);
      }
      set($('#sg-time', list), `${span(s.time)} gespielt. ${v.host ? 'Der Stand liegt in deinem Browser, deine Mitspieler bekommen eine Kopie.' : 'Du bekommst automatisch eine Kopie, falls du mal den Raum öffnest.'}`);
    },
  };
  function openShop(on) {
    $('.saug-shop', root).classList.toggle('open', on);
    $('#sg-open', root).setAttribute('aria-expanded', String(on));
  }
  function sure(b, fn) { // zweiter Klick bestätigt
    if (b.dataset.sure) { delete b.dataset.sure; b.textContent = b.dataset.old; return fn(); }
    b.dataset.sure = 1;
    b.dataset.old = b.textContent;
    b.textContent = 'Wirklich?';
    setTimeout(() => { if (b.dataset.sure) { delete b.dataset.sure; b.textContent = b.dataset.old; } }, 3000);
  }
  function power(k) { if (!v.watch && s.up[k] && performance.now() >= me.wait[k]) send({ a: k }); }
  function cool(k, ms) { me.wait[k] = performance.now() + ms; me.length[k] = ms; }
  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    sound.wake();
    if (!b) return;
    const d = b.dataset, off = b.getAttribute('aria-disabled') === 'true';
    if (d.tab) { tab = d.tab; drawTabs(); drawShop(); list.scrollTop = 0; $(`[data-tab=${tab}]`, root).focus({ preventScroll: true }); }
    if (d.many) { many = +d.many; FILL.shop(); }
    if (off && b.classList.contains('saug-buy')) { sound.no(); return; }
    if (d.buy) send({ a: 'buy', k: d.buy, n: d.buy === 'size' ? 1 : many });
    if (d.perk) send({ a: 'perk', k: d.perk });
    if (d.do) power(d.do);
    if (d.adopt) sure(b, () => send({ a: 'adopt', id: d.adopt }));
    if (b.id === 'sg-callboss') send({ a: 'boss' });
    if (b.id === 'sg-bang') sure(b, () => send({ a: 'bang' }));
    if (b.id === 'sg-end') sure(b, () => send({ a: 'end' }));
    if (b.id === 'sg-fresh') sure(b, () => send({ a: 'fresh' }));
    if (b.id === 'sg-open') openShop(!$('.saug-shop', root).classList.contains('open'));
    if (b.id === 'sg-close') { openShop(false); $('#sg-open', root).focus(); }
    if (b.id === 'sg-ton') sound.toggle();
    if (b.id === 'sg-full') { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen?.().catch(() => {}); }
    if (b.id === 'sg-ok') { card.hidden = true; }
  });
  const drawTon = () => { const b = $('#sg-ton', root); put(b, icon(sound.on ? 'an' : 'aus')); b.setAttribute('aria-pressed', String(sound.on)); b.title = sound.on ? 'Ton aus' : 'Ton an'; };
  drawTon();
  addEventListener('kellerkinder-ton', drawTon);
  $('#sg-full', root).hidden = !root.requestFullscreen;

  // ---- Steuerung ----
  const down = new Set(), stick = $('.saug-stick', root);
  let drag = null; // { id, touch, x, y, dx, dy }
  const typing = e => e.target.closest?.('input,textarea,select,dialog') || document.querySelector('dialog[open]');
  function onKey(e) {
    if (closed || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (KEYS[e.code]) { down.add(e.code); e.preventDefault(); sound.wake(); }
    if (e.code === 'Space' && (!e.target.closest?.('button,a') || root.contains(e.target))) { e.preventDefault(); if (!e.repeat) power('turbo'); }
    if (e.code === 'KeyE' && !e.repeat) power('magnet');
  }
  const onUp = e => { down.delete(e.code); if (e.code === 'Space' && root.contains(e.target)) e.preventDefault(); };
  const letGo = () => { down.clear(); drag = null; stick.hidden = true; };
  addEventListener('keydown', onKey);
  addEventListener('keyup', onUp);
  addEventListener('blur', letGo);
  const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, r.width, r.height]; };
  canvas.addEventListener('pointerdown', e => {
    if (drag || e.button) return;
    const [x, y] = at(e);
    drag = { id: e.pointerId, touch: e.pointerType !== 'mouse', x, y, dx: 0, dy: 0, px: x, py: y };
    canvas.setPointerCapture(e.pointerId);
    openShop(false);
    if (drag.touch) { stick.hidden = false; stick.style.cssText = `left:${x}px;top:${y}px`; stick.firstChild.style.transform = ''; }
  });
  canvas.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    [drag.px, drag.py] = at(e);
    if (!drag.touch) return;
    const dx = drag.px - drag.x, dy = drag.py - drag.y, d = Math.hypot(dx, dy), k = Math.min(1, 52 / (d || 1));
    Object.assign(drag, { dx: dx * k / 52, dy: dy * k / 52 });
    stick.firstChild.style.transform = `translate(${dx * k}px,${dy * k}px)`;
  });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => { if (drag?.id === e.pointerId) { drag = null; stick.hidden = true; } });

  function wish() {
    let x = 0, z = 0;
    for (const c of down) { x += KEYS[c][0]; z += KEYS[c][1]; }
    if (!x && !z && drag) {
      if (drag.touch) [x, z] = [drag.dx, drag.dy];
      else {
        const [,, w, h] = at({ clientX: 0, clientY: 0 }), [fx, fz] = W.toFloor(drag.px / w, drag.py / h);
        const dx = fx - me.x, dz = fz - me.z, d = Math.hypot(dx, dz);
        if (d > 0.5) { x = dx / d * Math.min(1, d / 1.5); z = dz / d * Math.min(1, d / 1.5); }
      }
    }
    const d = Math.hypot(x, z);
    return d > 1 ? [x / d, z / d] : [x, z];
  }

  function move(dt, now) {
    const m = W.men.get(v.me);
    if (!m) return;
    const turbo = now < me.turbo, [x, z] = now < me.stun ? [0, 0] : wish(), top = Z.speedOf(s) * (turbo ? 1.9 : 1), k = 1 - Math.exp(-9 * dt);
    me.vx += (x * top - me.vx) * k;
    me.vz += (z * top - me.vz) * k;
    me.x += me.vx * dt;
    me.z += me.vz * dt;
    if (x || z) {
      const to = Math.atan2(x, z);
      me.r += Math.atan2(Math.sin(to - me.r), Math.cos(to - me.r)) * (1 - Math.exp(-12 * dt));
      me.moved += dt;
    }
    // Zu Großes steht im Weg
    const body = 0.6 * W.scale, big = local();
    for (let i = 0; i < W.items.length; i++) {
      const it = W.items[i];
      if (it.tier <= big || it.tier < 1 || (it.mode !== 'idle' && it.mode !== 'shake')) continue;
      const dx = me.x - it.x, dz = me.z - it.z, need = body + Z.RADIUS[it.tier] * 0.85, d = Math.hypot(dx, dz);
      if (d >= need) continue;
      const q = d || 0.01;
      me.x = it.x + dx / q * need;
      me.z = it.z + dz / q * need;
      if (now - lastJolt > 900 && Math.hypot(me.vx, me.vz) > 1.5) {
        lastJolt = now;
        W.jolt(i);
        float('Zu groß!', it.x, 1.4 + it.tier * 0.4, it.z, 'no');
      }
    }
    me.x = Math.max(-Z.HALF.x, Math.min(Z.HALF.x, me.x));
    me.z = Math.max(-Z.HALF.z, Math.min(Z.HALF.z, me.z));
    Object.assign(m, { x: me.x, z: me.z, r: me.r, speed: Math.hypot(me.vx, me.vz) });
    sound.drive(document.hidden ? 0 : Math.min(1, m.speed / 9));

    // Einsaugen
    const range = Z.rangeOf(s) * (turbo ? 1.6 : 1), [nx, nz] = W.mouth(m);
    m.ring.position.set(nx, 0.07, nz);
    m.ring.scale.setScalar(range);
    if (now < me.stun) return;
    for (let i = 0; i < W.items.length; i++) {
      const it = W.items[i];
      if (it.mode !== 'idle' || it.tier > big || Math.hypot(it.x - nx, it.z - nz) > range + Z.RADIUS[it.tier] * 0.4) continue;
      const gen = it.gen;
      W.pull(i, v.me, Z.pullMs(s, it.tier - big + 3), () => {
        sound.plop(it.tier);
        if (it.gen !== gen) return; // schon gezählt
        pending.push([i, gen]);
        waiting.set(i, now + 2500);
      });
    }
  }

  // ---- Takt ----
  let last = performance.now(), sent = 0, hud = 0;
  function loop(t) {
    if (closed) return;
    if (!root.isConnected) return close();
    requestAnimationFrame(loop);
    const dt = Math.min(0.06, Math.max(0.001, (t - last) / 1000)), now = performance.now();
    last = t;
    W.grow(dt);
    if (!v.watch) move(dt, now);
    if (boss && !v.watch && Math.hypot(me.x - boss.x, me.z - boss.z) < Z.bossRange(s) && now > me.stun && Math.random() < dt * 45) {
      W.blow(boss.x + Math.random() * 2 - 1, 1 + Math.random() * 1.6, boss.z + Math.random() * 2 - 1, W.men.get(v.me), 420);
      if (Math.random() < 0.12) float(Z.short(Z.bossHit(s) * 0.25), boss.x + Math.random() * 2 - 1, 3.4, boss.z, 'hit');
    }
    W.frame(dt, v.me);
    // Pfeil zum Boss, wenn er nicht im Bild ist
    let lost = false;
    if (boss) {
      const [px, py] = W.toScreen(W.foe.x, 1.5, W.foe.z);
      lost = px < 3 || px > 97 || py < 5 || py > 97;
      if (lost) {
        const w = floats.clientWidth, h = floats.clientHeight, dx = (px - 50) * w, dy = (py - 50) * h, k = Math.min((w / 2 - 44) / Math.abs(dx || 1), (h / 2 - 96) / Math.abs(dy || 1));
        way.style.transform = `translate(${w / 2 + dx * k}px,${h / 2 + dy * k}px) rotate(${Math.atan2(dx, -dy)}rad)`;
      }
    }
    if (way.hidden === lost) way.hidden = !lost;
    if (now - sent > 95 && !v.watch) {
      sent = now;
      send({ a: 'pos', x: +me.x.toFixed(2), z: +me.z.toFixed(2), r: +me.r.toFixed(2) });
      if (pending.length) send({ a: 'take', l: pending.splice(0, 40) });
    }
    for (const [i, end] of waiting) if (now > end) { waiting.delete(i); W.items[i].gen = -1; W.setItem(i, v.gens[i], false); } // nie bestätigt: wieder hinlegen
    if (sumFloat && now - sumAt > 130) { // direkt an der Düse, leicht versetzt, damit sich Zahlen nicht verdecken
      const [x, z] = W.mouth(me);
      float(`+${Z.short(sumFloat)}`, x + (Math.random() - 0.5) * 1.6, 1.1 * W.scale, z, bigFloat ? 'big' : '');
      sumFloat = 0; sumAt = now; bigFloat = false;
      if (!calm()) purse.animate([{ transform: 'scale(1.09)' }, { transform: 'none' }], 160);
    }
    if (shownDust > dust * 2) shownDust = dust;
    shownDust += (dust - shownDust) * Math.min(1, dt * 12);
    if (now - hud > 90) {
      hud = now;
      if (Math.abs(dust - shownDust) < dust * 0.002 + 0.5) shownDust = dust;
      set($('#sg-dust', root), Z.short(shownDust));
      FILL[tab]?.();
      const ready = !v.watch && Z.UPGRADES.filter(u => open(u) && !Z.maxed(s, u.key) && dust >= Z.price(s, u.key)).length, badge = $('#sg-open i', root);
      badge.hidden = !ready;
      set(badge, String(ready || ''));
      for (const k of ['turbo', 'magnet']) {
        const b = $(`[data-do=${k}]`, root), rest = Math.max(0, me.wait[k] - now);
        $('i', b).style.height = `${rest / me.length[k] * 100}%`;
        b.setAttribute('aria-disabled', String(rest > 0));
      }
      const hint = v.watch ? 'Du schaust zu.' : me.moved < 1.5 ? (matchMedia('(pointer:coarse)').matches ? 'Zieh mit dem Finger, um zu fahren.' : 'Fahr mit WASD, den Pfeiltasten oder gedrückter Maus.') : combo > 9 && s.up.combo && now - sumAt < 2500 ? `Saugrausch ${combo}` : '';
      set($('#sg-hint', root), hint);
    }
  }
  function close() {
    if (closed) return;
    closed = true;
    sound.quiet();
    removeEventListener('keydown', onKey);
    removeEventListener('keyup', onUp);
    removeEventListener('blur', letGo);
    removeEventListener('kellerkinder-ton', drawTon);
    clearTimeout(say.t);
    W.close();
  }

  people();
  applySize();
  W.foe.on = false;
  update(v);
  if (v.away) {
    put(card, html`<div><h2>Willkommen zurück!</h2><p>Ihr wart ${span(v.away.sec)} weg. Eure Roboter haben <b>${Z.short(v.away.dust)} ${Z.PLACES[s.place].dirt}</b> gesammelt.</p><button class="btn big" id="sg-ok">Weiter saugen</button></div>`);
    card.hidden = false;
  }
  if (!v.host && !v.watch) { const mine = copies(); if (mine.length) send({ a: 'bring', l: mine }); }
  requestAnimationFrame(loop);
  return { update, event, close };
}
