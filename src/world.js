// V4.0 Story Set-Piece Battlefield World:
// - Friendly Takeoff Helipad / Assault Carrier Deck (H-pad + flashing deck lights + control tower!)
// - Giant Steel Suspension Canyon Bridge (OP-01 / OP-03) & Coastal Naval Port Complex (OP-02)
// - ZERO crude N64 cone trees! Real PBR military architecture, burning oil towers, CSAR green smoke beacon!
// - Custom GLSL Photorealistic Ocean Shader + Dynamic Weather & Lightning
import * as THREE from '../lib/three.module.min.js';

const texLoader = new THREE.TextureLoader();
const _texCache = {};

function loadHDTex(path, repeatX = 1, repeatY = 1, mirrorX = false) {
  const key = `${path}:${repeatX}:${repeatY}:${mirrorX}`;
  if (_texCache[key]) return _texCache[key];
  const tex = texLoader.load(path);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = mirrorX ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
  tex.wrapT = mirrorX ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  _texCache[key] = tex;
  return tex;
}

function createHelipadTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#333a42';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#f5d442';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f5d442';
  ctx.fillRect(82, 68, 22, 120);
  ctx.fillRect(152, 68, 22, 120);
  ctx.fillRect(82, 116, 92, 22);
  return new THREE.CanvasTexture(c);
}

export function sampleHeight(x, z, env) {
  if (env === 'strait') {
    const distCenter = Math.abs(x);
    const island1 = Math.exp(-(((x + 410) ** 2 + (z + 240) ** 2) / 36000)) * 84;
    const island2 = Math.exp(-(((x - 430) ** 2 + (z - 160) ** 2) / 44000)) * 96;
    const island3 = Math.exp(-(((x + 350) ** 2 + (z - 500) ** 2) / 30000)) * 68;
    const island4 = Math.exp(-(((x - 370) ** 2 + (z + 580) ** 2) / 38000)) * 76;
    const ridge = Math.max(0, (distCenter - 640) * 0.22);
    const crag = (Math.sin(x * 0.018) * Math.cos(z * 0.018) + Math.sin(x * 0.045 + z * 0.038) * 0.45) * 9.5;
    return island1 + island2 + island3 + island4 + ridge + crag - 12;
  }

  // Canyon / Night Valley: carved central river gorge under the giant bridge (z ≈ -40) + flat takeoff pad at (0, 520)!
  const padDist = Math.hypot(x, z - 520);
  const padFlatten = Math.min(1, Math.max(0, (padDist - 45) / 70));
  const r = Math.hypot(x, z);
  const rim = Math.max(0, (r - 620) * 0.22);
  const w1 = Math.sin(x * 0.0065) * Math.cos(z * 0.0065) * 28;
  const w2 = Math.sin(x * 0.014 + 1.3) * Math.sin(z * 0.013 - 0.7) * 14;
  const w3 = Math.cos(x * 0.028 - z * 0.022) * 5.2;
  // Dramatic canyon walls flanking left/right of the central attack corridor!
  const corridorWalls = Math.pow(Math.max(0, (Math.abs(x) - 180) / 340), 1.6) * 78;
  let h = ((w1 + w2 + w3) * 0.55 + corridorWalls + rim) * padFlatten;
  if (env === 'canyon' && h > 24) {
    h = 24 + Math.floor((h - 24) / 8) * 8 + ((h - 24) % 8) * 0.35;
  } else if (env === 'night') {
    h *= 1.22;
  }
  return Math.max(0, h);
}

function createRealisticOceanMaterial(oceanTex, sunDir, horizonHex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTex: { value: oceanTex },
      uSunDir: { value: sunDir.clone().normalize() },
      uHorizonColor: { value: new THREE.Color(horizonHex) },
      uDeepColor: { value: new THREE.Color(0x0b2a42) },
      uShallowColor: { value: new THREE.Color(0x1f5f7a) },
      uSkyReflect: { value: new THREE.Color(0xd9cfd0) },
      uOpticsMode: { value: 0 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.028 + uTime * 1.65) * cos(wp.z * 0.024 + uTime * 1.25);
        float w2 = sin(wp.x * 0.065 - uTime * 2.1 + wp.z * 0.052) * 0.45;
        wp.y += (w1 + w2) * 0.85;
        vWave = w1 + w2;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uTex;
      uniform vec3 uSunDir;
      uniform vec3 uHorizonColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyReflect;
      uniform int uOpticsMode;
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        vec2 uv1 = vWorldPos.xz * 0.0085 + vec2(uTime * 0.014, uTime * 0.009);
        vec2 uv2 = vWorldPos.xz * 0.021 - vec2(uTime * 0.011, -uTime * 0.016);
        vec3 t1 = texture2D(uTex, uv1).rgb;
        vec3 t2 = texture2D(uTex, uv2).rgb;
        vec3 waveTex = mix(t1, t2, 0.45);

        vec3 N = normalize(vec3((t1.r - t2.g) * 0.55, 1.0, (t2.r - t1.b) * 0.55));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);

        vec3 waterCol = mix(uDeepColor, uShallowColor, clamp(waveTex.b * 1.2 + vWave * 0.12, 0.0, 1.0));
        waterCol = mix(waterCol, waveTex * 0.95, 0.52);
        waterCol = mix(waterCol, uSkyReflect, clamp(fresnel * 0.82 + 0.08, 0.0, 0.92));

        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 96.0);
        float broadSpec = pow(max(dot(N, H), 0.0), 16.0);
        waterCol += vec3(1.0, 0.93, 0.82) * (spec * 1.7 + broadSpec * 0.25);

        float foam = smoothstep(0.66, 0.90, (waveTex.r + waveTex.g + waveTex.b) / 3.0 + vWave * 0.08);
        waterCol = mix(waterCol, vec3(0.92, 0.96, 1.0), foam * 0.38);

        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(dist * 0.00095, 1.85));
        vec3 finalCol = mix(waterCol, uHorizonColor, clamp(fogFactor, 0.0, 1.0));

        if (uOpticsMode == 1) {
          float lum = dot(finalCol, vec3(0.299, 0.587, 0.114));
          finalCol = vec3(0.06, 0.08, 0.11) + vec3(0.09, 0.11, 0.13) * lum;
        } else if (uOpticsMode == 2) {
          float lum = dot(finalCol, vec3(0.299, 0.587, 0.114));
          finalCol = vec3(0.04, 0.16, 0.08) + vec3(0.14, 0.55, 0.26) * lum;
        }
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

export class BattlefieldWorld {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.mission = null;
    this.waterMesh = null;
    this.waterMat = null;
    this.terrainMesh = null;
    this.skyDome = null;
    this.ambientLight = null;
    this.sunLight = null;
    this.hemiLight = null;
    this.lightningLight = null;
    this.lightningTimer = 4.5;
    this.lightningFlash = 0;

    this.searchlights = [];
    this.props = [];
    this.burningSites = [];
    this.alliedBatteries = [];
    this.weatherPoints = null;

    // 3D Tactical Waypoint / CSAR Rescue Beacon Ring
    this.waypointBeacon = null;
    this.csarZone = null;
  }

  clear() {
    while (this.group.children.length > 0) this.group.remove(this.group.children[0]);
    if (this.ambientLight) this.scene.remove(this.ambientLight);
    if (this.sunLight) this.scene.remove(this.sunLight);
    if (this.hemiLight) this.scene.remove(this.hemiLight);
    if (this.lightningLight) this.scene.remove(this.lightningLight);
    this.waterMesh = null;
    this.waterMat = null;
    this.terrainMesh = null;
    this.skyDome = null;
    this.lightningLight = null;
    this.searchlights = [];
    this.props = [];
    this.burningSites = [];
    this.alliedBatteries = [];
    this.weatherPoints = null;
    this.waypointBeacon = null;
    this.csarZone = null;
  }

  build(mission) {
    this.clear();
    this.mission = mission;
    const env = mission.environment;

    // 1. Lighting & Horizon-Matched Fog
    this.scene.fog = new THREE.FogExp2(mission.fogColor, mission.fogDensity);
    this.scene.background = new THREE.Color(mission.skyHorizon);

    this.ambientLight = new THREE.AmbientLight(mission.ambientColor, mission.ambientIntensity * 1.15);
    this.scene.add(this.ambientLight);
    this.hemiLight = new THREE.HemisphereLight(mission.skyHorizon, mission.terrainLowColor, 0.92);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight(mission.sunColor, mission.sunIntensity * 1.35);
    this.sunLight.position.set(...mission.sunPos);
    this.scene.add(this.sunLight);

    if (env === 'night') {
      this.lightningLight = new THREE.DirectionalLight(0xcce4ff, 0);
      this.lightningLight.position.set(-200, 450, -300);
      this.scene.add(this.lightningLight);
    }

    // 2. Photorealistic 360° Panoramic Skybox Dome
    const skyMapPath = env === 'strait'
      ? './assets/hd/sky_strait.jpg'
      : (env === 'night' ? './assets/hd/sky_night.jpg' : './assets/hd/sky_canyon.jpg');
    const skyTex = loadHDTex(skyMapPath, 2, 1, true);
    skyTex.wrapT = THREE.ClampToEdgeWrapping;

    const skyGeo = new THREE.SphereGeometry(2350, 48, 28);
    const uv = skyGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setY(i, THREE.MathUtils.clamp((uv.getY(i) - 0.38) / 0.62, 0.01, 0.99));
    }
    this.skyDome = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
    this.skyDome.rotation.y = Math.PI * 0.25;
    this.group.add(this.skyDome);

    // 3. Biome-Accurate Satellite-Textured 3D Terrain (ZERO crude cone trees!)
    const size = 2500;
    const segs = 172;
    const tGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    tGeo.rotateX(-Math.PI / 2);
    const tPos = tGeo.attributes.position;
    const tColors = [];
    const terrainTexPath = (env === 'strait' || env === 'night') ? './assets/hd/tex_island.jpg' : './assets/hd/tex_desert.jpg';
    const terrainTex = loadHDTex(terrainTexPath, env === 'strait' ? 18 : 22, env === 'strait' ? 18 : 22, true);

    const cLow = new THREE.Color(env === 'night' ? 0x2c3b4f : (env === 'strait' ? 0xe0d2b0 : 0xc48660));
    const cBase = new THREE.Color(env === 'night' ? 0x485e78 : (env === 'strait' ? 0xcfdcc4 : 0xe3b18a));
    const cPeak = new THREE.Color(env === 'night' ? 0x6b829c : (env === 'strait' ? 0xb4beb0 : 0xf7cfa8));
    const tmp = new THREE.Color();

    for (let i = 0; i < tPos.count; i++) {
      const x = tPos.getX(i);
      const z = tPos.getZ(i);
      const y = sampleHeight(x, z, env);
      tPos.setY(i, y);
      if (env === 'strait') {
        if (y < 4.5) tmp.copy(cLow).lerp(cBase, Math.max(0, y / 4.5));
        else tmp.copy(cBase).lerp(cPeak, Math.min(1, (y - 4.5) / 72));
      } else {
        if (y < 6) tmp.copy(cLow).lerp(cBase, Math.max(0, (y + 10) / 16));
        else tmp.copy(cBase).lerp(cPeak, Math.min(1, (y - 6) / 62));
      }
      tColors.push(tmp.r, tmp.g, tmp.b);
    }
    tGeo.setAttribute('color', new THREE.Float32BufferAttribute(tColors, 3));
    tGeo.computeVertexNormals();

    const tMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: terrainTex,
      bumpMap: terrainTex,
      bumpScale: env === 'strait' ? 2.8 : 2.2,
      roughness: 0.90,
      metalness: 0.04,
    });
    tMat.userData.origColor = 0xffffff;
    tMat.userData.thermal = 'cool';
    this.terrainMesh = new THREE.Mesh(tGeo, tMat);
    this.group.add(this.terrainMesh);

    // 4. Custom GLSL Ocean Surface (Strait)
    if (env === 'strait') {
      const wGeo = new THREE.PlaneGeometry(2800, 2800, 96, 96);
      wGeo.rotateX(-Math.PI / 2);
      const oceanTex = loadHDTex('./assets/hd/tex_ocean.jpg', 1, 1, false);
      const sunDir = new THREE.Vector3(...mission.sunPos).normalize();
      this.waterMat = createRealisticOceanMaterial(oceanTex, sunDir, mission.fogColor);
      this.waterMesh = new THREE.Mesh(wGeo, this.waterMat);
      this.group.add(this.waterMesh);
    }

    // 5. STORY SET-PIECE 1: Friendly Takeoff Helipad / Naval Assault Deck at (0, 520)!
    this.buildTakeoffBase(env);

    // 6. STORY SET-PIECE 2: Giant Steel Suspension Canyon Bridge (Canyon/Night) OR Strait Coastal Naval Port!
    if (env === 'strait') {
      this.buildStraitCoastalPort();
    } else {
      this.buildCanyonSuspensionBridge();
    }

    // 7. Photorealistic Military Radar Bases, Fuel Depots & Allied Firing Batteries (zero blocky boxes!)
    const depotTex = loadHDTex('./assets/hd/unit_depot.png', 1, 1, false);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
    const friendlyLightMat = new THREE.MeshBasicMaterial({ color: 0x3dff8b });

    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.55;
      const dist = env === 'strait' ? 440 : 280 + (i % 3) * 145;
      const px = Math.cos(ang) * dist;
      const pz = Math.sin(ang) * dist;
      const py = sampleHeight(px, pz, env);
      if (env === 'strait' && py < 12) continue;

      const site = new THREE.Group();
      site.position.set(px, py, pz);
      const tint = i % 3 === 1 ? 0xdbe6dc : (i % 3 === 2 ? 0xe0d2c0 : 0xffffff);
      const sMat = new THREE.SpriteMaterial({
        map: depotTex,
        color: tint,
        transparent: true,
        alphaTest: 0.12,
        fog: true,
      });
      sMat.userData.origColor = tint;
      sMat.userData.thermal = 'warm';
      const spr = new THREE.Sprite(sMat);
      const sz = i % 3 === 0 ? 32 : 26;
      spr.scale.set(sz, sz, 1);
      spr.position.y = sz * 0.36;
      site.add(spr);

      if (i % 3 === 1) {
        const fLight = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 8), friendlyLightMat);
        fLight.position.set(0, sz * 0.72, 0);
        site.add(fLight);
        this.alliedBatteries.push(new THREE.Vector3(px, py + 11, pz));
      } else if (i % 3 === 2) {
        this.burningSites.push(new THREE.Vector3(px, py + 16, pz));
      } else {
        const light = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 8), beaconMat);
        light.position.set(0, sz * 0.74, 0);
        site.add(light);
      }
      this.group.add(site);
      this.props.push(site);
    }

    if (this.alliedBatteries.length < 3) {
      this.alliedBatteries.push(
        new THREE.Vector3(-190, this.getGroundY(-190, 340) + 12, 340),
        new THREE.Vector3(190, this.getGroundY(190, 340) + 12, 340)
      );
    }

    // 8. 3D Glowing Tactical Waypoint Beam & CSAR Green Rescue Ring
    const wpGroup = new THREE.Group();
    const wpBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 240, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x4dff98, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    wpBeam.position.y = 120;
    wpGroup.add(wpBeam);
    const wpRing = new THREE.Mesh(
      new THREE.RingGeometry(18, 22, 32),
      new THREE.MeshBasicMaterial({ color: 0x4dff98, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false })
    );
    wpRing.rotation.x = -Math.PI / 2;
    wpRing.position.y = 2.0;
    wpGroup.add(wpRing);
    wpGroup.visible = false;
    this.group.add(wpGroup);
    this.waypointBeacon = wpGroup;

    // 9. Weather & Night Searchlights
    const count = env === 'night' ? 750 : 320;
    const pGeo = new THREE.BufferGeometry();
    const pArr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pArr[i * 3] = (Math.random() - 0.5) * 420;
      pArr[i * 3 + 1] = Math.random() * 180;
      pArr[i * 3 + 2] = (Math.random() - 0.5) * 420;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    this.weatherPoints = new THREE.Points(pGeo, new THREE.PointsMaterial({
      color: env === 'night' ? 0x9ecaff : (env === 'strait' ? 0xe6f4ff : 0xf2c694),
      size: env === 'night' ? 1.9 : 1.3,
      transparent: true,
      opacity: env === 'night' ? 0.55 : 0.30,
      depthWrite: false,
    }));
    this.group.add(this.weatherPoints);

    if (env === 'night') {
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0x99ccff,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const dist = 200 + (i % 3) * 130;
        const sx = Math.cos(ang) * dist;
        const sz = Math.sin(ang) * dist;
        const sy = sampleHeight(sx, sz, env);
        const pivot = new THREE.Group();
        pivot.position.set(sx, sy + 1, sz);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(30, 380, 14, 1, true), beamMat);
        cone.position.y = 190;
        cone.rotation.x = Math.PI;
        pivot.add(cone);
        pivot.userData.phase = i * 1.1;
        this.group.add(pivot);
        this.searchlights.push(pivot);
      }
    }
  }

  buildTakeoffBase(env) {
    const baseGroup = new THREE.Group();
    const gy = env === 'strait' ? 0 : sampleHeight(0, 520, env);
    baseGroup.position.set(0, gy, 520);

    const hullMat = new THREE.MeshStandardMaterial({ color: 0x4b5866, roughness: 0.52, metalness: 0.42 });
    const deckMat = new THREE.MeshStandardMaterial({ map: createHelipadTexture(), roughness: 0.78 });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0x4dff88 });
    const amberMat = new THREE.MeshBasicMaterial({ color: 0xffba3b });
    hullMat.userData.origColor = 0x4b5866; hullMat.userData.thermal = 'warm';

    if (env === 'strait') {
      // Friendly Naval Amphibious Helideck Ship: wide unobstructed runway ahead, detailed island pushed far starboard!
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x182b3a, metalness: 0.85, roughness: 0.15 });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(42, 12, 110), hullMat);
      hull.position.set(0, 5, -18);
      baseGroup.add(hull);
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), deckMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(0, 11.2, 0);
      baseGroup.add(pad);
      // Starboard island shifted clearly out of forward nose sightline (x = +24) with bridge glass & radar mast!
      const island = new THREE.Mesh(new THREE.BoxGeometry(8.5, 13, 24), hullMat);
      island.position.set(24.5, 17.5, -12);
      const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(8.8, 2.2, 12), glassMat);
      bridgeWin.position.set(24.5, 21.2, -6);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.1, 10, 8), hullMat);
      mast.position.set(24.5, 28.5, -12);
      baseGroup.add(island, bridgeWin, mast);
      // Deck perimeter glowing green/amber runway lights guiding forward launch!
      for (let z = -66; z <= 28; z += 12) {
        const l1 = new THREE.Mesh(new THREE.SphereGeometry(0.7, 6, 6), z < -10 ? amberMat : lightMat);
        l1.position.set(-18, 11.8, z);
        const l2 = l1.clone();
        l2.position.x = 18;
        baseGroup.add(l1, l2);
      }
      this.alliedBatteries.push(new THREE.Vector3(24, 24, 508));
    } else {
      // Forward Military Airbase Concrete Helipad & Control Tower!
      const concrete = new THREE.Mesh(new THREE.BoxGeometry(58, 2.2, 58), hullMat);
      concrete.position.y = 1.0;
      baseGroup.add(concrete);
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), deckMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 2.25;
      baseGroup.add(pad);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(10, 22, 10), hullMat);
      tower.position.set(34, 11, -14);
      baseGroup.add(tower);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(11, 4, 11), new THREE.MeshBasicMaterial({ color: 0x55ff96, transparent: true, opacity: 0.45 }));
      glass.position.set(34, 20, -14);
      baseGroup.add(glass);
      for (let x = -24; x <= 24; x += 12) {
        const l1 = new THREE.Mesh(new THREE.SphereGeometry(0.65, 6, 6), lightMat);
        l1.position.set(x, 2.6, -26);
        const l2 = l1.clone();
        l2.position.z = 26;
        baseGroup.add(l1, l2);
      }
    }
    this.group.add(baseGroup);
  }

  buildCanyonSuspensionBridge() {
    // Dramatic Giant Steel Suspension Highway Bridge spanning across the canyon at z = -40!
    const br = new THREE.Group();
    br.position.set(0, 0, -40);
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x4b535c, roughness: 0.48, metalness: 0.55 });
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.85 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffaa44 });
    steelMat.userData.origColor = 0x4b535c; steelMat.userData.thermal = 'warm';

    // Long 460m bridge deck spanning east-west across the canyon corridor
    const deck = new THREE.Mesh(new THREE.BoxGeometry(460, 3.2, 22), roadMat);
    deck.position.y = 24;
    br.add(deck);
    // Road center yellow dashed line
    for (let x = -210; x <= 210; x += 24) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(11, 0.2, 0.7), stripeMat);
      dash.position.set(x, 25.7, 0);
      br.add(dash);
    }
    // Steel side guardrails + glowing bridge street lamps!
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(460, 2.4, 0.8), steelMat);
    rail1.position.set(0, 26.8, -10.5);
    const rail2 = rail1.clone();
    rail2.position.z = 10.5;
    br.add(rail1, rail2);

    // Two towering Suspension H-Towers + diagonal suspension cables!
    [-110, 110].forEach((tx) => {
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(5.5, 76, 5.5), steelMat);
      p1.position.set(tx, 38, -11.5);
      const p2 = p1.clone();
      p2.position.z = 11.5;
      const crossTop = new THREE.Mesh(new THREE.BoxGeometry(4.5, 4.5, 24), steelMat);
      crossTop.position.set(tx, 70, 0);
      const crossMid = crossTop.clone();
      crossMid.position.y = 46;
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3322 }));
      beacon.position.set(tx, 77, 0);
      br.add(p1, p2, crossTop, crossMid, beacon);

      // Diagonal tension cables anchoring down to deck
      for (let c = 1; c <= 4; c++) {
        [-1, 1].forEach((dir) => {
          const span = c * 24;
          const len = Math.hypot(span, 44);
          const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, len, 5), steelMat);
          cable.position.set(tx + dir * span * 0.5, 48, -11);
          cable.rotation.z = dir * Math.atan2(span, 44);
          const cable2 = cable.clone();
          cable2.position.z = 11;
          br.add(cable, cable2);
        });
      }
    });

    for (let x = -180; x <= 180; x += 45) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.85, 6, 6), lampMat);
      lamp.position.set(x, 30, -10.5);
      br.add(lamp);
    }

    this.group.add(br);
  }

  buildStraitCoastalPort() {
    // Photorealistic Coastal Sea-Wall & Radar Bunker Fortification on West Island (zero blocky cranes!)
    const port = new THREE.Group();
    port.position.set(-290, 0, -180);
    const conc = new THREE.MeshStandardMaterial({ color: 0x5c646d, roughness: 0.82 });
    conc.userData.origColor = 0x5c646d; conc.userData.thermal = 'warm';

    const pier = new THREE.Mesh(new THREE.BoxGeometry(50, 5, 118), conc);
    pier.position.set(0, 2.0, 0);
    port.add(pier);

    const depotTex = loadHDTex('./assets/hd/unit_depot.png', 1, 1, false);
    [-28, 26].forEach((cz) => {
      const sMat = new THREE.SpriteMaterial({ map: depotTex, color: 0xdfe6ec, transparent: true, alphaTest: 0.12, fog: true });
      sMat.userData.origColor = 0xdfe6ec;
      sMat.userData.thermal = 'warm';
      const spr = new THREE.Sprite(sMat);
      spr.scale.set(34, 34, 1);
      spr.position.set(4, 17, cz);
      port.add(spr);
    });
    this.group.add(port);
  }

  setWaypoint(posArray, isCsar = false) {
    if (!this.waypointBeacon) return;
    if (!posArray) {
      this.waypointBeacon.visible = false;
      return;
    }
    const [x, , z] = posArray;
    const gy = this.getGroundY(x, z);
    this.waypointBeacon.position.set(x, gy, z);
    this.waypointBeacon.visible = true;
    const col = isCsar ? 0x22ff77 : 0x5ce1ff;
    this.waypointBeacon.children.forEach((ch) => {
      if (ch.material && ch.material.color) ch.material.color.setHex(col);
    });
  }

  getGroundY(x, z) {
    if (!this.mission) return 0;
    const env = this.mission.environment;
    let h = sampleHeight(x, z, env);
    if (env === 'strait') return Math.max(0, h);
    // Support vehicles driving directly ON TOP of the raised Canyon Steel Suspension Bridge (z = -40, deck y = 25.7)!
    if (Math.abs(x) <= 225 && Math.abs(z + 40) <= 13) {
      h = Math.max(h, 25.7);
    }
    return h;
  }

  setOptics(mode) {
    if (!this.mission) return;
    if (mode === 'day') {
      this.scene.fog.color.setHex(this.mission.fogColor);
      this.scene.background.setHex(this.mission.skyHorizon);
      this.ambientLight.color.setHex(this.mission.ambientColor);
      this.ambientLight.intensity = this.mission.ambientIntensity * 1.15;
      this.sunLight.color.setHex(this.mission.sunColor);
      this.sunLight.intensity = this.mission.sunIntensity * 1.35;
      if (this.skyDome) this.skyDome.visible = true;
      if (this.terrainMesh) {
        this.terrainMesh.material.color.setHex(0xffffff);
        this.terrainMesh.material.emissive.setHex(0x000000);
      }
      if (this.waterMat) this.waterMat.uniforms.uOpticsMode.value = 0;
    } else if (mode === 'flir') {
      this.scene.fog.color.setHex(0x12161c);
      this.scene.background.setHex(0x0e1217);
      this.ambientLight.color.setHex(0x4c5966);
      this.ambientLight.intensity = 1.15;
      this.sunLight.color.setHex(0x8899aa);
      this.sunLight.intensity = 0.7;
      if (this.skyDome) this.skyDome.visible = false;
      if (this.terrainMesh) {
        this.terrainMesh.material.color.setHex(0x2b333d);
        this.terrainMesh.material.emissive.setHex(0x0c1014);
      }
      if (this.waterMat) this.waterMat.uniforms.uOpticsMode.value = 1;
    } else if (mode === 'nvg') {
      this.scene.fog.color.setHex(0x0d2b18);
      this.scene.background.setHex(0x081f11);
      this.ambientLight.color.setHex(0x45d675);
      this.ambientLight.intensity = 1.45;
      this.sunLight.color.setHex(0x7affaa);
      this.sunLight.intensity = 1.1;
      if (this.skyDome) this.skyDome.visible = false;
      if (this.terrainMesh) {
        this.terrainMesh.material.color.setHex(0x368c52);
        this.terrainMesh.material.emissive.setHex(0x0d2b16);
      }
      if (this.waterMat) this.waterMat.uniforms.uOpticsMode.value = 2;
    }
  }

  update(dt, time, playerPos = null) {
    if (this.waterMat) this.waterMat.uniforms.uTime.value = time;

    if (this.waypointBeacon && this.waypointBeacon.visible) {
      this.waypointBeacon.rotation.y += dt * 1.4;
      const pulse = 1 + Math.sin(time * 5) * 0.12;
      this.waypointBeacon.children[1].scale.set(pulse, pulse, 1);
    }

    if (this.weatherPoints && playerPos) {
      const env = this.mission?.environment;
      this.weatherPoints.position.set(playerPos.x, Math.max(0, playerPos.y - 60), playerPos.z);
      const pos = this.weatherPoints.geometry.attributes.position;
      const fallSpeed = env === 'night' ? 145 : 12;
      const windX = env === 'night' ? 28 : 16;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i) + windX * dt;
        let y = pos.getY(i) - fallSpeed * dt;
        if (y < 0) y += 180;
        if (x > 210) x -= 420;
        pos.setXY(i, x, y);
      }
      pos.needsUpdate = true;
    }

    if (this.lightningLight) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 4.5;
        this.lightningTimer = 5.0 + Math.random() * 7.0;
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 14);
        this.lightningLight.intensity = this.lightningFlash;
      }
    }

    for (let i = 0; i < this.searchlights.length; i++) {
      const p = this.searchlights[i];
      const ph = p.userData.phase;
      p.rotation.x = Math.sin(time * 0.45 + ph) * 0.55;
      p.rotation.z = Math.cos(time * 0.38 + ph * 1.3) * 0.55;
    }
  }
}
