import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { blankQuest } from "../src/engine/quest";
import {
  ALL_QUARTER_BOSSES,
  QUARTER_BOSSES,
  applyQuarterVictory,
  bossCutoutFile,
  bossCutoutUrl,
  bossFor,
  planQuarterQuestions,
  quarterDefeated,
  quarterOpen,
  realmBosses,
} from "../src/engine/quarters";
import { newProfile } from "../src/model/profile";
import { COMBAT_SCENES } from "../src/ui/combatScenes";
import bossGateSource from "../src/ui/bossGate.tsx?raw";
import parentSource from "../src/ui/parent.tsx?raw";
import worldMapSource from "../src/ui/worldMap.tsx?raw";
import sessionSource from "../src/ui/session.tsx?raw";

const content = loadContent();

describe("unique quarterly bosses per path", () => {
  it("keeps Number Wilds ids and gives Story Woods and Puzzle Peaks their own bosses", () => {
    expect(QUARTER_BOSSES.map((boss) => boss.id)).toEqual([
      "q1-crypt-warden",
      "q2-abyssal-shark",
      "q3-shadow-lion",
      "q4-obsidian-dragon",
    ]);
    expect(realmBosses("Reading").map((boss) => boss.bossName)).toEqual([
      "The Gravebound Stag",
      "Moonfang, the Great Grey Wolf",
      "The Hollow Archmage",
      "The Dread Hydra",
    ]);
    expect(realmBosses("Logic").map((boss) => boss.bossName)).toEqual([
      "The Mirror Gargoyle",
      "The Ashen Colossus",
      "The Frost Mourner",
      "The Eclipse Lich",
    ]);
    expect(new Set(ALL_QUARTER_BOSSES.map((boss) => boss.id)).size).toBe(12);
    expect(new Set(ALL_QUARTER_BOSSES.map((boss) => boss.bossName)).size).toBe(12);
    expect(ALL_QUARTER_BOSSES.every((boss) => boss.videoReadyForBuild25 === true)).toBe(true);
    expect(ALL_QUARTER_BOSSES.filter((boss) => boss.id !== "q1-crypt-warden").every((boss) => boss.videoUrl === null)).toBe(true);
    expect(bossFor("Math", 1).videoUrl).toBe("cinematics/boss-q1-crypt-warden.web.mp4");
  });

  it("ships the 16 new portraits and cutouts and points each realm at its own art", () => {
    expect(bossCutoutFile(1)).toBe("boss-q1-crypt-warden-cutout.png");
    expect(bossCutoutFile(1, "Reading")).toBe("boss-sw-q1-gravebound-stag-cutout.png");
    expect(bossCutoutFile(4, "Logic")).toBe("boss-pp-q4-eclipse-lich-cutout.png");
    expect(bossCutoutUrl(2, "Reading", "/little-steps/")).toBe("/little-steps/art/bosses/boss-sw-q2-moonfang-wolf-cutout.png");
    expect(bossFor("Reading", 3).portrait).toContain("boss-sw-q3-hollow-archmage.jpg");
    expect(bossFor("Logic", 1).portrait).toContain("boss-pp-q1-mirror-gargoyle.jpg");
  });

  it("draws each quarter test from that path's subject, repeating Logic skills when needed", () => {
    const math = planQuarterQuestions(content, 1, 12, "Math");
    const reading = planQuarterQuestions(content, 1, 12, "Reading");
    const logic = planQuarterQuestions(content, 1, 12, "Logic");
    expect(math.every((item) => content.skillById[item.skill_id]?.subject === "Math")).toBe(true);
    expect(reading.every((item) => content.skillById[item.skill_id]?.subject === "Reading")).toBe(true);
    expect(logic.every((item) => content.skillById[item.skill_id]?.subject === "Logic")).toBe(true);
    expect(logic).toHaveLength(12);
    expect(new Set(logic.map((item) => item.module_id)).size).toBeLessThan(12);
  });

  it("keeps legacy quarter unlocks without crowning the new Story Woods or Puzzle Peaks bosses", () => {
    let child = newProfile(content, "Sam", "⭐", "2026-12-27", "sam");
    child = { ...child, quest: { ...blankQuest(), gold: 40, migrated: true } };
    const mathWin = applyQuarterVictory(child, QUARTER_BOSSES[0]!);
    expect(mathWin.quest.quarterBosses?.["q1-crypt-warden"]?.defeated).toBe(true);
    expect(quarterDefeated(mathWin.quest, 1, "Math")).toBe(true);
    expect(quarterDefeated(mathWin.quest, 1, "Reading")).toBe(false);
    expect(quarterDefeated(mathWin.quest, 1, "Logic")).toBe(false);
    expect(quarterOpen(mathWin, content.units, 2, "Math")).toBe(true);
    expect(quarterOpen(mathWin, content.units, 2, "Reading")).toBe(true);
    expect(quarterOpen(mathWin, content.units, 2, "Logic")).toBe(true);
    const readingBoss = bossFor("Reading", 1);
    const readingWin = applyQuarterVictory(mathWin, readingBoss);
    expect(readingWin.quest.gold).toBe(mathWin.quest.gold + readingBoss.rewardGold);
    expect(readingWin.quest.quarterBosses?.[readingBoss.id]?.defeated).toBe(true);
    expect(applyQuarterVictory(readingWin, readingBoss).quest.gold).toBe(readingWin.quest.gold);
    expect(readingWin.quest.quarterBosses?.["q1-crypt-warden"]?.defeated).toBe(true);
  });

  it("lists 48 boss scenes grouped by realm and wires the realm through play", () => {
    const groups = COMBAT_SCENES.filter((scene) => scene.kind !== "monster").map((scene) => scene.group);
    expect(groups[0]).toMatch(/^Number Wilds · /);
    expect(groups.some((group) => group.startsWith("Story Woods · "))).toBe(true);
    expect(groups.some((group) => group.startsWith("Puzzle Peaks · "))).toBe(true);
    expect(bossGateSource).toContain("bossFor(realm, quarter)");
    expect(parentSource).toContain("parent-quarter-tests-");
    expect(worldMapSource).toContain("realmBosses(realm)");
    expect(sessionSource).toContain("session.quarterRealm");
  });
});
