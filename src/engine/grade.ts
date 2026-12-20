import type { Item, ResponseBody } from "./items";
import { evaluateTrace } from "./trace";

function choiceId(response: ResponseBody): string | null {
  return "choice_id" in response ? response.choice_id : null;
}

export const graders: Record<string, (item: Item, response: ResponseBody) => boolean> = {
  "tap-choice": (item, response) => {
    const id = choiceId(response);
    return !!id && item.correctIds.length === 1 && id === item.correctIds[0];
  },
  "tap-multi": (item, response) => {
    if (!("choice_ids" in response)) return false;
    const got = new Set(response.choice_ids);
    const expected = new Set(item.correctIds);
    if (got.size !== expected.size) return false;
    for (const id of expected) if (!got.has(id)) return false;
    return true;
  },
  "tap-each": (item, response) => {
    if (!("tap_order" in response)) return false;
    const order = response.tap_order;
    if (item.requiredCount != null) {
      const allowed = new Set((item.targets ?? []).map((target) => target.id));
      const got = new Set(order);
      if (got.size !== order.length || got.size !== item.requiredCount) return false;
      for (const id of got) if (!allowed.has(id)) return false;
      return true;
    }
    const ids = item.sequence ?? (item.targets ?? []).map((target) => target.id);
    if (item.orderMatters) return order.length === ids.length && order.every((id, index) => id === ids[index]);
    if (order.length !== ids.length) return false;
    const got = new Set(order);
    return got.size === ids.length && ids.every((id) => got.has(id));
  },
  "drag-order": (item, response) => {
    if (!("order" in response) || !item.sequence) return false;
    return response.order.length === item.sequence.length && response.order.every((id, index) => id === item.sequence![index]);
  },
  "drag-count": (item, response) => {
    if (!("counts" in response) || !item.countRule) return false;
    const counts = response.counts;
    if (item.countRule.mode === "any-split") {
      const sum = (item.containers ?? []).reduce((total, bin) => total + (counts[bin.id] ?? 0), 0);
      return sum === item.countRule.total && (item.containers ?? []).every((bin) => (counts[bin.id] ?? 0) >= 0);
    }
    return (item.containers ?? []).every((bin) => (counts[bin.id] ?? 0) === (item.expectedCounts?.[bin.id] ?? 0));
  },
  "match-pairs": (item, response) => {
    if (!("pairs" in response)) return false;
    if (item.pairRule?.mode === "any-matching") {
      const left = new Set<string>();
      const right = new Set<string>();
      for (const [a, b] of response.pairs) {
        if (!item.pairRule.leftIds.includes(a) || !item.pairRule.rightIds.includes(b)) return false;
        if (left.has(a) || right.has(b)) return false;
        left.add(a);
        right.add(b);
      }
      const need = Math.min(item.pairRule.leftIds.length, item.pairRule.rightIds.length);
      return response.pairs.length === need;
    }
    const got = response.pairs.map(([a, b]) => `${a}=>${b}`).sort();
    const expected = (item.pairs ?? []).map((pair) => `${pair.leftId}=>${pair.rightId}`).sort();
    return got.length === expected.length && got.every((value, index) => value === expected[index]);
  },
  "drag-to-slot": (item, response) => {
    if (!("placements" in response) || !item.expectedPlacements) return false;
    const expected = item.expectedPlacements;
    const keys = Object.keys(expected);
    if (Object.keys(response.placements).length !== keys.length) return false;
    return keys.every((key) => response.placements[key] === expected[key]);
  },
  "build-sentence": (item, response) => {
    if (!("order" in response) || !item.sequence) return false;
    return response.order.length === item.sequence.length && response.order.every((id, index) => id === item.sequence![index]);
  },
  "number-pad": (item, response) => {
    if (!("value" in response) || item.numericAnswer == null) return false;
    const text = response.value.trim();
    if (!/^\d+$/.test(text)) return false;
    return Number(text) === item.numericAnswer;
  },
  trace: (item, response) => {
    if (!("strokes" in response) || !item.trace) return false;
    const guides = item.trace.guides.map((stroke) => stroke.map((point) => [point[0] ?? 0, point[1] ?? 0] as [number, number]));
    const drawn = response.strokes.map((stroke) => stroke.map((point) => [point[0] ?? 0, point[1] ?? 0] as [number, number]));
    return evaluateTrace(guides, drawn).pass;
  },
  speech: () => false,
  "parent-mark": (item, response) => "mark" in response && response.mark === "right" && item.answerType === "parent-mark",
};

export function grade(item: Item, response: ResponseBody): boolean {
  const grader = graders[item.answerType];
  if (!grader) return false;
  return grader(item, response);
}
