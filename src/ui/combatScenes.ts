import { MONSTERS, monsterForSubject, type MonsterConfig } from "../battle/catalog";
import { QUARTER_BOSSES } from "../engine/quarters";
import { mapBattleOutcome, type BattleOutcome } from "../battle/outcome";

export type MonsterOutcome = "win" | "mastery" | "defeat";

export type CombatScene =
  | {
      id: string;
      kind: "monster";
      subject: "Math" | "Reading" | "Logic";
      outcome: MonsterOutcome;
      label: string;
      group: string;
    }
  | {
      id: string;
      kind: "boss-taunt" | "boss-battle" | "boss-victory";
      quarter: 1 | 2 | 3 | 4;
      outcome?: "win" | "defeat";
      label: string;
      group: string;
    };

const MONSTER_OUTCOMES: { outcome: MonsterOutcome; label: string }[] = [
  { outcome: "win", label: "Normal win" },
  { outcome: "mastery", label: "3-star mastery finisher" },
  { outcome: "defeat", label: "Encouraging defeat" },
];

export const COMBAT_SCENES: CombatScene[] = [
  ...(["Math", "Reading", "Logic"] as const).flatMap((subject) => {
    const monster = monsterForSubject(subject);
    return MONSTER_OUTCOMES.map((item) => ({
      id: `monster-${monster.id}-${item.outcome}`,
      kind: "monster" as const,
      subject,
      outcome: item.outcome,
      label: `${monster.name}: ${item.label}`,
      group: monster.realm,
    }));
  }),
  ...QUARTER_BOSSES.flatMap((boss) => [
    {
      id: `boss-${boss.quarter}-taunt`,
      kind: "boss-taunt" as const,
      quarter: boss.quarter,
      label: `${boss.bossName}: taunt`,
      group: boss.dungeonName,
    },
    {
      id: `boss-${boss.quarter}-battle-win`,
      kind: "boss-battle" as const,
      quarter: boss.quarter,
      outcome: "win" as const,
      label: `${boss.bossName}: battle win`,
      group: boss.dungeonName,
    },
    {
      id: `boss-${boss.quarter}-battle-defeat`,
      kind: "boss-battle" as const,
      quarter: boss.quarter,
      outcome: "defeat" as const,
      label: `${boss.bossName}: battle defeat`,
      group: boss.dungeonName,
    },
    {
      id: `boss-${boss.quarter}-victory`,
      kind: "boss-victory" as const,
      quarter: boss.quarter,
      label: `${boss.bossName}: victory scene`,
      group: boss.dungeonName,
    },
  ]),
];

export function monsterSceneOutcome(outcome: MonsterOutcome): BattleOutcome {
  if (outcome === "defeat") return mapBattleOutcome(false, false);
  if (outcome === "mastery") return mapBattleOutcome(true, true);
  return mapBattleOutcome(true, false);
}

export function bossArenaMonster(quarter: number, bossName: string): MonsterConfig {
  const base = quarter === 2 ? MONSTERS["spectral-lantern-wraith"] : quarter === 3 ? MONSTERS["mossy-crag-troll"] : MONSTERS["ember-skeleton-knight"];
  return { ...base, name: bossName };
}
