// Parallax Twilight Desert Battlefield & Wave/Boss Progression (COBRA-44 Locked)
import { PALETTE_HEX, C } from './palette.js';

export const GAME_W = 640;
export const GAME_H = 360;
export const GROUND_Y = 304; // Ground surface where AA/Tank/SAM vehicles roll

// Deterministic pseudo-random helper for crisp procedural pixel ridges (never flickers!)
function hash1(n) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export class ParallaxBackdrop {
  constructor() {
    this.stars = [];
    for (let i = 0; i < 42; i++) {
      this.stars.push({
        x: Math.floor(hash1(i * 17 + 3) * GAME_W),
        y: Math.floor(hash1(i * 31 + 7) * 112) + 8,
        twinkle: Math.floor(hash1(i * 13 + 11) * 90),
        bright: hash1(i * 23 + 5) > 0.72,
      });
    }
    this.farPeaks = this.buildRidge(GAME_W * 2, 168, 28, 42, 101);
    this.midMesas = this.buildMesas(GAME_W * 2, 224, 242);
    this.groundTiles = this.buildGroundPattern(GAME_W * 2);
  }

  buildRidge(width, baseY, amp, step, seed) {
    const heights = new Int16Array(width);
    const pts = [];
    for (let x = 0; x <= width; x += step) {
      pts.push(baseY - Math.floor(hash1(seed + x) * amp));
    }
    // Wrap seamlessly
    pts[pts.length - 1] = pts[0];
    for (let x = 0; x < width; x++) {
      const idx = Math.floor(x / step);
      const t = (x % step) / step;
      // Stepped 2px pixel mountain slope
      const h = pts[idx] + (pts[idx + 1] - pts[idx]) * t;
      heights[x] = Math.round(h / 2) * 2;
    }
    return heights;
  }

  buildMesas(width, baseY, seed) {
    const heights = new Int16Array(width);
    let x = 0;
    let i = 0;
    while (x < width) {
      const segW = 28 + Math.floor(hash1(seed + i * 7) * 56);
      const plateau = hash1(seed + i * 19) > 0.48;
      const h = plateau
        ? baseY - 14 - Math.floor(hash1(seed + i * 29) * 22)
        : baseY + 6 + Math.floor(hash1(seed + i * 37) * 14);
      for (let k = 0; k < segW && x + k < width; k++) {
        let yy = h;
        // Sloped mesa shoulders
        if (plateau && k < 8) yy = baseY + 4 - Math.floor((k / 8) * (baseY + 4 - h));
        else if (plateau && k > segW - 8) yy = baseY + 4 - Math.floor(((segW - k) / 8) * (baseY + 4 - h));
        heights[x + k] = Math.round(yy / 2) * 2;
      }
      x += segW;
      i++;
    }
    return heights;
  }

  buildGroundPattern(width) {
    const props = [];
    for (let x = 0; x < width; x += 24) {
      const r = hash1(999 + x);
      if (r > 0.55) {
        props.push({
          x,
          w: 6 + Math.floor(hash1(444 + x) * 14),
          h: 2 + Math.floor(hash1(555 + x) * 4),
          yOff: 8 + Math.floor(hash1(666 + x) * 34),
          col: r > 0.8 ? C.CANYON_SHADE : C.CANYON_DARK,
        });
      }
    }
    return props;
  }

  draw(ctx, scrollX, tick, zone = 1) {
    const ix = Math.floor(scrollX);
    // L0: Stepped twilight sky bands (low contrast, cool deep indigo -> dusk amber glow at horizon)
    const skyBands = zone === 1
      ? [
          [0, 48, C.SKY_DEEP],
          [48, 98, C.SKY_MID],
          [98, 146, C.SKY_HIGH],
          [146, 184, C.SKY_HAZE],
          [184, 212, C.CANYON_SHADE],
          [212, 236, C.CANYON_MID],
          [236, GROUND_Y, C.SAND_DARK],
        ]
      : [
          [0, 56, C.VOID],
          [56, 110, C.SKY_DEEP],
          [110, 158, C.SKY_MID],
          [158, 194, C.SKY_HIGH],
          [194, 220, C.RED_DEEP],
          [220, 244, C.CANYON_SHADE],
          [244, GROUND_Y, C.CANYON_MID],
        ];

    for (let i = 0; i < skyBands.length; i++) {
      const [y0, y1, col] = skyBands[i];
      ctx.fillStyle = PALETTE_HEX[col];
      ctx.fillRect(0, y0, GAME_W, y1 - y0);
      // 2px Bayer dither band seam between sky layers (pure COBRA-44, zero gradients!)
      if (i > 0) {
        const prevCol = skyBands[i - 1][2];
        ctx.fillStyle = PALETTE_HEX[prevCol];
        for (let x = 0; x < GAME_W; x += 2) {
          ctx.fillRect(x, y0, 1, 1);
          ctx.fillRect(x + 1, y0 + 2, 1, 1);
        }
      }
    }

    // Crisp 1px/2px twilight stars
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      const sx = ((st.x - Math.floor(ix * 0.04)) % GAME_W + GAME_W) % GAME_W;
      const blink = ((tick + st.twinkle) % 90) < 12;
      ctx.fillStyle = PALETTE_HEX[blink ? C.SKY_PALE : (st.bright ? C.SKY_MIST : C.SKY_HAZE)];
      ctx.fillRect(sx, st.y, 1, 1);
    }

    // Dusk sun / crescent tactical horizon glow above distant ridge (stepped pixel disc, zero anti-aliasing)
    const sunX = zone === 1 ? 526 : 504;
    const sunY = zone === 1 ? 128 : 134;
    this.drawPixelDisc(ctx, sunX, sunY, 22, zone === 1 ? C.CANYON_MID : C.RED_DARK);
    this.drawPixelDisc(ctx, sunX, sunY, 15, zone === 1 ? C.SAND_MID : C.RED_MID);
    this.drawPixelDisc(ctx, sunX - 2, sunY - 2, 9, zone === 1 ? C.SAND_SUN : C.FIRE_ORANGE);

    // L0.5: Far mountain range silhouette (0.14x parallax, low contrast indigo)
    const farOff = ((Math.floor(ix * 0.14)) % GAME_W + GAME_W) % GAME_W;
    ctx.fillStyle = PALETTE_HEX[zone === 1 ? C.SKY_MID : C.SKY_DEEP];
    for (let x = 0; x < GAME_W; x += 2) {
      const h = this.farPeaks[(x + farOff) % (GAME_W * 2)];
      ctx.fillRect(x, h, 2, GROUND_Y - h);
    }
    // Subtle top-left sunlit rim on far ridges
    ctx.fillStyle = PALETTE_HEX[zone === 1 ? C.SKY_HAZE : C.SKY_MID];
    for (let x = 0; x < GAME_W; x += 2) {
      const h = this.farPeaks[(x + farOff) % (GAME_W * 2)];
      const hNext = this.farPeaks[(x + 2 + farOff) % (GAME_W * 2)];
      if (h <= hNext) ctx.fillRect(x, h, 2, 2);
    }

    // L1: Midground desert canyon mesas & silhouetted tactical radar towers (0.36x parallax)
    const midOff = ((Math.floor(ix * 0.36)) % GAME_W + GAME_W) % GAME_W;
    ctx.fillStyle = PALETTE_HEX[C.CANYON_DARK];
    for (let x = 0; x < GAME_W; x += 2) {
      const h = this.midMesas[(x + midOff) % (GAME_W * 2)];
      ctx.fillRect(x, h, 2, GROUND_Y - h);
    }
    // Top rim highlight from top-left light source
    ctx.fillStyle = PALETTE_HEX[C.CANYON_SHADE];
    for (let x = 0; x < GAME_W; x += 2) {
      const h = this.midMesas[(x + midOff) % (GAME_W * 2)];
      ctx.fillRect(x, h, 2, 3);
    }

    // Midground silhouette radar towers & oil depots every 192px
    const towerSpacing = 192;
    const baseTowerScroll = Math.floor(ix * 0.36);
    const firstTower = Math.floor(baseTowerScroll / towerSpacing) * towerSpacing;
    for (let txWorld = firstTower; txWorld < baseTowerScroll + GAME_W + towerSpacing; txWorld += towerSpacing) {
      const sx = txWorld - baseTowerScroll;
      if (sx < -40 || sx > GAME_W + 40) continue;
      const baseH = this.midMesas[((txWorld % (GAME_W * 2)) + GAME_W * 2) % (GAME_W * 2)];
      const kind = Math.abs(Math.floor(txWorld / towerSpacing)) % 3;
      if (kind === 0) {
        // Distant radar mast with blinking red beacon
        ctx.fillStyle = PALETTE_HEX[C.STEEL_DARK];
        ctx.fillRect(sx, baseH - 22, 4, 24);
        ctx.fillRect(sx - 6, baseH - 18, 16, 2);
        ctx.fillRect(sx - 4, baseH - 26, 12, 4);
        ctx.fillStyle = PALETTE_HEX[((tick >> 4) & 1) ? C.RED_ALERT : C.RED_DARK];
        ctx.fillRect(sx + 1, baseH - 28, 2, 2);
      } else if (kind === 1) {
        // Desert fuel depot tanks
        ctx.fillStyle = PALETTE_HEX[C.STEEL_DARK];
        ctx.fillRect(sx, baseH - 12, 22, 14);
        ctx.fillRect(sx + 26, baseH - 10, 16, 12);
        ctx.fillStyle = PALETTE_HEX[C.CANYON_MID];
        ctx.fillRect(sx + 1, baseH - 11, 20, 2);
        ctx.fillRect(sx + 27, baseH - 9, 14, 2);
      } else {
        // Distant burning fuel bunker silhouette with subtle warm ember pixel
        ctx.fillStyle = PALETTE_HEX[C.STEEL_DARK];
        ctx.fillRect(sx - 6, baseH - 8, 18, 10);
        ctx.fillStyle = PALETTE_HEX[C.CANYON_SHADE];
        ctx.fillRect(sx - 5, baseH - 7, 16, 2);
        ctx.fillStyle = PALETTE_HEX[((tick >> 3) & 1) ? C.FIRE_ORANGE : C.FIRE_DARK];
        ctx.fillRect(sx + 1, baseH - 10, 4, 3);
        ctx.fillStyle = PALETTE_HEX[C.SKY_DEEP];
        for (let k = 0; k < 4; k++) {
          const py = baseH - 13 - k * 5;
          const px = sx - k * 2 + (((tick >> 4) + k) % 2);
          ctx.fillRect(px, py, 5 + k * 2, 3);
        }
      }
    }

    // L2: Foreground desert highway / plateau ground (1.0x scroll)
    const gOff = ((ix % GAME_W) + GAME_W) % GAME_W;
    // Top sunlit sandy crust (y = GROUND_Y - 4 .. GROUND_Y + 4)
    ctx.fillStyle = PALETTE_HEX[C.SAND_MID];
    ctx.fillRect(0, GROUND_Y - 3, GAME_W, 4);
    ctx.fillStyle = PALETTE_HEX[C.SAND_DARK];
    ctx.fillRect(0, GROUND_Y + 1, GAME_W, 9);
    // Military desert combat road strip
    ctx.fillStyle = PALETTE_HEX[C.CANYON_MID];
    ctx.fillRect(0, GROUND_Y + 10, GAME_W, 18);
    // Dashed road / convoy markings scrolling at 1.0x
    ctx.fillStyle = PALETTE_HEX[C.SAND_MID];
    for (let x = -gOff % 32; x < GAME_W; x += 32) {
      ctx.fillRect(x, GROUND_Y + 17, 14, 2);
    }
    // Deep canyon foreground embankment
    ctx.fillStyle = PALETTE_HEX[C.CANYON_SHADE];
    ctx.fillRect(0, GROUND_Y + 28, GAME_W, 12);
    ctx.fillStyle = PALETTE_HEX[C.CANYON_DARK];
    ctx.fillRect(0, GROUND_Y + 40, GAME_W, GAME_H - (GROUND_Y + 40));

    // Ground strata rocks & ruts scrolling at 1.0x
    for (let i = 0; i < this.groundTiles.length; i++) {
      const p = this.groundTiles[i];
      const px = ((p.x - ix) % (GAME_W * 2) + GAME_W * 2) % (GAME_W * 2);
      if (px < GAME_W + 20) {
        ctx.fillStyle = PALETTE_HEX[p.col];
        ctx.fillRect(px, GROUND_Y + p.yOff, p.w, p.h);
      }
    }
  }

  drawPixelDisc(ctx, cx, cy, r, colIdx) {
    ctx.fillStyle = PALETTE_HEX[colIdx];
    const r2 = r * r;
    for (let dy = -r; dy <= r; dy++) {
      const dxMax = Math.floor(Math.sqrt(r2 - dy * dy));
      ctx.fillRect(cx - dxMax, cy + dy, dxMax * 2 + 1, 1);
    }
  }
}

// Zone & Boss milestones (in meters)
export const BOSS1_DIST = 1400; // Heavy Radar Command Bunker Boss
export const BOSS2_DIST = 3000; // Heavy Twin-Rotor Assault Gunship Boss
