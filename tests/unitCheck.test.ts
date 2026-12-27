import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { moduleMapState, starsFor, unitTestMapState } from "../src/engine/path";
import { subjectJourney } from "../src/engine/progress";
import { applyUnitCheck, planUnitProbes, probeStep } from "../src/engine/unitCheck";
import { migrateProfile, newProfile } from "../src/model/profile";

const content = loadContent();
const today = "2026-12-12";

describe("unit placement check", () => {
  it("asks each skill in the unit once and samples a long list", () => {
    const counting = content.units.find((unit) => unit.id === "math-1")!;
    const probes = planUnitProbes(counting, content.moduleById);
    expect(probes).toHaveLength(counting.modules.length);
    expect(new Set(probes.map((probe) => probe.templateId)).size).toBe(counting.modules.length);
    expect(probes.every((probe) => probe.moduleIds.length === 1)).toBe(true);
    const long = {
      ...counting,
      modules: content.modules.filter((mod) => mod.subject === "Math").slice(0, 18).map((mod) => mod.id),
    };
    expect(planUnitProbes(long, content.moduleById).length).toBe(long.modules.length);
  });

  it("stops on two agreements and uses a third question only for a split", () => {
    const right = { correct: true, firstTry: true, hinted: false };
    const wrong = { correct: false, firstTry: true, hinted: false };
    expect(probeStep([right, right], 2)).toBe("pass");
    expect(probeStep([wrong, wrong], 2)).toBe("fail");
    expect(probeStep([right, wrong], 2)).toBe("continue");
    expect(probeStep([right, wrong, right], 3)).toBe("pass");
    expect(probeStep([right, wrong], 18)).toBe("fail");
  });

  it("tests modules out without stars and does not take stars away", () => {
    const unit = content.units.find((item) => item.id === "math-1")!;
    let profile = newProfile(content, "Sam", "⭐", today, "sam");
    profile = {
      ...profile,
      modules: {
        ...profile.modules,
        [unit.modules[0]!]: { lesson_done: true, best_score: 10, complete: true, runs: 1, review: null },
      },
    };
    profile = applyUnitCheck(profile, unit.id, unit.modules, ["M.K.CC.count-10"], today, content.rules);
    expect(profile.modules[unit.modules[0]!]?.best_score).toBe(10);
    expect(profile.modules[unit.modules[0]!]?.tested_out).toBeUndefined();
    expect(profile.modules[unit.modules[1]!]).toMatchObject({ complete: true, best_score: 10, tested_out: true });
    expect(starsFor(profile.modules[unit.modules[1]!]?.best_score ?? 0, content.rules)).toBe(3);
    const again = applyUnitCheck(profile, unit.id, [], ["M.K.CC.count-10"], "2026-12-13", content.rules);
    expect(again.modules[unit.modules[1]!]?.complete).toBe(true);
    expect(again.modules[unit.modules[1]!]?.tested_out).toBe(true);
    expect(again.unit_checks[unit.id]?.tested_out).toContain("M.K.CC.count-10");
    const next = moduleMapState(content.units, unit, unit.modules[1]!, again.modules, again.units);
    expect(next.state).toBe("completed");
    const test = unitTestMapState(content.units, unit, again.modules, again.units, today);
    expect(test.state).toBe("available");
    const journey = subjectJourney(content.grades, "Math", content.modules, content.units, again.modules, again.units, content.rules);
    expect(journey.working.modulesDone).toBe(unit.modules.length);
    expect(journey.working.starsEarned).toBe(unit.modules.length * 3);
  });

  it("gives 3 stars to a tested-out module that was saved with none", () => {
    const unit = content.units.find((item) => item.id === "math-1")!;
    const profile = newProfile(content, "Sam", "⭐", today, "sam");
    profile.modules[unit.modules[0]!] = { lesson_done: true, best_score: 0, complete: true, runs: 0, review: null, tested_out: true };
    const migrated = migrateProfile(profile, content);
    expect(migrated.modules[unit.modules[0]!]?.best_score).toBe(10);
    expect(starsFor(10, content.rules)).toBe(3);
  });
});
