// Stepped Dynamic Combat Lighting Locked Strictly Inside COBRA-44
import {
  PALETTE_RGB,
  LIGHT_SHIFT_P1,
  LIGHT_SHIFT_P2,
  LIGHT_SHIFT_M1,
  C,
} from './palette.js';

const PACKED_PALETTE = new Uint32Array(PALETTE_RGB.length);
const RGB_TO_PAL_IDX = new Map();

for (let i = 0; i < PALETTE_RGB.length; i++) {
  const [r, g, b] = PALETTE_RGB[i];
  const packed = (0xff << 24) | (b << 16) | (g << 8) | r;
  PACKED_PALETTE[i] = packed >>> 0;
  RGB_TO_PAL_IDX.set(packed >>> 0, i);
}

function snapPackedToPalette(px) {
  let idx = RGB_TO_PAL_IDX.get(px);
  if (idx !== undefined) return idx;
  const r = px & 0xff;
  const g = (px >>> 8) & 0xff;
  const b = (px >>> 16) & 0xff;
  let bestI = 0;
  let bestD = 1e12;
  for (let i = 0; i < PALETTE_RGB.length; i++) {
    const [pr, pg, pb] = PALETTE_RGB[i];
    const d = 2 * (r - pr) ** 2 + 4 * (g - pg) ** 2 + 3 * (b - pb) ** 2;
    if (d < bestD) { bestD = d; bestI = i; }
  }
  RGB_TO_PAL_IDX.set(px, bestI);
  return bestI;
}

export function applySteppedLighting(ctx, width, height, lights, camFloorX = 0, camFloorY = 0) {
  const imgData = ctx.getImageData(0, 0, width, height);
  const u32 = new Uint32Array(imgData.data.buffer);

  const localLights = [];
  if (lights && lights.length > 0) {
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      const lx = Math.round(l.x);
      const ly = Math.round(l.y);
      if (lx + l.rOuter < 0 || lx - l.rOuter >= width || ly + l.rOuter < 0 || ly - l.rOuter >= height) {
        continue;
      }
      localLights.push({
        x: lx,
        y: ly,
        r1Sq: l.rInner * l.rInner,
        r2Sq: l.rMid * l.rMid,
        r3Sq: l.rOuter * l.rOuter,
        rOuter: l.rOuter,
      });
    }
  }

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    const wy = (y + camFloorY) | 0;
    for (let x = 0; x < width; x++) {
      const px = u32[rowOff + x] >>> 0;
      const idx = snapPackedToPalette(px);

      let level = 0;
      const wx = (x + camFloorX) | 0;
      const bayer = ((wx & 1) ^ (wy & 1)) === 1;
      if (localLights.length > 0) {
        for (let li = 0; li < localLights.length; li++) {
          const l = localLights[li];
          const dx = x - l.x;
          if (dx > l.rOuter || dx < -l.rOuter) continue;
          const dy = y - l.y;
          if (dy > l.rOuter || dy < -l.rOuter) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 <= l.r1Sq) {
            level = 2;
            break;
          } else if (d2 <= l.r2Sq) {
            if (level < 1) level = 1;
          } else if (d2 <= l.r3Sq) {
            if (bayer && level < 1) level = 1;
          }
        }
      }

      // Keep empty night sky clean — never turn sky pixels into muddy brown circles!
      // Only apply subtle 1-step sky glow inside hot core (level 2) with Bayer dither.
      const isSky = idx === C.VOID || idx === C.SKY_DEEP || idx === C.SKY_MID || idx === C.SKY_HIGH || idx === C.SKY_HAZE;
      if (isSky) {
        let skyNext = idx;
        if (level === 2 && bayer) {
          if (idx === C.SKY_DEEP) skyNext = C.SKY_MID;
          else if (idx === C.SKY_MID) skyNext = C.SKY_HIGH;
          else if (idx === C.SKY_HIGH) skyNext = C.SKY_HAZE;
        }
        if (px !== PACKED_PALETTE[skyNext]) u32[rowOff + x] = PACKED_PALETTE[skyNext];
        continue;
      }

      let nextIdx = idx;
      if (level === 2) nextIdx = LIGHT_SHIFT_P2[idx];
      else if (level === 1) nextIdx = LIGHT_SHIFT_P1[idx];

      if (px !== PACKED_PALETTE[nextIdx]) {
        u32[rowOff + x] = PACKED_PALETTE[nextIdx];
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}
