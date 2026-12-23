// Fully procedural Web Audio sound engine: weapons, foley, UI and 10 location soundscapes.
// No external audio files are required.

const GUN_PROFILES = {
  ak: { gain: 0.95, crackF: 900, crackG: 0.72, crackD: 0.15, bodyF: 190, bodyG: 0.95, bodyD: 0.24, thumpF: 115, thumpE: 42, thumpG: 1.05, thumpD: 0.2, tailF: 560, tailG: 0.22, tailD: 0.55, tailDelay: 0.02 },
  m4: { gain: 0.82, crackF: 1250, crackG: 0.58, crackD: 0.11, bodyF: 250, bodyG: 0.7, bodyD: 0.17, thumpF: 135, thumpE: 52, thumpG: 0.75, thumpD: 0.14, tailF: 760, tailG: 0.14, tailD: 0.38, tailDelay: 0.015 },
  awp: { gain: 1.15, crackF: 650, crackG: 1.0, crackD: 0.24, bodyF: 135, bodyG: 1.05, bodyD: 0.4, thumpF: 88, thumpE: 27, thumpG: 1.3, thumpD: 0.4, tailF: 420, tailG: 0.4, tailD: 1.0, tailDelay: 0.03 },
  ssg: { gain: 0.98, crackF: 800, crackG: 0.82, crackD: 0.18, bodyF: 170, bodyG: 0.88, bodyD: 0.3, thumpF: 105, thumpE: 36, thumpG: 1.0, thumpD: 0.28, tailF: 520, tailG: 0.28, tailD: 0.75, tailDelay: 0.025 },
  deagle: { gain: 0.96, crackF: 880, crackG: 0.78, crackD: 0.15, bodyF: 205, bodyG: 0.9, bodyD: 0.23, thumpF: 118, thumpE: 38, thumpG: 0.98, thumpD: 0.23, tailF: 600, tailG: 0.2, tailD: 0.5, tailDelay: 0.02 },
  pistol: { gain: 0.68, crackF: 1450, crackG: 0.46, crackD: 0.085, bodyF: 310, bodyG: 0.52, bodyD: 0.12, thumpF: 175, thumpE: 68, thumpG: 0.45, thumpD: 0.09, tailF: 850, tailG: 0.08, tailD: 0.25, tailDelay: 0.01 },
  usp: { gain: 0.32, crackF: 1800, crackG: 0.28, crackD: 0.08, bodyF: 520, bodyG: 0.34, bodyD: 0.11, thumpF: 150, thumpE: 70, thumpG: 0.3, thumpD: 0.08, tailF: 950, tailG: 0.04, tailD: 0.16, tailDelay: 0.005 },
  smg: { gain: 0.65, crackF: 1350, crackG: 0.42, crackD: 0.07, bodyF: 330, bodyG: 0.48, bodyD: 0.095, thumpF: 185, thumpE: 78, thumpG: 0.38, thumpD: 0.075, tailF: 900, tailG: 0.07, tailD: 0.2, tailDelay: 0.01 },
  shotgun: { gain: 1.05, crackF: 700, crackG: 0.9, crackD: 0.2, bodyF: 155, bodyG: 1.0, bodyD: 0.33, thumpF: 96, thumpE: 32, thumpG: 1.2, thumpD: 0.32, tailF: 380, tailG: 0.3, tailD: 0.8, tailDelay: 0.025 },
  lmg: { gain: 0.92, crackF: 820, crackG: 0.68, crackD: 0.14, bodyF: 180, bodyG: 0.9, bodyD: 0.22, thumpF: 105, thumpE: 40, thumpG: 0.98, thumpD: 0.19, tailF: 500, tailG: 0.2, tailD: 0.5, tailDelay: 0.02 },
  knife: { gain: 0.45, crackF: 2200, crackG: 0.22, crackD: 0.06, bodyF: 600, bodyG: 0.3, bodyD: 0.08, thumpF: 210, thumpE: 90, thumpG: 0.2, thumpD: 0.06, tailF: 1200, tailG: 0.04, tailD: 0.12, tailDelay: 0 },
};

export class AudioEngine {
  constructor(settings) {
    this.settings = { ...settings };
    this.ctx = null;
    this.buses = {};
    this.noiseBuf = null;
    this.brownBuf = null;
    this.ambient = null;
    this.currentAmbient = null;
    this.ambientScheduler = null;
    this.ambientTimers = [];
    this.ready = false;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC({ latencyHint: 'interactive' });
      const master = this.ctx.createGain();
      master.gain.value = this.settings.masterVolume;
      master.connect(this.ctx.destination);
      this.buses.master = master;
      for (const name of ['sfx', 'ambient', 'env', 'ui']) {
        const g = this.ctx.createGain();
        g.connect(master);
        this.buses[name] = g;
      }
      this.buses.sfx.gain.value = this.settings.sfxVolume;
      this.buses.ui.gain.value = this.settings.uiEnabled ? 0.85 : 0;
      this.noiseBuf = this._makeNoise(2.2, false);
      this.brownBuf = this._makeNoise(4.0, true);
      this.ready = true;
      this.updateSettings(this.settings);
      if (this.currentAmbient) this.startAmbient(this.currentAmbient);
    } catch (err) {
      console.warn('Audio unavailable', err);
      this.ctx = null;
    }
  }

  _makeNoise(seconds, brown) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * white) / 1.02;
        d[i] = last * 3.5;
      } else {
        d[i] = white;
      }
    }
    return buf;
  }

  updateSettings(settings) {
    this.settings = { ...settings };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.buses.master.gain.setTargetAtTime(settings.masterVolume, now, 0.03);
    this.buses.sfx.gain.setTargetAtTime(settings.sfxVolume, now, 0.03);
    this.buses.ui.gain.setTargetAtTime(settings.uiEnabled ? 0.85 : 0, now, 0.02);
    const ambGain = settings.ambientEnabled ? settings.ambientVolume : 0;
    const envGain = settings.envEnabled ? settings.ambientVolume * 0.9 : 0;
    this.buses.ambient.gain.setTargetAtTime(ambGain, now, 0.08);
    this.buses.env.gain.setTargetAtTime(envGain, now, 0.08);
    if (this.ambient && this.ambient.setVolumes) this.ambient.setVolumes();
  }

  setAmbient(mapId) {
    this.currentAmbient = mapId;
    if (!this.ctx) return;
    this.startAmbient(mapId);
  }

  stopAmbient() {
    this.currentAmbient = null;
    if (this.ambient) {
      this.ambient.stop();
      this.ambient = null;
    }
  }

  startAmbient(mapId) {
    if (this.ambient) {
      this.ambient.stop();
      this.ambient = null;
    }
    if (!this.ctx || !mapId) return;
    const builder = AMBIENT_BUILDERS[mapId] || AMBIENT_BUILDERS.city;
    this.ambient = builder(this);
  }

  // ---------- low-level sound builders ----------
  _env(gainNode, t0, attack, hold, release, peak) {
    const g = gainNode.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(0.0001, t0);
    g.linearRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    g.setValueAtTime(Math.max(0.0002, peak), t0 + attack + hold);
    g.exponentialRampToValueAtTime(0.0001, t0 + attack + hold + release);
  }

  _noiseBurst({ bus = 'sfx', t = 0, dur = 0.2, gain = 0.5, type = 'bandpass', freq = 800, q = 0.8, freqEnd = null, attack = 0.003, hold = 0, delay = 0, pan = 0, brown = false, rate = 1 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + t + delay;
    const src = ctx.createBufferSource();
    src.buffer = brown ? this.brownBuf : this.noiseBuf;
    src.loop = true;
    src.playbackRate.value = rate;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.setValueAtTime(freq, t0);
    filt.Q.value = q;
    if (freqEnd) filt.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    const g = ctx.createGain();
    this._env(g, t0, attack, hold, dur, gain);
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    src.connect(filt).connect(g).connect(panner).connect(this.buses[bus]);
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + dur + attack + hold + 0.08);
  }

  _tone({ bus = 'sfx', t = 0, dur = 0.2, gain = 0.4, type = 'sine', freq = 440, freqEnd = null, attack = 0.003, hold = 0.01, delay = 0, pan = 0, vibRate = 0, vibDepth = 0 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + t + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + attack + hold + dur);
    const g = ctx.createGain();
    this._env(g, t0, attack, hold, dur, gain);
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    if (vibRate && vibDepth) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = vibRate;
      const lg = ctx.createGain();
      lg.gain.value = vibDepth;
      lfo.connect(lg).connect(osc.frequency);
      lfo.start(t0);
      lfo.stop(t0 + attack + hold + dur + 0.05);
    }
    osc.connect(g).connect(panner).connect(this.buses[bus]);
    osc.start(t0);
    osc.stop(t0 + attack + hold + dur + 0.06);
  }

  // ---------- weapons ----------
  playGunshot(weaponId, opts = {}) {
    if (!this.ctx) return;
    const profile = GUN_PROFILES[weaponId] || GUN_PROFILES.pistol;
    const local = opts.local !== false;
    const dist = opts.distance ?? 0;
    const pan = opts.pan ?? 0;
    const atten = local ? 1 : 1 / (1 + dist * 0.085);
    const farCut = local ? 20000 : Math.max(900, 9000 - dist * 190);
    const g = profile.gain * atten * (local ? 1 : 0.95);
    const pitch = local ? 1 : 0.94 + Math.min(0.1, dist * 0.002);

    if (profile.tailG > 0) {
      this._noiseBurst({ t: 0.012, delay: profile.tailDelay, dur: profile.tailD * (local ? 1 : 1.2), gain: profile.tailG * atten, type: 'lowpass', freq: Math.min(farCut, profile.tailF), freqEnd: 160, q: 0.5, attack: 0.01, pan });
    }
    // Main crack.
    this._noiseBurst({ t: 0.02, dur: profile.crackD, gain: profile.crackG * g, type: 'highpass', freq: Math.min(farCut, profile.crackF), q: 0.6, pan });
    // Body noise.
    this._noiseBurst({ t: 0.035, dur: profile.bodyD, gain: profile.bodyG * g, type: 'bandpass', freq: Math.min(farCut, profile.bodyF), freqEnd: profile.bodyF * 0.45, q: 0.7, pan });
    // Sub thump.
    this._tone({ dur: profile.thumpD, gain: profile.thumpG * g, type: 'sine', freq: profile.thumpF * pitch, freqEnd: profile.thumpE, attack: 0.002, hold: 0.015, pan });
    // Distant slap / echo.
    if (profile.tailG > 0.1 && local) {
      this._noiseBurst({ t: 0.01, delay: 0.11 + Math.random() * 0.04, dur: profile.tailD * 0.55, gain: profile.tailG * 0.55, type: 'bandpass', freq: 480, freqEnd: 190, q: 0.6, pan });
    }
    // Mechanical action click.
    this._noiseBurst({ t: 0.02, delay: Math.min(0.05, profile.bodyD * 0.7), dur: 0.025, gain: 0.12 * g, type: 'bandpass', freq: 2600, q: 1.5, pan });
    if (weaponId === 'shotgun' && local) this.playReloadStep('pump', { delay: 0.38, gain: 0.55 });
    if ((weaponId === 'awp' || weaponId === 'ssg') && local) this.playReloadStep('bolt', { delay: 0.42, gain: 0.42 });
  }

  playReloadStep(kind, opts = {}) {
    if (!this.ctx) return;
    const delay = opts.delay ?? 0;
    const gain = opts.gain ?? 1;
    const p = opts.pan ?? 0;
    switch (kind) {
      case 'magOut':
        this._noiseBurst({ delay, dur: 0.045, gain: 0.28 * gain, type: 'bandpass', freq: 1450, q: 1.3, pan: p });
        this._tone({ delay, dur: 0.05, gain: 0.15 * gain, type: 'square', freq: 620, freqEnd: 420, pan: p });
        this._noiseBurst({ delay: delay + 0.09, dur: 0.12, gain: 0.14 * gain, type: 'bandpass', freq: 900, freqEnd: 450, q: 1.0, pan: p });
        break;
      case 'magIn':
        this._noiseBurst({ delay, dur: 0.05, gain: 0.34 * gain, type: 'bandpass', freq: 1800, q: 1.2, pan: p });
        this._tone({ delay, dur: 0.07, gain: 0.26 * gain, type: 'triangle', freq: 190, freqEnd: 95, pan: p });
        this._noiseBurst({ delay: delay + 0.045, dur: 0.035, gain: 0.24 * gain, type: 'bandpass', freq: 2500, q: 1.4, pan: p });
        break;
      case 'bolt':
        this._noiseBurst({ delay, dur: 0.04, gain: 0.3 * gain, type: 'bandpass', freq: 2400, q: 2.0, pan: p });
        this._noiseBurst({ delay: delay + 0.07, dur: 0.06, gain: 0.26 * gain, type: 'bandpass', freq: 1500, q: 1.4, pan: p });
        this._tone({ delay: delay + 0.07, dur: 0.05, gain: 0.12 * gain, type: 'square', freq: 880, freqEnd: 660, pan: p });
        break;
      case 'pump':
        this._noiseBurst({ delay, dur: 0.05, gain: 0.28 * gain, type: 'bandpass', freq: 1250, q: 1.6, pan: p });
        this._noiseBurst({ delay: delay + 0.16, dur: 0.055, gain: 0.3 * gain, type: 'bandpass', freq: 1000, q: 1.4, pan: p });
        break;
      case 'shell':
        this._noiseBurst({ delay, dur: 0.04, gain: 0.26 * gain, type: 'bandpass', freq: 2000, q: 1.6, pan: p });
        this._tone({ delay: delay + 0.02, dur: 0.04, gain: 0.14 * gain, type: 'triangle', freq: 300, freqEnd: 180, pan: p });
        break;
      case 'draw':
        this._noiseBurst({ delay, dur: 0.08, gain: 0.16 * gain, type: 'bandpass', freq: 1200, freqEnd: 800, q: 1.1, pan: p });
        this._noiseBurst({ delay: delay + 0.1, dur: 0.05, gain: 0.13 * gain, type: 'bandpass', freq: 2100, q: 1.5, pan: p });
        break;
      case 'equip':
        this._noiseBurst({ delay, dur: 0.06, gain: 0.14 * gain, type: 'bandpass', freq: 900, freqEnd: 500, q: 0.9, pan: p });
        break;
      default:
        break;
    }
  }

  playEmpty() {
    this._noiseBurst({ dur: 0.03, gain: 0.28, type: 'bandpass', freq: 2800, q: 2.0 });
    this._tone({ dur: 0.03, gain: 0.12, type: 'square', freq: 1350, freqEnd: 900 });
  }

  playDryFire() {
    this._noiseBurst({ dur: 0.025, gain: 0.2, type: 'bandpass', freq: 2200, q: 2.2 });
  }

  // ---------- player foley ----------
  playFootstep(surface = 'asphalt', opts = {}) {
    if (!this.ctx) return;
    const local = opts.local !== false;
    const gain = (opts.gain ?? 1) * (local ? 0.34 : 0.22);
    const pan = opts.pan ?? 0;
    const r = 0.88 + Math.random() * 0.24;
    const cfg = {
      asphalt: { type: 'bandpass', f: 720, q: 0.7, d: 0.075, g: 0.8 },
      concrete: { type: 'bandpass', f: 860, q: 0.8, d: 0.07, g: 0.75 },
      metal: { type: 'bandpass', f: 1350, q: 1.2, d: 0.075, g: 0.72 },
      grass: { type: 'lowpass', f: 620, q: 0.5, d: 0.085, g: 0.95 },
      dirt: { type: 'lowpass', f: 520, q: 0.6, d: 0.08, g: 0.9 },
      sand: { type: 'highpass', f: 900, q: 0.4, d: 0.1, g: 0.38 },
      wood: { type: 'bandpass', f: 420, q: 0.9, d: 0.075, g: 0.85 },
      tile: { type: 'bandpass', f: 1150, q: 0.9, d: 0.065, g: 0.62 },
      marble: { type: 'bandpass', f: 1050, q: 1.1, d: 0.07, g: 0.6 },
      carpet: { type: 'lowpass', f: 420, q: 0.5, d: 0.06, g: 0.7 },
      gravel: { type: 'bandpass', f: 1700, q: 0.5, d: 0.085, g: 0.52 },
    }[surface] || { type: 'bandpass', f: 720, q: 0.7, d: 0.075, g: 0.8 };
    this._noiseBurst({ dur: cfg.d, gain: gain * cfg.g, type: cfg.type, freq: cfg.f * r, q: cfg.q, attack: 0.004, pan, rate: r });
    if (surface === 'metal' || surface === 'tile' || surface === 'marble') {
      this._tone({ dur: cfg.d * 0.8, gain: gain * 0.14, type: 'triangle', freq: cfg.f * 1.4 * r, freqEnd: cfg.f * 0.9, pan });
    }
    if (surface === 'gravel' || surface === 'sand') {
      this._noiseBurst({ delay: 0.025, dur: cfg.d * 0.7, gain: gain * 0.3, type: 'highpass', freq: 1800, q: 0.5, pan });
    }
  }

  playJump() {
    this._noiseBurst({ dur: 0.09, gain: 0.26, type: 'bandpass', freq: 500, freqEnd: 750, q: 0.8 });
  }

  playLand() {
    this._noiseBurst({ dur: 0.11, gain: 0.34, type: 'lowpass', freq: 340, freqEnd: 180, q: 0.7 });
    this._tone({ dur: 0.09, gain: 0.2, type: 'sine', freq: 90, freqEnd: 50 });
  }

  // ---------- feedback ----------
  playHitmarker(headshot = false) {
    if (!this.ctx) return;
    this._tone({ dur: 0.035, gain: headshot ? 0.26 : 0.2, type: 'triangle', freq: headshot ? 1650 : 1150, freqEnd: headshot ? 1450 : 1000 });
    this._noiseBurst({ dur: 0.025, gain: 0.12, type: 'highpass', freq: 3000, q: 0.8 });
    if (headshot) {
      this._tone({ delay: 0.02, dur: 0.09, gain: 0.14, type: 'sine', freq: 2350, freqEnd: 1900 });
    }
  }

  playKillConfirm() {
    if (!this.ctx) return;
    this._tone({ dur: 0.08, gain: 0.25, type: 'triangle', freq: 740, freqEnd: 990 });
    this._tone({ delay: 0.07, dur: 0.15, gain: 0.22, type: 'triangle', freq: 990, freqEnd: 1320 });
    this._noiseBurst({ delay: 0.01, dur: 0.09, gain: 0.12, type: 'lowpass', freq: 600 });
  }

  playHurt() {
    if (!this.ctx) return;
    this._tone({ dur: 0.11, gain: 0.4, type: 'sine', freq: 125, freqEnd: 58 });
    this._noiseBurst({ dur: 0.08, gain: 0.36, type: 'lowpass', freq: 520, freqEnd: 220, q: 0.8 });
  }

  playDeath() {
    if (!this.ctx) return;
    this._tone({ dur: 0.5, gain: 0.5, type: 'sawtooth', freq: 190, freqEnd: 38 });
    this._noiseBurst({ dur: 0.35, gain: 0.45, type: 'lowpass', freq: 700, freqEnd: 120 });
  }

  playScope(open) {
    if (!this.ctx) return;
    this._noiseBurst({ dur: 0.035, gain: 0.15, type: 'bandpass', freq: open ? 2400 : 1700, q: 2.2 });
    this._tone({ dur: 0.035, gain: 0.06, type: 'triangle', freq: open ? 880 : 560, freqEnd: open ? 660 : 420 });
  }

  playPickup() {
    this._noiseBurst({ dur: 0.06, gain: 0.24, type: 'bandpass', freq: 950, q: 1.0 });
    this._tone({ delay: 0.04, dur: 0.06, gain: 0.16, type: 'triangle', freq: 440, freqEnd: 660 });
  }

  playBuy() {
    this._tone({ dur: 0.05, gain: 0.18, type: 'square', freq: 760, freqEnd: 980 });
    this._noiseBurst({ delay: 0.04, dur: 0.05, gain: 0.14, type: 'bandpass', freq: 2200, q: 1.5 });
  }

  playDenied() {
    this._tone({ dur: 0.12, gain: 0.2, type: 'square', freq: 190, freqEnd: 130 });
  }

  // ---------- throwables ----------
  playGrenadeThrow(opts = {}) {
    if (!this.ctx) return;
    const pan = opts.pan ?? 0;
    this._noiseBurst({ dur: 0.09, gain: 0.2, type: 'bandpass', freq: 900, freqEnd: 1600, q: 1.2, pan });
    this._tone({ delay: 0.01, dur: 0.06, gain: 0.12, type: 'triangle', freq: 520, freqEnd: 860, pan });
    this._noiseBurst({ delay: 0.05, dur: 0.04, gain: 0.14, type: 'highpass', freq: 2800, q: 1.5, pan });
  }

  playGrenadeBounce(opts = {}) {
    if (!this.ctx) return;
    const gain = opts.gain ?? 0.6;
    const pan = opts.pan ?? 0;
    const f = 1400 + Math.random() * 700;
    this._noiseBurst({ dur: 0.05, gain: 0.24 * gain, type: 'bandpass', freq: f, q: 2.2, pan });
    this._tone({ dur: 0.07, gain: 0.13 * gain, type: 'triangle', freq: f * 0.42, freqEnd: f * 0.3, pan });
  }

  playExplosion(opts = {}) {
    if (!this.ctx) return;
    const local = opts.local !== false;
    const dist = opts.distance ?? 0;
    const pan = opts.pan ?? 0;
    const atten = local ? 1 : 1 / (1 + dist * 0.11);
    const g = Math.max(0.08, atten);
    // Deep sub thump.
    this._tone({ dur: 0.55, gain: 1.05 * g, type: 'sine', freq: 92 * (local ? 1 : 0.88), freqEnd: 26, attack: 0.004, hold: 0.03, pan });
    this._tone({ delay: 0.04, dur: 0.4, gain: 0.5 * g, type: 'triangle', freq: 150, freqEnd: 40, pan });
    // Main blast burst.
    this._noiseBurst({ dur: 0.55, gain: 0.95 * g, type: 'lowpass', freq: 3600, freqEnd: 120, q: 0.5, attack: 0.004, pan, brown: true });
    this._noiseBurst({ dur: 0.22, gain: 0.62 * g, type: 'highpass', freq: 1700, freqEnd: 400, q: 0.6, pan });
    // Long echoing tail.
    this._noiseBurst({ delay: 0.05, dur: 1.5, gain: 0.28 * g, type: 'lowpass', freq: 520, freqEnd: 90, q: 0.6, attack: 0.03, pan, brown: true });
    // Debris crackle.
    for (let i = 0; i < 5; i++) {
      this._noiseBurst({ delay: 0.12 + Math.random() * 0.35, dur: 0.04, gain: 0.12 * g, type: 'bandpass', freq: 1800 + Math.random() * 1800, q: 2.0, pan });
    }
  }

  playFlashbang(opts = {}) {
    if (!this.ctx) return;
    const local = opts.local !== false;
    const dist = opts.distance ?? 0;
    const pan = opts.pan ?? 0;
    const atten = local ? 1 : 1 / (1 + dist * 0.12);
    const g = Math.max(0.1, atten);
    // Sharp pop.
    this._noiseBurst({ dur: 0.12, gain: 0.75 * g, type: 'highpass', freq: 2600, freqEnd: 600, q: 0.6, pan });
    this._tone({ dur: 0.2, gain: 0.5 * g, type: 'sine', freq: 120, freqEnd: 40, pan });
    if (opts.blinded) {
      // Ringing ear tone while blinded.
      const dur = Math.min(5, opts.duration || 3.2);
      this._tone({ dur, gain: 0.16, type: 'sine', freq: 3900, freqEnd: 3500, attack: 0.05, hold: 0.1, pan });
      this._tone({ dur: dur * 0.8, gain: 0.06, type: 'sine', freq: 5200, freqEnd: 4900, attack: 0.05, hold: 0.1, pan });
    }
  }

  // ---------- UI ----------
  uiHover() {
    if (!this.ctx || !this.settings.uiEnabled) return;
    this._tone({ bus: 'ui', dur: 0.028, gain: 0.07, type: 'triangle', freq: 920, freqEnd: 1040, attack: 0.002 });
  }

  uiClick() {
    if (!this.ctx || !this.settings.uiEnabled) return;
    this._noiseBurst({ bus: 'ui', dur: 0.022, gain: 0.15, type: 'bandpass', freq: 2100, q: 1.4 });
    this._tone({ bus: 'ui', dur: 0.05, gain: 0.12, type: 'triangle', freq: 480, freqEnd: 720 });
  }

  uiBack() {
    if (!this.ctx || !this.settings.uiEnabled) return;
    this._tone({ bus: 'ui', dur: 0.06, gain: 0.11, type: 'triangle', freq: 600, freqEnd: 380 });
  }

  uiTransition() {
    if (!this.ctx || !this.settings.uiEnabled) return;
    this._noiseBurst({ bus: 'ui', dur: 0.32, gain: 0.14, type: 'bandpass', freq: 320, freqEnd: 1900, q: 0.7, attack: 0.08 });
    this._tone({ bus: 'ui', dur: 0.26, gain: 0.1, type: 'sine', freq: 72, freqEnd: 48 });
  }
}

// ---------- Location soundscapes ----------
// Each builder returns a persistent bed (ambient bus) and a randomised event layer (env bus).

function makeLoop(engine, { brown = false, type = 'lowpass', freq = 400, q = 0.6, gain = 0.1, lfoRate = 0, lfoDepth = 0, bus = 'ambient', freqLfoRate = 0, freqLfoDepth = 0 }) {
  const ctx = engine.ctx;
  const src = ctx.createBufferSource();
  src.buffer = brown ? engine.brownBuf : engine.noiseBuf;
  src.loop = true;
  const filt = ctx.createBiquadFilter();
  filt.type = type;
  filt.frequency.value = freq;
  filt.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filt).connect(g).connect(engine.buses[bus]);
  const nodes = [src, g];
  const lfos = [];
  if (lfoRate) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = lfoRate;
    const lg = ctx.createGain();
    lg.gain.value = lfoDepth;
    lfo.connect(lg).connect(g.gain);
    lfo.start();
    lfos.push(lfo);
    nodes.push(lg);
  }
  if (freqLfoRate) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = freqLfoRate;
    const lg = ctx.createGain();
    lg.gain.value = freqLfoDepth;
    lfo.connect(lg).connect(filt.frequency);
    lfo.start();
    lfos.push(lfo);
    nodes.push(lg);
  }
  src.start(0, Math.random() * 2);
  return { nodes, lfos, g };
}

function makeDrone(engine, freq, gain, type = 'sine', bus = 'ambient', detune = 0, lfoRate = 0, lfoDepth = 0) {
  const ctx = engine.ctx;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  osc.detune.value = detune;
  const g = ctx.createGain();
  g.gain.value = gain;
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.value = 500;
  osc.connect(filt).connect(g).connect(engine.buses[bus]);
  let lfo = null;
  if (lfoRate) {
    lfo = ctx.createOscillator();
    lfo.frequency.value = lfoRate;
    const lg = ctx.createGain();
    lg.gain.value = lfoDepth;
    lfo.connect(lg).connect(g.gain);
    lfo.start();
  }
  osc.start();
  return { nodes: [osc, g, filt], lfos: lfo ? [lfo] : [] };
}

class AmbientRig {
  constructor(engine) {
    this.engine = engine;
    this.parts = [];
    this.timers = [];
    this.intervals = [];
    this.stopped = false;
    this.ctx = engine.ctx;
  }
  loop(opts) {
    const part = makeLoop(this.engine, opts);
    this.parts.push(part);
    return part;
  }
  drone(...args) {
    const part = makeDrone(this.engine, ...args);
    this.parts.push(part);
    return part;
  }
  every(minMs, maxMs, fn) {
    const tick = () => {
      if (this.stopped) return;
      if (this.engine.settings.envEnabled && this.engine.ctx && this.engine.ctx.state === 'running') {
        try { fn(); } catch { /* ignore event errors */ }
      }
      const id = setTimeout(tick, minMs + Math.random() * (maxMs - minMs));
      this.timers.push(id);
    };
    const id = setTimeout(tick, minMs * (0.35 + Math.random() * 0.6));
    this.timers.push(id);
  }
  stop() {
    this.stopped = true;
    for (const id of this.timers) clearTimeout(id);
    for (const id of this.intervals) clearInterval(id);
    for (const p of this.parts) {
      for (const n of p.lfos || []) { try { n.stop(); } catch { /* */ } }
      for (const n of p.nodes || []) { try { n.stop ? n.stop() : n.disconnect(); } catch { /* */ } }
      for (const n of p.nodes || []) { try { n.disconnect(); } catch { /* */ } }
    }
  }
}

function chirp(engine, { pan = 0, base = 2400, gain = 0.08, notes = 3, bus = 'env' } = {}) {
  const e = engine;
  for (let i = 0; i < notes; i++) {
    const f = base * (0.86 + Math.random() * 0.38);
    const d = 0.055 + Math.random() * 0.06;
    e._tone({ bus, delay: i * (0.085 + Math.random() * 0.04), dur: d, gain, type: 'sine', freq: f, freqEnd: f * (1.2 + Math.random() * 0.35), attack: 0.008, pan });
  }
}

function seagullCry(engine, pan) {
  const e = engine;
  const n = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const f = 1250 + Math.random() * 420;
    const d = 0.22 + Math.random() * 0.15;
    e._tone({ bus: 'env', delay: i * 0.32, dur: d, gain: 0.085, type: 'sawtooth', freq: f * 1.15, freqEnd: f * 0.7, attack: 0.025, hold: 0.03, pan, vibRate: 17, vibDepth: 28 });
    e._tone({ bus: 'env', delay: i * 0.32, dur: d * 0.8, gain: 0.035, type: 'triangle', freq: f * 1.16, freqEnd: f * 0.72, attack: 0.02, hold: 0.02, pan: pan * 0.7 });
  }
}

function ghostWhisper(engine, pan) {
  const e = engine;
  const ctx = e.ctx;
  const t0 = ctx.currentTime;
  const dur = 2.4 + Math.random() * 1.8;
  const src = ctx.createBufferSource();
  src.buffer = e.noiseBuf;
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(620 + Math.random() * 500, t0);
  bp.frequency.linearRampToValueAtTime(950 + Math.random() * 600, t0 + dur * 0.5);
  bp.frequency.linearRampToValueAtTime(520 + Math.random() * 200, t0 + dur);
  bp.Q.value = 4.2;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(0.1, t0 + dur * 0.4);
  g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 4.6 + Math.random() * 1.8;
  const lg = ctx.createGain();
  lg.gain.value = 0.055;
  lfo.connect(lg).connect(g.gain);
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  src.connect(bp).connect(g).connect(p).connect(e.buses.env);
  src.start(t0, Math.random());
  lfo.start(t0);
  src.stop(t0 + dur + 0.1);
  lfo.stop(t0 + dur + 0.1);
}

function moan(engine, pan) {
  const e = engine;
  const ctx = e.ctx;
  const t0 = ctx.currentTime + 0.02;
  const dur = 1.6 + Math.random() * 1.4;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  const base = 72 + Math.random() * 26;
  osc.frequency.setValueAtTime(base * 0.9, t0);
  osc.frequency.linearRampToValueAtTime(base * 1.12, t0 + dur * 0.35);
  osc.frequency.linearRampToValueAtTime(base * 0.78, t0 + dur);
  const form1 = ctx.createBiquadFilter();
  form1.type = 'bandpass'; form1.frequency.value = 420 + Math.random() * 120; form1.Q.value = 5.5;
  const form2 = ctx.createBiquadFilter();
  form2.type = 'bandpass'; form2.frequency.value = 900 + Math.random() * 220; form2.Q.value = 7;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(0.16, t0 + dur * 0.35);
  g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
  const vib = ctx.createOscillator(); vib.frequency.value = 5.2;
  const vg = ctx.createGain(); vg.gain.value = 4.5;
  vib.connect(vg).connect(osc.frequency);
  const p = ctx.createStereoPanner(); p.pan.value = pan;
  osc.connect(form1).connect(g);
  osc.connect(form2).connect(g);
  g.connect(p).connect(e.buses.env);
  osc.start(t0); vib.start(t0);
  osc.stop(t0 + dur + 0.1); vib.stop(t0 + dur + 0.1);
  // Breath layer.
  e._noiseBurst({ bus: 'env', t: 0.02, dur: dur * 0.8, gain: 0.035, type: 'bandpass', freq: 500, freqEnd: 280, q: 2.5, attack: 0.4, pan });
}

function drip(engine, pan, pitch = 1) {
  const e = engine;
  const f = (880 + Math.random() * 500) * pitch;
  e._tone({ bus: 'env', dur: 0.045, gain: 0.14, type: 'sine', freq: f, freqEnd: f * 0.45, attack: 0.002, pan });
  e._tone({ bus: 'env', delay: 0.045, dur: 0.22, gain: 0.06, type: 'sine', freq: f * 0.85, freqEnd: f * 0.4, attack: 0.004, pan });
}

function distantBell(engine, pan) {
  const e = engine;
  const f = 138 + Math.random() * 30;
  [1, 2.38, 3.42, 4.9].forEach((mult, i) => {
    e._tone({ bus: 'env', dur: 2.6 / (i + 1) + 0.6, gain: 0.12 / (i + 1), type: 'sine', freq: f * mult, freqEnd: f * mult * 0.997, attack: 0.008, hold: 0.05, pan });
  });
  e._noiseBurst({ bus: 'env', dur: 0.25, gain: 0.05, type: 'lowpass', freq: 900, pan });
}

function owl(engine, pan) {
  const e = engine;
  for (let i = 0; i < 2; i++) {
    e._tone({ bus: 'env', delay: i * 0.46, dur: 0.22 + i * 0.12, gain: 0.085, type: 'sine', freq: 335, freqEnd: 290, attack: 0.04, hold: 0.06, pan, vibRate: 7, vibDepth: 5 });
  }
}

const AMBIENT_BUILDERS = {
  city(engine) {
    const r = new AmbientRig(engine);
    r.loop({ brown: true, type: 'lowpass', freq: 280, q: 0.5, gain: 0.34 });
    r.loop({ type: 'bandpass', freq: 520, q: 0.4, gain: 0.035, lfoRate: 0.11, lfoDepth: 0.02 });
    r.drone(54, 0.045, 'sine');
    r.drone(108, 0.018, 'triangle', 'ambient', 6, 0.17, 0.01);
    r.every(7000, 15000, () => {
      const pan = Math.random() * 1.6 - 0.8;
      // Distant siren swell.
      const f = 540 + Math.random() * 160;
      engine._tone({ bus: 'env', dur: 1.1, gain: 0.035, type: 'triangle', freq: f, freqEnd: f * 1.28, attack: 0.25, hold: 0.15, pan, vibRate: 0.8, vibDepth: 25 });
      engine._tone({ bus: 'env', delay: 1.25, dur: 1.1, gain: 0.03, type: 'triangle', freq: f * 1.28, freqEnd: f, attack: 0.2, hold: 0.15, pan, vibRate: 0.8, vibDepth: 25 });
    });
    r.every(5500, 11000, () => {
      // Car pass-by.
      const pan = Math.random() * 1.6 - 0.8;
      engine._noiseBurst({ bus: 'env', dur: 2.2, gain: 0.075, type: 'bandpass', freq: 280, freqEnd: 170, q: 0.6, attack: 0.9, pan });
    });
    r.every(9000, 18000, () => {
      // Distant horn.
      const pan = Math.random() * 1.4 - 0.7;
      const f = 310 + Math.random() * 60;
      engine._tone({ bus: 'env', dur: 0.32, gain: 0.035, type: 'square', freq: f, attack: 0.02, hold: 0.12, pan });
      engine._tone({ bus: 'env', dur: 0.32, gain: 0.028, type: 'square', freq: f * 1.26, attack: 0.02, hold: 0.12, pan });
    });
    return r;
  },
  forest(engine) {
    const r = new AmbientRig(engine);
    r.loop({ type: 'bandpass', freq: 760, q: 0.45, gain: 0.085, lfoRate: 0.13, lfoDepth: 0.045, freqLfoRate: 0.07, freqLfoDepth: 240 });
    r.loop({ brown: true, type: 'lowpass', freq: 220, q: 0.5, gain: 0.2 });
    r.drone(92, 0.015, 'sine', 'ambient', 0, 0.09, 0.01);
    r.every(1600, 4200, () => chirp(engine, { pan: Math.random() * 1.6 - 0.8, base: 2000 + Math.random() * 1300, gain: 0.06 + Math.random() * 0.04, notes: 2 + Math.floor(Math.random() * 4) }));
    r.every(7000, 14000, () => {
      // Woodpecker.
      const pan = Math.random() * 1.2 - 0.6;
      for (let i = 0; i < 6; i++) engine._tone({ bus: 'env', delay: i * 0.075, dur: 0.025, gain: 0.06, type: 'triangle', freq: 1250, freqEnd: 780, pan });
    });
    r.every(9000, 17000, () => {
      // Rustling leaves.
      engine._noiseBurst({ bus: 'env', dur: 1.8, gain: 0.055, type: 'highpass', freq: 1600, freqEnd: 2600, q: 0.5, attack: 0.7, pan: Math.random() * 1.4 - 0.7 });
    });
    return r;
  },
  beach(engine) {
    const r = new AmbientRig(engine);
    r.loop({ type: 'lowpass', freq: 520, q: 0.45, gain: 0.21, lfoRate: 0.115, lfoDepth: 0.13, freqLfoRate: 0.115, freqLfoDepth: 260 });
    r.loop({ type: 'highpass', freq: 2600, q: 0.4, gain: 0.026, lfoRate: 0.23, lfoDepth: 0.022 });
    r.loop({ brown: true, type: 'lowpass', freq: 180, q: 0.5, gain: 0.18, lfoRate: 0.115, lfoDepth: 0.1 });
    r.every(2600, 6200, () => seagullCry(engine, Math.random() * 1.7 - 0.85));
    r.every(5000, 9500, () => {
      // Wave wash-out.
      engine._noiseBurst({ bus: 'env', dur: 2.8, gain: 0.075, type: 'highpass', freq: 2200, freqEnd: 900, q: 0.4, attack: 0.7, pan: Math.random() * 1.2 - 0.6 });
    });
    return r;
  },
  factory(engine) {
    const r = new AmbientRig(engine);
    r.drone(50, 0.085, 'sawtooth', 'ambient', 0, 0.35, 0.018);
    r.drone(100, 0.05, 'triangle', 'ambient', 8);
    r.drone(150, 0.022, 'sine', 'ambient', -5, 0.7, 0.008);
    r.loop({ type: 'bandpass', freq: 420, q: 0.6, gain: 0.06, lfoRate: 0.25, lfoDepth: 0.025 });
    r.loop({ brown: true, type: 'lowpass', freq: 150, q: 0.5, gain: 0.26 });
    r.every(1900, 3200, () => {
      // Hydraulic press / metal clank.
      const pan = Math.random() * 1.6 - 0.8;
      engine._tone({ bus: 'env', dur: 0.16, gain: 0.16, type: 'sine', freq: 82, freqEnd: 46, pan });
      engine._noiseBurst({ bus: 'env', dur: 0.1, gain: 0.13, type: 'bandpass', freq: 1700 + Math.random() * 900, q: 2.4, pan });
      engine._tone({ bus: 'env', delay: 0.02, dur: 0.35, gain: 0.045, type: 'triangle', freq: 420 + Math.random() * 200, freqEnd: 380, pan });
    });
    r.every(6500, 12000, () => {
      // Steam hiss.
      engine._noiseBurst({ bus: 'env', dur: 1.2, gain: 0.09, type: 'highpass', freq: 3000, freqEnd: 4200, q: 0.5, attack: 0.08, pan: Math.random() * 1.4 - 0.7 });
    });
    r.every(4500, 8000, () => {
      // Conveyor rattle.
      const pan = Math.random() * 1.2 - 0.6;
      for (let i = 0; i < 5; i++) engine._noiseBurst({ bus: 'env', delay: i * 0.11, dur: 0.04, gain: 0.07, type: 'bandpass', freq: 1250, q: 1.6, pan });
    });
    return r;
  },
  desert(engine) {
    const r = new AmbientRig(engine);
    r.loop({ type: 'bandpass', freq: 420, q: 0.55, gain: 0.12, lfoRate: 0.09, lfoDepth: 0.075, freqLfoRate: 0.16, freqLfoDepth: 210 });
    r.loop({ brown: true, type: 'lowpass', freq: 190, q: 0.5, gain: 0.2 });
    r.loop({ type: 'highpass', freq: 2600, q: 0.4, gain: 0.02, lfoRate: 0.31, lfoDepth: 0.016 });
    r.drone(64, 0.018, 'sine', 'ambient', 0, 0.06, 0.012);
    r.every(7500, 14000, () => {
      // Lone hawk cry.
      const pan = Math.random() * 1.4 - 0.7;
      const f = 1900 + Math.random() * 300;
      engine._tone({ bus: 'env', dur: 0.55, gain: 0.055, type: 'sawtooth', freq: f, freqEnd: f * 0.64, attack: 0.05, hold: 0.05, pan, vibRate: 22, vibDepth: 60 });
    });
    r.every(5000, 9500, () => {
      // Sand gust.
      engine._noiseBurst({ bus: 'env', dur: 2.4, gain: 0.095, type: 'bandpass', freq: 760, freqEnd: 1350, q: 0.8, attack: 1.0, pan: Math.random() * 1.4 - 0.7 });
    });
    return r;
  },
  park(engine) {
    const r = new AmbientRig(engine);
    r.loop({ type: 'bandpass', freq: 700, q: 0.45, gain: 0.065, lfoRate: 0.12, lfoDepth: 0.035 });
    r.loop({ brown: true, type: 'lowpass', freq: 200, q: 0.5, gain: 0.15 });
    r.loop({ type: 'bandpass', freq: 2400, q: 0.8, gain: 0.038, lfoRate: 0.4, lfoDepth: 0.014 });
    r.every(1700, 4300, () => chirp(engine, { pan: Math.random() * 1.7 - 0.85, base: 2200 + Math.random() * 1400, gain: 0.07, notes: 2 + Math.floor(Math.random() * 3) }));
    r.every(5000, 9000, () => {
      // Fountain splash.
      engine._noiseBurst({ bus: 'env', dur: 0.7, gain: 0.05, type: 'bandpass', freq: 3100, freqEnd: 2200, q: 0.6, attack: 0.12, pan: 0.1 });
    });
    r.every(9000, 16000, () => {
      // Distant dog bark.
      const pan = Math.random() * 1.4 - 0.7;
      for (let i = 0; i < 2; i++) {
        engine._tone({ bus: 'env', delay: i * 0.25, dur: 0.07, gain: 0.065, type: 'sawtooth', freq: 310, freqEnd: 180, attack: 0.01, pan });
      }
    });
    return r;
  },
  hospital(engine) {
    const r = new AmbientRig(engine);
    r.drone(43, 0.085, 'sine', 'ambient', 0, 0.13, 0.025);
    r.drone(46, 0.05, 'triangle', 'ambient', 7, 0.09, 0.02);
    r.drone(120, 0.012, 'sawtooth', 'ambient', 3, 0.5, 0.004);
    r.loop({ brown: true, type: 'lowpass', freq: 190, q: 0.5, gain: 0.22, lfoRate: 0.08, lfoDepth: 0.06 });
    r.loop({ type: 'bandpass', freq: 900, q: 0.7, gain: 0.018, lfoRate: 0.21, lfoDepth: 0.012 });
    r.every(1100, 2600, () => drip(engine, Math.random() * 1.6 - 0.8, 0.9 + Math.random() * 0.5));
    r.every(8500, 17000, () => moan(engine, Math.random() * 1.4 - 0.7));
    r.every(6000, 12000, () => {
      // Metal gurney creak.
      const pan = Math.random() * 1.5 - 0.75;
      engine._tone({ bus: 'env', dur: 0.4, gain: 0.04, type: 'sawtooth', freq: 240 + Math.random() * 90, freqEnd: 190, attack: 0.12, pan, vibRate: 13, vibDepth: 20 });
    });
    r.every(4500, 9000, () => {
      // Flickering fluorescent buzz.
      const pan = Math.random() * 1.4 - 0.7;
      engine._noiseBurst({ bus: 'env', dur: 0.14, gain: 0.045, type: 'highpass', freq: 4200, q: 0.6, pan });
      engine._tone({ bus: 'env', dur: 0.12, gain: 0.018, type: 'square', freq: 120, pan });
    });
    return r;
  },
  cemetery(engine) {
    const r = new AmbientRig(engine);
    r.loop({ type: 'bandpass', freq: 340, q: 3.2, gain: 0.12, lfoRate: 0.085, lfoDepth: 0.085, freqLfoRate: 0.12, freqLfoDepth: 220 });
    r.loop({ brown: true, type: 'lowpass', freq: 170, q: 0.5, gain: 0.26, lfoRate: 0.07, lfoDepth: 0.08 });
    r.drone(37, 0.11, 'sine', 'ambient', 0, 0.1, 0.035);
    r.drone(55.5, 0.04, 'triangle', 'ambient', 5, 0.13, 0.02);
    r.every(6000, 12000, () => ghostWhisper(engine, Math.random() * 1.7 - 0.85));
    r.every(9500, 18000, () => distantBell(engine, Math.random() * 1.4 - 0.7));
    r.every(10000, 18000, () => owl(engine, Math.random() * 1.4 - 0.7));
    r.every(7000, 13000, () => {
      // Chain rattle.
      const pan = Math.random() * 1.4 - 0.7;
      for (let i = 0; i < 4; i++) engine._noiseBurst({ bus: 'env', delay: i * 0.06, dur: 0.035, gain: 0.035, type: 'bandpass', freq: 2700 + Math.random() * 800, q: 3.2, pan });
    });
    return r;
  },
  aihall(engine) {
    const r = new AmbientRig(engine);
    r.drone(60, 0.045, 'sine', 'ambient', 0, 0.25, 0.012);
    r.drone(180, 0.014, 'triangle', 'ambient', 5, 0.18, 0.006);
    r.drone(220, 0.016, 'sine', 'ambient', -9, 0.07, 0.011);
    r.loop({ type: 'bandpass', freq: 520, q: 0.5, gain: 0.03, lfoRate: 0.17, lfoDepth: 0.015 });
    r.loop({ brown: true, type: 'lowpass', freq: 150, q: 0.5, gain: 0.2 });
    r.every(1700, 4200, () => {
      const pan = Math.random() * 1.6 - 0.8;
      const f = 660 + Math.floor(Math.random() * 6) * 220;
      engine._tone({ bus: 'env', dur: 0.07, gain: 0.055, type: 'square', freq: f, freqEnd: f * 1.25, pan });
      engine._tone({ bus: 'env', delay: 0.08, dur: 0.08, gain: 0.045, type: 'sine', freq: f * 1.5, pan });
    });
    r.every(4800, 9000, () => {
      // Servo sweep.
      const pan = Math.random() * 1.5 - 0.75;
      engine._tone({ bus: 'env', dur: 0.7, gain: 0.045, type: 'sawtooth', freq: 190, freqEnd: 430, attack: 0.1, pan, vibRate: 28, vibDepth: 14 });
      engine._noiseBurst({ bus: 'env', dur: 0.65, gain: 0.035, type: 'bandpass', freq: 1800, freqEnd: 2600, q: 1.4, attack: 0.08, pan });
    });
    r.every(6500, 12000, () => {
      // Scanning pulse.
      engine._tone({ bus: 'env', dur: 0.9, gain: 0.035, type: 'sine', freq: 330, freqEnd: 660, attack: 0.25, pan: Math.random() - 0.5 });
    });
    return r;
  },
  exchange(engine) {
    const r = new AmbientRig(engine);
    r.loop({ brown: true, type: 'lowpass', freq: 300, q: 0.5, gain: 0.26 });
    r.loop({ type: 'bandpass', freq: 560, q: 0.5, gain: 0.075, lfoRate: 0.23, lfoDepth: 0.035 });
    r.loop({ type: 'bandpass', freq: 1400, q: 0.6, gain: 0.022, lfoRate: 0.4, lfoDepth: 0.015 });
    r.drone(58, 0.04, 'sine', 'ambient', 0, 0.4, 0.01);
    r.every(900, 2300, () => {
      // Ticker blips.
      const pan = Math.random() * 1.6 - 0.8;
      const f = [880, 1040, 1320, 1560, 1760][Math.floor(Math.random() * 5)];
      engine._tone({ bus: 'env', dur: 0.045, gain: 0.035, type: 'square', freq: f, pan });
    });
    r.every(1400, 3200, () => {
      // Rapid keyboard / mouse clicks.
      const pan = Math.random() * 1.6 - 0.8;
      const n = 2 + Math.floor(Math.random() * 5);
      for (let i = 0; i < n; i++) engine._noiseBurst({ bus: 'env', delay: i * 0.065, dur: 0.02, gain: 0.05, type: 'bandpass', freq: 2500 + Math.random() * 900, q: 2.0, pan });
    });
    r.every(6000, 11000, () => {
      // Desk phone chime.
      const pan = Math.random() * 1.5 - 0.75;
      const f = 660 + Math.random() * 180;
      engine._tone({ bus: 'env', dur: 0.16, gain: 0.045, type: 'sine', freq: f, attack: 0.01, pan });
      engine._tone({ bus: 'env', delay: 0.18, dur: 0.16, gain: 0.045, type: 'sine', freq: f * 1.25, attack: 0.01, pan });
    });
    r.every(7000, 13000, () => {
      // Crowd cheer swell.
      engine._noiseBurst({ bus: 'env', dur: 1.9, gain: 0.055, type: 'bandpass', freq: 820, freqEnd: 1100, q: 0.7, attack: 0.5, pan: Math.random() * 1.2 - 0.6 });
    });
    return r;
  },
};
