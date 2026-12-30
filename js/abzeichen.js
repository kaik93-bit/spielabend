// Abzeichen werden nur aus den Zählern der Rangliste berechnet, nichts wird gespeichert.
const LIST = [
  ['sieg1', 'Erster Sieg', 'Gewinne ein Spiel.', 'won', 1],
  ['sieg10', 'Seriensieger', 'Gewinne 10 Spiele.', 'won', 10],
  ['pech', 'Pechvogel', 'Verliere 10 Spiele.', 'lost', 10],
  ['punkte1', 'Punktejäger', 'Sammle 1.000 Punkte.', 'pts', 1000],
  ['punkte2', 'Punktekönig', 'Sammle 10.000 Punkte.', 'pts', 10000],
  ['spiele', 'Warmgespielt', 'Spiele 20 Spiele zu Ende.', 'games', 20],
  ['zeit1', 'Kellerkind', 'Verbringe eine Stunde im Spiel.', 'sec', 3600],
  ['zeit2', 'Kellergeist', 'Verbringe 10 Stunden im Spiel.', 'sec', 36000],
  ['abende1', 'Zehn Abende dabei', 'Spiele an 10 verschiedenen Tagen.', 'days', 10],
  ['abende2', 'Gehört zum Inventar', 'Spiele an 30 verschiedenen Tagen.', 'days', 30],
];

export const badges = entry => LIST.map(([id, name, desc, field, min]) => ({ id, name, desc, got: (entry?.[field] ?? 0) >= min }));
