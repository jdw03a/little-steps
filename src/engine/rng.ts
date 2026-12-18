export interface Rng {
  next(): number;
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
}

/** Deterministic generator. The same seed always rebuilds the same item. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(min: number, max: number) {
      if (max < min) return min;
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(items) {
      if (items.length === 0) throw new Error("Cannot pick from an empty list");
      return items[Math.floor(next() * items.length)]!;
    },
  };
}

/** Shuffle, then swap the first two if the result is still the original order. */
export function shuffleOutOfOrder<T>(rng: Rng, items: readonly T[], key: (item: T) => string): T[] {
  if (items.length < 2) return items.slice();
  const original = items.map(key).join("|");
  let mixed = shuffle(rng, items);
  for (let guard = 0; mixed.map(key).join("|") === original && guard < 6; guard += 1) mixed = shuffle(rng, items);
  if (mixed.map(key).join("|") === original) {
    const swapped = mixed.slice();
    const first = swapped[0]!;
    swapped[0] = swapped[1]!;
    swapped[1] = first;
    return swapped;
  }
  return mixed;
}

export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export function hashSeed(parts: (string | number)[]): number {
  let h = 2166136261;
  const text = parts.join("|");
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
