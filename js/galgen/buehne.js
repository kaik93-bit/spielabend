// Keller-Galgen: die Bühne. Ein Canvas mit Kellerwand, Lampe, Galgen und Stoffpuppe.
// Maße in Szenen-Einheiten: x=0 Mitte, y=0 Boden, nach oben negativ. Alles Wichtige liegt in x -125..125, y -228..18.

const TEILE = ['sockel', 'pfosten', 'balken', 'seil', 'kopf', 'koerper', 'arme', 'beine'];
// Welche Teile je Fehler dazukommen, für 8, 7 und 6 Leben
const STUFEN = {
  8: TEILE.map(t => [t]),
  7: [['sockel'], ['pfosten'], ['balken'], ['seil'], ['kopf'], ['koerper'], ['arme', 'beine']],
  6: [['sockel', 'pfosten'], ['balken'], ['seil'], ['kopf'], ['koerper'], ['arme', 'beine']],
};
const AX = 38, AY = -201, SEIL = 30;   // Seil: Aufhängung am Balken und Länge
const TANZ = { x: 12, y: -154 };       // Öse der Puppe, wenn sie auf dem Sockel steht
const DAUER = 0.6;                     // Bauzeit eines Teils in Sekunden
const TAU = Math.PI * 2;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const zurueck = t => 1 + 2.6 * (t - 1) ** 3 + 1.6 * (t - 1) ** 2; // schießt kurz über
function prall(t) { // fällt und federt einmal nach
  if (t < 0.65) return (t / 0.65) ** 2;
  const u = (t - 0.65) / 0.35;
  return 1 - Math.sin(u * Math.PI) * 0.09;
}
function zufall(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

export function createBuehne(box, stand) {
  if (!box) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'galgen-fx-canvas';
  canvas.setAttribute('role', 'img');
  box.append(canvas);
  const g = canvas.getContext('2d'), back = document.createElement('canvas');
  const css = getComputedStyle(document.documentElement);
  const farbe = (n, f) => css.getPropertyValue(n).trim() || f;
  const C = { sofa: farbe('--sofa', '#ff7a47'), mint: farbe('--mint', '#5fe0ab'), lamp: farbe('--lamp', '#ffcf5a'), text: farbe('--text', '#f2f8f7') };

  let alive = true, raf = 0, last = 0, t = 0;
  let W = 0, H = 0, dpr = 1, s = 1, cx = 0, cy = 0;
  let misses = 0, max = 7, modus = 'normal', seit = 0, letztes = false, paused = false;
  const bau = new Map();       // Teil -> Startzeit
  const staubt = new Set();    // Teile, deren Landung schon gestaubt hat
  let teilchen = [];
  const pendel = { a: 0, v: 0 }, glied = { a: 0, v: 0 }, nick = { a: 0, v: 0 }, lampe = { a: 0, v: 0 };
  let froh = 0, aua = 0;       // bis wann die Mimik gilt
  let absprung = null;         // woher die Puppe beim Sieg springt

  // ---- Helfer ----
  const pfad = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const kreis = (x, y, r, f) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = f; g.fill(); };
  function linie(pts, farbe, w, strich) {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = farbe; g.lineWidth = w; g.lineCap = g.lineJoin = 'round';
    if (strich) g.setLineDash(strich);
    g.stroke();
    if (strich) g.setLineDash([]);
  }
  function neon(pts, farbe, w = 2.2) { // Leuchtröhre ohne shadowBlur
    g.save();
    g.globalAlpha *= 0.16; linie(pts, farbe, w * 5);
    g.globalAlpha /= 0.16; g.globalAlpha *= 0.3; linie(pts, farbe, w * 2.4);
    g.globalAlpha /= 0.3; linie(pts, farbe, w);
    g.globalAlpha *= 0.7; linie(pts, '#fff', w * 0.35);
    g.restore();
  }
  function holz(x, y, w, h, seed, quer) {
    const r = zufall(seed), v = g.createLinearGradient(x, y, quer ? x : x + w, quer ? y + h : y);
    v.addColorStop(0, '#b98149'); v.addColorStop(0.45, '#95602f'); v.addColorStop(1, '#5c371b');
    pfad(x, y, w, h, 3); g.fillStyle = v; g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 6; i++) { // Maserung
      const q = (i + 0.3 + r() * 0.5) / 6, wellen = r() * 3 - 1.5;
      g.beginPath();
      if (quer) { g.moveTo(x, y + h * q); g.bezierCurveTo(x + w * 0.3, y + h * q + wellen * 2, x + w * 0.7, y + h * q - wellen * 2, x + w, y + h * q + wellen); }
      else { g.moveTo(x + w * q, y); g.bezierCurveTo(x + w * q + wellen * 2, y + h * 0.3, x + w * q - wellen * 2, y + h * 0.7, x + w * q + wellen, y + h); }
      g.strokeStyle = i % 2 ? '#4a2a1270' : '#e0ab6e45'; g.lineWidth = 0.9; g.stroke();
    }
    const ax = x + w * (0.25 + r() * 0.5), ay = y + h * (0.25 + r() * 0.5); // Astloch
    g.beginPath(); g.ellipse(ax, ay, quer ? 4 : 2, quer ? 2 : 4, 0, 0, TAU); g.fillStyle = '#4a2a12aa'; g.fill();
    g.restore();
    pfad(x, y, w, h, 3); g.strokeStyle = '#2c180a'; g.lineWidth = 1.6; g.stroke();
  }
  function niete(x, y, r = 2.4) { kreis(x, y, r, '#39454a'); kreis(x - r * 0.25, y - r * 0.3, r * 0.5, '#cfe0e2'); }
  function stahl(x, y, w, h) {
    const v = g.createLinearGradient(x, y, x, y + h);
    v.addColorStop(0, '#93a8ad'); v.addColorStop(0.5, '#5d7278'); v.addColorStop(1, '#3b4b50');
    pfad(x, y, w, h, 2); g.fillStyle = v; g.fill(); g.strokeStyle = '#1c282c'; g.lineWidth = 1.2; g.stroke();
  }

  // ---- Fester Hintergrund (nur bei Größenwechsel) ----
  function hintergrund() {
    back.width = canvas.width; back.height = canvas.height;
    const h = back.getContext('2d');
    const links = -cx / s, rechts = (W - cx) / s, oben = -cy / s, unten = (H - cy) / s, r = zufall(71);
    h.setTransform(dpr * s, 0, 0, dpr * s, dpr * cx, dpr * cy);
    const rect = (x, y, w, hh, f, rr = 0) => { h.beginPath(); h.roundRect(x, y, w, hh, rr); h.fillStyle = f; h.fill(); };
    const ring = (x, y, rx, ry, f) => { h.beginPath(); h.ellipse(x, y, rx, ry, 0, 0, TAU); h.fillStyle = f; h.fill(); };
    rect(links, oben, rechts - links, unten - oben, '#101d20'); // Fuge
    const steine = ['#3b2e2c', '#433230', '#362c2d', '#3f3433', '#473530', '#323032'];
    const bw = 34, bh = 15;
    for (let reihe = 0, y = -bh; y > oben - bh; y -= bh, reihe++) {
      for (let x = Math.floor(links / bw) * bw - (reihe % 2) * bw / 2; x < rechts; x += bw) {
        const f = steine[Math.floor(r() * steine.length)];
        rect(x + 1, y + 1, bw - 2, bh - 2, f, 2);
        rect(x + 2, y + 1.6, bw - 4, 1.4, '#ffffff12', 1);
        if (r() < 0.14) rect(x + 4 + r() * 16, y + 4 + r() * 5, 3 + r() * 7, 2, '#00000030', 1);
      }
    }
    // Boden aus Dielen
    const boden = h.createLinearGradient(0, -6, 0, Math.max(unten, 20));
    boden.addColorStop(0, '#4a311f'); boden.addColorStop(1, '#22160f');
    rect(links, -4, rechts - links, unten + 4, boden);
    rect(links, -4, rechts - links, 2, '#8a603c');
    h.strokeStyle = '#170e08'; h.lineWidth = 1.2;
    for (let y = 6; y < unten; y += 12) { h.beginPath(); h.moveTo(links, y); h.lineTo(rechts, y); h.stroke(); }
    for (let x = Math.floor(links / 60) * 60; x < rechts; x += 60) { h.beginPath(); h.moveTo(x, -2); h.lineTo(x + (x / Math.max(1, rechts)) * 22, unten); h.stroke(); }

    // Rohr unter der Decke
    rect(links, oben + 7, rechts - links, 8, '#55696e'); rect(links, oben + 8, rechts - links, 2, '#93a8ad');
    for (let x = Math.floor(links / 90) * 90 + 30; x < rechts; x += 90) rect(x, oben + 5, 7, 12, '#3b4b50', 2);

    h.save(); h.translate(38, 0);
    // Regal mit Flaschen, Gläsern und Kiste (links)
    const brett = y => { rect(-238, y, 100, 6, '#6e4828', 2); rect(-238, y, 100, 1.5, '#a87447'); rect(-230, y + 6, 4, 9, '#33454a'); rect(-150, y + 6, 4, 9, '#33454a'); };
    const flasche = (x, y, f, hh = 26) => { rect(x, y - hh + 8, 10, hh - 8, f, 3); rect(x + 3, y - hh, 4, 10, f, 1.5); rect(x + 2, y - hh * 0.45, 6, 7, '#e9dfc4aa', 1); rect(x + 1.5, y - hh + 10, 1.5, hh - 13, '#ffffff45', 1); };
    const glas = (x, y, f) => { rect(x, y - 20, 16, 20, '#9fd6d82c', 4); rect(x + 1, y - 13, 14, 12, f, 3); rect(x + 1, y - 23, 14, 4, '#a9743f', 1.5); rect(x + 3, y - 18, 2, 14, '#ffffff40', 1); };
    brett(-140); brett(-88);
    flasche(-232, -140, '#2f7d5b'); flasche(-219, -140, '#2f7d5b', 30); flasche(-206, -140, '#8a5a24'); glas(-188, -140, '#b5452f'); glas(-168, -140, '#c98b2c'); flasche(-149, -140, '#3c6f9a', 23);
    glas(-232, -88, '#6b8f3a'); rect(-208, -110, 34, 22, '#8d6236', 2); rect(-208, -103, 34, 2, '#4a2f18'); rect(-198, -99, 14, 5, '#2c1c0f', 2); flasche(-168, -88, '#8a5a24', 24); flasche(-155, -88, '#2f7d5b', 28);
    h.restore();
    h.save(); h.translate(-24, 0);
    // Fass und Getränkekiste (rechts)
    const fass = (x, b, hh) => {
      const v = h.createLinearGradient(x - b / 2, 0, x + b / 2, 0);
      v.addColorStop(0, '#3a2312'); v.addColorStop(0.35, '#94602f'); v.addColorStop(1, '#341f10');
      ring(x, 0, b * 0.62, 5, '#00000055');
      h.beginPath(); h.moveTo(x - b * 0.4, -hh);
      h.quadraticCurveTo(x - b * 0.62, -hh / 2, x - b * 0.4, 0); h.lineTo(x + b * 0.4, 0);
      h.quadraticCurveTo(x + b * 0.62, -hh / 2, x + b * 0.4, -hh); h.closePath();
      h.fillStyle = v; h.fill();
      for (const q of [0.14, 0.34, 0.68, 0.87]) rect(x - b * (q > 0.2 && q < 0.8 ? 0.5 : 0.44), -hh * q - 2, b * (q > 0.2 && q < 0.8 ? 1 : 0.88), 4, '#4c5d62', 2);
      ring(x, -hh, b * 0.4, 5, '#a9743f'); ring(x, -hh, b * 0.3, 3.4, '#7b5029');
    };
    fass(165, 48, 66); fass(214, 38, 50);
    rect(122, -25, 32, 25, '#2f8a63', 3); rect(122, -25, 32, 3, '#5fe0ab', 1); for (let i = 0; i < 3; i++) { rect(126 + i * 9, -34, 5, 11, '#7a4a1e', 2); rect(126 + i * 9, -15, 7, 5, '#0d2b20', 2); }
    h.restore();
    h.save(); h.translate(-22, 0);
    // Neonschild: eine Sprudelflasche und Blasen
    const schild = (pts, f) => {
      for (const [w, a] of [[11, 0.07], [6, 0.16], [2.4, 1]]) {
        h.globalAlpha = a; h.strokeStyle = f; h.lineWidth = w; h.lineCap = h.lineJoin = 'round';
        h.beginPath(); pts.forEach(([x, y], i) => (i ? h.lineTo(x, y) : h.moveTo(x, y))); h.stroke();
      }
      h.globalAlpha = 1;
    };
    rect(150, -175, 66, 70, '#0d181bcc', 10);
    schild([[176, -164], [176, -151], [169, -141], [169, -114], [191, -114], [191, -141], [184, -151], [184, -164], [176, -164]], C.mint);
    schild([[174, -130], [186, -130]], C.sofa); schild([[200, -148], [204, -152], [208, -148], [204, -144], [200, -148]], C.sofa); schild([[203, -131], [206, -134], [209, -131], [206, -128], [203, -131]], C.sofa);

    h.restore();
    // Kreideskizze: wo gebaut wird
    h.setLineDash([5, 6]); h.strokeStyle = '#f2f8f72e'; h.lineWidth = 2; h.lineCap = 'round';
    h.beginPath();
    h.rect(-104, -17, 180, 14); h.moveTo(-74, -17); h.lineTo(-74, -208); h.lineTo(54, -208);
    h.moveTo(-74, -165); h.lineTo(-34, -207); h.moveTo(AX, -201); h.lineTo(AX, -172);
    h.stroke();
    h.beginPath(); h.arc(AX, -146, 24, 0, TAU); h.moveTo(AX, -122); h.lineTo(AX, -74); h.moveTo(AX - 30, -88); h.lineTo(AX, -114); h.lineTo(AX + 30, -88); h.moveTo(AX - 18, -38); h.lineTo(AX, -74); h.lineTo(AX + 18, -38); h.stroke();
    h.setLineDash([]);
    // Dunkle Ränder
    h.setTransform(dpr, 0, 0, dpr, 0, 0);
    const v = h.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.25, W / 2, H * 0.5, Math.hypot(W, H) * 0.62);
    v.addColorStop(0, '#05141700'); v.addColorStop(1, '#051417d8');
    h.fillStyle = v; h.fillRect(0, 0, W, H);
  }

  // ---- Lampe ----
  function lampeZeichnen() {
    const x = 96, oben = -cy / s, y = -204;
    let hell = 1;
    if (letztes && !calm()) hell = Math.sin(t * 23) * Math.sin(t * 7.3) > 0.35 ? 0.35 : 0.85 + Math.sin(t * 31) * 0.1;
    const a = lampe.a;
    g.save();
    g.translate(x, oben); g.rotate(a);
    const len = y - oben;
    linie([[0, 0], [0, len - 10]], '#0a1416', 2.5);
    g.translate(0, len);
    g.save(); // Lichtkegel
    g.globalCompositeOperation = 'lighter';
    const kegel = g.createLinearGradient(0, 0, -40, 215);
    const ton = letztes ? '255,140,70' : '255,205,120';
    kegel.addColorStop(0, `rgba(${ton},${0.26 * hell})`); kegel.addColorStop(1, `rgba(${ton},${0.03 * hell})`);
    g.beginPath(); g.moveTo(-16, 5); g.lineTo(16, 5); g.lineTo(52, 212); g.lineTo(-140, 212); g.closePath();
    g.fillStyle = kegel; g.fill();
    const schein = g.createRadialGradient(0, 10, 2, 0, 10, 75);
    schein.addColorStop(0, `rgba(${ton},${0.45 * hell})`); schein.addColorStop(1, `rgba(${ton},0)`);
    g.fillStyle = schein; g.fillRect(-75, -65, 150, 150);
    g.restore();
    kreis(0, 7, 8, hell > 0.6 ? '#fff3c4' : '#a88a4a');
    g.beginPath(); g.moveTo(-7, -11); g.lineTo(7, -11); g.quadraticCurveTo(22, -6, 24, 7); g.lineTo(-24, 7); g.quadraticCurveTo(-22, -6, -7, -11);
    const v = g.createLinearGradient(-24, 0, 24, 0);
    v.addColorStop(0, '#1f6a52'); v.addColorStop(0.35, '#35a87f'); v.addColorStop(1, '#154735');
    g.fillStyle = v; g.fill(); g.strokeStyle = '#0a241b'; g.lineWidth = 1.5; g.stroke();
    linie([[-23, 7], [23, 7]], C.lamp, 2.4);
    niete(0, -12, 3);
    g.restore();
  }

  // ---- Galgen ----
  function sockel() {
    g.beginPath(); g.ellipse(-14, -1, 104, 6, 0, 0, TAU); g.fillStyle = '#00000055'; g.fill();
    holz(-108, -17, 188, 14, 11, true);
    stahl(-102, -18, 9, 16); stahl(66, -18, 9, 16); niete(-97.5, -14); niete(-97.5, -6); niete(70.5, -14); niete(70.5, -6);
    neon([[-86, -6], [58, -6]], C.mint, 1.8);
  }
  function pfosten() {
    holz(-84, -215, 19, 199, 23);
    stahl(-89, -30, 29, 14); niete(-83, -23); niete(-66, -23);
    stahl(-87, -104, 25, 8); niete(-82, -100); niete(-67, -100);
    neon([[-70, -92], [-70, -38]], C.sofa);
  }
  function balken() {
    g.save(); g.translate(-75, -167); g.rotate(-Math.PI / 4.4); holz(-3, -6, 58, 11, 47, true); niete(4, -0.5); niete(48, -0.5); g.restore();
    holz(-92, -218, 150, 17, 35, true);
    stahl(-88, -220, 27, 21); for (const [x, y] of [[-83, -215], [-66, -215], [-83, -204], [-66, -204]]) niete(x, y);
    stahl(AX - 7, -219, 14, 20); niete(AX, -213); niete(AX, -205);
    neon([[-54, -209], [22, -209]], C.mint, 2);
  }
  function seilStrich(laenge, knarzt) {
    const ex = AX - Math.sin(pendel.a) * laenge, ey = AY + Math.cos(pendel.a) * laenge;
    const mx = (AX + ex) / 2 - pendel.v * 3, my = (AY + ey) / 2;
    const zug = (f, w, d) => { g.beginPath(); g.moveTo(AX, AY); g.quadraticCurveTo(mx, my, ex, ey); g.strokeStyle = f; g.lineWidth = w; g.lineCap = 'round'; if (d) g.setLineDash(d); g.stroke(); g.setLineDash([]); };
    zug('#6d4f27', 5); zug('#d9b473', 3.2); zug('#8b6a38', 3.2, [1.6, 3.4]);
    stahl(AX - 5, AY - 2, 10, 5);
    if (knarzt) for (const [dx, dy] of [[-9, 7], [9, 10], [-8, 15]]) linie([[AX + dx, AY + dy], [AX + dx * 1.7, AY + dy + 2]], C.text, 1.4);
    return [ex, ey];
  }

  // ---- Stoffpuppe (Ursprung: Öse oben auf dem Kopf) ----
  const STOFF = '#eccb99', RAND = '#6b4524', PULLI = '#e8693f', HOSE = '#4a72b8';
  function wurst(len, dick, f, dunkel) {
    linie([[0, 0], [0, len]], dunkel, dick + 3);
    linie([[0, 0], [0, len]], f, dick);
    linie([[-dick * 0.18, 3], [-dick * 0.18, len - 3]], '#ffffff30', 1.4, [2.5, 3.5]);
  }
  function bein(seite, w) {
    g.save(); g.translate(seite * 10, 95); g.rotate(-seite * w);
    wurst(30, 12, HOSE, '#25395e');
    g.beginPath(); g.ellipse(seite * 3, 35, 10, 7, 0, 0, TAU); g.fillStyle = '#7a4a2a'; g.fill(); g.strokeStyle = '#3b2212'; g.lineWidth = 1.5; g.stroke();
    linie([[seite * 3 - 4, 33], [seite * 3 + 4, 33]], '#eccb99aa', 1.2, [2, 2]);
    g.restore();
  }
  function arm(seite, w) {
    g.save(); g.translate(seite * 15, 59); g.rotate(-seite * w);
    wurst(27, 11, PULLI, '#7d2f17');
    kreis(0, 33, 7.4, RAND); kreis(0, 33, 6, STOFF);
    linie([[-4, 28], [4, 28]], '#ffe0a0', 1.4, [2, 2]);
    g.restore();
  }
  function rumpf() {
    const form = () => { g.beginPath(); g.moveTo(-11, 50); g.quadraticCurveTo(-21, 56, -18, 76); g.quadraticCurveTo(-23, 98, -13, 101); g.quadraticCurveTo(0, 105, 13, 101); g.quadraticCurveTo(23, 98, 18, 76); g.quadraticCurveTo(21, 56, 11, 50); g.closePath(); };
    form(); g.fillStyle = PULLI; g.fill();
    g.save(); g.clip();
    g.fillStyle = HOSE; g.fillRect(-30, 89, 60, 20);
    g.fillStyle = '#00000022'; g.fillRect(9, 45, 20, 60);
    g.restore();
    form(); g.strokeStyle = '#6a2812'; g.lineWidth = 1.8; g.stroke();
    linie([[0, 55], [0, 87]], '#7d2f17', 1.3, [3, 3]);
    kreis(0, 64, 2.8, C.lamp); kreis(0, 76, 2.8, C.lamp);
    linie([[-17, 89], [17, 89]], '#25395e', 2);
    g.save(); g.translate(-10, 80); g.rotate(-0.18); // Flicken
    pfad(-6, -6, 12, 12, 2); g.fillStyle = C.mint; g.fill(); linie([[-6, -6], [6, -6], [6, 6], [-6, 6], [-6, -6]], '#0d4a36', 1, [2, 2]);
    g.restore();
  }
  function knopfauge(x, y, r) {
    kreis(x, y, r + 1.2, '#f7e6c4'); kreis(x, y, r, '#2a2031');
    kreis(x - r * 0.35, y - r * 0.4, r * 0.24, '#ffffffcc');
    linie([[x - 1.6, y - 1.4], [x + 1.6, y + 1.4]], '#e9d6b0', 1); linie([[x + 1.6, y - 1.4], [x - 1.6, y + 1.4]], '#e9d6b0', 1);
  }
  function kopf(mimik) {
    linie([[-4, 5], [-5, -2], [0, -4], [5, -2], [4, 5]], '#b8863f', 3); // Öse
    for (const [x, dx, dy, f] of [[-14, -9, -5, C.sofa], [-8, -8, -10, C.lamp], [-3, -3, -11, C.sofa], [6, 4, -11, C.lamp], [12, 9, -8, C.sofa]]) { // Wollhaare
      g.beginPath(); g.moveTo(x, 10); g.quadraticCurveTo(x + dx * 0.2, 2 + dy * 0.6, x + dx, 6 + dy * 0.5); g.strokeStyle = f; g.lineWidth = 3.4; g.lineCap = 'round'; g.stroke();
    }
    const v = g.createRadialGradient(-8, 18, 4, 0, 28, 30);
    v.addColorStop(0, '#f8dfb4'); v.addColorStop(1, '#d6ac74');
    g.beginPath(); g.ellipse(0, 29, 26, 24, 0, 0, TAU); g.fillStyle = v; g.fill(); g.strokeStyle = RAND; g.lineWidth = 1.8; g.stroke();
    g.beginPath(); g.ellipse(0, 29, 22.5, 20.5, 0, -2.9, -1.7); g.strokeStyle = '#9a6d40'; g.setLineDash([2.5, 3]); g.lineWidth = 1.2; g.stroke(); g.setLineDash([]);
    g.save(); g.translate(13, 14); g.rotate(0.35); // Stirnflicken
    pfad(-5.5, -4.5, 11, 9, 1.5); g.fillStyle = '#7fb6c9'; g.fill(); linie([[-5.5, -4.5], [5.5, -4.5], [5.5, 4.5], [-5.5, 4.5], [-5.5, -4.5]], '#2d5567', 1, [2, 2]);
    g.restore();
    kreis(-16, 36, 4.6, '#e8693f55'); kreis(16, 36, 4.6, '#e8693f55');
    const D = '#4a2c1a', blinzel = !calm() && (t + 2) % 4.1 < 0.12;
    const bogen = (x, y, r, a, b, f = D, w = 2.2) => { g.beginPath(); g.arc(x, y, r, a, b); g.strokeStyle = f; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); };
    // Augen
    if (mimik === 'aus') for (const x of [-10, 10]) { // X-Knopfaugen
      kreis(x, 26, 6.4, '#2a2031');
      linie([[x - 3.4, 22.6], [x + 3.4, 29.4]], '#f7e6c4', 2); linie([[x + 3.4, 22.6], [x - 3.4, 29.4]], '#f7e6c4', 2);
    } else if (mimik === 'jubel') { bogen(-10, 28, 5.5, Math.PI, TAU, D, 2.8); bogen(10, 28, 5.5, Math.PI, TAU, D, 2.8); }
    else if (mimik === 'aua') { linie([[-14, 22], [-7, 26], [-14, 30]], D, 2.4); linie([[14, 22], [7, 26], [14, 30]], D, 2.4); }
    else if (blinzel) { linie([[-14, 26], [-6, 26]], D, 2.4); linie([[6, 26], [14, 26]], D, 2.4); }
    else { knopfauge(-10, 26, mimik === 'angst' ? 6.2 : 5); knopfauge(10, 26, mimik === 'angst' ? 6.8 : 5.6); }
    // Brauen
    if (mimik === 'sorge' || mimik === 'angst' || mimik === 'aua') { linie([[-16, 19], [-7, 15]], D, 2); linie([[16, 19], [7, 15]], D, 2); }
    if (mimik === 'aus') { linie([[-16, 15], [-6, 19]], D, 2.2); linie([[16, 15], [6, 19]], D, 2.2); }
    // Mund
    if (mimik === 'jubel') { g.beginPath(); g.arc(0, 36, 9, 0, Math.PI); g.closePath(); g.fillStyle = '#5a1f1a'; g.fill(); kreis(0, 42, 3, '#ff8f8f'); bogen(0, 36, 9, 0, Math.PI); }
    else if (mimik === 'froh') { bogen(0, 34, 9, 0.25, Math.PI - 0.25, D, 2.4); }
    else if (mimik === 'aus') {
      linie([[-9, 40], [-3, 38], [3, 39], [9, 38]], D, 2.4);
      g.beginPath(); g.moveTo(0, 39); g.lineTo(9, 39); g.quadraticCurveTo(11, 51, 5, 51); g.quadraticCurveTo(-1, 50, 0, 39);
      g.fillStyle = '#f2707f'; g.fill(); g.strokeStyle = '#8c2f3d'; g.lineWidth = 1.4; g.stroke(); linie([[4.6, 41], [5, 46]], '#8c2f3d', 1);
    } else if (mimik === 'aua' || mimik === 'angst') { g.beginPath(); g.ellipse(0, 40, 4.5, mimik === 'aua' ? 6 : 4.5, 0, 0, TAU); g.fillStyle = '#5a1f1a'; g.fill(); g.strokeStyle = D; g.lineWidth = 1.6; g.stroke(); }
    else if (mimik === 'sorge') linie([[-9, 40], [-5, 37], [0, 40], [5, 37], [9, 40]], D, 2.2);
    else { bogen(0, 32, 9, 0.6, Math.PI - 0.6); for (const x of [-4, 0, 4]) linie([[x, 38.4], [x, 42]], D, 1.1); }
    if (mimik === 'angst') { // Schweißtropfen
      const y = 14 + (calm() ? 4 : (t * 14) % 14);
      g.beginPath(); g.moveTo(-23, y - 6); g.quadraticCurveTo(-18, y + 3, -23, y + 4); g.quadraticCurveTo(-28, y + 3, -23, y - 6); g.fillStyle = '#9fe4ff'; g.fill();
    }
  }
  // pose: { armL, armR, beinL, beinR, kreuz, nick, mimik }; da: Teil -> Baufortschritt (0..1) oder undefined
  function puppe(pose, da) {
    const teil = (name, px, py, mal) => { // neues Teil ploppt von oben an seinen Platz
      const p = da(name);
      if (p === undefined) return;
      g.save();
      if (p < 1) { const k = zurueck(p); g.translate(px, py - (1 - prall(p)) * 40); g.scale(k * (1 + (1 - p) * 0.25), k); g.translate(-px, -py); }
      mal();
      g.restore();
    };
    teil('beine', 0, 100, () => { bein(-1, pose.beinL); bein(1, pose.beinR); });
    teil('koerper', 0, 76, rumpf);
    if (!pose.kreuz) teil('arme', 0, 70, () => { arm(-1, pose.armL); arm(1, pose.armR); });
    teil('kopf', 0, 29, () => { g.translate(0, 48); g.rotate(pose.nick); g.translate(0, -48); kopf(pose.mimik); });
    if (pose.kreuz) teil('arme', 0, 70, () => { // beleidigt: Arme verschränkt
      for (const seite of [1, -1]) {
        const pts = [[seite * 16, 60], [seite * 22, 75], [-seite * 11, 78 + seite * 3]];
        linie(pts, '#7d2f17', 13); linie(pts, PULLI, 10);
        kreis(-seite * 13, 78 + seite * 3, 6.6, RAND); kreis(-seite * 13, 78 + seite * 3, 5.2, STOFF);
      }
    });
  }

  // ---- Teilchen ----
  function staub(x, y, n, breit, funken) {
    if (calm()) return;
    for (let i = 0; i < n; i++) teilchen.push({ x: x + (Math.random() - 0.5) * breit, y, vx: (Math.random() - 0.5) * 90, vy: -10 - Math.random() * 45, l: 0.6 + Math.random() * 0.4, r: 3 + Math.random() * 5, art: 'staub' });
    for (let i = 0; i < funken; i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 110; teilchen.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, l: 0.35 + Math.random() * 0.35, r: 1.8, art: i % 2 ? C.sofa : C.lamp }); }
  }
  const LANDUNG = { sockel: [-14, -4, 170], pfosten: [-75, -17, 30], balken: [-70, -209, 60], seil: [AX, -200, 12], kopf: [AX, -146, 46], koerper: [AX, -96, 40], arme: [AX, -108, 66], beine: [AX, -52, 40] };

  // ---- Zustand ----
  const teileBis = n => (STUFEN[max] ?? STUFEN[8]).slice(0, n >= max ? 99 : n).flat();
  const fortschritt = name => bau.has(name) ? (calm() ? 1 : clamp((t - bau.get(name)) / DAUER)) : undefined;
  const sichtbar = name => { const p = fortschritt(name); return p !== undefined && t >= bau.get(name) ? p : undefined; };

  function lies(v, sofort) {
    max = v.max || 7;
    misses = clamp(v.misses || 0, 0, max);
    paused = !!v.paused;
    const soll = v.phase === 'wort' ? [] : teileBis(misses);
    for (const name of [...bau.keys()]) if (!soll.includes(name)) { bau.delete(name); staubt.delete(name); }
    let k = 0;
    for (const name of soll) {
      if (bau.has(name)) continue;
      if (sofort || calm()) { bau.set(name, t - DAUER); staubt.add(name); }
      else bau.set(name, t + k++ * 0.16);
    }
    const r = v.phase === 'reveal' ? v.result : null;
    const neu = r?.solved && (v.mode !== 'duell' || r.win) ? 'sieg' : misses >= max ? 'aus' : r && !r.win ? 'schmollt' : 'normal';
    if (neu !== modus) {
      if (neu === 'sieg') absprung = bau.has('kopf') ? { x: AX, y: AY + SEIL, haengt: true } : { x: Math.max(150, (W - cx) / s + 30), y: TANZ.y, haengt: false };
      if (neu === 'aus' && !sofort && !calm()) { pendel.v += 1.6; lampe.v += 0.25; }
      modus = neu;
      seit = sofort || calm() ? t - 10 : t;
    }
    letztes = misses === max - 1 && modus === 'normal' && v.phase === 'raten';
    canvas.setAttribute('aria-label', modus === 'sieg' ? 'Die Stoffpuppe tanzt.' : `Galgen: ${misses} von ${max} Fehlern.`);
  }

  // ---- Bewegung ----
  function feder(p, k, d, dt) { p.v += (-k * p.a - d * p.v) * dt; p.a += p.v * dt; }
  function weiter(dt) {
    t += dt;
    if (modus !== 'sieg') pendel.v += Math.sin(t * 1.9) * (modus === 'aus' ? 0.5 : 0.22) * dt;
    feder(pendel, 12, 0.9, dt);
    pendel.a = clamp(pendel.a, -0.24, 0.24);
    glied.v -= pendel.v * dt * 4; feder(glied, 38, 3, dt);
    feder(nick, 90, 7, dt);
    lampe.v += Math.sin(t * 0.8) * 0.03 * dt; feder(lampe, 5, 0.6, dt);
    for (const [name, start] of bau) {
      if (staubt.has(name) || t - start < DAUER * 0.65) continue;
      staubt.add(name);
      const [x, y, breit] = LANDUNG[name];
      staub(x, y, name === 'sockel' ? 16 : 8, breit, name === 'sockel' || name === 'seil' ? 4 : 9);
      if (bau.has('seil')) pendel.v += 0.45;
      lampe.v += 0.06;
    }
    teilchen = teilchen.filter(p => (p.l -= dt) > 0);
    for (const p of teilchen) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += (p.art === 'staub' ? 40 : 320) * dt;
      if (p.art === 'staub') p.vx *= 1 - 2.5 * dt;
    }
  }

  function tanz(dt) { // dt: Zeit seit Beginn
    const ruhig = calm();
    const SPRUNG = 0.75;
    if (!ruhig && dt < SPRUNG) {
      const p = dt / SPRUNG, von = absprung;
      g.save();
      g.translate(von.x + (TANZ.x - von.x) * p, von.y + (TANZ.y - von.y) * p - Math.sin(p * Math.PI) * 38);
      g.translate(0, 70); g.rotate((von.haengt ? 1 : -1) * Math.sin(p * Math.PI) * 0.35); g.translate(0, -70);
      puppe({ armL: 2.3, armR: 2.3, beinL: 0.6, beinR: 0.6, nick: 0, mimik: 'jubel' }, () => 1);
      g.restore();
      return;
    }
    const u = ruhig ? 0 : dt - SPRUNG;
    const schlag = u * 7.4, hopp = ruhig ? 0 : Math.abs(Math.sin(schlag)) * 20;
    const landung = ruhig ? 0 : Math.max(0, 1 - Math.abs(Math.sin(schlag)) * 3) * 0.09;
    const winken = Math.floor(u / 2.6) % 2; // abwechselnd tanzen und winken
    const dreh = !ruhig && u % 5.2 > 4.6 ? Math.cos((u % 5.2 - 4.6) / 0.6 * TAU) : 1;
    const x = TANZ.x + (ruhig ? 0 : Math.sin(schlag / 2) * 14);
    g.beginPath(); g.ellipse(x, -15, 30 - hopp * 0.5, 4.5, 0, 0, TAU); g.fillStyle = '#00000055'; g.fill();
    g.save();
    g.translate(x, -17); g.scale(dreh * (1 + landung), 1 - landung);
    g.translate(0, -137 - hopp); g.rotate(ruhig ? 0 : Math.sin(schlag / 2) * 0.09);
    const w = Math.sin(schlag);
    puppe({
      armL: winken ? 0.5 + w * 0.15 : 1.9 + w * 0.75, armR: winken || ruhig ? 2.55 + Math.sin(schlag * 1.7) * 0.4 : 1.9 - w * 0.75,
      beinL: 0.12 + Math.max(0, w) * (hopp / 20) * 0.8, beinR: 0.12 + Math.max(0, -w) * (hopp / 20) * 0.8,
      nick: ruhig ? 0.08 : Math.sin(schlag / 2) * 0.16, mimik: 'jubel',
    }, () => 1);
    g.restore();
    // Noten und Sterne
    for (let i = 0; i < 5; i++) {
      const q = ruhig ? 0.45 : (u * 0.5 + i * 0.2) % 1;
      const px = TANZ.x + (i % 2 ? 1 : -1) * (46 + i * 6 + Math.sin(q * 6 + i) * 5), py = -70 - q * 100 - i * 4;
      g.save(); g.globalAlpha = Math.sin(q * Math.PI); g.translate(px, py);
      const f = i % 2 ? C.mint : C.lamp;
      if (i % 3) { kreis(-2, 4, 3.4, f); linie([[1, 4], [1, -8], [7, -5]], f, 1.8); }
      else { g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, rr = k % 2 ? 2.4 : 6; g.lineTo(Math.sin(a) * rr, -Math.cos(a) * rr); } g.fillStyle = f; g.fill(); }
      g.restore();
    }
  }

  function zeichne() {
    if (!W || !H) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(back, 0, 0);
    g.setTransform(dpr * s, 0, 0, dpr * s, dpr * cx, dpr * cy);
    const bauteil = (name, mal, hoch) => { // Holzteile fallen von oben und rasten ein
      const p = sichtbar(name);
      if (p === undefined) return;
      g.save();
      if (p < 1) { g.globalAlpha = clamp(p * 4); g.translate(0, -(1 - prall(p)) * hoch); }
      mal();
      g.restore();
    };
    bauteil('sockel', sockel, 70);
    bauteil('pfosten', pfosten, 130);
    bauteil('balken', balken, 60);
    const dt = t - seit, sieg = modus === 'sieg';
    let ende = null;
    const ps = sichtbar('seil');
    const knarzt = modus === 'aus' && (calm() || dt % 2.4 < 0.9);
    if (ps !== undefined) ende = seilStrich(SEIL * (sieg ? 0.75 : zurueck(ps)), knarzt);
    if (knarzt && ps !== undefined) {
      g.save(); g.translate(2, -184); g.rotate(-0.12); g.font = `800 13px ${farbe('--display', 'sans-serif')}`; g.textAlign = 'center'; g.fillStyle = C.text; g.globalAlpha = 0.85; g.fillText('knarz', 0, 0); g.restore();
    }
    const haengt = sichtbar('kopf') !== undefined;
    if (ende && (sieg || !haengt)) { g.beginPath(); g.arc(ende[0], ende[1] + 4, 4, 0, TAU); g.strokeStyle = '#d9b473'; g.lineWidth = 3; g.stroke(); } // leere Schlaufe
    if (sieg) {
      lampeZeichnen();
      tanz(dt);
    } else {
      if (haengt) {
        const aus = modus === 'aus', anteil = misses / max, ruhig = calm();
        const mimik = aus ? 'aus' : modus === 'schmollt' ? 'sorge' : t < aua ? 'aua' : t < froh ? 'froh' : letztes ? 'angst' : anteil > 0.6 ? 'sorge' : 'normal';
        const wackel = ruhig ? 0 : glied.a;
        const strampel = !ruhig && letztes ? Math.sin(t * 9) * 0.13 : 0;
        g.save();
        g.translate(AX - Math.sin(pendel.a) * SEIL, AY + Math.cos(pendel.a) * SEIL);
        g.rotate(pendel.a * 1.15);
        if (aus && !ruhig) { g.translate(0, 50); g.scale(1 - Math.max(0, Math.sin(dt * 1.3)) * 0.14, 1); g.translate(0, -50); } // dreht sich beleidigt weg
        puppe({
          armL: 0.42 + wackel + strampel, armR: 0.42 - wackel - strampel, beinL: 0.13 + wackel * 0.7 - strampel, beinR: 0.13 - wackel * 0.7 + strampel,
          kreuz: aus, nick: (ruhig ? 0 : nick.a) + (aus ? 0.12 : 0), mimik,
        }, sichtbar);
        g.restore();
      }
      lampeZeichnen();
    }
    for (const p of teilchen) {
      g.globalAlpha = clamp(p.l * 1.8) * (p.art === 'staub' ? 0.45 : 1);
      if (p.art === 'staub') kreis(p.x, p.y, p.r * (1.5 - p.l * 0.6), '#cdb9a0');
      else linie([[p.x, p.y], [p.x - p.vx * 0.04, p.y - p.vy * 0.04]], p.art, p.r);
    }
    g.globalAlpha = 1;
    if (letztes) { // oranger Puls am Rand
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const puls = calm() ? 0.32 : 0.22 + (Math.sin(t * 4.5) + 1) * 0.16;
      const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.56);
      v.addColorStop(0, 'rgba(255,122,71,0)'); v.addColorStop(1, `rgba(255,122,71,${puls})`);
      g.fillStyle = v; g.fillRect(0, 0, W, H);
    }
  }

  // ---- Takt ----
  const eilig = () => teilchen.length || modus === 'sieg' || Math.abs(pendel.v) > 0.25 || t < aua || t < froh || [...bau.values()].some(a => t - a < DAUER);
  function tick(now) {
    raf = 0;
    if (!alive) return;
    const ms = last ? now - last : 33;
    if (!eilig() && ms < 31) return wecken(); // Ruhe: etwa 30 Bilder je Sekunde
    last = now;
    weiter(Math.min(ms, 50) / 1000);
    zeichne();
    wecken();
  }
  function wecken() {
    if (raf || !alive || paused || calm() || document.hidden) return;
    raf = requestAnimationFrame(tick);
  }
  function anhalten() { cancelAnimationFrame(raf); raf = 0; last = 0; }
  function sichtWechsel() { anhalten(); if (!document.hidden) { zeichne(); wecken(); } }
  document.addEventListener('visibilitychange', sichtWechsel);

  function messen() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    const d = Math.min(2, devicePixelRatio || 1);
    if (w === W && h === H && d === dpr) return;
    W = w; H = h; dpr = d;
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
    s = Math.min(w / 250, h / 246);
    cx = w / 2 - 6 * s;
    cy = h - 18 * s - Math.max(0, h - 246 * s) * 0.4;
    hintergrund();
    zeichne();
  }
  const ro = new ResizeObserver(messen);
  ro.observe(box);

  function abgleich({ view, old }) {
    lies(view, !old);
    if (paused) anhalten();
    if (!raf) zeichne(); // sonst zeichnet der Takt
    wecken();
  }
  stand.on('stand', abgleich);
  stand.on('niete', e => {
    if (calm()) return;
    const stoss = (Math.random() < 0.5 ? -1 : 1) * (e.lost > 1 ? 2.1 : 1.3);
    pendel.v += stoss; glied.v += stoss * 2; lampe.v += stoss * 0.12;
    aua = t + 0.8; froh = 0;
  });
  stand.on('treffer', () => {
    if (calm()) return;
    nick.v += 3.4; froh = t + 1; aua = 0;
  });
  stand.on('ende', () => {
    alive = false;
    anhalten();
    ro.disconnect();
    document.removeEventListener('visibilitychange', sichtWechsel);
    teilchen = [];
    canvas.remove();
  });

  lies(stand.view, true);
  messen();
  wecken();
}
