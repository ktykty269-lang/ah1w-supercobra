// AH-1W SuperCobra: Twilight Assault — Phaser 3.88.2 True Pixel-Art Combat Engine
// Strictly follows pixel-diablo-phaser-skill 8 principles (640x360, COBRA-44, 1-bit font, stepped lighting)
import { PALETTE_HEX, C } from './palette.js';
import { applySteppedLighting } from './lighting.js';
import { drawPixelText } from './font.js';
import { TacticalAudio } from './audio.js';
import { ParallaxBackdrop, GAME_W, GAME_H, GROUND_Y, BOSS1_DIST, BOSS2_DIST } from './stages.js';
import { PlayerCobra, ParticlePool, EnemyFactory, clamp } from './entities.js';
import { drawHUD, drawTitleOverlay, drawEndOverlay } from './hud.js';

const FIXED_DT = 1 / 60;

class SuperCobraScene extends Phaser.Scene {
  constructor() {
    super('SuperCobraScene');
  }

  preload() {
    this.load.spritesheet('cobra_sheet', './assets/sprites/cobra_sheet.png', { frameWidth: 96, frameHeight: 48 });
    this.load.spritesheet('cobra_sheet_white', './assets/sprites/cobra_sheet_white.png', { frameWidth: 96, frameHeight: 48 });
    this.load.image('enemy_aa', './assets/sprites/enemy_aa.png');
    this.load.image('enemy_aa_white', './assets/sprites/enemy_aa_white.png');
    this.load.image('enemy_tank', './assets/sprites/enemy_tank.png');
    this.load.image('enemy_tank_white', './assets/sprites/enemy_tank_white.png');
    this.load.image('enemy_sam', './assets/sprites/enemy_sam.png');
    this.load.image('enemy_sam_white', './assets/sprites/enemy_sam_white.png');
    this.load.image('enemy_jet', './assets/sprites/enemy_jet.png');
    this.load.image('enemy_jet_white', './assets/sprites/enemy_jet_white.png');
    this.load.spritesheet('enemy_heli', './assets/sprites/enemy_heli.png', { frameWidth: 76, frameHeight: 38 });
    this.load.spritesheet('enemy_heli_white', './assets/sprites/enemy_heli_white.png', { frameWidth: 76, frameHeight: 38 });
    this.load.image('boss_radar', './assets/sprites/boss_radar.png');
    this.load.image('boss_radar_white', './assets/sprites/boss_radar_white.png');
    this.load.spritesheet('boss_gunship', './assets/sprites/boss_gunship.png', { frameWidth: 148, frameHeight: 76 });
    this.load.spritesheet('boss_gunship_white', './assets/sprites/boss_gunship_white.png', { frameWidth: 148, frameHeight: 76 });
    this.load.image('supply_ammo', './assets/sprites/supply_ammo.png');
    this.load.image('supply_repair', './assets/sprites/supply_repair.png');
    this.load.image('shadow_sm', './assets/sprites/shadow_sm.png');
    this.load.image('shadow_lg', './assets/sprites/shadow_lg.png');
  }

  create() {
    this.audio = new TacticalAudio();
    this.backdrop = new ParallaxBackdrop();
    this.particles = new ParticlePool();

    // Offscreen CanvasTexture for L0/L1/L2 twilight desert parallax backdrop
    this.bgTex = this.textures.createCanvas('bg_layer', GAME_W, GAME_H);
    this.bgCtx = this.bgTex.getContext();
    this.bgCtx.imageSmoothingEnabled = false;
    this.bgImage = this.add.image(0, 0, 'bg_layer').setOrigin(0, 0).setDepth(0);

    // Offscreen CanvasTexture for L2.5 combat projectiles, flares, tracers, smoke, particles & lock reticle
    this.fxTex = this.textures.createCanvas('fx_layer', GAME_W, GAME_H);
    this.fxCtx = this.fxTex.getContext();
    this.fxCtx.imageSmoothingEnabled = false;
    this.fxImage = this.add.image(0, 0, 'fx_layer').setOrigin(0, 0).setDepth(220);

    this.player = new PlayerCobra(this);

    // World collections
    this.enemies = [];
    this.playerBullets = [];
    this.playerRockets = [];
    this.enemyBullets = [];
    this.homingMissiles = [];
    this.flares = [];
    this.pickups = [];
    this.lights = [];

    // Game State
    this.mode = 'title'; // 'title' | 'play' | 'gameover' | 'victory'
    this.paused = false;
    this.tick = 0;
    this.acc = 0;
    this.scrollX = 0;
    this.scrollSpeed = 72;
    this.distMeters = 0;
    this.zone = 1;
    this.aceLevel = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.kills = 0;
    this.flaresEvaded = 0;
    this.spawnTimer = 1.1;
    this.boss = null;
    this.boss1Done = false;
    this.boss2Done = false;
    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.banner = { text: '', timer: 0, colorIdx: C.HUD_BRIGHT };
    this.activeLock = { locked: false, incomingCount: 0, progress: 0 };

    // Input setup
    this.keys = this.input.keyboard.addKeys({
      w: Phaser.Input.Keyboard.KeyCodes.W,
      a: Phaser.Input.Keyboard.KeyCodes.A,
      s: Phaser.Input.Keyboard.KeyCodes.S,
      d: Phaser.Input.Keyboard.KeyCodes.D,
      up: Phaser.Input.Keyboard.KeyCodes.UP,
      down: Phaser.Input.Keyboard.KeyCodes.DOWN,
      left: Phaser.Input.Keyboard.KeyCodes.LEFT,
      right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      space: Phaser.Input.Keyboard.KeyCodes.SPACE,
      e: Phaser.Input.Keyboard.KeyCodes.E,
      f: Phaser.Input.Keyboard.KeyCodes.F,
      shift: Phaser.Input.Keyboard.KeyCodes.SHIFT,
      m: Phaser.Input.Keyboard.KeyCodes.M,
      p: Phaser.Input.Keyboard.KeyCodes.P,
    });

    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.pointerX = GAME_W * 0.7;
    this.pointerY = 160;
    this.touchInput = { moveX: 0, moveY: 0, firePrimary: false };
    this.input.mouse.disableContextMenu();
    this.setupTouchControls();

    this.input.on('pointermove', (p) => {
      this.pointerX = p.x;
      this.pointerY = p.y;
    });

    this.input.on('pointerdown', (p) => {
      this.audio.unlock();
      if (this.mode === 'title' || this.mode === 'gameover' || this.mode === 'victory') {
        this.startNewMission();
        return;
      }
      if (p.rightButtonDown()) {
        this.mouseDownRight = true;
        this.tryFireRocket();
      } else {
        this.mouseDownLeft = true;
      }
    });

    this.input.on('pointerup', (p) => {
      if (!p.leftButtonDown()) this.mouseDownLeft = false;
      if (!p.rightButtonDown()) this.mouseDownRight = false;
    });

    this.keys.e.on('down', () => {
      this.audio.unlock();
      if (this.mode === 'play' && !this.paused) this.tryFireRocket();
    });
    this.keys.shift.on('down', () => {
      this.audio.unlock();
      if (this.mode === 'play' && !this.paused) this.tryDeployFlares();
    });
    this.keys.f.on('down', () => {
      this.audio.unlock();
      if (this.mode === 'play' && !this.paused) this.tryDeployFlares();
    });
    this.keys.m.on('down', () => {
      this.audio.unlock();
      this.audio.toggleMute();
    });
    this.keys.p.on('down', () => {
      if (this.mode === 'play') this.paused = !this.paused;
    });
    this.keys.space.on('down', () => {
      this.audio.unlock();
      if (this.mode === 'title' || this.mode === 'gameover' || this.mode === 'victory') {
        this.startNewMission();
      }
    });

    // Strict integer camera rounding before Phaser renders sprites (Skill Pitfall 2!)
    this.game.events.on('prerender', () => {
      const cam = this.cameras.main;
      if (!cam) return;
      if (this.shakeTimer > 0) {
        const ox = Math.round((Math.random() * 2 - 1) * this.shakeMag);
        const oy = Math.round((Math.random() * 2 - 1) * this.shakeMag);
        cam.scrollX = ox;
        cam.scrollY = oy;
      } else {
        cam.scrollX = 0;
        cam.scrollY = 0;
      }
    });

    // Post-render: Stepped COBRA-44 Dynamic Lighting + 1-bit HUD/Overlays (100% locked palette!)
    this.game.events.on('postrender', () => {
      const canvas = this.game.canvas;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      // Apply stepped lighting strictly inside COBRA-44 around explosions, flares & muzzle flash
      applySteppedLighting(ctx, GAME_W, GAME_H, this.lights, Math.floor(this.scrollX), 0);

      // Draw crisp 1-bit pixel HUD or Title/End overlay ON TOP of lit combat canvas
      if (this.mode === 'title') {
        drawTitleOverlay(ctx, this.tick);
      } else if (this.mode === 'play') {
        drawHUD(ctx, {
          player: this.player,
          score: this.score,
          distMeters: this.distMeters,
          zone: this.zone,
          aceLevel: this.aceLevel,
          combo: this.combo,
          activeLock: this.activeLock,
          boss: this.boss,
          banner: this.banner,
          tick: this.tick,
          audioMuted: this.audio.muted,
          paused: this.paused,
        });
      } else {
        drawHUD(ctx, {
          player: this.player,
          score: this.score,
          distMeters: this.distMeters,
          zone: this.zone,
          aceLevel: this.aceLevel,
          combo: this.combo,
          activeLock: { locked: false, incomingCount: 0 },
          boss: null,
          banner: { timer: 0 },
          tick: this.tick,
          audioMuted: this.audio.muted,
          paused: false,
        });
        drawEndOverlay(ctx, this.mode === 'victory', {
          score: this.score,
          distMeters: this.distMeters,
          kills: this.kills,
          flaresEvaded: this.flaresEvaded,
          maxCombo: this.maxCombo,
        }, this.tick);
      }

      // Automated lossless pixel-audit capture hook (?shot=...&save=...)
      if (this.pendingShotName && this.shotCountdown <= 0) {
        const name = this.pendingShotName;
        this.pendingShotName = null;
        const dataUrl = canvas.toDataURL('image/png');
        fetch(`/save-shot?name=${encodeURIComponent(name)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUrl }),
        }).then(() => {
          window.__SHOT_SAVED__ = name;
        }).catch(() => {});
      }
    });

    // Expose live test API for browser verification & pixel auditing
    window.__GAME__ = this;
    this.handleUrlShotHook();
  }

  setupTouchControls() {
    const qs = new URLSearchParams(window.location.search);
    const forceTouch = qs.get('touch') === '1';
    const isCoarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    if (forceTouch || isCoarse) {
      document.body.classList.add('touch-mode');
    }

    // Also auto-enable touch controls on first real touch event
    window.addEventListener('touchstart', () => {
      if (!document.body.classList.contains('touch-mode')) {
        document.body.classList.add('touch-mode');
        applyIntegerScale(this.game.canvas);
      }
    }, { passive: true });

    const joyZone = document.getElementById('joy-zone');
    const joyKnob = document.getElementById('joy-knob');
    const btnGun = document.getElementById('btn-gun');
    const btnRocket = document.getElementById('btn-rocket');
    const btnFlare = document.getElementById('btn-flare');
    const btnMute = document.getElementById('btn-mute');
    const btnPause = document.getElementById('btn-pause');
    this.touchEls = {
      btnGun,
      btnRocket,
      btnFlare,
      btnMute,
      btnPause,
      badgeRocket: document.getElementById('badge-rocket'),
      badgeFlare: document.getElementById('badge-flare'),
      badgeHeat: document.getElementById('badge-heat'),
    };
    if (!joyZone || !joyKnob || !btnGun) return;

    // Independent multi-touch virtual joystick (Pointer Events)
    let joyPointerId = null;
    const maxRadius = 42;
    const updateStick = (clientX, clientY) => {
      const rect = joyZone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }
      joyKnob.style.transform = `translate(${Math.round(dx)}px, ${Math.round(dy)}px)`;
      const nx = dx / maxRadius;
      const ny = dy / maxRadius;
      this.touchInput.moveX = Math.abs(nx) < 0.12 ? 0 : nx;
      this.touchInput.moveY = Math.abs(ny) < 0.12 ? 0 : ny;
    };
    const resetStick = () => {
      joyPointerId = null;
      joyKnob.style.transform = 'translate(0px, 0px)';
      this.touchInput.moveX = 0;
      this.touchInput.moveY = 0;
    };

    joyZone.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      this.audio.unlock();
      if (this.mode !== 'play') this.startNewMission();
      if (joyPointerId !== null) return;
      joyPointerId = ev.pointerId;
      if (joyZone.setPointerCapture) joyZone.setPointerCapture(ev.pointerId);
      updateStick(ev.clientX, ev.clientY);
    });
    joyZone.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== joyPointerId) return;
      ev.preventDefault();
      updateStick(ev.clientX, ev.clientY);
    });
    joyZone.addEventListener('pointerup', (ev) => { if (ev.pointerId === joyPointerId) resetStick(); });
    joyZone.addEventListener('pointercancel', (ev) => { if (ev.pointerId === joyPointerId) resetStick(); });

    // Hold-to-fire M197 20mm Cannon button
    let gunPointerId = null;
    btnGun.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      this.audio.unlock();
      if (this.mode !== 'play') this.startNewMission();
      gunPointerId = ev.pointerId;
      if (btnGun.setPointerCapture) btnGun.setPointerCapture(ev.pointerId);
      this.touchInput.firePrimary = true;
      btnGun.classList.add('pressed');
    });
    const endGun = (ev) => {
      if (ev.pointerId !== gunPointerId) return;
      gunPointerId = null;
      this.touchInput.firePrimary = false;
      btnGun.classList.remove('pressed');
    };
    btnGun.addEventListener('pointerup', endGun);
    btnGun.addEventListener('pointercancel', endGun);

    // Tap Hydra 70 Rocket button
    btnRocket.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      this.audio.unlock();
      if (this.mode !== 'play') this.startNewMission();
      btnRocket.classList.add('pressed');
      if (this.mode === 'play' && !this.paused) this.tryFireRocket();
    });
    btnRocket.addEventListener('pointerup', () => btnRocket.classList.remove('pressed'));
    btnRocket.addEventListener('pointercancel', () => btnRocket.classList.remove('pressed'));

    // Tap Thermal Flares Countermeasure button
    btnFlare.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      this.audio.unlock();
      if (this.mode !== 'play') this.startNewMission();
      btnFlare.classList.add('pressed');
      if (this.mode === 'play' && !this.paused) this.tryDeployFlares();
    });
    btnFlare.addEventListener('pointerup', () => btnFlare.classList.remove('pressed'));
    btnFlare.addEventListener('pointercancel', () => btnFlare.classList.remove('pressed'));

    // Mute & Pause mini-buttons
    btnMute.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      btnMute.textContent = muted ? '音效:關' : '音效:開';
    });
    btnPause.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      if (this.mode === 'play') {
        this.paused = !this.paused;
        btnPause.textContent = this.paused ? '繼續' : '暫停';
      }
    });
  }

  syncTouchUI() {
    if (!this.touchEls || !document.body.classList.contains('touch-mode')) return;
    const p = this.player;
    this.touchEls.badgeRocket.textContent = `X${String(p.rockets).padStart(2, '0')}`;
    this.touchEls.badgeFlare.textContent = `X${String(p.flares).padStart(2, '0')}`;
    this.touchEls.badgeHeat.textContent = p.overheated ? '過熱!' : `${Math.round(p.heat)}%`;
    this.touchEls.btnGun.classList.toggle('overheated', p.overheated);
    const lockAlert = this.mode === 'play' && (this.activeLock.locked || this.activeLock.incomingCount > 0);
    this.touchEls.btnFlare.classList.toggle('alert', lockAlert);
  }

  handleUrlShotHook() {
    const qs = new URLSearchParams(window.location.search);
    const shot = qs.get('shot');
    const save = qs.get('save');
    if (!shot) return;

    if (shot === 'title') {
      this.mode = 'title';
      this.shotCountdown = 4;
    } else if (shot === 'combat') {
      this.startNewMission();
      this.player.x = 148;
      this.player.y = 144;
      this.player.vx = 135;
      this.player.pitch = 0.65;
      this.player.heat = 64;
      this.enemies.push(EnemyFactory.create(this, 'enemy_aa', 420, GROUND_Y, 1));
      this.enemies.push(EnemyFactory.create(this, 'enemy_tank', 540, GROUND_Y, 1));
      this.enemies.push(EnemyFactory.create(this, 'enemy_jet', 490, 96, 1));
      this.spawnPickup(340, 130, 'ammo');
      this.tryFireCannon();
      this.tryFireRocket();
      this.particles.spawnExplosion(460, 270, 1.1);
      this.shotCountdown = 8;
    } else if (shot === 'lock') {
      this.startNewMission();
      this.player.x = 160;
      this.player.y = 148;
      this.player.pitch = -0.5;
      const sam = EnemyFactory.create(this, 'enemy_sam', 520, GROUND_Y, 1);
      this.enemies.push(sam);
      this.launchHomingSam(sam.x - 16, sam.y - 34);
      this.tryDeployFlares();
      this.shotCountdown = 12;
    } else if (shot === 'boss') {
      this.startNewMission();
      this.zone = 2;
      this.distMeters = BOSS2_DIST;
      this.spawnBoss('boss_gunship');
      this.boss.x = 490;
      this.boss.y = 146;
      this.player.x = 136;
      this.player.y = 152;
      this.tryFireRocket();
      this.particles.spawnExplosion(430, 152, 1.3);
      this.shotCountdown = 8;
    }
    if (save) this.pendingShotName = save;
  }

  showBanner(text, colorIdx = C.HUD_BRIGHT, duration = 2.4) {
    this.banner = { text, colorIdx, timer: duration };
  }

  addShake(mag, dur = 0.16) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTimer = Math.max(this.shakeTimer, dur);
  }

  clearWorld() {
    for (const e of this.enemies) {
      e.sprite.destroy();
      if (e.shadow) e.shadow.destroy();
    }
    for (const p of this.pickups) p.sprite.destroy();
    this.enemies.length = 0;
    this.playerBullets.length = 0;
    this.playerRockets.length = 0;
    this.enemyBullets.length = 0;
    this.homingMissiles.length = 0;
    this.flares.length = 0;
    this.pickups.length = 0;
    this.particles.clear();
    this.boss = null;
  }

  startNewMission() {
    this.clearWorld();
    this.player.reset();
    this.mode = 'play';
    this.paused = false;
    this.scrollX = 0;
    this.scrollSpeed = 72;
    this.distMeters = 0;
    this.zone = 1;
    this.aceLevel = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.kills = 0;
    this.flaresEvaded = 0;
    this.spawnTimer = 1.4;
    this.bossSupplyTimer = 11.5;
    this.boss1Done = false;
    this.boss2Done = false;
    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.audio.startRotor();
    this.showBanner('第一戰區：峽谷防空走廊', C.HUD_BRIGHT, 2.8);
  }

  tryFireCannon() {
    const p = this.player;
    if (p.overheated || p.cannonCd > 0) return;
    p.cannonCd = 0.080; // ~12.5 rounds/sec M197 rapid fire!
    p.heat += 3.4;
    p.recoilX = -2.2;
    p.vx -= 6;
    p.muzzleFlashTimer = 0.075;

    const m = p.getMuzzlePos();
    // Slight intelligent downward angle based on pitch so ground targets & air targets both feel natural
    const angle = clamp(p.pitch * 0.24 + (Math.random() - 0.5) * 0.045, -0.22, 0.34);
    const spd = 560;
    this.playerBullets.push({
      x: m.x,
      y: m.y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      dmg: 15,
      life: 1.25,
    });

    // Eject brass shell casing + cannon audio
    this.particles.spawnShellCasing(m.x - 16, m.y + 1, p.vx * 0.25);
    this.audio.playCannon(p.heat / 100);

    if (p.heat >= 100) {
      p.heat = 100;
      p.overheated = true;
      this.audio.playOverheat();
      this.showBanner('過熱！', C.RED_ALERT, 1.3);
      for (let i = 0; i < 6; i++) {
        this.particles.spawnSmokePuff(m.x, m.y, 15 + Math.random() * 25, -24 - Math.random() * 20, true);
      }
    }
  }

  tryFireRocket() {
    const p = this.player;
    if (p.rockets <= 0 || p.rocketCd > 0) return;
    const count = Math.min(2, p.rockets);
    p.rockets -= count;
    p.rocketCd = p.rocketMaxCd;
    p.recoilX = -3.0;
    p.vx -= 18;
    p.muzzleFlashTimer = 0.14;

    const pod = p.getPodPos();
    for (let i = 0; i < count; i++) {
      const yOff = i === 0 ? -2 : 4;
      const vyInit = clamp(p.pitch * 75, -35, 75) + (i === 0 ? -12 : 14);
      this.playerRockets.push({
        x: pod.x + i * 6,
        y: pod.y + yOff,
        vx: 210,
        vy: vyInit,
        accel: 680,
        dmg: 56,
        splash: 58,
        life: 2.2,
      });
    }
    this.audio.playRocket();
    this.addShake(2, 0.09);
  }

  tryDeployFlares() {
    const p = this.player;
    if (p.flares <= 0 || p.flareCd > 0) return;
    p.flares -= 1;
    p.flareCd = p.flareMaxCd;
    this.audio.playFlare();

    // Launch 5 dazzling thermal decoy flares downward & aft
    for (let i = 0; i < 5; i++) {
      this.flares.push({
        x: p.x - 16 - i * 3,
        y: p.y + 8,
        vx: -55 - i * 24 + (Math.random() - 0.5) * 20,
        vy: 36 + i * 16 + Math.random() * 24,
        life: 1.55 + i * 0.12,
        maxLife: 1.55 + i * 0.12,
      });
    }

    // Decoy any chasing homing SAM missiles immediately (generous 420px radius!)
    let decoyed = 0;
    for (const m of this.homingMissiles) {
      if (!m.decoyed) {
        const dist = Math.hypot(m.x - p.x, m.y - p.y);
        if (dist < 420) {
          m.decoyed = true;
          m.targetFlare = this.flares[this.flares.length - 1];
          decoyed++;
        }
      }
    }
    if (decoyed > 0) {
      this.flaresEvaded += decoyed;
      this.score += 250 * decoyed;
      this.audio.playPickup(false);
      this.showBanner('熱誘餌成功甩開飛彈！+250', C.CANOPY, 1.8);
      this.particles.spawnFloater(p.x, p.y - 26, `+${250 * decoyed}`, C.CANOPY);
    }
  }

  launchHomingSam(x, y) {
    this.homingMissiles.push({
      x,
      y,
      vx: -75,
      vy: -130,
      speed: 165 + this.aceLevel * 15,
      turnRate: 2.8,
      life: 4.5,
      decoyed: false,
      targetFlare: null,
    });
    this.audio.playRocket();
  }

  spawnPickup(x, y, kind) {
    const tex = kind === 'repair' ? 'supply_repair' : 'supply_ammo';
    const sprite = this.add.image(Math.round(x), Math.round(y), tex).setOrigin(0.5, 0.5).setDepth(110);
    this.pickups.push({
      kind,
      x,
      y,
      baseX: x,
      phase: Math.random() * 6.28,
      sprite,
    });
  }

  spawnBoss(type) {
    const diff = 1 + this.aceLevel * 0.45;
    const bx = GAME_W + 86;
    const by = type === 'boss_radar' ? GROUND_Y + 8 : 138;
    const b = EnemyFactory.create(this, type, bx, by, diff);
    this.enemies.push(b);
    this.boss = b;
    this.audio.playBossSiren();
    this.showBanner(
      type === 'boss_radar' ? '頭目警告：重裝雷達指揮基地' : '頭目警告：雙旋翼重裝砲艇',
      C.RED_ALERT,
      3.2
    );
  }

  spawnWave() {
    const diff = 1 + (this.distMeters / 2800) * 0.35 + this.aceLevel * 0.4;
    const roll = Math.random();
    const maxPerLayer = this.zone === 1 ? 2 : 3;
    const groundCount = this.enemies.filter((e) => e.isGround && !e.isBoss).length;
    const airCount = this.enemies.filter((e) => !e.isGround && !e.isBoss).length;

    if (roll < 0.32 && groundCount < maxPerLayer) {
      this.enemies.push(EnemyFactory.create(this, 'enemy_aa', GAME_W + 44, GROUND_Y, diff));
    } else if (roll < 0.54 && groundCount < maxPerLayer) {
      this.enemies.push(EnemyFactory.create(this, 'enemy_tank', GAME_W + 48, GROUND_Y, diff));
    } else if (roll < 0.72 && groundCount < maxPerLayer) {
      this.enemies.push(EnemyFactory.create(this, 'enemy_sam', GAME_W + 52, GROUND_Y, diff));
    } else if (roll < 0.88 && airCount < maxPerLayer) {
      this.enemies.push(EnemyFactory.create(this, 'enemy_jet', GAME_W + 48, 72 + Math.random() * 115, diff));
    } else if (airCount < maxPerLayer) {
      this.enemies.push(EnemyFactory.create(this, 'enemy_heli', GAME_W + 56, 84 + Math.random() * 110, diff));
    }
  }

  damageEnemy(e, rawDmg, isRocket = false) {
    if (!e.alive) return;
    let dmg = rawDmg;
    if (e.armored) {
      dmg = isRocket ? rawDmg * 2.4 : rawDmg * 0.65;
    }
    e.hp -= dmg;
    e.hitFlash = 0.08;
    this.audio.playHit(e.armored && !isRocket);
    this.particles.spawnSpark(e.x - 10, e.isGround ? e.y - 16 : e.y, e.armored && !isRocket);

    if (e.hp <= 0) {
      e.alive = false;
      this.kills++;
      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.comboTimer = 3.2;
      const mult = 1 + Math.min(4, Math.floor(this.combo / 4)) * 0.25;
      const pts = Math.round(e.score * mult);
      this.score += pts;

      const ey = e.isGround ? e.y - 20 : e.y;
      const expScale = e.isBoss ? 2.4 : (e.armored ? 1.35 : 1.0);
      this.particles.spawnExplosion(e.x, ey, expScale);
      this.particles.spawnFloater(e.x, ey - 14, `+${pts}`, C.FIRE_YELLOW);
      this.audio.playExplosion(expScale);
      this.addShake(e.isBoss ? 7 : (isRocket ? 4 : 2), e.isBoss ? 0.45 : 0.16);

      // Drop parachute Ammo or Repair supply crate!
      if (Math.random() < e.dropChance) {
        const wantRepair = this.player.hp < 55 ? Math.random() < 0.65 : Math.random() < 0.35;
        this.spawnPickup(clamp(e.x, 120, GAME_W - 60), Math.max(72, ey - 36), wantRepair ? 'repair' : 'ammo');
      }

      // Boss defeat progression
      if (e.isBoss) {
        this.boss = null;
        if (e.type === 'boss_radar') {
          this.boss1Done = true;
          this.zone = 2;
          this.showBanner('第二戰區：暮色雷達高原', C.FIRE_YELLOW, 3.0);
          // Guaranteed repair + ammo drop after Boss 1
          this.spawnPickup(340, 96, 'repair');
          this.spawnPickup(420, 108, 'ammo');
        } else if (e.type === 'boss_gunship') {
          this.boss2Done = true;
          this.mode = 'victory';
          this.audio.updateRotor(0, false);
          this.audio.playPickup(true);
        }
      }

      e.sprite.destroy();
      if (e.shadow) e.shadow.destroy();
    }
  }

  damagePlayer(dmg) {
    const p = this.player;
    if (!p.alive || p.invulnTimer > 0) return;
    p.hp = Math.max(0, p.hp - dmg);
    p.hurtFlashTimer = 0.34;
    p.invulnTimer = 0.75;
    this.combo = 0;
    this.addShake(5, 0.22);
    this.audio.playExplosion(0.75);
    this.particles.spawnExplosion(p.x, p.y, 0.7);
    if (p.hp <= 0) {
      p.alive = false;
      this.particles.spawnExplosion(p.x, p.y, 2.0);
      this.audio.playExplosion(1.6);
      this.player.sprite.setVisible(false);
      this.player.shadow.setVisible(false);
      this.audio.updateRotor(0, false);
      this.mode = 'gameover';
    }
  }

  stepSimulation(dt) {
    this.tick++;
    if (this.shotCountdown > 0) this.shotCountdown--;

    if (this.mode === 'title') {
      // Dynamic title attract cruise
      this.scrollX += 64 * dt;
      this.player.x = 188 + Math.sin(this.tick * 0.03) * 26;
      this.player.y = 176 + Math.sin(this.tick * 0.055) * 14;
      this.player.pitch = Math.cos(this.tick * 0.03) * 0.45;
      this.player.syncSprites(this.tick);
      return;
    }

    if (this.mode !== 'play' || this.paused) return;

    const p = this.player;
    const input = {
      left: this.keys.a.isDown || this.keys.left.isDown,
      right: this.keys.d.isDown || this.keys.right.isDown,
      up: this.keys.w.isDown || this.keys.up.isDown,
      down: this.keys.s.isDown || this.keys.down.isDown,
      moveX: this.touchInput.moveX,
      moveY: this.touchInput.moveY,
      firePrimary: this.keys.space.isDown || this.mouseDownLeft || this.touchInput.firePrimary,
    };

    // Scroll world (pauses horizontal terrain rush during ground radar bunker boss)
    const groundBossHold = this.boss && this.boss.type === 'boss_radar' && this.boss.x <= GAME_W - 92;
    this.scrollSpeed = groundBossHold ? 0 : (72 + (this.zone - 1) * 14 + Math.max(0, p.vx * 0.16));
    this.scrollX += this.scrollSpeed * dt;
    if (!this.boss) {
      this.distMeters += this.scrollSpeed * dt * 0.38;
    }

    // Update AH-1W flight physics & rotor audio
    p.updatePhysics(dt, input, this.tick);
    this.audio.updateRotor(Math.hypot(p.vx, p.vy) / 220, true);

    if (input.firePrimary) {
      this.tryFireCannon();
    }
    if (p.overheated && (this.tick % 4 === 0)) {
      const m = p.getMuzzlePos();
      this.particles.spawnSmokePuff(m.x, m.y, 12, -26, true);
    }

    // Banner, combo & screen shake decay
    if (this.banner.timer > 0) this.banner.timer -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      if (this.shakeTimer <= 0) this.shakeMag = 0;
    }

    // Boss triggers & enemy wave spawner (with mid-boss friendly supply drops!)
    if (this.boss) {
      this.bossSupplyTimer = (this.bossSupplyTimer || 11) - dt;
      if (this.bossSupplyTimer <= 0) {
        this.bossSupplyTimer = 11.5;
        const needHp = this.player.hp < this.player.maxHp * 0.65;
        this.spawnPickup(180 + Math.random() * 160, 72, needHp ? 'repair' : 'ammo');
      }
    } else {
      if (!this.boss1Done && this.distMeters >= BOSS1_DIST) {
        this.spawnBoss('boss_radar');
      } else if (this.boss1Done && !this.boss2Done && this.distMeters >= BOSS2_DIST) {
        this.spawnBoss('boss_gunship');
      } else {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnWave();
          const pace = Math.max(1.15, 2.55 - (this.distMeters / 3000) * 0.75 - this.aceLevel * 0.2);
          this.spawnTimer = pace + Math.random() * 0.65;
        }
      }
    }

    // Update Player 20mm Bullets
    for (let i = this.playerBullets.length - 1; i >= 0; i--) {
      const b = this.playerBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.y >= GROUND_Y + 6) {
        this.particles.spawnSpark(b.x, GROUND_Y + 4, false);
        this.playerBullets.splice(i, 1);
        continue;
      }
      if (b.life <= 0 || b.x > GAME_W + 12 || b.y < 36) {
        this.playerBullets.splice(i, 1);
        continue;
      }
      let hit = false;
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (!e.alive) continue;
        const ey = e.isGround ? e.y - e.hitH * 0.5 : e.y;
        if (Math.abs(b.x - e.x) < e.hitW * 0.5 && Math.abs(b.y - ey) < e.hitH * 0.5) {
          this.damageEnemy(e, b.dmg, false);
          hit = true;
          break;
        }
      }
      if (hit) this.playerBullets.splice(i, 1);
    }

    // Update Player Hydra 70 Rockets
    for (let i = this.playerRockets.length - 1; i >= 0; i--) {
      const r = this.playerRockets[i];
      r.vx = Math.min(510, r.vx + r.accel * dt);
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.life -= dt;
      if ((this.tick & 1) === 0) {
        this.particles.spawnSmokePuff(r.x - 8, r.y, -40, 0, true);
      }
      let explode = r.y >= GROUND_Y + 6;
      if (!explode) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const ey = e.isGround ? e.y - e.hitH * 0.5 : e.y;
          if (Math.abs(r.x - e.x) < e.hitW * 0.52 && Math.abs(r.y - ey) < e.hitH * 0.52) {
            explode = true;
            break;
          }
        }
      }
      if (explode) {
        this.particles.spawnExplosion(r.x, Math.min(r.y, GROUND_Y + 2), 1.35);
        this.audio.playExplosion(1.1);
        this.addShake(4, 0.16);
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const ey = e.isGround ? e.y - e.hitH * 0.5 : e.y;
          const d = Math.hypot(r.x - e.x, r.y - ey);
          if (d <= r.splash + Math.max(e.hitW, e.hitH) * 0.45) {
            this.damageEnemy(e, r.dmg, true);
          }
        }
        this.playerRockets.splice(i, 1);
      } else if (r.life <= 0 || r.x > GAME_W + 24) {
        this.playerRockets.splice(i, 1);
      }
    }

    // Update Thermal Flares
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.life -= dt;
      f.vx *= Math.pow(0.95, dt * 60);
      f.vy = Math.min(130, f.vy + 115 * dt);
      f.x += (f.vx - this.scrollSpeed * 0.3) * dt;
      f.y += f.vy * dt;
      if ((this.tick % 2) === 0) {
        this.particles.spawnSmokePuff(f.x, f.y, -15, -14, true);
      }
      if (f.life <= 0 || f.y > GROUND_Y + 8) {
        this.flares.splice(i, 1);
      }
    }

    // Update Enemies & Boss AI
    let anyLocking = false;
    let maxLockProg = 0;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }
      e.aiClock += dt;
      if (e.hitFlash > 0) e.hitFlash -= dt;

      if (e.type === 'boss_radar') {
        if (e.x > GAME_W - 92) e.x -= 48 * dt;
        e.fireTimer -= dt;
        e.bossSamTimer -= dt;
        if (e.fireTimer <= 0) {
          e.fireTimer = e.hp < e.maxHp * 0.5 ? 1.45 : 1.85;
          // Parabolic flak volley from dual turrets
          for (let k = 0; k < 2; k++) {
            const tx = e.x - 42 + k * 28;
            const ty = e.y - 54;
            const dx = p.x - tx;
            const tFlight = 1.35 + k * 0.22;
            const g = 185;
            const vx = clamp(dx / tFlight, -240, -70);
            const vy = (p.y - ty - 0.5 * g * tFlight * tFlight) / tFlight;
            this.enemyBullets.push({ kind: 'flak', x: tx, y: ty, vx, vy, grav: g, life: tFlight + 0.12 });
          }
        }
        // Periodic Radar Lock + Homing SAM Launch!
        if (e.bossSamTimer <= 1.5 && e.bossSamTimer > 0) {
          anyLocking = true;
          maxLockProg = Math.max(maxLockProg, 1 - e.bossSamTimer / 1.5);
        }
        if (e.bossSamTimer <= 0) {
          e.bossSamTimer = e.hp < e.maxHp * 0.5 ? 5.8 : 7.2;
          this.launchHomingSam(e.x - 10, e.y - 76);
        }
      } else if (e.type === 'boss_gunship') {
        if (e.x > GAME_W - 108) {
          e.x -= 56 * dt;
        } else {
          const speedMult = e.hp < e.maxHp * 0.5 ? 1.35 : 0.9;
          e.y = 148 + Math.sin(e.aiClock * 1.15 * speedMult) * 68;
        }
        e.fireTimer -= dt;
        e.bossSamTimer -= dt;
        if (e.fireTimer <= 0) {
          e.fireTimer = e.hp < e.maxHp * 0.5 ? 1.15 : 1.50;
          // Spread cannon burst
          const ang = Math.atan2(p.y - e.y, p.x - (e.x - 56));
          const spread = e.hp < e.maxHp * 0.5 ? [-0.24, 0, 0.24] : [-0.15, 0.15];
          for (const da of spread) {
            this.enemyBullets.push({
              kind: 'bolt',
              x: e.x - 56,
              y: e.y + 8,
              vx: Math.cos(ang + da) * 195,
              vy: Math.sin(ang + da) * 195,
              grav: 0,
              life: 3.2,
            });
          }
        }
        if (e.bossSamTimer <= 1.5 && e.bossSamTimer > 0) {
          anyLocking = true;
          maxLockProg = Math.max(maxLockProg, 1 - e.bossSamTimer / 1.5);
        }
        if (e.bossSamTimer <= 0) {
          e.bossSamTimer = e.hp < e.maxHp * 0.5 ? 5.2 : 6.6;
          this.launchHomingSam(e.x - 24, e.y + 14);
        }
      } else if (e.isGround) {
        e.x -= this.scrollSpeed * dt;
        e.fireTimer -= dt;
        if (e.x < GAME_W - 18 && e.x > 40) {
          if (e.type === 'enemy_aa' && e.fireTimer <= 0) {
            e.fireTimer = e.baseFireCd;
            // Parabolic AA flak shell aimed near player's altitude
            const tx = e.x - 16;
            const ty = e.y - 28;
            const tFlight = 1.28 + Math.random() * 0.3;
            const g = 185;
            const vx = clamp((p.x + p.vx * 0.25 - tx) / tFlight, -220, -55);
            const vy = (p.y - ty - 0.5 * g * tFlight * tFlight) / tFlight;
            this.enemyBullets.push({ kind: 'flak', x: tx, y: ty, vx, vy, grav: g, life: tFlight });
          } else if (e.type === 'enemy_tank' && e.fireTimer <= 0) {
            e.fireTimer = e.baseFireCd;
            const tx = e.x - 24;
            const ty = e.y - 22;
            const ang = Math.atan2(p.y - ty, p.x - tx);
            this.enemyBullets.push({
              kind: 'shell',
              x: tx,
              y: ty,
              vx: Math.cos(ang) * 185,
              vy: Math.sin(ang) * 185,
              grav: 0,
              life: 3.2,
            });
          } else if (e.type === 'enemy_sam') {
            if (e.samLockTimer > 0) {
              e.samLockTimer -= dt;
              anyLocking = true;
              maxLockProg = Math.max(maxLockProg, 1 - e.samLockTimer / 1.5);
              if (e.samLockTimer <= 0) {
                this.launchHomingSam(e.x - 12, e.y - 34);
                e.fireTimer = e.baseFireCd + 1.8;
              }
            } else if (e.fireTimer <= 0) {
              e.samLockTimer = 1.5; // Generous 1.5s radar lock warning before launch!
            }
          }
        }
      } else if (e.type === 'enemy_jet') {
        e.x += e.vx * dt;
        e.y += Math.sin(e.aiClock * 3.0) * 30 * dt;
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && e.x > p.x + 80 && e.x < GAME_W - 20) {
          e.fireTimer = 1.45;
          this.enemyBullets.push({ kind: 'bolt', x: e.x - 26, y: e.y + 2, vx: -245, vy: 14, grav: 0, life: 2.5 });
        }
      } else if (e.type === 'enemy_heli') {
        if (e.x > GAME_W - 140) e.x += e.vx * dt;
        else e.x -= 16 * dt;
        e.y = clamp(e.y + Math.sin(e.aiClock * 2.1) * 52 * dt, 68, 224);
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && e.x > 60 && e.x < GAME_W - 18) {
          e.fireTimer = e.baseFireCd;
          const ang = Math.atan2(p.y - e.y, p.x - (e.x - 30));
          this.enemyBullets.push({
            kind: 'bolt',
            x: e.x - 30,
            y: e.y + 4,
            vx: Math.cos(ang) * 185,
            vy: Math.sin(ang) * 185,
            grav: 0,
            life: 2.9,
          });
        }
      }

      // Sync sprite (integer coords + white hit-flash texture)
      const texKey = e.hitFlash > 0 ? `${e.type}_white` : e.type;
      if (e.hasStrip) {
        e.sprite.setTexture(texKey, Math.floor(this.tick / 3) & 1);
      } else {
        e.sprite.setTexture(texKey);
      }
      e.sprite.setPosition(Math.round(e.x), Math.round(e.y));
      if (e.shadow) e.shadow.setPosition(Math.round(e.x), GROUND_Y + 6);

      // Cull offscreen non-boss enemies
      if (!e.isBoss && e.x < -80) {
        e.sprite.destroy();
        if (e.shadow) e.shadow.destroy();
        this.enemies.splice(i, 1);
      }
    }

    // Update Enemy Bullets & Parabolic Flak Bursts
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.vy += b.grav * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (Math.abs(b.x - p.x) < 22 && Math.abs(b.y - p.y) < 12) {
        this.damagePlayer(b.kind === 'shell' ? 10 : 7);
        this.enemyBullets.splice(i, 1);
        continue;
      }

      // Flak bursts into crisp airburst puff at end of parabolic arc!
      if (b.kind === 'flak' && b.life <= 0) {
        this.particles.spawnExplosion(b.x, b.y, 0.55);
        if (Math.hypot(b.x - p.x, b.y - p.y) < 26) {
          this.damagePlayer(6);
        }
        this.enemyBullets.splice(i, 1);
        continue;
      }

      if (b.life <= 0 || b.x < -20 || b.x > GAME_W + 20 || b.y > GROUND_Y + 8 || b.y < 32) {
        this.enemyBullets.splice(i, 1);
      }
    }

    // Update Homing SAM Missiles (tracks player OR veers toward deployed Thermal Flares!)
    let incomingCount = 0;
    let closestDist = 999;
    for (let i = this.homingMissiles.length - 1; i >= 0; i--) {
      const m = this.homingMissiles[i];
      m.life -= dt;

      // Check if an active flare lures this missile mid-flight
      if (!m.decoyed && this.flares.length > 0) {
        for (const fl of this.flares) {
          if (Math.hypot(m.x - fl.x, m.y - fl.y) < 165) {
            m.decoyed = true;
            m.targetFlare = fl;
            this.flaresEvaded++;
            this.score += 250;
            this.audio.playPickup(false);
            this.showBanner('熱誘餌成功甩開飛彈！+250', C.CANOPY, 1.8);
            break;
          }
        }
      }

      let tx = p.x;
      let ty = p.y;
      if (m.decoyed) {
        if (m.targetFlare && m.targetFlare.life > 0) {
          tx = m.targetFlare.x;
          ty = m.targetFlare.y;
        } else {
          tx = m.x + m.vx;
          ty = m.y + m.vy + 140;
        }
      } else {
        incomingCount++;
        closestDist = Math.min(closestDist, Math.hypot(m.x - p.x, m.y - p.y));
      }

      const curAng = Math.atan2(m.vy, m.vx);
      const wantAng = Math.atan2(ty - m.y, tx - m.x);
      let diff = wantAng - curAng;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxTurn = m.turnRate * dt;
      const nextAng = curAng + clamp(diff, -maxTurn, maxTurn);
      m.vx = Math.cos(nextAng) * m.speed;
      m.vy = Math.sin(nextAng) * m.speed;
      m.x += m.vx * dt;
      m.y += m.vy * dt;

      if ((this.tick & 1) === 0) {
        this.particles.spawnSmokePuff(m.x, m.y, -m.vx * 0.15, -m.vy * 0.15, true);
      }

      // Hit decoy flare -> harmless mid-air explosion!
      if (m.decoyed && m.targetFlare && Math.hypot(m.x - m.targetFlare.x, m.y - m.targetFlare.y) < 16) {
        this.particles.spawnExplosion(m.x, m.y, 0.9);
        this.audio.playExplosion(0.75);
        this.homingMissiles.splice(i, 1);
        continue;
      }

      // Hit AH-1W (forgiving arcade hurtbox)
      if (!m.decoyed && Math.abs(m.x - p.x) < 22 && Math.abs(m.y - p.y) < 13) {
        this.damagePlayer(15);
        this.particles.spawnExplosion(m.x, m.y, 1.15);
        this.homingMissiles.splice(i, 1);
        continue;
      }

      if (m.life <= 0 || m.y > GROUND_Y + 6 || m.x < -30 || m.x > GAME_W + 40) {
        this.particles.spawnExplosion(m.x, Math.min(m.y, GROUND_Y + 2), 0.7);
        this.homingMissiles.splice(i, 1);
      }
    }

    // Lock-on Audio & HUD State
    this.activeLock.locked = anyLocking;
    this.activeLock.incomingCount = incomingCount;
    this.activeLock.progress = maxLockProg;
    if (anyLocking || incomingCount > 0) {
      const urgency = incomingCount > 0 ? clamp(1 - closestDist / 380, 0.35, 1.0) : maxLockProg * 0.7;
      this.audio.playLockWarning(urgency);
    }

    // Update Parachute Supply Crates
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.phase += dt * 2.6;
      pk.baseX -= this.scrollSpeed * 0.22 * dt;
      pk.x = pk.baseX + Math.sin(pk.phase) * 14;
      pk.y += 28 * dt;
      pk.sprite.setPosition(Math.round(pk.x), Math.round(pk.y));

      if (Math.abs(pk.x - p.x) < 48 && Math.abs(pk.y - p.y) < 36) {
        if (pk.kind === 'repair') {
          p.hp = Math.min(p.maxHp, p.hp + 50);
          this.showBanner('緊急維修！機體裝甲回復', C.HUD_BRIGHT, 1.8);
          this.particles.spawnFloater(p.x, p.y - 24, '+50 HP', C.HUD_BRIGHT);
          this.audio.playPickup(true);
        } else {
          p.rockets = Math.min(p.maxRockets, p.rockets + 8);
          p.flares = Math.min(p.maxFlares, p.flares + 3);
          p.heat = Math.max(0, p.heat - 55);
          p.overheated = false;
          this.showBanner('彈藥補給！火箭與誘餌補充', C.FIRE_YELLOW, 1.8);
          this.particles.spawnFloater(p.x, p.y - 24, '+AMMO', C.FIRE_YELLOW);
          this.audio.playPickup(false);
        }
        pk.sprite.destroy();
        this.pickups.splice(i, 1);
        continue;
      }

      if (pk.y > GROUND_Y + 6 || pk.x < -30) {
        pk.sprite.destroy();
        this.pickups.splice(i, 1);
      }
    }

    // Update Particles & Shell Casings
    this.particles.update(dt, this.scrollSpeed);
  }

  renderCanvases() {
    // 1. Render parallax desert twilight backdrop
    this.backdrop.draw(this.bgCtx, this.scrollX, this.tick, this.zone);
    this.bgTex.refresh();

    // 2. Render crisp pixel combat VFX & build stepped light list
    const ctx = this.fxCtx;
    ctx.clearRect(0, 0, GAME_W, GAME_H);
    this.lights.length = 0;

    // Player M197 20mm tracer bolts
    for (const b of this.playerBullets) {
      const ix = Math.round(b.x);
      const iy = Math.round(b.y);
      ctx.fillStyle = PALETTE_HEX[C.FIRE_ORANGE];
      ctx.fillRect(ix - 8, iy, 6, 2);
      ctx.fillStyle = PALETTE_HEX[C.FIRE_YELLOW];
      ctx.fillRect(ix - 2, iy, 5, 2);
      ctx.fillStyle = PALETTE_HEX[C.WHITE];
      ctx.fillRect(ix + 2, iy, 2, 2);
    }

    // Muzzle flash light
    if (this.player.muzzleFlashTimer > 0 && this.player.alive) {
      const m = this.player.getMuzzlePos();
      ctx.fillStyle = PALETTE_HEX[C.WHITE];
      ctx.fillRect(m.x, m.y - 2, 7, 4);
      ctx.fillStyle = PALETTE_HEX[C.FIRE_GOLD];
      ctx.fillRect(m.x + 6, m.y - 1, 5, 2);
      this.lights.push({ x: m.x + 4, y: m.y, rInner: 12, rMid: 26, rOuter: 42 });
    }

    // Player Hydra 70 Rockets
    for (const r of this.playerRockets) {
      const ix = Math.round(r.x);
      const iy = Math.round(r.y);
      ctx.fillStyle = PALETTE_HEX[C.FIRE_ORANGE];
      ctx.fillRect(ix - 10, iy - 1, 6, 3);
      ctx.fillStyle = PALETTE_HEX[C.FIRE_YELLOW];
      ctx.fillRect(ix - 5, iy - 1, 3, 3);
      ctx.fillStyle = PALETTE_HEX[C.OLIVE_PALE];
      ctx.fillRect(ix - 2, iy - 1, 7, 3);
      ctx.fillStyle = PALETTE_HEX[C.RED_ALERT];
      ctx.fillRect(ix + 5, iy, 2, 1);
      this.lights.push({ x: ix - 4, y: iy, rInner: 10, rMid: 22, rOuter: 34 });
    }

    // Enemy Bullets & Flak Shells
    for (const b of this.enemyBullets) {
      const ix = Math.round(b.x);
      const iy = Math.round(b.y);
      if (b.kind === 'flak') {
        ctx.fillStyle = PALETTE_HEX[C.RED_ALERT];
        ctx.fillRect(ix - 2, iy - 2, 5, 5);
        ctx.fillStyle = PALETTE_HEX[C.FIRE_YELLOW];
        ctx.fillRect(ix - 1, iy - 1, 3, 3);
      } else {
        ctx.fillStyle = PALETTE_HEX[C.RED_ALERT];
        ctx.fillRect(ix - 3, iy - 1, 7, 3);
        ctx.fillStyle = PALETTE_HEX[C.WHITE];
        ctx.fillRect(ix - 1, iy, 3, 1);
      }
    }

    // Homing SAM Missiles
    for (const m of this.homingMissiles) {
      const ix = Math.round(m.x);
      const iy = Math.round(m.y);
      ctx.fillStyle = PALETTE_HEX[C.FIRE_ORANGE];
      ctx.fillRect(ix - 3, iy - 3, 6, 6);
      ctx.fillStyle = PALETTE_HEX[m.decoyed ? C.CANOPY : C.RED_ALERT];
      ctx.fillRect(ix - 2, iy - 2, 5, 5);
      ctx.fillStyle = PALETTE_HEX[C.WHITE];
      ctx.fillRect(ix - 1, iy - 1, 3, 3);
      this.lights.push({ x: ix, y: iy, rInner: 10, rMid: 22, rOuter: 36 });
    }

    // Blazing Thermal Flares (bright stepped light + hot core!)
    for (const f of this.flares) {
      const ix = Math.round(f.x);
      const iy = Math.round(f.y);
      ctx.fillStyle = PALETTE_HEX[C.FIRE_ORANGE];
      ctx.fillRect(ix - 3, iy - 3, 6, 6);
      ctx.fillStyle = PALETTE_HEX[C.FIRE_YELLOW];
      ctx.fillRect(ix - 2, iy - 2, 4, 4);
      ctx.fillStyle = PALETTE_HEX[C.WHITE];
      ctx.fillRect(ix - 1, iy - 1, 2, 2);
      this.lights.push({ x: ix, y: iy, rInner: 16, rMid: 34, rOuter: 54 });
    }

    // Particles, shells & fire light contributions
    this.particles.draw(ctx);
    let fireLightBudget = 0;
    for (const pt of this.particles.particles) {
      if (pt.kind === 'fire' && pt.life / pt.maxLife > 0.55 && fireLightBudget < 5) {
        this.lights.push({ x: pt.x, y: pt.y, rInner: 16, rMid: 34, rOuter: 52 });
        fireLightBudget++;
      }
    }

    // Floating score / status popups (1-bit bitmap font!)
    for (const fl of this.particles.floaters) {
      drawPixelText(ctx, fl.text, Math.round(fl.x - 16), Math.round(fl.y), fl.colorIdx, 8, 1, C.VOID);
    }

    // Tactical Lock-On Reticle around AH-1W when locked by SAM!
    if ((this.activeLock.locked || this.activeLock.incomingCount > 0) && this.player.alive) {
      const px = Math.round(this.player.x);
      const py = Math.round(this.player.y);
      const r = this.activeLock.incomingCount > 0 ? 28 : Math.round(44 - this.activeLock.progress * 16);
      const col = ((this.tick >> 2) & 1) ? C.RED_ALERT : C.FIRE_YELLOW;
      ctx.fillStyle = PALETTE_HEX[col];
      // 4 crisp corner brackets
      ctx.fillRect(px - r, py - r, 8, 2);
      ctx.fillRect(px - r, py - r, 2, 8);
      ctx.fillRect(px + r - 8, py - r, 8, 2);
      ctx.fillRect(px + r - 2, py - r, 2, 8);
      ctx.fillRect(px - r, py + r - 2, 8, 2);
      ctx.fillRect(px - r, py + r - 8, 2, 8);
      ctx.fillRect(px + r - 8, py + r - 2, 8, 2);
      ctx.fillRect(px + r - 2, py + r - 8, 2, 8);
      drawPixelText(ctx, '飛彈鎖定！', px - 26, py - r - 14, col, 12, 1, C.VOID);
    }

    this.fxTex.refresh();
  }

  update(_time, delta) {
    const dt = Math.min(0.05, delta / 1000);
    this.acc += dt;
    while (this.acc >= FIXED_DT) {
      this.stepSimulation(FIXED_DT);
      this.acc -= FIXED_DT;
    }
    this.renderCanvases();
    this.syncTouchUI();
  }
}

// Desktop: strict 1x/2x/3x integer scaling (Principle 2).
// Mobile phones (<640w or <360h / touch portrait): preserve exact 16:9 pixelated fit.
function applyIntegerScale(canvas) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isTouch = document.body.classList.contains('touch-mode');
  const isPortrait = vh > vw;

  if (!isTouch && vw >= GAME_W && vh >= GAME_H) {
    const maxScale = Math.max(1, Math.min(Math.floor(vw / GAME_W), Math.floor(vh / GAME_H)));
    canvas.style.width = `${GAME_W * maxScale}px`;
    canvas.style.height = `${GAME_H * maxScale}px`;
    return;
  }

  // Fit 16:9 cleanly on phones (leave bottom room for touch deck in portrait)
  const availW = vw;
  const availH = isTouch && isPortrait ? Math.max(180, vh - 210) : vh;
  const scale = Math.min(availW / GAME_W, availH / GAME_H);
  canvas.style.width = `${Math.floor(GAME_W * scale)}px`;
  canvas.style.height = `${Math.floor(GAME_H * scale)}px`;
}

const config = {
  type: Phaser.CANVAS,
  parent: 'game-wrap',
  width: GAME_W,
  height: GAME_H,
  backgroundColor: '#080b14',
  pixelArt: true,
  antialias: false,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.NONE,
  },
  scene: [SuperCobraScene],
};

const game = new Phaser.Game(config);
game.events.once('ready', () => {
  applyIntegerScale(game.canvas);
  window.addEventListener('resize', () => applyIntegerScale(game.canvas));
  window.addEventListener('orientationchange', () => setTimeout(() => applyIntegerScale(game.canvas), 120));
});
