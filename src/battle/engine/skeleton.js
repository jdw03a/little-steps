// Open Spine-style Skeletal Data Model (Bones, Slots, Skins) + 2-Bone Analytical IK + Verlet Cloth
// Zero proprietary runtime dependencies — clean, offline-ready, and adaptable to Little Steps.

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export class Bone {
  constructor(name, parent = null, length = 0, x = 0, y = 0, rotation = 0) {
    this.name = name;
    this.parent = parent;
    this.length = length;
    this.x = x;
    this.y = y;
    this.rotation = rotation; // radians
    this.scaleX = 1;
    this.scaleY = 1;

    // World-space computed transform
    this.wx = 0;
    this.wy = 0;
    this.wRot = 0;
    this.wScaleX = 1;
    this.wScaleY = 1;
  }

  updateWorld(rootX = 0, rootY = 0, rootFlipX = 1, rootRot = 0, rootScale = 1) {
    if (!this.parent) {
      this.wx = rootX + this.x * rootScale * rootFlipX;
      this.wy = rootY + this.y * rootScale;
      this.wRot = rootRot + this.rotation * rootFlipX;
      this.wScaleX = this.scaleX * rootScale * rootFlipX;
      this.wScaleY = this.scaleY * rootScale;
      return;
    }
    const p = this.parent;
    const cos = Math.cos(p.wRot);
    const sin = Math.sin(p.wRot);
    const lx = this.x * p.wScaleX;
    const ly = this.y * p.wScaleY;
    this.wx = p.wx + lx * cos - ly * sin;
    this.wy = p.wy + lx * sin + ly * cos;
    this.wRot = p.wRot + this.rotation * (p.wScaleX < 0 ? -1 : 1);
    this.wScaleX = p.wScaleX * this.scaleX;
    this.wScaleY = p.wScaleY * this.scaleY;
  }

  getTipWorld() {
    const dir = this.wScaleX < 0 ? -1 : 1;
    const len = this.length * Math.abs(this.wScaleX);
    // Convention: 0 rad points straight DOWN (+Y), positive rotates FORWARD (+X when facing right)
    const angle = Math.PI / 2 - this.wRot * dir;
    return {
      x: this.wx + Math.cos(angle) * len * dir,
      y: this.wy + Math.sin(angle) * len
    };
  }
}

export class Slot {
  constructor(name, boneName, defaultAttachment, zIndex = 0) {
    this.name = name;
    this.boneName = boneName;
    this.attachment = defaultAttachment;
    this.zIndex = zIndex;
    this.tint = 0xffffff;
    this.alpha = 1;
    this.visible = true;
  }
}

export class Skeleton {
  constructor(name) {
    this.name = name;
    this.bones = [];
    this.boneMap = new Map();
    this.slots = [];
    this.slotMap = new Map();
    this.skins = new Map();
    this.activeSkin = null;
  }

  addBone(name, parentName, length, x = 0, y = 0, rotation = 0) {
    const parent = parentName ? this.boneMap.get(parentName) : null;
    const b = new Bone(name, parent, length, x, y, rotation);
    this.bones.push(b);
    this.boneMap.set(name, b);
    return b;
  }

  addSlot(name, boneName, attachment, zIndex = 0) {
    const s = new Slot(name, boneName, attachment, zIndex);
    this.slots.push(s);
    this.slotMap.set(name, s);
    return s;
  }

  addSkin(skinId, skinData) {
    this.skins.set(skinId, skinData);
    if (!this.activeSkin) this.activeSkin = skinId;
  }

  setSkin(skinId) {
    if (!this.skins.has(skinId)) return;
    this.activeSkin = skinId;
    const skin = this.skins.get(skinId);
    for (const slot of this.slots) {
      const ov = skin.slots?.[slot.name];
      if (ov) {
        if (ov.attachment !== undefined) slot.attachment = ov.attachment;
        if (ov.tint !== undefined) slot.tint = ov.tint;
        if (ov.visible !== undefined) slot.visible = ov.visible;
      } else {
        slot.tint = skin.defaultTint ?? 0xffffff;
      }
    }
  }

  getSkin() {
    return this.skins.get(this.activeSkin);
  }

  updateWorldTransforms(rootX, rootY, flipX = 1, rootRot = 0, rootScale = 1) {
    for (const b of this.bones) {
      b.updateWorld(rootX, rootY, flipX, rootRot, rootScale);
    }
  }
}

/**
 * Analytical Two-Bone Inverse Kinematics solver in character-local space (+X = forward, +Y = down).
 * Given hip/shoulder origin (ox, oy), segment lengths (L1, L2), target (tx, ty), and bendDir (+1 knee forward, -1 elbow back),
 * returns { a1, a2, jointX, jointY, endX, endY } where angles are in degrees matching our rig convention
 * (0 deg = straight down +Y, +deg swings forward +X).
 */
export function solveTwoBoneIK(ox, oy, L1, L2, tx, ty, bendDir = 1) {
  const dx = tx - ox;
  const dy = ty - oy;
  const distSq = dx * dx + dy * dy;
  // Keep a natural slight knee/elbow bend (~10 deg min, never hyper-extended or straight-locked)
  const maxReach = (L1 + L2) * 0.996;
  const minReach = Math.abs(L1 - L2) + 0.01;
  const dist = Math.max(minReach, Math.min(maxReach, Math.sqrt(distSq) || 0.001));

  // Base angle from straight down (+Y) toward +X
  const baseAngle = Math.atan2(dx, dy);

  // Law of cosines for upper bone offset
  const cosA = Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)));
  const offsetA = Math.acos(cosA);

  // Law of cosines for interior knee/elbow angle
  const cosB = Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2)));
  const bendAngle = Math.PI - Math.acos(cosB);

  // bendDir = +1 means knee bends forward (+X) so upper bone rotates +offsetA, lower bends back (-bendAngle)
  const upperRad = baseAngle + bendDir * offsetA;
  const lowerRelRad = bendDir * bendAngle; // positive shinDeg bends backward in our convention
  const lowerWorldRad = upperRad - lowerRelRad;

  const jointX = ox + Math.sin(upperRad) * L1;
  const jointY = oy + Math.cos(upperRad) * L1;
  const endX = jointX + Math.sin(lowerWorldRad) * L2;
  const endY = jointY + Math.cos(lowerWorldRad) * L2;

  return {
    upperDeg: upperRad * RAD2DEG,
    lowerBendDeg: lowerRelRad * RAD2DEG,
    jointX,
    jointY,
    endX,
    endY
  };
}

/**
 * Verlet cloth / scarf ribbon chain for smooth, organic MeshRope deformation.
 * Supports strict angular clamping around a rest trailing direction so cloth
 * lags gently behind body motion and can NEVER flip, orbit, or wrap around the body.
 */
export class VerletChain {
  constructor(count, segLen) {
    this.count = count;
    this.segLen = segLen;
    this.pts = Array.from({ length: count }, () => ({ x: 0, y: 0 }));
    this.prev = Array.from({ length: count }, () => ({ x: 0, y: 0 }));
    this.initialized = false;
    this.lastMaxAngleDeg = 0;
  }

  reset(ax, ay, dirX = -1, dirY = null) {
    if (dirY == null) {
      // Live e72cc88 hang: back-and-down from the collar.
      for (let i = 0; i < this.count; i++) {
        this.pts[i].x = ax + dirX * i * this.segLen * 0.86;
        this.pts[i].y = ay + i * this.segLen * 0.44;
        this.prev[i].x = this.pts[i].x;
        this.prev[i].y = this.pts[i].y;
      }
    } else {
      const len = Math.hypot(dirX, dirY) || 1;
      const ux = dirX / len;
      const uy = dirY / len;
      for (let i = 0; i < this.count; i++) {
        this.pts[i].x = ax + ux * i * this.segLen;
        this.pts[i].y = ay + uy * i * this.segLen;
        this.prev[i].x = this.pts[i].x;
        this.prev[i].y = this.pts[i].y;
      }
    }
    this.initialized = true;
    this.lastMaxAngleDeg = 0;
  }

  step(anchorX, anchorY, windX, windY, dt = 1 / 60, damping = 0.82, time = 0, constraints = null) {
    const maxAngleRad = constraints && constraints.maxAngleRad !== undefined ? constraints.maxAngleRad : null;
    // Un-enhanced paths keep the live e72cc88 cloth solver so Story Woods and Puzzle Peaks stay unchanged.
    if (maxAngleRad === null) {
      if (!this.initialized) {
        this.reset(anchorX, anchorY, windX >= 0 ? 1 : -1);
      }
      const safeDamp = Math.max(0.0, Math.min(0.94, Number.isFinite(damping) ? damping : 0.82));
      const maxStep = this.segLen * 0.55;

      this.pts[0].x = anchorX;
      this.pts[0].y = anchorY;
      this.prev[0].x = anchorX;
      this.prev[0].y = anchorY;

      const safeDt = Math.max(0.001, Math.min(0.033, dt));
      const dtSq = safeDt * safeDt * 3600;
      for (let i = 1; i < this.count; i++) {
        const p = this.pts[i];
        const o = this.prev[i];
        let vx = (p.x - o.x) * safeDamp;
        let vy = (p.y - o.y) * safeDamp;
        const spd = Math.hypot(vx, vy);
        if (spd > maxStep) {
          const s = maxStep / spd;
          vx *= s;
          vy *= s;
        }
        o.x = p.x;
        o.y = p.y;
        const flutter = Math.sin(time * 7.5 + i * 1.15) * 3.5;
        p.x += vx + (windX + flutter) * dtSq * 0.06;
        p.y += vy + (windY + Math.cos(time * 6.2 + i * 1.2) * 3.0) * dtSq * 0.06;
      }

      const trailBehind = constraints && constraints.trailBehind;
      const minY = constraints && constraints.minY !== undefined ? constraints.minY : -Infinity;
      for (let iter = 0; iter < 6; iter++) {
        this.pts[0].x = anchorX;
        this.pts[0].y = anchorY;
        for (let i = 1; i < this.count; i++) {
          const a = this.pts[i - 1];
          const b = this.pts[i];
          let dx = b.x - a.x;
          let dy = b.y - a.y;

          if (trailBehind) {
            const minBack = -this.segLen * 0.42;
            if (dx > minBack) dx = minBack;
            const minDown = -this.segLen * 0.14;
            if (dy < minDown) dy = minDown;
          }

          const d = Math.hypot(dx, dy) || 0.0001;
          const scale = this.segLen / d;
          b.x = a.x + dx * scale;
          b.y = a.y + dy * scale;

          if (trailBehind && b.y < minY) {
            b.y = minY;
          }
        }
      }
      this.lastMaxAngleDeg = 0;
      return;
    }

    const restDirX = constraints && constraints.restDirX !== undefined ? constraints.restDirX : (windX >= 0 ? 0.92 : -0.92);
    const restDirY = constraints && constraints.restDirY !== undefined ? constraints.restDirY : 0.39;
    const restAngle = Math.atan2(restDirY, restDirX);

    if (!this.initialized) {
      this.reset(anchorX, anchorY, restDirX, restDirY);
    }

    // Strong damping cap so velocity can NEVER amplify or orbit
    const safeDamp = Math.max(0.0, Math.min(0.84, Number.isFinite(damping) ? damping : 0.76));
    const maxStep = this.segLen * 0.40;

    this.pts[0].x = anchorX;
    this.pts[0].y = anchorY;
    this.prev[0].x = anchorX;
    this.prev[0].y = anchorY;

    const safeDt = Math.max(0.001, Math.min(0.033, dt));
    const dtSq = safeDt * safeDt * 3600;
    for (let i = 1; i < this.count; i++) {
      const p = this.pts[i];
      const o = this.prev[i];
      let vx = (p.x - o.x) * safeDamp;
      let vy = (p.y - o.y) * safeDamp;
      const spd = Math.hypot(vx, vy);
      if (spd > maxStep) {
        const s = maxStep / spd;
        vx *= s;
        vy *= s;
      }
      o.x = p.x;
      o.y = p.y;
      const flutter = Math.sin(time * 5.8 + i * 1.1) * 2.2;
      p.x += vx + (windX + flutter) * dtSq * 0.045;
      p.y += vy + (windY + Math.cos(time * 4.9 + i * 1.15) * 2.0) * dtSq * 0.045;
    }

    // Distance + strict angular cone constraints (6 iterations for smooth, non-wrapping cloth)
    const trailBehind = constraints && constraints.trailBehind;
    const minY = constraints && constraints.minY !== undefined ? constraints.minY : -Infinity;
    let maxDev = 0;
    for (let iter = 0; iter < 6; iter++) {
      this.pts[0].x = anchorX;
      this.pts[0].y = anchorY;
      maxDev = 0;
      for (let i = 1; i < this.count; i++) {
        const a = this.pts[i - 1];
        const b = this.pts[i];
        let dx = b.x - a.x;
        let dy = b.y - a.y;

        if (maxAngleRad !== null) {
          let ang = Math.atan2(dy, dx);
          // Shortest signed angular diff from restAngle
          let diff = ang - restAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (diff > maxAngleRad) diff = maxAngleRad;
          if (diff < -maxAngleRad) diff = -maxAngleRad;
          const clampedAng = restAngle + diff;
          dx = Math.cos(clampedAng) * this.segLen;
          dy = Math.sin(clampedAng) * this.segLen;
          b.x = a.x + dx;
          b.y = a.y + dy;
          const deg = Math.abs(diff) * RAD2DEG;
          if (deg > maxDev) maxDev = deg;
        } else {
          if (trailBehind) {
            const minBack = -this.segLen * 0.48;
            if (dx > minBack) dx = minBack;
            const minDown = -this.segLen * 0.10;
            if (dy < minDown) dy = minDown;
          }
          const d = Math.hypot(dx, dy) || 0.0001;
          const scale = this.segLen / d;
          b.x = a.x + dx * scale;
          b.y = a.y + dy * scale;
        }

        if (trailBehind && b.y < minY) {
          b.y = minY;
        }
      }
    }
    this.lastMaxAngleDeg = maxDev;
  }
}

/**
 * World-space IK Foot-Locking & Distance-Matched Step-Cycle Controller.
 * - Keeps planted feet strictly pinned to fixed world X coordinates (0px drift).
 * - Derives step cadence from horizontal distance traveled (~1 step per stride length),
 *   never a fixed fast patter cycle.
 * - Supports explicit labeled intentional slides ("lunge_slide", "lunge_jab", "dash_in",
 *   "knockback_skid") with braced stances and seamless zero-snap re-lock on exit.
 */
export class FootStepper {
  constructor(opts = {}) {
    this.frontRest = opts.frontRest ?? 18;
    this.backRest = opts.backRest ?? -18;
    this.strideTrigger = opts.strideTrigger ?? 44;
    this.stepHeight = opts.stepHeight ?? 20;
    this.minStepDur = opts.minStepDur ?? 0.19;
    this.maxStepDur = opts.maxStepDur ?? 0.34;
    this.settleErr = opts.settleErr ?? 14;
    this.maxReachX = opts.maxReachX ?? 56;
    this.facing = opts.facing ?? 1;
    this.reset();
  }

  configure(opts = {}) {
    if (opts.frontRest !== undefined) this.frontRest = opts.frontRest;
    if (opts.backRest !== undefined) this.backRest = opts.backRest;
    if (opts.strideTrigger !== undefined) this.strideTrigger = opts.strideTrigger;
    if (opts.stepHeight !== undefined) this.stepHeight = opts.stepHeight;
    if (opts.minStepDur !== undefined) this.minStepDur = opts.minStepDur;
    if (opts.maxStepDur !== undefined) this.maxStepDur = opts.maxStepDur;
    if (opts.settleErr !== undefined) this.settleErr = opts.settleErr;
    if (opts.maxReachX !== undefined) this.maxReachX = opts.maxReachX;
    if (opts.facing !== undefined) this.facing = opts.facing;
  }

  reset() {
    this.initialized = false;
    this.prevRootX = 0;
    this.stillTime = 0;
    this.lastStepped = 1;
    this.activeSlideMode = null;
    this.stepCount = 0;
    this.totalTravelPx = 0;
    this.feet = [
      { wx: 0, startWx: 0, targetWx: 0, stepping: false, stepT: 0, stepDur: 0.24, liftY: 0, u: 0, dir: 0 },
      { wx: 0, startWx: 0, targetWx: 0, stepping: false, stepT: 0, stepDur: 0.24, liftY: 0, u: 0, dir: 0 }
    ];
  }

  _startStep(idx, rootX, vx, restX, dur) {
    const f = this.feet[idx];
    const dir = vx >= 0 ? 1 : -1;
    const speed = Math.abs(vx);
    // Lead ahead by ~0.82 of strideTrigger in the travel direction so each step covers
    // a full natural stride and the hips glide smoothly over the planted foot.
    const leadMax = this.maxReachX * 0.78;
    const rawLead = speed > 12 ? dir * Math.min(leadMax, Math.max(this.strideTrigger * 0.65, speed * dur * 0.88)) : 0;
    let target = rootX + restX + rawLead;
    const futureRoot = rootX + vx * dur;
    const rel = target - futureRoot;
    const clampR = this.maxReachX * 0.84;
    if (rel > clampR) target = futureRoot + clampR;
    if (rel < -clampR) target = futureRoot - clampR;

    f.stepping = true;
    f.startWx = f.wx;
    f.targetWx = target;
    f.stepT = 0;
    f.stepDur = dur;
    f.u = 0;
    f.dir = target >= f.wx ? 1 : -1;
    this.lastStepped = idx;
    this.stepCount += 1;
  }

  update(rootX, lift, dt, poseBiasFront = 0, poseBiasBack = 0, slideMode = null) {
    const rest = [this.frontRest + poseBiasFront, this.backRest + poseBiasBack];

    // Initialize or recover cleanly from large seek/reset jumps
    if (!this.initialized || Math.abs(rootX - this.prevRootX) > 220) {
      this.initialized = true;
      this.prevRootX = rootX;
      this.stillTime = 0;
      this.activeSlideMode = slideMode || null;
      for (let i = 0; i < 2; i++) {
        this.feet[i].wx = rootX + rest[i];
        this.feet[i].targetWx = this.feet[i].wx;
        this.feet[i].stepping = false;
        this.feet[i].liftY = 0;
        this.feet[i].u = 0;
      }
      return this.getLocal(rootX);
    }

    const safeDt = Math.max(0, Math.min(0.05, dt));
    const dx = rootX - this.prevRootX;
    const vx = safeDt > 0.0005 ? dx / safeDt : 0;
    this.prevRootX = rootX;

    if (Math.abs(vx) < 6) this.stillTime += safeDt;
    else this.stillTime = 0;

    // Airborne: feet tuck cleanly under the character
    if (lift > 6) {
      this.activeSlideMode = null;
      for (let i = 0; i < 2; i++) {
        this.feet[i].wx = rootX + rest[i];
        this.feet[i].targetWx = this.feet[i].wx;
        this.feet[i].stepping = false;
        this.feet[i].liftY = 0;
        this.feet[i].u = 0;
      }
      return this.getLocal(rootX);
    }

    // Labeled intentional slide (lunge_slide, lunge_jab, dash_in, knockback_skid):
    // Deliberate braced stance gliding with rootX; seamlessly re-locks on exit.
    if (slideMode) {
      this.activeSlideMode = slideMode;
      const fDir = this.facing;
      let braceF = rest[0];
      let braceB = rest[1];
      if (slideMode === "lunge_slide") {
        braceF = fDir * this.maxReachX * 1.18;
        braceB = -fDir * this.maxReachX * 0.44;
      } else if (slideMode === "lunge_jab" || slideMode === "dash_in") {
        braceF = fDir * this.maxReachX * 0.72;
        braceB = -fDir * this.maxReachX * 0.64;
      } else if (slideMode === "knockback_skid") {
        braceF = fDir * this.maxReachX * 0.60;
        braceB = -fDir * this.maxReachX * 0.56;
      }
      const targets = [rootX + braceF, rootX + braceB];
      const blend = Math.min(1, safeDt * 18);
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i];
        f.stepping = false;
        f.liftY = 0;
        f.u = 0;
        // Move with rootX plus smooth settle into braced slide stance
        f.wx = (f.wx + dx) + (targets[i] - (f.wx + dx)) * blend;
        f.targetWx = f.wx;
      }
      return this.getLocal(rootX);
    }

    // Exiting a slide: feet remain pinned at their current world X (zero snap!)
    this.activeSlideMode = null;
    this.totalTravelPx += Math.abs(dx);

    // Advance active steps
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i];
      if (f.stepping) {
        f.stepT += safeDt;
        const u = Math.min(1, f.stepT / Math.max(0.08, f.stepDur));
        f.u = u;
        // Gently refine target in first 40% of swing if velocity changes, then lock cleanly
        if (u < 0.40 && Math.abs(vx) > 20) {
          const dir = vx >= 0 ? 1 : -1;
          const leadMax = this.maxReachX * 0.78;
          const lead = dir * Math.min(leadMax, Math.max(this.strideTrigger * 0.55, Math.abs(vx) * f.stepDur * (1 - u) * 0.85));
          let t = rootX + rest[i] + lead;
          const futureRoot = rootX + vx * f.stepDur * (1 - u);
          const clampR = this.maxReachX * 0.84;
          if (t - futureRoot > clampR) t = futureRoot + clampR;
          if (t - futureRoot < -clampR) t = futureRoot - clampR;
          f.targetWx = t;
        }
        // Smooth ease-in-out horizontal swing with clear mid-stride arc lift
        const su = u * u * (3 - 2 * u);
        f.wx = f.startWx + (f.targetWx - f.startWx) * su;
        const span = Math.abs(f.targetWx - f.startWx);
        const hScale = Math.max(0.45, Math.min(1.18, span / Math.max(12, this.strideTrigger * 1.15)));
        f.liftY = Math.sin(u * Math.PI) * this.stepHeight * hScale;
        if (u >= 1) {
          f.stepping = false;
          f.wx = f.targetWx;
          f.liftY = 0;
          f.u = 0;
        }
      }
    }

    // Distance-matched step trigger (1 step per stride length, never pattering!)
    const speed = Math.abs(vx);
    const dynamicDur = Math.max(
      this.minStepDur,
      Math.min(this.maxStepDur, (this.strideTrigger * 1.35) / Math.max(125, speed))
    );

    const err0 = Math.abs((rootX + rest[0]) - this.feet[0].wx);
    const err1 = Math.abs((rootX + rest[1]) - this.feet[1].wx);
    const order = (err0 > err1 + 2.0) ? [0, 1] : (err1 > err0 + 2.0 ? [1, 0] : [1 - this.lastStepped, this.lastStepped]);

    for (const idx of order) {
      const f = this.feet[idx];
      const other = this.feet[1 - idx];
      if (f.stepping) continue;

      const err = Math.abs((rootX + rest[idx]) - f.wx);
      const localAbs = Math.abs(f.wx - rootX);
      // Only override double-support lock if foot approaches IK reach limit
      const criticalReach = localAbs > this.maxReachX * 0.92;
      const urgentReach = localAbs > this.maxReachX * 0.82;
      const otherBlocks = other.stepping && other.u < (criticalReach ? 0.45 : (urgentReach ? 0.68 : 0.84));
      if (otherBlocks) continue;

      const movingTrigger = err > this.strideTrigger;
      const settleTrigger = this.stillTime > 0.16 && err > this.settleErr;

      if (criticalReach || urgentReach || movingTrigger) {
        const dur = criticalReach ? this.minStepDur : dynamicDur;
        this._startStep(idx, rootX, vx, rest[idx], dur);
        break;
      } else if (settleTrigger) {
        this._startStep(idx, rootX, 0, rest[idx], 0.20);
        break;
      }
    }

    return this.getLocal(rootX);
  }

  getStats() {
    return {
      steps: this.stepCount,
      travelPx: Number(this.totalTravelPx.toFixed(1)),
      strideTriggerPx: Number(this.strideTrigger.toFixed(1))
    };
  }

  getLocal(rootX) {
    const sliding = Boolean(this.activeSlideMode);
    return {
      slideMode: this.activeSlideMode,
      front: {
        localX: this.feet[0].wx - rootX,
        worldX: this.feet[0].wx,
        liftY: this.feet[0].liftY,
        stepping: this.feet[0].stepping,
        sliding,
        planted: !this.feet[0].stepping && !sliding,
        u: this.feet[0].u,
        dir: this.feet[0].dir
      },
      back: {
        localX: this.feet[1].wx - rootX,
        worldX: this.feet[1].wx,
        liftY: this.feet[1].liftY,
        stepping: this.feet[1].stepping,
        sliding,
        planted: !this.feet[1].stepping && !sliding,
        u: this.feet[1].u,
        dir: this.feet[1].dir
      }
    };
  }
}
