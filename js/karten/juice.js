// Keller-Karten: Game-Juice. Fliegende Karten, Ausrufe, Wackeln, Konfetti. Alles liegt in einer eigenen Ebene und verschwindet mit 'ende'.
// An fremden Elementen nur Klassen karten-fx-* und eigene Animationen, nur transform/translate/opacity.
import { karte, ruecken } from './karte.js';

let library = null; // canvas-confetti, erst beim ersten Bedarf
const loadConfetti = () => library ??= import('canvas-confetti').then(m => m.default, () => null);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const HOECHSTENS = 8; // Flieger je Zug an einen Sitz
const S = v => CSS.escape(String(v));

export function createJuice(el, stand) {
  let alive = true, layer = null, rufe = null, fire = null;
  const motions = new Set(), dinge = new Set(), frames = new Set(), weg = new Map(); // weg: Auswahl -> Anzahl laufender Flüge dorthin
  let alte = new Map(); // wo meine Karten vor dem Update lagen

  const wurzel = () => el.querySelector('.karten');
  const q = sel => el.querySelector(sel);
  const ruhig = () => calm() || document.hidden;
  const spaeter = fn => {
    const id = requestAnimationFrame(() => { frames.delete(id); if (alive) fn(); });
    frames.add(id);
  };
  function ebene() {
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'karten-fx-ebene';
      layer.setAttribute('aria-hidden', 'true');
      document.body.append(layer);
    }
    return layer;
  }
  function ding(klasse, inhalt = '', eltern = ebene()) {
    const d = document.createElement('div');
    d.className = klasse;
    d.innerHTML = inhalt;
    eltern.append(d);
    dinge.add(d);
    return d;
  }
  const fort = d => { d.remove(); dinge.delete(d); };
  function move(node, keys, options, fertig) {
    if (!node?.animate) { fertig?.(); return; }
    const a = node.animate(keys, options);
    motions.add(a);
    a.onfinish = () => { motions.delete(a); fertig?.(); };
    if (stand.view.paused) a.pause();
  }

  // ---- Ziel ausblenden, solange die Karte noch fliegt ----
  const setze = (sel, an) => { for (const n of el.querySelectorAll(sel)) n.classList.toggle('karten-fx-weg', an); };
  function verstecke(sel) { weg.set(sel, (weg.get(sel) ?? 0) + 1); setze(sel, true); }
  function zeige(sel) {
    const n = (weg.get(sel) ?? 1) - 1;
    if (n > 0) weg.set(sel, n); else { weg.delete(sel); setze(sel, false); }
  }

  // ---- Orte ----
  function winkel(node) {
    let a = 0;
    for (let n = node; n && n !== el; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.transform !== 'none') { const m = new DOMMatrixReadOnly(s.transform); a += Math.atan2(m.b, m.a) * 180 / Math.PI; }
      if (s.rotate !== 'none') a += parseFloat(s.rotate) || 0;
    }
    return a;
  }
  // Mitte, Breite und Drehung einer Karte
  function lage(node) {
    if (!node) return null;
    const r = node.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: node.offsetWidth || r.width, a: winkel(node) };
  }
  const handKarte = k => `.karten-hand [data-karte="${S(k)}"]`;
  const kartenLage = node => lage(node?.querySelector('.karten-k') ?? node);
  function sitz(id) { // kleine Karte mitten im Fächer des Sitzes
    const s = q(`[data-sitz="${S(id)}"]`);
    if (!s) return null;
    const ich = s.classList.contains('karten-ich'), ziel = ich ? q('.karten-hand') : s.querySelector('.karten-faecher') ?? s;
    const r = (ziel?.getClientRects().length ? ziel : s).getBoundingClientRect();
    if (!r.width && !r.height) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: ich ? 44 : Math.max(20, Math.min(36, r.height * 5 / 7)), a: 0 };
  }
  const stapel = () => lage(q('[data-ort="stapel"] .karten-k') ?? q('[data-ort="stapel"]'));
  const ablage = () => lage(q('[data-ort="ablage"] [data-ablage]:last-of-type .karten-k') ?? q('[data-ort="ablage"]'));

  // ---- Fliegen ----
  // vorn: Karte, die am Ziel zu sehen ist. hinten: ist sie gesetzt, dreht sich die Karte unterwegs um
  function fliege({ von, nach, vorn, hinten, ms = 320, delay = 0, drehung = 0, fertig }) {
    if (!von || !nach) return fertig?.();
    const w = Math.max(von.w, nach.w), h = w * 1.4;
    const f = ding('karten-fx-flug', hinten ? `<div class="karten-fx-wende"><div>${vorn}</div><div>${hinten}</div></div>` : vorn);
    f.style.width = `${w}px`;
    const t = (x, y, b, a) => `translate(${x - w / 2}px,${y - h / 2}px) rotate(${a}deg) scale(${b / w})`;
    const hoch = Math.min(70, Math.hypot(nach.x - von.x, nach.y - von.y) * 0.16);
    const o = { duration: ms, delay, easing: 'cubic-bezier(.35,.1,.3,1)' };
    move(f, [
      { transform: t(von.x, von.y, von.w, von.a), opacity: 1 },
      { transform: t((von.x + nach.x) / 2, (von.y + nach.y) / 2 - hoch, (von.w + nach.w) * 0.55, (von.a + nach.a) / 2 + drehung), opacity: 1, offset: 0.5 },
      { transform: t(nach.x, nach.y, nach.w, nach.a), opacity: 1 },
    ], o, () => { fort(f); fertig?.(); });
    if (!hinten) return;
    const [vorne, rueck] = f.firstChild.children, wende = { duration: ms, delay, fill: 'both' };
    move(f.firstChild, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.04)', offset: 0.45 }, { transform: 'scaleX(1)', offset: 0.9 }, { transform: 'scaleX(1)' }], wende);
    move(rueck, [{ opacity: 1 }, { opacity: 1, offset: 0.45 }, { opacity: 0, offset: 0.451 }, { opacity: 0 }], wende);
    move(vorne, [{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1, offset: 0.451 }, { opacity: 1 }], wende);
  }
  const rueckseite = () => ruecken(stand.view.ruecken).s;

  // Aufschlag-Ring an einem Ort
  function welle(ort, farbe, mal = 1, delay = 0) {
    if (!ort || ruhig()) return;
    const w = ding('karten-fx-welle'), d = ort.w * 1.5;
    Object.assign(w.style, { left: `${ort.x - d / 2}px`, top: `${ort.y - d / 2}px`, width: `${d}px`, height: `${d}px`, color: farbe });
    move(w, [{ transform: 'scale(.5)', opacity: 0.9 }, { transform: `scale(${1.5 * mal})`, opacity: 0 }], { duration: 420, delay, easing: 'ease-out' }, () => fort(w));
  }

  // ---- Ausrufe, oben in der Mitte gestapelt ----
  function ruf(klasse, titel, unter = '') {
    const m = q('.karten-mitte') ?? wurzel();
    if (!m || document.hidden) return;
    const r = m.getBoundingClientRect();
    if (!rufe?.isConnected) rufe = ding('karten-fx-rufe');
    Object.assign(rufe.style, { left: `${r.left + r.width / 2}px`, top: `${Math.max(4, r.top + 2)}px` });
    for (const alt of rufe.querySelectorAll(`.karten-fx-${klasse}`)) fort(alt); // nie zweimal dieselbe Sorte übereinander
    while (rufe.children.length > 2) fort(rufe.firstChild);
    const p = ding(`karten-fx-ruf karten-fx-${klasse}`, '<b></b><small></small>', rufe);
    p.firstChild.textContent = titel;
    p.lastChild.textContent = unter;
    const keys = calm()
      ? [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
      : [{ opacity: 0, transform: 'scale(.5) translateY(10px)' }, { opacity: 1, transform: 'scale(1.12)', offset: 0.1 }, { opacity: 1, transform: 'scale(1)', offset: 0.18 },
        { opacity: 1, transform: 'scale(1)', offset: 0.84 }, { opacity: 0, transform: 'translateY(-14px)' }];
    move(p, keys, { duration: 1500, fill: 'forwards' }, () => fort(p));
  }
  const person = id => stand.view.people.find(p => p.id === id);
  const name = id => { const p = person(id); return !p ? '' : p.me ? 'Du' : p.name; };

  // Kleines Zeichen direkt am Sitz, z. B. „+4“
  function marke(id, text, klasse, delay = 0, tiefer = 0) {
    const s = q(`[data-sitz="${S(id)}"]`);
    if (!s || document.hidden) return;
    const r = (s.classList.contains('karten-ich') ? q('.karten-hand') ?? s : s).getBoundingClientRect();
    const m = ding(`karten-fx-marke karten-fx-${klasse}`);
    m.textContent = text;
    const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = `${Math.max(2, Math.min(innerWidth - w - 2, r.left + r.width / 2 - w / 2))}px`;
    m.style.top = `${Math.max(2, Math.min(innerHeight - h - 2, r.top + r.height / 2 - h / 2 + tiefer * h))}px`;
    const keys = calm() ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
      : [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.2)', offset: 0.15 }, { opacity: 1, transform: 'scale(1)', offset: 0.28 },
        { opacity: 1, offset: 0.8 }, { opacity: 0, transform: 'translateY(-12px)' }];
    move(m, keys, { duration: 1200, delay, fill: 'both' }, () => fort(m));
  }

  // Wackeln und roter Schein, je höher die Strafe, desto mehr. Weich ein und aus, nie als Blitz
  function wucht(n) {
    const m = q('.karten-mitte');
    if (!m || ruhig() || n < 4) return;
    const px = Math.min(4 + n * 0.7, innerWidth < 600 ? 7 : 13);
    move(m, [0, -1, 0.9, -0.7, 0.5, -0.3, 0.15, 0].map((k, i) => ({ translate: `${k * px}px ${i % 2 ? px * 0.2 : 0}px` })), { duration: 340 + Math.min(n, 12) * 15 });
    for (const alt of layer?.querySelectorAll('.karten-fx-schein') ?? []) fort(alt);
    const r = m.getBoundingClientRect(), g = ding('karten-fx-schein');
    Object.assign(g.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    const stark = Math.min(0.85, 0.3 + n * 0.05);
    move(g, [{ opacity: 0 }, { opacity: stark, offset: 0.3 }, { opacity: 0 }], { duration: 900, easing: 'ease-in-out' }, () => fort(g));
  }

  // ---- Geschehen ----
  function legen({ id, k, f, me }) {
    if (ruhig()) return;
    const sel = `[data-ablage="${S(k)}"]`, node = q(sel), nach = node ? kartenLage(node) : ablage();
    const von = (me && alte.get(k)) || sitz(id);
    if (!von || !nach) return;
    verstecke(sel);
    fliege({
      von, nach, vorn: karte(k, { farbe: f }).s, hinten: me ? null : rueckseite(), ms: 320, drehung: me ? 8 : -10,
      fertig: () => { zeige(sel); welle(nach, `var(--karten-${stand.view.farbe})`); },
    });
  }
  function ziehen({ id, z, grund, karten, me }) {
    if (z >= 2) marke(id, `+${z}`, 'plus', 150);
    if (grund === 'strafe') wucht(z);
    if (ruhig()) return;
    const von = stapel(), n = Math.min(z, HOECHSTENS), ms = 300, abstand = n > 1 ? Math.min(80, 420 / n) : 0;
    for (let i = 0; i < n; i++) {
      const k = karten[i];
      if (me && k !== undefined) {
        const sel = handKarte(k), nach = kartenLage(q(sel));
        if (!nach) continue;
        verstecke(sel);
        fliege({ von, nach, vorn: karte(k).s, hinten: rueckseite(), ms: 380, delay: i * abstand, fertig: () => zeige(sel) });
      } else fliege({ von, nach: sitz(id), vorn: rueckseite(), ms, delay: i * abstand, drehung: 14 - (i % 3) * 14 });
    }
  }
  // Eine Hand als kleiner Fächer
  const faecher = () => `<div class="karten-fx-faecher">${rueckseite().repeat(3)}</div>`;
  function wandern(von, nach, delay, fertig) {
    if (!von || !nach) return fertig?.();
    fliege({ von: { ...von, w: 38, a: 0 }, nach: { ...nach, w: 38, a: 0 }, vorn: faecher(), ms: 420, delay, drehung: 25, fertig });
  }
  function tauschen(paare) {
    if (ruhig()) return;
    const orte = paare.map(([a, b]) => [sitz(a), sitz(b), a, b]);
    const ich = stand.view.people.find(p => p.me)?.id;
    for (const [von, nach, a, b] of orte) {
      let fertig;
      if (b === ich) { verstecke('.karten-hand'); fertig = () => zeige('.karten-hand'); }
      wandern(von, nach, 0, fertig);
    }
  }
  function mischen() {
    ruf('info', 'Neu gemischt');
    if (ruhig()) return;
    const von = ablage(), nach = stapel();
    for (let i = 0; i < 5; i++) fliege({ von, nach, vorn: rueckseite(), ms: 340, delay: i * 60, drehung: i % 2 ? 30 : -30 });
  }
  // Geben: reihum in drei Durchgängen, bei vielen Sitzen entsprechend dichter
  function geben() {
    if (ruhig()) return;
    const v = stand.view, start = v.people, DURCH = 3, liste = [], offen = new Map();
    const oben = v.ablage.at(-1);
    for (let d = 0; d < DURCH; d++) for (const p of start) {
      if (!p.me) liste.push({ p, sel: `[data-sitz="${S(p.id)}"] .karten-faecher` });
      else for (let j = Math.ceil(v.hand.length * d / DURCH); j < Math.ceil(v.hand.length * (d + 1) / DURCH); j++) liste.push({ p, k: v.hand[j], sel: handKarte(v.hand[j]) });
    }
    for (const e of liste) { verstecke(e.sel); offen.set(e.sel, (offen.get(e.sel) ?? 0) + 1); }
    const erste = oben && `[data-ablage="${S(oben.k)}"]`;
    if (erste) verstecke(erste);
    spaeter(() => {
      const von = stapel(), abstand = Math.min(90, 1150 / Math.max(1, liste.length));
      liste.forEach(({ p, k, sel }, i) => {
        const nach = k === undefined ? sitz(p.id) : kartenLage(q(sel));
        // Der Fächer eines Sitzes erscheint erst mit seiner letzten Karte
        const fertig = () => { offen.set(sel, offen.get(sel) - 1); if (!offen.get(sel)) for (let n = weg.get(sel) ?? 0; n > 0; n--) zeige(sel); };
        fliege({ von, nach, vorn: k === undefined ? rueckseite() : karte(k).s, hinten: k === undefined ? null : rueckseite(), ms: 300, delay: i * abstand, fertig });
      });
      if (!erste) return;
      const nach = kartenLage(q(erste));
      fliege({ von, nach, vorn: karte(oben.k, { farbe: oben.f }).s, hinten: rueckseite(), ms: 380, delay: liste.length * abstand + 100, fertig: () => zeige(erste) });
    });
  }

  // ---- Konfetti ----
  async function konfetti(ich) {
    const lib = await loadConfetti();
    if (!lib || !alive || ruhig() || stand.view.phase !== 'ende') return;
    if (!layer?.querySelector('canvas')) {
      const canvas = document.createElement('canvas');
      canvas.className = 'karten-fx-konfetti';
      ebene().append(canvas);
      fire = lib.create(canvas, { useWorker: false, resize: false });
    }
    const canvas = layer.querySelector('canvas'), box = (wurzel() ?? el).getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return;
    Object.assign(canvas.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    canvas.width = Math.round(box.width);
    canvas.height = Math.round(box.height);
    const colors = ['#ff4d68', '#ffce2e', '#35d97f', '#3f9dff', '#ff7a47'];
    const burst = o => fire({ colors, ticks: 160, gravity: 1.1, disableForReducedMotion: true, ...o });
    burst({ particleCount: ich ? 110 : 60, spread: 90, startVelocity: 32, origin: { x: 0.5, y: 0.55 } });
    burst({ particleCount: ich ? 45 : 20, angle: 60, spread: 60, startVelocity: 40, origin: { x: 0, y: 0.85 } });
    burst({ particleCount: ich ? 45 : 20, angle: 120, spread: 60, startVelocity: 40, origin: { x: 1, y: 0.85 } });
  }

  // Alles Laufende sofort beenden (Tab versteckt, Runde vorbei)
  function raeumen() {
    for (const id of frames) cancelAnimationFrame(id);
    for (const a of motions) { a.onfinish = null; a.cancel(); }
    for (const d of dinge) d.remove();
    for (const sel of weg.keys()) setze(sel, false);
    frames.clear(); motions.clear(); dinge.clear(); weg.clear();
    fire?.reset();
    rufe = null;
  }
  const versteckt = () => { if (document.hidden) raeumen(); };
  document.addEventListener('visibilitychange', versteckt);

  // ---- Ereignisse ----
  stand.on('vor', () => {
    alte = new Map([...el.querySelectorAll('.karten-hand [data-karte]')].map(n => [+n.dataset.karte, kartenLage(n)]));
  });
  stand.on('stand', ({ view }) => {
    for (const sel of weg.keys()) setze(sel, true); // die Ansicht hat vielleicht neu gezeichnet
    for (const a of motions) view.paused ? a.pause() : a.playState === 'paused' && a.play();
    wurzel()?.classList.toggle('karten-fx-pause', !!view.paused);
  });
  stand.on('geben', geben);
  stand.on('leg', e => {
    legen(e);
    if (e.rein) ruf('rein', 'DAZWISCHEN!', name(e.id));
  });
  stand.on('zieh', ziehen);
  stand.on('strafe', ({ n, vorher }) => {
    if (n <= vorher) return;
    const wer = person(stand.view.dran);
    ruf('strafe', `STRAFE +${n}!`, wer ? wer.me ? 'gegen dich' : `gegen ${wer.name}` : '');
    wucht(n);
  });
  stand.on('aussetzen', e => { ruf('aus', 'AUSGESETZT', name(e.id)); marke(e.id, 'Pause', 'setzt', 200, 1.2); });
  stand.on('dreh', () => ruf('dreh', 'RICHTUNG!'));
  stand.on('ruf', e => { ruf('keller', 'KELLER!', name(e.id)); marke(e.id, 'KELLER!', 'keller'); welle(sitz(e.id), 'var(--sofa)', 1.8); });
  stand.on('erwischt', e => ruf('erwischt', 'ERWISCHT! +2', `${name(e.id)}, von ${e.von === stand.view.people.find(p => p.me)?.id ? 'dir' : name(e.von)}`));
  stand.on('tausch', e => { ruf('tausch', 'TAUSCH', `${name(e.id)} und ${name(e.mit)}`); tauschen([[e.id, e.mit], [e.mit, e.id]]); });
  stand.on('rotation', ({ r }) => {
    const ids = stand.view.people.map(p => p.id), n = ids.length;
    ruf('tausch', 'TAUSCH', 'Alle Hände wandern');
    tauschen(ids.map((id, i) => [id, ids[(i + r + n) % n]]));
  });
  stand.on('mischen', mischen);
  stand.on('farbe', ({ f }) => { if (stand.view.phase === 'zug') welle(ablage(), `var(--karten-${f})`, 1.6, 200); });
  stand.on('ui:fehler', ({ k }) => {
    const n = q(handKarte(k));
    if (!n || calm()) return;
    move(n, [0, -7, 6, -4, 2, 0].map(x => ({ translate: `${x}px 0` })), { duration: 280 });
  });
  stand.on('ergebnis', e => { if (!document.hidden) konfetti(e.me); });

  stand.on('ende', () => {
    alive = false;
    document.removeEventListener('visibilitychange', versteckt);
    raeumen();
    wurzel()?.classList.remove('karten-fx-pause');
    layer?.remove();
    layer = fire = null;
    alte.clear();
  });
}
