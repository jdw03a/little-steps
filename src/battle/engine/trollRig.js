import { MeshPlane,  Container, Sprite, Graphics, MeshRope, Point, ColorMatrixFilter  } from "pixi.js"; 
import { Skeleton,  solveTwoBoneIK, VerletChain, FootStepper } from "./skeleton.js";
import { D, applyWhiteFlash, getAtlasRects, sliceAtlas, sizeByHeight, makeDeformingLimb, bendLimbMesh, limbEndLeft } from "./meshRig.js";
import SKINS from "./data/skins.json";

export class TrollRig {
  constructor(trollTex, trollAtlas, glowTex, stageScale = 1.3333, initialVariant = "crag", options = {}) {
    this.enhanced = Boolean(options.enhanced);
    this.customBoulderTex = options.boulderTex || null;
    this.baseS = 0.66 * stageScale;
    this.S = this.baseS;
    this.P = getAtlasRects(trollAtlas);
    this.tex = sliceAtlas(trollTex, trollAtlas);
    this.glowTex = glowTex;

    this.skeleton = new Skeleton("troll_family_v2");
    this.skeleton.addBone("root", null, 0);
    this.skeleton.addBone("hips", "root", 0);
    this.skeleton.addBone("spine", "hips", 96 * this.S);
    this.skeleton.addBone("head", "spine", 54 * this.S);

    this.container = new Container();
    this.shadow = new Graphics();
    this.body = new Container();
    this.container.addChild(this.shadow, this.body);
    this.flashFilter = new ColorMatrixFilter();

    // 3 Verlet hanging moss/vine MeshRopes (clamped damping, downward gravity)
    this.vineChains = [
      new VerletChain(6, 13 * this.S),
      new VerletChain(6, 14 * this.S),
      new VerletChain(5, 11 * this.S),
    ];
    this.vinePts = this.vineChains.map(c => Array.from({ length: c.count }, () => new Point(0, 0)));
    this.vineRopes = this.vinePts.map(pts => new MeshRope({ texture: this.tex.vine_rope, points: pts, textureScale: 0 }));

    // Legs (2-bone IK)
    this.farThigh = makeDeformingLimb(this.tex.thigh, 48 * this.S, 54 * this.S, 3);
    this.farShin = makeDeformingLimb(this.tex.shin, 44 * this.S, 52 * this.S, 3);
    this.farFoot = new Sprite(this.tex.foot);
    this.farFoot.anchor.set(0.62, 0.88);

    this.nearThigh = makeDeformingLimb(this.tex.thigh, 50 * this.S, 54 * this.S, 3);
    this.nearShin = makeDeformingLimb(this.tex.shin, 46 * this.S, 52 * this.S, 3);
    this.nearFoot = new Sprite(this.tex.foot);
    this.nearFoot.anchor.set(0.62, 0.88);

    // Massive arms + fists
    this.farUA = makeDeformingLimb(this.tex.upper_arm, 50 * this.S, 62 * this.S, 3);
    this.farFA = makeDeformingLimb(this.tex.forearm, 54 * this.S, 64 * this.S, 3);
    this.farFist = new Sprite(this.tex.fist);
    this.farFist.anchor.set(0.58, 0.48);

    this.nearUA = makeDeformingLimb(this.tex.upper_arm, 54 * this.S, 64 * this.S, 3);
    this.nearFA = makeDeformingLimb(this.tex.forearm, 58 * this.S, 66 * this.S, 3);
    this.nearFist = new Sprite(this.tex.fist);
    this.nearFist.anchor.set(0.58, 0.48);

    // Contrasting golden-sandstone boulder held in hand (with warm rim glow!)
    this.boulderGlow = new Sprite(glowTex);
    this.boulderGlow.anchor.set(0.5);
    this.boulderGlow.tint = 0xffb84d;
    this.boulderGlow.blendMode = "add";
    this.boulderGlow.visible = false;
    this.boulderSprite = new Sprite(this.customBoulderTex || this.tex.boulder);
    this.boulderSprite.anchor.set(0.5);
    this.boulderSprite.visible = false;

    // Mountain variant club & shoulder pauldrons
    this.clubSprite = new Sprite(this.tex.mountain_club);
    this.clubSprite.anchor.set(0.5, 0.88);
    this.clubSprite.visible = false;
    this.farPauldron = new Sprite(this.tex.mountain_pauldron);
    this.farPauldron.anchor.set(0.5, 0.55);
    this.farPauldron.visible = false;
    this.nearPauldron = new Sprite(this.tex.mountain_pauldron);
    this.nearPauldron.anchor.set(0.5, 0.55);
    this.nearPauldron.visible = false;

    // Pelvis, hunched Torso, Head
    this.pelvisSprite = new Sprite(this.tex.pelvis);
    this.pelvisSprite.anchor.set(0.5, 0.32);
    this.torsoSprite = new Sprite(this.tex.torso);
    this.torsoSprite.anchor.set(0.5, 0.16);
    this.headSprite = new Sprite(this.tex.crag_head);
    this.headSprite.anchor.set(0.52, 0.72);

    this.rimLight = new Graphics();
    this.rimLight.blendMode = "add";

    this.body.addChild(
      this.vineRopes[0],
      this.farThigh.mesh, this.farShin.mesh, this.farFoot,
      this.farUA.mesh, this.farFA.mesh, this.farPauldron,
      this.farFist, this.boulderGlow, this.boulderSprite,
      this.pelvisSprite, this.vineRopes[2],
      this.torsoSprite,
      this.headSprite,
      this.nearThigh.mesh, this.nearShin.mesh, this.nearFoot,
      this.nearUA.mesh, this.nearFA.mesh, this.clubSprite, this.nearFist,
      this.nearPauldron, this.vineRopes[1],
      this.rimLight
    );

    this.fistWorld = { x: 0, y: 0 };
    this.weaponTipWorld = { x: 0, y: 0 };
    this.weaponBaseWorld = { x: 0, y: 0 };
    this.stepper = new FootStepper({ facing: -1 });
    this.boulderHandWorld = { x: 0, y: 0 };
    this.lastX = null;

    this.setVariant(initialVariant);
  }

  setVariant(variantId) {
    const v = SKINS.families.troll.variants[variantId] || SKINS.families.troll.variants.crag;
    this.variant = v;
    this.S = this.baseS * v.scale;
    const S = this.S;

    this.vineChains[0].segLen = 13 * S;
    this.vineChains[1].segLen = 14 * S;
    this.vineChains[2].segLen = 11 * S;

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
    rebuildLimb(this.farThigh, 46 * S, 54 * S);
    rebuildLimb(this.farShin, 42 * S, 52 * S);
    rebuildLimb(this.nearThigh, 48 * S, 54 * S);
    rebuildLimb(this.nearShin, 44 * S, 52 * S);
    rebuildLimb(this.farUA, 48 * S, 60 * S);
    rebuildLimb(this.farFA, 52 * S, 64 * S);
    rebuildLimb(this.nearUA, 52 * S, 62 * S);
    rebuildLimb(this.nearFA, 56 * S, 66 * S);

    const ft = sizeByHeight(this.P.foot, 42 * S);
    this.farFoot.width = ft.w; this.farFoot.height = ft.h;
    this.nearFoot.width = ft.w * 1.04; this.nearFoot.height = ft.h * 1.04;

    const fst = sizeByHeight(this.P.fist, 56 * S);
    this.farFist.width = fst.w; this.farFist.height = fst.h;
    this.nearFist.width = fst.w * 1.06; this.nearFist.height = fst.h * 1.06;

    const pel = sizeByHeight(this.P.pelvis, 66 * S);
    this.pelvisSprite.width = pel.w * v.shoulderSpread; this.pelvisSprite.height = pel.h;

    const tor = sizeByHeight(this.P.torso, 118 * S);
    this.torsoSprite.width = tor.w * v.shoulderSpread; this.torsoSprite.height = tor.h;

    this.headSprite.texture = this.tex[v.parts.head];
    const hRect = this.P[v.parts.head];
    const hSz = sizeByHeight(hRect, (v.id === "mountain" ? 96 : v.id === "pebble" ? 76 : 84) * S);
    this.headSprite.width = hSz.w; this.headSprite.height = hSz.h;

    const bld = sizeByHeight(this.P.boulder, 68 * S);
    this.boulderSprite.width = bld.w; this.boulderSprite.height = bld.h;

    if (v.parts.pauldron) {
      this.farPauldron.visible = true;
      this.nearPauldron.visible = true;
      const pSz = sizeByHeight(this.P[v.parts.pauldron], 64 * S);
      this.farPauldron.width = pSz.w; this.farPauldron.height = pSz.h;
      this.nearPauldron.width = pSz.w * 1.06; this.nearPauldron.height = pSz.h * 1.06;
    } else {
      this.farPauldron.visible = false;
      this.nearPauldron.visible = false;
    }

    if (v.parts.club) {
      this.clubSprite.visible = true;
      const cSz = sizeByHeight(this.P[v.parts.club], 128 * S);
      this.clubSprite.width = cSz.w; this.clubSprite.height = cSz.h;
    } else {
      this.clubSprite.visible = false;
    }

    this.stepper.configure({
      frontRest: -30 * S * (v.shoulderSpread || 1),
      backRest: 26 * S * (v.shoulderSpread || 1),
      strideTrigger: 26 * S,
      stepHeight: 20 * S,
      minStepDur: 0.10,
      maxStepDur: 0.17,
      maxReachX: 50 * S,
      settleErr: 10 * S,
      facing: -1
    });
    this.frontFootWorld = { x: 0, y: 0, planted: true };
    this.backFootWorld = { x: 0, y: 0, planted: true };
    this.stepper.reset();
    this.resetCloth();
  }

  resetCloth() {
    for (const c of this.vineChains) c.initialized = false;
    this.lastX = null;
  }

  resetPhysics() {
    this.resetCloth();
    this.stepper.reset();
  }

  update(state, stageGroundY, dt, time) {
    const S = this.S;
    const p = state.pose;
    const sp = this.variant.shoulderSpread;

    this.container.visible = !state.hidden;
    if (state.hidden) return;

    const lift = (state.lift || 0) * S;
    this.container.position.set(state.x, stageGroundY);
    this.body.position.set(0, -lift);

    // Ground shadow
    this.shadow.clear();
    const sScale = Math.max(0.55, 1 - lift / 220);
    if (this.enhanced) {
      this.shadow.ellipse(0, 4, 72 * S * sScale, 12 * S * sScale).fill({ color: 0x04060c, alpha: 0.66 });
      this.shadow.ellipse(0, 3, 46 * S * sScale, 7 * S * sScale).fill({ color: 0x010204, alpha: 0.6 });
    } else {
      this.shadow.ellipse(0, 8, 86 * S * sScale, 18 * S * sScale).fill({ color: 0x070a12, alpha: 0.62 });
    }

    const rawVx = this.lastX === null ? 0 : (state.x - this.lastX) / Math.max(0.016, dt);
    const velX = Math.max(-240, Math.min(240, rawVx));
    this.lastX = state.x;

    // Weighty hunched pelvis & torso
    const hipY = (-96 + (p.crouch || 0)) * S;
    const hipX = 0;
    const leanRad = ((p.torsoLean ?? 14)) * D;
    const shX = hipX - Math.sin(leanRad) * 86 * S;
    const shY = hipY - Math.cos(leanRad) * 86 * S;

    this.pelvisSprite.position.set(hipX, hipY - 10 * S);
    this.pelvisSprite.rotation = -leanRad * 0.25;

    this.torsoSprite.position.set(shX, shY - 8 * S);
    this.torsoSprite.rotation = -leanRad * 0.72;

    this.headSprite.position.set(shX - 24 * S, shY + 6 * S);
    this.headSprite.rotation = ((p.headTilt || 0) - (p.torsoLean || 14) * 0.3) * D;

    // 2-Bone Analytical IK Legs (heavy planted feet on GROUND_Y!)
    const L1 = 52 * S, L2 = 50 * S;
    const solveLeg = (hipOx, footTx, footTy, thighL, shinL, footSp) => {
      const ik = solveTwoBoneIK(hipOx, hipY, L1, L2, footTx, footTy, -1);
      // Mirror X convention for left-facing character
      const dx1 = ik.jointX - hipOx, dy1 = ik.jointY - hipY;
      const dx2 = ik.endX - ik.jointX, dy2 = ik.endY - ik.jointY;
      const a1 = Math.atan2(-dx1, dy1);
      const a2 = Math.atan2(-dx2, dy2);
      thighL.mesh.position.set(hipOx, hipY);
      thighL.mesh.rotation = a1;
      shinL.mesh.position.set(ik.jointX, ik.jointY);
      shinL.mesh.rotation = a2;
      footSp.position.set(ik.endX, ik.endY + 4 * S);
      footSp.rotation = Math.max(-0.25, Math.min(0.25, (footTy < -6 * S ? -0.18 : 0)));
    };

    let farFootX, farFootY, nearFootX, nearFootY;
    let fPlanted = true, bPlanted = true;
    if (this.enhanced) {
      const lungeBias = Math.max(-10, Math.min(14, ((p.torsoLean ?? 14) - 14) * 0.32)) * S;
      const step = this.stepper.update(state.x, lift, dt, -lungeBias, lungeBias * 0.5);
      farFootX = step.front.localX;
      farFootY = -step.front.liftY;
      nearFootX = step.back.localX;
      nearFootY = -step.back.liftY;
      fPlanted = step.front.planted && lift < 6;
      bPlanted = step.back.planted && lift < 6;
    } else {
      farFootX = (-32 + (p.farFootX || 0)) * S;
      farFootY = Math.min(0, -(p.farFootLift || 0) * S);
      nearFootX = (28 + (p.nearFootX || 0)) * S;
      nearFootY = Math.min(0, -(p.nearFootLift || 0) * S);
    }

    solveLeg(-22 * S * sp, farFootX, farFootY, this.farThigh, this.farShin, this.farFoot);
    solveLeg(20 * S * sp, nearFootX, nearFootY, this.nearThigh, this.nearShin, this.nearFoot);
    this.frontFootWorld = { x: state.x + this.farFoot.x, y: stageGroundY - lift + this.farFoot.y, planted: fPlanted };
    this.backFootWorld = { x: state.x + this.nearFoot.x, y: stageGroundY - lift + this.nearFoot.y, planted: bPlanted };

    // Massive Far Arm (holds boulder during boulder throw!)
    const fShX = shX - 36 * S * sp;
    const fShY = shY + 12 * S;
    const [fElX, fElY, fUaRot] = limbEndLeft(fShX, fShY, p.farUA ?? 24, 58 * S);
    const [fHdX, fHdY, fFaRot] = limbEndLeft(fElX, fElY, (p.farUA ?? 24) + (p.farFA ?? 28), 60 * S);
    this.farUA.mesh.position.set(fShX, fShY);
    this.farUA.mesh.rotation = fUaRot;
    this.farFA.mesh.position.set(fElX, fElY);
    this.farFA.mesh.rotation = fFaRot;
    this.farFist.position.set(fHdX, fHdY);
    this.farFist.rotation = fFaRot - 0.3;
    if (this.farPauldron.visible) {
      this.farPauldron.position.set(fShX, fShY - 12 * S);
      this.farPauldron.rotation = -leanRad * 0.4;
    }

    // Boulder in hand (supports ground-pull emergence + heavy overhead heft strain when enhanced!)
    const holding = Boolean(state.holdingBoulder);
    this.boulderSprite.visible = holding;
    this.boulderGlow.visible = holding && !this.enhanced;
    const strainX = this.enhanced && state.boulderStrain ? Math.sin(time * 52) * 3.2 * S * state.boulderStrain : 0;
    const strainY = this.enhanced && state.boulderStrain ? Math.cos(time * 47) * 2.2 * S * state.boulderStrain : 0;
    // When ripping out of the ground, blend boulder from floor crack up into both fists
    const pullFrac = state.boulderPullFrac ?? 1;
    const bx = this.enhanced ? (fHdX - 10 * S + strainX) : (fHdX - 8 * S);
    const groundYLocal = -14 * S;
    const handYLocal = fHdY - 16 * S + strainY;
    const by = this.enhanced ? (groundYLocal + (handYLocal - groundYLocal) * pullFrac) : (fHdY - 12 * S);
    this.boulderHandWorld.x = state.x + bx;
    this.boulderHandWorld.y = stageGroundY - lift + by;
    if (holding) {
      this.boulderSprite.position.set(bx, by);
      if (this.enhanced) {
        const bScale = (state.boulderScale ?? 1.0) * 1.18;
        const bDim = 76 * S * bScale;
        this.boulderSprite.width = bDim;
        this.boulderSprite.height = bDim;
      }
      this.boulderSprite.rotation = this.enhanced ? (state.boulderRot ?? (1 - pullFrac) * -0.5) : time * 1.4;
      this.boulderGlow.position.set(bx, by);
      this.boulderGlow.width = 112 * S;
      this.boulderGlow.height = 112 * S;
      this.boulderGlow.alpha = 0.52 + Math.sin(time * 10) * 0.1;
    }

    // Massive Near Arm (slams ground, swipes, or swings Mountain Club)
    const nShX = shX + 34 * S * sp;
    const nShY = shY + 14 * S;
    const [nElX, nElY, nUaRot] = limbEndLeft(nShX, nShY, p.nearUA ?? 18, 60 * S);
    const [nHdX, nHdY, nFaRot] = limbEndLeft(nElX, nElY, (p.nearUA ?? 18) + (p.nearFA ?? 24), 62 * S);
    this.nearUA.mesh.position.set(nShX, nShY);
    this.nearUA.mesh.rotation = nUaRot;
    this.nearFA.mesh.position.set(nElX, nElY);
    this.nearFA.mesh.rotation = nFaRot;
    this.nearFist.position.set(nHdX, nHdY);
    this.nearFist.rotation = nFaRot - 0.25;
    if (this.nearPauldron.visible) {
      this.nearPauldron.position.set(nShX + 4 * S, nShY - 12 * S);
      this.nearPauldron.rotation = -leanRad * 0.4 + 0.12;
    }
    if (this.clubSprite.visible) {
      this.clubSprite.position.set(nHdX, nHdY);
      this.clubSprite.rotation = nFaRot - 0.95;
    }

    this.fistWorld.x = state.x + nHdX;
    this.fistWorld.y = stageGroundY - lift + nHdY;
    if (this.clubSprite.visible) {
      const cRot = this.clubSprite.rotation;
      const cLen = 108 * S;
      this.weaponTipWorld.x = state.x + nHdX + Math.sin(cRot) * cLen;
      this.weaponTipWorld.y = stageGroundY - lift + nHdY - Math.cos(cRot) * cLen;
      this.weaponBaseWorld.x = state.x + nHdX;
      this.weaponBaseWorld.y = stageGroundY - lift + nHdY;
    } else {
      this.weaponTipWorld.x = state.x + nHdX - Math.sin(nFaRot) * 28 * S;
      this.weaponTipWorld.y = stageGroundY - lift + nHdY + Math.cos(nFaRot) * 28 * S;
      this.weaponBaseWorld.x = state.x + nElX;
      this.weaponBaseWorld.y = stageGroundY - lift + nElY;
    }

    // Verlet hanging moss/vines (strictly clamped downward, zero spinning!)
    const dragX = Math.max(-36, Math.min(36, -velX * 0.12));
    const vineAnchors = [
      { x: fShX + 6 * S, y: fShY + 6 * S },
      { x: nShX + 10 * S, y: nShY + 6 * S },
      { x: hipX + 18 * S, y: hipY + 2 * S },
    ];
    for (let idx = 0; idx < 3; idx++) {
      const ch = this.vineChains[idx];
      const a = vineAnchors[idx];
      ch.step(a.x, a.y, dragX + Math.sin(time * 3.2 + idx * 1.4) * 6, 95, dt, 0.78, time + idx);
      for (let i = 0; i < ch.count; i++) {
        if (i > 0 && ch.pts[i].y < ch.pts[i - 1].y + 4) {
          ch.pts[i].y = ch.pts[i - 1].y + 4;
        }
        this.vinePts[idx][i].set(ch.pts[i].x, ch.pts[i].y);
      }
    }

    // Warm sunset dusk rim light grazing top/left of rocky shoulders & brow
    this.rimLight.clear();
    this.rimLight
      .ellipse(shX - 24 * S, shY - 26 * S, 36 * S, 18 * S).fill({ color: 0xffb35c, alpha: 0.15 })
      .ellipse(shX + 18 * S, shY - 12 * S, 32 * S, 24 * S).fill({ color: 0xff9a3b, alpha: 0.10 });

    applyWhiteFlash(this.flashFilter, this.body, state.flash || 0);
  }

  getCrumbleParts(stageGroundY) {
    const x = this.container.x;
    const baseY = stageGroundY + this.body.y;
    const S = this.S;
    const parts = [
      { key: "head", tex: this.headSprite.texture, x: x + this.headSprite.x, y: baseY + this.headSprite.y - 20 * S, w: this.headSprite.width, h: this.headSprite.height, rot: this.headSprite.rotation },
      { key: "torso", tex: this.torsoSprite.texture, x: x + this.torsoSprite.x, y: baseY + this.torsoSprite.y + 34 * S, w: this.torsoSprite.width * 0.85, h: this.torsoSprite.height * 0.85, rot: 0 },
      { key: "pelvis", tex: this.pelvisSprite.texture, x: x + this.pelvisSprite.x, y: baseY + this.pelvisSprite.y + 20 * S, w: this.pelvisSprite.width * 0.85, h: this.pelvisSprite.height * 0.85, rot: 0 },
      { key: "fist1", tex: this.tex.fist, x: x + this.nearFist.x, y: baseY + this.nearFist.y, w: this.nearFist.width, h: this.nearFist.height, rot: this.nearFist.rotation },
      { key: "fist2", tex: this.tex.fist, x: x + this.farFist.x, y: baseY + this.farFist.y, w: this.farFist.width, h: this.farFist.height, rot: this.farFist.rotation },
    ];
    // Add 8 mossy rock chunks & pebbles for a super satisfying physics rock crumble!
    for (let i = 0; i < 8; i++) {
      const sz = (24 + (i % 4) * 11) * S;
      parts.push({
        key: "chunk_" + i,
        tex: this.tex.rock_chunk,
        x: x + (i - 3.5) * 16 * S,
        y: baseY - (45 + (i % 3) * 42) * S,
        w: sz,
        h: sz * 1.15,
        rot: i * 0.7
      });
    }
    return parts;
  }
}

