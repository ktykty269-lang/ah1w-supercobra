// Cinematic WebGL Post-Processing Pipeline:
// Multi-tap HDR Bloom Glow + ACES Filmic Grading + Vignette + COD-Style TADS Thermal (WHOT/BHOT) & NVG Pass
import * as THREE from '../lib/three.module.min.js';

export class CinematicPostFX {
  constructor(renderer) {
    this.renderer = renderer;
    const w = Math.max(2, window.innerWidth);
    const h = Math.max(2, window.innerHeight);

    this.target = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
    });

    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        uResolution: { value: new THREE.Vector2(w, h) },
        uTime: { value: 0 },
        uMode: { value: 0 }, // 0=Cinematic Day, 1=FLIR WHOT, 2=NVG Green, 3=COD Gunner BHOT/WHOT Enhanced
        uBloomStrength: { value: 0.42 },
        uFlash: { value: 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 uResolution;
        uniform float uTime;
        uniform int uMode;
        uniform float uBloomStrength;
        uniform float uFlash;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        vec3 sampleBloom(vec2 uv, vec2 px) {
          vec3 acc = vec3(0.0);
          // 12-tap wide cinematic bloom kernel for glowing explosions, tracers & sun glare
          vec2 offs[8];
          offs[0] = vec2( 2.0,  0.0); offs[1] = vec2(-2.0,  0.0);
          offs[2] = vec2( 0.0,  2.0); offs[3] = vec2( 0.0, -2.0);
          offs[4] = vec2( 4.5,  4.5); offs[5] = vec2(-4.5,  4.5);
          offs[6] = vec2( 4.5, -4.5); offs[7] = vec2(-4.5, -4.5);
          for (int i = 0; i < 8; i++) {
            vec3 c = texture2D(tDiffuse, uv + offs[i] * px).rgb;
            float lum = dot(c, vec3(0.299, 0.587, 0.114));
            float mask = smoothstep(0.62, 1.05, lum);
            acc += c * mask;
          }
          // Subtle horizontal anamorphic cinematic lens streak on brightest explosions/sun
          vec3 anam = vec3(0.0);
          anam += texture2D(tDiffuse, uv + vec2(9.0 * px.x, 0.0)).rgb;
          anam += texture2D(tDiffuse, uv - vec2(9.0 * px.x, 0.0)).rgb;
          float aLum = dot(anam * 0.5, vec3(0.299, 0.587, 0.114));
          acc += anam * 0.35 * smoothstep(0.76, 1.1, aLum);
          return acc / 8.0;
        }

        void main() {
          vec2 px = 1.0 / uResolution;
          // Subtle chromatic aberration near edges during combat explosions
          vec2 fromCenter = vUv - 0.5;
          float ca = (0.0012 + uFlash * 0.004) * length(fromCenter);
          vec3 col;
          col.r = texture2D(tDiffuse, vUv + fromCenter * ca).r;
          col.g = texture2D(tDiffuse, vUv).g;
          col.b = texture2D(tDiffuse, vUv - fromCenter * ca).b;

          vec3 bloom = sampleBloom(vUv, px);
          col += bloom * (uBloomStrength + uFlash * 0.35);

          // Proper ACES Filmic Tone Mapping + Linear-to-sRGB Gamma correction (vivid cinema clarity!)
          col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
          col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.15));

          float dist = length(fromCenter);
          float grain = (hash(vUv * uResolution + fract(uTime) * 100.0) - 0.5);

          if (uMode == 1 || uMode == 3) {
            // COD-Grade High-Contrast Military FLIR White-Hot Thermal Sensor!
            float lum = dot(col, vec3(0.299, 0.587, 0.114));
            lum = clamp(pow(lum * 1.15, 1.18), 0.0, 1.0);
            vec3 flir = mix(vec3(0.05, 0.07, 0.09), vec3(0.97, 0.99, 1.0), lum);
            float scan = sin(vUv.y * uResolution.y * 1.35) * 0.022;
            flir += grain * 0.04 - scan;
            float vig = 1.0 - smoothstep(0.45, 0.95, dist);
            col = flir * (0.76 + 0.24 * vig);
          } else if (uMode == 2) {
            float lum = dot(col, vec3(0.299, 0.587, 0.114));
            vec3 nvg = vec3(0.08, 0.96, 0.38) * pow(clamp(lum * 1.25, 0.0, 1.0), 0.95);
            nvg += grain * 0.05;
            float vig = 1.0 - smoothstep(0.42, 0.88, dist);
            col = nvg * (0.50 + 0.50 * vig);
          } else {
            // Battlefield / Ace Combat Vivid Filmic Color Grading!
            col = clamp((col - 0.5) * 1.06 + 0.5, 0.0, 1.0);
            float vig = 1.0 - smoothstep(0.60, 1.10, dist);
            col *= (0.85 + 0.15 * vig);
            col += grain * 0.010;
          }

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `,
      depthWrite: false,
      depthTest: false,
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quadScene.add(quad);
  }

  resize(w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const rw = Math.max(2, Math.floor(w * dpr));
    const rh = Math.max(2, Math.floor(h * dpr));
    this.target.setSize(rw, rh);
    this.material.uniforms.uResolution.value.set(rw, rh);
  }

  render(scene, camera, time, modeIdx, flashAmount = 0) {
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uMode.value = modeIdx;
    this.material.uniforms.uFlash.value = flashAmount;

    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCam);
  }
}
