import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { generateItem } from "../src/engine/generate";
import type { Item } from "../src/engine/items";
import { newProfile } from "../src/model/profile";
import { CheckItem } from "../src/ui/unitCheck";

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
});
