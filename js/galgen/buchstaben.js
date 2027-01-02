// Keller-Galgen: Buchstaben, Umlaute und die Prüfung eigener Wörter. Vertrag: docs/galgen.md
const BASIS = { Ä: 'A', Ö: 'O', Ü: 'U', ẞ: 'S' };
export const REIHEN = ['QWERTZUIOP', 'ASDFGHJKL', 'YXCVBNM'];
export const UMLAUTE = ['Ä', 'Ö', 'Ü', 'ẞ'];
export const tasten = umlaut => [...REIHEN.join(''), ...umlaut === 'tasten' ? UMLAUTE : []];

// Ein Wort zum Spielen: Großbuchstaben, ß wird ẞ, Akzente fallen weg, Umlaute bleiben
export const gross = s => String(s).normalize('NFC').replace(/ß/g, 'ẞ').toUpperCase()
  .replace(/[^A-ZÄÖÜẞ \-]/g, c => c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
export const istBuchstabe = c => /^[A-ZÄÖÜẞ]$/.test(c);
// Welche Taste deckt das Zeichen auf? umlaut: 'basis' (A öffnet auch Ä) oder 'tasten' (Ä hat eine eigene Taste)
export const taste = (c, umlaut) => umlaut === 'tasten' ? c : BASIS[c] ?? c;
// Gedrückte Taste (event.key oder Nachricht) als Spieltaste, sonst ''
export function eingabe(k, umlaut) {
  if (typeof k !== 'string' || [...k].length !== 1) return '';
  const c = taste(gross(k), umlaut);
  return istBuchstabe(c) ? c : '';
}

// Eigenes Wort vom Wort-Meister: { wort } oder { fehler }
export const WORT_MAX = 26, TEIL_MAX = 14, HINWEIS_MAX = 60;
export function pruefeWort(s) {
  const wort = gross(typeof s === 'string' ? s : '').replace(/\s+/g, ' ').replace(/ ?- ?/g, '-').trim();
  if (/[^A-ZÄÖÜẞ \-]/.test(wort)) return { fehler: 'Nur Buchstaben, Leerzeichen und Bindestrich.' };
  const nur = [...wort].filter(istBuchstabe);
  if (nur.length < 3 || new Set(nur).size < 2) return { fehler: 'Mindestens drei Buchstaben.' };
  if (wort.length > WORT_MAX) return { fehler: `Höchstens ${WORT_MAX} Zeichen.` };
  if (wort.split(/[ \-]/).some(t => t.length > TEIL_MAX)) return { fehler: `Ein einzelnes Wort darf höchstens ${TEIL_MAX} Buchstaben haben.` };
  return { wort };
}
