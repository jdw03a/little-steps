import type { LearningModule, LearningUnit, MasteryRules } from "../content/types";
import type { ModuleProgress, UnitProgress } from "../model/types";
import { addDays } from "./dates";
import { scoreValue } from "./mastery";

export type MapNodeState = "locked" | "available" | "completed" | "rest";

export interface AnswerPoint {
  correct: boolean;
  tries: number;
  hints: number;
}

export function blankModuleProgress(): ModuleProgress {
  return { lesson_done: false, best_score: 0, complete: false, runs: 0, review: null };
}

export function practicePoints(answers: AnswerPoint[], rules: MasteryRules): number {
  return answers.reduce((sum, answer) => sum + scoreValue(answer.correct, answer.tries, answer.hints, rules), 0);
}

export function modulePassed(points: number, rules: MasteryRules): boolean {
  return points >= rules.module.pass_points;
}

export function fullStarPoints(rules: MasteryRules): number {
  const top = [...(rules.module.stars ?? [])].sort((a, b) => b.stars - a.stars)[0];
  return top?.points ?? rules.module.pass_points;
}

export function starsFor(score: number, rules: MasteryRules): 0 | 1 | 2 | 3 {
  const floored = Math.floor(score);
  const tiers = [...(rules.module.stars ?? [])].sort((a, b) => b.points - a.points);
  for (const tier of tiers) {
    if (floored >= tier.points) return tier.stars;
  }
  return 0;
}

export function starMarks(score: number, rules: MasteryRules, complete: boolean): string {
  const filled = complete ? starsFor(score, rules) : 0;
  return "★".repeat(filled) + "☆".repeat(3 - filled);
}

export function questionsPerModule(moduleCount: number, rules: MasteryRules): number {
  return moduleCount <= 5 ? rules.unit_test.questions_per_module_up_to_5 : rules.unit_test.questions_per_module_over_5;
}

export function scoreUnitTest(points: number[], unanswered: number): { points: number; total: number; ratio: number } {
  const earned = points.reduce((sum, value) => sum + value, 0);
  const total = points.length + unanswered;
  return { points: earned, total, ratio: total === 0 ? 0 : earned / total };
}

export function unitTestPassed(ratio: number, rules: MasteryRules, passPercent?: number): boolean {
  const threshold = passPercent == null ? rules.unit_test.pass_threshold : passPercent / 100;
  return ratio >= threshold;
}

export function timedOut(startedMs: number, nowMs: number, minutes: number): boolean {
  return nowMs - startedMs >= minutes * 60 * 1000;
}

export function sunPhase(startedMs: number, nowMs: number, minutes: number): number {
  const span = Math.max(1, minutes * 60 * 1000);
  return Math.max(0, Math.min(1, (nowMs - startedMs) / span));
}

export function retryOpen(lockedUntil: string | undefined, today: string): boolean {
  if (!lockedUntil) return true;
  return today >= lockedUntil;
}

export function subjectUnits(units: LearningUnit[], subject: string, grade?: string): LearningUnit[] {
  return units
    .filter((unit) => unit.subject === subject && (grade == null || unit.grade == null || unit.grade === grade))
    .sort((a, b) => a.order - b.order);
}

export function previousUnit(units: LearningUnit[], unit: LearningUnit): LearningUnit | undefined {
  const list = subjectUnits(units, unit.subject, unit.grade);
  const index = list.findIndex((item) => item.id === unit.id);
  return index > 0 ? list[index - 1] : undefined;
}

export function unitOpen(units: LearningUnit[], unit: LearningUnit, progress: Record<string, UnitProgress>): boolean {
  const prev = previousUnit(units, unit);
  if (!prev) return true;
  return progress[prev.id]?.passed === true;
}

export function modulesComplete(unit: LearningUnit, modules: Record<string, ModuleProgress>): boolean {
  return unit.modules.every((id) => modules[id]?.complete);
}

export function moduleMapState(
  units: LearningUnit[],
  unit: LearningUnit,
  moduleId: string,
  modules: Record<string, ModuleProgress>,
  unitProgress: Record<string, UnitProgress>,
): { state: MapNodeState; blockedBy?: string } {
  if (!unitOpen(units, unit, unitProgress)) {
    const prev = previousUnit(units, unit);
    return { state: "locked", blockedBy: prev ? `${prev.name} checkpoint` : "the checkpoint" };
  }
  const progress = modules[moduleId];
  if (progress?.complete) return { state: "completed" };
  const index = unit.modules.indexOf(moduleId);
  if (index <= 0) return { state: "available" };
  const prevId = unit.modules[index - 1]!;
  if (modules[prevId]?.complete) return { state: "available" };
  return { state: "locked", blockedBy: prevId };
}

export function unitTestMapState(
  units: LearningUnit[],
  unit: LearningUnit,
  modules: Record<string, ModuleProgress>,
  unitProgress: Record<string, UnitProgress>,
  today: string,
): { state: MapNodeState; blockedBy?: string } {
  if (!unitOpen(units, unit, unitProgress)) {
    const prev = previousUnit(units, unit);
    return { state: "locked", blockedBy: prev ? `${prev.name} checkpoint` : "the checkpoint" };
  }
  if (unitProgress[unit.id]?.passed) return { state: "completed" };
  if (!modulesComplete(unit, modules)) {
    const missing = unit.modules.find((id) => !modules[id]?.complete);
    return { state: "locked", blockedBy: missing };
  }
  if (!retryOpen(unitProgress[unit.id]?.locked_until, today)) return { state: "rest" };
  return { state: "available" };
}

export function exerciseQuestionCount(settings: { exercise_questions?: 3 | 5 | 8 | null }, rules: MasteryRules): number {
  const value = settings.exercise_questions;
  if (value === 3 || value === 5 || value === 8) return value;
  return rules.module.questions;
}

/** Keep pass and star marks fair when an exercise asks fewer than the usual 10 questions. */
export function scaledModuleRules(rules: MasteryRules, scored: number): MasteryRules {
  const base = rules.module.questions || 10;
  if (scored === base) return rules;
  const scale = scored / base;
  return {
    ...rules,
    module: {
      ...rules.module,
      questions: scored,
      pass_points: rules.module.pass_points * scale,
      stars: (rules.module.stars ?? []).map((tier) => ({ ...tier, points: tier.points * scale })),
    },
  };
}

export function applyPracticeResult(
  prev: ModuleProgress | undefined,
  points: number,
  today: string,
  rules: MasteryRules,
  scoredCount = rules.module.questions,
): ModuleProgress {
  const scaled = scaledModuleRules(rules, scoredCount);
  const base = prev ?? blankModuleProgress();
  const passed = modulePassed(points, scaled);
  const complete = base.complete || passed;
  const best = Math.max(base.best_score, points);
  let review = base.review;
  if (passed && !base.complete) {
    review = { step: 0, next_due: addDays(today, scaled.spaced_review.gaps_days[0] ?? 1) };
  }
  return { lesson_done: true, best_score: best, complete, runs: base.runs + 1, review, tested_out: base.tested_out, challenge_badge: base.challenge_badge };
}

/** Record a stopped or expired boss check as a failed attempt, which starts the retry wait. */
export function abandonUnitTest(prev: UnitProgress | undefined, today: string, retryDays: number): UnitProgress {
  return applyUnitResult(prev, 0, false, today, [], retryDays);
}

export function applyUnitResult(
  prev: UnitProgress | undefined,
  ratio: number,
  passed: boolean,
  today: string,
  missed: string[],
  retryDays: number,
): UnitProgress {
  const history = [...(prev?.history ?? []), { date: today, ratio, passed, missed }];
  const already = prev?.passed === true;
  return {
    passed: already || passed,
    best_ratio: Math.max(prev?.best_ratio ?? 0, ratio),
    locked_until: passed || already ? undefined : addDays(today, retryDays),
    history,
  };
}

export function weakestModules(missed: string[]): string[] {
  const counts = new Map<string, number>();
  for (const id of missed) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id]) => id);
}

export function isPictureTyped(module: LearningModule): boolean {
  return module.answer_type === "number-pad" && module.template_id.endsWith("picture");
}

export function isPlainTyped(module: LearningModule): boolean {
  return module.answer_type === "number-pad" && !isPictureTyped(module);
}

/** Unit checks use the plain typed problem when a skill has one. Counting-only skills keep the picture step. */
export function unitTestModules(unit: LearningUnit, allModules: LearningModule[]): LearningModule[] {
  const byId = new Map(allModules.map((module) => [module.id, module]));
  const skillsWithPlain = new Set(allModules.filter(isPlainTyped).map((module) => module.skill_id));
  const chosen: LearningModule[] = [];
  for (const id of unit.modules) {
    const module = byId.get(id);
    if (!module) continue;
    if (isPictureTyped(module) && skillsWithPlain.has(module.skill_id)) continue;
    chosen.push(module);
  }
  return chosen;
}

export function planModuleQuestions(module: LearningModule, count: number, easier: boolean) {
  return Array.from({ length: count }, (_, slot) => ({
    skill_id: module.skill_id,
    template_id: module.template_id,
    module_id: module.id,
    tier: easier ? 1 : 2,
    easier,
    reason: "practice" as const,
    slot,
  }));
}

export function challengeCountFor(rules: MasteryRules, grade = "K"): number {
  const configured = rules.challenge?.count_by_grade?.[grade];
  if (typeof configured === "number") return configured;
  return rules.challenge?.default_count ?? 1;
}

/** Scored questions, then the bonus challenges for this grade. Challenges are not scored. Quick Test (3) skips the bonus. */
export function planPracticeQuestions(
  module: LearningModule,
  rules: MasteryRules,
  easier: boolean,
  questions?: number | null,
) {
  const scoredCount = questions === 3 || questions === 5 || questions === 8 ? questions : rules.module.questions;
  const scored = planModuleQuestions(module, scoredCount, easier);
  if (scoredCount === 3) return scored;
  const extra = challengeCountFor(rules, module.grade ?? "K");
  const challenges = Array.from({ length: extra }, () => ({
    skill_id: module.skill_id,
    template_id: module.template_id,
    module_id: module.id,
    tier: 2,
    easier: false,
    reason: "challenge" as const,
  }));
  return [...scored, ...challenges];
}
