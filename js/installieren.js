// „App installieren“: Android bekommt den Dialog des Browsers, iPhone und iPad eine kurze Anleitung, der PC nichts.
// In der fertigen App ist der Knopf überall weg.
import { html, put } from './util.js';

const alsApp = matchMedia('(display-mode: standalone)');
const isStandalone = () => alsApp.matches || navigator.standalone === true;
// Ein iPad gibt sich als Mac aus, hat aber einen Touchscreen
export const isIOS = (/iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isAndroid = !isIOS && /Android/i.test(navigator.userAgent);

let frage = null; // der Installationsdialog von Android, gilt für genau einen Klick
const kann = () => !isStandalone() && (isIOS || (isAndroid && !!frage));
const zeigen = () => document.querySelectorAll('[data-install]').forEach(b => { b.hidden = !kann(); });

export const installKnopf = (cls = '') => html`<button type="button" class="install ${cls}" data-install title="Kellerkinder als App auf den Startbildschirm legen" ${kann() ? '' : 'hidden'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10m0 0-4-4m4 4 4-4M5 19h14"/></svg><span>App installieren</span></button>`;

function anleitung() {
  if (document.querySelector('dialog.ios')) return;
  const d = document.createElement('dialog');
  d.className = 'sheet ios';
  d.setAttribute('aria-labelledby', 'ios-h');
  put(d, html`<img src="icon-180.png" alt="" width="76" height="76"><h2 id="ios-h">Kellerkinder als App</h2>
    <ol><li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m0 0L8 7m4-4 4 4M8 10.500H5.500V21h13V10.500H16"/></svg><p>Tippe unten auf das <b>Teilen</b>-Symbol (Quadrat mit Pfeil nach oben)</p></li>
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.500" y="3.500" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/></svg><p>Wähle <b>Zum Home-Bildschirm</b> → <b>Hinzufügen</b></p></li></ol>
    <p class="tipp">Kein Teilen-Symbol unten? Dann steckt es oben neben der Adresse oder hinter den drei Punkten. Aus Discord heraus: Seite erst in Safari öffnen.</p>
    <button type="button" class="btn big">Alles klar</button>`);
  d.querySelector('button').onclick = () => d.close();
  d.onclick = e => { if (e.target === d) d.close(); };
  d.onclose = () => d.remove();
  document.body.append(d);
  d.showModal();
}

export function appStarten(toast) {
  addEventListener('beforeinstallprompt', e => {
    if (!isAndroid) return; // am PC bleibt es beim Symbol in der Adresszeile
    e.preventDefault();
    frage = e;
    zeigen();
  });
  addEventListener('appinstalled', () => { frage = null; zeigen(); toast('Kellerkinder ist jetzt als App installiert.'); });
  alsApp.addEventListener?.('change', zeigen);
  document.addEventListener('click', async e => {
    if (!e.target.closest?.('[data-install]')) return;
    if (isIOS) return anleitung();
    if (!frage) return;
    const f = frage;
    frage = null;
    zeigen();
    try { await f.prompt(); } catch (err) { console.info('App installieren', err.message); }
  });
  // Ohne Service Worker läuft alles genauso, nur nicht als App
  navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).catch(e => console.info('Service Worker', e.message));
}
