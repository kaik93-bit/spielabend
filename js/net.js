// Verbindung zwischen den Browsern (WebRTC über PeerJS).
// Der öffentliche PeerJS-Server vermittelt nur; gespielt wird direkt mit dem Browser des Gastgebers.
const PREFIX = 'kellerkinder-de-v1-';
const ALPHABET = 'ABCDEFGHJKLMNPRSTUVWXYZ23456789';
const SILENCE = 20000;

export const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(5)),
  n => ALPHABET[n % ALPHABET.length]).join('');
export const cleanCode = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

const write = (conn, msg) => { if (conn.open) { try { conn.send(JSON.stringify(msg)); } catch { /* Verbindung gerade weg */ } } };
const read = data => {
  if (typeof data !== 'string' || data.length > 400000) return null;
  try { const m = JSON.parse(data); return m && typeof m === 'object' ? m : null; } catch { return null; }
};
const needPeer = () => { if (!window.Peer) throw new Error('Die Verbindungsbibliothek konnte nicht geladen werden. Lade die Seite neu oder schalte den Werbeblocker aus.'); };

// Raum öffnen. resume=true: denselben Code nach einem Neuladen wieder belegen.
// takeover: der alte Gastgeber gibt den Code gerade erst frei, also öfter und schneller versuchen.
export function openRoom(code, resume, on, takeover = false) {
  needPeer();
  const conns = new Set();
  let peer, tries = 0, closed = false;

  const beat = setInterval(() => {
    for (const c of conns) {
      if (Date.now() - c.seen > SILENCE) { c.close(); drop(c); } else write(c, { t: 'ping' });
    }
    if (peer && !peer.destroyed && peer.disconnected && peer.id) peer.reconnect();
  }, 4000);
  const drop = c => { if (conns.delete(c)) on.leave(c); };

  function start() {
    let opened = false;
    peer = new window.Peer(PREFIX + code);
    peer.on('open', () => { if (!opened) { opened = true; on.open(code); } });
    peer.on('connection', c => {
      c.seen = Date.now();
      c.on('open', () => conns.add(c));
      c.on('data', d => { c.seen = Date.now(); const m = read(d); if (m && m.t !== 'ping') on.message(c, m); });
      c.on('close', () => drop(c));
      c.on('error', () => drop(c));
    });
    peer.on('error', e => {
      if (closed || opened) return;
      peer.destroy();
      if (e.type === 'unavailable-id' && tries++ < (takeover ? 40 : 12)) {
        if (!resume) code = newCode();
        setTimeout(() => closed || start(), takeover ? 600 : resume ? 2500 : 0);
      } else on.fail('Der Raum konnte nicht geöffnet werden. Prüfe deine Internetverbindung und versuch es noch einmal.');
    });
  }
  start();
  return {
    send: write,
    drop(c) { setTimeout(() => c.close(), 300); drop(c); },
    close() { closed = true; clearInterval(beat); peer.destroy(); },
  };
}

// Einem Raum beitreten; bei Abbruch wird eine Zeit lang neu verbunden.
// patient: Der Raum wird gerade erst übernommen, also länger warten.
export function joinRoom(code, on, patient = false) {
  needPeer();
  let peer, conn, closed = false, joined = false, attempt = 0, seen = 0, timer;

  function connect() {
    clearTimeout(timer);
    if (peer) peer.destroy();
    let done = false;
    const mine = peer = new window.Peer();
    const lost = reason => {
      if (done || closed || mine !== peer) return;
      done = true;
      attempt++;
      if (attempt > (joined || patient ? 15 : 2)) { stop(); on.fail(reason); return; }
      if (joined) on.lost();
      timer = setTimeout(connect, 1500);
    };
    timer = setTimeout(() => lost('Keine Verbindung zum Gastgeber. Manche Firmen- und Mobilfunknetze blockieren direkte Verbindungen. Probier ein anderes Netz.'), 15000);
    mine.on('open', () => {
      if (conn && conn.peerOwner === mine) return;
      conn = mine.connect(PREFIX + code, { reliable: true });
      conn.peerOwner = mine;
      const c = conn;
      c.on('open', () => { clearTimeout(timer); seen = Date.now(); attempt = 0; joined = true; on.open(); });
      c.on('data', d => { seen = Date.now(); const m = read(d); if (m && m.t !== 'ping') on.message(m); });
      c.on('close', () => lost('Der Gastgeber hat den Raum verlassen.'));
      c.on('error', () => lost('Die Verbindung ist abgebrochen.'));
    });
    mine.on('error', e => {
      if (e.type === 'peer-unavailable') lost(joined ? 'Der Gastgeber hat den Raum verlassen.' : `Den Raum ${code} gibt es nicht. Stimmt der Code, und ist der Gastgeber noch da?`);
      else if (!conn || !conn.open) lost('Keine Verbindung möglich. Prüfe deine Internetverbindung.');
    });
  }
  const beat = setInterval(() => {
    if (!conn || !conn.open) return;
    write(conn, { t: 'ping' });
    if (Date.now() - seen > SILENCE) conn.close();
  }, 4000);
  function stop() { closed = true; clearInterval(beat); clearTimeout(timer); if (peer) peer.destroy(); }
  addEventListener('pagehide', () => conn && conn.close());
  connect();
  return { send: m => conn && write(conn, m), close: stop };
}
