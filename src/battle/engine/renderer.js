import { Application, Assets, Container, Sprite, Graphics, Text, TextStyle } from "pixi.js";
import SKINS from "./data/skins.json";
import { BattleCamera, STAGE_W, STAGE_H } from "./camera.js";
import { BattleAudioPlayer } from "./audioPlayer.js";
import { createVfxTextures, SlashTrail, ParticleSystem, BoneShatterSystem, WraithDissolveSystem, GroundCrackLayer, RubbleSystem } from "./vfx.js";
import { isEnhancedPath } from "./enhanced.js";
import { HeroRig } from "./heroRig.js";
import { FoxCompanionRig } from "./foxRig.js";
import { SkeletonRig } from "./skeletonRig.js";
import { WraithRig } from "./wraithRig.js";
import { TrollRig } from "./trollRig.js";
import { sliceAtlas } from "./meshRig.js";
import {
  HERO_POSES, WRAITH_POSES, TROLL_POSES,
  WRAITH_PREVIEW_DURATION, evalWraithPreview,
  TROLL_PREVIEW_DURATION, evalTrollPreview,
  GEAR_SHOWCASE_DURATION, evalGearShowcase,
  TROLL_BOULDER_DEMO_DURATION, evalTrollBoulderDemo,
  generateFight
} from "./choreography.js";

export const GROUND_Y = 584;

// Per-background ground line (world units). The old GROUND_Y = 584 landed on the back
// ledge / balustrade of each backdrop; these sit on the middle-front of the paved floor.
export const GROUND_Y_BY_PATH = {
  "number-wilds": 672,
  "story-woods": 676,
  "puzzle-peaks": 672
};
export function groundYForPath(pathId) {
  return GROUND_Y_BY_PATH[pathId] ?? GROUND_Y;
}

export function isWebGLAvailable() {
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

async function loadTextureWithFallback(baseUrl, webpRel, jpgRel) {
  const prefix = baseUrl ? baseUrl.replace(/\/$/, "") + "/" : "";
  try {
    return await Assets.load(prefix + webpRel);
  } catch {
    return await Assets.load(prefix + jpgRel);
  }
}

async function loadAtlas(baseUrl, relBase) {
  const prefix = baseUrl ? baseUrl.replace(/\/$/, "") + "/" : "";
  const [tex, json] = await Promise.all([
    Assets.load(prefix + relBase + ".png"),
    fetch(prefix + relBase + ".json").then((r) => r.json())
  ]);
  return { tex, json };
}

function createBackdrop(bgTex, theme, glowTex, groundY = GROUND_Y) {
  const root = new Container();
  const farLayer = new Container();
  const bg = new Sprite(bgTex);
  bg.anchor.set(0.5);
  bg.position.set(STAGE_W / 2, STAGE_H / 2);
  bg.width = STAGE_W * 1.34;
  bg.height = STAGE_H * 1.34;
  farLayer.addChild(bg);
  root.addChild(farLayer);

  const makeGlow = (x, y, sz, color, alpha) => {
    const sp = new Sprite(glowTex);
    sp.anchor.set(0.5); sp.position.set(x, y); sp.width = sz; sp.height = sz;
    sp.tint = color; sp.alpha = alpha; sp.blendMode = "add";
    return sp;
  };
  const glows = [];
  if (theme === "woods") {
    glows.push(makeGlow(STAGE_W * 0.58, 120, 480, 0x62d4ff, 0.14));
    glows.push(makeGlow(235, 390, 240, 0xffb84d, 0.22));
    glows.push(makeGlow(1055, 390, 240, 0xffb84d, 0.22));
  } else if (theme === "crypt") {
    glows.push(makeGlow(240, 360, 260, 0xffa63d, 0.24));
    glows.push(makeGlow(1040, 360, 260, 0xffa63d, 0.24));
  }
  for (const g of glows) farLayer.addChild(g);

  const floorGlow = makeGlow(640, groundY + 6, 260, 0xf5b82e, 0);
  floorGlow.height = 68;
  root.addChild(floorGlow);

  root.updateParallax = (time, camFocusX, impactAlpha = 0, impactX = 640) => {
    const pan = camFocusX - STAGE_W / 2;
    farLayer.x = pan * 0.65;
    const flick = 0.88 + Math.sin(time * 9.2) * 0.08 + Math.cos(time * 15.1) * 0.04;
    for (let i = 0; i < glows.length; i++) glows[i].alpha = (theme === "woods" && i === 0 ? 0.14 : 0.22) * flick;
    floorGlow.position.set(impactX, groundY + 6);
    floorGlow.alpha = impactAlpha > 0.02 ? impactAlpha * 0.34 : 0;
  };
  return root;
}

export async function createBattleSession(container, config = {}) {
  const baseUrl = config.assetBaseUrl ?? ".";
  const mode = config.mode || "generated"; // "generated" | "wraith-preview" | "troll-preview" | "gear-showcase" | "troll-lineup"
  const reducedMotion = Boolean(config.reducedMotion);
  const headless = Boolean(config.headless);

  // Determine fight spec
  let fightSpec = null;
  let pathId = config.path || "number-wilds";
  let gearId = config.gear || "oak_sword";
  let variantId = config.variant || null;
  let duration = 18.0;
  let evaluator = null;

  if (mode === "wraith-preview") {
    pathId = "story-woods"; gearId = "oak_sword"; variantId = "lantern";
    duration = WRAITH_PREVIEW_DURATION;
    evaluator = (t) => evalWraithPreview(t, reducedMotion);
  } else if (mode === "troll-preview") {
    pathId = "puzzle-peaks"; gearId = "oak_sword"; variantId = "crag";
    duration = TROLL_PREVIEW_DURATION;
    evaluator = (t) => evalTrollPreview(t, reducedMotion);
  } else if (mode === "gear-showcase") {
    pathId = "number-wilds"; variantId = "ember";
    duration = GEAR_SHOWCASE_DURATION;
    evaluator = (t) => evalGearShowcase(t, gearId);
  } else if (mode === "troll-boulder-demo") {
    pathId = "puzzle-peaks"; gearId = "crystal_staff"; variantId = "crag";
    duration = TROLL_BOULDER_DEMO_DURATION;
    evaluator = (t) => evalTrollBoulderDemo(t, reducedMotion);
  } else if (mode === "troll-lineup") {
    pathId = "puzzle-peaks"; gearId = "oak_sword"; variantId = "mountain";
    duration = 0.1;
  } else {
    fightSpec = generateFight({ ...config, reducedMotion });
    pathId = fightSpec.config.path;
    gearId = fightSpec.config.gear;
    variantId = fightSpec.config.variant;
    duration = fightSpec.duration;
    evaluator = fightSpec.evaluate;
  }

  const pathDef = SKINS.paths[pathId] || SKINS.paths["number-wilds"];
  const familyId = pathDef.family;
  const famDef = SKINS.families[familyId];
  const enhanced = mode === "troll-boulder-demo" || isEnhancedPath(pathId, Boolean(config.forceEnhanced));

  const app = new Application();
  await app.init({
    width: STAGE_W,
    height: STAGE_H,
    background: 0x0b0e18,
    antialias: true,
    resolution: 1,
    preference: "webgl",
    autoStart: !headless,
    preserveDrawingBuffer: headless
  });

  // Fit responsive canvas inside container
  app.canvas.style.width = "100%";
  app.canvas.style.height = "100%";
  app.canvas.style.objectFit = "contain";
  app.canvas.style.display = "block";
  container.innerHTML = "";
  container.appendChild(app.canvas);

  const prefixUrl = baseUrl ? baseUrl.replace(/\/$/, "") + "/" : "";
  const [bgTex, heroAt, gearAt, enemyAt, boulderTex] = await Promise.all([
    loadTextureWithFallback(baseUrl, pathDef.bgWebp, pathDef.bgJpg),
    loadAtlas(baseUrl, "assets/atlases/hero-atlas-v2"),
    loadAtlas(baseUrl, "assets/atlases/gear-atlas"),
    loadAtlas(baseUrl, famDef.atlas),
    (familyId === "troll" && enhanced) ? Assets.load(prefixUrl + "assets/props/troll-boulder.png").catch(() => null) : Promise.resolve(null)
  ]);

  const gearTextures = sliceAtlas(gearAt.tex, gearAt.json);
  const vfxTex = createVfxTextures(app.renderer);
  const audio = new BattleAudioPlayer({ baseUrl, muted: headless || Boolean(config.muted) });

  // LINEUP STILL MODE (for Fix e verification: troll-lineup.png)
  if (mode === "troll-lineup") {
    const bg = createBackdrop(bgTex, "peaks", vfxTex.glow, groundYForPath("puzzle-peaks"));
    bg.updateParallax(0, STAGE_W / 2, 0);
    app.stage.addChild(bg);

    const title = new Text({
      text: "MOSSY CRAG TROLL FAMILY — TRUE-SCALE LINEUP",
      style: new TextStyle({ fontFamily: "system-ui, sans-serif", fontSize: 30, fontWeight: "900", fill: 0xfff4e5, dropShadow: { color: 0x000000, distance: 3, blur: 6 } })
    });
    title.anchor.set(0.5, 0); title.position.set(STAGE_W / 2, 20);
    const sub = new Text({
      text: "Puzzle Peaks • Updated Mountain Troll Dark-Granite Cyan-Vein War-Club",
      style: new TextStyle({ fontFamily: "system-ui, sans-serif", fontSize: 16, fontWeight: "700", fill: 0x7cebff })
    });
    sub.anchor.set(0.5, 0); sub.position.set(STAGE_W / 2, 58);
    app.stage.addChild(title, sub);

    const hero = new HeroRig(heroAt.tex, heroAt.json, gearAt.tex, gearAt.json, 1.02, "oak_sword");
    hero.update({ x: 195, lift: 0, pose: HERO_POSES.idle, flash: 0, shieldGlow: 0 }, 565, 0.4, 1 / 30);
    app.stage.addChild(hero.root);

    const specs = [
      { id: "pebble", x: 455, label: "Pebble Troll", sub: "0.80× Scale", border: 0x2e9e5b, boulder: false },
      { id: "crag", x: 745, label: "Crag Troll", sub: "1.00× Scale", border: 0xe25b12, boulder: true },
      { id: "mountain", x: 1055, label: "Mountain Troll", sub: "1.30× • Granite Cyan Club", border: 0x38e8ff, boulder: false }
    ];
    for (const sp of specs) {
      const rig = new TrollRig(enemyAt.tex, enemyAt.json, vfxTex.glow, 1.02, sp.id);
      rig.update({ x: sp.x, lift: 0, pose: TROLL_POSES.idle, flash: 0, hidden: false, holdingBoulder: sp.boulder }, 565, 1 / 30, 0.4);
      app.stage.addChild(rig.container);
    }

    const cards = [
      { x: 195, title: "Hero (Reference)", sub: "Oak Sword & Buckler • 1.00×", c: 0x2e9e5b },
      { x: 455, title: "Pebble Troll", sub: "Scrappy & Bouncy • 0.80×", c: 0x2e9e5b },
      { x: 745, title: "Crag Troll", sub: "Heavy Boulder-Hurler • 1.00×", c: 0xe25b12 },
      { x: 1055, title: "Mountain Troll", sub: "Dark-Granite Cyan Club • 1.30×", c: 0x38e8ff }
    ];
    for (const cd of cards) {
      const g = new Graphics();
      g.roundRect(cd.x - 125, 594, 250, 68, 12).fill({ color: 0x101624, alpha: 0.88 }).stroke({ color: cd.c, width: 2.5 });
      app.stage.addChild(g);
      const t1 = new Text({ text: cd.title, style: new TextStyle({ fontFamily: "system-ui, sans-serif", fontSize: 18, fontWeight: "800", fill: 0xfff4e5 }) });
      t1.anchor.set(0.5, 0); t1.position.set(cd.x, 604);
      const t2 = new Text({ text: cd.sub, style: new TextStyle({ fontFamily: "system-ui, sans-serif", fontSize: 13, fontWeight: "600", fill: cd.c }) });
      t2.anchor.set(0.5, 0); t2.position.set(cd.x, 632);
      app.stage.addChild(t1, t2);
    }
    app.renderer.render(app.stage);
    return {
      duration: 0.1,
      stepTo: () => app.render(),
      reset: () => {},
      getAudioLog: () => [],
      destroy: () => app.destroy(true)
    };
  }

  // BATTLE WORLD
  const world = new Container();
  app.stage.addChild(world);

  const GROUND = enhanced ? groundYForPath(pathId) : GROUND_Y;
  const GROUND_DY = GROUND - GROUND_Y;
  const backdrop = createBackdrop(bgTex, pathDef.theme, vfxTex.glow, GROUND);
  const heroRig = new HeroRig(heroAt.tex, heroAt.json, gearAt.tex, gearAt.json, 1.3333, gearId, { enhanced });
  const foxRig = new FoxCompanionRig(gearTextures, { enhanced });
  let enemyRig;
  if (familyId === "wraith") enemyRig = new WraithRig(enemyAt.tex, enemyAt.json, vfxTex.glow, 1.24, variantId);
  else if (familyId === "troll") enemyRig = new TrollRig(enemyAt.tex, enemyAt.json, vfxTex.glow, 1.24, variantId, { enhanced, boulderTex });
  else enemyRig = new SkeletonRig(enemyAt.tex, enemyAt.json, 1.3333, variantId, { enhanced });
  const groundCracks = new GroundCrackLayer();
  const rubbleSys = new RubbleSystem(GROUND);

  const heroSlashTrail = new SlashTrail();
  const enemySlashTrail = new SlashTrail();
  const particles = new ParticleSystem(vfxTex);
  const shatterSys = new BoneShatterSystem(GROUND);
  const dissolveSys = new WraithDissolveSystem(GROUND);
  const projLayer = new Container();
  const projGfx = new Graphics();
  const projSprites = new Container();
  projLayer.addChild(projGfx, projSprites);

  const calloutText = new Text({
    text: "",
    style: new TextStyle({ fontFamily: "system-ui, sans-serif", fontSize: 44, fontWeight: "900", fill: 0xf5b82e, stroke: { color: 0x121826, width: 7 } })
  });
  calloutText.anchor.set(0.5);

  const tauntGroup = new Container();
  const tauntBg = new Graphics();
  const tauntText = new Text({
    text: "",
    style: new TextStyle({ fontFamily: "system-ui, sans-serif", fontSize: 20, fontWeight: "800", fill: 0xfff4e5 })
  });
  tauntText.anchor.set(0.5);
  tauntGroup.addChild(tauntBg, tauntText);
  tauntGroup.visible = false;

  // When enhanced, heroRig renders in front of enemyRig so enemy weapons stop cleanly at the hero's shield face!
  world.addChild(
    backdrop,
    groundCracks.gfx,
    shatterSys.container,
    dissolveSys.container,
    foxRig.container,
    ...(enhanced
      ? [enemyRig.container || enemyRig.root, enemySlashTrail.gfx, heroRig.root, heroSlashTrail.gfx]
      : [heroRig.root, enemyRig.container || enemyRig.root, heroSlashTrail.gfx, enemySlashTrail.gfx]),
    projLayer,
    rubbleSys.gfx,
    particles.normalContainer, particles.addContainer,
    calloutText,
    tauntGroup
  );

  // HUD
  const hud = new Container();
  const topBar = new Graphics();
  topBar.rect(0, 0, STAGE_W, 56).fill({ color: 0x0b101d, alpha: 0.80 });
  const botBar = new Graphics();
  botBar.rect(0, STAGE_H - 42, STAGE_W, 42).fill({ color: 0x0b101d, alpha: 0.78 });
  const hpGfx = new Graphics();
  const heroLabel = new Text({ text: "HERO • " + (SKINS.heroGear[gearId]?.name || "Oak Sword"), style: new TextStyle({ fontFamily: "system-ui, sans-serif", fontSize: 15, fontWeight: "800", fill: 0xfff4e5 }) });
  heroLabel.position.set(24, 8);
  const variantName = famDef.variants[variantId]?.name || "Monster";
  const enemyLabel = new Text({ text: variantName.toUpperCase(), style: new TextStyle({ fontFamily: "system-ui, sans-serif", fontSize: 15, fontWeight: "800", fill: 0xf5b82e }) });
  enemyLabel.anchor.set(1, 0); enemyLabel.position.set(STAGE_W - 24, 8);
  const modeLabel = new Text({ text: pathDef.label.toUpperCase(), style: new TextStyle({ fontFamily: "system-ui, sans-serif", fontSize: 14, fontWeight: "700", fill: 0x9bb8d6 }) });
  modeLabel.anchor.set(0.5, 0); modeLabel.position.set(STAGE_W / 2, 18);
  const subText = new Text({ text: "", style: new TextStyle({ fontFamily: "system-ui, sans-serif", fontSize: 15, fontWeight: "600", fill: 0xfff4e5 }) });
  subText.anchor.set(0.5, 0.5); subText.position.set(STAGE_W / 2, STAGE_H - 21);

  hud.addChild(topBar, botBar, hpGfx, heroLabel, enemyLabel, modeLabel, subText);
  app.stage.addChild(hud);

  const camera = new BattleCamera({ reducedMotion });
  let defeatTriggered = false;
  let lastSimT = 0;

  function drawHud(heroHp, enemyHp, subtitle) {
    hpGfx.clear();
    const bw = 310, bh = 14;
    hpGfx.roundRect(24, 30, bw, bh, 7).fill({ color: 0x1e293b });
    if (heroHp > 0) hpGfx.roundRect(24, 30, bw * Math.max(0, Math.min(1, heroHp)), bh, 7).fill({ color: 0x2e9e5b });
    hpGfx.roundRect(STAGE_W - 24 - bw, 30, bw, bh, 7).fill({ color: 0x1e293b });
    if (enemyHp > 0) {
      const ew = bw * Math.max(0, Math.min(1, enemyHp));
      hpGfx.roundRect(STAGE_W - 24 - ew, 30, ew, bh, 7).fill({ color: 0xe25b12 });
    }
    subText.text = subtitle || "";
  }

  function drawProjectiles(projs) {
    projGfx.clear();
    for (const ch of projSprites.removeChildren()) ch.destroy();
    for (const pr0 of projs || []) {
      // Choreography authors projectile heights against GROUND_Y = 584; shift with the floor.
      const pr = GROUND_DY ? { ...pr0, y: pr0.y + GROUND_DY } : pr0;
      if (pr.type === "arrow" && gearTextures.hunter_arrow) {
        const sp = new Sprite(gearTextures.hunter_arrow);
        sp.anchor.set(0.5);
        const sc = pr.scale || 1;
        sp.width = 96 * sc; sp.height = 24 * sc;
        sp.position.set(pr.x, pr.y);
        sp.rotation = pr.rot || 0;
        projSprites.addChild(sp);
        projGfx.moveTo(pr.x - 52 * sc, pr.y).lineTo(pr.x - 10 * sc, pr.y).stroke({ color: 0xf5b82e, width: 3 * sc, alpha: 0.7 });
      } else if (pr.type === "star_bolt" && gearTextures.star_bolt) {
        const sp = new Sprite(gearTextures.star_bolt);
        sp.anchor.set(0.5);
        const sc = pr.scale || 1;
        sp.width = 88 * sc; sp.height = 56 * sc;
        sp.position.set(pr.x, pr.y);
        projSprites.addChild(sp);
        projGfx.circle(pr.x, pr.y, 26 * sc).fill({ color: 0x56f0ff, alpha: 0.25 });
      } else if (pr.type === "ghostfire") {
        projGfx.circle(pr.x, pr.y, pr.r * 1.4).fill({ color: 0x38e8ff, alpha: 0.26 * (pr.alpha ?? 1) });
        projGfx.circle(pr.x, pr.y, pr.r * 0.85).fill({ color: 0x7cebff, alpha: 0.78 * (pr.alpha ?? 1) });
        projGfx.circle(pr.x, pr.y, pr.r * 0.42).fill({ color: 0xffffff, alpha: 0.92 * (pr.alpha ?? 1) });
      } else if (pr.type === "boulder") {
        if (enhanced && boulderTex) {
          const sp = new Sprite(boulderTex);
          sp.anchor.set(0.5);
          const dim = (pr.r || 42) * 2.3;
          sp.width = dim; sp.height = dim;
          sp.position.set(pr.x, pr.y);
          sp.rotation = pr.rot || 0;
          projSprites.addChild(sp);
        } else {
          projGfx.circle(pr.x, pr.y, pr.r * 1.25).fill({ color: 0xf5b82e, alpha: 0.24 });
          projGfx.circle(pr.x, pr.y, pr.r).fill({ color: 0xc28a38 }).stroke({ color: 0x243044, width: 3 });
          projGfx.circle(pr.x - pr.r * 0.22, pr.y - pr.r * 0.22, pr.r * 0.35).fill({ color: 0xffd166, alpha: 0.55 });
        }
      } else if (pr.type === "shockwave") {
        projGfx.ellipse(pr.x, pr.y, pr.w, 18).stroke({ color: 0xf5b82e, width: 6, alpha: pr.alpha ?? 0.85 });
        projGfx.ellipse(pr.x, pr.y, pr.w * 0.65, 11).fill({ color: 0xfff4e5, alpha: (pr.alpha ?? 0.85) * 0.45 });
      }
    }
  }

  function reset() {
    defeatTriggered = false;
    lastSimT = 0;
    audio.reset();
    camera.reset();
    heroRig.resetPhysics();
    if (enemyRig.resetPhysics) enemyRig.resetPhysics();
    foxRig.reset(enhanced ? 260 : 310);
    heroSlashTrail.clear();
    enemySlashTrail.clear();
    particles.resetSeed(1337);
    shatterSys.clear();
    dissolveSys.clear();
    groundCracks.clear();
    rubbleSys.reset(4242);
  }

  function stepTo(realT, dt = 1 / 30) {
    const st = evaluator(realT);
    const simDt = st.inStop ? 0 : Math.max(0.001, Math.min(0.04, st.simT - lastSimT || dt));
    lastSimT = st.simT;

    heroRig.update(st.hero, GROUND, st.simT, simDt);
    if (familyId === "skeleton") enemyRig.update(st.enemy, GROUND, st.simT, simDt);
    else enemyRig.update(st.enemy, GROUND, simDt, st.simT);
    if (enhanced) foxRig.sync(realT, evaluator, GROUND);
    else foxRig.update(st.fox, GROUND, st.simT, simDt);

    // Flame blade live ember sparks
    if (gearId === "flame_blade" && !st.inStop && Math.floor(realT * 30) % 2 === 0) {
      particles.emitSparks(heroRig.swordTipWorld.x, heroRig.swordTipWorld.y, 2, 0xff7b29);
    }

    // Slash trails (both hero AND enemy weapon arcs!)
    heroSlashTrail.push(heroRig.swordTipWorld.x, heroRig.swordTipWorld.y, heroRig.swordBaseWorld.x, heroRig.swordBaseWorld.y, Boolean(st.hero.slash), st.hero.slashColor || 0xffe066);
    heroSlashTrail.render();
    const enemyActiveSlash = enhanced && Boolean(st.enemy.slash || st.enemy.clawSlash);
    if (enemyRig.weaponTipWorld && enemyRig.weaponBaseWorld) {
      enemySlashTrail.push(
        enemyRig.weaponTipWorld.x,
        enemyRig.weaponTipWorld.y,
        enemyRig.weaponBaseWorld.x,
        enemyRig.weaponBaseWorld.y,
        enemyActiveSlash,
        st.enemy.slashColor || famDef.variants[variantId]?.slashColor || 0xff7b29
      );
    }
    enemySlashTrail.render();

    // FX & audio cues
    for (const ev of st.fxEvents || []) {
      const fired = audio.triggerCue(ev.id, ev.sfx, realT, ev.x ?? 640);
      if (fired) {
        if (ev.sparks) particles.emitSparks(ev.sparks.x, ev.sparks.y + GROUND_DY, ev.sparks.n || 24, ev.sparks.color || 0xffe066);
        if (ev.dust) particles.emitDust(ev.dust.x, ev.dust.y + GROUND_DY, 8, 1.2, 0.7);
        if (ev.groundCrack && enhanced) groundCracks.addCrack(ev.groundCrack.x, ev.groundCrack.y + GROUND_DY, ev.groundCrack.scale || 1.0);
        if (ev.rubble && enhanced) rubbleSys.emit(ev.rubble.x, ev.rubble.y + GROUND_DY, ev.rubble.n || 16, ev.rubble.spreadVx || 260, ev.rubble.upVy || 360);
      }
    }

    // Defeat physics triggers (shatter / dissolve / flat wide rubble crumble)
    if (!defeatTriggered) {
      if (st.shatterTrigger && enemyRig.getWorldParts) {
        defeatTriggered = true;
        const parts = enemyRig.getWorldParts(GROUND);
        shatterSys.trigger(parts, enemyRig.tex, 0xffffff, particles, "bones");
      } else if (st.dissolveTrigger && enemyRig.getDissolveParts) {
        defeatTriggered = true;
        dissolveSys.trigger(enemyRig.getDissolveParts(GROUND), particles);
      } else if (st.crumbleTrigger && enemyRig.getCrumbleParts) {
        defeatTriggered = true;
        const cParts = enemyRig.getCrumbleParts(GROUND);
        const cTexMap = {};
        for (const p of cParts) cTexMap[p.key] = p.tex;
        shatterSys.trigger(cParts, cTexMap, 0xffffff, particles, st.crumbleMode || "rubble");
      }
    }

    shatterSys.update(simDt);
    dissolveSys.update(simDt);
    particles.update(simDt);
    drawProjectiles(st.projectiles);

    // Callout text
    if (st.callout) {
      calloutText.visible = true;
      calloutText.text = st.callout.text;
      calloutText.style.fill = st.callout.color;
      calloutText.position.set(st.callout.x, st.callout.y);
      calloutText.scale.set(st.callout.scale || 1);
    } else {
      calloutText.visible = false;
    }

    // Taunt / Gloat speech bubble
    if (st.taunt) {
      tauntGroup.visible = true;
      tauntText.text = st.taunt.text;
      const padX = 20, padY = 12;
      const bw = Math.max(220, tauntText.width + padX * 2);
      const bh = tauntText.height + padY * 2;
      tauntBg.clear();
      tauntBg.roundRect(-bw / 2, -bh / 2, bw, bh, 14).fill({ color: 0x101829, alpha: 0.94 }).stroke({ color: st.taunt.color || 0xf5b82e, width: 3 });
      tauntBg.moveTo(-10, bh / 2).lineTo(0, bh / 2 + 12).lineTo(10, bh / 2).fill({ color: 0x101829, alpha: 0.94 });
      tauntGroup.position.set(Math.min(1060, Math.max(220, st.taunt.x)), st.taunt.y);
      // P1 guard: never allow speech bubble and callout banner to overlap
      if (enhanced && calloutText.visible) {
        const cw = (calloutText.width || 320) * 0.5;
        const ch = (calloutText.height || 52) * 0.5;
        const cx = calloutText.position.x, cy = calloutText.position.y;
        const tx = tauntGroup.position.x, ty = tauntGroup.position.y;
        const pad = 16;
        const overlapX = Math.abs(cx - tx) < (cw + bw * 0.5 + pad);
        const overlapY = Math.abs(cy - ty) < (ch + bh * 0.5 + pad);
        if (overlapX && overlapY) {
          tauntGroup.position.y = Math.max(ty, cy + ch + bh * 0.5 + pad);
        }
      }
    } else {
      tauntGroup.visible = false;
    }

    drawHud(st.heroHp, st.enemyHp, st.subtitle);
    backdrop.updateParallax(st.simT, st.camera.focusX, st.inStop ? 0.55 : 0, (st.hero.x + st.enemy.x) * 0.5, 450);
    camera.apply(world, st.camera, realT);
    // FOX FRAMING: when the fox trails behind the hero near the left edge (intro walk-in,
    // hero knockbacks, lose retreat), make room on the left instead of shoving the fox
    // into the hero: first pan left while the enemy stays in frame, then ease the zoom out.
    if (enhanced && foxRig.container.visible && foxRig.sim) {
      const fx = foxRig.sim.x;
      const heroNow = st.hero.x;
      if (fx < heroNow + 10) {
        const M = 90;
        const enemyRight = st.enemy && !st.enemy.hidden ? st.enemy.x + 150 : -Infinity;
        let zoom = camera.zoom;
        let focus = camera.focusX;
        let half = (STAGE_W / 2) / zoom;
        const wantLeft = fx - M;
        if (focus - half > wantLeft) {
          const enemyLimit = (half0 => {
            if (!Number.isFinite(enemyRight)) return 300;
            const lim = enemyRight + 10 - half0;
            return lim >= focus ? 300 : Math.max(300, lim);
          })(half);
          focus = Math.max(Math.min(focus, wantLeft + half), Math.min(focus, enemyLimit));
          if (focus - half > wantLeft + 0.5) {
            const rightNeed = Number.isFinite(enemyRight) && enemyRight + 10 > focus + half ? focus + half : (Number.isFinite(enemyRight) ? enemyRight + 10 : focus + half);
            const span = rightNeed - wantLeft;
            const zFit = span > 0 ? STAGE_W / span : zoom;
            zoom = Math.max(1.12, Math.min(zoom, zFit));
            half = (STAGE_W / 2) / zoom;
            focus = Math.max(wantLeft + half, Math.min(focus + 0, rightNeed - half));
          }
          const sx = world.position.x - STAGE_W / 2;
          const sy = world.position.y - STAGE_H / 2;
          world.scale.set(zoom);
          world.pivot.set(focus, world.pivot.y);
          world.position.set(STAGE_W / 2 + sx, STAGE_H / 2 + sy);
          camera.zoom = zoom;
          camera.focusX = focus;
        }
      }
    }
    // Fox stays fully inside the visible frame (tail to nose)
    if (enhanced) {
      const foxHalfVisW = (STAGE_W / 2) / camera.zoom;
      foxRig.keepInFrame(camera.focusX - foxHalfVisW, camera.focusX + foxHalfVisW);
    }
    // Keep taunt speech bubble fully inside the visible camera viewport (no right-edge clipping)
    if (enhanced && tauntGroup.visible) {
      const halfVis = (STAGE_W / 2) / camera.zoom;
      const tbw = Math.max(220, tauntText.width + 40);
      const minTX = camera.focusX - halfVis + tbw * 0.5 + 16;
      const maxTX = camera.focusX + halfVis - tbw * 0.5 - 16;
      tauntGroup.position.x = Math.max(minTX, Math.min(maxTX, tauntGroup.position.x));
    }
    app.renderer.render(app.stage);
  }

  return {
    app,
    audio,
    duration,
    config: fightSpec ? fightSpec.config : { path: pathId, gear: gearId, variant: variantId, outcome: "win" },
    theme: pathDef.theme,
    stepTo,
    reset,
    getAudioLog: () => audio.getLog(),
    getDebugMetrics: () => ({
      enhanced,
      groundY: GROUND,
      heroX: heroRig.root.position.x,
      heroFrontFoot: heroRig.frontFootWorld || null,
      heroBackFoot: heroRig.backFootWorld || null,
      heroSwordTip: heroRig.swordTipWorld || null,
      heroShield: heroRig.shieldWorld || null,
      enemyX: (enemyRig.container || enemyRig.root).position.x,
      enemyFrontFoot: enemyRig.frontFootWorld || null,
      enemyBackFoot: enemyRig.backFootWorld || null,
      enemyWeaponTip: enemyRig.weaponTipWorld || null,
      enemyShield: enemyRig.shieldWorld || null,
      heroKnee: heroRig.kneeDebug || null,
      enemyKnee: enemyRig.kneeDebug || null,
      enemyScreenKnees: enemyRig.getScreenLegCheck ? enemyRig.getScreenLegCheck() : null,
      heroScreenKnees: heroRig.getScreenLegCheck ? heroRig.getScreenLegCheck() : null,
      foxVisible: foxRig.container.visible,
      foxX: foxRig.x,
      heroPelvisTorsoGapPx: heroRig.pelvisToTorsoGapPx ?? null,
      enemyPelvisTorsoGapPx: enemyRig.pelvisToTorsoGapPx ?? null,
      heroCapeAngleDeg: heroRig.capeAngleDeg ?? null,
      heroScarfMaxAngleDeg: heroRig.scarfMaxAngleDeg ?? null,
      enemyCapeAngleDeg: enemyRig.capeAngleDeg ?? null,
      heroSlideMode: heroRig.activeSlideMode ?? null,
      enemySlideMode: enemyRig.activeSlideMode ?? null,
      heroStepStats: heroRig.stepper ? heroRig.stepper.getStats() : null,
      enemyStepStats: enemyRig.stepper ? enemyRig.stepper.getStats() : null
    }),
    _foxDebug: () => ({ x: foxRig.sim && foxRig.sim.x, mode: foxRig.sim && foxRig.sim.mode, facing: foxRig.sim && foxRig.sim.facing, heroX: foxRig.sim && foxRig.sim.heroX, vx: foxRig.sim && foxRig.sim.vx, turn: foxRig.sim && !!foxRig.sim.turn }),
    destroy: () => {
      audio.destroy();
      app.destroy(true);
    }
  };
}
