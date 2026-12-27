import type { Content, LearningModule, LearningUnit } from "../content/types";
import type { Profile, QuestState } from "../model/types";

export interface QuestPack {
  realms: { subject: string; name: string; blurb: string }[];
  monsterNames: Record<string, string[]>;
  monsterEmoji: Record<string, string[]>;
  bossEmoji: Record<string, string>;
  gearPieces: string[];
  heroEmoji: string;
  optional: { id: string; name: string; kind: "pet" | "helmet" | "cloak" | "weapon"; cost: number; emoji: string }[];
  lines: Record<string, string>;
}

export function blankQuest(): QuestState {
  return { gold: 0, owned: [], equipped: {}, slain: [], relocked: [], paidModules: [], paidChallenges: [], migrated: false, heardOpening: false, quarterBosses: {}, gradeCrown: false };
}

export function gearId(moduleId: string): string {
  return `gear:${moduleId}`;
}

export function gearName(unit: LearningUnit, index: number, pack: QuestPack): string {
  const piece = pack.gearPieces[index % pack.gearPieces.length] ?? "Shield";
  return `${piece} of ${unit.name}`;
}

export function monsterFor(module: LearningModule, pack: QuestPack, index: number): { name: string; emoji: string } {
  const names = pack.monsterNames[module.subject] ?? ["Monster"];
  const emoji = pack.monsterEmoji[module.subject] ?? ["👾"];
  return { name: names[index % names.length] ?? "Monster", emoji: emoji[index % emoji.length] ?? "👾" };
}

export function bossFor(unit: LearningUnit, pack: QuestPack): { name: string; emoji: string } {
  return { name: `Boss of ${unit.name}`, emoji: pack.bossEmoji[unit.subject] ?? "🐉" };
}

export function unitGear(unit: LearningUnit, pack: QuestPack): { id: string; name: string; moduleId: string; cost: number }[] {
  return unit.modules.map((moduleId, index) => ({
    id: gearId(moduleId),
    name: gearName(unit, index, pack),
    moduleId,
    cost: 100,
  }));
}

export function gearReady(unit: LearningUnit, quest: QuestState): boolean {
  return unit.modules.every((id) => quest.owned.includes(gearId(id)) && !quest.relocked.includes(id));
}

export function gearOwnedCount(unit: LearningUnit, quest: QuestState): number {
  return unit.modules.filter((id) => quest.owned.includes(gearId(id)) && !quest.relocked.includes(id)).length;
}

function questOf(profile: Profile): QuestState {
  return profile.quest ?? blankQuest();
}

export function grantFirstPass(profile: Profile, moduleId: string, gold: number): Profile {
  const quest = questOf(profile);
  if (quest.paidModules.includes(moduleId)) {
    if (!quest.relocked.includes(moduleId)) return profile;
    return {
      ...profile,
      quest: {
        ...quest,
        relocked: quest.relocked.filter((id) => id !== moduleId),
        owned: quest.owned.includes(gearId(moduleId)) ? quest.owned : [...quest.owned, gearId(moduleId)],
      },
    };
  }
  return {
    ...profile,
    quest: {
      ...quest,
      gold: quest.gold + gold,
      paidModules: [...quest.paidModules, moduleId],
      relocked: quest.relocked.filter((id) => id !== moduleId),
    },
  };
}

export function grantChallengeGold(profile: Profile, moduleId: string, gold: number): Profile {
  const quest = questOf(profile);
  if (quest.paidChallenges.includes(moduleId)) return profile;
  return { ...profile, quest: { ...quest, gold: quest.gold + gold, paidChallenges: [...quest.paidChallenges, moduleId] } };
}

export function buyGear(profile: Profile, gear: string, cost: number): Profile {
  const quest = questOf(profile);
  if (quest.owned.includes(gear) || quest.gold < cost) return profile;
  return { ...profile, quest: { ...quest, gold: quest.gold - cost, owned: [...quest.owned, gear] } };
}

export function equipItem(profile: Profile, id: string, kind: keyof QuestState["equipped"]): Profile {
  const quest = questOf(profile);
  return { ...profile, quest: { ...quest, equipped: { ...quest.equipped, [kind]: quest.equipped[kind] === id ? undefined : id } } };
}

export function payBossRetry(profile: Profile, unitId: string, cost: number): Profile {
  const quest = questOf(profile);
  if (quest.gold < cost) return profile;
  const unit = profile.units[unitId];
  return {
    ...profile,
    quest: { ...quest, gold: quest.gold - cost },
    units: unit ? { ...profile.units, [unitId]: { ...unit, locked_until: undefined } } : profile.units,
  };
}

export function restAfterBoss(profile: Profile, missed: string[]): Profile {
  const quest = questOf(profile);
  const drop = new Set(missed.map(gearId));
  return {
    ...profile,
    quest: {
      ...quest,
      relocked: Array.from(new Set([...quest.relocked, ...missed])),
      owned: quest.owned.filter((id) => !drop.has(id)),
    },
  };
}

/** Passed units own their gear. Open-unit clears pay gold. Challenge badges pay surplus. */
export function migrateQuest(profile: Profile, content: Content): Profile {
  const quest = questOf(profile);
  if (quest.migrated) return { ...profile, quest };
  const pack = content.quest;
  if (!pack) return { ...profile, quest: { ...quest, migrated: true } };
  const goldEach = content.rules.quest?.firstPassGold ?? 100;
  const challenge = content.rules.quest?.challengeGold ?? 50;
  let gold = quest.gold;
  const owned = new Set(quest.owned);
  const paid = new Set(quest.paidModules);
  const paidChallenges = new Set(quest.paidChallenges);
  for (const unit of content.units) {
    const passed = profile.units[unit.id]?.passed === true;
    unit.modules.forEach((moduleId) => {
      const row = profile.modules[moduleId];
      if (!row?.complete && !row?.tested_out) return;
      if (!paid.has(moduleId)) {
        paid.add(moduleId);
        if (passed) owned.add(gearId(moduleId));
        else gold += goldEach;
      } else if (passed) owned.add(gearId(moduleId));
      if (row.challenge_badge && !paidChallenges.has(moduleId)) {
        paidChallenges.add(moduleId);
        gold += challenge;
      }
    });
  }
  return {
    ...profile,
    quest: { ...quest, gold, owned: Array.from(owned), paidModules: Array.from(paid), paidChallenges: Array.from(paidChallenges), migrated: true },
  };
}
