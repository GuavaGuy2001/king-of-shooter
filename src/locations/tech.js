// AI exhibition hall and meme coin exchange locations.

import * as THREE from 'three';
import { makeGroundTexture, natureMat, addBush } from '../world.js';
import { std, canvasTexture, addIndoorShell, addCeilingPanel, addRobot, addGlassPanel, addDesk, glowSign, screenMaterial } from '../mapkit.js';

function signPlane(b, mat, x, y, z, w, h, rotY = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.y = rotY; b.scene.add(m); return m;
}

function addDataTower(b, x, z, h = 6.2, accent = 0x5ad8ff) {
  const body = std(0x161d2a, { roughness: 0.4, metalness: 0.55 });
  const trim = std(0x2a3546, { roughness: 0.35, metalness: 0.65 });
  const glow = std(accent, { emissive: accent, emissiveIntensity: 2.1, roughness: 0.3 });
  b.box(x, 0, z, 2.0, h, 2.0, body, { collide: true, tag: 'tower' });
  b.box(x, 0, z, 2.25, 0.3, 2.25, trim, { collide: false, nav: false, cast: false });
  b.box(x, h, z, 2.25, 0.22, 2.25, trim, { collide: false, nav: false, cast: false });
  for (const [ox, oz, w, d] of [[0, -1.02, 0.07, 0.04], [0, 1.02, 0.07, 0.04], [-1.02, 0, 0.04, 0.07], [1.02, 0, 0.04, 0.07]]) {
    b.box(x + ox, 0.45, z + oz, w, h - 0.9, d, glow, { collide: false, cast: false, receive: false });
  }
  for (let i = 0; i < 5; i++) {
    for (let k = 0; k < 5; k++) {
      b.box(x - 0.6 + k * 0.3, 1.1 + i * 0.95, z - 1.015, 0.13, 0.3, 0.03, i === 2 ? glow : trim, { collide: false, cast: false, receive: false });
      b.box(x - 0.6 + k * 0.3, 1.1 + i * 0.95, z + 1.015, 0.13, 0.3, 0.03, trim, { collide: false, cast: false, receive: false });
    }
  }
}

export function buildAiHall(b, def) {
  const half = b.half;
  b.ground('aihall', 0xffffff, 64);
  b.surface = 'marble';
  const wallMat = std(0x141b27, { roughness: 0.62, metalness: 0.25 });
  addIndoorShell(b, { ceilH: 9, wallMat, ceilMat: std(0x0b1019, { roughness: 0.7, metalness: 0.25 }), wainscot: std(0x1c2637, { roughness: 0.5, metalness: 0.35 }), wainH: 1.15 });
  const cyan = 0x5ad8ff;
  const glowCyan = std(cyan, { emissive: cyan, emissiveIntensity: 2.2, roughness: 0.3 });
  const glowSoft = std(0x2f9bd6, { emissive: 0x2f9bd6, emissiveIntensity: 1.5, roughness: 0.4 });
  const rib = std(0x1c2636, { roughness: 0.5, metalness: 0.4 });
  const inner = half + 0.17;
  // Vertical ribs and horizontal light lines on the four walls.
  for (let x = -half + 4; x < half; x += 6) {
    b.box(x, 0, -inner + 0.08, 0.28, 9, 0.3, rib, { collide: false, cast: false, receive: false });
    b.box(x, 0, inner - 0.08, 0.28, 9, 0.3, rib, { collide: false, cast: false, receive: false });
  }
  for (let z = -half + 4; z < half; z += 6) {
    b.box(-inner + 0.08, 0, z, 0.3, 9, 0.28, rib, { collide: false, cast: false, receive: false });
    b.box(inner - 0.08, 0, z, 0.3, 9, 0.28, rib, { collide: false, cast: false, receive: false });
  }
  for (const y of [1.28, 6.2, 8.35]) {
    b.box(0, y, -inner + 0.02, 94, 0.07, 0.06, y === 1.28 ? glowCyan : glowSoft, { collide: false, cast: false, receive: false });
    b.box(0, y, inner - 0.02, 94, 0.07, 0.06, y === 1.28 ? glowCyan : glowSoft, { collide: false, cast: false, receive: false });
    b.box(-inner + 0.02, y, 0, 0.06, 0.07, 94, y === 1.28 ? glowCyan : glowSoft, { collide: false, cast: false, receive: false });
    b.box(inner - 0.02, y, 0, 0.06, 0.07, 94, y === 1.28 ? glowCyan : glowSoft, { collide: false, cast: false, receive: false });
  }
  // Ceiling light strips.
  for (const x of [-34, -22, -10, 2, 14, 26, 38]) b.box(x, 8.83, 0, 0.14, 0.07, 86, glowSoft, { collide: false, cast: false, receive: false });
  const panels = [[-26, -22], [26, -22], [-26, 22], [26, 22], [0, -30], [-36, 0], [36, 0], [0, 32]];
  for (const [x, z] of panels) addCeilingPanel(b, x, 8.65, z, 4.0, 0.6, 0xcfeaff, { intensity: 2.0 });

  // Central circular stage and AI core.
  const stageMat = std(0x1c2534, { roughness: 0.25, metalness: 0.55 });
  const stage = new THREE.Mesh(new THREE.CylinderGeometry(7.0, 7.0, 0.12, 64), stageMat);
  stage.position.set(0, 0.06, 0); stage.receiveShadow = true; b.scene.add(stage);
  for (const [r, y, col, tube] of [[6.7, 0.08, cyan, 0.055], [3.6, 0.09, 0x7db7ff, 0.045], [6.05, 0.07, 0x2f7fb8, 0.035]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 80), std(col, { emissive: col, emissiveIntensity: 1.7, roughness: 0.35 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = y; b.scene.add(ring);
  }
  b.cylinder(0, 0.12, 0, 1.5, 1.7, 0.72, std(0x222c3c, { roughness: 0.35, metalness: 0.65 }), { collide: false, nav: false, seg: 32 });
  b.cylinder(0, 0.84, 0, 0.9, 1.3, 0.3, std(0x2c394d, { roughness: 0.3, metalness: 0.7 }), { collide: false, nav: false, seg: 32 });
  b.addCollider(0, 0, 3.0, 3.0, 3.4, { tag: 'core' });
  const core = new THREE.Group();
  core.position.y = 2.35;
  b.scene.add(core);
  const coreMat = std(0x2a7fc4, { emissive: 0x2f9fff, emissiveIntensity: 1.6, roughness: 0.12, metalness: 0.45 });
  const ico = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 1), coreMat); core.add(ico);
  const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(0.82, 1), new THREE.MeshBasicMaterial({ color: 0xb6ecff, wireframe: true, transparent: true, opacity: 0.65, toneMapped: false })); core.add(wire);
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.045, 8, 48), glowCyan); core.add(ringA);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.032, 8, 48), std(0xffb35c, { emissive: 0xff9a3c, emissiveIntensity: 1.8 })); core.add(ringB);
  const ringC = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.03, 8, 40), std(0x9f8fff, { emissive: 0x8a7dff, emissiveIntensity: 1.7 }));
  ringC.rotation.x = Math.PI / 2; core.add(ringC);
  b.animators.push((dt, t) => {
    core.rotation.y += dt * 0.35;
    ico.rotation.x += dt * 0.25;
    wire.rotation.y -= dt * 0.42;
    ringA.rotation.x = t * 0.9; ringA.rotation.y = t * 0.55;
    ringB.rotation.y = -t * 0.7; ringB.rotation.z = t * 0.45;
    ringC.rotation.z = t * 0.6;
    core.position.y = 2.35 + Math.sin(t * 1.1) * 0.09;
  });
  b.pointLight(0, 3.2, 0, 0x58c8ff, 52, 28);

  // Robot exhibits (pedestals included).
  addRobot(b, -17, -14, 0x5ad8ff, 0);
  addRobot(b, 17, -14, 0xffa24f, 1);
  addRobot(b, -17, 16, 0x5ad8ff, 2);
  addRobot(b, 17, 16, 0x7dffd0, 0);
  addRobot(b, -35, 3, 0xffa24f, 1);
  addRobot(b, 35, -4, 0x5ad8ff, 2);

  // Data towers.
  addDataTower(b, -33, -31, 6.4, 0x5ad8ff);
  addDataTower(b, 33, -31, 6.4, 0x7d9dff);
  addDataTower(b, -33, 31, 6.4, 0x7d9dff);
  addDataTower(b, 33, 31, 6.4, 0x5ad8ff);
  addDataTower(b, -9.5, -34, 5.4, 0x5ad8ff);
  addDataTower(b, 9.5, 34, 5.4, 0x7dffd0);

  // Glass partitions creating lanes in the mid-hall.
  addGlassPanel(b, -22, 0, 0.16, 14, 3.6, 0);
  addGlassPanel(b, 22, 0, 0.16, 14, 3.6, 0);
  addGlassPanel(b, -29, -27, 14, 0.16, 3.2, 0);
  addGlassPanel(b, 29, -27, 14, 0.16, 3.2, 0);
  addGlassPanel(b, -29, 27, 14, 0.16, 3.2, 0);
  addGlassPanel(b, 29, 27, 14, 0.16, 3.2, 0);

  // Server racks along the side walls.
  const rackMat = std(0x11161f, { roughness: 0.45, metalness: 0.5 });
  const ledG = std(0x49e58f, { emissive: 0x49e58f, emissiveIntensity: 1.8 });
  const ledB = std(0x5ac8ff, { emissive: 0x5ac8ff, emissiveIntensity: 1.8 });
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = -14 + i * 7;
      b.box(sx * 47.2, 0, z, 1.0, 2.5, 2.0, rackMat, { collide: true, tag: 'rack' });
      for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) {
        if ((r + c + i) % 3 === 0) continue;
        b.box(sx * (47.2 - 0.505), 0.35 + r * 0.33, z - 0.7 + c * 0.34, 0.03, 0.055, 0.15, (r + c + i) % 4 === 0 ? ledB : ledG, { collide: false, cast: false, receive: false });
      }
    }
  }

  // Feature screen on the north wall.
  const screenTex = canvasTexture(1024, 400, (g, w, h) => {
    g.fillStyle = '#07101b'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,200,255,0.14)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    // Neural network motif on the right.
    const layers = [[760, [80, 160, 240, 320]], [850, [120, 200, 280]], [935, [150, 250]]];
    g.strokeStyle = 'rgba(90,200,255,0.45)'; g.lineWidth = 2;
    for (let l = 0; l < layers.length - 1; l++) for (const y1 of layers[l][1]) for (const y2 of layers[l + 1][1]) { g.beginPath(); g.moveTo(layers[l][0], y1); g.lineTo(layers[l + 1][0], y2); g.stroke(); }
    for (const [x, ys] of layers) for (const y of ys) { g.fillStyle = '#5ad8ff'; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill(); g.fillStyle = '#07101b'; g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#d9f4ff'; g.font = '700 108px Bahnschrift, "Arial Narrow", Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText('AI EXHIBITION', 56, 155);
    g.fillStyle = '#5ad8ff'; g.font = '600 36px Arial, sans-serif';
    g.fillText('NEURAL SYSTEMS  ·  ROBOTICS  ·  MACHINE VISION', 60, 248);
    g.fillStyle = 'rgba(90,200,255,0.8)'; g.fillRect(60, 292, 590, 3);
    g.fillStyle = 'rgba(217,244,255,0.55)'; g.font = '500 24px Arial, sans-serif';
    g.fillText('HALL 01  —  LIVE DEMONSTRATION', 60, 330);
  });
  signPlane(b, new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }), 0, 5.5, -half + 0.12, 28, 10.9, 0);
  // Screen frame.
  for (const [x, y, w, h] of [[0, 10.98, 28.8, 0.25], [0, 0.02, 28.8, 0.25], [-14.4, 5.5, 0.25, 11.2], [14.4, 5.5, 0.25, 11.2]]) {
    b.box(x, y, -half + 0.16, w, h, 0.16, std(0x273245, { roughness: 0.35, metalness: 0.6 }), { collide: false, cast: false, receive: false });
  }
  // Hanging banners.
  const banner = (text, x, color) => {
    const tex = canvasTexture(256, 512, (g, w, h) => {
      g.fillStyle = '#101a28'; g.fillRect(0, 0, w, h);
      g.strokeStyle = color; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
      g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2);
      g.fillStyle = color; g.font = '700 84px Bahnschrift, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 0, 0); g.restore();
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.8), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(x, 6.2, -29); b.scene.add(m);
    b.box(x, 8.6, -29, 2.8, 0.1, 0.1, rib, { collide: false, cast: false, receive: false });
  };
  banner('NEURAL', -26, '#5ad8ff');
  banner('ROBOTICS', 26, '#ffb35c');
  banner('VISION', 0, '#9f8fff');

  // Extra info kiosks as cover.
  const kiosk = std(0x1a2332, { roughness: 0.35, metalness: 0.55 });
  const kScreen = std(0x5ad8ff, { emissive: 0x5ad8ff, emissiveIntensity: 1.5, roughness: 0.3 });
  for (const [x, z, rot] of [[-8, 10, 0.3], [8, -10, -0.3], [-10, -24, 0.1], [11, 24, -0.1]]) {
    b.rbox(x, 0, z, 2.5, 1.15, 0.5, kiosk, { rotY: rot, collide: true, r: 0.1, tag: 'kiosk' });
    b.box(x, 1.15, z, 2.0, 0.5, 0.08, kScreen, { rotY: rot, collide: false, cast: false, nav: false });
  }

  // Lights.
  b.pointLight(-27, 7.6, -22, 0xbfdfff, 34, 30);
  b.pointLight(27, 7.6, -22, 0xbfdfff, 34, 30);
  b.pointLight(-27, 7.6, 22, 0xb4d8ff, 30, 28);
  b.pointLight(27, 7.6, 22, 0xb4d8ff, 30, 28);

  b.setSpawns([[-7, half - 8], [-3.5, half - 8], [0, half - 7.5], [3.5, half - 8], [7, half - 8]], [[-7, -half + 8], [-3.5, -half + 8], [0, -half + 7.5], [3.5, -half + 8], [7, -half + 8]]);
  b.thumbnail = { pos: new THREE.Vector3(0, 7.2, half - 4), look: new THREE.Vector3(0, 3.0, -16), fov: 76 };
}

// ---------------------------------------------------------------------------
function tickerTexture() {
  const coins = [
    ['DOGE', '0.4218', '+18.4%', true, '#c2a633'], ['SHIB', '0.000031', '+9.7%', true, '#e04a4a'], ['PEPE', '0.0142', '-4.1%', false, '#4fa55a'],
    ['WIF', '2.917', '+26.3%', true, '#b98a62'], ['BONK', '0.000028', '+12.8%', true, '#e6a245'], ['FLOKI', '0.000214', '-2.6%', false, '#d4a44c'],
    ['MOG', '0.0000021', '+31.5%', true, '#b0763f'], ['BRETT', '0.1934', '+7.2%', true, '#3f7fe0'],
  ];
  const tex = canvasTexture(2048, 128, (g, w, h) => {
    g.fillStyle = '#0a0d12'; g.fillRect(0, 0, w, h);
    const cw = w / coins.length;
    coins.forEach(([sym, price, chg, up, col], i) => {
      const x = i * cw;
      g.fillStyle = '#11161e'; g.fillRect(x + 4, 6, cw - 8, h - 12);
      g.fillStyle = col; g.beginPath(); g.arc(x + 34, 36, 16, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#0a0d12'; g.font = '700 19px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sym[0], x + 34, 37);
      g.textAlign = 'left'; g.fillStyle = '#edf2f7'; g.font = '700 31px Bahnschrift, Arial, sans-serif'; g.fillText(sym, x + 60, 36);
      g.fillStyle = up ? '#49e58f' : '#ff6b6b'; g.font = '700 28px Bahnschrift, Arial, sans-serif'; g.fillText(chg, x + 60, 92);
      g.fillStyle = '#aab6c4'; g.font = '500 26px "Courier New", monospace'; g.textAlign = 'right'; g.fillText(price, x + cw - 22, 78);
      // Sparkline.
      g.strokeStyle = up ? '#49e58f' : '#ff6b6b'; g.lineWidth = 3; g.beginPath();
      let y = 40 + Math.random() * 10;
      for (let k = 0; k <= 12; k++) { y = Math.max(18, Math.min(64, y + (Math.random() - (up ? 0.4 : 0.6)) * 10)); const px = x + cw - 180 + k * 13; if (k === 0) g.moveTo(px, y); else g.lineTo(px, y); }
      g.stroke();
    });
    g.fillStyle = '#1b2532'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4);
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, repeat: [1.6, 1] });
  return tex;
}

function chartScreen(kind, seed = 1) {
  return screenMaterial((g, w, h) => {
    g.fillStyle = '#0b131c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,160,190,0.12)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    let s = seed * 7919;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    if (kind === 0) {
      // Candlesticks.
      let y = h * 0.55;
      for (let i = 0; i < 26; i++) {
        const x = 14 + i * 9;
        const up = rnd() > 0.42;
        const move = (rnd() - 0.42) * 14;
        const open = y, close = Math.max(24, Math.min(h - 14, y + move));
        g.strokeStyle = up ? '#49e58f' : '#ff6b6b'; g.fillStyle = up ? '#49e58f' : '#ff6b6b';
        g.lineWidth = 2; g.beginPath(); g.moveTo(x, Math.min(open, close) - 6 - rnd() * 8); g.lineTo(x, Math.max(open, close) + 6 + rnd() * 8); g.stroke();
        g.fillRect(x - 3, Math.min(open, close), 6, Math.max(3, Math.abs(close - open)));
        y = close;
      }
    } else {
      // Line chart.
      g.strokeStyle = kind === 1 ? '#49e58f' : '#ff6b6b'; g.lineWidth = 3; g.beginPath();
      let y = h * 0.65;
      for (let i = 0; i < 44; i++) { y = Math.max(20, Math.min(h - 16, y + (rnd() - (kind === 1 ? 0.42 : 0.6)) * 16)); const x = 8 + i * 5.6; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); }
      g.stroke();
      g.fillStyle = 'rgba(73,229,143,0.12)'; g.lineTo(w - 8, h); g.lineTo(8, h); g.closePath(); g.fill();
    }
    g.fillStyle = kind === 2 ? '#ff6b6b' : '#49e58f'; g.font = '700 15px "Courier New", monospace'; g.textAlign = 'left';
    g.fillText(kind === 0 ? 'DOGE/USD  +18.4%' : kind === 1 ? 'PEPE/USD  +31.2%' : 'SHIB/USD  -4.1%', 8, 16);
  });
}

export function buildExchange(b, def) {
  const half = b.half;
  b.ground('exchange', 0xffffff, 64);
  b.surface = 'carpet';
  const wallMat = std(0x262b35, { roughness: 0.72, metalness: 0.15 });
  addIndoorShell(b, { ceilH: 6.6, wallMat, ceilMat: std(0x14161c, { roughness: 0.8 }), wainscot: std(0x1b1f27, { roughness: 0.65, metalness: 0.2 }), wainH: 1.05 });
  const inner = half + 0.17;
  // Vertical wall paneling.
  const panelMat = std(0x303642, { roughness: 0.55, metalness: 0.25 });
  for (let x = -half + 4; x < half; x += 7) {
    b.box(x, 1.05, inner - 0.03, 0.14, 5.4, 0.12, panelMat, { collide: false, cast: false, receive: false });
    b.box(x, 1.05, -inner + 0.03, 0.14, 5.4, 0.12, panelMat, { collide: false, cast: false, receive: false });
  }
  for (let z = -half + 4; z < half; z += 7) {
    b.box(-inner + 0.03, 1.05, z, 0.12, 5.4, 0.14, panelMat, { collide: false, cast: false, receive: false });
    b.box(inner - 0.03, 1.05, z, 0.12, 5.4, 0.14, panelMat, { collide: false, cast: false, receive: false });
  }
  // Big scrolling ticker board on the north wall.
  const tickerTex = tickerTexture();
  const ticker = new THREE.Mesh(new THREE.PlaneGeometry(84, 5.2), new THREE.MeshBasicMaterial({ map: tickerTex, toneMapped: false }));
  ticker.position.set(0, 3.72, -half + 0.1); b.scene.add(ticker);
  b.animators.push((dt) => { tickerTex.offset.x = (tickerTex.offset.x + dt * 0.02) % 1; });
  for (const [x, y, w, h] of [[0, 6.36, 84.6, 0.2], [0, 1.08, 84.6, 0.2]]) {
    b.box(x, y, -half + 0.18, w, h, 0.2, std(0xc9a24b, { roughness: 0.35, metalness: 0.7 }), { collide: false, cast: false, receive: false });
  }
  // Brand sign on the south wall.
  signPlane(b, glowSign('MEME COIN EXCHANGE', { fg: '#ffd27a', bg: '#10131a', border: '#8f6f2f', size: 88, sub: 'TRADE THE VOLATILITY', intensity: 1.0 }), 0, 5.2, half - 0.14, 26, 4.6, Math.PI);

  // Ceiling panels.
  for (const x of [-28, -14, 0, 14, 28]) for (const z of [-16, 0, 16]) addCeilingPanel(b, x, 6.28, z, 4.6, 0.62, 0xfff0d6, { intensity: 1.9 });

  // Central podium with a spinning holographic coin.
  const podium = std(0x1d212a, { roughness: 0.3, metalness: 0.55 });
  const gold = std(0xd0a447, { roughness: 0.28, metalness: 0.85 });
  const green = 0x3fd68f;
  b.cylinder(0, 0, 0, 2.45, 2.65, 1.02, podium, { collide: false, nav: false, seg: 36 });
  b.cylinder(0, 1.02, 0, 2.55, 2.55, 0.09, std(0x333a46, { roughness: 0.25, metalness: 0.6 }), { collide: false, nav: false, seg: 36 });
  b.cylinder(0, 0.08, 0, 2.68, 2.68, 0.14, gold, { collide: false, nav: false, seg: 36 });
  b.addCollider(0, 0, 4.9, 4.9, 1.4, { tag: 'podium' });
  const coinGroup = new THREE.Group();
  coinGroup.position.set(0, 2.55, 0); b.scene.add(coinGroup);
  const coinTex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#c99d3e'; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#f6dd93'; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 104, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#5c4314'; g.font = '700 132px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Ð', 128, 132);
    g.font = '700 22px Arial'; g.fillText('MEME', 128, 222);
  });
  const coinMat = new THREE.MeshStandardMaterial({ map: coinTex, roughness: 0.25, metalness: 0.8, emissive: 0x4a3408, emissiveIntensity: 0.5 });
  const coinSide = std(0xcaa14a, { roughness: 0.25, metalness: 0.9 });
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.12, 40), [coinSide, coinMat, coinMat]);
  coin.rotation.x = Math.PI / 2; coinGroup.add(coin);
  const hRing = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.04, 8, 48), std(green, { emissive: green, emissiveIntensity: 1.9 }));
  hRing.rotation.x = Math.PI / 2; coinGroup.add(hRing);
  const hRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.025, 8, 44), std(0xffce6b, { emissive: 0xffb43c, emissiveIntensity: 1.7 }));
  coinGroup.add(hRing2);
  b.animators.push((dt, t) => {
    coinGroup.rotation.y += dt * 1.05;
    coinGroup.position.y = 2.55 + Math.sin(t * 1.4) * 0.08;
    hRing.rotation.z = t * 0.8; hRing2.rotation.x = t * 0.7; hRing2.rotation.y = t * 0.5;
  });
  b.pointLight(0, 3.0, 0, 0xffc867, 34, 20);

  // Trading desks.
  const screens = [chartScreen(0, 3), chartScreen(1, 7), chartScreen(2, 11)];
  for (const z of [-11, 11]) {
    for (const x of [-24, -12, 12, 24]) {
      addDesk(b, x, z, z < 0 ? Math.PI : 0, { screens });
    }
  }

  // Glass partitions across the floor at z = ±24, with a wide central opening.
  addGlassPanel(b, -30, 24, 26, 0.2, 3.1, 0, 0xc7a45a);
  addGlassPanel(b, 30, 24, 26, 0.2, 3.1, 0, 0xc7a45a);
  addGlassPanel(b, -30, -24, 26, 0.2, 3.1, 0, 0xc7a45a);
  addGlassPanel(b, 30, -24, 26, 0.2, 3.1, 0, 0xc7a45a);

  // Columns with market displays.
  const colMat = std(0x20242d, { roughness: 0.4, metalness: 0.5 });
  for (const [x, z] of [[-36, 0], [36, 0], [-36, 24], [36, 24], [-36, -24], [36, -24]]) {
    b.box(x, 0, z, 1.25, 6.6, 1.25, colMat, { collide: true, tag: 'column' });
    b.box(x, 0.05, z, 1.4, 0.35, 1.4, gold, { collide: false, nav: false, cast: false });
    b.box(x, 5.5, z, 1.38, 0.14, 1.38, std(green, { emissive: green, emissiveIntensity: 1.6 }), { collide: false, nav: false, cast: false });
  }

  // Server racks along the side walls.
  const rack = std(0x11151c, { roughness: 0.5, metalness: 0.45 });
  const ledG = std(0x49e58f, { emissive: 0x49e58f, emissiveIntensity: 1.8 });
  const ledR = std(0xff6b6b, { emissive: 0xff6b6b, emissiveIntensity: 1.6 });
  for (const sx of [-1, 1]) {
    for (const z of [-36, -33.5, 33, 35.5]) {
      b.box(sx * 46.5, 0, z, 1.0, 2.35, 2.1, rack, { collide: true, tag: 'rack' });
      for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) {
        if ((r * 2 + c + Math.round(z)) % 4 === 0) continue;
        b.box(sx * 45.985, 0.3 + r * 0.32, z - 0.72 + c * 0.35, 0.03, 0.055, 0.16, (r + c) % 3 === 0 ? ledR : ledG, { collide: false, cast: false, receive: false });
      }
    }
  }
  // Potted palms and shrubs for a touch of life near the podium.
  const pot = std(0x2a2d33, { roughness: 0.6 });
  const potRim = std(0x3a3f47, { roughness: 0.5, metalness: 0.3 });
  const soilMat = std(0x3d2f22, { roughness: 1 });
  const frondMat = natureMat('frond', 0xa8c9a0);
  for (const [x, z] of [[-6.2, 6.2], [6.2, 6.2], [-6.2, -6.2], [6.2, -6.2]]) {
    b.cylinder(x, 0, z, 0.34, 0.27, 0.56, pot, { collide: false, nav: false, seg: 16 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 7, 20), potRim);
    rim.rotation.x = Math.PI / 2; rim.position.set(x, 0.56, z); b.scene.add(rim);
    const soil = new THREE.Mesh(new THREE.CircleGeometry(0.31, 16), soilMat);
    soil.rotation.x = -Math.PI / 2; soil.position.set(x, 0.555, z); b.scene.add(soil);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.3;
      const geo = new THREE.PlaneGeometry(0.36, 1.0); geo.translate(0, 0.5, 0);
      const frond = new THREE.Mesh(geo, frondMat);
      frond.position.set(x, 0.56, z); frond.rotation.order = 'YXZ'; frond.rotation.y = a; frond.rotation.x = 0.45 + (k % 2) * 0.25;
      frond.castShadow = true; b.scene.add(frond);
    }
  }
  for (const [x, z] of [[-34, 36], [34, -36], [-34, -36], [34, 36]]) addBush(b, x, z, 1.25, { greens: [0x35602f, 0x467a3b, 0x2c5228] });
  // Hanging market monitors over the outer aisles.
  for (const [x, z, kind, seed] of [[-24, 0, 0, 21], [24, 0, 2, 27], [-12, -4, 1, 31], [12, 4, 0, 35]]) {
    b.box(x, 4.85, z, 0.06, 1.2, 0.06, std(0x1c2027, { roughness: 0.5, metalness: 0.5 }), { collide: false, cast: false, nav: false });
    b.box(x, 3.75, z, 2.7, 1.72, 0.16, std(0x0c0f14, { roughness: 0.4 }), { collide: false, cast: false, nav: false });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 1.46), chartScreen(kind, seed));
    scr.position.set(x, 4.61, z + 0.085); b.scene.add(scr);
    const back = scr.clone(); back.position.z = z - 0.085; back.rotation.y = Math.PI; b.scene.add(back);
  }

  // Lights.
  b.pointLight(0, 5.6, 18, 0xffe6c2, 36, 32);
  b.pointLight(-24, 5.6, -10, 0xffe6c2, 28, 28);
  b.pointLight(24, 5.6, -10, 0xffe6c2, 28, 28);
  b.pointLight(0, 4.8, -32, 0x7df0bf, 24, 26);
  b.pointLight(0, 5.2, 34, 0xffd69a, 22, 24);

  b.setSpawns([[-7, half - 8], [-3.5, half - 8], [0, half - 7.5], [3.5, half - 8], [7, half - 8]], [[-7, -half + 8], [-3.5, -half + 8], [0, -half + 7.5], [3.5, -half + 8], [7, -half + 8]]);
  b.thumbnail = { pos: new THREE.Vector3(0, 5.5, half - 4), look: new THREE.Vector3(0, 2.4, -14), fov: 76 };
}
