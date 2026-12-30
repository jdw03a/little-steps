import { MeshPlane,  Container, Graphics, ColorMatrixFilter  } from "pixi.js"; 
import { Skeleton, solveTwoBoneIK, FootStepper } from "./skeleton.js";
import { D, applyWhiteFlash, getAtlasRects, sliceAtlas, sizeByHeight, makeSprite, createDeformablePlane, deformTorso, deformLimb, deformCape, limbEndLeft } from "./meshRig.js";
import SKINS from "./data/skins.json";

export class SkeletonRig {
  constructor(skelTex, skelAtlas, stageScale = 1.3333, initialVariant = "ember", options = {}) {
    this.enhanced = Boolean(options.enhanced);
    this.baseS = 0.56 * stageScale;
    this.S = this.baseS;
    this.P = getAtlasRects(skelAtlas);
    this.tex = sliceAtlas(skelTex, skelAtlas);

    this.skeleton = new Skeleton("skeleton_family_v2");
    this.skeleton.addBone("root", null, 0);
    this.skeleton.addBone("hips", "root", 0);
    this.skeleton.addBone("spine", "hips", 108 * this.S);
    this.skeleton.addBone("head", "spine", 54 * this.S);

    for (const [id, v] of Object.entries(SKINS.families.skeleton.variants)) {
      this.skeleton.addSkin(id, v);
    }

    this.root = new Container();
    this.body = new Container();
    this.root.addChild(this.body);

    // Contact shadow + subtle variant ground aura
    this.shadow = new Graphics();
    this.auraGlow = new Graphics();
    this.auraGlow.blendMode = "add";
    this.root.addChildAt(this.shadow, 0);
    this.root.addChildAt(this.auraGlow, 1);

    this.flashFilter = new ColorMatrixFilter();
    this.prevX = null;
    this.smoothPelvisX = 0;
    this.smoothPelvisBob = 0;
    this.capeAngle = 0;
    this.capeVel = 0;
    this.pelvisToTorsoGapPx = 0;
    this.capeAngleDeg = 0;
    this.activeSlideMode = null;
    this.stepper = new FootStepper({ facing: -1 });
    this.weaponTipWorld = { x: 0, y: 0 };
    this.weaponBaseWorld = { x: 0, y: 0 };
    this.lastWorldParts = [];

    this.setVariant(initialVariant);
  }

  setVariant(variantId) {
    const v = SKINS.families.skeleton.variants[variantId] || SKINS.families.skeleton.variants.ember;
    this.variant = v;
    this.skeleton.setSkin(v.id);
    this.S = this.baseS * v.scale;
    const S = this.S;
    const P = this.P;
    const spread = v.shoulderSpread || 1;
    this.stepper.configure({
      frontRest: -23 * S * spread,
      backRest: 21 * S * spread,
      strideTrigger: 66 * S,
      stepHeight: 22 * S,
      minStepDur: 0.24,
      maxStepDur: 0.40,
      maxReachX: 76 * S,
      settleErr: 15 * S,
      facing: -1
    });
    this.stepper.reset();

    // Rebuild layered parts cleanly for this variant's textures & proportions
    this.body.removeChildren();

    this.shadow.clear();
    this.shadow.ellipse(0, 2, 66 * v.scale, 12 * v.scale).fill({ color: 0x04060c, alpha: 0.64 });
    this.shadow.ellipse(0, 2, 42 * v.scale, 7 * v.scale).fill({ color: 0x010204, alpha: 0.62 });

    // Layer 0: Variant Cape (deforming MeshPlane)
    const capeKey = v.parts.cape;
    const capeH = (v.id === "scout" ? 116 : v.id === "brute" ? 172 : 146) * S;
    const capeSz = sizeByHeight(P[capeKey], capeH, spread);
    this.capePlane = createDeformablePlane(this.tex[capeKey], 4, 6, capeSz.w, capeSz.h, 0.50, 0.12);

    // Layer 1: Far/Weapon Arm (bone humerus + bone forearm + bony hand + variant weapon + far pauldron)
    this.farArmGroup = new Container();
    const wepKey = v.parts.weapon;
    const wepH = 166 * S * v.weaponScale;
    const wepSz = sizeByHeight(P[wepKey], wepH);
    this.weaponSprite = makeSprite(this.tex[wepKey], wepSz.w, wepSz.h, 0.50, 0.80);

    const uaSz = sizeByHeight(P.upper_arm, 58 * S);
    const faSz = sizeByHeight(P.forearm, 56 * S);
    const hdSz = sizeByHeight(P.hand, 34 * S);
    this.farUA = createDeformablePlane(this.tex.upper_arm, 3, 4, uaSz.w, uaSz.h, 0.5, 0.14);
    this.farFA = createDeformablePlane(this.tex.forearm, 3, 4, faSz.w, faSz.h, 0.5, 0.14);
    this.farHand = makeSprite(this.tex.hand, hdSz.w, hdSz.h, 0.55, 0.72);
    this.farArmGroup.addChild(this.weaponSprite, this.farUA.mesh, this.farFA.mesh, this.farHand);

    if (v.parts.pauldron) {
      const pH = (v.id === "brute" ? 66 : v.id === "scout" ? 42 : 50) * S;
      const pSz = sizeByHeight(P[v.parts.pauldron], pH);
      this.farPauldron = makeSprite(this.tex[v.parts.pauldron], pSz.w, pSz.h, 0.50, 0.45);
      this.farPauldron.tint = 0xd2d6e4;
      this.farArmGroup.addChild(this.farPauldron);
    } else {
      this.farPauldron = null;
    }

    // Layer 2: Far Leg (femur + tibia + separate skeletal foot)
    this.farLegGroup = new Container();
    const thSz = sizeByHeight(P.thigh, (this.enhanced ? 65 : 72) * S);
    const shSz = sizeByHeight(P.shin, (this.enhanced ? 61 : 68) * S);
    const ftSz = sizeByHeight(P.foot, 34 * S);
    this.farThigh = createDeformablePlane(this.tex.thigh, 3, 4, thSz.w, thSz.h, 0.5, 0.14);
    this.farShin = createDeformablePlane(this.tex.shin, 3, 4, shSz.w, shSz.h, 0.5, 0.12);
    this.farFoot = makeSprite(this.tex.foot, ftSz.w, ftSz.h, 0.68, 0.30);
    this.farThigh.mesh.tint = 0xcfd4e3;
    this.farShin.mesh.tint = 0xcfd4e3;
    this.farFoot.tint = 0xcfd4e3;
    this.farLegGroup.addChild(this.farThigh.mesh, this.farShin.mesh, this.farFoot);

    // Layer 3: Pelvis bone
    const pelSz = sizeByHeight(P.pelvis, 44 * S, spread * 0.95);
    this.pelvisSprite = makeSprite(this.tex.pelvis, pelSz.w, pelSz.h, 0.50, 0.40);

    // Layer 4: Near Leg
    this.nearLegGroup = new Container();
    this.nearThigh = createDeformablePlane(this.tex.thigh, 3, 4, thSz.w, thSz.h, 0.5, 0.14);
    this.nearShin = createDeformablePlane(this.tex.shin, 3, 4, shSz.w, shSz.h, 0.5, 0.12);
    this.nearFoot = makeSprite(this.tex.foot, ftSz.w, ftSz.h, 0.68, 0.30);
    this.nearLegGroup.addChild(this.nearThigh.mesh, this.nearShin.mesh, this.nearFoot);

    // Layer 5: Deforming Ribcage + Optional Variant Chestplate + Optional Belt
    const ribSz = sizeByHeight(P.ribcage, 96 * S, spread);
    this.ribcagePlane = createDeformablePlane(this.tex.ribcage, 4, 5, ribSz.w, ribSz.h, 0.50, 0.88);

    if (v.parts.chestplate) {
      const cpH = (v.id === "brute" ? 116 : 106) * S;
      const cpSz = sizeByHeight(P[v.parts.chestplate], cpH, spread);
      this.chestplatePlane = createDeformablePlane(this.tex[v.parts.chestplate], 4, 5, cpSz.w, cpSz.h, 0.50, 0.86);
    } else {
      this.chestplatePlane = null;
    }

    if (v.parts.belt) {
      const bSz = sizeByHeight(P[v.parts.belt], 34 * S, spread);
      this.beltSprite = makeSprite(this.tex[v.parts.belt], bSz.w, bSz.h, 0.50, 0.48);
    } else {
      this.beltSprite = null;
    }

    // Layer 6: Variant Head (hooded skull / knight helm / horned war-helm)
    const headKey = v.parts.head;
    const headH = (v.id === "brute" ? 102 : v.id === "scout" ? 94 : 92) * S;
    const headSz = sizeByHeight(P[headKey], headH);
    this.headSprite = makeSprite(this.tex[headKey], headSz.w, headSz.h, 0.48, 0.82);

    // Layer 7: Near/Offhand Arm + Near Pauldron + Optional Shield
    this.nearArmGroup = new Container();
    this.nearUA = createDeformablePlane(this.tex.upper_arm, 3, 4, uaSz.w, uaSz.h, 0.5, 0.14);
    this.nearFA = createDeformablePlane(this.tex.forearm, 3, 4, faSz.w, faSz.h, 0.5, 0.14);
    this.nearHand = makeSprite(this.tex.hand, hdSz.w * 0.92, hdSz.h * 0.92, 0.55, 0.72);
    this.nearArmGroup.addChild(this.nearUA.mesh, this.nearFA.mesh, this.nearHand);

    if (v.parts.shield) {
      const shdSz = sizeByHeight(P[v.parts.shield], 96 * S);
      this.shieldSprite = makeSprite(this.tex[v.parts.shield], shdSz.w, shdSz.h, 0.50, 0.50);
      this.nearArmGroup.addChild(this.shieldSprite);
    } else {
      this.shieldSprite = null;
    }

    if (v.parts.pauldron) {
      const pH = (v.id === "brute" ? 72 : v.id === "scout" ? 46 : 54) * S;
      const pSz = sizeByHeight(P[v.parts.pauldron], pH);
      this.nearPauldron = makeSprite(this.tex[v.parts.pauldron], pSz.w, pSz.h, 0.50, 0.45);
      this.nearArmGroup.addChild(this.nearPauldron);
    } else {
      this.nearPauldron = null;
    }

    // Lodged-sword finisher layers (kids-safe: blade tip behind back armor/cape, hilt in front of chestplate, bone/ember sparks only!)
    this.lodgedBackGroup = new Container();
    this.lodgedBackGroup.visible = false;
    this.lodgedBackGfx = new Graphics();
    this.lodgedBackGroup.addChild(this.lodgedBackGfx);

    this.lodgedFrontGroup = new Container();
    this.lodgedFrontGroup.visible = false;
    this.lodgedFrontGfx = new Graphics();
    this.lodgedFrontGroup.addChild(this.lodgedFrontGfx);

    this.body.addChild(
      this.lodgedBackGroup,
      this.capePlane.mesh,
      this.farArmGroup,
      this.farLegGroup,
      this.pelvisSprite,
      this.nearLegGroup,
      this.ribcagePlane.mesh
    );
    if (this.chestplatePlane) this.body.addChild(this.chestplatePlane.mesh);
    if (this.beltSprite) this.body.addChild(this.beltSprite);
    this.body.addChild(this.lodgedFrontGroup);
    this.rimLight = new Graphics();
    this.rimLight.blendMode = "add";
    this.body.addChild(this.headSprite, this.nearArmGroup, this.rimLight);
  }

  getVariant() {
    return this.variant;
  }

  resetPhysics() {
    this.prevX = null;
    this.smoothPelvisX = 0;
    this.smoothPelvisBob = 0;
    this.capeAngle = 0;
    this.capeVel = 0;
    this.pelvisToTorsoGapPx = 0;
    this.capeAngleDeg = 0;
    this.activeSlideMode = null;
    this.stepper.reset();
  }

  update(enemyState, stageGroundY, time, dt) {
    const S = this.S;
    const v = this.variant;
    const spread = v.shoulderSpread || 1;
    const rawPose = enemyState.pose || {};
    // SKEL_POSES use the hero-style arm keys (swordUA/swordFA = weapon arm, shieldUA/shieldFA = offhand).
    // Accept both namings so the arms, hands, pauldrons, shield and weapon are always placed.
    const p = {
      ...rawPose,
      wepUA: rawPose.wepUA ?? rawPose.swordUA ?? 28,
      wepFA: rawPose.wepFA ?? rawPose.swordFA ?? 32,
      offUA: rawPose.offUA ?? rawPose.shieldUA ?? 20,
      offFA: rawPose.offFA ?? rawPose.shieldFA ?? 30
    };
    const lift = enemyState.lift || 0;
    const vx = this.prevX === null ? 0 : (enemyState.x - this.prevX) / Math.max(0.008, dt);
    this.prevX = enemyState.x;

    const isHid = Boolean(enemyState.shattered || enemyState.hidden);
    this.root.visible = !isHid;
    this.root.alpha = enemyState.alpha ?? 1;
    if (isHid) return;
    this.root.position.set(enemyState.x, stageGroundY);
    this.body.position.set(0, -lift);
    const flipX = 1; // Strictly locked: no scaleX cutout flips!
    this.body.scale.set(flipX, 1);

    const shadowScale = Math.max(0.55, 1 - lift / 280);
    this.shadow.scale.set(shadowScale, shadowScale * 0.9);
    this.shadow.alpha = 0.8 * shadowScale;

    // Subtle variant ground aura
    this.auraGlow.clear();
    const auraPulse = 0.85 + Math.sin(time * 5.0) * 0.15;
    this.auraGlow
      .ellipse(0, -6, 68 * v.scale * auraPulse, 14 * v.scale)
      .fill({ color: v.auraColor, alpha: 0.18 });

    const enh = this.enhanced;
    const safeDt = Math.max(0.001, Math.min(0.04, dt));
    const breathPhase = time * 3.1;
    const breath = enh ? Math.sin(breathPhase) * 2.0 * S : 0;
    const breathNorm = enh ? Math.sin(breathPhase) * 0.5 : 0;

    // 0. Stepper FIRST so pelvis, ribcage/chestplate, and legs move as one connected body!
    const L1 = (enh ? 53 : 58) * S;
    const L2 = (enh ? 51 : 56) * S;
    const legLen = L1 + L2;
    const footSoleOffset = 18 * S;
    const slideMode = enh ? (enemyState.slideMode || null) : null;
    const lungeBias = Math.max(-14, Math.min(18, ((p.torsoLean || 8) - 8) * 0.45)) * S;
    const step = this.stepper.update(enemyState.x, lift, safeDt, -lungeBias, lungeBias * 0.5, slideMode);

    const rawCrouch = p.crouch || 0;
    const effCrouch = enh ? (rawCrouch <= 16 ? rawCrouch * 0.36 : 5.76 + (rawCrouch - 16) * 1.15) : rawCrouch;
    const baseHipY = enh ? -125.0 : -122;
    let hipX = enh ? (p.hipShiftX || 0) * S : 0;
    let hipY = (baseHipY + effCrouch) * S + breath * 0.40;
    let gaitTwist = 0;
    let gaitLeanDeg = 0;
    if (enh && lift < 6) {
      const fX = step.front.localX;
      const bX = step.back.localX;
      const footMidX = (fX + bX) * 0.5;
      const footSpread = Math.abs(fX - bX);
      let supportShift = 0;
      if (step.front.stepping && !step.back.stepping) supportShift = bX * 0.16;
      else if (step.back.stepping && !step.front.stepping) supportShift = fX * 0.16;
      const targetPelvisX = Math.max(-16 * S, Math.min(16 * S, footMidX * 0.42 + supportShift + (p.hipShiftX || 0) * S));
      this.smoothPelvisX += (targetPelvisX - this.smoothPelvisX) * Math.min(1, safeDt * 16);
      hipX = this.smoothPelvisX;

      const halfSpread = Math.min(footSpread * 0.5, legLen * 0.62);
      const geomDrop = (1 - Math.sqrt(Math.max(0.55, 1 - Math.pow(halfSpread / (legLen * 0.96), 2)))) * legLen * 0.30;
      const swingU = step.front.stepping ? step.front.u : (step.back.stepping ? step.back.u : 0);
      const midStrideRise = (!slideMode && swingU > 0) ? Math.sin(swingU * Math.PI) * 3.8 * S : 0;
      const targetBob = geomDrop - midStrideRise;
      this.smoothPelvisBob += (targetBob - this.smoothPelvisBob) * Math.min(1, safeDt * 18);
      hipY = (baseHipY + effCrouch) * S + this.smoothPelvisBob + breath * 0.40;

      // Guarantee hip sockets never pull out of IK reach of either planted foot
      const maxSockDist = legLen * 0.992;
      const hipSockets = [
        { fx: fX, fy: -footSoleOffset - step.front.liftY, hx: hipX - 13 * S * spread },
        { fx: bX, fy: -footSoleOffset - step.back.liftY, hx: hipX + 13 * S * spread }
      ];
      for (const hs of hipSockets) {
        const dxS = hs.fx - hs.hx;
        const dyS = hs.fy - (hipY + 2 * S);
        const dS = Math.hypot(dxS, dyS);
        if (dS > maxSockDist && Math.abs(dxS) < maxSockDist) {
          const neededDy = Math.sqrt(Math.max(1, maxSockDist * maxSockDist - dxS * dxS));
          const minHipY = hs.fy - neededDy - 2 * S;
          if (hipY < minHipY) hipY = minHipY;
        }
      }

      if (!slideMode) {
        gaitTwist = Math.max(-6.5 * S, Math.min(6.5 * S, (fX - bX) * 0.08));
        gaitLeanDeg = Math.max(-4.5, Math.min(4.5, -vx * 0.012));
      }
    } else {
      this.smoothPelvisX *= 0.85;
      this.smoothPelvisBob *= 0.85;
    }

    const leanRad = -((p.torsoLean || 0) + gaitLeanDeg) * D; // positive torsoLean leans LEFT toward hero
    const shTwist = (enh ? (p.shoulderTwist || 0) * S : 0) + gaitTwist;
    const shX = hipX + Math.sin(leanRad) * 90 * S + shTwist * 0.3;
    const shY = hipY - Math.cos(leanRad) * 90 * S + breath;
    const neckX = hipX + Math.sin(leanRad) * 104 * S;
    const neckY = hipY - Math.cos(leanRad) * 104 * S + breath;

    // 1. Billowing Cape (strongly damped secondary flow, clamped +/-28 deg!)
    const capeTarget = Math.max(-0.46, Math.min(0.46, leanRad * 0.30 + Math.max(-0.30, Math.min(0.30, -vx * 0.0010))));
    const capeAccel = (capeTarget - this.capeAngle) * 42 - this.capeVel * 13.0;
    this.capeVel += capeAccel * safeDt;
    this.capeAngle = Math.max(-0.49, Math.min(0.49, this.capeAngle + this.capeVel * safeDt));
    this.capeAngleDeg = Number((this.capeAngle * 180 / Math.PI).toFixed(2));

    this.capePlane.mesh.position.set(shX + 16 * S * spread, shY + 4 * S);
    this.capePlane.mesh.rotation = this.capeAngle;
    const capeSwayX = Math.max(-10, Math.min(10, -vx * 0.024 + 1.5)) * S;
    const capeWaveAmp = (2.2 + Math.min(2.4, p.capeWave || 0.9) * 1.1) * S;
    deformCape(this.capePlane, capeSwayX, time * 4.2, capeWaveAmp, 0.16, 1);

    // 2. Pelvis + Deforming Ribcage + Optional Chestplate + Optional Belt (strictly attached at hipX, hipY!)
    this.pelvisSprite.position.set(hipX, hipY + 1 * S);
    this.pelvisSprite.rotation = leanRad * 0.35;

    this.ribcagePlane.mesh.position.set(hipX, hipY + 2 * S);
    this.ribcagePlane.mesh.rotation = leanRad * 0.55;
    deformTorso(this.ribcagePlane, leanRad * 0.65, breathNorm, enemyState.squashX ?? 1, enemyState.stretchY ?? 1);

    if (this.chestplatePlane) {
      this.chestplatePlane.mesh.position.set(hipX, hipY + 4 * S);
      this.chestplatePlane.mesh.rotation = leanRad * 0.55;
      deformTorso(this.chestplatePlane, leanRad * 0.65, breathNorm, enemyState.squashX ?? 1, enemyState.stretchY ?? 1);
    }
    if (this.beltSprite) {
      this.beltSprite.position.set(hipX + Math.sin(leanRad) * 3 * S, hipY - 2 * S);
      this.beltSprite.rotation = leanRad * 0.42;
    }
    this.pelvisToTorsoGapPx = Number(Math.hypot(this.ribcagePlane.mesh.x - hipX, (this.ribcagePlane.mesh.y - 2 * S) - hipY).toFixed(3));

    // 3. Head (tracks opponent + jaw/skull chatter on taunts + snap on recoil)
    const chatter = enh && p.tauntChatter ? Math.sin(time * 26) * 5.5 * p.tauntChatter : 0;
    const idleNod = enh ? Math.sin(time * 2.4 + 0.7) * 2.2 : 0;
    const headRot = (-(p.torsoLean || 0) * 0.25 - (p.headTilt || 0) + chatter + idleNod) * D;
    this.headSprite.position.set(neckX - 4 * S, neckY + 6 * S - Math.abs(chatter) * 0.55 * S);
    this.headSprite.rotation = headRot;

    // 4. Legs: Connected 2-Bone IK with consistent forward knee bend
    const updateLeg = (thighPlane, shinPlane, footSprite, thighDeg, shinDeg, hipOffX, footStep) => {
      const hx = hipX + hipOffX * S * spread;
      const hy = hipY + 2 * S;
      let tDeg = thighDeg;
      let sDeg = shinDeg;
      let kx, ky, tRot, ax, ay, sRot;

      if (lift < 6) {
        const targetX = footStep.localX;
        const targetY = -footSoleOffset - footStep.liftY;
        const ik = solveTwoBoneIK(-hx, hy, L1, L2, -targetX, targetY, 1);
        tDeg = ik.upperDeg;
        sDeg = ik.lowerBendDeg;
        [kx, ky, tRot] = limbEndLeft(hx, hy, tDeg, L1);
        [ax, ay, sRot] = limbEndLeft(kx, ky, tDeg - sDeg, L2);
      } else {
        [kx, ky, tRot] = limbEndLeft(hx, hy, tDeg, L1);
        [ax, ay, sRot] = limbEndLeft(kx, ky, tDeg - sDeg, L2);
      }

      thighPlane.mesh.position.set(hx, hy);
      thighPlane.mesh.rotation = tRot;
      deformLimb(thighPlane, -Math.sin(sDeg * D) * 2.0 * S, 1);

      shinPlane.mesh.position.set(kx, ky);
      shinPlane.mesh.rotation = sRot;

      footSprite.position.set(ax, ay);
      if (lift < 6) {
        footSprite.rotation = footStep.stepping ? Math.sin(footStep.u * Math.PI) * 0.16 * footStep.dir : 0;
      } else {
        footSprite.rotation = sRot * 0.4;
      }
      const midX = hx + (ax - hx) * ((ky - hy) / Math.max(0.001, ay - hy));
      return {
        hx, hy, kx, ky, ax, ay, tRot, sRot, sDeg,
        kneeForward: kx < midX,
        planted: footStep.planted && lift < 6,
        sliding: footStep.sliding && lift < 6
      };
    };

    const fLeg = updateLeg(this.farThigh, this.farShin, this.farFoot, p.thighF, p.shinF, -13, step.front);
    const nLeg = updateLeg(this.nearThigh, this.nearShin, this.nearFoot, p.thighN, p.shinN, 13, step.back);
    this.frontFootWorld = { x: enemyState.x + fLeg.ax, y: stageGroundY - lift + fLeg.ay, planted: fLeg.planted, sliding: fLeg.sliding };
    this.backFootWorld = { x: enemyState.x + nLeg.ax, y: stageGroundY - lift + nLeg.ay, planted: nLeg.planted, sliding: nLeg.sliding };
    this.kneeDebug = {
      frontForward: fLeg.kneeForward,
      backForward: nLeg.kneeForward,
      frontBendDeg: Number(fLeg.sDeg.toFixed(1)),
      backBendDeg: Number(nLeg.sDeg.toFixed(1))
    };
    this.activeSlideMode = slideMode;

    // 5. Far/Weapon Arm + Bony Hand + Variant Weapon + Far Pauldron
    const fShX = shX - 18 * S * spread + shTwist * 0.7;
    const fShY = shY + 6 * S;
    const idleWepSway = enh ? Math.sin(time * 3.1 + 1.1) * 2.5 : 0;
    const wepWobble = enh && p.weaponWobble ? Math.sin(time * 36) * 14 * p.weaponWobble : 0;
    const [fElX, fElY, fUaRot] = limbEndLeft(fShX, fShY, p.wepUA + idleWepSway, 48 * S);
    const [fHdX, fHdY, fFaRot] = limbEndLeft(fElX, fElY, p.wepUA + p.wepFA + idleWepSway * 0.6 + wepWobble * 0.4, 46 * S);
    this.farUA.mesh.position.set(fShX, fShY);
    this.farUA.mesh.rotation = fUaRot;
    this.farFA.mesh.position.set(fElX, fElY);
    this.farFA.mesh.rotation = fFaRot;
    this.farHand.position.set(fHdX, fHdY);
    this.farHand.rotation = fFaRot;
    if (this.farPauldron) {
      this.farPauldron.position.set(fShX - 2 * S, fShY - 2 * S);
      this.farPauldron.rotation = fUaRot * 0.35 + leanRad * 0.4;
    }

    const wepAngleRad = (p.wepUA + p.wepFA + (p.weapon || 0) + idleWepSway * 0.8 + wepWobble) * D;
    const wepRot = -(Math.PI - wepAngleRad);
    this.weaponSprite.position.set(fHdX - Math.sin(wepAngleRad) * 6 * S, fHdY + Math.cos(wepAngleRad) * 6 * S + (v.weaponOffsetY || 0) * S);
    this.weaponSprite.rotation = wepRot;

    const wepLen = 132 * S * v.weaponScale;
    const localTipX = this.weaponSprite.x + Math.sin(wepRot) * wepLen;
    const localTipY = this.weaponSprite.y - Math.cos(wepRot) * wepLen;
    this.weaponTipWorld.x = enemyState.x + localTipX * flipX;
    this.weaponTipWorld.y = stageGroundY - lift + localTipY;
    this.weaponBaseWorld.x = enemyState.x + this.weaponSprite.x * flipX;
    this.weaponBaseWorld.y = stageGroundY - lift + this.weaponSprite.y;

    // 6. Near/Offhand Arm + Near Pauldron + Optional Shield
    const nShX = shX + 18 * S * spread;
    const nShY = shY + 8 * S;
    const [nElX, nElY, nUaRot] = limbEndLeft(nShX, nShY, p.offUA, 48 * S);
    const [nHdX, nHdY, nFaRot] = limbEndLeft(nElX, nElY, p.offUA + p.offFA, 46 * S);
    this.nearUA.mesh.position.set(nShX, nShY);
    this.nearUA.mesh.rotation = nUaRot;
    this.nearFA.mesh.position.set(nElX, nElY);
    this.nearFA.mesh.rotation = nFaRot;
    this.nearHand.position.set(nHdX, nHdY);
    this.nearHand.rotation = nFaRot;
    if (this.nearPauldron) {
      this.nearPauldron.position.set(nShX + 2 * S, nShY - 2 * S);
      this.nearPauldron.rotation = nUaRot * 0.35 + leanRad * 0.4;
    }
    if (this.shieldSprite) {
      // Pinned directly to the bony offhand grip (zero floating gap during guard transitions!)
      this.shieldSprite.position.set(nHdX - 3 * S, nHdY);
      this.shieldSprite.rotation = nFaRot * 0.40;
      this.shieldWorld = {
        x: enemyState.x + this.shieldSprite.x * flipX,
        y: stageGroundY - lift + this.shieldSprite.y,
        radius: (this.shieldSprite.width || 64) * 0.5
      };
    } else {
      this.shieldWorld = null;
    }

    // Enhanced flickering ember/variant floor glow + subtle rim light
    const flicker = 0.84 + Math.sin(time * 12.7) * 0.11 + Math.cos(time * 19.3) * 0.05;
    this.auraGlow.clear();
    if (!isHid) {
      const auraR = 96 * v.scale;
      this.auraGlow
        .ellipse(0, 2, auraR * 1.25, 24 * v.scale)
        .fill({ color: v.auraColor, alpha: 0.16 * flicker })
        .ellipse(0, 0, auraR * 0.72, 13 * v.scale)
        .fill({ color: v.slashColor, alpha: 0.22 * flicker });
    }

    this.rimLight.clear();
    const rightProx = Math.max(0.25, 1 - Math.abs(enemyState.x - 1020) / 560);
    // Soft cool moonlight sheen grazing helm/skull top & front shoulder
    this.rimLight
      .ellipse(neckX - 2 * S, neckY - 40 * S, 32 * S, 18 * S)
      .fill({ color: 0x9bd2ff, alpha: 0.11 })
      .ellipse(shX - 10 * S, shY + 14 * S, 26 * S, 34 * S)
      .fill({ color: 0x9bd2ff, alpha: 0.07 });
    // Soft warm lantern bounce on right/back silhouette
    this.rimLight
      .ellipse(shX + 22 * S, shY + 26 * S, 26 * S, 46 * S)
      .fill({ color: 0xffb347, alpha: 0.13 * rightProx * flicker });
    // Subtle variant ember inner chest glow for Ember Knight & Grave Brute
    if (v.id !== "scout") {
      this.rimLight
        .circle(hipX - 4 * S, hipY - 46 * S, 26 * S)
        .fill({ color: v.auraColor, alpha: 0.15 * flicker });
    }

    // Lodged oak sword through ribcage/chestplate (kids-safe: blade tip behind back armor/cape, hilt in front, golden/ember glow only!)
    const ls = enemyState.lodgedSword;
    if (ls && ls.active) {
      const depth = Math.max(0, Math.min(1, ls.depth ?? 1));
      const wob = (ls.wobble || 0) * Math.sin(time * 34) * 0.045;
      const chestX = hipX + Math.sin(leanRad) * 48 * S;
      const chestY = hipY - Math.cos(leanRad) * 48 * S + breath * 0.6;
      const rot = leanRad * 0.55 - 0.10 + wob; // slightly angled upward from front-left to back-right
      const slideOff = (1 - depth) * 48 * S; // pulls back out to the left as depth -> 0

      // Back layer: pointed oak sword blade emerging behind back armor & cape (right side)
      this.lodgedBackGroup.visible = depth > 0.25;
      this.lodgedBackGroup.position.set(chestX, chestY);
      this.lodgedBackGroup.rotation = rot;
      this.lodgedBackGfx.clear();
      if (this.lodgedBackGroup.visible) {
        const bg = this.lodgedBackGfx;
        const tipExt = 54 * S + depth * 78 * S; // sticks out clearly past back armor & cape!
        // Subtle golden ember exit glow (NO red/blood!)
        bg.circle(36 * S, 0, 14 * S).fill({ color: 0xff9436, alpha: 0.35 * depth });
        // Oak sword blade emerging to the right (+X)
        bg.moveTo(16 * S, -9.5 * S)
          .lineTo(tipExt - 22 * S, -8.5 * S)
          .lineTo(tipExt, 0)
          .lineTo(tipExt - 22 * S, 8.5 * S)
          .lineTo(16 * S, 9.5 * S)
          .closePath()
          .fill({ color: 0xc88743 })
          .stroke({ color: 0x3b220d, width: 2.8 * S });
        // Center wood-grain ridge & highlight
        bg.moveTo(18 * S, -2 * S).lineTo(tipExt - 10 * S, -1 * S).stroke({ color: 0xeec17b, width: 3 * S });
        bg.moveTo(18 * S, 3 * S).lineTo(tipExt - 14 * S, 2.5 * S).stroke({ color: 0x8d5723, width: 2.2 * S });
      }

      // Front layer: oak sword lower blade, brass crossguard, grip & pommel in front of chestplate (left side)
      this.lodgedFrontGroup.visible = true;
      this.lodgedFrontGroup.position.set(chestX, chestY);
      this.lodgedFrontGroup.rotation = rot;
      this.lodgedFrontGfx.clear();
      const fg = this.lodgedFrontGfx;
      const entryX = -18 * S - slideOff * 0.25;
      const guardX = entryX - 38 * S - slideOff * 0.75;
      // Golden ember crack glow at chestplate entry (NO red/blood!)
      fg.ellipse(entryX + 2 * S, 0, 10 * S, 16 * S).fill({ color: 0xff9436, alpha: 0.42 * depth });
      fg.ellipse(entryX + 2 * S, 0, 5 * S, 10 * S).fill({ color: 0xffe066, alpha: 0.65 * depth });
      // Lower oak blade entering chestplate
      fg.moveTo(guardX + 4 * S, -9.5 * S)
        .lineTo(entryX + 4 * S, -8.5 * S)
        .lineTo(entryX + 4 * S, 8.5 * S)
        .lineTo(guardX + 4 * S, 9.5 * S)
        .closePath()
        .fill({ color: 0xc88743 })
        .stroke({ color: 0x3b220d, width: 2.8 * S });
      fg.moveTo(guardX + 6 * S, -2 * S).lineTo(entryX + 2 * S, -1.5 * S).stroke({ color: 0xeec17b, width: 2.8 * S });
      // Brass crossguard
      fg.roundRect(guardX - 4 * S, -22 * S, 10 * S, 44 * S, 4 * S)
        .fill({ color: 0xd9a13b })
        .stroke({ color: 0x3b220d, width: 2.8 * S });
      // Wrapped leather grip
      fg.roundRect(guardX - 30 * S, -6 * S, 27 * S, 12 * S, 3 * S)
        .fill({ color: 0x6b3f1d })
        .stroke({ color: 0x261408, width: 2.5 * S });
      // Brass pommel
      fg.circle(guardX - 33 * S, 0, 8.5 * S)
        .fill({ color: 0xe3b14a })
        .stroke({ color: 0x3b220d, width: 2.5 * S });
    } else {
      this.lodgedBackGroup.visible = false;
      this.lodgedFrontGroup.visible = false;
    }

    applyWhiteFlash(this.flashFilter, this.body, enemyState.flash);

    // Snapshot world part positions for Grave Brute's full physics bone-shatter!
    const bx = enemyState.x;
    const by = stageGroundY - lift;
    const parts = [
      { key: v.parts.head, x: bx + this.headSprite.x * flipX, y: by + this.headSprite.y - 36 * S, rot: headRot, w: this.headSprite.width, h: this.headSprite.height },
      { key: "ribcage", x: bx + hipX, y: by + hipY - 42 * S, rot: leanRad, w: this.ribcagePlane.width, h: this.ribcagePlane.height },
      { key: "pelvis", x: bx + hipX, y: by + hipY, rot: leanRad * 0.4, w: this.pelvisSprite.width, h: this.pelvisSprite.height },
      { key: v.parts.cape, x: bx + (shX + 22 * S) * flipX, y: by + shY + 56 * S, rot: 0.2, w: this.capePlane.width, h: this.capePlane.height },
      { key: v.parts.weapon, x: bx + this.weaponSprite.x * flipX, y: by + this.weaponSprite.y - 46 * S, rot: wepRot, w: this.weaponSprite.width, h: this.weaponSprite.height },
      { key: "thigh", x: bx + fLeg.hx * flipX, y: by + fLeg.hy + 22 * S, rot: fLeg.tRot, w: this.farThigh.width, h: this.farThigh.height },
      { key: "thigh", x: bx + nLeg.hx * flipX, y: by + nLeg.hy + 22 * S, rot: nLeg.tRot, w: this.nearThigh.width, h: this.nearThigh.height },
      { key: "shin", x: bx + fLeg.kx * flipX, y: by + fLeg.ky + 22 * S, rot: fLeg.sRot, w: this.farShin.width, h: this.farShin.height },
      { key: "shin", x: bx + nLeg.kx * flipX, y: by + nLeg.ky + 22 * S, rot: nLeg.sRot, w: this.nearShin.width, h: this.nearShin.height },
      { key: "upper_arm", x: bx + fShX * flipX, y: by + fShY + 18 * S, rot: fUaRot, w: this.farUA.width, h: this.farUA.height },
      { key: "forearm", x: bx + fElX * flipX, y: by + fElY + 18 * S, rot: fFaRot, w: this.farFA.width, h: this.farFA.height }
    ];
    if (this.chestplatePlane) {
      parts.push({ key: v.parts.chestplate, x: bx + hipX, y: by + hipY - 46 * S, rot: leanRad, w: this.chestplatePlane.width, h: this.chestplatePlane.height });
    }
    if (this.nearPauldron) {
      parts.push({ key: v.parts.pauldron, x: bx + nShX * flipX, y: by + nShY, rot: nUaRot * 0.4, w: this.nearPauldron.width, h: this.nearPauldron.height });
    }
    if (this.farPauldron) {
      parts.push({ key: v.parts.pauldron, x: bx + fShX * flipX, y: by + fShY, rot: fUaRot * 0.4, w: this.farPauldron.width, h: this.farPauldron.height });
    }
    this.lastWorldParts = parts;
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
        forward: offsetX < 0
      };
    };
    const front = check(this.farThigh, this.farShin, this.farFoot);
    const back = check(this.nearThigh, this.nearShin, this.nearFoot);
    const pelv = this.pelvisSprite.getGlobalPosition();
    return { front, back, pelvisY: Number(pelv.y.toFixed(1)), facing: -1 };
  }

  getWorldParts() {
    return this.lastWorldParts || [];
  }
}

