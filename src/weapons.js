// Realistic procedural weapon models for first-person view and third-person rigs.
// Barrel points along -Z. Origin sits at the grip / trigger area.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function makeWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#6f3417';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const y = Math.random() * 256;
    g.strokeStyle = `rgba(${30 + Math.random() * 40}, ${12 + Math.random() * 16}, 6, ${0.12 + Math.random() * 0.3})`;
    g.lineWidth = 1 + Math.random() * 3;
    g.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const yy = y + Math.sin(x * 0.035 + i) * 5 + Math.sin(x * 0.12 + i * 2.1) * 1.5;
      if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGripTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#18191b';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(255,255,255,0.07)';
  for (let y = 4; y < 128; y += 8) {
    for (let x = 4 + ((y / 8) % 2) * 4; x < 128; x += 8) {
      g.beginPath();
      g.arc(x, y, 1.6, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

const woodTex = makeWoodTexture();
const gripTex = makeGripTexture();

const MAT = {
  steel: new THREE.MeshStandardMaterial({ color: 0x3a3e45, metalness: 0.92, roughness: 0.32 }),
  darkSteel: new THREE.MeshStandardMaterial({ color: 0x1c1f23, metalness: 0.88, roughness: 0.4 }),
  blued: new THREE.MeshStandardMaterial({ color: 0x222932, metalness: 0.95, roughness: 0.24 }),
  brightSteel: new THREE.MeshStandardMaterial({ color: 0xaeb5bf, metalness: 0.98, roughness: 0.2 }),
  polymer: new THREE.MeshStandardMaterial({ color: 0x1a1c1e, metalness: 0.08, roughness: 0.78 }),
  polymerGray: new THREE.MeshStandardMaterial({ color: 0x2c3035, metalness: 0.12, roughness: 0.72 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x0e0f10, metalness: 0.0, roughness: 0.95 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa9673a, map: woodTex, metalness: 0.0, roughness: 0.52 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x7a4526, map: woodTex, metalness: 0.0, roughness: 0.56 }),
  bakelite: new THREE.MeshStandardMaterial({ color: 0x9c4a1e, metalness: 0.05, roughness: 0.46 }),
  grip: new THREE.MeshStandardMaterial({ color: 0x8a8f96, map: gripTex, metalness: 0.15, roughness: 0.82 }),
  gripDark: new THREE.MeshStandardMaterial({ color: 0x3a3d42, map: gripTex, metalness: 0.1, roughness: 0.84 }),
  tan: new THREE.MeshStandardMaterial({ color: 0x9a8663, metalness: 0.05, roughness: 0.78 }),
  olive: new THREE.MeshStandardMaterial({ color: 0x4b5038, metalness: 0.1, roughness: 0.75 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc99a3a, metalness: 1.0, roughness: 0.26 }),
  lens: new THREE.MeshPhysicalMaterial({ color: 0x18304a, metalness: 0.6, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03 }),
  lensRed: new THREE.MeshPhysicalMaterial({ color: 0x3a0c0c, metalness: 0.6, roughness: 0.05, emissive: 0x330000 }),
};

function rb(parent, w, h, d, r, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const geo = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w * 0.48, h * 0.48, d * 0.48));
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function cyl(parent, rTop, rBot, h, mat, x = 0, y = 0, z = 0, axis = 'z', seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat);
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  else if (axis === 'x') m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function torus(parent, radius, tube, mat, x, y, z, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 24, arc), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function profile(parent, pts, thickness, mat, bevel = 0.006) {
  const shape = new THREE.Shape();
  pts.forEach(([z, y], i) => {
    if (i === 0) shape.moveTo(-z, y); else shape.lineTo(-z, y);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.y = Math.PI / 2;
  m.position.x = -thickness / 2;
  m.castShadow = true;
  parent.add(m);
  return m;
}

function addTopRail(parent, zStart, zEnd, y, width = 0.026) {
  rb(parent, width, 0.012, Math.abs(zEnd - zStart), 0.003, MAT.darkSteel, 0, y, (zStart + zEnd) / 2);
  const n = Math.floor(Math.abs(zEnd - zStart) / 0.024);
  for (let i = 0; i < n; i++) {
    rb(parent, width * 0.9, 0.008, 0.012, 0.002, MAT.steel, 0, y + 0.009, Math.min(zStart, zEnd) + (i + 0.5) * (Math.abs(zEnd - zStart) / n));
  }
}

function addIronSights(parent, rearZ, frontZ, baseY, { ak = false } = {}) {
  rb(parent, 0.032, 0.012, 0.035, 0.004, MAT.darkSteel, 0, baseY, rearZ);
  if (ak) {
    rb(parent, 0.008, 0.03, 0.014, 0.003, MAT.darkSteel, -0.013, baseY + 0.022, rearZ);
    rb(parent, 0.008, 0.03, 0.014, 0.003, MAT.darkSteel, 0.013, baseY + 0.022, rearZ);
    rb(parent, 0.006, 0.009, 0.012, 0.002, MAT.darkSteel, 0, baseY + 0.012, rearZ);
  } else {
    rb(parent, 0.026, 0.02, 0.012, 0.003, MAT.darkSteel, 0, baseY + 0.013, rearZ);
    rb(parent, 0.008, 0.016, 0.02, 0.002, MAT.darkSteel, 0, baseY + 0.025, rearZ);
  }
  rb(parent, 0.022, 0.02, 0.035, 0.004, MAT.darkSteel, 0, baseY, frontZ);
  rb(parent, 0.006, 0.032, 0.008, 0.002, MAT.darkSteel, 0, baseY + 0.026, frontZ);
  rb(parent, 0.02, 0.006, 0.012, 0.002, MAT.darkSteel, 0, baseY + 0.041, frontZ);
}

function addTrigger(parent, y = -0.06, z = -0.005, frontZ = -0.075) {
  rb(parent, 0.012, 0.034, 0.014, 0.004, MAT.darkSteel, 0, y - 0.01, z - 0.018, 0.25, 0, 0);
  torus(parent, 0.032, 0.0055, MAT.darkSteel, 0, y - 0.006, (z + frontZ) / 2, 0, Math.PI / 2, 0, Math.PI);
}

function finalize(group, data) {
  group.userData = { muzzle: new THREE.Vector3(0, data.muzzleY ?? 0.02, data.muzzleZ), eject: new THREE.Vector3(0.035, data.ejectY ?? 0.035, data.ejectZ ?? -0.06), ...data };
  group.traverse((o) => { if (o.isMesh) { o.frustumCulled = true; } });
  return group;
}

// ---------------------------------------------------------------------------
function buildAK() {
  const g = new THREE.Group();
  // Receiver + dust cover.
  rb(g, 0.056, 0.075, 0.33, 0.012, MAT.darkSteel, 0, 0.015, -0.085);
  rb(g, 0.052, 0.04, 0.26, 0.018, MAT.steel, 0, 0.062, -0.08);
  rb(g, 0.02, 0.012, 0.19, 0.006, MAT.steel, 0.02, 0.035, -0.09, 0, 0, -0.25);
  // Stock (wood) + butt plate.
  profile(g, [[0.085, 0.045], [0.11, 0.055], [0.37, 0.03], [0.385, 0.0], [0.38, -0.07], [0.33, -0.085], [0.13, -0.025], [0.085, -0.03]], 0.034, MAT.wood, 0.007);
  rb(g, 0.038, 0.115, 0.022, 0.007, MAT.darkSteel, 0, -0.015, 0.39, -0.2, 0, 0);
  rb(g, 0.036, 0.014, 0.2, 0.004, MAT.woodDark, 0, 0.058, 0.24, 0.08, 0, 0);
  // Pistol grip.
  rb(g, 0.038, 0.115, 0.058, 0.016, MAT.bakelite, 0, -0.1, 0.028, -0.32, 0, 0);
  rb(g, 0.04, 0.012, 0.06, 0.005, MAT.darkSteel, 0, -0.048, 0.02, -0.3, 0, 0);
  addTrigger(g, -0.052, -0.012, -0.07);
  // Handguard / gas tube.
  rb(g, 0.058, 0.064, 0.25, 0.014, MAT.wood, 0, 0.02, -0.36);
  rb(g, 0.044, 0.042, 0.17, 0.014, MAT.woodDark, 0, 0.072, -0.33);
  // Vent cut-outs.
  for (let i = 0; i < 3; i++) rb(g, 0.06, 0.011, 0.028, 0.004, MAT.darkSteel, 0, 0.012, -0.31 - i * 0.055);
  // Gas block + barrel + front sight + muzzle brake.
  rb(g, 0.036, 0.06, 0.05, 0.01, MAT.darkSteel, 0, 0.055, -0.505, -0.35, 0, 0);
  cyl(g, 0.0125, 0.014, 0.47, MAT.blued, 0, 0.032, -0.55);
  cyl(g, 0.016, 0.016, 0.07, MAT.blued, 0, 0.036, -0.69);
  rb(g, 0.04, 0.052, 0.036, 0.008, MAT.darkSteel, 0, 0.058, -0.675);
  rb(g, 0.007, 0.045, 0.012, 0.003, MAT.darkSteel, 0, 0.094, -0.675);
  rb(g, 0.028, 0.008, 0.014, 0.003, MAT.darkSteel, 0, 0.114, -0.675);
  // Sights + cleaning rod.
  addIronSights(g, -0.17, -0.66, 0.087, { ak: true });
  cyl(g, 0.005, 0.005, 0.52, MAT.steel, 0, 0.012, -0.49);
  // Charging handle.
  rb(g, 0.07, 0.012, 0.02, 0.005, MAT.steel, 0.018, 0.04, -0.17, 0, 0, 0.25);
  // Curved magazine.
  const mag = new THREE.Group();
  g.add(mag);
  const segs = 4;
  let my = -0.06, mz = -0.115, ang = 0.1;
  for (let i = 0; i < segs; i++) {
    rb(mag, 0.044, 0.075, 0.074, 0.012, MAT.bakelite, 0, my - i * 0.062, mz - i * 0.018, ang + i * 0.1, 0, 0);
    rb(mag, 0.047, 0.008, 0.076, 0.003, MAT.darkSteel, 0, my - i * 0.062 + 0.034, mz - i * 0.018 + 0.006, ang + i * 0.1, 0, 0);
  }
  rb(mag, 0.047, 0.022, 0.078, 0.006, MAT.darkSteel, 0, my - segs * 0.062 + 0.012, mz - segs * 0.018 + 0.018, ang + segs * 0.1, 0, 0);
  mag.position.set(0, 0, 0);
  // Ejection port.
  rb(g, 0.006, 0.022, 0.065, 0.002, MAT.brightSteel, 0.029, 0.032, -0.13);
  return finalize(g, { id: 'ak47', muzzleZ: -0.735, muzzleY: 0.036, ejectZ: -0.13, ejectY: 0.04, mag, bolt: g.children[0], scoped: false });
}

function buildM4() {
  const g = new THREE.Group();
  // Upper + lower receiver.
  rb(g, 0.05, 0.062, 0.31, 0.012, MAT.steel, 0, 0.036, -0.06);
  rb(g, 0.052, 0.058, 0.22, 0.012, MAT.darkSteel, 0, -0.012, -0.055);
  rb(g, 0.03, 0.038, 0.06, 0.008, MAT.darkSteel, 0, 0.006, -0.21);
  // Rail + handguard.
  rb(g, 0.054, 0.064, 0.31, 0.018, MAT.polymer, 0, 0.034, -0.36);
  addTopRail(g, 0.085, -0.52, 0.066, 0.026);
  const vents = 6;
  for (let i = 0; i < vents; i++) {
    rb(g, 0.058, 0.012, 0.03, 0.004, MAT.darkSteel, 0, 0.036, -0.25 - i * 0.048);
  }
  rb(g, 0.06, 0.012, 0.16, 0.004, MAT.darkSteel, 0, 0.0, -0.36);
  // Barrel + flash hider.
  cyl(g, 0.0105, 0.0105, 0.32, MAT.blued, 0, 0.034, -0.63);
  cyl(g, 0.017, 0.015, 0.07, MAT.darkSteel, 0, 0.034, -0.79);
  for (let i = 0; i < 4; i++) rb(g, 0.04, 0.005, 0.01, 0.002, MAT.darkSteel, 0, 0.034, -0.765 - i * 0.015);
  // Buffer tube + collapsible stock.
  cyl(g, 0.021, 0.021, 0.2, MAT.steel, 0, 0.022, 0.18);
  profile(g, [[0.11, 0.055], [0.31, 0.06], [0.35, 0.045], [0.35, -0.075], [0.3, -0.085], [0.24, -0.05], [0.12, -0.02]], 0.044, MAT.polymer, 0.008);
  rb(g, 0.048, 0.14, 0.022, 0.007, MAT.rubber, 0, -0.012, 0.355, -0.08, 0, 0);
  rb(g, 0.048, 0.016, 0.14, 0.006, MAT.darkSteel, 0, 0.035, 0.24);
  // Grip + trigger guard.
  rb(g, 0.036, 0.105, 0.05, 0.014, MAT.polymer, 0, -0.1, 0.018, -0.3, 0, 0);
  addTrigger(g, -0.05, -0.005, -0.07);
  // Straight magazine.
  const mag = new THREE.Group();
  g.add(mag);
  rb(mag, 0.04, 0.17, 0.062, 0.008, MAT.polymerGray, 0, -0.145, -0.095, 0.1, 0, 0);
  rb(mag, 0.043, 0.012, 0.066, 0.003, MAT.darkSteel, 0, -0.055, -0.09, 0.1, 0, 0);
  rb(mag, 0.043, 0.02, 0.066, 0.005, MAT.darkSteel, 0, -0.232, -0.105, 0.1, 0, 0);
  // Flip-up sights + charging handle + ejection port + forward assist.
  addIronSights(g, -0.15, -0.515, 0.079);
  rb(g, 0.04, 0.012, 0.03, 0.004, MAT.darkSteel, 0, 0.075, 0.07);
  rb(g, 0.006, 0.022, 0.06, 0.002, MAT.brightSteel, 0.027, 0.036, -0.07);
  rb(g, 0.014, 0.018, 0.04, 0.004, MAT.darkSteel, 0.03, 0.02, 0.035);
  // Small red-dot style rear aperture.
  rb(g, 0.014, 0.004, 0.014, 0.001, MAT.brightSteel, 0, 0.102, -0.15);
  return finalize(g, { id: 'm4a4', muzzleZ: -0.83, muzzleY: 0.034, ejectZ: -0.07, ejectY: 0.042, mag, scoped: false });
}

function buildAWP() {
  const g = new THREE.Group();
  // Chassis body (olive green polymer).
  rb(g, 0.06, 0.095, 0.4, 0.016, MAT.olive, 0, -0.005, -0.05);
  rb(g, 0.064, 0.06, 0.3, 0.016, MAT.olive, 0, 0.035, -0.22);
  // Receiver.
  rb(g, 0.056, 0.07, 0.28, 0.012, MAT.steel, 0, 0.062, -0.075);
  cyl(g, 0.016, 0.018, 0.28, MAT.blued, 0, 0.062, 0.13);
  // Heavy free-floating barrel.
  cyl(g, 0.016, 0.019, 0.62, MAT.blued, 0, 0.062, -0.51);
  cyl(g, 0.024, 0.024, 0.085, MAT.darkSteel, 0, 0.062, -0.8);
  rb(g, 0.05, 0.07, 0.045, 0.012, MAT.olive, 0, 0.02, -0.29);
  // Stock with cheek rest + thumbhole.
  profile(g, [[0.1, 0.07], [0.38, 0.085], [0.43, 0.06], [0.43, -0.11], [0.36, -0.125], [0.3, -0.045], [0.18, -0.03], [0.12, -0.02]], 0.052, MAT.olive, 0.012);
  rb(g, 0.064, 0.035, 0.2, 0.014, MAT.polymerGray, 0, 0.1, 0.25, -0.04, 0, 0);
  rb(g, 0.06, 0.15, 0.025, 0.01, MAT.rubber, 0, -0.018, 0.43);
  // Grip.
  rb(g, 0.04, 0.115, 0.055, 0.016, MAT.polymer, 0, -0.1, 0.02, -0.28, 0, 0);
  addTrigger(g, -0.05, -0.002, -0.07);
  // Magazine.
  const mag = new THREE.Group();
  g.add(mag);
  rb(mag, 0.044, 0.09, 0.09, 0.008, MAT.darkSteel, 0, -0.07, -0.06);
  rb(mag, 0.047, 0.014, 0.094, 0.004, MAT.steel, 0, -0.112, -0.06);
  // Bolt handle.
  const bolt = new THREE.Group();
  g.add(bolt);
  cyl(bolt, 0.009, 0.009, 0.075, MAT.steel, 0.055, 0.068, 0.02, 'x');
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), MAT.brightSteel);
  knob.position.set(0.1, 0.068, 0.02);
  bolt.add(knob);
  // Big scope.
  const scope = new THREE.Group();
  g.add(scope);
  const sy = 0.155;
  cyl(scope, 0.027, 0.027, 0.29, MAT.blued, 0, sy, -0.08);
  cyl(scope, 0.044, 0.03, 0.13, MAT.blued, 0, sy, -0.285);
  cyl(scope, 0.042, 0.03, 0.09, MAT.blued, 0, sy, 0.105);
  cyl(scope, 0.041, 0.041, 0.012, MAT.rubber, 0, sy, 0.152);
  cyl(scope, 0.045, 0.045, 0.008, MAT.rubber, 0, sy, -0.352);
  // Lens glass.
  const lensGeo = new THREE.CircleGeometry(0.036, 24);
  const lensF = new THREE.Mesh(lensGeo, MAT.lens); lensF.position.set(0, sy, -0.357); lensF.rotation.y = Math.PI; scope.add(lensF);
  const lensB = new THREE.Mesh(lensGeo, MAT.lens); lensB.position.set(0, sy, 0.159); lensB.scale.setScalar(0.9); scope.add(lensB);
  // Turrets.
  cyl(scope, 0.018, 0.018, 0.036, MAT.steel, 0, sy + 0.045, -0.08, 'y');
  cyl(scope, 0.018, 0.018, 0.034, MAT.steel, 0.045, sy, -0.08, 'x');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    rb(scope, 0.006, 0.008, 0.006, 0.001, MAT.darkSteel, Math.cos(a) * 0.019, sy + 0.065, -0.08 + Math.sin(a) * 0.019);
  }
  // Scope rings + rail mounts.
  [-0.19, 0.01].forEach((z) => {
    torus(scope, 0.028, 0.008, MAT.darkSteel, 0, sy, z, 0, 0, 0);
    rb(scope, 0.034, 0.04, 0.03, 0.006, MAT.darkSteel, 0, sy - 0.05, z);
  });
  rb(g, 0.034, 0.012, 0.26, 0.004, MAT.darkSteel, 0, 0.101, -0.07);
  // Bipod (folded).
  cyl(g, 0.008, 0.009, 0.34, MAT.darkSteel, 0.035, 0.005, -0.5, 'z');
  cyl(g, 0.008, 0.009, 0.34, MAT.darkSteel, -0.035, 0.005, -0.5, 'z');
  return finalize(g, { id: 'awp', muzzleZ: -0.85, muzzleY: 0.062, ejectZ: -0.03, ejectY: 0.08, mag, bolt, scope, scoped: true });
}

function buildSSG() {
  const g = new THREE.Group();
  // Light tactical chassis.
  rb(g, 0.055, 0.085, 0.36, 0.018, MAT.polymerGray, 0, -0.002, -0.04);
  rb(g, 0.06, 0.05, 0.34, 0.018, MAT.polymerGray, 0, 0.032, -0.26);
  rb(g, 0.05, 0.062, 0.25, 0.012, MAT.steel, 0, 0.058, -0.065);
  // Skeleton stock.
  profile(g, [[0.085, 0.065], [0.3, 0.07], [0.355, 0.04], [0.36, -0.095], [0.31, -0.105], [0.29, -0.03], [0.18, -0.02], [0.085, -0.025]], 0.04, MAT.polymerGray, 0.01);
  rb(g, 0.052, 0.13, 0.085, 0.02, MAT.rubber, 0, -0.012, 0.315, 0, 0, 0);
  // Cutout effect on stock.
  rb(g, 0.045, 0.05, 0.13, 0.012, MAT.darkSteel, 0, 0.0, 0.2);
  // Barrel + muzzle brake.
  cyl(g, 0.011, 0.013, 0.6, MAT.blued, 0, 0.058, -0.49);
  cyl(g, 0.021, 0.016, 0.075, MAT.darkSteel, 0, 0.058, -0.785);
  for (let i = 0; i < 3; i++) rb(g, 0.036, 0.008, 0.014, 0.002, MAT.steel, 0, 0.058, -0.77 - i * 0.02);
  // Grip + trigger.
  rb(g, 0.036, 0.105, 0.05, 0.014, MAT.polymer, 0, -0.098, 0.018, -0.28, 0, 0);
  addTrigger(g, -0.05, -0.004, -0.068);
  // Sling swivel / bolt.
  const bolt = new THREE.Group();
  g.add(bolt);
  cyl(bolt, 0.008, 0.008, 0.07, MAT.steel, 0.05, 0.07, -0.1, 'x');
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), MAT.brightSteel);
  knob.position.set(0.092, 0.07, -0.1);
  bolt.add(knob);
  // Magazine.
  const mag = new THREE.Group();
  g.add(mag);
  rb(mag, 0.038, 0.085, 0.075, 0.008, MAT.polymer, 0, -0.07, -0.075);
  rb(mag, 0.042, 0.014, 0.08, 0.004, MAT.steel, 0, -0.113, -0.075);
  // Compact scope.
  const scope = new THREE.Group();
  g.add(scope);
  const sy = 0.14;
  cyl(scope, 0.022, 0.022, 0.3, MAT.darkSteel, 0, sy, -0.09);
  cyl(scope, 0.034, 0.025, 0.1, MAT.darkSteel, 0, sy, -0.275);
  cyl(scope, 0.031, 0.025, 0.075, MAT.darkSteel, 0, sy, 0.09);
  const lensGeo = new THREE.CircleGeometry(0.028, 24);
  const lensF = new THREE.Mesh(lensGeo, MAT.lens); lensF.position.set(0, sy, -0.327); lensF.rotation.y = Math.PI; scope.add(lensF);
  const lensB = new THREE.Mesh(lensGeo, MAT.lens); lensB.position.set(0, sy, 0.129); lensB.scale.setScalar(0.9); scope.add(lensB);
  cyl(scope, 0.014, 0.014, 0.03, MAT.steel, 0, sy + 0.035, -0.09, 'y');
  cyl(scope, 0.014, 0.014, 0.028, MAT.steel, 0.035, sy, -0.09, 'x');
  [-0.18, 0.0].forEach((z) => {
    torus(scope, 0.024, 0.007, MAT.darkSteel, 0, sy, z, 0, 0, 0);
    rb(scope, 0.03, 0.036, 0.026, 0.006, MAT.darkSteel, 0, sy - 0.044, z);
  });
  addTopRail(g, 0.05, -0.3, 0.092, 0.026);
  return finalize(g, { id: 'ssg08', muzzleZ: -0.835, muzzleY: 0.058, ejectZ: -0.06, ejectY: 0.075, mag, bolt, scope, scoped: true });
}

function buildM249() {
  const g = new THREE.Group();
  // Heavy receiver + feed tray cover.
  rb(g, 0.075, 0.095, 0.44, 0.014, MAT.darkSteel, 0, 0.01, -0.08);
  rb(g, 0.068, 0.032, 0.26, 0.01, MAT.steel, 0, 0.068, -0.08);
  // Barrel assembly + heat shield + carry handle.
  rb(g, 0.05, 0.06, 0.26, 0.014, MAT.steel, 0, 0.03, -0.38);
  for (let i = 0; i < 4; i++) rb(g, 0.056, 0.012, 0.025, 0.004, MAT.darkSteel, 0, 0.035, -0.28 - i * 0.055);
  cyl(g, 0.014, 0.017, 0.56, MAT.blued, 0, 0.03, -0.62);
  cyl(g, 0.026, 0.024, 0.075, MAT.darkSteel, 0, 0.03, -0.875);
  rb(g, 0.016, 0.08, 0.03, 0.006, MAT.darkSteel, 0, 0.095, -0.45);
  rb(g, 0.045, 0.018, 0.08, 0.006, MAT.polymer, 0, 0.135, -0.44);
  // Stock.
  rb(g, 0.054, 0.1, 0.28, 0.018, MAT.polymer, 0, -0.005, 0.25);
  rb(g, 0.066, 0.03, 0.2, 0.012, MAT.polymer, 0, 0.065, 0.22);
  rb(g, 0.062, 0.145, 0.028, 0.012, MAT.rubber, 0, 0.0, 0.395);
  profile(g, [[0.06, 0.05], [0.16, 0.065], [0.39, 0.06], [0.39, -0.075], [0.3, -0.07], [0.16, -0.055], [0.06, -0.02]], 0.052, MAT.olive, 0.007);
  // Grip + trigger.
  rb(g, 0.04, 0.11, 0.055, 0.014, MAT.polymer, 0, -0.105, 0.02, -0.3, 0, 0);
  addTrigger(g, -0.052, -0.006, -0.075);
  // Box magazine + belt.
  const mag = new THREE.Group();
  g.add(mag);
  rb(mag, 0.13, 0.16, 0.17, 0.02, MAT.olive, 0.015, -0.14, -0.09);
  rb(mag, 0.132, 0.02, 0.17, 0.006, MAT.darkSteel, 0.015, -0.055, -0.09);
  rb(mag, 0.04, 0.03, 0.11, 0.008, MAT.brass, 0.05, -0.035, -0.04, 0, 0.2, 0);
  // Bipod.
  cyl(g, 0.008, 0.008, 0.36, MAT.darkSteel, 0, 0.008, -0.69, 'z');
  cyl(g, 0.008, 0.008, 0.36, MAT.darkSteel, -0.02, -0.04, -0.69, 'z');
  addIronSights(g, -0.27, -0.67, 0.093);
  return finalize(g, { id: 'm249', muzzleZ: -0.925, muzzleY: 0.03, ejectZ: -0.08, ejectY: 0.06, mag, scoped: false });
}

function buildNova() {
  const g = new THREE.Group();
  // Receiver.
  rb(g, 0.058, 0.078, 0.28, 0.016, MAT.darkSteel, 0, 0.012, -0.07);
  rb(g, 0.062, 0.02, 0.15, 0.006, MAT.steel, 0, 0.055, -0.06);
  rb(g, 0.055, 0.018, 0.07, 0.005, MAT.darkSteel, 0, 0.05, 0.04);
  // Barrel + under-barrel tube.
  cyl(g, 0.0135, 0.0145, 0.58, MAT.blued, 0, 0.04, -0.49);
  cyl(g, 0.0125, 0.0125, 0.44, MAT.darkSteel, 0, -0.006, -0.43);
  cyl(g, 0.017, 0.017, 0.04, MAT.steel, 0, -0.006, -0.645);
  rb(g, 0.024, 0.018, 0.03, 0.005, MAT.brass, 0, 0.04, -0.775);
  // Wooden pump forend (group for animation).
  const forend = new THREE.Group();
  g.add(forend);
  rb(forend, 0.062, 0.062, 0.19, 0.018, MAT.woodDark, 0, -0.005, -0.34);
  for (let i = 0; i < 5; i++) rb(forend, 0.066, 0.012, 0.012, 0.003, MAT.steel, 0, -0.005, -0.27 - i * 0.036);
  // Stock + grip.
  profile(g, [[0.07, 0.032], [0.1, 0.052], [0.36, 0.02], [0.385, -0.005], [0.375, -0.085], [0.31, -0.09], [0.18, -0.04], [0.085, -0.03]], 0.04, MAT.woodDark, 0.008);
  rb(g, 0.046, 0.13, 0.025, 0.008, MAT.rubber, 0, -0.02, 0.39, -0.15, 0, 0);
  rb(g, 0.036, 0.105, 0.052, 0.014, MAT.woodDark, 0, -0.095, 0.025, -0.34, 0, 0);
  addTrigger(g, -0.048, -0.008, -0.072);
  // Shell carrier on side.
  rb(g, 0.02, 0.042, 0.09, 0.008, MAT.steel, 0.04, -0.02, -0.06);
  for (let i = 0; i < 3; i++) cyl(g, 0.009, 0.009, 0.05, i === 0 ? MAT.brass : i === 1 ? MAT.lensRed : MAT.brass, 0.054, -0.02, -0.09 + i * 0.025, 'y');
  rb(g, 0.012, 0.018, 0.04, 0.004, MAT.darkSteel, 0, 0.075, -0.72);
  return finalize(g, { id: 'nova', muzzleZ: -0.8, muzzleY: 0.04, ejectZ: -0.04, ejectY: 0.04, forend, scoped: false });
}

function buildPistolBase(id, cfg) {
  const g = new THREE.Group();
  const slideMat = cfg.slide === 'chrome' ? MAT.brightSteel : cfg.slide === 'tan' ? MAT.tan : MAT.blued;
  const frameMat = cfg.frame === 'tan' ? MAT.tan : MAT.polymer;
  const L = cfg.length;
  // Slide.
  rb(g, cfg.width, cfg.slideH, L, 0.012, slideMat, 0, 0.032, -L / 2 + 0.025);
  // Slide serrations.
  for (let i = 0; i < 5; i++) {
    rb(g, cfg.width + 0.004, cfg.slideH * 0.72, 0.006, 0.002, MAT.darkSteel, 0, 0.03, 0.02 + i * 0.013, 0, 0, 0.0);
  }
  // Frame + trigger guard.
  rb(g, cfg.width - 0.003, 0.028, L * 0.78, 0.01, frameMat, 0, -0.008, -L * 0.24);
  rb(g, cfg.width + 0.002, 0.014, L * 0.54, 0.005, MAT.darkSteel, 0, 0.007, -L * 0.37);
  // Grip.
  rb(g, cfg.width - 0.002, cfg.gripH, 0.055, 0.014, cfg.gripMat, 0, -cfg.gripH / 2 + 0.012, 0.048, -0.22, 0, 0);
  rb(g, cfg.width + 0.006, 0.016, 0.06, 0.006, MAT.darkSteel, 0, 0.014, 0.052, -0.22, 0, 0);
  rb(g, cfg.width + 0.004, 0.014, 0.058, 0.006, MAT.darkSteel, 0, -cfg.gripH + 0.015, 0.073, -0.22, 0, 0);
  addTrigger(g, -0.028, -0.03, -L * 0.36);
  // Barrel + muzzle.
  cyl(g, 0.011, 0.011, 0.035, MAT.blued, 0, 0.036, -L + 0.015);
  const muzzleZ = -L + 0.0;
  // Sights.
  rb(g, 0.02, 0.01, 0.012, 0.003, MAT.darkSteel, 0, 0.032 + cfg.slideH / 2 + 0.005, 0.012);
  rb(g, 0.007, 0.012, 0.012, 0.002, MAT.darkSteel, 0, 0.032 + cfg.slideH / 2 + 0.014, -L + 0.045);
  // Ejection port.
  rb(g, 0.008, 0.014, L * 0.26, 0.003, MAT.brightSteel, cfg.width / 2 - 0.002, 0.038, -L * 0.36 + 0.01);
  // Magazine (in grip).
  const mag = new THREE.Group();
  g.add(mag);
  rb(mag, cfg.width - 0.012, cfg.gripH * 0.92, 0.036, 0.007, MAT.darkSteel, 0, -cfg.gripH / 2 + 0.012, 0.048, -0.22, 0, 0);
  rb(mag, cfg.width - 0.008, 0.018, 0.06, 0.006, MAT.steel, 0, -cfg.gripH + 0.016, 0.073, -0.22, 0, 0);
  let extra = {};
  if (cfg.deagle) {
    // Big barrel with vents + rail.
    rb(g, cfg.width + 0.006, cfg.slideH + 0.006, L * 0.62, 0.012, slideMat, 0, 0.038, -L * 0.36);
    for (let i = 0; i < 4; i++) rb(g, 0.012, 0.008, 0.026, 0.003, MAT.darkSteel, 0, cfg.slideH / 2 + 0.05, -L * 0.45 - i * 0.034);
    cyl(g, 0.015, 0.015, 0.04, MAT.blued, 0, 0.04, -L + 0.01);
  }
  if (cfg.suppressor) {
    cyl(g, 0.021, 0.021, 0.2, MAT.darkSteel, 0, 0.036, -L - 0.085);
    cyl(g, 0.023, 0.023, 0.016, MAT.steel, 0, 0.036, -L + 0.015);
    cyl(g, 0.022, 0.022, 0.012, MAT.steel, 0, 0.036, -L - 0.18);
    extra.muzzleZ = -L - 0.195;
  }
  return finalize(g, { id, muzzleZ: extra.muzzleZ ?? muzzleZ, muzzleY: 0.038, ejectZ: -L * 0.36 + 0.02, ejectY: 0.045, mag, slide: g.children[0], scoped: false, ...extra });
}

function buildKnife() {
  const g = new THREE.Group();
  // Handle.
  rb(g, 0.032, 0.04, 0.13, 0.012, MAT.rubber, 0, 0, 0.02);
  for (let i = 0; i < 4; i++) rb(g, 0.034, 0.043, 0.014, 0.004, MAT.polymerGray, 0, 0, -0.02 + i * 0.025);
  rb(g, 0.05, 0.056, 0.012, 0.005, MAT.steel, 0, 0.003, -0.05);
  // Blade profile (clip point).
  profile(g, [[-0.05, 0.018], [-0.22, 0.02], [-0.328, -0.012], [-0.24, -0.026], [-0.06, -0.022]], 0.008, MAT.brightSteel, 0.0025);
  rb(g, 0.011, 0.008, 0.21, 0.003, MAT.darkSteel, 0, 0.019, -0.16);
  return finalize(g, { id: 'knife', muzzleZ: -0.3, muzzleY: 0.0, ejectZ: 0, ejectY: 0, melee: true, scoped: false });
}

function buildGrenade(kind) {
  const g = new THREE.Group();
  if (kind === 'flashbang') {
    // M84 style stun grenade: perforated steel body with bright bands.
    cyl(g, 0.032, 0.032, 0.11, MAT.steel, 0, 0.02, 0, 'y', 20);
    cyl(g, 0.0335, 0.0335, 0.014, MAT.brightSteel, 0, -0.01, 0, 'y', 20);
    cyl(g, 0.0335, 0.0335, 0.014, MAT.brightSteel, 0, 0.05, 0, 'y', 20);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      rb(g, 0.008, 0.02, 0.008, 0.002, MAT.darkSteel, Math.cos(a) * 0.032, 0.02, Math.sin(a) * 0.032);
    }
    cyl(g, 0.012, 0.016, 0.026, MAT.darkSteel, 0, 0.088, 0, 'y', 14);
    rb(g, 0.012, 0.05, 0.02, 0.004, MAT.steel, 0.026, 0.075, 0, 0, 0, -0.35);
    torus(g, 0.018, 0.0035, MAT.brightSteel, -0.042, 0.075, 0, 0, Math.PI / 2, 0);
  } else {
    // M67 style fragmentation grenade: olive body with a metal fuse and spoon.
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.046, 22, 16), MAT.olive);
    body.scale.set(0.94, 1.16, 0.94);
    body.position.y = 0.02;
    body.castShadow = true;
    g.add(body);
    cyl(g, 0.026, 0.032, 0.022, MAT.olive, 0, 0.078, 0, 'y', 16);
    cyl(g, 0.017, 0.019, 0.022, MAT.darkSteel, 0, 0.098, 0, 'y', 14);
    rb(g, 0.014, 0.075, 0.022, 0.005, MAT.steel, 0.027, 0.078, 0, 0, 0, -0.3);
    torus(g, 0.019, 0.0035, MAT.brightSteel, -0.047, 0.086, 0, 0, Math.PI / 2, 0);
    for (let i = 0; i < 2; i++) torus(g, 0.045, 0.0025, MAT.olive, 0, 0.02, i === 0 ? 0.006 : -0.006, Math.PI / 2, 0, 0);
  }
  return finalize(g, { id: kind, muzzleZ: -0.02, muzzleY: 0.09, ejectZ: 0, ejectY: 0, scoped: false, throwable: true });
}

export function createWeaponModel(id) {
  switch (id) {
    case 'hegrenade': return buildGrenade('hegrenade');
    case 'flashbang': return buildGrenade('flashbang');
    case 'ak47': return buildAK();
    case 'm4a4': return buildM4();
    case 'awp': return buildAWP();
    case 'ssg08': return buildSSG();
    case 'm249': return buildM249();
    case 'nova': return buildNova();
    case 'glock': return buildPistolBase('glock', { length: 0.19, width: 0.03, slideH: 0.036, gripH: 0.11, slide: 'dark', frame: 'poly', gripMat: MAT.polymerGray });
    case 'usp': return buildPistolBase('usp', { length: 0.195, width: 0.031, slideH: 0.036, gripH: 0.115, slide: 'dark', frame: 'poly', gripMat: MAT.grip, suppressor: true });
    case 'deagle': return buildPistolBase('deagle', { length: 0.255, width: 0.04, slideH: 0.048, gripH: 0.125, slide: 'chrome', frame: 'dark', gripMat: MAT.gripDark, deagle: true });
    case 'knife': return buildKnife();
    default: return buildAK();
  }
}

export function setWeaponShadows(group, enabled) {
  group.traverse((o) => { if (o.isMesh) { o.castShadow = enabled; o.receiveShadow = false; } });
}
