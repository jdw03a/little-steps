import type { BattleLoadout, MonsterConfig } from "./catalog";
import type { UnitBattleSpec } from "./engineBattle";
import type { BattleOutcome } from "./outcome";

export interface BattleLaunch {
  monster: MonsterConfig;
  loadout: BattleLoadout;
  outcome: BattleOutcome;
  goldNote: string;
  unitBattle?: UnitBattleSpec;
  unitId?: string;
}

let last: BattleLaunch | null = null;

export function rememberBattle(launch: BattleLaunch) {
  last = launch;
}

export function recalledBattle(): BattleLaunch | null {
  return last;
}
