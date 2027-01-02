// Keller-Karten: das Deck. Eine Karte ist überall nur ihre Nummer 0 bis 107. Vertrag: docs/karten.md
export const FARBEN = ['rot', 'gelb', 'gruen', 'blau'];
export const FARBNAME = { rot: 'Rot', gelb: 'Gelb', gruen: 'Grün', blau: 'Blau' };
export const WERTE = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'aus', 'dreh', '+2', 'wahl', '+4'];
const WORT = { aus: 'Aussetzen', dreh: 'Richtungswechsel', '+2': 'Zwei ziehen', wahl: 'Farbwahl', '+4': 'Farbwahl und vier ziehen' };

// Je Farbe eine 0, zweimal 1 bis 9, zweimal Aussetzen, Richtungswechsel, +2. Dazu je vier Farbwahl und +4
const KARTEN = [
  ...FARBEN.flatMap(f => ['0', ...WERTE.slice(1, 13).flatMap(w => [w, w])].map(w => ({ f, w }))),
  ...['wahl', '+4'].flatMap(w => Array.from({ length: 4 }, () => ({ f: null, w }))),
].map(Object.freeze);
export const ANZAHL = KARTEN.length; // 108
export const karteVon = k => KARTEN[k]; // { f: Farbe oder null, w: Wert }, unbekannte Nummer: undefined
export const gleich = (a, b) => KARTEN[a].f !== null && KARTEN[a].f === KARTEN[b].f && KARTEN[a].w === KARTEN[b].w;
export const punkte = k => KARTEN[k].f === null ? 50 : /^\d$/.test(KARTEN[k].w) ? +KARTEN[k].w : 20;
export const kartenName = k => `${KARTEN[k].f ? FARBNAME[KARTEN[k].f] + ' ' : ''}${WORT[KARTEN[k].w] ?? KARTEN[k].w}`;

// Sortieren der Hand: nach Farbe (Joker rechts am Rand) oder nach Wert
export const sortiert = (hand, art) => [...hand].sort((a, b) => {
  const [x, y] = [KARTEN[a], KARTEN[b]], f = z => z.f ? FARBEN.indexOf(z.f) : 9, w = z => WERTE.indexOf(z.w);
  return (art === 'wert' ? w(x) - w(y) || f(x) - f(y) : f(x) - f(y) || w(x) - w(y)) || a - b;
});
