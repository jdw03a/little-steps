import { MeshPlane,  Container, Graphics, MeshRope, Point, ColorMatrixFilter  } from "pixi.js"; 
import { Skeleton, solveTwoBoneIK, VerletChain } from "./skeleton.js";
import { D, applyWhiteFlash, getAtlasRects, sliceAtlas, sizeByHeight, makeSprite, createDeformablePlane, deformTorso, deformLimb, deformCape, limbEndRight } from "./meshRig.js";

export class HeroRig {
  constructor(heroTex, heroAtlas, gearTex = null, gearAtlas = null, stageScale = 1.3333, initialGear = "oak_sword") {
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
    this.shadow.ellipse(0, 0, 74, 17).fill({ color: 0x080b14, alpha: 0.52 });
    this.shadow.ellipse(0, 0, 46, 9).fill({ color: 0x04060b, alpha: 0.34 });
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
      this.rimLight
    );

    this.flashFilter = new ColorMatrixFilter();
    this.prevX = null;
    this.prevLift = 0;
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
    this.shadow.alpha = 0.54 * shadowScale;

    const hipX = 0;
    const hipY = (-96 + p.crouch) * S;
    const leanRad = p.torsoLean * D;
    const shX = hipX + Math.sin(leanRad) * 74 * S;
    const shY = hipY - Math.cos(leanRad) * 74 * S;
    const neckX = hipX + Math.sin(leanRad) * 86 * S;
    const neckY = hipY - Math.cos(leanRad) * 86 * S;

    // 1. Deforming Cape behind shoulders
    this.capePlane.mesh.position.set(shX - 10 * S, shY + 2 * S);
    this.capePlane.mesh.rotation = leanRad * 0.55;
    const capeWind = Math.max(-2.0, Math.min(2.0, -vx / 280)) - 0.3;
    deformCape(this.capePlane, time, capeWind, p.scarfWave || 0.8, leanRad, -1);
    if (this.starCloakPlane && this.starCloakPlane.mesh.visible) {
      this.starCloakPlane.mesh.position.set(shX - 11 * S, shY + 2 * S);
      this.starCloakPlane.mesh.rotation = leanRad * 0.55;
      deformCape(this.starCloakPlane, time, capeWind * 1.15, (p.scarfWave || 0.8) * 1.12, leanRad, -1);
    }

    // 2. Pelvis + Deforming Torso + Belt
    this.pelvisSprite.position.set(hipX, hipY - 4 * S);
    this.pelvisSprite.rotation = leanRad * 0.35;

    this.torsoPlane.mesh.position.set(hipX, hipY + 4 * S);
    this.torsoPlane.mesh.rotation = leanRad * 0.55;
    deformTorso(this.torsoPlane, leanRad * 0.65, squashX, stretchY);

    this.beltSprite.position.set(hipX + Math.sin(leanRad) * 6 * S, hipY - 6 * S);
    this.beltSprite.rotation = leanRad * 0.45;

    // 3. Head + Bouncing Cap + Scarf Collar
    const headRot = (p.torsoLean * 0.32 + p.headTilt) * D;
    this.headGroup.position.set(neckX + 4 * S, neckY + 8 * S);
    this.headGroup.rotation = headRot;
    // Cap sits snugly on top of head with subtle inertial bounce!
    const capLagY = Math.max(-5, Math.min(5, vy * 0.008)) * S;
    this.capSprite.position.set(-4 * S, -50 * S + capLagY);
    this.capSprite.rotation = -0.05 + Math.max(-0.08, Math.min(0.08, -vx * 0.00018));

    this.collarSprite.position.set(neckX + 1 * S, neckY + 21 * S);
    this.collarSprite.rotation = leanRad * 0.48;

    // 4. Verlet Scarf Tail (pinned at neck collar, damped cleanly & constrained behind shoulders)
    const scarfAnchorX = neckX - 12 * S;
    const scarfAnchorY = neckY + 18 * S;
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
    this.scarfHolder.position.set(scarfAnchorX, scarfAnchorY);
    const invS = 1 / this.scarfScale;
    for (let i = 0; i < this.scarfPoints.length; i++) {
      this.scarfPoints[i].set(
        (this.scarfChain.pts[i].x - scarfAnchorX) * invS,
        (this.scarfChain.pts[i].y - scarfAnchorY) * invS
      );
    }

    // 5. Legs with 2-Bone Analytical IK & flat-planted separate feet
    const L1 = 44 * S;
    const L2 = 42 * S;
    const footSoleOffset = 18 * S;
    const updateLeg = (thighPlane, shinPlane, footSprite, thighDeg, shinDeg, hipOffX, isGroundedPose) => {
      const hx = hipX + hipOffX * S;
      const hy = hipY + 8 * S;
      let tDeg = thighDeg;
      let sDeg = shinDeg;
      let [kx, ky, tRot] = limbEndRight(hx, hy, tDeg, L1);
      let [ax, ay, sRot] = limbEndRight(kx, ky, tDeg - sDeg, L2);

      // Analytical 2-Bone IK ground lock when standing/lunging
      if (lift < 4 && isGroundedPose && Math.abs(ay - (-footSoleOffset)) > 1.5) {
        const targetX = ax;
        const targetY = -footSoleOffset;
        const ik = solveTwoBoneIK(hx, hy, L1, L2, targetX, targetY, 1);
        tDeg = ik.upperDeg;
        sDeg = ik.lowerBendDeg;
        [kx, ky, tRot] = limbEndRight(hx, hy, tDeg, L1);
        [ax, ay, sRot] = limbEndRight(kx, ky, tDeg - sDeg, L2);
      }

      thighPlane.mesh.position.set(hx, hy);
      thighPlane.mesh.rotation = tRot;
      deformLimb(thighPlane, Math.sin(sDeg * D) * 2.5 * S, 1);

      shinPlane.mesh.position.set(kx, ky);
      shinPlane.mesh.rotation = sRot;
      deformLimb(shinPlane, -Math.sin(sDeg * D) * 1.5 * S, 1);

      footSprite.position.set(ax, ay);
      // Keep foot flat on ground when grounded, otherwise follow shin lightly
      const groundedFoot = lift < 4 && ay > -footSoleOffset - 10 * S;
      footSprite.rotation = groundedFoot ? 0 : sRot * 0.45;
    };

    const groundedPose = p.crouch < 56;
    updateLeg(this.farThigh, this.farShin, this.farFoot, p.thighF, p.shinF, 12, groundedPose);
    updateLeg(this.nearThigh, this.nearShin, this.nearFoot, p.thighN, p.shinN, -12, groundedPose);

    // 6. Far/RIGHT Arm + Gloved Hand + Oak Sword
    const fShX = shX + 12 * S;
    const fShY = shY + 6 * S;
    const [fElX, fElY, fUaRot] = limbEndRight(fShX, fShY, p.swordUA, 36 * S);
    const [fHdX, fHdY, fFaRot] = limbEndRight(fElX, fElY, p.swordUA + p.swordFA, 36 * S);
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

    applyWhiteFlash(this.flashFilter, this.body, heroState.flash);
  }
}
