import type { Content, LearningUnit } from "../content/types";
import { quarterUnits } from "../engine/quarters";
import verifiedPaths from "./verified-paths.json";

export type Realm = "Math" | "Reading" | "Logic";

export interface Point {
  x: number;
  y: number;
}

export interface Cubic {
  p0: Point;
  p1: Point;
  p2: Point;
  p3: Point;
}

export interface UnitNode {
  unitId: string;
  title: string;
  subject: Realm;
  quarter: number;
  x: number;
  y: number;
  nx: number;
  ny: number;
}

interface RealmTrail {
  subject: Realm;
  polyline_px: Point[];
  polyline_norm: Point[];
  t_start: number;
  t_end: number;
  sample_nodes_px: Point[];
  bosses_px: Point[];
  bosses_norm: Point[];
}

export const WORLD_W = verifiedPaths.canvas.width;
export const WORLD_H = verifiedPaths.canvas.height;

const REALM_KEYS: Record<Realm, keyof typeof verifiedPaths.realms> = {
  Math: "number-wilds",
  Reading: "story-woods",
  Logic: "puzzle-peaks",
};

function trailFor(subject: Realm): RealmTrail {
  return verifiedPaths.realms[REALM_KEYS[subject]] as RealmTrail;
}

export const REALM_LABELS: { subject: Realm; text: string; x: number; y: number }[] = [
  { subject: "Reading", text: "Story Woods", x: 80, y: 80 },
  { subject: "Math", text: "Number Wilds", x: 80, y: 80 },
  { subject: "Logic", text: "Puzzle Peaks", x: 80, y: 80 },
];

export function bossPoints(subject: Realm): Point[] {
  return trailFor(subject).bosses_norm.map((point) => ({ x: point.x * WORLD_W, y: point.y * WORLD_H }));
}

export function bossNormPoints(subject: Realm): Point[] {
  return trailFor(subject).bosses_norm;
}

export function realmArtUrl(subject: Realm, base = import.meta.env.BASE_URL): string {
  const file = subject === "Math" ? "realm-number-wilds-bg.jpg" : subject === "Reading" ? "realm-story-woods-bg.jpg" : "realm-puzzle-peaks-bg.jpg";
  const prefix = base.endsWith("/") ? base : `${base}/`;
  return `${prefix}art/maps/${file}`;
}

export function mapArtUrl(file: string, base = import.meta.env.BASE_URL): string {
  const prefix = base.endsWith("/") ? base : `${base}/`;
  return `${prefix}art/map/${file}`;
}

export function launchView(): "profiles" {
  return "profiles";
}

export function hubRealm(plaque: "story-woods" | "puzzle-peaks" | "number-wilds"): Realm {
  if (plaque === "story-woods") return "Reading";
  if (plaque === "puzzle-peaks") return "Logic";
  return "Math";
}

function polylineToCubics(points: Point[]): Cubic[] {
  const curves: Cubic[] = [];
  for (let index = 0; index < points.length - 1; index++) {
    const p0 = points[index]!;
    const p3 = points[index + 1]!;
    curves.push({
      p0,
      p1: { x: p0.x + (p3.x - p0.x) / 3, y: p0.y + (p3.y - p0.y) / 3 },
      p2: { x: p0.x + (p3.x - p0.x) * 2 / 3, y: p0.y + (p3.y - p0.y) * 2 / 3 },
      p3,
    });
  }
  return curves;
}

export function realmPolyline(subject: Realm): Point[] {
  return trailFor(subject).polyline_px;
}

export function realmPath(subject: Realm): Cubic[] {
  return polylineToCubics(realmPolyline(subject));
}

function polylineLengths(points: Point[]): { lengths: number[]; total: number } {
  const lengths: number[] = [];
  let total = 0;
  for (let index = 1; index < points.length; index++) {
    const prev = points[index - 1]!;
    const point = points[index]!;
    const length = Math.hypot(point.x - prev.x, point.y - prev.y);
    lengths.push(length);
    total += length;
  }
  return { lengths, total };
}

/** Point at a 0–1 fraction of the painted polyline's arc length. */
export function pointOnPolyline(points: Point[], fraction: number): Point {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return points[0]!;
  const { lengths, total } = polylineLengths(points);
  let remaining = Math.max(0, Math.min(1, fraction)) * total;
  for (let index = 0; index < lengths.length; index++) {
    const length = lengths[index]!;
    if (remaining > length && index < lengths.length - 1) {
      remaining -= length;
      continue;
    }
    const start = points[index]!;
    const end = points[index + 1]!;
    const local = length === 0 ? 0 : remaining / length;
    return { x: start.x + (end.x - start.x) * local, y: start.y + (end.y - start.y) * local };
  }
  return points[points.length - 1]!;
}

export function nearestFraction(points: Point[], target: Point): number {
  const { lengths, total } = polylineLengths(points);
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  let walked = 0;
  for (let index = 0; index < lengths.length; index++) {
    const start = points[index]!;
    const end = points[index + 1]!;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const span = dx * dx + dy * dy;
    const local = span === 0 ? 0 : Math.max(0, Math.min(1, ((target.x - start.x) * dx + (target.y - start.y) * dy) / span));
    const point = { x: start.x + dx * local, y: start.y + dy * local };
    const dist = Math.hypot(target.x - point.x, target.y - point.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = total === 0 ? 0 : (walked + lengths[index]! * local) / total;
    }
    walked += lengths[index]!;
  }
  return best;
}

export function pathNormal(subject: Realm, point: Point): Point {
  const points = realmPolyline(subject);
  const t = nearestFraction(points, point);
  const before = pointOnPolyline(points, Math.max(0, t - 0.01));
  const after = pointOnPolyline(points, Math.min(1, t + 0.01));
  const dx = after.x - before.x;
  const dy = after.y - before.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: -dy / length, y: dx / length };
}

/** Stand beside the path point so the sprite stays on the cobbles and clear of the node. */
export function standBesidePath(subject: Realm, point: Point, side: 1 | -1, distance = 70): Point {
  const normal = pathNormal(subject, point);
  return {
    x: Math.max(36, Math.min(WORLD_W - 36, point.x + normal.x * distance * side)),
    y: Math.max(36, Math.min(WORLD_H - 8, point.y + normal.y * distance * side)),
  };
}

/** Points along the painted path from one spot to another, following curves and bridges. */
export function walkRoute(subject: Realm, from: Point, to: Point): Point[] {
  const points = realmPolyline(subject);
  const startT = nearestFraction(points, from);
  const endT = nearestFraction(points, to);
  const samples = Math.max(8, Math.ceil(Math.abs(endT - startT) * 80));
  const route: Point[] = [];
  for (let step = 0; step <= samples; step++) {
    const t = startT + (endT - startT) * (step / samples);
    route.push(pointOnPolyline(points, t));
  }
  return route;
}

function cubicPoint(curve: Cubic, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * u * curve.p0.x + 3 * u * u * t * curve.p1.x + 3 * u * t * t * curve.p2.x + t * t * t * curve.p3.x,
    y: u * u * u * curve.p0.y + 3 * u * u * t * curve.p1.y + 3 * u * t * t * curve.p2.y + t * t * t * curve.p3.y,
  };
}

function curveLength(curve: Cubic): number {
  let length = 0;
  let prev = curve.p0;
  for (let step = 1; step <= 24; step++) {
    const point = cubicPoint(curve, step / 24);
    length += Math.hypot(point.x - prev.x, point.y - prev.y);
    prev = point;
  }
  return length;
}

/** Point at a 0–1 fraction of the path's approximate arc length. */
export function pointOnPath(curves: Cubic[], fraction: number): Point {
  const lengths = curves.map(curveLength);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let remaining = Math.max(0, Math.min(1, fraction)) * total;
  for (let index = 0; index < curves.length; index++) {
    const length = lengths[index]!;
    if (remaining > length && index < curves.length - 1) {
      remaining -= length;
      continue;
    }
    const curve = curves[index]!;
    let walked = 0;
    let prev = curve.p0;
    for (let step = 1; step <= 24; step++) {
      const point = cubicPoint(curve, step / 24);
      const piece = Math.hypot(point.x - prev.x, point.y - prev.y);
      if (walked + piece >= remaining || step === 24) {
        const local = piece === 0 ? 0 : (remaining - walked) / piece;
        return { x: prev.x + (point.x - prev.x) * local, y: prev.y + (point.y - prev.y) * local };
      }
      walked += piece;
      prev = point;
    }
  }
  return curves[curves.length - 1]!.p3;
}

export function quarterSegment(subject: Realm, quarter: number): Cubic[] {
  const path = realmPath(subject);
  const size = Math.ceil(path.length / 4);
  return path.slice((quarter - 1) * size, quarter * size);
}

function withNorm(point: Point): Point & { nx: number; ny: number } {
  return { x: point.x, y: point.y, nx: point.x / WORLD_W, ny: point.y / WORLD_H };
}

/** Sample nodes when the unit count matches the approved preview; otherwise space units by arc length. */
export function trailStops(subject: Realm, count: number): Array<Point & { nx: number; ny: number }> {
  const trail = trailFor(subject);
  if (count === trail.sample_nodes_px.length) return trail.sample_nodes_px.map(withNorm);
  const stops: Array<Point & { nx: number; ny: number }> = [];
  for (let index = 0; index < count; index++) {
    const fraction = count === 1 ? (trail.t_start + trail.t_end) / 2 : trail.t_start + (index / (count - 1)) * (trail.t_end - trail.t_start);
    stops.push(withNorm(pointOnPolyline(trail.polyline_px, fraction)));
  }
  return stops;
}

export function layoutUnitNodes(content: Content, subject?: Realm): UnitNode[] {
  const nodes: UnitNode[] = [];
  const placed = new Set<string>();
  const realms = subject ? [subject] : (["Reading", "Math", "Logic"] as Realm[]);
  for (const realm of realms) {
    const units = content.units.filter((unit) => unit.subject === realm).sort((a, b) => a.order - b.order);
    const stops = trailStops(realm, units.length);
    units.forEach((unit, index) => {
      if (placed.has(unit.id)) return;
      placed.add(unit.id);
      const point = stops[index] ?? stops[stops.length - 1]!;
      const quarter = quarterUnits(content.units, 1).some((item) => item.id === unit.id) ? 1
        : quarterUnits(content.units, 2).some((item) => item.id === unit.id) ? 2
        : quarterUnits(content.units, 3).some((item) => item.id === unit.id) ? 3 : 4;
      nodes.push({ unitId: unit.id, title: unit.name, subject: realm, quarter, x: point.x, y: point.y, nx: point.nx, ny: point.ny });
    });
  }
  return nodes;
}

export function nextPlayableModule(unit: LearningUnit, complete: Record<string, { complete?: boolean } | undefined>): string {
  return unit.modules.find((id) => !complete[id]?.complete) ?? unit.modules[0]!;
}

export function unitNodeState(
  _unit: LearningUnit,
  openQuarter: boolean,
  unitIsOpen: boolean,
  passed: boolean,
): "locked" | "available" | "completed" {
  if (!openQuarter || !unitIsOpen) return "locked";
  if (passed) return "completed";
  return "available";
}
