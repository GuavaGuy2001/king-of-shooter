// Small shared helpers.

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function randRange(min, max) {
  return min + Math.random() * (max - min);
}

export function randInt(min, max) {
  return Math.floor(randRange(min, max + 1));
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function angleDamp(current, target, lambda, dt) {
  return current + angleDelta(current, target) * (1 - Math.exp(-lambda * dt));
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function makeId(prefix = 'id') {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage may be disabled; ignore */
  }
}

export function storageAvailable() {
  try {
    const k = '__kos_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

// Crisp inline icons. Character names never change, so these icons make
// humans and bots easy to tell apart next to every nameplate.
export function icon(name, cls = '') {
  const common = `class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true"`;
  switch (name) {
    case 'human':
      return `<svg ${common} fill="currentColor"><circle cx="12" cy="7.2" r="3.7"/><path d="M4.2 21c0-4.3 3.3-7.2 7.8-7.2s7.8 2.9 7.8 7.2H4.2z"/></svg>`;
    case 'bot':
      return `<svg ${common} fill="currentColor"><path d="M11 2h2v3h-2z"/><rect x="4" y="6" width="16" height="13" rx="3.2"/><rect x="1.6" y="10" width="2.4" height="5" rx="1.1"/><rect x="20" y="10" width="2.4" height="5" rx="1.1"/><circle cx="9.2" cy="11.6" r="1.7" fill="#101216"/><circle cx="14.8" cy="11.6" r="1.7" fill="#101216"/><rect x="8.4" y="15.3" width="7.2" height="1.7" rx=".8" fill="#101216"/></svg>`;
    case 'skull':
      return `<svg ${common} fill="currentColor"><path d="M12 2.2c-4.7 0-8 3.2-8 7.6 0 2.5 1.1 4.4 2.7 5.6v2.4c0 1.2.8 2 2 2h.8v1.8h2.3v-1.8h.4v1.8h2.3v-1.8h.8c1.2 0 2-.8 2-2v-2.4c1.6-1.2 2.7-3.1 2.7-5.6 0-4.4-3.3-7.6-8-7.6zm-3 8.4a1.9 2 0 1 1 0-4 1.9 2 0 0 1 0 4zm6 0a1.9 2 0 1 1 0-4 1.9 2 0 0 1 0 4zm-3 1.5l1.2 2.6h-2.4l1.2-2.6z"/></svg>`;
    case 'buy':
      return `<svg ${common} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h2.5l2.2 10.2h10.6L20.5 8H6"/><circle cx="9" cy="20" r="1.2" fill="currentColor"/><circle cx="17" cy="20" r="1.2" fill="currentColor"/></svg>`;
    case 'sound':
      return `<svg ${common} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 9c1.2 1.6 1.2 4.4 0 6M19 6.5c2.4 3 2.4 8 0 11"/></svg>`;
    case 'lock':
      return `<svg ${common} fill="currentColor"><path d="M7 10V7a5 5 0 0 1 10 0v3h1.5v11h-13V10H7zm2.2 0h5.6V7a2.8 2.8 0 0 0-5.6 0v3z"/></svg>`;
    case 'check':
      return `<svg ${common} fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>`;
    case 'arrow':
      return `<svg ${common} fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
    case 'back':
      return `<svg ${common} fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>`;
    case 'gear':
      return `<svg ${common} fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`;
    case 'play':
      return `<svg ${common} fill="currentColor"><path d="M7 4.5v15l12.5-7.5L7 4.5z"/></svg>`;
    case 'room':
      return `<svg ${common} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 21V9l8-6 8 6v12"/><path d="M9 21v-7h6v7" fill="currentColor" stroke="none"/></svg>`;
    case 'star':
      return `<svg ${common} fill="currentColor"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9L12 2.5z"/></svg>`;
    case 'mouse':
      return `<svg ${common} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="6"/><path d="M12 2.5v7M6 10h12"/></svg>`;
    default:
      return '';
  }
}

export const TEAM_LABEL = { alpha: 'Alpha', bravo: 'Bravo' };
