// „App installieren“: Android (Chrome, Samsung Internet) meldet, dass es geht, dann zeigen sich alle Knöpfe mit data-install.
import { html } from './util.js';

const alsApp = matchMedia('(display-mode: standalone)');
let frage = null; // der Installationsdialog des Browsers, gilt für genau einen Klick
const kann = () => !!frage && !alsApp.matches;
const zeigen = () => document.querySelectorAll('[data-install]').forEach(b => { b.hidden = !kann(); });

export const installKnopf = (cls = '') => html`<button type="button" class="install ${cls}" data-install title="Kellerkinder als App auf den Startbildschirm legen" ${kann() ? '' : 'hidden'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10m0 0-4-4m4 4 4-4M5 19h14"/></svg><span>App installieren</span></button>`;

export function appStarten(toast) {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); frage = e; zeigen(); });
  addEventListener('appinstalled', () => { frage = null; zeigen(); toast('Kellerkinder ist jetzt als App installiert.'); });
  alsApp.addEventListener('change', zeigen);
  document.addEventListener('click', async e => {
    if (!e.target.closest?.('[data-install]') || !frage) return;
    const f = frage;
    frage = null;
    zeigen();
    try { await f.prompt(); } catch (err) { console.info('App installieren', err.message); }
  });
  // Ohne Service Worker läuft alles genauso, nur nicht als App
  navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).catch(e => console.info('Service Worker', e.message));
}
