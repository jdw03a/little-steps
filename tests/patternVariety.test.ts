import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { generateItem } from "../src/engine/generate";
import { planPracticeQuestions } from "../src/engine/path";
import { sealQueue } from "../src/engine/variety";
import type { Item } from "../src/engine/items";
import { newProfile } from "../src/model/profile";

const content = loadContent();
const profile = newProfile(content, "Sam", "⭐", "2026-12-18", "sam");

function practice(moduleId: string): Item[] {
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

function form(item: Item): string {
  return String(item.stimulus.props.form ?? "");
}

function phase(item: Item): number {
  return Number(item.stimulus.props.phase ?? 0);
}

function hasOutsider(item: Item): boolean {
  const shown = ((item.stimulus.props.symbols as string[]) ?? []).join("");
  return item.choices.some((choice) => !item.correctIds.includes(choice.id) && !shown.includes(choice.emoji ?? choice.label));
}

describe("logic pattern variety", () => {
  it("varies the missing slot, and the structure of ABB, ABC, and growing sets", () => {
    const modules = [
      ["L.K.PAT.ab::logic/pattern-ab", false],
      ["L.K.PAT.abb::logic/pattern-abb", true],
      ["L.K.PAT.abc::logic/pattern-abc", true],
      ["L.K.PAT.growing::logic/pattern-growing", true],
      ["L.K.PAT.missing::logic/pattern-missing", false],
    ] as const;
    for (const [moduleId, expectForms] of modules) {
      const items = practice(moduleId);
      expect(items).toHaveLength(10);
      expect(new Set(items.map(phase)).size, moduleId).toBeGreaterThan(1);
      if (expectForms) expect(new Set(items.map(form)).size, moduleId).toBeGreaterThanOrEqual(3);
      for (const item of items) {
        expect(item.choices.length).toBeGreaterThanOrEqual(3);
        expect(item.choices.length).toBeLessThanOrEqual(4);
        expect(hasOutsider(item), moduleId).toBe(true);
      }
    }
    const rules = practice("L.K.SRT.rule::logic/sort-rule");
    expect(new Set(rules.map((item) => item.choices.find((choice) => item.correctIds.includes(choice.id))?.label)).size).toBeGreaterThan(1);
  });
});
