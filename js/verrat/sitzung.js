// Keller-Verräter: Alarmbanner, Krisensitzung am Stammtisch, Auszählung mit Kronkorken. Vertrag: docs/verrat.md
import { R, FARBEN, klemm } from './basis.js';
import { html, put, $ } from '../util.js';
import { portrait } from './figuren.js';

const GLOCKE = html`<svg class="verrat-s-glocke" viewBox="0 0 64 64" aria-hidden="true"><path d="M18 8h28" stroke="#6b4526" stroke-width="7" stroke-linecap="round"/><g class="verrat-s-schwung"><circle cx="32" cy="52" r="6" fill="#8a5a1c" stroke="#1d1008" stroke-width="2.500"/><path d="M32 10c12 0 14 11 15 22 .6 7 3 10 7 14H10c4-4 6.400-7 7-14 1-11 3-22 15-22Z" fill="#e0a73a" stroke="#1d1008" stroke-width="2.500" stroke-linejoin="round"/><path d="M25 17c-3 5-3 12-4 19" stroke="#fff3c9" stroke-width="3.500" stroke-linecap="round" fill="none"/><path d="M13 42h38" stroke="#a8721f" stroke-width="3"/></g></svg>`;
const sackBild = f => html`<svg class="verrat-s-glocke" viewBox="0 0 64 64" aria-hidden="true"><g class="verrat-s-schwung"><path d="M24 19C10 29 7 42 11 54q21 7 42 0c4-12 1-25-13-35Z" fill="#c29a62" stroke="#1d1008" stroke-width="2.500" stroke-linejoin="round"/><path d="M24 19c-4-5-7-7-5-11 5 2 7-2 13-2s8 4 13 2c2 4-1 6-5 11Z" fill="#d8b57e" stroke="#1d1008" stroke-width="2.500" stroke-linejoin="round"/><path d="M18 32l6 6m0-6-6 6M40 41l6 6m0-6-6 6" stroke="#8a6737" stroke-width="2.500" stroke-linecap="round"/><path d="M22 20q10 4 20 0" stroke="${f}" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M33 22l6 11M31 22l-5 10" stroke="${f}" stroke-width="4" stroke-linecap="round"/></g></svg>`;
const HAKEN = html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.500 6.500 12 13 4.500" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const SAETZE = ['Wo wart ihr?', 'Ich war es nicht!', 'Ich war bei meinen Aufgaben.', 'Wer war allein?', 'Lieber noch abwarten.'];
const MEINE = new Set(['alarm', 'sitzung', 'ergebnis']), FUNK = 750; // schneller nimmt der Gastgeber keine Sätze an
const uhr = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const setz = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const ein = (el, k, an) => { if (el.classList.contains(k) !== an) el.classList.toggle(k, an); };

// Wer fliegt: gleiche Zählung wie beim Gastgeber
export function auszaehlung(liste) {
  const z = new Map();
  for (const [, wen] of liste) z.set(wen, (z.get(wen) ?? 0) + 1);
  const [top, zweiter] = [...z].sort((a, b) => b[1] - a[1]);
  return { z, nr: top && top[0] && top[1] !== zweiter?.[1] ? top[0] : 0, gleich: !!top && !!top[0] && top[1] === zweiter?.[1] };
}

export function createSitzung(app) {
  const { bus, game, szeneRoot, calm } = app;
  let px = 40, klebt = true, mass = null, el = null, art = '', teile = null, stand = null, wahl = null, wartet = 0, sagAb = 0, gefallen = 0, fertig = false;
  const karten = new Map(); let log = [];
  const name = nr => game.leute.get(nr)?.name ?? 'Jemand';
  const klang = was => bus.emit('klang', { was });

  function weg() { mass?.disconnect(); mass = null; el?.remove(); el = teile = stand = null; art = ''; karten.clear(); log = []; if (!szeneRoot.childElementCount) szeneRoot.hidden = true; }
  function rein(neu, n) { weg(); el = neu; art = n; szeneRoot.append(el); szeneRoot.hidden = false; }
  // Bildnis in genau der Größe, in der es gezeigt wird
  function male(alt, p, px) { const neu = portrait(p.farbe, p.skin, px); alt.replaceWith(neu); return neu; }
  function kartenmass() {
    if (klebt && teile) teile.log.scrollTop = teile.log.scrollHeight;
    const b = teile?.karten.firstElementChild;
    if (!b) return;
    const neu = Math.round(klemm(Math.min(b.clientHeight - 6, b.clientWidth * 0.5), 30, 150));
    if (neu === px) return;
    px = neu; stand = null;
  }
  // Wer gerufen hat und warum: [Name, Rest des Satzes]
  const warum = s => [s.von === game.nr ? 'Du' : name(s.von), `${s.von === game.nr ? 'hast' : 'hat'} ${s.grund === 'fund' ? `${s.opfer === game.nr ? 'dich' : name(s.opfer)} im Sack gefunden.` : 'die Kellerglocke geläutet.'}`];
  const satz = s => { const [wer, rest] = warum(s); return html`<b>${wer}</b> ${rest}`; };

  // ---- Alarm ----
  function alarm() {
    const s = game.sitzung, d = document.createElement('div'), von = game.leute.get(s.von), fund = s.grund === 'fund';
    d.className = 'verrat-alarm'; d.dataset.grund = s.grund;
    put(d, html`<div class="verrat-alarm-band" role="alert">${fund ? sackBild(FARBEN[game.leute.get(s.opfer)?.farbe ?? 0][1]) : GLOCKE}
      <div><h2>${fund ? 'Sack gefunden!' : 'Krisensitzung!'}</h2><p class="verrat-alarm-wer">${satz(s)}</p><p class="verrat-alarm-los">Alle an den Stammtisch.</p></div><canvas aria-hidden="true"></canvas></div>`);
    rein(d, 'alarm');
    if (von) male($('canvas', d), von, Math.round(klemm(Math.min(d.clientWidth * 0.17, d.clientHeight * 0.32), 58, 150)));
  }

  // ---- Sitzung und Auszählung: ein Gerüst, damit Chatfeld und Fokus bleiben ----
  function geruest() {
    const d = document.createElement('section');
    d.className = 'verrat-sitz'; d.setAttribute('aria-label', 'Krisensitzung');
    put(d, html`<header class="verrat-s-kopf"><span class="verrat-s-rufer"><canvas aria-hidden="true"></canvas></span><div><h2 tabindex="-1">Krisensitzung</h2><p data-t="warum"></p></div><div class="verrat-s-uhr" role="timer"><span data-t="was"></span><b data-t="uhr"></b><i><u data-t="balken"></u></i></div></header>
      <div class="verrat-s-karten" data-t="karten" role="group" aria-label="Wer soll raus?"></div>
      <div class="verrat-s-wahl"><button type="button" class="verrat-s-niemand" data-t="niemand" aria-pressed="false"><span>Niemanden rauswerfen</span><span class="verrat-s-korken" data-t="null"></span></button>
        <button type="button" class="verrat-s-los" data-t="los"></button><p data-t="lage" role="status"></p></div>
      <div class="verrat-s-reden"><ol data-t="log" role="log" aria-label="Gespräch am Stammtisch" tabindex="0"></ol>
        <div class="verrat-s-saetze" data-t="saetze" role="group" aria-label="Schnelle Sätze"></div>
        <form data-t="form"><input data-t="feld" maxlength="${R.chat}" autocomplete="off" enterkeyhint="send" aria-label="Sag etwas am Stammtisch"><button type="submit">Sagen</button></form>
        <p class="verrat-s-zuschauer" data-t="stumm" hidden>Du schaust dieses Mal nur zu.</p></div>`);
    teile = Object.fromEntries([...d.querySelectorAll('[data-t]')].map(e => [e.dataset.t, e]));
    const t = teile;
    t.niemand.onclick = () => waehle(0);
    t.los.onclick = stimmAb;
    t.form.onsubmit = e => { e.preventDefault(); if (sag(t.feld.value)) t.feld.value = ''; };
    for (const s of SAETZE) { const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.onclick = () => sag(s); t.saetze.append(b); }
    const b = document.createElement('button');
    b.type = 'button'; b.hidden = true; t.verdacht = b; b.onclick = () => { if (wahl) sag(`Ich verdächtige ${name(wahl)}.`); };
    t.saetze.prepend(b);
    t.karten.onkeydown = e => { // Pfeile springen von Karte zu Karte
      const l = [...t.karten.children], i = l.indexOf(document.activeElement), sp = getComputedStyle(t.karten).gridTemplateColumns.split(' ').length;
      const z = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -sp, ArrowDown: sp }[e.key];
      if (!z || i < 0) return;
      e.preventDefault(); e.stopPropagation();
      for (let k = i + z; l[k]; k += z) if (!l[k].disabled) { l[k].focus(); break; }
    };
    wahl = null; wartet = 0; gefallen = 0; fertig = false;
    rein(d, 'tisch'); teile = t;
    mass = new ResizeObserver(kartenmass); mass.observe(t.karten); mass.observe(t.log);
    klebt = true; t.log.onscroll = () => { klebt = t.log.scrollHeight - t.log.scrollTop - t.log.clientHeight < 40; };
    if (document.activeElement === document.body || app.root.contains(document.activeElement)) $('h2', d).focus({ preventScroll: true });
  }
  const darf = () => game.phase === 'sitzung' && !!game.ich?.lebt && game.sitzung?.meine == null;
  function waehle(nr) { if (!darf()) return; wahl = wahl === nr ? null : nr; klang('klick'); zeige(); }
  function stimmAb() {
    if (!darf() || wahl === null || game.sitzung.redenRest > 0 || wartet > 0) return;
    wartet = 1.5; klang('stempel');
    bus.emit('ui:sende', { a: 'stimme', nr: wahl });
    zeige();
  }
  function sag(t) {
    const jetzt = performance.now(), satz = t.trim();
    if (!satz || jetzt < sagAb || !game.ich) return false;
    sagAb = jetzt + FUNK;
    bus.emit('ui:sende', { a: 'sag', t: satz });
    return true;
  }

  function karte(p) {
    let k = karten.get(p.nr);
    if (!k) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'verrat-s-karte';
      b.innerHTML = '<canvas aria-hidden="true"></canvas><span class="verrat-s-text"><b></b><small></small></span><span class="verrat-s-korken"></span><span class="verrat-s-haken"></span><span class="verrat-s-ruf" hidden></span>';
      put($('.verrat-s-haken', b), HAKEN);
      b.onclick = () => waehle(p.nr);
      karten.set(p.nr, k = { b, bild: b.firstChild, name: $('b', b), klein: $('small', b), korken: $('.verrat-s-korken', b), ruf: $('.verrat-s-ruf', b), sig: '' });
      teile.karten.append(b);
    }
    const sig = p.farbe + '/' + p.skin + '/' + px;
    if (k.sig !== sig) { k.sig = sig; k.b.style.setProperty('--f', FARBEN[p.farbe][1]); k.bild = male(k.bild, p, px); k.bild.style.marginInline = `${Math.round(px * -0.17)}px`; }
    return k;
  }
  function zeige() {
    const s = game.sitzung, t = teile;
    if (!s || !t) return;
    const aus = game.phase === 'ergebnis', redet = !aus && s.redenRest > 0, kann = darf(), leute = [...game.leute.values()].sort((a, b) => b.lebt - a.lebt || a.nr - b.nr);
    el.dataset.phase = aus ? 'ergebnis' : 'sitzung';
    if (!kann && !aus) wahl = s.meine ?? null;
    t.karten.style.setProperty('--breit', leute.length <= 4 ? 2 : leute.length <= 9 ? 3 : 4);
    t.karten.style.setProperty('--schmal', leute.length <= 6 ? 2 : 3);
    const von = game.leute.get(s.von), ruf = `${s.von} ${von?.name} ${von?.farbe} ${von?.skin} ${s.opfer}`;
    if (t.warum._r !== ruf) { // Bild und Name dessen, der gerufen hat
      t.warum._r = ruf; put(t.warum, satz(s));
      if (von) { const r = $('.verrat-s-rufer', el); r.style.setProperty('--f', FARBEN[von.farbe][1]); male($('canvas', r), von, 64); }
    }
    for (const [nr, k] of karten) if (!game.leute.has(nr)) { k.b.remove(); karten.delete(nr); }
    for (const p of leute) {
      const k = karte(p), hat = s.gestimmt.includes(p.nr), an = !aus && wahl === p.nr;
      setz(k.name, p.name);
      const rief = p.nr === s.von;
      if (k.ruf.hidden === rief) { k.ruf.hidden = !rief; ein(k.b, 'rief', rief); if (rief) put(k.ruf, html`${s.grund === 'fund' ? sackBild('#e0a73a') : GLOCKE}<em>${s.grund === 'fund' ? 'Sack gefunden' : 'Glocke geläutet'}</em>`); }
      setz(k.klein, !p.lebt ? p.nr === s.opfer ? 'im Sack' : 'raus' : p.ich ? 'du' : hat && !aus ? 'hat gestimmt' : p.da ? '' : 'KI übernimmt');
      ein(k.klein, 'verrat-nur-laut', p.lebt && !p.ich && hat && !aus); ein(k.b, 'raus', !p.lebt); ein(k.b, 'hat', hat && !aus); ein(k.b, 'an', an);
      k.b.disabled = !p.lebt || !kann;
      k.b.setAttribute('aria-pressed', an);
    }
    t.niemand.disabled = !kann;
    t.niemand.setAttribute('aria-pressed', !aus && wahl === 0);
    t.los.hidden = aus || !game.ich?.lebt || s.meine != null;
    t.los.disabled = !kann || redet || wahl === null || wartet > 0;
    t.verdacht.hidden = !wahl || aus || wahl === game.nr;
    if (wahl) setz(t.verdacht, `Ich verdächtige ${name(wahl)}.`);
    const redner = !!game.ich, geist = redner && !game.ich.lebt;
    t.form.hidden = !redner; t.saetze.hidden = !redner || geist; t.stumm.hidden = redner;
    t.feld.placeholder = geist ? 'Nur für Geister …' : 'Sag etwas …';
    chat(s.chat);
    kartenmass();
  }
  function chat(neu) {
    const key = c => c.nr + '|' + !!c.geist + '|' + c.t, l = neu.map(key), ol = teile.log;
    let k = 0; // der Gastgeber behält nur die letzten 60 Sätze: vorne fällt etwas weg, hinten kommt etwas dazu
    while (k < log.length && (log.length - k > l.length || log.slice(k).some((x, i) => x !== l[i]))) k++;
    if (!k && log.length === l.length && ol.childElementCount) return;
    for (let i = 0; i < k; i++) ol.firstChild?.remove();
    if (!l.length) { if (!ol.childElementCount) { const li = document.createElement('li'); li.className = 'leer'; li.textContent = 'Noch sagt niemand etwas. Wer hat was gesehen?'; ol.append(li); } log = l; return; }
    ol.querySelector('.leer')?.remove();
    for (const c of neu.slice(log.length - k)) {
      const li = document.createElement('li'), b = document.createElement('b'), p = game.leute.get(c.nr);
      li.style.setProperty('--f', FARBEN[p?.farbe ?? 8][1]);
      if (c.nr === game.nr) li.className = 'ich';
      if (c.geist) li.classList.add('geist');
      b.textContent = (p?.name ?? 'Jemand') + (c.geist ? ' (Geist)' : '');
      li.append(b, document.createTextNode(' ' + c.t));
      ol.append(li);
    }
    log = l;
    if (klebt) ol.scrollTop = ol.scrollHeight;
  }

  // Kronkorken fallen in der Reihenfolge der Stimmen, die Zeit kommt vom Gastgeber
  function zaehle() {
    const l = game.sitzung?.ergebnis;
    if (!l || !teile || fertig) return;
    const t = (R.ergebnis - game.rest) / 1000, takt = Math.min(0.34, 2.6 / Math.max(1, l.length));
    const soll = Math.max(0, Math.min(l.length, Math.floor((t - 0.5) / takt) + 1)), neu = soll - gefallen;
    for (; gefallen < soll; gefallen++) {
      const [wer, wen] = l[gefallen], p = game.leute.get(wer), ziel = wen ? karten.get(wen)?.korken : teile.null;
      if (!ziel) continue;
      const k = document.createElement('span'), i = document.createElement('i');
      k.className = 'verrat-korken'; k.style.setProperty('--f', FARBEN[p?.farbe ?? 8][1]); k.style.setProperty('--d', (wer * 47 % 50 - 25) + 'deg');
      k.title = p?.name ?? 'Jemand'; i.textContent = [...k.title][0].toUpperCase();
      if (neu > 2) k.style.animation = 'none'; // später dazugekommen: schon liegen lassen
      k.append(i); ziel.append(k); ziel.dataset.n = ziel.childElementCount;
    }
    if (neu > 0) klang('dose');
    if (soll < l.length || t < 0.5 + l.length * takt + 0.35) return;
    fertig = true;
    const a = auszaehlung(l), ohne = [...game.leute.values()].filter(p => p.lebt).length - l.length;
    for (const [nr, k] of karten) if (k.b.disabled && a.z.get(nr)) { k.klein.classList.remove('verrat-nur-laut'); k.klein.textContent = a.z.get(nr) === 1 ? '1 Stimme' : a.z.get(nr) + ' Stimmen'; ein(k.b, 'fliegt', nr === a.nr); }
    setz(teile.lage, (a.nr ? a.nr === game.nr ? 'Du musst in den Kohlenaufzug.' : `${name(a.nr)} muss in den Kohlenaufzug.` : a.gleich ? 'Gleichstand. Alle bleiben unten.' : 'Niemand muss in den Aufzug.') + (ohne > 0 ? ` ${ohne} ohne Stimme.` : ''));
    klang('stempel');
  }
  function zeit() {
    const s = game.sitzung, t = teile;
    if (!s || !t) return;
    if (game.phase === 'ergebnis') { setz(t.was, 'Auszählung'); setz(t.uhr, uhr(game.rest)); t.balken.style.transform = `scaleX(${Math.ceil(game.rest / 100) * 100 / R.ergebnis})`; if (!fertig) setz(t.lage, 'Die Korken fallen …'); return; }
    const redet = s.redenRest > 0, rest = redet ? s.redenRest : game.rest, ganz = redet ? R.reden : game.regeln.stimmzeit * 1000;
    setz(t.was, redet ? 'Erst reden' : 'Abstimmen'); setz(t.uhr, uhr(rest));
    const bal = `scaleX(${Math.min(1, Math.ceil(rest / 250) * 250 / ganz)})`;
    if (t.balken.style.transform !== bal) t.balken.style.transform = bal;
    ein(el, 'knapp', !redet && rest <= 10000);
    const los = redet ? `Abstimmen in ${Math.ceil(rest / 1000)} Sek.` : wartet > 0 ? 'Stimme fällt …' : wahl === null ? 'Erst jemanden wählen' : wahl === 0 ? 'Für niemanden stimmen' : wahl === game.nr ? 'Für dich selbst stimmen' : `${name(wahl)} rauswerfen`;
    setz(t.los, los);
    const lebend = [...game.leute.values()].reduce((n, p) => n + +p.lebt, 0);
    setz(t.lage, (s.meine != null ? s.meine ? `Deine Stimme: ${name(s.meine)}. ` : 'Deine Stimme: niemand. ' : game.ich && !game.ich.lebt ? 'Als Kellergeist stimmst du nicht ab. ' : '') + (redet ? '' : `${s.gestimmt.length} von ${lebend} haben gestimmt.`));
  }

  function phase() {
    const p = game.phase;
    if (!MEINE.has(p) || !game.sitzung) return weg();
    if (p === 'alarm') return alarm();
    if (art !== 'tisch') geruest();
    gefallen = 0; fertig = false;
  }
  const stopp = bus.on('phase', phase);
  let redete = true;
  return {
    update(dt) {
      if (!el) return;
      if (szeneRoot.hidden) szeneRoot.hidden = false;
      if (art !== 'tisch') return;
      if (wartet > 0 && (wartet -= dt) <= 0) stand = null; // der Gastgeber hat nicht geantwortet: Knopf wieder frei
      const redet = game.sitzung?.redenRest > 0;
      if (stand !== game.sitzung || redet !== redete) { if (stand !== game.sitzung && game.sitzung?.meine != null) wartet = 0; stand = game.sitzung; redete = redet; zeige(); }
      zeit();
      if (game.phase === 'ergebnis') zaehle();
    },
    dispose() { stopp(); weg(); },
  };
}
