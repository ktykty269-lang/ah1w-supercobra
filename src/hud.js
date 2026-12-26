// V3.0 Holographic Phosphor Military HUD + Live Animated Cockpit MFDs + Combat Callout Popups
const FONT_MONO = '700 12px "Consolas", "Courier New", "Microsoft JhengHei", monospace';
const FONT_SM = '700 10px "Consolas", "Courier New", "Microsoft JhengHei", monospace';
const FONT_LG = '800 16px "Consolas", "Courier New", "Microsoft JhengHei", monospace';
const FONT_POP = '900 18px "Consolas", "Microsoft JhengHei", sans-serif';

function getHudPalette(optics) {
  if (optics === 'flir') {
    return {
      main: '#eaf6ff',
      glow: 'rgba(200, 232, 255, 0.72)',
      dim: 'rgba(210, 232, 255, 0.50)',
      bg: 'rgba(10, 16, 22, 0.42)',
      warn: '#ff5247',
      amber: '#ffd166',
      friend: '#63f5a4',
    };
  }
  if (optics === 'nvg') {
    return {
      main: '#9cffb8',
      glow: 'rgba(85, 255, 130, 0.85)',
      dim: 'rgba(100, 255, 140, 0.46)',
      bg: 'rgba(4, 22, 10, 0.44)',
      warn: '#ff6e54',
      amber: '#d9ff66',
      friend: '#c4ffd4',
    };
  }
  return {
    main: '#55ff96',
    glow: 'rgba(55, 255, 130, 0.78)',
    dim: 'rgba(95, 255, 155, 0.52)',
    bg: 'rgba(6, 15, 22, 0.42)',
    warn: '#ff493d',
    amber: '#ffca45',
    friend: '#5ce1ff',
  };
}

export function drawCockpitHUD(ctx, W, H, state) {
  const {
    player,
    optics,
    zoomed,
    enemies,
    missiles,
    pickups,
    wingmen,
    lockedTarget,
    lockProgress,
    activeWeapon,
    boss,
    missionState,
    radioMsg,
    hitMarkerTimer,
    damageFlash,
    damageAngle,
    incomingWarning,
    terrainWarn,
    time,
    reticleX,
    reticleY,
    pointerLocked,
    weaponToast,
    popups,
    environment,
    seatMode,
    waypointScreen,
    csarProgress,
    bossSubsystems,
    aircraft,
  } = state;

  ctx.clearRect(0, 0, W, H);
  const isGunner = seatMode === 'gunner';
  const P = getHudPalette(isGunner ? 'flir' : optics);
  const cx = W * 0.5;
  const cy = H * 0.5;
  const isTouch = document.body.classList.contains('touch-mode');
  const isNarrow = W < 540;
  const isCompact = W < 780 || H < 500;
  // High-contrast crisp military shadow so HUD reads sharply even against bright sunlit ocean glare!
  const hudShadow = (optics === 'day' && !isGunner) ? 'rgba(0, 12, 10, 0.92)' : P.glow;

  // 0. COD-STYLE FRONT-SEAT GUNNER TADS FLIR TURRET FRAME (when seatMode === 'gunner')
  if (isGunner) {
    ctx.save();
    // Outer military optical turret frame & telemetry corners
    const pad = isCompact ? 14 : 26;
    ctx.strokeStyle = 'rgba(230, 245, 255, 0.55)';
    ctx.lineWidth = 2;
    const cl = 42;
    ctx.beginPath();
    ctx.moveTo(pad, pad + cl); ctx.lineTo(pad, pad); ctx.lineTo(pad + cl, pad);
    ctx.moveTo(W - pad - cl, pad); ctx.lineTo(W - pad, pad); ctx.lineTo(W - pad, pad + cl);
    ctx.moveTo(pad, H - pad - cl); ctx.lineTo(pad, H - pad); ctx.lineTo(pad + cl, H - pad);
    ctx.moveTo(W - pad - cl, H - pad); ctx.lineTo(W - pad, H - pad); ctx.lineTo(W - pad, H - pad - cl);
    ctx.stroke();

    // Top-center TADS REC + AUTO-ORBIT status bar
    const mins = String(Math.floor(time / 60)).padStart(2, '0');
    const secs = String(Math.floor(time % 60)).padStart(2, '0');
    const recBlink = Math.floor(time * 2) % 2 === 0;
    ctx.fillStyle = 'rgba(8, 12, 16, 0.72)';
    ctx.fillRect(cx - 195, 50, 390, 24);
    ctx.fillStyle = recBlink ? '#ff493d' : '#882020';
    ctx.beginPath(); ctx.arc(cx - 178, 62, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#edf6ff';
    ctx.font = FONT_MONO;
    ctx.textAlign = 'center';
    const sensorTag = aircraft?.id === 'ah64e' ? 'M-TADS / LONGBOW FLIR' : 'TADS FLIR WHOT';
    ctx.fillText(`REC 00:${mins}:${secs}  |  ${sensorTag}  |  自動盤旋砲手模式 [TAB切回座艙]`, cx + 6, 66);

    // Center COD AC-130 / Apache wide targeting crosshair rails!
    ctx.strokeStyle = 'rgba(240, 250, 255, 0.78)';
    ctx.lineWidth = 1.6;
    const boxW = 92;
    const boxH = 66;
    ctx.strokeRect(reticleX - boxW, reticleY - boxH, boxW * 2, boxH * 2);
    // Long optical cross lines extending out of the box
    ctx.beginPath();
    ctx.moveTo(reticleX - 180, reticleY); ctx.lineTo(reticleX - boxW, reticleY);
    ctx.moveTo(reticleX + boxW, reticleY); ctx.lineTo(reticleX + 180, reticleY);
    ctx.moveTo(reticleX, reticleY - 125); ctx.lineTo(reticleX, reticleY - boxH);
    ctx.moveTo(reticleX, reticleY + boxH); ctx.lineTo(reticleX, reticleY + 125);
    ctx.stroke();
    ctx.restore();
  }

  // 1. Dynamic Canopy Rain Streaks (OP-03 Night Storm) & Sensor Overlays
  if (environment === 'night') {
    ctx.save();
    ctx.strokeStyle = 'rgba(180, 215, 255, 0.16)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 36; i++) {
      const rx = ((i * 197 + time * 140) % (W + 120)) - 60;
      const ry = ((i * 131 + time * 640) % (H * 0.72));
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 10, ry + 26);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (optics === 'flir') {
    ctx.fillStyle = 'rgba(220, 235, 255, 0.035)';
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
  } else if (optics === 'nvg') {
    const grad = ctx.createRadialGradient(cx, cy, H * 0.34, cx, cy, Math.max(W, H) * 0.72);
    grad.addColorStop(0, 'rgba(0, 255, 90, 0.03)');
    grad.addColorStop(0.78, 'rgba(0, 45, 16, 0.25)');
    grad.addColorStop(1, 'rgba(0, 12, 4, 0.78)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(120, 255, 150, 0.045)';
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
  }

  if (zoomed) {
    const padX = W * 0.14;
    const padY = H * 0.12;
    ctx.strokeStyle = P.main;
    ctx.lineWidth = 2;
    const len = 36;
    ctx.beginPath();
    ctx.moveTo(padX, padY + len); ctx.lineTo(padX, padY); ctx.lineTo(padX + len, padY);
    ctx.moveTo(W - padX - len, padY); ctx.lineTo(W - padX, padY); ctx.lineTo(W - padX, padY + len);
    ctx.moveTo(padX, H - padY - len); ctx.lineTo(padX, H - padY); ctx.lineTo(padX + len, H - padY);
    ctx.moveTo(W - padX - len, H - padY); ctx.lineTo(W - padX, H - padY); ctx.lineTo(W - padX, H - padY - len);
    ctx.stroke();
    ctx.font = FONT_SM;
    ctx.fillStyle = P.amber;
    ctx.textAlign = 'left';
    ctx.fillText('TADS 2.5X OPTIC TARGETING ZOOM', padX + 8, padY + 18);
  }

  // 2. Live Animated Cockpit MFD Overlays (only in Pilot Cockpit View!)
  if (!isGunner && !isCompact && W / H > 1.25) {
    // Right MFD live green radar sweep overlay (~64% X, ~82.5% Y on cockpit_ah1w.png)
    const mfdRX = W * 0.634;
    const mfdRY = H * 0.822;
    const mfdR = Math.min(W, H) * 0.048;
    ctx.save();
    ctx.beginPath();
    ctx.arc(mfdRX, mfdRY, mfdR, 0, Math.PI * 2);
    ctx.clip();
    const sweepAng = (time * 2.4) % (Math.PI * 2);
    ctx.strokeStyle = 'rgba(110, 255, 165, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(mfdRX, mfdRY);
    ctx.lineTo(mfdRX + Math.cos(sweepAng) * mfdR, mfdRY + Math.sin(sweepAng) * mfdR);
    ctx.stroke();
    ctx.fillStyle = 'rgba(60, 255, 130, 0.14)';
    ctx.beginPath();
    ctx.moveTo(mfdRX, mfdRY);
    ctx.arc(mfdRX, mfdRY, mfdR, sweepAng - 0.55, sweepAng);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Left MFD live artificial horizon line (~35.8% X, ~82.2% Y)
    const mfdLX = W * 0.358;
    const mfdLY = H * 0.822;
    const mfdLR = Math.min(W, H) * 0.045;
    ctx.save();
    ctx.translate(mfdLX, mfdLY);
    ctx.rotate(-player.roll);
    ctx.strokeStyle = 'rgba(110, 255, 165, 0.75)';
    ctx.lineWidth = 1.6;
    const pOff = THREE_CLAMP(player.pitch * 35, -mfdLR * 0.6, mfdLR * 0.6);
    ctx.beginPath();
    ctx.moveTo(-mfdLR * 0.75, pOff); ctx.lineTo(mfdLR * 0.75, pOff);
    ctx.moveTo(0, pOff - 8); ctx.lineTo(0, pOff + 8);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Canopy Damage Cracks & Directional Damage Flash
  if (player.hp < player.maxHp * 0.42) {
    ctx.save();
    ctx.strokeStyle = 'rgba(210, 235, 255, 0.28)';
    ctx.lineWidth = 1.5;
    const crackX = W * 0.84;
    const crackY = H * 0.22;
    for (const [bx, by] of [[-48, -22], [-65, 18], [-20, 52], [32, 40], [45, -18], [15, -55]]) {
      ctx.beginPath();
      ctx.moveTo(crackX, crackY);
      ctx.lineTo(crackX + bx * 0.5, crackY + by * 0.5 + 4);
      ctx.lineTo(crackX + bx, crackY + by);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (damageFlash > 0) {
    ctx.fillStyle = `rgba(255, 36, 28, ${Math.min(0.42, damageFlash * 0.42)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(damageAngle);
    ctx.strokeStyle = `rgba(255, 70, 55, ${Math.min(0.95, damageFlash)})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(W, H) * 0.24, -Math.PI * 0.7, -Math.PI * 0.3);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Holographic Glowing Phosphor Pitch Ladder & Boresight (crisp dark halo for sunlit readability!)
  ctx.save();
  ctx.shadowColor = hudShadow;
  ctx.shadowBlur = (optics === 'day' && !isGunner) ? 5 : 7;

  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - 175, cy - 135, 350, 260);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-player.roll);
  const pxPerDeg = 5.0;
  const pitchDeg = (player.pitch * 180) / Math.PI;
  ctx.strokeStyle = P.dim;
  ctx.fillStyle = P.main;
  ctx.lineWidth = 1.4;
  ctx.font = FONT_SM;

  for (let deg = -40; deg <= 40; deg += 10) {
    const y = (pitchDeg - deg) * pxPerDeg;
    if (Math.abs(y) > 140) continue;
    const halfW = deg === 0 ? 122 : 64;
    const gap = 30;
    ctx.beginPath();
    ctx.setLineDash(deg < 0 ? [6, 4] : []);
    ctx.moveTo(-halfW, y); ctx.lineTo(-gap, y);
    ctx.moveTo(gap, y); ctx.lineTo(halfW, y);
    if (deg !== 0) {
      const tickDir = deg > 0 ? 6 : -6;
      ctx.moveTo(-halfW, y); ctx.lineTo(-halfW, y + tickDir);
      ctx.moveTo(halfW, y); ctx.lineTo(halfW, y + tickDir);
    }
    ctx.stroke();
    if (deg !== 0) {
      ctx.textAlign = 'right';
      ctx.fillText(String(deg), -halfW - 6, y + 3);
      ctx.textAlign = 'left';
      ctx.fillText(String(deg), halfW + 6, y + 3);
    }
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Fixed Aircraft Boresight Watermark (-v-)
  ctx.strokeStyle = P.main;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(cx - 20, cy); ctx.lineTo(cx - 6, cy); ctx.lineTo(cx, cy + 7);
  ctx.lineTo(cx + 6, cy); ctx.lineTo(cx + 20, cy);
  ctx.stroke();

  // Transparent Holographic Airspeed & Altitude Brackets (auto-positioned clear of Mobile RWR radar!)
  const tapeH = isCompact ? 88 : 136;
  const tapeY = cy - tapeH * 0.5;
  const leftX = isCompact ? 12 : Math.max(24, cx - Math.min(260, W * 0.29));
  const rightX = isTouch
    ? Math.min(W - 160, cx + Math.min(180, W * 0.28))
    : (isCompact ? (W - 64) : Math.min(W - 76, cx + Math.min(208, W * 0.29 - 52)));

  if (!isNarrow) {
    const knots = Math.round(player.speed * 2.1);
    ctx.strokeStyle = P.main;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(leftX + 44, tapeY); ctx.lineTo(leftX + 52, tapeY);
    ctx.lineTo(leftX + 52, tapeY + tapeH); ctx.lineTo(leftX + 44, tapeY + tapeH);
    for (let t = 0; t <= 4; t++) {
      const ty = tapeY + (tapeH / 4) * t;
      ctx.moveTo(leftX + 45, ty); ctx.lineTo(leftX + 52, ty);
    }
    ctx.stroke();
    ctx.fillStyle = P.main;
    ctx.font = FONT_SM;
    ctx.textAlign = 'right';
    ctx.fillText('KIAS', leftX + 42, tapeY + 8);
    ctx.font = FONT_LG;
    ctx.fillText(String(knots), leftX + 42, cy + 5);
    ctx.font = FONT_SM;
    ctx.fillText(player.speed > 58 ? 'MAX' : (player.speed < 8 ? 'HOV' : 'CRS'), leftX + 42, cy + 22);

    const altFt = Math.max(0, Math.round(player.agl * 3.28));
    ctx.strokeStyle = terrainWarn ? P.warn : P.main;
    ctx.beginPath();
    ctx.moveTo(rightX + 8, tapeY); ctx.lineTo(rightX, tapeY);
    ctx.lineTo(rightX, tapeY + tapeH); ctx.lineTo(rightX + 8, tapeY + tapeH);
    for (let t = 0; t <= 4; t++) {
      const ty = tapeY + (tapeH / 4) * t;
      ctx.moveTo(rightX, ty); ctx.lineTo(rightX + 7, ty);
    }
    ctx.stroke();
    ctx.fillStyle = terrainWarn ? P.warn : P.main;
    ctx.font = FONT_SM;
    ctx.textAlign = 'left';
    ctx.fillText('ALT FT', rightX + 10, tapeY + 8);
    ctx.font = FONT_LG;
    ctx.fillText(String(altFt), rightX + 10, cy + 5);
    ctx.font = FONT_SM;
    ctx.fillText('R-AGL', rightX + 10, cy + 22);
  }

  // 5. Top 360° Compass Heading Tape (hidden on narrow portrait phones <540px to prevent top panel collisions)
  const headingDeg = (((-player.yaw * 180) / Math.PI) % 360 + 360) % 360;
  if (!isNarrow) {
    const sideClear = isCompact ? 395 : 490;
    const compW = Math.max(140, Math.min(310, W - sideClear));
    const compX = cx - compW * 0.5;
    const compY = 14;
    ctx.fillStyle = 'rgba(6, 15, 22, 0.62)';
    ctx.fillRect(compX, compY, compW, 24);
    ctx.strokeStyle = P.main;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(compX, compY + 24); ctx.lineTo(compX + compW, compY + 24);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(compX + 2, compY, compW - 4, 24);
    ctx.clip();
    ctx.font = FONT_SM;
    ctx.fillStyle = P.main;
    ctx.textAlign = 'center';
    const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let d = -60; d <= 60; d += 5) {
      const raw = Math.floor(headingDeg / 5) * 5 + d;
      const norm = ((raw % 360) + 360) % 360;
      const x = cx + (raw - headingDeg) * 3.2;
      if (norm % 15 === 0) {
        ctx.beginPath(); ctx.moveTo(x, compY + 17); ctx.lineTo(x, compY + 24);
        ctx.strokeStyle = P.main; ctx.stroke();
        ctx.fillText(cardinals[norm] || String(norm).padStart(3, '0'), x, compY + 13);
      } else {
        ctx.beginPath(); ctx.moveTo(x, compY + 20); ctx.lineTo(x, compY + 24);
        ctx.strokeStyle = P.dim; ctx.stroke();
      }
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(6, 15, 22, 0.72)';
    ctx.fillRect(cx - 22, compY + 25, 44, 16);
    ctx.strokeStyle = P.main;
    ctx.strokeRect(cx - 22, compY + 25, 44, 16);
    ctx.fillStyle = P.main;
    ctx.font = FONT_MONO;
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(headingDeg)).padStart(3, '0'), cx, compY + 37);
  }
  ctx.restore(); // End holographic glow pass

  // 6. Projected 3D Target Brackets with Smart Label De-Overlap & High-Contrast Pill!
  ctx.font = FONT_SM;
  const drawnLabels = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.alive || e.dying || !e.screen) continue;
    const { x, y, inFront, dist } = e.screen;
    const isLocked = lockedTarget === e;
    const color = isLocked
      ? P.warn
      : (e.isHvt ? '#ffe047' : (e.isBoss ? P.amber : (e.domain === 'air' ? '#ff7961' : P.main)));

    if (inFront && x > 18 && x < W - 18 && y > 18 && y < H - 18) {
      const boxR = Math.max(14, Math.min(38, 2800 / Math.max(55, dist)));
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.88)';
      ctx.shadowBlur = 4;
      ctx.strokeStyle = color;
      ctx.lineWidth = (isLocked || e.isHvt) ? 2.4 : 1.7;

      if (e.domain === 'air') {
        ctx.beginPath();
        ctx.moveTo(x, y - boxR); ctx.lineTo(x + boxR, y);
        ctx.lineTo(x, y + boxR); ctx.lineTo(x - boxR, y);
        ctx.closePath();
        ctx.stroke();
      } else {
        const c = boxR * 0.45;
        ctx.beginPath();
        ctx.moveTo(x - boxR, y - boxR + c); ctx.lineTo(x - boxR, y - boxR); ctx.lineTo(x - boxR + c, y - boxR);
        ctx.moveTo(x + boxR - c, y - boxR); ctx.lineTo(x + boxR, y - boxR); ctx.lineTo(x + boxR, y - boxR + c);
        ctx.moveTo(x - boxR, y + boxR - c); ctx.lineTo(x - boxR, y + boxR); ctx.lineTo(x - boxR + c, y + boxR);
        ctx.moveTo(x + boxR - c, y + boxR); ctx.lineTo(x + boxR, y + boxR); ctx.lineTo(x + boxR, y + boxR - c);
        ctx.stroke();
      }

      const hpRatio = Math.max(0, e.hp / e.maxHp);
      const bw = Math.max(26, boxR * 1.6);
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(x - bw / 2, y - boxR - 9, bw, 4);
      ctx.fillStyle = color;
      ctx.fillRect(x - bw / 2, y - boxR - 9, bw * hpRatio, 4);

      // De-overlap target labels cleanly so stacked convoy vehicles stay readable!
      const lbl = `${e.isHvt ? '★ ' : ''}${e.label} ${Math.round(dist)}M`;
      let ly = y + boxR + 13;
      for (let attempt = 0; attempt < 4; attempt++) {
        const collides = drawnLabels.some((dl) => Math.abs(dl.x - x) < 92 && Math.abs(dl.y - ly) < 15);
        if (!collides) break;
        ly += 15;
      }
      drawnLabels.push({ x, y: ly });
      const tw = ctx.measureText(lbl).width + 8;
      ctx.fillStyle = 'rgba(4, 10, 15, 0.62)';
      ctx.fillRect(x - tw * 0.5, ly - 10, tw, 13);
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.fillText(lbl, x, ly);
      ctx.restore();

      if (isLocked && lockProgress > 0) {
        const shrink = boxR + 28 * (1 - lockProgress);
        ctx.strokeStyle = lockProgress >= 1 ? P.warn : P.amber;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        if (activeWeapon === 'sidewinder') ctx.arc(x, y, shrink, 0, Math.PI * 2);
        else ctx.rect(x - shrink, y - shrink, shrink * 2, shrink * 2);
        ctx.stroke();
        ctx.fillStyle = lockProgress >= 1 ? P.warn : P.amber;
        ctx.font = FONT_MONO;
        ctx.fillText(lockProgress >= 1 ? 'LOCKED [開火]' : `LOCK ${Math.round(lockProgress * 100)}%`, x, y - boxR - 15);
        ctx.font = FONT_SM;
      }

      if (e.leadScreen && e.leadScreen.inFront && dist < 500) {
        ctx.strokeStyle = P.amber;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(e.leadScreen.x, e.leadScreen.y, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (e.isBoss || e.isHvt || dist < 480) {
      const ang = Math.atan2(y - cy, x - cx) + (inFront ? 0 : Math.PI);
      const ex = cx + Math.cos(ang) * Math.min(W * 0.44, 340);
      const ey = cy + Math.sin(ang) * Math.min(H * 0.42, 230);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.fillStyle = e.isHvt ? '#ffe047' : (e.isBoss ? P.amber : P.warn);
      ctx.beginPath();
      ctx.moveTo(9, 0); ctx.lineTo(-5, -5); ctx.lineTo(-5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Supply Crate Beacons
  for (const p of pickups) {
    if (!p.alive || !p.screen || !p.screen.inFront) continue;
    const { x, y, dist } = p.screen;
    ctx.strokeStyle = p.kind === 'repair' ? '#4df58b' : '#ffba3b';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(x - 10, y - 10, 20, 20);
    ctx.fillStyle = p.kind === 'repair' ? '#4df58b' : '#ffba3b';
    ctx.textAlign = 'center';
    ctx.fillText(`${p.kind === 'repair' ? '維修空投' : '彈藥空投'} ${Math.round(dist)}M`, x, y - 14);
  }

  // 6B. 3D Story Waypoint Marker & CSAR Downed Pilot Rescue Progress Ring!
  if (waypointScreen) {
    const { x, y, inFront, dist, label, isCsar } = waypointScreen;
    const wpCol = isCsar ? '#3dff8b' : '#5ce1ff';
    if (inFront && x > 24 && x < W - 24 && y > 24 && y < H - 24) {
      ctx.save();
      ctx.strokeStyle = wpCol;
      ctx.fillStyle = wpCol;
      ctx.lineWidth = 2.2;
      const r = 16;
      ctx.beginPath();
      ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
      ctx.closePath();
      ctx.stroke();
      ctx.font = FONT_MONO;
      ctx.textAlign = 'center';
      const wpTxt = `◆ ${label} ${Math.round(dist)}M`;
      const wpTw = ctx.measureText(wpTxt).width + 12;
      ctx.fillStyle = 'rgba(4, 12, 18, 0.72)';
      ctx.fillRect(x - wpTw * 0.5, y - r - 20, wpTw, 16);
      ctx.fillStyle = wpCol;
      ctx.fillText(wpTxt, x, y - r - 8);
      ctx.restore();
    } else {
      const ang = Math.atan2(y - cy, x - cx) + (inFront ? 0 : Math.PI);
      const ex = cx + Math.cos(ang) * Math.min(W * 0.42, 320);
      const ey = cy + Math.sin(ang) * Math.min(H * 0.38, 210);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.fillStyle = wpCol;
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-6, -6); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  if (csarProgress > 0) {
    // Dramatic Center CSAR Hover Extraction Progress Ring!
    ctx.save();
    ctx.translate(cx, cy - 88);
    ctx.strokeStyle = 'rgba(20, 40, 30, 0.75)';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#3dff8b';
    ctx.beginPath(); ctx.arc(0, 0, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, csarProgress)); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = FONT_MONO;
    ctx.textAlign = 'center';
    ctx.fillText(`救援飛官 ${Math.round(csarProgress * 100)}%`, 0, 5);
    ctx.fillStyle = '#7df59b';
    ctx.font = FONT_SM;
    ctx.fillText('保持低空懸停！', 0, 50);
    ctx.restore();
  }

  // 6C. Multi-Part Destructible Boss Subsystems Target Diamonds!
  if (bossSubsystems && bossSubsystems.length > 0) {
    ctx.save();
    ctx.font = FONT_SM;
    for (const sub of bossSubsystems) {
      if (!sub.alive || !sub.screen || !sub.screen.inFront) continue;
      const { x, y } = sub.screen;
      const col = sub.role === 'radar' ? '#5ce1ff' : '#ff9f43';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(x, y - 13); ctx.lineTo(x + 13, y); ctx.lineTo(x, y + 13); ctx.lineTo(x - 13, y);
      ctx.closePath();
      ctx.stroke();
      const pct = Math.max(0, sub.hp / sub.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(x - 20, y - 21, 40, 4);
      ctx.fillStyle = col;
      ctx.fillRect(x - 20, y - 21, 40 * pct, 4);
      ctx.fillStyle = col;
      ctx.textAlign = 'center';
      ctx.fillText(`[部位] ${sub.label}`, x, y + 23);
    }
    ctx.restore();
  }

  // 7. Dynamic Floating Combat Callouts ("連鎖殉爆!", "DOUBLE KILL!", "王牌擊殺 +350")
  if (popups && popups.length > 0) {
    ctx.save();
    ctx.textAlign = 'center';
    for (const pop of popups) {
      const alpha = Math.min(1, pop.life / Math.max(0.3, pop.maxLife * 0.5));
      ctx.globalAlpha = alpha;
      ctx.font = pop.big ? FONT_POP : FONT_MONO;
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = pop.color || '#ffe066';
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }

  // 8. Helmet-Mounted Sight (HMS) Dynamic Aiming Reticle + Cannon Heat Arc
  ctx.save();
  ctx.translate(reticleX, reticleY);
  ctx.shadowColor = P.glow;
  ctx.shadowBlur = 8;
  const retCol = player.overheated ? P.warn : P.main;
  ctx.strokeStyle = retCol;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-22, 0); ctx.lineTo(-8, 0);
  ctx.moveTo(8, 0); ctx.lineTo(22, 0);
  ctx.moveTo(0, -22); ctx.lineTo(0, -8);
  ctx.moveTo(0, 8); ctx.lineTo(0, 22);
  ctx.stroke();
  ctx.fillStyle = retCol;
  ctx.fillRect(-1.5, -1.5, 3, 3);

  if (activeWeapon === 'sidewinder') {
    ctx.strokeStyle = lockProgress >= 1 ? P.warn : P.dim;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (player.heat > 2) {
    const heatAngle = (player.heat / 100) * Math.PI * 1.4;
    ctx.strokeStyle = player.overheated ? P.warn : (player.heat > 75 ? P.amber : P.main);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 27, Math.PI * 0.8, Math.PI * 0.8 + heatAngle);
    ctx.stroke();
  }

  if (hitMarkerTimer > 0) {
    ctx.strokeStyle = '#fff099';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-14, -14); ctx.lineTo(-5, -5);
    ctx.moveTo(14, -14); ctx.lineTo(5, -5);
    ctx.moveTo(-14, 14); ctx.lineTo(-5, 5);
    ctx.moveTo(14, 14); ctx.lineTo(5, 5);
    ctx.stroke();
  }

  if (weaponToast && weaponToast.timer > 0) {
    ctx.font = FONT_MONO;
    ctx.fillStyle = P.amber;
    ctx.textAlign = 'center';
    ctx.fillText(weaponToast.text, 0, 44);
  }
  ctx.restore();

  // 9. Urgent Alerts (Incoming SAM / Terrain Pull Up / Overheat)
  let alertY = 66;
  const flash = Math.floor(time * 9) % 2 === 0;
  if (incomingWarning > 0) {
    const msg = `警告：偵測 ${incomingWarning} 枚防空飛彈鎖定來襲！按 [F / SHIFT] 施放熱誘餌！`;
    ctx.fillStyle = flash ? 'rgba(195, 28, 28, 0.86)' : 'rgba(95, 14, 18, 0.78)';
    const bw = Math.min(W - 40, 490);
    ctx.fillRect(cx - bw / 2, alertY, bw, 26);
    ctx.strokeStyle = '#ff6b61';
    ctx.strokeRect(cx - bw / 2, alertY, bw, 26);
    ctx.fillStyle = flash ? '#ffffff' : '#ffe082';
    ctx.font = FONT_MONO;
    ctx.textAlign = 'center';
    ctx.fillText(msg, cx, alertY + 17);
    alertY += 32;
  }
  if (terrainWarn) {
    ctx.fillStyle = flash ? 'rgba(210, 60, 20, 0.82)' : 'rgba(100, 25, 10, 0.65)';
    ctx.fillRect(cx - 120, alertY, 240, 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = FONT_LG;
    ctx.textAlign = 'center';
    ctx.fillText('PULL UP! 高度過低', cx, alertY + 17);
    alertY += 30;
  }
  if (player.overheated) {
    ctx.fillStyle = 'rgba(140, 30, 15, 0.78)';
    ctx.fillRect(cx - 108, cy + 44, 216, 20);
    ctx.fillStyle = '#ffd166';
    ctx.font = FONT_SM;
    ctx.textAlign = 'center';
    ctx.fillText(`${aircraft?.cannon?.shortName || 'M197'} 過熱冷卻中...`, cx, cy + 58);
  }

  // 10. Top-Left Mission Panel (higher opacity dark glass so sunlit OP-02 stays crisp!)
  const panelW = isNarrow ? Math.min(188, W * 0.49) : (isCompact ? Math.min(196, W * 0.34) : Math.min(242, W * 0.28));
  const panelH = isCompact ? 76 : 92;
  ctx.fillStyle = 'rgba(6, 15, 22, 0.72)';
  ctx.fillRect(8, 8, panelW, panelH);
  ctx.fillStyle = P.main;
  ctx.fillRect(8, 8, 3, panelH);

  ctx.textAlign = 'left';
  ctx.font = isCompact ? FONT_SM : FONT_MONO;
  ctx.fillStyle = P.amber;
  ctx.fillText(`${missionState.code} ${missionState.missionName}`, 16, 24);
  ctx.fillStyle = P.main;
  ctx.font = FONT_SM;
  ctx.fillText(missionState.phaseTitle, 16, 40);
  ctx.fillStyle = '#eef8f2';
  ctx.fillText(missionState.progressText, 16, 55);
  ctx.fillStyle = P.amber;
  ctx.fillText(isNarrow ? `分數 ${missionState.score} | HDG ${String(Math.round(headingDeg)).padStart(3, '0')}` : `分數 ${missionState.score} | ${missionState.credits}PT`, 16, 71);
  if (!isCompact) {
    if (missionState.combo > 1) {
      ctx.fillStyle = '#fff099';
      ctx.fillText(`COMBO X${missionState.combo}  |  擊破 ${missionState.kills}`, 16, 89);
    } else {
      ctx.fillStyle = P.dim;
      ctx.fillText(`擊破 ${missionState.kills}   光學: ${optics.toUpperCase()} [V]  縮放 [Z]`, 16, 89);
    }
  }

  // 11. Top-Right Armor & F-16V Airstrike Support Bar
  const trW = isNarrow ? Math.min(168, W * 0.44) : (isCompact ? Math.min(172, W * 0.32) : 214);
  const trX = W - trW - 8;
  ctx.fillStyle = 'rgba(6, 15, 22, 0.72)';
  ctx.fillRect(trX, 8, trW, 70);
  ctx.fillStyle = P.main;
  ctx.fillRect(trX + trW - 3, 8, 3, 70);

  const hpPct = Math.max(0, player.hp / player.maxHp);
  ctx.font = FONT_SM;
  ctx.fillStyle = hpPct > 0.45 ? P.main : (hpPct > 0.25 ? P.amber : P.warn);
  ctx.textAlign = 'left';
  ctx.fillText(`機體裝甲 ${Math.ceil(player.hp)}/${player.maxHp}`, trX + 8, 25);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(trX + 8, 30, trW - 18, 9);
  ctx.fillStyle = hpPct > 0.45 ? P.main : (hpPct > 0.25 ? P.amber : P.warn);
  ctx.fillRect(trX + 8, 30, (trW - 18) * hpPct, 9);

  const wmPct = Math.min(1, player.wingmanCharge / 100);
  const wmReady = wmPct >= 1;
  ctx.fillStyle = wmReady ? '#5ce1ff' : P.dim;
  ctx.fillText(wmReady ? '★ F-16V 轟炸就緒！按 [G]' : `F-16V 空襲充能 ${Math.floor(player.wingmanCharge)}%`, trX + 8, 56);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(trX + 8, 61, trW - 18, 7);
  ctx.fillStyle = wmReady ? (flash ? '#ffffff' : '#5ce1ff') : '#2d7ea3';
  ctx.fillRect(trX + 8, 61, (trW - 18) * wmPct, 7);

  // 12. Boss Health Bar
  if (boss && boss.alive) {
    const bw = Math.min(390, W * 0.5);
    const bx = cx - bw * 0.5;
    const by = alertY + 6;
    ctx.fillStyle = 'rgba(20, 8, 10, 0.76)';
    ctx.fillRect(bx - 6, by - 4, bw + 12, 34);
    ctx.strokeStyle = P.warn;
    ctx.strokeRect(bx - 6, by - 4, bw + 12, 34);
    ctx.fillStyle = '#ff9d8f';
    ctx.font = FONT_MONO;
    ctx.textAlign = 'center';
    ctx.fillText(`BOSS // ${boss.label}${boss.enraged ? ' [狂暴二階段]' : ''}`, cx, by + 10);
    ctx.fillStyle = '#2e0b0e';
    ctx.fillRect(bx, by + 16, bw, 9);
    ctx.fillStyle = boss.enraged ? '#ff7722' : P.warn;
    ctx.fillRect(bx, by + 16, bw * Math.max(0, boss.hp / boss.maxHp), 9);
  }

  // 13. 360° RWR Tactical Radar Circle (cleanly tucked under top-right armor box on mobile, zero overlaps!)
  const radR = isTouch ? (isNarrow ? 34 : 38) : (isCompact ? 42 : 56);
  const radX = W - radR - (isTouch ? 12 : 18);
  const radY = isTouch ? (88 + radR + 12) : (H - radR - 18);
  ctx.save();
  ctx.beginPath();
  ctx.arc(radX, radY, radR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(5, 18, 12, 0.68)';
  ctx.fill();
  ctx.strokeStyle = P.main;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.strokeStyle = P.dim;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(radX, radY, radR * 0.5, 0, Math.PI * 2);
  ctx.moveTo(radX - radR, radY); ctx.lineTo(radX + radR, radY);
  ctx.moveTo(radX, radY - radR); ctx.lineTo(radX, radY + radR);
  ctx.stroke();

  // Animated Radar Sweep Arm
  const rSweep = (time * 2.4) % (Math.PI * 2);
  ctx.strokeStyle = 'rgba(95, 255, 155, 0.5)';
  ctx.beginPath();
  ctx.moveTo(radX, radY);
  ctx.lineTo(radX + Math.cos(rSweep) * radR, radY + Math.sin(rSweep) * radR);
  ctx.stroke();

  const radarRange = aircraft?.radarRange || 720;
  const cosY = Math.cos(player.yaw);
  const sinY = Math.sin(player.yaw);
  const plotBlip = (wx, wz, col, sz, shape = 'dot') => {
    const dx = wx - player.pos.x;
    const dz = wz - player.pos.z;
    const rx = dx * cosY - dz * sinY;
    const rz = dx * sinY + dz * cosY;
    let bx = (rx / radarRange) * radR;
    let by = (rz / radarRange) * radR;
    const mag = Math.hypot(bx, by);
    if (mag > radR - 4) { bx = (bx / mag) * (radR - 4); by = (by / mag) * (radR - 4); }
    ctx.fillStyle = col;
    if (shape === 'tri') {
      ctx.beginPath();
      ctx.moveTo(radX + bx, radY + by - sz);
      ctx.lineTo(radX + bx - sz, radY + by + sz);
      ctx.lineTo(radX + bx + sz, radY + by + sz);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(radX + bx - sz * 0.5, radY + by - sz * 0.5, sz, sz);
    }
  };

  for (const e of enemies) {
    if (!e.alive || e.dying) continue;
    plotBlip(e.mesh.position.x, e.mesh.position.z, e.isHvt ? '#ffe047' : (e.isBoss ? P.amber : (e.domain === 'air' ? '#ff6959' : P.main)), (e.isBoss || e.isHvt) ? 6 : 4, e.domain === 'air' ? 'tri' : 'dot');
  }
  for (const p of pickups) {
    if (!p.alive) continue;
    plotBlip(p.mesh.position.x, p.mesh.position.z, '#5ce1ff', 4);
  }
  for (const wm of wingmen) {
    if (!wm.alive) continue;
    plotBlip(wm.mesh.position.x, wm.mesh.position.z, '#5ce1ff', 5, 'tri');
  }
  for (const m of missiles) {
    if (!m.alive || !m.fromEnemy) continue;
    plotBlip(m.mesh.position.x, m.mesh.position.z, flash ? '#ffffff' : '#ff2d20', 5);
  }

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(radX, radY - 5); ctx.lineTo(radX - 4, radY + 4); ctx.lineTo(radX + 4, radY + 4);
  ctx.closePath();
  ctx.fill();

  ctx.font = FONT_SM;
  ctx.fillStyle = P.main;
  ctx.textAlign = 'center';
  ctx.fillText(aircraft?.radarLabel || 'RWR 700M', radX, radY - radR - 5);
  ctx.restore();

  // 14. Radio Comms Subtitle Banner (always sits clear of RWR radar & weapon dock on both desktop & mobile!)
  if (radioMsg && radioMsg.timer > 0) {
    const rw = isTouch ? Math.min(W - (radR * 2 + 40), 420) : Math.min(W - 320, 560);
    if (rw > 140) {
      const rx = isTouch ? 10 : (cx - rw * 0.5);
      const ry = isTouch ? 92 : (H - 116);
      ctx.fillStyle = 'rgba(8, 16, 22, 0.84)';
      ctx.fillRect(rx, ry, rw, 28);
      ctx.fillStyle = P.main;
      ctx.fillRect(rx, ry, 4, 28);
      ctx.font = isCompact ? FONT_SM : FONT_MONO;
      ctx.fillStyle = '#e8fff0';
      ctx.textAlign = isTouch ? 'left' : 'center';
      ctx.fillText(radioMsg.text, isTouch ? (rx + 10) : cx, ry + 18, rw - 16);
    }
  }
}

function THREE_CLAMP(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
