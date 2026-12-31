// Keller-Claim: Start-Overlay, Anzeige im Spiel, Game-Over-Karte und Ergebnis. Aussehen: css/games/claim.css
import { html, put, $ } from '../util.js';
import { R } from './basis.js';
import { SKINS, look, muster, kopf, spurStil } from './skins.js';

const MODI = [['endlos', 'Endlos'], ['showdown', '2-Minuten-Showdown']];

// Nur anfassen, was sich wirklich geändert hat
const txt = (el, v) => { if (el._t !== v) el.textContent = el._t = v; };
const show = (el, on) => { if (el.hidden === !!on) el.hidden = !on; };
const attr = (el, name, v) => { if (el.getAttribute(name) !== String(v)) el.setAttribute(name, v); };
const cls = (el, name, on) => { if (el.classList.contains(name) !== !!on) el.classList.toggle(name, !!on); };
const prozent = v => `${(v || 0).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const uhr = ms => { const s = Math.ceil(Math.max(0, ms) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const tippt = el => el?.matches?.('input,textarea,select,[contenteditable]:not([contenteditable=false])');
const farbe = f => look(f.skin, f.variante).farbe;
const grund = ({ grund: g, von }) => g === 'selbst' ? 'Du bist in deine eigene Spur gelaufen'
  : g === 'kopf' ? `Zusammenstoß mit ${von || 'einem Gegner'}`
  : g === 'kessel' ? `${von || 'Ein Gegner'} hat dir alles weggenommen`
  : `${von || 'Ein Gegner'} hat deine Spur gekappt`;

// ---- Vorschau: ein Stück Arena mit Fläche, Spur und Figur ----
function scharf(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(2, devicePixelRatio || 1);
  if (!w || !h) return null;
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
  const c = canvas.getContext('2d');
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, w, h);
  return { c, w, h };
}
// Schleife aus der Fläche heraus und zurück, k von 0 bis 1
const bahn = k => [-3 + 9.5 * Math.sin(Math.PI * k) + 1.5 * Math.sin(2 * Math.PI * k), -3.6 * Math.cos(Math.PI * k) + .4];
const FLAECHE = new Path2D();
for (let i = 0; i <= 40; i++) {
  const a = i / 40 * Math.PI * 2, r = 5.4 + .5 * Math.sin(a * 3 + 1) + .3 * Math.sin(a * 5);
  FLAECHE[i ? 'lineTo' : 'moveTo'](-5 + r * Math.cos(a) * 1.05, r * Math.sin(a));
}
FLAECHE.closePath();

function szene(canvas, skin, zeit) {
  const s = scharf(canvas);
  if (!s) return;
  const { c, w, h } = s, k = Math.min(h / 14, w / 19), farben = look(skin, 0), spur = spurStil(skin, 0);
  c.translate(w / 2, h / 2);
  c.scale(k, k);
  c.strokeStyle = '#ffffff12';
  c.lineWidth = 1 / k;
  c.beginPath();
  for (let x = -30; x <= 30; x += 3) { c.moveTo(x, -12); c.lineTo(x, 12); }
  for (let y = -12; y <= 12; y += 3) { c.moveTo(-30, y); c.lineTo(30, y); }
  c.stroke();
  // Fläche wie eine dicke Platte
  c.translate(0, .8); c.fillStyle = '#0006'; c.fill(FLAECHE);
  c.translate(0, -.25); c.fillStyle = farben.dunkel; c.fill(FLAECHE);
  c.translate(0, -.55); c.fillStyle = muster(c, skin, 0) || farben.farbe; c.fill(FLAECHE);
  c.strokeStyle = farben.hell; c.lineWidth = .28; c.stroke(FLAECHE);
  const lauf = (zeit * .28) % 1.18, bis = Math.min(1, lauf);
  const [x, y] = bahn(bis), [vx, vy] = bahn(Math.max(0, bis - .01)), [nx, ny] = bahn(Math.min(1, bis + .01));
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(...bahn(0));
  for (let t = .03; t < bis; t += .03) c.lineTo(...bahn(t));
  c.lineTo(x, y);
  // Nach der Rückkehr verblasst die Spur
  c.globalAlpha = Math.max(0, 1 - Math.max(0, lauf - 1) / .18);
  c.strokeStyle = spur.rand; c.lineWidth = R.spur + .35; c.stroke();
  c.strokeStyle = spur.farbe; c.lineWidth = R.spur; c.stroke();
  if (spur.muster) { c.strokeStyle = spur.muster; c.stroke(); }
  c.globalAlpha = 1;
  kopf(c, skin, 0, { x, y, w: Math.atan2(ny - vy, nx - vx), r: R.kopf * 1.6, zeit });
}
function bildchen(canvas, skin) {
  const s = scharf(canvas);
  if (!s) return false;
  const { c, w, h } = s;
  c.translate(w / 2, h / 2);
  c.scale(w / 3.4, w / 3.4);
  kopf(c, skin, 0, { x: 0, y: 0, w: Math.PI / 2, r: R.kopf, zeit: 0, blinzeln: 0 });
  return true;
}

export function createHud(app, ui) {
  const { game, bus, root } = app, hud = app.hudRoot, speicher = app.speicher;
  const touch = matchMedia('(pointer:coarse)').matches;
  hud.classList.toggle('claim-ruhig', !!app.calm);
  const pfeil = d => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  put(hud, html`
    <div class="claim-oben" hidden>
      <section class="claim-glas claim-stand" aria-label="Dein Stand">
        <b class="claim-anteil"></b>
        <p><span>Kills <b></b></span><span>Rekord <b></b></span></p>
      </section>
      <p class="claim-glas claim-uhr" role="timer" aria-label="Restzeit" hidden></p>
      <section class="claim-glas claim-top" aria-label="Rangliste">
        <ol>${[0, 1, 2, 3, 4, 5].map(() => html`<li hidden><i></i><em></em><span></span><b></b></li>`)}</ol>
      </section>
    </div>
    <ul class="claim-meldungen" aria-live="polite"></ul>
    <p class="claim-glas claim-zu" hidden>Du schaust zu. In der nächsten Runde spielst du mit.</p>
    <div class="claim-menue" hidden>
      <div class="claim-glas claim-klapp" id="claim-klapp" hidden><button type="button" class="claim-neu">Neue Runde</button><button type="button" class="claim-ehrung">Siegerehrung</button></div>
      <button type="button" class="claim-glas claim-knopf" aria-label="Runde verwalten" aria-expanded="false" aria-controls="claim-klapp">${pfeil('M4 7h16M4 12h16M4 17h16')}</button>
    </div>

    <div class="claim-schirm claim-start" hidden>
      <section class="claim-glas claim-fenster" aria-labelledby="claim-titel">
        <div class="claim-links">
          <div class="claim-schau">
            <canvas aria-hidden="true"></canvas>
            <button type="button" class="claim-pfeil" aria-label="Voriger Skin">${pfeil('M15 5l-7 7 7 7')}</button>
            <button type="button" class="claim-pfeil" aria-label="Nächster Skin">${pfeil('M9 5l7 7-7 7')}</button>
            <span class="claim-schloss" hidden>${pfeil('M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3')}</span>
          </div>
          <p class="claim-skin" aria-live="polite"><b></b><span></span></p>
          <div class="claim-wahl" role="group" aria-label="Alle Skins">${SKINS.map((s, i) => html`<button type="button" data-i="${i}"><canvas aria-hidden="true"></canvas>${pfeil('M7 11h10v8H7zM9 11V9a3 3 0 0 1 6 0v2')}</button>`)}</div>
        </div>
        <div class="claim-rechts">
          <div class="claim-titel"><h2 id="claim-titel">Keller-Claim</h2><p>Zieh eine Spur, komm zurück und die Fläche ist deine.</p></div>
          <label class="claim-name"><span>Dein Name</span><input type="text" maxlength="16" autocomplete="off" spellcheck="false" enterkeyhint="done"></label>
          <div class="claim-modus" role="group" aria-label="Modus" hidden>${MODI.map(([m, name]) => html`<button type="button" data-m="${m}">${name}</button>`)}</div>
          <p class="claim-gast" hidden>Modus: <b></b></p>
          <button type="button" class="btn big claim-los">SPIELEN</button>
          <p class="claim-hilfe">${touch ? 'Zieh mit dem Finger, um zu lenken.' : 'Lenken mit Maus, WASD oder Pfeiltasten. Enter startet.'} Kreuzt jemand deine Spur, bist du raus.</p>
        </div>
      </section>
    </div>

    <div class="claim-schirm claim-tot" hidden>
      <section class="claim-glas claim-fenster" role="dialog" aria-labelledby="claim-tot-titel">
        <h2 id="claim-tot-titel">Erwischt!</h2>
        <p class="claim-grund"></p>
        <dl>${['Platz', 'Fläche', 'Kills', 'Zeit'].map(n => html`<div><dt>${n}</dt><dd></dd></div>`)}</dl>
        <p class="claim-rekord" hidden>Neuer Rekord!</p>
        <p class="claim-frei" hidden><canvas aria-hidden="true"></canvas><span>Neuer Skin: <b></b></span></p>
        <div class="claim-knoepfe">
          <button type="button" class="btn claim-nochmal">Nochmal</button>
          <button type="button" class="btn quiet claim-wechseln">Skin wechseln</button>
        </div>
      </section>
    </div>

    <div class="claim-schirm claim-ende" hidden>
      <section class="claim-glas claim-fenster" role="dialog" aria-labelledby="claim-ende-titel">
        <h2 id="claim-ende-titel">Abpfiff!</h2>
        <ol></ol>
        <div class="claim-knoepfe">
          <button type="button" class="btn claim-weiter">Neue Runde</button>
          <button type="button" class="btn quiet claim-feier">Siegerehrung</button>
          <p class="claim-warte">Gleich entscheidet der Gastgeber, wie es weitergeht.</p>
        </div>
      </section>
    </div>`);

  const q = sel => $(sel, hud), all = sel => [...hud.querySelectorAll(sel)];
  const oben = q('.claim-oben'), stand = q('.claim-stand'), anteil = q('.claim-anteil'), [kills, rekord] = all('.claim-stand p b'), zeit = q('.claim-uhr');
  const zeilen = all('.claim-top li').map(li => ({ li, i: li.children[0], platz: li.children[1], name: li.children[2], wert: li.children[3], sig: '' }));
  const feed = q('.claim-meldungen'), zu = q('.claim-zu'), menue = q('.claim-menue'), klapp = q('.claim-klapp'), knopf = q('.claim-knopf');
  const start = q('.claim-start'), schau = q('.claim-schau'), buehne = q('.claim-schau canvas'), schloss = q('.claim-schloss');
  const [skinName, skinInfo] = q('.claim-skin').children, wahl = all('.claim-wahl button'), [zurueck, vor] = all('.claim-pfeil');
  const input = q('.claim-name input'), modus = q('.claim-modus'), modi = all('.claim-modus button'), gast = q('.claim-gast'), los = q('.claim-los');
  const tot = q('.claim-tot'), warum = q('.claim-grund'), werte = all('.claim-tot dd'), rek = q('.claim-rekord'), frei = q('.claim-frei'), nochmal = q('.claim-nochmal');
  const ende = q('.claim-ende'), liste = q('.claim-ende ol'), weiter = q('.claim-weiter'), feier = q('.claim-feier'), warte = q('.claim-warte');

  const offs = [], timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const listen = (el, name, fn) => { el.addEventListener(name, fn); offs.push(() => el.removeEventListener(name, fn)); };
  const on = (name, fn) => offs.push(bus.on(name, fn));
  const klick = (was, i) => bus.emit('ui:klick', { was, i });

  let blick = speicher?.skin ?? 0, zeigt = -1, uhrzeit = 0, gemalt = false, bilder = '', wait = 1;
  let totSeit = 0, lage = '', endeSig = '', neu = null, neuGemalt = -1;
  const istFrei = i => speicher?.istFrei(i) ?? !!SKINS[i].frei;
  input.value = speicher?.name ?? '';
  input.placeholder = ui?.name?.(game.me) ?? '';

  // ---- Skin-Karussell ----
  function skin(i, fokus) {
    blick = (i + SKINS.length) % SKINS.length;
    if (istFrei(blick)) speicher?.setzeSkin(blick);
    klick('skin', blick);
    if (fokus) wahl[blick].focus();
    zeigeSkin();
    gemalt = false;
  }
  function zeigeSkin() {
    const offen = istFrei(blick), mein = speicher?.skin ?? 0;
    txt(skinName, SKINS[blick].name);
    txt(skinInfo, offen ? `Skin ${blick + 1} von ${SKINS.length}` : `Gesperrt: ${SKINS[blick].bedingung}. Du spielst mit ${SKINS[mein].name}.`);
    cls(skinInfo, 'claim-gesperrt', !offen);
    show(schloss, !offen);
    cls(schau, 'claim-dunkel', !offen);
    wahl.forEach((b, i) => {
      const auf = istFrei(i);
      attr(b, 'aria-pressed', i === blick);
      attr(b, 'tabindex', i === blick ? 0 : -1);
      attr(b, 'aria-label', auf ? SKINS[i].name : `${SKINS[i].name}, gesperrt`);
      cls(b, 'claim-gesperrt', !auf);
    });
  }
  listen(zurueck, 'click', () => skin(blick - 1));
  listen(vor, 'click', () => skin(blick + 1));
  for (const b of wahl) listen(b, 'click', () => skin(+b.dataset.i));
  let wisch = null;
  listen(schau, 'pointerdown', e => { if (!e.target.closest('button')) wisch = { x: e.clientX, id: e.pointerId }; });
  listen(window, 'pointerup', e => {
    if (wisch?.id !== e.pointerId) return;
    const d = e.clientX - wisch.x;
    wisch = null;
    if (Math.abs(d) > 35) skin(blick + (d < 0 ? 1 : -1));
  });
  listen(window, 'pointercancel', () => { wisch = null; });

  // ---- Knöpfe ----
  const spiele = () => {
    if (!game.bereit || game.watch || game.phase !== 'spiel') return;
    speicher?.setzeName(input.value);
    bus.emit('ui:los', { skin: speicher?.skin ?? 0, name: speicher?.name ?? input.value.trim() });
  };
  const darfNochmal = () => performance.now() - totSeit >= R.wieder;
  const menuZu = () => { klapp.hidden = true; knopf.setAttribute('aria-expanded', 'false'); };
  listen(los, 'click', () => { klick('knopf'); spiele(); });
  listen(input, 'change', () => speicher?.setzeName(input.value));
  // Enter im Namensfeld führt zum Startknopf
  listen(input, 'keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); speicher?.setzeName(input.value); los.focus(); } });
  for (const b of modi) listen(b, 'click', () => { klick('knopf'); if (b.dataset.m !== game.modus) bus.emit('ui:modus', { modus: b.dataset.m }); });
  listen(nochmal, 'click', () => { if (darfNochmal()) { klick('knopf'); spiele(); } });
  listen(q('.claim-wechseln'), 'click', () => { klick('knopf'); bus.emit('ui:start'); });
  listen(weiter, 'click', () => { klick('knopf'); bus.emit('ui:runde'); });
  listen(feier, 'click', () => { klick('knopf'); bus.emit('ui:ende'); });
  listen(knopf, 'click', () => {
    klick(klapp.hidden ? 'knopf' : 'zu');
    klapp.hidden = !klapp.hidden;
    knopf.setAttribute('aria-expanded', String(!klapp.hidden));
  });
  listen(q('.claim-neu'), 'click', () => { menuZu(); klick('knopf'); bus.emit('ui:runde'); });
  listen(q('.claim-ehrung'), 'click', () => { menuZu(); klick('knopf'); bus.emit('ui:ende'); });
  listen(window, 'pointerdown', e => { if (!klapp.hidden && !menue.contains(e.target)) menuZu(); });
  // Nach einem Mausklick den Fokus abgeben, damit Leertaste und Pfeile wieder dem Spiel gehören
  listen(hud, 'click', e => { const b = e.target.closest('button'); if (b && e.detail) b.blur(); });

  listen(window, 'keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || tippt(e.target) || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && !klapp.hidden) { menuZu(); knopf.focus(); return; }
    // Knöpfe außerhalb des Spiels behalten ihre Tasten
    if (e.target !== document.body && !root.contains(e.target)) return;
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d && !start.hidden) {
      e.preventDefault();
      skin(blick + d, e.target.closest?.('.claim-wahl'));
      return;
    }
    if (e.key !== 'Enter' && e.code !== 'Space') return;
    if (e.target.closest?.('button')) { if (e.repeat) e.preventDefault(); return; }
    if (!start.hidden) { e.preventDefault(); if (!e.repeat) { klick('knopf'); spiele(); } }
    else if (!tot.hidden) { e.preventDefault(); if (!e.repeat && darfNochmal()) { klick('knopf'); spiele(); } }
  });

  // ---- Meldungen ----
  function melde(text, gold) {
    const li = document.createElement('li');
    li.className = gold ? 'claim-glas claim-gold' : 'claim-glas';
    li.textContent = text;
    feed.append(li);
    while (feed.children.length > 3) feed.firstChild.remove();
    later(() => li.remove(), 3200);
  }
  on('tot', e => { if (e.vonMir && !e.me) melde(`Du hast ${e.name} erwischt`); });
  on('krone', e => {
    if (e.me) melde('Die Krone gehört dir', true);
    else if (game.nr && e.alt === game.nr && e.nr && game.leute.get(game.nr)?.lebt) melde(`${game.leute.get(e.nr)?.name ?? 'Jemand'} hat dir die Krone geschnappt`);
  });
  on('frei', ({ skin: s }) => {
    const i = typeof s === 'number' ? s : SKINS.findIndex(x => x.id === s);
    if (!SKINS[i]) return;
    neu = i;
    bilder = '';
    if (game.lage === 'spiel') melde(`Neuer Skin: ${SKINS[i].name}`, true);
  });
  on('da', e => { if (e.me) { neu = null; feed.replaceChildren(); } });
  on('runde', () => { neu = null; endeSig = ''; feed.replaceChildren(); });

  // ---- Zeichnen ----
  function rangliste() {
    const rang = game.rang, mein = rang.indexOf(game.nr);
    const max = game.leute.get(rang[0])?.anteil || 1;
    zeilen.forEach((z, k) => {
      // Sechste Zeile nur für dich, wenn du nicht unter den ersten fünf bist
      const i = k < 5 ? k : mein >= 5 ? mein : -1, f = i < 0 ? null : game.leute.get(rang[i]);
      show(z.li, f);
      if (!f) return;
      const c = farbe(f), ich = f.nr === game.nr;
      if (z.sig !== c) { z.sig = c; z.li.style.setProperty('--c', c); }
      const s = `scaleX(${Math.min(1, f.anteil / max).toFixed(2)})`;
      if (z.i._s !== s) z.i.style.transform = z.i._s = s;
      txt(z.platz, `${i + 1}`);
      txt(z.name, f.name);
      txt(z.wert, prozent(f.anteil));
      cls(z.li, 'claim-ich', ich);
      cls(z.li, 'claim-erster', f.nr === game.krone);
    });
  }
  function karte() {
    const l = game.leben;
    if (!l) return;
    txt(warum, grund(l));
    txt(werte[0], l.platz ? `${l.platz} von ${l.leute}` : '–');
    txt(werte[1], prozent(l.max));
    txt(werte[2], `${l.kills}`);
    txt(werte[3], uhr(Math.floor(l.sekunden || 0) * 1000));
    show(rek, l.neuerRekord);
    show(frei, neu != null);
    if (neu != null) {
      txt($('b', frei), SKINS[neu].name);
      if (neuGemalt !== neu && bildchen($('canvas', frei), neu)) neuGemalt = neu;
    }
    const bereit = darfNochmal() && game.bereit;
    if (nochmal.disabled === bereit) {
      nochmal.disabled = !bereit;
      const a = document.activeElement;
      if (bereit && (!a || a === document.body || root.contains(a))) nochmal.focus({ preventScroll: true });
    }
  }
  function ergebnis() {
    const alle = game.ergebnis ?? [], platz = root.clientHeight < 380 ? 4 : root.clientHeight < 620 ? 6 : 8;
    const mein = alle.findIndex(e => e.id === game.me);
    const sig = `${game.host} ${platz} ${alle.map(e => `${e.id}:${e.name}:${e.punkte}`)}`;
    show(weiter, game.host);
    show(feier, game.host);
    show(warte, !game.host);
    if (sig === endeSig) return;
    endeSig = sig;
    const zeigen = alle.slice(0, platz).map((e, i) => [e, i]);
    if (mein >= platz) zeigen[platz - 1] = [alle[mein], mein];
    put(liste, html`${zeigen.map(([e, i]) => html`<li class="${e.id === game.me ? 'claim-ich' : ''}" style="--c:${farbe(e)}">
      <em>${i + 1}</em><i></i><span>${e.name}</span><small>${prozent(e.anteil)} · ${e.kills} ${e.kills === 1 ? 'Kill' : 'Kills'}</small><b>${e.punkte.toLocaleString('de-DE')} P</b></li>`)}`);
  }

  function draw() {
    const fertig = game.phase === 'ende', l = fertig ? 'ende' : game.lage === 'zu' || (game.watch && game.lage !== 'spiel') ? 'zu' : game.lage;
    if (l !== lage) {
      const alt = lage;
      lage = l;
      menuZu();
      attr(root, 'data-lage', l);
      show(start, l === 'start');
      show(tot, l === 'tot');
      show(ende, l === 'ende');
      show(zu, l === 'zu');
      if (hud.contains(document.activeElement)) document.activeElement.blur();
      if (l === 'tot') { totSeit = performance.now(); nochmal.disabled = true; }
      if (l === 'start') { blick = speicher?.skin ?? 0; gemalt = false; bilder = ''; if (alt === 'tot' && !touch) later(() => los.focus({ preventScroll: true }), 0); }
      if (l === 'ende') { endeSig = ''; later(() => { if (game.host && !tippt(document.activeElement)) weiter.focus({ preventScroll: true }); }, 0); }
    }
    show(oben, l === 'spiel' || l === 'tot' || l === 'zu');
    show(menue, game.host && (l === 'spiel' || l === 'tot' || l === 'zu'));

    if (!oben.hidden) {
      const f = game.leute.get(game.nr), da = l !== 'zu';
      show(stand, da);
      if (da) {
        const wert = f?.lebt ? f.anteil : 0;
        txt(anteil, prozent(wert));
        txt(kills, `${f?.lebt ? f.kills : game.leben?.kills ?? 0}`);
        txt(rekord, prozent(Math.max(speicher?.best?.anteil ?? 0, wert)));
      }
      const mitUhr = game.modus === 'showdown' && game.rest > 0;
      show(zeit, mitUhr);
      if (mitUhr) { txt(zeit, uhr(game.rest)); cls(zeit, 'claim-knapp', game.rest <= 10000); }
      rangliste();
    }
    if (l === 'start') {
      show(modus, game.host);
      show(gast, !game.host);
      if (game.host) for (const b of modi) attr(b, 'aria-pressed', b.dataset.m === game.modus);
      else txt(gast.lastElementChild, MODI.find(m => m[0] === game.modus)?.[1] ?? '');
      txt(los, game.bereit ? 'SPIELEN' : 'Verbinde …');
      if (los.disabled === game.bereit) los.disabled = !game.bereit;
      zeigeSkin();
      // Bildchen neu, wenn sich Freischaltungen oder die Größe ändern
      const sig = `${wahl[0].clientWidth} ${SKINS.map((_, i) => +istFrei(i)).join('')}`;
      if (sig !== bilder && wahl[0].clientWidth) { bilder = sig; wahl.forEach((b, i) => bildchen(b.firstElementChild, i)); }
    }
    if (l === 'tot') karte();
    if (l === 'ende') ergebnis();
  }

  draw();
  return {
    update(dt) {
      if (!start.hidden) {
        uhrzeit += dt;
        const groesse = `${buehne.clientWidth}x${buehne.clientHeight}`;
        // Bei reduzierter Bewegung steht die Vorschau still
        if (!app.calm || !gemalt || zeigt !== groesse) { szene(buehne, blick, app.calm ? 2.2 : uhrzeit); gemalt = true; zeigt = groesse; }
      }
      // Wechsel von Lage und Phase sofort, Zahlen zehnmal je Sekunde
      const l = game.phase === 'ende' ? 'ende' : game.lage;
      if ((wait += dt) < 0.1 && (l === lage || game.watch)) return;
      wait = 0;
      draw();
    },
    dispose() {
      for (const off of offs) off();
      for (const id of timers) clearTimeout(id);
      root.removeAttribute('data-lage');
      hud.replaceChildren();
    },
  };
}
