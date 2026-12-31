// Pfand-Chaos: alle Geräusche, live mit Web Audio. Hört nur auf app.bus, der Ton-Schalter ist der aus der Kopfzeile.
import { sound } from '../sauger/ton.js';
import { MASCHINEN } from './zahlen.js';

const STIMMEN = 24, VOLUME = 0.35;
const LEITER = [0, 2, 4, 7, 9];                    // Tonleiter ohne schiefe Töne
const stufe = n => 2 ** (Math.floor(n / 5) + LEITER[n % 5] / 12);
const PIEP_MAX = 7;                                // höchste Sprosse, etwa 1320 Hz
const zz = (a, b) => a + Math.random() * (b - a);
const wackel = (v = 0.06) => zz(1 - v, 1 + v);

// Eine angeschlagene leere Dose: drei schiefe Teiltöne, die schnell verklingen
function dose(v, f, level, wait = 0, len = 0.09) {
  v.osc('sine', f, f * 0.995, len, level, { wait, attack: 0.002 });
  v.osc('sine', f * 1.59, f * 1.58, len * 0.7, level * 0.55, { wait, attack: 0.002 });
  v.osc('sine', f * 2.33, f * 2.31, len * 0.4, level * 0.25, { wait, attack: 0.002 });
}
// Viele Dosen auf einmal: dicht am Anfang, dann tröpfelnd
function schwall(v, anzahl, dauer, level, wait = 0) {
  for (let i = 0; i < anzahl; i++) {
    const at = wait + dauer * (i / anzahl) ** 1.4 + zz(0, 0.04);
    dose(v, zz(700, 2100), level * zz(0.5, 1), at, zz(0.06, 0.13));
  }
  v.noise('bandpass', 2600, 1100, dauer, level * 0.9, { q: 0.8, wait, attack: dauer * 0.2 });
}
function diesel(v, von, bis) {
  v.osc('sawtooth', von, bis, 1.6, 0.11, { attack: 0.25, hold: 0.7, zittern: 13 });
  v.osc('triangle', von * 2, bis * 2, 1.6, 0.14, { attack: 0.25, hold: 0.7, zittern: 13 });
  v.noise('lowpass', von * 7, bis * 7, 1.6, 0.14, { attack: 0.3 });
}

const KLANG = {
  griff(v) {
    const k = wackel(0.18);
    dose(v, 1150 * k, 0.13);
    dose(v, 1600 * wackel(0.2), 0.07, zz(0.02, 0.045), 0.06);
    v.noise('bandpass', 2900 * k, 1900, 0.035, 0.2, { q: 1.6 });          // Knacken
    v.noise('bandpass', 2100 * k, 1500, 0.025, 0.13, { q: 2.5, wait: zz(0.025, 0.05) });
    v.osc('sine', 210 * k, 120, 0.06, 0.13);
  },
  sack(v) {
    v.osc('sine', 130, 55, 0.2, 0.42);
    v.noise('lowpass', 1500, 300, 0.22, 0.32, { attack: 0.012 });           // Plastik
    for (let i = 0; i < 5; i++) dose(v, zz(520, 1100), 0.09, i * 0.028 + zz(0, 0.015), 0.11);
  },
  piep(v, o) {
    const f = 523.25 * stufe(Math.min(o.sprosse, PIEP_MAX));
    v.osc('sine', f, f, 0.085, 0.19, { attack: 0.006, hold: 0.65 });
    v.osc('triangle', f * 2, f * 2, 0.075, 0.035, { attack: 0.006, hold: 0.65 });
    v.osc('sine', 150, 80, 0.05, 0.1);                                      // Dose landet im Schacht
  },
  einzug(v) {
    for (let i = 0; i < 6; i++) v.noise('bandpass', 850 * wackel(0.2), 650, 0.028, 0.16, { q: 2.5, wait: 0.1 + i * 0.042 });
    v.osc('triangle', 92, 118, 0.3, 0.09, { wait: 0.09, attack: 0.04, hold: 0.7, zittern: 24 });
  },
  comboMax(v) {
    [5, 7, 8, 10].forEach((s, i) => v.osc('triangle', 523.25 * stufe(s), 523.25 * stufe(s), i === 3 ? 0.3 : 0.1, 0.15, { wait: 0.05 + i * 0.055, attack: 0.008 }));
  },
  comboWeg(v) {
    v.osc('sine', 520, 175, 0.38, 0.17, { attack: 0.03 });
    v.osc('triangle', 390, 130, 0.42, 0.07, { wait: 0.03, attack: 0.04 });
  },
  stampf(v) {
    v.osc('sine', 92, 40, 0.24, 0.42, { attack: 0.012 });
    v.noise('lowpass', 520, 140, 0.26, 0.24, { attack: 0.02 });
    v.noise('bandpass', 1300, 700, 0.09, 0.1, { q: 1.5, wait: 0.08 });    // Blech wird platt
    dose(v, 620 * wackel(0.15), 0.035, 0.09, 0.08);
  },
  schaufel(v) {
    v.osc('sawtooth', 58, 92, 0.7, 0.09, { attack: 0.12, hold: 0.6, zittern: 17 });
    v.noise('bandpass', 700, 1500, 0.45, 0.2, { q: 1.2, attack: 0.15 });
    schwall(v, 6, 0.4, 0.07, 0.25);
  },
  kippen(v) {
    v.osc('sine', 110, 45, 0.35, 0.3, { wait: 0.1, attack: 0.03 });
    schwall(v, 14, 0.8, 0.085);
  },
  puste(v) {
    v.noise('bandpass', 350, 1500, 0.9, 0.3, { q: 0.9, attack: 0.3 });
    v.noise('lowpass', 500, 250, 0.9, 0.16, { attack: 0.2 });
    v.osc('triangle', 130, 175, 0.85, 0.06, { attack: 0.2, hold: 0.7, zittern: 31 });
    for (let i = 0; i < 4; i++) dose(v, zz(900, 1900), 0.045, 0.3 + i * 0.11 + zz(0, 0.05));
  },
  hupe(v) {
    for (const [wait, len] of [[0, 0.17], [0.25, 0.42]]) {
      for (const f of [311, 392]) {
        v.osc('square', f, f, len, 0.055, { wait, attack: 0.02, hold: 0.85 });
        v.osc('triangle', f, f, len, 0.13, { wait, attack: 0.02, hold: 0.85 });
      }
    }
  },
  ankunft(v) { diesel(v, 74, 46); v.noise('highpass', 3000, 2200, 0.35, 0.07, { wait: 1.25, attack: 0.03 }); },
  abfahrt(v) { diesel(v, 46, 88); },
  kauf(v, o) {
    v.osc('sine', 170, 55, 0.18, 0.45);
    v.noise('bandpass', 2600, 1200, 0.05, 0.2, { q: 1.5 });              // Schublade
    for (const [f, w] of [[1568, 0.06], [2093, 0.12]]) {
      v.osc('triangle', f, f, 0.34, 0.14, { wait: w, attack: 0.003 });
      v.osc('sine', f * 2.02, f * 2.02, 0.2, 0.04, { wait: w });
    }
    if (o.neu) { v.osc('sine', 110, 36, 0.4, 0.55, { wait: 0.03 }); v.noise('lowpass', 1800, 200, 0.3, 0.3, { wait: 0.03 }); }
    if (o.meile) [0, 1, 2, 3, 5].forEach((s, i) => v.osc('triangle', 784 * stufe(s), 784 * stufe(s), i === 4 ? 0.45 : 0.12, 0.16, { wait: 0.24 + i * 0.07, attack: 0.008 }));
  },
  nein(v) {
    v.osc('sine', 175, 115, 0.13, 0.34, { attack: 0.012 });
    v.osc('triangle', 130, 95, 0.1, 0.12, { attack: 0.012 });
  },
  gold(v) {
    [0, 2, 4, 5, 7, 9].forEach((s, i) => {
      const f = 1047 * stufe(s), wait = i * 0.075;
      v.osc('sine', f, f, 0.3, 0.13, { wait, pan: i % 2 ? 0.5 : -0.5 });
      v.osc('sine', f * 2.76, f * 2.76, 0.1, 0.035, { wait: wait + 0.02 });
    });
    for (const wait of [0.55, 0.7]) v.osc('triangle', 2093, 2093, 0.35, 0.11, { wait, attack: 0.008 });
  },
  lockruf(v) { [5, 7, 10].forEach((s, i) => v.osc('sine', 1047 * stufe(s), 1047 * stufe(s), 0.22, 0.07, { wait: i * 0.08 })); },
  fieber(v) {
    [[523, 0, 0.13], [523, 0.14, 0.1], [659, 0.26, 0.13], [784, 0.4, 0.2], [1047, 0.62, 0.7]].forEach(([f, wait, len]) => {
      v.osc('sawtooth', f, f, len, 0.055, { wait, attack: 0.02, hold: 0.75 });
      v.osc('triangle', f, f, len, 0.17, { wait, attack: 0.012, hold: 0.75 });
      v.osc('triangle', f / 2, f / 2, len, 0.1, { wait, attack: 0.012, hold: 0.75 });
    });
    for (const f of [659, 784]) v.osc('triangle', f, f, 0.7, 0.09, { wait: 0.62, attack: 0.02, hold: 0.7 });
    for (const wait of [0, 0.4, 0.62]) v.osc('sine', 140, 45, 0.3, 0.4, { wait });
    v.noise('highpass', 6000, 4500, 0.9, 0.07, { wait: 0.62 });
  },
  puls(v, o) {
    v.osc('sine', 120, 52, 0.16, 0.2, { attack: 0.008 });
    v.noise('highpass', 6500, 5500, 0.035, 0.035, { wait: 0.24 });
    const f = 262 * stufe([0, 3, 2, 3][o.takt % 4]);
    v.osc('triangle', f, f, 0.14, 0.07, { wait: 0.24, attack: 0.01 });
  },
  fieberEnde(v) { [7, 4, 2, 0].forEach((s, i) => v.osc('triangle', 392 * stufe(s), 392 * stufe(s), i === 3 ? 0.5 : 0.16, 0.13, { wait: i * 0.13, attack: 0.02 })); },
  happy(v) { // verschmitztes Pfeifen, dann ein Klingeln
    for (const [von, bis, wait, len] of [[950, 1500, 0, 0.16], [1500, 1180, 0.2, 0.12], [1100, 1850, 0.38, 0.26]]) {
      v.osc('sine', von, bis, len, 0.19, { wait, attack: 0.025, hold: 0.7, zittern: 7, tiefe: 0.18 });
    }
    for (let i = 0; i < 5; i++) v.osc('triangle', 2637, 2637, 0.09, 0.07, { wait: 0.68 + i * 0.06 });
  },
  happyEnde(v) { v.osc('sine', 1400, 820, 0.3, 0.14, { attack: 0.03 }); v.osc('sine', 880, 620, 0.25, 0.09, { wait: 0.26, attack: 0.03 }); },
  fertig(v) {
    for (let i = 0; i < 8; i++) v.noise('bandpass', 1400, 900, 0.05, 0.08 + i * 0.022, { wait: i * 0.055, q: 0.9 }); // Wirbel
    [[523, 0.46, 0.16], [659, 0.62, 0.16], [784, 0.78, 0.16], [1047, 0.94, 0.34], [784, 1.3, 0.14], [1047, 1.46, 1.3]].forEach(([f, wait, len]) => {
      v.osc('triangle', f, f, len, 0.18, { wait, attack: 0.012, hold: 0.7 });
      v.osc('sawtooth', f / 2, f / 2, len, 0.045, { wait, attack: 0.015, hold: 0.7 });
    });
    for (const f of [523, 659, 784]) v.osc('triangle', f, f, 1.3, 0.09, { wait: 1.46, attack: 0.02, hold: 0.6 });
    for (const wait of [0.46, 0.94, 1.46]) v.osc('sine', 150, 40, 0.5, 0.4, { wait });
    v.noise('highpass', 7000, 4000, 1.3, 0.08, { wait: 1.46 });
    for (let i = 0; i < 10; i++) v.osc('sine', 2093 * stufe(i % 6), 2093 * stufe(i % 6), 0.2, 0.045, { wait: 1.55 + i * 0.09, pan: i % 2 ? 0.6 : -0.6 });
  },
  lawine(v) {
    v.noise('lowpass', 250, 900, 2.2, 0.32, { attack: 0.8 });
    v.osc('sine', 48, 70, 2.1, 0.22, { attack: 0.7, zittern: 9 });
    schwall(v, 34, 1.9, 0.075, 0.25);
    v.osc('sine', 110, 38, 0.5, 0.4, { wait: 1.7 });
  },
};

export function createTon(app) {
  const { bus, game } = app;
  let ac = null, comp = null, master = null, grain = null, brumm = null, alive = true;
  let sprosse = 0, warMax = false, naechsterPuls = 0, takt = 0, naechsterRuf = 0, einzug = 0;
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
    if (t - (zuletzt.get(art) ?? -9) < (o.abstand ?? 0.05)) return;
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
    // Hüllkurve: anschwellen, bis hold halten, dann verklingen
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
        if (zittern) { // Motorflattern und Pfeif-Triller: Lautstärke schwankt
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

  // Dauergeräusch der Maschinen: tiefes Brummen, dazu das Klackern vom Band
  function baueBrumm() {
    const summe = ac.createGain(), quellen = [], knoten = [summe];
    summe.gain.value = 0;
    summe.connect(comp);
    for (const [type, f, v] of [['sine', 55, 0.7], ['triangle', 110.6, 0.55], ['triangle', 165.3, 0.22]]) {
      const s = ac.createOscillator(), g = ac.createGain();
      s.type = type;
      s.frequency.value = f;
      g.gain.value = v;
      s.connect(g).connect(summe);
      quellen.push(s);
      knoten.push(s, g);
    }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), am = ac.createGain(), band = ac.createGain();
    const lfo = ac.createOscillator(), hub = ac.createGain();
    s.buffer = grain;
    s.loop = true;
    f.type = 'bandpass';
    f.frequency.value = 1400;
    f.Q.value = 2;
    am.gain.value = 0.5;
    band.gain.value = 0;
    lfo.type = 'square';
    lfo.frequency.value = 8;
    hub.gain.value = 0.5;
    lfo.connect(hub).connect(am.gain);
    s.connect(f).connect(am).connect(band).connect(summe);
    quellen.push(s, lfo);
    knoten.push(s, f, am, band, lfo, hub);
    for (const q of quellen) q.start();
    return { summe, band, quellen, knoten, soll: 0, hatBand: false };
  }
  function brummen() {
    const up = game.s?.up ?? {}, n = game.phase === 'fertig' ? 0 : MASCHINEN.filter(k => up[k] > 0).length;
    if (!brumm) { if (!n) return; brumm = baueBrumm(); }
    const soll = n ? 0.014 + 0.004 * n : 0, hatBand = up.band > 0;
    if (soll === brumm.soll && hatBand === brumm.hatBand) return;
    brumm.soll = soll;
    brumm.hatBand = hatBand;
    brumm.summe.gain.setTargetAtTime(soll, ac.currentTime, 0.5);
    brumm.band.gain.setTargetAtTime(hatBand ? 0.7 : 0, ac.currentTime, 0.5);
  }
  function ruhe() {
    if (!ac) return;
    for (const s of [...stimmen]) beende(s, ac.currentTime);
    if (brumm) {
      brumm.summe.gain.cancelScheduledValues(ac.currentTime);
      brumm.summe.gain.setTargetAtTime(0, ac.currentTime, 0.02);
      brumm.soll = 0;
    }
  }

  const hoer = (name, fn) => offs.push(bus.on(name, fn));
  hoer('griff', d => {
    const name = d.sack ? 'sack' : 'griff';
    play(name, d.me ? { rang: d.sack ? 4 : 2, abstand: 0.06 } : { vol: 0.28, pan: zz(-0.4, 0.4), art: `${name}:fremd`, abstand: 0.13, rang: 1 });
  });
  hoer('einwurf', d => {
    sprosse = Math.max(0, (d.n ?? 1) - 1);
    const pan = game.s?.up?.automat >= 1 ? (d.automat ? 0.7 : -0.7) : 0;
    play('piep', d.me ? { sprosse, pan, rang: 3, abstand: 0.07 } : { sprosse, pan, vol: 0.25, art: 'piep:fremd', abstand: 0.2, rang: 1 });
    if (d.me && ++einzug % 5 === 0) play('einzug', { pan, abstand: 1.5 });
  });
  hoer('combo', d => {
    if (d.max && !warMax) play('comboMax', { rang: 4, abstand: 1 });
    warMax = !!d.max;
  });
  hoer('combo-weg', d => {
    warMax = false;
    if (d.n >= 8) play('comboWeg', { abstand: 0.5 });
  });
  const MASCHINE = {
    stampf: { dumpf: 900, abstand: 0.45, vol: 0.7, rang: 1 }, schaufel: { abstand: 0.8, vol: 0.8 }, kippen: { abstand: 0.8, vol: 0.8 },
    puste: { abstand: 1, vol: 0.7, rang: 1 }, hupe: { abstand: 1.2, rang: 4 }, ankunft: { abstand: 1.5, vol: 0.8 }, abfahrt: { abstand: 1.5, vol: 0.8 },
  };
  hoer('maschine', d => {
    if (MASCHINE[d.was]) play(d.was, { ...MASCHINE[d.was], pan: d.pos ? Math.max(-0.7, Math.min(0.7, d.pos[0] / 12)) : 0 });
  });
  hoer('kauf', d => play('kauf', d.me
    ? { neu: d.neu, meile: d.meile, rang: 5 }
    : { neu: d.neu, meile: d.meile, vol: 0.3, art: 'kauf:fremd', abstand: 0.25, rang: 1 }));
  hoer('nein', () => play('nein', { abstand: 0.12, rang: 3 }));
  hoer('gold', () => {
    play('gold', { rang: 7, abstand: 0.5 });
    if (ac) naechsterRuf = ac.currentTime + 2.6;
  });
  hoer('fieber', () => {
    play('fieber', { rang: 8, abstand: 0.8 });
    if (ac) { naechsterPuls = ac.currentTime + 1.4; takt = 0; }
  });
  hoer('fieber-ende', () => play('fieberEnde', { rang: 5, abstand: 0.5 }));
  hoer('happy', () => play('happy', { rang: 6, abstand: 0.8 }));
  hoer('happy-ende', () => play('happyEnde', { rang: 4, abstand: 0.5 }));
  hoer('fertig', () => play('fertig', { rang: 9, abstand: 2 }));
  hoer('lieferung', () => play('lawine', { rang: 9, abstand: 2 }));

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
    update() {
      if (!ready()) return;
      const t = ac.currentTime;
      for (const s of stimmen) if (s.ende <= t) stimmen.delete(s);
      brummen();
      if (game.fieber > 0 && t >= naechsterPuls) {
        play('puls', { takt: takt++, abstand: 0.3, rang: 4 });
        naechsterPuls = t + 0.48;
      }
      if (game.gold && t >= naechsterRuf) { // solange die Gold-Dose liegt, ruft sie leise weiter
        play('lockruf', { rang: 3 });
        naechsterRuf = t + 2.6;
      }
    },
    dispose() {
      if (!alive) return;
      alive = false;
      for (const off of offs.splice(0)) off();
      ruhe();
      for (const q of brumm?.quellen ?? []) { try { q.stop(); } catch { /* schon aus */ } }
      for (const n of brumm?.knoten ?? []) n.disconnect();
      brumm = null;
      comp?.disconnect();
      master?.disconnect();
      ac?.close?.()?.catch(() => {});
      ac = null;
    },
  };
}
