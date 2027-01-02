// Buchstaben-Stapel für Stadt Land Fluss: mischen, ziehen ohne Zurücklegen, erst wenn alle dran waren neu mischen.
// Dazwischen liegen immer mindestens 6 andere Buchstaben, auch über das Neumischen hinweg.
//
// Der Stand ("remainingLetters|recentLetters") liegt in gefragt('stadt'): So gilt er über mehrere Spiele und zieht bei
// einer Übergabe der Leitung mit um. Im localStorage übersteht er das Neuladen. Gäste bekommen ihn nicht,
// sonst könnte man die nächsten Buchstaben nachsehen.
import { gefragt } from './gefragt.js';
import { shuffle } from './util.js';

export const LETTERS = [...'ABCDEFGHIJKLMNOPRSTUVWZ'];
export const HARD = [...'QXY'];
const ALL = [...LETTERS, ...HARD], RECENT = 6, KEY = 'kellerkinder-stadt';
const stand = gefragt('stadt');

const clean = s => [...new Set(s ?? '')].filter(l => ALL.includes(l));
export function lesen(s) {
  const [rest, zuletzt] = String(s ?? '').split('|');
  return { remainingLetters: clean(rest), recentLetters: clean(zuletzt).slice(-RECENT) };
}
// Nur beim Laden der Seite. Später nicht mehr, sonst käme beim Nachspielen nach einer Übergabe etwas anderes heraus.
try { const s = localStorage.getItem(KEY); if (s) stand.add(s); } catch { /* privates Fenster */ }

// Nur Math.random (über shuffle), damit ein neuer Gastgeber die Runde nachspielen kann
export function ziehen(hard) {
  let { remainingLetters, recentLetters } = lesen([...stand][0]); // nach einer Übergabe steht der Stand der Gruppe vorn
  // Q, X und Y liegen immer mit im Stapel und werden ohne die Einstellung nur übergangen
  const darf = l => hard || !HARD.includes(l);
  if (!remainingLetters.some(darf)) remainingLetters = shuffle(ALL);
  const frei = l => darf(l) && !recentLetters.includes(l);
  const letter = remainingLetters.find(frei) ?? remainingLetters.find(darf);
  remainingLetters = remainingLetters.filter(l => l !== letter);
  recentLetters = [...recentLetters.filter(l => l !== letter), letter].slice(-RECENT);
  const neu = remainingLetters.join('') + '|' + recentLetters.join('');
  stand.clear();
  stand.add(neu);
  try { localStorage.setItem(KEY, neu); } catch { /* privates Fenster */ }
  return letter;
}
