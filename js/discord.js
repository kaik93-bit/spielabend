// „In Discord teilen“: schickt eine Einladung als Karte in unseren Discord-Kanal.
// Achtung: Die Adresse steht offen in der Seite, jeder kann sie lesen und damit in den Kanal schreiben.
// Bei Ärger in Discord den Webhook löschen, einen neuen anlegen und die Adresse hier austauschen.
import { html, put } from './util.js';
import { sound } from './sauger/ton.js';

const HOOK = 'https://discord.com/api/webhooks/1588650505201123379/AHkjyeV6bW3dSvaVCtlVQS3GzhNrSj1zqjuKU3h3dTZHs_dUeywCGENv8T4QU15o_2Up';
const SITE = 'https://kaik93-bit.github.io/spielabend/';
const ORANGE = 0xFF6B00, GREEN = 0x00E676;
export const REST = 15000;          // so lange Pause zwischen zwei Einladungen
const SHOW = 1800, PATIENCE = 6000; // Rückmeldung am Knopf, längstes Warten auf Discord
const KEY = 'kellerkinder-geteilt';

// Beim Testen auf dem eigenen PC trotzdem die öffentliche Adresse, mit localhost könnte niemand etwas anfangen
export const roomUrl = (code, at = location) =>
  (/^(localhost|127\.|\[::1\])/.test(at.hostname) ? SITE : at.origin + at.pathname) + '#' + code;

// Namen sind frei wählbar: Zeichen entschärfen, aus denen Discord Fettschrift, Links oder Erwähnungen macht
const plain = s => String(s).replace(/[\\*_~`|>#[\]()<@:]/g, '\\$&');

// Ohne game: Der Gastgeber sucht noch aus, dann lädt die Karte nur in den Raum ein
export function message({ player, game, code, url, count, max, mode, live }, now = new Date()) {
  const name = plain(player);
  return {
    username: 'Kellerkinder Lobby',
    content: url, // nur der Link: „Text kopieren“ am Handy nimmt diese Zeile, nicht die Karte
    allowed_mentions: { parse: [] }, // niemand wird angepingt, egal wie jemand heißt
    embeds: [{
      color: live ? GREEN : ORANGE,
      author: { name: `👤 ${player} lädt euch ein!` },
      title: game ? `🎮 ${game} – Runde offen!` : '🎮 Kellerkinder – Raum offen!',
      description: `**${name}** hat ${game ? `eine neue Runde **${game}** gestartet` : 'einen Raum aufgemacht, das Spiel wird gerade ausgesucht'}! Springt rein, bevor es losgeht.\n\n**[➜ Jetzt direkt beitreten](${url})**`,
      fields: [
        { name: '🏠 Raum-Code', value: `\`${code}\``, inline: true },
        { name: '👥 Spieler', value: `**${count} / ${max}**`, inline: true },
        game ? { name: '⚙️ Modus', value: mode || 'Standard', inline: true } : { name: '🎲 Spiel', value: 'Noch offen', inline: true },
      ],
      footer: { text: 'Kellerkinder Gaming • Live-Lobby' },
      timestamp: now.toISOString(),
    }],
  };
}

async function send(info) {
  const r = await fetch(HOOK, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(message(info)), signal: AbortSignal.timeout(PATIENCE),
  });
  if (!r.ok) throw new Error('Discord antwortet mit ' + r.status);
}

const LOGO = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.317 4.370a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.211.375-.445.865-.608 1.250a18.270 18.270 0 0 0-5.487 0 12.640 12.640 0 0 0-.618-1.250.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.370a.070.070 0 0 0-.032.028C.533 9.046-.319 13.580.099 18.058a.082.082 0 0 0 .031.056 19.900 19.900 0 0 0 5.993 3.029.078.078 0 0 0 .084-.028 14.090 14.090 0 0 0 1.226-1.994.076.076 0 0 0-.042-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.011c3.928 1.793 8.180 1.793 12.061 0a.074.074 0 0 1 .079.010c.120.099.246.198.373.292a.077.077 0 0 1-.007.128 12.299 12.299 0 0 1-1.873.891.077.077 0 0 0-.041.107c.360.698.772 1.363 1.225 1.993a.076.076 0 0 0 .084.029 19.839 19.839 0 0 0 6.002-3.029.077.077 0 0 0 .031-.055c.500-5.177-.838-9.674-3.549-13.660a.061.061 0 0 0-.031-.029ZM8.020 15.331c-1.183 0-2.157-1.086-2.157-2.419s.956-2.419 2.157-2.419c1.211 0 2.176 1.095 2.157 2.419 0 1.333-.956 2.419-2.157 2.419Zm7.975 0c-1.183 0-2.157-1.086-2.157-2.419s.955-2.419 2.157-2.419c1.211 0 2.176 1.095 2.157 2.419 0 1.333-.946 2.419-2.157 2.419Z"/></svg>`;

// info() liefert den Stand im Moment des Klicks. Die Pause übersteht auch ein Neuladen.
export function shareButton(b, info, toast) {
  let busy = false, shown = 0;
  const last = () => { try { return +localStorage.getItem(KEY) || 0; } catch { return b.last ?? 0; } };
  const left = () => { const t = last() + REST - Date.now(); return t > 0 && t <= REST ? t : 0; };
  // kurz: was am Handy neben oder statt dem Symbol steht
  const draw = (state, long, short = '') => {
    if (b.dataset.state === state && b.long === long) return;
    b.dataset.state = state;
    b.long = long;
    b.setAttribute('aria-disabled', String(state !== 'idle'));
    b.setAttribute('aria-label', state === 'idle' || state === 'rest' ? 'In Discord teilen' : long);
    put(b, html`${LOGO}<span class="lang">${long}</span><span class="kurz">${short}</span>`);
  };
  const tick = () => {
    if (!b.isConnected) return clearInterval(timer);
    if (busy || Date.now() < shown) return;
    const s = Math.ceil(left() / 1000);
    if (s) draw('rest', `${s}s...`, `${s}s`); else draw('idle', 'In Discord teilen');
  };
  const timer = setInterval(tick, 200);
  b.onclick = async () => {
    if (busy || Date.now() < shown || left()) return;
    busy = true;
    draw('busy', 'Sende...', '…');
    const data = info();
    let ok = true;
    try { await send(data); } catch (e) { ok = false; console.info('Teilen in Discord', e.message); }
    b.last = Date.now();
    try { localStorage.setItem(KEY, b.last); } catch { /* privates Fenster */ }
    if (ok) {
      sound.send();
      draw('sent', 'Gesendet! ✓', '✓');
      toast('Einladung ist in eurem Discord-Kanal.');
    } else {
      try {
        await navigator.clipboard.writeText(`${data.player} lädt euch zu ${data.game ?? 'den Kellerkindern'} ein! Raum ${data.code}: ${data.url}`);
        draw('copied', 'Link kopiert!', '✓');
        toast('Discord war nicht erreichbar. Die Einladung ist kopiert, füg sie im Chat ein.');
      } catch {
        draw('failed', 'Ging nicht', '!');
        toast('Discord war nicht erreichbar. Link: ' + data.url);
      }
    }
    shown = Date.now() + SHOW;
    busy = false;
  };
  tick();
}
