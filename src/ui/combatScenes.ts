import { monsterForSubject, type MonsterConfig } from "../battle/catalog";
import { ALL_QUARTER_BOSSES, realmLabel, type QuarterBoss, type Realm } from "../engine/quarters";
import { mapBattleOutcome, type BattleOutcome } from "../battle/outcome";

export type MonsterOutcome = "win-flee" | "win-destroy" | "lose";

export type CombatScene =
  | {
      id: string;
      kind: "monster";
      subject: "Math" | "Reading" | "Logic";
      outcome: MonsterOutcome;
      ending: "flee" | "destroy";
      label: string;
      group: string;
    }
  | {
      id: string;
      kind: "boss-taunt" | "boss-battle" | "boss-victory";
      quarter: 1 | 2 | 3 | 4;
      realm: Realm;
      outcome?: "win" | "defeat";
      label: string;
      group: string;
    };

const MONSTER_OUTCOMES: { outcome: MonsterOutcome; ending: "flee" | "destroy"; label: string }[] = [
  { outcome: "win-flee", ending: "flee", label: "Win — rival flees" },
  { outcome: "win-destroy", ending: "destroy", label: "Win — rival destroyed" },
  { outcome: "lose", ending: "flee", label: "Encouraging defeat" },
];

function bossScenePrefix(boss: QuarterBoss): string {
  const realm = boss.realm ?? "Math";
  if (realm === "Reading") return `boss-sw-${boss.quarter}`;
  if (realm === "Logic") return `boss-pp-${boss.quarter}`;
  return `boss-${boss.quarter}`;
}

function bossScenes(boss: QuarterBoss): CombatScene[] {
  const realm = (boss.realm ?? "Math") as Realm;
  const prefix = bossScenePrefix(boss);
  const group = `${realmLabel(realm)} · ${boss.dungeonName}`;
  return [
    {
      id: `${prefix}-taunt`,
      kind: "boss-taunt",
      quarter: boss.quarter,
      realm,
      label: `${boss.bossName}: taunt`,
      group,
    },
    {
      id: `${prefix}-battle-win`,
      kind: "boss-battle",
      quarter: boss.quarter,
      realm,
      outcome: "win",
      label: `${boss.bossName}: battle win`,
      group,
    },
    {
      id: `${prefix}-battle-defeat`,
      kind: "boss-battle",
      quarter: boss.quarter,
      realm,
      outcome: "defeat",
      label: `${boss.bossName}: battle defeat`,
      group,
    },
    {
      id: `${prefix}-victory`,
      kind: "boss-victory",
      quarter: boss.quarter,
      realm,
      label: `${boss.bossName}: victory scene`,
      group,
    },
  ];
}

export const COMBAT_SCENES: CombatScene[] = [
  ...(["Math", "Reading", "Logic"] as const).flatMap((subject) => {
    const monster = monsterForSubject(subject);
    return MONSTER_OUTCOMES.map((item) => ({
      id: `monster-${monster.id}-${item.outcome}`,
      kind: "monster" as const,
      subject,
      outcome: item.outcome,
      ending: item.ending,
      label: `${monster.name}: ${item.label}`,
      group: monster.realm,
    }));
  }),
  ...ALL_QUARTER_BOSSES.flatMap((boss) => bossScenes(boss)),
];

export function monsterSceneOutcome(outcome: MonsterOutcome): BattleOutcome {
  if (outcome === "lose") return mapBattleOutcome(false, false);
  return mapBattleOutcome(true, false);
}

export function bossArenaMonster(_quarter: number, bossName: string, realm: Realm = "Math"): MonsterConfig {
  const base = monsterForSubject(realm);
  return { ...base, name: bossName };
}
