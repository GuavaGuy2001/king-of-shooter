// Forest, beach, desert and park locations.

import * as THREE from 'three';
import { makeGroundTexture, addPine, addLeafTree, addRock, addLampPost, addCrate, addBush, addGrassTuft, addFern, addFlowerClump, addPebbles } from '../world.js';
import { std, canvasTexture, addPalm, addUmbrella, addLog, addCactus, glowSign } from '../mapkit.js';

function signPlane(b, mat, x, y, z, w, h, rotY = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.y = rotY; b.scene.add(m); return m;
}

// Places ground detail on open spots only (never inside colliders or spawns).
function scatterOpen(b, count, fn, margin = 0.45) {
  let placed = 0, tries = 0;
  while (placed < count && tries < count * 9) {
    tries++;
    const x = b.rand(-b.half + 2, b.half - 2), z = b.rand(-b.half + 2, b.half - 2);
    if (Math.abs(x) < 10 && Math.abs(z) > b.half - 12) continue;
    if (b.colliders.some((c) => x > c.minX - margin && x < c.maxX + margin && z > c.minZ - margin && z < c.maxZ + margin)) continue;
    fn(x, z); placed++;
  }
}

// ---------------------------------------------------------------------------
export function buildForest(b, def) {
  const half = b.half;
  b.ground('grass', 0xd9e6cf, 120);
  b.surface = 'grass';
  // Worn dirt clearings.
  const dirt = new THREE.MeshStandardMaterial({ color: 0x6f6247, roughness: 1, transparent: true, opacity: 0.72 });
  [[0, 2, 11, 8], [-22, -16, 8, 6], [14, 20, 9, 6], [26, -10, 7, 5]].forEach(([x, z, w, d]) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 24), dirt);
    m.scale.set(w, d, 1); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); b.scene.add(m);
  });
  const trunk = std(0x4a3626, { roughness: 0.96 });
  const leaf1 = std(0x224a2c, { roughness: 0.93 });
  const leaf2 = std(0x2f5c36, { roughness: 0.93 });
  const leafOpts = { trunkMat: trunk, leafMat: leaf1, leafMat2: leaf2 };
  // Perimeter forest wall.
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + 0.08;
    const r = half + 5 + b.rng() * 4;
    addPine(b, Math.cos(a) * r, Math.sin(a) * r, 1.45 + b.rng() * 0.65, { ...leafOpts, collide: false });
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.24;
    const r = half + 11 + b.rng() * 5;
    const wrap = (m) => { const mesh = m; return mesh; };
    addPine(b, Math.cos(a) * r, Math.sin(a) * r, 1.9 + b.rng() * 0.5, leafOpts);
  }
  // Interior pines.
  const pines = [[-19, -32, 1.15], [-31, -22, 1.3], [-25, 8, 1.2], [-35, 23, 1.1], [-14, 27, 1.2], [5, 24, 1.05], [22, 31, 1.2], [34, 24, 1.25], [29, 7, 1.15], [38, -9, 1.25], [25, -25, 1.1], [13, -35, 1.25], [-5, -24, 1.05], [-15, -16, 1.18], [17, -10, 1.1], [-8, 8, 1.2], [10, 5, 1.0], [31, -41, 1.2], [-33, -40, 1.25], [-43, 2, 1.3], [44, 7, 1.2], [-41, 40, 1.2], [42, 40, 1.2], [-27, -5, 0.95], [21, 17, 0.95], [-20, 36, 1.0]];
  for (const [x, z, s] of pines) addPine(b, x, z, s, leafOpts);
  // Outer trees get no colliders (already outside play bounds).
  for (const child of b.colliders) {
    if (child.tag === 'tree' && (Math.abs((child.minX + child.maxX) / 2) > half - 1 || Math.abs((child.minZ + child.maxZ) / 2) > half - 1)) child.nav = false;
  }
  // Rocks.
  const rockMat = std(0x666a69, { roughness: 0.95 });
  const rockMat2 = std(0x74716a, { roughness: 0.95 });
  [[-12, 13, 1.7, 0], [16, 21, 1.4, 1], [32, -17, 1.8, 0], [-29, -29, 1.7, 1], [6, -31, 1.5, 0], [-39, 12, 1.9, 1], [27, 38, 1.5, 0], [-2, 37, 1.3, 1], [42, -28, 1.7, 0], [-44, -18, 1.8, 1], [14, -18, 1.2, 1], [-17, 4, 1.1, 0]].forEach(([x, z, r, m]) => addRock(b, x, z, r, m ? rockMat2 : rockMat));
  // Fallen logs.
  addLog(b, 1, 15, 6.2, 0.28);
  addLog(b, -23, -12, 5.4, 1.05, 0.46);
  addLog(b, 27, -5, 6.4, 0.78, 0.44);
  addLog(b, -37, 32, 5.0, -0.4);
  // Ranger cabin (-34,-26).
  const wood = std(0x5b3e28, { roughness: 0.92 });
  const woodD = std(0x3a281a, { roughness: 0.92 });
  const roof = std(0x2c2a28, { roughness: 0.88 });
  b.box(-34, 0.05, -26, 8.2, 3.4, 7.2, wood, { collide: true, tag: 'cabin' });
  for (let i = 0; i < 6; i++) b.box(-34, 0.25 + i * 0.55, -22.36, 8.3, 0.07, 0.08, woodD, { collide: false, cast: false });
  const roofS = new THREE.Mesh(new THREE.ConeGeometry(6.6, 2.3, 4), roof);
  roofS.position.set(-34, 4.55, -26); roofS.rotation.y = Math.PI / 4; roofS.castShadow = true; b.scene.add(roofS);
  b.box(-34, 0, -22.34, 1.2, 2.15, 0.12, woodD, { collide: false, nav: false });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), std(0xffd58a, { emissive: 0xffb55e, emissiveIntensity: 1.5 }));
  win.position.set(-31.6, 1.9, -22.34); b.scene.add(win);
  for (const ox of [-2.2, 2.2]) b.box(-34 + ox, 0, -22.2, 0.18, 3.3, 0.18, woodD, { collide: false, cast: false });
  b.pointLight(-32, 2.6, -21, 0xffbf78, 20, 14, { flicker: 0.1, speed: 5 });
  // Second hut (34,34).
  b.box(34, 0.05, 34, 6.2, 3.0, 6.0, wood, { collide: true, tag: 'cabin' });
  const roof2 = new THREE.Mesh(new THREE.ConeGeometry(5.2, 1.9, 4), std(0x4a3d30, { roughness: 0.9 }));
  roof2.position.set(34, 4.0, 34); roof2.rotation.y = Math.PI / 4; roof2.castShadow = true; b.scene.add(roof2);
  b.box(34, 0, 31.0, 1.1, 2.0, 0.12, woodD, { collide: false, nav: false });
  const win2 = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.9), std(0xffd58a, { emissive: 0xffb55e, emissiveIntensity: 1.4 }));
  win2.position.set(36.1, 1.8, 30.98); win2.rotation.y = Math.PI; b.scene.add(win2);
  // Supply crates near clearings.
  const crateMat = std(0x6d4c30, { roughness: 0.9 });
  [[8, 28, 1.7], [9.6, 28.5, 1.4], [-12, -4, 1.8], [20, -38, 1.6], [-38, 4, 1.7]].forEach(([x, z, s]) => addCrate(b, x, z, s, crateMat, { trim: woodD }));
  // Ground cover: layered bushes, crossed grass tufts, ferns and wildflowers.
  scatterOpen(b, 26, (x, z) => addBush(b, x, z, 0.8 + b.rng() * 0.65, { greens: [0x35602f, 0x426f37, 0x2c5228] }), 0.9);
  scatterOpen(b, 95, (x, z) => addGrassTuft(b, x, z, { h: 0.42, w: 0.72, color: 0xe2edd4 }), 0.3);
  scatterOpen(b, 34, (x, z) => addFern(b, x, z, 0.75 + b.rng() * 0.5, {}), 0.5);
  scatterOpen(b, 14, (x, z) => addFlowerClump(b, x, z, { count: 5, radius: 0.7, colors: [0xe8e4d2, 0xf0c95a, 0xc79adf] }), 0.6);
  // A few tall dead snags for silhouette.
  const snagMat = std(0x3d342b, { roughness: 0.95 });
  for (const [x, z, s] of [[-44, -36, 1.1], [44, -40, 1.2], [8, -46, 1.0], [-8, 46, 1.15]]) {
    b.cylinder(x, 0, z, 0.16 * s, 0.34 * s, 6.5 * s, snagMat, { collide: false, seg: 8 });
    b.cylinder(x + 0.7, 4.2 * s, z, 0.07, 0.14, 2.6 * s, snagMat, { collide: false, seg: 7 }).rotation.z = -0.85;
  }
  // Pebbles and small stones around the rock outcrops.
  const stone = std(0x77786f, { roughness: 0.95 });
  [[-12, 13], [16, 21], [32, -17], [-29, -29], [6, -31], [-39, 12], [14, -18]].forEach(([x, z]) => addPebbles(b, x, z, 7, { mat: stone, radius: 3.2, size: 0.16 }));
  b.setSpawns([[-7, half - 8], [-3.5, half - 8], [0, half - 8], [3.5, half - 8], [7, half - 8]], [[-7, -half + 8], [-3.5, -half + 8], [0, -half + 8], [3.5, -half + 8], [7, -half + 8]]);
  b.thumbnail = { pos: new THREE.Vector3(28, 22, half + 24), look: new THREE.Vector3(0, 3, -3), fov: 56 };
}

// ---------------------------------------------------------------------------
function foamTexture() {
  return canvasTexture(64, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const y = (i / 26) * h + Math.random() * 8;
      g.strokeStyle = `rgba(255,255,255,${0.35 + Math.random() * 0.55})`;
      g.lineWidth = 1.5 + Math.random() * 4;
      g.beginPath();
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * 0.26 + i) * 5);
      g.stroke();
    }
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, repeat: [1, 22] });
}

export function buildBeach(b, def) {
  const half = b.half;
  b.ground('sand', 0xffffff, 84);
  b.surface = 'sand';
  // Ocean to the east.
  const waterTex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#1f7fa3'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      g.strokeStyle = `rgba(${150 + Math.random() * 80},${220 + Math.random() * 30},${240},${0.12 + Math.random() * 0.28})`;
      g.lineWidth = 1 + Math.random() * 4;
      const y = Math.random() * h;
      g.beginPath();
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.04 + i) * 7);
      g.stroke();
    }
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, repeat: [5, 11] });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: waterTex, roughness: 0.14, metalness: 0.28, transparent: true, opacity: 0.93 });
  const water = b.plane(half + 65, 0, 132, 300, waterMat, 0.05);
  b.animators.push((dt, t) => {
    waterTex.offset.y = t * 0.018;
    waterTex.offset.x = Math.sin(t * 0.12) * 0.02;
    water.position.y = 0.055 + Math.sin(t * 0.9) * 0.05;
  });
  // Shallow shoreline band + animated foam lines.
  const shallowMat = new THREE.MeshBasicMaterial({ color: 0x7fd2de, transparent: true, opacity: 0.28, depthWrite: false });
  b.plane(half + 1.0, 0, 4.5, 220, shallowMat, 0.035);
  const foams = [];
  for (let i = 0; i < 3; i++) {
    const tex = foamTexture();
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.7, depthWrite: false });
    const f = b.plane(half - 2.8 + i * 1.8, 0, 1.3, 220, mat, 0.085 + i * 0.004);
    foams.push({ mesh: f, tex, baseX: half - 2.8 + i * 1.8, phase: i * 1.7 });
  }
  b.animators.push((dt, t) => {
    for (const f of foams) {
      f.mesh.position.x = f.baseX + Math.sin(t * 0.55 + f.phase) * 0.85;
      f.mesh.material.opacity = 0.45 + 0.35 * Math.sin(t * 0.7 + f.phase);
      f.tex.offset.y = t * 0.02;
    }
  });
  // A rocky breakwater far out.
  const wetRock = std(0x4e5458, { roughness: 0.9 });
  // Palms.
  const palms = [[-23, -27, 1.05], [-35, -13, 1.15], [-19, 11, 1.0], [-37, 24, 1.1], [-11, 33, 1.05], [15, -33, 1.1], [30, -19, 1.0], [36, 9, 1.15], [24, 27, 1.0], [-43, -37, 1.2], [12, 38, 1.05], [42, 33, 1.1], [-28, 40, 1.0], [8, -12, 0.95]];
  for (const [x, z, s] of palms) addPalm(b, x, z, s);
  // Umbrellas and towels.
  const cols = [0xe5574c, 0x2f87b8, 0xe8b445, 0x3e9a7c, 0xd97a3a, 0x8a5bb5];
  [[-24, 26, 0.4], [-34, 11, 1.2], [-16, 38, 2.0], [16, -38, 0.6], [34, -13, 2.4], [20, 14, 1.6], [38, 22, 0.2], [-40, 34, 2.8], [28, -32, 1.0], [-8, -34, 0.9], [42, -38, 2.2]].forEach(([x, z, r], i) => addUmbrella(b, x, z, cols[i % cols.length], r));
  // Rocks.
  const rocks = [[-8, 7, 1.7, 0], [13, -19, 1.8, 1], [21, 9, 1.5, 0], [-18, -22, 1.7, 1], [30, -7, 1.6, 0], [-5, 24, 1.3, 1], [8, -29, 1.4, 0], [half - 5, 24, 2.0, 1], [half - 6, -26, 2.2, 0], [half - 9, 38, 1.6, 0], [half - 4, -40, 2.4, 1]];
  const rockMat = std(0x7a7c78, { roughness: 0.95 });
  const rockMat2 = std(0x686b6a, { roughness: 0.95 });
  rocks.forEach(([x, z, r, m]) => addRock(b, x, z, r, m ? rockMat2 : rockMat));
  // Lifeguard tower (-30,-4).
  const towerMat = std(0x7aa7b8, { roughness: 0.82 });
  const wood = std(0xa88b64, { roughness: 0.9 });
  b.addCollider(-30, -4, 4.4, 4.2, 4.2, { tag: 'tower' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(-30 + sx * 1.6, 0, -4 + sz * 1.5, 0.18, 2.5, 0.18, wood, { collide: false, nav: false });
  b.box(-30, 2.4, -4, 4.0, 0.22, 3.6, wood, { collide: false, nav: false });
  b.box(-30, 2.6, -4, 3.4, 1.35, 2.9, towerMat, { collide: false, nav: false });
  b.box(-30, 2.6, -5.52, 3.4, 0.55, 0.1, std(0xf2efe6, { roughness: 0.8 }), { collide: false, nav: false, cast: false });
  b.box(-30, 2.6, -2.48, 3.4, 0.55, 0.1, std(0xf2efe6, { roughness: 0.8 }), { collide: false, nav: false, cast: false });
  const tRoof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.25, 4), std(0xd94f3f, { roughness: 0.8 }));
  tRoof.position.set(-30, 4.6, -4); tRoof.rotation.y = Math.PI / 4; tRoof.castShadow = true; b.scene.add(tRoof);
  signPlane(b, glowSign('LIFEGUARD', { fg: '#fff1cf', bg: '#8f2f27', size: 64 }), -30, 3.25, -2.4, 2.9, 0.8, 0);
  // Ramp/ladder.
  b.box(-27.8, 0, -4, 0.16, 0.16, 3.6, wood, { collide: false, nav: false }).rotation.x = 0.62;
  // Surf shack (25,36).
  const shackWood = std(0xa5855f, { roughness: 0.9 });
  b.box(25, 0, 36, 5.2, 3.0, 4.2, shackWood, { collide: true, tag: 'shack' });
  const sRoof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 1.5, 4), std(0x355d70, { roughness: 0.85 }));
  sRoof.position.set(25, 3.75, 36); sRoof.rotation.y = Math.PI / 4; sRoof.castShadow = true; b.scene.add(sRoof);
  signPlane(b, glowSign('SURF SHACK', { fg: '#ffe0a3', bg: '#244b5c', border: '#ffe0a3', size: 66 }), 25, 2.45, 33.88, 4.2, 0.85, Math.PI);
  for (let i = 0; i < 3; i++) {
    const boardMat = std([0xf2d06b, 0xe2644f, 0x62b7c9][i], { roughness: 0.45 });
    b.rbox(27.7, 0, 34.6 + i * 0.85, 0.16, 2.2, 0.55, boardMat, { collide: false, rotY: 0.25, r: 0.08 });
  }
  addCrate(b, 21.6, 33.8, 1.6, std(0x8a6c47, { roughness: 0.9 }), { trim: std(0x4a3925) });
  // Volleyball net (-4,-10).
  b.cylinder(-9.5, 0, -10, 0.07, 0.09, 2.7, std(0xdedbd2), { collide: true, navRadius: 1.2, seg: 8 });
  b.cylinder(1.5, 0, -10, 0.07, 0.09, 2.7, std(0xdedbd2), { collide: true, navRadius: 1.2, seg: 8 });
  const net = new THREE.Mesh(new THREE.PlaneGeometry(11, 0.95), std(0xe9e6dc, { roughness: 0.9, transparent: true, opacity: 0.42, side: THREE.DoubleSide }));
  net.position.set(-4, 1.8, -10); b.scene.add(net);
  b.box(-4, 2.28, -10, 11, 0.07, 0.03, std(0xf2efe6), { collide: false, cast: false, receive: false });
  // Driftwood and wooden barriers.
  addLog(b, 8, 12, 4.8, 0.55, 0.38);
  addLog(b, -16, 6, 5.2, -0.5, 0.4);
  addLog(b, 4, -22, 5.0, 0.9, 0.38);
  const barMat = std(0x8a6c4a, { roughness: 0.92 });
  [[-10, 29, 4.0, 0.1], [10, -8, 4.0, -0.15], [-32, 22, 3.8, 0.5], [22, 20, 4.0, 1.2]].forEach(([x, z, len, rot]) => {
    b.rbox(x, 0, z, len, 0.95, 0.5, barMat, { rotY: rot, collide: true, r: 0.1 });
  });
  // Dune grass, shells and pebbles across the dry sand.
  scatterOpen(b, 80, (x, z) => { if (x < half - 9) addGrassTuft(b, x, z, { h: 0.55, w: 0.78, color: 0xe3dec0, planes: 3 }); }, 0.35);
  const shellMat = std(0xd9cdb6, { roughness: 0.8 });
  for (let i = 0; i < 16; i++) {
    const x = b.rand(-half + 8, half - 7), z = b.rand(-half + 8, half - 8);
    if (b.colliders.some((c) => x > c.minX - 0.4 && x < c.maxX + 0.4 && z > c.minZ - 0.4 && z < c.maxZ + 0.4)) continue;
    addPebbles(b, x, z, 4, { mat: b.rng() > 0.5 ? shellMat : rockMat, radius: 0.7, size: 0.075 });
  }
  b.setSpawns([[-7, half - 8], [-3.5, half - 8], [0, half - 7.5], [3.5, half - 8], [7, half - 8]], [[-7, -half + 8], [-3.5, -half + 8], [0, -half + 8], [3.5, -half + 8], [7, -half + 8]]);
  b.thumbnail = { pos: new THREE.Vector3(-34, 24, half + 26), look: new THREE.Vector3(14, 1, -4), fov: 56 };
}

// ---------------------------------------------------------------------------
export function buildDesert(b, def) {
  const half = b.half;
  b.ground('desert', 0xffffff, 104);
  b.surface = 'sand';
  const sand = std(0xb58355, { roughness: 0.95 });
  const sandD = std(0x90643f, { roughness: 0.95 });
  const sandL = std(0xc79868, { roughness: 0.94 });
  const rock = std(0x9a6a48, { roughness: 0.98 });
  // Distant mesas outside the play area.
  const mesas = [[-88, -66, 40, 26, 24], [82, -74, 46, 30, 30], [-96, 40, 36, 32, 20], [92, 58, 44, 28, 26], [-10, -104, 56, 26, 32], [24, 108, 50, 28, 22]];
  for (const [x, z, w, d, h] of mesas) {
    b.box(x, 0, z, w, h, d, rock, { collide: false, cast: false, receive: false });
    b.box(x + 4, h, z - 2, w * 0.72, 3.2, d * 0.7, sandL, { collide: false, cast: false, receive: false });
  }
  // Ruined arch (north side).
  const archX = 0, archZ = -15;
  for (const sx of [-1, 1]) {
    b.cylinder(archX + sx * 4.9, 0, archZ, 1.0, 1.15, 5.7, sand, { collide: true, navRadius: 0.9, seg: 16, tag: 'ruin' });
    b.box(archX + sx * 4.9, 0, archZ, 2.6, 0.5, 2.6, sandD, { collide: true, nav: false });
    b.box(archX + sx * 4.9, 5.35, archZ, 2.4, 0.35, 2.4, sandD, { collide: false, nav: false });
  }
  b.box(archX, 5.7, archZ, 13.2, 1.3, 2.1, sand, { collide: true, nav: false, tag: 'ruin' });
  b.box(archX, 7.0, archZ, 6.0, 0.55, 2.3, sandD, { collide: false, nav: false });
  // Wall sections and pillars.
  const walls = [[-23, 7, 9.0, 1.25, 3.3, 0.16], [24, -7, 8.4, 1.25, 3.6, -0.12], [-12, 27, 7.2, 1.2, 2.6, 0.5], [14, -29, 8.4, 1.25, 2.9, -0.35], [33, 26, 8.0, 1.25, 3.1, 0.3], [-35, -22, 7.5, 1.25, 3.0, -0.25], [-37, 33, 6.2, 1.2, 2.5, 0.05], [39, -35, 7.0, 1.2, 2.8, 0.2]];
  for (const [x, z, len, th, h, rot] of walls) {
    b.box(x, 0, z, len, h, th, sand, { rotY: rot, collide: true, tag: 'ruin' });
    b.box(x, h, z, len + 0.35, 0.28, th + 0.25, sandD, { rotY: rot, collide: false, nav: false });
    b.box(x - Math.cos(rot) * len * 0.32, h, z + Math.sin(rot) * len * 0.32, len * 0.3, 0.75, th * 0.85, sandL, { rotY: rot, collide: false, nav: false });
    b.box(x + Math.cos(rot) * len * 0.4, h, z - Math.sin(rot) * len * 0.4, len * 0.16, 0.5, th * 0.85, sand, { rotY: rot, collide: false, nav: false });
  }
  const cols = [[-12, 16, 4.4], [12, 16, 4.2], [-30, -4, 4.8], [30, 6, 4.5], [-9, -34, 4.0], [8, 36, 4.2], [43, 14, 4.4], [-44, 12, 4.0]];
  for (const [x, z, h] of cols) {
    b.cylinder(x, 0, z, 0.75, 0.9, h, sandL, { collide: true, seg: 14, tag: 'column' });
    b.box(x, 0, z, 2.1, 0.45, 2.1, sandD, { collide: true, nav: false });
    b.box(x, h, z, 2.0, 0.4, 2.0, sand, { collide: false, nav: false });
  }
  // Obelisk near the south approach, offset so spawn lanes stay open.
  const obX = 17, obZ = 33;
  b.box(obX, 0, obZ, 2.4, 0.5, 2.4, sandD, { collide: true, nav: false });
  b.box(obX, 0.5, obZ, 1.45, 5.8, 1.45, sandL, { collide: true, tag: 'obelisk' });
  b.cylinder(obX, 6.3, obZ, 0.02, 1.0, 1.3, std(0xcfa45c, { roughness: 0.45, metalness: 0.5 }), { collide: false, nav: false, seg: 4, cast: false });
  for (let i = 0; i < 4; i++) {
    const glyph = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), std(0x5c3c24, { roughness: 0.8 }));
    glyph.position.set(obX + (i % 2 ? 0.731 : -0.731), 2.0 + Math.floor(i / 2) * 2.2, obZ); glyph.rotation.y = i % 2 ? Math.PI / 2 : -Math.PI / 2; b.scene.add(glyph);
  }
  // Cacti.
  const cacti = [[-30, -27, 1.1], [-8, -35, 1.0], [20, 22, 1.15], [38, -22, 1.05], [-36, 15, 1.0], [31, 37, 1.1], [-18, 39, 1.0], [11, -9, 0.95], [-42, -36, 1.2], [44, 40, 1.0], [-24, -10, 0.9], [25, -40, 1.05]];
  for (const [x, z, s] of cacti) addCactus(b, x, z, s);
  // Rocks.
  const rocks = [[-17, -25, 1.9], [23, 8, 1.6], [-28, 22, 1.7], [6, 20, 1.3], [-7, 7, 1.4], [36, -9, 1.8], [-44, 22, 2.0], [42, -42, 1.7], [-14, 33, 1.6], [28, -24, 1.3], [-48, -10, 1.9], [16, 46, 1.4]];
  rocks.forEach(([x, z, r], i) => addRock(b, x, z, r, i % 2 ? sandL : rock, { flat: 0.6 }));
  // Oil drums.
  const drumMats = [std(0x8f3d28, { roughness: 0.6, metalness: 0.4 }), std(0x2f5273, { roughness: 0.6, metalness: 0.4 }), std(0x7d6a3b, { roughness: 0.65, metalness: 0.35 })];
  [[12, 29, 0], [13.1, 29.4, 1], [-29, -8, 2], [-30.2, -8.3, 0], [38, 2, 1], [39.1, 2.6, 2], [-6, -24, 0], [-4.9, -24.4, 1], [34, 15, 2]].forEach(([x, z, m], i) => {
    b.cylinder(x, 0, z, 0.38, 0.38, 1.05, drumMats[m], { collide: true, seg: 18 });
    b.cylinder(x, 0.25, z, 0.4, 0.4, 0.06, std(0x2a231c), { collide: false, cast: false });
    b.cylinder(x, 0.78, z, 0.4, 0.4, 0.06, std(0x2a231c), { collide: false, cast: false });
  });
  // Crates around a small supply camp.
  const crateMat = std(0x7c5a3b, { roughness: 0.9 });
  addCrate(b, 6, 14, 1.9, crateMat, { trim: sandD });
  addCrate(b, 7.8, 14.4, 1.5, crateMat, { trim: sandD });
  addCrate(b, 6.2, 14.2, 1.35, std(0x94714b), { y0: 1.9, collide: false, nav: false, trim: sandD });
  addCrate(b, -18, -12, 2.0, crateMat, { trim: sandD });
  addCrate(b, 26, 36, 1.9, crateMat, { trim: sandD });
  // Remains of a fallen column.
  addLog(b, -40, -28, 5.0, 0.7, 0.42);
  // Desert scrub, dry grass and loose stones.
  scatterOpen(b, 30, (x, z) => addBush(b, x, z, 0.55 + b.rng() * 0.55, { leafTex: false, color: b.rng() > 0.5 ? 0x8a7c4c : 0x736b40 }), 0.7);
  scatterOpen(b, 70, (x, z) => addGrassTuft(b, x, z, { h: 0.46, w: 0.7, color: 0xd8bf8e, planes: 3 }), 0.3);
  scatterOpen(b, 22, (x, z) => addRock(b, x, z, 0.3 + b.rng() * 0.45, b.rng() > 0.5 ? rock : sandD, { flat: 0.55, collide: false }), 0.8);
  for (let i = 0; i < 22; i++) {
    const x = b.rand(-half + 4, half - 4), z = b.rand(-half + 4, half - 4);
    if (b.colliders.some((c) => x > c.minX - 0.3 && x < c.maxX + 0.3 && z > c.minZ - 0.3 && z < c.maxZ + 0.3)) continue;
    addPebbles(b, x, z, 6, { color: 0xa17b57, radius: 1.1, size: 0.11 });
  }
  b.setSpawns([[-7, half - 8], [-3.5, half - 8], [0, half - 7.5], [3.5, half - 8], [7, half - 8]], [[-7, -half + 8], [-3.5, -half + 8], [0, -half + 8], [3.5, -half + 8], [7, -half + 8]]);
  b.thumbnail = { pos: new THREE.Vector3(36, 30, half + 28), look: new THREE.Vector3(0, 3, -5), fov: 54 };
}

// ---------------------------------------------------------------------------
export function buildPark(b, def) {
  const half = b.half;
  b.ground('park', 0xe2edd9, 104);
  b.surface = 'grass';
  // Paved paths and central plaza.
  const pavingTex = makeGroundTexture('stone', 51); pavingTex.repeat.set(2, 34);
  const paving = new THREE.MeshStandardMaterial({ color: 0xcac3b4, map: pavingTex, roughness: 0.9 });
  b.plane(0, 0, 5.6, 104, paving, 0.022);
  const paving2 = paving.clone(); paving2.map = pavingTex.clone(); paving2.map.repeat.set(34, 2); paving2.map.needsUpdate = true;
  b.plane(0, 0, 104, 5.0, paving2, 0.025);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(9.5, 48), paving2.clone());
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.028; plaza.receiveShadow = true; b.scene.add(plaza);
  // Fountain in the plaza.
  const stone = std(0x9a958a, { roughness: 0.86 });
  const stoneD = std(0x6f6b63, { roughness: 0.9 });
  const water = new THREE.MeshStandardMaterial({ color: 0x3d93a6, roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.86 });
  b.cylinder(0, 0, 0, 3.6, 3.75, 0.82, stone, { collide: true, seg: 32, tag: 'fountain' });
  b.cylinder(0, 0.82, 0, 3.7, 3.7, 0.1, stoneD, { collide: false, cast: false, seg: 32 });
  const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(3.3, 40), water);
  waterDisc.rotation.x = -Math.PI / 2; waterDisc.position.y = 0.93; b.scene.add(waterDisc);
  b.cylinder(0, 0.82, 0, 0.5, 0.75, 1.75, stone, { collide: false, nav: false, seg: 18 });
  b.cylinder(0, 2.45, 0, 1.35, 0.75, 0.32, stone, { collide: false, nav: false, seg: 24 });
  b.cylinder(0, 2.6, 0, 0.22, 0.3, 0.55, stoneD, { collide: false, nav: false, seg: 12 });
  const jetMat = new THREE.MeshBasicMaterial({ color: 0xcdeff5, transparent: true, opacity: 0.58, depthWrite: false });
  const drops = [];
  for (let i = 0; i < 8; i++) {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), jetMat);
    drop.position.set(Math.cos(i * 0.8) * 0.55, 3.0, Math.sin(i * 0.8) * 0.55);
    b.scene.add(drop); drops.push({ mesh: drop, a: i * 0.8, p: i * 0.37 });
  }
  b.animators.push((dt, t) => {
    for (const d of drops) {
      const k = (t * 1.6 + d.p) % 1;
      d.mesh.position.set(Math.cos(d.a) * (0.35 + k * 2.4), 3.2 + Math.sin(k * Math.PI) * 0.9 - k * 2.1, Math.sin(d.a) * (0.35 + k * 2.4));
    }
    waterDisc.position.y = 0.93 + Math.sin(t * 1.8) * 0.012;
  });
  // Hedges.
  const hedge = std(0x355f33, { roughness: 0.95 });
  const hedges = [[-16, -12, 8.0, 1.25, 1.45, 0], [16, 12, 8.0, 1.25, 1.45, 0], [-18, 14, 1.25, 8.0, 1.45, 0], [18, -14, 1.25, 8.0, 1.45, 0], [-30, -28, 9.0, 1.35, 1.55, 0], [30, 28, 9.0, 1.35, 1.55, 0], [-30, 28, 1.35, 8.0, 1.55, 0], [30, -28, 1.35, 8.0, 1.55, 0], [-14, 36, 7.0, 1.2, 1.35, 0.25], [14, -36, 7.0, 1.2, 1.35, -0.25]];
  for (const [x, z, w, d, h, rot] of hedges) b.rbox(x, 0, z, w, h, d, hedge, { rotY: rot, collide: true, r: 0.32, tag: 'hedge' });
  // Trees.
  const trunk = std(0x513c2b, { roughness: 0.95 });
  const leafA = std(0x3b6934, { roughness: 0.93 });
  const leafB = std(0x4d7d3f, { roughness: 0.93 });
  const tOpts = { trunkMat: trunk, leafMat: leafA, leafMat2: leafB };
  const trees = [[-25, -21, 1.15], [-37, 9, 1.25], [-21, 31, 1.1], [-11, -37, 1.2], [13, -31, 1.15], [27, 37, 1.2], [39, -11, 1.25], [23, 23, 1.05], [-41, 35, 1.2], [43, 37, 1.15], [41, -39, 1.2], [-39, -41, 1.25], [-9, -23, 1.05], [9, 27, 1.05], [-44, -18, 1.3], [44, 15, 1.2], [8, -44, 1.1], [-8, 44, 1.1], [36, 8, 1.1], [-34, 2, 1.15]];
  for (const [x, z, s] of trees) addLeafTree(b, x, z, s, tOpts);
  // Outer park trees for a green horizon.
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.15;
    const r = half + 7 + b.rng() * 6;
    addLeafTree(b, Math.cos(a) * r, Math.sin(a) * r, 1.4 + b.rng() * 0.5, tOpts);
  }
  for (const c of b.colliders) {
    if (c.tag === 'tree' && (Math.abs((c.minX + c.maxX) / 2) > half - 1 || Math.abs((c.minZ + c.maxZ) / 2) > half - 1)) { c.nav = false; c.noBullet = true; }
  }
  // Benches.
  const benchWood = std(0x6f5136, { roughness: 0.85 });
  const iron = std(0x252a2e, { roughness: 0.5, metalness: 0.6 });
  const bench = (x, z, rot) => {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.07, 0.16), benchWood); slat.position.set(0, 0.52, -0.22 + i * 0.17); slat.castShadow = true; g.add(slat);
    }
    for (let i = 0; i < 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.06), benchWood); slat.position.set(0, 0.78 + i * 0.2, 0.3); slat.rotation.x = -0.14; slat.castShadow = true; g.add(slat);
    }
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.62), iron); leg.position.set(sx * 0.95, 0.27, 0.02); g.add(leg);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), iron); back.position.set(sx * 0.95, 0.66, 0.33); back.rotation.x = -0.14; g.add(back);
    }
    g.position.set(x, 0, z); g.rotation.y = rot; b.scene.add(g);
    b.colliderRotated(x, z, 2.5, 0.85, 0.9, rot, { tag: 'bench' });
  };
  bench(-4.6, 12, Math.PI / 2); bench(4.6, -12, -Math.PI / 2); bench(12, 4.8, 0); bench(-12, -4.8, Math.PI); bench(-5.8, -22, Math.PI / 2); bench(5.8, 22, -Math.PI / 2); bench(-30, 5.2, 0); bench(30, -5.2, Math.PI);
  // Lamps.
  addLampPost(b, 4.9, 18, { color: 0xfff0cd, intensity: 16, distance: 16, h: 4.6, emissive: 1.2 });
  addLampPost(b, -4.9, -18, { color: 0xfff0cd, intensity: 16, distance: 16, h: 4.6, emissive: 1.2 });
  addLampPost(b, 19, 4.8, { color: 0xfff0cd, intensity: 14, distance: 15, h: 4.6, emissive: 1.2 });
  addLampPost(b, -19, -4.8, { color: 0xfff0cd, intensity: 14, distance: 15, h: 4.6, emissive: 1.2 });
  addLampPost(b, 4.8, -32, { light: false, h: 4.6 });
  addLampPost(b, -4.8, 32, { light: false, h: 4.6 });
  // Gazebo (-30, 29).
  const gzX = -30, gzZ = 29;
  const gzStone = std(0xb8b1a2, { roughness: 0.86 });
  b.cylinder(gzX, 0, gzZ, 4.2, 4.4, 0.18, gzStone, { collide: false, cast: false, seg: 28 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.cylinder(gzX + Math.cos(a) * 3.0, 0.18, gzZ + Math.sin(a) * 3.0, 0.17, 0.2, 3.2, std(0xe6e0d3, { roughness: 0.8 }), { collide: true, navRadius: 0.7, seg: 12 });
  }
  const gzRoof = new THREE.Mesh(new THREE.ConeGeometry(4.5, 2.1, 6), std(0x42505a, { roughness: 0.6, metalness: 0.25 }));
  gzRoof.position.set(gzX, 4.42, gzZ); gzRoof.castShadow = true; b.scene.add(gzRoof);
  b.cylinder(gzX, 5.3, gzZ, 0.1, 0.25, 0.7, std(0xcdb06a, { roughness: 0.4, metalness: 0.5 }), { collide: false, nav: false, seg: 8 });
  // Flower beds.
  const flowerCols = [0xe45f6c, 0xf0c24c, 0xf4f0e6, 0xc17cd6, 0xec8b4a, 0x6aa7e8];
  for (let bed = 0; bed < 10; bed++) {
    const a = (bed / 10) * Math.PI * 2 + 0.2;
    const bx = Math.cos(a) * 7.2, bz = Math.sin(a) * 7.2;
    if (Math.abs(bx) < 3.6 || Math.abs(bz) < 3.6) continue;
    const soil = new THREE.Mesh(new THREE.CircleGeometry(1.15, 16), std(0x4b3a2a, { roughness: 1 }));
    soil.rotation.x = -Math.PI / 2; soil.position.set(bx, 0.04, bz); b.scene.add(soil);
    addFlowerClump(b, bx, bz, { count: 14, radius: 1.5, colors: [flowerCols[bed % flowerCols.length], flowerCols[(bed + 2) % flowerCols.length], 0xf4f0e6] });
    addGrassTuft(b, bx + 0.3, bz - 0.2, { h: 0.32, w: 0.7, color: 0xdfead2 });
  }
  // Picnic tables for cover.
  const ptable = (x, z, rot) => {
    b.rbox(x, 0.68, z, 2.4, 0.12, 1.0, benchWood, { rotY: rot, collide: true, r: 0.04, tag: 'table' });
    b.rbox(x, 0.42, z, 2.4, 0.08, 0.34, benchWood, { rotY: rot, collide: false, nav: false, r: 0.03 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(x + sx * 0.95 * Math.cos(rot) + sz * 0.36 * Math.sin(rot), 0, z - sx * 0.95 * Math.sin(rot) + sz * 0.36 * Math.cos(rot), 0.12, 0.62, 0.12, iron, { collide: false, nav: false, cast: false });
  };
  ptable(24, 14, 0.25); ptable(-24, -15, -0.3); ptable(26, -38, 0.1); ptable(-12, -34, 1.4);
  // Lawn detail: grass tufts, low shrubs, ferns and flower clumps.
  scatterOpen(b, 110, (x, z) => { if (Math.abs(x) > 3.4 && Math.abs(z) > 3.2) addGrassTuft(b, x, z, { h: 0.34, w: 0.6, color: 0xe6f0da }); }, 0.3);
  scatterOpen(b, 22, (x, z) => addBush(b, x, z, 0.6 + b.rng() * 0.5, { greens: [0x3c6c35, 0x4b7f3f, 0x31602d], flowers: b.rng() > 0.55 ? [0xf2c24c, 0xf4f0e6, 0xe45f6c] : null }), 1.2);
  scatterOpen(b, 20, (x, z) => addFern(b, x, z, 0.6 + b.rng() * 0.4, {}), 0.5);
  scatterOpen(b, 18, (x, z) => addFlowerClump(b, x, z, { count: 5, radius: 0.5, colors: flowerCols }), 0.6);
  addPebbles(b, 4.2, 12, 8, { color: 0x9a958a, radius: 1.6, size: 0.07 });
  addPebbles(b, -4.2, -12, 8, { color: 0x9a958a, radius: 1.6, size: 0.07 });
  b.setSpawns([[-7, half - 8], [-3.5, half - 8], [0, half - 7.5], [3.5, half - 8], [7, half - 8]], [[-7, -half + 8], [-3.5, -half + 8], [0, -half + 8], [3.5, -half + 8], [7, -half + 8]]);
  b.thumbnail = { pos: new THREE.Vector3(34, 25, half + 25), look: new THREE.Vector3(0, 3, -2), fov: 54 };
}
