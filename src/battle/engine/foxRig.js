import { Container, Sprite, Graphics } from "pixi.js";

// Standalone 4-part Fox Companion Rig (body, head, 4 legs, wagging tail)
//
// FOX MOTION MODEL (independent companion):
// Choreography only emits a fox *intent* ({ mode, heroX, enemyX, assistU, heroHitAge, seed }).
// This rig integrates the fox's own motion on a fixed 1/120 s clock:
//   - follow: under-damped spring (~0.3 s lag, slight overshoot) toward a wandering spot
//             80-140 px behind the hero (deterministic noise from seed), plus idle shifts.
//   - hero hit: fox holds its ground (not knocked back with the hero) and flinches / yips
//             ~0.22 s later, then resumes following.
//   - assist: launches from wherever the fox currently is, bounds toward the enemy side
//             (kept clear of the hero), then hands back to the spring to trot home.
//   - cheer: picks a spot near the hero and hops there on its own.
//   - retreat: waits a beat, then scampers left on its own path.
// Facing changes use a quick crouch-and-squash turn (never a flat scaleX cutout flip).

const FIXED_DT = 1 / 120;
const moving0 = (sp) => Math.abs(sp) > 22;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };

function hash2(seed, i) {
  let h = (seed ^ Math.imul(i | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(seed, t, period) {
  const x = t / period;
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash2(seed, i), hash2(seed, i + 1), u);
}

export class FoxCompanionRig {
  constructor(gearTextures, options = {}) {
    this.tex = gearTextures;
    this.enhanced = Boolean(options.enhanced);
    this.container = new Container();

    this.shadow = new Graphics();
    if (this.enhanced) {
      this.shadow.ellipse(0, 3, 28, 6.5).fill({ color: 0x04060c, alpha: 0.62 });
    } else {
      this.shadow.ellipse(0, 4, 34, 9).fill({ color: 0x090814, alpha: 0.45 });
    }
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

    this.reset();
  }

  reset(x = 260) {
    this.sim = null;
    this.x = x;
    this.y = 0;
    this.container.visible = true;
  }

  // Live e72cc88 follow: lerp toward the choreography x so Story Woods and Puzzle Peaks stay unchanged.
  update(foxState, groundY, time, dt) {
    if (!foxState || !foxState.visible) {
      this.container.visible = false;
      return;
    }
    this.container.visible = true;
    const targetX = Math.max(150, Math.min(1120, foxState.x));
    const lerpK = Math.min(1, dt * 11);
    this.x += (targetX - this.x) * lerpK;

    const mode = foxState.mode || "follow";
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

  // Integrate from realT = 0 up to realT in fixed steps, sampling intents through the evaluator.
  // If time moves backwards, re-simulate from the start, so any stepping pattern is deterministic.
  sync(realT, evaluator, groundY) {
    if (!this.sim || realT < this.sim.realT - 1e-6) this._initSim(evaluator);
    const sim = this.sim;
    let guard = 0;
    while (sim.realT + FIXED_DT <= realT + 1e-9 && guard++ < 20000) {
      sim.realT += FIXED_DT;
      this._step(evaluator(sim.realT), FIXED_DT);
    }
    const st = evaluator(realT);
    this._render(st, groundY);
  }

  _initSim(evaluator) {
    const st0 = evaluator(0);
    const f = st0.fox || {};
    const heroX = f.heroX ?? 310;
    this.sim = {
      realT: 0, simT: st0.simT ?? 0,
      x: heroX - 112, vx: 0,
      facing: 1, faceScale: 1, turn: null,
      mode: "follow", modeT: 0,
      launchX: 0, launchSimT: 0, assistFromX: 0,
      anchorX: null,
      holdTarget: null, holdUntil: -1,
      flinchAt: -1, lastHitAge: 99,
      stillT: 0, gait: 0,
      retreatStartX: 0,
      seed: f.seed || 7,
      pose: "idle"
    };
  }

  _step(st, dt) {
    const s = this.sim;
    const f = st.fox;
    const simT = st.simT ?? s.simT;
    const h = Math.max(0, simT - s.simT); // 0 during hit-stop
    s.simT = simT;
    if (!f || !f.visible) return;
    const seed = f.seed || s.seed;
    const heroX = f.heroX ?? 400;
    const enemyX = f.enemyX ?? 860;
    const mode = f.mode || "follow";

    if (mode !== s.mode) {
      s.prevMode = s.mode;
      s.mode = mode;
      s.modeT = 0;
      if (mode === "assist") { s.launchX = s.x; s.launchVx = s.vx; }
      if (mode === "cheer") s.anchorX = null;
      if (mode === "retreat") s.retreatStartX = s.x;
    } else {
      s.modeT += h;
    }

    // Hero-hit reaction: hold ground now, flinch a beat later
    const hitAge = f.heroHitAge ?? 99;
    if (hitAge < s.lastHitAge && hitAge < 0.1) {
      s.holdTarget = s.x;
      s.holdUntil = simT + 0.6;
      s.flinchAt = simT + 0.22;
    }
    s.lastHitAge = hitAge;

    const gap = 82 + 58 * vnoise(seed, simT, 2.4);            // ~82..140 px behind hero
    const idleShift = (vnoise(seed ^ 0x51ed, simT, 0.85) - 0.5) * 12;
    let target = heroX - gap + idleShift;
    let k = 44, c = 8.2;                                     // under-damped spring
    let kinematic = null;

    if (mode === "follow") {
      if (simT < s.holdUntil && s.holdTarget != null) {
        target = s.holdTarget;
        k = 26; c = 9;
      }
    } else if (mode === "cheer") {
      if (s.anchorX == null) s.anchorX = clamp(s.x, heroX - 150, heroX - 95);
      // drift the anchor only gently if the hero walks away
      const want = clamp(s.anchorX, heroX - 150, heroX - 95);
      s.anchorX = lerp(s.anchorX, want, Math.min(1, h * 1.5));
      target = s.anchorX + (vnoise(seed ^ 0x77, simT, 1.3) - 0.5) * 8;
      k = 36; c = 11;
    } else if (mode === "retreat") {
      const rt = s.modeT - 0.3; // reacts a beat after the hero starts retreating
      if (rt < 0) { target = s.retreatStartX; k = 30; c = 10; }
      else {
        // own path: scampers back (left) on its own, a beat late, keeping its distance
        // behind the retreating hero. The camera makes room on the left (see renderer)
        // so it never has to crowd the hero or leave the frame.
        const own = s.retreatStartX - 60 * (1 - Math.exp(-rt / 0.5));
        target = Math.min(own, heroX - 104);
        k = 60; c = 15;
      }
    } else if (mode === "assist") {
      // Independent forward bound (only fired on fox_combo!): launches from wherever the fox is
      // toward a target spot on the enemy side (with its own spring + real gallop gait), never glued to heroX.
      const u = clamp(f.assistU ?? 0, 0, 1);
      if (s.assistTargetX == null || s.modeT < 0.02) {
        s.assistTargetX = clamp(enemyX - 185, s.launchX + 90, enemyX - 155);
      }
      target = u < 0.72 ? s.assistTargetX : (heroX - 115);
      k = 86; c = 11.5;
    }

    const prevX = s.x;
    if (h > 0) {
      if (kinematic != null) {
        s.x = kinematic;
        s.vx = (s.x - prevX) / h;
      } else {
        // separation: never crowd the hero's back / shield
        const minSep = 84;
        if (heroX - target < minSep && mode !== "retreat" && !(mode === "follow" && simT < s.holdUntil)) target = heroX - minSep;
        if (heroX - s.x < minSep && mode !== "retreat") {
          // hero is backing into the fox: scamper left out of the way at its own pace
          target = Math.min(target, heroX - minSep - 6);
          k = Math.max(k, 120); c = Math.max(c, 20);
        }
        const ax = k * (target - s.x) - c * s.vx;
        s.vx += ax * h;
        s.vx = clamp(s.vx, -520, 520);
        s.x += s.vx * h;
        if (heroX - s.x < 66) {
          // hard floor so bodies never merge; moves at most ~900 px/s (no teleport)
          const push = 66 - (heroX - s.x);
          s.x -= Math.min(push, 900 * h);
          if (s.vx > 0) s.vx = 0;
        }
      }
    }

    // world bounds (frame safety); renderer may tighten via keepInFrame
    s.x = clamp(s.x, 70, 1180);

    const speed = h > 0 ? (s.x - prevX) / h : 0;
    s.speed = speed;
    if (Math.abs(speed) > 10) {
      s.gait += Math.abs(s.x - prevX) / 28 * Math.PI; // stride locked to distance: no sliding
      s.stillT = 0;
    } else {
      s.stillT += h;
    }

    // facing, with hysteresis so the fox never flip-flops while drifting slowly:
    // it turns left only while clearly trotting left, and turns back to the enemy only
    // once it has stopped going left for a moment.
    let wantFace = s.facing;
    if (speed < -60) { s.leftT = (s.leftT || 0) + h; } else { s.leftT = 0; }
    if (speed > -25) { s.notLeftT = (s.notLeftT || 0) + h; } else { s.notLeftT = 0; }
    if (s.leftT > 0.1) wantFace = -1;
    else if (s.notLeftT > 0.25) wantFace = 1;
    if (mode === "retreat") wantFace = (Math.abs(speed) < 12 && s.modeT > 1.6) ? 1 : -1; // runs back left, then looks after the hero
    if (mode === "assist" || mode === "cheer") wantFace = 1;
    s.sinceTurn = (s.sinceTurn ?? 9) + h;
    const urgent = mode === "assist" || mode === "cheer";
    if (wantFace !== s.facing && !s.turn && s.sinceTurn < 0.45 && !urgent) wantFace = s.facing;
    if (wantFace !== s.facing && !s.turn) s.turn = { t: 0, to: wantFace };
    if (s.turn) {
      s.turn.t += h;
      const q = s.turn.t / 0.16;
      if (q >= 0.5 && s.facing !== s.turn.to) s.facing = s.turn.to;
      // squash down to 0.7 at midpoint, never to zero
      s.faceScale = q < 1 ? 1 - 0.3 * Math.sin(Math.PI * clamp(q, 0, 1)) : 1;
      s.turnQ = clamp(q, 0, 1);
      if (q >= 1) { s.turn = null; s.faceScale = 1; s.turnQ = 0; s.sinceTurn = 0; }
    } else {
      s.faceScale = 1; s.turnQ = 0;
    }

    s.simTimeForPose = simT;
    s.heroX = heroX;
    s.flinch = s.flinchAt >= 0 && simT >= s.flinchAt && simT < s.flinchAt + 0.38 ? (simT - s.flinchAt) / 0.38 : -1;
    s.assistU = mode === "assist" ? clamp(f.assistU ?? 0, 0, 1) : -1;
  }

  _render(st, groundY) {
    const f = st.fox;
    if (!f || !f.visible || !this.sim) {
      this.container.visible = false;
      return;
    }
    this.container.visible = true;
    const s = this.sim;
    const time = s.simT;
    const mode = s.mode;
    const speed = Math.abs(s.speed || 0);
    const moving = speed > 10;

    let hopY = 0, bodyPitch = 0, headPitch = 0, crouch = 0;
    let tailWag = Math.sin(time * 8.5) * 0.22;
    let legSwing = 0;
    let sit = 0;

    if (mode === "assist") {
      const u = Math.max(0, s.assistU);
      const g = Math.sin(s.gait * 1.35);
      hopY = Math.sin(u * Math.PI) * 34 + Math.abs(g) * 6;
      bodyPitch = -0.18 * Math.cos(u * Math.PI);
      headPitch = 0.08;
      tailWag = Math.sin(time * 16) * 0.38;
      legSwing = g * 0.72; // energetic bounding gallop legs!
    } else if (s.flinch >= 0) {
      const q = s.flinch;
      hopY = Math.sin(q * Math.PI) * 16;
      crouch = Math.sin(q * Math.PI) * 5;
      bodyPitch = -0.12 * Math.sin(q * Math.PI);
      headPitch = -0.28 * Math.sin(q * Math.PI); // head snaps up: startled yip
      tailWag = Math.sin(time * 22) * 0.3;
    } else if (mode === "cheer") {
      hopY = Math.abs(Math.sin(time * 9.5)) * 26;
      bodyPitch = -0.14 * Math.sin(time * 9.5);
      headPitch = -0.16;
      tailWag = Math.sin(time * 18) * 0.45;
      legSwing = Math.sin(time * 9.5) * 0.35;
    } else if (moving) {
      const g = Math.sin(s.gait);
      hopY = Math.abs(Math.sin(s.gait)) * (mode === "retreat" ? 12 : 8);
      bodyPitch = s.facing * -0.05;
      legSwing = g * 0.6;
      tailWag = Math.sin(s.gait * 0.5) * 0.28;
    } else if (s.stillT > 1.3 && mode === "follow") {
      // sit
      sit = smooth((s.stillT - 1.3) / 0.35);
      hopY = Math.sin(time * 3.2) * 1.2 - sit * 6;
      headPitch = Math.sin(time * 2.3) * 0.05 - sit * 0.05;
      tailWag = Math.sin(time * 5) * 0.3;
    } else {
      // idle / alert
      const alert = (f.heroHitAge ?? 99) < 1.2;
      hopY = Math.sin(time * 4.2) * 2.2;
      headPitch = alert ? -0.18 + Math.sin(time * 6) * 0.03 : Math.sin(time * 3.1) * 0.06;
      tailWag = Math.sin(time * (alert ? 12 : 8.5)) * 0.22;
    }

    // turn: crouch + small hop while squashing (no flat cutout)
    if (s.turn) {
      const q = s.turnQ;
      crouch += Math.sin(q * Math.PI) * 6;
      hopY += Math.sin(q * Math.PI) * 7;
    }

    const face = s.facing;
    this.x = s.x;
    this.container.position.set(s.x, groundY);
    this.container.scale.set(1, 1);
    this.body.scale.set(face * s.faceScale, 1 + (1 - s.faceScale) * 0.25);
    this.body.position.set(0, -34 - hopY + crouch);
    this.body.rotation = face * bodyPitch;

    this.bodySprite.position.set(0, 0);
    this.headSprite.position.set(22, -6 + sit * 4);
    this.headSprite.rotation = headPitch - bodyPitch * 0.4;

    this.tailSprite.position.set(-28, -4 - sit * 2);
    this.tailSprite.rotation = -0.18 + tailWag - sit * 0.5;

    this.farBackLeg.position.set(-20, 8);
    this.farBackLeg.rotation = -legSwing * 0.85 - sit * 1.1;
    this.nearBackLeg.position.set(-14, 10);
    this.nearBackLeg.rotation = legSwing * 0.85 - sit * 1.1;

    this.farFrontLeg.position.set(14, 8);
    this.farFrontLeg.rotation = legSwing;
    this.nearFrontLeg.position.set(20, 10);
    this.nearFrontLeg.rotation = -legSwing;

    const shScale = Math.max(0.45, 1 - hopY / 160);
    this.shadow.scale.set(shScale, shScale);
    this.shadow.alpha = 0.78 * shScale;
  }

  // Keep the whole fox (tail to nose) inside the visible world rect.
  keepInFrame(left, right) {
    if (!this.sim || !this.container.visible) return;
    const s = this.sim;
    // facing-independent margins: a margin that changes with facing made the fox snap
    // sideways by ~18 px on every turn.
    const minX = left + 86;
    const maxX = right - 84;
    if (s.x < minX) { s.x = minX; if (s.vx < 0) s.vx = 0; }
    if (s.x > maxX) { s.x = maxX; if (s.vx > 0) s.vx = 0; }
    this.x = s.x;
    this.container.position.x = s.x;
  }
}
