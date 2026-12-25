// Smooth, detailed 3D character rigs built from each concept sheet.
// Every rig faces -Z at rotation 0 and has a weapon mount on the torso.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------------------------------------------------------------------------
// Materials & procedural textures
// ---------------------------------------------------------------------------
const matCache = new Map();

function M(color, opts = {}) {
  const key = `${color}-${JSON.stringify(opts)}`;
  if (matCache.has(key)) return matCache.get(key);
  let mat;
  if (opts.physical) {
    mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, metalness: 0, ...opts, physical: undefined });
  } else {
    mat = new THREE.MeshStandardMaterial({ color, roughness: 0.68, metalness: 0, ...opts });
  }
  matCache.set(key, mat);
  return mat;
}

function makeTex(draw, w = 256, h = 256, repeat = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 4;
  return tex;
}

let TEX = null;
function getTex() {
  if (TEX) return TEX;
  const bandana = makeTex((g, w, h) => {
    g.fillStyle = '#f2529b'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffd6e8'; g.fillStyle = '#ffd6e8';
    for (let y = 16; y < h; y += 64) {
      for (let x = 16; x < w; x += 64) {
        const ox = ((y / 64) % 2) * 32;
        g.lineWidth = 3;
        g.beginPath(); g.arc(x + ox, y, 11, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.arc(x + ox, y, 5, 0, Math.PI * 2); g.fill();
        for (let k = 0; k < 6; k++) {
          const a = k * Math.PI / 3;
          g.beginPath(); g.arc(x + ox + Math.cos(a) * 20, y + Math.sin(a) * 20, 3.4, 0, Math.PI * 2); g.fill();
        }
      }
    }
  }, 256, 256, [2, 2]);
  const argyle = makeTex((g, w, h) => {
    g.fillStyle = '#1b49bd'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#0f2a7c'; g.lineWidth = 3;
    const s = 32;
    for (let i = -h; i < w + h; i += s) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
      g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke();
    }
    g.strokeStyle = '#2e6be6'; g.lineWidth = 5;
    for (let y = 16; y < h; y += 64) {
      for (let x = 16; x < w; x += 64) {
        g.beginPath(); g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.stroke();
      }
    }
  }, 128, 128, [1.6, 1.6]);
  const furTabby = makeTex((g, w, h) => {
    g.fillStyle = '#9d8b77'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      const dark = Math.random() < 0.55;
      g.strokeStyle = dark ? `rgba(60,46,34,${0.16 + Math.random() * 0.3})` : `rgba(245,236,220,${0.12 + Math.random() * 0.3})`;
      g.lineWidth = 0.8 + Math.random() * 1.3;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 4, y + 5 + Math.random() * 8); g.stroke();
    }
    g.fillStyle = 'rgba(52,38,27,0.34)';
    for (let y = 14; y < h; y += 42) {
      for (let x = 0; x < w; x += 22) {
        const yy = y + Math.sin(x * 0.2) * 4;
        g.beginPath(); g.ellipse(x + 10, yy, 7, 3.2, 0.1, 0, Math.PI * 2); g.fill();
      }
    }
  }, 256, 256, [1.4, 1.4]);
  const goldTrim = makeTex((g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#c79b46';
    for (let x = 6; x < w; x += 22) {
      // Ornamental leaf/scroll motif.
      g.beginPath();
      g.moveTo(x, h - 10);
      g.bezierCurveTo(x - 14, h - 46, x + 12, h - 70, x, h - 112);
      g.bezierCurveTo(x - 10, h - 72, x + 12, h - 44, x, h - 10);
      g.fill();
      g.beginPath(); g.arc(x + 6, h - 124, 4, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x - 7, h - 62, 3, 0, Math.PI * 2); g.fill();
    }
    for (let x = 0; x < w; x += 22) {
      g.fillRect(x, 0, 3, 12);
      g.fillRect(x, h - 6, 22, 4);
    }
  }, 256, 256, [6, 1]);
  const robeGold = makeTex((g, w, h) => {
    g.fillStyle = '#c18f3b'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f2e2bd'; g.fillStyle = '#f2e2bd'; g.lineWidth = 3;
    for (let y = 0; y < h; y += 64) {
      for (let x = 0; x < w; x += 64) {
        const ox = ((y / 64) % 2) * 32;
        g.strokeRect(x + ox + 8, y + 8, 48, 48);
        g.beginPath(); g.arc(x + ox + 32, y + 32, 14, 0, Math.PI * 2); g.stroke();
        for (let k = 0; k < 8; k++) {
          const a = k * Math.PI / 4;
          g.beginPath(); g.arc(x + ox + 32 + Math.cos(a) * 22, y + 32 + Math.sin(a) * 22, 4.2, 0, Math.PI * 2); g.fill();
        }
        g.beginPath(); g.arc(x + ox + 32, y + 32, 4, 0, Math.PI * 2); g.fill();
      }
    }
  }, 128, 128, [1.4, 1.8]);
  const tallit = makeTex((g, w, h) => {
    g.fillStyle = '#e8e0cc'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.strokeStyle = `rgba(180,168,140,${0.08 + Math.random() * 0.14})`;
      g.beginPath();
      const x = Math.random() * w, y = Math.random() * h;
      g.moveTo(x, y); g.lineTo(x, y + 10); g.stroke();
    }
  }, 128, 128, [1, 2]);
  const crystal = makeTex((g, w, h) => {
    g.fillStyle = '#c9d9f2'; g.fillRect(0, 0, w, h);
    const cols = ['#e9f1ff', '#f8fbff', '#8fb7f4', '#3d7be0', '#1c4bb2', '#b4ccf7', '#5f94ec', '#dbe8ff'];
    for (let i = 0; i < 360; i++) {
      const x = Math.random() * w, y = Math.random() * h, s = 10 + Math.random() * 20;
      g.fillStyle = cols[Math.floor(Math.random() * cols.length)];
      g.beginPath();
      g.moveTo(x, y - s); g.lineTo(x + s * 0.8, y); g.lineTo(x + (Math.random() - 0.5) * s, y + s); g.lineTo(x - s * 0.8, y); g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(20,40,100,0.35)'; g.lineWidth = 1; g.stroke();
    }
  }, 256, 256, [2, 2]);
  TEX = { bandana, argyle, furTabby, goldTrim, robeGold, tallit, crystal };
  return TEX;
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------
function mesh(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = false;
  parent.add(m);
  return m;
}

function sphere(parent, r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, ws = 26, hs = 18) {
  return mesh(parent, new THREE.SphereGeometry(r, ws, hs), mat, x, y, z, 0, 0, 0, sx, sy, sz);
}

function rbox(parent, w, h, d, r, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  return mesh(parent, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w * 0.48, h * 0.48, d * 0.48)), mat, x, y, z, rx, ry, rz);
}

function caps(parent, r, len, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sz = 1) {
  return mesh(parent, new THREE.CapsuleGeometry(r, len, 6, 18), mat, x, y, z, rx, ry, rz, sx, 1, sz);
}

function cyl(parent, rTop, rBot, h, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 22) {
  return mesh(parent, new THREE.CylinderGeometry(rTop, rBot, h, seg), mat, x, y, z, rx, ry, rz);
}

function cone(parent, r, h, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 16) {
  return mesh(parent, new THREE.ConeGeometry(r, h, seg), mat, x, y, z, rx, ry, rz);
}

function lathe(parent, pts, mat, { scaleZ = 1, seg = 32, x = 0, y = 0, z = 0 } = {}) {
  const geo = new THREE.LatheGeometry(pts.map(([r, yy]) => new THREE.Vector2(r, yy)), seg);
  const m = mesh(parent, geo, mat, x, y, z, 0, 0, 0, 1, 1, scaleZ);
  m.material.side = THREE.DoubleSide;
  return m;
}

function torus(parent, radius, tube, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, arc = Math.PI * 2) {
  return mesh(parent, new THREE.TorusGeometry(radius, tube, 10, 28, arc), mat, x, y, z, rx, ry, rz, sx, sy, sz);
}

function makeCape(width, height, mat, curve = 0.35, ripple = 0.035) {
  const geo = new THREE.PlaneGeometry(width, height, 10, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const v = (height / 2 - y) / height; // 0 at top, 1 at bottom
    const z = (x * x) * curve + Math.sin(x * 9 + v * 4) * ripple * v;
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat.clone());
  m.material.side = THREE.DoubleSide;
  m.castShadow = true;
  return m;
}

function eye(parent, x, y, z, { sclera = 0xffffff, iris = 0x4b8c5a, pupil = 0x090909, size = 0.03, irisScale = 0.62, pupilScale = 0.4, rotY = 0 } = {}) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  parent.add(g);
  sphere(g, size, M(sclera, { roughness: 0.22 }), 0, 0, 0, 1, 1, 0.6, 16, 12);
  sphere(g, size * irisScale, M(iris, { roughness: 0.15, metalness: 0.05 }), 0, 0, -size * 0.52, 1, 1, 0.35, 14, 10);
  sphere(g, size * pupilScale, M(pupil, { roughness: 0.1 }), 0, 0, -size * 0.64, 1, 1, 0.3, 12, 8);
  sphere(g, size * 0.13, M(0xffffff, { roughness: 0.05, emissive: 0x444444 }), size * 0.2, size * 0.22, -size * 0.69, 1, 1, 0.4, 8, 6);
  return g;
}

// ---------------------------------------------------------------------------
// Base biped rig
// ---------------------------------------------------------------------------
function createRig(opts = {}) {
  const hipY = opts.hipY ?? 0.96;
  const hipW = opts.hipW ?? 0.105;
  const shoulderX = opts.shoulderX ?? 0.235;
  const shoulderY = opts.shoulderY ?? 0.47;
  const neckY = opts.neckY ?? 0.57;
  const legLen = opts.legLen ?? 0.42;
  const shinLen = opts.shinLen ?? 0.42;
  const armLen = opts.armLen ?? 0.32;
  const upperArmR = opts.upperArmR ?? 0.076;
  const forearmR = opts.forearmR ?? 0.063;
  const thighR = opts.thighR ?? 0.1;
  const shinR = opts.shinR ?? 0.082;
  const handR = opts.handR ?? 0.07;
  const armMat = opts.armMat ?? M(0x3a3a3a);
  const foreMat = opts.foreMat ?? armMat;
  const handMat = opts.handMat ?? M(0xc58c68);
  const legMat = opts.legMat ?? M(0x2a2c33);
  const shinMat = opts.shinMat ?? legMat;
  const footMat = opts.footMat ?? M(0x16171a);

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const torso = new THREE.Group();
  torso.position.y = hipY;
  body.add(torso);

  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * hipW, hipY, 0);
    body.add(hip);
    const upperLen = legLen * 0.52 + thighR * 0.9;
    caps(hip, thighR, upperLen, legMat, 0, -legLen * 0.48, 0, 0, 0, 0, 1, 0.96);
    const knee = new THREE.Group();
    knee.position.set(0, -legLen, 0);
    hip.add(knee);
    const lowerLen = shinLen * 0.52 + shinR * 0.9;
    caps(knee, shinR, lowerLen, shinMat, 0, -shinLen * 0.47, 0, 0, 0, 0, 1, 0.96);
    const foot = rbox(knee, 0.2, 0.115, 0.31, 0.055, footMat, 0, -shinLen - 0.055, -0.055);
    return { hip, knee, foot };
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  function makeArm(side) {
    const arm = new THREE.Group();
    arm.position.set(side * shoulderX, shoulderY, 0);
    torso.add(arm);
    sphere(arm, upperArmR * 1.1, armMat, 0, 0, 0, 1.05, 0.92, 1.05, 18, 12);
    caps(arm, upperArmR, armLen * 0.58, armMat, 0, -armLen * 0.48, 0);
    const elbow = new THREE.Group();
    elbow.position.set(0, -armLen, 0);
    arm.add(elbow);
    caps(elbow, forearmR, armLen * 0.58, foreMat, 0, -armLen * 0.47, 0);
    const hand = sphere(elbow, handR, handMat, 0, -armLen - 0.03, 0, 0.95, 1.15, 1.0, 18, 12);
    return { arm, elbow, hand };
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  const head = new THREE.Group();
  head.position.y = neckY;
  torso.add(head);
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.10, 0.32, -0.17);
  torso.add(weaponMount);

  return {
    root, body, torso, head, weaponMount,
    armL: armL.arm, armR: armR.arm, elbowL: armL.elbow, elbowR: armR.elbow,
    handL: armL.hand, handR: armR.hand,
    legL: legL.hip, legR: legR.hip, kneeL: legL.knee, kneeR: legR.knee,
    footL: legL.foot, footR: legR.foot,
    hipY, phase: 0, moveBlend: 0, height: opts.height ?? 1.85,
    shoulderX, shoulderY, armLen, forearmLen: armLen + 0.03, armReach: armLen * 2 + 0.015,
    legTotal: legLen + shinLen,
    weaponId: 'ak47', weaponBasePos: { x: 0.10, y: 0.32, z: -0.17 },
    aim: { r: [1.04, -0.1, -0.3], l: [1.16, 0.14, 0.5], er: 0.86, el: 0.52 },
    weaponBase: { rifle: [0.10, 0.32, -0.17], pistol: [0.07, 0.40, -0.40], melee: [0.22, 0.36, -0.24], grenade: [0.24, 0.34, -0.24] },
    recoil: 0,
  };
}

// ---------------------------------------------------------------------------
// Character builders
// ---------------------------------------------------------------------------
const PISTOL_IDS = new Set(['glock', 'usp', 'deagle']);
const GRENADE_IDS = new Set(['hegrenade', 'flashbang']);

function buildGuava() {
  const skin = M(0xb97a52, { roughness: 0.56 });
  const skinHi = M(0xc98a60, { roughness: 0.52 });
  const pink = M(0xf2529b, { roughness: 0.7 });
  const pinkD = M(0xd93d86, { roughness: 0.72 });
  const white = M(0xf4f1ec, { roughness: 0.55 });
  const gold = M(0xe2b643, { metalness: 0.92, roughness: 0.24 });
  const hair = M(0x18120f, { roughness: 0.85 });
  const rig = createRig({ height: 1.86, armMat: skin, handMat: skin, legMat: skin, shinMat: skin, footMat: white, upperArmR: 0.1, forearmR: 0.083, thighR: 0.115, shinR: 0.09, handR: 0.075 });
  rig.root.scale.setScalar(0.985);
  const { torso, body, head, kneeL, kneeR, footL, footR, elbowL, elbowR, handL, handR } = rig;

  // Neck and muscular torso.
  cyl(torso, 0.07, 0.085, 0.14, skin, 0, 0.54, 0);
  rbox(torso, 0.43, 0.5, 0.25, 0.12, skin, 0, 0.27, 0);
  rbox(torso, 0.31, 0.2, 0.22, 0.09, skin, 0, 0.02, 0);
  // Pectorals and abs.
  sphere(torso, 0.12, skinHi, -0.105, 0.37, -0.102, 1.12, 0.72, 0.52);
  sphere(torso, 0.12, skinHi, 0.105, 0.37, -0.102, 1.12, 0.72, 0.52);
  for (let row = 0; row < 3; row++) {
    for (const sx of [-0.055, 0.055]) {
      sphere(torso, 0.048, skinHi, sx, 0.235 - row * 0.083, -0.12, 1.05, 0.82, 0.5, 14, 10);
    }
  }
  // Collarbone + traps.
  caps(torso, 0.045, 0.2, skinHi, 0, 0.49, -0.06, 0, 0, Math.PI / 2);
  // Tattoos (small dark angular marks).
  rbox(torso, 0.035, 0.11, 0.012, 0.005, M(0x1b1c21, { roughness: 0.8 }), -0.11, 0.33, -0.168, 0, 0, 0.45);
  rbox(torso, 0.09, 0.02, 0.012, 0.005, M(0x1b1c21, { roughness: 0.8 }), -0.11, 0.37, -0.17, 0, 0, 0.45);
  rbox(torso, 0.06, 0.025, 0.012, 0.005, M(0x1b1c21, { roughness: 0.8 }), -0.075, 0.31, -0.168, 0, 0, -0.4);
  // Gold chain + cross-like pendant.
  torus(torso, 0.13, 0.016, gold, 0, 0.5, -0.05, 1.08, 0, 0, 1, 1, 0.95);
  for (let i = -3; i <= 3; i++) sphere(torso, 0.012, gold, i * 0.027, 0.425 + Math.abs(i) * 0.013, -0.145, 1, 1, 0.6, 8, 6);
  rbox(torso, 0.03, 0.055, 0.015, 0.006, gold, 0, 0.41, -0.155);
  rbox(torso, 0.05, 0.018, 0.015, 0.006, gold, 0, 0.42, -0.155);

  // Pink shorts over waist and upper thighs.
  rbox(body, 0.39, 0.3, 0.275, 0.09, pink, 0, 0.86, 0);
  rbox(body, 0.43, 0.08, 0.3, 0.04, pinkD, 0, 0.98, 0);
  for (const sx of [-1, 1]) {
    rbox(body, 0.03, 0.27, 0.13, 0.012, white, sx * 0.196, 0.84, 0, 0, 0, sx * -0.04);
    // Drawstring.
    caps(body, 0.01, 0.1, white, sx * 0.028, 0.93, -0.145, 0.1, 0, sx * 0.12);
  }
  // High-top sneakers.
  for (const [knee, foot, sx] of [[kneeL, footL, -1], [kneeR, footR, 1]]) {
    knee.remove(foot);
    rbox(knee, 0.215, 0.125, 0.34, 0.055, pink, 0, -0.455, -0.065);
    rbox(knee, 0.22, 0.07, 0.24, 0.035, pinkD, 0, -0.33, 0.005);
    rbox(knee, 0.225, 0.045, 0.35, 0.02, white, 0, -0.512, -0.065);
    rbox(knee, 0.19, 0.08, 0.11, 0.035, white, 0, -0.43, -0.19);
    for (let i = 0; i < 3; i++) rbox(knee, 0.115, 0.016, 0.02, 0.006, white, 0, -0.335 - i * 0.028, -0.115 - i * 0.03, 0.25);
  }

  // Head, hair, mask.
  sphere(head, 0.155, skin, 0, 0.17, 0, 0.9, 1.05, 0.94);
  // Hair cap + braid rows.
  mesh(head, new THREE.SphereGeometry(0.158, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, 0, 0.185, 0.006, -0.1, 0, 0, 0.93, 1.0, 0.98);
  for (let i = 0; i < 4; i++) {
    const yy = 0.245 - i * 0.03;
    for (const sx of [-1, 1]) rbox(head, 0.02, 0.014, 0.24, 0.006, M(0x2a211c, { roughness: 0.8 }), sx * (0.133 - i * 0.008), yy, 0.03, 0, 0, 0);
  }
  rbox(head, 0.3, 0.022, 0.03, 0.008, M(0x2a211c), 0, 0.228, -0.125);
  // Bandana mask.
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: getTex().bandana, roughness: 0.82 });
  sphere(head, 0.158, bandMat, 0, 0.076, -0.032, 0.95, 0.57, 0.95, 26, 18);
  cone(head, 0.125, 0.22, bandMat, 0, -0.01, -0.075, 0.25, 0, 0, 4).rotation.y = Math.PI / 4;
  // Eyes and brows, clearly above the mask.
  eye(head, -0.056, 0.205, -0.142, { iris: 0x3a2518, size: 0.028, sclera: 0xf2e9e0 });
  eye(head, 0.056, 0.205, -0.142, { iris: 0x3a2518, size: 0.028, sclera: 0xf2e9e0 });
  rbox(head, 0.055, 0.012, 0.02, 0.005, hair, -0.056, 0.243, -0.138, 0, 0, 0.1);
  rbox(head, 0.055, 0.012, 0.02, 0.005, hair, 0.056, 0.243, -0.138, 0, 0, -0.1);
  sphere(head, 0.028, skin, -0.142, 0.17, 0.0, 0.45, 1, 0.7);
  sphere(head, 0.028, skin, 0.142, 0.17, 0.0, 0.45, 1, 0.7);
  // Arm hardware: bigger biceps.
  sphere(rig.armL, 0.09, skinHi, 0, -0.15, -0.025, 0.85, 1.25, 0.9);
  sphere(rig.armR, 0.09, skinHi, 0, -0.15, -0.025, 0.85, 1.25, 0.9);
  // Wrist bands.
  torus(elbowL, 0.058, 0.014, white, 0, -0.29, 0, Math.PI / 2);
  torus(elbowR, 0.058, 0.014, white, 0, -0.29, 0, Math.PI / 2);
  return rig;
}

function buildOpthomas() {
  const coat = M(0x17191d, { roughness: 0.74 });
  const coatHi = M(0x24272d, { roughness: 0.62 });
  const black = M(0x0c0d0f, { roughness: 0.55 });
  const leather = M(0x111317, { roughness: 0.36, metalness: 0.15 });
  const metal = M(0x9aa0a8, { metalness: 0.9, roughness: 0.3 });
  const red = M(0xe22b24, { roughness: 0.42 });
  const redDark = M(0xa31b18, { roughness: 0.46 });
  const rig = createRig({ height: 1.94, armMat: coat, handMat: black, legMat: M(0x14161a, { roughness: 0.8 }), shinMat: leather, footMat: leather, upperArmR: 0.082 });
  rig.root.scale.setScalar(1.035);
  const { torso, head, kneeL, kneeR, elbowL, elbowR } = rig;

  // Turtleneck torso.
  rbox(torso, 0.38, 0.52, 0.23, 0.1, coatHi, 0, 0.27, 0);
  cyl(torso, 0.082, 0.09, 0.15, black, 0, 0.55, 0);
  // Long trench coat.
  lathe(torso, [[0.39, -0.56], [0.36, -0.35], [0.3, -0.05], [0.27, 0.2], [0.3, 0.42], [0.3, 0.5], [0.2, 0.58]], coat, { scaleZ: 0.74 });
  // Flared back vent / folds.
  rbox(torso, 0.15, 0.5, 0.03, 0.02, coatHi, 0, -0.3, 0.285, 0.14);
  // Wide lapels and high collar.
  rbox(torso, 0.105, 0.4, 0.045, 0.02, coatHi, -0.1, 0.37, -0.132, 0, 0.25, 0.22);
  rbox(torso, 0.105, 0.4, 0.045, 0.02, coatHi, 0.1, 0.37, -0.132, 0, -0.25, -0.22);
  rbox(torso, 0.12, 0.09, 0.06, 0.025, coat, -0.105, 0.53, -0.09, 0.2, 0.4, 0.35);
  rbox(torso, 0.12, 0.09, 0.06, 0.025, coat, 0.105, 0.53, -0.09, 0.2, -0.4, -0.35);
  // Belt and buckle.
  rbox(torso, 0.34, 0.06, 0.27, 0.025, leather, 0, 0.1, 0);
  rbox(torso, 0.075, 0.07, 0.025, 0.01, metal, 0, 0.1, -0.14);
  rbox(torso, 0.042, 0.036, 0.03, 0.008, leather, 0, 0.1, -0.145);
  // Coat buttons.
  for (let i = 0; i < 3; i++) sphere(torso, 0.016, black, -0.075, 0.29 - i * 0.09, -0.166, 1, 1, 0.5, 8, 6);
  // Boots with buckles.
  for (const knee of [kneeL, kneeR]) {
    rbox(knee, 0.195, 0.24, 0.245, 0.06, leather, 0, -0.33, -0.025);
    rbox(knee, 0.21, 0.12, 0.33, 0.055, leather, 0, -0.465, -0.065);
    rbox(knee, 0.215, 0.032, 0.34, 0.012, black, 0, -0.525, -0.065);
    for (let i = 0; i < 2; i++) {
      rbox(knee, 0.2, 0.035, 0.06, 0.012, black, 0, -0.31 - i * 0.09, -0.14);
      rbox(knee, 0.055, 0.05, 0.025, 0.01, metal, 0, -0.31 - i * 0.09, -0.168);
    }
    // Pants tucked above.
    cyl(knee, 0.1, 0.11, 0.1, coat, 0, 0.02, 0);
  }
  // Gloves cuffs.
  for (const elbow of [elbowL, elbowR]) {
    cyl(elbow, 0.076, 0.08, 0.07, leather, 0, -0.25, 0);
    rbox(elbow, 0.065, 0.085, 0.05, 0.018, black, 0, -0.36, -0.025);
  }

  // Bird mask head.
  sphere(head, 0.165, black, 0, 0.175, 0.005, 0.95, 1.06, 1.03);
  // Hood drape around the head base.
  torus(head, 0.16, 0.055, coat, 0, 0.03, 0.03, 1.15, 0, 0, 1, 0.8, 0.95);
  // Beak.
  cone(head, 0.068, 0.3, red, 0, 0.14, -0.225, -Math.PI / 2 + 0.2, 0, 0, 18).scale.set(1, 1, 0.8);
  cone(head, 0.05, 0.19, redDark, 0, 0.105, -0.2, -Math.PI / 2 + 0.16, 0, 0, 14).scale.set(1, 1, 0.62);
  rbox(head, 0.085, 0.08, 0.09, 0.03, black, 0, 0.16, -0.165);
  // Red eyes, seated proud of the mask surface.
  for (const sx of [-1, 1]) {
    sphere(head, 0.042, red, sx * 0.082, 0.215, -0.156, 1, 0.95, 0.55);
    sphere(head, 0.022, M(0x120303, { roughness: 0.1 }), sx * 0.084, 0.215, -0.179, 1, 1, 0.4);
    sphere(head, 0.008, M(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.5 }), sx * 0.077, 0.227, -0.189, 1, 1, 0.4);
    rbox(head, 0.078, 0.024, 0.035, 0.012, black, sx * 0.082, 0.26, -0.156, 0, 0, sx * -0.28);
  }
  // Seam and feather texture ridges on the hood.
  for (let i = 0; i < 4; i++) torus(head, 0.163 - i * 0.006, 0.006, coatHi, 0, 0.08 + i * 0.055, 0.02, 1.45, 0, 0, 1, 1, 1.04);
  return rig;
}

function buildBojack() {
  const brown = M(0x7b4a2c, { roughness: 0.72 });
  const brownD = M(0x4d2d1b, { roughness: 0.75 });
  const cream = M(0xe8d9c4, { roughness: 0.72 });
  const mane = M(0x19130f, { roughness: 0.9 });
  const blazer = M(0x6d6f72, { roughness: 0.86 });
  const blazerD = M(0x55575a, { roughness: 0.86 });
  const denim = M(0x2d4058, { roughness: 0.9 });
  const shoe = M(0xf0ede7, { roughness: 0.62 });
  const rig = createRig({ height: 2.0, armMat: blazer, foreMat: blazer, handMat: brownD, legMat: denim, shinMat: denim, footMat: shoe, hipY: 0.98, legLen: 0.44, shinLen: 0.44, shoulderX: 0.24, shoulderY: 0.47, neckY: 0.6, upperArmR: 0.078 });
  rig.root.scale.setScalar(0.99);
  const { torso, body, head, kneeL, kneeR } = rig;

  // Sweater + blazer.
  const argyleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: getTex().argyle, roughness: 0.88 });
  rbox(torso, 0.39, 0.5, 0.235, 0.1, argyleMat, 0, 0.27, 0);
  cyl(torso, 0.075, 0.085, 0.14, argyleMat, 0, 0.55, 0);
  // Open blazer panels, back and lapels.
  rbox(torso, 0.16, 0.56, 0.27, 0.06, blazer, -0.155, 0.24, 0.012);
  rbox(torso, 0.16, 0.56, 0.27, 0.06, blazer, 0.155, 0.24, 0.012);
  rbox(torso, 0.37, 0.55, 0.09, 0.06, blazer, 0, 0.25, 0.115);
  rbox(torso, 0.085, 0.3, 0.045, 0.02, blazerD, -0.09, 0.39, -0.14, 0.05, 0.18, 0.2);
  rbox(torso, 0.085, 0.3, 0.045, 0.02, blazerD, 0.09, 0.39, -0.14, 0.05, -0.18, -0.2);
  rbox(torso, 0.055, 0.026, 0.03, 0.01, blazerD, -0.15, 0.17, -0.13);
  rbox(torso, 0.055, 0.026, 0.03, 0.01, blazerD, 0.15, 0.17, -0.13);
  sphere(torso, 0.017, M(0x2c2d2f), -0.06, 0.23, -0.126, 1, 1, 0.5, 8, 6);
  // Waist / belt.
  rbox(body, 0.32, 0.11, 0.23, 0.04, denim, 0, 0.985, 0);
  rbox(body, 0.33, 0.045, 0.235, 0.016, M(0x2b1c13, { roughness: 0.6 }), 0, 1.01, 0);
  rbox(body, 0.06, 0.055, 0.02, 0.008, M(0xb9bdc2, { metalness: 0.85, roughness: 0.3 }), 0, 1.01, -0.123);
  // Jeans seam.
  rbox(body, 0.012, 0.32, 0.02, 0.004, M(0x1e2d42), 0, 0.78, -0.115);
  // Sneakers.
  for (const knee of [kneeL, kneeR]) {
    rbox(knee, 0.205, 0.13, 0.35, 0.06, shoe, 0, -0.46, -0.075);
    rbox(knee, 0.212, 0.04, 0.36, 0.016, cream, 0, -0.518, -0.075);
    rbox(knee, 0.09, 0.07, 0.09, 0.03, M(0x1d1d20), 0, -0.52, -0.13);
    rbox(knee, 0.17, 0.045, 0.06, 0.02, M(0x2c3440), 0, -0.39, -0.175);
  }
  // Hoof hands.
  rig.handL.scale.set(0.95, 1.15, 1.25);
  rig.handR.scale.set(0.95, 1.15, 1.25);
  for (const h of [rig.handL, rig.handR]) {
    cyl(h, 0.062, 0.075, 0.05, mane, 0, 0.07, 0);
  }
  // Horse neck and head.
  const neck = new THREE.Group();
  neck.position.set(0, 0.06, 0);
  head.add(neck);
  cyl(neck, 0.082, 0.1, 0.26, brown, 0, 0.08, 0.015, 0.12);
  const h = new THREE.Group();
  h.position.set(0, 0.3, -0.035);
  neck.add(h);
  sphere(h, 0.15, brown, 0, 0, 0.01, 0.9, 1.02, 1.0);
  // Long muzzle.
  rbox(h, 0.165, 0.21, 0.24, 0.085, brown, 0, -0.055, -0.135, 0.16);
  rbox(h, 0.15, 0.17, 0.16, 0.07, cream, 0, -0.07, -0.245, 0.16);
  rbox(h, 0.175, 0.065, 0.17, 0.03, cream, 0, -0.14, -0.235, 0.16);
  // Blaze.
  rbox(h, 0.052, 0.23, 0.032, 0.014, cream, 0, 0.105, -0.12, -0.36);
  // Nostrils + mouth line.
  for (const sx of [-1, 1]) {
    sphere(h, 0.022, M(0x1c110c), sx * 0.043, -0.1, -0.322, 1, 1.25, 0.45, 10, 8);
    sphere(h, 0.034, M(0x6e4026), sx * 0.045, 0.085, -0.323, 1.2, 0.8, 0.35, 10, 8);
  }
  rbox(h, 0.11, 0.012, 0.02, 0.005, M(0x2d1a10, { roughness: 0.8 }), 0, -0.17, -0.285);
  // Eyes.
  eye(h, -0.1, 0.045, -0.1, { sclera: 0xf2eadf, iris: 0x2e1b10, size: 0.045, irisScale: 0.62, pupilScale: 0.46, rotY: -0.35 });
  eye(h, 0.1, 0.045, -0.1, { sclera: 0xf2eadf, iris: 0x2e1b10, size: 0.045, irisScale: 0.62, pupilScale: 0.46, rotY: 0.35 });
  rbox(h, 0.075, 0.018, 0.035, 0.008, brownD, -0.1, 0.1, -0.115, 0, 0, 0.15);
  rbox(h, 0.075, 0.018, 0.035, 0.008, brownD, 0.1, 0.1, -0.115, 0, 0, -0.15);
  // Ears.
  for (const sx of [-1, 1]) {
    cone(h, 0.05, 0.16, brown, sx * 0.075, 0.21, 0.02, 0.05, 0, sx * -0.22, 14);
    cone(h, 0.032, 0.11, M(0xc38f7d, { roughness: 0.8 }), sx * 0.075, 0.205, 0.005, 0.05, 0, sx * -0.22, 12);
  }
  // Mane: rounded tufts along the crest and back.
  const manePts = [[0, 0.16, 0.05], [0, 0.19, 0.1], [0, 0.14, 0.14], [0, 0.08, 0.16], [0, 0.01, 0.16], [0, -0.06, 0.14], [0, 0.04, -0.02], [0, 0.16, -0.01]];
  for (const [x, y, z] of manePts) sphere(h, 0.06, mane, x, y + 0.045, z, 0.72, 1.1, 1.2, 14, 10);
  for (let i = 0; i < 3; i++) sphere(neck, 0.065, mane, 0, 0.1 + i * 0.08, 0.1 - i * 0.025, 0.7, 1.1, 0.9, 14, 10);
  // Tail.
  const tailPts = [[0, 0.35, 0.13, 0.06], [0.02, 0.27, 0.23, 0.075], [0.04, 0.15, 0.3, 0.075], [0.05, 0.02, 0.31, 0.06], [0.06, -0.1, 0.3, 0.04]];
  tailPts.forEach(([x, y, z, r], i) => sphere(body, r, i % 2 ? mane : brownD, x, y, z, 0.85, 1.25, 0.85, 14, 10));
  return rig;
}

function buildDrallio() {
  const blue = M(0x1a5da6, { metalness: 0.82, roughness: 0.27 });
  const blueHi = M(0x3f8de0, { metalness: 0.82, roughness: 0.2 });
  const blueD = M(0x0d355f, { metalness: 0.78, roughness: 0.34 });
  const blueDeep = M(0x0a2547, { metalness: 0.7, roughness: 0.4 });
  const rig = createRig({ height: 1.9, armMat: blue, handMat: blue, legMat: blue, shinMat: blue, footMat: blueD, upperArmR: 0.09, forearmR: 0.075, thighR: 0.112, shinR: 0.088 });
  rig.root.scale.setScalar(1.015);
  const { torso, body, head, kneeL, kneeR, elbowL, elbowR, armL, armR } = rig;

  // Sculpted cuirass.
  rbox(torso, 0.44, 0.48, 0.26, 0.11, blue, 0, 0.28, 0);
  rbox(torso, 0.33, 0.32, 0.06, 0.07, blueHi, 0, 0.35, -0.13);
  sphere(torso, 0.115, blueHi, -0.1, 0.385, -0.12, 1.1, 0.72, 0.55);
  sphere(torso, 0.115, blueHi, 0.1, 0.385, -0.12, 1.1, 0.72, 0.55);
  // Medallion.
  torus(torso, 0.055, 0.014, blueHi, 0, 0.39, -0.172, 0, 0, 0);
  sphere(torso, 0.036, blueHi, 0, 0.39, -0.17, 1, 1.1, 0.45);
  // Sculpted abdomen plates.
  for (let row = 0; row < 3; row++) {
    for (const sx of [-0.058, 0.058]) rbox(torso, 0.09, 0.07, 0.035, 0.026, blueD, sx, 0.24 - row * 0.078, -0.142, -0.08);
  }
  // Belt + pteruges skirt.
  cyl(torso, 0.255, 0.27, 0.085, blueD, 0, 0.055, 0, 0, 0, 0, 1).scale.z = 0.76;
  torus(torso, 0.25, 0.022, blueHi, 0, 0.055, 0, Math.PI / 2, 0, 0, 1, 1, 0.76);
  rbox(torso, 0.1, 0.1, 0.04, 0.02, blueHi, 0, 0.055, -0.2);
  const stripCount = 12;
  for (let i = 0; i < stripCount; i++) {
    const a = (i / stripCount) * Math.PI * 2;
    const x = Math.sin(a) * 0.225;
    const z = -Math.cos(a) * 0.185;
    const strip = rbox(torso, 0.078, 0.35, 0.035, 0.02, i % 2 ? blueHi : blue, x, -0.13, z, 0.05, a, 0);
    if (i === 0) rbox(torso, 0.1, 0.11, 0.05, 0.02, blueHi, 0, -0.11, z - 0.01, 0.05, a, 0);
    strip.rotation.y = a + Math.PI;
  }
  // Cape.
  const cape = makeCape(0.72, 1.02, new THREE.MeshStandardMaterial({ color: 0x123b70, metalness: 0.35, roughness: 0.62, side: THREE.DoubleSide }), 0.32, 0.05);
  cape.position.set(0, 0.02, 0.2);
  torso.add(cape);
  // Shoulder pauldrons.
  for (const sx of [-1, 1]) {
    sphere(torso, 0.155, blueHi, sx * 0.285, 0.5, 0, 1.12, 0.72, 1.08);
    rbox(torso, 0.22, 0.06, 0.24, 0.03, blue, sx * 0.3, 0.455, 0, 0, 0, sx * -0.28);
    sphere(torso, 0.04, blueHi, sx * 0.16, 0.53, -0.11, 1, 1, 0.6);
    // Arm bracers.
  }
  for (const elbow of [elbowL, elbowR]) {
    cyl(elbow, 0.086, 0.096, 0.19, blueHi, 0, -0.18, 0);
    torus(elbow, 0.084, 0.016, blueD, 0, -0.08, 0, Math.PI / 2);
    torus(elbow, 0.074, 0.014, blueD, 0, -0.28, 0, Math.PI / 2);
  }
  // Greaves and knee guards.
  for (const knee of [kneeL, kneeR]) {
    rbox(knee, 0.18, 0.36, 0.18, 0.07, blueHi, 0, -0.22, -0.025);
    sphere(knee, 0.105, blueHi, 0, 0.0, -0.075, 1, 1.05, 0.62);
    rbox(knee, 0.195, 0.13, 0.25, 0.06, blueD, 0, -0.45, -0.055);
    torus(knee, 0.095, 0.018, blue, 0, -0.33, 0, Math.PI / 2);
  }
  // Head: classical statue face.
  const skin = blueHi;
  sphere(head, 0.155, skin, 0, 0.17, 0, 0.9, 1.08, 0.95);
  // Nose, brow, lips, chin.
  rbox(head, 0.038, 0.085, 0.055, 0.016, blue, 0, 0.175, -0.152, -0.15);
  rbox(head, 0.24, 0.036, 0.06, 0.014, blue, 0, 0.235, -0.12, 0.08);
  rbox(head, 0.078, 0.022, 0.035, 0.01, blueD, 0, 0.088, -0.135);
  rbox(head, 0.064, 0.02, 0.03, 0.009, blueHi, 0, 0.073, -0.14);
  sphere(head, 0.065, skin, 0, 0.02, -0.095, 1, 0.75, 0.9);
  eye(head, -0.057, 0.21, -0.126, { sclera: 0xbfe0ff, iris: 0x143d6e, size: 0.028, irisScale: 0.58, pupilScale: 0.36 });
  eye(head, 0.057, 0.21, -0.126, { sclera: 0xbfe0ff, iris: 0x143d6e, size: 0.028, irisScale: 0.58, pupilScale: 0.36 });
  // Curly sculpted hair: clusters of spheres.
  const hairPositions = [
    [0, 0.34, 0.02, 0.085], [-0.09, 0.32, -0.01, 0.075], [0.09, 0.32, -0.01, 0.075],
    [-0.145, 0.27, 0.02, 0.07], [0.145, 0.27, 0.02, 0.07], [0, 0.33, 0.095, 0.08],
    [-0.1, 0.28, 0.09, 0.075], [0.1, 0.28, 0.09, 0.075], [-0.15, 0.21, 0.06, 0.06], [0.15, 0.21, 0.06, 0.06],
    [-0.075, 0.24, -0.115, 0.052], [0.075, 0.24, -0.115, 0.052], [0, 0.27, -0.11, 0.055],
    [-0.125, 0.28, 0.05, 0.06], [0.125, 0.28, 0.05, 0.06], [0, 0.36, -0.03, 0.06],
  ];
  hairPositions.forEach(([x, y, z, r], i) => {
    sphere(head, r, i % 3 === 0 ? blue : blueHi, x, y, z, 1, 0.95, 1, 12, 10);
  });
  // Ears.
  sphere(head, 0.034, blue, -0.142, 0.17, 0.0, 0.5, 1.1, 0.8, 10, 8);
  sphere(head, 0.034, blue, 0.142, 0.17, 0.0, 0.5, 1.1, 0.8, 10, 8);
  // Cape clasps.
  sphere(torso, 0.05, blueHi, -0.2, 0.52, -0.09, 1, 1, 0.8);
  sphere(torso, 0.05, blueHi, 0.2, 0.52, -0.09, 1, 1, 0.8);
  return rig;
}

// Penguz: jewel-encrusted crystal penguin. Deep-blue faceted back and wings,
// silver-white faceted belly and face patch, large glossy eyes on the front of
// the head, an open golden beak, gold webbed feet and a jewelled crown.
function buildPenguz() {
  const tex = getTex().crystal;
  const blueCrystal = new THREE.MeshStandardMaterial({ color: 0x2f66d6, map: tex, metalness: 0.5, roughness: 0.16, flatShading: true });
  const blueDeep = new THREE.MeshStandardMaterial({ color: 0x1a3f96, map: tex, metalness: 0.55, roughness: 0.18, flatShading: true });
  const silverCrystal = new THREE.MeshStandardMaterial({ color: 0xf1f6ff, map: tex, metalness: 0.35, roughness: 0.14, flatShading: true });
  const icyCrystal = new THREE.MeshStandardMaterial({ color: 0xcfe2ff, map: tex, metalness: 0.3, roughness: 0.12, flatShading: true });
  const gold = M(0xe8b33e, { metalness: 0.95, roughness: 0.2 });
  const goldD = M(0xb47e28, { metalness: 0.9, roughness: 0.28 });
  const eyeBlack = M(0x060a14, { roughness: 0.05, metalness: 0.15 });
  const irisBlue = M(0x2a74e8, { roughness: 0.08, metalness: 0.35, emissive: 0x051a45, emissiveIntensity: 0.6 });
  const pupilBlack = M(0x02040a, { roughness: 0.04 });
  const mouthDark = M(0x3a1108, { roughness: 0.7 });
  const gemRed = M(0xe2283c, { roughness: 0.08, metalness: 0.25, emissive: 0x45050c, emissiveIntensity: 0.5 });
  const gemBlue = M(0x2b74ff, { roughness: 0.08, metalness: 0.25, emissive: 0x06205e, emissiveIntensity: 0.6 });

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const torso = new THREE.Group();
  body.add(torso);

  // Round faceted body: deep-blue shell at the back, silver belly at the front.
  mesh(torso, new THREE.IcosahedronGeometry(1, 3), blueDeep, 0, 0.68, 0.07, 0, 0.35, 0, 0.5, 0.6, 0.44);
  mesh(torso, new THREE.IcosahedronGeometry(1, 3), blueCrystal, 0, 1.02, 0.05, 0.2, 0.1, 0, 0.44, 0.42, 0.4);
  mesh(torso, new THREE.IcosahedronGeometry(1, 3), silverCrystal, 0, 0.6, -0.13, 0.1, 0.2, 0, 0.4, 0.5, 0.34);
  mesh(torso, new THREE.IcosahedronGeometry(1, 3), icyCrystal, 0, 0.88, -0.17, 0.25, 0.1, 0, 0.33, 0.3, 0.25);
  for (let i = 0; i < 5; i++) {
    const a = -0.75 + i * 0.375;
    mesh(torso, new THREE.IcosahedronGeometry(1, 1), i % 2 ? icyCrystal : silverCrystal, Math.sin(a) * 0.24, 0.4 + Math.cos(a) * 0.05, -0.27, 0.4, a, 0, 0.1, 0.12, 0.06);
  }

  // Head with a bright faceted face patch so the eyes read clearly.
  const head = new THREE.Group();
  head.position.set(0, 1.08, 0);
  torso.add(head);
  const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.37, 3), blueDeep);
  skull.position.set(0, 0.07, 0.02); skull.scale.set(1.0, 0.96, 0.95); skull.castShadow = true; head.add(skull);
  const facePatch = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), silverCrystal);
  facePatch.position.set(0, 0.02, -0.27); facePatch.scale.set(0.33, 0.29, 0.15); facePatch.castShadow = true; head.add(facePatch);
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), icyCrystal);
    cheek.position.set(sx * 0.15, -0.07, -0.29); cheek.scale.set(0.16, 0.13, 0.1); cheek.rotation.y = sx * 0.3; head.add(cheek);
    // Big glossy eyes sitting proud of the face patch.
    const eye = (geo, mat, x, y, z, sc) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sc[0], sc[1], sc[2]); head.add(m); return m; };
    eye(new THREE.SphereGeometry(0.108, 24, 18), eyeBlack, sx * 0.14, 0.075, -0.4, [1, 1.12, 0.55]);
    eye(new THREE.SphereGeometry(0.078, 20, 16), irisBlue, sx * 0.14, 0.072, -0.432, [1, 1.05, 0.42]);
    eye(new THREE.SphereGeometry(0.052, 18, 14), pupilBlack, sx * 0.14, 0.072, -0.452, [1, 1.02, 0.34]);
    eye(new THREE.SphereGeometry(0.026, 12, 10), M(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.7, roughness: 0.1 }), sx * 0.14 - 0.032, 0.108, -0.47, [1, 1, 0.4]);
    eye(new THREE.SphereGeometry(0.014, 10, 8), M(0xd7ecff, { emissive: 0xbfe0ff, emissiveIntensity: 0.5 }), sx * 0.14 + 0.032, 0.043, -0.475, [1, 1, 0.4]);
    // Subtle dark blue brow ridge above each eye.
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.028, 0.05), blueCrystal);
    brow.position.set(sx * 0.14, 0.185, -0.385); brow.rotation.z = -sx * 0.18; head.add(brow);
  }
  // Open golden beak: dark mouth cavity, curved upper mandible and lower jaw.
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), mouthDark);
  mouth.position.set(0, -0.035, -0.41); mouth.scale.set(1.1, 0.7, 0.65); head.add(mouth);
  const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.26, 16), gold);
  upperBeak.position.set(0, 0.005, -0.515); upperBeak.rotation.x = -Math.PI / 2 + 0.16; upperBeak.scale.set(1, 1, 0.8); upperBeak.castShadow = true; head.add(upperBeak);
  const beakRidge = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), goldD);
  beakRidge.position.set(0, 0.035, -0.45); beakRidge.scale.set(1, 0.5, 0.9); head.add(beakRidge);
  const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 16), goldD);
  lowerBeak.position.set(0, -0.085, -0.475); lowerBeak.rotation.x = -Math.PI / 2 - 0.42; lowerBeak.scale.set(1, 1, 0.62); lowerBeak.castShadow = true; head.add(lowerBeak);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), M(0xc8586c, { roughness: 0.5 }));
  tongue.position.set(0, -0.065, -0.44); tongue.scale.set(1.0, 0.5, 0.8); head.add(tongue);

  // Jewelled gold crown resting on the crown of the head.
  const crown = new THREE.Group();
  crown.position.set(0, 0.35, 0.0);
  crown.rotation.x = -0.06;
  head.add(crown);
  torus(crown, 0.235, 0.038, gold, 0, 0, 0, Math.PI / 2, 0, 0, 1, 1, 0.92);
  torus(crown, 0.228, 0.02, goldD, 0, 0.045, 0, Math.PI / 2, 0, 0, 1, 1, 0.92);
  torus(crown, 0.228, 0.02, goldD, 0, -0.045, 0, Math.PI / 2, 0, 0, 1, 1, 0.92);
  const points = 7;
  for (let i = 0; i < points; i++) {
    const a = (i / (points - 1) - 0.5) * Math.PI * 1.65;
    const x = Math.sin(a) * 0.24;
    const z = Math.cos(a) * 0.225;
    const tall = i === 3 ? 0.2 : (i === 2 || i === 4) ? 0.16 : 0.115;
    mesh(crown, new THREE.ConeGeometry(0.048, tall, 8), gold, x, 0.06 + tall / 2, z);
    sphere(crown, 0.032, i % 2 ? gemBlue : gemRed, x, 0.075 + tall, z, 1, 1, 0.95, 12, 10);
    sphere(crown, 0.024, i % 2 ? gemRed : gemBlue, x * 0.98, 0.004, z * 1.01, 1, 1, 0.55, 10, 8);
    sphere(crown, 0.014, gemBlue, x * 1.02, -0.045, z * 1.02, 1, 1, 0.6, 8, 7);
  }
  sphere(crown, 0.042, gemBlue, 0, 0.295, -0.12, 1, 1.2, 0.85, 12, 10);

  // Deep-blue faceted flippers / wings.
  const makeWing = (side) => {
    const w = new THREE.Group();
    w.position.set(side * 0.43, 0.98, 0.02);
    torso.add(w);
    const upper = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 2), blueCrystal);
    upper.position.set(side * 0.07, -0.2, 0.0); upper.scale.set(0.42, 1.15, 0.78); upper.rotation.z = -side * 0.24; upper.castShadow = true; w.add(upper);
    const lower = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 2), blueDeep);
    lower.position.set(side * 0.2, -0.44, 0.02); lower.scale.set(0.38, 0.95, 0.68); lower.rotation.z = -side * 0.32; lower.castShadow = true; w.add(lower);
    const edge = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), icyCrystal);
    edge.position.set(side * 0.1, -0.36, -0.08); edge.scale.set(0.34, 0.8, 0.5); edge.rotation.z = -side * 0.3; w.add(edge);
    return w;
  };
  const wingL = makeWing(-1);
  const wingR = makeWing(1);

  // Small faceted tail at the back.
  mesh(torso, new THREE.ConeGeometry(0.15, 0.34, 7), blueDeep, 0, 0.34, 0.34, 2.2, 0, 0, 1, 1, 0.85);

  // Gold webbed feet.
  const footL = new THREE.Group();
  footL.position.set(-0.2, 0.1, -0.02);
  body.add(footL);
  const footR = new THREE.Group();
  footR.position.set(0.2, 0.1, -0.02);
  body.add(footR);
  for (const f of [footL, footR]) {
    sphere(f, 0.2, gold, 0, 0.0, -0.08, 0.86, 0.26, 1.2, 18, 10);
    for (let i = -1; i <= 1; i++) {
      sphere(f, 0.09, gold, i * 0.1, -0.012, -0.24, 0.7, 0.34, 1.35, 14, 8);
      sphere(f, 0.06, goldD, i * 0.1, -0.018, -0.33, 0.55, 0.28, 0.9, 10, 7);
    }
    for (const ox of [-0.05, 0.05]) {
      const web = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 4), goldD);
      web.position.set(ox, -0.02, -0.27); web.rotation.x = -Math.PI / 2; web.scale.set(0.9, 1, 0.22); f.add(web);
    }
  }

  const dummy = new THREE.Group();
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.32, 0.84, -0.46);
  torso.add(weaponMount);
  const rig = {
    root, body, torso, head, weaponMount,
    armL: wingL, armR: wingR, elbowL: dummy, elbowR: dummy, handL: dummy, handR: dummy,
    legL: footL, legR: footR, kneeL: dummy, kneeR: dummy, footL, footR,
    hipY: 0, phase: 0, moveBlend: 0, height: 1.44, isPenguin: true,
    aim: { r: [1.06, 0.05, -0.38], l: [1.1, -0.02, 0.36], er: 0, el: 0 },
    weaponBase: { rifle: [0.32, 0.84, -0.46], pistol: [0.24, 0.88, -0.5], melee: [0.4, 0.82, -0.38], grenade: [0.42, 0.82, -0.3] },
    recoil: 0,
  };
  rig.root.scale.setScalar(0.98);
  return rig;
}

function buildCri() {
  const fur = new THREE.MeshStandardMaterial({ color: 0xffffff, map: getTex().furTabby, roughness: 0.92 });
  const furDark = M(0x76695b, { roughness: 0.95 });
  const furLight = M(0xf1e8db, { roughness: 0.92 });
  const suit = M(0x16171b, { roughness: 0.88 });
  const suitHi = M(0x25272c, { roughness: 0.86 });
  const shirt = M(0xf2efe9, { roughness: 0.8 });
  const tie = M(0x101114, { roughness: 0.7 });
  const pink = M(0xe58a9e, { roughness: 0.55 });
  const rig = createRig({ height: 1.5, hipY: 0.73, hipW: 0.12, legLen: 0.3, shinLen: 0.3, shoulderX: 0.235, shoulderY: 0.42, neckY: 0.46, armLen: 0.26, upperArmR: 0.085, forearmR: 0.075, thighR: 0.115, shinR: 0.098, handR: 0.085, armMat: suit, foreMat: suit, handMat: furLight, legMat: suit, shinMat: suit, footMat: furLight });
  rig.root.scale.setScalar(0.9);
  const { torso, body, head, kneeL, kneeR } = rig;

  // Tail (striped, fluffy) behind.
  const tailPts = [[0, 0.38, 0.14, 0.075], [0.12, 0.4, 0.24, 0.085], [0.25, 0.48, 0.28, 0.09], [0.36, 0.58, 0.25, 0.08], [0.42, 0.68, 0.2, 0.065]];
  tailPts.forEach(([x, y, z, r], i) => sphere(body, r, i % 2 ? furDark : fur, x, y, z, 1, 1.05, 1, 16, 12));

  // Suit torso.
  rbox(torso, 0.44, 0.43, 0.29, 0.1, suit, 0, 0.24, 0);
  rbox(torso, 0.14, 0.24, 0.035, 0.02, shirt, 0, 0.33, -0.142);
  cone(torso, 0.075, 0.14, shirt, 0, 0.42, -0.12, 0.1, 0, 0, 4).rotation.y = Math.PI / 4;
  rbox(torso, 0.045, 0.19, 0.022, 0.008, tie, 0, 0.31, -0.165, 0.04);
  rbox(torso, 0.06, 0.055, 0.03, 0.014, tie, 0, 0.415, -0.16);
  rbox(torso, 0.085, 0.27, 0.045, 0.02, suitHi, -0.085, 0.36, -0.142, 0.04, 0.2, 0.2);
  rbox(torso, 0.085, 0.27, 0.045, 0.02, suitHi, 0.085, 0.36, -0.142, 0.04, -0.2, -0.2);
  sphere(torso, 0.02, suitHi, -0.03, 0.22, -0.16, 1, 1, 0.5, 8, 6);
  sphere(torso, 0.02, suitHi, 0.03, 0.22, -0.16, 1, 1, 0.5, 8, 6);
  rbox(torso, 0.075, 0.028, 0.035, 0.01, suitHi, -0.14, 0.16, -0.135, 0, 0.15);
  rbox(torso, 0.075, 0.028, 0.035, 0.01, suitHi, 0.14, 0.16, -0.135, 0, -0.15);
  // Pants cuffs + big white paws.
  for (const knee of [kneeL, kneeR]) {
    rbox(knee, 0.2, 0.085, 0.22, 0.03, suit, 0, -0.275, 0);
    rbox(knee, 0.235, 0.13, 0.34, 0.065, furLight, 0, -0.435, -0.07);
    for (let i = -1; i <= 1; i++) sphere(knee, 0.06, furLight, i * 0.07, -0.44, -0.225, 0.9, 0.72, 1.2, 12, 8);
  }
  // White cuffs.
  for (const elbow of [rig.elbowL, rig.elbowR]) {
    cyl(elbow, 0.083, 0.088, 0.06, shirt, 0, -0.22, 0);
    rbox(elbow, 0.085, 0.085, 0.06, 0.028, furLight, 0, -0.34, -0.03);
  }

  // Big fluffy head.
  sphere(head, 0.27, fur, 0, 0.22, -0.015, 1.08, 0.95, 0.95, 32, 24);
  // Cheek fluff tufts.
  for (const sx of [-1, 1]) {
    sphere(head, 0.15, furLight, sx * 0.205, 0.135, -0.065, 0.9, 0.72, 0.85, 20, 14);
    sphere(head, 0.1, fur, sx * 0.275, 0.16, -0.02, 0.72, 0.6, 0.95, 16, 12);
    sphere(head, 0.085, fur, sx * 0.255, 0.09, -0.02, 1.15, 0.55, 0.85, 16, 12);
    // Ears.
    cone(head, 0.105, 0.2, fur, sx * 0.175, 0.43, 0.0, 0, 0, sx * -0.28, 16);
    cone(head, 0.064, 0.14, pink, sx * 0.172, 0.425, -0.03, 0, 0, sx * -0.28, 14);
    // Whiskers.
    for (let i = 0; i < 3; i++) cyl(head, 0.004, 0.002, 0.22, M(0xf5eee3, { roughness: 0.5 }), sx * 0.29, 0.14 - i * 0.028, -0.17, 0.1, 0, sx * (Math.PI / 2 - 0.15 + i * 0.14), 6);
  }
  // Muzzle.
  sphere(head, 0.095, furLight, -0.06, 0.15, -0.225, 1.05, 0.9, 0.8, 20, 14);
  sphere(head, 0.095, furLight, 0.06, 0.15, -0.225, 1.05, 0.9, 0.8, 20, 14);
  sphere(head, 0.055, furLight, 0, 0.19, -0.235, 1.2, 0.7, 0.7, 16, 12);
  // Nose.
  mesh(head, new THREE.SphereGeometry(0.038, 16, 12), pink, 0, 0.2, -0.288, 0, 0, 0, 1.15, 0.75, 0.65);
  // Open smiling mouth + tongue.
  sphere(head, 0.082, M(0x3a1218, { roughness: 0.55 }), 0, 0.09, -0.248, 1.1, 0.85, 0.3, 18, 12);
  sphere(head, 0.062, M(0xec6f8c, { roughness: 0.45 }), 0, 0.055, -0.263, 1.0, 0.9, 0.35, 16, 12);
  rbox(head, 0.022, 0.06, 0.015, 0.008, M(0xc95070), 0, 0.075, -0.28, -0.1);
  // Big green eyes.
  for (const sx of [-1, 1]) {
    sphere(head, 0.06, M(0xf6f1e8, { roughness: 0.2 }), sx * 0.118, 0.255, -0.202, 0.92, 1.02, 0.48, 20, 14);
    sphere(head, 0.044, M(0x7da25b, { roughness: 0.18 }), sx * 0.118, 0.255, -0.229, 0.95, 1.02, 0.38, 18, 12);
    sphere(head, 0.033, M(0x0a0d09, { roughness: 0.08 }), sx * 0.118, 0.255, -0.243, 0.78, 1.0, 0.32, 16, 12);
    sphere(head, 0.014, M(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.45 }), sx * 0.118 - 0.014, 0.272, -0.255, 1, 1, 0.4, 10, 8);
    // Dark eye rim.
    torus(head, 0.062, 0.009, M(0x2c211b, { roughness: 0.8 }), sx * 0.118, 0.255, -0.208, 0, 0, 0, 1.0, 1.05, 0.6);
  }
  // Tabby forehead stripes.
  for (let i = -1; i <= 1; i++) rbox(head, 0.03, 0.1, 0.028, 0.014, furDark, i * 0.06, 0.45, -0.13, -0.55, 0, i * -0.15);
  return rig;
}

function buildCitizen() {
  const abaya = M(0x131418, { roughness: 0.92 });
  const abayaHi = M(0x1d1f24, { roughness: 0.9 });
  const skin = M(0xd3a078, { roughness: 0.6 });
  const gold = M(0xd8ad56, { metalness: 0.9, roughness: 0.28 });
  const green = 0x4f9a72;
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: getTex().goldTrim, roughness: 0.52, metalness: 0.55, transparent: true, alphaTest: 0.25 });
  const rig = createRig({ height: 1.78, armMat: abaya, foreMat: abaya, handMat: skin, legMat: abaya, shinMat: abaya, footMat: abaya, upperArmR: 0.068, forearmR: 0.06, thighR: 0.085, shinR: 0.07, handR: 0.058, shoulderX: 0.205 });
  rig.root.scale.setScalar(0.945);
  const { torso, head, kneeL, kneeR, elbowL, elbowR } = rig;

  // Abaya robe, flared and flowing.
  lathe(torso, [[0.43, -0.84], [0.4, -0.65], [0.34, -0.35], [0.27, -0.05], [0.25, 0.18], [0.27, 0.38], [0.26, 0.47], [0.18, 0.56]], abaya, { scaleZ: 0.72, seg: 40 });
  // Decorative lower panels with gold embroidery texture.
  lathe(torso, [[0.445, -0.845], [0.42, -0.69]], new THREE.MeshStandardMaterial({ color: 0xffffff, map: getTex().goldTrim.clone(), roughness: 0.6, metalness: 0.45, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }), { scaleZ: 0.72, seg: 40 }).material.map.repeat.set(7, 1);
  torus(torso, 0.412, 0.018, gold, 0, -0.69, 0, Math.PI / 2, 0, 0, 1, 1, 0.72);
  torus(torso, 0.405, 0.008, trimMat, 0, -0.73, 0, Math.PI / 2, 0, 0, 1, 1, 0.72);
  torus(torso, 0.36, 0.008, trimMat, 0, -0.44, 0, Math.PI / 2, 0, 0, 1, 1, 0.72);
  // Front seam.
  rbox(torso, 0.03, 0.82, 0.025, 0.01, abayaHi, 0, -0.1, -0.3, -0.1);
  // Wide sleeves with gold cuffs.
  for (const elbow of [elbowL, elbowR]) {
    mesh(elbow, new THREE.CylinderGeometry(0.075, 0.13, 0.33, 22, 1, true), abaya.clone(), 0, -0.17, 0).material.side = THREE.DoubleSide;
    torus(elbow, 0.128, 0.016, trimMat, 0, -0.325, 0, Math.PI / 2, 0, 0, 1, 1, 1.15);
    torus(elbow, 0.12, 0.009, gold, 0, -0.3, 0, Math.PI / 2, 0, 0, 1, 1, 1.15);
    sphere(elbow, 0.058, skin, 0, -0.39, -0.02, 0.9, 1.2, 1.05);
  }
  // Flowing shoulder drape.
  sphere(torso, 0.3, abaya, 0, 0.47, 0.01, 1.08, 0.42, 0.78);
  rbox(torso, 0.16, 0.42, 0.04, 0.024, abayaHi, -0.15, 0.28, -0.115, 0.04, 0.35, 0.1);
  rbox(torso, 0.16, 0.42, 0.04, 0.024, abayaHi, 0.15, 0.28, -0.115, 0.04, -0.35, -0.1);

  // Head + hijab.
  sphere(head, 0.14, skin, 0, 0.175, -0.03, 0.9, 1.05, 0.9);
  cyl(head, 0.062, 0.07, 0.14, skin, 0, 0.0, 0.0);
  // Hood shell set slightly back so the upper face shows.
  sphere(head, 0.195, abaya, 0, 0.185, 0.075, 0.98, 1.12, 0.92, 30, 22);
  sphere(head, 0.175, abaya, 0, 0.285, 0.035, 1.0, 0.62, 1.02, 28, 18);
  // Side drapes framing the face.
  rbox(head, 0.075, 0.26, 0.17, 0.04, abaya, -0.135, 0.165, -0.045, 0, 0.15, 0.05);
  rbox(head, 0.075, 0.26, 0.17, 0.04, abaya, 0.135, 0.165, -0.045, 0, -0.15, -0.05);
  // Veil over lower face.
  sphere(head, 0.148, abaya, 0, 0.105, -0.04, 0.93, 0.62, 0.88, 26, 18);
  rbox(head, 0.32, 0.085, 0.24, 0.045, abaya, 0, 0.29, -0.005);
  // Eyes only visible: kohl liner, green irises.
  for (const sx of [-1, 1]) {
    rbox(head, 0.085, 0.014, 0.03, 0.007, M(0x100d0c, { roughness: 0.8 }), sx * 0.058, 0.252, -0.126, 0, 0, sx * 0.1);
    sphere(head, 0.037, M(0xf1e8dc, { roughness: 0.25 }), sx * 0.058, 0.222, -0.128, 1.25, 0.6, 0.45, 18, 12);
    sphere(head, 0.023, M(green, { roughness: 0.15 }), sx * 0.056, 0.222, -0.145, 0.95, 0.95, 0.4, 16, 12);
    sphere(head, 0.012, M(0x070808, { roughness: 0.1 }), sx * 0.056, 0.222, -0.152, 0.9, 0.95, 0.35, 12, 8);
    sphere(head, 0.005, M(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.4 }), sx * 0.056 - 0.007, 0.228, -0.156, 1, 1, 0.4, 8, 6);
    rbox(head, 0.082, 0.015, 0.032, 0.007, M(0x131010), sx * 0.058, 0.195, -0.124, 0, 0, sx * -0.08);
  }
  // Gold forehead ornament.
  mesh(head, new THREE.OctahedronGeometry(0.028, 0), gold, 0, 0.286, -0.142, 0, 0, 0, 0.85, 1.2, 0.5);
  sphere(head, 0.014, M(0xb52735, { roughness: 0.1, metalness: 0.2 }), 0, 0.286, -0.157, 1, 1, 0.5, 10, 8);
  for (let i = -2; i <= 2; i++) sphere(head, 0.008, gold, i * 0.035, 0.305 + Math.abs(i) * -0.008, -0.13 + Math.abs(i) * 0.014, 1, 1, 0.5, 8, 6);

  // Feet hidden mostly under robe.
  for (const knee of [kneeL, kneeR]) {
    rbox(knee, 0.16, 0.085, 0.26, 0.04, abayaHi, 0, -0.47, -0.04);
  }
  return rig;
}

function buildPumpman() {
  const skin = M(0xb5dcec, { roughness: 0.48 });
  const skinD = M(0x8dc1d6, { roughness: 0.5 });
  const white = M(0xeef1f0, { roughness: 0.82 });
  const whiteBlue = M(0xcfe2ea, { roughness: 0.84 });
  const hair = M(0xf2f7fa, { roughness: 0.6 });
  const red = M(0xa42026, { roughness: 0.72 });
  const gold = M(0xcaa049, { metalness: 0.88, roughness: 0.3 });
  const belt = M(0x2c3545, { roughness: 0.75 });
  const pattern = new THREE.MeshStandardMaterial({ color: 0xffffff, map: getTex().robeGold, roughness: 0.78 });
  const cyan = 0x46d6ff;
  const rig = createRig({ height: 1.86, armMat: white, foreMat: white, handMat: skin, legMat: white, shinMat: skinD, footMat: M(0x4a4f56, { roughness: 0.7 }), upperArmR: 0.074, forearmR: 0.06, thighR: 0.105, shinR: 0.074, handR: 0.064 });
  rig.root.scale.setScalar(0.99);
  const { torso, body, head, kneeL, kneeR, elbowL, elbowR } = rig;

  // Inner robe.
  rbox(torso, 0.37, 0.5, 0.23, 0.1, white, 0, 0.27, 0);
  // Gold patterned front panels (crossed kimono style).
  rbox(torso, 0.18, 0.48, 0.035, 0.03, pattern, -0.085, 0.25, -0.128, 0.02, 0.08, 0.16);
  rbox(torso, 0.17, 0.46, 0.04, 0.03, pattern, 0.07, 0.26, -0.136, 0.02, -0.08, -0.2);
  // White collar lapels.
  rbox(torso, 0.075, 0.38, 0.045, 0.022, white, -0.105, 0.37, -0.145, 0.05, 0.25, 0.28);
  rbox(torso, 0.075, 0.38, 0.045, 0.022, white, 0.085, 0.39, -0.145, 0.05, -0.25, -0.32);
  // High dark belt with gold buckle + chain.
  rbox(torso, 0.39, 0.085, 0.275, 0.03, belt, 0, 0.065, 0);
  rbox(torso, 0.11, 0.11, 0.035, 0.015, gold, 0, 0.065, -0.15);
  mesh(torso, new THREE.OctahedronGeometry(0.04, 0), gold, 0, 0.065, -0.175, 0, 0, 0, 1, 1, 0.5);
  for (let i = -4; i <= 4; i++) sphere(torso, 0.012, gold, i * 0.036, 0.02 - Math.abs(i) * 0.006, -0.135 + Math.abs(i) * 0.008, 1, 1, 0.6, 8, 6);
  // Hanging patterned robe panels.
  const panels = [[-0.09, -0.17, -0.155, 0.1], [0.1, -0.17, -0.155, -0.1], [-0.21, -0.15, -0.01, 1.2], [0.21, -0.15, -0.01, -1.2], [0, -0.2, 0.16, Math.PI]];
  for (const [x, y, z, ry] of panels) {
    rbox(body, 0.15, 0.43, 0.035, 0.025, pattern, x, 0.73 + y, z, 0, ry, 0);
    rbox(body, 0.13, 0.035, 0.04, 0.01, gold, x, 0.73 + y - 0.205, z, 0, ry, 0);
  }
  // White under-skirt.
  lathe(body, [[0.285, 0.42], [0.26, 0.58], [0.22, 0.82], [0.19, 0.98]], white, { scaleZ: 0.78 });
  // Draped shoulder mantle / cape.
  sphere(torso, 0.3, white, 0, 0.48, 0.02, 1.08, 0.45, 0.8);
  rbox(torso, 0.16, 0.46, 0.045, 0.03, white, -0.17, 0.31, -0.11, 0.03, 0.35, 0.14);
  rbox(torso, 0.16, 0.46, 0.045, 0.03, white, 0.17, 0.31, -0.11, 0.03, -0.35, -0.14);
  const cape = makeCape(0.72, 1.08, new THREE.MeshStandardMaterial({ color: 0xdfeaf0, roughness: 0.86, side: THREE.DoubleSide }), 0.3, 0.06);
  cape.position.set(0, 0.02, 0.2);
  torso.add(cape);
  // Clasp + chain.
  sphere(torso, 0.046, gold, 0, 0.5, -0.15, 1, 1, 0.55);
  torus(torso, 0.08, 0.01, gold, 0, 0.43, -0.15, 0.1, 0, 0, 1, 0.7, 0.5);

  // Flared sleeves with gold cuffs.
  for (const elbow of [elbowL, elbowR]) {
    mesh(elbow, new THREE.CylinderGeometry(0.068, 0.125, 0.3, 20, 1, true), white.clone(), 0, -0.16, 0).material.side = THREE.DoubleSide;
    torus(elbow, 0.122, 0.02, pattern, 0, -0.3, 0, Math.PI / 2, 0, 0, 1, 1, 1.12);
    torus(elbow, 0.112, 0.012, gold, 0, -0.275, 0, Math.PI / 2, 0, 0, 1, 1, 1.12);
    // Baggy forearm wrap.
    caps(elbow, 0.05, 0.14, skinD, 0, -0.24, 0);
  }
  // Legs: white baggy pants + wrapped shins + sandals.
  for (const knee of [kneeL, kneeR]) {
    cyl(knee, 0.088, 0.08, 0.2, skinD, 0, -0.28, 0);
    for (let i = 0; i < 3; i++) torus(knee, 0.087, 0.014, whiteBlue, 0, -0.2 - i * 0.065, 0, Math.PI / 2);
    rbox(knee, 0.19, 0.065, 0.3, 0.03, M(0x4a4f56), 0, -0.49, -0.055);
    rbox(knee, 0.08, 0.035, 0.09, 0.012, white, 0, -0.405, -0.07, -0.45);
  }
  // Katana on back.
  const sword = new THREE.Group();
  sword.position.set(0.02, 0.3, 0.21);
  sword.rotation.z = 0.62;
  torso.add(sword);
  rbox(sword, 0.045, 0.95, 0.04, 0.016, M(0x14161a, { roughness: 0.32 }), 0, 0.0, 0);
  rbox(sword, 0.065, 0.025, 0.06, 0.01, gold, 0, 0.49, 0);
  cyl(sword, 0.022, 0.024, 0.27, M(0xe6e3dc, { roughness: 0.55 }), 0, 0.635, 0);
  for (let i = 0; i < 5; i++) mesh(sword, new THREE.OctahedronGeometry(0.025, 0), M(0x2a2d33), 0, 0.54 + i * 0.05, 0, 0, 0, 0, 1, 0.8, 0.45);
  sphere(sword, 0.028, gold, 0, 0.78, 0);

  // Head: icy skin, white swept hair, red fez, glowing cyan eyes.
  sphere(head, 0.15, skin, 0, 0.17, 0, 0.9, 1.06, 0.95);
  rbox(head, 0.032, 0.075, 0.05, 0.015, M(0x9cc9dc, { roughness: 0.5 }), 0, 0.17, -0.146, -0.12);
  rbox(head, 0.068, 0.018, 0.03, 0.008, M(0x4b7f95, { roughness: 0.6 }), 0, 0.095, -0.14);
  rbox(head, 0.05, 0.016, 0.03, 0.007, M(0x8dc1d6), 0, 0.078, -0.143);
  for (const sx of [-1, 1]) {
    rbox(head, 0.068, 0.015, 0.03, 0.006, hair, sx * 0.055, 0.243, -0.13, 0, 0, sx * 0.14);
    sphere(head, 0.034, M(0xf0fcff, { roughness: 0.2 }), sx * 0.055, 0.208, -0.13, 1.1, 0.62, 0.4, 16, 10);
    sphere(head, 0.023, M(cyan, { emissive: cyan, emissiveIntensity: 0.85, roughness: 0.12 }), sx * 0.055, 0.208, -0.146, 1, 0.95, 0.45, 14, 10);
    sphere(head, 0.011, M(0x0a2838, { roughness: 0.1 }), sx * 0.055, 0.208, -0.154, 1, 1, 0.35, 10, 8);
    sphere(head, 0.028, skinD, sx * 0.142, 0.17, 0, 0.45, 1, 0.75, 12, 9);
  }
  // Swept white hair: cones angled back.
  const hairCones = [[0, 0.34, 0.01, 0.075, 0.27, -0.15], [-0.08, 0.33, 0.02, 0.07, 0.24, -0.2, 0.28], [0.08, 0.33, 0.02, 0.07, 0.24, -0.2, -0.28], [-0.135, 0.27, 0.03, 0.06, 0.21, -0.1, 0.62], [0.135, 0.27, 0.03, 0.06, 0.21, -0.1, -0.62], [0, 0.31, 0.085, 0.08, 0.25, 0.25], [-0.085, 0.29, 0.09, 0.065, 0.22, 0.22, 0.22], [0.085, 0.29, 0.09, 0.065, 0.22, 0.22, -0.22]];
  for (const [x, y, z, r, l, rx, rz = 0] of hairCones) {
    cone(head, r, l, hair, x, y, z, rx, 0, rz, 12);
  }
  // Fez + tassel.
  const fez = new THREE.Group();
  fez.position.set(0, 0.38, 0.01);
  fez.rotation.x = -0.1;
  head.add(fez);
  cyl(fez, 0.105, 0.118, 0.17, red, 0, 0, 0, 0, 0, 0, 24);
  cyl(fez, 0.108, 0.108, 0.018, M(0x7d151a, { roughness: 0.8 }), 0, 0.085, 0, 0, 0, 0, 24);
  sphere(fez, 0.022, gold, 0, 0.1, 0);
  cyl(fez, 0.007, 0.009, 0.18, gold, 0.07, 0.06, 0.05, 0.35, 0, -0.55, 8);
  sphere(fez, 0.02, gold, 0.12, -0.02, 0.1);
  sphere(fez, 0.014, M(0x1d1f24), 0.125, -0.035, 0.105);
  return rig;
}

function buildJewysol() {
  const fur = new THREE.MeshStandardMaterial({ color: 0xffffff, map: getTex().furTabby, roughness: 0.93 });
  const furDark = M(0x665647, { roughness: 0.95 });
  const furLight = M(0xdfd0ba, { roughness: 0.93 });
  const leather = M(0x6b4229, { roughness: 0.58 });
  const leatherD = M(0x45291a, { roughness: 0.62 });
  const metal = M(0xb7bdc6, { metalness: 0.92, roughness: 0.24 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x263746, metalness: 0.7, roughness: 0.05, clearcoat: 1 });
  const rig = createRig({ height: 1.55, hipY: 0.7, hipW: 0.125, legLen: 0.3, shinLen: 0.3, shoulderX: 0.25, shoulderY: 0.42, neckY: 0.46, armLen: 0.27, upperArmR: 0.09, forearmR: 0.08, thighR: 0.125, shinR: 0.105, handR: 0.092, armMat: fur, foreMat: fur, handMat: furLight, legMat: fur, shinMat: fur, footMat: furLight });
  rig.root.scale.setScalar(0.9);
  const { torso, body, head, kneeL, kneeR, elbowL, elbowR } = rig;

  // Tail.
  const tailPts = [[0, 0.35, 0.14, 0.08], [0.1, 0.4, 0.24, 0.095], [0.2, 0.5, 0.28, 0.1], [0.27, 0.63, 0.26, 0.09], [0.3, 0.76, 0.21, 0.075], [0.27, 0.86, 0.16, 0.06]];
  tailPts.forEach(([x, y, z, r], i) => sphere(body, r, i % 2 ? furDark : fur, x, y, z, 1, 1.1, 1, 16, 12));

  // Fluffy torso + pale belly.
  rbox(torso, 0.46, 0.45, 0.31, 0.13, fur, 0, 0.24, 0);
  sphere(torso, 0.21, furLight, 0, 0.22, -0.125, 0.85, 1.02, 0.42, 22, 16);
  // Shoulder fluff.
  sphere(torso, 0.16, fur, -0.23, 0.42, 0, 1, 0.95, 1);
  sphere(torso, 0.16, fur, 0.23, 0.42, 0, 1, 0.95, 1);
  // Silver chain collar.
  torus(torso, 0.17, 0.026, metal, 0, 0.47, -0.03, 1.15, 0, 0, 1, 1, 0.95);
  for (let i = -3; i <= 3; i++) {
    rbox(torso, 0.036, 0.036, 0.022, 0.008, metal, i * 0.048, 0.405 + Math.abs(i) * 0.016, -0.17 + Math.abs(i) * 0.012, 0, 0, Math.PI / 4);
  }
  sphere(torso, 0.035, metal, 0, 0.39, -0.175, 1, 1.15, 0.5, 12, 9);
  // Big cream paws.
  rig.handL.scale.set(1.0, 1.2, 1.2);
  rig.handR.scale.set(1.0, 1.2, 1.2);
  for (const knee of [kneeL, kneeR]) {
    rbox(knee, 0.25, 0.14, 0.36, 0.07, furLight, 0, -0.43, -0.075);
    for (let i = -1; i <= 1; i++) sphere(knee, 0.065, furLight, i * 0.075, -0.44, -0.245, 0.9, 0.78, 1.15, 12, 9);
  }
  for (const elbow of [elbowL, elbowR]) {
    sphere(elbow, 0.09, furLight, 0, -0.33, -0.02, 1.0, 1.1, 1.05, 16, 12);
  }

  // Big cat head.
  sphere(head, 0.255, fur, 0, 0.21, -0.01, 1.06, 0.96, 0.95, 32, 24);
  // Cream cheeks + muzzle.
  for (const sx of [-1, 1]) {
    sphere(head, 0.14, furLight, sx * 0.17, 0.12, -0.07, 0.95, 0.75, 0.85, 20, 14);
    sphere(head, 0.085, fur, sx * 0.265, 0.15, -0.01, 0.7, 0.85, 1, 16, 12);
    // Ears poking through helmet.
    cone(head, 0.1, 0.18, fur, sx * 0.175, 0.44, 0.01, 0, 0, sx * -0.25, 16);
    cone(head, 0.06, 0.125, M(0xd9979b, { roughness: 0.7 }), sx * 0.172, 0.435, -0.022, 0, 0, sx * -0.25, 14);
  }
  // Aviator cap: sits above the brow so the whole face stays visible.
  mesh(head, new THREE.SphereGeometry(0.262, 30, 22, 0, Math.PI * 2, 0, Math.PI * 0.46), leather, 0, 0.255, 0.02, -0.16, 0, 0, 1.05, 0.95, 1.0);
  // Helmet seams, ear flaps and chin strap.
  for (const sx of [-1, 1]) {
    rbox(head, 0.075, 0.21, 0.19, 0.04, leather, sx * 0.25, 0.15, -0.015, 0, 0, sx * 0.08);
    rbox(head, 0.065, 0.065, 0.065, 0.02, leatherD, sx * 0.262, 0.06, -0.035);
    torus(head, 0.05, 0.012, leatherD, sx * 0.215, 0.225, -0.075, 0, 0, 0, 0.55, 1, 1);
    // Leather chin strap running down the cheek.
    rbox(head, 0.03, 0.21, 0.028, 0.01, leatherD, sx * 0.19, -0.015, -0.12, 0, sx * 0.28, sx * -0.42);
  }
  rbox(head, 0.03, 0.03, 0.5, 0.012, leatherD, 0, 0.235, 0.015);
  rbox(head, 0.2, 0.028, 0.028, 0.01, leatherD, 0, -0.105, -0.11, -0.2, 0, 0);
  // Goggles pushed up onto the forehead of the cap.
  const goggles = new THREE.Group();
  goggles.position.set(0, 0.345, -0.238);
  goggles.rotation.x = -0.36;
  head.add(goggles);
  rbox(goggles, 0.37, 0.045, 0.045, 0.018, leatherD, 0, 0, 0.015);
  for (const sx of [-1, 1]) {
    const rim = torus(goggles, 0.092, 0.022, metal, sx * 0.105, 0, -0.015, 0, 0, 0, 1, 1, 1.15);
    rim.scale.z = 1.4;
    cyl(goggles, 0.088, 0.088, 0.03, lensMat, sx * 0.105, 0, -0.012, Math.PI / 2, 0, 0, 24);
    sphere(goggles, 0.025, M(0xcfe6ff, { roughness: 0.05, emissive: 0x223344 }), sx * 0.105 - 0.03, 0.035, -0.033, 1, 0.6, 0.3, 10, 8);
  }
  rbox(goggles, 0.055, 0.03, 0.04, 0.012, metal, 0, 0, -0.018);
  // Eyes, seated on the front of the face.
  for (const sx of [-1, 1]) {
    sphere(head, 0.062, M(0xf2ecd9, { roughness: 0.22 }), sx * 0.105, 0.225, -0.235, 1.02, 0.9, 0.5, 20, 14);
    sphere(head, 0.046, M(0xb7c75a, { roughness: 0.18 }), sx * 0.105, 0.225, -0.262, 0.95, 1.0, 0.38, 18, 12);
    sphere(head, 0.031, M(0x0c0f09, { roughness: 0.08 }), sx * 0.105, 0.225, -0.278, 0.72, 1.0, 0.32, 16, 10);
    sphere(head, 0.013, M(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.45 }), sx * 0.105 - 0.013, 0.241, -0.292, 1, 1, 0.4, 10, 8);
    torus(head, 0.064, 0.012, M(0x2e251e, { roughness: 0.8 }), sx * 0.105, 0.225, -0.24, 0, 0, 0, 1.02, 0.94, 0.7);
  }
  // Muzzle + huge toothy grin.
  sphere(head, 0.085, furLight, -0.055, 0.14, -0.215, 1.05, 0.82, 0.8, 18, 14);
  sphere(head, 0.085, furLight, 0.055, 0.14, -0.215, 1.05, 0.82, 0.8, 18, 14);
  sphere(head, 0.048, M(0x4a2c24, { roughness: 0.5 }), 0, 0.185, -0.278, 1.25, 0.72, 0.62, 16, 12);
  // Grin (black mouth shape) + teeth.
  sphere(head, 0.13, M(0x220f13, { roughness: 0.6 }), 0, 0.09, -0.24, 1.16, 0.62, 0.32, 24, 14);
  for (let row = 0; row < 2; row++) {
    for (let i = -3; i <= 3; i++) {
      const t = i / 3;
      const x = t * 0.1;
      const y = 0.095 + (row === 0 ? 0.026 : -0.028) - Math.abs(t) * 0.014 * (row === 0 ? 1 : -0.3);
      const z = -0.279 + Math.pow(Math.abs(t), 2) * 0.045;
      rbox(head, 0.026, row === 0 ? 0.038 : 0.032, 0.022, 0.009, M(0xf4f0e6, { roughness: 0.35 }), x, y, z, 0.05, 0, -t * 0.1);
    }
  }
  rbox(head, 0.03, 0.012, 0.02, 0.005, M(0x6a4640), 0, 0.086, -0.287);
  // Forehead tabby stripes peeking from under the cap edge.
  for (let i = -1; i <= 1; i++) rbox(head, 0.03, 0.06, 0.025, 0.012, furDark, i * 0.06, 0.315, -0.252, -0.3, 0, i * -0.16);
  // Whiskers.
  const whiskerMat = M(0xf3ead9, { roughness: 0.6 });
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      rbox(head, 0.22, 0.008, 0.008, 0.003, whiskerMat, sx * 0.25, 0.145 - k * 0.034, -0.235, 0, sx * 0.36, sx * (0.2 - k * 0.2));
    }
  }
  // Diamond pendant on the chain collar.
  mesh(torso, new THREE.OctahedronGeometry(0.06, 0), metal, 0, 0.33, -0.195, 0, 0, 0, 0.9, 1.25, 0.45);
  sphere(torso, 0.016, M(0xd7f0ff, { roughness: 0.05 }), 0, 0.34, -0.225, 1, 1.3, 0.4);
  return rig;
}

// Woozy — blocky pale alligator in a dark tactical vest (concept sheet Woozy).
function buildWoozy() {
  const skin = M(0xd6dcd4, { roughness: 0.9 });
  const skinHi = M(0xe7ebe5, { roughness: 0.88 });
  const skinMid = M(0xc2cbc1, { roughness: 0.9 });
  const skinDark = M(0xaab5a9, { roughness: 0.92 });
  const vest = M(0x55595a, { roughness: 0.86 });
  const vestDark = M(0x444849, { roughness: 0.88 });
  const vestHi = M(0x626769, { roughness: 0.84 });
  const marking = M(0xe9ece7, { roughness: 0.82 });
  const mouth = M(0x16191a, { roughness: 0.88 });
  const eyeBlack = M(0x0c0e0f, { roughness: 0.28 });
  const eyeWhite = M(0xf4f6f3, { roughness: 0.22 });
  const tooth = M(0xf4f5f2, { roughness: 0.55 });
  const nostril = M(0x2a3030, { roughness: 0.85 });
  const rig = createRig({
    height: 1.52, hipY: 0.60, hipW: 0.145, legLen: 0.22, shinLen: 0.28,
    shoulderX: 0.285, shoulderY: 0.43, neckY: 0.47, armLen: 0.27,
    upperArmR: 0.08, forearmR: 0.075, thighR: 0.105, shinR: 0.09, handR: 0.075,
    armMat: skin, foreMat: skin, handMat: skin, legMat: skin, shinMat: skin, footMat: skinMid,
  });
  rig.root.scale.setScalar(1.04);
  const { torso, head, armL, armR, elbowL, elbowR, legL, legR, kneeL, kneeR } = rig;
  const pbox = (parent, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
    mesh(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);

  // Remove the smooth default limbs. Rebuild every part from blocks.
  const clearMeshes = (g) => { for (const c of [...g.children]) if (c.isMesh) g.remove(c); };
  for (const g of [armL, armR, elbowL, elbowR, legL, legR, kneeL, kneeR]) clearMeshes(g);

  // Torso and waist.
  pbox(torso, 0.34, 0.30, 0.22, skin, 0, 0.19, 0);
  pbox(torso, 0.17, 0.11, 0.17, skinDark, 0, 0.445, 0);
  pbox(torso, 0.34, 0.11, 0.23, skinMid, 0, 0.025, 0);

  // Dark tactical vest with blocky edges.
  pbox(torso, 0.43, 0.35, 0.29, vest, 0, 0.22, 0);
  pbox(torso, 0.45, 0.07, 0.31, vestDark, 0, 0.045, 0);
  pbox(torso, 0.39, 0.30, 0.025, vestHi, 0, 0.22, -0.155);
  pbox(torso, 0.39, 0.30, 0.025, vestHi, 0, 0.22, 0.155);
  for (const sx of [-1, 1]) {
    pbox(torso, 0.085, 0.065, 0.28, vestDark, sx * 0.125, 0.405, 0);
    pbox(torso, 0.075, 0.07, 0.11, vestDark, sx * 0.10, 0.41, -0.105);
    pbox(torso, 0.03, 0.30, 0.30, vestDark, sx * 0.222, 0.22, 0);
  }

  // White pixel markings on the vest.
  const zF = -0.172;
  pbox(torso, 0.30, 0.038, 0.012, marking, 0, 0.365, zF);
  pbox(torso, 0.078, 0.19, 0.012, marking, 0, 0.285, zF);
  for (const yy of [0.318, 0.256, 0.194]) {
    pbox(torso, 0.11, 0.038, 0.012, marking, -0.145, yy, zF);
    pbox(torso, 0.11, 0.038, 0.012, marking, 0.145, yy, zF);
  }
  pbox(torso, 0.095, 0.036, 0.012, marking, -0.15, 0.112, zF);
  pbox(torso, 0.095, 0.036, 0.012, marking, 0.15, 0.112, zF);
  const zB = 0.172;
  for (const yy of [0.355, 0.285, 0.215, 0.135]) pbox(torso, 0.285, 0.036, 0.012, marking, 0, yy, zB);

  // Blocky arms with long four-fingered hands.
  const buildArm = (arm, elbow) => {
    pbox(arm, 0.145, 0.105, 0.15, skinHi, 0, -0.01, 0);
    pbox(arm, 0.12, 0.15, 0.125, skin, 0, -0.115, 0);
    pbox(arm, 0.105, 0.10, 0.11, skinMid, 0, -0.23, 0);
    pbox(elbow, 0.105, 0.16, 0.115, skin, 0, -0.09, 0);
    pbox(elbow, 0.095, 0.09, 0.105, skinMid, 0, -0.21, 0);
    const hand = new THREE.Group();
    hand.position.set(0, -0.28, 0);
    elbow.add(hand);
    pbox(hand, 0.105, 0.075, 0.078, skinHi, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      pbox(hand, 0.022, 0.095, 0.05, skinHi, (i - 1.5) * 0.027, -0.078, -0.005);
    }
    pbox(hand, 0.03, 0.065, 0.048, skinHi, -0.066, -0.018, -0.015, 0, 0, 0.35);
    pbox(hand, 0.03, 0.065, 0.048, skinHi, 0.066, -0.018, -0.015, 0, 0, -0.35);
  };
  buildArm(armL, elbowL);
  buildArm(armR, elbowR);

  // Blocky legs and large three-toed feet.
  const buildLeg = (hip, knee) => {
    pbox(hip, 0.17, 0.13, 0.18, skin, 0, -0.06, 0);
    pbox(hip, 0.145, 0.11, 0.16, skinMid, 0, -0.165, -0.005);
    pbox(knee, 0.135, 0.07, 0.145, skinDark, 0, -0.01, -0.005);
    pbox(knee, 0.125, 0.15, 0.135, skin, 0, -0.115, 0);
    pbox(knee, 0.115, 0.08, 0.125, skinMid, 0, -0.22, 0);
    const foot = new THREE.Group();
    foot.position.set(0, -0.28, 0);
    knee.add(foot);
    pbox(foot, 0.14, 0.07, 0.15, skinMid, 0, -0.005, 0);
    pbox(foot, 0.19, 0.075, 0.22, skin, 0, -0.045, -0.045);
    for (let i = -1; i <= 1; i++) {
      pbox(foot, 0.052, 0.06, 0.10, skinHi, i * 0.066, -0.047, -0.195);
      pbox(foot, 0.044, 0.034, 0.036, skinDark, i * 0.066, -0.052, -0.255);
    }
    return foot;
  };
  rig.footL = buildLeg(legL, kneeL);
  rig.footR = buildLeg(legR, kneeR);

  // Large blocky alligator head.
  pbox(head, 0.38, 0.25, 0.34, skin, 0, 0.20, 0.01);
  pbox(head, 0.34, 0.08, 0.32, skinMid, 0, 0.075, 0.01);
  pbox(head, 0.31, 0.06, 0.30, skinHi, 0, 0.335, 0.02);
  for (const sx of [-1, 1]) {
    pbox(head, 0.075, 0.14, 0.20, skinMid, sx * 0.195, 0.145, -0.04);
    pbox(head, 0.065, 0.07, 0.16, skin, sx * 0.19, 0.23, -0.02);
    // Raised eye towers with big black square eyes.
    pbox(head, 0.135, 0.13, 0.18, skin, sx * 0.135, 0.375, -0.06);
    pbox(head, 0.115, 0.035, 0.16, skinHi, sx * 0.135, 0.45, -0.06);
    pbox(head, 0.09, 0.09, 0.02, eyeBlack, sx * 0.135, 0.375, -0.158);
    pbox(head, 0.025, 0.025, 0.014, eyeWhite, sx * 0.135 - 0.02, 0.398, -0.172);
  }
  // Upper snout and nostrils.
  pbox(head, 0.35, 0.08, 0.24, skinHi, 0, 0.245, -0.26);
  pbox(head, 0.31, 0.075, 0.22, skin, 0, 0.175, -0.27);
  pbox(head, 0.035, 0.025, 0.03, nostril, -0.072, 0.288, -0.355);
  pbox(head, 0.035, 0.025, 0.03, nostril, 0.072, 0.288, -0.355);
  // Dark mouth gap, lower jaw and square teeth.
  pbox(head, 0.335, 0.05, 0.21, mouth, 0, 0.115, -0.27);
  pbox(head, 0.32, 0.075, 0.23, skinMid, 0, 0.07, -0.27);
  pbox(head, 0.28, 0.03, 0.20, skinDark, 0, 0.035, -0.26);
  for (let i = -2; i <= 2; i++) {
    pbox(head, 0.04, 0.04, 0.018, tooth, i * 0.055, 0.125, -0.386);
    if (i < 2) pbox(head, 0.036, 0.03, 0.018, tooth, i * 0.055 + 0.027, 0.098, -0.386);
  }
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) pbox(head, 0.018, 0.036, 0.04, tooth, sx * 0.173, 0.123, -0.345 + k * 0.062);
  }

  rig.weaponBase = {
    rifle: [0.13, 0.31, -0.20], pistol: [0.10, 0.37, -0.39],
    melee: [0.24, 0.34, -0.26], grenade: [0.26, 0.32, -0.26],
  };
  rig.weaponBasePos = { x: 0.13, y: 0.31, z: -0.20 };
  rig.weaponMount.position.set(0.13, 0.31, -0.20);
  return rig;
}

const BUILDERS = {
  guava: buildGuava,
  opthomas: buildOpthomas,
  bojack: buildBojack,
  drallio: buildDrallio,
  penguz: buildPenguz,
  cri: buildCri,
  citizen: buildCitizen,
  pumpman: buildPumpman,
  // jewysol is the aviator cat; Woozy is the blocky alligator.
  jewysol: buildJewysol,
  woozy: buildWoozy,
};

export function createCharacterModel(charId) {
  const builder = BUILDERS[charId] || BUILDERS.guava;
  const rig = builder();
  rig.charId = charId;
  rig.root.userData.characterId = charId;
  applyAimPose(rig, 0);
  return rig;
}

const DOWN = new THREE.Vector3(0, -1, 0);
// Forward grip offset (y, z) from the weapon origin for each long gun.
const RIFLE_FORE = {
  ak47: [-0.02, -0.30], m4a4: [-0.005, -0.32], mp9: [-0.02, -0.30],
  awp: [-0.01, -0.27], ssg08: [-0.01, -0.25], m249: [-0.02, -0.34], nova: [-0.035, -0.30],
};
const _ikDir = new THREE.Vector3();
const _ikPole = new THREE.Vector3();
const _ikElbow = new THREE.Vector3();
const _ikUp = new THREE.Vector3();
const _ikFore = new THREE.Vector3();
const _ikHand = new THREE.Vector3();
const _ikQ = new THREE.Quaternion();
const _ikPoleR = new THREE.Vector3(0.85, -1, 0.3);
const _ikPoleL = new THREE.Vector3(-0.85, -1, 0.3);
const _tR = new THREE.Vector3();
const _tL = new THREE.Vector3();

function armScale(rig) {
  return Math.max(0.7, Math.min(1.05, (rig.armLen || 0.32) / 0.32));
}

// Place the weapon in torso space for the rig's proportions, keeping the
// support hand within arm reach so the weapon sits in the hands.
function applyWeaponBase(rig, weaponId) {
  const id = weaponId || 'ak47';
  rig.weaponId = id;
  const kind = PISTOL_IDS.has(id) ? 'pistol' : id === 'knife' ? 'melee' : GRENADE_IDS.has(id) ? 'grenade' : 'rifle';
  const base = rig.weaponBase[kind];
  if (rig.isPenguin) {
    rig.weaponBasePos = { x: base[0], y: base[1], z: base[2] };
    rig.weaponMount.position.set(base[0], base[1], base[2]);
    return;
  }
  const AS = armScale(rig);
  const x = base[0];
  const y = rig.shoulderY - (0.47 - base[1]) * AS;
  let z = base[2] * AS;
  if (kind === 'rifle') {
    const fore = RIFLE_FORE[id] || RIFLE_FORE.ak47;
    const dx = x - (-rig.shoulderX);
    const dy = y + fore[0] * AS - rig.shoulderY;
    const reach = rig.armReach;
    const maxFwd = Math.sqrt(Math.max(0.04, reach * reach - dx * dx - dy * dy));
    const handZ = z + fore[1] * AS;
    if (-handZ > maxFwd) z += (-handZ - maxFwd);
  }
  rig.weaponBasePos = { x, y, z };
  rig.weaponMount.position.set(x, y, z);
}

// Two-bone IK: puts each hand on its target on the weapon and chooses the
// elbow with a pole hint, giving bent, natural arms instead of fixed sticks.
function solveArmIK(rig, arm, elbow, target, pole, side) {
  if (!rig.armLen) return;
  const L1 = rig.armLen, L2 = rig.forearmLen;
  const S = arm.position;
  _ikDir.subVectors(target, S);
  let d = _ikDir.length();
  if (d < 1e-4) return;
  const maxD = L1 + L2 - 0.006;
  const minD = Math.abs(L1 - L2) + 0.02;
  if (d > maxD) { _ikDir.multiplyScalar(maxD / d); d = maxD; }
  else if (d < minD) { _ikDir.multiplyScalar(minD / d); d = minD; }
  _ikDir.normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  _ikPole.copy(pole).addScaledVector(_ikDir, -pole.dot(_ikDir));
  if (_ikPole.lengthSq() < 1e-6) _ikPole.set(side, -0.3, 0.1);
  _ikPole.normalize();
  _ikElbow.copy(S).addScaledVector(_ikDir, a).addScaledVector(_ikPole, h);
  _ikUp.subVectors(_ikElbow, S).normalize();
  arm.quaternion.setFromUnitVectors(DOWN, _ikUp);
  _ikHand.copy(S).addScaledVector(_ikDir, d);
  _ikFore.subVectors(_ikHand, _ikElbow).normalize();
  _ikQ.setFromUnitVectors(DOWN, _ikFore);
  elbow.quaternion.copy(arm.quaternion).invert().multiply(_ikQ);
}

function updateArmPose(rig, blend = 0) {
  if (rig.isPenguin) return;
  const m = rig.weaponMount.position;
  const id = rig.weaponId || 'ak47';
  const AS = armScale(rig);
  if (PISTOL_IDS.has(id)) {
    // Two-handed pistol grip: right hand on the grip, left hand cups it.
    _tR.set(m.x + 0.004, m.y - 0.060 * AS, m.z + 0.056 * AS);
    _tL.set(m.x - 0.024, m.y - 0.072 * AS, m.z + 0.040 * AS);
    solveArmIK(rig, rig.armR, rig.elbowR, _tR, _ikPoleR, 1);
    solveArmIK(rig, rig.armL, rig.elbowL, _tL, _ikPoleL, -1);
  } else if (id === 'knife') {
    _tR.set(m.x - 0.005, m.y - 0.015, m.z + 0.035);
    solveArmIK(rig, rig.armR, rig.elbowR, _tR, _ikPoleR, 1);
    const sw = Math.sin(rig.phase || 0);
    rig.armL.rotation.set(0.16 - sw * 0.3 * blend, 0, 0.1);
    rig.elbowL.rotation.set(0.28 + Math.max(0, sw) * 0.2 * blend, 0, 0);
  } else if (GRENADE_IDS.has(id)) {
    // Right hand holds the grenade; the free left arm swings with the gait.
    _tR.set(m.x + 0.004, m.y - 0.03, m.z + 0.03);
    solveArmIK(rig, rig.armR, rig.elbowR, _tR, _ikPoleR, 1);
    const sw = Math.sin(rig.phase || 0);
    rig.armL.rotation.set(0.08 - sw * 0.34 * blend, 0, 0.09);
    rig.elbowL.rotation.set(0.32 + Math.max(0, -sw) * 0.24 * blend, 0, 0);
  } else {
    const fore = RIFLE_FORE[id] || RIFLE_FORE.ak47;
    _tR.set(m.x + 0.004, m.y - 0.072 * AS, m.z + 0.050 * AS);
    _tL.set(m.x, m.y + fore[0] * AS, m.z + fore[1] * AS);
    solveArmIK(rig, rig.armR, rig.elbowR, _tR, _ikPoleR, 1);
    solveArmIK(rig, rig.armL, rig.elbowL, _tL, _ikPoleL, -1);
  }
}

function applyAimPose(rig, bob = 0) {
  if (rig.isPenguin) {
    const a = rig.aim;
    rig.armR.rotation.set(a.r[0] + bob, a.r[1], a.r[2]);
    rig.armL.rotation.set(a.l[0] - bob * 0.5, a.l[1], a.l[2]);
    rig.elbowR.rotation.set(a.er, 0, 0);
    rig.elbowL.rotation.set(a.el, 0, 0);
    return;
  }
  applyWeaponBase(rig, rig.weaponId || 'ak47');
  updateArmPose(rig, 0);
}

export function setCharacterWeapon(rig, weaponGroup, weaponId) {
  const mount = rig.weaponMount;
  while (mount.children.length) mount.remove(mount.children[0]);
  applyWeaponBase(rig, weaponId);
  if (!weaponGroup) { updateArmPose(rig, 0); return; }
  weaponGroup.scale.setScalar(weaponId === 'knife' ? 1.0 : GRENADE_IDS.has(weaponId) ? 1.15 : 0.94);
  weaponGroup.rotation.set(0, PISTOL_IDS.has(weaponId) || weaponId === 'knife' || GRENADE_IDS.has(weaponId) ? 0 : 0.06, 0);
  mount.add(weaponGroup);
  updateArmPose(rig, 0);
}

export function updateCharacterRig(rig, dt, speed, pitch = 0) {
  rig.phase = rig.phase || 0;
  rig.moveBlend = rig.moveBlend || 0;
  rig.recoil = Math.max(0, (rig.recoil || 0) - dt * 7);
  const moving = speed > 0.25 ? 1 : 0;
  rig.moveBlend += (moving - rig.moveBlend) * Math.min(1, dt * 8);
  const blend = rig.moveBlend;
  const p = Math.max(-0.7, Math.min(0.7, pitch));
  const a = rig.aim;

  if (rig.isPenguin) {
    const rate = 5.5 + Math.min(7, speed * 0.9);
    if (moving) rig.phase += dt * rate;
    const sw = Math.sin(rig.phase);
    rig.body.position.y = Math.abs(Math.sin(rig.phase)) * 0.028 * blend;
    rig.body.rotation.z = Math.sin(rig.phase) * 0.045 * blend;
    rig.footL.rotation.x = -sw * 0.25 * blend;
    rig.footR.rotation.x = sw * 0.25 * blend;
    const bob = Math.sin(rig.phase * 2) * 0.025 * blend + rig.recoil * 0.4;
    rig.armR.rotation.x = a.r[0] + bob - rig.recoil * 0.35;
    rig.armL.rotation.x = a.l[0] - bob * 0.5 - rig.recoil * 0.2;
    rig.elbowR.rotation.x = a.er;
    rig.elbowL.rotation.x = a.el;
    rig.head.rotation.x = 0;
    rig.head.rotation.z = sw * 0.025 * blend;
    return;
  }

  // CS2-style gait: the stride length and cadence follow the move speed, the
  // knees only bend backwards (during the swing phase), the ankles roll
  // heel-to-toe, the pelvis counter-rotates against the shoulders, and the
  // upper body keeps a steady aim with a light two-beat weapon bob.
  rig.idleT = (rig.idleT || 0) + dt;
  const sf = Math.max(0, Math.min(6, speed));
  const legTotal = rig.legTotal || 0.84;
  const stepLen = (0.62 + sf * 0.14) * (legTotal / 0.84);
  const rate = Math.PI * Math.max(sf, 1.3) / Math.max(0.38, stepLen);
  if (moving) rig.phase += dt * rate;
  const sw = Math.sin(rig.phase);
  const cw = Math.cos(rig.phase);
  const amp = Math.min(0.62, Math.asin(Math.min(0.75, (stepLen * 0.46) / legTotal)));
  const hipBias = 0.04 + Math.min(sf, 5.2) * 0.006;
  const hipL = hipBias + sw * amp * blend;
  const hipR = hipBias - sw * amp * blend;
  rig.legL.rotation.x = hipL;
  rig.legR.rotation.x = hipR;
  rig.legL.rotation.z = -0.035;
  rig.legR.rotation.z = 0.035;
  // Knee flexion is negative (shin swings back). It peaks while the leg moves
  // forward, with a small load flex just after the foot lands.
  const swingL = Math.max(0, cw), swingR = Math.max(0, -cw);
  const loadL = Math.max(0, -sw), loadR = Math.max(0, sw);
  const flexAmp = 0.70 * amp + 0.30;
  const kneeL = -(0.05 * blend + swingL * flexAmp * blend + loadL * 0.15 * amp * blend);
  const kneeR = -(0.05 * blend + swingR * flexAmp * blend + loadR * 0.15 * amp * blend);
  rig.kneeL.rotation.x = kneeL;
  rig.kneeR.rotation.x = kneeR;
  // Ankles keep the sole near level and add a heel strike / toe push-off.
  rig.footL.rotation.x = Math.max(-0.5, Math.min(0.55, -(hipL + kneeL) * 0.82 + (loadL * 0.10 - swingL * 0.14) * blend));
  rig.footR.rotation.x = Math.max(-0.5, Math.min(0.55, -(hipR + kneeR) * 0.82 + (loadR * 0.10 - swingR * 0.14) * blend));
  // Pelvis rises at mid-stance and sways slightly over the planted leg.
  rig.body.position.y = (Math.abs(cw) * 0.032 - 0.02) * blend;
  rig.body.position.x = sw * 0.012 * blend;
  rig.body.rotation.y = -sw * 0.085 * blend;
  rig.body.rotation.z = sw * 0.018 * blend;
  const lean = (0.03 + Math.min(sf, 5.2) * 0.02) * blend;
  const breathe = Math.sin(rig.idleT * 1.6) * 0.012 * (1 - blend);
  rig.torso.rotation.x = p * 0.45 - lean + breathe;
  rig.torso.rotation.y = sw * 0.105 * blend;
  rig.torso.rotation.z = -sw * 0.022 * blend;
  rig.head.rotation.x = p * 0.45 + lean * 0.75 - breathe;
  rig.head.rotation.y = -sw * 0.03 * blend;
  rig.head.rotation.z = sw * 0.015 * blend;
  // Weapon follows the chest with a light bob; the IK hands stay on it.
  const wb = rig.weaponBasePos;
  if (wb) {
    rig.weaponMount.position.set(
      wb.x + sw * 0.009 * blend,
      wb.y - Math.abs(cw) * 0.013 * blend + (rig.recoil || 0) * 0.012 + breathe * 0.4,
      wb.z + (rig.recoil || 0) * 0.03,
    );
  }
  updateArmPose(rig, blend);
}

export function triggerRigRecoil(rig, amount = 0.35) {
  rig.recoil = Math.min(1.4, (rig.recoil || 0) + amount);
}

export function disposeCharacterModel(rig) {
  if (!rig || !rig.root) return;
  rig.root.traverse((o) => {
    if (o.isMesh) {
      // Materials and geometries are intentionally kept small and reused where possible.
      // Geometries are per-instance; materials are cached.
      if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    }
  });
  if (rig.root.parent) rig.root.parent.remove(rig.root);
}
