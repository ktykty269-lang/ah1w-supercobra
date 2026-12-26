// Photorealistic Hybrid Military Units: Nano Banana HD Cutout Sprites + High-Detail Textured 3D Warships & Bosses
import * as THREE from '../lib/three.module.min.js';

const texLoader = new THREE.TextureLoader();
const _unitTexCache = {};

function loadUnitTex(path) {
  if (_unitTexCache[path]) return _unitTexCache[path];
  const tex = texLoader.load(path);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  _unitTexCache[path] = tex;
  return tex;
}

// Soft contact ground shadow & ocean wake textures
let _shadowTex = null;
function getShadowTexture() {
  if (_shadowTex) return _shadowTex;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.58)');
  g.addColorStop(0.65, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _shadowTex = new THREE.CanvasTexture(c);
  return _shadowTex;
}

let _wakeTex = null;
function getWakeTexture() {
  if (_wakeTex) return _wakeTex;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  // V-shaped realistic frothy white sea wake behind vessels!
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(235,248,255,0.75)');
  grad.addColorStop(0.45, 'rgba(210,238,255,0.42)');
  grad.addColorStop(1, 'rgba(200,235,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(64, 8);
  ctx.lineTo(122, 250);
  ctx.lineTo(84, 240);
  ctx.lineTo(64, 48);
  ctx.lineTo(44, 240);
  ctx.lineTo(6, 250);
  ctx.closePath();
  ctx.fill();
  _wakeTex = new THREE.CanvasTexture(c);
  return _wakeTex;
}

// High-detail weathered steel armor texture for 3D warships & fortresses
let _panelTexCache = null;
function getArmorPanelTexture() {
  if (_panelTexCache) return _panelTexCache;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8cfd6';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = (i * 67) % 256;
    const y = (i * 113) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x, y, 8, 4);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
  }
  for (let x = 0; x < 256; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  _panelTexCache = tex;
  return tex;
}

function makeMat(color, opts = {}) {
  const m = new THREE.MeshStandardMaterial({
    color,
    map: opts.textured ? getArmorPanelTexture() : (opts.map || null),
    roughness: opts.roughness ?? 0.50,
    metalness: opts.metalness ?? 0.38,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    flatShading: opts.flatShading ?? false,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    depthWrite: opts.depthWrite ?? true,
  });
  m.userData.origColor = color;
  m.userData.origEmissive = opts.emissive ?? 0x000000;
  m.userData.origEmissiveIntensity = opts.emissiveIntensity ?? 0;
  m.userData.thermal = opts.thermal || 'warm';
  return m;
}

function addBox(parent, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}

function addCyl(parent, rt, rb, h, seg, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}

function addPhotorealUnitSprite(parent, texPath, width, height, yOffset, tintHex = 0xffffff, addGroundShadow = false) {
  const tex = loadUnitTex(texPath);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    color: tintHex,
    transparent: true,
    alphaTest: 0.08,
    fog: true,
  });
  mat.userData.origColor = tintHex;
  mat.userData.thermal = 'hot';
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(width, height, 1);
  sprite.position.set(0, yOffset, 0);
  parent.add(sprite);

  if (addGroundShadow) {
    const sMat = new THREE.MeshBasicMaterial({
      map: getShadowTexture(),
      transparent: true,
      depthWrite: false,
    });
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.95, width * 0.95), sMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.4;
    parent.add(sh);
  }
  return sprite;
}

function addVesselWake(parent, width, length, zOff) {
  const wakeMat = new THREE.MeshBasicMaterial({
    map: getWakeTexture(),
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(width, length), wakeMat);
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(0, 0.35, zOff);
  parent.add(wake);
  return wake;
}

// ============================================================
// 1. 3D OVERHEAD ROTOR & CHIN GUN MUZZLE RIG
// ============================================================
export function createCobraCockpit() {
  const root = new THREE.Group();
  root.userData.isCockpit = true;

  const rotorPivot = new THREE.Group();
  rotorPivot.position.set(0, 0.86, -0.35);
  const bladeMat = makeMat(0x0c0f14, {
    transparent: true,
    opacity: 0.22,
    roughness: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
    thermal: 'cockpit',
  });
  const tipMat = makeMat(0xe5c44c, {
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
    thermal: 'cockpit',
  });
  addBox(rotorPivot, 5.4, 0.015, 0.20, 0, 0, 0, bladeMat);
  addBox(rotorPivot, 0.32, 0.016, 0.20, 2.55, 0, 0, tipMat);
  addBox(rotorPivot, 0.32, 0.016, 0.20, -2.55, 0, 0, tipMat);
  // Secondary perpendicular blades (toggled visible for 4-blade AH-64E Apache!)
  const crossBlades = new THREE.Group();
  addBox(crossBlades, 0.20, 0.015, 5.4, 0, 0, 0, bladeMat);
  addBox(crossBlades, 0.20, 0.016, 0.32, 0, 0, 2.55, tipMat);
  addBox(crossBlades, 0.20, 0.016, 0.32, 0, 0, -2.55, tipMat);
  crossBlades.visible = false;
  rotorPivot.add(crossBlades);
  const discMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 2.7, 28),
    makeMat(0x10151c, { transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false, thermal: 'cockpit' })
  );
  discMesh.rotation.x = Math.PI / 2;
  rotorPivot.add(discMesh);
  root.add(rotorPivot);

  const barrelGroup = new THREE.Group();
  const muzzleFlashMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: 0xffe480, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  muzzleFlashMesh.position.set(0, -0.62, -2.85);
  muzzleFlashMesh.scale.set(1.4, 1.4, 2.4);
  muzzleFlashMesh.visible = false;
  root.add(muzzleFlashMesh);

  const muzzleLight = new THREE.PointLight(0xffb444, 0, 12);
  muzzleLight.position.set(0, -0.62, -2.6);
  root.add(muzzleLight);

  const warnLedMat = makeMat(0x3a1010, { emissive: 0xff2222, emissiveIntensity: 0, thermal: 'cockpit' });
  return { root, rotorPivot, crossBlades, barrelGroup, muzzleFlashMesh, muzzleLight, warnLedMat };
}

// ============================================================
// 1B. HANGAR 3D SHOWCASE AH-1W SUPERCOBRA (live-repaintable!)
// ============================================================
export function createShowcaseCobra(paintDef) {
  const root = new THREE.Group();
  const hullMat = makeMat(paintDef?.hullHex ?? 0x4b5e47, { textured: true, roughness: 0.42, metalness: 0.42 });
  const accentMat = makeMat(paintDef?.accentHex ?? 0x2f3b2e, { textured: true, roughness: 0.52, metalness: 0.35 });
  const stripeMat = makeMat(paintDef?.stripeHex ?? 0xd9c25b, { roughness: 0.35, metalness: 0.5 });
  const glassMat = makeMat(0x162938, { roughness: 0.12, metalness: 0.88, emissive: 0x0b2e20, emissiveIntensity: 0.35 });
  const steelMat = makeMat(0x282f38, { roughness: 0.32, metalness: 0.78 });
  const bladeMat = makeMat(0x181c22, { roughness: 0.65, metalness: 0.35 });
  const tipMat = makeMat(0xf0c946, { roughness: 0.4 });
  const missileMat = makeMat(0xdbe3ea, { roughness: 0.35, metalness: 0.45 });

  // Slim iconic AH-1W narrow fuselage & tapered nose
  addBox(root, 2.0, 2.2, 10.6, 0, 1.5, 0.2, hullMat);
  addBox(root, 1.8, 1.5, 4.4, 0, 1.15, 7.2, hullMat, 0.08, 0, 0);
  // TADS chin targeting sensor turret + M197 3-barrel 20mm rotary cannon!
  addBox(root, 1.1, 0.9, 1.4, 0, 0.55, 8.9, accentMat);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    addCyl(root, 0.06, 0.07, 2.6, 6, Math.cos(a) * 0.12, 0.18 + Math.sin(a) * 0.12, 10.0, steelMat, Math.PI / 2, 0, 0);
  }
  // Stepped flat-pane tandem cockpit canopy (front gunner + rear pilot!)
  addBox(root, 1.65, 1.25, 3.2, 0, 2.45, 4.8, glassMat, 0.24, 0, 0);
  addBox(root, 1.72, 1.45, 3.6, 0, 2.85, 1.8, glassMat, 0.06, 0, 0);
  // Twin T700 turbine engine nacelles & exhausts
  addCyl(root, 0.68, 0.62, 5.2, 10, -1.15, 2.55, -2.2, accentMat, Math.PI / 2, 0, 0);
  addCyl(root, 0.68, 0.62, 5.2, 10, 1.15, 2.55, -2.2, accentMat, Math.PI / 2, 0, 0);
  addCyl(root, 0.45, 0.45, 0.9, 10, -1.15, 2.55, -5.0, steelMat, Math.PI / 2, 0, 0);
  addCyl(root, 0.45, 0.45, 0.9, 10, 1.15, 2.55, -5.0, steelMat, Math.PI / 2, 0, 0);
  // Squadron accent stripes along fuselage sides
  addBox(root, 2.08, 0.28, 7.2, 0, 1.55, 0.2, stripeMat);

  // Swept Tail Boom, Horizontal Elevators, Tall Vertical Fin & Tail Rotor
  addBox(root, 0.95, 1.15, 10.2, 0, 1.85, -9.8, hullMat, 0.04, 0, 0);
  addBox(root, 4.4, 0.18, 1.2, 0, 1.85, -10.8, accentMat);
  addBox(root, 0.35, 3.8, 2.2, 0, 3.3, -14.8, hullMat, -0.22, 0, 0);
  addBox(root, 0.42, 0.55, 2.0, 0, 4.3, -15.0, stripeMat, -0.22, 0, 0);
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-0.5, 4.35, -15.3);
  addBox(tailRotor, 0.08, 3.2, 0.28, 0, 0, 0, bladeMat);
  root.add(tailRotor);

  // Stub Wings loaded with Hydra 70 Rocket Pods, Hellfire Quad Racks & Sidewinders!
  addBox(root, 9.6, 0.34, 2.1, 0, 1.55, 0.4, hullMat);
  [-1, 1].forEach((side) => {
    // Inner Hydra 70 19-tube rocket pod
    addCyl(root, 0.52, 0.52, 2.6, 12, side * 2.55, 0.85, 0.6, accentMat, Math.PI / 2, 0, 0);
    // Outer AGM-114 Hellfire twin missiles
    addCyl(root, 0.14, 0.14, 2.8, 8, side * 3.9, 0.95, 0.7, steelMat, Math.PI / 2, 0, 0);
    addCyl(root, 0.14, 0.14, 2.8, 8, side * 4.3, 0.95, 0.7, steelMat, Math.PI / 2, 0, 0);
    // Wingtip AIM-9 Sidewinder air-to-air missile
    addCyl(root, 0.12, 0.12, 3.6, 8, side * 4.95, 1.55, 0.5, missileMat, Math.PI / 2, 0, 0);
  });

  // Landing Skids
  [-1.25, 1.25].forEach((sx) => {
    addCyl(root, 0.11, 0.11, 8.2, 8, sx, -0.55, 1.2, steelMat, Math.PI / 2, 0, 0);
    addBox(root, 0.14, 1.4, 0.22, sx * 0.85, 0.1, 3.2, steelMat, 0, 0, sx > 0 ? -0.32 : 0.32);
    addBox(root, 0.14, 1.4, 0.22, sx * 0.85, 0.1, -1.4, steelMat, 0, 0, sx > 0 ? -0.32 : 0.32);
  });

  // Main Rotor Hub & Wide Twin AH-1W Blades (with yellow tips)
  addCyl(root, 0.45, 0.55, 1.35, 10, 0, 3.7, -0.2, steelMat);
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 4.35, -0.2);
  addBox(mainRotor, 19.5, 0.10, 0.78, 0, 0, 0, bladeMat);
  addBox(mainRotor, 0.9, 0.11, 0.80, 9.3, 0, 0, tipMat);
  addBox(mainRotor, 0.9, 0.11, 0.80, -9.3, 0, 0, tipMat);
  root.add(mainRotor);

  // Subtle navigation strobes (red port, green starboard)
  const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  portLight.position.set(-4.85, 1.75, 0.4);
  const stbdLight = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0x3dff8b }));
  stbdLight.position.set(4.85, 1.75, 0.4);
  root.add(portLight, stbdLight);

  root.userData = { mainRotor, tailRotor, hullMat, accentMat, stripeMat };
  return root;
}

export function createShowcaseApache(paintDef) {
  // Iconic ROCA 601st Brigade AH-64E Apache Guardian:
  // Wide armored fuselage, cheek avionics sponsons, AN/APG-78 Longbow mushroom radar atop 4-blade main rotor,
  // wheeled landing gear, chin M230 30mm chain gun, M261 19-tube rocket pods, quad AGM-114L racks & wingtip AIM-92 Stingers!
  const root = new THREE.Group();
  const hullMat = makeMat(paintDef?.hullHex ?? 0x3a4636, { textured: true, roughness: 0.44, metalness: 0.42 });
  const accentMat = makeMat(paintDef?.accentHex ?? 0x222921, { textured: true, roughness: 0.54, metalness: 0.35 });
  const stripeMat = makeMat(paintDef?.stripeHex ?? 0xc2b26b, { roughness: 0.35, metalness: 0.5 });
  const glassMat = makeMat(0x162938, { roughness: 0.12, metalness: 0.88, emissive: 0x0b2e20, emissiveIntensity: 0.38 });
  const steelMat = makeMat(0x262c34, { roughness: 0.34, metalness: 0.78 });
  const wheelMat = makeMat(0x17191c, { roughness: 0.9, metalness: 0.1 });
  const bladeMat = makeMat(0x181c22, { roughness: 0.65, metalness: 0.35 });
  const tipMat = makeMat(0xf0c946, { roughness: 0.4 });
  const stingerMat = makeMat(0x526149, { roughness: 0.48, metalness: 0.35 });

  // Muscular wide AH-64E armored fuselage + side cheek EFAB avionics sponsons
  addBox(root, 2.75, 2.35, 10.4, 0, 1.85, 0.2, hullMat);
  addBox(root, 3.65, 1.15, 6.2, 0, 1.35, 2.6, accentMat); // Iconic side cheek sponsons!
  addBox(root, 2.1, 1.45, 3.6, 0, 1.55, 6.8, hullMat, 0.06, 0, 0);
  // Dual-tier nose TADS / M-TADS & PNVS night-vision turret
  addCyl(root, 0.62, 0.68, 1.25, 10, 0, 1.45, 8.9, accentMat, Math.PI / 2, 0, 0);
  addCyl(root, 0.38, 0.42, 0.75, 10, 0, 2.25, 8.5, steelMat, Math.PI / 2, 0, 0);
  // Under-chin M230 30mm single-barrel Chain Gun!
  addBox(root, 0.75, 0.65, 1.5, 0, 0.45, 5.2, steelMat);
  addCyl(root, 0.12, 0.16, 3.6, 8, 0, 0.32, 7.6, steelMat, Math.PI / 2, 0, 0);

  // Flat-pane angular stepped tandem cockpit canopy
  addBox(root, 2.05, 1.35, 3.3, 0, 2.95, 4.4, glassMat, 0.24, 0, 0);
  addBox(root, 2.15, 1.55, 3.6, 0, 3.35, 1.3, glassMat, 0.05, 0, 0);

  // Wide-spaced Twin T700-GE-701D Engine Pods with Black Hole IR suppressors
  addCyl(root, 0.82, 0.78, 5.4, 12, -1.85, 2.75, -1.4, accentMat, Math.PI / 2, 0, 0);
  addCyl(root, 0.82, 0.78, 5.4, 12, 1.85, 2.75, -1.4, accentMat, Math.PI / 2, 0, 0);
  addBox(root, 1.2, 0.75, 1.8, -1.85, 2.75, -4.4, steelMat);
  addBox(root, 1.2, 0.75, 1.8, 1.85, 2.75, -4.4, steelMat);
  addBox(root, 3.72, 0.26, 5.8, 0, 1.45, 2.6, stripeMat);

  // Tail Boom, Stabilator, Swept Fin & Scissors 4-Blade Tail Rotor
  addBox(root, 1.15, 1.35, 10.6, 0, 2.15, -9.8, hullMat, 0.03, 0, 0);
  addBox(root, 5.0, 0.20, 1.35, 0, 1.45, -13.2, accentMat);
  addBox(root, 0.42, 4.1, 2.3, 0, 3.75, -14.8, hullMat, -0.24, 0, 0);
  addBox(root, 0.48, 0.58, 2.1, 0, 4.75, -15.0, stripeMat, -0.24, 0, 0);
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-0.62, 4.55, -15.2);
  addBox(tailRotor, 0.08, 3.4, 0.26, 0, 0, 0, bladeMat);
  addBox(tailRotor, 0.08, 0.26, 3.4, 0, 0, 0, bladeMat, 0.45, 0, 0);
  root.add(tailRotor);

  // Heavy Stub Wings: 4 Pylons + Wingtip Twin AIM-92 Stinger ATAS Launchers!
  addBox(root, 10.8, 0.42, 2.4, 0, 1.85, 0.3, hullMat);
  [-1, 1].forEach((side) => {
    // Inner Pylon: Quad AGM-114L Longbow Hellfire Rack (4 missiles!)
    for (let m = 0; m < 4; m++) {
      const mx = side * (2.25 + (m % 2) * 0.48);
      const my = 1.12 - Math.floor(m / 2) * 0.36;
      addCyl(root, 0.13, 0.13, 3.1, 8, mx, my, 0.7, steelMat, Math.PI / 2, 0, 0);
    }
    // Outer Pylon: M261 19-Tube Hydra 70 Rocket Pod
    addCyl(root, 0.62, 0.62, 2.8, 14, side * 4.1, 1.05, 0.55, accentMat, Math.PI / 2, 0, 0);
    // Wingtip: Dual AIM-92 Stinger Air-to-Air Missile Pod!
    addBox(root, 0.55, 0.55, 3.1, side * 5.55, 1.85, 0.4, stingerMat);
  });

  // Iconic AH-64E Wheeled Main Landing Gear + Tail Wheel (instead of skids!)
  [-1.95, 1.95].forEach((wx) => {
    addBox(root, 0.22, 1.5, 0.35, wx * 0.85, 0.75, 2.8, steelMat, 0, 0, wx > 0 ? -0.35 : 0.35);
    addCyl(root, 0.68, 0.68, 0.48, 12, wx, 0.0, 2.8, wheelMat, 0, 0, Math.PI / 2);
  });
  addCyl(root, 0.32, 0.32, 0.25, 10, 0, 0.35, -14.2, wheelMat, 0, 0, Math.PI / 2);

  // 4-Blade Main Rotor + Iconic Mushroom-Shaped AN/APG-78 Longbow Millimeter-Wave Radar Dome on Top!
  addCyl(root, 0.52, 0.62, 1.4, 12, 0, 4.1, -0.2, steelMat);
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 4.75, -0.2);
  addBox(mainRotor, 20.5, 0.11, 0.62, 0, 0, 0, bladeMat);
  addBox(mainRotor, 0.62, 0.11, 20.5, 0, 0, 0, bladeMat);
  addBox(mainRotor, 0.8, 0.12, 0.64, 9.8, 0, 0, tipMat);
  addBox(mainRotor, 0.8, 0.12, 0.64, -9.8, 0, 0, tipMat);
  addBox(mainRotor, 0.64, 0.12, 0.8, 0, 0, 9.8, tipMat);
  addBox(mainRotor, 0.64, 0.12, 0.8, 0, 0, -9.8, tipMat);
  root.add(mainRotor);

  // AN/APG-78 Longbow Radar Cheese-Wheel Dome (sits proudly above the main rotor!)
  const longbowMast = addCyl(root, 0.32, 0.36, 1.25, 10, 0, 5.25, -0.2, steelMat);
  const longbowDome = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.55, 0.92, 18), accentMat);
  longbowDome.position.set(0, 5.95, -0.2);
  const longbowBand = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.56, 0.22, 18), stripeMat);
  longbowBand.position.set(0, 5.95, -0.2);
  root.add(longbowDome, longbowBand, longbowMast);

  // Navigation strobes
  const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  portLight.position.set(-5.6, 2.2, 0.4);
  const stbdLight = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0x3dff8b }));
  stbdLight.position.set(5.6, 2.2, 0.4);
  root.add(portLight, stbdLight);

  root.userData = { mainRotor, tailRotor, longbowDome, hullMat, accentMat, stripeMat };
  return root;
}

export function applyShowcasePaint(cobraMesh, paintDef) {
  if (!cobraMesh || !paintDef) return;
  const { hullMat, accentMat, stripeMat } = cobraMesh.userData || {};
  if (hullMat) hullMat.color.setHex(paintDef.hullHex);
  if (accentMat) accentMat.color.setHex(paintDef.accentHex);
  if (stripeMat) stripeMat.color.setHex(paintDef.stripeHex);
}

// ============================================================
// 2. PHOTOREALISTIC NANO BANANA HD UNITS & DETAILED 3D WARSHIPS
// ============================================================
export function createEnemyMesh(type) {
  const g = new THREE.Group();
  const parts = {};

  if (type === 'tank') {
    addPhotorealUnitSprite(g, './assets/hd/unit_tank.png', 18, 18, 6.2, 0xffffff, true);
    g.userData.radius = 7.5;
  } else if (type === 'sam') {
    addPhotorealUnitSprite(g, './assets/hd/unit_sam.png', 19, 19, 7.0, 0xffffff, true);
    g.userData.radius = 7.8;
  } else if (type === 'aa') {
    // Weathered sand-tinted SAM/SPAAG variant
    addPhotorealUnitSprite(g, './assets/hd/unit_sam.png', 16.5, 16.5, 6.2, 0xe8d9be, true);
    g.userData.radius = 7.0;
  } else if (type === 'heli') {
    addPhotorealUnitSprite(g, './assets/hd/unit_heli.png', 24, 24, 0, 0xffffff, false);
    g.userData.radius = 8.5;
  } else if (type === 'jet') {
    addPhotorealUnitSprite(g, './assets/hd/unit_jet.png', 26, 26, 0, 0xffffff, false);
    g.userData.radius = 9.0;
  } else if (type === 'drone') {
    // Sleek dark high-speed combat UAV variant using fighter silhouette scaled compact + glowing red optic
    addPhotorealUnitSprite(g, './assets/hd/unit_jet.png', 14.5, 14.5, 0, 0x9aa4b0, false);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3322 }));
    eye.position.set(0, -1.2, 1.5);
    g.add(eye);
    g.userData.radius = 5.6;
  } else if (type === 'wingman') {
    // Friendly ROCA 602nd AH-1W SuperCobra Wingman + bright green IFF beacon!
    addPhotorealUnitSprite(g, './assets/hd/showcase_ah1w.png', 28, 16, 0, 0xffffff, false);
    const iff = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 8), new THREE.MeshBasicMaterial({ color: 0x38ff88 }));
    iff.position.set(0, -3.5, 0);
    g.add(iff);
    g.userData.radius = 7.0;
  } else if (type === 'boss_gunship') {
    // Photorealistic Colossal Twin-Rotor Stealth Heavy Assault Gunship Boss!
    addPhotorealUnitSprite(g, './assets/hd/boss_gunship.png', 66, 38, 0, 0xffffff, false);
    const glow = new THREE.PointLight(0xff4422, 6, 65);
    glow.position.set(0, -4, 0);
    g.add(glow);
    g.userData.radius = 22.0;
    g.userData.subsystemsDef = [
      { id: 'eng_l', label: '左渦輪引擎吊艙', role: 'flak',  offset: [-18, 2, 0],  radius: 9.0, hp: 260 },
      { id: 'pod_r', label: '右飛彈掛架吊艙', role: 'sam',   offset: [18, 2, 0],   radius: 9.0, hp: 260 },
      { id: 'rad_c', label: '機腹雷達罩',     role: 'radar', offset: [0, -10, 4],  radius: 8.5, hp: 240 },
    ];
  } else if (type === 'boss_fortress') {
    // Photorealistic Colossal Mobile Armored SAM & Phased-Array Radar Fortress Boss!
    addPhotorealUnitSprite(g, './assets/hd/boss_fortress.png', 66, 37, 15.5, 0xffffff, true);
    const glow = new THREE.PointLight(0xff4422, 5, 55);
    glow.position.set(0, 18, 6);
    g.add(glow);
    g.userData.radius = 24.0;
    g.userData.subsystemsDef = [
      { id: 'radar', label: '頂部相控陣雷達', role: 'radar', offset: [-4, 28, 0],  radius: 9.0, hp: 250 },
      { id: 'flak',  label: '雙聯裝防空快砲', role: 'flak',  offset: [18, 16, 4],  radius: 8.5, hp: 250 },
      { id: 'sam',   label: '重型 SAM 飛彈巢', role: 'sam',  offset: [2, 18, 8],   radius: 8.5, hp: 260 },
    ];
  } else if (type === 'depot') {
    // Photorealistic Military Fuel Storage Depot & Radar Bunker!
    addPhotorealUnitSprite(g, './assets/hd/unit_depot.png', 27, 27, 10.5, 0xffffff, true);
    g.userData.radius = 10.5;
  } else if (type === 'lcac') {
    // Photorealistic Amphibious Assault Hovercraft (LCAC with carried MBT) + foaming sea wake!
    addPhotorealUnitSprite(g, './assets/hd/unit_lcac.png', 30, 30, 9.5, 0xffffff, false);
    addVesselWake(g, 18, 40, -24);
    g.userData.radius = 11.5;
  } else if (type === 'boat') {
    // Photorealistic Fast Guided-Missile Corvette + foaming sea wake!
    addPhotorealUnitSprite(g, './assets/hd/unit_frigate.png', 38, 22, 6.5, 0xdbe6f0, false);
    addVesselWake(g, 14, 38, -24);
    g.userData.radius = 10.5;
  } else if (type === 'frigate') {
    // Photorealistic Full-Size Type 054A Stealth Guided-Missile Frigate + foaming sea wake!
    addPhotorealUnitSprite(g, './assets/hd/unit_frigate.png', 62, 35, 11.0, 0xffffff, false);
    addVesselWake(g, 22, 58, -42);
    g.userData.radius = 19.0;
  } else if (type === 'boss_carrier') {
    // Photorealistic Colossal Type 075 Amphibious Assault Carrier Warship + huge foaming sea wake!
    addPhotorealUnitSprite(g, './assets/hd/boss_carrier.png', 118, 66, 22.0, 0xffffff, false);
    addVesselWake(g, 46, 95, -72);
    g.userData.radius = 40.0;
    g.userData.subsystemsDef = [
      { id: 'ciws',  label: '艦首 CIWS 快砲', role: 'flak',  offset: [-28, 16, 22], radius: 11.0, hp: 280 },
      { id: 'sam',   label: '艦尾 SAM 飛彈井', role: 'sam',  offset: [30, 18, -20], radius: 11.0, hp: 290 },
      { id: 'radar', label: '艦島相控陣雷達', role: 'radar', offset: [4, 38, 0],    radius: 11.5, hp: 280 },
    ];
  } else if (type === 'supply_repair' || type === 'supply_ammo') {
    const isRepair = type === 'supply_repair';
    const crateMat = makeMat(isRepair ? 0x28c468 : 0xf28c24, {
      emissive: isRepair ? 0x106e35 : 0x7a3a08,
      emissiveIntensity: 0.9,
      textured: true,
      thermal: 'hot',
    });
    const chuteMat = makeMat(0xf2f4f7, { thermal: 'warm', side: THREE.DoubleSide });
    addBox(g, 3.8, 3.2, 3.8, 0, 0, 0, crateMat);
    const chute = new THREE.Mesh(new THREE.SphereGeometry(4.6, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), chuteMat);
    chute.position.set(0, 6.6, 0);
    g.add(chute);
    addCyl(g, 0.06, 0.06, 6.8, 4, -1.7, 3.6, 0, chuteMat, 0, 0, -0.25);
    addCyl(g, 0.06, 0.06, 6.8, 4, 1.7, 3.6, 0, chuteMat, 0, 0, 0.25);
    g.userData.radius = 7.0;
  }

  g.userData.parts = parts;
  return g;
}

// ============================================================
// 3. THERMAL / OPTICS MODE MATERIAL TRANSFORMER (DAY / FLIR / NVG)
// ============================================================
export function applyOpticsToObject(obj, mode) {
  obj.traverse((child) => {
    if ((!child.isMesh && !child.isSprite) || !child.material) return;
    const mat = child.material;
    if (mat.userData.origColor === undefined) return;
    const tag = mat.userData.thermal || 'warm';
    if (tag === 'cockpit') return;

    if (mode === 'day') {
      mat.color.setHex(mat.userData.origColor);
      if (mat.emissive) {
        mat.emissive.setHex(mat.userData.origEmissive || 0x000000);
        mat.emissiveIntensity = mat.userData.origEmissiveIntensity || 0;
      }
    } else if (mode === 'flir') {
      if (tag === 'hot') {
        mat.color.setHex(0xffffff);
        if (mat.emissive) {
          mat.emissive.setHex(0xf2f7ff);
          mat.emissiveIntensity = 1.15;
        }
      } else if (tag === 'warm') {
        mat.color.setHex(0x8894a0);
        if (mat.emissive) {
          mat.emissive.setHex(0x3a434d);
          mat.emissiveIntensity = 0.35;
        }
      } else {
        mat.color.setHex(0x1b2128);
        if (mat.emissive) {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
    } else if (mode === 'nvg') {
      if (tag === 'hot') {
        mat.color.setHex(0xb8ffcb);
        if (mat.emissive) {
          mat.emissive.setHex(0x4dff88);
          mat.emissiveIntensity = 0.72;
        }
      } else if (tag === 'warm') {
        mat.color.setHex(0x4cb86c);
        if (mat.emissive) {
          mat.emissive.setHex(0x145229);
          mat.emissiveIntensity = 0.3;
        }
      } else {
        mat.color.setHex(0x1d472b);
        if (mat.emissive) {
          mat.emissive.setHex(0x0b2414);
          mat.emissiveIntensity = 0.25;
        }
      }
    }
  });
}
