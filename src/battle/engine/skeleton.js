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
  const maxReach = (L1 + L2) * 0.995;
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
 */
export class VerletChain {
  constructor(count, segLen) {
    this.count = count;
    this.segLen = segLen;
    this.pts = Array.from({ length: count }, () => ({ x: 0, y: 0 }));
    this.prev = Array.from({ length: count }, () => ({ x: 0, y: 0 }));
    this.initialized = false;
  }

  reset(ax, ay, dirX = -1) {
    for (let i = 0; i < this.count; i++) {
      // Initialize hanging naturally back-and-down from the collar
      this.pts[i].x = ax + dirX * i * this.segLen * 0.86;
      this.pts[i].y = ay + i * this.segLen * 0.44;
      this.prev[i].x = this.pts[i].x;
      this.prev[i].y = this.pts[i].y;
    }
    this.initialized = true;
  }

  step(anchorX, anchorY, windX, windY, dt = 1 / 60, damping = 0.82, time = 0, constraints = null) {
    if (!this.initialized) {
      this.reset(anchorX, anchorY, windX >= 0 ? 1 : -1);
    }
    // Safety clamp: damping MUST stay in [0, 0.94] so velocity can NEVER amplify/orbit!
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

    // Distance + directional cone constraints (6 iterations for smooth, non-orbiting cloth)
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

        // Enforce trailing behind the neck & hanging naturally (never crossing in front of face or curling above cap)
        if (trailBehind) {
          const minBack = -this.segLen * 0.42;
          if (dx > minBack) dx = minBack;
          // Prevent upward curl: each segment stays level or gently angled down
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
  }
}
