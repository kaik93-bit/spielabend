// Auswahlfenster für die eigene Figur. Jede Änderung gilt sofort, „Fertig“ schließt nur.
import { html, put, $, text } from './util.js';
import { PARTS, figure, randomFig, cleanFig } from './figur.js';

// name: nur auf der Startseite änderbar (onName fehlt im Raum). crown: { may, on } im Raum, sonst null.
export function openFigur({ fig, name, crown = null, onFig, onName, onCrown, onReset, onClose }) {
  fig = cleanFig(fig);
  let part = PARTS[0], timer = null;
  const d = document.createElement('dialog');
  d.className = 'sheet maker';
  d.setAttribute('aria-labelledby', 'mk-title');
  put(d, html`<div class="maker-in">
    <div class="maker-look"><div class="maker-fig" id="mk-fig"></div>
      <div class="maker-acts"><button type="button" class="btn quiet" id="mk-dice">Zufall</button>
        <button type="button" class="btn quiet" id="mk-crown" hidden></button></div></div>
    <div class="maker-pick"><h2 id="mk-title">Deine Figur</h2>
      ${onName && html`<label for="mk-name">Name<input id="mk-name" maxlength="16" autocomplete="nickname" value="${name}"></label>`}
      <div class="tabs" role="group" aria-label="Was möchtest du ändern?">${PARTS.map(p => html`<button type="button" data-part="${p.key}">${p.label}</button>`)}</div>
      <fieldset class="thumbs" id="mk-thumbs"></fieldset></div>
    <div class="maker-foot"><button type="button" class="btn big" id="mk-ok">Fertig</button>
      ${onReset && html`<div class="maker-data"><p id="mk-info" role="status">Beim Löschen verschwinden Name, Figur und Spielstände aus diesem Browser und dein Eintrag aus der Online-Rangliste. Kopien bei Mitspielern bleiben.</p>
        <button type="button" class="textbtn" id="mk-reset">Alles auf diesem Gerät löschen</button></div>`}</div></div>`);
  document.body.append(d);

  const paint = () => {
    put($('#mk-fig', d), figure(fig, { crown: !!crown?.on }));
    d.querySelectorAll('.thumb').forEach((l, i) => {
      put($('span', l), figure({ ...fig, [part.key]: i }));
      $('input', l).checked = fig[part.key] === i;
    });
  };
  const showPart = p => {
    part = p;
    d.querySelectorAll('[data-part]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.part === p.key)));
    const box = $('#mk-thumbs', d);
    box.className = 'thumbs part-' + p.key;
    put(box, html`<legend class="sr">${p.label}</legend>${p.names.map((n, i) => html`<label class="thumb"><input type="radio" name="mk-part" value="${i}"><span></span>${n}</label>`)}`);
    box.scrollTop = 0;
    paint();
  };
  const showCrown = () => {
    const b = $('#mk-crown', d);
    b.hidden = !crown?.may;
    b.textContent = crown?.on ? 'Krone absetzen' : 'Krone aufsetzen';
  };
  // Nicht jeden Zwischenschritt an alle schicken
  const tell = () => { clearTimeout(timer); timer = null; onFig(fig); };
  const changed = () => { paint(); clearTimeout(timer); timer = setTimeout(tell, 250); };

  $('#mk-thumbs', d).onchange = e => { fig = cleanFig({ ...fig, [part.key]: +e.target.value }); changed(); };
  $('#mk-dice', d).onclick = () => { fig = randomFig(); changed(); };
  $('#mk-crown', d).onclick = () => onCrown(!crown.on);
  $('#mk-ok', d).onclick = () => {
    const f = $('#mk-name', d);
    if (f && !text(f.value, 16)) return f.focus();
    d.close();
  };
  $('.tabs', d).onclick = e => { const b = e.target.closest('[data-part]'); if (b) showPart(PARTS.find(p => p.key === b.dataset.part)); };
  const reset = $('#mk-reset', d);
  let gone = false;
  if (reset) reset.onclick = async () => {
    const label = t => { reset.textContent = t; };
    if (!reset.dataset.sure) {
      reset.dataset.sure = 1;
      label('Wirklich alles löschen? Noch einmal klicken');
      setTimeout(() => { if (!reset.disabled) { delete reset.dataset.sure; label('Alles auf diesem Gerät löschen'); } }, 4000);
      return;
    }
    gone = reset.disabled = true; // ab jetzt nichts mehr speichern
    clearTimeout(timer);
    label('Wird gelöscht');
    if (await onReset()) return; // die Seite lädt neu
    gone = reset.disabled = false;
    delete reset.dataset.sure;
    label('Noch einmal versuchen');
    $('#mk-info', d).textContent = 'Dein Eintrag in der Online-Rangliste ließ sich nicht löschen. Prüfe deine Internetverbindung. Name und Figur bleiben bis dahin gespeichert.';
  };
  d.onclick = e => { if (e.target === d) d.close(); };
  d.onclose = () => {
    if (!gone) {
      if (timer) tell();
      const n = onName && text($('#mk-name', d).value, 16);
      if (n && n !== name) onName(n);
    }
    clearTimeout(timer);
    d.remove();
    onClose?.(gone);
  };
  showPart(part);
  showCrown();
  d.showModal();
  $('.tabs button', d).focus();
  return {
    close: () => d.close(),
    crown(next) { if (next.may !== crown?.may || next.on !== crown?.on) { crown = next; showCrown(); paint(); } },
  };
}
