import type { LearningUnit } from "../content/types";
import { quarterUnits, type Realm } from "../engine/quarters";
import type { BattleLoadout } from "./catalog";
import { generateFight, selectVariantForUnit } from "./engine/choreography.js";
import SKINS from "./engine/data/skins.json";

export type BattlePath = "number-wilds" | "story-woods" | "puzzle-peaks";
export type EngineGear = "oak_sword" | "hunter_bow" | "crystal_staff" | "flame_blade";
export type BattleFamily = "skeleton" | "wraith" | "troll";
export type BattleRenderer = "pixi" | "sprite";

export interface UnitBattleSpec {
  unitId: string;
  path: BattlePath;
  unitIndex: number;
  unitCount: number;
  isLastUnitBeforeBoss: boolean;
  gear: EngineGear;
  outcome: "win" | "lose";
}

export function battlePathForSubject(subject: string | undefined): BattlePath {
  if (subject === "Reading") return "story-woods";
  if (subject === "Logic") return "puzzle-peaks";
  return "number-wilds";
}

export function battleFamilyForPath(path: BattlePath): BattleFamily {
  if (path === "story-woods") return "wraith";
  if (path === "puzzle-peaks") return "troll";
  return "skeleton";
}

export function battleFamilyForSubject(subject: string | undefined): BattleFamily {
  return battleFamilyForPath(battlePathForSubject(subject));
}

export function engineGearFromLoadout(loadout: Pick<BattleLoadout, "weaponId" | "style">): EngineGear {
  if (loadout.weaponId === "hunter-bow" || loadout.style === "bow") return "hunter_bow";
  if (loadout.weaponId === "crystal-staff" || loadout.style === "staff") return "crystal_staff";
  if (loadout.weaponId === "flame-blade" || loadout.weaponId === "sword-plus" || loadout.style === "flame") return "flame_blade";
  return "oak_sword";
}

function realmForSubject(subject: string | undefined): Realm {
  if (subject === "Reading" || subject === "Logic") return subject;
  return "Math";
}

export function unitQuarterPosition(units: LearningUnit[], unitId: string | undefined): {
  unitId: string;
  path: BattlePath;
  unitIndex: number;
  unitCount: number;
  isLastUnitBeforeBoss: boolean;
} {
  const unit = units.find((item) => item.id === unitId);
  const path = battlePathForSubject(unit?.subject);
  if (!unit) {
    return { unitId: unitId || "preview-unit", path, unitIndex: 0, unitCount: 3, isLastUnitBeforeBoss: false };
  }
  const realm = realmForSubject(unit.subject);
  for (const quarter of [1, 2, 3, 4] as const) {
    const list = quarterUnits(units, quarter, realm);
    const unitIndex = list.findIndex((item) => item.id === unit.id);
    if (unitIndex >= 0) {
      return {
        unitId: unit.id,
        path,
        unitIndex,
        unitCount: list.length,
        isLastUnitBeforeBoss: unitIndex === list.length - 1,
      };
    }
  }
  return { unitId: unit.id, path, unitIndex: 0, unitCount: 1, isLastUnitBeforeBoss: true };
}

export function previewUnitBattleSpec(options: {
  units: LearningUnit[];
  subject: string;
  loadout: BattleLoadout;
  outcome: "win" | "lose";
  ending: "flee" | "destroy";
}): UnitBattleSpec {
  const realm = realmForSubject(options.subject);
  const list = quarterUnits(options.units, 1, realm);
  const unit = options.ending === "destroy" ? list[list.length - 1] : list[0];
  const position = unitQuarterPosition(options.units, unit?.id);
  // Puzzle Peaks quarters can contain a single unit, so the preview ending
  // has to win over that unit's real last-before-boss flag.
  const previewFlee = options.outcome === "win" && options.ending === "flee";
  return {
    ...position,
    unitIndex: previewFlee ? 0 : position.unitIndex,
    unitCount: previewFlee ? Math.max(position.unitCount, 3) : position.unitCount,
    isLastUnitBeforeBoss: options.outcome === "win" && options.ending === "destroy",
    gear: engineGearFromLoadout(options.loadout),
    outcome: options.outcome,
  };
}

export function unitBattleSpec(options: {
  units: LearningUnit[];
  unitId?: string;
  subject?: string;
  loadout: BattleLoadout;
  outcome: "win" | "lose";
  isLastUnitBeforeBoss?: boolean;
}): UnitBattleSpec {
  const position = unitQuarterPosition(options.units, options.unitId);
  return {
    ...position,
    path: options.unitId ? position.path : battlePathForSubject(options.subject),
    isLastUnitBeforeBoss: options.isLastUnitBeforeBoss ?? position.isLastUnitBeforeBoss,
    gear: engineGearFromLoadout(options.loadout),
    outcome: options.outcome,
  };
}

export function webglAvailable(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function selectBattleRenderer(options: {
  preview?: boolean;
  bossSrc?: string;
  webgl?: boolean;
  engineFailed?: boolean;
  forceSprite?: boolean;
}): BattleRenderer {
  if (options.preview || options.bossSrc) return "sprite";
  if (options.forceSprite || options.engineFailed) return "sprite";
  const webgl = options.webgl ?? webglAvailable();
  return webgl ? "pixi" : "sprite";
}

export function variantForUnit(path: BattlePath, unitIndex: number, unitCount: number): string {
  return selectVariantForUnit(battleFamilyForPath(path), unitIndex, unitCount);
}

export function variantScale(path: BattlePath, variantId: string): number {
  const family = battleFamilyForPath(path);
  const variants = SKINS.families[family].variants as Record<string, { scale: number }>;
  return variants[variantId]?.scale ?? 1;
}

export { generateFight, selectVariantForUnit };
