// Pfand-Chaos: übersetzt zwischen Gastgeber und Spiel. Schreibt app.game, meldet alles Neue über den Bus. Vertrag: docs/pfand.md
import * as Z from './zahlen.js';
import { naeher } from './basis.js';

const FENSTER = 2000, FREMD = 200; // Mittel für „je Sekunde“, Mindestabstand fremder Griffe (ms)
const FUHREN = Z.UPGRADES.filter(u => u.alle);

export function createAbgleich(app, start, send) {
  const { game, bus } = app, da = Date.now();
  const fremd = new Map();                    // Griffe der anderen, bis sie gemeldet werden
  const ende = { gold: 0, fieber: 0, happy: 0 };
  let bereit = false, vorbei = 0, fenster = []; // vorbei = Nummer der letzten erledigten Gold-Dose
  game.s = { ...start.s, up: { ...start.s.up } }; // eigene Kopie: beim Gastgeber wäre es sonst sein eigener Stand
  Object.assign(game, { geld: game.s.geld, weg: game.s.weg, gold: null, fieber: 0, happy: 0, proSek: { dosen: 0, geld: 0 } });

  // ---- Zeiten ----
  function goldDa({ id, platz, left }) {
    if (id <= vorbei || left <= 0) return;
    ende.gold = Date.now() + left;
    if (game.gold?.id === id) { game.gold.left = left; return; }
    game.gold = { id, platz, left };
    bus.emit('gold', { id, platz, ms: left });
  }
  function goldWeg(verpasst) {
    if (!game.gold) return;
    const { id } = game.gold;
    vorbei = Math.max(vorbei, id);
    game.gold = null;
    if (verpasst) bus.emit('gold-weg', { id });
  }
  // was = 'fieber' oder 'happy'. info kommt nur vom Ereignis, die Ansicht gleicht bloß ab
  function an(was, ms, info) {
    const lief = game[was] > 0;
    if (ms <= 0) return aus(was);
    if (!lief && !info && ms < 800) return; // Rest einer Zeit, die hier schon abgelaufen ist
    ende[was] = Date.now() + ms;
    game[was] = ms;
    if (!lief || info) bus.emit(was, { ...info, ms });
  }
  function aus(was) {
    if (!game[was]) return;
    game[was] = 0;
    bus.emit(was + '-ende');
  }

  // ---- Stand ----
  function wechsel(phase) {
    if (game.phase === phase) return;
    game.phase = phase;
    if (phase !== 'fertig') return;
    goldWeg(false); aus('fieber'); aus('happy');
    game.weg = game.s.weg = Z.BERG;
    if (bereit) bus.emit('fertig');
  }
  function vonVorn(runde, name, info) {
    Object.assign(game.s, { geld: 0, weg: 0, up: {}, runde }, name === 'neu' && { dosen: 0, zeit: 0 });
    game.geld = game.weg = 0;
    for (const p of game.team) p.dosen = p.griffe = 0;
    fenster = [];
    fremd.clear();
    goldWeg(false); aus('fieber'); aus('happy');
    game.phase = 'sammeln';
    bus.emit(name, info);
  }
  // Nach oben läuft die Anzeige weich nach, nach unten springt sie sofort
  function kasse(geld, weg) {
    game.s.geld = geld; game.s.weg = weg;
    game.geld = Math.min(game.geld, geld);
    game.weg = Math.min(game.weg, weg);
  }

  function take(v) {
    const alter = v === start ? Date.now() - da : 0; // die erste Ansicht lag beim Laden herum
    if (bereit && v.s.runde > game.s.runde) vonVorn(v.s.runde, 'lieferung', { runde: v.s.runde, by: null });
    else if (bereit && (v.s.runde < game.s.runde || v.s.weg < game.s.weg - 1)) vonVorn(v.s.runde, 'neu', {});
    Object.assign(game, { me: v.me, watch: v.watch, host: v.host, solo: v.solo, leute: v.leute, team: v.team.map(p => ({ ...p })) });
    Object.assign(game.s, v.s, { up: { ...v.s.up } });
    kasse(v.s.geld, v.s.weg);
    wechsel(v.phase);
    an('fieber', v.fieber - alter);
    an('happy', v.happy - alter);
    if (v.gold) goldDa({ ...v.gold, left: v.gold.left - alter }); else goldWeg(!game.fieber);
    bereit = true;
  }

  const EV = {
    pfand(e) {
      kasse(e.g, e.w);
      game.s.dosen = e.d;
      fenster.push({ at: Date.now(), dosen: e.e[0], geld: e.e[1] });
      if (fenster.length > 60) fenster.shift(); // im Hintergrund räumt sonst niemand auf
      for (const [id, n, dosen, geld, combo, sack] of e.gr ?? []) {
        const p = game.team.find(q => q.id === id);
        if (p) { p.dosen += dosen; p.griffe += n; }
        if (id === game.me) continue; // eigene Griffe hat griff.js schon gezeigt
        const f = fremd.get(id) ?? fremd.set(id, { at: 0, dosen: 0, geld: 0, n: 0, sack: false }).get(id);
        f.dosen += dosen; f.geld += geld; f.n = combo; f.sack ||= !!sack;
      }
    },
    'pfand-kauf'({ key, by, stufe, geld }) {
      const u = Z.upgrade(key);
      if (!u) return;
      if (stufe > Z.stufe(game.s, key)) { game.s.up[key] = stufe; kasse(geld, game.s.weg); }
      bus.emit('kauf', { key, by, me: by === game.me, stufe, neu: stufe === 1, meile: !!u.rate && Z.meile({ up: { [key]: stufe - 1 } }, key) === stufe });
    },
    'pfand-fuhre'({ key, dosen, geld }) { bus.emit('fuhre', { key, dosen, geld }); },
    'pfand-gold'({ id, platz, ms }) { goldDa({ id, platz, left: ms }); },
    'pfand-gold-weg'({ id }) { if (game.gold?.id === id) goldWeg(true); vorbei = Math.max(vorbei, id); },
    'pfand-fieber'({ by, ms }) { goldWeg(false); an('fieber', ms, { by, me: by === game.me }); },
    'pfand-happy'({ ms }) { an('happy', ms, {}); },
    'pfand-fertig'() { wechsel('fertig'); },
    'pfand-lieferung'({ runde, by }) { if (runde > game.s.runde) vonVorn(runde, 'lieferung', { runde, by }); },
    'pfand-neu'({ by }) { vonVorn(0, 'neu', { by }); },
  };

  // ---- Je Bild ----
  function update(dt) {
    const t = Date.now(), { s } = game;
    for (const k of ['geld', 'weg']) {
      const v = naeher(game[k], s[k], 7, dt);
      game[k] = s[k] - v < Math.max(0.004, s[k] * 1e-7) ? s[k] : v;
    }
    if (game.gold) { game.gold.left = Math.max(0, ende.gold - t); if (!game.gold.left) goldWeg(true); }
    if (game.fieber && !(game.fieber = Math.max(0, ende.fieber - t))) { game.fieber = 1; aus('fieber'); }
    if (game.happy && !(game.happy = Math.max(0, ende.happy - t))) { game.happy = 1; aus('happy'); }

    // Griffe und Dauerlauf gemessen, Fuhren im Schnitt: sonst spränge die Anzeige bei jedem LKW
    while (fenster.length && t - fenster[0].at > FENSTER) fenster.shift();
    let dosen = 0, geld = 0;
    for (const f of fenster) { dosen += f.dosen; geld += f.geld; }
    dosen /= FENSTER / 1000; geld /= FENSTER / 1000;
    if (game.phase === 'sammeln') {
      let fuhren = 0;
      for (const u of FUHREN) fuhren += Z.rate(s, u.key);
      dosen += fuhren;
      geld += fuhren * Z.wert(s) * (game.fieber ? Z.FIEBER : 1) * (game.happy ? Z.HAPPY : 1);
    }
    const p = game.proSek;
    p.dosen = naeher(p.dosen, dosen, 5, dt); p.geld = naeher(p.geld, geld, 5, dt);
    if (p.dosen < 0.01) p.dosen = 0;
    if (p.geld < 0.001) p.geld = 0;

    for (const [id, f] of fremd) {
      if (!f.dosen || t - f.at < FREMD) continue;
      const von = app.team?.hand?.(id) ?? app.berg?.punkt?.(Math.random()) ?? [0, 1, 3];
      bus.emit('griff', { id, me: false, dosen: f.dosen, geld: f.geld, n: f.n, mal: Z.comboMal(s, f.n), sack: f.sack, von });
      Object.assign(f, { at: t, dosen: 0, geld: 0, sack: false });
    }
  }

  const schick = m => { if (!game.watch) send(m); }; // Zuschauer fassen nichts an
  const off = [
    bus.on('ui:kauf', ({ key }) => schick({ a: 'kauf', k: key })),
    bus.on('ui:gold', ({ id }) => schick({ a: 'gold', id })),
    bus.on('ui:lieferung', () => { if (game.host) schick({ a: 'lieferung' }); }),
    bus.on('ui:ende', () => { if (game.host) schick({ a: 'ende' }); }),
    bus.on('ui:neu', () => { if (game.host) schick({ a: 'neu' }); }),
  ];
  return {
    take, update, send: schick,
    event(e) { if (typeof e?.k === 'string' && Object.hasOwn(EV, e.k)) EV[e.k](e); },
    dispose() { off.forEach(f => f()); fremd.clear(); fenster = []; },
  };
}
