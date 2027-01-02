// Keller-Karten: Was ist neu? Vertrag: docs/karten.md
import { createStand } from '../stand.js';

export function standFuer(root, v) {
  const stand = createStand(root, v, { diff, ticks: ['zug'] }), take = stand.take;
  // 'vor': kurz bevor sich das Bild ändert, damit Effekte sich merken können, wo eine Karte lag
  stand.take = neu => { stand.emit('vor', { view: neu }); take(neu); };
  return stand;
}

function diff(v, old, emit) {
  const ich = v.people.find(p => p.me)?.id, neu = !old || old.phase !== v.phase || old.round !== v.round;
  if (neu && v.phase === 'geben' && v.total - v.left < 1200) emit('geben', { round: v.round, of: v.of });
  if (!old || old.round !== v.round) return; // mitten hinein: nichts nachspielen
  const bis = old.log.at(-1)?.n ?? 0;
  for (const e of v.log) {
    if (e.n <= bis) continue;
    const mehr = { ...e, me: e.id === ich };
    // Welche Karten ich gezogen habe, steht nur in meiner Hand
    if (e.t === 'zieh') mehr.karten = mehr.me ? v.hand.filter(k => !old.hand.includes(k)) : [];
    emit(e.t, mehr);
  }
  if (v.farbe !== old.farbe) emit('farbe', { f: v.farbe });
  if (v.strafe !== old.strafe) emit('strafe', { n: v.strafe, vorher: old.strafe });
  if (v.phase === 'zug' && v.zug !== old.zug) emit('dran', { id: v.dran, me: v.ich });
  if (v.phase === 'ende' && neu) emit('ergebnis', { ...v.ergebnis, me: v.ergebnis.sieger === ich });
}
