export type TracePoint = [number, number];

/** Kid-friendly rules for a laptop trackpad or a finger. */
export const TRACE_RULES = {
  coverage: 0.8,
  strokeCoverage: 0.75,
  digitCoverage: 0.8,
  onPath: 0.68,
  maxLengthRatio: 3,
  radiusRatio: 0.145,
  minBox: 90,
  spacing: 8,
  minDrawn: 12,
};

export interface TraceCheckpoint {
  x: number;
  y: number;
  stroke: number;
  digit: number;
  hit: boolean;
}

export interface TraceResult {
  pass: boolean;
  coverage: number;
  onPath: number;
  lengthRatio: number;
  radius: number;
  checkpoints: TraceCheckpoint[];
}

function dist(a: TracePoint, b: TracePoint): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function distToSegment(point: TracePoint, a: TracePoint, b: TracePoint): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(point, a);
  const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / len2));
  return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy));
}

function distToGuides(point: TracePoint, guides: TracePoint[][]): number {
  let best = Infinity;
  for (const stroke of guides) {
    if (stroke.length === 0) continue;
    if (stroke.length === 1) {
      best = Math.min(best, dist(point, stroke[0]!));
      continue;
    }
    for (let index = 1; index < stroke.length; index += 1) {
      best = Math.min(best, distToSegment(point, stroke[index - 1]!, stroke[index]!));
    }
  }
  return best;
}

function polylineLength(strokes: TracePoint[][]): number {
  let total = 0;
  for (const stroke of strokes) {
    for (let index = 1; index < stroke.length; index += 1) total += dist(stroke[index - 1]!, stroke[index]!);
  }
  return total;
}

/** Evenly spaced points along a stroke, including the end. */
export function sampleStroke(stroke: TracePoint[], spacing: number): TracePoint[] {
  if (stroke.length === 0) return [];
  const out: TracePoint[] = [[stroke[0]![0], stroke[0]![1]]];
  let pending = spacing;
  for (let index = 1; index < stroke.length; index += 1) {
    const a = stroke[index - 1]!;
    const b = stroke[index]!;
    const length = dist(a, b);
    if (length === 0) continue;
    let walked = 0;
    while (walked + pending <= length + 0.0001) {
      walked += pending;
      const t = Math.min(1, walked / length);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      pending = spacing;
    }
    pending -= length - walked;
  }
  const last = stroke[stroke.length - 1]!;
  const prev = out[out.length - 1]!;
  if (dist(prev, last) > spacing * 0.35) out.push([last[0], last[1]]);
  return out;
}

export function corridorRadius(guides: TracePoint[][]): number {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const stroke of guides) {
    for (const [x, y] of stroke) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  if (!Number.isFinite(minX)) return TRACE_RULES.minBox * TRACE_RULES.radiusRatio;
  const span = Math.max(maxX - minX, maxY - minY, TRACE_RULES.minBox);
  return span * TRACE_RULES.radiusRatio;
}

function lengthInside(strokes: TracePoint[][], guides: TracePoint[][], radius: number): { inside: number; total: number } {
  let inside = 0;
  let total = 0;
  for (const stroke of strokes) {
    for (let index = 1; index < stroke.length; index += 1) {
      const a = stroke[index - 1]!;
      const b = stroke[index]!;
      const length = dist(a, b);
      if (length === 0) continue;
      const steps = Math.max(1, Math.ceil(length / 4));
      const piece = length / steps;
      for (let step = 0; step < steps; step += 1) {
        const t = (step + 0.5) / steps;
        const point: TracePoint = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        total += piece;
        if (distToGuides(point, guides) <= radius) inside += piece;
      }
    }
  }
  return { inside, total };
}

/**
 * A trace passes when the child covers every digit's guide and most of the ink stays in the corridor.
 * A scribble that only sprays the canvas, or a trace of just one digit, does not pass.
 */
export function evaluateTrace(guides: TracePoint[][], strokes: TracePoint[][]): TraceResult {
  const radius = corridorRadius(guides);
  const checkpoints: TraceCheckpoint[] = [];
  guides.forEach((stroke, strokeIndex) => {
    const digit = stroke.length ? Math.max(0, Math.floor(stroke[0]![0] / 110)) : 0;
    for (const point of sampleStroke(stroke, TRACE_RULES.spacing)) {
      checkpoints.push({
        x: point[0],
        y: point[1],
        stroke: strokeIndex,
        digit,
        hit: distToGuides(point, strokes) <= radius,
      });
    }
  });
  const hitCount = checkpoints.filter((point) => point.hit).length;
  const coverage = checkpoints.length === 0 ? 0 : hitCount / checkpoints.length;
  const guideLength = polylineLength(guides);
  const measured = lengthInside(strokes, guides, radius);
  const onPath = measured.total === 0 ? 0 : measured.inside / measured.total;
  const lengthRatio = guideLength === 0 ? Infinity : measured.total / guideLength;
  const digits = new Set(checkpoints.map((point) => point.digit));
  const digitCoverages = [...digits].map((digit) => {
    const mine = checkpoints.filter((point) => point.digit === digit);
    return mine.length === 0 ? 0 : mine.filter((point) => point.hit).length / mine.length;
  });
  const strokeIds = new Set(checkpoints.map((point) => point.stroke));
  const strokeCoverages = [...strokeIds].map((stroke) => {
    const mine = checkpoints.filter((point) => point.stroke === stroke);
    return mine.length === 0 ? 0 : mine.filter((point) => point.hit).length / mine.length;
  });
  const pass =
    checkpoints.length > 0 &&
    measured.total >= TRACE_RULES.minDrawn &&
    lengthRatio <= TRACE_RULES.maxLengthRatio &&
    coverage >= TRACE_RULES.coverage &&
    onPath >= TRACE_RULES.onPath &&
    digitCoverages.every((value) => value >= TRACE_RULES.digitCoverage) &&
    strokeCoverages.every((value) => value >= TRACE_RULES.strokeCoverage);
  return { pass, coverage, onPath, lengthRatio, radius, checkpoints };
}
