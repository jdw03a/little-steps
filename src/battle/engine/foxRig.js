import { Container, Sprite, Graphics } from "pixi.js";

// Standalone 4-part Fox Companion Rig (body, head, 4 legs, wagging tail)
// Stays comfortably inside camera frame, bounds in to assist on attacks, and cheers on victory!
export class FoxCompanionRig {
  constructor(gearTextures) {
    this.tex = gearTextures;
    this.container = new Container();

    this.shadow = new Graphics();
    this.shadow.ellipse(0, 4, 34, 9).fill({ color: 0x090814, alpha: 0.45 });
    this.container.addChild(this.shadow);

    this.body = new Container();
    this.container.addChild(this.body);

    const makePart = (key, ax, ay, w, h) => {
      const sp = new Sprite(this.tex[key]);
      sp.anchor.set(ax, ay);
      sp.width = w;
      sp.height = h;
      return sp;
    };

    // Draw order: far legs -> tail -> body -> near legs -> head
    this.farBackLeg  = makePart("fox_leg", 0.5, 0.12, 16, 32);
    this.farFrontLeg = makePart("fox_leg", 0.5, 0.12, 16, 32);
    this.tailSprite  = makePart("fox_tail", 0.88, 0.50, 56, 38);
    this.bodySprite  = makePart("fox_body", 0.50, 0.50, 68, 42);
    this.nearBackLeg  = makePart("fox_leg", 0.5, 0.12, 17, 34);
    this.nearFrontLeg = makePart("fox_leg", 0.5, 0.12, 17, 34);
    this.headSprite  = makePart("fox_head", 0.40, 0.78, 52, 60);

    this.farBackLeg.tint = 0xd9c2b2;
    this.farFrontLeg.tint = 0xd9c2b2;

    this.body.addChild(
      this.farBackLeg, this.farFrontLeg,
      this.tailSprite, this.bodySprite,
      this.nearBackLeg, this.nearFrontLeg,
      this.headSprite
    );

    this.x = 260;
    this.y = 0;
  }

  reset(x = 260) {
    this.x = x;
    this.y = 0;
    this.container.visible = true;
  }

  update(foxState, groundY, time, dt) {
    if (!foxState || !foxState.visible) {
      this.container.visible = false;
      return;
    }
    this.container.visible = true;
    const targetX = Math.max(150, Math.min(1120, foxState.x));
    const lerpK = Math.min(1, dt * 11);
    this.x += (targetX - this.x) * lerpK;

    const mode = foxState.mode || "follow"; // "follow" | "assist" | "cheer" | "retreat"
    const speed = Math.abs(targetX - this.x);
    const isMoving = speed > 6 || mode === "assist" || mode === "retreat";

    let hopY = 0;
    let bodyPitch = 0;
    let headPitch = 0;
    let tailWag = Math.sin(time * 8.5) * 0.22;
    let legSwing = 0;

    if (mode === "assist") {
      hopY = Math.abs(Math.sin(time * 12)) * 34 + (foxState.lift || 0);
      bodyPitch = -0.18;
      headPitch = 0.08;
      tailWag = Math.sin(time * 16) * 0.38;
      legSwing = Math.sin(time * 18) * 0.65;
    } else if (mode === "cheer") {
      hopY = Math.abs(Math.sin(time * 9.5)) * 28;
      bodyPitch = -0.14 * Math.sin(time * 9.5);
      headPitch = -0.16;
      tailWag = Math.sin(time * 18) * 0.45;
      legSwing = Math.sin(time * 9.5) * 0.35;
    } else if (isMoving) {
      hopY = Math.abs(Math.sin(time * 14)) * 10;
      bodyPitch = -0.05;
      legSwing = Math.sin(time * 14) * 0.55;
      tailWag = Math.sin(time * 11) * 0.28;
    } else {
      hopY = Math.sin(time * 4.2) * 2.5;
      headPitch = Math.sin(time * 3.1) * 0.06;
    }

    this.container.position.set(this.x, groundY);
    this.body.position.set(0, -34 - hopY);
    this.body.rotation = bodyPitch;

    this.bodySprite.position.set(0, 0);
    this.headSprite.position.set(22, -6);
    this.headSprite.rotation = headPitch - bodyPitch * 0.4;

    this.tailSprite.position.set(-28, -4);
    this.tailSprite.rotation = -0.18 + tailWag;

    this.farBackLeg.position.set(-20, 8);
    this.farBackLeg.rotation = -legSwing * 0.85;
    this.nearBackLeg.position.set(-14, 10);
    this.nearBackLeg.rotation = legSwing * 0.85;

    this.farFrontLeg.position.set(14, 8);
    this.farFrontLeg.rotation = legSwing;
    this.nearFrontLeg.position.set(20, 10);
    this.nearFrontLeg.rotation = -legSwing;

    const shScale = Math.max(0.45, 1 - hopY / 160);
    this.shadow.scale.set(shScale, shScale);
    this.shadow.alpha = 0.45 * shScale;
  }
}
