// Visual effects: bullet decals, sparks, realistic blood splashes and tracers.
// Blood uses instanced 3D droplets (round, stretched along velocity), expanding
// mist sprites and irregular splatter decals instead of square point sprites.

import * as THREE from 'three';

export function makeFlashTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  const grd = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,240,1)');
  grd.addColorStop(0.22, 'rgba(255,220,140,0.95)');
  grd.addColorStop(0.5, 'rgba(255,140,50,0.5)');
  grd.addColorStop(1, 'rgba(255,90,20,0)');
  g.fillStyle = grd;
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 === 0 ? 62 : 21;
    g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
  }
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,240,200,0.85)';
  g.beginPath(); g.arc(64, 64, 13, 0, Math.PI * 2); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHoleTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(5,5,6,0.98)');
  grd.addColorStop(0.35, 'rgba(12,12,14,0.92)');
  grd.addColorStop(0.55, 'rgba(48,44,40,0.55)');
  grd.addColorStop(1, 'rgba(30,28,26,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  // Radial cracks.
  g.strokeStyle = 'rgba(15,14,13,0.65)'; g.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.3;
    g.beginPath(); g.moveTo(32 + Math.cos(a) * 6, 32 + Math.sin(a) * 6); g.lineTo(32 + Math.cos(a) * (15 + (i % 3) * 4), 32 + Math.sin(a) * (15 + (i % 3) * 4)); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSoftDotTexture() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 32;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 15);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMistTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grd.addColorStop(0.7, 'rgba(255,255,255,0.14)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  // Irregular soft blobs so the mist is never a clean circle.
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 8 + Math.random() * 26;
    const r = 14 + Math.random() * 20;
    const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d;
    const bg = g.createRadialGradient(x, y, 1, x, y, r);
    bg.addColorStop(0, 'rgba(255,255,255,0.26)');
    bg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = bg;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSplatterTexture(seed = 1) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const red = (a) => `rgba(${88 + Math.floor(rnd() * 48)},${5 + Math.floor(rnd() * 12)},${7 + Math.floor(rnd() * 9)},${a})`;
  // Irregular main pool built from overlapping ellipses.
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2, d = Math.pow(rnd(), 0.7) * 40;
    const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
    g.fillStyle = red(0.86 + rnd() * 0.14);
    g.beginPath();
    g.ellipse(x, y, 8 + rnd() * 22, 6 + rnd() * 17, rnd() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // Two directional streaks: elongated core, satellite drops, fine speckle.
  for (let k = 0; k < 2; k++) {
    const dir = rnd() * Math.PI * 2;
    const spread = 0.5 + rnd() * 0.5;
    for (let i = 0; i < 16; i++) {
      const t = 28 + rnd() * 74;
      const off = (rnd() - 0.5) * 26 * (0.35 + t / 110);
      const x = 128 + Math.cos(dir) * t - Math.sin(dir) * off;
      const y = 128 + Math.sin(dir) * t + Math.cos(dir) * off;
      g.fillStyle = red(0.6 + rnd() * 35 / 100);
      g.beginPath();
      g.ellipse(x, y, 2 + rnd() * 9, 1.4 + rnd() * 5, dir + (rnd() - 0.5) * 0.4, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 60; i++) {
      const a = dir + (rnd() - 0.5) * 1.9 * spread;
      const d = 34 + Math.pow(rnd(), 0.8) * 88;
      const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
      const rr = 0.7 + Math.pow(rnd(), 2.4) * (d < 70 ? 5.4 : 3.0);
      g.fillStyle = red(0.5 + rnd() * 0.45);
      g.beginPath();
      g.ellipse(x, y, rr * (1.2 + rnd() * 1.6), rr * 0.78, a, 0, Math.PI * 2);
      g.fill();
    }
  }
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2, d = 12 + rnd() * 108;
    g.fillStyle = red(0.35 + rnd() * 0.45);
    g.beginPath();
    g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 0.4 + rnd() * 1.1, 0, Math.PI * 2);
    g.fill();
  }
  // Darker core and a soft wet highlight for depth.
  const core = g.createRadialGradient(128, 128, 2, 128, 128, 78);
  core.addColorStop(0, 'rgba(28,1,3,0.42)');
  core.addColorStop(0.65, 'rgba(28,1,3,0.12)');
  core.addColorStop(1, 'rgba(28,1,3,0)');
  g.fillStyle = core;
  g.beginPath(); g.arc(128, 128, 78, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,120,110,0.10)';
  g.beginPath(); g.ellipse(116, 112, 20, 10, 0.5, 0, Math.PI * 2); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    const holeTex = makeHoleTexture();
    // Bullet decals (ring buffer).
    this.decalCount = 56;
    this.decals = [];
    const decalGeo = new THREE.PlaneGeometry(0.14, 0.14);
    const decalMat = new THREE.MeshBasicMaterial({ map: holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    for (let i = 0; i < this.decalCount; i++) {
      const m = new THREE.Mesh(decalGeo, decalMat);
      m.visible = false; m.frustumCulled = true;
      scene.add(m); this.decals.push(m);
    }
    this.decalIdx = 0;

    // Blood splatter decals (irregular). Three texture variants.
    this.bloodDecalCount = 36;
    this.bloodDecals = [];
    this.bloodDecalGeo = new THREE.PlaneGeometry(1, 1);
    this.bloodDecalMats = [1, 2, 3].map((s) => new THREE.MeshBasicMaterial({
      map: makeSplatterTexture(s), transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, opacity: 0.92,
    }));
    for (let i = 0; i < this.bloodDecalCount; i++) {
      const m = new THREE.Mesh(this.bloodDecalGeo, this.bloodDecalMats[i % 3]);
      m.visible = false; m.frustumCulled = true;
      m.renderOrder = 1;
      scene.add(m); this.bloodDecals.push(m);
    }
    this.bloodDecalIdx = 0;

    // Spark / debris particles.
    this.maxParticles = 160;
    this.pPos = new Float32Array(this.maxParticles * 3);
    this.pCol = new Float32Array(this.maxParticles * 3);
    for (let i = 0; i < this.maxParticles; i++) { this.pPos[i * 3 + 1] = -999; }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    const softDot = makeSoftDotTexture();
    const pMat = new THREE.PointsMaterial({
      size: 0.075, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false,
      blending: THREE.NormalBlending, sizeAttenuation: true, map: softDot, alphaMap: softDot, alphaTest: 0.02,
    });
    this.points = new THREE.Points(pGeo, pMat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.pVel = new Float32Array(this.maxParticles * 3);
    this.pLife = new Float32Array(this.maxParticles);
    this.pIdx = 0;

    // ---- Blood: instanced 3D droplets ----
    this.maxDrops = 180;
    this.drops = [];
    const dropGeo = new THREE.SphereGeometry(1, 7, 5);
    const dropMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.26, metalness: 0.0 });
    this.dropMesh = new THREE.InstancedMesh(dropGeo, dropMat, this.maxDrops);
    this.dropMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dropMesh.frustumCulled = false;
    this.dropMesh.castShadow = false;
    this.dropMesh.receiveShadow = false;
    const colArr = new Float32Array(this.maxDrops * 3);
    for (let i = 0; i < this.maxDrops; i++) {
      this.drops.push({ life: 0, max: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 0.02, rest: false, rot: Math.random() * 6.28 });
      colArr[i * 3] = 0.52; colArr[i * 3 + 1] = 0.018; colArr[i * 3 + 2] = 0.024;
    }
    this.dropMesh.instanceColor = new THREE.InstancedBufferAttribute(colArr, 3);
    this.dropMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.dropMesh);
    this._zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.maxDrops; i++) this.dropMesh.setMatrixAt(i, this._zeroMat);
    this.dropMesh.instanceMatrix.needsUpdate = true;
    this.dropIdx = 0;
    this._dropColor = new THREE.Color();

    // ---- Blood: soft expanding mist puffs ----
    const mistTex = makeMistTexture();
    this.maxMist = 24;
    this.mists = [];
    for (let i = 0; i < this.maxMist; i++) {
      const mat = new THREE.SpriteMaterial({ map: mistTex, color: 0x7d0d10, transparent: true, opacity: 0, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      sp.frustumCulled = false;
      scene.add(sp);
      this.mists.push({ sprite: sp, life: 0, max: 0.5, vel: new THREE.Vector3(), size0: 0.2, size1: 0.8, opacity: 0.6, aspect: 1 });
    }
    this.mistIdx = 0;

    // ---- Grenade blasts: fireball sprites, smoke and a short flash light ----
    this._boomTex = makeFlashTexture();
    this.explosions = [];
    this._smokeTex = mistTex;

    this.tracers = [];
    this._v = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._z = new THREE.Vector3(0, 0, 1);
    this._up = new THREE.Vector3(0, 1, 0);
    this._dir = new THREE.Vector3();
    this._scale = new THREE.Vector3();
    this._mat4 = new THREE.Matrix4();
  }

  spawnImpact(point, normal, kind = 'hard') {
    if (kind === 'blood') { this.spawnBlood(point, normal, 8); return; }
    const m = this.decals[this.decalIdx];
    this.decalIdx = (this.decalIdx + 1) % this.decalCount;
    m.visible = true;
    m.position.copy(point).addScaledVector(normal, 0.012);
    m.lookAt(this._v.copy(point).add(normal));
    m.rotateZ(Math.random() * Math.PI * 2);
    const sc = 0.7 + Math.random() * 0.65;
    m.scale.set(sc, sc, sc);
    const count = kind === 'metal' ? 10 : 6;
    const colors = kind === 'metal' ? [[1, 0.78, 0.35], [1, 0.9, 0.62], [1, 0.55, 0.15]] : [[0.72, 0.67, 0.6], [0.52, 0.49, 0.44], [0.85, 0.8, 0.72]];
    for (let i = 0; i < count; i++) {
      const c = colors[Math.floor(Math.random() * colors.length)];
      this._spawnParticle(
        point.x + normal.x * 0.03, point.y + normal.y * 0.03, point.z + normal.z * 0.03,
        normal.x * (1.2 + Math.random() * 2.2) + (Math.random() - 0.5) * 2.2,
        normal.y * (1.0 + Math.random() * 1.8) + Math.random() * 1.8,
        normal.z * (1.2 + Math.random() * 2.2) + (Math.random() - 0.5) * 2.2,
        c, 0.18 + Math.random() * 0.25, 8,
      );
    }
  }

  // Realistic directional blood burst: stretched high-speed droplets, heavy
  // globs, a fast red spray sheet, slow hanging mist and ground splatter
  // decals where the drops land.
  spawnBlood(point, normal, count = 6) {
    const n = this._dir.set(normal.x, normal.y, normal.z);
    if (n.lengthSq() < 1e-6) n.set(0, 1, 0); else n.normalize();
    const power = Math.min(1.9, 0.85 + count * 0.075);
    // Tangent basis around the spray direction.
    const tx = Math.abs(n.x) < 0.9 ? 1 : 0, ty = 0, tz = Math.abs(n.x) < 0.9 ? 0 : 1;
    let t1x = n.y * tz - n.z * ty, t1y = n.z * tx - n.x * tz, t1z = n.x * ty - n.y * tx;
    const t1l = Math.hypot(t1x, t1y, t1z) || 1; t1x /= t1l; t1y /= t1l; t1z /= t1l;
    const t2x = n.y * t1z - n.z * t1y, t2y = n.z * t1x - n.x * t1z, t2z = n.x * t1y - n.y * t1x;
    // Elongated spray sheets that shoot out with the droplets.
    const sheets = 1 + (Math.random() < 0.55 ? 1 : 0);
    for (let i = 0; i < sheets; i++) {
      this._spawnMist(point, n, power, {
        life: 0.12 + Math.random() * 0.1, size0: 0.16, size1: 0.6 + Math.random() * 0.35,
        opacity: 0.55, aspect: 1.9 + Math.random() * 1.1, speed: 1.4 + Math.random() * 1.8,
      });
    }
    // Soft mist clouds that hang briefly in the air.
    const puffs = Math.max(2, Math.min(6, Math.round(count * 0.55)));
    for (let i = 0; i < puffs; i++) {
      this._spawnMist(point, n, power, {
        life: 0.3 + Math.random() * 0.35, size0: (0.18 + Math.random() * 0.16) * power,
        size1: (0.7 + Math.random() * 0.65) * power, opacity: 0.34, aspect: 1.0,
        speed: 0.35 + Math.random() * 0.75, rise: 0.18 + Math.random() * 0.3,
      });
    }
    // Droplets: many fine fast ones plus a few heavy slow globs.
    const nDrops = Math.max(14, Math.min(54, Math.round(count * 5.6)));
    const heavies = Math.max(1, Math.round(nDrops * 0.12));
    for (let i = 0; i < nDrops; i++) {
      const a = Math.random() * Math.PI * 2;
      const spread = Math.pow(Math.random(), 0.6) * 1.02;
      const sx = Math.cos(a) * spread, sy = Math.sin(a) * spread;
      const heavy = i < heavies;
      const along = heavy ? 0.55 + Math.random() * 0.55 : 1.0 + Math.random() * 1.9;
      let vx = n.x * along + t1x * sx + t2x * sy;
      let vy = n.y * along + t1y * sx + t2y * sy + (heavy ? 0.25 : 0.45) + Math.random() * 0.75;
      let vz = n.z * along + t1z * sx + t2z * sy;
      const sp = (heavy ? 1.3 + Math.random() * 1.7 : 2.2 + Math.random() * 4.6) * power;
      const vl = Math.hypot(vx, vy, vz) || 1;
      vx = (vx / vl) * sp; vy = (vy / vl) * sp; vz = (vz / vl) * sp;
      const jitter = 0.07;
      const r = Math.random();
      const size = heavy ? 0.022 + Math.random() * 0.018 : 0.006 + r * r * 0.02;
      this._spawnDrop(
        point.x + n.x * 0.02 + (Math.random() - 0.5) * jitter,
        point.y + n.y * 0.02 + (Math.random() - 0.5) * jitter,
        point.z + n.z * 0.02 + (Math.random() - 0.5) * jitter,
        vx, vy, vz, size,
        0.1 + Math.random() * 0.16 + (heavy ? 0.06 : 0),
      );
    }
  }

  spawnBloodDecal(point, normal, size = 0.7) {
    const m = this.bloodDecals[this.bloodDecalIdx];
    this.bloodDecalIdx = (this.bloodDecalIdx + 1) % this.bloodDecalCount;
    m.material = this.bloodDecalMats[this.bloodDecalIdx % this.bloodDecalMats.length];
    const n = this._v.set(normal.x, normal.y, normal.z);
    if (n.lengthSq() < 1e-6) n.set(0, 1, 0); else n.normalize();
    m.visible = true;
    m.position.copy(point).addScaledVector(n, 0.02);
    m.lookAt(this._v.copy(m.position).add(n));
    m.rotateZ(Math.random() * Math.PI * 2);
    const s = size * (0.75 + Math.random() * 0.6);
    m.scale.set(s * (0.8 + Math.random() * 0.5), s * (0.8 + Math.random() * 0.5), 1);
  }

  spawnGroundSplat(x, z, size = 0.5) {
    const m = this.bloodDecals[this.bloodDecalIdx];
    this.bloodDecalIdx = (this.bloodDecalIdx + 1) % this.bloodDecalCount;
    m.material = this.bloodDecalMats[(this.bloodDecalIdx + 1) % this.bloodDecalMats.length];
    m.visible = true;
    m.position.set(x, 0.028 + Math.random() * 0.006, z);
    m.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI * 2);
    m.scale.set(size * (0.8 + Math.random() * 0.5), size * (0.8 + Math.random() * 0.5), 1);
  }

  spawnExplosion(point, radius = 8.5) {
    // Bright fireball core + outer shock glow.
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._boomTex, color: 0xfff2c4, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 1 }));
    core.position.copy(point);
    core.scale.setScalar(0.8);
    this.scene.add(core);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._boomTex, color: 0xff8a2a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.9 }));
    glow.position.copy(point);
    glow.scale.setScalar(1.2);
    this.scene.add(glow);
    const light = new THREE.PointLight(0xffb05a, 16, Math.max(8, radius * 2.2), 2);
    light.position.copy(point);
    light.position.y += 0.4;
    this.scene.add(light);
    // White-hot flash pop.
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._boomTex, color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.95 }));
    flash.position.copy(point);
    flash.scale.setScalar(0.5);
    this.scene.add(flash);
    // Rising smoke puffs.
    const smokes = [];
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._smokeTex, color: 0x4a4744, transparent: true, depthWrite: false, opacity: 0.5 }));
      const a = Math.random() * Math.PI * 2, d = Math.random() * radius * 0.22;
      sp.position.set(point.x + Math.cos(a) * d, point.y + 0.2 + Math.random() * 0.5, point.z + Math.sin(a) * d);
      sp.scale.setScalar(0.8 + Math.random() * 0.6);
      this.scene.add(sp);
      smokes.push({ sp, vx: (Math.random() - 0.5) * 1.4, vy: 1.2 + Math.random() * 1.6, vz: (Math.random() - 0.5) * 1.4, delay: 0.04 + i * 0.03 });
    }
    this.explosions.push({ core, glow, flash, light, smokes, life: 0, max: 2.1, radius, smokeLife: 1.6 });
    // Glowing debris and dust particles.
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 9;
      const warm = Math.random() < 0.55;
      const col = warm ? [1, 0.62 + Math.random() * 0.3, 0.2] : [0.42 + Math.random() * 0.2, 0.4, 0.37];
      this._spawnParticle(
        point.x + (Math.random() - 0.5) * 0.5, point.y + 0.15 + Math.random() * 0.4, point.z + (Math.random() - 0.5) * 0.5,
        Math.cos(a) * sp * 0.65, 1.5 + Math.random() * 5.5, Math.sin(a) * sp * 0.65,
        col, 0.35 + Math.random() * 0.55, 9,
      );
    }
  }

  spawnFlashBurst(point) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._boomTex, color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 1 }));
    sp.position.copy(point);
    sp.scale.setScalar(1.4);
    this.scene.add(sp);
    const light = new THREE.PointLight(0xffffff, 14, 26, 2);
    light.position.copy(point);
    this.scene.add(light);
    this.explosions.push({ core: sp, glow: null, flash: null, light, smokes: [], life: 0, max: 0.35, radius: 3, smokeLife: 0 });
  }

  _spawnDrop(x, y, z, vx, vy, vz, size, life) {
    const i = this.dropIdx;
    this.dropIdx = (this.dropIdx + 1) % this.maxDrops;
    const d = this.drops[i];
    d.pos.set(x, y, z); d.vel.set(vx, vy, vz);
    d.size = size; d.life = life; d.max = life; d.rest = false;
    // Subtle crimson variation per droplet.
    const shade = 0.68 + Math.random() * 0.55;
    const c = this._dropColor.setRGB(0.5 * shade, 0.018 * shade, 0.024 * shade);
    this.dropMesh.setColorAt(i, c);
    this.dropMesh.instanceColor.needsUpdate = true;
  }

  _spawnMist(point, normal, power = 1, opts = {}) {
    const m = this.mists[this.mistIdx];
    this.mistIdx = (this.mistIdx + 1) % this.maxMist;
    const speed = opts.speed ?? 0.6;
    const rise = opts.rise ?? (0.25 + Math.random() * 0.3);
    m.sprite.visible = true;
    m.sprite.position.copy(point).addScaledVector(normal, 0.06);
    m.vel.set(
      normal.x * speed + (Math.random() - 0.5) * speed * 0.9,
      normal.y * speed * 0.7 + rise,
      normal.z * speed + (Math.random() - 0.5) * speed * 0.9,
    );
    m.max = opts.life ?? (0.09 + Math.random() * 0.07);
    m.life = m.max;
    m.size0 = opts.size0 ?? (0.14 + Math.random() * 0.12) * power;
    m.size1 = opts.size1 ?? (0.62 + Math.random() * 0.5) * power;
    m.opacity = opts.opacity ?? (0.38 + Math.random() * 0.22);
    m.aspect = opts.aspect ?? 1;
    // Deep crimson mist with slight per-puff color variation.
    const palette = [0x8a0d10, 0x6e080b, 0x9c1214];
    m.sprite.material.color.setHex(palette[Math.floor(Math.random() * palette.length)]);
    m.sprite.material.rotation = Math.random() * 6.28;
    m.sprite.material.opacity = m.opacity;
    m.sprite.scale.set(m.size0 * m.aspect, m.size0, 1);
  }

  _spawnParticle(x, y, z, vx, vy, vz, color, life, grav) {
    const i = this.pIdx;
    this.pIdx = (this.pIdx + 1) % this.maxParticles;
    this.pPos[i * 3] = x; this.pPos[i * 3 + 1] = y; this.pPos[i * 3 + 2] = z;
    this.pVel[i * 3] = vx; this.pVel[i * 3 + 1] = vy; this.pVel[i * 3 + 2] = vz;
    this.pCol[i * 3] = color[0]; this.pCol[i * 3 + 1] = color[1]; this.pCol[i * 3 + 2] = color[2];
    this.pLife[i] = life;
    this._lifeMeta = this._lifeMeta || {};
    this._lifeMeta[i] = grav;
  }

  spawnTracer(from, to, color = 0xffd28a, opacity = 0.75) {
    const geo = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    this.scene.add(line);
    this.tracers.push({ line, life: 0.07, max: 0.07, baseOpacity: opacity });
  }

  update(dt) {
    // Debris / spark particles.
    const meta = this._lifeMeta || {};
    for (let i = 0; i < this.maxParticles; i++) {
      if (this.pLife[i] > 0) {
        this.pLife[i] -= dt;
        if (this.pLife[i] <= 0) {
          this.pPos[i * 3 + 1] = -999;
        } else {
          const g = meta[i] ?? 8;
          this.pVel[i * 3 + 1] -= g * dt;
          this.pPos[i * 3] += this.pVel[i * 3] * dt;
          this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt;
          this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
        }
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;

    // Blood droplets (instanced spheres, stretched along velocity).
    let dropsDirty = false;
    for (let i = 0; i < this.maxDrops; i++) {
      const d = this.drops[i];
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        this.dropMesh.setMatrixAt(i, this._zeroMat);
        dropsDirty = true;
        continue;
      }
      if (!d.rest) {
        d.vel.y -= 9.8 * dt;
        const drag = Math.exp(-0.55 * dt);
        d.vel.x *= drag; d.vel.z *= drag;
        d.pos.addScaledVector(d.vel, dt);
        if (d.pos.y <= 0.018 + d.size * 0.6) {
          d.pos.y = 0.018;
          // The drop bursts into a flat splatter on the ground, then fades.
          if (Math.random() < 0.5) this.spawnGroundSplat(d.pos.x, d.pos.z, 0.14 + d.size * 8.5);
          d.rest = true; d.vel.set(0, 0, 0);
          d.life = Math.min(d.life, 0.2 + Math.random() * 0.12);
          d.max = d.life;
        }
      }
      const age = 1 - d.life / d.max;
      const speed = d.vel.length();
      // Fade by shrinking in the final 25% of life.
      const fade = d.life < d.max * 0.25 ? Math.max(0.05, d.life / (d.max * 0.25)) : 1;
      const stretch = 1 + Math.min(2.4, speed * 0.55);
      const width = d.size * fade * (d.rest ? 1.35 : 1) * Math.min(1, 0.4 + age * 5);
      const thick = d.rest ? d.size * 0.35 * fade : d.size * fade;
      if (speed > 0.05 && !d.rest) {
        this._v.copy(d.vel).multiplyScalar(1 / speed);
        this._q.setFromUnitVectors(this._up, this._v);
        // Sphere is elongated along local Y.
        this._scale.set(width, thick * stretch, width);
      } else {
        // Flatten pool on ground.
        this._q.identity();
        this._scale.set(width * 1.5, thick, width * 1.5);
      }
      this._mat4.compose(d.pos, this._q, this._scale);
      this.dropMesh.setMatrixAt(i, this._mat4);
      dropsDirty = true;
    }
    if (dropsDirty) this.dropMesh.instanceMatrix.needsUpdate = true;

    // Mist puffs.
    for (const m of this.mists) {
      if (m.life <= 0) {
        if (m.sprite.visible) m.sprite.visible = false;
        continue;
      }
      m.life -= dt;
      if (m.life <= 0) { m.sprite.visible = false; continue; }
      const k = 1 - m.life / m.max;
      m.sprite.position.addScaledVector(m.vel, dt);
      const size = m.size0 + (m.size1 - m.size0) * Math.sqrt(k);
      m.sprite.scale.set(size * (m.aspect || 1), size, 1);
      m.sprite.material.opacity = m.opacity * Math.pow(1 - k, 1.4) * Math.min(1, k * 9);
    }

    // Grenade blasts.
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.life += dt;
      const k = Math.min(1, ex.life / ex.max);
      if (ex.core) {
        ex.core.scale.setScalar(0.8 + ex.radius * 0.55 * Math.min(1, k * 4.2));
        ex.core.material.opacity = Math.max(0, 0.95 * (1 - k * 1.6));
      }
      if (ex.glow) {
        ex.glow.scale.setScalar(1.2 + ex.radius * 0.75 * Math.min(1, k * 1.8));
        ex.glow.material.opacity = Math.max(0, 0.85 * (1 - k * 1.3));
      }
      if (ex.flash) {
        ex.flash.scale.setScalar(0.5 + ex.radius * 0.9 * Math.min(1, k * 5));
        ex.flash.material.opacity = Math.max(0, 0.95 * (1 - k * 2.6));
      }
      if (ex.light) ex.light.intensity = Math.max(0, ex.light.intensity - dt * 46 * (ex.radius / 8.5 + 0.4));
      for (const sm of ex.smokes) {
        if (ex.life < sm.delay) { sm.sp.visible = false; continue; }
        sm.sp.visible = true;
        const sk = Math.min(1, (ex.life - sm.delay) / ex.smokeLife);
        sm.sp.position.x += sm.vx * dt;
        sm.sp.position.y += sm.vy * dt;
        sm.sp.position.z += sm.vz * dt;
        sm.vy *= Math.exp(-0.8 * dt);
        sm.sp.scale.setScalar(0.8 + sk * 2.2);
        sm.sp.material.opacity = 0.5 * (1 - sk);
      }
      if (ex.life >= ex.max) {
        for (const obj of [ex.core, ex.glow, ex.flash, ex.light]) {
          if (!obj) continue;
          this.scene.remove(obj);
          obj.material?.dispose?.();
        }
        for (const sm of ex.smokes) { this.scene.remove(sm.sp); sm.sp.material.dispose(); }
        this.explosions.splice(i, 1);
      }
    }

    // Tracers.
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      tr.line.material.opacity = Math.max(0, tr.life / tr.max) * (tr.baseOpacity ?? 0.75);
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        tr.line.material.dispose();
        this.tracers.splice(i, 1);
      }
    }
  }

  clearDynamic() {
    for (const ex of this.explosions) {
      for (const obj of [ex.core, ex.glow, ex.flash, ex.light]) {
        if (!obj) continue;
        this.scene.remove(obj);
        obj.material?.dispose?.();
      }
      for (const sm of ex.smokes) { this.scene.remove(sm.sp); sm.sp.material.dispose(); }
    }
    this.explosions.length = 0;
    for (const m of this.decals) m.visible = false;
    for (const m of this.bloodDecals) m.visible = false;
    for (const m of this.mists) { m.life = 0; m.sprite.visible = false; }
    for (let i = 0; i < this.maxDrops; i++) {
      this.drops[i].life = 0;
      this.dropMesh.setMatrixAt(i, this._zeroMat);
    }
    this.dropMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.maxParticles; i++) { this.pLife[i] = 0; this.pPos[i * 3 + 1] = -999; }
    this.points.geometry.attributes.position.needsUpdate = true;
    for (const tr of this.tracers) {
      this.scene.remove(tr.line); tr.line.geometry.dispose(); tr.line.material.dispose();
    }
    this.tracers.length = 0;
  }

  dispose() {
    this.clearDynamic();
    this.scene.remove(this.points);
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.points.material.map?.dispose?.();
    this.scene.remove(this.dropMesh);
    this.dropMesh.geometry.dispose();
    this.dropMesh.material.dispose();
    for (const m of this.mists) {
      this.scene.remove(m.sprite);
      m.sprite.material.map?.dispose?.();
      m.sprite.material.dispose();
    }
    this.bloodDecalMats.forEach((mat) => { mat.map?.dispose?.(); mat.dispose(); });
    this.bloodDecalGeo.dispose();
    this._boomTex?.dispose?.();
    for (const m of this.decals) this.scene.remove(m);
    for (const m of this.bloodDecals) this.scene.remove(m);
    this.decals[0]?.geometry.dispose();
    this.decals[0]?.material.dispose();
  }
}
