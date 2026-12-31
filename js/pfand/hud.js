// Pfand-Chaos: Anzeige oben, Upgrade-Shop und Schlusskarte. Aussehen: css/games/pfand.css
import { html, put, $ } from '../util.js';
import { BERG, GRUPPEN, UPGRADES, upgrade, stufe, preis, voll, offen, meile, wirkung, bonus, zahl, euro } from './zahlen.js';

// Eigene Symbole, 24 × 24. Elemente mit class="a" sind farbig gefüllt, der Rest ist Strich.
const ICONS = {
  greif: '<rect class="a" x="4" y="9" width="6" height="11" rx="2"/><rect x="14" y="9" width="6" height="11" rx="2"/><path d="M5 5l2 2 2-2M15 5l2 2 2-2"/>',
  handschuh: '<path class="a" d="M7 14V6a1.5 1.5 0 0 1 3 0v4-6a1.5 1.5 0 0 1 3 0v6-5a1.5 1.5 0 0 1 3 0v8l1.500-2a1.6 1.6 0 0 1 2.500 2l-3.500 5.500V18H8z"/><path d="M8 18h9v3H8z"/>',
  sack: '<path class="a" d="M9 8c-4 3-5.500 6-5 9 .5 3 3 4 8 4s7.500-1 8-4c.5-3-1-6-5-9z"/><path d="M9 8 7 3l5 2 5-2-2 5zM8 13c-1 1-1.500 2-1.500 3.500"/>',
  wagen: '<path class="a" d="M6 7h15l-2.500 8H8z"/><path d="M2 3h3l3 12h11M11 8v6M15.500 8v6"/><circle cx="9.500" cy="19.500" r="1.800"/><circle cx="17.500" cy="19.500" r="1.800"/>',
  kumpel: '<rect class="a" x="5" y="8" width="14" height="11" rx="4"/><path d="M5 14H3v-3a9 8 0 0 1 18 0v3h-2M9.500 12.500v1M14.500 12.500v1M9.500 16h5M12 19v2.500"/>',
  automat: '<rect class="a" x="5" y="3" width="14" height="18" rx="2"/><rect x="8" y="6" width="8" height="4" rx="1"/><circle cx="12" cy="15" r="2.500"/><path d="M9 21v1M15 21v1"/>',
  band: '<rect x="2" y="13" width="20" height="7" rx="3.500"/><circle cx="6" cy="16.500" r="1"/><circle cx="12" cy="16.500" r="1"/><circle cx="18" cy="16.500" r="1"/><rect class="a" x="5" y="4" width="5" height="9" rx="1.500"/><path d="M14 9h7m-3-3 3 3-3 3"/>',
  blaeser: '<path class="a" d="M3 8h6l5 2v4l-5 2H3z"/><path d="M5 16v4h4v-4M17 9h4M17 12.500h5M17 16h3"/>',
  presse: '<path class="a" d="M5 3h14v5H5z"/><path d="M12 8v4M8 8v4M16 8v4M7 14h10l-2 2 2 2H7l2-2zM3 21h18"/>',
  bagger: '<path class="a" d="M3 15V9h5l1-5h5v11z"/><path d="M14 12l4 1M17 9l1 8h4l-1-6z"/><circle cx="5.500" cy="18" r="2.500"/><circle cx="13" cy="18" r="2.500"/>',
  trichter: '<path class="a" d="M3 4h18l-7 8v5h-4v-5z"/><path d="M10 17v4h4v-4M8 7.500h8"/>',
  lkw: '<rect class="a" x="2" y="5" width="12" height="11" rx="1"/><path d="M14 9h4l4 4v3h-8zM17 9.500V13h4.500"/><circle cx="6.500" cy="18" r="2"/><circle cx="17.500" cy="18" r="2"/>',
  politur: '<rect class="a" x="5" y="8" width="9" height="13" rx="2"/><path d="M5 12h9M6 5h7M18 3v6M15 6h6M19 13v4M17 15h4"/>',
  scanner: '<path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M7 8v8M10.500 8v8M13 8v8M17 8v8"/><path class="a" d="M2 11h20v2H2z"/>',
  magnet: '<path class="a" d="M4 3h5v9a3 3 0 0 0 6 0V3h5v9a8 8 0 0 1-16 0z"/><path d="M4 7h5M15 7h5"/>',
  happy: '<circle class="a" cx="12" cy="13" r="8"/><path d="M12 8.500V13l3 2M4 4 2 6M20 4l2 2M12 2v3"/>',
  zu: '<rect class="a" x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  menue: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[key]}</svg>`;

// Nur anfassen, was sich wirklich geändert hat
const txt = (el, v) => { if (el._t !== v) el.textContent = el._t = v; };
const anteil = (el, k) => { const v = `scaleX(${Math.min(1, Math.max(0, k)).toFixed(3)})`; if (el._s !== v) el.style.transform = el._s = v; };
const cls = (el, name, on) => { if (el.classList.contains(name) !== !!on) el.classList.toggle(name, !!on); };
const show = (el, on) => { if (el.hidden === !!on) el.hidden = !on; };
const attr = (el, name, v) => { if (el.getAttribute(name) !== String(v)) el.setAttribute(name, v); };
const voller = v => Math.floor(v).toLocaleString('de-DE');
const prozent = weg => {
  const p = Math.min(weg < BERG ? 99.99 : 100, weg / BERG * 100);
  return `${p.toLocaleString('de-DE', p && p < 1 ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: 2 })} %`;
};
const dauer = sek => {
  const s = Math.floor(sek), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return h ? `${h} h ${m} min` : m ? `${m} min ${s % 60} s` : `${s} s`;
};
const tippt = el => el?.matches?.('input,textarea,select,[contenteditable]:not([contenteditable=false])');

export function createHud(app, ui) {
  const { game, bus, root } = app;
  const touch = matchMedia('(pointer:coarse)').matches;
  const hud = app.hudRoot;
  hud.classList.toggle('pfand-ruhig', !!app.calm);
  hud.classList.toggle('pfand-touch', touch);
  put(hud, html`
    <div class="pfand-top">
      <section class="pfand-glas pfand-lager" aria-label="Fortschritt">
        <p class="pfand-weg"><b></b> <span>von ${voller(BERG)} Dosen weggeräumt</span></p>
        <div class="pfand-balken" role="progressbar" aria-label="Berg abgeräumt" aria-valuemin="0" aria-valuemax="100"><i></i></div>
        <p class="pfand-rest"><b></b><span></span></p>
        <div class="pfand-etappe"><p><span></span><span></span></p><div class="pfand-balken" aria-hidden="true"><i></i></div></div>
      </section>
      <section class="pfand-glas pfand-kasse" aria-label="Kasse">
        <small>Gemeinsame Kasse</small>
        <b class="pfand-geld"></b>
        <p class="pfand-tempo"><span><b></b> Dosen/s</span><span><b></b>/s</span></p>
        <p class="pfand-runde" hidden></p>
      </section>
    </div>
    <p class="pfand-tipp" hidden></p>
    <ul class="pfand-meldungen" aria-live="polite"></ul>
    <aside class="pfand-shop" aria-label="Upgrade-Shop">
      <div class="pfand-kopf">
        <div class="pfand-reiter" role="tablist" aria-label="Upgrade-Gruppen">${GRUPPEN.map(([g, name], i) => html`<button type="button" role="tab" id="pfand-tab-${g}" data-nr="${i}" aria-controls="pfand-karten"><span>${name}</span><i hidden></i></button>`)}</div>
        <button type="button" class="pfand-menue" aria-label="Menü" aria-expanded="false" hidden></button>
        <div class="pfand-klapp pfand-glas" hidden><button type="button" class="pfand-schluss">Feierabend mit Siegerehrung</button><button type="button" class="pfand-neu"></button></div>
      </div>
      <div class="pfand-karten" id="pfand-karten" role="tabpanel">${[1, 2, 3, 4].map(n => html`<button type="button" class="pfand-karte">
        <span class="pfand-icon"></span>
        <span class="pfand-name"></span>
        <kbd aria-hidden="true">${n}</kbd>
        <span class="pfand-wirkung"></span>
        <span class="pfand-preis"><b></b> <span></span></span>
        <span class="pfand-stufe"></span>
        <span class="pfand-balken pfand-zahlbar" aria-hidden="true"><i></i></span>
        <span class="pfand-balken pfand-meile" aria-hidden="true"><i></i></span>
      </button>`)}</div>
      <p class="pfand-zu" hidden>Du schaust zu. In der nächsten Runde kaufst du mit.</p>
    </aside>
    <div class="pfand-ende" hidden>
      <section class="pfand-glas" role="dialog" aria-labelledby="pfand-ende-titel">
        <h2 id="pfand-ende-titel">Der Berg ist weg!</h2>
        <p class="pfand-summe"></p>
        <p class="pfand-hand">Von Hand gegriffen</p>
        <ol></ol>
        <button type="button" class="btn big pfand-lieferung">Neue Lieferung (dauerhaft ×2)</button>
        <p class="pfand-warte">Der Gastgeber entscheidet, wann die nächste Lieferung kommt.</p>
      </section>
    </div>`);

  const q = sel => $(sel, hud), all = sel => [...hud.querySelectorAll(sel)];
  put(q('.pfand-menue'), html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>`);
  const lager = q('.pfand-lager'), weg = q('.pfand-weg b'), bar = q('.pfand-lager>.pfand-balken'), rest = q('.pfand-rest b'), pct = q('.pfand-rest span');
  const etappe = q('.pfand-etappe'), [etName, etRest] = all('.pfand-etappe span'), etBar = q('.pfand-etappe i');
  const geld = q('.pfand-geld'), [proD, proE] = all('.pfand-tempo b'), runde = q('.pfand-runde');
  const tipp = q('.pfand-tipp'), feed = q('.pfand-meldungen');
  const tabs = all('[role=tab]'), cards = q('.pfand-karten'), menue = q('.pfand-menue'), klapp = q('.pfand-klapp'), neu = q('.pfand-neu'), zu = q('.pfand-zu');
  const karten = all('.pfand-karte').map(el => ({
    el, key: null, ic: $('.pfand-icon', el), name: $('.pfand-name', el), wirk: $('.pfand-wirkung', el), preis: $('.pfand-preis b', el),
    fehlt: $('.pfand-preis span', el), stufe: $('.pfand-stufe', el), geld: $('.pfand-zahlbar i', el), meile: $('.pfand-meile i', el),
  }));
  let finale = 0;
  const ende = q('.pfand-ende'), summe = q('.pfand-summe'), liste = q('.pfand-ende ol'), weiter = q('.pfand-lieferung'), warte = q('.pfand-warte');

  const offs = [], timers = new Set(), meldungen = new Map();
  let tab = 0, wait = 0, griffe = 0, marke = 0, hold = 0, sure = 0, letzter = 0, endeSig = '';
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  const drop = id => { clearTimeout(id); timers.delete(id); };
  const listen = (el, name, fn) => { el.addEventListener(name, fn); offs.push(() => el.removeEventListener(name, fn)); };
  const nameOf = id => game.team?.find(p => p.id === id)?.name ?? ui?.name?.(id) ?? 'Jemand';

  const darf = () => !game.watch && game.phase === 'sammeln';
  const zahlbar = (s, key) => darf() && offen(s, key) && !voll(s, key) && game.geld >= preis(s, key);
  const gruppe = i => UPGRADES.filter(u => u.gruppe === GRUPPEN[i][0]);

  // ---- Kaufen ----
  function schuetteln(el) {
    if (app.calm) { el.classList.add('pfand-nein'); later(() => el.classList.remove('pfand-nein'), 500); return; }
    el.animate([0, -7, 6, -4, 3, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 300 });
  }
  // false = nicht gekauft, dann endet auch das Wiederholen
  function kaufe(key, again) {
    if (!darf()) return false;
    if (zahlbar(game.s, key)) { bus.emit('ui:kauf', { key }); return true; }
    if (!again && !voll(game.s, key)) {
      const k = karten.find(c => c.key === key);
      if (k) schuetteln(k.el);
      bus.emit('nein', { key });
    }
    return false;
  }
  const loslassen = () => { drop(hold); hold = 0; };
  listen(cards, 'pointerdown', e => {
    const el = e.target.closest('.pfand-karte');
    if (!el || e.button) return;
    loslassen();
    const key = el.dataset.key;
    const again = ms => { hold = later(() => { if (el.dataset.key === key && kaufe(key, true)) again(200); }, ms); };
    if (kaufe(key)) again(420);
  });
  for (const k of karten) {
    listen(k.el, 'pointerleave', loslassen);
    // Maus und Finger kaufen schon beim Drücken, hier nur die Tastatur
    listen(k.el, 'click', e => { if (!e.detail) kaufe(k.el.dataset.key); });
  }
  listen(window, 'pointerup', loslassen);
  listen(window, 'pointercancel', loslassen);
  listen(window, 'blur', loslassen);
  listen(cards, 'contextmenu', e => e.preventDefault()); // langes Drücken am Handy

  // Die Leertaste gehört dem Greifen: nach Mausklick geben die Knöpfe den Fokus ab (mit Tab angesteuert bedient sie den Knopf)
  listen(hud, 'click', e => { const b = e.target.closest('button'); if (b && e.detail) b.blur(); });

  // ---- Reiter und Tasten ----
  function waehle(i, fokus) {
    tab = (i + GRUPPEN.length) % GRUPPEN.length;
    loslassen();
    if (fokus) tabs[tab].focus();
    draw();
  }
  for (const b of tabs) listen(b, 'click', () => waehle(+b.dataset.nr));
  listen(q('.pfand-reiter'), 'keydown', e => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); e.stopPropagation(); waehle(tab + d, true); }
  });
  listen(window, 'keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || tippt(e.target) || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && !klapp.hidden) { menuZu(); return; }
    const nr = /^(?:Digit|Numpad)([1-4])$/.exec(e.code)?.[1];
    if (nr) {
      e.preventDefault();
      if (e.repeat && performance.now() - letzter < 180) return;
      letzter = performance.now();
      kaufe(karten[nr - 1].key, e.repeat);
    } else if (!e.repeat && (e.code === 'KeyQ' || e.code === 'KeyE')) waehle(tab + (e.code === 'KeyQ' ? -1 : 1));
  });

  // ---- Menü des Gastgebers: neu anfangen nur mit zweitem Klick ----
  function frage(on) {
    drop(sure);
    sure = on ? later(() => frage(false), 4000) : 0;
    neu.textContent = on ? 'Wirklich alles löschen?' : 'Neu anfangen';
    cls(neu, 'pfand-sicher', on);
  }
  function menuZu() { klapp.hidden = true; menue.setAttribute('aria-expanded', 'false'); frage(false); }
  frage(false);
  listen(menue, 'click', () => {
    if (!klapp.hidden) return menuZu();
    klapp.hidden = false;
    menue.setAttribute('aria-expanded', 'true');
  });
  listen(neu, 'click', () => {
    if (!sure) return frage(true);
    bus.emit('ui:neu');
    menuZu();
  });
  listen(window, 'pointerdown', e => { if (!klapp.hidden && !klapp.contains(e.target) && !menue.contains(e.target)) menuZu(); });
  listen(q('.pfand-schluss'), 'click', () => { menuZu(); bus.emit('ui:ende'); });
  listen(weiter, 'click', () => bus.emit('ui:lieferung'));

  // ---- Ereignisse ----
  const on = (name, fn) => offs.push(bus.on(name, fn));
  function melde(id, text) {
    let m = meldungen.get(id);
    if (m) drop(m.timer);
    else {
      m = { li: document.createElement('li') };
      m.li.className = 'pfand-glas';
      meldungen.set(id, m);
      feed.append(m.li);
      if (meldungen.size > 3) { const [old, o] = meldungen.entries().next().value; drop(o.timer); o.li.remove(); meldungen.delete(old); }
    }
    txt(m.li, text);
    m.timer = later(() => { m.li.remove(); meldungen.delete(id); }, 3500);
  }
  on('kauf', ({ key, by, me, stufe: n }) => {
    const k = karten.find(c => c.key === key);
    if (k && !app.calm) k.el.animate([{ filter: 'brightness(1.8)' }, { filter: 'none' }], { duration: 350 });
    if (!me && upgrade(key)) melde(`${by} ${key}`, `${nameOf(by)} hat ${upgrade(key).name} gekauft${n > 1 ? ` (Stufe ${n})` : ''}`);
    draw();
  });
  on('griff', e => { if (e.me) griffe++; });
  on('lieferung', () => { griffe = 0; marke = 0; });
  on('fertig', () => { finale = performance.now() + 3200; });
  on('neu', () => { griffe = 0; marke = 0; tab = 0; });

  // ---- Zeichnen ----
  function karte(k, u, s) {
    const key = u.key, auf = offen(s, key), n = stufe(s, key), p = preis(s, key), fertig = voll(s, key), kann = zahlbar(s, key);
    if (k.key !== key || k.auf !== auf) {
      k.key = k.el.dataset.key = key;
      k.auf = auf;
      k.ic.innerHTML = icon(auf ? key : 'zu');
      cls(k.el, 'pfand-geheim', !auf);
    }
    cls(k.el, 'pfand-kann', kann);
    cls(k.el, 'pfand-voll', fertig);
    attr(k.el, 'aria-disabled', !darf() || !auf || fertig);
    txt(k.name, auf ? u.name : '???');
    // Ab hier ist es bekannt (siehe offen() in zahlen.js)
    const noch = u.preis * 0.48 - s.dosen;
    txt(k.wirk, auf ? wirkung(s, key) : `Zeigt sich nach ${zahl(Math.max(1, Math.ceil(noch)))} Dosen`);
    txt(k.preis, fertig ? 'Fertig' : euro(p));
    const fehlt = fertig ? '' : !auf ? 'Preisziel' : kann ? 'Kaufen' : game.geld < p ? `noch ${euro(p - game.geld)}` : '';
    txt(k.fehlt, fehlt);
    anteil(k.geld, fertig ? 1 : game.geld / p);
    // Maschinen verdoppeln sich an Marken, alles andere läuft bis zur höchsten Stufe
    const ziel = u.rate ? meile(s, key) : null, von = u.rate ? [100, 75, 50, 25, 10].find(m => m <= n) ?? 0 : 0;
    const bis = ziel && ziel <= u.max ? ziel : u.max;
    txt(k.stufe, !auf ? '' : fertig ? `Stufe ${n}, voll` : u.rate && ziel ? `Stufe ${n} · ×2 ab ${bis}` : `Stufe ${n} von ${u.max}`);
    anteil(k.meile, fertig ? 1 : (n - von) / (bis - von));
    const label = !auf ? `Unbekanntes Upgrade, Preisziel ${euro(p)}` : `${u.name}, Stufe ${n}, ${wirkung(s, key)}, ${fertig ? '' : `Preis ${euro(p)}, ${kann ? 'jetzt kaufbar' : 'noch nicht kaufbar'}`}`;
    attr(k.el, 'aria-label', label);
  }

  function schluss(s) {
    const fertig = game.phase === 'fertig';
    if (!fertig) { show(ende, false); endeSig = ''; return; }
    if (performance.now() < finale) return; // erst feiern, dann die Karte
    const team = [...game.team ?? []].sort((a, b) => b.dosen - a.dosen);
    const sig = JSON.stringify([game.host, s.runde, s.zeit, team.map(p => [p.id, p.name, p.dosen])]);
    const erst = ende.hidden;
    show(ende, true);
    show(weiter, game.host);
    show(warte, !game.host);
    if (sig !== endeSig) {
      endeSig = sig;
      summe.textContent = `Lieferung ${s.runde + 1}: ${voller(BERG)} Dosen in ${dauer(s.zeit)}.`;
      const rows = team.slice(0, 6), mine = team.find(p => p.id === game.me);
      if (mine && !rows.includes(mine)) rows[5] = mine;
      put(liste, html`${rows.map(p => html`<li class="${p.id === game.me ? 'pfand-ich' : ''}"><span>${p.name ?? nameOf(p.id)}</span><b>${zahl(p.dosen ?? 0)} Dosen</b></li>`)}`);
    }
    if (erst) {
      loslassen();
      menuZu();
      if (game.host && !tippt(document.activeElement)) weiter.focus({ preventScroll: true });
    }
  }

  function draw() {
    const s = game.s, w = Math.min(BERG, game.weg);
    txt(weg, voller(w));
    anteil(bar.firstChild, w / BERG);
    attr(bar, 'aria-valuenow', (w / BERG * 100).toFixed(2));
    txt(rest, prozent(w));
    txt(pct, ` · noch ${voller(BERG - Math.floor(w))} übrig`);

    let nr = 1, m = 100;
    while (m <= w && m < BERG) { m *= 10; nr++; }
    txt(etName, `Etappe ${nr}: ${voller(m)}`);
    txt(etRest, `noch ${voller(Math.max(0, m - Math.floor(w)))}`);
    anteil(etBar, w / m);
    if (marke && nr > marke && !app.calm) lager.animate([{ boxShadow: '0 0 0 3px var(--mint), 0 0 34px var(--mint)' }, {}], { duration: 900 });
    marke = nr;

    txt(geld, euro(game.geld));
    txt(proD, zahl(game.proSek.dosen));
    txt(proE, euro(game.proSek.geld));
    show(runde, s.runde > 0);
    if (s.runde > 0) txt(runde, `Lieferung ${s.runde + 1} · Dauerbonus ×${zahl(bonus(s))}`);

    tabs.forEach((b, i) => {
      const n = gruppe(i).filter(u => zahlbar(s, u.key)).length, punkt = b.lastElementChild;
      attr(b, 'aria-selected', i === tab);
      attr(b, 'tabindex', i === tab ? 0 : -1);
      show(punkt, n);
      txt(punkt, String(n));
      attr(b, 'aria-label', n ? `${GRUPPEN[i][1]}, ${n} kaufbar` : GRUPPEN[i][1]);
    });
    attr(cards, 'aria-labelledby', `pfand-tab-${GRUPPEN[tab][0]}`);
    gruppe(tab).forEach((u, i) => karte(karten[i], u, s));

    show(zu, game.watch);
    show(menue, game.host);
    if (!game.host) show(klapp, false);

    // Kurzer Hinweis für die ersten Griffe
    const neuling = !game.watch && game.phase === 'sammeln' && griffe < 2 && s.dosen < 30;
    show(tipp, neuling);
    if (neuling) txt(tipp, touch ? 'Tipp auf den Berg, um Dosen zu greifen' : 'Klick auf den Berg oder drück die Leertaste');

    schluss(s);
  }

  draw();
  return {
    update(dt) {
      if ((wait += dt) < 0.1) return;
      wait = 0;
      draw();
    },
    dispose() {
      for (const off of offs) off();
      for (const id of timers) clearTimeout(id);
      hud.replaceChildren();
    },
  };
}
