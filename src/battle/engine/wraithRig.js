import { Container, Sprite, Graphics, MeshPlane, MeshRope, Point, ColorMatrixFilter } from "pixi.js";
import { Skeleton,  VerletChain  } from "./skeleton.js";
import { D, applyWhiteFlash, getAtlasRects, sliceAtlas, sizeByHeight, makeDeformingLimb, bendLimbMesh, limbEndLeft } from "./meshRig.js";
import SKINS from "./data/skins.json";

export class WraithRig {
  constructor(wraithTex, wraithAtlas, glowTex, stageScale = 1.3333, initialVariant = "lantern") {
    this.baseS = 0.64 * stageScale;
    this.S = this.baseS;
    this.P = getAtlasRects(wraithAtlas);
    this.tex = sliceAtlas(wraithTex, wraithAtlas);
    this.glowTex = glowTex;

    this.skeleton = new Skeleton("wraith_family_v2");
    this.skeleton.addBone("root", null, 0);
    this.skeleton.addBone("torso", "root", 110 * this.S);
    this.skeleton.addBone("head", "torso", 55 * this.S);

    this.container = new Container();
    this.shadow = new Graphics();
    this.auraGlow = new Sprite(glowTex);
    this.auraGlow.anchor.set(0.5);
    this.auraGlow.blendMode = "add";

    this.body = new Container();
    this.container.addChild(this.shadow, this.auraGlow, this.body);
    this.flashFilter = new ColorMatrixFilter();

    // 3 Verlet robe tatters + 2 Verlet glowing tail wisps (vertical MeshRopes)
    this.robeChains = [
      new VerletChain(7, 17 * this.S),
      new VerletChain(7, 19 * this.S),
      new VerletChain(7, 16 * this.S),
    ];
    this.wispChains = [
      new VerletChain(7, 18 * this.S),
      new VerletChain(7, 15 * this.S),
    ];
    this.robePts = this.robeChains.map(c => Array.from({ length: c.count }, () => new Point(0, 0)));
    this.wispPts = this.wispChains.map(c => Array.from({ length: c.count }, () => new Point(0, 0)));

    this.robeRopes = this.robePts.map((pts, idx) => {
      const r = new MeshRope({ texture: this.tex.robe_tatter, points: pts, textureScale: 0 });
      r.alpha = idx === 1 ? 0.96 : 0.88;
      return r;
    });
    this.wispRopes = this.wispPts.map((pts, idx) => {
      const r = new MeshRope({ texture: this.tex.tail_wisp, points: pts, textureScale: 0 });
      r.blendMode = "add";
      r.alpha = idx === 0 ? 0.72 : 0.52;
      return r;
    });

    // Verlet pendulum for the iron lantern on a chain (5 nodes, clamped damping)
    this.lanternChain = new VerletChain(5, 11 * this.S);
    this.chainGfx = new Graphics();

    // Far arm (claws or Banshee Scythe)
    this.farUA = makeDeformingLimb(this.tex.upper_arm, 32 * this.S, 54 * this.S, 4);
    this.farFA = makeDeformingLimb(this.tex.forearm, 22 * this.S, 52 * this.S, 4);
    this.farHand = new Sprite(this.tex.claw_hand);
    this.farHand.anchor.set(0.75, 0.45);
    this.scytheSprite = new Sprite(this.tex.banshee_scythe);
    this.scytheSprite.anchor.set(0.66, 0.82);
    this.scytheSprite.visible = false;

    // Torso, mantle, head
    this.torsoSprite = new Sprite(this.tex.robe_torso);
    this.torsoSprite.anchor.set(0.5, 0.08);
    this.mantleSprite = new Sprite(this.tex.lantern_mantle);
    this.mantleSprite.anchor.set(0.5, 0.14);
    this.headSprite = new Sprite(this.tex.lantern_head);
    this.headSprite.anchor.set(0.52, 0.74);

    // Near arm (holds lantern chain)
    this.nearUA = makeDeformingLimb(this.tex.upper_arm, 34 * this.S, 56 * this.S, 4);
    this.nearFA = makeDeformingLimb(this.tex.forearm, 24 * this.S, 52 * this.S, 4);
    this.nearHand = new Sprite(this.tex.claw_hand);
    this.nearHand.anchor.set(0.75, 0.45);

    // Lantern + dynamic additive flame glow
    this.lanternSprite = new Sprite(this.tex.lantern);
    this.lanternSprite.anchor.set(0.5, 0.06);
    this.lanternGlow = new Sprite(glowTex);
    this.lanternGlow.anchor.set(0.5);
    this.lanternGlow.blendMode = "add";

    this.rimLight = new Graphics();
    this.rimLight.blendMode = "add";

    // Layer order: back wisps -> back robe tatters -> far arm & scythe -> torso -> front tatter -> mantle -> head -> near arm -> chain & lantern -> rim
    this.body.addChild(
      this.wispRopes[1],
      this.robeRopes[0],
      this.robeRopes[2],
      this.farUA.mesh, this.farFA.mesh, this.scytheSprite, this.farHand,
      this.wispRopes[0],
      this.torsoSprite,
      this.robeRopes[1],
      this.mantleSprite,
      this.headSprite,
      this.nearUA.mesh, this.nearFA.mesh, this.nearHand,
      this.chainGfx, this.lanternGlow, this.lanternSprite,
      this.rimLight
    );

    this.lanternWorld = { x: 0, y: 0 };
    this.clawTipWorld = { x: 0, y: 0 };
    this.clawBaseWorld = { x: 0, y: 0 };
    this.lastX = null;

    this.setVariant(initialVariant);
  }

  setVariant(variantId) {
    const v = SKINS.families.wraith.variants[variantId] || SKINS.families.wraith.variants.lantern;
    this.variant = v;
    this.S = this.baseS * v.scale;
    const S = this.S;

    // Update chain segment lengths
    this.robeChains[0].segLen = 17 * S * v.tatterLen;
    this.robeChains[1].segLen = 19 * S * v.tatterLen;
    this.robeChains[2].segLen = 16 * S * v.tatterLen;
    this.wispChains[0].segLen = 18 * S * v.wispLen;
    this.wispChains[1].segLen = 15 * S * v.wispLen;
    this.lanternChain.segLen = 10.5 * S;

    const rebuildLimb = (limb, w, h) => {
      const wScale = w / limb.mesh.texture.width;
      const hScale = h / limb.mesh.texture.height;
      const orig = new MeshPlane({ texture: limb.mesh.texture, verticesX: 2, verticesY: limb.segsY + 1 });
      const bp = new Float32Array(orig.geometry.positions);
      for (let i = 0; i < bp.length; i += 2) {
        bp[i] = (bp[i] - limb.mesh.texture.width * 0.5) * wScale;
        bp[i + 1] = bp[i + 1] * hScale;
      }
      limb.basePos = bp;
      limb.width = w;
      limb.height = h;
      const posAttr = limb.mesh.geometry.getAttribute("aPosition");
      posAttr.buffer.data.set(bp);
      posAttr.buffer.update();
      orig.destroy();
    };
    rebuildLimb(this.farUA, 32 * S, 54 * S);
    rebuildLimb(this.farFA, 21 * S, 50 * S);
    rebuildLimb(this.nearUA, 34 * S, 56 * S);
    rebuildLimb(this.nearFA, 23 * S, 50 * S);

    const fhd = sizeByHeight(this.P.claw_hand, 42 * S);
    this.farHand.width = fhd.w; this.farHand.height = fhd.h;
    this.nearHand.width = fhd.w * 1.04; this.nearHand.height = fhd.h * 1.04;

    const tor = sizeByHeight(this.P.robe_torso, 118 * S);
    this.torsoSprite.width = tor.w; this.torsoSprite.height = tor.h;

    this.mantleSprite.texture = this.tex[v.parts.mantle];
    const mRect = this.P[v.parts.mantle];
    const mSz = sizeByHeight(mRect, (v.id === "banshee" ? 104 : 88) * S);
    this.mantleSprite.width = mSz.w; this.mantleSprite.height = mSz.h;

    this.headSprite.texture = this.tex[v.parts.head];
    const hRect = this.P[v.parts.head];
    const hSz = sizeByHeight(hRect, (v.id === "banshee" ? 108 : v.id === "wisp" ? 86 : 96) * S);
    this.headSprite.width = hSz.w; this.headSprite.height = hSz.h;

    this.lanternSprite.texture = this.tex[v.parts.lantern];
    const lRect = this.P[v.parts.lantern];
    const lSz = sizeByHeight(lRect, (v.id === "wisp" ? 64 : v.id === "banshee" ? 88 : 78) * S);
    this.lanternSprite.width = lSz.w; this.lanternSprite.height = lSz.h;

    this.lanternGlow.tint = v.lanternGlow;
    this.auraGlow.tint = v.auraColor;

    if (v.parts.scythe) {
      this.scytheSprite.visible = true;
      const scSz = sizeByHeight(this.P[v.parts.scythe], 168 * S);
      this.scytheSprite.width = scSz.w;
      this.scytheSprite.height = scSz.h;
    } else {
      this.scytheSprite.visible = false;
    }

    this.resetCloth();
  }

  resetCloth() {
    for (const c of this.robeChains) c.initialized = false;
    for (const c of this.wispChains) c.initialized = false;
    this.lanternChain.initialized = false;
    this.lastX = null;
  }

  update(state, stageGroundY, dt, time) {
    const S = this.S;
    const p = state.pose;
    const facing = state.facing ?? -1; // -1 faces left (toward hero), +1 faces right (blinked behind hero)
    const flipX = facing < 0 ? 1 : -1;

    this.container.visible = !state.hidden;
    if (state.hidden) return;

    const alpha = state.alpha ?? 1;
    this.container.alpha = alpha;

    const hoverBob = Math.sin(time * 3.8) * 9 * S + (p.hoverOffset || 0) * S;
    const hoverH = this.variant.hoverBase * S + hoverBob;

    this.container.position.set(state.x, stageGroundY);
    this.body.position.set(0, -hoverH);
    this.body.scale.set(flipX, 1);

    // Ground spectral shadow + mist glow
    this.shadow.clear();
    const sScale = Math.max(0.55, 1 - hoverH / 260);
    this.shadow.ellipse(0, 6, 56 * S * sScale, 13 * S * sScale).fill({ color: 0x070c18, alpha: 0.48 * alpha });
    this.shadow.ellipse(0, 4, 48 * S * sScale, 9 * S * sScale).fill({ color: this.variant.auraColor, alpha: 0.14 * alpha });

    this.auraGlow.position.set(0, -hoverH - 115 * S);
    this.auraGlow.width = 240 * S;
    this.auraGlow.height = 290 * S;
    this.auraGlow.alpha = (0.18 + Math.sin(time * 4.5) * 0.04) * alpha;

    // Velocity for cloth drag (clamped!)
    const rawVx = this.lastX === null ? 0 : (state.x - this.lastX) / Math.max(0.016, dt);
    const velX = Math.max(-240, Math.min(240, rawVx));
    this.lastX = state.x;

    // Upper torso & shoulder anchor
    const leanRad = (p.torsoLean || 0) * D;
    const hipX = 0;
    const hipY = -74 * S;
    const shX = hipX - Math.sin(leanRad) * 92 * S;
    const shY = hipY - Math.cos(leanRad) * 92 * S;

    this.torsoSprite.position.set(shX, shY + 6 * S);
    this.torsoSprite.rotation = -leanRad * 0.85;

    this.mantleSprite.position.set(shX, shY - 2 * S);
    this.mantleSprite.rotation = -leanRad * 0.72;

    this.headSprite.position.set(shX - Math.sin(leanRad) * 14 * S, shY - 12 * S);
    this.headSprite.rotation = ((p.headTilt || 0) - (p.torsoLean || 0) * 0.45) * D;

    // Verlet tattered robe ribbons (hanging downward + gently trailing opposite motion, strictly clamped!)
    const localDragX = Math.max(-42, Math.min(42, -velX * 0.14 * flipX));
    const robeOffsets = [-22 * S, 0, 22 * S];
    for (let idx = 0; idx < 3; idx++) {
      const ch = this.robeChains[idx];
      const ax = hipX + robeOffsets[idx];
      const ay = hipY + 12 * S;
      const flutter = Math.sin(time * 4.2 + idx * 1.7) * 10;
      ch.step(ax, ay, 14 + localDragX + flutter, 72, dt, 0.80, time + idx * 0.9, { minY: ay - 4 });
      for (let i = 0; i < ch.count; i++) {
        // Clamp each robe point strictly below anchor so cloth NEVER flips up over head
        if (i > 0 && ch.pts[i].y < ch.pts[i - 1].y + 4) {
          ch.pts[i].y = ch.pts[i - 1].y + 4;
        }
        this.robePts[idx][i].set(ch.pts[i].x, ch.pts[i].y);
      }
    }

    // Verlet glowing tail wisps
    const wispOffsets = [-10 * S, 14 * S];
    for (let idx = 0; idx < 2; idx++) {
      const ch = this.wispChains[idx];
      const ax = hipX + wispOffsets[idx];
      const ay = hipY + 28 * S;
      const wave = Math.sin(time * 5.6 + idx * 2.2) * 16;
      ch.step(ax, ay, 18 + localDragX * 1.2 + wave, 62, dt, 0.78, time + idx * 1.5);
      for (let i = 0; i < ch.count; i++) {
        if (i > 0 && ch.pts[i].y < ch.pts[i - 1].y + 3) {
          ch.pts[i].y = ch.pts[i - 1].y + 3;
        }
        this.wispPts[idx][i].set(ch.pts[i].x, ch.pts[i].y);
      }
    }

    // Far/Back Arm (Claw lunge or Scythe)
    const fShX = shX - 18 * S;
    const fShY = shY + 12 * S;
    const [fElX, fElY, fUaRot] = limbEndLeft(fShX, fShY, p.clawUA ?? 26, 52 * S);
    const [fHdX, fHdY, fFaRot] = limbEndLeft(fElX, fElY, (p.clawUA ?? 26) + (p.clawFA ?? 34), 48 * S);
    this.farUA.mesh.position.set(fShX, fShY);
    this.farUA.mesh.rotation = fUaRot;
    bendLimbMesh(this.farUA, 4 * S);
    this.farFA.mesh.position.set(fElX, fElY);
    this.farFA.mesh.rotation = fFaRot;
    bendLimbMesh(this.farFA, -3 * S);
    this.farHand.position.set(fHdX, fHdY);
    this.farHand.rotation = fFaRot - 0.55 + (p.clawRot || 0) * D;

    if (this.scytheSprite.visible) {
      this.scytheSprite.position.set(fHdX, fHdY);
      this.scytheSprite.rotation = fFaRot - 1.25 + (p.clawRot || 0) * D;
    }

    this.clawTipWorld.x = state.x + (fHdX - 24 * S) * flipX;
    this.clawTipWorld.y = stageGroundY - hoverH + fHdY;
    this.clawBaseWorld.x = state.x + fElX * flipX;
    this.clawBaseWorld.y = stageGroundY - hoverH + fElY;

    // Near/Front Arm (Holds Lantern Chain)
    const nShX = shX + 14 * S;
    const nShY = shY + 14 * S;
    const [nElX, nElY, nUaRot] = limbEndLeft(nShX, nShY, p.lanternUA ?? 34, 54 * S);
    const [nHdX, nHdY, nFaRot] = limbEndLeft(nElX, nElY, (p.lanternUA ?? 34) + (p.lanternFA ?? 24), 48 * S);
    this.nearUA.mesh.position.set(nShX, nShY);
    this.nearUA.mesh.rotation = nUaRot;
    bendLimbMesh(this.nearUA, 4 * S);
    this.nearFA.mesh.position.set(nElX, nElY);
    this.nearFA.mesh.rotation = nFaRot;
    bendLimbMesh(this.nearFA, -3 * S);
    this.nearHand.position.set(nHdX, nHdY);
    this.nearHand.rotation = nFaRot - 0.45;

    // Verlet Lantern Pendulum (swings organically with hand motion + swing impulse!)
    const swingForce = (p.lanternSwing || 0) * 52 + localDragX * 1.4;
    this.lanternChain.step(nHdX, nHdY + 4 * S, swingForce, 115, dt, 0.84, time * 0.7);
    const pts = this.lanternChain.pts;
    // Draw iron chain links
    this.chainGfx.clear();
    for (let i = 0; i < pts.length - 1; i++) {
      this.chainGfx.moveTo(pts[i].x, pts[i].y).lineTo(pts[i + 1].x, pts[i + 1].y)
        .stroke({ color: 0x1b2434, width: 4.2 * S })
        .moveTo(pts[i].x, pts[i].y).lineTo(pts[i + 1].x, pts[i + 1].y)
        .stroke({ color: 0x6c849e, width: 1.6 * S });
    }
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    const pendAngle = Math.atan2(last.x - prev.x, Math.max(2, last.y - prev.y));
    const clampedPend = Math.max(-0.85, Math.min(0.85, pendAngle));
    this.lanternSprite.position.set(last.x, last.y);
    this.lanternSprite.rotation = -clampedPend * 0.85;

    const lPulse = 0.88 + Math.sin(time * 9.5) * 0.12 + (state.lanternBoost || 0) * 0.5;
    this.lanternGlow.position.set(last.x, last.y + 38 * S);
    this.lanternGlow.width = (128 + (state.lanternBoost || 0) * 85) * S * lPulse;
    this.lanternGlow.height = (128 + (state.lanternBoost || 0) * 85) * S * lPulse;
    this.lanternGlow.alpha = Math.min(0.92, 0.52 * lPulse);

    this.lanternWorld.x = state.x + last.x * flipX;
    this.lanternWorld.y = stageGroundY - hoverH + last.y + 34 * S;

    // Subtle cool moonlight + cyan lantern rim on hood & shoulder
    this.rimLight.clear();
    this.rimLight
      .ellipse(shX - 8 * S, shY - 38 * S, 28 * S, 16 * S).fill({ color: 0x8ad6ff, alpha: 0.12 })
      .ellipse(shX - 18 * S, shY + 12 * S, 24 * S, 36 * S).fill({ color: this.variant.lanternGlow, alpha: 0.11 * lPulse });

    applyWhiteFlash(this.flashFilter, this.body, state.flash || 0);
  }

  getDissolveParts(stageGroundY) {
    const x = this.container.x;
    const baseY = stageGroundY + this.body.y;
    const S = this.S;
    return [
      { key: "lantern", tex: this.lanternSprite.texture, x: this.lanternWorld.x, y: this.lanternWorld.y, w: this.lanternSprite.width, h: this.lanternSprite.height, rot: this.lanternSprite.rotation },
      { key: "head", tex: this.headSprite.texture, x: x + this.headSprite.x, y: baseY + this.headSprite.y - 25 * S, w: this.headSprite.width, h: this.headSprite.height, rot: this.headSprite.rotation },
      { key: "mantle", tex: this.mantleSprite.texture, x: x + this.mantleSprite.x, y: baseY + this.mantleSprite.y + 20 * S, w: this.mantleSprite.width, h: this.mantleSprite.height, rot: 0 },
    ];
  }
}

// =========================================================================
// MOSSY CRAG TROLL FAMILY V2 RIG (3 Variants + IK Footsteps + Verlet Vines)
// =========================================================================
