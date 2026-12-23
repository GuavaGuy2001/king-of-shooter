// Shared materials and reusable props for the ten location builders.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mulberry32, clamp } from './utils.js';
import { natureMat } from './world.js';

export const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...opts });

export function canvasTexture(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = opts.wrapS ?? THREE.ClampToEdgeWrapping;
  tex.wrapT = opts.wrapT ?? THREE.ClampToEdgeWrapping;
  if (opts.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  tex.anisotropy = 4;
  return tex;
}

export function facadeMaterial({ base = '#343840', frame = '#22252a', glass = '#18222e', lit = '#ffd58a', litRatio = 0.25, cols = 6, rows = 10, seed = 1, repeat = [1, 1] } = {}) {
  const rng = mulberry32(seed * 991 + 17);
  const tex = canvasTexture(256, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    // Subtle masonry panels.
    g.fillStyle = 'rgba(0,0,0,0.14)';
    for (let y = 0; y < h; y += 64) g.fillRect(0, y, w, 2);
    const cw = w / cols, ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw + cw * 0.18, y = r * ch + ch * 0.2, ww = cw * 0.64, hh = ch * 0.58;
        g.fillStyle = frame; g.fillRect(x - 2, y - 2, ww + 4, hh + 4);
        const isLit = rng() < litRatio;
        g.fillStyle = isLit ? lit : glass;
        g.fillRect(x, y, ww, hh);
        if (isLit) {
          g.fillStyle = 'rgba(255,255,255,0.22)';
          g.fillRect(x, y, ww, hh * 0.35);
        } else {
          g.fillStyle = 'rgba(120,160,200,0.12)';
          g.fillRect(x, y, ww * 0.45, hh);
        }
        g.fillStyle = frame;
        g.fillRect(x + ww / 2 - 1, y, 2, hh);
      }
    }
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, repeat });
  return new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.86, metalness: 0.05 });
}

export function glowSign(text, { fg = '#ffb066', bg = '#0d1117', border = null, w = 512, h = 160, size = 82, sub = '', intensity = 1.4 } = {}) {
  const tex = canvasTexture(w, h, (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (border) { g.strokeStyle = border; g.lineWidth = 8; g.strokeRect(8, 8, W - 16, H - 16); }
    g.fillStyle = fg;
    g.font = `700 ${size}px Bahnschrift, "Arial Narrow", Arial, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, W / 2, sub ? H * 0.42 : H * 0.52);
    if (sub) {
      g.font = `600 ${Math.round(size * 0.28)}px Arial, sans-serif`;
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.fillText(sub, W / 2, H * 0.8);
    }
  });
  return new THREE.MeshStandardMaterial({ map: tex, color: 0x111111, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: intensity, roughness: 0.6 });
}

export function screenMaterial(draw, w = 256, h = 160) {
  const tex = canvasTexture(w, h, draw);
  return new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
}

export function addCar(b, x, z, rot, color, opts = {}) {
  const g = new THREE.Group();
  const paint = std(color, { roughness: 0.32, metalness: 0.55 });
  const glass = std(0x121b26, { roughness: 0.12, metalness: 0.65 });
  const dark = std(0x101114, { roughness: 0.85 });
  const add = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz); m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };
  add(new RoundedBoxGeometry(1.9, 0.62, 4.4, 3, 0.18), paint, 0, 0.62, 0);
  add(new RoundedBoxGeometry(1.72, 0.58, 2.25, 3, 0.2), paint, 0, 1.17, 0.12);
  add(new RoundedBoxGeometry(1.6, 0.42, 2.05, 2, 0.12), glass, 0, 1.2, 0.12);
  add(new RoundedBoxGeometry(1.94, 0.16, 4.46, 2, 0.06), dark, 0, 0.35, 0);
  for (const sx of [-1, 1]) {
    for (const sz of [-1.35, 1.35]) add(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 18), dark, sx * 0.93, 0.36, sz, 0, 0, Math.PI / 2);
    add(new RoundedBoxGeometry(0.36, 0.14, 0.06, 2, 0.03), std(opts.lightsOff ? 0x9a9a9a : 0xfff0c0, { emissive: opts.lightsOff ? 0x000000 : 0xffe0a0, emissiveIntensity: 1.2 }), sx * 0.62, 0.68, -2.2);
    add(new RoundedBoxGeometry(0.38, 0.12, 0.06, 2, 0.03), std(0xaa1616, { emissive: 0x660808, emissiveIntensity: 0.8 }), sx * 0.62, 0.7, 2.2);
  }
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  b.scene.add(g);
  b.colliderRotated(x, z, 1.95, 4.4, 1.45, rot, { tag: 'car' });
  return g;
}

// Curved, ringed palm trunk with feathered alpha-textured fronds.
export function addPalm(b, x, z, scale = 1, { collide = true } = {}) {
  const g = new THREE.Group();
  const tint = 0.84 + Math.floor(b.rng() * 4) * 0.07;
  const trunkMat = natureMat('bark', new THREE.Color(0.86 * tint, 0.74 * tint, 0.58 * tint).getHex());
  const ringMat = std(0x584430, { roughness: 0.95 });
  const leafMat = natureMat('frond', new THREE.Color(0.86 * tint, 0.95 * tint, 0.8 * tint).getHex());
  const deadMat = natureMat('frond', 0xa07a48);
  // Gently curving trunk built from ringed segments with a root flare.
  const leanX = (b.rng() - 0.5) * 0.9, leanZ = (b.rng() - 0.5) * 0.9;
  const segs = 8;
  const segH = 0.74 * scale;
  let px = 0, pz = 0;
  const base = new THREE.Mesh(new THREE.ConeGeometry(0.42 * scale, 0.55 * scale, 10), trunkMat);
  base.position.y = 0.27 * scale; base.castShadow = true; g.add(base);
  for (let i = 0; i < segs; i++) {
    const t = i / (segs - 1);
    px = leanX * t * t * scale * 0.55; pz = leanZ * t * t * scale * 0.55;
    const rBot = (0.25 - t * 0.085) * scale, rTop = (0.235 - t * 0.085) * scale;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH * 1.04, 10), trunkMat);
    seg.position.set(px, (0.12 + t * (segs * segH)) * scale + segH * 0.5, pz);
    seg.rotation.z = -leanX * t * 0.22; seg.rotation.x = leanZ * t * 0.22;
    seg.castShadow = true; g.add(seg);
    // Raised leaf-scar ring at each joint.
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(rBot * 1.07, rBot * 0.99, 0.1 * scale, 10), ringMat);
    ring.position.set(px, (0.12 + t * (segs * segH)) * scale, pz);
    ring.rotation.z = seg.rotation.z; ring.rotation.x = seg.rotation.x; g.add(ring);
  }
  const topY = (0.12 + segs * segH) * scale;
  const tx = leanX * scale * 0.55, tz = leanZ * scale * 0.55;
  // Crown base / fruit cluster.
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.26 * scale, 10, 8), std(0x5b6b3a, { roughness: 0.9 }));
  crown.position.set(tx, topY + 0.02 * scale, tz); crown.scale.y = 0.75; crown.castShadow = true; g.add(crown);
  // Fronds: bent alpha planes radiating from the crown, arching outward and down.
  const frondGeo = (len, width) => {
    const geo = new THREE.PlaneGeometry(width, len, 2, 10);
    geo.translate(0, len / 2, 0);
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const yy = pa.getY(i) / len; // 0 at base, 1 at tip
      pa.setZ(i, pa.getZ(i) - yy * yy * len * 0.28);
      pa.setX(i, pa.getX(i) * (1 - yy * 0.72));
    }
    geo.computeVertexNormals();
    return geo;
  };
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + b.rng() * 0.25;
    const len = (2.7 + b.rng() * 0.75) * scale;
    const isOld = i < 2;
    const m = new THREE.Mesh(frondGeo(len, (isOld ? 0.4 : 0.62) * scale), isOld ? deadMat : leafMat);
    m.position.set(tx, topY + 0.06 * scale, tz);
    m.rotation.order = 'YXZ';
    m.rotation.y = a;
    m.rotation.x = isOld ? 1.48 : 0.48 + b.rng() * 0.55;
    m.castShadow = true; m.receiveShadow = false;
    g.add(m);
  }
  // Coconuts tucked under the crown.
  for (let i = 0; i < 4; i++) {
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.13 * scale, 10, 8), std(0x4b3420, { roughness: 0.9 }));
    nut.position.set(tx + Math.cos(i * 1.6) * 0.2 * scale, topY - 0.18 * scale, tz + Math.sin(i * 1.6) * 0.2 * scale);
    nut.scale.y = 1.12; nut.castShadow = true; g.add(nut);
  }
  g.position.set(x, 0, z);
  b.scene.add(g);
  if (collide) b.addCollider(x, z, 0.62 * scale, 0.62 * scale, 4, { tag: 'palm' });
  return g;
}

export function addUmbrella(b, x, z, color = 0xe35d4f, rot = 0) {
  const g = new THREE.Group();
  const metal = std(0xd8d5cd, { roughness: 0.45, metalness: 0.45 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.055, 2.45, 10), metal);
  pole.position.y = 1.22; pole.castShadow = true; g.add(pole);
  // Weighted base.
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.1, 14), std(0x4b4f55, { roughness: 0.7, metalness: 0.2 }));
  base.position.y = 0.05; base.castShadow = true; g.add(base);
  const cMat = std(color, { roughness: 0.82, side: THREE.DoubleSide });
  const cMat2 = std(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.28).getHex(), { roughness: 0.82, side: THREE.DoubleSide });
  // Canopy built from 8 fabric gores so the alternating panels read clearly.
  const gores = 8;
  for (let i = 0; i < gores; i++) {
    const a = (i / gores) * Math.PI * 2;
    const geo = new THREE.ConeGeometry(1.76, 0.6, 4, 1, true, -Math.PI / gores, Math.PI * 2 / gores);
    const p = new THREE.Mesh(geo, i % 2 ? cMat2 : cMat);
    p.position.y = 2.52; p.rotation.y = a; p.castShadow = true; g.add(p);
    // Rib under each seam.
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.76, 5), metal);
    rib.position.set(Math.sin(a) * 0.86, 2.47, Math.cos(a) * 0.86);
    rib.rotation.z = Math.PI / 2; rib.rotation.y = a - Math.PI / 2; rib.rotation.x = 0;
    rib.rotation.set(0, a, Math.PI / 2 - 0.33);
    g.add(rib);
    // Scalloped valance panel along the rim.
    const val = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.2), i % 2 ? cMat : cMat2);
    val.position.set(Math.sin(a) * 1.66, 2.13, Math.cos(a) * 1.66);
    val.rotation.y = a; g.add(val);
  }
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), metal);
  cap.position.y = 2.83; g.add(cap);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.73, 0.032, 6, 30), std(0xf2ede2, { roughness: 0.8 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 2.225; g.add(ring);
  // Striped towel.
  const light = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.6).getHex();
  const towel = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.1), std(light, { roughness: 0.95, side: THREE.DoubleSide }));
  towel.rotation.x = -Math.PI / 2; towel.rotation.z = 0.1; towel.position.set(1.2, 0.035, 0.3); towel.receiveShadow = true; g.add(towel);
  for (const oy of [-0.72, 0.72]) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.16), std(color, { roughness: 0.95, side: THREE.DoubleSide }));
    stripe.rotation.x = -Math.PI / 2; stripe.rotation.z = 0.1;
    stripe.position.set(1.2 + Math.sin(0.1) * oy, 0.04, 0.3 + Math.cos(0.1) * oy);
    g.add(stripe);
  }
  g.position.set(x, 0, z); g.rotation.y = rot;
  b.scene.add(g);
  return g;
}

// Fallen textured log with growth-ring end caps, moss and broken branch stubs.
export function addLog(b, x, z, len, rot, y = 0.42) {
  const g = new THREE.Group();
  const tint = 0.84 + Math.floor(b.rng() * 3) * 0.08;
  const bark = natureMat('bark', new THREE.Color(0.8 * tint, 0.72 * tint, 0.62 * tint).getHex());
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, len, 16, 3), bark);
  trunk.rotation.z = Math.PI / 2; trunk.castShadow = true; trunk.receiveShadow = true; g.add(trunk);
  const ringTex = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#c9a877'; ctx.fillRect(0, 0, w, h);
    for (let r = 6; r < 62; r += 6 + (r % 3)) {
      ctx.strokeStyle = `rgba(112,78,44,${0.35 + Math.random() * 0.3})`;
      ctx.lineWidth = 1.2 + Math.random() * 1.4;
      ctx.beginPath(); ctx.ellipse(w / 2, h / 2, r, r * 0.92, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(70,45,25,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.lineTo(w / 2 + 26, h / 2 - 18); ctx.stroke();
  });
  const capMat = new THREE.MeshStandardMaterial({ map: ringTex, roughness: 0.9 });
  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(sx < 0 ? 0.4 : 0.45, 20), capMat);
    cap.position.x = sx * (len / 2 + 0.006); cap.rotation.y = sx * Math.PI / 2; g.add(cap);
  }
  // Raised bark ridges for silhouette texture.
  for (let i = 0; i < 5; i++) {
    const a = b.rng() * 6.28, yy = (b.rng() - 0.5) * 0.55;
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, len * (0.4 + b.rng() * 0.45), 5), bark);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set((b.rng() - 0.5) * len * 0.3, Math.cos(a) * 0.4 + yy * 0.1, Math.sin(a) * 0.4 + yy * 0.1);
    g.add(ridge);
  }
  // Moss patches on the upper side.
  const mossMat = std(0x496b35, { roughness: 0.96 });
  for (let i = 0; i < 4; i++) {
    const moss = new THREE.Mesh(new THREE.SphereGeometry(0.18 + b.rng() * 0.12, 8, 6), mossMat);
    moss.scale.set(1.5, 0.35, 1.1);
    moss.position.set((b.rng() - 0.5) * len * 0.65, 0.3, (b.rng() - 0.5) * 0.28);
    g.add(moss);
  }
  // Snapped branch stubs.
  for (const [ox, rz] of [[len * 0.15, -0.5], [-len * 0.22, 0.7]]) {
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.14, 0.85, 8), bark);
    stub.position.set(ox, 0.58, 0.1); stub.rotation.z = rz; stub.rotation.x = 0.3; stub.castShadow = true; g.add(stub);
  }
  g.position.set(x, y, z); g.rotation.y = rot;
  b.scene.add(g);
  b.colliderRotated(x, z, len + 0.3, 0.95, 0.85, rot, { tag: 'log' });
}

// Ribbed saguaro-style cactus with areoles, spines and layered blossoms.
export function addCactus(b, x, z, scale = 1) {
  const tint = 0.88 + b.rng() * 0.22;
  const mat = std(new THREE.Color(0x3f6f3c).multiplyScalar(tint).getHex(), { roughness: 0.86 });
  const mat2 = std(new THREE.Color(0x4d8147).multiplyScalar(tint).getHex(), { roughness: 0.86 });
  const spineMat = std(0xd9d2b4, { roughness: 0.8 });
  const g = new THREE.Group();
  const ribs = 9;
  const ribbed = (geo, r) => {
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const vx = pa.getX(i), vz = pa.getZ(i);
      const ang = Math.atan2(vz, vx);
      const k = 1 + 0.085 * Math.cos(ang * ribs);
      pa.setX(i, vx * k); pa.setZ(i, vz * k);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const addSeg = (r, len, px, py, pz, rotZ = 0, m = mat) => {
    const geo = ribbed(new THREE.CapsuleGeometry(r * scale, len * scale, 5, ribs * 2), r * scale);
    const c = new THREE.Mesh(geo, m);
    c.position.set(px * scale, py * scale, pz * scale); c.rotation.z = rotZ; c.castShadow = true; g.add(c);
    // Areole spines along the rib crests.
    const nSp = Math.round(len * 7);
    for (let i = 0; i < nSp; i++) {
      const yy = (i / Math.max(1, nSp - 1) - 0.5) * len * scale;
      const side = i % 2 ? 1 : -1;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.016 * scale, 0.11 * scale, 4), spineMat);
      sp.position.set(px * scale + side * r * scale * 1.02, py * scale + yy, pz * scale + ((i * 37) % 5 - 2) * 0.03 * scale);
      sp.rotation.z = -side * Math.PI / 2; g.add(sp);
    }
    return c;
  };
  addSeg(0.3, 2.25, 0, 1.4, 0);
  addSeg(0.18, 0.66, -0.51, 1.58, 0, 0.95, mat2);
  addSeg(0.17, 0.82, -0.82, 2.03, 0, 0, mat2);
  addSeg(0.17, 0.52, 0.48, 1.28, 0.05, -0.95);
  addSeg(0.16, 0.58, 0.76, 1.66, 0.05, 0, mat);
  // Layered blossoms on the crown.
  for (let c = 0; c < 3; c++) {
    const col = c % 2 ? 0xe6a04a : 0xdb6a7c;
    const petalMat = std(col, { roughness: 0.65 });
    const cx = (b.rng() - 0.5) * 0.26 * scale, cz = (b.rng() - 0.5) * 0.26 * scale;
    const cy = (2.86 + b.rng() * 0.1) * scale;
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.ConeGeometry(0.055 * scale, 0.2 * scale, 5), petalMat);
      petal.position.set(cx + Math.cos(a) * 0.09 * scale, cy, cz + Math.sin(a) * 0.09 * scale);
      petal.rotation.z = -Math.cos(a) * 0.9; petal.rotation.x = Math.sin(a) * 0.9;
      g.add(petal);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.055 * scale, 8, 6), std(0xf3d27a, { roughness: 0.6 }));
    core.position.set(cx, cy + 0.03 * scale, cz); g.add(core);
  }
  g.position.set(x, 0, z);
  b.scene.add(g);
  b.addCollider(x, z, 0.8 * scale, 0.8 * scale, 2.4 * scale, { tag: 'cactus' });
  return g;
}

export function addTombstone(b, x, z, rot, variant = 0, stoneMat) {
  const m = stoneMat || std(0x70757b, { roughness: 0.95 });
  if (variant === 1) {
    // Cross.
    b.rbox(x, 0, z, 0.26, 1.65, 0.24, m, { rotY: rot, collide: true });
    b.rbox(x, 1.15, z, 0.95, 0.24, 0.24, m, { rotY: rot, collide: false, nav: false });
    b.box(x, 0, z, 1.0, 0.18, 0.52, std(0x55595e), { rotY: rot, collide: true, nav: false });
  } else if (variant === 2) {
    // Tall obelisk.
    b.box(x, 0, z, 0.72, 0.22, 0.72, std(0x55595e), { rotY: rot, collide: true });
    b.box(x, 0.22, z, 0.56, 1.8, 0.56, m, { rotY: rot, collide: false, nav: false });
    b.cylinder(x, 2.02, z, 0.02, 0.42, 0.42, m, { collide: false, nav: false, seg: 4, cast: false });
  } else {
    // Rounded headstone.
    b.box(x, 0, z, 1.08, 0.18, 0.5, std(0x54585d), { rotY: rot, collide: true, nav: false });
    b.rbox(x, 0.18, z, 0.9, 1.22, 0.26, m, { rotY: rot, collide: true, r: 0.18 });
    b.rbox(x, 1.22, z, 0.66, 0.34, 0.26, m, { rotY: rot, collide: false, nav: false, r: 0.16 });
  }
  // Faint carved plate.
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.36), std(0x4e5359, { roughness: 0.8 }));
  plate.position.set(x - Math.sin(rot) * 0.135, variant === 1 ? 0.85 : 0.98, z - Math.cos(rot) * 0.135);
  plate.rotation.y = rot;
  b.scene.add(plate);
}

export function addBed(b, x, z, rot, mats) {
  const frame = mats?.frame || std(0x8c949b, { roughness: 0.4, metalness: 0.6 });
  const sheet = mats?.sheet || std(0xd9ddd7, { roughness: 0.9 });
  const dark = std(0x1c2024, { roughness: 0.6, metalness: 0.4 });
  b.rbox(x, 0.3, z, 0.98, 0.16, 2.05, frame, { rotY: rot, collide: true, r: 0.05 });
  b.rbox(x, 0.44, z, 0.92, 0.2, 1.95, sheet, { rotY: rot, collide: false, nav: false, r: 0.08 });
  // Pillow + folded blanket in local offset rotated by rot.
  const c = Math.cos(rot), s = Math.sin(rot);
  const local = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const [px, pz] = local(0, -0.66);
  b.rbox(px, 0.62, pz, 0.62, 0.15, 0.38, std(0xe8ebe6, { roughness: 0.9 }), { rotY: rot, collide: false, nav: false, r: 0.07 });
  const [bx, bz] = local(0, 0.4);
  b.rbox(bx, 0.6, bz, 0.94, 0.1, 0.85, std(0x8aa39c, { roughness: 0.95 }), { rotY: rot, collide: false, nav: false, r: 0.04 });
  // Head/foot boards.
  const [hx, hz] = local(0, -1.05);
  b.rbox(hx, 0.32, hz, 1.02, 0.85, 0.08, frame, { rotY: rot, collide: false, nav: false, r: 0.03 });
  const [fx, fz] = local(0, 1.05);
  b.rbox(fx, 0.32, fz, 1.0, 0.55, 0.07, frame, { rotY: rot, collide: false, nav: false, r: 0.03 });
  // Wheels.
  for (const [lx, lz] of [[-0.42, -0.82], [0.42, -0.82], [-0.42, 0.82], [0.42, 0.82]]) {
    const [wx, wz] = local(lx, lz);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 10), dark);
    wheel.position.set(wx, 0.11, wz); wheel.rotation.z = Math.PI / 2; wheel.rotation.y = rot; wheel.castShadow = true;
    b.scene.add(wheel);
  }
}

export function addDesk(b, x, z, rot, opts = {}) {
  const top = opts.top || std(0x2b2f38, { roughness: 0.5, metalness: 0.2 });
  const body = opts.body || std(0x3b3f4a, { roughness: 0.75, metalness: 0.15 });
  const metal = std(0x9aa2ad, { roughness: 0.35, metalness: 0.7 });
  const dark = std(0x0c0f14, { roughness: 0.4, metalness: 0.3 });
  const g = new THREE.Group();
  const add = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };
  add(new RoundedBoxGeometry(3.3, 0.1, 1.45, 2, 0.04), top, 0, 0.86, 0);
  add(new RoundedBoxGeometry(3.1, 0.74, 0.12, 2, 0.03), body, 0, 0.43, 0.52);
  for (const sx of [-1, 1]) add(new RoundedBoxGeometry(0.45, 0.82, 1.25, 2, 0.03), body, sx * 1.35, 0.42, 0);
  const screens = opts.screens || [];
  [-0.86, 0.0, 0.86].forEach((ox, i) => {
    add(new RoundedBoxGeometry(0.7, 0.42, 0.05, 2, 0.02), dark, ox, 1.2, 0.18, 0.03);
    add(new THREE.BoxGeometry(0.06, 0.3, 0.06), metal, ox, 1.0, 0.16);
    add(new RoundedBoxGeometry(0.26, 0.02, 0.18, 2, 0.01), dark, ox, 0.86, 0.16);
    const sm = screens[i % screens.length];
    if (sm) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.35), sm);
      p.position.set(ox, 1.2, 0.149); p.rotation.y = Math.PI; g.add(p);
    }
  });
  // Office chair behind the desk.
  add(new RoundedBoxGeometry(0.58, 0.1, 0.58, 2, 0.05), std(0x171a20, { roughness: 0.8 }), 0, 0.55, 1.08);
  add(new RoundedBoxGeometry(0.56, 0.72, 0.09, 2, 0.04), std(0x171a20, { roughness: 0.8 }), 0, 0.95, 1.36, -0.08);
  add(new THREE.CylinderGeometry(0.05, 0.05, 0.45, 8), metal, 0, 0.28, 1.08);
  add(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 12), metal, 0, 0.05, 1.08);
  g.position.set(x, 0, z); g.rotation.y = rot;
  b.scene.add(g);
  b.colliderRotated(x, z, 3.4, 1.5, 1.1, rot, { tag: 'desk' });
  return g;
}

export function addRobot(b, x, z, accent = 0x4fd8ff, variant = 0) {
  const shell = std(0xb9c2cc, { roughness: 0.3, metalness: 0.75 });
  const darkM = std(0x1b2028, { roughness: 0.4, metalness: 0.6 });
  const glow = std(accent, { emissive: accent, emissiveIntensity: 1.8, roughness: 0.3 });
  const g = new THREE.Group();
  const add = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m;
  };
  // Pedestal included in the group.
  add(new THREE.CylinderGeometry(1.25, 1.4, 0.8, 24), darkM, 0, 0.4, 0);
  add(new THREE.TorusGeometry(1.27, 0.045, 8, 36), glow, 0, 0.82, 0, Math.PI / 2);
  if (variant === 0) {
    // Humanoid android.
    add(new RoundedBoxGeometry(0.9, 1.1, 0.55, 3, 0.2), shell, 0, 1.95, 0);
    add(new RoundedBoxGeometry(0.72, 0.82, 0.5, 3, 0.2), darkM, 0, 1.05, 0);
    add(new RoundedBoxGeometry(0.56, 0.52, 0.52, 3, 0.22), shell, 0, 2.82, 0);
    add(new RoundedBoxGeometry(0.44, 0.14, 0.06, 2, 0.04), glow, 0, 2.86, -0.26);
    for (const sx of [-1, 1]) {
      add(new THREE.SphereGeometry(0.28, 16, 12), shell, sx * 0.64, 2.3, 0);
      add(new THREE.CapsuleGeometry(0.15, 0.7, 5, 12), shell, sx * 0.72, 1.8, -0.05, 0.2, 0, sx * -0.12);
      add(new THREE.CapsuleGeometry(0.12, 0.35, 5, 12), darkM, sx * 0.76, 1.28, -0.22, 0.8, 0, 0);
      add(new THREE.CapsuleGeometry(0.2, 0.5, 5, 12), shell, sx * 0.27, 0.72, 0);
      add(new THREE.CapsuleGeometry(0.17, 0.45, 5, 12), darkM, sx * 0.27, 0.45, 0);
    }
  } else if (variant === 1) {
    // Quadruped robot dog.
    add(new RoundedBoxGeometry(0.9, 0.6, 1.7, 3, 0.2), shell, 0, 1.6, 0);
    add(new RoundedBoxGeometry(0.62, 0.5, 0.62, 3, 0.18), darkM, 0, 1.55, -1.1);
    add(new RoundedBoxGeometry(0.46, 0.12, 0.06, 2, 0.04), glow, 0, 1.6, -1.42);
    for (const sx of [-1, 1]) {
      for (const sz of [-0.6, 0.6]) {
        add(new THREE.CapsuleGeometry(0.13, 0.58, 5, 10), darkM, sx * 0.48, 1.16, sz, sz * -0.3, 0, sx * 0.15);
        add(new THREE.CapsuleGeometry(0.11, 0.55, 5, 10), shell, sx * 0.56, 0.55, sz + (sz < 0 ? -0.12 : 0.12), 0.15, 0, 0);
      }
    }
    add(new THREE.CapsuleGeometry(0.07, 0.5, 5, 8), darkM, 0, 1.75, 1.05, 1.1, 0, 0);
  } else {
    // Industrial robot arm.
    add(new THREE.CylinderGeometry(0.55, 0.65, 0.5, 20), shell, 0, 1.05, 0);
    add(new THREE.CapsuleGeometry(0.28, 1.5, 5, 14), shell, 0.35, 2.0, 0, 0, 0, -0.45);
    add(new THREE.SphereGeometry(0.34, 16, 12), darkM, 0.85, 2.7, 0);
    add(new THREE.CapsuleGeometry(0.22, 1.4, 5, 14), shell, 1.35, 2.65, 0, 0, 0, -1.2);
    add(new THREE.SphereGeometry(0.27, 16, 12), glow, 2.05, 2.45, 0);
    add(new THREE.CapsuleGeometry(0.08, 0.7, 5, 8), darkM, 0.2 + 0.0, 1.9, 0.45, 0.9, 0, -0.4);
  }
  g.position.set(x, 0, z);
  g.rotation.y = b.rng() * Math.PI * 2;
  b.scene.add(g);
  b.addCollider(x, z, 2.4, 2.4, 3.4, { tag: 'exhibit' });
  return g;
}

export function addIndoorShell(b, { ceilH = 8, wallMat, ceilMat, wainscot = null, wainH = 1.3 }) {
  const { half, scene } = b;
  const e = half + 0.9, t = 1.4, span = half * 2 + 4;
  b.box(0, ceilH, 0, span, 0.4, span, ceilMat, { collide: false, cast: false, receive: false });
  b.box(-e, 0, 0, t, ceilH, span, wallMat, { collide: true, cast: false });
  b.box(e, 0, 0, t, ceilH, span, wallMat, { collide: true, cast: false });
  b.box(0, 0, -e, span, ceilH, t, wallMat, { collide: true, cast: false });
  b.box(0, 0, e, span, ceilH, t, wallMat, { collide: true, cast: false });
  if (wainscot) {
    const inner = half + 0.18;
    b.box(0, 0, -inner, span, wainH, 0.12, wainscot, { collide: false, cast: false });
    b.box(0, 0, inner, span, wainH, 0.12, wainscot, { collide: false, cast: false });
    b.box(-inner, 0, 0, 0.12, wainH, span, wainscot, { collide: false, cast: false });
    b.box(inner, 0, 0, 0.12, wainH, span, wainscot, { collide: false, cast: false });
  }
  // Exposed roof beams for depth.
  const beamMat = std(0x1c2026, { roughness: 0.6, metalness: 0.35 });
  for (let z = -half + 8; z <= half - 8; z += 14) {
    b.box(0, ceilH - 0.38, z, span, 0.38, 0.42, beamMat, { collide: false, cast: false, receive: false });
  }
  // Fill the shell interior with a faint ground-level closure plane so sky never peeks under walls.
  return scene;
}

export function addCeilingPanel(b, x, y, z, w, d, color = 0xfff2dd, opts = {}) {
  const mat = std(color, { emissive: color, emissiveIntensity: opts.intensity ?? 2.4, roughness: 0.4 });
  const m = b.box(x, y, z, w, 0.06, d, mat, { collide: false, cast: false, receive: false });
  if (opts.cage !== false) {
    const frame = std(0x23272d, { roughness: 0.5, metalness: 0.5 });
    b.box(x, y - 0.02, z, w + 0.16, 0.11, 0.12, frame, { collide: false, cast: false, receive: false });
    b.box(x, y - 0.02, z, 0.12, 0.11, d + 0.16, frame, { collide: false, cast: false, receive: false });
  }
  return m;
}

export function addGlassPanel(b, x, z, w, d, h, rotY = 0, frameColor = 0x8d96a3) {
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9ac4dd, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.26, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
  b.box(x, 0, z, w, h, d, glass, { rotY, collide: true, cast: false, receive: false, tag: 'glass' });
  const frame = std(frameColor, { roughness: 0.35, metalness: 0.7 });
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const isAlongX = w >= d;
  const fw = isAlongX ? w : 0.1, fd = isAlongX ? 0.1 : d;
  for (const ox of isAlongX ? [-w / 2, 0, w / 2] : [0]) {
    for (const oz of isAlongX ? [0] : [-d / 2, 0, d / 2]) {
      const px = x + ox * c + oz * s, pz = z - ox * s + oz * c;
      b.box(px, 0, pz, isAlongX ? 0.09 : 0.14, h, isAlongX ? 0.14 : 0.09, frame, { rotY, collide: false, cast: false, receive: false });
    }
  }
  // Top and bottom rails.
  b.box(x, h - 0.01, z, w, 0.09, d, frame, { rotY, collide: false, cast: false, receive: false });
  b.box(x, 0, z, w, 0.12, d === 0.14 ? 0.16 : d, frame, { rotY, collide: false, cast: false, receive: false });
}
