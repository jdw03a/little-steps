import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { buildChallenge } from "../src/engine/challenge";
import { generateItem } from "../src/engine/generate";
import { abandonUnitTest } from "../src/engine/path";
import { planUnitProbes } from "../src/engine/unitCheck";
import { mulberry32 } from "../src/engine/rng";
import { newProfile } from "../src/model/profile";
import { firstGlyph, pictureParts } from "../src/ui/picture";
import emojiMap from "../src/../content/emoji-map.json";

const content = loadContent();
const profile = newProfile(content, "Sam", "⭐", "2026-12-27", "sam");
const map = emojiMap as Record<string, string>;

function many(skillId: string, templateId: string, count: number) {
  return Array.from({ length: count }, (_, seed) => generateItem(content, profile, { skillId, templateId, tier: 2, slot: seed }, seed + 1));
}

describe("QA punch list", () => {
  it("shows a countable group on every order-by-count card and never starts sorted", () => {
    for (const item of many("M.K.MD.order-by-count", "sort/order", 40)) {
      expect(item.choices.every((choice) => (choice.group?.count ?? 0) > 0)).toBe(true);
      expect(item.speak.length).toBeGreaterThan(1);
      const shown = item.choices.map((choice) => choice.id).join();
      expect(shown).not.toBe((item.sequence ?? []).join());
    }
  });

  it("maps pattern icons and splits repeated growing symbols", () => {
    for (const icon of ["🔵", "🟢", "🔺", "⬛", "🔴"]) expect(map[icon]).toBeTruthy();
    expect(pictureParts("🔴🔴")).toEqual(["🔴", "🔴"]);
    expect(firstGlyph("🔵")).toBe("🔵");
    expect(firstGlyph("🔵")).not.toBe("?");
    const patternTemplates = content.templates.filter((template) => template.generator === "pattern");
    expect(patternTemplates.length).toBeGreaterThan(0);
    for (const template of patternTemplates) {
      for (let seed = 1; seed <= 12; seed++) {
        const item = generateItem(content, profile, { skillId: template.skills[0]!, templateId: template.template_id, tier: 2, slot: seed }, seed);
        const symbols = (item.stimulus.props.symbols as string[]) ?? [];
        for (const symbol of symbols) {
          if (symbol === "?" || /[a-z]/i.test(symbol)) continue;
          expect(pictureParts(symbol) || map[symbol]).toBeTruthy();
        }
        for (const choice of item.choices) {
          if (!choice.emoji) continue;
          expect(pictureParts(choice.emoji) || map[choice.emoji]).toBeTruthy();
        }
      }
    }
  });

  it("asks every Counting 1 template and every Letter names template", () => {
    const counting = content.units.find((unit) => unit.id === "math-1")!;
    const probes = planUnitProbes(counting, content.moduleById);
    expect(probes.map((probe) => probe.moduleId)).toEqual(counting.modules);
    const letters = content.units.find((unit) => unit.id === "reading-1")!;
    const letterProbes = planUnitProbes(letters, content.moduleById);
    expect(letterProbes.some((probe) => probe.templateId === "letters/match-case")).toBe(true);
    expect(letterProbes).toHaveLength(letters.modules.length);
  });

  it("locks a stopped boss check until the retry day", () => {
    const locked = abandonUnitTest(undefined, "2026-12-27", 1);
    expect(locked.passed).toBe(false);
    expect(locked.locked_until).toBe("2026-12-28");
  });

  it("shuffles the first-word answer out of a fixed first slot", () => {
    const slots = new Set<number>();
    for (const item of many("R.K.RF1.print-direction", "print/first-word", 40)) {
      slots.add(item.choices.findIndex((choice) => choice.id === item.correctIds[0]));
    }
    expect(slots.size).toBeGreaterThan(1);
  });

  it("names the skip interval and shows two earlier terms", () => {
    for (const skill of ["M.K.CC.skip-2", "M.K.CC.skip-5"]) {
      const template = skill.endsWith("2") ? "typed/count-next-equation" : "typed/count-next-picture";
      const word = skill.endsWith("2") ? "twos" : "fives";
      for (const item of many(skill, template, 16)) {
        expect(item.promptText.toLowerCase()).toContain(word);
        expect(item.speak.some((part) => part.text.toLowerCase().includes(word))).toBe(true);
        const numbers = (item.stimulus.props.numbers as number[] | undefined) ?? (item.hintStimulus?.props.numbers as number[] | undefined);
        if (numbers) expect(numbers.filter((value) => value != null).length).toBeGreaterThanOrEqual(2);
      }
      for (const item of many(skill, "count-sequence/next-number", 12)) {
        expect(item.promptText.toLowerCase()).toContain(word);
        const heard = item.speak.map((part) => part.text).join(" ");
        expect(heard.split(",").length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("hides the letters on build-the-word", () => {
    const item = generateItem(content, profile, { skillId: "R.K.RF3.read-cvc-a", templateId: "decoding/build", tier: 2 }, 4);
    const parts = item.stimulus.props.parts as string[];
    expect(parts.length).toBeGreaterThan(0);
    expect(parts.every((part) => part === "")).toBe(true);
  });

  it("asks compare-characters from a passage that includes both children", () => {
    const story = content.banks.passages.find((passage) => passage.questions.some((question) => question.skills.includes("R.K.RL.compare-characters")));
    expect(story?.sentences.join(" ")).toMatch(/Sam/);
    expect(story?.sentences.join(" ")).toMatch(/Mia/);
    const question = story!.questions.find((entry) => entry.skills.includes("R.K.RL.compare-characters"))!;
    expect(question.prompt.toLowerCase()).not.toContain("both share");
    expect(question.prompt.toLowerCase()).not.toContain("kind");
    const item = generateItem(content, profile, { skillId: "R.K.RL.compare-characters", templateId: "comprehension/question", tier: 2 }, 3);
    expect(item.stimulus.props.sentences).toEqual(story!.sentences);
  });

  it("shows both measured objects and varies which one is longer", () => {
    const skill = content.skills.find((entry) => entry.domain === "MD")!;
    const longer = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const ctxSkill = content.skillById[skill.id]!;
      const item = buildChallenge({
        content,
        template: content.templates[0]!,
        skill: ctxSkill,
        seed,
        tier: 2,
        easier: false,
        rng: mulberry32(seed),
        letterGroup: 1,
      });
      if (item.stimulus.renderer !== "measure-pair") continue;
      expect(item.stimulus.renderer).toBe("measure-pair");
      const left = item.stimulus.props.left as { length: number; label: string };
      const right = item.stimulus.props.right as { length: number; label: string };
      expect(left.length).not.toBe(right.length);
      const answer = item.choices.find((choice) => choice.id === item.correctIds[0])!;
      longer.add(answer.label);
    }
    expect(longer.has("the pencil")).toBe(true);
    expect([...longer].some((label) => label !== "the pencil")).toBe(true);
  });

  it("keeps zero choices and read-along art unique", () => {
    for (const item of many("M.K.CC.zero", "numeral-skills/zero", 30)) {
      const counts = item.choices.map((choice) => choice.group?.count);
      expect(new Set(counts).size).toBe(counts.length);
    }
    for (const passage of content.banks.passages) {
      for (const question of passage.questions) {
        const art = question.choices.map((choice) => choice.emoji).filter(Boolean);
        expect(new Set(art).size).toBe(art.length);
      }
    }
  });

  it("never starts number-order cards already sorted", () => {
    for (const item of many("M.K.CC.count-10", "count-sequence/order-cards", 40)) {
      expect(item.choices.map((choice) => choice.id).join()).not.toBe((item.sequence ?? []).join());
    }
  });

  it("shows at least three growing-pattern steps", () => {
    for (let seed = 1; seed <= 24; seed++) {
      const item = generateItem(content, profile, { skillId: "L.K.PAT.growing", templateId: "logic/pattern-growing", tier: 2, slot: seed }, seed);
      const symbols = (item.stimulus.props.symbols as string[]) ?? [];
      expect(symbols.length).toBeGreaterThanOrEqual(3);
    }
  });
});
