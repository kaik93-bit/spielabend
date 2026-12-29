import { html, put, $, pawn, text } from './util.js';
import { newCode, cleanCode, joinRoom } from './net.js';
import { Host, savedRoom, forgetRoom } from './host.js';
import { GAMES } from './games/index.js';

const app = $('#app');
let link = null;      // { act(m), leave() } solange wir in einem Raum sind
let state = null, view = null, key = null, ends = 0;

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'on';
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { t.className = ''; }, 3500);
}
const store = {
  get name() { try { return localStorage.getItem('spielabend-name') || ''; } catch { return ''; } },
  set name(v) { try { localStorage.setItem('spielabend-name', v); } catch { /* privates Fenster */ } },
  get token() {
    let t = sessionStorage.getItem('spielabend-token');
    if (!t) sessionStorage.setItem('spielabend-token', t = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''));
    return t;
  },
};

// ---- Startseite ----
function home(error) {
  sessionStorage.removeItem('spielabend-in');
  link = state = view = key = null;
  document.title = 'Spielabend';
  const code = cleanCode(location.hash);
  put(app, html`
    <header class="hero"><div class="intro">
      <h1>Spielabend</h1>
      <p class="lead">${code ? 'Du bist eingeladen! Sag uns noch, wie du heißt.' : 'Partyspiele für deine Discord-Runde. Raum öffnen, Link schicken, losspielen.'}</p>
      ${error && html`<p class="error" role="alert">${error}</p>`}
      <form id="start">
        <label for="name">Dein Name<input id="name" maxlength="16" autocomplete="nickname" value="${store.name}" required></label>
        ${code ? html`<button class="btn big" name="join">Raum ${code} beitreten</button><button type="button" class="textbtn" id="own">Lieber einen eigenen Raum öffnen</button>`
          : html`<button class="btn big" name="open">Raum öffnen</button>
          <div class="or"><label for="code">Oder Code eingeben<input id="code" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><button class="btn quiet" name="join">Beitreten</button></div>
          <button class="textbtn" name="solo">Allein testen mit Computer-Mitspielern</button>`}
      </form></div>
      <div class="scene" aria-hidden="true"><div class="table"></div>
        ${[3, 0, 1, 2].map((c, i) => pawn(c, 's' + i))}
        <svg class="dice" viewBox="0 0 120 120"><path fill="#fff" d="M60 8 110 32 60 58 10 32Z"/><path fill="#e9e3f0" d="M10 32 60 58V114L10 86Z"/><path fill="#c9c0d6" d="M110 32 60 58V114L110 86Z"/>
          <g fill="#1d1a2b"><ellipse cx="60" cy="33" rx="9" ry="5"/><ellipse cx="24" cy="54" rx="5" ry="7"/><ellipse cx="46" cy="90" rx="5" ry="7"/><ellipse cx="74" cy="66" rx="5" ry="7"/><ellipse cx="85" cy="78" rx="5" ry="7"/><ellipse cx="97" cy="90" rx="5" ry="7"/></g></svg>
      </div></header>
    <main class="shelf"><h2>Vier Spiele für eure Runde</h2><div class="games">
      ${GAMES.map(g => html`<article class="g-${g.id}">${pawn(g.color)}<div><h3>${g.name}</h3><p>${g.desc}</p><small>Ab ${g.min} Spielern</small></div></article>`)}</div></main>
    <footer><p>Ohne Anmeldung und ohne Installation. Eure Browser verbinden sich direkt miteinander, dabei sind technisch die IP-Adressen der Mitspieler sichtbar. Spielt also mit Leuten, denen ihr vertraut.</p></footer>`);
  const own = $('#own');
  if (own) own.onclick = () => { history.replaceState(null, '', location.pathname); home(); };
  $('#start').onsubmit = e => {
    e.preventDefault();
    const name = text($('#name').value, 16);
    if (!name) return $('#name').focus();
    store.name = name;
    let how = e.submitter?.name;
    const typed = cleanCode($('#code')?.value ?? '');
    if (how === 'open' && typed.length === 5 && document.activeElement?.id === 'code') how = 'join';
    if (how !== 'join') return open(name, null, how === 'solo');
    const c = code || typed;
    if (c.length !== 5) { toast('Der Code hat 5 Zeichen.'); return $('#code')?.focus(); }
    join(c, name);
  };
}

function waiting(msg) {
  put(app, html`<div class="wait">${pawn(0, 'hop')}<h2>${msg}</h2><button class="btn quiet" id="cancel">Abbrechen</button></div>`);
  $('#cancel').onclick = leave;
}
function leave() {
  link?.leave();
  history.replaceState(null, '', location.pathname);
  home();
}
function failed(msg) { link?.leave(); home(msg); }

function open(name, saved, solo) {
  waiting(saved ? 'Dein Raum wird wieder geöffnet' : 'Dein Raum wird geöffnet');
  try {
    const host = new Host({
      name, saved, code: saved ? saved.code : newCode(),
      onOpen: c => { history.replaceState(null, '', '#' + c); host.ready = true; if (solo) host.act('p1', { room: 'bots' }); },
      onState: s => { if (host.ready) render(s); },
      onEvent,
      onFail: msg => { forgetRoom(); failed(msg); },
    });
    link = { act: m => host.act('p1', m), leave: () => host.close() };
  } catch (e) { home(e.message); }
}

function join(code, name) {
  waiting('Verbinde mit dem Raum');
  try {
    const net = joinRoom(code, {
      open: () => { history.replaceState(null, '', '#' + code); sessionStorage.setItem('spielabend-in', code); key = null; net.send({ t: 'hello', token: store.token, name }); },
      message: m => {
        if (m.t === 'state') render(m.state);
        if (m.t === 'ev') onEvent(m.ev);
        if (m.t === 'bye') { net.close(); history.replaceState(null, '', location.pathname); home(m.why); }
      },
      lost: () => { document.body.classList.add('offline'); toast('Verbindung weg. Ich versuche es noch einmal.'); },
      fail: failed,
    });
    link = { act: m => net.send({ t: 'act', m }), leave: () => net.close() };
  } catch (e) { home(e.message); }
}

function onEvent(ev) {
  if (ev.k === 'toast') toast(ev.text);
  else view?.event?.(ev);
}

// ---- Raum ----
function frame() {
  put(app, html`<div class="room">
    <header class="bar"><strong>Spielabend</strong><div class="row">
      <button class="btn quiet" id="copy" title="Einladungslink kopieren">Raum <b>${state.code}</b> <span>Link kopieren</span></button>
      <button class="btn quiet" id="stopgame" hidden>Spiel beenden</button><button class="btn quiet" id="leave">Verlassen</button></div></header>
    <aside id="players" aria-label="Mitspieler"></aside>
    <main><div class="clock" style="display:none"><i id="clock"></i></div><div id="stage"></div></main></div>`);
  $('#copy').onclick = copy;
  $('#leave').onclick = e => sure(e.currentTarget, leave);
  $('#stopgame').onclick = e => sure(e.currentTarget, () => link.act({ room: 'stop' }));
  $('#players').onclick = e => { const b = e.target.closest('[data-kick]'); if (b) sure(b, () => link.act({ room: 'kick', id: b.dataset.kick }), '?'); };
}
// Zweiter Klick bestätigt
function sure(b, fn, label = 'Wirklich?') {
  if (b.dataset.sure) { b.reset(); return fn(); }
  const old = b.textContent;
  b.dataset.sure = 1;
  b.textContent = label;
  const timer = setTimeout(() => b.reset(), 2500);
  b.reset = () => { clearTimeout(timer); delete b.dataset.sure; b.textContent = old; };
}
async function copy() {
  const url = location.origin + location.pathname + '#' + state.code;
  try { await navigator.clipboard.writeText(url); toast('Link kopiert. Ab damit in den Discord-Chat!'); } catch { toast(url); }
}

let playersHtml = '';
function render(s) {
  state = s;
  document.body.classList.remove('offline');
  if (!$('.room')) { frame(); key = null; playersHtml = ''; }
  const isHost = s.you === s.host, playing = s.game || s.podium;
  $('#stopgame').hidden = !(isHost && s.game);

  const list = playing ? [...s.players].sort((a, b) => b.score - a.score) : s.players;
  const markup = html`${list.map(p => html`<div class="player ${p.online ? '' : 'off'} ${p.id === s.you ? 'you' : ''}">${pawn(p.color)}
    <div><b>${p.name}</b><small>${!p.online ? 'getrennt' : playing ? `${p.score} Punkte` : p.id === s.host ? 'Gastgeber' : p.bot ? 'Testspieler' : 'dabei'}${p.wins ? `, ${p.wins} ${p.wins === 1 ? 'Sieg' : 'Siege'}` : ''}</small></div>
    ${isHost && p.id !== s.host && html`<button class="kick" data-kick="${p.id}" aria-label="${p.name} entfernen">×</button>`}</div>`)}`;
  if (markup.s !== playersHtml) { playersHtml = markup.s; put($('#players'), markup); }

  const def = s.game && GAMES.find(g => g.id === s.game.id);
  const k = s.game ? s.game.id + s.game.view.key : s.podium ? 'podium' : 'lobby' + s.picked;
  ends = s.game && s.game.total ? performance.now() + s.game.left : 0;
  document.title = (def ? def.name : 'Raum ' + s.code) + ' | Spielabend';
  if (k !== key) {
    key = k;
    const old = $('#stage'), stage = old.cloneNode(false); // räumt alle alten Klick-Funktionen weg
    old.replaceWith(stage);
    view = null;
    if (def) view = def.mount(stage, s.game.view, m => link?.act(m));
    else if (s.podium) podium(stage, s, isHost);
    else view = lobby(stage, s, isHost);
  }
  view?.update?.(s.game ? s.game.view : s);
}
setInterval(() => {
  const c = $('#clock');
  if (!c) return;
  const left = ends ? Math.max(0, ends - performance.now()) : 0, total = state?.game?.total || 1;
  c.parentNode.style.display = ends ? '' : 'none';
  c.style.width = Math.min(100, left / total * 100) + '%';
  c.classList.toggle('hot', left < 10000);
  c.parentNode.dataset.s = Math.ceil(left / 1000);
}, 200);

function lobby(el, s, isHost) {
  const def = GAMES.find(g => g.id === s.picked);
  put(el, html`<h2>${isHost ? 'Was spielen wir?' : 'Der Gastgeber sucht ein Spiel aus'}</h2>
    <div class="pick">${GAMES.map(g => html`<button class="g-${g.id}" data-id="${g.id}" aria-pressed="${String(g === def)}" ${isHost ? '' : 'disabled'}>${pawn(g.color)}<b>${g.name}</b></button>`)}</div>
    <section class="setup"><div><h3>${def.name}</h3><p>${def.how}</p></div>
    <div>${def.settings.map(f => f.text
      ? html`<label for="s-${f.key}">${f.label}<input id="s-${f.key}" data-key="${f.key}" maxlength="200" value="${s.settings[f.key]}" ${isHost ? '' : 'disabled'}></label>`
      : html`<fieldset><legend>${f.label}</legend><div class="seg">${f.options.map(([v, l]) => html`<button type="button" data-key="${f.key}" data-v="${v}" ${isHost ? '' : 'disabled'}>${l}</button>`)}</div></fieldset>`)}</div></section>
    <div class="go">${isHost && html`<button class="btn big" id="go">Spiel starten</button><button class="btn quiet" id="bots"></button>`}<p id="need"></p></div>`);
  if (isHost) {
    el.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.id) link.act({ room: 'pick', id: b.dataset.id });
      if (b.dataset.v) link.act({ room: 'set', key: b.dataset.key, value: +b.dataset.v });
      if (b.id === 'bots') link.act({ room: 'bots' });
      if (b.id === 'go') link.act({ room: 'start' });
    };
    el.oninput = e => link.act({ room: 'set', key: e.target.dataset.key, value: e.target.value });
  }
  return {
    update(s) {
      el.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === s.settings[b.dataset.key]));
      if (!isHost) el.querySelectorAll('input').forEach(i => { i.value = s.settings[i.dataset.key]; });
      const missing = def.min - s.players.filter(p => p.online).length;
      if (isHost) {
        $('#go', el).disabled = missing > 0;
        $('#bots', el).textContent = s.players.some(p => p.bot) ? 'Testspieler entfernen' : 'Testspieler dazuholen';
      }
      $('#need', el).textContent = missing > 0 ? `Es ${missing === 1 ? 'fehlt noch 1 Mitspieler' : `fehlen noch ${missing} Mitspieler`}. Schick den Link in euren Discord-Chat!`
        : isHost ? 'Alle da? Dann los!' : 'Gleich geht es los.';
    },
  };
}

function podium(el, s, isHost) {
  const { name, list } = s.podium, top = list.slice(0, 3);
  put(el, html`<div class="end"><h2>${list[0].score > 0 ? (list[1]?.score === list[0].score ? 'Gleichstand an der Spitze!' : `${list[0].name} gewinnt!`) : 'Diesmal gewinnt niemand'}</h2><p>${name}</p>
    <div class="podium">${top.map((p, i) => html`<div class="step r${i}">${pawn(p.color, i ? '' : 'hop')}<b>${p.name}</b><div>${p.score}</div></div>`)}</div>
    ${list.length > 3 && html`<ol start="4">${list.slice(3).map(p => html`<li>${p.name}: ${p.score}</li>`)}</ol>`}
    ${isHost ? html`<div class="row"><button class="btn big" id="again">Nochmal</button><button class="btn quiet" id="lobby">Anderes Spiel</button></div>` : html`<p class="muted">Der Gastgeber entscheidet, wie es weitergeht.</p>`}</div>`);
  if (isHost) {
    $('#again', el).onclick = () => { link.act({ room: 'start' }); if (state.podium) toast('Dafür sind gerade zu wenige Spieler da.'); };
    $('#lobby', el).onclick = () => link.act({ room: 'lobby' });
  }
}

addEventListener('hashchange', () => { if (!link) home(); });
addEventListener('beforeunload', e => { if (state?.game && state.you === state.host) e.preventDefault(); });

// Nach dem Neuladen: Gastgeber bekommt seinen Raum zurück, Gäste ihren Platz
addEventListener('DOMContentLoaded', () => {
  const saved = savedRoom();
  if (saved && cleanCode(location.hash) === saved.code) open(saved.players[0].name, saved);
  else if (store.name && location.hash && cleanCode(location.hash) === sessionStorage.getItem('spielabend-in')) join(cleanCode(location.hash), store.name);
  else home();
});
