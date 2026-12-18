import type { Content, MasteryRules } from "../content/types";
import type { PlannedItem, Profile } from "../model/types";
import { canonicalAnswer } from "./answerKey";
import { generateItem } from "./generate";
import { mulberry32, shuffle, type Rng } from "./rng";

export function sequenceAnswers(keys: string[], count: number, noConsecutive: boolean): string[] {
  const unique = Array.from(new Set(keys));
  if (unique.length === 0 || count <= 0) return [];
  const goal = new Map<string, number>();
  const base = Math.floor(count / unique.length);
  let extra = count % unique.length;
  for (const key of unique) {
    goal.set(key, base + (extra > 0 ? 1 : 0));
    if (extra > 0) extra -= 1;
  }
  const maxRun = unique.length === 2 ? 2 : 1;
  const out: string[] = [];
  while (out.length < count) {
    const last = out[out.length - 1];
    let run = 0;
    for (let index = out.length - 1; index >= 0 && out[index] === last; index -= 1) run += 1;
    let choices = unique.filter((key) => (goal.get(key) ?? 0) > 0);
    if (noConsecutive && last && run >= maxRun) {
      const other = choices.filter((key) => key !== last);
      if (other.length > 0) choices = other;
    }
    const strict = unique.length === 2 && out.length >= 4 && out.every((key, index) => index === 0 || key !== out[index - 1]);
    if (noConsecutive && strict && last && choices.includes(last) && run < maxRun) choices = [last];
    choices.sort((a, b) => (goal.get(b) ?? 0) - (goal.get(a) ?? 0) || a.localeCompare(b));
    const pick = choices[0] ?? unique[0]!;
    goal.set(pick, (goal.get(pick) ?? 1) - 1);
    out.push(pick);
  }
  return out;
}

/** A new salt for each play, so the same module does not repeat one fixed list. */
export function sessionSalt(base: string): string {
  return `${base}#${Date.now().toString(36)}#${Math.random().toString(36).slice(2)}`;
}

function saltRng(salt: string): Rng {
  const mixed = salt.split("").reduce((sum, char) => (Math.imul(sum, 33) + char.charCodeAt(0)) >>> 0, 7);
  return mulberry32(mixed || 1);
}

/** The number a question is about, when the answer is one number or an ordered list of numbers. */
export function numericFocus(key: string): number | null {
  if (key.startsWith("n:") || key.startsWith("c:")) {
    const body = key.slice(2);
    return /^-?\d+$/.test(body) ? Number(body) : null;
  }
  if (key.startsWith("seq:")) {
    const first = key.slice(4).split("|")[0] ?? "";
    const match = first.match(/-?\d+/);
    return match ? Number(match[0]) : null;
  }
  return null;
}

export function hasNumberRun(keys: string[]): boolean {
  const values = keys.map(numericFocus);
  for (let index = 2; index < values.length; index += 1) {
    const a = values[index - 2];
    const b = values[index - 1];
    const c = values[index];
    if (a == null || b == null || c == null) continue;
    if (b - a === c - b && a !== b) return true;
  }
  return false;
}

function orderProblems(keys: string[], noConsecutive: boolean): number {
  const unique = new Set(keys);
  const maxRun = !noConsecutive ? keys.length : unique.size === 2 ? 2 : 1;
  let score = 0;
  for (let index = 2; index < keys.length; index += 1) {
    const a = numericFocus(keys[index - 2]!);
    const b = numericFocus(keys[index - 1]!);
    const c = numericFocus(keys[index]!);
    if (a != null && b != null && c != null && b - a === c - b && a !== b) score += 1;
  }
  if (noConsecutive) {
    let run = 1;
    for (let index = 1; index < keys.length; index += 1) {
      run = keys[index] === keys[index - 1] ? run + 1 : 1;
      if (run > maxRun) score += 3;
    }
    if (unique.size === 2 && keys.length >= 4 && keys.every((key, index) => index === 0 || key !== keys[index - 1])) score += 2;
  }
  return score;
}

function weaveNumbers(keys: string[]): string[] | null {
  if (keys.some((key) => numericFocus(key) == null)) return null;
  const sorted = keys.slice().sort((a, b) => numericFocus(a)! - numericFocus(b)! || a.localeCompare(b));
  const out: string[] = [];
  let low = 0;
  let high = sorted.length - 1;
  while (low <= high) {
    out.push(sorted[high]!);
    if (low !== high) out.push(sorted[low]!);
    high -= 1;
    low += 1;
  }
  return out;
}

/** Shuffle a question list without walking up or down the number line, when the pool allows it. */
export function mixAnswerOrder(keys: string[], rng: Rng, noConsecutive: boolean): string[] {
  if (keys.length < 3) return keys.slice();
  let best = weaveNumbers(keys) ?? shuffle(rng, keys);
  let bestScore = orderProblems(best, noConsecutive);
  for (let restart = 0; restart < 16 && bestScore > 0; restart += 1) {
    let out = shuffle(rng, keys);
    for (let guard = 0; guard < 24 && orderProblems(out, noConsecutive) > 0; guard += 1) {
      const score = orderProblems(out, noConsecutive);
      let improved = false;
      for (let i = 0; i < out.length && !improved; i += 1) {
        for (let j = i + 1; j < out.length; j += 1) {
          const trial = out.slice();
          const swap = trial[i]!;
          trial[i] = trial[j]!;
          trial[j] = swap;
          if (orderProblems(trial, noConsecutive) < score) {
            out = trial;
            improved = true;
            break;
          }
        }
      }
      if (!improved) break;
    }
    const score = orderProblems(out, noConsecutive);
    if (score < bestScore) {
      best = out;
      bestScore = score;
    }
  }
  return best;
}

function sample(content: Content, profile: Profile, planned: PlannedItem, seed: number) {
  return generateItem(
    content,
    profile,
    { skillId: planned.skill_id, tier: planned.tier, easier: planned.easier, templateId: planned.template_id, challenge: planned.reason === "challenge", slot: planned.slot },
    seed,
  );
}

/** Pick seeds so a question set repeats an answer only when the pool is smaller than the set. */
export function sealQueue(content: Content, profile: Profile, queue: PlannedItem[], rules: MasteryRules, salt: string): PlannedItem[] {
  const variety = rules.variety;
  if (!variety?.distinctAnswersPerSet && !variety?.noConsecutiveSameAnswer) return queue;
  const out: PlannedItem[] = [];
  let index = 0;
  while (index < queue.length) {
    const start = queue[index]!;
    if (start.reason === "challenge") {
      out.push(start);
      index += 1;
      continue;
    }
    let end = index + 1;
    while (
      end < queue.length &&
      queue[end]!.reason !== "challenge" &&
      queue[end]!.skill_id === start.skill_id &&
      queue[end]!.template_id === start.template_id
    ) {
      end += 1;
    }
    const group = queue.slice(index, end);
    const found = new Map<string, number[]>();
    const offset = salt.split("").reduce((sum, char) => (sum * 33 + char.charCodeAt(0)) % 100000, 0);
    for (let seed = 1; seed <= 80; seed += 1) {
      if (found.size >= group.length && Array.from(found.values()).every((seeds) => seeds.length >= 4)) break;
      try {
        const key = canonicalAnswer(sample(content, profile, start, seed + offset));
        const list = found.get(key) ?? [];
        if (list.length < 4) list.push(seed + offset);
        found.set(key, list);
      } catch {
        /* skip a seed the generator cannot build */
      }
    }
    const rng = saltRng(`${salt}:${start.skill_id}:${start.template_id ?? ""}:${index}`);
    const keys = shuffle(rng, Array.from(found.keys()));
    const noConsecutive = variety.noConsecutiveSameAnswer !== false;
    const chosen =
      variety.distinctAnswersPerSet && keys.length >= group.length
        ? keys.slice(0, group.length)
        : sequenceAnswers(keys.length ? keys : ["only"], group.length, noConsecutive);
    const order = mixAnswerOrder(chosen, rng, noConsecutive);
    const used = new Map<string, number>();
    const drafts = group.map((planned, slot) => {
      const key = order[slot] ?? keys[0] ?? "only";
      const seeds = found.get(key) ?? [slot + 1];
      const pick = seeds[(used.get(key) ?? 0) % seeds.length]!;
      used.set(key, (used.get(key) ?? 0) + 1);
      return { ...planned, seed: pick };
    });
    const seen = new Set<string>();
    const placed: PlannedItem[] = [];
    for (const planned of drafts) {
      let key = "";
      try {
        key = canonicalAnswer(sample(content, profile, planned, planned.seed ?? 1));
      } catch {
        key = "";
      }
      if (key && !seen.has(key)) {
        seen.add(key);
        placed.push(planned);
        continue;
      }
      let replaced = false;
      const seedOrder = shuffle(rng, Array.from({ length: 80 }, (_, step) => step + 1));
      for (const seed of seedOrder) {
        const actual = seed + offset;
        try {
          const candidate = canonicalAnswer(sample(content, profile, planned, actual));
          if (!seen.has(candidate)) {
            seen.add(candidate);
            placed.push({ ...planned, seed: actual });
            replaced = true;
            break;
          }
        } catch {
          /* keep looking */
        }
      }
      if (!replaced) {
        if (key) seen.add(key);
        placed.push(planned);
      }
    }
    const keyOf = (planned: PlannedItem) => {
      try {
        return canonicalAnswer(sample(content, profile, planned, planned.seed ?? 1));
      } catch {
        return "";
      }
    };
    let answerKeys = placed.map(keyOf);
    const baseDupes = answerKeys.length - new Set(answerKeys).size;
    const scoreOf = (list: string[]) => orderProblems(list, noConsecutive) + Math.max(0, list.length - new Set(list).size - baseDupes) * 5;
    for (let guard = 0; guard < 30 && scoreOf(answerKeys) > 0; guard += 1) {
      const score = scoreOf(answerKeys);
      let improved = false;
      for (let i = 0; i < placed.length && !improved; i += 1) {
        for (let j = i + 1; j < placed.length; j += 1) {
          const left = placed[i]!.seed;
          const right = placed[j]!.seed;
          placed[i]!.seed = right;
          placed[j]!.seed = left;
          const next = placed.map(keyOf);
          if (scoreOf(next) < score) {
            answerKeys = next;
            improved = true;
            break;
          }
          placed[i]!.seed = left;
          placed[j]!.seed = right;
        }
      }
      if (!improved) break;
    }
    out.push(...placed);
    index = end;
  }
  return out;
}
