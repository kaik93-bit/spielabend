// Online-Teil der Rangliste: Firebase über REST, ohne SDK.
// Nur Transport und Zugang. Was gelesen und geschrieben wird, entscheidet rangliste.js.
// Fehlermeldungen enthalten nur den Schritt und den Status, nie Token oder Antworten.
import { FIREBASE } from './online-config.js';

const KEY = 'kellerkinder-key'; // { local, uid, refresh, del }: geheim, verlässt den Browser nur Richtung Google

// Ohne localStorage (privates Fenster) gilt alles nur bis zum Neuladen
const memory = new Map();
export const read = k => { try { return localStorage.getItem(k) ?? memory.get(k) ?? null; } catch { return memory.get(k) ?? null; } };
export const write = (k, v) => { try { localStorage.setItem(k, v); memory.delete(k); } catch { memory.set(k, v); } };
export const parse = k => { try { return JSON.parse(read(k)); } catch { return null; } };

export const credentials = () => { const c = parse(KEY); return c && typeof c === 'object' ? c : {}; };
export const keep = more => write(KEY, JSON.stringify({ ...credentials(), ...more }));

export const configured = () => !!(FIREBASE.apiKey && FIREBASE.projectId);

async function call(step, url, { token, method = 'POST', body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  if (form) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  const res = await fetch(url, { method, headers, body: form ?? (body && JSON.stringify(body)), signal: AbortSignal.timeout(8000) });
  if (res.ok) return res.json();
  const error = new Error(`Online-Rangliste: ${step} fehlgeschlagen (${res.status})`);
  error.status = res.status;
  try { error.code = String((await res.json()).error.message).split(' ')[0]; } catch { /* egal */ }
  throw error;
}

// ---- Anonyme Anmeldung ----
let session = null; // { uid, token, until }
const DEAD = ['TOKEN_EXPIRED', 'USER_NOT_FOUND', 'USER_DISABLED', 'INVALID_REFRESH_TOKEN'];

// Rangliste und offene Räume fragen vielleicht gleichzeitig: trotzdem nur eine Anmeldung, sonst entstünden zwei Konten
let pending = null;
export async function signIn() {
  if (session && session.uid === credentials().uid && Date.now() < session.until) return session;
  return pending ??= login().finally(() => { pending = null; });
}
async function login() {
  const c = credentials();
  const key = encodeURIComponent(FIREBASE.apiKey);
  if (c.refresh) {
    try {
      const r = await call('Anmeldung', `https://securetoken.googleapis.com/v1/token?key=${key}`,
        { form: `grant_type=refresh_token&refresh_token=${encodeURIComponent(c.refresh)}` });
      keep({ uid: r.user_id, refresh: r.refresh_token });
      return session = { uid: r.user_id, token: r.id_token, until: Date.now() + (r.expires_in - 60) * 1000 };
    } catch (e) {
      // Nur wenn Google das Konto wirklich nicht mehr kennt, ein neues anlegen
      if (!DEAD.includes(e.code)) throw e;
    }
  }
  const r = await call('Anmeldung', `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${key}`, { body: { returnSecureToken: true } });
  keep({ uid: r.localId, refresh: r.refreshToken });
  return session = { uid: r.localId, token: r.idToken, until: Date.now() + (r.expiresIn - 60) * 1000 };
}

// ---- Firestore ----
const root = () => `projects/${encodeURIComponent(FIREBASE.projectId)}/databases/(default)/documents`;
const api = path => `https://firestore.googleapis.com/v1/${path}`;
const int = n => ({ integerValue: String(n) });
const number = v => Number(v?.integerValue ?? v?.doubleValue ?? 0);
const decode = fields => ({
  name: fields?.name?.stringValue,
  fig: Object.fromEntries(Object.entries(fields?.fig?.mapValue?.fields ?? {}).map(([k, v]) => [k, number(v)])),
  ...Object.fromEntries(['sec', 'pts', 'lost', 'won', 'games', 'days'].map(f => [f, number(fields?.[f])])),
  updated: Date.parse(fields?.updated?.timestampValue) || 0,
});

export async function getOwn() {
  const { uid, token } = await signIn();
  try {
    return decode((await call('Lesen', api(`${root()}/ranks/${uid}`), { token, method: 'GET' })).fields);
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

export async function getTop(field, limit) {
  const { token } = await signIn();
  const rows = await call('Bestenliste', api(`${root()}:runQuery`), {
    token, body: { structuredQuery: { from: [{ collectionId: 'ranks' }], orderBy: [{ field: { fieldPath: field }, direction: 'DESCENDING' }], limit } },
  });
  return Object.fromEntries((Array.isArray(rows) ? rows : []).filter(r => r.document)
    .map(r => [String(r.document.name).split('/').pop(), decode(r.document.fields)]));
}

export async function putOwn(entry) {
  const { uid, token } = await signIn();
  const { name, fig, ...counters } = entry;
  const fields = { name: { stringValue: name }, fig: { mapValue: { fields: Object.fromEntries(Object.entries(fig).map(([k, v]) => [k, int(v)])) } } };
  for (const [k, v] of Object.entries(counters)) fields[k] = int(v);
  // commit statt patch: nur so setzt der Server die Zeit (updated == request.time)
  await call('Speichern', api(`${root()}:commit`), {
    token, body: { writes: [{ update: { name: `${root()}/ranks/${uid}`, fields }, updateTransforms: [{ fieldPath: 'updated', setToServerValue: 'REQUEST_TIME' }] }] },
  });
}

// ---- Offene Räume ---- Dokument rooms/{uid}: ein Raum je Gastgeber
const roomPath = uid => `${root()}/rooms/${uid}`;
export async function putRoom({ code, host, n, game, busy }) {
  const { uid, token } = await signIn();
  const fields = { code: { stringValue: code }, host: { stringValue: host }, n: int(n), game: { stringValue: game }, busy: { booleanValue: busy } };
  await call('Raum melden', api(`${root()}:commit`), {
    token, body: { writes: [{ update: { name: roomPath(uid), fields }, updateTransforms: [{ fieldPath: 'updated', setToServerValue: 'REQUEST_TIME' }] }] },
  });
}
export async function deleteRoom() {
  const { uid, token } = await signIn();
  await call('Raum abmelden', api(roomPath(uid)), { token, method: 'DELETE' });
}
// Beim Schließen der Seite: nicht mehr auf die Antwort warten
export function dropRoom() {
  if (session) fetch(api(roomPath(session.uid)), { method: 'DELETE', headers: { Authorization: 'Bearer ' + session.token }, keepalive: true }).catch(() => {});
}
let skew = 0; // Uhr des Servers minus Uhr dieses Geräts
export async function getRooms(age, again = true) {
  const { token } = await signIn();
  const rows = await call('Räume', api(`${root()}:runQuery`), {
    token, body: { structuredQuery: {
      from: [{ collectionId: 'rooms' }], orderBy: [{ field: { fieldPath: 'updated' }, direction: 'DESCENDING' }], limit: 20,
      where: { fieldFilter: { field: { fieldPath: 'updated' }, op: 'GREATER_THAN', value: { timestampValue: new Date(Date.now() + skew - age).toISOString() } } },
    } },
  });
  const list = Array.isArray(rows) ? rows : [], now = Date.parse(list[0]?.readTime);
  if (now) {
    const old = skew;
    skew = now - Date.now();
    if (again && Math.abs(skew - old) > 20000) return getRooms(age, false); // die Uhr dieses Geräts geht falsch
  }
  return list.filter(r => r.document).map(({ document: { fields: f } }) => ({
    code: f?.code?.stringValue, host: f?.host?.stringValue, n: number(f?.n), game: f?.game?.stringValue, busy: f?.busy?.booleanValue, updated: Date.parse(f?.updated?.timestampValue) || 0,
  }));
}

export async function deleteOwn() {
  const { uid, token } = await signIn();
  await call('Löschen', api(`${root()}/ranks/${uid}`), { token, method: 'DELETE' });
}
