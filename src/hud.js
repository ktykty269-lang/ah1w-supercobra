// Military Tactical 1-Bit Pixel HUD (COBRA-44 Locked, zero system fonts)
import { PALETTE_HEX, C } from './palette.js';
import { drawPixelText, measurePixelText } from './font.js';
import { GAME_W, GAME_H } from './stages.js';

function drawBar(ctx, x, y, w, h, ratio, fillIdx, bgIdx = C.VOID, borderIdx = C.STEEL_GRAY) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  ctx.fillStyle = PALETTE_HEX[borderIdx];
  ctx.fillRect(ix - 1, iy - 1, w + 2, h + 2);
  ctx.fillStyle = PALETTE_HEX[bgIdx];
  ctx.fillRect(ix, iy, w, h);
  const fw = Math.max(0, Math.min(w, Math.round(w * ratio)));
  if (fw > 0) {
    ctx.fillStyle = PALETTE_HEX[fillIdx];
    ctx.fillRect(ix, iy, fw, h);
    // Top 1px specular highlight for crisp military bar readability
    if (h >= 5) {
      ctx.fillStyle = PALETTE_HEX[C.WHITE];
      ctx.fillRect(ix, iy, fw, 1);
    }
  }
}

export function drawHUD(ctx, state) {
  const { player, score, distMeters, zone, aceLevel, activeLock, boss, banner, tick, audioMuted, paused } = state;

  // 1. Missile Lock-On Perimeter Red Flash + Urgent Warning Banner!
  if (activeLock.locked || activeLock.incomingCount > 0) {
    const flash = ((tick >> 2) & 1) === 0;
    if (flash) {
      ctx.fillStyle = PALETTE_HEX[C.RED_ALERT];
      ctx.fillRect(0, 0, GAME_W, 4);
      ctx.fillRect(0, GAME_H - 4, GAME_W, 4);
      ctx.fillRect(0, 0, 4, GAME_H);
      ctx.fillRect(GAME_W - 4, 0, 4, GAME_H);
    }
    const warnText = '警告：防空飛彈鎖定！按 SHIFT / F 施放熱誘餌！';
    const tw = measurePixelText(warnText, 12, 1);
    const wx = Math.round((GAME_W - tw) / 2);
    const wy = 44;
    ctx.fillStyle = PALETTE_HEX[flash ? C.RED_DARK : C.RED_DEEP];
    ctx.fillRect(wx - 8, wy - 3, tw + 16, 18);
    ctx.fillStyle = PALETTE_HEX[C.RED_ALERT];
    ctx.fillRect(wx - 8, wy - 3, tw + 16, 1);
    ctx.fillRect(wx - 8, wy + 14, tw + 16, 1);
    drawPixelText(ctx, warnText, wx, wy, flash ? C.WHITE : C.FIRE_YELLOW, 12, 1, C.VOID);
  }

  // 2. Top Tactical Bar Background (compact, never blocks flight path)
  ctx.fillStyle = PALETTE_HEX[C.VOID];
  ctx.fillRect(0, 0, GAME_W, 38);
  ctx.fillStyle = PALETTE_HEX[C.HUD_DEEP];
  ctx.fillRect(0, 38, GAME_W, 1);
  ctx.fillStyle = PALETTE_HEX[C.STEEL_DARK];
  ctx.fillRect(0, 39, GAME_W, 1);

  // Left: Armor HP + Cannon Heat Gauge
  drawPixelText(ctx, '裝甲', 8, 5, C.HUD_BRIGHT, 12, 1, C.VOID);
  const hpRatio = Math.max(0, player.hp / player.maxHp);
  const hpCol = hpRatio > 0.5 ? C.HUD_GREEN : (hpRatio > 0.25 ? C.FIRE_GOLD : C.RED_ALERT);
  drawBar(ctx, 40, 7, 102, 8, hpRatio, hpCol, C.SKY_DEEP, C.HUD_DARK);
  drawPixelText(ctx, `${Math.ceil(player.hp)}/${player.maxHp}`, 148, 7, C.IVORY, 8, 1, C.VOID);

  drawPixelText(ctx, '機砲', 8, 21, player.overheated ? C.RED_ALERT : C.FIRE_GOLD, 12, 1, C.VOID);
  const heatRatio = Math.max(0, Math.min(1, player.heat / 100));
  const heatCol = player.overheated
    ? (((tick >> 2) & 1) ? C.RED_ALERT : C.FIRE_YELLOW)
    : (heatRatio > 0.78 ? C.RED_ALERT : (heatRatio > 0.48 ? C.FIRE_ORANGE : C.FIRE_GOLD));
  drawBar(ctx, 40, 23, 102, 8, heatRatio, heatCol, C.SKY_DEEP, player.overheated ? C.RED_ALERT : C.STEEL_GRAY);
  if (player.overheated) {
    drawPixelText(ctx, '過熱冷卻', 148, 21, C.RED_ALERT, 12, 1, C.VOID);
  } else {
    drawPixelText(ctx, `${Math.round(player.heat)}%`, 148, 23, heatRatio > 0.78 ? C.RED_GLOW : C.FIRE_YELLOW, 8, 1, C.VOID);
  }

  // Center-Left: Hydra 70 Rockets & Thermal Flares Counters
  ctx.fillStyle = PALETTE_HEX[C.STEEL_DARK];
  ctx.fillRect(216, 4, 1, 30);

  drawPixelText(ctx, '火箭', 224, 5, C.FIRE_ORANGE, 12, 1, C.VOID);
  drawPixelText(ctx, `X${String(player.rockets).padStart(2, '0')}`, 256, 7, player.rockets > 0 ? C.FIRE_YELLOW : C.RED_ALERT, 8, 1, C.VOID);
  // Rocket cooldown micro-bar
  const rReady = 1 - Math.max(0, player.rocketCd / player.rocketMaxCd);
  drawBar(ctx, 282, 8, 44, 5, rReady, rReady >= 1 ? C.FIRE_GOLD : C.FIRE_MID, C.SKY_DEEP, C.STEEL_DARK);

  drawPixelText(ctx, '誘餌', 224, 21, C.CANOPY, 12, 1, C.VOID);
  drawPixelText(ctx, `X${String(player.flares).padStart(2, '0')}`, 256, 23, player.flares > 0 ? C.WHITE : C.RED_ALERT, 8, 1, C.VOID);
  const fReady = 1 - Math.max(0, player.flareCd / player.flareMaxCd);
  drawBar(ctx, 282, 24, 44, 5, fReady, fReady >= 1 ? C.CANOPY : C.STEEL_GRAY, C.SKY_DEEP, C.STEEL_DARK);

  // Center-Right: Zone / Distance Progress
  ctx.fillStyle = PALETTE_HEX[C.STEEL_DARK];
  ctx.fillRect(338, 4, 1, 30);

  const zLabel = aceLevel > 0 ? `ACE+${aceLevel}` : `ZONE ${zone}`;
  drawPixelText(ctx, zLabel, 348, 7, C.HUD_BRIGHT, 8, 1, C.VOID);
  drawPixelText(ctx, '距離', 348, 21, C.STEEL_SHINE, 12, 1, C.VOID);
  drawPixelText(ctx, `${Math.floor(distMeters)}M`, 380, 23, C.IVORY, 8, 1, C.VOID);

  // Right: Score + Combo + Sound indicator
  ctx.fillStyle = PALETTE_HEX[C.STEEL_DARK];
  ctx.fillRect(442, 4, 1, 30);
  drawPixelText(ctx, '分數', 450, 5, C.FIRE_GOLD, 12, 1, C.VOID);
  drawPixelText(ctx, String(score).padStart(7, '0'), 484, 7, C.WHITE, 8, 1, C.VOID);
  if (state.combo > 1) {
    drawPixelText(ctx, `COMBO X${state.combo}`, 450, 23, C.FIRE_YELLOW, 8, 1, C.VOID);
  } else {
    drawPixelText(ctx, audioMuted ? '靜音 [M]' : '音效開啟 [M]', 450, 21, audioMuted ? C.STEEL_GRAY : C.HUD_GREEN, 12, 1, C.VOID);
  }

  // Controls reminder strip along very bottom (unobtrusive inside dark canyon soil)
  const hint = 'WASD 飛行 | 左鍵/空白 20MM機砲 | 右鍵/E 火箭 | SHIFT/F 熱誘餌';
  const hw = measurePixelText(hint, 12, 1);
  drawPixelText(ctx, hint, Math.round((GAME_W - hw) / 2), GAME_H - 14, C.STEEL_LIGHT, 12, 1, C.VOID);

  // 3. Boss Health Bar (bottom-above-ground tactical bar when Boss is active)
  if (boss && boss.alive) {
    const bw = 280;
    const bx = Math.round((GAME_W - bw) / 2);
    const by = GAME_H - 36;
    const bTitle = boss.type === 'boss_radar' ? '雷達指揮基地' : '重裝武裝砲艇';
    const tw = measurePixelText(bTitle, 12, 1);
    drawPixelText(ctx, bTitle, Math.round((GAME_W - tw) / 2), by - 14, C.RED_GLOW, 12, 1, C.VOID);
    drawBar(ctx, bx, by, bw, 9, Math.max(0, boss.hp / boss.maxHp), C.RED_ALERT, C.RED_DEEP, C.FIRE_GOLD);
  }

  // 4. Floating Event / Tactical Radio Banner
  if (banner && banner.timer > 0) {
    const tw = measurePixelText(banner.text, 12, 1);
    const bx = Math.round((GAME_W - tw) / 2);
    const by = boss && boss.alive ? 66 : 62;
    ctx.fillStyle = PALETTE_HEX[C.VOID];
    ctx.fillRect(bx - 8, by - 3, tw + 16, 18);
    ctx.fillStyle = PALETTE_HEX[banner.colorIdx || C.HUD_GREEN];
    ctx.fillRect(bx - 8, by - 3, 2, 18);
    ctx.fillRect(bx + tw + 6, by - 3, 2, 18);
    drawPixelText(ctx, banner.text, bx, by, banner.colorIdx || C.HUD_BRIGHT, 12, 1, C.VOID);
  }

  // 5. Pause Overlay
  if (paused) {
    ctx.fillStyle = PALETTE_HEX[C.VOID];
    ctx.fillRect(240, 152, 160, 44);
    ctx.fillStyle = PALETTE_HEX[C.HUD_GREEN];
    ctx.fillRect(240, 152, 160, 2);
    ctx.fillRect(240, 194, 160, 2);
    const pt = '暫停';
    const pw = measurePixelText(pt, 16, 1);
    drawPixelText(ctx, pt, Math.round((GAME_W - pw) / 2), 165, C.HUD_BRIGHT, 16, 1, C.VOID);
  }
}

export function drawTitleOverlay(ctx, tick) {
  // Crisp tactical panel at upper-center (leaves AH-1W cruising dynamically underneath!)
  const title = '超級眼鏡蛇：暮色突擊';
  const tw = measurePixelText(title, 16, 2);
  const tx = Math.round((GAME_W - tw) / 2);
  const ty = 56;

  // Title backing badge
  ctx.fillStyle = PALETTE_HEX[C.VOID];
  ctx.fillRect(tx - 16, ty - 12, tw + 32, 66);
  ctx.fillStyle = PALETTE_HEX[C.HUD_GREEN];
  ctx.fillRect(tx - 16, ty - 12, tw + 32, 2);
  ctx.fillRect(tx - 16, ty + 52, tw + 32, 2);
  ctx.fillStyle = PALETTE_HEX[C.FIRE_GOLD];
  ctx.fillRect(tx - 16, ty - 12, 6, 6);
  ctx.fillRect(tx + tw + 10, ty - 12, 6, 6);

  drawPixelText(ctx, title, tx, ty, C.FIRE_YELLOW, 16, 2, C.CANYON_DARK);
  const sub = 'AH-1W SUPERCOBRA // 20MM GATLING & FLARE DEFENSE';
  const sw = measurePixelText(sub, 8, 1);
  drawPixelText(ctx, sub, Math.round((GAME_W - sw) / 2), ty + 36, C.HUD_BRIGHT, 8, 1, C.VOID);

  // Controls card
  const ctrl = 'WASD/方向鍵 飛行・左鍵/空白 20mm機砲・右鍵/E 火箭彈・Shift/F 熱誘餌';
  const cw = measurePixelText(ctrl, 12, 1);
  ctx.fillStyle = PALETTE_HEX[C.VOID];
  ctx.fillRect(Math.round((GAME_W - cw) / 2) - 8, 250, cw + 16, 20);
  drawPixelText(ctx, ctrl, Math.round((GAME_W - cw) / 2), 254, C.IVORY, 12, 1, C.VOID);

  // Blinking start CTA
  if (((tick >> 4) & 1) === 0) {
    const cta = '點擊畫面或按空白鍵出擊';
    const ctaw = measurePixelText(cta, 16, 1);
    const cx = Math.round((GAME_W - ctaw) / 2);
    ctx.fillStyle = PALETTE_HEX[C.HUD_DEEP];
    ctx.fillRect(cx - 12, 286, ctaw + 24, 24);
    ctx.fillStyle = PALETTE_HEX[C.HUD_BRIGHT];
    ctx.fillRect(cx - 12, 286, ctaw + 24, 1);
    ctx.fillRect(cx - 12, 309, ctaw + 24, 1);
    drawPixelText(ctx, cta, cx, 290, C.WHITE, 16, 1, C.VOID);
  }
}

export function drawEndOverlay(ctx, victory, stats, tick) {
  ctx.fillStyle = PALETTE_HEX[C.VOID];
  ctx.fillRect(140, 74, 360, 210);
  const borderCol = victory ? C.HUD_BRIGHT : C.RED_ALERT;
  ctx.fillStyle = PALETTE_HEX[borderCol];
  ctx.fillRect(140, 74, 360, 2);
  ctx.fillRect(140, 282, 360, 2);
  ctx.fillRect(140, 74, 2, 210);
  ctx.fillRect(498, 74, 2, 210);

  const head = victory ? '任務完成！制空權奪取' : '機體墜毀・任務失敗';
  const hw = measurePixelText(head, 16, 1);
  drawPixelText(ctx, head, Math.round((GAME_W - hw) / 2), 92, victory ? C.FIRE_YELLOW : C.RED_ALERT, 16, 1, C.CANYON_DARK);

  const rows = [
    ['分數', String(stats.score)],
    ['距離', `${Math.floor(stats.distMeters)}M`],
    ['擊破目標', String(stats.kills)],
    ['成功閃避飛彈', String(stats.flaresEvaded)],
    ['最高連擊', `X${stats.maxCombo}`],
  ];
  rows.forEach(([lbl, val], idx) => {
    const ry = 128 + idx * 22;
    drawPixelText(ctx, lbl, 180, ry, C.STEEL_SHINE, 12, 1, C.VOID);
    drawPixelText(ctx, val, 360, ry + 2, C.WHITE, 8, 1, C.VOID);
  });

  if (((tick >> 4) & 1) === 0) {
    const retry = '按空白鍵或點擊再次出擊';
    const rw = measurePixelText(retry, 12, 1);
    drawPixelText(ctx, retry, Math.round((GAME_W - rw) / 2), 252, C.HUD_BRIGHT, 12, 1, C.VOID);
  }
}
