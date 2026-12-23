// Online rooms. The game server (server.js) relays messages between players
// over WebSocket at /ws, so players on different devices and networks share
// the same rooms. If no server is reachable (for example a static preview),
// BroadcastChannel keeps tabs of the same browser in sync as a fallback.
import { CHARACTERS, ROOMS } from './data.js';

const CHANNEL_NAME = 'king-of-shooter-rooms-v1';
const HEARTBEAT_MS = 800;
const STALE_MS = 5200;
const FALLBACK_MS = 1500;
const RECONNECT_MS = 1500;

export class RoomChannel {
  constructor({ clientId, name }) {
    this.clientId = clientId;
    this.name = name;
    this.roomId = null;
    this.charId = null;
    this.status = 'idle';
    this.peers = new Map(); // other players
    this.handlers = new Map();
    this.roomHosts = new Map(); // roomId -> cid of the player that simulates bots
    this.ws = null;
    this.channel = null; // BroadcastChannel fallback
    this._connected = false;
    this._disposed = false;
    this._outbox = [];
    this._mid = 0;
    this._seen = new Map();
    this._reconnectTimer = null;
    this._fallbackTimer = setTimeout(() => { if (!this._connected) this._enableFallback(); }, FALLBACK_MS);

    this._connect();

    this._onUnload = () => {
      this._send({ type: 'bye' });
      try { this.ws?.close(); } catch { /* */ }
    };
    window.addEventListener('beforeunload', this._onUnload);
    window.addEventListener('pagehide', this._onUnload);
    this._send({ type: 'hello', cid: this.clientId, name: this.name });

    this._timer = setInterval(() => {
      this._sendPresence();
      this._prune();
    }, HEARTBEAT_MS);
    this._pruneTimer = setInterval(() => this._prune(), 1500);
  }

  // ---------- transport ----------
  // Pick the WebSocket URL. By default it is the current origin, so a single
  // server that serves both the site and /ws keeps working. When the frontend
  // is hosted on a different site (for example InfinityFree), set VITE_BACKEND_URL
  // at build time to the backend host (for example https://kos.up.railway.app).
  _wsUrl() {
    const backend = (import.meta.env && import.meta.env.VITE_BACKEND_URL)
      ? String(import.meta.env.VITE_BACKEND_URL).trim()
      : '';
    if (backend) {
      let u = backend.replace(/\/+$/, '');
      if (/^https:\/\//i.test(u)) u = u.replace(/^https:\/\//i, 'wss://');
      else if (/^http:\/\//i.test(u)) u = u.replace(/^http:\/\//i, 'ws://');
      else if (!/^wss?:\/\//i.test(u)) {
        const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
        u = `${proto}://${u}`;
      }
      if (!/\/ws$/i.test(u)) u += '/ws';
      return u;
    }
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    return `${proto}://${window.location.host}/ws`;
  }

  _connect() {
    if (this._disposed || this.ws) return;
    let ws;
    try {
      ws = new WebSocket(this._wsUrl());
    } catch {
      this._enableFallback();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      if (this._disposed) { try { ws.close(); } catch { /* */ } return; }
      this._connected = true;
      clearTimeout(this._fallbackTimer);
      this._closeFallback();
      this._flush();
      this._send({ type: 'hello', cid: this.clientId, name: this.name });
      if (this.roomId) this._sendPresence();
    };
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      this._onMessage(msg);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this._connected = false;
      if (this._disposed) return;
      this._enableFallback();
      this._scheduleReconnect();
    };
    ws.onerror = () => { /* onclose runs next */ };
  }

  _scheduleReconnect() {
    if (this._disposed || this._reconnectTimer) return;
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      this._connect();
    }, RECONNECT_MS + Math.floor(Math.random() * 600));
  }

  _enableFallback() {
    if (this.channel || this._disposed) return;
    try {
      if (!('BroadcastChannel' in window)) return;
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (ev) => this._onMessage(ev.data);
      this._flush();
    } catch {
      this.channel = null;
    }
  }

  _closeFallback() {
    const ch = this.channel;
    this.channel = null;
    if (!ch) return;
    try { ch.onmessage = null; ch.close(); } catch { /* */ }
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
    return () => this.handlers.get(type)?.delete(fn);
  }

  emit(type, payload) {
    const set = this.handlers.get(type);
    if (set) for (const fn of set) fn(payload);
  }

  _send(msg) {
    const out = { mid: `${this.clientId}:${++this._mid}`, ...msg };
    const raw = JSON.stringify(out);
    if (this.ws && this.ws.readyState === 1) {
      try { this.ws.send(raw); return; } catch { /* fall through */ }
    }
    if (this.channel) {
      try { this.channel.postMessage(out); return; } catch { /* fall through */ }
    }
    this._outbox.push(raw);
    if (this._outbox.length > 50) this._outbox.shift();
  }

  _flush() {
    while (this._outbox.length) {
      const raw = this._outbox[0];
      try {
        if (this.ws && this.ws.readyState === 1) this.ws.send(raw);
        else if (this.channel) this.channel.postMessage(JSON.parse(raw));
        else break;
      } catch {
        break;
      }
      this._outbox.shift();
    }
  }

  _sendPresence() {
    if (!this.roomId && !this.charId) return;
    this._send({
      type: 'presence', cid: this.clientId, name: this.name,
      roomId: this.roomId, charId: this.charId, status: this.status, ts: Date.now(),
    });
  }

  setName(name) {
    this.name = name;
    this._sendPresence();
  }

  setStatus(status) {
    this.status = status;
    this._sendPresence();
  }

  /** Claim a character in a room. Returns {ok, reason, human}. */
  claim(roomId, charId) {
    const existing = this.rosterFor(roomId).find((r) => r.char.id === charId);
    if (!existing) return { ok: false, reason: 'missing' };
    if (existing.human && !existing.human.isSelf) return { ok: false, reason: 'taken', human: existing.human };
    this.roomId = roomId;
    this.charId = charId;
    this.status = 'lobby';
    this._sendPresence();
    this.emit('change');
    return { ok: true };
  }

  leaveRoom() {
    const old = { cid: this.clientId, name: this.name, roomId: this.roomId, charId: this.charId, status: this.status };
    if (old.roomId) this._send({ type: 'leave', ...old });
    this.roomId = null;
    this.charId = null;
    this.status = 'idle';
    this.emit('change');
    this.emit('selfLeave', old);
  }

  /** All humans in a room, including self. */
  humansInRoom(roomId) {
    const list = [];
    if (this.roomId === roomId && this.charId) {
      list.push({ cid: this.clientId, name: this.name, roomId, charId: this.charId, status: this.status, isSelf: true });
    }
    for (const p of this.peers.values()) {
      if (p.roomId === roomId && p.charId) {
        list.push({ cid: p.cid, name: p.name, roomId: p.roomId, charId: p.charId, status: p.status, isSelf: false });
      }
    }
    return list;
  }

  otherHumansInRoom(roomId) {
    return this.humansInRoom(roomId).filter((h) => !h.isSelf);
  }

  /** Roster of all 10 characters for a room with human ownership. */
  rosterFor(roomId) {
    const humans = this.humansInRoom(roomId);
    return CHARACTERS.map((char) => {
      const human = humans.find((h) => h.charId === char.id) || null;
      return { char, human };
    });
  }

  teamCounts(roomId) {
    const roster = this.rosterFor(roomId);
    const counts = {
      alpha: { humans: 0, bots: 0, total: 0 },
      bravo: { humans: 0, bots: 0, total: 0 },
    };
    for (const r of roster) {
      const c = counts[r.char.team];
      c.total++;
      if (r.human) c.humans++; else c.bots++;
    }
    return counts;
  }

  humanCount(roomId) {
    return this.humansInRoom(roomId).length;
  }

  totalHumansOnline() {
    const set = new Set();
    if (this.roomId && this.charId) set.add(this.clientId);
    for (const p of this.peers.values()) if (p.roomId && p.charId) set.add(p.cid);
    return set.size;
  }

  // ---------- game-time sync ----------
  sendState(state) {
    if (!this.roomId) return;
    this._send({ type: 'state', cid: this.clientId, name: this.name, roomId: this.roomId, charId: this.charId, ...state });
  }

  sendHit(hit) {
    if (!this.roomId) return;
    this._send({ type: 'hit', from: this.clientId, fromName: this.name, roomId: this.roomId, ts: Date.now(), ...hit });
  }

  sendKill(kill) {
    if (!this.roomId) return;
    this._send({ type: 'kill', roomId: this.roomId, ts: Date.now(), ...kill });
  }

  sendChat(text) {
    if (!this.roomId) return;
    this._send({ type: 'chat', cid: this.clientId, name: this.name, roomId: this.roomId, text: String(text || '').slice(0, 120) });
  }

  sendFlash(flash) {
    if (!this.roomId) return;
    this._send({ type: 'flash', from: this.clientId, roomId: this.roomId, ...flash });
  }

  // ---------- host-authoritative match sync ----------
  /** True when this client simulates the bots, clock and score for its room. */
  isHost() {
    if (!this.roomId) return true;
    if (this._connected) {
      const h = this.roomHosts.get(this.roomId);
      if (h) return h === this.clientId;
      return true; // the server has not assigned a host yet
    }
    // Offline fallback: lowest client id among in-game humans wins.
    const humans = this.humansInRoom(this.roomId).filter((h) => (h.isSelf ? this.status : h.status) === 'in-game');
    if (!humans.length) return true;
    return humans.every((h) => h.cid >= this.clientId);
  }

  sendBots(snap) {
    if (!this.roomId) return;
    this._send({ type: 'bots', roomId: this.roomId, ...snap });
  }

  sendBotHit(hit) {
    if (!this.roomId) return;
    this._send({ type: 'botHit', cid: this.clientId, name: this.name, roomId: this.roomId, charId: this.charId, ...hit });
  }

  sendBotHurt(hurt) {
    if (!this.roomId) return;
    this._send({ type: 'botHurt', roomId: this.roomId, ...hurt });
  }

  sendFeed(entry) {
    if (!this.roomId) return;
    this._send({ type: 'feed', roomId: this.roomId, entry });
  }

  sendMatchEnd(reason) {
    if (!this.roomId) return;
    this._send({ type: 'matchEnd', roomId: this.roomId, reason });
  }

  _prune() {
    const now = Date.now();
    let changed = false;
    for (const [cid, p] of this.peers) {
      if (now - p.ts > STALE_MS) {
        this.peers.delete(cid);
        changed = true;
        this.emit('leave', { ...p });
      }
    }
    if (changed) this.emit('change');
  }

  _upsertPeer(msg, isLeave = false) {
    const prev = this.peers.get(msg.cid);
    const next = {
      cid: msg.cid, name: msg.name || 'Player', roomId: msg.roomId || null,
      charId: msg.charId || null, status: msg.status || 'lobby', ts: Date.now(),
    };
    if (isLeave) {
      this.peers.delete(msg.cid);
      this.emit('leave', prev || next);
      this.emit('change');
      return;
    }
    this.peers.set(msg.cid, next);
    if (prev && (prev.roomId !== next.roomId || prev.charId !== next.charId || prev.status !== next.status || prev.name !== next.name)) {
      if (prev.roomId !== next.roomId) this.emit('leave', prev);
      this.emit('change');
    } else if (!prev) {
      this.emit('change');
    }
  }

  _onMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'host') {
      if (msg.roomId) {
        this.roomHosts.set(msg.roomId, msg.cid || null);
        if (msg.roomId === this.roomId) this.emit('host', msg.cid || null);
      }
      return;
    }
    if (msg.cid === this.clientId || msg.from === this.clientId) return;
    if (msg.mid) {
      if (this._seen.has(msg.mid)) return;
      this._seen.set(msg.mid, Date.now());
      if (this._seen.size > 400) {
        const cutoff = Date.now() - 10000;
        for (const [k, t] of this._seen) if (t < cutoff) this._seen.delete(k);
      }
    }
    switch (msg.type) {
      case 'hello':
        this._sendPresence();
        break;
      case 'presence':
        if (msg.cid) this._upsertPeer(msg, false);
        break;
      case 'leave':
      case 'bye':
        if (msg.cid && this.peers.has(msg.cid)) this._upsertPeer(msg, true);
        break;
      case 'claimDenied':
        if (msg.to === this.clientId && msg.roomId === this.roomId && msg.charId === this.charId) {
          this.charId = null;
          this.status = 'lobby';
          this._sendPresence();
          this.emit('claimDenied', msg);
          this.emit('change');
        }
        break;
      case 'state':
        this.emit('state', msg);
        break;
      case 'hit':
        this.emit('hit', msg);
        break;
      case 'kill':
        this.emit('kill', msg);
        break;
      case 'chat':
        this.emit('chat', msg);
        break;
      case 'flash':
        this.emit('flash', msg);
        break;
      case 'bots':
        this.emit('bots', msg);
        break;
      case 'botHit':
        this.emit('botHit', msg);
        break;
      case 'botHurt':
        this.emit('botHurt', msg);
        break;
      case 'feed':
        this.emit('feed', msg);
        break;
      case 'matchEnd':
        this.emit('matchEnd', msg);
        break;
      default:
        break;
    }
  }

  dispose() {
    this._disposed = true;
    clearTimeout(this._fallbackTimer);
    clearTimeout(this._reconnectTimer);
    clearInterval(this._timer);
    clearInterval(this._pruneTimer);
    window.removeEventListener('beforeunload', this._onUnload);
    window.removeEventListener('pagehide', this._onUnload);
    this.leaveRoom();
    try { this.ws?.close(); } catch { /* */ }
    this.ws = null;
    this._closeFallback();
  }
}

export function roomByMap(mapId) {
  return ROOMS.find((r) => r.mapId === mapId) || ROOMS[0];
}
