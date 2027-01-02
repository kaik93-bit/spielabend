import { html, put, $, text } from './util.js';
import { newCode, cleanCode, joinRoom } from './net.js';
import { Host, savedRoom, forgetRoom, MAX_PLAYERS } from './host.js';
import { GAMES } from './games/index.js';
import { figure, cleanFig, randomFig } from './figur.js';
import { openFigur } from './figurbau.js';
import { myId, myStats, rankEvent, loadRanks, clearRanks, syncOnline, top } from './rangliste.js';
import { badges } from './abzeichen.js';
import { logo, backdrop, tilt } from './start.js';
import { sound } from './sauger/ton.js';
import { shareButton, roomUrl } from './discord.js';
import { installKnopf, appStarten } from './installieren.js';
import { amHandy, raumMelden, raumBereich, raumListe } from './raeume.js';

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

appStarten(toast);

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
function muteButton() {
  const b = $('#mute'), draw = () => { put(b, speaker()); b.setAttribute('aria-pressed', String(sound.on)); b.title = sound.on ? 'Ton aus' : 'Ton an'; };
  b.onclick = () => { if (sound.toggle()) sound.click(); draw(); };
  b.redraw = draw;
  draw();
}
addEventListener('kellerkinder-ton', () => $('#mute')?.redraw?.()); // im Vollbild hat der Staubsauger einen eigenen Ton-Knopf
// Klicks sind nur dort zu hören, wo auch der Ton-Knopf ist: auf der Startseite und im Raum vor dem Spiel
document.addEventListener('click', e => {
  const b = e.target.closest?.('button,.thumb');
  if (b && !b.disabled && b.id !== 'mute' && !b.matches('.door,.picks .box') && $('.start,.room:not(.ingame)') && (!b.matches('.thumb') || e.target.matches('input'))) sound.click(b.matches('.play,#mk-ok'));
}, true);
function home(error) {
  sessionStorage.removeItem('kellerkinder-in');
  raumMelden(null);
  link = state = view = key = door = null;
  ends = 0;
  known.clear();
  talk = [];
  unread = 0;
  document.querySelectorAll('dialog').forEach(d => d.close());
  document.body.classList.remove('offline');
  document.title = 'Kellerkinder';
  const code = cleanCode(location.hash), name = store.name, mobil = !!name && !code && amHandy();
  put(app, html`${backdrop()}<div class="start">
    <button type="button" class="mute" id="mute" aria-label="Ton"></button>${installKnopf()}
    ${logo()}
    ${name && html`<button type="button" class="badge" id="me" title="Name und Figur ändern"><span>${figure(store.fig)}</span><b>Hallo ${name}</b><small>Ändern</small></button>`}
    <main class="menu">
      ${error && html`<p class="error" role="alert">${error}</p>`}
      ${(code || !name) && html`<p class="lead">${code ? `Du bist in Raum ${code} eingeladen.` : 'Partyspiele für eure Discord-Runde'}</p>`}
      <form id="start">
        ${!name && html`<label for="name">Wie heißt du?<input id="name" maxlength="16" autocomplete="nickname" aria-describedby="note" required></label>
          <p class="note" id="note">Nimm am besten einen Spitznamen. Name, Figur und Spielstände werden in diesem Browser gespeichert und stehen online in der Rangliste (Google Firestore, Frankfurt). Öffnest du einen Raum, steht er mit deinem Namen in der Liste „Offene Räume“, bis du ihn auf privat stellst oder schließt. Jeder, der diese Seite kennt, kann sie sehen.</p>`}
        ${code ? html`<button class="play" name="join">Raum ${code} beitreten</button>`
          : !name ? html`<button class="play" name="new">Weiter zur Figur</button>`
          : html`<button class="play" name="open">Raum öffnen</button>
          ${!mobil && html`<div class="codebar"><input id="code" maxlength="5" placeholder="Raumcode" aria-label="Raumcode" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go"><button name="join">Beitreten</button></div>`}`}
        <div class="links">${code ? html`<button type="button" class="textbtn" id="own">Eigenen Raum öffnen</button>` : name && html`<button class="textbtn" name="solo">Allein testen</button>`}<button type="button" class="textbtn" id="rank">Rangliste</button></div>
      </form></main>
    ${mobil && raumBereich()}
    <section class="shelf"><h2>Das könnt ihr spielen</h2><ul class="games">
      ${GAMES.map(g => html`<li class="b-${g.id}">${art(g)}<b>${g.name}</b><small>${g.min > 1 ? `Ab ${g.min} Spielern` : 'Auch allein'}</small></li>`)}</ul></section>
    <footer><p>Ohne Anmeldung und ohne Installation. Eure Browser verbinden sich direkt miteinander, dabei sind technisch die IP-Adressen der Mitspieler sichtbar. Spielt also mit Leuten, denen ihr vertraut.</p></footer></div>`);
  tilt($('.games'));
  if (mobil) raumListe($('.raeume'), join);
  muteButton();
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
    const typed = text($('#code')?.value, 16).replace(/[^a-z0-9]/gi, '').toUpperCase(); // im Suchfeld am Handy darf auch mehr stehen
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
    let code = saved ? saved.code : newCode();
    const host = new Host({
      name: store.name, fig: store.fig, saved, code,
      onOpen: c => { code = c; history.replaceState(null, '', '#' + c); host.ready = true; if (solo) { host.act(host.boss, { room: 'open', on: false }); host.act(host.boss, { room: 'bots' }); } },
      onState: s => { if (host.ready) render(s); },
      onEvent,
      onFail: msg => { forgetRoom(); failed(msg); },
      onMoved: moved(() => code),
    });
    lead(host);
  } catch (e) { home(e.message); }
}

const lead = host => { link = { act: m => host.act(host.boss, m), leave: () => { host.ready = false; host.close(); } }; };
// Leitung abgegeben: gehen oder als normaler Mitspieler wieder hinein
const moved = code => ({ name, stay, lost }) => {
  link = null;
  if (stay) join(code(), name);
  else { history.replaceState(null, '', location.pathname); home(); }
  toast(lost ? `${name} leitet jetzt die Gruppe. Die laufende Runde ließ sich nicht mitnehmen.` : stay ? `${name} leitet jetzt die Gruppe.` : `${name} leitet jetzt die Gruppe. Das Spiel geht ohne dich weiter.`);
};
// Diese Seite soll die Gruppe übernehmen: Paket einsammeln, Raum aufbauen, Bescheid geben. Erst 'move' macht es gültig.
function heir(net, code) {
  let parts = [], host = null, timer = 0;
  const drop = () => { clearTimeout(timer); host?.discard(); host = null; parts = []; };
  return {
    drop,
    take(m) {
      if (!Number.isInteger(m.i) || !Number.isInteger(m.n) || m.n > 400 || typeof m.s !== 'string') return;
      if (!m.i) drop();
      parts[m.i] = m.s;
      if (m.i + 1 < m.n || parts.length !== m.n || parts.includes(undefined)) return;
      try {
        const pack = JSON.parse(parts.join(''));
        host = new Host({
          take: pack, code, name: store.name, fig: store.fig,
          onOpen: c => history.replaceState(null, '', '#' + c),
          onState: s => { if (host?.ready) render(s); },
          onEvent, onFail: msg => { forgetRoom(); failed(msg); }, onMoved: moved(() => code),
        });
        host.door = inGroup(pack.door).length ? pack.door : null;
        net.send({ t: 'took', game: !host.lost });
        timer = setTimeout(drop, 20000);
      } catch (e) { console.warn('Übernahme', e); drop(); }
    },
    // true: diese Seite leitet jetzt
    move() {
      if (!host) return false;
      clearTimeout(timer);
      net.close();
      sessionStorage.removeItem('kellerkinder-in');
      door = host.door;
      lead(host);
      host.ready = true;
      host.takeover();
      toast(host.lost ? 'Du leitest jetzt die Gruppe. Die laufende Runde ließ sich nicht mitnehmen.' : 'Du leitest jetzt die Gruppe!');
      return true;
    },
  };
}

// next: Name des neuen Leiters, wenn der Raum gerade erst übernommen wird
function join(code, next) {
  waiting(next ? `${next} übernimmt die Leitung` : 'Verbinde mit dem Raum');
  try {
    let follow = false;
    const net = joinRoom(code, {
      open: () => {
        history.replaceState(null, '', '#' + code);
        sessionStorage.setItem('kellerkinder-in', code);
        if (!follow) key = null; // bei einer Übergabe bleibt das Bild stehen
        follow = false;
        const { name, fig, token } = store;
        net.send({ t: 'hello', token, name, fig, stats: myStats(name, fig) });
      },
      message: m => {
        if (m.t === 'state') render(m.state);
        if (m.t === 'ev') onEvent(m.ev);
        if (m.t === 'take') erbe.take(m);
        if (m.t === 'keep') erbe.drop();
        if (m.t === 'move' && !erbe.move()) { follow = true; toast(`${m.name} übernimmt die Leitung. Gleich geht es weiter.`); }
        if (m.t === 'bye') { net.close(); history.replaceState(null, '', location.pathname); home(m.why); }
      },
      lost: () => { document.body.classList.add('offline'); if (!follow) toast('Verbindung weg. Ich versuche es noch einmal.'); },
      fail: msg => { erbe.drop(); failed(msg); },
    }, !!next);
    const erbe = heir(net, code);
    link = { act: m => net.send({ t: 'act', m }), leave: () => { erbe.drop(); net.close(); } };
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
  // Nur bei Spielen mit fit: Platz in der Kopfzeile und unter der Spielerliste
  get hud() { return $('#hud'); },
  left: () => state?.game?.paused ? state.game.left : ends ? Math.max(0, ends - performance.now()) : 0, // Restzeit der Phase in ms
  get panel() { return $('#panel'); },
};

function frame() {
  put(app, html`<div class="room">
    <header class="bar"><button type="button" class="mute" id="sidebtn" aria-controls="side" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.500A2.500 2.500 0 0 1 6.500 4h11A2.500 2.500 0 0 1 20 6.500v11a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 17.500ZM10 4v16"/><path class="arrow" d="m16.500 9.500-2.500 2.500 2.500 2.500"/></svg><i hidden></i></button><strong>Kellerkinder</strong><div class="hud" id="hudbar"><div id="hud"></div></div><div class="row">
      <button class="btn quiet" id="copy" title="Einladungslink kopieren"><em>Raum </em><b>${state.code}</b> <span>Link kopieren</span></button>
      <button type="button" class="btn quiet" id="discord" title="Schickt deinen Namen, das Spiel und den Raumlink in euren Discord-Kanal"></button>
      ${installKnopf('btn quiet')}
      <button class="btn quiet" id="chatbtn" aria-expanded="false" aria-controls="chat">Chat<i hidden></i></button>
      <button class="btn quiet" id="rank"><span>Rangliste</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0ZM7 5.500H3.500C3.500 9 5 10.500 7.500 11M17 5.500h3.500c0 3.500-1.500 5-4 5.500M12 14v4M8 20h8"/></svg></button>
      <button type="button" class="pausebtn" id="pause" aria-label="Pause" title="Pause" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg></button><button class="btn quiet" id="stopgame" hidden>Beenden</button><button class="btn quiet" id="leave">Verlassen</button><button type="button" class="mute" id="mute" aria-label="Ton"></button></div></header>
    <aside class="side" id="side"><ul id="players" aria-label="Mitspieler"></ul>
      <div class="reacts" role="group" aria-label="Reagieren">${REACTIONS.map(([r, l], i) => html`<button data-r="${i}" aria-label="${l}" title="${l}">${r}</button>`)}</div>
      <div class="panel" id="panel"></div>
      <section class="chat" id="chat" aria-label="Chat"><div class="chat-top"><b>Chat</b><button type="button" class="kick" id="chatx" aria-label="Chat schließen">×</button></div>
        <ol id="talk" role="log" tabindex="0"></ol>
        <form id="chatf"><input id="chati" maxlength="200" autocomplete="off" enterkeyhint="send" aria-label="Nachricht schreiben" placeholder="Schreib was"><button class="btn" aria-label="Senden"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.500 21 3l-7 18-3-7.500Z" fill="currentColor"/></svg></button></form></section></aside>
    <main><div class="watching" id="watching" hidden><span>Du schaust zu</span><button class="btn quiet" id="joinin">Mitspielen</button></div>
      <div class="clock" style="display:none"><i id="clock"></i></div><div id="stage"></div><div id="break" class="break" role="status" hidden></div></main></div>`);
  muteButton();
  $('#copy').onclick = copy;
  shareButton($('#discord'), invite, toast);
  $('#rank').onclick = showRanks;
  $('#leave').onclick = e => state.you === state.host && heirs().length ? handOver(true) : sure(e.currentTarget, leave);
  $('#stopgame').onclick = e => sure(e.currentTarget, () => link.act({ room: 'stop' }));
  $('#pause').onclick = () => hold(!state.game?.paused || !!state.game.paused.soon); // beim Herunterzählen hält er noch einmal an
  $('#break').onclick = e => { if (e.target.closest('button')) hold(false); };
  $('#joinin').onclick = () => link.act({ me: 'watch', on: false });
  $('#players').onclick = e => { if (e.target.closest('[data-give]')) return handOver(false); const b = e.target.closest('[data-kick]'); if (b) sure(b, () => link.act({ room: 'kick', id: b.dataset.kick }), '?'); };
  $('#chatbtn').onclick = () => openChat(!chatOpen());
  $('#sidebtn').onclick = e => {
    const on = !$('.room').classList.contains('folded');
    try { localStorage.setItem(FOLD, on ? 'zu' : 'auf'); } catch { /* privates Fenster */ }
    fold(on);
    if (e.detail) e.currentTarget.blur(); // sonst klappt die Leertaste im Spiel die Spalte um
  };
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
// ---- Leitung übergeben ----
const heirs = () => state.players.filter(p => p.id !== state.host && !p.bot && p.online);
function handOver(leaving) {
  const d = document.createElement('dialog');
  d.className = 'sheet give';
  d.setAttribute('aria-labelledby', 'give-title');
  let to = heirs()[0]?.id;
  const running = !!state.game;
  put(d, html`<h2 id="give-title">Wer soll die Gruppe leiten?</h2>
    <p>${running ? 'Das Spiel macht eine kurze Pause und geht dann mit allen Punkten weiter.' : 'Raum, Punkte und Einstellungen bleiben, der Link auch.'}</p>
    <div class="give-list" role="group" aria-label="Neue Leitung">${heirs().map(p => html`<button type="button" data-to="${p.id}">${figure(p.fig)}<b>${p.name}</b></button>`)}</div>
    <div class="give-do"><button type="button" class="btn big" data-do="${leaving ? 'go' : 'stay'}">${leaving ? 'Übergeben und gehen' : 'Übergeben und bleiben'}</button>
      <button type="button" class="btn quiet" data-do="${leaving ? 'stay' : 'go'}">${leaving ? 'Übergeben und bleiben' : 'Übergeben und gehen'}</button>
      ${leaving && html`<button type="button" class="btn quiet" data-do="end">Raum für alle schließen</button>`}
      <button type="button" class="btn quiet" data-do="no">Abbrechen</button></div>`);
  const mark = () => d.querySelectorAll('[data-to]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.to === to)));
  d.onclick = e => {
    const b = e.target.closest('button');
    if (e.target === d) return d.close();
    if (b?.dataset.to) { to = b.dataset.to; mark(); }
    const what = b?.dataset.do;
    if (!what) return;
    if (what === 'end') return sure(b, () => { d.close(); leave(); });
    d.close();
    if (what === 'no') return;
    if (!heirs().some(p => p.id === to)) return toast('Der Spieler ist gerade nicht verbunden.');
    link.act({ room: 'give', id: to, stay: what === 'stay', token: store.token });
  };
  d.onclose = () => d.remove();
  mark();
  document.exitPointerLock?.();
  document.body.append(d);
  d.showModal();
}
// ---- Pause ----
function hold(on) {
  link.act({ me: 'pause', on });
  if (!on) view?.resume?.();
}
let soon = 0, broke = ''; // wann es weitergeht, und was gerade auf dem Pausenblatt steht
function drawBreak(s, me) {
  const p = s.game?.paused, box = $('#break'), b = $('#pause'), was = !box.hidden;
  b.hidden = !s.game || !!me?.watch;
  b.classList.toggle('on', !!p);
  b.disabled = !!p && !p.mine && !p.soon;
  box.hidden = !p;
  for (const q of ['#stage', '#panel']) $(q).inert = !!p;
  soon = p?.soon ? performance.now() + p.soon : 0;
  const now = p ? JSON.stringify([p.name, p.mine, p.move, !!p.soon]) : '';
  if (now === broke && was === !!p) return;
  broke = now;
  if (!p) return put(box, '');
  if (!was) document.exitPointerLock?.(); // 3D-Spiele halten sonst die Maus fest
  put(box, p.soon ? html`<h2>Gleich geht es weiter</h2><b class="break-num">${Math.ceil(p.soon / 1000)}</b>`
    : p.move ? html`<h2>Neue Leitung</h2><p>${p.name} übernimmt die Gruppe. Gleich geht es weiter.</p>`
    : html`<h2>Pause</h2><p>${p.name} hat das Spiel angehalten.</p>
      ${p.mine ? html`<button type="button" class="btn big">Weiterspielen</button>` : html`<p>Weiter geht es, wenn ${p.name === p.leader ? p.leader : `${p.name} oder ${p.leader}`} auf „Weiterspielen“ drückt.</p>`}`);
}
// ---- Chat ----
// Am großen Bildschirm immer sichtbar, am Handy ein Fenster hinter dem Knopf „Chat“
const narrow = matchMedia('(max-width:900px)');
const chatOpen = () => !narrow.matches ? !$('.room.fold.folded') : !!$('#chat')?.classList.contains('open');
narrow.addEventListener('change', () => drawChat(true));
// Spiele mit fold: Spieler und Chat links lassen sich ganz einklappen
const FOLD = 'kellerkinder-spalte';
function fold(on) {
  const b = $('#sidebtn');
  $('.room').classList.toggle('folded', on);
  b.setAttribute('aria-expanded', String(!on));
  b.title = on ? 'Spieler und Chat zeigen' : 'Spieler und Chat einklappen';
  b.setAttribute('aria-label', b.title);
  drawChat(true);
}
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
  for (const badge of document.querySelectorAll('#chatbtn i,#sidebtn i')) {
    badge.hidden = !unread;
    badge.textContent = unread > 9 ? '9+' : unread;
    badge.setAttribute('aria-label', `${unread} neue Nachrichten`);
  }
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
// Was in der Discord-Einladung steht. Testspieler zählen nicht als Mitspieler.
function invite() {
  // Vor den Türen ist zwar schon ein Spiel vorgemerkt, aber noch keins ausgesucht
  const s = state, def = s.game || s.podium ? GAMES.find(g => g.id === (s.game?.id ?? s.picked)) : inGroup(s.door).find(g => g.id === s.picked);
  const mode = def?.settings.find(f => f.key === 'mode' || f.key === 'modus');
  return {
    player: s.players.find(p => p.id === s.you)?.name ?? store.name, game: def?.name, code: s.code, url: roomUrl(s.code),
    count: s.players.filter(p => p.online && !p.bot).length, max: MAX_PLAYERS, mode: mode && chosen(mode, s.settings[mode.key]), live: !!s.game,
  };
}
const rnd = (a, b) => a + Math.random() * (b - a);
// Emojis steigen über den Bildschirm: eigene vom Knopf aus, fremde vom Mitspieler aus
function fly(from, emoji) {
  if (document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  let sky = $('#fly');
  if (!sky) {
    sky = document.createElement('div');
    sky.id = 'fly';
    sky.setAttribute('aria-hidden', 'true');
    document.body.append(sky);
  }
  const b = from.getBoundingClientRect(), x = b.left + b.width / 2, y = Math.min(b.top + b.height / 2, innerHeight - 30);
  const many = $('.room.ingame') ? 2 : 7; // im Spiel sparsam, damit nichts verdeckt wird
  for (let i = 0; i < many && sky.childElementCount < 60; i++) {
    const p = document.createElement('span'), size = i ? rnd(22, 40) : 58, side = rnd(-14, 14);
    const dx = (i ? rnd(0.02, 0.62) : 0.24) * innerWidth * (x > innerWidth * 0.6 ? -1 : 1), up = y + 80;
    p.textContent = emoji;
    p.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;font-size:${size}px`;
    sky.append(p);
    const at = (k, s, o) => ({ transform: `translate(${dx * k ** 0.7 + Math.sin(k * 9 + i) * 16}px,${-up * k}px) rotate(${side * Math.sin(k * 7 + i)}deg) scale(${s})`, opacity: o });
    p.animate([at(0, 0.3, 0), at(0.08, 1.15, 1), at(0.3, 1, 1), at(0.55, 1, 1), at(0.8, 0.95, 0.8), at(1, 0.8, 0)],
      { duration: rnd(2400, 3600), delay: i * 70, easing: 'cubic-bezier(.3,.3,.6,1)', fill: 'both' }).onfinish = () => p.remove();
  }
}
function react({ id, r }) {
  const el = rows.get(id)?.el;
  if (!el || !REACTIONS[r]) return;
  fly(id === state?.you && $(`.reacts [data-r="${r}"]`) || (el.offsetParent ? el : $('#sidebtn')), REACTIONS[r][0]);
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
// Spiele mit fit füllen genau ein Fenster: Uhr wandert in die Kopfzeile, Reaktionen über das Spielfeld
function fitted(on, folds) {
  const room = $('.room');
  if (room.classList.contains('fold') !== !!folds) {
    room.classList.toggle('fold', !!folds);
    $('#sidebtn').hidden = !folds;
    let was = null;
    try { was = localStorage.getItem(FOLD); } catch { /* privates Fenster */ }
    fold(folds && (folds === 'zu' || (was ? was === 'zu' : innerWidth < 1200 || innerHeight < 620))); // wenig Platz: erst einmal zu
  }
  if (room.classList.contains('fit') === on) return;
  room.classList.toggle('fit', on);
  const clock = $('.clock'), reacts = $('.reacts');
  if (on) { $('#hudbar').append(clock); if (!folds) $('#stage').before(reacts); } else { $('#stage').before(clock); $('#panel').before(reacts); }
}
function drawPlayers(s, isHost, playing) {
  const game = s.game && GAMES.find(g => g.id === s.game.id), marks = game?.marks?.(s.game.view);
  const box = $('#players');
  const list = playing ? [...s.players].sort((a, b) => !!a.watch - !!b.watch || b.score - a.score) : s.players;
  for (const [id, r] of rows) if (!list.some(p => p.id === id)) { r.el.remove(); rows.delete(id); }
  list.forEach((p, i) => {
    let r = rows.get(p.id);
    if (!r) {
      const el = document.createElement('li');
      el.dataset.pid = p.id; // Anker für Spiele, die etwas an der Zeile zeigen
      put(el, html`<div class="pbody"></div>`);
      rows.set(p.id, r = { el, s: '' });
    }
    const status = !p.online ? 'getrennt' : p.watch ? 'schaut zu' : playing ? `${p.score} ${game?.unit ?? (p.score === 1 ? 'Punkt' : 'Punkte')}` : p.id === s.host ? 'Gastgeber' : p.bot ? 'Testspieler' : 'dabei';
    const mark = marks?.[p.id] ?? (!playing && s.chosen && p.ready && !p.watch ? ['bereit', ''] : null);
    const markup = html`${figure(p.fig, { crown: !!p.crown })}<div><b title="${p.name}">${p.name}</b><small>${status}${p.wins && !playing ? `, ${p.wins} ${p.wins === 1 ? 'Sieg' : 'Siege'}` : ''}</small></div>${mark && html`<span class="marks"><span class="mark ${mark[1]}">${mark[0]}</span>${mark[2] && html`<span class="mark streak">${mark[2]}</span>`}</span>`}
      ${isHost && p.id !== s.host && html`<button class="kick" data-kick="${p.id}" aria-label="${p.name} entfernen">×</button>`}${isHost && p.id === s.host && heirs().length > 0 && html`<button type="button" class="kick give-btn" data-give aria-label="Leitung übergeben" title="Leitung übergeben"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h14l-4-4M20 16H6l4 4"/></svg></button>`}`;
    r.el.className = `player ${p.online ? '' : 'off'} ${p.watch ? 'watch' : ''} ${p.id === s.you ? 'you' : ''} ${mark?.[1].includes('turn') ? 'turn' : ''}`;
    if (markup.s !== r.s) { r.s = markup.s; put($('.pbody', r.el), markup); }
    if (box.children[i] !== r.el) box.insertBefore(r.el, box.children[i] ?? null);
  });
}

function render(s) {
  s.ranks = loadRanks();
  state = s;
  raumMelden(s);
  s.players.forEach(p => known.set(p.id, p));
  document.body.classList.remove('offline');
  if (!$('.room')) { rows.clear(); frame(); key = null; }
  const isHost = s.you === s.host, playing = !!(s.game || s.podium), me = s.players.find(p => p.id === s.you);
  $('#stopgame').hidden = !(isHost && s.game);
  $('#watching').hidden = !(s.game && me?.watch);
  $('.room').classList.toggle('ingame', !!s.game);
  $('.room main').classList.toggle('play', !!s.game);
  $('.room').classList.toggle('hushed', !!s.mute);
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
  fitted(!!def?.fit, def?.fold ?? false); // 'zu': startet immer eingeklappt
  const k = s.game ? s.game.id + s.game.view.key : s.podium ? 'podium' : 'lobby' + (isHost ? door + (door ? s.picked : '') : s.picked);
  ends = s.game && s.game.total ? performance.now() + s.game.left : 0;
  document.title = (def ? def.name : 'Raum ' + s.code) + ' | Kellerkinder';
  if (k !== key) {
    const was = document.activeElement?.dataset?.id, chatting = document.activeElement?.id === 'chati';
    key = k;
    const old = $('#stage'), stage = old.cloneNode(false); // räumt alle alten Klick-Funktionen weg
    old.replaceWith(stage);
    put($('#hud'), '');
    put($('#panel'), '');
    view = null;
    if (def) view = def.mount(stage, s.game.view, m => link?.act(m), ui);
    else if (s.podium) podium(stage, s, isHost);
    else view = lobby(stage, s, isHost);
    if (chatting) $('#chati').focus({ preventScroll: true }); // Spiele setzen den Cursor sonst in ihr eigenes Feld
    else if (was) stage.querySelector(`[data-id="${CSS.escape(was)}"]`)?.focus();
  }
  view?.update?.(s.game ? s.game.view : s);
  drawBreak(s, me);
  drawCount(s);
}
let ticked = 0;
setInterval(() => {
  const c = $('#clock');
  if (!c) return;
  const num = soon && $('.break-num');
  if (num) num.textContent = Math.max(1, Math.ceil((soon - performance.now()) / 1000));
  const still = !!state?.game?.paused; // Pause: die Uhr steht
  const left = still ? state.game.left : ends ? Math.max(0, ends - performance.now()) : 0, total = state?.game?.total || 1;
  c.parentNode.style.display = ends ? '' : 'none';
  c.style.width = Math.min(100, left / total * 100) + '%';
  c.classList.toggle('hot', left < 10000);
  const sec = Math.ceil(left / 1000);
  c.parentNode.dataset.s = sec;
  // hurry: true tickt die letzten 10 Sekunden, eine Zahl entsprechend kürzer
  const hurry = state?.game && GAMES.find(g => g.id === state.game.id)?.hurry?.(state.game.view);
  if (sec !== ticked && sec > 0 && hurry && !still && sec <= (hurry === true ? 10 : hurry)) sound.tick(sec);
  c.parentNode.classList.toggle('last', !!hurry && !still && left > 0 && left <= 5000);
  ticked = sec;
}, 200);

// ---- Bereit und Countdown ----
const iAm = s => s.players.find(p => p.id === s.you);
function roll(s) {
  const team = s.players.filter(p => !p.watch), open = team.filter(p => !p.ready);
  return { all: !open.length, text: !open.length ? 'Alle sind bereit.' : `${team.length - open.length} von ${team.length} bereit. Es ${open.length === 1 ? 'fehlt' : 'fehlen'} noch: ${open.map(p => p.name).join(', ')}` };
}
function readyButton(b, on) {
  if (b.dataset.on === String(!!on)) return;
  b.dataset.on = !!on;
  b.setAttribute('aria-pressed', String(!!on));
  put(b, on ? html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 5 5 9-11" fill="none"/></svg>Du bist bereit` : 'Bereit');
}
let launch = 0, launchSec = 0; // wann das Spiel startet, und die zuletzt gezeigte Zahl
// Hat der Gastgeber den Start erzwungen, hält ein Rückzieher nichts mehr auf
const hideBack = (box, s) => { const b = $('[data-back]', box); if (b) b.hidden = s.count.forced; };
function drawCount(s) {
  let box = $('#count');
  launch = s.count ? performance.now() + s.count.left : 0;
  if (!s.count) { box?.remove(); return; }
  if (box) { hideBack(box, s); return; }
  const def = GAMES.find(g => g.id === s.picked), host = s.you === s.host;
  document.querySelectorAll('dialog').forEach(d => d.close());
  box = document.createElement('div');
  box.id = 'count';
  box.className = `countdown b-${def.id}`;
  put(box, html`<div>${art(def)}<h2>${def.name}</h2><p>Gleich geht es los</p><b class="count-num" role="timer"></b>${host ? html`<button type="button" class="btn quiet">Abbrechen</button>` : iAm(s)?.watch ? '' : html`<button type="button" class="btn quiet" data-back>Doch nicht bereit</button>`}</div>`);
  const b = $('button', box);
  if (b) b.onclick = () => link.act(host ? { room: 'halt' } : { me: 'ready', on: false });
  launchSec = 0;
  hideBack(box, s);
  $('.room').append(box);
  tickCount();
}
function tickCount() {
  const num = launch && $('.count-num');
  if (!num) return;
  const sec = Math.max(1, Math.ceil((launch - performance.now()) / 1000));
  if (sec === launchSec) return;
  launchSec = sec;
  num.textContent = sec;
  num.classList.remove('beat');
  void num.offsetWidth; // Zahl springt bei jeder Sekunde neu
  num.classList.add('beat');
  sound.tick(sec);
}
setInterval(tickCount, 100);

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

// Ablauf in drei Schritten: def.steps = [[Symbol, Titel, Text], ...]
const ICONS = {
  pinsel: 'M20 4c-5 2-9 6-11 9l3 3c3-2 7-7 8-12ZM8 14c-3 0-3 3-5 5 4 1.500 8 0 7.500-3',
  stift: 'm4 20 1-5L16 4l4 4L9 19ZM14 6l4 4',
  rede: 'M4 5h16v11h-9l-5 4v-4H4ZM8 9h8M8 12.500h5',
  stern: 'm12 3 2.700 5.800 6.300.800-4.600 4.300 1.200 6.200-5.600-3.100-5.600 3.100 1.200-6.200L3 9.600l6.300-.800Z',
  lupe: 'M10.500 4a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13ZM15.500 15.500 20.500 20.500',
  uhr: 'M12 4a8.500 8.500 0 1 1 0 17 8.500 8.500 0 0 1 0-17ZM12 8v4.500l3 2M9.500 1.500h5',
  wahl: 'M4 12v8h16v-8M4 12l3-3M20 12l-3-3M8 13V3h8v10M2.500 13h19M10 7.500l1.500 1.500 2.500-3',
  frage: 'M8 9a4 4 0 1 1 6 3.500c-1.500.800-2 1.500-2 3M12 19.500v.100',
  blitz: 'M13 2 5 13.500h6L10 22l9-12.500h-6.500Z',
  flamme: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2.500 1.500-4 2.500-5 .200 2 1 3 2 3.500C10.500 9 10.500 6 12 3Z',
  sog: 'M12 12a2 2 0 1 1 2 2c-3 0-5-2-5-4.500S11 5 14 5s6.500 2.500 6.500 6.500S17 20 12.500 20 4 16.500 4 12',
  hoch: 'M12 20V5M5.500 11.500 12 5l6.500 6.500',
  krone: 'm4 18-1-11 5.500 4L12 4l3.500 7L21 7l-1 11Z',
};
const about = def => html`<div><h2>${def.name}</h2><p>${def.how}</p></div>
  <ol class="steps" aria-label="So läuft es ab">${def.steps.map(([icon, t, d]) => html`<li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[icon]}"/></svg><div><b>${t}</b><small>${d}</small></div></li>`)}</ol>`;
// Einstellungen in zwei Spalten; Breites und was allein übrig bliebe, bekommt eine ganze Zeile
function options(def, s) {
  const big = f => f.text || f.multi || f.options.length > 4;
  let open = false;
  return def.settings.map((f, i, all) => {
    const wide = big(f) || (!open && (!all[i + 1] || big(all[i + 1])));
    open = !wide && !open;
    const cls = wide ? big(f) ? 'opt wide' : 'opt wide line' : 'opt';
    // long: mehrzeilig. Der Umbruch hinter dem Tag wird vom Browser geschluckt, so bleibt ein eigener am Anfang erhalten.
    return f.text
      ? html`<label class="${cls}" for="s-${f.key}">${f.label}${f.long
        ? html`<textarea id="s-${f.key}" data-key="${f.key}" maxlength="${f.max ?? 200}" rows="3" autocomplete="off" spellcheck="false" placeholder="${f.hint ?? ''}">\n${s.settings[f.key]}</textarea>`
        : html`<input id="s-${f.key}" data-key="${f.key}" maxlength="${f.max ?? 200}" autocomplete="off" value="${s.settings[f.key]}">`}</label>`
      : html`<fieldset class="${cls}"><legend>${f.label}</legend><div class="seg">${f.options.map(([, l, pic], j) => html`<button type="button" data-key="${f.key}" data-i="${j}">${pic && html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${pic}"/></svg>`}${l}</button>`)}</div></fieldset>`;
  });
}
const lamp = () => html`<svg class="lamp" viewBox="0 0 100 74" aria-hidden="true"><rect x="41" y="0" width="18" height="24" rx="5" fill="#26393d"/><path d="M50 12v18" stroke="#3b5358" stroke-width="7" stroke-linecap="round"/><circle class="bulb" cx="50" cy="60" r="11"/><path d="M50 24c-20 0-33 14-36 34h72c-3-20-16-34-36-34Z" fill="#1c2c30"/><path d="M50 24c-20 0-33 14-36 34h9c3-17 11-29 27-34Z" fill="#fff" opacity=".13"/><path class="rim" d="M13 58h74" stroke-width="4" stroke-linecap="round"/></svg>`;
// ---- Wünsche für das nächste Spiel ----
const groupOf = g => g.group ?? 'klassiker';
const stimmen = n => n === 1 ? '1 Stimme' : `${n} Stimmen`;
const voters = (s, id) => s.players.filter(p => p.want === id).map(p => p.name);
const box = (g, pressed) => html`<button class="box b-${g.id}" data-id="${g.id}" aria-pressed="${String(pressed)}">${art(g)}<b>${g.name}</b><span class="votes" hidden></span></button>`;
// Zahl auf jeder Spielkarte und an den Türen, beim Gastgeber dazu die Liste mit Namen
// Nur der Gastgeber: Steht der Raum in der Liste „Offene Räume“?
const openButton = html`<button type="button" class="btn quiet isopen" id="isopen"><i aria-hidden="true"></i><span></span></button>`;
const flipOpen = () => {
  link.act({ room: 'open', on: !state.isOpen });
  toast(state.isOpen ? 'Privat: Rein kommt man nur mit Code oder Link.' : 'Offen: Handys sehen euren Raum in der Liste „Offene Räume“.');
};
function showOpen(el, s) {
  const b = $('#isopen', el);
  b.classList.toggle('on', s.isOpen);
  b.setAttribute('aria-pressed', String(s.isOpen));
  b.title = s.isOpen ? 'Jeder auf der Seite kann euren Raum am Handy sehen und beitreten. Antippen macht ihn privat.' : 'Nur mit Code oder Link. Antippen öffnet den Raum für alle.';
  $('span', b).textContent = s.isOpen ? 'Raum offen' : 'Raum privat';
}
function showVotes(el, s) {
  el.querySelectorAll('.box[data-id]').forEach(b => {
    const who = voters(s, b.dataset.id), v = $('.votes', b);
    v.hidden = !who.length;
    v.textContent = who.length;
    b.title = who.length ? `${stimmen(who.length)}: ${who.join(', ')}` : '';
    b.setAttribute('aria-label', $('b', b).textContent + (who.length ? `, ${b.title}` : ''));
  });
  const bar = $('.wishes', el);
  if (!bar) return;
  const list = GAMES.map(g => [g, voters(s, g.id)]).filter(([, w]) => w.length).sort((a, b) => b[1].length - a[1].length);
  const guests = s.players.some(p => p.id !== s.host);
  bar.hidden = !guests;
  const markup = html`<b>Gewünscht</b>${list.length ? list.map(([g, w]) => html`<button type="button" class="wish b-${g.id}" data-wish="${g.id}" title="${g.name} öffnen, gewünscht von ${w.join(', ')}"><i>${w.length}</i><span>${g.name}<small>${w.join(', ')}</small></span></button>`)
    : html`<span class="muted">Noch hat niemand abgestimmt.</span>`}`;
  if (bar.dataset.s !== markup.s) { bar.dataset.s = markup.s; put(bar, markup); }
}
const wishes = () => html`<div class="wishes" role="group" aria-label="Was sich die anderen wünschen" hidden></div>`;
let knocked = 0;
function lobby(el, s, isHost) {
  if (!isHost) return guestLobby(el, s);
  const go = d => { door = d; link.act({ room: 'door', id: d }); render(state); $('#stage h2')?.focus(); };
  // Ein Wunsch in der Liste führt direkt zum Spiel
  const follow = e => {
    const g = GAMES.find(x => x.id === e.target.closest('[data-wish]')?.dataset.wish);
    if (!g) return false;
    link.act({ room: 'pick', id: g.id });
    if (door !== groupOf(g)) go(groupOf(g));
    return true;
  };
  if (!door) {
    put(el, html`<div class="lobby"><div class="lobby-head"><h2 tabindex="-1">Welche Tür nehmen wir?</h2>${openButton}<button class="btn quiet" id="myfig">Figur ändern</button>${installKnopf('btn quiet')}</div>${wishes()}
      <div class="doors"><div class="cellar" aria-hidden="true"><i class="wall"></i><i class="floor"></i></div>${DOORS.map(([id, name]) => { const n = inGroup(id).length; return html`<button class="door ${id === 'selfmade' ? 'self' : ''} ${n ? '' : 'locked'}" data-door="${id}" aria-disabled="${String(!n)}"><i class="glow"></i><i class="pool"></i>${lamp()}${part('tuer-rahmen', 'frame')}${part(id === 'selfmade' ? 'tuer-gruen' : 'tuer-holz', 'leaf')}
        <span class="plate"><b>${name}</b><small>${n ? n === 1 ? '1 Spiel' : `${n} Spiele` : 'Kommt später'}</small></span>${!n && html`${part('kette', 'chains')}${part('schloss', 'chains padlock')}`}</button>`; })}</div></div>`);
    $('#myfig', el).onclick = editMe;
    el.querySelectorAll('.door').forEach(b => {
      b.onpointerenter = e => {
        if (e.pointerType !== 'mouse' || performance.now() - knocked < 250 || $('.door.open', el)) return;
        knocked = performance.now();
        sound.knock();
      };
      b.onclick = () => {
        if ($('.door.open', el)) return;
        if (b.classList.contains('locked')) {
          b.classList.remove('rattle');
          void b.offsetWidth; // Rütteln von vorn beginnen
          b.classList.add('rattle');
          sound.no();
          return toast('Abgeschlossen! Eure eigenen Spiele kommen später.');
        }
        b.classList.add('open');
        sound.creak();
        setTimeout(() => { if (b.isConnected) go(b.dataset.door); }, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 340);
      };
    });
    $('.wishes', el).onclick = follow;
    $('#isopen', el).onclick = flipOpen;
    return { update: s => { showVotes(el, s); showOpen(el, s); } };
  }
  const games = inGroup(door), def = games.find(g => g.id === s.picked);
  const head = html`<div class="lobby-head"><button class="btn quiet" id="back">Zu den Türen</button><h2 tabindex="-1">${DOORS.find(d => d[0] === door)[1]}</h2>${openButton}<button class="btn quiet" id="myfig">Figur ändern</button>${installKnopf('btn quiet')}</div>`;
  put(el, html`<div class="lobby">${head}${wishes()}
      <div class="picks">${games.map(g => box(g, g === def))}</div>
      ${def ? html`<section class="rules b-${def.id} ${def.settings.length < 2 ? 'single' : ''}"><div class="about">${about(def)}
        <div class="launch"><button class="play" id="go"></button><div><p id="need" role="status"></p><button class="btn quiet" id="force">Start erzwingen</button><button class="btn quiet" id="bots"></button></div></div></div>
      <div class="opts">${options(def, s)}</div></section>` : html`<p>Such dir ein Spiel aus.</p>`}</div>`);
  $('#back', el).onclick = () => go(null);
  $('#isopen', el).onclick = flipOpen;
  $('#myfig', el).onclick = editMe;
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b || follow(e)) return;
    if (b.dataset.id) {
      if (b.dataset.id !== state.picked) sound.swish();
      link.act({ room: 'pick', id: b.dataset.id });
    }
    if (b.dataset.i) {
      const f = def.settings.find(x => x.key === b.dataset.key), v = f.options[b.dataset.i][0], now = state.settings[f.key];
      if (!f.multi) return link.act({ room: 'set', key: f.key, value: v });
      const next = now.includes(v) ? now.filter(x => x !== v) : [...now, v];
      if (next.length) link.act({ room: 'set', key: f.key, value: next });
      else toast('Mindestens eins muss an bleiben.');
    }
    if (b.id === 'bots') link.act({ room: 'bots' });
    if (b.id === 'go') link.act({ me: 'ready', on: !iAm(state).ready });
    if (b.id === 'force') link.act({ room: 'force' });
  };
  if (!def) return { update: s => { showVotes(el, s); showOpen(el, s); } };
  el.oninput = e => { if (e.target.dataset.key) link.act({ room: 'set', key: e.target.dataset.key, value: e.target.value }); };
  return {
    update(s) {
      showVotes(el, s);
      showOpen(el, s);
      el.querySelectorAll('[data-i]').forEach(b => {
        const f = def.settings.find(x => x.key === b.dataset.key), v = f.options[b.dataset.i][0], now = s.settings[f.key];
        b.setAttribute('aria-pressed', String(f.multi ? now.includes(v) : now === v));
      });
      const lack = lacking(def, s);
      const r = roll(s), lone = !s.players.some(p => p.id !== s.host && !p.bot);
      readyButton($('#go', el), iAm(s).ready);
      $('#go', el).disabled = !!lack;
      $('#force', el).hidden = !!lack || lone || r.all;
      $('#bots', el).textContent = s.players.some(p => p.bot) ? 'Testspieler entfernen' : 'Testspieler dazuholen';
      $('#need', el).textContent = lack ? lack + ' Schick den Link in euren Discord-Chat!' : lone ? 'Drück auf „Bereit“, dann geht es los.' : r.text;
    },
  };
}

function guestLobby(el, s) {
  const def = GAMES.find(g => g.id === s.picked) ?? GAMES[0];
  put(el, html`<div class="lobby"><div class="lobby-head"><h2>Was wollt ihr spielen?</h2><button class="btn quiet" id="myfig">Figur ändern</button>${installKnopf('btn quiet')}<button class="btn quiet" id="watch"></button></div>
    <section class="getready b-${def.id}" hidden>${art(def)}<div><h3>${def.name} ist ausgesucht</h3><p role="status"></p></div><button type="button" class="play" id="ready"></button></section>
    <p>Tippe auf dein Wunschspiel. Der Gastgeber sieht eure Stimmen und sucht dann aus.</p>
    <div class="picks vote">${GAMES.map(g => box(g, false))}</div>
    <h3 id="now"></h3>
    <div class="guest"><div class="box b-${def.id}">${art(def)}<b>${def.name}</b></div>
      <section class="rules b-${def.id}"><div class="about">${about(def)}</div><dl class="facts"></dl></section></div>
    <p id="need" role="status"></p></div>`);
  $('#myfig', el).onclick = editMe;
  $('#watch', el).onclick = () => link.act({ me: 'watch', on: !state.players.find(p => p.id === state.you)?.watch });
  $('#ready', el).onclick = () => link.act({ me: 'ready', on: !iAm(state).ready });
  $('.vote', el).onclick = e => {
    const id = e.target.closest('[data-id]')?.dataset.id;
    if (!id) return;
    sound.swish();
    link.act({ me: 'want', id: state.players.find(p => p.id === state.you)?.want === id ? null : id }); // noch einmal tippen nimmt die Stimme zurück
  };
  return {
    update(s) {
      showVotes(el, s);
      const mine = iAm(s)?.want;
      $('.getready', el).hidden = !s.chosen || !!iAm(s)?.watch;
      $('.getready p', el).textContent = roll(s).text;
      readyButton($('#ready', el), iAm(s)?.ready);
      $('#now', el).textContent = s.chosen ? 'So geht das Spiel' : 'Zuletzt vorgemerkt';
      el.querySelectorAll('.vote .box').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === mine)));
      put($('.facts', el), html`${def.settings.map(f => html`<dt>${f.label}</dt><dd>${chosen(f, s.settings[f.key])}</dd>`)}`);
      const watch = !!s.players.find(p => p.id === s.you)?.watch;
      $('#watch', el).textContent = watch ? 'Mitspielen' : 'Nur zuschauen';
      $('#need', el).textContent = lacking(def, s) || (watch ? 'Du schaust beim nächsten Spiel zu.' : (s.chosen ? '' : 'Der Gastgeber sucht noch ein Spiel aus.'));
    },
  };
}

// ---- Siegerehrung ----
function podium(el, s, isHost) {
  const { name, list, coop } = s.podium, won = list[0]?.score > 0;
  const place = p => 1 + list.filter(q => q.score > p.score).length; // gleiche Punkte, gleicher Platz
  const colors = ['--lamp', '--sofa', '--text', '--blue', '--rose'];
  put(el, html`<div class="end"><p>${name}</p><h2>${!won ? 'Diesmal gewinnt niemand' : list[1]?.score === list[0].score ? 'Gleichstand an der Spitze!' : coop ? `${list[0].name} war am fleißigsten!` : `${list[0].name} gewinnt!`}</h2>
    <div class="podium">${list.slice(0, 3).map((p, i) => html`<div class="step r${i}"><b>${p.name}</b>${figure(p.fig, { crown: !!p.crown, cls: won && !i ? 'hop' : '' })}<div>${place(p)}.<small>${p.score} Punkte</small></div></div>`)}</div>
    ${list.length > 3 && html`<ul class="others">${list.slice(3).map(p => html`<li>${place(p)}. ${p.name}: ${p.score}</li>`)}</ul>`}
    ${isHost ? html`<div class="row"><button class="btn big" id="again">Nochmal</button><button class="btn quiet" id="lobby">Anderes Spiel</button></div>` : html`<p>Der Gastgeber entscheidet, wie es weitergeht.</p>`}
    ${won && html`<div class="confetti" aria-hidden="true">${Array.from({ length: 70 }, (_, i) => html`<i style="left:${rnd(0, 100).toFixed(1)}%;background:var(${colors[i % 5]});--x:${rnd(-90, 90).toFixed()}px;--t:${rnd(-900, 900).toFixed()}deg;animation-duration:${rnd(2.4, 5).toFixed(2)}s;animation-delay:${rnd(0, 1.6).toFixed(2)}s"></i>`)}</div>`}</div>`);
  if (isHost) {
    $('#again', el).onclick = () => { link.act({ room: 'lobby', again: true }); };
    $('#lobby', el).onclick = () => link.act({ room: 'lobby' });
  }
}

// ---- Rangliste ----
const num = n => n.toLocaleString('de-DE');
const time = sec => { const m = Math.round(sec / 60); return m < 1 ? 'unter 1 Min.' : m < 60 ? `${m} Min.` : `${num(Math.floor(m / 60))} Std. ${m % 60} Min.`; };
const LISTS = [['sec', 'Meiste Spielzeit', time], ['pts', 'Meiste Punkte', num], ['lost', 'Meiste Niederlagen', num]];
function showRanks() {
  const d = document.createElement('dialog');
  let field = 'sec', game = null; // null: alle Spiele zusammen
  d.className = 'sheet ranks';
  d.setAttribute('aria-labelledby', 'rk-title');
  put(d, html`<div class="ranks-top"><h2 id="rk-title">Rangliste</h2><button class="btn quiet" id="rk-close">Schließen</button></div>
    <div class="rank-games" role="group" aria-label="Für welches Spiel?"><button type="button" data-g="">Alle Spiele</button>${GAMES.map(g => html`<button type="button" class="b-${g.id}" data-g="${g.id}">${art(g)}${g.name}</button>`)}</div>
    <div class="tabs" role="group" aria-label="Wonach sortieren?">${LISTS.map(([f, l]) => html`<button data-f="${f}">${l}</button>`)}</div>
    <div class="ranks-in"><div id="rk-list"></div><section id="rk-badges"></section></div>
    <p class="muted">„Alle Spiele“ kommt aus dem Netz. Die Listen je Spiel gleichen sich ab, wenn ihr zusammen in einem Raum seid.</p>`);
  const draw = () => {
    const ranks = loadRanks(), mine = badges(ranks[myId()]), list = top(ranks, field, 10, game), fmt = LISTS.find(l => l[0] === field)[2];
    d.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === field)));
    d.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.g === (game ?? ''))));
    put($('#rk-list', d), list.length ? html`<ol>${list.map((e, i) => html`<li class="${e.pub === myId() ? 'me' : ''}"><i>${i + 1}</i>${figure(e.fig)}<b>${e.name}</b><span>${fmt(e[field])}</span></li>`)}</ol>`
      : html`<div class="none">${figure(store.fig ?? { c: 1, f: 1, h: 3 })}<h3>Noch steht hier niemand</h3><p>${game ? `${GAMES.find(g => g.id === game).name}: Spielt eine Runde zusammen, dann füllt sich die Liste. Frühere Spiele stehen nur unter „Alle Spiele“.` : field === 'lost' ? 'Sobald jemand verliert, landet er hier.' : 'Spielt eine Runde zusammen, dann füllt sich die Liste.'}</p></div>`);
    put($('#rk-badges', d), html`<h3>Deine Abzeichen (${mine.filter(b => b.got).length} von ${mine.length})</h3><ul class="badges">${mine.map(b => html`<li class="${b.got ? 'got' : ''}">${medal(b.got)}<div><b>${b.name}${b.got ? html`<span class="sr"> (geschafft)</span>` : ''}</b>${b.desc}</div></li>`)}</ul>`);
  };
  $('.tabs', d).onclick = e => { const b = e.target.closest('[data-f]'); if (b) { field = b.dataset.f; draw(); } };
  $('.rank-games', d).onclick = e => { const b = e.target.closest('[data-g]'); if (b) { game = b.dataset.g || null; draw(); } };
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
