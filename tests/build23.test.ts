import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { applyPracticeResult, exerciseQuestionCount, planPracticeQuestions, scaledModuleRules, starsFor } from "../src/engine/path";
import { applyUnitCheck, passUnitIfModulesComplete } from "../src/engine/unitCheck";
import { bossCutoutFile, bossCutoutUrl } from "../src/engine/quarters";
import { newProfile } from "../src/model/profile";
import { defaultSettings } from "../src/model/types";
import { unitNodeState } from "../src/ui/worldLayout";
import { FEEDBACK_ADVANCE_MS, feedbackAdvanceMs } from "../src/ui/feedbackAdvance";
import sessionSource from "../src/ui/session.tsx?raw";
import bossGateSource from "../src/ui/bossGate.tsx?raw";
import unitQuestSource from "../src/ui/unitQuest.tsx?raw";
import parentSource from "../src/ui/parent.tsx?raw";

const content = loadContent();
const today = "2026-12-27";

describe("Build 2.3 unit quest, auto-advance, exercise length, and boss cutouts", () => {
  it("marks a realm node gold only after the unit is passed", () => {
    const unit = content.units.find((item) => item.id === "math-1")!;
    expect(unitNodeState(unit, true, true, false)).toBe("available");
    expect(unitNodeState(unit, true, true, true)).toBe("completed");
    expect(unitNodeState(unit, false, true, true)).toBe("locked");
  });

  it("opens Unit Quest from PLAY! and lists pretest, exercises, and the unit test", () => {
    expect(unitQuestSource).toContain("What do I know?");
    expect(unitQuestSource).toContain("Show what you already know.");
    expect(unitQuestSource).toContain("Back to Realm Map");
    expect(unitQuestSource).toContain("Unit Test");
    expect(unitQuestSource).toContain("Finish the one before this");
    expect(unitQuestSource).toContain("unit.modules.map");
  });

  it("passes the unit when a pretest clears every module", () => {
    const unit = content.units.find((item) => item.id === "math-1")!;
    let profile = newProfile(content, "Sam", "⭐", today, "sam");
    profile = applyUnitCheck(profile, unit.id, unit.modules.slice(0, 2), [], today, content.rules);
    const partial = passUnitIfModulesComplete(profile, unit);
    expect(partial.newlyPassed).toBe(false);
    expect(partial.profile.units[unit.id]?.passed).not.toBe(true);
    profile = applyUnitCheck(profile, unit.id, unit.modules, [], today, content.rules);
    const full = passUnitIfModulesComplete(profile, unit);
    expect(full.newlyPassed).toBe(true);
    expect(full.profile.units[unit.id]?.passed).toBe(true);
    expect(passUnitIfModulesComplete(full.profile, unit).newlyPassed).toBe(false);
  });

  it("auto-advances after a right answer or a final miss, and waits on a retry", () => {
    expect(FEEDBACK_ADVANCE_MS.good).toBe(1000);
    expect(FEEDBACK_ADVANCE_MS.show).toBe(1650);
    expect(feedbackAdvanceMs("good")).toBe(1000);
    expect(feedbackAdvanceMs("show")).toBe(1650);
    expect(feedbackAdvanceMs("retry")).toBeNull();
    expect(sessionSource).not.toContain('data-testid="next-button"');
    expect(sessionSource).toContain("Yes! That is it.");
    expect(sessionSource).toContain("Not quite. Try one more time.");
    expect(sessionSource).toContain("onFinish(profileNext, outcome)");
  });

  it("keeps default exercise length and shortens Quick Test without bonus challenges", () => {
    const settings = defaultSettings();
    expect(settings.exercise_questions).toBeNull();
    expect(exerciseQuestionCount(settings, content.rules)).toBe(10);
    expect(exerciseQuestionCount({ exercise_questions: 3 }, content.rules)).toBe(3);
    expect(exerciseQuestionCount({ exercise_questions: 5 }, content.rules)).toBe(5);
    expect(exerciseQuestionCount({ exercise_questions: 8 }, content.rules)).toBe(8);
    expect(parentSource).toContain("Questions per exercise");
    expect(parentSource).toContain("Default (10)");
    expect(parentSource).toContain("3 (Quick Test)");
    expect(parentSource).toContain("Applies to exercises only. Unit tests and pretests keep their normal length.");
    const module = content.moduleById["M.K.CC.count-10::count-sequence/next-number"]!;
    const normal = planPracticeQuestions(module, content.rules, false);
    expect(normal.filter((item) => item.reason === "practice")).toHaveLength(10);
    expect(normal.some((item) => item.reason === "challenge")).toBe(true);
    const five = planPracticeQuestions(module, content.rules, false, 5);
    expect(five.filter((item) => item.reason === "practice")).toHaveLength(5);
    expect(five.some((item) => item.reason === "challenge")).toBe(true);
    const eight = planPracticeQuestions(module, content.rules, false, 8);
    expect(eight.filter((item) => item.reason === "practice")).toHaveLength(8);
    expect(eight.some((item) => item.reason === "challenge")).toBe(true);
    const quick = planPracticeQuestions(module, content.rules, false, 3);
    expect(quick).toHaveLength(3);
    expect(quick.every((item) => item.reason === "practice")).toBe(true);
  });

  it("lets a perfect short exercise complete and keeps a lucky guess from passing", () => {
    const scaled = scaledModuleRules(content.rules, 3);
    expect(scaled.module.pass_points).toBeCloseTo(2.4);
    expect(starsFor(3, scaled)).toBe(3);
    expect(applyPracticeResult(undefined, 3, today, content.rules, 3).complete).toBe(true);
    expect(applyPracticeResult(undefined, 1, today, content.rules, 3).complete).toBe(false);
    expect(applyPracticeResult(undefined, 8, today, content.rules).complete).toBe(true);
    expect(content.rules.unit_test.questions_per_module_up_to_5).toBe(3);
  });

  it("points the taunt screen at the four transparent boss cutouts", () => {
    expect(bossCutoutFile(1)).toBe("boss-q1-crypt-warden-cutout.png");
    expect(bossCutoutFile(2)).toBe("boss-q2-abyssal-shark-cutout.png");
    expect(bossCutoutFile(3)).toBe("boss-q3-shadow-lion-cutout.png");
    expect(bossCutoutFile(4)).toBe("boss-q4-obsidian-dragon-cutout.png");
    expect(bossCutoutUrl(1, "/little-steps/")).toBe("/little-steps/art/bosses/boss-q1-crypt-warden-cutout.png");
    expect(bossGateSource).toContain("bossCutoutUrl");
    expect(bossGateSource).toContain('data-testid="boss-portrait"');
    expect(bossGateSource).toContain("boss-cutout");
    expect(bossGateSource).not.toContain("boss.portrait");
  });
});
