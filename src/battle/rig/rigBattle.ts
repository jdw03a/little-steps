import type { BattleLoadout, MonsterConfig } from "../catalog";
import type { BattleOutcome } from "../outcome";
import type { SfxName } from "../../audio/sfx";

export const RIG_WIN_MS = 18800;
export const RIG_LOSS_MS = 6800;
export const RIG_ATLAS_FILES = ["hero-atlas.png", "skel-atlas.png"] as const;

export function rigArtUrl(file: string, base = import.meta.env.BASE_URL): string {
  const prefix = base.endsWith("/") ? base : `${base}/`;
  return `${prefix}art/battle/rig/${file}`;
}

/** Live rig art exists only for the starter sword-and-shield hero vs the Ember Skeleton Knight. */
export function canUseRigBattle(options: {
  monster: Pick<MonsterConfig, "id">;
  loadout: BattleLoadout;
  preview?: boolean;
  bossSrc?: string;
}): boolean {
  if (options.preview || options.bossSrc) return false;
  if (options.monster.id !== "ember-skeleton-knight") return false;
  if (options.loadout.fox || options.loadout.cloak) return false;
  if (options.loadout.style !== "sword") return false;
  return options.loadout.weaponId === "oak-sword";
}

export function rigModeForOutcome(outcome: BattleOutcome): "fight" | "loss" {
  return outcome.result === "win" ? "fight" : "loss";
}

export function rigDurationMs(outcome: BattleOutcome): number {
  return outcome.result === "win" ? RIG_WIN_MS : RIG_LOSS_MS;
}

export function rigCaptions(mode: "fight" | "loss", t: number, outcome: BattleOutcome): { caption: string; styleNote: string } {
  if (mode === "loss") {
    if (t < 1.3) return { caption: "Hero runs in to try the battle!", styleNote: "Try again!" };
    if (t < 2.9) return { caption: "The knight's sword gets past Hero's guard!", styleNote: "Sword fight" };
    if (t < 4.9) return { caption: "A magic blast knocks Hero down!", styleNote: "Magic blast" };
    return { caption: "Close! Let's train and try again!", styleNote: "Try again!" };
  }
  if (t < 1.85) return { caption: "Hero runs in to meet the knight!", styleNote: "Sword fight" };
  if (t < 3.45) return { caption: "The knight swings. Hero blocks with the shield!", styleNote: "Sword fight" };
  if (t < 4.9) return { caption: "Hero pokes back with the sword!", styleNote: "Sword fight" };
  if (t < 6.65) return { caption: "Hero slides under the swing and pokes up!", styleNote: "Sword fight" };
  if (t < 8.55) return { caption: "A flaming arrow flies. Hero ducks!", styleNote: "Bow shot" };
  if (t < 10.65) return { caption: "Hero's shield soaks up the magic blast!", styleNote: "Magic blast" };
  if (t < 12.6) return { caption: "Hero spins and slashes!", styleNote: "Hero fights back" };
  if (t < 15) return { caption: "Three quick sword slashes!", styleNote: "Hero combo" };
  if (t < 17.15) return { caption: "Hero jumps up and smashes down!", styleNote: "Big finish" };
  if (outcome.threeStar) return { caption: "3-Star Mastery! The monster is beaten!", styleNote: "3 stars!" };
  return { caption: "You did it! The monster is beaten!", styleNote: "You won!" };
}

export interface RigSfxCue {
  t: number;
  sfx: SfxName[];
}

export function rigSfxCues(outcome: BattleOutcome): RigSfxCue[] {
  if (outcome.result !== "win") {
    return [
      { t: 0.12, sfx: ["pop"] },
      { t: 2.18, sfx: ["hit", "fire"] },
      { t: 3.85, sfx: ["staff"] },
      { t: 4.38, sfx: ["hit", "fire"] },
    ];
  }
  const cues: RigSfxCue[] = [
    { t: 0.12, sfx: ["pop"] },
    { t: 2.44, sfx: ["hit"] },
    { t: 4.16, sfx: ["slash", "hit"] },
    { t: 5.3, sfx: ["pop"] },
    { t: 5.96, sfx: ["slash", "hit"] },
    { t: 7.35, sfx: ["bow"] },
    { t: 7.62, sfx: ["pop"] },
    { t: 9.28, sfx: ["staff", "fire"] },
    { t: 9.72, sfx: ["hit"] },
    { t: 11.68, sfx: ["slash", "hit"] },
    { t: 12.96, sfx: ["slash", "hit"] },
    { t: 13.66, sfx: ["slash", "hit"] },
    { t: 14.38, sfx: ["slash", "hit"] },
    { t: 16.32, sfx: ["slash", "hit", "fire"] },
    { t: 17.35, sfx: outcome.threeStar ? ["victory", "coin", "star"] : ["victory", "coin"] },
  ];
  return cues;
}
