import { MeshPlane,  Container, Graphics, MeshRope, Point, ColorMatrixFilter  } from "pixi.js"; 
import { Skeleton, solveTwoBoneIK, VerletChain, FootStepper } from "./skeleton.js";
import { D, applyWhiteFlash, getAtlasRects, sliceAtlas, sizeByHeight, makeSprite, createDeformablePlane, deformTorso, deformLimb, deformCape, limbEndRight } from "./meshRig.js";

export class HeroRig {
  constructor(heroTex, heroAtlas, gearTex = null, gearAtlas = null, stageScale = 1.3333, initialGear = "oak_sword", options = {}) {
    this.enhanced = Boolean(options.enhanced);
    this.S = 0.64 * stageScale;
    this.P = getAtlasRects(heroAtlas);
    this.tex = sliceAtlas(heroTex, heroAtlas);
    this.GP = gearAtlas ? getAtlasRects(gearAtlas) : {};
    this.gtex = (gearTex && gearAtlas) ? sliceAtlas(gearTex, gearAtlas) : {};
    this.gearId = initialGear;

    this.skeleton = new Skeleton("hero_v2");
    this.skeleton.addBone("root", null, 0);
    this.skeleton.addBone("hips", "root", 0);
    this.skeleton.addBone("spine", "hips", 86 * this.S);
    this.skeleton.addBone("head", "spine", 50 * this.S);
    this.skeleton.addBone("cap", "head", 20 * this.S);
    this.skeleton.addBone("swordUA", "spine", 36 * this.S);
    this.skeleton.addBone("swordFA", "swordUA", 36 * this.S);
    this.skeleton.addBone("shieldUA", "spine", 36 * this.S);
    this.skeleton.addBone("shieldFA", "shieldUA", 36 * this.S);

    this.root = new Container();
    this.body = new Container();
    this.root.addChild(this.body);

    // Contact shadow
    this.shadow = new Graphics();
    if (this.enhanced) {
      this.shadow.ellipse(0, 2, 62, 12).fill({ color: 0x05070d, alpha: 0.62 });
      this.shadow.ellipse(0, 2, 40, 7).fill({ color: 0x020306, alpha: 0.62 });
    } else {
      this.shadow.ellipse(0, 0, 74, 17).fill({ color: 0x080b14, alpha: 0.52 });
      this.shadow.ellipse(0, 0, 46, 9).fill({ color: 0x04060b, alpha: 0.34 });
    }
    this.root.addChildAt(this.shadow, 0);

    const S = this.S;
    const P = this.P;

    // Layer 0: Hero short travel cape (deforming MeshPlane)
    const capeSz = sizeByHeight(P.cape, 94 * S);
    this.capePlane = createDeformablePlane(this.tex.cape, 4, 5, capeSz.w, capeSz.h, 0.56, 0.10);
    const starCapeSz = this.GP.star_cloak ? sizeByHeight(this.GP.star_cloak, 128 * S) : { w: capeSz.w * 1.3, h: capeSz.h * 1.3 };
    this.starCloakPlane = this.gtex.star_cloak ? createDeformablePlane(this.gtex.star_cloak, 4, 5, starCapeSz.w, starCapeSz.h, 0.54, 0.10) : null;
    if (this.starCloakPlane) this.starCloakPlane.mesh.visible = false;

    // Layer 1: Far/RIGHT Arm + Oak Sword + Separate Gloved Fist
    this.farArmGroup = new Container();
    const swSz = sizeByHeight(P.sword, 146 * S);
    this.swordSprite = makeSprite(this.tex.sword, swSz.w, swSz.h, 0.50, 0.82);
    const uaSz = sizeByHeight(P.upper_arm, 48 * S);
    const faSz = sizeByHeight(P.forearm, 46 * S);
    const hdSz = sizeByHeight(P.hand, 26 * S);
    this.farUA = createDeformablePlane(this.tex.upper_arm, 3, 4, uaSz.w, uaSz.h, 0.5, 0.16);
    this.farFA = createDeformablePlane(this.tex.forearm, 3, 4, faSz.w, faSz.h, 0.5, 0.14);
    this.farHand = makeSprite(this.tex.hand, hdSz.w, hdSz.h, 0.25, 0.52);
    this.weaponAura = new Graphics();
    this.weaponAura.blendMode = "add";
    this.bowArrowSprite = this.gtex.hunter_arrow ? makeSprite(this.gtex.hunter_arrow, 92 * S, 22 * S, 0.35, 0.5) : null;
    if (this.bowArrowSprite) this.bowArrowSprite.visible = false;
    this.farArmGroup.addChild(this.weaponAura, this.swordSprite, this.farUA.mesh, this.farFA.mesh, this.farHand);
    if (this.bowArrowSprite) this.farArmGroup.addChild(this.bowArrowSprite);

    // Layer 2: Far Leg (thigh + shin + separate boot foot)
    this.farLegGroup = new Container();
    const thSz = sizeByHeight(P.thigh, 56 * S);
    const shSz = sizeByHeight(P.shin, 52 * S);
    const ftSz = sizeByHeight(P.foot, 34 * S);
    this.farThigh = createDeformablePlane(this.tex.thigh, 3, 4, thSz.w, thSz.h, 0.5, 0.16);
    this.farShin = createDeformablePlane(this.tex.shin, 3, 4, shSz.w, shSz.h, 0.5, 0.14);
    this.farFoot = makeSprite(this.tex.foot, ftSz.w, ftSz.h, 0.34, 0.28);
    this.farThigh.mesh.tint = 0xd2d8eb;
    this.farShin.mesh.tint = 0xd2d8eb;
    this.farFoot.tint = 0xd2d8eb;
    this.farLegGroup.addChild(this.farThigh.mesh, this.farShin.mesh, this.farFoot);

    // Layer 3: Flowing Verlet Scarf Tail (MeshRope pinned cleanly at neck)
    this.scarfScale = 0.16 * S;
    this.scarfChain = new VerletChain(6, 14 * S);
    this.scarfPoints = Array.from({ length: 6 }, (_, i) => new Point(-i * 14 * S / this.scarfScale, 0));
    this.scarfRope = new MeshRope({ texture: this.tex.scarf_tail, points: this.scarfPoints, textureScale: 0 });
    this.scarfHolder = new Container();
    this.scarfHolder.scale.set(this.scarfScale);
    this.scarfHolder.addChild(this.scarfRope);

    // Layer 4: Near Leg (thigh + shin + separate boot foot)
    this.nearLegGroup = new Container();
    this.nearThigh = createDeformablePlane(this.tex.thigh, 3, 4, thSz.w, thSz.h, 0.5, 0.16);
    this.nearShin = createDeformablePlane(this.tex.shin, 3, 4, shSz.w, shSz.h, 0.5, 0.14);
    this.nearFoot = makeSprite(this.tex.foot, ftSz.w, ftSz.h, 0.34, 0.28);
    this.nearLegGroup.addChild(this.nearThigh.mesh, this.nearShin.mesh, this.nearFoot);

    // Layer 5: Pelvis tunic skirt (clean hip bridge)
    const pelSz = sizeByHeight(P.pelvis, 44 * S);
    this.pelvisSprite = makeSprite(this.tex.pelvis, pelSz.w, pelSz.h, 0.50, 0.32);

    // Layer 6: Deforming Torso MeshPlane (4x5)
    const torSz = sizeByHeight(P.torso, 82 * S);
    this.torsoPlane = createDeformablePlane(this.tex.torso, 4, 5, torSz.w, torSz.h, 0.50, 0.88);

    // Layer 7: Belt over waist seam
    const beltSz = sizeByHeight(P.belt, 30 * S);
    this.beltSprite = makeSprite(this.tex.belt, beltSz.w, beltSz.h, 0.50, 0.50);

    // Layer 8: Head Face + Separate Bouncing Cap
    const headSz = sizeByHeight(P.head_face, 94 * S);
    const capSz = sizeByHeight(P.cap, 62 * S);
    this.headGroup = new Container();
    this.headSprite = makeSprite(this.tex.head_face, headSz.w, headSz.h, 0.48, 0.86);
    this.capSprite = makeSprite(this.tex.cap, capSz.w, capSz.h, 0.52, 0.72);
    this.headGroup.addChild(this.headSprite, this.capSprite);

    // Layer 9: Scarf Collar
    const colSz = sizeByHeight(P.scarf_collar, 34 * S);
    this.collarSprite = makeSprite(this.tex.scarf_collar, colSz.w, colSz.h, 0.50, 0.45);

    // Layer 10: Near/LEFT Arm + Buckler Shield + Additive Shield Aura
    this.nearArmGroup = new Container();
    this.nearUA = createDeformablePlane(this.tex.upper_arm, 3, 4, uaSz.w * 1.04, uaSz.h, 0.5, 0.16);
    this.nearFA = createDeformablePlane(this.tex.forearm, 3, 4, faSz.w, faSz.h, 0.5, 0.14);
    this.nearHand = makeSprite(this.tex.hand, hdSz.w * 0.92, hdSz.h * 0.92, 0.25, 0.52);
    this.shieldAura = new Graphics();
    this.shieldAura.blendMode = "add";
    const shdSz = sizeByHeight(P.shield, 94 * S);
    this.shieldSprite = makeSprite(this.tex.shield, shdSz.w, shdSz.h, 0.50, 0.50);
    this.nearArmGroup.addChild(this.nearUA.mesh, this.nearFA.mesh, this.nearHand, this.shieldAura, this.shieldSprite);

    // Subtle Tactile 2D Vector Rim Light (moonlight top edge + warm lantern side glow)
    this.rimLight = new Graphics();
    this.rimLight.blendMode = "add";

    // Turnaround back-view layer (tactile 2D vector back-of-cape, back-of-cap, scarf wrap & 360 spin slash ring — NO scaleX flip!)
    this.turnBackGroup = new Container();
    this.turnBackGroup.visible = false;
    this.turnBackGfx = new Graphics();
    this.turnBackGroup.addChild(this.turnBackGfx);
    this.spinSlashRing = new Graphics();
    this.spinSlashRing.blendMode = "add";
    this.spinSlashRing.visible = false;

    if (this.starCloakPlane) this.body.addChild(this.starCloakPlane.mesh);
    this.body.addChild(
      this.capePlane.mesh,
      this.farArmGroup,
      this.farLegGroup,
      this.scarfHolder,
      this.nearLegGroup,
      this.pelvisSprite,
      this.torsoPlane.mesh,
      this.beltSprite,
      this.headGroup,
      this.collarSprite,
      this.nearArmGroup,
      this.turnBackGroup,
      this.spinSlashRing,
      this.rimLight
    );

    this.flashFilter = new ColorMatrixFilter();
    this.prevX = null;
    this.prevLift = 0;
    this.smoothPelvisX = 0;
    this.smoothPelvisBob = 0;
    this.capeAngle = 0;
    this.capeVel = 0;
    this.pelvisToTorsoGapPx = 0;
    this.capeAngleDeg = 0;
    this.scarfMaxAngleDeg = 0;
    this.stepper = new FootStepper({
      frontRest: 20 * S,
      backRest: -19 * S,
      strideTrigger: 54 * S,
      stepHeight: 21 * S,
      minStepDur: 0.23,
      maxStepDur: 0.38,
      maxReachX: 64 * S,
      settleErr: 14 * S,
      facing: 1
    });
    this.swordTipWorld = { x: 0, y: 0 };
    this.swordBaseWorld = { x: 0, y: 0 };
    this.shieldWorld = { x: 0, y: 0 };
    this.setGear(initialGear);
  }

  setGear(gearId) {
    this.gearId = gearId || "oak_sword";
    const S = this.S;
    // Reset visibility
    this.shieldSprite.visible = (this.gearId === "oak_sword" || this.gearId === "flame_blade");
    const useStarCloak = (this.gearId === "crystal_staff" && !!this.starCloakPlane);
    this.capePlane.mesh.visible = !useStarCloak;
    if (this.starCloakPlane) this.starCloakPlane.mesh.visible = useStarCloak;
    if (this.bowArrowSprite) this.bowArrowSprite.visible = false;

    if (this.gearId === "hunter_bow" && this.gtex.hunter_bow) {
      const sz = sizeByHeight(this.GP.hunter_bow, 136 * S);
      this.swordSprite.texture = this.gtex.hunter_bow;
      this.swordSprite.width = sz.w; this.swordSprite.height = sz.h;
      this.swordSprite.anchor.set(0.85, 0.50);
    } else if (this.gearId === "crystal_staff" && this.gtex.crystal_staff) {
      const sz = sizeByHeight(this.GP.crystal_staff, 166 * S);
      this.swordSprite.texture = this.gtex.crystal_staff;
      this.swordSprite.width = sz.w; this.swordSprite.height = sz.h;
      this.swordSprite.anchor.set(0.50, 0.72);
    } else if (this.gearId === "flame_blade" && this.gtex.flame_blade) {
      const sz = sizeByHeight(this.GP.flame_blade, 162 * S);
      this.swordSprite.texture = this.gtex.flame_blade;
      this.swordSprite.width = sz.w; this.swordSprite.height = sz.h;
      this.swordSprite.anchor.set(0.50, 0.82);
    } else {
      const sz = sizeByHeight(this.P.sword, 146 * S);
      this.swordSprite.texture = this.tex.sword;
      this.swordSprite.width = sz.w; this.swordSprite.height = sz.h;
      this.swordSprite.anchor.set(0.50, 0.82);
    }
  }

  resetPhysics() {
    this.scarfChain.initialized = false;
    this.prevX = null;
    this.prevLift = 0;
    this.smoothPelvisX = 0;
    this.smoothPelvisBob = 0;
    this.capeAngle = 0;
    this.capeVel = 0;
    this.pelvisToTorsoGapPx = 0;
    this.capeAngleDeg = 0;
    this.scarfMaxAngleDeg = 0;
    this.stepper.reset();
  }

  update(heroState, stageGroundY, time, dt) {
    const S = this.S;
    const p = heroState.pose;
    const lift = heroState.lift || 0;
    const vx = this.prevX === null ? 0 : (heroState.x - this.prevX) / Math.max(0.008, dt);
    const vy = (lift - this.prevLift) / Math.max(0.008, dt);
    this.prevX = heroState.x;
    this.prevLift = lift;

    this.root.position.set(heroState.x, stageGroundY);
    this.body.position.set(0, -lift);
    const spinX = 1; // Strictly locked: no scaleX cutout flips!
    const squashX = heroState.squashX ?? 1;
    const stretchY = heroState.stretchY ?? 1;
    this.body.scale.set(1, 1);

    const shadowScale = Math.max(0.55, 1 - lift / 280);
    this.shadow.scale.set(shadowScale, shadowScale * 0.9);
    this.shadow.alpha = (this.enhanced ? 0.8 : 0.54) * shadowScale;

    const enh = this.enhanced;
    const safeDt = Math.max(0.001, Math.min(0.04, dt));
    const breathPhase = time * 3.3;
    const breath = enh ? Math.sin(breathPhase) * 1.6 * S : 0;
    const breathNorm = enh ? Math.sin(breathPhase) * 0.5 : 0;

    // 0. Stepper FIRST so pelvis, torso, and legs move as one connected body!
    const L1 = 44 * S;
    const L2 = 42 * S;
    const legLen = L1 + L2;
    const footSoleOffset = 18 * S;
    const slideMode = enh ? (heroState.slideMode || null) : null;
    const groundedPose = (p.crouch || 0) < 50 || Boolean(slideMode);
    const lungeBias = Math.max(-10, Math.min(14, ((p.torsoLean || 6) - 6) * 0.35)) * S;
    const step = enh ? this.stepper.update(heroState.x, lift, safeDt, lungeBias, -lungeBias * 0.5, slideMode) : null;

    // Compute pelvis from the feet: tall standing posture (10-25 deg rest/guard, 25-40 deg mid-stride, deep only on deliberate beats)
    const rawCrouch = p.crouch || 0;
    const effCrouch = enh ? (rawCrouch <= 16 ? rawCrouch * 0.35 : 5.6 + (rawCrouch - 16) * 1.15) : rawCrouch;
    const baseHipY = enh ? -111.0 : -96;
    let hipX = enh ? (p.hipShiftX || 0) * S : 0;
    let hipY = (baseHipY + effCrouch) * S + breath * 0.35;
    let gaitTwist = 0;
    let gaitLeanDeg = 0;
    if (enh && step && lift < 6 && groundedPose) {
      const fX = step.front.localX;
      const bX = step.back.localX;
      const footMidX = (fX + bX) * 0.5;
      const footSpread = Math.abs(fX - bX);
      let supportShift = 0;
      if (step.front.stepping && !step.back.stepping) supportShift = bX * 0.16;
      else if (step.back.stepping && !step.front.stepping) supportShift = fX * 0.16;
      const targetPelvisX = Math.max(-14 * S, Math.min(16 * S, footMidX * 0.42 + supportShift + (p.hipShiftX || 0) * S));
      const pAlpha = Math.min(1, safeDt * 16);
      this.smoothPelvisX += (targetPelvisX - this.smoothPelvisX) * pAlpha;
      hipX = this.smoothPelvisX;

      const halfSpread = Math.min(footSpread * 0.5, legLen * 0.62);
      const geomDrop = (1 - Math.sqrt(Math.max(0.55, 1 - Math.pow(halfSpread / (legLen * 0.96), 2)))) * legLen * 0.32;
      const swingU = step.front.stepping ? step.front.u : (step.back.stepping ? step.back.u : 0);
      const midStrideRise = (!slideMode && swingU > 0) ? Math.sin(swingU * Math.PI) * 3.8 * S : 0;
      const targetBob = geomDrop - midStrideRise;
      this.smoothPelvisBob += (targetBob - this.smoothPelvisBob) * Math.min(1, safeDt * 18);
      hipY = (baseHipY + effCrouch) * S + this.smoothPelvisBob + breath * 0.35;

      // Guarantee hip sockets never pull out of IK reach of either planted foot (zero leg detachment)
      const maxSockDist = legLen * 0.992;
      const hipSockets = [
        { fx: fX, fy: -footSoleOffset - step.front.liftY, hx: hipX + 9 * S },
        { fx: bX, fy: -footSoleOffset - step.back.liftY, hx: hipX - 9 * S }
      ];
      for (const hs of hipSockets) {
        const dxS = hs.fx - hs.hx;
        const dyS = hs.fy - (hipY + 6 * S);
        const dS = Math.hypot(dxS, dyS);
        if (dS > maxSockDist && Math.abs(dxS) < maxSockDist) {
          const neededDy = Math.sqrt(Math.max(1, maxSockDist * maxSockDist - dxS * dxS));
          const minHipY = hs.fy - neededDy - 6 * S;
          if (hipY < minHipY) hipY = minHipY;
        }
      }

      if (!slideMode) {
        gaitTwist = Math.max(-5.5 * S, Math.min(5.5 * S, (fX - bX) * 0.08));
        gaitLeanDeg = Math.max(-4.5, Math.min(4.5, vx * 0.012));
      }
    } else {
      this.smoothPelvisX *= 0.85;
      this.smoothPelvisBob *= 0.85;
    }

    const leanRad = ((p.torsoLean || 0) + gaitLeanDeg) * D;
    const shTwist = (enh ? (p.shoulderTwist || 0) * S : 0) + gaitTwist;
    const shX = hipX + Math.sin(leanRad) * 74 * S + shTwist * 0.35;
    const shY = hipY - Math.cos(leanRad) * 74 * S + breath;
    const neckX = hipX + Math.sin(leanRad) * 86 * S;
    const neckY = hipY - Math.cos(leanRad) * 86 * S + breath;

    // 1. Deforming Cape behind shoulders
    if (enh) {
      // Strongly damped secondary flow, clamped +/-28 deg.
      const capeTarget = Math.max(-0.46, Math.min(0.46, leanRad * 0.32 + Math.max(-0.30, Math.min(0.30, -vx * 0.0010))));
      const capeAccel = (capeTarget - this.capeAngle) * 44 - this.capeVel * 13.5;
      this.capeVel += capeAccel * safeDt;
      this.capeAngle = Math.max(-0.49, Math.min(0.49, this.capeAngle + this.capeVel * safeDt));
      this.capeAngleDeg = Number((this.capeAngle * 180 / Math.PI).toFixed(2));

      this.capePlane.mesh.position.set(shX - 10 * S, shY + 2 * S);
      this.capePlane.mesh.rotation = this.capeAngle;
      const capeSwayX = Math.max(-10, Math.min(10, -vx * 0.024 - 1.5)) * S;
      const capeWaveAmp = (2.0 + Math.min(2.4, p.scarfWave || 0.7) * 1.1) * S;
      deformCape(this.capePlane, capeSwayX, time * 4.4, capeWaveAmp, 0.16, -1);
      if (this.starCloakPlane && this.starCloakPlane.mesh.visible) {
        this.starCloakPlane.mesh.position.set(shX - 11 * S, shY + 2 * S);
        this.starCloakPlane.mesh.rotation = this.capeAngle;
        deformCape(this.starCloakPlane, capeSwayX * 1.1, time * 4.4, capeWaveAmp * 1.1, 0.18, -1);
      }
    } else {
      this.capePlane.mesh.position.set(shX - 10 * S, shY + 2 * S);
      this.capePlane.mesh.rotation = leanRad * 0.55;
      const capeWind = Math.max(-2.0, Math.min(2.0, -vx / 280)) - 0.3;
      deformCape(this.capePlane, time, capeWind, p.scarfWave || 0.8, leanRad, -1);
      if (this.starCloakPlane && this.starCloakPlane.mesh.visible) {
        this.starCloakPlane.mesh.position.set(shX - 11 * S, shY + 2 * S);
        this.starCloakPlane.mesh.rotation = leanRad * 0.55;
        deformCape(this.starCloakPlane, time, capeWind * 1.15, (p.scarfWave || 0.8) * 1.12, leanRad, -1);
      }
    }

    // 2. Pelvis + Deforming Torso + Belt
    if (enh) {
      this.pelvisSprite.position.set(hipX, hipY - 2 * S);
      this.pelvisSprite.rotation = leanRad * 0.35;
      this.torsoPlane.mesh.position.set(hipX, hipY + 2 * S);
      this.torsoPlane.mesh.rotation = leanRad * 0.55;
      deformTorso(this.torsoPlane, leanRad * 0.65, breathNorm, squashX, stretchY);
      this.beltSprite.position.set(hipX + Math.sin(leanRad) * 3 * S, hipY - 2 * S);
      this.beltSprite.rotation = leanRad * 0.45;
    } else {
      this.pelvisSprite.position.set(hipX, hipY - 4 * S);
      this.pelvisSprite.rotation = leanRad * 0.35;
      this.torsoPlane.mesh.position.set(hipX, hipY + 4 * S);
      this.torsoPlane.mesh.rotation = leanRad * 0.55;
      deformTorso(this.torsoPlane, leanRad * 0.65, squashX, stretchY);
      this.beltSprite.position.set(hipX + Math.sin(leanRad) * 6 * S, hipY - 6 * S);
      this.beltSprite.rotation = leanRad * 0.45;
    }
    // Pelvis waist anchor (hipX, hipY) vs Torso base anchor (torso.x, torso.y - 2*S)
    this.pelvisToTorsoGapPx = Number(Math.hypot(this.torsoPlane.mesh.x - hipX, (this.torsoPlane.mesh.y - 2 * S) - hipY).toFixed(3));

    // 3. Head + Bouncing Cap + Scarf Collar
    const headRot = (p.torsoLean * 0.32 + p.headTilt) * D;
    this.headGroup.position.set(neckX + 4 * S, neckY + 8 * S);
    this.headGroup.rotation = headRot;
    const capLagY = Math.max(-5, Math.min(5, vy * 0.008)) * S;
    this.capSprite.position.set(-4 * S, -50 * S + capLagY);
    this.capSprite.rotation = -0.05 + Math.max(-0.08, Math.min(0.08, -vx * 0.00018));

    this.collarSprite.position.set(neckX + 1 * S, neckY + 21 * S);
    this.collarSprite.rotation = leanRad * 0.48;

    // 4. Verlet Scarf Tail
    const scarfAnchorX = neckX - 12 * S;
    const scarfAnchorY = neckY + 18 * S;
    if (enh) {
      // Strictly clamped +/-27.5 deg around rest trailing angle.
      const wave = Math.min(2.2, p.scarfWave || 0.5);
      const clampedVx = Math.max(-180, Math.min(240, vx));
      const windX = (-68 - clampedVx * 0.16 - wave * 16) * S;
      const windY = (36 + Math.sin(time * 4.8) * 10 * (0.35 + wave * 0.20)) * S;
      this.scarfChain.step(
        scarfAnchorX,
        scarfAnchorY,
        windX,
        windY,
        Math.min(0.033, safeDt),
        0.74,
        time,
        { trailBehind: true, minY: scarfAnchorY - 2 * S, maxAngleRad: 0.48, restDirX: -0.91, restDirY: 0.41 }
      );
      this.scarfMaxAngleDeg = Number(this.scarfChain.lastMaxAngleDeg.toFixed(2));
    } else {
      const wave = p.scarfWave || 0.5;
      const clampedVx = Math.max(-200, Math.min(280, vx));
      const windX = (-72 - clampedVx * 0.20 - wave * 24) * S;
      const windY = (62 + Math.sin(time * 5.2) * 14 * (0.35 + wave * 0.25)) * S;
      this.scarfChain.step(
        scarfAnchorX,
        scarfAnchorY,
        windX,
        windY,
        Math.min(0.033, dt),
        0.80,
        time,
        { trailBehind: true, minY: scarfAnchorY - 4 * S }
      );
    }
    this.scarfHolder.position.set(scarfAnchorX, scarfAnchorY);
    const invS = 1 / this.scarfScale;
    for (let i = 0; i < this.scarfPoints.length; i++) {
      this.scarfPoints[i].set(
        (this.scarfChain.pts[i].x - scarfAnchorX) * invS,
        (this.scarfChain.pts[i].y - scarfAnchorY) * invS
      );
    }

    // 5. Legs: Connected 2-Bone IK with consistent forward knee bend (bendDir = +1)
    const updateLeg = (thighPlane, shinPlane, footSprite, thighDeg, shinDeg, hipOffX, footStep, isGroundedPose) => {
      const hx = hipX + hipOffX * S;
      const hy = hipY + 6 * S;
      let tDeg = thighDeg;
      let sDeg = shinDeg;
      let kx, ky, tRot, ax, ay, sRot;

      if (enh && footStep && lift < 6 && isGroundedPose) {
        const targetX = footStep.localX;
        const targetY = -footSoleOffset - footStep.liftY;
        const ik = solveTwoBoneIK(hx, hy, L1, L2, targetX, targetY, 1);
        tDeg = ik.upperDeg;
        sDeg = ik.lowerBendDeg;
        [kx, ky, tRot] = limbEndRight(hx, hy, tDeg, L1);
        [ax, ay, sRot] = limbEndRight(kx, ky, tDeg - sDeg, L2);
      } else {
        [kx, ky, tRot] = limbEndRight(hx, hy, tDeg, L1);
        [ax, ay, sRot] = limbEndRight(kx, ky, tDeg - sDeg, L2);
        if (!enh && lift < 4 && isGroundedPose && Math.abs(ay - (-footSoleOffset)) > 1.5) {
          const ik = solveTwoBoneIK(hx, hy, L1, L2, ax, -footSoleOffset, 1);
          tDeg = ik.upperDeg;
          sDeg = ik.lowerBendDeg;
          [kx, ky, tRot] = limbEndRight(hx, hy, tDeg, L1);
          [ax, ay, sRot] = limbEndRight(kx, ky, tDeg - sDeg, L2);
        }
      }

      thighPlane.mesh.position.set(hx, hy);
      thighPlane.mesh.rotation = tRot;
      deformLimb(thighPlane, Math.sin(sDeg * D) * 2.5 * S, 1);

      shinPlane.mesh.position.set(kx, ky);
      shinPlane.mesh.rotation = sRot;
      deformLimb(shinPlane, -Math.sin(sDeg * D) * 1.5 * S, 1);

      footSprite.position.set(ax, ay);
      if (enh && footStep && lift < 6 && isGroundedPose) {
        if (slideMode === "lunge_slide") {
          footSprite.rotation = hipOffX > 0 ? -0.28 : 0.26;
        } else {
          footSprite.rotation = footStep.stepping ? Math.sin(footStep.u * Math.PI) * 0.16 * footStep.dir : 0;
        }
      } else {
        footSprite.rotation = lift < 4 && isGroundedPose ? 0 : sRot * 0.45;
      }
      const midX = hx + (ax - hx) * ((ky - hy) / Math.max(0.001, ay - hy));
      return {
        ax, ay, sDeg,
        kneeForward: kx > midX,
        planted: Boolean(footStep && footStep.planted && lift < 6 && isGroundedPose),
        sliding: Boolean(footStep && footStep.sliding && lift < 6 && isGroundedPose)
      };
    };

    const fLeg = updateLeg(this.farThigh, this.farShin, this.farFoot, p.thighF, p.shinF, 9, step ? step.front : null, groundedPose);
    const nLeg = updateLeg(this.nearThigh, this.nearShin, this.nearFoot, p.thighN, p.shinN, -9, step ? step.back : null, groundedPose);
    this.frontFootWorld = { x: heroState.x + fLeg.ax, y: stageGroundY - lift + fLeg.ay, planted: fLeg.planted, sliding: fLeg.sliding };
    this.backFootWorld = { x: heroState.x + nLeg.ax, y: stageGroundY - lift + nLeg.ay, planted: nLeg.planted, sliding: nLeg.sliding };
    this.kneeDebug = {
      frontForward: fLeg.kneeForward,
      backForward: nLeg.kneeForward,
      frontBendDeg: Number(fLeg.sDeg.toFixed(1)),
      backBendDeg: Number(nLeg.sDeg.toFixed(1))
    };
    this.activeSlideMode = slideMode;

    // 6. Far/RIGHT Arm + Gloved Hand + Oak Sword
    const fShX = shX + 12 * S + shTwist * 0.6;
    const fShY = shY + 6 * S;
    const idleArmSway = enh ? Math.sin(time * 3.3 + 0.9) * 2.0 : 0;
    const heroWobble = enh && p.weaponWobble ? Math.sin(time * 38) * 14 * p.weaponWobble : 0;
    const [fElX, fElY, fUaRot] = limbEndRight(fShX, fShY, p.swordUA + idleArmSway, 36 * S);
    const [fHdX, fHdY, fFaRot] = limbEndRight(fElX, fElY, p.swordUA + p.swordFA + idleArmSway * 0.5 + heroWobble * 0.5, 36 * S);
    this.farUA.mesh.position.set(fShX, fShY);
    this.farUA.mesh.rotation = fUaRot;
    deformLimb(this.farUA, 1.5 * S, 1);

    this.farFA.mesh.position.set(fElX, fElY);
    this.farFA.mesh.rotation = fFaRot;
    deformLimb(this.farFA, -1.2 * S, 1);

    this.farHand.position.set(fHdX, fHdY);
    this.farHand.rotation = fFaRot + Math.PI * 0.5;

    const swordAngleRad = (p.swordUA + p.swordFA + p.weapon) * D;
    let swordRot = Math.PI - swordAngleRad;
    if (this.gearId === "hunter_bow") {
      // Align bow leather grip (anchor 0.85, 0.50) directly inside the closed fist center
      const handRot = fFaRot + Math.PI * 0.5;
      const gripX = fHdX + Math.cos(handRot) * 10 * S;
      const gripY = fHdY + Math.sin(handRot) * 10 * S;
      swordRot = (heroState.bowDraw || 0) * -0.14 + 0.08;
      this.swordSprite.position.set(gripX, gripY);
      this.swordSprite.rotation = swordRot;
      if (this.bowArrowSprite) {
        const draw = heroState.bowDraw || 0;
        this.bowArrowSprite.visible = draw > 0.05;
        this.bowArrowSprite.position.set(gripX + (4 - draw * 16) * S, gripY);
        this.bowArrowSprite.rotation = swordRot;
      }
    } else if (this.gearId === "crystal_staff") {
      // Hold crafted staff upright / angled forward on cast
      const cast = heroState.staffCast || 0;
      swordRot = 0.22 + cast * 0.65;
      this.swordSprite.position.set(fHdX + 6 * S, fHdY + 4 * S);
      this.swordSprite.rotation = swordRot;
    } else {
      this.swordSprite.position.set(fHdX + Math.sin(swordAngleRad) * 6 * S, fHdY + Math.cos(swordAngleRad) * 6 * S);
      this.swordSprite.rotation = swordRot;
    }

    // Live gear-specific additive aura (crystal orb glow / flame blade fire)
    this.weaponAura.clear();
    if (this.gearId === "crystal_staff") {
      const orbX = this.swordSprite.x + Math.sin(swordRot) * 96 * S;
      const orbY = this.swordSprite.y - Math.cos(swordRot) * 96 * S;
      const pulse = 1 + Math.sin(time * 9) * 0.14 + (heroState.staffCast || 0) * 0.55;
      this.weaponAura.circle(orbX, orbY, 28 * S * pulse).fill({ color: 0x38e8ff, alpha: 0.34 })
        .circle(orbX, orbY, 15 * S * pulse).fill({ color: 0xffffff, alpha: 0.45 });
    } else if (this.gearId === "flame_blade") {
      const tipX = this.swordSprite.x + Math.sin(swordRot) * 98 * S;
      const tipY = this.swordSprite.y - Math.cos(swordRot) * 98 * S;
      const midX = this.swordSprite.x + Math.sin(swordRot) * 58 * S;
      const midY = this.swordSprite.y - Math.cos(swordRot) * 58 * S;
      const flk = 0.85 + Math.sin(time * 18) * 0.18;
      this.weaponAura.circle(midX, midY, 24 * S * flk).fill({ color: 0xe25b12, alpha: 0.28 })
        .circle(tipX, tipY, 20 * S * flk).fill({ color: 0xf5b82e, alpha: 0.34 });
    }

    const tipLen = 112 * S;
    const localTipX = this.swordSprite.x + Math.sin(swordRot) * tipLen;
    const localTipY = this.swordSprite.y - Math.cos(swordRot) * tipLen;
    this.swordTipWorld.x = heroState.x + localTipX * spinX;
    this.swordTipWorld.y = stageGroundY - lift + localTipY;
    this.swordBaseWorld.x = heroState.x + this.swordSprite.x * spinX;
    this.swordBaseWorld.y = stageGroundY - lift + this.swordSprite.y;

    // 7. Near/LEFT Arm + Gloved Hand + Buckler Shield
    const nShX = shX - 10 * S;
    const nShY = shY + 8 * S;
    const [nElX, nElY, nUaRot] = limbEndRight(nShX, nShY, p.shieldUA, 36 * S);
    const [nHdX, nHdY, nFaRot] = limbEndRight(nElX, nElY, p.shieldUA + p.shieldFA, 36 * S);
    this.nearUA.mesh.position.set(nShX, nShY);
    this.nearUA.mesh.rotation = nUaRot;
    this.nearFA.mesh.position.set(nElX, nElY);
    this.nearFA.mesh.rotation = nFaRot;
    this.nearHand.position.set(nHdX, nHdY);
    this.nearHand.rotation = nFaRot + Math.PI * 0.5;

    const shdX = nHdX + p.shieldX * S;
    const shdY = nHdY + p.shieldY * S;
    this.shieldSprite.position.set(shdX, shdY);
    this.shieldSprite.rotation = nFaRot * 0.25;
    const shdSz = sizeByHeight(this.P.shield, 94 * S * p.shieldScale);
    this.shieldSprite.width = shdSz.w;
    this.shieldSprite.height = shdSz.h;

    this.shieldWorld.x = heroState.x + shdX * spinX;
    this.shieldWorld.y = stageGroundY - lift + shdY;
    this.shieldWorld.radius = (this.shieldSprite.width || 66) * 0.5;

    this.shieldAura.clear();
    if (heroState.shieldGlow > 0.04 && this.shieldSprite.visible) {
      const g = heroState.shieldGlow;
      const pulse = 1 + Math.sin(time * 24) * 0.08;
      const r = 58 * S * p.shieldScale * pulse;
      this.shieldAura
        .circle(shdX, shdY, r * 1.25).fill({ color: 0xffe066, alpha: g * 0.26 })
        .circle(shdX, shdY, r).stroke({ color: 0x7cebff, width: 5, alpha: g * 0.85 })
        .circle(shdX, shdY, r * 0.72).stroke({ color: 0xffffff, width: 2.5, alpha: g * 0.7 });
    }

    // Dynamic subtle moonlight + warm lantern soft rim highlights (layered soft glows, zero hard halo lines)
    this.rimLight.clear();
    const lanternFlicker = 0.85 + Math.sin(time * 11.3) * 0.10 + Math.cos(time * 17.1) * 0.05;
    const leftProx = Math.max(0.25, 1 - Math.abs(heroState.x - 240) / 560);
    // Soft cool moonlight sheen grazing top of cap & front shoulder
    this.rimLight
      .ellipse(neckX + 2 * S, neckY - 46 * S, 34 * S, 16 * S)
      .fill({ color: 0x9bd2ff, alpha: 0.12 })
      .ellipse(shX + 12 * S, shY + 12 * S, 26 * S, 32 * S)
      .fill({ color: 0x9bd2ff, alpha: 0.08 });
    // Soft warm amber lantern bounce on back/left silhouette
    this.rimLight
      .ellipse(shX - 20 * S, shY + 24 * S, 24 * S, 42 * S)
      .fill({ color: 0xffb347, alpha: 0.13 * leftProx * lanternFlicker });

    // Weapon hidden while lodged in opponent's ribcage
    const hideWeapon = Boolean(heroState.weaponHidden);
    this.swordSprite.visible = !hideWeapon;
    if (hideWeapon) this.weaponAura.clear();

    // Real turnaround Spinning Slash (NO scaleX/flipX!): swap in back-view cape/cap/scarf + 360 slash ring
    const spinP = typeof heroState.spinPhase === "number" ? heroState.spinPhase : -1;
    if (spinP >= 0 && spinP <= 1) {
      const inBack = spinP >= 0.24 && spinP <= 0.74;
      const pureBack = spinP >= 0.30 && spinP <= 0.68;
      this.headGroup.visible = !pureBack;
      this.torsoPlane.mesh.visible = !pureBack;
      this.beltSprite.visible = !pureBack;
      this.collarSprite.visible = !pureBack;
      this.nearArmGroup.visible = !pureBack;
      this.farArmGroup.visible = !pureBack;
      this.capePlane.mesh.visible = !pureBack;
      this.scarfHolder.visible = !pureBack;

      this.turnBackGroup.visible = inBack;
      this.turnBackGfx.clear();
      if (inBack) {
        const u = (spinP - 0.24) / 0.50; // 0..1 across back turn
        const sway = Math.sin(u * Math.PI) * 10 * S;
        const turnDir = (u - 0.5) * 2; // -1 (3/4 back-right) -> 0 (full back) -> +1 (3/4 back-left)
        const bx = hipX;
        const by = hipY;
        const g = this.turnBackGfx;
        const sx = shX;
        const sy = shY;
        const nx = neckX;
        const ny = neckY;

        // 1. Back of wooden buckler peeking at turning side during 3/4 entry/exit
        const shEdgeX = sx - turnDir * 30 * S;
        const shEdgeY = sy + 32 * S;
        g.ellipse(shEdgeX, shEdgeY, 13 * S, 36 * S).fill({ color: 0x7a4f25 }).stroke({ color: 0x26180c, width: 3 * S });
        g.ellipse(shEdgeX - turnDir * 3 * S, shEdgeY, 8 * S, 30 * S).stroke({ color: 0xc99645, width: 2.5 * S });

        // 2. Full billowing back-view teal travel cape with gold trim & tactile folds
        const capeTopW = 30 * S;
        const capeBotW = 54 * S + Math.abs(sway) * 0.6;
        const capeBotY = by + 18 * S;
        g.moveTo(sx - capeTopW, sy + 2 * S)
          .bezierCurveTo(sx - capeTopW - 14 * S - sway * 0.6, sy + 42 * S, bx - capeBotW - sway, capeBotY - 12 * S, bx - capeBotW * 0.85 - sway, capeBotY)
          .quadraticCurveTo(bx - sway * 0.4, capeBotY + 12 * S, bx + capeBotW * 0.85 - sway * 0.3, capeBotY - 2 * S)
          .bezierCurveTo(bx + capeBotW - sway * 0.2, capeBotY - 16 * S, sx + capeTopW + 12 * S, sy + 40 * S, sx + capeTopW, sy + 2 * S)
          .closePath()
          .fill({ color: 0x1b6e70 })
          .stroke({ color: 0x10222b, width: 3.2 * S });
        // Cape fold shadows & rim highlight
        g.moveTo(sx - 10 * S, sy + 10 * S).quadraticCurveTo(bx - 16 * S - sway * 0.7, by - 10 * S, bx - 22 * S - sway * 0.8, capeBotY + 4 * S)
          .stroke({ color: 0x11494d, width: 5 * S, alpha: 0.75 });
        g.moveTo(sx + 10 * S, sy + 10 * S).quadraticCurveTo(bx + 14 * S - sway * 0.4, by - 12 * S, bx + 18 * S - sway * 0.5, capeBotY + 3 * S)
          .stroke({ color: 0x2a8e90, width: 4 * S, alpha: 0.7 });
        // Gold hem trim along bottom of cape
        g.moveTo(bx - capeBotW * 0.82 - sway, capeBotY - 2 * S)
          .quadraticCurveTo(bx - sway * 0.4, capeBotY + 10 * S, bx + capeBotW * 0.82 - sway * 0.3, capeBotY - 4 * S)
          .stroke({ color: 0xe3b452, width: 4.5 * S });

        // 3. Back of brown hair + red scarf collar wrapping around shoulders
        g.ellipse(nx, ny - 6 * S, 24 * S, 22 * S).fill({ color: 0x4d2f1c }).stroke({ color: 0x1f120b, width: 2.8 * S });
        // Red scarf wrap across back of neck + swirling scarf tail
        g.roundRect(nx - 27 * S, ny + 8 * S, 54 * S, 18 * S, 8 * S).fill({ color: 0xd43538 }).stroke({ color: 0x3b1014, width: 2.8 * S });
        g.moveTo(nx - 14 * S, ny + 18 * S)
          .bezierCurveTo(nx - 38 * S - sway, ny + 26 * S, nx - 56 * S - sway * 1.4, ny + 42 * S, nx - 68 * S - sway * 1.6, ny + 34 * S)
          .stroke({ color: 0xd43538, width: 12 * S, cap: "round" });
        g.moveTo(nx - 14 * S, ny + 18 * S)
          .bezierCurveTo(nx - 38 * S - sway, ny + 26 * S, nx - 56 * S - sway * 1.4, ny + 42 * S, nx - 68 * S - sway * 1.6, ny + 34 * S)
          .stroke({ color: 0xa11f24, width: 4 * S, cap: "round" });

        // 4. Back of teal Robin Hood cap (matching front cap silhouette & palette)
        g.moveTo(nx - 28 * S, ny - 14 * S)
          .bezierCurveTo(nx - 32 * S, ny - 46 * S, nx - 8 * S - turnDir * 12 * S, ny - 58 * S, nx + 18 * S - turnDir * 14 * S, ny - 44 * S)
          .bezierCurveTo(nx + 32 * S, ny - 34 * S, nx + 30 * S, ny - 16 * S, nx + 26 * S, ny - 12 * S)
          .quadraticCurveTo(nx, ny - 6 * S, nx - 28 * S, ny - 14 * S)
          .closePath()
          .fill({ color: 0x1d7d7b })
          .stroke({ color: 0x10222b, width: 3 * S });
        // Matching Robin Hood cap feather peeking from back of crown!
        const fDir = turnDir >= 0 ? -1 : 1;
        g.moveTo(nx + fDir * 12 * S, ny - 36 * S)
          .quadraticCurveTo(nx + fDir * 30 * S, ny - 60 * S, nx + fDir * 40 * S, ny - 54 * S)
          .quadraticCurveTo(nx + fDir * 30 * S, ny - 40 * S, nx + fDir * 18 * S, ny - 28 * S)
          .closePath()
          .fill({ color: 0xc97432 })
          .stroke({ color: 0x3b1d0b, width: 2.2 * S });
        g.moveTo(nx + fDir * 15 * S, ny - 34 * S).quadraticCurveTo(nx + fDir * 28 * S, ny - 50 * S, nx + fDir * 37 * S, ny - 52 * S)
          .stroke({ color: 0xf0a854, width: 2.0 * S });
        // Cap folded brim band
        g.moveTo(nx - 28 * S, ny - 14 * S).quadraticCurveTo(nx, ny - 4 * S, nx + 27 * S, ny - 12 * S)
          .stroke({ color: 0x2ba19e, width: 6 * S, cap: "round" });
      }

      // 360-degree horizontal slash-trail ring wrapping around the hero during the spin!
      this.spinSlashRing.visible = spinP >= 0.14 && spinP <= 0.92;
      this.spinSlashRing.clear();
      if (this.spinSlashRing.visible) {
        const ringAlpha = Math.sin(((spinP - 0.14) / 0.78) * Math.PI);
        const rx = 112 * S;
        const ry = 28 * S;
        const cy = shY + 26 * S;
        const cx = hipX + 6 * S;
        const startA = spinP * Math.PI * 2.2 - 1.4;
        const sweepA = 4.6;
        // Outer cyan glow arc
        this.spinSlashRing.arc(cx, cy, rx * 0.98, startA, startA + sweepA)
          .stroke({ color: 0x7cebff, width: 22 * S, alpha: 0.32 * ringAlpha, cap: "round" });
        // Perspective-squashed elliptical slash ribbon
        this.spinSlashRing.scale.set(1, ry / rx);
        this.spinSlashRing.position.set(0, cy * (1 - ry / rx));
        // Golden core arc + hot white leading edge
        this.spinSlashRing.arc(cx, cy, rx * 0.92, startA + 0.4, startA + sweepA)
          .stroke({ color: 0xffe066, width: 15 * S, alpha: 0.78 * ringAlpha, cap: "round" });
        this.spinSlashRing.arc(cx, cy, rx * 0.94, startA + sweepA - 1.1, startA + sweepA)
          .stroke({ color: 0xffffff, width: 8 * S, alpha: 0.92 * ringAlpha, cap: "round" });
      }
    } else {
      this.headGroup.visible = true;
      this.torsoPlane.mesh.visible = true;
      this.beltSprite.visible = true;
      this.collarSprite.visible = true;
      this.nearArmGroup.visible = true;
      this.farArmGroup.visible = true;
      this.capePlane.mesh.visible = true;
      this.scarfHolder.visible = true;
      this.turnBackGroup.visible = false;
      this.spinSlashRing.visible = false;
      this.spinSlashRing.scale.set(1, 1);
      this.spinSlashRing.position.set(0, 0);
    }

    applyWhiteFlash(this.flashFilter, this.body, heroState.flash);
  }

  getScreenLegCheck() {
    const check = (thigh, shin, foot) => {
      const h = thigh.mesh.getGlobalPosition();
      const k = shin.mesh.getGlobalPosition();
      const a = foot.getGlobalPosition();
      const midX = h.x + (a.x - h.x) * ((k.y - h.y) / Math.max(0.001, a.y - h.y));
      const offsetX = k.x - midX;
      return {
        hipX: Number(h.x.toFixed(1)), hipY: Number(h.y.toFixed(1)),
        kneeX: Number(k.x.toFixed(1)), kneeY: Number(k.y.toFixed(1)),
        ankleX: Number(a.x.toFixed(1)), ankleY: Number(a.y.toFixed(1)),
        offsetX: Number(offsetX.toFixed(1)),
        forward: offsetX > 0
      };
    };
    const front = check(this.farThigh, this.farShin, this.farFoot);
    const back = check(this.nearThigh, this.nearShin, this.nearFoot);
    const pelv = this.pelvisSprite.getGlobalPosition();
    return { front, back, pelvisY: Number(pelv.y.toFixed(1)), facing: 1 };
  }
}
