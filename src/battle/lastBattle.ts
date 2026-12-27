import type { BattleLoadout, MonsterConfig } from "./catalog";
import type { BattleOutcome } from "./outcome";

export interface BattleLaunch {
  monster: MonsterConfig;
  loadout: BattleLoadout;
  outcome: BattleOutcome;
  goldNote: string;
}

let last: BattleLaunch | null = null;

export function rememberBattle(launch: BattleLaunch) {
  last = launch;
}

export function recalledBattle(): BattleLaunch | null {
  return last;
}
