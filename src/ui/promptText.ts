import { answerPhrases, containsPhrase } from "../engine/visibleAnswer";
import type { Item } from "../engine/items";

/** Show the question on screen unless prompts are off or the words would give the answer away. */
export function showPromptText(item: Item, enabled: boolean): boolean {
  if (!enabled) return item.promptVisibility === "stem" || item.promptVisibility === "print";
  if (item.promptVisibility === "stem" || item.promptVisibility === "print") return true;
  const answerBits = answerPhrases(item);
  if (answerBits.some((phrase) => phrase.length > 1 && containsPhrase(item.promptText, phrase))) return false;
  return true;
}
