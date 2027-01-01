// Einladung an Discord: Aufbau der Nachricht, Adresse, Namen mit Sonderzeichen. Schickt nichts ab.
const { message, roomUrl } = await import('../js/discord.js');
let n = 0;
const ok = (c, msg) => { n++; if (!c) { console.error('FEHLER:', msg); process.exitCode = 1; } };
const base = { player: 'Deazy', game: 'Der Spion', code: 'ABCDE', url: 'https://x.de/#ABCDE', count: 3, max: 12, mode: '', live: false };
const m = message(base, new Date(0)), e = m.embeds[0];
ok(m.username === 'Kellerkinder Lobby' && m.embeds.length === 1, 'Absender');
ok(e.color === 0xFF6B00 && message({ ...base, live: true }).embeds[0].color === 0x00E676, 'Farben');
ok(e.author.name === '👤 Deazy lädt euch ein!' && e.title === '🎮 Der Spion – Runde offen!', 'Überschriften');
ok(e.description === '**Deazy** hat eine neue Runde **Der Spion** gestartet! Springt rein, bevor es losgeht.\n\n**[➜ Jetzt direkt beitreten](https://x.de/#ABCDE)**', 'Text');
ok(e.fields.map(f => f.value).join() === '`ABCDE`,**3 / 12**,Standard' && e.fields.every(f => f.inline), 'Felder');
ok(message({ ...base, mode: 'Endlos' }).embeds[0].fields[2].value === 'Endlos', 'Modus');
ok(e.footer.text === 'Kellerkinder Gaming • Live-Lobby' && e.timestamp === '1970-01-01T00:00:00.000Z', 'Fußzeile');
const evil = message({ ...base, player: '[x](http://a)' }).embeds[0].description;
ok(!evil.includes('[x](') && m.allowed_mentions.parse.length === 0, 'Name kann weder Link noch Erwähnung sein');
ok(roomUrl('ABCDE', new URL('http://localhost:8123/')) === 'https://kaik93-bit.github.io/spielabend/#ABCDE', 'localhost');
ok(roomUrl('ABCDE', new URL('https://kaik93-bit.github.io/spielabend/')) === 'https://kaik93-bit.github.io/spielabend/#ABCDE', 'online');
console.log(process.exitCode ? 'Discord: Fehler' : `Discord: ${n} Prüfungen bestanden`);
