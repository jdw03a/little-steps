import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { binCeiling } from "../src/engine/counters";
import { generateItem } from "../src/engine/generate";
import { grade } from "../src/engine/grade";
import { planPracticeQuestions } from "../src/engine/path";
import { sealQueue } from "../src/engine/variety";
import { newProfile } from "../src/model/profile";
import { childPlace, parentPlace, rememberChild, rememberParent } from "../src/ui/placeMemory";
import type { Item } from "../src/engine/items";

const content = loadContent();
const profile = newProfile(content, "Sam", "⭐", "2026-12-18", "sam");

function arithmetic(values: number[]): boolean {
  if (values.length < 3) return true;
  const jump = values[1]! - values[0]!;
  return values.every((value, index) => index === 0 || value - values[index - 1]! === jump);
}

function orderedNumerals(item: Item): number[] {
  return (item.sequence ?? []).map((id) => item.choices.find((choice) => choice.id === id)?.numeral ?? 0);
}

function practiceItems(moduleId: string): Item[] {
  const mod = content.moduleById[moduleId]!;
  const sealed = sealQueue(content, profile, planPracticeQuestions(mod, content.rules, false), content.rules, moduleId);
  return sealed
    .filter((planned) => planned.reason !== "challenge")
    .map((planned) =>
      generateItem(
        content,
        profile,
        { skillId: planned.skill_id, templateId: planned.template_id, tier: planned.tier, easier: planned.easier, slot: planned.slot },
        planned.seed ?? 1,
      ),
    );
}

describe("number order variation", () => {
  it("keeps the first questions in a run and later questions gapped", () => {
    const items = practiceItems("M.K.CC.count-10::count-sequence/order-cards");
    expect(items).toHaveLength(10);
    const rows = items.map(orderedNumerals);
    expect(rows[0]!.length).toBeGreaterThanOrEqual(4);
    expect(arithmetic(rows[0]!)).toBe(true);
    expect(arithmetic(rows[1]!)).toBe(true);
    const later = rows.slice(2);
    expect(later.every((row) => !arithmetic(row))).toBe(true);
    expect(new Set(rows.map((row) => row.join(","))).size).toBe(10);
  });

  it("gaps the higher range too", () => {
    const items = practiceItems("M.K.CC.count-100-tens::count-sequence/order-cards");
    const later = items.slice(2).map(orderedNumerals);
    expect(later.length).toBeGreaterThanOrEqual(6);
    expect(later.every((row) => !arithmetic(row))).toBe(true);
    expect(later.every((row) => row.every((value) => value % 10 === 0))).toBe(true);
  });
});

describe("split counters", () => {
  it("lets a split go past the total and rejects a wrong sum", () => {
    const item = generateItem(content, profile, { skillId: "M.K.OA.decompose-10", templateId: "decompose/split", tier: 2 }, 6);
    const total = item.countRule?.total ?? 0;
    expect(total).toBeGreaterThan(0);
    expect(binCeiling(total)).toBeGreaterThan(total);
    expect(item.poolSize ?? 0).toBeGreaterThanOrEqual(binCeiling(total));
    expect(grade(item, { counts: { a: total + 4, b: 1 } })).toBe(false);
    expect(grade(item, { counts: { a: 1, b: Math.max(0, total - 2) } })).toBe(false);
    expect(grade(item, { counts: { a: 2, b: total - 2 } })).toBe(true);
  });

  it("raises the cap on the other counting bins", () => {
    const plate = generateItem(content, profile, { skillId: "M.K.CC.count-out-10", templateId: "object-counting/count-out", tier: 2 }, 3);
    const frame = generateItem(content, profile, { skillId: "M.K.NBT.ten-frame", templateId: "teens/build-ten", tier: 2 }, 2);
    const teen = generateItem(content, profile, { skillId: "M.K.NBT.teens-build", templateId: "teens/build", tier: 2 }, 4);
    const sticks = generateItem(content, profile, { skillId: "M.K.G.build-shapes", templateId: "shape-properties/build", tier: 2 }, 5);
    for (const item of [plate, frame, teen, sticks]) {
      const target = item.countRule?.total ?? 0;
      expect(item.poolSize ?? 0).toBeGreaterThan(target);
      expect(item.poolSize ?? 0).toBeGreaterThanOrEqual(binCeiling(target));
    }
    expect(frame.stimulus.props.ghost).toBeUndefined();
  });
});

describe("skip counting", () => {
  it("counts by twos and by fives, with a typed missing number", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const next = generateItem(content, profile, { skillId: "M.K.CC.skip-2", templateId: "count-sequence/next-number", tier: 2 }, seed);
      const answer = next.choices.find((choice) => choice.id === next.correctIds[0])?.numeral ?? 0;
      expect(answer % 2).toBe(0);
      expect(answer).toBeGreaterThanOrEqual(4);
      expect(answer).toBeLessThanOrEqual(20);
    }
    const typed = generateItem(content, profile, { skillId: "M.K.CC.skip-5", templateId: "typed/count-gap-equation", tier: 2 }, 8);
    expect(typed.answerType).toBe("number-pad");
    expect(typed.numericAnswer! % 5).toBe(0);
    expect(typed.numericAnswer).toBeGreaterThanOrEqual(5);
    expect(typed.numericAnswer).toBeLessThanOrEqual(100);
    expect(typed.maxDigits).toBe(3);
    const queue = planPracticeQuestions(content.moduleById["M.K.CC.skip-2::count-sequence/next-number"]!, content.rules, false);
    expect(queue).toHaveLength(11);
    expect(queue[10]?.reason).toBe("challenge");
    const units = content.units.filter((unit) => unit.id === "math-27" || unit.id === "math-28");
    expect(units.map((unit) => unit.modules.length)).toEqual([6, 6]);
    expect(content.units.find((unit) => unit.id === "math-26")?.order).toBe(25);
    expect(content.units.find((unit) => unit.id === "math-27")?.order).toBe(26);
  });
});

describe("list place", () => {
  it("remembers the subject, tab, and row", () => {
    rememberChild("Reading", "R.K.RF1.letters-all::letters/match-case");
    expect(childPlace()).toEqual({ subject: "Reading", focusId: "R.K.RF1.letters-all::letters/match-case" });
    rememberParent({ tab: "scores", subject: "Math", focusId: "check:math-4" });
    expect(parentPlace()).toEqual({ tab: "scores", subject: "Math", focusId: "check:math-4" });
  });
});
