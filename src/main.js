// King of Shooter — application shell, menus, live rooms, HUD and game hooks.

import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import './style.css';
import * as THREE from 'three';
import {
  CHARACTERS, CHAR_BY_ID, MAPS, MAP_BY_ID, ROOMS, WEAPONS, BUY_GROUPS, ARMOR_PRICES,
  DEFAULT_SETTINGS, STORAGE_KEYS, SCORE_LIMIT, MATCH_TIME, BUY_TIME, MAX_HP,
} from './data.js';
import { t, setLanguage, getLanguage, tipList } from './i18n.js';
import { loadJSON, saveJSON, escapeHtml, icon, makeId, clamp, formatTime } from './utils.js';
import { AudioEngine } from './audio.js';
import { RoomChannel } from './multiplayer.js';
import { buildMap } from './maps.js';
import { Game } from './engine.js';

const ASSET = 'characters/';
const L = (en, zh) => (getLanguage() === 'zh' ? zh : en);
const weaponName = (id) => { const w = WEAPONS[id]; return w ? t(w.nameKey) : (id || ''); };
const charName = (id) => (CHAR_BY_ID[id] ? CHAR_BY_ID[id].name : (id || ''));
// Saving an operator under the old id must keep the same character after the
// jewysol/Woozy name swap (jewysol = aviator cat, Woozy = Hasidic man).
const SWAPPED_CHAR_IDS = { woozy: 'jewysol', jewysol: 'woozy' };
const migrateCharId = (id) => SWAPPED_CHAR_IDS[id] || id;

const SHELL = `
  <div id="screen"></div>
  <div id="game-root" class="hidden"></div>
  <div id="hud" class="hud hidden"></div>
  <div id="modal-root"></div>
  <div id="toast-root" class="toast-root"></div>
  <div id="transition"></div>
`;

class App {
  constructor() {
    const savedSettings = loadJSON(STORAGE_KEYS.settings, {}) || {};
    this.settings = { ...DEFAULT_SETTINGS, ...savedSettings };
    if (!['en', 'zh'].includes(this.settings.language)) this.settings.language = 'en';
    if (!['low', 'medium', 'high'].includes(this.settings.quality)) this.settings.quality = 'high';
    setLanguage(this.settings.language);

    let nm = loadJSON(STORAGE_KEYS.name, '');
    if (!nm || typeof nm !== 'string') nm = `Player${Math.floor(100 + Math.random() * 900)}`;
    this.name = nm.slice(0, 18);
    saveJSON(STORAGE_KEYS.name, this.name);

    this.audio = new AudioEngine(this.settings);
    this.channel = new RoomChannel({ clientId: makeId('p'), name: this.name });
    const storedCharId = loadJSON(STORAGE_KEYS.character, null);
    this.savedCharId = storedCharId ? migrateCharId(storedCharId) : null;
    if (storedCharId && this.savedCharId !== storedCharId) saveJSON(STORAGE_KEYS.character, this.savedCharId);
    this.screen = 'boot';
    this.roomId = null;
    this.myRoomChar = null;
    this.modal = null;
    this.modalReturn = null;
    this.game = null;
    this.lastHud = null;
    this.thumbnails = {};
    this.deployTimer = null;
    this.killpopupTimer = null;
    this.hitmarkerTimer = null;
    this.buyOpenData = null;
    this.chatOpen = false;
    this.scoreboardVisible = false;
    this._lobbySig = '';
    this._lastHudKey = {};
    this._deathInfo = null;
    this._lastSbRender = 0;

    this.el = {};
    this.el.app = document.getElementById('app');
    this.el.app.innerHTML = SHELL;
    this.el.screen = document.getElementById('screen');
    this.el.gameRoot = document.getElementById('game-root');
    this.el.hud = document.getElementById('hud');
    this.el.modalRoot = document.getElementById('modal-root');
    this.el.toastRoot = document.getElementById('toast-root');
    this.el.transition = document.getElementById('transition');

    this.bindGlobal();
    this.showLoading();
    this.boot();
  }

  // =======================================================================
  // Global events & audio unlock
  // =======================================================================
  bindGlobal() {
    const unlock = () => { try { this.audio.unlock(); this.audio.updateSettings(this.settings); } catch { /* ignore */ } };
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);

    const onClick = (e) => this.onUiClick(e);
    this.el.screen.addEventListener('click', onClick);
    this.el.modalRoot.addEventListener('click', onClick);
    this.el.hud.addEventListener('click', onClick);
    this.el.toastRoot.addEventListener('click', onClick);

    const onOver = (e) => this.onUiHover(e);
    this.el.screen.addEventListener('mouseover', onOver);
    this.el.modalRoot.addEventListener('mouseover', onOver);
    this.el.hud.addEventListener('mouseover', onOver);

    this.el.modalRoot.addEventListener('input', (e) => this.onModalInput(e));
    this.el.modalRoot.addEventListener('change', (e) => this.onModalInput(e));
    this.el.screen.addEventListener('input', (e) => this.onScreenInput(e));

    window.addEventListener('keydown', (e) => this.onAppKeyDown(e));

    this.channel.on('change', () => {
      if (this.screen === 'lobby') this.updateLobbyCounts(true);
      else if (this.screen === 'room' && this.modal !== 'name') this.renderRoom();
    });

    // The server rejected a character claim because another player took it first.
    this.channel.on('claimDenied', (msg) => {
      if (this.screen !== 'room' || this.roomId !== msg.roomId) return;
      this.audio.playDenied();
      this.showToast(t('lockedBy', { name: msg.by?.name || 'Player' }));
      this.renderRoom();
    });

    setInterval(() => {
      if (this.screen === 'lobby') this.updateLobbyCounts(false);
      if (this.modal === 'buy' && this.game) this.refreshBuyTimer();
    }, 500);
  }

  onAppKeyDown(e) {
    if (this.chatOpen) {
      if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.closeChat(true); }
      else if (e.code === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); this.submitChat(); }
      return;
    }
    if (this.modal === 'pause' && e.code === 'Escape') { e.preventDefault(); this.resumeFromPause(); }
    else if (this.modal === 'settings' && e.code === 'Escape') { e.preventDefault(); this.closeModal(); }
    else if (this.modal === 'controls' && e.code === 'Escape') { e.preventDefault(); this.closeModal(); }
    else if (this.modal === 'name' && e.code === 'Escape') { e.preventDefault(); this.closeModal(); }
    else if (e.code === 'Enter' && this.screen === 'game' && this.game && !this.modal && !this.game.matchOver && !this.game.buyOpen) {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.openChat();
    }
  }

  // =======================================================================
  // In-game chat (Enter opens the input, Enter sends, Esc cancels)
  // =======================================================================
  openChat() {
    if (this.chatOpen || !this.game || !this.r || this.modal) return;
    if (!this.game.setChatOpen(true)) return;
    const box = this.r.chatBox;
    const inp = this.r.chatInput;
    if (!box || !inp) { this.game.setChatOpen(false); return; }
    this.chatOpen = true;
    box.classList.add('open');
    inp.value = '';
    inp.focus();
  }

  closeChat(restoreInput = false) {
    if (!this.chatOpen) return;
    this.chatOpen = false;
    this.r?.chatBox?.classList.remove('open');
    this.r?.chatInput?.blur();
    this.game?.setChatOpen(false);
    void restoreInput;
  }

  submitChat() {
    const inp = this.r?.chatInput;
    const text = (inp?.value || '').trim().slice(0, 120);
    this.closeChat(true);
    if (!text) return;
    this.addChatMessage({ name: this.name, text });
    try { this.channel.sendChat(text); } catch { /* ignore */ }
  }

  onChatMessage(msg) {
    // Only human players may chat. Bot messages are never shown.
    if (!msg || !this.r || msg.isBot) return;
    this.addChatMessage(msg);
  }

  addChatMessage(msg) {
    if (!msg || msg.isBot) return;
    const log = this.r?.chatLog;
    if (!log) return;
    const row = document.createElement('div');
    row.className = 'chat-msg';
    row.innerHTML = `<span class="chat-ico human">${icon('human')}</span><span class="chat-name">${escapeHtml(msg.name || 'Player')}</span><span class="chat-text">${escapeHtml(msg.text || '')}</span>`;
    log.appendChild(row);
    while (log.children.length > 8) log.firstChild.remove();
  }

  onUiHover(e) {
    const el = e.target.closest('button, .room-card, .char-slot, .buy-card, .op-tile, .clickable');
    if (!el || el.disabled) return;
    if (e.relatedTarget && el.contains(e.relatedTarget)) return;
    this.audio.uiHover();
  }

  onUiClick(e) {
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const action = el.dataset.action;
    if (action === 'back-menu' || action === 'back-rooms' || action === 'room-leave' || action === 'modal-close' || action === 'match-lobby') this.audio.uiBack();
    else this.audio.uiClick();
    switch (action) {
      case 'play': this.showLobby(); break;
      case 'settings': this.openSettings(); break;
      case 'controls': this.openControls(); break;
      case 'back-menu': this.showMenu(); break;
      case 'edit-name': this.openNameModal(); break;
      case 'save-name': this.saveName(); break;
      case 'enter-room': if (el.dataset.room) this.enterRoom(el.dataset.room); break;
      case 'back-rooms': this.leaveToLobby(); break;
      case 'room-leave': this.leaveToLobby(); break;
      case 'pick-char': if (el.dataset.char) this.pickChar(el.dataset.char); break;
      case 'deploy': this.showDeploy(); break;
      case 'room-card': break;
      case 'modal-close': this.closeModal(); break;
      case 'set-lang': this.setLanguageSetting(el.dataset.lang); break;
      case 'toggle-setting': this.toggleSetting(el.dataset.key); break;
      case 'reset-settings': this.resetSettings(); break;
      case 'pause-resume': this.resumeFromPause(); break;
      case 'pause-settings': this.openSettings('pause'); break;
      case 'pause-controls': this.openControls('pause'); break;
      case 'pause-leave': this.leaveMatch(); break;
      case 'lock-resume': this.game?.resume(); break;
      case 'buy-close': this.game?.closeBuy(); break;
      case 'buy-item': if (this.game && el.dataset.item) { this.game.buyItem(el.dataset.item); } break;
      case 'match-again': this.playAgain(); break;
      case 'match-lobby': this.leaveMatch(); break;
      default: break;
    }
  }

  // Room card: clicking anywhere on the card (not a nested button) also enters.
  onScreenClick(e) {
    if (typeof this._roomCardClick === 'function') this._roomCardClick(e);
  }

  showToast(text) {
    if (!text) return;
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = text;
    this.el.toastRoot.appendChild(d);
    while (this.el.toastRoot.children.length > 3) this.el.toastRoot.firstChild.remove();
    setTimeout(() => d.classList.add('out'), 2100);
    setTimeout(() => d.remove(), 2600);
  }

  // =======================================================================
  // Boot / loading
  // =======================================================================
  showLoading() {
    this.el.screen.classList.add('active');
    this.el.screen.innerHTML = `
      <div class="loading">
        <div class="ld-mark">KING <span>OF</span> SHOOTER</div>
        <div class="ld-sub">${escapeHtml(L('TACTICAL 5V5 COMBAT', '5V5 战术射击'))}</div>
        <div class="ld-bar"><i id="ld-bar"></i></div>
        <div class="ld-status" id="ld-status">${escapeHtml(L('LOADING', '加载中'))}</div>
      </div>`;
    this.el.ldBar = document.getElementById('ld-bar');
    this.el.ldStatus = document.getElementById('ld-status');
  }

  setLoad(p, text) {
    if (this.el.ldBar) this.el.ldBar.style.width = `${p}%`;
    if (this.el.ldStatus && text) this.el.ldStatus.textContent = text;
  }

  async boot() {
    const start = performance.now();
    this.setLoad(12, L('LOADING ASSETS', '正在加载资源'));
    try { if (document.fonts?.ready) await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]); } catch { /* ignore */ }
    this.setLoad(34, L('PREPARING OPERATORS', '正在准备角色'));
    const urls = [];
    for (const c of CHARACTERS) { urls.push(`${ASSET}${c.id}_face.jpg`, `${ASSET}${c.id}_body.jpg`); }
    urls.push(`${ASSET}opthomas_body.png`);
    await Promise.race([
      Promise.all(urls.map((u) => new Promise((res) => { const im = new Image(); im.onload = im.onerror = res; im.src = u; }))),
      new Promise((r) => setTimeout(r, 3500)),
    ]);
    this.setLoad(70, L('CALIBRATING ARENAS', '正在校准战场'));
    await new Promise((r) => setTimeout(r, 250));
    this.setLoad(100, L('READY', '准备就绪'));
    const wait = Math.max(0, 650 - (performance.now() - start));
    await new Promise((r) => setTimeout(r, wait));
    this.showMenu(true);
    // Build map thumbnails in the background after the menu is visible.
    setTimeout(() => this.generateThumbnails(), 120);
  }

  // =======================================================================
  // Map thumbnails (rendered once from the real 3D locations)
  // =======================================================================
  async generateThumbnails() {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    } catch { return; }
    renderer.setPixelRatio(1);
    renderer.setSize(640, 360);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = false;
    const camera = new THREE.PerspectiveCamera(60, 640 / 360, 0.4, 650);
    for (const def of MAPS) {
      if (this.thumbnails[def.id]) continue;
      let world = null;
      try {
        world = buildMap(def.id, { quality: 'low' });
        const th = world.thumbnail || { pos: new THREE.Vector3(0, 26, world.half + 20), look: new THREE.Vector3(0, 2, 0), fov: 56 };
        camera.position.copy(th.pos);
        camera.fov = th.fov || 56;
        camera.updateProjectionMatrix();
        camera.lookAt(th.look);
        renderer.toneMappingExposure = def.id === 'cemetery' ? 1.3 : def.id === 'hospital' ? 1.16 : def.id === 'city' ? 1.2 : 1.02;
        renderer.clear();
        renderer.render(world.scene, camera);
        this.thumbnails[def.id] = renderer.domElement.toDataURL('image/jpeg', 0.88);
        this.applyThumbnails();
      } catch (err) {
        console.warn('Thumbnail failed for', def.id, err);
      } finally {
        try { world?.dispose(); } catch { /* ignore */ }
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    try { renderer.dispose(); renderer.forceContextLoss?.(); } catch { /* ignore */ }
  }

  applyThumbnails() {
    document.querySelectorAll('img[data-thumb]').forEach((img) => {
      const src = this.thumbnails[img.dataset.thumb];
      if (src && img.getAttribute('src') !== src) img.src = src;
    });
  }

  thumbTag(mapId, alt = '') {
    const src = this.thumbnails[mapId];
    return `<img data-thumb="${mapId}" ${src ? `src="${src}"` : ''} alt="${escapeHtml(alt)}" loading="lazy">`;
  }

  // =======================================================================
  // Main menu
  // =======================================================================
  showMenu(first = false) {
    if (this.channel.roomId) this.channel.leaveRoom();
    this.screen = 'menu';
    this.modal = null;
    this.syncCursor();
    this.el.modalRoot.innerHTML = '';
    this.el.hud.classList.add('hidden');
    this.el.screen.classList.add('active');
    this.el.screen.scrollTop = 0;
    if (!first) this.audio.uiTransition();
    this.renderMenu();
  }

  renderMenu() {
    const heroChars = ['opthomas', 'guava', 'pumpman', 'jewysol'];
    const strip = CHARACTERS.map((c) => `
      <div class="op-tile ${c.team} clickable" title="${escapeHtml(c.name)}">
        <img src="${ASSET}${c.id}_face.jpg" alt="${escapeHtml(c.name)}">
        <span>${escapeHtml(c.name)}</span>
      </div>`).join('');
    this.el.screen.innerHTML = `
      <div class="menu">
        <header class="menu-top">
          <div class="brand-mini"><span class="brand-mark"></span> KING OF SHOOTER</div>
          <div class="menu-top-right">
            <span class="pill">${escapeHtml(t('featuredOperators'))}</span>
            <span class="ver">${escapeHtml(t('version'))}</span>
          </div>
        </header>
        <main class="menu-main">
          <section class="menu-left">
            <div class="eyebrow"><span class="bar"></span>${escapeHtml(t('mode'))} · 5V5 · ${escapeHtml(t('firstTo', { n: SCORE_LIMIT }))}</div>
            <h1 class="title"><span>KING</span><span>OF</span><span class="accent">SHOOTER</span></h1>
            <p class="tagline">${escapeHtml(t('gameTagline'))}</p>
            <p class="menu-sub">${escapeHtml(t('menuSubtitle'))}</p>
            <nav class="menu-actions">
              <button class="btn btn-primary btn-lg" data-action="play"><span>${escapeHtml(t('menuPlay'))}</span>${icon('arrow')}</button>
              <button class="btn btn-ghost" data-action="settings">${icon('gear')} ${escapeHtml(t('menuSettings'))}</button>
              <button class="btn btn-ghost" data-action="controls">${icon('mouse')} ${escapeHtml(t('menuControls'))}</button>
            </nav>
            <div class="menu-stats">
              <div><b>10</b><span>${escapeHtml(L('OPERATORS', '角色'))}</span></div>
              <div><b>10</b><span>${escapeHtml(L('LOCATIONS', '地点'))}</span></div>
              <div><b>5v5</b><span>${escapeHtml(t('mode'))}</span></div>
              <div><b>${SCORE_LIMIT}</b><span>${escapeHtml(L('KILLS TO WIN', '获胜击杀'))}</span></div>
            </div>
          </section>
          <section class="menu-right">
            <div class="hero-frame solo">
              <img class="hero-img lineup" src="${ASSET}opthomas_body.png" alt="King of Shooter operators firing">
            </div>
          </section>
        </main>
        <div class="operator-strip">${strip}</div>
        <footer class="menu-foot">
          <div class="mf-left">
            <span>${icon('human')} <b>${escapeHtml(this.name)}</b></span>
            <span>${escapeHtml(t('menuHint'))}</span>
          </div>
          <div class="mf-right">${escapeHtml(t('footerNote'))}</div>
        </footer>
      </div>`;
  }

  // =======================================================================
  // Lobby — ten live rooms
  // =======================================================================
  showLobby() {
    if (this.channel.roomId) this.channel.leaveRoom();
    this.screen = 'lobby';
    this.modal = null;
    this.syncCursor();
    this.el.modalRoot.innerHTML = '';
    this.el.hud.classList.add('hidden');
    this.el.gameRoot.classList.add('hidden');
    this.el.screen.classList.add('active');
    this.el.screen.scrollTop = 0;
    this.audio.uiTransition();
    this._lobbySig = '';
    this.renderLobby();
  }

  playerChipHTML() {
    return `
      <div class="player-chip">
        <span class="pc-icon">${icon('human')}</span>
        <div><small>${escapeHtml(t('lobbyPlayer'))}</small><b>${escapeHtml(this.name)}</b></div>
        <button class="btn btn-sm btn-ghost" data-action="edit-name">${escapeHtml(t('lobbyEditName'))}</button>
      </div>`;
  }

  renderLobby() {
    const online = Math.max(1, this.channel.totalHumansOnline());
    const cards = ROOMS.map((room) => this.roomCardHTML(room)).join('');
    this.el.screen.innerHTML = `
      <div class="page lobby">
        <header class="page-top">
          <button class="btn btn-ghost btn-sm" data-action="back-menu">${icon('back')} ${escapeHtml(t('back'))}</button>
          <div class="pt-center"><span class="online-pill">${escapeHtml(t('onlineNow'))}: <b id="lobby-online">${online}</b></span></div>
          ${this.playerChipHTML()}
        </header>
        <div class="page-head">
          <div>
            <span class="kicker">5V5 · ${escapeHtml(t('mode'))}</span>
            <h2>${escapeHtml(t('lobbyTitle'))}</h2>
            <p>${escapeHtml(t('lobbySub'))}</p>
          </div>
          <div class="sync-hint">${escapeHtml(t('lobbySyncHint'))}</div>
        </div>
        <div class="room-grid">${cards}</div>
      </div>`;
    this.applyThumbnails();
    // Card click enters the room (buttons inside keep their own action).
    this.el.screen.querySelectorAll('.room-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        this.audio.uiClick();
        this.enterRoom(card.dataset.room);
      });
    });
    this.updateLobbyCounts(true);
  }

  roomCardHTML(room) {
    const map = MAP_BY_ID[room.mapId];
    const counts = this.channel.teamCounts(room.id);
    const humans = this.channel.humansInRoom(room.id);
    const num = String(room.number).padStart(2, '0');
    const humanChips = humans.length
      ? humans.map((h) => `<span class="chip ${h.isSelf ? 'self' : ''}">${icon('human')}${escapeHtml(h.isSelf ? t('you') : (h.name || 'Player'))} · ${escapeHtml(charName(h.charId))}</span>`).join('')
      : `<span>${escapeHtml(t('noHumans'))}</span>`;
    return `
      <article class="room-card" data-room="${room.id}">
        <div class="rc-media">
          ${this.thumbTag(map.id, t(map.nameKey))}
          <div class="rc-placeholder">${num}</div>
          <span class="rc-num">${escapeHtml(t('room'))} ${num}</span>
          <span class="rc-mode">${escapeHtml(t('mode'))}</span>
        </div>
        <div class="rc-body">
          <div class="rc-title">
            <h3>${escapeHtml(t(map.nameKey))}</h3>
            <span class="rc-first">${escapeHtml(t('firstTo', { n: SCORE_LIMIT }))}</span>
          </div>
          <p class="rc-desc">${escapeHtml(t(map.descKey))}</p>
          <div class="rc-teams">
            <div class="rc-team alpha">
              <span class="rt-name">${escapeHtml(t('teamAlphaFull'))}</span>
              <div class="rt-counts">
                <span class="rt-cnt human">${icon('human')}<b data-count="${room.id}-alpha-h">${counts.alpha.humans}</b>${escapeHtml(t('humans'))}</span>
                <span class="rt-cnt bot">${icon('bot')}<b data-count="${room.id}-alpha-b">${counts.alpha.bots}</b>${escapeHtml(t('bots'))}</span>
              </div>
            </div>
            <div class="rc-team bravo">
              <span class="rt-name">${escapeHtml(t('teamBravoFull'))}</span>
              <div class="rt-counts">
                <span class="rt-cnt human">${icon('human')}<b data-count="${room.id}-bravo-h">${counts.bravo.humans}</b>${escapeHtml(t('humans'))}</span>
                <span class="rt-cnt bot">${icon('bot')}<b data-count="${room.id}-bravo-b">${counts.bravo.bots}</b>${escapeHtml(t('bots'))}</span>
              </div>
            </div>
          </div>
          <div class="rc-foot">
            <div class="rc-humans" data-humans="${room.id}">${humanChips}</div>
            <button class="btn btn-primary btn-sm" data-action="enter-room" data-room="${room.id}">${escapeHtml(t('enterRoom'))} ${icon('arrow')}</button>
          </div>
        </div>
      </article>`;
  }

  updateLobbyCounts(force = false) {
    if (this.screen !== 'lobby') return;
    const onlineEl = document.getElementById('lobby-online');
    if (onlineEl) onlineEl.textContent = String(Math.max(1, this.channel.totalHumansOnline()));
    const sigParts = [];
    for (const room of ROOMS) {
      const counts = this.channel.teamCounts(room.id);
      const humans = this.channel.humansInRoom(room.id);
      sigParts.push(`${room.id}:${counts.alpha.humans}/${counts.bravo.humans}:${humans.map((h) => h.cid + h.name + h.charId).join(',')}`);
      for (const team of ['alpha', 'bravo']) {
        for (const kind of ['h', 'b']) {
          const el = this.el.screen.querySelector(`[data-count="${room.id}-${team}-${kind}"]`);
          if (el) {
            const val = String(team === 'alpha' ? counts.alpha[kind === 'h' ? 'humans' : 'bots'] : counts.bravo[kind === 'h' ? 'humans' : 'bots']);
            if (el.textContent !== val) el.textContent = val;
          }
        }
      }
      const wrap = this.el.screen.querySelector(`[data-humans="${room.id}"]`);
      if (wrap) {
        const html = humans.length
          ? humans.map((h) => `<span class="chip ${h.isSelf ? 'self' : ''}">${icon('human')}${escapeHtml(h.isSelf ? t('you') : (h.name || 'Player'))} · ${escapeHtml(charName(h.charId))}</span>`).join('')
          : `<span>${escapeHtml(t('noHumans'))}</span>`;
        if (wrap.dataset.sig !== html) { wrap.innerHTML = html; wrap.dataset.sig = html; }
      }
    }
    this._lobbySig = sigParts.join('|');
    const humans = this.channel.humansInRoom(this.roomId);
    void force; void humans;
  }

  // =======================================================================
  // Room detail — claim a unique operator
  // =======================================================================
  autoClaimSaved(roomId) {
    const saved = loadJSON(STORAGE_KEYS.character, null);
    this.savedTaken = false;
    if (!saved || !CHAR_BY_ID[saved]) return false;
    const roster = this.channel.rosterFor(roomId);
    const entry = roster.find((r) => r.char.id === saved);
    if (!entry) return false;
    if (entry.human && !entry.human.isSelf) { this.savedTaken = true; return false; }
    if (this.channel.roomId === roomId && this.channel.charId === saved) { this.savedCharId = saved; return true; }
    const res = this.channel.claim(roomId, saved);
    if (res.ok) { this.savedCharId = saved; return true; }
    this.savedTaken = res.reason === 'taken';
    return false;
  }

  enterRoom(roomId) {
    const room = ROOMS.find((r) => r.id === roomId);
    if (!room) return;
    if (this.channel.roomId && this.channel.roomId !== roomId) this.channel.leaveRoom();
    this.roomId = roomId;
    this.autoClaimSaved(roomId);
    this.screen = 'room';
    this.modal = null;
    this.syncCursor();
    this.el.modalRoot.innerHTML = '';
    this.el.screen.classList.add('active');
    this.el.screen.scrollTop = 0;
    this.audio.uiTransition();
    this.renderRoom();
  }

  leaveToLobby() {
    if (this.channel.roomId) this.channel.leaveRoom();
    this.roomId = null;
    this.myRoomChar = null;
    this.showLobby();
  }

  pickChar(charId) {
    if (!this.roomId) return;
    const roster = this.channel.rosterFor(this.roomId);
    const entry = roster.find((r) => r.char.id === charId);
    if (!entry) return;
    if (entry.human && entry.human.isSelf) return;
    if (entry.human) {
      this.audio.playDenied();
      this.showToast(t('lockedBy', { name: entry.human.name || 'Player' }));
      return;
    }
    const res = this.channel.claim(this.roomId, charId);
    if (res.ok) {
      saveJSON(STORAGE_KEYS.character, charId);
      this.savedCharId = charId;
      this.savedTaken = false;
      this.audio.playPickup();
      this.showToast(`${t('yourSlot')}: ${charName(charId)}`);
    } else {
      this.audio.playDenied();
      this.showToast(res.reason === 'taken' ? t('lockedBy', { name: res.human?.name || 'Player' }) : t('savedTaken'));
    }
    this.renderRoom();
  }

  charSlotHTML(entry) {
    const { char, human } = entry;
    const isSelf = !!(human && human.isSelf);
    const cls = ['char-slot', `team-${char.team}`, human ? 'is-human' : 'is-bot', isSelf ? 'mine' : '', human && !isSelf ? 'taken' : ''].join(' ');
    let status;
    if (human) {
      const state = t(human.status === 'in-game' ? 'inBattle' : 'inLobby');
      status = isSelf ? `${t('you')} · ${state}` : `${human.name || 'Player'} · ${state}`;
    } else status = t('botFill');
    const badge = human ? (isSelf ? t('yourSlot') : t('claimed')) : t('bot');
    const title = human && !isSelf ? t('lockedBy', { name: human.name || 'Player' }) : char.name;
    return `
      <button class="${cls}" data-action="pick-char" data-char="${char.id}" title="${escapeHtml(title)}" aria-label="${escapeHtml(char.name)}">
        <span class="cs-face"><img src="${ASSET}${char.id}_face.jpg" alt="${escapeHtml(char.name)}"></span>
        <span class="cs-info">
          <span class="cs-top"><span class="cs-icon">${icon(human ? 'human' : 'bot')}</span><span class="cs-name">${escapeHtml(char.name)}</span></span>
          <span class="cs-status">${escapeHtml(status)}</span>
        </span>
        <span class="cs-badge">${escapeHtml(badge)}</span>
      </button>`;
  }

  renderRoom() {
    if (this.screen !== 'room' || !this.roomId) return;
    const room = ROOMS.find((r) => r.id === this.roomId);
    if (!room) return;
    const map = MAP_BY_ID[room.mapId];
    const roster = this.channel.rosterFor(room.id);
    const mine = roster.find((x) => x.human && x.human.isSelf);
    this.myRoomChar = mine ? mine.char.id : null;
    const saved = loadJSON(STORAGE_KEYS.character, null);
    const savedEntry = saved ? roster.find((x) => x.char.id === saved) : null;
    const counts = this.channel.teamCounts(room.id);
    const num = String(room.number).padStart(2, '0');
    let hint;
    if (this.myRoomChar) hint = `<div class="room-hint ok">${icon('check')} <span>${escapeHtml(t('yourSlot'))}: <b>${escapeHtml(charName(this.myRoomChar))}</b> — ${escapeHtml(t('readyHint'))}</span></div>`;
    else if (savedEntry && savedEntry.human && !savedEntry.human.isSelf) hint = `<div class="room-hint warn">${icon('lock')} <span>${escapeHtml(t('savedTaken'))}</span></div>`;
    else hint = `<div class="room-hint">${icon('human')} <span>${escapeHtml(t('pickSlot'))}</span></div>`;
    const col = (team, label) => {
      const slots = roster.filter((r) => r.char.team === team).map((r) => this.charSlotHTML(r)).join('');
      const c = team === 'alpha' ? counts.alpha : counts.bravo;
      return `
        <section class="team-col ${team}">
          <div class="tc-head">
            <span class="tc-title">${escapeHtml(label)}</span>
            <div class="tc-counts">
              <span class="tc-count human">${icon('human')}<b>${c.humans}</b>${escapeHtml(t('humans'))}</span>
              <span class="tc-count bot">${icon('bot')}<b>${c.bots}</b>${escapeHtml(t('bots'))}</span>
            </div>
          </div>
          <div class="slots">${slots}</div>
        </section>`;
    };
    const savedNote = this.myRoomChar
      ? `${t('savedOperator')}: ${charName(this.myRoomChar)} · ${t('savedHint')}`
      : t('savedHint');
    this.el.screen.innerHTML = `
      <div class="page room">
        <header class="page-top">
          <button class="btn btn-ghost btn-sm" data-action="back-rooms">${icon('back')} ${escapeHtml(t('backToRooms'))}</button>
          <div class="pt-center">${escapeHtml(t('roomTitle', { n: room.number }))} · ${escapeHtml(t(map.nameKey))}</div>
          ${this.playerChipHTML()}
        </header>
        <div class="room-hero">
          <div class="rh-media">
            ${this.thumbTag(map.id, t(map.nameKey))}
            <div class="rc-placeholder">${num}</div>
          </div>
          <div class="rh-info">
            <span class="kicker">${escapeHtml(t('roomTitle', { n: room.number }))} · ${escapeHtml(L('LIVE ROOM', '实时房间'))}</span>
            <h2>${escapeHtml(t(map.nameKey))}</h2>
            <p>${escapeHtml(t(map.descKey))}</p>
            <div class="rh-meta">
              <span>${escapeHtml(t('mode'))}</span>
              <span>${escapeHtml(t('firstTo', { n: SCORE_LIMIT }))}</span>
              <span>${Math.round(MATCH_TIME / 60)} ${escapeHtml(L('MIN', '分钟'))}</span>
            </div>
          </div>
          <div class="rh-actions">
            <div class="saved-note">${escapeHtml(savedNote)}</div>
            <button class="btn btn-primary btn-lg" data-action="deploy" ${this.myRoomChar ? '' : 'disabled'}>${escapeHtml(t('deploy'))} ${icon('arrow')}</button>
            <button class="btn btn-ghost" data-action="room-leave">${escapeHtml(t('leaveRoom'))}</button>
          </div>
        </div>
        ${hint}
        <div class="teams-grid">
          ${col('alpha', t('teamAlphaFull'))}
          ${col('bravo', t('teamBravoFull'))}
        </div>
      </div>`;
    this.applyThumbnails();
  }

  // =======================================================================
  // Deploy loading
  // =======================================================================
  showDeploy() {
    if (this.screen !== 'room' || !this.roomId || !this.myRoomChar) return;
    if (this.channel.roomId !== this.roomId || this.channel.charId !== this.myRoomChar) {
      const res = this.channel.claim(this.roomId, this.myRoomChar);
      if (!res.ok) { this.audio.playDenied(); this.showToast(t('savedTaken')); this.renderRoom(); return; }
    }
    const room = ROOMS.find((r) => r.id === this.roomId);
    const map = MAP_BY_ID[room.mapId];
    const ch = CHAR_BY_ID[this.myRoomChar];
    const tips = tipList();
    const tip = tips[Math.floor(Math.random() * tips.length)];
    this.screen = 'deploy';
    this.modal = null;
    this.syncCursor();
    this.el.modalRoot.innerHTML = '';
    this.audio.uiTransition();
    this.el.screen.scrollTop = 0;
    this.el.screen.innerHTML = `
      <div class="deploy">
        <div class="deploy-bg">${this.thumbTag(map.id, t(map.nameKey))}</div>
        <div class="deploy-card">
          <div class="deploy-kicker">${escapeHtml(t('deployLoading'))}</div>
          <h2>${escapeHtml(t('loadingMap', { map: t(map.nameKey) }))}</h2>
          <div class="deploy-op">
            <img src="${ASSET}${ch.id}_face.jpg" alt="${escapeHtml(ch.name)}">
            <div>
              <small>${escapeHtml(t('yourSlot'))}</small>
              <b>${escapeHtml(ch.name)}</b>
              <span class="deploy-team" style="color:${ch.team === 'alpha' ? 'var(--alpha)' : 'var(--bravo)'}">${escapeHtml(t(ch.team === 'alpha' ? 'teamAlphaFull' : 'teamBravoFull'))} · 5V5</span>
            </div>
          </div>
          <div class="deploy-bar"><i></i></div>
          <div class="deploy-tip"><b>${escapeHtml(t('loadingTip'))}</b>${escapeHtml(tip)}</div>
        </div>
      </div>`;
    this.applyThumbnails();
    clearTimeout(this.deployTimer);
    this.deployTimer = setTimeout(() => { if (this.screen === 'deploy') this.startGame(); }, 1800);
  }

  // =======================================================================
  // Modals: settings, controls, player name, pause
  // =======================================================================
  openModal(name, html, cls = '') {
    this.modal = name;
    this.el.modalRoot.innerHTML = `<div class="modal-backdrop"><div class="modal ${cls}">${html}</div></div>`;
    this.syncCursor();
  }

  modalHead(kicker, title, sub) {
    return `
      <div class="modal-head">
        <div><span class="kicker">${escapeHtml(kicker)}</span><h2>${escapeHtml(title)}</h2>${sub ? `<p>${escapeHtml(sub)}</p>` : ''}</div>
        <button class="modal-close" data-action="modal-close">${escapeHtml(t('close'))} [Esc]</button>
      </div>`;
  }

  closeModal() {
    const ret = this.modalReturn;
    this.modal = null;
    this.modalReturn = null;
    this.el.modalRoot.innerHTML = '';
    if (ret === 'pause' && this.game && !this.game.matchOver) { this.openPause(); return; }
    this.syncCursor();
  }

  openNameModal() {
    this.modalReturn = null;
    const html = `
      ${this.modalHead(t('lobbyPlayer'), t('lobbyEditName'), t('lobbyNamePrompt'))}
      <input id="name-input" class="name-input" maxlength="18" autocomplete="off" spellcheck="false" value="${escapeHtml(this.name)}">
      <div class="modal-foot">
        <button class="btn btn-ghost" data-action="modal-close">${escapeHtml(t('close'))}</button>
        <button class="btn btn-primary" data-action="save-name">${escapeHtml(t('saveName'))}</button>
      </div>`;
    this.openModal('name', html, 'small');
    setTimeout(() => {
      const inp = document.getElementById('name-input');
      if (!inp) return;
      inp.focus(); inp.select();
      inp.addEventListener('keydown', (e) => { if (e.code === 'Enter') { e.preventDefault(); this.saveName(); } });
    }, 30);
  }

  saveName() {
    const inp = document.getElementById('name-input');
    const val = (inp?.value || '').trim().slice(0, 18);
    if (!val) { this.audio.playDenied(); this.showToast(t('nameEmpty')); return; }
    this.name = val;
    saveJSON(STORAGE_KEYS.name, val);
    this.channel.setName(val);
    const ret = this.modalReturn;
    this.modal = null; this.modalReturn = null; this.el.modalRoot.innerHTML = '';
    if (this.screen === 'lobby') this.renderLobby();
    else if (this.screen === 'room') this.renderRoom();
    else if (this.screen === 'menu') this.renderMenu();
    if (ret === 'pause' && this.game) this.openPause();
  }

  openSettings(returnModal = null) {
    if (this.modal === 'settings') return;
    this.modalReturn = returnModal || (this.modal === 'pause' ? 'pause' : null);
    this.renderSettings();
  }

  formatSettingVal(key, v) {
    if (key === 'sensitivity') return Number(v).toFixed(2);
    if (key === 'fov') return `${Math.round(v)}°`;
    return `${Math.round(Number(v) * 100)}%`;
  }

  renderSettings() {
    const s = this.settings;
    const range = (key, label, sub, min, max, step) => `
      <div class="set-row">
        <div class="set-label"><span>${escapeHtml(label)}</span>${sub ? `<small>${escapeHtml(sub)}</small>` : ''}</div>
        <div class="set-ctrl">
          <input type="range" data-setting="${key}" min="${min}" max="${max}" step="${step}" value="${s[key]}" aria-label="${escapeHtml(label)}">
          <span class="set-val" data-val="${key}">${escapeHtml(this.formatSettingVal(key, s[key]))}</span>
        </div>
      </div>`;
    const toggle = (key, label, sub) => `
      <div class="set-row">
        <div class="set-label"><span>${escapeHtml(label)}</span>${sub ? `<small>${escapeHtml(sub)}</small>` : ''}</div>
        <button class="switch ${s[key] ? 'on' : ''}" data-action="toggle-setting" data-key="${key}" role="switch" aria-checked="${s[key] ? 'true' : 'false'}" aria-label="${escapeHtml(label)}"></button>
      </div>`;
    const lang = s.language;
    const html = `
      ${this.modalHead(t('settingsTitle'), t('settingsTitle'), t('settingsSub'))}
      <div class="set-section">
        <h3>${escapeHtml(t('language'))}</h3>
        <div class="set-row">
          <div class="set-label"><span>${escapeHtml(t('language'))}</span><small>${escapeHtml(L('All UI text updates instantly. Character names stay the same.', '所有界面文字立即切换，角色名称保持不变。'))}</small></div>
          <div class="seg">
            <button class="${lang === 'en' ? 'active' : ''}" data-action="set-lang" data-lang="en">${escapeHtml(t('langEnglish'))}</button>
            <button class="${lang === 'zh' ? 'active' : ''}" data-action="set-lang" data-lang="zh">${escapeHtml(t('langChinese'))}</button>
          </div>
        </div>
      </div>
      <div class="set-section">
        <h3>${escapeHtml(t('sectionAudio'))}</h3>
        ${range('masterVolume', t('masterVolume'), '', 0, 1, 0.01)}
        ${range('sfxVolume', t('sfxVolume'), '', 0, 1, 0.01)}
        ${range('ambientVolume', t('ambientVolume'), '', 0, 1, 0.01)}
        ${toggle('ambientEnabled', t('ambientEnabled'), L('Location-specific ambient bed (wind, hum, surf).', '各地点专属的环境背景声（风声、机器声、海浪）。'))}
        ${toggle('envEnabled', t('envEnabled'), L('Location events: whispers, moans, drips, gulls, machinery.', '地点特色事件音效：低语、呻吟、滴水、海鸥、机械声。'))}
        ${toggle('uiEnabled', t('uiEnabled'), '')}
      </div>
      <div class="set-section">
        <h3>${escapeHtml(t('sectionControls'))}</h3>
        ${range('sensitivity', t('sensitivity'), '', 0.2, 3, 0.05)}
        ${range('fov', t('fov'), '', 65, 110, 1)}
      </div>
      <div class="set-section">
        <h3>${escapeHtml(t('sectionDisplay'))}</h3>
        <div class="set-row">
          <div class="set-label"><span>${escapeHtml(t('quality'))}</span><small>${escapeHtml(L('Higher quality enables soft shadows and sharper rendering.', '更高画质将启用柔和阴影与更清晰的画面。'))}</small></div>
          <div class="set-ctrl">
            <select class="set-select" data-setting="quality" aria-label="${escapeHtml(t('quality'))}">
              <option value="low" ${s.quality === 'low' ? 'selected' : ''}>${escapeHtml(t('qualityLow'))}</option>
              <option value="medium" ${s.quality === 'medium' ? 'selected' : ''}>${escapeHtml(t('qualityMedium'))}</option>
              <option value="high" ${s.quality === 'high' ? 'selected' : ''}>${escapeHtml(t('qualityHigh'))}</option>
            </select>
          </div>
        </div>
        ${toggle('screenShake', t('screenShake'), L('Camera kick and impact shake.', '镜头后坐力与受击震动。'))}
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost btn-sm" data-action="reset-settings">${escapeHtml(t('resetDefaults'))}</button>
        <button class="btn btn-primary" data-action="modal-close">${escapeHtml(t('close'))}</button>
      </div>`;
    const scroll = this.el.modalRoot.querySelector('.modal')?.scrollTop || 0;
    this.openModal('settings', html, '');
    const modalEl = this.el.modalRoot.querySelector('.modal');
    if (modalEl) modalEl.scrollTop = scroll;
  }

  // The cursor is hidden whenever the player is actively in a match (no menu
  // modal open). It is restored for every modal and for the lock overlay.
  syncCursor() {
    const playing = this.screen === 'game' && !this.modal;
    document.body.classList.toggle('playing', playing);
  }

  onModalInput(e) {
    const el = e.target.closest('[data-setting]');
    if (!el) return;
    const key = el.dataset.setting;
    if (!(key in DEFAULT_SETTINGS)) return;
    let val;
    if (el.type === 'range') val = parseFloat(el.value);
    else if (el.tagName === 'SELECT') val = el.value;
    else if (el.type === 'checkbox') val = el.checked;
    else return;
    if (typeof val === 'number' && !Number.isFinite(val)) return;
    this.settings[key] = val;
    const valEl = this.el.modalRoot.querySelector(`[data-val="${key}"]`);
    if (valEl) valEl.textContent = this.formatSettingVal(key, val);
    saveJSON(STORAGE_KEYS.settings, this.settings);
    this.audio.updateSettings(this.settings);
    if (this.game) this.game.applySettings(this.settings);
  }

  toggleSetting(key) {
    if (!(key in DEFAULT_SETTINGS) || typeof this.settings[key] !== 'boolean') return;
    this.settings[key] = !this.settings[key];
    saveJSON(STORAGE_KEYS.settings, this.settings);
    this.audio.updateSettings(this.settings);
    if (this.game) this.game.applySettings(this.settings);
    if (this.modal === 'settings') this.renderSettings();
  }

  setLanguageSetting(lang) {
    if (lang !== 'en' && lang !== 'zh') return;
    if (this.settings.language === lang) return;
    this.settings.language = lang;
    saveJSON(STORAGE_KEYS.settings, this.settings);
    setLanguage(lang);
    this.audio.updateSettings(this.settings);
    if (this.game) this.game.applySettings(this.settings);
    this.refreshForLanguage();
    if (this.modal === 'settings') this.renderSettings();
    else if (this.modal === 'controls') this.renderControls();
  }

  refreshForLanguage() {
    if (this.screen === 'menu') this.renderMenu();
    else if (this.screen === 'lobby') this.renderLobby();
    else if (this.screen === 'room') this.renderRoom();
    else if (this.screen === 'game') this.updateHudStaticText();
    else if (this.screen === 'deploy') this.showDeploy();
  }

  resetSettings() {
    this.settings = { ...DEFAULT_SETTINGS };
    saveJSON(STORAGE_KEYS.settings, this.settings);
    setLanguage(this.settings.language);
    const wasLang = getLanguage();
    this.audio.updateSettings(this.settings);
    if (this.game) this.game.applySettings(this.settings);
    this.refreshForLanguage();
    if (this.modal === 'settings') this.renderSettings();
    void wasLang;
  }

  openControls(returnModal = null) {
    if (this.modal === 'controls') return;
    this.modalReturn = returnModal || (this.modal === 'pause' ? 'pause' : null);
    this.renderControls();
  }

  renderControls() {
    const rows = [
      ['ctrlMove', 'ctrlMoveKeys'], ['ctrlLook', 'ctrlLookKeys'], ['ctrlFire', 'ctrlFireKeys'], ['ctrlScope', 'ctrlScopeKeys'],
      ['ctrlReload', 'ctrlReloadKeys'], ['ctrlUse', 'ctrlUseKeys'], ['ctrlDrop', 'ctrlDropKeys'], ['ctrlSlots', 'ctrlSlotsKeys'],
      ['ctrlLast', 'ctrlLastKeys'], ['ctrlCrouch', 'ctrlCrouchKeys'], ['ctrlJump', 'ctrlJumpKeys'], ['ctrlWalk', 'ctrlWalkKeys'],
      ['ctrlBuy', 'ctrlBuyKeys'], ['ctrlScore', 'ctrlScoreKeys'], ['ctrlPause', 'ctrlPauseKeys'], ['ctrlInspect', 'ctrlInspectKeys'],
    ];
    const html = `
      ${this.modalHead(t('controlsTitle'), t('controlsTitle'), t('controlsSub'))}
      <div class="ctrl-grid">
        ${rows.map(([a, b]) => `<div class="ctrl-row"><span>${escapeHtml(t(a))}</span><span class="ck">${escapeHtml(t(b))}</span></div>`).join('')}
      </div>
      <div class="modal-foot">
        <button class="btn btn-primary" data-action="modal-close">${escapeHtml(t('close'))}</button>
      </div>`;
    this.openModal('controls', html, 'controls');
  }

  openPause() {
    if (!this.game || this.game.matchOver) return;
    this.modal = 'pause';
    this.modalReturn = null;
    const html = `
      <div class="modal-head">
        <div><span class="kicker">${escapeHtml(t('mode'))}</span><h2>${escapeHtml(t('pauseTitle'))}</h2></div>
      </div>
      <div class="pause-note">${escapeHtml(t('pauseSub'))}</div>
      <div class="pause-list">
        <button class="btn btn-primary btn-block" data-action="pause-resume">${icon('play')} ${escapeHtml(t('resume'))}</button>
        <button class="btn btn-ghost btn-block" data-action="pause-settings">${icon('gear')} ${escapeHtml(t('menuSettings'))}</button>
        <button class="btn btn-ghost btn-block" data-action="pause-controls">${icon('mouse')} ${escapeHtml(t('menuControls'))}</button>
        <button class="btn btn-danger btn-block" data-action="pause-leave">${escapeHtml(t('leaveMatch'))}</button>
      </div>`;
    this.openModal('pause', html, 'pause');
  }

  resumeFromPause() {
    if (this.modal !== 'pause' || !this.game) return;
    this.modal = null;
    this.modalReturn = null;
    this.el.modalRoot.innerHTML = '';
    this.syncCursor();
    this.game.resume();
  }

  leaveMatch() {
    this.cleanupGame(true);
    this.showLobby();
  }

  // =======================================================================
  // Buy menu overlay
  // =======================================================================
  onBuyOpen(state) {
    this.buyOpenData = state;
    this.hideLockOverlay();
    this.renderBuyOverlay(state);
  }

  onBuyUpdate(state) {
    this.buyOpenData = state;
    if (this.modal === 'buy') this.renderBuyOverlay(state);
  }

  onBuyClose() {
    if (this.modal === 'buy') { this.modal = null; this.el.modalRoot.innerHTML = ''; }
    this.buyOpenData = null;
    this.syncCursor();
  }

  buyItemInfo(id, state) {
    const w = WEAPONS[id];
    if (!w) return null;
    const wrongTeam = !!(w.team && w.team !== state.team);
    const cur = state.slots[w.slot];
    const owned = !!(cur && cur.id === id);
    const afford = state.money >= w.price;
    const disabled = !state.canBuy || wrongTeam || owned || !afford;
    let note = '';
    if (wrongTeam) note = t('wrongTeam');
    else if (owned) note = t('armorOwned');
    else if (!afford) note = t('cannotAfford');
    else if (w.category === 'grenade') note = t('catGrenade');
    else note = `${w.mag} / ${w.reserve} · ${Math.round(w.damage)} ${L('DMG', '伤害')}`;
    const priceTxt = owned ? t('armorOwned') : `$${w.price}`;
    const priceCls = owned ? 'owned' : (!afford || wrongTeam ? 'deny' : '');
    return { w, wrongTeam, owned, afford, disabled, note, priceTxt, priceCls };
  }

  renderBuyOverlay(state) {
    if (!this.game) return;
    this.modal = 'buy';
    this.modalReturn = null;
    const canBuy = state.canBuy && state.buyLeft > 0;
    const weaponCard = (id) => {
      const info = this.buyItemInfo(id, state);
      if (!info) return '';
      const cls = ['buy-card', info.disabled ? 'disabled' : '', info.owned ? 'owned' : ''].join(' ');
      return `
        <button class="${cls}" data-action="buy-item" data-item="${id}" ${info.disabled ? 'disabled' : ''}>
          <span class="bc-l"><span class="bc-name">${escapeHtml(t(info.w.nameKey))}</span><span class="bc-sub">${escapeHtml(info.note)}</span></span>
          <span class="bc-price ${info.priceCls}">${escapeHtml(info.priceTxt)}</span>
        </button>`;
    };
    const armorCard = (id, name, cost, owned, sub) => {
      const afford = state.money >= cost;
      const disabled = !canBuy || owned || !afford;
      const note = owned ? t('armorOwned') : (!afford ? t('cannotAfford') : sub);
      const priceTxt = owned ? t('armorOwned') : `$${cost}`;
      const priceCls = owned ? 'owned' : (!afford ? 'deny' : '');
      return `
        <button class="buy-card ${disabled ? 'disabled' : ''} ${owned ? 'owned' : ''}" data-action="buy-item" data-item="${id}" ${disabled ? 'disabled' : ''}>
          <span class="bc-l"><span class="bc-name">${escapeHtml(name)}</span><span class="bc-sub">${escapeHtml(note)}</span></span>
          <span class="bc-price ${priceCls}">${escapeHtml(priceTxt)}</span>
        </button>`;
    };
    const vestOwned = state.armor >= 100;
    const helmetOwned = state.armor >= 100 && state.helmet;
    const helmetCost = state.armor >= 100 ? ARMOR_PRICES.helmet - ARMOR_PRICES.vest : ARMOR_PRICES.helmet;
    // Armor and grenades are one category, so each group item can be either.
    const buyCard = (id) => {
      if (id === 'vest') return armorCard('vest', t('armorVest'), ARMOR_PRICES.vest, vestOwned, L('100 armor', '100 护甲'));
      if (id === 'helmet') return armorCard('helmet', t('armorHelmet'), helmetCost, helmetOwned, L('100 armor + helmet', '100 护甲 + 头盔'));
      return weaponCard(id);
    };
    const groups = BUY_GROUPS.map((g) => `
      <div class="buy-group">
        <h4>${escapeHtml(t(g.key))}</h4>
        ${g.items.map(buyCard).join('')}
      </div>`).join('');
    const chips = [];
    if (state.slots.primary) chips.push(`<span class="bl-chip"><small>1</small>${escapeHtml(t(WEAPONS[state.slots.primary.id]?.nameKey || ''))}<b>${state.slots.primary.ammo}/${state.slots.primary.reserve}</b></span>`);
    if (state.slots.secondary) chips.push(`<span class="bl-chip"><small>2</small>${escapeHtml(t(WEAPONS[state.slots.secondary.id]?.nameKey || ''))}<b>${state.slots.secondary.ammo}/${state.slots.secondary.reserve}</b></span>`);
    chips.push(`<span class="bl-chip"><small>3</small>${escapeHtml(t('weaponKnife'))}</span>`);
    if (state.slots.grenade) chips.push(`<span class="bl-chip"><small>4</small>${escapeHtml(t(WEAPONS[state.slots.grenade.id]?.nameKey || ''))}<b>${state.slots.grenade.ammo}</b></span>`);
    chips.push(`<span class="bl-chip"><small>${escapeHtml(t('hudArmor'))}</small><b>${state.armor}${state.helmet ? '+' : ''}</b></span>`);
    const secs = Math.ceil(Math.max(0, state.buyLeft));
    const html = `
      <div class="modal-head">
        <div><span class="kicker">${escapeHtml(t('mode'))}</span><h2>${escapeHtml(t('buyTitle'))}</h2><p>${escapeHtml(t('buySub', { s: secs }))}</p></div>
        <button class="modal-close" data-action="buy-close">${escapeHtml(t('buyClose'))}</button>
      </div>
      <div class="buy-top">
        <div class="buy-money"><span>${escapeHtml(t('hudMoney'))}</span><b id="buy-money">$${state.money}</b></div>
        <div class="buy-timer ${secs <= 5 ? 'low' : ''}" id="buy-timer">${secs}s</div>
      </div>
      <div class="buy-cols">
        ${groups}
      </div>
      <div class="buy-loadout">${chips.join('')}</div>
      <div class="modal-foot">
        <span class="muted" style="font-size:12px;margin-right:auto">${escapeHtml(L('Purchases are final for this life. Click an item to buy it.', '本次存活期间购买即时生效，点击物品即可购买。'))}</span>
        <button class="btn btn-primary" data-action="buy-close">${escapeHtml(t('buyClose'))}</button>
      </div>`;
    this.openModal('buy', html, 'buy');
  }

  refreshBuyTimer() {
    if (this.modal !== 'buy' || !this.game) return;
    const left = this.game.getBuyTimeLeft();
    const el = document.getElementById('buy-timer');
    if (el) {
      el.textContent = `${Math.ceil(left)}s`;
      el.classList.toggle('low', left <= 5);
    }
    if (left <= 0) {
      this.game.closeBuy();
      this.showToast(t('buyExpired'));
    }
  }

  // =======================================================================
  // Game lifecycle
  // =======================================================================
  makeHooks() {
    return {
      hud: (h) => this.onHud(h),
      killfeed: (e) => this.onKillfeed(e),
      chat: (m) => this.onChatMessage(m),
      localKill: (e) => this.onLocalKill(e),
      localDeath: (e) => this.onLocalDeath(e),
      respawn: () => this.onRespawn(),
      matchEnd: (r) => this.onMatchEnd(r),
      pause: () => this.onPause(),
      resume: () => this.onResume(),
      needLock: () => this.onNeedLock(),
      buyOpen: (s) => this.onBuyOpen(s),
      buyClose: () => this.onBuyClose(),
      buyUpdate: (s) => this.onBuyUpdate(s),
      scope: (s) => this.onScope(s),
      hitmarker: (e) => this.onHitmarker(e),
      hurt: (e) => this.onHurt(e),
      toast: (e) => this.showToast(typeof e === 'string' ? e : e?.text),
    };
  }

  startGame() {
    clearTimeout(this.deployTimer);
    if (!this.roomId || !this.myRoomChar) return;
    const room = ROOMS.find((r) => r.id === this.roomId);
    if (!room) return;
    if (this.channel.roomId !== this.roomId || this.channel.charId !== this.myRoomChar) {
      const res = this.channel.claim(this.roomId, this.myRoomChar);
      if (!res.ok) {
        this.audio.playDenied();
        this.showToast(t('savedTaken'));
        this.enterRoom(this.roomId);
        return;
      }
    }
    this.screen = 'game';
    this.modal = null;
    this.modalReturn = null;
    this.chatOpen = false;
    this.el.modalRoot.innerHTML = '';
    this.syncCursor();
    this.el.screen.classList.remove('active');
    this.el.gameRoot.classList.remove('hidden');
    this.el.gameRoot.innerHTML = '';
    this.el.hud.classList.remove('hidden');
    this.buildHud();
    let g;
    try {
      g = new Game({
        container: this.el.gameRoot, audio: this.audio, settings: this.settings, channel: this.channel,
        room, charId: this.myRoomChar, playerName: this.name, hooks: this.makeHooks(),
      });
      this.game = g;
      g.start();
    } catch (err) {
      console.error('Failed to start game', err);
      this.cleanupGame(false);
      this.showToast(`${L('Could not start the match', '无法开始比赛')}: ${err?.message || err}`);
      this.enterRoom(this.roomId);
    }
  }

  cleanupGame(leave) {
    clearTimeout(this.deployTimer);
    document.body.classList.remove('playing');
    if (this.killpopupTimer) clearTimeout(this.killpopupTimer);
    if (this.hitmarkerTimer) clearTimeout(this.hitmarkerTimer);
    this.chatOpen = false;
    this.modal = null;
    this.modalReturn = null;
    this.el.modalRoot.innerHTML = '';
    const g = this.game;
    this.game = null;
    if (g) { try { g.stop(!!leave); } catch (err) { console.warn('Game stop error', err); } }
    this.el.hud.classList.add('hidden');
    this.el.hud.classList.remove('active');
    this.el.hud.innerHTML = '';
    this.el.gameRoot.classList.add('hidden');
    this.el.gameRoot.innerHTML = '';
    try { this.audio.stopAmbient?.(); } catch { /* ignore */ }
    this.lastHud = null;
    this._lastHudKey = {};
    this.buyOpenData = null;
    this._deathInfo = null;
    this.r = {};
  }

  playAgain() {
    if (!this.roomId || !this.myRoomChar) { this.leaveMatch(); return; }
    this.audio.uiTransition();
    this.cleanupGame(false);
    this.startGame();
  }

  // =======================================================================
  // HUD construction & live updates
  // =======================================================================
  buildHud() {
    const mapName = this.game?.mapDef ? t(this.game.mapDef.nameKey) : '';
    this.el.hud.innerHTML = `
      <div class="hud-vignette" id="hurt-vignette"></div>
      <div class="radar-wrap">
        <canvas id="radar" width="176" height="176"></canvas>
        <div class="radar-label" id="radar-label">${escapeHtml(mapName)}</div>
      </div>
      <div class="hud-top-center">
        <div class="score-pill alpha"><span class="team-tag" data-i18n="teamAlpha">${escapeHtml(t('teamAlpha'))}</span><b id="hud-score-a">0</b></div>
        <div class="timer" id="hud-timer">${formatTime(MATCH_TIME)}</div>
        <div class="score-pill bravo"><b id="hud-score-b">0</b><span class="team-tag" data-i18n="teamBravo">${escapeHtml(t('teamBravo'))}</span></div>
      </div>
      <div class="killfeed" id="killfeed"></div>
      <div class="chat-log" id="chat-log"></div>
      <div class="chat-box" id="chat-box">
        <span class="chat-keycap">ENTER</span>
        <input id="chat-input" class="chat-input" type="text" maxlength="120" autocomplete="off" spellcheck="false" placeholder="${escapeHtml(L('Type a message…', '输入消息…'))}">
      </div>
      <div class="kill-popup" id="kill-popup"></div>
      <div class="crosshair" id="crosshair"><i></i><i></i><i></i><i></i><b class="ch-dot"></b></div>
      <div class="hitmarker" id="hitmarker"><i></i><i></i><i></i><i></i></div>
      <div class="scope-overlay" id="scope-overlay">
        <div class="scope-lens">
          <div class="scope-h"></div><div class="scope-v"></div>
          <div class="scope-post l"></div><div class="scope-post r"></div><div class="scope-post t"></div><div class="scope-post b"></div>
          <div class="scope-dot"></div>
        </div>
        <div class="scope-readout" id="scope-readout"></div>
      </div>
      <div class="pickup-prompt" id="pickup-prompt"></div>
      <div class="hud-loadout" id="hud-loadout"></div>
      <div class="hud-bottom-left">
        <div class="vital hp" id="vital-hp">
          <span class="v-ico">+</span>
          <div><small data-i18n="hudHealth">${escapeHtml(t('hudHealth'))}</small><b id="hud-hp">100</b></div>
          <div class="vital-bar"><i id="hud-hp-bar"></i></div>
        </div>
        <div class="vital armor" id="vital-armor">
          <span class="v-ico">◆</span>
          <div><small data-i18n="hudArmor">${escapeHtml(t('hudArmor'))}</small><b id="hud-armor">0</b></div>
          <div class="vital-bar"><i id="hud-armor-bar"></i></div>
        </div>
      </div>
      <div class="hud-bottom-right">
        <div class="money-line"><span data-i18n="hudMoney">${escapeHtml(t('hudMoney'))}</span><b id="hud-money">$5000</b></div>
        <div class="reload-tag" id="hud-reload-tag"></div>
        <div class="weapon-panel">
          <div class="weapon-name" id="hud-weapon">—</div>
          <div class="ammo-line"><b id="hud-ammo">0</b><span id="hud-reserve">/ 0</span></div>
          <div class="reload-bar"><i id="hud-reload-bar"></i></div>
        </div>
      </div>
      <div class="buy-hint" id="buy-hint"></div>
      <div class="hint-line" id="hint-line"></div>
      <div class="flash-overlay" id="flash-overlay"><span>${escapeHtml(t('flashBlinded'))}</span></div>
      <div class="spawn-shield" id="spawn-shield"></div>
      <div class="death-overlay" id="death-overlay"><div class="death-card" id="death-card"></div></div>
      <div class="lock-overlay" id="lock-overlay">
        <div class="lock-card">
          <b id="lock-title">${escapeHtml(L('MOUSE NOT CAPTURED', '鼠标未锁定'))}</b>
          <span id="lock-sub">${escapeHtml(t('clickToResume'))}</span>
          <button class="btn btn-primary" id="lock-btn" data-action="lock-resume">${icon('play')} ${escapeHtml(t('resume'))}</button>
        </div>
      </div>
      <div class="scoreboard-overlay" id="scoreboard-overlay"></div>`;
    const $ = (id) => document.getElementById(id);
    const r = this.r = {
      vignette: $('hurt-vignette'), radar: $('radar'), radarLabel: $('radar-label'),
      scoreA: $('hud-score-a'), scoreB: $('hud-score-b'), timer: $('hud-timer'),
      killfeed: $('killfeed'), killPopup: $('kill-popup'),
      chatLog: $('chat-log'), chatBox: $('chat-box'), chatInput: $('chat-input'),
      crosshair: $('crosshair'), hitmarker: $('hitmarker'), scopeOverlay: $('scope-overlay'), scopeReadout: $('scope-readout'),
      pickupPrompt: $('pickup-prompt'), loadout: $('hud-loadout'),
      vitalHp: $('vital-hp'), vitalArmor: $('vital-armor'), hp: $('hud-hp'), hpBar: $('hud-hp-bar'), armor: $('hud-armor'), armorBar: $('hud-armor-bar'),
      money: $('hud-money'), reloadTag: $('hud-reload-tag'), weapon: $('hud-weapon'), ammo: $('hud-ammo'), reserve: $('hud-reserve'), reloadBar: $('hud-reload-bar'),
      buyHint: $('buy-hint'), hintLine: $('hint-line'), flashOverlay: $('flash-overlay'), spawnShield: $('spawn-shield'), deathOverlay: $('death-overlay'), deathCard: $('death-card'),
      lockOverlay: $('lock-overlay'), lockTitle: $('lock-title'), lockSub: $('lock-sub'), lockBtn: $('lock-btn'),
      scoreboard: $('scoreboard-overlay'),
    };
    r.radarCtx = r.radar ? r.radar.getContext('2d') : null;
    this._lastHudKey = {};
    this._lastSbRender = 0;
    this._lastLoadoutKey = '';
  }

  setText(el, text) {
    if (el && el.textContent !== text) el.textContent = text;
  }

  updateHudStaticText() {
    if (!this.el.hud) return;
    this.el.hud.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    if (this.r?.radarLabel && this.game) this.r.radarLabel.textContent = t(this.game.mapDef.nameKey);
    if (this.r?.lockTitle) this.r.lockTitle.textContent = L('MOUSE NOT CAPTURED', '鼠标未锁定');
    if (this.r?.lockSub) this.r.lockSub.textContent = t('clickToResume');
    if (this.r?.lockBtn) this.r.lockBtn.innerHTML = `${icon('play')} ${escapeHtml(t('resume'))}`;
    this._lastLoadoutKey = '';
  }

  onHud(h) {
    if (!this.r || !this.game) return;
    const r = this.r;
    this.lastHud = h;
    const g = this.game;
    // Vitals.
    const maxHp = h.maxHp || MAX_HP;
    // Health is stored as 0..MAX_HP but always shown on a 0..100 scale.
    this.setText(r.hp, String(Math.max(0, Math.round((h.hp / maxHp) * 100))));
    r.hpBar.style.width = `${clamp((h.hp / maxHp) * 100, 0, 100)}%`;
    r.vitalHp.classList.toggle('low', h.hp <= maxHp * 0.3);
    this.setText(r.armor, String(h.armor));
    r.armorBar.style.width = `${clamp(h.armor, 0, 100)}%`;
    this.setText(r.money, `$${h.money}`);
    // Scores and clock.
    this.setText(r.scoreA, String(h.score.alpha));
    this.setText(r.scoreB, String(h.score.bravo));
    this.setText(r.timer, h.time);
    r.timer.style.color = h.timeSec <= 30 ? '#ff8d7c' : '';
    // Weapon & ammo.
    this.setText(r.weapon, h.weaponName.toUpperCase());
    this.setText(r.ammo, h.ammo === null ? '∞' : String(h.ammo));
    this.setText(r.reserve, h.reserve === null ? '' : `/ ${h.reserve}`);
    r.ammo.classList.toggle('low', h.ammo !== null && h.ammo <= Math.max(1, Math.floor(h.mag * 0.2)));
    let reloadTxt = '';
    if (h.reloading) reloadTxt = t('reloading');
    else if (h.ammo === 0 && h.reserve > 0) reloadTxt = t('reloadEmpty');
    this.setText(r.reloadTag, reloadTxt);
    r.reloadBar.style.width = h.reloading ? `${Math.round(h.reloadProgress * 100)}%` : '0%';
    // Loadout strip.
    const slots = g.player.slots;
    const loadKey = `${slots.primary?.id || ''}|${slots.secondary?.id || ''}|${slots.grenade?.id || ''}|${h.weaponId}`;
    if (loadKey !== this._lastLoadoutKey) {
      this._lastLoadoutKey = loadKey;
      const parts = [];
      if (slots.primary) parts.push(`<span class="${h.weaponId === slots.primary.id ? 'active' : ''}">1 · ${escapeHtml(t(WEAPONS[slots.primary.id].nameKey))}</span>`);
      if (slots.secondary) parts.push(`<span class="${h.weaponId === slots.secondary.id ? 'active' : ''}">2 · ${escapeHtml(t(WEAPONS[slots.secondary.id].nameKey))}</span>`);
      parts.push(`<span class="${h.weaponId === 'knife' ? 'active' : ''}">3 · ${escapeHtml(t('weaponKnife'))}</span>`);
      if (slots.grenade) parts.push(`<span class="${h.weaponId === slots.grenade.id ? 'active' : ''}">4 · ${escapeHtml(t(WEAPONS[slots.grenade.id].nameKey))}</span>`);
      r.loadout.innerHTML = parts.join('');
    }
    // Spawn shield timer and flashbang blind overlay.
    if (r.spawnShield) {
      if (h.alive && h.spawnProtect > 0) {
        r.spawnShield.classList.add('show');
        this.setText(r.spawnShield, t('spawnProtect', { s: h.spawnProtect.toFixed(1) }));
      } else r.spawnShield.classList.remove('show');
    }
    if (r.flashOverlay) {
      const fa = h.flashAlpha || 0;
      r.flashOverlay.style.opacity = fa > 0.01 ? String(Math.min(1, fa)) : '0';
      r.flashOverlay.classList.toggle('show', fa > 0.05);
    }
    // Buy window hint.
    if (h.alive && h.buyLeft > 0) {
      r.buyHint.className = 'buy-hint show';
      this.setText(r.buyHint, `${t('hudBuyHint')} · ${Math.ceil(h.buyLeft)}s`);
    } else if (h.buyLeft <= 0 && h.buyLeft > -4 && h.alive) {
      r.buyHint.className = 'buy-hint show expired';
      this.setText(r.buyHint, `${t('hudBuyHint')} · ${t('buyExpired')}`);
    } else r.buyHint.className = 'buy-hint';
    // Pickup prompt.
    if (h.pickup && h.alive && !h.scoped) {
      const html = `<span class="keycap">E</span>${escapeHtml(t('pickup', { weapon: h.pickup.name }))}`;
      if (r.pickupPrompt.dataset.sig !== html) { r.pickupPrompt.innerHTML = html; r.pickupPrompt.dataset.sig = html; }
      r.pickupPrompt.classList.add('show');
    } else r.pickupPrompt.classList.remove('show');
    // Crosshair & scope.
    const scoped = h.scoped && h.alive;
    r.crosshair.classList.toggle('hidden', scoped || !h.alive);
    r.crosshair.classList.toggle('enemy', h.alive && h.aimTarget === 'enemy');
    r.crosshair.classList.toggle('ally', h.alive && h.aimTarget === 'ally');
    const gap = clamp(4 + (h.spread || 0.008) * 850 + (h.reloading ? 4 : 0), 4, 30);
    r.crosshair.style.setProperty('--gap', `${gap.toFixed(1)}px`);
    r.scopeOverlay.classList.toggle('active', scoped);
    if (scoped) this.setText(r.scopeReadout, `${t('scoped')} · ${t('zoom', { n: h.scopeZoom.toFixed(1) })}`);
    // Hint line.
    r.hintLine.classList.remove('show');
    // Death / respawn.
    if (!h.alive && !g.matchOver) {
      r.deathOverlay.classList.add('show');
      const dc = document.getElementById('death-count');
      const dbar = document.getElementById('death-bar-fill');
      if (dc) dc.textContent = t('respawnIn', { s: Math.max(0, Math.ceil(h.respawnIn)) });
      if (dbar) dbar.style.width = `${clamp((h.respawnIn / 4) * 100, 0, 100)}%`;
    } else if (h.alive) {
      r.deathOverlay.classList.remove('show');
    }
    // Radar.
    this.drawRadar(g);
    // Scoreboard (hold Tab).
    const showSb = !g.matchOver && g.keys.has('Tab');
    if (showSb !== this.scoreboardVisible) {
      this.scoreboardVisible = showSb;
      r.scoreboard.classList.toggle('show', showSb);
      if (showSb) { r.scoreboard.innerHTML = this.scoreboardHTML(); this._lastSbRender = performance.now(); }
    } else if (showSb && performance.now() - this._lastSbRender > 350) {
      r.scoreboard.innerHTML = this.scoreboardHTML();
      this._lastSbRender = performance.now();
    }
  }

  drawRadar(g) {
    const r = this.r;
    const ctx = r?.radarCtx;
    if (!ctx) return;
    const S = 176, R = S / 2, TAU = Math.PI * 2;
    const p = g.player;
    const yaw = p.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const range = 28, sc = (R - 9) / range;
    const toRadar = (x, z) => {
      const dx = x - p.pos.x, dz = z - p.pos.z;
      return [R + (dx * rx + dz * rz) * sc, R - (dx * fx + dz * fz) * sc, Math.hypot(dx, dz)];
    };
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.arc(R, R, R - 2, 0, TAU); ctx.clip();
    ctx.fillStyle = 'rgba(8,11,14,.78)'; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(255,255,255,.055)';
    ctx.beginPath(); ctx.moveTo(R, R); ctx.arc(R, R, R, -Math.PI / 2 - 0.72, -Math.PI / 2 + 0.72); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.09)'; ctx.lineWidth = 1;
    for (const rr of [R * 0.5, R * 0.94]) { ctx.beginPath(); ctx.arc(R, R, rr, 0, TAU); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(R, 8); ctx.lineTo(R, S - 8); ctx.moveTo(8, R); ctx.lineTo(S - 8, R); ctx.stroke();
    const dot = (x, y, d, col, size = 3.3) => {
      if (d > range || x < 8 || x > S - 8 || y < 8 || y > S - 8) return;
      ctx.fillStyle = '#0a0c0e'; ctx.beginPath(); ctx.arc(x, y, size + 1, 0, TAU); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, size, 0, TAU); ctx.fill();
    };
    // Pickups.
    for (const pk of g.pickups) {
      const [x, y, d] = toRadar(pk.pos.x, pk.pos.z);
      if (d < range && x > 8 && x < S - 8 && y > 8 && y < S - 8) { ctx.fillStyle = '#ffb03a'; ctx.fillRect(x - 2, y - 2, 4, 4); }
    }
    // Teammates and recently seen / heard enemies.
    const tgt = new THREE.Vector3();
    const camPos = g.camera.position;
    for (const bot of g.bots.values()) {
      if (!bot.alive) continue;
      const [x, y, d] = toRadar(bot.pos.x, bot.pos.z);
      if (d > range) continue;
      if (bot.team === p.team) { dot(x, y, d, '#58b8ff'); continue; }
      const heard = (g.now - bot.lastShotT) < 2.6 || d < 7;
      tgt.set(bot.pos.x, bot.pos.y + bot.char.height * 0.7, bot.pos.z);
      if (heard || g.hasLOS(camPos, tgt)) dot(x, y, d, '#ff6a4d');
    }
    for (const rem of g.remotes.values()) {
      if (!rem.alive || !rem.hasState) continue;
      const [x, y, d] = toRadar(rem.pos.x, rem.pos.z);
      if (d > range) continue;
      if (rem.team === p.team) { dot(x, y, d, '#58b8ff'); continue; }
      tgt.set(rem.pos.x, 1.3, rem.pos.z);
      if (d < 8 || g.hasLOS(camPos, tgt)) dot(x, y, d, '#ff6a4d');
    }
    // North marker.
    const nx = R + Math.sin(yaw) * (R - 12), ny = R - Math.cos(yaw) * (R - 12);
    ctx.fillStyle = '#ffb03a'; ctx.font = '700 11px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny);
    // Player arrow at center.
    ctx.fillStyle = '#ffe2a6';
    ctx.beginPath(); ctx.moveTo(R, R - 6.5); ctx.lineTo(R - 4.8, R + 4.8); ctx.lineTo(R, R + 2.2); ctx.lineTo(R + 4.8, R + 4.8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  scoreRowHTML(r) {
    const displayName = r.isBot ? r.name : (r.handle || r.name || 'Player');
    return `
      <div class="sb-row ${r.isLocal ? 'me' : ''}">
        <span class="sb-ico ${r.isBot ? 'bot' : 'human'}">${icon(r.isBot ? 'bot' : 'human')}</span>
        <img src="${ASSET}${r.charId}_face.jpg" alt="">
        <span class="sb-name">${escapeHtml(charName(r.charId))}</span>
        <span class="sb-handle">${escapeHtml(r.isBot ? t('bot') : `${displayName}${r.isLocal ? ` (${t('you')})` : ''}`)}</span>
        <span class="sb-num">${r.kills}</span>
        <span class="sb-num">${r.deaths}</span>
        <span class="sb-money">$${r.money ?? 0}</span>
        <span class="sb-status ${r.alive ? '' : 'dead'}">${escapeHtml(r.alive ? t('sbAlive') : t('sbDead'))}</span>
      </div>`;
  }

  scoreboardTableHTML(rows, score) {
    const head = `
      <div class="sb-row head">
        <span></span><span></span><span>${escapeHtml(t('sbPlayer'))}</span><span>${escapeHtml(t('lobbyPlayer'))}</span>
        <span class="sb-num">${escapeHtml(t('sbKills'))}</span><span class="sb-num">${escapeHtml(t('sbDeaths'))}</span>
        <span style="text-align:right">${escapeHtml(t('sbMoney'))}</span><span style="text-align:right">${escapeHtml(t('sbStatus'))}</span>
      </div>`;
    const block = (teamId, label) => {
      const list = rows.filter((r) => r.team === teamId).sort((a, b) => (b.kills - a.kills) || (a.deaths - b.deaths));
      return `
        <div class="sb-team-label ${teamId}"><span>${escapeHtml(label)}</span><span>${score ? score[teamId] : ''}</span></div>
        ${head}${list.map((r) => this.scoreRowHTML(r)).join('')}`;
    };
    return block('alpha', t('teamAlphaFull')) + block('bravo', t('teamBravoFull'));
  }

  scoreboardHTML() {
    if (!this.game) return '';
    const rows = this.game.getScoreboard();
    const sc = this.game.score;
    return `
      <div class="sb-head">
        <h3>${escapeHtml(t('scoreboard'))}</h3>
        <div class="sb-score"><span class="a">${sc.alpha}</span><small>${escapeHtml(t('teamAlpha'))}</small><small>·</small><small>${escapeHtml(t('teamBravo'))}</small><span class="b">${sc.bravo}</span><small>${formatTime(this.game.timeLeft)}</small></div>
      </div>
      ${this.scoreboardTableHTML(rows, sc)}`;
  }

  // =======================================================================
  // Game event hooks
  // =======================================================================
  onKillfeed(entry) {
    if (!entry || !this.r?.killfeed) return;
    const div = document.createElement('div');
    div.className = `kf-item${entry.isLocalKiller ? ' mine' : ''}${entry.isLocalVictim ? ' victim' : ''}`;
    const kIcon = `<span class="kf-ico ${entry.killerIsBot ? 'bot' : 'human'}">${icon(entry.killerIsBot ? 'bot' : 'human')}</span>`;
    const vIcon = `<span class="kf-ico ${entry.victimIsBot ? 'bot' : 'human'}">${icon(entry.victimIsBot ? 'bot' : 'human')}</span>`;
    div.innerHTML = `${kIcon}<span class="kf-name">${escapeHtml(entry.killerName)}</span><span class="kf-weapon">${escapeHtml(weaponName(entry.weaponId))}</span>${entry.headshot ? `<span class="kf-hs">${escapeHtml(t('headshot'))}</span>` : ''}<span class="kf-kill">${escapeHtml(t('killFeedEliminated'))}</span>${vIcon}<span class="kf-name v">${escapeHtml(entry.victimName)}</span>`;
    this.r.killfeed.prepend(div);
    while (this.r.killfeed.children.length > 5) this.r.killfeed.lastChild.remove();
    setTimeout(() => div.classList.add('out'), 5200);
    setTimeout(() => div.remove(), 5750);
  }

  onLocalKill(e) {
    const pop = this.r?.killPopup;
    if (!pop) return;
    const reward = e.reward ?? 300;
    pop.innerHTML = `
      <span class="kp-icon">${icon('skull')}</span>
      <div class="kp-body">
        <div class="kp-kicker">${escapeHtml(t('youEliminated'))}${e.headshot ? ` · <em>${escapeHtml(t('headshot'))}</em>` : ''}</div>
        <div class="kp-victim"><span class="kf-ico bot">${icon('bot')}</span>${escapeHtml(e.victimName)}</div>
        <div class="kp-meta">${escapeHtml(weaponName(e.weaponId))}${e.streak >= 2 ? ` · ${e.streak} ${escapeHtml(L('KILL STREAK', '连杀'))}` : ''}</div>
      </div>
      <span class="kp-reward">+$${reward}</span>`;
    pop.classList.add('show');
    clearTimeout(this.killpopupTimer);
    this.killpopupTimer = setTimeout(() => pop.classList.remove('show'), 3600);
  }

  onLocalDeath(e) {
    this._deathInfo = e;
    const card = this.r?.deathCard;
    if (!this.r) return;
    if (card) {
      const charLine = e.killerChar && CHAR_BY_ID[e.killerChar] && !e.isBot ? ` <span class="muted" style="font-family:var(--font-head);font-size:22px;letter-spacing:.08em">(${escapeHtml(charName(e.killerChar))})</span>` : '';
      card.innerHTML = `
        <div class="death-kicker">${escapeHtml(t('eliminatedBy'))}</div>
        <div class="death-killer">
          <span class="dk-ico ${e.isBot ? 'bot' : ''}">${icon(e.isBot ? 'bot' : 'human')}</span>
          <b>${escapeHtml(e.killerName)}</b>${charLine}
        </div>
        <div class="death-sub">
          <span>${escapeHtml(t('killedYouWith', { weapon: weaponName(e.weaponId) }))}</span>
          ${e.headshot ? `<span class="hs-tag">${escapeHtml(t('headshot'))}</span>` : ''}
        </div>
        <div class="death-count" id="death-count">${escapeHtml(t('respawnIn', { s: Math.ceil(e.respawnIn ?? 4) }))}</div>
        <div class="death-bar"><i id="death-bar-fill"></i></div>`;
    }
    this.r.deathOverlay.classList.add('show');
    this.r.killPopup?.classList.remove('show');
    this.onScope({ active: false });
  }

  onRespawn() {
    if (!this.r) return;
    this.r.deathOverlay?.classList.remove('show');
    this.r.killPopup?.classList.remove('show');
    this.r.scopeOverlay?.classList.remove('active');
    this.r.crosshair?.classList.remove('hidden');
    if (this.r.flashOverlay) { this.r.flashOverlay.style.opacity = '0'; this.r.flashOverlay.classList.remove('show'); }
    this._deathInfo = null;
    this._lastLoadoutKey = '';
  }

  onScope(s) {
    if (!this.r) return;
    const active = !!(s && s.active && this.game?.player?.alive);
    this.r.scopeOverlay?.classList.toggle('active', active);
    if (active) this.r.crosshair?.classList.add('hidden'); else if (this.game?.player?.alive) this.r.crosshair?.classList.remove('hidden');
  }

  onHitmarker(e) {
    const hm = this.r?.hitmarker;
    if (!hm) return;
    hm.classList.remove('show', 'head', 'kill');
    void hm.offsetWidth;
    if (e.kill) hm.classList.add('kill');
    else if (e.headshot) hm.classList.add('head');
    hm.classList.add('show');
    clearTimeout(this.hitmarkerTimer);
    this.hitmarkerTimer = setTimeout(() => hm.classList.remove('show'), 190);
  }

  onHurt(e) {
    const v = this.r?.vignette;
    if (!v) return;
    v.classList.add('hurt');
    clearTimeout(this._hurtTimer);
    this._hurtTimer = setTimeout(() => v.classList.remove('hurt'), 170);
  }

  hideLockOverlay() {
    this.r?.lockOverlay?.classList.remove('show');
  }

  onPause() {
    if (this.screen !== 'game' || !this.game || this.game.matchOver || this.game.buyOpen) return;
    if (this.modal === 'pause' || this.modal === 'settings' || this.modal === 'controls' || this.modal === 'match') return;
    this.hideLockOverlay();
    this.openPause();
  }

  onResume() {
    this.hideLockOverlay();
    if (this.modal === 'pause') { this.modal = null; this.el.modalRoot.innerHTML = ''; }
    this.syncCursor();
  }

  onNeedLock() {
    if (this.screen !== 'game' || !this.r) return;
    if (!this.game || this.game.matchOver || this.game.buyOpen || this.modal === 'match') return;
    if (this.modal === 'pause') { this.el.modalRoot.innerHTML = ''; this.modal = null; }
    this.r.lockOverlay?.classList.add('show');
  }

  onMatchEnd(result) {
    if (!this.r) return;
    this.closeChat(false);
    this.r.deathOverlay?.classList.remove('show');
    this.r.scopeOverlay?.classList.remove('active');
    this.r.crosshair?.classList.add('hidden');
    this.r.buyHint?.classList.remove('show');
    this.r.pickupPrompt?.classList.remove('show');
    this.r.lockOverlay?.classList.remove('show');
    this.scoreboardVisible = false;
    this.r.scoreboard?.classList.remove('show');
    const res = result;
    const cls = res.draw ? 'draw' : res.localWon ? 'win' : 'lose';
    const title = res.draw ? t('matchDraw') : res.localWon ? t('matchVictory') : t('matchDefeat');
    const msg = res.winner === 'alpha' ? t('victoryMsg') : res.winner === 'bravo' ? t('defeatMsg') : t('drawMsg');
    const hs = this.game?.player?.headshots ?? 0;
    const enemyTeam = res.localTeam === 'alpha' ? 'bravo' : 'alpha';
    const mvp = res.mvp ? `
      <div class="match-mvp">
        <div class="mvp-l">${icon('star')}<small>MVP</small> ${escapeHtml(res.mvp.isBot ? res.mvp.name : (res.mvp.handle || res.mvp.name))}${res.mvp.isLocal ? ` <span class="muted" style="font-size:15px">(${escapeHtml(t('you'))})</span>` : ''}</div>
        <div class="mvp-r">${res.mvp.kills} ${escapeHtml(t('sbKills'))} · ${res.mvp.deaths} ${escapeHtml(t('sbDeaths'))} · ${escapeHtml(charName(res.mvp.charId))}</div>
      </div>` : '';
    const stat = (label, value, amber = false) => `<div class="ms-card"><small>${escapeHtml(label)}</small><b class="${amber ? 'amber' : ''}">${escapeHtml(String(value))}</b></div>`;
    const html = `
      <div class="match-banner">
        <div class="match-result ${cls}">${escapeHtml(title)}</div>
        <div class="match-sub">${escapeHtml(t('matchEndSub'))} · ${escapeHtml(msg)}</div>
        <div class="match-final">
          <div><span class="mf-label">${escapeHtml(t('teamAlphaFull'))}</span><span class="mf-team alpha">${escapeHtml(t('teamAlpha'))}</span></div>
          <span class="mf-score">${res.score.alpha}</span><span class="mf-dash">:</span><span class="mf-score">${res.score.bravo}</span>
          <div><span class="mf-label">${escapeHtml(t('teamBravoFull'))}</span><span class="mf-team bravo">${escapeHtml(t('teamBravo'))}</span></div>
        </div>
        <div class="match-sub" style="margin-top:8px">${escapeHtml(t('finalScore'))} · ${res.reason === 'time' ? escapeHtml(L('TIME EXPIRED', '时间耗尽')) : escapeHtml(t('firstTo', { n: SCORE_LIMIT }))}</div>
      </div>
      <div class="match-stats">
        ${stat(t('statKills'), res.localKills)}
        ${stat(t('statDeaths'), res.localDeaths)}
        ${stat(t('statHeadshots'), hs)}
        ${stat(t('statScore'), `${res.score[res.localTeam]} : ${res.score[enemyTeam]}`, true)}
      </div>
      ${mvp}
      ${this.scoreboardTableHTML(res.rows, res.score)}
      <div class="modal-foot">
        <button class="btn btn-primary btn-lg" data-action="match-again">${icon('play')} ${escapeHtml(t('playAgain'))}</button>
        <button class="btn btn-ghost" data-action="match-lobby">${escapeHtml(t('returnLobby'))}</button>
      </div>`;
    this.openModal('match', html, 'match');
    try { if (res.localWon) this.audio.playKillConfirm(); else this.audio.playDenied(); } catch { /* ignore */ }
  }
}

window.__kos = new App();

// Keep the unused-helper reference to satisfy module bundlers.
void App.prototype.onScreenClick;
void BUY_GROUPS; void ARMOR_PRICES; void BUY_TIME; void clamp; void formatTime;
