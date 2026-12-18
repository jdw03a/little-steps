import type { Skill } from "../content/types";
import type { MasteryRules } from "../content/types";
import type { Profile } from "../model/types";
import { allAncestors, allDescendants, markPlacedMastered } from "./mastery";
import { blankSkill } from "../model/types";

export interface ProbeTrial {
  correct: boolean;
  firstTry: boolean;
  hinted: boolean;
}

export function probeDecision(trials: ProbeTrial[]): "pass" | "fail" | "continue" {
  const strong = (trial: ProbeTrial) => trial.correct && trial.firstTry && !trial.hinted;
  if (trials.length >= 2 && trials.length < 3) {
    if (trials.every(strong)) return "pass";
    if (trials.every((trial) => !trial.correct)) return "fail";
    return "continue";
  }
  if (trials.length >= 3) {
    return trials.filter(strong).length >= 2 ? "pass" : "fail";
  }
  return "continue";
}

export function nextAnchor(
  anchors: string[],
  skills: Skill[],
  placed: Set<string>,
  notYet: Set<string>,
): string | null {
  const open = anchors.filter((id) => !placed.has(id) && !notYet.has(id));
  let best: string | null = null;
  let bestScore = -1;
  for (const id of open) {
    const ancestors = allAncestors(id, skills).filter((item) => !placed.has(item) && !notYet.has(item)).length;
    const descendants = allDescendants(id, skills).filter((item) => !placed.has(item) && !notYet.has(item)).length;
    const score = Math.min(ancestors + 1, descendants + 1);
    if (score > bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

export function placementShouldStop(failsInARow: number, anchorsLeft: number): boolean {
  return anchorsLeft === 0 || failsInARow >= 2;
}

export function applyPlacementPass(profile: Profile, skillId: string, skills: Skill[], rules: MasteryRules, today: string): Profile {
  const ids = [skillId, ...allAncestors(skillId, skills)];
  const nextSkills = { ...profile.skills };
  for (const id of ids) {
    nextSkills[id] = markPlacedMastered(nextSkills[id] ?? blankSkill(), today, rules);
  }
  const placed = Array.from(new Set([...profile.placement.placed, ...ids]));
  return { ...profile, skills: nextSkills, placement: { ...profile.placement, placed } };
}

export function applyPlacementFail(profile: Profile, skillId: string, skills: Skill[]): Profile {
  const ids = [skillId, ...allDescendants(skillId, skills)];
  const nextSkills = { ...profile.skills };
  for (const id of ids) {
    const prev = nextSkills[id] ?? blankSkill();
    nextSkills[id] = { ...blankSkill(), state: "locked", window: prev.window, days: prev.days };
  }
  const notYet = Array.from(new Set([...profile.placement.not_yet, ...ids]));
  return { ...profile, skills: nextSkills, placement: { ...profile.placement, not_yet: notYet } };
}
