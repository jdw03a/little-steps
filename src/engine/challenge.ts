import type { Skill } from "../content/types";
import type { Choice, Item } from "./items";
import type { GenCtx } from "./generators/shared";
import { makeItem, say } from "./generators/shared";
import { shuffle } from "./rng";

/**
 * One bonus question, a step past the module. Difficulty 2 means one step harder than a typical K item.
 * Later grades can raise challenge count in mastery-rules without a new generator.
 */
export function buildChallenge(ctx: GenCtx): Item {
  const skill = ctx.skill;
  const item = byFamily(ctx, skill);
  item.challenge = true;
  item.difficulty = 2;
  item.promptText = `Challenge! ${item.promptText}`;
  return item;
}

function choiceItem(ctx: GenCtx, prompt: string, spoken: string, labels: string[], correct: string, emoji?: string): Item {
  const unique = Array.from(new Set(labels));
  const choices: Choice[] = shuffle(ctx.rng, unique).map((label, index) => ({
    id: `c${index + 1}`,
    label,
    speak: label,
    emoji: undefined,
  }));
  return makeItem(ctx, {
    promptText: prompt,
    speak: [say("Challenge!"), say(spoken)],
    stimulus: emoji ? { renderer: "picture", props: { emoji, label: "" } } : { renderer: "listen", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.label === correct)!.id],
  });
}

function byFamily(ctx: GenCtx, skill: Skill): Item {
  const family = skill.family;
  if (family === "count-sequence" || family === "number-sense") return countStory(ctx);
  if (family === "object-counting" || family === "compare-quantities" || family === "numeral-skills") return countStory(ctx);
  if (family === "add-subtract-stories" || family === "add-subtract" || family === "number-facts" || family === "decompose-make-ten") return takeOrJoin(ctx);
  if (family === "teens-ten-and-ones" || family === "ten-frames") return teenStory(ctx);
  if (family === "measure-data" || family === "measurement" || skill.domain === "MD") return measureStory(ctx);
  if (family === "shapes" || skill.domain === "G" || family === "geometry") return shapeOdd(ctx);
  if (family === "logic-puzzles") return patternOdd(ctx);
  if (skill.subject === "Reading") return readingOdd(ctx);
  return countStory(ctx);
}

function countStory(ctx: GenCtx): Item {
  const start = ctx.rng.int(3, 7);
  const more = ctx.rng.int(1, 3);
  const left = start + more;
  return choiceItem(
    ctx,
    `${start} birds sit together. ${more} more birds come. How many birds are there now?`,
    `${start} birds sit together. ${more} more come. How many now?`,
    [String(left), String(left - 1), String(left + 1)],
    String(left),
    "🐦",
  );
}

function takeOrJoin(ctx: GenCtx): Item {
  const start = ctx.rng.int(5, 9);
  const away = ctx.rng.int(1, start - 1);
  const left = start - away;
  return choiceItem(
    ctx,
    `${start} birds sit on a branch. ${away} fly away. How many are left?`,
    `${start} birds sit on a branch. ${away} fly away. How many are left?`,
    [String(left), String(left + 1), String(Math.max(0, left - 1))],
    String(left),
    "🐦",
  );
}

function teenStory(ctx: GenCtx): Item {
  const ones = ctx.rng.int(1, 9);
  const teen = 10 + ones;
  return choiceItem(
    ctx,
    `There is one full ten and ${ones} more. What number is that?`,
    `One ten and ${ones} more. What number is that?`,
    [String(teen), String(ones), String(teen + 1)],
    String(teen),
  );
}

function measureStory(ctx: GenCtx): Item {
  const pairs = [
    { a: { emoji: "✏️", label: "pencil" }, b: { emoji: "🖊️", label: "crayon" } },
    { a: { emoji: "✏️", label: "pencil" }, b: { emoji: "🖊️", label: "marker" } },
  ];
  const pair = ctx.rng.pick(pairs);
  const pencilLonger = ctx.rng.next() > 0.5;
  const left = { ...pair.a, length: pencilLonger ? 92 : 48 };
  const right = { ...pair.b, length: pencilLonger ? 48 : 92 };
  const correct = pencilLonger ? `the ${pair.a.label}` : `the ${pair.b.label}`;
  const labels = [`the ${pair.a.label}`, `the ${pair.b.label}`, "they are the same"];
  const choices: Choice[] = shuffle(ctx.rng, labels).map((label, index) => ({ id: `c${index + 1}`, label, speak: label }));
  const prompt = `Look at the ${pair.a.label} and the ${pair.b.label}. Which one is longer?`;
  return makeItem(ctx, {
    promptText: prompt,
    speak: [say("Challenge!"), say(prompt)],
    stimulus: { renderer: "measure-pair", props: { left, right } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.label === correct)!.id],
  });
}

function shapeOdd(ctx: GenCtx): Item {
  return choiceItem(
    ctx,
    "Which one does not belong? Circle, square, and a bird.",
    "Which one does not belong? A circle, a square, and a bird.",
    ["circle", "square", "bird"],
    "bird",
    "🐦",
  );
}

function patternOdd(ctx: GenCtx): Item {
  return choiceItem(
    ctx,
    "The pattern is star, apple, star, apple. Which comes next?",
    "Star, apple, star, apple. Which comes next?",
    ["star", "apple", "cat"],
    "star",
    "⭐",
  );
}

function readingOdd(ctx: GenCtx): Item {
  const kind = ctx.rng.int(0, 2);
  if (kind === 0) {
    return choiceItem(
      ctx,
      "Which word does not rhyme with cat and hat?",
      "Which word does not rhyme with cat and hat?",
      ["cat", "hat", "sun"],
      "sun",
    );
  }
  if (kind === 1) {
    return choiceItem(
      ctx,
      "Why did the cat run? The story says a dog barked. Why did the cat run?",
      "The dog barked, and the cat ran. Why did the cat run?",
      ["The dog barked.", "The cat was a bird.", "It was a book."],
      "The dog barked.",
      "🐱",
    );
  }
  return choiceItem(
    ctx,
    "Which one is true? A dog is an animal.",
    "Which one is true?",
    ["A dog is an animal.", "A dog is a pencil.", "A dog is a cloud."],
    "A dog is an animal.",
  );
}
