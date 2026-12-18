import type { Content, Letter, Skill, Template } from "../../content/types";
import type { Choice, Item, SpeakPart } from "../items";
import type { Rng } from "../rng";
import { shuffle } from "../rng";
import { numberWord } from "../words";

export interface GenCtx {
  content: Content;
  template: Template;
  skill: Skill;
  seed: number;
  tier: number;
  easier: boolean;
  rng: Rng;
  letterGroup: number;
  /** Index in the current question set, when the item is part of one. */
  slot?: number;
}

type Built = Partial<Item> & {
  promptText: string;
  speak: SpeakPart[];
  stimulus: Item["stimulus"];
  answerType: string;
  futureTarget?: string;
};

export function makeItem(ctx: GenCtx, built: Built): Item {
  const { futureTarget, ...rest } = built;
  const future = ctx.template.future_answer;
  return {
    item_id: `${ctx.skill.id}/${ctx.template.template_id}#seed=${ctx.seed}`,
    template_id: ctx.template.template_id,
    skill_id: ctx.skill.id,
    family: ctx.skill.family,
    seed: ctx.seed,
    tier: ctx.tier,
    easier: ctx.easier,
    choices: [],
    correctIds: [],
    hints: ctx.template.hints,
    futureAnswer: future ? { type: future.type, target: futureTarget ?? future.target } : undefined,
    ...rest,
  };
}

export function choiceCount(ctx: GenCtx, fallback = 3): number {
  const row = ctx.template.tiers?.find((tier) => tier.tier === ctx.tier);
  let count = row?.choices ?? fallback;
  if (ctx.easier) count = Math.min(count, 2);
  return Math.max(2, count);
}

export function pNum(ctx: GenCtx, key: string, fallback: number): number {
  const value = ctx.template.skill_params?.[ctx.skill.id]?.[key];
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value))) return Number(value);
  return fallback;
}

export function pStr(ctx: GenCtx, key: string, fallback: string): string {
  const value = ctx.template.skill_params?.[ctx.skill.id]?.[key];
  return value === undefined ? fallback : String(value);
}

export function say(text: string, clipId?: string): SpeakPart {
  return clipId ? { text, clipId } : { text };
}

export function sayNumber(n: number): SpeakPart {
  return { text: numberWord(n), clipId: `aud.num.${n}` };
}

const LOOKALIKES: Record<number, number[]> = {
  0: [6, 8],
  1: [7],
  2: [5],
  5: [2],
  6: [9, 0],
  8: [0, 3],
  9: [6],
  12: [21],
  13: [31],
  14: [41],
  21: [12],
  31: [13],
};

export function numeralChoices(rng: Rng, correct: number, count: number, min: number, max: number): Choice[] {
  const values = [correct];
  const prefer = [
    ...(LOOKALIKES[correct] ?? []),
    correct + 1,
    correct - 1,
    correct + 2,
    correct - 2,
    correct + 10,
    correct - 10,
  ];
  for (const value of prefer) {
    if (values.length >= count) break;
    if (value >= Math.min(min, correct) && value <= Math.max(max, correct) && !values.includes(value)) values.push(value);
  }
  let probe = Math.min(min, correct);
  const ceiling = Math.max(max, correct) + count + 2;
  while (values.length < count && probe <= ceiling) {
    if (!values.includes(probe)) values.push(probe);
    probe += 1;
  }
  const picked = shuffle(rng, values.slice(0, count));
  return picked.map((numeral, index) => ({
    id: `c${index + 1}`,
    label: String(numeral),
    numeral,
    speak: numberWord(numeral),
  }));
}

export function correctNumeral(choices: Choice[], numeral: number): string {
  return choices.find((choice) => choice.numeral === numeral)?.id ?? choices[0]!.id;
}

export function layoutPositions(count: number, layout: string, rng: Rng): number[][] {
  if (layout === "line") return Array.from({ length: count }, (_, index) => [index, 0]);
  if (layout === "array") {
    const cols = Math.max(1, Math.ceil(Math.sqrt(count)));
    return Array.from({ length: count }, (_, index) => [index % cols, Math.floor(index / cols)]);
  }
  if (layout === "circle") {
    return Array.from({ length: count }, (_, index) => {
      const angle = (Math.PI * 2 * index) / Math.max(1, count) - Math.PI / 2;
      return [Math.round(Math.cos(angle) * 1000) / 1000, Math.round(Math.sin(angle) * 1000) / 1000];
    });
  }
  const points: number[][] = [];
  let guard = 0;
  while (points.length < count && guard < 500) {
    guard += 1;
    const x = Math.round(rng.next() * 78 + 8);
    const y = Math.round(rng.next() * 68 + 8);
    if (points.every((point) => Math.hypot(point[0]! - x, point[1]! - y) > 14)) points.push([x, y]);
  }
  while (points.length < count) points.push([rng.int(4, 80), rng.int(4, 70)]);
  return points;
}

export function numberLine(min: number, max: number, step: number): number[] {
  const jump = Math.max(1, step);
  const values: number[] = [];
  for (let n = min; n <= max; n += jump) values.push(n);
  if (values.length < 2) values.push(min + jump);
  return values;
}

export function phonemePart(content: Content, letter: string, long = false): SpeakPart {
  const found = content.banks.letters.find((item) => item.letter === letter);
  if (!found) return { text: letter, phoneme: true, fallbackText: letter };
  const clipId = long && found.long_sound_audio ? found.long_sound_audio : found.sound_audio;
  const clip = content.audioById[clipId];
  const fallback = clip?.fallback_text || `${letter}, as in ${found.keyword.word}`;
  return { text: fallback, clipId, phoneme: true, fallbackText: fallback };
}

export function guidesForGlyphs(content: Content, glyphs: string[]): number[][][] {
  const strokes: number[][][] = [];
  glyphs.forEach((glyph, index) => {
    const source = content.strokes[glyph] ?? content.strokes["0"] ?? [];
    for (const stroke of source) {
      strokes.push(stroke.map((point) => [Math.round((point[0] ?? 0) + index * 110), Math.round(point[1] ?? 0)]));
    }
  });
  return strokes;
}

export function pickLetters(ctx: GenCtx, target: Letter, count: number, uppercase: boolean): Choice[] {
  const group = pNum(ctx, "group", target.group);
  const introduced = ctx.content.banks.letters.filter((letter) => letter.group <= group && letter.letter !== target.letter);
  const preferred = introduced.filter(
    (letter) => target.look_alike.includes(letter.letter) || target.sound_confusable.includes(letter.letter),
  );
  const others = introduced.filter((letter) => !preferred.includes(letter));
  const picked: Letter[] = [];
  const pool = [...shuffle(ctx.rng, preferred), ...shuffle(ctx.rng, others)];
  for (const letter of pool) {
    if (picked.length >= count - 1) break;
    if (picked.some((item) => item.letter === letter.letter)) continue;
    picked.push(letter);
  }
  if (picked.length < count - 1) {
    for (const letter of shuffle(ctx.rng, ctx.content.banks.letters)) {
      if (picked.length >= count - 1) break;
      if (letter.letter === target.letter || picked.some((item) => item.letter === letter.letter)) continue;
      picked.push(letter);
    }
  }
  return shuffle(ctx.rng, [target, ...picked]).map((letter, index) => ({
    id: `c${index + 1}`,
    label: uppercase ? letter.upper : letter.letter,
    letter: letter.letter,
    speak: `the letter ${letter.upper}`,
  }));
}

export const SHAPE_COLORS = ["#3B82F6", "#FF8A34", "#22A06B", "#FF6B9A", "#7C5CFF", "#E0A100"];
