import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { generateItem } from "../src/engine/generate";
import { pictureLetter } from "../src/engine/generators/reading";
import type { GenCtx } from "../src/engine/generators/shared";
import type { Item } from "../src/engine/items";
import { mulberry32 } from "../src/engine/rng";
import { newProfile } from "../src/model/profile";
import { CheckItem } from "../src/ui/unitCheck";
import { showPromptText } from "../src/ui/promptText";

const content = loadContent();
const profile = newProfile(content, "Sam", "⭐", "2026-12-27", "sam");

function markup(item: Item, showPrompts = true) {
  return renderToStaticMarkup(createElement(CheckItem, { item, showPrompts, onAnswer: () => undefined }));
}

function promptTag(html: string) {
  const match = html.match(/<p class="([^"]+)" data-testid="prompt">([^<]*)<\/p>/);
  expect(match).toBeTruthy();
  return { className: match![1]!, text: match![2]! };
}

describe("CheckItem prompt visibility", () => {
  it("shows spoken unit-check prompts that do not give the answer away", () => {
    const missing = generateItem(content, profile, { skillId: "M.K.CC.count-10", templateId: "count-sequence/missing-number", tier: 2 }, 3);
    const order = generateItem(content, profile, { skillId: "M.K.CC.count-10", templateId: "count-sequence/order-cards", tier: 2 }, 4);
    expect(missing.promptText).toBe("Which number is missing?");
    expect(order.promptText).toBe("Put the numbers in counting order.");
    expect(missing.promptVisibility ?? "spoken").toBe("spoken");
    expect(order.promptVisibility ?? "spoken").toBe("spoken");

    const missingPrompt = promptTag(markup(missing));
    const orderPrompt = promptTag(markup(order));
    expect(missingPrompt).toEqual({ className: "prompt", text: "Which number is missing?" });
    expect(orderPrompt).toEqual({ className: "prompt", text: "Put the numbers in counting order." });
  });

  it("keeps a spoiler prompt off screen and still shows stems when prompts are off", () => {
    const missing = generateItem(content, profile, { skillId: "M.K.CC.count-10", templateId: "count-sequence/missing-number", tier: 2 }, 3);
    const spoiler: Item = {
      ...missing,
      promptText: "Tap the triangle",
      promptVisibility: "spoken",
      choices: [{ id: "tri", label: "triangle" }, { id: "sq", label: "square" }],
      correctIds: ["tri"],
    };
    expect(promptTag(markup(spoiler)).className).toBe("sr-only");

    const stem = generateItem(content, profile, { skillId: "M.K.MD.compare-length", templateId: "measure/length", tier: 2 }, 2);
    expect(stem.promptVisibility).toBe("stem");
    expect(promptTag(markup(stem, false))).toEqual({ className: "prompt", text: stem.promptText });
    expect(promptTag(markup(missing, false)).className).toBe("sr-only");
  });

  it("hides listening-only reading prompts and still shows safe math prompts", () => {
    const seeds = Array.from({ length: 40 }, (_, index) => index + 1);
    const letterName = seeds.map((seed) => generateItem(content, profile, { skillId: "R.K.RF1.letter-names-1", templateId: "letters/find", tier: 2 }, seed));
    const pictureStart = seeds.map((seed) => generateItem(content, profile, { skillId: "R.K.RF3.sound-g1", templateId: "sounds/picture", tier: 2 }, seed));
    const pictureEnd = seeds.map((seed) => pictureLetter(pictureLetterCtx(seed, 4)));
    const medial = seeds.map((seed) => generateItem(content, profile, { skillId: "R.K.RF2.medial-vowel", templateId: "phon/spoken", tier: 2 }, seed));
    const segment = seeds.map((seed) => generateItem(content, profile, { skillId: "R.K.RF2.phoneme-segment", templateId: "phon/spoken", tier: 2 }, seed));

    expect(letterName.every((item) => item.promptText.startsWith("Find the letter "))).toBe(true);
    expect(pictureStart.every((item) => /start with/.test(item.promptText))).toBe(true);
    expect(pictureEnd.some((item) => /at the end of/.test(item.promptText))).toBe(true);
    expect(pictureEnd.filter((item) => /at the end of/.test(item.promptText)).every((item) => showPromptText(item, true) === false)).toBe(true);
    expect(medial.every((item) => item.promptText.includes("middle of"))).toBe(true);
    expect(segment.every((item) => item.promptText.startsWith("How many sounds are in "))).toBe(true);

    for (const item of [...letterName, ...pictureStart, ...pictureEnd, ...medial, ...segment]) {
      expect(item.audioOnly).toBe(true);
      expect(item.promptVisibility).toBe("audio");
      expect(showPromptText(item, true)).toBe(false);
      expect(promptTag(markup(item)).className).toBe("sr-only");
    }

    const missing = generateItem(content, profile, { skillId: "M.K.CC.count-10", templateId: "count-sequence/missing-number", tier: 2 }, 3);
    const order = generateItem(content, profile, { skillId: "M.K.CC.count-10", templateId: "count-sequence/order-cards", tier: 2 }, 4);
    expect(missing.promptText).toBe("Which number is missing?");
    expect(order.promptText).toBe("Put the numbers in counting order.");
    expect(showPromptText(missing, true)).toBe(true);
    expect(showPromptText(order, true)).toBe(true);

    const wholeToken: Item = {
      ...order,
      promptText: "Put the numbers in counting order.",
      promptVisibility: "spoken",
      audioOnly: false,
      choices: [{ id: "a", label: "a" }, { id: "b", label: "b" }],
      correctIds: ["a"],
    };
    expect(showPromptText(wholeToken, true)).toBe(true);

    const letterSpoiler: Item = {
      ...letterName[0]!,
      promptText: "Find the letter P.",
      promptVisibility: "spoken",
      audioOnly: false,
      stimulus: { renderer: "none", props: {} },
      choices: [{ id: "p", label: "P" }, { id: "n", label: "N" }],
      correctIds: ["p"],
    };
    expect(showPromptText(letterSpoiler, true)).toBe(false);
  });
});

function pictureLetterCtx(seed: number, group: number): GenCtx {
  const skill = content.skillById["R.K.RF3.sound-g3"]!;
  const template = content.templatesBySkill[skill.id]!.find((item) => item.template_id === "sounds/picture")!;
  return {
    content,
    template: { ...template, skill_params: { ...template.skill_params, [skill.id]: { group, kind: "any" } } },
    skill,
    seed,
    tier: 2,
    easier: false,
    rng: mulberry32(seed),
    letterGroup: group,
  };
}
