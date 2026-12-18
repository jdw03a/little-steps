import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { correctResponse, wrongResponse } from "../src/engine/debugAnswers";
import { generateItem } from "../src/engine/generate";
import { grade } from "../src/engine/grade";
import { appendDigit, backspaceDigit } from "../src/engine/numberPad";
import { moduleMapState, planModuleQuestions, practicePoints, subjectUnits, unitTestModules } from "../src/engine/path";
import { migrateProfile, newProfile } from "../src/model/profile";

const content = loadContent();
const profile = newProfile(content, "Sam", "⭐", "2026-12-08", "sam");

describe("number pad", () => {
  it("types digits, deletes, and stops at the length cap", () => {
    expect(appendDigit("", "4", 2)).toBe("4");
    expect(appendDigit("4", "3", 2)).toBe("43");
    expect(appendDigit("43", "9", 2)).toBe("43");
    expect(appendDigit("4", "a", 2)).toBe("4");
    expect(appendDigit("4", "12", 2)).toBe("4");
    expect(backspaceDigit("43")).toBe("4");
    expect(backspaceDigit("")).toBe("");
  });

  it("grades a typed number, including a second try and an empty pad", () => {
    const item = generateItem(content, profile, { skillId: "M.K.OA.add-5-objects", templateId: "typed/add-equation", tier: 2 }, 11);
    expect(item.answerType).toBe("number-pad");
    expect(item.stimulus.renderer).toBe("equation");
    expect(item.stimulus.props.text).toMatch(/^\d+ \+ \d+ = \?$/);
    expect(item.hintStimulus?.renderer).toBe("join");
    expect(item.maxDigits).toBe(2);
    expect(item.numericAnswer).toBeGreaterThanOrEqual(0);
    expect(item.numericAnswer).toBeLessThanOrEqual(5);
    expect(grade(item, { value: String(item.numericAnswer) })).toBe(true);
    expect(grade(item, correctResponse(item))).toBe(true);
    expect(grade(item, wrongResponse(item))).toBe(false);
    expect(grade(item, { value: "" })).toBe(false);
    expect(grade(item, { value: "no" })).toBe(false);
    expect(item.stimulus.renderer).not.toBe("join");
    expect(item.hintStimulus?.renderer).toBe("join");
    const afterHint = practicePoints(
      [{ correct: true, tries: 2, hints: 1 }],
      content.rules,
    );
    expect(afterHint).toBe(0.5);
    const picture = generateItem(content, profile, { skillId: "M.K.OA.add-5-objects", templateId: "typed/add-picture", tier: 2 }, 11);
    expect(picture.stimulus.renderer).toBe("join");
    expect(picture.promptText).toMatch(/^\d+ \S+ \+ \d+ \S+ = \?$/);
    expect(picture.hintStimulus).toBeUndefined();
    expect(grade(picture, { value: String(picture.numericAnswer) })).toBe(true);
  });

  it("puts typed modules after tap modules and includes them in the unit check", () => {
    const typed = content.modules.filter((mod) => mod.answer_type === "number-pad");
    expect(typed.length).toBeGreaterThan(0);
    const bySkill = new Map<string, typeof content.modules>();
    for (const mod of content.modules) {
      const list = bySkill.get(mod.skill_id) ?? [];
      list.push(mod);
      bySkill.set(mod.skill_id, list);
    }
    for (const [skillId, group] of bySkill) {
      const firstPad = group.findIndex((mod) => mod.answer_type === "number-pad");
      if (firstPad < 0) continue;
      expect(group.slice(0, firstPad).every((mod) => mod.answer_type !== "number-pad"), skillId).toBe(true);
      const equations = group.filter((mod) => mod.template_id.endsWith("equation"));
      if (equations.length) expect(group.at(-1)?.template_id.endsWith("equation")).toBe(true);
    }
    const unit = content.units.find((item) => item.modules.some((id) => id.endsWith("::typed/add-equation")));
    expect(unit).toBeTruthy();
    const sources = unitTestModules(unit!, content.modules);
    expect(sources.some((mod) => mod.template_id === "typed/add-equation")).toBe(true);
    expect(sources.some((mod) => mod.template_id === "typed/add-picture")).toBe(false);
    const counting = content.units.find((item) => item.modules.some((id) => id.endsWith("::typed/count-picture")));
    expect(unitTestModules(counting!, content.modules).some((mod) => mod.template_id === "typed/count-picture")).toBe(true);
    const planned = planModuleQuestions(content.moduleById[unit!.modules.find((id) => id.endsWith("::typed/add-equation"))!]!, 2, false);
    expect(planned.every((row) => row.template_id === "typed/add-equation")).toBe(true);
    const plainNext = generateItem(content, profile, { skillId: "M.K.CC.count-20", templateId: "typed/count-next-equation", tier: 2 }, 4);
    expect(plainNext.stimulus.renderer).toBe("equation");
    expect(String(plainNext.stimulus.props.text)).toMatch(/^What number comes after \d+\?$/);
    expect(plainNext.hintStimulus?.renderer).toBe("number-strip");
  });

  it("keeps old stars and unlocks a new typed module only after the one before it", () => {
    const unit = content.units.find((item) => item.modules.some((id) => id.includes("::typed/")))!;
    const typedId = unit.modules.find((id) => id.includes("::typed/"))!;
    const typedIndex = unit.modules.indexOf(typedId);
    const previousId = unit.modules[typedIndex - 1];
    const saved = newProfile(content, "Sam", "⭐", "2026-12-08", "sam");
    if (previousId) {
      saved.modules[previousId] = { lesson_done: true, best_score: 10, complete: true, runs: 1, review: null };
    }
    saved.progress_version = 2;
    const migrated = migrateProfile(saved, content);
    expect(migrated.modules[typedId]).toBeUndefined();
    if (previousId) expect(migrated.modules[previousId]?.best_score).toBe(10);
    const before = moduleMapState(content.units, unit, typedId, saved.modules, {});
    if (previousId) expect(before.state).toBe("available");
    const locked = moduleMapState(content.units, unit, typedId, {}, {});
    if (previousId && unit.order === 0) expect(locked.state).toBe("locked");
    const math = subjectUnits(content.units, "Math", "K");
    expect(math.every((item) => item.grade === "K")).toBe(true);
    expect(subjectUnits(content.units, "Math", "1")).toEqual([]);
  });
});
