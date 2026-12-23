// Core game data: teams, characters, maps, weapons and room configuration.

export const TEAMS = {
  alpha: { id: 'alpha', color: '#ff8a3a', rgb: '255,138,58', nameKey: 'teamAlpha', short: 'A' },
  bravo: { id: 'bravo', color: '#43a9ff', rgb: '67,169,255', nameKey: 'teamBravo', short: 'B' },
};

export const MAX_HP = 200; // Combatant health; the HUD shows it as 100.
export const SCORE_LIMIT = 60;
export const MATCH_TIME = 600; // seconds
export const RESPAWN_TIME = 4;
export const SPAWN_PROTECT_TIME = 3; // seconds of invulnerability after respawning
export const START_MONEY = 5000;
export const MAX_MONEY = 16000;
export const BUY_TIME = 18; // seconds after each spawn

export const CHARACTERS = [
  { id: 'guava', name: 'GuavaGuy', team: 'alpha', height: 1.86, bulk: 1.08 },
  { id: 'opthomas', name: 'Opthomas Prime', team: 'alpha', height: 1.9, bulk: 0.96 },
  { id: 'penguz', name: 'Penguz', team: 'alpha', height: 1.38, bulk: 1.12 },
  { id: 'pumpman', name: 'Pumpman', team: 'alpha', height: 1.84, bulk: 0.94 },
  { id: 'woozy', name: 'Woozy', team: 'alpha', height: 1.84, bulk: 0.94 },
  { id: 'bojack', name: 'Bojack Horseman', team: 'bravo', height: 1.92, bulk: 0.95 },
  { id: 'drallio', name: 'Drallio', team: 'bravo', height: 1.88, bulk: 1.02 },
  { id: 'cri', name: '10000xCri', team: 'bravo', height: 1.46, bulk: 1.12 },
  { id: 'citizen', name: 'The Citizen', team: 'bravo', height: 1.76, bulk: 0.9 },
  { id: 'jewysol', name: 'jewysol', team: 'bravo', height: 1.52, bulk: 1.14 },
];

export const CHAR_BY_ID = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));

export const MAPS = [
  {
    id: 'city', nameKey: 'mapCity', descKey: 'mapCityDesc', size: 104, ground: 'asphalt',
    sky: 'dusk', sun: 0xffc48f, sunIntensity: 2.9, hemi: 0xb8cbe8, groundColor: 0x6e747d,
    fog: 0x9ba4b3, fogNear: 40, fogFar: 170, ambient: 'city', accent: 0xff8a3a,
  },
  {
    id: 'forest', nameKey: 'mapForest', descKey: 'mapForestDesc', size: 110, ground: 'grass',
    sky: 'day', sun: 0xfff0cf, sunIntensity: 2.7, hemi: 0x9fc7e8, groundColor: 0x3e5a35,
    fog: 0x9bb49b, fogNear: 28, fogFar: 125, ambient: 'forest', accent: 0x93c46b,
  },
  {
    id: 'beach', nameKey: 'mapBeach', descKey: 'mapBeachDesc', size: 112, ground: 'sand',
    sky: 'day', sun: 0xfff3dc, sunIntensity: 3.0, hemi: 0xa7d8f0, groundColor: 0xcbb58a,
    fog: 0xb7d8e6, fogNear: 55, fogFar: 190, ambient: 'beach', accent: 0x2fb7d1,
  },
  {
    id: 'factory', nameKey: 'mapFactory', descKey: 'mapFactoryDesc', size: 100, ground: 'factory',
    sky: 'indoor', sun: 0xffd2a0, sunIntensity: 1.15, hemi: 0x8c9bb0, groundColor: 0x4a4f55,
    fog: 0x3c4047, fogNear: 18, fogFar: 95, ambient: 'factory', accent: 0xffa23a,
  },
  {
    id: 'desert', nameKey: 'mapDesert', descKey: 'mapDesertDesc', size: 116, ground: 'desert',
    sky: 'day', sun: 0xfff0cf, sunIntensity: 3.2, hemi: 0xbfd4e8, groundColor: 0xb48a58,
    fog: 0xd8c09a, fogNear: 48, fogFar: 175, ambient: 'desert', accent: 0xd9a25c,
  },
  {
    id: 'park', nameKey: 'mapPark', descKey: 'mapParkDesc', size: 104, ground: 'park',
    sky: 'day', sun: 0xffedc4, sunIntensity: 2.5, hemi: 0xa4c9e8, groundColor: 0x4a6b3b,
    fog: 0xa9c2ac, fogNear: 40, fogFar: 150, ambient: 'park', accent: 0x73b15b,
  },
  {
    id: 'hospital', nameKey: 'mapHospital', descKey: 'mapHospitalDesc', size: 92, ground: 'hospital',
    sky: 'indoor', sun: 0xb8d8d2, sunIntensity: 0.7, hemi: 0x5d807d, groundColor: 0x3c4a4a,
    fog: 0x1d2a2b, fogNear: 12, fogFar: 68, ambient: 'hospital', accent: 0xff5a4a,
  },
  {
    id: 'cemetery', nameKey: 'mapCemetery', descKey: 'mapCemeteryDesc', size: 106, ground: 'cemetery',
    sky: 'night', sun: 0x9fb6e8, sunIntensity: 1.1, hemi: 0x33456e, groundColor: 0x222b2b,
    fog: 0x131b29, fogNear: 12, fogFar: 82, ambient: 'cemetery', accent: 0x7d9ce0,
  },
  {
    id: 'aihall', nameKey: 'mapAiHall', descKey: 'mapAiHallDesc', size: 98, ground: 'aihall',
    sky: 'indoor', sun: 0xbfd8ff, sunIntensity: 0.9, hemi: 0x53688f, groundColor: 0x242b38,
    fog: 0x111726, fogNear: 18, fogFar: 100, ambient: 'aihall', accent: 0x5ad8ff,
  },
  {
    id: 'exchange', nameKey: 'mapExchange', descKey: 'mapExchangeDesc', size: 96, ground: 'exchange',
    sky: 'indoor', sun: 0xffe0b8, sunIntensity: 1.0, hemi: 0x8a8fa6, groundColor: 0x34353d,
    fog: 0x24242b, fogNear: 20, fogFar: 105, ambient: 'exchange', accent: 0x36d68a,
  },
];

export const MAP_BY_ID = Object.fromEntries(MAPS.map((m) => [m.id, m]));

export const ROOMS = MAPS.map((m, i) => ({ id: `room-${i + 1}`, number: i + 1, mapId: m.id }));

// Weapon catalogue. Angles are radians, times in seconds.
export const WEAPONS = {
  knife: {
    id: 'knife', nameKey: 'weaponKnife', category: 'melee', slot: 'melee', price: 0, team: null,
    damage: 55, rpm: 110, auto: false, melee: true, mag: Infinity, reserve: 0, reloadTime: 0,
    spread: 0.008, moveSpread: 0.006, recoil: { pitch: 0.004, yaw: 0.002 }, range: 2.1,
    armorPen: 0.85, headMult: 1.6, killReward: 1500, drawTime: 0.35, sound: 'knife', tracer: false,
  },
  glock: {
    id: 'glock', nameKey: 'weaponGlock', category: 'pistol', slot: 'secondary', price: 200, team: 'alpha',
    damage: 26, rpm: 400, auto: false, mag: 20, reserve: 120, reloadTime: 2.2,
    spread: 0.011, moveSpread: 0.035, recoil: { pitch: 0.014, yaw: 0.006 }, range: 45,
    falloff: 0.62, armorPen: 0.47, headMult: 3.2, killReward: 300, drawTime: 0.55, sound: 'pistol', tracer: true,
  },
  usp: {
    id: 'usp', nameKey: 'weaponUsp', category: 'pistol', slot: 'secondary', price: 200, team: 'bravo',
    damage: 30, rpm: 352, auto: false, mag: 12, reserve: 24, reloadTime: 2.2,
    spread: 0.008, moveSpread: 0.03, recoil: { pitch: 0.012, yaw: 0.004 }, range: 50,
    falloff: 0.68, armorPen: 0.505, headMult: 3.4, killReward: 300, drawTime: 0.55, sound: 'usp', tracer: true,
  },
  deagle: {
    id: 'deagle', nameKey: 'weaponDeagle', category: 'pistol', slot: 'secondary', price: 700, team: null,
    damage: 55, rpm: 267, auto: false, mag: 7, reserve: 35, reloadTime: 2.25,
    spread: 0.012, moveSpread: 0.075, recoil: { pitch: 0.05, yaw: 0.016 }, range: 70,
    falloff: 0.8, armorPen: 0.932, headMult: 3.6, killReward: 300, drawTime: 0.65, sound: 'deagle', tracer: true,
  },
  mp9: {
    id: 'mp9', nameKey: 'weaponMp9', category: 'smg', slot: 'primary', price: 1250, team: null,
    damage: 24, rpm: 857, auto: true, mag: 30, reserve: 120, reloadTime: 2.1,
    spread: 0.011, moveSpread: 0.022, recoil: { pitch: 0.009, yaw: 0.007 }, range: 50,
    falloff: 0.66, armorPen: 0.605, headMult: 3.4, killReward: 600, drawTime: 0.5, sound: 'smg', tracer: true,
  },
  nova: {
    id: 'nova', nameKey: 'weaponNova', category: 'smg', slot: 'primary', price: 1050, team: null,
    damage: 20, pellets: 8, rpm: 72, auto: false, mag: 8, reserve: 32, reloadTime: 3.4, shellReload: true,
    spread: 0.052, moveSpread: 0.02, recoil: { pitch: 0.055, yaw: 0.02 }, range: 20,
    falloff: 0.18, armorPen: 0.55, headMult: 2.0, killReward: 900, drawTime: 0.6, sound: 'shotgun', tracer: false,
    pumpTime: 0.78,
  },
  ak47: {
    id: 'ak47', nameKey: 'weaponAk47', category: 'rifle', slot: 'primary', price: 2700, team: 'alpha',
    damage: 34, rpm: 600, auto: true, mag: 30, reserve: 90, reloadTime: 2.45,
    spread: 0.0045, moveSpread: 0.075, recoil: { pitch: 0.016, yaw: 0.008 }, range: 95,
    falloff: 0.8, armorPen: 0.775, headMult: 3.8, killReward: 300, drawTime: 0.7, sound: 'ak', tracer: true,
  },
  m4a4: {
    id: 'm4a4', nameKey: 'weaponM4a4', category: 'rifle', slot: 'primary', price: 3100, team: 'bravo',
    damage: 30, rpm: 666, auto: true, mag: 30, reserve: 90, reloadTime: 3.05,
    spread: 0.004, moveSpread: 0.07, recoil: { pitch: 0.012, yaw: 0.006 }, range: 95,
    falloff: 0.82, armorPen: 0.7, headMult: 3.6, killReward: 300, drawTime: 0.7, sound: 'm4', tracer: true,
  },
  ssg08: {
    id: 'ssg08', nameKey: 'weaponSsg08', category: 'rifle', slot: 'primary', price: 1700, team: null,
    damage: 78, rpm: 48, auto: false, bolt: true, mag: 10, reserve: 90, reloadTime: 3.6,
    spread: 0.002, unscopedSpread: 0.07, moveSpread: 0.11, recoil: { pitch: 0.05, yaw: 0.012 }, range: 130,
    falloff: 0.95, armorPen: 0.85, headMult: 3.6, killReward: 300, drawTime: 0.85, sound: 'ssg',
    tracer: true, scope: [2.6, 5.2], scopeMoveSpread: 0.045,
  },
  awp: {
    id: 'awp', nameKey: 'weaponAwp', category: 'rifle', slot: 'primary', price: 4750, team: null,
    damage: 108, rpm: 41, auto: false, bolt: true, mag: 5, reserve: 30, reloadTime: 3.7,
    spread: 0.001, unscopedSpread: 0.085, moveSpread: 0.13, recoil: { pitch: 0.065, yaw: 0.016 }, range: 160,
    falloff: 0.98, armorPen: 0.95, headMult: 3.8, killReward: 100, drawTime: 1.0, sound: 'awp',
    tracer: true, scope: [4.4], scopeMoveSpread: 0.055,
  },
  m249: {
    id: 'm249', nameKey: 'weaponM249', category: 'rifle', slot: 'primary', price: 5200, team: null,
    damage: 30, rpm: 750, auto: true, mag: 100, reserve: 200, reloadTime: 5.2,
    spread: 0.011, moveSpread: 0.1, recoil: { pitch: 0.012, yaw: 0.009 }, range: 95,
    falloff: 0.8, armorPen: 0.8, headMult: 3.6, killReward: 300, drawTime: 1.1, sound: 'lmg', tracer: true,
  },
  hegrenade: {
    id: 'hegrenade', nameKey: 'weaponHeGrenade', category: 'grenade', slot: 'grenade', price: 300, team: null,
    damage: 98, radius: 8.5, fuse: 1.6, throwSpeed: 19, mag: 1, reserve: 0, reloadTime: 0,
    spread: 0, recoil: { pitch: 0, yaw: 0 }, range: 0, armorPen: 0.6, headMult: 1, killReward: 300,
    drawTime: 0.5, sound: 'grenade', tracer: false,
  },
  flashbang: {
    id: 'flashbang', nameKey: 'weaponFlashbang', category: 'grenade', slot: 'grenade', price: 200, team: null,
    damage: 0, flashRadius: 11, flashDuration: 4.2, fuse: 1.6, throwSpeed: 19, mag: 1, reserve: 0, reloadTime: 0,
    spread: 0, recoil: { pitch: 0, yaw: 0 }, range: 0, armorPen: 0.5, headMult: 1, killReward: 300,
    drawTime: 0.5, sound: 'grenade', tracer: false,
  },
};

export const BUY_GROUPS = [
  { key: 'buyPistols', items: ['glock', 'usp', 'deagle'] },
  { key: 'buySupport', items: ['mp9', 'nova'] },
  { key: 'buyRifles', items: ['ak47', 'm4a4', 'ssg08', 'awp', 'm249'] },
  // Armor and throwables share one buy category.
  { key: 'buyArmorGrenades', items: ['vest', 'helmet', 'hegrenade', 'flashbang'] },
];

export const ARMOR_PRICES = { vest: 650, helmet: 1000 };

export const DEFAULT_SETTINGS = {
  language: 'en',
  masterVolume: 0.8,
  sfxVolume: 0.85,
  ambientVolume: 0.65,
  ambientEnabled: true,
  envEnabled: true,
  uiEnabled: true,
  sensitivity: 1.0,
  fov: 82,
  quality: 'high',
  screenShake: true,
};

export const STORAGE_KEYS = {
  settings: 'kos.settings.v1',
  character: 'kos.character.v1',
  name: 'kos.playername.v1',
  stats: 'kos.stats.v1',
};
