// King of Shooter — core first-person combat engine.

import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import {
  CHARACTERS, CHAR_BY_ID, MAP_BY_ID, WEAPONS, ARMOR_PRICES, SCORE_LIMIT, MATCH_TIME, MAX_HP,
  RESPAWN_TIME, START_MONEY, MAX_MONEY, BUY_TIME, TEAMS, SPAWN_PROTECT_TIME,
} from './data.js';
import { t } from './i18n.js';
import { buildMap } from './maps.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createWeaponModel, setWeaponShadows } from './weapons.js';
import { createCharacterModel, setCharacterWeapon, updateCharacterRig, triggerRigRecoil, disposeCharacterModel } from './characters.js';
import { Effects, makeFlashTexture } from './effects.js';
import { BotDirector } from './bots.js';
import { raycastColliders, segmentBlocked } from './world.js';
import { clamp, damp, randRange, angleDamp, escapeHtml, icon, formatTime } from './utils.js';

const EYE_STAND = 1.68;
const EYE_CROUCH = 1.08;
const RADIUS = 0.36;
const GRAVITY = 16;
const JUMP_V = 5.25;
const TEAM_CHARS = {
  alpha: CHARACTERS.filter((c) => c.team === 'alpha').map((c) => c.id),
  bravo: CHARACTERS.filter((c) => c.team === 'bravo').map((c) => c.id),
};

const VIEW_BASE = {
  grenade: { x: 0.17, y: -0.19, z: -0.4, scale: 1.0 },
  rifle: { x: 0.16, y: -0.2, z: -0.46, scale: 0.88 },
  smg: { x: 0.16, y: -0.19, z: -0.44, scale: 0.88 },
  pistol: { x: 0.14, y: -0.14, z: -0.38, scale: 0.95 },
  melee: { x: 0.19, y: -0.17, z: -0.34, scale: 1.0 },
};

function spawnYaw(team) { return team === 'alpha' ? 0 : Math.PI; }

// Distance falloff tuned to CS2-style time-to-kill: body shots need 4-6 hits,
// and long-range stray rounds lose enough damage to be survivable.
function falloffFactor(weapon, dist) {
  const k = clamp(1 - dist / (weapon.range * 1.15), 0, 1);
  return Math.max(0.38, weapon.falloff * (0.58 + 0.42 * k));
}

export class Game {
  constructor(opts) {
    this.container = opts.container;
    this.audio = opts.audio;
    this.settings = { ...opts.settings };
    this.channel = opts.channel;
    this.room = opts.room;
    this.charId = opts.charId;
    this.playerName = opts.playerName || 'Player';
    this.envMap = opts.envMap || null;
    this.hooks = opts.hooks || {};
    this.clientId = this.channel.clientId;
    this.localChar = CHAR_BY_ID[this.charId] || CHARACTERS[0];
    this.localTeam = this.localChar.team;
    this.enemyTeam = this.localTeam === 'alpha' ? 'bravo' : 'alpha';
    this.mapDef = MAP_BY_ID[this.room.mapId] || MAP_BY_ID.city;
    this.running = false;
    this.stopping = false;
    this.matchOver = false;
    this.buyOpen = false;
    this.chatOpen = false;
    this.locked = false;
    this.keys = new Set();
    this.mouseDown = false;
    this.now = 0;
    this._hudT = 0;
    this._netT = 0;
    this._snapT = 0;
    this._labelT = 0;
    this._recoilRecover = 0;
    this.bots = new Map();
    this.remotes = new Map();
    this.pickups = [];
    this.grenades = [];
    this._throw = null;
    this.flashStart = -99;
    this.flashUntil = -99;
    this.flashDur = 1;
    this.flashPeak = 0;
    this._unsubs = [];
    this._domListeners = [];
    this._shake = 0;
    this._swayX = 0;
    this._swayY = 0;
    this._stepDist = 0;
    this._lastHud = null;
    this.score = { alpha: 0, bravo: 0 };
    this.timeLeft = MATCH_TIME;
    this.matchResult = null;
    this._weaponViewModel = null;
    this._weaponId = null;
    this._muzzleFlashT = 0;
    this._scopeFov = null;
    this._buyBound = false;
    this._flashTex = makeFlashTexture();
    this._handGeo = null;
    this._decalAcc = 0;
    this.softLock = false;
    this._lockFails = 0;
    this._lastLockFail = 0;
    this.lastClientX = null;
    this.lastClientY = null;
  }

  emit(type, payload) {
    const fn = this.hooks[type];
    if (typeof fn === 'function') fn(payload);
  }

  // =======================================================================
  // Lifecycle
  // =======================================================================
  start() {
    const { container, mapDef } = this;
    this.world = buildMap(mapDef.id, { quality: this.settings.quality, envMap: this.envMap });
    this.scene = this.world.scene;
    this.camera = new THREE.PerspectiveCamera(this.settings.fov || 82, 16 / 9, 0.045, 520);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.settings.quality === 'low' ? 1 : this.settings.quality === 'medium' ? 1.3 : 1.75));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = mapDef.id === 'cemetery' ? 1.3 : mapDef.id === 'hospital' ? 1.16 : mapDef.id === 'city' ? 1.2 : 1.02;
    this.renderer.shadowMap.enabled = this.settings.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = 'game-canvas';
    container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.labelRenderer.domElement.className = 'label-layer';
    container.appendChild(this.labelRenderer.domElement);

    this.viewGroup = new THREE.Group();
    this.camera.add(this.viewGroup);
    this.muzzleLight = new THREE.PointLight(0xffc880, 0, 8, 2);
    this.muzzleLight.position.set(0.2, -0.1, -0.9);
    this.camera.add(this.muzzleLight);
    this.effects = new Effects(this.scene);
    this.botDirector = new BotDirector(this);

    // Player state.
    this.player = {
      isPlayer: true, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0,
      onGround: true, crouching: false, eyeHeight: EYE_STAND, hp: MAX_HP, armor: 0, helmet: false,
      money: START_MONEY, kills: 0, deaths: 0, headshots: 0, alive: true, respawnAt: 0, streak: 0,
      slots: { primary: null, secondary: null, melee: null, grenade: null }, currentSlot: 'secondary', lastSlot: 'melee',
      spawnProtectUntil: 0,
      scoped: false, scopeLevel: 0, reloading: false, reloadStart: 0, reloadEnd: 0,
      fireCooldown: 0, drawEnd: 0, inspectT: 0, bloom: 0, buyT: 0, slotIndex: TEAM_CHARS[this.localTeam].indexOf(this.charId),
      sprintLock: false, aliveTime: 0, lastHurtT: -99,
    };

    this.spawnPlayer(true);
    this.createRosterEntities();

    // Networking and input listeners.
    this.bindChannel();
    this.bindInput();
    this._resize = () => this.resize();
    window.addEventListener('resize', this._resize);
    try {
      if ('ResizeObserver' in window && container) {
        this._ro = new ResizeObserver(() => this.resize());
        this._ro.observe(container);
      }
    } catch { /* ignore */ }

    this.running = true;
    this._last = performance.now();
    this._loop = (ts) => this.frame(ts);
    this.raf = requestAnimationFrame(this._loop);
    // Keep broadcasting state even when this tab is in the background (rAF pauses there).
    this._netInterval = setInterval(() => {
      if (this.running && !this.stopping && !this.matchOver && this.channel.roomId === this.room.id) this.sendNetState();
    }, 105);
    // The host keeps the match running while its tab is hidden (rAF pauses there).
    this._hostTick = setInterval(() => {
      if (!this.running || this.stopping || this.matchOver || !document.hidden || !this.isHostNow()) return;
      this.update(0.05);
    }, 100);
    this.audio.setAmbient(mapDef.id);
    this.channel.setStatus('in-game');
    this.sendNetState(true);
    this.emit('started');
    // Try to capture the mouse right away; if the browser declines, UI asks for a click.
    setTimeout(() => {
      if (!this.running) return;
      this.requestLock().catch(() => {});
    }, 30);
  }

  stop(leaveRoom = false) {
    if (this.stopping) return;
    this.stopping = true;
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    if (this._netInterval) { clearInterval(this._netInterval); this._netInterval = null; }
    if (this._hostTick) { clearInterval(this._hostTick); this._hostTick = null; }
    this.unsuppressUnlock = true;
    if (document.pointerLockElement === this.renderer?.domElement) {
      try { document.exitPointerLock(); } catch { /* ignore */ }
    }
    for (const [ev, fn, target] of this._domListeners) (target || window).removeEventListener(ev, fn);
    this._domListeners.length = 0;
    for (const un of this._unsubs) { try { un(); } catch { /* ignore */ } }
    this._unsubs.length = 0;
    window.removeEventListener('resize', this._resize);
    try { this._ro?.disconnect(); } catch { /* ignore */ }
    this.audio.setAmbient(null);
    this.audio.stopAmbient?.();
    for (const bot of this.bots.values()) { if (bot.label?.element?.parentNode) bot.label.element.parentNode.removeChild(bot.label.element); disposeCharacterModel(bot.rig); }
    for (const r of this.remotes.values()) { if (r.label?.element?.parentNode) r.label.element.parentNode.removeChild(r.label.element); disposeCharacterModel(r.rig); }
    this.bots.clear(); this.remotes.clear();
    for (const p of this.pickups) { this.scene?.remove(p.mesh); }
    this.pickups.length = 0;
    for (const g of this.grenades) { this.scene?.remove(g.mesh); g.mesh?.traverse?.((o) => { if (o.isMesh) o.geometry?.dispose?.(); }); }
    this.grenades.length = 0;
    this._throw = null;
    this.effects?.dispose();
    this.world?.dispose();
    // Dispose renderer and DOM.
    this.renderer?.dispose();
    this.renderer?.domElement?.remove();
    this.labelRenderer?.domElement?.remove();
    if (this.labelRenderer) {
      for (const el of Array.from(this.labelRenderer.domElement?.children || [])) el.remove();
    }
    this.container?.querySelectorAll('.nameplate').forEach((el) => el.remove());
    this.container?.querySelectorAll('.game-canvas, .label-layer').forEach((el) => el.remove());
    if (this.channel.roomId === this.room.id && this.channel.charId === this.charId) this.channel.setStatus('lobby');
    if (leaveRoom) this.channel.leaveRoom();
    this.world = null;
  }

  resize() {
    if (!this.running) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
  }

  applySettings(settings) {
    this.settings = { ...settings };
    this.audio.updateSettings(settings);
    if (this.renderer) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.quality === 'low' ? 1 : settings.quality === 'medium' ? 1.3 : 1.75));
      if (this.world?.sun) this.world.sun.castShadow = settings.quality !== 'low';
    }
  }

  // =======================================================================
  // Entities & labels
  // =======================================================================
  makeLabel(entity) {
    const div = document.createElement('div');
    const label = new CSS2DObject(div);
    label.position.set(0, entity.char.height + 0.24, 0);
    label.center.set(0.5, 1);
    entity.rig.root.add(label);
    entity.label = label;
    entity.labelEl = div;
    this.updateLabel(entity);
  }

  updateLabel(entity) {
    if (!entity.labelEl) return;
    const bot = entity.isBot;
    entity.labelEl.className = `nameplate team-${entity.team} ${bot ? 'is-bot' : 'is-human'}`;
    entity.labelEl.innerHTML = `<span class="np-icon">${icon(bot ? 'bot' : 'human')}</span><span class="np-name">${escapeHtml(entity.char.name)}</span>${!bot && entity.handle ? `<span class="np-handle">${escapeHtml(entity.handle)}</span>` : ''}`;
  }

  makeEntityRig(entity) {
    const rig = createCharacterModel(entity.char.id);
    rig.root.position.copy(entity.pos);
    rig.root.rotation.y = entity.yaw;
    this.scene.add(rig.root);
    entity.rig = rig;
    this.makeLabel(entity);
  }

  addBot(char, spawnOverride = null) {
    const slot = TEAM_CHARS[char.team].indexOf(char.id);
    const sp = this.world.spawns[char.team][slot % 5] || new THREE.Vector3();
    const pos = spawnOverride ? spawnOverride.clone() : sp.clone();
    const bot = {
      id: char.id, char, team: char.team, name: char.name, handle: null, isBot: true, isRemote: false, isPlayer: false,
      slotIndex: slot, pos, yaw: spawnYaw(char.team), hp: MAX_HP, armor: 0, helmet: false, alive: true,
      money: START_MONEY, kills: 0, deaths: 0, headshots: 0, respawnAt: 0, weaponId: 'glock', primaryId: null,
      lastShotT: -99, lastHurtT: -99, lastSeenT: -99, killedBy: null,
    };
    this.makeEntityRig(bot);
    this.bots.set(char.id, bot);
    this.botDirector.onBotSpawned(bot, true);
    return bot;
  }

  addRemoteEntity(char, human, posOverride = null) {
    const slot = TEAM_CHARS[char.team].indexOf(char.id);
    const sp = this.world.spawns[char.team][slot % 5] || new THREE.Vector3();
    const pos = posOverride ? posOverride.clone() : sp.clone();
    const ent = {
      id: char.id, char, team: char.team, name: human.name || 'Player', handle: human.name || 'Player', cid: human.cid,
      isBot: false, isRemote: true, isPlayer: false, slotIndex: slot, pos, yaw: spawnYaw(char.team), hp: MAX_HP, armor: 0, helmet: false,
      alive: true, kills: 0, deaths: 0, headshots: 0, money: 0, weaponId: null, hasState: false, targetPos: pos.clone(), targetYaw: spawnYaw(char.team),
      pitch: 0, deadT: 0, lastShotT: -99, moveSpeed: 0, labelVisible: true, status: human.status || 'lobby', respawnAt: 0,
    };
    this.makeEntityRig(ent);
    this.remotes.set(char.id, ent);
    return ent;
  }

  createRosterEntities() {
    const humans = this.channel.humansInRoom(this.room.id).filter((h) => !h.isSelf);
    for (const char of CHARACTERS) {
      if (char.id === this.charId) continue;
      const h = humans.find((x) => x.charId === char.id);
      if (h) this.addRemoteEntity(char, h); else this.addBot(char);
    }
  }

  removeRig(entity) {
    if (entity.labelEl?.parentNode) entity.labelEl.parentNode.removeChild(entity.labelEl);
    if (entity.rig) {
      disposeCharacterModel(entity.rig);
      entity.rig = null;
    }
    entity.label = null; entity.labelEl = null;
  }

  convertBotToRemote(charId, human) {
    const bot = this.bots.get(charId);
    if (!bot) return;
    const pos = bot.pos.clone();
    this.bots.delete(charId);
    this.removeRig(bot);
    this.addRemoteEntity(CHAR_BY_ID[charId], human, pos);
  }

  convertRemoteToBot(charId, atPos = null, wasAlive = true) {
    const remote = this.remotes.get(charId);
    if (!remote) return;
    const usePos = wasAlive && atPos && this.canStandAt(atPos.x, atPos.z, RADIUS) ? atPos.clone() : null;
    const yaw = remote.yaw;
    this.remotes.delete(charId);
    this.removeRig(remote);
    const bot = this.addBot(CHAR_BY_ID[charId], usePos);
    if (usePos) {
      bot.pos.copy(usePos); bot.yaw = yaw; bot.aimYaw = yaw;
      bot.rig.root.position.copy(bot.pos); bot.rig.root.rotation.y = yaw;
    }
  }

  reconcileRoster() {
    if (!this.running || this.stopping || this.matchOver) return;
    const humans = this.channel.humansInRoom(this.room.id).filter((h) => !h.isSelf);
    // New humans replace bots.
    for (const h of humans) {
      if (h.charId === this.charId || !CHAR_BY_ID[h.charId]) continue;
      if (!this.remotes.has(h.charId)) this.convertBotToRemote(h.charId, h);
      else {
        const r = this.remotes.get(h.charId);
        if (r.cid !== h.cid || r.handle !== h.name) { r.cid = h.cid; r.handle = h.name; r.name = h.name || 'Player'; r.status = h.status; this.updateLabel(r); }
      }
    }
    // Humans that are gone are replaced by bots.
    for (const r of Array.from(this.remotes.values())) {
      if (!humans.some((h) => h.charId === r.id && h.cid === r.cid)) this.convertRemoteToBot(r.id, r.pos, r.alive);
    }
  }

  // =======================================================================
  // Networking (cross-tab humans)
  // =======================================================================
  bindChannel() {
    this._unsubs.push(this.channel.on('change', () => this.reconcileRoster()));
    this._unsubs.push(this.channel.on('leave', (peer) => {
      if (!this.running || this.stopping) return;
      if (peer.roomId === this.room.id) this.reconcileRoster();
    }));
    this._unsubs.push(this.channel.on('state', (msg) => this.onRemoteState(msg)));
    this._unsubs.push(this.channel.on('hit', (msg) => this.onRemoteHit(msg)));
    this._unsubs.push(this.channel.on('kill', (msg) => this.onRemoteKill(msg)));
    this._unsubs.push(this.channel.on('chat', (msg) => {
      if (!this.running || this.stopping || msg.roomId !== this.room.id || msg.cid === this.clientId) return;
      const text = String(msg.text || '').trim().slice(0, 120);
      if (!text) return;
      this.emit('chat', { isBot: false, name: msg.name || 'Player', text });
    }));
    this._unsubs.push(this.channel.on('flash', (msg) => {
      if (!this.running || this.stopping || msg.roomId !== this.room.id || msg.from === this.clientId) return;
      const w = WEAPONS[msg.weaponId] || WEAPONS.flashbang;
      if (w.id !== 'flashbang') return;
      this.applyPlayerFlash(new THREE.Vector3(msg.x, msg.y, msg.z), w);
    }));
    // Host-authoritative match sync.
    this._unsubs.push(this.channel.on('bots', (msg) => this.onBotSnapshot(msg)));
    this._unsubs.push(this.channel.on('botHit', (msg) => this.onBotHitRequest(msg)));
    this._unsubs.push(this.channel.on('botHurt', (msg) => this.onBotHurt(msg)));
    this._unsubs.push(this.channel.on('feed', (msg) => this.onNetFeed(msg)));
    this._unsubs.push(this.channel.on('matchEnd', (msg) => this.onNetMatchEnd(msg)));
  }

  sendNetState(force = false) {
    if (!this.running || this.stopping) return;
    if (this.channel.roomId !== this.room.id) return;
    const p = this.player;
    this.channel.sendState({
      charId: this.charId, team: this.localTeam, x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2),
      yaw: +p.yaw.toFixed(3), pitch: +p.pitch.toFixed(3), hp: Math.round(p.hp), alive: p.alive,
      weaponId: this.currentWeaponId(), moving: p.alive && Math.hypot(p.vel.x, p.vel.z) > 0.6,
      kills: p.kills, deaths: p.deaths, headshots: p.headshots, money: p.money,
    });
  }

  onRemoteState(msg) {
    if (!this.running || this.stopping || msg.roomId !== this.room.id) return;
    if (msg.cid === this.clientId || msg.charId === this.charId) return;
    const char = CHAR_BY_ID[msg.charId];
    if (!char) return;
    let r = this.remotes.get(msg.charId);
    if (!r) {
      const humans = this.channel.humansInRoom(this.room.id).filter((h) => !h.isSelf);
      if (!humans.some((h) => h.charId === msg.charId && h.cid === msg.cid)) return;
      this.convertBotToRemote(msg.charId, { cid: msg.cid, name: msg.name || 'Player', status: 'in-game' });
      r = this.remotes.get(msg.charId);
      if (!r) return;
    }
    if (r.cid !== msg.cid) return;
    r.hasState = true;
    r.targetPos.set(msg.x, 0, msg.z);
    r.targetYaw = msg.yaw || 0;
    r.pitch = msg.pitch || 0;
    r.hp = msg.hp ?? r.hp;
    if (msg.kills !== undefined) r.kills = msg.kills;
    if (msg.deaths !== undefined) r.deaths = msg.deaths;
    if (msg.headshots !== undefined) r.headshots = msg.headshots;
    if (msg.money !== undefined) r.money = msg.money;
    r.moveSpeed = msg.moving ? 4.0 : 0;
    if (msg.name) r.name = msg.name;
    // Weapon model sync.
    if (msg.weaponId && msg.weaponId !== r.weaponId && WEAPONS[msg.weaponId]) {
      r.weaponId = msg.weaponId;
      const model = createWeaponModel(msg.weaponId);
      setCharacterWeapon(r.rig, model, msg.weaponId);
    }
    if (msg.alive !== undefined) {
      const wasAlive = r.alive;
      r.alive = !!msg.alive;
      if (!r.alive && wasAlive) { r.deadT = 0; r.label.visible = false; r.rig.root.visible = true; }
      if (r.alive && !wasAlive) { r.deadT = 0; r.rig.root.visible = true; r.rig.root.rotation.x = 0; r.pos.copy(r.targetPos); r.label.visible = true; }
    }
    if (!Number.isFinite(r.pos.x)) r.pos.copy(r.targetPos);
  }

  onRemoteHit(msg) {
    if (!this.running || this.stopping || msg.roomId !== this.room.id) return;
    const p = this.player;
    if (msg.to !== this.clientId || !p.alive) return;
    if (this.now < (p.spawnProtectUntil || 0)) return;
    if (msg.fromTeam === this.localTeam) return;
    const weapon = WEAPONS[msg.weaponId] || WEAPONS.usp;
    const raw = (Number(msg.dmg) || 0) * (msg.headshot ? weapon.headMult : 1);
    const finalDmg = this.applyPlayerArmor(raw, weapon, !!msg.headshot);
    const botKiller = !!msg.isBot;
    this.hurtPlayer(finalDmg, msg.fromName || (botKiller ? 'Bot' : 'Player'), msg.fromChar || '', msg.fromTeam || this.enemyTeam, msg.weaponId, !!msg.headshot, botKiller ? { id: msg.fromChar, isBot: true } : { cid: msg.from, isBot: false }, null);
    if (p.hp <= 0) {
      this.finishPlayerDeath({
        weaponId: msg.weaponId, headshot: !!msg.headshot, attackerName: msg.fromName || 'Player',
        attackerChar: msg.fromChar || '', attackerTeam: msg.fromTeam || this.enemyTeam,
        attackerId: botKiller ? (msg.fromChar || '') : msg.from, isBot: botKiller,
      });
      this.channel.sendKill({
        killerId: botKiller ? (msg.fromChar || '') : msg.from, killerName: msg.fromName || 'Player', killerChar: msg.fromChar || '', killerTeam: msg.fromTeam || this.enemyTeam,
        killerIsBot: botKiller, victimId: this.clientId, victimName: this.localChar.name, victimChar: this.charId, victimTeam: this.localTeam, victimIsBot: false,
        weaponId: msg.weaponId, headshot: !!msg.headshot,
      });
    }
  }

  onRemoteKill(msg) {
    if (!this.running || this.stopping || msg.roomId !== this.room.id) return;
    this.handleNetworkKill(msg);
  }

  handleNetworkKill(msg) {
    const killerIsBot = !!msg.killerIsBot;
    const victimIsBot = !!msg.victimIsBot;
    const localIsKiller = !killerIsBot && msg.killerId === this.clientId;
    const localIsVictim = !victimIsBot && msg.victimId === this.clientId;
    const weapon = WEAPONS[msg.weaponId] || WEAPONS.usp;
    const killerTeam = msg.killerTeam === 'alpha' || msg.killerTeam === 'bravo' ? msg.killerTeam : this.enemyTeam;
    this.addScore(killerTeam, 1);
    const killerName = localIsKiller ? this.localChar.name : (msg.killerName || CHAR_BY_ID[msg.killerChar]?.name || 'Player');
    const victimName = localIsVictim ? this.localChar.name : (msg.victimName || CHAR_BY_ID[msg.victimChar]?.name || 'Player');
    const entry = {
      killerName, killerChar: msg.killerChar || '', killerTeam, victimName, victimChar: msg.victimChar || '',
      victimTeam: msg.victimTeam || CHAR_BY_ID[msg.victimChar]?.team || '',
      weaponId: msg.weaponId, headshot: !!msg.headshot, isLocalKiller: localIsKiller, isLocalVictim: localIsVictim,
      killerIsBot, victimIsBot, killerHandle: msg.killerName || '',
    };
    this.emit('killfeed', entry);
    if (localIsKiller) {
      this.player.kills++;
      if (msg.headshot) this.player.headshots++;
      const reward = weapon.killReward ?? 300;
      this.player.money = Math.min(MAX_MONEY, this.player.money + reward);
      this.audio.playKillConfirm();
      this.emit('hitmarker', { headshot: !!msg.headshot, kill: true });
      this.emit('localKill', { victimName, victimChar: msg.victimChar, victimTeam: entry.victimTeam, weaponId: msg.weaponId, headshot: !!msg.headshot, reward });
    } else {
      // Keep the local scoreboard coherent for other players and bots.
      if (killerIsBot) {
        const kb = this.bots.get(msg.killerChar);
        if (kb) { kb.kills = (kb.kills || 0) + 1; if (msg.headshot) kb.headshots = (kb.headshots || 0) + 1; }
      } else if (msg.killerChar) {
        const kr = this.remotes.get(msg.killerChar);
        if (kr) { kr.kills = (kr.kills || 0) + 1; if (msg.headshot) kr.headshots = (kr.headshots || 0) + 1; }
      }
      if (victimIsBot) {
        const vb = this.bots.get(msg.victimChar);
        if (vb) vb.deaths = (vb.deaths || 0) + 1;
      } else if (msg.victimChar) {
        const vr = this.remotes.get(msg.victimChar);
        if (vr) vr.deaths = (vr.deaths || 0) + 1;
      }
    }
    if (localIsVictim) {
      if (this.player.alive) this.dieToRemote(msg, weapon);
      this.emit('localVictimFeed', entry);
    }
    this.checkMatchEnd();
  }

  dieToRemote(msg, weapon) {
    const p = this.player;
    if (!p.alive) return;
    p.hp = 0; p.alive = false; p.deaths++; p.respawnAt = this.now + RESPAWN_TIME;
    p.spawnProtectUntil = 0; this.flashUntil = -99; this.flashPeak = 0;
    this._throw = null;
    p.reloading = false; p.scoped = false; p.scopeLevel = 0; p.inspectT = 0;
    this.mouseDown = false;
    this.dropPrimaryOnDeath();
    this.audio.playDeath();
    this.emit('scope', { active: false });
    this.emit('localDeath', {
      killerName: msg.killerName || 'Player', killerChar: msg.killerChar || '', killerTeam: msg.killerTeam || this.enemyTeam,
      weaponId: msg.weaponId, headshot: !!msg.headshot, isBot: false, reward: weapon.killReward ?? 300,
    });
    this.checkMatchEnd();
  }

  // =======================================================================
  // Player spawning, weapons & inventory
  // =======================================================================
  spawnPlayer(initial = false) {
    const p = this.player;
    const team = this.localTeam;
    const sp = this.world.spawns[team][p.slotIndex % 5] || new THREE.Vector3(0, 0, 0);
    p.pos.copy(sp); p.pos.y = 0; p.vel.set(0, 0, 0);
    p.yaw = spawnYaw(team); p.pitch = 0;
    p.onGround = true; p.crouching = false; p.eyeHeight = EYE_STAND;
    p.hp = MAX_HP; p.armor = 0; p.helmet = false; p.alive = true; p.respawnAt = 0;
    p.spawnProtectUntil = this.now + SPAWN_PROTECT_TIME;
    this.flashStart = -99; this.flashUntil = -99; this.flashPeak = 0;
    p.scoped = false; p.scopeLevel = 0; p.reloading = false; p.bloom = 0; p.fireCooldown = 0; p.inspectT = 0;
    p.buyT = this.now + BUY_TIME;
    p.aliveTime = 0;
    p.lastHurtT = -99;
    this._throw = null;
    if (initial) { p.money = START_MONEY; p.kills = 0; p.deaths = 0; p.headshots = 0; }
    const pistol = team === 'alpha' ? 'glock' : 'usp';
    const pw = WEAPONS[pistol];
    p.slots = {
      primary: null,
      secondary: { id: pistol, ammo: pw.mag, reserve: pw.reserve },
      melee: { id: 'knife', ammo: Infinity, reserve: 0 },
      grenade: null,
    };
    p.currentSlot = 'secondary'; p.lastSlot = 'melee';
    p.drawEnd = this.now + pw.drawTime;
    this.switchViewWeapon(pistol, true);
    this.viewGroup.visible = true;
    this.mouseDown = false;
    this.emit('scope', { active: false });
    if (!initial) this.emit('respawn', {});
  }

  currentWeaponId() {
    const p = this.player;
    return p.slots[p.currentSlot]?.id || 'knife';
  }

  currentWeapon() { return WEAPONS[this.currentWeaponId()] || WEAPONS.knife; }
  currentInstance() { return this.player.slots[this.player.currentSlot]; }

  switchViewWeapon(weaponId, silent = false) {
    if (this._weaponId === weaponId && this._weaponViewModel) return;
    if (this._weaponViewModel) {
      this.viewGroup.remove(this._weaponViewModel);
      this._weaponViewModel.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); });
    }
    const w = WEAPONS[weaponId] || WEAPONS.knife;
    const model = createWeaponModel(weaponId);
    setWeaponShadows(model, false);
    const base = VIEW_BASE[w.category === 'grenade' ? 'grenade' : w.category === 'pistol' ? 'pistol' : w.category === 'melee' ? 'melee' : w.category === 'smg' ? 'smg' : 'rifle'];
    model.scale.setScalar(base.scale);
    // Muzzle flash sprite.
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._flashTex, color: 0xffd9a2, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false }));
    sprite.position.copy(model.userData.muzzle);
    sprite.scale.setScalar(0.75);
    sprite.visible = false;
    model.add(sprite);
    this._muzzleSprite = sprite;
    // Simple gloved hands and forearms.
    this.addViewHands(model, weaponId, w);
    this.viewGroup.add(model);
    this._weaponViewModel = model;
    this._weaponId = weaponId;
    this._vp = { x: base.x, y: base.y, z: base.z };
    this._viewUserData = model.userData;
    this._vBase = base;
    if (!silent) this.audio.playReloadStep(w.melee ? 'equip' : 'draw', { gain: 0.8 });
  }

  // Proper first-person arms: gloved hands wrap the grip and handguard, and
  // forearms + sleeves run continuously from each wrist down to the screen
  // corners so there are no gaps or bent/broken limbs.
  addViewHands(model, weaponId, w) {
    if (!this._handMats) {
      this._handMats = {
        glove: new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.78, metalness: 0.04 }),
        gloveHi: new THREE.MeshStandardMaterial({ color: 0x2e3239, roughness: 0.72, metalness: 0.08 }),
        palm: new THREE.MeshStandardMaterial({ color: 0x191c21, roughness: 0.86, metalness: 0.02 }),
        sleeve: new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.94, metalness: 0.0 }),
        cuff: new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.9, metalness: 0.02 }),
      };
    }
    const MATS = this._handMats;
    const up = new THREE.Vector3(0, 1, 0);
    // A tapered limb segment between two points in weapon-local space.
    const seg = (parent, from, to, rFrom, rTo, mat, radial = 12) => {
      const dir = new THREE.Vector3().subVectors(to, from);
      const len = dir.length();
      if (len < 1e-4) return null;
      const geo = new THREE.CylinderGeometry(rTo, rFrom, len, radial, 1);
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(from).addScaledVector(dir, 0.5);
      m.quaternion.setFromUnitVectors(up, dir.clone().normalize());
      m.castShadow = false; m.receiveShadow = false;
      parent.add(m);
      return m;
    };
    const joint = (parent, at, r, mat) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
      m.position.copy(at); m.castShadow = false; parent.add(m); return m;
    };
    const rbox = (parent, wd, ht, dp, rad, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(wd, ht, dp, 2, Math.min(rad, wd * 0.45, ht * 0.45, dp * 0.45)), mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = false; parent.add(m); return m;
    };
    // A gloved hand gripping a handle. Local -Z is forward, fingers curl around
    // the front of the grip and the thumb wraps across from the side.
    const makeHand = (at, side = 1, roll = 0, scale = 1) => {
      const g = new THREE.Group();
      g.position.copy(at);
      g.rotation.set(0, 0, roll);
      g.scale.setScalar(scale);
      model.add(g);
      // Palm / back of glove.
      rbox(g, 0.074, 0.086, 0.062, 0.02, MATS.glove, 0, -0.004, 0.012, 0.08, 0, 0);
      rbox(g, 0.05, 0.04, 0.058, 0.012, MATS.gloveHi, 0, 0.028, 0.028, 0.08, 0, 0);
      // Four curled fingers across the front of the grip.
      for (let i = 0; i < 4; i++) {
        const fy = 0.027 - i * 0.021;
        const fg = new THREE.Mesh(new THREE.CapsuleGeometry(0.0105, 0.036, 3, 8), MATS.glove);
        fg.rotation.x = Math.PI / 2;
        fg.rotation.z = side * -0.35;
        fg.position.set(side * 0.026, fy, -0.028);
        g.add(fg);
        // Finger tip curling back around the grip.
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 8, 6), MATS.glove);
        tip.position.set(side * -0.006, fy, -0.046);
        g.add(tip);
      }
      // Thumb wrapping across the top/side.
      const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.04, 3, 8), MATS.gloveHi);
      th.rotation.x = 1.05; th.rotation.z = side * 0.55;
      th.position.set(side * -0.028, 0.022, -0.008);
      g.add(th);
      // Wrist cuff.
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.038, 0.055, 12), MATS.cuff);
      cuff.position.set(0, -0.012, 0.072); cuff.rotation.x = 1.15; cuff.rotation.z = side * -0.12;
      g.add(cuff);
      return g;
    };
    // Build a complete arm from a wrist position toward a shoulder point well
    // off-screen. The forearm and upper-arm sleeve overlap at the elbow so the
    // limb is always continuous.
    const makeArm = (wrist, elbow, shoulder, side) => {
      // Forearm (wrist -> elbow), tapered toward the wrist.
      seg(model, wrist, elbow, 0.043, 0.062, MATS.sleeve, 14);
      // Sleeve cuff band at the wrist.
      const cuffDir = new THREE.Vector3().subVectors(elbow, wrist).normalize();
      const cuffAt = new THREE.Vector3().copy(wrist).addScaledVector(cuffDir, 0.035);
      seg(model, new THREE.Vector3().copy(wrist).addScaledVector(cuffDir, 0.01), cuffAt, 0.047, 0.05, MATS.cuff, 14);
      joint(model, elbow, 0.064, MATS.sleeve);
      // Upper arm sleeve (elbow -> shoulder), slightly thicker.
      seg(model, elbow, shoulder, 0.064, 0.078, MATS.sleeve, 14);
      // Rolled sleeve seam for extra depth.
      const mid = new THREE.Vector3().copy(elbow).lerp(shoulder, 0.42);
      seg(model, new THREE.Vector3().copy(mid).addScaledVector(cuffDir, -0.012), new THREE.Vector3().copy(mid).addScaledVector(cuffDir, 0.014), 0.069, 0.071, MATS.gloveHi, 14);
      void side;
    };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    if (w.category === 'pistol') {
      // Two-hand pistol grip: right hand on the grip, left hand cupping it.
      const rw = V(0.0, -0.072, 0.055);
      const lw = V(-0.024, -0.086, 0.052);
      makeHand(rw, 1, 0.06, 1.0);
      makeHand(lw, -1, 0.22, 0.96);
      makeArm(rw, V(0.11, -0.26, 0.32), V(0.3, -0.55, 0.66), 1);
      makeArm(lw, V(-0.13, -0.29, 0.26), V(-0.34, -0.56, 0.58), -1);
    } else if (w.category === 'melee') {
      // One-hand knife grip.
      const rw = V(0.0, -0.005, 0.035);
      makeHand(rw, 1, 0.1, 0.98);
      makeArm(rw, V(0.11, -0.22, 0.22), V(0.3, -0.48, 0.58), 1);
    } else if (w.category === 'grenade') {
      // Right hand cradles the grenade from below and behind. Four fingers wrap
      // around the shell from the right side, the thumb lies across the safety
      // lever near the fuse, and the forearm comes up from the lower right.
      const hand = new THREE.Group();
      hand.position.set(0.0, -0.014, 0.024);
      hand.rotation.set(-0.10, 0.16, -0.14);
      model.add(hand);
      // Palm and back of the glove behind the grenade body.
      rbox(hand, 0.08, 0.078, 0.036, 0.016, MATS.glove, 0, 0.014, 0.056, -0.06, 0, 0);
      // Armoured knuckle pad and finger-base guards on the back of the hand.
      rbox(hand, 0.064, 0.026, 0.016, 0.008, MATS.gloveHi, 0, 0.044, 0.068, -0.12, 0, 0);
      for (let i = 0; i < 4; i++) {
        const y = 0.066 - i * 0.022;
        const reach = i === 3 ? 0.86 : i === 2 ? 0.96 : 1;
        // Knuckle at the side of the shell, mid joint on the front, tip curled in.
        const p0 = V(0.040, y, 0.030);
        const p1 = V(0.026 * reach, y - 0.002, -0.014 * reach);
        const p2 = V(0.002, y - 0.004, -0.043 * reach);
        const guard = new THREE.Mesh(new RoundedBoxGeometry(0.022, 0.022, 0.022, 2, 0.007), MATS.gloveHi);
        guard.position.copy(p0); guard.position.z += 0.004; hand.add(guard);
        seg(hand, p0, p1, 0.0112, 0.0104, MATS.glove, 10);
        seg(hand, p1, p2, 0.0104, 0.0092, MATS.glove, 10);
        joint(hand, p1, 0.0108, MATS.glove);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0102, 10, 8), MATS.gloveHi);
        tip.position.copy(p2); tip.scale.set(1.0, 0.95, 1.12); hand.add(tip);
      }
      // Thumb: rises from the palm and presses down on the fuse lever.
      const t0 = V(-0.036, 0.036, 0.042);
      const t1 = V(-0.044, 0.078, 0.014);
      const t2 = V(-0.020, 0.106, -0.012);
      seg(hand, t0, t1, 0.0145, 0.0128, MATS.glove, 10);
      seg(hand, t1, t2, 0.0128, 0.0110, MATS.gloveHi, 10);
      joint(hand, t0, 0.0155, MATS.glove);
      joint(hand, t1, 0.0135, MATS.glove);
      const thumbTip = new THREE.Mesh(new THREE.SphereGeometry(0.0112, 10, 8), MATS.gloveHi);
      thumbTip.position.copy(t2); thumbTip.scale.set(1.08, 0.92, 1.12); hand.add(thumbTip);
      // Glove wrist and cuff closing the gap to the sleeve.
      rbox(hand, 0.074, 0.072, 0.052, 0.02, MATS.glove, 0.006, -0.034, 0.076, 0.42, 0, -0.10);
      const wrist = V(0.028, -0.06, 0.10);
      const sleeveStart = V(0.042, -0.084, 0.116);
      seg(model, wrist, sleeveStart, 0.044, 0.047, MATS.cuff, 14);
      makeArm(sleeveStart, V(0.15, -0.25, 0.34), V(0.35, -0.53, 0.68), 1);
    } else {
      // Rifle / SMG / sniper / shotgun: right hand on the grip, left hand under
      // the handguard or fore-end (per weapon model dimensions).
      const fore = {
        awp: V(0.0, -0.015, -0.3), ssg08: V(0.0, -0.015, -0.27),
        m249: V(0.0, -0.025, -0.37), nova: V(0.0, -0.04, -0.33),
        m4a4: V(0.0, 0.0, -0.35), ak47: V(0.0, -0.02, -0.33), mp9: V(0.0, -0.02, -0.33),
      }[weaponId] || V(0.0, -0.015, -0.32);
      const rw = V(0.0, -0.07, 0.05);
      makeHand(rw, 1, 0.05, 1.0);
      makeHand(fore, -1, -0.08, 0.94);
      // Right arm runs down-right; left arm reaches across from down-left.
      makeArm(rw, V(0.13, -0.28, 0.34), V(0.32, -0.58, 0.7), 1);
      makeArm(fore, V(-0.13, -0.32, 0.1), V(-0.36, -0.6, 0.46), -1);
    }
  }

  giveWeapon(slot, weaponId, ammo = null, reserve = null, autoSwitch = true) {
    const p = this.player;
    const w = WEAPONS[weaponId];
    if (!w) return;
    p.slots[slot] = {
      id: weaponId,
      ammo: ammo ?? w.mag,
      reserve: reserve ?? w.reserve,
    };
    if (autoSwitch) this.switchSlot(slot, true);
  }

  switchSlot(slot, force = false) {
    const p = this.player;
    if (!p.alive) return false;
    if (this._throw) return false;
    const inst = p.slots[slot];
    if (!inst) return false;
    if (slot === p.currentSlot && !force) return false;
    if (slot === p.currentSlot && force) {
      this.switchViewWeapon(inst.id, false);
      return true;
    }
    p.reloading = false;
    p.scoped = false; p.scopeLevel = 0;
    this.emit('scope', { active: false });
    p.lastSlot = p.currentSlot;
    p.currentSlot = slot;
    p.inspectT = 0;
    const w = WEAPONS[inst.id];
    p.drawEnd = this.now + w.drawTime;
    p.fireCooldown = Math.max(p.fireCooldown, 0.05);
    this.mouseDown = false;
    this.switchViewWeapon(inst.id, false);
    return true;
  }

  startReload() {
    const p = this.player;
    const w = this.currentWeapon();
    const inst = this.currentInstance();
    if (!p.alive || !inst || w.melee || p.reloading) return;
    if (inst.ammo >= w.mag || (inst.reserve ?? 0) <= 0) return;
    p.reloading = true;
    p.reloadStart = this.now;
    p.reloadEnd = this.now + w.reloadTime;
    if (p.scoped) { p.scoped = false; p.scopeLevel = 0; this.emit('scope', { active: false }); }
    const T = w.reloadTime;
    if (w.shellReload) {
      for (let i = 0; i < 4; i++) this.audio.playReloadStep('shell', { delay: 0.3 + i * (T - 0.9) / 4, gain: 0.9 });
      this.audio.playReloadStep('pump', { delay: T - 0.32, gain: 0.95 });
    } else {
      this.audio.playReloadStep('magOut', { delay: T * 0.16, gain: 0.95 });
      this.audio.playReloadStep('magIn', { delay: T * 0.62, gain: 0.95 });
      this.audio.playReloadStep('bolt', { delay: T * 0.86, gain: 0.85 });
    }
  }

  finishReload() {
    const p = this.player;
    const w = this.currentWeapon();
    const inst = this.currentInstance();
    p.reloading = false;
    if (!inst) return;
    const need = w.mag - inst.ammo;
    const take = Math.min(need, inst.reserve);
    inst.ammo += take; inst.reserve -= take;
  }

  // =======================================================================
  // Input, pointer lock & pause handling
  // =======================================================================
  bindInput() {
    const add = (target, ev, fn, opts) => { target.addEventListener(ev, fn, opts); this._domListeners.push([ev, fn, target]); };
    const canvas = this.renderer.domElement;
    add(canvas, 'contextmenu', (e) => e.preventDefault());
    add(document, 'pointerlockchange', () => this.onPointerLockChange());
    add(document, 'pointerlockerror', () => { this.failLock(); });
    add(document, 'mousemove', (e) => this.onMouseMove(e));
    add(document, 'mousedown', (e) => this.onMouseDown(e));
    add(document, 'mouseup', (e) => this.onMouseUp(e));
    add(window, 'keydown', (e) => this.onKeyDown(e));
    add(window, 'keyup', (e) => this.onKeyUp(e));
    add(window, 'blur', () => { this.keys.clear(); this.mouseDown = false; });
    add(document, 'visibilitychange', () => { if (document.hidden) { this.keys.clear(); this.mouseDown = false; } });
    add(canvas, 'click', () => {
      if (this.running && !this.locked && !this.buyOpen && !this.chatOpen && !this.matchOver) this.requestLock().catch(() => this.emit('needLock'));
    });
  }

  failLock() {
    if (!this.running || this.buyOpen || this.chatOpen || this.matchOver || this.softLock) return;
    const t = performance.now();
    if (t - this._lastLockFail < 300) return;
    this._lastLockFail = t;
    this._lockFails = (this._lockFails || 0) + 1;
    if (this._lockFails >= 2) this.enableSoftLock();
    else this.emit('needLock');
  }

  enableSoftLock() {
    // Fallback for browsers or embedded views that refuse Pointer Lock:
    // use raw cursor deltas for look and keep normal mouse buttons for actions.
    this.softLock = true;
    this._lockFails = 0;
    this.locked = true;
    this.lastClientX = null;
    this.lastClientY = null;
    this.emit('resume');
    this.emit('toast', { text: t('softLockOn') });
  }

  requestLock() {
    if (!this.running || this.matchOver || this.buyOpen || this.chatOpen) return Promise.resolve();
    if (this.softLock) {
      this.locked = true; this.lastClientX = null; this.lastClientY = null;
      this.emit('resume');
      return Promise.resolve();
    }
    const el = this.renderer.domElement;
    if (document.pointerLockElement === el) { this.locked = true; return Promise.resolve(); }
    try {
      const res = el.requestPointerLock();
      if (res && typeof res.catch === 'function') {
        return res.catch((err) => { this.failLock(); throw err; });
      }
      return Promise.resolve();
    } catch (err) {
      this.failLock();
      return Promise.reject(err);
    }
  }

  resume() {
    if (!this.running || this.matchOver) return;
    if (this.buyOpen) { this.closeBuy(); return; }
    this.requestLock().catch(() => {});
  }

  onPointerLockChange() {
    const isLocked = document.pointerLockElement === this.renderer?.domElement;
    if (isLocked) {
      this.locked = true;
      this.softLock = false;
      this.unsuppressUnlock = false;
      if (this.running && !this.matchOver) this.emit('resume');
      return;
    }
    if (this.softLock) return;
    this.locked = false;
    this.keys.clear();
    this.mouseDown = false;
    if (this.unsuppressUnlock) { this.unsuppressUnlock = false; return; }
    if (this.stopping || this.matchOver || this.buyOpen || this.chatOpen) return;
    if (this.running) this.emit('pause');
  }

  // The chat input keeps the keyboard focus while the match keeps running.
  // Game keys and mouse look are ignored while the chat window is open.
  setChatOpen(open) {
    if (open) {
      if (!this.running || this.matchOver || this.buyOpen || this.chatOpen) return false;
      this.chatOpen = true;
      this.mouseDown = false;
      this.keys.clear();
      return true;
    }
    if (!this.chatOpen) return false;
    this.chatOpen = false;
    if (this.running && this.player.alive && !this.matchOver) this.resume();
    return false;
  }

  openBuy() {
    if (!this.running || this.matchOver || this.buyOpen || !this.player.alive) return;
    this.buyOpen = true;
    this.mouseDown = false;
    this.keys.clear();
    this.lastClientX = null; this.lastClientY = null;
    this.unsuppressUnlock = true;
    if (document.pointerLockElement === this.renderer.domElement) { try { document.exitPointerLock(); } catch { /* ignore */ } }
    this.emit('buyOpen', this.getBuyState());
  }

  closeBuy() {
    if (!this.buyOpen) return;
    this.buyOpen = false;
    if (this.softLock) { this.locked = true; this.lastClientX = null; this.lastClientY = null; }
    this.emit('buyClose');
    if (this.running && this.player.alive && !this.matchOver) {
      if (this.softLock) this.emit('resume');
      else this.requestLock().catch(() => {});
    }
  }

  onMouseDown(e) {
    if (!this.running || this.chatOpen) return;
    const captured = document.pointerLockElement === this.renderer.domElement;
    const softTarget = this.softLock && !captured && this.locked && (e.target === this.renderer.domElement || e.target === document.body || e.target === this.container);
    if (!captured && !softTarget) return;
    if (e.button === 0) {
      e.preventDefault();
      this.mouseDown = true;
      this.tryFire();
    } else if (e.button === 2) {
      e.preventDefault();
      this.toggleScope();
    }
  }

  onMouseUp(e) {
    if (e.button === 0) this.mouseDown = false;
  }

  onMouseMove(e) {
    if (!this.locked || this.buyOpen || this.chatOpen || this.matchOver) return;
    const p = this.player;
    if (!p.alive) return;
    let dx = e.movementX || 0, dy = e.movementY || 0;
    if (this.softLock && document.pointerLockElement !== this.renderer.domElement) {
      if (this.lastClientX === null || this.lastClientY === null) { this.lastClientX = e.clientX; this.lastClientY = e.clientY; return; }
      dx = e.clientX - this.lastClientX; dy = e.clientY - this.lastClientY;
      this.lastClientX = e.clientX; this.lastClientY = e.clientY;
    }
    dx = clamp(dx, -260, 260); dy = clamp(dy, -260, 260);
    let factor = 0.0021 * (this.settings.sensitivity || 1);
    const w = this.currentWeapon();
    if (p.scoped && w.scope) factor /= Math.max(1.4, (w.scope[p.scopeLevel] || w.scope[0]) * 0.82);
    p.yaw -= dx * factor;
    p.pitch = clamp(p.pitch - dy * factor, -1.45, 1.45);
    this._swayX = clamp(this._swayX + dx * 0.00022, -0.035, 0.035);
    this._swayY = clamp(this._swayY + dy * 0.00022, -0.03, 0.03);
  }

  onKeyDown(e) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!this.running || this.chatOpen) return;
    if (e.code === 'Tab') { e.preventDefault(); this.keys.add('Tab'); return; }
    if (e.code === 'Escape') {
      if (this.buyOpen) { e.preventDefault(); this.closeBuy(); return; }
      if (this.softLock && this.locked && !this.matchOver) {
        e.preventDefault();
        this.locked = false; this.keys.clear(); this.mouseDown = false;
        this.emit('pause');
      }
      return;
    }
    if (e.code === 'KeyB') {
      e.preventDefault();
      if (e.repeat) return;
      if (this.buyOpen) this.closeBuy(); else this.openBuy();
      return;
    }
    if (this.buyOpen || this.matchOver) return;
    if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
    this.keys.add(e.code);
    if (e.repeat) return;
    if (!this.locked || !this.player.alive) return;
    const p = this.player;
    switch (e.code) {
      case 'KeyR': this.startReload(); break;
      case 'KeyG': this.dropPrimary(); break;
      case 'KeyE': this.tryPickup(); break;
      case 'Digit1': this.switchSlot('primary'); break;
      case 'Digit2': this.switchSlot('secondary'); break;
      case 'Digit3': this.switchSlot('melee'); break;
      case 'Digit4': this.switchSlot('grenade'); break;
      case 'KeyQ': this.switchSlot(p.lastSlot); break;
      case 'KeyF': this.quickMelee(); break;
      default: break;
    }
  }

  onKeyUp(e) {
    this.keys.delete(e.code);
  }

  toggleScope() {
    const p = this.player;
    if (!p.alive || this.matchOver) return;
    const w = this.currentWeapon();
    if (!w.scope || p.reloading) return;
    if (p.scoped) {
      if (p.scopeLevel + 1 < w.scope.length) {
        p.scopeLevel++;
        this.audio.playScope(true);
      } else {
        p.scoped = false; p.scopeLevel = 0;
        this.audio.playScope(false);
      }
    } else {
      p.scoped = true; p.scopeLevel = 0;
      this.audio.playScope(true);
    }
    p.inspectT = 0;
    this.emit('scope', { active: p.scoped, weaponId: w.id, level: p.scopeLevel, zoom: w.scope[p.scopeLevel], levels: w.scope });
  }

  // =======================================================================
  // Main loop
  // =======================================================================
  frame(ts) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this._loop);
    let dt = (ts - this._last) / 1000;
    this._last = ts;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0.0005) dt = 0.0005;
    if (document.hidden) return;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
  }

  update(dt) {
    this.now += dt;
    const p = this.player;
    this.world.update(dt);
    this.effects.update(dt);
    this.updatePlayer(dt);
    this.updateThrow();
    this.updateGrenades(dt);
    this.updateBots(dt);
    this.updateRemotes(dt);
    this.updatePickups(dt);
    if (this._autoReload && this.now >= this._autoReload.at) {
      const ar = this._autoReload; this._autoReload = null;
      if (ar.inst && ar.inst === this.currentInstance() && ar.inst.ammo === 0 && !p.reloading && (ar.inst.reserve ?? 0) > 0 && p.alive) this.startReload();
    }
    this.updateRespawns();
    const hostNow = this.isHostNow();
    if (hostNow) {
      this._snapT -= dt;
      if (this._snapT <= 0) {
        this._snapT = 0.1;
        if (!this.matchOver) this.sendBotSnapshot();
      }
      if (!this.matchOver) {
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) { this.timeLeft = 0; this.finishMatch(); }
      }
    }
    // Viewmodel / camera state.
    this.updateViewmodel(dt);
    this.updateCamera(dt);
    this._labelT -= dt;
    if (this._labelT <= 0) { this.updateLabelVisibility(); this._labelT = 0.12; }
    this._hudT -= dt;
    if (this._hudT <= 0) { this.emit('hud', this.getHudState()); this._hudT = 0.065; }
    if (this.muzzleLight.intensity > 0) this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 70);
  }

  // =======================================================================
  // Movement helpers
  // =======================================================================
  moveCircle(pos, radius, dx, dz) {
    const oldX = pos.x, oldZ = pos.z;
    let nx = oldX + dx, nz = oldZ + dz;
    const feet = pos.y;
    const colliders = this.world.colliders;
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (feet + 0.08 > c.maxY || feet + 1.72 < c.minY) continue;
        const cx = clamp(nx, c.minX, c.maxX), cz = clamp(nz, c.minZ, c.maxZ);
        let ox = nx - cx, oz = nz - cz;
        const d2 = ox * ox + oz * oz;
        if (d2 < radius * radius) {
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2), push = radius - d;
            nx += (ox / d) * push; nz += (oz / d) * push;
          } else {
            const dl = nx - c.minX, dr = c.maxX - nx, dt2 = nz - c.minZ, db = c.maxZ - nz;
            const m = Math.min(dl, dr, dt2, db);
            if (m === dl) nx = c.minX - radius; else if (m === dr) nx = c.maxX + radius; else if (m === dt2) nz = c.minZ - radius; else nz = c.maxZ + radius;
          }
        }
      }
    }
    const b = this.world.bounds;
    nx = clamp(nx, -b, b); nz = clamp(nz, -b, b);
    pos.x = nx; pos.z = nz;
    return { movedX: nx - oldX, movedZ: nz - oldZ };
  }

  canStandAt(x, z, radius = 0.36) {
    const b = this.world.bounds;
    if (Math.abs(x) > b || Math.abs(z) > b) return false;
    for (const c of this.world.colliders) {
      if (0.08 > c.maxY || 1.72 < c.minY) continue;
      const cx = clamp(x, c.minX, c.maxX), cz = clamp(z, c.minZ, c.maxZ);
      const ox = x - cx, oz = z - cz;
      if (ox * ox + oz * oz < radius * radius) return false;
    }
    return true;
  }

  hasLOS(from, to) {
    return !segmentBlocked(from, to, this.world.colliders, true);
  }

  sectorPan(pos) {
    const p = this.player;
    const dx = pos.x - p.pos.x, dz = pos.z - p.pos.z;
    const len = Math.hypot(dx, dz) || 1;
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    return clamp((dx * rx + dz * rz) / len, -1, 1) * 0.85;
  }

  alertBotsFromSound(pos, sourceTeam, radius) {
    if (this.botDirector) this.botDirector.alertBySound(pos, radius, sourceTeam);
  }

  playerHitTest(origin, dir, maxDist) {
    const p = this.player;
    if (!p.alive) return { hit: false, dist: maxDist, head: false, point: origin.clone() };
    let bestT = maxDist + 1, hit = false, head = false;
    const eye = p.eyeHeight;
    // Head sphere.
    const hy = eye - 0.1;
    const ox = origin.x - p.pos.x, oy = origin.y - (p.pos.y + hy), oz = origin.z - p.pos.z;
    const b = ox * dir.x + oy * dir.y + oz * dir.z;
    const c = ox * ox + oy * oy + oz * oz - 0.2 * 0.2;
    const disc = b * b - c;
    if (disc >= 0) {
      const t = -b - Math.sqrt(disc);
      if (t > 0 && t < bestT) { bestT = t; hit = true; head = true; }
    }
    // Body cylinder.
    const r = p.crouching ? 0.3 : 0.34;
    const a2 = dir.x * dir.x + dir.z * dir.z;
    if (a2 > 1e-6) {
      const bx = origin.x - p.pos.x, bz = origin.z - p.pos.z;
      const b2 = bx * dir.x + bz * dir.z;
      const c2 = bx * bx + bz * bz - r * r;
      const disc2 = b2 * b2 - a2 * c2;
      if (disc2 >= 0) {
        const t = (-b2 - Math.sqrt(disc2)) / a2;
        if (t > 0 && t < bestT) {
          const y = origin.y + dir.y * t;
          if (y >= p.pos.y + 0.04 && y <= p.pos.y + eye - 0.2) { bestT = t; hit = true; head = false; }
        }
      }
    }
    return { hit, dist: hit ? bestT : maxDist, head, point: origin.clone().addScaledVector(dir, hit ? bestT : maxDist) };
  }

  // =======================================================================
  // Player update, camera and viewmodel
  // =======================================================================
  updatePlayer(dt) {
    const p = this.player;
    const now = this.now;
    if (!p.alive) {
      if (!this.matchOver && now >= p.respawnAt) { this.spawnPlayer(false); this.sendNetState(true); }
      return;
    }
    const active = this.locked && !this.buyOpen && !this.matchOver;
    p.aliveTime += dt;
    if (p.reloading && now >= p.reloadEnd) this.finishReload();
    if (p.inspectT > 0) p.inspectT = Math.max(0, p.inspectT - dt);
    const w = this.currentWeapon();
    // Spread bloom recovery.
    p.bloom = damp(p.bloom, 0, w.scope ? 4 : 6.5, dt);
    // Recoil recovery after firing stops.
    if (this._recoilRecover > 0.0005 && (now >= p.fireCooldown || !this.mouseDown)) {
      const back = Math.min(this._recoilRecover, dt * 2.2);
      p.pitch = clamp(p.pitch - back, -1.45, 1.45);
      this._recoilRecover -= back;
    }
    // Crouch.
    const ctrl = active && (this.keys.has('ControlLeft') || this.keys.has('ControlRight'));
    p.crouching = ctrl;
    p.eyeHeight = damp(p.eyeHeight, ctrl ? EYE_CROUCH : EYE_STAND, 11, dt);
    // Wish direction.
    let wx = 0, wz = 0;
    if (active) {
      const f = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
      const s = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
      if (f || s) {
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
        const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
        wx = fx * f + rx * s; wz = fz * f + rz * s;
        const l = Math.hypot(wx, wz) || 1;
        wx /= l; wz /= l;
      }
    }
    const walking = active && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    let maxSpeed = ctrl ? 2.35 : walking ? 2.75 : (w.melee ? 5.4 : 5.2);
    if (p.scoped && w.scope) maxSpeed *= w.id === 'awp' ? 0.54 : 0.6;
    if (p.reloading) maxSpeed *= 0.9;
    const accel = p.onGround ? 13 : 2.2;
    p.vel.x = damp(p.vel.x, wx * maxSpeed, accel, dt);
    p.vel.z = damp(p.vel.z, wz * maxSpeed, accel, dt);
    // Jump.
    if (active && this.keys.has('Space')) {
      this.keys.delete('Space');
      if (p.onGround && !ctrl) {
        p.vel.y = JUMP_V; p.onGround = false;
        this.audio.playJump();
        if (p.scoped) this._airScoped = true;
      }
    }
    // Vertical.
    if (!p.onGround) {
      p.vel.y -= GRAVITY * dt;
      p.pos.y += p.vel.y * dt;
      if (p.pos.y <= 0) {
        if (p.vel.y < -3.5) this.audio.playLand();
        p.pos.y = 0; p.vel.y = 0; p.onGround = true;
      }
    }
    // Horizontal movement with collision.
    const dx = p.vel.x * dt, dz = p.vel.z * dt;
    const res = this.moveCircle(p.pos, RADIUS, dx, dz);
    if (Math.abs(res.movedX - dx) > 1e-4) p.vel.x = res.movedX / dt;
    if (Math.abs(res.movedZ - dz) > 1e-4) p.vel.z = res.movedZ / dt;
    const moved = Math.hypot(res.movedX, res.movedZ);
    // Footsteps.
    if (p.onGround && moved > 0.0005) {
      this._stepDist += moved;
      const thresh = ctrl ? 3.4 : walking ? 2.9 : 2.3;
      if (this._stepDist >= thresh) {
        this._stepDist = 0;
        this.audio.playFootstep(this.world.surface, { local: true, gain: ctrl ? 0.3 : walking ? 0.55 : 0.95 });
        if (!ctrl) this.alertBotsFromSound(p.pos, this.localTeam, walking || p.reloading ? 7 : 19);
      }
    }
    // Automatic fire while holding the trigger.
    if (active && this.mouseDown && w.auto) this.tryFire();
    const inst = this.currentInstance();
    if (active && this.mouseDown && inst && inst.ammo === 0 && !p.reloading && (inst.reserve ?? 0) > 0 && now >= p.fireCooldown + 0.08) this.startReload();
  }

  updateCamera(dt) {
    const p = this.player;
    const cam = this.camera;
    const speed = Math.hypot(p.vel.x, p.vel.z);
    let eyeY;
    if (p.alive) eyeY = p.pos.y + p.eyeHeight;
    else eyeY = Math.max(0.32, p.eyeHeight * 0.42);
    let bobY = 0, bobX = 0;
    if (p.alive && p.onGround && speed > 0.5) {
      const amp = clamp(speed / 5.2, 0, 1.1);
      bobY = Math.sin(this.now * 10.4) * 0.03 * amp;
      bobX = Math.cos(this.now * 5.2) * 0.018 * amp;
    }
    this._shake = Math.max(0, (this._shake || 0) - dt * 4.2);
    const sh = this.settings.screenShake === false ? 0 : this._shake;
    const shY = Math.sin(this.now * 61) * sh * 0.018;
    const shP = Math.cos(this.now * 53) * sh * 0.024;
    const shR = Math.sin(this.now * 47) * sh * 0.028;
    cam.position.set(p.pos.x + bobX, eyeY + bobY + shY, p.pos.z);
    cam.rotation.set(p.pitch + shP + (p.alive ? 0 : 0.22), p.yaw, shR + (p.alive ? 0 : 0.65));
    let fov = this.settings.fov || 82;
    if (p.alive && p.scoped) {
      const w = this.currentWeapon();
      if (w.scope) fov = fov / (w.scope[p.scopeLevel] || w.scope[0]);
    }
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }

  updateViewmodel(dt) {
    const p = this.player, w = this.currentWeapon(), vm = this._weaponViewModel;
    if (!vm) return;
    const show = p.alive && !(p.scoped && w.scope) && this.locked;
    this.viewGroup.visible = show;
    if (!show) return;
    const now = this.now;
    const ud = this._viewUserData;
    // Cache rest positions for animated parts once per weapon.
    if (!this._partBase || this._partBase.id !== this._weaponId) {
      this._partBase = {
        id: this._weaponId,
        mag: ud.mag ? ud.mag.position.clone() : null,
        bolt: ud.bolt ? ud.bolt.position.clone() : null,
        slide: ud.slide ? ud.slide.position.clone() : null,
        forend: ud.forend ? ud.forend.position.clone() : null,
      };
    }
    const pb = this._partBase;
    const speed = Math.hypot(p.vel.x, p.vel.z);
    const moveAmt = clamp(speed / 5.2, 0, 1.1) * (p.onGround ? 1 : 0.35);
    const bobX = Math.cos(now * 5.2) * 0.012 * moveAmt;
    const bobY = Math.sin(now * 10.4) * 0.009 * moveAmt * (p.crouching ? 0.65 : 1);
    const idle = Math.sin(now * 1.7) * 0.0035;
    this._swayX = damp(this._swayX, 0, 6, dt);
    this._swayY = damp(this._swayY, 0, 6, dt);
    this._viewKick = Math.max(0, (this._viewKick || 0) - dt * 7.5);
    const kick = this._viewKick;
    const base = this._vBase;
    let px = base.x + this._swayX * 0.75 + bobX;
    let py = base.y + this._swayY * 0.75 + bobY + idle;
    let pz = base.z + kick * 0.05;
    let rx = kick * 0.055 - this._swayY * 1.5;
    let ry = -this._swayX * 1.7;
    let rz = -this._swayX * 0.9;
    // Reload animation.
    let magDrop = 0, slideBack = 0, forendBack = 0;
    if (p.reloading && w.reloadTime > 0) {
      const rt = clamp((now - p.reloadStart) / w.reloadTime, 0, 1);
      const dip = Math.sin(clamp(rt / 0.88, 0, 1) * Math.PI);
      rx += 0.34 * dip; ry += 0.2 * dip; rz += -0.3 * dip;
      py -= 0.06 * dip; px -= 0.025 * dip; pz += 0.02 * dip;
      if (w.shellReload) {
        forendBack = rt > 0.72 ? Math.sin(clamp((rt - 0.72) / 0.24, 0, 1) * Math.PI) : 0;
        ry += Math.sin(rt * Math.PI * 5) * 0.028;
      } else {
        const mOut = clamp((rt - 0.08) / 0.2, 0, 1);
        const mIn = clamp((rt - 0.4) / 0.22, 0, 1);
        magDrop = Math.max(0, mOut - mIn);
        slideBack = rt > 0.82 ? Math.sin(clamp((rt - 0.82) / 0.16, 0, 1) * Math.PI) : 0;
      }
    } else if (ud.mag || ud.bolt || ud.slide || ud.forend) {
      // Idle parts stay at rest.
    }
    if (pb.mag && ud.mag) { ud.mag.position.copy(pb.mag); ud.mag.position.y -= magDrop * 0.3; ud.mag.position.z += magDrop * 0.04; }
    if (pb.bolt && ud.bolt) { ud.bolt.position.copy(pb.bolt); ud.bolt.position.z += slideBack * 0.06; }
    if (pb.slide && ud.slide) { ud.slide.position.copy(pb.slide); ud.slide.position.z += slideBack * 0.06; }
    if (pb.forend && ud.forend) { ud.forend.position.copy(pb.forend); ud.forend.position.z += forendBack * 0.11; }
    // Draw animation.
    const drawRem = clamp((p.drawEnd - now) / Math.max(w.drawTime, 0.01), 0, 1);
    if (drawRem > 0) {
      const e = drawRem * drawRem;
      py -= 0.24 * e; rx -= 0.62 * e; rz += 0.28 * e;
    }
    // Grenade throw: wind the arm back and down, then whip it up and forward.
    // The release happens at the end of this curve (see releaseThrow).
    if (this._throw) {
      const th = this._throw;
      const u = clamp((now - th.start) / th.releaseAt, 0, 1);
      const wind = Math.min(1, u / 0.55);
      const whip = clamp((u - 0.55) / 0.45, 0, 1);
      const smooth = (a) => a * a * (3 - 2 * a);
      const ws = smooth(wind);
      const wh = smooth(whip);
      px += 0.035 * ws - 0.055 * wh;
      py += -0.075 * ws + 0.11 * wh + 0.10 * wh * wh;
      pz += 0.11 * ws - 0.32 * wh;
      rx += -0.38 * ws + 1.05 * wh;
      ry += 0.20 * ws - 0.38 * wh;
      rz += -0.24 * ws + 0.34 * wh;
    }
    // Smooth melee swing / quick bash (F key or knife attack).
    if (this._melee) {
      const m = this._melee;
      const u = clamp((now - m.start) / m.dur, 0, 1);
      if (u >= 1) {
        this._melee = null;
      } else {
        const smooth = (a) => a * a * (3 - 2 * a);
        let s;
        if (u < 0.22) s = -smooth(u / 0.22) * 0.3;
        else if (u < 0.5) s = -0.3 + smooth((u - 0.22) / 0.28) * 1.3;
        else s = 1 - smooth((u - 0.5) / 0.5);
        if (m.bash) {
          // Forward weapon bash with the muzzle / grip end.
          px -= 0.055 * s; py += 0.02 * s; pz -= 0.24 * s;
          rx += 0.3 * s; ry += 0.16 * s; rz -= 0.12 * s;
        } else {
          // Diagonal knife slash from upper-right to lower-left with a lunge.
          px -= 0.15 * s - 0.05 * Math.abs(s); py -= 0.02 * s; pz -= 0.12 * s;
          rx -= 0.32 * s; ry += 0.52 * s; rz += 1.05 * s;
        }
      }
    }
    vm.position.set(px, py, pz);
    vm.rotation.set(rx, ry, rz);
    if (this._muzzleSprite) this._muzzleSprite.visible = now < (this._muzzleFlashUntil || 0);
  }

  // =======================================================================
  // Firing, spread, hitscan
  // =======================================================================
  currentSpreadRad(w) {
    const p = this.player;
    const moving = clamp(Math.hypot(p.vel.x, p.vel.z) / 4.8, 0, 1.4);
    let rad;
    if (w.scope) {
      if (p.scoped) {
        rad = w.spread + moving * (w.scopeMoveSpread || 0.04) * (p.crouching ? 0.65 : 1) + (p.onGround ? 0 : 0.045) + p.bloom * 0.35;
      } else {
        rad = (w.unscopedSpread || 0.07) + moving * (w.moveSpread || 0.1) + (p.onGround ? 0 : 0.05) + p.bloom;
      }
    } else {
      rad = w.spread + moving * (w.moveSpread || 0.02) + (p.onGround ? 0 : 0.045) + p.bloom;
      if (p.crouching) rad *= 0.68;
    }
    return rad;
  }

  applySpread(baseDir, spreadRad) {
    const dir = baseDir.clone();
    if (spreadRad <= 0) return dir.normalize();
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * spreadRad;
    const right = new THREE.Vector3().crossVectors(baseDir, new THREE.Vector3(0, 1, 0));
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const up = new THREE.Vector3().crossVectors(right, baseDir).normalize();
    dir.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
    return dir.normalize();
  }

  muzzleWorld() {
    if (this._muzzleSprite) {
      this.camera.updateMatrixWorld(true);
      return this._muzzleSprite.getWorldPosition(new THREE.Vector3());
    }
    const p = this.player;
    return new THREE.Vector3(p.pos.x, p.pos.y + p.eyeHeight - 0.12, p.pos.z).addScaledVector(new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), 0.65);
  }

  rayEntity(entity, origin, dir, maxDist) {
    if (!entity.alive) return { hit: false, dist: maxDist, head: false };
    const char = entity.char;
    const pos = entity.pos;
    const h = char.height;
    const headR = char.id === 'bojack' ? 0.23 : char.id === 'penguz' ? 0.2 : 0.2;
    let bestT = maxDist, hit = false, head = false;
    const hy = h * 0.9;
    const ox = origin.x - pos.x, oy = origin.y - (pos.y + hy), oz = origin.z - pos.z;
    const b = ox * dir.x + oy * dir.y + oz * dir.z;
    const c = ox * ox + oy * oy + oz * oz - headR * headR;
    const disc = b * b - c;
    if (disc >= 0) {
      const t = -b - Math.sqrt(disc);
      if (t > 0 && t < bestT) { bestT = t; hit = true; head = true; }
    }
    const r = clamp(0.27 + 0.055 * (char.bulk || 1), 0.26, 0.44);
    const a2 = dir.x * dir.x + dir.z * dir.z;
    if (a2 > 1e-6) {
      const bx = origin.x - pos.x, bz = origin.z - pos.z;
      const b2 = bx * dir.x + bz * dir.z;
      const c2 = bx * bx + bz * bz - r * r;
      const disc2 = b2 * b2 - a2 * c2;
      if (disc2 >= 0) {
        const t = (-b2 - Math.sqrt(disc2)) / a2;
        if (t > 0 && t < bestT) {
          const y = origin.y + dir.y * t;
          if (y >= pos.y + 0.05 && y <= pos.y + h * 0.86) { bestT = t; hit = true; head = false; }
        }
      }
    }
    return { hit, dist: bestT, head };
  }

  // Target under the crosshair: 'enemy', 'ally' or null (CS2-style indicator).
  getAimTarget() {
    const p = this.player;
    if (!p.alive) return null;
    const cam = this.camera;
    cam.updateMatrixWorld(true);
    const origin = this._aimOrigin || (this._aimOrigin = new THREE.Vector3());
    const dir = this._aimDir || (this._aimDir = new THREE.Vector3());
    origin.set(p.pos.x, p.pos.y + p.eyeHeight, p.pos.z);
    cam.getWorldDirection(dir);
    const range = 160;
    const wh = raycastColliders(origin, dir, this.world.colliders, range, true);
    let bestD = wh ? wh.dist : range;
    let kind = null;
    for (const bot of this.bots.values()) {
      if (!bot.alive) continue;
      const hit = this.rayEntity(bot, origin, dir, bestD);
      if (hit.hit && hit.dist < bestD) { bestD = hit.dist; kind = bot.team !== this.localTeam ? 'enemy' : 'ally'; }
    }
    for (const r of this.remotes.values()) {
      if (!r.alive) continue;
      const hit = this.rayEntity(r, origin, dir, bestD);
      if (hit.hit && hit.dist < bestD) { bestD = hit.dist; kind = r.team !== this.localTeam ? 'enemy' : 'ally'; }
    }
    return kind;
  }

  applyRecoil(w, moving, onGround) {
    const p = this.player;
    const mult = (p.crouching ? 0.62 : 1) * (p.scoped ? 0.72 : 1) * (onGround ? 1 : 1.3);
    this._shotN = (this._shotN || 0) + 1;
    const v = w.recoil.pitch * mult;
    const h = (w.recoil.yaw * mult) * Math.sin(this._shotN * 0.85 + 0.6) + (Math.random() - 0.5) * w.recoil.yaw * 0.5;
    p.pitch = clamp(p.pitch + v, -1.45, 1.45);
    p.yaw += h;
    this._recoilRecover = Math.min(0.4, (this._recoilRecover || 0) + v * 0.55);
  }

  tryFire() {
    const p = this.player;
    if (!p.alive || this.matchOver || this.buyOpen) return;
    if (!this.locked) return;
    if (this._throw) return;
    const w = this.currentWeapon();
    const inst = this.currentInstance();
    if (!inst || p.reloading) return;
    const now = this.now;
    if (now < p.drawEnd) return;
    if (now < p.fireCooldown) return;
    if (w.category === 'grenade') { this.throwGrenade(w, inst); return; }
    if (w.melee) { this.meleeAttack(w); return; }
    if (inst.ammo <= 0) {
      if (now >= (this._emptyClickAt || 0)) {
        this.audio.playDryfire();
        this._emptyClickAt = now + 0.22;
        p.fireCooldown = now + 0.18;
        if ((inst.reserve ?? 0) > 0) this.startReload();
      }
      return;
    }
    inst.ammo--;
    let delay = 60 / w.rpm;
    if (w.bolt) delay = Math.max(delay, w.id === 'awp' ? 1.45 : 1.12);
    if (w.pumpTime) delay = Math.max(delay, w.pumpTime);
    p.fireCooldown = now + delay;
    this.fireShot(w, inst);
    if (inst.ammo === 0 && (inst.reserve ?? 0) > 0) {
      this._autoReload = { at: now + Math.min(delay, 0.32), inst };
    }
  }

  fireShot(w, inst) {
    const p = this.player;
    const cam = this.camera;
    const now = this.now;
    this.clearSpawnProtect();
    cam.updateMatrixWorld(true);
    const origin = new THREE.Vector3(p.pos.x, p.pos.y + p.eyeHeight, p.pos.z);
    const baseDir = new THREE.Vector3();
    cam.getWorldDirection(baseDir);
    const spreadRad = this.currentSpreadRad(w);
    const pellets = w.pellets || 1;
    const range = w.range;
    const targets = [];
    for (const bot of this.bots.values()) if (bot.alive && bot.team !== this.localTeam) targets.push(bot);
    for (const r of this.remotes.values()) if (r.alive && r.team !== this.localTeam) targets.push(r);
    let anyHit = false, anyHead = false, killed = false;
    const remoteHits = new Map();
    const tracerEnds = [];
    for (let pi = 0; pi < pellets; pi++) {
      const dir = pellets > 1 ? this.applySpread(baseDir, spreadRad * 0.28) : this.applySpread(baseDir, spreadRad);
      const wh = raycastColliders(origin, dir, this.world.colliders, range * 1.7, true);
      let bestD = wh ? wh.dist : range * 1.7;
      let bestTarget = null, bestHead = false;
      for (const t of targets) {
        const hit = this.rayEntity(t, origin, dir, bestD);
        if (hit.hit && hit.dist < bestD) { bestD = hit.dist; bestHead = hit.head; bestTarget = t; }
      }
      const end = origin.clone().addScaledVector(dir, bestD);
      if (bestTarget) {
        anyHit = true; if (bestHead) anyHead = true;
        const baseDmg = w.damage * falloffFactor(w, bestD);
        if (bestTarget.isRemote) {
          const prev = remoteHits.get(bestTarget.cid) || { dmg: 0, head: false, dist: bestD };
          prev.dmg += baseDmg; prev.head = prev.head || bestHead; prev.dist = Math.min(prev.dist, bestD);
          remoteHits.set(bestTarget.cid, prev);
        } else {
          const res = this.dealBotDamage(bestTarget, baseDmg, w, { headshot: bestHead, attacker: p, attackerName: this.localChar.name, attackerChar: this.charId, attackerTeam: this.localTeam, dist: bestD });
          if (res.killed) killed = true;
        }
        this.effects.spawnBlood(end, dir.clone().negate(), pellets > 1 ? 2 : 5);
      } else if (wh) {
        this.effects.spawnImpact(end, wh.normal, wh.collider?.metal ? 'metal' : 'hard');
      }
      if (w.tracer || pellets > 1) {
        tracerEnds.push(end);
      }
      if (!w.tracer && pi === 0) tracerEnds.push(end);
    }
    // Send aggregated damage to other human tabs.
    for (const [cid, h] of remoteHits) {
      this.channel.sendHit({ to: cid, fromTeam: this.localTeam, fromChar: this.charId, weaponId: w.id, dmg: h.dmg, headshot: h.head, dist: h.dist });
    }
    // Tracers (limit for shotgun pellets).
    const muzzle = this.muzzleWorld();
    const maxTracers = Math.min(tracerEnds.length, 3);
    for (let i = 0; i < maxTracers; i++) this.effects.spawnTracer(muzzle, tracerEnds[i], 0xffd28c, w.bolt ? 0.85 : 0.5);
    if (anyHit) {
      this.audio.playHitmarker(anyHead);
      this.emit('hitmarker', { headshot: anyHead, kill: killed });
    }
    // Recoil, bloom, viewmodel kick, flash.
    this.applyRecoil(w, 0, p.onGround);
    p.bloom = Math.min(w.scope ? 0.05 : 0.06, p.bloom + (w.bolt ? 0.018 : w.recoil.pitch * 0.22));
    this._viewKick = Math.min(2.4, (this._viewKick || 0) + (w.bolt ? 1.5 : w.category === 'pistol' ? 0.7 : 0.6));
    this._muzzleFlashUntil = now + 0.045;
    if (this._muzzleSprite) {
      this._muzzleSprite.material.rotation = Math.random() * 6.28;
      this._muzzleSprite.scale.setScalar(0.55 + Math.random() * 0.4);
    }
    this.muzzleLight.intensity = w.bolt ? 12 : 6;
    this.audio.playGunshot(w.sound, { local: true });
    this._shake = Math.min(1.25, (this._shake || 0) + (w.bolt ? 0.5 : 0.07));
    this._swayY += w.bolt ? 0.022 : 0.006;
    this._swayX += randRange(-0.01, 0.01);
    this.alertBotsFromSound(p.pos, this.localTeam, 34);
  }

  quickMelee() {
    const p = this.player;
    if (!p.alive || this.matchOver || this.buyOpen || !this.locked) return;
    if (this.now < (this._meleeCooldown || 0)) return;
    const w = this.currentWeapon();
    if (w.melee) { this.meleeAttack(w); return; }
    // Quick melee strike with the held weapon: smooth forward bash.
    this.meleeAttack({ ...WEAPONS.knife, bash: true, damage: 42 });
  }

  meleeAttack(w) {
    const p = this.player;
    const now = this.now;
    this.clearSpawnProtect();
    p.fireCooldown = now + 0.55;
    this._meleeCooldown = now + 0.55;
    this._viewKick = 0.9;
    // Smooth swing state consumed by updateViewmodel (no snapping frames).
    this._melee = { start: now, dur: w.bash ? 0.42 : 0.48, bash: !!w.bash };
    this.audio.playGunshot('knife', { local: true });
    const cam = this.camera;
    cam.updateMatrixWorld(true);
    const origin = new THREE.Vector3(p.pos.x, p.pos.y + p.eyeHeight, p.pos.z);
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const wh = raycastColliders(origin, dir, this.world.colliders, 2.2, true);
    let bestD = Math.min(wh ? wh.dist : 2.2, 2.15);
    let bestTarget = null, bestHead = false;
    const targets = [];
    for (const bot of this.bots.values()) if (bot.alive && bot.team !== this.localTeam) targets.push(bot);
    for (const r of this.remotes.values()) if (r.alive && r.team !== this.localTeam) targets.push(r);
    for (const t of targets) {
      const hit = this.rayEntity(t, origin, dir, bestD + 0.9);
      const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z;
      if (hit.hit && hit.dist <= 2.35 && hit.dist < bestD + 0.8) {
        const ang = Math.abs(Math.atan2(-dx, -dz) - p.yaw);
        if (Math.min(ang, Math.abs(ang - Math.PI * 2)) < 0.7 || hit.dist < 1.2) { bestD = hit.dist; bestTarget = t; bestHead = hit.head; }
      }
    }
    const end = origin.clone().addScaledVector(dir, bestD);
    if (bestTarget) {
      const baseDmg = w.damage * falloffFactor(w, bestD);
      if (bestTarget.isRemote) this.channel.sendHit({ to: bestTarget.cid, fromTeam: this.localTeam, fromChar: this.charId, weaponId: 'knife', dmg: baseDmg, headshot: false, dist: bestD });
      else this.dealBotDamage(bestTarget, baseDmg, w, { headshot: bestHead, attacker: p, attackerName: this.localChar.name, attackerChar: this.charId, attackerTeam: this.localTeam, dist: bestD });
      this.effects.spawnBlood(end, dir.clone().negate(), 4);
      this.audio.playHitmarker(false);
      this.emit('hitmarker', { headshot: false, kill: false });
    } else if (wh) {
      this.effects.spawnImpact(end, wh.normal, 'hard');
    }
    this.alertBotsFromSound(p.pos, this.localTeam, 9);
  }

  // =======================================================================
  // Weapon pickups from defeated characters
  // =======================================================================
  spawnPickup(weaponId, ammo, reserve, pos, block = true) {
    const def = WEAPONS[weaponId];
    if (!def || def.melee || def.category === 'grenade') return;
    if (this.pickups.length >= 16) { const old = this.pickups.shift(); this.scene.remove(old.mesh); }
    const mesh = createWeaponModel(weaponId);
    mesh.scale.setScalar(1.25);
    mesh.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
    mesh.position.set(pos.x, 0.5, pos.z);
    this.scene.add(mesh);
    this.pickups.push({
      weaponId, ammo: ammo ?? def.mag, reserve: reserve ?? def.reserve, mesh,
      pos: new THREE.Vector3(pos.x, 0, pos.z), t: 0, phase: Math.random() * 6.28,
      blockUntil: block ? this.now + 0.9 : 0, label: t(def.nameKey),
    });
  }

  dropPrimary() {
    const p = this.player;
    const inst = p.slots.primary;
    if (!inst || !p.alive) return;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const pos = this.clampPickupPos(p.pos.x + fx * 0.85, p.pos.z + fz * 0.85);
    this.spawnPickup(inst.id, inst.ammo, inst.reserve, pos);
    p.slots.primary = null;
    if (p.currentSlot === 'primary') { p.reloading = false; this.switchSlot('secondary', true); }
    this.audio.playReloadStep('equip', { gain: 0.7 });
  }

  dropPrimaryOnDeath() {
    const p = this.player;
    const inst = p.slots.primary;
    if (!inst) return;
    const pos = this.clampPickupPos(p.pos.x + randRange(-0.6, 0.6), p.pos.z + randRange(-0.6, 0.6));
    this.spawnPickup(inst.id, inst.ammo, inst.reserve, pos);
    p.slots.primary = null;
  }

  dropBotWeapon(bot) {
    if (!bot.primaryId || bot.weaponId !== bot.primaryId) return;
    if (this.pickups.length >= 10) return;
    const pos = this.clampPickupPos(bot.pos.x + randRange(-0.5, 0.5), bot.pos.z + randRange(-0.5, 0.5));
    this.spawnPickup(bot.primaryId, bot.ammo, bot.reserve, pos);
  }

  clampPickupPos(x, z) {
    for (const c of this.world.colliders) {
      if (0.3 > c.maxY || 1.4 < c.minY) continue;
      if (x > c.minX - 0.3 && x < c.maxX + 0.3 && z > c.minZ - 0.3 && z < c.maxZ + 0.3) {
        const dl = Math.abs(x - (c.minX - 0.35)), dr = Math.abs(c.maxX + 0.35 - x), dt2 = Math.abs(z - (c.minZ - 0.35)), db = Math.abs(c.maxZ + 0.35 - z);
        const m = Math.min(dl, dr, dt2, db);
        if (m === dl) x = c.minX - 0.35; else if (m === dr) x = c.maxX + 0.35; else if (m === dt2) z = c.minZ - 0.35; else z = c.maxZ + 0.35;
      }
    }
    const b = this.world.bounds;
    return { x: clamp(x, -b, b), z: clamp(z, -b, b) };
  }

  nearbyPickup(range = 2.5) {
    const p = this.player;
    let best = null, bestD = range;
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      const d = Math.hypot(pk.pos.x - p.pos.x, pk.pos.z - p.pos.z);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  takePickup(index) {
    const p = this.player;
    const pk = this.pickups[index];
    if (!pk || !p.alive) return false;
    const w = WEAPONS[pk.weaponId];
    if (!w) return false;
    const slot = w.slot;
    const existing = p.slots[slot];
    if (existing && existing.id === pk.weaponId) {
      // Same weapon: merge reserve ammo and free the pickup.
      existing.reserve = Math.min(w.reserve * 2, (existing.reserve || 0) + (pk.reserve || 0) + 30);
    } else {
      if (existing) {
        const pos = this.clampPickupPos(p.pos.x - Math.sin(p.yaw) * -0.6, p.pos.z - Math.cos(p.yaw) * -0.6);
        this.spawnPickup(existing.id, existing.ammo, existing.reserve, pos, true);
      }
      p.slots[slot] = { id: pk.weaponId, ammo: pk.ammo, reserve: pk.reserve };
      p.reloading = false;
      if (slot === 'primary' || p.currentSlot === slot) {
        p.scoped = false; p.scopeLevel = 0; this.emit('scope', { active: false });
        p.lastSlot = p.currentSlot; p.currentSlot = slot;
        p.drawEnd = this.now + w.drawTime;
        this.switchViewWeapon(pk.weaponId, false);
      }
    }
    this.scene.remove(pk.mesh);
    this.pickups.splice(index, 1);
    this.audio.playPickup();
    return true;
  }

  tryPickup() {
    if (!this.player.alive) return;
    const idx = this.nearbyPickup(2.6);
    if (idx === null) return;
    this.takePickup(idx);
  }

  updatePickups(dt) {
    const p = this.player;
    const now = this.now;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.t += dt;
      pk.mesh.rotation.y += dt * 1.35;
      pk.mesh.position.y = 0.5 + Math.sin(now * 2.1 + pk.phase) * 0.07;
      if (pk.t > 60) { this.scene.remove(pk.mesh); this.pickups.splice(i, 1); continue; }
      if (!p.alive || this.matchOver || now < pk.blockUntil) continue;
      const d = Math.hypot(pk.pos.x - p.pos.x, pk.pos.z - p.pos.z);
      const w = WEAPONS[pk.weaponId];
      // Walk-over pickup when the matching slot is empty.
      if (d < 1.15 && w.slot === 'primary' && !p.slots.primary) { this.takePickup(i); }
    }
  }

  // =======================================================================
  // Spawn protection, grenades and flashbangs
  // =======================================================================
  clearSpawnProtect() {
    const p = this.player;
    if (p.spawnProtectUntil > this.now) p.spawnProtectUntil = 0;
  }

  // Start the throw wind-up. The grenade leaves the hand at releaseAt, then
  // the next weapon is drawn. This keeps the hand animation and the projectile
  // in sync instead of snapping to the next weapon on the click frame.
  throwGrenade(w, inst) {
    const p = this.player;
    if (this._throw) return;
    const now = this.now;
    // Throwing counts as using a weapon and ends the spawn shield.
    this.clearSpawnProtect();
    p.fireCooldown = now + 0.85;
    this._throw = { start: now, releaseAt: 0.34, def: w, inst, released: false };
  }

  updateThrow() {
    const th = this._throw;
    if (!th) return;
    if (!th.released && this.now - th.start >= th.releaseAt) {
      th.released = true;
      this.releaseThrow(th);
    }
  }

  releaseThrow(th) {
    this._throw = null;
    const p = this.player;
    if (!p.alive || this.matchOver) return;
    const now = this.now;
    const cam = this.camera;
    cam.updateMatrixWorld(true);
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    // Start slightly in front of the eyes so the grenade never clips the holder.
    const origin = new THREE.Vector3(p.pos.x, p.pos.y + p.eyeHeight - 0.08, p.pos.z).addScaledVector(dir, 0.5);
    const vel = dir.clone().multiplyScalar(th.def.throwSpeed || 19);
    vel.y += 2.4;
    vel.x += p.vel.x * 0.35; vel.z += p.vel.z * 0.35;
    const mesh = createWeaponModel(th.def.id);
    mesh.scale.setScalar(1.9);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.grenades.push({
      weaponId: th.def.id, def: th.def, mesh, pos: origin.clone(), vel,
      fuse: th.def.fuse || 1.6, ownerCid: this.clientId, ownerTeam: this.localTeam,
      ownerChar: this.charId, ownerIsPlayer: true,
      spin: new THREE.Vector3(randRange(-8, 8), randRange(-8, 8), randRange(-8, 8)),
    });
    if (th.inst) th.inst.ammo = Math.max(0, (th.inst.ammo || 1) - 1);
    this.audio.playGrenadeThrow({ pan: 0 });
    this.alertBotsFromSound(p.pos, this.localTeam, 12);
    if (p.slots.grenade === th.inst) p.slots.grenade = null;
    if (p.currentSlot === 'grenade') {
      const next = p.slots.primary ? 'primary' : p.slots.secondary ? 'secondary' : 'melee';
      p.lastSlot = p.currentSlot;
      p.currentSlot = next;
      const nextId = p.slots[next]?.id || 'knife';
      const nw = WEAPONS[nextId] || WEAPONS.knife;
      p.reloading = false; p.scoped = false; p.scopeLevel = 0;
      this.emit('scope', { active: false });
      p.drawEnd = now + (nw.drawTime || 0.5) * 0.9;
      p.fireCooldown = now + 0.55;
      this.switchViewWeapon(nextId, false);
    }
  }

  updateGrenades(dt) {
    if (!this.grenades.length) return;
    const colliders = this.world.colliders;
    const b = this.world.bounds;
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vel.y -= GRAVITY * dt;
      const step = g.vel.clone().multiplyScalar(dt);
      const dist = step.length();
      if (dist > 1e-5) {
        const dir = step.clone().multiplyScalar(1 / dist);
        const hit = raycastColliders(g.pos, dir, colliders, dist + 0.06, true);
        if (hit) {
          const n = hit.normal;
          const vn = g.vel.dot(n);
          if (vn < 0) g.vel.addScaledVector(n, -vn * 1.45);
          g.vel.multiplyScalar(0.55);
          g.pos.addScaledVector(dir, Math.max(0, hit.dist - 0.06));
          if (vn < -1.2) {
            this.audio.playGrenadeBounce({ gain: clamp(Math.abs(vn) / 8, 0.15, 1), pan: this.sectorPan(g.pos) });
            this.alertBotsFromSound(g.pos, g.ownerTeam, 7);
          }
        } else {
          g.pos.add(step);
        }
      }
      if (g.pos.y < 0.09) {
        g.pos.y = 0.09;
        if (g.vel.y < -0.8) {
          g.vel.y *= -0.35; g.vel.x *= 0.62; g.vel.z *= 0.62;
          this.audio.playGrenadeBounce({ gain: 0.4, pan: this.sectorPan(g.pos) });
        } else {
          g.vel.y = 0; g.vel.x *= Math.exp(-4.5 * dt); g.vel.z *= Math.exp(-4.5 * dt);
        }
      }
      if (Math.abs(g.pos.x) > b - 0.1) { g.pos.x = clamp(g.pos.x, -(b - 0.1), b - 0.1); g.vel.x *= -0.4; }
      if (Math.abs(g.pos.z) > b - 0.1) { g.pos.z = clamp(g.pos.z, -(b - 0.1), b - 0.1); g.vel.z *= -0.4; }
      g.mesh.position.copy(g.pos);
      g.mesh.rotation.x += g.spin.x * dt; g.mesh.rotation.y += g.spin.y * dt; g.mesh.rotation.z += g.spin.z * dt;
      if (g.fuse <= 0) {
        this.scene.remove(g.mesh);
        g.mesh.traverse?.((o) => { if (o.isMesh) o.geometry?.dispose?.(); });
        this.grenades.splice(i, 1);
        this.explodeGrenade(g);
      }
    }
  }

  explodeGrenade(g) {
    const pos = g.pos.clone();
    pos.y = Math.max(0.1, pos.y);
    const w = g.def;
    const now = this.now;
    if (w.id === 'flashbang') {
      const burstAt = pos.clone(); burstAt.y += 0.2;
      this.effects.spawnFlashBurst(burstAt);
      this.audio.playFlashbang({ local: false, distance: Math.hypot(pos.x - this.player.pos.x, pos.z - this.player.pos.z), pan: this.sectorPan(pos) });
      const radius = w.flashRadius || 11;
      for (const bot of this.bots.values()) {
        if (!bot.alive) continue;
        const eye = new THREE.Vector3(bot.pos.x, bot.pos.y + bot.char.height * 0.88, bot.pos.z);
        const d = eye.distanceTo(pos);
        if (d > radius) continue;
        if (segmentBlocked(pos, eye, this.world.colliders, true)) continue;
        const k = clamp(1 - d / radius, 0, 1);
        const dur = (w.flashDuration || 4.2) * (0.35 + 0.65 * k);
        bot.blindUntil = Math.max(bot.blindUntil || 0, now + dur);
        bot.targetVisible = false; bot.hadVisible = false;
      }
      this.applyPlayerFlash(pos, w);
      if (this.channel?.sendFlash) this.channel.sendFlash({ x: pos.x, y: pos.y, z: pos.z, weaponId: w.id });
      this.alertBotsFromSound(pos, g.ownerTeam, 26);
      return;
    }
    // HE grenade blast.
    const radius = w.radius || 8.5;
    this.effects.spawnExplosion(pos, radius);
    const pDist = Math.hypot(pos.x - this.player.pos.x, pos.z - this.player.pos.z);
    this.audio.playExplosion({ local: pDist < radius * 2.2, distance: pDist, pan: this.sectorPan(pos) });
    this._shake = Math.min(1.6, (this._shake || 0) + clamp(1 - pDist / (radius * 2.5), 0, 1) * 1.1);
    const center = pos.clone(); center.y += 0.15;
    const blastDmg = (d) => w.damage * Math.pow(clamp(1 - d / radius, 0, 1), 1.25);
    for (const bot of this.bots.values()) {
      if (!bot.alive || bot.team === g.ownerTeam) continue;
      const chest = new THREE.Vector3(bot.pos.x, bot.pos.y + bot.char.height * 0.62, bot.pos.z);
      const d = chest.distanceTo(center);
      if (d > radius) continue;
      if (segmentBlocked(center, chest, this.world.colliders, true)) continue;
      const dmg = blastDmg(d);
      if (dmg <= 1) continue;
      this.dealBotDamage(bot, dmg, w, { headshot: false, attacker: this.player, attackerName: this.localChar.name, attackerChar: this.charId, attackerTeam: this.localTeam, attackerId: this.charId, dist: d });
    }
    for (const r of this.remotes.values()) {
      if (!r.alive || r.team === g.ownerTeam) continue;
      const chest = new THREE.Vector3(r.pos.x, 1.0, r.pos.z);
      const d = chest.distanceTo(center);
      if (d > radius) continue;
      if (segmentBlocked(center, chest, this.world.colliders, true)) continue;
      const dmg = blastDmg(d);
      if (dmg <= 1) continue;
      this.channel.sendHit({ to: r.cid, fromTeam: this.localTeam, fromChar: this.charId, weaponId: 'hegrenade', dmg, headshot: false, dist: d });
    }
    if (g.ownerIsPlayer && this.player.alive) {
      const pEye = new THREE.Vector3(this.player.pos.x, this.player.pos.y + 0.9, this.player.pos.z);
      const d = pEye.distanceTo(center);
      const selfR = radius * 0.72;
      if (d < selfR && !segmentBlocked(center, pEye, this.world.colliders, true)) {
        const dmg = w.damage * 0.65 * Math.pow(clamp(1 - d / selfR, 0, 1), 1.2);
        if (dmg > 1) this.damagePlayer(dmg, { weaponId: 'hegrenade', headshot: false, attackerName: this.localChar.name, attackerChar: this.charId, attackerTeam: this.localTeam, attackerId: this.charId, isBot: false, dir: null });
      }
    }
    this.alertBotsFromSound(pos, g.ownerTeam, 45);
  }

  applyPlayerFlash(pos, w) {
    const p = this.player;
    if (!p.alive || this.matchOver) return;
    const radius = w.flashRadius || 11;
    const eye = new THREE.Vector3(p.pos.x, p.pos.y + p.eyeHeight, p.pos.z);
    const d = eye.distanceTo(pos);
    if (d > radius) return;
    if (segmentBlocked(pos, eye, this.world.colliders, true)) return;
    const distK = clamp(1 - d / radius, 0, 1);
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const toFlash = pos.clone().sub(eye).normalize();
    const facing = clamp(dir.dot(toFlash), -1, 1);
    const viewK = 0.4 + 0.6 * clamp((facing + 0.15) / 1.15, 0, 1);
    const power = clamp(distK * viewK, 0, 1);
    if (power < 0.12) return;
    const dur = (w.flashDuration || 4.2) * (0.3 + 0.7 * power);
    this.flashStart = this.now;
    this.flashUntil = this.now + dur;
    this.flashDur = dur;
    this.flashPeak = clamp(0.35 + power * 0.75, 0, 1);
    this.audio.playFlashbang({ local: true, blinded: true, duration: dur, pan: this.sectorPan(pos) });
    this.emit('flash', { duration: dur, power });
  }

  getFlashAlpha() {
    if (this.now >= this.flashUntil || !this.player.alive) return 0;
    const remain = (this.flashUntil - this.now) / Math.max(0.01, this.flashDur);
    return this.flashPeak * Math.pow(clamp(remain, 0, 1), 0.75);
  }

  // =======================================================================
  // Damage, kills and scoring
  // =======================================================================
  addScore(team, n = 1) {
    if (this.matchOver) return;
    if (team !== 'alpha' && team !== 'bravo') return;
    this.score[team] = Math.min(SCORE_LIMIT, this.score[team] + n);
  }

  applyPlayerArmor(raw, weapon, headshot) {
    const p = this.player;
    let hpDmg = raw;
    if (p.armor > 0) {
      const pen = weapon.armorPen ?? 0.75;
      hpDmg = raw * pen;
      const absorbed = Math.max(0, raw - hpDmg);
      const keepFactor = headshot ? (p.helmet ? 0.55 : 0.42) : 0.5;
      const armorLoss = Math.min(p.armor, absorbed * keepFactor);
      p.armor = Math.max(0, p.armor - armorLoss);
    }
    return hpDmg;
  }

  hurtPlayer(dmg, killerName, killerChar, killerTeam, weaponId, headshot, killerRef, dir) {
    const p = this.player;
    if (!p.alive) return 0;
    // Spawn shield: no damage until the timer runs out or the player fires.
    if (this.now < (p.spawnProtectUntil || 0)) return 0;
    const final = Math.max(1, Math.round(dmg));
    p.hp -= final;
    p.lastHurtT = this.now;
    this.audio.playHurt();
    this._shake = Math.min(1.4, (this._shake || 0) + clamp(final / 70, 0.12, 0.6));
    this.emit('hurt', { dmg: final, hp: Math.max(0, p.hp), headshot: !!headshot, dir: dir || null, killerName: killerName || 'Player' });
    return final;
  }

  damagePlayer(rawBody, meta) {
    const p = this.player;
    if (!p.alive || this.matchOver) return;
    if (this.now < (p.spawnProtectUntil || 0)) return;
    const w = WEAPONS[meta.weaponId] || WEAPONS.usp;
    let raw = rawBody * (meta.headshot ? w.headMult : 1);
    raw = this.applyPlayerArmor(raw, w, !!meta.headshot);
    this.hurtPlayer(raw, meta.attackerName, meta.attackerChar, meta.attackerTeam, meta.weaponId, !!meta.headshot, meta.isBot ? { id: meta.attackerId, isBot: true } : { cid: meta.attackerId, isBot: false }, meta.dir);
    if (p.hp <= 0) {
      this.finishPlayerDeath({
        weaponId: meta.weaponId, headshot: !!meta.headshot, attackerName: meta.attackerName, attackerChar: meta.attackerChar,
        attackerTeam: this.enemyTeam, attackerId: meta.attackerId, isBot: !!meta.isBot,
      });
    }
  }

  finishPlayerDeath(meta) {
    const p = this.player;
    if (!p.alive) return;
    p.hp = 0; p.alive = false; p.deaths++; p.respawnAt = this.now + RESPAWN_TIME;
    p.spawnProtectUntil = 0; this.flashUntil = -99; this.flashPeak = 0;
    this._throw = null;
    p.reloading = false; p.scoped = false; p.scopeLevel = 0; p.inspectT = 0; p.bloom = 0; p.streak = 0;
    this.mouseDown = false; this._recoilRecover = 0;
    this.dropPrimaryOnDeath();
    this.audio.playDeath();
    this.emit('scope', { active: false });
    const weapon = WEAPONS[meta.weaponId] || WEAPONS.usp;
    const reward = weapon.killReward ?? 300;
    const killerChar = meta.attackerChar || '';
    const killerName = meta.attackerName || CHAR_BY_ID[killerChar]?.name || 'Player';
    if (meta.isBot) {
      const bot = this.bots.get(killerChar);
      if (bot) { bot.kills++; if (meta.headshot) bot.headshots++; bot.money = Math.min(MAX_MONEY, (bot.money || 0) + reward); }
    } else {
      const r = this.remotes.get(killerChar);
      if (r) r.kills = (r.kills || 0) + 1;
    }
    this.addScore(this.enemyTeam, 1);
    const entry = {
      killerName, killerChar, killerTeam: this.enemyTeam, victimName: this.localChar.name, victimChar: this.charId,
      victimTeam: this.localTeam, weaponId: meta.weaponId, headshot: !!meta.headshot, isLocalVictim: true, killerIsBot: !!meta.isBot, victimIsBot: false,
    };
    this.emit('killfeed', entry);
    if (meta.isBot) this.netFeed({ ...entry, victimCid: this.clientId });
    this.emit('localDeath', {
      killerName, killerChar, killerTeam: this.enemyTeam, weaponId: meta.weaponId, headshot: !!meta.headshot,
      isBot: !!meta.isBot, reward, respawnIn: RESPAWN_TIME,
    });
    this.checkMatchEnd();
  }

  damageBot(bot, rawBody, weapon, meta) {
    if (!bot.alive || this.matchOver) return { killed: false, dmg: 0 };
    let raw = rawBody * (meta.headshot ? weapon.headMult : 1);
    let dmg = raw;
    if (bot.armor > 0) {
      const pen = weapon.armorPen ?? 0.75;
      const hpDmg = raw * pen;
      const armorLoss = Math.min(bot.armor, Math.max(0, raw - hpDmg) * 0.5);
      bot.armor = Math.max(0, bot.armor - armorLoss);
      dmg = hpDmg;
    }
    dmg = Math.max(1, Math.round(dmg));
    bot.hp -= dmg;
    bot.lastHurtT = this.now;
    if (meta.attacker && meta.attacker !== this.player) this.botDirector.onBotDamaged(bot, meta.attacker);
    else if (meta.attacker === this.player) this.botDirector.onBotDamaged(bot, this.player);
    if (meta.attacker === this.player) this.emit('damageDealt', { dmg, charId: bot.id, name: bot.name });
    let killed = false;
    if (bot.hp <= 0) { killed = true; this.killBot(bot, weapon, meta); }
    if (this.isHostNow() && this.channel.roomId === this.room.id && typeof this.channel.sendBotHurt === 'function') {
      const byCid = meta.attackerCid || (meta.attacker === this.player ? this.clientId : '');
      this.channel.sendBotHurt({
        botId: bot.id, hp: Math.max(0, Math.round(bot.hp)), dmg, headshot: !!meta.headshot, killed,
        weaponId: weapon.id, reward: weapon.killReward ?? 300, byCid,
      });
    }
    return { killed, dmg };
  }

  killBot(bot, weapon, meta) {
    if (!bot.alive) return;
    bot.alive = false; bot.hp = 0; bot.deaths++; bot.deadT = 0; bot.respawnAt = this.now + RESPAWN_TIME;
    bot.reloading = false; bot.targetRef = null; bot.killedBy = meta || null;
    if (bot.label) bot.label.visible = false;
    const reward = weapon.killReward ?? 300;
    if (meta && meta.attacker === this.player) {
      const p = this.player;
      p.kills++; p.streak = (p.streak || 0) + 1;
      if (meta.headshot) p.headshots++;
      p.money = Math.min(MAX_MONEY, p.money + reward);
      this.addScore(this.localTeam, 1);
      this.audio.playKillConfirm();
      const entry = {
        killerName: this.localChar.name, killerChar: this.charId, killerTeam: this.localTeam, victimName: bot.name,
        victimChar: bot.id, victimTeam: bot.team, weaponId: weapon.id, headshot: !!meta.headshot, isLocalKiller: true, killerIsBot: false, victimIsBot: true,
      };
      this.emit('killfeed', entry);
      this.netFeed({ ...entry, killerCid: this.clientId });
      this.emit('localKill', {
        victimName: bot.name, victimChar: bot.id, victimTeam: bot.team, weaponId: weapon.id,
        headshot: !!meta.headshot, reward, streak: p.streak,
      });
    } else if (meta && meta.attacker && meta.attacker.isBot) {
      const killer = meta.attacker;
      killer.kills++; if (meta.headshot) killer.headshots = (killer.headshots || 0) + 1;
      killer.money = Math.min(MAX_MONEY, (killer.money || 0) + reward);
      this.addScore(killer.team, 1);
      const entry = {
        killerName: killer.name, killerChar: killer.id, killerTeam: killer.team, victimName: bot.name, victimChar: bot.id,
        victimTeam: bot.team, weaponId: weapon.id, headshot: !!meta.headshot, killerIsBot: true, victimIsBot: true,
      };
      this.emit('killfeed', entry);
      this.netFeed(entry);
    } else if (meta && meta.attackerCid) {
      // A remote human (non-host player) killed this bot; the host applied the damage.
      const name = meta.attackerName || 'Player';
      const team = meta.attackerTeam === 'alpha' || meta.attackerTeam === 'bravo' ? meta.attackerTeam : (CHAR_BY_ID[meta.attackerChar]?.team || this.enemyTeam);
      const r = this.remotes.get(meta.attackerChar);
      if (r) { r.kills = (r.kills || 0) + 1; if (meta.headshot) r.headshots = (r.headshots || 0) + 1; }
      this.addScore(team, 1);
      const entry = {
        killerName: name, killerChar: meta.attackerChar || '', killerTeam: team, victimName: bot.name, victimChar: bot.id,
        victimTeam: bot.team, weaponId: weapon.id, headshot: !!meta.headshot, killerIsBot: false, victimIsBot: true,
      };
      this.emit('killfeed', { ...entry, isLocalKiller: false });
      this.netFeed({ ...entry, killerCid: meta.attackerCid });
    }
    this.dropBotWeapon(bot);
    this.checkMatchEnd();
  }

  updateRespawns() {
    if (this.matchOver || !this.isHostNow()) return;
    const now = this.now;
    for (const bot of this.bots.values()) {
      if (!bot.alive && now >= bot.respawnAt) this.respawnBot(bot);
    }
  }

  respawnBot(bot) {
    const sp = this.world.spawns[bot.team][bot.slotIndex % 5] || new THREE.Vector3();
    bot.pos.copy(sp); bot.pos.y = 0;
    bot.yaw = spawnYaw(bot.team); bot.aimYaw = bot.yaw; bot.aimPitch = 0;
    bot.hp = MAX_HP; bot.armor = 0; bot.helmet = false; bot.alive = true; bot.deadT = 0;
    bot.rig.root.visible = true;
    bot.rig.root.rotation.set(0, bot.yaw, 0);
    bot.rig.root.position.copy(bot.pos);
    bot.rig.torso.rotation.x = 0;
    if (bot.label) bot.label.visible = true;
    this.botDirector.onBotSpawned(bot, false);
  }

  // =======================================================================
  // Host-authoritative match sync
  // =======================================================================
  isHostNow() {
    if (this.channel.roomId !== this.room.id) return true;
    return typeof this.channel.isHost === 'function' ? this.channel.isHost() : true;
  }

  sendBotSnapshot() {
    if (!this.isHostNow() || this.channel.roomId !== this.room.id || typeof this.channel.sendBots !== 'function') return;
    const bots = [];
    for (const b of this.bots.values()) {
      bots.push({
        id: b.id, x: +b.pos.x.toFixed(2), z: +b.pos.z.toFixed(2), yaw: +(b.yaw || 0).toFixed(3), p: +(b.aimPitch || 0).toFixed(3),
        hp: Math.round(b.hp), ar: Math.round(b.armor || 0), al: b.alive ? 1 : 0, w: b.weaponId,
        mv: +(b.moveSpeed || 0).toFixed(2), k: b.kills | 0, d: b.deaths | 0, hs: b.headshots | 0, m: Math.round(b.money || 0),
      });
    }
    this.channel.sendBots({ bots, score: { alpha: this.score.alpha, bravo: this.score.bravo }, timeLeft: +this.timeLeft.toFixed(2) });
  }

  onBotSnapshot(msg) {
    if (!this.running || this.stopping || msg.roomId !== this.room.id || this.isHostNow()) return;
    if (msg.score) { this.score.alpha = msg.score.alpha | 0; this.score.bravo = msg.score.bravo | 0; }
    if (typeof msg.timeLeft === 'number') this.timeLeft = msg.timeLeft;
    for (const s of msg.bots || []) {
      const bot = this.bots.get(s.id);
      if (!bot || !bot.rig) continue;
      bot.hp = s.hp; bot.armor = s.ar || 0; bot.kills = s.k; bot.deaths = s.d; bot.headshots = s.hs; bot.money = s.m;
      if (s.w && s.w !== bot.weaponId && WEAPONS[s.w]) {
        bot.weaponId = s.w;
        try { setCharacterWeapon(bot.rig, createWeaponModel(s.w), s.w); } catch { /* keep the old model */ }
      }
      bot.snapX = s.x; bot.snapZ = s.z; bot.snapYaw = s.yaw; bot.snapPitch = s.p || 0; bot.snapMove = s.mv || 0;
      const alive = !!s.al;
      if (alive && !bot.alive) {
        bot.alive = true; bot.deadT = 0; bot.hp = s.hp;
        bot.pos.set(s.x, 0, s.z);
        bot.yaw = s.yaw; bot.aimYaw = s.yaw; bot.aimPitch = s.p || 0;
        bot.rig.root.visible = true;
        bot.rig.root.rotation.set(0, s.yaw, 0);
        bot.rig.root.position.set(s.x, 0, s.z);
        if (bot.label) bot.label.visible = true;
      } else if (!alive && bot.alive) {
        bot.alive = false; bot.hp = 0; bot.deadT = 0; bot.targetRef = null;
        if (bot.label) bot.label.visible = false;
      }
      if (!bot.hasSnap) {
        bot.hasSnap = true;
        bot.pos.set(s.x, 0, s.z); bot.yaw = s.yaw; bot.aimYaw = s.yaw;
        bot.rig.root.position.set(s.x, 0, s.z); bot.rig.root.rotation.set(0, s.yaw, 0);
      }
    }
  }

  updateBots(dt) {
    if (this.isHostNow()) { this.botDirector.update(dt); return; }
    for (const bot of this.bots.values()) {
      if (!bot.rig) continue;
      if (!bot.alive) {
        bot.deadT = Math.min(1, (bot.deadT || 0) + dt * 3.8);
        bot.rig.root.rotation.x = -bot.deadT * Math.PI * 0.47;
        bot.rig.root.position.y = (bot.pos.y || 0) + 0.12 * bot.deadT;
        continue;
      }
      if (bot.hasSnap) {
        const dx = bot.snapX - bot.pos.x, dz = bot.snapZ - bot.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 7) { bot.pos.x = bot.snapX; bot.pos.z = bot.snapZ; }
        else { const k = 1 - Math.exp(-14 * dt); bot.pos.x += dx * k; bot.pos.z += dz * k; }
        bot.pos.y = 0;
        bot.yaw = angleDamp(bot.yaw, bot.snapYaw ?? bot.yaw, 12, dt);
        bot.aimPitch = bot.snapPitch || 0;
        bot.moveSpeed = bot.snapMove || 0;
      }
      bot.rig.root.position.set(bot.pos.x, 0, bot.pos.z);
      bot.rig.root.rotation.set(0, bot.yaw, 0);
      updateCharacterRig(bot.rig, dt, bot.moveSpeed || 0, bot.aimPitch || 0);
    }
  }

  // Damage a bot. The host applies it; other players ask the host to apply it.
  dealBotDamage(bot, baseDmg, weapon, meta) {
    if (!bot || !weapon) return { killed: false, dmg: 0 };
    if (this.isHostNow()) return this.damageBot(bot, baseDmg, weapon, meta || {});
    if (typeof this.channel.sendBotHit === 'function') {
      this.channel.sendBotHit({ botId: bot.id, weaponId: weapon.id, dmg: baseDmg, headshot: !!meta?.headshot, dist: meta?.dist || 0 });
    }
    return { killed: false, dmg: baseDmg, pending: true };
  }

  onBotHitRequest(msg) {
    if (!this.running || this.stopping || this.matchOver || msg.roomId !== this.room.id || !this.isHostNow()) return;
    if (!msg.cid || !msg.charId) return;
    const remote = this.remotes.get(msg.charId);
    if (!remote || !remote.alive || remote.cid !== msg.cid) return;
    const bot = this.bots.get(msg.botId);
    if (!bot || !bot.alive || bot.team === remote.team) return;
    const weapon = WEAPONS[msg.weaponId];
    if (!weapon) return;
    let dmg = Number(msg.dmg) || 0;
    if (!(dmg > 0)) return;
    dmg = Math.min(dmg, 1000);
    this.damageBot(bot, dmg, weapon, {
      headshot: !!msg.headshot, attacker: remote, attackerName: remote.name, attackerChar: msg.charId,
      attackerTeam: remote.team, attackerCid: msg.cid, dist: msg.dist || 0,
    });
  }

  onBotHurt(msg) {
    if (!this.running || this.stopping || msg.roomId !== this.room.id || this.isHostNow()) return;
    const bot = this.bots.get(msg.botId);
    if (bot) {
      if (typeof msg.hp === 'number') bot.hp = msg.hp;
      if (msg.killed) {
        bot.hp = 0;
        if (bot.alive) { bot.alive = false; bot.deadT = 0; bot.targetRef = null; if (bot.label) bot.label.visible = false; }
      }
    }
    if (msg.byCid !== this.clientId) return;
    const p = this.player;
    this.emit('hitmarker', { headshot: !!msg.headshot, kill: !!msg.killed });
    if (msg.killed) {
      const weapon = WEAPONS[msg.weaponId] || WEAPONS.usp;
      const reward = msg.reward ?? weapon.killReward ?? 300;
      p.kills++; p.streak = (p.streak || 0) + 1;
      if (msg.headshot) p.headshots++;
      p.money = Math.min(MAX_MONEY, p.money + reward);
      this.audio.playKillConfirm();
      if (bot) this.emit('localKill', { victimName: bot.name, victimChar: bot.id, victimTeam: bot.team, weaponId: msg.weaponId, headshot: !!msg.headshot, reward, streak: p.streak });
    }
  }

  netFeed(entry) {
    if (!this.isHostNow() || this.channel.roomId !== this.room.id || typeof this.channel.sendFeed !== 'function') return;
    this.channel.sendFeed(entry);
  }

  onNetFeed(msg) {
    if (!this.running || this.stopping || msg.roomId !== this.room.id || this.isHostNow()) return;
    const entry = msg.entry;
    if (!entry) return;
    const localIsKiller = !!entry.killerCid && entry.killerCid === this.clientId;
    const localIsVictim = !!entry.victimCid && entry.victimCid === this.clientId;
    this.emit('killfeed', { ...entry, isLocalKiller: localIsKiller, isLocalVictim: localIsVictim });
  }

  onNetMatchEnd(msg) {
    if (!this.running || this.stopping || this.matchOver || msg.roomId !== this.room.id) return;
    this.finishMatch(msg.reason || 'score');
  }

  // =======================================================================
  // Remote humans, roster labels
  // =======================================================================
  updateRemotes(dt) {
    for (const r of this.remotes.values()) {
      if (!r.rig) continue;
      if (!r.hasState) { if (r.alive) updateCharacterRig(r.rig, dt, 0, 0); continue; }
      if (r.alive) {
        const dx = r.targetPos.x - r.pos.x, dz = r.targetPos.z - r.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 7) { r.pos.x = r.targetPos.x; r.pos.z = r.targetPos.z; }
        else { const k = 1 - Math.exp(-14 * dt); r.pos.x += dx * k; r.pos.z += dz * k; }
        r.pos.y = 0;
        r.yaw = angleDamp(r.yaw, r.targetYaw, 12, dt);
        r.rig.root.visible = true;
        r.rig.root.position.set(r.pos.x, 0, r.pos.z);
        r.rig.root.rotation.set(0, r.yaw, 0);
        updateCharacterRig(r.rig, dt, r.moveSpeed, r.pitch);
      } else {
        r.deadT = Math.min(1, r.deadT + dt * 3.8);
        r.rig.root.rotation.x = -r.deadT * Math.PI * 0.47;
        r.rig.root.position.y = 0.12 * r.deadT;
        if (r.label) r.label.visible = false;
      }
    }
  }

  updateLabelVisibility() {
    const p = this.player;
    const camPos = this.camera.position;
    const target = new THREE.Vector3();
    for (const bot of this.bots.values()) {
      if (!bot.label) continue;
      let vis = false;
      if (bot.alive && !this.matchOver) {
        const d = Math.hypot(bot.pos.x - p.pos.x, bot.pos.z - p.pos.z);
        if (d < 55) {
          if (bot.team === this.localTeam) vis = true;
          else {
            target.set(bot.pos.x, bot.pos.y + bot.char.height * 0.72, bot.pos.z);
            vis = !segmentBlocked(camPos, target, this.world.colliders, true);
          }
        }
      }
      bot.label.visible = vis;
    }
    for (const r of this.remotes.values()) {
      if (!r.label) continue;
      let vis = false;
      if (r.alive && r.hasState && !this.matchOver) {
        const d = Math.hypot(r.pos.x - p.pos.x, r.pos.z - p.pos.z);
        if (d < 55) {
          if (r.team === this.localTeam) vis = true;
          else {
            target.set(r.pos.x, 1.35, r.pos.z);
            vis = !segmentBlocked(camPos, target, this.world.colliders, true);
          }
        }
      }
      r.label.visible = vis;
    }
  }

  // =======================================================================
  // Buy menu
  // =======================================================================
  getBuyTimeLeft() { return Math.max(0, this.player.buyT - this.now); }

  getBuyState() {
    const p = this.player;
    return {
      money: p.money, buyLeft: this.getBuyTimeLeft(), armor: p.armor, helmet: p.helmet, team: this.localTeam,
      slots: {
        primary: p.slots.primary ? { ...p.slots.primary } : null,
        secondary: p.slots.secondary ? { ...p.slots.secondary } : null,
        grenade: p.slots.grenade ? { ...p.slots.grenade } : null,
      },
      canBuy: p.alive && !this.matchOver && this.getBuyTimeLeft() > 0,
    };
  }

  buyItem(itemId) {
    const p = this.player;
    if (!p.alive || this.matchOver) return { ok: false, reason: 'dead' };
    if (this.getBuyTimeLeft() <= 0) { this.audio.playDenied(); return { ok: false, reason: 'time' }; }
    const deny = (reason) => { this.audio.playDenied(); return { ok: false, reason }; };
    if (itemId === 'vest' || itemId === 'helmet') {
      let cost;
      if (itemId === 'vest') {
        if (p.armor >= 100) return deny('owned');
        cost = ARMOR_PRICES.vest;
        if (p.money < cost) return deny('money');
        p.armor = 100;
      } else {
        if (p.armor >= 100 && p.helmet) return deny('owned');
        cost = p.armor >= 100 ? ARMOR_PRICES.helmet - ARMOR_PRICES.vest : ARMOR_PRICES.helmet;
        if (p.money < cost) return deny('money');
        p.armor = 100; p.helmet = true;
      }
      p.money -= cost;
      this.audio.playBuy();
      this.emit('toast', { text: t('buyBought', { item: t(itemId === 'vest' ? 'armorVest' : 'armorHelmet') }) });
      this.emit('buyUpdate', this.getBuyState());
      return { ok: true, cost };
    }
    const w = WEAPONS[itemId];
    if (!w) return deny('missing');
    if (w.team && w.team !== this.localTeam) return deny('team');
    if (w.price > p.money) return deny('money');
    const slot = w.slot;
    const existing = p.slots[slot];
    if (existing && existing.id === itemId) return deny('owned');
    if (existing) {
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      const pos = this.clampPickupPos(p.pos.x + fx * 0.7, p.pos.z + fz * 0.7);
      this.spawnPickup(existing.id, existing.ammo, existing.reserve, pos, true);
    }
    p.money -= w.price;
    p.reloading = false;
    p.slots[slot] = { id: itemId, ammo: w.mag, reserve: w.reserve };
    p.scoped = false; p.scopeLevel = 0; this.emit('scope', { active: false });
    p.lastSlot = p.currentSlot; p.currentSlot = slot;
    p.drawEnd = this.now + w.drawTime;
    this.switchViewWeapon(itemId, false);
    this._autoReload = null;
    this.audio.playBuy();
    this.emit('toast', { text: t('buyBought', { item: t(w.nameKey) }) });
    this.emit('buyUpdate', this.getBuyState());
    return { ok: true, cost: w.price };
  }

  // =======================================================================
  // HUD, scoreboard and match flow
  // =======================================================================
  getHudState() {
    const p = this.player;
    const w = this.currentWeapon();
    const inst = this.currentInstance();
    const idx = this.nearbyPickup(2.6);
    const pk = idx !== null ? this.pickups[idx] : null;
    let respawnIn = 0;
    if (!p.alive && !this.matchOver) respawnIn = Math.max(0, p.respawnAt - this.now);
    return {
      hp: Math.max(0, Math.round(p.hp)), maxHp: MAX_HP, armor: Math.round(p.armor), helmet: p.helmet, alive: p.alive,
      aimTarget: this.getAimTarget(),
      money: p.money, kills: p.kills, deaths: p.deaths, headshots: p.headshots, streak: p.streak || 0,
      score: { alpha: this.score.alpha, bravo: this.score.bravo }, time: formatTime(this.timeLeft),
      timeSec: this.timeLeft, team: this.localTeam, weaponId: w.id, weaponName: t(w.nameKey), weaponCategory: w.category,
      ammo: w.melee ? null : (inst ? inst.ammo : 0), reserve: w.melee ? null : (inst ? inst.reserve : 0), mag: w.mag,
      reloading: p.reloading, reloadProgress: p.reloading ? clamp((this.now - p.reloadStart) / w.reloadTime, 0, 1) : 0,
      scoped: p.scoped, scopeLevel: p.scopeLevel, scopeLevels: w.scope ? w.scope.length : 0, scopeZoom: w.scope ? w.scope[p.scopeLevel] : 1,
      buyLeft: this.getBuyTimeLeft(), respawnIn, spread: this.currentSpreadRad(w),
      spawnProtect: Math.max(0, (p.spawnProtectUntil || 0) - this.now), flashAlpha: this.getFlashAlpha(),
      pickup: pk ? { name: pk.label, weaponId: pk.weaponId } : null,
      lock: this.player.slots.primary ? { name: t(this.player.slots.primary.id ? WEAPONS[this.player.slots.primary.id].nameKey : 'weaponPrimary'), ammo: this.player.slots.primary.ammo, reserve: this.player.slots.primary.reserve } : null,
    };
  }

  getScoreboard() {
    const rows = [];
    for (const char of CHARACTERS) {
      if (char.id === this.charId) {
        rows.push({ charId: char.id, char, team: char.team, isBot: false, isLocal: true, name: this.localChar.name, handle: this.playerName, kills: this.player.kills, deaths: this.player.deaths, hs: this.player.headshots, alive: this.player.alive, money: this.player.money });
      } else if (this.remotes.has(char.id)) {
        const r = this.remotes.get(char.id);
        rows.push({ charId: char.id, char, team: char.team, isBot: false, isLocal: false, name: char.name, handle: r.handle || '', kills: r.kills || 0, deaths: r.deaths || 0, hs: r.headshots || 0, alive: r.alive, money: 0 });
      } else if (this.bots.has(char.id)) {
        const b = this.bots.get(char.id);
        rows.push({ charId: char.id, char, team: char.team, isBot: true, isLocal: false, name: b.name, handle: '', kills: b.kills || 0, deaths: b.deaths || 0, hs: b.headshots || 0, alive: b.alive, money: b.money || 0 });
      }
    }
    return rows;
  }

  getMatchResult(reason = 'score') {
    const rows = this.getScoreboard();
    const a = this.score.alpha, b = this.score.bravo;
    const winner = a === b ? 'draw' : a > b ? 'alpha' : 'bravo';
    const sorted = rows.slice().sort((x, y) => (y.kills - x.kills) || (x.deaths - y.deaths));
    const mvp = sorted[0] || null;
    return {
      winner, reason, score: { alpha: a, bravo: b }, rows: sorted, localTeam: this.localTeam,
      localWon: winner === this.localTeam, draw: winner === 'draw', mvp,
      localKills: this.player.kills, localDeaths: this.player.deaths, mvpName: mvp ? (mvp.isBot ? mvp.name : (mvp.handle || mvp.name)) : '',
    };
  }

  checkMatchEnd() {
    if (this.matchOver || !this.isHostNow()) return;
    if (this.score.alpha >= SCORE_LIMIT || this.score.bravo >= SCORE_LIMIT) this.finishMatch('score');
  }

  finishMatch(reason = 'score') {
    if (this.matchOver) return;
    if (this.isHostNow() && this.channel.roomId === this.room.id && typeof this.channel.sendMatchEnd === 'function') this.channel.sendMatchEnd(reason);
    this.matchOver = true;
    this.matchEndT = this.now;
    this.keys.clear(); this.mouseDown = false;
    this.player.reloading = false; this.player.scoped = false;
    this.locked = false; this.mouseDown = false;
    this.emit('scope', { active: false });
    this.unsuppressUnlock = true;
    if (document.pointerLockElement === this.renderer?.domElement) { try { document.exitPointerLock(); } catch { /* ignore */ } }
    this.matchResult = this.getMatchResult(reason);
    this.emit('matchEnd', this.matchResult);
  }
}
