// Keller-Karten: Regeln beim Gastgeber. geben -> zug -> ende. Vertrag: docs/karten.md
// Nur Math.random und ctx-Zeit, damit ein neuer Gastgeber die Runde nachspielen kann.
import { cleanFig, randomFig } from '../figur.js';
import { shuffle } from '../util.js';
import { ANZAHL, FARBEN, gleich, karteVon, punkte } from './deck.js';
import { plan } from './bots.js';

const GEBEN_MS = 1800, ENDE_MS = 15000, PAUSE_MS = 1800, SCHON_MS = 900;
const KI_NAMEN = ['KI Kalle', 'KI Motte', 'KI Brösel', 'KI Sigi', 'KI Trude', 'KI Pelle'];
const PLUS = { '+2': 2, '+4': 4 };

// denk: die KI, der Test setzt hier eine eigene ein
export function create(ctx, s = {}, save, denk = plan) {
  const one = (v, list, def) => list.includes(v) ? v : def;
  const regeln = { stapeln: !!one(s.stapeln, [0, 1], 1), siebennull: !!one(s.siebennull, [0, 1], 0), dazwischen: !!one(s.dazwischen, [0, 1], 1) };
  const tisch = one(s.tisch, [0, 4, 5, 6], 4), of = one(s.rounds, [1, 3, 5], 3), time = one(s.time, [10, 15, 25], 15) * 1000;
  const ruecken = one(s.ruecken, ['keller', 'cyber', 'energie'], 'keller');

  const totals = new Map();   // Gesamtpunkte je Sitz
  const planned = new Set();  // schon eingeplante KI-Züge dieser Runde
  let sitze = [], round = -1, phase, total = 0, zug = 0, seq = 0, log = [], over = false;
  let haende, stapel, ablage; // ablage: { k, f, id }, die oberste zuletzt
  let dran = 0, richtung = 1, erster = null, gezogen = null, strafe = 0, strafeArt = null, leer = 0;
  let gerufen, offen, ready, ergebnis, jobs = []; // offen: Sitz -> seit wann

  const menschen = () => ctx.online().filter(id => !ctx.isBot(id));
  const isKI = id => sitze.find(x => x.id === id)?.ki || ctx.isBot(id) || !ctx.online().includes(id);
  const name = x => !x.ki && ctx.online().includes(x.id) ? ctx.name(x.id) : x.name;
  const index = id => sitze.findIndex(x => x.id === id);
  const weg = (i, n) => ((i + richtung * n) % sitze.length + sitze.length) % sitze.length;
  const oben = () => ablage.at(-1);
  const farbe = () => oben().f ?? karteVon(oben().k).f;
  const note = (t, mehr) => { log = [...log, { n: ++seq, t, ...mehr }].slice(-24); };

  // ---- Zeit ----
  // ctx.phase löscht alle Zeitgeber, darum merken wir uns Fälligkeiten und stellen sie neu
  function arm(j) {
    ctx.also(Math.max(0, j.at - ctx.now()), () => {
      const i = jobs.indexOf(j);
      if (i < 0 || over) return;
      jobs.splice(i, 1);
      if (j.m && isKI(j.id)) tu(j.id, j.m);
      think();
    });
  }
  function job(ms, id, m, key) {
    const j = { at: ctx.now() + ms, id, m, key };
    jobs.push(j);
    arm(j);
  }
  function setPhase(ms, fn) {
    total = ms;
    ctx.phase(ms, () => { fn(); think(); });
    jobs.forEach(arm);
  }
  // Jede KI darf nach jeder Änderung planen, jeder key nur einmal
  function think() {
    if (over) return;
    for (const x of sitze) {
      if (!isKI(x.id)) continue;
      try {
        for (const p of denk(sicht(x.id, x))) {
          const key = x.id + ' ' + p.key;
          if (planned.has(key) || !p.m) continue;
          planned.add(key);
          job(Number.isFinite(p.ms) ? Math.min(30000, Math.max(100, p.ms)) : 1000, x.id, p.m, p.key);
        }
      } catch (e) { console.error('Keller-Karten KI', e); }
    }
  }

  // ---- Runde ----
  function runde() {
    round++;
    // Wer noch da ist, behält seinen Platz. Neue kommen an zufälliger Stelle dazu, KI füllt auf.
    const da = ctx.online();
    const alt = sitze.filter(x => !x.ki && da.includes(x.id));
    for (const id of shuffle(da.filter(id => !alt.some(x => x.id === id)))) {
      alt.splice(Math.floor(Math.random() * (alt.length + 1)), 0, { id, ki: false });
    }
    for (const x of alt) Object.assign(x, { name: ctx.name(x.id), fig: ctx.fig?.(x.id) ?? null });
    // Bisherige KI-Sitze zuerst, dann freie Nummern: nie zwei Sitze mit derselben id
    const kis = sitze.filter(x => x.ki);
    KI_NAMEN.forEach((name, i) => { if (!kis.some(x => x.id === 'ki' + (i + 1))) kis.push({ id: 'ki' + (i + 1), ki: true, name, fig: null }); });
    while (alt.length < Math.max(2, tisch)) {
      const ki = kis.shift();
      ki.fig ??= cleanFig(randomFig());
      alt.splice(Math.floor(Math.random() * (alt.length + 1)), 0, ki);
    }
    sitze = alt;
    const vorher = index(erster);
    const start = !round ? 0 : vorher >= 0 ? (vorher + 1) % sitze.length : round % sitze.length;
    erster = sitze[start].id;

    stapel = shuffle([...Array(ANZAHL).keys()]);
    haende = new Map(sitze.map(x => [x.id, stapel.splice(-(sitze.length >= 10 ? 5 : 7))]));
    const zahl = stapel.findLastIndex(k => /^\d$/.test(karteVon(k).w));
    ablage = [{ k: stapel.splice(zahl, 1)[0], f: null, id: null }];
    gerufen = new Set();
    offen = new Map();
    ready = new Set();
    planned.clear();
    jobs = [];
    ergebnis = null;
    richtung = 1;
    dran = start;
    gezogen = strafeArt = null;
    strafe = leer = 0;
    log = [];
    phase = 'geben';
    setPhase(GEBEN_MS, () => amZug(start));
  }
  function weiterspielen() {
    if (over) return;
    if (round + 1 >= of || !menschen().length) { over = true; return ctx.finish(); }
    runde();
  }

  function amZug(i) {
    phase = 'zug';
    dran = i;
    gezogen = null;
    zug++;
    // Ohne Stapeln gibt es bei einer Strafe nichts zu entscheiden
    setPhase(strafe && !regeln.stapeln ? PAUSE_MS : time, zeitUm);
  }
  // Der Zug von Sitz i ist vorbei, n Plätze weiter. Wer davor offen war, ist durch.
  function naechster(i, n = 1) {
    for (const id of offen.keys()) if (id !== sitze[i].id) offen.delete(id);
    amZug(weg(i, n));
  }

  // ---- Karten ----
  function ziehe(id, n, grund) {
    const neu = [];
    while (neu.length < n) {
      if (!stapel.length) {
        if (ablage.length < 2) break;
        const top = ablage.pop();
        stapel = shuffle(ablage.map(a => a.k));
        ablage = [top];
        note('mischen', {});
      }
      neu.push(stapel.pop());
    }
    if (neu.length) {
      haende.get(id).push(...neu);
      gerufen.delete(id);
      offen.delete(id);
      leer = 0;
      note('zieh', { id, z: neu.length, grund });
    }
    return neu;
  }
  // Nichts mehr zu ziehen: weiter. Ging eine ganze Runde lang nichts, ist Schluss.
  function nichts(i) {
    note('passt', { id: sitze[i].id });
    if (++leer >= sitze.length) return fertig(null);
    naechster(i);
  }
  function strafeZiehen(id) {
    const neu = ziehe(id, strafe, 'strafe');
    strafe = 0;
    strafeArt = null;
    return neu;
  }
  function zeitUm() {
    const id = sitze[dran].id;
    if (gezogen !== null) { note('passt', { id }); return naechster(dran); }
    const neu = strafe ? strafeZiehen(id) : ziehe(id, 1, 'zeit');
    if (neu.length) naechster(dran);
    else nichts(dran);
  }

  // ---- Was geht? ----
  function passt(k) {
    const c = karteVon(k);
    if (strafe) return regeln.stapeln && c.w === strafeArt;
    return c.f === null || c.f === farbe() || c.w === karteVon(oben().k).w;
  }
  const spielbar = id => phase !== 'zug' || sitze[dran].id !== id ? [] : haende.get(id).filter(k => (gezogen === null || k === gezogen) && passt(k));
  const rein = id => phase !== 'zug' || !regeln.dazwischen || sitze[dran].id === id || strafe && !regeln.stapeln ? []
    : haende.get(id).filter(k => gleich(k, oben().k));
  function darfRufen(id) {
    if (phase !== 'zug' || gerufen.has(id)) return false;
    const n = haende.get(id).length;
    return n === 1 || n === 2 && spielbar(id).length > 0;
  }

  function lege(i, k, f, z) {
    const id = sitze[i].id, c = karteVon(k), hand = haende.get(id), dazwischen = i !== dran;
    hand.splice(hand.indexOf(k), 1);
    ablage.push({ k, f, id });
    gezogen = null;
    leer = 0;
    note('leg', { id, k, f, rein: dazwischen });
    if (PLUS[c.w]) { strafe += PLUS[c.w]; strafeArt = c.w; }
    if (!hand.length) { // eine letzte +2/+4 zählt noch
      if (strafe) strafeZiehen(sitze[weg(i, 1)].id);
      return fertig(id);
    }
    const getauscht = [];
    if (regeln.siebennull && c.w === '7') {
      haende.set(id, haende.get(z));
      haende.set(z, hand);
      getauscht.push(id, z);
      note('tausch', { id, mit: z });
    } else if (regeln.siebennull && c.w === '0') {
      haende = new Map(sitze.map((x, j) => [x.id, haende.get(sitze[weg(j, -1)].id)]));
      getauscht.push(...sitze.map(x => x.id));
      note('rotation', { r: richtung });
    } else if (hand.length === 1 && !gerufen.has(id)) {
      offen.set(id, ctx.now());
      job(SCHON_MS + 20); // danach neue Ansicht: jetzt darf erwischt werden
    }
    // Durch Tausch auf eine Karte gilt als gerufen, sonst verfällt der Ruf
    for (const x of getauscht) {
      offen.delete(x);
      if (haende.get(x).length === 1) gerufen.add(x);
      else gerufen.delete(x);
    }
    let n = 1;
    if (c.w === 'dreh') {
      richtung = -richtung;
      note('dreh', { r: richtung });
    }
    if (c.w === 'aus' || c.w === 'dreh' && sitze.length === 2) {
      note('aussetzen', { id: sitze[weg(i, 1)].id });
      n = 2;
    }
    naechster(i, n);
  }

  function fertig(sieger) {
    const wert = id => haende.get(id).reduce((a, k) => a + punkte(k), 0);
    sieger ??= sitze.reduce((a, b) => wert(b.id) < wert(a.id) ? b : a).id;
    const rang = x => x.id === sieger ? -1 : wert(x.id);
    const liste = [...sitze].sort((a, b) => rang(a) - rang(b));
    const fremd = sitze.reduce((a, x) => a + (x.id === sieger ? 0 : wert(x.id)), 0);
    let platz = 0, letzter = null;
    const plaetze = liste.map((x, i) => {
      if (rang(x) !== letzter) { platz = i + 1; letzter = rang(x); }
      const gain = x.ki ? 0 : platz === 1 ? Math.min(300, fremd) + 50 : platz === 2 ? 30 : platz === 3 && sitze.length >= 4 ? 15 : 0;
      if (gain) { ctx.score(x.id, gain); totals.set(x.id, (totals.get(x.id) ?? 0) + gain); }
      return { id: x.id, name: name(x), platz, n: haende.get(x.id).length, punkte: wert(x.id), gain, karten: [...haende.get(x.id)] };
    });
    ergebnis = { sieger, name: plaetze.find(p => p.id === sieger).name, plaetze };
    phase = 'ende';
    strafe = 0;
    strafeArt = gezogen = null;
    offen.clear();
    jobs = [];
    setPhase(ENDE_MS, weiterspielen);
  }

  const alleBereit = () => sitze.every(x => isKI(x.id) || ready.has(x.id));

  // Eine Nachricht von Sitz oder Person pid. true: es hat sich etwas geändert
  function tu(pid, m) {
    if (over || !m || typeof m !== 'object' || m.r !== round) return false;
    if (m.a === 'weiter') {
      if (phase !== 'ende' || ready.has(pid)) return false;
      ready.add(pid);
      if (alleBereit()) weiterspielen();
      return true;
    }
    const i = index(pid);
    if (phase !== 'zug' || i < 0) return false;
    const ich = i === dran;
    if (m.a === 'leg') {
      const k = m.k;
      if (!Number.isInteger(k) || !(spielbar(pid).includes(k) || rein(pid).includes(k))) return false;
      const c = karteVon(k), f = c.f === null ? m.f : null;
      if (c.f === null && !FARBEN.includes(f)) return false;
      const tauscht = regeln.siebennull && c.w === '7' && haende.get(pid).length > 1;
      if (tauscht && (m.z === pid || index(m.z) < 0)) return false;
      lege(i, k, f, m.z);
    } else if (m.a === 'zieh') {
      if (!ich || m.n !== zug || gezogen !== null) return false;
      if (strafe) {
        if (strafeZiehen(pid).length) naechster(i);
        else nichts(i);
      } else {
        const [k] = ziehe(pid, 1, 'zug');
        if (k === undefined) nichts(i);
        else if (passt(k)) gezogen = k;
        else naechster(i);
      }
    } else if (m.a === 'pass') {
      if (!ich || m.n !== zug || gezogen === null) return false;
      note('passt', { id: pid });
      naechster(i);
    } else if (m.a === 'ruf') {
      if (!darfRufen(pid)) return false;
      gerufen.add(pid);
      offen.delete(pid);
      note('ruf', { id: pid });
    } else if (m.a === 'fang') {
      const seit = offen.get(m.p);
      if (m.p === pid || seit === undefined || ctx.now() - seit < SCHON_MS) return false;
      offen.delete(m.p);
      note('erwischt', { id: m.p, von: pid });
      ziehe(m.p, 2, 'erwischt');
    } else return false;
    return true;
  }

  // Die Ansicht für pid. x: sein Sitz, ohne Sitz nur zuschauen
  function sicht(pid, x) {
    const now = ctx.now(), zieht = phase === 'zug';
    const ich = !!x && zieht && sitze[dran].id === pid;
    const legbar = x ? spielbar(pid) : [];
    return {
      key: 'k' + round, phase, round, of, left: ctx.left(), total, watch: !x,
      regeln: { ...regeln }, ruecken,
      zug, dran: phase === 'geben' ? null : sitze[dran].id, ich, richtung,
      farbe: farbe(), oben: oben().k, ablage: ablage.slice(-6).map(a => ({ ...a })), stapel: stapel.length,
      strafe, strafeArt,
      hand: x ? [...haende.get(pid)] : [],
      spielbar: legbar,
      rein: x ? rein(pid) : [],
      gezogen: ich ? gezogen : null,
      kann: { ziehen: ich && gezogen === null, passen: ich && gezogen !== null, rufen: !!x && darfRufen(pid) },
      people: sitze.map((p, i) => ({
        id: p.id, name: name(p), me: p.id === pid, ki: !!isKI(p.id), fig: p.fig, n: haende.get(p.id).length,
        dran: zieht && i === dran, gerufen: gerufen.has(p.id), offen: offen.has(p.id),
        fangbar: offen.has(p.id) && now - offen.get(p.id) >= SCHON_MS,
        total: totals.get(p.id) ?? 0, ready: phase === 'ende' && (!!isKI(p.id) || ready.has(p.id)),
      })),
      log: log.map(e => ({ ...e })),
      ergebnis: phase === 'ende' ? { ...ergebnis, plaetze: ergebnis.plaetze.map(p => ({ ...p, karten: [...p.karten] })) } : null,
    };
  }

  runde();
  think();
  return {
    act(pid, m) {
      if (!ctx.online().includes(pid) || !tu(pid, m)) return;
      think();
      ctx.update();
    },
    changed() {
      if (over) return;
      if (!menschen().length) { over = true; return ctx.finish(); }
      // Wer zurück ist, übernimmt wieder selbst; geht er noch einmal, darf die KI neu planen
      jobs = jobs.filter(j => !j.m || isKI(j.id) || !planned.delete(j.id + ' ' + j.key));
      if (phase === 'ende' && alleBereit()) weiterspielen();
      think();
    },
    view(pid) {
      return sicht(pid, ctx.online().includes(pid) ? sitze.find(x => x.id === pid) : null);
    },
    // Nur für test/karten.mjs: Zugriff auf alle Karten
    intern: () => ({ haende, stapel, ablage }),
  };
}
