export type BattleResult = "win" | "lose";

export interface BattleOutcome {
  result: BattleResult;
  threeStar: boolean;
  message: string;
}

/** Battle outcome follows the real module or unit result. A miss never removes gold or gear. */
export function mapBattleOutcome(passed: boolean, threeStar: boolean): BattleOutcome {
  if (!passed) {
    return { result: "lose", threeStar: false, message: "Close! Let's train and try again!" };
  }
  if (threeStar) {
    return { result: "win", threeStar: true, message: "3-Star Mastery! The monster is beaten!" };
  }
  return { result: "win", threeStar: false, message: "You did it! The monster is beaten!" };
}

export function practiceThreeStar(points: number): boolean {
  return points >= 10;
}

export function unitThreeStar(ratio: number): boolean {
  return ratio >= 1;
}
