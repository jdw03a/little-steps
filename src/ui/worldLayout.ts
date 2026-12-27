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

export const WORLD_W = 1800;
export const WORLD_H = 1012;

const REALM_BOSSES: Record<Realm, Point[]> = {
  Math: [
    { x: 710, y: 461 },
    { x: 1273, y: 481 },
    { x: 1610, y: 503 },
    { x: 1626, y: 531 },
  ],
  Reading: [
    { x: 214, y: 461 },
    { x: 683, y: 419 },
    { x: 1133, y: 430 },
    { x: 1572, y: 495 },
  ],
  Logic: [
    { x: 162, y: 410 },
    { x: 630, y: 422 },
    { x: 1043, y: 405 },
    { x: 1552, y: 419 },
  ],
};

const TRAILS: Record<Realm, Point[]> = {
  Math: [
    { x: 157.5, y: 1000.8 }, { x: 158.9, y: 961.4 }, { x: 161.7, y: 922.0 }, { x: 165.9, y: 882.7 },
    { x: 174.4, y: 846.1 }, { x: 191.2, y: 815.2 }, { x: 216.6, y: 792.7 }, { x: 247.5, y: 778.7 },
    { x: 281.2, y: 767.4 }, { x: 317.8, y: 759.0 }, { x: 354.4, y: 750.6 }, { x: 390.9, y: 739.3 },
    { x: 421.9, y: 719.6 }, { x: 444.4, y: 688.7 }, { x: 461.2, y: 652.2 }, { x: 472.5, y: 612.8 },
    { x: 478.1, y: 573.5 }, { x: 475.3, y: 534.1 }, { x: 464.1, y: 494.8 }, { x: 450.0, y: 455.4 },
    { x: 441.6, y: 416.0 }, { x: 444.4, y: 376.7 }, { x: 458.4, y: 340.1 }, { x: 483.8, y: 309.2 },
    { x: 514.7, y: 283.9 }, { x: 551.2, y: 264.2 }, { x: 587.8, y: 253.0 }, { x: 624.4, y: 255.8 },
    { x: 655.3, y: 275.5 }, { x: 677.8, y: 306.4 }, { x: 694.7, y: 343.0 }, { x: 705.9, y: 382.3 },
    { x: 711.6, y: 424.5 }, { x: 714.4, y: 466.6 }, { x: 714.4, y: 508.8 }, { x: 717.2, y: 551.0 },
    { x: 722.8, y: 593.1 }, { x: 734.1, y: 632.5 }, { x: 756.6, y: 666.2 }, { x: 790.3, y: 688.7 },
    { x: 832.5, y: 702.8 }, { x: 877.5, y: 708.4 }, { x: 922.5, y: 705.6 }, { x: 967.5, y: 697.2 },
    { x: 1012.5, y: 694.3 }, { x: 1057.5, y: 700.0 }, { x: 1102.5, y: 708.4 }, { x: 1147.5, y: 702.8 },
    { x: 1186.9, y: 683.1 }, { x: 1220.6, y: 657.8 }, { x: 1248.8, y: 635.3 }, { x: 1271.2, y: 624.1 },
    { x: 1290.9, y: 640.9 }, { x: 1316.2, y: 666.2 }, { x: 1350.0, y: 688.7 }, { x: 1389.4, y: 702.8 },
    { x: 1431.6, y: 711.2 }, { x: 1473.8, y: 711.2 }, { x: 1513.1, y: 702.8 }, { x: 1546.9, y: 685.9 },
    { x: 1572.2, y: 660.6 }, { x: 1591.9, y: 632.5 }, { x: 1605.9, y: 601.6 }, { x: 1614.4, y: 570.7 },
    { x: 1617.2, y: 539.7 }, { x: 1620.0, y: 567.8 }, { x: 1628.4, y: 601.6 }, { x: 1639.7, y: 635.3 },
    { x: 1642.5, y: 669.0 }, { x: 1634.1, y: 700.0 }, { x: 1622.8, y: 671.9 }, { x: 1620.0, y: 635.3 },
    { x: 1622.8, y: 598.8 }, { x: 1625.6, y: 567.8 },
  ],
  Reading: [
    { x: 278.4, y: 1000.8 }, { x: 281.2, y: 961.4 }, { x: 281.2, y: 922.0 }, { x: 275.6, y: 882.7 },
    { x: 261.6, y: 846.1 }, { x: 239.1, y: 815.2 }, { x: 219.4, y: 787.1 }, { x: 216.6, y: 770.2 },
    { x: 241.9, y: 764.6 }, { x: 278.4, y: 761.8 }, { x: 317.8, y: 759.0 }, { x: 357.2, y: 756.2 },
    { x: 396.6, y: 753.4 }, { x: 435.9, y: 747.8 }, { x: 472.5, y: 736.5 }, { x: 500.6, y: 714.0 },
    { x: 520.3, y: 685.9 }, { x: 537.2, y: 657.8 }, { x: 559.7, y: 635.3 }, { x: 590.6, y: 621.3 },
    { x: 627.2, y: 612.8 }, { x: 666.6, y: 607.2 }, { x: 705.9, y: 607.2 }, { x: 742.5, y: 615.6 },
    { x: 776.2, y: 632.5 }, { x: 810.0, y: 649.4 }, { x: 846.6, y: 652.2 }, { x: 883.1, y: 638.1 },
    { x: 919.7, y: 621.3 }, { x: 959.1, y: 612.8 }, { x: 998.4, y: 610.0 }, { x: 1037.8, y: 612.8 },
    { x: 1077.2, y: 621.3 }, { x: 1116.6, y: 635.3 }, { x: 1155.9, y: 652.2 }, { x: 1195.3, y: 671.9 },
    { x: 1234.7, y: 691.5 }, { x: 1274.1, y: 705.6 }, { x: 1313.4, y: 711.2 }, { x: 1352.8, y: 705.6 },
    { x: 1392.2, y: 691.5 }, { x: 1428.8, y: 671.9 }, { x: 1462.5, y: 652.2 }, { x: 1496.2, y: 635.3 },
    { x: 1527.2, y: 624.1 }, { x: 1552.5, y: 615.6 }, { x: 1569.4, y: 604.4 }, { x: 1572.2, y: 567.8 },
    { x: 1572.2, y: 531.3 },
  ],
  Logic: [
    { x: 250.3, y: 747.8 }, { x: 227.8, y: 714.0 }, { x: 202.5, y: 677.5 }, { x: 180.0, y: 640.9 },
    { x: 165.9, y: 604.4 }, { x: 160.3, y: 567.8 }, { x: 160.3, y: 531.3 }, { x: 163.1, y: 494.8 },
    { x: 180.0, y: 483.5 }, { x: 219.4, y: 483.5 }, { x: 264.4, y: 486.3 }, { x: 309.4, y: 489.1 },
    { x: 354.4, y: 491.9 }, { x: 399.4, y: 494.8 }, { x: 444.4, y: 497.6 }, { x: 489.4, y: 500.4 },
    { x: 534.4, y: 500.4 }, { x: 579.4, y: 497.6 }, { x: 613.1, y: 489.1 }, { x: 635.6, y: 500.4 },
    { x: 649.7, y: 528.5 }, { x: 660.9, y: 562.2 }, { x: 683.4, y: 587.5 }, { x: 720.0, y: 573.5 },
    { x: 765.0, y: 545.4 }, { x: 815.6, y: 528.5 }, { x: 866.2, y: 522.9 }, { x: 916.9, y: 525.7 },
    { x: 967.5, y: 534.1 }, { x: 1009.7, y: 551.0 }, { x: 1040.6, y: 579.1 }, { x: 1060.3, y: 618.4 },
    { x: 1071.6, y: 660.6 }, { x: 1077.2, y: 702.8 }, { x: 1071.6, y: 744.9 }, { x: 1051.9, y: 781.5 },
    { x: 1018.1, y: 806.8 }, { x: 973.1, y: 823.7 }, { x: 922.5, y: 829.3 }, { x: 871.9, y: 823.7 },
    { x: 826.9, y: 806.8 }, { x: 790.3, y: 778.7 }, { x: 767.8, y: 742.1 }, { x: 759.4, y: 702.8 },
    { x: 767.8, y: 663.4 }, { x: 790.3, y: 626.9 }, { x: 824.1, y: 593.1 }, { x: 866.2, y: 565.0 },
    { x: 914.1, y: 542.5 }, { x: 964.7, y: 525.7 }, { x: 1012.5, y: 511.6 }, { x: 1043.4, y: 500.4 },
    { x: 1063.1, y: 522.9 }, { x: 1080.0, y: 562.2 }, { x: 1091.2, y: 604.4 }, { x: 1096.9, y: 646.6 },
    { x: 1094.1, y: 688.7 }, { x: 1082.8, y: 728.1 }, { x: 1094.1, y: 767.4 }, { x: 1130.6, y: 789.9 },
    { x: 1181.2, y: 801.2 }, { x: 1231.9, y: 798.4 }, { x: 1279.7, y: 781.5 }, { x: 1321.9, y: 753.4 },
    { x: 1358.4, y: 719.6 }, { x: 1392.2, y: 683.1 }, { x: 1425.9, y: 646.6 }, { x: 1459.7, y: 612.8 },
    { x: 1493.4, y: 581.9 }, { x: 1524.4, y: 553.8 }, { x: 1546.9, y: 525.7 }, { x: 1555.3, y: 494.8 },
    { x: 1552.5, y: 461.0 },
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
      p1: { x: p0.x + (p3.x - p0.x) / 3, y: p0.y + (p3.y - p0.y) / 3 },
      p2: { x: p0.x + (p3.x - p0.x) * 2 / 3, y: p0.y + (p3.y - p0.y) * 2 / 3 },
      p3,
    });
  }
  return curves;
}

export function realmPath(subject: Realm): Cubic[] {
  return polylineToCubics(TRAILS[subject]);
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
