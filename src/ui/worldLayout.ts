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

export const WORLD_W = 2880;
export const WORLD_H = 1620;

const REALM_BOSSES: Record<Realm, Point[]> = {
  Math: [
    { x: 1123, y: 713 },
    { x: 1584, y: 729 },
    { x: 2016, y: 794 },
    { x: 2563, y: 842 },
  ],
  Reading: [
    { x: 346, y: 713 },
    { x: 1094, y: 664 },
    { x: 1814, y: 697 },
    { x: 2506, y: 729 },
  ],
  Logic: [
    { x: 259, y: 632 },
    { x: 1008, y: 680 },
    { x: 1670, y: 632 },
    { x: 2477, y: 632 },
  ],
};

const TRAILS: Record<Realm, Point[]> = {
  Math: [
    { x: 225, y: 1553 }, { x: 270, y: 1350 }, { x: 315, y: 1170 }, { x: 394, y: 968 },
    { x: 473, y: 698 }, { x: 585, y: 563 }, { x: 720, y: 518 }, { x: 833, y: 608 },
    { x: 923, y: 765 }, { x: 1013, y: 878 }, { x: 1125, y: 911 }, { x: 1204, y: 1001 },
    { x: 1294, y: 1103 }, { x: 1395, y: 1148 }, { x: 1496, y: 1058 }, { x: 1586, y: 934 },
    { x: 1688, y: 1046 }, { x: 1800, y: 1148 }, { x: 1913, y: 1080 }, { x: 2025, y: 945 },
    { x: 2138, y: 1080 }, { x: 2250, y: 1148 }, { x: 2385, y: 1058 }, { x: 2498, y: 968 },
    { x: 2565, y: 900 }, { x: 2563, y: 842 },
  ],
  Reading: [
    { x: 225, y: 1463 }, { x: 270, y: 1260 }, { x: 338, y: 968 }, { x: 349, y: 1125 },
    { x: 394, y: 1226 }, { x: 495, y: 1204 }, { x: 585, y: 1181 }, { x: 698, y: 1114 },
    { x: 810, y: 1013 }, { x: 945, y: 968 }, { x: 1103, y: 911 }, { x: 1193, y: 1046 },
    { x: 1294, y: 1125 }, { x: 1440, y: 1046 }, { x: 1620, y: 968 }, { x: 1823, y: 911 },
    { x: 1924, y: 1046 }, { x: 2048, y: 1125 }, { x: 2205, y: 1058 }, { x: 2340, y: 990 },
    { x: 2453, y: 934 }, { x: 2520, y: 889 }, { x: 2506, y: 729 },
  ],
  Logic: [
    { x: 225, y: 1260 }, { x: 180, y: 1058 }, { x: 259, y: 821 }, { x: 315, y: 1013 },
    { x: 416, y: 1125 }, { x: 563, y: 1159 }, { x: 698, y: 1080 }, { x: 833, y: 945 },
    { x: 1013, y: 844 }, { x: 1103, y: 1024 }, { x: 1215, y: 1193 }, { x: 1350, y: 1260 },
    { x: 1508, y: 1215 }, { x: 1620, y: 1024 }, { x: 1676, y: 844 }, { x: 1778, y: 1046 },
    { x: 1901, y: 1193 }, { x: 2025, y: 1283 }, { x: 2160, y: 1136 }, { x: 2295, y: 968 },
    { x: 2475, y: 821 }, { x: 2477, y: 632 },
  ],
};

export const REALM_LABELS: { subject: Realm; text: string; x: number; y: number }[] = [
  { subject: "Reading", text: "Story Woods", x: 80, y: 80 },
  { subject: "Math", text: "Number Wilds", x: 80, y: 80 },
  { subject: "Logic", text: "Puzzle Peaks", x: 80, y: 80 },
];

export function bossPoints(subject: Realm): Point[] {
  return REALM_BOSSES[subject];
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
      p1: { x: p0.x + (p3.x - p0.x) * 0.35, y: p0.y + (p3.y - p0.y) * 0.2 },
      p2: { x: p0.x + (p3.x - p0.x) * 0.65, y: p0.y + (p3.y - p0.y) * 0.8 },
      p3,
    });
  }
  return curves;
}

export function realmPath(subject: Realm): Cubic[] {
  return polylineToCubics(TRAILS[subject]);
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
  const path = realmPath(subject);
  const size = Math.ceil(path.length / 4);
  return path.slice((quarter - 1) * size, quarter * size);
}

export function layoutUnitNodes(content: Content, subject?: Realm): UnitNode[] {
  const nodes: UnitNode[] = [];
  const placed = new Set<string>();
  const realms = subject ? [subject] : (["Reading", "Math", "Logic"] as Realm[]);
  for (const realm of realms) {
    const units = content.units.filter((unit) => unit.subject === realm).sort((a, b) => a.order - b.order);
    const path = realmPath(realm);
    units.forEach((unit, index) => {
      if (placed.has(unit.id)) return;
      placed.add(unit.id);
      const fraction = units.length === 1 ? 0.2 : 0.08 + (index / (units.length - 1)) * 0.78;
      const point = pointOnPath(path, fraction);
      const quarter = quarterUnits(content.units, 1).some((item) => item.id === unit.id) ? 1
        : quarterUnits(content.units, 2).some((item) => item.id === unit.id) ? 2
        : quarterUnits(content.units, 3).some((item) => item.id === unit.id) ? 3 : 4;
      nodes.push({ unitId: unit.id, title: unit.name, subject: realm, quarter, x: point.x, y: point.y });
    });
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
