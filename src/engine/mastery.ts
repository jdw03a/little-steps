import type { Content, MasteryRules, Skill } from "../content/types";
import type { AttemptLog, Profile, SkillState, WordProgress } from "../model/types";
import { blankSkill } from "../model/types";
import { addDays } from "./dates";

export interface AttemptInput {
  skill_id: string;
  item_id: string;
  answer_type: string;
  correct: boolean;
  tries: number;
  hints_used: number;
  response_ms: number;
  session_id: string;
  ts: string;
  word?: { word: string; set: number };
  /** Review items are scored as a batch of 3, not one by one. */
  review?: boolean;
}

export interface AttemptResult {
  profile: Profile;
  score: number;
  justMastered: boolean;
  steppedBack: boolean;
  prereqId?: string;
}

export function scoreValue(correct: boolean, tries: number, hintsUsed: number, rules: MasteryRules): number {
  if (!correct) return rules.mastery.scoring.wrong;
  if (tries <= 1 && hintsUsed === 0) return rules.mastery.scoring.correct_first_try_no_hint;
  return rules.mastery.scoring.correct_after_hint_or_retry;
}

export function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, n) => sum + n, 0) / values.length;
}

export function qualifiesForMastery(state: SkillState, rules: MasteryRules, sightComplete: boolean): boolean {
  const window = state.window.slice(-rules.mastery.window_items);
  if (window.length < rules.mastery.min_items) return false;
  if (new Set(state.days).size < rules.mastery.min_distinct_days) return false;
  if (average(window) < rules.mastery.threshold) return false;
  return sightComplete;
}

export function sightSetComplete(
  words: { word: string }[],
  progress: Record<string, WordProgress>,
  rules: MasteryRules,
): boolean {
  const need = rules.sight_words_extra;
  return words.every((word) => {
    const row = progress[word.word];
    return !!row && row.correct >= need.per_word_correct && row.days.length >= need.across_days;
  });
}

function directPrereq(skill: Skill | undefined): string | undefined {
  return skill?.prerequisites[0];
}

export function allAncestors(id: string, skills: Skill[]): string[] {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (current: string) => {
    for (const pre of byId.get(current)?.prerequisites ?? []) {
      if (seen.has(pre)) continue;
      seen.add(pre);
      out.push(pre);
      walk(pre);
    }
  };
  walk(id);
  return out;
}

export function allDescendants(id: string, skills: Skill[]): string[] {
  const children = new Map<string, string[]>();
  for (const skill of skills) {
    for (const pre of skill.prerequisites) {
      const list = children.get(pre) ?? [];
      list.push(skill.id);
      children.set(pre, list);
    }
  }
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (current: string) => {
    for (const child of children.get(current) ?? []) {
      if (seen.has(child)) continue;
      seen.add(child);
      out.push(child);
      walk(child);
    }
  };
  walk(id);
  return out;
}

export function recordSkillAttempt(
  state: SkillState,
  score: number,
  today: string,
  rules: MasteryRules,
  sightComplete: boolean,
): { state: SkillState; justMastered: boolean; steppedBack: boolean } {
  const days = state.days.includes(today) ? state.days : [...state.days, today];
  let next: SkillState = {
    ...state,
    window: [...state.window, score].slice(-40),
    days,
    streak_miss: score === 0 ? state.streak_miss + 1 : 0,
  };
  const recent = next.window.slice(-rules.step_back.window_items);
  const low = recent.length >= rules.step_back.window_items && average(recent) < rules.step_back.below;
  const misses = next.streak_miss >= rules.step_back.consecutive_misses;
  let steppedBack = false;
  if (next.state === "practicing" && (misses || low)) {
    if (!next.step_back) steppedBack = true;
    next = { ...next, step_back: true, needs_review: true };
  }
  if (next.step_back && next.streak_miss === 0) {
    const tail = next.window.slice(-2);
    if (tail.length === 2 && tail.every((n) => n > 0)) next = { ...next, step_back: false };
  }
  let justMastered = false;
  if (next.state === "practicing" && qualifiesForMastery(next, rules, sightComplete)) {
    next = {
      ...next,
      state: "mastered",
      mastered_on: today,
      step_back: false,
      needs_review: false,
      review: { step: 0, next_due: addDays(today, rules.spaced_review.gaps_days[0] ?? 1), checks_left: 0 },
    };
    justMastered = true;
  }
  return { state: next, justMastered, steppedBack };
}

export function finalizeReview(
  profile: Profile,
  skillId: string,
  correct: number,
  total: number,
  rules: MasteryRules,
  today: string,
): Profile {
  const state = profile.skills[skillId];
  if (!state) return profile;
  const scores = [...Array(correct).fill(1), ...Array(Math.max(0, total - correct)).fill(0)];
  const withWindow: SkillState = { ...state, window: [...state.window, ...scores].slice(-40) };
  const verifying = (withWindow.review?.checks_left ?? 0) > 0;
  const pass = verifying ? correct === total && total > 0 : correct >= rules.spaced_review.pass_min_correct;
  let next: SkillState;
  if (!pass) {
    next = {
      ...withWindow,
      state: "practicing",
      placed: false,
      review: null,
      needs_review: true,
      step_back: true,
      mastered_on: undefined,
    };
  } else {
    const step = (withWindow.review?.step ?? 0) + 1;
    const gaps = rules.spaced_review.gaps_days;
    const gap = gaps[Math.min(step, gaps.length - 1)] ?? 14;
    next = {
      ...withWindow,
      state: "mastered",
      needs_review: false,
      step_back: false,
      review: {
        step,
        next_due: addDays(today, gap),
        checks_left: Math.max(0, (withWindow.review?.checks_left ?? 0) - 1),
      },
    };
  }
  return { ...profile, skills: { ...profile.skills, [skillId]: next } };
}

export function finalizePrereqCheck(profile: Profile, prereqId: string, correct: number, total: number, rules: MasteryRules): Profile {
  if (total === 0 || correct >= rules.spaced_review.pass_min_correct) return profile;
  const state = profile.skills[prereqId] ?? blankSkill();
  const next: SkillState = {
    ...state,
    state: "practicing",
    placed: false,
    review: null,
    needs_review: true,
    step_back: true,
    mastered_on: undefined,
  };
  return { ...profile, skills: { ...profile.skills, [prereqId]: next } };
}

function noteWord(profile: Profile, word: string, correct: boolean, today: string, rules: MasteryRules): Profile {
  if (!correct) return profile;
  const prev = profile.words[word] ?? { correct: 0, days: [], state: "learning" as const };
  const days = prev.days.includes(today) ? prev.days : [...prev.days, today];
  const count = prev.correct + 1;
  const known = count >= rules.sight_words_extra.per_word_correct && days.length >= rules.sight_words_extra.across_days;
  const row: WordProgress = { correct: count, days, state: known ? "known" : "learning" };
  return { ...profile, words: { ...profile.words, [word]: row } };
}

export function sightSetForSkill(content: Content, skillId: string): number | null {
  for (const template of content.templatesBySkill[skillId] ?? []) {
    if (typeof template.word_mastery_set === "number") return template.word_mastery_set;
  }
  return null;
}

function isSightComplete(content: Content, profile: Profile, skillId: string): boolean {
  const setNumber = sightSetForSkill(content, skillId);
  if (setNumber == null) return true;
  const words = content.banks.dolch.filter((word) => word.set === setNumber);
  return sightSetComplete(words, profile.words, content.rules);
}

export function applyAttempt(profile: Profile, input: AttemptInput, content: Content, today: string): AttemptResult {
  const rules = content.rules;
  const score = scoreValue(input.correct, input.tries, input.hints_used, rules);
  let next = input.word ? noteWord(profile, input.word.word, input.correct, today, rules) : profile;
  const log: AttemptLog = {
    item_id: input.item_id,
    skill_id: input.skill_id,
    answer_type: input.answer_type,
    correct: input.correct,
    tries: input.tries,
    hints_used: input.hints_used,
    response_ms: input.response_ms,
    ts: input.ts,
    session_id: input.session_id,
    score: input.review ? 0 : score,
  };
  next = { ...next, attempts: [...next.attempts, log].slice(-800) };
  if (input.review) {
    return { profile: next, score, justMastered: false, steppedBack: false };
  }
  const prev = next.skills[input.skill_id] ?? blankSkill();
  const base: SkillState = prev.state === "locked" ? { ...prev, state: "practicing" } : prev;
  const recorded = recordSkillAttempt(base, score, today, rules, isSightComplete(content, next, input.skill_id));
  next = { ...next, skills: { ...next.skills, [input.skill_id]: recorded.state } };
  const prereqId = recorded.steppedBack ? directPrereq(content.skillById[input.skill_id]) : undefined;
  return { profile: next, score, justMastered: recorded.justMastered, steppedBack: recorded.steppedBack, prereqId };
}

export function prereqsMet(skill: Skill, skills: Record<string, SkillState>): boolean {
  return skill.prerequisites.every((id) => skills[id]?.state === "mastered");
}

export function unlockFrontier(profile: Profile, content: Content): Profile {
  const rules = content.rules;
  const skills = { ...profile.skills };
  for (const subject of ["Math", "Reading"]) {
    const pool = content.skills.filter((s) => s.subject === subject);
    let practicing = pool.filter((s) => skills[s.id]?.state === "practicing").length;
    const candidates = pool
      .filter((s) => (skills[s.id]?.state ?? "locked") === "locked")
      .filter((s) => !rules.step_up.require_all_prerequisites_mastered || prereqsMet(s, skills))
      .sort((a, b) => a.level - b.level || (content.skillIndex[a.id] ?? 0) - (content.skillIndex[b.id] ?? 0));
    for (const skill of candidates) {
      if (practicing >= rules.step_up.max_in_progress_per_subject) break;
      skills[skill.id] = { ...(skills[skill.id] ?? blankSkill()), state: "practicing" };
      practicing += 1;
    }
  }
  return { ...profile, skills };
}

export function setSkillManual(
  profile: Profile,
  skillId: string,
  target: "locked" | "practicing" | "mastered" | "needs_review",
  today: string,
  rules: MasteryRules,
): Profile {
  const prev = profile.skills[skillId] ?? blankSkill();
  let next: SkillState = { ...prev };
  if (target === "locked") next = { ...blankSkill(), state: "locked" };
  if (target === "practicing") next = { ...prev, state: "practicing", needs_review: false, step_back: false };
  if (target === "needs_review") next = { ...prev, state: "practicing", needs_review: true, step_back: true };
  if (target === "mastered") {
    next = {
      ...prev,
      state: "mastered",
      mastered_on: prev.mastered_on ?? today,
      needs_review: false,
      step_back: false,
      review: prev.review ?? { step: 0, next_due: addDays(today, rules.spaced_review.gaps_days[0] ?? 1), checks_left: 0 },
    };
  }
  return { ...profile, skills: { ...profile.skills, [skillId]: next } };
}

export function markPlacedMastered(state: SkillState, today: string, rules: MasteryRules): SkillState {
  return {
    ...blankSkill(),
    state: "mastered",
    placed: true,
    mastered_on: today,
    days: [today],
    needs_review: false,
    step_back: false,
    review: { step: 0, next_due: addDays(today, rules.spaced_review.gaps_days[0] ?? 1), checks_left: 2 },
    window: state.window,
  };
}
