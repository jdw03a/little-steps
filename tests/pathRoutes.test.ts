import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import {
  WORLD_H,
  WORLD_W,
  bossPoints,
  layoutUnitNodes,
  nearestFraction,
  pointOnPolyline,
  realmPolyline,
  standBesidePath,
  trailStops,
  walkRoute,
} from "../src/ui/worldLayout";
import verifiedPaths from "../src/ui/verified-paths.json";

const content = loadContent();

describe("approved cobblestone routes", () => {
  it("places every current unit on the approved sample nodes and dungeon medallions", () => {
    expect(WORLD_W).toBe(1800);
    expect(WORLD_H).toBe(1012);
    const expected = {
      Math: verifiedPaths.realms["number-wilds"],
      Reading: verifiedPaths.realms["story-woods"],
      Logic: verifiedPaths.realms["puzzle-peaks"],
    } as const;
    for (const subject of ["Math", "Reading", "Logic"] as const) {
      const nodes = layoutUnitNodes(content, subject);
      const sample = expected[subject].sample_nodes_px;
      expect(nodes).toHaveLength(sample.length);
      nodes.forEach((node, index) => {
        expect(node.x).toBeCloseTo(sample[index]!.x, 5);
        expect(node.y).toBeCloseTo(sample[index]!.y, 5);
        expect(node.nx).toBeCloseTo(sample[index]!.x / WORLD_W, 5);
        expect(node.ny).toBeCloseTo(sample[index]!.y / WORLD_H, 5);
      });
      const bosses = bossPoints(subject);
      expected[subject].bosses_px.forEach((boss, index) => {
        expect(bosses[index]!.x).toBeCloseTo(boss.x, 0);
        expect(bosses[index]!.y).toBeCloseTo(boss.y, 0);
      });
    }
  });

  it("redistributes a changed unit count by arc length between t_start and t_end", () => {
    const stops = trailStops("Reading", 5);
    expect(stops).toHaveLength(5);
    const trail = verifiedPaths.realms["story-woods"];
    const first = pointOnPolyline(trail.polyline_px, trail.t_start);
    const last = pointOnPolyline(trail.polyline_px, trail.t_end);
    expect(stops[0]!.x).toBeCloseTo(first.x, 4);
    expect(stops[0]!.y).toBeCloseTo(first.y, 4);
    expect(stops[4]!.x).toBeCloseTo(last.x, 4);
    expect(stops[4]!.y).toBeCloseTo(last.y, 4);
    for (const stop of stops) {
      const nearest = pointOnPolyline(trail.polyline_px, nearestFraction(trail.polyline_px, stop));
      expect(Math.hypot(stop.x - nearest.x, stop.y - nearest.y)).toBeLessThan(1);
    }
  });

  it("walks the hero along the painted polyline instead of a straight cut", () => {
    const nodes = layoutUnitNodes(content, "Math");
    const route = walkRoute("Math", nodes[0]!, nodes[3]!);
    expect(route.length).toBeGreaterThan(4);
    const polyline = realmPolyline("Math");
    for (const point of route) {
      const nearest = pointOnPolyline(polyline, nearestFraction(polyline, point));
      expect(Math.hypot(point.x - nearest.x, point.y - nearest.y)).toBeLessThan(1.5);
    }
    const straight = Math.hypot(nodes[3]!.x - nodes[0]!.x, nodes[3]!.y - nodes[0]!.y);
    const walked = route.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - route[index]!.x, point.y - route[index]!.y), 0);
    expect(walked).toBeGreaterThan(straight);
  });

  it("stands the hero beside the path so the feet stay on the cobbles", () => {
    const node = layoutUnitNodes(content, "Math")[0]!;
    const stand = standBesidePath("Math", node, 1);
    const nearest = pointOnPolyline(realmPolyline("Math"), nearestFraction(realmPolyline("Math"), stand));
    expect(Math.hypot(stand.x - node.x, stand.y - node.y)).toBeGreaterThan(40);
    expect(Math.hypot(stand.x - nearest.x, stand.y - nearest.y)).toBeLessThan(74);
  });
});
