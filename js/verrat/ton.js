// Keller-Verräter: alle Geräusche, live mit Web Audio. Hört nur auf app.bus, der Ton-Schalter ist der aus der Kopfzeile.
// Nichts verraten: Was nur Verräter tun (einsacken, Luke), klingt beim Handelnden selbst ganz leise. Fremdes nur in der Nähe.
import { sound } from '../sauger/ton.js';
import { R, klemm } from './basis.js';
import { TUEREN, raumBei } from './karte.js';

const STIMMEN = 16, VOLUME = 0.35;
const NAH = 11;                                   // so weit hört man andere (Bildhöhe etwa 15 Einheiten)
const zz = (a, b) => a + Math.random() * (b - a);
// Aufzugsfahrt beim Rauswurf, Sekunden ab Beginn der Phase (zusammen R.rauswurf = 7,5 s)
export const FAHRT = { ruck: 0.15, flackern: [1.3, 2.5, 3.7], klappe: 4.9, plumps: 6.2 };
// Was Fenster und Szenen über bus 'klang' bestellen dürfen
const FENSTER = ['klick', 'zupf', 'rast', 'piep', 'richtig', 'falsch', 'dose', 'hebel', 'rumpeln', 'laden', 'ring', 'fertig', 'tippen', 'stempel', 'aufzug', 'flackern', 'tuerauf', 'sturm'];

// Untergrund je Raum, Gänge sind Beton
const BODEN = { server: 'blech', lueftung: 'blech', strom: 'blech', zentrale: 'holz', lager: 'holz', gaming: 'teppich' };
const TRITT = {
  beton: v => { v.noise('lowpass', 900 * zz(0.85, 1.15), 250, 0.07, 0.3); v.noise('highpass', 3500, 2500, 0.03, 0.05, { wait: 0.012 }); },
  holz: v => { const f = 150 * zz(0.9, 1.15); v.osc('sine', f, f * 0.6, 0.08, 0.26); v.noise('bandpass', 700, 400, 0.04, 0.14, { q: 1.2 }); },
  blech: v => { const f = 420 * zz(0.9, 1.12); v.osc('triangle', f, f * 0.96, 0.09, 0.08); v.osc('sine', f * 2.76, f * 2.7, 0.07, 0.035); v.noise('bandpass', 1900, 900, 0.035, 0.13, { q: 2 }); },
  teppich: v => v.noise('lowpass', 480 * zz(0.85, 1.15), 160, 0.08, 0.28, { attack: 0.012 }),
};

// Messingglocke: unharmonische Teiltöne
function glocke(v, f, level, { wait = 0, len = 1.3 } = {}) {
  [[1, 1], [2.02, 0.5], [2.74, 0.34], [4.07, 0.18], [5.43, 0.1]].forEach(([m, l], i) => v.osc('sine', f * m, f * m * 0.997, len / (1 + i * 0.4), level * l, { wait, attack: 0.003 }));
  v.noise('bandpass', f * 5, f * 4, 0.03, level * 0.6, { wait, q: 2 });
}
const toene = (v, liste, level, { takt = 0.09, len = 0.18, type = 'triangle', wait = 0 } = {}) =>
  liste.forEach((f, i) => v.osc(type, f, f, i === liste.length - 1 ? len * 2.2 : len, level, { wait: wait + i * takt, attack: 0.008 }));

// Rezepte. v.osc(art, von, bis, Dauer, Pegel), v.noise(Filter, von, bis, Dauer, Pegel), v.schleife(Puffer, Dauer, Pegel)
const KLANG = {
  // ---- Fenster und Szenen (bus 'klang') ----
  klick(v) { v.osc('triangle', 590, 410, 0.05, 0.2, { attack: 0.003 }); },
  zupf(v) { const f = 260 * zz(0.94, 1.08); v.osc('triangle', f * 1.5, f, 0.16, 0.22, { attack: 0.003 }); v.osc('sine', f * 3, f * 2.9, 0.07, 0.07); },
  rast(v) { v.noise('bandpass', 2600, 1800, 0.025, 0.3, { q: 3 }); v.osc('square', 190, 120, 0.035, 0.08); v.noise('bandpass', 1500, 1200, 0.03, 0.2, { q: 3, wait: 0.05 }); },
  piep(v) { v.osc('sine', 1240, 1240, 0.09, 0.15, { hold: 0.7 }); },
  richtig(v) { toene(v, [554, 831], 0.16, { takt: 0.085, len: 0.11 }); },
  falsch(v) { v.osc('square', 147, 139, 0.17, 0.12, { hold: 0.7 }); v.osc('square', 117, 104, 0.24, 0.13, { wait: 0.17, hold: 0.7 }); },
  dose(v) { const f = zz(1500, 2100); v.osc('triangle', f, f * 0.93, 0.09, 0.09); v.osc('sine', f * 1.51, f * 1.48, 0.13, 0.06, { wait: 0.015 }); v.noise('highpass', 4200, 3000, 0.07, 0.12); v.osc('sine', 210, 120, 0.07, 0.17); },
  hebel(v) { v.noise('bandpass', 900, 500, 0.06, 0.3, { q: 2 }); v.osc('sawtooth', 92, 150, 0.22, 0.09, { zittern: 34, tiefe: 1 }); v.osc('sine', 120, 55, 0.14, 0.38, { wait: 0.2 }); v.noise('bandpass', 2200, 1600, 0.03, 0.2, { wait: 0.2, q: 3 }); },
  rumpeln(v) {
    v.noise('lowpass', 520, 130, 1.1, 0.34, { attack: 0.12 });
    for (let i = 0; i < 7; i++) { const w = 0.05 + i * 0.13 + zz(0, 0.06); v.osc('sine', zz(75, 140), 50, 0.1, 0.24 - i * 0.02, { wait: w }); v.noise('bandpass', zz(900, 2400), 600, 0.035, 0.12, { wait: w, q: 2 }); }
  },
  laden(v) { for (let i = 0; i < 4; i++) v.osc('square', 700 + i * 130, 700 + i * 130, 0.035, 0.04, { wait: i * 0.07, hold: 0.7 }); v.noise('bandpass', 800, 2600, 0.34, 0.07, { q: 2, attack: 0.2 }); },
  ring(v) { glocke(v, 990, 0.14, { len: 0.45 }); },
  fertig(v) { toene(v, [494, 622, 740, 988], 0.14, { takt: 0.07, len: 0.12 }); },
  ganz(v) { toene(v, [370, 494, 622, 988], 0.15, { takt: 0.11, len: 0.2 }); v.noise('highpass', 5500, 8000, 0.6, 0.035, { wait: 0.3, attack: 0.15 }); },
  tippen(v) { v.noise('bandpass', 2300 * zz(0.85, 1.2), 1500, 0.022, 0.2, { q: 2 }); v.osc('triangle', 300, 180, 0.02, 0.06); },
  stempel(v) { v.osc('sine', 160, 55, 0.13, 0.5, { attack: 0.004 }); v.noise('lowpass', 2400, 400, 0.07, 0.28); },
  aufzug(v) { v.osc('sawtooth', 48, 74, 0.9, 0.11, { attack: 0.2, hold: 0.6 }); v.noise('bandpass', 1800, 1200, 0.5, 0.1, { q: 3, attack: 0.05 }); },
  flackern(v) { [0, 0.07, 0.11, 0.2].forEach((w, i) => { v.osc('sawtooth', 100, 98, 0.035, 0.12 - i * 0.02, { wait: w, hold: 0.8 }); v.noise('highpass', 5000, 3500, 0.025, 0.12, { wait: w }); }); },
  // Spuk: eine alte Tür, die sich von allein bewegt
  knarren(v) {
    v.osc('sawtooth', 95, 170, 0.75, 0.1, { attack: 0.1, hold: 0.6, zittern: 21, tiefe: 1 });
    v.osc('sawtooth', 190, 120, 0.6, 0.08, { wait: 0.85, attack: 0.08, hold: 0.5, zittern: 17, tiefe: 1 });
    v.noise('bandpass', 1300, 2100, 0.7, 0.07, { q: 7, attack: 0.15 });
    v.osc('sine', 110, 55, 0.14, 0.2, { wait: 1.45 });
  },
  tuerauf(v) {
    v.osc('sine', 130, 48, 0.25, 0.48);
    v.noise('bandpass', 1900, 1400, 0.14, 0.28, { q: 4 });
    v.osc('sawtooth', 160, 340, 0.6, 0.08, { wait: 0.08, attack: 0.08, zittern: 27, tiefe: 0.9 });
    v.osc('triangle', 520, 505, 0.5, 0.07, { wait: 0.62 });
  },
  sturm(v) { v.noise('bandpass', 320, 780, 1.4, 0.2, { q: 1.4, attack: 0.5 }); v.noise('bandpass', 900, 420, 1.2, 0.08, { q: 6, attack: 0.4, wait: 0.15 }); },
  plumps(v) {
    v.osc('sine', 105, 36, 0.34, 0.62, { attack: 0.008 });
    v.noise('lowpass', 900, 160, 0.3, 0.42, { attack: 0.01 });
    for (let i = 0; i < 9; i++) v.noise('highpass', zz(2800, 5200), 2200, 0.035, 0.11 - i * 0.008, { wait: 0.03 + i * 0.035 + zz(0, 0.015) }); // Schnee knirscht
  },
  // Die ganze Fahrt: Brummen, Kette, Fahrtwind, Ruck, Flackern, Klappe, Plumps
  fahrt(v) {
    const ende = FAHRT.klappe + 0.15, rauf = ende - FAHRT.ruck, hoch = { wait: FAHRT.ruck, attack: 0.4, hold: 0.9 };
    v.osc('sine', 52, 74, rauf, 0.3, hoch);
    v.osc('sawtooth', 39, 56, rauf, 0.07, { ...hoch, zittern: 13, tiefe: 0.5 });
    v.schleife(v.kette, rauf, 0.3, { wait: FAHRT.ruck, tempo: [0.8, 1.2] });
    v.noise('bandpass', 260, 900, rauf, 0.14, { wait: FAHRT.ruck, q: 0.8, attack: 2.5 });
    v.osc('sine', 110, 42, 0.25, 0.45, { wait: FAHRT.ruck });
    v.noise('bandpass', 1500, 700, 0.12, 0.3, { wait: FAHRT.ruck, q: 3 });
    for (const w of FAHRT.flackern) v.bei(w, KLANG.flackern);
    v.bei(FAHRT.klappe, KLANG.tuerauf);
    v.bei(FAHRT.klappe + 0.2, KLANG.sturm);
    v.noise('bandpass', 500, 2200, 0.5, 0.12, { wait: FAHRT.plumps - 0.55, q: 1.2, attack: 0.3 }); // Flug
    v.bei(FAHRT.plumps, KLANG.plumps);
  },
  // Niemand fliegt: die Glocke schwingt aus
  leer(v) { [0.3, 1.25, 2.3, 3.5].forEach((wait, i) => glocke(v, i % 2 ? 392 : 415, 0.16 * 0.62 ** i, { wait, len: 1.5 })); v.noise('lowpass', 500, 180, 5, 0.06, { attack: 1.5 }); },

  // ---- Spiel ----
  schritt(v, { boden }) { TRITT[boden](v); },
  // Sack über den Kopf: Stoff rauscht, Rumpeln, Schnur zieht zu
  sack(v) {
    v.noise('bandpass', 2600, 500, 0.24, 0.4, { q: 0.9, attack: 0.05 });
    v.noise('lowpass', 700, 150, 0.3, 0.45, { wait: 0.18 });
    v.osc('sine', 115, 40, 0.3, 0.55, { wait: 0.2 });
    v.noise('bandpass', 1200, 3200, 0.14, 0.22, { wait: 0.5, q: 5, attack: 0.08 });
    v.noise('lowpass', 500, 200, 0.12, 0.25, { wait: 0.72 });
  },
  // Selbst im Sack: alles wird dumpf
  imsack(v) { KLANG.sack(v); v.noise('lowpass', 420, 90, 1.4, 0.35, { wait: 0.45, attack: 0.2 }); v.osc('sine', 82, 41, 1.3, 0.3, { wait: 0.45, attack: 0.15 }); },
  luke(v) { v.osc('triangle', 210, 160, 0.14, 0.2); v.noise('bandpass', 1400, 600, 0.1, 0.24, { q: 3 }); v.osc('sine', 95, 50, 0.16, 0.34, { wait: 0.14 }); v.noise('lowpass', 800, 200, 0.1, 0.22, { wait: 0.14 }); },
  tuerzu(v) { v.noise('bandpass', 600, 900, 0.16, 0.16, { q: 2, attack: 0.1 }); v.osc('sine', 100, 44, 0.24, 0.52, { wait: 0.15 }); v.noise('lowpass', 1600, 300, 0.12, 0.35, { wait: 0.15 }); v.osc('square', 330, 300, 0.03, 0.08, { wait: 0.27 }); },
  tuerfrei(v) { v.noise('bandpass', 900, 500, 0.2, 0.16, { q: 2, attack: 0.05 }); v.osc('triangle', 180, 240, 0.14, 0.1, { wait: 0.06 }); },
  stromaus(v) { v.osc('sawtooth', 320, 28, 1.1, 0.16, { attack: 0.01 }); v.osc('sine', 120, 30, 0.9, 0.34); KLANG.flackern(v); },
  stroman(v) { v.osc('sawtooth', 45, 240, 0.55, 0.09, { attack: 0.3 }); v.osc('sine', 60, 190, 0.6, 0.18, { attack: 0.2 }); v.osc('triangle', 660, 660, 0.25, 0.12, { wait: 0.55 }); },
  warnung(v, { eng }) {
    for (const [w, f] of [[0, eng ? 880 : 660], [0.2, eng ? 698 : 523]]) { v.osc('square', f, f, 0.16, 0.08, { wait: w, hold: 0.8 }); v.osc('triangle', f / 2, f / 2, 0.16, 0.14, { wait: w, hold: 0.8 }); }
    v.noise('highpass', 3000, 5000, 0.4, 0.05, { attack: 0.15 });
  },
  dampfab(v) { v.noise('highpass', 5000, 1200, 0.9, 0.18, { attack: 0.02 }); toene(v, [415, 622], 0.12, { takt: 0.14, wait: 0.35 }); },
  // Rolle wird verteilt: für alle derselbe Klang
  rollen(v) { v.noise('lowpass', 200, 1400, 1.1, 0.16, { attack: 0.8 }); v.osc('sine', 73, 110, 1.2, 0.3, { attack: 0.7 }); glocke(v, 294, 0.16, { wait: 1.05, len: 1.4 }); },
  // Krisenglocke am Stammtisch, drei Schläge
  kellerglocke(v) { [0, 0.34, 0.68].forEach(wait => glocke(v, 523, 0.22, { wait, len: 1.5 })); },
  // Sack gefunden: Kellerhupe
  alarm(v) {
    for (let i = 0; i < 3; i++) { v.osc('sawtooth', 233, 311, 0.34, 0.13, { wait: i * 0.46, attack: 0.04, hold: 0.8 }); v.osc('square', 156, 208, 0.34, 0.07, { wait: i * 0.46, attack: 0.04, hold: 0.8 }); }
  },
  sitzung(v) { for (const w of [0, 0.16]) { v.osc('sine', 180, 85, 0.09, 0.36, { wait: w }); v.noise('bandpass', 1100, 700, 0.025, 0.15, { wait: w, q: 2 }); } },
  stimme(v) { const f = zz(1750, 1950); v.osc('triangle', f, f * 0.96, 0.07, 0.1); v.osc('sine', f * 1.34, f * 1.3, 0.05, 0.05, { wait: 0.03 }); v.osc('sine', 150, 90, 0.07, 0.22); },
  chat(v) { v.osc('sine', 500, 720, 0.07, 0.1, { attack: 0.006 }); },
  tick(v, { sec }) { const f = sec % 2 ? 900 : 660; v.osc('triangle', f, f * 0.8, 0.06, sec <= 3 ? 0.28 : 0.16); v.noise('bandpass', f * 3, f * 2.5, 0.02, 0.1, { q: 4 }); },
  sieg(v) { toene(v, [294, 370, 440, 370, 587], 0.16, { takt: 0.14, len: 0.22 }); v.osc('sine', 147, 147, 1.4, 0.2, { wait: 0.56, attack: 0.06 }); v.noise('highpass', 5500, 8000, 0.9, 0.035, { wait: 0.56, attack: 0.2 }); },
  pleite(v) { toene(v, [330, 277, 220, 165], 0.15, { takt: 0.26, len: 0.3 }); v.osc('sine', 82, 55, 1.2, 0.34, { wait: 0.8, attack: 0.05 }); },
  tropfen(v) { const f = zz(850, 1400); v.osc('sine', f, f * 1.8, 0.05, 0.07, { attack: 0.004 }); v.osc('sine', f * 1.1, f * 1.9, 0.04, 0.025, { wait: 0.16 }); },
  rohr(v) { const f = zz(300, 430); v.osc('triangle', f, f * 0.99, 0.5, 0.035); v.osc('sine', f * 2.76, f * 2.74, 0.3, 0.018); },
};

export function createTon(app) {
  const { bus, game } = app;
  let ac = null, comp = null, master = null, grain = null, kette = null, grund = null, alive = true;
  let uhr = 0, warte = 0, tropf = 4, stand = false;
  const stimmen = new Set(), zuletzt = new Map(), offs = [], zuVorher = new Set(game.zu);

  function puffer(sek, fn) {
    const b = ac.createBuffer(1, Math.round(ac.sampleRate * sek), ac.sampleRate);
    fn(b.getChannelData(0), ac.sampleRate);
    return b;
  }
  function wake(geste) {
    if (!alive || !sound.on) return;
    if (!ac) {
      // Vor der ersten Nutzergeste gibt es keinen AudioContext
      if (geste !== true && !navigator.userActivation?.hasBeenActive) return;
      try { ac = new AudioContext(); } catch { ac = null; return; }
      // Gleiche Kette wie die anderen Spiele, damit alles gleich laut ist
      comp = ac.createDynamicsCompressor();
      master = ac.createGain();
      master.gain.value = VOLUME;
      comp.connect(master).connect(ac.destination);
      grain = puffer(2, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
      // Rasselnde Kette: eine Sekunde Glieder, die in der Fahrt in Schleife läuft
      kette = puffer(1, (d, rate) => {
        for (let i = 0; i < 14; i++) {
          const ab = Math.round((i / 14 + zz(0, 0.03)) * rate), f = zz(1300, 3400), laut = i % 2 ? 0.35 : 0.7;
          for (let k = 0; k < rate * 0.04; k++) d[(ab + k) % d.length] += laut * Math.exp(-k / (rate * 0.007)) * (Math.sin(2 * Math.PI * f * k / rate) * 0.6 + (Math.random() - 0.5) * 0.7);
        }
      });
      spaeter();
    }
    if (ac.state === 'suspended' && !document.hidden) ac.resume().then(spaeter, () => {});
  }
  const ready = () => alive && sound.on && !document.hidden && !!ac && ac.state === 'running';

  function beende(s, t) { // kurz ausblenden, ohne Knacken
    s.ein.gain.setTargetAtTime(0, t, 0.012);
    for (const q of s.quellen) { try { q.stop(t + 0.09); } catch { /* schon aus */ } }
    stimmen.delete(s);
  }
  // o: vol, pan, dumpf (Tiefpass), art und abstand (Mindestpause in s je Klangart), rang, ab (so weit ist die Szene schon) und Angaben zum Rezept
  function play(name, o = {}) {
    if (!ready() || game.paused) return;
    const t = ac.currentTime + 0.005, art = o.art ?? name;
    if (t - (zuletzt.get(art) ?? -999) < (o.abstand ?? 0.05)) return;
    for (const s of stimmen) if (s.ende <= ac.currentTime) stimmen.delete(s);
    const rang = o.rang ?? 2;
    if (stimmen.size >= STIMMEN) {
      let schwach = null;
      for (const s of stimmen) if (!schwach || s.rang < schwach.rang) schwach = s;
      if (schwach.rang >= rang) return;
      beende(schwach, t);
    }
    zuletzt.set(art, t);

    const ein = ac.createGain(), stimme = { ein, art, rang, ende: t, offen: 0, quellen: [], knoten: [ein] };
    ein.gain.value = o.vol ?? 1;
    let schwanz = ein;
    const reihe = n => { schwanz.connect(n); stimme.knoten.push(n); schwanz = n; return n; };
    if (o.dumpf) { const f = reihe(ac.createBiquadFilter()); f.type = 'lowpass'; f.frequency.value = o.dumpf; }
    if (o.pan && ac.createStereoPanner) reihe(ac.createStereoPanner()).pan.value = o.pan;
    schwanz.connect(comp);

    const quelle = (q, ...rest) => {
      stimme.knoten.push(q, ...rest);
      stimme.quellen.push(q);
      stimme.offen++;
      q.onended = () => {
        if (--stimme.offen) return;
        for (const n of stimme.knoten) n.disconnect();
        stimmen.delete(stimme);
      };
    };
    let basis = 0; // v.bei verschiebt ganze Rezepte
    // Anfang und Länge; in einer laufenden Szene fällt Vergangenes weg
    const zeit = (wait, len) => {
      let a = basis + wait - (o.ab ?? 0);
      if (a < 0) { len += a; a = 0; }
      return len > 0.02 ? [t + a, len] : null;
    };
    // Hüllkurve: anschwellen, bis hold halten, dann verklingen bis ganz auf null
    const huelle = (a, len, level, attack, hold) => {
      const g = ac.createGain(), rauf = a + Math.min(attack, len * 0.6);
      g.gain.value = 0;
      g.gain.setValueAtTime(0, a);
      g.gain.linearRampToValueAtTime(level, rauf);
      if (hold) g.gain.setValueAtTime(level, Math.max(rauf, a + len * hold));
      g.gain.exponentialRampToValueAtTime(0.001, a + len);
      g.gain.linearRampToValueAtTime(0, a + len + 0.01);
      g.connect(ein);
      stimme.ende = Math.max(stimme.ende, a + len + 0.02);
      return g;
    };
    const v = {
      kette,
      bei(wann, rezept) { const vor = basis; basis += wann; rezept(v, o); basis = vor; },
      osc(type, von, bis, len, level, { wait = 0, attack = 0.004, hold = 0, zittern = 0, tiefe = 0.5 } = {}) {
        const z = zeit(wait, len);
        if (!z) return;
        const [a, l] = z, s = ac.createOscillator(), g = huelle(a, l, level, attack, hold);
        s.type = type;
        s.frequency.setValueAtTime(von, a);
        s.frequency.exponentialRampToValueAtTime(Math.max(20, bis), a + l);
        if (zittern) { // Lautstärke flattert: Motor und Elektrik
          const am = ac.createGain(), lfo = ac.createOscillator(), hub = ac.createGain();
          am.gain.value = 1 - tiefe / 2;
          lfo.frequency.value = zittern;
          hub.gain.value = tiefe / 2;
          lfo.connect(hub).connect(am.gain);
          s.connect(am).connect(g);
          quelle(lfo, am, hub);
          lfo.start(a);
          lfo.stop(a + l + 0.02);
        } else s.connect(g);
        quelle(s, g);
        s.start(a);
        s.stop(a + l + 0.015);
      },
      noise(type, von, bis, len, level, { q = 0.7, wait = 0, attack = 0.003 } = {}) {
        const z = zeit(wait, len);
        if (!z) return;
        const [a, l] = z, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = huelle(a, l, level, attack, 0);
        s.buffer = grain;
        s.loop = true;
        f.type = type;
        f.Q.value = q;
        f.frequency.setValueAtTime(von, a);
        f.frequency.exponentialRampToValueAtTime(bis, a + l);
        s.connect(f).connect(g);
        quelle(s, f, g);
        s.start(a, Math.random() * 1.5);
        s.stop(a + l + 0.015);
      },
      schleife(buffer, len, level, { wait = 0, tempo = [1, 1] } = {}) {
        const z = zeit(wait, len);
        if (!z) return;
        const [a, l] = z, s = ac.createBufferSource(), g = huelle(a, l, level, 0.3, 0.92);
        s.buffer = buffer;
        s.loop = true;
        s.playbackRate.setValueAtTime(tempo[0], a);
        s.playbackRate.linearRampToValueAtTime(tempo[1], a + l);
        s.connect(g);
        quelle(s, g);
        s.start(a);
        s.stop(a + l + 0.015);
      },
    };
    KLANG[name](v, o);
    stimmen.add(stimme);
  }

  // ---- Kellerbrummen: läuft, solange update() es verlängert. Bei Pause oder verstecktem Bild verklingt es von selbst ----
  function brummen(level) {
    if (!ready()) return;
    const t = ac.currentTime;
    if (!grund) {
      const g = ac.createGain(), f = ac.createBiquadFilter(), quellen = [];
      g.gain.value = 0;
      f.type = 'lowpass';
      f.frequency.value = 240;
      f.connect(g).connect(comp);
      const dazu = (q, laut) => { const l = ac.createGain(); l.gain.value = laut; q.connect(l).connect(f); q.start(); quellen.push(q); return l; };
      const knoten = [f, g];
      for (const [hz, laut] of [[55, 0.5], [55.6, 0.35], [110.3, 0.12]]) { const s = ac.createOscillator(); s.frequency.value = hz; knoten.push(s, dazu(s, laut)); }
      const s = ac.createBufferSource();
      s.buffer = grain;
      s.loop = true;
      knoten.push(s, dazu(s, 0.22));
      grund = { g, quellen, knoten };
    }
    grund.g.gain.cancelScheduledValues(t);
    grund.g.gain.setTargetAtTime(level, t, 0.4);
    grund.g.gain.setTargetAtTime(0, t + 0.7, 0.25);
  }

  function ruhe() {
    if (!ac) return;
    const t = ac.currentTime;
    for (const s of [...stimmen]) beende(s, t);
    if (grund) {
      const { g, quellen, knoten } = grund;
      grund = null;
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0, t, 0.012);
      quellen[0].onended = () => knoten.forEach(n => n.disconnect());
      for (const q of quellen) q.stop(t + 0.09);
    }
    zuletzt.clear();
  }

  // ---- Ereignisse ----
  // Andere Figuren und Orte: nur in der Nähe der Kamera, leiser und gedämpft. null = zu weit weg
  function nah(d, vol, weite = NAH) {
    const ort = app.buehne?.kamera ?? game.leute.get(game.nr);
    if (!ort) return null;
    const dx = d.x - ort.x, weit = Math.hypot(dx, d.y - ort.y);
    return weit < weite ? { vol: vol * (1 - 0.75 * weit / weite), pan: klemm(dx / weite, -0.7, 0.7), dumpf: 2200 } : null;
  }
  // Die Rauswurfszene, auch mitten hinein: nach Pause, Tab-Wechsel oder spätem Dazukommen
  function szene() {
    const r = game.rauswurf;
    if (game.phase !== 'rauswurf' || !r) return;
    play(r.nr ? 'fahrt' : 'leer', { art: 'szene', rang: 10, abstand: 0.5, ab: klemm((R.rauswurf - game.rest) / 1000, 0, R.rauswurf / 1000) });
  }
  function spaeter() { // der Ton lief beim Beginn der Szene noch nicht
    if (ready() && ![...stimmen].some(s => s.art === 'szene')) szene();
  }

  const hoer = (name, fn) => offs.push(bus.on(name, fn));
  hoer('phase', ({ phase, alt }) => {
    zuVorher.clear();
    for (const i of game.zu) zuVorher.add(i);
    warte = 0;
    ruhe(); // was zur alten Phase gehört, verklingt
    if (phase === 'rauswurf') return szene();
    if (!alt) return;
    if (phase === 'rollen') play('rollen', { rang: 8 });
    if (phase === 'alarm') play(game.sitzung?.grund === 'fund' ? 'alarm' : 'kellerglocke', { rang: 9 });
    if (phase === 'sitzung') play('sitzung', { rang: 7 });
    if (phase === 'ergebnis') play('stempel', { rang: 6, vol: 0.7 });
    if (phase === 'ende') ende();
  });
  function ende() {
    const e = game.ende;
    if (!e) return;
    const verloren = game.ich && (game.ich.rolle === 'verraeter') !== (e.sieger === 'verraeter');
    play(verloren ? 'pleite' : 'sieg', { art: 'ende', rang: 10, abstand: 2 });
  }
  hoer('ende', ende); // falls der Sieger erst nach dem Phasenwechsel bekannt ist

  hoer('schritt', d => {
    const boden = BODEN[raumBei(d.x, d.y)?.id] ?? 'beton';
    if (d.ich) return play('schritt', { boden, art: 'tritt', rang: 0, abstand: 0.15, vol: 0.6 });
    const o = nah(d, 0.4, 8);
    if (o) play('schritt', { ...o, boden, art: `tritt:${d.nr}`, rang: 0, abstand: 0.2 });
  });
  hoer('sack', d => {
    if (d.ich) return play('imsack', { rang: 10, vol: 1.1 });
    if (d.vonMir) return play('sack', { rang: 5, vol: 0.14, dumpf: 900 }); // ganz leise, sonst hört es die halbe Runde
    const o = nah(d, 0.5);
    if (o) play('sack', { ...o, rang: 6, abstand: 0.4 });
  });
  hoer('luke', d => {
    if (d.ich) return play('luke', { rang: 5, vol: 0.14, dumpf: 900 });
    const o = nah(d, 0.4, 9);
    if (o) play('luke', { ...o, rang: 5, abstand: 0.3 });
  });
  hoer('spuk', d => {
    const o = nah(d, d.art === 'licht' ? 0.5 : 0.7, 11);
    if (o) play(d.art === 'licht' ? 'flackern' : 'knarren', { ...o, rang: 4, abstand: 0.4 });
  });
  hoer('tuer', () => {
    // Die nächste Tür, die sich gerade bewegt hat, gibt Ort und Lautstärke
    let best = null;
    for (const t of TUEREN) {
      const zu = game.zu.has(t.id);
      if (zu === zuVorher.has(t.id)) continue;
      const o = nah({ x: t.x + t.w / 2, y: t.y + t.h / 2 }, 0.65, 15);
      if (o && (!best || o.vol > best.o.vol)) best = { o, zu };
    }
    zuVorher.clear();
    for (const i of game.zu) zuVorher.add(i);
    if (best && game.phase === 'spiel') play(best.zu ? 'tuerzu' : 'tuerfrei', { ...best.o, rang: 4, abstand: 0.3 });
  });
  hoer('sabotage', d => {
    if (game.phase !== 'spiel') return;
    warte = 0;
    if (d.art === 'strom') play(d.an ? 'stromaus' : 'stroman', { rang: 8 });
    else if (d.art === 'heizung' && !d.an) play('dampfab', { rang: 8 });
  });
  hoer('klang', d => {
    if (!FENSTER.includes(d.was)) return;
    // In der Aufzugsfahrt ist alles schon in der Tonspur
    if (game.phase === 'rauswurf' && ['aufzug', 'flackern', 'tuerauf', 'sturm', 'rumpeln', 'stempel', 'plumps'].includes(d.was)) return;
    play(d.was, { art: d.was === 'fertig' ? 'geschafft' : d.was, rang: 5, abstand: d.was === 'tippen' ? 0.03 : d.was === 'fertig' ? 0.7 : 0.06 });
  });
  hoer('aufgabe:schritt', () => play('fertig', { art: 'geschafft', rang: 6, abstand: 0.7 }));
  hoer('aufgabe', () => play('ganz', { rang: 7, abstand: 1 }));
  hoer('stimme', () => play('stimme', { rang: 4, abstand: 0.08 }));
  hoer('chat', d => { if (d.nr !== game.nr) play('chat', { rang: 2, abstand: 0.25 }); });
  hoer('sekunde', d => play('tick', { sec: d.sec, rang: 6, abstand: 0.4 }));
  // Nur Knöpfe, die jeder hat: Einsacken, Luke und Sabotage bleiben stumm
  hoer('ui:tat', d => { if (d.was === 'nutzen' ? game.nah.nutzen : d.was === 'melden' && game.nah.melden !== null) { wake(); play('klick', { rang: 5, abstand: 0.06 }); } });

  const listen = (ziel, name, fn) => { ziel.addEventListener(name, fn, true); offs.push(() => ziel.removeEventListener(name, fn, true)); };
  const geste = () => wake(true);
  listen(globalThis, 'pointerdown', geste);
  listen(globalThis, 'keydown', geste);
  listen(globalThis, 'kellerkinder-ton', () => {
    if (sound.on) wake(true);
    if (!ac) return;
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setTargetAtTime(sound.on ? VOLUME : 0, ac.currentTime, 0.008);
    if (!sound.on) ruhe(); // sonst kämen geplante Töne nach dem Wiedereinschalten
    else spaeter();
  });
  listen(document, 'visibilitychange', () => { if (document.hidden) ruhe(); else if (ac) { wake(); spaeter(); } });
  // In der Pause steht das Bild und update() kommt nicht: selbst nachsehen
  const wacht = setInterval(() => {
    if (!!game.paused === stand) return;
    stand = !!game.paused;
    if (stand) ruhe(); else szene();
  }, 150);
  wake();

  return {
    get stimmen() { return stimmen.size; },
    update(dt) {
      const p = game.phase;
      uhr -= dt; warte -= dt; tropf -= dt;
      if (uhr <= 0) {
        uhr = 0.2;
        const dunkel = game.sab?.art === 'strom' && p === 'spiel';
        brummen(p === 'spiel' ? (dunkel ? 0.035 : 0.1) : p === 'lobby' ? 0.08 : p === 'sitzung' ? 0.05 : 0);
      }
      if (p !== 'spiel' && p !== 'lobby') return;
      if (p === 'spiel' && game.sab?.art === 'heizung' && warte <= 0) {
        const eng = game.sab.rest < 12000;
        warte = eng ? 0.7 : 1.5;
        play('warnung', { eng, rang: 7, vol: 0.8 });
      }
      if (tropf <= 0) {
        tropf = zz(3.5, 11);
        play(Math.random() < 0.75 ? 'tropfen' : 'rohr', { art: 'keller', rang: 0, pan: zz(-0.7, 0.7) });
      }
    },
    dispose() {
      if (!alive) return;
      alive = false;
      clearInterval(wacht);
      for (const off of offs.splice(0)) off();
      ruhe();
      comp?.disconnect();
      master?.disconnect();
      ac?.close?.()?.catch(() => {});
      ac = null;
    },
  };
}
