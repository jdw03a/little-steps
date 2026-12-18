import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { generateItem } from "../src/engine/generate";
import { grade } from "../src/engine/grade";
import { newProfile } from "../src/model/profile";

const content = loadContent();
const profile = newProfile(content, "Sam", "⭐", "2026-12-18", "sam");

describe("matching questions", () => {
  it("gives every pairing item at least two extra choices", () => {
    const modules = content.modules.filter((mod) => mod.answer_type === "match-pairs");
    expect(modules.map((mod) => mod.id).sort()).toEqual([
      "M.K.CC.compare-groups-match::compare-groups/match",
      "R.K.L.opposites::vocab/opposites",
      "R.K.RF1.letters-all::letters/match-case",
    ]);
    const failures: string[] = [];
    for (const mod of modules) {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const item = generateItem(content, profile, { skillId: mod.skill_id, templateId: mod.template_id, tier: 2 }, seed);
        const prompts = item.leftChoices?.length ?? 0;
        const choices = item.rightChoices?.length ?? 0;
        const extra = choices - prompts;
        if (prompts < 3 || extra < 2 || extra > 3) failures.push(`${mod.id} seed ${seed} prompts ${prompts} choices ${choices}`);
        const correctIds = new Set(item.pairRule?.rightIds ?? (item.pairs ?? []).map((pair) => pair.rightId));
        const decoys = (item.rightChoices ?? []).filter((choice) => !correctIds.has(choice.id));
        if (decoys.length < 2) failures.push(`${mod.id} seed ${seed} decoys ${decoys.length}`);
        const correct = item.pairRule?.mode === "any-matching"
          ? { pairs: (item.pairRule.leftIds ?? []).map((id, index) => [id, item.pairRule!.rightIds[index]!] as [string, string]) }
          : { pairs: (item.pairs ?? []).map((pair) => [pair.leftId, pair.rightId] as [string, string]) };
        if (!grade(item, correct)) failures.push(`${mod.id} seed ${seed} correct graded wrong`);
      }
    }
    expect(failures).toEqual([]);
  });
});
