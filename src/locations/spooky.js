// Abandoned hospital and cemetery locations.

import * as THREE from 'three';
import { makeGroundTexture, addBush, addGrassTuft, addPebbles, addCrate } from '../world.js';
import { std, canvasTexture, addIndoorShell, addCeilingPanel, addBed, addTombstone, addGlassPanel } from '../mapkit.js';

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

function signPlane(b, mat, x, y, z, w, h, rotY = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.y = rotY; b.scene.add(m); return m;
}

function splatterTexture(seed = 1) {
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  return canvasTexture(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2, d = rnd() * 86;
      const x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d;
      g.fillStyle = `rgba(${70 + rnd() * 25},${12 + rnd() * 8},${10 + rnd() * 6},${0.35 + rnd() * 0.4})`;
      g.beginPath(); g.ellipse(x, y, 4 + rnd() * 24, 3 + rnd() * 15, rnd() * 3, 0, Math.PI * 2); g.fill();
      if (rnd() > 0.55) { g.beginPath(); g.ellipse(x + (rnd() - 0.5) * 60, y + (rnd() - 0.5) * 60, 2 + rnd() * 5, 2 + rnd() * 3, 0, 0, Math.PI * 2); g.fill(); }
    }
  });
}

export function buildHospital(b, def) {
  const half = b.half;
  b.ground('hospital', 0xffffff, 62);
  b.surface = 'tile';
  const wallMat = std(0x7d8a80, { roughness: 0.92 });
  const ceilMat = std(0x4c544f, { roughness: 0.95 });
  addIndoorShell(b, { ceilH: 5.8, wallMat, ceilMat, wainscot: std(0x475a51, { roughness: 0.85 }), wainH: 1.32 });
  // Wall panel seams and peeling stripes on the inner faces.
  const inner = half + 0.17;
  for (let x = -half + 4; x < half; x += 7) {
    b.box(x, 1.32, -inner + 0.02, 0.09, 4.3, 0.05, std(0x5d6a61, { roughness: 0.9 }), { collide: false, cast: false, receive: false });
    b.box(x, 1.32, inner - 0.02, 0.09, 4.3, 0.05, std(0x5d6a61, { roughness: 0.9 }), { collide: false, cast: false, receive: false });
  }
  const wall2 = std(0x849187, { roughness: 0.92 });
  const wallTrim = std(0x3d4c44, { roughness: 0.85 });
  const wardWall = (x, z, w, d, h = 3.4) => {
    b.box(x, 0, z, w, h, d, wall2, { collide: true, tag: 'ward-wall' });
    b.box(x, 0, z, w + 0.05, 1.1, d + 0.05, wallTrim, { collide: false, cast: false, nav: false });
    b.box(x, h, z, w + 0.14, 0.14, d + 0.14, std(0x58635c, { roughness: 0.8 }), { collide: false, cast: false, nav: false });
  };
  // Ward partitions with open doorways (gaps of 5-7 m for bot navigation).
  wardWall(-17, -24, 0.55, 19);
  wardWall(-34, -15, 20, 0.55);
  wardWall(17, -23, 0.55, 18);
  wardWall(33, -14, 18, 0.55);
  wardWall(-18, 21, 0.55, 16);
  wardWall(-34, 13, 18, 0.55);
  wardWall(18, 23, 0.55, 14);
  wardWall(34, 30, 18, 0.55);

  // Blood, drag marks and debris.
  const bloodMats = [1, 2, 3].map((s) => new THREE.MeshBasicMaterial({ map: splatterTexture(s), transparent: true, opacity: 0.82, depthWrite: false }));
  [[2, 7, 2.4, 1.2, 0], [-7, -8, 1.9, 1.0, 1], [13, 12, 2.6, 1.4, 2], [-24, 17, 2.1, 1.2, 0], [8, -27, 2.7, 1.5, 1], [-26, -21, 2.0, 1.1, 2], [27, -8, 1.7, 1.0, 0], [21, 29, 2.4, 1.2, 1], [-7, 34, 1.8, 1.0, 2], [37, 6, 2.2, 1.2, 0]].forEach(([x, z, w, d, mi]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bloodMats[mi]);
    m.scale.set(w * 2.2, d * 2.2, 1); m.rotation.x = -Math.PI / 2; m.rotation.z = b.rng() * 6; m.position.set(x, 0.03 + b.rng() * 0.004, z); b.scene.add(m);
  });
  const dragMat = std(0x4d1613, { transparent: true, opacity: 0.5, roughness: 0.6 });
  [[-10, 4, 7.5, 0.5, 0.5], [11, -3, 6.5, 0.4, -0.9], [20, 14, 5.0, 0.38, 0.2]].forEach(([x, z, len, wid, rot]) => b.plane(x, z, len, wid, dragMat, 0.034, rot));
  const paper = std(0xd8d6c9, { roughness: 0.95 });
  for (let i = 0; i < 34; i++) {
    const x = b.rand(-half + 4, half - 4), z = b.rand(-half + 4, half - 4);
    const p = b.plane(x, z, b.rand(0.2, 0.34), b.rand(0.28, 0.42), paper, 0.04 + b.rng() * 0.008, b.rng() * 6);
    p.castShadow = false;
  }

  // Nurse station (center-south).
  const counter = std(0x9aa79b, { roughness: 0.78 });
  const counterTop = std(0x505b54, { roughness: 0.55 });
  for (const [x, z, w, d] of [[0, 2.3, 10.2, 1.15], [-5.0, -0.75, 1.15, 6.0], [5.0, -0.75, 1.15, 6.0]]) {
    b.box(x, 0, z, w, 0.98, d, counter, { collide: true, tag: 'desk' });
    b.box(x, 0.98, z, w + 0.16, 0.08, d + 0.16, counterTop, { collide: false, nav: false });
  }
  b.box(0, 0, 2.92, 10.2, 1.0, 0.06, std(0x6d7b70, { roughness: 0.7 }), { collide: false, cast: false, nav: false });
  // Monitors on the desk.
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x7fe0a5, toneMapped: false });
  for (const sx of [-2.2, 0, 2.2]) {
    b.box(sx, 1.06, 2.0, 0.72, 0.46, 0.06, std(0x171a1c, { roughness: 0.4 }), { collide: false, nav: false, cast: false });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36), screenMat); scr.position.set(sx, 1.3, 1.965); scr.rotation.y = Math.PI; b.scene.add(scr);
    b.box(sx, 1.06, 2.04, 0.08, 0.2, 0.08, std(0x111315), { collide: false, nav: false, cast: false });
  }
  // Medicine shelves and chair inside the station.
  b.box(-3.6, 1.6, -2.8, 2.4, 0.08, 0.5, std(0x8a948c), { collide: false, nav: false });
  b.box(-3.6, 2.15, -2.8, 2.4, 0.08, 0.5, std(0x8a948c), { collide: false, nav: false });
  for (let i = 0; i < 12; i++) b.box(-4.6 + i * 0.19, 1.68 + (i % 2) * 0.55, -2.8, 0.1, 0.2, 0.1, std([0xd5d2c4, 0x9fb9a8, 0xc9a05a, 0xb4bfc7][i % 4], { roughness: 0.7 }), { collide: false, cast: false, nav: false });
  const deskChair = std(0x23292d, { roughness: 0.8 });
  b.box(-1.6, 0.44, 0.5, 0.6, 0.1, 0.6, deskChair, { collide: false, nav: false });
  b.box(-1.6, 0.5, 0.82, 0.58, 0.72, 0.1, deskChair, { collide: false, nav: false });
  b.cylinder(-1.6, 0, 0.5, 0.05, 0.05, 0.45, std(0x8c949b, { metalness: 0.6, roughness: 0.4 }), { collide: false, cast: false });

  // Beds throughout the wards.
  const bedMats = { frame: std(0x879097, { roughness: 0.4, metalness: 0.6 }), sheet: std(0xd5d9d2, { roughness: 0.92 }) };
  const beds = [[-27, -25, 0], [-36, -21, Math.PI / 2], [-22, -29, 0], [27, -25, 0], [36, -20, Math.PI / 2], [-27, 24, 0], [30, 24, 0], [-33, 36, Math.PI / 2], [10.5, 37.5, Math.PI / 2], [-10.5, -38, Math.PI / 2], [40, 4, Math.PI / 2], [-40, -4, Math.PI / 2], [0, -10, Math.PI / 2]];
  for (const [x, z, rot] of beds) addBed(b, x, z, rot, bedMats);
  // Room divider curtains.
  const curtainMat = new THREE.MeshStandardMaterial({ color: 0x9ab8ad, roughness: 0.95, transparent: true, opacity: 0.62, side: THREE.DoubleSide });
  const curtain = (x, z, rot, w = 3.3) => {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.0, 6, 1), curtainMat);
    const pos = c.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 5.2) * 0.07);
    c.geometry.computeVertexNormals();
    c.position.set(x, 2.95, z); c.rotation.y = rot; c.castShadow = true; b.scene.add(c);
    b.box(x, 4.42, z, rot ? 0.06 : w, 0.06, rot ? w : 0.06, std(0x7f8a92, { metalness: 0.6, roughness: 0.4 }), { collide: false, cast: false, nav: false });
  };
  curtain(-31.5, -25, 0, 5.2); curtain(31.5, -25, 0, 5.2); curtain(-28, 29, Math.PI / 2, 3.2); curtain(27, 28.5, 0, 4.6); curtain(13.6, 33.5, 0, 5.0); curtain(0, -7.2, 0, 5.6);
  // IV stands.
  const ivMetal = std(0xb8bec4, { roughness: 0.3, metalness: 0.75 });
  for (const [x, z] of [[-29, -23.6], [29, -23.5], [-29.5, 22.4], [32, 26.2], [8.3, 37.5], [0, 23.1]]) {
    b.cylinder(x, 0.08, z, 0.025, 0.025, 1.95, ivMetal, { collide: false, nav: false, seg: 8, cast: false });
    b.cylinder(x, 0, z, 0.26, 0.3, 0.06, ivMetal, { collide: false, nav: false, seg: 10, cast: false });
    const bag = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), std(0xc9d9cf, { roughness: 0.4, transparent: true, opacity: 0.6 }));
    bag.scale.set(0.7, 1.25, 0.5); bag.position.set(x + 0.1, 1.85, z); b.scene.add(bag);
    b.box(x - 0.1, 2.0, z, 0.32, 0.035, 0.035, ivMetal, { collide: false, cast: false, nav: false });
  }
  // Lockers / supply cabinets.
  const cabMat = std(0x77847f, { roughness: 0.55, metalness: 0.45 });
  const cabinets = [[-8, -14, 3.2, 2.05, 0.65], [8, -14, 3.2, 2.05, 0.65], [-42, 20, 0.65, 2.05, 3.0], [42, -28, 0.65, 2.05, 3.0], [24, 14, 2.6, 2.0, 0.65], [-24, 9, 2.6, 2.0, 0.65], [12, -10.5, 1.8, 2.1, 0.8], [-12.5, 12, 1.8, 2.1, 0.8]];
  for (const [x, z, w, h, d] of cabinets) {
    b.box(x, 0, z, w, h, d, cabMat, { collide: true, tag: 'cabinet' });
    const alongX = w > d;
    const n = Math.max(1, Math.round((alongX ? w : d) / 0.8));
    for (let i = 0; i < n; i++) {
      const off = (i + 0.5) / n - 0.5;
      if (alongX) { b.box(x + off * w, 0.52, z - d / 2 - 0.012, 0.035, 0.34, 0.03, std(0x2a3033), { collide: false, cast: false, nav: false }); b.box(x + off * w, 0.06, z - d / 2 - 0.012, w / n - 0.08, h - 0.12, 0.025, std(0x8f9c97, { roughness: 0.5, metalness: 0.4 }), { collide: false, cast: false, nav: false }); }
      else { b.box(x - w / 2 - 0.012, 0.52, z + off * d, 0.03, 0.34, 0.035, std(0x2a3033), { collide: false, cast: false, nav: false }); }
    }
  }
  // Wheelchair near the nurse station.
  const chair = new THREE.Group();
  const chrome = std(0xaab1b8, { roughness: 0.3, metalness: 0.7 });
  const seatM = std(0x22272b, { roughness: 0.85 });
  const cadd = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; chair.add(m); };
  cadd(new THREE.BoxGeometry(0.56, 0.07, 0.52), seatM, 0, 0.55, 0);
  cadd(new THREE.BoxGeometry(0.56, 0.62, 0.06), seatM, 0, 0.86, 0.26, -0.1);
  for (const sx of [-1, 1]) {
    cadd(new THREE.TorusGeometry(0.33, 0.035, 8, 22), chrome, sx * 0.36, 0.36, 0.04, 0, Math.PI / 2);
    cadd(new THREE.CylinderGeometry(0.02, 0.02, 0.52, 8), chrome, sx * 0.33, 0.86, -0.1, 0.9, 0, 0);
    cadd(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 8), chrome, sx * 0.3, 0.68, 0.32, 0, 0, 0);
    cadd(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10), seatM, sx * 0.3, 0.1, -0.38, 0, 0, Math.PI / 2);
  }
  chair.position.set(7.4, 0, 5.6); chair.rotation.y = -0.7; b.scene.add(chair);
  b.colliderRotated(7.4, 5.6, 0.95, 1.1, 1.1, -0.7, { tag: 'wheelchair' });

  // Flickering ceiling panels and lights.
  const panelSpots = [[-30, -25], [28, -25], [-29, 24], [29, 28], [0, 7], [-11, 35], [11, -35], [36, 2], [-36, 0], [0, -14]];
  for (const [x, z] of panelSpots) addCeilingPanel(b, x, 5.42, z, 3.4, 0.58, 0xdfeee6, { intensity: 1.3 });
  b.pointLight(0, 4.7, 5.5, 0xcfe6da, 22, 27);
  b.pointLight(-29, 4.5, -23, 0xb9e2d2, 30, 25, { flicker: 0.55, speed: 15 });
  b.pointLight(28, 4.5, -23, 0xc4e0d2, 24, 24, { flicker: 0.34, speed: 9 });
  b.pointLight(-29, 4.5, 23, 0x9ec7ba, 20, 23, { flicker: 0.22, speed: 7 });
  b.pointLight(29, 4.5, 27, 0xd2e5d0, 22, 24, { flicker: 0.4, speed: 18 });
  b.pointLight(0, 4.5, -33, 0xbfd8cb, 20, 23, { flicker: 0.2, speed: 5 });
  // A red emergency light over the west ward doorway.
  b.pointLight(-20, 3.3, -14, 0xff5040, 14, 12, { flicker: 0.5, speed: 2.2 });

  // Signage.
  signPlane(b, (() => { const t = canvasTexture(1024, 180, (g, w, h) => { g.fillStyle = '#26312c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#93a89b'; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#d7e4da'; g.font = '700 84px Bahnschrift, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ST. ALDRIC HOSPITAL', w / 2, h / 2); }); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, emissive: 0x44554c, emissiveIntensity: 0.35 }); })(), 0, 4.45, -half + 0.08, 13, 2.0, 0);
  signPlane(b, (() => { const t = canvasTexture(512, 160, (g, w, h) => { g.fillStyle = '#5d1612'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe6dd'; g.font = '700 78px Bahnschrift, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EMERGENCY', w / 2, h / 2); }); return new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.6, roughness: 0.5 }); })(), -20, 3.95, -14.32, 4.2, 1.1, 0);
  signPlane(b, (() => { const t = canvasTexture(512, 180, (g, w, h) => { g.fillStyle = '#d5d8cf'; g.fillRect(0, 0, w, h); g.fillStyle = '#29332f'; g.font = '700 66px Bahnschrift, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NURSE STATION', w / 2, h / 2); }); return new THREE.MeshBasicMaterial({ map: t, toneMapped: false }); })(), 0, 3.55, 2.25, 4.6, 0.95, 0);
  // Hanging cables and broken ceiling panels for decay.
  for (const [x, z, len] of [[-8, -20, 1.4], [12, 8, 1.1], [31, 6, 1.6], [-36, 30, 1.2]]) {
    b.box(x, 5.8 - len, z, 0.04, len, 0.04, std(0x14171a), { collide: false, cast: false, nav: false });
    const leaf = b.box(x + 0.45, 5.8 - len - 0.12, z, 1.0, 0.06, 0.55, std(0xa9b5ad, { roughness: 0.8 }), { collide: false, cast: false, nav: false });
    leaf.rotation.z = 0.35;
  }
  // Fallen ceiling tiles and plaster debris under the damaged panels.
  const tileMat = std(0xa9b5ad, { roughness: 0.9 });
  const debrisSpots = [[-30, -25], [28, -25], [-29, 24], [29, 28], [0, 7], [-11, 35], [11, -35], [36, 2], [-36, 0], [0, -14]];
  for (const [sx, sz] of debrisSpots) {
    for (let i = 0; i < 4; i++) {
      const a = b.rng() * 6.28, d = 0.8 + b.rng() * 2.2;
      const x = sx + Math.cos(a) * d, z = sz + Math.sin(a) * d;
      if (b.colliders.some((c) => x > c.minX - 0.4 && x < c.maxX + 0.4 && z > c.minZ - 0.4 && z < c.maxZ + 0.4)) continue;
      const shard = b.box(x, 0.045 + i * 0.012, z, 0.42 + b.rng() * 0.4, 0.035, 0.36 + b.rng() * 0.4, tileMat, { collide: false, cast: false, nav: false });
      shard.rotation.y = b.rng() * 6; shard.rotation.z = (b.rng() - 0.5) * 0.12;
    }
  }
  // Abandoned supply crates and boxes in corners.
  const boxMat = std(0x7d6a4d, { roughness: 0.92 });
  [[-11, 29, 1.5], [11, -30, 1.4], [39, 16, 1.6], [-40, -33, 1.5], [26, -36, 1.3]].forEach(([x, z, s]) => addCrate(b, x, z, s, boxMat, { trim: std(0x4c3d2a) }));
  b.setSpawns([[-7, half - 8], [-3.5, half - 8], [0, half - 7.5], [3.5, half - 8], [7, half - 8]], [[-7, -half + 8], [-3.5, -half + 8], [0, -half + 7.5], [3.5, -half + 8], [7, -half + 8]]);
  b.thumbnail = { pos: new THREE.Vector3(0, 4.4, half - 5), look: new THREE.Vector3(0, 1.3, -10), fov: 76 };
}

// ---------------------------------------------------------------------------
function addDeadTree(b, x, z, scale) {
  const bark = std(0x2b2622, { roughness: 0.96 });
  const g = new THREE.Group();
  const add = (r1, r2, len, px, py, pz, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, 9), bark);
    m.position.set(px, py, pz); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m;
  };
  add(0.16, 0.42, 5.4, 0, 2.7, 0);
  add(0.08, 0.16, 2.8, -0.8, 4.6, 0.1, 0, 0, 1.0);
  add(0.06, 0.14, 2.6, 0.85, 4.3, -0.1, 0.2, 0, -1.05);
  add(0.05, 0.11, 2.2, -1.5, 5.7, 0.2, 0.1, 0, 0.4);
  add(0.05, 0.1, 2.0, 1.55, 5.2, -0.2, -0.2, 0, 0.55);
  add(0.04, 0.1, 2.1, 0.2, 4.8, 0.8, -0.9, 0, 0.25);
  add(0.035, 0.07, 1.4, 2.1, 6.0, -0.2, 0, 0, 0.9);
  add(0.03, 0.06, 1.2, -1.1, 4.1, 0.2, 0.1, 0, 1.9);
  g.position.set(x, 0, z); g.scale.setScalar(scale); g.rotation.y = b.rng() * 6;
  b.scene.add(g);
  b.addCollider(x, z, 0.8 * scale, 0.8 * scale, 3.5, { tag: 'dead-tree' });
}

export function buildCemetery(b, def) {
  const half = b.half;
  b.ground('cemetery', 0xffffff, 96);
  b.surface = 'gravel';
  // Stone paths and central circle.
  const pathTex = makeGroundTexture('stone', 67); pathTex.repeat.set(2, 30);
  const pathMat = new THREE.MeshStandardMaterial({ color: 0x9a9da3, map: pathTex, roughness: 0.92 });
  b.plane(0, 0, 5.4, 108, pathMat, 0.022);
  const pathMat2 = pathMat.clone(); pathMat2.map = pathTex.clone(); pathMat2.map.repeat.set(30, 2); pathMat2.map.needsUpdate = true;
  b.plane(0, 0, 108, 5.0, pathMat2, 0.025);
  const circle = new THREE.Mesh(new THREE.CircleGeometry(8.6, 40), pathMat2);
  circle.rotation.x = -Math.PI / 2; circle.position.y = 0.03; circle.receiveShadow = true; b.scene.add(circle);

  // Wrought-iron perimeter fence (boundary collision is already in place).
  const iron = std(0x171b21, { roughness: 0.55, metalness: 0.7 });
  const e = half + 0.02;
  for (const sx of [-1, 1]) {
    b.box(sx * e, 0, 0, 0.12, 3.0, 108, iron, { collide: false, cast: false });
    b.box(0, 0, sx * e, 108, 3.0, 0.12, iron, { collide: false, cast: false });
    for (const y of [0.5, 1.25, 2.05, 2.85]) {
      b.box(sx * e, y, 0, 0.2, 0.1, 108, iron, { collide: false, cast: false });
      b.box(0, y, sx * e, 108, 0.1, 0.2, iron, { collide: false, cast: false });
    }
  }
  for (let i = -13; i <= 13; i++) {
    const p = i * 4.0;
    if (Math.abs(p) > half - 0.5) continue;
    for (const s of [-1, 1]) {
      b.box(s * e, 0, p, 0.22, 3.2, 0.22, iron, { collide: false, cast: false });
      b.box(p, 0, s * e, 0.22, 3.2, 0.22, iron, { collide: false, cast: false });
      b.cylinder(s * e, 3.2, p, 0.02, 0.16, 0.42, iron, { collide: false, cast: false, seg: 4 });
      b.cylinder(p, 3.2, s * e, 0.02, 0.16, 0.42, iron, { collide: false, cast: false, seg: 4 });
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.box(sx * e, 0, sz * e, 1.2, 3.9, 1.2, std(0x4f555c, { roughness: 0.95 }), { collide: false });
    b.box(sx * e, 3.9, sz * e, 1.35, 0.25, 1.35, std(0x3d4248, { roughness: 0.9 }), { collide: false });
  }

  // Gravestones.
  const stoneA = std(0x737a82, { roughness: 0.96 });
  const stoneB = std(0x5e656d, { roughness: 0.96 });
  const stoneC = std(0x858a8e, { roughness: 0.95 });
  const rows = [-39, -27, 27, 39];
  const cols = [-39, -31, -23, 23, 31, 39];
  let ti = 0;
  for (const z of rows) {
    for (const x of cols) {
      const variant = (ti * 7 + Math.floor(Math.abs(x) + Math.abs(z))) % 5 === 0 ? 2 : (ti % 4 === 1 ? 1 : 0);
      addTombstone(b, x + b.rand(-0.6, 0.6), z + b.rand(-0.6, 0.6), b.rand(-0.16, 0.16), variant, [stoneA, stoneB, stoneC][ti % 3]);
      ti++;
    }
  }
  for (const z of [-32, -19, 19, 32]) {
    for (const x of [-11, 11]) {
      addTombstone(b, x + b.rand(-0.5, 0.5), z + b.rand(-0.5, 0.5), b.rand(-0.2, 0.2), (ti % 3 === 0) ? 1 : 0, [stoneA, stoneB, stoneC][ti % 3]);
      ti++;
    }
  }
  // Tilted old stones a bit for age.
  // Large mausoleum (north-west).
  const cx = -31, cz = -35;
  const crypt = std(0x686f77, { roughness: 0.95 });
  const cryptD = std(0x4e545b, { roughness: 0.95 });
  b.box(cx, 0, cz, 11.0, 0.35, 10.5, cryptD, { collide: true, nav: false });
  b.box(cx, 0.35, cz, 9.0, 5.0, 7.4, crypt, { collide: true, tag: 'crypt' });
  b.box(cx, 5.35, cz, 9.6, 0.5, 8.0, cryptD, { collide: false, nav: false });
  const mRoof = new THREE.Mesh(new THREE.ConeGeometry(7.1, 2.4, 4), cryptD);
  mRoof.position.set(cx, 6.7, cz); mRoof.rotation.y = Math.PI / 4; mRoof.castShadow = true; b.scene.add(mRoof);
  for (const sx of [-1, 1]) {
    b.cylinder(cx + sx * 4.1, 0.35, cz + 4.2, 0.42, 0.5, 4.9, crypt, { collide: true, navRadius: 0.95, seg: 14 });
    b.box(cx + sx * 4.1, 0.35, cz + 4.2, 1.2, 0.35, 1.2, cryptD, { collide: false, nav: false });
    b.box(cx + sx * 4.1, 5.3, cz + 4.2, 1.25, 0.3, 1.25, cryptD, { collide: false, nav: false });
  }
  b.box(cx, 0.35, cz + 4.2, 9.6, 0.6, 2.0, cryptD, { collide: false, nav: false, cast: false });
  b.box(cx, 0.35, cz + 4.6, 10.8, 0.25, 2.8, cryptD, { collide: false, nav: false, cast: false });
  // Dark doorway with an eerie warm glow inside.
  const door = b.box(cx, 0.95, cz + 3.72, 2.2, 3.9, 0.14, std(0x07090c, { roughness: 0.9 }), { collide: false, nav: false, cast: false });
  const doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.8), new THREE.MeshBasicMaterial({ color: 0xff8c3a, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending }));
  doorGlow.position.set(cx, 2.4, cz + 3.80); b.scene.add(doorGlow);
  b.pointLight(cx, 2.8, cz + 5.2, 0xff9b4f, 24, 17, { flicker: 0.28, speed: 8 });
  signPlane(b, (() => { const t = canvasTexture(512, 120, (g, w, h) => { g.fillStyle = '#3c4248'; g.fillRect(0, 0, w, h); g.fillStyle = '#b9c0c6'; g.font = '700 52px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('HOLLOW HILL', w / 2, h / 2); }); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); })(), cx, 5.72, cz + 4.02, 4.6, 1.08, 0);
  // Smaller crypt (south-east).
  const dx = 30, dz = 35;
  b.box(dx, 0, dz, 9.0, 0.3, 8.6, cryptD, { collide: true, nav: false });
  b.box(dx, 0.3, dz, 7.2, 4.2, 6.4, crypt, { collide: true, tag: 'crypt' });
  b.box(dx, 4.5, dz, 7.8, 0.45, 7.0, cryptD, { collide: false, nav: false });
  const mRoof2 = new THREE.Mesh(new THREE.ConeGeometry(5.8, 2.0, 4), cryptD);
  mRoof2.position.set(dx, 5.65, dz); mRoof2.rotation.y = Math.PI / 4; mRoof2.castShadow = true; b.scene.add(mRoof2);
  for (const sx of [-1, 1]) b.cylinder(dx + sx * 3.2, 0.3, dz - 3.6, 0.36, 0.43, 4.1, crypt, { collide: true, navRadius: 0.95, seg: 14 });
  b.box(dx, 0.3, dz - 3.6, 7.6, 0.5, 1.8, cryptD, { collide: false, nav: false, cast: false });
  b.box(dx, 0.86, dz - 3.24, 1.9, 3.3, 0.14, std(0x07090c, { roughness: 0.9 }), { collide: false, nav: false, cast: false });
  b.pointLight(dx, 2.4, dz - 4.8, 0x93aeff, 20, 16, { flicker: 0.3, speed: 6 });

  // Central Celtic-style memorial cross.
  const mon = std(0x6d747c, { roughness: 0.93 });
  b.box(0, 0, 0, 3.2, 0.45, 3.2, cryptD, { collide: true, tag: 'monument' });
  b.box(0, 0.45, 0, 2.0, 0.55, 2.0, crypt, { collide: true, nav: false });
  b.rbox(0, 1.0, 0, 0.52, 3.9, 0.42, mon, { collide: true, r: 0.1 });
  b.rbox(0, 3.35, 0, 2.35, 0.5, 0.42, mon, { collide: false, nav: false, r: 0.1 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.13, 10, 28), mon);
  ring.position.set(0, 3.6, 0); b.scene.add(ring);
  // Candles.
  const candleMat = std(0xded8c8, { roughness: 0.8 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb24d, toneMapped: false });
  const candle = (x, z, h = 0.24) => {
    b.cylinder(x, 0.02, z, 0.05, 0.065, h, candleMat, { collide: false, cast: false, seg: 8 });
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.17, 7), flameMat);
    f.position.set(x, 0.02 + h + 0.09, z); b.scene.add(f);
  };
  for (const [x, z] of [[-1.4, 1.5], [1.4, 1.5], [-1.4, -1.5], [1.4, -1.5], [cx - 2.2, cz + 4.9], [cx + 2.0, cz + 5.1], [dx - 1.8, dz - 4.3], [dx + 1.8, dz - 4.3], [-39, 40], [39, -28], [-22, -27], [22, 27]]) candle(x, z, b.rand(0.18, 0.42));
  // Dead trees.
  const trees = [[-15, -27, 1.15], [16, 25, 1.1], [-41, 11, 1.2], [42, -12, 1.15], [10, -37, 1.0], [-11, 37, 1.05], [26, -43, 1.1], [-26, 42, 1.05], [43, 30, 1.2], [-43, -10, 1.15], [19, -12, 0.95], [-19, 12, 0.95]];
  for (const [x, z, s] of trees) addDeadTree(b, x, z, s);
  // Dry grass, withered shrubs, fallen leaves and gravel stones.
  scatterOpen(b, 120, (x, z) => { if (Math.abs(x) > 3.4 && Math.abs(z) > 3.4) addGrassTuft(b, x, z, { h: 0.4, w: 0.68, color: b.rng() > 0.5 ? 0x8f8f68 : 0x9a8460, planes: 3 }); }, 0.3);
  scatterOpen(b, 26, (x, z) => addBush(b, x, z, 0.45 + b.rng() * 0.45, { leafTex: false, color: b.rng() > 0.5 ? 0x4a4b38 : 0x5a503c }), 0.8);
  const leafMat = std(0x8a6a3f, { roughness: 0.95, side: THREE.DoubleSide });
  for (let i = 0; i < 90; i++) {
    const x = b.rand(-half + 3, half - 3), z = b.rand(-half + 3, half - 3);
    if (Math.abs(x) < 3.2 || Math.abs(z) < 3.2) continue;
    if (b.colliders.some((c) => x > c.minX - 0.2 && x < c.maxX + 0.2 && z > c.minZ - 0.2 && z < c.maxZ + 0.2)) continue;
    const lf = b.plane(x, z, 0.16 + b.rng() * 0.14, 0.1 + b.rng() * 0.08, leafMat, 0.042 + b.rng() * 0.008, b.rng() * 6, 0.5 + b.rng() * 0.6);
    lf.castShadow = false;
  }
  for (const [x, z] of [[-20, -10], [22, 9], [-6, 36], [12, -32], [38, 20], [-38, 26], [4, 9], [-13, 20]]) addPebbles(b, x, z, 7, { color: 0x70757b, radius: 1.8, size: 0.11 });
  // Low tombstones / rocks and a few open grave slabs for cover variety.
  for (const [x, z] of [[-6, 26, 3.4, 0.5], [6, -26, 3.4, -0.4], [33, -27, 3.0, 0.2]]) {
    b.rbox(x, 0, z, 3.2, 0.35, 1.7, crypt, { rotY: 0.08, collide: true, r: 0.08, tag: 'slab' });
    b.box(x, 0.35, z, 2.6, 0.06, 1.25, std(0x141a1c, { roughness: 0.98 }), { collide: false, cast: false, nav: false });
  }

  // Ghost lights.
  b.pointLight(0, 5.5, 0, 0x7f9fe8, 34, 34);
  b.pointLight(0, 4.5, -34, 0x6f8edb, 24, 26);
  b.pointLight(-30, 4.2, 30, 0x86a3ea, 22, 24, { flicker: 0.15, speed: 3 });
  b.pointLight(34, 4.2, -24, 0x8fa8e8, 22, 24);

  // Low drifting mist sheets.
  const mistTex = canvasTexture(256, 128, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    grd.addColorStop(0, 'rgba(190,210,245,0.55)');
    grd.addColorStop(0.45, 'rgba(160,185,230,0.26)');
    grd.addColorStop(1, 'rgba(120,150,210,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });
  const mists = [];
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, color: 0x9eb9ee });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(b.rand(12, 20), b.rand(4.2, 6.5)), mat);
    m.position.set(b.rand(-half + 8, half - 8), b.rand(1.7, 3.0), b.rand(-half + 8, half - 8));
    m.rotation.y = b.rand(0, Math.PI);
    b.scene.add(m);
    mists.push({ m, baseX: m.position.x, ph: b.rng() * 9, sp: 0.06 + b.rng() * 0.08, baseOp: 0.18 + b.rng() * 0.18 });
  }
  b.animators.push((dt, t) => {
    for (const mi of mists) {
      mi.m.position.x = mi.baseX + Math.sin(t * mi.sp + mi.ph) * 2.2;
      mi.m.material.opacity = mi.baseOp * (0.75 + 0.25 * Math.sin(t * 0.4 + mi.ph));
      mi.m.rotation.y += dt * 0.015 * Math.sin(mi.ph);
    }
  });
  // Will-o'-the-wisp particles.
  const wispGeo = new THREE.BufferGeometry();
  const wispPos = new Float32Array(70 * 3);
  const wispSeed = [];
  for (let i = 0; i < 70; i++) {
    wispSeed.push({ x: b.rand(-half + 4, half - 4), z: b.rand(-half + 4, half - 4), y: b.rand(0.5, 4.2), ph: b.rng() * 9, sp: 0.2 + b.rng() * 0.5 });
    wispPos[i * 3] = wispSeed[i].x; wispPos[i * 3 + 1] = wispSeed[i].y; wispPos[i * 3 + 2] = wispSeed[i].z;
  }
  wispGeo.setAttribute('position', new THREE.BufferAttribute(wispPos, 3));
  const wisps = new THREE.Points(wispGeo, new THREE.PointsMaterial({ color: 0xa9c2ff, size: 0.18, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
  b.scene.add(wisps);
  b.animators.push((dt, t) => {
    const p = wispGeo.attributes.position.array;
    for (let i = 0; i < wispSeed.length; i++) {
      const s = wispSeed[i];
      p[i * 3] = s.x + Math.sin(t * s.sp + s.ph) * 1.8;
      p[i * 3 + 1] = s.y + Math.sin(t * s.sp * 1.7 + s.ph * 2) * 0.7;
      p[i * 3 + 2] = s.z + Math.cos(t * s.sp * 0.8 + s.ph) * 1.4;
    }
    wispGeo.attributes.position.needsUpdate = true;
  });

  b.setSpawns([[-7, half - 8], [-3.5, half - 8], [0, half - 8], [3.5, half - 8], [7, half - 8]], [[-7, -half + 8], [-3.5, -half + 8], [0, -half + 8], [3.5, -half + 8], [7, -half + 8]]);
  b.thumbnail = { pos: new THREE.Vector3(28, 14, half + 20), look: new THREE.Vector3(-3, 2, -8), fov: 56 };
}
