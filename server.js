// King of Shooter production server.
// Serves the built game from dist/ and relays online room traffic over
// WebSocket at /ws. Works locally and on hosts such as Railway or a VPS.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_MSG_BYTES = 16 * 1024;
const MAX_RELAY_CHARS = 8192;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
};

// ===========================================================================
// Static file server
// ===========================================================================
async function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method not allowed');
    return;
  }
  if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ok');
    return;
  }
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }
  if (rel.endsWith('/')) rel += 'index.html';
  let filePath = path.resolve(DIST, '.' + rel);
  if (filePath !== DIST && !filePath.startsWith(DIST + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let stat = null;
  try {
    stat = await fsp.stat(filePath);
    if (stat.isDirectory()) stat = null;
  } catch {
    stat = null;
  }
  if (!stat) {
    // Single-page app fallback: unknown paths without an extension get index.html.
    const ext = path.extname(filePath);
    if (ext) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    filePath = path.join(DIST, 'index.html');
    try {
      stat = await fsp.stat(filePath);
    } catch {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Game build not found. Run "npm run build" first.');
      return;
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const isAsset = rel.startsWith('/assets/');
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).on('error', () => res.destroy()).pipe(res);
}

const server = http.createServer((req, res) => {
  let pathname = '/';
  try {
    pathname = new URL(req.url, 'http://localhost').pathname;
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }
  serveStatic(req, res, pathname).catch(() => {
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Server error');
  });
});

// ===========================================================================
// Room relay (WebSocket at /ws)
// ===========================================================================
const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MSG_BYTES });
const clients = new Map(); // ws -> record { cid, name, roomId, charId, status, ... }
const byCid = new Map(); // cid -> ws

const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// The server picks one host per room: the first player in that room who is in a
// live match. The host simulates bots, the match clock and the score, and the
// other players receive that state. If the host leaves, the next player takes over.
const roomHosts = new Map(); // roomId -> cid

function hostAlive(roomId, cid) {
  if (!cid) return false;
  for (const rec of clients.values()) {
    if (rec.cid === cid && rec.roomId === roomId && rec.status === 'in-game') return true;
  }
  return false;
}

function refreshHost(roomId) {
  if (!roomId) return;
  const cur = roomHosts.get(roomId) || null;
  if (hostAlive(roomId, cur)) return;
  let next = null;
  for (const rec of clients.values()) {
    if (rec.cid && rec.roomId === roomId && rec.status === 'in-game') { next = rec.cid; break; }
  }
  if (next === cur) return;
  if (next) roomHosts.set(roomId, next); else roomHosts.delete(roomId);
  for (const ws of clients.keys()) send(ws, { type: 'host', roomId, cid: next });
}

function send(ws, obj) {
  if (ws.readyState !== 1) return;
  try {
    ws.send(JSON.stringify(obj));
  } catch {
    /* socket closed */
  }
}

function peerList(ws, roomOnly) {
  const rec = clients.get(ws);
  if (!rec) return [];
  const out = [];
  for (const [other, o] of clients) {
    if (other === ws || !o.cid) continue;
    if (roomOnly && (!rec.roomId || o.roomId !== rec.roomId)) continue;
    out.push(other);
  }
  return out;
}

function broadcast(ws, msg, roomOnly = false) {
  const raw = JSON.stringify(msg);
  if (raw.length > MAX_RELAY_CHARS) return;
  for (const other of peerList(ws, roomOnly)) {
    if (other.readyState !== 1) continue;
    try {
      other.send(raw);
    } catch {
      /* socket closed */
    }
  }
}

function findHolder(rec, roomId, charId) {
  for (const [ws, o] of clients) {
    if (ws === rec.ws || !o.cid) continue;
    if (o.roomId === roomId && o.charId === charId) return o;
  }
  return null;
}

function publicRec(rec) {
  return { cid: rec.cid, name: rec.name, roomId: rec.roomId, charId: rec.charId, status: rec.status };
}

// Bind the client id from either 'hello' or 'presence'. The browser client sends
// its id in both messages.
function bindCid(ws, rec, rawCid) {
  const cid = clean(rawCid, 48);
  if (!cid || cid === rec.cid) return;
  const old = byCid.get(cid);
  if (old && old !== ws) {
    const oldRec = clients.get(old);
    try { old.close(4000, 'replaced'); } catch { /* */ }
    if (oldRec) oldRec.cid = null;
  }
  if (rec.cid && byCid.get(rec.cid) === ws) byCid.delete(rec.cid);
  rec.cid = cid;
  byCid.set(cid, ws);
}

function handleMessage(ws, rec, msg) {
  switch (msg.type) {
    case 'hello': {
      bindCid(ws, rec, msg.cid);
      const name = clean(msg.name, 18);
      if (name) rec.name = name;
      // Give the newcomer the current list of known players and room hosts.
      for (const [other, o] of clients) {
        if (other !== ws && o.cid) send(ws, { type: 'presence', ...publicRec(o), ts: Date.now() });
      }
      for (const [roomId, cid] of roomHosts) send(ws, { type: 'host', roomId, cid });
      break;
    }
    case 'presence': {
      bindCid(ws, rec, msg.cid);
      if (!rec.cid) return;
      const name = clean(msg.name, 18);
      if (name) rec.name = name;
      const roomId = clean(msg.roomId, 48) || null;
      const charId = clean(msg.charId, 48) || null;
      const status = clean(msg.status, 16) || 'lobby';
      if (roomId && charId) {
        rec.ws = ws;
        const holder = findHolder(rec, roomId, charId);
        if (holder) {
          // Another player already owns this character in this room.
          send(ws, { type: 'claimDenied', to: rec.cid, roomId, charId, by: { cid: holder.cid, name: holder.name } });
          return;
        }
      }
      const prevRoom = rec.roomId;
      rec.roomId = roomId;
      rec.charId = charId;
      rec.status = status;
      broadcast(ws, { type: 'presence', ...publicRec(rec), ts: Date.now() });
      if (prevRoom && prevRoom !== rec.roomId) refreshHost(prevRoom);
      if (rec.roomId) {
        refreshHost(rec.roomId);
        send(ws, { type: 'host', roomId: rec.roomId, cid: roomHosts.get(rec.roomId) || null });
      }
      break;
    }
    case 'leave':
    case 'bye': {
      if (!rec.cid) return;
      if (rec.roomId) {
        broadcast(ws, { type: 'leave', cid: rec.cid, name: rec.name, roomId: rec.roomId, charId: rec.charId, status: rec.status });
      }
      const oldRoom = rec.roomId;
      rec.roomId = null;
      rec.charId = null;
      rec.status = 'lobby';
      if (oldRoom) refreshHost(oldRoom);
      break;
    }
    case 'state': {
      if (!rec.cid || !rec.roomId) return;
      broadcast(ws, { ...msg, type: 'state', cid: rec.cid, name: rec.name, roomId: rec.roomId, charId: rec.charId }, true);
      break;
    }
    case 'hit': {
      if (!rec.cid || !rec.roomId) return;
      const out = { ...msg, type: 'hit', roomId: rec.roomId, from: rec.cid };
      if (!msg.isBot) {
        out.fromName = rec.name;
        out.fromChar = rec.charId || msg.fromChar;
      }
      broadcast(ws, out, true);
      break;
    }
    case 'kill': {
      if (!rec.cid || !rec.roomId) return;
      broadcast(ws, { ...msg, type: 'kill', roomId: rec.roomId }, true);
      break;
    }
    case 'chat': {
      if (!rec.cid || !rec.roomId) return;
      const text = clean(msg.text, 120);
      if (!text) return;
      broadcast(ws, { type: 'chat', cid: rec.cid, name: rec.name, roomId: rec.roomId, text }, true);
      break;
    }
    case 'flash': {
      if (!rec.cid || !rec.roomId) return;
      broadcast(ws, { ...msg, type: 'flash', from: rec.cid, roomId: rec.roomId }, true);
      break;
    }
    // Authoritative match traffic from the room host.
    case 'bots': {
      if (!rec.cid || !rec.roomId) return;
      broadcast(ws, { ...msg, type: 'bots', roomId: rec.roomId }, true);
      break;
    }
    case 'botHit': {
      if (!rec.cid || !rec.roomId) return;
      broadcast(ws, { ...msg, type: 'botHit', cid: rec.cid, name: rec.name, roomId: rec.roomId, charId: rec.charId }, true);
      break;
    }
    case 'botHurt':
    case 'feed':
    case 'matchEnd': {
      if (!rec.cid || !rec.roomId) return;
      broadcast(ws, { ...msg, roomId: rec.roomId }, true);
      break;
    }
    default:
      break;
  }
}

wss.on('connection', (ws) => {
  const rec = { ws, cid: null, name: 'Player', roomId: null, charId: null, status: 'idle', alive: true, msgs: 0, sec: 0 };
  clients.set(ws, rec);

  ws.on('pong', () => { rec.alive = true; });
  ws.on('error', () => { /* handled on close */ });
  ws.on('message', (data, isBinary) => {
    if (isBinary) return;
    let text;
    try { text = data.toString('utf8'); } catch { return; }
    if (text.length > MAX_MSG_BYTES) return;
    let msg;
    try { msg = JSON.parse(text); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    const now = Date.now();
    if (now - rec.sec > 1000) { rec.sec = now; rec.msgs = 0; }
    if (++rec.msgs > 400) return; // simple flood guard
    handleMessage(ws, rec, msg);
  });
  ws.on('close', () => {
    const oldRoom = rec.roomId;
    if (rec.cid && rec.roomId) {
      broadcast(ws, { type: 'leave', cid: rec.cid, name: rec.name, roomId: rec.roomId, charId: rec.charId, status: rec.status });
    }
    clients.delete(ws);
    if (rec.cid && byCid.get(rec.cid) === ws) byCid.delete(rec.cid);
    if (oldRoom) refreshHost(oldRoom);
  });
});

server.on('upgrade', (req, socket, head) => {
  let pathname = '';
  try { pathname = new URL(req.url, 'http://localhost').pathname; } catch { /* */ }
  if (pathname !== '/ws') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

const pingTimer = setInterval(() => {
  for (const [ws, rec] of clients) {
    if (!rec.alive) {
      try { ws.terminate(); } catch { /* */ }
      continue;
    }
    rec.alive = false;
    try { ws.ping(); } catch { /* */ }
  }
}, 30000);

server.listen(PORT, HOST, () => {
  console.log(`King of Shooter server is running on http://${HOST}:${PORT}`);
  console.log(`WebSocket relay: /ws`);
});

function shutdown() {
  clearInterval(pingTimer);
  for (const ws of clients.keys()) {
    try { ws.close(1001, 'server shutdown'); } catch { /* */ }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
