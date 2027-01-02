// Keller-Verräter: die KI. Läuft beim Gastgeber, auch für Spieler, die gerade weg sind. Vertrag: docs/verrat.md
// Jede Figur weiß nur, was api.sieht(m) ihr gezeigt hat, was alle wissen (Sabotage, Türen, Sitzung) und was im Chat steht.
// Überlegt wird alle paar Schritte, gelaufen in jedem. Je Schritt wird höchstens ein Weg gesucht.
import { R, FARBEN, klemm, weit } from './basis.js';
import { AUFGABEN, STATIONEN, LUKEN, RAEUME, TISCH, MONITOR, REPARATUR, KACHEL, W, H, sicht, tuerBei, raumBei, weg } from './karte.js';

// Regler fürs Gleichgewicht. arbeit: Sekunden je Aufgabe. bummel: Lust auf Umwege. mut: nach so vielen Sekunden schlägt ein Verräter auch mit einem fernen Zeugen zu.
export const REGLER = {
  arbeit: { kabel: 7, pfand: 9, pin: 7, takt: 8, muell: 7, laden: 8 },
  bummel: 0.5, geduld: 12, hoch: 1, mut: [14, 34], schwelle: 40, strom: 0.5, heizung: 0.92,
};
const IN = { strom: 'im Stromkeller', server: 'im Serverraum', gaming: 'in der Gaming-Ecke', lueftung: 'in der Lüftung', zentrale: 'in der Zentrale', heizung: 'im Heizungsraum', lager: 'im Pfandlager', werkstatt: 'in der Werkstatt' };
const BEI = { strom: 'beim Stromkeller', server: 'beim Serverraum', gaming: 'bei der Gaming-Ecke', lueftung: 'bei der Lüftung', zentrale: 'bei der Zentrale', heizung: 'beim Heizungsraum', lager: 'beim Pfandlager', werkstatt: 'bei der Werkstatt' };
const TUN = { kabel: 'Kabel geflickt', pfand: 'Dosen sortiert', pin: 'Codes getippt', takt: 'Sicherungen gestreichelt', muell: 'den Müll runtergebracht', laden: 'auf einen Ladebalken gestarrt' };
// Sätze: N = Person, O = Opfer, V = Ankläger, ORT, TUN
export const SAETZE = {
  tat: ['N hat O eingesackt, ORT! Direkt vor meiner Nase!', 'Ich hab alles gesehen: N stülpt O den Sack über, ORT!', 'N war’s! Sack auf, O rein, ORT!'],
  luke: ['N kam aus der Luke, ORT!', 'N ist aus der Kohlenluke gekrochen, ORT. Wer macht denn sowas?', 'N verschwindet einfach in der Luke, ORT. Ich kann das nicht.', 'Kohlenstaub an den Knien, N? Ich hab dich an der Luke gesehen, ORT!'],
  fund: ['O liegt verschnürt ORT. Der Sack zappelt noch.', 'Ich stolper ORT über einen Sack. Drin: O.', 'Schlechte Nachricht: O steckt im Sack, ORT.', 'Sack gefunden, ORT! Ich dachte erst, das sind Kartoffeln.'],
  daneben: ['N stand direkt daneben, ORT. Nur mal so.', 'Wer war noch da? N. ORT, zwei Schritte weg.', 'N, was hast du ORT neben dem Sack gemacht?', 'Ich sag nur: N, ORT, viel zu nah am Sack.'],
  zuletzt: ['O hab ich zuletzt mit N gesehen, ORT.', 'N und O waren ORT allein. Jetzt fehlt O.', 'Vorhin ORT: O und N. Nur einer ist noch da.'],
  widerspruch: ['N, du warst eben noch ORT!', 'Moment, N! Dich hab ich eben noch ORT gesehen.', 'N flunkert. Eben warst du noch ORT!', 'Komisch, N. Bei mir warst du ORT.'],
  alibi: ['N war bei mir, ORT. Passt.', 'Für N leg ich die Hand in den Heizkessel. Waren zusammen ORT.', 'N war die ganze Zeit ORT, hab ich gesehen.'],
  ort: ['Ich war ORT und hab TUN.', 'Ich? ORT. Hab brav TUN.', 'War ORT, hab TUN. Nichts gesehen.', 'ORT, hab TUN. Spannender wird’s nicht.'],
  ortKurz: ['Ich war ORT.', 'Ich bin nur ORT rumgelaufen.', 'War ORT, da war nix los.'],
  nichts: ['Ich hab nichts gesehen. Hier unten ist es dunkel wie im Gurkenglas.', 'Keine Ahnung. Ich hab mit einer Spinne geredet.', 'Nichts gesehen, aber es riecht verdächtig.', 'Hat jemand was? Ich hab nur Staub.', 'Können wir schnell machen? Mein Kakao wird kalt.', 'Ich verdächtige den Boiler. Der guckt so.'],
  nein: ['Ich? Niemals! Ich war ORT.', 'Quatsch, V! Ich war ORT.', 'Ich kann nicht mal einen Müllsack zuknoten. War ORT.', 'Falsche Spur. Ich war ORT, ehrlich.'],
  konter: ['V, du lenkst ab. Wo warst denn du?', 'Sagt ausgerechnet V. Sehr verdächtig.', 'Ich war’s nicht. Aber V ist ganz schön laut.'],
  glaub: ['N kommt mir komisch vor.', 'Ich trau N nicht über den Kellerweg.', 'Mein Bauch sagt N. Der hat aber auch Hunger.', 'N ist heute so leise. Zu leise.'],
  stimmtZu: ['Klingt logisch. N, sag was!', 'N also. Hab ich mir gedacht.', 'Bin dabei. N kriegt den Aufzug.'],
  glocke: ['Ich hab geläutet, weil N mir nicht geheuer ist.', 'Krisensitzung wegen N! Setzt euch.'],
  glockeLeer: ['Ich wollte nur mal hören, ob die Glocke geht.', 'Kurze Frage in die Runde: Wer benimmt sich komisch?'],
  passe: ['Ohne Beweis werf ich keinen raus.', 'Ich passe. Lieber keinen Falschen.', 'Keine Spur, keine Stimme.'],
  geist: ['Als Geist sieht man erst, wie staubig es hier ist.', 'Buh. Hört mich eh keiner.', 'Ich spuk dann mal weiter.', 'Im Sack war’s eigentlich ganz warm.'],
};
const NETTO = /nicht|kein|unschuldig|bei mir|mit mir|sauber|glaub(e|t)? (dir|ihm|ihr)/, HART = /luke|eingesackt|sack|gesehen|verräter|erwischt/, WEICH = /war|ist|lügt|verdächtig|komisch|raus|wählt|stimmt|sus/;

const rand = (a, b) => a + Math.random() * (b - a), wahr = p => Math.random() < p, eins = l => l[Math.floor(Math.random() * l.length)];
const frei = (x, y) => x > 0 && y > 0 && x < W && y < H && KACHEL[(y | 0) * W + (x | 0)] === 1;
// Passt die ganze Figur auf gerader Linie durch?
function gerade(x1, y1, x2, y2, zu) {
  const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 0.25), r = R.radius + 0.03;
  for (let i = 0; i <= n; i++) {
    const x = x1 + (x2 - x1) * i / (n || 1), y = y1 + (y2 - y1) * i / (n || 1);
    if (!frei(x - r, y - r) || !frei(x + r, y - r) || !frei(x - r, y + r) || !frei(x + r, y + r) || (zu.size && zu.has(tuerBei(x, y)))) return false;
  }
  return true;
}
// Treppen aus dem Kachelweg nehmen: immer zum fernsten Punkt, der geradeaus geht
function glatt(x, y, punkte, zu) {
  const out = [];
  for (let i = 0; i < punkte.length;) {
    let j = Math.min(punkte.length - 1, i + 14);
    while (j > i && !gerade(x, y, punkte[j][0], punkte[j][1], zu)) j--;
    out.push(punkte[j]); [x, y] = punkte[j]; i = j + 1;
  }
  return out;
}
// Freier Platz nah an einem Gerät, damit nicht alle auf demselben Fleck stehen
function platz(s, r = 1.35) {
  const raum = raumBei(s.x, s.y), l = [];
  for (let y = Math.floor(s.y - r); y <= s.y + r; y++) for (let x = Math.floor(s.x - r); x <= s.x + r; x++)
    if (frei(x + 0.5, y + 0.5) && Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y) <= r && raumBei(x + 0.5, y + 0.5) === raum && sicht(x + 0.5, y + 0.5, s.x, s.y)) l.push([x + 0.5, y + 0.5]);
  const p = l.length ? eins(l) : [s.x, s.y];
  return { x: p[0], y: p[1] };
}
function irgendwo(raum) {
  for (let i = 0; i < 20; i++) { const x = Math.floor(rand(raum.x, raum.x + raum.w)) + 0.5, y = Math.floor(rand(raum.y, raum.y + raum.h)) + 0.5; if (frei(x, y)) return { x, y }; }
  return { x: raum.x + raum.w / 2, y: raum.y + raum.h / 2 };
}
const abstandRaum = (r, x, y) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));
// Kennung eines Ortes: Raum oder 'g:' und der nächste Raum für Gänge
function ortBei(x, y) {
  const r = raumBei(x, y);
  return r ? r.id : 'g:' + RAEUME.reduce((a, b) => abstandRaum(b, x, y) < abstandRaum(a, x, y) ? b : a).id;
}
export const ortWort = o => !o ? 'im Keller' : o.startsWith('g:') ? 'im Gang ' + (BEI[o.slice(2)] ?? 'irgendwo') : IN[o] ?? 'im Keller';

export function createBots(api) {
  const koepfe = new Map();
  let phase = api.phase, still = 0, zuletztGesagt = [], wege = 0, letzte = null; // still: ab wann der Nächste reden darf, letzte: zuletzt gelesene Chatzeile

  // Wie viele am Tisch sitzen und wie viele Verräter es gibt, wissen alle. Je mehr Kellerkinder auf einen Verräter kommen,
  // desto gemütlicher arbeiten sie. Sind es wenige, lassen sich die Verräter mehr Zeit.
  const lage = () => { let n = 0; for (const m of api.men.values()) n += m.dabei; const v = Math.min(api.regeln.verraeter, n >= 7 ? 2 : 1); return (n - v) / v; };
  const ruhe = () => klemm((lage() / 5) ** REGLER.hoch * (4 / api.regeln.aufgaben) ** 0.7, 0.45, 1.8);
  const geduld = () => rand(0.5, 1) * klemm((5 - lage()) * REGLER.geduld, 0, 60) * api.regeln.abkling / 30;
  const neu = m => ({
    id: m.id, nr: m.nr, lebt: true, next: 0, ziel: null, weg: null, k: 0, bis: 0, pause: 0, px: m.x, py: m.y, pz: 0, haengt: 0,
    da: [], daZeit: 0, gesehen: {}, saecke: [], wissen: [], verd: {}, druck: {}, fund: 0, ort: null, arbeit: null, kollege: {},
    sabAn: false, sabZeit: 0, sabLust: false, hier: 0, geduld: 0, wechsel: 0, zoegern: 0, opfer: 0, selbst: null, lauer: 0, reden: [], antwort: null, stimmt: 0, behauptet: null, gesagt: [],
    fleiss: rand(0.85, 1.35), gesellig: rand(0, 1), glaube: rand(0.6, 1.1), plauder: rand(0.35, 1), mut: rand(...REGLER.mut), frech: rand(0, 1),
  });
  const kopf = m => { let b = koepfe.get(m.id); if (!b) koepfe.set(m.id, b = neu(m)); return b; };
  const team = m => m.rolle === 'verraeter' ? [...api.men.values()].filter(o => o.dabei && o.rolle === 'verraeter').map(o => o.nr) : [m.nr];
  // Nur in der Sitzung benutzen, dort weiß jeder, wer noch am Tisch sitzt
  const amTisch = () => [...api.men.values()].filter(o => o.dabei && o.lebt);
  const name = nr => { for (const m of api.men.values()) if (m.nr === nr) return m.name; return 'jemand'; };
  const mehr = (b, nr, n) => { if (nr && nr !== b.nr) b.verd[nr] = klemm((b.verd[nr] ?? 0) + n, -40, 200); };

  // ---- Laufen ----
  function setze(b, m, ziel) {
    if (b.ziel?.da) { if (b.ziel.art === 'kamera') api.act(m, { a: 'kamera', an: false }); if (b.ziel.s !== undefined) api.act(m, { a: 'auf', s: null }); }
    b.ziel = ziel; b.weg = null; b.k = 0; b.bis = 0; b.haengt = 0; b.pz = api.zeit; b.px = m.x; b.py = m.y;
  }
  function gehe(b, m, dt) {
    const z = b.ziel, t = api.zeit;
    if (!z || z.da || t < b.pause) return;
    if (!b.weg) {
      if (!m.lebt) b.weg = [[z.x, z.y]];
      else if (gerade(m.x, m.y, z.x, z.y, api.zu)) b.weg = [[z.x, z.y]];
      else if (wege > 0) { wege--; b.weg = glatt(m.x, m.y, weg(m.x, m.y, z.x, z.y, api.zu), api.zu); }
      else return;
      b.k = 0;
    }
    const p = b.weg[b.k];
    if (p && api.laufe(m, p[0], p[1], dt) < (b.k < b.weg.length - 1 ? 0.25 : 0.06)) b.k++;
    if (b.k >= b.weg.length) { z.da = true; b.bis = t + (z.dauer ?? 0) * 1000; if (z.s !== undefined) api.act(m, { a: 'auf', s: z.s }); if (z.art === 'kamera') api.act(m, { a: 'kamera', an: true }); return; }
    if (t - b.pz > (api.zu.size ? 2200 : 900)) { // klemmt es irgendwo? Neuer Weg, notfalls neues Ziel
      if (Math.hypot(m.x - b.px, m.y - b.py) < 0.5) { b.weg = null; if (++b.haengt > 4) b.ziel = null; } else b.haengt = 0;
      b.pz = t; b.px = m.x; b.py = m.y;
    }
  }

  // ---- Sehen und merken ----
  function schau(b, m) {
    const t = api.zeit, v = api.sieht(m), boese = team(m), da = v.leute.map(o => ({ nr: o.nr, x: o.x, y: o.y }));
    b.ort = ortBei(m.x, m.y);
    const weite = (m.rolle === 'verraeter' ? R.sichtVerraeter : api.sab?.art === 'strom' ? R.sichtDunkel : R.sicht) * 0.85;
    const klar = (x, y) => Math.hypot(m.x - x, m.y - y) < weite && sicht(m.x, m.y, x, y, api.zu);
    for (const s of v.saecke) {
      if (b.saecke.includes(s.id)) continue;
      b.saecke.push(s.id);
      const nah = da.filter(o => weit(o, s) < 4.5).sort((p, q) => weit(p, s) - weit(q, s)), ort = ortBei(s.x, s.y), vor = b.gesehen[s.nr];
      if (nah.length && vor && t - vor.t < 800 && weit(nah[0], s) < 1.8) { b.wissen.push({ art: 'tat', nr: nah[0].nr, opfer: s.nr, ort }); mehr(b, nah[0].nr, 110); }
      else if (nah.length) { b.wissen.push({ art: 'daneben', nr: nah[0].nr, opfer: s.nr, ort }); mehr(b, nah[0].nr, 34 / nah.length); }
    }
    // Weg oder plötzlich da, und zwar genau an einer Luke, die ich gut sehe
    if (t - b.daZeit < 700) {
      for (const o of b.da) if (!da.some(p => p.nr === o.nr) && !v.saecke.some(s => s.nr === o.nr)) anLuke(o);
      for (const o of da) if (!b.da.some(p => p.nr === o.nr) && !(t - (b.gesehen[o.nr]?.t ?? -9e9) < 1500) && Math.hypot(m.x - b.vx, m.y - b.vy) < 3 && sicht(b.vx, b.vy, o.x, o.y, api.zu) && Math.hypot(b.vx - o.x, b.vy - o.y) < weite) anLuke(o);
    }
    function anLuke(o) {
      if (boese.includes(o.nr) || !klar(o.x, o.y) || !LUKEN.some(l => weit(l, o) < 0.45) || b.wissen.some(w => w.art === 'luke' && w.nr === o.nr)) return;
      b.wissen.push({ art: 'luke', nr: o.nr, ort: ortBei(o.x, o.y) }); mehr(b, o.nr, 85);
    }
    for (const o of da) {
      b.kollege[o.nr] = Math.min(20000, (b.kollege[o.nr] ?? 0) + (t - b.daZeit < 700 ? t - b.daZeit : 0));
      b.gesehen[o.nr] = { x: o.x, y: o.y, t, ort: ortBei(o.x, o.y), mit: da.filter(p => p !== o && weit(p, o) < 4.5).map(p => p.nr), ich: weit(o, m) < 4.5 };
    }
    b.da = da; b.daZeit = t; b.vx = m.x; b.vy = m.y;
    return v;
  }

  // ---- Kellerkind ----
  const arbeitszeit = (b, art) => Math.max(R.aufgabeMin / 1000 + 1.5, (REGLER.arbeit[art] ?? 7) * b.fleiss * ruhe() * rand(0.85, 1.25));
  function aufgabe(b, m) {
    const offen = m.aufgaben.filter(a => !a.fertig);
    if (!offen.length) return null;
    const freund = m.lebt && wahr(b.gesellig * 0.7) ? b.da.find(o => (b.verd[o.nr] ?? 0) < 25) : null;
    let best = null, wert = Infinity;
    for (const a of offen) {
      const s = STATIONEN[AUFGABEN[a.id].orte[a.i]], d = weit(m, s) + (freund ? weit(freund, s) : 0) + rand(0, 16);
      if (d < wert) { wert = d; best = s; }
    }
    return { art: 'aufgabe', ...(m.lebt ? platz(best) : { x: best.x, y: best.y }), s: best.id, was: best.art, dauer: arbeitszeit(b, best.art) };
  }
  function bummeln(b, m) {
    if (wahr(0.12)) return { art: 'kamera', ...platz(MONITOR, 1.5), dauer: rand(5, 11) };
    const freund = wahr(b.gesellig * 0.6) && b.da.find(o => (b.verd[o.nr] ?? 0) < 25);
    if (freund) { const p = platz(freund, 2.2); return { art: 'bummel', ...p, dauer: rand(1, 4) }; }
    return { art: 'bummel', ...irgendwo(eins(RAEUME)), dauer: rand(1.5, 6) };
  }
  // Ziel erledigt? Danach ist b.ziel leer.
  function erledige(b, m) {
    const z = b.ziel;
    if (!z?.da || api.zeit < b.bis) return;
    if (z.art === 'aufgabe') { api.act(m, { a: 'fertig', s: z.s }); b.arbeit = { was: z.was, ort: ortBei(z.x, z.y) }; if (m.lebt) b.pause = api.zeit + rand(200, 1400); }
    if (z.art === 'tun') { b.arbeit = { was: z.was, ort: ortBei(z.x, z.y) }; b.pause = api.zeit + rand(200, 1400); }
    if (z.art === 'reparatur') api.act(m, { a: 'repariere', i: -1 - z.s });
    if (z.art === 'glocke') api.act(m, { a: 'glocke' });
    if (phase !== api.phase) return; // die Tat hat die Runde weitergeschaltet
    setze(b, m, null);
  }
  function repariere(b, m) {
    const sab = api.sab, t = api.zeit;
    if (!sab) { b.sabAn = false; if (b.ziel?.art === 'reparatur') setze(b, m, null); return false; }
    if (!b.sabAn) { b.sabAn = true; b.sabZeit = t + rand(900, 3600); b.sabLust = wahr(REGLER[sab.art]); }
    if (t < b.sabZeit) return false;
    if (!b.sabLust) { if (t - b.sabZeit > 9000) { b.sabZeit = t; b.sabLust = wahr(0.6); } return false; }
    if (b.ziel?.art === 'reparatur') { if (!sab.ok[-1 - b.ziel.s]) return true; }
    const offen = REPARATUR[sab.art].map((o, i) => ({ o, i })).filter(e => !sab.ok[e.i]).sort((p, q) => weit(m, p.o) - weit(m, q.o));
    const e = offen.length > 1 && wahr(0.25) ? offen[1] : offen[0];
    if (!e) return false;
    setze(b, m, { art: 'reparatur', ...platz(e.o), s: -1 - e.i, dauer: rand(2.2, 4.5) });
    return true;
  }
  function kind(b, m, v) {
    const t = api.zeit;
    if (v.saecke.length) {
      const s = v.saecke[0];
      b.fund ||= t + rand(350, 1200);
      if (t >= b.fund) {
        if (weit(m, s) <= R.melden) { api.act(m, { a: 'melde', id: s.id }); if (api.phase !== 'spiel') return; }
        if (b.ziel?.art !== 'sack') setze(b, m, { art: 'sack', x: s.x, y: s.y });
      }
      return;
    }
    b.fund = 0;
    // Ganz sicher einen erwischt: zur Glocke
    const sicher = b.wissen.some(w => w.art === 'luke' || w.art === 'tat');
    if (sicher && m.knopf > 0 && api.sab?.art !== 'heizung' && t > api.glockeAb - 4000) {
      if (b.ziel?.art !== 'glocke') { const a = Math.atan2(m.y - TISCH.y, m.x - TISCH.x); setze(b, m, { art: 'glocke', ...platz({ x: TISCH.x + Math.cos(a) * 3.3, y: TISCH.y + Math.sin(a) * 2.8 }, 1.6), dauer: Math.max(0.3, (api.glockeAb - t) / 1000 - 3) }); }
      return erledige(b, m);
    }
    if (b.ziel?.art === 'glocke') setze(b, m, null);
    if (repariere(b, m)) return erledige(b, m);
    erledige(b, m);
    if (api.phase !== 'spiel' || b.ziel) return;
    // Allein mit jemand Verdächtigem: lieber woanders hin
    const wer = b.da.length === 1 && (b.verd[b.da[0].nr] ?? 0) > 45;
    setze(b, m, (wer || wahr(REGLER.bummel * b.fleiss * ruhe() * 0.8) ? null : aufgabe(b, m)) ?? bummeln(b, m));
  }
  function geist(b, m) {
    erledige(b, m);
    if (api.phase !== 'spiel' || b.ziel) return;
    if (wahr(0.14)) api.act(m, { a: 'spuk', art: wahr(0.5) ? 'licht' : 'knarren' });
    setze(b, m, m.rolle === 'verraeter' || wahr(0.45) ? { art: 'bummel', ...irgendwo(eins(RAEUME)), dauer: rand(1, 6) } : aufgabe(b, m) ?? { art: 'bummel', ...irgendwo(eins(RAEUME)), dauer: rand(2, 8) });
  }

  // ---- Verräter ----
  function soTun(b, m, fern = 5) {
    let s = eins(STATIONEN);
    for (let i = 0; i < 8 && weit(m, s) < fern; i++) s = eins(STATIONEN);
    return { art: 'tun', ...platz(s), was: s.art, dauer: arbeitszeit(b, s.art) };
  }
  function nachTat(b, m) {
    const raum = raumBei(m.x, m.y)?.id, luke = LUKEN.filter(l => weit(l, m) < 10 && ortBei(l.x, l.y) === b.ort).sort((p, q) => weit(p, m) - weit(q, m))[0];
    b.opfer = 0; b.zoegern = 0; b.hier = api.zeit; b.geduld = geduld(); b.selbst = wahr(0.16 + b.frech * 0.2);
    b.lauer = 0;
    if (luke && raum && wahr(0.4)) api.act(m, { a: 'sabotage', art: 'tueren', raum });
    setze(b, m, luke && wahr(0.8) ? { art: 'luke', x: luke.x, y: luke.y, id: luke.id } : { ...soTun(b, m, 16), art: 'flucht' });
  }
  function sabotiere(b, m, allein) {
    const t = api.zeit;
    if (t < b.lauer) return;
    const raum = raumBei(m.x, m.y)?.id;
    if (allein && raum && raum !== 'zentrale' && t >= m.sackAb - 1500 && api.sab?.art !== 'heizung' && t >= (api.tuerAb.get(raum) ?? 0)) { b.lauer = t + rand(5000, 9000); if (wahr(0.35)) return api.act(m, { a: 'sabotage', art: 'tueren', raum }); }
    if (api.sab || t < api.sabAb) return;
    b.lauer = t + rand(6000, 24000);
    if (wahr(0.6)) api.act(m, { a: 'sabotage', art: wahr(m.sackAb - t < 9000 ? 0.62 : 0.4) ? 'strom' : 'heizung' });
  }
  function verraeter(b, m, v) {
    const t = api.zeit, boese = team(m), bereit = t >= m.sackAb + b.geduld * 1000, strom = api.sab?.art === 'strom';
    const kinder = b.da.filter(o => !boese.includes(o.nr)), zeugen = kinder.filter(o => weit(o, m) < (strom ? 4 : 9.5));
    // Jemand kommt dazu, solange ich neben dem Sack stehe: schnell selbst melden
    const s = v.saecke.find(k => weit(k, m) < R.melden);
    if (s && b.selbst && zeugen.length) { b.fund ||= t + rand(500, 1300); if (t >= b.fund) { api.act(m, { a: 'melde', id: s.id }); if (api.phase !== 'spiel') return; } } else b.fund = 0;
    sabotiere(b, m, kinder.length === 1);
    if (api.phase !== 'spiel') return;
    if (b.ziel?.art === 'luke') { if (b.ziel.da) { const id = b.ziel.id; setze(b, m, null); if (!kinder.length) { b.hier = t + rand(900, 2200); api.act(m, { a: 'luke', id }); } } return; }
    if (b.ziel?.art === 'flucht') { if (b.ziel.da && t >= b.bis) erledige(b, m); if (t - b.hier < 7000) return; }
    if (bereit && kinder.length) {
      const mutig = t - m.sackAb > b.mut * 1000, dreist = t - m.sackAb > 75000; // dreist: Zeugen egal, sonst hängt die Runde, wenn die Letzten nebeneinander stehen
      const o = kinder.map(k => ({ k, z: dreist ? 0 : zeugen.filter(a => a !== k && (!mutig || weit(a, k) < 5.5)).length, d: weit(k, m) })).filter(e => e.z === 0).sort((p, q) => p.d - q.d)[0];
      if (o) {
        if (b.opfer !== o.k.nr) { b.opfer = o.k.nr; b.zoegern = 0; }
        if (o.d <= R.sack) {
          b.zoegern ||= t + rand(150, 1100);
          if (t >= b.zoegern) { api.act(m, { a: 'sack', nr: o.k.nr }); if (api.phase !== 'spiel') return; if (m.sackAb > t) return nachTat(b, m); }
          return;
        }
        if (b.ziel?.art !== 'jagd' || b.ziel.da || weit(b.ziel, o.k) > 1.2) setze(b, m, { art: 'jagd', x: o.k.x, y: o.k.y, nr: o.k.nr });
        return;
      }
    }
    b.opfer = 0; b.zoegern = 0;
    if (b.ziel?.art === 'jagd' && (b.ziel.da || kinder.length)) setze(b, m, null);
    if (api.sab?.art === 'heizung' && !b.sabAn) { b.sabAn = true; if (wahr(0.4)) setze(b, m, { art: 'tun', ...platz(eins(REPARATUR.heizung)), was: 'takt', dauer: rand(2, 4) }); } // mitlaufen, sieht besser aus
    if (!api.sab) b.sabAn = false;
    erledige(b, m);
    if (api.phase !== 'spiel' || b.ziel) return;
    if (bereit || m.sackAb - t < 7000) { // auf die Suche, am liebsten dorthin, wo jemand allein war
      const spur = Object.entries(b.gesehen).filter(([nr, g]) => !boese.includes(+nr) && t - g.t < 25000 && !g.mit.length).sort((p, q) => q[1].t - p[1].t)[0];
      if (spur && wahr(0.55)) { const g = spur[1]; delete b.gesehen[spur[0]]; return setze(b, m, { art: 'bummel', x: g.x, y: g.y, dauer: rand(0.2, 1) }); }
      const l = LUKEN.find(k => weit(k, m) < 6 && ortBei(k.x, k.y) === b.ort);
      if (l && !kinder.length && wahr(0.3)) return setze(b, m, { art: 'luke', x: l.x, y: l.y, id: l.id });
      return setze(b, m, wahr(0.6) ? { art: 'bummel', ...irgendwo(eins(RAEUME)), dauer: rand(0.3, 2) } : { ...soTun(b, m), dauer: rand(1.5, 4) });
    }
    setze(b, m, soTun(b, m));
  }
  function inLuke(b, m) { // warten, im Netz wechseln, raus, wenn keiner guckt
    const t = api.zeit;
    if (t < b.hier) return;
    b.hier = t + rand(700, 1800);
    const boese = team(m), allein = !b.da.some(o => !boese.includes(o.nr)), hier = LUKEN[m.luke];
    b.wechsel++;
    if (b.wechsel > 1 && (allein || b.wechsel > 9)) { b.wechsel = 0; b.daZeit = 0; return api.act(m, { a: 'luke', id: null }); }
    const l = LUKEN.filter(k => k.netz === hier.netz && k.id !== hier.id);
    if (l.length) api.act(m, { a: 'luke', id: eins(l).id });
  }

  // ---- Reden ----
  function satz(art, { N, O, V, ort, was } = {}) {
    const wort = { N: N && name(N), O: O && name(O), V: V && name(V), ORT: ortWort(ort), TUN: TUN[was] ?? 'nachgedacht' };
    const fuelle = k => k.replace(/\b(ORT|TUN|N|O|V)\b/g, w => wort[w] || 'jemand').replace(/(^|[.!?:] )(im|in|beim|bei) /g, (_, v, w) => v + w[0].toUpperCase() + w.slice(1) + ' ');
    const passt = SAETZE[art].filter(k => fuelle(k).length < R.chat), frisch = passt.filter(k => !zuletztGesagt.includes(k));
    const s = eins(frisch.length ? frisch : passt.length ? passt : SAETZE[art]);
    zuletztGesagt.push(s); if (zuletztGesagt.length > 40) zuletztGesagt.shift();
    return fuelle(s);
  }
  // Was b als Nächstes sagen will: { art, N, O, ort, was, sagt: { art: 'klage'|'alibi'|'ort'|null, nr, kraft } }
  function beitrag(b, m) {
    const s = api.sitzung, tisch = amTisch().map(o => o.nr), boese = team(m), schurke = m.rolle === 'verraeter', neuArt = a => !b.gesagt.includes(a), lebt = nr => tisch.includes(nr);
    const erster = s.von === b.nr, klage = (art, N, O, ort, kraft) => ({ art, N, O, ort, sagt: { art: 'klage', nr: N, kraft } });
    if (erster && neuArt('fund') && s.grund === 'fund') return { art: 'fund', O: s.opfer, ort: b.fundort, sagt: null };
    if (!schurke) {
      for (const [art, kraft] of [['tat', 80], ['luke', 65], ['daneben', 26]]) { const w = b.wissen.find(k => k.art === art && lebt(k.nr)); if (w && neuArt(art)) return klage(art, w.nr, w.opfer, w.ort, kraft); }
      if (erster && s.grund === 'glocke' && neuArt('glocke')) { const v = schlimmster(b, tisch); return v && b.verd[v] > 30 ? klage('glocke', v, 0, null, 15) : { art: 'glockeLeer', als: 'glocke', sagt: null }; }
      const g = s.opfer && b.gesehen[s.opfer];
      if (g && neuArt('zuletzt') && g.mit.length === 1 && lebt(g.mit[0]) && !g.ich && api.zeit - g.t < 60000) return klage('zuletzt', g.mit[0], s.opfer, g.ort, 20);
      if (b.ertappt && lebt(b.ertappt.nr) && neuArt('widerspruch')) return klage('widerspruch', b.ertappt.nr, 0, b.ertappt.ort, 24);
      const mit = Object.keys(b.kollege).map(Number).find(nr => lebt(nr) && b.kollege[nr] > 7000 && (b.verd[nr] ?? 0) < 30 && b.gesehen[nr] && b.sitzAb - b.gesehen[nr].t < 9000);
      if (mit && neuArt('alibi') && (wahr(0.6) || (b.druck[mit] ?? 0) > 15)) return { art: 'alibi', N: mit, ort: b.gesehen[mit].ort, sagt: { art: 'alibi', nr: mit, kraft: 22 } };
    } else {
      const freund = boese.find(nr => nr !== b.nr && lebt(nr) && (b.druck[nr] ?? 0) > 20);
      if (freund && neuArt('alibi') && wahr(0.4)) return { art: 'alibi', N: freund, ort: b.behauptet, sagt: { art: 'alibi', nr: freund, kraft: 22 } };
      const opfer = tisch.filter(nr => !boese.includes(nr)), ziel = opfer.sort((p, q) => (b.druck[q] ?? 0) - (b.druck[p] ?? 0) + rand(-12, 12))[0];
      if (ziel && neuArt('luege') && wahr(0.3 + b.frech * 0.35)) {
        if (s.grund === 'fund' && erster) return { ...klage('daneben', ziel, s.opfer, b.fundort, 24), als: 'luege' };
        const g = b.gesehen[ziel];
        if (s.opfer && g && wahr(0.6)) return { ...klage('zuletzt', ziel, s.opfer, g.ort, 20), als: 'luege' };
        return { ...klage((b.druck[ziel] ?? 0) > 18 ? 'stimmtZu' : 'glaub', ziel, 0, null, 10), als: 'luege' };
      }
    }
    if (neuArt('ort')) return { art: b.arbeit ? 'ort' : 'ortKurz', als: 'ort', ort: b.behauptet, was: b.arbeit?.was, sagt: { art: 'ort', ort: b.behauptet } };
    const v = schurke ? 0 : schlimmster(b, tisch);
    if (v && b.verd[v] > 26 && neuArt('glaub')) return { ...klage((b.druck[v] ?? 0) > 20 ? 'stimmtZu' : 'glaub', v, 0, null, 10), als: 'glaub' };
    return neuArt('nichts') ? { art: wahr(0.3) && api.zeit > api.sitzung.redenBis ? 'passe' : 'nichts', als: 'nichts', sagt: null } : null;
  }
  const schlimmster = (b, tisch) => tisch.filter(nr => nr !== b.nr).sort((p, q) => (b.verd[q] ?? 0) - (b.verd[p] ?? 0))[0] ?? 0;
  function sprich(b, m, was) {
    lies(); // erst zuhören, die eigene Zeile wird unten nicht noch einmal gedeutet
    const t = satz(was.art, was), vorher = api.sitzung.chat.at(-1);
    api.act(m, { a: 'sag', t });
    const zeile = api.sitzung?.chat.at(-1);
    if (!zeile || zeile === vorher) return false;
    letzte = zeile;
    b.gesagt.push(was.als ?? was.art);
    still = api.zeit + 900 + t.length * rand(16, 26);
    if (m.lebt && was.sagt) hoere({ von: b.nr, ...was.sagt });
    return true;
  }
  // Alle am Tisch hören eine Aussage und machen sich ihren Reim darauf
  function hoere(a) {
    for (const m of api.men.values()) {
      if (!m.auto || !m.dabei || !m.lebt || m.nr === a.von) continue;
      const b = kopf(m), treu = klemm(1 - (b.verd[a.von] ?? 0) / 90, 0.05, 1) * b.glaube, schurke = m.rolle === 'verraeter';
      if (a.art === 'klage') {
        b.druck[a.nr] = (b.druck[a.nr] ?? 0) + a.kraft;
        if (a.nr === b.nr) { mehr(b, a.von, schurke ? 0 : 12 + a.kraft * 0.25); if (!b.antwort && b.gesagt.filter(s => s === 'nein').length < 2) b.antwort = { t: api.zeit + rand(1200, 3200), von: a.von }; continue; }
        const g = b.gesehen[a.nr], beiMir = g && b.sitzAb - g.t < 5000 && (b.kollege[a.nr] ?? 0) > 9000;
        mehr(b, a.nr, a.kraft * treu * (beiMir ? 0.35 : 1));
        if (beiMir && a.kraft > 20) mehr(b, a.von, 12);
      } else if (a.art === 'alibi') { b.druck[a.nr] = (b.druck[a.nr] ?? 0) - a.kraft * 0.5; if (a.nr !== b.nr && !b.wissen.some(w => w.nr === a.nr)) mehr(b, a.nr, -a.kraft * treu); }
      else if (a.art === 'ort' && a.ort) { // passt das zu dem, was ich gesehen habe?
        const g = b.gesehen[a.von], r = RAEUME.find(k => k.id === a.ort.replace('g:', ''));
        if (!g || !r) continue;
        const her = (b.sitzAb - g.t) / 1000;
        if (her < 9 && abstandRaum(r, g.x, g.y) > her * R.tempo + 5) { mehr(b, a.von, 26); b.ertappt = { nr: a.von, ort: g.ort }; if (b.reden.length < 2) b.reden.push(api.zeit + rand(1200, 3000)); }
      }
    }
  }
  // Was Menschen schreiben: Namen oder Farben heraussuchen und grob deuten
  function verstehe(c) {
    const t = c.t.toLowerCase(), tisch = amTisch();
    if (c.geist) return;
    const wort = new Set(t.split(/[^\p{L}\p{N}]+/u));
    const wen = tisch.filter(o => o.nr !== c.nr && (t.includes(o.name.toLowerCase()) || o.name.toLowerCase().split(/[^\p{L}\p{N}]+/u).some(w => w.length > 3 && wort.has(w)) || wort.has(FARBEN[o.farbe]?.[0].toLowerCase())));
    if (/\bwo\b.*\?/.test(t)) { for (const m of wen.length ? wen : tisch) if (m.auto) { const b = kopf(m); b.gesagt = b.gesagt.filter(s => s !== 'ort'); if (wen.length || wahr(0.4)) b.reden.push(api.zeit + rand(1000, 4000)); } return; }
    for (const o of wen.slice(0, 2)) {
      if (NETTO.test(t)) hoere({ von: c.nr, art: 'alibi', nr: o.nr, kraft: 18 });
      else hoere({ von: c.nr, art: 'klage', nr: o.nr, kraft: (HART.test(t) ? 42 : WEICH.test(t) ? 24 : 12) * ((kopfDruck(o.nr, c.nr)) ? 0.3 : 1) });
    }
  }
  let genannt = []; // 'wer:wen' dieser Sitzung, dreimal dasselbe rufen hilft nicht
  function kopfDruck(nr, von) { const k = von + ':' + nr, schon = genannt.includes(k); if (!schon) genannt.push(k); return schon; }
  function lies() {
    const l = api.sitzung?.chat;
    if (!l?.length || l.at(-1) === letzte) return;
    let i = l.length - 1;
    while (i > 0 && l[i - 1] !== letzte) i--;
    const neue = l.slice(i);
    letzte = l.at(-1);
    for (const c of neue) verstehe(c);
  }
  function sitze(b, m) {
    const t = api.zeit, s = api.sitzung;
    if (!m.lebt) { if (b.reden.length && t >= b.reden[0]) { b.reden.length = 0; if (b.gesagt.length === 0 && wahr(0.25)) { api.act(m, { a: 'sag', t: satz('geist') }); b.gesagt.push('geist'); letzte = s.chat.at(-1); } } return; }
    const ruhig = t >= still;
    if (b.antwort && t >= b.antwort.t && ruhig) {
      const von = b.antwort.von;
      b.antwort = null;
      const konter = b.gesagt.includes('nein') || wahr(0.25);
      sprich(b, m, konter ? { art: 'konter', als: 'nein', V: von, sagt: { art: 'klage', nr: von, kraft: 6 } } : { art: 'nein', V: von, ort: b.behauptet, sagt: { art: 'ort', ort: b.behauptet } });
    } else if (b.reden.length && t >= b.reden[0] && ruhig) {
      b.reden.shift();
      const was = beitrag(b, m);
      if (was) sprich(b, m, was);
    }
    if (s.redenBis && t >= s.redenBis + b.stimmt && !s.stimmen.has(m.nr)) api.act(m, { a: 'stimme', nr: wahl(b, m) });
  }
  function wahl(b, m) {
    const tisch = amTisch().map(o => o.nr), boese = team(m);
    if (m.rolle === 'verraeter') {
      const freund = boese.find(nr => nr !== b.nr && (b.druck[nr] ?? 0) > 95);
      if (freund && tisch.includes(freund) && wahr(0.6)) return freund; // der ist nicht mehr zu retten
      const z = tisch.filter(nr => !boese.includes(nr)).sort((p, q) => (b.druck[q] ?? 0) - (b.druck[p] ?? 0))[0] ?? 0;
      return (b.druck[z] ?? 0) > 14 || wahr(0.25) ? z : 0;
    }
    let best = 0, wert = REGLER.schwelle - (tisch.length <= 4 ? 16 : 0) + rand(-6, 6);
    for (const nr of tisch) { const v = (b.verd[nr] ?? 0) + rand(-7, 7); if (nr !== b.nr && v > wert) { wert = v; best = nr; } }
    return best;
  }

  // ---- Phasen ----
  function wechsel(alt) {
    const t = api.zeit;
    phase = api.phase;
    if (phase === 'rollen' || phase === 'lobby') { koepfe.clear(); zuletztGesagt = []; }
    if (phase === 'alarm') {
      genannt = []; letzte = api.sitzung.chat.at(-1) ?? null; still = 0;
      for (const m of api.men.values()) if (m.auto && m.dabei) {
        const b = kopf(m), s = api.sitzung;
        Object.assign(b, { sitzAb: t, ziel: null, weg: null, da: [], druck: {}, gesagt: [], antwort: null, ertappt: null, fundort: b.ort, behauptet: b.arbeit?.ort ?? b.ort });
        if (m.rolle === 'kind') b.behauptet = b.ort; // die Wahrheit
        if (b.arbeit && b.arbeit.ort !== b.behauptet) b.arbeit = null;
        if (m.rolle !== 'kind' && !b.arbeit) b.behauptet = eins(RAEUME).id;
        // Wer hat wann was zu sagen? Wer etwas weiß, zuerst
        const eilig = s.von === b.nr ? 200 : b.wissen.length ? rand(1500, 4500) : rand(3000, 15000), ab = t + R.alarm;
        b.reden = s.von === b.nr || b.wissen.length || wahr(b.plauder) ? [ab + eilig] : [];
        if (b.reden.length && (b.wissen.length || s.von === b.nr || wahr(b.plauder * 0.7))) b.reden.push(ab + eilig + rand(4500, 14000));
        b.stimmt = rand(1500, 15000);
      }
    }
    if (phase === 'rauswurf') lerne();
    if (phase === 'spiel') {
      for (const b of koepfe.values()) {
        Object.assign(b, { geduld: 0, ziel: null, weg: null, next: t + rand(0, 400), pause: t + rand(200, 2600), da: [], daZeit: 0, gesehen: {}, saecke: [], wissen: [], kollege: {}, reden: [], antwort: null, fund: 0, arbeit: null, sabAn: false, opfer: 0, zoegern: 0, selbst: null, lauer: t + rand(4000, 20000), wechsel: 0, hier: 0 });
        for (const m of api.men.values()) if (m.id === b.id) b.geduld = geduld();
        if (alt === 'rauswurf') for (const nr in b.verd) b.verd[nr] *= 0.6;
      }
    }
  }
  // Der Rauswurf zeigt allen, ob es der Richtige war. Danach weiß man, wem man glauben kann.
  function lerne() {
    const zahl = new Map();
    for (const [, nr] of api.sitzung.ergebnis ?? []) zahl.set(nr, (zahl.get(nr) ?? 0) + 1);
    const [top, zweiter] = [...zahl].sort((p, q) => q[1] - p[1]), nr = top && top[0] && top[1] !== zweiter?.[1] ? top[0] : 0;
    if (!nr) return;
    let boese = false;
    for (const m of api.men.values()) if (m.nr === nr) boese = m.rolle === 'verraeter';
    for (const m of api.men.values()) if (m.auto && m.dabei && m.lebt && m.rolle === 'kind') for (const [wer, wen] of api.sitzung.ergebnis) mehr(kopf(m), wer, wen === nr ? boese ? -14 : 7 : boese ? 7 : 0);
  }

  return {
    update(dt) {
      const t = api.zeit;
      if (api.phase !== phase) wechsel(phase);
      wege = 1;
      if (phase === 'sitzung') lies();
      if (phase !== 'spiel' && phase !== 'sitzung' && phase !== 'lobby') return;
      for (const m of api.men.values()) {
        if (!m.auto) { koepfe.delete(m.id); continue; }
        if (!m.dabei) continue;
        const b = kopf(m);
        if (phase === 'sitzung') sitze(b, m);
        else if (phase === 'lobby') {
          if (!b.ziel || b.ziel.da) { if (t > b.next) { b.next = t + rand(2500, 9000); const z = RAEUME.find(r => r.id === 'zentrale') ?? RAEUME[0]; setze(b, m, { art: 'bummel', ...irgendwo(z) }); } }
          gehe(b, m, dt);
        } else {
          if (b.lebt !== m.lebt) { b.lebt = m.lebt; b.pause = t + 1500; setze(b, m, null); }
          if (t >= b.next) {
            b.next = t + rand(200, 380);
            const v = m.lebt ? schau(b, m) : null;
            if (m.luke !== null) inLuke(b, m); else if (!v) geist(b, m); else if (m.rolle === 'verraeter') verraeter(b, m, v); else kind(b, m, v);
            if (api.phase !== 'spiel') return; // Sitzung oder Ende ausgelöst
          }
          if (m.luke === null) gehe(b, m, dt);
        }
      }
    },
    sichern: () => ({ phase, still, zuletztGesagt: [...zuletztGesagt], genannt: [...genannt], koepfe: [...koepfe.values()] }),
    laden(s) {
      koepfe.clear();
      letzte = api.sitzung?.chat.at(-1) ?? null;
      phase = api.phase;
      if (!s) return;
      ({ phase, still } = s); zuletztGesagt = [...s.zuletztGesagt]; genannt = [...s.genannt];
      for (const b of s.koepfe) koepfe.set(b.id, b);
    },
  };
}
