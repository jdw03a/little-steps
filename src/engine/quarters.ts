import bossPack from "../../content/boss-config.json";
import type { Content, LearningModule, LearningUnit } from "../content/types";
import type { PlannedItem, Profile, QuestState } from "../model/types";
import { weaponOwned } from "../battle/catalog";
import { blankQuest } from "./quest";

export type Realm = "Math" | "Reading" | "Logic";

export interface QuarterBoss {
  quarter: 1 | 2 | 3 | 4;
  progressPct: number;
  id: string;
  bossName: string;
  dungeonName: string;
  portrait: string;
  cutout?: string;
  realm?: Realm;
  requiredGear: string[];
  requiredGearLabels: string[];
  rewardGold: number;
  taunt: string;
  victoryLine: string;
  defeatLine: string;
  videoUrl: string | null;
  videoPoster?: string | null;
  videoReadyForBuild25?: boolean;
  isFinale?: boolean;
}

const REALMS: Realm[] = ["Math", "Reading", "Logic"];

function asRealm(value: string | undefined): Realm {
  return value === "Reading" || value === "Logic" ? value : "Math";
}

export function isRealm(value: unknown): value is Realm {
  return value === "Math" || value === "Reading" || value === "Logic";
}

const MATH_BOSSES = bossPack.quarterlyCheckpoints as QuarterBoss[];
const REALM_BOSSES: Record<Realm, QuarterBoss[]> = {
  Math: ((bossPack as { realmQuarterlyCheckpoints?: { Math?: QuarterBoss[] } }).realmQuarterlyCheckpoints?.Math ?? MATH_BOSSES) as QuarterBoss[],
  Reading: ((bossPack as { realmQuarterlyCheckpoints?: { Reading?: QuarterBoss[] } }).realmQuarterlyCheckpoints?.Reading ?? MATH_BOSSES) as QuarterBoss[],
  Logic: ((bossPack as { realmQuarterlyCheckpoints?: { Logic?: QuarterBoss[] } }).realmQuarterlyCheckpoints?.Logic ?? MATH_BOSSES) as QuarterBoss[],
};

/** Math list, kept for existing tests and Number Wilds. */
export const QUARTER_BOSSES = REALM_BOSSES.Math;

export const ALL_QUARTER_BOSSES = REALMS.flatMap((realm) => REALM_BOSSES[realm]);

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

export function realmBosses(realm: Realm = "Math"): QuarterBoss[] {
  return REALM_BOSSES[asRealm(realm)] ?? REALM_BOSSES.Math;
}

export function bossFor(realm: Realm | string | undefined, quarter: number): QuarterBoss {
  const list = realmBosses(asRealm(realm));
  return list.find((boss) => boss.quarter === quarter) ?? list[0]!;
}

export function bossCutoutFile(quarter: number, realm: Realm = "Math"): string {
  const boss = bossFor(realm, quarter);
  return boss.cutout ?? BOSS_CUTOUTS[quarter] ?? BOSS_CUTOUTS[1]!;
}

export function bossCutoutUrl(quarter: number, realmOrBase: Realm | string = "Math", base = import.meta.env.BASE_URL): string {
  if (isRealm(realmOrBase)) return bossArtUrl(bossCutoutFile(quarter, realmOrBase), base);
  return bossArtUrl(bossCutoutFile(quarter, "Math"), realmOrBase);
}

export function bossByQuarter(quarter: number): QuarterBoss {
  return bossFor("Math", quarter);
}

export function bossVictoryMode(videoUrl: string | null | undefined): "video" | "battle" {
  return videoUrl ? "video" : "battle";
}

/** Resolve a public cinematic file against the deployed base path. */
export function cinematicAssetUrl(path: string | null | undefined, base = import.meta.env.BASE_URL): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/")) return path;
  const prefix = !base || base === "./" ? "./" : base.endsWith("/") ? base : `${base}/`;
  return `${prefix}${path.replace(/^\.\//, "")}`;
}

/** Win with a ready movie plays the cinematic; a loss or a missing movie keeps the sprite battle. */
export function bossFightPresentation(passed: boolean, videoUrl: string | null | undefined): "cinematic" | "battle" {
  return passed && videoUrl ? "cinematic" : "battle";
}

export const CINEMATIC_LOAD_TIMEOUT_MS = 8000;
export const CINEMATIC_SKIP_DELAY_MS = 2000;

export function shouldFallbackCinematic(options: {
  online: boolean;
  cached: boolean;
  errored?: boolean;
  timedOut?: boolean;
}): boolean {
  if (options.errored || options.timedOut) return true;
  return !options.online && !options.cached;
}

export function quarterUnits(units: LearningUnit[], quarter: number, realm?: Realm): LearningUnit[] {
  const subjects = realm ? [asRealm(realm)] : REALMS;
  return subjects.flatMap((subject) => {
    const list = units.filter((unit) => unit.subject === subject).sort((a, b) => a.order - b.order);
    const slice = SLICES[subject]?.[quarter - 1] ?? [0, 0];
    return list.slice(slice[0], slice[1]);
  });
}

export function quarterModules(units: LearningUnit[], quarter: number, realm?: Realm): string[] {
  return quarterUnits(units, quarter, realm).flatMap((unit) => unit.modules);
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

function bossDefeated(quest: QuestState | undefined, bossId: string): boolean {
  return quest?.quarterBosses?.[bossId]?.defeated === true;
}

/** True when this realm's own quarterly boss id is marked defeated. */
export function quarterDefeated(quest: QuestState | undefined, quarter: number, realm: Realm = "Math"): boolean {
  return bossDefeated(quest, bossFor(realm, quarter).id);
}

/** Older saves used one shared Math boss id for every path. */
export function legacyQuarterDefeated(quest: QuestState | undefined, quarter: number): boolean {
  return bossDefeated(quest, bossByQuarter(quarter).id);
}

/** A later quarter stays open when the previous boss is beaten, or when older progress already reached it. */
export function quarterOpen(profile: Profile, units: LearningUnit[], quarter: number, realm: Realm = "Math"): boolean {
  if (quarter <= 1) return true;
  if (quarterDefeated(profile.quest, quarter - 1, realm)) return true;
  if (realm !== "Math" && legacyQuarterDefeated(profile.quest, quarter - 1)) return true;
  return quarterModules(units, quarter, realm).some((id) => profile.modules[id]?.complete);
}

export function quarterModulesComplete(profile: Profile, units: LearningUnit[], quarter: number, realm: Realm = "Math"): boolean {
  return quarterModules(units, quarter, realm).every((id) => profile.modules[id]?.complete);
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

/** Gate and summary copy. Retakes keep the original reward logic and only change the label. */
export function quarterRewardLabel(boss: QuarterBoss, alreadyEarned: boolean): string {
  if (alreadyEarned) return "Already earned";
  return `+${boss.rewardGold} Gold${boss.isFinale ? " & Crown" : ""}`;
}

/**
 * Save a finished quarter test immediately: log the session, clear live play,
 * and grant the boss reward once. Safe to call again after a reload, Skip, or replay.
 */
export function persistQuarterResult(
  profile: Profile,
  session: {
    id: string;
    started_ms: number;
    answered: number;
    correct: number;
    stars: number;
    quarter?: number;
    quarterRealm?: Realm;
    parentTest?: boolean;
  },
  passed: boolean,
  today: string,
  now = Date.now(),
): Profile {
  const alreadyLogged = profile.sessions.some((entry) => entry.id === session.id);
  let next: Profile = {
    ...profile,
    live: null,
    sessions: alreadyLogged
      ? profile.sessions
      : [...profile.sessions, {
          id: session.id,
          date: today,
          ms: Math.max(0, now - session.started_ms),
          items: session.answered,
          correct: session.correct,
          stars: session.stars,
        }].slice(-80),
  };
  if (passed && !session.parentTest && session.quarter) {
    next = applyQuarterVictory(next, bossFor(session.quarterRealm ?? "Math", session.quarter));
  }
  return next;
}

export function planQuarterQuestions(content: Content, quarter: number, count = 12, realm: Realm = "Math"): PlannedItem[] {
  const subject = asRealm(realm);
  const modules = quarterUnits(content.units, quarter, subject)
    .flatMap((unit) => unit.modules.map((id) => content.moduleById[id]))
    .filter((module): module is LearningModule => !!module);
  const picked: LearningModule[] = [];
  while (picked.length < count && modules.length > 0) {
    picked.push(modules[picked.length % modules.length]!);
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

export function quarterSubjects(content: Content, quarter: number, realm?: Realm): string[] {
  return [...new Set(quarterUnits(content.units, quarter, realm).map((unit) => unit.subject))];
}

export function realmLabel(realm: Realm): string {
  if (realm === "Reading") return "Story Woods";
  if (realm === "Logic") return "Puzzle Peaks";
  return "Number Wilds";
}

export function bossGlowClass(boss: QuarterBoss): string {
  const realm = asRealm(boss.realm);
  if (realm === "Reading") return `boss-cutout-sw-q${boss.quarter}`;
  if (realm === "Logic") return `boss-cutout-pp-q${boss.quarter}`;
  return `boss-cutout-q${boss.quarter}`;
}
