// High-difficulty bot AI: target selection, line of sight, A* flanking, strafing,
// burst fire, cover retreats, hearing and spatial weapon audio.

import * as THREE from 'three';
import { WEAPONS, ARMOR_PRICES, RESPAWN_TIME, START_MONEY, MAX_MONEY, BUY_TIME, MAX_HP } from './data.js';
import { segmentBlocked, raycastColliders } from './world.js';
import { setCharacterWeapon, updateCharacterRig, triggerRigRecoil } from './characters.js';
import { createWeaponModel } from './weapons.js';
import { clamp, randRange, randInt, angleDelta, angleDamp, damp } from './utils.js';

const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

function forwardOf(yaw) {
  return new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
}

function falloff(weapon, dist) {
  const t = clamp(1 - dist / (weapon.range * 1.15), 0, 1);
  return Math.max(0.38, weapon.falloff * (0.58 + 0.42 * t));
}

function randomCone(dir, spread) {
  const out = dir.clone();
  const rx = (Math.random() + Math.random() - 1) * spread;
  const ry = (Math.random() + Math.random() - 1) * spread;
  out.x += RIGHT.x * rx + UP.x * ry;
  out.y += UP.y * ry;
  out.z += RIGHT.z * rx + UP.z * ry;
  return out.normalize();
}

export class BotDirector {
  constructor(game) {
    this.game = game;
    this._eye = new THREE.Vector3();
    this._to = new THREE.Vector3();
    this._dir = new THREE.Vector3();
  }

  // ---------- spawning / loadout ----------
  onBotSpawned(bot, initial) {
    this.equipBot(bot, initial);
    bot.alive = true;
    bot.thinkT = 0.05 + Math.random() * 0.2;
    bot.reloading = false;
    bot.nextShot = this.game.now + 0.5 + Math.random() * 0.5;
    bot.burstLeft = 0;
    bot.burstPauseUntil = 0;
    bot.reactionUntil = 0;
    bot.hadVisible = false;
    bot.targetRef = null;
    bot.lastSeenPos = new THREE.Vector3(bot.pos.x, 0, bot.pos.z);
    bot.lastSeenT = -99;
    bot.alertT = 0;
    bot.path = [];
    bot.pathI = 0;
    bot.repathT = 0;
    bot.strafeDir = Math.random() < 0.5 ? -1 : 1;
    bot.strafeUntil = 0;
    bot.retreatUntil = 0;
    bot.retreatPoint = null;
    bot.roamUntil = 0;
    bot.stuckT = 0;
    bot.lastPos = new THREE.Vector3(bot.pos.x, 0, bot.pos.z);
    bot.moveSpeed = 0;
    bot.aimYaw = bot.yaw;
    bot.aimPitch = 0;
    bot.targetVisible = false;
    bot.deadT = 0;
    bot.elite = initial ? 0.92 + Math.random() * 0.08 : bot.elite || 0.95;
    bot.aimErrT = 0;
    bot.aimErrY = 0;
    bot.aimErrP = 0;
    bot.headAim = false;
    bot.blindUntil = 0;
    bot.rig.root.visible = true;
    bot.rig.root.rotation.set(0, bot.yaw, 0);
    bot.rig.root.position.copy(bot.pos);
    if (bot.label) bot.label.visible = true;
  }

  equipBot(bot, initial) {
    const g = this.game;
    const team = bot.team;
    const rifle = team === 'alpha' ? 'ak47' : 'm4a4';
    const pistol = team === 'alpha' ? 'glock' : 'usp';
    bot.pistolId = pistol;
    let money = initial ? START_MONEY : (bot.money ?? START_MONEY);
    // One sniper per team at most.
    let teamHasSniper = false;
    for (const other of g.bots.values()) {
      if (other !== bot && other.alive && other.team === team && (other.weaponId === 'awp' || other.weaponId === 'ssg08')) teamHasSniper = true;
    }
    const roles = ['rifle', 'rifle', 'smg', 'smg', 'shotgun', 'lmg', 'sniper', 'rifle', 'sniper'];
    // Fisher-Yates shuffle.
    for (let i = roles.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [roles[i], roles[j]] = [roles[j], roles[i]]; }
    let primary = null;
    for (const role of roles) {
      if (role === 'sniper' && teamHasSniper) continue;
      let id;
      if (role === 'rifle') id = rifle;
      else if (role === 'smg') id = 'mp9';
      else if (role === 'shotgun') id = 'nova';
      else if (role === 'lmg') id = 'm249';
      else id = Math.random() < 0.55 ? 'ssg08' : 'awp';
      const w = WEAPONS[id];
      if (w.price <= money) { primary = id; money -= w.price; break; }
    }
    bot.primaryId = primary;
    bot.weaponId = primary || pistol;
    // Armor and helmet are not part of the default loadout.
    bot.armor = 0; bot.helmet = false; bot.money = money;
    const w = WEAPONS[bot.weaponId];
    bot.ammo = w.mag;
    bot.reserve = w.reserve;
    bot.sniper = !!w.scope;
    bot.preferredRange = w.scope ? (bot.weaponId === 'awp' ? 30 : 24) : bot.weaponId === 'nova' ? 7 : w.category === 'smg' ? 14 : w.category === 'pistol' ? 15 : bot.weaponId === 'm249' ? 20 : 19;
    // Build third-person weapon model with muzzle flash sprite.
    const model = createWeaponModel(bot.weaponId);
    setCharacterWeapon(bot.rig, model, bot.weaponId);
    if (bot.muzzleSprite) { bot.muzzleSprite.parent?.remove(bot.muzzleSprite); bot.muzzleSprite = null; }
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: g._flashTex, color: 0xffd9a2, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    sprite.position.copy(model.userData.muzzle);
    sprite.scale.setScalar(0.62);
    sprite.visible = false;
    model.add(sprite);
    bot.muzzleSprite = sprite;
    bot.muzzleOffUntil = 0;
  }

  // ---------- main update ----------
  update(dt) {
    const g = this.game;
    const now = g.now;
    for (const bot of g.bots.values()) {
      if (!bot.alive) {
        bot.deadT += dt;
        const fall = Math.min(1, bot.deadT * 3.8);
        bot.rig.root.rotation.x = -fall * Math.PI * 0.47;
        bot.rig.root.position.y = bot.pos.y + 0.12 * fall;
        continue;
      }
      if (bot.muzzleSprite && bot.muzzleSprite.visible && now >= bot.muzzleOffUntil) bot.muzzleSprite.visible = false;
      if (g.matchOver) { updateCharacterRig(bot.rig, dt, 0, 0); continue; }
      if (bot.reloading && now >= bot.reloadEnd) {
        const w = WEAPONS[bot.weaponId];
        const need = w.mag - bot.ammo;
        bot.ammo = w.mag;
        bot.reserve = Math.max(0, bot.reserve - need);
        bot.reloading = false;
      }
      bot.thinkT -= dt;
      if (bot.thinkT <= 0) {
        this.think(bot, now);
        bot.thinkT = 0.13 + Math.random() * 0.11;
      }
      this.act(bot, dt, now);
    }
  }

  eyeOf(entity) {
    const h = entity === this.game.player ? this.game.player.eyeHeight : entity.char.height * 0.88;
    return new THREE.Vector3(entity.pos.x, entity.pos.y + h, entity.pos.z);
  }

  chestOf(entity) {
    const h = entity === this.game.player ? entity.eyeHeight * 0.64 : entity.char.height * 0.66;
    return new THREE.Vector3(entity.pos.x, entity.pos.y + h, entity.pos.z);
  }

  candidatesFor(bot) {
    const g = this.game;
    const list = [];
    if (g.player.alive && g.localTeam !== bot.team) list.push(g.player);
    for (const other of g.bots.values()) {
      if (other.alive && other.team !== bot.team) list.push(other);
    }
    for (const r of g.remotes.values()) {
      if (r.alive && r.team !== bot.team) list.push(r);
    }
    return list;
  }

  think(bot, now) {
    const g = this.game;
    const nav = g.world.nav;
    const eye = this.eyeOf(bot);
    const cands = this.candidatesFor(bot);
    let best = null, bestScore = Infinity, bestDist = Infinity, bestVis = false;
    for (const t of cands) {
      const dx = t.pos.x - bot.pos.x, dz = t.pos.z - bot.pos.z;
      const dist = Math.hypot(dx, dz);
      const targetPt = this.chestOf(t);
      const visible = now >= (bot.blindUntil || 0) && !segmentBlocked(eye, targetPt, g.world.colliders, true);
      let score = dist + (visible ? 0 : 26) + Math.random() * 4;
      if (t === bot.targetRef && visible) score -= 5;
      if (visible && bot.sniper && dist > 26) score -= 6;
      if (score < bestScore) { bestScore = score; best = t; bestVis = visible; bestDist = dist; }
    }
    const hadTarget = bot.targetRef;
    if (best) {
      bot.targetRef = best;
      bot.targetDist = bestDist;
      bot.targetVisible = bestVis;
      bot.lastKnownTargetPos = new THREE.Vector3(best.pos.x, 0, best.pos.z);
      if (bestVis) {
        bot.lastSeenPos.copy(best.pos);
        bot.lastSeenT = now;
        bot.alertT = Math.max(bot.alertT, 5);
        if (!bot.hadVisible || hadTarget !== best) {
          bot.reactionUntil = now + (bot.sniper ? 0.46 : 0.3) + Math.random() * 0.18;
          bot.headAim = Math.random() < (bot.sniper ? 0.38 : 0.1);
          bot.burstLeft = 0;
        }
        bot.hadVisible = true;
      } else {
        bot.hadVisible = false;
      }
    } else {
      bot.targetRef = null; bot.targetVisible = false; bot.hadVisible = false;
    }
    const w = WEAPONS[bot.weaponId];
    const enemyPos = bestVis ? bot.lastSeenPos : (bot.alertT > 0 ? bot.lastSeenPos : null);
    // Retreat when badly hurt.
    if (bot.targetVisible && bestDist < 16 && (bot.weaponId === 'awp' || bot.weaponId === 'ssg08') && bot.retreatUntil < now && Math.random() < 0.35) {
      bot.retreatPoint = this.findRetreat(bot, bot.lastSeenPos);
      bot.retreatUntil = now + 2.0;
    } else if (bot.hp < MAX_HP * 0.34 && bot.retreatUntil < now && best && Math.random() < 0.5) {
      bot.retreatPoint = this.findRetreat(bot, best.pos);
      bot.retreatUntil = now + 2.6;
    }
    const retreating = bot.retreatUntil > now && bot.retreatPoint;
    // Decide navigation destination.
    let dest = null, needPath = now >= bot.repathT || !bot.path || bot.path.length === 0 || bot.pathI >= bot.path.length;
    if (retreating) {
      dest = bot.retreatPoint;
    } else if (bot.targetVisible) {
      const dist = bot.targetDist;
      const pref = w.scope ? (bot.weaponId === 'awp' ? 30 : 24) + 7 : bot.preferredRange + 5;
      if (!bot.sniper && bot.weaponId !== 'nova' && dist > pref) dest = bot.lastSeenPos;
      else if (dist < 4.5) dest = this.findRetreat(bot, bot.lastSeenPos, 5.5);
      // Otherwise hold and strafe.
    } else if (bot.alertT > 0) {
      const d = Math.hypot(bot.lastSeenPos.x - bot.pos.x, bot.lastSeenPos.z - bot.pos.z);
      if (d > 2.4) dest = bot.lastSeenPos;
      else if (now > bot.roamUntil) { dest = null; bot.alertT = 0; }
    } else {
      if (now > bot.roamUntil || needPath) {
        dest = this.pickRoamPoint(bot);
        bot.roamDest = dest;
        bot.roamUntil = now + 3.2 + Math.random() * 3.2;
      } else dest = bot.roamDest;
    }
    if (dest && (needPath || !bot.path.length || bot.pathI >= bot.path.length)) {
      bot.path = nav.findPath(bot.pos.x, bot.pos.z, dest.x, dest.z);
      bot.pathI = 0;
      bot.repathT = now + 1.1 + Math.random() * 0.9;
    } else if (dest && now >= bot.repathT) {
      bot.path = nav.findPath(bot.pos.x, bot.pos.z, dest.x, dest.z);
      bot.pathI = 0;
      bot.repathT = now + 1.1 + Math.random() * 0.9;
    }
    bot.dest = dest;
    if (bot.targetVisible && !retreating) {
      const dist = bot.targetDist;
      const inBand = dist >= bot.preferredRange - 7 && dist <= bot.preferredRange + 8;
      if (inBand && bot.strafeUntil < now) {
        bot.strafeDir = Math.random() < 0.5 ? -1 : 1;
        bot.strafeUntil = now + 0.5 + Math.random() * 0.9;
      }
    }
    if (now > bot.aimErrT) {
      bot.aimErrT = now + 0.35 + Math.random() * 0.5;
      const distScale = 1 + Math.min(2.2, (bot.targetDist || 16) / 26);
      const errBase = (bot.sniper ? 0.009 : (bot.hp < MAX_HP * 0.4 || bot.moveSpeed > 3 ? 0.05 : 0.03)) * distScale;
      bot.aimErrY = (Math.random() - 0.5) * 2 * errBase * (1.15 - bot.elite * 0.3);
      bot.aimErrP = (Math.random() - 0.5) * 2 * errBase * 0.6;
    }
  }

  findRetreat(bot, threatPos, dist = 11) {
    const g = this.game;
    const nav = g.world.nav;
    let best = null, bestScore = -Infinity;
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = dist * (0.6 + Math.random() * 0.7);
      const x = bot.pos.x + Math.cos(a) * r, z = bot.pos.z + Math.sin(a) * r;
      if (!nav.isWalkable(x, z)) continue;
      const dt = Math.hypot(x - threatPos.x, z - threatPos.z);
      const db = Math.hypot(x - bot.pos.x, z - bot.pos.z);
      const score = dt * 1.0 - db * 0.25 + (nav.lineClear(x, z, threatPos.x, threatPos.z) ? -7 : 5);
      if (score > bestScore) { bestScore = score; best = { x, z }; }
    }
    return best || { x: bot.pos.x, z: bot.pos.z };
  }

  pickRoamPoint(bot) {
    const g = this.game;
    const nav = g.world.nav;
    const enemyZ = bot.team === 'alpha' ? -g.world.half * 0.38 : g.world.half * 0.38;
    let best = null, bestScore = -Infinity;
    for (let i = 0; i < 14; i++) {
      const p = nav.randomWalkable();
      const score = -Math.abs(p.z - enemyZ) * 0.7 - Math.abs(p.x) * 0.25 - Math.hypot(p.x - bot.pos.x, p.z - bot.pos.z) * 0.32 + Math.random() * 9;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best || { x: 0, z: 0 };
  }

  // Called by engine when a bot takes damage.
  onBotDamaged(bot, attacker) {
    const now = this.game.now;
    if (!bot.alive) return;
    bot.alertT = 6;
    if (attacker && attacker.pos) {
      bot.lastSeenPos.set(attacker.pos.x + randRange(-1.5, 1.5), 0, attacker.pos.z + randRange(-1.5, 1.5));
      bot.lastSeenT = now;
      if (!bot.targetVisible) {
        bot.targetRef = attacker;
        bot.hadVisible = false;
        bot.repathT = 0;
        bot.reactionUntil = now + 0.2;
      }
    }
  }

  alertBySound(pos, radius, sourceTeam) {
    const now = this.game.now;
    for (const bot of this.game.bots.values()) {
      if (!bot.alive || bot.team === sourceTeam) continue;
      const d = Math.hypot(bot.pos.x - pos.x, bot.pos.z - pos.z);
      if (d < radius) {
        bot.alertT = Math.max(bot.alertT, 4.5);
        bot.lastSeenPos.set(pos.x + randRange(-2.2, 2.2), 0, pos.z + randRange(-2.2, 2.2));
        bot.lastSeenT = now;
        if (!bot.targetVisible) { bot.repathT = 0; bot.path = []; }
      }
    }
  }

  // ---------- acting (movement + aiming + firing) ----------
  act(bot, dt, now) {
    const g = this.game;
    const w = WEAPONS[bot.weaponId];
    const enemy = bot.targetRef;
    let moved = 0;
    let wantYaw = bot.aimYaw;
    const speedWalk = bot.sniper ? 3.3 : 4.15;
    const retreating = bot.retreatUntil > now && bot.retreatPoint;
    const canStrafe = !retreating && bot.targetVisible && bot.hadVisible;

    // Follow path when we need to reposition.
    let moveX = 0, moveZ = 0, moveSpeed = 0;
    const shouldAdvance = retreating || (bot.dest && (!bot.targetVisible || (bot.targetDist > bot.preferredRange + (bot.sniper ? 8 : 4)) || (bot.weaponId === 'nova' && bot.targetDist > 8)));
    if (shouldAdvance && bot.path && bot.pathI < bot.path.length) {
      // Skip close waypoints.
      while (bot.pathI < bot.path.length) {
        const wp = bot.path[bot.pathI];
        if (Math.hypot(wp.x - bot.pos.x, wp.z - bot.pos.z) < 1.15) bot.pathI++; else break;
      }
      if (bot.pathI < bot.path.length) {
        const wp = bot.path[bot.pathI];
        const dx = wp.x - bot.pos.x, dz = wp.z - bot.pos.z;
        const len = Math.hypot(dx, dz) || 1;
        moveX = dx / len; moveZ = dz / len;
        moveSpeed = retreating ? 3.8 : bot.sniper ? 3.4 : 4.1;
        if (!bot.targetVisible) wantYaw = Math.atan2(-moveX, -moveZ);
      }
    }
    // Combat strafe when holding a firing position.
    if (canStrafe && moveSpeed === 0) {
      const toEnemyX = bot.lastSeenPos.x - bot.pos.x, toEnemyZ = bot.lastSeenPos.z - bot.pos.z;
      const len = Math.hypot(toEnemyX, toEnemyZ) || 1;
      const rx = -toEnemyZ / len, rz = toEnemyX / len;
      const sx = rx * bot.strafeDir, sz = rz * bot.strafeDir;
      const probeX = bot.pos.x + sx * 1.4, probeZ = bot.pos.z + sz * 1.4;
      if (g.world.nav.isWalkable(probeX, probeZ) && g.canStandAt(probeX, probeZ, 0.36)) {
        moveX = sx; moveZ = sz; moveSpeed = bot.sniper ? 1.3 : 2.5;
      } else {
        bot.strafeDir *= -1;
        bot.strafeUntil = now + 0.4;
      }
      // Snipers hold still just before firing.
      if (bot.sniper && now >= bot.reactionUntil - 0.25) { moveX = 0; moveZ = 0; moveSpeed = 0; }
    }
    if (moveSpeed > 0) {
      const dx = moveX * moveSpeed * dt, dz = moveZ * moveSpeed * dt;
      const res = g.moveCircle(bot.pos, 0.38, dx, dz);
      moved = Math.hypot(res.movedX, res.movedZ);
      bot.moveSpeed = damp(bot.moveSpeed, moved / Math.max(dt, 0.0001), 10, dt);
    } else {
      bot.moveSpeed = damp(bot.moveSpeed, 0, 10, dt);
    }
    // Stuck detection.
    if (now > bot.stuckT) {
      const movedDist = Math.hypot(bot.pos.x - bot.lastPos.x, bot.pos.z - bot.lastPos.z);
      if (moveSpeed > 0.5 && movedDist < 0.12) { bot.path = []; bot.repathT = 0; bot.strafeDir *= -1; }
      bot.lastPos.set(bot.pos.x, 0, bot.pos.z);
      bot.stuckT = now + 0.65;
    }

    // Aiming.
    const eye = this.eyeOf(bot);
    let firing = false;
    if (enemy && (bot.targetVisible || bot.alertT > 0)) {
      const visible = bot.targetVisible;
      const tPos = visible ? enemy.pos : bot.lastSeenPos;
      const targetH = visible
        ? (enemy === g.player
          ? (bot.headAim ? g.player.eyeHeight - 0.1 : g.player.eyeHeight - 0.42)
          : enemy.char.height * (bot.headAim ? 0.9 : 0.62))
        : 1.2;
      const tx = tPos.x, ty = (visible ? enemy.pos.y : 0) + targetH, tz = tPos.z;
      const dx = tx - eye.x, dy = ty - eye.y, dz = tz - eye.z;
      const hDist = Math.hypot(dx, dz) || 0.001;
      const desiredYaw = Math.atan2(-dx, -dz);
      const desiredPitch = Math.atan2(dy, hDist);
      bot.aimYaw = angleDamp(bot.aimYaw, desiredYaw + (visible ? bot.aimErrY : 0), visible ? 10.5 : 5, dt);
      bot.aimPitch = damp(bot.aimPitch, desiredPitch + (visible ? bot.aimErrP : 0), 9, dt);
      const yawOff = Math.abs(angleDelta(bot.aimYaw, desiredYaw));
      const pitchOff = Math.abs(bot.aimPitch - desiredPitch);
      if (visible && now >= (bot.blindUntil || 0) && now >= bot.reactionUntil && !bot.reloading && now >= bot.nextShot && now >= bot.burstPauseUntil && yawOff < 0.22 && pitchOff < 0.2) {
        firing = true;
        this.fire(bot, enemy, now);
      }
      if (!visible) wantYaw = bot.aimYaw;
      else wantYaw = bot.aimYaw;
    } else {
      bot.aimPitch = damp(bot.aimPitch, 0, 5, dt);
    }
    bot.rig.root.rotation.y = wantYaw;
    bot.yaw = wantYaw;
    updateCharacterRig(bot.rig, dt, bot.moveSpeed, bot.aimPitch);
    bot.rig.root.position.set(bot.pos.x, bot.pos.y, bot.pos.z);
    // Timers.
    if (bot.alertT > 0) bot.alertT -= dt;
    if (bot.retreatUntil > 0 && bot.retreatUntil <= now) { bot.retreatPoint = null; bot.repathT = 0; }
    if (firing) bot.lastShotT = now;
  }

  startReload(bot, now) {
    const w = WEAPONS[bot.weaponId];
    if (w.melee || bot.reloading) return;
    if (bot.ammo >= w.mag) return;
    bot.reloading = true;
    bot.reloadEnd = now + w.reloadTime;
    const g = this.game;
    const dist = Math.hypot(bot.pos.x - g.player.pos.x, bot.pos.z - g.player.pos.z);
    const pan = g.sectorPan(bot.pos);
    const vol = clamp(1 - dist / 42, 0, 1);
    if (vol > 0.03) {
      const T = w.reloadTime;
      if (w.shellReload) {
        for (let i = 0; i < 4; i++) g.audio.playReloadStep('shell', { delay: 0.3 + i * (T - 0.9) / 4, gain: vol, pan });
        g.audio.playReloadStep('pump', { delay: T - 0.35, gain: vol, pan });
      } else {
        g.audio.playReloadStep('magOut', { delay: T * 0.16, gain: vol, pan });
        g.audio.playReloadStep('magIn', { delay: T * 0.62, gain: vol, pan });
        g.audio.playReloadStep('bolt', { delay: T * 0.86, gain: vol * 0.8, pan });
      }
    }
  }

  fire(bot, enemy, now) {
    const g = this.game;
    const w = WEAPONS[bot.weaponId];
    if (bot.ammo <= 0) { this.startReload(bot, now); return; }
    bot.ammo--;
    const rpmDelay = 60 / w.rpm;
    if (w.bolt) {
      bot.nextShot = now + Math.max(rpmDelay, bot.weaponId === 'awp' ? 1.5 : 1.2);
      bot.burstPauseUntil = now + 0.1;
      bot.burstLeft = 0;
    } else if (w.pumpTime) {
      bot.nextShot = now + Math.max(rpmDelay, w.pumpTime);
      bot.burstPauseUntil = now + 0.1;
      bot.burstLeft = 0;
    } else {
      bot.nextShot = now + rpmDelay + (w.auto ? 0.015 : 0.06);
      if (w.auto) {
        if (bot.burstLeft <= 0) bot.burstLeft = randInt(3, w.id === 'm249' ? 10 : 6);
        bot.burstLeft--;
        if (bot.burstLeft <= 0) bot.burstPauseUntil = now + randRange(0.3, 0.65);
      } else {
        if (bot.burstLeft <= 0) bot.burstLeft = 2;
        bot.burstLeft--;
        if (bot.burstLeft <= 0) bot.burstPauseUntil = now + randRange(0.16, 0.34);
      }
    }
    const eye = this.eyeOf(bot);
    const muzzle = forwardOf(bot.aimYaw).multiplyScalar(0.55).add(eye);
    muzzle.y -= 0.12;
    let endPoint = null;
    let hitSomething = false;

    if (enemy === g.player) {
      const pDist = Math.hypot(g.player.pos.x - bot.pos.x, g.player.pos.z - bot.pos.z);
      const baseSpread = bot.sniper ? 0.008 : w.category === 'smg' ? 0.034 : w.category === 'pistol' ? 0.028 : 0.028;
      // Accuracy drops faster with distance, so long-range shots usually miss.
      const spread = baseSpread * (1.1 - bot.elite * 0.3) + clamp(bot.moveSpeed * 0.006, 0, 0.035) + clamp((pDist - 10) / 55, 0, 0.11);
      const aimY = g.player.pos.y + (bot.headAim ? g.player.eyeHeight - 0.08 : g.player.eyeHeight - 0.42);
      const baseDir = new THREE.Vector3(g.player.pos.x - eye.x, aimY - eye.y, g.player.pos.z - eye.z).normalize();
      const dir = randomCone(baseDir, spread);
      const maxD = Math.max(w.range * 1.6, 40);
      const worldHit = raycastColliders(eye, dir, g.world.colliders, maxD, true);
      const pRes = g.playerHitTest(eye, dir, worldHit ? worldHit.dist : maxD);
      if (pRes.hit) {
        const dist = pRes.dist;
        const raw = w.damage * falloff(w, dist) * (w.pellets ? 2.4 : 1);
        hitSomething = true;
        endPoint = eye.clone().addScaledVector(dir, dist);
        g.effects.spawnBlood(endPoint, dir.clone().negate(), 5);
        g.damagePlayer(raw, {
          weaponId: bot.weaponId, headshot: pRes.head && w.pellets !== 8, attackerName: bot.name, attackerChar: bot.char.id,
          attackerTeam: bot.team, attackerId: bot.id, isBot: true, point: endPoint, dir,
        });
      } else {
        const d = worldHit ? worldHit.dist : Math.min(w.range, 45);
        endPoint = eye.clone().addScaledVector(dir, d);
        if (worldHit) g.effects.spawnImpact(endPoint, worldHit.normal, 'hard');
      }
    } else if (enemy && enemy.isRemote) {
      // Bot vs a remote human player: roll the hit here and send the damage there.
      const dist = bot.targetDist || 20;
      const targetAlive = enemy.alive;
      const hitChance = targetAlive ? clamp(0.24 - (dist / w.range) * 0.21, 0.03, 0.24) * (bot.retreatUntil > now ? 0.82 : 1) : 0;
      const spread = 0.025;
      const aimPt = this.chestOf(enemy);
      const baseDir = new THREE.Vector3(aimPt.x - eye.x, aimPt.y - eye.y, aimPt.z - eye.z).normalize();
      const dir = randomCone(baseDir, spread);
      if (targetAlive && Math.random() < hitChance) {
        hitSomething = true;
        const headshot = Math.random() < 0.1;
        const raw = w.damage * falloff(w, dist) * (w.pellets ? 2.4 : 1);
        endPoint = new THREE.Vector3(aimPt.x, enemy.pos.y + enemy.char.height * (headshot ? 0.9 : 0.62), aimPt.z);
        g.effects.spawnBlood(endPoint, dir.clone().negate(), 4);
        if (g.channel?.sendHit) {
          g.channel.sendHit({
            to: enemy.cid, isBot: true, fromChar: bot.char.id, fromName: bot.name, fromTeam: bot.team,
            weaponId: bot.weaponId, dmg: raw, headshot, dist,
          });
        }
      } else {
        const d = Math.min(dist + 2.2, 55);
        endPoint = eye.clone().addScaledVector(dir, d);
        const wh = raycastColliders(eye, dir, g.world.colliders, d + 12, true);
        if (wh) { endPoint = eye.clone().addScaledVector(dir, wh.dist); g.effects.spawnImpact(endPoint, wh.normal, 'hard'); }
      }
    } else {
      // Bot vs bot: resolve with a skill-based hit roll, including per-shot accuracy.
      const dist = bot.targetDist || 20;
      const targetAlive = enemy && enemy.alive;
      const hitChance = targetAlive ? clamp(0.24 - (dist / w.range) * 0.21, 0.03, 0.24) * (bot.retreatUntil > now ? 0.82 : 1) : 0;
      const spread = 0.025;
      const aimPt = this.chestOf(enemy || bot);
      const baseDir = new THREE.Vector3(aimPt.x - eye.x, aimPt.y - eye.y, aimPt.z - eye.z).normalize();
      const dir = randomCone(baseDir, spread);
      if (enemy && Math.random() < hitChance) {
        hitSomething = true;
        const headshot = Math.random() < 0.1;
        const raw = w.damage * falloff(w, dist) * (w.pellets ? 2.4 : 1);
        endPoint = new THREE.Vector3(aimPt.x, enemy.pos.y + enemy.char.height * (headshot ? 0.9 : 0.62), aimPt.z);
        g.effects.spawnBlood(endPoint, dir.clone().negate(), 4);
        g.damageBot(enemy, raw, w, { headshot, attacker: bot, attackerName: bot.name, attackerChar: bot.char.id, attackerTeam: bot.team, attackerId: bot.id });
      } else {
        const d = Math.min(dist + 2.2, 55);
        endPoint = eye.clone().addScaledVector(dir, d);
        // Hitscan the miss against the world so tracers stop on walls.
        const wh = raycastColliders(eye, dir, g.world.colliders, d + 12, true);
        if (wh) { endPoint = eye.clone().addScaledVector(dir, wh.dist); g.effects.spawnImpact(endPoint, wh.normal, 'hard'); }
      }
    }
    g.effects.spawnTracer(muzzle, endPoint || muzzle.clone().addScaledVector(forwardOf(bot.aimYaw), 20), 0xffd08a, 0.62);
    // Muzzle flash and recoil.
    if (bot.muzzleSprite) { bot.muzzleSprite.visible = true; bot.muzzleOffUntil = now + 0.055; bot.muzzleSprite.material.rotation = Math.random() * 6; }
    triggerRigRecoil(bot.rig, w.bolt ? 0.8 : 0.34);
    const listenerDist = Math.hypot(bot.pos.x - g.player.pos.x, bot.pos.z - g.player.pos.z);
    g.audio.playGunshot(w.sound, { local: false, distance: listenerDist, pan: g.sectorPan(bot.pos) });
    g.alertBotsFromSound(bot.pos, bot.team, 25);
    if (bot.ammo <= 0) this.startReload(bot, now);
  }
}
