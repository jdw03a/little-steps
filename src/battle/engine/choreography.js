// Unified Choreography: Fixed Preview Fights (Fixes a-e), Gear Showcase, and Deterministic Fight Generator
import SKINS from "./data/skins.json";
import MOVE_POOLS from "./data/movePools.json";
import { isEnhancedPath } from "./enhanced.js";
import { generateEnhancedSkeletonFight, TROLL_BOULDER_DEMO_DURATION, evalTrollBoulderDemo } from "./enhancedChoreography.js";
export { TROLL_BOULDER_DEMO_DURATION, evalTrollBoulderDemo };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 2);
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

function lerpPose(a, b, t) {
  const u = clamp(t, 0, 1);
  const out = {};
  for (const k of Object.keys(a)) {
    out[k] = typeof a[k] === "number" && typeof b[k] === "number" ? lerp(a[k], b[k], u) : (u < 0.5 ? a[k] : b[k]);
  }
  return out;
}

// Seeded PRNG (deterministic replay from unitId)
function hashString(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || "unit-1");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// =========================================================================
// SHARED POSES (strictly NO spinX anywhere — sword always right hand!)
// =========================================================================
export const HERO_POSES = {
  idle:          { crouch: 6,  torsoLean: 6,   headTilt: 0,   thighF: 18,  shinF: 20, thighN: -16, shinN: 14, swordUA: 34,  swordFA: 36,  weapon: 18,  shieldUA: 20,  shieldFA: 30, shieldX: 14, shieldY: -6,  shieldScale: 1.0,  scarfWave: 0.7 },
  runA:          { crouch: 14, torsoLean: 20,  headTilt: -4,  thighF: 44,  shinF: 36, thighN: -34, shinN: 54, swordUA: -26, swordFA: 24,  weapon: 10,  shieldUA: 40,  shieldFA: 42, shieldX: 18, shieldY: -4,  shieldScale: 1.0,  scarfWave: 1.8 },
  runB:          { crouch: 12, torsoLean: 18,  headTilt: -2,  thighF: -32, shinF: 52, thighN: 42,  shinN: 32, swordUA: 24,  swordFA: 30,  weapon: 14,  shieldUA: -14, shieldFA: 34, shieldX: 14, shieldY: -2,  shieldScale: 1.0,  scarfWave: 1.8 },
  parry:         { crouch: 18, torsoLean: -4,  headTilt: -6,  thighF: 28,  shinF: 30, thighN: -24, shinN: 26, swordUA: 12,  swordFA: 28,  weapon: 14,  shieldUA: 78,  shieldFA: 24, shieldX: 28, shieldY: -18, shieldScale: 1.12, scarfWave: 1.4 },
  slashHighWind: { crouch: 14, torsoLean: -10, headTilt: -8,  thighF: 26,  shinF: 24, thighN: -24, shinN: 22, swordUA: 144, swordFA: 24,  weapon: 20,  shieldUA: 10,  shieldFA: 34, shieldX: 10, shieldY: -4,  shieldScale: 0.96, scarfWave: 1.9 },
  slashDownHit:  { crouch: 22, torsoLean: 26,  headTilt: 4,   thighF: 38,  shinF: 36, thighN: -30, shinN: 20, swordUA: 26,  swordFA: 16,  weapon: 40,  shieldUA: -22, shieldFA: 26, shieldX: 6,  shieldY: 2,   shieldScale: 0.94, scarfWave: 2.4 },
  stabWind:      { crouch: 16, torsoLean: 14,  headTilt: -2,  thighF: 30,  shinF: 28, thighN: -26, shinN: 22, swordUA: -34, swordFA: 88,  weapon: 18,  shieldUA: 48,  shieldFA: 30, shieldX: 20, shieldY: -10, shieldScale: 1.02, scarfWave: 1.7 },
  stabHit:       { crouch: 20, torsoLean: 28,  headTilt: 2,   thighF: 44,  shinF: 38, thighN: -36, shinN: 18, swordUA: 74,  swordFA: 8,   weapon: 12,  shieldUA: -12, shieldFA: 30, shieldX: 10, shieldY: -4,  shieldScale: 0.96, scarfWave: 2.5 },
  jumpApex:      { crouch: 34, torsoLean: 18,  headTilt: -10, thighF: 52,  shinF: 70, thighN: -24, shinN: 68, swordUA: 152, swordFA: 18,  weapon: 20,  shieldUA: 38,  shieldFA: 32, shieldX: 16, shieldY: -10, shieldScale: 0.96, scarfWave: 2.5 },
  recoil:        { crouch: 20, torsoLean: -20, headTilt: -14, thighF: 18,  shinF: 24, thighN: -24, shinN: 34, swordUA: -20, swordFA: 36,  weapon: 10,  shieldUA: 56,  shieldFA: 36, shieldX: 22, shieldY: -14, shieldScale: 1.02, scarfWave: 2.2 },
  victory:       { crouch: 0,  torsoLean: -4,  headTilt: -10, thighF: 14,  shinF: 14, thighN: -14, shinN: 12, swordUA: 156, swordFA: 12,  weapon: 8,   shieldUA: 18,  shieldFA: 32, shieldX: 14, shieldY: -6,  shieldScale: 1.0,  scarfWave: 1.4 },
  bowAim:        { crouch: 10, torsoLean: 4,   headTilt: -2,  thighF: 24,  shinF: 22, thighN: -22, shinN: 18, swordUA: 82,  swordFA: 8,   weapon: 0,   shieldUA: 48,  shieldFA: 56, shieldX: 10, shieldY: -6,  shieldScale: 0.9,  scarfWave: 1.2 },
  bowRelease:    { crouch: 12, torsoLean: -4,  headTilt: -4,  thighF: 26,  shinF: 24, thighN: -24, shinN: 20, swordUA: 86,  swordFA: 4,   weapon: 0,   shieldUA: -14, shieldFA: 24, shieldX: 8,  shieldY: -4,  shieldScale: 0.9,  scarfWave: 1.9 },
  staffCastWind: { crouch: 12, torsoLean: -8,  headTilt: -8,  thighF: 22,  shinF: 22, thighN: -20, shinN: 18, swordUA: 128, swordFA: 18,  weapon: 10,  shieldUA: 42,  shieldFA: 34, shieldX: 12, shieldY: -8,  shieldScale: 0.9,  scarfWave: 2.0 },
  staffCastHit:  { crouch: 16, torsoLean: 18,  headTilt: 2,   thighF: 32,  shinF: 28, thighN: -28, shinN: 20, swordUA: 78,  swordFA: 10,  weapon: 12,  shieldUA: -16, shieldFA: 26, shieldX: 8,  shieldY: -4,  shieldScale: 0.9,  scarfWave: 2.6 },
};

function runCycle(t, freq = 14) {
  return lerpPose(HERO_POSES.runA, HERO_POSES.runB, Math.sin(t * freq) * 0.5 + 0.5);
}

export const SKEL_POSES = {
  idle:      { crouch: 8,  torsoLean: 8,   headTilt: 0,   thighF: 18, shinF: 22, thighN: -16, shinN: 18, swordUA: 28,  swordFA: 32, weapon: 18, shieldUA: 20, shieldFA: 30, capeWave: 0.8 },
  runA:      { crouch: 14, torsoLean: 18,  headTilt: -4,  thighF: 40, shinF: 36, thighN: -32, shinN: 48, swordUA: -22, swordFA: 28, weapon: 12, shieldUA: 36, shieldFA: 38, capeWave: 1.8 },
  runB:      { crouch: 12, torsoLean: 16,  headTilt: -2,  thighF: -28,shinF: 48, thighN: 38,  shinN: 30, swordUA: 24,  swordFA: 30, weapon: 14, shieldUA: -12,shieldFA: 32, capeWave: 1.8 },
  wind:      { crouch: 14, torsoLean: -12, headTilt: -8,  thighF: 24, shinF: 24, thighN: -22, shinN: 22, swordUA: 146, swordFA: 22, weapon: 22, shieldUA: 12, shieldFA: 32, capeWave: 1.9 },
  strike:    { crouch: 22, torsoLean: 26,  headTilt: 6,   thighF: 38, shinF: 34, thighN: -28, shinN: 20, swordUA: 26,  swordFA: 14, weapon: 38, shieldUA: -18,shieldFA: 24, capeWave: 2.3 },
  recoil:    { crouch: 18, torsoLean: -20, headTilt: -14, thighF: 16, shinF: 24, thighN: -24, shinN: 32, swordUA: -24, swordFA: 38, weapon: 8,  shieldUA: 52, shieldFA: 36, capeWave: 2.1 },
  gloat:     { crouch: 2,  torsoLean: -10, headTilt: -14, thighF: 14, shinF: 14, thighN: -14, shinN: 14, swordUA: 148, swordFA: 14, weapon: 12, shieldUA: 30, shieldFA: 32, capeWave: 1.8 }
};

export const WRAITH_POSES = {
  idle:        { lean: 8,   headTilt: 0,   lanternUA: 48,  lanternFA: 26, clawUA: 24,  clawFA: 32, hoverOffset: 0 },
  glide:       { lean: 18,  headTilt: -4,  lanternUA: 64,  lanternFA: 22, clawUA: -14, clawFA: 28, hoverOffset: 10 },
  lanternWind: { lean: -14, headTilt: -10, lanternUA: 132, lanternFA: 18, clawUA: 16,  clawFA: 24, hoverOffset: 16 },
  lanternSwing:{ lean: 24,  headTilt: 6,   lanternUA: 18,  lanternFA: 14, clawUA: -18, clawFA: 22, hoverOffset: 4 },
  castFire:    { lean: -6,  headTilt: -8,  lanternUA: 92,  lanternFA: 14, clawUA: 96,  clawFA: 16, hoverOffset: 22 },
  clawWind:    { lean: -16, headTilt: -10, lanternUA: 34,  lanternFA: 28, clawUA: 146, clawFA: 18, hoverOffset: 12 },
  clawLunge:   { lean: 28,  headTilt: 8,   lanternUA: 16,  lanternFA: 24, clawUA: 32,  clawFA: 10, hoverOffset: -4 },
  recoil:      { lean: -24, headTilt: -18, lanternUA: 24,  lanternFA: 36, clawUA: -26, clawFA: 38, hoverOffset: 14 },
  gloat:       { lean: -10, headTilt: -12, lanternUA: 120, lanternFA: 16, clawUA: 118, clawFA: 18, hoverOffset: 24 }
};

export const TROLL_POSES = {
  idle:         { crouch: 8,  torsoLean: 14,  headTilt: 0,   farFootX: 0,   farFootLift: 0,  nearFootX: 0,  nearFootLift: 0,  farUA: 22,  farFA: 28, nearUA: 16,  nearFA: 24 },
  stompA:       { crouch: 14, torsoLean: 18,  headTilt: -4,  farFootX: -24, farFootLift: 24, nearFootX: 16, nearFootLift: 0,  farUA: -12, farFA: 36, nearUA: 34,  nearFA: 26 },
  stompB:       { crouch: 10, torsoLean: 16,  headTilt: -4,  farFootX: 14,  farFootLift: 0,  nearFootX: -20,nearFootLift: 24, farUA: 32,  farFA: 28, nearUA: -14, nearFA: 36 },
  roar:         { crouch: 2,  torsoLean: -14, headTilt: -18, farFootX: -12, farFootLift: 0,  nearFootX: 14, nearFootLift: 0,  farUA: 132, farFA: 26, nearUA: 126, nearFA: 28 },
  slamWind:     { crouch: 4,  torsoLean: -16, headTilt: -14, farFootX: -10, farFootLift: 0,  nearFootX: 14, nearFootLift: 0,  farUA: 158, farFA: 18, nearUA: 154, nearFA: 20 },
  slamHit:      { crouch: 44, torsoLean: 38,  headTilt: 8,   farFootX: -18, farFootLift: 0,  nearFootX: 18, nearFootLift: 0,  farUA: 22,  farFA: 14, nearUA: 26,  nearFA: 12 },
  boulderLift:  { crouch: 28, torsoLean: 24,  headTilt: 4,   farFootX: -12, farFootLift: 0,  nearFootX: 16, nearFootLift: 0,  farUA: 144, farFA: 22, nearUA: -18, nearFA: 38 },
  boulderThrow: { crouch: 18, torsoLean: 32,  headTilt: -6,  farFootX: -26, farFootLift: 0,  nearFootX: 20, nearFootLift: 0,  farUA: 78,  farFA: 8,  nearUA: -34, nearFA: 26 },
  charge:       { crouch: 26, torsoLean: 36,  headTilt: -8,  farFootX: -28, farFootLift: 18, nearFootX: 22, nearFootLift: 0,  farUA: 84,  farFA: 14, nearUA: 68,  nearFA: 18 },
  recoil:       { crouch: 18, torsoLean: -22, headTilt: -16, farFootX: -14, farFootLift: 0,  nearFootX: 16, nearFootLift: 0,  farUA: -24, farFA: 34, nearUA: -16, nearFA: 32 }
};

function mapRealToSim(realT, hitStops, reducedMotion = false) {
  if (reducedMotion || !hitStops || hitStops.length === 0) {
    return { simT: realT, inStop: false, stop: null };
  }
  let elapsed = 0;
  for (const hs of hitStops) {
    const segStart = hs.at + elapsed;
    if (realT < segStart) return { simT: realT - elapsed, inStop: false, stop: null };
    if (realT < segStart + hs.dur) return { simT: hs.at, inStop: true, stop: hs };
    elapsed += hs.dur;
  }
  return { simT: realT - elapsed, inStop: false, stop: null };
}

// =========================================================================
// 1. WRAITH PREVIEW FIGHT (Fixes b: +53px ambush spacing, c: NO spinX!)
// =========================================================================
export const WRAITH_PREVIEW_DURATION = 18.70;
const WRAITH_STOPS = [
  { at: 2.32,  dur: 0.11, shake: 12, punch: 0.10, who: "both" },
  { at: 4.55,  dur: 0.12, shake: 13, punch: 0.11, who: "enemy" },
  { at: 8.15,  dur: 0.09, shake: 10, punch: 0.08, who: "hero" },
  { at: 11.45, dur: 0.12, shake: 14, punch: 0.13, who: "hero" },
  { at: 15.55, dur: 0.17, shake: 20, punch: 0.18, who: "enemy" }
];

export function evalWraithPreview(realT, reducedMotion = false) {
  const { simT: t, inStop, stop } = mapRealToSim(realT, WRAITH_STOPS, reducedMotion);
  const H = HERO_POSES;
  let heroX = 360, heroLift = 0, heroPose = H.idle, heroFlash = 0, heroShieldGlow = 0, heroSlash = false, heroSlashColor = 0x7cebff;
  let enemyX = 955, enemyPose = WRAITH_POSES.idle, enemyFacing = -1, enemyAlpha = 1, enemyFlash = 0, enemyHidden = false;
  let enemyClawSlash = false, lanternBoost = 0;
  let heroHp = 1.0, enemyHp = 1.0;
  let callout = null, subtitle = "", taunt = null;
  let projectiles = [], fxEvents = [], dissolveTrigger = false;
  let camZoom = 1.46, camFocusX = 640, camFocusY = 452, camShake = 0;

  if (t < 1.15) {
    const u = smooth(t / 1.15);
    subtitle = "Story Woods — The Spectral Lantern Wraith drifts out of the moonlit mist!";
    heroX = lerp(310, 420, u);
    heroPose = t < 0.85 ? runCycle(t, 12) : lerpPose(H.runA, H.idle, (t - 0.85) / 0.30);
    enemyX = lerp(1040, 865, u);
    enemyPose = WRAITH_POSES.glide;
    if (t >= 0.35 && t < 0.42) fxEvents.push({ id: "w_intro_wail", sfx: "wraith_wail", x: enemyX });
  } else if (t < 3.65) {
    const lt = t - 1.15;
    subtitle = "Exchange 1 — Lantern Wraith swings its cursed lantern! Hero parries with his buckler!";
    if (lt < 0.72) {
      const u = smooth(lt / 0.72);
      heroX = lerp(420, 460, u);
      heroPose = lerpPose(H.idle, H.parry, u * 0.55);
      enemyX = lerp(865, 695, u);
      enemyPose = lerpPose(WRAITH_POSES.glide, WRAITH_POSES.lanternWind, u);
      lanternBoost = u * 0.6;
      if (lt >= 0.52 && lt < 0.58) fxEvents.push({ id: "w_e1_swing", sfx: "lantern_swing", x: enemyX });
    } else if (lt < 1.22) {
      const u = easeOut((lt - 0.72) / 0.50);
      heroX = lerp(460, 472, u);
      heroPose = H.parry;
      heroShieldGlow = 0.8 + u * 0.2;
      enemyX = lerp(695, 645, u);
      enemyPose = lerpPose(WRAITH_POSES.lanternWind, WRAITH_POSES.lanternSwing, u);
      lanternBoost = 0.9;
      if (lt >= 1.14 && lt < 1.21) {
        fxEvents.push({ id: "w_e1_parry", sfx: "parry_ping", x: 550, sparks: { x: 550, y: 445, color: 0x7cebff, n: 26 } });
      }
    } else {
      const u = easeOutCubic((lt - 1.22) / 1.28);
      heroX = lerp(472, 435, u);
      heroPose = lerpPose(H.parry, H.idle, u);
      heroShieldGlow = Math.max(0, 1 - u * 2.2);
      enemyX = lerp(645, 795, u);
      enemyPose = lerpPose(WRAITH_POSES.lanternSwing, WRAITH_POSES.idle, u);
      if (u < 0.55) callout = { text: "PARRY!", color: 0x7cebff, x: 560, y: 318 - u * 22, scale: 1.1 };
    }
  } else if (t < 6.50) {
    const lt = t - 3.65;
    subtitle = "Exchange 2 — Hero dashes inside and lands a crisp Oak Sword counter slash!";
    if (lt < 0.90) {
      const u = smooth(lt / 0.90);
      heroX = lerp(435, 635, u);
      heroPose = lt < 0.58 ? runCycle(t, 15) : lerpPose(H.runA, H.slashHighWind, (lt - 0.58) / 0.32);
      enemyX = lerp(795, 775, u);
      enemyPose = WRAITH_POSES.idle;
      if (lt >= 0.20 && lt < 0.26) fxEvents.push({ id: "w_e2_step", sfx: "footstep", x: heroX });
      if (lt >= 0.72 && lt < 0.78) fxEvents.push({ id: "w_e2_whoosh", sfx: "whoosh_light", x: heroX });
    } else if (lt < 1.50) {
      const u = easeOut((lt - 0.90) / 0.60);
      heroX = lerp(635, 680, u);
      heroPose = lerpPose(H.slashHighWind, H.slashDownHit, u);
      heroSlash = u > 0.12 && u < 0.92;
      heroSlashColor = 0xffe066;
      enemyX = lerp(775, 810, u);
      enemyPose = lerpPose(WRAITH_POSES.idle, WRAITH_POSES.recoil, u);
      if (lt >= 1.42 && lt < 1.49) {
        fxEvents.push({ id: "w_e2_hit", sfx: "wraith_hit", x: 750, sparks: { x: 750, y: 440, color: 0xffe066, n: 26 } });
      }
    } else {
      const u = easeOutCubic((lt - 1.50) / 1.35);
      heroX = lerp(680, 405, u);
      heroPose = lerpPose(H.slashDownHit, H.idle, u);
      enemyX = lerp(810, 910, u);
      enemyPose = lerpPose(WRAITH_POSES.recoil, WRAITH_POSES.idle, u);
      enemyFlash = u < 0.22 ? 1 - u / 0.22 : 0;
      enemyHp = lerp(1.0, 0.72, Math.min(1, u * 3));
      if (u < 0.58) callout = { text: "SLASH!", color: 0xffe066, x: 735, y: 315 - u * 22, scale: 1.1 };
    }
  } else if (t < 9.85) {
    const lt = t - 6.50;
    enemyHp = 0.72;
    subtitle = "Exchange 3 — Wraith fires twin ghost-fire bolts! Hero leaps one and blocks the second!";
    if (lt < 0.85) {
      const u = smooth(lt / 0.85);
      heroX = 405; heroPose = H.idle;
      enemyX = 910; enemyPose = lerpPose(WRAITH_POSES.idle, WRAITH_POSES.castFire, u);
      lanternBoost = u * 1.1;
      if (lt >= 0.55 && lt < 0.62) fxEvents.push({ id: "w_e3_cast1", sfx: "ghostfire_cast", x: enemyX });
    } else if (lt < 2.25) {
      const u = (lt - 0.85) / 1.40;
      enemyX = 910; enemyPose = WRAITH_POSES.castFire; lanternBoost = 1.0 - u * 0.4;
      if (u < 0.62) {
        const bu = u / 0.62;
        projectiles.push({ type: "ghostfire", x: lerp(835, 230, bu), y: 492 + Math.sin(bu * 10) * 8, r: 22, alpha: 1 });
      }
      if (u >= 0.16 && u <= 0.60) {
        const ju = (u - 0.16) / 0.44;
        heroX = lerp(405, 455, ju);
        heroLift = Math.sin(ju * Math.PI) * 90;
        heroPose = H.jumpApex;
        if (ju < 0.5) callout = { text: "DODGE!", color: 0x7cebff, x: 430, y: 298, scale: 1.05 };
      } else {
        heroX = u < 0.16 ? 405 : lerp(455, 470, (u - 0.60) / 0.40);
        heroPose = u < 0.60 ? H.idle : H.parry;
      }
      if (u >= 0.36 && u <= 0.96) {
        const b2 = (u - 0.36) / 0.60;
        projectiles.push({ type: "ghostfire", x: lerp(835, 515, b2), y: 446 + Math.cos(b2 * 9) * 7, r: 24, alpha: 1 });
        if (u > 0.72) heroShieldGlow = 0.95;
        if (lt >= 1.62 && lt < 1.70) {
          fxEvents.push({ id: "w_e3_block", sfx: "parry_ping", x: 515, sparks: { x: 515, y: 446, color: 0x56f0ff, n: 26 } });
        }
      }
    } else {
      const u = easeOutCubic((lt - 2.25) / 1.10);
      heroX = lerp(470, 615, u);
      heroPose = lerpPose(H.parry, H.idle, u);
      enemyX = 910;
      enemyPose = lerpPose(WRAITH_POSES.castFire, WRAITH_POSES.idle, u);
      if (u < 0.55) callout = { text: "BLOCK!", color: 0x56f0ff, x: 515, y: 315 - u * 18, scale: 1.05 };
    }
  } else if (t < 13.45) {
    // Exchange 4 (FIX b): BLINK BEHIND HERO with +53px extra separation so cloak & hero scarf never overlap!
    const lt = t - 9.85;
    enemyHp = 0.72;
    subtitle = "Exchange 4 — The Wraith blinks behind the Hero and lands a surprise ghostly claw strike!";
    if (lt < 0.55) {
      const u = lt / 0.55;
      heroX = 615; heroPose = H.idle;
      enemyX = 910; enemyAlpha = Math.max(0, 1 - u * 1.4);
      if (lt >= 0.05 && lt < 0.12) fxEvents.push({ id: "w_e4_blink1", sfx: "spectral_blink", x: 910, sparks: { x: 910, y: 445, color: 0x56f0ff, n: 28 } });
    } else if (lt < 1.15) {
      const u = smooth((lt - 0.55) / 0.60);
      heroX = 615; heroPose = H.idle;
      enemyX = lerp(370, 445, u); // Clear 170px gap behind hero!
      enemyFacing = 1;
      enemyAlpha = Math.min(1, u * 1.8);
      enemyPose = lerpPose(WRAITH_POSES.idle, WRAITH_POSES.clawWind, u);
      if (lt >= 0.60 && lt < 0.66) fxEvents.push({ id: "w_e4_blink2", sfx: "spectral_blink", x: 385, sparks: { x: 385, y: 445, color: 0x56f0ff, n: 24 } });
      if (lt >= 0.95 && lt < 1.02) fxEvents.push({ id: "w_e4_wail", sfx: "wraith_wail", x: 430 });
    } else if (lt < 1.65) {
      const u = easeOut((lt - 1.15) / 0.50);
      heroX = lerp(615, 650, u);
      heroPose = lerpPose(H.idle, H.recoil, u);
      enemyX = lerp(445, 488, u); // Stops 162px from hero center -> clean silhouette spacing!
      enemyFacing = 1;
      enemyPose = lerpPose(WRAITH_POSES.clawWind, WRAITH_POSES.clawLunge, u);
      enemyClawSlash = u > 0.15 && u < 0.9;
      if (lt >= 1.58 && lt < 1.65) fxEvents.push({ id: "w_e4_hit", sfx: "hero_hit", x: 590, sparks: { x: 585, y: 440, color: 0xff6b6b, n: 24 } });
    } else if (lt < 2.65) {
      const u = easeOutCubic((lt - 1.65) / 1.00);
      heroX = lerp(650, 485, u);
      heroPose = u < 0.45 ? H.recoil : lerpPose(H.recoil, H.idle, (u - 0.45) / 0.55);
      heroFlash = u < 0.28 ? 1 - u / 0.28 : 0;
      heroHp = lerp(1.0, 0.72, Math.min(1, u * 3));
      if (u < 0.42) {
        enemyX = 488; enemyFacing = 1; enemyAlpha = Math.max(0, 1 - u / 0.42); enemyPose = WRAITH_POSES.idle;
      } else {
        const ru = (u - 0.42) / 0.58;
        enemyX = 875; enemyFacing = -1; enemyAlpha = Math.min(1, ru * 1.6); enemyPose = WRAITH_POSES.glide;
        if (lt >= 2.08 && lt < 2.15) fxEvents.push({ id: "w_e4_blink3", sfx: "spectral_blink", x: 875, sparks: { x: 875, y: 445, color: 0x56f0ff, n: 22 } });
      }
      if (u < 0.55) callout = { text: "AMBUSH!", color: 0xff7b54, x: 595, y: 318 - u * 20, scale: 1.08 };
    } else {
      const u = smooth((lt - 2.65) / 0.95);
      heroHp = 0.72; heroX = lerp(485, 445, u); heroPose = H.idle;
      enemyX = lerp(875, 845, u); enemyFacing = -1; enemyPose = WRAITH_POSES.idle;
    }
  } else if (t < 16.45) {
    // Exchange 5 (FIX c): Forward-facing LEAPING OVERHEAD SMASH (NO spinX cutout flip!)
    const lt = t - 13.45;
    heroHp = 0.72;
    enemyHp = lt > 2.15 ? lerp(0.72, 0.0, Math.min(1, (lt - 2.15) / 0.35)) : 0.72;
    subtitle = "Exchange 5 — Wraith rushes in! Hero leaps into a blazing OVERHEAD SMASH FINISHER!";
    if (lt < 0.95) {
      const u = smooth(lt / 0.95);
      heroX = lerp(445, 595, u);
      heroPose = lt < 0.65 ? runCycle(t, 15) : lerpPose(H.runA, H.slashHighWind, (lt - 0.65) / 0.30);
      enemyX = lerp(845, 765, u);
      enemyPose = lerpPose(WRAITH_POSES.glide, WRAITH_POSES.clawWind, u);
      lanternBoost = 0.9;
      if (lt >= 0.35 && lt < 0.42) fxEvents.push({ id: "w_e5_wail", sfx: "wraith_wail", x: enemyX });
    } else if (lt < 2.10) {
      const u = (lt - 0.95) / 1.15;
      heroX = lerp(595, 705, easeOut(u));
      heroLift = Math.sin(u * Math.PI) * 96; // Clean heroic arc with full headroom
      heroPose = u < 0.56 ? H.jumpApex : lerpPose(H.jumpApex, H.slashDownHit, (u - 0.56) / 0.44);
      heroSlash = u > 0.45;
      heroSlashColor = 0xf5b82e;
      enemyX = lerp(765, 805, u);
      enemyPose = u < 0.78 ? WRAITH_POSES.clawLunge : WRAITH_POSES.recoil;
      if (lt >= 1.55 && lt < 1.62) fxEvents.push({ id: "w_e5_whoosh", sfx: "whoosh_heavy", x: heroX });
      if (lt >= 2.04 && lt < 2.10) {
        fxEvents.push({ id: "w_e5_finisher", sfx: "finisher_smash", x: 775, sparks: { x: 775, y: 425, color: 0xf5b82e, n: 40 } });
      }
    } else {
      const u = easeOutCubic((lt - 2.10) / 0.90);
      heroX = lerp(705, 560, u); heroLift = 0;
      heroPose = lerpPose(H.slashDownHit, H.idle, u);
      enemyX = lerp(805, 865, u); enemyPose = WRAITH_POSES.recoil;
      enemyFlash = u < 0.45 ? 1 - u / 0.45 : 0;
      callout = { text: "SMASH!!", color: 0xf5b82e, x: 730, y: 292 - u * 22, scale: 1.32 };
    }
  } else {
    const lt = t - 16.45;
    heroHp = 0.72; enemyHp = 0; enemyHidden = true; dissolveTrigger = true;
    subtitle = "The Spectral Lantern Wraith dissolves into glowing wisps — Story Woods Unit Clear!";
    heroX = lerp(560, 520, smooth(Math.min(1, lt / 0.6)));
    heroPose = lerpPose(H.idle, H.victory, smooth(Math.min(1, lt / 0.55)));
    if (lt < 0.08) {
      fxEvents.push({ id: "w_defeat_dissolve", sfx: "wraith_dissolve", x: 865 });
      fxEvents.push({ id: "w_victory_sting", sfx: "victory_sting", x: 640 });
    }
    callout = { text: "UNIT CLEAR!", color: 0x2e9e5b, x: 640, y: 312, scale: 1.22 };
  }

  const midX = enemyHidden ? heroX + 110 : (heroX + enemyX) * 0.5;
  camFocusX = clamp(lerp(640, midX, 0.55), 500, 780);
  camFocusY = heroLift > 20 ? lerp(452, 434, Math.min(1, heroLift / 100)) : 452;
  camZoom = heroLift > 20 ? 1.36 : 1.46;
  if (inStop && stop) {
    camShake = stop.shake; camZoom += stop.punch;
    if (stop.who === "enemy" || stop.who === "both") enemyFlash = 1.0;
    if (stop.who === "hero" || stop.who === "both") heroFlash = 0.9;
  }
  return {
    simT: t, inStop,
    hero: { x: heroX, lift: heroLift, pose: heroPose, flash: heroFlash, shieldGlow: heroShieldGlow, slash: heroSlash, slashColor: heroSlashColor },
    enemy: { x: enemyX, pose: enemyPose, facing: enemyFacing, alpha: enemyAlpha, flash: enemyFlash, hidden: enemyHidden, clawSlash: enemyClawSlash, lanternBoost },
    heroHp, enemyHp, callout, subtitle, taunt, projectiles, fxEvents, dissolveTrigger,
    camera: { zoom: camZoom, focusX: camFocusX, focusY: camFocusY, shake: camShake }
  };
}

// =========================================================================
// 2. TROLL PREVIEW FIGHT (Fixes a: flat rubble scatter, d: jump headroom)
// =========================================================================
export const TROLL_PREVIEW_DURATION = 19.20;
const TROLL_STOPS = [
  { at: 2.38,  dur: 0.11, shake: 16, punch: 0.08, who: "none" },
  { at: 5.75,  dur: 0.12, shake: 13, punch: 0.11, who: "enemy" },
  { at: 8.65,  dur: 0.10, shake: 12, punch: 0.09, who: "hero" },
  { at: 9.25,  dur: 0.13, shake: 16, punch: 0.12, who: "enemy" },
  { at: 12.10, dur: 0.13, shake: 18, punch: 0.14, who: "hero" },
  { at: 15.85, dur: 0.18, shake: 22, punch: 0.18, who: "enemy" }
];

export function evalTrollPreview(realT, reducedMotion = false) {
  const { simT: t, inStop, stop } = mapRealToSim(realT, TROLL_STOPS, reducedMotion);
  const H = HERO_POSES;
  let heroX = 355, heroLift = 0, heroPose = H.idle, heroFlash = 0, heroShieldGlow = 0, heroSlash = false, heroSlashColor = 0xffe066;
  let enemyX = 970, enemyLift = 0, enemyPose = TROLL_POSES.idle, enemyFlash = 0, enemyHidden = false, holdingBoulder = false;
  let heroHp = 1.0, enemyHp = 1.0;
  let callout = null, subtitle = "", taunt = null;
  let projectiles = [], fxEvents = [], crumbleTrigger = false;
  let camZoom = 1.42, camFocusX = 640, camFocusY = 452, camShake = 0;

  if (t < 1.15) {
    const u = smooth(t / 1.15);
    subtitle = "Puzzle Peaks — The Mossy Crag Troll stomps onto the mountain ruins!";
    heroX = lerp(310, 410, u);
    heroPose = t < 0.85 ? runCycle(t, 12) : lerpPose(H.runA, H.idle, (t - 0.85) / 0.30);
    enemyX = lerp(1040, 860, u);
    enemyPose = Math.sin(t * 7) > 0 ? TROLL_POSES.stompA : TROLL_POSES.stompB;
    if (t >= 0.35 && t < 0.42) fxEvents.push({ id: "t_intro_stomp", sfx: "brute_stomp", x: enemyX });
    if (t >= 0.80 && t < 0.88) fxEvents.push({ id: "t_intro_roar", sfx: "troll_roar", x: enemyX });
  } else if (t < 4.30) {
    // Exchange 1 (FIX d): Ground-Slam Shockwave -> Hero jumps with comfortable headroom below HUD!
    const lt = t - 1.15;
    subtitle = "Exchange 1 — Crag Troll slams the stones! Hero leaps cleanly over the shockwave!";
    if (lt < 1.20) {
      const u = smooth(lt / 1.20);
      heroX = 410; heroPose = H.idle;
      enemyX = lerp(860, 810, u);
      enemyPose = u < 0.45 ? lerpPose(TROLL_POSES.idle, TROLL_POSES.roar, u / 0.45) : lerpPose(TROLL_POSES.roar, TROLL_POSES.slamWind, (u - 0.45) / 0.55);
      if (lt >= 1.02 && lt < 1.10) fxEvents.push({ id: "t_e1_whoosh", sfx: "whoosh_heavy", x: enemyX });
    } else if (lt < 2.25) {
      const u = (lt - 1.20) / 1.05;
      enemyX = 810;
      enemyPose = u < 0.25 ? lerpPose(TROLL_POSES.slamWind, TROLL_POSES.slamHit, u / 0.25) : lerpPose(TROLL_POSES.slamHit, TROLL_POSES.idle, (u - 0.25) / 0.75);
      if (lt >= 1.22 && lt < 1.28) fxEvents.push({ id: "t_e1_slam", sfx: "rock_slam", x: 745, dust: { x: 745, y: 584 } });
      if (u >= 0.04 && u <= 0.92) {
        const su = (u - 0.04) / 0.88;
        projectiles.push({ type: "shockwave", x: lerp(745, 220, su), y: 576, w: 68 + su * 56, alpha: 1 - su * 0.7 });
      }
      if (u >= 0.14 && u <= 0.86) {
        const ju = (u - 0.14) / 0.72;
        heroX = lerp(410, 485, ju);
        heroLift = Math.sin(ju * Math.PI) * 92; // Lowered from 124 -> 92 for generous HUD headroom!
        heroPose = H.jumpApex;
        if (ju < 0.65) callout = { text: "JUMP!", color: 0x7cebff, x: 455, y: 318, scale: 1.05 };
        if (lt >= 1.36 && lt < 1.43) fxEvents.push({ id: "t_e1_jump", sfx: "whoosh_light", x: heroX });
      } else {
        heroX = u < 0.14 ? 410 : 485; heroPose = H.idle;
      }
    } else {
      heroX = 485; heroPose = H.idle; enemyX = 810; enemyPose = TROLL_POSES.idle;
    }
  } else if (t < 7.00) {
    const lt = t - 4.30;
    subtitle = "Exchange 2 — Hero dashes inside and drives an Oak Sword counter stab!";
    if (lt < 0.95) {
      const u = smooth(lt / 0.95);
      heroX = lerp(485, 650, u);
      heroPose = lt < 0.62 ? runCycle(t, 14) : lerpPose(H.runA, H.stabWind, (lt - 0.62) / 0.33);
      enemyX = 810; enemyPose = TROLL_POSES.idle;
      if (lt >= 0.22 && lt < 0.28) fxEvents.push({ id: "t_e2_step", sfx: "footstep", x: heroX });
      if (lt >= 0.82 && lt < 0.88) fxEvents.push({ id: "t_e2_whoosh", sfx: "whoosh_light", x: heroX });
    } else if (lt < 1.50) {
      const u = easeOut((lt - 0.95) / 0.55);
      heroX = lerp(650, 692, u);
      heroPose = lerpPose(H.stabWind, H.stabHit, u);
      heroSlash = u > 0.15 && u < 0.9;
      enemyX = lerp(810, 835, u);
      enemyPose = lerpPose(TROLL_POSES.idle, TROLL_POSES.recoil, u);
      if (lt >= 1.43 && lt < 1.50) fxEvents.push({ id: "t_e2_hit", sfx: "rock_impact", x: 752, sparks: { x: 752, y: 452, color: 0xffe066, n: 26 } });
    } else {
      const u = easeOutCubic((lt - 1.50) / 1.20);
      heroX = lerp(692, 430, u); heroPose = lerpPose(H.stabHit, H.idle, u);
      enemyX = lerp(835, 905, u); enemyPose = lerpPose(TROLL_POSES.recoil, TROLL_POSES.idle, u);
      enemyFlash = u < 0.24 ? 1 - u / 0.24 : 0;
      enemyHp = lerp(1.0, 0.76, Math.min(1, u * 3));
      if (u < 0.65) callout = { text: "STAB!", color: 0xffe066, x: 735, y: 315 - u * 22, scale: 1.10 };
    }
  } else if (t < 10.35) {
    const lt = t - 7.00;
    enemyHp = lt > 2.25 ? lerp(0.76, 0.52, Math.min(1, (lt - 2.25) / 0.35)) : 0.76;
    subtitle = "Exchange 3 — Crag Troll hurls a glowing sandstone boulder! Hero deflects it right back!";
    if (lt < 1.00) {
      const u = smooth(lt / 1.00);
      heroX = 430; heroPose = lerpPose(H.idle, H.parry, u * 0.4);
      enemyX = 905; enemyPose = lerpPose(TROLL_POSES.idle, TROLL_POSES.boulderLift, u);
      holdingBoulder = u > 0.22;
      if (lt >= 0.25 && lt < 0.32) fxEvents.push({ id: "t_e3_lift", sfx: "boulder_rumble", x: enemyX });
    } else if (lt < 1.65) {
      const u = (lt - 1.00) / 0.65;
      heroX = lerp(430, 455, u); heroPose = H.parry; heroShieldGlow = 0.95;
      enemyX = 905; enemyPose = lerpPose(TROLL_POSES.boulderLift, TROLL_POSES.boulderThrow, Math.min(1, u * 2.6));
      projectiles.push({ type: "boulder", x: lerp(825, 498, u), y: 428 - Math.sin(u * Math.PI) * 58, r: 34, rot: -u * 9 });
      if (lt >= 1.58 && lt < 1.65) fxEvents.push({ id: "t_e3_deflect", sfx: "parry_ping", x: 500, sparks: { x: 500, y: 440, color: 0xffe066, n: 26 } });
    } else if (lt < 2.25) {
      const u = (lt - 1.65) / 0.60;
      heroX = lerp(455, 470, u); heroPose = H.parry; heroShieldGlow = 1 - u;
      enemyX = 905; enemyPose = u > 0.85 ? TROLL_POSES.recoil : TROLL_POSES.idle;
      projectiles.push({ type: "boulder", x: lerp(505, 845, u), y: 432 - Math.sin(u * Math.PI) * 50, r: 34, rot: u * 11 });
      if (u < 0.6) callout = { text: "DEFLECT!", color: 0xffe066, x: 525, y: 312, scale: 1.1 };
      if (lt >= 2.18 && lt < 2.25) fxEvents.push({ id: "t_e3_boom", sfx: "rock_impact", x: 845, sparks: { x: 845, y: 430, color: 0xf5b82e, n: 32 } });
    } else {
      const u = easeOutCubic((lt - 2.25) / 1.10);
      heroX = lerp(470, 445, u); heroPose = lerpPose(H.parry, H.idle, u);
      enemyX = lerp(905, 935, u); enemyPose = lerpPose(TROLL_POSES.recoil, TROLL_POSES.idle, u);
      enemyFlash = u < 0.25 ? 1 - u / 0.25 : 0;
    }
  } else if (t < 13.75) {
    const lt = t - 10.35;
    enemyHp = 0.52;
    subtitle = "Exchange 4 — Enraged Crag Troll charges straight through and knocks Hero back!";
    if (lt < 0.90) {
      const u = smooth(lt / 0.90);
      heroX = 445; heroPose = lerpPose(H.idle, H.parry, u * 0.5);
      enemyX = lerp(935, 875, u); enemyPose = lerpPose(TROLL_POSES.idle, TROLL_POSES.roar, u);
      if (lt >= 0.20 && lt < 0.28) fxEvents.push({ id: "t_e4_roar", sfx: "troll_roar", x: enemyX });
    } else if (lt < 1.75) {
      const u = easeOut((lt - 0.90) / 0.85);
      heroX = lerp(445, 420, u); heroPose = H.parry; heroShieldGlow = 0.7;
      enemyX = lerp(875, 585, u); enemyPose = TROLL_POSES.charge;
      if (lt >= 1.25 && lt < 1.32) fxEvents.push({ id: "t_e4_stomp", sfx: "brute_stomp", x: enemyX });
      if (lt >= 1.68 && lt < 1.75) fxEvents.push({ id: "t_e4_hit", sfx: "hero_hit", x: 485, sparks: { x: 485, y: 445, color: 0xff6b6b, n: 26 } });
    } else {
      const u = easeOutCubic((lt - 1.75) / 1.65);
      heroX = lerp(420, 345, Math.min(1, u * 1.4));
      heroPose = u < 0.45 ? H.recoil : lerpPose(H.recoil, H.idle, (u - 0.45) / 0.55);
      heroFlash = u < 0.25 ? 1 - u / 0.25 : 0;
      heroHp = lerp(1.0, 0.68, Math.min(1, u * 3));
      enemyX = lerp(585, 815, u); enemyPose = lerpPose(TROLL_POSES.charge, TROLL_POSES.idle, u);
      if (u < 0.55) callout = { text: "CRUSH!", color: 0xff7b54, x: 470, y: 318 - u * 18, scale: 1.08 };
    }
  } else if (t < 16.75) {
    const lt = t - 13.75;
    heroHp = 0.68;
    enemyHp = lt > 2.15 ? lerp(0.52, 0.0, Math.min(1, (lt - 2.15) / 0.35)) : 0.52;
    subtitle = "Exchange 5 — Hero rallies and leaps into a massive OVERHEAD SMASH FINISHER!";
    if (lt < 1.00) {
      const u = smooth(lt / 1.00);
      heroX = lerp(345, 585, u);
      heroPose = lt < 0.68 ? runCycle(t, 15) : lerpPose(H.runA, H.slashHighWind, (lt - 0.68) / 0.32);
      enemyX = lerp(815, 775, u); enemyPose = lerpPose(TROLL_POSES.idle, TROLL_POSES.slamWind, u);
    } else if (lt < 2.10) {
      const u = (lt - 1.00) / 1.10;
      heroX = lerp(585, 690, easeOut(u));
      heroLift = Math.sin(u * Math.PI) * 94;
      heroPose = u < 0.56 ? H.jumpApex : lerpPose(H.jumpApex, H.slashDownHit, (u - 0.56) / 0.44);
      heroSlash = u > 0.46; heroSlashColor = 0xf5b82e;
      enemyX = lerp(775, 800, u);
      enemyPose = u < 0.78 ? TROLL_POSES.slamWind : TROLL_POSES.recoil;
      if (lt >= 1.55 && lt < 1.62) fxEvents.push({ id: "t_e5_whoosh", sfx: "whoosh_heavy", x: heroX });
      if (lt >= 2.04 && lt < 2.10) fxEvents.push({ id: "t_e5_finisher", sfx: "finisher_smash", x: 765, sparks: { x: 765, y: 420, color: 0xf5b82e, n: 42 } });
    } else {
      const u = easeOutCubic((lt - 2.10) / 0.90);
      heroX = lerp(690, 540, u); heroLift = 0; heroPose = lerpPose(H.slashDownHit, H.idle, u);
      enemyX = lerp(800, 845, u); enemyPose = TROLL_POSES.recoil;
      enemyFlash = u < 0.45 ? 1 - u / 0.45 : 0;
      callout = { text: "SMASH!!", color: 0xf5b82e, x: 725, y: 298 - u * 22, scale: 1.32 };
    }
  } else {
    // Defeat (FIX a): Wide flat rubble scatter!
    const lt = t - 16.75;
    heroHp = 0.68; enemyHp = 0; enemyHidden = true; crumbleTrigger = true;
    subtitle = "The Mossy Crag Troll shatters into a spread-out field of tumbling rocks — Unit Clear!";
    heroX = lerp(540, 485, smooth(Math.min(1, lt / 0.6)));
    heroPose = lerpPose(H.idle, H.victory, smooth(Math.min(1, lt / 0.55)));
    if (lt < 0.08) {
      fxEvents.push({ id: "t_defeat_crumble", sfx: "rock_crumble", x: 845 });
      fxEvents.push({ id: "t_victory_sting", sfx: "victory_sting", x: 640 });
    }
    callout = { text: "UNIT CLEAR!", color: 0x2e9e5b, x: 640, y: 312, scale: 1.22 };
  }

  const midX = enemyHidden ? heroX + 120 : (heroX + enemyX) * 0.5;
  camFocusX = clamp(lerp(640, midX, 0.52), 500, 780);
  camFocusY = heroLift > 18 ? lerp(452, 438, Math.min(1, heroLift / 96)) : 452;
  camZoom = heroLift > 18 ? 1.32 : 1.42;
  if (inStop && stop) {
    camShake = stop.shake; camZoom += stop.punch;
    if (stop.who === "enemy" || stop.who === "both") enemyFlash = 1.0;
    if (stop.who === "hero" || stop.who === "both") heroFlash = 0.9;
  }
  return {
    simT: t, inStop,
    hero: { x: heroX, lift: heroLift, pose: heroPose, flash: heroFlash, shieldGlow: heroShieldGlow, slash: heroSlash, slashColor: heroSlashColor },
    enemy: { x: enemyX, lift: enemyLift, pose: enemyPose, flash: enemyFlash, hidden: enemyHidden, holdingBoulder },
    heroHp, enemyHp, callout, subtitle, taunt, projectiles, fxEvents, crumbleTrigger, crumbleMode: "rubble",
    camera: { zoom: camZoom, focusX: camFocusX, focusY: camFocusY, shake: camShake }
  };
}

// =========================================================================
// 3. GEAR SHOWCASE CHOREOGRAPHY (6.0s each, 4 loadouts vs Ember Knight)
// =========================================================================
export const GEAR_SHOWCASE_DURATION = 6.0;

export function evalGearShowcase(realT, gearId = "oak_sword") {
  const stops = [{ at: 2.35, dur: 0.10, shake: 12, punch: 0.10, who: "enemy" }, { at: 4.35, dur: 0.14, shake: 18, punch: 0.15, who: "enemy" }];
  const { simT: t, inStop, stop } = mapRealToSim(realT, stops, false);
  const H = HERO_POSES;
  const g = SKINS.heroGear[gearId] || SKINS.heroGear.oak_sword;
  let heroX = 400, heroLift = 0, heroPose = H.idle, heroFlash = 0, heroShieldGlow = 0, heroSlash = false, heroSlashColor = g.slashColor;
  let bowDraw = 0, staffCast = 0;
  let enemyX = 870, enemyPose = SKEL_POSES.idle, enemyFlash = 0, enemyHidden = false;
  let heroHp = 1.0, enemyHp = 1.0, callout = null, projectiles = [], fxEvents = [], shatterTrigger = false;
  let fox = g.hasFox ? { visible: true, x: 300, mode: "follow", lift: 0 } : { visible: false };

  const isRanged = g.weaponType === "bow" || g.weaponType === "staff";

  if (t < 1.1) {
    const u = smooth(t / 1.1);
    heroX = lerp(340, 420, u);
    heroPose = t < 0.7 ? runCycle(t, 13) : lerpPose(H.runA, H.idle, (t - 0.7) / 0.4);
    enemyX = lerp(940, 855, u);
    enemyPose = t < 0.7 ? SKEL_POSES.runA : SKEL_POSES.idle;
    if (g.hasFox) fox = { visible: true, x: heroX - 95, mode: "follow", lift: 0 };
  } else if (t < 2.95) {
    // Signature Gear Attack 1
    const lt = t - 1.1;
    if (isRanged) {
      heroX = 420; enemyX = 855;
      if (lt < 0.75) {
        const u = smooth(lt / 0.75);
        heroPose = g.weaponType === "bow" ? lerpPose(H.idle, H.bowAim, u) : lerpPose(H.idle, H.staffCastWind, u);
        bowDraw = g.weaponType === "bow" ? u : 0;
        staffCast = g.weaponType === "staff" ? u : 0;
        if (lt >= 0.65 && lt < 0.72) fxEvents.push({ id: "gs_w1_" + gearId, sfx: g.weaponType === "bow" ? "bow_twang" : "staff_cast", x: heroX });
      } else if (lt < 1.25) {
        const u = (lt - 0.75) / 0.50;
        heroPose = g.weaponType === "bow" ? H.bowRelease : H.staffCastHit;
        projectiles.push({ type: g.projectile, x: lerp(495, 820, u), y: 448 - Math.sin(u * Math.PI) * 14, rot: 0 });
        if (lt >= 1.18 && lt < 1.25) fxEvents.push({ id: "gs_h1_" + gearId, sfx: g.weaponType === "bow" ? "arrow_hit" : "wraith_hit", x: 820, sparks: { x: 820, y: 445, color: g.slashColor, n: 26 } });
      } else {
        const u = easeOutCubic((lt - 1.25) / 0.60);
        heroPose = lerpPose(g.weaponType === "bow" ? H.bowRelease : H.staffCastHit, H.idle, u);
        enemyX = lerp(855, 885, u); enemyPose = lerpPose(SKEL_POSES.recoil, SKEL_POSES.idle, u);
        enemyFlash = u < 0.35 ? 1 - u / 0.35 : 0; enemyHp = lerp(1.0, 0.52, Math.min(1, u * 3));
        callout = { text: g.weaponType === "bow" ? "BULLSEYE!" : "STAR BOLT!", color: g.slashColor, x: 760, y: 315 - u * 18, scale: 1.08 };
      }
    } else {
      // Melee (Oak Sword or Flame Blade + Fox assist)
      if (lt < 0.75) {
        const u = smooth(lt / 0.75);
        heroX = lerp(420, 660, u);
        heroPose = lt < 0.48 ? runCycle(t, 15) : lerpPose(H.runA, H.slashHighWind, (lt - 0.48) / 0.27);
        enemyX = 855;
        if (g.hasFox) fox = { visible: true, x: lerp(325, 690, u), mode: "assist", lift: Math.sin(u * Math.PI) * 32 };
        if (lt >= 0.55 && lt < 0.62) fxEvents.push({ id: "gs_w1_" + gearId, sfx: g.hasFox ? "flame_slash" : "whoosh_light", x: heroX });
        if (g.hasFox && lt >= 0.35 && lt < 0.42) fxEvents.push({ id: "gs_fox_" + gearId, sfx: "fox_yip", x: 520 });
      } else if (lt < 1.25) {
        const u = easeOut((lt - 0.75) / 0.50);
        heroX = lerp(660, 700, u); heroPose = lerpPose(H.slashHighWind, H.slashDownHit, u);
        heroSlash = u > 0.1 && u < 0.9;
        enemyX = lerp(855, 885, u); enemyPose = lerpPose(SKEL_POSES.idle, SKEL_POSES.recoil, u);
        if (g.hasFox) fox = { visible: true, x: lerp(690, 560, u), mode: "assist", lift: 0 };
        if (lt >= 1.18 && lt < 1.25) fxEvents.push({ id: "gs_h1_" + gearId, sfx: "hit_heavy", x: 785, sparks: { x: 785, y: 445, color: g.slashColor, n: 28 } });
      } else {
        const u = easeOutCubic((lt - 1.25) / 0.60);
        heroX = lerp(700, 445, u); heroPose = lerpPose(H.slashDownHit, H.idle, u);
        enemyX = lerp(885, 865, u); enemyPose = lerpPose(SKEL_POSES.recoil, SKEL_POSES.idle, u);
        enemyFlash = u < 0.35 ? 1 - u / 0.35 : 0; enemyHp = lerp(1.0, 0.52, Math.min(1, u * 3));
        if (g.hasFox) fox = { visible: true, x: heroX - 95, mode: "follow", lift: 0 };
        callout = { text: g.hasFox ? "BLAZE!" : "SLASH!", color: g.slashColor, x: 760, y: 315 - u * 18, scale: 1.08 };
      }
    }
  } else if (t < 4.95) {
    // Signature Finisher (NO spinX!)
    const lt = t - 2.95;
    enemyHp = lt > 1.4 ? 0 : 0.52;
    if (isRanged) {
      heroX = 430; enemyX = lerp(865, 795, smooth(Math.min(1, lt / 0.85)));
      if (lt < 0.85) {
        const u = smooth(lt / 0.85);
        heroPose = g.weaponType === "bow" ? lerpPose(H.idle, H.bowAim, u) : lerpPose(H.idle, H.staffCastWind, u);
        bowDraw = g.weaponType === "bow" ? u : 0;
        staffCast = g.weaponType === "staff" ? u * 1.3 : 0;
        enemyPose = SKEL_POSES.wind;
        if (lt >= 0.78 && lt < 0.85) fxEvents.push({ id: "gs_w2_" + gearId, sfx: g.weaponType === "bow" ? "bow_twang" : "staff_cast", x: heroX });
      } else if (lt < 1.40) {
        const u = (lt - 0.85) / 0.55;
        heroPose = g.weaponType === "bow" ? H.bowRelease : H.staffCastHit;
        projectiles.push({ type: g.projectile, x: lerp(500, 795, u), y: 444, scale: 1.35, rot: 0 });
        if (lt >= 1.33 && lt < 1.40) fxEvents.push({ id: "gs_h2_" + gearId, sfx: "finisher_smash", x: 795, sparks: { x: 795, y: 435, color: g.slashColor, n: 38 } });
      } else {
        enemyHidden = true; shatterTrigger = true;
        heroPose = lerpPose(H.idle, H.victory, smooth((lt - 1.40) / 0.55));
        callout = { text: g.weaponType === "bow" ? "POWER SHOT!!" : "STAR NOVA!!", color: g.slashColor, x: 700, y: 300, scale: 1.24 };
      }
    } else {
      if (lt < 0.55) {
        const u = smooth(lt / 0.55);
        heroX = lerp(445, 595, u); heroPose = runCycle(t, 15);
        enemyX = lerp(865, 800, u); enemyPose = SKEL_POSES.wind;
        if (g.hasFox) fox = { visible: true, x: heroX - 88, mode: "assist", lift: 0 };
      } else if (lt < 1.40) {
        const u = (lt - 0.55) / 0.85;
        heroX = lerp(595, 710, easeOut(u)); heroLift = Math.sin(u * Math.PI) * 90;
        heroPose = u < 0.55 ? H.jumpApex : lerpPose(H.jumpApex, H.slashDownHit, (u - 0.55) / 0.45);
        heroSlash = u > 0.42;
        enemyX = 800; enemyPose = u > 0.8 ? SKEL_POSES.recoil : SKEL_POSES.wind;
        if (g.hasFox) fox = { visible: true, x: lerp(520, 680, u), mode: "assist", lift: Math.sin(u * Math.PI) * 42 };
        if (lt >= 1.33 && lt < 1.40) fxEvents.push({ id: "gs_h2_" + gearId, sfx: "finisher_smash", x: 785, sparks: { x: 785, y: 430, color: g.slashColor, n: 40 } });
      } else {
        enemyHidden = true; shatterTrigger = true; heroLift = 0;
        heroX = lerp(710, 560, smooth((lt - 1.40) / 0.55));
        heroPose = lerpPose(H.slashDownHit, H.victory, smooth((lt - 1.40) / 0.55));
        if (g.hasFox) fox = { visible: true, x: heroX - 105, mode: "cheer", lift: 0 };
        callout = { text: g.hasFox ? "INFERNO!!" : "SMASH!!", color: g.slashColor, x: 700, y: 300, scale: 1.24 };
      }
    }
  } else {
    enemyHp = 0; enemyHidden = true; shatterTrigger = true;
    heroX = isRanged ? 450 : 540; heroPose = H.victory;
    if (g.hasFox) fox = { visible: true, x: heroX - 105, mode: "cheer", lift: 0 };
    callout = { text: g.name, color: 0x2e9e5b, x: 640, y: 312, scale: 1.12 };
  }

  let camZoom = heroLift > 18 ? 1.34 : 1.42;
  let camShake = 0;
  if (inStop && stop) { camShake = stop.shake; camZoom += stop.punch; enemyFlash = 1; }
  return {
    simT: t, inStop,
    hero: { x: heroX, lift: heroLift, pose: heroPose, flash: heroFlash, shieldGlow: heroShieldGlow, slash: heroSlash, slashColor: heroSlashColor, bowDraw, staffCast },
    enemy: { x: enemyX, pose: enemyPose, flash: enemyFlash, hidden: enemyHidden },
    fox, heroHp, enemyHp, callout, subtitle: g.tier + " • " + g.name, projectiles, fxEvents, shatterTrigger,
    camera: { zoom: camZoom, focusX: 640, focusY: 452, shake: camShake }
  };
}

// =========================================================================
// 4. DETERMINISTIC SEEDED FIGHT GENERATOR (15-20s, 4-6 exchanges, win/lose)
// =========================================================================
export function selectVariantForUnit(familyId, unitIndex = 0, unitCount = 3) {
  const fam = SKINS.families[familyId] || SKINS.families.skeleton;
  const pos = clamp(unitIndex, 0, Math.max(0, unitCount - 1)) / Math.max(1, unitCount);
  const tierIdx = pos < (1 / 3) ? 0 : (pos < (2 / 3) ? 1 : 2);
  return fam.tierOrder[tierIdx];
}

export function generateFight(config = {}) {
  const unitId = config.unitId || "nw-q1-u1";
  const pathId = config.path || "number-wilds";
  const pathDef = SKINS.paths[pathId] || SKINS.paths["number-wilds"];
  const familyId = pathDef.family;
  if (isEnhancedPath(pathId, Boolean(config.forceEnhanced)) && familyId === "skeleton") {
    return generateEnhancedSkeletonFight(config);
  }
  const unitIndex = config.unitIndex ?? 0;
  const unitCount = config.unitCount ?? 3;
  const isLastUnitBeforeBoss = Boolean(config.isLastUnitBeforeBoss);
  const gearId = config.gear || "oak_sword";
  const gearDef = SKINS.heroGear[gearId] || SKINS.heroGear.oak_sword;
  const outcome = config.outcome === "lose" ? "lose" : "win";
  const reducedMotion = Boolean(config.reducedMotion);

  const variantId = selectVariantForUnit(familyId, unitIndex, unitCount);
  const variantDef = SKINS.families[familyId].variants[variantId];
  const rand = mulberry32(hashString(`${unitId}|${pathId}|${gearId}|${outcome}`));

  const heroPool = MOVE_POOLS.heroMoves[gearId] || MOVE_POOLS.heroMoves.oak_sword;
  const enemyPool = MOVE_POOLS.enemyMoves[familyId] || MOVE_POOLS.enemyMoves.skeleton;
  const enemyHitMoves = enemyPool.filter((m) => m.hitsHero);
  const enemyDefMoves = enemyPool.filter((m) => !m.hitsHero);

  // Build 5 back-and-forth exchanges (3 in reducedMotion)
  const exchanges = [];
  let cursor = 1.15; // intro ends at 1.15s
  const numEx = reducedMotion ? 3 : 5;
  const heroHitSlot = reducedMotion ? 1 : (rand() < 0.5 ? 2 : 3); // Guarantee >= 1 hit on hero!

  for (let i = 0; i < numEx; i++) {
    const isLastEx = (i === numEx - 1);
    let move;
    if (isLastEx && outcome === "win") {
      // Finisher from hero move pool (last entry is always the finisher)
      move = { ...heroPool[heroPool.length - 1], side: "hero", isFinisher: true };
    } else if (isLastEx && outcome === "lose") {
      // Monster lands decisive knockback (kid-friendly!)
      move = { ...enemyHitMoves[Math.floor(rand() * enemyHitMoves.length)], side: "enemy", isLoseKnockback: true };
    } else if (i === heroHitSlot) {
      move = { ...enemyHitMoves[Math.floor(rand() * enemyHitMoves.length)], side: "enemy" };
    } else if (i % 2 === 0) {
      move = { ...enemyDefMoves[Math.floor(rand() * enemyDefMoves.length)], side: "enemy" };
    } else {
      const idx = Math.floor(rand() * Math.max(1, heroPool.length - 1));
      move = { ...heroPool[idx], side: "hero" };
    }
    const dur = reducedMotion ? move.dur * 0.72 : move.dur;
    exchanges.push({ ...move, start: cursor, end: cursor + dur, dur, idx: i });
    cursor += dur;
  }

  const outroDur = reducedMotion ? 1.8 : 2.85;
  const totalSimDur = cursor + outroDur;
  const tauntLine = MOVE_POOLS.tauntLines[Math.floor(rand() * MOVE_POOLS.tauntLines.length)];
  const gloatLine = MOVE_POOLS.loseGloatLines[Math.floor(rand() * MOVE_POOLS.loseGloatLines.length)];

  // Build hit-stop table
  const hitStops = [];
  if (!reducedMotion) {
    for (const ex of exchanges) {
      const impactAt = ex.start + ex.dur * 0.56;
      const isBig = ex.isFinisher || ex.isLoseKnockback;
      hitStops.push({
        at: impactAt,
        dur: isBig ? 0.15 : 0.10,
        shake: isBig ? 18 : 11,
        punch: isBig ? 0.14 : 0.09,
        who: ex.side === "hero" ? "enemy" : (ex.hitsHero ? "hero" : "both")
      });
    }
  }
  const extraStopTime = hitStops.reduce((s, h) => s + h.dur, 0);
  const duration = Number((totalSimDur + extraStopTime).toFixed(2));

  function defaultEnemyPose(name) {
    if (familyId === "wraith") return WRAITH_POSES[name] || WRAITH_POSES.idle;
    if (familyId === "troll") return TROLL_POSES[name] || TROLL_POSES.idle;
    return SKEL_POSES[name] || SKEL_POSES.idle;
  }

  function evaluate(realT) {
    const { simT: t, inStop, stop } = mapRealToSim(realT, hitStops, reducedMotion);
    const H = HERO_POSES;
    let heroX = 415, heroLift = 0, heroPose = H.idle, heroFlash = 0, heroShieldGlow = 0, heroSlash = false, heroSlashColor = gearDef.slashColor;
    let bowDraw = 0, staffCast = 0;
    let enemyX = 865, enemyLift = 0, enemyPose = defaultEnemyPose("idle"), enemyFacing = -1, enemyAlpha = 1, enemyFlash = 0, enemyHidden = false;
    let enemyClawSlash = false, lanternBoost = 0, holdingBoulder = false;
    let heroHp = 1.0, enemyHp = 1.0;
    let callout = null, taunt = null, subtitle = `${pathDef.label} • ${variantDef.name} (${variantDef.scale.toFixed(1)}×)`;
    let projectiles = [], fxEvents = [];
    let shatterTrigger = false, dissolveTrigger = false, crumbleTrigger = false;
    let fox = gearDef.hasFox ? { visible: true, x: 315, mode: "follow", lift: 0 } : { visible: false };

    // Compute running HP from completed exchanges
    for (const ex of exchanges) {
      if (t >= ex.end) {
        if (ex.side === "hero") enemyHp = Math.max(0.08, enemyHp - (ex.dmg || 0.24));
        if (ex.side === "enemy" && ex.hitsHero) heroHp = Math.max(0.22, heroHp - (ex.dmg || 0.24));
        if (ex.isFinisher) enemyHp = 0;
        if (ex.isLoseKnockback) heroHp = 0.12;
      }
    }

    if (t < 1.15) {
      const u = smooth(t / 1.15);
      heroX = lerp(310, 415, u);
      heroPose = t < 0.8 ? runCycle(t, 12) : lerpPose(H.runA, H.idle, (t - 0.8) / 0.35);
      enemyX = lerp(1030, 865, u);
      enemyPose = familyId === "wraith" ? WRAITH_POSES.glide : (familyId === "troll" ? (Math.sin(t * 7) > 0 ? TROLL_POSES.stompA : TROLL_POSES.stompB) : SKEL_POSES.runA);
      if (gearDef.hasFox) fox = { visible: true, x: heroX - 95, mode: "follow", lift: 0 };
      if (t >= 0.35 && t < 0.42) {
        const introSfx = familyId === "wraith" ? "wraith_wail" : (familyId === "troll" ? "troll_roar" : "bone_rattle");
        fxEvents.push({ id: "gen_intro", sfx: introSfx, x: enemyX });
      }
    } else if (t < cursor) {
      const ex = exchanges.find((e) => t >= e.start && t < e.end) || exchanges[exchanges.length - 1];
      const lt = t - ex.start;
      const p = clamp(lt / ex.dur, 0, 1);
      const eid = "ex" + ex.idx;

      if (ex.side === "hero") {
        const isRanged = ex.kind.startsWith("ranged_");
        if (isRanged) {
          heroX = 415; enemyX = 865;
          if (p < 0.36) {
            const u = smooth(p / 0.36);
            heroPose = gearDef.weaponType === "bow" ? lerpPose(H.idle, H.bowAim, u) : lerpPose(H.idle, H.staffCastWind, u);
            bowDraw = gearDef.weaponType === "bow" ? u : 0;
            staffCast = gearDef.weaponType === "staff" ? u * (ex.isFinisher ? 1.35 : 1.0) : 0;
            if (p >= 0.30 && p < 0.35) fxEvents.push({ id: eid + "_w", sfx: ex.sfxWind, x: heroX });
          } else if (p < 0.58) {
            const u = (p - 0.36) / 0.22;
            heroPose = gearDef.weaponType === "bow" ? H.bowRelease : H.staffCastHit;
            projectiles.push({ type: gearDef.projectile, x: lerp(495, 815, u), y: 446 - Math.sin(u * Math.PI) * 14, scale: ex.isFinisher ? 1.35 : 1.0, rot: 0 });
            if (p >= 0.54 && p < 0.58) fxEvents.push({ id: eid + "_h", sfx: ex.sfxHit, x: 815, sparks: { x: 815, y: 442, color: gearDef.slashColor, n: ex.isFinisher ? 38 : 24 } });
          } else {
            const u = easeOutCubic((p - 0.58) / 0.42);
            heroPose = lerpPose(gearDef.weaponType === "bow" ? H.bowRelease : H.staffCastHit, H.idle, u);
            enemyX = lerp(865, 895, u);
            enemyPose = lerpPose(defaultEnemyPose("recoil"), defaultEnemyPose("idle"), u);
            enemyFlash = u < 0.3 ? 1 - u / 0.3 : 0;
            callout = { text: ex.label, color: gearDef.slashColor, x: 755, y: 312 - u * 20, scale: ex.isFinisher ? 1.28 : 1.08 };
          }
        } else {
          // Melee / Leap Overhead Smash (strictly NO spinX!)
          const isLeap = ex.kind.startsWith("leap_smash");
          if (p < 0.34) {
            const u = smooth(p / 0.34);
            heroX = lerp(415, isLeap ? 590 : 655, u);
            heroPose = p < 0.24 ? runCycle(t, 15) : lerpPose(H.runA, ex.kind === "melee_stab" ? H.stabWind : H.slashHighWind, (p - 0.24) / 0.10);
            if (gearDef.hasFox) fox = { visible: true, x: lerp(315, heroX + 20, u), mode: "assist", lift: Math.sin(u * Math.PI) * 34 };
            if (p >= 0.26 && p < 0.32) fxEvents.push({ id: eid + "_w", sfx: ex.sfxWind, x: heroX });
          } else if (p < 0.58) {
            const u = (p - 0.34) / 0.24;
            heroX = lerp(isLeap ? 590 : 655, 710, easeOut(u));
            heroLift = isLeap ? Math.sin(u * Math.PI) * 92 : 0;
            heroPose = isLeap ? (u < 0.52 ? H.jumpApex : lerpPose(H.jumpApex, H.slashDownHit, (u - 0.52) / 0.48))
                              : lerpPose(ex.kind === "melee_stab" ? H.stabWind : H.slashHighWind, ex.kind === "melee_stab" ? H.stabHit : H.slashDownHit, u);
            heroSlash = u > 0.22;
            enemyX = lerp(865, 835, u);
            enemyPose = u > 0.72 ? defaultEnemyPose("recoil") : defaultEnemyPose("idle");
            if (gearDef.hasFox) fox = { visible: true, x: lerp(610, 690, u), mode: "assist", lift: Math.sin(u * Math.PI) * 40 };
            if (p >= 0.54 && p < 0.58) fxEvents.push({ id: eid + "_h", sfx: ex.sfxHit, x: 775, sparks: { x: 775, y: 440, color: gearDef.slashColor, n: ex.isFinisher ? 40 : 26 } });
          } else {
            const u = easeOutCubic((p - 0.58) / 0.42);
            heroX = lerp(710, 435, u); heroLift = 0;
            heroPose = lerpPose(H.slashDownHit, H.idle, u);
            enemyX = lerp(835, 880, u);
            enemyPose = lerpPose(defaultEnemyPose("recoil"), defaultEnemyPose("idle"), u);
            enemyFlash = u < 0.3 ? 1 - u / 0.3 : 0;
            if (gearDef.hasFox) fox = { visible: true, x: heroX - 95, mode: "follow", lift: 0 };
            callout = { text: ex.label, color: gearDef.slashColor, x: 745, y: 310 - u * 22, scale: ex.isFinisher ? 1.28 : 1.08 };
          }
        }
      } else {
        // Enemy Exchange (clash / shockwave_jump / boulder_deflect / projectile_dodge / blink_ambush / enemy_hit)
        if (ex.kind === "blink_ambush" && familyId === "wraith") {
          // Clean +53px separated blink-behind ambush!
          if (p < 0.22) {
            heroX = 615; enemyX = 885; enemyAlpha = Math.max(0, 1 - p / 0.20);
            if (p >= 0.04 && p < 0.09) fxEvents.push({ id: eid + "_b1", sfx: "spectral_blink", x: 885, sparks: { x: 885, y: 445, color: 0x56f0ff, n: 24 } });
          } else if (p < 0.58) {
            const u = (p - 0.22) / 0.36;
            heroX = lerp(615, 645, Math.max(0, (u - 0.5) * 2));
            enemyX = lerp(380, 488, u); enemyFacing = 1; enemyAlpha = Math.min(1, u * 2.5);
            enemyPose = u < 0.5 ? WRAITH_POSES.clawWind : WRAITH_POSES.clawLunge;
            enemyClawSlash = u > 0.5;
            if (p >= 0.54 && p < 0.58) fxEvents.push({ id: eid + "_h", sfx: "hero_hit", x: 585, sparks: { x: 585, y: 440, color: 0xff6b6b, n: 24 } });
          } else {
            const u = easeOutCubic((p - 0.58) / 0.42);
            heroX = lerp(645, 445, u); heroPose = u < 0.45 ? H.recoil : lerpPose(H.recoil, H.idle, (u - 0.45) / 0.55);
            heroFlash = u < 0.3 ? 1 - u / 0.3 : 0;
            enemyX = u < 0.4 ? 488 : 870; enemyFacing = u < 0.4 ? 1 : -1;
            enemyAlpha = u < 0.4 ? Math.max(0, 1 - u / 0.4) : Math.min(1, (u - 0.4) * 2);
            callout = { text: ex.label, color: 0xff7b54, x: 590, y: 315 - u * 18, scale: 1.08 };
          }
        } else if (ex.kind === "shockwave_jump" && familyId === "troll") {
          if (p < 0.38) {
            enemyX = lerp(865, 810, smooth(p / 0.38)); enemyPose = TROLL_POSES.slamWind;
            if (p >= 0.32 && p < 0.37) fxEvents.push({ id: eid + "_w", sfx: "troll_roar", x: enemyX });
          } else {
            const u = (p - 0.38) / 0.62;
            enemyX = 810; enemyPose = u < 0.3 ? TROLL_POSES.slamHit : TROLL_POSES.idle;
            if (p >= 0.38 && p < 0.43) fxEvents.push({ id: eid + "_s", sfx: "rock_slam", x: 745, dust: { x: 745, y: 584 } });
            projectiles.push({ type: "shockwave", x: lerp(745, 220, u), y: 576, w: 72 + u * 50, alpha: 1 - u * 0.7 });
            if (u > 0.12 && u < 0.85) {
              const ju = (u - 0.12) / 0.73;
              heroX = lerp(415, 475, ju); heroLift = Math.sin(ju * Math.PI) * 90; heroPose = H.jumpApex;
              callout = { text: "JUMP!", color: 0x7cebff, x: 455, y: 318, scale: 1.05 };
            }
          }
        } else if (ex.kind === "boulder_deflect" && familyId === "troll") {
          if (p < 0.35) {
            enemyPose = TROLL_POSES.boulderLift; holdingBoulder = true;
            if (p >= 0.12 && p < 0.18) fxEvents.push({ id: eid + "_w", sfx: "boulder_rumble", x: enemyX });
          } else if (p < 0.62) {
            const u = (p - 0.35) / 0.27;
            heroPose = H.parry; heroShieldGlow = 0.9; enemyPose = TROLL_POSES.boulderThrow;
            projectiles.push({ type: "boulder", x: lerp(820, 495, u), y: 432 - Math.sin(u * Math.PI) * 52, r: 32, rot: -u * 9 });
            if (p >= 0.56 && p < 0.61) fxEvents.push({ id: eid + "_d", sfx: "parry_ping", x: 495, sparks: { x: 495, y: 440, color: 0xffe066, n: 24 } });
          } else {
            const u = (p - 0.62) / 0.38;
            projectiles.push({ type: "boulder", x: lerp(500, 845, u), y: 434 - Math.sin(u * Math.PI) * 44, r: 32, rot: u * 10 });
            callout = { text: "DEFLECT!", color: 0xffe066, x: 525, y: 315, scale: 1.08 };
          }
        } else if (ex.kind === "projectile_dodge" && familyId === "wraith") {
          enemyPose = WRAITH_POSES.castFire; lanternBoost = 0.9;
          if (p >= 0.15 && p < 0.21) fxEvents.push({ id: eid + "_w", sfx: "ghostfire_cast", x: enemyX });
          if (p > 0.22) {
            const u = (p - 0.22) / 0.78;
            projectiles.push({ type: "ghostfire", x: lerp(835, 250, u), y: 488, r: 22, alpha: 1 });
            if (u > 0.2 && u < 0.75) {
              const ju = (u - 0.2) / 0.55;
              heroLift = Math.sin(ju * Math.PI) * 86; heroPose = H.jumpApex;
              callout = { text: "DODGE!", color: 0x7cebff, x: 435, y: 315, scale: 1.05 };
            }
          }
        } else if (ex.hitsHero) {
          // Direct monster lunge/charge hit on hero
          if (p < 0.56) {
            const u = smooth(p / 0.56);
            enemyX = lerp(865, 585, u);
            enemyPose = familyId === "troll" ? TROLL_POSES.charge : (familyId === "wraith" ? WRAITH_POSES.clawLunge : SKEL_POSES.strike);
            heroPose = H.parry; heroShieldGlow = 0.5;
            if (p >= 0.22 && p < 0.28) fxEvents.push({ id: eid + "_w", sfx: ex.sfxWind, x: enemyX });
            if (p >= 0.52 && p < 0.56) fxEvents.push({ id: eid + "_h", sfx: ex.sfxHit, x: 495, sparks: { x: 495, y: 445, color: 0xff6b6b, n: 26 } });
          } else {
            const u = easeOutCubic((p - 0.56) / 0.44);
            heroX = lerp(415, ex.isLoseKnockback ? 310 : 355, u);
            heroPose = u < 0.55 ? H.recoil : lerpPose(H.recoil, H.idle, (u - 0.55) / 0.45);
            heroFlash = u < 0.35 ? 1 - u / 0.35 : 0;
            enemyX = lerp(585, 835, u); enemyPose = defaultEnemyPose("idle");
            callout = { text: ex.label, color: 0xff7b54, x: 470, y: 315 - u * 18, scale: 1.08 };
          }
        } else {
          // Clash / Parry
          if (p < 0.56) {
            const u = smooth(p / 0.56);
            heroX = lerp(415, 475, u); heroPose = H.parry; heroShieldGlow = 0.9;
            enemyX = lerp(865, 655, u);
            enemyPose = familyId === "wraith" ? WRAITH_POSES.lanternSwing : (familyId === "troll" ? TROLL_POSES.slamHit : SKEL_POSES.strike);
            if (p >= 0.35 && p < 0.41) fxEvents.push({ id: eid + "_w", sfx: ex.sfxWind, x: enemyX });
            if (p >= 0.52 && p < 0.56) fxEvents.push({ id: eid + "_h", sfx: ex.sfxHit, x: 560, sparks: { x: 560, y: 445, color: 0xffe066, n: 26 } });
          } else {
            const u = easeOutCubic((p - 0.56) / 0.44);
            heroX = lerp(475, 425, u); heroPose = lerpPose(H.parry, H.idle, u);
            enemyX = lerp(655, 855, u); enemyPose = defaultEnemyPose("idle");
            callout = { text: ex.label, color: 0x7cebff, x: 560, y: 315 - u * 18, scale: 1.08 };
          }
        }
        if (gearDef.hasFox) fox = { visible: true, x: heroX - 95, mode: "follow", lift: 0 };
      }
    } else {
      // OUTRO: WIN (flee vs destroy) OR LOSE (kid-friendly retreat + gloat)
      const lt = t - cursor;
      const u = clamp(lt / outroDur, 0, 1);
      if (outcome === "win") {
        enemyHp = 0;
        heroX = lerp(460, 505, smooth(Math.min(1, u * 2.2)));
        heroPose = lerpPose(H.idle, H.victory, smooth(Math.min(1, u * 2.4)));
        if (gearDef.hasFox) fox = { visible: true, x: heroX - 102, mode: "cheer", lift: 0 };
        if (isLastUnitBeforeBoss) {
          enemyHidden = true;
          if (familyId === "skeleton") shatterTrigger = true;
          if (familyId === "wraith") dissolveTrigger = true;
          if (familyId === "troll") crumbleTrigger = true;
          if (lt < 0.08) {
            const defSfx = familyId === "wraith" ? "wraith_dissolve" : (familyId === "troll" ? "rock_crumble" : "bone_shatter");
            fxEvents.push({ id: "gen_defeat", sfx: defSfx, x: 860 });
            fxEvents.push({ id: "gen_win_sting", sfx: "victory_sting", x: 640 });
          }
          callout = { text: "UNIT CLEAR!", color: 0x2e9e5b, x: 640, y: 312, scale: 1.22 };
          subtitle = `${variantDef.name} defeated for good — Ready for the Quarter Boss!`;
        } else {
          // Non-final unit: Rival taunt bubble + flees off right!
          if (u < 0.58) {
            enemyX = 875; enemyPose = defaultEnemyPose("recoil");
            taunt = { text: tauntLine, x: 855, y: 270, color: variantDef.auraColor || 0xf5b82e };
            if (lt < 0.08) fxEvents.push({ id: "gen_taunt", sfx: "rival_taunt", x: 875 });
          } else {
            const fu = (u - 0.58) / 0.42;
            enemyX = lerp(875, 1340, easeOut(fu));
            enemyAlpha = Math.max(0, 1 - fu * 1.1);
            if (fu < 0.12) fxEvents.push({ id: "gen_win_sting", sfx: "victory_sting", x: 640 });
          }
          callout = { text: "UNIT CLEAR!", color: 0x2e9e5b, x: 520, y: 312, scale: 1.18 };
          subtitle = `${variantDef.name} retreats — "${tauntLine}"`;
        }
      } else {
        // LOSE branch: Kid-friendly encouraging retreat while monster gloats!
        heroHp = 0.12;
        if (lt < 0.08) {
          fxEvents.push({ id: "gen_lose_taunt", sfx: "rival_taunt", x: 845 });
          fxEvents.push({ id: "gen_lose_sting", sfx: "lose_sting", x: 640 });
        }
        heroX = lerp(320, 155, smooth(u));
        heroPose = u < 0.35 ? H.recoil : runCycle(t, 11);
        enemyX = 835;
        enemyPose = familyId === "wraith" ? WRAITH_POSES.gloat : (familyId === "troll" ? TROLL_POSES.roar : SKEL_POSES.gloat);
        if (gearDef.hasFox) fox = { visible: true, x: Math.max(150, heroX - 65), mode: "retreat", lift: 0 };
        taunt = { text: gloatLine, x: 825, y: 272, color: 0xf5b82e };
        callout = { text: "KEEP PRACTICING!", color: 0xf5b82e, x: 540, y: 316, scale: 1.14 };
        subtitle = `${variantDef.name}: "${gloatLine}" — Try again anytime!`;
      }
    }

    const midX = enemyHidden ? heroX + 110 : (heroX + enemyX) * 0.5;
    let camFocusX = clamp(lerp(640, midX, 0.52), 500, 780);
    let camFocusY = heroLift > 18 ? lerp(452, 438, Math.min(1, heroLift / 95)) : 452;
    let camZoom = heroLift > 18 ? 1.32 : 1.42;
    let camShake = 0;
    if (inStop && stop) {
      camShake = stop.shake; camZoom += stop.punch;
      if (stop.who === "enemy" || stop.who === "both") enemyFlash = 1.0;
      if (stop.who === "hero" || stop.who === "both") heroFlash = 0.9;
    }

    return {
      simT: t, inStop,
      hero: { x: heroX, lift: heroLift, pose: heroPose, flash: heroFlash, shieldGlow: heroShieldGlow, slash: heroSlash, slashColor: heroSlashColor, bowDraw, staffCast },
      enemy: { x: enemyX, lift: enemyLift, pose: enemyPose, facing: enemyFacing, alpha: enemyAlpha, flash: enemyFlash, hidden: enemyHidden, clawSlash: enemyClawSlash, lanternBoost, holdingBoulder },
      fox, heroHp, enemyHp, callout, taunt, subtitle, projectiles, fxEvents,
      shatterTrigger, dissolveTrigger, crumbleTrigger, crumbleMode: "rubble",
      camera: { zoom: camZoom, focusX: camFocusX, focusY: camFocusY, shake: camShake }
    };
  }

  return {
    config: { unitId, path: pathId, family: familyId, variant: variantId, variantName: variantDef.name, scale: variantDef.scale, gear: gearId, outcome, isLastUnitBeforeBoss, reducedMotion },
    duration,
    theme: pathDef.theme,
    evaluate
  };
}
