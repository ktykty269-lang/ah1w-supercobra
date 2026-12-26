// Entities, Combat Physics, Homing SAM + Flare Countermeasure, Bosses & Pixel VFX (COBRA-44)
import { PALETTE_HEX, C } from './palette.js';
import { GAME_W, GAME_H, GROUND_Y } from './stages.js';

export function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

export class ParticlePool {
  constructor() {
    this.particles = [];
    this.fireballs = [];
    this.shells = [];
    this.floaters = [];
  }

  clear() {
    this.particles.length = 0;
    this.fireballs.length = 0;
    this.shells.length = 0;
    this.floaters.length = 0;
  }

  spawnExplosion(x, y, scale = 1.0) {
    // Stepped pixel fireball core cluster (Metal Slug style!)
    const lobes = Math.max(3, Math.round(4 * scale));
    for (let i = 0; i < lobes; i++) {
      const ang = (Math.PI * 2 * i) / lobes + Math.random() * 0.6;
      const dist = i === 0 ? 0 : (4 + Math.random() * 7) * scale;
      const maxLife = 0.24 + Math.random() * 0.16 * Math.sqrt(scale);
      this.fireballs.push({
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist,
        vy: -10 - Math.random() * 14,
        r: Math.round((8 + Math.random() * 6) * Math.sqrt(scale)),
        life: maxLife,
        maxLife,
      });
    }
    const count = Math.round(14 * scale);
    // Fireball stepped-ramp pixel blocks (WHITE -> FIRE_YELLOW -> FIRE_GOLD -> FIRE_ORANGE -> FIRE_DARK -> STEEL_DARK)
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = (28 + Math.random() * 115) * Math.sqrt(scale);
      const maxLife = 0.28 + Math.random() * 0.34 * Math.sqrt(scale);
      this.particles.push({
        kind: 'fire',
        x: x + (Math.random() - 0.5) * 8 * scale,
        y: y + (Math.random() - 0.5) * 8 * scale,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 15,
        drag: 0.92,
        grav: 24,
        size: Math.random() > 0.45 ? Math.round(3 * Math.min(1.6, scale)) : 2,
        life: maxLife,
        maxLife,
      });
    }
    // Dark billowing smoke chunks
    const smokeCount = Math.round(6 * scale);
    for (let i = 0; i < smokeCount; i++) {
      const maxLife = 0.45 + Math.random() * 0.45;
      this.particles.push({
        kind: 'smoke',
        x: x + (Math.random() - 0.5) * 14 * scale,
        y: y + (Math.random() - 0.5) * 10 * scale,
        vx: -25 + (Math.random() - 0.5) * 40,
        vy: -18 - Math.random() * 32,
        drag: 0.95,
        grav: -8,
        size: Math.random() > 0.5 ? 4 : 3,
        life: maxLife,
        maxLife,
      });
    }
  }

  spawnSpark(x, y, armored = false) {
    const n = armored ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const ang = Math.PI + (Math.random() - 0.5) * 2.0;
      const spd = 60 + Math.random() * 110;
      const maxLife = 0.14 + Math.random() * 0.12;
      this.particles.push({
        kind: armored ? 'armor_spark' : 'spark',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        drag: 0.90,
        grav: 180,
        size: 2,
        life: maxLife,
        maxLife,
      });
    }
  }

  spawnSmokePuff(x, y, vx = -40, vy = -8, bright = false) {
    const maxLife = 0.28 + Math.random() * 0.18;
    this.particles.push({
      kind: bright ? 'flare_smoke' : 'smoke',
      x,
      y,
      vx: vx + (Math.random() - 0.5) * 14,
      vy: vy + (Math.random() - 0.5) * 12,
      drag: 0.94,
      grav: -6,
      size: 2,
      life: maxLife,
      maxLife,
    });
  }

  spawnShellCasing(x, y, baseVx = 0) {
    this.shells.push({
      x,
      y,
      vx: baseVx - 35 - Math.random() * 35,
      vy: -25 - Math.random() * 30,
      life: 1.25,
      spin: Math.floor(Math.random() * 4),
    });
  }

  spawnFloater(x, y, text, colorIdx = C.FIRE_YELLOW) {
    this.floaters.push({ x, y, text, colorIdx, life: 0.95 });
  }

  update(dt, scrollSpeed) {
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      fb.life -= dt;
      if (fb.life <= 0) {
        this.fireballs.splice(i, 1);
        continue;
      }
      fb.x -= scrollSpeed * 0.22 * dt;
      fb.y += fb.vy * dt;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.grav * dt;
      p.x += (p.vx - scrollSpeed * 0.25) * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      s.vy += 320 * dt;
      s.x += (s.vx - scrollSpeed * 0.45) * dt;
      s.y += s.vy * dt;
      if (s.y >= GROUND_Y + 4) {
        s.y = GROUND_Y + 4;
        s.vy = -s.vy * 0.35;
        s.vx *= 0.6;
      }
      if (s.life <= 0 || s.x < -10) {
        this.shells.splice(i, 1);
      }
    }

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      f.y -= 18 * dt;
      if (f.life <= 0) this.floaters.splice(i, 1);
    }
  }

  draw(ctx) {
    // Draw stepped pixel fireball clusters (zero anti-aliasing, pure COBRA-44 stepped discs!)
    for (let i = 0; i < this.fireballs.length; i++) {
      const fb = this.fireballs[i];
      const t = 1 - fb.life / fb.maxLife;
      const cx = Math.round(fb.x);
      const cy = Math.round(fb.y);
      const rOuter = Math.max(2, Math.round(fb.r * (0.65 + t * 0.55) * (t > 0.7 ? (1 - t) * 3.2 : 1)));
      const outerCol = t < 0.25 ? C.FIRE_GOLD : (t < 0.55 ? C.FIRE_ORANGE : (t < 0.8 ? C.FIRE_DARK : C.STEEL_DARK));
      const innerCol = t < 0.22 ? C.WHITE : (t < 0.50 ? C.FIRE_YELLOW : (t < 0.78 ? C.FIRE_GOLD : C.FIRE_MID));
      // Outer stepped pixel disc
      ctx.fillStyle = PALETTE_HEX[outerCol];
      for (let dy = -rOuter; dy <= rOuter; dy++) {
        const dxM = Math.floor(Math.sqrt(Math.max(0, rOuter * rOuter - dy * dy)));
        ctx.fillRect(cx - dxM, cy + dy, dxM * 2 + 1, 1);
      }
      // Hot inner core shifted top-left (Principle 4 consistent lighting!)
      const rIn = Math.max(1, Math.floor(rOuter * 0.58));
      ctx.fillStyle = PALETTE_HEX[innerCol];
      for (let dy = -rIn; dy <= rIn; dy++) {
        const dxM = Math.floor(Math.sqrt(Math.max(0, rIn * rIn - dy * dy)));
        ctx.fillRect(cx - 1 - dxM, cy - 1 + dy, dxM * 2 + 1, 1);
      }
    }

    // Draw ejected 20mm brass casings
    for (let i = 0; i < this.shells.length; i++) {
      const s = this.shells[i];
      ctx.fillStyle = PALETTE_HEX[(Math.floor(s.life * 20) & 1) ? C.FIRE_GOLD : C.FIRE_MID];
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 2, 1);
    }

    // Draw stepped palette particles (Principle 6: pixel squares stepping down palette ramp)
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const t = 1 - p.life / p.maxLife; // 0 -> 1
      let col = C.WHITE;
      if (p.kind === 'fire') {
        if (t < 0.14) col = C.WHITE;
        else if (t < 0.30) col = C.FIRE_YELLOW;
        else if (t < 0.50) col = C.FIRE_GOLD;
        else if (t < 0.70) col = C.FIRE_ORANGE;
        else if (t < 0.86) col = C.FIRE_DARK;
        else col = C.STEEL_DARK;
      } else if (p.kind === 'smoke') {
        col = t < 0.35 ? C.STEEL_GRAY : (t < 0.72 ? C.STEEL_MID : C.STEEL_DARK);
      } else if (p.kind === 'flare_smoke') {
        col = t < 0.3 ? C.IVORY : (t < 0.65 ? C.STEEL_SHINE : C.STEEL_GRAY);
      } else if (p.kind === 'armor_spark') {
        col = t < 0.45 ? C.CANOPY : C.STEEL_SHINE;
      } else {
        col = t < 0.4 ? C.WHITE : C.FIRE_GOLD;
      }
      const sz = Math.max(1, Math.round(p.size * (t > 0.78 ? 0.6 : 1)));
      ctx.fillStyle = PALETTE_HEX[col];
      ctx.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
    }
  }
}

export class PlayerCobra {
  constructor(scene) {
    this.scene = scene;
    this.x = 132;
    this.y = 148;
    this.vx = 0;
    this.vy = 0;
    this.pitch = 0; // -1 (braking nose-up) .. +1 (accelerating nose-down)
    this.recoilX = 0;
    this.muzzleFlashTimer = 0;
    this.hurtFlashTimer = 0;
    this.invulnTimer = 0;

    this.maxHp = 150;
    this.hp = 150;
    this.alive = true;

    // Primary M197 20mm Cannon + Heat Gauge
    this.heat = 0;
    this.overheated = false;
    this.cannonCd = 0;

    // Secondary Hydra 70 Rockets
    this.rockets = 24;
    this.maxRockets = 32;
    this.rocketCd = 0;
    this.rocketMaxCd = 0.38;
    this.rocketRegenTimer = 0;

    // Thermal Flares Countermeasure
    this.flares = 8;
    this.maxFlares = 10;
    this.flareCd = 0;
    this.flareMaxCd = 0.50;
    this.flareRegenTimer = 0;

    // Phaser Sprites (strict integer positions, even sprite size 96x48)
    this.shadow = scene.add.image(this.x, GROUND_Y + 6, 'shadow_sm').setOrigin(0.5, 0.5).setDepth(50);
    this.sprite = scene.add.sprite(this.x, this.y, 'cobra_sheet', 0).setOrigin(0.5, 0.5).setDepth(120);
  }

  reset() {
    this.x = 132;
    this.y = 148;
    this.vx = 0;
    this.vy = 0;
    this.pitch = 0;
    this.recoilX = 0;
    this.muzzleFlashTimer = 0;
    this.hurtFlashTimer = 0;
    this.invulnTimer = 0;
    this.hp = this.maxHp;
    this.alive = true;
    this.heat = 0;
    this.overheated = false;
    this.cannonCd = 0;
    this.rockets = 24;
    this.rocketCd = 0;
    this.rocketRegenTimer = 0;
    this.flares = 8;
    this.flareCd = 0;
    this.flareRegenTimer = 0;
    this.sprite.setVisible(true);
    this.shadow.setVisible(true);
    this.syncSprites(0);
  }

  updatePhysics(dt, input, tick) {
    // Realistic gunship inertia: heavy thrust + aerodynamic drag (supports both keyboard & analog touch stick!)
    const accelX = 560;
    const accelY = 500;
    let ix = input.moveX || 0;
    let iy = input.moveY || 0;
    if (input.left) ix -= 1;
    if (input.right) ix += 1;
    if (input.up) iy -= 1;
    if (input.down) iy += 1;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) {
      ix /= mag;
      iy /= mag;
    }

    this.vx += ix * accelX * dt;
    this.vy += iy * accelY * dt;

    // Smooth air drag + gentle hover buoyancy
    const dragX = Math.pow(0.905, dt * 60);
    const dragY = Math.pow(0.895, dt * 60);
    this.vx *= dragX;
    this.vy *= dragY;

    // Clamp max airspeed
    this.vx = clamp(this.vx, -205, 225);
    this.vy = clamp(this.vy, -175, 185);

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Keep AH-1W in tactical airspace (below HUD, above desert road)
    if (this.x < 56) { this.x = 56; if (this.vx < 0) this.vx *= -0.2; }
    if (this.x > GAME_W - 72) { this.x = GAME_W - 72; if (this.vx > 0) this.vx *= -0.2; }
    if (this.y < 64) { this.y = 64; if (this.vy < 0) this.vy *= -0.2; }
    if (this.y > GROUND_Y - 24) { this.y = GROUND_Y - 24; if (this.vy > 0) this.vy *= -0.2; }

    // Continuous inertial pitch calculation:
    // Forward flight -> pitch down (+1); braking/reversing/climb-back -> pitch up (-1)
    const targetPitch = clamp((this.vx / 135) + ix * 0.32 - (iy < 0 ? 0.14 : 0), -1, 1);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 7.5);

    // Recoil recovery
    this.recoilX *= Math.pow(0.72, dt * 60);
    if (Math.abs(this.recoilX) < 0.08) this.recoilX = 0;

    // Cooldowns & timers
    if (this.cannonCd > 0) this.cannonCd -= dt;
    if (this.rocketCd > 0) this.rocketCd -= dt;
    if (this.flareCd > 0) this.flareCd -= dt;
    if (this.muzzleFlashTimer > 0) this.muzzleFlashTimer -= dt;
    if (this.hurtFlashTimer > 0) this.hurtFlashTimer -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;

    // Cannon heat dissipation (fast & responsive cooling)
    const coolRate = this.overheated ? 38 : (input.firePrimary ? 8 : 36);
    this.heat = Math.max(0, this.heat - coolRate * dt);
    if (this.overheated && this.heat <= 18) {
      this.overheated = false;
    }

    // Friendly field resupply trickle when low on rockets or flares
    if (this.rockets < 8) {
      this.rocketRegenTimer += dt;
      if (this.rocketRegenTimer >= 3.5) {
        this.rocketRegenTimer = 0;
        this.rockets = Math.min(this.maxRockets, this.rockets + 2);
      }
    } else {
      this.rocketRegenTimer = 0;
    }

    if (this.flares < 3) {
      this.flareRegenTimer += dt;
      if (this.flareRegenTimer >= 5.0) {
        this.flareRegenTimer = 0;
        this.flares = Math.min(this.maxFlares, this.flares + 1);
      }
    } else {
      this.flareRegenTimer = 0;
    }

    this.syncSprites(tick);
  }

  getMuzzlePos() {
    // Under-nose M197 20mm 3-barrel cannon coordinates relative to pitch pose
    const yOff = this.pitch > 0.28 ? 14 : (this.pitch < -0.24 ? 6 : 11);
    return { x: Math.round(this.x + 36 + this.recoilX), y: Math.round(this.y + yOff) };
  }

  getPodPos() {
    // Stub wing Hydra 70 rocket pod coordinates
    const yOff = this.pitch > 0.28 ? 9 : (this.pitch < -0.24 ? 5 : 7);
    return { x: Math.round(this.x + 12 + this.recoilX), y: Math.round(this.y + yOff) };
  }

  syncSprites(tick) {
    // Choose discrete true-pixel pitch/action pose (Principle 6: ZERO code rotation!)
    const rotorPhase = Math.floor(tick / 3) & 1; // crisp 20Hz twin-blade spin
    let poseBase = 0; // Level hover
    if (this.muzzleFlashTimer > 0 && Math.abs(this.pitch) < 0.45) {
      poseBase = 6; // Combat firing pose (with cannon/pod action)
    } else if (this.pitch > 0.25) {
      poseBase = 2; // Pitch nose-down attack dive
    } else if (this.pitch < -0.22) {
      poseBase = 4; // Pitch nose-up flare brake
    }

    // Subtle 1px hover breathing bob when moving slowly
    const speed = Math.hypot(this.vx, this.vy);
    const hoverBob = speed < 35 ? Math.round(Math.sin(tick * 0.14)) : 0;

    const sx = Math.round(this.x + this.recoilX);
    const sy = Math.round(this.y + hoverBob);
    const useWhite = this.hurtFlashTimer > 0 && ((tick >> 1) & 1) === 0;
    this.sprite.setTexture(useWhite ? 'cobra_sheet_white' : 'cobra_sheet', poseBase + rotorPhase);
    this.sprite.setPosition(sx, sy);

    // Ground shadow tracks X smoothly on desert road
    this.shadow.setPosition(sx, GROUND_Y + 6);
  }
}

export class EnemyFactory {
  static create(scene, type, x, y, diff = 1) {
    const isBoss = type === 'boss_radar' || type === 'boss_gunship';
    const hasStrip = type === 'enemy_heli' || type === 'boss_gunship';
    const isGround = type === 'enemy_aa' || type === 'enemy_tank' || type === 'enemy_sam' || type === 'boss_radar';

    const specs = {
      enemy_aa: { hp: 24 * diff, score: 150, hitW: 48, hitH: 32, armored: false, fireCd: 2.1, dropChance: 0.28 },
      enemy_tank: { hp: 52 * diff, score: 260, hitW: 54, hitH: 28, armored: true, fireCd: 2.8, dropChance: 0.50 },
      enemy_sam: { hp: 34 * diff, score: 320, hitW: 60, hitH: 38, armored: false, fireCd: 3.2, dropChance: 0.55 },
      enemy_jet: { hp: 20 * diff, score: 220, hitW: 56, hitH: 22, armored: false, fireCd: 1.45, dropChance: 0.25 },
      enemy_heli: { hp: 32 * diff, score: 280, hitW: 62, hitH: 28, armored: false, fireCd: 2.0, dropChance: 0.42 },
      boss_radar: { hp: Math.round(380 * diff), score: 2500, hitW: 118, hitH: 82, armored: true, fireCd: 1.75, dropChance: 1.0 },
      boss_gunship: { hp: Math.round(540 * diff), score: 4000, hitW: 126, hitH: 58, armored: true, fireCd: 1.50, dropChance: 1.0 },
    }[type];

    const originY = isGround ? 1 : 0.5;
    const spawnY = isGround ? GROUND_Y + 8 : y;
    const sprite = hasStrip
      ? scene.add.sprite(Math.round(x), Math.round(spawnY), type, 0).setOrigin(0.5, originY).setDepth(isBoss ? 105 : 95)
      : scene.add.image(Math.round(x), Math.round(spawnY), type).setOrigin(0.5, originY).setDepth(isBoss ? 105 : 95);

    let shadow = null;
    if (!isGround) {
      shadow = scene.add.image(Math.round(x), GROUND_Y + 6, isBoss ? 'shadow_lg' : 'shadow_sm').setOrigin(0.5, 0.5).setDepth(45);
    }

    return {
      type,
      isBoss,
      hasStrip,
      isGround,
      x,
      y: spawnY,
      vx: type === 'enemy_jet' ? -185 : (type === 'enemy_heli' ? -62 : 0),
      vy: 0,
      hp: specs.hp,
      maxHp: specs.hp,
      score: specs.score,
      hitW: specs.hitW,
      hitH: specs.hitH,
      armored: specs.armored,
      dropChance: specs.dropChance,
      fireTimer: 0.55 + Math.random() * specs.fireCd * 0.7,
      baseFireCd: specs.fireCd / Math.min(1.45, 0.9 + diff * 0.14),
      samLockTimer: 0,
      bossPhase: 1,
      bossSamTimer: 3.4,
      bossBurstCount: 0,
      aiClock: Math.random() * 6.28,
      hitFlash: 0,
      alive: true,
      sprite,
      shadow,
    };
  }
}
