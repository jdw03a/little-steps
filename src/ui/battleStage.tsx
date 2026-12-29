import { useEffect, useRef, useState } from "react";
import { playSfx, unlockSfx } from "../audio/sfx";
import {
  BATTLE_SPRITE_FILES,
  GROUND_BASELINE_Y,
  battleArtUrl,
  heroPoseFile,
  type BattleLoadout,
  type MonsterConfig,
} from "../battle/catalog";
import type { BattleOutcome } from "../battle/outcome";
import { selectBattleRenderer, type UnitBattleSpec } from "../battle/engineBattle";
import { PixiBattleStage } from "./pixiBattleStage";

type HeroPose = "idle" | "dash" | "attack" | "victory" | "hurt";
type FoxPose = "idle" | "dash" | "attack" | "cheer";
type EnemyPose = "idle" | "attack" | "hurt" | "defeated";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

interface Shot {
  x: number;
  y: number;
  tx: number;
  ty: number;
  t: number;
  color: string;
  kind: "arrow" | "orb" | "fire";
}

interface StageState {
  elapsed: number;
  hitStop: number;
  heroX: number;
  heroY: number;
  heroPose: HeroPose;
  heroHp: number;
  heroLag: number;
  foxX: number;
  foxPose: FoxPose;
  enemyX: number;
  enemyPose: EnemyPose;
  enemyHp: number;
  enemyLag: number;
  enemyAlpha: number;
  flash: number;
  shake: number;
  zoom: number;
  slash: number;
  shield: number;
  banner: string;
  beats: Record<string, boolean>;
  particles: Particle[];
  shots: Shot[];
  done: boolean;
}

const W = 880;
const H = 420;
const GROUND = 348;
const HERO_HOME = 190;
const ENEMY_HOME = 680;
const PREVIEW_W = 420;
const PREVIEW_H = 340;
const PREVIEW_GROUND = 286;

function fresh(preview: boolean): StageState {
  return {
    elapsed: 0,
    hitStop: 0,
    heroX: preview ? 168 : HERO_HOME,
    heroY: 0,
    heroPose: "idle",
    heroHp: 100,
    heroLag: 100,
    foxX: preview ? 268 : 118,
    foxPose: "idle",
    enemyX: ENEMY_HOME,
    enemyPose: "idle",
    enemyHp: 100,
    enemyLag: 100,
    enemyAlpha: 1,
    flash: 0,
    shake: 0,
    zoom: 1,
    slash: 0,
    shield: 0,
    banner: preview ? "Test Combo" : "A monster blocks the path!",
    beats: {},
    particles: [],
    shots: [],
    done: false,
  };
}

function burst(state: StageState, x: number, y: number, color: string, count: number) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 180;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 30,
      life: 0,
      max: 0.35 + Math.random() * 0.35,
      color,
      size: 3 + Math.random() * 4,
    });
  }
}

export function BattleStage(props: {
  monster: MonsterConfig;
  loadout: BattleLoadout;
  outcome: BattleOutcome;
  sound: boolean;
  preview?: boolean;
  runId: number;
  bossSrc?: string;
  unitBattle?: UnitBattleSpec;
  onFinished?: () => void;
  onEngineActive?: (active: boolean) => void;
}) {
  const [engineFailed, setEngineFailed] = useState(false);
  const forceSprite = typeof window !== "undefined" && Boolean((window as Window & { __LITTLE_STEPS_FORCE_SPRITE_BATTLE__?: boolean }).__LITTLE_STEPS_FORCE_SPRITE_BATTLE__);
  useEffect(() => {
    setEngineFailed(false);
  }, [props.bossSrc, props.loadout.cloak, props.loadout.fox, props.loadout.style, props.loadout.weaponId, props.monster.id, props.preview, props.runId, props.unitBattle?.unitId]);
  const renderer = selectBattleRenderer({
    preview: props.preview,
    bossSrc: props.bossSrc,
    engineFailed,
    forceSprite,
  });
  useEffect(() => {
    props.onEngineActive?.(renderer === "pixi" && !!props.unitBattle);
  }, [props.onEngineActive, props.unitBattle, renderer]);
  if (renderer === "pixi" && props.unitBattle) {
    return <PixiBattleStage spec={props.unitBattle} sound={props.sound} runId={props.runId} onFinished={props.onFinished} onLoadFailed={() => setEngineFailed(true)} />;
  }
  return <SpriteBattleStage {...props} />;
}

function SpriteBattleStage({
  monster,
  loadout,
  outcome,
  sound,
  preview = false,
  runId,
  bossSrc,
  onFinished,
}: {
  monster: MonsterConfig;
  loadout: BattleLoadout;
  outcome: BattleOutcome;
  sound: boolean;
  preview?: boolean;
  runId: number;
  bossSrc?: string;
  onFinished?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;
  const soundRef = useRef(sound);
  soundRef.current = sound;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    unlockSfx();
    const images: Record<string, HTMLImageElement> = {};
    for (const file of BATTLE_SPRITE_FILES) {
      const img = new Image();
      img.src = battleArtUrl(file);
      images[file] = img;
    }
    if (bossSrc) {
      const img = new Image();
      img.src = bossSrc;
      images.__boss = img;
    }
    const state = fresh(preview);
    const duration = preview ? 2.6 : 10.5;
    let raf = 0;
    let last = performance.now();
    let announced = false;

    const once = (key: string, time: number, fn: () => void) => {
      if (state.elapsed >= time && !state.beats[key]) {
        state.beats[key] = true;
        fn();
      }
    };

    const weaponSfx = () => {
      if (loadout.style === "bow") playSfx("bow", soundRef.current);
      else if (loadout.style === "staff") playSfx("staff", soundRef.current);
      else if (loadout.style === "flame") playSfx("fire", soundRef.current);
      else playSfx("slash", soundRef.current);
    };

    const strike = (damage: number, finisher: boolean) => {
      state.heroPose = "attack";
      state.enemyPose = "hurt";
      state.enemyHp = Math.max(finisher && outcome.result === "win" ? 0 : 12, state.enemyHp - damage);
      state.hitStop = finisher ? 0.09 : 0.055;
      state.shake = finisher ? 14 : 8;
      state.flash = finisher ? 0.7 : 0.15;
      state.slash = loadout.style === "bow" || loadout.style === "staff" ? 0 : 1;
      if (loadout.style === "bow" || loadout.style === "staff") {
        state.shots.push({
          x: state.heroX + 40,
          y: GROUND - 90,
          tx: state.enemyX - 20,
          ty: GROUND - 80,
          t: 0,
          color: loadout.style === "bow" ? "#f5b82e" : "#67e8f9",
          kind: loadout.style === "bow" ? "arrow" : "orb",
        });
      }
      burst(state, state.enemyX - 10, GROUND - 70, loadout.style === "flame" || finisher ? "#fb923c" : "#fde047", finisher ? 28 : 16);
      weaponSfx();
      playSfx("hit", soundRef.current);
      if (state.enemyHp <= 0) state.enemyPose = "defeated";
    };

    const step = (now: number) => {
      const raw = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (state.hitStop > 0) state.hitStop = Math.max(0, state.hitStop - raw);
      const dt = state.hitStop > 0 ? raw * 0.08 : raw;
      state.elapsed += dt;
      state.heroLag += (state.heroHp - state.heroLag) * Math.min(1, raw * 4);
      state.enemyLag += (state.enemyHp - state.enemyLag) * Math.min(1, raw * 4);
      state.shake = Math.max(0, state.shake - raw * 28);
      state.flash = Math.max(0, state.flash - raw * 2.2);
      state.slash = Math.max(0, state.slash - raw * 2.6);
      state.shield = Math.max(0, state.shield - raw * 1.4);
      state.zoom += ((state.beats.zoom ? 1.08 : 1) - state.zoom) * Math.min(1, raw * 4);

      if (preview) {
        once("wind", 0.25, () => {
          state.heroPose = "dash";
          state.banner = loadout.style === "bow" ? "Hunter Bow — Ranged Volley" : loadout.style === "staff" ? "Crystal Staff — Magic Burst" : loadout.style === "flame" ? "Flame Blade — Fire Combo" : "Oak Sword — Melee Slash";
        });
        once("hit", 0.85, () => {
          state.heroPose = "attack";
          state.slash = 1;
          weaponSfx();
          burst(state, 250, PREVIEW_GROUND - 80, loadout.style === "flame" ? "#fb923c" : "#fde047", 16);
          if (loadout.fox) {
            state.foxPose = "attack";
            playSfx("fox", soundRef.current);
          }
        });
        once("cheer", 1.7, () => {
          state.heroPose = "victory";
          if (loadout.fox) state.foxPose = "cheer";
          playSfx("pop", soundRef.current);
        });
      } else {
        once("open", 0.7, () => {
          state.heroPose = "dash";
          state.banner = `${monster.name} steps forward!`;
          playSfx("pop", soundRef.current);
        });
        once("hero1", 1.35, () => {
          state.beats.zoom = true;
          if (loadout.style === "sword" || loadout.style === "flame") state.heroX = ENEMY_HOME - 150;
          strike(outcome.result === "win" ? 34 : 18, false);
          state.banner = "Hero strikes!";
        });
        once("back1", 2.15, () => {
          state.heroPose = "idle";
          state.heroX = HERO_HOME;
          state.enemyPose = "idle";
          state.beats.zoom = false;
        });
        once("enemy", 3.2, () => {
          state.enemyPose = "attack";
          state.enemyX = ENEMY_HOME - 40;
          state.banner = `${monster.name} attacks!`;
          state.shots.push({ x: state.enemyX - 30, y: GROUND - 80, tx: state.heroX + 20, ty: GROUND - 70, t: 0, color: "#fb923c", kind: "fire" });
          playSfx("fire", soundRef.current);
        });
        once("block", 3.85, () => {
          const guarded = outcome.result === "win" || loadout.cloak;
          if (loadout.cloak) state.shield = 1;
          if (guarded) {
            state.heroHp = Math.max(55, state.heroHp - (loadout.cloak ? 8 : 16));
            state.banner = loadout.cloak ? "Star Cloak shimmers — the hit is softer!" : "Hero blocks!";
          } else {
            state.heroPose = "hurt";
            state.heroHp = Math.max(28, state.heroHp - 32);
            state.banner = "The monster lands a hit!";
          }
          playSfx("hit", soundRef.current);
        });
        once("reset2", 4.6, () => {
          state.enemyPose = "idle";
          state.enemyX = ENEMY_HOME;
          state.heroPose = "idle";
        });
        if (loadout.fox && outcome.result === "win") {
          once("fox", 5.2, () => {
            state.foxPose = "dash";
            state.foxX = ENEMY_HOME - 120;
            state.banner = "Fox Pounce!";
            playSfx("fox", soundRef.current);
          });
          once("foxhit", 5.7, () => {
            state.foxPose = "attack";
            state.enemyPose = "hurt";
            state.enemyHp = Math.max(10, state.enemyHp - 22);
            burst(state, state.enemyX - 16, GROUND - 60, "#fb923c", 14);
            playSfx("hit", soundRef.current);
          });
          once("foxback", 6.3, () => {
            state.foxPose = "idle";
            state.foxX = 118;
            state.enemyPose = "idle";
          });
        }
        once("finish", 7.15, () => {
          state.beats.zoom = true;
          if (outcome.result === "win") {
            state.heroPose = "dash";
            if (loadout.style === "sword" || loadout.style === "flame") state.heroX = ENEMY_HOME - 140;
            state.banner = outcome.threeStar ? "3-Star Mastery Finisher!" : "Victory strike!";
          } else {
            state.banner = "Close! Let's train and try again!";
            state.heroPose = "hurt";
            state.heroX = 130;
          }
        });
        once("finishhit", 7.7, () => {
          if (outcome.result === "win") {
            strike(100, true);
            if (outcome.threeStar) burst(state, 440, 180, "#fde047", 36);
            playSfx("victory", soundRef.current);
            playSfx("coin", soundRef.current);
          } else {
            state.heroHp = 24;
            state.banner = "Close! Let's train and try again!";
          }
        });
        once("end", 9.15, () => {
          state.beats.zoom = false;
          state.heroX = HERO_HOME;
          if (outcome.result === "win") {
            state.heroPose = "victory";
            if (loadout.fox) state.foxPose = "cheer";
            state.banner = outcome.message;
          } else {
            state.heroPose = "idle";
            state.enemyPose = "idle";
            state.banner = outcome.message;
          }
        });
      }

      for (let i = state.shots.length - 1; i >= 0; i--) {
        const shot = state.shots[i]!;
        shot.t += dt * 2.4;
        if (shot.t >= 1) state.shots.splice(i, 1);
      }
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i]!;
        p.life += raw;
        p.x += p.vx * raw;
        p.y += p.vy * raw;
        p.vy += 280 * raw;
        if (p.life >= p.max) state.particles.splice(i, 1);
      }
      if (state.enemyPose === "defeated") state.enemyAlpha = Math.max(0.15, state.enemyAlpha - raw * 0.7);

      if (state.elapsed >= duration && !state.done) {
        state.done = true;
        if (!announced) {
          announced = true;
          finishedRef.current?.();
        }
      }

      draw(ctx, state, images, monster, loadout, preview, now, preview ? PREVIEW_W : W, preview ? PREVIEW_H : H, preview ? PREVIEW_GROUND : GROUND);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [bossSrc, loadout.cloak, loadout.fox, loadout.style, loadout.weaponId, monster.id, outcome.result, outcome.threeStar, preview, runId]);

  return <canvas ref={canvasRef} className="battle-canvas" width={preview ? PREVIEW_W : W} height={preview ? PREVIEW_H : H} data-testid={preview ? "combo-preview" : "battle-canvas"} />;
}

function drawSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  x: number,
  feetY: number,
  size: number,
  baselineY: number,
  alpha = 1,
) {
  if (!img || !img.complete || img.naturalWidth === 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const baseline = baselineY / 512;
  ctx.drawImage(img, x - size / 2, feetY - size * baseline, size, size);
  ctx.restore();
}

function draw(
  ctx: CanvasRenderingContext2D,
  state: StageState,
  images: Record<string, HTMLImageElement>,
  monster: MonsterConfig,
  loadout: BattleLoadout,
  preview: boolean,
  now: number,
  width: number,
  height: number,
  ground: number,
) {
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(state.zoom, state.zoom);
  ctx.translate(-width / 2, -height / 2);
  if (state.shake) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);

  const sky = ctx.createLinearGradient(0, 0, 0, height);
  if (preview) {
    sky.addColorStop(0, "#f6d7a8");
    sky.addColorStop(1, "#fff4e5");
  } else if (monster.arenaTheme === "forest") {
    sky.addColorStop(0, "#16324a");
    sky.addColorStop(1, "#1d3b34");
  } else if (monster.arenaTheme === "peaks") {
    sky.addColorStop(0, "#2a2144");
    sky.addColorStop(1, "#3a2a28");
  } else {
    sky.addColorStop(0, "#3a2218");
    sky.addColorStop(1, "#5a3118");
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = preview ? "#c4a574" : monster.arenaTheme === "forest" ? "#24483c" : monster.arenaTheme === "peaks" ? "#3b3348" : "#4a2c1c";
  ctx.fillRect(0, ground, width, height - ground);

  const bob = Math.sin(now / 280) * 3;
  if (!preview) {
    if (images.__boss) {
      drawSprite(ctx, images.__boss, state.enemyX, ground + 8 + bob * 0.3, 280, GROUND_BASELINE_Y, state.enemyAlpha);
    } else {
      const enemyFile = state.enemyPose === "attack" ? monster.attack : state.enemyPose === "hurt" || state.enemyPose === "defeated" ? monster.hit : monster.idle;
      drawSprite(ctx, images[enemyFile], state.enemyX, ground + 8 + bob * 0.3, 250, monster.baselineY, state.enemyAlpha);
    }
  }
  if (loadout.fox) {
    const foxFile = state.foxPose === "dash" ? "fox-dash.png" : state.foxPose === "attack" ? "fox-attack.png" : state.foxPose === "cheer" ? "fox-cheer.png" : "fox-idle.png";
    const cheer = state.foxPose === "cheer" ? -Math.abs(Math.sin(now / 120)) * 12 : 0;
    drawSprite(ctx, images[foxFile], state.foxX, ground + 10 + cheer, preview ? 120 : 150, GROUND_BASELINE_Y);
  }
  if (loadout.cloak) {
    ctx.save();
    ctx.fillStyle = "rgba(49, 46, 129, 0.85)";
    ctx.beginPath();
    ctx.moveTo(state.heroX - 18, ground - 78);
    ctx.quadraticCurveTo(state.heroX - 70, ground - 40, state.heroX - 46, ground - 4);
    ctx.lineTo(state.heroX - 8, ground - 10);
    ctx.fill();
    ctx.restore();
  }
  if (state.shield > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(253, 224, 71, ${state.shield})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(state.heroX, ground - 70, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  const heroPose = state.heroPose === "hurt" ? "idle" : state.heroPose;
  drawSprite(ctx, images[heroPoseFile(loadout.style, heroPose)], state.heroX, ground + 8 + bob, preview ? 210 : 230, GROUND_BASELINE_Y);
  if (loadout.style === "flame" && state.heroPose === "attack") {
    ctx.save();
    ctx.strokeStyle = "#fb923c";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(state.heroX + 70, ground - 80, 46, -0.8, 0.8);
    ctx.stroke();
    ctx.restore();
  }
  if (state.slash > 0) {
    ctx.save();
    ctx.globalAlpha = state.slash;
    ctx.strokeStyle = loadout.style === "flame" ? "#fb923c" : "#fde047";
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(state.heroX + 80, ground - 78, 54, -1.1, 0.7);
    ctx.stroke();
    ctx.restore();
  }
  for (const shot of state.shots) {
    const x = shot.x + (shot.tx - shot.x) * Math.min(1, shot.t);
    const y = shot.y + (shot.ty - shot.y) * Math.min(1, shot.t) - Math.sin(Math.min(1, shot.t) * Math.PI) * 16;
    ctx.fillStyle = shot.color;
    ctx.beginPath();
    ctx.arc(x, y, shot.kind === "fire" ? 12 : 7, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  if (state.flash > 0) {
    ctx.fillStyle = `rgba(254, 240, 138, ${state.flash * 0.4})`;
    ctx.fillRect(0, 0, width, height);
  }
  if (!preview) {
    bar(ctx, 24, 18, 220, state.heroHp, state.heroLag, "#2e9e5b", "Hero");
    bar(ctx, width - 244, 18, 220, state.enemyHp, state.enemyLag, "#e25b12", monster.name);
  }
  ctx.fillStyle = "rgba(36, 48, 68, 0.82)";
  ctx.fillRect(preview ? 24 : 150, height - 48, width - (preview ? 48 : 300), 32);
  ctx.fillStyle = "#fff4e5";
  ctx.font = "700 16px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(state.banner, width / 2, height - 26);
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, hp: number, lag: number, color: string, label: string) {
  ctx.fillStyle = "rgba(36,48,68,0.8)";
  ctx.fillRect(x, y, w, 28);
  ctx.fillStyle = "#fff4e5";
  ctx.font = "700 12px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(label, x + 8, y + 12);
  ctx.fillStyle = "#3f4b63";
  ctx.fillRect(x + 8, y + 16, w - 16, 7);
  ctx.fillStyle = "#fde68a";
  ctx.fillRect(x + 8, y + 16, (w - 16) * (lag / 100), 7);
  ctx.fillStyle = color;
  ctx.fillRect(x + 8, y + 16, (w - 16) * (hp / 100), 7);
}
