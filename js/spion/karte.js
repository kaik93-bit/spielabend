/* Der Spion: Tipps auf der offenen Seite der Akte */
import { html } from '../util.js';

const DAUER = 700; // so lange gilt ein Tipp als neu (ms)
let deal = null, gesehen = new Map(); // Tipp -> wann zuerst gezeigt

// Alter in ms, solange der Tipp noch einblendet, sonst null. Ein Neuaufbau setzt die Animation fort.
function frisch(text) {
  const jetzt = Date.now();
  if (!gesehen.has(text)) gesehen.set(text, jetzt);
  const alter = jetzt - gesehen.get(text);
  return alter < DAUER ? alter : null;
}

// Keine b-, small-, span- oder em-Elemente: die stylt die Akte selbst.
export function tippKarte(v) {
  if (v.deal !== deal) { deal = v.deal; gesehen = new Map(); }
  const t = v.tipps;
  if (!t || (!t.list.length && !t.kann)) return '';
  const zu = t.kann ? Math.max(0, t.max - t.list.length) : 0;
  return html`<div class="spion-tipp">
    <ol class="spion-tipp-liste" aria-label="Deine Tipps">${t.list.map((text, i) => {
      const alter = frisch(text);
      return html`<li class="spion-tipp-zettel ${alter === null ? '' : 'spion-tipp-neu'}" style="${alter === null ? '' : `animation-delay:-${alter}ms`}"><i aria-hidden="true">${i + 1}</i><p>${text}</p></li>`;
    })}${Array.from({ length: zu }, (_, i) => html`<li class="spion-tipp-zu" aria-label="Tipp ${t.list.length + i + 1} ist noch geschwärzt"></li>`)}</ol>
    <div class="spion-tipp-fuss">
      ${t.kann && html`<button type="button" class="spion-tipp-knopf" data-k="tipp"><strong>Nächster Tipp</strong> kostet ${t.preis} Punkte</button>`}
      ${v.gewinn != null && html`<p class="spion-tipp-gewinn">Entkommen oder Auflösen bringt gerade ${v.gewinn} Punkte</p>`}</div></div>`;
}
