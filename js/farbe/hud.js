// Keller-Farbchaos: Anzeige über dem Spielbild, Start-, Pause- und Ergebniskarte. Aussehen: css/games/farbe.css
import { html, put, $ } from '../util.js';
import { sound } from '../sauger/ton.js';
import { R, PALETTE } from './basis.js';

const ICONS = {
  an: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11', aus: 'M4 9v6h4l5 4V5L8 9zM16.500 9.500l5 5M21.500 9.500l-5 5',
  gross: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', pause: 'M8 5v14M16 5v14', dash: 'M13 2 4 14h6l-1 8 9-12h-6z',
};
const icon = n => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// Nur anfassen, was sich wirklich geändert hat
const txt = (el, v) => { if (el._t !== v) el.textContent = el._t = v; };
const css = (el, prop, v) => { const c = el._s ??= {}; if (c[prop] !== v) el.style.setProperty(prop, c[prop] = v); };
const cls = (el, name, on) => { if (el.classList.contains(name) !== !!on) el.classList.toggle(name, !!on); };
const show = (el, on) => { if (el.hidden === !!on) el.hidden = !on; };

export function createHud(app, ui) {
  const { game, bus, root } = app;
  const touch = app.controls?.touch ?? matchMedia('(pointer:coarse)').matches;
  const hud = document.createElement('div');
  hud.className = `farbe-hud${touch ? ' farbe-touch' : ''}`;
  const keys = touch
    ? [[['Links'], 'ziehen: laufen'], [['Rechts'], 'wischen: zielen'], [['Knöpfe'], 'schießen, springen, Dash']]
    : [[['W', 'A', 'S', 'D'], 'laufen'], [['Maus'], 'zielen'], [['Klick'], 'schießen'], [['R'], 'nachladen'], [['Leertaste'], 'springen'], [['Shift'], 'Dash'], [['Esc'], 'Pause']];
  put(hud, html`
    <div class="farbe-top">
      <ol class="farbe-score" aria-label="Punktestand">${[0, 1, 2, 3].map(() => html`<li hidden><em></em><i class="farbe-dot"></i><span></span><b></b></li>`)}</ol>
      <div class="farbe-mid">
        <div class="farbe-timer" role="timer"><b></b><small></small></div>
        <div class="farbe-area"><div class="farbe-bar" aria-hidden="true"></div><div class="farbe-shares"><span class="farbe-total"></span></div></div>
      </div>
      <div class="farbe-tools">
        <button type="button" class="farbe-halt" aria-label="Pause" hidden>${icon('pause')}</button>
        <button type="button" class="farbe-mute"></button>
        <button type="button" class="farbe-full" aria-label="Vollbild" title="Vollbild">${icon('gross')}</button>
      </div>
      <ul class="farbe-feed" aria-label="Ausgeschaltet"></ul>
    </div>
    <div class="farbe-cross" aria-hidden="true"><i></i><i></i><i></i><i></i><s></s></div>
    <div class="farbe-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <div class="farbe-floats" aria-hidden="true">${[0, 1, 2, 3, 4].map(() => html`<b></b>`)}</div>
    <p class="farbe-shield" hidden>Geschützt</p>
    <div class="farbe-down" hidden><b></b><span></span><div><i></i></div></div>
    <div class="farbe-count" aria-live="assertive" hidden></div>
    <p class="farbe-note" hidden></p>
    <div class="farbe-bottom">
      <div class="farbe-box farbe-life"><span>Leben <b></b></span><div role="meter" aria-label="Leben" aria-valuemin="0" aria-valuemax="100"><i></i></div></div>
      <div class="farbe-gear">
        <div class="farbe-box farbe-dash"><i></i>${icon('dash')}<small>${touch ? 'Dash' : 'Shift'}</small></div>
        <div class="farbe-box farbe-ammo">
          <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><circle cx="20" cy="20" r="17" pathLength="100"/></svg>
          <b></b><small></small>
        </div>
      </div>
    </div>
    <div class="farbe-veil" hidden>
      <section class="farbe-card farbe-menu" role="dialog" aria-labelledby="farbe-title">
        <header><h2 id="farbe-title"></h2></header>
        <div class="farbe-col">
          <p class="farbe-lead"></p>
          <button type="button" class="btn big farbe-play"></button>
          <div class="farbe-ready"><span></span><ul></ul></div>
        </div>
        <div class="farbe-col">
          <div class="farbe-colors" role="group" aria-label="Deine Farbe">${PALETTE.map(([name, color], no) => html`<button type="button" data-no="${no}" style="--c:${color}" title="${name}"><i></i><small></small></button>`)}</div>
          <label class="farbe-sens"><span>${touch ? 'Blick' : 'Maus'}-Tempo</span><input type="range" min="0.2" max="3" step="0.1"><output></output></label>
          <ul class="farbe-keys">${keys.map(([caps, what]) => html`<li>${caps.map(k => html`<kbd>${k}</kbd>`)} <span>${what}</span></li>`)}</ul>
        </div>
      </section>
      <section class="farbe-card farbe-result" aria-labelledby="farbe-winner" hidden>
        <header><div class="farbe-hero"></div><h2 id="farbe-winner" aria-live="polite"></h2></header>
        <table><thead><tr><th scope="col"><span class="farbe-sr">Platz</span></th><th scope="col">Name</th><th scope="col">Punkte</th><th scope="col">Treffer</th><th scope="col"><abbr title="Ausgeschaltet">Aus<span>geschaltet</span></abbr></th><th scope="col">Fläche</th></tr></thead><tbody></tbody></table>
        <p>Gleich geht es weiter.</p>
      </section>
    </div>
    <p class="farbe-sr" role="status"></p>`);
  root.append(hud);

  const q = sel => $(sel, hud), all = sel => [...hud.querySelectorAll(sel)];
  const timer = q('.farbe-timer'), timerB = q('.farbe-timer b'), timerS = q('.farbe-timer small');
  const bar = q('.farbe-bar'), shares = q('.farbe-shares'), total = q('.farbe-total');
  const rows = all('.farbe-score li').map(li => ({ li, pos: li.children[0], dot: li.children[1], name: li.children[2], pts: li.children[3] }));
  const halt = q('.farbe-halt'), mute = q('.farbe-mute'), full = q('.farbe-full'), feed = q('.farbe-feed');
  const cross = q('.farbe-cross'), lines = all('.farbe-cross i'), mark = q('.farbe-mark'), floats = all('.farbe-floats b');
  const shield = q('.farbe-shield'), down = q('.farbe-down'), downBy = q('.farbe-down b'), downIn = q('.farbe-down span'), downBar = q('.farbe-down i');
  const count = q('.farbe-count'), note = q('.farbe-note'), bottom = q('.farbe-bottom'), status = q('.farbe-hud > [role=status]');
  const life = q('.farbe-life'), lifeB = q('.farbe-life b'), lifeM = q('.farbe-life [role=meter]'), lifeI = q('.farbe-life i');
  const dash = q('.farbe-dash'), dashI = q('.farbe-dash i');
  const ammo = q('.farbe-ammo'), ring = q('.farbe-ammo circle:last-child'), ammoB = q('.farbe-ammo b'), ammoS = q('.farbe-ammo small');
  const veil = q('.farbe-veil'), menu = q('.farbe-menu'), title = q('#farbe-title'), lead = q('.farbe-lead'), play = q('.farbe-play');
  const readyBox = q('.farbe-ready'), readyS = q('.farbe-ready span'), readyL = q('.farbe-ready ul');
  const colors = q('.farbe-colors'), swatches = all('.farbe-colors button'), sensBox = q('.farbe-sens'), sens = q('.farbe-sens input'), sensOut = q('.farbe-sens output');
  const result = q('.farbe-result'), hero = q('.farbe-hero'), winner = q('#farbe-winner'), table = q('.farbe-result tbody');

  const segs = new Map(), ranking = [], feeds = [], offs = [];
  let mode = '', played = false, kick = 0, floatN = 0, listIn = 0, downLeft = 0, killer = '', alive = true, readySig = null, colorSig = '', ended = null;

  // Restsekunden bis zum Anpfiff. game.go: Restzeit in ms, oder true = Anzählen läuft (dann zählt left), sonst fehlt es
  const countdown = () => typeof game.go === 'number' ? Math.ceil(game.go / 1000) : game.go === true ? Math.ceil((game.left ?? 0) / 1000) : 0;
  const starts = () => countdown() > 0 ? `Start in ${countdown()} s.` : game.left > 0 ? `Start spätestens in ${Math.ceil(game.left / 1000)} s.` : '';

  const nameOf = id => game.players.get(id)?.name ?? ui?.name?.(id) ?? 'Jemand';
  const colorOf = id => game.players.get(id)?.color ?? '#adc9ca';

  // ---- Knöpfe ----
  const drawMute = () => {
    put(mute, icon(sound.on ? 'an' : 'aus'));
    mute.setAttribute('aria-label', sound.on ? 'Ton ausschalten' : 'Ton einschalten');
    mute.title = sound.on ? 'Ton ist an' : 'Ton ist aus';
  };
  const drawFull = () => full.setAttribute('aria-pressed', String(document.fullscreenElement === root));
  mute.onclick = () => sound.toggle();
  full.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()).catch(() => {});
  full.hidden = !root.requestFullscreen;
  halt.onclick = () => app.controls?.unlock?.();
  play.onclick = () => {
    played = true;
    bus.emit('ui:play');
    app.controls?.lock(); // im selben Klick: die Maus lässt sich nur mit Nutzergeste fangen
  };
  colors.onclick = e => { const b = e.target.closest('button'); if (b) bus.emit('ui:color', { no: +b.dataset.no }); };
  const drawSens = () => { txt(sensOut, `${(+sens.value).toFixed(1).replace('.', ',')}×`); };
  sens.oninput = () => { app.controls?.setSens?.(+sens.value); drawSens(); };
  addEventListener('kellerkinder-ton', drawMute);
  document.addEventListener('fullscreenchange', drawFull);
  drawMute(); drawFull();

  // ---- Ereignisse ----
  const on = (name, fn) => offs.push(bus.on(name, fn));
  const pop = (el, frames, ms) => { for (const a of el.getAnimations()) a.cancel(); el.animate(frames, { duration: ms, easing: 'ease-out' }); };
  function marker(ko) {
    cls(mark, 'farbe-ko', ko);
    const s = ko ? 1.5 : 1;
    pop(mark, app.calm ? [{ opacity: 1 }, { opacity: 1, offset: .7 }, { opacity: 0 }]
      : [{ opacity: 1, transform: `scale(${s * 1.5})` }, { opacity: 1, transform: `scale(${s})`, offset: .4 }, { opacity: 0, transform: `scale(${s})` }], ko ? 500 : 240);
    const el = floats[floatN++ % floats.length];
    el.textContent = `+${ko ? R.koPoints : R.hitPoints}`;
    cls(el, 'farbe-ko', ko);
    const x = (floatN % 3) * 14 + 26, y = ko ? 22 : -20;
    pop(el, [{ opacity: 0, transform: `translate(${x}px,${y}px)` }, { opacity: 1, transform: `translate(${x}px,${y - 8}px)`, offset: .15 },
      { opacity: 1, offset: .7 }, { opacity: 0, transform: `translate(${x}px,${y - (app.calm ? 8 : 46)}px)` }], 900);
  }
  on('shot', e => { if (e.mine) kick = 9; });
  on('hit', e => { if (e.mine) marker(false); });
  on('ko', e => {
    if (e.mine) marker(true);
    if (e.me) { killer = e.by; downLeft = R.respawn; status.textContent = `Erwischt von ${nameOf(e.by)}.`; }
    const li = document.createElement('li');
    for (const id of [e.by, e.to]) {
      if (id === e.to) li.append(Object.assign(document.createElement('em'), { textContent: '▸' }));
      const dot = Object.assign(document.createElement('i'), { className: 'farbe-dot' });
      dot.style.setProperty('--c', colorOf(id));
      li.append(dot, Object.assign(document.createElement('span'), { textContent: nameOf(id) }));
    }
    cls(li, 'farbe-mine', e.mine || e.me);
    feed.prepend(li);
    feeds.unshift({ li, until: performance.now() + 4000 });
    while (feeds.length > 4) feeds.pop().li.remove();
  });
  on('spawn', e => { if (e.me) downLeft = 0; });
  let refused = false; // der Browser hat die Maus nicht hergegeben, z. B. direkt nach Esc
  on('lock', e => {
    refused = !!e.failed;
    if (e.on) played = true;
    else if (game.phase === 'spiel' && !game.watch) bus.emit('ui:pause');
    drawCard();
  });
  on('end', e => { ended = e; drawCard(); });
  on('phase', e => {
    if (e.phase !== 'ende') ended = null;
    if (e.phase !== 'spiel') { feed.replaceChildren(); feeds.length = 0; downLeft = 0; }
    listIn = 0;
  });

  // ---- Ergebnis ----
  function drawResult() {
    const list = ended?.list ?? [...game.players.values()].sort((a, b) => b.score - a.score);
    const win = ended?.winner ?? list[0]?.id, mine = ended?.mine ?? (win === game.me && !game.watch);
    winner.textContent = mine ? 'Du hast gewonnen!' : list.length ? `${nameOf(win)} gewinnt` : 'Runde vorbei';
    put(hero, ui?.fig?.(win, { crown: true }) ?? '');
    // So viele Zeilen, wie ohne Scrollen passen; du stehst immer dabei
    const fit = Math.max(3, Math.floor((root.clientHeight - (root.clientHeight < 440 ? 130 : 290)) / (root.clientHeight < 440 ? 24 : 32)));
    const rowsShown = list.slice(0, fit), me = list.findIndex(p => p.id === game.me);
    if (me >= fit) rowsShown[fit - 1] = list[me];
    put(table, html`${rowsShown.map(p => html`<tr class="${p.id === game.me ? 'farbe-mine' : ''}"><td>${list.indexOf(p) + 1}</td>
      <th scope="row"><i class="farbe-dot" style="--c:${p.color}"></i><span>${p.name}</span></th><td><b>${Math.round(p.score)}</b></td><td>${p.hits}</td><td>${p.kos}</td><td>${Math.round(p.area)} %</td></tr>`)}`);
  }

  // ---- Start und Pause ----
  function drawReady() {
    const ids = game.ready ?? [], sig = ids.map(id => `${id}:${nameOf(id)}`).join('|');
    if (sig === readySig) return;
    readySig = sig;
    readyS.textContent = ids.length ? 'Schon bereit:' : 'Noch ist niemand bereit.';
    put(readyL, html`${ids.map(id => html`<li title="${nameOf(id)}">${ui?.fig?.(id) ?? ''}<span>${nameOf(id)}</span></li>`)}`);
  }
  function drawColors() {
    let sig = '';
    for (const p of game.players.values()) sig += `${p.id}:${p.colorNo}:${p.name};`;
    if (sig === colorSig) return;
    colorSig = sig;
    const taken = new Map(), own = game.players.get(game.me)?.colorNo;
    for (const p of game.players.values()) if (p.id !== game.me) taken.set(p.colorNo, p.name);
    swatches.forEach((b, no) => {
      const by = taken.get(no), name = PALETTE[no][0];
      b.disabled = by !== undefined;
      b.setAttribute('aria-pressed', String(no === own));
      b.setAttribute('aria-label', by === undefined ? name : `${name}, vergeben an ${by}`);
      b.lastElementChild.textContent = by ?? '';
    });
  }
  function drawCard() {
    const next = game.phase === 'ende' ? 'end' : game.watch || game.locked ? '' : game.phase === 'bereit' ? 'start' : 'pause';
    const fresh = next !== mode;
    mode = next;
    if (fresh) {
      cls(hud, 'farbe-open', next);
      cls(hud, 'farbe-over', next === 'end');
      show(veil, next);
      show(menu, next === 'start' || next === 'pause');
      show(result, next === 'end');
      if (next === 'end') drawResult();
      else if (next) {
        const k = app.controls?.sens;
        show(sensBox, Number.isFinite(k));
        if (Number.isFinite(k)) { sens.value = k; drawSens(); }
        show(colors, next === 'start');
        readySig = null;
      }
      if (!next && hud.contains(document.activeElement)) document.activeElement.blur();
    }
    if (next !== 'start' && next !== 'pause') return;
    const pause = next === 'pause';
    cls(menu, 'farbe-pause', pause);
    txt(title, !pause ? 'Keller-Farbchaos' : played ? 'Pause' : 'Die Runde läuft');
    txt(lead, refused ? 'Dein Browser hat die Maus noch nicht freigegeben. Klick gleich noch einmal.' : !pause ? `Jeder gegen jeden. Triff die anderen und färbe den Keller. ${starts()}`
      : game.solo ? 'Das Spiel steht, bis du weitermachst.'
        : `Die Runde läuft weiter, noch ${clock(game.left)}.${played ? ' Du bist solange unsichtbar.' : ''}`);
    txt(play, pause && played ? 'Weiter' : 'Klicken zum Spielen');
    show(readyBox, !pause);
    if (!pause) { drawReady(); drawColors(); }
    if (fresh) {
      const at = document.activeElement;
      if (!at || at === document.body || root.contains(at)) play.focus({ preventScroll: true });
    }
  }

  // ---- Punktestand und Fläche, ein paarmal je Sekunde ----
  function drawLists() {
    ranking.length = 0;
    for (const p of game.players.values()) ranking.push(p);
    ranking.sort((a, b) => b.score - a.score);
    const mine = ranking.findIndex(p => p.id === game.me);
    rows.forEach((r, i) => {
      const at = i < 3 ? i : mine >= 3 ? mine : -1, p = ranking[at];
      show(r.li, p);
      if (!p) return;
      cls(r.li, 'farbe-mine', p.id === game.me);
      txt(r.pos, `${at + 1}.`);
      css(r.dot, '--c', p.color);
      txt(r.name, p.name);
      txt(r.pts, String(Math.round(p.score)));
    });
    // Balken: ganze Breite = ganzer Keller, jede Farbe ihr Stück davon
    let from = 0, chips = 0;
    for (const [id, s] of segs) if (!game.players.has(id)) { s.seg.remove(); s.chip.remove(); segs.delete(id); }
    for (const p of ranking) {
      let s = segs.get(p.id);
      if (!s) {
        s = { seg: document.createElement('i'), chip: document.createElement('span') };
        s.chip.append(Object.assign(document.createElement('i'), { className: 'farbe-dot' }), '');
        bar.append(s.seg);
        shares.append(s.chip);
        segs.set(p.id, s);
      }
      const part = Math.min(1 - from, Math.round((p.area || 0) * 10) / 1000);
      css(s.seg, 'background', p.color);
      css(s.seg, 'transform', `translateX(${(from * 100).toFixed(1)}%) scaleX(${part.toFixed(3)})`);
      from += part;
    }
    ranking.sort((a, b) => b.area - a.area);
    for (const p of ranking) {
      const s = segs.get(p.id), visible = p.area >= .5 && (chips < 3 || p.id === game.me);
      if (visible) chips++;
      show(s.chip, visible);
      css(s.chip, 'order', String(chips));
      css(s.chip.firstChild, '--c', p.color);
      const label = `${Math.round(p.area)} %`;
      if (s.chip.lastChild.data !== label) s.chip.lastChild.data = label;
      s.chip.title = p.name;
    }
    txt(total, `Gefärbt ${Math.round(game.painted || 0)} %`);
  }

  drawCard();

  return {
    update(dt) {
      const me = game.players.get(game.me), playing = game.phase === 'spiel', watch = game.watch;
      drawCard();
      if ((listIn -= dt) <= 0) { listIn = .2; drawLists(); }

      // Uhr
      txt(timerB, game.phase === 'ende' ? '0:00' : clock(game.left || (playing ? 0 : game.total)));
      txt(timerS, game.phase === 'bereit' ? 'bis zum Start' : '');
      cls(timer, 'farbe-hot', playing && game.left <= 10000);

      // Ausgeschaltet
      const living = me?.alive !== false;
      if (living !== alive) { alive = living; if (!living && !(downLeft > 0)) { downLeft = R.respawn; killer = ''; } }
      const dead = playing && !watch && !living && !mode;
      show(down, dead);
      if (dead) {
        if (!(game.paused)) downLeft = Math.max(0, downLeft - dt * 1000);
        txt(downBy, killer ? `Erwischt von ${nameOf(killer)}` : 'Erwischt');
        txt(downIn, `Zurück in ${Math.max(1, Math.ceil(downLeft / 1000))}`);
        css(downBar, 'transform', `scaleX(${(downLeft / R.respawn).toFixed(2)})`);
      }

      // Anzeigen des eigenen Spielers
      const active = !watch && !!me && !mode, aiming = active && living;
      show(cross, aiming);
      show(mark, aiming);
      show(bottom, active && living && playing);
      show(halt, touch && active);
      show(shield, aiming && me.protect);
      const go = countdown(), counting = !mode && game.phase !== 'ende' && go > 0 && go <= 3;
      show(count, counting);
      if (counting) txt(count, String(go));
      const waiting = !mode && game.phase === 'bereit' && !counting;
      show(note, watch ? game.phase !== 'ende' : waiting);
      if (watch) txt(note, 'Du schaust zu. In der nächsten Runde kannst du mitspielen.');
      else if (waiting) txt(note, `Du bist bereit. ${starts() || 'Gleich geht es los.'}`);

      if (aiming) {
        kick = Math.max(0, kick - dt * 45);
        const speed = Math.hypot(me.vel?.x ?? 0, me.vel?.z ?? 0);
        const gap = Math.round(5 + Math.min(1.5, speed / R.speed) * 7 + (me.onGround === false ? 8 : 0) + kick);
        for (let i = 0; i < 4; i++) css(lines[i], 'transform', `rotate(${i * 90}deg) translateY(${-gap}px)`);
      }
      if (active) {
        const hp = Math.max(0, Math.round(me.hp ?? 100));
        txt(lifeB, String(hp));
        css(lifeI, 'transform', `scaleX(${hp / R.hp})`);
        if (lifeM._hp !== hp) lifeM.setAttribute('aria-valuenow', lifeM._hp = hp);
        cls(life, 'farbe-low', hp <= 35);
        css(bottom, '--me', me.color);
        const ready = Math.max(0, Math.min(1, game.dash ?? 1));
        css(dashI, 'transform', `scaleY(${ready.toFixed(2)})`);
        cls(dash, 'farbe-full-up', ready >= 1);
        const a = game.ammo, k = a.reloading ? a.k : a.n / a.max;
        css(ring, 'stroke-dashoffset', String(100 - Math.round(k * 100)));
        txt(ammoB, String(a.n));
        txt(ammoS, a.reloading ? 'Lädt …' : a.n ? `von ${a.max}` : 'Leer');
        cls(ammo, 'farbe-low', a.reloading || a.n <= 5);
      }

      const now = performance.now();
      while (feeds.length && feeds[feeds.length - 1].until < now) feeds.pop().li.remove();
    },
    dispose() {
      for (const off of offs) off();
      removeEventListener('kellerkinder-ton', drawMute);
      document.removeEventListener('fullscreenchange', drawFull);
      if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
      hud.remove();
    },
  };
}
