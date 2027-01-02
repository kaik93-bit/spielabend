// Keller-Verräter: Bauplan für Verräter, Warnung für alle, Sicherungsbrett und Ventilrad zum Reparieren. Vertrag: docs/verrat.md
import { R, klemm, naeher } from './basis.js';
import { W, H, KACHEL, RAEUME, TUEREN, REPARATUR, raumBei } from './karte.js';

const AMPERE = [6, 10, 16, 25, 35];
const STEMPEL = 750;                       // so lange bleibt „Repariert“ stehen
const UMDREHUNGEN = 2.5, HALTEN = 1.5;     // Ventil: so weit drehen, so viele Sekunden halten
const MIT_TUER = RAEUME.filter(r => TUEREN.some(t => t.raum === r.id) && r.id !== 'zentrale');
const SYMBOL = {
  strom: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h8M9 3v4M15 3v4M6 7h12v5a6 6 0 0 1-12 0zM12 18v3M3 21 21 3"/></svg>',
  heizung: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v11M9 9v11M14 9v11M19 9v11M2 12h20M2 17h20M7 6q-2-1.500 0-3M12 6q-2-1.500 0-3M17 6q-2-1.500 0-3"/></svg>',
};
const NAME = { strom: 'Strom aus', heizung: 'Heizung überdrehen' };
const sek = ms => Math.ceil(ms / 1000);

export function createSabotage(app) {
  const { bus, game, fenster, hudRoot } = app;
  let plan = null, geraet = null;          // offenes Fenster: Bauplan oder Reparatur
  const txt = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  const attr = (el, n, v) => { v = String(v); if (el.getAttribute(n) !== v) el.setAttribute(n, v); };
  const stil = (el, n, v) => { if (el.style.getPropertyValue(n) !== v) el.style.setProperty(n, v); };
  const klang = was => bus.emit('klang', { was });
  const zurueck = () => app.canvas.focus?.({ preventScroll: true });

  // ---- Warnung für alle ----
  const warn = document.createElement('div');
  warn.className = 'verrat-warn'; warn.hidden = true;
  warn.innerHTML = '<span class="verrat-warn-bild"></span><div><b></b><p></p></div><span class="verrat-warn-pfeil" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 20 20 12 15.500 4 20Z"/></svg><em></em></span><span class="verrat-nurlesen" role="status"></span>';
  hudRoot.append(warn);
  const [wBild, wText, wPfeil, wSagt] = warn.children, [wTitel, wOrt] = wText.children, pfeil = wPfeil.firstElementChild, meter = wPfeil.lastElementChild;
  let warnArt = '';
  function warne() {
    const s = game.sab, an = !!s && game.phase === 'spiel';
    if (warn.hidden === an) warn.hidden = !an;
    if (!an) { if (warnArt) { warnArt = ''; txt(wSagt, ''); } return; }
    if (warnArt !== s.art) {
      warnArt = s.art; warn.dataset.art = s.art; wBild.innerHTML = SYMBOL[s.art];
      txt(wSagt, s.art === 'strom' ? 'Stromausfall. Repariert das Sicherungsbrett im Stromkeller.' : 'Heizungsalarm. Dreht beide Ventile zu.');
    }
    const t = sek(s.rest), eng = s.art === 'heizung' && t <= 15;
    txt(wTitel, s.art === 'strom' ? 'Stromausfall!' : `Die Heizung kocht! ${t} s`);
    if (warn.dataset.eng !== String(eng)) warn.dataset.eng = eng;
    // Nächster offener Ort
    const m = game.watch ? null : game.leute.get(game.nr), orte = REPARATUR[s.art];
    let ziel = null, d = Infinity, offen = 0;
    for (let i = 0; i < orte.length; i++) {
      if (s.ok[i]) continue;
      offen++;
      const e = m ? Math.hypot(orte[i].x - m.x, orte[i].y - m.y) : 0;
      if (e < d) { d = e; ziel = orte[i]; }
    }
    if (!ziel) return;
    const wo = raumBei(ziel.x, ziel.y)?.name ?? 'Keller';
    txt(wOrt, s.art === 'strom' ? `Sicherungsbrett, ${wo}` : offen > 1 ? `2 Ventile offen, nächstes: ${wo}` : `Noch 1 Ventil: ${wo}`);
    if (wPfeil.hidden === !!m) wPfeil.hidden = !m;
    if (!m) return;
    stil(pfeil, 'rotate', Math.round((Math.atan2(ziel.y - m.y, ziel.x - m.x) * 180 / Math.PI + 90) / 6) * 6 + 'deg');
    txt(meter, d < R.nutzen ? 'hier' : Math.round(d) + ' m');
  }

  // ---- Bauplan: nur für Verräter ----
  function grundriss(cv) {
    const k = 12, c = cv.getContext('2d'), p = new Path2D();
    cv.width = W * k; cv.height = H * k;
    c.scale(k, k);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (KACHEL[y * W + x]) p.rect(x, y, 1.02, 1.02);
    c.lineJoin = 'round';
    c.strokeStyle = '#4b3321'; c.lineWidth = 0.9; c.stroke(p);
    c.fillStyle = '#e6d3a8'; c.fill(p);
    c.save(); c.clip(p);
    c.strokeStyle = 'rgba(75,51,33,.16)'; c.lineWidth = 0.08; c.beginPath();
    for (let x = -H; x < W; x += 1.2) { c.moveTo(x, H); c.lineTo(x + H, 0); }
    c.stroke(); c.restore();
  }
  function oeffnePlan() {
    if (game.ich?.rolle !== 'verraeter' || game.phase !== 'spiel') return;
    const el = fenster.auf('sabotage', () => { plan = null; zurueck(); }, { frei: true });
    el.innerHTML = `<section class="verrat-bauplan" role="dialog" aria-label="Geheimer Bauplan">
      <header><h2>Geheimer Bauplan</h2><p>Nur du siehst das</p><button type="button" class="verrat-schliess" aria-label="Schließen">&#10005;</button></header>
      <div class="verrat-gross">${['strom', 'heizung'].map((a, i) => `<button type="button" data-was="${a}"><kbd>${i + 1}</kbd>${SYMBOL[a]}<span><b>${NAME[a]}</b><em></em></span></button>`).join('')}</div>
      <div class="verrat-riss"><canvas aria-hidden="true"></canvas>${MIT_TUER.map((r, i) => `<button type="button" data-raum="${r.id}" style="left:${r.x / W * 100}%;top:${r.y / H * 100}%;width:${r.w / W * 100}%;height:${r.h / H * 100}%"><kbd>${i + 3}</kbd><b>${r.name}</b><em></em></button>`).join('')}</div>
    </section>`;
    grundriss(el.querySelector('canvas'));
    const knoepfe = [...el.querySelectorAll('[data-was],[data-raum]')].map(b => ({ b, art: b.dataset.was, raum: b.dataset.raum, em: b.querySelector('em') }));
    el.querySelector('.verrat-schliess').addEventListener('click', () => fenster.zu());
    for (const k of knoepfe) k.b.addEventListener('click', () => druecke(k));
    plan = { knoepfe };
    zeigePlan();
  }
  function druecke(k) {
    if (game.paused || k.b.getAttribute('aria-disabled') === 'true') return;
    if (k.raum) return bus.emit('ui:sende', { a: 'sabotage', art: 'tueren', raum: k.raum });
    bus.emit('ui:sende', { a: 'sabotage', art: k.art });
    fenster.zu();
  }
  function zeigePlan() {
    for (const k of plan.knoepfe) {
      let t, rest = 0, ganz = 1, an = false;
      if (k.raum) {
        rest = game.tuerAb[k.raum] ?? 0; ganz = R.tuer + R.tuerAb; an = rest > R.tuerAb;
        t = game.sab?.art === 'heizung' ? 'Alarm läuft' : an ? `zu, ${sek(rest - R.tuerAb)} s` : rest > 0 ? `${sek(rest)} s` : 'Türen zu';
      } else {
        an = game.sab?.art === k.art; rest = game.sabAb; ganz = R.sabotageAb;
        t = an ? 'läuft gerade' : game.sab ? 'eins nach dem anderen' : rest > 0 ? `noch ${sek(rest)} s` : k.art === 'strom' ? 'Alle sehen kaum noch was' : `${R.heizung / 1000} s Zeit zum Reparieren`;
      }
      const geht = !an && rest <= 0 && (k.raum ? game.sab?.art !== 'heizung' : !game.sab);
      txt(k.em, t); attr(k.b, 'aria-disabled', !geht); attr(k.b, 'data-an', an);
      stil(k.b, '--voll', geht || an ? '0%' : Math.round(klemm(rest / ganz, 0, 1) * 50) * 2 + '%');
    }
  }

  // ---- Reparatur: gemeinsamer Rahmen ----
  const RAHMEN = { strom: ['Sicherungsbrett', 'Von schwach nach stark einschalten', strom], heizung: ['Ventil zudrehen', 'Im Uhrzeigersinn drehen, dann halten', ventil] };
  function oeffneGeraet({ art, i }) {
    const was = RAHMEN[art];
    if (!was || !game.sab || game.sab.art !== art || game.sab.ok[i]) return;
    if (geraet && geraet.art === art && geraet.i === i) { geraet.seit = 0; return; } // Taste noch einmal: der Gastgeber misst neu
    const el = fenster.auf('reparatur', () => { geraet?.stopp.abort(); geraet = null; zurueck(); });
    el.innerHTML = `<section class="verrat-werk verrat-werk-${art}${app.calm ? ' verrat-still' : ''}" role="dialog" aria-label="${was[0]}" tabindex="-1">
      <header><div><h2>${was[0]}</h2><p aria-live="polite">${was[1]}</p></div><button type="button" class="verrat-schliess" aria-label="Schließen">&#10005;</button></header><div class="verrat-werkfeld"></div></section>`;
    const kasten = el.firstElementChild, stopp = new AbortController();
    geraet = { art, i, seit: 0, kasten, stopp, geloest: false, gesendet: false, bleibt: 0, tipp: kasten.querySelector('p'), lauf: null };
    bus.emit('ui:sende', { a: 'auf', s: -1 - i }); // das Schließen eines anderen Fensters hat die Meldung sonst gelöscht
    kasten.querySelector('.verrat-schliess').addEventListener('click', () => fenster.zu());
    geraet.lauf = was[2](kasten.querySelector('.verrat-werkfeld'), geraet, { signal: stopp.signal });
    if (!kasten.contains(document.activeElement)) kasten.focus({ preventScroll: true });
  }
  function stempel(t, gut = true) {
    if (!geraet || geraet.bleibt) return;
    geraet.geloest = true; geraet.bleibt = STEMPEL;
    const s = document.createElement('div');
    s.className = 'verrat-marke'; s.innerHTML = '<b></b>'; s.firstElementChild.textContent = t; s.setAttribute('role', 'status');
    geraet.kasten.append(s);
    if (gut) klang('fertig');
  }
  function laufGeraet(dt) {
    const g = geraet;
    g.seit += dt * 1000;
    if (!g.geloest && (!game.sab || game.sab.art !== g.art || game.sab.ok[g.i])) return stempel('Schon repariert', false);
    if (!g.geloest) return g.lauf?.(dt);
    if (g.gut && !g.gesendet) { // erst wenn der Gastgeber es auch glaubt
      if (g.seit < R.aufgabeMin + 150) return;
      g.gesendet = true;
      bus.emit('ui:sende', { a: 'repariere', i: g.i });
    }
    if ((g.bleibt -= dt * 1000) <= 0) fenster.zu();
  }
  const geschafft = t => { geraet.gut = true; stempel(t); };

  // Porzellansicherungen: von der schwächsten zur stärksten einschalten
  function strom(feld, g, o) {
    const reihe = [...AMPERE];
    do for (let i = reihe.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [reihe[i], reihe[j]] = [reihe[j], reihe[i]]; } while (reihe.every((a, i) => a === AMPERE[i]));
    feld.innerHTML = `<div class="verrat-birne" aria-hidden="true"><i></i></div><div class="verrat-sicherungen">${reihe.map(a => `<button type="button" data-a="${a}" aria-pressed="false" aria-label="${a} Ampere"><i></i><b>${a}<small>A</small></b></button>`).join('')}</div>`;
    const knoepfe = [...feld.querySelectorAll('button')], birne = feld.firstElementChild;
    let an = 0, rot = 0;
    const zeig = () => { for (const b of knoepfe) attr(b, 'aria-pressed', AMPERE.indexOf(+b.dataset.a) < an); stil(birne, '--hell', String(an / AMPERE.length)); };
    for (const b of knoepfe) b.addEventListener('click', () => {
      if (g.geloest || game.paused || AMPERE.indexOf(+b.dataset.a) < an) return;
      if (+b.dataset.a === AMPERE[an]) {
        an++; klang('hebel'); zeig();
        if (an === AMPERE.length) { txt(g.tipp, 'Licht!'); geschafft('Strom ist da'); } else txt(g.tipp, `Gut, jetzt die nächststärkere`);
      } else {
        an = Math.max(0, an - 1); rot = 0.4; b.classList.add('verrat-zustark'); klang('falsch'); zeig();
        txt(g.tipp, `Zu stark! Erst kommt ${AMPERE[an]} A`);
      }
    }, o);
    addEventListener('keydown', e => {
      const r = { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1 }[e.code];
      if (!r || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault();
      const i = knoepfe.indexOf(document.activeElement);
      knoepfe[i < 0 ? 0 : (i + r + knoepfe.length) % knoepfe.length].focus();
    }, o);
    knoepfe[0].focus({ preventScroll: true });
    return dt => { if (rot > 0 && (rot -= dt) <= 0) for (const b of knoepfe) b.classList.remove('verrat-zustark'); };
  }

  // Ventilrad mit Druckuhr. Loslassen lässt den Druck wieder steigen.
  function ventil(feld, g, o) {
    const speichen = [0, 60, 120].map(w => `<path d="M100 26V174" transform="rotate(${w} 100 100)"/>`).join('');
    feld.innerHTML = `<div class="verrat-kessel"><svg class="verrat-uhr" viewBox="0 0 200 120" role="img" aria-label="Druckuhr"><path class="u0" d="M20 108A80 80 0 0 1 180 108Z"/><path class="u1" d="M34 104A66 66 0 0 1 54 56"/><path class="u2" d="M58 53A66 66 0 0 1 112 39"/><path class="u3" d="M117 40A66 66 0 0 1 166 104"/><g class="zeiger"><path d="M97 106 100 50 103 106Z"/><circle cx="100" cy="106" r="8"/></g></svg>
      <div class="verrat-rad" role="slider" tabindex="0" aria-label="Ventilrad, rechte Pfeiltaste halten" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><svg viewBox="0 0 200 200" aria-hidden="true"><g class="dreht"><circle class="r0" cx="100" cy="100" r="80"/><circle class="r1" cx="100" cy="100" r="80"/><g class="r2">${speichen}</g><circle class="r3" cx="100" cy="100" r="21"/><path class="r4" d="M100 90V110M90 100H110"/><circle class="r5" cx="100" cy="20" r="9"/></g></svg></div>
      <div class="verrat-halten" aria-hidden="true"><i></i></div></div>`;
    const rad = feld.querySelector('.verrat-rad'), dreht = feld.querySelector('.dreht'), zeiger = feld.querySelector('.zeiger'), halten = feld.querySelector('.verrat-halten i');
    let zeigerNr = null, alt = 0, mx = 0, my = 0, taste = false, zu = 0, winkel = 0, zeig = 0, halt = 0, rast = 0;
    const dazu = w => {                                   // w in Umdrehungen
      if (g.geloest || game.paused) return;
      const neu = klemm(zu + w / UMDREHUNGEN, 0, 1);
      winkel += (neu - zu) * UMDREHUNGEN * 360;
      zu = neu;
      const r = Math.floor(zu * 12);
      if (r !== rast) { rast = r; klang('zupf'); }
    };
    rad.addEventListener('pointerdown', e => {
      if (zeigerNr !== null || e.button > 0) return;
      const r = rad.getBoundingClientRect();
      zeigerNr = e.pointerId; mx = r.left + r.width / 2; my = r.top + r.height / 2; alt = Math.atan2(e.clientY - my, e.clientX - mx);
      try { rad.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ }
    }, o);
    rad.addEventListener('pointermove', e => {
      if (e.pointerId !== zeigerNr) return;
      const w = Math.atan2(e.clientY - my, e.clientX - mx);
      let d = w - alt; alt = w;
      if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
      dazu(klemm(d, -0.9, 0.9) / (Math.PI * 2));          // quer über die Nabe wischen dreht nicht durch
    }, o);
    const los = e => { if (e.pointerId === zeigerNr) zeigerNr = null; };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) rad.addEventListener(n, los, o);
    const T = new Set(['ArrowRight', 'KeyD', 'Space', 'Enter']);
    addEventListener('keydown', e => { if (!T.has(e.code) || e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.('.verrat-schliess')) return; e.preventDefault(); taste = true; }, o);
    addEventListener('keyup', e => { if (T.has(e.code)) taste = false; }, o);
    addEventListener('blur', () => { taste = false; zeigerNr = null; }, o);
    rad.focus({ preventScroll: true });
    return dt => {
      const fest = taste || zeigerNr !== null;
      if (taste) dazu(0.75 * dt);
      if (!fest && zu > 0) { const neu = Math.max(0, zu - 0.16 * dt); winkel -= (zu - neu) * UMDREHUNGEN * 360; zu = neu; }
      halt = zu >= 0.995 && fest ? halt + dt : Math.max(0, halt - dt * 2);
      zeig = naeher(zeig, zu, 9, dt);
      const zittern = app.calm ? 0 : Math.sin(game.zeit * 40) * 2.5 * (1 - zeig);
      dreht.setAttribute('transform', `rotate(${winkel.toFixed(1)} 100 100)`);
      zeiger.setAttribute('transform', `rotate(${(72 - 142 * zeig + zittern).toFixed(1)} 100 106)`);
      halten.style.transform = `scaleX(${klemm(halt / HALTEN, 0, 1).toFixed(3)})`;
      attr(rad, 'aria-valuenow', Math.round(zu * 10) * 10);
      txt(g.tipp, zu >= 0.995 ? fest ? 'Festhalten!' : 'Nicht loslassen!' : zu > 0.02 && !fest ? 'Der Druck steigt wieder' : 'Im Uhrzeigersinn drehen, dann halten');
      if (halt >= HALTEN) geschafft('Ventil ist zu');
    };
  }

  const taste = e => {
    if (!plan || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code), k = n && plan.knoepfe[n[1] - 1];
    if (k) { e.preventDefault(); druecke(k); }
  };
  addEventListener('keydown', taste);
  const stopps = [bus.on('auf', e => { if (e.typ === 'sabotage') oeffnePlan(); else if (e.typ === 'reparatur') oeffneGeraet(e); })];

  return {
    update(dt) {
      warne();
      if (plan) zeigePlan();
      if (geraet) laufGeraet(dt);
    },
    dispose() { stopps.forEach(f => f()); removeEventListener('keydown', taste); geraet?.stopp.abort(); geraet = plan = null; warn.remove(); },
  };
}
