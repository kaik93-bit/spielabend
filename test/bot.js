// Testhilfe: in jedem Tab in der Konsole import('/test/bot.js') ausführen, dann spielt der Tab von selbst.
// Das Wort des Malers wandert über localStorage zu den anderen Tabs.
window.botErrors = [];
addEventListener('error', e => botErrors.push(e.message));
addEventListener('unhandledrejection', e => botErrors.push(String(e.reason)));
window.botSeen = {};
const q = s => document.querySelector(s), seen = k => { botSeen[k] = (botSeen[k] || 0) + 1; };
const say = (input, form, v) => { q(input).value = v; q(form).requestSubmit(); };
window.bot = setInterval(() => {
  const t = document.title;
  if (q('.podium')) seen('podium ' + q('.end').innerText.replace(/\s+/g, ' '));
  if (t.startsWith('Montags')) {
    if (q('.center [data-i]')) { q('.center [data-i]').click(); seen('gewählt'); }
    else if (q('#tools') && q('.word b')) localStorage.setItem('bot-word', q('.word b').textContent);
    else if (q('#guess') && !q('#guess').disabled && Math.random() < .3) { say('#guess', '#gf', localStorage.getItem('bot-word')); seen('geraten'); }
  }
  if (t.startsWith('Stadt')) {
    const inputs = [...document.querySelectorAll('#sf input')];
    if (inputs.length) {
      const L = q('.letter').textContent;
      inputs.forEach((i, n) => { if (!i.value) { i.value = L + (n % 2 ? 'gleich' : 'x' + Math.floor(Math.random() * 99)); i.dispatchEvent(new Event('input', { bubbles: true })); } });
      if (!q('#stop').disabled) { q('#stop').click(); seen('stopp'); }
    } else if (q('#ready') && !q('#ready').disabled) { seen(q('.cats section').innerText.replace(/\s+/g, ' ')); q('.veto')?.click(); q('#ready').click(); }
  }
  if (t.startsWith('Der Spion')) {
    if (q('.secret')) seen(q('.secret').innerText.replace(/\s+/g, ' '));
    if (q('#hf')) say('#hint', '#hf', 'Hinweis' + Math.floor(Math.random() * 99));
    if (q('#wf')) say('#wg', '#wf', 'Pizza');
    const v = document.querySelectorAll('[data-p][aria-pressed=false]');
    if (v.length && !q('[data-p][aria-pressed=true]')) v[Math.floor(Math.random() * v.length)].click();
  }
  if (t.startsWith('Blitz')) { const o = document.querySelectorAll('.opt:not(:disabled)'); if (o.length === 4) { o[Math.floor(Math.random() * 4)].click(); seen('quiz'); } if (q('#qs')) seen(q('#qs').textContent.slice(0, 8)); }
}, 500);
