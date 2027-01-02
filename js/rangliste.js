// Rangliste ohne eigenen Server und ohne Konto. Jeder Browser führt seine eigene Liste.
// Ist Firebase in online-config.js eingetragen, liegt sie zusätzlich in Firestore (siehe unten).
//
// EINBINDEN IN app.js (mehr ist nicht nötig)
//   import { myStats, rankEvent, loadRanks } from './rangliste.js';
//   1. Beitritt:    net.send({ t: 'hello', token, name, fig, stats: myStats(name, fig) })
//   2. Gastgeber:   new Host({ ..., name, fig })
//   3. onEvent(ev): if (rankEvent(ev, m => link?.act(m))) return;
//   4. render(s):   s.ranks = loadRanks();   (ganz am Anfang)
//   Optional beim Öffnen der Rangliste:  syncOnline().then(neu => neu && neuZeichnen(loadRanks()))
//   Bei "Alles löschen":  await clearRanks()  VOR dem Leeren von localStorage (sonst bleibt der
//   Online-Eintrag liegen). Ergebnis false = online nicht gelöscht, bitte dem Nutzer sagen.
// Die Liste steht absichtlich NICHT im state vom Netz (zu groß für jede Änderung).
// Sie kommt nur bei Änderungen als eigenes Ereignis, und direkt danach folgt ein state.
//
// NETZFORMAT
//   Spieler -> Gastgeber   hello.stats und { me: 'stats', stats }:  { me: pub | null, list: { [pub]: Eintrag } }
//   Gastgeber -> Spieler   { k: 'ranks', list: { [pub]: Eintrag } }
//                          { k: 'result', id, name, fig, sec, pts, won, lost, games }
//   Eintrag: { name, fig, sec, pts, lost, won, games, days, was? }
//   by = Zähler je Spiel: { [Spiel]: [sec, pts, won, lost, games] }, fehlt ohne gewertetes Spiel.
//   by steht nicht in Firestore (die Regeln kennen es nicht), es kommt nur von Mitspielern im Raum.
//   was = frühere lokale ID desselben Spielers. Damit verschwindet der alte Eintrag auch bei anderen.
//
// ONLINE: Dokument ranks/{uid}. Die uid der anonymen Anmeldung ist dann die pub. Gelesen wird
// höchstens alle 5 Minuten (drei Abfragen zu je 50), geschrieben nur der eigene Eintrag nach
// Spielende oder geändertem Namen/Figur. Ohne Netz oder Konfiguration bleibt alles lokal.
//
// WER ZÄHLT: Der Gastgeber meldet nach jedem Spiel jedem sein Ergebnis (result).
// Jeder Browser erhöht damit nur den eigenen Eintrag und schickt ihn zurück.
// Die Spiel-ID (id) sorgt dafür, dass eine doppelte Meldung nicht doppelt zählt.
import { text } from './util.js';
import { cleanFig } from './figur.js';
import { read, write, parse, credentials, keep, configured, signIn, getOwn, getTop, putOwn, deleteOwn } from './online.js';

const RANKS = 'kellerkinder-rang';
const DAY = 'kellerkinder-tag';       // zuletzt gezählter Kalendertag, nur lokal
const SEEN = 'kellerkinder-gezaehlt'; // schon gezählte Spiel-IDs, nur lokal
const ONLINE = 'kellerkinder-online'; // { read: Zeitpunkt, own: zuletzt bekannter Stand auf dem Server }
const READ_EVERY = 5 * 60000, WRITE_EVERY = 15000, SOON = 4000;
// Mehr nimmt firestore.rules je Schreibvorgang nicht an
export const STEP = { sec: 21600, pts: 20000, lost: 20, won: 20, games: 40, days: 5 };
// Ebenfalls Regeln: höchstens so viele Punkte je Spiel, und Spielzeit wächst nicht schneller als die Uhr
export const PTS_PER_GAME = 8000;
const SPARE = 240; // Sekunden Spielraum, die Regeln lassen 300 zu

export const MAX_ENTRIES = 200;
export const LIMITS = { sec: 36e6, pts: 1e7, lost: 1e5, won: 1e5, games: 1e5, days: 5000 };
const PER_RESULT = { sec: 6 * 3600, pts: PTS_PER_GAME, won: 1, lost: 1, games: 1 };
const FIELDS = Object.keys(LIMITS);
// Spiele mit eigener Rangliste. Nur diese Namen werden Schlüssel, test/rangliste.mjs vergleicht sie mit js/games.
export const SPIELE = ['malen', 'stadt', 'spion', 'quiz', 'schaetz', 'schlecht', 'galgen', 'karten', 'farbe', 'claim', 'verrat'];
const JE = ['sec', 'pts', 'won', 'lost', 'games'];

// Lokale ID (16 Hex-Zeichen) oder uid von Firebase. Nichts anderes wird Schlüssel.
const isLocal = v => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v);
export const isPub = v => isLocal(v) || (typeof v === 'string' && /^[A-Za-z0-9]{24,40}$/.test(v));
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');

// Der geheime Schlüssel bleibt im Browser. Verschickt wird nur sein Hash.
async function derive() {
  if (!globalThis.crypto?.subtle) return null; // nur über https oder localhost
  let { local } = credentials();
  if (!/^[0-9a-f]{64}$/.test(local)) keep({ local: local = hex(crypto.getRandomValues(new Uint8Array(32))) });
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('kellerkinder:' + local));
  return hex(new Uint8Array(hash, 0, 8));
}
let ID = isPub(credentials().uid) ? credentials().uid : await derive();
export const myId = () => ID;

const count = (v, max) => Number.isFinite(v) && v > 0 ? Math.min(max, Math.floor(v)) : 0;
// Zähler je Spiel prüfen; mit zweitem Stand gilt je Zahl die größere
function cleanBy(a, b) {
  const out = {}, row = (x, id) => x && typeof x === 'object' && Object.hasOwn(x, id) && Array.isArray(x[id]) ? x[id] : [];
  for (const id of SPIELE) {
    const p = row(a, id), q = row(b, id), n = JE.map((f, i) => Math.max(count(p[i], LIMITS[f]), count(q[i], LIMITS[f])));
    if (n.some(Boolean)) out[id] = n;
  }
  return Object.keys(out).length ? out : undefined;
}
function cleanEntry(e) {
  const out = { name: text(e.name, 16) || 'Gast', fig: cleanFig(e.fig) };
  for (const f of FIELDS) out[f] = count(e[f], LIMITS[f]);
  if (isLocal(e.was)) out.was = e.was;
  const by = cleanBy(e.by);
  if (by) out.by = by;
  return out;
}
// Nur echte IDs als Schlüssel: damit fallen auch __proto__, constructor usw. heraus
function cleanList(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let n = 0;
  for (const [pub, e] of Object.entries(raw)) {
    if (!isPub(pub) || !e || typeof e !== 'object') continue;
    out[pub] = cleanEntry(e);
    if (++n > MAX_ENTRIES) break;
  }
  return out;
}

export const loadRanks = () => cleanList(parse(RANKS));

// Zu viele Einträge? Der eigene bleibt, danach zählt die Spielzeit.
function save(ranks) {
  let entries = Object.entries(ranks);
  if (entries.length > MAX_ENTRIES) {
    entries.sort(([a, x], [b, y]) => (b === ID) - (a === ID) || y.sec - x.sec || y.pts - x.pts);
    entries = entries.slice(0, MAX_ENTRIES);
  }
  const out = Object.fromEntries(entries);
  write(RANKS, JSON.stringify(out));
  return out;
}

const most = (a, b) => ({ ...Object.fromEntries(FIELDS.map(f => [f, Math.max(a[f], b[f])])), by: cleanBy(a.by, b.by) });
const covers = (a, b) => FIELDS.every(f => a[f] >= b[f]);

// Wer die ID gewechselt hat, steht nur noch unter der neuen da
function sweep(ranks) {
  for (const [pub, e] of Object.entries(ranks)) {
    const old = e.was;
    if (old && old !== pub && old !== ID && Object.hasOwn(ranks, old) && covers(e, ranks[old])) {
      const by = cleanBy(e.by, ranks[old].by);
      if (by) e.by = by;
      delete ranks[old];
    }
  }
  return ranks;
}

function merge(incoming, wins) {
  const ranks = loadRanks();
  for (const [pub, e] of Object.entries(cleanList(incoming))) {
    if (pub === ID) continue;
    const old = Object.hasOwn(ranks, pub) ? ranks[pub] : null;
    if (!old) { ranks[pub] = e; continue; }
    const { name, fig } = wins(pub) || e.sec + e.games > old.sec + old.games ? e : old;
    ranks[pub] = cleanEntry({ name, fig, ...most(old, e), was: e.was ?? old.was });
  }
  return save(sweep(ranks));
}

// Fremde Liste einarbeiten: je Zähler das Maximum. Der eigene Eintrag bleibt unberührt.
// from = ID des Absenders: Sein Name und seine Figur gelten auf jeden Fall.
// Mit Online-Rangliste zählt vom Absender nur sein eigener Eintrag, der Rest kommt aus dem Netz.
export function mergeRanks(incoming, from) {
  let list = cleanList(incoming);
  if (from) {
    if (configured()) list = Object.hasOwn(list, from) ? { [from]: list[from] } : {};
    for (const pub in list) if (pub !== from) delete list[pub].was; // Umzug meldet nur, wer selbst umzieht
  }
  return merge(list, pub => pub === from);
}

// Löscht die lokale Liste und den eigenen Online-Eintrag. false = online hat es nicht geklappt.
export function clearRanks() {
  clearTimeout(timer);
  timer = null;
  const wipe = () => { write(RANKS, '{}'); write(DAY, ''); write(ONLINE, '{}'); };
  wipe();
  if (!credentials().refresh) return Promise.resolve(true);
  if (!configured()) return Promise.resolve(false);
  keep({ del: true }); // falls es jetzt nicht klappt, beim nächsten Mal nachholen
  return queue(async () => {
    if (!credentials().refresh) return false; // sonst entstünde hier ein neues Konto
    await deleteOwn();
    keep({ del: false });
    wipe(); // ein gerade noch laufender Abgleich könnte etwas zurückgeschrieben haben
    return true;
  });
}

// game: Liste für ein einzelnes Spiel, sonst über alle
export function top(ranks, field, n = 10, game = null) {
  if (!FIELDS.includes(field) || (game && !SPIELE.includes(game))) return [];
  const numbers = e => game ? Object.fromEntries(JE.map((f, i) => [f, e.by?.[game]?.[i] ?? 0])) : {};
  return Object.entries(ranks ?? {}).map(([pub, e]) => ({ pub, ...e, ...numbers(e) }))
    .filter(e => e[field] > 0)
    .sort((a, b) => b[field] - a[field] || a.name.localeCompare(b.name, 'de') || a.pub.localeCompare(b.pub))
    .slice(0, n);
}

const own = ranks => ranks[ID] ?? cleanEntry({});

// Eigenen Namen und Figur eintragen und alles zum Verschicken liefern
export function myStats(name, fig) {
  let ranks = loadRanks();
  if (ID && (name !== undefined || fig !== undefined)) {
    const me = own(ranks), next = cleanEntry({ ...me, name: name ?? me.name, fig: fig ?? me.fig });
    if (JSON.stringify(next) !== JSON.stringify(ranks[ID])) {
      ranks[ID] = next;
      ranks = save(ranks);
      schedule();
    }
  }
  return { me: ID, list: ranks };
}

const today = () => { const d = new Date(Date.now()); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

// Ergebnis eines Spiels auf den eigenen Eintrag rechnen. false = ungültig oder schon gezählt.
export function addResult(r) {
  if (!ID || !r || typeof r.id !== 'string' || !/^[0-9a-f]{16}$/.test(r.id)) return false;
  const stored = parse(SEEN), seen = Array.isArray(stored) ? stored : [];
  if (seen.includes(r.id)) return false;
  write(SEEN, JSON.stringify([...seen, r.id].slice(-100)));

  const ranks = loadRanks(), me = own(ranks), add = {};
  for (const [f, max] of Object.entries(PER_RESULT)) add[f] = count(r[f], max);
  if (add.won) add.lost = 0;
  for (const f in add) me[f] += add[f];
  if (SPIELE.includes(r.game)) me.by = { ...me.by, [r.game]: JE.map((f, i) => (me.by?.[r.game]?.[i] ?? 0) + add[f]) };
  if ((add.games || add.sec >= 60) && read(DAY) !== today()) { me.days++; write(DAY, today()); }
  ranks[ID] = cleanEntry({ ...me, name: r.name ?? me.name, fig: r.fig ?? me.fig });
  save(ranks);
  schedule();
  return true;
}

// ---- Online ----
let timer = null, chain = Promise.resolve(), wrote = -Infinity;
// Alles Online läuft nacheinander. Fehler (kein Netz, abgelehnt) lassen die lokale Liste in Ruhe.
const queue = job => (chain = chain.then(job).catch(() => false));

function schedule(ms = SOON) {
  if (!configured() || timer) return;
  timer = setTimeout(() => { timer = null; syncOnline(); }, ms);
}

// Erster Kontakt: Der eigene Eintrag zieht von der lokalen ID auf die uid um
function adopt(uid) {
  if (uid === ID || !isPub(uid)) return;
  const ranks = loadRanks(), old = ID && ranks[ID], there = ranks[uid];
  if (old) {
    ranks[uid] = cleanEntry({ ...old, ...(there ? most(old, there) : {}), was: ID });
    delete ranks[ID];
  }
  ID = uid;
  save(ranks);
}

// Liest höchstens alle 5 Minuten und schreibt den eigenen Eintrag, wenn er sich geändert hat.
// true = die lokale Liste hat sich geändert.
export function syncOnline() {
  // Vor dem gespeicherten Namen (und damit vor dem Hinweis) geht nichts an Google
  if (!configured() || !read('kellerkinder-name')) return Promise.resolve(false);
  return queue(async () => {
    const before = read(RANKS);
    adopt((await signIn()).uid);
    if (credentials().del) { await deleteOwn(); keep({ del: false }); write(ONLINE, '{}'); }
    await pull();
    await push();
    return read(RANKS) !== before;
  });
}

async function pull() {
  const state = parse(ONLINE) ?? {};
  if (state.own !== undefined && Date.now() - state.read < READ_EVERY) return;
  const mine = await getOwn();
  const found = {};
  for (const field of ['pts', 'sec', 'lost']) Object.assign(found, await getTop(field, 50));
  // Online-Einträge schreibt nur ihr Besitzer: Sie ersetzen alles, was Mitspieler dazu behauptet haben
  const known = loadRanks(), online = cleanList(found);
  for (const pub in known) {
    if (pub === ID || isLocal(pub)) continue;
    if (!online[pub]) delete known[pub];
    else {
      if (known[pub].was) online[pub].was = known[pub].was;
      if (known[pub].by) online[pub].by = known[pub].by; // steht nicht online
    }
  }
  delete online[ID];
  save(sweep({ ...known, ...online }));
  if (mine) {
    const ranks = loadRanks(), server = cleanEntry(mine), me = ranks[ID] ?? server;
    ranks[ID] = cleanEntry({ ...me, ...most(me, server) });
    save(ranks);
  }
  write(ONLINE, JSON.stringify({ read: Date.now(), own: mine && cleanEntry(mine), at: mine?.updated }));
}

async function push() {
  const state = parse(ONLINE), me = loadRanks()[ID];
  // Wer noch nie gespielt hat, kommt nicht in die Datenbank
  if (!state || !me || !(me.sec || me.games)) return;
  const server = state.own ? cleanEntry(state.own) : cleanEntry({ name: me.name, fig: me.fig });
  const next = { name: me.name, fig: me.fig };
  for (const f of FIELDS) next[f] = Math.max(server[f], Math.min(me[f], server[f] + STEP[f]));
  if (state.own) next.sec = Math.max(server.sec, Math.min(next.sec, server.sec + SPARE + Math.max(0, Math.floor((Date.now() - (state.at || Date.now())) / 1000))));
  next.pts = Math.max(server.pts, Math.min(next.pts, next.games * PTS_PER_GAME));
  if (state.own && JSON.stringify(cleanEntry(next)) === JSON.stringify(server)) return;
  const early = wrote + WRITE_EVERY - Date.now();
  if (early > 0) return schedule(early);
  wrote = Date.now();
  try {
    await putOwn(next);
  } catch (e) {
    // Stand unbekannt (z. B. zweites Gerät oder Tab): beim nächsten Mal neu lesen
    write(ONLINE, JSON.stringify({ read: 0 }));
    throw e;
  }
  write(ONLINE, JSON.stringify({ ...state, own: next, at: Date.now() }));
  if (FIELDS.some(f => f !== 'sec' && me[f] > next[f])) schedule(WRITE_EVERY); // Rest im nächsten Schritt
}

// Für app.js: true, wenn das Ereignis zur Rangliste gehört. send schickt an den Gastgeber.
export function rankEvent(ev, send) {
  if (ev?.k === 'ranks') { mergeRanks(ev.list); return true; }
  if (ev?.k === 'result') {
    if (addResult(ev)) send?.({ me: 'stats', stats: myStats() });
    return true;
  }
  return false;
}

syncOnline(); // beim Laden, ohne darauf zu warten
