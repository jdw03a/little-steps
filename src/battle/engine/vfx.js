// WebGL VFX, Dynamic Lighting, Weapon Slash Ribbon Trails, Pooled Particles, and Physics Bone Shatter
import { Container, Graphics, Sprite, Texture, Mesh, MeshGeometry } from "pixi.js";

/**
 * Generate soft radial glow & spark textures on an offscreen canvas once, then reuse across hundreds of pooled WebGL sprites.
 */
export function createVfxTextures() {
  const mk = (size, drawFn) => {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    drawFn(ctx, size);
    return Texture.from(c);
  };

  const glow = mk(64, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.28, "rgba(255,255,255,0.65)");
    g.addColorStop(0.65, "rgba(255,255,255,0.16)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });

  const spark = mk(64, (ctx, s) => {
    ctx.translate(s / 2, s / 2);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, s * 0.48);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.5, "rgba(255,255,255,0.5)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.scale(1.0, 0.28);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.48, 0, Math.PI * 2);
    ctx.fill();
  });

  const dust = mk(64, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(230,218,195,0.85)");
    g.addColorStop(0.55, "rgba(185,172,152,0.42)");
    g.addColorStop(1, "rgba(150,140,128,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });

  return { glow, spark, dust };
}

/**
 * Smooth glowing weapon slash ribbon trail in world space (additive WebGL Graphics).
 */
export class SlashTrail {
  constructor(maxSamples = 12) {
    this.maxSamples = maxSamples;
    this.samples = [];
    this.gfx = new Graphics();
    this.gfx.blendMode = "add";
  }

  clear() {
    this.samples.length = 0;
    this.gfx.clear();
  }

  push(tipX, tipY, hiltX, hiltY, active, color = 0x7cebff) {
    if (active) {
      if (this.samples.length > 0) {
        const prev = this.samples[0];
        const dist = Math.hypot(tipX - prev.tipX, tipY - prev.tipY);
        if (dist > 280) {
          this.samples.length = 0;
        } else if (dist < 3) {
          // Skip stationary duplicates (e.g. during hitstop) so trail never bunches into blocks
          this.render();
          return;
        } else if (dist > 22) {
          // Subdivide fast swings along a curved arc for a silky continuous crescent
          const steps = Math.min(5, Math.ceil(dist / 20));
          for (let s = 1; s < steps; s++) {
            const u = s / steps;
            const mx = prev.hiltX + (hiltX - prev.hiltX) * u;
            const my = prev.hiltY + (hiltY - prev.hiltY) * u;
            const a0 = Math.atan2(prev.tipY - prev.hiltY, prev.tipX - prev.hiltX);
            const a1 = Math.atan2(tipY - hiltY, tipX - hiltX);
            let da = a1 - a0;
            while (da > Math.PI) da -= Math.PI * 2;
            while (da < -Math.PI) da += Math.PI * 2;
            const a = a0 + da * u;
            const len0 = Math.hypot(prev.tipX - prev.hiltX, prev.tipY - prev.hiltY);
            const len1 = Math.hypot(tipX - hiltX, tipY - hiltY);
            const len = len0 + (len1 - len0) * u;
            this.samples.unshift({
              tipX: mx + Math.cos(a) * len,
              tipY: my + Math.sin(a) * len,
              hiltX: mx,
              hiltY: my,
              color
            });
          }
        }
      }
      this.samples.unshift({ tipX, tipY, hiltX, hiltY, color });
      while (this.samples.length > this.maxSamples * 2) this.samples.pop();
    } else if (this.samples.length > 0) {
      this.samples.splice(-2);
    }
    this.render();
  }

  _smoothCurve(pts) {
    if (pts.length <= 2) return pts;
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      // One midpoint via Catmull-Rom for smooth continuous curvature
      const mx = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * 0.5 + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * 0.25 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * 0.125);
      const my = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * 0.5 + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * 0.25 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * 0.125);
      out.push({ x: mx, y: my }, p2);
    }
    return out;
  }

  _drawRibbon(g, outerPts, innerPts, color, alpha) {
    if (outerPts.length < 2) return;
    const poly = [];
    for (let i = 0; i < outerPts.length; i++) poly.push(outerPts[i].x, outerPts[i].y);
    for (let i = innerPts.length - 1; i >= 0; i--) poly.push(innerPts[i].x, innerPts[i].y);
    g.poly(poly).fill({ color, alpha });
  }

  render() {
    const g = this.gfx;
    g.clear();
    const n = this.samples.length;
    if (n < 2) return;

    const color = this.samples[0].color;
    const tipRaw = [];
    const innerOuterGlow = [];
    const innerMid = [];
    const innerCore = [];

    for (let i = 0; i < n; i++) {
      const s = this.samples[i];
      const u = i / (n - 1); // 0 at leading edge, 1 at tail
      // Smooth crescent taper: widest near leading edge, pinches to 0 at tail
      const taper = Math.pow(1 - u, 1.35);
      const dx = s.hiltX - s.tipX;
      const dy = s.hiltY - s.tipY;
      tipRaw.push({ x: s.tipX, y: s.tipY });
      innerOuterGlow.push({ x: s.tipX + dx * (0.72 * taper), y: s.tipY + dy * (0.72 * taper) });
      innerMid.push({ x: s.tipX + dx * (0.46 * taper), y: s.tipY + dy * (0.46 * taper) });
      innerCore.push({ x: s.tipX + dx * (0.14 * taper), y: s.tipY + dy * (0.14 * taper) });
    }

    const tipSmooth = this._smoothCurve(tipRaw);
    this._drawRibbon(g, tipSmooth, this._smoothCurve(innerOuterGlow), color, 0.22);
    this._drawRibbon(g, tipSmooth, this._smoothCurve(innerMid), color, 0.42);
    this._drawRibbon(g, tipSmooth, this._smoothCurve(innerCore), 0xffffff, 0.72);
  }
}

/**
 * Pooled WebGL Particle System (embers, metallic sparks, dust clouds, arcane shards).
 */
export class ParticleSystem {
  constructor(textures) {
    this.tex = textures;
    this.addContainer = new Container();
    this.normalContainer = new Container();
    this.particles = [];
    this.rngState = 1337;
  }

  // Deterministic PRNG so headless renders are 100% reproducible frame-for-frame!
  rand() {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  resetSeed(seed = 1337) {
    this.rngState = seed;
    for (const p of this.particles) p.sprite.destroy();
    this.particles.length = 0;
  }

  spawn({
    x, y, vx = 0, vy = 0, ax = 0, ay = 0,
    size = 14, endSize = 2, life = 0.5,
    color = 0xffe066, alpha = 1, kind = "glow",
    additive = true, drag = 0.96, orientVel = false
  }) {
    const tex = kind === "spark" ? this.tex.spark : kind === "dust" ? this.tex.dust : this.tex.glow;
    const sp = new Sprite(tex);
    sp.anchor.set(0.5);
    sp.tint = color;
    sp.blendMode = additive ? "add" : "normal";
    sp.position.set(x, y);
    sp.width = size;
    sp.height = size;
    sp.alpha = alpha;
    (additive ? this.addContainer : this.normalContainer).addChild(sp);

    this.particles.push({
      sprite: sp, x, y, vx, vy, ax, ay,
      size, endSize, age: 0, life, alpha, drag, orientVel
    });
  }

  emitSparks(x, y, count = 20, color = 0xffe27a, speed = 340, spread = Math.PI * 2, dirAngle = 0) {
    for (let i = 0; i < count; i++) {
      const a = dirAngle + (this.rand() - 0.5) * spread;
      const spd = speed * (0.35 + this.rand() * 0.85);
      this.spawn({
        x: x + (this.rand() - 0.5) * 14,
        y: y + (this.rand() - 0.5) * 14,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 60,
        ay: 540,
        size: 16 + this.rand() * 18,
        endSize: 2,
        life: 0.24 + this.rand() * 0.34,
        color: this.rand() > 0.25 ? color : 0xffffff,
        kind: "spark",
        additive: true,
        drag: 0.94,
        orientVel: true
      });
    }
    // Bright additive impact flash core
    this.spawn({
      x, y, size: 120, endSize: 18, life: 0.16,
      color, alpha: 0.95, kind: "glow", additive: true
    });
  }

  emitDust(x, y, count = 8, dirX = -1, scale = 1) {
    for (let i = 0; i < count; i++) {
      this.spawn({
        x: x + (this.rand() - 0.5) * 28 * scale,
        y: y - this.rand() * 8,
        vx: dirX * (35 + this.rand() * 95) + (this.rand() - 0.5) * 60,
        vy: -(18 + this.rand() * 55),
        ay: -12,
        size: (20 + this.rand() * 24) * scale,
        endSize: (46 + this.rand() * 28) * scale,
        life: 0.38 + this.rand() * 0.34,
        color: 0xd9cbb8,
        alpha: 0.55,
        kind: "dust",
        additive: false,
        drag: 0.93
      });
    }
  }

  emitEmbers(x, y, count = 6, color = 0xff7722) {
    for (let i = 0; i < count; i++) {
      this.spawn({
        x: x + (this.rand() - 0.5) * 50,
        y: y + (this.rand() - 0.5) * 40,
        vx: (this.rand() - 0.5) * 45,
        vy: -(45 + this.rand() * 90),
        ax: (this.rand() - 0.5) * 30,
        size: 8 + this.rand() * 12,
        endSize: 1,
        life: 0.6 + this.rand() * 0.9,
        color: this.rand() > 0.3 ? color : 0xffe494,
        alpha: 0.85,
        kind: "glow",
        additive: true,
        drag: 0.98
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        p.sprite.destroy();
        this.particles.splice(i, 1);
        continue;
      }
      const u = p.age / p.life;
      p.vx = (p.vx + p.ax * dt) * Math.pow(p.drag, dt * 60);
      p.vy = (p.vy + p.ay * dt) * Math.pow(p.drag, dt * 60);
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const sz = p.size + (p.endSize - p.size) * u;
      p.sprite.position.set(p.x, p.y);
      p.sprite.width = sz;
      p.sprite.height = sz;
      p.sprite.alpha = p.alpha * (1 - u * u);
      if (p.orientVel) {
        p.sprite.rotation = Math.atan2(p.vy, p.vx);
      }
    }
  }
}

/**
 * Physics-driven tumbling bones on Skeleton defeat!
 * Each bone launches from its exact world-space rig position, tumbles under gravity,
 * bounces off the cobblestone floor with dust & shadows, and settles into a heap.
 */
export class BoneShatterSystem {
  constructor(groundY) {
    this.groundY = groundY;
    this.container = new Container();
    this.bones = [];
    this.active = false;
  }

  clear() {
    for (const b of this.bones) {
      b.sprite.destroy();
      b.shadow.destroy();
    }
    this.bones.length = 0;
    this.active = false;
  }

  // mode: "bones" (Skeleton shatter) or "rubble" (Troll wide flat scatter - Fix a!)
  trigger(worldParts, skelTextures, tint = 0xffffff, particles = null, mode = "bones") {
    this.clear();
    this.active = true;
    let seed = mode === "rubble" ? 7717 : 4242;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const isRubble = mode === "rubble";
    if (isRubble && particles && worldParts.length > 0) {
      // Big initial rock-burst dust cloud at Troll's base
      particles.emitDust(worldParts[0].x, this.groundY + 4, 14, 1.5, 0.8);
    }

    worldParts.forEach((part, idx) => {
      const tex = skelTextures[part.key] || part.tex;
      if (!tex) return;
      const sh = new Graphics();
      sh.ellipse(0, 0, Math.max(14, part.w * 0.42), 6).fill({ color: 0x05050a, alpha: 0.42 });
      this.container.addChild(sh);

      const sp = new Sprite(tex);
      sp.anchor.set(0.5);
      // For rubble mode, shrink oversized torso/pelvis slightly so chunks read as flat broken boulders, not a standing torso!
      const scaleAdj = isRubble && (part.key === "torso" || part.key === "pelvis") ? 0.68 : 1.0;
      sp.width = part.w * scaleAdj;
      sp.height = part.h * scaleAdj;
      sp.position.set(part.x, part.y);
      sp.rotation = part.rot;
      sp.tint = tint;
      this.container.addChild(sp);

      let vx, vy, vRot;
      if (isRubble) {
        // Wide fan-out scatter in both directions so rubble settles into a low, flat, spread-out field
        const fan = (idx / Math.max(1, worldParts.length - 1)) - 0.38; // bias slightly right away from hero
        vx = fan * 420 + (rand() - 0.5) * 190;
        vy = -(220 + rand() * 310);
        vRot = (rand() - 0.5) * 18;
      } else {
        const isHeavy = part.key === "head" || part.key === "torso" || part.key === "shield";
        vx = (part.key === "cape" ? 30 : -45) + rand() * 195 + (part.key === "sword" ? 45 : 0);
        vy = -(190 + rand() * 270 + (isHeavy ? -35 : 45));
        vRot = (rand() - 0.4) * 11;
      }

      this.bones.push({
        sprite: sp,
        shadow: sh,
        x: part.x,
        y: part.y,
        vx,
        vy,
        rot: part.rot,
        vRot,
        // Low flat settle offset for rubble chunks
        radius: isRubble ? Math.max(8, Math.min(sp.width, sp.height) * 0.16) : Math.max(10, Math.min(part.w, part.h) * 0.25),
        restJitterY: isRubble ? (rand() * 14 - 4) : 0,
        bounceRestitution: isRubble ? (0.48 + rand() * 0.12) : 0.42,
        bounces: 0,
        isRubble,
        particles
      });
    });
  }

  update(dt) {
    if (!this.active) return;
    const G = 1380;
    for (const b of this.bones) {
      b.vy += G * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vRot * dt;

      const floorY = this.groundY - b.radius * 0.42 + 10 + b.restJitterY;
      if (b.y >= floorY) {
        b.y = floorY;
        if (Math.abs(b.vy) > 58) {
          b.vy = -b.vy * b.bounceRestitution;
          b.vx *= b.isRubble ? 0.78 : 0.68;
          b.vRot *= b.isRubble ? 0.68 : 0.58;
          b.bounces++;
          if (b.particles && b.bounces <= (b.isRubble ? 3 : 2)) {
            b.particles.emitDust(b.x, this.groundY + 5, b.isRubble ? 4 : 3, 1, 0.55);
          }
        } else {
          b.vy = 0;
          b.vx *= 0.85;
          b.vRot *= 0.74;
        }
      }

      // Keep inside arena bounds
      if (b.x > 1185) { b.x = 1185; b.vx = -Math.abs(b.vx) * 0.45; }
      if (b.x < 140)  { b.x = 140;  b.vx =  Math.abs(b.vx) * 0.45; }

      b.sprite.position.set(b.x, b.y);
      b.sprite.rotation = b.rot;
      const hAbove = Math.max(0, floorY - b.y);
      const sScale = Math.max(0.3, 1 - hAbove / 320);
      b.shadow.position.set(b.x, this.groundY + 9 + b.restJitterY * 0.5);
      b.shadow.scale.set(sScale, sScale);
      b.shadow.alpha = 0.55 * sScale;
    }
  }
}

export class WraithDissolveSystem {
  constructor(groundY) {
    this.groundY = groundY;
    this.container = new Container();
    this.items = [];
    this.active = false;
  }
  clear() {
    for (const it of this.items) it.sp.destroy();
    this.items.length = 0;
    this.active = false;
  }
  trigger(parts, particles) {
    this.clear();
    this.active = true;
    for (const p of parts) {
      if (!p.tex) continue;
      const sp = new Sprite(p.tex);
      sp.anchor.set(0.5);
      sp.width = p.w;
      sp.height = p.h;
      sp.position.set(p.x, p.y);
      sp.rotation = p.rot;
      this.container.addChild(sp);
      if (p.drop) {
        this.items.push({ sp, type: "drop", x: p.x, y: p.y, vx: 38, vy: -90, rot: p.rot, vRot: 3.2, bounced: false, particles });
      } else {
        this.items.push({ sp, type: "wisp", x: p.x, y: p.y, vx: (Math.random() - 0.5) * 45, vy: -(70 + Math.random() * 65), rot: p.rot, vRot: (Math.random() - 0.5) * 2.2, alpha: 1, life: 0 });
      }
    }
    if (particles && parts.length > 0) {
      particles.emitSparks(parts[0].x, parts[0].y, 28, 0x56f0ff);
    }
  }
  update(dt) {
    if (!this.active) return;
    for (const it of this.items) {
      if (it.type === "drop") {
        it.vy += 1200 * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.rot += it.vRot * dt;
        const floorY = this.groundY - 10;
        if (it.y >= floorY) {
          it.y = floorY;
          if (Math.abs(it.vy) > 60) {
            it.vy = -it.vy * 0.35;
            it.vx *= 0.6;
            it.vRot *= 0.5;
            if (!it.bounced && it.particles) {
              it.bounced = true;
              it.particles.emitDust(it.x, this.groundY + 4, 5, 1, 0.55);
            }
          } else {
            it.vy = 0; it.vx *= 0.8; it.vRot *= 0.7;
          }
        }
        it.sp.position.set(it.x, it.y);
        it.sp.rotation = it.rot;
      } else {
        it.life += dt;
        it.x += it.vx * dt + Math.sin(it.life * 6) * 18 * dt;
        it.y += it.vy * dt;
        it.rot += it.vRot * dt;
        it.alpha = Math.max(0, 1 - it.life / 1.35);
        it.sp.position.set(it.x, it.y);
        it.sp.rotation = it.rot;
        it.sp.alpha = it.alpha;
        it.sp.scale.x *= (1 + dt * 0.25);
      }
    }
  }
}


/**
 * Jagged ground fissure decal drawn on the stone floor when the Troll rips a boulder out of the earth.
 */
export class GroundCrackLayer {
  constructor() {
    this.gfx = new Graphics();
    this.cracks = [];
  }
  clear() {
    this.cracks.length = 0;
    this.gfx.clear();
  }
  addCrack(x, y, scale = 1.0) {
    this.cracks.push({ x, y, scale, age: 0, maxAge: 3.6 });
  }
  update(dt) {
    this.gfx.clear();
    for (let i = this.cracks.length - 1; i >= 0; i--) {
      const c = this.cracks[i];
      c.age += dt;
      if (c.age >= c.maxAge) {
        this.cracks.splice(i, 1);
        continue;
      }
      const grow = Math.min(1, c.age / 0.16);
      const fade = c.age > c.maxAge - 0.8 ? Math.max(0, (c.maxAge - c.age) / 0.8) : 1;
      const s = c.scale * grow;
      const x = c.x, y = c.y;
      // Crater shadow pit
      this.gfx.ellipse(x, y + 2, 54 * s, 14 * s).fill({ color: 0x090c14, alpha: 0.72 * fade });
      this.gfx.ellipse(x, y + 1, 44 * s, 9 * s).fill({ color: 0x161b26, alpha: 0.65 * fade });
      // Jagged radial fracture lines
      const rays = [
        [[-8, 0], [-36, -6], [-64, -2]],
        [[8, 0], [38, -5], [68, 2]],
        [[-4, 3], [-24, 12], [-48, 16]],
        [[6, 3], [28, 11], [52, 15]],
        [[0, -2], [-12, -12], [-26, -15]],
        [[4, -2], [18, -11], [34, -14]]
      ];
      for (const ray of rays) {
        this.gfx.moveTo(x + ray[0][0] * s, y + ray[0][1] * s);
        for (let j = 1; j < ray.length; j++) {
          this.gfx.lineTo(x + ray[j][0] * s, y + ray[j][1] * s);
        }
        this.gfx.stroke({ color: 0x0b0f18, width: 3.2 * fade, alpha: 0.88 * fade });
      }
      // Subtle warm rim chips around crater
      this.gfx.ellipse(x - 30 * s, y + 6 * s, 6 * s, 3 * s).fill({ color: 0x7c7365, alpha: 0.8 * fade });
      this.gfx.ellipse(x + 28 * s, y + 5 * s, 7 * s, 3.5 * s).fill({ color: 0x6b6358, alpha: 0.8 * fade });
      this.gfx.ellipse(x + 4 * s, y + 11 * s, 5 * s, 2.5 * s).fill({ color: 0x4f7d32, alpha: 0.75 * fade });
    }
  }
}

/**
 * Deterministic angular rock & moss rubble chunks with gravity and ground bounce.
 */
export class RubbleSystem {
  constructor(groundY) {
    this.groundY = groundY;
    this.gfx = new Graphics();
    this.chunks = [];
    this.seed = 4242;
  }
  reset(seed = 4242) {
    this.chunks.length = 0;
    this.gfx.clear();
    this.seed = seed >>> 0;
  }
  _rand() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  emit(x, y, count = 14, spreadVx = 260, upVy = 360) {
    const colors = [0x8b7e6d, 0x6e6457, 0x544d44, 0x5f8f38, 0xa39582];
    for (let i = 0; i < count; i++) {
      const sz = 4 + this._rand() * 8;
      this.chunks.push({
        x: x + (this._rand() - 0.5) * 34,
        y: y + (this._rand() - 0.5) * 14,
        vx: (this._rand() - 0.5) * spreadVx * 2,
        vy: -(upVy * (0.45 + this._rand() * 0.75)),
        rot: this._rand() * Math.PI * 2,
        vRot: (this._rand() - 0.5) * 14,
        sz,
        color: colors[Math.floor(this._rand() * colors.length)],
        life: 0,
        maxLife: 0.85 + this._rand() * 0.55
      });
    }
  }
  update(dt) {
    this.gfx.clear();
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i];
      c.life += dt;
      if (c.life >= c.maxLife) {
        this.chunks.splice(i, 1);
        continue;
      }
      c.vy += 1280 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vRot * dt;
      const floorY = this.groundY + 4;
      if (c.y > floorY) {
        c.y = floorY;
        if (Math.abs(c.vy) > 90) {
          c.vy = -c.vy * 0.36;
          c.vx *= 0.65;
          c.vRot *= 0.6;
        } else {
          c.vy = 0; c.vx *= 0.8; c.vRot *= 0.7;
        }
      }
      const alpha = c.life > c.maxLife - 0.3 ? Math.max(0, (c.maxLife - c.life) / 0.3) : 1;
      // Draw jagged 4-corner rock polygon
      const r = c.sz;
      const ca = Math.cos(c.rot), sa = Math.sin(c.rot);
      const pts = [
        [-r, -r * 0.7],
        [r * 0.9, -r * 0.85],
        [r * 1.1, r * 0.65],
        [-r * 0.8, r * 0.8]
      ];
      this.gfx.moveTo(c.x + pts[0][0] * ca - pts[0][1] * sa, c.y + pts[0][0] * sa + pts[0][1] * ca);
      for (let j = 1; j < pts.length; j++) {
        this.gfx.lineTo(c.x + pts[j][0] * ca - pts[j][1] * sa, c.y + pts[j][0] * sa + pts[j][1] * ca);
      }
      this.gfx.closePath().fill({ color: c.color, alpha }).stroke({ color: 0x243044, width: 1.5, alpha });
    }
  }
}
