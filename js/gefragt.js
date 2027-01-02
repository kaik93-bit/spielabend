// Schon gestellte Fragen je Spiel, gilt bis der Gastgeber die Seite neu lädt. Zieht bei einer Übergabe mit um.
const sets = new Map();
export const gefragt = id => sets.get(id) ?? sets.set(id, new Set()).get(id);
