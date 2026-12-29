import { MeshPlane,  Container, Graphics, ColorMatrixFilter  } from "pixi.js"; 
import { Skeleton, solveTwoBoneIK } from "./skeleton.js";
import { D, applyWhiteFlash, getAtlasRects, sliceAtlas, sizeByHeight, makeSprite, createDeformablePlane, deformTorso, deformLimb, deformCape, limbEndLeft } from "./meshRig.js";
import SKINS from "./data/skins.json";

export class SkeletonRig {
  constructor(skelTex, skelAtlas, stageScale = 1.3333, initialVariant = "ember") {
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

    // Rebuild layered parts cleanly for this variant's textures & proportions
    this.body.removeChildren();

    this.shadow.clear();
    this.shadow.ellipse(0, 0, 82 * v.scale, 18 * v.scale).fill({ color: 0x06080f, alpha: 0.56 });
    this.shadow.ellipse(0, 0, 50 * v.scale, 10 * v.scale).fill({ color: 0x020307, alpha: 0.36 });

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
    const thSz = sizeByHeight(P.thigh, 72 * S);
    const shSz = sizeByHeight(P.shin, 68 * S);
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

    this.body.addChild(
      this.capePlane.mesh,
      this.farArmGroup,
      this.farLegGroup,
      this.pelvisSprite,
      this.nearLegGroup,
      this.ribcagePlane.mesh
    );
    if (this.chestplatePlane) this.body.addChild(this.chestplatePlane.mesh);
    if (this.beltSprite) this.body.addChild(this.beltSprite);
    this.rimLight = new Graphics();
    this.rimLight.blendMode = "add";
    this.body.addChild(this.headSprite, this.nearArmGroup, this.rimLight);
  }

  getVariant() {
    return this.variant;
  }

  update(enemyState, stageGroundY, time, dt) {
    const S = this.S;
    const v = this.variant;
    const spread = v.shoulderSpread || 1;
    const p = enemyState.pose;
    const lift = enemyState.lift || 0;
    const vx = this.prevX === null ? 0 : (enemyState.x - this.prevX) / Math.max(0.008, dt);
    this.prevX = enemyState.x;

    const isHid = Boolean(enemyState.shattered || enemyState.hidden);
    this.root.visible = !isHid;
    this.root.alpha = enemyState.alpha ?? 1;
    if (isHid) return;
    this.root.position.set(enemyState.x, stageGroundY);
    this.body.position.set(0, -lift);
    const flipX = enemyState.flipX ?? 1; // +1 faces LEFT (toward hero), -1 faces RIGHT (when fleeing!)
    this.body.scale.set(flipX, 1);

    const shadowScale = Math.max(0.55, 1 - lift / 280);
    this.shadow.scale.set(shadowScale, shadowScale * 0.9);
    this.shadow.alpha = 0.56 * shadowScale;

    // Subtle variant ground aura
    this.auraGlow.clear();
    const auraPulse = 0.85 + Math.sin(time * 5.0) * 0.15;
    this.auraGlow
      .ellipse(0, -6, 68 * v.scale * auraPulse, 14 * v.scale)
      .fill({ color: v.auraColor, alpha: 0.18 });

    const hipX = 0;
    const hipY = (-122 + p.crouch) * S;
    const leanRad = -p.torsoLean * D; // positive torsoLean leans LEFT toward hero
    const shX = hipX + Math.sin(leanRad) * 90 * S;
    const shY = hipY - Math.cos(leanRad) * 90 * S;
    const neckX = hipX + Math.sin(leanRad) * 104 * S;
    const neckY = hipY - Math.cos(leanRad) * 104 * S;

    // 1. Billowing Cape
    this.capePlane.mesh.position.set(shX + 16 * S * spread, shY + 4 * S);
    this.capePlane.mesh.rotation = leanRad * 0.45;
    const capeWind = Math.max(-1.8, Math.min(1.8, -vx / 260)) + 0.35;
    deformCape(this.capePlane, time, capeWind, p.capeWave || 0.9, leanRad, 1);

    // 2. Pelvis + Deforming Ribcage + Optional Chestplate + Optional Belt
    this.pelvisSprite.position.set(hipX, hipY - 2 * S);
    this.pelvisSprite.rotation = leanRad * 0.35;

    this.ribcagePlane.mesh.position.set(hipX, hipY + 4 * S);
    this.ribcagePlane.mesh.rotation = leanRad * 0.55;
    deformTorso(this.ribcagePlane, leanRad * 0.65, enemyState.squashX ?? 1, enemyState.stretchY ?? 1);

    if (this.chestplatePlane) {
      this.chestplatePlane.mesh.position.set(hipX, hipY + 8 * S);
      this.chestplatePlane.mesh.rotation = leanRad * 0.55;
      deformTorso(this.chestplatePlane, leanRad * 0.65, enemyState.squashX ?? 1, enemyState.stretchY ?? 1);
    }
    if (this.beltSprite) {
      this.beltSprite.position.set(hipX + Math.sin(leanRad) * 4 * S, hipY - 4 * S);
      this.beltSprite.rotation = leanRad * 0.42;
    }

    // 3. Head
    const headRot = (-p.torsoLean * 0.25 - p.headTilt) * D;
    this.headSprite.position.set(neckX - 4 * S, neckY + 6 * S);
    this.headSprite.rotation = headRot;

    // 4. Legs with 2-Bone IK + Flat-Planted Feet
    const L1 = 58 * S;
    const L2 = 56 * S;
    const footSoleOffset = 18 * S;
    const updateLeg = (thighPlane, shinPlane, footSprite, thighDeg, shinDeg, hipOffX) => {
      const hx = hipX + hipOffX * S * spread;
      const hy = hipY + 10 * S;
      let tDeg = thighDeg;
      let sDeg = shinDeg;
      let [kx, ky, tRot] = limbEndLeft(hx, hy, tDeg, L1);
      let [ax, ay, sRot] = limbEndLeft(kx, ky, tDeg - sDeg, L2);

      if (lift < 4 && Math.abs(ay - (-footSoleOffset)) > 1.5) {
        const ik = solveTwoBoneIK(-hx, hy, L1, L2, -ax, -footSoleOffset, 1);
        tDeg = ik.upperDeg;
        sDeg = ik.lowerBendDeg;
        [kx, ky, tRot] = limbEndLeft(hx, hy, tDeg, L1);
        [ax, ay, sRot] = limbEndLeft(kx, ky, tDeg - sDeg, L2);
      }

      thighPlane.mesh.position.set(hx, hy);
      thighPlane.mesh.rotation = tRot;
      deformLimb(thighPlane, -Math.sin(sDeg * D) * 2.0 * S, 1);

      shinPlane.mesh.position.set(kx, ky);
      shinPlane.mesh.rotation = sRot;

      footSprite.position.set(ax, ay);
      const groundedFoot = lift < 4 && ay > -footSoleOffset - 10 * S;
      footSprite.rotation = groundedFoot ? 0 : sRot * 0.4;
      return { hx, hy, kx, ky, tRot, sRot };
    };

    const fLeg = updateLeg(this.farThigh, this.farShin, this.farFoot, p.thighF, p.shinF, -14);
    const nLeg = updateLeg(this.nearThigh, this.nearShin, this.nearFoot, p.thighN, p.shinN, 14);

    // 5. Far/Weapon Arm + Bony Hand + Variant Weapon + Far Pauldron
    const fShX = shX - 18 * S * spread;
    const fShY = shY + 6 * S;
    const [fElX, fElY, fUaRot] = limbEndLeft(fShX, fShY, p.wepUA, 48 * S);
    const [fHdX, fHdY, fFaRot] = limbEndLeft(fElX, fElY, p.wepUA + p.wepFA, 46 * S);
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

    const wepAngleRad = (p.wepUA + p.wepFA + p.weapon) * D;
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

  getWorldParts() {
    return this.lastWorldParts || [];
  }
}

