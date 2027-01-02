// Keller-Verräter: schreibt den Spielstand (app.game) aus den Nachrichten des Gastgebers, führt Aktionen aus, sendet den Bus. Vertrag: docs/verrat.md
import { R, mix, weit } from './basis.js';
import { AUFGABEN, STATIONEN, LUKEN, TISCH, MONITOR, REPARATUR, sicht, tuerNahe } from './karte.js';

const FEIN = 50, VERSATZ = 130, SENDE = 1 / 15;

export function createAbgleich(app, erste, send) {
  const { bus, game } = app;
  let sendeIn = 0, sx = 0, sy = 0, welle = -1, sek = 0; // welle: nur Meldungen mit dieser Nummer nimmt der Gastgeber an
  const proben = new Map(); // nr -> letzte Orte [{ at, x, y, f }]
  const ich = () => game.leute.get(game.nr);

  function person(p) {
    let o = game.leute.get(p.nr);
    if (!o) game.leute.set(p.nr, o = { nr: p.nr, x: TISCH.x, y: TISCH.y, links: false, laeuft: false, geist: false, sichtbar: false, inLuke: false });
    return Object.assign(o, { id: p.id, name: p.name, ki: p.ki, farbe: p.farbe, skin: p.skin, lebt: p.lebt, rolle: p.rolle, da: p.da, ich: p.nr === game.nr });
  }
  function take(v) {
    const alt = game.phase, altSab = game.sab?.art ?? null, altZu = new Set(game.zu), altStimmen = game.sitzung?.gestimmt ?? [], altChat = game.sitzung?.chat.at(-1)?.n ?? 0, altFort = game.fortschritt;
    const altFertig = new Set((game.ich?.aufgaben ?? []).filter(a => a.fertig).map(a => a.id));
    Object.assign(game, { me: v.me, nr: v.nr, watch: v.watch, host: v.host, solo: v.solo, regeln: v.regeln, phase: v.phase, rest: v.rest, ich: v.ich, fortschritt: v.fortschritt, glockeAb: v.glockeAb,
      kameraAn: v.kameraAn, sab: v.sab && { ...v.sab }, sabAb: v.sabAb, tuerAb: v.tuerAb ?? {}, sitzung: v.sitzung, rauswurf: v.rauswurf, ende: v.ende, paused: !!v.paused });
    game.zu.clear();
    for (const i of v.zu) game.zu.add(i);
    for (const p of v.leute) person(p);
    for (const nr of [...game.leute.keys()]) if (!v.leute.some(p => p.nr === nr)) { game.leute.delete(nr); proben.delete(nr); }
    if (!game.bereit) { game.bereit = true; send({ a: 'sync' }); bus.emit('stand'); bus.emit('phase', { phase: game.phase, alt: null }); return; }
    if (game.phase !== alt) { app.fenster.zu(); proben.clear(); bus.emit('phase', { phase: game.phase, alt }); if (game.phase === 'ende') bus.emit('ende', game.ende); }
    if ((game.sab?.art ?? null) !== altSab) bus.emit('sabotage', { art: game.sab?.art ?? altSab, an: !!game.sab });
    const neuZu = [...game.zu].some(i => !altZu.has(i)), neuAuf = [...altZu].some(i => !game.zu.has(i));
    if (neuZu || neuAuf) bus.emit('tuer', { zu: neuZu });
    for (const a of game.ich?.aufgaben ?? []) if (a.fertig && !altFertig.has(a.id)) bus.emit('aufgabe', { id: a.id, art: AUFGABEN[a.id].art });
    if (game.fortschritt !== altFort) bus.emit('fortschritt', { wert: game.fortschritt });
    for (const nr of game.sitzung?.gestimmt ?? []) if (!altStimmen.includes(nr) && alt === 'sitzung') bus.emit('stimme', { nr });
    for (const c of (game.sitzung?.chat ?? []).filter(c => c.n > altChat)) bus.emit('chat', c);
    if (!ich()?.lebt && !game.watch) app.fenster.name === 'kamera' && app.fenster.zu();
  }

  function rahmen(e) {
    const at = performance.now(), da = new Set();
    for (let i = 0; i < e.p.length; i += 4) {
      const nr = e.p[i], o = game.leute.get(nr), x = e.p[i + 1] / FEIN, y = e.p[i + 2] / FEIN, f = e.p[i + 3];
      da.add(nr);
      if (!o) continue;
      o.geist = !!(f & 4); o.inLuke = !!(f & 8);
      if (nr === game.nr) { o.sichtbar = true; if (e.w !== welle) setz(x, y, e.w); /* der Gastgeber hat die Figur versetzt */ continue; }
      const l = proben.get(nr) ?? proben.set(nr, []).get(nr);
      if (!o.sichtbar || (l.length && Math.hypot(l.at(-1).x - x, l.at(-1).y - y) > 3)) { l.length = 0; o.x = x; o.y = y; }
      l.push({ at, x, y, f });
      if (l.length > 8) l.shift();
      o.sichtbar = true;
    }
    for (const o of game.leute.values()) if (!da.has(o.nr)) o.sichtbar = false;
    game.saecke = e.s.map(([id, nr, x, y]) => ({ id, nr, x: x / FEIN, y: y / FEIN }));
    game.kameras = e.c?.map(l => { const out = []; for (let i = 0; i < l.length; i += 4) out.push({ nr: l[i], x: l[i + 1] / FEIN, y: l[i + 2] / FEIN, laeuft: !!(l[i + 3] & 1), links: !!(l[i + 3] & 2) }); return out; }) ?? null;
  }
  function setz(x, y, w) { const m = ich(); welle = w; sx = x; sy = y; if (m) { m.x = x; m.y = y; } }
  function event(e) {
    if (e.k === 'verrat') return rahmen(e);
    if (e.k === 'verrat-ort') return setz(e.x, e.y, e.w);
    if (e.k === 'verrat-sack') bus.emit('sack', { nr: e.nr, von: e.von, x: e.x, y: e.y, ich: e.nr === game.nr, vonMir: e.von === game.nr });
    if (e.k === 'verrat-luke') bus.emit('luke', { id: e.id, rein: e.rein, nr: e.nr, ich: e.nr === game.nr });
    if (e.k === 'verrat-spuk') { if (e.art === 'nein') game.spukNein = game.zeit + 2.5; else bus.emit('spuk', { art: e.art, x: e.x, y: e.y, raum: e.raum, tuer: e.tuer }); }
    if (e.k === 'verrat-sack' && e.nr === game.nr) app.fenster.zu();
  }

  // ---- Was kann ich hier tun? ----
  function nah() {
    const n = game.nah, m = ich(), i = game.ich;
    n.nutzen = n.melden = n.einsacken = n.luke = n.tuer = null;
    if (!m || !i || game.phase !== 'spiel') return;
    const verraeter = i.rolle === 'verraeter';
    if (i.luke !== null) { n.luke = i.luke; return; }
    let best = R.nutzen;
    const probe = (o, d, t) => { if (d < best) { best = d; n.nutzen = t; } };
    if (!verraeter) for (const a of i.aufgaben) if (!a.fertig) { const s = STATIONEN[AUFGABEN[a.id].orte[a.i]]; probe(s, weit(m, s), { typ: 'aufgabe', s: s.id, art: s.art, schritt: a.i }); }
    if (!m.lebt) { const t = tuerNahe(m.x, m.y, R.spukTuer); n.tuer = t && !game.zu.has(t.id) ? t.id : null; return; }
    if (game.sab) REPARATUR[game.sab.art].forEach((o, k) => { if (!game.sab.ok[k] && weit(m, o) < R.nutzen) { best = 0; n.nutzen = { typ: 'reparatur', art: game.sab.art, i: k }; } });
    probe(MONITOR, weit(m, MONITOR), { typ: 'kamera' });
    if (!n.nutzen && weit(m, TISCH) < R.glocke) n.nutzen = { typ: 'glocke', geht: i.knopf > 0 && !game.glockeAb && game.sab?.art !== 'heizung' };
    let d = R.melden;
    for (const s of game.saecke) if (weit(m, s) < d && sicht(m.x, m.y, s.x, s.y, game.zu)) { d = weit(m, s); n.melden = s.id; }
    if (!verraeter) return;
    d = R.sack;
    for (const o of game.leute.values()) if (o !== m && o.sichtbar && o.lebt && !o.geist && o.rolle !== 'verraeter' && weit(m, o) < d) { d = weit(m, o); n.einsacken = o.nr; }
    for (const l of LUKEN) if (weit(m, l) < R.luke) n.luke = l.id;
  }
  const TAT = {
    nutzen() {
      const t = game.nah.nutzen;
      if (!t) return;
      if (t.typ === 'aufgabe') { send({ a: 'auf', s: t.s }); bus.emit('auf', { typ: 'aufgabe', s: t.s, art: t.art, schritt: t.schritt }); }
      if (t.typ === 'reparatur') { send({ a: 'auf', s: -1 - t.i }); bus.emit('auf', { typ: 'reparatur', art: t.art, i: t.i }); }
      if (t.typ === 'kamera') { send({ a: 'kamera', an: true }); bus.emit('auf', { typ: 'kamera' }); }
      if (t.typ === 'glocke' && t.geht) send({ a: 'glocke' });
    },
    // id: ein angeklickter Sack. Ohne id der nächste in Reichweite
    melden({ id }) {
      const m = ich(), s = id !== undefined && game.ich?.lebt && game.ich.luke === null && game.phase === 'spiel' ? game.saecke.find(o => o.id === id) : null;
      if (!s) { if (id === undefined && game.nah.melden !== null) send({ a: 'melde', id: game.nah.melden }); return; }
      if (weit(m, s) < R.melden && sicht(m.x, m.y, s.x, s.y, game.zu)) send({ a: 'melde', id }); else game.zuWeit = game.zeit + 2;
    },
    einsacken() { if (game.nah.einsacken !== null && !game.ich.sackAb) send({ a: 'sack', nr: game.nah.einsacken }); },
    luke() { if (game.ich?.rolle !== 'verraeter' || game.nah.luke === null) return; send({ a: 'luke', id: game.ich.luke === null ? game.nah.luke : null }); },
    licht() { if (game.ich?.spuk && !game.ich.spukAb) send({ a: 'spuk', art: 'licht' }); },
    knarren() { if (game.ich?.spuk && !game.ich.spukAb && game.nah.tuer !== null) send({ a: 'spuk', art: 'knarren' }); },
    sabotage() { if (game.ich?.rolle === 'verraeter' && game.phase === 'spiel') bus.emit('auf', { typ: 'sabotage' }); },
  };
  const stopps = [
    bus.on('ui:tat', e => { if (!game.paused && Object.hasOwn(TAT, e.was)) TAT[e.was](e); }),
    bus.on('ui:sende', e => send(e)),  // alles, was der Gastgeber versteht, siehe docs/verrat.md
    bus.on('fenster', e => { if (!e.auf) { send({ a: 'auf', s: null }); if (e.name === 'kamera') send({ a: 'kamera', an: false }); } }),
  ];
  const wach = () => { if (!document.hidden) send({ a: 'sync' }); };
  document.addEventListener('visibilitychange', wach);

  return {
    take, event,
    update(dt) {
      const ms = dt * 1000, zurueck = (o, k) => { if (o[k]) o[k] = Math.max(0, o[k] - ms); };
      for (const k of ['rest', 'glockeAb', 'sabAb']) zurueck(game, k);
      if (game.ich) { zurueck(game.ich, 'sackAb'); zurueck(game.ich, 'spukAb'); }
      if (game.sab) zurueck(game.sab, 'rest');
      if (game.sitzung) zurueck(game.sitzung, 'redenRest');
      for (const k in game.tuerAb) zurueck(game.tuerAb, k);
      const s = game.phase === 'sitzung' ? Math.ceil(game.rest / 1000) : 0;
      if (s !== sek) { sek = s; if (s > 0 && s <= 10) bus.emit('sekunde', { sec: s }); }
      const t = performance.now() - VERSATZ;
      for (const [nr, l] of proben) {
        const o = game.leute.get(nr);
        if (!o || !l.length) continue;
        let i = l.length - 1;
        while (i > 0 && l[i].at > t) i--;
        const a = l[i], b = l[i + 1] ?? a, k = b === a ? 1 : Math.max(0, Math.min(1, (t - a.at) / (b.at - a.at || 1)));
        o.x = mix(a.x, b.x, k); o.y = mix(a.y, b.y, k); o.laeuft = !!(b.f & 1); o.links = !!(b.f & 2);
      }
      const m = ich();
      if (m) { m.sichtbar = true; m.geist = !m.lebt; if (game.ich?.luke !== null && game.ich) m.laeuft = false; }
      sendeIn -= dt;
      if (m && welle >= 0 && sendeIn <= 0 && Math.hypot(m.x - sx, m.y - sy) > 0.01) { sendeIn = SENDE; sx = m.x; sy = m.y; send({ a: 'p', x: Math.round(m.x * 100) / 100, y: Math.round(m.y * 100) / 100, w: welle }); }
      // Schritte: eigene und sichtbare, etwa alle 1,3 Einheiten je Figur
      for (const o of game.leute.values()) {
        if (o.px !== undefined && o.sichtbar && !o.geist) { o.strecke = (o.strecke ?? 0) + Math.min(0.5, Math.hypot(o.x - o.px, o.y - o.py)); if (o.strecke > 1.3) { o.strecke = 0; bus.emit('schritt', { nr: o.nr, x: o.x, y: o.y, ich: o.nr === game.nr }); } }
        o.px = o.x; o.py = o.y;
      }
      nah();
    },
    dispose() { stopps.forEach(f => f()); document.removeEventListener('visibilitychange', wach); },
  };
}
