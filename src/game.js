// AH-1W SuperCobra V4.0: Story Campaign + Pre-Mission Hangar + COD Gunner TADS + Multi-Part Bosses + Cinematic Bloom
import * as THREE from '../lib/three.module.min.js';
import { MISSIONS, MISSION_ORDER, HANGAR_CONFIG, AIRCRAFT_CATALOG } from './missions.js';
import { createCobraCockpit, createShowcaseCobra, createShowcaseApache, applyShowcasePaint, createEnemyMesh, applyOpticsToObject } from './models.js';
import { BattlefieldWorld } from './world.js';
import { CinematicPostFX } from './postfx.js';
import { TacticalAudio } from './audio.js';
import { drawCockpitHUD } from './hud.js';

const DIFFICULTY = {
  casual: { name: '休閒', enemyHp: 0.70, enemyDmg: 0.38, enemyFireCd: 1.65, samSpeed: 0.72, maxSams: 1, playerHp: 360, regen: 7 },
  normal: { name: '適中', enemyHp: 0.84, enemyDmg: 0.55, enemyFireCd: 1.42, samSpeed: 0.80, maxSams: 1, playerHp: 280, regen: 5 },
  hard:   { name: '硬派', enemyHp: 1.08, enemyDmg: 0.95, enemyFireCd: 1.00, samSpeed: 1.00, maxSams: 2, playerHp: 200, regen: 0 },
};

const ENEMY_SPECS = {
  tank:          { label: '主戰車 MBT',    domain: 'ground', hp: 115, speed: 10, score: 250, credits: 65, fireCd: 3.6, fireType: 'shell', radius: 6.4 },
  aa:            { label: '防空砲車 ZSU',  domain: 'ground', hp: 90,  speed: 13, score: 220, credits: 60, fireCd: 2.6, fireType: 'flak',  radius: 6.0 },
  sam:           { label: '防空飛彈車 SAM', domain: 'ground', hp: 100, speed: 9,  score: 320, credits: 85, fireCd: 6.2, fireType: 'sam',   radius: 6.4 },
  depot:         { label: '燃料雷達站',    domain: 'ground', hp: 160, speed: 0,  score: 350, credits: 95, fireCd: 999, fireType: 'none',  radius: 9.0 },
  lcac:          { label: '氣墊登陸艇',    domain: 'naval',  hp: 115, speed: 20, score: 260, credits: 70, fireCd: 3.2, fireType: 'flak',  radius: 10.0 },
  boat:          { label: '飛彈快艇',      domain: 'naval',  hp: 110, speed: 22, score: 290, credits: 75, fireCd: 5.4, fireType: 'sam',   radius: 9.5 },
  frigate:       { label: '飛彈護衛艦',    domain: 'naval',  hp: 250, speed: 9,  score: 480, credits: 130, fireCd: 4.6, fireType: 'sam',  radius: 17.5 },
  heli:          { label: '武裝直升機',    domain: 'air',    hp: 105, speed: 28, score: 340, credits: 90, fireCd: 3.1, fireType: 'flak',  radius: 7.6 },
  jet:           { label: '攔截戰機',      domain: 'air',    hp: 90,  speed: 60, score: 400, credits: 105, fireCd: 4.2, fireType: 'sam',  radius: 8.2 },
  drone:         { label: '攻擊無人機',    domain: 'air',    hp: 48,  speed: 42, score: 180, credits: 55, fireCd: 3.0, fireType: 'flak',  radius: 5.4 },
  boss_fortress: { label: '移動式雷達防空要塞', domain: 'ground', hp: 1050, speed: 5,  score: 2500, credits: 450, fireCd: 2.7, fireType: 'boss_ground', radius: 20.0, isBoss: true },
  boss_carrier:  { label: '075級兩棲突擊艦',    domain: 'naval',  hp: 1280, speed: 4,  score: 3000, credits: 500, fireCd: 2.5, fireType: 'boss_sea',    radius: 37.0, isBoss: true },
  boss_gunship:  { label: '重裝空中武裝砲艇',   domain: 'air',    hp: 1180, speed: 20, score: 3500, credits: 550, fireCd: 2.4, fireType: 'boss_air',    radius: 18.0, isBoss: true },
};

const UPGRADES = [
  { id: 'repair',   name: '緊急機體搶修', desc: '立即修復 50% 裝甲並清除座艙警示', cost: 120 },
  { id: 'rearm',    name: '全武裝彈藥補給', desc: '火箭+16、地獄火+4、響尾蛇+4、熱誘餌+4', cost: 150 },
  { id: 'armor',    name: '複合裝甲補強', desc: '最大裝甲 +45 並同步修復 +45', cost: 220 },
  { id: 'cannon',   name: 'M197 散熱與穿甲彈', desc: '機砲傷害 +25%、過熱速率 -22%', cost: 240 },
  { id: 'ordnance', name: '重型飛彈掛架升級', desc: '地獄火/響尾蛇攜彈上限 +2 並立刻補滿', cost: 260 },
  { id: 'wingman',  name: '僚機編隊緊急充能', desc: '立即將 [G] 僚機支援充能至 100%', cost: 200 },
];

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

class SuperCobra3DGame {
  constructor() {
    this.canvas3d = document.getElementById('webgl-canvas');
    this.hudCanvas = document.getElementById('hud-canvas');
    this.hudCtx = this.hudCanvas.getContext('2d');

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas3d, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.25, 3200);
    this.scene.add(this.camera);

    // Build 3D First-Person AH-1W Cockpit attached to camera!
    this.cockpit = createCobraCockpit();
    this.camera.add(this.cockpit.root);

    this.world = new BattlefieldWorld(this.scene);
    this.postfx = new CinematicPostFX(this.renderer);
    this.audio = new TacticalAudio();

    // Shared projectile & particle geometries/materials for 60fps performance
    this.tracerGeo = new THREE.BoxGeometry(0.24, 0.24, 14.0);
    this.enemyBulletGeo = new THREE.SphereGeometry(0.8, 6, 6);
    this.rocketGeo = new THREE.CylinderGeometry(0.20, 0.24, 3.2, 6);
    this.rocketGeo.rotateX(Math.PI / 2);
    this.missileGeo = new THREE.CylinderGeometry(0.28, 0.32, 4.4, 8);
    this.missileGeo.rotateX(Math.PI / 2);
    this.flareGeo = new THREE.SphereGeometry(0.75, 6, 6);
    this.particleGeo = new THREE.DodecahedronGeometry(1.0, 0);
    this.ringGeo = new THREE.RingGeometry(0.7, 1.0, 20);
    this.ringGeo.rotateX(-Math.PI / 2);

    // Soft procedural volumetric cloud/smoke sprite texture (replaces blocky 3D dodecahedrons!)
    const sc = document.createElement('canvas');
    sc.width = 128; sc.height = 128;
    const sctx = sc.getContext('2d');
    const blobs = [
      [64, 64, 46, 0.55], [46, 54, 32, 0.42], [82, 58, 30, 0.40],
      [56, 80, 30, 0.38], [76, 76, 28, 0.36], [62, 44, 26, 0.35],
    ];
    for (const [bx, by, br, ba] of blobs) {
      const g = sctx.createRadialGradient(bx, by, 2, bx, by, br);
      g.addColorStop(0, `rgba(255,255,255,${ba})`);
      g.addColorStop(0.55, `rgba(235,235,235,${ba * 0.55})`);
      g.addColorStop(1, 'rgba(200,200,200,0)');
      sctx.fillStyle = g;
      sctx.fillRect(0, 0, 128, 128);
    }
    this.smokeTex = new THREE.CanvasTexture(sc);

    // Photorealistic Nano Banana AI Additive Fireball Explosion Sprite Texture!
    this.explosionTex = new THREE.TextureLoader().load('./assets/hd/fx_explosion.jpg');
    this.explosionTex.colorSpace = THREE.SRGBColorSpace;
    this.cockpitImgEl = document.getElementById('cockpit-img');

    this.shockwaves = [];
    this.fireSprites = [];
    this.popups = [];
    this.pendingSalvo = 0;
    this.salvoTimer = 0;

    // Glowing Emerald Hellfire Laser Designator Beam!
    const laserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.laserLine = new THREE.Line(
      laserGeo,
      new THREE.LineBasicMaterial({ color: 0x4dff88, transparent: true, opacity: 0.72 })
    );
    this.laserLine.visible = false;
    this.scene.add(this.laserLine);

    this.matTracerPlayer = new THREE.MeshBasicMaterial({ color: 0xffe066 });
    this.matTracerWingman = new THREE.MeshBasicMaterial({ color: 0x7df5ff });
    this.matEnemyFlak = new THREE.MeshBasicMaterial({ color: 0xff5533 });
    this.matRocket = new THREE.MeshBasicMaterial({ color: 0xffae33 });
    this.matHellfire = new THREE.MeshBasicMaterial({ color: 0xffdd55 });
    this.matSidewinder = new THREE.MeshBasicMaterial({ color: 0xe8f6ff });
    this.matEnemySam = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
    this.matFlare = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // Persistent Pilot Profile (localStorage: War Credits, Permanent Upgrade Tree, Saved Paint/Loadout & Mission Records!)
    this.profile = this.loadProfile();

    // Core Game State
    this.mode = 'menu'; // 'menu' | 'play' | 'paused' | 'upgrade' | 'victory' | 'gameover'
    this.selectedMissionId = 'canyon';
    this.difficultyKey = 'normal';
    this.hangar = this.profile.hangar;
    this.seatMode = 'pilot'; // 'pilot' | 'gunner'
    this.savedPilotOptics = 'day';
    this.mission = MISSIONS.canyon;
    this.optics = 'day';
    this.zoomed = false;
    this.explosionFlash = 0;
    this.time = 0;
    this.showcaseCobra = null;
    this.showcaseLight = null;

    // Collections
    this.enemies = [];
    this.projectiles = [];
    this.missiles = [];
    this.flares = [];
    this.particles = [];
    this.pickups = [];
    this.wingmen = [];
    this.flashLights = [];

    // Player & Mission State
    this.resetPlayerState();

    // Input State
    this.keys = {};
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.pointerLocked = false;
    this.mouseX = window.innerWidth * 0.5;
    this.mouseY = window.innerHeight * 0.5;
    this.touchInput = { moveX: 0, moveY: 0, climb: 0, fireGun: false };

    this.bindUI();
    this.bindInputs();
    this.onResize();
    window.addEventListener('resize', () => this.onResize());

    // Build initial menu background preview world + Live 3D AH-1W SuperCobra Turntable Showcase!
    this.world.build(MISSIONS.canyon);
    this.setupShowcaseHelicopter();
    this.enterMenuVisualState();

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  loadProfile() {
    const fallback = {
      bankCredits: 500,
      upgrades: { armor: 0, cannon: 0, ordnance: 0, fcs: 0, engine: 0, support: 0 },
      hangar: { aircraft: 'ah1w', cannon: 'standard', loadout: 'balanced', paint: 'roca602' },
      cleared: {},
      bestScores: {},
    };
    try {
      const raw = localStorage.getItem('ah1w_supercobra_profile_v45');
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      const loadedHangar = { ...fallback.hangar, ...(parsed.hangar || {}) };
      if (loadedHangar.paint === 'roca') loadedHangar.paint = 'roca602';
      return {
        bankCredits: typeof parsed.bankCredits === 'number' ? parsed.bankCredits : 500,
        upgrades: { ...fallback.upgrades, ...(parsed.upgrades || {}) },
        hangar: loadedHangar,
        cleared: parsed.cleared || {},
        bestScores: parsed.bestScores || {},
      };
    } catch (_) {
      return fallback;
    }
  }

  getActiveAircraft() {
    return AIRCRAFT_CATALOG[this.hangar.aircraft] || AIRCRAFT_CATALOG.ah1w;
  }

  saveProfile() {
    try {
      localStorage.setItem('ah1w_supercobra_profile_v45', JSON.stringify(this.profile));
    } catch (_) {}
  }

  setupShowcaseHelicopter() {
    // Replaced blocky Lego 3D showcase with Photorealistic Nano Banana Hero Aircraft Stage + Live Livery Filter!
    if (this.showcaseCobra) { this.scene.remove(this.showcaseCobra); this.showcaseCobra = null; }
    if (this.showcaseLight) { this.scene.remove(this.showcaseLight); this.showcaseLight = null; }
    this.updateHeroShowcaseVisual();
  }

  updateHeroShowcaseVisual() {
    const heroImg = document.getElementById('hero-aircraft-img');
    if (!heroImg) return;
    const ac = this.getActiveAircraft();
    const paint = HANGAR_CONFIG.paints.find((p) => p.id === this.hangar.paint) || HANGAR_CONFIG.paints[0];
    const targetSrc = ac.id === 'ah64e' ? './assets/hd/showcase_ah64e.png' : './assets/hd/showcase_ah1w.png';
    if (!heroImg.src.endsWith(targetSrc.replace('./', ''))) heroImg.src = targetSrc;

    // Authentic photorealistic livery color-grading filters for each of the 6 paints!
    const liveryFilters = {
      roca601: 'contrast(1.06) brightness(0.95) saturate(1.05)',
      roca602: 'contrast(1.05) brightness(1.02) saturate(0.96)',
      usmc:    'sepia(0.52) saturate(1.32) brightness(1.10) hue-rotate(-10deg) contrast(1.05)',
      stealth: 'brightness(0.64) contrast(1.26) saturate(0.32)',
      maritime:'hue-rotate(128deg) saturate(0.75) brightness(1.02) contrast(1.08)',
      crimson: 'sepia(0.45) hue-rotate(-48deg) saturate(2.35) brightness(0.95) contrast(1.12)',
    };
    const f = liveryFilters[paint.id] || 'contrast(1.05)';
    heroImg.style.filter = `${f} drop-shadow(0 28px 28px rgba(0, 0, 0, 0.78))`;
  }

  enterMenuVisualState() {
    this.cockpit.root.visible = false;
    const cl = document.getElementById('cockpit-layer');
    if (cl) cl.style.display = 'none';
    this.updateHeroShowcaseVisual();
  }

  getUpgradeCost(upDef) {
    const lv = this.profile.upgrades[upDef.id] || 0;
    return upDef.baseCost + lv * upDef.costStep;
  }

  computeCombinedStats() {
    const ac = this.getActiveAircraft();
    const diff = DIFFICULTY[this.difficultyKey] || DIFFICULTY.normal;
    const hCannon = HANGAR_CONFIG.cannons.find((c) => c.id === this.hangar.cannon) || HANGAR_CONFIG.cannons[0];
    const hLoad = HANGAR_CONFIG.loadouts.find((l) => l.id === this.hangar.loadout) || HANGAR_CONFIG.loadouts[0];
    const hPaint = HANGAR_CONFIG.paints.find((p) => p.id === this.hangar.paint) || HANGAR_CONFIG.paints[0];
    const u = this.profile.upgrades;

    return {
      aircraft: ac,
      maxHp: diff.playerHp + ac.hpBonus + hPaint.hpBonus + (u.armor || 0) * 40,
      cannonDmg: Math.round(ac.cannon.baseDmg * hCannon.dmgMult * (hPaint.dmgMult || 1) * (1 + (u.cannon || 0) * 0.12)),
      cannonCd: ac.cannon.baseCd * (hCannon.cdMult || 1),
      cannonSplash: ac.cannon.baseSplash + (hCannon.extraSplash || 0),
      cannonSound: ac.cannon.soundType,
      heatRate: Math.max(0.25, 0.62 * hCannon.heatMult * (1 - (u.cannon || 0) * 0.08)),
      rockets: Math.max(12, Math.round(ac.rocket.baseAmmo * (hLoad.rocketMult || 1)) + (u.ordnance || 0) * 10),
      rocketDmg: ac.rocket.dmg,
      rocketSplash: ac.rocket.splash,
      salvoCount: hLoad.salvoCount,
      hellfires: Math.max(4, ac.atgm.baseAmmo + (hLoad.atgmBonus || 0) + (u.ordnance || 0) * 2),
      atgmDmg: ac.atgm.dmg,
      atgmSplash: ac.atgm.splash,
      dualLongbow: !!ac.atgm.dualLongbow,
      laserGuided: !!ac.atgm.laserGuided,
      sidewinders: Math.max(4, ac.aam.baseAmmo + (hLoad.aamBonus || 0) + (u.ordnance || 0) * 2),
      aamDmg: ac.aam.dmg,
      aamSpeed: ac.aam.speed,
      aamTurn: ac.aam.turnRate,
      flares: 16 + hPaint.flareBonus + (u.fcs || 0) * 2,
      lockSpeedMult: (ac.lockMult || 1) * (hPaint.lockMult || 1) * (1 + (u.fcs || 0) * 0.20),
      speedMult: (ac.speedMult || 1) * (1 + (u.engine || 0) * 0.10),
      regenBonus: (u.support || 0) * 2,
      chargeMult: (hPaint.chargeMult || 1) * (1 + (u.support || 0) * 0.14),
      startCredits: 150 + (hPaint.startCredits || 0),
      paintTint: hPaint.cockpitTint || '',
      paintDef: hPaint,
    };
  }

  resetPlayerState() {
    const st = this.computeCombinedStats();
    const sp = this.mission.startPos || [0, 62, 340];
    const groundAtStart = this.world.getGroundY(sp[0], sp[2]);

    this.player = {
      pos: new THREE.Vector3(sp[0], Math.max(sp[1], groundAtStart + 18), sp[2]),
      vel: new THREE.Vector3(0, 0, 0),
      yaw: 0,
      pitch: -0.05,
      roll: 0,
      speed: 0,
      agl: 24,
      hp: st.maxHp,
      maxHp: st.maxHp,
      timeSinceHit: 99,
      heat: 0,
      overheated: false,
      cannonDmg: st.cannonDmg,
      cannonFireCd: st.cannonCd,
      cannonSplash: st.cannonSplash,
      cannonSound: st.cannonSound,
      heatRate: st.heatRate,
      cannonCd: 0,
      rockets: st.rockets,
      maxRockets: st.rockets,
      rocketDmg: st.rocketDmg,
      rocketSplash: st.rocketSplash,
      salvoCount: st.salvoCount,
      rocketCd: 0,
      hellfires: st.hellfires,
      maxHellfires: st.hellfires,
      atgmDmg: st.atgmDmg,
      atgmSplash: st.atgmSplash,
      dualLongbow: st.dualLongbow,
      laserGuided: st.laserGuided,
      hellfireCd: 0,
      sidewinders: st.sidewinders,
      maxSidewinders: st.sidewinders,
      aamDmg: st.aamDmg,
      aamSpeed: st.aamSpeed,
      aamTurn: st.aamTurn,
      sidewinderCd: 0,
      flares: st.flares,
      maxFlares: st.flares,
      flareCd: 0,
      wingmanCharge: 75,
      chargeMult: st.chargeMult,
      lockSpeedMult: st.lockSpeedMult,
      speedMult: st.speedMult,
      regenBonus: st.regenBonus,
      paintTint: st.paintTint,
      activeWeapon: 'cannon',
      invuln: 0,
    };

    // Match overhead 3D rotor blade count + EXCLUSIVE Photorealistic Cockpit PNG (AH-1W vs AH-64E Apache!)
    if (this.cockpit.crossBlades) {
      this.cockpit.crossBlades.visible = st.aircraft.rotorBlades === 4;
    }
    if (this.cockpitImgEl) {
      this.cockpitImgEl.src = st.aircraft.id === 'ah64e' ? './assets/hd/cockpit_ah64e.png' : './assets/hd/cockpit_ah1w.png';
    }
    this.syncWeaponDockLabels();

    this.seatMode = 'pilot';
    if (this.showcaseCobra) this.showcaseCobra.visible = false;
    if (this.showcaseLight) this.showcaseLight.visible = false;
    this.cockpit.root.visible = true;
    const cl = document.getElementById('cockpit-layer');
    if (cl) cl.style.display = 'block';

    this.missionState = {
      code: this.mission.code,
      missionName: this.mission.name,
      phaseIndex: 0,
      phaseTitle: '',
      progressText: '',
      phaseKills: 0,
      endlessWave: 1,
      score: 0,
      credits: st.startCredits,
      earnedThisRun: 0,
      kills: 0,
      combo: 0,
      maxCombo: 0,
      comboTimer: 0,
      flaresEvaded: 0,
    };

    this.boss = null;
    this.bossSubsystems = [];
    this.currentWaypoint = null;
    this.waypointLabel = '';
    this.isCsarStage = false;
    this.csarProgress = 0;
    this.csarSmokeTimer = 0;
    this.spawnTimer = 1.4;
    this.supplyTimer = 22;
    this.eventTimer = 18;
    this.alliedFireTimer = 0.8;
    this.burnSmokeTimer = 0;
    this.lockedTarget = null;
    this.lockProgress = 0;
    this.radioMsg = { text: '', timer: 0 };
    this.weaponToast = { text: '', timer: 0 };
    this.popups = [];
    this.pendingSalvo = 0;
    this.salvoTimer = 0;
    this.hitMarkerTimer = 0;
    this.damageFlash = 0;
    this.damageAngle = 0;
    this.shake = 0;
    this.explosionFlash = 0;
    this.muzzleFlashTimer = 0;
    this.incomingWarning = 0;
    this.terrainWarn = false;
  }

  clearDynamicEntities() {
    const removeList = (arr) => {
      for (const item of arr) {
        if (item.mesh) this.scene.remove(item.mesh);
      }
      arr.length = 0;
    };
    removeList(this.enemies);
    removeList(this.projectiles);
    removeList(this.missiles);
    removeList(this.flares);
    removeList(this.particles);
    removeList(this.pickups);
    removeList(this.wingmen);
    removeList(this.shockwaves);
    removeList(this.fireSprites);
    for (const fl of this.flashLights) this.scene.remove(fl.light);
    this.flashLights.length = 0;
  }

  startMission(missionId) {
    this.selectedMissionId = missionId || this.selectedMissionId;
    this.mission = MISSIONS[this.selectedMissionId] || MISSIONS.canyon;

    this.audio.unlock();
    this.audio.startRotor();

    this.clearDynamicEntities();
    this.world.build(this.mission);
    this.resetPlayerState();

    this.zoomed = false;
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();
    this.setOptics(this.mission.defaultOptics || 'day', true);

    this.mode = 'play';
    document.body.classList.add('in-play');
    this.hideAllOverlays();
    document.getElementById('weapon-dock').classList.remove('hidden');
    this.updateWeaponDockUI();
    this.mouseX = window.innerWidth * 0.5;
    this.mouseY = window.innerHeight * 0.5;

    this.enterPhase(0);
    if (this.mission.endless) {
      for (let i = 0; i < 3; i++) this.spawnEnemyForCurrentPhase();
    }
  }

  enterPhase(idx) {
    this.isCsarStage = false;
    this.csarProgress = 0;
    this.currentWaypoint = null;
    this.world.setWaypoint(null);

    if (this.mission.endless) {
      const w = this.missionState.endlessWave;
      this.missionState.phaseKills = 0;
      this.missionState.phaseTitle = `無盡防衛：第 ${w} 波`;
      this.missionState.progressText = `波次目標：0 / ${6 + w * 2}`;
      this.showRadio(`OVERLORD：第 ${w} 波敵軍主力來襲！按 [TAB] 切砲手視角或 [B] 強化機體！`);
      return;
    }

    const stage = this.mission.stages[idx];
    if (!stage) {
      this.triggerVictory();
      return;
    }
    this.missionState.phaseIndex = idx;
    this.missionState.phaseKills = 0;
    this.missionState.phaseTitle = stage.title;
    // Dynamic callsign substitution: 阿帕契一號 for AH-64E, 眼鏡蛇一號 for AH-1W!
    const callsign = this.getActiveAircraft().id === 'ah64e' ? '阿帕契一號' : '眼鏡蛇一號';
    const shortCall = this.getActiveAircraft().id === 'ah64e' ? '阿帕契' : '眼鏡蛇';
    const localizedRadio = stage.radio.replace(/眼鏡蛇一號/g, callsign).replace(/眼鏡蛇/g, shortCall);
    this.showRadio(localizedRadio, 6.2);

    // Only render the tall 3D Waypoint Light Beam during Navigation (launch) & Rescue (csar) stages so it never clutters combat!
    if (stage.waypoint && (stage.type === 'launch' || stage.type === 'csar')) {
      this.currentWaypoint = new THREE.Vector3(...stage.waypoint);
      this.waypointLabel = stage.type === 'csar' ? '飛官求救點 CSAR' : '戰區航點 WP1';
      this.isCsarStage = stage.type === 'csar';
      this.world.setWaypoint(stage.waypoint, this.isCsarStage);
    } else {
      this.currentWaypoint = null;
      this.isCsarStage = false;
      this.world.setWaypoint(null);
    }

    if (stage.type === 'launch') {
      this.missionState.progressText = '目標：飛向北方藍色航點光柱 (WP1)';
      if (stage.spawnOnStart) {
        stage.spawnOnStart.forEach((t, k) => {
          const z = 140 - k * 45;
          const x = (k % 2 === 0 ? -75 : 75);
          this.spawnEnemy(t, { x, y: t === 'drone' ? 75 : this.world.getGroundY(x, z), z });
        });
      }
    } else if (stage.type === 'ambush') {
      this.missionState.progressText = `伏擊進度：0 / ${stage.quota}`;
      // Spawn dramatic convoy directly ON TOP of the raised bridge roadway (z = -40, y = 25.7) or open strait channel!
      for (let i = 0; i < 4; i++) {
        const pick = stage.pool[i % stage.pool.length];
        const bx = -120 + i * 80;
        const isAir = (pick === 'heli' || pick === 'jet' || pick === 'drone');
        const bz = (this.mission.environment === 'strait' || isAir) ? (stage.waypoint[2] + (Math.random() - 0.5) * 40) : -40;
        const by = isAir ? 78 : (this.mission.environment === 'strait' ? 0 : this.world.getGroundY(bx, bz));
        this.spawnEnemy(pick, { x: bx, y: by, z: bz });
      }
    } else if (stage.type === 'csar') {
      this.missionState.progressText = '目標：飛至綠色煙霧區低空懸停 3 秒救援飛官';
      this.addPopup('★ 突發救援：墜機飛官 CSAR!', window.innerWidth * 0.5, window.innerHeight * 0.34, '#3dff8b', true);
      if (stage.ambushPool) {
        stage.ambushPool.forEach((t, k) => {
          const ax = stage.waypoint[0] + (k - 1) * 75;
          const az = stage.waypoint[2] - 45;
          const ay = (t === 'heli' || t === 'drone') ? 75 : (this.mission.environment === 'strait' ? 0 : this.world.getGroundY(ax, az));
          this.spawnEnemy(t, { x: ax, y: ay, z: az });
        });
      }
    } else if (stage.type === 'boss') {
      this.missionState.progressText = '主要目標：逐一破壞 BOSS 部位並擊毀核心！';
      this.spawnBoss(stage.boss, stage.waypoint);
    }
  }

  // Dual-Seat Switch: Pilot 3D Cockpit <-> COD-Style Front-Seat TADS FLIR Gunner Turret!
  toggleSeatMode() {
    if (this.mode !== 'play') return;
    const cl = document.getElementById('cockpit-layer');
    if (this.seatMode === 'pilot') {
      this.seatMode = 'gunner';
      this.savedPilotOptics = this.optics;
      this.cockpit.root.visible = false;
      if (cl) cl.style.display = 'none';
      this.setOptics('flir', true);
      this.camera.fov = this.zoomed ? 22 : 42;
      this.camera.updateProjectionMatrix();
      this.showRadio('前座砲手席：TADS 熱顯像轉塔啟動！直升機已切換【自動盤旋巡航】，專心精準獵殺！', 4.2);
      this.addPopup('▶ COD 砲手 TADS 熱顯像視角', window.innerWidth * 0.5, window.innerHeight * 0.34, '#eaf6ff', true);
    } else {
      this.seatMode = 'pilot';
      this.cockpit.root.visible = true;
      if (cl) cl.style.display = 'block';
      this.setOptics(this.savedPilotOptics || 'day', true);
      this.camera.fov = this.zoomed ? 28 : 68;
      this.camera.updateProjectionMatrix();
      // Gently normalize pitch back toward level flight when returning from downward-angled Gunner TADS!
      this.player.pitch = THREE.MathUtils.clamp(this.player.pitch, -0.18, 0.15);
      this.showRadio('後座駕駛席：已切回飛行員第一人稱座艙操控！', 2.8);
    }
    const sb = document.getElementById('wd-seat');
    if (sb) sb.classList.toggle('ready', this.seatMode === 'gunner');
  }

  showRadio(text, duration = 5.5) {
    this.radioMsg.text = text;
    this.radioMsg.timer = duration;
    this.audio.playRadioBeep();
  }

  setOptics(mode, silent = false) {
    this.optics = mode;
    this.world.setOptics(mode);
    for (const e of this.enemies) applyOpticsToObject(e.mesh, mode);
    for (const p of this.pickups) applyOpticsToObject(p.mesh, mode);
    for (const w of this.wingmen) applyOpticsToObject(w.mesh, mode);
    if (!silent) {
      const names = { day: 'DAY 正常光學模式', flir: 'FLIR 白熱紅外線熱顯像', nvg: 'NVG 軍規夜視鏡模式' };
      this.showRadio(`航電系統：已切換至 ${names[mode]}`, 2.6);
    }
    const optBtn = document.getElementById('btn-optics');
    if (optBtn) optBtn.textContent = `光學:${mode.toUpperCase()}`;
  }

  cycleOptics() {
    const order = ['day', 'flir', 'nvg'];
    const next = order[(order.indexOf(this.optics) + 1) % order.length];
    this.setOptics(next);
  }

  toggleZoom() {
    this.zoomed = !this.zoomed;
    if (this.seatMode === 'gunner') {
      this.camera.fov = this.zoomed ? 20 : 42;
    } else {
      this.camera.fov = this.zoomed ? 28 : 68;
    }
    this.camera.updateProjectionMatrix();
    this.audio.playRadioBeep();
  }

  syncWeaponDockLabels() {
    const ac = this.getActiveAircraft();
    const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    set('wd-k-cannon', ac.id === 'ah64e' ? '[1] 鏈砲' : '[1] 機砲');
    set('wd-n-cannon', ac.cannon.shortName);
    set('wd-k-hydra', ac.rocket.tag);
    set('wd-n-hydra', ac.rocket.shortName);
    set('wd-k-hellfire', ac.atgm.tag);
    set('wd-n-hellfire', ac.atgm.shortName);
    set('wd-k-sidewinder', ac.aam.tag);
    set('wd-n-sidewinder', ac.aam.shortName);
  }

  selectWeapon(wId) {
    this.player.activeWeapon = wId;
    this.lockedTarget = null;
    this.lockProgress = 0;
    this.audio.playRadioBeep();
    const ac = this.getActiveAircraft();
    const names = {
      cannon: `▶ [1] ${ac.cannon.fullName}`,
      hydra: `▶ [2] ${ac.rocket.fullName} (x${this.player.rockets})`,
      hellfire: `▶ [3] ${ac.atgm.fullName} (x${this.player.hellfires})`,
      sidewinder: `▶ [4] ${ac.aam.fullName} (x${this.player.sidewinders})`,
    };
    this.weaponToast = { text: names[wId] || '', timer: 1.5 };
    this.updateWeaponDockUI();
    this.updateTouchBadges();
  }

  updateWeaponDockUI() {
    const p = this.player;
    const slots = document.querySelectorAll('.wd-slot');
    slots.forEach((btn) => {
      const id = btn.dataset.weapon;
      btn.classList.toggle('active', id === p.activeWeapon);
      const countEl = btn.querySelector('.wd-ammo');
      if (!countEl) return;
      if (id === 'cannon') countEl.textContent = p.overheated ? '過熱' : `${Math.round(p.heat)}%`;
      else if (id === 'hydra') countEl.textContent = `x${p.rockets}`;
      else if (id === 'hellfire') countEl.textContent = `x${p.hellfires}`;
      else if (id === 'sidewinder') countEl.textContent = `x${p.sidewinders}`;
    });
    const flBadge = document.getElementById('wd-flare-count');
    if (flBadge) flBadge.textContent = `x${p.flares}`;
    const wmBtn = document.getElementById('wd-wingman');
    if (wmBtn) {
      wmBtn.classList.toggle('ready', p.wingmanCharge >= 100);
      const wc = document.getElementById('wd-wingman-pct');
      if (wc) wc.textContent = p.wingmanCharge >= 100 ? 'READY' : `${Math.floor(p.wingmanCharge)}%`;
    }
  }

  cycleWeapon(dir = 1) {
    const order = ['cannon', 'hydra', 'hellfire', 'sidewinder'];
    const idx = order.indexOf(this.player.activeWeapon);
    const next = order[(idx + dir + order.length) % order.length];
    this.selectWeapon(next);
  }

  // ============================================================
  // SPAWNING ENEMIES, BOSSES, SUPPLIES & WINGMEN
  // ============================================================
  spawnEnemy(type, customPos = null) {
    const spec = ENEMY_SPECS[type];
    if (!spec) return null;

    const mesh = createEnemyMesh(type);
    applyOpticsToObject(mesh, this.optics);

    let x, y, z;
    if (customPos) {
      ({ x, y, z } = customPos);
    } else {
      // Closer, dramatic engagement distances (150m-310m) so photorealistic units fill the windshield!
      const spread = (Math.random() - 0.5) * 1.25;
      const dist = spec.isBoss ? 340 : (155 + Math.random() * 175);
      const heading = this.player.yaw + spread;
      x = THREE.MathUtils.clamp(this.player.pos.x - Math.sin(heading) * dist, -580, 580);
      z = THREE.MathUtils.clamp(this.player.pos.z - Math.cos(heading) * dist, -580, 580);

      if (spec.domain === 'naval') {
        x = THREE.MathUtils.clamp(x, -230, 230);
        y = 0;
      } else if (spec.domain === 'ground') {
        y = this.world.getGroundY(x, z);
      } else {
        y = Math.max(this.world.getGroundY(x, z) + 38, 62 + Math.random() * 68);
      }
    }

    mesh.position.set(x, y, z);
    this.scene.add(mesh);

    const diff = DIFFICULTY[this.difficultyKey] || DIFFICULTY.normal;
    const scaleBoost = (this.mission.endless ? (1 + (this.missionState.endlessWave - 1) * 0.14) : 1) * diff.enemyHp;
    const enemy = {
      type,
      label: spec.label,
      domain: spec.domain,
      isBoss: !!spec.isBoss,
      mesh,
      hp: Math.round(spec.hp * scaleBoost),
      maxHp: Math.round(spec.hp * scaleBoost),
      speed: spec.speed,
      score: spec.score,
      credits: spec.credits,
      radius: spec.radius,
      fireType: spec.fireType,
      fireCd: spec.fireCd * diff.enemyFireCd * (0.7 + Math.random() * 0.5),
      baseFireCd: spec.fireCd * diff.enemyFireCd,
      vel: new THREE.Vector3(),
      orbitDir: Math.random() > 0.5 ? 1 : -1,
      alive: true,
      dying: false,
      deathTimer: 0,
      enraged: false,
      isHvt: false,
      screen: null,
      leadScreen: null,
    };
    this.enemies.push(enemy);
    return enemy;
  }

  spawnEnemyForCurrentPhase() {
    if (this.mission.endless) {
      const w = this.missionState.endlessWave;
      const pool = w === 1
        ? ['tank', 'aa', 'drone', 'sam']
        : ['tank', 'aa', 'sam', 'heli', 'jet', 'drone', 'depot'];
      const pick = pool[Math.floor(Math.random() * pool.length)];
      this.spawnEnemy(pick);
      return;
    }

    const stage = this.mission.stages[this.missionState.phaseIndex];
    if (!stage) return;
    const pool = stage.type === 'boss' ? stage.escortPool : (stage.pool || stage.ambushPool);
    if (!pool || pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    this.spawnEnemy(pick);
  }

  spawnBoss(bossType, atWaypoint = null) {
    let customPos = null;
    if (atWaypoint) {
      const [bx, by, bz] = atWaypoint;
      const spec = ENEMY_SPECS[bossType];
      customPos = {
        x: bx,
        y: spec.domain === 'naval' ? 0 : (spec.domain === 'air' ? 92 : this.world.getGroundY(bx, bz)),
        z: bz,
      };
    }
    const boss = this.spawnEnemy(bossType, customPos);
    if (!boss) return;
    this.boss = boss;
    this.bossSubsystems = [];
    const defs = boss.mesh.userData.subsystemsDef || [];
    for (const d of defs) {
      this.bossSubsystems.push({
        id: d.id,
        label: d.label,
        role: d.role,
        offset: new THREE.Vector3(...d.offset),
        worldPos: new THREE.Vector3(),
        radius: d.radius,
        hp: d.hp,
        maxHp: d.hp,
        alive: true,
        screen: null,
      });
    }
    this.audio.playExplosion(1.2);
  }

  spawnSupplyDrop(kind = null, atPos = null) {
    const k = kind || (this.player.hp < this.player.maxHp * 0.65 ? 'repair' : 'ammo');
    const mesh = createEnemyMesh(k === 'repair' ? 'supply_repair' : 'supply_ammo');
    applyOpticsToObject(mesh, this.optics);
    if (atPos) {
      mesh.position.set(atPos.x, atPos.y + 42, atPos.z);
    } else {
      const dist = 170 + Math.random() * 140;
      const ang = this.player.yaw + (Math.random() - 0.5) * 0.7;
      const x = THREE.MathUtils.clamp(this.player.pos.x - Math.sin(ang) * dist, -500, 500);
      const z = THREE.MathUtils.clamp(this.player.pos.z - Math.cos(ang) * dist, -500, 500);
      const gy = this.world.getGroundY(x, z);
      mesh.position.set(x, gy + 85, z);
    }
    this.scene.add(mesh);
    this.pickups.push({ kind: k, mesh, alive: true, life: 42, screen: null });
    this.showRadio(`後勤空投：前方投放【${k === 'repair' ? '裝甲維修箱' : '全武裝彈藥箱'}】，飛近或射擊即可回收！`, 4.0);
  }

  // F-16V Supersonic Twin-Jet Carpet Bombing Airstrike! ([G])
  callWingmen() {
    if (this.player.wingmanCharge < 100) {
      this.showRadio(`F-16V 空襲支援尚未就緒（目前 ${Math.floor(this.player.wingmanCharge)}%）`, 2.2);
      return;
    }
    this.player.wingmanCharge = 0;
    this.audio.playWingmanFlyby();
    this.showRadio('VIPER-1 / VIPER-2 (F-16V)：雙機音爆進場！展開地毯式集束轟炸！', 5.0);
    this.addPopup('★ F-16V 雙機地毯式轟炸支援！', window.innerWidth * 0.5, window.innerHeight * 0.34, '#5ce1ff', true);

    const fwd = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
    const right = new THREE.Vector3(Math.cos(this.player.yaw), 0, -Math.sin(this.player.yaw));

    [-1, 1].forEach((side) => {
      const mesh = createEnemyMesh('jet');
      applyOpticsToObject(mesh, this.optics);
      const startPos = this.player.pos.clone()
        .addScaledVector(fwd, -55)
        .addScaledVector(right, side * 34)
        .add(new THREE.Vector3(0, 26, 0));
      mesh.position.copy(startPos);
      mesh.rotation.y = this.player.yaw + Math.PI;
      this.scene.add(mesh);
      this.wingmen.push({
        mesh,
        vel: fwd.clone().multiplyScalar(145),
        life: 6.5,
        fireCd: 0.14,
        bombCd: 0.32,
        alive: true,
      });
    });
  }

  addPopup(text, x, y, color = '#ffe066', big = false) {
    this.popups.push({ text, x, y, color, big, life: 1.5, maxLife: 1.5 });
  }

  triggerDynamicEvent() {
    if (this.enemies.some((e) => e.alive && e.isHvt)) return;
    const isAce = Math.random() < 0.5;
    if (isAce) {
      const ace = this.spawnEnemy('heli');
      if (ace) {
        ace.isHvt = true;
        ace.label = '王牌『黑曼巴』';
        ace.hp = Math.round(ace.hp * 2.0);
        ace.maxHp = ace.hp;
        ace.score = 900;
        ace.credits = 260;
        this.showRadio('敵軍王牌『黑曼巴』：眼鏡蛇，來單挑吧！（擊破獲得高額戰功＋滿血獎勵）', 5.2);
      }
    } else {
      const hvt = this.spawnEnemy(this.mission.environment === 'strait' ? 'frigate' : 'depot');
      if (hvt) {
        hvt.isHvt = true;
        hvt.label = '高價值指揮補給艦/站';
        hvt.score = 800;
        hvt.credits = 240;
        this.showRadio('OVERLORD：突發任務！發現高價值敵軍指揮目標（金色標記），擊破可獲海量點數與連鎖爆破！', 5.2);
      }
    }
  }

  // ============================================================
  // ZERO-DELAY PINPOINT AIMING ("瞄哪打哪") & PLAYER WEAPONS
  // ============================================================
  getReticleRay() {
    const isTouch = document.body.classList.contains('touch-mode');
    const rx = (this.pointerLocked || isTouch) ? window.innerWidth * 0.5 : this.mouseX;
    const ry = (this.pointerLocked || isTouch) ? window.innerHeight * 0.5 : this.mouseY;
    const ndcX = (rx / window.innerWidth) * 2 - 1;
    const ndcY = -(ry / window.innerHeight) * 2 + 1;
    const worldPt = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(this.camera);
    const dir = worldPt.sub(this.camera.position).normalize();
    return { origin: this.camera.position.clone(), dir, rx, ry };
  }

  getExactAimPointAndTarget(assistPx = 38) {
    const ray = this.getReticleRay();
    // 1. Check direct ray-to-enemy-sphere intersection (pinpoint "瞄哪打哪"!)
    let hitEnemy = null;
    let bestT = 1100;
    let hitPoint = null;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const toE = _v1.copy(e.mesh.position).sub(ray.origin);
      const t = toE.dot(ray.dir);
      if (t <= 4 || t > bestT) continue;
      const closestPt = _v2.copy(ray.origin).addScaledVector(ray.dir, t);
      const perpDist = closestPt.distanceTo(e.mesh.position);
      // Generous pinpoint hit sphere scaled subtly with distance so distant targets feel super crisp!
      const hitRadius = e.radius + Math.min(8.5, t * 0.018);
      if (perpDist <= hitRadius) {
        bestT = t;
        hitEnemy = e;
        hitPoint = closestPt.clone();
      }
    }

    // 2. Fallback soft magnetic assist in touch mode or near crosshair
    if (!hitEnemy) {
      let bestScreenD = assistPx;
      for (const e of this.enemies) {
        if (!e.alive || !e.screen || !e.screen.inFront || e.screen.dist > 820) continue;
        const d = Math.hypot(e.screen.x - ray.rx, e.screen.y - ray.ry);
        if (d < bestScreenD) {
          bestScreenD = d;
          hitEnemy = e;
          hitPoint = e.mesh.position.clone();
        }
      }
    }

    if (hitPoint) {
      return { point: hitPoint, enemy: hitEnemy, ray };
    }

    // 3. Raymarch to terrain surface or 550m convergence point so projectiles ALWAYS converge on exact crosshair!
    let pt = ray.origin.clone().addScaledVector(ray.dir, 550);
    for (let t = 25; t <= 700; t += 20) {
      const tx = ray.origin.x + ray.dir.x * t;
      const ty = ray.origin.y + ray.dir.y * t;
      const tz = ray.origin.z + ray.dir.z * t;
      const gy = this.world.getGroundY(tx, tz);
      if (ty <= gy) {
        pt.set(tx, gy, tz);
        break;
      }
    }
    return { point: pt, enemy: null, ray };
  }

  fireCannon() {
    const p = this.player;
    if (p.overheated || p.cannonCd > 0) return;

    p.cannonCd = p.cannonFireCd || 0.075;
    p.heat = Math.min(100, p.heat + 2.9 * p.heatRate);
    if (p.heat >= 100) {
      p.overheated = true;
      this.audio.playOverheat();
    }

    const isTouch = document.body.classList.contains('touch-mode');
    const aim = this.getExactAimPointAndTarget(isTouch ? 72 : 34);

    // Muzzle origin at visible 3D chin cannon tip
    const muzzleWorld = new THREE.Vector3(0, -0.62, -2.9).applyMatrix4(this.camera.matrixWorld);
    const shotDir = aim.point.clone().sub(muzzleWorld).normalize();

    // ZERO-DELAY INSTANT HIT ("瞄哪打哪") — checks Boss Subsystems FIRST for precision part sniping!
    const hitSub = this.checkBossSubsystemHit(aim.ray.rx, aim.ray.ry, 38);
    if (hitSub) {
      this.damageBossSubsystem(hitSub, p.cannonDmg, hitSub.worldPos);
    } else if (aim.enemy && aim.enemy.alive) {
      this.damageEnemy(aim.enemy, p.cannonDmg, aim.point);
      if (p.cannonSplash > 0) {
        this.applySplashDamage(aim.point, p.cannonSplash, p.cannonDmg * 0.45);
      }
    } else {
      for (const pk of this.pickups) {
        if (!pk.alive || !pk.screen || !pk.screen.inFront) continue;
        if (Math.hypot(pk.screen.x - aim.ray.rx, pk.screen.y - aim.ray.ry) < 36) {
          this.collectSupply(pk);
          break;
        }
      }
    }

    // Spawn blazing-fast visual 20mm tracer streak straight from chin barrel to exact aim point!
    const distToHit = muzzleWorld.distanceTo(aim.point);
    const speed = 1180;
    const mesh = new THREE.Mesh(this.tracerGeo, this.matTracerPlayer);
    mesh.position.copy(muzzleWorld);
    mesh.lookAt(aim.point);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      vel: shotDir.multiplyScalar(speed),
      damage: 0, // Instant hit already applied above!
      visualOnly: true,
      fromEnemy: false,
      splash: 0,
      life: Math.min(0.65, distToHit / speed + 0.02),
      alive: true,
    });

    // Spin 3D rotary barrels + muzzle flash + aircraft-specific gun audio (M197 20mm vs M230 30mm Chain Gun!)
    if (this.cockpit.barrelGroup) this.cockpit.barrelGroup.rotation.z += 0.9;
    this.muzzleFlashTimer = 0.055;
    this.shake = Math.max(this.shake, p.cannonSound === 'm230' ? 0.14 : 0.09);
    if (p.cannonSound === 'm230') this.audio.playM230ChainGun(p.heat / 100);
    else this.audio.playCannon(p.heat / 100);
  }

  fireHydraRocket(fromSalvo = false) {
    const p = this.player;
    if (p.rockets <= 0 || (!fromSalvo && p.rocketCd > 0)) return;
    p.rockets--;
    if (!fromSalvo) {
      p.rocketCd = 0.42;
      // Trigger Hangar-configured salvo ripple (3 or 5 rockets!)
      this.pendingSalvo = Math.min((p.salvoCount || 3) - 1, p.rockets);
      this.salvoTimer = 0.08;
    }

    const isTouch = document.body.classList.contains('touch-mode');
    const aim = this.getExactAimPointAndTarget(isTouch ? 85 : 36);
    const side = (p.rockets % 2 === 0 ? -1 : 1) * 1.45;
    const origin = new THREE.Vector3(side, -0.75, -2.2).applyMatrix4(this.camera.matrixWorld);
    const dir = aim.point.clone().sub(origin).normalize();
    if (fromSalvo) {
      dir.x += (Math.random() - 0.5) * 0.015;
      dir.y += (Math.random() - 0.5) * 0.015;
      dir.normalize();
    }

    const mesh = new THREE.Mesh(this.rocketGeo, this.matRocket);
    mesh.position.copy(origin);
    mesh.lookAt(aim.point);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      vel: dir.multiplyScalar(430),
      damage: p.rocketDmg || 130,
      fromEnemy: false,
      splash: p.rocketSplash || 22,
      isRocket: true,
      smokeTimer: 0,
      life: 2.8,
      alive: true,
    });

    this.shake = Math.max(this.shake, 0.25);
    this.audio.playRocket();
    this.updateWeaponDockUI();
    this.updateTouchBadges();
  }

  fireHellfire() {
    const p = this.player;
    if (p.hellfires <= 0 || p.hellfireCd > 0) return;

    const aim = this.getExactAimPointAndTarget(120);
    const primaryTarget = (this.lockedTarget && this.lockedTarget.alive)
      ? this.lockedTarget
      : (aim.enemy || this.findNearestTargetToReticle(['ground', 'naval', 'air'], 200));

    // AH-64E Signature AN/APG-78 Longbow Dual Fire-and-Forget Ripple Launch!
    const shots = (p.dualLongbow && p.hellfires >= 2) ? 2 : 1;
    p.hellfireCd = p.dualLongbow ? 0.65 : 0.55;

    let secondTarget = primaryTarget;
    if (shots === 2) {
      const alt = this.enemies.find((e) => e.alive && !e.dying && e !== primaryTarget && e.screen && e.screen.inFront && e.screen.dist < 850);
      if (alt) secondTarget = alt;
      this.addPopup('★ AN/APG-78 長弓雙發射後不理！', window.innerWidth * 0.5, window.innerHeight * 0.36, '#5ce1ff', false);
    }

    for (let s = 0; s < shots; s++) {
      if (p.hellfires <= 0) break;
      p.hellfires--;
      const tgt = s === 0 ? primaryTarget : secondTarget;
      const side = (s === 0 ? -1.75 : 1.75);
      const origin = new THREE.Vector3(side, -0.85, -2.2).applyMatrix4(this.camera.matrixWorld);
      const aimPt = tgt ? tgt.mesh.position : aim.point;
      const dir = aimPt.clone().sub(origin).normalize();

      const mesh = new THREE.Mesh(this.missileGeo, this.matHellfire);
      mesh.position.copy(origin);
      mesh.lookAt(aimPt);
      this.scene.add(mesh);

      this.missiles.push({
        mesh,
        vel: dir.clone().multiplyScalar(295),
        speed: p.dualLongbow ? 360 : 330,
        turnRate: p.dualLongbow ? 9.2 : 7.5,
        target: tgt,
        damage: p.atgmDmg || 360,
        splash: p.atgmSplash || 28,
        fromEnemy: false,
        kind: 'hellfire',
        loftTimer: 0.16,
        smokeTimer: 0,
        life: 6.5,
        alive: true,
      });
    }

    this.shake = Math.max(this.shake, 0.36);
    this.audio.playMissileLaunch(true);
    this.updateWeaponDockUI();
    this.updateTouchBadges();
  }

  fireSidewinder() {
    const p = this.player;
    if (p.sidewinders <= 0 || p.sidewinderCd > 0) return;
    p.sidewinders--;
    p.sidewinderCd = 0.50;

    const aim = this.getExactAimPointAndTarget(130);
    const side = (p.sidewinders % 2 === 0 ? -1 : 1) * 2.1;
    const origin = new THREE.Vector3(side, -0.7, -2.2).applyMatrix4(this.camera.matrixWorld);
    const dir = aim.point.clone().sub(origin).normalize();

    const mesh = new THREE.Mesh(this.missileGeo, this.matSidewinder);
    mesh.position.copy(origin);
    mesh.lookAt(aim.point);
    this.scene.add(mesh);

    const target = (this.lockedTarget && this.lockedTarget.alive)
      ? this.lockedTarget
      : (aim.enemy || this.findNearestTargetToReticle(['air', 'ground', 'naval'], 220));

    this.missiles.push({
      mesh,
      vel: dir.clone().multiplyScalar(340),
      speed: p.aamSpeed || 390,
      turnRate: p.aamTurn || 9.0,
      target,
      damage: p.aamDmg || 320,
      splash: 20,
      fromEnemy: false,
      kind: 'sidewinder',
      loftTimer: 0,
      smokeTimer: 0,
      life: 6.0,
      alive: true,
    });

    this.shake = Math.max(this.shake, 0.3);
    this.audio.playMissileLaunch(false);
    this.updateWeaponDockUI();
    this.updateTouchBadges();
  }

  // INTUITIVE FIRING: Left click fires WHICHEVER weapon is currently selected!
  fireActiveWeapon() {
    const w = this.player.activeWeapon;
    if (w === 'hydra') this.fireHydraRocket();
    else if (w === 'hellfire') this.fireHellfire();
    else if (w === 'sidewinder') this.fireSidewinder();
    else this.fireCannon();
  }

  // Right click smart-combo: fires Hydra Rockets when on Cannon, or Cannon when on Rockets/Missiles!
  fireSecondary() {
    if (this.player.activeWeapon === 'cannon') this.fireHydraRocket();
    else this.fireCannon();
  }

  deployFlares() {
    const p = this.player;
    if (p.flares <= 0 || p.flareCd > 0) return;
    p.flares--;
    p.flareCd = 1.1;
    this.audio.playFlare();

    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(this.camera.quaternion);

    let firstFlare = null;
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(this.flareGeo, this.matFlare);
      const side = (i % 2 === 0 ? -1 : 1) * (1.8 + Math.random() * 1.4);
      mesh.position.copy(this.player.pos)
        .addScaledVector(right, side)
        .addScaledVector(back, 4 + i * 2)
        .add(new THREE.Vector3(0, -1.5, 0));
      this.scene.add(mesh);
      const vel = this.player.vel.clone()
        .multiplyScalar(0.35)
        .addScaledVector(right, side * 12)
        .addScaledVector(back, 16)
        .add(new THREE.Vector3(0, -10 - Math.random() * 6, 0));
      const fl = { mesh, vel, life: 3.4, smokeTimer: 0, alive: true };
      this.flares.push(fl);
      if (!firstFlare) firstFlare = fl;
    }

    // Decoy all incoming enemy homing missiles!
    let decoyed = 0;
    for (const m of this.missiles) {
      if (m.alive && m.fromEnemy && !m.decoyed) {
        m.decoyed = true;
        m.targetFlare = firstFlare;
        decoyed++;
      }
    }
    if (decoyed > 0) {
      this.missionState.flaresEvaded += decoyed;
      this.missionState.credits += decoyed * 35;
      this.missionState.score += decoyed * 150;
      this.showRadio(`反制成功！熱誘餌彈成功誘騙 ${decoyed} 枚追蹤防空飛彈 (+${decoyed * 35} PT)`, 3.0);
    }
    this.updateTouchBadges();
  }

  // ============================================================
  // EXPLOSIONS & 3D PARTICLES
  // ============================================================
  // Soft volumetric cloud / smoke / sea-spray billboard sprite (zero ugly polygons!)
  spawnParticle(pos, vel, colorHex, scale, life, grow = 1.6, gravity = 0) {
    if (this.particles.length > 260) return;
    const mat = new THREE.SpriteMaterial({
      map: this.smokeTex,
      color: this.optics === 'flir' ? 0xffffff : (this.optics === 'nvg' ? 0xaaffbe : colorHex),
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const mesh = new THREE.Sprite(mat);
    mesh.position.copy(pos);
    const initS = scale * 3.2;
    mesh.scale.set(initS, initS, 1);
    this.scene.add(mesh);
    this.particles.push({ mesh, vel, life, maxLife: life, scale: initS, grow, gravity, alive: true });
  }

  spawnExplosion(pos, scale = 1.0) {
    this.audio.playExplosion(scale);

    // 1. Hollywood-grade Nano Banana Additive Fireball Sprites (layered expanding blaze!)
    for (let k = 0; k < 2; k++) {
      const mat = new THREE.SpriteMaterial({
        map: this.explosionTex,
        color: this.optics === 'flir' ? 0xffffff : (this.optics === 'nvg' ? 0xb8ffcb : 0xffffff),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 1.0,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 4 * scale, (2 + k * 3.5) * scale, (Math.random() - 0.5) * 4 * scale));
      const baseSize = (16 + k * 7) * scale;
      sp.scale.set(baseSize, baseSize, 1);
      this.scene.add(sp);
      this.fireSprites.push({
        mesh: sp,
        vel: new THREE.Vector3(0, (6 + k * 5) * scale, 0),
        baseSize,
        grow: 1.65,
        life: 0.65 + k * 0.25,
        maxLife: 0.65 + k * 0.25,
      });
    }

    // 2. Flying incandescent sparks & billowing dark smoke plume
    const sparkCount = Math.min(12, Math.round(5 * scale));
    for (let i = 0; i < sparkCount; i++) {
      const v = new THREE.Vector3(
        (Math.random() - 0.5) * 44 * scale,
        (Math.random() * 28 + 6) * scale,
        (Math.random() - 0.5) * 44 * scale
      );
      this.spawnParticle(pos, v, 0xffd066, (0.6 + Math.random() * 0.7) * scale, 0.55 + Math.random() * 0.3, 0.4, -22);
    }
    for (let i = 0; i < Math.round(5 * scale); i++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 14, 14 + Math.random() * 14, (Math.random() - 0.5) * 14);
      this.spawnParticle(pos, v, 0x26282e, (2.2 + Math.random() * 1.8) * scale, 1.15 + Math.random() * 0.5, 2.6 * scale, 0);
    }

    // 3. Expanding shockwave ring + dynamic 3D light flash!
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const ringMesh = new THREE.Mesh(this.ringGeo, ringMat);
    ringMesh.position.copy(pos).add(new THREE.Vector3(0, 1.2, 0));
    ringMesh.scale.setScalar(2.0 * scale);
    this.scene.add(ringMesh);
    this.shockwaves.push({ mesh: ringMesh, life: 0.42, maxLife: 0.42, maxScale: 24 * scale });

    if (this.flashLights.length < 4) {
      const light = new THREE.PointLight(0xff8833, 6 * scale, 95 * scale);
      light.position.copy(pos);
      this.scene.add(light);
      this.flashLights.push({ light, life: 0.32, maxLife: 0.32, baseIntensity: 6 * scale });
    }
    const dist = pos.distanceTo(this.player.pos);
    if (dist < 220 * scale) {
      this.shake = Math.max(this.shake, Math.min(1.1, (1 - dist / (220 * scale)) * 0.85 * scale));
      this.explosionFlash = Math.max(this.explosionFlash, Math.min(1.0, 0.45 * scale));
    }
  }

  checkBossSubsystemHit(rx, ry, maxPx = 38) {
    if (!this.boss || !this.boss.alive) return null;
    let best = null;
    let bestD = maxPx;
    for (const sub of this.bossSubsystems) {
      if (!sub.alive || !sub.screen || !sub.screen.inFront) continue;
      const d = Math.hypot(sub.screen.x - rx, sub.screen.y - ry);
      if (d < bestD) { bestD = d; best = sub; }
    }
    return best;
  }

  damageBossSubsystem(sub, dmg, hitPos) {
    if (!sub.alive || !this.boss || !this.boss.alive) return;
    sub.hp -= dmg;
    this.hitMarkerTimer = 0.14;
    this.audio.playHit(true);
    this.spawnParticle(hitPos, new THREE.Vector3((Math.random() - 0.5) * 14, 10, (Math.random() - 0.5) * 14), 0xffcc44, 0.9, 0.25, 1.5, -18);
    // Also deals hull transfer damage to Boss
    this.damageEnemy(this.boss, dmg * 0.45, null);

    if (sub.hp <= 0) {
      sub.alive = false;
      this.spawnExplosion(sub.worldPos, 2.2);
      this.missionState.score += 500;
      this.missionState.credits += 120;
      const msgMap = {
        sam: `★ 【${sub.label}】已摧毀！BOSS 追蹤飛彈系統永久癱瘓！`,
        flak: `★ 【${sub.label}】已摧毀！BOSS 防空火力大幅減半！`,
        radar: `★ 【${sub.label}】已摧毀！BOSS 核心弱點暴露（2倍暴擊傷害）！`,
      };
      this.showRadio(msgMap[sub.role] || `★ 破壞部位：${sub.label}！`, 4.8);
      this.addPopup(`★ 部位破壞：${sub.label} (+120PT)`, sub.screen?.x || window.innerWidth * 0.5, (sub.screen?.y || window.innerHeight * 0.4) - 20, '#5ce1ff', true);
      if (sub.role === 'radar' && this.boss) this.boss.radarDestroyed = true;
      if (sub.role === 'sam' && this.boss) this.boss.samDisabled = true;
      if (sub.role === 'flak' && this.boss) this.boss.baseFireCd *= 1.65;
    }
  }

  damageEnemy(e, dmg, hitPos = null) {
    if (!e.alive || e.dying) return;
    // 2x Critical Damage on Boss once Radar Subsystem is destroyed!
    const actualDmg = (e.isBoss && e.radarDestroyed) ? dmg * 1.9 : dmg;
    e.hp -= actualDmg;
    this.hitMarkerTimer = 0.14;
    this.audio.playHit(e.isBoss || e.type === 'tank' || e.type === 'frigate');

    if (hitPos) {
      this.spawnParticle(hitPos, new THREE.Vector3((Math.random() - 0.5) * 14, 8, (Math.random() - 0.5) * 14), 0xffcc44, 0.9, 0.25, 1.5, -18);
    }

    // Boss Phase 2 Enraged Mode at 50% HP!
    if (e.isBoss && !e.enraged && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
      e.enraged = true;
      e.baseFireCd *= 0.78;
      this.spawnExplosion(e.mesh.position, 2.2);
      this.showRadio(`警報！${e.label} 裝甲破裂起火，進入二階段全力反擊！`, 4.8);
      this.addPopup('⚠ BOSS 二階段狂暴！', window.innerWidth * 0.5, window.innerHeight * 0.30, '#ff6b47', true);
    }

    if (e.hp <= 0) {
      // Dramatic flaming spiral crash for shot-down enemy aircraft!
      if (e.domain === 'air' && !e.isBoss) {
        e.dying = true;
        e.deathTimer = 1.55;
        this.spawnExplosion(e.mesh.position, 1.0);
        this.registerKillRewards(e);
        return;
      }

      e.alive = false;
      this.scene.remove(e.mesh);
      const isChainSource = e.type === 'depot' || e.isHvt;
      this.spawnExplosion(e.mesh.position, e.isBoss ? 3.8 : (isChainSource ? 2.6 : (e.type === 'frigate' ? 2.1 : 1.3)));

      // Fuel Depot / HVT 65m Mega Chain-Reaction Blast!
      if (isChainSource) {
        this.addPopup('★ 連鎖殉爆 MEGA BLAST!', e.screen?.x || window.innerWidth * 0.5, (e.screen?.y || window.innerHeight * 0.45) - 24, '#ffae33', true);
        this.applySplashDamage(e.mesh.position, 68, 260);
      }

      this.registerKillRewards(e);
    }
  }

  registerKillRewards(e) {
    this.missionState.kills++;
    this.missionState.phaseKills++;
    this.missionState.combo++;
    this.missionState.maxCombo = Math.max(this.missionState.maxCombo, this.missionState.combo);
    this.missionState.comboTimer = 6.0;
    const mult = 1 + Math.min(2.0, (this.missionState.combo - 1) * 0.15);
    const pts = Math.round(e.score * mult);
    this.missionState.score += pts;
    this.missionState.credits += e.credits;
    this.player.wingmanCharge = Math.min(100, this.player.wingmanCharge + Math.round((e.isBoss ? 50 : (e.isHvt ? 45 : 16)) * (this.player.chargeMult || 1)));

    // Floating kill & multi-kill popups!
    const px = e.screen?.inFront ? e.screen.x : window.innerWidth * 0.5;
    const py = e.screen?.inFront ? e.screen.y - 18 : window.innerHeight * 0.42;
    this.addPopup(`+${pts} (${e.label})`, px, py, e.isHvt ? '#ffe047' : '#8cffaa', false);
    if (this.missionState.combo === 2) this.addPopup('DOUBLE KILL! 雙殺', window.innerWidth * 0.5, window.innerHeight * 0.36, '#ffdd66', true);
    else if (this.missionState.combo === 3) this.addPopup('TRIPLE KILL! 三連破', window.innerWidth * 0.5, window.innerHeight * 0.36, '#ff9f43', true);
    else if (this.missionState.combo >= 4) this.addPopup(`ACE RAMPAGE! ${this.missionState.combo}連殺！`, window.innerWidth * 0.5, window.innerHeight * 0.36, '#5ce1ff', true);

    if (e.isHvt) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 90);
      this.showRadio(`★ 擊破高價值目標！獲得 +${e.credits} PT 並緊急修復 90 裝甲！`, 4.0);
    }

    if (!e.isBoss && Math.random() < 0.30) {
      this.spawnSupplyDrop(null, e.mesh.position);
    }
    this.checkMissionProgression(e);
  }

  applySplashDamage(center, radius, maxDmg) {
    if (this.boss && this.boss.alive) {
      for (const sub of this.bossSubsystems) {
        if (!sub.alive) continue;
        if (sub.worldPos.distanceTo(center) <= radius + sub.radius) {
          this.damageBossSubsystem(sub, maxDmg * 0.85, sub.worldPos);
        }
      }
    }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = e.mesh.position.distanceTo(center);
      if (d <= radius + e.radius) {
        const factor = Math.max(0.35, 1 - d / (radius + e.radius + 5));
        this.damageEnemy(e, maxDmg * factor, center);
      }
    }
  }

  damagePlayer(dmg, sourcePos = null) {
    if (this.player.invuln > 0 || this.mode !== 'play') return;
    const diff = DIFFICULTY[this.difficultyKey] || DIFFICULTY.normal;
    const finalDmg = Math.max(2, Math.round(dmg * diff.enemyDmg));
    this.player.hp = Math.max(0, this.player.hp - finalDmg);
    this.player.timeSinceHit = 0;
    this.player.invuln = 0.55;
    this.damageFlash = 1.0;
    this.shake = Math.max(this.shake, 0.85);
    this.audio.playPlayerDamage();

    if (sourcePos) {
      const dx = sourcePos.x - this.player.pos.x;
      const dz = sourcePos.z - this.player.pos.z;
      const worldAng = Math.atan2(dx, -dz);
      this.damageAngle = worldAng + this.player.yaw;
    }

    if (this.player.hp <= 0) {
      this.triggerGameOver();
    }
  }

  checkMissionProgression(killedEnemy) {
    if (this.mission.endless) {
      const w = this.missionState.endlessWave;
      const quota = 6 + w * 2;
      if (this.boss && !this.boss.alive) {
        this.boss = null;
        this.missionState.endlessWave++;
        this.missionState.credits += 180;
        this.spawnSupplyDrop('repair');
        this.enterPhase(0);
      } else if (!this.boss) {
        this.missionState.progressText = `波次目標：${Math.min(quota, this.missionState.phaseKills)} / ${quota}`;
        if (this.missionState.phaseKills >= quota) {
          const bossTypes = ['boss_fortress', 'boss_gunship'];
          this.spawnBoss(bossTypes[(w - 1) % bossTypes.length]);
          this.showRadio(`OVERLORD：第 ${w} 波指揮官 BOSS 出現！擊破即可進入下一波！`);
          this.missionState.progressText = '波次 BOSS 戰鬥中！';
        }
      }
      return;
    }

    const stage = this.mission.stages[this.missionState.phaseIndex];
    if (!stage) return;

    if (stage.type === 'boss') {
      if (killedEnemy.isBoss) {
        this.boss = null;
        this.bossSubsystems = [];
        this.triggerVictory();
      }
    } else if (stage.type === 'ambush') {
      this.missionState.progressText = `伏擊進度：${Math.min(stage.quota, this.missionState.phaseKills)} / ${stage.quota}`;
      if (this.missionState.phaseKills >= stage.quota) {
        this.missionState.credits += 160;
        this.spawnSupplyDrop('ammo');
        this.enterPhase(this.missionState.phaseIndex + 1);
      }
    }
  }

  // ============================================================
  // TARGET LOCK-ON & SCREEN PROJECTION
  // ============================================================
  findNearestTargetToReticle(allowedDomains, maxPx = 110) {
    let best = null;
    let bestDist = maxPx;
    for (const e of this.enemies) {
      if (!e.alive || !e.screen || !e.screen.inFront) continue;
      if (!allowedDomains.includes(e.domain)) continue;
      const d = Math.hypot(e.screen.x - this.mouseX, e.screen.y - this.mouseY);
      if (d < bestDist && e.screen.dist < 950) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  updateTargetProjectionAndLock(dt) {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const project = (worldPos) => {
      _v1.copy(worldPos).project(this.camera);
      const inFront = _v1.z < 1.0 && _v1.z > -1.0;
      const x = (_v1.x * 0.5 + 0.5) * W;
      const y = (-_v1.y * 0.5 + 0.5) * H;
      const dist = worldPos.distanceTo(this.player.pos);
      return { x, y, inFront, dist };
    };

    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.screen = project(e.mesh.position);
      if (e.domain === 'air' && e.vel.lengthSq() > 4) {
        const tFlight = e.screen.dist / 440;
        _v2.copy(e.mesh.position).addScaledVector(e.vel, tFlight);
        e.leadScreen = project(_v2);
      } else {
        e.leadScreen = null;
      }
    }
    for (const p of this.pickups) {
      if (!p.alive) continue;
      p.screen = project(p.mesh.position);
    }

    // Project Story Waypoint & Boss Destructible Subsystems!
    if (this.currentWaypoint) {
      const sp = project(this.currentWaypoint);
      this.waypointScreen = { ...sp, label: this.waypointLabel, isCsar: this.isCsarStage };
    } else {
      this.waypointScreen = null;
    }

    if (this.boss && this.boss.alive) {
      for (const sub of this.bossSubsystems) {
        sub.worldPos.copy(sub.offset).applyQuaternion(this.boss.mesh.quaternion).add(this.boss.mesh.position);
        sub.screen = project(sub.worldPos);
        if (!sub.alive && Math.random() < dt * 10) {
          this.spawnParticle(sub.worldPos, new THREE.Vector3(0, 12, 0), Math.random() < 0.4 ? 0xff7722 : 0x222428, 1.8, 0.85, 2.0, 0);
        }
      }
    }

    // Rapid Missile Lock-On State Machine (0.25s - 0.30s crisp lock!)
    const w = this.player.activeWeapon;
    if (w === 'hellfire' || w === 'sidewinder') {
      const allowed = w === 'sidewinder' ? ['air', 'ground', 'naval'] : ['ground', 'naval', 'air'];
      const candidate = this.findNearestTargetToReticle(allowed, 145);
      if (candidate) {
        if (this.lockedTarget !== candidate) {
          this.lockedTarget = candidate;
          this.lockProgress = 0.35;
        } else {
          this.lockProgress = Math.min(1, this.lockProgress + dt * (w === 'sidewinder' ? 3.8 : 3.2) * (this.player.lockSpeedMult || 1));
        }
        if (w === 'sidewinder') {
          this.audio.updateSidewinderTone(this.lockProgress >= 1 ? 'locked' : 'search');
        } else {
          this.audio.updateSidewinderTone('off');
          this.audio.playHellfireLock(this.lockProgress >= 1);
        }
      } else {
        this.lockedTarget = null;
        this.lockProgress = 0;
        this.audio.updateSidewinderTone(w === 'sidewinder' ? 'search' : 'off');
      }
    } else {
      this.lockedTarget = null;
      this.lockProgress = 0;
      this.audio.updateSidewinderTone('off');
    }
  }

  // ============================================================
  // MAIN SIMULATION TICK
  // ============================================================
  updateGameplay(dt) {
    const p = this.player;
    this.time += dt;

    // 1. Flight Controls & Attitude Physics
    let throttle = 0;
    let strafe = 0;
    let climb = 0;
    if (this.keys.KeyW) throttle += 1;
    if (this.keys.KeyS) throttle -= 1;
    if (this.keys.KeyD) strafe += 1;
    if (this.keys.KeyA) strafe -= 1;
    if (this.keys.Space || this.keys.ArrowUp) climb += 1;
    if (this.keys.KeyC || this.keys.ControlLeft || this.keys.ArrowDown) climb -= 1;
    if (this.keys.ArrowLeft) p.yaw += dt * 1.45;
    if (this.keys.ArrowRight) p.yaw -= dt * 1.45;

    // Combine touch joystick
    throttle += -this.touchInput.moveY;
    strafe += this.touchInput.moveX;
    climb += this.touchInput.climb;

    // Auto-Orbit Autopilot when in COD Front-Seat Gunner TADS Mode!
    if (this.seatMode === 'gunner') {
      const orbitCenter = (this.boss && this.boss.alive)
        ? this.boss.mesh.position
        : (this.currentWaypoint || new THREE.Vector3(0, 0, -40));
      const dx = p.pos.x - orbitCenter.x;
      const dz = p.pos.z - orbitCenter.z;
      const distC = Math.max(1, Math.hypot(dx, dz));
      const idealR = 235;
      const tangX = -dz / distC;
      const tangZ = dx / distC;
      const radPull = THREE.MathUtils.clamp((idealR - distC) * 0.25, -24, 24);
      p.vel.x += ((tangX * 36 + (dx / distC) * radPull) - p.vel.x) * Math.min(1, dt * 2.2);
      p.vel.z += ((tangZ * 36 + (dz / distC) * radPull) - p.vel.z) * Math.min(1, dt * 2.2);
      const targetAlt = this.world.getGroundY(p.pos.x, p.pos.z) + 86;
      p.vel.y += ((targetAlt - p.pos.y) * 1.4 - p.vel.y) * Math.min(1, dt * 2.5);
      // Gently keep turret angled toward orbit center if player isn't steering manually
      const desiredYaw = Math.atan2(-(orbitCenter.x - p.pos.x), -(orbitCenter.z - p.pos.z));
      let diffY = ((desiredYaw - p.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      p.yaw += diffY * Math.min(1, dt * 0.45);
      p.pitch = THREE.MathUtils.clamp(p.pitch + (-0.28 - p.pitch) * Math.min(1, dt * 0.4), -0.78, 0.35);
    }

    // Zero-lag unlocked-cursor steering
    if (!this.pointerLocked && !document.body.classList.contains('touch-mode')) {
      const nx = (this.mouseX / window.innerWidth) * 2 - 1;
      const ny = (this.mouseY / window.innerHeight) * 2 - 1;
      if (Math.abs(nx) > 0.52) {
        const excess = (Math.abs(nx) - 0.52) / 0.48;
        p.yaw -= Math.sign(nx) * excess * dt * (this.seatMode === 'gunner' ? 1.1 : 1.45);
      }
      if (Math.abs(ny) > 0.62) {
        const excessY = (Math.abs(ny) - 0.62) / 0.38;
        p.pitch -= Math.sign(ny) * excessY * dt * 0.75;
      }
    }

    p.pitch = THREE.MathUtils.clamp(p.pitch, -0.78, 0.52);

    const fwd = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));

    const maxSpeed = 82 * (p.speedMult || 1);
    const accel = 122 * (p.speedMult || 1);
    if (this.seatMode === 'pilot') {
      p.vel.addScaledVector(fwd, throttle * accel * dt);
      p.vel.addScaledVector(right, strafe * accel * 0.78 * dt);
      p.vel.y += climb * 68 * dt;
      const drag = Math.exp(-1.85 * dt);
      p.vel.x *= drag;
      p.vel.z *= drag;
      p.vel.y *= Math.exp(-2.6 * dt);
    }

    const horizSpeed = Math.hypot(p.vel.x, p.vel.z);
    if (horizSpeed > maxSpeed) {
      p.vel.x = (p.vel.x / horizSpeed) * maxSpeed;
      p.vel.z = (p.vel.z / horizSpeed) * maxSpeed;
    }
    p.speed = horizSpeed;
    p.pos.addScaledVector(p.vel, dt);

    // Arena boundary gentle clamping
    const bound = 760;
    if (Math.abs(p.pos.x) > bound) { p.pos.x = Math.sign(p.pos.x) * bound; p.vel.x *= -0.3; }
    if (Math.abs(p.pos.z) > bound) { p.pos.z = Math.sign(p.pos.z) * bound; p.vel.z *= -0.3; }

    // Terrain clearance & altitude ceiling
    const groundY = this.world.getGroundY(p.pos.x, p.pos.z);
    if (p.pos.y < groundY + 9) {
      p.pos.y = groundY + 9;
      p.vel.y = Math.max(0, p.vel.y);
    }
    if (p.pos.y > 245) {
      p.pos.y = 245;
      p.vel.y = Math.min(0, p.vel.y);
    }
    p.agl = p.pos.y - groundY;
    this.terrainWarn = p.agl < 17;
    if (this.terrainWarn) this.audio.playTerrainWarn();

    // Realistic banking roll & pitch inertia feel
    const targetRoll = THREE.MathUtils.clamp(-strafe * 0.24, -0.34, 0.34);
    p.roll += (targetRoll - p.roll) * Math.min(1, dt * 6.5);

    // Apply Camera Transform + Screen Shake
    this.shake = Math.max(0, this.shake - dt * 2.8);
    const sx = (Math.random() - 0.5) * this.shake * 0.55;
    const sy = (Math.random() - 0.5) * this.shake * 0.55;
    this.camera.position.set(p.pos.x + sx, p.pos.y + sy, p.pos.z);
    _euler.set(p.pitch + sy * 0.04, p.yaw + sx * 0.04, p.roll, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);

    // Animate 3D Cockpit Rotor, Recoil, Muzzle Flash & Warning Lights
    this.cockpit.rotorPivot.rotation.y += dt * (28 + p.speed * 0.22);
    this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
    this.cockpit.muzzleLight.intensity = this.muzzleFlashTimer > 0 ? 5.2 : 0;
    if (this.cockpit.muzzleFlashMesh) {
      this.cockpit.muzzleFlashMesh.visible = this.muzzleFlashTimer > 0;
      this.cockpit.muzzleFlashMesh.rotation.z = Math.random() * Math.PI;
    }
    this.cockpit.warnLedMat.emissiveIntensity = (this.incomingWarning > 0 || p.hp < p.maxHp * 0.3)
      ? ((Math.floor(this.time * 10) % 2 === 0) ? 2.4 : 0.2)
      : 0.0;
    this.cockpit.root.position.set(
      -strafe * 0.025,
      Math.sin(this.time * 22) * 0.003 - climb * 0.015,
      this.muzzleFlashTimer > 0 ? 0.018 : 0
    );

    // Animate Photorealistic HD Cockpit Overlay (subtle parallax sway, roll inertia, recoil & muzzle lighting!)
    if (this.cockpitImgEl) {
      const swayX = (-strafe * 14 + (Math.random() - 0.5) * this.shake * 10).toFixed(1);
      const swayY = (-climb * 10 + (this.muzzleFlashTimer > 0 ? 4 : 0) + Math.sin(this.time * 18) * 1.4).toFixed(1);
      const tiltDeg = (-p.roll * 14).toFixed(2);
      const zoomScale = this.zoomed ? 1.12 : 1.04;
      this.cockpitImgEl.style.transform = `translate(${swayX}px, ${swayY}px) rotate(${tiltDeg}deg) scale(${zoomScale})`;
      const bright = this.muzzleFlashTimer > 0
        ? 1.25
        : (this.optics === 'flir' ? 0.72 : (this.optics === 'nvg' ? 0.82 : 1.0));
      const tint = this.optics === 'nvg' ? 'sepia(0.4) hue-rotate(85deg)' : (this.optics === 'flir' ? 'saturate(0.2)' : (p.paintTint || ''));
      this.cockpitImgEl.style.filter = `brightness(${bright}) ${tint}`;
    }

    // Passive Out-of-Combat Gentle Armor Repair (Casual / Normal + Permanent Support Upgrade!)
    p.timeSinceHit += dt;
    const diff = DIFFICULTY[this.difficultyKey] || DIFFICULTY.normal;
    const totalRegen = (diff.regen || 0) + (p.regenBonus || 0);
    if (totalRegen > 0 && p.timeSinceHit > 4.5 && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + totalRegen * dt);
    }

    // Update Rotor Audio
    this.audio.updateRotor(p.speed / maxSpeed + Math.abs(climb) * 0.25, true);

    // 2. Cooldowns & Unified Intuitive Firing
    p.cannonCd = Math.max(0, p.cannonCd - dt);
    p.rocketCd = Math.max(0, p.rocketCd - dt);
    p.hellfireCd = Math.max(0, p.hellfireCd - dt);
    p.sidewinderCd = Math.max(0, p.sidewinderCd - dt);
    p.flareCd = Math.max(0, p.flareCd - dt);
    p.invuln = Math.max(0, p.invuln - dt);

    const primaryDown = this.mouseDownLeft || this.touchInput.fireGun;
    if (primaryDown) {
      this.fireActiveWeapon();
    }
    if (this.mouseDownRight) {
      this.fireSecondary();
    }
    const firingCannonNow = (primaryDown && p.activeWeapon === 'cannon') || (this.mouseDownRight && p.activeWeapon !== 'cannon');
    if (!firingCannonNow) {
      const coolRate = p.overheated ? 42 : 54;
      p.heat = Math.max(0, p.heat - coolRate * dt);
      if (p.overheated && p.heat <= 10) p.overheated = false;
    }

    // Salvo rocket ripple timer
    if (this.pendingSalvo > 0) {
      this.salvoTimer -= dt;
      if (this.salvoTimer <= 0) {
        this.pendingSalvo--;
        this.salvoTimer = 0.085;
        this.fireHydraRocket(true);
      }
    }

    // Dynamic Hellfire Green Laser Designator Beam!
    if (this.player.activeWeapon === 'hellfire' && this.lockedTarget && this.lockedTarget.alive && !this.lockedTarget.dying) {
      const start = new THREE.Vector3(0, -0.75, -2.5).applyMatrix4(this.camera.matrixWorld);
      const posAttr = this.laserLine.geometry.attributes.position;
      posAttr.setXYZ(0, start.x, start.y, start.z);
      posAttr.setXYZ(1, this.lockedTarget.mesh.position.x, this.lockedTarget.mesh.position.y, this.lockedTarget.mesh.position.z);
      posAttr.needsUpdate = true;
      this.laserLine.visible = true;
    } else {
      this.laserLine.visible = false;
    }

    // Timers & Weapon Dock Sync
    if (this.radioMsg.timer > 0) this.radioMsg.timer = Math.max(0, this.radioMsg.timer - dt);
    if (this.weaponToast.timer > 0) this.weaponToast.timer = Math.max(0, this.weaponToast.timer - dt);
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    if (this.missionState.comboTimer > 0) {
      this.missionState.comboTimer -= dt;
      if (this.missionState.comboTimer <= 0) this.missionState.combo = 0;
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].life -= dt;
      this.popups[i].y -= dt * 32;
      if (this.popups[i].life <= 0) this.popups.splice(i, 1);
    }
    this.updateWeaponDockUI();

    // Living Warzone: Allied Batteries crossfire + Burning Oil Refineries + Dynamic HVT Events!
    this.alliedFireTimer -= dt;
    if (this.alliedFireTimer <= 0 && this.world.alliedBatteries.length > 0 && this.enemies.length > 0) {
      this.alliedFireTimer = 0.85 + Math.random() * 0.7;
      const bat = this.world.alliedBatteries[Math.floor(Math.random() * this.world.alliedBatteries.length)];
      const liveEnemies = this.enemies.filter((e) => e.alive && !e.dying);
      if (liveEnemies.length > 0) {
        const tgt = liveEnemies[Math.floor(Math.random() * liveEnemies.length)];
        const dir = tgt.mesh.position.clone().sub(bat).normalize();
        dir.x += (Math.random() - 0.5) * 0.06;
        dir.y += (Math.random() - 0.5) * 0.06;
        dir.normalize();
        const mesh = new THREE.Mesh(this.tracerGeo, this.matTracerWingman);
        mesh.position.copy(bat);
        mesh.lookAt(bat.clone().add(dir));
        this.scene.add(mesh);
        this.projectiles.push({ mesh, vel: dir.multiplyScalar(320), damage: 6, fromEnemy: false, splash: 0, life: 1.9, alive: true });
      }
    }

    this.burnSmokeTimer -= dt;
    if (this.burnSmokeTimer <= 0 && this.world.burningSites.length > 0) {
      this.burnSmokeTimer = 0.42;
      for (const sitePos of this.world.burningSites) {
        this.spawnParticle(sitePos, new THREE.Vector3(6, 16, 2), 0x24262b, 3.2, 2.4, 2.2, 0);
      }
    }

    this.eventTimer -= dt;
    if (this.eventTimer <= 0) {
      this.eventTimer = 26 + Math.random() * 10;
      this.triggerDynamicEvent();
    }

    this.explosionFlash = Math.max(0, this.explosionFlash - dt * 2.5);
    // Story Stage Waypoint / CSAR Hover Extraction Logic!
    if (!this.mission.endless) {
      const st = this.mission.stages[this.missionState.phaseIndex];
      if (st && st.type === 'launch' && this.currentWaypoint) {
        const horizD = Math.hypot(p.pos.x - this.currentWaypoint.x, p.pos.z - this.currentWaypoint.z);
        this.missionState.progressText = `航點距離：${Math.round(horizD)}M (飛入光柱進入戰鬥)`;
        if (horizD < (st.triggerRadius || 130)) {
          this.missionState.credits += 100;
          this.addPopup('✓ 抵達伏擊空域 (+100PT)', window.innerWidth * 0.5, window.innerHeight * 0.36, '#5ce1ff', true);
          this.enterPhase(this.missionState.phaseIndex + 1);
        }
      } else if (st && st.type === 'csar' && this.currentWaypoint) {
        // Billow towering emerald-green CSAR rescue smoke column!
        this.csarSmokeTimer -= dt;
        if (this.csarSmokeTimer <= 0) {
          this.csarSmokeTimer = 0.22;
          const gy = this.world.getGroundY(this.currentWaypoint.x, this.currentWaypoint.z);
          this.spawnParticle(new THREE.Vector3(this.currentWaypoint.x, gy + 3, this.currentWaypoint.z), new THREE.Vector3(4, 22, 2), 0x22ff77, 2.8, 2.6, 2.2, 0);
        }
        const horizD = Math.hypot(p.pos.x - this.currentWaypoint.x, p.pos.z - this.currentWaypoint.z);
        if (horizD <= (st.rescueRadius || 76) && p.agl <= 95) {
          this.csarProgress = Math.min(1, this.csarProgress + dt / (st.rescueDuration || 3.0));
          this.missionState.progressText = `正在吊掛救援飛官：${Math.round(this.csarProgress * 100)}%`;
          if (this.csarProgress >= 1) {
            this.audio.playPickup();
            p.hp = p.maxHp;
            p.wingmanCharge = 100;
            this.missionState.credits += 300;
            this.missionState.score += 1200;
            this.addPopup('★ 飛官救援成功！裝甲全滿 + F-16V就緒！', window.innerWidth * 0.5, window.innerHeight * 0.34, '#3dff8b', true);
            this.enterPhase(this.missionState.phaseIndex + 1);
          }
        } else {
          this.csarProgress = Math.max(0, this.csarProgress - dt * 0.35);
          this.missionState.progressText = `綠煙救援點距離：${Math.round(horizD)}M (接近低空懸停)`;
        }
      }
    }

    // 3. Wave Spawner & Periodic Supply Drops
    this.spawnTimer -= dt;
    const stage = this.mission.endless ? null : this.mission.stages[this.missionState.phaseIndex];
    const maxActive = this.mission.endless
      ? Math.min(11, 6 + this.missionState.endlessWave)
      : (stage ? (stage.type === 'boss' ? stage.maxEscorts : (stage.maxActive || 3)) : 5);
    const nonBossCount = this.enemies.filter((e) => e.alive && !e.isBoss).length;

    if (this.spawnTimer <= 0 && nonBossCount < maxActive && (!stage || stage.type !== 'launch')) {
      this.spawnEnemyForCurrentPhase();
      this.spawnTimer = this.mission.endless
        ? Math.max(1.5, 2.8 - this.missionState.endlessWave * 0.16)
        : (stage && stage.type === 'boss' ? 6.5 : 3.0);
    }

    this.supplyTimer -= dt;
    if (this.supplyTimer <= 0) {
      this.spawnSupplyDrop();
      this.supplyTimer = 28;
    }

    // 4. Update World Environment (with dynamic weather centered on helicopter!)
    this.world.update(dt, this.time, this.player.pos);

    // 5. Update Enemies & Bosses
    this.updateEnemies(dt);

    // 6. Update Friendly Wingmen
    this.updateWingmen(dt);

    // 7. Update Projectiles, Homing Missiles & Flares
    this.updateProjectiles(dt);
    this.updateMissiles(dt);
    this.updateFlares(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);

    // 8. Project HUD markers & Update Missile Lock-On
    this.updateTargetProjectionAndLock(dt);
  }

  updateEnemies(dt) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }

      const pos = e.mesh.position;

      // Dramatic Flaming Spiral Crash Physics for Shot-Down Aircraft!
      if (e.dying) {
        e.deathTimer -= dt;
        e.vel.y -= 42 * dt;
        pos.addScaledVector(e.vel, dt);
        e.mesh.rotation.z += dt * 5.2;
        if (Math.random() < dt * 22) {
          this.spawnParticle(pos, new THREE.Vector3(0, 8, 0), Math.random() < 0.4 ? 0xff7722 : 0x222428, 2.0, 0.75, 2.0, 0);
        }
        const gy = this.world.getGroundY(pos.x, pos.z);
        if (e.deathTimer <= 0 || pos.y <= gy + 2) {
          e.alive = false;
          this.scene.remove(e.mesh);
          this.spawnExplosion(pos, 2.2);
          if (this.mission.environment === 'strait' && gy <= 0.5) {
            for (let k = 0; k < 6; k++) {
              this.spawnParticle(pos, new THREE.Vector3((Math.random() - 0.5) * 18, 22 + Math.random() * 20, (Math.random() - 0.5) * 18), 0xe8f8ff, 2.8, 1.0, 1.8, -24);
            }
          }
        }
        continue;
      }

      const toPlayer = _v1.copy(this.player.pos).sub(pos);
      const dist = toPlayer.length();
      const parts = e.mesh.userData.parts || {};

      // Animate spinning rotors / radars & damaged smoke/fire + sea wake / desert dust!
      if (parts.rotor) parts.rotor.rotation.y += dt * 18;
      if (parts.rotor2) parts.rotor2.rotation.y -= dt * 18;
      if (parts.radar) parts.radar.rotation.y += dt * 2.2;

      if (e.hp < e.maxHp * 0.55 && Math.random() < dt * 8) {
        const col = Math.random() < 0.35 ? 0xff7722 : 0x2a2d33;
        this.spawnParticle(pos.clone().add(new THREE.Vector3(0, 3, 0)), new THREE.Vector3((Math.random() - 0.5) * 4, 10, (Math.random() - 0.5) * 4), col, 1.4, 0.75, 2.0, 0);
      } else if (e.domain === 'naval' && e.speed > 5 && Math.random() < dt * 6) {
        this.spawnParticle(pos.clone().add(new THREE.Vector3(0, 0.8, 0)), new THREE.Vector3(0, 0.4, 0), 0xcceeff, 1.8, 0.8, 1.5, 0);
      } else if (e.domain === 'ground' && e.speed > 5 && Math.random() < dt * 4) {
        this.spawnParticle(pos.clone().add(new THREE.Vector3(0, 1.0, 0)), new THREE.Vector3(0, 2.5, 0), 0xb89672, 1.5, 0.65, 1.8, 0);
      }

      // Movement AI by Domain
      if (e.domain === 'ground' || e.domain === 'naval') {
        if (e.speed > 0) {
          const desiredDist = e.isBoss ? 220 : 165;
          const horiz = _v2.set(toPlayer.x, 0, toPlayer.z);
          if (horiz.lengthSq() > 1) {
            horiz.normalize();
            const tang = _v3.set(-horiz.z * e.orbitDir, 0, horiz.x * e.orbitDir);
            const moveDir = dist > desiredDist ? horiz.multiplyScalar(0.65).addScaledVector(tang, 0.55) : tang;
            moveDir.normalize();
            e.vel.copy(moveDir).multiplyScalar(e.speed);
            pos.x = THREE.MathUtils.clamp(pos.x + e.vel.x * dt, e.domain === 'naval' ? -270 : -650, e.domain === 'naval' ? 270 : 650);
            pos.z = THREE.MathUtils.clamp(pos.z + e.vel.z * dt, -650, 650);
            e.mesh.rotation.y = Math.atan2(e.vel.x, e.vel.z);
          }
        }
        pos.y = e.domain === 'naval' ? 0 : this.world.getGroundY(pos.x, pos.z);
        if (parts.turret) {
          parts.turret.rotation.y = Math.atan2(toPlayer.x, toPlayer.z) - e.mesh.rotation.y;
        }
      } else {
        // Air Units (Heli, Jet, Drone, Boss Gunship)
        const targetAlt = e.isBoss ? 115 : (e.type === 'jet' ? 128 : 85);
        const desiredDist = e.type === 'jet' ? 110 : (e.isBoss ? 210 : 175);
        const horiz = _v2.set(toPlayer.x, 0, toPlayer.z).normalize();
        const tang = _v3.set(-horiz.z * e.orbitDir, 0, horiz.x * e.orbitDir);
        const moveDir = dist > desiredDist
          ? horiz.multiplyScalar(0.75).addScaledVector(tang, 0.5)
          : (dist < 85 ? horiz.multiplyScalar(-0.7).addScaledVector(tang, 0.7) : tang);
        moveDir.normalize();
        e.vel.set(moveDir.x * e.speed, (targetAlt + Math.sin(this.time * 1.4 + i) * 14 - pos.y) * 1.2, moveDir.z * e.speed);
        pos.addScaledVector(e.vel, dt);
        pos.x = THREE.MathUtils.clamp(pos.x, -680, 680);
        pos.z = THREE.MathUtils.clamp(pos.z, -680, 680);
        e.mesh.rotation.y = Math.atan2(e.vel.x, e.vel.z);
      }

      // Weapon Firing AI
      e.fireCd -= dt;
      if (e.fireCd <= 0 && dist < 560 && e.fireType !== 'none') {
        this.enemyFire(e);
        e.fireCd = e.baseFireCd * (0.85 + Math.random() * 0.35);
      }
    }
  }

  enemyFire(e) {
    const diff = DIFFICULTY[this.difficultyKey] || DIFFICULTY.normal;
    const origin = e.mesh.position.clone().add(new THREE.Vector3(0, e.isBoss ? 9 : 3.5, 0));
    const toPlayer = this.player.pos.clone().sub(origin);
    const dist = toPlayer.length();
    const dir = toPlayer.normalize();

    const shootFlak = (spread = 0.095, speed = 112, dmg = 6) => {
      const d = dir.clone();
      d.x += (Math.random() - 0.5) * spread;
      d.y += (Math.random() - 0.5) * spread;
      d.z += (Math.random() - 0.5) * spread;
      d.normalize();
      const mesh = new THREE.Mesh(this.enemyBulletGeo, this.matEnemyFlak);
      mesh.position.copy(origin);
      this.scene.add(mesh);
      this.projectiles.push({ mesh, vel: d.multiplyScalar(speed), damage: dmg, fromEnemy: true, life: 4.5, alive: true });
    };

    const shootSam = () => {
      const activeEnemySams = this.missiles.filter((m) => m.alive && m.fromEnemy).length;
      if (activeEnemySams >= diff.maxSams) {
        shootFlak(0.08, 118, 6);
        return;
      }
      const mesh = new THREE.Mesh(this.missileGeo, this.matEnemySam);
      mesh.position.copy(origin);
      this.scene.add(mesh);
      this.missiles.push({
        mesh,
        vel: dir.clone().add(new THREE.Vector3(0, 0.28, 0)).normalize().multiplyScalar(86 * diff.samSpeed),
        speed: 94 * diff.samSpeed,
        turnRate: 1.42,
        damage: 18,
        fromEnemy: true,
        decoyed: false,
        targetFlare: null,
        smokeTimer: 0,
        life: 8.0,
        alive: true,
      });
    };

    if (e.fireType === 'flak' || e.fireType === 'shell') {
      shootFlak(e.fireType === 'shell' ? 0.035 : 0.065, e.fireType === 'shell' ? 185 : 155, e.fireType === 'shell' ? 14 : 9);
    } else if (e.fireType === 'sam') {
      if (dist > 110) shootSam();
      else shootFlak(0.06, 160, 10);
    } else if (e.fireType === 'boss_ground' || e.fireType === 'boss_sea' || e.fireType === 'boss_air') {
      shootFlak(0.055, 145, 7);
      if (!e.samDisabled && Math.random() < 0.35) shootSam();
      else shootFlak(0.08, 138, 6);
    }
  }

  updateWingmen(dt) {
    for (let i = this.wingmen.length - 1; i >= 0; i--) {
      const w = this.wingmen[i];
      w.life -= dt;
      if (w.life <= 0) {
        this.scene.remove(w.mesh);
        this.wingmen.splice(i, 1);
        continue;
      }
      w.mesh.position.addScaledVector(w.vel, dt);
      if (w.mesh.userData.parts?.rotor) w.mesh.userData.parts.rotor.rotation.y += dt * 24;

      // F-16V Carpet Bombing Drops + Auto-Cannon Strafe!
      w.fireCd -= dt;
      w.bombCd -= dt;
      if (Math.random() < dt * 20) {
        this.spawnParticle(w.mesh.position, new THREE.Vector3(0, 0, 0), 0xddeeff, 1.3, 0.65, 1.5, 0);
      }
      if (w.bombCd <= 0) {
        w.bombCd = 0.28;
        const dropPos = w.mesh.position.clone();
        dropPos.y = this.world.getGroundY(dropPos.x, dropPos.z) + 1;
        this.spawnExplosion(dropPos, 2.1);
        this.applySplashDamage(dropPos, 78, 220);
      }
      let nearest = null;
      let bestD = 540;
      for (const e of this.enemies) {
        if (!e.alive || e.dying) continue;
        const d = e.mesh.position.distanceTo(w.mesh.position);
        if (d < bestD) { bestD = d; nearest = e; }
      }
      if (nearest && w.fireCd <= 0) {
        w.fireCd = 0.12;
        const dir = nearest.mesh.position.clone().sub(w.mesh.position).normalize();
        const mesh = new THREE.Mesh(this.tracerGeo, this.matTracerWingman);
        mesh.position.copy(w.mesh.position);
        mesh.lookAt(nearest.mesh.position);
        this.scene.add(mesh);
        this.projectiles.push({ mesh, vel: dir.multiplyScalar(480), damage: 34, fromEnemy: false, splash: 0, life: 1.6, alive: true });
      }
    }
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (!pr.alive || pr.life <= 0) {
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      pr.mesh.position.addScaledVector(pr.vel, dt);
      const pos = pr.mesh.position;

      if (pr.isRocket) {
        pr.smokeTimer -= dt;
        if (pr.smokeTimer <= 0) {
          pr.smokeTimer = 0.035;
          this.spawnParticle(pos, new THREE.Vector3(0, 1.5, 0), 0xcccccc, 0.85, 0.42, 1.8, 0);
        }
      }

      if (pr.visualOnly) continue;

      // Ground / Ocean impact check (tall white sea-spray geysers on water!)
      const gy = this.world.getGroundY(pos.x, pos.z);
      if (pos.y <= gy) {
        const hitWater = this.mission.environment === 'strait' && gy <= 0.5;
        if (!pr.fromEnemy && pr.splash > 0) {
          if (hitWater) {
            for (let k = 0; k < 6; k++) {
              this.spawnParticle(pos, new THREE.Vector3((Math.random() - 0.5) * 14, 18 + Math.random() * 22, (Math.random() - 0.5) * 14), 0xe6f7ff, 2.2, 0.9, 1.5, -24);
            }
          }
          this.spawnExplosion(pos, 1.05);
          this.applySplashDamage(pos, pr.splash, pr.damage);
        } else {
          this.spawnParticle(pos, new THREE.Vector3(0, hitWater ? 14 : 6, 0), hitWater ? 0xe6f7ff : 0xb8a389, hitWater ? 1.5 : 0.9, 0.45, 1.6, -14);
        }
        pr.alive = false;
        continue;
      }

      if (pr.fromEnemy) {
        if (pos.distanceTo(this.player.pos) < 6.8) {
          this.damagePlayer(pr.damage, pos);
          pr.alive = false;
        }
      } else {
        // Check enemy hits
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (pos.distanceTo(e.mesh.position) <= e.radius + (pr.isRocket ? 3.5 : 2.2)) {
            if (pr.splash > 0) {
              this.spawnExplosion(pos, 1.15);
              this.applySplashDamage(pos, pr.splash, pr.damage);
            } else {
              this.damageEnemy(e, pr.damage, pos);
            }
            pr.alive = false;
            break;
          }
        }
        // Shooting supply crates also collects them!
        if (pr.alive) {
          for (const pk of this.pickups) {
            if (!pk.alive) continue;
            if (pos.distanceTo(pk.mesh.position) <= 8.5) {
              this.collectSupply(pk);
              pr.alive = false;
              break;
            }
          }
        }
      }
    }
  }

  updateMissiles(dt) {
    let incomingCount = 0;
    let closestEnemyDist = 9999;

    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;
      if (!m.alive || m.life <= 0) {
        this.scene.remove(m.mesh);
        this.missiles.splice(i, 1);
        continue;
      }

      const pos = m.mesh.position;
      let targetPos = null;

      if (m.fromEnemy) {
        if (m.decoyed && m.targetFlare && m.targetFlare.alive) {
          targetPos = m.targetFlare.mesh.position;
        } else if (!m.decoyed) {
          targetPos = this.player.pos;
          incomingCount++;
          closestEnemyDist = Math.min(closestEnemyDist, pos.distanceTo(this.player.pos));
        }
      } else if (m.target && m.target.alive) {
        if (m.loftTimer > 0) {
          m.loftTimer -= dt;
          targetPos = _v1.copy(m.target.mesh.position).add(new THREE.Vector3(0, 65, 0));
        } else {
          targetPos = m.target.mesh.position;
        }
      }

      if (targetPos) {
        const desired = _v2.copy(targetPos).sub(pos).normalize();
        const currDir = _v3.copy(m.vel).normalize();
        currDir.lerp(desired, Math.min(1, m.turnRate * dt)).normalize();
        m.vel.copy(currDir).multiplyScalar(m.speed);
      }

      pos.addScaledVector(m.vel, dt);
      m.mesh.lookAt(pos.clone().add(m.vel));

      m.smokeTimer -= dt;
      if (m.smokeTimer <= 0) {
        m.smokeTimer = 0.03;
        this.spawnParticle(pos, new THREE.Vector3(0, 1, 0), m.fromEnemy ? 0xffaa88 : 0xdde6ee, 1.05, 0.55, 2.0, 0);
      }

      // Ground impact
      if (pos.y <= this.world.getGroundY(pos.x, pos.z)) {
        this.spawnExplosion(pos, 1.3);
        if (!m.fromEnemy) this.applySplashDamage(pos, m.splash || 20, m.damage);
        m.alive = false;
        continue;
      }

      if (m.fromEnemy) {
        if (m.decoyed && m.targetFlare && pos.distanceTo(m.targetFlare.mesh.position) < 9) {
          this.spawnExplosion(pos, 0.9);
          m.alive = false;
        } else if (!m.decoyed && pos.distanceTo(this.player.pos) < 8.0) {
          this.spawnExplosion(pos, 1.2);
          this.damagePlayer(m.damage, pos);
          m.alive = false;
        }
      } else {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (pos.distanceTo(e.mesh.position) <= e.radius + 5.5) {
            this.spawnExplosion(pos, 1.65);
            this.applySplashDamage(pos, m.splash || 22, m.damage);
            m.alive = false;
            break;
          }
        }
      }
    }

    this.incomingWarning = incomingCount;
    const flareBtn = document.getElementById('btn-flare');
    if (flareBtn) flareBtn.classList.toggle('alert', incomingCount > 0);
    if (incomingCount > 0) {
      const urgency = THREE.MathUtils.clamp(1 - closestEnemyDist / 420, 0.2, 1.0);
      this.audio.playLockWarning(urgency);
    }
  }

  updateFlares(dt) {
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.scene.remove(f.mesh);
        this.flares.splice(i, 1);
        continue;
      }
      f.vel.y -= 9.5 * dt;
      f.mesh.position.addScaledVector(f.vel, dt);
      f.smokeTimer -= dt;
      if (f.smokeTimer <= 0) {
        f.smokeTimer = 0.04;
        this.spawnParticle(f.mesh.position, new THREE.Vector3(0, 2, 0), 0xfff5cc, 0.9, 0.5, 1.8, 0);
      }
    }
  }

  collectSupply(pk) {
    pk.alive = false;
    this.scene.remove(pk.mesh);
    this.audio.playPickup();
    const p = this.player;
    if (pk.kind === 'repair') {
      const heal = Math.round(p.maxHp * 0.45);
      p.hp = Math.min(p.maxHp, p.hp + heal);
      this.showRadio(`已回收裝甲維修箱！機體裝甲 +${heal}`, 3.2);
    } else {
      p.rockets = Math.min(p.maxRockets, p.rockets + 16);
      p.hellfires = Math.min(p.maxHellfires, p.hellfires + 3);
      p.sidewinders = Math.min(p.maxSidewinders, p.sidewinders + 3);
      p.flares = Math.min(p.maxFlares, p.flares + 4);
      this.showRadio('已回收全武裝彈藥箱！火箭、飛彈與熱誘餌補充完畢！', 3.2);
    }
    this.updateTouchBadges();
  }

  updatePickups(dt) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      if (!pk.alive || pk.life <= 0) {
        this.scene.remove(pk.mesh);
        this.pickups.splice(i, 1);
        continue;
      }
      const gy = this.world.getGroundY(pk.mesh.position.x, pk.mesh.position.z);
      if (pk.mesh.position.y > gy + 4) pk.mesh.position.y -= dt * 7.5;
      pk.mesh.rotation.y += dt * 1.1;
      if (pk.mesh.position.distanceTo(this.player.pos) < 22) {
        this.collectSupply(pk);
      }
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        pt.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.vel.y += pt.gravity * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      const t = 1 - pt.life / pt.maxLife;
      const curS = pt.scale * (1 + t * pt.grow);
      pt.mesh.scale.set(curS, curS, 1);
      pt.mesh.material.opacity = Math.max(0, (1 - t) * 0.78);
    }
    for (let i = this.fireSprites.length - 1; i >= 0; i--) {
      const fs = this.fireSprites[i];
      fs.life -= dt;
      if (fs.life <= 0) {
        this.scene.remove(fs.mesh);
        fs.mesh.material.dispose();
        this.fireSprites.splice(i, 1);
      } else {
        const t = 1 - fs.life / fs.maxLife;
        fs.mesh.position.addScaledVector(fs.vel, dt);
        const s = fs.baseSize * (0.45 + Math.pow(t, 0.55) * fs.grow);
        fs.mesh.scale.set(s, s, 1);
        fs.mesh.material.opacity = Math.max(0, 1 - Math.pow(t, 1.5));
      }
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        sw.mesh.material.dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const t = 1 - sw.life / sw.maxLife;
        sw.mesh.scale.setScalar(2 + t * sw.maxScale);
        sw.mesh.material.opacity = (1 - t) * 0.85;
      }
    }
    for (let i = this.flashLights.length - 1; i >= 0; i--) {
      const fl = this.flashLights[i];
      fl.life -= dt;
      if (fl.life <= 0) {
        this.scene.remove(fl.light);
        this.flashLights.splice(i, 1);
      } else {
        fl.light.intensity = fl.baseIntensity * (fl.life / fl.maxLife);
      }
    }
  }

  // ============================================================
  // OVERLAYS: UPGRADE SHOP, PAUSE, VICTORY, GAMEOVER
  // ============================================================
  openUpgradeMenu() {
    if (this.mode !== 'play') return;
    this.mode = 'upgrade';
    if (document.pointerLockElement) document.exitPointerLock();
    this.audio.updateSidewinderTone('off');
    this.audio.updateRotor(0.1, false);
    this.renderUpgradeShop();
    document.getElementById('upgrade-overlay').classList.remove('hidden');
  }

  closeUpgradeMenu() {
    if (this.mode !== 'upgrade') return;
    document.getElementById('upgrade-overlay').classList.add('hidden');
    this.mode = 'play';
    this.lastTime = performance.now();
  }

  buyUpgrade(id) {
    const up = UPGRADES.find((u) => u.id === id);
    if (!up || this.missionState.credits < up.cost) return;
    this.missionState.credits -= up.cost;
    const p = this.player;
    if (id === 'repair') p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.5));
    else if (id === 'rearm') {
      p.rockets = Math.min(p.maxRockets, p.rockets + 16);
      p.hellfires = Math.min(p.maxHellfires, p.hellfires + 4);
      p.sidewinders = Math.min(p.maxSidewinders, p.sidewinders + 4);
      p.flares = Math.min(p.maxFlares, p.flares + 4);
    } else if (id === 'armor') {
      p.maxHp += 45;
      p.hp += 45;
    } else if (id === 'cannon') {
      p.cannonDmg = Math.round(p.cannonDmg * 1.25);
      p.heatRate *= 0.78;
    } else if (id === 'ordnance') {
      p.maxHellfires += 2;
      p.maxSidewinders += 2;
      p.hellfires = p.maxHellfires;
      p.sidewinders = p.maxSidewinders;
    } else if (id === 'wingman') {
      p.wingmanCharge = 100;
    }
    this.audio.playPickup();
    this.renderUpgradeShop();
    this.updateTouchBadges();
  }

  renderUpgradeShop() {
    const ac = this.getActiveAircraft();
    const subEl = document.getElementById('upgrade-shop-sub');
    if (subEl) subEl.textContent = `戰鬥已暫停・使用戰功點數即時強化 ${ac.name} (${ac.unit})`;
    document.getElementById('upgrade-credits').textContent = `${this.missionState.credits} PT`;
    const grid = document.getElementById('upgrade-grid');
    grid.innerHTML = '';
    for (const u of UPGRADES) {
      const canBuy = this.missionState.credits >= u.cost;
      let name = u.name;
      let desc = u.desc;
      if (ac.id === 'ah64e') {
        if (u.id === 'cannon') name = 'M230 30mm 鏈砲強化';
        if (u.id === 'rearm') desc = '海神火箭+16、長弓地獄火+4、刺針+4、熱誘餌+4';
        if (u.id === 'ordnance') desc = '長弓地獄火／刺針攜彈上限 +2 並立刻補滿';
      }
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `up-card ${canBuy ? '' : 'disabled'}`;
      card.innerHTML = `
        <div class="up-head"><span>${name}</span><span class="up-cost">${u.cost} PT</span></div>
        <div class="up-desc">${desc}</div>
      `;
      card.onclick = () => this.buyUpgrade(u.id);
      grid.appendChild(card);
    }
  }

  togglePause() {
    if (this.mode === 'play') {
      this.mode = 'paused';
      if (document.pointerLockElement) document.exitPointerLock();
      this.audio.updateSidewinderTone('off');
      this.audio.updateRotor(0, false);
      document.getElementById('pause-overlay').classList.remove('hidden');
    } else if (this.mode === 'paused') {
      document.getElementById('pause-overlay').classList.add('hidden');
      this.mode = 'play';
      this.lastTime = performance.now();
    }
  }

  bankMissionEarnings(victory = false) {
    const bonus = victory ? 350 : 0;
    const earned = Math.max(0, Math.round(this.missionState.score * 0.08)) + bonus;
    if (earned > 0 && !this.missionState.banked) {
      this.missionState.banked = true;
      this.profile.bankCredits += earned;
      if (victory) this.profile.cleared[this.selectedMissionId] = true;
      const prevBest = this.profile.bestScores[this.selectedMissionId] || 0;
      if (this.missionState.score > prevBest) this.profile.bestScores[this.selectedMissionId] = this.missionState.score;
      this.saveProfile();
    }
    return earned;
  }

  triggerVictory() {
    this.mode = 'victory';
    if (document.pointerLockElement) document.exitPointerLock();
    this.audio.updateSidewinderTone('off');
    this.audio.updateRotor(0, false);
    this.audio.playPickup();
    const earned = this.bankMissionEarnings(true);
    this.showEndScreen(true, earned);
  }

  triggerGameOver() {
    this.mode = 'gameover';
    if (document.pointerLockElement) document.exitPointerLock();
    this.audio.updateSidewinderTone('off');
    this.audio.updateRotor(0, false);
    this.spawnExplosion(this.player.pos, 2.0);
    const earned = this.bankMissionEarnings(false);
    this.showEndScreen(false, earned);
  }

  showEndScreen(victory, earnedBank = 0) {
    const el = document.getElementById('end-overlay');
    document.getElementById('end-title').textContent = victory
      ? `任務完成！${this.mission.name} 勝利`
      : '座機墜毀・任務中止';
    document.getElementById('end-title').style.color = victory ? '#4df58b' : '#ff5247';
    document.getElementById('end-stats').innerHTML = `
      <div><span>總分數</span><strong>${this.missionState.score}</strong></div>
      <div><span>擊破目標</span><strong>${this.missionState.kills}</strong></div>
      <div><span>誘騙防空飛彈</span><strong>${this.missionState.flaresEvaded}</strong></div>
      <div><span>最高連擊</span><strong>X${this.missionState.maxCombo}</strong></div>
      <div><span>入帳大廳永久軍費</span><strong style="color:#4df58b;">+${earnedBank} PT（累計 ${this.profile.bankCredits} PT）</strong></div>
    `;
    const nextIdx = MISSION_ORDER.indexOf(this.selectedMissionId) + 1;
    const nextBtn = document.getElementById('btn-next-mission');
    if (victory && nextIdx < MISSION_ORDER.length) {
      const nextM = MISSIONS[MISSION_ORDER[nextIdx]];
      nextBtn.textContent = `下一任務：${nextM.code} ${nextM.name}`;
      nextBtn.classList.remove('hidden');
      nextBtn.onclick = () => this.startMission(nextM.id);
    } else {
      nextBtn.classList.add('hidden');
    }
    el.classList.remove('hidden');
  }

  hideAllOverlays() {
    ['menu-overlay', 'upgrade-overlay', 'pause-overlay', 'end-overlay'].forEach((id) => {
      document.getElementById(id).classList.add('hidden');
    });
  }

  returnToMenu() {
    if (document.pointerLockElement) document.exitPointerLock();
    this.audio.updateSidewinderTone('off');
    this.audio.updateRotor(0, false);
    this.bankMissionEarnings(false);
    this.mode = 'menu';
    document.body.classList.remove('in-play');
    this.hideAllOverlays();
    document.getElementById('weapon-dock').classList.add('hidden');
    document.getElementById('menu-overlay').classList.remove('hidden');
    this.world.build(MISSIONS[this.selectedMissionId]);
    this.world.setOptics('day');
    this.setupShowcaseHelicopter();
    this.enterMenuVisualState();
    if (this.refreshLobbyUI) this.refreshLobbyUI();
  }

  // ============================================================
  // UI & INPUT BINDING
  // ============================================================
  bindUI() {
    const list = document.getElementById('mission-list');
    const briefEl = document.getElementById('mission-briefing');
    const tipEl = document.getElementById('mission-tip');

    const renderMissionCards = () => {
      list.innerHTML = '';
      for (const id of MISSION_ORDER) {
        const m = MISSIONS[id];
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `m-card ${this.selectedMissionId === id ? 'active' : ''}`;
        const cleared = this.profile.cleared[id];
        const best = this.profile.bestScores[id] || 0;
        card.innerHTML = `
          <div class="m-code">${m.code}</div>
          <div class="m-name">${m.name}</div>
          <div class="m-sub">${m.subtitle}</div>
          <div class="m-meta">
            <span>${best > 0 ? `最高 ${best}` : '尚未出擊'}</span>
            <span class="m-clear">${cleared ? '★ 已通關' : ''}</span>
          </div>
        `;
        card.onclick = () => {
          this.selectedMissionId = id;
          this.mission = MISSIONS[id];
          this.world.build(MISSIONS[id]);
          this.world.setOptics('day');
          this.setupShowcaseHelicopter();
          this.enterMenuVisualState();
          renderMissionCards();
        };
        list.appendChild(card);
      }
      const cur = MISSIONS[this.selectedMissionId];
      briefEl.textContent = cur.briefing;
      tipEl.textContent = `戰術提示：${cur.recommendedTips}`;
    };

    const updateLobbyStats = () => {
      const st = this.computeCombinedStats();
      document.getElementById('lobby-bank-pts').textContent = `軍費 ${this.profile.bankCredits} PT`;
      const utp = document.getElementById('upgrade-tab-pts');
      if (utp) utp.textContent = `可用 ${this.profile.bankCredits} PT`;
      document.getElementById('st-hp').textContent = `${st.maxHp}`;
      document.getElementById('st-dmg').textContent = `${st.cannonDmg}`;
      document.getElementById('st-rkt').textContent = `x${st.rockets}`;
      document.getElementById('st-msl').textContent = `x${st.hellfires + st.sidewinders}`;
      document.getElementById('st-flr').textContent = `x${st.flares}`;
      const sbTag = document.getElementById('sb-tag');
      const sbName = document.getElementById('sb-name');
      const sbHint = document.querySelector('#showcase-badge .sb-hint');
      if (sbTag) sbTag.textContent = `${st.aircraft.unitTag} • ${st.aircraft.enName}`;
      if (sbName) sbName.textContent = `${st.aircraft.name}｜${st.paintDef.name}`;
      if (sbHint) sbHint.textContent = `${st.aircraft.cannon.shortName} • ${st.aircraft.rocket.shortName} • ${st.aircraft.atgm.shortName} • ${st.aircraft.aam.shortName}`;
    };

    const renderAircraftBar = () => {
      const el = document.getElementById('aircraft-bar');
      if (!el) return;
      el.innerHTML = '';
      ['ah1w', 'ah64e'].forEach((id) => {
        const ac = AIRCRAFT_CATALOG[id];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `ac-card ${this.hangar.aircraft === id ? 'active' : ''}`;
        b.innerHTML = `
          <div class="ac-unit">${ac.unit}</div>
          <div class="ac-name">${ac.name}</div>
          <div class="ac-spec">${ac.cannon.shortName}・${ac.atgm.shortName}・${ac.aam.shortName}</div>
        `;
        b.onclick = () => {
          if (this.hangar.aircraft === id) return;
          this.hangar.aircraft = id;
          // Auto-match authentic brigade paint when switching aircraft (still freely changeable!)
          this.hangar.paint = ac.defaultPaint;
          this.saveProfile();
          this.setupShowcaseHelicopter();
          this.enterMenuVisualState();
          this.refreshLobbyUI();
        };
        el.appendChild(b);
      });
    };

    const renderPaints = () => {
      const el = document.getElementById('hangar-paints');
      if (!el) return;
      el.innerHTML = '';
      HANGAR_CONFIG.paints.forEach((p) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `paint-card ${this.hangar.paint === p.id ? 'active' : ''}`;
        b.innerHTML = `
          <span class="paint-swatch" style="background:${p.swatch};"></span>
          <div>
            <div class="h-name">${p.name}</div>
            <div class="h-desc">${p.desc}</div>
          </div>
        `;
        b.onclick = () => {
          this.hangar.paint = p.id;
          this.saveProfile();
          this.updateHeroShowcaseVisual();
          renderPaints();
          updateLobbyStats();
        };
        el.appendChild(b);
      });
    };

    const buildHangarRow = (containerId, items, stateKey) => {
      const el = document.getElementById(containerId);
      if (!el) return;
      const draw = () => {
        el.innerHTML = '';
        items.forEach((it) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `h-card ${this.hangar[stateKey] === it.id ? 'active' : ''}`;
          b.innerHTML = `<div class="h-name">${it.name}</div><div class="h-desc">${it.desc}</div>`;
          b.onclick = () => {
            this.hangar[stateKey] = it.id;
            this.saveProfile();
            draw();
            updateLobbyStats();
          };
          el.appendChild(b);
        });
      };
      draw();
    };

    const renderPermUpgrades = () => {
      const el = document.getElementById('perm-upgrade-grid');
      if (!el) return;
      el.innerHTML = '';
      HANGAR_CONFIG.upgrades.forEach((u) => {
        const lv = this.profile.upgrades[u.id] || 0;
        const isMax = lv >= u.maxLevel;
        const cost = this.getUpgradeCost(u);
        const canBuy = !isMax && this.profile.bankCredits >= cost;
        const pips = Array.from({ length: u.maxLevel }, (_, idx) => `<span class="pip ${idx < lv ? 'on' : ''}"></span>`).join('');
        const card = document.createElement('div');
        card.className = 'perm-card';
        card.innerHTML = `
          <div class="perm-top"><span>${u.icon} ${u.name}</span><span class="perm-lv">Lv.${lv}/${u.maxLevel}</span></div>
          <div class="perm-pips">${pips}</div>
          <div class="perm-desc">${u.effectText(lv)}</div>
          <button type="button" class="perm-buy" ${canBuy ? '' : 'disabled'}>${isMax ? '已達最高等級 MAX' : `升級至 Lv.${lv + 1}（${cost} PT）`}</button>
        `;
        card.querySelector('.perm-buy').onclick = () => {
          if (!canBuy) return;
          this.profile.bankCredits -= cost;
          this.profile.upgrades[u.id] = lv + 1;
          this.saveProfile();
          this.audio.unlock();
          this.audio.playPickup();
          renderPermUpgrades();
          updateLobbyStats();
        };
        el.appendChild(card);
      });
    };

    this.refreshLobbyUI = () => {
      renderAircraftBar();
      renderMissionCards();
      renderPaints();
      buildHangarRow('hangar-cannons', HANGAR_CONFIG.cannons, 'cannon');
      buildHangarRow('hangar-loadouts', HANGAR_CONFIG.loadouts, 'loadout');
      renderPermUpgrades();
      updateLobbyStats();
    };
    this.refreshLobbyUI();

    document.querySelectorAll('.menu-tab').forEach((tab) => {
      tab.onclick = () => {
        const target = tab.dataset.tab;
        document.querySelectorAll('.menu-tab').forEach((t) => t.classList.toggle('active', t === tab));
        document.getElementById('tab-mission').classList.toggle('hidden', target !== 'mission');
        document.getElementById('tab-hangar').classList.toggle('hidden', target !== 'hangar');
        document.getElementById('tab-upgrades').classList.toggle('hidden', target !== 'upgrades');
      };
    });

    document.getElementById('btn-launch').onclick = () => this.startMission(this.selectedMissionId);
    document.querySelectorAll('.diff-btn[data-diff]').forEach((btn) => {
      btn.onclick = () => {
        this.difficultyKey = btn.dataset.diff;
        document.querySelectorAll('.diff-btn[data-diff]').forEach((b) => b.classList.toggle('active', b === btn));
        updateLobbyStats();
      };
    });
    const touchToggle = document.getElementById('btn-touch-toggle');
    if (touchToggle) {
      touchToggle.onclick = () => {
        document.body.classList.toggle('touch-mode');
        touchToggle.textContent = document.body.classList.contains('touch-mode') ? '手機觸控介面：開啟' : '手機觸控介面：關閉';
      };
    }
    document.getElementById('btn-upgrade-close').onclick = () => this.closeUpgradeMenu();
    document.getElementById('btn-resume').onclick = () => this.togglePause();
    document.getElementById('btn-pause-menu').onclick = () => this.returnToMenu();
    document.getElementById('btn-retry').onclick = () => this.startMission(this.selectedMissionId);
    document.getElementById('btn-end-menu').onclick = () => this.returnToMenu();

    // Direct Clickable Bottom Weapon Dock!
    document.querySelectorAll('.wd-slot').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.mode === 'play') this.selectWeapon(btn.dataset.weapon);
      });
    });
    const wdFlare = document.getElementById('wd-flare');
    if (wdFlare) {
      wdFlare.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (this.mode === 'play') this.deployFlares(); });
    }
    const wdWing = document.getElementById('wd-wingman');
    if (wdWing) {
      wdWing.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (this.mode === 'play') this.callWingmen(); });
    }
    const wdUp = document.getElementById('wd-upgrade');
    if (wdUp) {
      wdUp.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (this.mode === 'play') this.openUpgradeMenu(); });
    }
    const wdOpt = document.getElementById('wd-optics');
    if (wdOpt) {
      wdOpt.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (this.mode === 'play') this.cycleOptics(); });
    }
    const wdSeat = document.getElementById('wd-seat');
    if (wdSeat) {
      wdSeat.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (this.mode === 'play') this.toggleSeatMode(); });
    }
  }

  bindInputs() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Space' && this.mode === 'play') e.preventDefault();

      if (e.code === 'KeyM') {
        const muted = this.audio.toggleMute();
        const mb = document.getElementById('btn-mute');
        if (mb) mb.textContent = muted ? '音效:關' : '音效:開';
      }
      if (this.mode === 'upgrade' && (e.code === 'KeyB' || e.code === 'Escape')) {
        this.closeUpgradeMenu();
        return;
      }
      if (e.code === 'KeyP' && (this.mode === 'play' || this.mode === 'paused')) {
        this.togglePause();
        return;
      }
      if (this.mode !== 'play') return;

      if (e.code === 'Tab' && this.mode === 'play') {
        e.preventDefault();
        this.toggleSeatMode();
        return;
      }
      if (e.code === 'Digit1') this.selectWeapon('cannon');
      else if (e.code === 'Digit2') this.selectWeapon('hydra');
      else if (e.code === 'Digit3') this.selectWeapon('hellfire');
      else if (e.code === 'Digit4') this.selectWeapon('sidewinder');
      else if (e.code === 'KeyE') this.fireHydraRocket();
      else if (e.code === 'KeyQ') { this.selectWeapon('hellfire'); this.fireHellfire(); }
      else if (e.code === 'KeyR') { this.selectWeapon('sidewinder'); this.fireSidewinder(); }
      else if (e.code === 'KeyF' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.deployFlares();
      else if (e.code === 'KeyV' || e.code === 'KeyT') this.cycleOptics();
      else if (e.code === 'KeyZ') this.toggleZoom();
      else if (e.code === 'KeyG') this.callWingmen();
      else if (e.code === 'KeyB') this.openUpgradeMenu();
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.mode !== 'play') return;
      if (this.pointerLocked) {
        const sens = this.zoomed ? 0.0012 : 0.0024;
        this.player.yaw -= e.movementX * sens;
        this.player.pitch -= e.movementY * sens;
        this.mouseX = window.innerWidth * 0.5;
        this.mouseY = window.innerHeight * 0.5;
      } else {
        this.mouseX = e.clientX;
        this.mouseY = e.clientY;
      }
    });

    window.addEventListener('mousedown', (e) => {
      if (this.mode !== 'play') return;
      if (e.target.closest('button') || e.target.closest('#touch-deck') || e.target.closest('#weapon-dock')) return;
      this.audio.unlock();
      if (e.button === 0) {
        this.mouseDownLeft = true;
        // Keep free 1:1 cursor aiming by default for instant zero-delay "瞄哪打哪"!
      } else if (e.button === 2) {
        this.mouseDownRight = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDownLeft = false;
      if (e.button === 2) this.mouseDownRight = false;
    });

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('wheel', (e) => {
      if (this.mode !== 'play') return;
      this.cycleWeapon(e.deltaY > 0 ? 1 : -1);
    }, { passive: true });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas3d;
      if (this.pointerLocked) {
        this.mouseX = window.innerWidth * 0.5;
        this.mouseY = window.innerHeight * 0.5;
      }
    });

    this.setupTouchControls();
  }

  setupTouchControls() {
    const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || location.search.includes('touch=1');
    if (isTouch) document.body.classList.add('touch-mode');

    const joy = document.getElementById('joy-zone');
    const knob = document.getElementById('joy-knob');
    if (joy && knob) {
      let joyId = null;
      const updateJoy = (cx, cy) => {
        const r = joy.getBoundingClientRect();
        const dx = cx - (r.left + r.width / 2);
        const dy = cy - (r.top + r.height / 2);
        const maxR = r.width * 0.36;
        const mag = Math.hypot(dx, dy);
        const cl = Math.min(maxR, mag);
        const ang = Math.atan2(dy, dx);
        knob.style.transform = `translate(${Math.cos(ang) * cl}px, ${Math.sin(ang) * cl}px)`;
        this.touchInput.moveX = mag > 6 ? (Math.cos(ang) * cl) / maxR : 0;
        this.touchInput.moveY = mag > 6 ? (Math.sin(ang) * cl) / maxR : 0;
      };
      joy.addEventListener('pointerdown', (e) => {
        joyId = e.pointerId;
        joy.setPointerCapture(joyId);
        updateJoy(e.clientX, e.clientY);
      });
      joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) updateJoy(e.clientX, e.clientY); });
      const endJoy = (e) => {
        if (e.pointerId !== joyId) return;
        joyId = null;
        knob.style.transform = 'translate(0px, 0px)';
        this.touchInput.moveX = 0;
        this.touchInput.moveY = 0;
      };
      joy.addEventListener('pointerup', endJoy);
      joy.addEventListener('pointercancel', endJoy);
    }

    // Touch drag on viewport to steer yaw/pitch
    let lookId = null;
    let lastLx = 0, lastLy = 0;
    this.hudCanvas.addEventListener('pointerdown', (e) => {
      if (!document.body.classList.contains('touch-mode') || this.mode !== 'play') return;
      lookId = e.pointerId;
      lastLx = e.clientX;
      lastLy = e.clientY;
    });
    this.hudCanvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookId || this.mode !== 'play') return;
      const dx = e.clientX - lastLx;
      const dy = e.clientY - lastLy;
      lastLx = e.clientX;
      lastLy = e.clientY;
      this.player.yaw -= dx * 0.0055;
      this.player.pitch -= dy * 0.0045;
      this.mouseX = window.innerWidth * 0.5;
      this.mouseY = window.innerHeight * 0.5;
    });
    const endLook = (e) => { if (e.pointerId === lookId) lookId = null; };
    this.hudCanvas.addEventListener('pointerup', endLook);
    this.hudCanvas.addEventListener('pointercancel', endLook);

    const bindHold = (id, downFn, upFn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.classList.add('pressed'); downFn(); });
      const up = () => { el.classList.remove('pressed'); if (upFn) upFn(); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    };

    bindHold('btn-gun', () => { this.touchInput.fireGun = true; }, () => { this.touchInput.fireGun = false; });
    bindHold('btn-climb-up', () => { this.touchInput.climb = 1; }, () => { this.touchInput.climb = 0; });
    bindHold('btn-climb-down', () => { this.touchInput.climb = -1; }, () => { this.touchInput.climb = 0; });
    bindHold('btn-rocket', () => this.fireSecondary());
    bindHold('btn-flare', () => this.deployFlares());
    bindHold('btn-weapon-cycle', () => this.cycleWeapon(1));
    bindHold('btn-optics', () => this.cycleOptics());
    bindHold('btn-zoom', () => this.toggleZoom());
    bindHold('btn-seat', () => this.toggleSeatMode());
    bindHold('btn-wingman', () => this.callWingmen());
    bindHold('btn-upgrade', () => this.openUpgradeMenu());
    bindHold('btn-mute', () => {
      const m = this.audio.toggleMute();
      document.getElementById('btn-mute').textContent = m ? '音效:關' : '音效:開';
    });
    bindHold('btn-pause', () => this.togglePause());
  }

  updateTouchBadges() {
    const wNames = { cannon: '機砲', hydra: `火箭x${this.player.rockets}`, hellfire: `地獄火x${this.player.hellfires}`, sidewinder: `響尾蛇x${this.player.sidewinders}` };
    const rEl = document.getElementById('badge-rocket');
    const fEl = document.getElementById('badge-flare');
    if (rEl) rEl.textContent = wNames[this.player.activeWeapon] || '副武裝';
    if (fEl) fEl.textContent = `X${this.player.flares}`;
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.postfx.resize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.hudCanvas.width = Math.floor(w * dpr);
    this.hudCanvas.height = Math.floor(h * dpr);
    this.hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ============================================================
  // RENDER LOOP
  // ============================================================
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.mode === 'menu') {
      // Dramatic sweeping live 3D Canyon Bridge / Ocean Strait backdrop behind our Photorealistic Hero Aircraft Stage!
      this.time += dt;
      this.world.update(dt, this.time);
      if (this.camera.fov !== 56) {
        this.camera.fov = 56;
        this.camera.updateProjectionMatrix();
      }
      const sway = Math.sin(this.time * 0.22) * 35;
      const alt = 76 + Math.sin(this.time * 0.35) * 6;
      this.camera.position.set(sway, alt, 270);
      this.camera.lookAt(sway * 0.25, 36, -120);
      this.hudCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      this.postfx.render(this.scene, this.camera, this.time, 0, 0);
      return;
    }

    if (this.mode === 'play') {
      this.updateGameplay(dt);
    }

    const postMode = this.seatMode === 'gunner' ? 3 : (this.optics === 'flir' ? 1 : (this.optics === 'nvg' ? 2 : 0));
    this.postfx.render(this.scene, this.camera, this.time, postMode, this.explosionFlash);

    if (this.mode === 'play' || this.mode === 'paused' || this.mode === 'upgrade') {
      drawCockpitHUD(this.hudCtx, window.innerWidth, window.innerHeight, {
        player: this.player,
        optics: this.optics,
        zoomed: this.zoomed,
        enemies: this.enemies,
        missiles: this.missiles,
        pickups: this.pickups,
        wingmen: this.wingmen,
        lockedTarget: this.lockedTarget,
        lockProgress: this.lockProgress,
        activeWeapon: this.player.activeWeapon,
        boss: this.boss,
        bossSubsystems: this.bossSubsystems,
        missionState: this.missionState,
        radioMsg: this.radioMsg,
        hitMarkerTimer: this.hitMarkerTimer,
        damageFlash: this.damageFlash,
        damageAngle: this.damageAngle,
        incomingWarning: this.incomingWarning,
        terrainWarn: this.terrainWarn,
        time: this.time,
        reticleX: (this.pointerLocked || document.body.classList.contains('touch-mode')) ? window.innerWidth * 0.5 : this.mouseX,
        reticleY: (this.pointerLocked || document.body.classList.contains('touch-mode')) ? window.innerHeight * 0.5 : this.mouseY,
        pointerLocked: this.pointerLocked,
        weaponToast: this.weaponToast,
        popups: this.popups,
        environment: this.mission?.environment || 'canyon',
        seatMode: this.seatMode,
        waypointScreen: this.waypointScreen,
        csarProgress: this.csarProgress,
        aircraft: this.getActiveAircraft(),
      });
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__COBRA_GAME__ = new SuperCobra3DGame();
});
