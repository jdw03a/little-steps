import type { Item } from "./items";

const STOP = new Set(["the", "a", "an", "is", "are", "it", "to", "of", "and", "or", "than", "this", "that"]);

export function normalizeWords(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function containsPhrase(haystack: string, phrase: string): boolean {
  const words = normalizeWords(phrase);
  if (!words) return false;
  return ` ${normalizeWords(haystack)} `.includes(` ${words} `);
}

function contentWords(phrase: string): string[] {
  return normalizeWords(phrase)
    .split(" ")
    .filter((word) => word.length >= 3 || /^\d+$/.test(word))
    .filter((word) => !STOP.has(word));
}

/** Text a child can read before answering. Choice labels are the options, so they are not included. */
export function visibleCopy(item: Item, showsPrint: boolean): string {
  const lines: string[] = [];
  const mode = item.promptVisibility ?? "spoken";
  if (mode === "stem" || mode === "print") lines.push(item.promptText);
  if (!showsPrint && mode !== "print") lines.push(...stimulusLines(item));
  return lines.join(" ");
}

function stimulusLines(item: Item): string[] {
  const props = item.stimulus.props;
  const lines: string[] = [];
  const renderer = item.stimulus.renderer;
  if (renderer === "equation") lines.push(String(props.text ?? ""));
  if (renderer === "numeral") lines.push(String(props.value ?? ""));
  if (renderer === "number-strip") {
    const numbers = (props.numbers as (number | null)[]) ?? [];
    lines.push(numbers.filter((n) => n != null).join(" "));
  }
  if (renderer === "picture" && !props.hideWord) lines.push(String(props.label ?? ""));
  if (renderer === "sentence") lines.push(((props.words as string[]) ?? []).join(" "));
  if (renderer === "story") {
    lines.push(String(props.title ?? ""));
    lines.push(...((props.sentences as string[]) ?? []));
  }
  if (renderer === "parts") lines.push(((props.parts as string[]) ?? []).join(" "));
  if (renderer === "compare") {
    lines.push(String(props.left ?? ""), String(props.right ?? ""));
  }
  if (renderer === "word-pair") lines.push(String(props.a ?? ""), String(props.b ?? ""));
  if (renderer === "pair-pictures") {
    const left = props.left as { label?: string } | undefined;
    const right = props.right as { label?: string } | undefined;
    if (left?.label) lines.push(left.label);
    if (right?.label) lines.push(right.label);
  }
  if (renderer === "pattern") {
    const words = ((props.symbols as string[]) ?? []).filter((symbol) => /[a-z0-9]/i.test(symbol) && symbol.length > 1);
    if (words.length) lines.push(words.join(" "));
  }
  return lines;
}

export function answerPhrases(item: Item): string[] {
  const phrases: string[] = [];
  if (item.numericAnswer != null) phrases.push(String(item.numericAnswer));
  for (const id of item.correctIds) {
    const choice = item.choices.find((candidate) => candidate.id === id);
    if (choice?.label) phrases.push(choice.label);
    if (choice?.numeral != null) phrases.push(String(choice.numeral));
  }
  return phrases.filter((phrase) => normalizeWords(phrase).length > 0);
}

function distractorPhrases(item: Item): string[] {
  return item.choices
    .filter((choice) => !item.correctIds.includes(choice.id))
    .flatMap((choice) => [choice.label, choice.numeral != null ? String(choice.numeral) : ""])
    .filter((phrase) => normalizeWords(phrase).length > 0);
}

/** The visible copy contains the correct answer and does not also list every other choice. */
export function answerLeak(item: Item, showsPrint: boolean): string | null {
  const visible = visibleCopy(item, showsPrint);
  if (!normalizeWords(visible)) return null;
  const distractors = distractorPhrases(item);
  const everyDistractorShown = distractors.length > 0 && distractors.every((other) => containsPhrase(visible, other));
  if (everyDistractorShown) return null;
  for (const phrase of answerPhrases(item)) {
    if (containsPhrase(visible, phrase)) return phrase;
    if (contentWords(phrase).length === 1) {
      const word = contentWords(phrase)[0]!;
      if (word !== normalizeWords(phrase) && containsPhrase(visible, word)) return word;
    }
  }
  return null;
}
