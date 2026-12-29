import { describe, expect, it } from "vitest";
import { battleLoadout } from "../src/battle/catalog";
import {
  battleFamilyForPath,
  battleFamilyForSubject,
  battlePathForSubject,
  engineGearFromLoadout,
  generateFight,
  previewUnitBattleSpec,
  selectBattleRenderer,
  unitQuarterPosition,
  variantForUnit,
  variantScale,
} from "../src/battle/engineBattle";
import { HERO_POSES } from "../src/battle/engine/choreography.js";
import { loadContent } from "../src/content/load";
import { blankQuest } from "../src/engine/quest";
import battleStageSource from "../src/ui/battleStage.tsx?raw";
import previewSource from "../src/ui/combatPreview.tsx?raw";
import pixiStageSource from "../src/ui/pixiBattleStage.tsx?raw";
import battleSource from "../src/ui/battle.tsx?raw";

const content = loadContent();
const starter = battleLoadout(blankQuest());

describe("pixi unit battle engine", () => {
  it("maps each learning path to its monster family", () => {
    expect(battlePathForSubject("Math")).toBe("number-wilds");
    expect(battlePathForSubject("Reading")).toBe("story-woods");
    expect(battlePathForSubject("Logic")).toBe("puzzle-peaks");
    expect(battleFamilyForSubject("Math")).toBe("skeleton");
    expect(battleFamilyForSubject("Reading")).toBe("wraith");
    expect(battleFamilyForSubject("Logic")).toBe("troll");
    expect(battleFamilyForPath("number-wilds")).toBe("skeleton");
    expect(battleFamilyForPath("story-woods")).toBe("wraith");
    expect(battleFamilyForPath("puzzle-peaks")).toBe("troll");
  });

  it("picks the 0.8x, 1.0x, and 1.3x variants from the unit's place in its quarter", () => {
    for (const path of ["number-wilds", "story-woods", "puzzle-peaks"] as const) {
      expect(variantScale(path, variantForUnit(path, 0, 7))).toBe(0.8);
      expect(variantScale(path, variantForUnit(path, 3, 7))).toBe(1);
      expect(variantScale(path, variantForUnit(path, 6, 7))).toBe(1.3);
    }
    expect(unitQuarterPosition(content.units, "math-1")).toMatchObject({ path: "number-wilds", unitIndex: 0, unitCount: 7, isLastUnitBeforeBoss: false });
    expect(unitQuarterPosition(content.units, "math-7")).toMatchObject({ path: "number-wilds", unitIndex: 6, unitCount: 7, isLastUnitBeforeBoss: true });
    expect(unitQuarterPosition(content.units, "reading-1")).toMatchObject({ path: "story-woods", unitIndex: 0, isLastUnitBeforeBoss: false });
    expect(unitQuarterPosition(content.units, "reading-3")).toMatchObject({ path: "story-woods", isLastUnitBeforeBoss: true });
    expect(unitQuarterPosition(content.units, "logic-1")).toMatchObject({ path: "puzzle-peaks", unitIndex: 0, unitCount: 1, isLastUnitBeforeBoss: true });
  });

  it("flees on earlier units and destroys the rival on the last unit before the boss", () => {
    const flee = generateFight({ unitId: "math-1", path: "number-wilds", unitIndex: 0, unitCount: 7, isLastUnitBeforeBoss: false, gear: "oak_sword", outcome: "win" });
    const destroy = generateFight({ unitId: "math-7", path: "number-wilds", unitIndex: 6, unitCount: 7, isLastUnitBeforeBoss: true, gear: "oak_sword", outcome: "win" });
    const fleeEnd = flee.evaluate(flee.duration);
    const fleeTaunt = flee.evaluate(Math.max(0, flee.duration - 2.2));
    const destroyEnd = destroy.evaluate(destroy.duration);
    expect(fleeTaunt.taunt?.text).toBeTruthy();
    expect(fleeEnd.enemy.x).toBeGreaterThan(1200);
    expect(fleeEnd.shatterTrigger).toBe(false);
    expect(destroyEnd.shatterTrigger).toBe(true);
    expect(destroy.evaluate(Math.max(0, destroy.duration - 1.2)).enemy.hidden).toBe(true);

    const wraith = generateFight({ unitId: "reading-3", path: "story-woods", unitIndex: 2, unitCount: 3, isLastUnitBeforeBoss: true, gear: "hunter_bow", outcome: "win" });
    expect(wraith.evaluate(wraith.duration).dissolveTrigger).toBe(true);
    const troll = generateFight({ unitId: "logic-1", path: "puzzle-peaks", unitIndex: 0, unitCount: 1, isLastUnitBeforeBoss: true, gear: "flame_blade", outcome: "win" });
    expect(troll.evaluate(troll.duration).crumbleTrigger).toBe(true);
  });

  it("replays the same fight for the same unitId", () => {
    const config = { unitId: "math-4", path: "number-wilds" as const, unitIndex: 3, unitCount: 7, isLastUnitBeforeBoss: false, gear: "hunter_bow" as const, outcome: "win" as const };
    const a = generateFight(config);
    const b = generateFight(config);
    expect(a.duration).toBe(b.duration);
    expect(a.config.variant).toBe(b.config.variant);
    expect(a.duration).toBeGreaterThanOrEqual(15);
    expect(a.duration).toBeLessThanOrEqual(20);
    for (const t of [0, 1.2, 4.5, 8, 12, a.duration]) {
      expect(a.evaluate(t)).toEqual(b.evaluate(t));
    }
    const other = generateFight({ ...config, unitId: "math-5" });
    const stamps = [0.4, 1.2, 2.8, 4.5, 6.1, 8.4, 11.2, 14];
    expect(stamps.some((t) => JSON.stringify(other.evaluate(t)) !== JSON.stringify(a.evaluate(t)))).toBe(true);
  });

  it("keeps the lose branch encouraging and free of hero death", () => {
    const lose = generateFight({ unitId: "math-2", path: "number-wilds", unitIndex: 1, unitCount: 7, gear: "oak_sword", outcome: "lose" });
    const end = lose.evaluate(lose.duration);
    expect(end.heroHp).toBeGreaterThan(0);
    expect(end.taunt?.text.toLowerCase()).toMatch(/stronger|practice|again/);
    expect(end.shatterTrigger).toBe(false);
  });

  it("shortens reduced-motion fights and never uses a scaleX spin", () => {
    const fight = generateFight({ unitId: "math-1", path: "number-wilds", unitIndex: 0, unitCount: 7, gear: "oak_sword", outcome: "win", reducedMotion: true });
    expect(fight.duration).toBeLessThan(10);
    for (const t of [0, 1, 2, 4, fight.duration]) {
      expect(fight.evaluate(t).camera.shake).toBe(0);
    }
    for (const pose of Object.values(HERO_POSES)) {
      expect(pose).not.toHaveProperty("spinX");
    }
  });

  it("falls back to the sprite battle when WebGL or the engine is unavailable", () => {
    expect(selectBattleRenderer({ webgl: true })).toBe("pixi");
    expect(selectBattleRenderer({ webgl: false })).toBe("sprite");
    expect(selectBattleRenderer({ webgl: true, engineFailed: true })).toBe("sprite");
    expect(selectBattleRenderer({ webgl: true, forceSprite: true })).toBe("sprite");
    expect(selectBattleRenderer({ webgl: true, preview: true })).toBe("sprite");
    expect(selectBattleRenderer({ webgl: true, bossSrc: "boss.png" })).toBe("sprite");
  });

  it("uses equipped armory gear and lazy-loads the engine for unit battles", () => {
    expect(engineGearFromLoadout(starter)).toBe("oak_sword");
    expect(engineGearFromLoadout({ ...starter, weaponId: "hunter-bow", style: "bow" })).toBe("hunter_bow");
    expect(engineGearFromLoadout({ ...starter, weaponId: "crystal-staff", style: "staff" })).toBe("crystal_staff");
    expect(engineGearFromLoadout({ ...starter, weaponId: "flame-blade", style: "flame" })).toBe("flame_blade");
    expect(battleStageSource).toContain("PixiBattleStage");
    expect(battleStageSource).toContain("selectBattleRenderer");
    expect(battleStageSource).toContain("SpriteBattleStage");
    expect(pixiStageSource).toContain('import("../battle/engine/index.js")');
    expect(previewSource).toContain("previewUnitBattleSpec");
    expect(battleSource).toContain("UNIT_BATTLE_SKIP_MS");
    const preview = previewUnitBattleSpec({ units: content.units, subject: "Math", loadout: starter, outcome: "win", ending: "destroy" });
    expect(preview.isLastUnitBeforeBoss).toBe(true);
    expect(preview.unitId).toBe("math-7");
  });

  it("lets Parent Scenes preview a Puzzle Peaks flee even though that quarter has one unit", () => {
    const flee = previewUnitBattleSpec({ units: content.units, subject: "Logic", loadout: starter, outcome: "win", ending: "flee" });
    const destroy = previewUnitBattleSpec({ units: content.units, subject: "Logic", loadout: starter, outcome: "win", ending: "destroy" });
    expect(flee.isLastUnitBeforeBoss).toBe(false);
    expect(destroy.isLastUnitBeforeBoss).toBe(true);
    const fleeFight = generateFight(flee);
    const destroyFight = generateFight(destroy);
    expect(fleeFight.evaluate(fleeFight.duration).crumbleTrigger).toBe(false);
    expect(fleeFight.evaluate(fleeFight.duration).enemy.x).toBeGreaterThan(1200);
    expect(destroyFight.evaluate(destroyFight.duration).crumbleTrigger).toBe(true);
  });
});
