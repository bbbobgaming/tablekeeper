// Table connection between the DM (host) and players (guests).
//
// Two ways to reach each other, tried in this order:
//  1. Same device (other tabs in this browser): BroadcastChannel. Instant, no internet needed.
//  2. Other devices: WebRTC through PeerJS. The free PeerJS server is only used for the
//     first handshake; after that, data goes directly phone-to-phone.
//
// Messages are plain objects with a type field `t`.

const PEERJS_URL = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
const PREFIX = 'tablekeeper-room-';
const HEARTBEAT_MS = 5000;
const TIMEOUT_MS = 70000; // generous: browsers slow down timers in background tabs

// For testing: add ?net=direct to the address to skip the same-device channel.
const FORCE_DIRECT = new URLSearchParams(location.search).get('net') === 'direct';

let peerLib = null;
function loadPeer() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (!peerLib) {
    peerLib = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = PEERJS_URL;
      s.onload = () => resolve(window.Peer);
      s.onerror = () => { peerLib = null; reject(new Error('Could not load the connection library')); };
      document.head.append(s);
    });
  }
  return peerLib;
}

/** A short code that's easy to read aloud (no 0/O, 1/I). */
export function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 5 }, () => A[Math.floor(Math.random() * A.length)]).join('');
}

const peerId = (code) => PREFIX + code.toLowerCase();

/* ================= Host (DM) ================= */

/**
 * Open a table.
 * events: onMessage(clientId, msg), onJoin(clientId, via), onLeave(clientId), onStatus(status)
 * status: 'open' | 'local-only' (other devices can't reach it) | 'code-busy'
 */
export function createHost(code, { onMessage, onJoin, onLeave, onStatus }) {
  const clients = new Map(); // clientId -> { send, via, lastSeen }
  let stopped = false;
  let peer = null;
  let retry = null;

  function register(id, send, via) {
    const known = clients.get(id);
    clients.set(id, { send, via, lastSeen: Date.now() });
    if (!known || known.via !== via) onJoin?.(id, via);
  }
  function handle(id, msg) {
    const c = clients.get(id);
    if (!c) return;
    c.lastSeen = Date.now();
    if (msg?.t === 'ping') { c.send({ t: 'pong' }); return; }
    onMessage(id, msg);
  }

  // 1. Same device
  const bc = new BroadcastChannel(PREFIX + code);
  bc.onmessage = (e) => {
    const { from, to, msg } = e.data || {};
    if (to !== 'host' || !from || FORCE_DIRECT) return;
    if (msg?.t === 'hello' || !clients.has(from)) register(from, (m) => bc.postMessage({ from: 'host', to: from, msg: m }), 'local');
    handle(from, msg);
  };
  bc.postMessage({ from: 'host', to: '*', msg: { t: 'host-online' } }); // wake up waiting tabs

  // 2. Other devices
  async function startPeer() {
    if (stopped) return;
    try {
      const Peer = await loadPeer();
      if (stopped) return;
      peer = new Peer(peerId(code));
      peer.on('open', () => onStatus?.('open'));
      peer.on('connection', (conn) => {
        conn.on('data', (msg) => {
          if (msg?.t === 'hello' && msg.clientId) {
            conn.cid = msg.clientId;
            register(conn.cid, (m) => { if (conn.open) conn.send(m); }, 'direct');
          }
          if (conn.cid) handle(conn.cid, msg);
        });
        conn.on('close', () => {
          if (conn.cid && clients.get(conn.cid)?.via === 'direct') { clients.delete(conn.cid); onLeave?.(conn.cid); }
        });
      });
      peer.on('error', (err) => {
        if (err.type === 'unavailable-id') {
          // Usually our own old connection from a moment ago; it frees up shortly.
          onStatus?.('code-busy');
          peer.destroy();
          retry = setTimeout(startPeer, 4000);
        } else if (['network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible'].includes(err.type)) {
          onStatus?.('local-only');
        }
      });
      peer.on('disconnected', () => { if (!stopped) setTimeout(() => { try { peer.reconnect(); } catch { /* destroyed */ } }, 2000); });
    } catch {
      onStatus?.('local-only');
    }
  }
  startPeer();

  // Forget players we haven't heard from in a while.
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [id, c] of clients) if (now - c.lastSeen > TIMEOUT_MS) { clients.delete(id); onLeave?.(id); }
  }, HEARTBEAT_MS);

  return {
    send(id, msg) { clients.get(id)?.send(msg); },
    broadcast(msg) { for (const c of clients.values()) c.send(msg); },
    isOnline: (id) => clients.has(id),
    via: (id) => clients.get(id)?.via || null,
    close() {
      stopped = true;
      clearTimeout(retry);
      clearInterval(sweep);
      try { bc.postMessage({ from: 'host', to: '*', msg: { t: 'host-closed' } }); } catch { /* closed */ }
      bc.close();
      peer?.destroy();
      clients.clear();
    },
  };
}

/* ================= Guest (player) ================= */

/**
 * Join a table.
 * events: onMessage(msg), onStatus(status, via)
 * status: 'connecting' | 'online' | 'closed' (DM closed the table)
 */
export function createGuest(code, clientId, { onMessage, onStatus }) {
  let via = null; // 'local' | 'direct' | null
  let stopped = false;
  let lastSeen = 0;
  let peer = null;
  let conn = null;
  let dialing = false;
  let hello = { t: 'hello', clientId };

  const setStatus = (s) => onStatus?.(s, via);

  // 1. Same device
  const bc = new BroadcastChannel(PREFIX + code);
  const sendLocal = (msg) => bc.postMessage({ from: clientId, to: 'host', msg });
  bc.onmessage = (e) => {
    const { from, to, msg } = e.data || {};
    if (from !== 'host' || (to !== clientId && to !== '*') || FORCE_DIRECT) return;
    if (msg.t === 'host-online') { if (via !== 'direct') sendLocal(hello); return; }
    if (msg.t === 'host-closed') { if (via === 'local') { via = null; setStatus('closed'); } return; }
    if (via !== 'local') {
      via = 'local';
      try { conn?.close(); } catch { /* already closed */ }
      conn = null;
      setStatus('online');
    }
    receive(msg);
  };

  function receive(msg) {
    lastSeen = Date.now();
    if (msg?.t === 'pong') return;
    onMessage(msg);
  }

  // 2. Other devices
  async function dial() {
    if (stopped || via || dialing) return;
    dialing = true;
    try {
      const Peer = await loadPeer();
      if (stopped || via) return;
      if (!peer || peer.destroyed) {
        peer = new Peer();
        peer.on('error', (err) => { if (err.type === 'peer-unavailable') { dialing = false; conn = null; } });
      }
      const go = () => {
        if (stopped || via) { dialing = false; return; }
        conn = peer.connect(peerId(code), { reliable: true });
        conn.on('open', () => {
          dialing = false;
          if (via === 'local' || stopped) { conn.close(); return; }
          via = 'direct';
          conn.send(hello);
          setStatus('online');
        });
        conn.on('data', receive);
        conn.on('close', () => { dialing = false; if (via === 'direct') { via = null; setStatus('connecting'); } });
        setTimeout(() => { if (conn && !conn.open) dialing = false; }, 8000);
      };
      if (peer.open) go(); else peer.once('open', go);
    } catch {
      dialing = false;
    }
  }

  function send(msg) {
    if (via === 'local') sendLocal(msg);
    else if (via === 'direct' && conn?.open) conn.send(msg);
  }

  // Start: say hello on this device; if no DM answers here, try other devices.
  setStatus('connecting');
  if (!FORCE_DIRECT) sendLocal(hello);
  const firstDial = setTimeout(dial, FORCE_DIRECT ? 0 : 900);
  const beat = setInterval(() => {
    if (stopped) return;
    if (via) {
      send({ t: 'ping' });
      if (via === 'direct' && !FORCE_DIRECT) sendLocal(hello); // prefer this device's channel when the DM is here
      if (Date.now() - lastSeen > TIMEOUT_MS) { via = null; setStatus('connecting'); }
    } else {
      if (!FORCE_DIRECT) sendLocal(hello);
      dial();
    }
  }, HEARTBEAT_MS);

  return {
    send,
    /** Data sent with every hello (e.g. the player's character summary). */
    setHello(extra) { hello = { ...extra, t: 'hello', clientId }; },
    get via() { return via; },
    close() {
      stopped = true;
      clearTimeout(firstDial);
      clearInterval(beat);
      bc.close();
      try { conn?.close(); } catch { /* closed */ }
      peer?.destroy();
    },
  };
}
