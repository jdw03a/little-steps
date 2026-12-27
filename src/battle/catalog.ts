import type { QuestState } from "../model/types";

export const BATTLE_SPRITE_FILES = [
  "hero-sword-idle.png",
  "hero-sword-dash.png",
  "hero-sword-attack.png",
  "hero-sword-victory.png",
  "hero-bow-idle.png",
  "hero-bow-attack.png",
  "hero-staff-idle.png",
  "hero-staff-attack.png",
  "fox-idle.png",
  "fox-dash.png",
  "fox-attack.png",
  "fox-cheer.png",
  "skeleton-idle.png",
  "skeleton-attack.png",
  "skeleton-hit.png",
  "wraith-idle.png",
  "wraith-attack.png",
  "wraith-hit.png",
  "troll-idle.png",
  "troll-attack.png",
  "troll-hit.png",
] as const;

export type BattleSpriteFile = (typeof BATTLE_SPRITE_FILES)[number];
export type WeaponStyle = "sword" | "bow" | "staff" | "flame";
export type ArenaTheme = "ember" | "forest" | "peaks";
export type MonsterId = "ember-skeleton-knight" | "spectral-lantern-wraith" | "mossy-crag-troll";

export interface MonsterConfig {
  id: MonsterId;
  name: string;
  realm: string;
  subject: "Math" | "Reading" | "Logic";
  arenaTheme: ArenaTheme;
  baselineY: number;
  idle: BattleSpriteFile;
  attack: BattleSpriteFile;
  hit: BattleSpriteFile;
}

export interface WeaponConfig {
  id: string;
  name: string;
  styleLabel: string;
  style: WeaponStyle;
  cost: number;
  starter?: boolean;
}

export const GROUND_BASELINE_Y = 469;
export const FLOATING_BASELINE_Y = 445;

export const MONSTERS: Record<MonsterId, MonsterConfig> = {
  "ember-skeleton-knight": {
    id: "ember-skeleton-knight",
    name: "Ember Skeleton Knight",
    realm: "Number Wilds",
    subject: "Math",
    arenaTheme: "ember",
    baselineY: GROUND_BASELINE_Y,
    idle: "skeleton-idle.png",
    attack: "skeleton-attack.png",
    hit: "skeleton-hit.png",
  },
  "spectral-lantern-wraith": {
    id: "spectral-lantern-wraith",
    name: "Spectral Lantern Wraith",
    realm: "Story Woods",
    subject: "Reading",
    arenaTheme: "forest",
    baselineY: FLOATING_BASELINE_Y,
    idle: "wraith-idle.png",
    attack: "wraith-attack.png",
    hit: "wraith-hit.png",
  },
  "mossy-crag-troll": {
    id: "mossy-crag-troll",
    name: "Mossy Crag Troll",
    realm: "Puzzle Peaks",
    subject: "Logic",
    arenaTheme: "peaks",
    baselineY: GROUND_BASELINE_Y,
    idle: "troll-idle.png",
    attack: "troll-attack.png",
    hit: "troll-hit.png",
  },
};

export const WEAPONS: WeaponConfig[] = [
  { id: "oak-sword", name: "Oak Sword", styleLabel: "Melee Slash", style: "sword", cost: 0, starter: true },
  { id: "hunter-bow", name: "Hunter Bow", styleLabel: "Ranged Volley", style: "bow", cost: 90 },
  { id: "crystal-staff", name: "Crystal Staff", styleLabel: "Magic Burst", style: "staff", cost: 120 },
  { id: "flame-blade", name: "Flame Blade", styleLabel: "Fire Combo", style: "flame", cost: 200 },
];

export const COMBOS = [
  { id: "pet-fox", name: "Fox Pounce", kind: "pet" as const, cost: 80 },
  { id: "cloak-star", name: "Star Cloak", kind: "cloak" as const, cost: 70 },
];

export function battleArtUrl(file: string, base = import.meta.env.BASE_URL): string {
  const prefix = base.endsWith("/") ? base : `${base}/`;
  return `${prefix}art/battle/${file}`;
}

export function monsterForSubject(subject: string | undefined): MonsterConfig {
  if (subject === "Reading") return MONSTERS["spectral-lantern-wraith"];
  if (subject === "Logic") return MONSTERS["mossy-crag-troll"];
  return MONSTERS["ember-skeleton-knight"];
}

export function weaponStyle(weaponId: string | undefined): WeaponStyle {
  if (weaponId === "hunter-bow") return "bow";
  if (weaponId === "crystal-staff") return "staff";
  if (weaponId === "flame-blade" || weaponId === "sword-plus") return "flame";
  return "sword";
}

export function weaponById(weaponId: string | undefined): WeaponConfig {
  return WEAPONS.find((weapon) => weapon.id === weaponId) ?? WEAPONS[0]!;
}

export function heroPoseFile(style: WeaponStyle, pose: "idle" | "dash" | "attack" | "victory"): BattleSpriteFile {
  if (pose === "dash") return "hero-sword-dash.png";
  if (pose === "victory") return "hero-sword-victory.png";
  if (style === "bow") return pose === "attack" ? "hero-bow-attack.png" : "hero-bow-idle.png";
  if (style === "staff") return pose === "attack" ? "hero-staff-attack.png" : "hero-staff-idle.png";
  if (pose === "attack") return "hero-sword-attack.png";
  return "hero-sword-idle.png";
}

export interface BattleLoadout {
  weaponId: string;
  style: WeaponStyle;
  fox: boolean;
  cloak: boolean;
}

export function battleLoadout(quest: QuestState | undefined): BattleLoadout {
  const owned = new Set(quest?.owned ?? []);
  const equipped = quest?.equipped.weapon;
  const weaponId = equipped && (equipped === "oak-sword" || owned.has(equipped) || equipped === "sword-plus") ? equipped : "oak-sword";
  return {
    weaponId,
    style: weaponStyle(weaponId),
    fox: quest?.equipped.pet === "pet-fox" && owned.has("pet-fox"),
    cloak: quest?.equipped.cloak === "cloak-star" && owned.has("cloak-star"),
  };
}

export function weaponOwned(quest: QuestState | undefined, weaponId: string): boolean {
  if (weaponId === "oak-sword") return true;
  if (weaponId === "flame-blade" && quest?.owned.includes("sword-plus")) return true;
  return !!quest?.owned.includes(weaponId);
}
