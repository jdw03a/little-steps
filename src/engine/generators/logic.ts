import type { Choice, Item } from "../items";
import { shuffle } from "../rng";
import { makeItem, say, type GenCtx } from "./shared";

const ICONS = ["🍎", "⭐", "🐱", "🌸", "🔴", "🔵", "🟢", "🔺", "⬛", "🍪"];

function pickIcons(ctx: GenCtx, count: number): string[] {
  return shuffle(ctx.rng, ICONS).slice(0, count);
}

function pickIndex(ctx: GenCtx, count: number, band = 1): number {
  if (count <= 1) return 0;
  if (typeof ctx.slot === "number") {
    const stepped = band > 1 ? Math.floor(ctx.slot / band) : ctx.slot;
    return stepped % count;
  }
  return ctx.rng.int(0, count - 1);
}

function tile(cycle: string, a: string, b: string, c: string): string[] {
  return [...cycle].map((mark) => (mark === "A" ? a : mark === "B" ? b : c));
}

function repeatTiles(tiles: string[], count: number): string[] {
  return Array.from({ length: count }, (_, index) => tiles[index % tiles.length]!);
}

function pictureChoices(ctx: GenCtx, answer: string, inPattern: string[]): Choice[] {
  const outsiders = shuffle(ctx.rng, ICONS.filter((icon) => !inPattern.includes(icon)));
  const mates = shuffle(ctx.rng, inPattern.filter((icon) => icon !== answer));
  const picked = [answer];
  if (mates[0] && !picked.includes(mates[0])) picked.push(mates[0]);
  for (const icon of outsiders) {
    if (picked.length >= 4) break;
    if (!picked.includes(icon)) picked.push(icon);
  }
  for (const icon of mates) {
    if (picked.length >= 3) break;
    if (!picked.includes(icon)) picked.push(icon);
  }
  return shuffle(ctx.rng, picked.slice(0, 4)).map((emoji, index) => ({
    id: `c${index + 1}`,
    label: emoji,
    emoji,
    speak: "this picture",
  }));
}

function nextPattern(ctx: GenCtx, forms: string[], icons: string[]): { symbols: string[]; answer: string; form: string; phase: number } {
  const form = forms[pickIndex(ctx, forms.length)]!;
  const tiles = tile(form, icons[0]!, icons[1] ?? icons[0]!, icons[2] ?? icons[1] ?? icons[0]!);
  const phase = pickIndex(ctx, tiles.length, forms.length);
  const repeats = 1 + (typeof ctx.slot === "number" ? ctx.slot % 2 : ctx.rng.int(0, 1));
  const shownCount = tiles.length * repeats + phase;
  const symbols = repeatTiles(tiles, shownCount);
  const answer = tiles[phase]!;
  return { symbols, answer, form, phase };
}

function growingPattern(ctx: GenCtx, a: string, b: string): { symbols: string[]; answer: string; form: string; phase: number; used: string[] } {
  const forms = ["plus", "ab-grow", "alt-grow"];
  const form = forms[pickIndex(ctx, forms.length)]!;
  const steps =
    form === "plus"
      ? [1, 2, 3, 4, 5].map((count) => a.repeat(count))
      : form === "ab-grow"
        ? [a, b, a.repeat(2), b.repeat(2), a.repeat(3), b.repeat(3)]
        : [a, b.repeat(2), a.repeat(3), b.repeat(4)];
  const room = Math.max(1, steps.length - 3);
  const phase = pickIndex(ctx, room, forms.length);
  const ask = 2 + phase;
  return { symbols: steps.slice(0, ask), answer: steps[ask]!, form, phase, used: [a, b] };
}

function pattern(ctx: GenCtx): Item {
  const kind = pKind(ctx);
  const [a, b, c] = pickIcons(ctx, 3);
  let symbols: string[] = [];
  let answer = a!;
  let form = "AB";
  let phase = 0;
  let used = [a!, b!];
  if (kind === "growing") {
    const grown = growingPattern(ctx, a!, b!);
    symbols = grown.symbols;
    answer = grown.answer;
    form = grown.form;
    phase = grown.phase;
    used = grown.used;
  } else if (kind === "missing") {
    const forms = ["AB", "ABB", "ABC"];
    form = forms[pickIndex(ctx, forms.length)]!;
    const tiles = tile(form, a!, b!, c!);
    const full = repeatTiles(tiles, tiles.length * 2);
    const interiors = full.map((_, index) => index).filter((index) => index > 0 && index < full.length - 1);
    phase = interiors[pickIndex(ctx, interiors.length, forms.length)]!;
    answer = full[phase]!;
    symbols = full.map((symbol, index) => (index === phase ? "?" : symbol));
    used = Array.from(new Set(tiles));
  } else if (kind === "abb") {
    const built = nextPattern(ctx, ["ABB", "AAB", "AABB"], [a!, b!, c!]);
    symbols = built.symbols;
    answer = built.answer;
    form = built.form;
    phase = built.phase;
    used = Array.from(new Set(tile(form, a!, b!, c!)));
  } else if (kind === "abc") {
    const built = nextPattern(ctx, ["ABC", "ABAC", "ABBC"], [a!, b!, c!]);
    symbols = built.symbols;
    answer = built.answer;
    form = built.form;
    phase = built.phase;
    used = Array.from(new Set(tile(form, a!, b!, c!)));
  } else {
    const built = nextPattern(ctx, ["AB"], [a!, b!, c!]);
    symbols = built.symbols;
    answer = built.answer;
    form = built.form;
    phase = built.phase;
    used = [a!, b!];
  }
  const choices = pictureChoices(ctx, answer, used);
  const missing = symbols.includes("?");
  return makeItem(ctx, {
    promptText: missing ? "What is missing?" : "What comes next?",
    speak: [say(missing ? "What picture is missing?" : "What comes next in the pattern?")],
    stimulus: { renderer: "pattern", props: { symbols, form, phase } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.emoji === answer)!.id],
  });
}

function oddOne(ctx: GenCtx): Item {
  const same = ctx.rng.pick(ICONS);
  const other = ICONS.find((icon) => icon !== same)!;
  const choices: Choice[] = shuffle(ctx.rng, [
    { id: "a", label: same, emoji: same, speak: "this picture" },
    { id: "b", label: same, emoji: same, speak: "this picture" },
    { id: "c", label: other, emoji: other, speak: "this picture" },
  ]);
  return makeItem(ctx, {
    promptText: "Which one does not belong?",
    speak: [say("Which one does not belong?")],
    stimulus: { renderer: "listen", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.emoji === other)!.id],
  });
}

function sameDifferent(ctx: GenCtx): Item {
  const icon = ctx.rng.pick(ICONS);
  const same = ctx.rng.int(0, 1) === 1;
  const other = same ? icon : ICONS.find((item) => item !== icon)!;
  const choices: Choice[] = [
    { id: "same", label: "same", speak: "same" },
    { id: "different", label: "different", speak: "different" },
  ];
  return makeItem(ctx, {
    promptText: "Are these the same or different?",
    speak: [say("Are these the same or different?")],
    stimulus: { renderer: "pattern", props: { symbols: [icon, other] } },
    answerType: "tap-choice",
    choices,
    correctIds: [same ? "same" : "different"],
  });
}

function shapeFit(ctx: GenCtx): Item {
  const shapes = [
    { name: "circle", label: "circle" },
    { name: "square", label: "square" },
    { name: "triangle", label: "triangle" },
  ];
  const hole = ctx.rng.pick(shapes);
  const choices: Choice[] = shuffle(ctx.rng, shapes).map((shape, index) => ({
    id: `c${index + 1}`,
    label: shape.label,
    shape: { name: shape.name },
    speak: shape.label,
  }));
  return makeItem(ctx, {
    promptText: "Which shape fits this hole?",
    speak: [say("Which shape fits this hole?")],
    stimulus: { renderer: "shape-one", props: { name: hole.name, color: "#f4e1c4" } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.shape?.name === hole.name)!.id],
  });
}

function turnMatch(ctx: GenCtx): Item {
  const same = ctx.rng.int(0, 1) === 1;
  const choices: Choice[] = [
    { id: "same", label: "same shape", speak: "same shape" },
    { id: "different", label: "different shape", speak: "different shape" },
  ];
  return makeItem(ctx, {
    promptText: same ? "This triangle is turned. Is it still a triangle?" : "Is a circle the same shape as a square?",
    speak: [say(same ? "A triangle can be turned. Is it still a triangle?" : "Is a circle the same shape as a square?")],
    stimulus: { renderer: "pattern", props: { symbols: same ? ["▲", "▶"] : ["●", "■"] } },
    answerType: "tap-choice",
    choices,
    correctIds: [same ? "same" : "different"],
  });
}

function shadowMatch(ctx: GenCtx): Item {
  const shapes = ["circle", "square", "triangle"];
  const answer = ctx.rng.pick(shapes);
  const choices: Choice[] = shuffle(ctx.rng, shapes).map((name, index) => ({
    id: `c${index + 1}`,
    label: name,
    shape: { name },
    speak: name,
  }));
  return makeItem(ctx, {
    promptText: "Which shape matches the shadow?",
    speak: [say("Which shape matches the shadow?")],
    stimulus: { renderer: "shape-one", props: { name: answer, color: "#243044" } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.shape?.name === answer)!.id],
  });
}

function gridPuzzle(ctx: GenCtx): Item {
  const size = pKind(ctx) === "3" ? 3 : 2;
  const fill = ctx.rng.pick(["🍎", "⭐"]);
  const symbols = Array.from({ length: size * size }, (_, index) => (index === size * size - 1 ? "?" : fill));
  const choices: Choice[] = shuffle(ctx.rng, [
    { id: "yes", label: fill, emoji: fill, speak: "this picture" },
    { id: "no", label: fill === "🍎" ? "⭐" : "🍎", emoji: fill === "🍎" ? "⭐" : "🍎", speak: "the other picture" },
    { id: "cat", label: "🐱", emoji: "🐱", speak: "a cat" },
  ]);
  return makeItem(ctx, {
    promptText: "Which piece completes the grid?",
    speak: [say("Which piece completes the grid?")],
    stimulus: { renderer: "pattern", props: { symbols } },
    answerType: "tap-choice",
    choices,
    correctIds: ["yes"],
  });
}

function arrowPath(ctx: GenCtx): Item {
  const steps = ctx.rng.int(0, 1) === 1 ? ["→", "→"] : ["→", "↓"];
  const end = steps[1] === "↓" ? "the bottom" : "the right";
  const choices: Choice[] = shuffle(ctx.rng, [
    { id: "right", label: "the right side", speak: "the right side" },
    { id: "bottom", label: "the bottom", speak: "the bottom" },
    { id: "start", label: "the start", speak: "the start" },
  ]);
  const correct = end === "the bottom" ? "bottom" : "right";
  return makeItem(ctx, {
    promptText: "Follow the arrows. Where do you finish?",
    speak: [say("Start on the left. Follow the arrows. Where do you finish?")],
    stimulus: { renderer: "pattern", props: { symbols: ["start", ...steps] } },
    answerType: "tap-choice",
    choices,
    correctIds: [correct],
  });
}

function ifThen(ctx: GenCtx): Item {
  const scenes = [
    { prompt: "If it is round, it is a ball. This is round. What is it?", speak: "If it is round, it is a ball. This is round. What is it?", shape: "circle", color: "#3b82f6", answer: "ball", choices: [["ball", "a ball"], ["box", "a box"], ["book", "a book"]] },
    { prompt: "If it has three sides, it is a triangle. This has three sides. What is it?", speak: "If it has three sides, it is a triangle. This has three sides. What is it?", shape: "triangle", color: "#e25b12", answer: "triangle", choices: [["triangle", "a triangle"], ["circle", "a circle"], ["square", "a square"]] },
    { prompt: "If it is a star, it shines. This is a star. What does it do?", speak: "If it is a star, it shines. This is a star. What does it do?", shape: "star", color: "#f4b000", answer: "shines", choices: [["shines", "it shines"], ["sleeps", "it sleeps"], ["hides", "it hides"]] },
  ];
  const scene = ctx.rng.pick(scenes);
  return makeItem(ctx, {
    promptText: scene.prompt,
    speak: [say(scene.speak)],
    stimulus: scene.shape === "star" ? { renderer: "picture", props: { emoji: "⭐", label: "star", hideWord: true } } : { renderer: "shape-one", props: { name: scene.shape, color: scene.color } },
    answerType: "tap-choice",
    choices: shuffle(ctx.rng, scene.choices.map(([id, label]) => ({ id, label, speak: label }))),
    correctIds: [scene.answer],
  });
}

function orderEvents(ctx: GenCtx): Item {
  const stories = [
    { say: "You wake up, then you eat, then you play.", steps: [["wake", "wake up"], ["eat", "eat"], ["play", "play"]] },
    { say: "You put on socks, then shoes, then go outside.", steps: [["socks", "put on socks"], ["shoes", "put on shoes"], ["out", "go outside"]] },
    { say: "You plant a seed, then water it, then see a flower.", steps: [["plant", "plant a seed"], ["water", "water it"], ["flower", "see a flower"]] },
  ];
  const story = ctx.rng.pick(stories);
  const askLast = ctx.rng.next() > 0.5;
  const answer = askLast ? story.steps[2]![0] : story.steps[0]![0];
  return makeItem(ctx, {
    promptText: askLast ? "What happens last?" : "What happens first?",
    speak: [say(`${story.say} ${askLast ? "What happens last?" : "What happens first?"}`)],
    stimulus: { renderer: "listen", props: {} },
    answerType: "tap-choice",
    choices: shuffle(ctx.rng, story.steps.map(([id, label]) => ({ id, label, speak: label }))),
    correctIds: [answer],
  });
}

function heightOrder(ctx: GenCtx): Item {
  const askTree = ctx.rng.next() > 0.5;
  const choices: Choice[] = shuffle(ctx.rng, [
    { id: "taller", label: "taller", speak: "taller" },
    { id: "shorter", label: "shorter", speak: "shorter" },
  ]);
  return makeItem(ctx, {
    promptText: askTree ? "The tree is ____." : "The flower is ____.",
    promptVisibility: "stem",
    speak: [say(askTree ? "Look at the flower and the tree. The tree is blank. Taller or shorter?" : "Look at the flower and the tree. The flower is blank. Taller or shorter?")],
    stimulus: { renderer: "compare", props: { left: "🌸", right: "🌳" } },
    answerType: "tap-choice",
    choices,
    correctIds: [askTree ? "taller" : "shorter"],
  });
}

function sortRule(ctx: GenCtx): Item {
  const scenes = [
    { symbols: ["⭐", "⭐", "⭐"], rule: "they are stars", decoys: ["they are animals", "they are numbers"] },
    { symbols: ["🐱", "🐱", "🐱"], rule: "they are cats", decoys: ["they are stars", "they are numbers"] },
    { symbols: ["🔴", "🔴", "🔴"], rule: "they are red", decoys: ["they are blue", "they are animals"] },
    { symbols: ["🍎", "🍎", "🍎"], rule: "they are apples", decoys: ["they are stars", "they are numbers"] },
    { symbols: ["🔺", "🔺", "🔺"], rule: "they are triangles", decoys: ["they are circles", "they are animals"] },
    { symbols: ["🍪", "🍪", "🍪"], rule: "they are cookies", decoys: ["they are animals", "they are letters"] },
  ];
  const scene = scenes[pickIndex(ctx, scenes.length)]!;
  const choices = shuffle(ctx.rng, [
    { id: "rule", label: scene.rule, speak: scene.rule },
    ...scene.decoys.map((label, index) => ({ id: `d${index + 1}`, label, speak: label })),
  ]);
  return makeItem(ctx, {
    promptText: "Which rule fits these?",
    speak: [say("Which rule fits these?")],
    stimulus: { renderer: "pattern", props: { symbols: scene.symbols, form: scene.rule, phase: pickIndex(ctx, scenes.length) } },
    answerType: "tap-choice",
    choices,
    correctIds: ["rule"],
  });
}

function pKind(ctx: GenCtx): string {
  const value = ctx.template.skill_params?.[ctx.skill.id]?.kind;
  return value === undefined ? "ab" : String(value);
}

export const logicGenerators = {
  pattern,
  "odd-one": oddOne,
  "same-different": sameDifferent,
  "shape-fit": shapeFit,
  "turn-match": turnMatch,
  "shadow-match": shadowMatch,
  "grid-puzzle": gridPuzzle,
  "arrow-path": arrowPath,
  "if-then": ifThen,
  "order-events": orderEvents,
  "height-order": heightOrder,
  "sort-rule": sortRule,
};
