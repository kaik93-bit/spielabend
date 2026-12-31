// Keller-Claim ohne Raum: Welt, KI und Regeln mit vielen Zufallsspielen. Läuft in Sekunden.
const jetzt = performance.now.bind(performance);
const { R, N, ARENA, packe, entpacke, drin } = await import('../js/claim/basis.js');
const { createWelt } = await import('../js/claim/welt.js');
const { createBots, STILE } = await import('../js/claim/bots.js');
const { SKINS, VARIANTEN } = await import('../js/claim/skins.js');
const { create } = await import('../js/claim/regeln.js');
const { default: def } = await import('../js/games/claim.js');
let checks = 0;
const check = (ok, msg) => { checks++; if (!ok) { console.error('FEHLER:', msg); process.exit(1); } };
const zufall = seed => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Gitter und Zähler müssen immer zusammenpassen
function stimmt(welt, wo) {
  const n = new Int32Array(256);
  let aussen = 0;
  for (let i = 0; i < welt.gitter.length; i++) if (welt.gitter[i]) { n[welt.gitter[i]]++; if (!ARENA[i]) aussen++; }
  check(!aussen, wo + ': Fläche außerhalb der Arena');
  for (let nr = 1; nr < 256; nr++) {
    const f = welt.leute.get(nr);
    if (n[nr] !== (f?.zellen ?? 0) || (f && !f.lebt && n[nr])) check(false, `${wo}: Nummer ${nr} hat ${n[nr]} Zellen statt ${f?.zellen}`);
    if (f?.lebt && !(Number.isFinite(f.x + f.y + f.w) && drin(f.x, f.y))) check(false, `${wo}: Figur ${nr} ist weg`);
  }
}
// Nur aus den Ereignissen nachgebautes Gitter
function mitschrift() {
  const g = new Uint8Array(N * N);
  return {
    g, nimm(nr, zellen) { for (const z of entpacke(JSON.parse(JSON.stringify(packe(zellen))))) g[z] = nr; },
    raus(nr) { for (let i = 0; i < g.length; i++) if (g[i] === nr) g[i] = 0; },
    gleich(h) { return Buffer.compare(g, h) === 0; },
  };
}

// ---- Packen ----
for (let i = 0; i < 200; i++) {
  const r = zufall(i), z = Int32Array.from({ length: 3000 }, (_, k) => k).filter(() => r() < i / 200);
  check(entpacke(packe(z)).join() === z.join(), 'Packen verliert Zellen');
}

// ---- Wild lenkende Figuren: nichts stürzt ab, jede Zelle ist gezählt ----
for (let spiel = 0; spiel < 8; spiel++) {
  const r = zufall(1000 + spiel), w = createWelt({ zufall: r }), m = mitschrift();
  const rein = nr => { const e = w.rein(nr); m.nimm(nr, e.neu); };
  for (let nr = 1; nr <= 14; nr++) rein(nr);
  for (let t = 0; t < 1500; t++) {
    for (let nr = 1; nr <= 14; nr++) {
      if (r() < 0.06) w.lenke(nr, r() < 0.02 ? NaN : (r() - 0.5) * 20);
      if (!w.leute.get(nr).lebt && r() < 0.05) rein(nr);
    }
    if (r() < 0.003) { const nr = 1 + Math.floor(r() * 14); w.raus(nr); m.raus(nr); }
    for (const e of w.schritt(R.takt / 1000)) {
      if (e.art === 'land') m.nimm(e.nr, e.neu);
      if (e.art === 'tot') { m.raus(e.nr); check(['spur', 'selbst', 'kopf', 'kessel'].includes(e.grund), 'Todesgrund ' + e.grund); }
    }
    if (t % 150 === 149) { stimmt(w, 'wild ' + spiel); check(m.gleich(w.gitter), 'Mitschrift weicht ab, wildes Spiel ' + spiel); }
  }
}

// ---- KI: Kennzahlen nach zwei und nach fünf Minuten ----
const arten = Object.keys(STILE), werte = {}, lebenLang = [];
let botMs = 0, weltMs = 0, schlimm = 0, schritte = 0;
for (const a of arten) werte[a] = { n: 0, 2: 0, 5: 0, max: 0, kills: 0, tot: {} };
const SPIELE = 6;
for (let spiel = 0; spiel < SPIELE; spiel++) {
  const r = zufall(spiel + 7), w = createWelt({ zufall: r }), b = createBots(w, { zufall: r }), stil = {}, zurueck = new Map(), seit = {}, m = mitschrift();
  const rein = (nr, t) => { m.nimm(nr, w.rein(nr).neu); b.rein(nr, stil[nr]); seit[nr] = t; };
  for (let nr = 1; nr <= 10; nr++) { stil[nr] = arten[(nr + spiel) % 3]; rein(nr, 0); werte[stil[nr]].n++; }
  for (let t = 1; t <= 5 * 60 * 30; t++) {
    const t0 = jetzt();
    b.update(R.takt / 1000);
    const t1 = jetzt(), evs = w.schritt(R.takt / 1000), t2 = jetzt();
    botMs += t1 - t0; weltMs += t2 - t1; schlimm = Math.max(schlimm, t2 - t0); schritte++;
    for (const e of evs) {
      if (e.art === 'land') m.nimm(e.nr, e.neu);
      if (e.art !== 'tot') continue;
      const s = werte[stil[e.nr]];
      s.tot[e.grund] = (s.tot[e.grund] ?? 0) + 1;
      if (e.von) werte[stil[e.von]].kills++;
      lebenLang.push((t - seit[e.nr]) / 30);
      m.raus(e.nr); b.raus(e.nr); zurueck.set(e.nr, t + 60);
    }
    for (const [nr, at] of zurueck) if (t >= at) { zurueck.delete(nr); rein(nr, t); }
    if (t === 3600 || t === 9000) {
      stimmt(w, 'KI'); check(m.gleich(w.gitter), 'Mitschrift weicht ab, KI-Spiel ' + spiel);
      for (let nr = 1; nr <= 10; nr++) { const s = werte[stil[nr]], a = w.anteil(nr); s[t / 1800] += a; s.max = Math.max(s.max, a); }
    }
  }
}
lebenLang.sort((a, b) => a - b);
console.log(`KI, ${SPIELE} Spiele mit 10 Figuren zu 5 Minuten. Leben im Mittel (Median) ${lebenLang[lebenLang.length >> 1].toFixed(0)} s`);
let tode = 0, selbst = 0;
for (const a of arten) {
  const s = werte[a], je = v => (v / s.n).toFixed(1);
  console.log(`  ${a.padEnd(7)} Fläche nach 2 min ${je(s[2])} %, nach 5 min ${je(s[5])} %, höchstens ${s.max.toFixed(1)} %. Je Figur in 5 min ${je(s.kills)} Kills, Tode: ${Object.entries(s.tot).map(([g, n]) => `${g} ${je(n)}`).join(', ')}`);
  check(s[2] / s.n > 2 && s[5] / s.n > 2, a + ' baut keine Fläche auf');
  check(s.kills > 0, a + ' erwischt nie jemanden');
  for (const [g, n] of Object.entries(s.tot)) { tode += n; if (g === 'selbst') selbst += n; }
}
console.log(`  je Schritt KI ${(botMs / schritte).toFixed(3)} ms, Welt ${(weltMs / schritte).toFixed(3)} ms, schlimmster Schritt ${schlimm.toFixed(1)} ms`);
check(selbst / tode < 0.1, `KI läuft zu oft in die eigene Spur: ${selbst} von ${tode}`);
check(botMs / schritte < 1 && weltMs / schritte < 1, 'zu langsam');
check(lebenLang[lebenLang.length >> 1] > 12, 'KI stirbt ständig');

// ---- Wer gerade nicht lenkt, wird nach Hause gebracht und bleibt dort ----
{
  const w = createWelt({ zufall: zufall(3) }), b = createBots(w, { zufall: zufall(3) });
  w.rein(1, [20, 10]);
  w.lenke(1, 0.4);
  for (let t = 0; t < 30; t++) w.schritt(1 / 30);
  check(w.leute.get(1).draussen, 'Figur läuft nicht hinaus');
  b.rein(1, 'heim');
  let raus = 0;
  for (let t = 0; t < 1800; t++) { b.update(1 / 30); w.schritt(1 / 30); if (t > 150 && w.leute.get(1).draussen) raus++; }
  check(w.leute.get(1).lebt && raus < 500, `Heimweg klappt nicht: ${raus} Schritte draußen`);
}

// ---- Regeln mit nachgebautem Raum ----
const echt = Date.now;
let now = 1e9;
Date.now = () => now;
function raum(settings, leute) {
  const s = { leute, punkte: {}, evs: [], an: new Map(), fertig: false, timer: null, takt: null, ansichten: 0 };
  const ctx = {
    hostId: 'p1', online: () => s.leute, isOnline: id => s.leute.includes(id), name: id => 'Name ' + id, isBot: id => id.startsWith('b'), fig: () => null,
    score: (id, n) => { check(Number.isInteger(n), 'krumme Punkte'); s.punkte[id] = (s.punkte[id] ?? 0) + n; },
    phase: (ms, fn) => { s.timer = ms ? { at: now + ms, fn } : null; }, every: (ms, fn) => { s.takt = fn; }, left: () => Math.max(0, (s.timer?.at ?? now) - now),
    update: () => { s.ansichten++; }, emit: e => { s.evs.push(e); }, to: (id, e) => { s.an.set(id, e); }, finish: () => { s.fertig = true; },
  };
  s.run = create(ctx, settings);
  s.lauf = (ms, je) => {
    for (const ende = now + ms; now < ende && !s.fertig;) { now += 33; if (s.timer && now >= s.timer.at) { const f = s.timer.fn; s.timer = null; f(); } je?.(); if (!s.fertig) s.takt(); }
  };
  return s;
}
const nr = (s, id) => s.run.view('p1').leute.find(f => f.id === id);
{
  const s = raum({ modus: 'endlos', ki: 9 }, ['p1', 'p2', 'b3']);
  check(s.run.view('p1').leute.length === 10 && !nr(s, 'p1') && nr(s, 'b3') && !nr(s, 'b3').ki, 'Startbesetzung falsch');
  check(s.run.view('p9').watch && !s.run.view('p2').watch && s.run.view('p1').host, 'Rollen falsch');
  // Müll darf nichts tun und nichts umwerfen
  const muell = [null, 5, 'los', [], {}, { a: 5 }, { a: 'toString' }, { a: '__proto__' }, { a: 'los' }, { a: 'los', skin: '0' }, { a: 'los', skin: -1 }, { a: 'los', skin: 99 }, { a: 'los', skin: 1.5 },
    { a: 'w' }, { a: 'w', w: 'x' }, { a: 'w', w: NaN }, { a: 'w', w: 1e9 }, { a: 'w', w: {} }, { a: 'modus', m: 'x' }, { a: 'modus', m: {} }];
  for (const m of muell) { s.run.act('p2', m); s.run.act('p9', m); s.run.act('b3', m); }
  s.run.act('p2', { a: 'runde' }); s.run.act('p2', { a: 'ende' }); s.run.act('p2', { a: 'modus', m: 'showdown' }); s.run.act('p9', { a: 'los', skin: 1, name: 'x' }); s.run.act('b3', { a: 'los', skin: 1 });
  s.lauf(200);
  check(!nr(s, 'p2') && !nr(s, 'p9') && !s.fertig && s.run.view('p1').modus === 'endlos', 'ungültige Nachricht wirkt');
  s.run.act('p1', { a: 'los', skin: 3, name: '  <b>Kai</b>\u202e\n  mit viel zu langem Namen ' });
  s.run.act('p2', { a: 'los', skin: 3, name: null });
  s.lauf(100);
  const [a, b] = [nr(s, 'p1'), nr(s, 'p2')];
  check(a.lebt && a.skin === 3 && a.variante === 0 && [...a.name].length <= 16 && !/[\u202e\n]/.test(a.name) && b.skin === 3 && b.variante > 0 && b.name === 'Name p2', 'Einstieg falsch: ' + JSON.stringify([a, b]));
  const alle = s.run.view('p1').leute;
  check(new Set(alle.map(f => f.skin + '/' + f.variante)).size === alle.length && new Set(alle.map(f => f.name)).size === alle.length, 'zwei Figuren sehen gleich aus oder heißen gleich');
  check(alle.every(f => f.skin < SKINS.length && f.variante < VARIANTEN), 'unbekannter Skin');
  // Voller Raum: höchstens 14 Figuren
  s.leute = ['p1', 'p2', ...Array.from({ length: 10 }, (_, i) => 'p' + (i + 10))];
  s.run.changed();
  s.leute.forEach(id => s.run.act(id, { a: 'los', skin: 0, name: 'Gleich' }));
  s.lauf(3000);
  const voll = s.run.view('p1').leute;
  check(voll.length === 14 && voll.filter(f => f.ki).length === 2 && !voll.some(f => f.id === 'b3'), 'voller Raum falsch: ' + voll.length);
  check(new Set(voll.map(f => f.skin + '/' + f.variante)).size === 14 && new Set(voll.map(f => f.name)).size === 14, 'voller Raum: Doppelte');
  s.leute = ['p1'];
  s.run.changed();
  s.lauf(4000);
  check(s.run.view('p1').leute.filter(f => f.ki).length === 9 && !nr(s, 'p2'), 'KI füllt nicht wieder auf');
  // Bestes Leben zählt genau einmal
  s.lauf(60000, () => { if (Math.random() < 0.1) s.run.act('p1', { a: 'w', w: Math.random() * 6 - 3 }); if (!nr(s, 'p1')?.lebt) s.run.act('p1', { a: 'los', skin: 3, name: 'Kai' }); });
  s.run.act('p1', { a: 'ende' });
  check(s.fertig, 'Ende geht nicht');
  for (const e of s.evs) {
    if (e.k !== 'claim-tot') continue;
    check(e.l.length === 5 && e.l.every(Number.isFinite) && e.l[2] >= 1 && e.l[2] <= e.l[3], 'Todesmeldung falsch');
  }
  check(s.punkte.p1 > 0 && s.punkte.p1 <= 1500 && !Object.keys(s.punkte).some(k => k[0] === 'k'), 'Punkte falsch: ' + JSON.stringify(s.punkte));
  check(s.ansichten < 160, 'zu viele Ansichten: ' + s.ansichten);
}
{ // Showdown: Uhr läuft erst mit dem ersten Menschen, danach Abpfiff, Ergebnis, Siegerehrung
  const s = raum({ modus: 'showdown', ki: 5 }, ['p1', 'p2']);
  s.lauf(20000);
  check(s.run.view('p1').rest === 0 && !s.timer && s.run.view('p1').phase === 'spiel', 'Uhr läuft ohne Mitspieler');
  s.run.act('p2', { a: 'los', skin: 1, name: 'Zwei' });
  check(s.run.view('p1').rest === R.showdown && s.evs.some(e => e.k === 'claim-runde'), 'Runde beginnt nicht neu');
  s.run.act('p1', { a: 'los', skin: 2, name: 'Eins' });
  s.lauf(R.showdown + 100);
  const e = s.evs.find(x => x.k === 'claim-ende')?.erg;
  check(e?.length === 7 && s.run.view('p1').phase === 'ende', 'kein Abpfiff');
  for (const z of e) check(z.punkte === Math.round(z.anteil * R.jeProzent + z.kills * R.jeKill) || Math.abs(z.punkte - z.anteil * R.jeProzent - z.kills * R.jeKill) < 1, 'Punkte im Ergebnis falsch');
  check(e.every((z, i) => !i || e[i - 1].punkte >= z.punkte) && (s.punkte.p2 ?? 0) === e.find(z => z.id === 'p2').punkte, 'Ergebnis falsch');
  s.run.act('p1', { a: 'runde' });
  check(s.run.view('p1').phase === 'spiel' && nr(s, 'p2').lebt && nr(s, 'p1').lebt && s.run.view('p1').rest === R.showdown, 'neue Runde falsch');
  s.lauf(R.showdown + 200);
  s.lauf(R.schluss + 200);
  check(s.fertig, 'keine Siegerehrung nach dem Ergebnis');
}
{ // Lange Lücke (Ruhezustand): kein Nachrechnen ohne Ende, Lenkbefehle werden gedrosselt
  const s = raum({ modus: 'endlos', ki: 9 }, ['p1']);
  s.run.act('p1', { a: 'los', skin: 0, name: 'A' });
  s.lauf(500);
  const vor = s.evs.filter(e => e.k === 'claim').at(-1).t;
  now += 3600e3;
  s.takt();
  const nach = s.evs.filter(e => e.k === 'claim').at(-1).t;
  check(nach - vor <= 600, 'Lücke wird nachgerechnet: ' + (nach - vor));
  now -= 7200e3; // Uhr zurückgestellt
  s.takt(); s.lauf(300);
  check(s.evs.filter(e => e.k === 'claim').at(-1).t > nach, 'nach dem Zurückstellen der Uhr steht das Spiel');
  // Neue KI-Leute sterben und kommen wieder, Nummern bleiben klein
  s.lauf(120000);
  check(s.run.view('p1').leute.every(f => f.nr <= 10), 'Nummern laufen davon');
}
for (const ki of [0, 5]) { const s = raum({ modus: 'endlos', ki }, ['p1']); s.lauf(1000); check(s.run.view('p1').leute.length === ki, 'Zahl der KI falsch'); }
check(def.id === 'claim' && def.open && def.min === 1 && def.settings.every(f => f.options.some(([v]) => v === f.def)) && def.steps.length === 3, 'Eintrag falsch');
check(Object.values(def.marks({ leute: [{ id: 'p1', ki: false, lebt: true, anteil: 12.4 }, { id: 'k1', ki: true, lebt: true, anteil: 3 }] })).length === 1, 'Abzeichen falsch');
Date.now = echt;
console.log(checks, 'Prüfungen, alles in Ordnung');
