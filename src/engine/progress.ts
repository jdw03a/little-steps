import type { GradeBand, LearningModule, LearningUnit, MasteryRules } from "../content/types";
import type { CheckpointReward, ModuleProgress, UnitProgress } from "../model/types";
import { starsFor } from "./path";

export const MILESTONES = [25, 50, 75, 100] as const;

export interface ProgressModule {
  id: string;
  grade?: string;
  subject: string;
}

export interface ProgressUnit {
  id: string;
  grade?: string;
  subject: string;
  name: string;
  order: number;
  modules: string[];
}

export interface Checkpoint {
  id: string;
  kind: "unit" | "milestone";
  label: string;
  position: number;
  lit: boolean;
  unitId?: string;
}

export interface GradeStanding {
  grade: string;
  label: string;
  status: "ready" | "future";
  modulesDone: number;
  modulesTotal: number;
  percent: number;
  starsEarned: number;
  starsPossible: number;
  unitsPassed: number;
  unitsTotal: number;
  complete: boolean;
  comingSoon: boolean;
  checkpoints: Checkpoint[];
  marker: number;
}

export interface SubjectJourney {
  subject: string;
  grades: GradeStanding[];
  /** The timeline to show first: the grade in progress, or the next grade when this one is finished. */
  working: GradeStanding;
  comingSoon: boolean;
}

export function gradeLabel(grade: string): string {
  return grade === "K" ? "Kindergarten" : `Grade ${grade}`;
}

export function checkpointKey(subject: string, grade: string, kind: "unit" | "milestone", key: string): string {
  return `${subject}:${grade}:${kind}:${key}`;
}

/** Completed modules out of every module for that grade and subject, rounded down. */
export function percentComplete(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.floor((done / total) * 100);
}

export function maxStars(rules: MasteryRules): number {
  return Math.max(3, ...rules.module.stars.map((tier) => tier.stars));
}

function sameBand(item: { subject: string; grade?: string }, subject: string, grade: string): boolean {
  return item.subject === subject && (item.grade ?? "K") === grade;
}

export function gradeStanding(
  band: GradeBand,
  subject: string,
  modules: ProgressModule[],
  units: ProgressUnit[],
  moduleProgress: Record<string, ModuleProgress>,
  unitProgress: Record<string, UnitProgress>,
  rules: MasteryRules,
): GradeStanding {
  const mine = modules.filter((mod) => sameBand(mod, subject, band.grade));
  const ownUnits = units
    .filter((unit) => sameBand(unit, subject, band.grade))
    .sort((a, b) => a.order - b.order);
  const modulesDone = mine.filter((mod) => moduleProgress[mod.id]?.complete).length;
  const modulesTotal = mine.length;
  const percent = percentComplete(modulesDone, modulesTotal);
  const cap = maxStars(rules);
  let starsEarned = 0;
  for (const mod of mine) {
    const row = moduleProgress[mod.id];
    if (row?.complete) starsEarned += starsFor(row.best_score, rules);
  }
  const unitsPassed = ownUnits.filter((unit) => unitProgress[unit.id]?.passed).length;
  const comingSoon = band.status === "future" || modulesTotal === 0;
  const complete = modulesTotal > 0 && modulesDone === modulesTotal && ownUnits.every((unit) => unitProgress[unit.id]?.passed === true);
  const checkpoints = comingSoon ? [] : buildCheckpoints(subject, band.grade, ownUnits, modulesTotal, percent, complete, unitProgress);
  return {
    grade: band.grade,
    label: band.label || gradeLabel(band.grade),
    status: band.status,
    modulesDone,
    modulesTotal,
    percent,
    starsEarned,
    starsPossible: modulesTotal * cap,
    unitsPassed,
    unitsTotal: ownUnits.length,
    complete,
    comingSoon,
    checkpoints,
    marker: percent / 100,
  };
}

export function buildCheckpoints(
  subject: string,
  grade: string,
  units: ProgressUnit[],
  modulesTotal: number,
  percent: number,
  complete: boolean,
  unitProgress: Record<string, UnitProgress>,
): Checkpoint[] {
  const checkpoints: Checkpoint[] = [];
  let seen = 0;
  for (const unit of units) {
    seen += unit.modules.length;
    const position = modulesTotal === 0 ? 1 : seen / modulesTotal;
    checkpoints.push({
      id: checkpointKey(subject, grade, "unit", unit.id),
      kind: "unit",
      label: unit.name,
      position,
      lit: unitProgress[unit.id]?.passed === true,
      unitId: unit.id,
    });
  }
  for (const mark of MILESTONES) {
    checkpoints.push({
      id: checkpointKey(subject, grade, "milestone", String(mark)),
      kind: "milestone",
      label: `${mark}%`,
      position: mark / 100,
      lit: mark === 100 ? percent >= 100 || complete : percent >= mark,
    });
  }
  return checkpoints.sort((a, b) => a.position - b.position || (a.kind === "milestone" ? -1 : 1));
}

export function subjectJourney(
  bands: GradeBand[],
  subject: string,
  modules: ProgressModule[],
  units: ProgressUnit[],
  moduleProgress: Record<string, ModuleProgress>,
  unitProgress: Record<string, UnitProgress>,
  rules: MasteryRules,
): SubjectJourney {
  const grades = bands.map((band) => gradeStanding(band, subject, modules, units, moduleProgress, unitProgress, rules));
  let working = grades[0];
  if (!working) {
    working = {
      grade: "K",
      label: "Kindergarten",
      status: "ready",
      modulesDone: 0,
      modulesTotal: 0,
      percent: 0,
      starsEarned: 0,
      starsPossible: 0,
      unitsPassed: 0,
      unitsTotal: 0,
      complete: false,
      comingSoon: true,
      checkpoints: [],
      marker: 0,
    };
  }
  for (const grade of grades) {
    working = grade;
    if (!grade.complete) break;
  }
  return { subject, grades, working, comingSoon: working.comingSoon };
}

/** The play trail stays on the latest grade that actually has games. */
export function playableGrade(journey: SubjectJourney): string {
  if (journey.working.modulesTotal > 0) return journey.working.grade;
  const ready = [...journey.grades].reverse().find((grade) => grade.modulesTotal > 0);
  return ready?.grade ?? journey.working.grade;
}

export function attachReward(rewards: Record<string, CheckpointReward>, id: string, note: string): Record<string, CheckpointReward> {
  const text = note.trim();
  const next = { ...rewards };
  if (!text) {
    delete next[id];
    return next;
  }
  const prev = rewards[id];
  next[id] = { note: text, given: prev?.given ?? false, opened: prev?.opened ?? false };
  return next;
}

export function openReward(rewards: Record<string, CheckpointReward>, id: string): Record<string, CheckpointReward> {
  const prev = rewards[id];
  if (!prev) return rewards;
  return { ...rewards, [id]: { ...prev, opened: true } };
}

export function markRewardGiven(rewards: Record<string, CheckpointReward>, id: string, given = true): Record<string, CheckpointReward> {
  const prev = rewards[id];
  if (!prev) return rewards;
  return { ...rewards, [id]: { ...prev, given } };
}

export function rewardReady(checkpoint: Checkpoint, reward: CheckpointReward | undefined): boolean {
  return Boolean(checkpoint.lit && reward && !reward.opened && reward.note);
}

export function orderedUnits(units: LearningUnit[], grades: GradeBand[], subject: string): LearningUnit[] {
  const rank = new Map(grades.map((grade, index) => [grade.grade, index]));
  return units
    .filter((unit) => unit.subject === subject)
    .sort((a, b) => (rank.get(a.grade ?? "K") ?? 0) - (rank.get(b.grade ?? "K") ?? 0) || a.order - b.order);
}

export function unitSummary(
  unit: LearningUnit,
  modules: LearningModule[],
  moduleProgress: Record<string, ModuleProgress>,
  passed: boolean,
  rules: MasteryRules,
  index: number,
): string {
  const rows = unit.modules.map((id) => modules.find((mod) => mod.id === id)).filter((mod): mod is LearningModule => !!mod);
  const done = rows.filter((mod) => moduleProgress[mod.id]?.complete).length;
  const stars = rows.reduce((sum, mod) => {
    const row = moduleProgress[mod.id];
    return sum + (row?.complete ? starsFor(row.best_score, rules) : 0);
  }, 0);
  const possible = rows.length * maxStars(rules);
  return `Unit ${index + 1}: ${unit.name}, ${done}/${rows.length} modules, ${stars}/${possible} stars, test ${passed ? "passed" : "not passed"}`;
}
