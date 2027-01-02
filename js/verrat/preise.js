// Keller-Verräter: Auszeichnungen am Ende der Runde. Der Gastgeber zählt mit (werte) und vergibt, die Anzeige macht den Text daraus. Ohne DOM.
export const leereWerte = () => ({ falsch: 0, richtig: 0, stimmen: 0, chat: 0, spuk: 0, repariert: 0, sack: 0 });

// [art, wer kommt infrage, wonach wird sortiert (größer gewinnt), Zahl für den Text]
const LISTE = [
  ['luegner', m => m.rolle === 'verraeter' && m.saecke > 0, m => m.saecke * 3 - m.werte.stimmen + (m.lebt ? 4 : 0), m => m.saecke],
  ['fleissig', m => m.rolle === 'kind' && m.aufgaben.some(a => a.fertig), m => m.aufgaben.filter(a => a.fertig).length],
  ['falsch', m => m.rolle === 'kind' && m.werte.falsch > 0 && !m.werte.richtig, m => m.werte.falsch],
  ['nase', m => m.rolle === 'kind' && m.werte.richtig > 0, m => m.werte.richtig * 2 - m.werte.falsch, m => m.werte.richtig],
  ['suendenbock', m => m.rolle === 'kind' && m.werte.stimmen > 1, m => m.werte.stimmen],
  ['poltergeist', m => m.werte.spuk > 1, m => m.werte.spuk],
  ['retter', m => m.werte.repariert > 0, m => m.werte.repariert],
  ['plauder', m => m.werte.chat > 2, m => m.werte.chat],
  ['pech', m => m.werte.sack > 0, m => -m.werte.sack, () => 1],
];
export const PREISE = {
  luegner: ['Größter Lügner', n => `${n} eingesackt`],
  fleissig: ['Fleißigstes Kellerkind', n => n === 1 ? '1 Aufgabe geschafft' : `${n} Aufgaben geschafft`],
  falsch: ['Immer den Falschen gewählt', n => n === 1 ? '1-mal daneben' : `${n}-mal daneben`],
  nase: ['Feinste Spürnase', n => `${n}-mal richtig gewählt`],
  suendenbock: ['Sündenbock', n => `${n} Stimmen, ganz unschuldig`],
  poltergeist: ['Poltergeist', n => `${n}-mal gespukt`],
  retter: ['Retter in der Not', n => `${n}-mal repariert`],
  plauder: ['Plaudertasche', n => `${n} Sätze am Stammtisch`],
  pech: ['Pechvogel', () => 'als Erstes im Sack'],
};
const MAX = 6;

// Höchstens sechs, bei Gleichstand gewinnen erst echte Leute, dann wer noch nichts hat. Niemand bekommt mehr als zwei.
export function preise(men) {
  const hat = new Map(), out = [];
  for (const [art, darf, wert, zahl = wert] of LISTE) {
    if (out.length >= MAX) break;
    const l = men.filter(m => darf(m) && (hat.get(m.nr) ?? 0) < 2).sort((a, b) => wert(b) - wert(a) || a.ki - b.ki || (hat.get(a.nr) ?? 0) - (hat.get(b.nr) ?? 0) || a.nr - b.nr);
    if (!l.length) continue;
    hat.set(l[0].nr, (hat.get(l[0].nr) ?? 0) + 1);
    out.push({ art, nr: l[0].nr, zahl: zahl(l[0]) });
  }
  return out;
}
