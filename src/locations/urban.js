// City and factory locations.

import * as THREE from 'three';
import { makeGroundTexture, addCrate, addBarrel, addLampPost, addLeafTree, addBush, addGrassTuft, addPine } from '../world.js';
import { std, facadeMaterial, glowSign, addCar, addIndoorShell, addCeilingPanel } from '../mapkit.js';

function addBarrier(b, x, z, len, rot, mat) {
  b.rbox(x, 0, z, len, 1.05, 0.62, mat, { rotY: rot, collide: true, r: 0.12, tag: 'barrier' });
  b.box(x, 0, z, len * 0.96, 0.18, 0.95, mat, { rotY: rot, collide: false, cast: false });
}

function addSignPlane(b, mat, x, y, z, w, h, rotY = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.y = rotY;
  b.scene.add(m);
  return m;
}

export function buildCity(b, def) {
  const half = b.half;
  b.ground('asphalt', 0xffffff, 100);
  b.surface = 'asphalt';

  // Roads with lane paint and raised-looking sidewalks (flat visual strips).
  const roadTex = makeGroundTexture('parking', 41); roadTex.repeat.set(4, 34);
  const roadMat = new THREE.MeshStandardMaterial({ color: 0xb9bec7, map: roadTex, roughness: 0.92 });
  const walkTex = makeGroundTexture('stone', 12); walkTex.repeat.set(2, 30);
  const walkMat = new THREE.MeshStandardMaterial({ color: 0xc2c4c6, map: walkTex, roughness: 0.9 });
  b.plane(0, 0, 12, 104, roadMat, 0.012);
  b.plane(0, 0, 104, 10, roadMat, 0.016);
  for (const sx of [-1, 1]) {
    b.plane(sx * 7.8, 0, 3.6, 104, walkMat, 0.02);
    b.plane(0, sx * 6.9, 104, 3.8, walkMat, 0.022);
  }
  const paint = std(0xd7d3c4, { roughness: 0.8 });
  const yellow = std(0xd6a531, { roughness: 0.8 });
  for (let i = -11; i <= 11; i++) {
    if (Math.abs(i) < 2) continue;
    b.box(0, 0.026, i * 4.2, 0.22, 0.012, 2.1, i % 2 ? yellow : paint, { collide: false, cast: false });
  }
  for (let i = -11; i <= 11; i++) {
    if (Math.abs(i) < 2) continue;
    b.box(i * 4.2, 0.026, 0, 2.1, 0.012, 0.22, i % 2 ? yellow : paint, { collide: false, cast: false });
  }
  for (let i = 0; i < 6; i++) {
    b.box(-5.1 + i * 2.0, 0.026, 13.2, 0.95, 0.012, 3.2, paint, { collide: false, cast: false });
    b.box(-5.1 + i * 2.0, 0.026, -13.2, 0.95, 0.012, 3.2, paint, { collide: false, cast: false });
  }
  // Puddles.
  const puddle = std(0x1a222c, { roughness: 0.08, metalness: 0.55 });
  [[-2.4, 8.6, 3.2, 1.7], [3.6, -18, 2.6, 1.3], [-6, 28, 2.2, 1.4], [18, 2.6, 2.8, 1.4]].forEach(([x, z, w, d]) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 22), puddle);
    m.scale.set(w, d, 1); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.032, z); b.scene.add(m);
  });

  // Perimeter high-rises.
  const facades = [
    facadeMaterial({ base: '#3a3e47', frame: '#23262b', glass: '#1a2532', lit: '#ffd48a', litRatio: 0.32, seed: 11, repeat: [2, 3] }),
    facadeMaterial({ base: '#4b3f3a', frame: '#2a2522', glass: '#1d2731', lit: '#ffbf73', litRatio: 0.26, seed: 12, repeat: [2, 3] }),
    facadeMaterial({ base: '#313a45', frame: '#1f252d', glass: '#142131', lit: '#ffe2a8', litRatio: 0.36, seed: 13, repeat: [2, 3] }),
    facadeMaterial({ base: '#514c47', frame: '#2d2b29', glass: '#18232d', lit: '#ffc67a', litRatio: 0.24, seed: 14, repeat: [2, 3] }),
    facadeMaterial({ base: '#2c3138', frame: '#1b1e23', glass: '#162430', lit: '#ffd99a', litRatio: 0.3, seed: 15, repeat: [2, 3] }),
  ];
  const roofMat = std(0x1b1e23, { roughness: 0.9 });
  const building = (x, z, w, d, h, i) => {
    const mat = facades[i % facades.length];
    b.box(x, 0, z, w, h, d, mat, { collide: true, tag: 'building' });
    b.box(x, h, z, w + 0.5, 0.5, d + 0.5, roofMat, { collide: false, cast: false });
    // Rooftop units.
    if (i % 2 === 0) b.box(x + w * 0.18, h + 0.5, z, w * 0.26, 2.0, d * 0.3, std(0x2a2e35), { collide: false, cast: false });
  };
  const northZ = -half - 7.2, southZ = half + 7.2, sideX = half + 7.2;
  const northW = [16, 15, 17, 15, 16, 14];
  const northH = [26, 36, 24, 40, 30, 22];
  for (let i = 0; i < 6; i++) {
    const x = -44 + i * 17.6;
    building(x, northZ, northW[i], 13, northH[i], i);
    building(-44 + i * 17.6 + (i % 2 ? 3 : 0), southZ, northW[(i + 2) % 6], 13, northH[(i + 3) % 6] - 4, i + 2);
  }
  const sideH = [24, 32, 20, 34, 27];
  for (let i = 0; i < 5; i++) {
    const z = -40 + i * 19.5;
    building(-sideX, z, 13, 17, sideH[i], i + 1);
    building(sideX, z + 4, 13, 16, sideH[(i + 2) % 5], i + 3);
  }
  // Corner blocks inside the arena create alleys.
  building(-36, 34, 17, 17, 13, 1);
  building(37, -34, 17, 17, 15, 2);
  building(38, 38, 13, 13, 9, 3);
  // Storefront awnings and signs.
  addSignPlane(b, glowSign('NOODLE BAR', { fg: '#ffbe6b', border: '#c77b2c', size: 64 }), -26.4, 8.5, northZ + 6.55, 9.0, 2.6, 0);
  addSignPlane(b, glowSign('ARCADE', { fg: '#ff6f91', border: '#8b3550', size: 80 }), 9.6, 11, northZ + 6.55, 8.0, 2.4, 0);
  addSignPlane(b, glowSign('HOTEL', { fg: '#ffe1a6', border: '#8f7a4c', size: 84 }), 27.2, 9, northZ + 6.55, 7.5, 2.4, 0);
  addSignPlane(b, glowSign('24H MARKET', { fg: '#7fe0ff', border: '#2a6d84', size: 66 }), -8.8, 6.2, northZ + 6.55, 8.0, 2.3, 0);
  addSignPlane(b, glowSign('CROWN CINEMA', { fg: '#ffd27d', border: '#8c6a2c', size: 62 }), 6, 8.6, southZ - 6.55, 10, 2.7, Math.PI);
  addSignPlane(b, glowSign('OPEN LATE', { fg: '#ff8e6a', size: 72 }), -27, 7.2, southZ - 6.55, 7, 2.2, Math.PI);
  addSignPlane(b, glowSign('PARKING', { fg: '#9ad6ff', border: '#34627e', size: 72 }), -sideX + 6.55, 8.5, 9, 8, 2.4, Math.PI / 2);
  addSignPlane(b, glowSign('DINER', { fg: '#ffcf85', border: '#a67839', size: 84 }), sideX - 6.55, 7.6, -16, 7, 2.4, -Math.PI / 2);
  addSignPlane(b, glowSign('CROWN CITY', { fg: '#ffcf8c', border: '#9a6c2f', size: 72, sub: 'DOWNTOWN DISTRICT' }), -36, 9.2, 25.45, 8.5, 2.6, 0);
  addSignPlane(b, glowSign('NIGHT MARKET', { fg: '#8be8ff', border: '#2e7386', size: 66 }), 37, 10, -25.45, 8.5, 2.6, Math.PI);

  // Parked cars.
  const carColors = [0x8e2a28, 0x2b4f7a, 0xc9cbcc, 0x24272c, 0xb0892c, 0x335a45, 0x6a2d55, 0xbcbfc3, 0x454b53, 0x7b3a2b];
  addCar(b, -4.7, 27, 0, carColors[0]);
  addCar(b, 4.7, 22, 0, carColors[1]);
  addCar(b, -4.7, 11.5, 0, carColors[2]);
  addCar(b, 4.7, -15, 0, carColors[3]);
  addCar(b, -4.7, -28, 0, carColors[4]);
  addCar(b, 4.7, -35, 0, carColors[9]);
  addCar(b, 24, -4.2, Math.PI / 2, carColors[5]);
  addCar(b, 33, 4.2, Math.PI / 2, carColors[6]);
  addCar(b, -25, 4.2, Math.PI / 2, carColors[7]);
  addCar(b, -35, -4.2, Math.PI / 2, carColors[8]);
  addCar(b, -30, -3.6, Math.PI / 2, carColors[1]);
  addCar(b, 16, 4.1, Math.PI / 2, carColors[0]);

  // Street furniture and cover.
  addLampPost(b, 7.3, 17, { h: 5.6, intensity: 24, distance: 22 });
  addLampPost(b, -7.3, 4, { h: 5.6, intensity: 22, distance: 22 });
  addLampPost(b, 7.3, -22, { h: 5.6, intensity: 24, distance: 22 });
  addLampPost(b, -7.3, -37, { h: 5.6, intensity: 22, distance: 22 });
  addLampPost(b, -7.3, 34, { h: 5.6, light: false });
  addLampPost(b, 7.3, -2, { h: 5.6, light: false });
  const barrierMat = std(0xb8b6ae, { roughness: 0.9 });
  const barrierMat2 = std(0xc7c4bb, { roughness: 0.9 });
  addBarrier(b, -2.8, 6, 4.2, 0.12, barrierMat);
  addBarrier(b, 2.6, -8, 4.0, -0.1, barrierMat2);
  addBarrier(b, 10.5, 12, 3.6, 1.15, barrierMat);
  addBarrier(b, -14, -10, 4.4, 0.5, barrierMat2);
  addBarrier(b, 16, -20, 4.0, 0.18, barrierMat);
  addBarrier(b, -19, 21, 4.2, -0.3, barrierMat2);
  addBarrier(b, 25, 17, 4.0, 1.3, barrierMat);
  addBarrier(b, -27, -19, 4.3, 0.95, barrierMat2);
  addBarrier(b, 2.0, 32, 4.2, 0.04, barrierMat);
  addBarrier(b, -2.0, -31, 4.2, -0.04, barrierMat2);
  const crateMats = [std(0x35557a, { roughness: 0.7 }), std(0x7a4a2e, { roughness: 0.8 }), std(0x515a52, { roughness: 0.75 })];
  addCrate(b, -14.5, 19, 1.9, crateMats[0]);
  addCrate(b, -12.5, 19.4, 1.6, crateMats[1]);
  addCrate(b, -14.2, 19.1, 1.4, crateMats[2], { y0: 1.9, collide: false, nav: false });
  addCrate(b, 17, 24, 2.0, crateMats[1]);
  addCrate(b, 18.6, 24.7, 1.4, crateMats[2]);
  addCrate(b, -27, 6, 2.1, crateMats[0]);
  addCrate(b, 31, -6, 1.8, crateMats[2]);
  addCrate(b, 13, -27, 1.9, crateMats[0]);
  addCrate(b, 14.6, -27.4, 1.5, crateMats[1]);
  addCrate(b, -11, -27, 2.0, crateMats[1]);
  addCrate(b, -40, -8, 2.2, crateMats[0]);
  // Bus shelter near (18, 36).
  b.box(16, 2.65, 35, 5.2, 0.16, 2.2, std(0x2a2e34, { roughness: 0.5, metalness: 0.5 }), { collide: false, cast: true });
  for (const ox of [-2.4, 2.4]) b.box(16 + ox, 0, 35, 0.12, 2.65, 0.12, std(0x353a41, { metalness: 0.6, roughness: 0.4 }), { collide: true, nav: false });
  b.box(18.35, 0, 35, 0.08, 2.6, 2.1, std(0x26384a, { roughness: 0.1, transparent: true, opacity: 0.45 }), { collide: true, nav: false, cast: false });
  b.box(16, 0.45, 35.6, 3.6, 0.1, 0.55, std(0x4c5258, { roughness: 0.6 }), { collide: true, nav: false });
  addSignPlane(b, glowSign('BUS', { fg: '#ffd489', size: 86 }), 16, 3.05, 35.25, 1.4, 0.9, Math.PI);
  // Small street props.
  const binMat = std(0x2e4a3d, { roughness: 0.75, metalness: 0.25 });
  for (const [x, z] of [[-8.6, 19], [8.6, 6], [-8.7, -8], [8.6, -28], [-22, 7.2], [22, -7.2]]) addBarrel(b, x, z, binMat, { r: 0.32, h: 0.95, topMat: std(0x17211d) });

  // Street trees in concrete planters and low shrubs at building corners.
  const planterMat = std(0x8b8e90, { roughness: 0.92 });
  const soilMat = std(0x4a3a2a, { roughness: 1 });
  const streetTrees = [[-8.9, 23, 0.82], [8.9, 12, 0.8], [-8.9, -24, 0.85], [8.9, -30, 0.82], [28, 7.6, 0.85], [-30, -7.6, 0.84], [22, 7.6, 0.8], [-22, -7.6, 0.8]];
  for (const [x, z, s] of streetTrees) {
    b.box(x, 0, z, 1.45, 0.55, 1.45, planterMat, { collide: true, tag: 'planter' });
    b.box(x, 0.52, z, 1.24, 0.06, 1.24, soilMat, { collide: false, nav: false, cast: false });
    addLeafTree(b, x, z, s, { greens: [0x35632f, 0x467638, 0x2d5529, 0x528242] });
    addGrassTuft(b, x + 0.35, z - 0.3, { h: 0.28, w: 0.5, color: 0xdfe8d2 });
    addGrassTuft(b, x - 0.3, z + 0.32, { h: 0.24, w: 0.45, color: 0xdfe8d2 });
  }
  for (const [x, z, s] of [[-39, 25, 1.25], [-28, 19, 1.15], [18, 19.5, 1.15], [35, 27, 1.2], [-30, -25.5, 1.2], [24, -20, 1.1], [43, 30, 1.1], [-42, -17, 1.15], [16, -17, 1.05], [-18, 18.5, 1.0]]) {
    addBush(b, x, z, s, { greens: [0x3a6a34, 0x47793c, 0x2f5a2b] });
  }
  // Scattered litter (paper and cardboard scraps) along the curb.
  const paperMat = std(0xc9c5b6, { roughness: 0.96, side: THREE.DoubleSide });
  for (let i = 0; i < 26; i++) {
    const onX = b.rng() > 0.5;
    const x = onX ? b.rand(-9.2, -6.2) : b.rand(6.2, 9.2), z = b.rand(-half + 6, half - 6);
    const px = onX ? x : b.rand(-half + 6, half - 6), pz = onX ? z : x;
    if (b.colliders.some((c) => px > c.minX - 0.3 && px < c.maxX + 0.3 && pz > c.minZ - 0.3 && pz < c.maxZ + 0.3)) continue;
    const p = b.plane(px, pz, 0.2 + b.rng() * 0.22, 0.16 + b.rng() * 0.18, paperMat, 0.035 + b.rng() * 0.01, b.rng() * 6);
    p.castShadow = false;
  }

  b.setSpawns([[-7, half - 8], [-3.5, half - 8], [0, half - 8], [3.5, half - 8], [7, half - 8]], [[-7, -half + 8], [-3.5, -half + 8], [0, -half + 8], [3.5, -half + 8], [7, -half + 8]]);
  b.thumbnail = { pos: new THREE.Vector3(24, 38, half + 34), look: new THREE.Vector3(0, 4, -4), fov: 50 };
}

function pipeX(b, x, y, z, len, radius, mat) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 12), mat);
  m.position.set(x, y, z); m.rotation.z = Math.PI / 2; m.castShadow = false; b.scene.add(m);
  return m;
}

export function buildFactory(b, def) {
  const half = b.half;
  b.ground('factory', 0xffffff, 74);
  b.surface = 'metal';
  const wallMat = facadeMaterial({ base: '#414852', frame: '#2b3138', glass: '#27313b', lit: '#ffcf8a', litRatio: 0.04, cols: 10, rows: 4, seed: 31, repeat: [5, 2] });
  addIndoorShell(b, { ceilH: 10, wallMat, ceilMat: std(0x1b1f25, { roughness: 0.8 }), wainscot: std(0x262b31, { roughness: 0.7, metalness: 0.2 }), wainH: 1.4 });

  const steel = std(0x5a636d, { roughness: 0.42, metalness: 0.65 });
  const steelD = std(0x2c3238, { roughness: 0.5, metalness: 0.55 });
  const rust = std(0x7a4a32, { roughness: 0.9, metalness: 0.15 });
  const hazard = std(0xd6a126, { roughness: 0.7 });
  const dark = std(0x1b1e22, { roughness: 0.65, metalness: 0.35 });
  // Floor safety lines.
  for (const x of [-6, 6]) b.box(x, 0.02, 0, 0.18, 0.012, 86, hazard, { collide: false, cast: false });
  for (const z of [-6, 6]) b.box(0, 0.025, z, 86, 0.012, 0.18, hazard, { collide: false, cast: false });

  // Furnace 1 (north-west).
  b.box(-29, 0, -19, 9.2, 5.6, 7.2, rust, { collide: true, tag: 'furnace' });
  b.box(-29, 5.6, -19, 9.6, 0.5, 7.6, steelD, { collide: false, nav: false });
  for (const z of [-22.6, -15.4]) for (const x of [-33.6, -24.4]) b.box(x, 0, z, 0.6, 5.7, 0.6, steelD, { collide: false, nav: false, cast: false });
  for (const y of [1.5, 3.4]) b.box(-29, y, -15.33, 8.4, 0.28, 0.14, steelD, { collide: false, cast: false });
  b.cylinder(-29, 6.1, -20, 1.2, 1.35, 3.8, steelD, { collide: false, nav: false });
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xff8a2e, toneMapped: false });
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.7), fireMat);
  fire.position.set(-29, 1.2, -15.36); b.scene.add(fire);
  b.pointLight(-29, 2.4, -13.4, 0xff7a24, 65, 26, { flicker: 0.22, speed: 9 });

  // Furnace 2 (south-east).
  b.box(28, 0, 21, 8.6, 4.8, 8.2, rust, { collide: true, tag: 'furnace' });
  b.box(28, 4.8, 21, 9.0, 0.45, 8.6, steelD, { collide: false, nav: false });
  b.cylinder(31.5, 5.2, 23.5, 0.8, 0.95, 3.4, steelD, { collide: false, nav: false });
  const fire2 = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.5), fireMat);
  fire2.position.set(28, 1.1, 16.86); fire2.rotation.y = Math.PI; b.scene.add(fire2);
  b.pointLight(28, 2.2, 15.2, 0xff8a35, 55, 24, { flicker: 0.18, speed: 11 });

  // Storage tanks.
  b.cylinder(36, 0, -26, 2.5, 2.5, 6.6, steel, { collide: true, seg: 26 });
  b.cylinder(36, 6.6, -26, 0.9, 2.3, 0.7, steelD, { collide: false, nav: false, seg: 26 });
  b.cylinder(36, 2.2, -26, 2.56, 2.56, 0.12, steelD, { collide: false, cast: false, seg: 26 });
  b.cylinder(36, 4.6, -26, 2.56, 2.56, 0.12, steelD, { collide: false, cast: false, seg: 26 });
  b.cylinder(29.5, 0, -32, 1.8, 1.8, 5.2, std(0x38506a, { roughness: 0.42, metalness: 0.65 }), { collide: true, seg: 24 });
  b.cylinder(29.5, 2.6, -32, 1.86, 1.86, 0.12, steelD, { collide: false, cast: false, seg: 24 });
  b.cylinder(34.2, 0, -35.5, 1.3, 1.3, 4.2, std(0x6d3e2d, { roughness: 0.5, metalness: 0.5 }), { collide: true, seg: 20 });

  // Pipework across walls and overhead.
  const pipeMat = std(0x7c4c33, { roughness: 0.55, metalness: 0.5 });
  const pipeBlue = std(0x3d5b78, { roughness: 0.5, metalness: 0.55 });
  pipeX(b, 0, 7.3, -half + 1.0, 96, 0.3, pipeMat);
  pipeX(b, 0, 8.05, -half + 1.0, 96, 0.18, pipeBlue);
  pipeX(b, 0, 7.0, half - 1.0, 96, 0.28, pipeBlue);
  const pipeZ = (x, y, z, len, r, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat); m.rotation.x = Math.PI / 2; m.position.set(x, y, z); b.scene.add(m); };
  pipeZ(-half + 1.0, 7.2, -6, 74, 0.28, pipeMat);
  pipeZ(half - 1.0, 7.4, 8, 70, 0.26, pipeBlue);
  for (const [x, z] of [[-40, -10], [-40, 20], [40, 8], [18, -44]]) pipeZ(x, 7.2, z, 60, 0.2, pipeMat);

  // Columns with hazard collars.
  const pillars = [[-22, 2], [22, -2], [-11, -26], [11, 26], [38, 5], [-38, -5], [-26, 34], [26, -34]];
  for (const [x, z] of pillars) {
    b.box(x, 0, z, 1.05, 10, 1.05, std(0x626a72, { roughness: 0.8 }), { collide: true, tag: 'pillar' });
    for (const y of [0.3, 1.05, 3.2]) b.box(x, y, z, 1.14, 0.22, 1.14, hazard, { collide: false, nav: false, cast: false });
  }

  // Conveyor belt.
  b.box(-6, 0.72, -2.5, 14.4, 0.22, 2.2, dark, { collide: true, tag: 'conveyor' });
  b.box(-6, 0.08, -2.5, 14.0, 0.64, 1.5, steelD, { collide: false, nav: false });
  for (let i = 0; i < 12; i++) {
    b.cylinder(-12.5 + i * 1.18, 0.94, -2.5, 0.15, 0.15, 2.16, steel, { collide: false, cast: false, seg: 10 }).rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 3; i++) addCrate(b, -10.5 + i * 4.6, -2.5, 1.25, [std(0x8a5a34), std(0x3b556e), std(0x724633)][i], { y0: 0.95, collide: false, nav: false });

  // Crate stacks.
  const crates = [std(0x3a5673, { roughness: 0.6, metalness: 0.3 }), std(0x7b4c31, { roughness: 0.75 }), std(0x475a49, { roughness: 0.7, metalness: 0.2 }), std(0x5a636c, { roughness: 0.55, metalness: 0.4 })];
  const stacks = [[-13, 14, 2.2, 0, 1.5], [11, 10, 2.2, 1, 1.4], [14, 12.2, 1.8, 2], [-17, -12, 2.4, 3, 1.6], [5, -21, 2.1, 1, 1.4], [32, 36, 2.2, 2], [-36, 34, 2.2, 0], [-36, 36.4, 1.7, 1], [42, -14, 2.0, 0, 1.4], [-4, 36, 1.9, 3]];
  for (const [x, z, sz, ci, top] of stacks) {
    addCrate(b, x, z, sz, crates[ci % crates.length], { trim: steelD });
    if (top) addCrate(b, x + 0.25, z + 0.2, top, crates[(ci + 1) % crates.length], { y0: sz, collide: false, nav: false, trim: steelD });
  }
  // Barrels.
  const barrelMats = [std(0x9a4a2c, { roughness: 0.65, metalness: 0.3 }), std(0x36587a, { roughness: 0.65, metalness: 0.3 }), std(0x4e5b42, { roughness: 0.7, metalness: 0.25 })];
  [[8, 19, 0], [9.1, 19.5, 1], [-24, -6, 2], [-25.2, -6.5, 0], [18, -32, 1], [19.2, -31.4, 0], [35, 12, 2], [-8, -34, 1], [-6.8, -34.4, 0]].forEach(([x, z, m], i) => addBarrel(b, x, z, barrelMats[m], { ringMat: steelD }));

  // Forklift near the middle-east aisle.
  const fork = new THREE.Group();
  const fx = 15, fz = 16.5;
  const mk = (w, h, d, mat, px, py, pz, r = 0.06) => { const geo = new THREE.BoxGeometry(w, h, d); const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = true; fork.add(m); return m; };
  mk(2.0, 0.95, 3.0, std(0xd7a01f, { roughness: 0.55, metalness: 0.2 }), 0, 0.82, 0);
  mk(1.75, 0.75, 1.1, std(0x24282e), 0, 1.55, 0.5);
  mk(0.16, 2.9, 0.16, steelD, -0.55, 1.9, -1.5);
  mk(0.16, 2.9, 0.16, steelD, 0.55, 1.9, -1.5);
  mk(1.3, 0.14, 0.14, steelD, 0, 2.9, -1.5);
  mk(0.16, 0.08, 1.5, steel, -0.35, 0.22, -2.1);
  mk(0.16, 0.08, 1.5, steel, 0.35, 0.22, -2.1);
  for (const sx of [-1, 1]) for (const sz of [-0.95, 0.95]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16), dark); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.95, 0.42, sz); w.castShadow = true; fork.add(w);
  }
  fork.position.set(fx, 0, fz); fork.rotation.y = -0.5; b.scene.add(fork);
  b.colliderRotated(fx, fz, 2.1, 3.9, 2.2, -0.5, { tag: 'forklift' });

  // Workshop clutter: timber pallets, safety cones, hanging chains and scrap.
  const palletWood = std(0x8a6a44, { roughness: 0.92 });
  const pallet = (x, z, rot) => {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.035, 0.22), palletWood); s.position.set(0, 0.15, -0.48 + i * 0.24); s.castShadow = true; g.add(s); }
    for (const ox of [-0.6, 0, 0.6]) { const bm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 1.2), palletWood); bm.position.set(ox, 0.065, 0); g.add(bm); }
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 1.2), palletWood); s.position.set(-0.5 + i * 0.5, 0.035, 0); g.add(s); }
    g.position.set(x, 0, z); g.rotation.y = rot; b.scene.add(g); return g;
  };
  pallet(-8, 27.5, 0.2); pallet(-7.9, 27.6, 0.15).position.y = 0.17; pallet(20, 27, -0.35); pallet(-31, -9, 0.8); pallet(39, 24, 1.2);
  const coneMat = std(0xe0622a, { roughness: 0.7 });
  const coneStripe = std(0xf2efe6, { roughness: 0.75 });
  for (const [x, z] of [[-3.6, 2.5], [3.8, -4.5], [10, 12.5], [-9.5, 20.5], [20, 10], [-24, 3.5], [33, -8], [0, -35], [-15, -30], [12, 34], [-26, 28]]) {
    if (b.colliders.some((c) => x > c.minX - 0.6 && x < c.maxX + 0.6 && z > c.minZ - 0.6 && z < c.maxZ + 0.6)) continue;
    b.box(x, 0, z, 0.44, 0.05, 0.44, coneMat, { collide: false, cast: false, nav: false });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.58, 10), coneMat); cone.position.set(x, 0.34, z); cone.castShadow = true; b.scene.add(cone);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.1, 10), coneStripe); band.position.set(x, 0.4, z); b.scene.add(band);
  }
  const chainMat = std(0x4d5157, { roughness: 0.5, metalness: 0.7 });
  for (const [x, z, len] of [[-29, -14, 3.2], [-24, -19, 4.4], [28, 16.5, 3.8], [-6, -2.5, 2.6], [38, -18, 4.0]]) {
    for (let i = 0; i < Math.floor(len / 0.28); i++) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 5, 8), chainMat);
      link.position.set(x, 10 - i * 0.28, z); link.rotation.y = i % 2 ? Math.PI / 2 : 0; link.rotation.x = i % 2 ? 0.4 : 0; b.scene.add(link);
    }
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 5, 10, Math.PI * 1.35), chainMat);
    hook.position.set(x, 10 - len - 0.05, z); hook.rotation.z = 0.7; b.scene.add(hook);
  }
  // Scrap metal offcuts near the furnaces.
  const scrapMat = std(0x6a5a4e, { roughness: 0.7, metalness: 0.45 });
  for (const [x, z, n] of [[-30, -11, 7], [22, 26, 8], [-19, -33, 6], [40, 8, 7]]) {
    for (let i = 0; i < n; i++) {
      const a = b.rng() * 6.28, d = b.rng() * 1.4;
      const p = b.box(x + Math.cos(a) * d, 0.06 + i * 0.055, z + Math.sin(a) * d, 0.5 + b.rng() * 1.1, 0.06, 0.22 + b.rng() * 0.5, scrapMat, { collide: false, nav: false });
      p.rotation.y = b.rng() * 6; p.rotation.z = (b.rng() - 0.5) * 0.25;
    }
  }

  // Ceiling lights + local lights.
  for (const [x, z] of [[-18, -18], [18, -18], [-18, 18], [18, 18], [0, 0], [36, 36], [-36, 36], [36, -36], [-36, -36]]) {
    addCeilingPanel(b, x, 9.55, z, 4.2, 0.85, 0xfff0d8, { intensity: 2.1 });
  }
  b.pointLight(-18, 8.2, -18, 0xffe3bd, 46, 34, { flicker: 0.1, speed: 8 });
  b.pointLight(18, 8.2, 18, 0xffd7a8, 46, 34);
  b.pointLight(0, 8.4, 0, 0xfff1dc, 34, 36);
  b.pointLight(36, 8.2, -30, 0xffc47a, 34, 26, { flicker: 0.16, speed: 13 });
  b.pointLight(-34, 8.2, 24, 0xffd8a3, 28, 26);

  // Wall signage.
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(22, 3.4), glowSign('IRONWORKS', { fg: '#ffb25c', border: '#814a1c', size: 110, sub: 'FOUNDRY · LINE 04' }));
  sign.position.set(0, 6.4, -half + 0.1); b.scene.add(sign);
  const sign2 = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.2), glowSign('CAUTION', { fg: '#ffd24c', bg: '#2a220c', border: '#ffd24c', size: 86 }));
  sign2.position.set(half - 0.12, 4.8, 0); sign2.rotation.y = -Math.PI / 2; b.scene.add(sign2);

  b.setSpawns([[-7, half - 8], [-3.5, half - 8], [0, half - 7.5], [3.5, half - 8], [7, half - 8]], [[-7, -half + 8], [-3.5, -half + 8], [0, -half + 7.5], [3.5, -half + 8], [7, -half + 8]]);
  b.thumbnail = { pos: new THREE.Vector3(0, 8.2, half - 5), look: new THREE.Vector3(0, 2.2, -12), fov: 72 };
}
