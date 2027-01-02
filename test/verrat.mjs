// Keller-Verräter: Regeln des Gastgebers mit simulierter Uhr, ohne Netz und Bild. Sucht Lecks, Betrug und Sackgassen.
// Aufruf: node test/verrat.mjs [Teil des Abschnittsnamens]. Alle Fehler werden gesammelt, am Ende steht die Liste.
let uhr = Date.parse('2026-12-31T20:00:00');
const START_UHR = uhr, echt = performance.now.bind(performance);
Date.now = () => Math.floor(uhr);
performance.now = () => uhr - START_UHR;
globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };

const { R, FARBEN, createBus, weit } = await import('../js/verrat/basis.js');
const K = await import('../js/verrat/karte.js');
const { STATIONEN, AUFGABEN, LUKEN, TUEREN, RAEUME, START, TISCH, MONITOR, KAMERAS, REPARATUR, W, H, bewege, sicht, weg, raumBei } = K;
const { create, REGELN } = await import('../js/verrat/regeln.js');
const { SKINS } = await import('../js/verrat/skins.js');
const { createAbgleich } = await import('../js/verrat/abgleich.js');

let zahl = 0;
const schlecht = new Map();
const check = (ok, was, mehr = '') => { zahl++; if (!ok) { const e = schlecht.get(was) ?? [0, String(mehr).slice(0, 220)]; e[0]++; schlecht.set(was, e); } return !!ok; };
const gleich = (a, b, was) => { const x = JSON.stringify(a), y = JSON.stringify(b); let i = 0; while (x !== y && x?.[i] === y?.[i]) i++; return check(x === y, was, `${x?.slice(Math.max(0, i - 50), i + 60)}  <>  ${y?.slice(Math.max(0, i - 50), i + 60)}`); };
const alterFehler = console.error;
console.error = (...a) => check(false, 'console.error', a.map(x => x?.stack ?? x).join(' '));
const wuerfel = n => Math.floor(Math.random() * n), eins = l => l[wuerfel(l.length)], klon = v => JSON.parse(JSON.stringify(v));

// ---- Ein Raum mit echten Spielern p1, p2, ... ----
function raum(n = 6, settings = {}, alt = null) {
  const r = { da: Array.from({ length: n }, (_, i) => 'p' + (i + 1)), post: new Map(), punkte: new Map(), fertig: 0, updates: 0, ticks: [] };
  r.ctx = {
    now: () => uhr, online: () => [...r.da], isOnline: id => r.da.includes(id), name: id => 'Name ' + id, isBot: () => false, fig: () => ({ c: 2 }), hostId: 'p1',
    every: (ms, fn) => r.ticks.push(fn), phase() {}, left: () => 0, update() { r.updates++; }, emit(e) { check(false, 'ctx.emit geht an alle und verrät zu viel', JSON.stringify(e)); },
    to(id, e) { if (!r.da.includes(id)) return; (r.post.get(id) ?? r.post.set(id, []).get(id)).push(klon(e)); },
    score: (id, p) => r.punkte.set(id, (r.punkte.get(id) ?? 0) + p), finish() { r.fertig++; },
  };
  r.run = create(r.ctx, { verraeter: 1, ki: 0, aufgaben: 3, abkling: 20, stimmzeit: 30, ...settings }, alt);
  Object.defineProperties(r, Object.getOwnPropertyDescriptors({ // die Getter müssen Getter bleiben
    lauf(ms) { for (let t = 0; t < ms; t += R.takt) { uhr += R.takt + 1e-7; r.ticks.forEach(f => f()); } },
    get s() { return r.run.save(); },                       // men darin sind die echten Objekte, also auch zum Verschieben
    m: id => r.s.men.find(m => m.id === id), nr: nr => r.s.men.find(m => m.nr === nr),
    tu: (m, e) => r.run.act(m.id ?? m, e), sicht: m => klon(r.run.view(m.id ?? m)),
    stelle(m, o) { [m.x, m.y] = Array.isArray(o) ? o : [o.x, o.y]; return m; },
    get boese() { return r.s.men.filter(m => m.rolle === 'verraeter'); }, get brave() { return r.s.men.filter(m => m.rolle === 'kind' && m.dabei); },
    bis(p, max = 120000) { for (let t = 0; t < max && r.s.phase !== p; t += R.takt) r.lauf(1); return check(r.s.phase === p, 'Phase ' + p + ' kommt', 'steht in ' + r.s.phase); },
    spiel() { r.tu('p1', { a: 'start' }); check(r.s.phase === 'rollen', 'Start führt zu den Rollen', r.s.phase); r.bis('spiel'); return r; },
    neu() { const a = raum(0, {}, klon(r.s)); a.da.push(...r.da); return a; }, // Übergabe: gleicher Stand beim nächsten Gastgeber
    rahmen(m) { r.post.set(m.id, []); r.lauf(70); return r.post.get(m.id).filter(e => e.k === 'verrat').at(-1); },
  }));
  return r;
}
const sitzt = m => { if (K.KACHEL[(m.y | 0) * W + (m.x | 0)] !== 1) return false; const [x, y] = bewege(m.x, m.y, 0, 0, null); return Math.hypot(x - m.x, y - m.y) < 0.03; };
// Freier Platz nahe o, von dem aus alles in Reichweite ist und den man vom Stammtisch aus erreicht
const platzCache = new Map();
function platz(o, r = R.nutzen) {
  const key = `${o.x},${o.y},${r}`;
  if (platzCache.has(key)) return platzCache.get(key);
  let best = null, d = r;
  for (let y = o.y - r; y <= o.y + r; y += 0.1) for (let x = o.x - r; x <= o.x + r; x += 0.1) {
    const e = Math.hypot(x - o.x, y - o.y);
    if (e < d && sitzt({ x, y }) && weg(...START[0], x, y).length) { d = e; best = [x, y]; }
  }
  platzCache.set(key, best);
  return best;
}
const loese = (r, m, s) => { r.stelle(m, platz(STATIONEN[s])); r.tu(m, { a: 'auf', s }); r.lauf(R.aufgabeMin + 60); r.tu(m, { a: 'fertig', s }); };
const bereitZumSack = m => { m.sackAb = 0; };
const laeute = (r, m) => { r.stelle(m, platz(TISCH, R.glocke)); r.tu(m, { a: 'glocke' }); };
const freiRaus = r => r.s.men.forEach((m, i) => r.stelle(m, START[i % START.length]));

const TEILE = {
  'Karte ist erreichbar'() {
    for (const s of START) { check(sitzt({ x: s[0], y: s[1] }), 'Startplatz ist frei', s); check(weg(...START[0], ...s).length || s === START[0], 'Startplatz ist erreichbar', s); }
    for (const s of STATIONEN) check(platz(s), 'Station ist erreichbar', JSON.stringify(s));
    for (const l of LUKEN) check(sitzt(l) && platz(l, R.luke), 'Luke ist frei und erreichbar', JSON.stringify(l));
    for (const [art, l] of Object.entries(REPARATUR)) for (const o of l) check(platz(o), 'Reparatur ist erreichbar', art + JSON.stringify(o));
    check(platz(MONITOR), 'Überwachung ist erreichbar'); check(platz(TISCH, R.glocke), 'Glocke ist erreichbar');
    for (const r of RAEUME) check(r.id === 'zentrale' || TUEREN.some(t => t.raum === r.id), 'Raum hat Türen', r.id);
    for (const a of AUFGABEN) check(a.orte.length && a.orte.every(o => STATIONEN[o]), 'Aufgabe hat Orte', a.id);
  },

  'Lobby und Regeln'() {
    const r = raum(3, { verraeter: 99, ki: 'x', aufgaben: null });
    check(r.s.men.length >= 4, 'mindestens vier Leute', r.s.men.length);
    for (const [k, v] of Object.entries(r.s.regeln)) check(REGELN[k].includes(v), 'kaputte Einstellung wird ersetzt', k);
    r.tu('p2', { a: 'regel', r: 'ki', v: 7 }); check(r.s.regeln.ki !== 7, 'nur der Gastgeber stellt Regeln ein');
    r.tu('p2', { a: 'start' }); check(r.s.phase === 'lobby', 'nur der Gastgeber startet');
    r.tu('p2', { a: 'ende' }); check(!r.fertig, 'nur der Gastgeber beendet');
    r.tu('p1', { a: 'regel', r: 'ki', v: 0 }); check(r.s.men.length === 4, 'KI füllt auf vier auf', r.s.men.length);
    r.tu('p1', { a: 'regel', r: 'ki', v: 7 }); check(r.s.men.length === 10, 'sieben KI dazu', r.s.men.length);
    r.tu('p2', { a: 'farbe', i: r.m('p3').farbe }); check(r.m('p2').farbe !== r.m('p3').farbe, 'vergebene Farbe bleibt vergeben');
    const ki = r.s.men.find(m => m.ki); r.tu('p2', { a: 'farbe', i: ki.farbe });
    for (let i = 4; i <= 14; i++) { r.da.push('p' + i); r.run.changed(); }
    check(r.s.men.length === R.max, 'höchstens zwölf', r.s.men.length);
    check(new Set(r.s.men.map(m => m.nr)).size === R.max && new Set(r.s.men.map(m => m.farbe)).size === FARBEN.length, 'Nummern und Farben sind eindeutig');
    check(r.sicht('p14').watch && !r.sicht('p2').watch, 'der dreizehnte schaut zu');
    r.da = ['p1', 'p2']; r.run.changed(); check(r.s.men.filter(m => !m.ki).length === 2 && r.s.men.length === 9, 'wer in der Lobby geht, ist weg', r.s.men.length);
  },

  'Rollen verteilen'() {
    const oft = new Map();
    for (let i = 0; i < 150; i++) {
      const n = eins([4, 6, 7, 12]), v = eins([1, 2]), r = raum(n, { verraeter: v, aufgaben: 4 });
      r.tu('p1', { a: 'start' });
      check(r.boese.length === (v === 2 && n >= 7 ? 2 : 1), 'Anzahl der Verräter stimmt', `${n} Leute, ${v} gewollt, ${r.boese.length}`);
      r.boese.forEach(m => oft.set(m.id, (oft.get(m.id) ?? 0) + 1));
      for (const m of r.s.men) check(m.aufgaben.length === 4 && new Set(m.aufgaben.map(a => a.id)).size === 4, 'vier verschiedene Aufgaben');
      for (const id of r.da) pruefeAnsicht(r, id);
    }
    check(oft.size >= 9, 'jeder kann Verräter werden', oft.size);
  },

  'Geheim: Vertauschte Rollen ändern für Ahnungslose nichts'() {
    for (let i = 0; i < 25; i++) {
      const r = raum(8, { verraeter: 2 }).spiel(), [a, b] = r.brave, v = r.boese[0];
      freiRaus(r);
      if (i % 2) { r.stelle(v, platz(STATIONEN[2])); r.stelle(b, platz(STATIONEN[14])); } // weit weg von a
      r.tu(v, { a: 'luke', id: 0 });
      const c = klon(r.s), d = klon(r.s), x = d.men.find(m => m.id === v.id), y = d.men.find(m => m.id === b.id);
      [x.rolle, y.rolle] = [y.rolle, x.rolle]; [x.sackAb, y.sackAb] = [y.sackAb, x.sackAb]; y.saecke = 3;
      const r1 = raum(0, {}, c), r2 = raum(0, {}, d); r1.da = [...r.da]; r2.da = [...r.da];
      gleich(r1.sicht(a), r2.sicht(a), 'Ansicht verrät die Rolle');
      const t = uhr, f1 = r1.rahmen(a); uhr = t; gleich(f1, r2.rahmen(a), 'Takt verrät die Rolle');
    }
  },

  'Geheim: Unentdeckter Sack'() {
    for (let i = 0; i < 20; i++) {
      const r = raum(8, { verraeter: 2 }).spiel(), v = r.boese[0], [o, zeuge, fern] = r.brave, ort = platz(STATIONEN[2]);
      freiRaus(r); r.lauf(70);
      r.stelle(v, ort); r.stelle(o, [ort[0], ort[1] + 1]); r.stelle(zeuge, [ort[0] - 2, ort[1] + 1]); bereitZumSack(v);
      const vor = r.sicht(fern), vorV = r.sicht(r.boese[1]); r.post.clear();
      r.tu(v, { a: 'sack', nr: o.nr });
      if (!check(!o.lebt, 'Einsacken klappt')) return;
      const nach = r.sicht(fern); gleich(vor, nach, 'Ansicht verrät einen ungesehenen Sack');
      gleich(vorV.leute, r.sicht(r.boese[1]).leute, 'der zweite Verräter erfährt den ungesehenen Sack');
      check(!r.post.get(fern.id)?.some(e => e.k === 'verrat-sack'), 'Ereignis Sack geht an Ferne');
      check(r.post.get(zeuge.id)?.some(e => e.k === 'verrat-sack' && e.von === v.nr), 'der Zeuge sieht es');
      check(r.post.get(o.id)?.some(e => e.k === 'verrat-sack') && r.post.get(o.id)?.some(e => e.k === 'verrat-ort'), 'das Opfer erfährt es');
      const f = r.rahmen(fern); check(!f.s.length && !f.p.some((x, k) => k % 4 === 0 && x === o.nr), 'Takt verrät den Sack', JSON.stringify(f));
      check(r.rahmen(zeuge).s.length === 1, 'der Zeuge sieht den Sack liegen');
      check(r.sicht(o).leute.find(p => p.nr === o.nr).lebt === false, 'das Opfer weiß, dass es raus ist');
      for (const id of r.da) pruefeAnsicht(r, id);
      r.tu(zeuge, { a: 'melde', id: r.s.saecke[0].id });
      check(r.s.phase === 'alarm' && r.sicht(fern).leute.find(p => p.nr === o.nr).lebt === false, 'nach dem Fund wissen es alle');
      check(!r.s.saecke.length && r.sicht(fern).sitzung.opfer === o.nr, 'Sack ist abgeräumt, Opfer genannt');
    }
  },

  'Geheim: Takte und Ereignisse bei zufälligen Orten'() {
    for (let i = 0; i < 40; i++) {
      const r = raum(10, { verraeter: 2 }).spiel();
      if (i % 3 === 1) r.tu(Object.assign(r.boese[0], {}), { a: 'sabotage', art: 'strom' }), r.lauf(13000), r.tu(r.boese[0], { a: 'sabotage', art: 'strom' });
      for (const m of r.s.men) r.stelle(m, zufallsOrt());
      const [v, v2] = r.boese; r.stelle(v2, eins(LUKEN)); r.tu(v2, { a: 'luke', id: LUKEN.find(l => l.x === v2.x && l.y === v2.y).id });
      check(v2.luke !== null, 'Luke geht auf');
      r.tu(v, { a: 'sabotage', art: 'tueren', raum: eins(RAEUME).id });
      const tot = r.brave[0]; tot.lebt = false; tot.bekannt = true;
      const spaeher = r.brave[1]; r.stelle(spaeher, platz(MONITOR)); r.tu(spaeher, { a: 'kamera', an: true }); check(spaeher.kamera, 'Kamera geht an');
      r.da.push('fremd'); r.sicht('fremd');
      r.post.clear(); r.lauf(70);
      for (const id of r.da) for (const e of r.post.get(id) ?? []) pruefeTakt(r, id, e);
      check((r.post.get('fremd') ?? []).length > 0, 'Zuschauer bekommen Takte');
      for (const id of r.da) pruefeAnsicht(r, id);
    }
  },

  'Geheim: Chat der Geister und Stimmen'() {
    const r = raum(7, { stimmzeit: 75 }).spiel(), t = r.brave[0], [a, b] = r.brave.slice(1); t.lebt = false; r.lauf(R.glockeAb + 100); freiRaus(r);
    laeute(r, a); r.bis('sitzung');
    r.tu(t, { a: 'sag', t: 'GEIST weiß alles' }); r.tu(a, { a: 'sag', t: 'hallo\u202e\n\u0000 du  da' });
    check(!JSON.stringify(r.sicht(a)).includes('GEIST') && JSON.stringify(r.sicht(t)).includes('GEIST'), 'Geisterchat bleibt unter Geistern');
    check(r.sicht(b).sitzung.chat[0]?.t === 'hallo du da', 'Chat wird gesäubert', JSON.stringify(r.sicht(b).sitzung.chat));
    r.tu(a, { a: 'stimme', nr: b.nr }); check(!r.s.sitzung.stimmen.length, 'keine Stimme in der Redezeit');
    r.lauf(R.reden + 100); r.tu(a, { a: 'stimme', nr: b.nr }); r.tu(a, { a: 'stimme', nr: 0 }); r.tu(t, { a: 'stimme', nr: b.nr });
    gleich(r.s.sitzung.stimmen, [[a.nr, b.nr]], 'eine Stimme je Lebendem, keine Änderung');
    const v = r.sicht(b).sitzung; check(v.ergebnis === null && v.meine === null && !JSON.stringify(v).includes(`[${a.nr},${b.nr}]`), 'Stimmen bleiben bis zum Ende geheim');
    r.tu(a, { a: 'sag', t: 'WICHTIG' });
    for (let i = 0; i < 70 && r.s.phase === 'sitzung'; i++) { r.tu(t, { a: 'sag', t: 'spam' + i }); r.lauf(720); }
    check(r.sicht(b).sitzung.chat.some(c => c.t === 'WICHTIG'), 'Geister verdrängen mit vielen Sätzen den Chat der Lebenden');
  },

  'Betrug: Tempo, Wände, Sprünge'() {
    for (let i = 0; i < 12; i++) {
      const r = raum(5).spiel(), m = r.brave[0]; freiRaus(r);
      const geist = i % 3 === 2; if (geist) m.lebt = false;
      const ax = m.x, ay = m.y, ziel = zufallsOrt(), dauer = 1000 + wuerfel(3000);
      for (let t = 0; t < dauer; t += 33) { for (let k = 0; k < 4; k++) r.tu(m, { a: 'p', x: ziel[0], y: ziel[1], w: m.wn }); r.lauf(33); if (!geist) check(sitzt(m), 'nie in einer Wand', [m.x, m.y]); }
      const weitest = (geist ? R.flug : R.tempo) * 1.13 * (dauer / 1000 + 0.1) + (geist ? 4.1 : 1.7);
      check(Math.hypot(m.x - ax, m.y - ay) <= weitest, 'schneller als erlaubt', `${Math.hypot(m.x - ax, m.y - ay)} > ${weitest}`);
    }
    const r = raum(5).spiel(), m = r.brave[0], alt = m.wn; r.lauf(60000); r.stelle(m, START[0]);
    const von = [m.x, m.y]; r.tu(m, { a: 'p', x: 5, y: 5, w: m.wn }); check(Math.hypot(m.x - von[0], m.y - von[1]) <= 1.7, 'langes Warten spart keinen großen Sprung an', Math.hypot(m.x - von[0], m.y - von[1]));
    r.lauf(1000); const hier = [m.x, m.y]; r.tu(m, { a: 'p', x: m.x + 1, y: m.y, w: alt - 1 }); gleich([m.x, m.y], hier, 'alte Wellen zählen nicht');
    for (const x of [NaN, Infinity, 1e308, '5', null, {}]) r.tu(m, { a: 'p', x, y: x, w: m.wn });
    check(Number.isFinite(m.x) && Number.isFinite(m.y), 'unsinnige Orte');
  },

  'Betrug: Reichweiten und Rollen'() {
    const r = raum(7).spiel(), v = r.boese[0], [a, b, c] = r.brave; freiRaus(r);
    const fern = platz(STATIONEN[2]), lebt = () => r.brave.filter(m => m.lebt).length;
    r.stelle(a, fern); r.stelle(b, [fern[0], fern[1] + 1]); bereitZumSack(a);
    r.tu(a, { a: 'sack', nr: b.nr }); check(lebt() === 6, 'Kellerkind kann nicht einsacken');
    r.tu(a, { a: 'luke', id: 4 }); check(a.luke === null, 'Kellerkind kann nicht in die Luke');
    r.tu(a, { a: 'sabotage', art: 'strom' }); r.tu(a, { a: 'sabotage', art: 'tueren', raum: 'strom' }); check(!r.s.sab && !r.s.zu.length, 'Kellerkind kann nicht sabotieren');
    v.sackAb = r.s.zeit + 5000; r.stelle(v, fern); r.tu(v, { a: 'sack', nr: b.nr }); check(lebt() === 6, 'Abklingzeit gilt');
    bereitZumSack(v); r.stelle(v, START[0]); r.tu(v, { a: 'sack', nr: b.nr }); check(lebt() === 6, 'Einsacken nur in der Nähe');
    for (const nr of [v.nr, 0, 99, -1, '1', null, undefined, [b.nr]]) r.tu(v, { a: 'sack', nr }); check(lebt() === 6 && v.lebt, 'Einsacken mit unsinnigem Ziel');
    // durch eine geschlossene Tür
    const d = TUEREN.find(t => t.raum === 'gaming' && t.w === 1); r.stelle(v, [d.x - 0.5, d.y + 1.5]); r.stelle(b, [d.x + 1.5, d.y + 1.5]);
    r.tu(v, { a: 'sabotage', art: 'tueren', raum: 'gaming' }); check(r.s.zu.length > 0, 'Türen gehen zu'); bereitZumSack(v); r.tu(v, { a: 'sack', nr: b.nr }); check(b.lebt, 'kein Einsacken durch geschlossene Türen');
    r.lauf(R.tuer + 100); check(!r.s.zu.length, 'Türen gehen wieder auf'); r.tu(v, { a: 'sabotage', art: 'tueren', raum: 'gaming' }); check(!r.s.zu.length, 'Türsperre klingt ab');
    r.tu(v, { a: 'sabotage', art: 'tueren', raum: 'zentrale' }); check(!r.s.zu.length, 'die Zentrale bleibt offen');
    r.stelle(v, [d.x - 0.5, d.y + 1.5]); bereitZumSack(v); r.tu(v, { a: 'sack', nr: b.nr }); check(!b.lebt && v.sackAb > r.s.zeit, 'Einsacken klappt, Abklingzeit läuft');
    const s = r.s.saecke[0]; r.stelle(c, START[3]); r.tu(c, { a: 'melde', id: s.id }); check(r.s.phase === 'spiel', 'Melden nur in der Nähe');
    r.stelle(b, [s.x, s.y]); r.tu(b, { a: 'melde', id: s.id }); laeute(r, b); check(r.s.phase === 'spiel', 'Geister melden nicht');
    r.stelle(c, fern); r.tu(c, { a: 'glocke' }); check(r.s.phase === 'spiel', 'Glocke nur am Stammtisch');
    // Luken: nur im eigenen Netz
    r.stelle(v, LUKEN[0]); r.tu(v, { a: 'luke', id: 0 }); r.tu(v, { a: 'luke', id: 3 }); check(v.luke === 0, 'kein Sprung in ein anderes Netz');
    r.tu(v, { a: 'luke', id: 1 }); check(v.luke === 1 && v.x === LUKEN[1].x, 'Wechsel im Netz');
    r.tu(v, { a: 'p', x: v.x + 1, y: v.y, w: v.wn }); check(v.x === LUKEN[1].x, 'in der Luke läuft man nicht');
    bereitZumSack(v); r.stelle(c, LUKEN[1]); r.tu(v, { a: 'sack', nr: c.nr }); check(c.lebt, 'kein Einsacken aus der Luke');
    r.tu(v, { a: 'luke', id: null }); check(v.luke === null && sitzt(v), 'wieder draußen');
  },

  'Betrug: Aufgaben'() {
    const r = raum(6).spiel(), m = r.brave[0], a = m.aufgaben[0], s = AUFGABEN[a.id].orte[0], fremd = STATIONEN.find(o => !m.aufgaben.some(x => AUFGABEN[x.id].orte.includes(o.id))).id;
    const stand = () => a.i + a.fertig, p = platz(STATIONEN[s]);
    r.stelle(m, p); r.tu(m, { a: 'fertig', s }); check(!stand(), 'fertig ohne auf');
    r.tu(m, { a: 'auf', s }); r.lauf(500); r.tu(m, { a: 'fertig', s }); check(!stand(), 'zu schnell fertig');
    r.tu(m, { a: 'auf', s }); r.lauf(R.aufgabeMin + 50); r.stelle(m, START[0]); if (weit(m, STATIONEN[s]) > 3) { r.tu(m, { a: 'fertig', s }); check(!stand(), 'fertig aus der Ferne'); }
    loese(r, m, fremd); check(!m.aufgaben.some(x => x.i), 'fremde Station zählt nicht');
    let n = null; for (let i = 0; i < 60 && !n; i++) { const q = raum(6).spiel(); n = q.brave.find(x => x.aufgaben.some(y => AUFGABEN[y.id].orte.length > 1)); if (n) { const y = n.aufgaben.find(z => AUFGABEN[z.id].orte.length > 1), [s0, s1] = AUFGABEN[y.id].orte; if (!n.aufgaben.some(z => z !== y && AUFGABEN[z.id].orte[0] === s1)) { loese(q, n, s1); check(y.i === 0, 'Reihenfolge der Orte gilt'); } loese(q, n, s0); check(y.i === 1 && !y.fertig, 'erster von zwei Orten'); loese(q, n, s1); check(y.fertig, 'zweiter Ort macht fertig'); } }
    loese(r, m, s); check(stand(), 'Aufgabe lösen klappt');
    const v = r.boese[0], sv = AUFGABEN[v.aufgaben[0].id].orte[0], f = r.sicht(m).fortschritt; loese(r, v, sv); check(!v.aufgaben[0].fertig && r.sicht(m).fortschritt === f, 'Verräter füllen den Balken nicht');
    // Von unterwegs schon „auf“ melden spart die Mindestzeit am Gerät
    const q = raum(6).spiel(), w = q.brave[0], t = AUFGABEN[w.aufgaben[0].id].orte[0];
    q.stelle(w, STATIONEN[t].x < 30 ? platz(STATIONEN[2]) : platz(STATIONEN[10])); q.tu(w, { a: 'auf', s: t }); q.lauf(R.aufgabeMin + 50); q.stelle(w, platz(STATIONEN[t])); q.tu(w, { a: 'fertig', s: t });
    check(!w.aufgaben[0].i && !w.aufgaben[0].fertig, 'auf zählt auch weit weg vom Gerät, die Mindestzeit ist umgehbar');
    // Geräte durch Wände hindurch bedienen (die Station selbst steht an der Wand, also zählt der Raum)
    for (const o of [...STATIONEN, ...Object.values(REPARATUR).flat()]) for (let y = o.y - 2.5; y <= o.y + 2.5; y += 0.25) for (let x = o.x - 2.5; x <= o.x + 2.5; x += 0.25)
      if (Math.hypot(x - o.x, y - o.y) <= R.nutzen + 0.8 && sitzt({ x, y }) && !raumBei(x, y) && K.tuerBei(x, y) < 0 && !sicht(x, y, ...platz(o), null)) check(false, 'Gerät ist durch eine Wand erreichbar', JSON.stringify(o) + ` von ${x},${y}`);
  },

  'Böswillige Nachrichten'() {
    const werte = [undefined, null, 0, -1, 1, 2.5, 1e99, -0, NaN, '', '0', '__proto__', 'constructor', 'length', 'at', 'strom', 'heizung', 'tueren', 'zentrale', true, [], [0], {}, { toString: 1 }, 'x'.repeat(5000), '\ud800', '<img src=x onerror=1>'];
    const namen = ['p', 'farbe', 'skin', 'regel', 'start', 'nochmal', 'ende', 'auf', 'fertig', 'sack', 'melde', 'glocke', 'luke', 'sabotage', 'repariere', 'kamera', 'stimme', 'sag', 'sync', 'toString', '__proto__', 'constructor', 'hasOwnProperty', ''];
    const felder = ['x', 'y', 'w', 'i', 'r', 'v', 's', 'nr', 'id', 'art', 'raum', 'an', 't'];
    const r = raum(7, { verraeter: 2 });
    for (const e of [null, undefined, 5, 'start', [], {}, { a: null }, { a: {} }, { a: ['start'] }]) for (const id of ['p1', 'fremd', null, undefined]) r.run.act(id, e);
    check(r.s.phase === 'lobby', 'Unsinn startet nichts');
    for (let i = 0; i < 9000; i++) {
      const e = { a: eins(namen) };
      if (['start', 'nochmal'].includes(e.a) && i % 9) continue;
      for (const f of felder) if (Math.random() < 0.6) e[f] = Math.random() < 0.5 ? eins(werte) : wuerfel(18) - 2;
      if (Math.random() < 0.7) { const m = r.s.men[wuerfel(r.s.men.length)]; e.w = m.wn; }
      try { r.run.act(eins([...r.da, 'fremd']), e); } catch (x) { check(false, 'Nachricht lässt den Gastgeber stolpern', JSON.stringify(e).slice(0, 100) + x.stack); }
      if (i % 5 === 0) r.lauf(eins([33, 33, 100, 700]));
      if (i % 40 === 0) { gesund(r); for (const id of [...r.da, 'fremd']) pruefeAnsicht(r, id); r.post.clear(); }
    }
  },

  'Türen klemmen niemanden ein'() {
    for (const t of TUEREN) for (const schon of [null, eins(RAEUME).id]) {
      const r = raum(5).spiel(), v = r.boese[0], a = r.brave[0];
      for (let y = t.y - 0.9; y <= t.y + t.h + 0.9; y += 0.15) for (let x = t.x - 0.9; x <= t.x + t.w + 0.9; x += 0.15) {
        if (!sitzt({ x, y })) continue;
        r.stelle(a, [x, y]); r.stelle(v, START[0]);
        const q = klon(r.s); q.zu = []; q.tuerBis = []; q.tuerAb = [];
        const n = raum(0, {}, q); n.da = [...r.da]; const b = n.m(a.id), w = n.boese[0], vor = b.wn;
        if (schon) n.tu(w, { a: 'sabotage', art: 'tueren', raum: schon });
        n.tu(w, { a: 'sabotage', art: 'tueren', raum: t.raum });
        const zu = new Set(n.s.zu), [nx, ny] = bewege(b.x, b.y, 0, 0, zu);
        check(Math.hypot(nx - b.x, ny - b.y) < 0.03, 'Figur steckt in der Tür', `Tür ${t.id} bei ${x.toFixed(2)},${y.toFixed(2)} steht ${b.x.toFixed(2)},${b.y.toFixed(2)}`);
        check(Math.hypot(b.x - x, b.y - y) < 1.5, 'Tür schiebt zu weit', `Tür ${t.id} ${Math.hypot(b.x - x, b.y - y)}`);
        if (Math.hypot(b.x - x, b.y - y) > 0.02) check(b.wn > vor, 'Geschobene bekommen eine neue Welle');
        let raus = 0; for (let k = 0; k < 8; k++) { const [ex, ey] = bewege(b.x, b.y, Math.cos(k * 0.785) * 0.6, Math.sin(k * 0.785) * 0.6, zu); raus = Math.max(raus, Math.hypot(ex - b.x, ey - b.y)); }
        check(raus > 0.4, 'Figur kann sich nicht rühren', `Tür ${t.id}`);
      }
    }
  },

  'Spuk der Geister'() {
    const r = raum(6).spiel(), [a, b, c] = r.brave, v = r.boese[0], spuk = (m, art) => { const n = m.werte.spuk; r.tu(m, { a: 'spuk', art }); return m.werte.spuk - n; }, post = m => (r.post.get(m.id) ?? []).filter(e => e.k === 'verrat-spuk');
    const s = RAEUME.find(x => x.id === 'server'), h = RAEUME.find(x => x.id === 'heizung');
    r.stelle(a, [s.x + 3, s.y + 6]); r.stelle(b, [s.x + 5, s.y + 6]); r.stelle(c, [h.x + 5, h.y + 5]); r.stelle(v, [h.x + 7, h.y + 5]);
    check(!spuk(a, 'licht'), 'Lebende spuken nicht');
    a.lebt = false;
    check(!spuk(a, 'licht') && !r.sicht(a).ich.spuk, 'unentdeckter Sack spukt nicht, das würde ihn verraten');
    a.bekannt = false;
    check(r.sicht(a).ich.spuk, 'entdeckter Geist darf spuken');
    for (const art of ['x', null, 3, {}, undefined, 'constructor']) check(!spuk(a, art), 'unbekannter Spuk');
    check(spuk(a, 'licht') === 1, 'Licht flackert'); check(post(a).length === 1 && post(b).length === 1, 'im Raum sieht man es'); check(!post(c).length && !post(v).length, 'woanders nicht');
    check(!/"(nr|von|id)"/.test(JSON.stringify(post(b))), 'Spuk verrät nicht, wer spukt', JSON.stringify(post(b)));
    check(!spuk(a, 'licht'), 'Pause je Geist'); check(r.sicht(a).ich.spukAb > 0 && r.sicht(b).ich.spukAb === 0, 'Pause steht nur beim Geist');
    a.spukAb = 0; check(!spuk(a, 'licht') && post(a).at(-1).art === 'nein', 'Pause je Ort');
    const t = TUEREN.find(x => x.raum === 'strom'); r.stelle(a, [t.x + 0.5, t.y + 1.5]); check(spuk(a, 'knarren') === 1, 'Tür knarrt');
    a.spukAb = 0; r.stelle(a, [s.x + 6, s.y + 2]); const nah = K.tuerNahe(a.x, a.y, R.spukTuer); check(spuk(a, 'knarren') === +!!nah, 'ohne Tür kein Knarren');
    const n = r.neu(); gleich(n.sicht(a), r.sicht(a), 'Spuk nach der Übergabe');
    a.spukAb = 0; r.tu(b, { a: 'x' }); r.s.men.forEach(m => { if (m !== a && m.lebt) m.knopf = 1; }); r.lauf(20000); laeute(r, b); check(r.s.phase !== 'spiel' && !spuk(a, 'licht'), 'nur im Spiel');
  },
  'Auszeichnungen'() {
    const r = raum(7).spiel(), [a, b, c] = r.brave, v = r.boese[0];
    check(!JSON.stringify(r.sicht(a)).includes('werte'), 'gezählte Werte bleiben beim Gastgeber');
    v.saecke = 2; a.aufgaben.forEach(x => { x.fertig = true; }); b.werte.falsch = 3; c.werte.sack = 5; c.werte.stimmen = 2; b.werte.spuk = 2;
    v.lebt = false; r.stelle(a, platz(STATIONEN[0])); r.s.men.forEach(m => { if (m.rolle === 'kind') m.aufgaben.forEach(x => { x.fertig = true; }); });
    const offen = b.aufgaben[0]; offen.fertig = false; offen.i = AUFGABEN[offen.id].orte.length - 1; const s = STATIONEN[AUFGABEN[offen.id].orte[offen.i]];
    r.stelle(b, platz(s)); r.tu(b, { a: 'auf', s: s.id }); r.lauf(R.aufgabeMin + 100); r.tu(b, { a: 'fertig', s: s.id });
    check(r.s.phase === 'ende', 'Runde endet', r.s.phase);
    const p = r.sicht(a).ende?.preise ?? [], wer = k => p.find(x => x.art === k)?.nr;
    check(wer('luegner') === v.nr, 'Größter Lügner', JSON.stringify(p)); check(wer('falsch') === b.nr, 'Immer den Falschen gewählt', JSON.stringify(p)); check(wer('suendenbock') === c.nr, 'Sündenbock', JSON.stringify(p)); check(wer('fleissig'), 'Fleißigstes Kellerkind');
    check(p.length <= 6 && new Set(p.map(x => x.art)).size === p.length && p.every(x => Number.isInteger(x.zahl) && x.zahl > 0), 'höchstens sechs, jede nur einmal', JSON.stringify(p));
  },
  'Vier Wege zum Sieg'() {
    { // alle Aufgaben, auch von Geistern
      const r = raum(5).spiel(), [v] = r.boese, brave = r.brave; brave[0].lebt = false;
      for (const m of brave) for (const a of m.aufgaben) for (const s of AUFGABEN[a.id].orte) loese(r, m, s);
      check(r.s.ende?.sieger === 'kinder' && r.s.ende.grund === 'aufgaben', 'Sieg durch Aufgaben', JSON.stringify(r.s.ende));
      check(r.punkte.get(brave[1].id) === 130 && !r.punkte.has(v.id), 'Punkte für Aufgaben', JSON.stringify([...r.punkte]));
      const s = r.sicht(brave[1]); check(s.leute.every(p => p.rolle) && s.ende, 'am Ende sind alle Rollen offen');
      r.tu('p2', { a: 'nochmal' }); check(r.s.phase === 'ende', 'nur der Gastgeber startet neu');
    }
    { // überzahl
      const r = raum(5).spiel(), [v] = r.boese;
      for (const o of r.brave) { if (r.s.phase !== 'spiel') break; r.stelle(v, START[0]); r.stelle(o, [START[0][0] + 1, START[0][1]]); bereitZumSack(v); r.tu(v, { a: 'sack', nr: o.nr }); }
      check(r.s.ende?.grund === 'ueberzahl' && r.brave.filter(m => m.lebt).length === 1, 'Sieg durch Überzahl', JSON.stringify(r.s.ende));
      check(r.punkte.get(v.id) === 150 + 3 * 20, 'Punkte für den Verräter', r.punkte.get(v.id));
      r.tu('p1', { a: 'nochmal' }); check(r.s.phase === 'lobby' && !r.s.ende && r.s.men.every(m => m.lebt), 'Nochmal geht in die Lobby');
      r.lauf(100); check(!r.rahmen(r.m('p2')).s.length && !r.s.saecke.length, 'nach „Nochmal“ liegen alte Säcke in der Lobby');
      for (const id of r.da) check(r.sicht(id).leute.every(p => p.rolle === null), 'in der neuen Lobby sieht man noch die alte Rolle');
      r.spiel(); check(!r.s.saecke.length, 'zweite Runde fängt sauber an');
    }
    { // Abstimmung
      const r = raum(6).spiel(), [v] = r.boese; stimmt(r, r.brave[0], m => m === v ? 0 : v.nr); check(r.s.phase === 'ergebnis', 'alle gewählt: es geht weiter', r.s.phase);
      check(r.sicht('p1').rauswurf === null, 'das Ergebnis verrät noch nicht, ob es stimmt'); for (const id of r.da) pruefeAnsicht(r, id);
      r.bis('rauswurf'); const a = r.sicht(r.brave[0]).rauswurf; check(a.nr === v.nr && a.verraeter && a.rest === 0, 'Rauswurf des Verräters', JSON.stringify(a));
      r.bis('ende'); check(r.s.ende.sieger === 'kinder' && r.s.ende.grund === 'erwischt', 'Sieg durch Abstimmung', JSON.stringify(r.s.ende)); check(r.punkte.get(r.brave[0].id) === 125, 'Punkte für den Riecher', r.punkte.get(r.brave[0].id));
      r.tu('p1', { a: 'ende' }); check(r.fertig === 1, 'zur Siegerehrung');
    }
    { // Heizung
      const r = raum(5).spiel(), [v] = r.boese; r.lauf(12100); r.tu(v, { a: 'sabotage', art: 'heizung' }); check(r.s.sab?.art === 'heizung', 'Heizungsalarm geht an');
      freiRaus(r); laeute(r, r.brave[0]); check(r.s.phase === 'spiel', 'keine Glocke bei Heizungsalarm');
      r.tu(v, { a: 'sabotage', art: 'tueren', raum: 'strom' }); check(!r.s.zu.length, 'keine Türen bei Heizungsalarm');
      const i = raum(0, {}, klon(r.s)); i.da = [...r.da]; // zweite Welt: wird repariert
      r.lauf(R.heizung + 100); check(r.s.ende?.grund === 'heizung' && r.s.ende.sieger === 'verraeter', 'Sieg durch Heizung', JSON.stringify(r.s.ende));
      const [a, b] = i.brave;
      for (const [m, k] of [[a, 0], [b, 1]]) { i.stelle(m, platz(REPARATUR.heizung[k])); i.tu(m, { a: 'repariere', i: k }); check(!i.s.sab.ok[k], 'reparieren ohne auf'); i.tu(m, { a: 'auf', s: -1 - k }); i.lauf(R.aufgabeMin + 50); i.tu(m, { a: 'repariere', i: k }); }
      check(!i.s.sab && !i.s.ende && i.s.sabAb > i.s.zeit, 'beide Ventile zu: Alarm vorbei'); i.lauf(R.heizung); check(i.s.phase === 'spiel', 'kein später Sieg nach der Reparatur', i.s.phase);
    }
    { // niemand fliegt, Gleichstand, falscher
      const r = raum(7).spiel(), b = r.brave; stimmt(r, b[0], () => 0); r.bis('rauswurf'); check(r.s.rauswurf.nr === 0 && r.s.rauswurf.grund === 'niemand', 'niemand fliegt'); r.bis('spiel');
      check(r.s.glockeAb > r.s.zeit && b[0].knopf === 0, 'Glocke ist verbraucht und still'); r.lauf(R.glockeAb + 50); freiRaus(r); laeute(r, b[0]); check(r.s.phase === 'spiel', 'jeder läutet nur einmal');
      let k = 0; stimmt(r, b[1], () => k++ < 3 ? b[2].nr : k < 7 ? b[3].nr : 0); r.bis('rauswurf'); check(r.s.rauswurf.grund === 'gleichstand' && b[2].lebt, 'Gleichstand', JSON.stringify(r.s.rauswurf)); r.bis('spiel');
      stimmt(r, b[2], () => b[3].nr); r.bis('rauswurf'); check(!b[3].lebt && !r.s.rauswurf.verraeter && r.s.rauswurf.rest === 1, 'ein Unschuldiger fliegt'); r.bis('spiel');
    }
  },

  'Stromausfall'() {
    const r = raum(6).spiel(), [v] = r.boese, [a, b] = r.brave; r.lauf(12100); freiRaus(r); r.stelle(a, [25, 16.5]); r.stelle(b, [30, 16.5]);
    const sieht = m => r.rahmen(m).p.some((x, i) => i % 4 === 0 && x === b.nr);
    check(sieht(a), 'Sicht bei Licht'); r.tu(v, { a: 'sabotage', art: 'strom' }); check(!sieht(a), 'Strom weg: kurze Sicht'); r.stelle(v, [25, 16.5]); check(sieht(v), 'der Verräter sieht weiter');
    r.tu(v, { a: 'sabotage', art: 'heizung' }); check(r.s.sab.art === 'strom', 'nur eine Sabotage zugleich');
    r.lauf(R.glockeAb + 100); freiRaus(r); laeute(r, b); check(r.s.phase === 'alarm', 'Glocke geht im Dunkeln'); r.bis('spiel'); check(r.s.sab?.art === 'strom', 'dunkel bleibt es auch nach der Sitzung');
    r.stelle(a, platz(REPARATUR.strom[0])); r.tu(a, { a: 'auf', s: -1 }); r.lauf(R.aufgabeMin + 50); r.tu(a, { a: 'repariere', i: 0 }); check(!r.s.sab, 'Strom ist wieder da');
  },

  'Gehen und Wiederkommen'() {
    for (const p of ['rollen', 'spiel', 'sitzung', 'rauswurf']) {
      const r = raum(7); r.tu('p1', { a: 'start' });
      if (p !== 'rollen') r.bis('spiel');
      const m = r.brave.find(x => x.id !== 'p1'), vor = klon({ nr: m.nr, rolle: m.rolle, aufgaben: m.aufgaben.map(a => a.id) });
      if (['sitzung', 'rauswurf'].includes(p)) { r.lauf(R.glockeAb + 100); freiRaus(r); laeute(r, r.brave.find(x => x !== m)); r.bis(p); }
      r.da = r.da.filter(id => id !== m.id); r.run.changed(); r.lauf(3000);
      check(r.s.men.length === 7 && r.m(m.id)?.auto, 'die Figur bleibt da und läuft allein', p);
      check(r.sicht('p1').leute.find(o => o.nr === m.nr)?.da === false, 'die anderen sehen, dass jemand weg ist');
      r.da.push(m.id); r.run.changed(); const n = r.m(m.id);
      gleich({ nr: n.nr, rolle: n.rolle, aufgaben: n.aufgaben.map(a => a.id) }, vor, 'zurück mit derselben Rolle und denselben Aufgaben'); check(!n.auto && !r.sicht(m.id).watch, 'wieder selbst am Steuer');
      r.post.clear(); uhr += 1000; r.tu(m.id, { a: 'sync' }); check(r.post.get(m.id)?.some(e => e.k === 'verrat-ort' && e.w === n.wn), 'sync liefert den eigenen Ort');
      r.bis('spiel', 200000); freiRaus(r); const x = n.x; r.lauf(300); r.tu(n, { a: 'p', x: x + 0.3, y: n.y, w: n.wn }); check(n.x !== x, 'kann wieder laufen');
      // Neue Leute mitten in der Runde
      r.da.push('spaet'); r.run.changed(); const s = r.m('spaet'); check(s && !s.dabei && !s.lebt && r.sicht('spaet').ich === null, 'Späte schauen zu');
      check(!r.sicht('p1').leute.some(o => o.id === 'spaet'), 'Späte stehen nicht in der Runde'); r.tu('spaet', { a: 'sack', nr: 1 }); r.tu('spaet', { a: 'glocke' }); r.tu('spaet', { a: 'stimme', nr: 1 }); r.lauf(200); gesund(r);
    }
    { const r = raum(5).spiel(); r.da = []; r.run.changed(); r.lauf(20000); gesund(r); r.da = ['p1']; r.run.changed(); r.lauf(500); check(!r.m('p1').auto, 'alle weg und einer zurück'); }
    { const r = raum(5).spiel(), v = r.boese[0]; r.stelle(v, LUKEN[0]); r.tu(v, { a: 'luke', id: 0 }); r.da = r.da.filter(id => id !== v.id); r.run.changed(); r.lauf(30000); gesund(r); }
  },

  'Übergabe in jeder Phase'() {
    const r = raum(7, { verraeter: 2, abkling: 30 });
    const pruefe = was => {
      const a = klon(r.s); for (const x of a.men) check(Object.values(x).every(w => typeof w !== 'number' || Number.isFinite(w)), 'Sicherung enthält nur JSON', was); gleich(klon(a), a, 'Sicherung ist stabil');
      const n = raum(0, {}, klon(a)); n.da = [...r.da, 'fremd'];
      for (const id of [...r.da]) gleich(n.sicht(id), r.sicht(id), 'Ansicht nach der Übergabe (' + was + ')');
      gleich(klon(n.s), a, 'Stand nach der Übergabe (' + was + ')');
      const t = uhr; n.run.changed(); n.da = n.da.filter(id => id !== 'p1'); n.run.changed(); n.lauf(9000); gesund(n); check(n.s.phase !== a.phase || ['lobby', 'spiel', 'sitzung', 'ende'].includes(a.phase), 'nach der Übergabe geht es weiter', was + ' ' + n.s.phase); uhr = t;
    };
    pruefe('lobby'); r.tu('p1', { a: 'start' }); pruefe('rollen'); r.bis('spiel'); pruefe('spiel');
    const [v] = r.boese, [a, b, c] = r.brave; r.lauf(12100); freiRaus(r); r.tu(v, { a: 'sabotage', art: 'tueren', raum: 'lager' }); r.tu(v, { a: 'sabotage', art: 'strom' });
    const ort = platz(STATIONEN[2]); r.stelle(v, ort); r.stelle(a, [ort[0], ort[1] + 1]); bereitZumSack(v); r.tu(v, { a: 'sack', nr: a.nr }); r.stelle(v, LUKEN[4]); r.tu(v, { a: 'luke', id: 4 }); r.tu(b, { a: 'auf', s: 3 }); pruefe('spiel mit Sack, Luke, Strom, Türen');
    r.stelle(b, ort); r.tu(b, { a: 'melde', id: r.s.saecke[0].id }); pruefe('alarm'); r.bis('sitzung'); pruefe('sitzung'); r.lauf(R.reden + 50); r.tu(b, { a: 'stimme', nr: c.nr }); r.tu(c, { a: 'sag', t: 'ich nicht' }); pruefe('sitzung mit Stimmen');
    r.bis('ergebnis'); pruefe('ergebnis'); r.bis('rauswurf'); pruefe('rauswurf'); for (let i = 0; i < 12 && r.s.phase !== 'ende'; i++) { r.lauf(1000); if (r.s.phase === 'spiel') { const o = r.brave.find(m => m.lebt); r.stelle(v, START[0]); r.stelle(o, [START[0][0] + 0.8, START[0][1]]); if (!v.lebt) break; bereitZumSack(v); r.tu(v, { a: 'sack', nr: o.nr }); } }
    check(r.s.phase === 'ende', 'Runde für die Übergabe endet', r.s.phase); pruefe('ende');
  },

  'Anzeige läuft nach dem Start weiter (abgleich.js)'() {
    const r = raum(5), m = 'p2', bus = createBus(), phasen = [];
    const game = { me: m, nr: 0, phase: 'lobby', rest: 0, leute: new Map(), saecke: [], ich: null, fortschritt: 0, glockeAb: 0, sab: null, sabAb: 0, tuerAb: {}, zu: new Set(), sitzung: null, nah: {} };
    bus.on('phase', e => phasen.push(e.phase));
    const app = { bus, game, fenster: { name: null, zu() {} } }, teil = createAbgleich(app, r.sicht(m), e => r.tu(m, klon(e)));
    const laeuft = was => {
      const f = game.leute.get(game.nr), g = r.m(m), von = [g.x, g.y];
      for (let i = 0; i < 40; i++) { r.lauf(33); teil.take(r.sicht(m)); (r.post.get(m) ?? []).splice(0).forEach(e => teil.event(e)); const [x, y] = bewege(f.x, f.y, 0, (20 - von[1] < 0 ? 1 : -1) * 0.1, game.zu); f.x = x; f.y = y; teil.update(0.033); }
      check(Math.hypot(g.x - von[0], g.y - von[1]) > 0.5 || Math.hypot(f.x - von[0], f.y - von[1]) < 0.5, 'der Gastgeber nimmt die eigenen Schritte nicht an (' + was + ')', `dort ${g.x.toFixed(1)},${g.y.toFixed(1)} hier ${f.x.toFixed(1)},${f.y.toFixed(1)}`);
      check(weit(f, g) < 1, 'Anzeige und Gastgeber sind sich über den eigenen Ort uneinig (' + was + ')', weit(f, g));
    };
    teil.take(r.sicht(m)); uhr += 1000; laeuft('Lobby'); r.spiel(); laeuft('erste Runde'); stimmt(r, r.m('p1'), () => 0); r.bis('spiel'); laeuft('nach der Sitzung'); teil.dispose();
  },

  'Zufallsrunden mit KI'() {
    const bis = echt() + 11000, ausgang = {}; let runden = 0;
    while (echt() < bis) {
      const r = raum(eins([1, 2, 5]), { ki: eins([5, 7]), verraeter: eins([1, 2]), aufgaben: eins([3, 4]), abkling: 20 }); r.spiel(); runden++;
      for (let i = 0; i < 700 && r.s.phase !== 'ende' && echt() < bis; i++) {
        r.lauf(1000); gesund(r);
        for (const id of r.da) { pruefeAnsicht(r, id); const e = r.post.get(id)?.filter(x => x.k === 'verrat').at(-1); if (r.s.phase === 'spiel' && e) pruefeTakt(r, id, e, 1.2); }
        r.post.clear();
        if (i % 30 === 9) { const n = r.da.length > 1 && Math.random() < 0.5; r.da = n ? ['p1'] : ['p1', 'p2']; r.run.changed(); }
      }
      const e = r.s.ende; if (e) ausgang[e.grund] = (ausgang[e.grund] ?? 0) + 1;
    }
    console.log(`  ${runden} Runden mit KI, Ausgang:`, JSON.stringify(ausgang));
  },
};

// ---- Prüfer ----
function zufallsOrt() { for (;;) { const r = eins(RAEUME), o = { x: r.x + Math.random() * r.w, y: r.y + Math.random() * r.h }; if (sitzt(o)) return [o.x, o.y]; } }
function stimmt(r, wer, wen) {
  r.s.men.forEach(m => { m.knopf = m === wer ? 1 : m.knopf; }); if (r.s.glockeAb > r.s.zeit) r.lauf(r.s.glockeAb - r.s.zeit + 50);
  freiRaus(r); laeute(r, wer); check(r.s.phase === 'alarm', 'Glocke ruft zur Sitzung', r.s.phase); r.bis('sitzung'); r.lauf(R.reden + 50);
  for (const m of r.s.men.filter(x => x.lebt)) r.tu(m, { a: 'stimme', nr: wen(m) }); r.lauf(1400);
}
// Was in der Ansicht stehen darf, hier unabhängig von regeln.js noch einmal aufgeschrieben
function pruefeAnsicht(r, id) {
  const s = r.s, v = r.sicht(id), m = s.men.find(x => x.id === id), offen = s.phase === 'ende', weiss = !m || !m.lebt || offen, boese = !!m && m.dabei && m.rolle === 'verraeter';
  check(v.phase === s.phase && v.watch === !m, 'Ansicht passt zum Stand');
  for (const p of v.leute) {
    const o = s.men.find(x => x.nr === p.nr);
    gleich(Object.keys(p).sort(), ['da', 'farbe', 'id', 'ki', 'lebt', 'name', 'nr', 'rolle', 'skin'], 'in der Ansicht stehen unbekannte Felder über Leute');
    if (p.rolle !== null && s.phase !== 'lobby') check(p.rolle === o.rolle && (offen || o === m || (boese && o.rolle === 'verraeter')), 'Ansicht verrät eine Rolle', `${id} sieht ${p.rolle} von ${o.id} in ${s.phase}`);
    if (!p.lebt) check(!o.lebt && (weiss || o.bekannt === false || o === m), 'Ansicht verrät einen unentdeckten Sack', `${id} ${o.id}`);
    if (weiss || o.bekannt === false) check(p.lebt === o.lebt, 'wer es wissen darf, sieht es');
  }
  if (!boese) check(!v.sabAb && v.tuerAb === null && !v.ich?.sackAb, 'Abklingzeiten der Verräter bleiben geheim');
  if (v.ich && !offen) check(v.ich.rolle === m.rolle, 'eigene Rolle stimmt');
  if (v.sitzung && s.phase !== 'lobby') { check(s.phase !== 'sitzung' || v.sitzung.ergebnis === null, 'Stimmen vor dem Ende'); if (m?.lebt) check(!v.sitzung.chat.some(c => c.geist), 'Lebende lesen den Geisterchat'); }
  check(!!v.rauswurf === (s.phase === 'rauswurf') && !!v.ende === offen, 'Rauswurf und Ende nur in ihrer Phase');
}
function pruefeTakt(r, id, e, luft = 0.05) {
  if (e.k !== 'verrat') return;
  const s = r.s, m = s.men.find(x => x.id === id), zu = new Set(s.zu), lebt = m?.lebt;
  check(Object.keys(e).every(k => ['k', 't', 'w', 'p', 's', 'c'].includes(k)), 'unbekannte Felder im Takt', Object.keys(e));
  check(e.p.length % 4 === 0 && e.p.every(Number.isInteger), 'Takt ist sauber');
  const weite = m && (m.rolle === 'verraeter' ? R.sichtVerraeter : s.sab?.art === 'strom' && luft < 1 ? R.sichtDunkel : R.sicht); // luft: der Takt ist etwas älter als der Stand
  for (let i = 0; i < e.p.length; i += 4) {
    const o = s.men.find(x => x.nr === e.p[i]), x = e.p[i + 1] / 50, y = e.p[i + 2] / 50;
    if (!o || o === m || !lebt) continue;
    check(!(e.p[i + 3] & 4) && o.dabei, 'Lebende sehen einen Geist', o.id);
    check(!(e.p[i + 3] & 8) || luft > 1, 'Lebende sehen in die Luke');
    check(Math.hypot(x - m.x, y - m.y) <= weite + luft, 'Takt zeigt jemanden außer Sicht', `${Math.hypot(x - m.x, y - m.y)} > ${weite}`);
    if (luft < 1) check(sicht(m.x, m.y, o.x, o.y, zu), 'Takt zeigt jemanden hinter einer Wand');
  }
  if (lebt) for (const [, , x, y] of e.s) check(Math.hypot(x / 50 - m.x, y / 50 - m.y) <= weite + luft, 'Takt zeigt einen Sack außer Sicht');
  if (e.c) { check(m?.kamera || luft > 1, 'Kamerabild ohne Kamera'); e.c.forEach((l, k) => { for (let i = 0; i < l.length; i += 4) check(Math.hypot(l[i + 1] / 50 - KAMERAS[k].x, l[i + 2] / 50 - KAMERAS[k].y) <= KAMERAS[k].r + 0.05, 'Kamera sieht zu weit'); }); }
  else if (m?.kamera && lebt) check(luft > 1, 'Kamera an, aber kein Bild');
}
function gesund(r) {
  const s = r.s;
  check(['lobby', 'rollen', 'spiel', 'alarm', 'sitzung', 'ergebnis', 'rauswurf', 'ende'].includes(s.phase), 'Phase ist bekannt', s.phase);
  check(new Set(s.men.map(m => m.nr)).size === s.men.length && s.men.length <= R.max, 'Nummern eindeutig');
  for (const m of s.men) {
    check([m.x, m.y, m.vorrat, m.sackAb].every(Number.isFinite) && m.x >= 0 && m.y >= 0 && m.x <= W && m.y <= H, 'Ort ist eine Zahl in der Karte', `${m.x},${m.y}`);
    check(SKINS[m.skin] && FARBEN[m.farbe], 'Aussehen ist gültig', `${m.skin} ${m.farbe}`);
    if (m.dabei && m.lebt && s.phase !== 'lobby') check(m.luke !== null || sitzt(m), 'Figur steckt in der Wand', `${m.x},${m.y}`);
    if (!m.lebt) check(m.luke === null && !m.kamera, 'Geister sind nicht in Luken oder an Kameras');
    check(m.luke === null || m.rolle === 'verraeter', 'nur Verräter in Luken');
  }
  if (!['lobby', 'ende'].includes(s.phase) && s.phase !== 'rauswurf') { const l = s.men.filter(m => m.dabei && m.lebt), b = l.filter(m => m.rolle === 'verraeter').length; check(b && b < l.length - b, 'Sieg wurde übersehen', `${b} von ${l.length} in ${s.phase}`); }
  if (s.phase === 'ende') check(s.ende, 'Ende hat ein Ergebnis');
  try { JSON.stringify(s); } catch (e) { check(false, 'Sicherung geht nicht', e.message); }
}

const nur = process.argv[2]?.toLowerCase(), t0 = echt();
for (const [name, fn] of Object.entries(TEILE)) {
  if (nur && !name.toLowerCase().includes(nur)) continue;
  const t = echt(), vor = schlecht.size;
  try { fn(); } catch (e) { check(false, name + ': Absturz', e.stack); }
  console.log(`${schlecht.size > vor ? 'FEHLER' : 'ok    '} ${name} (${Math.round(echt() - t)} ms)`);
}
console.log(`${zahl} Prüfungen in ${((echt() - t0) / 1000).toFixed(1)} s`);
for (const [was, [n, mehr]] of schlecht) alterFehler(`  ${n}x ${was}${mehr ? ': ' + mehr : ''}`);
process.exit(schlecht.size ? 1 : 0);
