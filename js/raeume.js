// Offene Räume: Der Gastgeber trägt seinen Raum in Firestore ein (rooms/{uid}), Handys zeigen die Liste auf der Startseite.
// Ein privater Raum steht gar nicht erst in der Datenbank, sein Code bleibt also geheim.
// Wer sich 150 Sekunden nicht meldet, fällt aus der Liste (Absturz, kein Netz).
import { html, put, $, text } from './util.js';
import { GAMES } from './games/index.js';
import { MAX_PLAYERS } from './host.js';
import { isIOS, isAndroid } from './installieren.js';
import { read, write, configured, putRoom, deleteRoom, dropRoom, getRooms } from './online.js';

const MARK = 'kellerkinder-raum'; // Zeitpunkt der letzten Meldung: so räumt der nächste Besuch nach einem Absturz auf
const BEAT = 60000, GAP = 5000, STALE = 150000;
const POLL = 10000, LAZY = 30000, AWAKE = 5 * 60000; // nach 5 Minuten ohne Tippen seltener fragen, das schont das Gratis-Kontingent

export const amHandy = () => isIOS || isAndroid || matchMedia('(pointer: coarse)').matches;

// ---- Gastgeber: melden ----
let soll = null, ist = '', zuletzt = -Infinity, timer = null, laeuft = false, aus = false, pannen = 0;

// Kurzfassung des Raums aus dem Stand des Gastgebers, null = nicht öffentlich
export function eintrag(s) {
  if (!s || s.you !== s.host || !s.isOpen) return null;
  const spiel = s.game?.id ?? (s.chosen ? s.picked : '');
  return { code: s.code, host: text(s.players.find(p => p.id === s.host)?.name, 16) || 'Gast', n: Math.min(MAX_PLAYERS, s.players.length), game: spiel, busy: !!s.game };
}
// Nach jedem neuen Stand aufrufen; null = kein Raum mehr
export function raumMelden(s) {
  soll = eintrag(s);
  if (configured() && !aus) plan();
}
function plan() {
  if (laeuft) return;
  clearTimeout(timer);
  const neu = soll ? JSON.stringify(soll) : '', jetzt = Date.now();
  if (!soll) {
    // Auch Reste vom letzten Mal löschen, aber nicht den Raum aus einem zweiten Tab
    if (ist || (read(MARK) && jetzt - Number(read(MARK)) > STALE)) senden();
    return;
  }
  const warten = Math.max(0, zuletzt + (neu === ist ? BEAT : Math.min(BEAT, GAP * 2 ** pannen)) - jetzt);
  timer = setTimeout(senden, warten);
}
async function senden() {
  laeuft = true;
  const raum = soll, neu = raum ? JSON.stringify(raum) : '';
  zuletzt = Date.now();
  try {
    if (raum) { await putRoom(raum); write(MARK, String(Date.now())); } else { await deleteRoom(); write(MARK, ''); }
    ist = neu;
    pannen = 0;
  } catch (e) {
    console.info('Offene Räume', e.message);
    if (++pannen > 2 && e.status === 403) aus = true; // Regeln kennen die Räume (noch) nicht: nicht weiter anklopfen
    if (!raum) { ist = ''; write(MARK, '1'); } // beim nächsten Mal nachholen
  }
  laeuft = false;
  if (!aus && (soll || neu)) plan();
}
globalThis.addEventListener?.('pagehide', () => { if (ist) { dropRoom(); ist = ''; zuletzt = -Infinity; write(MARK, '1'); } });
globalThis.addEventListener?.('pageshow', e => { if (e.persisted && soll) plan(); });

// ---- Handy: Liste ----
// Alles aus der Datenbank hat jemand anderes geschrieben: prüfen, bevor es auf die Seite kommt
export function saeubern(liste) {
  const codes = new Set(), out = [];
  for (const r of [...liste].sort((a, b) => b.updated - a.updated)) { // nach einer Übergabe zählt der neuere Eintrag
    if (!/^[A-Z0-9]{5}$/.test(r.code) || codes.has(r.code)) continue;
    codes.add(r.code);
    out.push({
      code: r.code, host: text(r.host, 16) || 'Gast', n: Math.max(1, Math.min(MAX_PLAYERS, Math.floor(r.n) || 1)),
      game: GAMES.find(g => g.id === r.game) ?? null, busy: r.busy === true,
    });
  }
  // Erst wo man mitmachen kann, dann laufende, dann volle
  const rang = r => r.n >= MAX_PLAYERS ? 2 : r.busy ? 1 : 0;
  return out.sort((a, b) => rang(a) - rang(b) || b.n - a.n || a.code.localeCompare(b.code));
}
export function suchen(liste, wort) {
  const w = text(wort, 16).toLowerCase();
  return w ? liste.filter(r => [r.code, r.host, r.game?.name ?? ''].some(x => x.toLowerCase().includes(w))) : liste;
}

const karte = r => {
  const voll = r.n >= MAX_PLAYERS, zu = r.busy && !r.game?.open;
  return html`<li class="raum ${voll ? 'voll' : r.busy ? 'busy' : ''}"><div class="raum-kopf"><b>Raum ${r.code}</b><span class="raum-lage">${voll ? 'Voll' : r.busy ? 'Spielt gerade' : 'Offen'}</span></div>
    <div class="raum-info"><span>Host: <b>${r.host}</b></span><span>${r.game ? r.game.name : 'Sucht noch ein Spiel aus'}</span></div>
    <div class="raum-fuss"><div class="raum-zahl"><span>${r.n} / ${MAX_PLAYERS}<i class="sr"> Spieler</i></span><div class="raum-balken" aria-hidden="true"><i style="width:${Math.round(r.n / MAX_PLAYERS * 100)}%"></i></div></div>
      <button type="button" class="raum-rein" data-code="${r.code}" aria-label="Raum ${r.code} von ${r.host}: ${voll ? 'voll' : zu ? 'zuschauen' : 'beitreten'}" ${voll ? 'disabled' : ''}>${voll ? 'Voll' : zu ? 'Zuschauen' : 'Beitreten'}</button></div></li>`;
};
// Die Felder gehören per form="start" zum Formular der Startseite
export const raumBereich = () => html`<section class="raeume" aria-labelledby="raeume-h"><div class="raeume-kopf"><h2 id="raeume-h">Offene Räume</h2>
    <button type="button" class="raeume-neu" id="raeume-neu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.500-5.800M20 3v4.500h-4.500"/></svg>Aktualisieren</button></div>
  <div class="codebar"><input id="code" form="start" maxlength="16" placeholder="Raumcode oder suchen" aria-label="Raumcode eingeben oder Räume durchsuchen" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go"><button form="start" name="join">Beitreten</button></div>
  <ul class="raum-liste" id="raum-liste" aria-live="polite"></ul></section>`;

export function raumListe(el, beitreten) {
  const ul = $('#raum-liste', el), neu = $('#raeume-neu', el), feld = $('#code', el);
  let liste = null, fehler = false, bild = '', wecker = null, holt = false, wach = Date.now();
  const malen = () => {
    const da = liste && suchen(liste, feld.value);
    const raw = !liste ? fehler ? html`<li class="raum-leer"><p>Die Liste ist gerade nicht erreichbar. Mit dem Raumcode kommst du trotzdem rein.</p></li>` : html`<li class="raum-leer"><p>Räume werden gesucht …</p></li>`
      : da.length ? html`${da.map(karte)}`
      : liste.length ? html`<li class="raum-leer"><p>Kein offener Raum passt dazu. Ist es ein Raumcode, tippe auf „Beitreten“.</p></li>`
      : html`<li class="raum-leer"><p>Gerade keine offenen Räume – mach selbst einen auf!</p><button class="raum-rein" form="start" name="open">Raum öffnen</button></li>`;
    if (raw.s === bild) return; // sonst verschwände der Knopf unter dem Finger
    bild = raw.s;
    put(ul, raw);
  };
  const holen = async () => {
    clearTimeout(wecker);
    if (holt || !el.isConnected) return;
    if (document.hidden) { wecker = setTimeout(holen, 2000); return; }
    holt = true;
    neu.classList.add('dreht');
    const min = new Promise(r => setTimeout(r, 500));
    try { liste = saeubern(await getRooms(STALE)); fehler = false; } catch (e) { console.info('Offene Räume', e.message); liste = null; fehler = true; }
    malen();
    await min;
    holt = false;
    neu.classList.remove('dreht');
    if (el.isConnected) wecker = setTimeout(holen, fehler || Date.now() - wach > AWAKE ? LAZY : POLL);
  };
  neu.onclick = holen;
  feld.addEventListener('input', malen);
  el.addEventListener('pointerdown', () => { wach = Date.now(); });
  ul.onclick = e => { const c = e.target.closest('[data-code]'); if (c) beitreten(c.dataset.code); };
  malen();
  holen();
}
