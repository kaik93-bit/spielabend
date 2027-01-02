// Kleiner Helfer, damit Android die Seite als App installieren kann. Er speichert nichts:
// Eigene Dateien kommen immer frisch (der Browser fragt nach, ob sich etwas geändert hat), alles Fremde bleibt unberührt.
const OFFLINE = `<!DOCTYPE html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Kellerkinder</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:12px;text-align:center;padding:24px;background:#0b0d10;color:#f2f8f7;font:18px/1.5 system-ui,sans-serif}button{min-height:52px;border:0;border-radius:99px;background:#ff6b00;color:#1d1008;font:700 18px system-ui}</style>
<h1>Kein Internet</h1><p>Die Kellerkinder brauchen eine Verbindung.</p><button onclick="location.reload()">Nochmal versuchen</button></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return; // Rangliste, Discord, Spielverbindungen: direkt ins Netz
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).catch(() => new Response(OFFLINE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
  } else if (r.cache === 'default') {
    e.respondWith(fetch(r, { cache: 'no-cache' }));
  }
});
