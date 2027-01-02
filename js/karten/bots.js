// Keller-Karten: KI-Sitze und Testspieler. Sie sehen nur ihre eigene view. Vertrag: docs/karten.md
// plan() läuft nach jeder Änderung; die Engine nimmt je key nur den ersten Eintrag. Darum wird auch ein
// „mache ich nicht“ eingeplant (NIX), sonst würde beim nächsten Aufruf neu gewürfelt.
import { FARBEN, karteVon, punkte } from './deck.js';

const NIX = { a: 'nix' };
const rand = (a, b) => a + Math.random() * (b - a);
const chance = p => Math.random() < p;

// Kleine feste Eigenart je Sitz: 0 bis 1
const art = (id, i) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7 + i * 101) % 100 / 99;

// Bedenkzeit, nie nahe ans Zeitlimit
function denk(v, ich, von = 1000, bis = 2200) {
  let ms = rand(von, bis) * (0.85 + 0.3 * art(ich.id, 1));
  if (chance(0.05)) ms += rand(600, 1500); // mal länger grübeln
  // Ist jemand erwischbar, bleibt erst Zeit dafür
  if (v.people.some(p => !p.me && p.offen)) ms = Math.max(ms, rand(3200, 3900));
  return Math.round(Math.max(300, Math.min(ms, v.left - 2000)));
}

// Sitz in Spielrichtung (+1 der Nächste, -1 der davor)
const nachbar = (v, d) => {
  const n = v.people.length, i = v.people.findIndex(p => p.me);
  return v.people[(i + d * v.richtung + n) % n];
};
const wenigste = v => v.people.filter(p => !p.me).sort((a, b) => a.n - b.n || Math.random() - 0.5)[0];

// Wunschfarbe: die mit den meisten Karten im Rest der Hand
function wunsch(v, ohne) {
  const zahl = f => v.hand.filter(k => k !== ohne && karteVon(k).f === f).length + Math.random() * 0.5;
  return FARBEN.map(f => [f, zahl(f)]).sort((a, b) => b[1] - a[1])[0][0];
}

function leg(v, k) {
  const { f, w } = karteVon(k), m = { a: 'leg', r: v.round, k };
  if (!f) m.f = wunsch(v, k);
  if (w === '7' && v.regeln.siebennull && v.hand.length > 1) m.z = wenigste(v).id;
  return m;
}

// Was bringt ein Tausch oder das Rotieren? Positiv = danach weniger Karten
function tausch(v, w) {
  const rest = v.hand.length - 1;
  if (!v.regeln.siebennull || !rest) return 0;
  return w === '7' ? rest - wenigste(v).n : w === '0' ? rest - nachbar(v, -1).n : 0;
}

function wert(v, ich, k) {
  const { f, w } = karteVon(k), naechster = nachbar(v, 1), eng = naechster.n <= 2, mut = art(ich.id, 2);
  const zusatz = tausch(v, w) * 6 + Math.random() * 3;
  // Farbwahl und +4 aufheben, außer der Nächste ist fast fertig
  if (!f) return (w === '+4' && eng ? 16 + 8 * mut : -20) + zusatz;
  let s = v.hand.filter(x => x !== k && karteVon(x).f === f).length * 2 + punkte(k) / 10 + zusatz;
  const aktion = w === 'aus' || w === '+2' || w === 'dreh' && v.people.length === 2;
  if (aktion) s += eng ? 12 + 6 * mut : 2 * mut - 1;
  if (w === 'dreh' && v.people.length > 2) s += eng && nachbar(v, -1).n > naechster.n ? 8 : 0;
  return s;
}

function zug(v, ich) {
  const key = `zug ${v.zug}${v.gezogen === null ? '' : ' g'}`, ms = denk(v, ich);
  const zieh = { a: 'zieh', r: v.round, n: v.zug }, pass = { a: 'pass', r: v.round, n: v.zug };
  const beste = () => v.spielbar.map(k => [k, wert(v, ich, k)]).sort((a, b) => b[1] - a[1])[0];
  if (v.gezogen !== null) {
    const k = v.gezogen, joker = !karteVon(k).f;
    const halten = !v.spielbar.includes(k) || joker && v.hand.length > 3 && chance(0.4) || tausch(v, karteVon(k).w) < -1;
    return { key, ms: denk(v, ich, 600, 1600), m: halten ? pass : leg(v, k) };
  }
  if (!v.spielbar.length) return v.kann.ziehen ? { key, ms, m: zieh } : null;
  const [k, s] = beste();
  // Stapeln lohnt fast immer, sonst lieber ziehen als die eigene Hand verschenken
  if (v.strafe) return { key, ms, m: chance(0.9) ? leg(v, k) : zieh };
  if (s < -30 && v.kann.ziehen && chance(0.8)) return { key, ms, m: zieh };
  return { key, ms, m: leg(v, k) };
}

export function plan(v) {
  const ich = v.people?.find(p => p.me);
  if (v.phase !== 'zug' || v.watch || !ich) return [];
  const out = [], ruf = { a: 'ruf', r: v.round };

  if (v.ich) {
    const z = zug(v, ich);
    if (z) out.push(z);
    // Mit zwei Karten vor dem Legen rufen, meistens
    if (v.kann.rufen && v.hand.length === 2) {
      out.push({ key: `ruf ${v.zug}${v.gezogen === null ? '' : ' g'}`, ms: Math.round(rand(300, 650)), m: chance(0.75) ? ruf : NIX });
    }
  } else if (v.rein.length) {
    const k = v.rein[0], will = chance(0.5 + 0.2 * art(ich.id, 3)) && tausch(v, karteVon(k).w) >= -1;
    out.push({ key: `rein ${v.zug} ${v.oben}`, ms: Math.round(rand(500, 1400)), m: will ? leg(v, k) : NIX });
  }

  // Vergessen gerufen: teils nachholen. Nach dem Dazwischenwerfen ging vorher kein Ruf, also meist gleich.
  if (ich.offen && v.kann.rufen) {
    const rein = v.log.findLast(e => e.t === 'leg' && e.id === ich.id)?.rein;
    const m = rein && chance(0.75) ? { ms: rand(250, 800), m: ruf } : { ms: rand(2000, 4000), m: chance(0.5) ? ruf : NIX };
    out.push({ key: `offen ${v.zug}`, ms: Math.round(m.ms), m: m.m });
  }

  // Erwischen: alle KI-Sitze zusammen in etwa 45 % der Fälle
  for (const p of v.people) {
    if (p.me || !p.fangbar) continue;
    const andere = v.people.filter(q => q.ki && q.id !== p.id).length || 1;
    const will = chance(1 - 0.55 ** (1 / andere));
    out.push({ key: `fang ${p.id} ${v.zug}`, ms: Math.round(rand(1500, 2300)), m: will ? { a: 'fang', r: v.round, p: p.id } : NIX });
  }
  return out;
}
