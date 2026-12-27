import bossPack from "../../content/boss-config.json";
import type { Content, LearningModule, LearningUnit } from "../content/types";
import type { PlannedItem, Profile, QuestState } from "../model/types";
import { weaponOwned } from "../battle/catalog";
import { blankQuest } from "./quest";

export interface QuarterBoss {
  quarter: 1 | 2 | 3 | 4;
  progressPct: number;
  id: string;
  bossName: string;
  dungeonName: string;
  portrait: string;
  requiredGear: string[];
  requiredGearLabels: string[];
  rewardGold: number;
  taunt: string;
  victoryLine: string;
  defeatLine: string;
  videoUrl: string | null;
  videoReadyForBuild25?: boolean;
  isFinale?: boolean;
}

export const QUARTER_BOSSES = bossPack.quarterlyCheckpoints as QuarterBoss[];

const SLICES: Record<string, [number, number][]> = {
  Math: [[0, 7], [7, 14], [14, 21], [21, 28]],
  Reading: [[0, 3], [3, 6], [6, 9], [9, 13]],
  Logic: [[0, 1], [1, 2], [2, 3], [0, 3]],
};

export function bossArtUrl(portrait: string, base = import.meta.env.BASE_URL): string {
  const file = portrait.split("/").pop() ?? portrait;
  const prefix = base.endsWith("/") ? base : `${base}/`;
  return `${prefix}art/bosses/${file}`;
}

const BOSS_CUTOUTS: Record<number, string> = {
  1: "boss-q1-crypt-warden-cutout.png",
  2: "boss-q2-abyssal-shark-cutout.png",
  3: "boss-q3-shadow-lion-cutout.png",
  4: "boss-q4-obsidian-dragon-cutout.png",
};

export function bossCutoutFile(quarter: number): string {
  return BOSS_CUTOUTS[quarter] ?? BOSS_CUTOUTS[1]!;
}

export function bossCutoutUrl(quarter: number, base = import.meta.env.BASE_URL): string {
  return bossArtUrl(bossCutoutFile(quarter), base);
}

export function bossByQuarter(quarter: number): QuarterBoss {
  return QUARTER_BOSSES.find((boss) => boss.quarter === quarter) ?? QUARTER_BOSSES[0]!;
}

export function bossVictoryMode(videoUrl: string | null | undefined): "video" | "battle" {
  return videoUrl ? "video" : "battle";
}

export function quarterUnits(units: LearningUnit[], quarter: number): LearningUnit[] {
  return (["Math", "Reading", "Logic"] as const).flatMap((subject) => {
    const list = units.filter((unit) => unit.subject === subject).sort((a, b) => a.order - b.order);
    const slice = SLICES[subject]?.[quarter - 1] ?? [0, 0];
    return list.slice(slice[0], slice[1]);
  });
}

export function quarterModules(units: LearningUnit[], quarter: number): string[] {
  return quarterUnits(units, quarter).flatMap((unit) => unit.modules);
}

export function quarterForModule(units: LearningUnit[], moduleId: string): number {
  for (const quarter of [1, 2, 3, 4]) {
    if (quarterModules(units, quarter).includes(moduleId)) return quarter;
  }
  return 1;
}

export function gearOwnedForBoss(quest: QuestState | undefined, gearId: string): boolean {
  if (gearId === "oak-sword") return true;
  if (gearId === "hunter-bow" || gearId === "crystal-staff" || gearId === "flame-blade") return weaponOwned(quest, gearId);
  return !!quest?.owned.includes(gearId);
}

export function missingBossGear(quest: QuestState | undefined, boss: QuarterBoss): string[] {
  return boss.requiredGear.filter((id) => !gearOwnedForBoss(quest, id));
}

export function goldNeededForBoss(quest: QuestState | undefined, boss: QuarterBoss, costs: Record<string, number>): number {
  return missingBossGear(quest, boss).reduce((sum, id) => sum + (costs[id] ?? 0), 0);
}

export function quarterDefeated(quest: QuestState | undefined, quarter: number): boolean {
  const boss = bossByQuarter(quarter);
  return quest?.quarterBosses?.[boss.id]?.defeated === true;
}

/** A later quarter stays open when the previous boss is beaten, or when older progress already reached it. */
export function quarterOpen(profile: Profile, units: LearningUnit[], quarter: number): boolean {
  if (quarter <= 1) return true;
  if (quarterDefeated(profile.quest, quarter - 1)) return true;
  return quarterModules(units, quarter).some((id) => profile.modules[id]?.complete);
}

export function quarterModulesComplete(profile: Profile, units: LearningUnit[], quarter: number): boolean {
  return quarterModules(units, quarter).every((id) => profile.modules[id]?.complete);
}

export function equipBossGear(profile: Profile, boss: QuarterBoss): Profile {
  const quest = profile.quest ?? blankQuest();
  const equipped = { ...quest.equipped };
  for (const id of boss.requiredGear) {
    if (!gearOwnedForBoss(quest, id)) continue;
    if (id === "pet-fox") equipped.pet = id;
    else if (id === "cloak-star") equipped.cloak = id;
    else equipped.weapon = id;
  }
  return { ...profile, quest: { ...quest, equipped } };
}

export function applyQuarterVictory(profile: Profile, boss: QuarterBoss): Profile {
  const quest = profile.quest ?? blankQuest();
  const prior = quest.quarterBosses?.[boss.id];
  if (prior?.defeated) return profile;
  return {
    ...profile,
    quest: {
      ...quest,
      gold: quest.gold + boss.rewardGold,
      slain: quest.slain.includes(boss.id) ? quest.slain : [...quest.slain, boss.id],
      quarterBosses: { ...(quest.quarterBosses ?? {}), [boss.id]: { defeated: true, badge: boss.isFinale ? "grade-crown" : `quarter-${boss.quarter}` } },
      gradeCrown: boss.isFinale ? true : quest.gradeCrown,
    },
  };
}

export function planQuarterQuestions(content: Content, quarter: number, count = 12): PlannedItem[] {
  const modules = quarterUnits(content.units, quarter)
    .flatMap((unit) => unit.modules.map((id) => content.moduleById[id]))
    .filter((module): module is LearningModule => !!module);
  const bySubject: Record<string, LearningModule[]> = { Math: [], Reading: [], Logic: [] };
  for (const module of modules) (bySubject[module.subject] ?? (bySubject[module.subject] = [])).push(module);
  const subjects = ["Math", "Reading", "Logic"].filter((subject) => (bySubject[subject] ?? []).length > 0);
  const picked: LearningModule[] = [];
  let cursor = 0;
  while (picked.length < count && subjects.length > 0) {
    const subject = subjects[cursor % subjects.length]!;
    const pool = bySubject[subject]!;
    const module = pool[picked.length % pool.length]!;
    picked.push(module);
    cursor += 1;
  }
  return picked.map((module, slot) => ({
    skill_id: module.skill_id,
    template_id: module.template_id,
    module_id: module.id,
    tier: 2,
    easier: false,
    reason: "unit-test" as const,
    slot,
  }));
}

export function quarterSubjects(content: Content, quarter: number): string[] {
  return [...new Set(quarterUnits(content.units, quarter).map((unit) => unit.subject))];
}
