import type { Content, LearningUnit } from "../content/types";
import { quarterUnits } from "../engine/quarters";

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
}

export const WORLD_W = 3400;
export const WORLD_H = 1900;

export const BOSS_POINTS: Point[] = [
  { x: 1080, y: 900 },
  { x: 1690, y: 860 },
  { x: 2300, y: 840 },
  { x: 2920, y: 820 },
];

const START: Record<Realm, Point> = {
  Reading: { x: 260, y: 430 },
  Math: { x: 280, y: 980 },
  Logic: { x: 280, y: 1480 },
};

const WAYPOINT_Y: Record<Realm, number[]> = {
  Reading: [360, 400, 350, 410],
  Math: [980, 940, 900, 880],
  Logic: [1500, 1460, 1520, 1470],
};

export const REALM_LABELS: { subject: Realm; text: string; x: number; y: number }[] = [
  { subject: "Reading", text: "Story Woods", x: 420, y: 250 },
  { subject: "Math", text: "Number Wilds", x: 420, y: 760 },
  { subject: "Logic", text: "Puzzle Peaks", x: 420, y: 1680 },
];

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

export function realmPath(subject: Realm): Cubic[] {
  const curves: Cubic[] = [];
  let from = START[subject];
  BOSS_POINTS.forEach((boss, index) => {
    const midX = (from.x + boss.x) / 2;
    const wayY = WAYPOINT_Y[subject][index] ?? boss.y;
    curves.push({
      p0: from,
      p1: { x: from.x + 140, y: wayY },
      p2: { x: midX, y: wayY },
      p3: { x: midX + 40, y: (wayY + boss.y) / 2 },
    });
    curves.push({
      p0: { x: midX + 40, y: (wayY + boss.y) / 2 },
      p1: { x: boss.x - 180, y: boss.y },
      p2: { x: boss.x - 70, y: boss.y },
      p3: boss,
    });
    from = boss;
  });
  return curves;
}

export function pathD(curves: Cubic[]): string {
  const first = curves[0]!;
  return `M ${first.p0.x} ${first.p0.y} ` + curves.map((curve) => `C ${curve.p1.x} ${curve.p1.y}, ${curve.p2.x} ${curve.p2.y}, ${curve.p3.x} ${curve.p3.y}`).join(" ");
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
  return realmPath(subject).slice((quarter - 1) * 2, quarter * 2);
}

export function layoutUnitNodes(content: Content): UnitNode[] {
  const nodes: UnitNode[] = [];
  const placed = new Set<string>();
  for (const subject of ["Reading", "Math", "Logic"] as Realm[]) {
    for (const quarter of [1, 2, 3, 4]) {
      const units = quarterUnits(content.units, quarter).filter((unit) => unit.subject === subject && !placed.has(unit.id));
      const segment = quarterSegment(subject, quarter);
      units.forEach((unit, index) => {
        placed.add(unit.id);
        const fraction = units.length === 1 ? 0.42 : 0.06 + (index / (units.length - 1)) * 0.78;
        const point = pointOnPath(segment, fraction);
        nodes.push({ unitId: unit.id, title: unit.name, subject, quarter, x: point.x, y: point.y });
      });
    }
  }
  return nodes;
}

export function nextPlayableModule(unit: LearningUnit, complete: Record<string, { complete?: boolean } | undefined>): string {
  return unit.modules.find((id) => !complete[id]?.complete) ?? unit.modules[0]!;
}

export function unitNodeState(
  unit: LearningUnit,
  openQuarter: boolean,
  unitIsOpen: boolean,
  modules: Record<string, { complete?: boolean } | undefined>,
): "locked" | "available" | "completed" {
  if (!openQuarter || !unitIsOpen) return "locked";
  if (unit.modules.every((id) => modules[id]?.complete)) return "completed";
  return "available";
}
