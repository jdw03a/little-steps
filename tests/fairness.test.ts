import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { buildChallenge } from "../src/engine/challenge";
import { generateItem } from "../src/engine/generate";
import { grade } from "../src/engine/grade";
import { correctResponse, wrongResponse } from "../src/engine/debugAnswers";
import { challengeCountFor, planPracticeQuestions } from "../src/engine/path";
import type { GenCtx } from "../src/engine/generators/shared";
import { mulberry32 } from "../src/engine/rng";
import { newProfile } from "../src/model/profile";
import { answerLeak } from "../src/engine/visibleAnswer";

const content = loadContent();
const profile = newProfile(content, "Sam", "⭐", "2026-12-10", "sam");

describe("challenge questions", () => {
  it("adds one unscored bonus after the ten questions for kindergarten", () => {
    expect(challengeCountFor(content.rules, "K")).toBe(1);
    const module = content.modules.find((item) => item.subject === "Math")!;
    const queue = planPracticeQuestions(module, content.rules, false);
    expect(queue).toHaveLength(11);
    expect(queue.slice(0, 10).every((item) => item.reason === "practice")).toBe(true);
    expect(queue[10]?.reason).toBe("challenge");
  });

  it("builds a harder question for every skill that still grades", () => {
    const failures: string[] = [];
    for (const skill of content.skills) {
      const template = content.templatesBySkill[skill.id]?.[0] ?? content.templates[0]!;
      const ctx: GenCtx = { content, template, skill, seed: 3, tier: 2, easier: false, rng: mulberry32(3), letterGroup: 1 };
      try {
        const item = buildChallenge(ctx);
        if (!item.challenge || item.difficulty !== 2) failures.push(`${skill.id} flags`);
        if (!grade(item, correctResponse(item))) failures.push(`${skill.id} correct`);
        if (grade(item, wrongResponse(item))) failures.push(`${skill.id} wrong accepted`);
      } catch (error) {
        failures.push(`${skill.id} ${(error as Error).message}`);
      }
    }
    expect(failures).toEqual([]);
  });
});

describe("printed answers", () => {
  it("does not show the correct answer in the question text", () => {
    const failures: string[] = [];
    for (const mod of content.modules) {
      const showsPrint = Boolean(content.skillById[mod.skill_id]?.shows_print);
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const item = generateItem(content, profile, { skillId: mod.skill_id, templateId: mod.template_id, tier: seed % 2 === 0 ? 2 : 1 }, seed + 11);
        const leak = answerLeak(item, showsPrint);
        if (leak) failures.push(`${mod.id} “${leak}”`);
      }
    }
    for (const skill of content.skills) {
      const template = content.templatesBySkill[skill.id]?.[0] ?? content.templates[0]!;
      const ctx = { content, template, skill, seed: 9, tier: 2, easier: false, rng: mulberry32(9), letterGroup: 1 };
      const item = buildChallenge(ctx);
      const leak = answerLeak(item, Boolean(skill.shows_print));
      if (leak) failures.push(`challenge ${skill.id} “${leak}”`);
    }
    expect([...new Set(failures)].join("\n")).toBe("");
  });
});

describe("sentence builder", () => {
  it("hides the sentence and does not leave the tiles in order", () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const item = generateItem(content, profile, { skillId: "R.K.RF1.speech-to-print", templateId: "print/follow", tier: 2 }, seed);
      expect(item.answerType).toBe("build-sentence");
      expect(item.stimulus.renderer).not.toBe("sentence");
      expect(item.revealSentence).toBeTruthy();
      const shown = item.choices.map((choice) => choice.id).join("|");
      const answer = (item.sequence ?? []).join("|");
      expect(shown.startsWith(answer)).toBe(false);
    }
  });
});
