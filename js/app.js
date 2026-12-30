import { html, put, $, text } from './util.js';
import { newCode, cleanCode, joinRoom } from './net.js';
import { Host, savedRoom, forgetRoom } from './host.js';
import { GAMES } from './games/index.js';
import { figure, cleanFig, randomFig } from './figur.js';
import { openFigur } from './figurbau.js';
import { myId, myStats, rankEvent, loadRanks, clearRanks, syncOnline, top } from './rangliste.js';
import { badges } from './abzeichen.js';
import { logo, backdrop, tilt } from './start.js';
import { sound } from './sauger/ton.js';

const app = $('#app');
const REACTIONS = [['😂', 'Lachen'], ['🔥', 'Feuer'], ['👏', 'Applaus'], ['😱', 'Schock'], ['🤔', 'Grübeln'], ['💀', 'Totenkopf'], ['❤️', 'Herz'], ['🤡', 'Clown']];
let link = null;      // { act(m), leave() } solange wir in einem Raum sind
let state = null, view = null, key = null, ends = 0;
let door = null;      // welche Tür der Gastgeber geöffnet hat (nur lokal)
let maker = null;     // offenes Figurenfenster
let talk = [], unread = 0; // Chat im Raum

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'on';
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { t.className = ''; }, 3500);
}

// ---- Gespeichertes ----
const local = {
  get(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* privates Fenster */ } },
};
const store = {
  get name() { return text(local.get('kellerkinder-name'), 16); },
  set name(v) { local.set('kellerkinder-name', v); },
  get fig() { try { return cleanFig(JSON.parse(local.get('kellerkinder-fig'))); } catch { return null; } },
  set fig(v) { local.set('kellerkinder-fig', JSON.stringify(v)); },
  get token() {
    let t = sessionStorage.getItem('kellerkinder-token');
    if (!t) sessionStorage.setItem('kellerkinder-token', t = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''));
    return t;
  },
};
// Namen aus der Zeit als „Spielabend“ übernehmen
try {
  const old = localStorage.getItem('spielabend-name');
  if (old && !store.name) store.name = text(old, 16);
  localStorage.removeItem('spielabend-name');
} catch { /* privates Fenster */ }
if (store.name && !store.fig) store.fig = randomFig();

// false: Der Online-Eintrag ließ sich nicht löschen. Dann bleibt der Schlüssel hier, sonst käme man nie wieder heran.
async function wipe() {
  if (!await clearRanks()) return false;
  for (const s of [localStorage, sessionStorage]) {
    Object.keys(s).filter(k => /^(kellerkinder|spielabend)/.test(k)).forEach(k => s.removeItem(k));
  }
  location.reload(); // auch das Gemerkte im Speicher muss weg
  return true;
}

// ---- Bilder ----
// Gerendert mit assets/quelle/teile.py
const part = (n, cls = '') => html`<img src="assets/teile/${n}.webp" class="${cls}" alt="" draggable="false">`;
const art = g => part('spiel-' + g.id);
const medal = got => html`<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="${got ? '#ffcf5a' : '#28606a'}"/>${got ? html`<path d="m9.500 16.500 4.500 4.500 9-10" fill="none" stroke="#1d1008" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/>` : html`<path d="M11.500 15v-3a4.500 4.500 0 0 1 9 0v3" fill="none" stroke="#adc9ca" stroke-width="2.500"/><rect x="9" y="14.500" width="14" height="10" rx="3" fill="#adc9ca"/>`}</svg>`;

// ---- Startseite ----
const speaker = () => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 19V5L7.500 9.500Z"/><path d="${sound.on ? 'M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11' : 'm16 9.500 5 5m0-5-5 5'}"/></svg>`;
// Klicks sind nur auf der Startseite und in ihren Fenstern zu hören, denn nur dort ist der Ton-Knopf
document.addEventListener('click', e => {
  const b = e.target.closest?.('button,.thumb');
  if (b && !b.disabled && b.id !== 'mute' && $('.start') && (!b.matches('.thumb') || e.target.matches('input'))) sound.click(b.matches('.play,#mk-ok'));
}, true);
function home(error) {
  sessionStorage.removeItem('kellerkinder-in');
  link = state = view = key = door = null;
  ends = 0;
  known.clear();
  talk = [];
  unread = 0;
  document.querySelectorAll('dialog').forEach(d => d.close());
  document.body.classList.remove('offline');
  document.title = 'Kellerkinder';
  const code = cleanCode(location.hash), name = store.name;
  put(app, html`${backdrop()}<div class="start">
    <button type="button" class="mute" id="mute" aria-label="Ton"></button>
    ${logo()}
    ${name && html`<button type="button" class="badge" id="me" title="Name und Figur ändern"><span>${figure(store.fig)}</span><b>Hallo ${name}</b><small>Ändern</small></button>`}
    <main class="menu">
      ${error && html`<p class="error" role="alert">${error}</p>`}
      ${(code || !name) && html`<p class="lead">${code ? `Du bist in Raum ${code} eingeladen.` : 'Partyspiele für eure Discord-Runde'}</p>`}
      <form id="start">
        ${!name && html`<label for="name">Wie heißt du?<input id="name" maxlength="16" autocomplete="nickname" aria-describedby="note" required></label>
          <p class="note" id="note">Nimm am besten einen Spitznamen. Name, Figur und Spielstände werden in diesem Browser gespeichert und stehen online in der Rangliste (Google Firestore, Frankfurt). Jeder, der diese Seite kennt, kann sie sehen.</p>`}
        ${code ? html`<button class="play" name="join">Raum ${code} beitreten</button>`
          : !name ? html`<button class="play" name="new">Weiter zur Figur</button>`
          : html`<button class="play" name="open">Raum öffnen</button>
          <div class="codebar"><input id="code" maxlength="5" placeholder="Raumcode" aria-label="Raumcode" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go"><button name="join">Beitreten</button></div>`}
        <div class="links">${code ? html`<button type="button" class="textbtn" id="own">Eigenen Raum öffnen</button>` : name && html`<button class="textbtn" name="solo">Allein testen</button>`}<button type="button" class="textbtn" id="rank">Rangliste</button></div>
      </form></main>
    <section class="shelf"><h2>Das könnt ihr spielen</h2><ul class="games">
      ${GAMES.map(g => html`<li class="b-${g.id}">${art(g)}<b>${g.name}</b><small>${g.min > 1 ? `Ab ${g.min} Spielern` : 'Auch allein'}</small></li>`)}</ul></section>
    <footer><p>Ohne Anmeldung und ohne Installation. Eure Browser verbinden sich direkt miteinander, dabei sind technisch die IP-Adressen der Mitspieler sichtbar. Spielt also mit Leuten, denen ihr vertraut.</p></footer></div>`);
  tilt($('.games'));
  const mute = $('#mute'), drawMute = () => { put(mute, speaker()); mute.setAttribute('aria-pressed', String(sound.on)); mute.title = sound.on ? 'Ton aus' : 'Ton an'; };
  mute.onclick = () => { if (sound.toggle()) sound.click(); drawMute(); };
  drawMute();
  $('#rank').onclick = showRanks;
  if (name) $('#me').onclick = editMe;
  if (code) $('#own').onclick = () => { history.replaceState(null, '', location.pathname); home(); };
  $('#code')?.addEventListener('keydown', e => { // Enter im Codefeld heißt beitreten, nicht Raum öffnen
    if (e.key === 'Enter' && e.target.value.trim()) { e.preventDefault(); $('.codebar button').click(); }
  });
  $('#start').onsubmit = e => {
    e.preventDefault();
    if (!store.name) {
      const n = text($('#name')?.value, 16);
      if (!n) return $('#name')?.focus();
      store.name = n;
      store.fig = randomFig();
    }
    const how = e.submitter?.name;
    if (how === 'new') { home(); return editMe(); }
    const typed = cleanCode($('#code')?.value ?? '');
    if (how !== 'join') return open(null, how === 'solo');
    const c = code || typed;
    if (c.length !== 5) { toast('Der Code hat 5 Zeichen.'); return $('#code')?.focus(); }
    join(c);
  };
}

// Name, Figur und Daten: auf der Startseite alles, im Raum nur Figur und Krone
function editMe() {
  const me = state?.players.find(p => p.id === state.you);
  maker = openFigur({
    fig: me?.fig ?? store.fig, name: store.name,
    crown: me ? { may: !!state.mayCrown, on: !!me.crown } : null,
    onFig: f => { store.fig = f; if (state) link?.act({ me: 'fig', fig: f }); },
    onName: me ? null : n => { store.name = n; },
    onCrown: on => link?.act({ me: 'crown', on }),
    onReset: me ? null : wipe,
    onClose: gone => {
      maker = null;
      if (gone || link || me) return;
      myStats(store.name, store.fig);
      home();
      $('#me')?.focus();
    },
  });
}

function waiting(msg) {
  put(app, html`<div class="wait">${figure(store.fig, { cls: 'hop' })}<h2 role="status">${msg}</h2><button class="btn quiet" id="cancel">Abbrechen</button></div>`);
  $('#cancel').onclick = leave;
}
function leave() {
  link?.leave();
  history.replaceState(null, '', location.pathname);
  home();
}
function failed(msg) { link?.leave(); home(msg); }

function open(saved, solo) {
  waiting(saved ? 'Dein Raum wird wieder geöffnet' : 'Dein Raum wird geöffnet');
  try {
    const host = new Host({
      name: store.name, fig: store.fig, saved, code: saved ? saved.code : newCode(),
      onOpen: c => { history.replaceState(null, '', '#' + c); host.ready = true; if (solo) host.act('p1', { room: 'bots' }); },
      onState: s => { if (host.ready) render(s); },
      onEvent,
      onFail: msg => { forgetRoom(); failed(msg); },
    });
    link = { act: m => host.act('p1', m), leave: () => { host.ready = false; host.close(); } };
  } catch (e) { home(e.message); }
}

function join(code) {
  waiting('Verbinde mit dem Raum');
  try {
    const net = joinRoom(code, {
      open: () => {
        history.replaceState(null, '', '#' + code);
        sessionStorage.setItem('kellerkinder-in', code);
        key = null;
        const { name, fig, token } = store;
        net.send({ t: 'hello', token, name, fig, stats: myStats(name, fig) });
      },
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
  if (rankEvent(ev, m => link?.act(m))) return;
  if (ev.k === 'toast') toast(ev.text);
  else if (ev.k === 'react') react(ev);
  else if (ev.k === 'chatlog') { talk = ev.list; drawChat(true); }
  else if (ev.k === 'chat') {
    talk = [...talk, ev.line].slice(-60);
    if (!chatOpen() && ev.line.id !== state?.you) unread++;
    drawChat(ev.line.id === state?.you);
  }
  else view?.event?.(ev);
}

// ---- Raum ----
// Auch wer gegangen ist, bleibt für Spiele und Siegerehrung bekannt
const known = new Map();
const ui = {
  fig: (id, opts) => { const p = known.get(id); return p ? figure(p.fig, { crown: !!p.crown, ...opts }) : ''; },
  name: id => known.get(id)?.name ?? 'Jemand',
  who: id => known.get(id), // Rohdaten der Figur für 3D-Spiele
};

function frame() {
  put(app, html`<div class="room">
    <header class="bar"><strong>Kellerkinder</strong><div class="row">
      <button class="btn quiet" id="copy" title="Einladungslink kopieren"><em>Raum </em><b>${state.code}</b> <span>Link kopieren</span></button>
      <button class="btn quiet" id="chatbtn" aria-expanded="false" aria-controls="chat">Chat<i hidden></i></button>
      <button class="btn quiet" id="rank">Rangliste</button>
      <button class="btn quiet" id="stopgame" hidden>Beenden</button><button class="btn quiet" id="leave">Verlassen</button></div></header>
    <aside class="side"><ul id="players" aria-label="Mitspieler"></ul>
      <div class="reacts" role="group" aria-label="Reagieren">${REACTIONS.map(([r, l], i) => html`<button data-r="${i}" aria-label="${l}" title="${l}">${r}</button>`)}</div>
      <section class="chat" id="chat" aria-label="Chat"><div class="chat-top"><b>Chat</b><button type="button" class="kick" id="chatx" aria-label="Chat schließen">×</button></div>
        <ol id="talk" role="log" tabindex="0"></ol>
        <form id="chatf"><input id="chati" maxlength="200" autocomplete="off" enterkeyhint="send" aria-label="Nachricht schreiben" placeholder="Schreib was"><button class="btn" aria-label="Senden"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.500 21 3l-7 18-3-7.500Z" fill="currentColor"/></svg></button></form></section></aside>
    <main><div class="watching" id="watching" hidden><span>Du schaust zu</span><button class="btn quiet" id="joinin">Mitspielen</button></div>
      <div class="clock" style="display:none"><i id="clock"></i></div><div id="stage"></div></main></div>`);
  $('#copy').onclick = copy;
  $('#rank').onclick = showRanks;
  $('#leave').onclick = e => sure(e.currentTarget, leave);
  $('#stopgame').onclick = e => sure(e.currentTarget, () => link.act({ room: 'stop' }));
  $('#joinin').onclick = () => link.act({ me: 'watch', on: false });
  $('#players').onclick = e => { const b = e.target.closest('[data-kick]'); if (b) sure(b, () => link.act({ room: 'kick', id: b.dataset.kick }), '?'); };
  $('#chatbtn').onclick = () => openChat(!chatOpen());
  $('#chatx').onclick = () => { openChat(false); $('#chatbtn').focus(); };
  $('#chatf').onsubmit = e => {
    e.preventDefault();
    const t = text($('#chati').value, 200);
    if (!t || state.mute) return;
    link.act({ me: 'chat', t });
    $('#chati').value = '';
  };
  $('#chat').onkeydown = e => { if (e.key === 'Escape' && $('#chat').classList.contains('open')) { openChat(false); $('#chatbtn').focus(); } };
  drawChat(true);
  const bar = $('.reacts');
  bar.onclick = e => {
    const b = e.target.closest('[data-r]');
    if (!b || bar.classList.contains('rest')) return;
    link.act({ me: 'react', r: +b.dataset.r });
    bar.classList.add('rest'); // der Gastgeber nimmt höchstens eine alle 700 ms
    setTimeout(() => bar.classList.remove('rest'), 750);
  };
}
// ---- Chat ----
// Am großen Bildschirm immer sichtbar, am Handy ein Fenster hinter dem Knopf „Chat“
const narrow = matchMedia('(max-width:900px)');
const chatOpen = () => !narrow.matches || !!$('#chat')?.classList.contains('open');
narrow.addEventListener('change', () => drawChat(true));
function openChat(on) {
  $('#chat').classList.toggle('open', on);
  $('#chatbtn').setAttribute('aria-expanded', String(on));
  drawChat(true);
  if (on) $('#chati').focus();
}
function drawChat(down) {
  const box = $('#talk');
  if (!box) return;
  if (chatOpen()) unread = 0;
  const badge = $('#chatbtn i');
  badge.hidden = !unread;
  badge.textContent = unread > 9 ? '9+' : unread;
  badge.setAttribute('aria-label', `${unread} neue Nachrichten`);
  down ||= box.scrollTop + box.clientHeight > box.scrollHeight - 40; // wer zurückblättert, bleibt da
  put(box, talk.length ? html`${talk.map((l, i) => html`<li class="${l.id === state?.you ? 'mine' : ''}">${talk[i - 1]?.id !== l.id && html`<b>${l.name}</b>`}<p>${l.t}</p></li>`)}`
    : html`<li class="quiet-note">Kein Mikro? Schreib hier mit.</li>`);
  if (down) box.scrollTop = box.scrollHeight;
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
function react({ id, r }) {
  const el = rows.get(id)?.el;
  if (!el || !REACTIONS[r]) return;
  $('.pop', el)?.remove();
  const pop = document.createElement('span');
  pop.className = 'pop';
  pop.setAttribute('aria-hidden', 'true');
  pop.textContent = REACTIONS[r][0];
  el.append(pop);
  setTimeout(() => pop.remove(), 1800);
}

// Je Mitspieler ein Element, das nur bei Änderung neu gezeichnet wird.
// So überleben Reaktionen und der zweite Klick beim Entfernen.
const rows = new Map();
function drawPlayers(s, isHost, playing) {
  const box = $('#players');
  const list = playing ? [...s.players].sort((a, b) => !!a.watch - !!b.watch || b.score - a.score) : s.players;
  for (const [id, r] of rows) if (!list.some(p => p.id === id)) { r.el.remove(); rows.delete(id); }
  list.forEach((p, i) => {
    let r = rows.get(p.id);
    if (!r) {
      const el = document.createElement('li');
      put(el, html`<div class="pbody"></div>`);
      rows.set(p.id, r = { el, s: '' });
    }
    const status = !p.online ? 'getrennt' : p.watch ? 'schaut zu' : playing ? `${p.score} Punkte` : p.id === s.host ? 'Gastgeber' : p.bot ? 'Testspieler' : 'dabei';
    const markup = html`${figure(p.fig, { crown: !!p.crown })}<div><b title="${p.name}">${p.name}</b><small>${status}${p.wins && !playing ? `, ${p.wins} ${p.wins === 1 ? 'Sieg' : 'Siege'}` : ''}</small></div>
      ${isHost && p.id !== s.host && html`<button class="kick" data-kick="${p.id}" aria-label="${p.name} entfernen">×</button>`}`;
    r.el.className = `player ${p.online ? '' : 'off'} ${p.watch ? 'watch' : ''} ${p.id === s.you ? 'you' : ''}`;
    if (markup.s !== r.s) { r.s = markup.s; put($('.pbody', r.el), markup); }
    if (box.children[i] !== r.el) box.insertBefore(r.el, box.children[i] ?? null);
  });
}

function render(s) {
  s.ranks = loadRanks();
  state = s;
  s.players.forEach(p => known.set(p.id, p));
  document.body.classList.remove('offline');
  if (!$('.room')) { rows.clear(); frame(); key = null; }
  const isHost = s.you === s.host, playing = !!(s.game || s.podium), me = s.players.find(p => p.id === s.you);
  $('#stopgame').hidden = !(isHost && s.game);
  $('#watching').hidden = !(s.game && me?.watch);
  $('.room').classList.toggle('ingame', !!s.game);
  $('.room main').classList.toggle('play', !!s.game);
  drawPlayers(s, isHost, playing);
  const chati = $('#chati');
  if (chati.disabled !== !!s.mute) {
    chati.disabled = !!s.mute;
    chati.placeholder = s.mute ? 'Pause beim Malen' : 'Schreib was';
  }
  maker?.crown({ may: !!s.mayCrown, on: !!me?.crown });

  const def = s.game && GAMES.find(g => g.id === s.game.id);
  // Nach einem Update hat mancher Browser noch die alte Seite im Zwischenspeicher
  if (s.game && !def) return failed('Bei dir läuft noch eine ältere Version der Seite. Lade sie neu (Strg + F5), dann klappt es.');
  const k = s.game ? s.game.id + s.game.view.key : s.podium ? 'podium' : 'lobby' + (isHost ? door + (door ? s.picked : '') : s.picked);
  ends = s.game && s.game.total ? performance.now() + s.game.left : 0;
  document.title = (def ? def.name : 'Raum ' + s.code) + ' | Kellerkinder';
  if (k !== key) {
    const was = document.activeElement?.dataset?.id, chatting = document.activeElement?.id === 'chati';
    key = k;
    const old = $('#stage'), stage = old.cloneNode(false); // räumt alle alten Klick-Funktionen weg
    old.replaceWith(stage);
    view = null;
    if (def) view = def.mount(stage, s.game.view, m => link?.act(m), ui);
    else if (s.podium) podium(stage, s, isHost);
    else view = lobby(stage, s, isHost);
    if (chatting) $('#chati').focus({ preventScroll: true }); // Spiele setzen den Cursor sonst in ihr eigenes Feld
    else if (was) stage.querySelector(`[data-id="${CSS.escape(was)}"]`)?.focus();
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

// ---- Lobby ----
const inGroup = id => GAMES.filter(g => (g.group ?? 'klassiker') === id);
const DOORS = [['klassiker', 'Klassiker'], ['selfmade', 'Selfmade']];
// Was Gäste lesen. Bei geheimen Einstellungen (eigene Wörter) nur, ob es welche gibt.
const chosen = (f, v) => f.secret ? (v ? 'ja' : 'nein') : f.text ? v || 'keine'
  : f.options.filter(([o]) => f.multi ? Array.isArray(v) && v.includes(o) : o === v).map(([, l]) => l).join(', ');
const lacking = (def, s) => {
  const n = def.min - s.players.filter(p => p.online && !p.watch).length;
  return n > 0 ? `Es ${n === 1 ? 'fehlt noch 1 Mitspieler' : `fehlen noch ${n} Mitspieler`}.` : '';
};

function lobby(el, s, isHost) {
  if (!isHost) return guestLobby(el, s);
  const go = d => { door = d; render(state); $('#stage h2')?.focus(); };
  if (!door) {
    put(el, html`<div class="lobby"><div class="lobby-head"><h2 tabindex="-1">Welche Tür nehmen wir?</h2><button class="btn quiet" id="myfig">Figur ändern</button></div>
      <div class="doors">${DOORS.map(([id, name]) => { const n = inGroup(id).length; return html`<button class="door ${id === 'selfmade' ? 'self' : ''} ${n ? '' : 'locked'}" data-door="${id}" aria-disabled="${String(!n)}">${part('tuer-rahmen', 'frame')}${part(id === 'selfmade' ? 'tuer-gruen' : 'tuer-holz', 'leaf')}
        <span class="plate"><b>${name}</b><small>${n ? n === 1 ? '1 Spiel' : `${n} Spiele` : 'Kommt später'}</small></span>${!n && html`${part('kette', 'chains')}${part('schloss', 'chains padlock')}`}</button>`; })}</div></div>`);
    $('#myfig', el).onclick = editMe;
    el.querySelectorAll('.door').forEach(b => {
      b.onclick = () => {
        if ($('.door.open', el)) return;
        if (b.classList.contains('locked')) {
          b.classList.remove('rattle');
          void b.offsetWidth; // Rütteln von vorn beginnen
          b.classList.add('rattle');
          return toast('Abgeschlossen! Eure eigenen Spiele kommen später.');
        }
        b.classList.add('open');
        setTimeout(() => { if (b.isConnected) go(b.dataset.door); }, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 340);
      };
    });
    return null;
  }
  const games = inGroup(door), def = games.find(g => g.id === s.picked);
  const head = html`<div class="lobby-head"><button class="btn quiet" id="back">Zu den Türen</button><h2 tabindex="-1">${DOORS.find(d => d[0] === door)[1]}</h2><button class="btn quiet" id="myfig">Figur ändern</button></div>`;
  put(el, html`<div class="lobby">${head}
      <div class="picks">${games.map(g => html`<button class="box b-${g.id}" data-id="${g.id}" aria-pressed="${String(g === def)}">${art(g)}<b>${g.name}</b></button>`)}</div>
      ${def ? html`<section class="rules"><div><h2>${def.name}</h2><p>${def.how}</p></div>
      <div>${def.settings.map(f => f.text
        ? html`<label for="s-${f.key}">${f.label}<input id="s-${f.key}" data-key="${f.key}" maxlength="200" autocomplete="off" value="${s.settings[f.key]}"></label>`
        : html`<fieldset><legend>${f.label}</legend><div class="seg">${f.options.map(([, l], i) => html`<button type="button" data-key="${f.key}" data-i="${i}">${l}</button>`)}</div></fieldset>`)}</div></section>
      <div class="go"><button class="btn big" id="go">Spiel starten</button><button class="btn quiet" id="bots"></button><p id="need" role="status"></p></div>` : html`<p>Such dir ein Spiel aus.</p>`}</div>`);
  $('#back', el).onclick = () => go(null);
  $('#myfig', el).onclick = editMe;
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.id) link.act({ room: 'pick', id: b.dataset.id });
    if (b.dataset.i) {
      const f = def.settings.find(x => x.key === b.dataset.key), v = f.options[b.dataset.i][0], now = state.settings[f.key];
      if (!f.multi) return link.act({ room: 'set', key: f.key, value: v });
      const next = now.includes(v) ? now.filter(x => x !== v) : [...now, v];
      if (next.length) link.act({ room: 'set', key: f.key, value: next });
      else toast('Mindestens eins muss an bleiben.');
    }
    if (b.id === 'bots') link.act({ room: 'bots' });
    if (b.id === 'go') link.act({ room: 'start' });
  };
  if (!def) return null;
  el.oninput = e => { if (e.target.dataset.key) link.act({ room: 'set', key: e.target.dataset.key, value: e.target.value }); };
  return {
    update(s) {
      el.querySelectorAll('[data-i]').forEach(b => {
        const f = def.settings.find(x => x.key === b.dataset.key), v = f.options[b.dataset.i][0], now = s.settings[f.key];
        b.setAttribute('aria-pressed', String(f.multi ? now.includes(v) : now === v));
      });
      const lack = lacking(def, s);
      $('#go', el).disabled = !!lack;
      $('#bots', el).textContent = s.players.some(p => p.bot) ? 'Testspieler entfernen' : 'Testspieler dazuholen';
      $('#need', el).textContent = lack ? lack + ' Schick den Link in euren Discord-Chat!' : 'Alle da? Dann los!';
    },
  };
}

function guestLobby(el, s) {
  const def = GAMES.find(g => g.id === s.picked) ?? GAMES[0];
  put(el, html`<div class="lobby"><div class="lobby-head"><h2>Der Gastgeber sucht ein Spiel aus</h2><button class="btn quiet" id="myfig">Figur ändern</button><button class="btn quiet" id="watch"></button></div>
    <div class="guest"><div class="box b-${def.id}">${art(def)}<b>${def.name}</b></div>
      <section class="rules"><div><h2>${def.name}</h2><p>${def.how}</p></div><dl class="facts"></dl></section></div>
    <p id="need" role="status"></p></div>`);
  $('#myfig', el).onclick = editMe;
  $('#watch', el).onclick = () => link.act({ me: 'watch', on: !state.players.find(p => p.id === state.you)?.watch });
  return {
    update(s) {
      put($('.facts', el), html`${def.settings.map(f => html`<dt>${f.label}</dt><dd>${chosen(f, s.settings[f.key])}</dd>`)}`);
      const watch = !!s.players.find(p => p.id === s.you)?.watch;
      $('#watch', el).textContent = watch ? 'Mitspielen' : 'Nur zuschauen';
      $('#need', el).textContent = lacking(def, s) || (watch ? 'Du schaust beim nächsten Spiel zu.' : 'Alle da. Der Gastgeber kann starten.');
    },
  };
}

// ---- Siegerehrung ----
function podium(el, s, isHost) {
  const { name, list, coop } = s.podium, won = list[0]?.score > 0;
  const place = p => 1 + list.filter(q => q.score > p.score).length; // gleiche Punkte, gleicher Platz
  const colors = ['--lamp', '--sofa', '--text', '--blue', '--rose'], rnd = (a, b) => a + Math.random() * (b - a);
  put(el, html`<div class="end"><p>${name}</p><h2>${!won ? 'Diesmal gewinnt niemand' : list[1]?.score === list[0].score ? 'Gleichstand an der Spitze!' : coop ? `${list[0].name} war am fleißigsten!` : `${list[0].name} gewinnt!`}</h2>
    <div class="podium">${list.slice(0, 3).map((p, i) => html`<div class="step r${i}"><b>${p.name}</b>${figure(p.fig, { crown: !!p.crown, cls: won && !i ? 'hop' : '' })}<div>${place(p)}.<small>${p.score} Punkte</small></div></div>`)}</div>
    ${list.length > 3 && html`<ul class="others">${list.slice(3).map(p => html`<li>${place(p)}. ${p.name}: ${p.score}</li>`)}</ul>`}
    ${isHost ? html`<div class="row"><button class="btn big" id="again">Nochmal</button><button class="btn quiet" id="lobby">Anderes Spiel</button></div>` : html`<p>Der Gastgeber entscheidet, wie es weitergeht.</p>`}
    ${won && html`<div class="confetti" aria-hidden="true">${Array.from({ length: 70 }, (_, i) => html`<i style="left:${rnd(0, 100).toFixed(1)}%;background:var(${colors[i % 5]});--x:${rnd(-90, 90).toFixed()}px;--t:${rnd(-900, 900).toFixed()}deg;animation-duration:${rnd(2.4, 5).toFixed(2)}s;animation-delay:${rnd(0, 1.6).toFixed(2)}s"></i>`)}</div>`}</div>`);
  if (isHost) {
    $('#again', el).onclick = () => { link.act({ room: 'start' }); setTimeout(() => { if (state?.podium) toast('Dafür sind gerade zu wenige Spieler da.'); }, 100); };
    $('#lobby', el).onclick = () => link.act({ room: 'lobby' });
  }
}

// ---- Rangliste ----
const num = n => n.toLocaleString('de-DE');
const time = sec => { const m = Math.round(sec / 60); return m < 1 ? 'unter 1 Min.' : m < 60 ? `${m} Min.` : `${num(Math.floor(m / 60))} Std. ${m % 60} Min.`; };
const LISTS = [['sec', 'Meiste Spielzeit', time], ['pts', 'Meiste Punkte', num], ['lost', 'Meiste Niederlagen', num]];
function showRanks() {
  const d = document.createElement('dialog');
  let field = 'sec';
  d.className = 'sheet ranks';
  d.setAttribute('aria-labelledby', 'rk-title');
  put(d, html`<div class="ranks-top"><h2 id="rk-title">Rangliste</h2><button class="btn quiet" id="rk-close">Schließen</button></div>
    <div class="tabs" role="group" aria-label="Wonach sortieren?">${LISTS.map(([f, l]) => html`<button data-f="${f}">${l}</button>`)}</div>
    <div class="ranks-in"><div id="rk-list"></div><section id="rk-badges"></section></div>
    <p class="muted">Die Liste kommt aus dem Netz und gleicht sich zusätzlich ab, wenn ihr zusammen spielt.</p>`);
  const draw = () => {
    const ranks = loadRanks(), mine = badges(ranks[myId()]), list = top(ranks, field, 10), fmt = LISTS.find(l => l[0] === field)[2];
    d.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === field)));
    put($('#rk-list', d), list.length ? html`<ol>${list.map((e, i) => html`<li class="${e.pub === myId() ? 'me' : ''}"><i>${i + 1}</i>${figure(e.fig)}<b>${e.name}</b><span>${fmt(e[field])}</span></li>`)}</ol>`
      : html`<div class="none">${figure(store.fig ?? { c: 1, f: 1, h: 3 })}<h3>Noch steht hier niemand</h3><p>${field === 'lost' ? 'Sobald jemand verliert, landet er hier.' : 'Spielt eine Runde zusammen, dann füllt sich die Liste.'}</p></div>`);
    put($('#rk-badges', d), html`<h3>Deine Abzeichen (${mine.filter(b => b.got).length} von ${mine.length})</h3><ul class="badges">${mine.map(b => html`<li class="${b.got ? 'got' : ''}">${medal(b.got)}<div><b>${b.name}${b.got ? html`<span class="sr"> (geschafft)</span>` : ''}</b>${b.desc}</div></li>`)}</ul>`);
  };
  $('.tabs', d).onclick = e => { const b = e.target.closest('[data-f]'); if (b) { field = b.dataset.f; draw(); } };
  $('#rk-close', d).onclick = () => d.close();
  d.onclick = e => { if (e.target === d) d.close(); };
  d.onclose = () => d.remove();
  draw();
  document.body.append(d);
  d.showModal();
  syncOnline().then(fresh => { if (fresh && d.isConnected) draw(); });
}

addEventListener('hashchange', () => { if (!link) home(); });
addEventListener('beforeunload', e => { if (state?.game && state.you === state.host) e.preventDefault(); });

// Nach dem Neuladen: Gastgeber bekommt seinen Raum zurück, Gäste ihren Platz
const saved = savedRoom(), linked = cleanCode(location.hash);
if (saved && store.name && linked === saved.code) open(saved);
else if (store.name && linked && linked === sessionStorage.getItem('kellerkinder-in')) join(linked);
else home();
