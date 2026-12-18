import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import {
  attachReward,
  buildCheckpoints,
  checkpointKey,
  gradeStanding,
  markRewardGiven,
  openReward,
  percentComplete,
  rewardReady,
  subjectJourney,
} from "../src/engine/progress";
import type { ModuleProgress, UnitProgress } from "../src/model/types";

const rules = loadContent().rules;

function modules(count: number, grade = "K", subject = "Math") {
  return Array.from({ length: count }, (_, index) => ({ id: `${subject}-${grade}-m${index}`, grade, subject }));
}

function done(ids: string[]): Record<string, ModuleProgress> {
  const progress: Record<string, ModuleProgress> = {};
  for (const id of ids) progress[id] = { lesson_done: true, best_score: 10, complete: true, runs: 1, review: null };
  return progress;
}

describe("grade percent", () => {
  it("rounds completed modules down", () => {
    expect(percentComplete(0, 10)).toBe(0);
    expect(percentComplete(0, 0)).toBe(0);
    expect(percentComplete(1, 3)).toBe(33);
    expect(percentComplete(5, 12)).toBe(41);
    expect(percentComplete(8, 8)).toBe(100);
    const band = { id: "k", grade: "K", label: "Kindergarten", status: "ready" as const };
    const list = modules(12);
    const standing = gradeStanding(band, "Math", list, [], done(list.slice(0, 5).map((mod) => mod.id)), {}, rules);
    expect(standing.percent).toBe(41);
    expect(standing.modulesDone).toBe(5);
    expect(standing.starsEarned).toBe(15);
    expect(standing.starsPossible).toBe(36);
  });
});

describe("checkpoints", () => {
  it("lights a passed unit test and the milestones already reached", () => {
    const units = [
      { id: "math-1", grade: "K", subject: "Math", name: "Counting", order: 0, modules: ["a", "b", "c", "d"] },
      { id: "math-2", grade: "K", subject: "Math", name: "Adding", order: 1, modules: ["e", "f", "g", "h"] },
    ];
    const passed: Record<string, UnitProgress> = { "math-1": { passed: true, best_ratio: 1, history: [] } };
    const marks = buildCheckpoints("Math", "K", units, 8, 50, false, passed);
    const counting = marks.find((mark) => mark.unitId === "math-1");
    const adding = marks.find((mark) => mark.unitId === "math-2");
    expect(counting?.lit).toBe(true);
    expect(adding?.lit).toBe(false);
    expect(marks.find((mark) => mark.label === "25%")?.lit).toBe(true);
    expect(marks.find((mark) => mark.label === "50%")?.lit).toBe(true);
    expect(marks.find((mark) => mark.label === "75%")?.lit).toBe(false);
    expect(marks.find((mark) => mark.label === "100%")?.lit).toBe(false);
    expect(counting?.id).toBe(checkpointKey("Math", "K", "unit", "math-1"));
  });
});

describe("grade rollover", () => {
  const bands = [
    { id: "k", grade: "K", label: "Kindergarten", status: "ready" as const },
    { id: "g1", grade: "1", label: "Grade 1", status: "future" as const },
  ];

  it("advances a finished subject to a coming-soon grade and leaves the other subject", () => {
    const mathModules = modules(4, "K", "Math");
    const readingModules = modules(4, "K", "Reading");
    const unit = { id: "math-1", grade: "K", subject: "Math", name: "Counting", order: 0, modules: mathModules.map((mod) => mod.id) };
    const math = subjectJourney(
      bands,
      "Math",
      mathModules,
      [unit],
      done(mathModules.map((mod) => mod.id)),
      { "math-1": { passed: true, best_ratio: 1, history: [] } },
      rules,
    );
    expect(math.grades[0]?.complete).toBe(true);
    expect(math.working.grade).toBe("1");
    expect(math.working.comingSoon).toBe(true);
    expect(math.working.percent).toBe(0);
    expect(math.working.checkpoints.every((mark) => !mark.lit)).toBe(true);
    expect(math.comingSoon).toBe(true);

    const reading = subjectJourney(bands, "Reading", readingModules, [], {}, {}, rules);
    expect(reading.working.grade).toBe("K");
    expect(reading.working.comingSoon).toBe(false);
    expect(reading.working.percent).toBe(0);
    expect(reading.working.complete).toBe(false);
  });
});

describe("rewards", () => {
  it("attaches, opens, and marks a reward given", () => {
    const id = checkpointKey("Math", "K", "unit", "math-1");
    let rewards = attachReward({}, id, "  Ice cream trip  ");
    expect(rewards[id]).toEqual({ note: "Ice cream trip", given: false, opened: false });
    const checkpoint = { id, kind: "unit" as const, label: "Counting", position: 0.2, lit: true, unitId: "math-1" };
    expect(rewardReady(checkpoint, rewards[id])).toBe(true);
    expect(rewardReady({ ...checkpoint, lit: false }, rewards[id])).toBe(false);
    rewards = openReward(rewards, id);
    expect(rewards[id]?.opened).toBe(true);
    expect(rewardReady(checkpoint, rewards[id])).toBe(false);
    rewards = markRewardGiven(rewards, id);
    expect(rewards[id]?.given).toBe(true);
    expect(rewards[id]?.note).toBe("Ice cream trip");
    expect(attachReward(rewards, id, " ")).toEqual({});
  });
});
