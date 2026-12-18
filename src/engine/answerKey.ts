import type { Item } from "./items";

function tidy(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** One string for an answer, so 5 and "5" match and choice order does not matter. */
export function canonicalAnswer(item: Item): string {
  if (item.numericAnswer != null && Number.isFinite(item.numericAnswer)) return `n:${item.numericAnswer}`;
  if (item.sequence?.length) {
    const labels = item.sequence.map((id) => {
      const choice = item.choices.find((candidate) => candidate.id === id);
      const target = item.targets?.find((candidate) => candidate.id === id);
      return tidy(choice?.label ?? target?.label ?? id);
    });
    return `seq:${labels.join("|")}`;
  }
  if (item.correctIds.length > 0) {
    const labels = item.correctIds
      .map((id) => tidy(item.choices.find((choice) => choice.id === id)?.label ?? id))
      .sort();
    return `c:${labels.join("|")}`;
  }
  if (item.expectedPlacements) {
    const pairs = Object.entries(item.expectedPlacements)
      .map(([piece, slot]) => `${tidy(piece)}=${tidy(slot)}`)
      .sort();
    return `p:${pairs.join("|")}`;
  }
  return `id:${item.item_id}`;
}
