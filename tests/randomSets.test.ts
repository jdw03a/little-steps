import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { canonicalAnswer } from "../src/engine/answerKey";
import { generateItem } from "../src/engine/generate";
import { planPracticeQuestions } from "../src/engine/path";
import { hasNumberRun, sealQueue, sessionSalt } from "../src/engine/variety";
import { newProfile } from "../src/model/profile";

const content = loadContent();
const profile = newProfile(content, "Sam", "⭐", "2026-12-18", "sam");

function answers(moduleId: string, salt: string): string[] {
  const mod = content.moduleById[moduleId]!;
  const sealed = sealQueue(content, profile, planPracticeQuestions(mod, content.rules, false), content.rules, salt);
  return sealed
    .filter((planned) => planned.reason !== "challenge")
    .map((planned) =>
      canonicalAnswer(
        generateItem(
          content,
          profile,
          { skillId: planned.skill_id, templateId: planned.template_id, tier: planned.tier, easier: planned.easier, slot: planned.slot },
          planned.seed ?? 1,
        ),
      ),
    );
}

describe("question sets are not a counting walk", () => {
  it("does not ask what comes after 1, then 2, then 3", () => {
    const keys = answers("M.K.CC.count-10::count-sequence/next-number", "count-10-next");
    expect(keys).toHaveLength(10);
    expect(hasNumberRun(keys)).toBe(false);
    expect(keys.slice(0, 3).join(",")).not.toBe("c:2,c:3,c:4");
  });

  it("gives a different order when the same module is played again", () => {
    const id = "M.K.CC.count-10::count-sequence/next-number";
    const first = answers(id, sessionSalt(id)).join("|");
    let different = false;
    for (let attempt = 0; attempt < 4 && !different; attempt += 1) {
      different = answers(id, sessionSalt(id)).join("|") !== first;
    }
    expect(different).toBe(true);
  });

  it("keeps every practice set free of a 3-long number run when the pool allows it", () => {
    const failures: string[] = [];
    for (const mod of content.modules) {
      const keys = answers(mod.id, mod.id);
      if (hasNumberRun(keys)) failures.push(`${mod.id}: ${keys.join(" ")}`);
    }
    expect(failures).toEqual([]);
  }, 60000);
});
