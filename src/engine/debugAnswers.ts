import type { Item, ResponseBody } from "./items";

/** A response the grader should accept. Used by tests and the practice helper. */
export function correctResponse(item: Item): ResponseBody {
  switch (item.answerType) {
    case "tap-choice":
      return { choice_id: item.correctIds[0] ?? "" };
    case "tap-multi":
      return { choice_ids: item.correctIds.slice() };
    case "tap-each":
      if (item.requiredCount != null) return { tap_order: (item.targets ?? []).slice(0, item.requiredCount).map((target) => target.id) };
      return { tap_order: item.sequence ? item.sequence.slice() : (item.targets ?? []).map((target) => target.id) };
    case "build-sentence":
      return { order: item.sequence ? item.sequence.slice() : [] };
    case "drag-order":
      return { order: item.sequence ? item.sequence.slice() : [] };
    case "drag-count": {
      if (item.countRule?.mode === "any-split") {
        const counts: Record<string, number> = {};
        (item.containers ?? []).forEach((bin, index) => {
          counts[bin.id] = index === 0 ? item.countRule!.total : 0;
        });
        return { counts };
      }
      return { counts: { ...(item.expectedCounts ?? {}) } };
    }
    case "match-pairs": {
      if (item.pairRule?.mode === "any-matching") {
        const pairs: [string, string][] = [];
        const count = Math.min(item.pairRule.leftIds.length, item.pairRule.rightIds.length);
        for (let index = 0; index < count; index++) pairs.push([item.pairRule.leftIds[index]!, item.pairRule.rightIds[index]!]);
        return { pairs };
      }
      return { pairs: (item.pairs ?? []).map((pair) => [pair.leftId, pair.rightId]) };
    }
    case "drag-to-slot":
      return { placements: { ...(item.expectedPlacements ?? {}) } };
    case "trace":
      return { strokes: (item.trace?.guides ?? []).map((stroke) => stroke.map((point) => [point[0] ?? 0, point[1] ?? 0])) };
    case "number-pad":
      return { value: String(item.numericAnswer ?? "") };
    default:
      return { choice_id: item.correctIds[0] ?? "" };
  }
}

export function wrongResponse(item: Item): ResponseBody {
  switch (item.answerType) {
    case "tap-choice":
      return { choice_id: item.choices.find((choice) => !item.correctIds.includes(choice.id))?.id ?? "nope" };
    case "tap-multi":
      return { choice_ids: [] };
    case "tap-each":
      if (item.requiredCount != null) {
        const ids = (item.targets ?? []).map((target) => target.id);
        return { tap_order: ids.slice(0, Math.max(0, item.requiredCount - 1)) };
      }
      return { tap_order: [] };
    case "build-sentence":
      return { order: item.sequence ? [...item.sequence].reverse() : [] };
    case "drag-order":
      return { order: item.sequence ? item.sequence.slice().reverse() : [] };
    case "drag-count": {
      const total = item.countRule?.total ?? 0;
      const id = item.containers?.[0]?.id ?? "plate";
      const counts: Record<string, number> = {};
      for (const bin of item.containers ?? []) counts[bin.id] = 0;
      counts[id] = Math.max(0, total - 1);
      return { counts };
    }
    case "match-pairs":
      return { pairs: [] };
    case "drag-to-slot":
      return { placements: {} };
    case "trace":
      return { strokes: [[[0, 0], [1, 1]]] };
    case "number-pad":
      return { value: String(((item.numericAnswer ?? 0) + 1) % 100) };
    default:
      return { choice_id: "nope" };
  }
}
