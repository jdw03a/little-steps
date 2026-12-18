import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { addDays } from "../src/engine/dates";
import {
  applyAttempt,
  average,
  finalizePrereqCheck,
  finalizeReview,
  qualifiesForMastery,
  recordSkillAttempt,
  scoreValue,
  sightSetComplete,
  unlockFrontier,
} from "../src/engine/mastery";
import { applyPlacementFail, applyPlacementPass, nextAnchor, probeDecision } from "../src/engine/placement";
import { shouldOfferBreak } from "../src/engine/session";
import { newProfile } from "../src/model/profile";
import { blankSkill, type SkillState } from "../src/model/types";
import type { Skill } from "../src/content/types";

const content = loadContent();
const rules = content.rules;
const today = "2026-12-07";

function practicing(): SkillState {
  return { ...blankSkill(), state: "practicing" };
}

describe("scoring and mastery", () => {
  it("scores a clean first try as 1 and a hint or retry as half", () => {
    expect(scoreValue(true, 1, 0, rules)).toBe(1);
    expect(scoreValue(true, 2, 0, rules)).toBe(0.5);
    expect(scoreValue(true, 1, 1, rules)).toBe(0.5);
    expect(scoreValue(false, 2, 1, rules)).toBe(0);
  });

  it("needs 10 items, two days, and 80 percent", () => {
    let state = practicing();
    for (let i = 0; i < 9; i++) state = recordSkillAttempt(state, 1, today, rules, true).state;
    expect(qualifiesForMastery(state, rules, true)).toBe(false);
    state = recordSkillAttempt(state, 1, today, rules, true).state;
    expect(qualifiesForMastery(state, rules, true)).toBe(false);
    const nextDay = recordSkillAttempt(state, 1, addDays(today, 1), rules, true);
    expect(nextDay.justMastered).toBe(true);
    expect(nextDay.state.state).toBe("mastered");
    expect(nextDay.state.review?.next_due).toBe(addDays(addDays(today, 1), 1));
  });

  it("counts a hinted correct as half, so eight full and four halves reach 80 percent", () => {
    const state = practicing();
    state.window = [...Array(8).fill(1), ...Array(4).fill(0.5)];
    state.days = [today, addDays(today, 1)];
    expect(average(state.window.slice(-10))).toBeCloseTo(0.8);
    expect(qualifiesForMastery(state, rules, true)).toBe(true);
    state.window = [...Array(5).fill(1), ...Array(5).fill(0.5)];
    expect(qualifiesForMastery(state, rules, true)).toBe(false);
  });

  it("holds sight-word mastery until every word in the set is known", () => {
    const words = [
      { word: "a" },
      { word: "and" },
    ];
    const progress = {
      a: { correct: 3, days: [today, addDays(today, 1)], state: "known" as const },
      and: { correct: 2, days: [today, addDays(today, 1)], state: "learning" as const },
    };
    expect(sightSetComplete(words, progress, rules)).toBe(false);
    progress.and.correct = 3;
    expect(sightSetComplete(words, progress, rules)).toBe(true);
  });
});

describe("step back and review", () => {
  it("steps back after 3 misses in a row", () => {
    let state = practicing();
    let stepped = false;
    for (let i = 0; i < 3; i++) {
      const result = recordSkillAttempt(state, 0, today, rules, true);
      state = result.state;
      stepped = stepped || result.steppedBack;
    }
    expect(stepped).toBe(true);
    expect(state.step_back).toBe(true);
    expect(state.needs_review).toBe(true);
  });

  it("steps back when the last 6 average below 50 percent", () => {
    let state = practicing();
    state.window = [1, 0, 0, 0, 0];
    state = recordSkillAttempt(state, 0, today, rules, true).state;
    expect(state.step_back).toBe(true);
    expect(average(state.window.slice(-6))).toBeLessThan(0.5);
  });

  it("demotes a failed review and advances a passed one", () => {
    const profile = newProfile(content, "Sam", "⭐", today, "sam");
    profile.skills["M.K.CC.count-10"] = {
      ...practicing(),
      state: "mastered",
      mastered_on: today,
      review: { step: 0, next_due: today, checks_left: 0 },
      window: Array(10).fill(1),
      days: [today, addDays(today, 1)],
    };
    const failed = finalizeReview(profile, "M.K.CC.count-10", 1, 3, rules, today);
    expect(failed.skills["M.K.CC.count-10"]?.state).toBe("practicing");
    expect(failed.skills["M.K.CC.count-10"]?.review).toBeNull();
    const passed = finalizeReview(profile, "M.K.CC.count-10", 3, 3, rules, today);
    expect(passed.skills["M.K.CC.count-10"]?.state).toBe("mastered");
    expect(passed.skills["M.K.CC.count-10"]?.review?.next_due).toBe(addDays(today, 3));
  });

  it("demotes a placed skill when a verification review has any miss", () => {
    const profile = newProfile(content, "Sam", "⭐", today, "sam");
    profile.skills["M.K.CC.count-10"] = {
      ...blankSkill(),
      state: "mastered",
      placed: true,
      review: { step: 0, next_due: today, checks_left: 2 },
    };
    const failed = finalizeReview(profile, "M.K.CC.count-10", 2, 3, rules, today);
    expect(failed.skills["M.K.CC.count-10"]?.state).toBe("practicing");
    expect(failed.skills["M.K.CC.count-10"]?.placed).toBe(false);
  });

  it("sends a prerequisite back to practicing when its check is missed", () => {
    const profile = newProfile(content, "Sam", "⭐", today, "sam");
    profile.skills["M.K.CC.count-10"] = { ...blankSkill(), state: "mastered" };
    const next = finalizePrereqCheck(profile, "M.K.CC.count-10", 1, 3, rules);
    expect(next.skills["M.K.CC.count-10"]?.state).toBe("practicing");
    expect(next.skills["M.K.CC.count-10"]?.needs_review).toBe(true);
  });
});

describe("unlock and sessions", () => {
  it("unlocks the two lowest ready skills in each subject", () => {
    const profile = newProfile(content, "Sam", "🦉", today, "sam");
    const math = content.skills.filter((skill) => skill.subject === "Math" && profile.skills[skill.id]?.state === "practicing");
    const reading = content.skills.filter((skill) => skill.subject === "Reading" && profile.skills[skill.id]?.state === "practicing");
    expect(math).toHaveLength(2);
    expect(reading).toHaveLength(2);
    expect(math.map((skill) => skill.id)).toEqual(["M.K.CC.count-10", "M.K.MD.attribute-names"]);
    expect(reading.map((skill) => skill.id)).toEqual(["R.K.RF1.print-direction", "R.K.RF1.letter-names-1"]);
    const again = unlockFrontier(profile, content);
    const still = content.skills.filter((skill) => skill.subject === "Math" && again.skills[skill.id]?.state === "practicing");
    expect(still).toHaveLength(2);
  });

  it("keeps math and reading as separate module lists", () => {
    const math = content.modules.filter((item) => item.subject === "Math");
    const reading = content.modules.filter((item) => item.subject === "Reading");
    expect(math.length).toBeGreaterThan(0);
    expect(reading.length).toBeGreaterThan(0);
    expect(content.units.filter((unit) => unit.subject === "Math").every((unit) => unit.modules.every((id) => content.moduleById[id]?.subject === "Math"))).toBe(true);
    expect(content.units.filter((unit) => unit.subject === "Reading").every((unit) => unit.modules.every((id) => content.moduleById[id]?.subject === "Reading"))).toBe(true);
  });

  it("offers a break after 3 misses across items", () => {
    expect(shouldOfferBreak(2)).toBe(false);
    expect(shouldOfferBreak(3)).toBe(true);
  });

  it("records an attempt and can master across two days", () => {
    let profile = newProfile(content, "Sam", "⭐", today, "sam");
    for (let i = 0; i < 10; i++) {
      profile = applyAttempt(
        profile,
        {
          skill_id: "M.K.CC.count-10",
          item_id: `item-${i}`,
          answer_type: "tap-choice",
          correct: true,
          tries: 1,
          hints_used: 0,
          response_ms: 2000,
          session_id: "s",
          ts: `${today}T10:00:00`,
        },
        content,
        today,
      ).profile;
    }
    expect(profile.skills["M.K.CC.count-10"]?.state).toBe("practicing");
    const done = applyAttempt(
      profile,
      {
        skill_id: "M.K.CC.count-10",
        item_id: "item-next",
        answer_type: "tap-choice",
        correct: true,
        tries: 1,
        hints_used: 0,
        response_ms: 2000,
        session_id: "s",
        ts: `${addDays(today, 1)}T10:00:00`,
      },
      content,
      addDays(today, 1),
    );
    expect(done.justMastered).toBe(true);
    expect(done.profile.skills["M.K.CC.count-10"]?.state).toBe("mastered");
  });
});

describe("placement", () => {
  const tiny: Skill[] = [
    { id: "A", subject: "Math", domain: "CC", level: 1, name: "A", description: "", standards: [], prerequisites: [], family: "f" },
    { id: "B", subject: "Math", domain: "CC", level: 2, name: "B", description: "", standards: [], prerequisites: ["A"], family: "f" },
    { id: "C", subject: "Math", domain: "CC", level: 3, name: "C", description: "", standards: [], prerequisites: ["B"], family: "f" },
  ];

  it("picks the anchor that splits the unknown skills most evenly", () => {
    expect(nextAnchor(["A", "B", "C"], tiny, new Set(), new Set())).toBe("B");
  });

  it("passes an anchor and its prerequisites, and fails descendants", () => {
    let profile = newProfile(content, "Sam", "⭐", today, "sam");
    profile = applyPlacementPass(profile, "M.K.CC.count-20", content.skills, rules, today);
    expect(profile.skills["M.K.CC.count-20"]?.state).toBe("mastered");
    expect(profile.skills["M.K.CC.count-20"]?.placed).toBe(true);
    expect(profile.skills["M.K.CC.count-10"]?.state).toBe("mastered");
    profile = applyPlacementFail(profile, "M.K.CC.count-10", content.skills);
    expect(profile.skills["M.K.CC.count-20"]?.state).toBe("locked");
    expect(profile.placement.not_yet).toContain("M.K.CC.count-100-ones");
  });

  it("stops a probe early when the first two trials agree", () => {
    expect(probeDecision([{ correct: true, firstTry: true, hinted: false }, { correct: true, firstTry: true, hinted: false }])).toBe("pass");
    expect(probeDecision([{ correct: false, firstTry: true, hinted: false }, { correct: false, firstTry: true, hinted: false }])).toBe("fail");
    expect(probeDecision([{ correct: true, firstTry: true, hinted: false }, { correct: false, firstTry: true, hinted: false }])).toBe("continue");
    expect(
      probeDecision([
        { correct: true, firstTry: true, hinted: false },
        { correct: false, firstTry: true, hinted: false },
        { correct: true, firstTry: true, hinted: false },
      ]),
    ).toBe("pass");
  });
});
