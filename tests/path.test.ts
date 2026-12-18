import { describe, expect, it } from "vitest";
import type { LearningModule, LearningUnit } from "../src/content/types";
import { loadContent } from "../src/content/load";
import { addDays } from "../src/engine/dates";
import {
  applyPracticeResult,
  applyUnitResult,
  moduleMapState,
  modulePassed,
  planModuleQuestions,
  practicePoints,
  questionsPerModule,
  retryOpen,
  scoreUnitTest,
  starsFor,
  sunPhase,
  timedOut,
  unitOpen,
  unitTestMapState,
  unitTestPassed,
  weakestModules,
} from "../src/engine/path";
import type { ModuleProgress } from "../src/model/types";

const content = loadContent();
const rules = content.rules;
const today = "2026-12-08";

function mod(id: string, subject = "Math"): LearningModule {
  return {
    id,
    skill_id: id,
    template_id: "count-sequence/next-number",
    answer_type: "tap-choice",
    format_label: "tap the next number",
    name: id,
    subject,
    domain: "CC",
  };
}

const units: LearningUnit[] = [
  { id: "math-1", subject: "Math", name: "Counting 1", domain: "CC", order: 0, modules: ["a", "b", "c", "d"] },
  { id: "math-2", subject: "Math", name: "Counting 2", domain: "CC", order: 1, modules: ["e", "f", "g", "h"] },
];

function done(score = 10): ModuleProgress {
  return { lesson_done: true, best_score: score, complete: true, runs: 1, review: null };
}

describe("module completion", () => {
  it("completes at 8 points and counts a hint as half", () => {
    const eight = practicePoints(
      [...Array(8).fill({ correct: true, tries: 1, hints: 0 }), ...Array(2).fill({ correct: false, tries: 2, hints: 0 })],
      rules,
    );
    expect(eight).toBe(8);
    expect(modulePassed(eight, rules)).toBe(true);
    expect(starsFor(eight, rules)).toBe(1);
    const halves = practicePoints(
      [...Array(6).fill({ correct: true, tries: 1, hints: 0 }), ...Array(4).fill({ correct: true, tries: 2, hints: 0 })],
      rules,
    );
    expect(halves).toBe(8);
    expect(modulePassed(7, rules)).toBe(false);
    expect(starsFor(9, rules)).toBe(2);
    expect(starsFor(10, rules)).toBe(3);
  });

  it("floors the score onto the star tiers", () => {
    const tiers: [number, number][] = [
      [10, 3],
      [9.5, 2],
      [9, 2],
      [8.5, 1],
      [8, 1],
      [7.5, 0],
    ];
    for (const [score, stars] of tiers) {
      expect(starsFor(score, rules)).toBe(stars);
      expect(modulePassed(score, rules)).toBe(score >= rules.module.pass_points);
    }
    const saved = applyPracticeResult(undefined, 9.5, today, rules);
    expect(saved.complete).toBe(true);
    expect(starsFor(saved.best_score, rules)).toBe(2);
    const replay = applyPracticeResult(saved, 7.5, addDays(today, 1), rules);
    expect(replay.complete).toBe(true);
    expect(replay.best_score).toBe(9.5);
    expect(starsFor(replay.best_score, rules)).toBe(2);
  });

  it("keeps a better score when a later practice is lower", () => {
    const first = applyPracticeResult(undefined, 10, today, rules);
    expect(first.complete).toBe(true);
    expect(first.review?.next_due).toBe(addDays(today, 1));
    const again = applyPracticeResult(first, 6, addDays(today, 1), rules);
    expect(again.complete).toBe(true);
    expect(again.best_score).toBe(10);
    expect(again.runs).toBe(2);
  });

  it("asks ten questions of one template", () => {
    const plan = planModuleQuestions(mod("a"), rules.module.questions, false);
    expect(plan).toHaveLength(10);
    expect(new Set(plan.map((item) => item.template_id)).size).toBe(1);
  });
});

describe("unit lock and unlock", () => {
  it("opens the first module, then the next, then the checkpoint", () => {
    const modules: Record<string, ModuleProgress> = {};
    expect(moduleMapState(units, units[0]!, "a", modules, {}).state).toBe("available");
    expect(moduleMapState(units, units[0]!, "b", modules, {}).state).toBe("locked");
    modules.a = done();
    expect(moduleMapState(units, units[0]!, "b", modules, {}).state).toBe("available");
    expect(moduleMapState(units, units[0]!, "a", modules, {}).state).toBe("completed");
    expect(unitTestMapState(units, units[0]!, modules, {}, today).state).toBe("locked");
    for (const id of units[0]!.modules) modules[id] = done();
    expect(unitTestMapState(units, units[0]!, modules, {}, today).state).toBe("available");
    expect(unitOpen(units, units[1]!, {})).toBe(false);
    expect(moduleMapState(units, units[1]!, "e", modules, {}).state).toBe("locked");
    expect(unitOpen(units, units[1]!, { "math-1": { passed: true, best_ratio: 1, history: [] } })).toBe(true);
    expect(moduleMapState(units, units[1]!, "e", modules, { "math-1": { passed: true, best_ratio: 1, history: [] } }).state).toBe("available");
  });
});

describe("unit test timer and retry", () => {
  const limit = rules.unit_test.minutes;

  it("ends when the sun has set and counts unanswered as wrong", () => {
    const start = 1_000_000;
    expect(timedOut(start, start + limit * 60 * 1000 - 1, limit)).toBe(false);
    expect(timedOut(start, start + limit * 60 * 1000, limit)).toBe(true);
    expect(sunPhase(start, start, limit)).toBe(0);
    expect(sunPhase(start, start + limit * 60 * 1000, limit)).toBe(1);
    const scored = scoreUnitTest([1, 1, 1, 1], 8);
    expect(scored.total).toBe(12);
    expect(scored.ratio).toBeCloseTo(4 / 12);
    expect(unitTestPassed(scored.ratio, rules)).toBe(false);
    expect(unitTestPassed(0.8, rules)).toBe(true);
    expect(questionsPerModule(4, rules)).toBe(3);
    expect(questionsPerModule(6, rules)).toBe(2);
  });

  it("locks a failed test until the next day and lists the modules that were missed", () => {
    const failed = applyUnitResult(undefined, 0.4, false, today, ["b", "b", "a"], rules.unit_test.retry_days);
    expect(failed.passed).toBe(false);
    expect(failed.locked_until).toBe(addDays(today, 1));
    expect(retryOpen(failed.locked_until, today)).toBe(false);
    expect(retryOpen(failed.locked_until, addDays(today, 1))).toBe(true);
    expect(unitTestMapState(units, units[0]!, { a: done(), b: done(), c: done(), d: done() }, { "math-1": failed }, today).state).toBe("rest");
    expect(weakestModules(failed.history[0]!.missed)[0]).toBe("b");
    const passed = applyUnitResult(failed, 0.9, true, addDays(today, 1), [], 1);
    expect(passed.passed).toBe(true);
    expect(passed.locked_until).toBeUndefined();
  });
});

describe("content modules", () => {
  it("gives every module one format and puts it in one unit", () => {
    expect(content.modules.length).toBeGreaterThan(100);
    const formats = new Set(content.modules.map((item) => `${item.skill_id}|${item.template_id}|${item.answer_type}`));
    expect(formats.size).toBe(content.modules.length);
    const listed = content.units.flatMap((unit) => unit.modules);
    expect(new Set(listed).size).toBe(content.modules.length);
    for (const unit of content.units) expect(unit.modules.length).toBeGreaterThanOrEqual(4);
    for (const unit of content.units) expect(unit.modules.length).toBeLessThanOrEqual(6);
    expect(content.modules.every((item) => content.lessons[item.id])).toBe(true);
  });
});
