import { shuffle, pick, text, norm } from '../util.js';
import { SPY_WORDS } from './woerter.js';
import { mount } from '../spion/ansicht.js';
import { tipps } from '../spion/tipps.js';

const OWN = 'Eure Wörter';   // neutrales Thema für eigene Wörter
const TURN_MS = 60000;       // so lange ist jeder höchstens dran
const LAPS = 2;              // so oft ist jeder dran
const VOTE_MS = 60000, GUESS_MS = 30000, REVEAL_MS = 14000, GONE_MS = 6000;
const OPTIONS = 12;          // so viele Wörter stehen einem erwischten Spion zur Auswahl
const TWO_FROM = 6;          // ab so vielen Spielern gibt es zwei Spione
const ESCAPE = 200;          // Punkte fürs Entkommen
const PRICE = 50;            // so viel kostet davon jeder selbst geholte Tipp

// "Cola/Pepsi, Zelt" -> Wörter ['Cola','Pepsi','Zelt'], Paare [['Cola','Pepsi']]
function ownWords(input) {
  const seen = new Set(), words = [], pairs = [];
  for (const entry of String(input ?? '').split(',')) {
    const parts = entry.split('/').map(w => text(w, 24)).filter(w => norm(w));
    for (const w of parts) if (!seen.has(norm(w))) { seen.add(norm(w)); words.push(w); }
    if (parts.length > 1 && norm(parts[0]) !== norm(parts[1])) pairs.push([parts[0], parts[1]]);
  }
  return { words, pairs };
}

// Was aus den Einstellungen wirklich gilt. Unpassende Kombinationen fallen auf die eingebauten Wörter zurück.
function deck(s) {
  const under = !!s.mode, { words, pairs } = ownWords(s.words);
  const wanted = !!text(s.words, 200);
  let note = null, cards = null;
  if (wanted && under) {
    if (pairs.length) cards = shuffle(pairs).map(p => { const [a, b] = shuffle(p); return [OWN, a, b]; });
    else note = 'Für „Ähnliches Wort“ brauchen eigene Wörter Paare wie Cola/Pepsi. Es gelten die eingebauten Wörter.';
  } else if (wanted) {
    if (words.length >= 3) cards = shuffle(words).map(w => [OWN, w, null]);
    else note = 'Zu wenige eigene Wörter (mindestens 3). Es gelten die eingebauten Wörter.';
  }
  // Nicht aufzählbar, damit es nie unter die eingebauten Themen gerät. Testspieler raten daraus.
  if (cards) Object.defineProperty(SPY_WORDS, OWN, { value: words, configurable: true, writable: true });
  else cards = shuffle(Object.entries(SPY_WORDS).flatMap(([cat, list]) => list.map(w => [cat, w, under ? pick(list.filter(o => o !== w)) : null])));
  return { cards, note };
}

function create(ctx, s) {
  const under = !!s.mode, { cards, note } = deck(s), id = Math.random().toString(36).slice(2, 7);
  let round = 0, phase, cat, word, fake, spies, team, options, said, ready, votes, result, guesses, caught, turn, clock, paused = null, hints, most, bought;

  function next() {
    team = shuffle(ctx.online());
    if (++round > s.rounds || team.length < 3) return ctx.finish();
    [cat, word, fake] = cards[(round - 1) % cards.length];
    spies = shuffle(team).slice(0, s.spies === 2 && team.length >= TWO_FROM ? 2 : 1);
    said = new Map(); ready = new Set(); options = []; votes = new Map(); result = null; guesses = new Map(); caught = []; turn = 0; clock = undefined;
    // Einmal je Runde gewählt: alle Spione bekommen dieselben. most = so viele darf ein Spion sehen.
    hints = s.tipps ? tipps(cat, word, SPY_WORDS[cat]).slice(0, 3) : [];
    most = Math.min(s.tipps, hints.length); bought = new Map();
    // Besprochen wird über Discord. Hier laufen nur die Karte und die Uhr.
    phase = 'talk';
    tick();
  }
  // Erst hat jeder zweimal seine eigene Minute, danach läuft die Zeit für die freie Diskussion
  function tick() {
    const p = current();
    if (phase !== 'talk' || turn === clock) return;
    clock = turn;
    if (p) ctx.phase(TURN_MS, () => { turn++; tick(); });
    else ctx.phase(s.talk * 60000, ballot);
  }
  function ballot() { phase = 'vote'; ctx.phase(VOTE_MS, count); }
  const isSpy = pid => spies.includes(pid);
  const taken = pid => bought.get(pid) ?? 0;
  // Tipp 1 ist gratis. Im ähnlichen-Wort-Modus gibt es ihn erst, wenn der Spion geschnappt ist.
  const seen = pid => !most || (under && !caught.includes(pid)) ? 0 : 1 + taken(pid);
  const canBuy = pid => !under && isSpy(pid) && (phase === 'talk' || phase === 'vote') && seen(pid) < most;
  // Auflösen: ein einziger Versuch, jederzeit vor der Auswertung. Nur wer weiß, dass er Spion ist.
  const canSolve = pid => !under && isSpy(pid) && (phase === 'talk' || phase === 'vote');
  const canResume = pid => !!paused && (pid === paused || pid === ctx.hostId);
  const prize = pid => ESCAPE - PRICE * taken(pid);
  const voters = () => team.filter(p => ctx.online().includes(p));
  // Mehr als die Hälfte will abstimmen (oder nach der Auflösung weiter): dann muss niemand die Uhr abwarten
  const need = () => Math.floor(voters().length / 2) + 1;
  const enough = () => voters().filter(p => ready.has(p)).length >= need();
  // Wer gibt gerade seinen Hinweis? Danach (null) wird frei geredet.
  const current = () => {
    while (turn < team.length * LAPS && !ctx.online().includes(team[turn % team.length])) turn++;
    return turn < team.length * LAPS ? team[turn % team.length] : null;
  };
  const waiting = () => caught.filter(p => ctx.online().includes(p) && !guesses.has(p));
  // Geschnappt ist ein Spion nur, wenn er eindeutig unter den meistverdächtigten ist
  // (bei einem Spion: allein vorne, bei zwei: unter den ersten zwei). Gleichstand an der Grenze: entkommen.
  function count() {
    const tally = {};
    votes.forEach(to => { tally[to] = (tally[to] || 0) + 1; });
    caught = spies.filter(p => tally[p] && Object.values(tally).filter(n => n >= tally[p]).length <= spies.length);
    if (!caught.length) return end('escaped');
    // Zum Antippen, damit niemand schreiben muss. Das eigene ähnliche Wort kann es nicht sein.
    options = shuffle([word, ...shuffle(SPY_WORDS[cat].filter(w => w !== word && w !== fake)).slice(0, OPTIONS - 1)]);
    if (options.length < 3) return end(outcome());
    phase = 'guess';
    if (!waiting().length) return end(outcome());
    ctx.phase(GUESS_MS, () => end(outcome()));
  }
  const outcome = () => caught.length === spies.length ? 'caught' : 'half';
  function end(r, thief) {
    result = r;
    phase = 'reveal'; ready = new Set(); // ab jetzt zählt er, wer weiter möchte
    if (r !== 'failed') spies.filter(p => !caught.includes(p)).forEach(p => ctx.score(p, prize(p)));
    if (r === 'failed') team.forEach(p => { if (!isSpy(p)) ctx.score(p, 100); });
    else if (r === 'stolen') {
      ctx.score(thief, 100);
      votes.forEach((to, from) => { if (caught.includes(to) && !isSpy(from)) ctx.score(from, 50); });
    } else if (caught.length) {
      const bonus = 100 * caught.length / spies.length;
      team.forEach(p => { if (!isSpy(p)) ctx.score(p, bonus); });
    }
    ctx.phase(REVEAL_MS, next);
  }

  next();
  return {
    act(pid, m) {
      if (!ctx.online().includes(pid)) return;
      // Jeder am Tisch darf anhalten, weiterspielen nur er selbst oder der Gastgeber. Solange Pause ist, zählt nichts anderes.
      if (m.a === 'pause') {
        if (m.r !== round || !(team.includes(pid) || pid === ctx.hostId) || !!m.on === !!paused) return;
        if (paused && !canResume(pid)) return;
        paused = m.on ? pid : null;
        ctx.pause(!!paused);
        if (!paused) this.changed(); // ist in der Pause jemand gegangen?
        return ctx.update();
      }
      if (paused) return;
      if (m.a === 'tipp') {
        // n = Anzahl, die er schon hat: ein doppelter Klick passt dann nicht mehr
        if (m.r === round && canBuy(pid) && m.n === seen(pid)) bought.set(pid, taken(pid) + 1);
      } else if (m.a === 'solve') {
        if (m.r !== round || !canSolve(pid) || !SPY_WORDS[cat].includes(m.g)) return;
        guesses.set(pid, m.g);
        end(m.g === word ? 'solved' : 'failed');
      } else if (phase === 'talk' && m.r === round && team.includes(pid)) {
        // Sprechblasen nutzen nur die Testspieler, denn die können nicht reden
        if (m.a === 'say' && (!said.has(pid) || pid === current())) said.set(pid, text(m.h, 45));
        if ((m.a === 'say' && pid === current()) || (m.a === 'pass' && m.p && m.p === current() && (pid === m.p || pid === ctx.hostId))) turn++;
        if (m.a === 'ready') ready.add(pid);
        if (enough() || (m.a === 'skip' && pid === ctx.hostId)) ballot();
        else tick();
      } else if (phase === 'vote' && m.a === 'vote' && team.includes(pid) && team.includes(m.p) && m.p !== pid) {
        votes.set(pid, m.p);
        if (voters().every(p => votes.has(p))) count();
      } else if (phase === 'guess' && m.a === 'guess' && caught.includes(pid) && !guesses.has(pid)) {
        if (!options.includes(m.g)) return;
        guesses.set(pid, m.g);
        if (m.g === word) end('stolen', pid);
        else if (!waiting().length) end(outcome());
      } else if (phase === 'reveal' && m.r === round) {
        if (m.a === 'weiter' && team.includes(pid)) ready.add(pid);
        if ((m.a === 'weiter' && enough()) || (m.a === 'skip' && pid === ctx.hostId)) next();
      }
      ctx.update();
    },
    changed() {
      if (paused) return; // wer nur kurz neu lädt, bricht in der Pause nichts ab
      if (phase === 'reveal') { if (ready.size && enough()) next(); return; }
      if (phase === 'guess') { if (!waiting().length) end(outcome()); return; }
      const on = ctx.online();
      if (!spies.some(p => on.includes(p)) || voters().length < 3) { result = 'gone'; phase = 'reveal'; ready = new Set(); ctx.phase(GONE_MS, next); }
      else if (phase === 'talk') { if (enough()) ballot(); else tick(); }
      else if (phase === 'vote' && voters().every(p => votes.has(p))) count();
    },
    view(pid) {
      const watch = !ctx.online().includes(pid), inside = team.includes(pid), over = phase === 'reveal';
      // Im ähnlichen-Wort-Modus erfährt ein Spion erst, dass er einer ist, wenn er geschnappt wurde
      const knows = inside && isSpy(pid) && (!under || over || caught.includes(pid));
      const role = !inside ? 'watch' : knows ? 'spy' : 'crew';
      const exposed = over ? spies : phase === 'guess' ? caught : [];
      const got = knows ? seen(pid) : 0;
      return {
        key: id + round + phase + (watch ? 'z' : ''),
        deal: id + round, paused: paused && ctx.name(paused), canPause: inside || pid === ctx.hostId, canResume: canResume(pid), leader: ctx.name(ctx.hostId), phase, round, rounds: s.rounds, cat, watch, role, note,
        mode: under ? 'under' : 'classic', spyCount: spies.length,
        word: over ? word : !inside ? null : role === 'crew' ? (isSpy(pid) ? fake : word) : null,
        own: inside && isSpy(pid) && under && (over || caught.includes(pid)) ? fake : null,
        fake: over && under ? fake : null,
        mates: knows && !under && !over ? spies.filter(p => p !== pid).map(ctx.name) : [],
        lap: Math.min(LAPS, Math.floor(turn / team.length) + 1), laps: LAPS,
        now: phase === 'talk' && current() ? ctx.name(current()) : null, nowId: phase === 'talk' ? current() : null, host: pid === ctx.hostId,
        ready: ready.has(pid), count: voters().filter(p => ready.has(p)).length, need: need(),
        people: team.map(p => ({
          id: p, name: ctx.name(p), said: said.get(p) ?? null,
          me: p === pid, my: votes.get(pid) === p, turn: phase === 'talk' && p === current(), ready: phase === 'talk' && ready.has(p),
          done: votes.has(p), gone: !ctx.online().includes(p), spy: exposed.includes(p),
          by: over ? [...votes].filter(([, to]) => to === p).map(([from]) => ctx.name(from)) : null,
          byIds: over ? [...votes].filter(([, to]) => to === p).map(([from]) => from) : null,
          tipps: over && isSpy(p) ? seen(p) : null,
        })),
        voted: voters().filter(p => votes.has(p)).length, of: voters().length,
        spy: exposed.length ? exposed.map(ctx.name).join(' und ') : null,
        canGuess: phase === 'guess' && waiting().includes(pid),
        options: phase === 'guess' && waiting().includes(pid) ? options : null,
        result, guess: over && guesses.size ? [...guesses.values()].join('“ und „') : null,
        tipps: got ? { list: hints.slice(0, got), max: most, preis: PRICE, kann: canBuy(pid) } : null,
        liste: inside && canSolve(pid) ? [...SPY_WORDS[cat]].sort((a, b) => a.localeCompare(b, 'de')) : null,
        gewinn: knows && (phase === 'talk' || phase === 'vote') ? prize(pid) : null,
        alleTipps: over && hints.length ? [...hints] : null,
      };
    },
  };
}

export default {
  id: 'spion', name: 'Der Spion', group: 'klassiker', color: 3, min: 3,
  desc: 'Alle kennen das Wort, nur einer blufft.',
  how: 'Alle kennen das Wort, der Spion nur das Thema. Reihum hat jeder zweimal eine Minute über Discord für seine Frage oder seinen Hinweis, dann redet ihr frei und stimmt hier ab. Der Spion liest heimlich Tipps, jeder weitere kostet ihn Punkte. Er darf das Wort jederzeit auflösen, hat aber nur einen Versuch. Wird er erwischt, rettet ihn das richtige Wort. Bei „Ähnliches Wort“ weiß er selbst nicht, dass er der Spion ist.',
  steps: [['rede', 'Hinweise', 'Zweimal reihum, je 1 Minute'], ['uhr', 'Diskutieren', 'Bis die Zeit um ist'], ['wahl', 'Abstimmen', 'Wer ist der Spion?']],
  settings: [
    { key: 'rounds', label: 'Runden', options: [[3, '3'], [5, '5'], [8, '8']], def: 3 },
    { key: 'talk', label: 'Freie Diskussion', options: [[1, '1 Min.'], [2, '2 Min.'], [3, '3 Min.'], [5, '5 Min.']], def: 3 },
    { key: 'mode', label: 'Der Spion bekommt', options: [[0, 'Nur das Thema'], [1, 'Ähnliches Wort']], def: 0 },
    { key: 'tipps', label: 'Tipps für den Spion', options: [[0, 'Keine'], [1, 'Einer'], [3, 'Drei']], def: 3 },
    { key: 'spies', label: 'Spione', options: [[1, 'Einer'], [2, `Zwei (ab ${TWO_FROM})`]], def: 1 },
    { key: 'words', label: 'Eigene Wörter (mit Komma, Paare wie Cola/Pepsi)', text: true, secret: true, def: '' },
  ],
  fit: true,
  hurry: v => v.phase === 'talk' || v.phase === 'vote',
  marks: v => Object.fromEntries(v.people.map(p => [p.id, p.spy ? ['Spion', 'spy'] : p.ready ? ['bereit', p.turn ? 'got turn' : 'got'] : p.turn ? ['dran', 'turn'] : v.phase === 'vote' && p.done ? ['gewählt', 'got'] : null])),
  create, mount,
};
