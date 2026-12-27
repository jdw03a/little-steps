import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { canonicalAnswer } from "../src/engine/answerKey";
import { planPracticeQuestions } from "../src/engine/path";
import { generateItem } from "../src/engine/generate";
import { sequenceAnswers, sealQueue } from "../src/engine/variety";
import { monsterBubble, VICTORY_MS, DEFEAT_MS } from "../src/ui/battle";
import { migrateQuest } from "../src/engine/quest";
import { newProfile } from "../src/model/profile";

const content = loadContent();
const profile = newProfile(content, "Sam", "⭐", "2026-12-18", "sam");

function answersFor(moduleId: string) {
  const mod = content.moduleById[moduleId]!;
  const sealed = sealQueue(content, profile, planPracticeQuestions(mod, content.rules, false), content.rules, moduleId);
  return sealed
    .filter((item) => item.reason !== "challenge")
    .map((planned) => canonicalAnswer(generateItem(content, profile, { skillId: planned.skill_id, templateId: planned.template_id, tier: planned.tier, easier: planned.easier }, planned.seed ?? 1)));
}

describe("answer variety", () => {
  it("keeps 10 different answers when the skill can make that many", () => {
    const keys = answersFor("M.K.CC.how-many-10::object-counting/how-many");
    expect(keys).toHaveLength(10);
    expect(new Set(keys).size).toBe(10);
  });

  it("balances a two-answer skill without a long run or a strict flip-flop", () => {
    const keys = answersFor("M.K.MD.compare-length::measure/length");
    expect(keys).toHaveLength(10);
    const counts = new Map<string, number>();
    for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
    for (const count of counts.values()) expect(count).toBeGreaterThanOrEqual(4);
    let run = 1;
    for (let index = 1; index < keys.length; index += 1) {
      run = keys[index] === keys[index - 1] ? run + 1 : 1;
      expect(run).toBeLessThanOrEqual(2);
    }
    const flip = keys.every((key, index) => index === 0 || key !== keys[index - 1]);
    expect(flip).toBe(false);
  });

  it("builds a balanced sequence", () => {
    const order = sequenceAnswers(["longer", "shorter"], 10, true);
    expect(order.filter((item) => item === "longer").length).toBe(5);
    expect(order.every((item, index) => index < 2 || !(item === order[index - 1] && item === order[index - 2]))).toBe(true);
  });
});

describe("monster questions", () => {
  it("hides the spoken question and keeps a fill-in stem", () => {
    const spoken = generateItem(content, profile, { skillId: "M.K.CC.how-many-10", templateId: "object-counting/how-many", tier: 2 }, 3);
    const bubble = monsterBubble(spoken.promptVisibility, spoken.promptText, "Answer my riddle!");
    expect(bubble).toBe("Answer my riddle!");
    expect(bubble.includes(String(spoken.numericAnswer ?? spoken.correctIds[0]))).toBe(false);
    const stem = generateItem(content, profile, { skillId: "M.K.MD.compare-length", templateId: "measure/length", tier: 2 }, 2);
    expect(monsterBubble(stem.promptVisibility, stem.promptText, "Answer my riddle!")).toBe(stem.promptText);
    expect(VICTORY_MS).toBeGreaterThanOrEqual(10000);
    expect(VICTORY_MS).toBeLessThanOrEqual(14000);
    expect(DEFEAT_MS).toBeGreaterThanOrEqual(10000);
    expect(DEFEAT_MS).toBeLessThanOrEqual(14000);
  });
});

describe("quest migration", () => {
  it("pays gold for finished games in an open unit and owns gear after a passed unit", () => {
    const unit = content.units.find((item) => item.id === "math-1")!;
    let child = newProfile(content, "Sam", "⭐", "2026-12-18", "sam");
    child = {
      ...child,
      quest: { ...child.quest, migrated: false },
      modules: { [unit.modules[0]!]: { lesson_done: true, best_score: 10, complete: true, runs: 1, review: null, challenge_badge: true } },
    };
    const open = migrateQuest(child, content);
    expect(open.quest.gold).toBe(150);
    expect(open.quest.owned).not.toContain(`gear:${unit.modules[0]}`);
    const passed = migrateQuest({ ...child, units: { [unit.id]: { passed: true, best_ratio: 1, history: [] } } }, content);
    expect(passed.quest.owned).toContain(`gear:${unit.modules[0]}`);
    expect(passed.quest.gold).toBe(50);
  });
});
