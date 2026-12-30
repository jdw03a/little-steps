// Hand-Tuned Enhanced Choreography (Number Wilds + Troll Boulder Demo)
// Multi-keyframe pose tracks with anticipation, smear/swing, overshoot, settle,
// secondary motion (hip shift, shoulder twist, head snap, weapon wobble, taunt chatter),
// and step-friendly root motion for 0px planted-foot drift.
import SKINS from "./data/skins.json";
import MOVE_POOLS from "./data/movePools.json";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
const easeIn = (t) => { const c = clamp(t, 0, 1); return c * c; };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 2);
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const snapEase = (t) => { const c = clamp(t, 0, 1); return c < 0.2 ? (c / 0.2) * 0.08 : 0.08 + 0.92 * easeOutCubic((c - 0.2) / 0.8); };
const backOut = (t) => { const c = clamp(t, 0, 1) - 1; const s = 1.45; return 1 + (s + 1) * c * c * c + s * c * c; };

const EASINGS = { linear: (t) => clamp(t, 0, 1), smooth, easeIn, easeOut, easeOutCubic, snap: snapEase, backOut };

function lerpPose(a, b, t) {
  const u = clamp(t, 0, 1);
  const out = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const va = a[k] ?? 0;
    const vb = b[k] ?? 0;
    out[k] = typeof va === "number" && typeof vb === "number" ? lerp(va, vb, u) : (u < 0.5 ? va : vb);
  }
  return out;
}

/**
 * Evaluate a hand-authored multi-keyframe pose track:
 * keys: [{ t: 0..1, pose: {...}, ease?: "smooth"|"easeIn"|"easeOut"|"easeOutCubic"|"snap"|"backOut" }]
 */
export function evalPoseTrack(keys, p) {
  const u = clamp(p, 0, 1);
  if (u <= keys[0].t) return { ...keys[0].pose };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (u <= b.t) {
      const span = Math.max(0.0001, b.t - a.t);
      const local = clamp((u - a.t) / span, 0, 1);
      const fn = EASINGS[b.ease || "smooth"] || smooth;
      return lerpPose(a.pose, b.pose, fn(local));
    }
  }
  return { ...keys[keys.length - 1].pose };
}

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
// HAND-TUNED SKELETON POSES (Number Wilds)
// Positive torsoLean leans LEFT toward hero; hipShiftX < 0 shifts weight onto lead foot.
// =========================================================================
const SKEL_IDLE = {
  crouch: 2, torsoLean: 6, headTilt: 0, hipShiftX: 0, shoulderTwist: 0,
  thighF: 18, shinF: 22, thighN: -16, shinN: 18,
  swordUA: 34, swordFA: 28, weapon: 22, shieldUA: 24, shieldFA: 30,
  capeWave: 0.9, weaponWobble: 0, tauntChatter: 0
};

const SKEL_STEP = {
  ...SKEL_IDLE,
  crouch: 6, torsoLean: 14, headTilt: -3, hipShiftX: -5, shoulderTwist: -3,
  swordUA: 14, swordFA: 30, weapon: 18, shieldUA: 34, shieldFA: 34, capeWave: 1.7
};

const SKEL_RECOIL_PEAK = {
  ...SKEL_IDLE,
  crouch: 22, torsoLean: -24, headTilt: -18, hipShiftX: 12, shoulderTwist: 8,
  swordUA: -26, swordFA: 42, weapon: 12, shieldUA: 56, shieldFA: 36,
  capeWave: 2.4, weaponWobble: 1.0
};

const SKEL_RECOIL_SETTLE = {
  ...SKEL_IDLE,
  crouch: 15, torsoLean: -8, headTilt: -6, hipShiftX: 4, shoulderTwist: 2,
  swordUA: 10, swordFA: 34, weapon: 18, shieldUA: 34, shieldFA: 32,
  capeWave: 1.5, weaponWobble: 0.3
};

const SKEL_TAUNT = {
  ...SKEL_IDLE,
  crouch: 6, torsoLean: -12, headTilt: -14, hipShiftX: 4, shoulderTwist: 4,
  swordUA: 128, swordFA: 16, weapon: 14, shieldUA: 36, shieldFA: 30,
  capeWave: 2.0, tauntChatter: 1.0
};

const SKEL_FLEE_A = {
  ...SKEL_IDLE,
  crouch: 18, torsoLean: 14, headTilt: -4, hipShiftX: 4, shoulderTwist: -2,
  swordUA: 24, swordFA: 30, weapon: 32, shieldUA: 38, shieldFA: 36, capeWave: 2.3
};

const SKEL_FLEE_B = {
  ...SKEL_IDLE,
  crouch: 15, torsoLean: 10, headTilt: -2, hipShiftX: 2, shoulderTwist: 2,
  swordUA: 34, swordFA: 26, weapon: 26, shieldUA: 16, shieldFA: 32, capeWave: 2.3
};

function buildSkeletonTrack(kind, isBrute) {
  // Brute 1.3x caps overhead swordUA at 124 deg so weapon tip stays cleanly below y=70 HUD bar!
  const highUA = isBrute ? 124 : 148;
  const highWep = isBrute ? 16 : 28;

  if (kind === "skel_overhead_chop") {
    return [
      { t: 0.00, pose: SKEL_IDLE },
      { t: 0.16, pose: SKEL_STEP, ease: "smooth" },
      // Anticipation coil: elbow bends sharply & sword cocks back behind helm
      { t: 0.36, pose: { ...SKEL_IDLE, crouch: 12, torsoLean: -18, headTilt: -10, hipShiftX: 10, shoulderTwist: 10, swordUA: Math.min(highUA, 122), swordFA: 76, weapon: highWep + 18, shieldUA: 6, shieldFA: 36, capeWave: 2.2 }, ease: "easeOut" },
      // Hold peak cock briefly, then forearm leads the downward whip
      { t: 0.44, pose: { ...SKEL_IDLE, crouch: 15, torsoLean: -10, headTilt: -6, hipShiftX: 6, shoulderTwist: 6, swordUA: 96, swordFA: 52, weapon: 16, shieldUA: 0, shieldFA: 34, capeWave: 2.4 }, ease: "easeIn" },
      // Explosive downward chop + wrist snap onto hero's shield!
      { t: 0.54, pose: { ...SKEL_IDLE, crouch: 26, torsoLean: 28, headTilt: 8, hipShiftX: -12, shoulderTwist: -10, swordUA: 48, swordFA: 12, weapon: 38, shieldUA: -24, shieldFA: 22, capeWave: 2.8 }, ease: "snap" },
      // Crisp rebound off shield (elbow bends back, wrist kicks back)
      { t: 0.64, pose: { ...SKEL_IDLE, crouch: 24, torsoLean: 20, headTilt: 5, hipShiftX: -8, shoulderTwist: -5, swordUA: 66, swordFA: 38, weapon: 8, shieldUA: -14, shieldFA: 26, capeWave: 2.1, weaponWobble: 0.45 }, ease: "easeOut" },
      // Settle back to guard
      { t: 0.84, pose: { ...SKEL_IDLE, crouch: 16, torsoLean: 12, hipShiftX: -2, swordUA: 30, swordFA: 28, weapon: 22, capeWave: 1.4 }, ease: "smooth" },
      { t: 1.00, pose: SKEL_IDLE, ease: "smooth" }
    ];
  }

  if (kind === "skel_horizontal_sweep") {
    return [
      { t: 0.00, pose: SKEL_IDLE },
      { t: 0.16, pose: SKEL_STEP, ease: "smooth" },
      // Deep low back-coil: elbow bends sharply, wrist cocks blade back behind hip
      { t: 0.37, pose: { ...SKEL_IDLE, crouch: 22, torsoLean: -18, headTilt: -6, hipShiftX: 11, shoulderTwist: 12, swordUA: -46, swordFA: 88, weapon: -44, shieldUA: 38, shieldFA: 32, capeWave: 2.2 }, ease: "easeOut" },
      // Forearm leads the horizontal whip while wrist trails
      { t: 0.46, pose: { ...SKEL_IDLE, crouch: 22, torsoLean: 4, headTilt: 0, hipShiftX: 0, shoulderTwist: 0, swordUA: 24, swordFA: 56, weapon: -18, shieldUA: 14, shieldFA: 28, capeWave: 2.5 }, ease: "easeIn" },
      // Ripping horizontal cleave + wrist snap across!
      { t: 0.55, pose: { ...SKEL_IDLE, crouch: 20, torsoLean: 28, headTilt: 5, hipShiftX: -14, shoulderTwist: -12, swordUA: 82, swordFA: 12, weapon: 28, shieldUA: -26, shieldFA: 24, capeWave: 2.9 }, ease: "snap" },
      // Follow-through with elbow bend
      { t: 0.66, pose: { ...SKEL_IDLE, crouch: 20, torsoLean: 24, headTilt: 6, hipShiftX: -10, shoulderTwist: -8, swordUA: 102, swordFA: 32, weapon: 10, shieldUA: -22, shieldFA: 26, capeWave: 2.3 }, ease: "easeOut" },
      { t: 0.85, pose: { ...SKEL_IDLE, crouch: 14, torsoLean: 12, swordUA: 44, swordFA: 28, weapon: 20, capeWave: 1.3 }, ease: "smooth" },
      { t: 1.00, pose: SKEL_IDLE, ease: "smooth" }
    ];
  }

  if (kind === "skel_lunge_stab") {
    return [
      { t: 0.00, pose: SKEL_IDLE },
      { t: 0.16, pose: SKEL_STEP, ease: "smooth" },
      // Crouched fencer coil: elbow drawn back, blade leveled horizontally
      { t: 0.39, pose: { ...SKEL_IDLE, crouch: 26, torsoLean: -12, headTilt: -5, hipShiftX: 10, shoulderTwist: 12, swordUA: -46, swordFA: 72, weapon: 58, shieldUA: 44, shieldFA: 32, capeWave: 2.0 }, ease: "easeOut" },
      { t: 0.43, pose: { ...SKEL_IDLE, crouch: 28, torsoLean: -14, headTilt: -6, hipShiftX: 12, shoulderTwist: 14, swordUA: -50, swordFA: 76, weapon: 60, shieldUA: 46, shieldFA: 32, capeWave: 2.1 }, ease: "smooth" },
      // Explosive lunge thrust!
      { t: 0.54, pose: { ...SKEL_IDLE, crouch: 24, torsoLean: 32, headTilt: 4, hipShiftX: -18, shoulderTwist: -12, swordUA: 84, swordFA: 4, weapon: 4, shieldUA: -24, shieldFA: 26, capeWave: 2.8 }, ease: "snap" },
      // Overshoot hold
      { t: 0.64, pose: { ...SKEL_IDLE, crouch: 26, torsoLean: 30, headTilt: 5, hipShiftX: -15, shoulderTwist: -10, swordUA: 80, swordFA: 8, weapon: 6, shieldUA: -20, shieldFA: 28, capeWave: 2.3 }, ease: "easeOut" },
      { t: 0.85, pose: { ...SKEL_IDLE, crouch: 14, torsoLean: 12, swordUA: 38, swordFA: 28, weapon: 20, capeWave: 1.3 }, ease: "smooth" },
      { t: 1.00, pose: SKEL_IDLE, ease: "smooth" }
    ];
  }

  if (kind === "skel_shield_bash") {
    return [
      { t: 0.00, pose: SKEL_IDLE },
      { t: 0.16, pose: SKEL_STEP, ease: "smooth" },
      // Coil shield back + raise blade ready
      { t: 0.39, pose: { ...SKEL_IDLE, crouch: 20, torsoLean: -14, headTilt: -7, hipShiftX: 10, shoulderTwist: 10, swordUA: 122, swordFA: 22, weapon: 20, shieldUA: -32, shieldFA: 52, capeWave: 2.1 }, ease: "easeOut" },
      { t: 0.43, pose: { ...SKEL_IDLE, crouch: 22, torsoLean: -16, headTilt: -8, hipShiftX: 11, shoulderTwist: 12, swordUA: 126, swordFA: 22, weapon: 20, shieldUA: -36, shieldFA: 54, capeWave: 2.2 }, ease: "smooth" },
      // Shield slam + ripping follow-up chop
      { t: 0.54, pose: { ...SKEL_IDLE, crouch: 24, torsoLean: 28, headTilt: 6, hipShiftX: -14, shoulderTwist: -10, swordUA: 28, swordFA: 14, weapon: 30, shieldUA: 96, shieldFA: 12, capeWave: 2.7 }, ease: "snap" },
      { t: 0.64, pose: { ...SKEL_IDLE, crouch: 26, torsoLean: 24, headTilt: 5, hipShiftX: -10, shoulderTwist: -6, swordUA: 22, swordFA: 18, weapon: 26, shieldUA: 84, shieldFA: 18, capeWave: 2.1, weaponWobble: 0.35 }, ease: "easeOut" },
      { t: 0.85, pose: { ...SKEL_IDLE, crouch: 14, torsoLean: 12, swordUA: 34, swordFA: 28, weapon: 22, capeWave: 1.3 }, ease: "smooth" },
      { t: 1.00, pose: SKEL_IDLE, ease: "smooth" }
    ];
  }

  // skel_heavy_combo (Grave Brute 1.3x): 2-hit overhead chop (safe below HUD!) -> low coil -> massive cleave!
  return [
    { t: 0.00, pose: SKEL_IDLE },
    { t: 0.13, pose: SKEL_STEP, ease: "smooth" },
    // Strike 1 wind-up (safe angle below y=70 HUD!)
    { t: 0.28, pose: { ...SKEL_IDLE, crouch: 14, torsoLean: -18, headTilt: -10, hipShiftX: 10, shoulderTwist: 10, swordUA: 122, swordFA: 18, weapon: 16, shieldUA: 6, shieldFA: 34, capeWave: 2.2 }, ease: "easeOut" },
    // Strike 1 downward chop onto hero shield (at 0.39)
    { t: 0.39, pose: { ...SKEL_IDLE, crouch: 28, torsoLean: 28, headTilt: 8, hipShiftX: -13, shoulderTwist: -9, swordUA: 20, swordFA: 12, weapon: 30, shieldUA: -20, shieldFA: 24, capeWave: 2.7 }, ease: "snap" },
    // Chain into Strike 2 low back-coil
    { t: 0.54, pose: { ...SKEL_IDLE, crouch: 26, torsoLean: -18, headTilt: -6, hipShiftX: 12, shoulderTwist: 14, swordUA: -54, swordFA: 20, weapon: 16, shieldUA: 36, shieldFA: 30, capeWave: 2.3 }, ease: "easeIn" },
    // Strike 2 massive horizontal cleave (at 0.66)
    { t: 0.66, pose: { ...SKEL_IDLE, crouch: 24, torsoLean: 32, headTilt: 6, hipShiftX: -16, shoulderTwist: -12, swordUA: 102, swordFA: 10, weapon: 10, shieldUA: -24, shieldFA: 24, capeWave: 3.0 }, ease: "snap" },
    // Heavy overshoot
    { t: 0.76, pose: { ...SKEL_IDLE, crouch: 26, torsoLean: 30, headTilt: 7, hipShiftX: -13, shoulderTwist: -9, swordUA: 110, swordFA: 14, weapon: 14, shieldUA: -22, shieldFA: 26, capeWave: 2.4 }, ease: "easeOut" },
    { t: 0.90, pose: { ...SKEL_IDLE, crouch: 14, torsoLean: 12, swordUA: 40, swordFA: 28, weapon: 22, capeWave: 1.4 }, ease: "smooth" },
    { t: 1.00, pose: SKEL_IDLE, ease: "smooth" }
  ];
}

// =========================================================================
// HAND-TUNED HERO POSES (Number Wilds — all 4 gear sets)
// =========================================================================
const HERO_IDLE = {
  crouch: 2, torsoLean: 5, headTilt: 0, hipShiftX: 0, shoulderTwist: 0,
  thighF: 18, shinF: 20, thighN: -16, shinN: 14,
  swordUA: 64, swordFA: 26, weapon: 22, shieldUA: 18, shieldFA: 28,
  shieldX: 12, shieldY: 4, shieldScale: 1.0, scarfWave: 0.8, weaponWobble: 0
};
const HERO_RUN = {
  ...HERO_IDLE,
  crouch: 6, torsoLean: 18, headTilt: -3, hipShiftX: 6, shoulderTwist: 3,
  swordUA: -26, swordFA: 24, weapon: 10, shieldUA: 34, shieldFA: 36, shieldX: 16, shieldY: 2, scarfWave: 1.9
};
const HERO_PARRY_BRACE = {
  ...HERO_IDLE,
  crouch: 6, torsoLean: -4, headTilt: -5, hipShiftX: -6, shoulderTwist: -4,
  swordUA: 112, swordFA: 20, weapon: 18, shieldUA: 80, shieldFA: 22,
  shieldX: 30, shieldY: -14, shieldScale: 1.14, scarfWave: 1.5
};
const HERO_PARRY_IMPACT = {
  ...HERO_PARRY_BRACE,
  crouch: 18, torsoLean: -10, headTilt: -8, hipShiftX: -10, shoulderTwist: -6,
  shieldX: 26, shieldY: -12, shieldScale: 1.18, scarfWave: 2.2, weaponWobble: 0.55
};
const HERO_DODGE = {
  ...HERO_IDLE,
  crouch: 24, torsoLean: -18, headTilt: -8, hipShiftX: -10, shoulderTwist: -4,
  swordUA: 86, swordFA: 26, weapon: 14, shieldUA: 52, shieldFA: 30,
  shieldX: 16, shieldY: -4, shieldScale: 1.0, scarfWave: 2.2
};
const HERO_RECOIL_PEAK = {
  ...HERO_IDLE,
  crouch: 24, torsoLean: -24, headTilt: -18, hipShiftX: -12, shoulderTwist: -8,
  swordUA: 18, swordFA: 44, weapon: 8, shieldUA: -12, shieldFA: 44,
  shieldX: 4, shieldY: 10, shieldScale: 0.94, scarfWave: 2.4, weaponWobble: 1.0
};
const HERO_VICTORY = {
  ...HERO_IDLE,
  crouch: 0, torsoLean: -5, headTilt: -12, hipShiftX: 2, shoulderTwist: 2,
  swordUA: 158, swordFA: 10, weapon: 6, shieldUA: 18, shieldFA: 30,
  shieldX: 12, shieldY: 4, shieldScale: 1.0, scarfWave: 1.7
};

function buildHeroAttackTrack(kind, weaponType) {
  if (weaponType === "bow") {
    return [
      { t: 0.00, pose: HERO_IDLE },
      // Coil back & draw bowstring smoothly
      { t: 0.24, pose: { ...HERO_IDLE, crouch: 16, torsoLean: -6, headTilt: -3, hipShiftX: -6, shoulderTwist: -6, swordUA: 84, swordFA: 14, weapon: -8, shieldUA: 78, shieldFA: 66, shieldX: 14, shieldY: -6, scarfWave: 1.5 }, ease: "smooth" },
      { t: 0.36, pose: { ...HERO_IDLE, crouch: 18, torsoLean: -10, headTilt: -4, hipShiftX: -8, shoulderTwist: -8, swordUA: 92, swordFA: 10, weapon: -12, shieldUA: 84, shieldFA: 78, shieldX: 14, shieldY: -8, scarfWave: 1.7 }, ease: "easeOut" },
      // Release snap + follow-through!
      { t: 0.42, pose: { ...HERO_IDLE, crouch: 14, torsoLean: 8, headTilt: 2, hipShiftX: 6, shoulderTwist: 6, swordUA: 86, swordFA: 12, weapon: -6, shieldUA: -26, shieldFA: 36, shieldX: 8, shieldY: 4, scarfWave: 2.3 }, ease: "snap" },
      { t: 0.64, pose: { ...HERO_IDLE, crouch: 12, torsoLean: 6, hipShiftX: 3, swordUA: 76, swordFA: 18, weapon: 6, shieldUA: -12, shieldFA: 34, scarfWave: 1.6 }, ease: "easeOut" },
      { t: 1.00, pose: HERO_IDLE, ease: "smooth" }
    ];
  }
  if (weaponType === "staff") {
    return [
      { t: 0.00, pose: HERO_IDLE },
      // Raise staff high & gather arcane energy
      { t: 0.28, pose: { ...HERO_IDLE, crouch: 16, torsoLean: -12, headTilt: -8, hipShiftX: -8, shoulderTwist: -8, swordUA: 138, swordFA: 16, weapon: -16, shieldUA: 56, shieldFA: 44, scarfWave: 1.9 }, ease: "easeOut" },
      { t: 0.36, pose: { ...HERO_IDLE, crouch: 18, torsoLean: -15, headTilt: -10, hipShiftX: -10, shoulderTwist: -10, swordUA: 144, swordFA: 14, weapon: -18, shieldUA: 60, shieldFA: 46, scarfWave: 2.1 }, ease: "smooth" },
      // Cast thrust forward!
      { t: 0.44, pose: { ...HERO_IDLE, crouch: 22, torsoLean: 24, headTilt: 4, hipShiftX: 12, shoulderTwist: 10, swordUA: 74, swordFA: 8, weapon: 26, shieldUA: -22, shieldFA: 30, scarfWave: 2.7 }, ease: "snap" },
      { t: 0.66, pose: { ...HERO_IDLE, crouch: 16, torsoLean: 14, hipShiftX: 6, swordUA: 70, swordFA: 16, weapon: 22, shieldUA: -8, shieldFA: 30, scarfWave: 1.7 }, ease: "easeOut" },
      { t: 1.00, pose: HERO_IDLE, ease: "smooth" }
    ];
  }
  if (kind === "melee_stab") {
    return [
      { t: 0.00, pose: HERO_IDLE },
      { t: 0.20, pose: HERO_RUN, ease: "smooth" },
      // Fencer anticipation coil
      { t: 0.36, pose: { ...HERO_IDLE, crouch: 22, torsoLean: -10, headTilt: -4, hipShiftX: -10, shoulderTwist: -10, swordUA: -42, swordFA: 58, weapon: 16, shieldUA: 48, shieldFA: 28, shieldX: 20, shieldY: -4, scarfWave: 1.9 }, ease: "easeOut" },
      // Explosive stab thrust
      { t: 0.52, pose: { ...HERO_IDLE, crouch: 24, torsoLean: 30, headTilt: 3, hipShiftX: 16, shoulderTwist: 12, swordUA: 78, swordFA: 6, weapon: 10, shieldUA: -22, shieldFA: 28, shieldX: 6, shieldY: 6, scarfWave: 2.7 }, ease: "snap" },
      // Overshoot + settle
      { t: 0.64, pose: { ...HERO_IDLE, crouch: 22, torsoLean: 24, headTilt: 2, hipShiftX: 10, shoulderTwist: 6, swordUA: 72, swordFA: 14, weapon: 14, shieldUA: -10, shieldFA: 28, scarfWave: 2.0 }, ease: "easeOut" },
      { t: 1.00, pose: HERO_IDLE, ease: "smooth" }
    ];
  }
  if (kind.startsWith("leap_smash")) {
    return [
      { t: 0.00, pose: HERO_IDLE },
      { t: 0.20, pose: HERO_RUN, ease: "smooth" },
      // Crouch coil before leap
      { t: 0.34, pose: { ...HERO_IDLE, crouch: 30, torsoLean: -12, headTilt: -8, hipShiftX: -8, shoulderTwist: -8, swordUA: 142, swordFA: 22, weapon: 20, shieldUA: 28, shieldFA: 32, scarfWave: 2.1 }, ease: "easeOut" },
      // Airborne apex overhead cock
      { t: 0.44, pose: { ...HERO_IDLE, crouch: 34, torsoLean: 14, headTilt: -10, hipShiftX: 6, shoulderTwist: -4, swordUA: 156, swordFA: 16, weapon: 18, shieldUA: 32, shieldFA: 30, scarfWave: 2.6 }, ease: "smooth" },
      // Crushing downward smash!
      { t: 0.55, pose: { ...HERO_IDLE, crouch: 28, torsoLean: 30, headTilt: 6, hipShiftX: 16, shoulderTwist: 12, swordUA: 20, swordFA: 14, weapon: 42, shieldUA: -30, shieldFA: 24, shieldX: 4, shieldY: 8, scarfWave: 2.9 }, ease: "snap" },
      { t: 0.68, pose: { ...HERO_IDLE, crouch: 24, torsoLean: 22, hipShiftX: 10, swordUA: 28, swordFA: 20, weapon: 34, shieldUA: -16, shieldFA: 26, scarfWave: 2.1 }, ease: "easeOut" },
      { t: 1.00, pose: HERO_IDLE, ease: "smooth" }
    ];
  }
  // Default melee slash / flame arc / fox combo
  return [
    { t: 0.00, pose: HERO_IDLE },
    { t: 0.20, pose: HERO_RUN, ease: "smooth" },
    // High back-coil anticipation
    { t: 0.36, pose: { ...HERO_IDLE, crouch: 18, torsoLean: -14, headTilt: -8, hipShiftX: -10, shoulderTwist: -10, swordUA: 148, swordFA: 24, weapon: 22, shieldUA: 8, shieldFA: 34, shieldX: 10, shieldY: 4, scarfWave: 2.1 }, ease: "easeOut" },
    // Fast downward slash + weight shift forward
    { t: 0.52, pose: { ...HERO_IDLE, crouch: 24, torsoLean: 28, headTilt: 5, hipShiftX: 16, shoulderTwist: 12, swordUA: 22, swordFA: 14, weapon: 42, shieldUA: -30, shieldFA: 24, shieldX: 4, shieldY: 8, scarfWave: 2.8 }, ease: "snap" },
    // Overshoot
    { t: 0.64, pose: { ...HERO_IDLE, crouch: 22, torsoLean: 22, hipShiftX: 10, swordUA: 30, swordFA: 20, weapon: 32, shieldUA: -14, shieldFA: 26, scarfWave: 2.0 }, ease: "easeOut" },
    { t: 1.00, pose: HERO_IDLE, ease: "smooth" }
  ];
}

// =========================================================================
// ENHANCED NUMBER WILDS FIGHT GENERATOR
// =========================================================================

// =========================================================================
// V2-FAITHFUL EMBER KNIGHT CHOREOGRAPHY (Number Wilds, Oak Sword & Shield)
// Recreates the beloved Dec 29 12:54 v2 combat sequence beats (Low Slide +
// Upward Thrust, Cracked Ember Shield Guard, Guard-Break Overhead Slash without
// cutout spin, Kneel + "Still not done... I'll be back!" taunt & retreat)
// expanded into a full ~18.4s alternating back-and-forth duel with labeled
// intentional slides (lunge_slide, lunge_jab, knockback_skid + dust puffs)
// and pure distance-matched footwork everywhere else.
// =========================================================================
const HERO_SLIDE = {
  ...HERO_IDLE,
  crouch: 58, torsoLean: -36, headTilt: 18, hipShiftX: -8, shoulderTwist: -4,
  swordUA: -28, swordFA: 42, weapon: 36, shieldUA: 28, shieldFA: 30,
  shieldX: -4, shieldY: -2, shieldScale: 1.0, scarfWave: 2.0
};
const HERO_UPWARD_THRUST = {
  ...HERO_IDLE,
  crouch: 1, torsoLean: 14, headTilt: -12, hipShiftX: 8, shoulderTwist: 6,
  swordUA: 140, swordFA: 16, weapon: 18, shieldUA: -28, shieldFA: 30,
  shieldX: -8, shieldY: 4, shieldScale: 0.96, scarfWave: 2.1
};
const HERO_STAB_WIND = {
  ...HERO_IDLE,
  crouch: 16, torsoLean: -12, headTilt: 2, hipShiftX: -8, shoulderTwist: -6,
  swordUA: -42, swordFA: 74, weapon: -8, shieldUA: -20, shieldFA: 32,
  shieldX: -10, shieldY: 4, shieldScale: 0.98, scarfWave: 0.9
};
const HERO_STAB_HIT = {
  ...HERO_IDLE,
  crouch: 22, torsoLean: 28, headTilt: -8, hipShiftX: 10, shoulderTwist: 8,
  swordUA: 84, swordFA: 8, weapon: 2, shieldUA: -36, shieldFA: 24,
  shieldX: -10, shieldY: 4, shieldScale: 0.95, scarfWave: 2.1
};
const HERO_SLASH_HIGH_WIND = {
  ...HERO_IDLE,
  crouch: 6, torsoLean: -16, headTilt: -6, hipShiftX: -6, shoulderTwist: -6,
  swordUA: 156, swordFA: 30, weapon: 42, shieldUA: -20, shieldFA: 34,
  shieldX: -8, shieldY: 4, shieldScale: 1.0, scarfWave: 1.3
};
const HERO_SLASH_DOWN_HIT = {
  ...HERO_IDLE,
  crouch: 22, torsoLean: 28, headTilt: -6, hipShiftX: 10, shoulderTwist: 8,
  swordUA: 38, swordFA: 18, weapon: 18, shieldUA: -32, shieldFA: 26,
  shieldX: -10, shieldY: 4, shieldScale: 0.98, scarfWave: 2.1
};
const SKEL_SWEEP_WIND = {
  ...SKEL_IDLE,
  crouch: 16, torsoLean: -16, headTilt: -5, hipShiftX: 9, shoulderTwist: 11,
  swordUA: -46, swordFA: 88, weapon: -44, shieldUA: 34, shieldFA: 36, capeWave: 1.7
};
const SKEL_SWEEP_MID = {
  ...SKEL_IDLE,
  crouch: 18, torsoLean: 4, headTilt: 0, hipShiftX: 0, shoulderTwist: 0,
  swordUA: 22, swordFA: 58, weapon: -18, shieldUA: 12, shieldFA: 30, capeWave: 2.1
};
const SKEL_SWEEP_HIT = {
  ...SKEL_IDLE,
  crouch: 12, torsoLean: 20, headTilt: 4, hipShiftX: -10, shoulderTwist: -10,
  swordUA: 96, swordFA: 10, weapon: 16, shieldUA: -24, shieldFA: 28, capeWave: 2.3
};
const SKEL_SWEEP_FOLLOW = {
  ...SKEL_IDLE,
  crouch: 14, torsoLean: 18, headTilt: 4, hipShiftX: -7, shoulderTwist: -6,
  swordUA: 104, swordFA: 34, weapon: 10, shieldUA: -16, shieldFA: 28, capeWave: 2.0
};
const SKEL_SWEEP_RECOIL = {
  ...SKEL_IDLE,
  crouch: 16, torsoLean: 10, headTilt: 2, hipShiftX: -2, shoulderTwist: -2,
  swordUA: 56, swordFA: 44, weapon: -6, shieldUA: -8, shieldFA: 30, capeWave: 1.9, weaponWobble: 0.45
};
const SKEL_GUARD = {
  ...SKEL_IDLE,
  crouch: 6, torsoLean: -6, headTilt: 4, hipShiftX: 4, shoulderTwist: -4,
  swordUA: 34, swordFA: 42, weapon: 20, shieldUA: 74, shieldFA: 26, capeWave: 1.3
};
const SKEL_OVERHEAD_WIND = {
  ...SKEL_IDLE,
  crouch: 12, torsoLean: -18, headTilt: -9, hipShiftX: 9, shoulderTwist: 11,
  swordUA: 118, swordFA: 78, weapon: 42, shieldUA: 14, shieldFA: 34, capeWave: 1.9
};
const SKEL_OVERHEAD_MID = {
  ...SKEL_IDLE,
  crouch: 16, torsoLean: -2, headTilt: -2, hipShiftX: 2, shoulderTwist: 3,
  swordUA: 90, swordFA: 48, weapon: 16, shieldUA: 0, shieldFA: 30, capeWave: 2.2
};
const SKEL_OVERHEAD_HIT = {
  ...SKEL_IDLE,
  crouch: 22, torsoLean: 22, headTilt: 5, hipShiftX: -10, shoulderTwist: -8,
  swordUA: 52, swordFA: 14, weapon: 34, shieldUA: -20, shieldFA: 24, capeWave: 2.3
};
const SKEL_OVERHEAD_RECOIL = {
  ...SKEL_IDLE,
  crouch: 20, torsoLean: 12, headTilt: 3, hipShiftX: -4, shoulderTwist: -3,
  swordUA: 70, swordFA: 40, weapon: 6, shieldUA: -10, shieldFA: 28, capeWave: 2.0, weaponWobble: 0.45
};
const SKEL_SWEEP_TRACK = [
  { t: 0.00, pose: SKEL_SWEEP_WIND },
  { t: 0.34, pose: SKEL_SWEEP_MID, ease: "easeIn" },
  { t: 0.70, pose: SKEL_SWEEP_HIT, ease: "snap" },
  { t: 1.00, pose: SKEL_SWEEP_FOLLOW, ease: "easeOut" }
];
const SKEL_SWEEP_BLOCKED_TRACK = [
  { t: 0.00, pose: SKEL_SWEEP_WIND },
  { t: 0.35, pose: SKEL_SWEEP_MID, ease: "easeIn" },
  { t: 0.72, pose: SKEL_SWEEP_HIT, ease: "snap" },
  { t: 1.00, pose: SKEL_SWEEP_RECOIL, ease: "easeOut" }
];
const SKEL_OVERHEAD_BLOCKED_TRACK = [
  { t: 0.00, pose: SKEL_OVERHEAD_WIND },
  { t: 0.34, pose: SKEL_OVERHEAD_MID, ease: "easeIn" },
  { t: 0.70, pose: SKEL_OVERHEAD_HIT, ease: "snap" },
  { t: 1.00, pose: SKEL_OVERHEAD_RECOIL, ease: "easeOut" }
];
const SKEL_KNEEL = {
  ...SKEL_IDLE,
  crouch: 44, torsoLean: 20, headTilt: 14, hipShiftX: 2, shoulderTwist: 0,
  swordUA: 12, swordFA: 22, weapon: 24, shieldUA: 18, shieldFA: 30, capeWave: 0.7
};

// Additional restored v2 & new hero/skeleton poses for modular move pool
const HERO_JUMP_APEX = {
  ...HERO_IDLE,
  crouch: 14, torsoLean: 8, headTilt: -10, hipShiftX: 0, shoulderTwist: -4,
  thighF: 52, shinF: 68, thighN: -26, shinN: 62,
  swordUA: 168, swordFA: 22, weapon: 44, shieldUA: -26, shieldFA: 36,
  shieldX: -8, shieldY: 4, shieldScale: 1.0, scarfWave: 2.2
};
const HERO_LANDING = {
  ...HERO_IDLE,
  crouch: 24, torsoLean: 24, headTilt: -4, hipShiftX: 8, shoulderTwist: 6,
  swordUA: 38, swordFA: 18, weapon: 18, shieldUA: -28, shieldFA: 26,
  shieldX: -10, shieldY: 4, shieldScale: 0.98, scarfWave: 2.0
};
const HERO_SHIELD_BASH = {
  ...HERO_IDLE,
  crouch: 14, torsoLean: 20, headTilt: -4, hipShiftX: 12, shoulderTwist: -8,
  swordUA: -26, swordFA: 42, weapon: 16, shieldUA: 92, shieldFA: 16,
  shieldX: 34, shieldY: -10, shieldScale: 1.24, scarfWave: 2.1
};
const HERO_SPIN_COIL = {
  ...HERO_IDLE,
  crouch: 14, torsoLean: -14, headTilt: -4, hipShiftX: -6, shoulderTwist: -12,
  swordUA: -46, swordFA: 58, weapon: -22, shieldUA: 42, shieldFA: 32,
  shieldX: 14, shieldY: -2, shieldScale: 1.0, scarfWave: 2.0
};
const HERO_SPIN_FINISH = {
  ...HERO_IDLE,
  crouch: 16, torsoLean: 26, headTilt: -6, hipShiftX: 10, shoulderTwist: 12,
  swordUA: 104, swordFA: 12, weapon: 22, shieldUA: -34, shieldFA: 26,
  shieldX: -10, shieldY: 4, shieldScale: 0.96, scarfWave: 2.2
};
const HERO_HORIZ_WIND = {
  ...HERO_IDLE,
  crouch: 16, torsoLean: -18, headTilt: -4, hipShiftX: -10, shoulderTwist: -12,
  swordUA: -58, swordFA: 42, weapon: -28, shieldUA: 44, shieldFA: 32,
  shieldX: 16, shieldY: -4, shieldScale: 1.0, scarfWave: 1.4
};
const HERO_HORIZ_MID = {
  ...HERO_IDLE,
  crouch: 14, torsoLean: 8, headTilt: -2, hipShiftX: 2, shoulderTwist: 2,
  swordUA: 28, swordFA: 20, weapon: 8, shieldUA: 10, shieldFA: 28,
  shieldX: 4, shieldY: 2, shieldScale: 0.98, scarfWave: 1.9
};
const HERO_HORIZ_HIT = {
  ...HERO_IDLE,
  crouch: 18, torsoLean: 28, headTilt: -6, hipShiftX: 12, shoulderTwist: 12,
  swordUA: 106, swordFA: 8, weapon: 22, shieldUA: -36, shieldFA: 24,
  shieldX: -12, shieldY: 4, shieldScale: 0.95, scarfWave: 2.2
};
const HERO_HORIZ_FOLLOW = {
  ...HERO_IDLE,
  crouch: 12, torsoLean: 20, headTilt: -4, hipShiftX: 8, shoulderTwist: 8,
  swordUA: 118, swordFA: 24, weapon: 12, shieldUA: -26, shieldFA: 28,
  shieldX: -8, shieldY: 4, shieldScale: 0.96, scarfWave: 1.8
};
const HERO_EMPTY_HAND_STEPBACK = {
  ...HERO_IDLE,
  crouch: 6, torsoLean: -6, headTilt: -2, hipShiftX: -4, shoulderTwist: 0,
  swordUA: 24, swordFA: 40, weapon: 0, shieldUA: 28, shieldFA: 30,
  shieldX: 14, shieldY: 2, shieldScale: 1.0, scarfWave: 1.1
};
const HERO_PULL_GRAB = {
  ...HERO_IDLE,
  crouch: 14, torsoLean: 24, headTilt: -4, hipShiftX: 10, shoulderTwist: 8,
  swordUA: 84, swordFA: 10, weapon: 0, shieldUA: -24, shieldFA: 30,
  shieldX: -6, shieldY: 4, shieldScale: 0.96, scarfWave: 1.5
};
const HERO_PULL_YANK = {
  ...HERO_IDLE,
  crouch: 18, torsoLean: -16, headTilt: -6, hipShiftX: -10, shoulderTwist: -8,
  swordUA: 126, swordFA: 34, weapon: 26, shieldUA: 28, shieldFA: 30,
  shieldX: 10, shieldY: -2, shieldScale: 1.0, scarfWave: 2.1
};
const SKEL_STAGGER = {
  ...SKEL_IDLE,
  crouch: 22, torsoLean: -18, headTilt: -14, hipShiftX: 10, shoulderTwist: 6,
  swordUA: -12, swordFA: 46, weapon: 8, shieldUA: 48, shieldFA: 34,
  capeWave: 2.2, weaponWobble: 1.0, tauntChatter: 0.9
};
const SKEL_IMPALED_STAGGER = {
  ...SKEL_IDLE,
  crouch: 18, torsoLean: -14, headTilt: -16, hipShiftX: 8, shoulderTwist: 10,
  swordUA: -26, swordFA: 44, weapon: 10, shieldUA: -48, shieldFA: 36,
  capeWave: 2.1, weaponWobble: 1.0, tauntChatter: 0.95
};
const SKEL_TAUNT_SHAKE = {
  ...SKEL_IDLE,
  crouch: 4, torsoLean: -10, headTilt: -10, hipShiftX: 4, shoulderTwist: 4,
  swordUA: 118, swordFA: 24, weapon: 18, shieldUA: 32, shieldFA: 30,
  capeWave: 1.9, weaponWobble: 0.85, tauntChatter: 0.9
};

/**
 * Modular, self-contained move clip pool for Ember Knight / sword-and-shield duels.
 * Each clip is self-contained (starts & ends cleanly near neutral stance) so a future
 * seeded randomizer can pick 4-6 exchanges per fight; the demo showcase plays all clips.
 */
export const EMBER_MOVE_POOL = {
  // 1. Restored v2 Beat 1: Ember Broadsword Sweep -> Hero Low Slide + Tall Upward Thrust -> Cracked-Shield Guard
  ember_sweep_hero_slide_thrust: {
    id: "ember_sweep_hero_slide_thrust",
    label: "Low Slide & Upward Thrust",
    category: "exchange",
    duration: 2.35,
    hitStops: [{ frac: 0.54, dur: 0.09, shake: 11, punch: 0.07, who: "enemy" }],
    evaluate(p, s) {
      const { hpStart, hpEnd } = s;
      if (p < 0.30) {
        const u = smooth(p / 0.30);
        s.enemyX = lerp(855, 742, u);
        s.enemyPose = lerpPose(SKEL_IDLE, SKEL_SWEEP_WIND, u);
        s.heroX = 445;
        s.heroPose = lerpPose(HERO_IDLE, { ...HERO_IDLE, crouch: 12, torsoLean: -6 }, u);
        if (p >= 0.22 && p < 0.28) s.fxEvents.push({ id: "v2_ex1_ew", sfx: "whoosh_heavy", x: s.enemyX });
      } else if (p < 0.54) {
        const u = (p - 0.30) / 0.24;
        s.enemyX = lerp(742, 725, smooth(u));
        s.enemyPose = evalPoseTrack(SKEL_SWEEP_TRACK, u);
        s.enemySlash = u > 0.14;
        s.heroX = lerp(445, 582, easeOut(u));
        s.heroPose = lerpPose(HERO_IDLE, HERO_SLIDE, smooth(Math.min(1, u * 1.45)));
        s.heroSlideMode = "lunge_slide";
        s.callout = u > 0.16 ? { text: "SLIDE!", color: 0x7cebff, x: 520, y: 325, scale: 1.04 } : null;
        if (p >= 0.31 && p < 0.36) s.fxEvents.push({ id: "v2_ex1_sdust", sfx: "whoosh_light", x: 475, dust: { x: 475, y: 584 } });
        if (p >= 0.42 && p < 0.47) s.fxEvents.push({ id: "v2_ex1_sdust2", sfx: "whoosh_light", x: 530, dust: { x: 530, y: 584 } });
      } else if (p < 0.78) {
        const u = (p - 0.54) / 0.24;
        s.heroX = lerp(582, 602, smooth(u));
        s.heroLift = Math.sin(u * Math.PI) * 18;
        s.heroPose = lerpPose(HERO_SLIDE, HERO_UPWARD_THRUST, smooth(Math.min(1, u * 1.45)));
        s.heroSlash = u < 0.72;
        s.enemyX = lerp(725, 825, easeOut(u));
        s.enemySlideMode = u < 0.75 ? "knockback_skid" : null;
        s.enemyPose = lerpPose(SKEL_SWEEP_HIT, SKEL_RECOIL_PEAK, smooth(u));
        s.enemyFlash = Math.max(0, 1 - u * 2.2);
        s.enemyHp = lerp(hpStart, hpEnd, easeOut(u));
        s.callout = { text: "UPWARD THRUST!", color: 0xffe066, x: 655, y: 295, scale: 1.08 };
        if (p >= 0.54 && p < 0.59) {
          s.fxEvents.push({ id: "v2_ex1_hit", sfx: "sword_hit", x: 700, sparks: { x: 700, y: 440, color: 0xff9436, n: 28 }, dust: { x: 745, y: 584 } });
        }
      } else {
        // Restored v2 beat: Ember Knight snaps cracked ember shield up with clang sparks!
        const u = smooth((p - 0.78) / 0.22);
        s.enemyHp = hpEnd;
        s.heroX = lerp(602, 445, u);
        s.heroPose = lerpPose(HERO_UPWARD_THRUST, HERO_IDLE, u);
        s.enemyX = lerp(825, 855, u);
        s.enemyPose = u < 0.55 ? lerpPose(SKEL_RECOIL_PEAK, SKEL_GUARD, u / 0.55) : lerpPose(SKEL_GUARD, SKEL_IDLE, (u - 0.55) / 0.45);
        if (p >= 0.82 && p < 0.88) s.fxEvents.push({ id: "v2_ex1_guard", sfx: "shield_block", x: 805, sparks: { x: 805, y: 445, color: 0xffe066, n: 16 } });
      }
    }
  },

  // 2. Restored v2 Parry + Active Hero Shield Bash Stagger!
  ember_overhead_hero_parry_bash: {
    id: "ember_overhead_hero_parry_bash",
    label: "Parry & Shield Bash",
    category: "exchange",
    duration: 2.35,
    hitStops: [
      { frac: 0.44, dur: 0.08, shake: 9, punch: 0.06, who: "both" },
      { frac: 0.62, dur: 0.08, shake: 11, punch: 0.07, who: "enemy" }
    ],
    evaluate(p, s) {
      const { hpStart, hpEnd } = s;
      if (p < 0.30) {
        const u = smooth(p / 0.30);
        s.enemyHp = hpStart;
        s.enemyX = lerp(855, 738, u);
        s.enemyPose = u < 0.40 ? lerpPose(SKEL_IDLE, SKEL_GUARD, u / 0.40) : lerpPose(SKEL_GUARD, SKEL_OVERHEAD_WIND, (u - 0.40) / 0.60);
        s.heroX = 445;
        s.heroPose = lerpPose(HERO_IDLE, HERO_PARRY_BRACE, u);
        s.heroShieldGlow = u * 0.78;
        if (p >= 0.23 && p < 0.29) s.fxEvents.push({ id: "v2_ex2_ew", sfx: "whoosh_heavy", x: s.enemyX });
      } else if (p < 0.48) {
        const u = (p - 0.30) / 0.18;
        s.enemyHp = hpStart;
        s.enemyX = lerp(738, 732, smooth(Math.min(1, u / 0.70)));
        s.enemyPose = evalPoseTrack(SKEL_OVERHEAD_BLOCKED_TRACK, u);
        s.enemySlash = u > 0.12 && u < 0.76;
        s.heroX = 445;
        s.heroPose = u < 0.65 ? HERO_PARRY_BRACE : lerpPose(HERO_PARRY_BRACE, HERO_PARRY_IMPACT, (u - 0.65) / 0.35);
        s.heroShieldGlow = 1.0;
        s.callout = u > 0.55 ? { text: "PARRY!", color: 0xffe066, x: 540, y: 300, scale: 1.10 } : null;
        if (p >= 0.42 && p < 0.47) {
          s.fxEvents.push({ id: "v2_ex2_parry", sfx: "shield_block", x: 548, sparks: { x: 548, y: 455, color: 0xffe066, n: 26 }, dust: { x: 734, y: 584 } });
        }
      } else if (p < 0.78) {
        // Active Hero Shield Bash drives the Ember Knight into a bouncing stagger!
        const u = (p - 0.48) / 0.30;
        if (u < 0.48) {
          const bu = smooth(u / 0.48);
          s.heroX = lerp(445, 558, bu);
          s.heroPose = lerpPose(HERO_PARRY_IMPACT, HERO_SHIELD_BASH, bu);
          s.heroShieldGlow = 1.0;
          s.enemyX = 732;
          s.enemyPose = SKEL_OVERHEAD_RECOIL;
          s.enemyHp = hpStart;
          if (u >= 0.40 && u < 0.48) {
            s.fxEvents.push({ id: "v2_ex2_bash", sfx: "shield_block", x: 640, sparks: { x: 640, y: 445, color: 0x7cebff, n: 26 }, dust: { x: 740, y: 584 } });
          }
        } else {
          const ru = (u - 0.48) / 0.52;
          s.heroX = lerp(558, 520, smooth(ru));
          s.heroPose = lerpPose(HERO_SHIELD_BASH, HERO_IDLE, smooth(ru));
          s.heroShieldGlow = Math.max(0, 1 - ru * 1.6);
          s.enemyX = lerp(732, 845, easeOut(ru));
          s.enemyLift = Math.sin(ru * Math.PI) * 20;
          s.enemySlideMode = ru < 0.70 ? "knockback_skid" : null;
          s.enemyPose = lerpPose(SKEL_OVERHEAD_RECOIL, SKEL_STAGGER, smooth(ru));
          s.enemyFlash = Math.max(0, 1 - ru * 2.2);
          s.enemyHp = lerp(hpStart, hpEnd, easeOut(ru));
          s.callout = { text: "SHIELD BASH!", color: 0x7cebff, x: 630, y: 295, scale: 1.12 };
        }
      } else {
        const u = smooth((p - 0.78) / 0.22);
        s.enemyHp = hpEnd;
        s.heroX = lerp(520, 445, u);
        s.heroPose = HERO_IDLE;
        s.enemyX = lerp(845, 855, u);
        s.enemyPose = lerpPose(SKEL_STAGGER, SKEL_IDLE, u);
      }
    }
  },

  // 3. Restored v2 Dive-In Counter Stab (labeled lunge_jab slide)
  hero_dive_stab: {
    id: "hero_dive_stab",
    label: "Dive-In Counter Stab",
    category: "hero_attack",
    duration: 2.15,
    hitStops: [{ frac: 0.48, dur: 0.09, shake: 11, punch: 0.07, who: "enemy" }],
    evaluate(p, s) {
      const { hpStart, hpEnd } = s;
      if (p < 0.26) {
        const u = smooth(p / 0.26);
        s.enemyHp = hpStart;
        s.heroX = lerp(445, 512, u);
        s.heroPose = lerpPose(HERO_IDLE, HERO_STAB_WIND, u);
        s.enemyX = 855;
        s.enemyPose = SKEL_IDLE;
        if (p >= 0.20 && p < 0.25) s.fxEvents.push({ id: "v2_ex3_hw", sfx: "whoosh_light", x: s.heroX });
      } else if (p < 0.50) {
        const u = (p - 0.26) / 0.24;
        s.enemyHp = hpStart;
        s.heroX = lerp(512, 588, easeOut(u));
        s.heroSlideMode = "lunge_jab";
        s.heroPose = lerpPose(HERO_STAB_WIND, HERO_STAB_HIT, smooth(u));
        s.heroSlash = u > 0.14;
        s.enemyX = 855;
        s.enemyPose = u > 0.35 ? lerpPose(SKEL_IDLE, SKEL_GUARD, smooth((u - 0.35) / 0.65)) : SKEL_IDLE;
        if (p >= 0.27 && p < 0.32) s.fxEvents.push({ id: "v2_ex3_jdust", sfx: "whoosh_light", x: 520, dust: { x: 520, y: 584 } });
        if (p >= 0.45 && p < 0.50) {
          s.fxEvents.push({ id: "v2_ex3_hit", sfx: "sword_hit", x: 778, sparks: { x: 778, y: 455, color: 0x7cebff, n: 24 }, dust: { x: 865, y: 584 } });
        }
      } else if (p < 0.74) {
        const u = (p - 0.50) / 0.24;
        s.heroX = lerp(588, 555, smooth(u));
        s.heroPose = lerpPose(HERO_STAB_HIT, HERO_IDLE, smooth(u));
        s.enemyX = lerp(855, 912, easeOut(u));
        s.enemySlideMode = u < 0.70 ? "knockback_skid" : null;
        s.enemyPose = lerpPose(SKEL_RECOIL_PEAK, SKEL_RECOIL_SETTLE, smooth(u));
        s.enemyFlash = Math.max(0, 1 - u * 2.2);
        s.enemyHp = lerp(hpStart, hpEnd, easeOut(u));
        s.callout = { text: "STAB!", color: 0x7cebff, x: 715, y: 305, scale: 1.08 };
      } else {
        const u = smooth((p - 0.74) / 0.26);
        s.enemyHp = hpEnd;
        s.heroX = lerp(555, 445, u);
        s.heroPose = HERO_IDLE;
        s.enemyX = lerp(912, 855, u);
        s.enemyPose = lerpPose(SKEL_RECOIL_SETTLE, SKEL_IDLE, u);
      }
    }
  },

  // 4. NEW HERO MOVE 1: Turnaround Spinning Slash (~0.52s real back-view turn + 360 slash ring, planted pivot, NO scaleX!)
  hero_spinning_slash: {
    id: "hero_spinning_slash",
    label: "Turnaround Spinning Slash",
    category: "hero_attack",
    duration: 2.15,
    hitStops: [{ frac: 0.52, dur: 0.10, shake: 12, punch: 0.08, who: "enemy" }],
    evaluate(p, s) {
      const { hpStart, hpEnd } = s;
      if (p < 0.28) {
        // Step into planted pivot & coil torso
        const u = smooth(p / 0.28);
        s.enemyHp = hpStart;
        s.heroX = lerp(445, 598, u);
        s.heroPose = lerpPose(HERO_IDLE, HERO_SPIN_COIL, u);
        s.enemyX = 855;
        s.enemyPose = lerpPose(SKEL_IDLE, SKEL_GUARD, u * 0.7);
        if (p >= 0.22 && p < 0.27) s.fxEvents.push({ id: "v2_spin_w", sfx: "whoosh_heavy", x: s.heroX });
      } else if (p < 0.53) {
        // ~0.53s real turnaround spin with planted pivot footwork + back-view cape/cap/scarf + 360 slash ring!
        const u = (p - 0.28) / 0.25;
        s.enemyHp = hpStart;
        s.heroX = lerp(598, 616, smooth(u)); // subtle planted pivot shift (zero foot slide!)
        s.heroSpinPhase = u;
        s.heroPose = lerpPose(HERO_SPIN_COIL, HERO_SPIN_FINISH, smooth(u));
        s.heroSlash = u > 0.68;
        s.enemyX = 855;
        s.enemyPose = SKEL_GUARD;
        if (p >= 0.34 && p < 0.39) s.fxEvents.push({ id: "v2_spin_whoosh", sfx: "whoosh_heavy", x: 610, dust: { x: 605, y: 584 } });
        if (p >= 0.49 && p < 0.53) {
          s.fxEvents.push({ id: "v2_spin_hit", sfx: "sword_hit", x: 755, sparks: { x: 755, y: 448, color: 0xffe066, n: 32 }, dust: { x: 845, y: 584 } });
        }
      } else if (p < 0.76) {
        const u = (p - 0.53) / 0.23;
        s.heroX = lerp(616, 570, smooth(u));
        s.heroPose = lerpPose(HERO_SPIN_FINISH, HERO_IDLE, smooth(u));
        s.enemyX = lerp(855, 918, easeOut(u));
        s.enemySlideMode = u < 0.72 ? "knockback_skid" : null;
        s.enemyPose = lerpPose(SKEL_RECOIL_PEAK, SKEL_RECOIL_SETTLE, smooth(u));
        s.enemyFlash = Math.max(0, 1 - u * 2.2);
        s.enemyHp = lerp(hpStart, hpEnd, easeOut(u));
        s.callout = { text: "SPIN SLASH!", color: 0xffe066, x: 705, y: 295, scale: 1.14 };
      } else {
        const u = smooth((p - 0.76) / 0.24);
        s.enemyHp = hpEnd;
        s.heroX = lerp(570, 445, u);
        s.heroPose = HERO_IDLE;
        s.enemyX = lerp(918, 855, u);
        s.enemyPose = lerpPose(SKEL_RECOIL_SETTLE, SKEL_IDLE, u);
      }
    }
  },

  // 5. Ember Knight Twin-Swing Pressure (High Cleave Blocked + Low Sweep Back-Hop Dodge + Knight Frustration Shake!)
  ember_twin_swing_dodge: {
    id: "ember_twin_swing_dodge",
    label: "Twin-Swing Block & Back-Hop Dodge",
    category: "enemy_attack",
    duration: 2.55,
    hitStops: [{ frac: 0.37, dur: 0.07, shake: 8, punch: 0.05, who: "both" }],
    evaluate(p, s) {
      s.enemyHp = s.hpStart;
      if (p < 0.26) {
        const u = smooth(p / 0.26);
        s.enemyX = lerp(855, 736, u);
        s.enemyPose = lerpPose(SKEL_IDLE, SKEL_OVERHEAD_WIND, u);
        s.heroX = 445;
        s.heroPose = lerpPose(HERO_IDLE, HERO_PARRY_BRACE, u);
        s.heroShieldGlow = u * 0.7;
        if (p >= 0.20 && p < 0.25) s.fxEvents.push({ id: "v2_ex4_w1", sfx: "whoosh_heavy", x: s.enemyX });
      } else if (p < 0.42) {
        const u = (p - 0.26) / 0.16;
        s.enemyX = 736;
        s.enemyPose = evalPoseTrack(SKEL_OVERHEAD_BLOCKED_TRACK, u);
        s.enemySlash = u > 0.12 && u < 0.76;
        s.heroX = 445;
        s.heroPose = u < 0.64 ? HERO_PARRY_BRACE : HERO_PARRY_IMPACT;
        s.heroShieldGlow = 0.95;
        if (p >= 0.35 && p < 0.41) {
          s.fxEvents.push({ id: "v2_ex4_blk", sfx: "shield_block", x: 548, sparks: { x: 548, y: 455, color: 0xffe066, n: 20 } });
        }
        s.callout = u > 0.45 ? { text: "BLOCK!", color: 0x7cebff, x: 535, y: 305, scale: 1.04 } : null;
      } else if (p < 0.70) {
        const u = (p - 0.42) / 0.28;
        s.enemyX = lerp(736, 716, smooth(u));
        s.enemyPose = u < 0.36
          ? lerpPose(SKEL_OVERHEAD_RECOIL, SKEL_SWEEP_WIND, smooth(u / 0.36))
          : evalPoseTrack(SKEL_SWEEP_TRACK, (u - 0.36) / 0.64);
        s.enemySlash = u > 0.44 && u < 0.92;
        const hopU = clamp(u / 0.54, 0, 1);
        s.heroX = u < 0.54 ? lerp(445, 305, smooth(hopU)) : lerp(305, 296, smooth((u - 0.54) / 0.46));
        s.heroLift = u < 0.54 ? Math.sin(hopU * Math.PI) * 38 : 0;
        s.heroPose = lerpPose(HERO_PARRY_IMPACT, HERO_DODGE, smooth(Math.min(1, u * 1.4)));
        s.callout = u > 0.46 ? { text: "DODGE!", color: 0x7cebff, x: 350, y: 305, scale: 1.06 } : null;
        if (p >= 0.50 && p < 0.56) s.fxEvents.push({ id: "v2_ex4_w2", sfx: "whoosh_heavy", x: s.enemyX });
        if (p >= 0.57 && p < 0.61) s.fxEvents.push({ id: "v2_ex4_land", sfx: "whoosh_light", x: 305, dust: { x: 305, y: 584 } });
      } else {
        const u = smooth((p - 0.70) / 0.30);
        s.heroX = lerp(296, 445, u);
        s.heroPose = lerpPose(HERO_DODGE, HERO_IDLE, u);
        s.enemyX = lerp(716, 855, u);
        // Brief frustrated taunt shake as knight steps back!
        s.enemyPose = u < 0.55 ? lerpPose(SKEL_SWEEP_FOLLOW, SKEL_TAUNT_SHAKE, u / 0.55) : lerpPose(SKEL_TAUNT_SHAKE, SKEL_IDLE, (u - 0.55) / 0.45);
      }
    }
  },

  // 6. NEW HERO MOVE 2: Slow, Heavy Horizontal Slash Across (wide wind-up, visibly slower weighty sweep!)
  hero_slow_horizontal_slash: {
    id: "hero_slow_horizontal_slash",
    label: "Slow Heavy Horizontal Slash",
    category: "hero_attack",
    duration: 2.50,
    hitStops: [{ frac: 0.60, dur: 0.11, shake: 13, punch: 0.08, who: "enemy" }],
    evaluate(p, s) {
      const { hpStart, hpEnd } = s;
      if (p < 0.32) {
        // Wide, deep low-back anticipation coil
        const u = smooth(p / 0.32);
        s.enemyHp = hpStart;
        s.heroX = lerp(445, 565, u);
        s.heroPose = lerpPose(HERO_IDLE, HERO_HORIZ_WIND, u);
        s.enemyX = 855;
        s.enemyPose = lerpPose(SKEL_IDLE, SKEL_GUARD, u * 0.5);
        if (p >= 0.25 && p < 0.31) s.fxEvents.push({ id: "v2_horiz_w", sfx: "whoosh_heavy", x: s.heroX });
      } else if (p < 0.61) {
        // Visibly slow, heavy 0.72s horizontal sweep across (nearly 3x slower than overhand chop!)
        const u = (p - 0.32) / 0.29;
        s.enemyHp = hpStart;
        s.heroX = lerp(565, 626, smooth(u));
        s.heroPose = u < 0.46
          ? lerpPose(HERO_HORIZ_WIND, HERO_HORIZ_MID, smooth(u / 0.46))
          : lerpPose(HERO_HORIZ_MID, HERO_HORIZ_HIT, smooth((u - 0.46) / 0.54));
        s.heroSlash = u > 0.18;
        s.enemyX = 855;
        s.enemyPose = SKEL_GUARD;
        if (p >= 0.56 && p < 0.61) {
          s.fxEvents.push({ id: "v2_horiz_hit", sfx: "sword_hit", x: 760, sparks: { x: 760, y: 452, color: 0xff9436, n: 30 }, dust: { x: 845, y: 584 } });
        }
      } else if (p < 0.80) {
        const u = (p - 0.61) / 0.19;
        s.heroX = lerp(626, 580, smooth(u));
        s.heroPose = lerpPose(HERO_HORIZ_HIT, HERO_HORIZ_FOLLOW, smooth(u));
        s.enemyX = lerp(855, 922, easeOut(u));
        s.enemySlideMode = u < 0.75 ? "knockback_skid" : null;
        s.enemyPose = lerpPose(SKEL_RECOIL_PEAK, SKEL_IMPALED_STAGGER, smooth(Math.min(1, u * 1.8)));
        s.enemyFlash = Math.max(0, 1 - u * 2.1);
        s.enemyHp = lerp(hpStart, hpEnd, easeOut(u));
        s.callout = { text: "HEAVY CLEAVE!", color: 0xffb347, x: 715, y: 292, scale: 1.14 };
      } else {
        const u = smooth((p - 0.80) / 0.20);
        s.enemyHp = hpEnd;
        s.heroX = lerp(580, 445, u);
        s.heroPose = lerpPose(HERO_HORIZ_FOLLOW, HERO_IDLE, u);
        s.enemyX = lerp(922, 855, u);
        s.enemyPose = lerpPose(SKEL_STAGGER, SKEL_IDLE, u);
      }
    }
  },

  // 7. Restored v2 Jump-Apex Leaping Overhead Guard-Break Slash (flipX=1, high 96px leap + tucked apex + landing bend!)
  hero_leap_guard_break: {
    id: "hero_leap_guard_break",
    label: "Jump-Apex Guard-Break Overhead",
    category: "hero_attack",
    duration: 2.35,
    hitStops: [{ frac: 0.54, dur: 0.13, shake: 15, punch: 0.10, who: "enemy" }],
    evaluate(p, s) {
      const { hpStart, hpEnd } = s;
      if (p < 0.28) {
        const u = smooth(p / 0.28);
        s.enemyHp = hpStart;
        s.enemyX = lerp(855, 818, u);
        s.enemyPose = lerpPose(SKEL_IDLE, SKEL_GUARD, u);
        s.heroX = lerp(445, 550, u);
        s.heroPose = lerpPose(HERO_IDLE, HERO_SLASH_HIGH_WIND, u);
        if (p >= 0.21 && p < 0.27) s.fxEvents.push({ id: "v2_ex5_hw", sfx: "whoosh_heavy", x: s.heroX });
      } else if (p < 0.55) {
        const u = (p - 0.28) / 0.27;
        s.enemyHp = hpStart;
        s.heroX = lerp(550, 646, smooth(u));
        s.heroLift = Math.sin(u * Math.PI) * 96;
        s.heroPose = u < 0.54
          ? lerpPose(HERO_SLASH_HIGH_WIND, HERO_JUMP_APEX, smooth(u / 0.54))
          : lerpPose(HERO_JUMP_APEX, HERO_SLASH_DOWN_HIT, smooth((u - 0.54) / 0.46));
        s.heroSlash = u > 0.35;
        s.enemyX = 818;
        s.enemyPose = SKEL_GUARD;
        if (p >= 0.51 && p < 0.55) {
          s.fxEvents.push({ id: "v2_ex5_gb", sfx: "sword_hit", x: 755, sparks: { x: 755, y: 442, color: 0xff9436, n: 36 }, dust: { x: 646, y: 584 } });
        }
      } else if (p < 0.78) {
        const u = (p - 0.55) / 0.23;
        s.heroX = lerp(646, 595, smooth(u));
        s.heroPose = u < 0.35 ? lerpPose(HERO_SLASH_DOWN_HIT, HERO_LANDING, u / 0.35) : lerpPose(HERO_LANDING, HERO_IDLE, (u - 0.35) / 0.65);
        s.enemyX = lerp(818, 905, easeOut(u));
        s.enemySlideMode = u < 0.72 ? "knockback_skid" : null;
        s.enemyPose = lerpPose(SKEL_RECOIL_PEAK, SKEL_STAGGER, smooth(u));
        s.enemyFlash = Math.max(0, 1 - u * 2.0);
        s.enemyHp = lerp(hpStart, hpEnd, easeOut(u));
        s.callout = { text: "GUARD BREAK!", color: 0xffe066, x: 725, y: 290, scale: 1.16 };
      } else {
        const u = smooth((p - 0.78) / 0.22);
        s.enemyHp = hpEnd;
        s.heroX = lerp(595, 465, u);
        s.heroPose = HERO_IDLE;
        s.enemyX = lerp(905, 855, u);
        s.enemyPose = lerpPose(SKEL_STAGGER, SKEL_IDLE, u);
      }
    }
  },

  // 8. NEW HERO MOVE 3: Finisher Thrust Through Skeleton -> Sword Lodged in Ribcage (>= 0.85s) -> Pull Free -> Kneel!
  hero_finisher_thrust_lodge: {
    id: "hero_finisher_thrust_lodge",
    label: "Finisher Thrust (Lodged Sword)",
    category: "finisher",
    duration: 3.30,
    hitStops: [
      { frac: 0.38, dur: 0.13, shake: 15, punch: 0.10, who: "enemy" }
    ],
    evaluate(p, s) {
      const { hpStart, hpEnd } = s;
      if (p < 0.26) {
        // Ember Knight desperation sweep blocked on hero buckler
        const u = smooth(p / 0.26);
        s.enemyHp = hpStart;
        s.enemyX = lerp(855, 756, u);
        s.enemyPose = u < 0.48 ? lerpPose(SKEL_IDLE, SKEL_SWEEP_WIND, smooth(u / 0.48)) : evalPoseTrack(SKEL_SWEEP_BLOCKED_TRACK, (u - 0.48) / 0.52);
        s.enemySlash = u > 0.52 && u < 0.90;
        s.heroX = 465;
        s.heroPose = lerpPose(HERO_IDLE, HERO_PARRY_BRACE, u);
        s.heroShieldGlow = u * 0.85;
        if (p >= 0.16 && p < 0.21) s.fxEvents.push({ id: "v2_fin_ew", sfx: "whoosh_heavy", x: s.enemyX });
        if (p >= 0.22 && p < 0.26) s.fxEvents.push({ id: "v2_fin_blk", sfx: "shield_block", x: 566, sparks: { x: 566, y: 455, color: 0xffe066, n: 20 } });
      } else if (p < 0.39) {
        // Forward thrust straight through the skeleton's ribcage!
        const u = (p - 0.26) / 0.13;
        s.enemyHp = hpStart;
        s.heroX = lerp(465, 622, easeOut(u));
        s.heroSlideMode = "lunge_jab";
        s.heroPose = u < 0.35 ? lerpPose(HERO_PARRY_BRACE, HERO_STAB_WIND, u / 0.35) : lerpPose(HERO_STAB_WIND, HERO_STAB_HIT, (u - 0.35) / 0.65);
        s.heroSlash = u > 0.30;
        s.enemyX = lerp(756, 774, smooth(u));
        s.enemyPose = SKEL_SWEEP_RECOIL;
        if (p >= 0.36 && p < 0.39) {
          s.fxEvents.push({ id: "v2_fin_imp", sfx: "sword_hit", x: 760, sparks: { x: 760, y: 446, color: 0xff9436, n: 36 }, dust: { x: 775, y: 584 } });
        }
      } else if (p < 0.69) {
        // Sword stays visibly lodged through the ribcage for ~0.99s! (blade tip behind back armor, hilt in front!)
        const u = (p - 0.39) / 0.30;
        s.heroWeaponHidden = true;
        s.enemyLodgedSword = { active: true, depth: 1.0, wobble: Math.max(0.25, 1 - u * 0.7) };
        s.heroX = lerp(622, 548, smooth(Math.min(1, u * 1.45)));
        s.heroPose = lerpPose(HERO_STAB_HIT, HERO_EMPTY_HAND_STEPBACK, smooth(Math.min(1, u * 1.4)));
        s.enemyX = lerp(774, 804, easeOut(Math.min(1, u * 1.3)));
        s.enemySlideMode = u < 0.35 ? "knockback_skid" : null;
        s.enemyPose = lerpPose(SKEL_RECOIL_PEAK, SKEL_STAGGER, smooth(u));
        s.enemyFlash = Math.max(0, 1 - u * 3.0);
        s.enemyHp = lerp(hpStart, hpEnd, easeOut(Math.min(1, u * 1.6)));
        s.callout = { text: "FINISHER!", color: 0xffe066, x: 700, y: 288, scale: 1.18 };
        if (p >= 0.50 && p < 0.54) {
          s.fxEvents.push({ id: "v2_fin_ember", sfx: "bone_rattle", x: 795, sparks: { x: 795, y: 448, color: 0xffb347, n: 18 } });
        }
      } else if (p < 0.84) {
        // Hero steps in, grabs hilt, and pulls the oak sword free with bone/ember sparks!
        const u = (p - 0.69) / 0.15;
        s.enemyHp = hpEnd;
        s.enemyX = 804;
        if (u < 0.42) {
          const gu = smooth(u / 0.42);
          s.heroWeaponHidden = true;
          s.enemyLodgedSword = { active: true, depth: 1.0, wobble: 0.4 };
          s.heroX = lerp(548, 672, gu);
          s.heroPose = lerpPose(HERO_EMPTY_HAND_STEPBACK, HERO_PULL_GRAB, gu);
          s.enemyPose = SKEL_IMPALED_STAGGER;
        } else if (u < 0.82) {
          const yu = smooth((u - 0.42) / 0.40);
          s.heroWeaponHidden = true;
          s.enemyLodgedSword = { active: true, depth: 1.0 - yu, wobble: 0.8 };
          s.heroX = lerp(672, 588, yu);
          s.heroPose = lerpPose(HERO_PULL_GRAB, HERO_PULL_YANK, yu);
          s.enemyPose = lerpPose(SKEL_IMPALED_STAGGER, SKEL_RECOIL_PEAK, yu);
          if (u >= 0.72 && u < 0.82) {
            s.fxEvents.push({ id: "v2_fin_pull", sfx: "whoosh_heavy", x: 750, sparks: { x: 750, y: 448, color: 0xffe066, n: 24 } });
          }
        } else {
          s.heroWeaponHidden = false;
          s.enemyLodgedSword = null;
          s.heroX = 568;
          s.heroPose = HERO_PULL_YANK;
          s.enemyPose = SKEL_RECOIL_PEAK;
        }
      } else {
        // Skeleton staggers back and drops onto one knee for the taunt!
        const u = (p - 0.84) / 0.16;
        s.enemyHp = hpEnd;
        s.heroX = lerp(568, 490, smooth(u));
        s.heroPose = lerpPose(HERO_PULL_YANK, HERO_IDLE, smooth(u));
        s.enemyX = lerp(804, 860, easeOut(u));
        s.enemySlideMode = u < 0.55 ? "knockback_skid" : null;
        s.enemyPose = lerpPose(SKEL_RECOIL_PEAK, SKEL_KNEEL, smooth(u));
      }
    }
  }
};

function buildEmberV2Choreography({
  unitId, pathId, familyId, variantId, gearId, outcome, isLastUnitBeforeBoss, reducedMotion,
  pathDef, variantDef, gearDef
}) {
  const enemySlashColor = variantDef.slashColor || variantDef.auraColor || 0xff9436;
  const heroSlashColor = gearDef.slashColor || 0xffe066;

  // Demo showcase plays all 8 self-contained clips from EMBER_MOVE_POOL (~22.8s sim + ~0.88s hitstops = ~23.7s real)
  const T_INTRO = 1.15;
  const clipOrder = [
    { clip: EMBER_MOVE_POOL.ember_sweep_hero_slide_thrust, hpStart: 1.00, hpEnd: 0.84 },
    { clip: EMBER_MOVE_POOL.ember_overhead_hero_parry_bash, hpStart: 0.84, hpEnd: 0.72 },
    { clip: EMBER_MOVE_POOL.hero_dive_stab, hpStart: 0.72, hpEnd: 0.60 },
    { clip: EMBER_MOVE_POOL.hero_spinning_slash, hpStart: 0.60, hpEnd: 0.48 },
    { clip: EMBER_MOVE_POOL.ember_twin_swing_dodge, hpStart: 0.48, hpEnd: 0.48 },
    { clip: EMBER_MOVE_POOL.hero_slow_horizontal_slash, hpStart: 0.48, hpEnd: 0.34 },
    { clip: EMBER_MOVE_POOL.hero_leap_guard_break, hpStart: 0.34, hpEnd: 0.20 },
    { clip: EMBER_MOVE_POOL.hero_finisher_thrust_lodge, hpStart: 0.20, hpEnd: 0.10 }
  ];

  const schedule = [];
  const hitStops = [];
  let cursor = T_INTRO;
  for (const item of clipOrder) {
    const start = cursor;
    const end = cursor + item.clip.duration;
    schedule.push({ ...item, start, end });
    if (!reducedMotion && item.clip.hitStops) {
      for (const hs of item.clip.hitStops) {
        hitStops.push({ at: start + item.clip.duration * hs.frac, dur: hs.dur, shake: hs.shake, punch: hs.punch, who: hs.who });
      }
    }
    cursor = end;
  }
  const T_CLIPS_END = cursor;
  const T_OUTRO_END = T_CLIPS_END + 2.25;
  const extraStopTime = hitStops.reduce((s, h) => s + h.dur, 0);
  const duration = Number((T_OUTRO_END + extraStopTime).toFixed(2));

  function evaluate(realT) {
    const { simT: t, inStop, stop } = mapRealToSim(realT, hitStops, reducedMotion);
    const s = {
      heroX: 445, heroLift: 0, heroPose: HERO_IDLE, heroFlash: 0, heroShieldGlow: 0, heroSlash: false,
      heroSlideMode: null, heroSpinPhase: null, heroWeaponHidden: false,
      enemyX: 855, enemyLift: 0, enemyPose: SKEL_IDLE, enemyFacing: -1, enemyAlpha: 1, enemyFlash: 0, enemyHidden: false,
      enemySlash: false, enemySlideMode: null, enemyLodgedSword: null,
      heroHp: 1.0, enemyHp: 1.0,
      callout: null, taunt: null,
      subtitle: `${pathDef.label} • ${variantDef.name} (${variantDef.scale.toFixed(1)}×)`,
      fxEvents: [],
      hpStart: 1.0, hpEnd: 1.0
    };

    if (t < T_INTRO) {
      const u = smooth(t / T_INTRO);
      s.heroX = lerp(300, 445, u);
      s.heroPose = t < 0.85 ? HERO_RUN : lerpPose(HERO_RUN, HERO_IDLE, smooth((t - 0.85) / 0.30));
      s.enemyX = lerp(990, 855, u);
      s.enemyPose = t < 0.85 ? SKEL_STEP : lerpPose(SKEL_STEP, SKEL_IDLE, smooth((t - 0.85) / 0.30));
      if (t >= 0.25 && t < 0.33) s.fxEvents.push({ id: "v2_intro", sfx: "bone_rattle", x: s.enemyX });
    } else if (t < T_CLIPS_END) {
      for (const seg of schedule) {
        if (t >= seg.start && t < seg.end) {
          const p = (t - seg.start) / (seg.end - seg.start);
          s.hpStart = seg.hpStart;
          s.hpEnd = seg.hpEnd;
          s.enemyHp = seg.hpStart;
          seg.clip.evaluate(p, s);
          break;
        }
      }
    } else {
      // Outro: Kneeling Shaking Taunt + Dust-Puff Retreat + Tall Hero Victory Pose!
      const ot = t - T_CLIPS_END;
      s.enemyHp = 0.10;
      s.heroX = 490;
      if (ot < 1.45) {
        s.heroPose = HERO_IDLE;
        s.enemyX = 860;
        s.enemyPose = { ...SKEL_KNEEL, crouch: SKEL_KNEEL.crouch + Math.sin(t * 9) * 2.5, tauntChatter: 0.9 };
        s.taunt = { text: "Still not done... I'll be back!", x: 855, y: 335, color: 0xff9436 };
        s.subtitle = `${variantDef.name}: "Still not done... I'll be back!"`;
      } else {
        const fu = clamp((ot - 1.45) / 1.30, 0, 1);
        s.heroPose = lerpPose(HERO_IDLE, HERO_VICTORY, smooth(Math.min(1, (ot - 1.45) / 0.45)));
        s.enemyX = lerp(860, 1210, smooth(fu));
        s.enemyPose = fu < 0.20 ? lerpPose(SKEL_KNEEL, SKEL_STEP, fu / 0.20) : SKEL_STEP;
        s.enemyAlpha = fu > 0.72 ? clamp(1 - (fu - 0.72) / 0.28, 0, 1) : 1;
        s.callout = ot > 1.85 ? { text: "UNIT 2 CLEAR!", color: 0x2e9e5b, x: 640, y: 256, scale: 1.16 } : null;
        if (ot >= 1.46 && ot < 1.54) {
          s.fxEvents.push({ id: "v2_flee", sfx: "victory_fanfare", x: 640, dust: { x: 860, y: 584 } });
        }
      }
    }

    const midX = s.enemyHidden ? s.heroX + 110 : (s.heroX + s.enemyX) * 0.5;
    const camFocusX = clamp(lerp(640, midX, 0.45), 510, 770);
    const baseFocusY = 456;
    const baseZoom = 1.28;
    const camFocusY = s.heroLift > 18 ? lerp(baseFocusY, baseFocusY - 12, Math.min(1, s.heroLift / 96)) : baseFocusY;
    let camZoom = s.heroLift > 18 ? Math.min(baseZoom - 0.04, 1.24) : baseZoom;
    let camShake = 0;
    if (inStop && stop) {
      camShake = stop.shake;
      camZoom += stop.punch;
      if (stop.who === "enemy" || stop.who === "both") s.enemyFlash = 1.0;
      if (stop.who === "hero" || stop.who === "both") s.heroFlash = 0.9;
    }

    return {
      simT: t, inStop,
      hero: {
        x: s.heroX, lift: s.heroLift, pose: s.heroPose, flash: s.heroFlash, shieldGlow: s.heroShieldGlow,
        slash: s.heroSlash, slashColor: heroSlashColor, bowDraw: 0, staffCast: 0,
        slideMode: s.heroSlideMode, spinPhase: s.heroSpinPhase, weaponHidden: s.heroWeaponHidden
      },
      enemy: {
        x: s.enemyX, lift: s.enemyLift, pose: s.enemyPose, facing: s.enemyFacing, alpha: s.enemyAlpha,
        flash: s.enemyFlash, hidden: s.enemyHidden, clawSlash: false, slash: s.enemySlash,
        slashColor: enemySlashColor, slashSource: "weapon", lanternBoost: 0, holdingBoulder: false,
        slideMode: s.enemySlideMode, lodgedSword: s.enemyLodgedSword
      },
      fox: { visible: false },
      heroHp: s.heroHp, enemyHp: s.enemyHp, callout: s.callout, taunt: s.taunt, subtitle: s.subtitle, projectiles: [], fxEvents: s.fxEvents,
      shatterTrigger: false, dissolveTrigger: false, crumbleTrigger: false, crumbleMode: "rubble",
      camera: { zoom: camZoom, focusX: camFocusX, focusY: camFocusY, shake: camShake }
    };
  }

  return {
    config: { unitId, path: pathId, family: familyId, variant: variantId, variantName: variantDef.name, scale: variantDef.scale, gear: gearId, outcome, isLastUnitBeforeBoss, reducedMotion, enhanced: true },
    duration,
    theme: pathDef.theme,
    evaluate
  };
}

export function generateEnhancedSkeletonFight(config = {}) {
  const unitId = config.unitId || "unit-1";
  const pathId = config.path || "number-wilds";
  const pathDef = SKINS.paths[pathId] || SKINS.paths["number-wilds"];
  const familyId = "skeleton";
  const unitIndex = config.unitIndex ?? 0;
  const unitCount = config.unitCount ?? 3;
  const isLastUnitBeforeBoss = Boolean(config.isLastUnitBeforeBoss);
  const gearId = config.gear || "oak_sword";
  const gearDef = SKINS.heroGear[gearId] || SKINS.heroGear.oak_sword;
  const outcome = config.outcome === "lose" ? "lose" : "win";
  const reducedMotion = Boolean(config.reducedMotion);

  const variantId = config.variant || (unitCount <= 1 ? "ember" : (unitIndex === 0 ? "scout" : (unitIndex >= unitCount - 1 ? "brute" : "ember")));
  const variantDef = SKINS.families.skeleton.variants[variantId] || SKINS.families.skeleton.variants.ember;
  if (pathId === "number-wilds" && variantId === "ember" && outcome === "win" && (gearDef.weaponType === "sword" || gearDef.weaponType === "melee") && !reducedMotion) {
    return buildEmberV2Choreography({
      unitId, pathId, familyId, variantId, gearId, outcome, isLastUnitBeforeBoss, reducedMotion,
      pathDef, variantDef, gearDef
    });
  }
    const isBrute = variantDef.scale >= 1.2;
  const rand = mulberry32(hashString(`${unitId}|${pathId}|${gearId}|${outcome}`));
  const foxSeed = hashString(`${unitId}|fox`);
  const enemyTorsoY = Math.round(584 - 160 * 0.7466 * (variantDef.scale || 1));

  const heroPool = MOVE_POOLS.heroMoves[gearId] || MOVE_POOLS.heroMoves.oak_sword;
  const rawEnemyPool = MOVE_POOLS.enemyMoves.skeleton;
  const enemyPool = rawEnemyPool.filter((m) => !m.variantOnly || m.variantOnly === variantId);
  const enemyHitMoves = enemyPool.filter((m) => m.hitsHero);
  const enemyDefMoves = enemyPool.filter((m) => !m.hitsHero);

  function pickMove(pool, prevId, preferVariantOnly = false) {
    if (!pool.length) return rawEnemyPool[0];
    if (preferVariantOnly) {
      const special = pool.filter((m) => m.variantOnly === variantId && m.id !== prevId);
      if (special.length) return special[Math.floor(rand() * special.length)];
    }
    const filtered = pool.length > 1 ? pool.filter((m) => m.id !== prevId) : pool;
    return filtered[Math.floor(rand() * filtered.length)];
  }

  // Strictly 6 alternating exchanges (3 aggressive skeleton attacks + 3 hero attacks!)
  const exchanges = [];
  let cursor = 1.10;
  const numEx = reducedMotion ? 3 : 6;
  let lastHeroId = null;
  let lastEnemyId = null;

  for (let i = 0; i < numEx; i++) {
    const isLastEx = (i === numEx - 1);
    let move;
    if (outcome === "win") {
      if (isLastEx) {
        move = { ...heroPool[heroPool.length - 1], side: "hero", isFinisher: true };
      } else if (reducedMotion ? i === 1 : i === 4) {
        const picked = pickMove(enemyHitMoves, lastEnemyId, variantId === "brute");
        lastEnemyId = picked.id;
        move = { ...picked, side: "enemy" };
      } else if (i % 2 === 0) {
        const picked = pickMove(enemyDefMoves, lastEnemyId, i === 2);
        lastEnemyId = picked.id;
        move = { ...picked, side: "enemy" };
      } else {
        const normalHero = heroPool.slice(0, Math.max(1, heroPool.length - 1));
        const picked = pickMove(normalHero, lastHeroId);
        lastHeroId = picked.id;
        move = { ...picked, side: "hero" };
      }
    } else {
      if (isLastEx) {
        const picked = pickMove(enemyHitMoves, lastEnemyId, variantId === "brute");
        lastEnemyId = picked.id;
        move = { ...picked, side: "enemy", isLoseKnockback: true };
      } else if (reducedMotion ? i === 1 : i === 3) {
        const picked = pickMove(enemyHitMoves, lastEnemyId, false);
        lastEnemyId = picked.id;
        move = { ...picked, side: "enemy" };
      } else if (i % 2 === 1) {
        const picked = pickMove(enemyDefMoves, lastEnemyId, true);
        lastEnemyId = picked.id;
        move = { ...picked, side: "enemy" };
      } else {
        const normalHero = heroPool.slice(0, Math.max(1, heroPool.length - 1));
        const picked = pickMove(normalHero, lastHeroId);
        lastHeroId = picked.id;
        move = { ...picked, side: "hero" };
      }
    }
    const dur = reducedMotion ? move.dur * 0.68 : move.dur;
    const track = move.side === "enemy"
      ? buildSkeletonTrack(move.kind, isBrute)
      : buildHeroAttackTrack(move.kind, gearDef.weaponType);
    exchanges.push({ ...move, start: cursor, end: cursor + dur, dur, idx: i, track });
    cursor += dur;
  }

  const outroDur = reducedMotion ? 1.7 : 2.85;
  const totalSimDur = cursor + outroDur;
  const tauntLine = MOVE_POOLS.tauntLines[Math.floor(rand() * MOVE_POOLS.tauntLines.length)];
  const gloatLine = MOVE_POOLS.loseGloatLines[Math.floor(rand() * MOVE_POOLS.loseGloatLines.length)];

  const hitStops = [];
  if (!reducedMotion) {
    for (const ex of exchanges) {
      if (ex.kind === "skel_heavy_combo") {
        hitStops.push({ at: ex.start + ex.dur * 0.39, dur: 0.07, shake: 9, punch: 0.06, who: "both" });
        hitStops.push({ at: ex.start + ex.dur * 0.66, dur: ex.isLoseKnockback ? 0.14 : 0.11, shake: 16, punch: 0.11, who: "hero" });
      } else {
        const impactFrac = ex.side === "enemy" && ex.heroDefense === "dodge" ? null : 0.54;
        if (impactFrac !== null) {
          const isBig = ex.isFinisher || ex.isLoseKnockback;
          hitStops.push({
            at: ex.start + ex.dur * impactFrac,
            dur: isBig ? 0.14 : 0.09,
            shake: isBig ? 16 : 9,
            punch: isBig ? 0.11 : 0.07,
            who: ex.side === "hero" ? "enemy" : (ex.hitsHero ? "hero" : "both")
          });
        }
      }
    }
  }
  const extraStopTime = hitStops.reduce((s, h) => s + h.dur, 0);
  const duration = Number((totalSimDur + extraStopTime).toFixed(2));

  // Wide scale-aware combat spacing: weapon tips stop right at shield face (zero penetration!)
  const enemyStrikeX = isBrute ? 698 : (variantDef.scale <= 0.85 ? 635 : 658);
  const heroStrikeX = isBrute ? 660 : 690;
  const enemySlashColor = variantDef.slashColor || variantDef.auraColor || 0xff7b29;

  function evaluate(realT) {
    const { simT: t, inStop, stop } = mapRealToSim(realT, hitStops, reducedMotion);
    let heroX = 415, heroLift = 0, heroPose = HERO_IDLE, heroFlash = 0, heroShieldGlow = 0, heroSlash = false, heroSlashColor = gearDef.slashColor;
    let bowDraw = 0, staffCast = 0;
    let enemyX = 865, enemyLift = 0, enemyPose = SKEL_IDLE, enemyFacing = -1, enemyAlpha = 1, enemyFlash = 0, enemyHidden = false;
    let enemySlash = false;
    let heroHp = 1.0, enemyHp = 1.0;
    let callout = null, taunt = null, subtitle = `${pathDef.label} • ${variantDef.name} (${variantDef.scale.toFixed(1)}×)`;
    let projectiles = [], fxEvents = [];
    let shatterTrigger = false;

    let heroHitAge = 99;
    for (const ex of exchanges) {
      const hitFrac = ex.kind === "skel_heavy_combo" ? 0.66 : 0.54;
      const hitAt = ex.start + ex.dur * hitFrac;
      if (ex.side === "enemy" && ex.hitsHero && t >= hitAt) heroHitAge = Math.min(heroHitAge, t - hitAt);
    }

    const foxIntent = (mode, assistU = null) => gearDef.hasFox
      ? { visible: true, mode, heroX, enemyX, assistU, heroHitAge, seed: foxSeed, x: heroX, lift: 0 }
      : { visible: false };
    let fox = foxIntent("follow");

    for (const ex of exchanges) {
      if (t >= ex.end) {
        if (ex.side === "hero") enemyHp = Math.max(0.08, enemyHp - (ex.dmg || 0.24));
        if (ex.side === "enemy" && ex.hitsHero) heroHp = Math.max(0.22, heroHp - (ex.dmg || 0.22));
        if (ex.isFinisher) enemyHp = 0;
        if (ex.isLoseKnockback) heroHp = 0.12;
      }
    }

    if (t < 1.10) {
      // Smooth step-in intro (capped velocity so FootStepper takes crisp planted steps!)
      const u = smooth(t / 1.10);
      heroX = lerp(335, 415, u);
      heroPose = t < 0.78 ? lerpPose(HERO_RUN, HERO_IDLE, smooth(t / 0.78) * 0.4) : lerpPose(HERO_RUN, HERO_IDLE, smooth((t - 0.78) / 0.32));
      enemyX = lerp(975, 865, u);
      enemyPose = t < 0.78 ? SKEL_STEP : lerpPose(SKEL_STEP, SKEL_IDLE, smooth((t - 0.78) / 0.32));
      fox = foxIntent("follow");
      if (t >= 0.30 && t < 0.38) fxEvents.push({ id: "gen_intro", sfx: "bone_rattle", x: enemyX });
    } else if (t < cursor) {
      const ex = exchanges.find((e) => t >= e.start && t < e.end) || exchanges[exchanges.length - 1];
      const lt = t - ex.start;
      const p = clamp(lt / ex.dur, 0, 1);
      const eid = "ex" + ex.idx;

      if (ex.side === "hero") {
        heroPose = evalPoseTrack(ex.track, p);
        const isRanged = ex.kind.startsWith("ranged_");
        if (isRanged) {
          heroX = 415; enemyX = 865;
          if (p < 0.38) {
            bowDraw = gearDef.weaponType === "bow" ? smooth(p / 0.36) : 0;
            staffCast = gearDef.weaponType === "staff" ? smooth(p / 0.36) * (ex.isFinisher ? 1.35 : 1.0) : 0;
            if (p >= 0.30 && p < 0.36) fxEvents.push({ id: eid + "_w", sfx: ex.sfxWind, x: heroX });
          } else if (p < 0.56) {
            const u = (p - 0.38) / 0.18;
            const launchY = 456;
            const px = lerp(495, 825, u);
            const py = lerp(launchY, enemyTorsoY, u) - Math.sin(u * Math.PI) * 14;
            const pRot = Math.atan2((enemyTorsoY - launchY) - Math.cos(u * Math.PI) * 14 * Math.PI, 825 - 495);
            projectiles.push({ type: gearDef.projectile, x: px, y: py, scale: ex.isFinisher ? 1.35 : 1.0, rot: gearDef.projectile === "arrow" ? pRot : 0 });
            if (p >= 0.52 && p < 0.56) fxEvents.push({ id: eid + "_h", sfx: ex.sfxHit, x: 825, sparks: { x: 825, y: enemyTorsoY, color: gearDef.slashColor, n: ex.isFinisher ? 38 : 24 } });
          } else {
            const u = (p - 0.56) / 0.44;
            // Stagger back-step + head snap + weapon wobble!
            enemyX = u < 0.45 ? lerp(865, 912, easeOut(u / 0.45)) : lerp(912, 865, smooth((u - 0.45) / 0.55));
            enemyPose = u < 0.35 ? lerpPose(SKEL_RECOIL_PEAK, SKEL_RECOIL_SETTLE, u / 0.35) : lerpPose(SKEL_RECOIL_SETTLE, SKEL_IDLE, smooth((u - 0.35) / 0.65));
            enemyFlash = u < 0.28 ? 1 - u / 0.28 : 0;
            callout = { text: ex.label, color: gearDef.slashColor, x: 755, y: 312 - u * 20, scale: ex.isFinisher ? 1.28 : 1.08 };
          }
        } else {
          // Melee / Leap Overhead Smash (step-friendly velocity, fox assist ONLY on fox_combo!)
          const isLeap = ex.kind.startsWith("leap_smash");
          const isFoxCombo = ex.id === "fox_combo";
          if (p < 0.36) {
            const u = smooth(p / 0.36);
            heroX = lerp(415, isLeap ? 565 : heroStrikeX - 45, u);
            if (isFoxCombo) fox = foxIntent("assist", p / 0.58);
            if (p >= 0.28 && p < 0.34) fxEvents.push({ id: eid + "_w", sfx: ex.sfxWind, x: heroX });
          } else if (p < 0.56) {
            const u = (p - 0.36) / 0.20;
            heroX = lerp(isLeap ? 565 : heroStrikeX - 45, heroStrikeX, easeOut(u));
            heroLift = isLeap ? Math.sin(u * Math.PI) * 90 : 0;
            heroSlash = u > 0.14;
            enemyX = lerp(865, 855, u);
            enemyPose = u > 0.78 ? SKEL_RECOIL_PEAK : SKEL_IDLE;
            if (isFoxCombo) fox = foxIntent("assist", p / 0.58);
            if (p >= 0.52 && p < 0.56) fxEvents.push({ id: eid + "_h", sfx: ex.sfxHit, x: 765, sparks: { x: 765, y: enemyTorsoY, color: gearDef.slashColor, n: ex.isFinisher ? 40 : 26 } });
          } else {
            const u = (p - 0.56) / 0.44;
            heroX = lerp(heroStrikeX, 415, smooth(u));
            heroLift = 0;
            enemyX = u < 0.45 ? lerp(855, 912, easeOut(u / 0.45)) : lerp(912, 865, smooth((u - 0.45) / 0.55));
            enemyPose = u < 0.38 ? lerpPose(SKEL_RECOIL_PEAK, SKEL_RECOIL_SETTLE, u / 0.38) : lerpPose(SKEL_RECOIL_SETTLE, SKEL_IDLE, smooth((u - 0.38) / 0.62));
            enemyFlash = u < 0.28 ? 1 - u / 0.28 : 0;
            fox = foxIntent("follow");
            callout = { text: ex.label, color: gearDef.slashColor, x: 745, y: 310 - u * 22, scale: ex.isFinisher ? 1.28 : 1.08 };
          }
        }
      } else if (ex.kind === "skel_heavy_combo") {
        // Grave Brute 1.3x two-hit combo: safe overhead chop onto shield -> low coil -> massive cleave!
        enemyPose = evalPoseTrack(ex.track, p);
        if (p < 0.30) {
          const u = smooth(p / 0.30);
          enemyX = lerp(865, enemyStrikeX + 18, u);
          heroX = lerp(415, 432, u);
          heroPose = lerpPose(HERO_IDLE, HERO_PARRY_BRACE, smooth(Math.max(0, (p - 0.14) / 0.16)));
          heroShieldGlow = p > 0.18 ? 0.55 : 0;
          if (p >= 0.22 && p < 0.28) fxEvents.push({ id: eid + "_w1", sfx: "whoosh_heavy", x: enemyX });
        } else if (p < 0.43) {
          const u = (p - 0.30) / 0.13;
          enemyX = lerp(enemyStrikeX + 18, enemyStrikeX, easeOut(u));
          enemySlash = true;
          heroX = lerp(432, 422, u);
          heroPose = u > 0.55 ? HERO_PARRY_IMPACT : HERO_PARRY_BRACE;
          heroShieldGlow = 1.0;
          // Sparks right at hero's shield face (x = 492)!
          if (p >= 0.37 && p < 0.41) fxEvents.push({ id: eid + "_h1", sfx: "metal_clang", x: 492, sparks: { x: 492, y: 446, color: 0xffe066, n: 26 } });
        } else if (p < 0.56) {
          const u = smooth((p - 0.43) / 0.13);
          enemyX = lerp(enemyStrikeX, enemyStrikeX + 14, u);
          heroX = lerp(422, 412, u);
          heroPose = lerpPose(HERO_PARRY_IMPACT, HERO_PARRY_BRACE, u);
          heroShieldGlow = 0.45;
          if (p >= 0.50 && p < 0.55) fxEvents.push({ id: eid + "_w2", sfx: "whoosh_heavy", x: enemyX });
        } else if (p < 0.69) {
          const u = (p - 0.56) / 0.13;
          enemyX = lerp(enemyStrikeX + 14, enemyStrikeX - 10, easeOut(u));
          enemySlash = true;
          heroX = lerp(412, 385, easeOut(u));
          heroPose = lerpPose(HERO_PARRY_BRACE, HERO_RECOIL_PEAK, u);
          if (p >= 0.64 && p < 0.68) fxEvents.push({ id: eid + "_h2", sfx: "hero_hit", x: 486, sparks: { x: 486, y: 446, color: 0xff6b6b, n: 32 } });
        } else {
          const u = (p - 0.69) / 0.31;
          enemyX = lerp(enemyStrikeX - 10, 865, smooth(u));
          const recTarget = ex.isLoseKnockback ? 320 : 352;
          heroX = ex.isLoseKnockback
            ? lerp(385, recTarget, smooth(u))
            : (u < 0.45 ? lerp(385, recTarget, easeOut(u / 0.45)) : lerp(recTarget, 415, smooth((u - 0.45) / 0.55)));
          heroPose = u < 0.35 ? HERO_RECOIL_PEAK : lerpPose(HERO_RECOIL_PEAK, HERO_IDLE, smooth((u - 0.35) / 0.65));
          heroFlash = u < 0.28 ? 1 - u / 0.28 : 0;
          callout = { text: ex.label, color: 0xff6b6b, x: 520, y: 315 - u * 20, scale: 1.18 };
        }
      } else {
        // Hand-tuned single-hit Skeleton moves: overhead_chop, horizontal_sweep, lunge_stab, shield_bash
        enemyPose = evalPoseTrack(ex.track, p);
        const isDodge = ex.heroDefense === "dodge";
        const isHit = Boolean(ex.hitsHero);

        if (p < 0.43) {
          const u = smooth(p / 0.43);
          enemyX = lerp(865, enemyStrikeX + 24, u);
          if (isDodge) {
            heroX = lerp(415, 405, u);
            heroPose = lerpPose(HERO_IDLE, HERO_DODGE, smooth(Math.max(0, (p - 0.26) / 0.17)));
          } else {
            heroX = lerp(415, 432, u);
            heroPose = lerpPose(HERO_IDLE, HERO_PARRY_BRACE, smooth(Math.max(0, (p - 0.20) / 0.23)));
            heroShieldGlow = p > 0.26 ? 0.5 : 0;
          }
          if (p >= 0.35 && p < 0.41) fxEvents.push({ id: eid + "_w", sfx: ex.sfxWind, x: enemyX });
        } else if (p < 0.56) {
          const u = (p - 0.43) / 0.13;
          enemyX = lerp(enemyStrikeX + 24, enemyStrikeX - (isHit ? 14 : 0), easeOut(u));
          enemySlash = true;
          if (isDodge) {
            heroX = lerp(405, 342, smooth(u));
            heroPose = HERO_DODGE;
          } else if (isHit) {
            heroX = lerp(432, 400, easeOut(u));
            heroPose = lerpPose(HERO_PARRY_BRACE, HERO_RECOIL_PEAK, u);
            heroShieldGlow = 0.2;
            if (p >= 0.52 && p < 0.56) fxEvents.push({ id: eid + "_h", sfx: ex.sfxHit, x: 486, sparks: { x: 486, y: 446, color: 0xff6b6b, n: 26 } });
          } else {
            heroX = lerp(432, 422, u);
            heroPose = u > 0.55 ? HERO_PARRY_IMPACT : HERO_PARRY_BRACE;
            heroShieldGlow = 1.0;
            // Sparks right at hero's shield face!
            if (p >= 0.52 && p < 0.56) fxEvents.push({ id: eid + "_h", sfx: ex.sfxHit, x: 492, sparks: { x: 492, y: 446, color: 0xffe066, n: 28 } });
          }
        } else {
          const u = (p - 0.56) / 0.44;
          enemyX = lerp(enemyStrikeX - (isHit ? 14 : 0), 865, smooth(u));
          if (isDodge) {
            heroX = u < 0.30 ? 342 : lerp(342, 415, smooth((u - 0.30) / 0.70));
            heroPose = lerpPose(HERO_DODGE, HERO_IDLE, smooth(u));
            callout = { text: ex.label, color: 0x7cebff, x: 450, y: 315 - u * 18, scale: 1.08 };
          } else if (isHit) {
            const recTarget = ex.isLoseKnockback ? 320 : 356;
            heroX = ex.isLoseKnockback
              ? lerp(400, recTarget, smooth(u))
              : (u < 0.45 ? lerp(400, recTarget, easeOut(u / 0.45)) : lerp(recTarget, 415, smooth((u - 0.45) / 0.55)));
            heroPose = u < 0.38 ? HERO_RECOIL_PEAK : lerpPose(HERO_RECOIL_PEAK, HERO_IDLE, smooth((u - 0.38) / 0.62));
            heroFlash = u < 0.28 ? 1 - u / 0.28 : 0;
            callout = { text: ex.label, color: 0xff6b6b, x: 515, y: 315 - u * 18, scale: 1.12 };
          } else {
            heroX = lerp(422, 415, smooth(u));
            heroPose = lerpPose(HERO_PARRY_IMPACT, HERO_IDLE, smooth(u));
            heroShieldGlow = Math.max(0, 0.85 * (1 - u * 2.2));
            callout = { text: ex.label, color: 0xffe066, x: 525, y: 315 - u * 18, scale: 1.10 };
          }
        }
      }
    } else {
      // OUTRO (Win+Destroy, Win+Taunt+Back-pedal Flee, or Lose+Gloat)
      const ot = t - cursor;
      if (outcome === "win") {
        heroX = 415;
        heroPose = lerpPose(HERO_IDLE, HERO_VICTORY, smooth(clamp(ot / 0.45, 0, 1)));
        fox = foxIntent("cheer");
        if (ot >= 0.06 && ot < 0.14) fxEvents.push({ id: "gen_vic", sfx: "victory_sting", x: 640 });
        if (isLastUnitBeforeBoss) {
          enemyHidden = ot > 0.12;
          shatterTrigger = ot >= 0.02;
          if (ot >= 0.02 && ot < 0.14) {
            fxEvents.push({ id: "gen_defeat", sfx: "bone_shatter", x: 865 });
          }
          callout = { text: "UNIT CLEAR!", color: 0x2e9e5b, x: 640, y: 270, scale: 1.35 };
          subtitle = `${variantDef.name} defeated for good! — Ready for the Quarter Boss!`;
        } else {
          // Taunt with jaw chatter -> back-pedal/scurry off right (NO scaleX flip, crisp planted steps!)
          if (ot < 1.15) {
            enemyX = 865;
            enemyPose = lerpPose(SKEL_IDLE, SKEL_TAUNT, smooth(clamp(ot / 0.25, 0, 1)));
            taunt = { text: tauntLine, x: 830, y: isBrute ? 320 : 342, color: 0xf5b82e };
          } else {
            const fu = clamp((ot - 1.15) / 1.55, 0, 1);
            enemyX = lerp(865, 1340, easeIn(fu));
            enemyFacing = -1;
            enemyPose = lerpPose(SKEL_FLEE_A, SKEL_FLEE_B, Math.sin(t * 14) * 0.5 + 0.5);
          }
          callout = { text: "UNIT CLEAR!", color: 0x2e9e5b, x: 460, y: 256, scale: 1.24 };
          subtitle = `${variantDef.name} retreats: "${tauntLine}"`;
        }
      } else {
        // Lose: hero retreats smoothly with planted steps; enemy gloats with jaw chatter!
        const ru = smooth(clamp(ot / 1.1, 0, 1));
        heroX = lerp(320, 225, ru);
        heroPose = lerpPose(HERO_RECOIL_PEAK, HERO_IDLE, smooth(clamp(ot / 0.85, 0, 1)));
        fox = foxIntent("retreat");
        enemyX = 865;
        enemyPose = lerpPose(SKEL_IDLE, SKEL_TAUNT, smooth(clamp(ot / 0.35, 0, 1)));
        callout = { text: "Keep practicing!", color: 0xf5b82e, x: 430, y: 256, scale: 1.16 };
        taunt = { text: gloatLine, x: 855, y: isBrute ? 320 : 342, color: 0xf5b82e };
        subtitle = `${variantDef.name}: "${gloatLine}" — Try again anytime!`;
      }
    }

    const midX = enemyHidden ? heroX + 110 : (heroX + enemyX) * 0.5;
    let camFocusX = clamp(lerp(640, midX, 0.50), 500, 780);
    // Extra headroom for 1.3x Grave Brute so weapon tips stay cleanly below top HUD bar!
    const baseFocusY = isBrute ? 444 : 454;
    const baseZoom = isBrute ? 1.15 : 1.38;
    let camFocusY = heroLift > 18 ? lerp(baseFocusY, baseFocusY - 12, Math.min(1, heroLift / 95)) : baseFocusY;
    let camZoom = heroLift > 18 ? Math.min(baseZoom - 0.06, 1.28) : baseZoom;
    let camShake = 0;
    if (inStop && stop) {
      camShake = stop.shake; camZoom += stop.punch;
      if (stop.who === "enemy" || stop.who === "both") enemyFlash = 1.0;
      if (stop.who === "hero" || stop.who === "both") heroFlash = 0.9;
    }

    return {
      simT: t, inStop,
      hero: { x: heroX, lift: heroLift, pose: heroPose, flash: heroFlash, shieldGlow: heroShieldGlow, slash: heroSlash, slashColor: heroSlashColor, bowDraw, staffCast },
      enemy: { x: enemyX, lift: enemyLift, pose: enemyPose, facing: enemyFacing, alpha: enemyAlpha, flash: enemyFlash, hidden: enemyHidden, clawSlash: false, slash: enemySlash, slashColor: enemySlashColor, slashSource: "weapon", lanternBoost: 0, holdingBoulder: false },
      fox, heroHp, enemyHp, callout, taunt, subtitle, projectiles, fxEvents,
      shatterTrigger, dissolveTrigger: false, crumbleTrigger: false, crumbleMode: "rubble",
      camera: { zoom: camZoom, focusX: camFocusX, focusY: camFocusY, shake: camShake }
    };
  }

  return {
    config: { unitId, path: pathId, family: familyId, variant: variantId, variantName: variantDef.name, scale: variantDef.scale, gear: gearId, outcome, isLastUnitBeforeBoss, reducedMotion, enhanced: true },
    duration,
    theme: pathDef.theme,
    evaluate
  };
}

// =========================================================================
// TROLL BOULDER PULL-FROM-GROUND & THROW DEMO (7.4s, Crag Troll 1.0x vs Crystal Staff)
// =========================================================================
export const TROLL_BOULDER_DEMO_DURATION = 7.40;
const BOULDER_DEMO_STOPS = [
  { at: 1.50, dur: 0.07, shake: 9, punch: 0.04, who: "none" },   // fists slam into ground
  { at: 2.35, dur: 0.08, shake: 12, punch: 0.05, who: "none" },  // boulder rips free from earth
  { at: 5.18, dur: 0.14, shake: 20, punch: 0.13, who: "hero" }   // boulder impacts arcane barrier!
];

const TROLL_DIG_TRACK = [
  { t: 0.00, pose: { crouch: 8,  torsoLean: 14,  headTilt: 0,   farUA: 22,  farFA: 28, nearUA: 16,  nearFA: 24 } },
  // Crouch & slam hands into stone floor
  { t: 0.14, pose: { crouch: 44, torsoLean: 38,  headTilt: 14,  farUA: 10,  farFA: 16, nearUA: 14,  nearFA: 18 }, ease: "easeIn" },
  { t: 0.24, pose: { crouch: 56, torsoLean: 46,  headTilt: 18,  farUA: 6,   farFA: 10, nearUA: 10,  nearFA: 12 }, ease: "snap" },
  // Strain & rip boulder up out of ground crack!
  { t: 0.36, pose: { crouch: 46, torsoLean: 36,  headTilt: 10,  farUA: 38,  farFA: 22, nearUA: 34,  nearFA: 24 }, ease: "smooth" },
  { t: 0.48, pose: { crouch: 34, torsoLean: 18,  headTilt: 2,   farUA: 86,  farFA: 26, nearUA: 76,  nearFA: 28 }, ease: "easeOut" },
  // Knee dip + slow heavy overhead heft!
  { t: 0.56, pose: { crouch: 38, torsoLean: 4,   headTilt: -6,  farUA: 118, farFA: 24, nearUA: 108, nearFA: 26 }, ease: "smooth" },
  { t: 0.67, pose: { crouch: 16, torsoLean: -16, headTilt: -14, farUA: 142, farFA: 18, nearUA: 132, nearFA: 20 }, ease: "easeOut" },
  // Explode forward & hurl boulder!
  { t: 0.76, pose: { crouch: 22, torsoLean: 34,  headTilt: -4,  farUA: 76,  farFA: 8,  nearUA: -28, nearFA: 28 }, ease: "snap" },
  // Follow-through & settle back to ready
  { t: 0.86, pose: { crouch: 26, torsoLean: 30,  headTilt: 0,   farUA: 56,  farFA: 18, nearUA: -14, nearFA: 26 }, ease: "easeOut" },
  { t: 1.00, pose: { crouch: 8,  torsoLean: 14,  headTilt: 0,   farUA: 22,  farFA: 28, nearUA: 16,  nearFA: 24 }, ease: "smooth" }
];

export function evalTrollBoulderDemo(realT, reducedMotion = false) {
  const { simT: t, inStop, stop } = mapRealToSim(realT, BOULDER_DEMO_STOPS, reducedMotion);
  let heroX = 405, heroLift = 0, heroPose = HERO_IDLE, heroFlash = 0, heroShieldGlow = 0, staffCast = 0;
  let enemyX = 885, enemyLift = 0, enemyPose = TROLL_DIG_TRACK[0].pose;
  let holdingBoulder = false, boulderPullFrac = 1, boulderScale = 1, boulderStrain = 0, boulderRot = 0;
  let callout = null, subtitle = "Puzzle Peaks • Crag Troll — Textured Boulder Pull & Throw Demo";
  let projectiles = [], fxEvents = [];
  let camZoom = 1.28, camFocusX = 640, camFocusY = 446, camShake = 0;

  if (t < 0.75) {
    // Stomp forward into throwing position with planted steps
    const u = smooth(t / 0.75);
    enemyX = lerp(925, 865, u);
    heroX = lerp(380, 405, u);
    if (t >= 0.25 && t < 0.32) fxEvents.push({ id: "tb_roar", sfx: "troll_roar", x: enemyX });
  } else if (t < 6.75) {
    const p = clamp((t - 0.75) / 5.45, 0, 1);
    enemyX = 865;
    enemyPose = evalPoseTrack(TROLL_DIG_TRACK, p);

    // Phase 1: Dig hands into floor -> open ground crack + dust
    if (t >= 1.46 && t < 1.54) {
      fxEvents.push({
        id: "tb_dig", sfx: "rock_slam", x: 805,
        groundCrack: { x: 805, y: 584, scale: 1.05 },
        dust: { x: 805, y: 584 },
        rubble: { x: 805, y: 580, n: 10, spreadVx: 180, upVy: 260 }
      });
    }

    // Phase 2: Rip boulder out of the ground crack!
    if (t >= 1.75 && t < 4.55) {
      holdingBoulder = true;
      if (t < 2.95) {
        const ru = smooth((t - 1.75) / 1.20);
        boulderPullFrac = ru;
        boulderScale = lerp(0.55, 1.05, ru);
        boulderStrain = 0.75;
        boulderRot = (1 - ru) * -0.65;
        subtitle = "Crag Troll digs into the stone and rips up a mossy boulder!";
      } else {
        // Heavy overhead heft with strain shake!
        const hu = smooth((t - 2.95) / 1.40);
        boulderPullFrac = 1.0;
        boulderScale = 1.08;
        boulderStrain = 1.0 - hu * 0.25;
        boulderRot = hu * 0.25;
        subtitle = "Crag Troll hefts the heavy boulder overhead...";
      }
      if (t >= 2.30 && t < 2.38) {
        fxEvents.push({
          id: "tb_rip", sfx: "boulder_rumble", x: 805,
          dust: { x: 805, y: 584 },
          rubble: { x: 805, y: 572, n: 18, spreadVx: 240, upVy: 380 }
        });
      }
    }

    // Hero raises Crystal Staff arcane barrier as the throw winds up!
    if (t >= 3.45 && t < 5.18) {
      const bu = smooth((t - 3.45) / 0.55);
      heroPose = lerpPose(HERO_IDLE, HERO_PARRY_BRACE, bu);
      staffCast = bu * 1.1;
      heroShieldGlow = bu * 0.85;
    }

    // Phase 3: Hurl spinning textured boulder in a high arc!
    if (t >= 4.55 && t < 5.18) {
      const tu = (t - 4.55) / 0.63;
      const bx = lerp(790, 505, tu);
      const by = lerp(355, 452, tu) - Math.sin(tu * Math.PI) * 95;
      projectiles.push({ type: "boulder", x: bx, y: by, r: 44, rot: -tu * 8.5 });
      subtitle = "Crag Troll hurls the spinning boulder!";
      if (t >= 4.55 && t < 4.62) fxEvents.push({ id: "tb_throw", sfx: "whoosh_heavy", x: 800 });
    }

    // Phase 4: Impact on arcane barrier -> dust, rubble chunks, sparks, camera shake!
    if (t >= 5.18) {
      const iu = clamp((t - 5.18) / 1.55, 0, 1);
      heroX = iu < 0.35 ? lerp(405, 368, easeOut(iu / 0.35)) : lerp(368, 405, smooth((iu - 0.35) / 0.65));
      heroPose = iu < 0.32 ? HERO_PARRY_IMPACT : lerpPose(HERO_PARRY_IMPACT, HERO_IDLE, smooth((iu - 0.32) / 0.68));
      heroShieldGlow = Math.max(0, 1.0 - iu * 2.2);
      staffCast = Math.max(0, 1.1 - iu * 2.0);
      callout = { text: "BLOCK!", color: 0x56f0ff, x: 505, y: 318 - iu * 22, scale: 1.24 };
      subtitle = "Hero blocks the boulder — shattering it into mossy rubble!";
      if (t >= 5.18 && t < 5.26) {
        fxEvents.push({
          id: "tb_imp", sfx: "rock_impact", x: 505,
          sparks: { x: 505, y: 452, color: 0x56f0ff, n: 32 },
          dust: { x: 505, y: 580 },
          rubble: { x: 505, y: 465, n: 26, spreadVx: 320, upVy: 420 }
        });
      }
    }
  } else {
    enemyX = 865;
    heroX = 405;
    heroPose = HERO_IDLE;
    enemyPose = TROLL_DIG_TRACK[0].pose;
  }

  if (inStop && stop) {
    camShake = stop.shake;
    camZoom += stop.punch;
    if (stop.who === "hero") heroFlash = 0.85;
  } else if (t >= 1.85 && t < 2.95) {
    camShake = 3.5; // rumble while ripping boulder from stone!
  }

  return {
    simT: t, inStop,
    hero: { x: heroX, lift: heroLift, pose: heroPose, flash: heroFlash, shieldGlow: heroShieldGlow, slash: false, slashColor: 0x56f0ff, bowDraw: 0, staffCast },
    enemy: { x: enemyX, lift: enemyLift, pose: enemyPose, facing: -1, alpha: 1, flash: 0, hidden: false, clawSlash: false, slash: false, slashColor: 0xf5b82e, holdingBoulder, boulderPullFrac, boulderScale, boulderStrain, boulderRot },
    fox: { visible: false },
    heroHp: 1.0, enemyHp: 1.0,
    callout, taunt: null, subtitle, projectiles, fxEvents,
    shatterTrigger: false, dissolveTrigger: false, crumbleTrigger: false, crumbleMode: "rubble",
    camera: { zoom: camZoom, focusX: camFocusX, focusY: camFocusY, shake: camShake }
  };
}
