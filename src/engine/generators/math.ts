import type { Choice, Item } from "../items";
import { shuffle, shuffleOutOfOrder } from "../rng";
import { numberWord } from "../words";
import {
  choiceCount,
  correctNumeral,
  guidesForGlyphs,
  layoutPositions,
  makeItem,
  numberLine,
  numeralChoices,
  pNum,
  pStr,
  say,
  sayNumber,
  SHAPE_COLORS,
  type GenCtx,
} from "./shared";
import { binCeiling } from "../counters";

const NAMES = ["Mia", "Sam", "Leo", "Ana", "Noah"];

function textHasNumber(text: string, answer: number): boolean {
  return ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `.includes(` ${answer} `);
}

function countable(ctx: GenCtx) {
  return ctx.rng.pick(ctx.content.banks.countables);
}

function layouts(tier: number): string[] {
  if (tier <= 1) return ["line"];
  if (tier === 2) return ["line", "array", "circle"];
  return ["line", "array", "circle", "scatter"];
}

function skipPhrase(step: number): string {
  if (step === 2) return "counting by twos";
  if (step === 5) return "counting by fives";
  if (step === 10) return "counting by tens";
  return "";
}

export function nextNumber(ctx: GenCtx): Item {
  const step = pNum(ctx, "step", 1);
  const seq = numberLine(pNum(ctx, "min", 1), pNum(ctx, "max", 10), step);
  const from = pStr(ctx, "from", "sequence");
  const end = ctx.rng.int(Math.min(1, seq.length - 2), seq.length - 2);
  const answer = seq[end + 1]!;
  const spoken = seq.slice(Math.max(0, end - 1), end + 1);
  const heard = spoken.map((n) => numberWord(n)).join(", ");
  const skip = skipPhrase(step);
  const prompt = skip
    ? `We are ${skip}. ${heard}. What comes next?`
    : from === "count-on"
      ? `Start at ${numberWord(spoken[spoken.length - 1]!)}. What comes next?`
      : `Listen: ${heard}. What comes next?`;
  const min = Math.min(...seq, answer - 2);
  const max = Math.max(...seq, answer + 2);
  const choices = numeralChoices(ctx.rng, answer, choiceCount(ctx), min, max);
  return makeItem(ctx, {
    promptText: prompt,
    speak: [say(prompt, "aud.phrase.what_next"), ...spoken.map(sayNumber)],
    stimulus: { renderer: "number-strip", props: { numbers: spoken, blank: false } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, answer)],
    futureTarget: numberWord(answer),
  });
}

export function missingNumber(ctx: GenCtx): Item {
  const seq = numberLine(pNum(ctx, "min", 1), pNum(ctx, "max", 10), pNum(ctx, "step", 1));
  const length = Math.min(seq.length, ctx.tier <= 1 ? 4 : 5);
  const start = ctx.rng.int(0, Math.max(0, seq.length - length));
  const window = seq.slice(start, start + length);
  const gapAt = ctx.rng.int(1, window.length - 1);
  const answer = window[gapAt]!;
  const shown = window.map((n, index) => (index === gapAt ? null : n));
  const choices = numeralChoices(ctx.rng, answer, choiceCount(ctx), window[0]! - pNum(ctx, "step", 1), window[window.length - 1]! + pNum(ctx, "step", 1));
  return makeItem(ctx, {
    promptText: "Which number is missing?",
    speak: [say("Which number is missing?")],
    stimulus: { renderer: "number-strip", props: { numbers: shown, blank: true } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, answer)],
    futureTarget: numberWord(answer),
  });
}

function wantsNumberGaps(ctx: GenCtx): boolean {
  if (ctx.easier || ctx.tier <= 1) return false;
  if (typeof ctx.slot === "number") return ctx.slot >= 2;
  return true;
}

function arithmetic(values: number[]): boolean {
  if (values.length < 3) return true;
  const jump = values[1]! - values[0]!;
  return values.every((value, index) => index === 0 || value - values[index - 1]! === jump);
}

function numberRun(ctx: GenCtx, min: number, max: number, step: number, length: number, gaps: boolean): number[] {
  const seq = numberLine(min, max, step);
  const count = Math.max(2, Math.min(length, seq.length));
  if (!gaps || seq.length <= count) {
    const start = ctx.rng.int(0, Math.max(0, seq.length - count));
    return seq.slice(start, start + count);
  }
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const indexes = shuffle(ctx.rng, seq.map((_, index) => index)).slice(0, count).sort((a, b) => a - b);
    const values = indexes.map((index) => seq[index]!);
    if (!arithmetic(values)) return values;
  }
  const jumps = [2, 1, 3, 2];
  let cursor = ctx.rng.int(0, Math.max(0, seq.length - count));
  const forced: number[] = [];
  let jumpAt = 0;
  while (forced.length < count && cursor < seq.length) {
    forced.push(seq[cursor]!);
    cursor += jumps[jumpAt % jumps.length]!;
    jumpAt += 1;
  }
  for (const value of seq) {
    if (forced.length >= count) break;
    if (!forced.includes(value)) forced.push(value);
  }
  forced.sort((a, b) => a - b);
  if (arithmetic(forced)) {
    const spare = seq.find((value) => !forced.includes(value));
    if (spare != null) forced[1] = spare;
    forced.sort((a, b) => a - b);
  }
  return forced;
}

export function orderNumbers(ctx: GenCtx): Item {
  const min = pNum(ctx, "min", 1);
  const max = pNum(ctx, "max", 10);
  const step = pNum(ctx, "step", 1);
  const gaps = wantsNumberGaps(ctx);
  const room = numberLine(min, max, step).length;
  const length = Math.min(gaps || ctx.tier > 1 ? 5 : 4, room);
  const window = numberRun(ctx, min, max, step, length, gaps);
  let mixed = shuffle(ctx.rng, window);
  for (let guard = 0; guard < 8 && mixed.every((numeral, index) => numeral === window[index]); guard += 1) mixed = shuffle(ctx.rng, window);
  if (mixed.every((numeral, index) => numeral === [...window].sort((a, b) => a - b)[index])) {
    const swapped = mixed.slice();
    const first = swapped[0]!;
    swapped[0] = swapped[1]!;
    swapped[1] = first;
    mixed = swapped;
  }
  const choices = mixed.map((numeral, index) => ({
    id: `c${index + 1}`,
    label: String(numeral),
    numeral,
    speak: numberWord(numeral),
  }));
  const sequence = choices.slice().sort((a, b) => a.numeral! - b.numeral!).map((choice) => choice.id);
  if (choices.map((choice) => choice.id).join() === sequence.join() && choices.length > 1) {
    const first = choices[0]!;
    choices[0] = choices[1]!;
    choices[1] = first;
  }
  return makeItem(ctx, {
    promptText: "Put the numbers in counting order.",
    speak: [say("Put the numbers in counting order.")],
    stimulus: { renderer: "none", props: {} },
    answerType: "drag-order",
    choices,
    sequence,
  });
}

export function countAlong(ctx: GenCtx): Item {
  const seq = numberLine(pNum(ctx, "min", 1), pNum(ctx, "max", 10), pNum(ctx, "step", 1));
  const length = Math.min(seq.length, ctx.tier <= 1 ? 4 : 5);
  const start = ctx.rng.int(0, Math.max(0, seq.length - length));
  const window = seq.slice(start, start + length);
  const ordered = window.map((numeral) => ({ id: `n${numeral}`, label: String(numeral), numeral }));
  return makeItem(ctx, {
    promptText: "Tap each number as we count.",
    speak: [say("Tap each number as we count."), ...window.map(sayNumber)],
    stimulus: { renderer: "listen", props: {} },
    answerType: "tap-each",
    targets: shuffleOutOfOrder(ctx.rng, ordered, (target) => target.id),
    sequence: ordered.map((target) => target.id),
    orderMatters: true,
  });
}

/** Pool is larger than the target so the child has to count, not tap every button. */
export function tapPoolSize(target: number): number {
  if (target >= 10) return 12;
  return 10;
}

export function tapObjects(ctx: GenCtx): Item {
  const icon = countable(ctx);
  const count = ctx.rng.int(pNum(ctx, "min", 1), pNum(ctx, "max", 5));
  const pool = tapPoolSize(count);
  const noun = count === 1 ? icon.singular : icon.plural;
  const prompt = `Show me ${numberWord(count)} ${noun}.`;
  return makeItem(ctx, {
    promptText: prompt,
    promptVisibility: "print",
    speak: [say(prompt), sayNumber(count)],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-each",
    targets: Array.from({ length: pool }, (_, index) => ({ id: `o${index}`, emoji: icon.emoji })),
    requiredCount: count,
    orderMatters: false,
    reveal: { emoji: icon.emoji, label: `${numberWord(count)} ${noun}` },
  });
}

export function howMany(ctx: GenCtx): Item {
  const icon = countable(ctx);
  const count = ctx.rng.int(pNum(ctx, "min", 1), pNum(ctx, "max", 10));
  const layout = ctx.rng.pick(layouts(ctx.tier));
  const choices = numeralChoices(ctx.rng, count, choiceCount(ctx), 0, Math.max(10, pNum(ctx, "max", 10) + 1));
  return makeItem(ctx, {
    promptText: `How many ${icon.plural}?`,
    speak: [say(`How many ${icon.plural}?`, "aud.phrase.how_many")],
    stimulus: {
      renderer: "object-group",
      props: { count, emoji: icon.emoji, layout, positions: layoutPositions(count, layout, ctx.rng) },
    },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, count)],
    reveal: { emoji: icon.emoji, label: icon.plural },
    futureTarget: numberWord(count),
  });
}

export function sameOrDifferent(ctx: GenCtx): Item {
  const icon = countable(ctx);
  const count = ctx.rng.int(pNum(ctx, "min", 2), pNum(ctx, "max", 6));
  const same = ctx.rng.next() > 0.45;
  const other = same ? count : count + (ctx.rng.next() > 0.5 ? 1 : -1) || count + 1;
  const choices: Choice[] = [
    { id: "same", label: "Same number", speak: "same number" },
    { id: "different", label: "Not the same", speak: "not the same" },
  ];
  return makeItem(ctx, {
    promptText: "Are these the same number?",
    speak: [say("Are these the same number?")],
    stimulus: {
      renderer: "two-groups",
      props: {
        left: { count, emoji: icon.emoji, layout: "line" },
        right: { count: Math.max(1, other), emoji: icon.emoji, layout: "circle" },
      },
    },
    answerType: "tap-choice",
    choices,
    correctIds: [same ? "same" : "different"],
  });
}

export function oneMore(ctx: GenCtx): Item {
  const icon = countable(ctx);
  const left = ctx.rng.int(pNum(ctx, "min", 1), pNum(ctx, "max", 8));
  const moreOnLeft = ctx.rng.next() > 0.5;
  const a = moreOnLeft ? left + 1 : left;
  const b = moreOnLeft ? left : left + 1;
  const choices: Choice[] = [
    { id: "left", label: `the ${icon.plural} on the left`, group: { count: a, emoji: icon.emoji }, speak: "the left group" },
    { id: "right", label: `the ${icon.plural} on the right`, group: { count: b, emoji: icon.emoji }, speak: "the right group" },
  ];
  return makeItem(ctx, {
    promptText: "Tap the group with one more.",
    speak: [say("Tap the group with one more.")],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [a > b ? "left" : "right"],
    futureTarget: numberWord(Math.max(a, b)),
  });
}

export function countOut(ctx: GenCtx): Item {
  const icon = countable(ctx);
  const count = ctx.rng.int(pNum(ctx, "min", 1), pNum(ctx, "max", 8));
  return makeItem(ctx, {
    promptText: `Put ${numberWord(count)} ${count === 1 ? icon.singular : icon.plural} on the plate.`,
    speak: [say(`Put ${numberWord(count)} ${count === 1 ? icon.singular : icon.plural} on the plate.`), sayNumber(count)],
    stimulus: { renderer: "plate", props: { emoji: icon.emoji } },
    answerType: "drag-count",
    containers: [{ id: "plate", label: "Plate" }],
    poolEmoji: icon.emoji,
    poolSize: binCeiling(count),
    expectedCounts: { plate: count },
    countRule: { mode: "exact", total: count },
    reveal: { emoji: icon.emoji, label: icon.plural },
  });
}

export function subitize(ctx: GenCtx): Item {
  const count = ctx.rng.int(pNum(ctx, "min", 1), pNum(ctx, "max", 5));
  const choices = numeralChoices(ctx.rng, count, choiceCount(ctx), 1, 5);
  return makeItem(ctx, {
    promptText: "How many dots did you see?",
    speak: [say("How many dots did you see?")],
    stimulus: { renderer: "dots", props: { count, flash: true } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, count)],
    futureTarget: numberWord(count),
  });
}

export function findNumeral(ctx: GenCtx): Item {
  const n = ctx.rng.int(pNum(ctx, "min", 0), pNum(ctx, "max", 10));
  const choices = numeralChoices(ctx.rng, n, choiceCount(ctx), pNum(ctx, "min", 0), pNum(ctx, "max", 10));
  return makeItem(ctx, {
    promptText: `Find ${numberWord(n)}.`,
    speak: [say(`Find ${numberWord(n)}.`), sayNumber(n)],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, n)],
    reveal: { label: String(n) },
    futureTarget: numberWord(n),
  });
}

export function numeralToGroup(ctx: GenCtx): Item {
  const n = ctx.rng.int(Math.max(1, pNum(ctx, "min", 1)), pNum(ctx, "max", 10));
  const icon = countable(ctx);
  const want = choiceCount(ctx, 3);
  const counts = [n];
  while (counts.length < want) {
    const other = ctx.rng.int(Math.max(1, n - 3), n + 3);
    if (other > 0 && !counts.includes(other)) counts.push(other);
  }
  const choices: Choice[] = shuffle(ctx.rng, counts).map((count, index) => ({
    id: `c${index + 1}`,
    label: `${numberWord(count)} ${icon.plural}`,
    group: { count, emoji: icon.emoji },
    speak: numberWord(count),
  }));
  return makeItem(ctx, {
    promptText: `Tap the group that shows ${numberWord(n)}.`,
    speak: [say(`Tap the group that shows ${numberWord(n)}.`), sayNumber(n)],
    stimulus: { renderer: "numeral", props: { value: n } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.group?.count === n)!.id],
  });
}

export function compareNumerals(ctx: GenCtx): Item {
  const min = pNum(ctx, "min", 0);
  const max = pNum(ctx, "max", 10);
  const bigger = ctx.rng.next() > 0.5;
  const count = choiceCount(ctx);
  const values: number[] = [];
  while (values.length < count) {
    const n = ctx.rng.int(min, max);
    if (!values.includes(n)) values.push(n);
  }
  if (new Set(values).size < 2) values[1] = values[0] === max ? max - 1 : values[0]! + 1;
  const choices: Choice[] = values.map((numeral, index) => ({
    id: `c${index + 1}`,
    label: String(numeral),
    numeral,
    speak: numberWord(numeral),
  }));
  const ranked = choices.slice().sort((a, b) => a.numeral! - b.numeral!);
  const answer = bigger ? ranked[ranked.length - 1]! : ranked[0]!;
  return makeItem(ctx, {
    promptText: bigger ? "Tap the bigger number." : "Tap the smaller number.",
    speak: [say(bigger ? "Tap the bigger number." : "Tap the smaller number.")],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [answer.id],
  });
}

export function zeroWhich(ctx: GenCtx): Item {
  const icon = countable(ctx);
  const nonzero = [1, 2, 3, 4, 5];
  const first = ctx.rng.pick(nonzero);
  const second = ctx.rng.pick(nonzero.filter((count) => count !== first));
  const unique = shuffle(ctx.rng, [0, first, second]);
  const choices: Choice[] = unique.slice(0, 3).map((count, index) => ({
    id: `c${index + 1}`,
    label: count === 0 ? "empty" : `${count} ${icon.plural}`,
    group: { count, emoji: icon.emoji },
    speak: count === 0 ? "empty" : numberWord(count),
  }));
  return makeItem(ctx, {
    promptText: "Tap the basket with zero. Zero means none.",
    speak: [say("Tap the basket with zero. Zero means none.")],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.group?.count === 0)!.id],
  });
}

export function traceNumeral(ctx: GenCtx): Item {
  const n = ctx.rng.int(pNum(ctx, "min", 0), pNum(ctx, "max", 9));
  const glyphs = String(n).split("");
  return makeItem(ctx, {
    promptText: `Trace ${numberWord(n)}.`,
    speak: [say(`Trace ${numberWord(n)}.`, "aud.phrase.trace"), sayNumber(n)],
    stimulus: { renderer: "trace", props: { glyphs } },
    answerType: "trace",
    trace: { glyphs, guides: guidesForGlyphs(ctx.content, glyphs), guide: ctx.tier <= 1 ? "full" : "dots" },
  });
}

export function whichMore(ctx: GenCtx): Item {
  const aIcon = countable(ctx);
  let bIcon = countable(ctx);
  if (bIcon.id === aIcon.id) bIcon = ctx.content.banks.countables.find((item) => item.id !== aIcon.id) ?? bIcon;
  const a = ctx.rng.int(pNum(ctx, "min", 1), pNum(ctx, "max", 8));
  let b = ctx.rng.int(pNum(ctx, "min", 1), pNum(ctx, "max", 8));
  if (a === b) b = Math.min(pNum(ctx, "max", 9), a + 1);
  const fewer = ctx.rng.next() > 0.5;
  const choices: Choice[] = [
    { id: "a", label: aIcon.plural, group: { count: a, emoji: aIcon.emoji }, speak: aIcon.plural },
    { id: "b", label: bIcon.plural, group: { count: b, emoji: bIcon.emoji }, speak: bIcon.plural },
  ];
  const moreId = a > b ? "a" : "b";
  const lessId = a > b ? "b" : "a";
  return makeItem(ctx, {
    promptText: fewer ? "Which group has fewer?" : "Which group has more?",
    speak: [say(fewer ? "Which group has fewer?" : "Which group has more?")],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [fewer ? lessId : moreId],
  });
}

export function matchGroups(ctx: GenCtx): Item {
  const icons = shuffle(ctx.rng, ctx.content.banks.countables);
  const leftIcon = icons[0]!;
  const rightIcon = icons[1] ?? leftIcon;
  const decoyIcon = icons[2] ?? leftIcon;
  const count = ctx.rng.int(3, 4);
  const decoys = ctx.rng.int(2, 3);
  const leftChoices = Array.from({ length: count }, (_, index) => ({
    id: `l${index}`,
    label: leftIcon.singular,
    emoji: leftIcon.emoji,
    speak: leftIcon.singular,
  }));
  const partners = Array.from({ length: count }, (_, index) => ({
    id: `r${index}`,
    label: rightIcon.singular,
    emoji: rightIcon.emoji,
    speak: rightIcon.singular,
  }));
  const extras = Array.from({ length: decoys }, (_, index) => ({
    id: `d${index}`,
    label: decoyIcon.singular,
    emoji: decoyIcon.emoji,
    speak: decoyIcon.singular,
  }));
  return makeItem(ctx, {
    promptText: `Match each ${leftIcon.singular} to a ${rightIcon.singular}.`,
    speak: [say(`Match each ${leftIcon.singular} to a ${rightIcon.singular}.`)],
    stimulus: { renderer: "none", props: {} },
    answerType: "match-pairs",
    leftChoices,
    rightChoices: shuffle(ctx.rng, [...partners, ...extras]),
    pairRule: { mode: "any-matching", leftIds: leftChoices.map((choice) => choice.id), rightIds: partners.map((choice) => choice.id) },
  });
}

function sumPair(ctx: GenCtx, maxSum: number): [number, number] {
  for (let guard = 0; guard < 30; guard++) {
    const a = ctx.rng.int(1, Math.max(1, maxSum - 1));
    const b = ctx.rng.int(1, Math.max(1, maxSum - 1));
    if (a + b <= maxSum) return [a, b];
  }
  return [1, 1];
}

export function join(ctx: GenCtx): Item {
  const [a, b] = sumPair(ctx, pNum(ctx, "max_sum", 5));
  const sum = a + b;
  const name = ctx.rng.pick(NAMES);
  const icon = countable(ctx);
  const choices = numeralChoices(ctx.rng, sum, choiceCount(ctx), 0, pNum(ctx, "max_sum", 5) + 2);
  const prompt = `${name} has ${numberWord(a)} ${a === 1 ? icon.singular : icon.plural}. ${name} gets ${numberWord(b)} more. How many now?`;
  return makeItem(ctx, {
    promptText: prompt,
    speak: [say(prompt), sayNumber(a), sayNumber(b)],
    stimulus: {
      renderer: "join",
      props: { a, b, emoji: icon.emoji, name },
    },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, sum)],
    reveal: { emoji: icon.emoji, label: icon.plural },
    futureTarget: numberWord(sum),
  });
}

export function takeAway(ctx: GenCtx): Item {
  const start = ctx.rng.int(2, pNum(ctx, "max_start", 5));
  const taken = ctx.rng.int(1, start - 1);
  const left = start - taken;
  const name = ctx.rng.pick(NAMES);
  const icon = countable(ctx);
  const distractors = [start, taken, left + 1, Math.max(0, left - 1)].filter((n) => n !== left);
  const values = [left, ...distractors];
  const choices = numeralChoices(ctx.rng, left, choiceCount(ctx), 0, start);
  void values;
  const noun = start === 1 ? icon.singular : icon.plural;
  const prompt = `${name} has ${numberWord(start)} ${noun}. ${numberWord(taken)} ${taken === 1 ? "goes" : "go"} away. How many are left?`;
  return makeItem(ctx, {
    promptText: prompt,
    speak: [say(prompt)],
    stimulus: {
      renderer: "object-group",
      props: { count: start, crossed: taken, emoji: icon.emoji, layout: "line", positions: layoutPositions(start, "line", ctx.rng) },
    },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, left)],
    futureTarget: numberWord(left),
  });
}

export function equation(ctx: GenCtx): Item {
  const [a, b] = sumPair(ctx, pNum(ctx, "max_sum", 5));
  const sum = a + b;
  const icon = countable(ctx);
  const correct = `${a} + ${b} = ${sum}`;
  const options = [correct, `${a} + ${b} = ${a}`, `${a} - ${b} = ${sum}`, `${b} + ${b} = ${sum}`];
  const unique = Array.from(new Set(options));
  const chosen = shuffle(ctx.rng, unique).slice(0, choiceCount(ctx));
  if (!chosen.includes(correct)) chosen[0] = correct;
  const choices: Choice[] = shuffle(ctx.rng, chosen).map((label, index) => ({ id: `c${index + 1}`, label, speak: label }));
  return makeItem(ctx, {
    promptText: "Which equation matches the picture?",
    speak: [say("Which equation matches the picture?")],
    stimulus: { renderer: "join", props: { a, b, emoji: icon.emoji } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.label === correct)!.id],
  });
}

export function fact(ctx: GenCtx): Item {
  const op = pStr(ctx, "op", "add");
  let a: number;
  let b: number;
  let answer: number;
  let text: string;
  if (op === "sub") {
    a = ctx.rng.int(1, pNum(ctx, "max_start", 5));
    b = ctx.rng.int(0, a);
    answer = a - b;
    text = `${a} − ${b}`;
  } else {
    [a, b] = sumPair(ctx, pNum(ctx, "max_sum", 5));
    answer = a + b;
    text = `${a} + ${b}`;
  }
  const choices = numeralChoices(ctx.rng, answer, choiceCount(ctx), 0, 6);
  const spoken = op === "sub" ? `What is ${numberWord(a)} minus ${numberWord(b)}?` : `What is ${numberWord(a)} plus ${numberWord(b)}?`;
  return makeItem(ctx, {
    promptText: spoken,
    speak: [say(spoken)],
    stimulus: textHasNumber(text, answer) ? { renderer: "listen", props: {} } : { renderer: "equation", props: { text } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, answer)],
    futureTarget: numberWord(answer),
  });
}

export function split(ctx: GenCtx): Item {
  const fixed = pNum(ctx, "total", 0);
  const total = fixed > 0 ? fixed : ctx.rng.int(pNum(ctx, "min", 6), pNum(ctx, "max", 10));
  return makeItem(ctx, {
    promptText: `Make ${numberWord(total)} with two parts.`,
    speak: [say(`Make ${numberWord(total)} with two parts.`)],
    stimulus: { renderer: "numeral", props: { value: total } },
    answerType: "drag-count",
    containers: [
      { id: "a", label: "Part A" },
      { id: "b", label: "Part B" },
    ],
    poolEmoji: "dot",
    poolSize: binCeiling(total),
    countRule: { mode: "any-split", total },
  });
}

export function missingPart(ctx: GenCtx): Item {
  const total = ctx.rng.int(2, pNum(ctx, "max_total", 5));
  const known = ctx.rng.int(0, total);
  const missing = total - known;
  const choices = numeralChoices(ctx.rng, missing, choiceCount(ctx), 0, total);
  const spoken = `${numberWord(known)} and what makes ${numberWord(total)}?`;
  const equation = `${known} + ? = ${total}`;
  return makeItem(ctx, {
    promptText: spoken,
    speak: [say(spoken)],
    stimulus: textHasNumber(equation, missing)
      ? { renderer: "object-group", props: { count: known, emoji: "🍎", layout: "line" } }
      : { renderer: "equation", props: { text: equation } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, missing)],
    futureTarget: numberWord(missing),
  });
}

export function tenPartner(ctx: GenCtx): Item {
  const filled = ctx.rng.int(1, 9);
  const need = 10 - filled;
  const choices = numeralChoices(ctx.rng, need, choiceCount(ctx), 0, 10);
  return makeItem(ctx, {
    promptText: "How many more to make 10?",
    speak: [say("How many more to make ten?")],
    stimulus: { renderer: "ten-frame", props: { filled, ghost: true } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, need)],
    futureTarget: numberWord(need),
  });
}

export function buildTen(ctx: GenCtx): Item {
  return makeItem(ctx, {
    promptText: "Fill the ten frame. Put in 10 counters.",
    speak: [say("Fill the ten frame with ten counters."), sayNumber(10)],
    stimulus: { renderer: "ten-frame", props: { filled: 0 } },
    answerType: "drag-count",
    containers: [{ id: "frame", label: "Ten frame" }],
    poolEmoji: "dot",
    poolSize: binCeiling(10),
    expectedCounts: { frame: 10 },
    countRule: { mode: "exact", total: 10 },
  });
}

export function teenBuild(ctx: GenCtx): Item {
  const n = ctx.rng.int(pNum(ctx, "min", 11), pNum(ctx, "max", 19));
  const ones = n - 10;
  return makeItem(ctx, {
    promptText: `Show ${numberWord(n)}. Ten in the frame, then the ones.`,
    speak: [say(`Show ${numberWord(n)}.`), sayNumber(n)],
    stimulus: { renderer: "ten-frame", props: { filled: 0, teen: true } },
    answerType: "drag-count",
    containers: [
      { id: "ten", label: "Ten frame" },
      { id: "ones", label: "Ones" },
    ],
    poolEmoji: "dot",
    poolSize: binCeiling(n),
    expectedCounts: { ten: 10, ones },
    countRule: { mode: "exact", total: n },
  });
}

export function teenNumeral(ctx: GenCtx): Item {
  const n = ctx.rng.int(pNum(ctx, "min", 11), pNum(ctx, "max", 19));
  const choices = numeralChoices(ctx.rng, n, choiceCount(ctx), 10, 20);
  return makeItem(ctx, {
    promptText: "What number do these show?",
    speak: [say("What number do these show?")],
    stimulus: { renderer: "ten-frame", props: { filled: 10, ones: n - 10 } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, n)],
    futureTarget: numberWord(n),
  });
}

export function teenEquation(ctx: GenCtx): Item {
  const n = ctx.rng.int(pNum(ctx, "min", 11), pNum(ctx, "max", 19));
  const ones = n - 10;
  const correct = `10 + ${ones} = ${n}`;
  const options = [correct, `10 + ${n} = ${ones}`, `${ones} + ${ones} = ${n}`, `10 - ${ones} = ${n}`];
  const chosen = shuffle(ctx.rng, Array.from(new Set(options))).slice(0, 3);
  if (!chosen.includes(correct)) chosen[0] = correct;
  const choices = shuffle(ctx.rng, chosen).map((label, index) => ({ id: `c${index + 1}`, label, speak: label }));
  return makeItem(ctx, {
    promptText: "Which equation matches the ten and the ones?",
    speak: [say("Which equation matches the ten and the ones?")],
    stimulus: { renderer: "ten-frame", props: { filled: 10, ones } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.label === correct)!.id],
  });
}

const ATTRIBUTES: { prompt: string; correct: { emoji: string; label: string }[]; wrong: { emoji: string; label: string }[] }[] = [
  {
    prompt: "Which one is long?",
    correct: [
      { emoji: "🐍", label: "snake" },
      { emoji: "✏️", label: "pencil" },
    ],
    wrong: [
      { emoji: "⚽", label: "ball" },
      { emoji: "🍪", label: "cookie" },
    ],
  },
  {
    prompt: "Which one is tall?",
    correct: [
      { emoji: "🦒", label: "giraffe" },
      { emoji: "🌳", label: "tree" },
    ],
    wrong: [
      { emoji: "🐭", label: "mouse" },
      { emoji: "⚽", label: "ball" },
    ],
  },
  {
    prompt: "Which one is heavy?",
    correct: [{ emoji: "🐘", label: "elephant" }],
    wrong: [
      { emoji: "🪶", label: "feather" },
      { emoji: "🎈", label: "balloon" },
    ],
  },
  {
    prompt: "Which one is round?",
    correct: [
      { emoji: "⚽", label: "ball" },
      { emoji: "🍪", label: "cookie" },
    ],
    wrong: [
      { emoji: "🐍", label: "snake" },
      { emoji: "📦", label: "box" },
    ],
  },
];

export function attribute(ctx: GenCtx): Item {
  const ask = ctx.rng.pick(ATTRIBUTES);
  const good = ctx.rng.pick(ask.correct);
  const bad = shuffle(ctx.rng, ask.wrong).slice(0, choiceCount(ctx) - 1);
  const choices = shuffle(ctx.rng, [good, ...bad]).map((item, index) => ({
    id: `c${index + 1}`,
    label: item.label,
    emoji: item.emoji,
    speak: item.label,
  }));
  return makeItem(ctx, {
    promptText: ask.prompt,
    speak: [say(ask.prompt)],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.emoji === good.emoji)!.id],
  });
}

export function attributeMulti(ctx: GenCtx): Item {
  const subjects = [
    { emoji: "🐘", label: "elephant", correct: ["big", "heavy"] },
    { emoji: "🐭", label: "mouse", correct: ["tiny", "light"] },
    { emoji: "🪶", label: "feather", correct: ["tiny", "light"] },
  ];
  const subject = ctx.rng.pick(subjects);
  const choices: Choice[] = [
    { id: "big", label: "big", speak: "big" },
    { id: "heavy", label: "heavy", speak: "heavy" },
    { id: "tiny", label: "tiny", speak: "tiny" },
    { id: "light", label: "light", speak: "light" },
  ];
  return makeItem(ctx, {
    promptText: `Tap every word that fits the ${subject.label}.`,
    speak: [say(`Tap every word that fits the ${subject.label}. Then tap Done.`)],
    stimulus: { renderer: "picture", props: { emoji: subject.emoji, label: subject.label } },
    answerType: "tap-multi",
    choices,
    correctIds: subject.correct,
  });
}

export function bars(ctx: GenCtx): Item {
  const mode = pStr(ctx, "mode", "length");
  const stripedBigger = ctx.rng.next() > 0.5;
  const heavier = mode === "weight";
  const choices: Choice[] = heavier
    ? [
        { id: "heavier", label: "heavier", speak: "heavier" },
        { id: "lighter", label: "lighter", speak: "lighter" },
      ]
    : [
        { id: "longer", label: "longer", speak: "longer" },
        { id: "shorter", label: "shorter", speak: "shorter" },
      ];
  return makeItem(ctx, {
    promptText: heavier ? "The striped one is ____." : "The striped bar is ____.",
    promptVisibility: "stem",
    speak: [say(heavier ? "Look at the balance. The striped one is blank." : "Look at the bars. The striped bar is blank.")],
    stimulus: {
      renderer: heavier ? "balance" : "bars",
      props: { striped: stripedBigger ? 86 : 48, dotted: stripedBigger ? 48 : 86 },
    },
    answerType: "tap-choice",
    choices: shuffle(ctx.rng, choices),
    correctIds: [stripedBigger ? (heavier ? "heavier" : "longer") : heavier ? "lighter" : "shorter"],
  });
}

export function compareSentence(ctx: GenCtx): Item {
  const choices: Choice[] = shuffle(ctx.rng, [
    { id: "big", label: "The elephant is bigger.", speak: "The elephant is bigger." },
    { id: "mouse", label: "The mouse is bigger.", speak: "The mouse is bigger." },
    { id: "same", label: "They are the same size.", speak: "They are the same size." },
  ]).map((choice, index) => ({ ...choice, id: choice.id || `c${index}` }));
  return makeItem(ctx, {
    promptText: "Which sentence is true?",
    speak: [say("Which sentence is true?")],
    stimulus: {
      renderer: "pair-pictures",
      props: {
        left: { emoji: "🐘", label: "elephant" },
        right: { emoji: "🐭", label: "mouse" },
      },
    },
    answerType: "tap-choice",
    choices,
    correctIds: ["big"],
  });
}

const SORT_SHAPES = [
  { id: "triangle", label: "Triangles", shape: "triangle" },
  { id: "circle", label: "Circles", shape: "circle" },
  { id: "square", label: "Squares", shape: "square" },
];

export function sortShapes(ctx: GenCtx): Item {
  const kinds = ctx.tier <= 1 ? SORT_SHAPES.slice(0, 2) : SORT_SHAPES;
  const pieces: NonNullable<Item["pieces"]> = [];
  const expected: Record<string, string> = {};
  kinds.forEach((kind) => {
    const n = ctx.rng.int(1, 2);
    for (let i = 0; i < n; i++) {
      const id = `${kind.id}-${i}`;
      pieces.push({ id, label: kind.shape, shape: kind.shape });
      expected[id] = kind.id;
    }
  });
  return makeItem(ctx, {
    promptText: "Sort the shapes into the matching bins.",
    speak: [say("Sort the shapes into the matching bins.")],
    stimulus: { renderer: "none", props: {} },
    answerType: "drag-to-slot",
    slots: kinds.map((kind) => ({ id: kind.id, label: kind.label })),
    pieces: shuffle(ctx.rng, pieces),
    expectedPlacements: expected,
  });
}

export function categoryCount(ctx: GenCtx): Item {
  const triangles = ctx.rng.int(1, 5);
  const circles = ctx.rng.int(1, 5);
  const choices = numeralChoices(ctx.rng, triangles, choiceCount(ctx), 0, 8);
  return makeItem(ctx, {
    promptText: "How many triangles?",
    speak: [say("How many triangles?")],
    stimulus: {
      renderer: "shape-mix",
      props: {
        shapes: [
          ...Array.from({ length: triangles }, () => ({ name: "triangle", color: SHAPE_COLORS[2] })),
          ...Array.from({ length: circles }, () => ({ name: "circle", color: SHAPE_COLORS[0] })),
        ],
      },
    },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, triangles)],
    futureTarget: numberWord(triangles),
  });
}

export function orderCounts(ctx: GenCtx): Item {
  const gaps = wantsNumberGaps(ctx);
  const length = 3;
  const pool = Array.from({ length: 9 }, (_, index) => index + 1);
  let counts: number[];
  if (!gaps) {
    const start = ctx.rng.int(1, pool.length - length + 1);
    counts = Array.from({ length }, (_, index) => start + index);
  } else {
    counts = shuffle(ctx.rng, pool).slice(0, length).sort((a, b) => a - b);
    for (let attempt = 0; attempt < 8 && arithmetic(counts); attempt += 1) {
      counts = shuffle(ctx.rng, pool).slice(0, length).sort((a, b) => a - b);
    }
  }
  const sortedCounts = counts.slice().sort((a, b) => a - b);
  let mixedCounts = shuffle(ctx.rng, counts);
  for (let guard = 0; guard < 8 && mixedCounts.every((count, index) => count === sortedCounts[index]); guard += 1) mixedCounts = shuffle(ctx.rng, counts);
  if (mixedCounts.every((count, index) => count === sortedCounts[index]) && mixedCounts.length > 1) {
    const swapped = mixedCounts.slice();
    const first = swapped[0]!;
    swapped[0] = swapped[1]!;
    swapped[1] = first;
    mixedCounts = swapped;
  }
  counts = mixedCounts;
  const labels = ["stars", "hearts", "balls"];
  const emojis = ["⭐", "❤️", "⚽"];
  const choices: Choice[] = counts.map((count, index) => ({
    id: `c${index + 1}`,
    label: `${numberWord(count)} ${labels[index]}`,
    group: { count, emoji: emojis[index]! },
    numeral: count,
    speak: `${numberWord(count)} ${labels[index]}`,
  }));
  const sequence = choices.slice().sort((a, b) => a.numeral! - b.numeral!).map((choice) => choice.id);
  const spokenCounts = choices.map((choice) => choice.speak ?? choice.label);
  return makeItem(ctx, {
    promptText: "Put these from fewest to most.",
    promptVisibility: "print",
    speak: [say("Put these from fewest to most."), ...spokenCounts.map((line) => say(line))],
    stimulus: { renderer: "none", props: {} },
    answerType: "drag-order",
    choices,
    sequence,
  });
}

const RELATIONS = ["above", "below", "behind", "in front of", "next to"];

export function position(ctx: GenCtx): Item {
  const relation = ctx.rng.pick(RELATIONS);
  const others = shuffle(ctx.rng, RELATIONS.filter((item) => item !== relation)).slice(0, choiceCount(ctx) - 1);
  const choices: Choice[] = shuffle(ctx.rng, [relation, ...others]).map((item, index) => ({
    id: `c${index + 1}`,
    label: item,
    scene: { relation: item },
    speak: `the cat ${item} the box`,
  }));
  return makeItem(ctx, {
    promptText: `Tap the cat ${relation} the box.`,
    speak: [say(`Tap the cat ${relation} the box.`)],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.scene?.relation === relation)!.id],
  });
}

export function findShape(ctx: GenCtx): Item {
  const names = pStr(ctx, "shapes", "circle,square,triangle").split(",");
  const rotate = pNum(ctx, "rotate", 0) === 1;
  const target = ctx.rng.pick(names);
  const pool = names.length > 1 ? names : ["circle", "square", "triangle", "rectangle"];
  const distractors = shuffle(ctx.rng, pool.filter((name) => name !== target)).slice(0, choiceCount(ctx) - 1);
  const chosen = shuffle(ctx.rng, [target, ...distractors]);
  const choices: Choice[] = chosen.map((name, index) => ({
    id: `c${index + 1}`,
    label: name,
    shape: {
      name,
      rotation: rotate || ctx.tier > 1 ? [0, 25, 70, 140, 200][index % 5] : 0,
      color: SHAPE_COLORS[index % SHAPE_COLORS.length],
    },
    speak: name,
  }));
  return makeItem(ctx, {
    promptText: `Find the ${target}.`,
    speak: [say(`Find the ${target}.`)],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.shape?.name === target)!.id],
  });
}

export function shapeMulti(ctx: GenCtx): Item {
  const target = ctx.rng.pick(["triangle", "circle", "square"]);
  const others = ["triangle", "circle", "square", "rectangle"].filter((name) => name !== target);
  const shapes = shuffle(ctx.rng, [
    target,
    target,
    ctx.rng.pick(others),
    ctx.rng.pick(others),
    target,
    ctx.rng.pick(others),
  ]);
  const choices: Choice[] = shapes.map((name, index) => ({
    id: `c${index + 1}`,
    label: name,
    shape: { name, rotation: (index * 40) % 180, color: SHAPE_COLORS[index % SHAPE_COLORS.length] },
    speak: name,
  }));
  return makeItem(ctx, {
    promptText: `Tap all the ${target}s. Then tap Done.`,
    speak: [say(`Tap all the ${target}s. Then tap Done.`)],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-multi",
    choices,
    correctIds: choices.filter((choice) => choice.shape?.name === target).map((choice) => choice.id),
  });
}

export function flatSolid(ctx: GenCtx): Item {
  const flat = ["circle", "square", "triangle", "rectangle"];
  const solid = ["cube", "sphere", "cone", "cylinder"];
  const pieces: NonNullable<Item["pieces"]> = [];
  const expected: Record<string, string> = {};
  const picked = shuffle(ctx.rng, [...shuffle(ctx.rng, flat).slice(0, 2), ...shuffle(ctx.rng, solid).slice(0, 2)]);
  for (const name of picked) {
    const id = `${name}-${pieces.length}`;
    pieces.push({ id, label: name, shape: name });
    expected[id] = flat.includes(name) ? "flat" : "solid";
  }
  return makeItem(ctx, {
    promptText: "Put flat shapes in Flat. Put solid shapes in Solid.",
    speak: [say("Sort the flat shapes and the solid shapes.")],
    stimulus: { renderer: "none", props: {} },
    answerType: "drag-to-slot",
    slots: [
      { id: "flat", label: "Flat" },
      { id: "solid", label: "Solid" },
    ],
    pieces,
    expectedPlacements: expected,
  });
}

export const WORLD_SHAPES = [
  { shape: "circle", prompt: "Which one is a flat circle?" },
  { shape: "square", prompt: "Which one is a square?" },
  { shape: "rectangle", prompt: "Which one is a rectangle?" },
  { shape: "triangle", prompt: "Which one is a triangle?" },
  { shape: "cube", prompt: "Which one is shaped like a cube?" },
  { shape: "sphere", prompt: "Which one is round like a ball?" },
  { shape: "cone", prompt: "Which one is shaped like a cone?" },
  { shape: "cylinder", prompt: "Which one is shaped like a can?" },
] as const;

export const WORLD_OBJECTS = [
  { id: "clock", shape: "circle", label: "clock" },
  { id: "wheel", shape: "circle", label: "wheel" },
  { id: "cookie", shape: "circle", label: "cookie" },
  { id: "plate", shape: "circle", label: "plate" },
  { id: "window", shape: "square", label: "window" },
  { id: "cracker", shape: "square", label: "cracker" },
  { id: "tile", shape: "square", label: "tile" },
  { id: "door", shape: "rectangle", label: "door" },
  { id: "book", shape: "rectangle", label: "book" },
  { id: "envelope", shape: "rectangle", label: "envelope" },
  { id: "pizza-slice", shape: "triangle", label: "pizza slice" },
  { id: "yield-sign", shape: "triangle", label: "yield sign" },
  { id: "pennant", shape: "triangle", label: "pennant" },
  { id: "die", shape: "cube", label: "die" },
  { id: "gift", shape: "cube", label: "gift box" },
  { id: "block", shape: "cube", label: "block" },
  { id: "basketball", shape: "sphere", label: "basketball" },
  { id: "globe", shape: "sphere", label: "globe" },
  { id: "orange", shape: "sphere", label: "orange" },
  { id: "party-hat", shape: "cone", label: "party hat" },
  { id: "ice-cream", shape: "cone", label: "ice cream cone" },
  { id: "traffic-cone", shape: "cone", label: "traffic cone" },
  { id: "soup-can", shape: "cylinder", label: "soup can" },
  { id: "drum", shape: "cylinder", label: "drum" },
  { id: "cup", shape: "cylinder", label: "cup" },
] as const;

export function shapeWorld(ctx: GenCtx): Item {
  const shapeIndex = typeof ctx.slot === "number" ? ctx.slot % WORLD_SHAPES.length : ctx.rng.int(0, WORLD_SHAPES.length - 1);
  const family = WORLD_SHAPES[shapeIndex]!;
  const matches = WORLD_OBJECTS.filter((item) => item.shape === family.shape);
  const target = matches[(typeof ctx.slot === "number" ? ctx.slot : ctx.rng.int(0, matches.length - 1)) % matches.length]!;
  const others = WORLD_OBJECTS.filter((item) => item.shape !== family.shape);
  const distractors = shuffle(ctx.rng, others).slice(0, Math.max(1, choiceCount(ctx) - 1));
  const picked = shuffle(ctx.rng, [target, ...distractors]);
  const choices: Choice[] = picked.map((item, index) => ({
    id: `c${index + 1}`,
    label: item.label,
    world: item.id,
    speak: item.label,
  }));
  return makeItem(ctx, {
    promptText: family.prompt,
    speak: [say(family.prompt)],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.world === target.id)!.id],
  });
}

const SIDE_COUNTS: Record<string, number> = { triangle: 3, square: 4, rectangle: 4, hexagon: 6 };

export function countSides(ctx: GenCtx): Item {
  const name = ctx.rng.pick(Object.keys(SIDE_COUNTS));
  const sides = SIDE_COUNTS[name]!;
  const choices = numeralChoices(ctx.rng, sides, choiceCount(ctx), 0, 8);
  return makeItem(ctx, {
    promptText: "How many sides does this shape have?",
    speak: [say("How many sides does this shape have?")],
    stimulus: { renderer: "shape-one", props: { name, color: SHAPE_COLORS[0] } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, sides)],
    futureTarget: numberWord(sides),
  });
}

export function shapeCompare(ctx: GenCtx): Item {
  const choices: Choice[] = [
    { id: "fewer", label: "The triangle has fewer sides.", speak: "The triangle has fewer sides." },
    { id: "same", label: "They are the same shape.", speak: "They are the same shape." },
    { id: "three", label: "The square has 3 sides.", speak: "The square has 3 sides." },
  ];
  return makeItem(ctx, {
    promptText: "Which sentence is true?",
    speak: [say("Which sentence is true?")],
    stimulus: {
      renderer: "shape-pair",
      props: {
        left: { name: "square", color: SHAPE_COLORS[1] },
        right: { name: "triangle", color: SHAPE_COLORS[2] },
      },
    },
    answerType: "tap-choice",
    choices: shuffle(ctx.rng, choices),
    correctIds: ["fewer"],
  });
}

export function buildSticks(ctx: GenCtx): Item {
  const shape = ctx.rng.pick([
    { name: "triangle", sticks: 3 },
    { name: "square", sticks: 4 },
  ]);
  return makeItem(ctx, {
    promptText: `Put ${numberWord(shape.sticks)} sticks on the ${shape.name}.`,
    speak: [say(`Put ${numberWord(shape.sticks)} sticks on the ${shape.name}.`)],
    stimulus: { renderer: "shape-one", props: { name: shape.name, color: "#F4D35E", outline: true } },
    answerType: "drag-count",
    containers: [{ id: "frame", label: shape.name }],
    poolEmoji: "stick",
    poolSize: binCeiling(shape.sticks),
    expectedCounts: { frame: shape.sticks },
    countRule: { mode: "exact", total: shape.sticks },
  });
}

export function traceShape(ctx: GenCtx): Item {
  const name = ctx.rng.pick(["circle", "triangle", "square", "rectangle", "hexagon"]);
  return makeItem(ctx, {
    promptText: `Trace the ${name}.`,
    speak: [say(`Trace the ${name}.`)],
    stimulus: { renderer: "trace", props: { glyphs: [name] } },
    answerType: "trace",
    trace: { glyphs: [name], guides: guidesForGlyphs(ctx.content, [name]), guide: "full" },
  });
}

export function compose(ctx: GenCtx): Item {
  const choices: Choice[] = shuffle(ctx.rng, [
    { id: "rect", label: "Two triangles make a rectangle", compose: "tri-rect", speak: "two triangles making a rectangle" },
    { id: "circles", label: "Two circles", compose: "two-circles", speak: "two circles" },
    { id: "mixed", label: "A triangle and a circle", compose: "mixed", speak: "a triangle and a circle" },
  ]);
  return makeItem(ctx, {
    promptText: "Which picture shows two triangles making a rectangle?",
    speak: [say("Which picture shows two triangles making a rectangle?")],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: ["rect"],
  });
}

export function numberPad(ctx: GenCtx): Item {
  const flavor = pStr(ctx, "flavor", "equation");
  const kind = pStr(ctx, "kind", "next");
  const maxDigits = pNum(ctx, "max_digits", 2);
  const icon = countable(ctx);
  let answer = 0;
  let prompt = "";
  let speakText = "";
  let stimulus: Item["stimulus"] = { renderer: "equation", props: { text: "" } };
  let hintStimulus: Item["stimulus"] | undefined;

  if (kind === "count" || kind === "subitize") {
    answer = ctx.rng.int(pNum(ctx, "min", 1), pNum(ctx, "max", 10));
    prompt = `How many ${icon.plural}? Type the number.`;
    speakText = prompt;
    stimulus = { renderer: "object-group", props: { count: answer, emoji: icon.emoji, layout: "line", positions: layoutPositions(answer, "line", ctx.rng) } };
  } else if (kind === "next" || kind === "before") {
    const seq = numberLine(pNum(ctx, "min", 1), pNum(ctx, "max", 10), pNum(ctx, "step", 1));
    if (kind === "before") {
      const at = ctx.rng.int(1, seq.length - 1);
      answer = seq[at - 1]!;
      const current = seq[at]!;
      prompt = `What number comes before ${numberWord(current)}?`;
      speakText = prompt;
      stimulus =
        flavor === "picture"
          ? { renderer: "number-strip", props: { numbers: [null, current], blank: true } }
          : { renderer: "equation", props: { text: `before ${current}` } };
      if (flavor === "equation") hintStimulus = { renderer: "number-strip", props: { numbers: [null, current], blank: true } };
    } else {
      const at = ctx.rng.int(Math.min(1, seq.length - 2), seq.length - 2);
      const current = seq[at]!;
      answer = seq[at + 1]!;
      const from = pStr(ctx, "from", "sequence");
      const step = pNum(ctx, "step", 1);
      const skip = skipPhrase(step);
      const shown = seq.slice(Math.max(0, at - 1), at + 1);
      const heard = shown.map((n) => numberWord(n)).join(", ");
      prompt = skip
        ? `We are ${skip}. ${shown.join(", ")}. What number comes after ${current}?`
        : flavor === "equation"
          ? `What number comes after ${current}?`
          : from === "count-on"
            ? `Start at ${numberWord(current)}. What comes next?`
            : `What number comes after ${numberWord(current)}?`;
      speakText = skip ? `We are ${skip}. ${heard}. What number comes after ${numberWord(current)}?` : from === "count-on" ? `Start at ${numberWord(current)}. What comes next?` : `What number comes after ${numberWord(current)}?`;
      stimulus =
        flavor === "picture"
          ? { renderer: "number-strip", props: { numbers: shown, blank: false } }
          : { renderer: "equation", props: { text: skip ? `${skip}: after ${current}` : `What number comes after ${current}?` } };
      if (flavor === "equation") hintStimulus = { renderer: "number-strip", props: { numbers: [...shown, null], blank: true } };
    }
  } else if (kind === "gap") {
    const seq = numberLine(pNum(ctx, "min", 1), pNum(ctx, "max", 10), pNum(ctx, "step", 1));
    const length = Math.min(seq.length, 4);
    const start = ctx.rng.int(0, Math.max(0, seq.length - length));
    const window = seq.slice(start, start + length);
    const gapAt = ctx.rng.int(0, window.length - 1);
    answer = window[gapAt]!;
    const shown = window.map((value, index) => (index === gapAt ? null : value));
    const blankText = window.map((value, index) => (index === gapAt ? "__" : String(value))).join(", ");
    prompt = "Which number is missing?";
    speakText = "Which number is missing?";
    stimulus =
      flavor === "picture"
        ? { renderer: "number-strip", props: { numbers: shown, blank: true } }
        : { renderer: "equation", props: { text: blankText } };
    if (flavor === "equation") hintStimulus = { renderer: "number-strip", props: { numbers: shown, blank: true } };
  } else if (kind === "one-more") {
    const n = ctx.rng.int(pNum(ctx, "min", 1), pNum(ctx, "max", 9));
    answer = n + 1;
    prompt = flavor === "picture" ? `What is one more than ${numberWord(n)}?` : `${n} + 1 = ?`;
    speakText = flavor === "picture" ? `What is one more than ${numberWord(n)}?` : `${numberWord(n)} plus one`;
    stimulus =
      flavor === "picture"
        ? { renderer: "object-group", props: { count: n, emoji: icon.emoji, layout: "line", positions: layoutPositions(n, "line", ctx.rng) } }
        : { renderer: "equation", props: { text: `${n} + 1 = ?` } };
    if (flavor === "equation") {
      hintStimulus = { renderer: "object-group", props: { count: n, emoji: icon.emoji, layout: "line", positions: layoutPositions(n, "line", ctx.rng) } };
    }
  } else if (kind === "add" || kind === "sub") {
    const maxSum = pNum(ctx, "max_sum", pNum(ctx, "max_start", 5));
    let a = 1;
    let b = 1;
    if (kind === "sub") {
      a = ctx.rng.int(2, pNum(ctx, "max_start", 5));
      b = ctx.rng.int(1, a);
      answer = a - b;
    } else {
      [a, b] = sumPair(ctx, maxSum);
      answer = a + b;
    }
    const noun = a === 1 ? icon.singular : icon.plural;
    const leftName = a === 1 ? icon.singular : icon.plural;
    const rightName = b === 1 ? icon.singular : icon.plural;
    const pictureLine =
      kind === "add" ? `${a} ${leftName} + ${b} ${rightName} = ?` : `${a} ${leftName} − ${b} ${rightName} = ?`;
    const plainLine = kind === "add" ? `${a} + ${b} = ?` : `${a} − ${b} = ?`;
    prompt = flavor === "picture" ? pictureLine : plainLine;
    speakText =
      flavor === "picture"
        ? kind === "add"
          ? `${numberWord(a)} ${noun} plus ${numberWord(b)}. How many in all?`
          : `${numberWord(a)} ${noun}, take away ${numberWord(b)}. How many are left?`
        : kind === "add"
          ? `${numberWord(a)} plus ${numberWord(b)}`
          : `${numberWord(a)} minus ${numberWord(b)}`;
    const picture: Item["stimulus"] =
      kind === "add"
        ? { renderer: "join", props: { a, b, emoji: icon.emoji } }
        : { renderer: "object-group", props: { count: a, crossed: b, emoji: icon.emoji, layout: "line", positions: layoutPositions(a, "line", ctx.rng) } };
    const sign = kind === "add" ? "+" : "−";
    stimulus = flavor === "picture" ? picture : { renderer: "equation", props: { text: `${a} ${sign} ${b} = ?` } };
    if (flavor === "equation") hintStimulus = picture;
  } else if (kind === "missing" || kind === "make10") {
    const total = kind === "make10" ? 10 : ctx.rng.int(2, pNum(ctx, "max_total", 5));
    const known = ctx.rng.int(0, total - 1);
    answer = total - known;
    const plainLine = `__ + ${known} = ${total}`;
    prompt = flavor === "picture" ? `${numberWord(known)} and what makes ${numberWord(total)}?` : plainLine;
    speakText = flavor === "picture" ? `${numberWord(known)} and what makes ${numberWord(total)}?` : `What plus ${numberWord(known)} equals ${numberWord(total)}?`;
    const picture: Item["stimulus"] =
      kind === "make10"
        ? { renderer: "ten-frame", props: { filled: known, ghost: true } }
        : { renderer: "object-group", props: { count: known, emoji: icon.emoji, layout: "line", positions: layoutPositions(known, "line", ctx.rng) } };
    stimulus = flavor === "picture" ? picture : { renderer: "equation", props: { text: plainLine } };
    if (flavor === "equation") hintStimulus = picture;
  } else if (kind === "teen") {
    const teen = ctx.rng.int(pNum(ctx, "min", 11), pNum(ctx, "max", 19));
    const ones = teen - 10;
    answer = teen;
    prompt = flavor === "picture" ? `Ten and ${numberWord(ones)}. What number is that?` : `10 + ${ones} = ?`;
    speakText = flavor === "picture" ? `Ten and ${numberWord(ones)}. What number is that?` : `Ten plus ${numberWord(ones)}`;
    const picture: Item["stimulus"] = { renderer: "ten-frame", props: { filled: 10, ones } };
    stimulus = flavor === "picture" ? picture : { renderer: "equation", props: { text: `10 + ${ones} = ?` } };
    if (flavor === "equation") hintStimulus = picture;
  } else {
    answer = ctx.rng.int(1, 5);
    prompt = "Type the number.";
    speakText = prompt;
    stimulus = { renderer: "equation", props: { text: "?" } };
  }

  const limit = maxDigits >= 3 ? 100 : 99;
  if (answer < 0 || answer > limit) answer = Math.max(0, Math.min(limit, answer));
  if (stimulus.renderer === "equation" && textHasNumber(String(stimulus.props.text ?? ""), answer)) {
    stimulus = hintStimulus ?? { renderer: "listen", props: {} };
  }
  if (textHasNumber(prompt, answer)) prompt = "What number?";
  return makeItem(ctx, {
    promptText: prompt,
    speak: [say(speakText)],
    stimulus,
    hintStimulus,
    answerType: "number-pad",
    numericAnswer: answer,
    maxDigits,
    futureTarget: numberWord(answer),
  });
}

function quickLook(ctx: GenCtx): Item {
  const min = pNum(ctx, "min", 1);
  const max = pNum(ctx, "max", 5);
  const count = ctx.rng.int(min, max);
  const kind = pStr(ctx, "kind", "dots");
  const spoken = `How many did you see?`;
  if (ctx.template.answer_type === "number-pad") {
    return makeItem(ctx, {
      promptText: "How many?",
      speak: [say(spoken)],
      stimulus: { renderer: "flash-dots", props: { count, kind } },
      answerType: "number-pad",
      numericAnswer: count,
      maxDigits: count > 9 ? 2 : 1,
    });
  }
  const choices = numeralChoices(ctx.rng, count, choiceCount(ctx), Math.max(0, min - 1), max + 1);
  return makeItem(ctx, {
    promptText: "How many?",
    speak: [say(spoken)],
    stimulus: { renderer: "flash-dots", props: { count, kind } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, count)],
  });
}

function numberBond(ctx: GenCtx): Item {
  const total = pNum(ctx, "max_total", 5);
  const known = ctx.rng.int(0, total - 1);
  const missing = total - known;
  const spoken = `${numberWord(known)} and what makes ${numberWord(total)}?`;
  const equation = `${known} + ? = ${total}`;
  const stimulus: Item["stimulus"] = textHasNumber(equation, missing)
    ? { renderer: "object-group", props: { count: known, emoji: "🍎", layout: "line" } }
    : { renderer: "equation", props: { text: equation } };
  if (ctx.template.answer_type === "number-pad") {
    return makeItem(ctx, {
      promptText: spoken,
      speak: [say(spoken)],
      stimulus,
      answerType: "number-pad",
      numericAnswer: missing,
      maxDigits: 2,
      hintStimulus: { renderer: "object-group", props: { count: known, emoji: "🍎", layout: "line" } },
    });
  }
  const choices = numeralChoices(ctx.rng, missing, choiceCount(ctx), 0, total);
  return makeItem(ctx, {
    promptText: spoken,
    speak: [say(spoken)],
    stimulus,
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, missing)],
    hintStimulus: { renderer: "object-group", props: { count: known, emoji: "🍎", layout: "line" } },
  });
}

function doubles(ctx: GenCtx): Item {
  const n = ctx.rng.int(pNum(ctx, "min", 1), pNum(ctx, "max", 5));
  const sum = n + n;
  const prompt = `Double ${n}. ${n} + ${n} = ?`;
  if (ctx.template.answer_type === "number-pad") {
    return makeItem(ctx, {
      promptText: prompt,
      speak: [say(`Double ${numberWord(n)}. ${numberWord(n)} plus ${numberWord(n)}`)],
      stimulus: { renderer: "equation", props: { text: `${n} + ${n} = ?` } },
      answerType: "number-pad",
      numericAnswer: sum,
      maxDigits: 2,
    });
  }
  const choices = numeralChoices(ctx.rng, sum, choiceCount(ctx), 1, 10);
  return makeItem(ctx, {
    promptText: prompt,
    speak: [say(`Double ${numberWord(n)}`)],
    stimulus: { renderer: "equation", props: { text: `${n} + ${n} = ?` } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, sum)],
  });
}

function closerToTen(ctx: GenCtx): Item {
  const target = 10;
  let a = ctx.rng.int(0, 9);
  let b = ctx.rng.int(0, 9);
  while (b === a || Math.abs(a - target) === Math.abs(b - target)) b = ctx.rng.int(0, 9);
  const answer = Math.abs(a - target) < Math.abs(b - target) ? a : b;
  const prompt = `Which is closer to 10? ${a} or ${b}?`;
  const choices = shuffle(ctx.rng, [
    { id: "a", label: String(a), numeral: a, speak: numberWord(a) },
    { id: "b", label: String(b), numeral: b, speak: numberWord(b) },
  ]);
  return makeItem(ctx, {
    promptText: prompt,
    speak: [say(prompt)],
    stimulus: { renderer: "equation", props: { text: `${a}    or    ${b}` } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.numeral === answer)!.id],
  });
}

function oneStep(ctx: GenCtx): Item {
  const less = pStr(ctx, "kind", "more") === "less";
  const n = ctx.rng.int(less ? 1 : 0, less ? 10 : 9);
  const answer = less ? n - 1 : n + 1;
  const prompt = less ? `What is one less than ${n}?` : `What is one more than ${n}?`;
  if (ctx.template.answer_type === "number-pad") {
    return makeItem(ctx, {
      promptText: prompt,
      speak: [say(prompt)],
      stimulus: { renderer: "equation", props: { text: less ? `${n} − 1 = ?` : `${n} + 1 = ?` } },
      answerType: "number-pad",
      numericAnswer: answer,
      maxDigits: 2,
    });
  }
  const choices = numeralChoices(ctx.rng, answer, choiceCount(ctx), 0, 10);
  return makeItem(ctx, {
    promptText: prompt,
    speak: [say(prompt)],
    stimulus: { renderer: "equation", props: { text: less ? `${n} − 1 = ?` : `${n} + 1 = ?` } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, answer)],
  });
}

export const mathGenerators = {
  "next-number": nextNumber,
  "missing-number": missingNumber,
  "order-numbers": orderNumbers,
  "count-along": countAlong,
  "tap-objects": tapObjects,
  "how-many": howMany,
  "same-or-different": sameOrDifferent,
  "one-more": oneMore,
  "count-out": countOut,
  subitize,
  "find-numeral": findNumeral,
  "numeral-to-group": numeralToGroup,
  "compare-numerals": compareNumerals,
  "zero-which": zeroWhich,
  "trace-numeral": traceNumeral,
  "which-more": whichMore,
  "match-groups": matchGroups,
  join,
  "take-away": takeAway,
  equation,
  fact,
  split,
  "missing-part": missingPart,
  "ten-partner": tenPartner,
  "build-ten": buildTen,
  "teen-build": teenBuild,
  "teen-numeral": teenNumeral,
  "teen-equation": teenEquation,
  attribute,
  "attribute-multi": attributeMulti,
  bars,
  "compare-sentence": compareSentence,
  "sort-shapes": sortShapes,
  "category-count": categoryCount,
  "order-counts": orderCounts,
  position,
  "find-shape": findShape,
  "shape-multi": shapeMulti,
  "flat-solid": flatSolid,
  "shape-world": shapeWorld,
  "count-sides": countSides,
  "shape-compare": shapeCompare,
  "build-sticks": buildSticks,
  "trace-shape": traceShape,
  compose,
  "number-pad": numberPad,
  "quick-look": quickLook,
  "number-bond": numberBond,
  doubles,
  "closer-to-ten": closerToTen,
  "one-step": oneStep,
};
