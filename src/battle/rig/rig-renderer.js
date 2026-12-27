
import { STAGE } from "./choreography.js";

const D = Math.PI / 180;

export const HERO_ATLAS = {
  width: 900, height: 534,
  parts: {
    sword:        { x: 8,   y: 8,   w: 97,  h: 310 },
    forearm:      { x: 113, y: 8,   w: 98,  h: 247 },
    thigh:        { x: 219, y: 8,   w: 103, h: 246 },
    head:         { x: 330, y: 8,   w: 272, h: 241 },
    torso:        { x: 610, y: 8,   w: 170, h: 216 },
    upper_arm:    { x: 788, y: 8,   w: 104, h: 206 },
    shield:       { x: 8,   y: 326, w: 190, h: 200 },
    boot:         { x: 206, y: 326, w: 168, h: 189 },
    scarf_tail:   { x: 382, y: 326, w: 201, h: 104 },
    scarf_collar: { x: 591, y: 326, w: 156, h: 102 },
  },
};

export const SKEL_ATLAS = {
  width: 1006, height: 556,
  parts: {
    staff:     { x: 8,   y: 8,   w: 84,  h: 334 },
    sword:     { x: 100, y: 8,   w: 88,  h: 306 },
    bow:       { x: 196, y: 8,   w: 130, h: 296 },
    cape:      { x: 334, y: 8,   w: 195, h: 295 },
    torso:     { x: 537, y: 8,   w: 174, h: 267 },
    forearm:   { x: 719, y: 8,   w: 79,  h: 265 },
    shin_foot: { x: 806, y: 8,   w: 109, h: 250 },
    thigh:     { x: 923, y: 8,   w: 75,  h: 227 },
    head:      { x: 8,   y: 350, w: 162, h: 198 },
    upper_arm: { x: 178, y: 350, w: 71,  h: 197 },
    shield:    { x: 257, y: 350, w: 161, h: 185 },
  },
};

// Draw an atlas sub-part anchored at local (ax, ay) in normalized part coordinates (0..1)
// at target position (x, y), rotated by angleRad, scaled by (sx, sy)
function drawPart(ctx, img, rect, x, y, angleRad, drawW, drawH, ax, ay, flipX = false, tintDark = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, -ax * drawW, -ay * drawH, drawW, drawH);
  if (tintDark > 0) {
    // Subtle shading for far limbs using source-atop would affect whole canvas; keep clean with slight alpha shadow
    ctx.globalAlpha = tintDark;
    ctx.filter = "brightness(0.75)";
    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, -ax * drawW, -ay * drawH, drawW, drawH);
    ctx.filter = "none";
  }
  ctx.restore();
}

function drawPivot(ctx, x, y, color = "#00FFAA") {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = "#0A101A";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

// Helper: given a bone starting at (x, y) pointing DOWN at angle 0, where positive angle swings FORWARD (+X)
// returns end point (ex, ey) and canvas rotation angle
function limbEnd(x, y, angleDeg, len) {
  const r = angleDeg * D;
  return [x + Math.sin(r) * len, y + Math.cos(r) * len, -r];
}

// ============================================================
// HERO LAYERED CUTOUT RIG (facing RIGHT, +X = forward)
// ============================================================
export function drawHeroRig(ctx, heroImg, heroState, showPivots = false) {
  if (!heroImg || !heroImg.complete || heroImg.naturalWidth === 0) return;
  const P = HERO_ATLAS.parts;
  const p = heroState.pose;
  const S = 0.56; // master scale so hero matches ~240px height on 960x540 stage

  // Grounded foot calibration:
  // Compute hip height dynamically from the lowest foot so feet stay planted on GROUND when lift === 0!
  const THIGH_LEN = 58 * S;
  const SHIN_LEN = 56 * S;
  const BOOT_SOLE = 22 * S;

  // Evaluate both legs from hip (0, 0) in local coordinates to find lowest sole Y
  const evalLegY = (thighDeg, shinDeg) => {
    const [kx, ky] = limbEnd(0, 0, thighDeg, THIGH_LEN);
    const [ax, ay] = limbEnd(kx, ky, thighDeg - shinDeg, SHIN_LEN);
    return ay + BOOT_SOLE;
  };
  const lowY = Math.max(evalLegY(p.thighN, p.shinN), evalLegY(p.thighF, p.shinF));
  // Blend dynamic grounding with crouch so deep slides/crouches lower the hip naturally without sinking below ground
  const hipBaseY = Math.min(lowY, (112 - p.crouch * 0.65) * S);

  ctx.save();
  // Contact shadow on ground
  const shadowScale = Math.max(0.35, 1 - heroState.lift / 260);
  ctx.save();
  ctx.translate(heroState.x, STAGE.GROUND + 4);
  ctx.scale(shadowScale, shadowScale * 0.35);
  ctx.beginPath();
  ctx.ellipse(0, 0, 62, 24, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(8, 6, 12, 0.52)";
  ctx.fill();
  ctx.restore();

  // Character origin at (heroState.x, GROUND - lift)
  ctx.translate(heroState.x, STAGE.GROUND - heroState.lift);
  if (heroState.rot) ctx.rotate(heroState.rot);
  // Horizontal spin scaling for spinning slash
  const spinScale = Math.abs(p.spinX) < 0.14 ? (p.spinX >= 0 ? 0.14 : -0.14) : p.spinX;
  ctx.scale(spinScale, 1);

  const hipX = 0;
  const hipY = -lowY;

  const leanRad = p.torsoLean * D;
  const TORSO_H = 114 * S;
  const shX = hipX + Math.sin(leanRad) * TORSO_H;
  const shY = hipY - Math.cos(leanRad) * TORSO_H;

  // Limb segment lengths (scaled)
  const UA_LEN = 46 * S;
  const FA_LEN = 54 * S;

  // Compute joint positions
  const drawLeg = (hipOffX, thighDeg, shinDeg, isFar) => {
    const hx = hipX + hipOffX;
    const hy = hipY + 4 * S;
    const [kx, ky, thighRot] = limbEnd(hx, hy, thighDeg, THIGH_LEN);
    const shinAbsDeg = thighDeg - shinDeg;
    const [ax, ay, shinRot] = limbEnd(kx, ky, shinAbsDeg, SHIN_LEN);

    const thighW = P.thigh.w * 0.42 * S;
    const thighH = P.thigh.h * 0.38 * S;
    const bootW = P.boot.w * 0.46 * S;
    const bootH = P.boot.h * 0.46 * S;

    ctx.save();
    if (isFar) ctx.filter = "brightness(0.84)";
    // Thigh overlaps both hip (ay=0.14) and knee (extends past kx,ky)
    drawPart(ctx, heroImg, P.thigh, hx, hy, thighRot, thighW, thighH, 0.5, 0.14);
    // Boot anchored at knee/top-cuff (ax=0.38, ay=0.16) so cuff overlaps thigh knee cap cleanly!
    const bootRot = shinRot * 0.55;
    drawPart(ctx, heroImg, P.boot, kx, ky - 2 * S, bootRot, bootW, bootH, 0.36, 0.18);
    ctx.filter = "none";
    ctx.restore();

    if (showPivots) {
      drawPivot(ctx, hx, hy, "#55FF99");
      drawPivot(ctx, kx, ky, "#FFD166");
      drawPivot(ctx, ax, ay, "#FF6B6B");
    }
  };

  // --- LAYER 1: FRONT/FAR ARM + WOODEN SWORD (matches Original Ref Hero: sword in front hand!) ---
  {
    const fShX = shX + 18 * S;
    const fShY = shY + 18 * S;
    const [elX, elY, uaRot] = limbEnd(fShX, fShY, p.swordUA, UA_LEN);
    const faDeg = p.swordUA + p.swordFA;
    const [hdX, hdY, faRot] = limbEnd(elX, elY, faDeg, FA_LEN);

    const swordRot = faRot + Math.PI - p.weapon * D;
    drawPart(ctx, heroImg, P.sword, hdX + 2 * S, hdY, swordRot, P.sword.w * 0.64 * S, P.sword.h * 0.64 * S, 0.50, 0.84);
    drawPart(ctx, heroImg, P.upper_arm, fShX, fShY, uaRot, P.upper_arm.w * 0.44 * S, P.upper_arm.h * 0.36 * S, 0.5, 0.16);
    drawPart(ctx, heroImg, P.forearm, elX, elY, faRot, P.forearm.w * 0.42 * S, P.forearm.h * 0.36 * S, 0.5, 0.12);

    if (showPivots) {
      drawPivot(ctx, fShX, fShY, "#FF9F45");
      drawPivot(ctx, elX, elY, "#FFD166");
      drawPivot(ctx, hdX, hdY, "#FF6B6B");
    }
  }

  // --- LAYER 2: FAR LEG (front stride leg) ---
  drawLeg(14 * S, p.thighF, p.shinF, true);

  // --- LAYER 3: FLOWING RED SCARF TAIL ---
  {
    const tailRot = (-10 + Math.sin(p.scarfWave * 1.4) * 14 - p.torsoLean * 0.35) * D;
    drawPart(ctx, heroImg, P.scarf_tail, shX - 18 * S, shY + 6 * S, tailRot, P.scarf_tail.w * 0.58 * S, P.scarf_tail.h * 0.58 * S, 0.88, 0.42);
  }

  // --- LAYER 4: NEAR LEG (back stride leg) ---
  drawLeg(-14 * S, p.thighN, p.shinN, false);

  // --- LAYER 5: TORSO (overlaps hips cleanly, slightly raised so dark navy thighs read clearly!) ---
  drawPart(ctx, heroImg, P.torso, hipX, hipY + 8 * S, leanRad, P.torso.w * 0.70 * S, P.torso.h * 0.68 * S, 0.52, 0.88);

  // --- LAYER 6: HEAD ---
  {
    const headX = shX + Math.sin(leanRad) * 10 * S;
    const headY = shY - Math.cos(leanRad) * 10 * S;
    const headRot = (p.torsoLean * 0.45 + p.headTilt) * D;
    drawPart(ctx, heroImg, P.head, headX + 6 * S, headY + 14 * S, headRot, P.head.w * 0.74 * S, P.head.h * 0.74 * S, 0.56, 0.86);
    if (showPivots) drawPivot(ctx, headX, headY, "#60F5FF");
  }

  // --- LAYER 7: RED SCARF COLLAR ---
  drawPart(ctx, heroImg, P.scarf_collar, shX + 4 * S, shY + 12 * S, leanRad * 0.6, P.scarf_collar.w * 0.60 * S, P.scarf_collar.h * 0.56 * S, 0.50, 0.50);

  // --- LAYER 8: NEAR ARM + WOODEN BUCKLER SHIELD (matches Original Ref Hero & swings forward for Parry/Absorb!) ---
  {
    const nShX = shX - 18 * S;
    const nShY = shY + 16 * S;
    const [elX, elY, uaRot] = limbEnd(nShX, nShY, p.shieldUA, UA_LEN);
    const faDeg = p.shieldUA + p.shieldFA;
    const [hdX, hdY, faRot] = limbEnd(elX, elY, faDeg, FA_LEN);

    drawPart(ctx, heroImg, P.upper_arm, nShX, nShY, uaRot, P.upper_arm.w * 0.48 * S, P.upper_arm.h * 0.36 * S, 0.5, 0.16);
    drawPart(ctx, heroImg, P.forearm, elX, elY, faRot, P.forearm.w * 0.42 * S, P.forearm.h * 0.36 * S, 0.5, 0.12);

    if (p.shieldScale > 0.05) {
      const sX = hdX + p.shieldX * S;
      const sY = hdY + p.shieldY * S;
      const shW = P.shield.w * 0.62 * S * p.shieldScale;
      const shH = P.shield.h * 0.62 * S * p.shieldScale;
      if (heroState.shieldGlow > 0.05) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(sX, sY, shW * 0.68, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(96, 245, 255, ${heroState.shieldGlow * 0.42})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 232, 130, ${heroState.shieldGlow * 0.9})`;
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.restore();
      }
      drawPart(ctx, heroImg, P.shield, sX, sY, faRot * 0.2, shW, shH, 0.5, 0.5);
    }
  }

  // Hit flash overlay
  if (heroState.flash > 0.05) {
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(255, 110, 70, ${heroState.flash * 0.45})`;
    ctx.beginPath();
    ctx.ellipse(0, -110 * S, 65 * S, 115 * S, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// ============================================================
// EMBER SKELETON KNIGHT LAYERED CUTOUT RIG (facing LEFT, -X = forward!)
// ============================================================
export function drawSkeletonRig(ctx, skelImg, enemyState, showPivots = false) {
  if (!skelImg || !skelImg.complete || skelImg.naturalWidth === 0 || enemyState.alpha <= 0.02) return;
  const P = SKEL_ATLAS.parts;
  const p = enemyState.pose;
  const S = 0.62; // taller, imposing dark-fantasy knight (~285px height)

  const THIGH_LEN = 66 * S;
  const SHIN_LEN = 74 * S;
  const FOOT_SOLE = 14 * S;

  // Note: Skeleton faces LEFT (-X is forward). We mirror X using ctx.scale(-1, 1) ONLY?
  // NO! Our skeleton sprites ALREADY face LEFT natively!
  // So in local space where -X is forward: forward limb swing (+deg) moves toward -X!
  const limbEndLeft = (x, y, angleDeg, len) => {
    const r = angleDeg * D;
    return [x - Math.sin(r) * len, y + Math.cos(r) * len, r];
  };

  const evalLegY = (thighDeg, shinDeg) => {
    const [kx, ky] = limbEndLeft(0, 0, thighDeg, THIGH_LEN);
    const [ax, ay] = limbEndLeft(kx, ky, thighDeg - shinDeg, SHIN_LEN);
    return ay + FOOT_SOLE;
  };
  const lowY = Math.max(evalLegY(p.thighN, p.shinN), evalLegY(p.thighF, p.shinF));

  ctx.save();
  ctx.globalAlpha = enemyState.alpha;

  // Contact shadow
  const shadowScale = Math.max(0.35, 1 - enemyState.lift / 260);
  ctx.save();
  ctx.translate(enemyState.x, STAGE.GROUND + 4);
  ctx.scale(shadowScale, shadowScale * 0.35);
  ctx.beginPath();
  ctx.ellipse(0, 0, 74, 26, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(8, 5, 10, 0.56)";
  ctx.fill();
  ctx.restore();

  ctx.translate(enemyState.x, STAGE.GROUND - enemyState.lift);
  if (enemyState.rot) ctx.rotate(enemyState.rot);

  const hipX = 0;
  const hipY = -lowY;

  const leanRad = -p.torsoLean * D; // positive lean = forward toward LEFT (-X)
  const TORSO_H = 128 * S;
  const shX = hipX + Math.sin(leanRad) * TORSO_H;
  const shY = hipY - Math.cos(leanRad) * TORSO_H;

  const UA_LEN = 62 * S;
  const FA_LEN = 68 * S;

  // --- LAYER 1: TATTERED EMBER CAPE (behind everything, pivots at shoulders) ---
  {
    const capeRot = (8 + Math.sin(p.capeWave * 1.3) * 8 + p.torsoLean * 0.3) * D;
    drawPart(
      ctx, skelImg, P.cape,
      shX + 18 * S, shY + 6 * S,
      capeRot,
      P.cape.w * 0.98 * S, P.cape.h * 0.96 * S,
      0.42, 0.12
    );
  }

  // Helper for skeleton bone legs
  const drawSkelLeg = (hipOffX, thighDeg, shinDeg, isFar) => {
    const hx = hipX + hipOffX;
    const hy = hipY + 4 * S;
    const [kx, ky, thighRot] = limbEndLeft(hx, hy, thighDeg, THIGH_LEN);
    const shinAbsDeg = thighDeg - shinDeg;
    const [ax, ay, shinRot] = limbEndLeft(kx, ky, shinAbsDeg, SHIN_LEN);

    ctx.save();
    if (isFar) ctx.filter = "brightness(0.78)";
    drawPart(ctx, skelImg, P.thigh, hx, hy, thighRot, P.thigh.w * 0.44 * S, P.thigh.h * 0.36 * S, 0.5, 0.10);
    drawPart(ctx, skelImg, P.shin_foot, kx, ky - 4 * S, shinRot, P.shin_foot.w * 0.46 * S, P.shin_foot.h * 0.38 * S, 0.68, 0.10);
    ctx.filter = "none";
    ctx.restore();

    if (showPivots) {
      drawPivot(ctx, hx, hy, "#55FF99");
      drawPivot(ctx, kx, ky, "#FFD166");
      drawPivot(ctx, ax, ay, "#FF6B6B");
    }
  };

  // --- LAYER 2: FAR LEG ---
  drawSkelLeg(-16 * S, p.thighF, p.shinF, true);

  // --- LAYER 3: FRONT ARM (-X side) + ACTIVE WEAPON (Sword / Bow / Magic Staff) ---
  {
    const fShX = shX - 20 * S;
    const fShY = shY + 18 * S;
    const [elX, elY, uaRot] = limbEndLeft(fShX, fShY, p.swordUA, UA_LEN);
    const faDeg = p.swordUA + p.swordFA;
    const [hdX, hdY, faRot] = limbEndLeft(elX, elY, faDeg, FA_LEN);

    drawPart(ctx, skelImg, P.upper_arm, fShX, fShY, uaRot, P.upper_arm.w * 0.44 * S, P.upper_arm.h * 0.38 * S, 0.5, 0.10);
    drawPart(ctx, skelImg, P.forearm, elX, elY, faRot, P.forearm.w * 0.44 * S, P.forearm.h * 0.36 * S, 0.5, 0.08);

    if (enemyState.weapon === "sword") {
      const swRot = faRot + Math.PI + p.weapon * D;
      drawPart(ctx, skelImg, P.sword, hdX, hdY, swRot, P.sword.w * 0.74 * S, P.sword.h * 0.74 * S, 0.50, 0.84);
    } else if (enemyState.weapon === "bow") {
      drawPart(ctx, skelImg, P.bow, hdX - 10 * S, hdY, -6 * D, P.bow.w * 0.76 * S, P.bow.h * 0.76 * S, 0.32, 0.50, true);
    } else if (enemyState.weapon === "staff") {
      const stRot = faRot + Math.PI + p.weapon * D;
      if (enemyState.staffGlow > 0.05) {
        const orbDist = 175 * S;
        const ox = hdX + Math.sin(stRot) * orbDist;
        const oy = hdY - Math.cos(stRot) * orbDist;
        ctx.save();
        const grad = ctx.createRadialGradient(ox, oy, 4, ox, oy, 48 * enemyState.staffGlow);
        grad.addColorStop(0, "rgba(255, 240, 160, 0.95)");
        grad.addColorStop(0.4, "rgba(255, 115, 25, 0.65)");
        grad.addColorStop(1, "rgba(255, 60, 0, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ox, oy, 48 * enemyState.staffGlow, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      drawPart(ctx, skelImg, P.staff, hdX, hdY, stRot, P.staff.w * 0.74 * S, P.staff.h * 0.74 * S, 0.50, 0.62);
    }

    if (showPivots) {
      drawPivot(ctx, fShX, fShY, "#FF9F45");
      drawPivot(ctx, elX, elY, "#FFD166");
      drawPivot(ctx, hdX, hdY, "#FF6B6B");
    }
  }

  // --- LAYER 4: NEAR LEG ---
  drawSkelLeg(18 * S, p.thighN, p.shinN, false);

  // --- LAYER 5: RIBCAGE + PELVIS TORSO ---
  drawPart(ctx, skelImg, P.torso, hipX, hipY + 18 * S, leanRad, P.torso.w * 0.68 * S, P.torso.h * 0.66 * S, 0.48, 0.88);

  // --- LAYER 6: HELMETED SKULL HEAD ---
  {
    const headX = shX + Math.sin(leanRad) * 18 * S;
    const headY = shY - Math.cos(leanRad) * 18 * S;
    const headRot = (-p.torsoLean * 0.45 - p.headTilt) * D;
    drawPart(ctx, skelImg, P.head, headX - 6 * S, headY + 12 * S, headRot, P.head.w * 0.72 * S, P.head.h * 0.72 * S, 0.52, 0.82);
    if (showPivots) drawPivot(ctx, headX, headY, "#60F5FF");
  }

  // --- LAYER 7: NEAR ARM (+X side) + CRACKED IRON SHIELD ---
  {
    const nShX = shX + 20 * S;
    const nShY = shY + 18 * S;
    const [elX, elY, uaRot] = limbEndLeft(nShX, nShY, p.shieldUA, UA_LEN);
    const faDeg = p.shieldUA + p.shieldFA;
    const [hdX, hdY, faRot] = limbEndLeft(elX, elY, faDeg, FA_LEN);

    drawPart(ctx, skelImg, P.upper_arm, nShX, nShY, uaRot, P.upper_arm.w * 0.42 * S, P.upper_arm.h * 0.38 * S, 0.5, 0.10);
    drawPart(ctx, skelImg, P.forearm, elX, elY, faRot, P.forearm.w * 0.42 * S, P.forearm.h * 0.35 * S, 0.5, 0.08);

    if (enemyState.weapon === "sword" && p.shieldScale > 0.05) {
      drawPart(ctx, skelImg, P.shield, hdX + p.shieldX * S, hdY + p.shieldY * S, faRot * 0.25, P.shield.w * 0.62 * S * p.shieldScale, P.shield.h * 0.62 * S * p.shieldScale, 0.5, 0.5);
    }
  }

  // Hit flash overlay
  if (enemyState.flash > 0.05) {
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(255, 240, 200, ${enemyState.flash * 0.55})`;
    ctx.beginPath();
    ctx.ellipse(0, -135 * S, 78 * S, 138 * S, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// ============================================================
// ATMOSPHERIC DUNGEON ARENA + VFX + HUD RENDERER
// ============================================================
export function renderBattleFrame(ctx, state, heroImg, skelImg, showPivots = false) {
  const { W, H, GROUND } = STAGE;
  ctx.save();

  // Camera shake
  if (state.camera.shake > 0.2) {
    const sx = Math.sin(state.t * 85) * state.camera.shake;
    const sy = Math.cos(state.t * 97) * state.camera.shake * 0.65;
    ctx.translate(sx, sy);
  }

  // 1) Twilight Dungeon Sky Gradient
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
  sky.addColorStop(0, "#141A2C");
  sky.addColorStop(0.55, "#232B42");
  sky.addColorStop(1, "#3E323C");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, GROUND);

  // Full moon + halo
  const mx = 770 - (state.camera.scroll * 0.05);
  const moonHalo = ctx.createRadialGradient(mx, 96, 20, mx, 96, 135);
  moonHalo.addColorStop(0, "rgba(248, 232, 185, 0.34)");
  moonHalo.addColorStop(1, "rgba(248, 232, 185, 0)");
  ctx.fillStyle = moonHalo;
  ctx.beginPath();
  ctx.arc(mx, 96, 135, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#F5E5BC";
  ctx.beginPath();
  ctx.arc(mx, 96, 36, 0, Math.PI * 2);
  ctx.fill();

  // Distant arched dungeon ruins (parallax 0.25x)
  ctx.fillStyle = "#1B2235";
  const rOff = (state.camera.scroll * 0.25) % 240;
  for (let i = -1; i < 6; i++) {
    const x = i * 240 - rOff;
    ctx.fillRect(x + 24, 180, 44, GROUND - 180);
    ctx.fillRect(x + 150, 210, 38, GROUND - 210);
    // Arch bridge
    ctx.beginPath();
    ctx.arc(x + 109, 250, 42, Math.PI, 0, false);
    ctx.lineTo(x + 151, 215);
    ctx.lineTo(x + 67, 215);
    ctx.closePath();
    ctx.fill();
  }

  // Midground wall & flickering wall torches (parallax 0.5x)
  ctx.fillStyle = "#2A2434";
  ctx.fillRect(0, 326, W, GROUND - 326);
  const tOff = (state.camera.scroll * 0.5) % 320;
  for (let i = -1; i < 5; i++) {
    const tx = i * 320 + 130 - tOff;
    const flick = 0.88 + Math.sin(state.t * 14 + i * 2.1) * 0.12;
    const tg = ctx.createRadialGradient(tx, 305, 4, tx, 305, 78 * flick);
    tg.addColorStop(0, "rgba(255, 195, 95, 0.55)");
    tg.addColorStop(0.5, "rgba(255, 105, 35, 0.20)");
    tg.addColorStop(1, "rgba(255, 70, 0, 0)");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(tx, 305, 78 * flick, 0, Math.PI * 2);
    ctx.fill();
    // Torch bracket + flame
    ctx.fillStyle = "#4A3A32";
    ctx.fillRect(tx - 4, 308, 8, 28);
    ctx.fillStyle = "#FF9E2C";
    ctx.beginPath();
    ctx.ellipse(tx, 302, 7 * flick, 13 * flick, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FFF1A8";
    ctx.beginPath();
    ctx.ellipse(tx, 305, 3.5 * flick, 6 * flick, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stone courtyard ground
  const gr = ctx.createLinearGradient(0, GROUND, 0, H);
  gr.addColorStop(0, "#594A40");
  gr.addColorStop(0.18, "#473A33");
  gr.addColorStop(1, "#2A211E");
  ctx.fillStyle = gr;
  ctx.fillRect(0, GROUND, W, H - GROUND);
  ctx.fillStyle = "#7D6A5B";
  ctx.fillRect(0, GROUND, W, 5);

  // Scrolling flagstones
  ctx.strokeStyle = "rgba(22, 16, 14, 0.48)";
  ctx.lineWidth = 2.5;
  const fOff = state.camera.scroll % 96;
  for (let x = -96; x < W + 96; x += 96) {
    const xx = x - fOff;
    ctx.beginPath();
    ctx.moveTo(xx, GROUND + 26);
    ctx.lineTo(xx + 52, GROUND + 26);
    ctx.moveTo(xx + 44, GROUND + 58);
    ctx.lineTo(xx + 92, GROUND + 58);
    ctx.stroke();
  }

  // Subtle drifting ember motes
  for (let i = 0; i < 14; i++) {
    const ex = ((i * 79 + state.t * (18 + (i % 4) * 7)) % (W + 40)) - 20;
    const ey = GROUND - 15 - ((i * 37 + state.t * (22 + (i % 3) * 9)) % 260);
    ctx.fillStyle = i % 2 === 0 ? "rgba(255, 160, 60, 0.45)" : "rgba(255, 220, 130, 0.35)";
    ctx.beginPath();
    ctx.arc(ex, ey, 1.8 + (i % 2), 0, Math.PI * 2);
    ctx.fill();
  }

  // 2) Dust puffs (behind characters)
  for (const d of state.dust) {
    const a = Math.max(0, 1 - d.age);
    ctx.fillStyle = `rgba(215, 198, 175, ${a * 0.48})`;
    ctx.beginPath();
    ctx.arc(d.x, d.y - d.age * 16, d.size * (0.6 + d.age * 0.8), 0, Math.PI * 2);
    ctx.fill();
  }

  // 3) Characters (Skeleton first, Hero in front)
  drawSkeletonRig(ctx, skelImg, state.enemy, showPivots);
  drawHeroRig(ctx, heroImg, state.hero, showPivots);

  // 4) Projectiles (Ember Arrow & Ember Magic Fireball)
  for (const pr of state.projectiles) {
    ctx.save();
    ctx.translate(pr.x, pr.y);
    if (pr.kind === "arrow") {
      // Flaming trail
      const tr = ctx.createLinearGradient(0, 0, 88, 0);
      tr.addColorStop(0, "rgba(255, 185, 65, 0.9)");
      tr.addColorStop(1, "rgba(255, 75, 15, 0)");
      ctx.fillStyle = tr;
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(85, -8);
      ctx.lineTo(85, 8);
      ctx.closePath();
      ctx.fill();
      // Shaft + arrowhead + fletching
      ctx.strokeStyle = "#3E2618";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-28, 0);
      ctx.lineTo(28, 0);
      ctx.stroke();
      ctx.fillStyle = "#FFCF6B";
      ctx.beginPath();
      ctx.moveTo(-36, 0);
      ctx.lineTo(-18, -7);
      ctx.lineTo(-22, 0);
      ctx.lineTo(-18, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#FF5A1F";
      ctx.beginPath();
      ctx.moveTo(20, 0); ctx.lineTo(32, -8); ctx.lineTo(28, 0); ctx.lineTo(32, 8); ctx.closePath();
      ctx.fill();
    } else if (pr.kind === "fireball") {
      // Outer ember trail
      const tg = ctx.createLinearGradient(-15, 0, 95, 0);
      tg.addColorStop(0, "rgba(255, 145, 35, 0.85)");
      tg.addColorStop(1, "rgba(255, 50, 0, 0)");
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.ellipse(24, 0, 58, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      // Core orb
      const og = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
      og.addColorStop(0, "#FFF9C4");
      og.addColorStop(0.4, "#FF9A1F");
      og.addColorStop(0.8, "#E03C00");
      og.addColorStop(1, "rgba(224, 60, 0, 0)");
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 5) Slash Arcs
  for (const arc of state.arcs) {
    const a = Math.max(0, 1 - arc.age);
    if (a <= 0.02) continue;
    ctx.save();
    ctx.translate(arc.x, arc.y);
    ctx.globalAlpha = a;
    if (arc.kind === "ember_down" || arc.kind === "ember_high") {
      ctx.strokeStyle = "#FF6A1A";
      ctx.lineWidth = 18 * a;
      ctx.lineCap = "round";
      ctx.beginPath();
      if (arc.kind === "ember_down") ctx.arc(20, 0, 88, Math.PI * 0.65, Math.PI * 1.42);
      else ctx.arc(20, 16, 102, Math.PI * 0.85, Math.PI * 1.38);
      ctx.stroke();
      ctx.strokeStyle = "#FFE596";
      ctx.lineWidth = 6 * a;
      ctx.stroke();
    } else if (arc.kind === "stab") {
      const grad = ctx.createLinearGradient(-70, 0, 55, 0);
      grad.addColorStop(0, "rgba(124, 235, 255, 0)");
      grad.addColorStop(1, "rgba(220, 252, 255, 0.95)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-70, -10); ctx.lineTo(58, 0); ctx.lineTo(-70, 10); ctx.closePath();
      ctx.fill();
    } else if (arc.kind === "spin") {
      ctx.scale(1.35, 0.52);
      ctx.strokeStyle = "#6CF2FF";
      ctx.lineWidth = 22 * a;
      ctx.beginPath();
      ctx.arc(0, 0, 86, -0.4, Math.PI * 1.65);
      ctx.stroke();
      ctx.strokeStyle = "#FFF5B8";
      ctx.lineWidth = 7 * a;
      ctx.stroke();
    } else {
      const isHeavy = arc.kind === "heavy_down" || arc.kind === "smash";
      ctx.strokeStyle = isHeavy ? "#FFD45A" : "#7CEBFF";
      ctx.lineWidth = (isHeavy ? 24 : 15) * a;
      ctx.lineCap = "round";
      ctx.beginPath();
      if (arc.kind === "upward") ctx.arc(-20, 10, 88, -Math.PI * 0.45, Math.PI * 0.25);
      else ctx.arc(-24, -4, isHeavy ? 105 : 88, -Math.PI * 0.45, Math.PI * 0.42);
      ctx.stroke();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = (isHeavy ? 8 : 5) * a;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6) Shield Absorb Ward Ripples
  for (const ab of state.absorbs) {
    const a = Math.max(0, 1 - ab.age);
    ctx.save();
    ctx.translate(ab.x, ab.y);
    ctx.strokeStyle = `rgba(96, 245, 255, ${a * 0.92})`;
    ctx.lineWidth = 5 * a + 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 26 + ab.age * 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 232, 130, ${a * 0.7})`;
    ctx.lineWidth = 3 * a;
    ctx.beginPath();
    ctx.arc(0, 0, 14 + ab.age * 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 7) Impact Sparks
  for (const sp of state.sparks) {
    const a = Math.max(0, 1 - sp.age);
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.strokeStyle = sp.color;
    ctx.lineWidth = 3.5 * a;
    ctx.lineCap = "round";
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.3;
      const r0 = 8 + sp.age * 16;
      const r1 = 22 + sp.age * 52;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
      ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 8) Ground Shockwave
  for (const sh of state.shocks) {
    const a = Math.max(0, 1 - sh.age);
    ctx.save();
    ctx.translate(sh.x, sh.y);
    ctx.scale(1, 0.3);
    ctx.strokeStyle = `rgba(255, 224, 118, ${a * 0.92})`;
    ctx.lineWidth = 10 * a;
    ctx.beginPath();
    ctx.arc(0, 0, 28 + sh.age * 150, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 9) Floating Combat Callouts ("PARRY!", "DODGE!", "ABSORB!", "SMASH!!")
  for (const c of state.callouts) {
    const a = Math.max(0, 1 - Math.max(0, c.age - 0.35) / 0.65);
    const pop = c.age < 0.15 ? 0.75 + (c.age / 0.15) * 0.38 : 1.0;
    ctx.save();
    ctx.translate(c.x, c.y - c.age * 24);
    ctx.scale(pop, pop);
    ctx.globalAlpha = a;
    ctx.font = "900 24px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(14, 18, 30, 0.92)";
    ctx.strokeText(c.text, 0, 0);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, 0, 0);
    ctx.restore();
  }

  // Screen flash
  if (state.camera.flash > 0.02) {
    ctx.fillStyle = `rgba(255, 248, 220, ${state.camera.flash})`;
    ctx.fillRect(0, 0, W, H);
  }

  ctx.restore();

  // 10) Clean HUD (HP Bars + Style Note + Bottom Caption)
  drawHud(ctx, state);
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawHud(ctx, state) {
  const { W, H } = STAGE;
  // Hero HP bar (top-left)
  drawBar(ctx, 22, 18, 260, 22, state.hero.hp / state.hero.maxHp, "#28C76F", "Hero");
  // Enemy HP bar (top-right)
  drawBar(ctx, W - 282, 18, 260, 22, state.enemy.hp / state.enemy.maxHp, "#EA5455", "Ember Skeleton Knight");

  // Center style pill (e.g. Monster Style: Sword / Bow / Magic)
  if (state.styleNote) {
    ctx.save();
    ctx.font = "700 13px system-ui, -apple-system, sans-serif";
    const tw = ctx.measureText(state.styleNote).width + 26;
    drawRoundedRect(ctx, (W - tw) / 2, 18, tw, 28, 14);
    ctx.fillStyle = "rgba(16, 20, 32, 0.80)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 210, 120, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#FBE3A5";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.styleNote, W / 2, 32);
    ctx.restore();
  }

  // Bottom caption bar
  if (state.caption) {
    ctx.save();
    drawRoundedRect(ctx, 84, H - 46, W - 168, 34, 10);
    ctx.fillStyle = "rgba(16, 20, 32, 0.82)";
    ctx.fill();
    ctx.fillStyle = "#F4EFE6";
    ctx.font = "600 15px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.caption, W / 2, H - 29);
    ctx.restore();
  }
}

function drawBar(ctx, x, y, w, h, pct, color, label) {
  ctx.save();
  ctx.font = "700 13px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "#F3EFE6";
  ctx.fillText(label, x + 2, y - 4);
  drawRoundedRect(ctx, x, y + 4, w, h, 8);
  ctx.fillStyle = "rgba(16, 20, 32, 0.85)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const fillW = Math.max(0, (w - 6) * Math.max(0, Math.min(1, pct)));
  if (fillW > 2) {
    drawRoundedRect(ctx, x + 3, y + 7, fillW, h - 6, 5);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();
}
