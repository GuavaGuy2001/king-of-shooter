// World-building utilities: scene environment, procedural ground textures,
// collision ray casts and A* navigation grid shared by all ten locations.

import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mulberry32 } from './utils.js';

// ---------------------------------------------------------------------------
// Cached procedural textures for natural props (bark, needles, grass, fronds)
// ---------------------------------------------------------------------------
let _natureTex = null;
function natureTex() {
  if (_natureTex) return _natureTex;
  const mk = (w, h, draw, repeat = [1, 1]) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    t.anisotropy = 4;
    return t;
  };
  const bark = mk(128, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, '#3a2b1f'); grd.addColorStop(0.45, '#56402c'); grd.addColorStop(1, '#34261b');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) {
      const x = Math.random() * w;
      g.strokeStyle = Math.random() < 0.55
        ? `rgba(${20 + Math.random() * 25},${14 + Math.random() * 16},${8 + Math.random() * 10},${0.25 + Math.random() * 0.4})`
        : `rgba(${120 + Math.random() * 50},${96 + Math.random() * 36},${70 + Math.random() * 24},${0.12 + Math.random() * 0.22})`;
      g.lineWidth = 1 + Math.random() * 3.2;
      g.beginPath();
      let y = -10, px = x;
      g.moveTo(px, y);
      while (y < h + 10) {
        y += 14 + Math.random() * 20;
        px += (Math.random() - 0.5) * 9;
        g.lineTo(px, y);
      }
      g.stroke();
    }
    // Knots and short horizontal cracks.
    for (let i = 0; i < 8; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      g.strokeStyle = 'rgba(18,12,8,0.55)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(x, y, 5 + Math.random() * 6, 2 + Math.random() * 3, Math.random(), 0, Math.PI * 2); g.stroke();
    }
  }, [2, 3]);
  const pineBark = mk(128, 256, (g, w, h) => {
    g.fillStyle = '#54392a'; g.fillRect(0, 0, w, h);
    // Flaky vertical plates.
    for (let y = -8; y < h; y += 26) {
      for (let x = -8; x < w; x += 24) {
        const ox = ((y / 26) % 2) * 12;
        g.fillStyle = `rgba(${48 + Math.random() * 34},${30 + Math.random() * 22},${20 + Math.random() * 14},0.9)`;
        g.beginPath();
        g.roundRect(x + ox + 1, y + 1, 19, 22, 4);
        g.fill();
        g.strokeStyle = 'rgba(18,11,7,0.6)'; g.lineWidth = 1.5; g.stroke();
      }
    }
  }, [2, 3]);
  const foliage = mk(128, 128, (g, w, h) => {
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      const dark = Math.random() < 0.5;
      g.fillStyle = dark ? `rgba(24,44,22,${0.12 + Math.random() * 0.28})` : `rgba(190,220,150,${0.08 + Math.random() * 0.22})`;
      g.beginPath();
      g.ellipse(x, y, 2 + Math.random() * 5, 1 + Math.random() * 3, Math.random() * 3, 0, Math.PI * 2);
      g.fill();
    }
  }, [2, 2]);
  const grass = mk(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const x = 14 + Math.random() * (w - 28);
      const len = 46 + Math.random() * 74;
      const bend = (Math.random() - 0.5) * 46;
      g.strokeStyle = `rgba(${58 + Math.random() * 44},${96 + Math.random() * 56},${40 + Math.random() * 34},${0.75 + Math.random() * 0.25})`;
      g.lineWidth = 1.6 + Math.random() * 2.6;
      g.beginPath();
      g.moveTo(x, h);
      g.quadraticCurveTo(x + bend * 0.3, h - len * 0.55, x + bend, h - len);
      g.stroke();
    }
  });
  const fern = mk(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let f = 0; f < 7; f++) {
      const a = -Math.PI / 2 + (f - 3) * 0.34;
      const len = 62 + Math.random() * 40;
      const x0 = 64, y0 = h - 4;
      const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
      g.strokeStyle = 'rgba(42,72,36,0.92)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      for (let i = 0.2; i < 1; i += 0.13) {
        const px = x0 + (x1 - x0) * i, py = y0 + (y1 - y0) * i;
        const ll = 13 * (1 - i * 0.55);
        for (const s of [-1, 1]) {
          g.strokeStyle = `rgba(${52 + Math.random() * 30},${96 + Math.random() * 44},${40 + Math.random() * 24},0.9)`; g.lineWidth = 2.4;
          g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a + s * 1.15) * ll, py + Math.sin(a + s * 1.15) * ll); g.stroke();
        }
      }
    }
  });
  const frond = mk(128, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    // Central rachis.
    g.strokeStyle = '#4e6a34'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 8); g.stroke();
    // Leaflets fan out and sweep toward the tip.
    for (let i = 0; i < 34; i++) {
      const t = i / 34;
      const y = h - 14 - t * (h - 26);
      const len = (1 - Math.pow(t, 2.2) * 0.86) * (w * 0.48);
      for (const s of [-1, 1]) {
        const grad = g.createLinearGradient(w / 2, y, w / 2 + s * len, y - 18);
        const c1 = 46 + Math.floor(Math.random() * 36), c2 = 96 + Math.floor(Math.random() * 54);
        grad.addColorStop(0, `rgb(${c1},${c2},${46})`);
        grad.addColorStop(1, `rgb(${c1 + 26},${c2 + 26},${58})`);
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(w / 2, y + 4);
        g.quadraticCurveTo(w / 2 + s * len * 0.55, y - 12, w / 2 + s * len, y - 30);
        g.quadraticCurveTo(w / 2 + s * len * 0.5, y + 4, w / 2, y + 8);
        g.fill();
      }
    }
  });
  _natureTex = { bark, pineBark, foliage, grass, fern, frond };
  return _natureTex;
}

const _natureMatCache = new Map();
export function natureMat(kind, color = 0xffffff, extra = '') {
  const key = `${kind}-${color}-${extra}`;
  if (_natureMatCache.has(key)) return _natureMatCache.get(key);
  const nt = natureTex();
  let mat;
  if (kind === 'bark') mat = new THREE.MeshStandardMaterial({ color, map: nt.bark, roughness: 0.96, metalness: 0 });
  else if (kind === 'pineBark') mat = new THREE.MeshStandardMaterial({ color, map: nt.pineBark, roughness: 0.96, metalness: 0 });
  else if (kind === 'foliage') mat = new THREE.MeshStandardMaterial({ color, map: nt.foliage, roughness: 0.92, metalness: 0 });
  else if (kind === 'grass') mat = new THREE.MeshStandardMaterial({ color, map: nt.grass, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 });
  else if (kind === 'fern') mat = new THREE.MeshStandardMaterial({ color, map: nt.fern, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.93, metalness: 0 });
  else if (kind === 'frond') mat = new THREE.MeshStandardMaterial({ color, map: nt.frond, alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.86, metalness: 0 });
  _natureMatCache.set(key, mat);
  return mat;
}

// ---------------------------------------------------------------------------
// Procedural ground textures
// ---------------------------------------------------------------------------
export function makeGroundTexture(kind, seed = 7) {
  const rng = mulberry32(seed * 7919 + 13);
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const speckle = (count, colors, minR, maxR) => {
    for (let i = 0; i < count; i++) {
      g.fillStyle = colors[Math.floor(rng() * colors.length)];
      const x = rng() * 512, y = rng() * 512, r = minR + rng() * (maxR - minR);
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  };
  const streaks = (count, colors, len, width) => {
    for (let i = 0; i < count; i++) {
      g.strokeStyle = colors[Math.floor(rng() * colors.length)];
      g.lineWidth = width;
      const x = rng() * 512, y = rng() * 512;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - 0.5) * 28, y + len * (0.4 + rng())); g.stroke();
    }
  };
  switch (kind) {
    case 'asphalt':
    case 'parking':
      g.fillStyle = kind === 'parking' ? '#33373d' : '#2b2e33'; g.fillRect(0, 0, 512, 512);
      speckle(6000, ['#383c42', '#23262a', '#40444b', '#1f2226', '#454a50'], 0.6, 2.2);
      for (let i = 0; i < 10; i++) {
        g.strokeStyle = 'rgba(12,13,15,0.5)'; g.lineWidth = 1 + rng() * 1.6;
        g.beginPath(); let x = rng() * 512, y = rng() * 512; g.moveTo(x, y);
        for (let k = 0; k < 5; k++) { x += (rng() - 0.5) * 60; y += (rng() - 0.5) * 60; g.lineTo(x, y); }
        g.stroke();
      }
      break;
    case 'grass':
    case 'park':
    case 'cemetery':
      g.fillStyle = kind === 'cemetery' ? '#1c2a23' : kind === 'park' ? '#3f6334' : '#35532f'; g.fillRect(0, 0, 512, 512);
      speckle(5000, kind === 'cemetery' ? ['#24342b', '#151f1a', '#2b3a2f', '#0e1612'] : ['#476d39', '#2f4a28', '#547b40', '#39582d', '#608443'], 1, 5);
      streaks(3400, kind === 'cemetery' ? ['rgba(60,78,62,0.45)', 'rgba(10,14,11,0.5)'] : ['rgba(104,140,72,0.55)', 'rgba(34,58,28,0.55)', 'rgba(130,160,84,0.32)'], 13, 1.3);
      break;
    case 'sand':
    case 'desert':
      g.fillStyle = kind === 'desert' ? '#b58757' : '#c9b286'; g.fillRect(0, 0, 512, 512);
      if (kind === 'desert') {
        for (let i = 0; i < 20; i++) {
          g.fillStyle = `rgba(${150 + rng() * 30},${100 + rng() * 24},${60 + rng() * 20},0.35)`;
          g.beginPath(); g.ellipse(rng() * 512, rng() * 512, 50 + rng() * 90, 14 + rng() * 28, rng() * 0.6, 0, Math.PI * 2); g.fill();
        }
      }
      g.strokeStyle = kind === 'desert' ? 'rgba(120,78,42,0.28)' : 'rgba(150,126,86,0.32)';
      g.lineWidth = 3;
      for (let i = 0; i < 34; i++) {
        const y0 = rng() * 512;
        g.beginPath();
        for (let x = 0; x <= 512; x += 16) g.lineTo(x, y0 + Math.sin(x * 0.035 + i) * 9 + Math.sin(x * 0.1 + i * 2) * 3);
        g.stroke();
      }
      speckle(kind === 'desert' ? 2400 : 3200, kind === 'desert' ? ['#c9996a', '#9b6f44', '#d8ad7a', '#7e5936'] : ['#d8c49a', '#b39d72', '#e2d0aa', '#9c8962'], 0.7, 2);
      break;
    case 'factory':
      g.fillStyle = '#565a5e'; g.fillRect(0, 0, 512, 512);
      speckle(4500, ['#62666b', '#484c50', '#6c7075', '#3c4044'], 0.8, 3.4);
      for (let i = 0; i < 12; i++) {
        g.fillStyle = `rgba(24,25,27,${0.1 + rng() * 0.22})`;
        g.beginPath(); g.ellipse(rng() * 512, rng() * 512, 20 + rng() * 60, 12 + rng() * 36, rng() * 3, 0, Math.PI * 2); g.fill();
      }
      g.strokeStyle = 'rgba(25,26,28,0.75)'; g.lineWidth = 4;
      g.strokeRect(0, 0, 512, 512);
      g.beginPath(); g.moveTo(0, 256); g.lineTo(512, 256); g.moveTo(256, 0); g.lineTo(256, 512); g.stroke();
      g.strokeStyle = 'rgba(255,190,60,0.35)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(80, 256); g.lineTo(180, 256); g.moveTo(332, 256); g.lineTo(432, 256); g.stroke();
      break;
    case 'hospital':
      g.fillStyle = '#8b938e'; g.fillRect(0, 0, 512, 512);
      speckle(2600, ['#939b96', '#7f8782', '#9ca39e', '#757d78'], 0.8, 2.6);
      const tile = 128;
      for (let y = 0; y < 512; y += tile) {
        for (let x = 0; x < 512; x += tile) {
          if ((x / tile + y / tile) % 2 === 0) { g.fillStyle = 'rgba(180,188,180,0.22)'; g.fillRect(x, y, tile, tile); }
        }
      }
      g.strokeStyle = 'rgba(38,45,42,0.55)'; g.lineWidth = 4;
      for (let i = 0; i <= 512; i += tile) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
      for (let i = 0; i < 10; i++) {
        g.fillStyle = `rgba(52,42,30,${0.08 + rng() * 0.16})`;
        g.beginPath(); g.ellipse(rng() * 512, rng() * 512, 20 + rng() * 60, 12 + rng() * 40, rng() * 3, 0, Math.PI * 2); g.fill();
      }
      // Old blood-like stains.
      for (let i = 0; i < 5; i++) {
        const x = rng() * 512, y = rng() * 512;
        g.fillStyle = `rgba(74,18,15,${0.25 + rng() * 0.3})`;
        g.beginPath(); g.ellipse(x, y, 18 + rng() * 30, 10 + rng() * 18, rng() * 3, 0, Math.PI * 2); g.fill();
        for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(x + (rng() - 0.5) * 90, y + (rng() - 0.5) * 80, 2 + rng() * 5, 0, Math.PI * 2); g.fill(); }
      }
      break;
    case 'aihall':
      g.fillStyle = '#141a26'; g.fillRect(0, 0, 512, 512);
      speckle(1800, ['#1b2230', '#10151f', '#222b3b'], 1, 4);
      g.strokeStyle = 'rgba(80,170,230,0.28)'; g.lineWidth = 2;
      for (let i = 0; i <= 512; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
      g.fillStyle = 'rgba(90,200,255,0.5)';
      for (let y = 0; y <= 512; y += 64) for (let x = 0; x <= 512; x += 64) g.fillRect(x - 2, y - 2, 4, 4);
      break;
    case 'exchange':
      g.fillStyle = '#22242d'; g.fillRect(0, 0, 512, 512);
      speckle(1600, ['#2a2c36', '#1a1c23', '#31343f'], 1, 4);
      g.strokeStyle = 'rgba(170,175,190,0.12)'; g.lineWidth = 2;
      for (let i = 0; i <= 512; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
      g.fillStyle = 'rgba(20,22,28,0.45)';
      g.fillRect(0, 224, 512, 64);
      break;
    case 'stone':
    default:
      g.fillStyle = '#6f6d68'; g.fillRect(0, 0, 512, 512);
      speckle(4200, ['#7d7a74', '#5f5d58', '#88857e', '#55534f'], 1, 4);
      g.strokeStyle = 'rgba(35,33,30,0.45)'; g.lineWidth = 3;
      for (let y = 0; y < 512; y += 128) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke();
        for (let x = ((y / 128) % 2) * 64; x < 512; x += 128) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 128); g.stroke(); }
      }
      break;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

// ---------------------------------------------------------------------------
// A* navigation grid
// ---------------------------------------------------------------------------
export class NavGrid {
  constructor(size, cell = 2) {
    this.size = size;
    this.cell = cell;
    this.n = Math.round(size / cell);
    this.half = size / 2;
    this.blocked = new Uint8Array(this.n * this.n);
  }

  build(colliders, margin = 0.78) {
    const { n, half, cell, blocked } = this;
    blocked.fill(0);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = -half + (i + 0.5) * cell;
        const z = -half + (j + 0.5) * cell;
        let b = Math.abs(x) > half - 1.0 || Math.abs(z) > half - 1.0;
        if (!b) {
          for (const c of colliders) {
            if (c.nav === false || c.maxY < 0.55 || c.minY > 1.75) continue;
            if (x > c.minX - margin && x < c.maxX + margin && z > c.minZ - margin && z < c.maxZ + margin) { b = true; break; }
          }
        }
        blocked[j * n + i] = b ? 1 : 0;
      }
    }
  }

  toCell(x, z) {
    const i = Math.max(0, Math.min(this.n - 1, Math.floor((x + this.half) / this.cell)));
    const j = Math.max(0, Math.min(this.n - 1, Math.floor((z + this.half) / this.cell)));
    return [i, j];
  }

  toWorld(i, j) {
    return { x: -this.half + (i + 0.5) * this.cell, z: -this.half + (j + 0.5) * this.cell };
  }

  isBlocked(i, j) {
    if (i < 0 || j < 0 || i >= this.n || j >= this.n) return true;
    return this.blocked[j * this.n + i] === 1;
  }

  isWalkable(x, z) {
    const [i, j] = this.toCell(x, z);
    return !this.isBlocked(i, j);
  }

  nearestFree(i, j) {
    if (!this.isBlocked(i, j)) return [i, j];
    for (let r = 1; r < 14; r++) {
      let best = null, bestD = Infinity;
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const ni = i + di, nj = j + dj;
          if (this.isBlocked(ni, nj)) continue;
          const d = di * di + dj * dj;
          if (d < bestD) { bestD = d; best = [ni, nj]; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  lineClear(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const steps = Math.ceil(len / (this.cell * 0.42));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (!this.isWalkable(x1 + dx * t, z1 + dz * t)) return false;
    }
    return true;
  }

  findPath(sx, sz, tx, tz, maxExpand = 4500) {
    const { n, cell } = this;
    const [si, sj0] = this.toCell(sx, sz);
    const [ti, tj0] = this.toCell(tx, tz);
    const s = this.nearestFree(si, sj0);
    const t = this.nearestFree(ti, tj0);
    if (!s || !t) return [];
    const [sxI, syI] = s;
    const [txi, tyi] = t;
    const startIdx = syI * n + sxI;
    const goalIdx = tyi * n + txi;
    if (startIdx === goalIdx) return [{ x: tx, z: tz }];
    const total = n * n;
    const gScore = new Float32Array(total).fill(Infinity);
    const fScore = new Float32Array(total).fill(Infinity);
    const came = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const heap = [];
    const push = (idx, f) => {
      heap.push([f, idx]);
      let c = heap.length - 1;
      while (c > 0) {
        const p = (c - 1) >> 1;
        if (heap[p][0] <= heap[c][0]) break;
        [heap[p], heap[c]] = [heap[c], heap[p]];
        c = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let p = 0;
        for (;;) {
          const l = p * 2 + 1, r = l + 1;
          let m = p;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === p) break;
          [heap[p], heap[m]] = [heap[m], heap[p]];
          p = m;
        }
      }
      return top;
    };
    const h = (i, j) => {
      const dx = Math.abs(i - txi), dy = Math.abs(j - tyi);
      return (Math.max(dx, dy) + 0.41421356 * Math.min(dx, dy));
    };
    gScore[startIdx] = 0;
    fScore[startIdx] = h(sxI, syI);
    push(startIdx, fScore[startIdx]);
    let expanded = 0;
    let found = false;
    while (heap.length && expanded < maxExpand) {
      const [, cur] = pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      expanded++;
      if (cur === goalIdx) { found = true; break; }
      const ci = cur % n, cj = (cur / n) | 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = ci + di, nj = cj + dj;
          if (this.isBlocked(ni, nj)) continue;
          if (di && dj && (this.isBlocked(ci + di, cj) || this.isBlocked(ci, cj + dj))) continue;
          const nIdx = nj * n + ni;
          if (closed[nIdx]) continue;
          const step = di && dj ? 1.41421356 : 1;
          const ng = gScore[cur] + step;
          if (ng < gScore[nIdx]) {
            gScore[nIdx] = ng;
            came[nIdx] = cur;
            fScore[nIdx] = ng + h(ni, nj);
            push(nIdx, fScore[nIdx]);
          }
        }
      }
    }
    if (!found) return [];
    const raw = [];
    let cur = goalIdx;
    while (cur !== -1 && cur !== startIdx) {
      const ci = cur % n, cj = (cur / n) | 0;
      raw.push(this.toWorld(ci, cj));
      cur = came[cur];
    }
    raw.reverse();
    if (raw.length) raw[raw.length - 1] = { x: tx, z: tz };
    // String-pull smoothing.
    const out = [];
    let anchor = { x: sx, z: sz };
    let i = 0;
    while (i < raw.length) {
      let far = i;
      for (let k = Math.min(raw.length - 1, i + 10); k > i; k--) {
        if (this.lineClear(anchor.x, anchor.z, raw[k].x, raw[k].z)) { far = k; break; }
      }
      out.push(raw[far]);
      anchor = raw[far];
      i = far + 1;
    }
    return out;
  }

  randomWalkable(rng = Math.random) {
    for (let tries = 0; tries < 80; tries++) {
      const i = Math.floor(rng() * this.n), j = Math.floor(rng() * this.n);
      if (!this.isBlocked(i, j)) {
        const p = this.toWorld(i, j);
        if (Math.abs(p.x) < this.half - 3 && Math.abs(p.z) < this.half - 3) return p;
      }
    }
    return { x: 0, z: 0 };
  }
}

// ---------------------------------------------------------------------------
// Ray casting against AABBs + ground plane
// ---------------------------------------------------------------------------
export function raycastColliders(origin, dir, colliders, maxDist, includeGround = true) {
  let bestT = maxDist;
  let bestNormal = null;
  let bestCollider = null;
  let hitGround = false;
  if (includeGround && dir.y < -1e-5 && origin.y > 0) {
    const t = -origin.y / dir.y;
    if (t > 0 && t < bestT) { bestT = t; bestNormal = new THREE.Vector3(0, 1, 0); bestCollider = null; hitGround = true; }
  }
  for (let ci = 0; ci < colliders.length; ci++) {
    const c = colliders[ci];
    if (c.noBullet) continue;
    let tmin = 0, tmax = bestT;
    let axis = -1, sign = 0;
    let ok = true;
    for (let a = 0; a < 3; a++) {
      const o = a === 0 ? origin.x : a === 1 ? origin.y : origin.z;
      const d = a === 0 ? dir.x : a === 1 ? dir.y : dir.z;
      const mn = a === 0 ? c.minX : a === 1 ? c.minY : c.minZ;
      const mx = a === 0 ? c.maxX : a === 1 ? c.maxY : c.maxZ;
      if (Math.abs(d) < 1e-7) {
        if (o < mn || o > mx) { ok = false; break; }
      } else {
        let t1 = (mn - o) / d, t2 = (mx - o) / d;
        let s = -1;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
        if (t1 > tmin) { tmin = t1; axis = a; sign = s; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) { ok = false; break; }
      }
    }
    if (ok && axis >= 0 && tmin < bestT && tmin > 0.001) {
      bestT = tmin;
      bestNormal = new THREE.Vector3(axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0);
      bestCollider = c;
      hitGround = false;
    }
  }
  if (bestT >= maxDist) return null;
  return { dist: bestT, normal: bestNormal, collider: bestCollider, ground: hitGround };
}

export function segmentBlocked(from, to, colliders, ignoreGround = true) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const dist = dir.length();
  if (dist < 0.001) return false;
  dir.multiplyScalar(1 / dist);
  const hit = raycastColliders(from, dir, colliders, dist - 0.08, !ignoreGround);
  return !!hit;
}

// ---------------------------------------------------------------------------
// World builder
// ---------------------------------------------------------------------------
export class WorldBuilder {
  constructor(def, opts = {}) {
    this.def = def;
    this.opts = opts;
    this.scene = new THREE.Scene();
    this.colliders = [];
    this.half = def.size / 2;
    this.rng = mulberry32(def.id.length * 7717 + def.size * 13 + 5);
    this.animators = [];
    this.lightAnims = [];
    this.spawns = { alpha: [], bravo: [] };
    this.thumbnail = { pos: new THREE.Vector3(0, 26, this.half + 20), look: new THREE.Vector3(0, 2, 0) };
    this.time = 0;
    this._setupEnvironment();
  }

  rand(a, b) { return a + this.rng() * (b - a); }
  pick(arr) { return arr[Math.floor(this.rng() * arr.length)]; }

  _setupEnvironment() {
    const { def, scene } = this;
    scene.fog = new THREE.Fog(def.fog, def.fogNear, def.fogFar);
    const hemi = new THREE.HemisphereLight(def.hemi, def.groundColor, def.id === 'city' ? 1.35 : def.sky === 'indoor' ? 0.85 : 1.05);
    scene.add(hemi);
    this.hemi = hemi;
    const sun = new THREE.DirectionalLight(def.sun, def.sunIntensity);
    sun.castShadow = true;
    const q = this.opts.quality || 'high';
    const sm = q === 'low' ? 512 : q === 'medium' ? 1024 : 2048;
    sun.shadow.mapSize.set(sm, sm);
    const ext = this.half + 8;
    sun.shadow.camera.left = -ext; sun.shadow.camera.right = ext;
    sun.shadow.camera.top = ext; sun.shadow.camera.bottom = -ext;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 230;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.035;
    scene.add(sun);
    scene.add(sun.target);
    this.sun = sun;

    if (def.sky === 'day' || def.sky === 'dusk') {
      const sky = new Sky();
      sky.scale.setScalar(30000);
      scene.add(sky);
      const u = sky.material.uniforms;
      const day = def.sky === 'day';
      const brightDusk = def.id === 'city';
      u.turbidity.value = day ? 3.2 : brightDusk ? 4.6 : 8.5;
      u.rayleigh.value = day ? 1.25 : brightDusk ? 1.5 : 2.4;
      u.mieCoefficient.value = day ? 0.004 : 0.009;
      u.mieDirectionalG.value = 0.8;
      const elev = day ? (def.id === 'desert' ? 58 : 46) : brightDusk ? 28 : 11;
      const az = day ? (def.id === 'beach' ? 110 : def.id === 'forest' ? 60 : 145) : 242;
      const phi = THREE.MathUtils.degToRad(90 - elev);
      const theta = THREE.MathUtils.degToRad(az);
      const sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
      u.sunPosition.value.copy(sunDir);
      sun.position.copy(sunDir).multiplyScalar(95);
      this.sunDir = sunDir;
      scene.background = new THREE.Color(day ? 0x9fc3dd : brightDusk ? 0xbcb6b8 : 0x8a7f86);
      if (brightDusk) scene.add(new THREE.AmbientLight(0x9fb2d0, 0.55));
    } else if (def.sky === 'night') {
      scene.background = new THREE.Color(0x070c17);
      const starGeo = new THREE.BufferGeometry();
      const pts = [];
      for (let i = 0; i < 1100; i++) {
        const theta = this.rng() * Math.PI * 2;
        const y = 0.08 + this.rng() * 0.9;
        const rr = Math.sqrt(1 - y * y);
        pts.push(Math.cos(theta) * rr * 500, y * 500, Math.sin(theta) * rr * 500);
      }
      starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xcfe0ff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0.85, fog: false, depthWrite: false }));
      scene.add(stars);
      const moon = new THREE.Mesh(new THREE.SphereGeometry(16, 32, 24), new THREE.MeshBasicMaterial({ color: 0xd7e3ff, fog: false }));
      moon.position.set(-110, 150, -260);
      scene.add(moon);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(26, 24, 16), new THREE.MeshBasicMaterial({ color: 0x8aa5e0, transparent: true, opacity: 0.16, fog: false, depthWrite: false }));
      glow.position.copy(moon.position);
      scene.add(glow);
      sun.position.set(-45, 75, -35);
      sun.color.set(0xa9bcff);
      sun.intensity = def.sunIntensity;
      scene.add(new THREE.AmbientLight(0x2a3c66, 0.8));
    } else {
      scene.background = new THREE.Color(def.fog);
      scene.add(new THREE.AmbientLight(def.hemi, 0.5));
      sun.position.set(28, 62, 24);
    }
    scene.add(sun.target);

    if (this.opts.envMap) {
      scene.environment = this.opts.envMap;
      scene.environmentIntensity = 0.55;
    }
  }

  setSpawns(alpha, bravo) {
    this.spawns.alpha = alpha.map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.spawns.bravo = bravo.map(([x, z]) => new THREE.Vector3(x, 0, z));
  }

  defaultSpawns() {
    const z = this.half - 8;
    this.setSpawns([[-8, z], [-4, z], [0, z], [4, z], [8, z]], [[-8, -z], [-4, -z], [0, -z], [4, -z], [8, -z]]);
  }

  addCollider(x, z, w, d, h, opts = {}) {
    const y0 = opts.y0 ?? 0;
    const c = {
      minX: x - w / 2, maxX: x + w / 2, minY: y0, maxY: y0 + h,
      minZ: z - d / 2, maxZ: z + d / 2,
      nav: opts.nav !== false, noBullet: !!opts.noBullet, tag: opts.tag || '',
    };
    this.colliders.push(c);
    return c;
  }

  colliderRotated(x, z, w, d, h, rotY = 0, opts = {}) {
    const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
    const rw = w * c + d * s, rd = w * s + d * c;
    return this.addCollider(x, z, rw, rd, h, opts);
  }

  ground(texKind = this.def.ground, color = 0xffffff, repeat = 96, size = 420) {
    const tex = makeGroundTexture(texKind, this.def.id.length + this.def.size);
    tex.repeat.set(repeat, repeat);
    const mat = new THREE.MeshStandardMaterial({ color, map: tex, roughness: 0.94, metalness: 0 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.groundMesh = mesh;
    return mesh;
  }

  box(x, baseY, z, w, h, d, mat, opts = {}) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, baseY + h / 2, z);
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    mesh.castShadow = opts.cast !== false;
    mesh.receiveShadow = opts.receive !== false;
    this.scene.add(mesh);
    if (opts.collide !== false) {
      if (opts.rotY) this.colliderRotated(x, z, w, d, h, opts.rotY, { y0: baseY, nav: opts.nav, noBullet: opts.noBullet, tag: opts.tag });
      else this.addCollider(x, z, w, d, h, { y0: baseY, nav: opts.nav, noBullet: opts.noBullet, tag: opts.tag });
    }
    return mesh;
  }

  rbox(x, baseY, z, w, h, d, mat, opts = {}) {
    const r = opts.r ?? Math.min(w, h, d) * 0.08;
    const geo = new RoundedBoxGeometry(w, h, d, 2, r);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, baseY + h / 2, z);
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    mesh.castShadow = opts.cast !== false;
    mesh.receiveShadow = opts.receive !== false;
    this.scene.add(mesh);
    if (opts.collide !== false) {
      if (opts.rotY) this.colliderRotated(x, z, w, d, h, opts.rotY, { y0: baseY, nav: opts.nav, noBullet: opts.noBullet, tag: opts.tag });
      else this.addCollider(x, z, w, d, h, { y0: baseY, nav: opts.nav, noBullet: opts.noBullet, tag: opts.tag });
    }
    return mesh;
  }

  cylinder(x, baseY, z, rTop, rBot, h, mat, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, opts.seg || 18), mat);
    mesh.position.set(x, baseY + h / 2, z);
    mesh.castShadow = opts.cast !== false;
    mesh.receiveShadow = opts.receive !== false;
    this.scene.add(mesh);
    if (opts.collide !== false) {
      const r = Math.max(rTop, rBot) * (opts.navRadius ?? 0.9);
      this.addCollider(x, z, r * 2, r * 2, h, { y0: baseY, nav: opts.nav, noBullet: opts.noBullet, tag: opts.tag });
    }
    return mesh;
  }

  plane(x, z, w, d, mat, y = 0.02, rotY = 0, rotX = -Math.PI / 2) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rotX, rotY, 0);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    return mesh;
  }

  pointLight(x, y, z, color, intensity = 30, distance = 24, opts = {}) {
    const l = new THREE.PointLight(color, intensity, distance, opts.decay ?? 1.8);
    l.position.set(x, y, z);
    if (opts.shadow && this.opts.quality === 'high') {
      l.castShadow = true;
      l.shadow.mapSize.set(512, 512);
      l.shadow.bias = -0.002;
    }
    this.scene.add(l);
    if (opts.flicker) {
      this.lightAnims.push({ light: l, base: intensity, flicker: opts.flicker, speed: opts.speed || 12, seed: this.rng() * 100 });
    }
    return l;
  }

  addPerimeterColliders(height = 8, inset = 0.6) {
    const e = this.half + inset, t = 1.4;
    this.addCollider(0, -e, this.half * 2 + 2, t, height, { tag: 'boundary' });
    this.addCollider(0, e, this.half * 2 + 2, t, height, { tag: 'boundary' });
    this.addCollider(-e, 0, t, this.half * 2 + 2, height, { tag: 'boundary' });
    this.addCollider(e, 0, t, this.half * 2 + 2, height, { tag: 'boundary' });
  }

  animate(fn) { this.animators.push(fn); }

  finalize() {
    if (!this.spawns.alpha.length) this.defaultSpawns();
    this.addPerimeterColliders(10, 0.3);
    this.nav = new NavGrid(this.def.size + 2, 2);
    this.nav.build(this.colliders, 0.72);
    for (const team of ['alpha', 'bravo']) {
      for (const sp of this.spawns[team]) {
        if (!this.nav.isWalkable(sp.x, sp.z)) {
          const [i, j] = this.nav.toCell(sp.x, sp.z);
          const free = this.nav.nearestFree(i, j);
          if (free) { const p = this.nav.toWorld(free[0], free[1]); sp.x = p.x; sp.z = p.z; }
        }
      }
    }
    this.bounds = this.half - 1.2;
  }

  update(dt) {
    this.time += dt;
    for (const fn of this.animators) fn(dt, this.time);
    for (const la of this.lightAnims) {
      const n = Math.sin(this.time * la.speed + la.seed) * 0.5 + Math.sin(this.time * la.speed * 2.7 + la.seed * 2) * 0.5;
      la.light.intensity = la.base * Math.max(0.1, 1 + n * la.flicker);
    }
  }

  dispose() {
    this.scene.traverse((o) => {
      if (o.isMesh || o.isPoints) {
        o.geometry?.dispose?.();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          for (const key of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) {
            if (m[key] && m[key].isTexture && !m[key].userData?.shared) m[key].dispose?.();
          }
          m.dispose?.();
        }
      }
    });
    if (this.scene.environment) this.scene.environment = null;
  }
}

// ---------------------------------------------------------------------------
// Shared prop helpers used by map generators
// ---------------------------------------------------------------------------
export function addCrate(b, x, z, size, mat, opts = {}) {
  const h = opts.h ?? size;
  const y0 = opts.y0 ?? 0;
  b.box(x, y0, z, size, h, size, mat, { collide: opts.collide, rotY: opts.rotY, cast: true, receive: true });
  const trim = opts.trim || new THREE.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.55, metalness: 0.4 });
  const t = 0.085;
  b.box(x - size / 2 + t / 2, y0, z - size / 2 + t / 2, t, h, t, trim, { collide: false, cast: false });
  b.box(x + size / 2 - t / 2, y0, z - size / 2 + t / 2, t, h, t, trim, { collide: false, cast: false });
  b.box(x - size / 2 + t / 2, y0, z + size / 2 - t / 2, t, h, t, trim, { collide: false, cast: false });
  b.box(x + size / 2 - t / 2, y0, z + size / 2 - t / 2, t, h, t, trim, { collide: false, cast: false });
  b.box(x, y0 + h, z, size * 0.92, 0.035, t, trim, { collide: false, cast: false });
  b.box(x, y0 + h, z, t, 0.035, size * 0.92, trim, { collide: false, cast: false });
}

export function addBarrel(b, x, z, mat, opts = {}) {
  const r = opts.r ?? 0.38, h = opts.h ?? 1.05;
  b.cylinder(x, 0, z, r, r, h, mat, { collide: opts.collide !== false, seg: 20 });
  const ringMat = opts.ringMat || new THREE.MeshStandardMaterial({ color: 0x1c1e21, roughness: 0.5, metalness: 0.5 });
  b.cylinder(x, h * 0.22, z, r * 1.04, r * 1.04, 0.055, ringMat, { collide: false, cast: false });
  b.cylinder(x, h * 0.72, z, r * 1.04, r * 1.04, 0.055, ringMat, { collide: false, cast: false });
  b.cylinder(x, h, z, r * 0.94, r * 0.94, 0.035, opts.topMat || ringMat, { collide: false, cast: false });
}

// Deterministic small per-vertex noise for organic foliage silhouettes.
function roughen(geo, amount, rng) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = 1 + (rng() - 0.5) * amount;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return geo;
}

// Realistic layered conifer: textured flaky trunk, root flare, bare lower
// trunk, irregular drooping needle tiers and a pointed crown.
export function addPine(b, x, z, scale, opts = {}) {
  const g = new THREE.Group();
  const tint = 0.84 + Math.floor(b.rng() * 4) * 0.07;
  const trunkMat = opts.trunkTex === false
    ? (opts.trunkMat || new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.95 }))
    : natureMat('pineBark', new THREE.Color(tint * 0.92, tint * 0.84, tint * 0.78).getHex());
  const greens = [0x2c5633, 0x35643b, 0x264c2e, 0x3f7144];
  const leafMats = opts.leafTex === false
    ? [opts.leafMat || new THREE.MeshStandardMaterial({ color: 0x244a2d, roughness: 0.92 }), opts.leafMat2 || new THREE.MeshStandardMaterial({ color: 0x2f5c36, roughness: 0.92 })]
    : greens.map((c) => natureMat('foliage', new THREE.Color(c).multiplyScalar(tint).getHex()));
  const add = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0, cast = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.rotation.set(rx, ry, rz);
    m.castShadow = cast; m.receiveShadow = false; g.add(m); return m;
  };
  // Root flare + slightly tapered, subtly bent trunk in three sections.
  add(new THREE.ConeGeometry(0.46 * scale, 0.7 * scale, 9), trunkMat, 0, 0.34 * scale, 0);
  const lean = (b.rng() - 0.5) * 0.12;
  let tx = 0, tz = 0;
  for (let i = 0; i < 3; i++) {
    const r0 = (0.29 - i * 0.045) * scale, r1 = (0.24 - i * 0.04) * scale;
    const h = 1.45 * scale;
    tx += lean * i * 0.35; tz += lean * (b.rng() - 0.5) * 0.4;
    add(new THREE.CylinderGeometry(r1, r0, h, 11), trunkMat, tx, (0.55 + i * 1.36) * scale, tz, 0, 0, 0);
  }
  // A few dead branch stubs near the bare lower trunk.
  for (let i = 0; i < 3; i++) {
    const a = b.rng() * 6.28;
    const by = (1.3 + i * 0.5) * scale;
    add(new THREE.CylinderGeometry(0.025 * scale, 0.06 * scale, (0.8 + b.rng() * 0.5) * scale, 6), trunkMat,
      tx + Math.cos(a) * 0.34 * scale, by, tz + Math.sin(a) * 0.34 * scale, Math.cos(a) * 1.2, 0, Math.sin(a) * 1.2);
  }
  // Six irregular needle tiers: each tier is a central cone plus several
  // offset sub-clusters so the silhouette is never a clean geometric cone.
  const tiers = 6;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const baseR = (2.05 - t * 1.56) * scale;
    const y = (2.15 + t * 4.25) * scale;
    const mat = leafMats[i % leafMats.length];
    const mainH = (1.75 - t * 0.55) * scale;
    const main = new THREE.ConeGeometry(baseR, mainH, 11, 2);
    roughen(main, 0.16, b.rng);
    add(main, mat, tx, y + mainH * 0.34, tz, 0, b.rng() * 6);
    // Drooping bough clusters around the tier.
    const branches = 4 + (i < 3 ? 1 : 0);
    for (let k = 0; k < branches; k++) {
      const a = (k / branches) * Math.PI * 2 + i * 0.7 + b.rng() * 0.4;
      const rr = baseR * (0.42 + b.rng() * 0.2);
      const bx = tx + Math.cos(a) * baseR * 0.52, bz = tz + Math.sin(a) * baseR * 0.52;
      const sub = new THREE.ConeGeometry(rr, (1.25 - t * 0.4) * scale, 8, 1);
      roughen(sub, 0.22, b.rng);
      const m = add(sub, leafMats[(i + k) % leafMats.length], bx, y + 0.15 * scale, bz, Math.sin(a) * 0.32, b.rng() * 6, -Math.cos(a) * 0.32);
      m.scale.y = 0.86 + b.rng() * 0.22;
    }
  }
  // Spire tip.
  const tip = new THREE.ConeGeometry(0.26 * scale, 1.35 * scale, 7);
  add(tip, leafMats[2], tx, (6.85 * scale), tz, 0, b.rng() * 6);
  g.position.set(x, 0, z);
  b.scene.add(g);
  b.addCollider(x, z, 0.66 * scale, 0.66 * scale, 3, { tag: 'tree' });
  return g;
}

// Realistic broadleaf tree: textured trunk with branching limbs and a layered,
// irregular crown made of many displaced foliage clusters.
export function addLeafTree(b, x, z, scale, opts = {}) {
  const g = new THREE.Group();
  const tint = 0.84 + Math.floor(b.rng() * 4) * 0.07;
  const trunkMat = opts.trunkTex === false
    ? (opts.trunkMat || new THREE.MeshStandardMaterial({ color: 0x4c3a2a, roughness: 0.95 }))
    : natureMat('bark', new THREE.Color(tint * 0.95, tint * 0.88, tint * 0.8).getHex());
  const greens = opts.greens || [0x3d6d36, 0x4a7f3c, 0x356030, 0x588a45, 0x2f562a];
  const leafMats = opts.leafTex === false
    ? [opts.leafMat || new THREE.MeshStandardMaterial({ color: 0x3f6b34, roughness: 0.92 }), opts.leafMat2 || new THREE.MeshStandardMaterial({ color: 0x4d7d3d, roughness: 0.92 })]
    : greens.map((c) => natureMat('foliage', new THREE.Color(c).multiplyScalar(tint).getHex()));
  const add = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0, cast = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.rotation.set(rx, ry, rz);
    m.castShadow = cast; m.receiveShadow = false; g.add(m); return m;
  };
  // Root flare + trunk.
  add(new THREE.ConeGeometry(0.5 * scale, 0.75 * scale, 9), trunkMat, 0, 0.37 * scale, 0);
  const lean = (b.rng() - 0.5) * 0.16;
  const trunkH = 2.75 * scale;
  const trunkTopX = lean * 0.55 * scale, trunkTopZ = (b.rng() - 0.5) * 0.14 * scale;
  const trunkMesh = add(new THREE.CylinderGeometry(0.2 * scale, 0.34 * scale, trunkH, 12), trunkMat, trunkTopX * 0.35, trunkH * 0.5, trunkTopZ * 0.35, 0, 0, -lean * 0.42);
  trunkMesh.position.x = -Math.sin(-lean * 0.42) * 0 + 0.0;
  // Re-seat trunk so its top lands near the crown centre.
  trunkMesh.position.set(trunkTopX * 0.5, trunkH * 0.5, trunkTopZ * 0.5);
  trunkMesh.rotation.z = -lean * 0.6;
  trunkMesh.rotation.x = lean * 0.25;
  // Main limbs reaching into the crown.
  const limbEnds = [];
  const limbCount = 4 + Math.floor(b.rng() * 2);
  for (let i = 0; i < limbCount; i++) {
    const a = (i / limbCount) * Math.PI * 2 + b.rng() * 0.6;
    const reach = (1.0 + b.rng() * 0.65) * scale;
    const rise = (0.95 + b.rng() * 0.55) * scale;
    const bx = trunkTopX + Math.cos(a) * reach * 0.5, bz = trunkTopZ + Math.sin(a) * reach * 0.5;
    const by = (trunkH - 0.1) + rise * 0.5;
    const limb = new THREE.CylinderGeometry(0.07 * scale, 0.14 * scale, Math.hypot(reach, rise), 8);
    const lm = add(limb, trunkMat, bx, by, bz);
    lm.rotation.z = -Math.atan2(reach, rise) * Math.cos(a);
    lm.rotation.x = Math.atan2(reach, rise) * Math.sin(a);
    limbEnds.push([trunkTopX + Math.cos(a) * reach, trunkH + rise, trunkTopZ + Math.sin(a) * reach]);
  }
  // Crown: layered clusters, bigger and darker low, lighter on top.
  const crownY = trunkH + 1.15 * scale;
  const crownX = trunkTopX, crownZ = trunkTopZ;
  const clusters = 13;
  for (let i = 0; i < clusters; i++) {
    const a = (i / clusters) * Math.PI * 2 + b.rng() * 0.5;
    const rad = i === 0 ? 0 : (0.55 + b.rng() * 1.15) * scale;
    const h = i === 0 ? 0.4 * scale : (b.rng() - 0.25) * 1.35 * scale;
    const r = (i === 0 ? 1.55 : 0.72 + b.rng() * 0.68) * scale;
    const geo = new THREE.IcosahedronGeometry(r, 2);
    roughen(geo, 0.3, b.rng);
    const mat = leafMats[(i + (h < 0 ? 4 : 0)) % leafMats.length];
    const m = add(geo, mat, crownX + Math.cos(a) * rad, crownY + h, crownZ + Math.sin(a) * rad, b.rng() * 0.4, b.rng() * 6, b.rng() * 0.4);
    m.scale.set(1, 0.78 + b.rng() * 0.22, 1);
  }
  // A few clusters at limb ends to tie branches into the canopy.
  for (const [lx, ly, lz] of limbEnds) {
    const geo = new THREE.IcosahedronGeometry((0.62 + b.rng() * 0.36) * scale, 1);
    roughen(geo, 0.3, b.rng);
    add(geo, leafMats[Math.floor(b.rng() * leafMats.length)], lx * 0.7 + crownX * 0.3, ly * 0.82 + crownY * 0.18, lz * 0.7 + crownZ * 0.3);
  }
  g.position.set(x, 0, z);
  b.scene.add(g);
  b.addCollider(x, z, 0.78 * scale, 0.78 * scale, 3, { tag: 'tree' });
  return g;
}

export function addBush(b, x, z, scale = 1, opts = {}) {
  const g = new THREE.Group();
  const tint = 0.84 + Math.floor(b.rng() * 4) * 0.07;
  const greens = opts.greens || [0x3a6a34, 0x47793c, 0x2f5a2b];
  const mats = opts.leafTex === false
    ? [new THREE.MeshStandardMaterial({ color: opts.color ?? 0x3a6a34, roughness: 0.92 })]
    : greens.map((c) => natureMat('foliage', new THREE.Color(c).multiplyScalar(tint).getHex()));
  const blobs = 4 + Math.floor(b.rng() * 3);
  for (let i = 0; i < blobs; i++) {
    const a = (i / blobs) * Math.PI * 2 + b.rng() * 0.6;
    const rad = i === 0 ? 0 : (0.28 + b.rng() * 0.34) * scale;
    const r = (i === 0 ? 0.62 : 0.36 + b.rng() * 0.26) * scale;
    const geo = new THREE.IcosahedronGeometry(r, 1);
    roughen(geo, 0.28, b.rng);
    const m = new THREE.Mesh(geo, mats[i % mats.length]);
    m.position.set(x + Math.cos(a) * rad, r * 0.72 + b.rng() * 0.08, z + Math.sin(a) * rad);
    m.scale.y = 0.74 + b.rng() * 0.2;
    m.rotation.y = b.rng() * 6;
    m.castShadow = true;
    g.add(m);
  }
  if (opts.flowers) {
    const cols = opts.flowers;
    const n = 5 + Math.floor(b.rng() * 5);
    for (let i = 0; i < n; i++) {
      const a = b.rng() * 6.28, rad = b.rng() * 0.5 * scale;
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.055 * scale, 7, 5), new THREE.MeshStandardMaterial({ color: cols[Math.floor(b.rng() * cols.length)], roughness: 0.65 }));
      f.position.set(x + Math.cos(a) * rad, (0.45 + b.rng() * 0.35) * scale, z + Math.sin(a) * rad);
      g.add(f);
    }
  }
  b.scene.add(g);
  return g;
}

// Crossed alpha-tested grass tufts. Inexpensive and very natural at ground level.
export function addGrassTuft(b, x, z, opts = {}) {
  const tint = 0.84 + Math.floor(b.rng() * 4) * 0.07;
  const mat = opts.mat || natureMat('grass', new THREE.Color(opts.color ?? 0xffffff).multiplyScalar(tint).getHex(), opts.alphaKey || '');
  const h = (opts.h ?? 0.42) * (0.7 + b.rng() * 0.6);
  const w = (opts.w ?? 0.62) * (0.7 + b.rng() * 0.6);
  const planes = opts.planes ?? 2;
  for (let i = 0; i < planes; i++) {
    const geo = new THREE.PlaneGeometry(w, h, 1, 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, h / 2, z);
    m.rotation.y = (i / planes) * Math.PI + b.rng() * 0.5;
    m.castShadow = false; m.receiveShadow = false;
    b.scene.add(m);
  }
}

export function addFern(b, x, z, scale = 1, opts = {}) {
  const mat = opts.mat || natureMat('fern', 0xffffff);
  const s = 0.7 * scale * (0.8 + b.rng() * 0.4);
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), mat);
    m.position.set(x, s * 0.45, z);
    m.rotation.y = (i / 3) * Math.PI + b.rng() * 0.4;
    m.rotation.x = -0.25;
    m.castShadow = false;
    b.scene.add(m);
  }
}

export function addFlowerClump(b, x, z, opts = {}) {
  const cols = opts.colors || [0xe45f6c, 0xf0c24c, 0xf4f0e6, 0xc17cd6, 0xec8b4a];
  const n = opts.count ?? 6;
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3e6a33, roughness: 0.9 });
  for (let i = 0; i < n; i++) {
    const ox = (b.rng() - 0.5) * (opts.radius ?? 0.6), oz = (b.rng() - 0.5) * (opts.radius ?? 0.6);
    const h = 0.22 + b.rng() * 0.28;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, h, 5), stemMat);
    stem.position.set(x + ox, h / 2, z + oz); b.scene.add(stem);
    const bloomMat = new THREE.MeshStandardMaterial({ color: cols[Math.floor(b.rng() * cols.length)], roughness: 0.62, emissive: 0x000000 });
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.045 + b.rng() * 0.02, 7, 5), bloomMat);
    bloom.position.set(x + ox, h + 0.02, z + oz);
    bloom.scale.y = 0.72;
    bloom.castShadow = false;
    b.scene.add(bloom);
  }
}

export function addPebbles(b, x, z, count = 8, opts = {}) {
  const mat = opts.mat || new THREE.MeshStandardMaterial({ color: opts.color ?? 0x7d7a72, roughness: 0.95 });
  const radius = opts.radius ?? 1.2;
  for (let i = 0; i < count; i++) {
    const a = b.rng() * 6.28, d = b.rng() * radius;
    const r = (opts.size ?? 0.1) * (0.5 + b.rng() * 1.1);
    const geo = new THREE.DodecahedronGeometry(r, 0);
    roughen(geo, 0.4, b.rng);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x + Math.cos(a) * d, r * 0.42, z + Math.sin(a) * d);
    m.scale.y = 0.6; m.rotation.y = b.rng() * 6;
    m.castShadow = false; m.receiveShadow = true;
    b.scene.add(m);
  }
}

export function addRock(b, x, z, r, mat, opts = {}) {
  const g = new THREE.Group();
  const mainGeo = new THREE.DodecahedronGeometry(r, 2);
  const pos = mainGeo.attributes.position;
  // Multi-octave noise for a chiselled natural rock surface.
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const k = 0.86 + Math.sin(px * 3.1 + b.rng() * 0.4) * 0.07 + (b.rng() - 0.5) * 0.2;
    pos.setXYZ(i, px * k, py * k * (opts.flat ?? 0.72), pz * k);
  }
  mainGeo.computeVertexNormals();
  const mesh = new THREE.Mesh(mainGeo, mat);
  const y = r * (opts.flat ?? 0.72) * 0.42;
  mesh.position.set(0, y, 0);
  mesh.rotation.y = b.rng() * 6;
  mesh.castShadow = true; mesh.receiveShadow = true;
  g.add(mesh);
  // Smaller broken fragments around the base.
  const pieces = 3 + Math.floor(b.rng() * 3);
  for (let i = 0; i < pieces; i++) {
    const a = b.rng() * 6.28, d = r * (0.62 + b.rng() * 0.45);
    const rr = r * (0.16 + b.rng() * 0.22);
    const geo = new THREE.DodecahedronGeometry(rr, 1);
    roughen(geo, 0.35, b.rng);
    const p = new THREE.Mesh(geo, mat);
    p.position.set(Math.cos(a) * d, rr * (opts.flat ?? 0.72) * 0.55, Math.sin(a) * d);
    p.rotation.set(b.rng() * 3, b.rng() * 6, b.rng() * 3);
    p.scale.y = opts.flat ?? 0.72;
    p.castShadow = true; p.receiveShadow = true;
    g.add(p);
  }
  g.position.set(x, 0, z);
  b.scene.add(g);
  if (opts.collide !== false) b.addCollider(x, z, r * 1.55, r * 1.55, r * 1.3, { y0: 0, tag: 'rock' });
  return g;
}

export function addLampPost(b, x, z, opts = {}) {
  const mat = opts.mat || new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: 0.5, metalness: 0.65 });
  const h = opts.h ?? 5.2;
  b.cylinder(x, 0, z, 0.07, 0.11, h, mat, { collide: true, navRadius: 0.55, seg: 8 });
  b.cylinder(x, h - 0.05, z, 0.32, 0.18, 0.22, mat, { collide: false, cast: false, seg: 10 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff1cf, emissive: opts.color ?? 0xffc47a, emissiveIntensity: opts.emissive ?? 2.0, roughness: 0.4 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), bulbMat);
  bulb.position.set(x, h - 0.22, z);
  b.scene.add(bulb);
  if (opts.light !== false) b.pointLight(x, h - 0.4, z, opts.color ?? 0xffb668, opts.intensity ?? 26, opts.distance ?? 22);
}
