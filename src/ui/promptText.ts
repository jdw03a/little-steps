import { answerPhrases, containsPhrase, normalizeWords } from "../engine/visibleAnswer";
import type { Item } from "../engine/items";

function isAudioOnly(item: Item): boolean {
  return item.audioOnly === true || item.promptVisibility === "audio" || item.stimulus.props.hideWord === true;
}

/** True when a letter, digit, or longer answer appears as a whole token in the prompt. */
function promptGivesAnswer(item: Item): boolean {
  return answerPhrases(item).some((phrase) => {
    const token = normalizeWords(phrase);
    if (!token) return false;
    if (token.length === 1 && !/^[a-z0-9]$/.test(token)) return false;
    return containsPhrase(item.promptText, phrase);
  });
}

/** Show the question on screen unless prompts are off or the words would give the answer away. */
export function showPromptText(item: Item, enabled: boolean): boolean {
  if (isAudioOnly(item)) return false;
  if (!enabled) return item.promptVisibility === "stem" || item.promptVisibility === "print";
  if (item.promptVisibility === "stem" || item.promptVisibility === "print") return true;
  if (promptGivesAnswer(item)) return false;
  return true;
}
