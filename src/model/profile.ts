import type { Content } from "../content/types";
import type { Profile } from "./types";
import { blankSkill } from "./types";
import { addDays, localISO } from "../engine/dates";
import { unlockFrontier } from "../engine/mastery";
import { fullStarPoints } from "../engine/path";
import { blankQuest, migrateQuest } from "../engine/quest";

export function newProfile(content: Content, nickname: string, avatar: string, today: string, id = ""): Profile {
  const skills: Profile["skills"] = {};
  for (const skill of content.skills) skills[skill.id] = blankSkill();
  const profile: Profile = {
    id: id || (globalThis.crypto?.randomUUID?.() ?? `child-${today}-${nickname}`),
    nickname: nickname.trim(),
    avatar,
    created: today,
    placement: { math: "pending", reading: "pending", placed: [], not_yet: [] },
    skills,
    words: {},
    attempts: [],
    sessions: [],
    stars_total: 0,
    debug_day_offset: 0,
    live: null,
    practice_focus: null,
    progress_version: 2,
    modules: {},
    units: {},
    rewards: {},
    concept_watched: {},
    unit_checks: {},
    quest: blankQuest(),
  };
  return migrateQuest(unlockFrontier(profile, content), content);
}

/** Mastered skills become completed modules. A unit is passed only when every module in it was mastered. A tested-out module keeps 3 stars. */
export function migrateProfile(profile: Profile, content: Content): Profile {
  const full = fullStarPoints(content.rules);
  const lifted: Profile["modules"] = { ...(profile.modules ?? {}) };
  for (const [id, row] of Object.entries(lifted)) {
    if (row?.tested_out && row.best_score < full) lifted[id] = { ...row, best_score: full, complete: true };
  }
  const base: Profile = {
    ...profile,
    modules: lifted,
    rewards: profile.rewards ?? {},
    concept_watched: profile.concept_watched ?? {},
    unit_checks: profile.unit_checks ?? {},
    quest: profile.quest ?? blankQuest(),
  };
  if (base.progress_version === 2 && base.modules && base.units) return migrateQuest(base, content);
  const modules: Profile["modules"] = { ...lifted };
  for (const mod of content.modules ?? []) {
    if (modules[mod.id]) continue;
    if (profile.skills[mod.skill_id]?.state === "mastered") {
      modules[mod.id] = { lesson_done: true, best_score: 10, complete: true, runs: 1, review: null };
    }
  }
  const units: Profile["units"] = { ...(profile.units ?? {}) };
  for (const unit of content.units ?? []) {
    if (units[unit.id]) continue;
    if (unit.modules.every((id) => modules[id]?.complete)) {
      units[unit.id] = { passed: true, best_ratio: 1, history: [] };
    }
  }
  return migrateQuest({ ...base, progress_version: 2, modules, units }, content);
}

export const AVATARS = ["🦊", "🦉", "🐻", "🐸", "🐱", "🐟", "⭐", "🤖"];

export function profileToday(profile: { debug_day_offset: number }, now = new Date()): string {
  return addDays(localISO(now), profile.debug_day_offset || 0);
}
