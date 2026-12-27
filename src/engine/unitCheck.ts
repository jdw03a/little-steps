import type { LearningUnit, MasteryRules } from "../content/types";
import type { ModuleProgress, Profile } from "../model/types";
import { probeDecision, type ProbeTrial } from "./placement";
import { fullStarPoints, modulesComplete } from "./path";

export const UNIT_CHECK_ITEM_CAP = 18;
export const UNIT_CHECK_SKILL_CAP = 6;

export interface SkillProbe {
  skillId: string;
  /** Every module of this skill in the unit. A pass marks all of them. */
  moduleIds: string[];
  templateId: string;
  /** The module whose generator supplies the questions. */
  moduleId: string;
}

/**
 * One probe per module, so every skill and template in the unit is asked.
 * Passing a probe marks only that module.
 */
export function planUnitProbes(unit: LearningUnit, moduleById: Record<string, { skill_id: string; template_id: string } | undefined>): SkillProbe[] {
  const probes: SkillProbe[] = [];
  for (const id of unit.modules) {
    const mod = moduleById[id];
    if (!mod) continue;
    probes.push({ skillId: mod.skill_id, moduleIds: [id], templateId: mod.template_id, moduleId: id });
  }
  return probes;
}

/** 2 matching answers settle the skill. A split gets one more question. At the cap, a split counts as not yet. */
export function probeStep(trials: ProbeTrial[], asked: number): "pass" | "fail" | "continue" {
  const decision = probeDecision(trials);
  if (decision === "continue" && asked >= UNIT_CHECK_ITEM_CAP) return "fail";
  return decision;
}

/** Marks demonstrated modules complete with 3 stars. Never lowers a score or clears a finished module. */
export function applyUnitCheck(profile: Profile, unitId: string, knownModuleIds: string[], skillIds: string[], today: string, rules: MasteryRules): Profile {
  const full = fullStarPoints(rules);
  const modules: Record<string, ModuleProgress> = { ...profile.modules };
  for (const id of knownModuleIds) {
    const prev = modules[id];
    if (prev?.complete && !prev.tested_out) continue;
    if (prev?.complete && (prev.best_score ?? 0) >= full) continue;
    modules[id] = {
      lesson_done: true,
      best_score: Math.max(prev?.best_score ?? 0, full),
      complete: true,
      runs: prev?.runs ?? 0,
      review: prev?.review ?? null,
      challenge_badge: prev?.challenge_badge,
      tested_out: true,
    };
  }
  const previous = profile.unit_checks?.[unitId];
  const testedOut = Array.from(new Set([...(previous?.tested_out ?? []), ...skillIds]));
  return {
    ...profile,
    modules,
    unit_checks: { ...(profile.unit_checks ?? {}), [unitId]: { date: today, tested_out: testedOut } },
  };
}

/** A pretest that clears every module also passes the unit, so the realm node can turn gold. */
export function passUnitIfModulesComplete(
  profile: Profile,
  unit: LearningUnit,
): { profile: Profile; newlyPassed: boolean } {
  if (profile.units[unit.id]?.passed) return { profile, newlyPassed: false };
  if (!modulesComplete(unit, profile.modules)) return { profile, newlyPassed: false };
  const prev = profile.units[unit.id];
  return {
    newlyPassed: true,
    profile: {
      ...profile,
      units: {
        ...profile.units,
        [unit.id]: {
          passed: true,
          best_ratio: Math.max(prev?.best_ratio ?? 0, 1),
          history: prev?.history ?? [],
        },
      },
    },
  };
}
