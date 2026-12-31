// Keller-Claim: alle Geräusche, live mit Web Audio. Hört nur auf app.bus, der Ton-Schalter ist der aus der Kopfzeile.
import { sound } from '../sauger/ton.js';
import { klemm } from './basis.js';

const STIMMEN = 16, VOLUME = 0.35;
const NAH = 36;                                    // so weit hört man andere Figuren
const LEITER = [0, 2, 4, 7, 9];                    // Tonleiter ohne schiefe Töne
const stufe = n => 2 ** (Math.floor(n / 5) + LEITER[((n % 5) + 5) % 5] / 12);
const zz = (a, b) => a + Math.random() * (b - a);
const wackel = (v = 0.04) => zz(1 - v, 1 + v);
// Gewonnene Prozentpunkte -> Größe 0..1: 0,1 % ist winzig, 1 % mittel, ab 10 % voll
const groesse = plus => klemm(Math.log10(Math.max(plus || 0, 0.1) * 10) / 2, 0, 1);

// Aufsteigende Tonfolge, der letzte Ton klingt länger aus
function folge(v, grund, stufen, level, { wait = 0, takt = 0.08, len = 0.16, ende = 0.5 } = {}) {
  stufen.forEach((s, i) => {
    const f = grund * stufe(s), at = wait + i * takt, l = i === stufen.length - 1 ? ende : len;
    v.osc('sine', f, f, l, level, { wait: at, attack: 0.012 });
    v.osc('triangle', f * 2, f * 2, l * 0.6, level * 0.18, { wait: at, attack: 0.012 });
  });
}

const KLANG = {
  // Fläche eingenommen: k = Größe. Klein ein kurzer Plopp, groß Bass, Swoosh und Akkord. n wechselt die Tonhöhe leicht.
  land(v, { k, n }) {
    const f = (430 - 250 * k) * stufe(n) * wackel(0.02);
    v.osc('sine', f * 0.65, f * 1.3, 0.09 + k * 0.09, 0.26 + k * 0.08, { attack: 0.005 });
    v.osc('triangle', f * 2.6, f * 2.5, 0.045, 0.035, { wait: 0.03 });
    v.noise('bandpass', 600, 1500 + k * 2400, 0.1 + k * 0.5, 0.09 + k * 0.17, { q: 1.1, attack: 0.04 + k * 0.16 });
    if (k > 0.3) v.osc('sine', 130, 52, 0.18 + k * 0.22, 0.34 * k, { attack: 0.01 });
    if (k > 0.45) {
      const voll = (k - 0.45) / 0.55, toene = voll > 0.55 ? [0, 2, 3, 5, 7] : voll > 0.2 ? [0, 2, 3, 5] : [0, 3];
      toene.forEach((s, i) => {
        const h = 392 * stufe(s);
        v.osc('triangle', h, h, 0.28 + voll * 0.5, 0.07 + voll * 0.035, { wait: 0.06 + i * 0.045, attack: 0.02, pan: i % 2 ? 0.4 : -0.4 });
      });
    }
    if (k > 0.8) v.noise('highpass', 5500, 7500, 0.6, 0.05, { wait: 0.18, attack: 0.1 });
  },
  // Verlassen der Fläche: nur ein Hauch
  spur(v) {
    v.noise('bandpass', 2400 * wackel(0.12), 4200, 0.2, 0.09, { q: 1.6, attack: 0.07 });
    v.osc('sine', 310, 450, 0.09, 0.035, { attack: 0.02 });
  },
  // Elektrischer Schnitt, dann Bass-Pop
  kill(v) {
    v.osc('sawtooth', 2400, 320, 0.15, 0.13, { attack: 0.002, zittern: 68, tiefe: 1 });
    v.osc('square', 1730, 210, 0.12, 0.06, { attack: 0.002, zittern: 97, tiefe: 1 });
    v.noise('highpass', 6500, 2200, 0.13, 0.2, { attack: 0.002 });
    v.osc('sine', 230, 46, 0.3, 0.6, { wait: 0.085, attack: 0.006 });
    v.osc('triangle', 460, 92, 0.1, 0.16, { wait: 0.085 });
    folge(v, 784, [3, 5], 0.09, { wait: 0.2, takt: 0.06, len: 0.1, ende: 0.22 });
  },
  // Eigener Tod: tiefer Schlag, dann zerhacktes Signal
  tod(v) {
    v.osc('sine', 125, 30, 0.75, 0.62, { attack: 0.006 });
    v.osc('triangle', 82, 36, 0.5, 0.25, { attack: 0.006 });
    v.noise('lowpass', 1400, 90, 0.5, 0.34);
    [[640, 0.05], [190, 0.11], [910, 0.16], [140, 0.23], [420, 0.31], [95, 0.38]].forEach(([f, wait], i) => {
      v.osc('square', f * wackel(0.15), f * 0.7, 0.04, 0.09 - i * 0.008, { wait, hold: 0.8 });
      v.noise('bandpass', f * 4, f * 2, 0.025, 0.11, { wait: wait + 0.02, q: 3 });
    });
    v.osc('sawtooth', 220, 48, 0.55, 0.07, { wait: 0.42, attack: 0.03, zittern: 23, tiefe: 1 });
  },
  // Von anderen in der Nähe
  fern(v) { v.osc('sine', 190, 60, 0.18, 0.4, { attack: 0.008 }); v.noise('bandpass', 2500, 900, 0.09, 0.18, { q: 1.2 }); },
  da(v) {
    v.osc('sine', 260, 680, 0.14, 0.24, { attack: 0.012 });
    v.osc('triangle', 784, 784, 0.2, 0.1, { wait: 0.1, attack: 0.008 });
    v.noise('bandpass', 500, 2600, 0.24, 0.1, { q: 1, attack: 0.1 });
  },
  krone(v) {
    folge(v, 523.25, [0, 2, 3, 5, 7], 0.15, { takt: 0.085, ende: 0.65 });
    v.osc('triangle', 261.6, 261.6, 0.8, 0.07, { wait: 0.34, attack: 0.05 });
    v.noise('highpass', 6000, 8000, 0.6, 0.03, { wait: 0.3, attack: 0.15 });
  },
  kroneWeg(v) { folge(v, 392, [2, 0], 0.11, { takt: 0.13, len: 0.16, ende: 0.3 }); },
  skin(v) {
    folge(v, 659.25, [0, 3, 5, 2, 7, 10], 0.12, { takt: 0.072, len: 0.2, ende: 0.6 });
    v.osc('triangle', 329.6, 329.6, 0.7, 0.07, { wait: 0.36, attack: 0.05 });
  },
  rekord(v) { folge(v, 1046.5, [2, 5, 7], 0.08, { takt: 0.065, len: 0.12, ende: 0.35 }); },
  // Letzte Sekunden
  tick(v, { sec }) {
    const f = sec <= 3 ? 1175 : 784;
    v.osc('sine', f, f * 0.98, sec <= 3 ? 0.11 : 0.07, sec <= 3 ? 0.24 : 0.15, { hold: 0.5 });
    v.osc('triangle', f / 2, f / 2, 0.05, 0.07);
  },
  abpfiff(v, { sieg }) {
    for (const [wait, len] of [[0, 0.16], [0.22, 0.46]]) {
      v.osc('sine', 1760, 1760, len, 0.13, { wait, attack: 0.015, hold: 0.8, zittern: 31, tiefe: 0.7 });
      v.osc('triangle', 2217, 2217, len, 0.06, { wait, attack: 0.015, hold: 0.8, zittern: 31, tiefe: 0.7 });
    }
    folge(v, 523.25, sieg ? [0, 2, 3, 5, 3, 5] : [3, 2, 0], 0.13, { wait: 0.75, takt: 0.11, len: 0.18, ende: 0.7 });
    v.osc('sine', 140, 48, 0.35, 0.3, { wait: 0.75, attack: 0.008 });
  },
  runde(v) { folge(v, 392, [0, 3, 5], 0.14, { takt: 0.11, len: 0.15, ende: 0.35 }); v.noise('bandpass', 400, 2400, 0.4, 0.1, { q: 1, attack: 0.2 }); },
  los(v) {
    v.noise('bandpass', 400, 3000, 0.32, 0.16, { q: 1, attack: 0.16 });
    folge(v, 523.25, [0, 3, 5], 0.13, { takt: 0.055, len: 0.09, ende: 0.22 });
  },
  klick(v) { v.osc('triangle', 640, 430, 0.05, 0.2, { attack: 0.003 }); },
  wahl(v, { i }) {
    const f = 587 * stufe((i || 0) % 8);
    v.osc('triangle', f, f, 0.07, 0.16, { attack: 0.003 });
    v.noise('bandpass', 3200, 2400, 0.022, 0.09, { q: 2 });
  },
  gesperrt(v) { v.osc('sine', 180, 125, 0.12, 0.3, { attack: 0.008 }); v.osc('triangle', 131, 98, 0.14, 0.12, { wait: 0.06, attack: 0.008 }); },
};

export function createTon(app) {
  const { bus, game } = app;
  let ac = null, comp = null, master = null, grain = null, alive = true, plopps = 0;
  const stimmen = new Set(), zuletzt = new Map(), offs = [];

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
      grain = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = grain.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended' && !document.hidden) ac.resume().catch(() => {});
  }
  const ready = () => alive && sound.on && !document.hidden && !!ac && ac.state === 'running';

  function beende(s, t) { // kurz ausblenden, ohne Knacken
    s.ein.gain.setTargetAtTime(0, t, 0.008);
    for (const q of s.quellen) { try { q.stop(t + 0.05); } catch { /* schon aus */ } }
    stimmen.delete(s);
  }
  // o: vol, pan, dumpf (Tiefpass), art und abstand (Mindestpause in s je Klangart), rang, wait und Angaben zum Rezept
  function play(name, o = {}) {
    if (!ready()) return;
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

    const ein = ac.createGain(), stimme = { ein, rang, ende: t, offen: 0, quellen: [], knoten: [ein] };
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
    // Hüllkurve: anschwellen, bis hold halten, dann verklingen bis ganz auf null
    const huelle = (a, len, level, attack, hold, ziel) => {
      const g = ac.createGain(), rauf = a + Math.min(attack, len * 0.6);
      g.gain.value = 0;
      g.gain.setValueAtTime(0, a);
      g.gain.linearRampToValueAtTime(level, rauf);
      if (hold) g.gain.setValueAtTime(level, Math.max(rauf, a + len * hold));
      g.gain.exponentialRampToValueAtTime(0.001, a + len);
      g.gain.linearRampToValueAtTime(0, a + len + 0.01);
      g.connect(ziel);
      stimme.ende = Math.max(stimme.ende, a + len + 0.02);
      return g;
    };
    KLANG[name]({
      osc(type, von, bis, len, level, { wait = 0, attack = 0.004, hold = 0, pan = 0, zittern = 0, tiefe = 0.5 } = {}) {
        const s = ac.createOscillator(), a = t + (o.wait ?? 0) + wait, extra = [];
        let ziel = ein;
        if (pan && ac.createStereoPanner) {
          const p = ac.createStereoPanner();
          p.pan.value = pan;
          p.connect(ein);
          extra.push(p);
          ziel = p;
        }
        if (zittern) { // Lautstärke flattert: Elektrik und Pfeife
          const am = ac.createGain(), lfo = ac.createOscillator(), hub = ac.createGain();
          am.gain.value = 1 - tiefe / 2;
          lfo.frequency.value = zittern;
          hub.gain.value = tiefe / 2;
          lfo.connect(hub).connect(am.gain);
          am.connect(ziel);
          extra.push(am, hub);
          ziel = am;
          quelle(lfo);
          lfo.start(a);
          lfo.stop(a + len + 0.02);
        }
        s.type = type;
        s.frequency.setValueAtTime(von, a);
        s.frequency.exponentialRampToValueAtTime(Math.max(20, bis), a + len);
        const g = huelle(a, len, level, attack, hold, ziel);
        s.connect(g);
        quelle(s, g, ...extra);
        s.start(a);
        s.stop(a + len + 0.015);
      },
      noise(type, von, bis, len, level, { q = 0, wait = 0, attack = 0.003 } = {}) {
        const s = ac.createBufferSource(), f = ac.createBiquadFilter(), a = t + (o.wait ?? 0) + wait;
        s.buffer = grain;
        s.loop = true;
        f.type = type;
        f.Q.value = q;
        f.frequency.setValueAtTime(von, a);
        f.frequency.exponentialRampToValueAtTime(bis, a + len);
        const g = huelle(a, len, level, attack, 0, ein);
        s.connect(f).connect(g);
        quelle(s, f, g);
        s.start(a, Math.random() * 1.5);
        s.stop(a + len + 0.015);
      },
    }, o);
    stimmen.add(stimme);
  }
  // Knöpfe: beim allerersten Klick läuft der Ton erst an, dann nachholen
  function knopf(name, o) {
    wake();
    if (ready()) play(name, o);
    else if (ac && sound.on) ac.resume().then(() => play(name, o), () => {});
  }

  function ruhe() {
    if (ac) for (const s of [...stimmen]) beende(s, ac.currentTime);
  }

  const meins = d => d.me === true || (!!game.nr && d.nr === game.nr);
  // Andere Figuren: nur in der Nähe der Kamera, leiser und gedämpft. null = zu weit weg
  function nah(d, art, abstand, vol = 0.32) {
    const ort = app.buehne?.kamera ?? game.leute?.get(game.nr);
    if (!ort) return null;
    const dx = d.x - ort.x, weit = Math.hypot(dx, d.y - ort.y);
    if (!(weit < NAH)) return null;
    const leise = game.lage === 'start' || game.lage === 'zu' ? 0.5 : 1;
    return { art: `${art}:fremd`, abstand, rang: 1, vol: vol * leise * (1 - 0.7 * weit / NAH), pan: klemm(dx / NAH, -0.7, 0.7), dumpf: 1800 };
  }

  const hoer = (name, fn) => offs.push(bus.on(name, fn));
  hoer('da', d => {
    if (meins(d)) return play('da', { rang: 5, abstand: 0.3 });
    const o = nah(d, 'da', 2, 0.22);
    if (o) play('da', o);
  });
  hoer('spur', d => { if (meins(d)) play('spur', { rang: 2, abstand: 0.35 }); });
  hoer('land', d => {
    if (d.start) return; // Startfläche beim Einstieg
    const k = groesse(d.plus);
    if (meins(d)) return play('land', { k, n: k > 0.45 ? 0 : [0, 1, 2, 1][plopps++ % 4], rang: k > 0.45 ? 6 : 4, abstand: 0.07 });
    const o = nah(d, 'land', 1.2, 0.25);
    if (o) play('land', { ...o, k: Math.min(k, 0.3), n: 0 });
  });
  hoer('tot', d => {
    if (meins(d)) {
      play('tod', { rang: 9, abstand: 0.4, vol: 1.1 });
      if (d.vonMir) play('kill', { rang: 7, vol: 0.45, wait: 0.12 }); // Kopfstoß: beide fallen
    } else if (d.vonMir) play('kill', { rang: 8, abstand: 0.09, vol: 0.75 });
    else {
      const o = nah(d, 'tot', 0.8);
      if (o) play('fern', o);
    }
  });
  hoer('krone', d => {
    if (meins(d)) play('krone', { rang: 7, abstand: 3 });
    else if (game.nr && d.alt === game.nr && game.leute?.get(game.nr)?.lebt) play('kroneWeg', { rang: 3, abstand: 3 });
  });
  // Skin und Rekord kommen oft zusammen mit Einnehmen oder Krone, darum leicht versetzt
  hoer('frei', () => play('skin', { rang: 8, abstand: 1, wait: 0.45 }));
  hoer('rekord', () => play('rekord', { rang: 3, abstand: 20, wait: 0.3 }));
  hoer('sekunde', d => play('tick', { sec: d.sec, rang: 6, abstand: 0.4 }));
  hoer('ende', d => play('abpfiff', { sieg: d.ergebnis?.[0]?.id === game.me, rang: 10, abstand: 2 }));
  hoer('runde', () => play('runde', { rang: 6, abstand: 1 }));
  hoer('ui:los', () => knopf('los', { rang: 6, abstand: 0.4 }));
  // Alle Knöpfe teilen sich eine Pause, damit ein Druck nie doppelt klickt
  const KLICK = { art: 'klick', abstand: 0.06, rang: 5 };
  for (const name of ['ui:modus', 'ui:runde', 'ui:ende', 'ui:start']) hoer(name, () => knopf('klick', KLICK));
  hoer('ui:klick', d => knopf(d.was === 'skin' ? 'wahl' : d.was === 'zu' ? 'gesperrt' : 'klick', { ...KLICK, i: d.i }));

  const listen = (ziel, name, fn) => { ziel.addEventListener(name, fn, true); offs.push(() => ziel.removeEventListener(name, fn, true)); };
  const geste = () => wake(true);
  listen(globalThis, 'pointerdown', geste);
  listen(globalThis, 'keydown', geste);
  listen(globalThis, 'kellerkinder-ton', () => {
    if (sound.on) wake();
    if (!ac) return;
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setTargetAtTime(sound.on ? VOLUME : 0, ac.currentTime, 0.008);
    if (!sound.on) ruhe(); // sonst kämen geplante Töne nach dem Wiedereinschalten
  });
  listen(document, 'visibilitychange', () => { if (document.hidden) ruhe(); else if (ac) wake(); });
  wake();

  return {
    get stimmen() { return stimmen.size; },
    dispose() {
      if (!alive) return;
      alive = false;
      for (const off of offs.splice(0)) off();
      ruhe();
      comp?.disconnect();
      master?.disconnect();
      ac?.close?.()?.catch(() => {});
      ac = null;
    },
  };
}
