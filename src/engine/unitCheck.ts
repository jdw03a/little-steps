import type { LearningUnit, MasteryRules } from "../content/types";
import type { ModuleProgress, Profile } from "../model/types";
import { probeDecision, type ProbeTrial } from "./placement";
import { fullStarPoints } from "./path";

export const UNIT_CHECK_ITEM_CAP = 15;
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
 * One probe per skill, using the first module of that skill.
 * A long unit is sampled evenly so the check stays near 10 to 15 questions.
 */
export function planUnitProbes(unit: LearningUnit, moduleById: Record<string, { skill_id: string; template_id: string } | undefined>): SkillProbe[] {
  const groups: SkillProbe[] = [];
  for (const id of unit.modules) {
    const mod = moduleById[id];
    if (!mod) continue;
    const last = groups[groups.length - 1];
    if (last && last.skillId === mod.skill_id) last.moduleIds.push(id);
    else groups.push({ skillId: mod.skill_id, moduleIds: [id], templateId: mod.template_id, moduleId: id });
  }
  if (groups.length <= UNIT_CHECK_SKILL_CAP) return groups;
  const picked: SkillProbe[] = [];
  for (let index = 0; index < UNIT_CHECK_SKILL_CAP; index += 1) {
    const at = Math.round((index * (groups.length - 1)) / (UNIT_CHECK_SKILL_CAP - 1));
    const group = groups[at];
    if (group && !picked.includes(group)) picked.push(group);
  }
  return picked;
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
