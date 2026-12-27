
// Renderer-agnostic combat choreography data & evaluator for Little Steps.
// Swap rig-renderer.js for a sprite-sheet, Spine, or Rive renderer without changing this file.

export const STAGE = { W: 960, H: 540, GROUND: 438 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 2*t*t : 1 - Math.pow(-2*t + 2, 2)/2; };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeIn = (t) => Math.pow(clamp(t, 0, 1), 2.2);

// Standard humanoid limb rig pose (angles in degrees, character-local space: +X = FORWARD, +Y = DOWN)
//   - torsoLean: + leans forward, - leans back
//   - headTilt: + tilts down/forward, - tilts up/back
//   - thighN/thighF: + swings leg FORWARD, - swings leg BACKWARD
//   - shinN/shinF: + bends knee BACKWARD (natural knee bend)
//   - swordUA / swordFA: weapon arm (front/right arm on Hero, front/left arm on Skeleton)
//   - shieldUA / shieldFA: shield/off-hand arm (near/left arm on Hero, near/right arm on Skeleton)
//   - weapon: blade angle relative to forearm (0 = pointing straight along forearm extension)
export function baseHeroPose() {
  return {
    crouch: 6,
    torsoLean: 6,
    headTilt: 0,
    thighN: -32, shinN: 18,
    thighF: 34, shinF: 28,
    swordUA: 42, swordFA: 22,
    shieldUA: -24, shieldFA: 24,
    weapon: 58,
    shieldX: -12, shieldY: 4, shieldScale: 1.0,
    shieldInFront: false,
    spinX: 1,
    scarfWave: 0,
  };
}

export function baseSkelPose() {
  return {
    crouch: 4,
    torsoLean: 8,
    headTilt: 4,
    thighN: -26, shinN: 14,
    thighF: 28, shinF: 22,
    swordUA: 38, swordFA: 18,
    shieldUA: -20, shieldFA: 22,
    weapon: 35,
    shieldX: 10, shieldY: 6, shieldScale: 1.0,
    spinX: 1,
    capeWave: 0,
  };
}

export function lerpPose(a, b, t) {
  const out = {};
  for (const k of Object.keys(a)) {
    if (typeof a[k] === "boolean") out[k] = t < 0.5 ? a[k] : b[k];
    else out[k] = lerp(a[k], b[k], t);
  }
  return out;
}

export function runCyclePose(phase, lean = 20) {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const s2 = Math.sin(phase + Math.PI);
  const c2 = Math.cos(phase + Math.PI);
  return {
    crouch: 8 + Math.abs(c) * 6,
    torsoLean: lean + c * 3,
    headTilt: -6,
    thighF: s * 54 + 4,
    shinF: Math.max(8, (c < 0 ? -c : 0.12) * 74 + 14),
    thighN: s2 * 54 + 4,
    shinN: Math.max(8, (c2 < 0 ? -c2 : 0.12) * 74 + 14),
    swordUA: s2 * 38 + 18,
    swordFA: 36 + Math.max(0, s2) * 24,
    shieldUA: s * 36 - 16,
    shieldFA: 30 + Math.max(0, s) * 18,
    weapon: 42 + s2 * 12,
    shieldX: -6, shieldY: 2, shieldScale: 1.0,
    shieldInFront: false,
    spinX: 1,
    scarfWave: phase * 1.4,
  };
}

export const HERO_POSES = {
  idle: baseHeroPose(),
  parry: {
    crouch: 14, torsoLean: -6, headTilt: 4,
    thighF: 38, shinF: 30, thighN: -36, shinN: 16,
    swordUA: -18, swordFA: 48,
    shieldUA: 68, shieldFA: 36,
    weapon: 48,
    shieldX: 28, shieldY: -12, shieldScale: 1.15,
    shieldInFront: true,
    spinX: 1, scarfWave: 1,
  },
  absorb: {
    crouch: 18, torsoLean: -12, headTilt: 8,
    thighF: 42, shinF: 34, thighN: -38, shinN: 18,
    swordUA: -24, swordFA: 52,
    shieldUA: 74, shieldFA: 30,
    weapon: 42,
    shieldX: 34, shieldY: -14, shieldScale: 1.22,
    shieldInFront: true,
    spinX: 1, scarfWave: 2,
  },
  stabWindup: {
    crouch: 16, torsoLean: -8, headTilt: 2,
    thighF: 34, shinF: 28, thighN: -34, shinN: 22,
    swordUA: -38, swordFA: 76,
    shieldUA: -26, shieldFA: 32,
    weapon: -10,
    shieldX: -14, shieldY: 4, shieldScale: 1.0,
    shieldInFront: false,
    spinX: 1, scarfWave: 0.5,
  },
  stabThrust: {
    crouch: 22, torsoLean: 30, headTilt: -10,
    thighF: 52, shinF: 42, thighN: -52, shinN: 10,
    swordUA: 84, swordFA: 6,
    shieldUA: -46, shieldFA: 24,
    weapon: 0,
    shieldX: -14, shieldY: 4, shieldScale: 0.96,
    shieldInFront: false,
    spinX: 1, scarfWave: 2.2,
  },
  slide: {
    crouch: 64, torsoLean: -40, headTilt: 22,
    thighF: 78, shinF: 10, thighN: 18, shinN: 82,
    swordUA: -22, swordFA: 36,
    shieldUA: 28, shieldFA: 30,
    weapon: 35,
    shieldX: -4, shieldY: -4, shieldScale: 1.0,
    shieldInFront: false,
    spinX: 1, scarfWave: 3.5,
  },
  upwardThrust: {
    crouch: 4, torsoLean: 14, headTilt: -16,
    thighF: 40, shinF: 22, thighN: -38, shinN: 14,
    swordUA: 144, swordFA: 14,
    shieldUA: -34, shieldFA: 30,
    weapon: 18,
    shieldX: -12, shieldY: 4, shieldScale: 0.96,
    shieldInFront: false,
    spinX: 1, scarfWave: 4.5,
  },
  duckDodge: {
    crouch: 54, torsoLean: 38, headTilt: -16,
    thighF: 52, shinF: 74, thighN: -30, shinN: 68,
    swordUA: -24, swordFA: 44,
    shieldUA: 24, shieldFA: 42,
    weapon: 38,
    shieldX: 6, shieldY: 6, shieldScale: 1.0,
    shieldInFront: true,
    spinX: 1, scarfWave: 2.5,
  },
  slashHighWind: {
    crouch: 10, torsoLean: -14, headTilt: -6,
    thighF: 30, shinF: 24, thighN: -32, shinN: 18,
    swordUA: 156, swordFA: 32,
    shieldUA: -24, shieldFA: 34,
    weapon: 48,
    shieldX: -10, shieldY: 4, shieldScale: 1.0,
    shieldInFront: false,
    spinX: 1, scarfWave: 1,
  },
  slashDownHit: {
    crouch: 18, torsoLean: 28, headTilt: -6,
    thighF: 48, shinF: 34, thighN: -46, shinN: 12,
    swordUA: 34, swordFA: 10,
    shieldUA: -40, shieldFA: 26,
    weapon: -18,
    shieldX: -14, shieldY: 4, shieldScale: 0.96,
    shieldInFront: false,
    spinX: 1, scarfWave: 3,
  },
  slashLowWind: {
    crouch: 22, torsoLean: 18, headTilt: 2,
    thighF: 40, shinF: 34, thighN: -34, shinN: 20,
    swordUA: -34, swordFA: 32,
    shieldUA: -14, shieldFA: 34,
    weapon: -35,
    shieldX: -10, shieldY: 4, shieldScale: 1.0,
    shieldInFront: false,
    spinX: 1, scarfWave: 1.5,
  },
  slashUpHit: {
    crouch: 4, torsoLean: -4, headTilt: -14,
    thighF: 34, shinF: 18, thighN: -32, shinN: 14,
    swordUA: 148, swordFA: 12,
    shieldUA: -32, shieldFA: 26,
    weapon: 18,
    shieldX: -12, shieldY: 4, shieldScale: 0.96,
    shieldInFront: false,
    spinX: 1, scarfWave: 4,
  },
  jumpCrouch: {
    crouch: 44, torsoLean: 26, headTilt: -10,
    thighF: 48, shinF: 68, thighN: -26, shinN: 60,
    swordUA: -24, swordFA: 44,
    shieldUA: 14, shieldFA: 38,
    weapon: 40,
    shieldX: -6, shieldY: 4, shieldScale: 1.0,
    shieldInFront: false,
    spinX: 1, scarfWave: 1,
  },
  jumpApex: {
    crouch: 4, torsoLean: -12, headTilt: -14,
    thighF: 54, shinF: 58, thighN: -34, shinN: 46,
    swordUA: 166, swordFA: 22,
    shieldUA: 118, shieldFA: 28,
    weapon: 36,
    shieldX: -6, shieldY: -6, shieldScale: 0.94,
    shieldInFront: false,
    spinX: 1, scarfWave: 5,
  },
  smashLand: {
    crouch: 36, torsoLean: 38, headTilt: -10,
    thighF: 54, shinF: 52, thighN: -48, shinN: 24,
    swordUA: 36, swordFA: 8,
    shieldUA: -44, shieldFA: 22,
    weapon: -36,
    shieldX: -14, shieldY: 4, shieldScale: 0.96,
    shieldInFront: false,
    spinX: 1, scarfWave: 6,
  },
  victory: {
    crouch: 2, torsoLean: -6, headTilt: -12,
    thighF: 28, shinF: 14, thighN: -26, shinN: 12,
    swordUA: 158, swordFA: 14,
    shieldUA: -18, shieldFA: 28,
    weapon: 14,
    shieldX: -10, shieldY: 4, shieldScale: 1.04,
    shieldInFront: false,
    spinX: 1, scarfWave: 3,
  },
  hurt: {
    crouch: 14, torsoLean: -24, headTilt: -16,
    thighF: 20, shinF: 22, thighN: -32, shinN: 22,
    swordUA: -18, swordFA: 36,
    shieldUA: 28, shieldFA: 34,
    weapon: 36,
    shieldX: -6, shieldY: 4, shieldScale: 1.0,
    shieldInFront: false,
    spinX: 1, scarfWave: 2,
  },
  defeatKneel: {
    crouch: 54, torsoLean: 32, headTilt: 24,
    thighF: 52, shinF: 76, thighN: -16, shinN: 82,
    swordUA: 24, swordFA: 14,
    shieldUA: 10, shieldFA: 22,
    weapon: -72,
    shieldX: 0, shieldY: 14, shieldScale: 1.0,
    shieldInFront: true,
    spinX: 1, scarfWave: 0.3,
  },
};

export const SKEL_POSES = {
  idle: baseSkelPose(),
  swordWind: {
    crouch: 10, torsoLean: -18, headTilt: -6,
    thighF: 24, shinF: 22, thighN: -30, shinN: 18,
    swordUA: 152, swordFA: 28,
    shieldUA: -26, shieldFA: 28,
    weapon: 38,
    shieldX: 12, shieldY: 4, shieldScale: 1.0,
    spinX: 1, capeWave: 1,
  },
  swordSlash: {
    crouch: 16, torsoLean: 30, headTilt: 4,
    thighF: 44, shinF: 28, thighN: -42, shinN: 16,
    swordUA: 38, swordFA: 12,
    shieldUA: -34, shieldFA: 28,
    weapon: -22,
    shieldX: 12, shieldY: 6, shieldScale: 0.96,
    spinX: 1, capeWave: 3,
  },
  highSweep: {
    crouch: 6, torsoLean: 20, headTilt: -4,
    thighF: 36, shinF: 20, thighN: -36, shinN: 14,
    swordUA: 88, swordFA: 8,
    shieldUA: -30, shieldFA: 24,
    weapon: -10,
    shieldX: 12, shieldY: 4, shieldScale: 0.96,
    spinX: 1, capeWave: 3.5,
  },
  bowAim: {
    crouch: 12, torsoLean: -6, headTilt: 2,
    thighF: 32, shinF: 22, thighN: -30, shinN: 18,
    swordUA: 86, swordFA: 6,
    shieldUA: 64, shieldFA: 68,
    weapon: 0,
    shieldX: 0, shieldY: 0, shieldScale: 0,
    spinX: 1, capeWave: 1.5,
  },
  staffCastWind: {
    crouch: 8, torsoLean: -14, headTilt: -10,
    thighF: 26, shinF: 18, thighN: -28, shinN: 18,
    swordUA: 142, swordFA: 20,
    shieldUA: 38, shieldFA: 42,
    weapon: 18,
    shieldX: 0, shieldY: 0, shieldScale: 0,
    spinX: 1, capeWave: 2.5,
  },
  staffCastRelease: {
    crouch: 14, torsoLean: 22, headTilt: 4,
    thighF: 38, shinF: 24, thighN: -34, shinN: 16,
    swordUA: 88, swordFA: 10,
    shieldUA: -24, shieldFA: 28,
    weapon: -18,
    shieldX: 0, shieldY: 0, shieldScale: 0,
    spinX: 1, capeWave: 4,
  },
  hit: {
    crouch: 10, torsoLean: -28, headTilt: -18,
    thighF: 18, shinF: 18, thighN: -34, shinN: 24,
    swordUA: -14, swordFA: 36,
    shieldUA: 32, shieldFA: 34,
    weapon: -80,
    shieldX: 8, shieldY: 6, shieldScale: 1.0,
    spinX: 1, capeWave: 3,
  },
};

export const MODES = [
  { id: "fight", label: "Full Fight (Win)", duration: 18.8 },
  { id: "loss", label: "Defeat Preview", duration: 6.8 },
  { id: "run", label: "Multi-Stride Run", duration: 3.0 },
  { id: "parry_stab", label: "Parry & Stab", duration: 3.4 },
  { id: "slide_thrust", label: "Slide & Upward Thrust", duration: 2.6 },
  { id: "bow_magic", label: "Bow & Magic Defense", duration: 4.4 },
  { id: "spin_combo", label: "Spin + 3-Slash Combo", duration: 4.6 },
  { id: "jump_smash", label: "Jump Overhead Smash", duration: 2.8 },
];

export function evaluateChoreography(mode, rawT) {
  const meta = MODES.find((m) => m.id === mode) || MODES[0];
  const t = mode === "run" ? (rawT % meta.duration) : clamp(rawT, 0, meta.duration);

  const state = {
    t,
    duration: meta.duration,
    mode,
    hero: {
      x: 165, lift: 0, rot: 0, pose: baseHeroPose(),
      hp: 100, maxHp: 100, flash: 0, shieldGlow: 0,
    },
    enemy: {
      x: 755, lift: 0, rot: 0, pose: baseSkelPose(),
      weapon: "sword", hp: 100, maxHp: 100, flash: 0, alpha: 1, staffGlow: 0,
    },
    projectiles: [],
    arcs: [],
    sparks: [],
    shocks: [],
    absorbs: [],
    dust: [],
    callouts: [],
    camera: { shake: 0, flash: 0, scroll: 0 },
    caption: "",
    styleNote: "",
  };

  const breathe = (ph) => Math.sin(ph * 3.1) * 3;

  if (mode === "run") {
    const phase = t * 11.5;
    state.hero.x = 340;
    state.hero.pose = runCyclePose(phase, 22);
    state.hero.lift = Math.max(0, Math.sin(phase * 2 - 0.6)) * 9;
    state.camera.scroll = t * 250;
    state.enemy.x = 840;
    state.enemy.pose.crouch += breathe(t);
    state.caption = "Multi-stride run cycle — grounded legs, arm swing, and flowing scarf";
    const stepCycle = (phase / Math.PI) % 1;
    if (stepCycle < 0.35) {
      state.dust.push({ x: state.hero.x - 18 - stepCycle * 55, y: STAGE.GROUND - 4, age: stepCycle / 0.35, size: 15 });
    }
    return state;
  }

  if (mode === "loss") {
    return evaluateLossPreview(t, state, breathe);
  }

  let ft = t;
  if (mode === "parry_stab") ft = 1.75 + t;
  else if (mode === "slide_thrust") ft = 4.9 + t * 0.72;
  else if (mode === "bow_magic") ft = 6.6 + t * 0.92;
  else if (mode === "spin_combo") ft = 10.6 + t * 0.98;
  else if (mode === "jump_smash") ft = 15.0 + t * 1.15;

  return evaluateFullWinFight(ft, state, breathe);
}

function evaluateFullWinFight(t, s, breathe) {
  const H = s.hero;
  const E = s.enemy;

  H.x = 515;
  E.x = 745;
  H.pose = baseHeroPose();
  E.pose = baseSkelPose();
  H.pose.crouch += breathe(t);
  E.pose.crouch += breathe(t + 1.1);

  if (t >= 4.25) E.hp = 84;
  if (t >= 6.05) E.hp = 68;
  if (t >= 11.75) E.hp = 48;
  if (t >= 13.05) E.hp = 38;
  if (t >= 13.75) E.hp = 29;
  if (t >= 14.45) E.hp = 20;
  if (t >= 16.35) E.hp = 0;

  // 1) 0.0 - 1.85s: Multi-stride run-up
  if (t < 1.85) {
    const u = clamp(t / 1.72, 0, 1);
    H.x = lerp(130, 515, u);
    s.camera.scroll = u * 90;
    if (t < 1.72) {
      const ph = t * 11.2;
      H.pose = runCyclePose(ph, 22);
      H.lift = Math.max(0, Math.sin(ph * 2 - 0.5)) * 9;
      for (let i = 0; i < 6; i++) {
        const dt = t - (i * 0.28 + 0.1);
        if (dt >= 0 && dt < 0.32) {
          s.dust.push({ x: H.x - 16 - dt * 50, y: STAGE.GROUND - 4, age: dt / 0.32, size: 14 });
        }
      }
    } else {
      const bt = easeOut((t - 1.72) / 0.13);
      H.pose = lerpPose(runCyclePose(1.72 * 11.2, 22), HERO_POSES.idle, bt);
    }
    E.x = 755;
    E.pose = lerpPose(SKEL_POSES.idle, SKEL_POSES.swordWind, easeInOut((t - 1.25) / 0.6));
    s.caption = "Multi-stride run-up — Hero sprints into melee range";
    s.styleNote = "Monster Style: Sword";
    return s;
  }

  // 2) 1.85 - 3.45s: Skeleton Sword Sweep -> Hero Shield Parry
  if (t < 3.45) {
    s.styleNote = "Monster Style: Sword";
    s.caption = "Ember Sword sweep — Hero raises buckler for a Shield Parry!";
    if (t < 2.25) {
      const u = easeInOut((t - 1.85) / 0.4);
      E.x = lerp(755, 735, u);
      E.pose = SKEL_POSES.swordWind;
      H.pose = lerpPose(HERO_POSES.idle, HERO_POSES.parry, easeOut((t - 1.95) / 0.28));
    } else if (t < 2.55) {
      const u = easeIn((t - 2.25) / 0.22);
      E.x = lerp(735, 675, u);
      E.pose = lerpPose(SKEL_POSES.swordWind, SKEL_POSES.swordSlash, u);
      H.pose = HERO_POSES.parry;
      H.x = lerp(515, 495, easeOut((t - 2.42) / 0.13));
      H.shieldGlow = clamp((t - 2.42) / 0.12, 0, 1);
      if (t >= 2.34) s.arcs.push({ x: 635, y: 315, age: (t - 2.34) / 0.28, kind: "ember_down" });
      if (t >= 2.44) {
        s.sparks.push({ x: 565, y: 318, age: (t - 2.44) / 0.35, color: "#FFE27A" });
        s.camera.shake = (1 - (t - 2.44) / 0.25) * 9;
        s.callouts.push({ text: "PARRY!", x: 540, y: 205, age: (t - 2.44) / 0.65, color: "#FFE066" });
      }
    } else {
      const u = easeOut((t - 2.55) / 0.9);
      E.x = lerp(675, 735, u);
      E.pose = lerpPose(SKEL_POSES.hit, SKEL_POSES.idle, u);
      H.x = lerp(495, 515, u);
      H.pose = lerpPose(HERO_POSES.parry, HERO_POSES.stabWindup, easeInOut((t - 2.95) / 0.5));
      H.shieldGlow = Math.max(0, 1 - (t - 2.55) / 0.35);
      if (t < 2.8) s.sparks.push({ x: 565, y: 318, age: (t - 2.44) / 0.36, color: "#FFE27A" });
      if (t < 3.1) s.callouts.push({ text: "PARRY!", x: 540, y: 205, age: (t - 2.44) / 0.66, color: "#FFE066" });
    }
    return s;
  }

  // 3) 3.45 - 4.90s: Counter Stab
  if (t < 4.90) {
    s.styleNote = "Monster Style: Sword";
    s.caption = "Counter Stab — Hero lunges forward to punish the parry opening";
    if (t < 3.95) {
      const u = easeInOut((t - 3.45) / 0.5);
      H.x = lerp(515, 500, u);
      H.pose = HERO_POSES.stabWindup;
      E.x = 735;
    } else if (t < 4.42) {
      const u = easeOut((t - 3.95) / 0.25);
      H.x = lerp(500, 588, u);
      H.pose = lerpPose(HERO_POSES.stabWindup, HERO_POSES.stabThrust, u);
      E.x = lerp(735, 768, easeOut((t - 4.18) / 0.24));
      if (t >= 4.16) {
        E.pose = SKEL_POSES.hit;
        E.flash = Math.max(0, 1 - (t - 4.16) / 0.24);
        s.arcs.push({ x: 668, y: 325, age: (t - 4.16) / 0.28, kind: "stab" });
        s.sparks.push({ x: 695, y: 322, age: (t - 4.16) / 0.32, color: "#7CEBFF" });
        s.camera.shake = Math.max(0, (1 - (t - 4.16) / 0.2) * 7);
        s.callouts.push({ text: "STAB!", x: 685, y: 205, age: (t - 4.16) / 0.65, color: "#7CEBFF" });
      }
    } else {
      const u = easeInOut((t - 4.42) / 0.48);
      H.x = lerp(588, 505, u);
      H.pose = lerpPose(HERO_POSES.stabThrust, HERO_POSES.idle, u);
      E.x = lerp(768, 735, u);
      E.pose = lerpPose(SKEL_POSES.hit, SKEL_POSES.swordWind, u);
      if (t < 4.8) s.callouts.push({ text: "STAB!", x: 685, y: 205, age: (t - 4.16) / 0.65, color: "#7CEBFF" });
    }
    return s;
  }

  // 4) 4.90 - 6.65s: Skeleton High Sweep -> Hero Low Dodge Slide -> Sliding Upward Thrust
  if (t < 6.65) {
    s.styleNote = "Monster Style: Sword";
    s.caption = "Low Dodge Slide under the flame sweep -> Sliding Upward Thrust!";
    if (t < 5.30) {
      const u = easeInOut((t - 4.90) / 0.4);
      H.x = 505;
      H.pose = lerpPose(HERO_POSES.idle, HERO_POSES.slide, easeIn((t - 5.05) / 0.25));
      E.x = lerp(735, 705, u);
      E.pose = SKEL_POSES.swordWind;
    } else if (t < 5.88) {
      const u = easeOut((t - 5.30) / 0.58);
      H.x = lerp(505, 595, u);
      H.pose = HERO_POSES.slide;
      E.x = 705;
      E.pose = lerpPose(SKEL_POSES.swordWind, SKEL_POSES.highSweep, easeOut((t - 5.30) / 0.24));
      if (t >= 5.35 && t < 5.75) s.arcs.push({ x: 635, y: 268, age: (t - 5.35) / 0.4, kind: "ember_high" });
      s.dust.push({ x: H.x - 42, y: STAGE.GROUND - 4, age: (u * 2.2) % 1, size: 18 });
      s.callouts.push({ text: "DODGE!", x: 540, y: 230, age: (t - 5.30) / 0.6, color: "#80F2B4" });
    } else if (t < 6.32) {
      const u = easeOut((t - 5.88) / 0.22);
      H.x = lerp(595, 588, u);
      H.lift = Math.sin(clamp((t - 5.88) / 0.36, 0, 1) * Math.PI) * 34;
      H.pose = lerpPose(HERO_POSES.slide, HERO_POSES.upwardThrust, u);
      E.x = lerp(705, 760, easeOut((t - 5.98) / 0.32));
      if (t >= 5.96) {
        E.pose = SKEL_POSES.hit;
        E.flash = Math.max(0, 1 - (t - 5.96) / 0.26);
        s.arcs.push({ x: 665, y: 306, age: (t - 5.96) / 0.32, kind: "upward" });
        s.sparks.push({ x: 690, y: 288, age: (t - 5.96) / 0.34, color: "#7CEBFF" });
        s.camera.shake = Math.max(0, (1 - (t - 5.96) / 0.2) * 8);
        s.callouts.push({ text: "UPWARD THRUST!", x: 650, y: 192, age: (t - 5.96) / 0.65, color: "#7CEBFF" });
      }
    } else {
      const u = easeInOut((t - 6.32) / 0.33);
      H.x = lerp(588, 395, u);
      H.pose = lerpPose(HERO_POSES.upwardThrust, HERO_POSES.idle, u);
      E.x = lerp(760, 800, u);
      E.lift = Math.sin(u * Math.PI) * 28;
      E.pose = lerpPose(SKEL_POSES.hit, SKEL_POSES.bowAim, u);
      E.weapon = "bow";
    }
    return s;
  }

  // 5) 6.65 - 8.55s: Skeleton Bow Attack -> Hero Low Duck Dodge
  if (t < 8.55) {
    E.weapon = "bow";
    s.styleNote = "Monster Style: Bow (Ranged)";
    s.caption = "Ember War Bow shot — Hero ducks low as the flaming arrow whistles past!";
    E.x = 800;
    H.x = 395;
    if (t < 7.35) {
      E.pose = SKEL_POSES.bowAim;
      H.pose = HERO_POSES.idle;
    } else if (t < 8.15) {
      E.pose = SKEL_POSES.bowAim;
      const ft = (t - 7.35) / 0.72;
      const ax = lerp(735, 110, ft);
      if (ft <= 1.05) {
        s.projectiles.push({ kind: "arrow", x: ax, y: 290, angle: Math.PI, age: ft });
      }
      const duckIn = easeOut((t - 7.45) / 0.16);
      const duckOut = easeInOut((t - 7.92) / 0.23);
      if (t < 7.92) H.pose = lerpPose(HERO_POSES.idle, HERO_POSES.duckDodge, duckIn);
      else H.pose = lerpPose(HERO_POSES.duckDodge, HERO_POSES.idle, duckOut);
      if (t >= 7.62) {
        s.callouts.push({ text: "DODGE!", x: 395, y: 215, age: (t - 7.62) / 0.6, color: "#80F2B4" });
      }
    } else {
      const u = easeInOut((t - 8.15) / 0.4);
      E.weapon = "staff";
      E.pose = lerpPose(SKEL_POSES.bowAim, SKEL_POSES.staffCastWind, u);
      H.pose = HERO_POSES.idle;
    }
    return s;
  }

  // 6) 8.55 - 10.65s: Skeleton Magic Attack -> Hero Shield Absorb
  if (t < 10.65) {
    E.weapon = "staff";
    s.styleNote = "Monster Style: Magic (Arcane)";
    s.caption = "Ember Magic Staff blast — Hero raises shield to ABSORB the spell!";
    E.x = 800;
    if (t < 9.25) {
      H.x = 395;
      E.pose = SKEL_POSES.staffCastWind;
      E.staffGlow = clamp((t - 8.55) / 0.65, 0, 1);
      H.pose = lerpPose(HERO_POSES.idle, HERO_POSES.absorb, easeOut((t - 8.95) / 0.3));
    } else if (t < 9.85) {
      E.pose = lerpPose(SKEL_POSES.staffCastWind, SKEL_POSES.staffCastRelease, easeOut((t - 9.25) / 0.22));
      E.staffGlow = Math.max(0, 1 - (t - 9.25) / 0.4);
      const mt = clamp((t - 9.28) / 0.46, 0, 1);
      if (mt < 1) {
        s.projectiles.push({ kind: "fireball", x: lerp(725, 445, mt), y: 312 + Math.sin(mt * 10) * 6, angle: Math.PI, age: mt });
      }
      H.pose = HERO_POSES.absorb;
      H.x = mt >= 0.96 ? lerp(395, 368, easeOut((t - 9.72) / 0.14)) : 395;
      H.shieldGlow = mt >= 0.85 ? 1 : 0.45;
      if (t >= 9.72) {
        s.absorbs.push({ x: 438, y: 318, age: (t - 9.72) / 0.55 });
        s.camera.shake = Math.max(0, (1 - (t - 9.72) / 0.22) * 8);
        s.callouts.push({ text: "ABSORB!", x: 410, y: 205, age: (t - 9.72) / 0.7, color: "#60F5FF" });
      }
    } else {
      const u = easeInOut((t - 9.85) / 0.8);
      H.x = lerp(368, 395, u);
      H.pose = lerpPose(HERO_POSES.absorb, HERO_POSES.idle, u);
      H.shieldGlow = Math.max(0, 1 - (t - 9.85) / 0.5);
      E.weapon = "sword";
      E.x = lerp(800, 745, u);
      E.pose = lerpPose(SKEL_POSES.staffCastRelease, SKEL_POSES.idle, u);
      if (t < 10.35) s.absorbs.push({ x: 438, y: 318, age: (t - 9.72) / 0.62 });
      if (t < 10.42) s.callouts.push({ text: "ABSORB!", x: 410, y: 205, age: (t - 9.72) / 0.7, color: "#60F5FF" });
    }
    return s;
  }

  // 7) 10.65 - 12.60s: Hero Run-In + Spinning Slash
  if (t < 12.60) {
    E.weapon = "sword";
    s.styleNote = "Hero Counterattack";
    s.caption = "Sprint back in -> 360° Spinning Slash!";
    if (t < 11.35) {
      const u = (t - 10.65) / 0.7;
      H.x = lerp(395, 575, u);
      const ph = (t - 10.65) * 12.0;
      H.pose = runCyclePose(ph, 24);
      H.lift = Math.max(0, Math.sin(ph * 2 - 0.5)) * 9;
      E.x = 745;
    } else if (t < 12.10) {
      const u = (t - 11.35) / 0.75;
      H.x = lerp(575, 610, easeOut(u));
      H.lift = Math.sin(u * Math.PI) * 32;
      H.pose = lerpPose(HERO_POSES.slashDownHit, HERO_POSES.upwardThrust, Math.sin(u * Math.PI));
      H.pose.spinX = Math.cos(u * Math.PI * 2);
      if (t >= 11.55) s.arcs.push({ x: 635, y: 318, age: (t - 11.55) / 0.45, kind: "spin" });
      if (t >= 11.68) {
        E.x = lerp(745, 778, easeOut((t - 11.68) / 0.35));
        E.pose = SKEL_POSES.hit;
        E.flash = Math.max(0, 1 - (t - 11.68) / 0.28);
        s.sparks.push({ x: 702, y: 316, age: (t - 11.68) / 0.36, color: "#FFE27A" });
        s.camera.shake = Math.max(0, (1 - (t - 11.68) / 0.22) * 9);
        s.callouts.push({ text: "SPIN SLASH!", x: 645, y: 192, age: (t - 11.68) / 0.7, color: "#FFE066" });
      } else {
        E.x = 745;
      }
    } else {
      const u = easeInOut((t - 12.10) / 0.5);
      H.x = lerp(610, 575, u);
      H.pose = lerpPose(HERO_POSES.idle, HERO_POSES.slashHighWind, u);
      E.x = lerp(778, 750, u);
      E.pose = lerpPose(SKEL_POSES.hit, SKEL_POSES.idle, u);
    }
    return s;
  }

  // 8) 12.60 - 15.00s: Three-Slash Combo
  if (t < 15.00) {
    E.weapon = "sword";
    s.styleNote = "Hero Combo Chain";
    s.caption = "Three-Slash Combo — Overhead Cleave, Upward Cross-Slash, Heavy Finisher!";
    if (t < 13.30) {
      const u = easeOut((t - 12.82) / 0.22);
      H.x = lerp(575, 598, u);
      H.pose = t < 12.82 ? HERO_POSES.slashHighWind : lerpPose(HERO_POSES.slashHighWind, HERO_POSES.slashDownHit, u);
      E.x = t >= 12.98 ? lerp(750, 764, easeOut((t - 12.98) / 0.26)) : 750;
      if (t >= 12.96) {
        E.pose = SKEL_POSES.hit;
        E.flash = Math.max(0, 1 - (t - 12.96) / 0.22);
        s.arcs.push({ x: 675, y: 318, age: (t - 12.96) / 0.3, kind: "down" });
        s.sparks.push({ x: 698, y: 315, age: (t - 12.96) / 0.28, color: "#7CEBFF" });
        s.camera.shake = Math.max(0, (1 - (t - 12.96) / 0.16) * 6);
        s.callouts.push({ text: "HIT 1!", x: 695, y: 210, age: (t - 12.96) / 0.45, color: "#7CEBFF" });
      }
    } else if (t < 14.00) {
      const u = easeOut((t - 13.52) / 0.22);
      H.x = lerp(598, 612, u);
      H.pose = t < 13.52
        ? lerpPose(HERO_POSES.slashDownHit, HERO_POSES.slashLowWind, easeInOut((t - 13.30) / 0.22))
        : lerpPose(HERO_POSES.slashLowWind, HERO_POSES.slashUpHit, u);
      E.x = t >= 13.66 ? lerp(764, 778, easeOut((t - 13.66) / 0.26)) : 764;
      if (t >= 13.66) {
        E.pose = SKEL_POSES.hit;
        E.flash = Math.max(0, 1 - (t - 13.66) / 0.22);
        s.arcs.push({ x: 688, y: 316, age: (t - 13.66) / 0.3, kind: "upward" });
        s.sparks.push({ x: 708, y: 298, age: (t - 13.66) / 0.28, color: "#FFE27A" });
        s.camera.shake = Math.max(0, (1 - (t - 13.66) / 0.16) * 7);
        s.callouts.push({ text: "HIT 2!", x: 710, y: 202, age: (t - 13.66) / 0.45, color: "#FFE066" });
      }
    } else {
      const u = easeOut((t - 14.25) / 0.22);
      H.x = lerp(612, 632, u);
      H.pose = t < 14.25
        ? lerpPose(HERO_POSES.slashUpHit, HERO_POSES.slashHighWind, easeInOut((t - 14.00) / 0.25))
        : lerpPose(HERO_POSES.slashHighWind, HERO_POSES.slashDownHit, u);
      E.x = t >= 14.38 ? lerp(778, 804, easeOut((t - 14.38) / 0.35)) : 778;
      if (t >= 14.38) {
        E.pose = SKEL_POSES.hit;
        E.flash = Math.max(0, 1 - (t - 14.38) / 0.28);
        s.arcs.push({ x: 706, y: 320, age: (t - 14.38) / 0.35, kind: "heavy_down" });
        s.sparks.push({ x: 728, y: 322, age: (t - 14.38) / 0.35, color: "#FF9F45" });
        s.camera.shake = Math.max(0, (1 - (t - 14.38) / 0.22) * 10);
        s.callouts.push({ text: "3-HIT COMBO!", x: 710, y: 190, age: (t - 14.38) / 0.65, color: "#FFBE55" });
      }
    }
    return s;
  }

  // 9) 15.00 - 17.15s: Jumping Overhead Smash Finisher
  if (t < 17.15) {
    E.weapon = "sword";
    s.styleNote = "Hero Finisher";
    s.caption = "Jumping Overhead Smash — soaring leap and ground-shaking finisher!";
    if (t < 15.42) {
      const u = easeInOut((t - 15.00) / 0.42);
      H.x = lerp(632, 540, u);
      H.pose = lerpPose(HERO_POSES.slashDownHit, HERO_POSES.jumpCrouch, u);
      E.x = 804;
      E.pose = lerpPose(SKEL_POSES.hit, SKEL_POSES.idle, u);
    } else if (t < 16.32) {
      const u = (t - 15.42) / 0.90;
      H.x = lerp(540, 655, easeInOut(u));
      H.lift = Math.sin(u * Math.PI) * 165;
      if (u < 0.68) H.pose = lerpPose(HERO_POSES.jumpCrouch, HERO_POSES.jumpApex, easeOut(u / 0.5));
      else H.pose = lerpPose(HERO_POSES.jumpApex, HERO_POSES.smashLand, easeIn((u - 0.68) / 0.32));
      E.x = 804;
    } else {
      const u = (t - 16.32) / 0.83;
      H.x = 655;
      H.lift = 0;
      H.pose = u < 0.4 ? HERO_POSES.smashLand : lerpPose(HERO_POSES.smashLand, HERO_POSES.idle, easeInOut((u - 0.4) / 0.6));
      s.arcs.push({ x: 722, y: 318, age: clamp(u / 0.45, 0, 1), kind: "smash" });
      s.shocks.push({ x: 710, y: STAGE.GROUND - 6, age: clamp(u / 0.72, 0, 1) });
      s.sparks.push({ x: 738, y: 342, age: clamp(u / 0.5, 0, 1), color: "#FFE27A" });
      s.camera.shake = Math.max(0, (1 - u / 0.42) * 15);
      s.camera.flash = Math.max(0, (1 - u / 0.22) * 0.45);
      s.callouts.push({ text: "SMASH!!", x: 715, y: 185, age: clamp(u / 0.85, 0, 1), color: "#FFE066" });
      E.x = lerp(804, 854, easeOut(u));
      E.pose = SKEL_POSES.hit;
      E.flash = Math.max(0, 1 - u / 0.35);
      E.rot = easeIn(u) * 1.15;
      E.alpha = clamp(1 - Math.max(0, u - 0.45) / 0.55, 0, 1);
    }
    return s;
  }

  // 10) 17.15 - 18.80s: Victory!
  const u = easeOut((t - 17.15) / 0.55);
  H.x = lerp(655, 520, u);
  H.pose = lerpPose(HERO_POSES.idle, HERO_POSES.victory, u);
  E.x = 854;
  E.alpha = 0;
  s.styleNote = "Mastery Battle Won!";
  s.caption = "Victory! 3-Star Mastery defeats the Ember Skeleton Knight!";
  s.callouts.push({ text: "VICTORY!", x: 520, y: 185, age: clamp((t - 17.35) / 1.4, 0, 0.7), color: "#FFE066" });
  return s;
}

function evaluateLossPreview(t, s, breathe) {
  const H = s.hero;
  const E = s.enemy;
  H.x = 505;
  E.x = 745;
  H.pose = baseHeroPose();
  E.pose = baseSkelPose();
  s.styleNote = "Defeat Outcome Preview";

  if (t >= 2.25) H.hp = 48;
  if (t >= 4.45) H.hp = 0;

  if (t < 1.3) {
    const u = t / 1.3;
    H.x = lerp(200, 505, u);
    const ph = t * 11.2;
    H.pose = runCyclePose(ph, 22);
    H.lift = Math.max(0, Math.sin(ph * 2 - 0.5)) * 9;
    s.caption = "Hero charges in — when unit mastery isn't reached yet, the monster overwhelms!";
  } else if (t < 2.9) {
    s.caption = "Ember Sword cleave breaks through Hero's guard!";
    const u = easeInOut((t - 1.3) / 0.85);
    E.x = t < 2.0 ? lerp(745, 655, u) : lerp(655, 735, easeOut((t - 2.15) / 0.75));
    E.pose = t < 2.0 ? SKEL_POSES.swordWind : lerpPose(SKEL_POSES.swordWind, SKEL_POSES.swordSlash, easeOut((t - 2.0) / 0.25));
    if (t >= 2.18) {
      H.x = lerp(505, 430, easeOut((t - 2.18) / 0.45));
      H.pose = HERO_POSES.hurt;
      H.flash = Math.max(0, 1 - (t - 2.18) / 0.28);
      s.arcs.push({ x: 565, y: 318, age: (t - 2.18) / 0.35, kind: "ember_down" });
      s.sparks.push({ x: 510, y: 325, age: (t - 2.18) / 0.35, color: "#FF6B35" });
      s.camera.shake = Math.max(0, (1 - (t - 2.18) / 0.22) * 10);
    }
  } else if (t < 4.9) {
    E.weapon = "staff";
    E.x = 755;
    s.caption = "Ember Magic blast lands — Hero drops to one knee!";
    if (t < 3.85) {
      H.x = 430;
      H.pose = lerpPose(HERO_POSES.hurt, HERO_POSES.idle, easeOut((t - 2.9) / 0.6));
      E.pose = SKEL_POSES.staffCastWind;
      E.staffGlow = clamp((t - 2.95) / 0.8, 0, 1);
    } else {
      E.pose = SKEL_POSES.staffCastRelease;
      const mt = clamp((t - 3.85) / 0.52, 0, 1);
      if (mt < 1) s.projectiles.push({ kind: "fireball", x: lerp(685, 435, mt), y: 320, angle: Math.PI, age: mt });
      if (t >= 4.38) {
        H.x = lerp(430, 385, easeOut((t - 4.38) / 0.4));
        H.pose = lerpPose(HERO_POSES.hurt, HERO_POSES.defeatKneel, easeOut((t - 4.38) / 0.5));
        H.flash = Math.max(0, 1 - (t - 4.38) / 0.3);
        s.sparks.push({ x: 425, y: 330, age: (t - 4.38) / 0.45, color: "#FF6B35" });
        s.camera.shake = Math.max(0, (1 - (t - 4.38) / 0.26) * 11);
      } else {
        H.x = 430;
        H.pose = HERO_POSES.idle;
      }
    }
  } else {
    E.weapon = "staff";
    E.x = 755;
    E.pose = baseSkelPose();
    E.pose.crouch += breathe(t);
    H.x = 385;
    H.pose = HERO_POSES.defeatKneel;
    s.caption = "Not quite yet — review the unit exercises and try the battle again!";
    s.callouts.push({ text: "TRY AGAIN!", x: 395, y: 210, age: 0.35, color: "#FF9A76" });
  }
  return s;
}
