import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { blankQuest } from "../src/engine/quest";
import {
  QUARTER_BOSSES,
  applyQuarterVictory,
  bossArtUrl,
  bossVictoryMode,
  missingBossGear,
  planQuarterQuestions,
  quarterOpen,
  quarterSubjects,
} from "../src/engine/quarters";
import { migrateProfile, newProfile } from "../src/model/profile";
import { BOSS_POINTS, hubRealm, launchView, layoutUnitNodes, mapArtUrl, pointOnPath, quarterSegment, realmPath } from "../src/ui/worldLayout";

const content = loadContent();

describe("Build 2 world map and quarterly bosses", () => {
  it("gates Q1 through Q4 on the configured gear and keeps videoUrl empty", () => {
    expect(QUARTER_BOSSES).toHaveLength(4);
    expect(QUARTER_BOSSES.map((boss) => boss.requiredGear)).toEqual([
      ["oak-sword"],
      ["hunter-bow"],
      ["crystal-staff", "cloak-star"],
      ["flame-blade", "pet-fox"],
    ]);
    expect(QUARTER_BOSSES.every((boss) => boss.videoUrl === null && bossVictoryMode(boss.videoUrl) === "battle")).toBe(true);
    expect(bossVictoryMode("/videos/q1.mp4")).toBe("video");
    expect(bossArtUrl(QUARTER_BOSSES[0]!.portrait, "/little-steps/")).toBe("/little-steps/art/bosses/boss-q1-crypt-warden.jpg");
    const fresh = blankQuest();
    expect(missingBossGear(fresh, QUARTER_BOSSES[0]!)).toEqual([]);
    expect(missingBossGear(fresh, QUARTER_BOSSES[1]!)).toEqual(["hunter-bow"]);
    expect(missingBossGear({ ...fresh, owned: ["crystal-staff"] }, QUARTER_BOSSES[2]!)).toEqual(["cloak-star"]);
    expect(missingBossGear({ ...fresh, owned: ["flame-blade", "pet-fox"] }, QUARTER_BOSSES[3]!)).toEqual([]);
  });

  it("builds a 12-question quarter test from Math, Reading, and Logic", () => {
    for (const quarter of [1, 2, 3, 4]) {
      const questions = planQuarterQuestions(content, quarter, 12);
      expect(questions).toHaveLength(12);
      const subjects = new Set(questions.map((question) => content.skillById[question.skill_id]?.subject));
      expect(subjects.has("Math")).toBe(true);
      expect(subjects.has("Reading")).toBe(true);
      expect(subjects.has("Logic")).toBe(true);
      expect(quarterSubjects(content, quarter).sort()).toEqual(["Logic", "Math", "Reading"]);
    }
  });

  it("awards boss gold once, unlocks the next quarter, and keeps older armory saves", () => {
    let child = newProfile(content, "Sam", "⭐", "2026-12-27", "sam");
    child = {
      ...child,
      quest: { ...blankQuest(), gold: 40, owned: ["pet-fox", "cloak-star", "hunter-bow"], equipped: { pet: "pet-fox" }, migrated: true },
    };
    expect(quarterOpen(child, content.units, 1)).toBe(true);
    expect(quarterOpen(child, content.units, 2)).toBe(false);
    const won = applyQuarterVictory(child, QUARTER_BOSSES[0]!);
    expect(won.quest.gold).toBe(160);
    expect(won.quest.quarterBosses?.["q1-crypt-warden"]?.defeated).toBe(true);
    expect(applyQuarterVictory(won, QUARTER_BOSSES[0]!).quest.gold).toBe(160);
    expect(quarterOpen(won, content.units, 2)).toBe(true);
    const finale = applyQuarterVictory(won, QUARTER_BOSSES[3]!);
    expect(finale.quest.gradeCrown).toBe(true);
    expect(finale.quest.gold).toBe(410);
    const restored = migrateProfile(child, content);
    expect(restored.quest.gold).toBe(40);
    expect(restored.quest.owned).toEqual(expect.arrayContaining(["pet-fox", "cloak-star", "hunter-bow"]));
  });

  it("places one unit tile on each realm road and meets every boss landmark", () => {
    const nodes = layoutUnitNodes(content);
    expect(nodes).toHaveLength(content.units.length);
    expect(new Set(nodes.map((node) => node.unitId)).size).toBe(content.units.length);
    for (const subject of ["Math", "Reading", "Logic"] as const) {
      const end = pointOnPath(realmPath(subject), 1);
      expect(Math.hypot(end.x - BOSS_POINTS[3]!.x, end.y - BOSS_POINTS[3]!.y)).toBeLessThan(2);
      for (const quarter of [1, 2, 3, 4]) {
        const meet = pointOnPath(quarterSegment(subject, quarter), 1);
        expect(Math.hypot(meet.x - BOSS_POINTS[quarter - 1]!.x, meet.y - BOSS_POINTS[quarter - 1]!.y)).toBeLessThan(2);
      }
    }
    for (let index = 1; index < nodes.length; index++) {
      const prev = nodes[index - 1]!;
      const node = nodes[index]!;
      if (prev.subject !== node.subject || prev.quarter !== node.quarter) continue;
      expect(Math.hypot(node.x - prev.x, node.y - prev.y)).toBeGreaterThan(70);
    }
  });

  it("opens on profile selection and sends each hub plaque to its realm map", () => {
    expect(launchView()).toBe("profiles");
    expect(hubRealm("story-woods")).toBe("Reading");
    expect(hubRealm("puzzle-peaks")).toBe("Logic");
    expect(hubRealm("number-wilds")).toBe("Math");
    expect(mapArtUrl("world-hub-3path.jpg", "/little-steps/")).toBe("/little-steps/art/map/world-hub-3path.jpg");
    expect(mapArtUrl("world-map-bg.jpg", "./")).toBe("./art/map/world-map-bg.jpg");
    expect(BOSS_POINTS.map((point) => point.x)).toEqual([1080, 1690, 2300, 2920]);
  });
});
