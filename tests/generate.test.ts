import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { resolveClip } from "../src/audio/resolve";
import { correctResponse, wrongResponse } from "../src/engine/debugAnswers";
import { generateItem, generators } from "../src/engine/generate";
import { grade } from "../src/engine/grade";
import { mulberry32 } from "../src/engine/rng";
import { newProfile } from "../src/model/profile";

const content = loadContent();
const profile = newProfile(content, "Sam", "⭐", "2026-12-07", "sam");

describe("generators", () => {
  it("rebuilds the same item from the same seed", () => {
    const a = generateItem(content, profile, { skillId: "M.K.CC.how-many-10", tier: 2 }, 482913);
    const b = generateItem(content, profile, { skillId: "M.K.CC.how-many-10", tier: 2 }, 482913);
    expect(a).toEqual(b);
    const c = generateItem(content, profile, { skillId: "M.K.CC.how-many-10", tier: 2 }, 99);
    expect(c.promptText === a.promptText && c.correctIds[0] === a.correctIds[0]).toBe(false);
  });

  it("asks how many with a matching numeral", () => {
    const item = generateItem(content, profile, { skillId: "M.K.CC.how-many-10", templateId: "object-counting/how-many", tier: 2 }, 7);
    expect(item.answerType).toBe("tap-choice");
    expect(item.stimulus.renderer).toBe("object-group");
    const count = item.stimulus.props.count;
    const correct = item.choices.find((choice) => choice.id === item.correctIds[0]);
    expect(correct?.numeral).toBe(count);
    expect(item.futureAnswer?.type).toBe("speech");
  });

  it("marks a letter-sound item with a keyword fallback instead of a bare phoneme", () => {
    const template = content.templatesBySkill["R.K.RF3.sound-g1"]!.find((item) => item.generator === "letter-sound")!;
    const item = generateItem(content, profile, { skillId: "R.K.RF3.sound-g1", tier: 2, templateId: template.template_id }, 3);
    expect(item.soundHelper).toBeTruthy();
    const sound = item.speak.find((part) => part.phoneme);
    expect(sound?.fallbackText?.toLowerCase()).toMatch(/as in|sound in/);
    const resolved = resolveClip(sound!, content.audioById);
    expect(resolved.mode).toBe("tts");
    expect(resolved.phonemeFallback).toBe(true);
    expect(resolved.text).toBe(sound?.fallbackText);
  });

  it("prefers a ready clip over speech synthesis", () => {
    const resolved = resolveClip(
      { text: "sss, as in sun", clipId: "aud.phon.s", phoneme: true, fallbackText: "sss, as in sun" },
      { "aud.phon.s": { id: "aud.phon.s", kind: "phoneme", status: "ready", file: "audio/phon/s.mp3", text: "sss" } },
    );
    expect(resolved.mode).toBe("file");
    expect(resolved.phonemeFallback).toBe(false);
  });

  it("grades a correct and an incorrect response for every skill", () => {
    const failures: string[] = [];
    for (const skill of content.skills) {
      for (const seed of [1, 2, 3, 4]) {
        try {
          const item = generateItem(content, profile, { skillId: skill.id, tier: 2 }, seed);
          if (!generators[content.templatesBySkill[skill.id]![seed % content.templatesBySkill[skill.id]!.length]!.generator]) {
            failures.push(`${skill.id} missing generator`);
          }
          if (!grade(item, correctResponse(item))) failures.push(`${skill.id} seed ${seed} correct graded wrong (${item.answerType} ${item.template_id})`);
          if (grade(item, wrongResponse(item))) failures.push(`${skill.id} seed ${seed} wrong graded correct (${item.answerType} ${item.template_id})`);
        } catch (error) {
          failures.push(`${skill.id} seed ${seed} threw ${(error as Error).message}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("keeps answer types and hint actions inside the registries", () => {
    const types = new Set(content.answerTypes.map((type) => type.id));
    for (const template of content.templates) {
      expect(types.has(template.answer_type)).toBe(true);
      expect(generators[template.generator]).toBeTypeOf("function");
      for (const hint of template.hints) expect(content.hintActions).toContain(hint.action);
    }
    expect(types.has("speech")).toBe(true);
    expect(types.has("parent-mark")).toBe(true);
  });

  it("draws stable numbers from a seed", () => {
    const rng = mulberry32(42);
    expect([rng.int(1, 10), rng.int(1, 10), rng.int(1, 10)]).toEqual([
      mulberry32(42).int(1, 10),
      (() => {
        const r = mulberry32(42);
        r.int(1, 10);
        return r.int(1, 10);
      })(),
      (() => {
        const r = mulberry32(42);
        r.int(1, 10);
        r.int(1, 10);
        return r.int(1, 10);
      })(),
    ]);
  });
});
